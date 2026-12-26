export type TrialLicensePlatform = 'windows' | 'linux' | 'macos' | 'unknown';

export type TrialLicenseStatus = 'active' | 'expired' | 'revoked';

export type TrialLicenseTier = 'trial' | 'extended' | 'paid';

export type InstallationHealthStatus = 'online' | 'idle' | 'offline' | 'expired' | 'revoked';

export type InstallationEventType =
  | 'activated'
  | 'reactivated'
  | 'heartbeat'
  | 'verified'
  | 'blocked_hardware'
  | 'blocked_expired'
  | 'blocked_revoked'
  | 'contact_updated'
  | 'synced_crm'
  | 'extended'
  | 'extension_requested'
  | 'paid_activated'
  | 'purchase_clicked';

export interface InstallationExtensionRequest {
  id: string;
  requestedAt: string;
  requestedDays: number;
  reason: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  status: 'pending' | 'approved' | 'rejected';
  resolvedAt?: string;
  resolvedBy?: string;
}

export interface InstallationContactInfo {
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  cityState: string;
  segment: string;
  notes: string;
}

export interface InstallationSystemTelemetry {
  osVersion: string;
  arch: string;
  cpuModel: string;
  cpuCores: number;
  ramTotalGb: number;
  diskFreeGb: number;
  nodeVersion: string;
  timezone: string;
  locale: string;
  installSource: string;
  uptimeMinutes: number;
  whatsappConnected: boolean;
  messagesCount: number;
  leadsCount: number;
  ipMasked: string;
}

export interface InstallationTelemetryEvent {
  at: string;
  type: InstallationEventType;
  summary: string;
}

export interface TrialLicenseConfig {
  enabled: boolean;
  trialDays: number;
  enforceHardwareLock: boolean;
  requireDigitalSignature: boolean;
  installerPublicUrl: string;
  storeCheckoutUrl?: string;
  storeSupportWhatsApp?: string;
  storePriceLabel?: string;
  allowSelfExtensionRequest?: boolean;
  extensionRequestDefaultDays?: number;
  updatedAt: string;
}

export interface TrialStorePublicInfo {
  trialDays: number;
  storeCheckoutUrl: string;
  storeSupportWhatsApp: string;
  storePriceLabel: string;
  allowSelfExtensionRequest: boolean;
  extensionRequestDefaultDays: number;
  installerPublicUrl: string;
}

export interface SignedTrialPayload {
  trialId: string;
  licenseKey: string;
  hardwareIdPreview: string;
  hardwareHash: string;
  platform: TrialLicensePlatform;
  installerVersion: string;
  issuedAt: string;
  expiresAt: string;
  keyId: string;
  singleUsePerHardware: true;
  tier?: TrialLicenseTier;
  paidPlanId?: string;
}

export interface SignedTrialCertificate {
  payload: SignedTrialPayload;
  canonicalPayload: string;
  algorithm: 'Ed25519';
  signatureBase64: string;
  publicKeyPem: string;
}

export type InstallationGeoSource =
  | 'geo_header'
  | 'geo_ip'
  | 'city_fallback'
  | 'timezone_fallback'
  | 'unknown';

export interface InstallationGeoLocation {
  lat: number;
  lng: number;
  city: string;
  region: string;
  country: string;
  countryCode: string;
  source: InstallationGeoSource;
  updatedAt: string;
}

export interface InstallationLiveEvent {
  eventId: string;
  type:
    | 'installed'
    | 'online'
    | 'heartbeat'
    | 'revoked'
    | 'contact_updated'
    | 'synced_crm'
    | 'extended'
    | 'extension_requested'
    | 'paid_activated';
  at: string;
  record: TrialLicensePublicRecord;
  summary: string;
}

export interface TrialLicensePublicRecord {
  id: string;
  licenseKey: string;
  tier?: TrialLicenseTier;
  paidLicenseKey?: string;
  paidPlanId?: string;
  paidActivatedAt?: string;
  totalExtendedDays?: number;
  extensionRequest?: InstallationExtensionRequest;
  hardwareIdPreview: string;
  platform: TrialLicensePlatform;
  machineLabel: string;
  installerVersion: string;
  status: TrialLicenseStatus;
  healthStatus: InstallationHealthStatus;
  daysRemaining: number;
  issuedAt: string;
  expiresAt: string;
  firstSeenAt: string;
  lastLaunchAt: string;
  lastVerifiedAt: string;
  revokedAt?: string;
  revokeReason?: string;
  signatureKeyId: string;
  activationCount: number;
  heartbeatCount: number;
  contact: InstallationContactInfo;
  telemetry: InstallationSystemTelemetry;
  geo?: InstallationGeoLocation;
  crmLeadId?: string;
  crmSyncedAt?: string;
  recentEvents: InstallationTelemetryEvent[];
}

