import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeSiteAnalyticsSummary,
  createSeedSiteAnalyticsData,
  inferLocationFromHeadersAndTimezone,
  normalizeAnalyticsPath,
  parseUserAgentMetadata,
  sanitizeAnalyticsText,
  sanitizeCookieNames,
  sanitizeSignupDraftInput,
  type AnalyticsCollectPayload,
  type CookieConsentStatus,
  type SiteAnalyticsSummary,
  type SiteVisitorLiveEvent,
  type SiteVisitorRecord,
  type SiteVisitSession,
  type VisitorUserInfo,
} from '../shared/siteAnalytics.js';
import type { InstallationGeoLocation } from '../shared/trialLicense.js';

import {
  DEFAULT_LGPD_BANNER_CONFIG,
  validateLgpdBannerConfig,
  type LgpdBannerConfig,
} from '../shared/lgpdBanner.js';

interface PersistedSiteAnalytics {
  visitors: SiteVisitorRecord[];
  sessions: SiteVisitSession[];
  lgpdBannerConfig?: LgpdBannerConfig;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const ANALYTICS_FILE = path.join(DATA_DIR, 'site-analytics.json');
const MAX_VISITORS = 500;
const MAX_SESSIONS = 1500;

function loadInitialAnalytics(): PersistedSiteAnalytics {
  try {
    if (fs.existsSync(ANALYTICS_FILE)) {
      const raw = fs.readFileSync(ANALYTICS_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedSiteAnalytics>;
      if (Array.isArray(parsed.visitors) && Array.isArray(parsed.sessions)) {
        const validatedBanner = parsed.lgpdBannerConfig
          ? validateLgpdBannerConfig(parsed.lgpdBannerConfig, DEFAULT_LGPD_BANNER_CONFIG)
          : null;
        return {
          visitors: parsed.visitors.slice(0, MAX_VISITORS),
          sessions: parsed.sessions.slice(0, MAX_SESSIONS),
          lgpdBannerConfig: validatedBanner?.valid
            ? validatedBanner.config
            : { ...DEFAULT_LGPD_BANNER_CONFIG },
        };
      }
    }
  } catch {
    // fall back to seed data
  }
  return {
    ...createSeedSiteAnalyticsData(),
    lgpdBannerConfig: { ...DEFAULT_LGPD_BANNER_CONFIG },
  };
}

const analyticsState: PersistedSiteAnalytics = loadInitialAnalytics();

let saveTimer: ReturnType<typeof setTimeout> | null = null;

function schedulePersistAnalytics(): void {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(ANALYTICS_FILE, JSON.stringify(analyticsState, null, 2), 'utf8');
    } catch {
      // ignore write errors in restricted environments
    }
  }, 500);
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function isValidId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length >= 4 &&
    value.trim().length <= 80 &&
    /^[a-zA-Z0-9._-]+$/.test(value.trim())
  );
}

type SiteVisitorEventListener = (event: SiteVisitorLiveEvent) => void;
const siteVisitorEventListeners = new Set<SiteVisitorEventListener>();

export function subscribeSiteVisitorEvents(listener: SiteVisitorEventListener): () => void {
  siteVisitorEventListeners.add(listener);
  return () => {
    siteVisitorEventListeners.delete(listener);
  };
}

