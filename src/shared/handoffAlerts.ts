import type { Lead } from './consortium.js';
import { isLeadLost } from './crm.js';
import { formatDocumentBr, isValidCnpj, isValidCpf } from './leadDocumentSearch.js';
import { computeLeadSlaStatus, type SlaThresholds } from './teamOps.js';

export type HandoffReasonKind = 'ai_paused_waiting' | 'ai_paused' | 'unanswered_critical' | 'unanswered_warning';

export interface HandoffAlertItem {
  leadId: string;
  leadName: string;
  phone: string;
  stage: string;
  aiPaused: boolean;
  reason: HandoffReasonKind;
  reasonLabel: string;
  waitingMinutes: number;
  waitingLabel: string;
  severity: 'critical' | 'warning';
  urgencyScore: number;
}

export interface HandoffSummary {
  total: number;
  aiPausedCount: number;
  unansweredCount: number;
  criticalCount: number;
  items: HandoffAlertItem[];
}

/**
 * Compute prioritized human handoff alerts when AI is paused or a lead waits
 * past SLA thresholds without an AI/operator response.
 */
export function computeHandoffAlerts(
  leads: readonly Lead[],
  thresholds?: SlaThresholds,
  nowMs: number = Date.now(),
): HandoffSummary {
  const items: HandoffAlertItem[] = [];
  let aiPausedCount = 0;
  let unansweredCount = 0;
  let criticalCount = 0;

  for (const lead of leads) {
    if (lead.stage === 'fechado' || isLeadLost(lead)) continue;
    const sla = computeLeadSlaStatus(lead, thresholds, nowMs);
    const waiting = sla.level === 'ok' || sla.level === 'warning' || sla.level === 'critical';

    if (lead.aiPaused && waiting) {
      aiPausedCount += 1;
      unansweredCount += 1;
      const severity = sla.level === 'critical' || sla.waitingMinutes >= 10 ? 'critical' : 'warning';
      if (severity === 'critical') criticalCount += 1;
      items.push({
        leadId: lead.id,
        leadName: lead.name,
        phone: lead.phone,
        stage: lead.stage,
        aiPaused: true,
        reason: 'ai_paused_waiting',
        reasonLabel: 'IA pausada · aguardando resposta',
        waitingMinutes: sla.waitingMinutes,
        waitingLabel: sla.waitingLabel,
        severity,
        urgencyScore: 20_000 + sla.waitingMinutes,
      });
      continue;
    }

    if (lead.aiPaused) {
      aiPausedCount += 1;
      items.push({
        leadId: lead.id,
        leadName: lead.name,
        phone: lead.phone,
        stage: lead.stage,
        aiPaused: true,
        reason: 'ai_paused',
        reasonLabel: 'IA pausada · modo humano',
        waitingMinutes: 0,
        waitingLabel: 'Em atendimento',
        severity: 'warning',
        urgencyScore: 5_000,
      });
      continue;
    }

    if (sla.level === 'critical') {
      unansweredCount += 1;
      criticalCount += 1;
      items.push({
        leadId: lead.id,
        leadName: lead.name,
        phone: lead.phone,
        stage: lead.stage,
        aiPaused: false,
        reason: 'unanswered_critical',
        reasonLabel: `Sem resposta da IA há ${sla.waitingLabel}`,
        waitingMinutes: sla.waitingMinutes,
        waitingLabel: sla.waitingLabel,
        severity: 'critical',
        urgencyScore: 15_000 + sla.waitingMinutes,
      });
      continue;
    }

    if (sla.level === 'warning') {
      unansweredCount += 1;
      items.push({
        leadId: lead.id,
        leadName: lead.name,
        phone: lead.phone,
        stage: lead.stage,
        aiPaused: false,
        reason: 'unanswered_warning',
        reasonLabel: `Aguardando resposta há ${sla.waitingLabel}`,
        waitingMinutes: sla.waitingMinutes,
        waitingLabel: sla.waitingLabel,
        severity: 'warning',
        urgencyScore: 8_000 + sla.waitingMinutes,
      });
    }
  }

  items.sort((a, b) => {
    if (b.urgencyScore !== a.urgencyScore) return b.urgencyScore - a.urgencyScore;
    return a.leadName.localeCompare(b.leadName, 'pt-BR');
  });

  return {
    total: items.length,
    aiPausedCount,
    unansweredCount,
    criticalCount,
    items,
  };
}

export interface LeadPrefillFromSearch {
  name?: string;
  phone?: string;
  document?: string;
  cep?: string;
}

/** Map a sidebar quick-search query and active filter mode into prefill fields for NewLeadModal. */
export function buildLeadPrefillFromQuery(
  rawQuery: string,
  filterMode: 'all' | 'name' | 'document' | 'cep' | 'phone' = 'all',
): LeadPrefillFromSearch {
  const trimmed = rawQuery.trim();
  if (!trimmed) return {};
  const digits = trimmed.replace(/\D/g, '');
  const hasLetters = /[a-zA-ZÀ-ÿ]/.test(trimmed);

  if (filterMode === 'name') {
    return { name: trimmed };
  }
  if (filterMode === 'document') {
    return digits ? { document: formatDocumentBr(digits) } : {};
  }
  if (filterMode === 'cep') {
    const clean = digits.slice(0, 8);
    if (!clean) return {};
    return { cep: clean.length > 5 ? `${clean.slice(0, 5)}-${clean.slice(5)}` : clean };
  }
  if (filterMode === 'phone') {
    return digits ? { phone: trimmed } : {};
  }

  if (hasLetters) return { name: trimmed };
  if (/^\d{5}-?\d{3}$/.test(trimmed)) {
    return { cep: `${digits.slice(0, 5)}-${digits.slice(5, 8)}` };
  }
  if (
    digits.length === 14 ||
    isValidCnpj(digits) ||
    isValidCpf(digits) ||
    trimmed.includes('/') ||
    trimmed.includes('.')
  ) {
    return { document: formatDocumentBr(digits) };
  }
  if (digits.length >= 8) {
    return { phone: trimmed };
  }
  return { name: trimmed };
}

export interface CepLookupResult {
  cep: string;
  street: string;
  neighborhood: string;
  city: string;
  state: string;
  complement?: string;
}

export function normalizeCepDigits(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 8);
}

export function formatCepMask(raw: string): string {
  const d = normalizeCepDigits(raw);
  if (d.length <= 5) return d;
  return `${d.slice(0, 5)}-${d.slice(5)}`;
}

export function buildLeadDocumentStatus(raw: string): {
  digits: string;
  formatted: string;
  kind: 'empty' | 'partial' | 'cpf' | 'cnpj';
  valid: boolean | null;
  label: string;
} {
  const digits = raw.replace(/\D/g, '').slice(0, 14);
  if (!digits) {
    return { digits: '', formatted: '', kind: 'empty', valid: null, label: '' };
  }
  const formatted = formatDocumentBr(digits);
  if (digits.length === 11) {
    const valid = isValidCpf(digits);
    return {
      digits,
      formatted,
      kind: 'cpf',
      valid,
      label: valid ? 'CPF válido' : 'CPF inválido',
    };
  }
  if (digits.length === 14) {
    const valid = isValidCnpj(digits);
    return {
      digits,
      formatted,
      kind: 'cnpj',
      valid,
      label: valid ? 'CNPJ válido' : 'CNPJ inválido',
    };
  }
  return {
    digits,
    formatted,
    kind: 'partial',
    valid: null,
    label: digits.length < 11 ? `${digits.length}/11 dígitos (CPF)` : `${digits.length}/14 dígitos (CNPJ)`,
  };
}
