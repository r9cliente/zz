import { isPrivateOrReservedIp } from './webhooks.js';

export type BrandCommunicationTone =
  | 'consultivo'
  | 'amigavel'
  | 'executivo'
  | 'tecnico'
  | 'vendas_diretas';

export type KnowledgeSourceType =
  | 'website'
  | 'instagram'
  | 'facebook'
  | 'linkedin'
  | 'tiktok'
  | 'youtube'
  | 'x'
  | 'blog'
  | 'artigo'
  | 'pagina_relacionada';

export interface TenantSocialLinks {
  instagram?: string;
  facebook?: string;
  linkedin?: string;
  tiktok?: string;
  youtube?: string;
  x?: string;
}

export interface TenantCompanyProfile {
  legalName?: string;
  cnpj?: string;
  segmentDetails?: string;
  cityRegion?: string;
  targetAudience?: string;
  differentials?: string;
  productsServicesSummary?: string;
  businessHours?: string;
  communicationTone: BrandCommunicationTone;
  websiteUrl?: string;
  socialLinks: TenantSocialLinks;
  referenceUrls: string[];
}

export type ScannedSourceStatus = 'varrido' | 'parcial' | 'erro' | 'pendente';

export interface ScannedKnowledgeSource {
  id: string;
  url: string;
  sourceType: KnowledgeSourceType;
  label: string;
  status: ScannedSourceStatus;
  httpStatus?: number;
  title?: string;
  description?: string;
  headings: string[];
  excerpt?: string;
  keywords: string[];
  scannedAt: string;
  error?: string;
}

export interface TenantKnowledgeBase {
  profile: TenantCompanyProfile;
  sources: ScannedKnowledgeSource[];
  operationalBriefing: string;
  leadHandlingGuidelines: string[];
  extractedKeywords: string[];
  scanStatus: 'nao_varrido' | 'varrendo' | 'concluido' | 'parcial';
  lastScannedAt?: string;
  lastScanSummary?: string;
}

export interface TenantKnowledgeInput {
  legalName?: string;
  cnpj?: string;
  segmentDetails?: string;
  cityRegion?: string;
  targetAudience?: string;
  differentials?: string;
  productsServicesSummary?: string;
  businessHours?: string;
  communicationTone?: string;
  websiteUrl?: string;
  socialLinks?: Partial<TenantSocialLinks>;
  referenceUrls?: string[] | string;
}

export const BRAND_TONE_SPECS: Array<{
  id: BrandCommunicationTone;
  label: string;
  description: string;
}> = [
  {
    id: 'consultivo',
    label: 'Consultivo e especialista',
    description: 'Faz perguntas de diagnóstico, educa o lead e conduz para fechamento seguro.',
  },
  {
    id: 'amigavel',
    label: 'Próximo e acolhedor',
    description: 'Linguagem leve, empática e humana para atendimento caloroso no WhatsApp.',
  },
  {
    id: 'executivo',
    label: 'Executivo B2B',
    description: 'Objetivo, estruturado e focado em ROI, prazo e autoridade institucional.',
  },
  {
    id: 'tecnico',
    label: 'Técnico e detalhado',
    description: 'Explica especificações, diferenciais técnicos e normas com clareza.',
  },
  {
    id: 'vendas_diretas',
    label: 'Comercial e ágil',
    description: 'Focado em benefícios imediatos, oferta clara e chamada direta para ação.',
  },
];

export const MAX_REFERENCE_URLS = 10;

const SOCIAL_BASE_URLS: Record<keyof TenantSocialLinks, string> = {
  instagram: 'https://www.instagram.com/',
  facebook: 'https://www.facebook.com/',
  linkedin: 'https://www.linkedin.com/company/',
  tiktok: 'https://www.tiktok.com/@',
  youtube: 'https://www.youtube.com/@',
  x: 'https://x.com/',
};

