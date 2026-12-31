export type ProductionStage = 'producao' | 'staging' | 'homologacao';
export type AnnouncementSeverity = 'info' | 'warning' | 'critical';
export type ProductionLogLevel = 'error' | 'warn' | 'info' | 'debug';
export type LandingMainDemoMode = 'video' | 'reel' | 'hidden';

export interface LandingMediaVisibilityConfig {
  mainDemoMode: LandingMainDemoMode;
  mainDemoCustomMp4Url: string;
  mainDemoCustomPosterUrl: string;
  showTwinPhoneVideo: boolean;
  showMcpVideoSection: boolean;
  showCalendarVideoSection: boolean;
}

export type ProductionSubsystemKey =
  | 'allowNewTenantSignups'
  | 'allowAiReplies'
  | 'allowWhatsappDispatch'
  | 'allowBroadcastCampaigns'
  | 'allowWebhooksOutbound'
  | 'allowPublicVisualSearch'
  | 'strictLicenseEnforcement';

export interface ProductionControlConfig {
  stage: ProductionStage;
  appName: string;
  primaryDomain: string;
  apiDomain: string;
  supportEmail: string;
  timezone: string;
  releaseTag: string;

  maintenanceMode: boolean;
  maintenanceTitle: string;
  maintenanceMessage: string;
  maintenanceEta: string;

  announcementEnabled: boolean;
  announcementSeverity: AnnouncementSeverity;
  announcementText: string;

  // Live subsystem kill-switches (true = operational, false = paused)
  allowNewTenantSignups: boolean;
  allowAiReplies: boolean;
  allowWhatsappDispatch: boolean;
  allowBroadcastCampaigns: boolean;
  allowWebhooksOutbound: boolean;
  allowPublicVisualSearch: boolean;
  strictLicenseEnforcement: boolean;

  // Security, traffic & backup policy
  allowedCorsOrigins: string[];
  enforceHttpsHsts: boolean;
  apiRateLimitPerMinute: number;
  maxRequestBodyMb: number;
  logLevel: ProductionLogLevel;
  autoBackupIntervalHours: number;
  backupRetentionDays: number;

  // Landing page media & video visibility
  landingMedia: LandingMediaVisibilityConfig;

  updatedAt: string;
  updatedBy: string;
}

export interface PublicProductionStatus {
  stage: ProductionStage;
  appName: string;
  releaseTag: string;
  maintenanceMode: boolean;
  maintenanceTitle: string;
  maintenanceMessage: string;
  maintenanceEta: string;
  announcementEnabled: boolean;
  announcementSeverity: AnnouncementSeverity;
  announcementText: string;
  allowNewTenantSignups: boolean;
  landingMedia: LandingMediaVisibilityConfig;
  updatedAt: string;
}

export interface ProductionChangeEvent {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  summary: string;
  changedFields: string[];
}

export interface ProductionBackupRecord {
  filename: string;
  createdAt: string;
  createdBy: string;
  sizeBytes: number;
  sections: string[];
}

export interface ProductionReadinessCheck {
  id: string;
  category: 'dominio' | 'seguranca' | 'operacao' | 'integracoes' | 'backup';
  status: 'ok' | 'warning' | 'critical';
  title: string;
  detail: string;
  actionTab?: 'env_config' | 'license_tunnel' | 'gateways' | 'studio';
}

export interface ProductionReadinessReport {
  score: number;
  grade: 'pronto' | 'atencao' | 'critico';
  passedCount: number;
  warningCount: number;
  criticalCount: number;
  checks: ProductionReadinessCheck[];
}

export interface ProductionRuntimeMetrics {
  nodeVersion: string;
  platform: string;
  pid: number;
  uptimeSeconds: number;
  memoryRssMb: number;
  heapUsedMb: number;
  heapTotalMb: number;
  cpuCount: number;
  loadAvg1m: number;
  dataDirBytes: number;
  dataFilesCount: number;
  licenseOnlyModeActive: boolean;
  whatsappConnected: boolean;
  geminiConfigured: boolean;
  tenantsTotal: number;
  tenantsActiveOrTrial: number;
}

export const ALLOWED_TIMEZONES = [
  'America/Sao_Paulo',
  'America/Fortaleza',
  'America/Manaus',
  'America/Cuiaba',
  'UTC',
  'Europe/Lisbon',
] as const;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RELEASE_TAG_REGEX = /^[a-zA-Z0-9._-]{1,40}$/;

