import type { TenantRecord } from './tenants.js';

export type TenantApkDefaultSection = 'conversas' | 'dashboard_ia' | 'crm' | 'followup';

export interface TenantAndroidAppConfig {
  appName: string;
  shortName: string;
  packageId: string;
  themeColor: string;
  backgroundColor: string;
  versionName: string;
  versionCode: number;
  serverUrl: string;
  defaultSection: TenantApkDefaultSection;
  sha256Fingerprints: string[];
  updatedAt: string;
}

export interface TenantAndroidAppMetadata {
  tenantId: string;
  tenantSlug: string;
  companyName: string;
  config: TenantAndroidAppConfig;
  installUrl: string;
  manifestUrl: string;
  icon192Url: string;
  icon512Url: string;
  iconMaskableUrl: string;
  appleTouchIconUrl: string;
  assetLinksUrl: string;
  zipFilename: string;
  apkSuggestedFilename: string;
  hasDigitalAssetLinks: boolean;
}

export const ALLOWED_APK_SECTIONS: readonly TenantApkDefaultSection[] = [
  'conversas',
  'dashboard_ia',
  'crm',
  'followup',
];

export const ALLOWED_APK_ICON_SIZES = [180, 192, 512] as const;
export type AllowedApkIconSize = (typeof ALLOWED_APK_ICON_SIZES)[number];

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const PACKAGE_ID_RE = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){2,6}$/;
const VERSION_NAME_RE = /^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.]+)?$/;
const SHA256_FINGERPRINT_RE = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;
const MAX_FINGERPRINTS = 5;

