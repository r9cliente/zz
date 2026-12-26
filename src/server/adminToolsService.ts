import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildBillingTransactionsCsv,
  buildTenantsCsv,
  evaluateAdminDiagnostics,
  planBulkLicenseOperation,
  selectOldBackupsForPrune,
  validateBulkLicenseInput,
  type AdminCleanupAction,
  type AdminDiagnosticsSnapshot,
  type AdminSecretPreset,
  type AdminStorageFileEntry,
  type BulkLicensePlanResult,
} from '../shared/adminTools.js';
import { evaluateLicenseStatus } from '../shared/tenants.js';
import { notifyStoreChanged, persistTenantsState, store } from './store.js';
import { MEDIA_DIR } from './media.js';
import { hasGeminiKey } from './gemini.js';
import { whatsappManager } from './whatsapp.js';
import { getStudioState } from './studioStore.js';
import {
  getLastLicenseFleetAudit,
  getLicenseTunnelPublicSnapshot,
} from './licenseTunnelStore.js';
import { instaboxLicenseManager } from './instaboxLicenseService.js';
import {
  getProductionControlConfig,
  getProductionControlSnapshot,
  resolveBackupFilePath,
} from './productionControlStore.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DOT_DATA_DIR = path.resolve(process.cwd(), '.data');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');

const SENSITIVE_STORAGE_PATTERNS = [
  'vault',
  'env-overrides',
  'tenant-keys',
  'password-resets',
];

function isHiddenStorageFile(name: string): boolean {
  const lower = name.toLowerCase();
  return SENSITIVE_STORAGE_PATTERNS.some((pattern) => lower.includes(pattern));
}

function scanStorageFiles(): {
  dataDirBytes: number;
  backupsBytes: number;
  backupsCount: number;
  mediaBytes: number;
  mediaCount: number;
  files: AdminStorageFileEntry[];
} {
  let dataDirBytes = 0;
  let backupsBytes = 0;
  let backupsCount = 0;
  let mediaBytes = 0;
  let mediaCount = 0;
  const files: AdminStorageFileEntry[] = [];

  try {
    if (fs.existsSync(DATA_DIR)) {
      for (const entry of fs.readdirSync(DATA_DIR, { withFileTypes: true })) {
        if (!entry.isFile()) continue;
        // Never surface vault or raw secret files in diagnostics table
        if (isHiddenStorageFile(entry.name)) continue;
        const stat = fs.statSync(path.join(DATA_DIR, entry.name));
        dataDirBytes += stat.size;
        files.push({
          name: entry.name,
          category: 'data',
          sizeBytes: stat.size,
          updatedAt: stat.mtime.toISOString(),
        });
      }
    }
    if (fs.existsSync(DOT_DATA_DIR)) {
      for (const entry of fs.readdirSync(DOT_DATA_DIR, { withFileTypes: true })) {
        if (!entry.isFile()) continue;
        if (isHiddenStorageFile(entry.name)) continue;
        const stat = fs.statSync(path.join(DOT_DATA_DIR, entry.name));
        dataDirBytes += stat.size;
        files.push({
          name: `.data/${entry.name}`,
          category: 'data',
          sizeBytes: stat.size,
          updatedAt: stat.mtime.toISOString(),
        });
      }
    }
    if (fs.existsSync(BACKUPS_DIR)) {
      for (const entry of fs.readdirSync(BACKUPS_DIR, { withFileTypes: true })) {
        if (!entry.isFile()) continue;
        const stat = fs.statSync(path.join(BACKUPS_DIR, entry.name));
        backupsBytes += stat.size;
        backupsCount += 1;
        dataDirBytes += stat.size;
        files.push({
          name: `backups/${entry.name}`,
          category: 'backup',
          sizeBytes: stat.size,
          updatedAt: stat.mtime.toISOString(),
        });
      }
    }
    if (fs.existsSync(MEDIA_DIR)) {
      for (const entry of fs.readdirSync(MEDIA_DIR, { withFileTypes: true })) {
        if (!entry.isFile()) continue;
        const stat = fs.statSync(path.join(MEDIA_DIR, entry.name));
        mediaBytes += stat.size;
        mediaCount += 1;
      }
    }
  } catch {
    // Ignore transient FS errors
  }

  files.sort((a, b) => b.sizeBytes - a.sizeBytes);
  return {
    dataDirBytes,
    backupsBytes,
    backupsCount,
    mediaBytes,
    mediaCount,
    files: files.slice(0, 30),
  };
}

