import type { TenantRecord } from './tenants';

export const TRACKING_EVENT_NAMES = [
  'PageView',
  'Lead',
  'Contact',
  'InitiateCheckout',
  'Purchase',
  'Schedule',
] as const;

export type TrackingEventName = (typeof TRACKING_EVENT_NAMES)[number];

export const GA4_EVENT_NAME_MAP: Record<TrackingEventName, string> = {
  PageView: 'page_view',
  Lead: 'generate_lead',
  Contact: 'contact',
  InitiateCheckout: 'begin_checkout',
  Purchase: 'purchase',
  Schedule: 'schedule',
};

export const CONVERSION_EVENT_NAMES: ReadonlySet<TrackingEventName> = new Set<TrackingEventName>([
  'Lead',
  'Contact',
  'InitiateCheckout',
  'Purchase',
  'Schedule',
]);

export interface TenantTrackingEventRecord {
  id: string;
  tenantId: string;
  companyName?: string;
  eventName: TrackingEventName;
  ga4EventName: string;
  pagePath?: string;
  source?: string;
  value?: number;
  currency?: string;
  deliveredToGa4Mp: boolean;
  timestamp: string;
}

export interface TenantTrackingDailyBucket {
  date: string; // YYYY-MM-DD
  pageViews: number;
  conversions: number;
  revenue: number;
}

export interface SanitizedTrackingEventInput {
  eventName: TrackingEventName;
  pagePath?: string;
  source?: string;
  value?: number;
  currency: string;
  clientId?: string;
}

export const RETARGETING_LOOKBACK_OPTIONS = [7, 14, 30, 60, 90, 180] as const;
export type RetargetingLookbackDays = (typeof RETARGETING_LOOKBACK_OPTIONS)[number];

export interface TenantRetargetingConfig {
  lookbackDays: RetargetingLookbackDays;
  highIntentEvents: TrackingEventName[];
  excludeConverters: boolean;
  audienceTagPrefix?: string;
}

export interface TenantGa4PublicConfig {
  enabled: boolean;
  measurementId: string;
  propertyId?: string;
  streamId?: string;
  audienceId?: string;
  hasApiSecret: boolean;
  apiSecretMask?: string;
}

export interface TenantGtmPublicConfig {
  enabled: boolean;
  containerId: string;
  workspaceName?: string;
  environmentName?: string;
  serverContainerUrl?: string;
  dataLayerEventsEnabled: boolean;
}

export interface TenantMetaPixelPublicConfig {
  enabled: boolean;
  pixelId: string;
  adAccountId?: string;
  customAudienceId?: string;
  catalogId?: string;
  testEventCode?: string;
  advancedMatchingEnabled: boolean;
  hasCapiToken: boolean;
  capiTokenMask?: string;
}

export interface TenantTrackingPublicConfig {
  ga4: TenantGa4PublicConfig;
  gtm: TenantGtmPublicConfig;
  metaPixel: TenantMetaPixelPublicConfig;
  retargeting: TenantRetargetingConfig;
  events: TrackingEventName[];
  eventCounts: Partial<Record<TrackingEventName, number>>;
  conversionValueTotal?: number;
  recentEvents?: TenantTrackingEventRecord[];
  dailyMetrics?: TenantTrackingDailyBucket[];
  lastEventAt?: string;
  updatedAt: string;
}

export interface TenantTrackingSecrets {
  ga4ApiSecret?: string;
  metaCapiToken?: string;
}

export interface TenantTrackingUpdateInput {
  ga4?: {
    enabled?: boolean;
    measurementId?: string;
    propertyId?: string;
    streamId?: string;
    audienceId?: string;
    apiSecret?: string;
    clearApiSecret?: boolean;
  };
  gtm?: {
    enabled?: boolean;
    containerId?: string;
    workspaceName?: string;
    environmentName?: string;
    serverContainerUrl?: string;
    dataLayerEventsEnabled?: boolean;
  };
  metaPixel?: {
    enabled?: boolean;
    pixelId?: string;
    adAccountId?: string;
    customAudienceId?: string;
    catalogId?: string;
    testEventCode?: string;
    advancedMatchingEnabled?: boolean;
    capiToken?: string;
    clearCapiToken?: boolean;
  };
  retargeting?: {
    lookbackDays?: RetargetingLookbackDays;
    highIntentEvents?: TrackingEventName[];
    excludeConverters?: boolean;
    audienceTagPrefix?: string;
  };
  events?: TrackingEventName[];
}

export interface RetargetingAudienceSpec {
  id: string;
  name: string;
  objective: 'retargeting_geral' | 'alta_intencao' | 'recuperacao_checkout' | 'lookalike_seed';
  lookbackDays: RetargetingLookbackDays;
  includedEvents: TrackingEventName[];
  excludedEvents: TrackingEventName[];
  matchedEventsCount: number;
  metaRuleSummary: string;
  ga4ConditionSummary: string;
  recommendedPlatforms: Array<'meta_ads' | 'google_ads'>;
}