function stripControlChars(input: string): string {
  // eslint-disable-next-line no-control-regex
  return input.replace(/[\x00-\x1f\x7f]/g, '').trim();
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function sanitizeApkSlug(raw: string): string {
  const cleaned = stripControlChars(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'tenant';
}

export function buildPackageSegmentFromSlug(slug: string): string {
  const clean = sanitizeApkSlug(slug).replace(/-/g, '_').replace(/_+/g, '_');
  const trimmed = clean.replace(/^_+|_+$/g, '');
  if (!trimmed) return 'app';
  const prefixed = /^[a-z]/.test(trimmed) ? trimmed : `t_${trimmed}`;
  return prefixed.slice(0, 28);
}

export function buildDefaultPackageId(slug: string): string {
  return `br.com.zapsaas.${buildPackageSegmentFromSlug(slug)}`;
}

export function buildShortAppName(name: string): string {
  const cleaned = stripControlChars(name);
  if (!cleaned) return 'ZapSaaS';
  if (cleaned.length <= 12) return cleaned;
  const firstWord = cleaned.split(/\s+/)[0] ?? cleaned;
  if (firstWord.length >= 3 && firstWord.length <= 12) return firstWord;
  return cleaned.slice(0, 12).trim();
}

export function extractMonogram(name: string): string {
  const words = stripControlChars(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return 'ZP';
}

export function isValidApkServerUrl(raw: string): boolean {
  const trimmed = stripControlChars(raw);
  if (!trimmed || trimmed.length > 300) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) return false;
    if (parsed.protocol === 'https:') {
      return Boolean(parsed.hostname);
    }
    if (parsed.protocol === 'http:') {
      const host = parsed.hostname.toLowerCase();
      return host === 'localhost' || host === '127.0.0.1';
    }
    return false;
  } catch {
    return false;
  }
}

export function normalizeApkServerUrl(raw: string, fallback: string): string {
  const candidate = stripControlChars(raw).replace(/\/+$/, '');
  if (isValidApkServerUrl(candidate)) return candidate;
  const fb = stripControlChars(fallback).replace(/\/+$/, '');
  if (isValidApkServerUrl(fb)) return fb;
  return 'http://localhost:3000';
}

export function normalizeSha256Fingerprint(raw: string): string | null {
  const clean = stripControlChars(raw).toUpperCase().replace(/\s+/g, '');
  if (!clean) return null;
  // Accept raw 64 hex chars and format with colons
  const hexOnly = clean.replace(/:/g, '');
  if (/^[0-9A-F]{64}$/.test(hexOnly)) {
    const formatted = hexOnly.match(/.{2}/g)?.join(':') ?? '';
    return SHA256_FINGERPRINT_RE.test(formatted) ? formatted : null;
  }
  return SHA256_FINGERPRINT_RE.test(clean) ? clean : null;
}

export function resolveDefaultTenantApkConfig(
  tenant: Pick<TenantRecord, 'slug' | 'companyName' | 'androidAppConfig'>,
  baseUrl: string,
): TenantAndroidAppConfig {
  const existing = tenant.androidAppConfig;
  const cleanCompany = stripControlChars(tenant.companyName).slice(0, 40) || 'ZapSaaSPro';
  const defaultAppName = `${cleanCompany} Equipe`.slice(0, 48);
  const safeBaseUrl = normalizeApkServerUrl(baseUrl, 'http://localhost:3000');
  const defaultPkg = buildDefaultPackageId(tenant.slug);

  if (!existing) {
    return {
      appName: defaultAppName,
      shortName: buildShortAppName(cleanCompany),
      packageId: defaultPkg,
      themeColor: '#047857',
      backgroundColor: '#0f172a',
      versionName: '1.0.0',
      versionCode: 1,
      serverUrl: safeBaseUrl,
      defaultSection: 'conversas',
      sha256Fingerprints: [],
      updatedAt: new Date(0).toISOString(),
    };
  }

  return {
    appName: stripControlChars(existing.appName || defaultAppName).slice(0, 48) || defaultAppName,
    shortName: buildShortAppName(existing.shortName || cleanCompany),
    packageId: PACKAGE_ID_RE.test(existing.packageId) ? existing.packageId : defaultPkg,
    themeColor: HEX_COLOR_RE.test(existing.themeColor) ? existing.themeColor.toLowerCase() : '#047857',
    backgroundColor: HEX_COLOR_RE.test(existing.backgroundColor)
      ? existing.backgroundColor.toLowerCase()
      : '#0f172a',
    versionName: VERSION_NAME_RE.test(existing.versionName) ? existing.versionName : '1.0.0',
    versionCode:
      Number.isInteger(existing.versionCode) && existing.versionCode >= 1 && existing.versionCode <= 999999
        ? existing.versionCode
        : 1,
    serverUrl: normalizeApkServerUrl(existing.serverUrl, safeBaseUrl),
    defaultSection: ALLOWED_APK_SECTIONS.includes(existing.defaultSection)
      ? existing.defaultSection
      : 'conversas',
    sha256Fingerprints: Array.isArray(existing.sha256Fingerprints)
      ? Array.from(
          new Set(
            existing.sha256Fingerprints
              .map((fp) => normalizeSha256Fingerprint(String(fp)))
              .filter((fp): fp is string => Boolean(fp)),
          ),
        ).slice(0, MAX_FINGERPRINTS)
      : [],
    updatedAt:
      typeof existing.updatedAt === 'string' && existing.updatedAt.trim()
        ? existing.updatedAt
        : new Date(0).toISOString(),
  };
}

export type ValidateApkPatchResult =
  | { ok: true; config: TenantAndroidAppConfig }
  | { ok: false; error: string };

export function validateTenantApkConfigPatch(
  raw: unknown,
  current: TenantAndroidAppConfig,
): ValidateApkPatchResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Dados de configuração do app Android inválidos.' };
  }
  const input = raw as Record<string, unknown>;
  const next: TenantAndroidAppConfig = {
    ...current,
    sha256Fingerprints: [...current.sha256Fingerprints],
  };

  if (input.appName !== undefined) {
    if (typeof input.appName !== 'string') {
      return { ok: false, error: 'Nome do aplicativo inválido.' };
    }
    const clean = stripControlChars(input.appName);
    if (clean.length < 2 || clean.length > 48) {
      return { ok: false, error: 'O nome do aplicativo deve ter entre 2 e 48 caracteres.' };
    }
    next.appName = clean;
  }

  if (input.shortName !== undefined) {
    if (typeof input.shortName !== 'string') {
      return { ok: false, error: 'Nome curto inválido.' };
    }
    const clean = stripControlChars(input.shortName);
    if (clean.length < 2 || clean.length > 12) {
      return { ok: false, error: 'O nome curto do ícone deve ter entre 2 e 12 caracteres.' };
    }
    next.shortName = clean;
  }

  if (input.packageId !== undefined) {
    if (typeof input.packageId !== 'string') {
      return { ok: false, error: 'Identificador de pacote inválido.' };
    }
    const clean = stripControlChars(input.packageId).toLowerCase();
    if (!PACKAGE_ID_RE.test(clean) || clean.length > 80) {
      return {
        ok: false,
        error: 'Identificador de pacote inválido. Use o formato ex.: br.com.zapsaas.sua_empresa',
      };
    }
    next.packageId = clean;
  }

  if (input.themeColor !== undefined) {
    if (typeof input.themeColor !== 'string' || !HEX_COLOR_RE.test(input.themeColor.trim())) {
      return { ok: false, error: 'Cor principal inválida. Use hexadecimal (#047857).' };
    }
    next.themeColor = input.themeColor.trim().toLowerCase();
  }

  if (input.backgroundColor !== undefined) {
    if (
      typeof input.backgroundColor !== 'string' ||
      !HEX_COLOR_RE.test(input.backgroundColor.trim())
    ) {
      return { ok: false, error: 'Cor de fundo inválida. Use hexadecimal (#0f172a).' };
    }
    next.backgroundColor = input.backgroundColor.trim().toLowerCase();
  }

  if (input.versionName !== undefined) {
    if (typeof input.versionName !== 'string' || !VERSION_NAME_RE.test(input.versionName.trim())) {
      return { ok: false, error: 'Versão inválida. Use o formato semântico (ex.: 1.0.0).' };
    }
    next.versionName = input.versionName.trim();
  }

  if (input.versionCode !== undefined) {
    const code = Number(input.versionCode);
    if (!Number.isInteger(code) || code < 1 || code > 999999) {
      return { ok: false, error: 'Código da versão deve ser um inteiro entre 1 e 999999.' };
    }
    next.versionCode = code;
  }

  if (input.serverUrl !== undefined) {
    if (typeof input.serverUrl !== 'string' || !isValidApkServerUrl(input.serverUrl)) {
      return {
        ok: false,
        error: 'URL do servidor inválida. Use https:// (ou http://localhost apenas em testes locais).',
      };
    }
    next.serverUrl = stripControlChars(input.serverUrl).replace(/\/+$/, '');
  }

  if (input.defaultSection !== undefined) {
    if (
      typeof input.defaultSection !== 'string' ||
      !ALLOWED_APK_SECTIONS.includes(input.defaultSection as TenantApkDefaultSection)
    ) {
      return { ok: false, error: 'Tela inicial inválida para o aplicativo.' };
    }
    next.defaultSection = input.defaultSection as TenantApkDefaultSection;
  }

  if (input.sha256Fingerprints !== undefined) {
    if (!Array.isArray(input.sha256Fingerprints)) {
      return { ok: false, error: 'Lista de impressões digitais SHA-256 inválida.' };
    }
    if (input.sha256Fingerprints.length > MAX_FINGERPRINTS) {
      return { ok: false, error: `Informe no máximo ${MAX_FINGERPRINTS} impressões digitais SHA-256.` };
    }
    const normalized: string[] = [];
    for (const item of input.sha256Fingerprints) {
      if (typeof item !== 'string') {
        return { ok: false, error: 'Impressão digital SHA-256 inválida.' };
      }
      if (!item.trim()) continue;
      const fp = normalizeSha256Fingerprint(item);
      if (!fp) {
        return {
          ok: false,
          error:
            'Impressão digital SHA-256 inválida. Use 64 caracteres hexadecimais (com ou sem dois-pontos).',
        };
      }
      if (!normalized.includes(fp)) normalized.push(fp);
    }
    next.sha256Fingerprints = normalized;
  }

  next.updatedAt = new Date().toISOString();
  return { ok: true, config: next };
}

