import { formatBRL, type BotSettings, type Invoice, type Lead, type WhatsAppSession } from './consortium';
import type { RankedCatalogProduct } from './catalog';
import type { TenantRecord } from './tenants';
import type { TenantPlatformConfig } from './agentPlatform';
import {
  detectDocumentKind,
  extractLeadDocuments,
  isValidCnpj,
  isValidCpf,
  normalizeDocumentDigits,
  type LeadDocumentOccurrence,
  type LeadDocumentSearchResultItem,
} from './leadDocumentSearch';

export type SidebarSearchResultCategory =
  | 'menu'
  | 'lead'
  | 'venda'
  | 'item'
  | 'numero'
  | 'local'
  | 'operacao';

export type SidebarLeadFilterMode = 'all' | 'name' | 'document' | 'cep' | 'phone';

export type SidebarAutocompleteMatchKind = 'name' | 'cpf' | 'cnpj' | 'cep' | 'phone';

export interface SidebarAutocompleteSuggestion {
  id: string;
  leadId: string;
  tenantId?: string;
  tenantName?: string;
  isCrossTenant?: boolean;
  leadName: string;
  value: string;
  displayMatch: string;
  matchKind: SidebarAutocompleteMatchKind;
  matchLabel: string;
  stage: string;
  phone: string;
  creditAmount: number;
  score: number;
  isExact?: boolean;
  isValidDoc?: boolean | null;
}

export interface SidebarNavDescriptor {
  key: string;
  label: string;
  group: string;
  keywords?: string[];
  badge?: string;
}

export interface SidebarSearchResultItem {
  id: string;
  category: SidebarSearchResultCategory;
  categoryLabel: string;
  title: string;
  subtitle: string;
  meta?: string;
  targetSection: string;
  leadId?: string;
  tenantId?: string;
  isCrossTenant?: boolean;
  score: number;
  matchedHint?: string;
}

export interface SidebarSearchIndexSource {
  navItems: SidebarNavDescriptor[];
  leads?: Lead[];
  invoices?: Invoice[];
  catalogItems?: RankedCatalogProduct[];
  sessions?: WhatsAppSession[];
  activeTenant?: TenantRecord | null;
  settings?: BotSettings | null;
  platformConfig?: TenantPlatformConfig | null;
}

export interface SidebarSearchOutput {
  query: string;
  filterMode: SidebarLeadFilterMode;
  detectedKind: SidebarLeadFilterMode | null;
  matchedNavKeys: string[];
  records: SidebarSearchResultItem[];
  autocompleteSuggestions: SidebarAutocompleteSuggestion[];
  leadMatchesCount: number;
  totalCount: number;
}

export const SIDEBAR_NAV_KEYWORDS: Record<string, string[]> = {
  dashboard_ia: ['painel', 'inicio', 'home', 'metricas', 'kpi', 'resumo', 'treino', 'ia'],
  adestrar_mascote: ['adestrar', 'mascote', 'treinar', 'livros', 'arquivos', 'pdf', 'sites', 'textos', 'comandar', 'vendas', 'closer', 'objecoes', 'arena', 'conversao', 'pix', 'caixa'],
  editor_agente: ['agente', 'estudio', 'bot', 'prompt', 'mascote', 'empresa', 'local', 'cep', 'cidade', 'conhecimento'],
  followup: ['follow-up', 'retorno', 'cadencia', 'lembrete', 'recuperacao', 'reengajamento'],
  campanhas: ['disparo', 'broadcast', 'massa', 'envio', 'lista', 'campanha'],
  modelos: ['template', 'mensagem', 'script', 'copiar', 'atalho', 'modelos'],
  integracoes: ['google', 'calendar', 'agenda', 'reuniao', 'mcp', 'claude', 'ferramentas', 'estoque', 'fornecedor'],
  webhooks: ['evento', 'disparar', 'api', 'http', 'integracao', 'callback', 'notificacao'],
  chaves: ['api key', 'gemini', 'openai', 'token', 'credencial', 'cofre', 'chave'],
  dev_portal: ['dev', 'desenvolvedor', 'docs', 'documentacao', 'api', 'openapi', 'swagger', 'sdk', 'addons', 'add-ons', 'plugins', 'extensoes', 'conexoes', 'implementacoes', 'sandbox', 'hmac', 'mcp', 'scaffold'],
  marketplace: ['marketplace', 'loja', 'addons', 'add-ons', 'plugins', 'publicar', 'estudio', 'dev', 'contratar', 'extensoes', 'assinatura', 'aprovacao', 'moderacao', 'vagas', 'freelancer', 'freelancers', 'freela', 'talentos', 'qualificacoes', 'interesses', 'avaliacao', 'pontuacao', 'ranking', 'chamados', 'diarias', 'garcom', 'barbeiro', 'pintor', 'pedreiro', 'diarista', 'escrow', 'retencao', 'freelas'],
  configuracoes: ['whatsapp', 'numero', 'qr', 'qrcode', 'baileys', 'sessao', 'voz', 'audio', 'tts', 'instalador'],
  conversas: ['chat', 'inbox', 'mensagens', 'atendimento', 'whatsapp', 'cliente', 'lead', 'conversa'],
  crm: ['kanban', 'funil', 'pipeline', 'lead', 'leads', 'etapa', 'negocio', 'oportunidade', 'vendas'],
  catalogo: ['produtos', 'itens', 'item', 'preco', 'valor', 'estoque', 'sku', 'loja', 'fornecedor', 'foto'],
  delivery: ['delivery', 'entrega', 'entregas', 'motoboy', 'motoboys', 'rota', 'rotas', 'roteirizacao', 'despacho', 'pronto', 'mapa', 'gps', 'fila'],
  simulador: ['proposta', 'card', 'simulacao', 'orcamento', 'parcela', 'credito', 'valor', 'consorcio'],
  faturas: ['pix', 'boleto', 'cobranca', 'venda', 'vendas', 'pagamento', 'valor', 'fatura', 'receita'],
  nichos: ['segmento', 'nicho', 'template', 'ambiente', 'ramo', 'setor'],
  apps_android: ['apk', 'android', 'app', 'celular', 'mobile', 'build', 'builds', 'versao', 'colaboradores', 'pwa', 'qrcode'],
  admin: ['super admin', 'licenca', 'tenants', 'env', 'vps', 'mrr', 'afiliados'],
};