export interface TrialLicenseStats {
  total: number;
  active: number;
  expired: number;
  revoked: number;
  online: number;
  withContact: number;
  syncedToCrm: number;
  whatsappConnected: number;
  totalMessages: number;
  totalLeads: number;
  located: number;
  paid?: number;
  extended?: number;
  pendingExtensions?: number;
}

const HEX_64_RE = /^[a-f0-9]{64}$/;
const HW_PREFIX_RE = /^(?:hw[:\-_])?([a-f0-9]{64})$/i;

export function createDefaultTrialLicenseConfig(): TrialLicenseConfig {
  return {
    enabled: true,
    trialDays: 7,
    enforceHardwareLock: true,
    requireDigitalSignature: true,
    installerPublicUrl: '',
    storeCheckoutUrl: '',
    storeSupportWhatsApp: '',
    storePriceLabel: 'A partir de R$ 97/mês',
    allowSelfExtensionRequest: true,
    extensionRequestDefaultDays: 7,
    updatedAt: new Date().toISOString(),
  };
}

export function createEmptyContactInfo(): InstallationContactInfo {
  return {
    companyName: '',
    contactName: '',
    email: '',
    phone: '',
    cityState: '',
    segment: '',
    notes: '',
  };
}

export function createEmptySystemTelemetry(): InstallationSystemTelemetry {
  return {
    osVersion: '',
    arch: '',
    cpuModel: '',
    cpuCores: 0,
    ramTotalGb: 0,
    diskFreeGb: 0,
    nodeVersion: '',
    timezone: '',
    locale: '',
    installSource: 'direct',
    uptimeMinutes: 0,
    whatsappConnected: false,
    messagesCount: 0,
    leadsCount: 0,
    ipMasked: '',
  };
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function clampNumber(val: unknown, min: number, max: number, decimals = 0): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return min;
  const clamped = Math.max(min, Math.min(max, n));
  if (decimals <= 0) return Math.round(clamped);
  const f = 10 ** decimals;
  return Math.round(clamped * f) / f;
}

/**
 * Normalizes a client-supplied SHA-256 hardware fingerprint (`<64-hex>` or `HW-<64-hex>`).
 * Returns null if the value is malformed or shorter than 256 bits of hex entropy.
 */
export function normalizeHardwareFingerprint(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const match = HW_PREFIX_RE.exec(trimmed);
  if (!match) return null;
  const hex = match[1].toLowerCase();
  return HEX_64_RE.test(hex) ? hex : null;
}

export function formatHardwarePreview(hex64: string): string {
  const clean = hex64.toUpperCase();
  return `HW-${clean.slice(0, 6)}••••${clean.slice(-4)}`;
}

export function normalizeTrialPlatform(raw: unknown): TrialLicensePlatform {
  const v = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (v === 'windows' || v === 'win32' || v === 'win') return 'windows';
  if (v === 'linux') return 'linux';
  if (v === 'macos' || v === 'darwin' || v === 'mac') return 'macos';
  return 'unknown';
}

export function sanitizeContactInfo(
  raw: unknown,
  current: InstallationContactInfo = createEmptyContactInfo(),
): InstallationContactInfo {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...current };
  const b = raw as Record<string, unknown>;
  const pick = (key: keyof InstallationContactInfo, maxLen: number) =>
    b[key] !== undefined ? clampString(b[key], maxLen) : current[key];

  return {
    companyName: pick('companyName', 100),
    contactName: pick('contactName', 80),
    email: pick('email', 120).toLowerCase(),
    phone: pick('phone', 32),
    cityState: pick('cityState', 64),
    segment: pick('segment', 64),
    notes: pick('notes', 500),
  };
}