export function buildTenantApkInstallUrl(
  baseUrl: string,
  tenantSlug: string,
  defaultSection: TenantApkDefaultSection = 'conversas',
): string {
  const safeBase = normalizeApkServerUrl(baseUrl, 'http://localhost:3000');
  const safeSlug = sanitizeApkSlug(tenantSlug);
  const url = new URL('/app', safeBase);
  url.searchParams.set('tenant', safeSlug);
  url.searchParams.set('section', defaultSection);
  url.searchParams.set('source', 'apk');
  return url.toString();
}

export function buildSafeApkDownloadFilename(slug: string, suffix: string): string {
  const safeSlug = sanitizeApkSlug(slug);
  const safeSuffix = suffix.replace(/[^a-zA-Z0-9._-]/g, '');
  return `${safeSlug}-${safeSuffix}`;
}

export function buildTenantAndroidAppMetadata(
  tenant: Pick<TenantRecord, 'id' | 'slug' | 'companyName' | 'androidAppConfig'>,
  baseUrl: string,
): TenantAndroidAppMetadata {
  const config = resolveDefaultTenantApkConfig(tenant, baseUrl);
  const safeBase = config.serverUrl;
  const encodedId = encodeURIComponent(tenant.id);
  const safeSlug = sanitizeApkSlug(tenant.slug);
  return {
    tenantId: tenant.id,
    tenantSlug: safeSlug,
    companyName: tenant.companyName,
    config,
    installUrl: buildTenantApkInstallUrl(safeBase, safeSlug, config.defaultSection),
    manifestUrl: `${safeBase}/api/tenants/${encodedId}/apk/manifest.webmanifest`,
    icon192Url: `${safeBase}/api/tenants/${encodedId}/apk/icon/192.png`,
    icon512Url: `${safeBase}/api/tenants/${encodedId}/apk/icon/512.png`,
    iconMaskableUrl: `${safeBase}/api/tenants/${encodedId}/apk/icon/512.png?maskable=1`,
    appleTouchIconUrl: `${safeBase}/api/tenants/${encodedId}/apk/icon/180.png`,
    assetLinksUrl: `${safeBase}/.well-known/assetlinks.json`,
    zipFilename: buildSafeApkDownloadFilename(safeSlug, `android-apk-kit-v${config.versionName}.zip`),
    apkSuggestedFilename: buildSafeApkDownloadFilename(safeSlug, `equipe-v${config.versionName}.apk`),
    hasDigitalAssetLinks: config.sha256Fingerprints.length > 0,
  };
}

