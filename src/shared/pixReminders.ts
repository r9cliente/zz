import { formatBRL, type Invoice, type Lead } from './consortium.js';
import { isLeadLost } from './crm.js';
import {
  extractLeadDocuments,
  isValidCnpj,
  isValidCpf,
} from './leadDocumentSearch.js';
import { computeLeadSlaStatus, type SlaThresholds } from './teamOps.js';

export type AutoResumeMinutes = 0 | 10 | 30 | 60;

export const AUTO_RESUME_OPTIONS: readonly { value: AutoResumeMinutes; label: string }[] = [
  { value: 0, label: 'Desl.' },
  { value: 10, label: '10m' },
  { value: 30, label: '30m' },
  { value: 60, label: '60m' },
];

export const AUTO_RESUME_STORAGE_KEY_PREFIX = 'zapsaaspro:autoResumeAiMinutes:';

export function getAutoResumeStorageKey(tenantId: string): string {
  const safe = tenantId.trim() || 'default-tenant';
  return `${AUTO_RESUME_STORAGE_KEY_PREFIX}${safe}`;
}

export function parseAutoResumeMinutes(raw: unknown): AutoResumeMinutes {
  const num = typeof raw === 'number' ? raw : Number(String(raw ?? '').trim());
  if (num === 10 || num === 30 || num === 60) return num;
  return 0;
}

export interface AutoResumeDecision {
  shouldResume: boolean;
  elapsedMinutes: number;
  remainingMinutes: number;
  referenceIso: string | null;
}

/**
 * Determine whether a paused lead should automatically resume AI after
 * `autoResumeMinutes` without a human operator reply.
 */
export function computeAutoResumeAiDecision(
  lead: Lead,
  autoResumeMinutes: AutoResumeMinutes,
  nowMs: number = Date.now(),
): AutoResumeDecision {
  if (
    autoResumeMinutes <= 0 ||
    !lead.aiPaused ||
    lead.stage === 'fechado' ||
    isLeadLost(lead)
  ) {
    return {
      shouldResume: false,
      elapsedMinutes: 0,
      remainingMinutes: 0,
      referenceIso: null,
    };
  }

  const refIso =
    lead.lastOperatorReplyAt ||
    lead.waitingSinceIso ||
    lead.lastClientMessageAt ||
    null;

  if (!refIso) {
    return {
      shouldResume: false,
      elapsedMinutes: 0,
      remainingMinutes: autoResumeMinutes,
      referenceIso: null,
    };
  }

  const refMs = Date.parse(refIso);
  if (!Number.isFinite(refMs)) {
    return {
      shouldResume: false,
      elapsedMinutes: 0,
      remainingMinutes: autoResumeMinutes,
      referenceIso: null,
    };
  }

  const elapsedMs = Math.max(0, nowMs - refMs);
  const elapsedMinutes = Math.floor(elapsedMs / 60_000);
  const remainingMinutes = Math.max(0, autoResumeMinutes - elapsedMinutes);

  return {
    shouldResume: elapsedMinutes >= autoResumeMinutes,
    elapsedMinutes,
    remainingMinutes,
    referenceIso: refIso,
  };
}

export type PixReminderStatus =
  | 'vencido'
  | 'vence_hoje'
  | 'vence_em_breve'
  | 'em_dia'
  | 'pago';

export interface PixReminderInfo {
  invoiceId: string;
  status: PixReminderStatus;
  daysDelta: number;
  badgeLabel: string;
  isUrgent: boolean;
  dueDateLabel: string;
  amountLabel: string;
  messageText: string;
}

const DATE_BR_REGEX = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const DATE_ISO_REGEX = /^(\d{4})-(\d{2})-(\d{2})/;