export function sanitizeSystemTelemetry(
  raw: unknown,
  current: InstallationSystemTelemetry = createEmptySystemTelemetry(),
): InstallationSystemTelemetry {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...current };
  const b = raw as Record<string, unknown>;
  return {
    osVersion: b.osVersion !== undefined ? clampString(b.osVersion, 80) : current.osVersion,
    arch: b.arch !== undefined ? clampString(b.arch, 24) : current.arch,
    cpuModel: b.cpuModel !== undefined ? clampString(b.cpuModel, 100) : current.cpuModel,
    cpuCores: b.cpuCores !== undefined ? clampNumber(b.cpuCores, 0, 512) : current.cpuCores,
    ramTotalGb:
      b.ramTotalGb !== undefined ? clampNumber(b.ramTotalGb, 0, 4096, 1) : current.ramTotalGb,
    diskFreeGb:
      b.diskFreeGb !== undefined ? clampNumber(b.diskFreeGb, 0, 100000, 1) : current.diskFreeGb,
    nodeVersion: b.nodeVersion !== undefined ? clampString(b.nodeVersion, 32) : current.nodeVersion,
    timezone: b.timezone !== undefined ? clampString(b.timezone, 64) : current.timezone,
    locale: b.locale !== undefined ? clampString(b.locale, 24) : current.locale,
    installSource:
      b.installSource !== undefined
        ? clampString(b.installSource, 48) || current.installSource
        : current.installSource,
    uptimeMinutes:
      b.uptimeMinutes !== undefined
        ? clampNumber(b.uptimeMinutes, 0, 10_000_000)
        : current.uptimeMinutes,
    whatsappConnected:
      typeof b.whatsappConnected === 'boolean' ? b.whatsappConnected : current.whatsappConnected,
    messagesCount:
      b.messagesCount !== undefined
        ? clampNumber(b.messagesCount, 0, 100_000_000)
        : current.messagesCount,
    leadsCount:
      b.leadsCount !== undefined ? clampNumber(b.leadsCount, 0, 100_000_000) : current.leadsCount,
    ipMasked: current.ipMasked,
  };
}

export function maskClientIp(rawIp: string | undefined): string {
  const clean = (rawIp || '').split(',')[0].trim().replace(/^::ffff:/i, '');
  if (!clean) return '';
  if (clean.includes('.')) {
    const parts = clean.split('.');
    if (parts.length === 4) return `${parts[0]}.${parts[1]}.${parts[2]}.xxx`;
  }
  if (clean.includes(':')) {
    const parts = clean.split(':').filter(Boolean);
    return `${parts.slice(0, 3).join(':')}:xxxx`;
  }
  return '';
}

const VALID_GEO_SOURCES = new Set<InstallationGeoSource>([
  'geo_header',
  'geo_ip',
  'city_fallback',
  'timezone_fallback',
  'unknown',
]);

export function sanitizeGeoLocation(raw: unknown): InstallationGeoLocation | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const b = raw as Record<string, unknown>;
  const lat = Number(b.lat);
  const lng = Number(b.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return undefined;
  if (lat === 0 && lng === 0) return undefined;
  const sourceRaw = typeof b.source === 'string' ? b.source.trim() : 'unknown';
  const source: InstallationGeoSource = VALID_GEO_SOURCES.has(sourceRaw as InstallationGeoSource)
    ? (sourceRaw as InstallationGeoSource)
    : 'unknown';
  return {
    lat: Math.round(lat * 10000) / 10000,
    lng: Math.round(lng * 10000) / 10000,
    city: clampString(b.city, 64),
    region: clampString(b.region, 48),
    country: clampString(b.country, 64),
    countryCode: clampString(b.countryCode, 8).toUpperCase(),
    source,
    updatedAt:
      typeof b.updatedAt === 'string' && Number.isFinite(Date.parse(b.updatedAt))
        ? b.updatedAt
        : new Date().toISOString(),
  };
}

interface GeoAnchor {
  lat: number;
  lng: number;
  city: string;
  region: string;
  country: string;
  countryCode: string;
}

