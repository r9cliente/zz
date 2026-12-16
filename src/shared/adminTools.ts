import {
  addDaysToIso,
  evaluateLicenseStatus,
  PLAN_SPECS,
  resolveTenantInstallSerial,
  type LicenseStatus,
  type PlanId,
  type TenantRecord,
} from './tenants.js';
import type { BillingTransactionRecord } from './billing.js';
import type { ProductionBackupRecord } from './productionControl.js';

export type BulkLicenseAction =
  | 'extend_days'
  | 'reconcile_expired'
  | 'reactivate_grace'
  | 'ensure_install_serials';

export interface BulkLicenseOperationInput {
  action: BulkLicenseAction;
  filterStatus?: LicenseStatus | 'all';
  filterPlan?: PlanId | 'all';
  daysToAdd?: number;
  dryRun?: boolean;
}

export interface BulkLicenseChangePreview {
  tenantId: string;
  companyName: string;
  previousStatus: LicenseStatus;
  nextStatus: LicenseStatus;
  previousExpiresAt: string;
  nextExpiresAt: string;
  installSerialAssigned?: string;
  reason: string;
}

export interface BulkLicensePlanResult {
  valid: true;
  action: BulkLicenseAction;
  matchedTenants: number;
  changes: BulkLicenseChangePreview[];
}

export interface AdminDiagnosticItem {
  id: string;
  subsystem: string;
  status: 'ok' | 'warning' | 'critical';
  summary: string;
  detail: string;
}

export interface AdminStorageFileEntry {
  name: string;
  category: 'data' | 'backup' | 'media';
  sizeBytes: number;
  updatedAt: string;
}

export interface AdminDiagnosticsSnapshot {
  checkedAt: string;
  overallStatus: 'ok' | 'warning' | 'critical';
  checks: AdminDiagnosticItem[];
  storage: {
    dataDirBytes: number;
    backupsBytes: number;
    backupsCount: number;
    mediaBytes: number;
    mediaCount: number;
    files: AdminStorageFileEntry[];
  };
  counters: {
    tenantsTotal: number;
    webhookDeliveriesTotal: number;
    pixLogsTotal: number;
    unreadNotifications: number;
    readNotifications: number;
  };
}

export type AdminCleanupAction =
  | 'prune_backups'
  | 'trim_tenant_logs'
  | 'clear_read_notifications'
  | 'flush_stores';

export type AdminSecretPreset = 'license_node' | 'webhook_secret' | 'pix_secret' | 'api_token';

/**
 * Escapes a single CSV cell per RFC 4180 and neutralizes spreadsheet formula injection
 * (=, +, -, @, tab, CR) so exported CSVs open safely in Excel and Google Sheets.
 */
