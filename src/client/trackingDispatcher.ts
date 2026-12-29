import {
  isValidGa4MeasurementId,
  isValidGtmContainerId,
  isValidMetaPixelId,
  mapToGa4EventName,
  type TenantTrackingPublicConfig,
  type TrackingEventName,
} from '../shared/tenantTracking';
import { recordTenantTrackingEventApi } from './api';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
  }
}

export interface TrackingRuntimeStatus {
  activeTenantId: string | null;
  ga4Loaded: boolean;
  gtmLoaded: boolean;
  metaPixelLoaded: boolean;
  activeGa4Id: string | null;
  activeGtmId: string | null;
  activePixelId: string | null;
}

export interface DispatchTrackingEventOptions {
  pagePath?: string;
  source?: string;
  value?: number;
  currency?: string;
  force?: boolean;
  onTrackingUpdated?: (tracking: TenantTrackingPublicConfig) => void;
}

const injectedGa4Ids = new Set<string>();
const injectedGtmIds = new Set<string>();
let activeTenantId: string | null = null;
let activeConfig: TenantTrackingPublicConfig | null = null;
let lastAutoPageViewKey: string | null = null;
let memoryClientId: string | null = null;

function getOrCreateSessionClientId(): string {
  if (memoryClientId) return memoryClientId;
  if (typeof window !== 'undefined') {
    try {
      const existing = window.sessionStorage.getItem('zsp_ga4_cid');
      if (existing && /^[A-Za-z0-9._-]{4,80}$/.test(existing)) {
        memoryClientId = existing;
        return existing;
      }
      const next = `${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 10)}`;
      window.sessionStorage.setItem('zsp_ga4_cid', next);
      memoryClientId = next;
      return next;
    } catch {
      // Fallback to in-memory ID if sessionStorage is unavailable
    }
  }
  memoryClientId = `${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 10)}`;
  return memoryClientId;
}

function ensureGtagStub(): void {
  if (typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag(..._args: unknown[]) {
      // Standard gtag.js queue signature pushes arguments array/object to dataLayer
      window.dataLayer?.push(arguments);
    };
    window.gtag('js', new Date());
  }
}

function injectExternalScript(idAttr: string, src: string): boolean {
  if (typeof document === 'undefined') return false;
  if (document.getElementById(idAttr)) return true;
  const script = document.createElement('script');
  script.id = idAttr;
  script.async = true;
  script.src = src;
  script.crossOrigin = 'anonymous';
  document.head.appendChild(script);
  return true;
}

export function ensureTenantTrackingLoaded(
  config: TenantTrackingPublicConfig | null | undefined,
  tenantId: string | null | undefined,
): TrackingRuntimeStatus {
  activeTenantId = tenantId ?? null;
  activeConfig = config ?? null;

  if (typeof window === 'undefined' || !config) {
    return getTrackingRuntimeStatus();
  }

  // GA4 runtime snippet (strict regex allowlist before injecting official Google script)
  if (config.ga4.enabled && isValidGa4MeasurementId(config.ga4.measurementId)) {
    const ga4Id = config.ga4.measurementId.trim().toUpperCase();
    ensureGtagStub();
    const domId = `zsp-ga4-${ga4Id}`;
    if (!injectedGa4Ids.has(ga4Id)) {
      injectExternalScript(
        domId,
        `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4Id)}`,
      );
      window.gtag?.('config', ga4Id, {
        send_page_view: false,
        ...(tenantId ? { tenant_id: tenantId.slice(0, 64) } : {}),
      });
      injectedGa4Ids.add(ga4Id);
    }
  }

  // GTM runtime container (strict regex allowlist)
  if (config.gtm.enabled && isValidGtmContainerId(config.gtm.containerId)) {
    const gtmId = config.gtm.containerId.trim().toUpperCase();
    window.dataLayer = window.dataLayer || [];
    const domId = `zsp-gtm-${gtmId}`;
    if (!injectedGtmIds.has(gtmId)) {
      window.dataLayer.push({
        'gtm.start': Date.now(),
        event: 'gtm.js',
        ...(tenantId ? { tenant_id: tenantId.slice(0, 64) } : {}),
      });
      injectExternalScript(
        domId,
        `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmId)}`,
      );
      injectedGtmIds.add(gtmId);
    }
  }

  return getTrackingRuntimeStatus();
}

export function getTrackingRuntimeStatus(): TrackingRuntimeStatus {
  const ga4Id =
    activeConfig?.ga4.enabled && isValidGa4MeasurementId(activeConfig.ga4.measurementId)
      ? activeConfig.ga4.measurementId.trim().toUpperCase()
      : null;
  const gtmId =
    activeConfig?.gtm.enabled && isValidGtmContainerId(activeConfig.gtm.containerId)
      ? activeConfig.gtm.containerId.trim().toUpperCase()
      : null;
  const pixelId =
    activeConfig?.metaPixel.enabled && isValidMetaPixelId(activeConfig.metaPixel.pixelId)
      ? activeConfig.metaPixel.pixelId.trim()
      : null;

  return {
    activeTenantId,
    ga4Loaded: Boolean(ga4Id && injectedGa4Ids.has(ga4Id)),
    gtmLoaded: Boolean(gtmId && injectedGtmIds.has(gtmId)),
    metaPixelLoaded: Boolean(pixelId && typeof window !== 'undefined' && typeof window.fbq === 'function'),
    activeGa4Id: ga4Id,
    activeGtmId: gtmId,
    activePixelId: pixelId,
  };
}