export function createDefaultLandingMediaConfig(): LandingMediaVisibilityConfig {
  return {
    mainDemoMode: 'video',
    mainDemoCustomMp4Url: '',
    mainDemoCustomPosterUrl: '',
    showTwinPhoneVideo: true,
    showMcpVideoSection: true,
    showCalendarVideoSection: true,
  };
}

export function normalizeLandingMediaConfig(raw: unknown): LandingMediaVisibilityConfig {
  const defaults = createDefaultLandingMediaConfig();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return defaults;
  }
  const obj = raw as Record<string, unknown>;
  const mode: LandingMainDemoMode =
    obj.mainDemoMode === 'video' || obj.mainDemoMode === 'reel' || obj.mainDemoMode === 'hidden'
      ? obj.mainDemoMode
      : defaults.mainDemoMode;

  const mp4Check =
    typeof obj.mainDemoCustomMp4Url === 'string'
      ? validateMediaUrl(obj.mainDemoCustomMp4Url)
      : { valid: true as const, url: '' };
  const posterCheck =
    typeof obj.mainDemoCustomPosterUrl === 'string'
      ? validateMediaUrl(obj.mainDemoCustomPosterUrl)
      : { valid: true as const, url: '' };

  return {
    mainDemoMode: mode,
    mainDemoCustomMp4Url: mp4Check.valid ? mp4Check.url : '',
    mainDemoCustomPosterUrl: posterCheck.valid ? posterCheck.url : '',
    showTwinPhoneVideo:
      typeof obj.showTwinPhoneVideo === 'boolean'
        ? obj.showTwinPhoneVideo
        : defaults.showTwinPhoneVideo,
    showMcpVideoSection:
      typeof obj.showMcpVideoSection === 'boolean'
        ? obj.showMcpVideoSection
        : defaults.showMcpVideoSection,
    showCalendarVideoSection:
      typeof obj.showCalendarVideoSection === 'boolean'
        ? obj.showCalendarVideoSection
        : defaults.showCalendarVideoSection,
  };
}

export function validateMediaUrl(
  raw: string,
): { valid: true; url: string } | { valid: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, url: '' };
  }
  if (trimmed.length > 500) {
    return { valid: false, error: 'URL de mídia muito longa (máximo de 500 caracteres).' };
  }
  if (/[\u0000-\u001F\u007F\s]/.test(trimmed)) {
    return { valid: false, error: 'URL de mídia não pode conter espaços ou caracteres de controle.' };
  }
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.includes('\\')) {
      return { valid: false, error: 'Caminho relativo inválido. Use /caminho/arquivo.mp4.' };
    }
    return { valid: true, url: trimmed };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      error: 'URL de mídia inválida. Use https://... ou um caminho relativo começando com /.',
    };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Credenciais embutidas na URL de mídia não são permitidas.' };
  }
  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      error: 'Use protocolo HTTPS (https://...) ou caminho relativo (/...) para vídeos e capas.',
    };
  }
  return { valid: true, url: parsed.toString() };
}

export function createDefaultProductionControlConfig(
  nowIso: string = new Date().toISOString(),
): ProductionControlConfig {
  return {
    stage: 'producao',
    appName: 'ZapSaaSPro',
    primaryDomain: '',
    apiDomain: '',
    supportEmail: 'suporte@zapsaaspro.com.br',
    timezone: 'America/Sao_Paulo',
    releaseTag: 'v3.2.0-prod',

    maintenanceMode: false,
    maintenanceTitle: 'Sistema em manutenção programada',
    maintenanceMessage:
      'Estamos aplicando melhorias no ambiente de produção. Voltaremos em instantes sem perda de dados.',
    maintenanceEta: '',

    announcementEnabled: false,
    announcementSeverity: 'info',
    announcementText: '',

    allowNewTenantSignups: true,
    allowAiReplies: true,
    allowWhatsappDispatch: true,
    allowBroadcastCampaigns: true,
    allowWebhooksOutbound: true,
    allowPublicVisualSearch: true,
    strictLicenseEnforcement: true,

    allowedCorsOrigins: [],
    enforceHttpsHsts: true,
    apiRateLimitPerMinute: 180,
    maxRequestBodyMb: 25,
    logLevel: 'info',
    autoBackupIntervalHours: 24,
    backupRetentionDays: 30,

    landingMedia: createDefaultLandingMediaConfig(),

    updatedAt: nowIso,
    updatedBy: 'sistema',
  };
}

