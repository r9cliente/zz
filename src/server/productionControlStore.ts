import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  createDefaultProductionControlConfig,
  evaluateProductionReadiness,
  extractPublicProductionStatus,
  normalizeLandingMediaConfig,
  validateProductionControlPatch,
  type ProductionBackupRecord,
  type ProductionChangeEvent,
  type ProductionControlConfig,
  type ProductionReadinessReport,
  type ProductionRuntimeMetrics,
  type PublicProductionStatus,
} from '../shared/productionControl.js';
import { store, getPublicGatewayConfigs } from './store.js';
import { getLicenseTunnelPublicSnapshot, isServerRunningInLicenseOnlyMode } from './licenseTunnelStore.js';
import { hasGeminiKey } from './gemini.js';
import { whatsappManager } from './whatsapp.js';
import { getStudioState } from './studioStore.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STATE_FILE = path.join(DATA_DIR, 'production-control.json');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
const BACKUP_FILENAME_REGEX = /^prod-backup-[0-9A-Za-z_-]{8,48}\.json$/;

interface PersistedProductionState {
  config: ProductionControlConfig;
  auditLog: ProductionChangeEvent[];
  backups: ProductionBackupRecord[];
}

export interface ProductionControlSnapshot {
  config: ProductionControlConfig;
  publicStatus: PublicProductionStatus;
  metrics: ProductionRuntimeMetrics;
  readiness: ProductionReadinessReport;
  auditLog: ProductionChangeEvent[];
  backups: ProductionBackupRecord[];
}

function ensureDirectories(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }
}