const CITY_OR_UF_ANCHORS: ReadonlyArray<[RegExp, GeoAnchor]> = [
  [/s[aã]o\s*paulo|\bSP\b/i, { lat: -23.5505, lng: -46.6333, city: 'São Paulo', region: 'SP', country: 'Brasil', countryCode: 'BR' }],
  [/campinas/i, { lat: -22.9099, lng: -47.0626, city: 'Campinas', region: 'SP', country: 'Brasil', countryCode: 'BR' }],
  [/rio\s*de\s*janeiro|\bRJ\b/i, { lat: -22.9068, lng: -43.1729, city: 'Rio de Janeiro', region: 'RJ', country: 'Brasil', countryCode: 'BR' }],
  [/belo\s*horizonte|\bMG\b/i, { lat: -19.9167, lng: -43.9345, city: 'Belo Horizonte', region: 'MG', country: 'Brasil', countryCode: 'BR' }],
  [/curitiba|\bPR\b/i, { lat: -25.4284, lng: -49.2733, city: 'Curitiba', region: 'PR', country: 'Brasil', countryCode: 'BR' }],
  [/porto\s*alegre|\bRS\b/i, { lat: -30.0346, lng: -51.2177, city: 'Porto Alegre', region: 'RS', country: 'Brasil', countryCode: 'BR' }],
  [/florian[oó]polis|\bSC\b/i, { lat: -27.5954, lng: -48.548, city: 'Florianópolis', region: 'SC', country: 'Brasil', countryCode: 'BR' }],
  [/bras[ií]lia|\bDF\b/i, { lat: -15.7939, lng: -47.8828, city: 'Brasília', region: 'DF', country: 'Brasil', countryCode: 'BR' }],
  [/goi[aâ]nia|\bGO\b/i, { lat: -16.6869, lng: -49.2648, city: 'Goiânia', region: 'GO', country: 'Brasil', countryCode: 'BR' }],
  [/salvador|\bBA\b/i, { lat: -12.9714, lng: -38.5014, city: 'Salvador', region: 'BA', country: 'Brasil', countryCode: 'BR' }],
  [/recife|\bPE\b/i, { lat: -8.0476, lng: -34.877, city: 'Recife', region: 'PE', country: 'Brasil', countryCode: 'BR' }],
  [/fortaleza|\bCE\b/i, { lat: -3.7319, lng: -38.5267, city: 'Fortaleza', region: 'CE', country: 'Brasil', countryCode: 'BR' }],
  [/manaus|\bAM\b/i, { lat: -3.119, lng: -60.0217, city: 'Manaus', region: 'AM', country: 'Brasil', countryCode: 'BR' }],
  [/bel[eé]m|\bPA\b/i, { lat: -1.4558, lng: -48.4902, city: 'Belém', region: 'PA', country: 'Brasil', countryCode: 'BR' }],
  [/vit[oó]ria|\bES\b/i, { lat: -20.3155, lng: -40.3128, city: 'Vitória', region: 'ES', country: 'Brasil', countryCode: 'BR' }],
  [/natal|\bRN\b/i, { lat: -5.7945, lng: -35.211, city: 'Natal', region: 'RN', country: 'Brasil', countryCode: 'BR' }],
  [/jo[aã]o\s*pessoa|\bPB\b/i, { lat: -7.1195, lng: -34.845, city: 'João Pessoa', region: 'PB', country: 'Brasil', countryCode: 'BR' }],
  [/macei[oó]|\bAL\b/i, { lat: -9.6658, lng: -35.7353, city: 'Maceió', region: 'AL', country: 'Brasil', countryCode: 'BR' }],
  [/aracaju|\bSE\b/i, { lat: -10.9472, lng: -37.0731, city: 'Aracaju', region: 'SE', country: 'Brasil', countryCode: 'BR' }],
  [/teresina|\bPI\b/i, { lat: -5.0892, lng: -42.8019, city: 'Teresina', region: 'PI', country: 'Brasil', countryCode: 'BR' }],
  [/s[aã]o\s*lu[ií]s|\bMA\b/i, { lat: -2.5307, lng: -44.3068, city: 'São Luís', region: 'MA', country: 'Brasil', countryCode: 'BR' }],
  [/campo\s*grande|\bMS\b/i, { lat: -20.4697, lng: -54.6201, city: 'Campo Grande', region: 'MS', country: 'Brasil', countryCode: 'BR' }],
  [/cuiab[aá]|\bMT\b/i, { lat: -15.6014, lng: -56.0979, city: 'Cuiabá', region: 'MT', country: 'Brasil', countryCode: 'BR' }],
  [/porto\s*velho|\bRO\b/i, { lat: -8.7619, lng: -63.9039, city: 'Porto Velho', region: 'RO', country: 'Brasil', countryCode: 'BR' }],
  [/rio\s*branco|\bAC\b/i, { lat: -9.97499, lng: -67.8243, city: 'Rio Branco', region: 'AC', country: 'Brasil', countryCode: 'BR' }],
  [/boa\s*vista|\bRR\b/i, { lat: 2.8235, lng: -60.6758, city: 'Boa Vista', region: 'RR', country: 'Brasil', countryCode: 'BR' }],
  [/macap[aá]|\bAP\b/i, { lat: 0.0349, lng: -51.0694, city: 'Macapá', region: 'AP', country: 'Brasil', countryCode: 'BR' }],
  [/palmas|\bTO\b/i, { lat: -10.184, lng: -48.3336, city: 'Palmas', region: 'TO', country: 'Brasil', countryCode: 'BR' }],
  [/lisboa|lisbon/i, { lat: 38.7223, lng: -9.1393, city: 'Lisboa', region: '', country: 'Portugal', countryCode: 'PT' }],
  [/porto\b.*pt|portugal/i, { lat: 41.1579, lng: -8.6291, city: 'Porto', region: '', country: 'Portugal', countryCode: 'PT' }],
  [/miami|fl[oó]rida/i, { lat: 25.7617, lng: -80.1918, city: 'Miami', region: 'FL', country: 'EUA', countryCode: 'US' }],
  [/buenos\s*aires|argentina/i, { lat: -34.6037, lng: -58.3816, city: 'Buenos Aires', region: '', country: 'Argentina', countryCode: 'AR' }],
];

