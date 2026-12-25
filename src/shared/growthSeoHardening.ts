import type {
  CookieConsentStatus,
  SiteVisitorRecord,
  VisitorAuthStatus,
} from './siteAnalytics';
import { escapeIntegrationCsvCell } from './integrationsHardening';

export const MAX_BULK_VISITOR_IDS = 100;
const VISITOR_ID_PATTERN = /^[a-zA-Z0-9._:-]{3,80}$/;

export type VisitorSortKey = 'recentes' | 'tempo' | 'cliques' | 'visitas';
export type VisitorConsentFilter = 'todos' | CookieConsentStatus;
export type VisitorAuthFilter = 'todos' | VisitorAuthStatus;

export interface SiteVisitorFilterOptions {
  search?: string;
  pagePath?: string;
  consentStatus?: VisitorConsentFilter;
  authStatus?: VisitorAuthFilter;
  sortBy?: VisitorSortKey;
}

export interface SiteConversionQuickMetrics {
  totalVisitors: number;
  consentAcceptRatePct: number;
  authenticatedRatePct: number;
  avgDurationSec: number;
  totalClicks: number;
  returningRatePct: number;
}

export interface RouteSeoMeta {
  title: string;
  description: string;
  canonicalUrl: string;
  ogType: 'website';
  robots: string;
}

const DEFAULT_SEO_ENTRY = {
  title: 'ZapSaaSPro — WhatsApp IA, Agentes e CRM Multinicho',
  description:
    'Plataforma SaaS de WhatsApp com IA multinicho: agentes especializados, catálogo com busca por foto, faturas PIX e CRM completo para escalar vendas.',
  robots: 'index, follow',
} as const;

const ROUTE_SEO_MAP: Record<
  string,
  { title: string; description: string; robots?: string }
