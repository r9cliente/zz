export type DeviceCategory = 'desktop' | 'mobile' | 'tablet';
export type VisitorAuthStatus = 'anonimo' | 'logado' | 'super_admin';
export type CookieConsentStatus = 'aceito' | 'essenciais' | 'pendente';

export interface VisitorLocationInfo {
  country: string;
  region: string;
  city: string;
  timezone: string;
  language: string;
  ipMasked: string;
  lat?: number;
  lng?: number;
  countryCode?: string;
  geoSource?: string;
}

export interface VisitorSignupDraftSnapshot {
  mode: 'cadastro' | 'login';
  name: string;
  email: string;
  companyName: string;
  phone: string;
  nicheId: string;
  progressPercent: number;
  completed?: boolean;
  crmLeadId?: string;
  updatedAt: string;
}

export interface SiteVisitorLiveEvent {
  eventId: string;
  type: 'visitor_arrived' | 'visitor_online' | 'signup_progress';
  at: string;
  visitor: SiteVisitorRecord;
  summary: string;
}

export interface VisitorSystemInfo {
  os: string;
  browser: string;
  deviceType: DeviceCategory;
  platform: string;
  userAgent: string;
}

export interface VisitorHardwareInfo {
  cpuCores: number | null;
  deviceMemoryGB: number | null;
  screenWidth: number;
  screenHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  pixelRatio: number;
  touchPoints: number;
  gpuRenderer: string;
  connectionType: string;
}

export interface VisitorCookieInfo {
  cookiesEnabled: boolean;
  consentStatus: CookieConsentStatus;
  cookieCount: number;
  cookieNames: string[];
  firstPartyVisitorCookie: string;
  localStorageKeysCount: number;
}

export interface VisitorUserInfo {
  authStatus: VisitorAuthStatus;
  email?: string;
  displayName?: string;
  tenantName?: string;
}

export interface SiteVisitorRecord {
  visitorId: string;
  firstSeenAt: string;
  lastSeenAt: string;
  visitCount: number;
  totalDurationSec: number;
  pagesVisited: string[];
  lastPagePath: string;
  referrer: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  location: VisitorLocationInfo;
  user: VisitorUserInfo;
  system: VisitorSystemInfo;
  hardware: VisitorHardwareInfo;
  cookies: VisitorCookieInfo;
  totalClicks: number;
  lastButtonClicked?: string;
  signupDraft?: VisitorSignupDraftSnapshot;
}

export interface SectionViewMetric {
  sectionId: string;
  label: string;
  views: number;
  dwellSec: number;
}

export interface ButtonClickEvent {
  buttonId: string;
  label: string;
  sectionId: string;
  pagePath: string;
  clickedAt: string;
}

export interface SiteVisitSession {
  sessionId: string;
  visitorId: string;
  pagePath: string;
  startedAt: string;
  lastActiveAt: string;
  durationSec: number;
  maxScrollDepthPercent: number;
  sections: SectionViewMetric[];
  clicks: ButtonClickEvent[];
}

export interface AnalyticsCollectPayload {
  visitorId: string;
  sessionId: string;
  isNewVisit?: boolean;
  pagePath: string;
  referrer?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  durationSec?: number;
  maxScrollDepthPercent?: number;
  timezone?: string;
  language?: string;
  platform?: string;
  cpuCores?: number | null;
  deviceMemoryGB?: number | null;
  screenWidth?: number;
  screenHeight?: number;
  viewportWidth?: number;
  viewportHeight?: number;
  pixelRatio?: number;
  touchPoints?: number;
  gpuRenderer?: string;
  connectionType?: string;
  cookiesEnabled?: boolean;
  consentStatus?: CookieConsentStatus;
  cookieNames?: string[];
  localStorageKeysCount?: number;
  sections?: Array<{ sectionId: string; label: string; dwellSec: number; views?: number }>;
  clicks?: Array<{ buttonId: string; label: string; sectionId?: string; clickedAt?: string }>;
}

export interface RankedSectionSummary {
  sectionId: string;
  label: string;
  pagePath: string;
  views: number;
  totalDwellSec: number;
  avgDwellSec: number;
}

export interface RankedButtonSummary {
  buttonId: string;
  label: string;
  sectionId: string;
  pagePath: string;
  clicks: number;
  sharePercent: number;
}