export async function collectAdminDiagnosticsSnapshot(): Promise<AdminDiagnosticsSnapshot> {
  const now = new Date();
  const prodConfig = getProductionControlConfig();
  const tunnelSnap = getLicenseTunnelPublicSnapshot();
  const instaboxStatus = await instaboxLicenseManager.getStatus({ live: false });
  const studioState = getStudioState();
  const storage = scanStorageFiles();

  const expiredNeedingReconcile = store.tenants.filter((t) => {
    const evalRes = evaluateLicenseStatus(t, now);
    return evalRes.effectiveStatus !== t.licenseStatus;
  }).length;

  const vpsOnlineCount = studioState.vpsBlueprints.filter(
    (v) => v.telemetry.status === 'online',
  ).length;

  const diag = evaluateAdminDiagnostics({
    maintenanceMode: prodConfig.maintenanceMode,
    geminiConfigured: hasGeminiKey(),
    whatsappConnected: whatsappManager.hasConnectedSession(),
    licenseTunnelSubdomainConfigured: Boolean(tunnelSnap.config.subdomain),
    licenseNodeTokenConfigured: tunnelSnap.config.nodeTokenConfigured,
    instaboxConfigured: instaboxStatus.config.configured,
    vpsOnlineCount,
    vpsTotalCount: studioState.vpsBlueprints.length,
    tenantsTotal: store.tenants.length,
    expiredNeedingReconcile,
    backupsCount: storage.backupsCount,
    dataDirBytes: storage.dataDirBytes,
  });

  const webhookDeliveriesTotal = store.tenants.reduce(
    (acc, t) => acc + (t.webhookDeliveries?.length ?? 0),
    0,
  );
  const pixLogsTotal = store.tenants.reduce((acc, t) => acc + (t.pixWebhookLogs?.length ?? 0), 0);
  const unreadNotifications = store.superAdminNotifications.filter((n) => !n.read).length;
  const readNotifications = store.superAdminNotifications.length - unreadNotifications;

  return {
    checkedAt: now.toISOString(),
    overallStatus: diag.overallStatus,
    checks: diag.checks,
    storage,
    counters: {
      tenantsTotal: store.tenants.length,
      webhookDeliveriesTotal,
      pixLogsTotal,
      unreadNotifications,
      readNotifications,
    },
  };
}

export function executeBulkLicenseTool(
  rawBody: unknown,
):
  | {
      ok: true;
      dryRun: boolean;
      appliedCount: number;
      plan: BulkLicensePlanResult;
    }
  | { ok: false; error: string } {
  const checked = validateBulkLicenseInput(rawBody);
  if (!checked.valid) {
    return { ok: false, error: checked.error };
  }

  const now = new Date();
  const plan = planBulkLicenseOperation(store.tenants, checked.input, now);

  if (checked.input.dryRun || plan.changes.length === 0) {
    return {
      ok: true,
      dryRun: checked.input.dryRun,
      appliedCount: 0,
      plan,
    };
  }

  let appliedCount = 0;
  for (const change of plan.changes) {
    const target = store.tenants.find((t) => t.id === change.tenantId);
    if (!target) continue;
    target.licenseStatus = change.nextStatus;
    target.expiresAt = change.nextExpiresAt;
    if (change.installSerialAssigned) {
      target.installSerial = change.installSerialAssigned;
    }
    appliedCount += 1;
  }

  if (appliedCount > 0) {
    persistTenantsState();
    notifyStoreChanged();
  }

  return {
    ok: true,
    dryRun: false,
    appliedCount,
    plan,
  };
}

export function buildAdminExportDataset(
  dataset: string,
): { filename: string; contentType: string; content: string } | null {
  const stamp = new Date().toISOString().slice(0, 10);

  if (dataset === 'tenants_csv') {
    return {
      filename: `zapsaas-tenants-licencas-${stamp}.csv`,
      contentType: 'text/csv; charset=utf-8',
      content: buildTenantsCsv(store.tenants),
    };
  }

  if (dataset === 'billing_csv') {
    return {
      filename: `zapsaas-faturamento-${stamp}.csv`,
      contentType: 'text/csv; charset=utf-8',
      content: buildBillingTransactionsCsv(store.billingTransactions),
    };
  }

  if (dataset === 'executive_json') {
    const prodSnap = getProductionControlSnapshot();
    const tunnelSnap = getLicenseTunnelPublicSnapshot();
    const studioState = getStudioState();

    const report = {
      exportedAt: new Date().toISOString(),
      notice: 'Relatório administrativo sanitizado — segredos de API e cofre não são incluídos.',
      production: {
        stage: prodSnap.config.stage,
        releaseTag: prodSnap.config.releaseTag,
        maintenanceMode: prodSnap.config.maintenanceMode,
        readinessScore: prodSnap.readiness.score,
        metrics: prodSnap.metrics,
      },
      licenseTunnel: {
        enabled: tunnelSnap.config.enabled,
        deployProvider: tunnelSnap.config.deployProvider,
        subdomain: tunnelSnap.config.subdomain,
        machinesCount: tunnelSnap.machines.length,
        lastAuditScore: getLastLicenseFleetAudit()?.overallScore ?? null,
      },
      tenantsCount: store.tenants.length,
      tenants: store.tenants.map((t) => ({
        id: t.id,
        companyName: t.companyName,
        ownerEmail: t.ownerEmail,
        planId: t.planId,
        licenseStatus: t.licenseStatus,
        expiresAt: t.expiresAt,
        leadsTotal: t.telemetry.leadsTotal,
        messagesText: t.telemetry.messagesText,
      })),
      billingTransactionsCount: store.billingTransactions.length,
      vpsNodesCount: studioState.vpsBlueprints.length,
    };

    return {
      filename: `zapsaas-relatorio-executivo-${stamp}.json`,
      contentType: 'application/json; charset=utf-8',
      content: JSON.stringify(report, null, 2),
    };
  }

  return null;
}