> = {
  '/': DEFAULT_SEO_ENTRY,
  '/cadastro': {
    title: 'Criar Conta Grátis — ZapSaaSPro WhatsApp IA',
    description:
      'Crie sua conta grátis no ZapSaaSPro, monte seu agente de atendimento no WhatsApp com IA e teste conversas reais antes de escolher seu plano ideal.',
    robots: 'index, follow',
  },
  '/login': {
    title: 'Entrar no Painel — ZapSaaSPro WhatsApp IA',
    description:
      'Acesse sua conta ZapSaaSPro para gerenciar agentes de WhatsApp com IA, conversas do CRM, catálogo inteligente, campanhas e métricas em tempo real.',
    robots: 'noindex, follow',
  },
  '/criar-agente': {
    title: 'Criador de Agentes de Vendas IA — ZapSaaSPro',
    description:
      'Configure seu agente de vendas no WhatsApp em minutos com catálogo inteligente, coleta natural de dados no CRM e simulação imediata de respostas.',
    robots: 'index, follow',
  },
  '/advogados': {
    title: 'WhatsApp IA para Advogados — Triagem e CRM',
    description:
      'Automatize a triagem jurídica no WhatsApp com IA: qualifique clientes, colete dados do caso, agende consultas e organize atendimentos no CRM.',
    robots: 'index, follow',
  },
  '/dentistas': {
    title: 'WhatsApp IA para Dentistas — Agenda e Triagem',
    description:
      'Atendimento inteligente no WhatsApp para clínicas odontológicas: responda dúvidas, faça pré-avaliação, envie orçamentos e confirme horários.',
    robots: 'index, follow',
  },
  '/medicos': {
    title: 'WhatsApp IA para Médicos e Clínicas — CRM',
    description:
      'Agentes de WhatsApp com IA para clínicas e consultórios médicos: organize agendamentos, oriente convênios e acompanhe pacientes com agilidade.',
    robots: 'index, follow',
  },
  '/contadores': {
    title: 'WhatsApp IA para Contadores — Triagem Fiscal',
    description:
      'Escale o atendimento contábil no WhatsApp com IA: qualifique empresas, colete documentos pendentes e acelere propostas mensais no CRM integrado.',
    robots: 'index, follow',
  },
  '/imobiliarias': {
    title: 'WhatsApp IA para Imobiliárias — Leads e CRM',
    description:
      'Qualifique leads imobiliários no WhatsApp 24h por dia: envie imóveis compatíveis, colete faixa de investimento e agende visitas automaticamente.',
    robots: 'index, follow',
  },
  '/estetica': {
    title: 'WhatsApp IA para Clínicas de Estética — CRM',
    description:
      'Converta mais agendamentos na estética pelo WhatsApp com IA: tire dúvidas de procedimentos, envie valores e acompanhe retornos no funil CRM.',
    robots: 'index, follow',
  },
  '/consorcio': {
    title: 'WhatsApp IA para Consórcio — Simulação e CRM',
    description:
      'Automatize vendas de consórcio no WhatsApp com IA: simule cartas, compare lances, qualifique leads de imóvel ou auto e agende reuniões no CRM.',
    robots: 'index, follow',
  },
  '/nail-design': {
    title: 'WhatsApp IA para Nail Design — Agenda e CRM',
    description:
      'Automatize a agenda de nail design no WhatsApp com IA: envie tabela de alongamento, confirme horários, evite faltas e lembre a manutenção.',
    robots: 'index, follow',
  },
  '/barbeiro': {
    title: 'WhatsApp IA para Barbearia — Agenda e Clube',
    description:
      'Escale sua barbearia no WhatsApp com IA: agende corte e barba, venda combos e clubes de assinatura, confirme horários e reduza faltas no CRM.',
    robots: 'index, follow',
  },
  '/lash': {
    title: 'WhatsApp IA para Lash Design — Agenda e CRM',
    description:
      'Automatize seu studio de lash design no WhatsApp com IA: faça pré-anamnese de alergia, explique técnicas, agende horários e lembre o retoque.',
    robots: 'index, follow',
  },
  '/ecommerce': {
    title: 'WhatsApp IA para E-commerce — Busca por Foto',
    description:
      'Venda mais no e-commerce via WhatsApp com IA: busca visual por foto do produto, estoque sincronizado, recomendação inteligente e cobrança PIX.',
    robots: 'index, follow',
  },
  '/para-delivery': {
    title: 'Delivery & Roteirização Automática — ZapSaaSPro',
    description:
      'Roteirize pedidos prontos automaticamente em até 4 paradas, despache para a fila de motoboys com GPS ao vivo e ajuste as regras conversando em português.',
    robots: 'index, follow',
  },
  '/afiliados': {
    title: 'Programa de Afiliados — Lucre como Dev sem Programar | ZapSaaSPro',
    description:
      'Indique o ZapSaaSPro para pequenos comércios, pintores, advogados e clínicas da sua cidade e receba de 20% a 35% de comissão recorrente mensal via PIX.',
    robots: 'index, follow',
  },
};

export function normalizeSeoPathname(rawPath: string): string {
  const cleaned = String(rawPath || '/').split('?')[0].split('#')[0].trim();
  if (!cleaned || cleaned === '/') return '/';
  const withSlash = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
  const trimmed = withSlash.length > 1 ? withSlash.replace(/\/+$/, '') : '/';
  if (trimmed.startsWith('/vender') || trimmed.startsWith('/vendas-agente')) {
    return '/criar-agente';
  }
  if (trimmed.startsWith('/vendas-delivery') || trimmed.startsWith('/delivery-vendas')) {
    return '/para-delivery';
  }
  if (trimmed.startsWith('/parceiros') || trimmed.startsWith('/lucrar-como-dev')) {
    return '/afiliados';
  }
  const segments = trimmed.split('/').filter(Boolean);
  return segments.length > 0 ? `/${segments[0].toLowerCase()}` : '/';
}

export function resolveRouteSeoMeta(pathname: string, origin?: string): RouteSeoMeta {
  const normalized = normalizeSeoPathname(pathname);
  const entry = ROUTE_SEO_MAP[normalized];
  const isPrivateWorkspace =
    !entry &&
    /^\/(admin|app|dashboard|delivery|rotas|followup|campanhas|modelos|adestrar-mascote|mascote|agente|integracoes|catalogo|chaves|webhooks|dev|docs|marketplace)$/.test(
      normalized,
    );

  const safeOrigin = (origin || '').trim().replace(/\/+$/, '');
  const canonicalUrl = safeOrigin ? `${safeOrigin}${normalized === '/' ? '/' : normalized}` : normalized;

  if (entry) {
    return {
      title: entry.title,
      description: entry.description,
      canonicalUrl,
      ogType: 'website',
      robots: entry.robots ?? 'index, follow',
    };
  }

  return {
    title: isPrivateWorkspace
      ? 'Painel Operacional — ZapSaaSPro WhatsApp IA'
      : DEFAULT_SEO_ENTRY.title,
    description: DEFAULT_SEO_ENTRY.description,
    canonicalUrl,
    ogType: 'website',
    robots: isPrivateWorkspace ? 'noindex, nofollow' : DEFAULT_SEO_ENTRY.robots,
  };
}

