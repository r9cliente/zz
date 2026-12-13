import path from 'node:path';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  limit: number;
  retryAfterSec: number;
}

export class SlidingWindowRateLimiter {
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly maxKeys: number;
  private readonly buckets = new Map<string, number[]>();

  constructor(options: { maxRequests: number; windowMs: number; maxKeys?: number }) {
    this.maxRequests = Math.max(1, Math.floor(options.maxRequests));
    this.windowMs = Math.max(1000, Math.floor(options.windowMs));
    this.maxKeys = Math.max(100, Math.floor(options.maxKeys ?? 5000));
  }

  check(key: string, nowMs = Date.now()): RateLimitResult {
    const normalizedKey = key.trim().slice(0, 128) || 'anonymous';
    const cutoff = nowMs - this.windowMs;
    const existing = this.buckets.get(normalizedKey) ?? [];
    const active = existing.filter((ts) => ts > cutoff);

    if (active.length >= this.maxRequests) {
      const oldestActive = active[0] ?? nowMs;
      const retryAfterMs = Math.max(1000, oldestActive + this.windowMs - nowMs);
      this.buckets.set(normalizedKey, active);
      return {
        allowed: false,
        remaining: 0,
        limit: this.maxRequests,
        retryAfterSec: Math.ceil(retryAfterMs / 1000),
      };
    }

    active.push(nowMs);
    this.buckets.set(normalizedKey, active);

    if (this.buckets.size > this.maxKeys) {
      this.prune(nowMs);
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - active.length),
      limit: this.maxRequests,
      retryAfterSec: 0,
    };
  }

  prune(nowMs = Date.now()): number {
    const cutoff = nowMs - this.windowMs;
    let removed = 0;
    for (const [k, timestamps] of this.buckets.entries()) {
      const active = timestamps.filter((ts) => ts > cutoff);
      if (active.length === 0) {
        this.buckets.delete(k);
        removed += 1;
      } else {
        this.buckets.set(k, active);
      }
    }
    return removed;
  }

  get size(): number {
    return this.buckets.size;
  }
}

const SAFE_MEDIA_FILENAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,160}$/;

export function resolveSafeMediaPath(
  mediaDir: string,
  rawFilename: string | undefined,
): { ok: true; filename: string; filePath: string } | { ok: false; error: string } {
  if (!rawFilename || typeof rawFilename !== 'string') {
    return { ok: false, error: 'Nome de arquivo inválido.' };
  }
  if (
    rawFilename.includes('\0') ||
    rawFilename.includes('/') ||
    rawFilename.includes('\\') ||
    rawFilename.includes('..') ||
    rawFilename === '.' ||
    !SAFE_MEDIA_FILENAME_RE.test(rawFilename)
  ) {
    return { ok: false, error: 'Nome de arquivo inválido.' };
  }

  const baseDir = path.resolve(mediaDir);
  const resolved = path.resolve(baseDir, rawFilename);
  if (!resolved.startsWith(`${baseDir}${path.sep}`)) {
    return { ok: false, error: 'Caminho de arquivo fora do diretório permitido.' };
  }

  return { ok: true, filename: rawFilename, filePath: resolved };
}

export function sanitizeSingleLineText(raw: string, maxLength = 200): string {
  return String(raw ?? '')
    .replace(/[\r\n\0\x01-\x1f\x7f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function sanitizeEnvValue(raw: string, maxLength = 240): string {
  return sanitizeSingleLineText(raw, maxLength);
}

export function escapePosixDoubleQuotes(raw: string, maxLength = 200): string {
  const clean = sanitizeSingleLineText(raw, maxLength);
  return clean.replace(/([\\"`$!])/g, '\\$1');
}

export function escapePowerShellDoubleQuotesSafe(raw: string, maxLength = 200): string {
  const clean = sanitizeSingleLineText(raw, maxLength);
  return clean.replace(/([`"$])/g, '`$1');
}

export function escapeWindowsBatchTitle(raw: string, maxLength = 120): string {
  const clean = sanitizeSingleLineText(raw, maxLength);
  return clean.replace(/[&|<>^%!"`;()]/g, '').replace(/\s+/g, ' ').trim() || 'Tenant';
}