export function escapeCsvCell(raw: unknown): string {
  let str = String(raw ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildTenantsCsv(tenants: TenantRecord[], now: Date = new Date()): string {
  const headers = [
    'ID',
    'Empresa',
    'Slug',
    'Responsavel',
    'Email',
    'Telefone',
    'Nicho',
    'Plano',
    'ValorMensalBRL',
    'ChaveLicenca',
    'SerialInstalacao',
    'StatusCadastrado',
    'StatusEfetivo',
    'DiasRestantes',
    'ExpiraEm',
    'LeadsTotal',
    'MensagensTexto',
    'UptimePercent',
  ];

  const rows = tenants.map((t) => {
    const evalRes = evaluateLicenseStatus(t, now);
    const plan = PLAN_SPECS[t.planId];
    return [
      t.id,
      t.companyName,
      t.slug,
      t.ownerName,
      t.ownerEmail,
      t.ownerPhone,
      t.nicheId,
      plan?.name ?? t.planId,
      plan?.monthlyPriceBRL ?? 0,
      t.licenseKey,
      resolveTenantInstallSerial(t),
      t.licenseStatus,
      evalRes.effectiveStatus,
      evalRes.daysRemaining,
      t.expiresAt,
      t.telemetry?.leadsTotal ?? 0,
      t.telemetry?.messagesText ?? 0,
      t.telemetry?.uptimePercent ?? 0,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  // Prefix UTF-8 BOM for proper Portuguese accents in Excel
  return `\uFEFF${headers.join(',')}\r\n${rows.join('\r\n')}\r\n`;
}

export function buildBillingTransactionsCsv(transactions: BillingTransactionRecord[]): string {
  const headers = [
    'ID',
    'Data',
    'TenantID',
    'Empresa',
    'Plano',
    'Gateway',
    'Status',
    'ValorBrutoBRL',
    'TaxaGatewayBRL',
    'ValorLiquidoBRL',
    'ReferenciaExterna',
  ];

  const rows = transactions.map((tx) =>
    [
      tx.id,
      tx.occurredAt,
      tx.tenantId,
      tx.companyName,
      tx.planId,
      tx.gateway,
      tx.status,
      tx.grossAmountBRL,
      tx.gatewayFeeBRL,
      tx.netAmountBRL,
      tx.externalRef ?? '',
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  return `\uFEFF${headers.join(',')}\r\n${rows.join('\r\n')}\r\n`;
}

export function validateBulkLicenseInput(
  raw: unknown,
): { valid: true; input: Required<BulkLicenseOperationInput> } | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Payload de operação em lote inválido.' };
  }
  const body = raw as Record<string, unknown>;
  const action = body.action as BulkLicenseAction;
  const validActions: BulkLicenseAction[] = [
    'extend_days',
    'reconcile_expired',
    'reactivate_grace',
    'ensure_install_serials',
  ];
  if (!validActions.includes(action)) {
    return { valid: false, error: 'Ação em lote inválida.' };
  }

  const filterStatusRaw = typeof body.filterStatus === 'string' ? body.filterStatus : 'all';
  const validStatuses = ['all', 'ativa', 'trial', 'carencia', 'suspensa', 'expirada'];
  if (!validStatuses.includes(filterStatusRaw)) {
    return { valid: false, error: 'Filtro de status de licença inválido.' };
  }

  const filterPlanRaw = typeof body.filterPlan === 'string' ? body.filterPlan : 'all';
  const validPlans = ['all', 'trial', 'starter', 'pro', 'enterprise'];
  if (!validPlans.includes(filterPlanRaw)) {
    return { valid: false, error: 'Filtro de plano inválido.' };
  }

  let daysToAdd = body.daysToAdd === undefined ? 30 : Number(body.daysToAdd);
  if (action === 'extend_days' || action === 'reactivate_grace') {
    if (!Number.isInteger(daysToAdd) || daysToAdd < 1 || daysToAdd > 365) {
      return { valid: false, error: 'Dias adicionais deve ser um inteiro entre 1 e 365.' };
    }
  } else {
    daysToAdd = 0;
  }

  return {
    valid: true,
    input: {
      action,
      filterStatus: filterStatusRaw as LicenseStatus | 'all',
      filterPlan: filterPlanRaw as PlanId | 'all',
      daysToAdd,
      dryRun: Boolean(body.dryRun),
    },
  };
}

export function planBulkLicenseOperation(
  tenants: TenantRecord[],
  input: Required<BulkLicenseOperationInput>,
  now: Date = new Date(),
): BulkLicensePlanResult {
  const matched = tenants.filter((t) => {
    const statusOk = input.filterStatus === 'all' || t.licenseStatus === input.filterStatus;
    const planOk = input.filterPlan === 'all' || t.planId === input.filterPlan;
    return statusOk && planOk;
  });

  const changes: BulkLicenseChangePreview[] = [];

  for (const tenant of matched) {
    if (input.action === 'extend_days') {
      const nextExpiresAt = addDaysToIso(tenant.expiresAt, input.daysToAdd, now);
      changes.push({
        tenantId: tenant.id,
        companyName: tenant.companyName,
        previousStatus: tenant.licenseStatus,
        nextStatus: tenant.licenseStatus,
        previousExpiresAt: tenant.expiresAt,
        nextExpiresAt,
        reason: `Validade estendida em +${input.daysToAdd} dia(s).`,
      });
    } else if (input.action === 'reconcile_expired') {
      const evalRes = evaluateLicenseStatus(tenant, now);
      if (evalRes.effectiveStatus !== tenant.licenseStatus) {
        changes.push({
          tenantId: tenant.id,
          companyName: tenant.companyName,
          previousStatus: tenant.licenseStatus,
          nextStatus: evalRes.effectiveStatus,
          previousExpiresAt: tenant.expiresAt,
          nextExpiresAt: tenant.expiresAt,
          reason: `Status sincronizado com a expiração real (${tenant.licenseStatus} → ${evalRes.effectiveStatus}).`,
        });
      }
    } else if (input.action === 'reactivate_grace') {
      const evalRes = evaluateLicenseStatus(tenant, now);
      if (tenant.licenseStatus === 'carencia' || evalRes.effectiveStatus === 'carencia') {
        const nextExpiresAt = addDaysToIso(now.toISOString(), input.daysToAdd, now);
        changes.push({
          tenantId: tenant.id,
          companyName: tenant.companyName,
          previousStatus: tenant.licenseStatus,
          nextStatus: 'ativa',
          previousExpiresAt: tenant.expiresAt,
          nextExpiresAt,
          reason: `Reativada de carência para ativa (+${input.daysToAdd} dias).`,
        });
      }
    } else if (input.action === 'ensure_install_serials') {
      const expectedSerial = resolveTenantInstallSerial(tenant);
      if (!tenant.installSerial || tenant.installSerial !== expectedSerial) {
        changes.push({
          tenantId: tenant.id,
          companyName: tenant.companyName,
          previousStatus: tenant.licenseStatus,
          nextStatus: tenant.licenseStatus,
          previousExpiresAt: tenant.expiresAt,
          nextExpiresAt: tenant.expiresAt,
          installSerialAssigned: expectedSerial,
          reason: `Serial determinístico gravado (${expectedSerial}).`,
        });
      }
    }
  }

  return {
    valid: true,
    action: input.action,
    matchedTenants: matched.length,
    changes,
  };
}

export function selectOldBackupsForPrune(
  backups: ProductionBackupRecord[],
  keepLatest: number,
): { keep: ProductionBackupRecord[]; prune: ProductionBackupRecord[] } {
  const safeKeep = Math.max(1, Math.min(20, Math.floor(keepLatest)));
  const sorted = [...backups].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );
  return {
    keep: sorted.slice(0, safeKeep),
    prune: sorted.slice(safeKeep),
  };
}

export function evaluateAdminDiagnostics(input: {
  maintenanceMode: boolean;
  geminiConfigured: boolean;
  whatsappConnected: boolean;
  licenseTunnelSubdomainConfigured: boolean;
  licenseNodeTokenConfigured: boolean;
  instaboxConfigured: boolean;
  vpsOnlineCount: number;
  vpsTotalCount: number;
  tenantsTotal: number;
  expiredNeedingReconcile: number;
  backupsCount: number;
  dataDirBytes: number;
}): { overallStatus: 'ok' | 'warning' | 'critical'; checks: AdminDiagnosticItem[] } {
  const checks: AdminDiagnosticItem[] = [];

  checks.push({
    id: 'diag-runtime',
    subsystem: 'Servidor & Manutenção',
    status: input.maintenanceMode ? 'critical' : 'ok',
    summary: input.maintenanceMode ? 'Modo Manutenção ATIVO' : 'Operação normal',
    detail: input.maintenanceMode
      ? 'APIs de clientes estão pausadas com HTTP 503.'
      : 'Servidor respondendo normalmente todas as rotas.',
  });

  checks.push({
    id: 'diag-ai',
    subsystem: 'Motor de IA (Gemini)',
    status: input.geminiConfigured ? 'ok' : 'warning',
    summary: input.geminiConfigured ? 'Chave configurada' : 'Sem chave global',
    detail: input.geminiConfigured
      ? 'GEMINI_API_KEY presente no servidor para respostas, áudio e visão.'
      : 'Configure GEMINI_API_KEY em Variáveis (.env) para habilitar IA global.',
  });

  checks.push({
    id: 'diag-whatsapp',
    subsystem: 'WhatsApp (Baileys)',
    status: input.whatsappConnected ? 'ok' : 'warning',
    summary: input.whatsappConnected ? 'Sessão conectada' : 'Aguardando pareamento',
    detail: input.whatsappConnected
      ? 'Pelo menos uma sessão WhatsApp está conectada e pronta.'
      : 'Nenhuma sessão WhatsApp pareada neste momento.',
  });

  checks.push({
    id: 'diag-license-node',
    subsystem: 'Tunnel & Nó de Licenças',
    status:
      input.licenseTunnelSubdomainConfigured && input.licenseNodeTokenConfigured ? 'ok' : 'warning',
    summary:
      input.licenseTunnelSubdomainConfigured && input.licenseNodeTokenConfigured
        ? 'Subdomínio e token ativos'
        : 'Configuração parcial',
    detail: `Subdomínio: ${input.licenseTunnelSubdomainConfigured ? 'OK' : 'Pendente'} · Token do nó: ${input.licenseNodeTokenConfigured ? 'OK' : 'Pendente'} · Instabox API: ${input.instaboxConfigured ? 'OK' : 'Sem chave'}.`,
  });

  checks.push({
    id: 'diag-vps',
    subsystem: 'Frota VPS (Studio)',
    status:
      input.vpsTotalCount === 0 || input.vpsOnlineCount === input.vpsTotalCount ? 'ok' : 'warning',
    summary: `${input.vpsOnlineCount}/${input.vpsTotalCount} online`,
    detail:
      input.vpsOnlineCount === input.vpsTotalCount
        ? 'Todos os nós VPS cadastrados reportam status online.'
        : 'Um ou mais nós VPS estão degradados ou offline.',
  });

  checks.push({
    id: 'diag-licenses',
    subsystem: 'Consistência de Licenças',
    status: input.expiredNeedingReconcile > 0 ? 'warning' : 'ok',
    summary:
      input.expiredNeedingReconcile > 0
        ? `${input.expiredNeedingReconcile} vencida(s) para conciliar`
        : `${input.tenantsTotal} tenant(s) sincronizados`,
    detail:
      input.expiredNeedingReconcile > 0
        ? 'Use a ferramenta de conciliação em lote abaixo para atualizar licenças expiradas.'
        : 'Todos os status cadastrados batem com a data de expiração.',
  });

  checks.push({
    id: 'diag-storage',
    subsystem: 'Armazenamento & Backups',
    status: input.backupsCount > 0 ? 'ok' : 'warning',
    summary: `${input.backupsCount} backup(s) · ${Math.max(1, Math.round(input.dataDirBytes / 1024))} KB`,
    detail:
      input.backupsCount > 0
        ? 'Snapshots operacionais disponíveis na pasta /data/backups.'
        : 'Nenhum backup operacional gerado ainda.',
  });

  const hasCritical = checks.some((c) => c.status === 'critical');
  const hasWarning = checks.some((c) => c.status === 'warning');
  return {
    overallStatus: hasCritical ? 'critical' : hasWarning ? 'warning' : 'ok',
    checks,
  };
}