function upsertMetaTag(
  selector: string,
  attrs: Record<string, string>,
  content: string,
): void {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    for (const [key, value] of Object.entries(attrs)) {
      el.setAttribute(key, value);
    }
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function applyRouteSeoMeta(pathname: string): RouteSeoMeta | null {
  if (typeof document === 'undefined' || typeof window === 'undefined') return null;
  const meta = resolveRouteSeoMeta(pathname, window.location.origin);
  document.title = meta.title;
  upsertMetaTag('meta[name="description"]', { name: 'description' }, meta.description);
  upsertMetaTag('meta[name="robots"]', { name: 'robots' }, meta.robots);
  upsertMetaTag('meta[property="og:title"]', { property: 'og:title' }, meta.title);
  upsertMetaTag('meta[property="og:description"]', { property: 'og:description' }, meta.description);
  upsertMetaTag('meta[property="og:type"]', { property: 'og:type' }, meta.ogType);
  upsertMetaTag('meta[property="og:url"]', { property: 'og:url' }, meta.canonicalUrl);
  upsertMetaTag('meta[name="twitter:title"]', { name: 'twitter:title' }, meta.title);
  upsertMetaTag(
    'meta[name="twitter:description"]',
    { name: 'twitter:description' },
    meta.description,
  );

  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', meta.canonicalUrl);
  return meta;
}

export function validateBulkVisitorDeleteInput(
  raw: unknown,
): { valid: true; visitorIds: string[] } | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Corpo da requisição inválido.' };
  }
  const input = raw as { visitorIds?: unknown };
  if (!Array.isArray(input.visitorIds)) {
    return { valid: false, error: 'Informe a lista de visitantes a remover.' };
  }
  const deduped: string[] = [];
  const seen = new Set<string>();
  for (const item of input.visitorIds) {
    if (typeof item !== 'string') {
      return { valid: false, error: 'Identificador de visitante inválido.' };
    }
    const id = item.trim();
    if (!VISITOR_ID_PATTERN.test(id)) {
      return { valid: false, error: `ID de visitante inválido: ${id.slice(0, 24) || 'vazio'}.` };
    }
    if (!seen.has(id)) {
      seen.add(id);
      deduped.push(id);
    }
  }
  if (deduped.length === 0) {
    return { valid: false, error: 'Selecione ao menos um visitante para remover.' };
  }
  if (deduped.length > MAX_BULK_VISITOR_IDS) {
    return {
      valid: false,
      error: `Limite máximo de ${MAX_BULK_VISITOR_IDS} visitantes por remoção em lote.`,
    };
  }
  return { valid: true, visitorIds: deduped };
}

