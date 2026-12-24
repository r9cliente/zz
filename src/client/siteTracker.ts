import { useEffect, useState } from 'react';
import type {
  AnalyticsCollectPayload,
  CookieConsentStatus,
} from '../shared/siteAnalytics';
import type { LgpdConsentPreferences } from '../shared/lgpdBanner';
import { auth } from './firebase';

const VISITOR_COOKIE_NAME = 'zsp_vid';
const VISITS_COOKIE_NAME = 'zsp_visits';
const CONSENT_COOKIE_NAME = 'zsp_consent';
const CONSENT_PREFS_COOKIE_NAME = 'zsp_consent_prefs';

const SECTION_LABELS: Record<string, string> = {
  home: 'Hero & Tour do App',
  'how-to-connect': 'Configure em 5 Passos + API Oficial',
  'api-oficial': 'QR Code vs API Oficial WhatsApp',
  'video-section': 'Vídeos Demonstrativos',
  'mcp-section': 'Claude & MCP',
  'calendar-section': 'Google Calendar',
  'control-followup': 'Modo IA, Manual & Follow-up',
  'iniciar-tenant': 'Escolha seu Segmento & Cadastro',
  testimonials: 'Depoimentos de Clientes',
  pricing: 'Planos e Preços',
  faq: 'Perguntas Frequentes (FAQ)',
  'advogados-hero': 'Hero Advogados (OAB)',
  advogados: 'Triagem Jurídica & Simulador de Honorários',
  'dentistas-hero': 'Hero Dentistas (CRO)',
  dentistas: 'Recepção Odontológica & Simulador de Agenda',
  'medicos-hero': 'Hero Médicos (CFM)',
  medicos: 'Recepção Médica & Simulador de Consultas',
  'contadores-hero': 'Hero Contadores (CFC)',
  contadores: 'Atendimento Contábil & Simulador de Honorários',
  'imobiliarias-hero': 'Hero Imobiliárias (CRECI)',
  imobiliarias: 'SDR Imobiliário & Simulador de Visitas',
  'estetica-hero': 'Hero Estética (ANVISA)',
  estetica: 'Consultora Estética & Simulador de Protocolos',
  'ecommerce-hero': 'Hero Flagship E-commerce',
  'ecommerce-conversas': 'Simulador WhatsApp Commerce (4 Fluxos)',
  'ecommerce-vitrine': 'Vitrine Interativa & Checkout PIX Demo',
  'ecommerce-roi': 'Calculadora de Carrinho Abandonado & GMV',
  'ecommerce-integracoes': 'Integrações Nativas E-commerce',
  'ecommerce-busca-foto': 'Busca Visual por Foto com IA & OCR',
  'ecommerce-addons': 'Add-ons E-commerce: Estoque Externo, Similares & Sob Encomenda',
  'ecommerce-signup': 'Cadastro Exclusivo E-commerce',
  'ecommerce-pricing': 'Planos E-commerce',
  'niche-signup': 'Cadastro Exclusivo do Nicho',
  'niche-pricing': 'Planos do Nicho',
};

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function writeCookie(name: string, value: string, days = 180): void {
  if (typeof document === 'undefined') return;
  const maxAge = Math.round(days * 86400);
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAge}; SameSite=Lax`;
}

function getAllSafeCookieNames(): string[] {
  if (typeof document === 'undefined' || !document.cookie) return [];
  return document.cookie
    .split(';')
    .map((part) => part.split('=')[0]?.trim() ?? '')
    .filter(Boolean)
    .slice(0, 25);
}

function detectGpuRenderer(): string {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl') ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) return 'WebGL indisponível';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const renderer = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      if (typeof renderer === 'string' && renderer.trim()) {
        return renderer.trim().slice(0, 110);
      }
    }
    const vendor = gl.getParameter(gl.RENDERER);
    return typeof vendor === 'string' && vendor.trim() ? vendor.trim().slice(0, 110) : 'WebGL Padrão';
  } catch {
    return 'Não detectado';
  }
}

function getOrCreateVisitorId(): { visitorId: string; isNewVisit: boolean } {
  let vid = readCookie(VISITOR_COOKIE_NAME);
  if (!vid) {
    vid = `vis-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    writeCookie(VISITOR_COOKIE_NAME, vid, 365);
  }
  const sessionKey = 'zsp_visit_counted';
  let isNewVisit = false;
  try {
    if (!window.sessionStorage.getItem(sessionKey)) {
      window.sessionStorage.setItem(sessionKey, '1');
      isNewVisit = true;
      const prevVisits = Number(readCookie(VISITS_COOKIE_NAME) ?? '0') || 0;
      writeCookie(VISITS_COOKIE_NAME, String(prevVisits + 1), 365);
    }
  } catch {
    isNewVisit = true;
  }
  return { visitorId: vid, isNewVisit };
}