export function buildTenantWebManifest(
  tenant: Pick<TenantRecord, 'id' | 'slug' | 'companyName' | 'androidAppConfig'>,
  baseUrl: string,
) {
  const config = resolveDefaultTenantApkConfig(tenant, baseUrl);
  const safeSlug = sanitizeApkSlug(tenant.slug);
  const encodedId = encodeURIComponent(tenant.id);
  const startUrl = `/app?tenant=${encodeURIComponent(safeSlug)}&section=${encodeURIComponent(config.defaultSection)}&source=apk`;

  return {
    id: `/app?tenant=${encodeURIComponent(safeSlug)}`,
    name: config.appName,
    short_name: config.shortName,
    description: `Aplicativo de atendimento e CRM para colaboradores de ${stripControlChars(tenant.companyName) || 'sua empresa'}.`,
    lang: 'pt-BR',
    dir: 'ltr',
    start_url: startUrl,
    scope: '/',
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    orientation: 'portrait',
    theme_color: config.themeColor,
    background_color: config.backgroundColor,
    categories: ['business', 'productivity'],
    icons: [
      {
        src: `/api/tenants/${encodedId}/apk/icon/192.png`,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `/api/tenants/${encodedId}/apk/icon/512.png`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `/api/tenants/${encodedId}/apk/icon/512.png?maskable=1`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Conversas',
        short_name: 'Conversas',
        url: `/app?tenant=${encodeURIComponent(safeSlug)}&section=conversas&source=apk`,
        icons: [
          {
            src: `/api/tenants/${encodedId}/apk/icon/192.png`,
            sizes: '192x192',
            type: 'image/png',
          },
        ],
      },
      {
        name: 'Funil CRM',
        short_name: 'CRM',
        url: `/app?tenant=${encodeURIComponent(safeSlug)}&section=crm&source=apk`,
        icons: [
          {
            src: `/api/tenants/${encodedId}/apk/icon/192.png`,
            sizes: '192x192',
            type: 'image/png',
          },
        ],
      },
      {
        name: 'Follow-up',
        short_name: 'Follow-up',
        url: `/app?tenant=${encodeURIComponent(safeSlug)}&section=followup&source=apk`,
        icons: [
          {
            src: `/api/tenants/${encodedId}/apk/icon/192.png`,
            sizes: '192x192',
            type: 'image/png',
          },
        ],
      },
    ],
  };
}

export interface AssetLinkEntry {
  relation: string[];
  target: {
    namespace: 'android_app';
    package_name: string;
    sha256_cert_fingerprints: string[];
  };
}

export function buildAssetLinksEntries(
  tenants: Array<Pick<TenantRecord, 'slug' | 'companyName' | 'androidAppConfig'>>,
  baseUrl: string,
): AssetLinkEntry[] {
  const entries: AssetLinkEntry[] = [];
  for (const tenant of tenants) {
    const cfg = resolveDefaultTenantApkConfig(tenant, baseUrl);
    if (cfg.sha256Fingerprints.length === 0) continue;
    entries.push({
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: cfg.packageId,
        sha256_cert_fingerprints: cfg.sha256Fingerprints,
      },
    });
  }
  return entries;
}

