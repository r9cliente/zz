import type { Lead, LeadStage } from './consortium.js';
import type { LicenseStatus, PlanId } from './tenants.js';

export type DocumentKind = 'cpf' | 'cnpj' | 'partial' | 'invalid';

export interface LeadDocumentOccurrence {
  digits: string;
  formatted: string;
  kind: 'cpf' | 'cnpj';
  source: 'custom_field' | 'notes' | 'message';
  sourceLabel: string;
}

export interface LeadDocumentSearchCandidate {
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  nicheName: string;
  planId: PlanId;
  licenseStatus: LicenseStatus;
  lead: Lead;
}

export interface LeadDocumentSearchResultItem {
  compositeKey: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  nicheName: string;
  planId: PlanId;
  licenseStatus: LicenseStatus;
  leadId: string;
  name: string;
  phone: string;
  category: string;
  stage: LeadStage;
  creditAmount: number;
  assignee?: string;
  aiPaused: boolean;
  matchType: 'exact' | 'prefix' | 'contains';
  matchedDocument: LeadDocumentOccurrence;
  allDocuments: LeadDocumentOccurrence[];
}

export interface LeadDocumentSearchResponse {
  queryDigits: string;
  queryFormatted: string;
  queryKind: DocumentKind;
  isCheckDigitValid: boolean | null;
  scope: 'all_tenants' | 'active_tenant';
  totalMatches: number;
  results: LeadDocumentSearchResultItem[];
}

/** Extract only numeric digits (max 14 for CNPJ). */
export function normalizeDocumentDigits(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 14);
}

/** Detect CPF (11), CNPJ (14), partial (3..13), or invalid (<3). */
export function detectDocumentKind(digits: string): DocumentKind {
  const clean = digits.replace(/\D/g, '');
  if (clean.length === 11) return 'cpf';
  if (clean.length === 14) return 'cnpj';
  if (clean.length >= 3 && clean.length < 14) return 'partial';
  return 'invalid';
}

/** Apply live Brazilian CPF/CNPJ mask while typing or formatting results. */
export function formatDocumentBr(raw: string): string {
  const d = normalizeDocumentDigits(raw);
  if (!d) return '';
  if (d.length <= 11) {
    // CPF mask: 000.000.000-00
    return d
      .replace(/^(\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/^(\d{3})\.(\d{3})\.(\d{3})(\d{1,2})/, '$1.$2.$3-$4');
  }
  // CNPJ mask: 00.000.000/0000-00
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/^(\d{2})\.(\d{3})\.(\d{3})(\d)/, '$1.$2.$3/$4')
    .replace(/^(\d{2})\.(\d{3})\.(\d{3})\/(\d{4})(\d{1,2})/, '$1.$2.$3/$4-$5');
}

/** Brazilian CPF mod-11 check-digit validation. */
export function isValidCpf(raw: string): boolean {
  const d = raw.replace(/\D/g, '');
  if (d.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(d)) return false;

  let sum1 = 0;
  for (let i = 0; i < 9; i += 1) sum1 += Number(d[i]) * (10 - i);
  const rem1 = (sum1 * 10) % 11;
  const check1 = rem1 === 10 ? 0 : rem1;
  if (check1 !== Number(d[9])) return false;

  let sum2 = 0;
  for (let i = 0; i < 10; i += 1) sum2 += Number(d[i]) * (11 - i);
  const rem2 = (sum2 * 10) % 11;
  const check2 = rem2 === 10 ? 0 : rem2;
  return check2 === Number(d[10]);
}

/** Brazilian CNPJ mod-11 check-digit validation. */
export function isValidCnpj(raw: string): boolean {
  const d = raw.replace(/\D/g, '');
  if (d.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(d)) return false;

  const weights1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let sum1 = 0;
  for (let i = 0; i < 12; i += 1) sum1 += Number(d[i]) * weights1[i];
  const rem1 = sum1 % 11;
  const check1 = rem1 < 2 ? 0 : 11 - rem1;
  if (check1 !== Number(d[12])) return false;

  const weights2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let sum2 = 0;
  for (let i = 0; i < 13; i += 1) sum2 += Number(d[i]) * weights2[i];
  const rem2 = sum2 % 11;
  const check2 = rem2 < 2 ? 0 : 11 - rem2;
  return check2 === Number(d[13]);
}

const DOC_KEY_HINT_REGEX = /cpf|cnpj|doc|documento|inscricao|inscrição|receita/i;
const FORMATTED_CNPJ_REGEX = /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g;
const FORMATTED_CPF_REGEX = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g;

function extractDocumentsFromText(
  text: string,
  source: LeadDocumentOccurrence['source'],
  sourceLabel: string,
  seen: Set<string>,
  target: LeadDocumentOccurrence[],
  forceFieldHint = false,
): void {
  if (!text) return;
  const pushIfNew = (rawMatch: string) => {
    const digits = rawMatch.replace(/\D/g, '');
    if (digits.length !== 11 && digits.length !== 14) return;
    if (seen.has(digits)) return;
    seen.add(digits);
    target.push({
      digits,
      formatted: formatDocumentBr(digits),
      kind: digits.length === 14 ? 'cnpj' : 'cpf',
      source,
      sourceLabel,
    });
  };

  if (forceFieldHint) {
    const onlyDigits = text.replace(/\D/g, '');
    if (onlyDigits.length === 11 || onlyDigits.length === 14) {
      pushIfNew(onlyDigits);
      return;
    }
  }

  for (const match of text.matchAll(FORMATTED_CNPJ_REGEX)) {
    pushIfNew(match[0]);
  }
  for (const match of text.matchAll(FORMATTED_CPF_REGEX)) {
    pushIfNew(match[0]);
  }
}