export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractSearchDigits(value: string): string {
  return value.replace(/\D/g, '');
}

export function formatCepBr(raw: string): string {
  const digits = extractSearchDigits(raw).slice(0, 8);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

/** Detect whether the user query looks like a lead name, CPF/CNPJ, CEP, or phone number. */
export function detectSidebarQueryKind(
  rawQuery: string,
  activeFilter: SidebarLeadFilterMode = 'all',
): SidebarLeadFilterMode | null {
  if (activeFilter !== 'all') return activeFilter;
  const trimmed = rawQuery.trim();
  if (!trimmed) return null;

  const hasLetters = /[a-zA-ZÀ-ÿ]/.test(trimmed);
  if (hasLetters) return 'name';

  const digits = extractSearchDigits(trimmed);
  if (!digits) return null;

  if (/^\d{5}-\d{0,3}$/.test(trimmed)) return 'cep';
  if (trimmed.includes('/') || (trimmed.includes('.') && digits.length >= 6)) return 'document';
  if (trimmed.includes('(') || trimmed.includes('+') || (trimmed.startsWith('55') && digits.length >= 12)) {
    return 'phone';
  }

  if (digits.length === 8) return 'cep';
  if (digits.length === 14 || digits.length === 12 || digits.length === 13) return 'document';
  if (digits.length === 11) {
    if (isValidCpf(digits)) return 'document';
    return 'phone';
  }
  if (digits.length >= 9) return 'phone';
  return null;
}

function formatNumericVariants(amount: number): string {
  if (!Number.isFinite(amount)) return '';
  const rounded = Math.round(amount);
  const brl = formatBRL(amount);
  return `${brl} ${rounded} ${amount.toFixed(2).replace('.', ',')}`;
}

function extractCepMatches(text: string): string[] {
  const matches = text.match(/\b\d{5}-?\d{3}\b/g);
  if (!matches) return [];
  return Array.from(new Set(matches.map((m) => formatCepBr(m))));
}

function extractLeadTextBlob(lead: Lead): { messageBlob: string; customFieldsBlob: string; cepHits: string[]; docHits: LeadDocumentOccurrence[] } {
  const messageBlob = (lead.messages ?? [])
    .slice(-12)
    .map((m) => `${m.text ?? ''} ${m.transcript ?? ''}`)
    .join(' ');
  const customFieldsBlob = lead.customFields
    ? Object.entries(lead.customFields)
        .filter(([, v]) => typeof v === 'string' && v.trim().length > 0)
        .map(([k, v]) => `${k} ${v}`)
        .join(' ')
    : '';
  const cepHits = extractCepMatches(`${lead.notes ?? ''} ${customFieldsBlob} ${messageBlob}`);
  const docHits = extractLeadDocuments(lead);
  return { messageBlob, customFieldsBlob, cepHits, docHits };
}

function getDocValidity(doc: LeadDocumentOccurrence): boolean {
  return doc.kind === 'cnpj' ? isValidCnpj(doc.digits) : isValidCpf(doc.digits);
}

function matchKindLabel(kind: SidebarAutocompleteMatchKind): string {
  switch (kind) {
    case 'cpf':
      return 'CPF';
    case 'cnpj':
      return 'CNPJ';
    case 'cep':
      return 'CEP';
    case 'phone':
      return 'Número';
    case 'name':
      return 'Nome';
  }
}

function scoreFieldMatch(
  tokens: string[],
  rawQueryNorm: string,
  queryDigits: string,
  primaryText: string,
  secondaryText: string,
  keywordsText: string,
): { matched: boolean; score: number } {
  if (tokens.length === 0) return { matched: false, score: 0 };

  const pNorm = normalizeSearchText(primaryText);
  const sNorm = normalizeSearchText(secondaryText);
  const kNorm = normalizeSearchText(keywordsText);
  const combinedText = `${pNorm} ${sNorm} ${kNorm}`;
  const combinedDigits = extractSearchDigits(`${primaryText} ${secondaryText} ${keywordsText}`);

  let score = 0;

  for (const token of tokens) {
    const tokenDigits = extractSearchDigits(token);
    const hasAlpha = /[a-z]/.test(token);
    const matchesInPrimary = pNorm.includes(token);
    const matchesInSecondary = sNorm.includes(token);
    const matchesInKeywords = kNorm.includes(token);
    const matchesDigits =
      !hasAlpha && tokenDigits.length >= 2 && combinedDigits.includes(tokenDigits);

    if (!matchesInPrimary && !matchesInSecondary && !matchesInKeywords && !matchesDigits) {
      return { matched: false, score: 0 };
    }

    if (pNorm === token) score += 45;
    else if (pNorm.startsWith(token)) score += 32;
    else if (matchesInPrimary) score += 22;
    else if (matchesInSecondary) score += 14;
    else if (matchesInKeywords) score += 10;
    else if (matchesDigits) score += 16;
  }

  if (pNorm.startsWith(rawQueryNorm)) score += 30;
  else if (combinedText.includes(rawQueryNorm)) score += 15;
  if (queryDigits.length >= 4 && combinedDigits.includes(queryDigits)) score += 20;

  return { matched: true, score };
}

/** Merge local autocomplete suggestions with remote CPF/CNPJ matches, deduplicating by lead+tenant. */
export function mergeRemoteDocumentSuggestions(
  local: SidebarAutocompleteSuggestion[],
  remote: LeadDocumentSearchResultItem[],
  activeTenantId?: string | null,
  limit = 8,
): SidebarAutocompleteSuggestion[] {
  const seen = new Set<string>();
  const merged: SidebarAutocompleteSuggestion[] = [];

  for (const item of local) {
    const key = `${item.tenantId ?? activeTenantId ?? 'local'}::${item.leadId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }

  for (const r of remote) {
    const key = `${r.tenantId}::${r.leadId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const kind = r.matchedDocument.kind;
    const isExact = r.matchType === 'exact';
    const baseScore = isExact ? 140 : r.matchType === 'prefix' ? 115 : 90;
    merged.push({
      id: `remote-doc:${r.compositeKey}`,
      leadId: r.leadId,
      tenantId: r.tenantId,
      tenantName: r.tenantName,
      isCrossTenant: Boolean(activeTenantId && r.tenantId !== activeTenantId),
      leadName: r.name,
      value: r.matchedDocument.formatted,
      displayMatch: r.matchedDocument.formatted,
      matchKind: kind,
      matchLabel: matchKindLabel(kind),
      stage: r.stage,
      phone: r.phone,
      creditAmount: r.creditAmount,
      score: baseScore,
      isExact,
      isValidDoc: kind === 'cnpj' ? isValidCnpj(r.matchedDocument.digits) : isValidCpf(r.matchedDocument.digits),
    });
  }

  merged.sort((a, b) => {
    if (Boolean(b.isExact) !== Boolean(a.isExact)) return b.isExact ? 1 : -1;
    if (b.score !== a.score) return b.score - a.score;
    return a.leadName.localeCompare(b.leadName, 'pt-BR');
  });

  return merged.slice(0, limit);
}

export function searchSidebarIndex(
  rawQuery: string,
  source: SidebarSearchIndexSource,
  maxRecords = 24,
  filterMode: SidebarLeadFilterMode = 'all',
): SidebarSearchOutput {
  const trimmed = rawQuery.trim();
  const normalizedQuery = normalizeSearchText(trimmed);
  const detectedKind = detectSidebarQueryKind(trimmed, filterMode);
  const queryDigits = extractSearchDigits(trimmed);
  const docQueryDigits = normalizeDocumentDigits(trimmed);

  // Quick-browse suggestions when a specific lead filter chip is active with an empty query
  if (!normalizedQuery && filterMode === 'all') {
    return {
      query: '',
      filterMode,
      detectedKind: null,
      matchedNavKeys: source.navItems.map((item) => item.key),
      records: [],
      autocompleteSuggestions: [],
      leadMatchesCount: 0,
      totalCount: source.navItems.length,
    };
  }

  const tokens = normalizedQuery ? normalizedQuery.split(' ').filter(Boolean) : [];
  const leadSuggestions: SidebarAutocompleteSuggestion[] = [];
  const leadRecords: SidebarSearchResultItem[] = [];

  // Dedicated lead-only fast filter mode (CPF/CNPJ, Nome, CEP, Número)
  if (filterMode !== 'all') {
    for (const lead of source.leads ?? []) {
      const { cepHits, docHits } = extractLeadTextBlob(lead);

      if (filterMode === 'name') {
        const nameNorm = normalizeSearchText(lead.name);
        if (!normalizedQuery) {
          leadSuggestions.push({
            id: `ac:name:${lead.id}`,
            leadId: lead.id,
            leadName: lead.name,
            value: lead.name,
            displayMatch: lead.name,
            matchKind: 'name',
            matchLabel: 'Nome',
            stage: lead.stage,
            phone: lead.phone,
            creditAmount: lead.creditAmount,
            score: 10,
          });
          continue;
        }
        const matched = tokens.every((t) => nameNorm.includes(t));
        if (!matched) continue;
        const isExact = nameNorm === normalizedQuery;
        const isPrefix = nameNorm.startsWith(normalizedQuery);
        const score = isExact ? 130 : isPrefix ? 105 : 75;
        leadSuggestions.push({
          id: `ac:name:${lead.id}`,
          leadId: lead.id,
          leadName: lead.name,
          value: lead.name,
          displayMatch: lead.name,
          matchKind: 'name',
          matchLabel: 'Nome',
          stage: lead.stage,
          phone: lead.phone,
          creditAmount: lead.creditAmount,
          score,
          isExact,
        });
        leadRecords.push({
          id: `lead:${lead.id}`,
          category: 'lead',
          categoryLabel: 'Leads',
          title: lead.name,
          subtitle: `${lead.phone} · ${lead.category}`,
          meta: formatBRL(lead.creditAmount),
          targetSection: 'conversas',
          leadId: lead.id,
          score,
          matchedHint: isExact ? 'Nome exato' : 'Nome',
        });
      } else if (filterMode === 'document') {
        if (docHits.length === 0) continue;
        if (!normalizedQuery) {
          const primaryDoc = docHits[0];
          const valid = getDocValidity(primaryDoc);
          leadSuggestions.push({
            id: `ac:doc:${lead.id}`,
            leadId: lead.id,
            leadName: lead.name,
            value: primaryDoc.formatted,
            displayMatch: primaryDoc.formatted,
            matchKind: primaryDoc.kind,
            matchLabel: matchKindLabel(primaryDoc.kind),
            stage: lead.stage,
            phone: lead.phone,
            creditAmount: lead.creditAmount,
            score: valid ? 20 : 10,
            isValidDoc: valid,
          });
          continue;
        }
        if (docQueryDigits.length < 2) continue;
        let bestDoc: LeadDocumentOccurrence | null = null;
        let bestScore = 0;
        let bestExact = false;
        for (const doc of docHits) {
          if (doc.digits === docQueryDigits) {
            bestDoc = doc;
            bestScore = 150;
            bestExact = true;
            break;
          }
          if (doc.digits.startsWith(docQueryDigits) && bestScore < 120) {
            bestDoc = doc;
            bestScore = 120;
            bestExact = false;
          } else if (doc.digits.includes(docQueryDigits) && bestScore < 95) {
            bestDoc = doc;
            bestScore = 95;
            bestExact = false;
          }
        }
        if (!bestDoc) continue;
        const valid = getDocValidity(bestDoc);
        const queryKind = detectDocumentKind(docQueryDigits);
        const hintLabel = bestExact
          ? `${matchKindLabel(bestDoc.kind)} exato${valid ? ' ✓' : ''}`
          : queryKind === 'cpf' || queryKind === 'cnpj'
            ? `${matchKindLabel(bestDoc.kind)} ${bestDoc.formatted}`
            : matchKindLabel(bestDoc.kind);
        leadSuggestions.push({
          id: `ac:doc:${lead.id}`,
          leadId: lead.id,
          leadName: lead.name,
          value: bestDoc.formatted,
          displayMatch: bestDoc.formatted,
          matchKind: bestDoc.kind,
          matchLabel: matchKindLabel(bestDoc.kind),
          stage: lead.stage,
          phone: lead.phone,
          creditAmount: lead.creditAmount,
          score: bestScore,
          isExact: bestExact,
          isValidDoc: valid,
        });
        leadRecords.push({
          id: `lead:${lead.id}`,
          category: 'lead',
          categoryLabel: 'Leads',
          title: lead.name,
          subtitle: `${bestDoc.formatted} · ${lead.phone}`,
          meta: formatBRL(lead.creditAmount),
          targetSection: 'conversas',
          leadId: lead.id,
          score: bestScore,
          matchedHint: hintLabel,
        });
      } else if (filterMode === 'cep') {
        if (cepHits.length === 0) continue;
        if (!normalizedQuery) {
          leadSuggestions.push({
            id: `ac:cep:${lead.id}`,
            leadId: lead.id,
            leadName: lead.name,
            value: cepHits[0],
            displayMatch: cepHits[0],
            matchKind: 'cep',
            matchLabel: 'CEP',
            stage: lead.stage,
            phone: lead.phone,
            creditAmount: lead.creditAmount,
            score: 15,
          });
          continue;
        }
        if (queryDigits.length < 2) continue;
        let bestCep: string | null = null;
        let bestScore = 0;
        let bestExact = false;
        for (const cep of cepHits) {
          const cepDigits = extractSearchDigits(cep);
          if (cepDigits === queryDigits) {
            bestCep = cep;
            bestScore = 140;
            bestExact = true;
            break;
          }
          if (cepDigits.startsWith(queryDigits) && bestScore < 110) {
            bestCep = cep;
            bestScore = 110;
            bestExact = false;
          } else if (cepDigits.includes(queryDigits) && bestScore < 85) {
            bestCep = cep;
            bestScore = 85;
            bestExact = false;
          }
        }
        if (!bestCep) continue;
        leadSuggestions.push({
          id: `ac:cep:${lead.id}`,
          leadId: lead.id,
          leadName: lead.name,
          value: bestCep,
          displayMatch: bestCep,
          matchKind: 'cep',
          matchLabel: 'CEP',
          stage: lead.stage,
          phone: lead.phone,
          creditAmount: lead.creditAmount,
          score: bestScore,
          isExact: bestExact,
        });
        leadRecords.push({
          id: `lead:${lead.id}`,
          category: 'lead',
          categoryLabel: 'Leads',
          title: lead.name,
          subtitle: `CEP ${bestCep} · ${lead.phone}`,
          meta: formatBRL(lead.creditAmount),
          targetSection: 'conversas',
          leadId: lead.id,
          score: bestScore,
          matchedHint: bestExact ? `CEP ${bestCep} ✓` : `CEP ${bestCep}`,
        });
      } else if (filterMode === 'phone') {
        const phoneDigits = extractSearchDigits(lead.phone);
        if (!normalizedQuery) {
          leadSuggestions.push({
            id: `ac:phone:${lead.id}`,
            leadId: lead.id,
            leadName: lead.name,
            value: lead.phone,
            displayMatch: lead.phone,
            matchKind: 'phone',
            matchLabel: 'Número',
            stage: lead.stage,
            phone: lead.phone,
            creditAmount: lead.creditAmount,
            score: 12,
          });
          continue;
        }
        if (queryDigits.length < 2 && !normalizeSearchText(lead.phone).includes(normalizedQuery)) continue;
        const localPhoneDigits = phoneDigits.startsWith('55') ? phoneDigits.slice(2) : phoneDigits;
        const isExact =
          queryDigits.length >= 8 &&
          (phoneDigits === queryDigits || localPhoneDigits === queryDigits);
        const isSuffixOrPrefix =
          queryDigits.length >= 4 &&
          (phoneDigits.startsWith(queryDigits) ||
            localPhoneDigits.startsWith(queryDigits) ||
            phoneDigits.endsWith(queryDigits));
        const containsDigits = queryDigits.length >= 2 && phoneDigits.includes(queryDigits);
        const containsText = normalizeSearchText(lead.phone).includes(normalizedQuery);
        if (!isExact && !isSuffixOrPrefix && !containsDigits && !containsText) continue;
        const score = isExact ? 140 : isSuffixOrPrefix ? 112 : 85;
        leadSuggestions.push({
          id: `ac:phone:${lead.id}`,
          leadId: lead.id,
          leadName: lead.name,
          value: lead.phone,
          displayMatch: lead.phone,
          matchKind: 'phone',
          matchLabel: 'Número',
          stage: lead.stage,
          phone: lead.phone,
          creditAmount: lead.creditAmount,
          score,
          isExact,
        });
        leadRecords.push({
          id: `lead:${lead.id}`,
          category: 'lead',
          categoryLabel: 'Leads',
          title: lead.name,
          subtitle: `${lead.phone} · ${lead.category}`,
          meta: formatBRL(lead.creditAmount),
          targetSection: 'conversas',
          leadId: lead.id,
          score,
          matchedHint: isExact ? 'Número exato' : 'Número',
        });
      }
    }

    leadSuggestions.sort((a, b) => {
      if (Boolean(b.isExact) !== Boolean(a.isExact)) return b.isExact ? 1 : -1;
      if (b.score !== a.score) return b.score - a.score;
      return b.creditAmount - a.creditAmount;
    });
    leadRecords.sort((a, b) => b.score - a.score);
    const limitedRecords = leadRecords.slice(0, maxRecords);

    return {
      query: trimmed,
      filterMode,
      detectedKind,
      matchedNavKeys: [],
      records: limitedRecords,
      autocompleteSuggestions: leadSuggestions.slice(0, 8),
      leadMatchesCount: limitedRecords.length,
      totalCount: limitedRecords.length,
    };
  }

  // 1. Filter sidebar navigation items by name, group, badge, and domain keywords
  const matchedNavScored: Array<{ key: string; score: number }> = [];
  for (const nav of source.navItems) {
    const extraKeywords = [
      ...(SIDEBAR_NAV_KEYWORDS[nav.key] ?? []),
      ...(nav.keywords ?? []),
      nav.group,
      nav.badge ?? '',
    ].join(' ');
    const res = scoreFieldMatch(tokens, normalizedQuery, queryDigits, nav.label, nav.key, extraKeywords);
    if (res.matched) {
      matchedNavScored.push({ key: nav.key, score: res.score });
    }
  }
  matchedNavScored.sort((a, b) => b.score - a.score);
  const matchedNavKeys = matchedNavScored.map((entry) => entry.key);

  const records: SidebarSearchResultItem[] = [];

  const allModeSuggestions: SidebarAutocompleteSuggestion[] = [];

  // 2. Leads (nome, CPF/CNPJ, número/telefone, etapa, valor, categoria, tags, notas, customFields, CEP/local em notas ou mensagens)
  for (const lead of source.leads ?? []) {
    const { messageBlob, customFieldsBlob, cepHits, docHits } = extractLeadTextBlob(lead);
    const docsText = docHits.map((d) => `${d.formatted} ${d.digits}`).join(' ');
    const secondary = [
      lead.phone,
      lead.category,
      lead.stage,
      lead.assignee ?? '',
      formatNumericVariants(lead.creditAmount),
    ].join(' ');
    const deepText = [
      lead.id,
      lead.notes ?? '',
      customFieldsBlob,
      docsText,
      (lead.tags ?? []).join(' '),
      cepHits.join(' '),
      messageBlob,
      'lead cliente contato telefone numero zap whatsapp cpf cnpj documento cep',
    ].join(' ');

    const res = scoreFieldMatch(tokens, normalizedQuery, queryDigits, lead.name, secondary, deepText);
    if (res.matched) {
      const matchedDoc =
        docQueryDigits.length >= 3
          ? docHits.find((doc) => doc.digits.includes(docQueryDigits)) ?? null
          : null;
      const matchedCep = cepHits.find(
        (cep) =>
          queryDigits.length >= 3 && extractSearchDigits(cep).includes(queryDigits),
      );
      const phoneDigits = extractSearchDigits(lead.phone);
      const matchedPhone =
        !matchedDoc &&
        !matchedCep &&
        queryDigits.length >= 3 &&
        phoneDigits.includes(queryDigits);

      let matchedHint: string = lead.stage;
      if (matchedDoc) {
        const isExactDoc = matchedDoc.digits === docQueryDigits;
        const valid = getDocValidity(matchedDoc);
        matchedHint = isExactDoc
          ? `${matchKindLabel(matchedDoc.kind)} exato${valid ? ' ✓' : ''}`
          : `${matchKindLabel(matchedDoc.kind)} ${matchedDoc.formatted}`;
      } else if (matchedCep) {
        matchedHint = `CEP ${matchedCep}`;
      } else if (matchedPhone) {
        matchedHint = 'Número';
      }

      const nameNorm = normalizeSearchText(lead.name);
      const isNameHit = tokens.every((t) => nameNorm.includes(t));

      let acKind: SidebarAutocompleteMatchKind = 'name';
      let acDisplay = lead.name;
      let acValue = lead.name;
      let acExact = false;
      let acValidDoc: boolean | null = null;

      if (matchedDoc) {
        acKind = matchedDoc.kind;
        acDisplay = matchedDoc.formatted;
        acValue = matchedDoc.formatted;
        acExact = matchedDoc.digits === docQueryDigits;
        acValidDoc = getDocValidity(matchedDoc);
      } else if (matchedCep) {
        acKind = 'cep';
        acDisplay = matchedCep;
        acValue = matchedCep;
        acExact = extractSearchDigits(matchedCep) === queryDigits;
      } else if (matchedPhone) {
        acKind = 'phone';
        acDisplay = lead.phone;
        acValue = lead.phone;
        const localPhone = phoneDigits.startsWith('55') ? phoneDigits.slice(2) : phoneDigits;
        acExact = phoneDigits === queryDigits || localPhone === queryDigits;
      } else if (isNameHit) {
        acExact = nameNorm === normalizedQuery;
      }

      const extraBoost = matchedDoc && acExact ? 45 : acExact ? 25 : 0;

      records.push({
        id: `lead:${lead.id}`,
        category: 'lead',
        categoryLabel: 'Leads',
        title: lead.name,
        subtitle: matchedDoc
          ? `${matchedDoc.formatted} · ${lead.phone}`
          : `${lead.phone} · ${lead.category}`,
        meta: `${formatBRL(lead.creditAmount)}`,
        targetSection: 'conversas',
        leadId: lead.id,
        score: res.score + 4 + extraBoost,
        matchedHint,
      });

      allModeSuggestions.push({
        id: `ac:${acKind}:${lead.id}`,
        leadId: lead.id,
        leadName: lead.name,
        value: acValue,
        displayMatch: acDisplay,
        matchKind: acKind,
        matchLabel: matchKindLabel(acKind),
        stage: lead.stage,
        phone: lead.phone,
        creditAmount: lead.creditAmount,
        score: res.score + extraBoost,
        isExact: acExact,
        isValidDoc: acValidDoc,
      });
    }
  }

  // 3. Vendas & Faturas PIX (id, cliente, descrição, valor, status, vencimento, pix/boleto)
  for (const invoice of source.invoices ?? []) {
    const secondary = [
      invoice.id,
      invoice.customerName,
      invoice.status,
      formatNumericVariants(invoice.amount),
      invoice.dueDate,
    ].join(' ');
    const deepText = [
      invoice.description,
      invoice.pixCode,
      invoice.boletoLine,
      invoice.pixTxid ?? '',
      invoice.pixPayerName ?? '',
      invoice.pixProvider ?? '',
      'venda vendas fatura faturas pix cobranca pagamento valor',
    ].join(' ');

    const res = scoreFieldMatch(
      tokens,
      normalizedQuery,
      queryDigits,
      `${invoice.customerName} (${invoice.id})`,
      secondary,
      deepText,
    );
    if (res.matched) {
      records.push({
        id: `venda:${invoice.id}`,
        category: 'venda',
        categoryLabel: 'Vendas & PIX',
        title: invoice.customerName,
        subtitle: `${invoice.id} · ${invoice.description}`,
        meta: formatBRL(invoice.amount),
        targetSection: 'faturas',
        leadId: invoice.leadId,
        score: res.score + 3,
        matchedHint: invoice.status,
      });
    }
  }

  // 4. Catálogo & Itens (nome, SKU/retailerId, categoria, descrição, preço/valor, estoque)
  for (const item of source.catalogItems ?? []) {
    const secondary = [
      item.category,
      item.retailerId ?? '',
      item.externalProductId ?? '',
      formatNumericVariants(item.priceBRL),
      item.availability === 'in_stock' ? 'disponivel estoque' : 'indisponivel sem estoque',
    ].join(' ');
    const deepText = [
      item.description,
      formatNumericVariants(item.revenueBRL),
      `${item.salesCount} vendas`,
      'item itens produto produtos catalogo sku preco valor venda',
    ].join(' ');

    const res = scoreFieldMatch(tokens, normalizedQuery, queryDigits, item.name, secondary, deepText);
    if (res.matched) {
      records.push({
        id: `item:${item.id}`,
        category: 'item',
        categoryLabel: 'Catálogo & Itens',
        title: item.name,
        subtitle: `${item.category}${item.retailerId ? ` · SKU ${item.retailerId}` : ''}`,
        meta: formatBRL(item.priceBRL),
        targetSection: 'catalogo',
        score: res.score + 3,
        matchedHint: item.availability === 'in_stock' ? 'Em estoque' : 'Sob encomenda',
      });
    }
  }

  // 4b. Itens de Estoque Externo varridos & pedidos sob encomenda
  const externalStock = source.platformConfig?.externalStock;
  for (const extItem of externalStock?.storefrontScannedItems ?? []) {
    const secondary = [
      extItem.sku,
      extItem.category,
      extItem.warehouse ?? '',
      externalStock?.supplierName ?? '',
      formatNumericVariants(extItem.priceBRL),
    ].join(' ');
    const deepText = [
      extItem.matchReason ?? '',
      extItem.productUrl ?? '',
      'estoque externo fornecedor encomenda item produto valor local deposito',
    ].join(' ');
    const res = scoreFieldMatch(tokens, normalizedQuery, queryDigits, extItem.name, secondary, deepText);
    if (res.matched) {
      records.push({
        id: `ext-item:${extItem.sku}`,
        category: 'item',
        categoryLabel: 'Catálogo & Itens',
        title: extItem.name,
        subtitle: `Fornecedor · SKU ${extItem.sku}${extItem.warehouse ? ` · ${extItem.warehouse}` : ''}`,
        meta: formatBRL(extItem.priceBRL),
        targetSection: 'integracoes',
        score: res.score + 1,
        matchedHint: 'Estoque externo',
      });
    }
  }
  for (const bo of externalStock?.backorderRequests ?? []) {
    const secondary = [
      bo.sku,
      bo.customerName,
      bo.customerPhone,
      bo.supplierName,
      formatNumericVariants(bo.estimatedUnitPriceBRL * bo.quantity),
    ].join(' ');
    const deepText = `${bo.status} ${bo.managerNote ?? ''} encomenda pedido venda fornecedor`;
    const res = scoreFieldMatch(tokens, normalizedQuery, queryDigits, bo.productName, secondary, deepText);
    if (res.matched) {
      records.push({
        id: `backorder:${bo.id}`,
        category: 'venda',
        categoryLabel: 'Vendas & PIX',
        title: `${bo.productName} (${bo.quantity}x)`,
        subtitle: `${bo.customerName} · ${bo.customerPhone}`,
        meta: formatBRL(bo.estimatedUnitPriceBRL * bo.quantity),
        targetSection: 'integracoes',
        score: res.score + 1,
        matchedHint: 'Encomenda',
      });
    }
  }

  // 5. Números & Sessões WhatsApp (nome, telefone, conectado, perfil business)
  for (const session of source.sessions ?? []) {
    const phoneDisplay = session.connectedPhone || session.phone || 'Sem número';
    const secondary = [
      session.phone,
      session.connectedPhone ?? '',
      session.status,
      session.businessProfile?.businessName ?? '',
    ].join(' ');
    const deepText = [
      session.id,
      session.businessProfile?.category ?? '',
      session.businessProfile?.website ?? '',
      session.businessProfile?.email ?? '',
      'numero telefone whatsapp sessao chip linha',
    ].join(' ');

    const res = scoreFieldMatch(tokens, normalizedQuery, queryDigits, session.name, secondary, deepText);
    if (res.matched) {
      records.push({
        id: `numero:${session.id}`,
        category: 'numero',
        categoryLabel: 'Números WhatsApp',
        title: session.name,
        subtitle: phoneDisplay,
        meta: session.status,
        targetSection: 'configuracoes',
        score: res.score + 2,
      });
    }
  }

  // 6. Local, CEP, CNPJ & Dados da Empresa / Agenda
  const profile = source.activeTenant?.knowledgeBase?.profile;
  if (source.activeTenant || profile) {
    const companyName = source.activeTenant?.companyName || source.settings?.companyName || 'Empresa';
    const locationText = [
      profile?.cityRegion ?? '',
      profile?.legalName ?? '',
      profile?.cnpj ?? '',
      profile?.businessHours ?? '',
      profile?.websiteUrl ?? '',
      source.activeTenant?.ownerName ?? '',
      source.activeTenant?.ownerPhone ?? '',
      source.activeTenant?.ownerEmail ?? '',
      source.activeTenant?.installSerial ?? '',
      ...(source.activeTenant?.knowledgeBase?.extractedKeywords ?? []),
    ].join(' ');
    const cepHits = extractCepMatches(locationText);
    const deepText = [
      profile?.segmentDetails ?? '',
      profile?.productsServicesSummary ?? '',
      profile?.differentials ?? '',
      cepHits.join(' '),
      'local cidade regiao endereco cep cnpj empresa unidade filial',
    ].join(' ');

    const res = scoreFieldMatch(
      tokens,
      normalizedQuery,
      queryDigits,
      companyName,
      locationText,
      deepText,
    );
    if (res.matched) {
      records.push({
        id: `local:${source.activeTenant?.id ?? 'company'}`,
        category: 'local',
        categoryLabel: 'Local & Empresa',
        title: companyName,
        subtitle: profile?.cityRegion || source.activeTenant?.ownerPhone || 'Perfil da empresa',
        meta: profile?.cnpj || (cepHits[0] ? `CEP ${cepHits[0]}` : undefined),
        targetSection: 'editor_agente',
        score: res.score,
      });
    }
  }

  // Calendar events (reuniões / agendamentos / local)
  for (const evt of source.platformConfig?.calendar?.events ?? []) {
    const secondary = [
      evt.customerName,
      evt.customerPhone,
      evt.customerEmail ?? '',
      evt.dateIso,
      evt.timeSlot,
      evt.status,
    ].join(' ');
    const deepText = [evt.meetingLink, 'agenda reuniao local horario evento'].join(' ');
    const res = scoreFieldMatch(tokens, normalizedQuery, queryDigits, evt.title, secondary, deepText);
    if (res.matched) {
      records.push({
        id: `agenda:${evt.id}`,
        category: 'local',
        categoryLabel: 'Local & Empresa',
        title: evt.title,
        subtitle: `${evt.customerName} · ${evt.customerPhone}`,
        meta: evt.timeSlot || evt.status,
        targetSection: 'integracoes',
        leadId: evt.leadId,
        score: res.score,
      });
    }
  }

  // 7. Agentes de IA, Campanhas, Modelos & Webhooks
  for (const agent of source.platformConfig?.agentTeam ?? []) {
    const secondary = `${agent.role} ${agent.objective}`;
    const deepText = `${agent.handoffTriggers.join(' ')} agente bot ia especialista`;
    const res = scoreFieldMatch(tokens, normalizedQuery, queryDigits, agent.name, secondary, deepText);
    if (res.matched) {
      records.push({
        id: `agente:${agent.id}`,
        category: 'operacao',
        categoryLabel: 'Agentes & Fluxos',
        title: agent.name,
        subtitle: agent.role,
        meta: agent.enabled ? 'Ativo' : 'Pausado',
        targetSection: 'editor_agente',
        score: res.score,
      });
    }
  }

  for (const campaign of source.platformConfig?.broadcastCampaigns ?? []) {
    const secondary = `${campaign.status} ${campaign.targetStages.join(' ')}`;
    const deepText = `${campaign.messageTemplate} campanha disparo massa`;
    const res = scoreFieldMatch(tokens, normalizedQuery, queryDigits, campaign.name, secondary, deepText);
    if (res.matched) {
      records.push({
        id: `campanha:${campaign.id}`,
        category: 'operacao',
        categoryLabel: 'Agentes & Fluxos',
        title: campaign.name,
        subtitle: `Campanha · ${campaign.status}`,
        targetSection: 'campanhas',
        score: res.score,
      });
    }
  }

  for (const webhook of source.activeTenant?.webhooks ?? []) {
    const secondary = `${webhook.url} ${webhook.events.join(' ')}`;
    const deepText = 'webhook endpoint evento integracao api';
    const res = scoreFieldMatch(tokens, normalizedQuery, queryDigits, webhook.name, secondary, deepText);
    if (res.matched) {
      records.push({
        id: `webhook:${webhook.id}`,
        category: 'operacao',
        categoryLabel: 'Agentes & Fluxos',
        title: webhook.name,
        subtitle: webhook.url,
        meta: webhook.enabled ? 'Ativo' : 'Inativo',
        targetSection: 'webhooks',
        score: res.score,
      });
    }
  }

  records.sort((a, b) => b.score - a.score);
  const limitedRecords = records.slice(0, maxRecords);
  allModeSuggestions.sort((a, b) => {
    if (Boolean(b.isExact) !== Boolean(a.isExact)) return b.isExact ? 1 : -1;
    return b.score - a.score;
  });

  return {
    query: trimmed,
    filterMode,
    detectedKind,
    matchedNavKeys,
    records: limitedRecords,
    autocompleteSuggestions: allModeSuggestions.slice(0, 8),
    leadMatchesCount: allModeSuggestions.length,
    totalCount: matchedNavKeys.length + limitedRecords.length,
  };
}