const TIMEZONE_ANCHORS: Record<string, GeoAnchor> = {
  'america/sao_paulo': { lat: -23.5505, lng: -46.6333, city: 'São Paulo', region: 'SP', country: 'Brasil', countryCode: 'BR' },
  'e. south america standard time': { lat: -23.5505, lng: -46.6333, city: 'São Paulo', region: 'SP', country: 'Brasil', countryCode: 'BR' },
  'america/fortaleza': { lat: -3.7319, lng: -38.5267, city: 'Fortaleza', region: 'CE', country: 'Brasil', countryCode: 'BR' },
  'america/recife': { lat: -8.0476, lng: -34.877, city: 'Recife', region: 'PE', country: 'Brasil', countryCode: 'BR' },
  'america/bahia': { lat: -12.9714, lng: -38.5014, city: 'Salvador', region: 'BA', country: 'Brasil', countryCode: 'BR' },
  'america/manaus': { lat: -3.119, lng: -60.0217, city: 'Manaus', region: 'AM', country: 'Brasil', countryCode: 'BR' },
  'america/belem': { lat: -1.4558, lng: -48.4902, city: 'Belém', region: 'PA', country: 'Brasil', countryCode: 'BR' },
  'america/cuiaba': { lat: -15.6014, lng: -56.0979, city: 'Cuiabá', region: 'MT', country: 'Brasil', countryCode: 'BR' },
  'america/campo_grande': { lat: -20.4697, lng: -54.6201, city: 'Campo Grande', region: 'MS', country: 'Brasil', countryCode: 'BR' },
  'america/porto_velho': { lat: -8.7619, lng: -63.9039, city: 'Porto Velho', region: 'RO', country: 'Brasil', countryCode: 'BR' },
  'america/rio_branco': { lat: -9.97499, lng: -67.8243, city: 'Rio Branco', region: 'AC', country: 'Brasil', countryCode: 'BR' },
  'america/boa_vista': { lat: 2.8235, lng: -60.6758, city: 'Boa Vista', region: 'RR', country: 'Brasil', countryCode: 'BR' },
  'america/maceio': { lat: -9.6658, lng: -35.7353, city: 'Maceió', region: 'AL', country: 'Brasil', countryCode: 'BR' },
  'america/araguaina': { lat: -7.1911, lng: -48.2072, city: 'Araguaína', region: 'TO', country: 'Brasil', countryCode: 'BR' },
  'america/new_york': { lat: 40.7128, lng: -74.006, city: 'Nova York', region: 'NY', country: 'EUA', countryCode: 'US' },
  'america/los_angeles': { lat: 34.0522, lng: -118.2437, city: 'Los Angeles', region: 'CA', country: 'EUA', countryCode: 'US' },
  'america/chicago': { lat: 41.8781, lng: -87.6298, city: 'Chicago', region: 'IL', country: 'EUA', countryCode: 'US' },
  'america/buenos_aires': { lat: -34.6037, lng: -58.3816, city: 'Buenos Aires', region: '', country: 'Argentina', countryCode: 'AR' },
  'america/santiago': { lat: -33.4489, lng: -70.6693, city: 'Santiago', region: '', country: 'Chile', countryCode: 'CL' },
  'america/bogota': { lat: 4.711, lng: -74.0721, city: 'Bogotá', region: '', country: 'Colômbia', countryCode: 'CO' },
  'europe/lisbon': { lat: 38.7223, lng: -9.1393, city: 'Lisboa', region: '', country: 'Portugal', countryCode: 'PT' },
  'europe/london': { lat: 51.5074, lng: -0.1278, city: 'Londres', region: '', country: 'Reino Unido', countryCode: 'GB' },
  'europe/madrid': { lat: 40.4168, lng: -3.7038, city: 'Madri', region: '', country: 'Espanha', countryCode: 'ES' },
  'europe/paris': { lat: 48.8566, lng: 2.3522, city: 'Paris', region: '', country: 'França', countryCode: 'FR' },
  'etc/utc': { lat: -15.7939, lng: -47.8828, city: 'Brasília', region: 'DF', country: 'Brasil', countryCode: 'BR' },
  utc: { lat: -15.7939, lng: -47.8828, city: 'Brasília', region: 'DF', country: 'Brasil', countryCode: 'BR' },
};