export interface PagePerformanceSummary {
  pagePath: string;
  pageLabel: string;
  visits: number;
  uniqueVisitors: number;
  avgDurationSec: number;
  avgScrollDepthPercent: number;
  totalClicks: number;
}

export interface BreakdownCountItem {
  label: string;
  count: number;
  sharePercent: number;
}

export interface SiteAnalyticsSummary {
  generatedAt: string;
  uniqueVisitors: number;
  totalVisits: number;
  returningVisitors: number;
  activeNowCount: number;
  avgVisitDurationSec: number;
  avgScrollDepthPercent: number;
  totalClicks: number;
  topSections: RankedSectionSummary[];
  topButtons: RankedButtonSummary[];
  pages: PagePerformanceSummary[];
  locations: BreakdownCountItem[];
  operatingSystems: BreakdownCountItem[];
  browsers: BreakdownCountItem[];
  devices: BreakdownCountItem[];
  resolutions: BreakdownCountItem[];
  gpus: BreakdownCountItem[];
  hardwareAverages: {
    avgCpuCores: number;
    avgMemoryGB: number;
    touchDevicePercent: number;
  };
  cookieInsights: {
    cookiesEnabledPercent: number;
    consentAcceptedCount: number;
    consentEssentialCount: number;
    consentPendingCount: number;
    topCookieNames: BreakdownCountItem[];
  };
  visitors: SiteVisitorRecord[];
}

const SENSITIVE_COOKIE_PATTERN =
  /(token|auth|session|jwt|secret|pass|csrf|xsrf|key|firebase|sid|bearer|cred)/i;

const TIMEZONE_CITY_MAP: Record<string, { country: string; region: string; city: string }> = {
  'America/Sao_Paulo': { country: 'Brasil', region: 'SP', city: 'São Paulo' },
  'America/Fortaleza': { country: 'Brasil', region: 'CE', city: 'Fortaleza' },
  'America/Recife': { country: 'Brasil', region: 'PE', city: 'Recife' },
  'America/Bahia': { country: 'Brasil', region: 'BA', city: 'Salvador' },
  'America/Belem': { country: 'Brasil', region: 'PA', city: 'Belém' },
  'America/Manaus': { country: 'Brasil', region: 'AM', city: 'Manaus' },
  'America/Cuiaba': { country: 'Brasil', region: 'MT', city: 'Cuiabá' },
  'America/Campo_Grande': { country: 'Brasil', region: 'MS', city: 'Campo Grande' },
  'America/Maceio': { country: 'Brasil', region: 'AL', city: 'Maceió' },
  'America/Araguaina': { country: 'Brasil', region: 'TO', city: 'Palmas' },
  'America/Rio_Branco': { country: 'Brasil', region: 'AC', city: 'Rio Branco' },
  'America/Porto_Velho': { country: 'Brasil', region: 'RO', city: 'Porto Velho' },
  'America/Boa_Vista': { country: 'Brasil', region: 'RR', city: 'Boa Vista' },
  'Europe/Lisbon': { country: 'Portugal', region: 'Lisboa', city: 'Lisboa' },
  'America/New_York': { country: 'Estados Unidos', region: 'NY', city: 'Nova York' },
  'America/Los_Angeles': { country: 'Estados Unidos', region: 'CA', city: 'Los Angeles' },
};

const PAGE_LABELS: Record<string, string> = {
  '/': 'Home Geral (Todos os Nichos)',
  '/advogados': 'Página de Vendas · Advogados (OAB)',
  '/dentistas': 'Página de Vendas · Dentistas (CRO)',
  '/medicos': 'Página de Vendas · Médicos (CFM)',
  '/contadores': 'Página de Vendas · Contadores (CFC)',
  '/imobiliarias': 'Página de Vendas · Imobiliárias (CRECI)',
  '/estetica': 'Página de Vendas · Estética (ANVISA)',
  '/consorcio': 'Página Exclusiva · Consórcio (BACEN)',
  '/nail-design': 'Página Exclusiva · Nail Design',
  '/barbeiro': 'Página Exclusiva · Barbeiro & Barbearia',
  '/lash': 'Página Exclusiva · Lash Design',
  '/ecommerce': 'Página Exclusiva · E-commerce',
  '/app': 'Painel do Tenant',
  '/dashboard': 'Dashboard IA',
  '/admin': 'Super Admin',
};

export function sanitizeAnalyticsText(value: unknown, maxLen = 120): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Sanitizes a non-secret tenant signup draft snapshot.
 * Explicitly omits password/confirmPassword so secrets are never stored or sent to CRM.
 */