export function extractPublicProductionStatus(
  config: ProductionControlConfig,
): PublicProductionStatus {
  return {
    stage: config.stage,
    appName: config.appName,
    releaseTag: config.releaseTag,
    maintenanceMode: config.maintenanceMode,
    maintenanceTitle: config.maintenanceTitle,
    maintenanceMessage: config.maintenanceMessage,
    maintenanceEta: config.maintenanceEta,
    announcementEnabled: config.announcementEnabled,
    announcementSeverity: config.announcementSeverity,
    announcementText: config.announcementText,
    allowNewTenantSignups: config.allowNewTenantSignups,
    landingMedia: { ...normalizeLandingMediaConfig(config.landingMedia) },
    updatedAt: config.updatedAt,
  };
}

export function validateOriginUrl(
  raw: string,
  options: { allowLocalhost?: boolean } = {},
): { valid: true; origin: string } | { valid: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, origin: '' };
  }
  if (trimmed === '*' || trimmed.includes('*')) {
    return {
      valid: false,
      error: 'Wildcard (*) não é permitido em origens CORS ou domínios de produção.',
    };
  }
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return {
      valid: false,
      error: `URL/origem inválida: "${trimmed}". Use formato https://app.suaempresa.com.br.`,
    };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Credenciais embutidas na URL não são permitidas.' };
  }
  const host = parsed.hostname.toLowerCase();
  const isLocal = host === 'localhost' || host === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(options.allowLocalhost && isLocal && parsed.protocol === 'http:')) {
    return {
      valid: false,
      error: 'Use protocolo HTTPS para domínios e origens de produção.',
    };
  }
  if (!options.allowLocalhost && isLocal) {
    return {
      valid: false,
      error: 'Domínio principal de produção não pode apontar para localhost/127.0.0.1.',
    };
  }
  return { valid: true, origin: parsed.origin.toLowerCase() };
}