export interface TenantRetargetingBlueprint {
  tenantId: string;
  companyName: string;
  generatedAt: string;
  identifiers: {
    ga4MeasurementId: string | null;
    ga4PropertyId: string | null;
    ga4AudienceId: string | null;
    gtmContainerId: string | null;
    gtmServerContainerUrl: string | null;
    metaPixelId: string | null;
    metaAdAccountId: string | null;
    metaCustomAudienceId: string | null;
    metaCatalogId: string | null;
  };
  retargeting: TenantRetargetingConfig;
  audiences: RetargetingAudienceSpec[];
}

export interface TenantTrackingReadiness {
  hasGa4: boolean;
  hasGtm: boolean;
  hasMetaPixel: boolean;
  hasServerCapi: boolean;
  hasGa4Server: boolean;
  activeCount: number;
  totalCount: number;
  percent: number;
  totalEventsTracked: number;
  pageViews: number;
  conversions: number;
  conversionRate: number;
  conversionValueTotal: number;
}

export interface SuperCrmTenantTrackingRow {
  tenantId: string;
  companyName: string;
  slug: string;
  nicheId: string;
  tracking: TenantTrackingPublicConfig;
  readiness: TenantTrackingReadiness;
}

export interface SuperCrmTrackingSnapshot {
  summary: {
    totalTenants: number;
    tenantsWithGa4: number;
    tenantsWithGtm: number;
    tenantsWithMetaPixel: number;
    tenantsFullyConfigured: number;
    tenantsWithServerSide: number;
    totalEventsTracked: number;
    totalPageViews: number;
    totalConversions: number;
    overallConversionRate: number;
    totalConversionValue: number;
    ga4MpDeliveredCount: number;
  };
  dailySeries: TenantTrackingDailyBucket[];
  recentEvents: TenantTrackingEventRecord[];
  rows: SuperCrmTenantTrackingRow[];
}

const GA4_MEASUREMENT_REGEX = /^G-[A-Z0-9]{6,14}$/;
const GTM_CONTAINER_REGEX = /^GTM-[A-Z0-9]{5,12}$/;
const META_PIXEL_REGEX = /^\d{10,20}$/;
const NUMERIC_ID_REGEX = /^\d{5,20}$/;
const EXTENDED_NUMERIC_ID_REGEX = /^\d{6,25}$/;
const AUDIENCE_ID_REGEX = /^[A-Za-z0-9_-]{3,40}$/;
const AUDIENCE_PREFIX_REGEX = /^[a-z0-9_-]{2,40}$/;
const META_AD_ACCOUNT_REGEX = /^(?:act_)?\d{6,20}$/;
const TEST_CODE_REGEX = /^[A-Za-z0-9_-]{3,32}$/;
const VALID_LOOKBACK_DAYS = new Set<number>(RETARGETING_LOOKBACK_OPTIONS);

const VALID_EVENTS = new Set<string>(TRACKING_EVENT_NAMES);

function isSafeHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname) && parsed.hostname.includes('.');
  } catch {
    return false;
  }
}

export function isValidGa4MeasurementId(value: string): boolean {
  return GA4_MEASUREMENT_REGEX.test(value.trim().toUpperCase());
}

export function isValidGtmContainerId(value: string): boolean {
  return GTM_CONTAINER_REGEX.test(value.trim().toUpperCase());
}

export function isValidMetaPixelId(value: string): boolean {
  return META_PIXEL_REGEX.test(value.trim());
}

export function maskTrackingSecret(raw: string): string {
  const clean = raw.trim();
  if (!clean) return '';
  if (clean.length <= 6) return '••••••';
  return `${clean.slice(0, 3)}••••${clean.slice(-3)}`;
}

export function createDefaultTenantTrackingConfig(): TenantTrackingPublicConfig {
  return {
    ga4: {
      enabled: false,
      measurementId: '',
      hasApiSecret: false,
    },
    gtm: {
      enabled: false,
      containerId: '',
      dataLayerEventsEnabled: true,
    },
    metaPixel: {
      enabled: false,
      pixelId: '',
      advancedMatchingEnabled: true,
      hasCapiToken: false,
    },
    retargeting: {
      lookbackDays: 30,
      highIntentEvents: ['Lead', 'InitiateCheckout', 'Purchase'],
      excludeConverters: true,
    },
    events: ['PageView', 'Lead', 'Contact', 'Purchase'],
    eventCounts: {},
    conversionValueTotal: 0,
    recentEvents: [],
    dailyMetrics: [],
    updatedAt: '',
  };
}

const SOURCE_TOKEN_REGEX = /^[A-Za-z0-9._:-]{1,64}$/;
const CURRENCY_REGEX = /^[A-Z]{3}$/;
const CLIENT_ID_REGEX = /^[A-Za-z0-9._-]{4,80}$/;

export function mapToGa4EventName(eventName: TrackingEventName): string {
  return GA4_EVENT_NAME_MAP[eventName] ?? eventName.toLowerCase();
}

export function isConversionTrackingEvent(eventName: TrackingEventName): boolean {
  return CONVERSION_EVENT_NAMES.has(eventName);
}

function sanitizePagePath(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().split('?')[0]?.split('#')[0]?.trim() ?? '';
  if (!trimmed) return undefined;
  const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return normalized.slice(0, 160).replace(/[\r\n\t<>]/g, '');
}

