import type { AudienceMemberSnapshot, IntentAudienceMetrics } from './intentAudiences.js';

export type AdPlatform = 'meta_ads' | 'google_ads';
export type AdCampaignObjective = 'leads' | 'mensagens_whatsapp' | 'conversao' | 'trafego';
export type AdGenderTarget = 'all' | 'female' | 'male';
export type AdKeywordMatchType = 'Phrase' | 'Exact' | 'Broad';
export type AdBidStrategy = 'lowest_cost' | 'cost_cap' | 'maximize_conversions' | 'target_cpa';
export type AdCampaignStatus =
  | 'rascunho'
  | 'exportada_csv'
  | 'enviada_meta'
  | 'enviada_google'
  | 'pausada'
  | 'arquivada';

export interface AdCreativeVariant {
  id: string;
  label: string;
  primaryText: string;
  headline: string;
  headline2: string;
  description: string;
  callToAction: string;
}

export interface AdTargetingConfig {
  ageMin: number;
  ageMax: number;
  gender: AdGenderTarget;
  placements: string[];
  locations: string[];
  languages: string[];
  bidStrategy: AdBidStrategy;
  targetCpaBRL?: number | null;
}

export interface AdScheduleConfig {
  startDate?: string;
  endDate?: string;
}

export interface AdSitelink {
  id: string;
  text: string;
  description?: string;
  url: string;
}

export interface AdCustomUtm {
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
}

export interface AdCampaignDraft {
  audienceId?: string;
  audienceName: string;
  targetNicheName: string;
  targetNicheSlug: string;
  projectTenantId?: string;
  projectName: string;
  landingUrl: string;
  campaignName: string;
  objective: AdCampaignObjective;
  dailyBudgetBRL: number;
  countryCode: string;
  regions: string[];
  primaryText: string;
  headline: string;
  headline2: string;
  description: string;
  callToAction: string;
  keywords: string[];
  keywordMatchType?: AdKeywordMatchType;
  negativeKeywords?: string[];
  creativeVariants?: AdCreativeVariant[];
  targeting?: AdTargetingConfig;
  schedule?: AdScheduleConfig;
  sitelinks?: AdSitelink[];
  customUtm?: AdCustomUtm;
  notes?: string;
}

export interface AdCampaignAudienceContext {
  audienceId?: string;
  name: string;
  targetNicheName: string;
  targetNicheSlug: string;
  recommendedOffer?: string;
  members: AudienceMemberSnapshot[];
  metrics: IntentAudienceMetrics;
}

export interface AdExportLogEntry {
  id: string;
  platform: AdPlatform | 'whatsapp_interno' | 'json_bundle';
  mode: 'csv_download' | 'api_created' | 'csv_ready' | 'api_error' | 'internal_created';
  externalCampaignId?: string;
  detail?: string;
  at: string;
}

export interface SuperCrmAdCampaignRecord {
  id: string;
  status: AdCampaignStatus;
  draft: AdCampaignDraft;
  audienceMetrics: IntentAudienceMetrics;
  audienceMembers: AudienceMemberSnapshot[];
  exports: AdExportLogEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface AdReadinessCheckItem {
  id: string;
  label: string;
  level: 'ok' | 'warn' | 'error';
  detail: string;
}

export interface AdReadinessReport {
  score: number;
  status: 'pronta' | 'atencao' | 'incompleta';
  checks: AdReadinessCheckItem[];
}

export interface AdCampaignEstimates {
  dailyBudgetBRL: number;
  monthlyBudgetBRL: number;
  impressionsLow: number;
  impressionsHigh: number;
  clicksLow: number;
  clicksHigh: number;
  leadsLow: number;
  leadsHigh: number;
  estimatedCplLow: number;
  estimatedCplHigh: number;
}

export const AD_OBJECTIVE_LABELS: Record<AdCampaignObjective, string> = {
  leads: 'Geração de Leads',
  mensagens_whatsapp: 'Mensagens (WhatsApp)',
  conversao: 'Conversões / Vendas',
  trafego: 'Tráfego para Página',
};

export const AD_CAMPAIGN_STATUS_LABELS: Record<AdCampaignStatus, string> = {
  rascunho: 'Rascunho',
  exportada_csv: 'CSV Exportado',
  enviada_meta: 'Enviada · Meta Ads',
  enviada_google: 'Enviada · Google Ads',
  pausada: 'Pausada',
  arquivada: 'Arquivada',
};

export const AD_GENDER_LABELS: Record<AdGenderTarget, string> = {
  all: 'Todos',
  female: 'Feminino',
  male: 'Masculino',
};

export const AD_BID_STRATEGY_LABELS: Record<AdBidStrategy, string> = {
  lowest_cost: 'Menor custo (Automático)',
  cost_cap: 'Limite de custo (Cost Cap)',
  maximize_conversions: 'Maximizar conversões',
  target_cpa: 'CPA desejado (Target CPA)',
};

export const AD_PLACEMENT_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'meta_feed', label: 'Feed (FB/IG)' },
  { id: 'ig_stories', label: 'Instagram Stories' },
  { id: 'ig_reels', label: 'Instagram Reels' },
  { id: 'fb_marketplace', label: 'Marketplace' },
  { id: 'google_search', label: 'Rede de Pesquisa' },
];