export function buildTwaManifestJson(
  tenant: Pick<TenantRecord, 'id' | 'slug' | 'companyName' | 'androidAppConfig'>,
  baseUrl: string,
) {
  const cfg = resolveDefaultTenantApkConfig(tenant, baseUrl);
  const parsed = new URL(cfg.serverUrl);
  const safeSlug = sanitizeApkSlug(tenant.slug);
  const encodedId = encodeURIComponent(tenant.id);
  const startPath = `/app?tenant=${encodeURIComponent(safeSlug)}&section=${encodeURIComponent(cfg.defaultSection)}&source=apk`;

  return {
    packageId: cfg.packageId,
    host: parsed.host,
    name: cfg.appName,
    launcherName: cfg.shortName,
    display: 'standalone',
    themeColor: cfg.themeColor,
    themeColorDark: cfg.backgroundColor,
    navigationColor: cfg.backgroundColor,
    navigationColorDark: cfg.backgroundColor,
    navigationDividerColor: cfg.backgroundColor,
    navigationDividerColorDark: cfg.backgroundColor,
    backgroundColor: cfg.backgroundColor,
    enableNotifications: true,
    startUrl: startPath,
    iconUrl: `${cfg.serverUrl}/api/tenants/${encodedId}/apk/icon/512.png`,
    maskableIconUrl: `${cfg.serverUrl}/api/tenants/${encodedId}/apk/icon/512.png?maskable=1`,
    splashScreenFadeOutDuration: 300,
    signingKey: {
      path: './android.keystore',
      alias: 'android',
    },
    appVersionName: cfg.versionName,
    appVersionCode: cfg.versionCode,
    shortcuts: [],
    generatorApp: 'zapsaaspro-apk-kit',
    webManifestUrl: `${cfg.serverUrl}/api/tenants/${encodedId}/apk/manifest.webmanifest`,
    fallbackType: 'webview',
    features: {},
    alphaDependencies: {
      enabled: false,
    },
    enableSiteSettingsShortcut: true,
    isChromeOSOnly: false,
    isMetaQuest: false,
    minSdkVersion: 23,
    orientation: 'portrait',
    fingerprints: cfg.sha256Fingerprints.map((value) => ({ name: 'release', value })),
  };
}

function darkenHex(hex: string, factor = 0.72): string {
  const clean = HEX_COLOR_RE.test(hex) ? hex.slice(1) : '047857';
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/**
 * Generates a crisp, tenant-branded SVG app icon.
 * - `maskable: true` renders full-bleed background with artwork safely inside the central 72% circle.
 * - `maskable: false` renders a modern rounded squircle suitable for `any` purpose and Apple touch icon.
 */
export function buildTenantAppIconSvg(options: {
  companyName: string;
  themeColor: string;
  backgroundColor?: string;
  maskable?: boolean;
  size?: number;
}): string {
  const size = options.size ?? 512;
  const theme = HEX_COLOR_RE.test(options.themeColor) ? options.themeColor : '#047857';
  const themeDark = darkenHex(theme, 0.65);
  const bg = options.backgroundColor && HEX_COLOR_RE.test(options.backgroundColor)
    ? options.backgroundColor
    : '#0f172a';
  const monogram = escapeXml(extractMonogram(options.companyName));
  const maskable = Boolean(options.maskable);

  const shape = maskable
    ? `<rect x="0" y="0" width="512" height="512" fill="url(#bgGrad)"/>`
    : `<rect x="24" y="24" width="464" height="464" rx="112" fill="url(#bgGrad)"/>
       <rect x="30" y="30" width="452" height="452" rx="106" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="6"/>`;

  const innerScale = maskable ? 'transform="translate(256 256) scale(0.76) translate(-256 -256)"' : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${theme}"/>
      <stop offset="100%" stop-color="${themeDark}"/>
    </linearGradient>
    <linearGradient id="accentGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#fdba74"/>
      <stop offset="100%" stop-color="#f97316"/>
    </linearGradient>
  </defs>
  ${shape}
  <g ${innerScale}>
    <circle cx="256" cy="240" r="140" fill="${bg}" fill-opacity="0.28"/>
    <ellipse cx="256" cy="112" rx="156" ry="42" fill="#ffffff" fill-opacity="0.12"/>
    <text x="256" y="286" text-anchor="middle" font-family="DejaVu Sans, Liberation Sans, Arial, sans-serif" font-size="168" font-weight="700" fill="#ffffff" letter-spacing="-4">${monogram}</text>
    <path d="M168 366 Q256 410 344 366" fill="none" stroke="#ffffff" stroke-opacity="0.88" stroke-width="18" stroke-linecap="round"/>
    <circle cx="384" cy="132" r="38" fill="url(#accentGrad)" stroke="#ffffff" stroke-width="10"/>
    <circle cx="384" cy="132" r="12" fill="#ffffff"/>
  </g>
</svg>`;
}