function sanitizeText(raw: unknown, maxLen: number): string {
  return String(raw ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function validateProductionControlPatch(
  current: ProductionControlConfig,
  raw: unknown,
  actor = 'superadmin',
):
  | { valid: true; next: ProductionControlConfig; changedFields: string[] }
  | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Payload de configuração de produção inválido.' };
  }
  const body = raw as Record<string, unknown>;
  const next: ProductionControlConfig = {
    ...current,
    landingMedia: { ...normalizeLandingMediaConfig(current.landingMedia) },
  };
  const changedFields: string[] = [];

  if (body.stage !== undefined) {
    if (body.stage !== 'producao' && body.stage !== 'staging' && body.stage !== 'homologacao') {
      return { valid: false, error: 'Estágio do ambiente inválido (use producao, staging ou homologacao).' };
    }
    if (next.stage !== body.stage) {
      next.stage = body.stage;
      changedFields.push('stage');
    }
  }

  if (body.appName !== undefined) {
    const val = sanitizeText(body.appName, 60);
    if (val.length < 2) {
      return { valid: false, error: 'Nome da aplicação deve ter pelo menos 2 caracteres.' };
    }
    if (next.appName !== val) {
      next.appName = val;
      changedFields.push('appName');
    }
  }

  if (body.primaryDomain !== undefined) {
    const check = validateOriginUrl(String(body.primaryDomain ?? ''), { allowLocalhost: false });
    if (!check.valid) return { valid: false, error: `Domínio principal: ${check.error}` };
    if (next.primaryDomain !== check.origin) {
      next.primaryDomain = check.origin;
      changedFields.push('primaryDomain');
    }
  }

  if (body.apiDomain !== undefined) {
    const check = validateOriginUrl(String(body.apiDomain ?? ''), { allowLocalhost: false });
    if (!check.valid) return { valid: false, error: `Domínio da API: ${check.error}` };
    if (next.apiDomain !== check.origin) {
      next.apiDomain = check.origin;
      changedFields.push('apiDomain');
    }
  }

  if (body.supportEmail !== undefined) {
    const email = sanitizeText(body.supportEmail, 120).toLowerCase();
    if (email && !EMAIL_REGEX.test(email)) {
      return { valid: false, error: 'E-mail de suporte inválido.' };
    }
    if (next.supportEmail !== email) {
      next.supportEmail = email;
      changedFields.push('supportEmail');
    }
  }

  if (body.timezone !== undefined) {
    const tz = sanitizeText(body.timezone, 50);
    if (!ALLOWED_TIMEZONES.includes(tz as (typeof ALLOWED_TIMEZONES)[number])) {
      return { valid: false, error: 'Fuso horário não suportado.' };
    }
    if (next.timezone !== tz) {
      next.timezone = tz;
      changedFields.push('timezone');
    }
  }

  if (body.releaseTag !== undefined) {
    const tag = sanitizeText(body.releaseTag, 40);
    if (!RELEASE_TAG_REGEX.test(tag)) {
      return {
        valid: false,
        error: 'Tag de release inválida (use apenas letras, números, ponto, hífen ou underscore).',
      };
    }
    if (next.releaseTag !== tag) {
      next.releaseTag = tag;
      changedFields.push('releaseTag');
    }
  }

  if (body.maintenanceMode !== undefined) {
    const val = Boolean(body.maintenanceMode);
    if (next.maintenanceMode !== val) {
      next.maintenanceMode = val;
      changedFields.push('maintenanceMode');
    }
  }
  if (body.maintenanceTitle !== undefined) {
    const val = sanitizeText(body.maintenanceTitle, 100) || 'Sistema em manutenção programada';
    if (next.maintenanceTitle !== val) {
      next.maintenanceTitle = val;
      changedFields.push('maintenanceTitle');
    }
  }
  if (body.maintenanceMessage !== undefined) {
    const val =
      sanitizeText(body.maintenanceMessage, 320) ||
      'Estamos aplicando melhorias no ambiente de produção.';
    if (next.maintenanceMessage !== val) {
      next.maintenanceMessage = val;
      changedFields.push('maintenanceMessage');
    }
  }
  if (body.maintenanceEta !== undefined) {
    const val = sanitizeText(body.maintenanceEta, 80);
    if (next.maintenanceEta !== val) {
      next.maintenanceEta = val;
      changedFields.push('maintenanceEta');
    }
  }

  if (body.announcementEnabled !== undefined) {
    const val = Boolean(body.announcementEnabled);
    if (next.announcementEnabled !== val) {
      next.announcementEnabled = val;
      changedFields.push('announcementEnabled');
    }
  }
  if (body.announcementSeverity !== undefined) {
    if (
      body.announcementSeverity !== 'info' &&
      body.announcementSeverity !== 'warning' &&
      body.announcementSeverity !== 'critical'
    ) {
      return { valid: false, error: 'Severidade do aviso global inválida.' };
    }
    if (next.announcementSeverity !== body.announcementSeverity) {
      next.announcementSeverity = body.announcementSeverity;
      changedFields.push('announcementSeverity');
    }
  }
  if (body.announcementText !== undefined) {
    const val = sanitizeText(body.announcementText, 240);
    if (next.announcementText !== val) {
      next.announcementText = val;
      changedFields.push('announcementText');
    }
  }
  if (next.announcementEnabled && !next.announcementText) {
    return {
      valid: false,
      error: 'Informe o texto do aviso global antes de ativá-lo.',
    };
  }

  const boolFields: Array<keyof ProductionControlConfig> = [
    'allowNewTenantSignups',
    'allowAiReplies',
    'allowWhatsappDispatch',
    'allowBroadcastCampaigns',
    'allowWebhooksOutbound',
    'allowPublicVisualSearch',
    'strictLicenseEnforcement',
    'enforceHttpsHsts',
  ];
  for (const field of boolFields) {
    if (body[field] !== undefined) {
      const val = Boolean(body[field]);
      if (next[field] !== val) {
        (next[field] as boolean) = val;
        changedFields.push(field);
      }
    }
  }

  if (body.allowedCorsOrigins !== undefined) {
    if (!Array.isArray(body.allowedCorsOrigins)) {
      return { valid: false, error: 'allowedCorsOrigins deve ser uma lista de origens HTTPS.' };
    }
    if (body.allowedCorsOrigins.length > 20) {
      return { valid: false, error: 'Máximo de 20 origens CORS permitidas.' };
    }
    const normalizedOrigins: string[] = [];
    for (const item of body.allowedCorsOrigins) {
      const check = validateOriginUrl(String(item ?? ''), { allowLocalhost: true });
      if (!check.valid) return { valid: false, error: check.error };
      if (check.origin && !normalizedOrigins.includes(check.origin)) {
        normalizedOrigins.push(check.origin);
      }
    }
    if (JSON.stringify(next.allowedCorsOrigins) !== JSON.stringify(normalizedOrigins)) {
      next.allowedCorsOrigins = normalizedOrigins;
      changedFields.push('allowedCorsOrigins');
    }
  }

  if (body.apiRateLimitPerMinute !== undefined) {
    const num = Number(body.apiRateLimitPerMinute);
    if (!Number.isInteger(num) || num < 30 || num > 2000) {
      return {
        valid: false,
        error: 'Rate limit global da API deve ser um inteiro entre 30 e 2000 req/min.',
      };
    }
    if (next.apiRateLimitPerMinute !== num) {
      next.apiRateLimitPerMinute = num;
      changedFields.push('apiRateLimitPerMinute');
    }
  }

  if (body.maxRequestBodyMb !== undefined) {
    const num = Number(body.maxRequestBodyMb);
    if (!Number.isInteger(num) || num < 1 || num > 50) {
      return {
        valid: false,
        error: 'Limite de payload deve ser um inteiro entre 1 MB e 50 MB.',
      };
    }
    if (next.maxRequestBodyMb !== num) {
      next.maxRequestBodyMb = num;
      changedFields.push('maxRequestBodyMb');
    }
  }

  if (body.logLevel !== undefined) {
    if (
      body.logLevel !== 'error' &&
      body.logLevel !== 'warn' &&
      body.logLevel !== 'info' &&
      body.logLevel !== 'debug'
    ) {
      return { valid: false, error: 'Nível de log inválido.' };
    }
    if (next.logLevel !== body.logLevel) {
      next.logLevel = body.logLevel;
      changedFields.push('logLevel');
    }
  }

  if (body.autoBackupIntervalHours !== undefined) {
    const num = Number(body.autoBackupIntervalHours);
    if (!Number.isInteger(num) || num < 1 || num > 168) {
      return {
        valid: false,
        error: 'Intervalo de backup automático deve ficar entre 1 e 168 horas.',
      };
    }
    if (next.autoBackupIntervalHours !== num) {
      next.autoBackupIntervalHours = num;
      changedFields.push('autoBackupIntervalHours');
    }
  }

  if (body.backupRetentionDays !== undefined) {
    const num = Number(body.backupRetentionDays);
    if (!Number.isInteger(num) || num < 7 || num > 365) {
      return {
        valid: false,
        error: 'Retenção de backups deve ficar entre 7 e 365 dias.',
      };
    }
    if (next.backupRetentionDays !== num) {
      next.backupRetentionDays = num;
      changedFields.push('backupRetentionDays');
    }
  }

  if (body.landingMedia !== undefined) {
    if (!body.landingMedia || typeof body.landingMedia !== 'object' || Array.isArray(body.landingMedia)) {
      return { valid: false, error: 'Configuração de mídia da landing inválida.' };
    }
    const mediaBody = body.landingMedia as Record<string, unknown>;

    if (mediaBody.mainDemoMode !== undefined) {
      if (
        mediaBody.mainDemoMode !== 'video' &&
        mediaBody.mainDemoMode !== 'reel' &&
        mediaBody.mainDemoMode !== 'hidden'
      ) {
        return {
          valid: false,
          error: 'Modo do vídeo principal inválido (use video, reel ou hidden).',
        };
      }
      if (next.landingMedia.mainDemoMode !== mediaBody.mainDemoMode) {
        next.landingMedia.mainDemoMode = mediaBody.mainDemoMode;
        changedFields.push('landingMedia.mainDemoMode');
      }
    }

    if (mediaBody.mainDemoCustomMp4Url !== undefined) {
      if (typeof mediaBody.mainDemoCustomMp4Url !== 'string') {
        return { valid: false, error: 'URL do vídeo MP4 personalizada deve ser um texto.' };
      }
      const check = validateMediaUrl(mediaBody.mainDemoCustomMp4Url);
      if (!check.valid) return { valid: false, error: `Vídeo MP4: ${check.error}` };
      if (next.landingMedia.mainDemoCustomMp4Url !== check.url) {
        next.landingMedia.mainDemoCustomMp4Url = check.url;
        changedFields.push('landingMedia.mainDemoCustomMp4Url');
      }
    }

    if (mediaBody.mainDemoCustomPosterUrl !== undefined) {
      if (typeof mediaBody.mainDemoCustomPosterUrl !== 'string') {
        return { valid: false, error: 'URL da capa (poster) personalizada deve ser um texto.' };
      }
      const check = validateMediaUrl(mediaBody.mainDemoCustomPosterUrl);
      if (!check.valid) return { valid: false, error: `Capa (poster): ${check.error}` };
      if (next.landingMedia.mainDemoCustomPosterUrl !== check.url) {
        next.landingMedia.mainDemoCustomPosterUrl = check.url;
        changedFields.push('landingMedia.mainDemoCustomPosterUrl');
      }
    }

    const mediaBoolFields: Array<
      'showTwinPhoneVideo' | 'showMcpVideoSection' | 'showCalendarVideoSection'
    > = ['showTwinPhoneVideo', 'showMcpVideoSection', 'showCalendarVideoSection'];
    for (const flag of mediaBoolFields) {
      if (mediaBody[flag] !== undefined) {
        if (typeof mediaBody[flag] !== 'boolean') {
          return { valid: false, error: `O campo landingMedia.${flag} deve ser booleano.` };
        }
        const val = mediaBody[flag] as boolean;
        if (next.landingMedia[flag] !== val) {
          next.landingMedia[flag] = val;
          changedFields.push(`landingMedia.${flag}`);
        }
      }
    }
  }

  next.updatedAt = new Date().toISOString();
  next.updatedBy = sanitizeText(actor, 120) || 'superadmin';
  return { valid: true, next, changedFields };
}