function emitSiteVisitorEvent(
  type: SiteVisitorLiveEvent['type'],
  visitor: SiteVisitorRecord,
  summary: string,
  at: string = new Date().toISOString(),
) {
  if (siteVisitorEventListeners.size === 0) return;
  const event: SiteVisitorLiveEvent = {
    eventId: `vev-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    type,
    at,
    visitor,
    summary,
  };
  for (const listener of siteVisitorEventListeners) {
    try {
      listener(event);
    } catch {
      // Never break telemetry writes due to a subscriber error
    }
  }
}

export function ingestSiteAnalyticsEvent(input: {
  payload: AnalyticsCollectPayload;
  headers: Record<string, string | string[] | undefined>;
  remoteIp?: string;
  userAgent?: string;
  verifiedUser?: VisitorUserInfo;
  resolvedGeo?: InstallationGeoLocation;
}): { ok: boolean; error?: string; visitor?: SiteVisitorRecord } {
  const { payload, headers, remoteIp, userAgent, verifiedUser, resolvedGeo } = input;
  if (!isValidId(payload.visitorId) || !isValidId(payload.sessionId)) {
    return { ok: false, error: 'visitorId e sessionId inválidos.' };
  }

  const nowIso = new Date().toISOString();
  const visitorId = payload.visitorId.trim();
  const sessionId = payload.sessionId.trim();
  const pagePath = normalizeAnalyticsPath(payload.pagePath);
  const uaStr = sanitizeAnalyticsText(userAgent ?? '', 300);
  const uaMeta = parseUserAgentMetadata(uaStr);
  const baseLocation = inferLocationFromHeadersAndTimezone({
    headers,
    remoteIp,
    timezone: payload.timezone,
    language: payload.language,
  });
  const location = resolvedGeo
    ? {
        ...baseLocation,
        country: resolvedGeo.country || baseLocation.country,
        region: resolvedGeo.region || baseLocation.region,
        city: resolvedGeo.city || baseLocation.city,
        lat: resolvedGeo.lat,
        lng: resolvedGeo.lng,
        countryCode: resolvedGeo.countryCode,
        geoSource: resolvedGeo.source,
      }
    : baseLocation;

  const validConsents: CookieConsentStatus[] = ['aceito', 'essenciais', 'pendente'];
  const consentStatus: CookieConsentStatus = validConsents.includes(
    payload.consentStatus as CookieConsentStatus,
  )
    ? (payload.consentStatus as CookieConsentStatus)
    : 'pendente';

  const safeCookies = sanitizeCookieNames(payload.cookieNames);
  const durationSec = Math.round(clampNumber(payload.durationSec, 0, 86400, 0));
  const maxScrollDepthPercent = Math.round(clampNumber(payload.maxScrollDepthPercent, 0, 100, 0));

  // Upsert session
  let session = analyticsState.sessions.find((s) => s.sessionId === sessionId);
  const isFreshSession = !session;

  if (!session) {
    session = {
      sessionId,
      visitorId,
      pagePath,
      startedAt: nowIso,
      lastActiveAt: nowIso,
      durationSec,
      maxScrollDepthPercent,
      sections: [],
      clicks: [],
    };
    analyticsState.sessions.unshift(session);
    if (analyticsState.sessions.length > MAX_SESSIONS) {
      analyticsState.sessions.length = MAX_SESSIONS;
    }
  } else {
    session.lastActiveAt = nowIso;
    session.durationSec = Math.max(session.durationSec, durationSec);
    session.maxScrollDepthPercent = Math.max(
      session.maxScrollDepthPercent,
      maxScrollDepthPercent,
    );
  }

  // Merge section views (bounded)
  if (Array.isArray(payload.sections)) {
    for (const incoming of payload.sections.slice(0, 30)) {
      if (!incoming || typeof incoming !== 'object') continue;
      const secId = sanitizeAnalyticsText(incoming.sectionId, 64);
      if (!secId) continue;
      const label = sanitizeAnalyticsText(incoming.label, 96) || secId;
      const dwell = Math.round(clampNumber(incoming.dwellSec, 0, 86400, 0));
      const views = Math.round(clampNumber(incoming.views ?? 1, 1, 500, 1));
      const existing = session.sections.find((s) => s.sectionId === secId);
      if (existing) {
        existing.dwellSec = Math.max(existing.dwellSec, dwell);
        existing.views = Math.max(existing.views, views);
        existing.label = label;
      } else {
        session.sections.push({ sectionId: secId, label, dwellSec: dwell, views });
      }
    }
  }

  // Merge button clicks (deduplicated by timestamp + buttonId)
  let newlyAddedClicks = 0;
  let latestButtonLabel: string | undefined;
  if (Array.isArray(payload.clicks)) {
    for (const clk of payload.clicks.slice(0, 50)) {
      if (!clk || typeof clk !== 'object') continue;
      const buttonId = sanitizeAnalyticsText(clk.buttonId, 80);
      const label = sanitizeAnalyticsText(clk.label, 96);
      if (!buttonId || !label) continue;
      const sectionId = sanitizeAnalyticsText(clk.sectionId, 64) || 'geral';
      const clickedAt = sanitizeAnalyticsText(clk.clickedAt, 40) || nowIso;
      const dup = session.clicks.some(
        (existing) => existing.buttonId === buttonId && existing.clickedAt === clickedAt,
      );
      if (!dup) {
        session.clicks.push({
          buttonId,
          label,
          sectionId,
          pagePath,
          clickedAt,
        });
        newlyAddedClicks += 1;
        latestButtonLabel = label;
      }
    }
    if (session.clicks.length > 120) {
      session.clicks = session.clicks.slice(-120);
    }
  }

  // Upsert visitor profile
  let visitor = analyticsState.visitors.find((v) => v.visitorId === visitorId);
  const isNewVisitor = !visitor;
  const prevLastSeenMs = visitor ? Date.parse(visitor.lastSeenAt) : 0;
  const wasOffline = !prevLastSeenMs || Date.now() - prevLastSeenMs > 5 * 60 * 1000;
  const referrer = sanitizeAnalyticsText(payload.referrer, 180) || 'Direto';
  const utmSource = sanitizeAnalyticsText(payload.utmSource, 60) || '';
  const utmMedium = sanitizeAnalyticsText(payload.utmMedium, 60) || '';
  const utmCampaign = sanitizeAnalyticsText(payload.utmCampaign, 80) || '';

  const hardware = {
    cpuCores:
      payload.cpuCores !== undefined && payload.cpuCores !== null
        ? Math.round(clampNumber(payload.cpuCores, 1, 256, 4))
        : null,
    deviceMemoryGB:
      payload.deviceMemoryGB !== undefined && payload.deviceMemoryGB !== null
        ? Number(clampNumber(payload.deviceMemoryGB, 0.25, 512, 4).toFixed(1))
        : null,
    screenWidth: Math.round(clampNumber(payload.screenWidth, 0, 10000, 0)),
    screenHeight: Math.round(clampNumber(payload.screenHeight, 0, 10000, 0)),
    viewportWidth: Math.round(clampNumber(payload.viewportWidth, 0, 10000, 0)),
    viewportHeight: Math.round(clampNumber(payload.viewportHeight, 0, 10000, 0)),
    pixelRatio: Number(clampNumber(payload.pixelRatio, 0.5, 6, 1).toFixed(2)),
    touchPoints: Math.round(clampNumber(payload.touchPoints, 0, 20, 0)),
    gpuRenderer: sanitizeAnalyticsText(payload.gpuRenderer, 120) || 'Não informado',
    connectionType: sanitizeAnalyticsText(payload.connectionType, 24) || 'desconhecida',
  };

  const cookies = {
    cookiesEnabled: payload.cookiesEnabled !== false,
    consentStatus,
    cookieCount: safeCookies.length,
    cookieNames: safeCookies,
    firstPartyVisitorCookie: visitorId,
    localStorageKeysCount: Math.round(clampNumber(payload.localStorageKeysCount, 0, 500, 0)),
  };

  if (!visitor) {
    visitor = {
      visitorId,
      firstSeenAt: nowIso,
      lastSeenAt: nowIso,
      visitCount: 1,
      totalDurationSec: durationSec,
      pagesVisited: [pagePath],
      lastPagePath: pagePath,
      referrer,
      utmSource,
      utmMedium,
      utmCampaign,
      location,
      user: verifiedUser ?? { authStatus: 'anonimo' },
      system: {
        os: uaMeta.os,
        browser: uaMeta.browser,
        deviceType: uaMeta.deviceType,
        platform: sanitizeAnalyticsText(payload.platform, 60) || uaMeta.os,
        userAgent: uaStr,
      },
      hardware,
      cookies,
      totalClicks: newlyAddedClicks,
      ...(latestButtonLabel ? { lastButtonClicked: latestButtonLabel } : {}),
    };
    analyticsState.visitors.unshift(visitor);
    if (analyticsState.visitors.length > MAX_VISITORS) {
      analyticsState.visitors.length = MAX_VISITORS;
    }
  } else {
    visitor.lastSeenAt = nowIso;
    if (isFreshSession && payload.isNewVisit) {
      visitor.visitCount += 1;
    }
    if (!visitor.pagesVisited.includes(pagePath)) {
      visitor.pagesVisited.push(pagePath);
    }
    visitor.lastPagePath = pagePath;
    if (referrer && referrer !== 'Direto' && visitor.referrer === 'Direto') {
      visitor.referrer = referrer;
    }
    if (utmSource) visitor.utmSource = utmSource;
    if (utmMedium) visitor.utmMedium = utmMedium;
    if (utmCampaign) visitor.utmCampaign = utmCampaign;

    visitor.location = location;
    if (verifiedUser && verifiedUser.authStatus !== 'anonimo') {
      visitor.user = verifiedUser;
    }
    visitor.system = {
      os: uaMeta.os,
      browser: uaMeta.browser,
      deviceType: uaMeta.deviceType,
      platform: sanitizeAnalyticsText(payload.platform, 60) || visitor.system.platform,
      userAgent: uaStr || visitor.system.userAgent,
    };
    visitor.hardware = hardware;
    visitor.cookies = cookies;
    visitor.totalClicks += newlyAddedClicks;
    if (latestButtonLabel) {
      visitor.lastButtonClicked = latestButtonLabel;
    }

    // Recompute visitor total duration across all stored sessions
    visitor.totalDurationSec = analyticsState.sessions
      .filter((s) => s.visitorId === visitorId)
      .reduce((acc, s) => acc + Math.max(0, s.durationSec), 0);
  }

  schedulePersistAnalytics();
  const place = [visitor.location.city, visitor.location.region].filter((s) => s && s !== '—').join('/');
  if (isNewVisitor) {
    emitSiteVisitorEvent(
      'visitor_arrived',
      visitor,
      `Novo visitante no site${place ? ` em ${place}` : ''} (${pagePath}).`,
      nowIso,
    );
  } else if (isFreshSession || wasOffline) {
    emitSiteVisitorEvent(
      'visitor_online',
      visitor,
      `Visitante online${place ? ` em ${place}` : ''} (${pagePath}).`,
      nowIso,
    );
  }
  return { ok: true, visitor };
}

export function upsertVisitorSignupDraft(input: {
  visitorId: string;
  sessionId?: string;
  draft: unknown;
  crmLeadId?: string;
  headers: Record<string, string | string[] | undefined>;
  remoteIp?: string;
  userAgent?: string;
  timezone?: string;
  language?: string;
  resolvedGeo?: InstallationGeoLocation;
}): { ok: true; visitor: SiteVisitorRecord } | { ok: false; error: string } {
  const visitorId = isValidId(input.visitorId) ? input.visitorId.trim() : '';
  if (!visitorId) {
    return { ok: false, error: 'visitorId inválido.' };
  }
  const clean = sanitizeSignupDraftInput(input.draft);
  if (!clean) {
    return { ok: false, error: 'Rascunho de cadastro vazio.' };
  }
  const nowIso = new Date().toISOString();
  const uaStr = sanitizeAnalyticsText(input.userAgent ?? '', 300);
  const uaMeta = parseUserAgentMetadata(uaStr);
  const baseLocation = inferLocationFromHeadersAndTimezone({
    headers: input.headers,
    remoteIp: input.remoteIp,
    timezone: input.timezone,
    language: input.language,
  });
  const location = input.resolvedGeo
    ? {
        ...baseLocation,
        country: input.resolvedGeo.country || baseLocation.country,
        region: input.resolvedGeo.region || baseLocation.region,
        city: input.resolvedGeo.city || baseLocation.city,
        lat: input.resolvedGeo.lat,
        lng: input.resolvedGeo.lng,
        countryCode: input.resolvedGeo.countryCode,
        geoSource: input.resolvedGeo.source,
      }
    : baseLocation;

  let visitor = analyticsState.visitors.find((v) => v.visitorId === visitorId);
  if (!visitor) {
    visitor = {
      visitorId,
      firstSeenAt: nowIso,
      lastSeenAt: nowIso,
      visitCount: 1,
      totalDurationSec: 0,
      pagesVisited: ['/cadastro'],
      lastPagePath: '/cadastro',
      referrer: 'Direto',
      utmSource: '',
      utmMedium: '',
      utmCampaign: '',
      location,
      user: {
        authStatus: 'anonimo',
        ...(clean.email ? { email: clean.email } : {}),
        ...(clean.name ? { displayName: clean.name } : {}),
        ...(clean.companyName ? { tenantName: clean.companyName } : {}),
      },
      system: {
        os: uaMeta.os,
        browser: uaMeta.browser,
        deviceType: uaMeta.deviceType,
        platform: uaMeta.os,
        userAgent: uaStr,
      },
      hardware: {
        cpuCores: null,
        deviceMemoryGB: null,
        screenWidth: 0,
        screenHeight: 0,
        viewportWidth: 0,
        viewportHeight: 0,
        pixelRatio: 1,
        touchPoints: 0,
        gpuRenderer: 'Não informado',
        connectionType: 'desconhecida',
      },
      cookies: {
        cookiesEnabled: true,
        consentStatus: 'pendente',
        cookieCount: 0,
        cookieNames: [],
        firstPartyVisitorCookie: visitorId,
        localStorageKeysCount: 0,
      },
      totalClicks: 0,
    };
    analyticsState.visitors.unshift(visitor);
    if (analyticsState.visitors.length > MAX_VISITORS) {
      analyticsState.visitors.length = MAX_VISITORS;
    }
  } else {
    visitor.lastSeenAt = nowIso;
    if (!visitor.pagesVisited.includes('/cadastro')) {
      visitor.pagesVisited.push('/cadastro');
    }
    visitor.lastPagePath = '/cadastro';
    if (input.resolvedGeo || !visitor.location.lat) {
      visitor.location = location;
    }
    visitor.user = {
      ...visitor.user,
      ...(clean.email ? { email: clean.email } : {}),
      ...(clean.name ? { displayName: clean.name } : {}),
      ...(clean.companyName ? { tenantName: clean.companyName } : {}),
    };
  }

  visitor.signupDraft = {
    mode: clean.mode,
    name: clean.name,
    email: clean.email,
    companyName: clean.companyName,
    phone: clean.phone,
    nicheId: clean.nicheId,
    progressPercent: clean.progressPercent,
    completed: clean.completed,
    crmLeadId: input.crmLeadId ?? visitor.signupDraft?.crmLeadId,
    updatedAt: nowIso,
  };

  schedulePersistAnalytics();
  const who = clean.companyName || clean.name || clean.email || 'Visitante';
  const place = [visitor.location.city, visitor.location.region].filter((s) => s && s !== '—').join('/');
  emitSiteVisitorEvent(
    'signup_progress',
    visitor,
    clean.completed
      ? `Cadastro concluído! ${who}${place ? ` (${place})` : ''} criou novo tenant!`
      : `Cadastro em andamento (${clean.progressPercent}%): ${who}${clean.email ? ` · ${clean.email}` : ''}${place ? ` (${place})` : ''}.`,
    nowIso,
  );
  return { ok: true, visitor };
}

export function getSiteAnalyticsSummary(): SiteAnalyticsSummary {
  return computeSiteAnalyticsSummary(analyticsState.visitors, analyticsState.sessions);
}

export function listRecentSiteVisitors(limit = 50): SiteVisitorRecord[] {
  return analyticsState.visitors.slice(0, Math.max(1, Math.min(200, limit)));
}

export function resetSiteAnalyticsData(): SiteAnalyticsSummary {
  analyticsState.visitors = [];
  analyticsState.sessions = [];
  schedulePersistAnalytics();
  return computeSiteAnalyticsSummary([], []);
}

export function deleteSiteAnalyticsVisitors(visitorIds: string[]): {
  removedCount: number;
  summary: SiteAnalyticsSummary;
} {
  const targetSet = new Set(visitorIds);
  const beforeCount = analyticsState.visitors.length;
  analyticsState.visitors = analyticsState.visitors.filter((v) => !targetSet.has(v.visitorId));
  analyticsState.sessions = analyticsState.sessions.filter((s) => !targetSet.has(s.visitorId));
  const removedCount = beforeCount - analyticsState.visitors.length;
  if (removedCount > 0) {
    schedulePersistAnalytics();
  }
  return {
    removedCount,
    summary: computeSiteAnalyticsSummary(analyticsState.visitors, analyticsState.sessions),
  };
}

export function getLgpdBannerConfig(): LgpdBannerConfig {
  return analyticsState.lgpdBannerConfig ?? DEFAULT_LGPD_BANNER_CONFIG;
}

export function updateLgpdBannerConfig(
  patch: unknown,
): { valid: true; config: LgpdBannerConfig } | { valid: false; error: string } {
  const current = getLgpdBannerConfig();
  const check = validateLgpdBannerConfig(patch, current);
  if (!check.valid) return check;
  analyticsState.lgpdBannerConfig = check.config;
  schedulePersistAnalytics();
  return check;
}

export function resetLgpdBannerConfig(): LgpdBannerConfig {
  analyticsState.lgpdBannerConfig = {
    ...DEFAULT_LGPD_BANNER_CONFIG,
    updatedAt: new Date().toISOString(),
  };
  schedulePersistAnalytics();
  return analyticsState.lgpdBannerConfig;
}
