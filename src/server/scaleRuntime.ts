import os from 'node:os';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import zlib from 'node:zlib';
import type { NextFunction, Request, Response } from 'express';
import {
  SCALE_CONFIG_KEYS,
  SCALE_TIER_LIST,
  evaluateScaleReadinessChecklist,
  getScaleTierSpec,
  type ScaleChecklistItem,
  type ScaleTierSpec,
} from '../shared/scaleArchitecture.js';
import type { EnvVarPublicItem } from '../shared/envConfig.js';
import { listSuperAdminEnvVars } from './envManager.js';
import { getStorePersistenceMetrics } from './store.js';

const loopMonitor = monitorEventLoopDelay({ resolution: 20 });
loopMonitor.enable();

let activeRequests = 0;
let peakConcurrentRequests = 0;
let totalRequests = 0;
let total5xx = 0;
let shedCount = 0;
let draining = false;

const recentRequestTimestamps: number[] = [];

function pruneRecentRequests(now: number): void {
  const cutoff = now - 60_000;
  while (recentRequestTimestamps.length > 0 && recentRequestTimestamps[0] < cutoff) {
    recentRequestTimestamps.shift();
  }
}

export function markServerDraining(nextDraining = true): void {
  draining = nextDraining;
}

export function isServerDraining(): boolean {
  return draining;
}

function getNumericEnv(name: string, fallback: number, min: number, max: number): number {
  const raw = Number(process.env[name]);
  if (Number.isFinite(raw) && raw >= min && raw <= max) return Math.round(raw);
  return fallback;
}

export function getHttpTuningConfig(): {
  keepAliveTimeoutMs: number;
  headersTimeoutMs: number;
  requestTimeoutMs: number;
  trustProxyHops: number;
} {
  const keepAliveTimeoutMs = getNumericEnv('HTTP_KEEP_ALIVE_TIMEOUT_MS', 65_000, 5_000, 120_000);
  const rawHeaders = getNumericEnv('HTTP_HEADERS_TIMEOUT_MS', 66_000, 6_000, 125_000);
  const headersTimeoutMs = Math.max(rawHeaders, keepAliveTimeoutMs + 1_000);
  const requestTimeoutMs = getNumericEnv('HTTP_REQUEST_TIMEOUT_MS', 30_000, 5_000, 300_000);
  const trustProxyHops = getNumericEnv('TRUST_PROXY_HOPS', 1, 0, 10);
  return { keepAliveTimeoutMs, headersTimeoutMs, requestTimeoutMs, trustProxyHops };
}

export function createConcurrencyGuardMiddleware() {
  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const isProbe = req.path === '/api/health' || req.path === '/api/ready' || req.path === '/api/license-node/health';
    const maxConcurrent = getNumericEnv('MAX_CONCURRENT_REQUESTS', 2000, 50, 100_000);

    if (!isProbe && (draining || activeRequests >= maxConcurrent)) {
      shedCount += 1;
      res.setHeader('Retry-After', draining ? '5' : '2');
      res.status(503).json({
        error: draining
          ? 'Servidor em reinício controlado (graceful shutdown). Tente novamente em instantes.'
          : 'Capacidade momentânea atingida nesta instância. Tente novamente em segundos.',
      });
      return;
    }

    activeRequests += 1;
    totalRequests += 1;
    if (activeRequests > peakConcurrentRequests) peakConcurrentRequests = activeRequests;
    recentRequestTimestamps.push(now);
    if (recentRequestTimestamps.length > 50_000) {
      pruneRecentRequests(now);
    }

    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      activeRequests = Math.max(0, activeRequests - 1);
      if (res.statusCode >= 500) {
        total5xx += 1;
      }
    };

    res.on('finish', release);
    res.on('close', release);
    next();
  };
}

const COMPRESSIBLE_CONTENT_TYPE = /^(application\/json|text\/|application\/javascript|image\/svg\+xml)/i;

export function createCompressionMiddleware() {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (process.env.ENABLE_HTTP_COMPRESSION === 'false') {
      next();
      return;
    }
    if (req.method === 'HEAD' || req.path.endsWith('/stream')) {
      next();
      return;
    }
    const accept = String(req.headers['accept-encoding'] || '');
    const supportsBr = accept.includes('br');
    const supportsGzip = accept.includes('gzip');
    if (!supportsBr && !supportsGzip) {
      next();
      return;
    }

    const originalSend = res.send.bind(res);
    res.send = (body?: unknown): Response => {
      if (res.headersSent || res.getHeader('Content-Encoding')) {
        return originalSend(body as string | Buffer);
      }
      const contentType = String(res.getHeader('Content-Type') || '');
      if (contentType && !COMPRESSIBLE_CONTENT_TYPE.test(contentType)) {
        return originalSend(body as string | Buffer);
      }

      let rawBuffer: Buffer | null = null;
      if (typeof body === 'string') {
        rawBuffer = Buffer.from(body, 'utf8');
      } else if (Buffer.isBuffer(body)) {
        rawBuffer = body;
      } else if (body && typeof body === 'object') {
        if (!contentType) {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
        }
        rawBuffer = Buffer.from(JSON.stringify(body), 'utf8');
      }

      if (!rawBuffer || rawBuffer.byteLength < 1024) {
        return originalSend(body as string | Buffer);
      }

      const effectiveType = String(res.getHeader('Content-Type') || '');
      if (!COMPRESSIBLE_CONTENT_TYPE.test(effectiveType)) {
        return originalSend(body as string | Buffer);
      }

      try {
        const compressed = supportsBr
          ? zlib.brotliCompressSync(rawBuffer, {
              params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
            })
          : zlib.gzipSync(rawBuffer, { level: 4 });
        if (compressed.byteLength >= rawBuffer.byteLength) {
          return originalSend(rawBuffer);
        }
        res.setHeader('Content-Encoding', supportsBr ? 'br' : 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.removeHeader('Content-Length');
        return originalSend(compressed);
      } catch {
        return originalSend(body as string | Buffer);
      }
    };

    next();
  };
}

