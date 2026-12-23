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
      const nextStatus: LicenseStatus =
        tenant.licenseStatus === 'expirada' || tenant.licenseStatus === 'carencia'
          ? tenant.planId === 'trial'
            ? 'trial'
            : 'ativa'
          : tenant.licenseStatus;
      changes.push({
        tenantId: tenant.id,
        companyName: tenant.companyName,
        previousStatus: tenant.licenseStatus,
        nextStatus,
        previousExpiresAt: tenant.expiresAt,
        nextExpiresAt,
        reason:
          nextStatus !== tenant.licenseStatus
            ? `Validade estendida em +${input.daysToAdd} dia(s) e status restaurado para ${nextStatus}.`
            : `Validade estendida em +${input.daysToAdd} dia(s).`,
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

export type SelectedTenantBulkAction =
  | 'renew_30'
  | 'renew_90'
  | 'reactivate'
  | 'suspend'
  | 'ensure_serial';

export const VALID_SELECTED_TENANT_BULK_ACTIONS: SelectedTenantBulkAction[] = [
  'renew_30',
  'renew_90',
  'reactivate',
  'suspend',
  'ensure_serial',
];

export interface ValidatedSelectedTenantBulkInput {
  action: SelectedTenantBulkAction;
  tenantIds: string[];
  force: boolean;
}

export function validateSelectedTenantBulkInput(
  raw: unknown,
): { valid: true; input: ValidatedSelectedTenantBulkInput } | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Dados da ação em lote inválidos.' };
  }
  const body = raw as Record<string, unknown>;
  const action = String(body.action ?? '') as SelectedTenantBulkAction;
  if (!VALID_SELECTED_TENANT_BULK_ACTIONS.includes(action)) {
    return { valid: false, error: 'Ação em lote de licenças inválida.' };
  }
  if (!Array.isArray(body.tenantIds)) {
    return { valid: false, error: 'Selecione ao menos um tenant.' };
  }
  const uniqueIds = Array.from(
    new Set(
      body.tenantIds
        .filter((v): v is string => typeof v === 'string')
        .map((v) => v.trim())
        .filter(Boolean),
    ),
  );
  if (uniqueIds.length === 0) {
    return { valid: false, error: 'Selecione ao menos um tenant válido.' };
  }
  if (uniqueIds.length > 200) {
    return { valid: false, error: 'Limite máximo de 200 tenants por ação em lote.' };
  }
  return {
    valid: true,
    input: {
      action,
      tenantIds: uniqueIds,
      force: Boolean(body.force),
    },
  };
}

export type TenantQuickStatusFilter = 'todos' | LicenseStatus | 'vencendo';
export type TenantSortKey =
  | 'company_asc'
  | 'expires_asc'
  | 'usage_desc'
  | 'mrr_desc'
  | 'heartbeat_desc';

export interface TenantFleetAlertsSummary {
  expiringSoonCount: number;
  highQuotaCount: number;
  attentionCount: number;
}

export function computeTenantFleetAlerts(
  tenants: TenantRecord[],
  now: Date = new Date(),
): TenantFleetAlertsSummary {
  let expiringSoonCount = 0;
  let highQuotaCount = 0;
  let attentionCount = 0;

  for (const tenant of tenants) {
    const evalRes = evaluateLicenseStatus(tenant, now);
    const plan = PLAN_SPECS[tenant.planId];
    const limit = plan?.monthlyMessagesLimit ?? 0;
    const usagePct = limit > 0 ? Math.min(100, Math.round((tenant.telemetry.messagesText / limit) * 100)) : 0;

    if (evalRes.allowed && evalRes.daysRemaining > 0 && evalRes.daysRemaining <= 7) {
      expiringSoonCount += 1;
    }
    if (usagePct >= 80) {
      highQuotaCount += 1;
    }
    if (
      evalRes.effectiveStatus === 'carencia' ||
      evalRes.effectiveStatus === 'suspensa' ||
      evalRes.effectiveStatus === 'expirada'
    ) {
      attentionCount += 1;
    }
  }

  return { expiringSoonCount, highQuotaCount, attentionCount };
}

export function filterAndSortTenants<
  T extends { tenant: TenantRecord; evalRes: ReturnType<typeof evaluateLicenseStatus> },