export function sanitizeTrackingEventPayload(
  raw: unknown,
): { ok: true; event: SanitizedTrackingEventInput } | { ok: false; error: string } {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const eventName = input.eventName;
  if (typeof eventName !== 'string' || !VALID_EVENTS.has(eventName)) {
    return { ok: false, error: 'Evento de rastreamento inválido.' };
  }

  const pagePath = sanitizePagePath(input.pagePath);
  const rawSource = typeof input.source === 'string' ? input.source.trim() : '';
  const source = rawSource && SOURCE_TOKEN_REGEX.test(rawSource) ? rawSource : undefined;

  let value: number | undefined;
  if (input.value !== undefined && input.value !== null && input.value !== '') {
    const num = Number(input.value);
    if (!Number.isFinite(num) || num < 0 || num > 100_000_000) {
      return { ok: false, error: 'Valor de conversão inválido.' };
    }
    value = Math.round(num * 100) / 100;
  }

  const rawCurrency =
    typeof input.currency === 'string' ? input.currency.trim().toUpperCase() : 'BRL';
  const currency = CURRENCY_REGEX.test(rawCurrency) ? rawCurrency : 'BRL';

  const rawClientId = typeof input.clientId === 'string' ? input.clientId.trim() : '';
  const clientId = rawClientId && CLIENT_ID_REGEX.test(rawClientId) ? rawClientId : undefined;

  return {
    ok: true,
    event: {
      eventName: eventName as TrackingEventName,
      ...(pagePath ? { pagePath } : {}),
      ...(source ? { source } : {}),
      ...(value !== undefined ? { value } : {}),
      currency,
      ...(clientId ? { clientId } : {}),
    },
  };
}

export function buildGa4MeasurementProtocolPayload(
  event: SanitizedTrackingEventInput,
  tenantId: string,
  fallbackClientId = 'zsp-server-event',
): {
  client_id: string;
  events: Array<{ name: string; params: Record<string, string | number> }>;
} {
  const params: Record<string, string | number> = {
    tenant_id: tenantId.slice(0, 64),
    engagement_time_msec: 1,
  };
  if (event.pagePath) params.page_location = event.pagePath;
  if (event.source) params.source = event.source;
  if (event.value !== undefined) {
    params.value = event.value;
    params.currency = event.currency;
  }
  return {
    client_id: event.clientId || fallbackClientId,
    events: [
      {
        name: mapToGa4EventName(event.eventName),
        params,
      },
    ],
  };
}