export function sanitizeSignupDraftInput(
  raw: unknown,
): {
  mode: 'cadastro' | 'login';
  name: string;
  email: string;
  companyName: string;
  phone: string;
  nicheId: string;
  progressPercent: number;
  completed: boolean;
} | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const b = raw as Record<string, unknown>;
  const name = sanitizeAnalyticsText(b.name, 80);
  const email = sanitizeAnalyticsText(b.email, 120).toLowerCase();
  const companyName = sanitizeAnalyticsText(b.companyName, 100);
  const phone = sanitizeAnalyticsText(b.phone, 32).replace(/[^\d+()\s-]/g, '');
  const nicheId = sanitizeAnalyticsText(b.nicheId, 48) || 'ecommerce';
  const mode = b.mode === 'login' ? 'login' : 'cadastro';
  const completed = Boolean(b.completed);

  if (!name && !email && !companyName && !phone && !completed) {
    return null;
  }

  let score = 0;
  if (name.length >= 2) score += 25;
  if (companyName.length >= 2) score += 25;
  if (phone.replace(/\D/g, '').length >= 8) score += 25;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) score += 25;
  else if (email.length >= 3) score += 10;
  const progressPercent = completed ? 100 : Math.min(95, score);

  return { mode, name, email, companyName, phone, nicheId, progressPercent, completed };
}

export function normalizeAnalyticsPath(rawPath: unknown): string {
  const cleaned = sanitizeAnalyticsText(rawPath, 140);
  if (!cleaned || !cleaned.startsWith('/')) return '/';
  const withoutQuery = cleaned.split('?')[0]?.split('#')[0] ?? '/';
  if (withoutQuery.length > 1 && withoutQuery.endsWith('/')) {
    return withoutQuery.slice(0, -1);
  }
  return withoutQuery || '/';
}

export function sanitizeCookieNames(rawNames: unknown): string[] {
  if (!Array.isArray(rawNames)) return [];
  const seen = new Set<string>();
  const safe: string[] = [];
  for (const item of rawNames) {
    const name = sanitizeAnalyticsText(item, 48).replace(/[^a-zA-Z0-9._-]/g, '');
    if (!name || SENSITIVE_COOKIE_PATTERN.test(name)) continue;
    if (!seen.has(name)) {
      seen.add(name);
      safe.push(name);
    }
    if (safe.length >= 25) break;
  }
  return safe;
}

export function maskIpAddress(rawIp: string | undefined): string {
  const ip = sanitizeAnalyticsText(rawIp ?? '', 64).split(',')[0]?.trim() ?? '';
  if (!ip) return 'Indisponível';
  const clean = ip.replace(/^::ffff:/, '');
  if (clean === '127.0.0.1' || clean === '::1') return 'Local (127.0.0.x)';
  const ipv4Parts = clean.split('.');
  if (ipv4Parts.length === 4) {
    return `${ipv4Parts[0]}.${ipv4Parts[1]}.${ipv4Parts[2]}.xxx`;
  }
  const ipv6Parts = clean.split(':').filter(Boolean);
  if (ipv6Parts.length >= 3) {
    return `${ipv6Parts.slice(0, 3).join(':')}:xxxx`;
  }
  return 'Anonimizado';
}