export function resolveGeoFallbackFromContext(
  cityState?: string,
  timezone?: string,
): InstallationGeoLocation | undefined {
  const nowIso = new Date().toISOString();
  const cs = (cityState || '').trim();
  if (cs) {
    for (const [re, anchor] of CITY_OR_UF_ANCHORS) {
      if (re.test(cs)) {
        return { ...anchor, source: 'city_fallback', updatedAt: nowIso };
      }
    }
  }
  const tz = (timezone || '').trim().toLowerCase();
  if (tz && TIMEZONE_ANCHORS[tz]) {
    return { ...TIMEZONE_ANCHORS[tz], source: 'timezone_fallback', updatedAt: nowIso };
  }
  if (tz.includes('brazil') || tz.includes('sao_paulo')) {
    return { ...TIMEZONE_ANCHORS['america/sao_paulo'], source: 'timezone_fallback', updatedAt: nowIso };
  }
  return undefined;
}

export function formatGeoLabel(geo?: InstallationGeoLocation, fallbackCityState?: string): string {
  if (geo) {
    const parts = [geo.city, geo.region].filter(Boolean);
    if (parts.length > 0) {
      return geo.countryCode && geo.countryCode !== 'BR'
        ? `${parts.join('/')} · ${geo.countryCode}`
        : parts.join('/');
    }
    if (geo.country) return geo.country;
  }
  return fallbackCityState?.trim() || 'Localização não informada';
}

export function hasUsefulContact(contact: InstallationContactInfo): boolean {
  return Boolean(
    contact.companyName.trim() ||
      contact.contactName.trim() ||
      contact.email.trim() ||
      contact.phone.trim(),
  );
}

export function buildCanonicalTrialPayload(payload: SignedTrialPayload): string {
  return JSON.stringify({
    algorithm: 'Ed25519',
    expiresAt: payload.expiresAt,
    hardwareHash: payload.hardwareHash,
    hardwareIdPreview: payload.hardwareIdPreview,
    installerVersion: payload.installerVersion,
    issuedAt: payload.issuedAt,
    keyId: payload.keyId,
    licenseKey: payload.licenseKey,
    ...(payload.paidPlanId ? { paidPlanId: payload.paidPlanId } : {}),
    platform: payload.platform,
    singleUsePerHardware: true,
    ...(payload.tier ? { tier: payload.tier } : {}),
    trialId: payload.trialId,
  });
}

export function evaluateTrialStatus(
  record: Pick<TrialLicensePublicRecord, 'expiresAt' | 'revokedAt'>,
  now: Date = new Date(),
): { status: TrialLicenseStatus; daysRemaining: number } {
  if (record.revokedAt) {
    return { status: 'revoked', daysRemaining: 0 };
  }
  const expMs = Date.parse(record.expiresAt);
  if (!Number.isFinite(expMs) || expMs <= now.getTime()) {
    return { status: 'expired', daysRemaining: 0 };
  }
  const daysRemaining = Math.max(1, Math.ceil((expMs - now.getTime()) / (24 * 60 * 60 * 1000)));
  return { status: 'active', daysRemaining };
}

export function computeInstallationHealth(
  record: Pick<TrialLicensePublicRecord, 'expiresAt' | 'revokedAt' | 'lastVerifiedAt'>,
  now: Date = new Date(),
): InstallationHealthStatus {
  const { status } = evaluateTrialStatus(record, now);
  if (status === 'revoked') return 'revoked';
  if (status === 'expired') return 'expired';
  const lastMs = Date.parse(record.lastVerifiedAt);
  if (!Number.isFinite(lastMs)) return 'offline';
  const ageMin = (now.getTime() - lastMs) / 60_000;
  if (ageMin <= 30) return 'online';
  if (ageMin <= 24 * 60) return 'idle';
  return 'offline';
}