>(
  entries: T[],
  options: {
    search?: string;
    statusFilter?: TenantQuickStatusFilter;
    nicheFilter?: string;
    sortBy?: TenantSortKey;
  },
): T[] {
  const q = (options.search ?? '').trim().toLowerCase();
  const statusFilter = options.statusFilter ?? 'todos';
  const nicheFilter = options.nicheFilter ?? 'todos';
  const sortBy = options.sortBy ?? 'company_asc';

  const filtered = entries.filter(({ tenant, evalRes }) => {
    if (statusFilter === 'vencendo') {
      const isExpiringSoon =
        evalRes.allowed && evalRes.daysRemaining > 0 && evalRes.daysRemaining <= 7;
      if (!isExpiringSoon && evalRes.effectiveStatus !== 'carencia') return false;
    } else if (statusFilter !== 'todos' && evalRes.effectiveStatus !== statusFilter) {
      return false;
    }
    if (nicheFilter !== 'todos' && tenant.nicheId !== nicheFilter) return false;
    if (!q) return true;
    return (
      tenant.companyName.toLowerCase().includes(q) ||
      tenant.ownerName.toLowerCase().includes(q) ||
      tenant.ownerEmail.toLowerCase().includes(q) ||
      tenant.licenseKey.toLowerCase().includes(q) ||
      (tenant.installSerial ?? '').toLowerCase().includes(q)
    );
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (sortBy === 'expires_asc') {
      return (Date.parse(a.tenant.expiresAt) || 0) - (Date.parse(b.tenant.expiresAt) || 0);
    }
    if (sortBy === 'usage_desc') {
      const aLim = PLAN_SPECS[a.tenant.planId]?.monthlyMessagesLimit || 1;
      const bLim = PLAN_SPECS[b.tenant.planId]?.monthlyMessagesLimit || 1;
      return b.tenant.telemetry.messagesText / bLim - a.tenant.telemetry.messagesText / aLim;
    }
    if (sortBy === 'mrr_desc') {
      const aVal = PLAN_SPECS[a.tenant.planId]?.monthlyPriceBRL ?? 0;
      const bVal = PLAN_SPECS[b.tenant.planId]?.monthlyPriceBRL ?? 0;
      return bVal - aVal;
    }
    if (sortBy === 'heartbeat_desc') {
      return (
        (Date.parse(b.tenant.telemetry.lastHeartbeatAt) || 0) -
        (Date.parse(a.tenant.telemetry.lastHeartbeatAt) || 0)
      );
    }
    return a.tenant.companyName.localeCompare(b.tenant.companyName, 'pt-BR');
  });

  return sorted;
}

export type HeaderAuditStatus = 'ok' | 'warning' | 'critical';

export type HeaderAuditItemKind =
  | 'expirada'
  | 'suspensa'
  | 'carencia'
  | 'expiring'
  | 'stale_heartbeat';

export interface HeaderAuditAlertItem {
  tenantId: string;
  companyName: string;
  kind: HeaderAuditItemKind;
  label: string;
  detail: string;
  daysRemaining: number;
  hoursSinceHeartbeat: number | null;
  monthlyPriceBRL: number;
  priority: number;
}

export interface HeaderAuditSummary {
  generatedAt: string;
  status: HeaderAuditStatus;
  totalTenants: number;
  inactiveCount: number;
  blockedOrGraceCount: number;
  expiredCount: number;
  staleHeartbeatCount: number;
  expiringCount: number;
  criticalExpiringCount: number;
  mrrAtRiskBRL: number;
  recommendedInactiveFilter: TenantQuickStatusFilter;
  items: HeaderAuditAlertItem[];
}