/**
 * Determines whether an incoming HTTP request should be paused by Maintenance Mode.
 * Super Admins, authentication endpoints, health probes, license checks, and public
 * production status are NEVER blocked so admins cannot lock themselves out.
 */
export function shouldBlockRequestForMaintenance(
  reqPath: string,
  config: Pick<ProductionControlConfig, 'maintenanceMode'>,
  isSuperAdmin: boolean,
): boolean {
  if (!config.maintenanceMode || isSuperAdmin) {
    return false;
  }
  const normalized = reqPath.split('?')[0] || '/';
  if (!normalized.startsWith('/api/')) {
    return false;
  }
  const alwaysAllowedPrefixes = [
    '/api/health',
    '/api/production/status',
    '/api/license-node/',
    '/api/licenses/validate',
    '/api/auth/',
    '/api/admin/',
  ];
  if (alwaysAllowedPrefixes.some((prefix) => normalized === prefix || normalized.startsWith(prefix))) {
    return false;
  }
  return true;
}

/**
 * Evaluates live subsystem kill-switches for a given API route.
 * Returns null if allowed, or a user-friendly Portuguese reason if paused.
 */
export function evaluateKillSwitchBlock(
  method: string,
  reqPath: string,
  config: ProductionControlConfig,
  isSuperAdmin: boolean,
): { subsystem: ProductionSubsystemKey; message: string } | null {
  const normalized = reqPath.split('?')[0] || '/';
  const upperMethod = method.toUpperCase();

  if (
    !config.allowNewTenantSignups &&
    upperMethod === 'POST' &&
    normalized === '/api/tenants/provision' &&
    !isSuperAdmin
  ) {
    return {
      subsystem: 'allowNewTenantSignups',
      message: 'Novos cadastros de tenants estão temporariamente pausados pela administração.',
    };
  }

  if (
    !config.allowPublicVisualSearch &&
    upperMethod === 'POST' &&
    normalized === '/api/ecommerce/visual-search'
  ) {
    return {
      subsystem: 'allowPublicVisualSearch',
      message: 'A busca visual por foto está temporariamente pausada no ambiente de produção.',
    };
  }

  if (
    !config.allowBroadcastCampaigns &&
    upperMethod === 'POST' &&
    normalized.startsWith('/api/broadcasts') &&
    (normalized.endsWith('/dispatch') || normalized.endsWith('/send'))
  ) {
    return {
      subsystem: 'allowBroadcastCampaigns',
      message: 'Disparos em massa estão pausados pelo controle de produção do Super Admin.',
    };
  }

  if (
    !config.allowWhatsappDispatch &&
    upperMethod === 'POST' &&
    (normalized.startsWith('/api/whatsapp/send') ||
      normalized === '/api/messages/send' ||
      normalized === '/api/followup/send')
  ) {
    return {
      subsystem: 'allowWhatsappDispatch',
      message: 'Envios ativos via WhatsApp estão pausados no controle de produção.',
    };
  }

  if (
    !config.allowWebhooksOutbound &&
    upperMethod === 'POST' &&
    (normalized.includes('/webhooks/') && (normalized.endsWith('/test') || normalized.endsWith('/dispatch')))
  ) {
    return {
      subsystem: 'allowWebhooksOutbound',
      message: 'Disparos de webhooks de saída estão pausados no controle de produção.',
    };
  }

  if (
    !config.allowAiReplies &&
    upperMethod === 'POST' &&
    (normalized === '/api/simulator/message' ||
      normalized === '/api/templates/generate' ||
      normalized === '/api/ai/reply')
  ) {
    return {
      subsystem: 'allowAiReplies',
      message: 'Respostas automáticas de IA estão temporariamente pausadas pelo controle de produção.',
    };
  }

  return null;
}