export async function dispatchTenantTrackingEvent(
  eventName: TrackingEventName,
  options: DispatchTrackingEventOptions = {},
): Promise<{
  dispatchedToGtag: boolean;
  dispatchedToDataLayer: boolean;
  dispatchedToServer: boolean;
  ga4MpDelivered: boolean;
  tracking?: TenantTrackingPublicConfig;
}> {
  const cfg = activeConfig;
  const isAllowed = options.force || !cfg || cfg.events.includes(eventName);
  if (!isAllowed) {
    return {
      dispatchedToGtag: false,
      dispatchedToDataLayer: false,
      dispatchedToServer: false,
      ga4MpDelivered: false,
    };
  }

  const ga4EventName = mapToGa4EventName(eventName);
  const pagePath =
    options.pagePath ||
    (typeof window !== 'undefined' ? window.location.pathname : '/');
  const currency = options.currency || 'BRL';
  const clientId = getOrCreateSessionClientId();

  let dispatchedToGtag = false;
  let dispatchedToDataLayer = false;

  // 1) Client-side GA4 gtag event
  if (
    typeof window !== 'undefined' &&
    cfg?.ga4.enabled &&
    isValidGa4MeasurementId(cfg.ga4.measurementId)
  ) {
    const ga4Id = cfg.ga4.measurementId.trim().toUpperCase();
    ensureGtagStub();
    const gaParams: Record<string, string | number> = {
      send_to: ga4Id,
      page_path: pagePath,
      ...(activeTenantId ? { tenant_id: activeTenantId.slice(0, 64) } : {}),
      ...(options.source ? { source: options.source } : {}),
      ...(options.value !== undefined && Number.isFinite(options.value)
        ? { value: options.value, currency }
        : {}),
    };
    window.gtag?.('event', ga4EventName, gaParams);
    dispatchedToGtag = true;
  }

  // 2) Structured GTM dataLayer push
  if (
    typeof window !== 'undefined' &&
    cfg?.gtm.enabled &&
    cfg.gtm.dataLayerEventsEnabled &&
    isValidGtmContainerId(cfg.gtm.containerId)
  ) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event: eventName,
      ga4_event: ga4EventName,
      page_path: pagePath,
      ...(activeTenantId ? { tenant_id: activeTenantId.slice(0, 64) } : {}),
      ...(options.source ? { source: options.source } : {}),
      ...(options.value !== undefined && Number.isFinite(options.value)
        ? { value: options.value, currency }
        : {}),
    });
    dispatchedToDataLayer = true;
  }

  // 3) Meta Pixel browser hook (if initialized on page)
  if (
    typeof window !== 'undefined' &&
    cfg?.metaPixel.enabled &&
    isValidMetaPixelId(cfg.metaPixel.pixelId) &&
    typeof window.fbq === 'function'
  ) {
    if (options.value !== undefined && Number.isFinite(options.value)) {
      window.fbq('track', eventName, { value: options.value, currency });
    } else {
      window.fbq('track', eventName);
    }
  }

  // 4) Persist & optionally forward via GA4 Measurement Protocol on server
  let dispatchedToServer = false;
  let ga4MpDelivered = false;
  let updatedTracking: TenantTrackingPublicConfig | undefined;

  try {
    const res = await recordTenantTrackingEventApi({
      eventName,
      pagePath,
      source: options.source,
      ...(options.value !== undefined && Number.isFinite(options.value)
        ? { value: options.value, currency }
        : {}),
      clientId,
    });
    dispatchedToServer = true;
    ga4MpDelivered = Boolean(res.ga4MpDelivered);
    updatedTracking = res.tracking;
    if (res.tracking && activeTenantId) {
      activeConfig = activeConfig
        ? {
            ...activeConfig,
            eventCounts: res.tracking.eventCounts,
            conversionValueTotal: res.tracking.conversionValueTotal,
            recentEvents: res.tracking.recentEvents,
            dailyMetrics: res.tracking.dailyMetrics,
            lastEventAt: res.tracking.lastEventAt,
            updatedAt: res.tracking.updatedAt,
          }
        : res.tracking;
      options.onTrackingUpdated?.(res.tracking);
    }
  } catch {
    // Non-blocking: tracking must never disrupt operational UI flows
  }

  return {
    dispatchedToGtag,
    dispatchedToDataLayer,
    dispatchedToServer,
    ga4MpDelivered,
    tracking: updatedTracking,
  };
}

export function dispatchAutoPageView(
  tenantId: string | null | undefined,
  pagePath: string,
  onTrackingUpdated?: (tracking: TenantTrackingPublicConfig) => void,
): void {
  if (!tenantId || !activeConfig) return;
  const cleanPath = pagePath.split('?')[0]?.split('#')[0] || '/';
  const key = `${tenantId}:${cleanPath}`;
  if (lastAutoPageViewKey === key) return;
  lastAutoPageViewKey = key;

  void dispatchTenantTrackingEvent('PageView', {
    pagePath: cleanPath,
    source: 'tenant_app',
    onTrackingUpdated,
  });
}

export function resetAutoPageViewGuard(): void {
  lastAutoPageViewKey = null;
}