export function getLast7DayKeys(referenceIso?: string): string[] {
  const ref = referenceIso ? new Date(referenceIso) : new Date();
  const baseTime = Number.isNaN(ref.getTime()) ? Date.now() : ref.getTime();
  const days: string[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(baseTime - offset * 86_400_000);
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

export function applyTrackingEventToConfig(
  current: TenantTrackingPublicConfig | null | undefined,
  event: SanitizedTrackingEventInput,
  meta: {
    tenantId: string;
    companyName?: string;
    eventId: string;
    deliveredToGa4Mp: boolean;
    timestamp?: string;
  },
): TenantTrackingPublicConfig {
  const base = current ?? createDefaultTenantTrackingConfig();
  const timestamp = meta.timestamp ?? new Date().toISOString();
  const dateKey = timestamp.slice(0, 10);

  const nextCounts = { ...(base.eventCounts ?? {}) };
  nextCounts[event.eventName] = (typeof nextCounts[event.eventName] === 'number' ? nextCounts[event.eventName]! : 0) + 1;

  const isPurchaseOrValueEvent =
    event.value !== undefined && event.value > 0 && isConversionTrackingEvent(event.eventName);
  const addedValue = isPurchaseOrValueEvent ? event.value! : 0;
  const conversionValueTotal =
    Math.round(((base.conversionValueTotal ?? 0) + addedValue) * 100) / 100;

  // Daily 7-day rolling bucket
  const allowedDays = new Set(getLast7DayKeys(timestamp));
  const bucketMap = new Map<string, TenantTrackingDailyBucket>();
  for (const b of base.dailyMetrics ?? []) {
    if (allowedDays.has(b.date)) {
      bucketMap.set(b.date, { ...b });
    }
  }
  const existingBucket = bucketMap.get(dateKey) ?? {
    date: dateKey,
    pageViews: 0,
    conversions: 0,
    revenue: 0,
  };
  if (event.eventName === 'PageView') existingBucket.pageViews += 1;
  else if (isConversionTrackingEvent(event.eventName)) existingBucket.conversions += 1;
  if (addedValue > 0 && event.eventName === 'Purchase') {
    existingBucket.revenue = Math.round((existingBucket.revenue + addedValue) * 100) / 100;
  }
  bucketMap.set(dateKey, existingBucket);
  const dailyMetrics = getLast7DayKeys(timestamp).map(
    (date) => bucketMap.get(date) ?? { date, pageViews: 0, conversions: 0, revenue: 0 },
  );

  // Ring buffer of last 30 real events (zero PII)
  const record: TenantTrackingEventRecord = {
    id: meta.eventId,
    tenantId: meta.tenantId,
    ...(meta.companyName ? { companyName: meta.companyName } : {}),
    eventName: event.eventName,
    ga4EventName: mapToGa4EventName(event.eventName),
    ...(event.pagePath ? { pagePath: event.pagePath } : {}),
    ...(event.source ? { source: event.source } : {}),
    ...(event.value !== undefined ? { value: event.value, currency: event.currency } : {}),
    deliveredToGa4Mp: meta.deliveredToGa4Mp,
    timestamp,
  };
  const recentEvents = [record, ...(base.recentEvents ?? [])].slice(0, 30);

  return {
    ...base,
    eventCounts: nextCounts,
    conversionValueTotal,
    dailyMetrics,
    recentEvents,
    lastEventAt: timestamp,
    updatedAt: timestamp,
  };
}

export function sanitizeTenantTrackingUpdate(
  raw: unknown,
  existingPublic?: TenantTrackingPublicConfig | null,
  existingSecrets?: TenantTrackingSecrets | null,
):
  | {
      ok: true;
      publicConfig: TenantTrackingPublicConfig;
      secrets: TenantTrackingSecrets;
    }
  | { ok: false; error: string } {
  const input = (raw && typeof raw === 'object' ? raw : {}) as TenantTrackingUpdateInput;
  const base = existingPublic ?? createDefaultTenantTrackingConfig();
  const nextSecrets: TenantTrackingSecrets = { ...(existingSecrets ?? {}) };

  // GA4 validation
  const ga4Input = input.ga4 && typeof input.ga4 === 'object' ? input.ga4 : {};
  const ga4Measurement =
    typeof ga4Input.measurementId === 'string'
      ? ga4Input.measurementId.trim().toUpperCase()
      : base.ga4.measurementId;
  const ga4Enabled =
    typeof ga4Input.enabled === 'boolean' ? ga4Input.enabled : base.ga4.enabled;

  if (ga4Measurement && !isValidGa4MeasurementId(ga4Measurement)) {
    return {
      ok: false,
      error: 'ID de medição GA4 inválido. Use o formato G-XXXXXXXXXX.',
    };
  }
  if (ga4Enabled && !ga4Measurement) {
    return {
      ok: false,
      error: 'Informe o ID de medição GA4 (G-XXXXXXXXXX) para ativar o GA4.',
    };
  }

  const ga4PropertyId =
    typeof ga4Input.propertyId === 'string'
      ? ga4Input.propertyId.trim()
      : base.ga4.propertyId || '';
  if (ga4PropertyId && !NUMERIC_ID_REGEX.test(ga4PropertyId)) {
    return { ok: false, error: 'Property ID do GA4 deve conter apenas dígitos (5 a 20).' };
  }

  const ga4StreamId =
    typeof ga4Input.streamId === 'string' ? ga4Input.streamId.trim() : base.ga4.streamId || '';
  if (ga4StreamId && !NUMERIC_ID_REGEX.test(ga4StreamId)) {
    return { ok: false, error: 'Stream ID do GA4 deve conter apenas dígitos (5 a 20).' };
  }

  const ga4AudienceId =
    typeof ga4Input.audienceId === 'string'
      ? ga4Input.audienceId.trim()
      : base.ga4.audienceId || '';
  if (ga4AudienceId && !AUDIENCE_ID_REGEX.test(ga4AudienceId)) {
    return {
      ok: false,
      error: 'Audience ID do GA4 inválido. Use letras, números, hífen ou underline (3 a 40).',
    };
  }

  let apiSecretMask = base.ga4.apiSecretMask;
  if (ga4Input.clearApiSecret) {
    delete nextSecrets.ga4ApiSecret;
    apiSecretMask = undefined;
  } else if (typeof ga4Input.apiSecret === 'string' && ga4Input.apiSecret.trim()) {
    const clean = ga4Input.apiSecret.trim().slice(0, 200);
    nextSecrets.ga4ApiSecret = clean;
    apiSecretMask = maskTrackingSecret(clean);
  }

  // GTM validation
  const gtmInput = input.gtm && typeof input.gtm === 'object' ? input.gtm : {};
  const gtmContainer =
    typeof gtmInput.containerId === 'string'
      ? gtmInput.containerId.trim().toUpperCase()
      : base.gtm.containerId;
  const gtmEnabled =
    typeof gtmInput.enabled === 'boolean' ? gtmInput.enabled : base.gtm.enabled;

  if (gtmContainer && !isValidGtmContainerId(gtmContainer)) {
    return {
      ok: false,
      error: 'ID do contêiner Tag Manager inválido. Use o formato GTM-XXXXXXX.',
    };
  }
  if (gtmEnabled && !gtmContainer) {
    return {
      ok: false,
      error: 'Informe o ID do contêiner (GTM-XXXXXXX) para ativar o Tag Manager.',
    };
  }

  const gtmWorkspaceName =
    typeof gtmInput.workspaceName === 'string'
      ? gtmInput.workspaceName.trim().slice(0, 80)
      : base.gtm.workspaceName;
  const gtmEnvironmentName =
    typeof gtmInput.environmentName === 'string'
      ? gtmInput.environmentName.trim().slice(0, 40)
      : base.gtm.environmentName;
  const gtmServerContainerUrl =
    typeof gtmInput.serverContainerUrl === 'string'
      ? gtmInput.serverContainerUrl.trim()
      : base.gtm.serverContainerUrl || '';
  if (gtmServerContainerUrl && !isSafeHttpsUrl(gtmServerContainerUrl)) {
    return {
      ok: false,
      error: 'URL do servidor GTM inválida. Informe um endereço HTTPS completo (ex.: https://ss.suaempresa.com.br).',
    };
  }
  const dataLayerEventsEnabled =
    typeof gtmInput.dataLayerEventsEnabled === 'boolean'
      ? gtmInput.dataLayerEventsEnabled
      : base.gtm.dataLayerEventsEnabled;

  // Meta Pixel validation
  const pxInput = input.metaPixel && typeof input.metaPixel === 'object' ? input.metaPixel : {};
  const pixelId =
    typeof pxInput.pixelId === 'string' ? pxInput.pixelId.trim() : base.metaPixel.pixelId;
  const pxEnabled =
    typeof pxInput.enabled === 'boolean' ? pxInput.enabled : base.metaPixel.enabled;

  if (pixelId && !isValidMetaPixelId(pixelId)) {
    return {
      ok: false,
      error: 'ID do Meta Pixel inválido. Use apenas números (10 a 20 dígitos).',
    };
  }
  if (pxEnabled && !pixelId) {
    return {
      ok: false,
      error: 'Informe o ID do Meta Pixel para ativá-lo.',
    };
  }

  const rawAdAccount =
    typeof pxInput.adAccountId === 'string'
      ? pxInput.adAccountId.trim()
      : base.metaPixel.adAccountId || '';
  if (rawAdAccount && !META_AD_ACCOUNT_REGEX.test(rawAdAccount)) {
    return {
      ok: false,
      error: 'ID da conta de anúncios Meta inválido. Use act_123456789 ou apenas números.',
    };
  }
  const normalizedAdAccount = rawAdAccount
    ? rawAdAccount.startsWith('act_')
      ? rawAdAccount
      : `act_${rawAdAccount}`
    : undefined;

  const customAudienceId =
    typeof pxInput.customAudienceId === 'string'
      ? pxInput.customAudienceId.trim()
      : base.metaPixel.customAudienceId || '';
  if (customAudienceId && !EXTENDED_NUMERIC_ID_REGEX.test(customAudienceId)) {
    return {
      ok: false,
      error: 'ID do Público Personalizado Meta deve conter apenas dígitos (6 a 25).',
    };
  }

  const catalogId =
    typeof pxInput.catalogId === 'string'
      ? pxInput.catalogId.trim()
      : base.metaPixel.catalogId || '';
  if (catalogId && !EXTENDED_NUMERIC_ID_REGEX.test(catalogId)) {
    return {
      ok: false,
      error: 'Catalog ID da Meta deve conter apenas dígitos (6 a 25).',
    };
  }

  const advancedMatchingEnabled =
    typeof pxInput.advancedMatchingEnabled === 'boolean'
      ? pxInput.advancedMatchingEnabled
      : base.metaPixel.advancedMatchingEnabled ?? true;

  const testEventCode =
    typeof pxInput.testEventCode === 'string'
      ? pxInput.testEventCode.trim()
      : base.metaPixel.testEventCode || '';
  if (testEventCode && !TEST_CODE_REGEX.test(testEventCode)) {
    return { ok: false, error: 'Código de evento de teste Meta inválido.' };
  }

  let capiTokenMask = base.metaPixel.capiTokenMask;
  if (pxInput.clearCapiToken) {
    delete nextSecrets.metaCapiToken;
    capiTokenMask = undefined;
  } else if (typeof pxInput.capiToken === 'string' && pxInput.capiToken.trim()) {
    const clean = pxInput.capiToken.trim().slice(0, 400);
    nextSecrets.metaCapiToken = clean;
    capiTokenMask = maskTrackingSecret(clean);
  }

  // Retargeting audience configuration
  const baseRetargeting: TenantRetargetingConfig = base.retargeting ?? {
    lookbackDays: 30,
    highIntentEvents: ['Lead', 'InitiateCheckout', 'Purchase'],
    excludeConverters: true,
  };
  const retInput =
    input.retargeting && typeof input.retargeting === 'object' ? input.retargeting : {};
  const lookbackRaw =
    retInput.lookbackDays !== undefined ? Number(retInput.lookbackDays) : baseRetargeting.lookbackDays;
  if (!VALID_LOOKBACK_DAYS.has(lookbackRaw)) {
    return {
      ok: false,
      error: 'Janela de retargeting inválida. Escolha 7, 14, 30, 60, 90 ou 180 dias.',
    };
  }
  const highIntentEvents: TrackingEventName[] = Array.isArray(retInput.highIntentEvents)
    ? Array.from(
        new Set(
          retInput.highIntentEvents.filter(
            (ev): ev is TrackingEventName => typeof ev === 'string' && VALID_EVENTS.has(ev),
          ),
        ),
      )
    : baseRetargeting.highIntentEvents;
  const excludeConverters =
    typeof retInput.excludeConverters === 'boolean'
      ? retInput.excludeConverters
      : baseRetargeting.excludeConverters;
  const rawPrefix =
    typeof retInput.audienceTagPrefix === 'string'
      ? retInput.audienceTagPrefix.trim().toLowerCase().replace(/\s+/g, '_')
      : baseRetargeting.audienceTagPrefix || '';
  if (rawPrefix && !AUDIENCE_PREFIX_REGEX.test(rawPrefix)) {
    return {
      ok: false,
      error: 'Prefixo de público inválido. Use apenas letras minúsculas, números, _ ou - (2 a 40).',
    };
  }

  // Events allowlist
  const events: TrackingEventName[] = Array.isArray(input.events)
    ? Array.from(
        new Set(
          input.events.filter((ev): ev is TrackingEventName =>
            typeof ev === 'string' && VALID_EVENTS.has(ev),
          ),
        ),
      )
    : base.events;

  const publicConfig: TenantTrackingPublicConfig = {
    ga4: {
      enabled: ga4Enabled,
      measurementId: ga4Measurement,
      ...(ga4PropertyId ? { propertyId: ga4PropertyId } : {}),
      ...(ga4StreamId ? { streamId: ga4StreamId } : {}),
      ...(ga4AudienceId ? { audienceId: ga4AudienceId } : {}),
      hasApiSecret: Boolean(nextSecrets.ga4ApiSecret),
      ...(apiSecretMask ? { apiSecretMask } : {}),
    },
    gtm: {
      enabled: gtmEnabled,
      containerId: gtmContainer,
      ...(gtmWorkspaceName ? { workspaceName: gtmWorkspaceName } : {}),
      ...(gtmEnvironmentName ? { environmentName: gtmEnvironmentName } : {}),
      ...(gtmServerContainerUrl ? { serverContainerUrl: gtmServerContainerUrl } : {}),
      dataLayerEventsEnabled,
    },
    metaPixel: {
      enabled: pxEnabled,
      pixelId,
      ...(normalizedAdAccount ? { adAccountId: normalizedAdAccount } : {}),
      ...(customAudienceId ? { customAudienceId } : {}),
      ...(catalogId ? { catalogId } : {}),
      ...(testEventCode ? { testEventCode } : {}),
      advancedMatchingEnabled,
      hasCapiToken: Boolean(nextSecrets.metaCapiToken),
      ...(capiTokenMask ? { capiTokenMask } : {}),
    },
    retargeting: {
      lookbackDays: lookbackRaw as RetargetingLookbackDays,
      highIntentEvents,
      excludeConverters,
      ...(rawPrefix ? { audienceTagPrefix: rawPrefix } : {}),
    },
    events,
    eventCounts: { ...(base.eventCounts ?? {}) },
    conversionValueTotal: base.conversionValueTotal ?? 0,
    recentEvents: base.recentEvents ? [...base.recentEvents] : [],
    dailyMetrics: base.dailyMetrics ? [...base.dailyMetrics] : [],
    ...(base.lastEventAt ? { lastEventAt: base.lastEventAt } : {}),
    updatedAt: new Date().toISOString(),
  };

  return { ok: true, publicConfig, secrets: nextSecrets };
}

export function buildTenantRetargetingAudiences(tenant: {
  id: string;
  companyName: string;
  slug: string;
  trackingConfig?: TenantTrackingPublicConfig | null;
}): TenantRetargetingBlueprint {
  const cfg = tenant.trackingConfig ?? createDefaultTenantTrackingConfig();
  const ret = cfg.retargeting ?? {
    lookbackDays: 30 as RetargetingLookbackDays,
    highIntentEvents: ['Lead', 'InitiateCheckout', 'Purchase'] as TrackingEventName[],
    excludeConverters: true,
  };
  const counts = cfg.eventCounts ?? {};
  const sumEvents = (evs: TrackingEventName[]) =>
    evs.reduce((acc, ev) => acc + (typeof counts[ev] === 'number' ? counts[ev]! : 0), 0);
  const prefix = ret.audienceTagPrefix || `retarg_${tenant.slug.replace(/[^a-z0-9]/gi, '').slice(0, 16).toLowerCase()}`;
  const days = ret.lookbackDays;
  const excludeList: TrackingEventName[] = ret.excludeConverters ? ['Purchase'] : [];

  const warmEvents: TrackingEventName[] =
    ret.highIntentEvents.filter((ev) => !excludeList.includes(ev)).length > 0
      ? ret.highIntentEvents.filter((ev) => !excludeList.includes(ev))
      : ['Lead', 'Contact'];

  const audiences: RetargetingAudienceSpec[] = [
    {
      id: `${prefix}_visitantes_${days}d`,
      name: `${tenant.companyName} · Visitantes (${days}d)`,
      objective: 'retargeting_geral',
      lookbackDays: days,
      includedEvents: ['PageView'],
      excludedEvents: excludeList,
      matchedEventsCount: sumEvents(['PageView']),
      metaRuleSummary: `Pixel ${cfg.metaPixel.pixelId || '(pendente)'}: event = PageView (${days}d)${excludeList.length ? ' EXCLUDE Purchase' : ''}`,
      ga4ConditionSummary: `GA4 ${cfg.ga4.measurementId || '(pendente)'}: event_name == page_view (${days}d)`,
      recommendedPlatforms: ['meta_ads', 'google_ads'],
    },
    {
      id: `${prefix}_alta_intencao_${days}d`,
      name: `${tenant.companyName} · Alta Intenção (${days}d)`,
      objective: 'alta_intencao',
      lookbackDays: days,
      includedEvents: warmEvents,
      excludedEvents: excludeList,
      matchedEventsCount: sumEvents(warmEvents),
      metaRuleSummary: `Pixel ${cfg.metaPixel.pixelId || '(pendente)'}: event IN (${warmEvents.join(', ')}) (${days}d)${excludeList.length ? ' EXCLUDE Purchase' : ''}`,
      ga4ConditionSummary: `GA4 ${cfg.ga4.measurementId || '(pendente)'}: event_name IN (${warmEvents.map(mapToGa4EventName).join(', ')}) (${days}d)`,
      recommendedPlatforms: ['meta_ads', 'google_ads'],
    },
    {
      id: `${prefix}_checkout_abandonado_${days}d`,
      name: `${tenant.companyName} · Propostas/Checkout Abertos (${days}d)`,
      objective: 'recuperacao_checkout',
      lookbackDays: days,
      includedEvents: ['InitiateCheckout'],
      excludedEvents: ['Purchase'],
      matchedEventsCount: sumEvents(['InitiateCheckout']),
      metaRuleSummary: `Pixel ${cfg.metaPixel.pixelId || '(pendente)'}: event = InitiateCheckout EXCLUDE Purchase (${days}d)`,
      ga4ConditionSummary: `GA4 ${cfg.ga4.measurementId || '(pendente)'}: begin_checkout AND NOT purchase (${days}d)`,
      recommendedPlatforms: ['meta_ads', 'google_ads'],
    },
    {
      id: `${prefix}_compradores_seed_${days}d`,
      name: `${tenant.companyName} · Seed Compradores / Lookalike (${days}d)`,
      objective: 'lookalike_seed',
      lookbackDays: days,
      includedEvents: ['Purchase'],
      excludedEvents: [],
      matchedEventsCount: sumEvents(['Purchase']),
      metaRuleSummary: `Pixel ${cfg.metaPixel.pixelId || '(pendente)'}: event = Purchase (${days}d) → Base Lookalike 1%-3%`,
      ga4ConditionSummary: `GA4 ${cfg.ga4.measurementId || '(pendente)'}: event_name == purchase (${days}d) → Google Ads Similar`,
      recommendedPlatforms: ['meta_ads', 'google_ads'],
    },
  ];

  return {
    tenantId: tenant.id,
    companyName: tenant.companyName,
    generatedAt: new Date().toISOString(),
    identifiers: {
      ga4MeasurementId: cfg.ga4.enabled && cfg.ga4.measurementId ? cfg.ga4.measurementId : null,
      ga4PropertyId: cfg.ga4.propertyId || null,
      ga4AudienceId: cfg.ga4.audienceId || null,
      gtmContainerId: cfg.gtm.enabled && cfg.gtm.containerId ? cfg.gtm.containerId : null,
      gtmServerContainerUrl: cfg.gtm.serverContainerUrl || null,
      metaPixelId: cfg.metaPixel.enabled && cfg.metaPixel.pixelId ? cfg.metaPixel.pixelId : null,
      metaAdAccountId: cfg.metaPixel.adAccountId || null,
      metaCustomAudienceId: cfg.metaPixel.customAudienceId || null,
      metaCatalogId: cfg.metaPixel.catalogId || null,
    },
    retargeting: ret,
    audiences,
  };
}

export function evaluateTenantTrackingReadiness(
  config?: TenantTrackingPublicConfig | null,
): TenantTrackingReadiness {
  const c = config ?? createDefaultTenantTrackingConfig();
  const hasGa4 = Boolean(c.ga4.enabled && c.ga4.measurementId);
  const hasGtm = Boolean(c.gtm.enabled && c.gtm.containerId);
  const hasMetaPixel = Boolean(c.metaPixel.enabled && c.metaPixel.pixelId);
  const activeCount = [hasGa4, hasGtm, hasMetaPixel].filter(Boolean).length;
  const totalCount = 3;
  const counts = c.eventCounts ?? {};
  const totalEventsTracked = Object.values(counts).reduce(
    (acc, val) => acc + (typeof val === 'number' && Number.isFinite(val) ? val : 0),
    0,
  );
  const pageViews = typeof counts.PageView === 'number' && Number.isFinite(counts.PageView) ? counts.PageView : 0;
  const conversions = TRACKING_EVENT_NAMES.reduce((acc, ev) => {
    if (!isConversionTrackingEvent(ev)) return acc;
    const v = counts[ev];
    return acc + (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  }, 0);
  const conversionRate =
    pageViews > 0 ? Math.round((conversions / pageViews) * 1000) / 10 : 0;
  const conversionValueTotal =
    typeof c.conversionValueTotal === 'number' && Number.isFinite(c.conversionValueTotal)
      ? Math.round(c.conversionValueTotal * 100) / 100
      : 0;

  return {
    hasGa4,
    hasGtm,
    hasMetaPixel,
    hasServerCapi: Boolean(c.metaPixel.hasCapiToken),
    hasGa4Server: Boolean(c.ga4.hasApiSecret),
    activeCount,
    totalCount,
    percent: Math.round((activeCount / totalCount) * 100),
    totalEventsTracked,
    pageViews,
    conversions,
    conversionRate,
    conversionValueTotal,
  };
}

export function buildSuperCrmTrackingSnapshot(
  tenants: Pick<TenantRecord, 'id' | 'companyName' | 'slug' | 'nicheId' | 'trackingConfig'>[],
  referenceIso?: string,
): SuperCrmTrackingSnapshot {
  const rows: SuperCrmTenantTrackingRow[] = tenants.map((t) => {
    const tracking = t.trackingConfig ?? createDefaultTenantTrackingConfig();
    const readiness = evaluateTenantTrackingReadiness(tracking);
    return {
      tenantId: t.id,
      companyName: t.companyName,
      slug: t.slug,
      nicheId: t.nicheId,
      tracking,
      readiness,
    };
  });

  rows.sort((a, b) => {
    if (b.readiness.activeCount !== a.readiness.activeCount) {
      return b.readiness.activeCount - a.readiness.activeCount;
    }
    return b.readiness.totalEventsTracked - a.readiness.totalEventsTracked;
  });

  const dayKeys = getLast7DayKeys(referenceIso);
  const dailyMap = new Map<string, TenantTrackingDailyBucket>();
  for (const d of dayKeys) {
    dailyMap.set(d, { date: d, pageViews: 0, conversions: 0, revenue: 0 });
  }
  const allRecent: TenantTrackingEventRecord[] = [];
  for (const row of rows) {
    for (const bucket of row.tracking.dailyMetrics ?? []) {
      const target = dailyMap.get(bucket.date);
      if (!target) continue;
      target.pageViews += bucket.pageViews || 0;
      target.conversions += bucket.conversions || 0;
      target.revenue = Math.round((target.revenue + (bucket.revenue || 0)) * 100) / 100;
    }
    for (const ev of row.tracking.recentEvents ?? []) {
      allRecent.push({
        ...ev,
        companyName: ev.companyName || row.companyName,
      });
    }
  }
  allRecent.sort((a, b) => (b.timestamp > a.timestamp ? 1 : b.timestamp < a.timestamp ? -1 : 0));
  const recentEvents = allRecent.slice(0, 40);

  const totalPageViews = rows.reduce((acc, r) => acc + r.readiness.pageViews, 0);
  const totalConversions = rows.reduce((acc, r) => acc + r.readiness.conversions, 0);
  const totalConversionValue =
    Math.round(rows.reduce((acc, r) => acc + r.readiness.conversionValueTotal, 0) * 100) / 100;
  const overallConversionRate =
    totalPageViews > 0 ? Math.round((totalConversions / totalPageViews) * 1000) / 10 : 0;
  const ga4MpDeliveredCount = allRecent.filter((e) => e.deliveredToGa4Mp).length;

  return {
    summary: {
      totalTenants: rows.length,
      tenantsWithGa4: rows.filter((r) => r.readiness.hasGa4).length,
      tenantsWithGtm: rows.filter((r) => r.readiness.hasGtm).length,
      tenantsWithMetaPixel: rows.filter((r) => r.readiness.hasMetaPixel).length,
      tenantsFullyConfigured: rows.filter((r) => r.readiness.activeCount === 3).length,
      tenantsWithServerSide: rows.filter((r) => r.readiness.hasServerCapi || r.readiness.hasGa4Server).length,
      totalEventsTracked: rows.reduce((acc, r) => acc + r.readiness.totalEventsTracked, 0),
      totalPageViews,
      totalConversions,
      overallConversionRate,
      totalConversionValue,
      ga4MpDeliveredCount,
    },
    dailySeries: dayKeys.map((d) => dailyMap.get(d)!),
    recentEvents,
    rows,
  };
}

export function buildTrackingInstallSnippet(config: TenantTrackingPublicConfig): string {
  const parts: string[] = [];

  if (config.gtm.enabled && config.gtm.containerId && isValidGtmContainerId(config.gtm.containerId)) {
    const gtm = config.gtm.containerId;
    parts.push(`<!-- Google Tag Manager (${gtm}) -->
<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${gtm}');</script>`);
  }

  if (config.ga4.enabled && config.ga4.measurementId && isValidGa4MeasurementId(config.ga4.measurementId)) {
    const ga4 = config.ga4.measurementId;
    parts.push(`<!-- Google Analytics 4 (${ga4}) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=${ga4}"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', '${ga4}');
</script>`);
  }

  if (config.metaPixel.enabled && config.metaPixel.pixelId && isValidMetaPixelId(config.metaPixel.pixelId)) {
    const px = config.metaPixel.pixelId;
    parts.push(`<!-- Meta Pixel (${px}) -->
<script>
!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '${px}');
fbq('track', 'PageView');
</script>`);
  }

  if (parts.length === 0) {
    return '// Ative ao menos uma integração (GA4, Tag Manager ou Meta Pixel) para gerar o snippet.';
  }

  return parts.join('\n\n');
}
