import { stripControlChars, type ValidationResult } from './teamOps.js';
import type { TenantAiKeyPublic } from './aiProviders.js';
import type { TenantWebhookPublic, WebhookDeliveryRecord } from './webhooks.js';
import type { ExternalToolIntegration } from './agentPlatform.js';
import type { WhatsAppSession } from './consortium.js';
import type {
  BackorderApprovalRequest,
  ExternalStockConnectorConfig,
  ExternalStockItemSnapshot,
} from './externalStockApi.js';
import type { DriveFileSummary } from './googleWorkspace.js';

export const MAX_BULK_INTEGRATION_IDS = 50;
export const MAX_BULK_WEBHOOK_RETRIES = 10;

export type BulkIntegrationAction = 'enable' | 'disable' | 'delete';
export const BULK_INTEGRATION_ACTIONS: ReadonlySet<BulkIntegrationAction> = new Set([
  'enable',
  'disable',
  'delete',
]);

export function sanitizeIntegrationText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return stripControlChars(raw).trim().slice(0, maxLen);
}

export function validateBulkIntegrationIds<TAction extends string>(
  raw: Record<string, unknown>,
  validActions: ReadonlySet<TAction>,
  label = 'itens',
  maxIds = MAX_BULK_INTEGRATION_IDS,
): ValidationResult<{ ids: string[]; action: TAction }> {
  if (!Array.isArray(raw.ids) || raw.ids.length === 0) {
    return { ok: false, error: `Selecione pelo menos um registro em ${label}.` };
  }
  const uniqueIds = Array.from(
    new Set(
      raw.ids
        .filter((id): id is string => typeof id === 'string')
        .map((id) => sanitizeIntegrationText(id, 120))
        .filter(Boolean),
    ),
  );
  if (uniqueIds.length === 0) {
    return { ok: false, error: `Nenhum identificador válido foi informado para ${label}.` };
  }
  if (uniqueIds.length > maxIds) {
    return {
      ok: false,
      error: `Execute ações em lote para no máximo ${maxIds} ${label} por vez.`,
    };
  }
  const action = raw.action as TAction;
  if (typeof raw.action !== 'string' || !validActions.has(action)) {
    return { ok: false, error: `Ação em lote inválida para ${label}.` };
  }
  return { ok: true, value: { ids: uniqueIds, action } };
}

export function validateBulkWebhookRetryIds(
  raw: Record<string, unknown>,
  maxIds = MAX_BULK_WEBHOOK_RETRIES,
): ValidationResult<{ deliveryIds: string[] }> {
  const rawList = Array.isArray(raw.deliveryIds) ? raw.deliveryIds : raw.ids;
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return { ok: false, error: 'Selecione pelo menos uma entrega com falha para reenviar.' };
  }
  const uniqueIds = Array.from(
    new Set(
      rawList
        .filter((id): id is string => typeof id === 'string')
        .map((id) => sanitizeIntegrationText(id, 120))
        .filter(Boolean),
    ),
  );
  if (uniqueIds.length === 0) {
    return { ok: false, error: 'Nenhum identificador de entrega válido foi informado.' };
  }
  if (uniqueIds.length > maxIds) {
    return {
      ok: false,
      error: `Reenvie no máximo ${maxIds} entregas com falha por lote.`,
    };
  }
  return { ok: true, value: { deliveryIds: uniqueIds } };
}

export interface ApiKeyOpsMetrics {
  totalKeys: number;
  activeKeys: number;
  pausedKeys: number;
  uniqueProviders: number;
  testedOkCount: number;
  testedErrorCount: number;
}