const PT_STOPWORDS = new Set([
  'para', 'como', 'mais', 'com', 'que', 'uma', 'uns', 'umas', 'dos', 'das', 'nos', 'nas',
  'por', 'pelo', 'pela', 'pelos', 'pelas', 'seu', 'sua', 'seus', 'suas', 'nosso', 'nossa',
  'nossos', 'nossas', 'sobre', 'entre', 'apos', 'antes', 'onde', 'quando', 'quem', 'qual',
  'quais', 'isso', 'este', 'esta', 'estes', 'estas', 'esse', 'essa', 'esses', 'essas',
  'aqui', 'muito', 'muita', 'tambem', 'ainda', 'sempre', 'tudo', 'todos', 'todas', 'cada',
  'voce', 'voces', 'eles', 'elas', 'foi', 'sao', 'sera', 'ser', 'ter', 'tem', 'pode', 'podem',
  'fazer', 'feito', 'melhor', 'melhores', 'novo', 'nova', 'novos', 'novas', 'home', 'page',
  'site', 'http', 'https', 'www', 'com', 'br', 'org', 'net', 'html', 'blog', 'post', 'mais',
  'ver', 'saiba', 'clique', 'contato', 'politica', 'privacidade', 'termos', 'cookies', 'menu',
  'login', 'entrar', 'copyright', 'direitos', 'reservados', 'from', 'with', 'that', 'this',
  'your', 'have', 'will', 'the', 'and', 'for', 'are', 'not',
]);

function isBlockedPublicHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '::' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost') ||
    host.endsWith('.home.arpa') ||
    host.endsWith('.lan')
  ) {
    return true;
  }

  // Reject integer, octal, or hex IP obfuscations (e.g. 2130706433, 0x7f000001)
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) {
    return true;
  }

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) {
    return isPrivateOrReservedIp(host);
  }

  if (!host.includes('.')) {
    return true;
  }

  return false;
}

export function validatePublicCrawlUrl(
  rawInput: string,
): { valid: true; normalizedUrl: string } | { valid: false; error: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, error: 'URL vazia.' };
  }

  // Block dangerous schemes explicitly before prepending https://
  const lower = trimmed.toLowerCase();
  if (
    /^[a-z][a-z0-9+.-]*:/i.test(trimmed) &&
    !lower.startsWith('https://') &&
    !lower.startsWith('http://')
  ) {
    return {
      valid: false,
      error: `Protocolo não permitido em "${trimmed.slice(0, 60)}". Use apenas endereços http:// ou https://.`,
    };
  }

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      valid: false,
      error: `Endereço inválido: "${trimmed.slice(0, 60)}".`,
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      error: 'Apenas URLs públicas HTTP/HTTPS são permitidas para varredura.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      error: 'URLs com credenciais embutidas não são permitidas.',
    };
  }

  if (isBlockedPublicHostname(parsed.hostname)) {
    return {
      valid: false,
      error: `Endereço local ou interno bloqueado por segurança (${parsed.hostname}).`,
    };
  }

  parsed.hash = '';
  return { valid: true, normalizedUrl: parsed.toString() };
}

export function normalizeSocialUrl(
  platform: keyof TenantSocialLinks,
  rawValue: string,
): { valid: true; normalizedUrl?: string } | { valid: false; error: string } {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { valid: true, normalizedUrl: undefined };
  }

  // Handle @username or bare username without dots/slashes
  const looksLikeHandle =
    trimmed.startsWith('@') || (!trimmed.includes('.') && !trimmed.includes('://') && !trimmed.includes(':'));

  if (looksLikeHandle) {
    const cleanHandle = trimmed.replace(/^@+/, '').replace(/[^a-zA-Z0-9._-]/g, '');
    if (cleanHandle.length < 2) {
      return { valid: false, error: `Perfil inválido em ${platform}. Informe o @usuario ou a URL completa.` };
    }
    return {
      valid: true,
      normalizedUrl: `${SOCIAL_BASE_URLS[platform]}${cleanHandle}`,
    };
  }

  const checked = validatePublicCrawlUrl(trimmed);
  if (!checked.valid) {
    return { valid: false, error: `Link de ${platform} inválido: ${checked.error}` };
  }
  return { valid: true, normalizedUrl: checked.normalizedUrl };
}

export function inferReferenceSourceType(url: string): KnowledgeSourceType {
  const lower = url.toLowerCase();
  if (lower.includes('instagram.com')) return 'instagram';
  if (lower.includes('facebook.com') || lower.includes('fb.com')) return 'facebook';
  if (lower.includes('linkedin.com')) return 'linkedin';
  if (lower.includes('tiktok.com')) return 'tiktok';
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'youtube';
  if (lower.includes('x.com') || lower.includes('twitter.com')) return 'x';
  if (/\/(blog|artigos?|noticias?|materias?|news|conteudos?|insights?|guias?)/i.test(lower)) {
    return lower.includes('blog') ? 'blog' : 'artigo';
  }
  return 'pagina_relacionada';
}