function loadStateFromDisk(): PersistedProductionState {
  ensureDirectories();
  const fallback: PersistedProductionState = {
    config: createDefaultProductionControlConfig(),
    auditLog: [],
    backups: [],
  };

  if (!fs.existsSync(STATE_FILE)) {
    return fallback;
  }

  try {
    const raw = fs.readFileSync(STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedProductionState>;
    const mergedConfig: ProductionControlConfig = {
      ...createDefaultProductionControlConfig(),
      ...(parsed.config ?? {}),
      landingMedia: normalizeLandingMediaConfig(parsed.config?.landingMedia),
    };
    return {
      config: mergedConfig,
      auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog.slice(0, 40) : [],
      backups: Array.isArray(parsed.backups) ? parsed.backups.slice(0, 20) : [],
    };
  } catch {
    return fallback;
  }
}

let cachedState: PersistedProductionState = loadStateFromDisk();

function saveStateToDisk(): void {
  ensureDirectories();
  fs.writeFileSync(STATE_FILE, JSON.stringify(cachedState, null, 2), 'utf8');
}

function appendAuditEvent(
  actor: string,
  action: string,
  summary: string,
  changedFields: string[],
): ProductionChangeEvent {
  const event: ProductionChangeEvent = {
    id: `prod-evt-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    actor: actor || 'superadmin',
    action,
    summary,
    changedFields,
  };
  cachedState.auditLog = [event, ...cachedState.auditLog].slice(0, 40);
  return event;
}

function measureDataDirectory(): { bytes: number; filesCount: number } {
  ensureDirectories();
  let bytes = 0;
  let filesCount = 0;
  try {
    const entries = fs.readdirSync(DATA_DIR, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(DATA_DIR, entry.name);
      if (entry.isFile()) {
        const stat = fs.statSync(fullPath);
        bytes += stat.size;
        filesCount += 1;
      } else if (entry.isDirectory() && entry.name === 'backups') {
        const subEntries = fs.readdirSync(fullPath, { withFileTypes: true });
        for (const sub of subEntries) {
          if (sub.isFile()) {
            const stat = fs.statSync(path.join(fullPath, sub.name));
            bytes += stat.size;
            filesCount += 1;
          }
        }
      }
    }
  } catch {
    // Ignore transient FS errors
  }
  return { bytes, filesCount };
}

export function getProductionControlConfig(): ProductionControlConfig {
  return cachedState.config;
}

export function getPublicProductionStatus(): PublicProductionStatus {
  return extractPublicProductionStatus(cachedState.config);
}

export function collectProductionRuntimeMetrics(): ProductionRuntimeMetrics {
  const mem = process.memoryUsage();
  const dataStats = measureDataDirectory();
  const tenantsTotal = store.tenants.length;
  const tenantsActiveOrTrial = store.tenants.filter(
    (t) => t.licenseStatus === 'ativa' || t.licenseStatus === 'trial',
  ).length;

  return {
    nodeVersion: process.version,
    platform: `${os.platform()} ${os.arch()}`,
    pid: process.pid,
    uptimeSeconds: Math.round(process.uptime()),
    memoryRssMb: Math.round(mem.rss / (1024 * 1024)),
    heapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
    heapTotalMb: Math.round(mem.heapTotal / (1024 * 1024)),
    cpuCount: os.cpus().length,
    loadAvg1m: Number((os.loadavg()[0] ?? 0).toFixed(2)),
    dataDirBytes: dataStats.bytes,
    dataFilesCount: dataStats.filesCount,
    licenseOnlyModeActive: isServerRunningInLicenseOnlyMode(),
    whatsappConnected: whatsappManager.hasConnectedSession(),
    geminiConfigured: hasGeminiKey(),
    tenantsTotal,
    tenantsActiveOrTrial,
  };
}

export function getProductionControlSnapshot(): ProductionControlSnapshot {
  const tunnelSnap = getLicenseTunnelPublicSnapshot();
  const gateways = getPublicGatewayConfigs();
  const anyGatewayEnabled = gateways.some((g) => g.enabled);
  const metrics = collectProductionRuntimeMetrics();

  // Prune backup records whose files no longer exist on disk
  cachedState.backups = cachedState.backups.filter((b) => {
    const resolved = resolveBackupFilePath(b.filename);
    return Boolean(resolved && fs.existsSync(resolved));
  });

  const readiness = evaluateProductionReadiness({
    config: cachedState.config,
    geminiConfigured: metrics.geminiConfigured,
    licenseTunnelSubdomainConfigured: Boolean(tunnelSnap.config.subdomain),
    licenseNodeTokenConfigured: tunnelSnap.config.nodeTokenConfigured,
    anyGatewayEnabled,
    backupsCount: cachedState.backups.length,
    lastBackupAt: cachedState.backups[0]?.createdAt ?? null,
  });

  return {
    config: {
      ...cachedState.config,
      allowedCorsOrigins: [...cachedState.config.allowedCorsOrigins],
      landingMedia: { ...normalizeLandingMediaConfig(cachedState.config.landingMedia) },
    },
    publicStatus: getPublicProductionStatus(),
    metrics,
    readiness,
    auditLog: [...cachedState.auditLog],
    backups: [...cachedState.backups],
  };
}

export function updateProductionControlConfig(
  rawPatch: unknown,
  actor: string,
  actionLabel = 'config_updated',
):
  | { ok: true; snapshot: ProductionControlSnapshot; changedFields: string[] }
  | { ok: false; error: string } {
  const check = validateProductionControlPatch(cachedState.config, rawPatch, actor);
  if (!check.valid) {
    return { ok: false, error: check.error };
  }

  cachedState.config = check.next;
  if (check.changedFields.length > 0) {
    appendAuditEvent(
      actor,
      actionLabel,
      `Alterados ${check.changedFields.length} parâmetro(s): ${check.changedFields.join(', ')}.`,
      check.changedFields,
    );
  }
  saveStateToDisk();
  return {
    ok: true,
    snapshot: getProductionControlSnapshot(),
    changedFields: check.changedFields,
  };
}

export function resetProductionControlDefaults(actor: string): ProductionControlSnapshot {
  const prevDomain = cachedState.config.primaryDomain;
  const prevApiDomain = cachedState.config.apiDomain;
  const defaults = createDefaultProductionControlConfig();
  defaults.primaryDomain = prevDomain;
  defaults.apiDomain = prevApiDomain;
  defaults.updatedBy = actor || 'superadmin';
  cachedState.config = defaults;
  appendAuditEvent(
    actor,
    'reset_defaults',
    'Configurações de produção restauradas para o padrão operacional seguro (domínios preservados).',
    ['maintenanceMode', 'killSwitches', 'securityDefaults'],
  );
  saveStateToDisk();
  return getProductionControlSnapshot();
}

/**
 * Generates a sanitized operational backup JSON file inside data/backups/.
 * Deliberately excludes private vault secrets, API keys, and tunnel tokens.
 */
export function createSanitizedProductionBackup(actor: string): {
  record: ProductionBackupRecord;
  snapshot: ProductionControlSnapshot;
} {
  ensureDirectories();
  const now = new Date();
  const stamp = now
    .toISOString()
    .replace(/[:.]/g, '-')
    .replace('T', '_')
    .slice(0, 19);
  const suffix = crypto.randomBytes(3).toString('hex');
  const filename = `prod-backup-${stamp}-${suffix}.json`;
  const targetPath = path.resolve(BACKUPS_DIR, filename);

  if (!targetPath.startsWith(BACKUPS_DIR + path.sep)) {
    throw new Error('Caminho de backup inválido.');
  }

  const tunnelSnap = getLicenseTunnelPublicSnapshot();
  const studioState = getStudioState();

  const sanitizedTenants = store.tenants.map((t) => ({
    id: t.id,
    slug: t.slug,
    companyName: t.companyName,
    ownerName: t.ownerName,
    ownerEmail: t.ownerEmail,
    nicheId: t.nicheId,
    planId: t.planId,
    licenseStatus: t.licenseStatus,
    graceHours: t.graceHours,
    createdAt: t.createdAt,
    expiresAt: t.expiresAt,
    telemetry: t.telemetry,
  }));

  const payload = {
    schemaVersion: 1,
    exportedAt: now.toISOString(),
    createdBy: actor || 'superadmin',
    notice: 'Backup operacional sanitizado — segredos do cofre (.env, chaves de IA e tokens de túnel) não são incluídos.',
    productionControl: cachedState.config,
    licenseTunnelPublic: {
      config: tunnelSnap.config,
      machines: tunnelSnap.machines,
      lastProbe: tunnelSnap.lastProbe,
    },
    tenantsCount: sanitizedTenants.length,
    tenants: sanitizedTenants,
    studioSummary: {
      versionsCount: studioState.versions.length,
      vpsNodesCount: studioState.vpsBlueprints.length,
      vpsNodes: studioState.vpsBlueprints.map((v) => ({
        id: v.id,
        name: v.name,
        domain: v.domain,
        provider: v.provider,
        role: v.role,
        status: v.telemetry.status,
      })),
    },
  };

  const jsonContent = JSON.stringify(payload, null, 2);
  fs.writeFileSync(targetPath, jsonContent, 'utf8');

  const record: ProductionBackupRecord = {
    filename,
    createdAt: now.toISOString(),
    createdBy: actor || 'superadmin',
    sizeBytes: Buffer.byteLength(jsonContent, 'utf8'),
    sections: ['productionControl', 'licenseTunnelPublic', 'tenants', 'studioSummary'],
  };

  cachedState.backups = [record, ...cachedState.backups].slice(0, 20);
  appendAuditEvent(
    actor,
    'backup_created',
    `Backup operacional sanitizado gerado (${filename} · ${Math.max(1, Math.round(record.sizeBytes / 1024))} KB).`,
    ['backup'],
  );
  saveStateToDisk();

  return {
    record,
    snapshot: getProductionControlSnapshot(),
  };
}

export function resolveBackupFilePath(filename: string): string | null {
  if (!BACKUP_FILENAME_REGEX.test(filename)) {
    return null;
  }
  const resolved = path.resolve(BACKUPS_DIR, filename);
  if (!resolved.startsWith(BACKUPS_DIR + path.sep)) {
    return null;
  }
  return resolved;
}