export function computeApiKeyOpsMetrics(
  keys: readonly TenantAiKeyPublic[],
): ApiKeyOpsMetrics {
  const providers = new Set<string>();
  let activeKeys = 0;
  let testedOkCount = 0;
  let testedErrorCount = 0;

  for (const key of keys) {
    providers.add(key.providerId.toLowerCase());
    if (key.enabled) activeKeys += 1;
    if (key.lastTestOk === true) testedOkCount += 1;
    else if (key.lastTestOk === false) testedErrorCount += 1;
  }

  return {
    totalKeys: keys.length,
    activeKeys,
    pausedKeys: keys.length - activeKeys,
    uniqueProviders: providers.size,
    testedOkCount,
    testedErrorCount,
  };
}

export interface WebhookOpsMetrics {
  totalEndpoints: number;
  activeEndpoints: number;
  pausedEndpoints: number;
  totalDeliveries: number;
  deliveredCount: number;
  failedCount: number;
  deliveryRatePercent: number;
  avgLatencyMs: number;
}

export function computeWebhookOpsMetrics(
  webhooks: readonly TenantWebhookPublic[],
  deliveries: readonly WebhookDeliveryRecord[],
): WebhookOpsMetrics {
  let activeEndpoints = 0;
  for (const wh of webhooks) {
    if (wh.enabled) activeEndpoints += 1;
  }

  let deliveredCount = 0;
  let failedCount = 0;
  let latencySum = 0;
  let latencyCount = 0;
  for (const d of deliveries) {
    if (d.status === 'delivered') deliveredCount += 1;
    else failedCount += 1;
    if (typeof d.latencyMs === 'number' && Number.isFinite(d.latencyMs) && d.latencyMs >= 0) {
      latencySum += d.latencyMs;
      latencyCount += 1;
    }
  }

  const totalDeliveries = deliveries.length;
  const deliveryRatePercent =
    totalDeliveries > 0 ? Math.round((deliveredCount / totalDeliveries) * 100) : 100;
  const avgLatencyMs = latencyCount > 0 ? Math.round(latencySum / latencyCount) : 0;

  return {
    totalEndpoints: webhooks.length,
    activeEndpoints,
    pausedEndpoints: webhooks.length - activeEndpoints,
    totalDeliveries,
    deliveredCount,
    failedCount,
    deliveryRatePercent,
    avgLatencyMs,
  };
}

export function filterTenantAiKeys(
  keys: readonly TenantAiKeyPublic[],
  filters: {
    search: string;
    status: 'todos' | 'ativas' | 'pausadas';
    provider?: string;
    role?: string;
  },
): TenantAiKeyPublic[] {
  const q = filters.search.trim().toLowerCase();
  const provider = (filters.provider ?? 'todos').trim().toLowerCase();
  const role = (filters.role ?? 'todos').trim().toLowerCase();
  return keys.filter((key) => {
    if (filters.status === 'ativas' && !key.enabled) return false;
    if (filters.status === 'pausadas' && key.enabled) return false;
    if (provider && provider !== 'todos' && key.providerId.toLowerCase() !== provider) {
      return false;
    }
    if (role && role !== 'todos' && key.role.toLowerCase() !== role) {
      return false;
    }
    if (!q) return true;
    return (
      key.label.toLowerCase().includes(q) ||
      key.providerId.toLowerCase().includes(q) ||
      key.model.toLowerCase().includes(q) ||
      key.role.toLowerCase().includes(q) ||
      key.maskedKey.toLowerCase().includes(q)
    );
  });
}

export function filterTenantWebhooks(
  webhooks: readonly TenantWebhookPublic[],
  filters: {
    search: string;
    status: 'todos' | 'ativos' | 'pausados';
    system?: string;
  },
): TenantWebhookPublic[] {
  const q = filters.search.trim().toLowerCase();
  const system = (filters.system ?? 'todos').trim().toLowerCase();
  return webhooks.filter((wh) => {
    if (filters.status === 'ativos' && !wh.enabled) return false;
    if (filters.status === 'pausados' && wh.enabled) return false;
    if (system && system !== 'todos' && wh.targetSystem.toLowerCase() !== system) {
      return false;
    }
    if (!q) return true;
    return (
      wh.name.toLowerCase().includes(q) ||
      wh.targetSystem.toLowerCase().includes(q) ||
      wh.url.toLowerCase().includes(q) ||
      wh.events.some((e) => e.toLowerCase().includes(q))
    );
  });
}