export function parseReferenceUrlsList(input?: string[] | string): string[] {
  if (!input) return [];
  const rawList = Array.isArray(input)
    ? input
    : input
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const entry of rawList) {
    const trimmed = String(entry ?? '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(trimmed);
    }
    if (unique.length >= MAX_REFERENCE_URLS) break;
  }
  return unique;
}

export function validateTenantCompanyProfile(
  input?: TenantKnowledgeInput,
): { valid: true; profile: TenantCompanyProfile } | { valid: false; error: string } {
  const toneRaw = typeof input?.communicationTone === 'string' ? input.communicationTone.trim() : 'consultivo';
  const validTones = new Set<BrandCommunicationTone>(BRAND_TONE_SPECS.map((t) => t.id));
  const communicationTone: BrandCommunicationTone = validTones.has(toneRaw as BrandCommunicationTone)
    ? (toneRaw as BrandCommunicationTone)
    : 'consultivo';

  let websiteUrl: string | undefined;
  if (typeof input?.websiteUrl === 'string' && input.websiteUrl.trim()) {
    const check = validatePublicCrawlUrl(input.websiteUrl);
    if (!check.valid) {
      return { valid: false, error: `Site da empresa inválido: ${check.error}` };
    }
    websiteUrl = check.normalizedUrl;
  }

  const socialLinks: TenantSocialLinks = {};
  const platforms: Array<keyof TenantSocialLinks> = [
    'instagram',
    'facebook',
    'linkedin',
    'tiktok',
    'youtube',
    'x',
  ];
  for (const platform of platforms) {
    const rawVal = input?.socialLinks?.[platform];
    if (typeof rawVal === 'string' && rawVal.trim()) {
      const normalized = normalizeSocialUrl(platform, rawVal);
      if (!normalized.valid) {
        return { valid: false, error: normalized.error };
      }
      if (normalized.normalizedUrl) {
        socialLinks[platform] = normalized.normalizedUrl;
      }
    }
  }

  const rawRefs = parseReferenceUrlsList(input?.referenceUrls);
  const referenceUrls: string[] = [];
  const seenRefs = new Set<string>();
  for (const ref of rawRefs) {
    const checked = validatePublicCrawlUrl(ref);
    if (!checked.valid) {
      return { valid: false, error: `Link relacionado inválido: ${checked.error}` };
    }
    if (!seenRefs.has(checked.normalizedUrl)) {
      seenRefs.add(checked.normalizedUrl);
      referenceUrls.push(checked.normalizedUrl);
    }
  }

  const cleanStr = (val: unknown, maxLen: number): string | undefined => {
    if (typeof val !== 'string') return undefined;
    const trimmed = val.trim().slice(0, maxLen);
    return trimmed || undefined;
  };

  return {
    valid: true,
    profile: {
      legalName: cleanStr(input?.legalName, 140),
      cnpj: cleanStr(input?.cnpj, 32),
      segmentDetails: cleanStr(input?.segmentDetails, 240),
      cityRegion: cleanStr(input?.cityRegion, 120),
      targetAudience: cleanStr(input?.targetAudience, 320),
      differentials: cleanStr(input?.differentials, 500),
      productsServicesSummary: cleanStr(input?.productsServicesSummary, 600),
      businessHours: cleanStr(input?.businessHours, 140),
      communicationTone,
      websiteUrl,
      socialLinks,
      referenceUrls,
    },
  };
}

export function collectCrawlTargetsFromProfile(
  profile: TenantCompanyProfile,
): Array<{ url: string; sourceType: KnowledgeSourceType; label: string }> {
  const targets: Array<{ url: string; sourceType: KnowledgeSourceType; label: string }> = [];
  const seen = new Set<string>();

  const pushUnique = (url: string | undefined, sourceType: KnowledgeSourceType, label: string) => {
    if (!url) return;
    const key = url.trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    targets.push({ url: url.trim(), sourceType, label });
  };

  pushUnique(profile.websiteUrl, 'website', 'Site oficial');
  pushUnique(profile.socialLinks.instagram, 'instagram', 'Instagram');
  pushUnique(profile.socialLinks.linkedin, 'linkedin', 'LinkedIn');
  pushUnique(profile.socialLinks.facebook, 'facebook', 'Facebook');
  pushUnique(profile.socialLinks.youtube, 'youtube', 'YouTube');
  pushUnique(profile.socialLinks.tiktok, 'tiktok', 'TikTok');
  pushUnique(profile.socialLinks.x, 'x', 'X / Twitter');

  for (const refUrl of profile.referenceUrls) {
    const inferred = inferReferenceSourceType(refUrl);
    const label =
      inferred === 'blog'
        ? 'Blog'
        : inferred === 'artigo'
          ? 'Matéria / Artigo'
          : 'Página relacionada';
    pushUnique(refUrl, inferred, label);
  }

  return targets.slice(0, 14);
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : ' ';
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : ' ';
    });
}