export function computeHeaderAuditSummary(
  tenants: TenantRecord[],
  now: Date = new Date(),
  options?: { staleThresholdHours?: number; expiringWindowDays?: number },
): HeaderAuditSummary {
  const nowMs = now.getTime();
  const staleThresholdHours = options?.staleThresholdHours ?? 24;
  const expiringWindowDays = options?.expiringWindowDays ?? 7;

  let blockedOrGraceCount = 0;
  let staleHeartbeatCount = 0;
  let expiringCount = 0;
  let criticalExpiringCount = 0;
  let suspendedCount = 0;
  let expiredCount = 0;
  let graceCount = 0;

  const inactiveIds = new Set<string>();
  const atRiskIds = new Set<string>();
  const items: HeaderAuditAlertItem[] = [];

  for (const tenant of tenants) {
    const evalRes = evaluateLicenseStatus(tenant, now);
    const planPrice = PLAN_SPECS[tenant.planId]?.monthlyPriceBRL ?? 0;

    const hbMs = Date.parse(tenant.telemetry?.lastHeartbeatAt ?? '');
    const hasValidHb = Number.isFinite(hbMs) && hbMs > 0;
    const hoursSinceHeartbeat = hasValidHb
      ? Math.max(0, Math.floor((nowMs - hbMs) / 3_600_000))
      : null;
    const isHeartbeatStale =
      hoursSinceHeartbeat === null || hoursSinceHeartbeat >= staleThresholdHours;

    const blockedKind: 'expirada' | 'suspensa' | 'carencia' | null =
      evalRes.effectiveStatus === 'suspensa' ||
      evalRes.effectiveStatus === 'expirada' ||
      evalRes.effectiveStatus === 'carencia'
        ? evalRes.effectiveStatus
        : null;

    if (blockedKind !== null) {
      blockedOrGraceCount += 1;
      inactiveIds.add(tenant.id);
      atRiskIds.add(tenant.id);

      if (blockedKind === 'suspensa') suspendedCount += 1;
      if (blockedKind === 'expirada') expiredCount += 1;
      if (blockedKind === 'carencia') graceCount += 1;

      const label =
        blockedKind === 'expirada'
          ? 'Expirada'
          : blockedKind === 'suspensa'
            ? 'Suspensa'
            : 'Em carência';
      const detail =
        blockedKind === 'carencia'
          ? `Prazo vencido · carência ativa`
          : blockedKind === 'expirada'
            ? 'Licença vencida e bloqueada'
            : 'Acesso suspenso manualmente';

      items.push({
        tenantId: tenant.id,
        companyName: tenant.companyName,
        kind: blockedKind,
        label,
        detail,
        daysRemaining: evalRes.daysRemaining,
        hoursSinceHeartbeat,
        monthlyPriceBRL: planPrice,
        priority: blockedKind === 'carencia' ? 2 : 1,
      });
      continue;
    }

    const isExpiringSoon =
      evalRes.allowed &&
      evalRes.daysRemaining >= 0 &&
      evalRes.daysRemaining <= expiringWindowDays;

    if (isExpiringSoon) {
      expiringCount += 1;
      atRiskIds.add(tenant.id);
      if (evalRes.daysRemaining <= 2) criticalExpiringCount += 1;

      const label =
        evalRes.daysRemaining === 0
          ? 'Vence hoje'
          : `Vence em ${evalRes.daysRemaining}d`;
      items.push({
        tenantId: tenant.id,
        companyName: tenant.companyName,
        kind: 'expiring',
        label,
        detail: isHeartbeatStale
          ? hoursSinceHeartbeat === null
            ? 'Licença próxima do vencimento · sem sinal'
            : `Vence em breve · sem sinal há ${hoursSinceHeartbeat}h`
          : 'Renove antes do bloqueio automático',
        daysRemaining: evalRes.daysRemaining,
        hoursSinceHeartbeat,
        monthlyPriceBRL: planPrice,
        priority: evalRes.daysRemaining <= 2 ? 2.5 : 3,
      });
    }

    if (isHeartbeatStale) {
      staleHeartbeatCount += 1;
      inactiveIds.add(tenant.id);
      atRiskIds.add(tenant.id);

      if (!isExpiringSoon) {
        const label =
          hoursSinceHeartbeat === null
            ? 'Sem sinal'
            : hoursSinceHeartbeat >= 48
              ? `Inativo ${Math.floor(hoursSinceHeartbeat / 24)}d`
              : `Sem sinal ${hoursSinceHeartbeat}h`;
        items.push({
          tenantId: tenant.id,
          companyName: tenant.companyName,
          kind: 'stale_heartbeat',
          label,
          detail:
            hoursSinceHeartbeat === null
              ? 'Nenhum heartbeat registrado'
              : `Último heartbeat há ${hoursSinceHeartbeat}h`,
          daysRemaining: evalRes.daysRemaining,
          hoursSinceHeartbeat,
          monthlyPriceBRL: planPrice,
          priority: 4,
        });
      }
    }
  }

  items.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (a.kind === 'expiring' && b.kind === 'expiring') {
      return a.daysRemaining - b.daysRemaining;
    }
    const aHb = a.hoursSinceHeartbeat ?? Number.MAX_SAFE_INTEGER;
    const bHb = b.hoursSinceHeartbeat ?? Number.MAX_SAFE_INTEGER;
    if (a.kind === 'stale_heartbeat' && b.kind === 'stale_heartbeat') {
      return bHb - aHb;
    }
    return a.companyName.localeCompare(b.companyName, 'pt-BR');
  });

  let mrrAtRiskBRL = 0;
  for (const tenant of tenants) {
    if (atRiskIds.has(tenant.id)) {
      mrrAtRiskBRL += PLAN_SPECS[tenant.planId]?.monthlyPriceBRL ?? 0;
    }
  }

  const inactiveCount = inactiveIds.size;
  const status: HeaderAuditStatus =
    blockedOrGraceCount > 0 || criticalExpiringCount > 0
      ? 'critical'
      : inactiveCount > 0 || expiringCount > 0
        ? 'warning'
        : 'ok';

  const recommendedInactiveFilter: TenantQuickStatusFilter =
    expiredCount > 0
      ? 'expirada'
      : suspendedCount > 0
        ? 'suspensa'
        : graceCount > 0
          ? 'carencia'
          : 'todos';

  return {
    generatedAt: now.toISOString(),
    status,
    totalTenants: tenants.length,
    inactiveCount,
    blockedOrGraceCount,
    expiredCount,
    staleHeartbeatCount,
    expiringCount,
    criticalExpiringCount,
    mrrAtRiskBRL,
    recommendedInactiveFilter,
    items,
  };
}