export function filterExternalTools(
  tools: readonly ExternalToolIntegration[],
  filters: { search: string; status: 'todos' | 'ativas' | 'pausadas' },
): ExternalToolIntegration[] {
  const q = filters.search.trim().toLowerCase();
  return tools.filter((tool) => {
    if (filters.status === 'ativas' && !tool.enabled) return false;
    if (filters.status === 'pausadas' && tool.enabled) return false;
    if (!q) return true;
    return (
      tool.name.toLowerCase().includes(q) ||
      tool.description.toLowerCase().includes(q) ||
      tool.url.toLowerCase().includes(q) ||
      tool.method.toLowerCase().includes(q)
    );
  });
}

export function filterWhatsAppSessions(
  sessions: readonly WhatsAppSession[],
  filters: { search: string; status: 'todos' | 'conectadas' | 'pendentes' },
): WhatsAppSession[] {
  const q = filters.search.trim().toLowerCase();
  return sessions.filter((s) => {
    const isConnected = s.status === 'conectado';
    if (filters.status === 'conectadas' && !isConnected) return false;
    if (filters.status === 'pendentes' && isConnected) return false;
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.phone.toLowerCase().includes(q) ||
      (s.connectedPhone ?? '').toLowerCase().includes(q) ||
      (s.accountType ?? '').toLowerCase().includes(q) ||
      s.status.toLowerCase().includes(q)
    );
  });
}