export function isOriginAllowedByProductionPolicy(
  originHeader: string | undefined,
  config: Pick<ProductionControlConfig, 'primaryDomain' | 'apiDomain' | 'allowedCorsOrigins'>,
): string | null {
  if (!originHeader) return null;
  const candidate = originHeader.trim().toLowerCase();
  if (!candidate || candidate === '*') return null;

  const allowed = new Set<string>(
    [config.primaryDomain, config.apiDomain, ...config.allowedCorsOrigins]
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
  );
  return allowed.has(candidate) ? candidate : null;
}

export function evaluateProductionReadiness(input: {
  config: ProductionControlConfig;
  geminiConfigured: boolean;
  licenseTunnelSubdomainConfigured: boolean;
  licenseNodeTokenConfigured: boolean;
  anyGatewayEnabled: boolean;
  backupsCount: number;
  lastBackupAt: string | null;
}): ProductionReadinessReport {
  const checks: ProductionReadinessCheck[] = [];
  let score = 100;

  // 1. Primary HTTPS domain
  if (input.config.primaryDomain) {
    checks.push({
      id: 'prod-domain-ok',
      category: 'dominio',
      status: 'ok',
      title: `Domínio principal configurado (${input.config.primaryDomain})`,
      detail: 'URL pública principal definida para links, CORS e identidade do ambiente.',
    });
  } else {
    score -= 12;
    checks.push({
      id: 'prod-domain-missing',
      category: 'dominio',
      status: 'warning',
      title: 'Domínio principal de produção não definido',
      detail: 'Informe o domínio HTTPS principal (ex: https://app.suaempresa.com.br) abaixo.',
    });
  }

  // 2. Maintenance mode alert
  if (input.config.maintenanceMode) {
    score -= 20;
    checks.push({
      id: 'prod-maintenance-on',
      category: 'operacao',
      status: 'critical',
      title: 'Modo Manutenção está ATIVO',
      detail: 'Requisições de clientes/tenants estão recebendo HTTP 503 até você desativar o modo manutenção.',
    });
  } else {
    checks.push({
      id: 'prod-maintenance-off',
      category: 'operacao',
      status: 'ok',
      title: 'Sistema aberto em operação normal',
      detail: `Ambiente "${input.config.stage.toUpperCase()}" (${input.config.releaseTag}) aceitando tráfego normalmente.`,
    });
  }

  // 3. Kill switches check
  const pausedServices: string[] = [];
  if (!input.config.allowNewTenantSignups) pausedServices.push('Novos Cadastros');
  if (!input.config.allowAiReplies) pausedServices.push('Respostas IA');
  if (!input.config.allowWhatsappDispatch) pausedServices.push('Envios WhatsApp');
  if (!input.config.allowBroadcastCampaigns) pausedServices.push('Campanhas em Massa');
  if (!input.config.allowWebhooksOutbound) pausedServices.push('Webhooks');
  if (!input.config.allowPublicVisualSearch) pausedServices.push('Busca Visual');

  if (pausedServices.length > 0) {
    score -= Math.min(18, pausedServices.length * 5);
    checks.push({
      id: 'prod-killswitches-paused',
      category: 'operacao',
      status: 'warning',
      title: `${pausedServices.length} subsistema(s) pausado(s) manualmente`,
      detail: `Serviços em pausa: ${pausedServices.join(', ')}.`,
    });
  } else {
    checks.push({
      id: 'prod-killswitches-all-on',
      category: 'operacao',
      status: 'ok',
      title: 'Todos os subsistemas operacionais ativos',
      detail: 'Cadastros, IA, WhatsApp, campanhas, webhooks e busca visual liberados.',
    });
  }

  // 4. Security headers & rate limit
  if (input.config.enforceHttpsHsts && input.config.strictLicenseEnforcement) {
    checks.push({
      id: 'prod-security-ok',
      category: 'seguranca',
      status: 'ok',
      title: `HSTS ativo e Rate Limit global (${input.config.apiRateLimitPerMinute} req/min)`,
      detail: 'Cabeçalhos de transporte seguro e validação estrita de licenças habilitados.',
    });
  } else {
    score -= 12;
    checks.push({
      id: 'prod-security-relaxed',
      category: 'seguranca',
      status: 'warning',
      title: 'Proteções de produção parcialmente relaxadas',
      detail: 'Ative HSTS e validação estrita de licenças antes de receber tráfego comercial.',
    });
  }

  // 5. AI Engine readiness
  if (input.geminiConfigured) {
    checks.push({
      id: 'prod-ai-ok',
      category: 'integracoes',
      status: 'ok',
      title: 'Motor de IA configurado no servidor',
      detail: 'Chave de IA disponível para atendimento, áudio e visão.',
    });
  } else {
    score -= 10;
    checks.push({
      id: 'prod-ai-missing',
      category: 'integracoes',
      status: 'warning',
      title: 'Chave principal de IA (GEMINI_API_KEY) não configurada',
      detail: 'Configure em Variáveis (.env) para habilitar respostas de IA no ambiente.',
      actionTab: 'env_config',
    });
  }

  // 6. License Tunnel readiness
  if (input.licenseTunnelSubdomainConfigured && input.licenseNodeTokenConfigured) {
    checks.push({
      id: 'prod-license-tunnel-ok',
      category: 'integracoes',
      status: 'ok',
      title: 'Nó exclusivo de licenças configurado com subdomínio e token',
      detail: 'Pronto para apuração isolada de licenças em produção.',
    });
  } else {
    score -= 8;
    checks.push({
      id: 'prod-license-tunnel-pending',
      category: 'integracoes',
      status: 'warning',
      title: 'Subdomínio dedicado do Tunnel de Licenças pendente',
      detail: 'Configure o subdomínio na aba Tunnel & Servidor (Licenças) para isolar validações.',
      actionTab: 'license_tunnel',
    });
  }

  // 7. Billing Gateways
  if (input.anyGatewayEnabled) {
    checks.push({
      id: 'prod-gateways-ok',
      category: 'integracoes',
      status: 'ok',
      title: 'Gateway de cobrança ativo para assinaturas',
      detail: 'Checkout e recorrência habilitados para novos tenants.',
    });
  } else {
    score -= 8;
    checks.push({
      id: 'prod-gateways-missing',
      category: 'integracoes',
      status: 'warning',
      title: 'Nenhum gateway de pagamento habilitado',
      detail: 'Ative Stripe, Mercado Pago ou PIX na aba Gateways para cobrar em produção.',
      actionTab: 'gateways',
    });
  }

  // 8. Operational Backup
  if (input.backupsCount > 0 && input.lastBackupAt) {
    checks.push({
      id: 'prod-backup-ok',
      category: 'backup',
      status: 'ok',
      title: `${input.backupsCount} snapshot(s) de backup operacional disponível(is)`,
      detail: `Último backup gerado em ${new Date(input.lastBackupAt).toLocaleString('pt-BR')}.`,
    });
  } else {
    score -= 8;
    checks.push({
      id: 'prod-backup-none',
      category: 'backup',
      status: 'warning',
      title: 'Nenhum snapshot de backup gerado ainda',
      detail: 'Clique em "Gerar backup agora" para criar um ponto de restauração operacional sanitizado.',
    });
  }

  const finalScore = Math.max(0, Math.min(100, score));
  const criticalCount = checks.filter((c) => c.status === 'critical').length;
  const warningCount = checks.filter((c) => c.status === 'warning').length;
  const passedCount = checks.filter((c) => c.status === 'ok').length;
  const grade: ProductionReadinessReport['grade'] =
    criticalCount > 0 || finalScore < 55
      ? 'critico'
      : warningCount > 0 || finalScore < 85
        ? 'atencao'
        : 'pronto';

  return {
    score: finalScore,
    grade,
    passedCount,
    warningCount,
    criticalCount,
    checks,
  };
}
