import {
  formatBRL,
  type Invoice,
  type InvoiceStatus,
  type Lead,
  type LeadStage,
} from './consortium.js';
import { isLeadLost } from './crm.js';
import { filterLeadsForCampaign } from './broadcastCampaigns.js';
import {
  isWithinQuietHours,
  normalizePhoneDigits,
  stripControlChars,
  type ValidationResult,
} from './teamOps.js';

export const MAX_INVOICE_AMOUNT_BRL = 50_000_000;
export const MAX_BULK_INVOICE_IDS = 50;
export const MAX_AGENT_TEST_MSG_LEN = 2000;
export const MAX_AGENT_PROMPT_LEN = 8000;
export const MAX_BOT_COMMAND_LEN = 1000;

export function isValidIsoDateYMD(raw: string): boolean {
  const trimmed = raw.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function formatCurrentLocalDateTime(now: Date = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

export function formatCurrentIsoDateYMD(now: Date = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function generateUniqueInvoiceId(
  existingIds: ReadonlyArray<string>,
  now: Date = new Date(),
): string {
  const year = now.getFullYear();
  const prefix = `FAT-${year}-`;
  const used = new Set(existingIds);
  let maxNum = 84;
  for (const id of existingIds) {
    if (id.startsWith(prefix)) {
      const tail = Number(id.slice(prefix.length));
      if (Number.isInteger(tail) && tail > maxNum) maxNum = tail;
    }
  }
  let candidateNum = maxNum + 1;
  let candidate = `${prefix}${String(candidateNum).padStart(3, '0')}`;
  while (used.has(candidate)) {
    candidateNum += 1;
    candidate = `${prefix}${String(candidateNum).padStart(3, '0')}`;
  }
  return candidate;
}

export interface ValidatedInvoiceCreate {
  customerName: string;
  description: string;
  amount: number;
  dueDate: string;
  leadId: string;
}

export function validateInvoiceCreateInput(
  raw: Record<string, unknown>,
): ValidationResult<ValidatedInvoiceCreate> {
  const customerName = stripControlChars(
    typeof raw.customerName === 'string' ? raw.customerName.trim() : '',
  );
  const description = stripControlChars(
    typeof raw.description === 'string' ? raw.description.trim() : '',
  );
  const amount = Number(raw.amount);
  const rawDue = typeof raw.dueDate === 'string' ? raw.dueDate.trim() : '';
  const dueDate = rawDue || formatCurrentIsoDateYMD(new Date(Date.now() + 7 * 86_400_000));
  const leadId = stripControlChars(typeof raw.leadId === 'string' ? raw.leadId.trim() : '').slice(0, 100);

  if (customerName.length < 2 || customerName.length > 100) {
    return { ok: false, error: 'Informe o nome do cliente (entre 2 e 100 caracteres).' };
  }
  if (description.length < 3 || description.length > 200) {
    return { ok: false, error: 'Informe a descrição da cobrança (entre 3 e 200 caracteres).' };
  }
  if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_INVOICE_AMOUNT_BRL) {
    return {
      ok: false,
      error: `Informe um valor válido entre R$ 0,01 e R$ ${MAX_INVOICE_AMOUNT_BRL.toLocaleString('pt-BR')}.`,
    };
  }
  if (!isValidIsoDateYMD(dueDate)) {
    return { ok: false, error: 'Data de vencimento inválida. Use o formato AAAA-MM-DD.' };
  }

  return {
    ok: true,
    value: {
      customerName,
      description,
      amount: Math.round(amount * 100) / 100,
      dueDate,
      leadId,
    },
  };
}

export interface ValidatedInvoicePatch {
  customerName?: string;
  description?: string;
  amount?: number;
  dueDate?: string;
  status?: InvoiceStatus;
}

export function validateInvoicePatchInput(
  raw: Record<string, unknown>,
): ValidationResult<ValidatedInvoicePatch> {
  const out: ValidatedInvoicePatch = {};
  if (raw.customerName !== undefined) {
    const customerName = stripControlChars(
      typeof raw.customerName === 'string' ? raw.customerName.trim() : '',
    );
    if (customerName.length < 2 || customerName.length > 100) {
      return { ok: false, error: 'Informe o nome do cliente (entre 2 e 100 caracteres).' };
    }
    out.customerName = customerName;
  }
  if (raw.description !== undefined) {
    const description = stripControlChars(
      typeof raw.description === 'string' ? raw.description.trim() : '',
    );
    if (description.length < 3 || description.length > 200) {
      return { ok: false, error: 'Informe a descrição da cobrança (entre 3 e 200 caracteres).' };
    }
    out.description = description;
  }
  if (raw.amount !== undefined) {
    const amount = Number(raw.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_INVOICE_AMOUNT_BRL) {
      return {
        ok: false,
        error: `Informe um valor válido entre R$ 0,01 e R$ ${MAX_INVOICE_AMOUNT_BRL.toLocaleString('pt-BR')}.`,
      };
    }
    out.amount = Math.round(amount * 100) / 100;
  }
  if (raw.dueDate !== undefined) {
    const dueDate = typeof raw.dueDate === 'string' ? raw.dueDate.trim() : '';
    if (!isValidIsoDateYMD(dueDate)) {
      return { ok: false, error: 'Data de vencimento inválida. Use o formato AAAA-MM-DD.' };
    }
    out.dueDate = dueDate;
  }
  if (raw.status !== undefined) {
    if (!isValidInvoiceStatusValue(raw.status)) {
      return { ok: false, error: 'Status de fatura inválido. Use pendente, pago ou vencido.' };
    }
    out.status = raw.status;
  }
  if (Object.keys(out).length === 0) {
    return { ok: false, error: 'Nenhuma alteração válida foi informada para a fatura.' };
  }
  return { ok: true, value: out };
}

export type BulkInvoiceAction =
  | 'mark_paid'
  | 'mark_pending'
  | 'mark_overdue'
  | 'send_reminder'
  | 'delete';

const VALID_BULK_INVOICE_ACTIONS: ReadonlySet<BulkInvoiceAction> = new Set([
  'mark_paid',
  'mark_pending',
  'mark_overdue',
  'send_reminder',
  'delete',
]);

export function validateBulkInvoiceActionInput(
  raw: Record<string, unknown>,
): ValidationResult<{ invoiceIds: string[]; action: BulkInvoiceAction; force: boolean }> {
  if (!Array.isArray(raw.invoiceIds) || raw.invoiceIds.length === 0) {
    return { ok: false, error: 'Selecione pelo menos uma fatura para a ação em lote.' };
  }
  const uniqueIds = Array.from(
    new Set(
      raw.invoiceIds
        .filter((id): id is string => typeof id === 'string')
        .map((id) => id.trim())
        .filter((id) => id.length > 0 && id.length <= 80),
    ),
  );
  if (uniqueIds.length === 0) {
    return { ok: false, error: 'Nenhum ID de fatura válido foi informado.' };
  }
  if (uniqueIds.length > MAX_BULK_INVOICE_IDS) {
    return {
      ok: false,
      error: `Execute ações em lote para no máximo ${MAX_BULK_INVOICE_IDS} faturas por vez.`,
    };
  }
  const action = raw.action as BulkInvoiceAction;
  if (!VALID_BULK_INVOICE_ACTIONS.has(action)) {
    return { ok: false, error: 'Ação em lote de faturas não reconhecida.' };
  }
  return { ok: true, value: { invoiceIds: uniqueIds, action, force: Boolean(raw.force) } };
}

export function isInvoicePastDue(invoice: Pick<Invoice, 'status' | 'dueDate'>, todayYmd: string): boolean {
  if (invoice.status === 'pago') return false;
  if (invoice.status === 'vencido') return true;
  if (!isValidIsoDateYMD(invoice.dueDate)) return false;
  return invoice.dueDate < todayYmd;
}

export function isInvoiceDueSoon(
  invoice: Pick<Invoice, 'status' | 'dueDate'>,
  todayYmd: string,
  daysAhead = 3,
): boolean {
  if (invoice.status === 'pago') return false;
  if (!isValidIsoDateYMD(invoice.dueDate) || !isValidIsoDateYMD(todayYmd)) return false;
  if (invoice.dueDate < todayYmd) return false;
  const dueMs = Date.parse(`${invoice.dueDate}T12:00:00Z`);
  const todayMs = Date.parse(`${todayYmd}T12:00:00Z`);
  const diffDays = (dueMs - todayMs) / 86_400_000;
  return diffDays >= 0 && diffDays <= daysAhead;
}

export interface InvoiceCollectionMetrics {
  totalCount: number;
  paidCount: number;
  pendingCount: number;
  overdueCount: number;
  dueSoonCount: number;
  webhookPaidCount: number;
  paidAmountBRL: number;
  pendingAmountBRL: number;
  overdueAmountBRL: number;
  dueSoonAmountBRL: number;
  averageTicketBRL: number;
  collectionRatePercent: number;
}

export function computeInvoiceCollectionMetrics(
  invoices: readonly Invoice[],
  todayYmd: string = formatCurrentIsoDateYMD(),
): InvoiceCollectionMetrics {
  let paidCount = 0;
  let pendingCount = 0;
  let overdueCount = 0;
  let dueSoonCount = 0;
  let webhookPaidCount = 0;
  let paidAmountBRL = 0;
  let pendingAmountBRL = 0;
  let overdueAmountBRL = 0;
  let dueSoonAmountBRL = 0;

  for (const inv of invoices) {
    if (inv.status === 'pago') {
      paidCount += 1;
      paidAmountBRL += inv.amount;
      if (inv.paidVia === 'pix_webhook') webhookPaidCount += 1;
    } else if (isInvoicePastDue(inv, todayYmd)) {
      overdueCount += 1;
      overdueAmountBRL += inv.amount;
      pendingAmountBRL += inv.amount;
    } else {
      pendingCount += 1;
      pendingAmountBRL += inv.amount;
      if (isInvoiceDueSoon(inv, todayYmd, 3)) {
        dueSoonCount += 1;
        dueSoonAmountBRL += inv.amount;
      }
    }
  }

  const totalVolume = paidAmountBRL + pendingAmountBRL;
  return {
    totalCount: invoices.length,
    paidCount,
    pendingCount,
    overdueCount,
    dueSoonCount,
    webhookPaidCount,
    paidAmountBRL: Math.round(paidAmountBRL * 100) / 100,
    pendingAmountBRL: Math.round(pendingAmountBRL * 100) / 100,
    overdueAmountBRL: Math.round(overdueAmountBRL * 100) / 100,
    dueSoonAmountBRL: Math.round(dueSoonAmountBRL * 100) / 100,
    averageTicketBRL:
      invoices.length > 0 ? Math.round((totalVolume / invoices.length) * 100) / 100 : 0,
    collectionRatePercent: totalVolume > 0 ? Math.round((paidAmountBRL / totalVolume) * 100) : 0,
  };
}

export type InvoiceQuickFilter = 'todas' | 'pendentes' | 'vencendo' | 'vencidas' | 'pagas';
export type InvoicePaymentChannelFilter = 'todos' | 'pix_webhook' | 'manual' | 'em_aberto';
export type InvoiceSortKey = 'recentes' | 'vencimento_asc' | 'maior_valor' | 'menor_valor';

export function filterAndSortInvoices(
  invoices: readonly Invoice[],
  options: {
    search?: string;
    statusFilter?: InvoiceQuickFilter;
    channelFilter?: InvoicePaymentChannelFilter;
    sortBy?: InvoiceSortKey;
    todayYmd?: string;
  } = {},
): Invoice[] {
  const {
    search = '',
    statusFilter = 'todas',
    channelFilter = 'todos',
    sortBy = 'recentes',
    todayYmd = formatCurrentIsoDateYMD(),
  } = options;
  const term = search.trim().toLowerCase();

  const filtered = invoices.filter((inv) => {
    const pastDue = isInvoicePastDue(inv, todayYmd);
    const dueSoon = isInvoiceDueSoon(inv, todayYmd, 3);
    if (statusFilter === 'pagas' && inv.status !== 'pago') return false;
    if (statusFilter === 'vencidas' && !pastDue) return false;
    if (statusFilter === 'vencendo' && (inv.status === 'pago' || pastDue || !dueSoon)) return false;
    if (statusFilter === 'pendentes' && (inv.status === 'pago' || pastDue)) return false;

    if (channelFilter === 'pix_webhook' && inv.paidVia !== 'pix_webhook') return false;
    if (channelFilter === 'manual' && (inv.status !== 'pago' || inv.paidVia === 'pix_webhook')) {
      return false;
    }
    if (channelFilter === 'em_aberto' && inv.status === 'pago') return false;

    if (!term) return true;
    return (
      inv.id.toLowerCase().includes(term) ||
      inv.customerName.toLowerCase().includes(term) ||
      inv.description.toLowerCase().includes(term) ||
      (inv.pixEndToEndId?.toLowerCase().includes(term) ?? false)
    );
  });

  if (sortBy === 'vencimento_asc') {
    return [...filtered].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }
  if (sortBy === 'maior_valor') {
    return [...filtered].sort((a, b) => b.amount - a.amount);
  }
  if (sortBy === 'menor_valor') {
    return [...filtered].sort((a, b) => a.amount - b.amount);
  }
  return filtered;
}

export function resolveInvoiceSummaryForSelection(
  invoices: readonly Invoice[],
  selectedIds: readonly string[],
): {
  count: number;
  totalAmountBRL: number;
  paidCount: number;
  webhookPaidCount: number;
  openCount: number;
} {
  const idSet = new Set(selectedIds);
  let count = 0;
  let totalAmountBRL = 0;
  let paidCount = 0;
  let webhookPaidCount = 0;
  let openCount = 0;
  for (const inv of invoices) {
    if (!idSet.has(inv.id)) continue;
    count += 1;
    totalAmountBRL += inv.amount;
    if (inv.status === 'pago') {
      paidCount += 1;
      if (inv.paidVia === 'pix_webhook') webhookPaidCount += 1;
    } else {
      openCount += 1;
    }
  }
  return {
    count,
    totalAmountBRL: Math.round(totalAmountBRL * 100) / 100,
    paidCount,
    webhookPaidCount,
    openCount,
  };
}

export function buildInvoiceReminderMessage(params: {
  invoice: Invoice;
  companyName: string;
  publicBaseUrl: string;
  todayYmd?: string;
}): string {
  const { invoice, companyName, publicBaseUrl, todayYmd = formatCurrentIsoDateYMD() } = params;
  const firstName = invoice.customerName.trim().split(/\s+/)[0] || invoice.customerName;
  const overdue = isInvoicePastDue(invoice, todayYmd);
  const safeBase = publicBaseUrl.replace(/\/+$/, '');
  const link = `${safeBase}/fatura/${encodeURIComponent(invoice.id)}`;

  if (overdue) {
    return (
      `Olá ${firstName}, aqui é da *${companyName}*.\n\n` +
      `Identificamos que a fatura *${invoice.id}* (${invoice.description}) no valor de *${formatBRL(invoice.amount)}* com vencimento em *${invoice.dueDate}* ainda está em aberto.\n\n` +
      `Para regularizar agora via PIX com baixa automática:\n${link}\n\n` +
      `PIX Copia e Cola:\n${invoice.pixCode}`
    );
  }

  return (
    `Olá ${firstName}, tudo bem? Aqui é da *${companyName}*.\n\n` +
    `Lembrete amigável da sua fatura *${invoice.id}* (${invoice.description}) no valor de *${formatBRL(invoice.amount)}*, com vencimento em *${invoice.dueDate}*.\n\n` +
    `Acesse seu link de pagamento PIX:\n${link}\n\n` +
    `PIX Copia e Cola:\n${invoice.pixCode}`
  );
}

function escapeCsvCell(raw: string | number | undefined): string {
  const str = String(raw ?? '').replace(/\r?\n/g, ' ').trim();
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (safe.includes(',') || safe.includes('"') || safe.includes(';')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportInvoicesToCsv(
  invoices: readonly Invoice[],
  todayYmd: string = formatCurrentIsoDateYMD(),
): string {
  const headers = [
    'ID',
    'Cliente',
    'Descricao',
    'Valor_BRL',
    'Vencimento',
    'Status',
    'Pago_Em',
    'Canal_Pagamento',
    'EndToEndId',
    'Atrasada',
  ];
  const rows = invoices.map((inv) =>
    [
      inv.id,
      inv.customerName,
      inv.description,
      inv.amount.toFixed(2),
      inv.dueDate,
      inv.status,
      inv.paidAt ?? '',
      inv.paidVia ?? '',
      inv.pixEndToEndId ?? '',
      isInvoicePastDue(inv, todayYmd) ? 'Sim' : 'Nao',
    ]
      .map(escapeCsvCell)
      .join(','),
  );
  return `\uFEFF${[headers.join(','), ...rows].join('\n')}`;
}

export function filterEligibleCampaignLeads(
  leads: Lead[],
  criteria: {
    targetStages: LeadStage[];
    targetCategories?: string[];
    onlyActiveAiLeads?: boolean;
    includeLost?: boolean;
  },
): Lead[] {
  const base = filterLeadsForCampaign(leads, criteria);
  if (criteria.includeLost) return base;
  return base.filter((lead) => !isLeadLost(lead));
}

export function evaluateBroadcastDispatchGuard(params: {
  campaignStatus: string;
  quietHoursStart: string;
  quietHoursEnd: string;
  force: boolean;
  now?: Date;
}): { allowed: true } | { allowed: false; status: number; code: string; error: string } {
  const { campaignStatus, quietHoursStart, quietHoursEnd, force, now = new Date() } = params;

  if (campaignStatus === 'enviando') {
    return {
      allowed: false,
      status: 409,
      code: 'ALREADY_DISPATCHING',
      error: 'Esta campanha já está sendo transmitida no momento. Aguarde a conclusão.',
    };
  }
  if (!force && campaignStatus === 'concluida') {
    return {
      allowed: false,
      status: 409,
      code: 'ALREADY_COMPLETED',
      error: 'Esta campanha já foi concluída. Confirme o reenvio se desejar disparar novamente.',
    };
  }
  if (!force && isWithinQuietHours(quietHoursStart, quietHoursEnd, now)) {
    return {
      allowed: false,
      status: 409,
      code: 'QUIET_HOURS',
      error: `Horário de silêncio ativo (${quietHoursStart} às ${quietHoursEnd}). Confirme o envio forçado para disparar agora.`,
    };
  }
  return { allowed: true };
}

export function validateAgentSandboxInput(
  raw: Record<string, unknown>,
): ValidationResult<{ message: string; systemPrompt?: string }> {
  const message = stripControlChars(String(raw.message ?? '').trim());
  if (!message) {
    return { ok: false, error: 'Digite uma mensagem de teste para o agente.' };
  }
  if (message.length > MAX_AGENT_TEST_MSG_LEN) {
    return {
      ok: false,
      error: `A mensagem de teste deve ter no máximo ${MAX_AGENT_TEST_MSG_LEN} caracteres.`,
    };
  }
  let systemPrompt: string | undefined;
  if (typeof raw.systemPrompt === 'string' && raw.systemPrompt.trim()) {
    const cleanPrompt = stripControlChars(raw.systemPrompt.trim());
    if (cleanPrompt.length > MAX_AGENT_PROMPT_LEN) {
      return {
        ok: false,
        error: `O prompt do sistema deve ter no máximo ${MAX_AGENT_PROMPT_LEN} caracteres.`,
      };
    }
    systemPrompt = cleanPrompt;
  }
  return { ok: true, value: { message, systemPrompt } };
}

export function validateBotCommanderTestInput(
  raw: Record<string, unknown>,
): ValidationResult<{ commanderPhone: string; text: string }> {
  const commanderPhone = stripControlChars(
    typeof raw.commanderPhone === 'string' ? raw.commanderPhone.trim() : '',
  );
  const text = stripControlChars(typeof raw.text === 'string' ? raw.text.trim() : '');
  const digits = normalizePhoneDigits(commanderPhone);
  if (digits.length < 8 || digits.length > 15) {
    return { ok: false, error: 'Informe um telefone de comandante válido (8 a 15 dígitos).' };
  }
  if (!text) {
    return { ok: false, error: 'Digite o comando para testar.' };
  }
  if (text.length > MAX_BOT_COMMAND_LEN) {
    return { ok: false, error: `O comando deve ter no máximo ${MAX_BOT_COMMAND_LEN} caracteres.` };
  }
  return { ok: true, value: { commanderPhone, text } };
}

export function validateSafeHttpsUrl(rawUrl: string, fallback: string): string {
  const candidate = rawUrl.trim();
  if (!candidate) return fallback;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:') return fallback;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '169.254.169.254' ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host)
    ) {
      return fallback;
    }
    return parsed.toString();
  } catch {
    return fallback;
  }
}

export function isValidInvoiceStatusValue(raw: unknown): raw is InvoiceStatus {
  return raw === 'pendente' || raw === 'pago' || raw === 'vencido';
}
