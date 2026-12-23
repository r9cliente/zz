import { formatBRL, type Invoice, type Lead } from './consortium';
import type { CatalogProduct } from './catalog';

export type RecurringActionMode = 'avisar_colaborador' | 'perguntar_leve' | 'oferecer_item';

export interface RecurringCustomerConfig {
  enabled: boolean;
  inactivityDays: number;
  assignedMascotId: string;
  actionMode: RecurringActionMode;
  minCooldownDays: number;
}

export interface RecurringCustomerItem {
  leadId: string;
  name: string;
  firstName: string;
  phone: string;
  category: string;
  assignee?: string;
  daysInactive: number;
  monthsSkipped: number;
  urgency: 'atencao' | 'critico';
  lastItemName: string;
  suggestedItemName?: string;
  suggestedItemPriceBRL?: number;
  totalPaidBRL: number;
  paidInvoicesCount: number;
  reasonTag: 'fatura_paga' | 'fechado' | 'tag_fixo';
  isSnoozed: boolean;
  snoozedUntil?: number;
  lastFollowUpAtMs?: number;
  onCooldown: boolean;
}

export const RECURRING_CONFIG_STORAGE_PREFIX = 'vendazap-recurring-cfg:';
export const RECURRING_SNOOZE_STORAGE_PREFIX = 'vendazap-recurring-snooze:';
export const RECURRING_INACTIVITY_PRESETS = [30, 45, 60, 90] as const;
export const RECURRING_COOLDOWN_PRESETS = [14, 21, 30, 60] as const;

export const DEFAULT_RECURRING_CUSTOMER_CONFIG: RecurringCustomerConfig = {
  enabled: true,
  inactivityDays: 45,
  assignedMascotId: 'verdinho',
  actionMode: 'perguntar_leve',
  minCooldownDays: 21,
};

const LOYAL_TAG_RE = /\b(fixo|fixa|recorrente|vip|mensal|fidelidade|carteira|assinante)\b/i;

function safeTenantSuffix(tenantId: string): string {
  return (tenantId || 'default').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'default';
}

export function getRecurringConfigStorageKey(tenantId: string): string {
  return `${RECURRING_CONFIG_STORAGE_PREFIX}${safeTenantSuffix(tenantId)}`;
}

export function getRecurringSnoozeStorageKey(tenantId: string): string {
  return `${RECURRING_SNOOZE_STORAGE_PREFIX}${safeTenantSuffix(tenantId)}`;
}

function clampInt(val: unknown, fallback: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function parseRecurringCustomerConfig(
  raw: string | null | undefined,
): RecurringCustomerConfig {
  if (!raw) return { ...DEFAULT_RECURRING_CUSTOMER_CONFIG };
  try {
    const parsed = JSON.parse(raw) as Partial<RecurringCustomerConfig>;
    const mode: RecurringActionMode =
      parsed.actionMode === 'avisar_colaborador' ||
      parsed.actionMode === 'perguntar_leve' ||
      parsed.actionMode === 'oferecer_item'
        ? parsed.actionMode
        : DEFAULT_RECURRING_CUSTOMER_CONFIG.actionMode;

    return {
      enabled:
        typeof parsed.enabled === 'boolean'
          ? parsed.enabled
          : DEFAULT_RECURRING_CUSTOMER_CONFIG.enabled,
      inactivityDays: clampInt(
        parsed.inactivityDays,
        DEFAULT_RECURRING_CUSTOMER_CONFIG.inactivityDays,
        15,
        365,
      ),
      assignedMascotId:
        typeof parsed.assignedMascotId === 'string' && parsed.assignedMascotId.trim()
          ? parsed.assignedMascotId.trim().slice(0, 64)
          : DEFAULT_RECURRING_CUSTOMER_CONFIG.assignedMascotId,
      actionMode: mode,
      minCooldownDays: clampInt(
        parsed.minCooldownDays,
        DEFAULT_RECURRING_CUSTOMER_CONFIG.minCooldownDays,
        7,
        90,
      ),
    };
  } catch {
    return { ...DEFAULT_RECURRING_CUSTOMER_CONFIG };
  }
}

export function parseRecurringSnoozeMap(raw: string | null | undefined): Record<string, number> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function extractFirstName(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0] ?? '';
  return first || 'cliente';
}