export function parseUserAgentMetadata(uaRaw: string): {
  os: string;
  browser: string;
  deviceType: DeviceCategory;
} {
  const ua = sanitizeAnalyticsText(uaRaw, 300);
  const lower = ua.toLowerCase();

  let deviceType: DeviceCategory = 'desktop';
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua)) {
    deviceType = 'tablet';
  } else if (/mobi|iphone|ipod|android.*mobile|windows phone/i.test(ua)) {
    deviceType = 'mobile';
  }

  let os = 'Outro SO';
  if (/windows nt 10\.0/i.test(ua)) os = 'Windows 10/11';
  else if (/windows/i.test(ua)) os = 'Windows';
  else if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS / iPadOS';
  else if (/android/i.test(ua)) os = 'Android';
  else if (/mac os x|macintosh/i.test(ua)) os = 'macOS';
  else if (/cros/i.test(ua)) os = 'ChromeOS';
  else if (/linux/i.test(ua)) os = 'Linux';

  let browser = 'Outro Navegador';
  if (/edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/opr\/|opera/i.test(ua)) browser = 'Opera';
  else if (/samsungbrowser/i.test(ua)) browser = 'Samsung Internet';
  else if (/firefox\//i.test(ua)) browser = 'Firefox';
  else if (/chrome\//i.test(ua) && !/chromium/i.test(ua)) browser = 'Google Chrome';
  else if (/safari\//i.test(ua) && !lower.includes('chrome')) browser = 'Safari';
  else if (/chromium/i.test(ua)) browser = 'Chromium';

  return { os, browser, deviceType };
}

export function inferLocationFromHeadersAndTimezone(input: {
  headers: Record<string, string | string[] | undefined>;
  remoteIp?: string;
  timezone?: string;
  language?: string;
}): VisitorLocationInfo {
  const readHeader = (key: string): string => {
    const val = input.headers[key] ?? input.headers[key.toLowerCase()];
    if (Array.isArray(val)) return sanitizeAnalyticsText(val[0], 80);
    return sanitizeAnalyticsText(val, 80);
  };

  const tz = sanitizeAnalyticsText(input.timezone, 64) || 'America/Sao_Paulo';
  const language = sanitizeAnalyticsText(input.language, 24) || 'pt-BR';
  const forwarded = readHeader('x-forwarded-for') || input.remoteIp || '';

  const headerCountry =
    readHeader('cf-ipcountry') ||
    readHeader('x-vercel-ip-country') ||
    readHeader('x-appengine-country');
  const headerRegion =
    readHeader('x-vercel-ip-country-region') || readHeader('x-appengine-region');
  const headerCity = readHeader('x-vercel-ip-city') || readHeader('x-appengine-city');

  const tzFallback = TIMEZONE_CITY_MAP[tz];

  const country =
    headerCountry && headerCountry !== 'ZZ' && headerCountry !== 'XX'
      ? headerCountry === 'BR'
        ? 'Brasil'
        : headerCountry
      : tzFallback?.country ?? (language.toLowerCase().startsWith('pt') ? 'Brasil' : 'Internacional');

  const region = headerRegion || tzFallback?.region || '—';
  const city = headerCity || tzFallback?.city || tz.split('/').pop()?.replace(/_/g, ' ') || '—';

  return {
    country,
    region,
    city,
    timezone: tz,
    language,
    ipMasked: maskIpAddress(forwarded),
  };
}

export function formatDurationCompact(totalSec: number): string {
  const safe = Math.max(0, Math.round(totalSec));
  if (safe < 60) return `${safe}s`;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins < 60) return `${mins}m ${String(secs).padStart(2, '0')}s`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hours}h ${remMins}m`;
}

function toBreakdown(counts: Map<string, number>, total: number, limit = 8): BreakdownCountItem[] {
  const denom = Math.max(1, total);
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([label, count]) => ({
      label,
      count,
      sharePercent: Math.round((count / denom) * 100),
    }));
}

export function computeSiteAnalyticsSummary(
  visitors: SiteVisitorRecord[],
  sessions: SiteVisitSession[],
  nowMs = Date.now(),
): SiteAnalyticsSummary {
  const uniqueVisitors = visitors.length;
  const totalVisits = sessions.length;
  const returningVisitors = visitors.filter((v) => v.visitCount > 1).length;
  const activeCutoff = nowMs - 5 * 60 * 1000;
  const activeNowCount = visitors.filter((v) => Date.parse(v.lastSeenAt) >= activeCutoff).length;

  const totalSessionDuration = sessions.reduce((acc, s) => acc + Math.max(0, s.durationSec), 0);
  const avgVisitDurationSec =
    totalVisits > 0 ? Math.round(totalSessionDuration / totalVisits) : 0;

  const totalScroll = sessions.reduce((acc, s) => acc + Math.max(0, s.maxScrollDepthPercent), 0);
  const avgScrollDepthPercent = totalVisits > 0 ? Math.round(totalScroll / totalVisits) : 0;

  // Sections aggregation
  const sectionMap = new Map<
    string,
    { sectionId: string; label: string; pagePath: string; views: number; totalDwellSec: number }
  >();
  // Buttons aggregation
  const buttonMap = new Map<
    string,
    { buttonId: string; label: string; sectionId: string; pagePath: string; clicks: number }
  >();
  // Page breakdown
  const pageMap = new Map<
    string,
    {
      visits: number;
      visitors: Set<string>;
      durationSum: number;
      scrollSum: number;
      clicks: number;
    }
  >();

  let totalClicks = 0;

  for (const session of sessions) {
    const p = normalizeAnalyticsPath(session.pagePath);
    const pageEntry = pageMap.get(p) ?? {
      visits: 0,
      visitors: new Set<string>(),
      durationSum: 0,
      scrollSum: 0,
      clicks: 0,
    };
    pageEntry.visits += 1;
    pageEntry.visitors.add(session.visitorId);
    pageEntry.durationSum += Math.max(0, session.durationSec);
    pageEntry.scrollSum += Math.max(0, session.maxScrollDepthPercent);
    pageEntry.clicks += session.clicks.length;
    pageMap.set(p, pageEntry);

    for (const sec of session.sections) {
      const key = `${p}::${sec.sectionId}`;
      const existing = sectionMap.get(key) ?? {
        sectionId: sec.sectionId,
        label: sec.label || sec.sectionId,
        pagePath: p,
        views: 0,
        totalDwellSec: 0,
      };
      existing.views += Math.max(1, sec.views);
      existing.totalDwellSec += Math.max(0, sec.dwellSec);
      sectionMap.set(key, existing);
    }

    for (const clk of session.clicks) {
      totalClicks += 1;
      const key = `${p}::${clk.buttonId}`;
      const existing = buttonMap.get(key) ?? {
        buttonId: clk.buttonId,
        label: clk.label || clk.buttonId,
        sectionId: clk.sectionId || 'geral',
        pagePath: p,
        clicks: 0,
      };
      existing.clicks += 1;
      buttonMap.set(key, existing);
    }
  }

  const topSections: RankedSectionSummary[] = Array.from(sectionMap.values())
    .sort((a, b) => b.views - a.views || b.totalDwellSec - a.totalDwellSec)
    .slice(0, 12)
    .map((s) => ({
      ...s,
      avgDwellSec: s.views > 0 ? Math.round(s.totalDwellSec / s.views) : 0,
    }));

  const topButtons: RankedButtonSummary[] = Array.from(buttonMap.values())
    .sort((a, b) => b.clicks - a.clicks)
    .slice(0, 12)
    .map((b) => ({
      ...b,
      sharePercent: totalClicks > 0 ? Math.round((b.clicks / totalClicks) * 100) : 0,
    }));

  const pages: PagePerformanceSummary[] = Array.from(pageMap.entries())
    .sort((a, b) => b[1].visits - a[1].visits)
    .map(([pagePath, stats]) => ({
      pagePath,
      pageLabel: PAGE_LABELS[pagePath] ?? pagePath,
      visits: stats.visits,
      uniqueVisitors: stats.visitors.size,
      avgDurationSec: stats.visits > 0 ? Math.round(stats.durationSum / stats.visits) : 0,
      avgScrollDepthPercent: stats.visits > 0 ? Math.round(stats.scrollSum / stats.visits) : 0,
      totalClicks: stats.clicks,
    }));

  const locCounts = new Map<string, number>();
  const osCounts = new Map<string, number>();
  const browserCounts = new Map<string, number>();
  const deviceCounts = new Map<string, number>();
  const resCounts = new Map<string, number>();
  const gpuCounts = new Map<string, number>();
  const cookieNameCounts = new Map<string, number>();

  let cpuSum = 0;
  let cpuCount = 0;
  let memSum = 0;
  let memCount = 0;
  let touchCount = 0;
  let cookiesEnabledCount = 0;
  let consentAcceptedCount = 0;
  let consentEssentialCount = 0;
  let consentPendingCount = 0;

  for (const v of visitors) {
    const locLabel =
      v.location.region && v.location.region !== '—'
        ? `${v.location.city}, ${v.location.region} (${v.location.country})`
        : `${v.location.city} (${v.location.country})`;
    locCounts.set(locLabel, (locCounts.get(locLabel) ?? 0) + 1);
    osCounts.set(v.system.os, (osCounts.get(v.system.os) ?? 0) + 1);
    browserCounts.set(v.system.browser, (browserCounts.get(v.system.browser) ?? 0) + 1);

    const devLabel =
      v.system.deviceType === 'desktop'
        ? 'Desktop'
        : v.system.deviceType === 'mobile'
          ? 'Celular (Mobile)'
          : 'Tablet';
    deviceCounts.set(devLabel, (deviceCounts.get(devLabel) ?? 0) + 1);

    if (v.hardware.screenWidth > 0 && v.hardware.screenHeight > 0) {
      const res = `${v.hardware.screenWidth}×${v.hardware.screenHeight}`;
      resCounts.set(res, (resCounts.get(res) ?? 0) + 1);
    }
    if (v.hardware.gpuRenderer) {
      gpuCounts.set(v.hardware.gpuRenderer, (gpuCounts.get(v.hardware.gpuRenderer) ?? 0) + 1);
    }
    if (typeof v.hardware.cpuCores === 'number' && v.hardware.cpuCores > 0) {
      cpuSum += v.hardware.cpuCores;
      cpuCount += 1;
    }
    if (typeof v.hardware.deviceMemoryGB === 'number' && v.hardware.deviceMemoryGB > 0) {
      memSum += v.hardware.deviceMemoryGB;
      memCount += 1;
    }
    if (v.hardware.touchPoints > 0) {
      touchCount += 1;
    }
    if (v.cookies.cookiesEnabled) cookiesEnabledCount += 1;
    if (v.cookies.consentStatus === 'aceito') consentAcceptedCount += 1;
    else if (v.cookies.consentStatus === 'essenciais') consentEssentialCount += 1;
    else consentPendingCount += 1;

    for (const cName of v.cookies.cookieNames) {
      cookieNameCounts.set(cName, (cookieNameCounts.get(cName) ?? 0) + 1);
    }
  }

  const sortedVisitors = [...visitors].sort(
    (a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt),
  );

  return {
    generatedAt: new Date(nowMs).toISOString(),
    uniqueVisitors,
    totalVisits,
    returningVisitors,
    activeNowCount,
    avgVisitDurationSec,
    avgScrollDepthPercent,
    totalClicks,
    topSections,
    topButtons,
    pages,
    locations: toBreakdown(locCounts, uniqueVisitors, 8),
    operatingSystems: toBreakdown(osCounts, uniqueVisitors, 6),
    browsers: toBreakdown(browserCounts, uniqueVisitors, 6),
    devices: toBreakdown(deviceCounts, uniqueVisitors, 4),
    resolutions: toBreakdown(resCounts, uniqueVisitors, 6),
    gpus: toBreakdown(gpuCounts, uniqueVisitors, 5),
    hardwareAverages: {
      avgCpuCores: cpuCount > 0 ? Number((cpuSum / cpuCount).toFixed(1)) : 0,
      avgMemoryGB: memCount > 0 ? Number((memSum / memCount).toFixed(1)) : 0,
      touchDevicePercent: uniqueVisitors > 0 ? Math.round((touchCount / uniqueVisitors) * 100) : 0,
    },
    cookieInsights: {
      cookiesEnabledPercent:
        uniqueVisitors > 0 ? Math.round((cookiesEnabledCount / uniqueVisitors) * 100) : 0,
      consentAcceptedCount,
      consentEssentialCount,
      consentPendingCount,
      topCookieNames: toBreakdown(cookieNameCounts, uniqueVisitors, 8),
    },
    visitors: sortedVisitors.slice(0, 100),
  };
}

export function createSeedSiteAnalyticsData(nowMs = Date.now()): {
  visitors: SiteVisitorRecord[];
  sessions: SiteVisitSession[];
} {
  const isoAgo = (minutes: number) => new Date(nowMs - minutes * 60 * 1000).toISOString();

  const visitors: SiteVisitorRecord[] = [
    {
      visitorId: 'vis-seed-sp-01',
      firstSeenAt: isoAgo(1440),
      lastSeenAt: isoAgo(3),
      visitCount: 4,
      totalDurationSec: 492,
      pagesVisited: ['/', '/advogados'],
      lastPagePath: '/advogados',
      referrer: 'https://www.google.com/',
      utmSource: 'google',
      utmMedium: 'cpc',
      utmCampaign: 'whatsapp-ia-juridico',
      location: {
        country: 'Brasil',
        region: 'SP',
        city: 'São Paulo',
        timezone: 'America/Sao_Paulo',
        language: 'pt-BR',
        ipMasked: '177.84.212.xxx',
      },
      user: {
        authStatus: 'anonimo',
      },
      system: {
        os: 'macOS',
        browser: 'Google Chrome',
        deviceType: 'desktop',
        platform: 'MacIntel',
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0',
      },
      hardware: {
        cpuCores: 10,
        deviceMemoryGB: 16,
        screenWidth: 1512,
        screenHeight: 982,
        viewportWidth: 1440,
        viewportHeight: 820,
        pixelRatio: 2,
        touchPoints: 0,
        gpuRenderer: 'Apple M3 Pro GPU',
        connectionType: '4g',
      },
      cookies: {
        cookiesEnabled: true,
        consentStatus: 'aceito',
        cookieCount: 3,
        cookieNames: ['zsp_vid', 'zsp_visits', 'zsp_consent'],
        firstPartyVisitorCookie: 'vis-seed-sp-01',
        localStorageKeysCount: 4,
      },
      totalClicks: 6,
      lastButtonClicked: 'Começar Grátis e Configurar',
    },
    {
      visitorId: 'vis-seed-rj-02',
      firstSeenAt: isoAgo(720),
      lastSeenAt: isoAgo(18),
      visitCount: 2,
      totalDurationSec: 315,
      pagesVisited: ['/', '/dentistas'],
      lastPagePath: '/dentistas',
      referrer: 'https://www.instagram.com/',
      utmSource: 'instagram',
      utmMedium: 'social',
      utmCampaign: 'clinicas-odonto',
      location: {
        country: 'Brasil',
        region: 'RJ',
        city: 'Rio de Janeiro',
        timezone: 'America/Sao_Paulo',
        language: 'pt-BR',
        ipMasked: '189.40.118.xxx',
      },
      user: {
        authStatus: 'anonimo',
      },
      system: {
        os: 'iOS / iPadOS',
        browser: 'Safari',
        deviceType: 'mobile',
        platform: 'iPhone',
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1',
      },
      hardware: {
        cpuCores: 6,
        deviceMemoryGB: 6,
        screenWidth: 393,
        screenHeight: 852,
        viewportWidth: 393,
        viewportHeight: 718,
        pixelRatio: 3,
        touchPoints: 5,
        gpuRenderer: 'Apple GPU',
        connectionType: '4g',
      },
      cookies: {
        cookiesEnabled: true,
        consentStatus: 'aceito',
        cookieCount: 3,
        cookieNames: ['zsp_vid', 'zsp_visits', 'zsp_consent'],
        firstPartyVisitorCookie: 'vis-seed-rj-02',
        localStorageKeysCount: 3,
      },
      totalClicks: 5,
      lastButtonClicked: 'Ativar ambiente para minha clínica',
    },
    {
      visitorId: 'vis-seed-pr-03',
      firstSeenAt: isoAgo(180),
      lastSeenAt: isoAgo(42),
      visitCount: 3,
      totalDurationSec: 410,
      pagesVisited: ['/'],
      lastPagePath: '/',
      referrer: 'Direto',
      utmSource: 'organico',
      utmMedium: 'direto',
      utmCampaign: 'home-universal',
      location: {
        country: 'Brasil',
        region: 'PR',
        city: 'Curitiba',
        timezone: 'America/Sao_Paulo',
        language: 'pt-BR',
        ipMasked: '200.195.89.xxx',
      },
      user: {
        authStatus: 'logado',
        displayName: 'Carlos Eduardo',
        email: 'carlos@lojaprime.com.br',
      },
      system: {
        os: 'Windows 10/11',
        browser: 'Microsoft Edge',
        deviceType: 'desktop',
        platform: 'Win32',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Edg/131.0',
      },
      hardware: {
        cpuCores: 8,
        deviceMemoryGB: 8,
        screenWidth: 1920,
        screenHeight: 1080,
        viewportWidth: 1920,
        viewportHeight: 945,
        pixelRatio: 1,
        touchPoints: 0,
        gpuRenderer: 'ANGLE (NVIDIA GeForce RTX 3060)',
        connectionType: '4g',
      },
      cookies: {
        cookiesEnabled: true,
        consentStatus: 'essenciais',
        cookieCount: 2,
        cookieNames: ['zsp_vid', 'zsp_visits'],
        firstPartyVisitorCookie: 'vis-seed-pr-03',
        localStorageKeysCount: 5,
      },
      totalClicks: 4,
      lastButtonClicked: 'Testar grátis',
    },
  ];

  const sessions: SiteVisitSession[] = [
    {
      sessionId: 'ses-seed-01',
      visitorId: 'vis-seed-sp-01',
      pagePath: '/',
      startedAt: isoAgo(15),
      lastActiveAt: isoAgo(10),
      durationSec: 218,
      maxScrollDepthPercent: 92,
      sections: [
        { sectionId: 'home', label: 'Hero & Tour do App', views: 1, dwellSec: 54 },
        { sectionId: 'how-to-connect', label: 'Configure em 5 Passos + API Oficial', views: 2, dwellSec: 76 },
        { sectionId: 'video-section', label: 'Vídeos Demonstrativos', views: 1, dwellSec: 48 },
        { sectionId: 'pricing', label: 'Planos e Preços', views: 1, dwellSec: 40 },
      ],
      clicks: [
        {
          buttonId: 'cta-hero-testar-gratis',
          label: 'Testar grátis',
          sectionId: 'home',
          pagePath: '/',
          clickedAt: isoAgo(14),
        },
        {
          buttonId: 'cta-steps-comecar-gratis',
          label: 'Começar Grátis e Configurar',
          sectionId: 'how-to-connect',
          pagePath: '/',
          clickedAt: isoAgo(12),
        },
        {
          buttonId: 'link-niche-advogados',
          label: 'Página exclusiva para Advogados',
          sectionId: 'iniciar-tenant',
          pagePath: '/',
          clickedAt: isoAgo(10),
        },
      ],
    },
    {
      sessionId: 'ses-seed-02',
      visitorId: 'vis-seed-sp-01',
      pagePath: '/advogados',
      startedAt: isoAgo(9),
      lastActiveAt: isoAgo(3),
      durationSec: 174,
      maxScrollDepthPercent: 88,
      sections: [
        { sectionId: 'advogados-hero', label: 'Hero Advogados (OAB)', views: 1, dwellSec: 42 },
        { sectionId: 'advogados', label: 'Triagem Jurídica & Simulador de Honorários', views: 1, dwellSec: 88 },
        { sectionId: 'niche-signup', label: 'Cadastro Exclusivo Advocacia', views: 1, dwellSec: 44 },
      ],
      clicks: [
        {
          buttonId: 'cta-advogados-criar-conta',
          label: 'Criar assistente jurídico grátis',
          sectionId: 'advogados-hero',
          pagePath: '/advogados',
          clickedAt: isoAgo(5),
        },
      ],
    },
    {
      sessionId: 'ses-seed-03',
      visitorId: 'vis-seed-rj-02',
      pagePath: '/dentistas',
      startedAt: isoAgo(24),
      lastActiveAt: isoAgo(18),
      durationSec: 196,
      maxScrollDepthPercent: 85,
      sections: [
        { sectionId: 'dentistas-hero', label: 'Hero Dentistas (CRO)', views: 1, dwellSec: 39 },
        { sectionId: 'dentistas', label: 'Recepção Odontológica & Simulador de Agenda', views: 1, dwellSec: 94 },
        { sectionId: 'niche-signup', label: 'Cadastro Exclusivo Odontologia', views: 1, dwellSec: 63 },
      ],
      clicks: [
        {
          buttonId: 'cta-dentistas-ativar',
          label: 'Ativar ambiente para minha clínica',
          sectionId: 'dentistas',
          pagePath: '/dentistas',
          clickedAt: isoAgo(19),
        },
      ],
    },
    {
      sessionId: 'ses-seed-04',
      visitorId: 'vis-seed-pr-03',
      pagePath: '/',
      startedAt: isoAgo(48),
      lastActiveAt: isoAgo(42),
      durationSec: 262,
      maxScrollDepthPercent: 100,
      sections: [
        { sectionId: 'home', label: 'Hero & Tour do App', views: 1, dwellSec: 60 },
        { sectionId: 'how-to-connect', label: 'Configure em 5 Passos + API Oficial', views: 1, dwellSec: 84 },
        { sectionId: 'iniciar-tenant', label: 'Escolha seu Segmento & Cadastro', views: 1, dwellSec: 70 },
        { sectionId: 'pricing', label: 'Planos e Preços', views: 1, dwellSec: 48 },
      ],
      clicks: [
        {
          buttonId: 'cta-steps-comecar-gratis',
          label: 'Começar Grátis e Configurar',
          sectionId: 'how-to-connect',
          pagePath: '/',
          clickedAt: isoAgo(45),
        },
        {
          buttonId: 'cta-hero-testar-gratis',
          label: 'Testar grátis',
          sectionId: 'home',
          pagePath: '/',
          clickedAt: isoAgo(44),
        },
      ],
    },
  ];

  return { visitors, sessions };
}