function cleanWhitespace(text: string): string {
  return decodeHtmlEntities(text).replace(/\s+/g, ' ').trim();
}

export function extractKeywordsFromText(text: string, limit = 10): string[] {
  const normalized = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ');

  const counts = new Map<string, number>();
  for (const token of normalized.split(/\s+/)) {
    const word = token.replace(/^-+|-+$/g, '');
    if (word.length < 4 || /^\d+$/.test(word) || PT_STOPWORDS.has(word)) continue;
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([word]) => word);
}

export function extractStructuredSignalsFromHtml(html: string): {
  title?: string;
  description?: string;
  headings: string[];
  excerpt: string;
  keywords: string[];
} {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const ogTitleMatch =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["'][^>]*>/i) ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["'][^>]*>/i);

  const metaDescMatch =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["'][^>]*>/i) ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["'][^>]*>/i);
  const ogDescMatch =
    html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["'][^>]*>/i) ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["'][^>]*>/i);

  const titleRaw = titleMatch?.[1] || ogTitleMatch?.[1] || '';
  const title = cleanWhitespace(titleRaw).slice(0, 140) || undefined;
  const descriptionRaw = metaDescMatch?.[1] || ogDescMatch?.[1] || '';
  const description = cleanWhitespace(descriptionRaw).slice(0, 280) || undefined;

  // Strip scripts, styles, SVGs, noscript and HTML comments before extracting headings & body text
  const stripped = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|iframe)[^>]*>[\s\S]*?<\/\1>/gi, ' ');

  const headings: string[] = [];
  const headingRegex = /<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi;
  let hMatch: RegExpExecArray | null;
  while ((hMatch = headingRegex.exec(stripped)) !== null && headings.length < 6) {
    const cleanH = cleanWhitespace(hMatch[1].replace(/<[^>]+>/g, ' '));
    if (cleanH.length >= 3 && cleanH.length <= 120 && !headings.includes(cleanH)) {
      headings.push(cleanH);
    }
  }

  const plainBody = cleanWhitespace(stripped.replace(/<[^>]+>/g, ' '));
  const excerpt = plainBody.slice(0, 520);
  const keywordCorpus = [title ?? '', description ?? '', headings.join(' '), plainBody.slice(0, 2400)].join(' ');
  const keywords = extractKeywordsFromText(keywordCorpus, 10);

  return {
    title,
    description,
    headings,
    excerpt,
    keywords,
  };
}

export function createEmptyKnowledgeBase(profile?: Partial<TenantCompanyProfile>): TenantKnowledgeBase {
  const normalized = validateTenantCompanyProfile({
    ...profile,
    socialLinks: profile?.socialLinks,
    referenceUrls: profile?.referenceUrls,
  });
  const safeProfile: TenantCompanyProfile = normalized.valid
    ? normalized.profile
    : {
        communicationTone: 'consultivo',
        socialLinks: {},
        referenceUrls: [],
      };

  return {
    profile: safeProfile,
    sources: [],
    operationalBriefing: '',
    leadHandlingGuidelines: [],
    extractedKeywords: [],
    scanStatus: 'nao_varrido',
  };
}

export function synthesizeTenantOperationalDossier(params: {
  companyName: string;
  nicheName: string;
  profile: TenantCompanyProfile;
  sources: ScannedKnowledgeSource[];
}): {
  operationalBriefing: string;
  leadHandlingGuidelines: string[];
  extractedKeywords: string[];
} {
  const { companyName, nicheName, profile, sources } = params;
  const toneSpec =
    BRAND_TONE_SPECS.find((t) => t.id === profile.communicationTone) ?? BRAND_TONE_SPECS[0];

  const scannedOk = sources.filter((s) => s.status === 'varrido' || s.status === 'parcial');

  const briefingLines: string[] = [];
  briefingLines.push(
    `Empresa: ${companyName}${profile.legalName && profile.legalName !== companyName ? ` (${profile.legalName})` : ''}${profile.cityRegion ? ` · Região: ${profile.cityRegion}` : ''}.`,
  );
  briefingLines.push(
    `Atuação: ${profile.segmentDetails || nicheName}.${profile.businessHours ? ` Horário: ${profile.businessHours}.` : ''}`,
  );
  if (profile.productsServicesSummary) {
    briefingLines.push(`Oferta principal: ${profile.productsServicesSummary}`);
  }
  if (profile.targetAudience) {
    briefingLines.push(`Público-alvo: ${profile.targetAudience}`);
  }
  if (profile.differentials) {
    briefingLines.push(`Diferenciais competitivos: ${profile.differentials}`);
  }
  if (profile.websiteUrl) {
    briefingLines.push(`Site oficial: ${profile.websiteUrl}`);
  }

  const activeSocials = Object.entries(profile.socialLinks)
    .filter(([, url]) => Boolean(url))
    .map(([net, url]) => `${net}: ${url}`);
  if (activeSocials.length > 0) {
    briefingLines.push(`Presença social mapeada: ${activeSocials.join(' | ')}`);
  }

  for (const src of scannedOk.slice(0, 6)) {
    const summaryPiece = [
      src.title ? `"${src.title}"` : '',
      src.description || (src.excerpt ? src.excerpt.slice(0, 180) : ''),
    ]
      .filter(Boolean)
      .join(' — ');
    if (summaryPiece) {
      briefingLines.push(`Fonte [${src.label}]: ${summaryPiece}`);
    }
  }

  const guidelines: string[] = [
    `Adotar tom de voz "${toneSpec.label}": ${toneSpec.description}`,
    `Representar fielmente a empresa ${companyName} com base no portfólio, diferenciais e fontes oficiais varridas.`,
  ];

  if (profile.differentials) {
    guidelines.push(`Reforçar diferenciais reais ao contornar objeções: ${profile.differentials.slice(0, 160)}.`);
  }
  if (profile.cityRegion) {
    guidelines.push(`Contextualizar atendimento e disponibilidade para a praça/região: ${profile.cityRegion}.`);
  }
  if (profile.businessHours) {
    guidelines.push(`Informar corretamente o horário de atendimento (${profile.businessHours}) quando solicitado.`);
  }
  if (scannedOk.length > 0) {
    guidelines.push(
      `Utilizar argumentos, termos e referências coletadas de ${scannedOk.length} fonte(s) pública(s) da empresa e páginas relacionadas sem inventar preços ou condições não confirmadas.`,
    );
  }

  const combinedText = [
    profile.segmentDetails ?? '',
    profile.productsServicesSummary ?? '',
    profile.differentials ?? '',
    profile.targetAudience ?? '',
    ...sources.flatMap((s) => [s.title ?? '', s.description ?? '', ...s.headings, ...s.keywords]),
  ].join(' ');

  const extractedKeywords = extractKeywordsFromText(combinedText, 14);

  return {
    operationalBriefing: briefingLines.join('\n'),
    leadHandlingGuidelines: guidelines,
    extractedKeywords,
  };
}

export function buildTenantIntelligencePromptBlock(
  companyName: string,
  knowledge?: TenantKnowledgeBase,
): string {
  if (!knowledge) return '';

  const hasProfileInfo = Boolean(
    knowledge.operationalBriefing.trim() ||
      knowledge.profile.websiteUrl ||
      knowledge.profile.differentials ||
      knowledge.profile.productsServicesSummary ||
      knowledge.sources.length > 0,
  );
  if (!hasProfileInfo) return '';

  const lines: string[] = [
    `INTELIGÊNCIA OPERACIONAL DA EMPRESA (${companyName}):`,
  ];

  if (knowledge.operationalBriefing.trim()) {
    lines.push(knowledge.operationalBriefing.trim().slice(0, 1800));
  }

  if (knowledge.leadHandlingGuidelines.length > 0) {
    lines.push('Diretrizes de atendimento aos leads:');
    for (const rule of knowledge.leadHandlingGuidelines.slice(0, 5)) {
      lines.push(`- ${rule}`);
    }
  }

  if (knowledge.extractedKeywords.length > 0) {
    lines.push(`Vocabulário e temas da marca: ${knowledge.extractedKeywords.slice(0, 10).join(', ')}.`);
  }

  return lines.join('\n');
}

// --- Source Filtering, Summary KPIs & Removal Resynthesis Helpers ---

export type KnowledgeSourceStatusFilter = 'todas' | ScannedSourceStatus;

function normalizeKbSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function filterKnowledgeSources(
  sources: ScannedKnowledgeSource[],
  options: { query?: string; status?: KnowledgeSourceStatusFilter } = {},
): ScannedKnowledgeSource[] {
  const status = options.status ?? 'todas';
  const query = normalizeKbSearch(options.query ?? '');

  return sources.filter((src) => {
    if (status !== 'todas' && src.status !== status) return false;
    if (!query) return true;
    const haystack = normalizeKbSearch(
      [
        src.label,
        src.url,
        src.title ?? '',
        src.description ?? '',
        src.sourceType,
        src.error ?? '',
        ...src.headings,
        ...src.keywords,
      ].join(' '),
    );
    return haystack.includes(query);
  });
}

export interface KnowledgeSummaryMetrics {
  profileCompletenessPercent: number;
  totalSources: number;
  scannedOkCount: number;
  partialCount: number;
  errorCount: number;
  socialChannelsCount: number;
  referenceUrlsCount: number;
  keywordsCount: number;
  guidelinesCount: number;
  hasOperationalBriefing: boolean;
}

export function computeKnowledgeSummaryMetrics(
  kb: TenantKnowledgeBase | undefined,
  profileOverride?: Partial<TenantCompanyProfile>,
): KnowledgeSummaryMetrics {
  const profile = profileOverride ?? kb?.profile;
  const sources = kb?.sources ?? [];

  const socialChannelsCount = profile?.socialLinks
    ? Object.values(profile.socialLinks).filter((v) => typeof v === 'string' && v.trim().length > 0).length
    : 0;
  const referenceUrlsCount = profile?.referenceUrls?.filter((u) => u.trim().length > 0).length ?? 0;

  let completeness = 0;
  if (profile?.cityRegion?.trim()) completeness += 12;
  if (profile?.businessHours?.trim()) completeness += 10;
  if (profile?.productsServicesSummary?.trim()) completeness += 20;
  if (profile?.differentials?.trim()) completeness += 18;
  if (profile?.websiteUrl?.trim()) completeness += 20;
  if (socialChannelsCount > 0) completeness += 10;
  if (referenceUrlsCount > 0) completeness += 10;

  const scannedOkCount = sources.filter((s) => s.status === 'varrido').length;
  const partialCount = sources.filter((s) => s.status === 'parcial').length;
  const errorCount = sources.filter((s) => s.status === 'erro').length;

  return {
    profileCompletenessPercent: Math.min(100, completeness),
    totalSources: sources.length,
    scannedOkCount,
    partialCount,
    errorCount,
    socialChannelsCount,
    referenceUrlsCount,
    keywordsCount: kb?.extractedKeywords?.length ?? 0,
    guidelinesCount: kb?.leadHandlingGuidelines?.length ?? 0,
    hasOperationalBriefing: Boolean(kb?.operationalBriefing?.trim()),
  };
}

export function removeKnowledgeSourceAndResynthesize(params: {
  companyName: string;
  nicheName: string;
  knowledgeBase: TenantKnowledgeBase;
  sourceId?: string;
  clearAll?: boolean;
}): {
  removedCount: number;
  knowledgeBase: TenantKnowledgeBase;
} {
  const { companyName, nicheName, knowledgeBase, sourceId, clearAll } = params;
  const nextSources = clearAll
    ? []
    : knowledgeBase.sources.filter((src) => src.id !== sourceId);
  const removedCount = knowledgeBase.sources.length - nextSources.length;

  const dossier = synthesizeTenantOperationalDossier({
    companyName,
    nicheName,
    profile: knowledgeBase.profile,
    sources: nextSources,
  });

  const nextScanStatus: TenantKnowledgeBase['scanStatus'] =
    nextSources.length === 0
      ? 'nao_varrido'
      : nextSources.some((s) => s.status === 'erro' || s.status === 'parcial')
        ? 'parcial'
        : 'concluido';

  return {
    removedCount,
    knowledgeBase: {
      ...knowledgeBase,
      sources: nextSources,
      operationalBriefing: dossier.operationalBriefing,
      leadHandlingGuidelines: dossier.leadHandlingGuidelines,
      extractedKeywords: dossier.extractedKeywords,
      scanStatus: nextScanStatus,
      lastScanSummary:
        clearAll && removedCount > 0
          ? `${removedCount} fonte(s) varrida(s) removida(s) manualmente.`
          : removedCount > 0
            ? `Fonte removida manualmente. Restam ${nextSources.length} fonte(s) ativa(s).`
            : knowledgeBase.lastScanSummary,
    },
  };
}