export function buildInstallationCrmNotes(rec: TrialLicensePublicRecord): string {
  const lines = [
    `[Instalador Universal] Licença: ${rec.licenseKey} (${rec.status}, ${rec.daysRemaining}d restantes)`,
    `Hardware: ${rec.hardwareIdPreview} · Assinatura: ${rec.signatureKeyId}`,
    `Sistema: ${rec.platform}${rec.telemetry.osVersion ? ` (${rec.telemetry.osVersion})` : ''}${rec.telemetry.arch ? ` ${rec.telemetry.arch}` : ''}`,
    `Máquina: ${rec.machineLabel} · Instalador v${rec.installerVersion} · Origem: ${rec.telemetry.installSource || 'direct'}`,
  ];
  if (rec.telemetry.cpuModel || rec.telemetry.ramTotalGb) {
    lines.push(
      `Specs: ${rec.telemetry.cpuModel || 'CPU n/d'} (${rec.telemetry.cpuCores || 0} cores) · ${rec.telemetry.ramTotalGb || 0} GB RAM · ${rec.telemetry.diskFreeGb || 0} GB disco livre`,
    );
  }
  if (rec.telemetry.nodeVersion || rec.telemetry.timezone) {
    lines.push(
      `Ambiente: Node ${rec.telemetry.nodeVersion || 'n/d'} · Fuso ${rec.telemetry.timezone || 'n/d'} · IP ${rec.telemetry.ipMasked || 'n/d'}`,
    );
  }
  lines.push(
    `Uso: WhatsApp ${rec.telemetry.whatsappConnected ? 'conectado' : 'aguardando'} · ${rec.telemetry.messagesCount} msg(s) · ${rec.telemetry.leadsCount} lead(s) · ${rec.heartbeatCount} heartbeat(s)`,
  );
  if (rec.geo) {
    lines.push(
      `Mapa: ${formatGeoLabel(rec.geo, rec.contact.cityState)} (${rec.geo.lat}, ${rec.geo.lng})`,
    );
  }
  if (rec.contact.cityState) lines.push(`Localidade: ${rec.contact.cityState}`);
  if (rec.contact.segment) lines.push(`Segmento: ${rec.contact.segment}`);
  if (rec.contact.email) lines.push(`E-mail: ${rec.contact.email}`);
  if (rec.contact.notes) lines.push(`Observações: ${rec.contact.notes}`);
  return lines.join('\n');
}