function parseTimestampMs(raw: string | undefined): number | null {
  if (!raw) return null;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function estimateDaysFromRelativePtText(text: string | undefined): number | null {
  if (!text) return null;
  const lower = text.toLowerCase();
  const numMatch = lower.match(/(\d+)/);
  const qty = numMatch ? Number(numMatch[1]) : 1;
  if (!Number.isFinite(qty) || qty <= 0) return null;
  if (/(m[eê]s|meses)/.test(lower)) return qty * 30;
  if (/semana/.test(lower)) return qty * 7;
  if (/dia/.test(lower)) return qty;
  if (/ano/.test(lower)) return qty * 365;
  return null;
}

function resolveLastActivityMs(
  lead: Lead,
  paidInvoices: ReadonlyArray<Invoice>,
  nowMs: number,
): number | null {
  const candidates: number[] = [];

  for (const inv of paidInvoices) {
    const paidMs = parseTimestampMs(inv.paidAt) ?? parseTimestampMs(inv.dueDate);
    if (paidMs !== null) candidates.push(paidMs);
  }

  if (candidates.length > 0) {
    return Math.max(...candidates);
  }

  const clientMs = parseTimestampMs(lead.lastClientMessageAt);
  const operatorMs = parseTimestampMs(lead.lastOperatorReplyAt);
  if (clientMs !== null) candidates.push(clientMs);
  if (operatorMs !== null) candidates.push(operatorMs);

  const lastMsg = lead.messages?.[lead.messages.length - 1];
  const msgMs = lastMsg ? parseTimestampMs(lastMsg.timestamp) : null;
  if (msgMs !== null) candidates.push(msgMs);

  if (candidates.length > 0) {
    return Math.max(...candidates);
  }

  const estimatedDays = estimateDaysFromRelativePtText(lead.lastInteraction);
  if (estimatedDays !== null) {
    return nowMs - estimatedDays * 86_400_000;
  }

  return null;
}

function pickBestCatalogSuggestion(
  lead: Lead,
  catalogItems: ReadonlyArray<CatalogProduct>,
): CatalogProduct | undefined {
  const available = catalogItems.filter(
    (item) => !item.isHidden && item.availability === 'in_stock',
  );
  if (available.length === 0) return undefined;
  const catLower = (lead.category || '').toLowerCase();
  const sameCategory = available.find((item) => item.category.toLowerCase() === catLower);
  return sameCategory ?? available[0];
}

export function detectInactiveRecurringCustomers(input: {
  leads: ReadonlyArray<Lead>;
  invoices: ReadonlyArray<Invoice>;
  catalogItems?: ReadonlyArray<CatalogProduct>;
  config: RecurringCustomerConfig;
  snoozeMap?: Record<string, number>;
  lastFollowUpByLeadId?: Record<string, number>;
  nowMs?: number;
}): RecurringCustomerItem[] {
  const nowMs = input.nowMs ?? Date.now();
  const catalog = input.catalogItems ?? [];
  const snoozeMap = input.snoozeMap ?? {};
  const lastFollowUpMap = input.lastFollowUpByLeadId ?? {};
  const minCooldownMs = input.config.minCooldownDays * 86_400_000;

  const paidByLeadId = new Map<string, Invoice[]>();
  for (const inv of input.invoices) {
    if (inv.status !== 'pago') continue;
    const arr = paidByLeadId.get(inv.leadId) ?? [];
    arr.push(inv);
    paidByLeadId.set(inv.leadId, arr);
  }

  const results: RecurringCustomerItem[] = [];

  for (const lead of input.leads) {
    const paidInvoices = paidByLeadId.get(lead.id) ?? [];
    const hasLoyalTag = (lead.tags ?? []).some((tag) => LOYAL_TAG_RE.test(tag));
    const isClosed = lead.stage === 'fechado';

    if (paidInvoices.length === 0 && !isClosed && !hasLoyalTag) {
      continue;
    }

    const lastMs = resolveLastActivityMs(lead, paidInvoices, nowMs);
    if (lastMs === null) continue;

    const daysInactive = Math.max(0, Math.floor((nowMs - lastMs) / 86_400_000));
    if (daysInactive < input.config.inactivityDays) {
      continue;
    }

    const sortedPaid = [...paidInvoices].sort((a, b) => {
      const aMs = parseTimestampMs(a.paidAt) ?? parseTimestampMs(a.dueDate) ?? 0;
      const bMs = parseTimestampMs(b.paidAt) ?? parseTimestampMs(b.dueDate) ?? 0;
      return bMs - aMs;
    });

    const latestInvoice = sortedPaid[0];
    const suggested = pickBestCatalogSuggestion(lead, catalog);
    const totalPaidBRL = paidInvoices.reduce((acc, inv) => acc + (Number(inv.amount) || 0), 0);
    const snoozedUntil = snoozeMap[lead.id];
    const isSnoozed = typeof snoozedUntil === 'number' && snoozedUntil > nowMs;
    const lastFollowUpAtMs = lastFollowUpMap[lead.id];
    const onCooldown =
      typeof lastFollowUpAtMs === 'number' && nowMs - lastFollowUpAtMs < minCooldownMs;

    const reasonTag: RecurringCustomerItem['reasonTag'] =
      paidInvoices.length > 0 ? 'fatura_paga' : hasLoyalTag ? 'tag_fixo' : 'fechado';

    results.push({
      leadId: lead.id,
      name: lead.name,
      firstName: extractFirstName(lead.name),
      phone: lead.phone,
      category: lead.category,
      assignee: lead.assignee,
      daysInactive,
      monthsSkipped: Math.max(1, Math.floor(daysInactive / 30)),
      urgency: daysInactive >= input.config.inactivityDays * 2 ? 'critico' : 'atencao',
      lastItemName:
        latestInvoice?.description?.trim() ||
        suggested?.name ||
        lead.category ||
        'seu último pedido',
      suggestedItemName: suggested?.name,
      suggestedItemPriceBRL: suggested?.priceBRL,
      totalPaidBRL,
      paidInvoicesCount: paidInvoices.length,
      reasonTag,
      isSnoozed,
      snoozedUntil: isSnoozed ? snoozedUntil : undefined,
      lastFollowUpAtMs,
      onCooldown,
    });
  }

  return results.sort((a, b) => {
    if (a.isSnoozed !== b.isSnoozed) return a.isSnoozed ? 1 : -1;
    if (a.onCooldown !== b.onCooldown) return a.onCooldown ? 1 : -1;
    return b.daysInactive - a.daysInactive;
  });
}

function formatInactiveTimeLabel(daysInactive: number, monthsSkipped: number): string {
  if (daysInactive >= 60) {
    return monthsSkipped === 1 ? '1 mês' : `${monthsSkipped} meses`;
  }
  return `${daysInactive} dias`;
}

export function buildRecurringCustomerMessage(
  customer: Pick<
    RecurringCustomerItem,
    'name' | 'firstName' | 'phone' | 'daysInactive' | 'monthsSkipped' | 'lastItemName' | 'suggestedItemName' | 'suggestedItemPriceBRL'
  >,
  mode: RecurringActionMode,
  companyName: string,
): string {
  const timeLabel = formatInactiveTimeLabel(customer.daysInactive, customer.monthsSkipped);
  const itemRef = customer.suggestedItemName || customer.lastItemName;

  if (mode === 'avisar_colaborador') {
    return `Lembrete interno: ${customer.name} (${customer.phone}) está há ${timeLabel} sem comprar. Último item: ${customer.lastItemName}. Vale mandar um oi leve?`;
  }

  if (mode === 'oferecer_item') {
    const priceHint =
      typeof customer.suggestedItemPriceBRL === 'number' && customer.suggestedItemPriceBRL > 0
        ? ` (a partir de ${formatBRL(customer.suggestedItemPriceBRL)})`
        : '';
    return `Oi, ${customer.firstName}! Tudo bem? Vi que já faz cerca de ${timeLabel} desde ${customer.lastItemName}. Se estiver precisando de ${itemRef}${priceHint} aqui na ${companyName}, posso te enviar os detalhes sem compromisso!`;
  }

  // Default: 'perguntar_leve' — gentle check-in without sounding pushy
  return `Oi, ${customer.firstName}! Tudo certo por aí? Faz um tempinho (${timeLabel}) desde seu último pedido de ${customer.lastItemName}. Só passei para saber se você está precisando de alguma coisa ou se ficou alguma dúvida — sem pressa! 😊`;
}