export function filterSiteVisitors(
  visitors: SiteVisitorRecord[],
  options: SiteVisitorFilterOptions = {},
): SiteVisitorRecord[] {
  const q = (options.search ?? '').trim().toLowerCase();
  const pagePath = options.pagePath && options.pagePath !== 'todas' ? options.pagePath : null;
  const consentStatus =
    options.consentStatus && options.consentStatus !== 'todos' ? options.consentStatus : null;
  const authStatus =
    options.authStatus && options.authStatus !== 'todos' ? options.authStatus : null;
  const sortBy: VisitorSortKey = options.sortBy ?? 'recentes';

  const filtered = visitors.filter((v) => {
    if (pagePath && !v.pagesVisited.includes(pagePath)) return false;
    if (consentStatus && v.cookies.consentStatus !== consentStatus) return false;
    if (authStatus && v.user.authStatus !== authStatus) return false;
    if (!q) return true;
    return (
      v.visitorId.toLowerCase().includes(q) ||
      v.location.city.toLowerCase().includes(q) ||
      v.location.region.toLowerCase().includes(q) ||
      v.location.country.toLowerCase().includes(q) ||
      v.system.os.toLowerCase().includes(q) ||
      v.system.browser.toLowerCase().includes(q) ||
      v.hardware.gpuRenderer.toLowerCase().includes(q) ||
      v.referrer.toLowerCase().includes(q) ||
      (v.utmSource ?? '').toLowerCase().includes(q) ||
      (v.user.email ?? '').toLowerCase().includes(q) ||
      (v.user.displayName ?? '').toLowerCase().includes(q) ||
      (v.lastButtonClicked ?? '').toLowerCase().includes(q)
    );
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (sortBy === 'tempo') return b.totalDurationSec - a.totalDurationSec;
    if (sortBy === 'cliques') return b.totalClicks - a.totalClicks;
    if (sortBy === 'visitas') return b.visitCount - a.visitCount;
    return (Date.parse(b.lastSeenAt) || 0) - (Date.parse(a.lastSeenAt) || 0);
  });
  return sorted;
}

export function computeSiteConversionQuickMetrics(
  visitors: SiteVisitorRecord[],
): SiteConversionQuickMetrics {
  const totalVisitors = visitors.length;
  if (totalVisitors === 0) {
    return {
      totalVisitors: 0,
      consentAcceptRatePct: 0,
      authenticatedRatePct: 0,
      avgDurationSec: 0,
      totalClicks: 0,
      returningRatePct: 0,
    };
  }
  let accepted = 0;
  let authenticated = 0;
  let returning = 0;
  let durationSum = 0;
  let totalClicks = 0;

  for (const v of visitors) {
    if (v.cookies.consentStatus === 'aceito') accepted += 1;
    if (v.user.authStatus !== 'anonimo') authenticated += 1;
    if (v.visitCount > 1) returning += 1;
    durationSum += Math.max(0, v.totalDurationSec || 0);
    totalClicks += Math.max(0, v.totalClicks || 0);
  }

  return {
    totalVisitors,
    consentAcceptRatePct: Math.round((accepted / totalVisitors) * 100),
    authenticatedRatePct: Math.round((authenticated / totalVisitors) * 100),
    avgDurationSec: Math.round(durationSum / totalVisitors),
    totalClicks,
    returningRatePct: Math.round((returning / totalVisitors) * 100),
  };
}

export function exportSiteVisitorsToCsv(visitors: SiteVisitorRecord[]): string {
  const headers = [
    'ID Visitante',
    'Nome',
    'E-mail',
    'Status Auth',
    'Consentimento LGPD',
    'Cookies Ativos',
    'Visitas',
    'Tempo Total (s)',
    'Cliques',
    'Último Botão',
    'Páginas Visitadas',
    'Cidade',
    'Região',
    'País',
    'IP Mascarado',
    'SO',
    'Navegador',
    'Dispositivo',
    'Origem / Referrer',
    'UTM Source',
    'UTM Medium',
    'UTM Campaign',
    'Primeira Visita',
    'Última Visita',
  ];

  const rows = visitors.map((v) =>
    [
      v.visitorId,
      v.user.displayName ?? '',
      v.user.email ?? '',
      v.user.authStatus,
      v.cookies.consentStatus,
      v.cookies.cookiesEnabled ? 'Sim' : 'Não',
      String(v.visitCount),
      String(v.totalDurationSec),
      String(v.totalClicks),
      v.lastButtonClicked ?? '',
      v.pagesVisited.join(' | '),
      v.location.city,
      v.location.region,
      v.location.country,
      v.location.ipMasked,
      v.system.os,
      v.system.browser,
      v.system.deviceType,
      v.referrer,
      v.utmSource,
      v.utmMedium,
      v.utmCampaign,
      v.firstSeenAt,
      v.lastSeenAt,
    ].map((cell) => escapeIntegrationCsvCell(cell)),
  );

  const lines = [headers.map((h) => escapeIntegrationCsvCell(h)).join(','), ...rows.map((r) => r.join(','))];
  return `\uFEFF${lines.join('\r\n')}`;
}