/** Extract all unique CPF/CNPJ occurrences across a lead's custom fields, notes, and messages/transcripts. */
export function extractLeadDocuments(lead: Lead): LeadDocumentOccurrence[] {
  const results: LeadDocumentOccurrence[] = [];
  const seen = new Set<string>();

  if (lead.customFields && typeof lead.customFields === 'object') {
    for (const [key, value] of Object.entries(lead.customFields)) {
      if (typeof value !== 'string' || !value.trim()) continue;
      const isDocKey = DOC_KEY_HINT_REGEX.test(key);
      extractDocumentsFromText(value, 'custom_field', `Campo: ${key}`, seen, results, isDocKey);
    }
  }

  if (lead.notes) {
    extractDocumentsFromText(lead.notes, 'notes', 'Anotações do lead', seen, results);
  }

  if (Array.isArray(lead.messages)) {
    for (const msg of lead.messages) {
      if (msg.text) {
        extractDocumentsFromText(msg.text, 'message', 'Conversa WhatsApp', seen, results);
      }
      if (msg.transcript) {
        extractDocumentsFromText(msg.transcript, 'message', 'Áudio transcrito', seen, results);
      }
    }
  }

  return results;
}

const MATCH_RANK: Record<LeadDocumentSearchResultItem['matchType'], number> = {
  exact: 0,
  prefix: 1,
  contains: 2,
};

export function searchLeadsByDocument(
  candidates: readonly LeadDocumentSearchCandidate[],
  rawQuery: string,
  options?: { scope?: 'all_tenants' | 'active_tenant'; limit?: number },
): LeadDocumentSearchResponse {
  const queryDigits = normalizeDocumentDigits(rawQuery);
  const queryKind = detectDocumentKind(queryDigits);
  const queryFormatted = formatDocumentBr(queryDigits);
  const isCheckDigitValid =
    queryKind === 'cpf'
      ? isValidCpf(queryDigits)
      : queryKind === 'cnpj'
        ? isValidCnpj(queryDigits)
        : null;
  const scope = options?.scope ?? 'active_tenant';
  const limit = Math.max(1, Math.min(50, options?.limit ?? 20));

  if (queryDigits.length < 3) {
    return {
      queryDigits,
      queryFormatted,
      queryKind,
      isCheckDigitValid,
      scope,
      totalMatches: 0,
      results: [],
    };
  }

  const matched: LeadDocumentSearchResultItem[] = [];

  for (const candidate of candidates) {
    const docs = extractLeadDocuments(candidate.lead);
    if (docs.length === 0) continue;

    let bestDoc: LeadDocumentOccurrence | null = null;
    let bestType: LeadDocumentSearchResultItem['matchType'] | null = null;

    for (const doc of docs) {
      let type: LeadDocumentSearchResultItem['matchType'] | null = null;
      if (doc.digits === queryDigits) {
        type = 'exact';
      } else if (doc.digits.startsWith(queryDigits)) {
        type = 'prefix';
      } else if (doc.digits.includes(queryDigits)) {
        type = 'contains';
      }
      if (!type) continue;
      if (!bestType || MATCH_RANK[type] < MATCH_RANK[bestType]) {
        bestType = type;
        bestDoc = doc;
      }
    }

    if (!bestDoc || !bestType) continue;

    matched.push({
      compositeKey: `${candidate.tenantId}::${candidate.lead.id}`,
      tenantId: candidate.tenantId,
      tenantName: candidate.tenantName,
      tenantSlug: candidate.tenantSlug,
      nicheName: candidate.nicheName,
      planId: candidate.planId,
      licenseStatus: candidate.licenseStatus,
      leadId: candidate.lead.id,
      name: candidate.lead.name,
      phone: candidate.lead.phone,
      category: candidate.lead.category || '—',
      stage: candidate.lead.stage,
      creditAmount: Number.isFinite(candidate.lead.creditAmount)
        ? candidate.lead.creditAmount
        : 0,
      assignee: candidate.lead.assignee,
      aiPaused: Boolean(candidate.lead.aiPaused),
      matchType: bestType,
      matchedDocument: bestDoc,
      allDocuments: docs,
    });
  }

  matched.sort((a, b) => {
    const rankDiff = MATCH_RANK[a.matchType] - MATCH_RANK[b.matchType];
    if (rankDiff !== 0) return rankDiff;
    const valDiff = b.creditAmount - a.creditAmount;
    if (valDiff !== 0) return valDiff;
    return a.name.localeCompare(b.name, 'pt-BR');
  });

  return {
    queryDigits,
    queryFormatted,
    queryKind,
    isCheckDigitValid,
    scope,
    totalMatches: matched.length,
    results: matched.slice(0, limit),
  };
}