function getEventLoopStatsMs() {
  const toMs = (ns: number) => (Number.isFinite(ns) && ns > 0 ? Number((ns / 1e6).toFixed(2)) : 0);
  return {
    meanMs: toMs(loopMonitor.mean),
    p95Ms: toMs(loopMonitor.percentile(95)),
    maxMs: toMs(loopMonitor.max),
  };
}

export function evaluateReadiness() {
  const mem = process.memoryUsage();
  const loop = getEventLoopStatsMs();
  const maxLagMs = getNumericEnv('SCALE_MAX_EVENT_LOOP_LAG_MS', 250, 20, 5000);
  const loopHealthy = loop.p95Ms <= maxLagMs;
  const ready = !draining && loopHealthy;
  return {
    ready,
    status: draining ? 'draining' : loopHealthy ? 'ready' : 'degraded',
    draining,
    eventLoop: loop,
    maxEventLoopLagMs: maxLagMs,
    memory: {
      rssMb: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
      heapUsedMb: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
      heapTotalMb: Math.round((mem.heapTotal / 1024 / 1024) * 10) / 10,
      externalMb: Math.round((mem.external / 1024 / 1024) * 10) / 10,
    },
    activeRequests,
    uptimeSeconds: Math.round(process.uptime()),
  };
}

export interface ScaleStatusSnapshot {
  runtime: {
    ready: boolean;
    status: string;
    activeRequests: number;
    peakConcurrentRequests: number;
    maxConcurrentRequests: number;
    requestsPerMinute: number;
    totalRequests: number;
    total5xx: number;
    shedCount: number;
    uptimeSeconds: number;
    cpuCount: number;
    nodeVersion: string;
    eventLoop: { meanMs: number; p95Ms: number; maxMs: number };
    memory: { rssMb: number; heapUsedMb: number; heapTotalMb: number; externalMb: number };
    persistence: ReturnType<typeof getStorePersistenceMetrics>;
  };
  targetTier: ScaleTierSpec;
  tiers: ScaleTierSpec[];
  checklist: ScaleChecklistItem[];
  itemsByKey: Record<string, EnvVarPublicItem>;
  summary: {
    readyCount: number;
    attentionCount: number;
    requiredCount: number;
    scorePercent: number;
  };
}

export function getScaleStatusSnapshot(): ScaleStatusSnapshot {
  const now = Date.now();
  pruneRecentRequests(now);
  const envSnap = listSuperAdminEnvVars();
  const byKey: Record<string, EnvVarPublicItem> = {};
  for (const item of envSnap.items) byKey[item.key] = item;

  const getEffective = (key: string, fallback = '') =>
    byKey[key]?.value || byKey[key]?.defaultValue || fallback;

  const targetTier = getScaleTierSpec(getEffective('SCALE_TARGET_TIER', '1k'));
  const checklist = evaluateScaleReadinessChecklist({
    primaryDataBackend: getEffective('PRIMARY_DATA_BACKEND', 'hybrid'),
    cacheProvider: getEffective('CACHE_PROVIDER', 'memory'),
    storageProvider: getEffective('STORAGE_PROVIDER', 'local'),
    searchProvider: getEffective('SEARCH_PROVIDER', 'local'),
    compressionEnabled: getEffective('ENABLE_HTTP_COMPRESSION', 'true') !== 'false',
    compactPersistEnabled: getEffective('SCALE_COMPACT_PERSIST', 'true') !== 'false',
    enforceTenantAuth: getEffective('ENFORCE_TENANT_AUTH', 'false') === 'true',
    trustProxyHops: Number(getEffective('TRUST_PROXY_HOPS', '1')) || 0,
    cdnConfigured: Boolean(getEffective('CDN_BASE_URL', '').trim()),
    targetTier: targetTier.id,
  });

  const readyCount = checklist.filter((c) => c.status === 'ready').length;
  const attentionCount = checklist.filter((c) => c.status === 'attention').length;
  const requiredCount = checklist.filter((c) => c.status === 'required_for_scale').length;
  const scorePercent = Math.round(((readyCount + attentionCount * 0.5) / checklist.length) * 100);

  const readiness = evaluateReadiness();
  const scaleItems: Record<string, EnvVarPublicItem> = {};
  for (const key of SCALE_CONFIG_KEYS) {
    if (byKey[key]) scaleItems[key] = byKey[key];
  }

  return {
    runtime: {
      ready: readiness.ready,
      status: readiness.status,
      activeRequests,
      peakConcurrentRequests,
      maxConcurrentRequests: getNumericEnv('MAX_CONCURRENT_REQUESTS', 2000, 50, 100_000),
      requestsPerMinute: recentRequestTimestamps.length,
      totalRequests,
      total5xx,
      shedCount,
      uptimeSeconds: readiness.uptimeSeconds,
      cpuCount: os.cpus().length,
      nodeVersion: process.version,
      eventLoop: readiness.eventLoop,
      memory: readiness.memory,
      persistence: getStorePersistenceMetrics(),
    },
    targetTier,
    tiers: SCALE_TIER_LIST,
    checklist,
    itemsByKey: scaleItems,
    summary: {
      readyCount,
      attentionCount,
      requiredCount,
      scorePercent,
    },
  };
}
