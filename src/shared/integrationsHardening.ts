import { stripControlChars, type ValidationResult } from './teamOps.js';
import type { TenantAiKeyPublic } from './aiProviders.js';
import type { TenantWebhookPublic, WebhookDeliveryRecord } from './webhooks.js';
import type { ExternalToolIntegration } from './agentPlatform.js';
import type { WhatsAppSession } from './consortium.js';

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

export function filterTenantAiKeys(
  keys: readonly TenantAiKeyPublic[],
  filters: { search: string; status: 'todos' | 'ativas' | 'pausadas'; provider?: string },
): TenantAiKeyPublic[] {
  const q = filters.search.trim().toLowerCase();
  const provider = (filters.provider ?? 'todos').trim().toLowerCase();
  return keys.filter((key) => {
    if (filters.status === 'ativas' && !key.enabled) return false;
    if (filters.status === 'pausadas' && key.enabled) return false;
    if (provider && provider !== 'todos' && key.providerId.toLowerCase() !== provider) {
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
  filters: { search: string; status: 'todos' | 'ativos' | 'pausados' },
): TenantWebhookPublic[] {
  const q = filters.search.trim().toLowerCase();
  return webhooks.filter((wh) => {
    if (filters.status === 'ativos' && !wh.enabled) return false;
    if (filters.status === 'pausados' && wh.enabled) return false;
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