export function escapeIntegrationCsvCell(
  raw: string | number | boolean | null | undefined,
): string {
  const str = String(raw ?? '').replace(/\r?\n/g, ' ').trim();
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (safe.includes(',') || safe.includes('"') || safe.includes(';')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function buildCsvDocument(headers: string[], rows: Array<Array<string | number | boolean | null | undefined>>): string {
  const bodyRows = rows.map((row) => row.map(escapeIntegrationCsvCell).join(','));
  return `\uFEFF${[headers.join(','), ...bodyRows].join('\n')}`;
}

export function exportAiKeysToCsv(keys: readonly TenantAiKeyPublic[]): string {
  return buildCsvDocument(
    [
      'ID',
      'Rotulo',
      'Provedor',
      'Modelo',
      'Funcao',
      'Prioridade',
      'Padrao',
      'Status',
      'Chave_Mascarada',
      'Ultimo_Teste',
      'Mensagem_Teste',
      'Latencia_ms',
      'Criado_Em',
    ],
    keys.map((k) => [
      k.id,
      k.label,
      k.providerId,
      k.model,
      k.role,
      k.priority,
      k.isDefault ? 'Sim' : 'Nao',
      k.enabled ? 'Ativa' : 'Pausada',
      k.maskedKey,
      k.lastTestOk === true ? 'OK' : k.lastTestOk === false ? 'Erro' : 'Nao testada',
      k.lastTestMessage ?? '',
      k.lastLatencyMs ?? '',
      k.createdAt,
    ]),
  );
}

export function exportWebhooksToCsv(webhooks: readonly TenantWebhookPublic[]): string {
  return buildCsvDocument(
    [
      'ID',
      'Nome',
      'Sistema_Destino',
      'URL',
      'Status',
      'Eventos',
      'Segredo_Mascarado',
      'Entregas_OK',
      'Falhas',
      'Ultimo_HTTP',
      'Ultimo_Envio',
      'Ultimo_Erro',
    ],
    webhooks.map((w) => [
      w.id,
      w.name,
      w.targetSystem,
      w.url,
      w.enabled ? 'Ativo' : 'Pausado',
      w.events.join(' | '),
      w.maskedSecret,
      w.successCount,
      w.failureCount,
      w.lastStatusCode ?? '',
      w.lastDeliveryAt ?? '',
      w.lastErrorMessage ?? '',
    ]),
  );
}

export function exportWebhookDeliveriesToCsv(
  deliveries: readonly WebhookDeliveryRecord[],
): string {
  return buildCsvDocument(
    [
      'ID',
      'Webhook',
      'Evento',
      'Origem',
      'Status',
      'HTTP_Status',
      'Latencia_ms',
      'Destino',
      'Ocorreu_Em',
      'Resposta',
    ],
    deliveries.map((d) => [
      d.id,
      d.webhookName,
      d.event,
      d.triggeredBy,
      d.status === 'delivered' ? 'Entregue' : 'Falha',
      d.httpStatus ?? '',
      d.latencyMs,
      d.targetUrl,
      d.occurredAt,
      d.responsePreview,
    ]),
  );
}

export function exportExternalToolsToCsv(
  tools: readonly ExternalToolIntegration[],
): string {
  return buildCsvDocument(
    ['ID', 'Nome', 'Metodo', 'URL', 'Status', 'Descricao', 'Ultimo_Status', 'Ultimo_Teste'],
    tools.map((t) => [
      t.id,
      t.name,
      t.method,
      t.url,
      t.enabled ? 'Ativa' : 'Pausada',
      t.description,
      t.lastStatus ?? '',
      t.lastTestedAt ?? '',
    ]),
  );
}

export function exportWhatsAppSessionsToCsv(
  sessions: readonly WhatsAppSession[],
): string {
  return buildCsvDocument(
    [
      'ID',
      'Nome',
      'Numero_Configurado',
      'Numero_Conectado',
      'Status',
      'Tipo_Conta',
      'Mensagens_Hoje',
      'Ultima_Sincronizacao',
      'Ultimo_Erro',
    ],
    sessions.map((s) => [
      s.id,
      s.name,
      s.phone,
      s.connectedPhone ?? '',
      s.status,
      s.accountType ?? 'unknown',
      s.messagesToday,
      s.lastSync,
      s.lastError ?? '',
    ]),
  );
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  const safeName = filename.replace(/[^a-zA-Z0-9._-]+/g, '-');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', safeName);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* -------------------------------------------------------------------------- */
/*  External Stock & Backorder Queue Helpers                                  */
/* -------------------------------------------------------------------------- */

export type BulkBackorderAction =
  | 'approve_supplier'
  | 'approve_manager'
  | 'mark_notified'
  | 'reject'
  | 'delete';

export const BULK_BACKORDER_ACTIONS: ReadonlySet<BulkBackorderAction> = new Set([
  'approve_supplier',
  'approve_manager',
  'mark_notified',
  'reject',
  'delete',
]);

export function validateBulkBackorderAction(
  raw: Record<string, unknown>,
): ValidationResult<{ ids: string[]; action: BulkBackorderAction; managerNote?: string }> {
  const base = validateBulkIntegrationIds(
    raw,
    BULK_BACKORDER_ACTIONS,
    'solicitações sob encomenda',
    MAX_BULK_INTEGRATION_IDS,
  );
  if (!base.ok) return base;
  const managerNote = sanitizeIntegrationText(raw.managerNote, 240);
  return {
    ok: true,
    value: {
      ids: base.value.ids,
      action: base.value.action,
      ...(managerNote ? { managerNote } : {}),
    },
  };
}

export interface ExternalStockSummary {
  scannedCount: number;
  inStockCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  totalBackorders: number;
  pendingBackorders: number;
  approvedBackorders: number;
  notifiedBackorders: number;
  rejectedBackorders: number;
  pendingValueBRL: number;
}

export function computeExternalStockSummary(
  config: Pick<ExternalStockConnectorConfig, 'storefrontScannedItems' | 'backorderRequests'>,
): ExternalStockSummary {
  const scanned = config.storefrontScannedItems ?? [];
  let inStockCount = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  for (const item of scanned) {
    if (item.availableQty <= 0) {
      outOfStockCount += 1;
    } else if (item.availableQty <= 3) {
      lowStockCount += 1;
    } else {
      inStockCount += 1;
    }
  }

  let pendingBackorders = 0;
  let approvedBackorders = 0;
  let notifiedBackorders = 0;
  let rejectedBackorders = 0;
  let pendingValueBRL = 0;

  for (const req of config.backorderRequests) {
    if (req.status === 'aguardando_fornecedor' || req.status === 'aguardando_gerente') {
      pendingBackorders += 1;
      const unit = req.supplierQuoteBRL ?? req.estimatedUnitPriceBRL;
      pendingValueBRL += unit * req.quantity;
    } else if (req.status === 'aprovado') {
      approvedBackorders += 1;
    } else if (req.status === 'cliente_notificado') {
      notifiedBackorders += 1;
    } else if (req.status === 'recusado') {
      rejectedBackorders += 1;
    }
  }

  return {
    scannedCount: scanned.length,
    inStockCount,
    lowStockCount,
    outOfStockCount,
    totalBackorders: config.backorderRequests.length,
    pendingBackorders,
    approvedBackorders,
    notifiedBackorders,
    rejectedBackorders,
    pendingValueBRL: Number(pendingValueBRL.toFixed(2)),
  };
}

export type BackorderStatusFilter =
  | 'todos'
  | 'pendentes'
  | BackorderApprovalRequest['status'];

export function filterBackorderRequests(
  requests: readonly BackorderApprovalRequest[],
  filters: { search: string; status: BackorderStatusFilter },
): BackorderApprovalRequest[] {
  const q = filters.search.trim().toLowerCase();
  return requests.filter((req) => {
    if (filters.status === 'pendentes') {
      if (req.status !== 'aguardando_fornecedor' && req.status !== 'aguardando_gerente') {
        return false;
      }
    } else if (filters.status !== 'todos' && req.status !== filters.status) {
      return false;
    }
    if (!q) return true;
    return (
      req.sku.toLowerCase().includes(q) ||
      req.productName.toLowerCase().includes(q) ||
      req.customerName.toLowerCase().includes(q) ||
      req.supplierName.toLowerCase().includes(q) ||
      req.status.toLowerCase().includes(q)
    );
  });
}

export type ScannedStockFilter = 'todos' | 'em_estoque' | 'baixo' | 'zerado';

export function filterScannedStockItems(
  items: readonly ExternalStockItemSnapshot[],
  filters: { search: string; stockStatus: ScannedStockFilter },
): ExternalStockItemSnapshot[] {
  const q = filters.search.trim().toLowerCase();
  return items.filter((item) => {
    if (filters.stockStatus === 'zerado' && item.availableQty > 0) return false;
    if (filters.stockStatus === 'baixo' && (item.availableQty <= 0 || item.availableQty > 3)) {
      return false;
    }
    if (filters.stockStatus === 'em_estoque' && item.availableQty <= 0) return false;
    if (!q) return true;
    return (
      item.sku.toLowerCase().includes(q) ||
      item.name.toLowerCase().includes(q) ||
      (item.category ?? '').toLowerCase().includes(q) ||
      (item.warehouse ?? '').toLowerCase().includes(q)
    );
  });
}

export function exportBackordersToCsv(
  requests: readonly BackorderApprovalRequest[],
): string {
  return buildCsvDocument(
    [
      'ID',
      'SKU',
      'Produto',
      'Cliente',
      'Quantidade',
      'Preco_Unitario_BRL',
      'Total_BRL',
      'Fornecedor',
      'Prazo_Dias_Uteis',
      'Exige_Aval_Gerente',
      'Status',
      'Observacao_Gerente',
      'Criado_Em',
      'Atualizado_Em',
    ],
    requests.map((r) => {
      const unitPrice = r.supplierQuoteBRL ?? r.estimatedUnitPriceBRL;
      return [
        r.id,
        r.sku,
        r.productName,
        r.customerName,
        r.quantity,
        unitPrice.toFixed(2),
        (unitPrice * r.quantity).toFixed(2),
        r.supplierName,
        r.supplierEtaDays,
        r.requiresManagerApproval ? 'Sim' : 'Nao',
        r.status,
        r.managerNote ?? '',
        r.createdAt,
        r.updatedAt,
      ];
    }),
  );
}

export function exportScannedStockToCsv(
  items: readonly ExternalStockItemSnapshot[],
): string {
  return buildCsvDocument(
    ['SKU', 'Produto', 'Categoria', 'Preco_BRL', 'Saldo_Disponivel', 'Deposito', 'Status_Estoque'],
    items.map((item) => [
      item.sku,
      item.name,
      item.category,
      item.priceBRL.toFixed(2),
      item.availableQty,
      item.warehouse ?? '',
      item.availableQty <= 0
        ? 'Zerado'
        : item.availableQty <= 3
          ? 'Baixo'
          : 'Em estoque',
    ]),
  );
}

/* -------------------------------------------------------------------------- */
/*  Google Workspace Drive Files Helpers                                      */
/* -------------------------------------------------------------------------- */

export interface DriveFilesSummary {
  total: number;
  folders: number;
  spreadsheets: number;
  scripts: number;
  others: number;
}

export function computeDriveFilesSummary(
  files: readonly DriveFileSummary[],
): DriveFilesSummary {
  let folders = 0;
  let spreadsheets = 0;
  let scripts = 0;
  let others = 0;

  for (const f of files) {
    if (f.mimeType === 'application/vnd.google-apps.folder') {
      folders += 1;
    } else if (f.mimeType === 'application/vnd.google-apps.spreadsheet') {
      spreadsheets += 1;
    } else if (
      f.mimeType === 'application/vnd.google-apps.script' ||
      f.name.toLowerCase().endsWith('.gs')
    ) {
      scripts += 1;
    } else {
      others += 1;
    }
  }

  return {
    total: files.length,
    folders,
    spreadsheets,
    scripts,
    others,
  };
}

export type DriveFileTypeFilter = 'todos' | 'pastas' | 'planilhas' | 'scripts';

export function filterDriveFiles(
  files: readonly DriveFileSummary[],
  filters: { search: string; type: DriveFileTypeFilter },
): DriveFileSummary[] {
  const q = filters.search.trim().toLowerCase();
  return files.filter((f) => {
    const isFolder = f.mimeType === 'application/vnd.google-apps.folder';
    const isSheet = f.mimeType === 'application/vnd.google-apps.spreadsheet';
    const isScript =
      f.mimeType === 'application/vnd.google-apps.script' ||
      f.name.toLowerCase().endsWith('.gs');

    if (filters.type === 'pastas' && !isFolder) return false;
    if (filters.type === 'planilhas' && !isSheet) return false;
    if (filters.type === 'scripts' && !isScript) return false;
    if (!q) return true;
    return f.name.toLowerCase().includes(q) || f.mimeType.toLowerCase().includes(q);
  });
}

export function exportDriveFilesToCsv(files: readonly DriveFileSummary[]): string {
  return buildCsvDocument(
    ['ID', 'Nome', 'Tipo', 'MIME_Type', 'Modificado_Em', 'Link_Visualizacao'],
    files.map((f) => {
      const typeLabel =
        f.mimeType === 'application/vnd.google-apps.folder'
          ? 'Pasta Drive'
          : f.mimeType === 'application/vnd.google-apps.spreadsheet'
            ? 'Google Sheets'
            : f.mimeType === 'application/vnd.google-apps.script' ||
                f.name.toLowerCase().endsWith('.gs')
              ? 'Apps Script'
              : 'Arquivo Drive';
      return [
        f.id,
        f.name,
        typeLabel,
        f.mimeType,
        f.modifiedTime ?? '',
        f.webViewLink ?? '',
      ];
    }),
  );
}