export function executeAdminCleanupTool(rawBody: unknown):
  | {
      ok: true;
      action: AdminCleanupAction;
      summary: string;
      removedCount: number;
      reclaimedBytes: number;
    }
  | { ok: false; error: string } {
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
  const action = body.action as AdminCleanupAction;
  const validActions: AdminCleanupAction[] = [
    'prune_backups',
    'trim_tenant_logs',
    'clear_read_notifications',
    'flush_stores',
  ];
  if (!validActions.includes(action)) {
    return { ok: false, error: 'Ação de limpeza administrativa inválida.' };
  }

  if (action === 'prune_backups') {
    const keepLatest = Number.isInteger(Number(body.keepLatest))
      ? Math.max(1, Math.min(20, Number(body.keepLatest)))
      : 5;
    const prodSnap = getProductionControlSnapshot();
    const { prune } = selectOldBackupsForPrune(prodSnap.backups, keepLatest);
    let removedCount = 0;
    let reclaimedBytes = 0;

    for (const item of prune) {
      const resolved = resolveBackupFilePath(item.filename);
      if (resolved && fs.existsSync(resolved)) {
        const stat = fs.statSync(resolved);
        fs.unlinkSync(resolved);
        removedCount += 1;
        reclaimedBytes += stat.size;
      }
    }

    return {
      ok: true,
      action,
      removedCount,
      reclaimedBytes,
      summary:
        removedCount > 0
          ? `${removedCount} backup(s) antigo(s) removido(s) (mantidos os ${keepLatest} mais recentes).`
          : `Nenhum backup antigo para remover (há ${prodSnap.backups.length} snapshot(s), limite ${keepLatest}).`,
    };
  }

  if (action === 'trim_tenant_logs') {
    const keepPerTenant = Number.isInteger(Number(body.keepPerTenant))
      ? Math.max(5, Math.min(100, Number(body.keepPerTenant)))
      : 25;
    let removedCount = 0;
    for (const tenant of store.tenants) {
      if (tenant.webhookDeliveries && tenant.webhookDeliveries.length > keepPerTenant) {
        removedCount += tenant.webhookDeliveries.length - keepPerTenant;
        tenant.webhookDeliveries = tenant.webhookDeliveries.slice(0, keepPerTenant);
      }
      if (tenant.pixWebhookLogs && tenant.pixWebhookLogs.length > keepPerTenant) {
        removedCount += tenant.pixWebhookLogs.length - keepPerTenant;
        tenant.pixWebhookLogs = tenant.pixWebhookLogs.slice(0, keepPerTenant);
      }
    }
    if (removedCount > 0) {
      persistTenantsState();
      notifyStoreChanged();
    }
    return {
      ok: true,
      action,
      removedCount,
      reclaimedBytes: 0,
      summary:
        removedCount > 0
          ? `${removedCount} registro(s) antigos de webhooks/PIX podados (mantidos os últimos ${keepPerTenant} por tenant).`
          : `Logs de webhooks e PIX já estão dentro do limite de ${keepPerTenant} registros por tenant.`,
    };
  }

  if (action === 'clear_read_notifications') {
    const before = store.superAdminNotifications.length;
    store.superAdminNotifications = store.superAdminNotifications.filter((n) => !n.read);
    const removedCount = before - store.superAdminNotifications.length;
    if (removedCount > 0) {
      persistTenantsState();
      notifyStoreChanged();
    }
    return {
      ok: true,
      action,
      removedCount,
      reclaimedBytes: 0,
      summary:
        removedCount > 0
          ? `${removedCount} notificação(ões) já lida(s) removida(s) da caixa do Super Admin.`
          : 'Não há notificações lidas pendentes de limpeza.',
    };
  }

  // flush_stores
  persistTenantsState();
  return {
    ok: true,
    action,
    removedCount: 0,
    reclaimedBytes: 0,
    summary: `Persistência sincronizada em disco com sucesso (${store.tenants.length} tenants salvos).`,
  };
}

export function generateCryptographicSecret(presetRaw: unknown): {
  preset: AdminSecretPreset;
  secret: string;
  entropyBits: number;
  generatedAt: string;
} {
  const preset: AdminSecretPreset =
    presetRaw === 'license_node' ||
    presetRaw === 'webhook_secret' ||
    presetRaw === 'pix_secret' ||
    presetRaw === 'api_token'
      ? presetRaw
      : 'api_token';

  const prefixMap: Record<AdminSecretPreset, string> = {
    license_node: 'zln_',
    webhook_secret: 'whsec_',
    pix_secret: 'pixsec_',
    api_token: 'zap_live_',
  };

  const tokenBody = crypto.randomBytes(32).toString('base64url');
  return {
    preset,
    secret: `${prefixMap[preset]}${tokenBody}`,
    entropyBits: 256,
    generatedAt: new Date().toISOString(),
  };
}