function escapeCsvCell(raw: unknown): string {
  let str = String(raw ?? '');
  // Neutralize spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildTrialTelemetryCsv(records: ReadonlyArray<TrialLicensePublicRecord>): string {
  const headers = [
    'ID',
    'Licença',
    'Status',
    'Saúde',
    'Dias Restantes',
    'Empresa',
    'Responsável',
    'E-mail',
    'Telefone/WhatsApp',
    'Cidade/UF',
    'Latitude',
    'Longitude',
    'País',
    'Segmento',
    'Hardware (SHA-256)',
    'Plataforma',
    'Versão SO',
    'Arquitetura',
    'Máquina',
    'CPU',
    'Núcleos CPU',
    'RAM (GB)',
    'Disco Livre (GB)',
    'Node.js',
    'Fuso Horário',
    'Idioma',
    'IP Mascarado',
    'Origem',
    'Versão Instalador',
    'WhatsApp Conectado',
    'Mensagens',
    'Leads Internos',
    'Uptime (min)',
    'Ativações',
    'Heartbeats',
    'Criado em',
    'Expira em',
    'Último Sinal',
    'Lead CRM ID',
    'Assinatura Key ID',
    'Observações',
  ];

  const rows = records.map((r) => [
    r.id,
    r.licenseKey,
    r.status,
    r.healthStatus,
    r.daysRemaining,
    r.contact.companyName,
    r.contact.contactName,
    r.contact.email,
    r.contact.phone,
    r.contact.cityState || formatGeoLabel(r.geo),
    r.geo ? r.geo.lat : '',
    r.geo ? r.geo.lng : '',
    r.geo ? r.geo.country : '',
    r.contact.segment,
    r.hardwareIdPreview,
    r.platform,
    r.telemetry.osVersion,
    r.telemetry.arch,
    r.machineLabel,
    r.telemetry.cpuModel,
    r.telemetry.cpuCores,
    r.telemetry.ramTotalGb,
    r.telemetry.diskFreeGb,
    r.telemetry.nodeVersion,
    r.telemetry.timezone,
    r.telemetry.locale,
    r.telemetry.ipMasked,
    r.telemetry.installSource,
    r.installerVersion,
    r.telemetry.whatsappConnected ? 'Sim' : 'Não',
    r.telemetry.messagesCount,
    r.telemetry.leadsCount,
    r.telemetry.uptimeMinutes,
    r.activationCount,
    r.heartbeatCount,
    r.issuedAt,
    r.expiresAt,
    r.lastVerifiedAt,
    r.crmLeadId ?? '',
    r.signatureKeyId,
    r.contact.notes,
  ]);

  const lines = [
    headers.map(escapeCsvCell).join(';'),
    ...rows.map((row) => row.map(escapeCsvCell).join(';')),
  ];
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function buildStorePublicInfo(config: TrialLicenseConfig): TrialStorePublicInfo {
  return {
    trialDays: config.trialDays,
    storeCheckoutUrl: config.storeCheckoutUrl || '',
    storeSupportWhatsApp: config.storeSupportWhatsApp || '',
    storePriceLabel: config.storePriceLabel || 'A partir de R$ 97/mês',
    allowSelfExtensionRequest: config.allowSelfExtensionRequest !== false,
    extensionRequestDefaultDays: config.extensionRequestDefaultDays || 7,
    installerPublicUrl: config.installerPublicUrl || '',
  };
}

export function buildStoreWhatsAppLink(
  whatsappRaw: string | undefined,
  message: string,
): string {
  const digits = String(whatsappRaw || '').replace(/\D+/g, '');
  if (digits.length < 10 || digits.length > 15) return '';
  const normalized = digits.startsWith('55') || digits.length > 11 ? digits : `55${digits}`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function validateTrialConfigPatch(
  raw: unknown,
  current: TrialLicenseConfig,
): { ok: true; config: TrialLicenseConfig } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Configuração de licença de teste inválida.' };
  }
  const body = raw as Record<string, unknown>;
  let trialDays = current.trialDays;
  if (body.trialDays !== undefined) {
    const parsed = Number(body.trialDays);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 90) {
      return { ok: false, error: 'Os dias de teste devem estar entre 1 e 90.' };
    }
    trialDays = parsed;
  }

  let extensionRequestDefaultDays = current.extensionRequestDefaultDays ?? 7;
  if (body.extensionRequestDefaultDays !== undefined) {
    const parsed = Number(body.extensionRequestDefaultDays);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 90) {
      return { ok: false, error: 'Os dias padrão de prorrogação devem estar entre 1 e 90.' };
    }
    extensionRequestDefaultDays = parsed;
  }

  const validateOptionalHttpUrl = (
    val: unknown,
    fallback: string,
    label: string,
  ): { ok: true; value: string } | { ok: false; error: string } => {
    if (typeof val !== 'string') return { ok: true, value: fallback };
    const trimmed = val.trim();
    if (trimmed === '') return { ok: true, value: '' };
    try {
      const u = new URL(trimmed);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') {
        return { ok: false, error: `${label} deve usar http ou https.` };
      }
      return { ok: true, value: trimmed.slice(0, 300) };
    } catch {
      return { ok: false, error: `${label} inválida.` };
    }
  };

  const installerUrlRes = validateOptionalHttpUrl(
    body.installerPublicUrl,
    current.installerPublicUrl,
    'A URL pública do instalador',
  );
  if (!installerUrlRes.ok) return installerUrlRes;

  const checkoutUrlRes = validateOptionalHttpUrl(
    body.storeCheckoutUrl,
    current.storeCheckoutUrl || '',
    'A URL de checkout/compra da loja',
  );
  if (!checkoutUrlRes.ok) return checkoutUrlRes;

  let storeSupportWhatsApp = current.storeSupportWhatsApp || '';
  if (typeof body.storeSupportWhatsApp === 'string') {
    const digits = body.storeSupportWhatsApp.replace(/\D+/g, '').slice(0, 15);
    if (digits && digits.length < 10) {
      return { ok: false, error: 'O WhatsApp comercial deve ter ao menos 10 dígitos (DDD + número).' };
    }
    storeSupportWhatsApp = digits;
  }

  const storePriceLabel =
    typeof body.storePriceLabel === 'string'
      ? body.storePriceLabel.trim().slice(0, 60)
      : current.storePriceLabel || 'A partir de R$ 97/mês';

  return {
    ok: true,
    config: {
      enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
      trialDays,
      enforceHardwareLock:
        typeof body.enforceHardwareLock === 'boolean'
          ? body.enforceHardwareLock
          : current.enforceHardwareLock,
      requireDigitalSignature:
        typeof body.requireDigitalSignature === 'boolean'
          ? body.requireDigitalSignature
          : current.requireDigitalSignature,
      installerPublicUrl: installerUrlRes.value,
      storeCheckoutUrl: checkoutUrlRes.value,
      storeSupportWhatsApp,
      storePriceLabel,
      allowSelfExtensionRequest:
        typeof body.allowSelfExtensionRequest === 'boolean'
          ? body.allowSelfExtensionRequest
          : current.allowSelfExtensionRequest !== false,
      extensionRequestDefaultDays,
      updatedAt: new Date().toISOString(),
    },
  };
}