export function getOrCreateSiteVisitorId(): string {
  if (typeof window === 'undefined') return 'vis-ssr';
  return getOrCreateVisitorId().visitorId;
}

export function getSavedCookieConsent(): CookieConsentStatus {
  const saved = readCookie(CONSENT_COOKIE_NAME);
  if (saved === 'aceito' || saved === 'essenciais') return saved;
  return 'pendente';
}

export function getSavedConsentPreferences(): LgpdConsentPreferences | null {
  const raw = readCookie(CONSENT_PREFS_COOKIE_NAME);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<LgpdConsentPreferences>;
    return {
      essential: true,
      analytics: Boolean(parsed.analytics),
      marketing: Boolean(parsed.marketing),
      personalization: Boolean(parsed.personalization),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
    };
  } catch {
    return null;
  }
}

export function saveCookieConsent(
  status: CookieConsentStatus,
  expirationDays = 180,
  prefs?: LgpdConsentPreferences,
): void {
  const days = Math.max(7, Math.min(365, Math.round(expirationDays || 180)));
  writeCookie(CONSENT_COOKIE_NAME, status, days);
  const resolvedPrefs: LgpdConsentPreferences = prefs ?? {
    essential: true,
    analytics: status === 'aceito',
    marketing: status === 'aceito',
    personalization: status === 'aceito',
    updatedAt: new Date().toISOString(),
  };
  writeCookie(
    CONSENT_PREFS_COOKIE_NAME,
    JSON.stringify({
      essential: true,
      analytics: resolvedPrefs.analytics,
      marketing: resolvedPrefs.marketing,
      personalization: resolvedPrefs.personalization,
      updatedAt: resolvedPrefs.updatedAt ?? new Date().toISOString(),
    }),
    days,
  );
}

function slugifyButtonId(text: string): string {
  const slug = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'cta-btn';
}

export interface DedicatedCtaTrackInput {
  buttonId: string;
  label: string;
  sectionId: string;
  pagePath?: string;
  eventName?: string;
  source?: string;
  mascotKind?: string;
  gesture?: string;
  clickedAt?: string;
}

const ACTIVE_SESSION_KEY = 'zsp_active_session_id';

function getOrCreateActiveSessionId(): string {
  if (typeof window === 'undefined') return 'ses-ssr';
  try {
    const existing = window.sessionStorage.getItem(ACTIVE_SESSION_KEY);
    if (existing) return existing;
    const next = `ses-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    window.sessionStorage.setItem(ACTIVE_SESSION_KEY, next);
    return next;
  } catch {
    return `ses-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }
}

/**
 * Dedicated, immediate event tracker for high-intent CTA interactions (both
 * direct clicks and mascot-drag arrivals). Sends directly to /api/analytics/collect
 * so Super Admin site analytics reflects the interaction in real time without
 * waiting for the periodic heartbeat.
 */
export async function trackDedicatedCtaEvent(input: DedicatedCtaTrackInput): Promise<void> {
  if (typeof window === 'undefined') return;
  const { visitorId } = getOrCreateVisitorId();
  const sessionId = getOrCreateActiveSessionId();
  const clickedAt = input.clickedAt ?? new Date().toISOString();
  const pagePath = input.pagePath || window.location.pathname || '/';

  // Dispatch a structured browser event for decoupled listeners
  try {
    window.dispatchEvent(
      new CustomEvent('zapsaas:cta_tracked', {
        detail: {
          ...input,
          visitorId,
          sessionId,
          pagePath,
          clickedAt,
        },
      }),
    );
  } catch {
    // ignore CustomEvent errors in restricted environments
  }

  const payload: AnalyticsCollectPayload = {
    visitorId,
    sessionId,
    isNewVisit: false,
    pagePath,
    referrer: document.referrer || 'Direto',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo',
    language: navigator.language || 'pt-BR',
    platform: navigator.platform || '',
    viewportWidth: window.innerWidth ?? 0,
    viewportHeight: window.innerHeight ?? 0,
    cookiesEnabled: navigator.cookieEnabled,
    consentStatus: getSavedCookieConsent(),
    cookieNames: getAllSafeCookieNames(),
    clicks: [
      {
        buttonId: input.buttonId,
        label: input.label,
        sectionId: input.sectionId,
        clickedAt,
      },
    ],
  };

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const currentUser = auth.currentUser;
    if (currentUser) {
      const token = await currentUser.getIdToken().catch(() => null);
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    await fetch('/api/analytics/collect', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      keepalive: true,
    });
  } catch {
    // telemetry is best-effort and never blocks onboarding UI
  }
}