export const DEFAULT_TARGETING: AdTargetingConfig = {
  ageMin: 21,
  ageMax: 55,
  gender: 'all',
  placements: ['meta_feed', 'ig_stories', 'ig_reels', 'google_search'],
  locations: ['Brasil'],
  languages: ['pt_BR'],
  bidStrategy: 'lowest_cost',
  targetCpaBRL: null,
};

const OBJECTIVE_BENCHMARKS: Record<
  AdCampaignObjective,
  { cpmLow: number; cpmHigh: number; ctrLow: number; ctrHigh: number; cvrLow: number; cvrHigh: number }
> = {
  mensagens_whatsapp: { cpmLow: 16, cpmHigh: 32, ctrLow: 0.014, ctrHigh: 0.028, cvrLow: 0.14, cvrHigh: 0.28 },
  leads: { cpmLow: 20, cpmHigh: 42, ctrLow: 0.011, ctrHigh: 0.024, cvrLow: 0.08, cvrHigh: 0.18 },
  conversao: { cpmLow: 24, cpmHigh: 52, ctrLow: 0.010, ctrHigh: 0.022, cvrLow: 0.04, cvrHigh: 0.11 },
  trafego: { cpmLow: 10, cpmHigh: 22, ctrLow: 0.018, ctrHigh: 0.036, cvrLow: 0.03, cvrHigh: 0.07 },
};

const META_OBJECTIVE_MAP: Record<
  AdCampaignObjective,
  { objective: string; optimizationGoal: string; destination: string }
> = {
  leads: {
    objective: 'OUTCOME_LEADS',
    optimizationGoal: 'LEAD_GENERATION',
    destination: 'WEBSITE',
  },
  mensagens_whatsapp: {
    objective: 'OUTCOME_ENGAGEMENT',
    optimizationGoal: 'CONVERSATIONS',
    destination: 'WHATSAPP',
  },
  conversao: {
    objective: 'OUTCOME_SALES',
    optimizationGoal: 'OFFSITE_CONVERSIONS',
    destination: 'WEBSITE',
  },
  trafego: {
    objective: 'OUTCOME_TRAFFIC',
    optimizationGoal: 'LINK_CLICKS',
    destination: 'WEBSITE',
  },
};

export function slugifyAdToken(raw: string): string {
  return String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
}

export function safeCsvField(raw: string | number | boolean | null | undefined): string {
  const str = String(raw ?? '').replace(/\r?\n/g, ' ').trim();
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",;]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function normalizePhoneE164Digits(raw: string): string {
  const digits = String(raw ?? '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('55') && digits.length >= 12 && digits.length <= 13) {
    return `+${digits}`;
  }
  if (digits.length === 10 || digits.length === 11) {
    return `+55${digits}`;
  }
  return `+${digits}`;
}