function parseDueDateStartMs(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const isoMatch = trimmed.match(DATE_ISO_REGEX);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const dt = new Date(year, month - 1, day);
    return Number.isFinite(dt.getTime()) ? dt.getTime() : null;
  }

  const brMatch = trimmed.match(DATE_BR_REGEX);
  if (brMatch) {
    const day = Number(brMatch[1]);
    const month = Number(brMatch[2]);
    const year = Number(brMatch[3]);
    const dt = new Date(year, month - 1, day);
    return Number.isFinite(dt.getTime()) ? dt.getTime() : null;
  }

  const parsed = Date.parse(trimmed);
  if (!Number.isFinite(parsed)) return null;
  const d = new Date(parsed);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function formatDueDateBr(raw: string): string {
  const trimmed = raw.trim();
  const isoMatch = trimmed.match(DATE_ISO_REGEX);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  const brMatch = trimmed.match(DATE_BR_REGEX);
  if (brMatch) {
    return `${brMatch[1]}/${brMatch[2]}/${brMatch[3]}`;
  }
  const ms = parseDueDateStartMs(trimmed);
  if (ms === null) return trimmed || 'sem data';
  const d = new Date(ms);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function getLocalDayStartMs(nowMs: number): number {
  const d = new Date(nowMs);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/**
 * Compute due-date urgency and ready-to-send WhatsApp PIX reminder copy.
 */
export function computePixReminderInfo(
  invoice: Invoice,
  leadName?: string,
  nowMs: number = Date.now(),
): PixReminderInfo {
  const firstName = (leadName || invoice.customerName || 'cliente')
    .trim()
    .split(/\s+/)[0] || 'cliente';
  const amountLabel = formatBRL(invoice.amount);
  const dueDateLabel = formatDueDateBr(invoice.dueDate);
  const pixLine = invoice.pixCode?.trim()
    ? `\n\nPIX Copia e Cola:\n${invoice.pixCode.trim()}`
    : '';

  if (invoice.status === 'pago') {
    return {
      invoiceId: invoice.id,
      status: 'pago',
      daysDelta: 0,
      badgeLabel: 'Pago',
      isUrgent: false,
      dueDateLabel,
      amountLabel,
      messageText: `Olá, ${firstName}! Confirmamos o pagamento da cobrança ${invoice.id} (${amountLabel}). Obrigado!`,
    };
  }

  const dueStart = parseDueDateStartMs(invoice.dueDate);
  const todayStart = getLocalDayStartMs(nowMs);
  const daysDelta =
    dueStart === null ? 999 : Math.round((dueStart - todayStart) / 86_400_000);

  if (invoice.status === 'vencido' || daysDelta < 0) {
    const overdueDays = Math.abs(daysDelta === 999 ? 0 : daysDelta);
    const badgeLabel = overdueDays > 0 ? `Vencida há ${overdueDays}d` : 'Vencida';
    return {
      invoiceId: invoice.id,
      status: 'vencido',
      daysDelta: dueStart === null ? -1 : daysDelta,
      badgeLabel,
      isUrgent: true,
      dueDateLabel,
      amountLabel,
      messageText: `Olá, ${firstName}! Passando para lembrar que a cobrança ${invoice.id} (${invoice.description}) no valor de ${amountLabel} venceu em ${dueDateLabel}. Segue o PIX para regularizar rapidinho:${pixLine}\n\nSe já realizou o pagamento, basta me enviar o comprovante por aqui.`,
    };
  }

  if (daysDelta === 0) {
    return {
      invoiceId: invoice.id,
      status: 'vence_hoje',
      daysDelta: 0,
      badgeLabel: 'Vence hoje',
      isUrgent: true,
      dueDateLabel,
      amountLabel,
      messageText: `Olá, ${firstName}! Lembrete amigável: sua cobrança ${invoice.id} (${invoice.description}) no valor de ${amountLabel} vence hoje (${dueDateLabel}). Segue o código PIX para facilitar:${pixLine}\n\nQualquer dúvida estou à disposição!`,
    };
  }

  if (daysDelta <= 3) {
    return {
      invoiceId: invoice.id,
      status: 'vence_em_breve',
      daysDelta,
      badgeLabel: `Vence em ${daysDelta}d`,
      isUrgent: daysDelta === 1,
      dueDateLabel,
      amountLabel,
      messageText: `Olá, ${firstName}! Apenas um lembrete: sua cobrança ${invoice.id} (${invoice.description}) no valor de ${amountLabel} vence em ${daysDelta} dia${daysDelta === 1 ? '' : 's'} (${dueDateLabel}). Segue o PIX para agilizar:${pixLine}`,
    };
  }

  return {
    invoiceId: invoice.id,
    status: 'em_dia',
    daysDelta,
    badgeLabel: dueStart === null ? 'Aguardando PIX' : `Vence ${dueDateLabel}`,
    isUrgent: false,
    dueDateLabel,
    amountLabel,
    messageText: `Olá, ${firstName}! Segue os dados da sua cobrança ${invoice.id} (${invoice.description}) no valor de ${amountLabel}, com vencimento em ${dueDateLabel}:${pixLine}`,
  };
}

/** Pick the most urgent unpaid invoice for a lead to highlight in Chat or Kanban. */
export function pickMostUrgentUnpaidInvoice(
  invoices: readonly Invoice[],
  nowMs: number = Date.now(),
): { invoice: Invoice; reminder: PixReminderInfo } | null {
  const unpaid = invoices.filter((inv) => inv.status !== 'pago');
  if (unpaid.length === 0) return null;

  const rank: Record<PixReminderStatus, number> = {
    vencido: 0,
    vence_hoje: 1,
    vence_em_breve: 2,
    em_dia: 3,
    pago: 4,
  };

  let best: { invoice: Invoice; reminder: PixReminderInfo } | null = null;
  for (const inv of unpaid) {
    const reminder = computePixReminderInfo(inv, inv.customerName, nowMs);
    if (!best) {
      best = { invoice: inv, reminder };
      continue;
    }
    const rDiff = rank[reminder.status] - rank[best.reminder.status];
    if (rDiff < 0 || (rDiff === 0 && reminder.daysDelta < best.reminder.daysDelta)) {
      best = { invoice: inv, reminder };
    }
  }
  return best;
}

export interface LeadGeoAndDocInfo {
  city: string;
  neighborhood: string;
  state: string;
  cep: string;
  hasValidCpf: boolean;
  hasValidCnpj: boolean;
  hasValidDoc: boolean;
  docKind: 'cpf' | 'cnpj' | null;
  docFormatted: string | null;
}

function normalizeLookupText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function findCustomFieldByKey(
  customFields: Record<string, string> | undefined,
  patterns: RegExp[],
): string {
  if (!customFields || typeof customFields !== 'object') return '';
  for (const [key, val] of Object.entries(customFields)) {
    if (typeof val !== 'string' || !val.trim()) continue;
    if (patterns.some((p) => p.test(key))) {
      return val.trim();
    }
  }
  return '';
}

/** Extract structured location (cidade/bairro/uf/cep) and validated CPF/CNPJ from a lead. */
export function extractLeadGeoAndDoc(lead: Lead): LeadGeoAndDocInfo {
  const cf = lead.customFields;
  const city = findCustomFieldByKey(cf, [/cidade|city|municipio|município/i]);
  const neighborhood = findCustomFieldByKey(cf, [/bairro|neighborhood|distrito/i]);
  const state = findCustomFieldByKey(cf, [/^uf$|estado|^state$/i]).toUpperCase();
  const cep = findCustomFieldByKey(cf, [/cep|zip/i]);

  const docs = extractLeadDocuments(lead);
  let hasValidCpf = false;
  let hasValidCnpj = false;
  let firstValid: { kind: 'cpf' | 'cnpj'; formatted: string } | null = null;

  for (const doc of docs) {
    if (doc.kind === 'cpf' && isValidCpf(doc.digits)) {
      hasValidCpf = true;
      if (!firstValid) firstValid = { kind: 'cpf', formatted: doc.formatted };
    } else if (doc.kind === 'cnpj' && isValidCnpj(doc.digits)) {
      hasValidCnpj = true;
      if (!firstValid) firstValid = { kind: 'cnpj', formatted: doc.formatted };
    }
  }

  return {
    city,
    neighborhood,
    state,
    cep,
    hasValidCpf,
    hasValidCnpj,
    hasValidDoc: hasValidCpf || hasValidCnpj,
    docKind: firstValid?.kind ?? null,
    docFormatted: firstValid?.formatted ?? null,
  };
}

export function collectLeadGeoFilterOptions(leads: readonly Lead[]): {
  cities: string[];
  neighborhoods: string[];
} {
  const cityMap = new Map<string, string>();
  const neighborhoodMap = new Map<string, string>();

  for (const lead of leads) {
    const info = extractLeadGeoAndDoc(lead);
    if (info.city) {
      const key = normalizeLookupText(info.city);
      if (!cityMap.has(key)) cityMap.set(key, info.city);
    }
    if (info.neighborhood) {
      const key = normalizeLookupText(info.neighborhood);
      if (!neighborhoodMap.has(key)) neighborhoodMap.set(key, info.neighborhood);
    }
  }

  return {
    cities: Array.from(cityMap.values()).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    neighborhoods: Array.from(neighborhoodMap.values()).sort((a, b) => a.localeCompare(b, 'pt-BR')),
  };
}

export interface CrmGeoDocFilterCriteria {
  city: string;
  neighborhood: string;
  onlyValidDoc: boolean;
  onlyHandoff: boolean;
}

export function isLeadInHandoff(
  lead: Lead,
  slaThresholds?: SlaThresholds,
  nowMs: number = Date.now(),
): boolean {
  if (lead.stage === 'fechado' || isLeadLost(lead)) return false;
  if (lead.aiPaused) return true;
  const sla = computeLeadSlaStatus(lead, slaThresholds, nowMs);
  return sla.level === 'warning' || sla.level === 'critical';
}

export function filterLeadsByCrmGeoAndDoc(
  leads: readonly Lead[],
  criteria: CrmGeoDocFilterCriteria,
  slaThresholds?: SlaThresholds,
  nowMs: number = Date.now(),
): Lead[] {
  const wantCity =
    criteria.city && criteria.city !== 'todas'
      ? normalizeLookupText(criteria.city)
      : '';
  const wantNeighborhood =
    criteria.neighborhood && criteria.neighborhood !== 'todos'
      ? normalizeLookupText(criteria.neighborhood)
      : '';

  if (
    !wantCity &&
    !wantNeighborhood &&
    !criteria.onlyValidDoc &&
    !criteria.onlyHandoff
  ) {
    return [...leads];
  }

  return leads.filter((lead) => {
    const info = extractLeadGeoAndDoc(lead);
    if (wantCity && normalizeLookupText(info.city) !== wantCity) return false;
    if (wantNeighborhood && normalizeLookupText(info.neighborhood) !== wantNeighborhood) {
      return false;
    }
    if (criteria.onlyValidDoc && !info.hasValidDoc) return false;
    if (criteria.onlyHandoff && !isLeadInHandoff(lead, slaThresholds, nowMs)) {
      return false;
    }
    return true;
  });
}