export function useSiteAnalyticsTracker(pagePath: string, enabled = true) {
  const [consent, setConsent] = useState<CookieConsentStatus>(() => getSavedCookieConsent());
  const [consentPreferences, setConsentPreferences] = useState<LgpdConsentPreferences | null>(() =>
    getSavedConsentPreferences(),
  );

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    const { visitorId, isNewVisit } = getOrCreateVisitorId();
    const sessionId = getOrCreateActiveSessionId();
    const startedAtMs = Date.now();
    let maxScrollDepthPercent = 10;
    let visitIncrementSent = false;

    const sectionStats = new Map<
      string,
      { sectionId: string; label: string; views: number; dwellSec: number; visibleSince: number | null }
    >();
    const pendingClicks: Array<{
      buttonId: string;
      label: string;
      sectionId: string;
      clickedAt: string;
    }> = [];

    const gpuRenderer = detectGpuRenderer();
    const params = new URLSearchParams(window.location.search);
    const utmSource = params.get('utm_source') ?? '';
    const utmMedium = params.get('utm_medium') ?? '';
    const utmCampaign = params.get('utm_campaign') ?? '';

    const updateScrollDepth = () => {
      const doc = document.documentElement;
      const scrollTop = window.scrollY || doc.scrollTop || 0;
      const scrollable = Math.max(1, doc.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(10, Math.round(((scrollTop + window.innerHeight) / Math.max(1, doc.scrollHeight)) * 100)));
      if (scrollTop >= 0 && scrollable > 0 && pct > maxScrollDepthPercent) {
        maxScrollDepthPercent = pct;
      }
    };

    const flushVisibleSections = () => {
      const now = Date.now();
      for (const entry of sectionStats.values()) {
        if (entry.visibleSince !== null) {
          const delta = Math.max(0, Math.round((now - entry.visibleSince) / 1000));
          entry.dwellSec += delta;
          entry.visibleSince = now;
        }
      }
    };

    const buildPayload = (): AnalyticsCollectPayload => {
      flushVisibleSections();
      updateScrollDepth();
      const nav = navigator as Navigator & {
        deviceMemory?: number;
        connection?: { effectiveType?: string };
      };
      let localStorageCount = 0;
      try {
        localStorageCount = window.localStorage.length;
      } catch {
        localStorageCount = 0;
      }

      const payload: AnalyticsCollectPayload = {
        visitorId,
        sessionId,
        isNewVisit: isNewVisit && !visitIncrementSent,
        pagePath,
        referrer: document.referrer || 'Direto',
        utmSource,
        utmMedium,
        utmCampaign,
        durationSec: Math.max(1, Math.round((Date.now() - startedAtMs) / 1000)),
        maxScrollDepthPercent,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo',
        language: navigator.language || 'pt-BR',
        platform: navigator.platform || '',
        cpuCores: typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : null,
        deviceMemoryGB: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
        screenWidth: window.screen?.width ?? 0,
        screenHeight: window.screen?.height ?? 0,
        viewportWidth: window.innerWidth ?? 0,
        viewportHeight: window.innerHeight ?? 0,
        pixelRatio: window.devicePixelRatio ?? 1,
        touchPoints: navigator.maxTouchPoints ?? 0,
        gpuRenderer,
        connectionType: nav.connection?.effectiveType ?? 'desconhecida',
        cookiesEnabled: navigator.cookieEnabled,
        consentStatus: getSavedCookieConsent(),
        cookieNames: getAllSafeCookieNames(),
        localStorageKeysCount: localStorageCount,
        sections: Array.from(sectionStats.values()).map((s) => ({
          sectionId: s.sectionId,
          label: s.label,
          views: s.views,
          dwellSec: s.dwellSec,
        })),
        clicks: pendingClicks.splice(0, 50),
      };
      visitIncrementSent = true;
      return payload;
    };

    const sendPayload = async (useBeacon = false) => {
      const payload = buildPayload();
      const bodyStr = JSON.stringify(payload);
      if (useBeacon && typeof navigator.sendBeacon === 'function') {
        const blob = new Blob([bodyStr], { type: 'application/json' });
        navigator.sendBeacon('/api/analytics/collect', blob);
        return;
      }
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        const currentUser = auth.currentUser;
        if (currentUser) {
          const token = await currentUser.getIdToken().catch(() => null);
          if (token) headers.Authorization = `Bearer ${token}`;
        }
        await fetch('/api/analytics/collect', {
          method: 'POST',
          headers,
          body: bodyStr,
          keepalive: true,
        });
      } catch {
        // telemetry is best-effort and must never interrupt user flow
      }
    };

    // Observe all sections with an id attribute
    const sections = Array.from(document.querySelectorAll<HTMLElement>('main section[id], section[id]'));
    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const now = Date.now();
          for (const entry of entries) {
            const el = entry.target as HTMLElement;
            const secId = el.id;
            if (!secId) continue;
            const label =
              el.dataset.trackSection ||
              SECTION_LABELS[secId] ||
              el.getAttribute('aria-label') ||
              secId;
            let rec = sectionStats.get(secId);
            if (!rec) {
              rec = { sectionId: secId, label, views: 0, dwellSec: 0, visibleSince: null };
              sectionStats.set(secId, rec);
            }
            if (entry.isIntersecting) {
              if (rec.visibleSince === null) {
                rec.views += 1;
                rec.visibleSince = now;
              }
            } else if (rec.visibleSince !== null) {
              rec.dwellSec += Math.max(0, Math.round((now - rec.visibleSince) / 1000));
              rec.visibleSince = null;
            }
          }
        },
        { threshold: 0.25 },
      );
      sections.forEach((sec) => observer?.observe(sec));
    }

    // Track clicks on buttons and links (skipping elements with dedicated CTA trackers to prevent double-counting)
    const onClick = (ev: MouseEvent) => {
      const target = ev.target as HTMLElement | null;
      const clickable = target?.closest<HTMLElement>('button, a');
      if (!clickable) return;
      if (clickable.dataset.dedicatedTrack === 'true') return;
      const label = (
        clickable.dataset.trackCta ||
        clickable.getAttribute('aria-label') ||
        clickable.textContent ||
        ''
      )
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 80);
      if (!label) return;
      const sectionEl = clickable.closest<HTMLElement>('section[id]');
      const sectionId = sectionEl?.id || 'header';
      const buttonId = clickable.dataset.trackId || slugifyButtonId(`${sectionId}-${label}`);
      pendingClicks.push({
        buttonId,
        label,
        sectionId,
        clickedAt: new Date().toISOString(),
      });
      if (pendingClicks.length >= 2) {
        void sendPayload(false);
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void sendPayload(true);
      }
    };
    const onPageHide = () => {
      void sendPayload(true);
    };

    window.addEventListener('scroll', updateScrollDepth, { passive: true });
    document.addEventListener('click', onClick, true);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);

    // Initial ping after short settle + periodic heartbeat every 15s
    const initialTimer = window.setTimeout(() => {
      void sendPayload(false);
    }, 1400);
    const heartbeat = window.setInterval(() => {
      void sendPayload(false);
    }, 15000);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(heartbeat);
      window.removeEventListener('scroll', updateScrollDepth);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      observer?.disconnect();
      void sendPayload(true);
    };
  }, [pagePath, enabled]);

  const updateConsent = (
    next: CookieConsentStatus,
    prefs?: LgpdConsentPreferences,
    expirationDays = 180,
  ) => {
    const resolvedPrefs: LgpdConsentPreferences = prefs ?? {
      essential: true,
      analytics: next === 'aceito',
      marketing: next === 'aceito',
      personalization: next === 'aceito',
      updatedAt: new Date().toISOString(),
    };
    saveCookieConsent(next, expirationDays, resolvedPrefs);
    setConsent(next);
    setConsentPreferences(resolvedPrefs);
  };

  return { consent, consentPreferences, updateConsent };
}