export function splitFirstLastName(fullName: string): { firstName: string; lastName: string } {
  const parts = String(fullName ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return { firstName: '', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

export function sanitizeHttpUrl(raw: string): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

export function sanitizeIsoDate(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return undefined;
  return trimmed;
}

export function buildSafeFinalUrlWithUtm(input: {
  baseUrl: string;
  platform: AdPlatform;
  campaignName: string;
  projectName: string;
  customUtm?: AdCustomUtm;
}): string {
  const safeBase = sanitizeHttpUrl(input.baseUrl);
  if (!safeBase) return '';
  const url = new URL(safeBase);
  url.searchParams.set('utm_source', input.platform === 'meta_ads' ? 'meta_ads' : 'google_ads');
  url.searchParams.set(
    'utm_medium',
    slugifyAdToken(input.customUtm?.utmMedium ?? '') || 'paid_social_search',
  );
  url.searchParams.set(
    'utm_campaign',
    slugifyAdToken(input.customUtm?.utmCampaign || input.campaignName) || 'super_crm_campaign',
  );
  url.searchParams.set(
    'utm_content',
    slugifyAdToken(input.customUtm?.utmContent || input.projectName) || 'projeto',
  );
  const utmTerm = slugifyAdToken(input.customUtm?.utmTerm ?? '');
  if (utmTerm) {
    url.searchParams.set('utm_term', utmTerm);
  }
  return url.toString();
}

export function clampText(raw: string, maxLen: number): string {
  const cleaned = String(raw ?? '').replace(/\r?\n/g, ' ').trim();
  if (cleaned.length <= maxLen) return cleaned;
  return cleaned.slice(0, maxLen).trim();
}

export function resolveEffectiveVariants(draft: AdCampaignDraft): AdCreativeVariant[] {
  const provided = (draft.creativeVariants ?? []).filter(
    (v) => v.headline.trim() || v.primaryText.trim() || v.description.trim(),
  );
  if (provided.length > 0) {
    return provided.slice(0, 3);
  }
  return [
    {
      id: 'var-a',
      label: 'Variação A',
      primaryText: draft.primaryText,
      headline: draft.headline,
      headline2: draft.headline2,
      description: draft.description,
      callToAction: draft.callToAction || 'WHATSAPP_MESSAGE',
    },
  ];
}

export function buildDefaultAdCampaignDraft(input: {
  audience: AdCampaignAudienceContext;
  projectTenantId?: string;
  projectName: string;
  landingUrl?: string;
}): AdCampaignDraft {
  const project = input.projectName.trim() || input.audience.targetNicheName;
  const offer =
    input.audience.recommendedOffer?.trim() ||
    `Condição especial para ${input.audience.targetNicheName}`;
  const headline = clampText(`${project} | ${input.audience.targetNicheName}`, 30);
  const headline2 = clampText('Atendimento Rápido no WhatsApp', 30);
  const description = clampText(offer, 90);
  const primaryText = `${project}: ${offer}. Fale direto com nossa equipe e receba uma proposta sob medida para o seu perfil.`;
  const keywordSeeds = Array.from(
    new Set(
      [
        input.audience.targetNicheName,
        `${input.audience.targetNicheName} orçamento`,
        project,
        `${project} preço`,
      ]
        .map((k) => k.trim().toLowerCase())
        .filter((k) => k.length >= 3),
    ),
  );
  const landingUrl = sanitizeHttpUrl(input.landingUrl ?? '') || 'https://seudominio.com.br';

  return {
    audienceId: input.audience.audienceId,
    audienceName: input.audience.name,
    targetNicheName: input.audience.targetNicheName,
    targetNicheSlug: input.audience.targetNicheSlug,
    projectTenantId: input.projectTenantId,
    projectName: project,
    landingUrl,
    campaignName: `${project} — ${input.audience.name}`.slice(0, 100),
    objective: 'mensagens_whatsapp',
    dailyBudgetBRL: 50,
    countryCode: 'BR',
    regions: ['BR'],
    primaryText,
    headline,
    headline2,
    description,
    callToAction: 'WHATSAPP_MESSAGE',
    keywords: keywordSeeds,
    keywordMatchType: 'Phrase',
    negativeKeywords: ['gratis', 'gratuito', 'emprego', 'vaga', 'curso'],
    creativeVariants: [
      {
        id: 'var-a',
        label: 'Variação A · Direta',
        primaryText,
        headline,
        headline2,
        description,
        callToAction: 'WHATSAPP_MESSAGE',
      },
    ],
    targeting: {
      ...DEFAULT_TARGETING,
      placements: [...DEFAULT_TARGETING.placements],
      locations: [...DEFAULT_TARGETING.locations],
      languages: [...DEFAULT_TARGETING.languages],
    },
    schedule: {},
    sitelinks: [],
    customUtm: {
      utmMedium: 'paid_social_search',
    },
    notes: '',
  };
}

export function sanitizeAdCampaignDraft(raw: unknown): AdCampaignDraft | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Record<string, unknown>;
  const projectName = typeof src.projectName === 'string' ? src.projectName.trim().slice(0, 80) : '';
  const campaignName = typeof src.campaignName === 'string' ? src.campaignName.trim().slice(0, 100) : '';
  if (!projectName || !campaignName) return null;

  const validObjectives: AdCampaignObjective[] = ['leads', 'mensagens_whatsapp', 'conversao', 'trafego'];
  const objective: AdCampaignObjective = validObjectives.includes(src.objective as AdCampaignObjective)
    ? (src.objective as AdCampaignObjective)
    : 'leads';

  const validMatchTypes: AdKeywordMatchType[] = ['Phrase', 'Exact', 'Broad'];
  const keywordMatchType: AdKeywordMatchType = validMatchTypes.includes(src.keywordMatchType as AdKeywordMatchType)
    ? (src.keywordMatchType as AdKeywordMatchType)
    : 'Phrase';

  const validGenders: AdGenderTarget[] = ['all', 'female', 'male'];
  const validBidStrategies: AdBidStrategy[] = [
    'lowest_cost',
    'cost_cap',
    'maximize_conversions',
    'target_cpa',
  ];

  const sanitizeStringList = (val: unknown, maxItems: number, maxLen: number): string[] =>
    Array.isArray(val)
      ? Array.from(
          new Set(
            val
              .filter((x): x is string => typeof x === 'string')
              .map((x) => x.trim().slice(0, maxLen))
              .filter(Boolean),
          ),
        ).slice(0, maxItems)
      : [];

  const rawTargeting = (src.targeting && typeof src.targeting === 'object'
    ? src.targeting
    : {}) as Record<string, unknown>;
  const ageMinRaw = Math.round(Number(rawTargeting.ageMin) || DEFAULT_TARGETING.ageMin);
  const ageMaxRaw = Math.round(Number(rawTargeting.ageMax) || DEFAULT_TARGETING.ageMax);
  const ageMin = Math.max(18, Math.min(64, ageMinRaw));
  const ageMax = Math.max(ageMin, Math.min(65, ageMaxRaw));
  const rawCpa = Number(rawTargeting.targetCpaBRL);
  const targeting: AdTargetingConfig = {
    ageMin,
    ageMax,
    gender: validGenders.includes(rawTargeting.gender as AdGenderTarget)
      ? (rawTargeting.gender as AdGenderTarget)
      : 'all',
    placements: sanitizeStringList(rawTargeting.placements, 8, 40),
    locations: sanitizeStringList(rawTargeting.locations, 20, 60),
    languages: sanitizeStringList(rawTargeting.languages, 5, 16),
    bidStrategy: validBidStrategies.includes(rawTargeting.bidStrategy as AdBidStrategy)
      ? (rawTargeting.bidStrategy as AdBidStrategy)
      : 'lowest_cost',
    targetCpaBRL: Number.isFinite(rawCpa) && rawCpa > 0 ? Math.min(100_000, Math.round(rawCpa * 100) / 100) : null,
  };
  if (targeting.placements.length === 0) targeting.placements = [...DEFAULT_TARGETING.placements];
  if (targeting.locations.length === 0) targeting.locations = [...DEFAULT_TARGETING.locations];
  if (targeting.languages.length === 0) targeting.languages = ['pt_BR'];

  const rawSchedule = (src.schedule && typeof src.schedule === 'object'
    ? src.schedule
    : {}) as Record<string, unknown>;
  const schedule: AdScheduleConfig = {
    startDate: sanitizeIsoDate(rawSchedule.startDate),
    endDate: sanitizeIsoDate(rawSchedule.endDate),
  };

  const headline = typeof src.headline === 'string' ? src.headline.trim().slice(0, 80) : projectName;
  const headline2 = typeof src.headline2 === 'string' ? src.headline2.trim().slice(0, 80) : '';
  const description = typeof src.description === 'string' ? src.description.trim().slice(0, 200) : '';
  const primaryText = typeof src.primaryText === 'string' ? src.primaryText.trim().slice(0, 1200) : '';
  const callToAction =
    typeof src.callToAction === 'string' ? src.callToAction.trim().slice(0, 40) : 'LEARN_MORE';

  const creativeVariants: AdCreativeVariant[] = Array.isArray(src.creativeVariants)
    ? src.creativeVariants
        .filter((v): v is Record<string, unknown> => Boolean(v && typeof v === 'object'))
        .slice(0, 3)
        .map((v, idx) => ({
          id:
            typeof v.id === 'string' && v.id.trim()
              ? v.id.trim().slice(0, 40)
              : `var-${idx + 1}`,
          label:
            typeof v.label === 'string' && v.label.trim()
              ? v.label.trim().slice(0, 50)
              : `Variação ${String.fromCharCode(65 + idx)}`,
          primaryText: typeof v.primaryText === 'string' ? v.primaryText.trim().slice(0, 1200) : primaryText,
          headline: typeof v.headline === 'string' ? v.headline.trim().slice(0, 80) : headline,
          headline2: typeof v.headline2 === 'string' ? v.headline2.trim().slice(0, 80) : headline2,
          description: typeof v.description === 'string' ? v.description.trim().slice(0, 200) : description,
          callToAction:
            typeof v.callToAction === 'string' && v.callToAction.trim()
              ? v.callToAction.trim().slice(0, 40)
              : callToAction,
        }))
    : [];

  const sitelinks: AdSitelink[] = Array.isArray(src.sitelinks)
    ? src.sitelinks
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .slice(0, 4)
        .map((s, idx) => ({
          id: typeof s.id === 'string' && s.id.trim() ? s.id.trim().slice(0, 40) : `sl-${idx + 1}`,
          text: typeof s.text === 'string' ? s.text.trim().slice(0, 25) : '',
          description:
            typeof s.description === 'string' ? s.description.trim().slice(0, 35) : undefined,
          url: typeof s.url === 'string' ? sanitizeHttpUrl(s.url) : '',
        }))
        .filter((s) => s.text && s.url)
    : [];

  const rawUtm = (src.customUtm && typeof src.customUtm === 'object'
    ? src.customUtm
    : {}) as Record<string, unknown>;
  const customUtm: AdCustomUtm = {
    utmMedium: typeof rawUtm.utmMedium === 'string' ? rawUtm.utmMedium.trim().slice(0, 64) : undefined,
    utmCampaign:
      typeof rawUtm.utmCampaign === 'string' ? rawUtm.utmCampaign.trim().slice(0, 64) : undefined,
    utmContent:
      typeof rawUtm.utmContent === 'string' ? rawUtm.utmContent.trim().slice(0, 64) : undefined,
    utmTerm: typeof rawUtm.utmTerm === 'string' ? rawUtm.utmTerm.trim().slice(0, 64) : undefined,
  };

  const primaryVariant = creativeVariants[0];

  return {
    audienceId: typeof src.audienceId === 'string' ? src.audienceId.trim().slice(0, 120) : undefined,
    audienceName:
      typeof src.audienceName === 'string' && src.audienceName.trim()
        ? src.audienceName.trim().slice(0, 120)
        : 'Público Super CRM',
    targetNicheName:
      typeof src.targetNicheName === 'string' && src.targetNicheName.trim()
        ? src.targetNicheName.trim().slice(0, 100)
        : projectName,
    targetNicheSlug:
      typeof src.targetNicheSlug === 'string' && src.targetNicheSlug.trim()
        ? slugifyAdToken(src.targetNicheSlug).replace(/_/g, '-')
        : slugifyAdToken(projectName).replace(/_/g, '-') || 'super-crm',
    projectTenantId:
      typeof src.projectTenantId === 'string' && src.projectTenantId.trim()
        ? src.projectTenantId.trim().slice(0, 120)
        : undefined,
    projectName,
    landingUrl:
      typeof src.landingUrl === 'string'
        ? sanitizeHttpUrl(src.landingUrl) || 'https://seudominio.com.br'
        : 'https://seudominio.com.br',
    campaignName,
    objective,
    dailyBudgetBRL: Math.max(5, Math.min(100_000, Number(src.dailyBudgetBRL) || 50)),
    countryCode: 'BR',
    regions: sanitizeStringList(src.regions, 20, 40).length > 0 ? sanitizeStringList(src.regions, 20, 40) : ['BR'],
    primaryText: primaryVariant?.primaryText || primaryText,
    headline: primaryVariant?.headline || headline,
    headline2: primaryVariant?.headline2 || headline2,
    description: primaryVariant?.description || description,
    callToAction: primaryVariant?.callToAction || callToAction,
    keywords: sanitizeStringList(src.keywords, 30, 60),
    keywordMatchType,
    negativeKeywords: sanitizeStringList(src.negativeKeywords, 40, 60),
    creativeVariants: creativeVariants.length > 0 ? creativeVariants : undefined,
    targeting,
    schedule,
    sitelinks,
    customUtm,
    notes: typeof src.notes === 'string' ? src.notes.trim().slice(0, 800) : '',
  };
}

export function validateAdCampaignReadiness(
  draft: AdCampaignDraft,
  audienceCount: number,
): AdReadinessReport {
  const checks: AdReadinessCheckItem[] = [];
  const variants = resolveEffectiveVariants(draft);
  const validUrl = sanitizeHttpUrl(draft.landingUrl);
  const isPlaceholderUrl = !validUrl || validUrl.includes('seudominio.com.br');

  checks.push({
    id: 'identity',
    label: 'Projeto e nome da campanha',
    level: draft.projectName.trim() && draft.campaignName.trim() ? 'ok' : 'error',
    detail:
      draft.projectName.trim() && draft.campaignName.trim()
        ? `${draft.projectName} · ${draft.campaignName}`
        : 'Informe o nome do projeto e da campanha.',
  });

  checks.push({
    id: 'landing_url',
    label: 'URL de destino válida',
    level: !validUrl ? 'error' : isPlaceholderUrl ? 'warn' : 'ok',
    detail: !validUrl
      ? 'Use uma URL começando com https:// ou http://.'
      : isPlaceholderUrl
        ? 'Substitua o domínio de exemplo (seudominio.com.br) pela landing page real.'
        : validUrl,
  });

  checks.push({
    id: 'budget',
    label: 'Orçamento diário definido',
    level: draft.dailyBudgetBRL >= 20 ? 'ok' : draft.dailyBudgetBRL >= 5 ? 'warn' : 'error',
    detail:
      draft.dailyBudgetBRL >= 20
        ? `R$ ${draft.dailyBudgetBRL.toFixed(0)}/dia (~R$ ${(draft.dailyBudgetBRL * 30).toFixed(0)}/mês).`
        : draft.dailyBudgetBRL >= 5
          ? `R$ ${draft.dailyBudgetBRL.toFixed(0)}/dia é baixo para aprendizado rápido.`
          : 'Orçamento mínimo recomendado: R$ 5/dia.',
  });

  const hasLongHeadline = variants.some((v) => v.headline.length > 30 || v.headline2.length > 30);
  const hasLongDesc = variants.some((v) => v.description.length > 90);
  const hasEmptyPrimary = variants.some((v) => !v.primaryText.trim() || !v.headline.trim());
  checks.push({
    id: 'creatives',
    label: `Criativos (${variants.length} variação${variants.length > 1 ? 'ões' : ''})`,
    level: hasEmptyPrimary ? 'error' : hasLongHeadline || hasLongDesc ? 'warn' : 'ok',
    detail: hasEmptyPrimary
      ? 'Preencha título e texto principal em todas as variações.'
      : hasLongHeadline || hasLongDesc
        ? 'Algum título (>30) ou descrição (>90) será truncado na exportação Google Ads.'
        : 'Dentro dos limites do Meta Ads e Google Ads.',
  });

  checks.push({
    id: 'ab_test',
    label: 'Teste A/B de criativos',
    level: variants.length >= 2 ? 'ok' : 'warn',
    detail:
      variants.length >= 2
        ? `${variants.length} variações configuradas para comparação de CTR.`
        : 'Adicione uma 2ª variação para testar abordagens diferentes.',
  });

  checks.push({
    id: 'keywords',
    label: 'Palavras-chave Google Search',
    level: draft.keywords.length >= 3 ? 'ok' : draft.keywords.length >= 1 ? 'warn' : 'warn',
    detail:
      draft.keywords.length >= 3
        ? `${draft.keywords.length} positivas · ${(draft.negativeKeywords ?? []).length} negativas.`
        : draft.keywords.length >= 1
          ? 'Adicione pelo menos 3 palavras-chave para ampliar o alcance.'
          : 'Sem palavras-chave (obrigatório para campanhas Google Search).',
  });

  checks.push({
    id: 'audience',
    label: 'Tamanho da lista de público',
    level: audienceCount >= 100 ? 'ok' : audienceCount > 0 ? 'warn' : 'warn',
    detail:
      audienceCount >= 100
        ? `${audienceCount} contatos (ótimo para Custom Audience / Customer Match).`
        : audienceCount > 0
          ? `${audienceCount} contatos. Meta/Google recomendam 100+ para melhor correspondência.`
          : 'Lista vazia: use como segmentação fria ou vincule um público salvo.',
  });

  const maxPoints = checks.length * 2;
  const points = checks.reduce(
    (sum, c) => sum + (c.level === 'ok' ? 2 : c.level === 'warn' ? 1 : 0),
    0,
  );
  const score = Math.round((points / maxPoints) * 100);
  const hasError = checks.some((c) => c.level === 'error');
  const status: AdReadinessReport['status'] = hasError
    ? 'incompleta'
    : score >= 80
      ? 'pronta'
      : 'atencao';

  return { score, status, checks };
}

export function estimateAdCampaignMetrics(
  draft: AdCampaignDraft,
  audienceCount: number,
): AdCampaignEstimates {
  const daily = Math.max(5, Number(draft.dailyBudgetBRL) || 50);
  const monthly = daily * 30;
  const bench = OBJECTIVE_BENCHMARKS[draft.objective];
  // Slight efficiency lift when targeting a warm CRM list
  const warmBonus = audienceCount >= 50 ? 1.15 : audienceCount > 0 ? 1.05 : 1;

  const impressionsLow = Math.round((monthly / bench.cpmHigh) * 1000);
  const impressionsHigh = Math.round((monthly / bench.cpmLow) * 1000);
  const clicksLow = Math.max(1, Math.round(impressionsLow * bench.ctrLow));
  const clicksHigh = Math.max(clicksLow + 1, Math.round(impressionsHigh * bench.ctrHigh));
  const leadsLow = Math.max(1, Math.round(clicksLow * bench.cvrLow * warmBonus));
  const leadsHigh = Math.max(leadsLow + 1, Math.round(clicksHigh * bench.cvrHigh * warmBonus));

  return {
    dailyBudgetBRL: daily,
    monthlyBudgetBRL: monthly,
    impressionsLow,
    impressionsHigh,
    clicksLow,
    clicksHigh,
    leadsLow,
    leadsHigh,
    estimatedCplLow: Math.round(monthly / leadsHigh),
    estimatedCplHigh: Math.round(monthly / leadsLow),
  };
}

/**
 * Meta Ads Custom Audience CSV (Customer List upload).
 */
export function buildMetaAdsCustomerCsv(members: readonly AudienceMemberSnapshot[]): string {
  const header = ['phone', 'fn', 'ln', 'country', 'value'].join(',');
  const rows = members.map((m) => {
    const { firstName, lastName } = splitFirstLastName(m.leadName);
    return [
      safeCsvField(normalizePhoneE164Digits(m.phone)),
      safeCsvField(firstName),
      safeCsvField(lastName),
      safeCsvField('BR'),
      safeCsvField(Number.isFinite(m.dealValueBRL) && m.dealValueBRL > 0 ? m.dealValueBRL.toFixed(2) : ''),
    ].join(',');
  });
  return `\uFEFF${[header, ...rows].join('\n')}`;
}

/**
 * Meta Ads Manager Bulk Import CSV (Campaign + Ad Set + A/B Ad Variants).
 * Defaults to PAUSED so spend only starts after explicit review in Ads Manager.
 */
export function buildMetaAdsCampaignCsv(draft: AdCampaignDraft): string {
  const metaObj = META_OBJECTIVE_MAP[draft.objective];
  const variants = resolveEffectiveVariants(draft);
  const targeting = draft.targeting ?? DEFAULT_TARGETING;
  const finalUrl = buildSafeFinalUrlWithUtm({
    baseUrl: draft.landingUrl,
    platform: 'meta_ads',
    campaignName: draft.campaignName,
    projectName: draft.projectName,
    customUtm: draft.customUtm,
  });
  const adSetName = `${draft.targetNicheName} · ${draft.audienceName}`.slice(0, 100);
  const budgetCents = Math.max(500, Math.round((Number(draft.dailyBudgetBRL) || 50) * 100));
  const metaPositions = targeting.placements
    .filter((p) => p !== 'google_search')
    .join('; ');
  const genderValue =
    targeting.gender === 'female' ? '2' : targeting.gender === 'male' ? '1' : '';

  const header = [
    'Campaign Name',
    'Campaign Status',
    'Campaign Objective',
    'Buying Type',
    'Daily Budget',
    'Ad Set Name',
    'Ad Set Run Status',
    'Optimization Goal',
    'Billing Event',
    'Destination Type',
    'Countries',
    'Age Min',
    'Age Max',
    'Gender',
    'Publisher Platforms',
    'Start Time',
    'Stop Time',
    'Ad Name',
    'Ad Status',
    'Body',
    'Title',
    'Link Description',
    'Call to Action',
    'Website URL',
  ].join(',');

  const rows = variants.map((v, idx) => {
    const adName = `${draft.projectName} · ${v.label || `Criativo ${idx + 1}`}`.slice(0, 100);
    return [
      safeCsvField(draft.campaignName),
      safeCsvField('PAUSED'),
      safeCsvField(metaObj.objective),
      safeCsvField('AUCTION'),
      safeCsvField(budgetCents),
      safeCsvField(adSetName),
      safeCsvField('PAUSED'),
      safeCsvField(metaObj.optimizationGoal),
      safeCsvField('IMPRESSIONS'),
      safeCsvField(metaObj.destination),
      safeCsvField(draft.countryCode || 'BR'),
      safeCsvField(targeting.ageMin),
      safeCsvField(targeting.ageMax),
      safeCsvField(genderValue),
      safeCsvField(metaPositions || 'facebook; instagram'),
      safeCsvField(draft.schedule?.startDate ?? ''),
      safeCsvField(draft.schedule?.endDate ?? ''),
      safeCsvField(adName),
      safeCsvField('PAUSED'),
      safeCsvField(v.primaryText),
      safeCsvField(v.headline),
      safeCsvField(v.description),
      safeCsvField(v.callToAction || 'LEARN_MORE'),
      safeCsvField(finalUrl),
    ].join(',');
  });

  return `\uFEFF${[header, ...rows].join('\n')}`;
}

/**
 * Google Ads Customer Match CSV.
 */
export function buildGoogleAdsCustomerMatchCsv(members: readonly AudienceMemberSnapshot[]): string {
  const header = ['Phone', 'First Name', 'Last Name', 'Country', 'Value'].join(',');
  const rows = members.map((m) => {
    const { firstName, lastName } = splitFirstLastName(m.leadName);
    return [
      safeCsvField(normalizePhoneE164Digits(m.phone)),
      safeCsvField(firstName),
      safeCsvField(lastName),
      safeCsvField('BR'),
      safeCsvField(Number.isFinite(m.dealValueBRL) && m.dealValueBRL > 0 ? m.dealValueBRL.toFixed(2) : ''),
    ].join(',');
  });
  return `\uFEFF${[header, ...rows].join('\n')}`;
}

/**
 * Google Ads Editor Bulk Import CSV (Campaign + Ad Group + RSA Variants + Keywords + Negatives + Sitelinks).
 * Enforces 30-char headline and 90-char description limits.
 */
export function buildGoogleAdsEditorCsv(draft: AdCampaignDraft): string {
  const variants = resolveEffectiveVariants(draft);
  const matchType: AdKeywordMatchType = draft.keywordMatchType ?? 'Phrase';
  const finalUrl = buildSafeFinalUrlWithUtm({
    baseUrl: draft.landingUrl,
    platform: 'google_ads',
    campaignName: draft.campaignName,
    projectName: draft.projectName,
    customUtm: draft.customUtm,
  });
  const adGroup = `${draft.targetNicheName} · ${draft.audienceName}`.slice(0, 80);
  const dailyBudget = Math.max(5, Number(draft.dailyBudgetBRL) || 50).toFixed(2);
  const path1 = clampText(slugifyAdToken(draft.targetNicheName).replace(/_/g, '-'), 15);
  const path2 = 'orcamento';

  const header = [
    'Campaign',
    'Campaign Status',
    'Campaign Type',
    'Budget',
    'Ad Group',
    'Ad Group Status',
    'Ad Type',
    'Headline 1',
    'Headline 2',
    'Headline 3',
    'Description 1',
    'Description 2',
    'Final URL',
    'Path 1',
    'Path 2',
    'Keyword',
    'Criterion Type',
    'Sitelink text',
    'Description line 1',
  ].join(',');

  const adRows = variants.map((v) => {
    const h1 = clampText(v.headline || draft.projectName, 30);
    const h2 = clampText(v.headline2 || 'Atendimento Rápido', 30);
    const h3 = clampText(draft.targetNicheName, 30);
    const d1 = clampText(v.description || v.primaryText, 90);
    const d2 = clampText(`Fale com ${draft.projectName} e solicite sua proposta agora.`, 90);
    return [
      safeCsvField(draft.campaignName),
      safeCsvField('Paused'),
      safeCsvField('Search'),
      safeCsvField(dailyBudget),
      safeCsvField(adGroup),
      safeCsvField('Paused'),
      safeCsvField('Responsive search ad'),
      safeCsvField(h1),
      safeCsvField(h2),
      safeCsvField(h3),
      safeCsvField(d1),
      safeCsvField(d2),
      safeCsvField(finalUrl),
      safeCsvField(path1),
      safeCsvField(path2),
      '',
      '',
      '',
      '',
    ].join(',');
  });

  const keywordRows = draft.keywords
    .map((k) => k.trim())
    .filter(Boolean)
    .slice(0, 30)
    .map((kw) =>
      [
        safeCsvField(draft.campaignName),
        '',
        '',
        '',
        safeCsvField(adGroup),
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        safeCsvField(kw),
        safeCsvField(matchType),
        '',
        '',
      ].join(','),
    );

  const negativeRows = (draft.negativeKeywords ?? [])
    .map((k) => k.trim())
    .filter(Boolean)
    .slice(0, 40)
    .map((kw) =>
      [
        safeCsvField(draft.campaignName),
        '',
        '',
        '',
        safeCsvField(adGroup),
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        safeCsvField(kw),
        safeCsvField('Campaign Negative Phrase'),
        '',
        '',
      ].join(','),
    );

  const sitelinkRows = (draft.sitelinks ?? [])
    .filter((s) => s.text.trim() && sanitizeHttpUrl(s.url))
    .slice(0, 4)
    .map((s) =>
      [
        safeCsvField(draft.campaignName),
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        safeCsvField(sanitizeHttpUrl(s.url)),
        '',
        '',
        '',
        '',
        safeCsvField(clampText(s.text, 25)),
        safeCsvField(clampText(s.description ?? '', 35)),
      ].join(','),
    );

  return `\uFEFF${[header, ...adRows, ...keywordRows, ...negativeRows, ...sitelinkRows].join('\n')}`;
}

export function buildMetaAdsApiPayload(draft: AdCampaignDraft): Record<string, unknown> {
  const metaObj = META_OBJECTIVE_MAP[draft.objective];
  return {
    name: draft.campaignName.slice(0, 100),
    objective: metaObj.objective,
    status: 'PAUSED',
    special_ad_categories: [],
    daily_budget: Math.max(500, Math.round((Number(draft.dailyBudgetBRL) || 50) * 100)),
  };
}

export function buildGoogleAdsApiPayload(draft: AdCampaignDraft): Record<string, unknown> {
  return {
    operations: [
      {
        create: {
          name: draft.campaignName.slice(0, 120),
          advertisingChannelType: 'SEARCH',
          status: 'PAUSED',
          dailyBudgetMicros: Math.max(5_000_000, Math.round((Number(draft.dailyBudgetBRL) || 50) * 1_000_000)),
          finalUrl: buildSafeFinalUrlWithUtm({
            baseUrl: draft.landingUrl,
            platform: 'google_ads',
            campaignName: draft.campaignName,
            projectName: draft.projectName,
            customUtm: draft.customUtm,
          }),
        },
      },
    ],
  };
}

export function buildAdCampaignJsonBundle(
  draft: AdCampaignDraft,
  members: readonly AudienceMemberSnapshot[],
  metrics: IntentAudienceMetrics,
): string {
  const variants = resolveEffectiveVariants(draft);
  const bundle = {
    schemaVersion: '1.0',
    exportedAt: new Date().toISOString(),
    safetyStatus: 'PAUSED',
    campaign: {
      ...draft,
      landingUrl: sanitizeHttpUrl(draft.landingUrl),
      creativeVariants: variants,
    },
    urls: {
      metaAds: buildSafeFinalUrlWithUtm({
        baseUrl: draft.landingUrl,
        platform: 'meta_ads',
        campaignName: draft.campaignName,
        projectName: draft.projectName,
        customUtm: draft.customUtm,
      }),
      googleAds: buildSafeFinalUrlWithUtm({
        baseUrl: draft.landingUrl,
        platform: 'google_ads',
        campaignName: draft.campaignName,
        projectName: draft.projectName,
        customUtm: draft.customUtm,
      }),
    },
    audienceSummary: metrics,
    audienceContacts: members.map((m) => {
      const { firstName, lastName } = splitFirstLastName(m.leadName);
      return {
        phone: normalizePhoneE164Digits(m.phone),
        firstName,
        lastName,
        country: 'BR',
        valueBRL: m.dealValueBRL,
        temperature: m.temperature,
        score: m.score,
      };
    }),
  };
  return JSON.stringify(bundle, null, 2);
}

export function buildTrafficManagerBrief(
  draft: AdCampaignDraft,
  metrics: IntentAudienceMetrics,
): string {
  const variants = resolveEffectiveVariants(draft);
  const targeting = draft.targeting ?? DEFAULT_TARGETING;
  const metaUrl = buildSafeFinalUrlWithUtm({
    baseUrl: draft.landingUrl,
    platform: 'meta_ads',
    campaignName: draft.campaignName,
    projectName: draft.projectName,
    customUtm: draft.customUtm,
  });
  const googleUrl = buildSafeFinalUrlWithUtm({
    baseUrl: draft.landingUrl,
    platform: 'google_ads',
    campaignName: draft.campaignName,
    projectName: draft.projectName,
    customUtm: draft.customUtm,
  });

  const lines = [
    `BRIEFING DE CAMPANHA — ${draft.campaignName}`,
    `Projeto: ${draft.projectName} | Nicho: ${draft.targetNicheName}`,
    `Objetivo: ${AD_OBJECTIVE_LABELS[draft.objective]} | Status inicial: PAUSED`,
    `Verba diária: R$ ${draft.dailyBudgetBRL.toFixed(2)} (Estratégia: ${AD_BID_STRATEGY_LABELS[targeting.bidStrategy]})`,
    `Público CRM: ${metrics.leadCount} leads (${metrics.hotCount} quentes · Score médio ${metrics.avgScore})`,
    `Segmentação: ${targeting.ageMin}–${targeting.ageMax} anos · ${AD_GENDER_LABELS[targeting.gender]} · ${targeting.locations.join(', ')}`,
    `Posicionamentos: ${targeting.placements.join(', ')}`,
    draft.schedule?.startDate || draft.schedule?.endDate
      ? `Agendamento: ${draft.schedule?.startDate || 'imediato'} até ${draft.schedule?.endDate || 'contínuo'}`
      : 'Agendamento: contínuo (revisar antes de ativar)',
    '',
    'CRIATIVOS (A/B):',
    ...variants.flatMap((v, idx) => [
      `  [${idx + 1}] ${v.label}`,
      `      Título 1: ${v.headline}`,
      v.headline2 ? `      Título 2: ${v.headline2}` : '',
      `      Descrição: ${v.description}`,
      `      Texto Meta: ${v.primaryText}`,
    ]).filter(Boolean),
    '',
    `Palavras-chave (${draft.keywordMatchType ?? 'Phrase'}): ${draft.keywords.join(', ') || 'nenhuma'}`,
    `Palavras-chave negativas: ${(draft.negativeKeywords ?? []).join(', ') || 'nenhuma'}`,
    metaUrl ? `URL Meta Ads: ${metaUrl}` : '',
    googleUrl ? `URL Google Ads: ${googleUrl}` : '',
    draft.notes?.trim() ? `\nObservações: ${draft.notes.trim()}` : '',
  ];

  return lines.filter((line) => line !== '').join('\n');
}
