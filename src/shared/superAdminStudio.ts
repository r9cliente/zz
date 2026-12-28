import type { PlanId } from './tenants.js';
import {
  createDefaultInstallerChannelConfig,
  type InstallerChannelConfig,
} from './installerChannel.js';

export type SiteAccentPreset = 'emerald' | 'blue' | 'violet' | 'slate';
export type SiteVersionStatus = 'published' | 'draft' | 'archived';
export type DeployEnvironment = 'producao' | 'staging' | 'canary_vps';
export type DeployRunStatus = 'sucesso' | 'em_andamento' | 'falha' | 'rollback';
export type VpsSetupRole = 'tenant' | 'afiliado' | 'suporte';
export type VpsProviderId = 'hetzner' | 'digitalocean' | 'hostinger' | 'lightsail' | 'contabo' | 'oracle';
export type VpsNodeStatus = 'online' | 'aguardando_setup' | 'degradado' | 'offline';
export type VpsUpdateChannel = 'canary' | 'estavel' | 'congelada';
export type VpsMaintenanceWindow = 'imediato' | 'madrugada_02_05' | 'fim_de_semana';
export type VpsOtaStatus =
  | 'atualizado'
  | 'atualizacao_pendente'
  | 'atualizando'
  | 'rollback_automatico'
  | 'erro'
  | 'pausado';
export type FleetWaveStatus =
  | 'ocioso'
  | 'canary_em_andamento'
  | 'promovido_frota'
  | 'concluido'
  | 'pausado_erro';
export type AffiliateLicenseStatus = 'ativa' | 'pausada' | 'revogada' | 'expirada';

export interface FleetUpdatePolicy {
  autoRolloutEnabled: boolean;
  canaryFirstEnabled: boolean;
  autoRollbackOnFailure: boolean;
  aiOrchestratedRollout: boolean;
  defaultMaintenanceWindow: VpsMaintenanceWindow;
  targetCommitSha: string;
  targetVersionTag: string;
  targetBranch: string;
  releaseNotes: string;
  urgentHotfix: boolean;
  waveStatus: FleetWaveStatus;
  lastRolloutAt?: string;
  lastPromotedAt?: string;
}

export interface VpsReleaseManifestResponse {
  blueprintId: string;
  channel: VpsUpdateChannel;
  shouldUpdate: boolean;
  reason: string;
  targetCommitSha: string;
  targetVersionTag: string;
  targetBranch: string;
  autoRollbackOnFailure: boolean;
  urgentHotfix: boolean;
  waveStatus: FleetWaveStatus;
  evaluatedAt: string;
}

export interface SiteContentSpec {
  announcementBannerEnabled: boolean;
  announcementText: string;
  announcementCtaLabel: string;
  brandHighlight: string;
  brandRest: string;
  heroTitlePrefix: string;
  heroBadgeText: string;
  heroTitleSuffix: string;
  heroSubtitle: string;
  primaryCtaLabel: string;
  secondaryCtaLabel: string;
  videoCtaLabel: string;
  headerCtaLabel: string;
  trustStripText: string;
  accentPreset: SiteAccentPreset;
  customFooterNote: string;
  sectionVisibility: {
    howToConnect: boolean;
    videos: boolean;
    controlFollowUp: boolean;
    segments: boolean;
    testimonials: boolean;
    pricing: boolean;
    faq: boolean;
    whiteLabel: boolean;
  };
}

export interface SiteVersionRecord {
  id: string;
  versionTag: string;
  name: string;
  notes: string;
  status: SiteVersionStatus;
  commitSha?: string;
  createdAt: string;
  publishedAt?: string;
  content: SiteContentSpec;
}

export interface GitHubCommitSummary {
  sha: string;
  shortSha: string;
  message: string;
  authorName: string;
  committedAt: string;
  htmlUrl: string;
  branch: string;
}

export interface GitHubDeployConfig {
  repoOwner: string;
  repoName: string;
  defaultBranch: string;
  deployTargetUrl: string;
  deployWebhookUrl: string;
  autoTelemetryPing: boolean;
  tokenConfigured: boolean;
  tokenMasked: string;
  activeCommitSha: string;
  activeVersionTag: string;
  lastSyncedAt?: string;
}

export interface DeploymentRecord {
  id: string;
  commitSha: string;
  shortSha: string;
  commitMessage: string;
  branch: string;
  environment: DeployEnvironment;
  siteVersionId?: string;
  siteVersionTag?: string;
  status: DeployRunStatus;
  triggeredBy: string;
  webhookDispatched: boolean;
  webhookMessage: string;
  createdAt: string;
  durationMs: number;
}

export interface VpsTelemetrySnapshot {
  status: VpsNodeStatus;
  cpuPercent: number;
  ramPercent: number;
  diskPercent: number;
  latencyMs: number;
  uptimeHours: number;
  activeWhatsappSessions: number;
  runningCommitSha: string;
  runningVersionTag: string;
  otaStatus: VpsOtaStatus;
  lastOtaUpdateAt?: string;
  lastOtaError?: string;
  lastHeartbeatAt?: string;
}

export interface VpsBlueprintRecord {
  id: string;
  name: string;
  slug: string;
  role: VpsSetupRole;
  provider: VpsProviderId;
  osImage: 'ubuntu-24.04' | 'debian-12';
  domain: string;
  appPort: number;
  enableSsl: boolean;
  enableFirewall: boolean;
  telemetryIntervalSec: number;
  updateChannel: VpsUpdateChannel;
  autoUpdateEnabled: boolean;
  maintenanceWindow: VpsMaintenanceWindow;
  targetTenantId?: string;
  targetPartnerId?: string;
  licenseKey: string;
  nodeToken: string;
  pinnedBranch: string;
  pinnedCommitSha: string;
  createdAt: string;
  telemetry: VpsTelemetrySnapshot;
}

export interface AffiliateSubLicense {
  id: string;
  masterLicenseId: string;
  partnerId: string;
  licenseKey: string;
  clientCompanyName: string;
  clientEmail: string;
  planId: PlanId;
  status: AffiliateLicenseStatus;
  assignedDomain: string;
  vpsBlueprintId?: string;
  issuedAt: string;
  expiresAt: string;
  lastHeartbeatAt?: string;
  activeSessions: number;
  messagesUsedMonth: number;
}

export interface AffiliateMasterLicense {
  id: string;
  partnerId: string;
  partnerName: string;
  partnerCode: string;
  masterLicenseKey: string;
  maxSubLicenses: number;
  allowedPlans: PlanId[];
  status: AffiliateLicenseStatus;
  vpsAllowed: boolean;
  whiteLabelBrand: string;
  createdAt: string;
  expiresAt: string;
  subLicenses: AffiliateSubLicense[];
}

export interface SuperAdminStudioState {
  activeVersionId: string;
  versions: SiteVersionRecord[];
  github: GitHubDeployConfig;
  fleetPolicy: FleetUpdatePolicy;
  recentCommits: GitHubCommitSummary[];
  deployments: DeploymentRecord[];
  vpsBlueprints: VpsBlueprintRecord[];
  affiliateLicenses: AffiliateMasterLicense[];
  installerChannel: InstallerChannelConfig;
}

export interface StudioTelemetryOverview {
  totalVersions: number;
  publishedVersionTag: string;
  activeCommitShort: string;
  totalDeployments: number;
  totalVpsNodes: number;
  onlineVpsNodes: number;
  updatedVpsNodes: number;
  outdatedVpsNodes: number;
  canaryVpsNodes: number;
  rollbackAlertNodes: number;
  avgVpsCpuPercent: number;
  avgVpsRamPercent: number;
  totalMasterLicenses: number;
  totalSubLicenses: number;
  activeSubLicenses: number;
  subLicenseQuotaCapacity: number;
}

export const DEFAULT_SITE_CONTENT: SiteContentSpec = {
  announcementBannerEnabled: false,
  announcementText: 'Nova versão ZapSaaSPro com Estúdio IA, Multi-Agentes e API Oficial do WhatsApp.',
  announcementCtaLabel: 'Testar grátis',
  brandHighlight: 'Zap',
  brandRest: 'SaaSPro',
  heroTitlePrefix: 'Tenha um assistente de',
  heroBadgeText: 'WhatsApp',
  heroTitleSuffix: 'rodando em minutos!',
  heroSubtitle:
    'Um app que conecta uma Inteligência Artificial ao seu WhatsApp e automatiza o atendimento — sem fluxos complicados nem ferramentas difíceis.',
  primaryCtaLabel: 'Testar grátis',
  secondaryCtaLabel: 'Abrir Painel',
  videoCtaLabel: 'Ver Vídeos',
  headerCtaLabel: 'Começar Agora',
  trustStripText:
    'Conexão QR Code ou WhatsApp Business · 10 nichos prontos · CRM Kanban e PIX integrados',
  accentPreset: 'emerald',
  customFooterNote: 'Automação profissional de WhatsApp com IA para empresas de todos os segmentos.',
  sectionVisibility: {
    howToConnect: true,
    videos: true,
    controlFollowUp: true,
    segments: true,
    testimonials: true,
    pricing: true,
    faq: true,
    whiteLabel: true,
  },
};

export const VPS_PROVIDER_SPECS: Record<
  VpsProviderId,
  { name: string; recommendedSpec: string; estimatedCost: string }
> = {
  hetzner: { name: 'Hetzner Cloud', recommendedSpec: 'CPX21 · 3 vCPU · 4 GB RAM', estimatedCost: '~R$ 42/mês' },
  hostinger: { name: 'Hostinger KVM', recommendedSpec: 'KVM 2 · 2 vCPU · 8 GB RAM', estimatedCost: '~R$ 38/mês' },
  digitalocean: { name: 'DigitalOcean', recommendedSpec: 'Droplet · 2 vCPU · 4 GB RAM', estimatedCost: '~R$ 120/mês' },
  contabo: { name: 'Contabo VPS', recommendedSpec: 'Cloud VPS 1 · 4 vCPU · 6 GB RAM', estimatedCost: '~R$ 35/mês' },
  lightsail: { name: 'AWS Lightsail', recommendedSpec: '2 vCPU · 4 GB RAM · SSD', estimatedCost: '~R$ 105/mês' },
  oracle: { name: 'Oracle Cloud ARM', recommendedSpec: 'Ampere A1 · 2 OCPU · 12 GB', estimatedCost: 'Free Tier / Sob demanda' },
};

export const VPS_ROLE_LABELS: Record<VpsSetupRole, { label: string; description: string }> = {
  tenant: {
    label: 'Novo Tenant (Cliente)',
    description: 'Instância dedicada com WhatsApp IA, CRM, licença individual e telemetria.',
  },
  afiliado: {
    label: 'Afiliado / Revendedor',
    description: 'Servidor white-label para parceiro gerenciar sub-licenças e clientes próprios.',
  },
  suporte: {
    label: 'Equipe de Suporte / NOC',
    description: 'Ambiente técnico de diagnóstico, staging e acompanhamento de clientes.',
  },
};

export const VPS_CHANNEL_LABELS: Record<
  VpsUpdateChannel,
  { label: string; description: string }
> = {
  canary: {
    label: 'Canary (Onda 1)',
    description: 'Recebe novas versões primeiro para validação de saúde antes dos clientes.',
  },
  estavel: {
    label: 'Estável (Produção)',
    description: 'Recebe atualizações automáticas assim que a onda Canary passar 100% saudável.',
  },
  congelada: {
    label: 'Congelada (Manual)',
    description: 'Não atualiza automaticamente; mantém a versão travada até liberação manual.',
  },
};

export const MAINTENANCE_WINDOW_LABELS: Record<VpsMaintenanceWindow, string> = {
  imediato: 'Imediato (assim que liberado)',
  madrugada_02_05: 'Madrugada (02h às 05h BRT)',
  fim_de_semana: 'Fim de semana (Sáb/Dom 02h–06h BRT)',
};

const VALID_ACCENTS = new Set<SiteAccentPreset>(['emerald', 'blue', 'violet', 'slate']);
const VALID_ROLES = new Set<VpsSetupRole>(['tenant', 'afiliado', 'suporte']);
const VALID_CHANNELS = new Set<VpsUpdateChannel>(['canary', 'estavel', 'congelada']);
const VALID_WINDOWS = new Set<VpsMaintenanceWindow>([
  'imediato',
  'madrugada_02_05',
  'fim_de_semana',
]);
const VALID_PROVIDERS = new Set<VpsProviderId>([
  'hetzner',
  'digitalocean',
  'hostinger',
  'lightsail',
  'contabo',
  'oracle',
]);
const VALID_ENVS = new Set<DeployEnvironment>(['producao', 'staging', 'canary_vps']);
const GITHUB_SLUG_RE = /^[a-zA-Z0-9._-]{1,100}$/;
const GIT_BRANCH_RE = /^[a-zA-Z0-9._/-]{1,80}$/;
const GIT_SHA_RE = /^[a-f0-9]{7,40}$/i;
const DOMAIN_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/i;

function cleanText(value: unknown, fallback: string, maxLen: number): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
  return cleaned || fallback;
}

export function sanitizeSlug(raw: string, fallback = 'node'): string {
  const s = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0000-\u001F\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return s || fallback;
}

export function sanitizeDomain(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    ?.split(':')[0] ?? '';
  return DOMAIN_RE.test(cleaned) ? cleaned : '';
}

export function sanitizeGitRef(raw: string, fallback = 'main'): string {
  const cleaned = raw.trim();
  if (!cleaned || cleaned.includes('..') || cleaned.startsWith('-')) return fallback;
  if (GIT_BRANCH_RE.test(cleaned) || GIT_SHA_RE.test(cleaned)) return cleaned;
  return fallback;
}

export function shellSingleQuote(value: string): string {
  return `'${value.replace(/'/g, "'\"'\"'")}'`;
}

export function generateScopedLicenseKey(prefix: 'MST' | 'SUB' | 'VPS', slugHint: string): string {
  const slug = sanitizeSlug(slugHint, 'NODE').toUpperCase().replace(/-/g, '').slice(0, 5);
  const bytes = new Uint8Array(4);
  globalThis.crypto.getRandomValues(bytes);
  const rand = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `ZSP-${prefix}-${slug}-${rand.slice(0, 4)}-${rand.slice(4, 8)}`;
}

export function validateSiteContentSpec(
  raw: unknown,
  base: SiteContentSpec = DEFAULT_SITE_CONTENT,
): { valid: true; content: SiteContentSpec } | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Conteúdo do site inválido.' };
  }
  const input = raw as Partial<SiteContentSpec>;
  const vis = input.sectionVisibility && typeof input.sectionVisibility === 'object'
    ? input.sectionVisibility
    : base.sectionVisibility;

  const accentPreset: SiteAccentPreset =
    input.accentPreset && VALID_ACCENTS.has(input.accentPreset)
      ? input.accentPreset
      : base.accentPreset;

  const heroSubtitle = cleanText(input.heroSubtitle, base.heroSubtitle, 320);
  if (heroSubtitle.length < 10) {
    return { valid: false, error: 'O subtítulo principal precisa ter pelo menos 10 caracteres.' };
  }

  return {
    valid: true,
    content: {
      announcementBannerEnabled:
        typeof input.announcementBannerEnabled === 'boolean'
          ? input.announcementBannerEnabled
          : base.announcementBannerEnabled,
      announcementText: cleanText(input.announcementText, base.announcementText, 180),
      announcementCtaLabel: cleanText(input.announcementCtaLabel, base.announcementCtaLabel, 36),
      brandHighlight: cleanText(input.brandHighlight, base.brandHighlight, 24),
      brandRest: cleanText(input.brandRest, base.brandRest, 32),
      heroTitlePrefix: cleanText(input.heroTitlePrefix, base.heroTitlePrefix, 80),
      heroBadgeText: cleanText(input.heroBadgeText, base.heroBadgeText, 32),
      heroTitleSuffix: cleanText(input.heroTitleSuffix, base.heroTitleSuffix, 80),
      heroSubtitle,
      primaryCtaLabel: cleanText(input.primaryCtaLabel, base.primaryCtaLabel, 40),
      secondaryCtaLabel: cleanText(input.secondaryCtaLabel, base.secondaryCtaLabel, 40),
      videoCtaLabel: cleanText(input.videoCtaLabel, base.videoCtaLabel, 40),
      headerCtaLabel: cleanText(input.headerCtaLabel, base.headerCtaLabel, 36),
      trustStripText: cleanText(input.trustStripText, base.trustStripText, 160),
      accentPreset,
      customFooterNote: cleanText(input.customFooterNote, base.customFooterNote, 200),
      sectionVisibility: {
        howToConnect:
          typeof vis.howToConnect === 'boolean'
            ? vis.howToConnect
            : base.sectionVisibility.howToConnect,
        videos: typeof vis.videos === 'boolean' ? vis.videos : base.sectionVisibility.videos,
        controlFollowUp:
          typeof vis.controlFollowUp === 'boolean'
            ? vis.controlFollowUp
            : base.sectionVisibility.controlFollowUp,
        segments: typeof vis.segments === 'boolean' ? vis.segments : base.sectionVisibility.segments,
        testimonials:
          typeof vis.testimonials === 'boolean'
            ? vis.testimonials
            : base.sectionVisibility.testimonials,
        pricing: typeof vis.pricing === 'boolean' ? vis.pricing : base.sectionVisibility.pricing,
        faq: typeof vis.faq === 'boolean' ? vis.faq : base.sectionVisibility.faq,
        whiteLabel:
          typeof vis.whiteLabel === 'boolean' ? vis.whiteLabel : base.sectionVisibility.whiteLabel,
      },
    },
  };
}

export function validateGitHubConfigInput(
  raw: unknown,
  current: GitHubDeployConfig,
): { valid: true; patch: Omit<GitHubDeployConfig, 'tokenConfigured' | 'tokenMasked'> } | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Configuração GitHub inválida.' };
  }
  const input = raw as Partial<GitHubDeployConfig>;
  const repoOwner = (typeof input.repoOwner === 'string' ? input.repoOwner : current.repoOwner).trim();
  const repoName = (typeof input.repoName === 'string' ? input.repoName : current.repoName).trim();
  const defaultBranch = (
    typeof input.defaultBranch === 'string' ? input.defaultBranch : current.defaultBranch
  ).trim();

  if (repoOwner && !GITHUB_SLUG_RE.test(repoOwner)) {
    return { valid: false, error: 'Organização/usuário GitHub inválido (use letras, números, . _ -).' };
  }
  if (repoName && !GITHUB_SLUG_RE.test(repoName)) {
    return { valid: false, error: 'Nome do repositório GitHub inválido.' };
  }
  if (!defaultBranch || !GIT_BRANCH_RE.test(defaultBranch) || defaultBranch.includes('..')) {
    return { valid: false, error: 'Nome da branch Git inválida.' };
  }

  const deployTargetUrl = cleanText(input.deployTargetUrl ?? current.deployTargetUrl, '', 200);
  if (deployTargetUrl) {
    try {
      const parsed = new URL(deployTargetUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return { valid: false, error: 'URL de produção deve usar http:// ou https://.' };
      }
    } catch {
      return { valid: false, error: 'URL de produção inválida.' };
    }
  }

  const deployWebhookUrl = (
    typeof input.deployWebhookUrl === 'string' ? input.deployWebhookUrl : current.deployWebhookUrl
  ).trim();
  if (deployWebhookUrl) {
    try {
      const parsed = new URL(deployWebhookUrl);
      const host = parsed.hostname.toLowerCase();
      const blocked =
        parsed.protocol !== 'https:' ||
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '::1' ||
        host === '169.254.169.254' ||
        host.startsWith('10.') ||
        host.startsWith('192.168.') ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host);
      if (blocked) {
        return {
          valid: false,
          error: 'Webhook de deploy deve ser HTTPS público (endereços locais/privados não são permitidos).',
        };
      }
    } catch {
      return { valid: false, error: 'URL de webhook de deploy inválida.' };
    }
  }

  return {
    valid: true,
    patch: {
      repoOwner,
      repoName,
      defaultBranch,
      deployTargetUrl,
      deployWebhookUrl,
      autoTelemetryPing:
        typeof input.autoTelemetryPing === 'boolean'
          ? input.autoTelemetryPing
          : current.autoTelemetryPing,
      activeCommitSha: current.activeCommitSha,
      activeVersionTag: current.activeVersionTag,
      lastSyncedAt: current.lastSyncedAt,
    },
  };
}

export function validateVpsBlueprintInput(raw: unknown):
  | {
      valid: true;
      data: {
        name: string;
        slug: string;
        role: VpsSetupRole;
        provider: VpsProviderId;
        osImage: 'ubuntu-24.04' | 'debian-12';
        domain: string;
        appPort: number;
        enableSsl: boolean;
        enableFirewall: boolean;
        telemetryIntervalSec: number;
        updateChannel: VpsUpdateChannel;
        autoUpdateEnabled: boolean;
        maintenanceWindow: VpsMaintenanceWindow;
        targetTenantId?: string;
        targetPartnerId?: string;
        licenseKey: string;
        pinnedBranch: string;
        pinnedCommitSha: string;
      };
    }
  | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Dados da VPS inválidos.' };
  }
  const input = raw as Record<string, unknown>;
  const name = cleanText(input.name, '', 80);
  if (name.length < 3) {
    return { valid: false, error: 'Informe um nome identificador para a VPS (mín. 3 caracteres).' };
  }
  const role = String(input.role || 'tenant') as VpsSetupRole;
  if (!VALID_ROLES.has(role)) {
    return { valid: false, error: 'Tipo de setup VPS inválido (tenant, afiliado ou suporte).' };
  }
  const provider = String(input.provider || 'hetzner') as VpsProviderId;
  if (!VALID_PROVIDERS.has(provider)) {
    return { valid: false, error: 'Provedor VPS inválido.' };
  }
  const osImage = input.osImage === 'debian-12' ? 'debian-12' : 'ubuntu-24.04';
  const rawDomain = typeof input.domain === 'string' ? input.domain.trim() : '';
  const domain = rawDomain ? sanitizeDomain(rawDomain) : '';
  if (rawDomain && !domain) {
    return { valid: false, error: 'Domínio inválido. Informe algo como app.suaempresa.com.br.' };
  }
  const appPort = Math.max(1024, Math.min(65535, Math.round(Number(input.appPort) || 3000)));
  const telemetryIntervalSec = Math.max(
    15,
    Math.min(3600, Math.round(Number(input.telemetryIntervalSec) || 60)),
  );
  const defaultChannel: VpsUpdateChannel = role === 'suporte' ? 'canary' : 'estavel';
  const rawChannel = String(input.updateChannel || defaultChannel) as VpsUpdateChannel;
  const updateChannel: VpsUpdateChannel = VALID_CHANNELS.has(rawChannel)
    ? rawChannel
    : defaultChannel;
  const rawWindow = String(input.maintenanceWindow || 'imediato') as VpsMaintenanceWindow;
  const maintenanceWindow: VpsMaintenanceWindow = VALID_WINDOWS.has(rawWindow)
    ? rawWindow
    : 'imediato';
  const autoUpdateEnabled = input.autoUpdateEnabled !== false && updateChannel !== 'congelada';
  const slug = sanitizeSlug(name, role);
  const licenseKey = cleanText(input.licenseKey, generateScopedLicenseKey('VPS', slug), 64);
  const pinnedBranch = sanitizeGitRef(String(input.pinnedBranch || 'main'), 'main');
  const rawCommit = typeof input.pinnedCommitSha === 'string' ? input.pinnedCommitSha.trim() : '';
  const pinnedCommitSha = rawCommit && GIT_SHA_RE.test(rawCommit) ? rawCommit.toLowerCase() : '';

  return {
    valid: true,
    data: {
      name,
      slug,
      role,
      provider,
      osImage,
      domain,
      appPort,
      enableSsl: input.enableSsl !== false,
      enableFirewall: input.enableFirewall !== false,
      telemetryIntervalSec,
      updateChannel,
      autoUpdateEnabled,
      maintenanceWindow,
      targetTenantId: typeof input.targetTenantId === 'string' ? input.targetTenantId.trim() || undefined : undefined,
      targetPartnerId: typeof input.targetPartnerId === 'string' ? input.targetPartnerId.trim() || undefined : undefined,
      licenseKey,
      pinnedBranch,
      pinnedCommitSha,
    },
  };
}

export function isWithinMaintenanceWindow(
  windowMode: VpsMaintenanceWindow,
  nowDate: Date = new Date(),
): boolean {
  if (windowMode === 'imediato') return true;
  // Convert to BRT (UTC-3) deterministically without host TZ dependency
  const brtMs = nowDate.getTime() - 3 * 60 * 60 * 1000;
  const brt = new Date(brtMs);
  const hour = brt.getUTCHours();
  const day = brt.getUTCDay(); // 0=Sun, 6=Sat
  if (windowMode === 'madrugada_02_05') {
    return hour >= 2 && hour < 5;
  }
  if (windowMode === 'fim_de_semana') {
    return (day === 0 || day === 6) && hour >= 2 && hour < 6;
  }
  return true;
}

export function evaluateVpsReleaseManifest(
  blueprint: VpsBlueprintRecord,
  policy: FleetUpdatePolicy,
  nowDate: Date = new Date(),
  licenseAllowed = true,
): VpsReleaseManifestResponse {
  const targetSha = policy.targetCommitSha.trim().toLowerCase();
  const currentSha = (blueprint.telemetry.runningCommitSha || '').trim().toLowerCase();
  const base: Omit<VpsReleaseManifestResponse, 'shouldUpdate' | 'reason'> = {
    blueprintId: blueprint.id,
    channel: blueprint.updateChannel,
    targetCommitSha: targetSha,
    targetVersionTag: policy.targetVersionTag,
    targetBranch: policy.targetBranch || 'main',
    autoRollbackOnFailure: policy.autoRollbackOnFailure,
    urgentHotfix: policy.urgentHotfix,
    waveStatus: policy.waveStatus,
    evaluatedAt: nowDate.toISOString(),
  };

  if (!licenseAllowed) {
    return {
      ...base,
      shouldUpdate: false,
      reason: 'Licença suspensa ou expirada — atualizações OTA pausadas.',
    };
  }
  if (!policy.autoRolloutEnabled) {
    return {
      ...base,
      shouldUpdate: false,
      reason: 'Auto-update global da frota está desativado no Super Admin.',
    };
  }
  if (policy.waveStatus === 'pausado_erro') {
    return {
      ...base,
      shouldUpdate: false,
      reason: 'Rollout pausado automaticamente por alerta de rollback em outro nó.',
    };
  }
  if (!blueprint.autoUpdateEnabled || blueprint.updateChannel === 'congelada') {
    return {
      ...base,
      shouldUpdate: false,
      reason: 'VPS configurada no canal Congelada (atualização apenas manual).',
    };
  }
  if (!targetSha || !GIT_SHA_RE.test(targetSha)) {
    return {
      ...base,
      shouldUpdate: false,
      reason: 'Nenhum commit alvo válido configurado na política de frota.',
    };
  }
  if (currentSha && targetSha.startsWith(currentSha.slice(0, 7))) {
    return {
      ...base,
      shouldUpdate: false,
      reason: `VPS já está na versão alvo (${policy.targetVersionTag} · ${targetSha.slice(0, 7)}).`,
    };
  }

  // Wave gating: Canary vs Estável
  if (blueprint.updateChannel === 'estavel' && policy.canaryFirstEnabled) {
    if (policy.waveStatus !== 'promovido_frota' && policy.waveStatus !== 'concluido') {
      return {
        ...base,
        shouldUpdate: false,
        reason: 'Aguardando aprovação da onda Canary antes de promover para clientes Estáveis.',
      };
    }
  }

  const effectiveWindow = blueprint.maintenanceWindow || policy.defaultMaintenanceWindow;
  if (!policy.urgentHotfix && !isWithinMaintenanceWindow(effectiveWindow, nowDate)) {
    return {
      ...base,
      shouldUpdate: false,
      reason: `Fora da janela de manutenção (${MAINTENANCE_WINDOW_LABELS[effectiveWindow]}).`,
    };
  }

  return {
    ...base,
    shouldUpdate: true,
    reason: policy.urgentHotfix
      ? `Hotfix urgente ${policy.targetVersionTag} liberado imediatamente.`
      : `Nova versão ${policy.targetVersionTag} (${targetSha.slice(0, 7)}) pronta para aplicação OTA.`,
  };
}

export function buildVpsSetupScript(
  blueprint: VpsBlueprintRecord,
  options: {
    superAdminUrl: string;
    githubRepoOwner: string;
    githubRepoName: string;
  },
): string {
  const safeAdminUrl = (() => {
    try {
      const u = new URL(options.superAdminUrl);
      if (u.protocol === 'https:' || u.protocol === 'http:') {
        return u.toString().replace(/\/+$/, '');
      }
    } catch {
      // fallback
    }
    return 'https://seu-superadmin.com.br';
  })();

  const repoPath =
    GITHUB_SLUG_RE.test(options.githubRepoOwner) && GITHUB_SLUG_RE.test(options.githubRepoName)
      ? `https://github.com/${options.githubRepoOwner}/${options.githubRepoName}.git`
      : 'https://github.com/SEU-USUARIO/zapsaaspro.git';

  const safeCheckout = blueprint.pinnedCommitSha
    ? `git checkout ${shellSingleQuote(blueprint.pinnedCommitSha)}`
    : `git checkout ${shellSingleQuote(blueprint.pinnedBranch)}`;

  const domain = blueprint.domain || `${blueprint.slug}.zapsaaspro.local`;

  const lines = [
    '#!/usr/bin/env bash',
    '# ==========================================================================',
    `# ZapSaaSPro — Instalador Automatizado de VPS (${VPS_ROLE_LABELS[blueprint.role].label})`,
    `# Servidor : ${blueprint.name} (${blueprint.slug})`,
    `# Provedor : ${VPS_PROVIDER_SPECS[blueprint.provider].name} · ${blueprint.osImage}`,
    `# Domínio  : ${domain}`,
    `# Licença  : ${blueprint.licenseKey}`,
    '# ==========================================================================',
    'set -euo pipefail',
    '',
    `APP_SLUG=${shellSingleQuote(blueprint.slug)}`,
    `APP_DIR="/opt/zapsaaspro/${blueprint.slug}"`,
    `APP_PORT=${blueprint.appPort}`,
    `APP_DOMAIN=${shellSingleQuote(domain)}`,
    `NODE_ROLE=${shellSingleQuote(blueprint.role)}`,
    `LICENSE_KEY=${shellSingleQuote(blueprint.licenseKey)}`,
    `VPS_NODE_ID=${shellSingleQuote(blueprint.id)}`,
    `VPS_NODE_TOKEN=${shellSingleQuote(blueprint.nodeToken)}`,
    `SUPER_ADMIN_URL=${shellSingleQuote(safeAdminUrl)}`,
    `REPO_URL=${shellSingleQuote(repoPath)}`,
    '',
    'echo ">>> [1/7] Atualizando sistema e instalando dependências (Node 20, FFmpeg, Nginx, PM2)..."',
    'export DEBIAN_FRONTEND=noninteractive',
    'apt-get update -y && apt-get install -y curl git ffmpeg nginx ca-certificates gnupg jq',
    'if ! command -v node >/dev/null 2>&1; then',
    '  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -',
    '  apt-get install -y nodejs',
    'fi',
    'npm install -g pm2',
    '',
    ...(blueprint.enableFirewall
      ? [
          'echo ">>> [2/7] Configurando Firewall UFW (SSH 22, HTTP 80, HTTPS 443)..."',
          'apt-get install -y ufw',
          'ufw allow OpenSSH',
          'ufw allow "Nginx Full"',
          'ufw --force enable',
          '',
        ]
      : ['echo ">>> [2/7] Firewall UFW pulado conforme configuração."', '']),
    'echo ">>> [3/7] Clonando repositório GitHub na versão definida..."',
    'mkdir -p /opt/zapsaaspro',
    'if [ -d "$APP_DIR/.git" ]; then',
    '  cd "$APP_DIR" && git fetch --all --tags',
    'else',
    '  git clone "$REPO_URL" "$APP_DIR"',
    '  cd "$APP_DIR"',
    'fi',
    safeCheckout,
    '',
    'echo ">>> [4/7] Gravando arquivo .env pré-configurado com licença e telemetria..."',
    'cat > "$APP_DIR/.env" <<EOF',
    'NODE_ENV=production',
    'PORT=${APP_PORT}',
    'INSTANCE_ROLE=${NODE_ROLE}',
    'LICENSE_REQUIRED=true',
    'LICENSE_KEY=${LICENSE_KEY}',
    'VPS_NODE_ID=${VPS_NODE_ID}',
    'SUPER_ADMIN_URL=${SUPER_ADMIN_URL}',
    'GEMINI_API_KEY=',
    'EOF',
    'chmod 600 "$APP_DIR/.env"',
    '',
    'echo ">>> [5/7] Instalando pacotes, compilando e subindo processo no PM2..."',
    'npm ci --omit=dev || npm install',
    'npm run build',
    'pm2 delete "zapsaaspro-$APP_SLUG" >/dev/null 2>&1 || true',
    'pm2 start npm --name "zapsaaspro-$APP_SLUG" -- run start',
    'pm2 save',
    'pm2 startup systemd -u root --hp /root >/dev/null 2>&1 || true',
    '',
    'echo ">>> [6/7] Configurando Reverse Proxy Nginx..."',
    'cat > "/etc/nginx/sites-available/$APP_SLUG" <<EOF',
    'server {',
    '  listen 80;',
    '  server_name ${APP_DOMAIN};',
    '  client_max_body_size 25M;',
    '  location / {',
    '    proxy_pass http://127.0.0.1:${APP_PORT};',
    '    proxy_http_version 1.1;',
    '    proxy_set_header Upgrade \\$http_upgrade;',
    '    proxy_set_header Connection "upgrade";',
    '    proxy_set_header Host \\$host;',
    '    proxy_set_header X-Real-IP \\$remote_addr;',
    '    proxy_set_header X-Forwarded-For \\$proxy_add_x_forwarded_for;',
    '    proxy_set_header X-Forwarded-Proto \\$scheme;',
    '  }',
    '}',
    'EOF',
    'ln -sf "/etc/nginx/sites-available/$APP_SLUG" "/etc/nginx/sites-enabled/$APP_SLUG"',
    'nginx -t && systemctl reload nginx',
    ...(blueprint.enableSsl && blueprint.domain
      ? [
          'apt-get install -y certbot python3-certbot-nginx',
          'certbot --nginx -d "$APP_DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect || echo "Aviso: configure o DNS antes de rodar o certbot."',
        ]
      : []),
    '',
    'echo ">>> [7/8] Instalando agente de telemetria periódica para o Super Admin..."',
    'cat > "/usr/local/bin/zsp-telemetry-$APP_SLUG.sh" <<\'TELEMETRY_EOF\'',
    '#!/usr/bin/env bash',
    `VPS_ID=${shellSingleQuote(blueprint.id)}`,
    `NODE_TOKEN=${shellSingleQuote(blueprint.nodeToken)}`,
    `ADMIN_URL=${shellSingleQuote(safeAdminUrl)}`,
    `APP_DIR="/opt/zapsaaspro/${blueprint.slug}"`,
    'CPU_PCT=$(top -bn1 | awk \'/Cpu\\(s\\)/ {printf "%.0f", 100 - $8}\' 2>/dev/null || echo 12)',
    'RAM_PCT=$(free | awk \'/Mem:/ {printf "%.0f", $3/$2 * 100}\' 2>/dev/null || echo 38)',
    'DISK_PCT=$(df / | awk \'NR==2 {gsub(/%/,""); print $5}\' 2>/dev/null || echo 25)',
    'UPTIME_H=$(awk \'{printf "%.0f", $1/3600}\' /proc/uptime 2>/dev/null || echo 1)',
    'COMMIT_SHA=$(git -C "$APP_DIR" rev-parse --short HEAD 2>/dev/null || echo "unknown")',
    'curl -fsS -X POST "$ADMIN_URL/api/studio/vps/telemetry" \\',
    '  -H "Content-Type: application/json" \\',
    '  -H "X-VPS-Node-Token: $NODE_TOKEN" \\',
    '  -d "{\\"blueprintId\\":\\"$VPS_ID\\",\\"cpuPercent\\":$CPU_PCT,\\"ramPercent\\":$RAM_PCT,\\"diskPercent\\":$DISK_PCT,\\"uptimeHours\\":$UPTIME_H,\\"runningCommitSha\\":\\"$COMMIT_SHA\\"}" >/dev/null 2>&1 || true',
    'TELEMETRY_EOF',
    'chmod +x "/usr/local/bin/zsp-telemetry-$APP_SLUG.sh"',
    '(crontab -l 2>/dev/null | grep -v "zsp-telemetry-$APP_SLUG.sh"; echo "* * * * * /usr/local/bin/zsp-telemetry-$APP_SLUG.sh") | crontab -',
    '"/usr/local/bin/zsp-telemetry-$APP_SLUG.sh" || true',
    '',
    'echo ">>> [8/8] Instalando agente OTA Auto-Update (Zero-Touch com Rollback Automático)..."',
    'cat > "/usr/local/bin/zsp-ota-updater-$APP_SLUG.sh" <<\'OTA_EOF\'',
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    `VPS_ID=${shellSingleQuote(blueprint.id)}`,
    `NODE_TOKEN=${shellSingleQuote(blueprint.nodeToken)}`,
    `ADMIN_URL=${shellSingleQuote(safeAdminUrl)}`,
    `APP_SLUG=${shellSingleQuote(blueprint.slug)}`,
    `APP_DIR="/opt/zapsaaspro/${blueprint.slug}"`,
    `APP_PORT=${blueprint.appPort}`,
    'LOCK_FILE="/tmp/zsp-ota-$APP_SLUG.lock"',
    'exec 9>"$LOCK_FILE"',
    'flock -n 9 || exit 0',
    'MANIFEST=$(curl -fsS --max-time 15 -H "X-VPS-Node-Token: $NODE_TOKEN" "$ADMIN_URL/api/studio/vps/release-manifest?blueprintId=$VPS_ID" || exit 0)',
    'SHOULD_UPDATE=$(printf "%s" "$MANIFEST" | jq -r ".shouldUpdate // false")',
    'if [ "$SHOULD_UPDATE" != "true" ]; then exit 0; fi',
    'TARGET_SHA=$(printf "%s" "$MANIFEST" | jq -r ".targetCommitSha // empty")',
    'TARGET_TAG=$(printf "%s" "$MANIFEST" | jq -r ".targetVersionTag // empty")',
    'AUTO_ROLLBACK=$(printf "%s" "$MANIFEST" | jq -r ".autoRollbackOnFailure // true")',
    'if ! printf "%s" "$TARGET_SHA" | grep -Eq "^[a-fA-F0-9]{7,40}$"; then exit 0; fi',
    'cd "$APP_DIR"',
    'PREV_SHA=$(git rev-parse HEAD)',
    'if [ "${PREV_SHA:0:7}" = "${TARGET_SHA:0:7}" ]; then exit 0; fi',
    'report_ota() {',
    '  curl -fsS -X POST "$ADMIN_URL/api/studio/vps/telemetry" \\',
    '    -H "Content-Type: application/json" \\',
    '    -H "X-VPS-Node-Token: $NODE_TOKEN" \\',
    '    -d "{\\"blueprintId\\":\\"$VPS_ID\\",\\"runningCommitSha\\":\\"$1\\",\\"runningVersionTag\\":\\"$2\\",\\"otaStatus\\":\\"$3\\",\\"lastOtaError\\":\\"$4\\"}" >/dev/null 2>&1 || true',
    '}',
    'report_ota "${PREV_SHA:0:7}" "$TARGET_TAG" "atualizando" ""',
    'update_ok=true',
    'if ! (git fetch origin --tags && git checkout "$TARGET_SHA" && (npm ci --omit=dev || npm install) && npm run build && pm2 reload "zapsaaspro-$APP_SLUG" --update-env); then',
    '  update_ok=false',
    'fi',
    'if [ "$update_ok" = "true" ]; then',
    '  sleep 4',
    '  if ! curl -fsS --max-time 8 "http://127.0.0.1:$APP_PORT/api/public/site-studio" >/dev/null 2>&1; then',
    '    update_ok=false',
    '  fi',
    'fi',
    'if [ "$update_ok" = "true" ]; then',
    '  report_ota "${TARGET_SHA:0:7}" "$TARGET_TAG" "atualizado" ""',
    'else',
    '  if [ "$AUTO_ROLLBACK" = "true" ]; then',
    '    git checkout "$PREV_SHA" && (npm ci --omit=dev || npm install) && npm run build && pm2 reload "zapsaaspro-$APP_SLUG" --update-env || true',
    '    report_ota "${PREV_SHA:0:7}" "$TARGET_TAG" "rollback_automatico" "Falha no build ou healthcheck; versao anterior restaurada automaticamente."',
    '  else',
    '    report_ota "${PREV_SHA:0:7}" "$TARGET_TAG" "erro" "Falha ao aplicar atualizacao OTA."',
    '  fi',
    'fi',
    'OTA_EOF',
    'chmod +x "/usr/local/bin/zsp-ota-updater-$APP_SLUG.sh"',
    '(crontab -l 2>/dev/null | grep -v "zsp-ota-updater-$APP_SLUG.sh"; echo "*/5 * * * * /usr/local/bin/zsp-ota-updater-$APP_SLUG.sh >> /var/log/zsp-ota-$APP_SLUG.log 2>&1") | crontab -',
    '',
    'echo "========================================================================"',
    'echo "  SETUP VPS CONCLUÍDO COM SUCESSO!"',
    'echo "  URL        : https://$APP_DOMAIN"',
    'echo "  Telemetria : ativa e reportando para $SUPER_ADMIN_URL"',
    'echo "  Auto-OTA   : ativo (verifica novas versões a cada 5 min com auto-rollback)"',
    'echo "========================================================================"',
    '',
  ];

  return lines.join('\n');
}

export function buildVpsDockerCompose(
  blueprint: VpsBlueprintRecord,
  superAdminUrl: string,
): string {
  return [
    'services:',
    `  zapsaaspro-${blueprint.slug}:`,
    '    build: .',
    `    container_name: zapsaaspro-${blueprint.slug}`,
    '    restart: unless-stopped',
    '    ports:',
    `      - "${blueprint.appPort}:${blueprint.appPort}"`,
    '    environment:',
    '      - NODE_ENV=production',
    `      - PORT=${blueprint.appPort}`,
    `      - INSTANCE_ROLE=${blueprint.role}`,
    '      - LICENSE_REQUIRED=true',
    `      - LICENSE_KEY=${blueprint.licenseKey}`,
    `      - VPS_NODE_ID=${blueprint.id}`,
    `      - SUPER_ADMIN_URL=${superAdminUrl}`,
    '    volumes:',
    '      - ./data:/app/data',
    '      - ./auth_info_baileys:/app/auth_info_baileys',
    '',
  ].join('\n');
}

export function buildCommitDeployCommand(input: {
  commitSha: string;
  branch: string;
  environment: DeployEnvironment;
}): string {
  const safeSha = sanitizeGitRef(input.commitSha, 'HEAD');
  const safeBranch = sanitizeGitRef(input.branch, 'main');
  return [
    `git fetch origin ${shellSingleQuote(safeBranch)} --tags`,
    `git checkout ${shellSingleQuote(safeSha)}`,
    'npm ci --no-audit --no-fund',
    'npm run build',
    `pm2 reload zapsaaspro-${input.environment} --update-env`,
  ].join(' && ');
}

export function validateDeployInput(raw: unknown):
  | {
      valid: true;
      data: {
        commitSha: string;
        commitMessage: string;
        branch: string;
        environment: DeployEnvironment;
        siteVersionId?: string;
      };
    }
  | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Dados de deploy inválidos.' };
  }
  const input = raw as Record<string, unknown>;
  const commitSha = typeof input.commitSha === 'string' ? input.commitSha.trim().toLowerCase() : '';
  if (!GIT_SHA_RE.test(commitSha)) {
    return { valid: false, error: 'Informe um hash de commit Git válido (7 a 40 caracteres hex).' };
  }
  const environment = String(input.environment || 'producao') as DeployEnvironment;
  if (!VALID_ENVS.has(environment)) {
    return { valid: false, error: 'Ambiente de deploy inválido (producao, staging ou canary_vps).' };
  }
  const branch = sanitizeGitRef(String(input.branch || 'main'), 'main');
  const commitMessage = cleanText(input.commitMessage, `Deploy commit ${commitSha.slice(0, 7)}`, 140);
  const siteVersionId =
    typeof input.siteVersionId === 'string' && input.siteVersionId.trim()
      ? input.siteVersionId.trim().slice(0, 64)
      : undefined;

  return {
    valid: true,
    data: {
      commitSha,
      commitMessage,
      branch,
      environment,
      siteVersionId,
    },
  };
}

export function computeStudioTelemetryOverview(
  state: SuperAdminStudioState,
): StudioTelemetryOverview {
  const activeVersion =
    state.versions.find((v) => v.id === state.activeVersionId) ?? state.versions[0];
  const nodes = state.vpsBlueprints;
  const onlineNodes = nodes.filter((n) => n.telemetry.status === 'online');
  const targetShort = (
    state.fleetPolicy?.targetCommitSha ||
    state.github.activeCommitSha ||
    ''
  )
    .slice(0, 7)
    .toLowerCase();

  let updatedVpsNodes = 0;
  let outdatedVpsNodes = 0;
  let canaryVpsNodes = 0;
  let rollbackAlertNodes = 0;
  for (const node of nodes) {
    if (node.updateChannel === 'canary') canaryVpsNodes += 1;
    if (node.telemetry.otaStatus === 'rollback_automatico' || node.telemetry.otaStatus === 'erro') {
      rollbackAlertNodes += 1;
    }
    const runningShort = (node.telemetry.runningCommitSha || '').slice(0, 7).toLowerCase();
    if (targetShort && runningShort === targetShort) {
      updatedVpsNodes += 1;
    } else if (node.updateChannel !== 'congelada' && node.autoUpdateEnabled) {
      outdatedVpsNodes += 1;
    }
  }

  const avgCpu =
    onlineNodes.length > 0
      ? Math.round(
          onlineNodes.reduce((acc, n) => acc + n.telemetry.cpuPercent, 0) / onlineNodes.length,
        )
      : 0;
  const avgRam =
    onlineNodes.length > 0
      ? Math.round(
          onlineNodes.reduce((acc, n) => acc + n.telemetry.ramPercent, 0) / onlineNodes.length,
        )
      : 0;

  let totalSub = 0;
  let activeSub = 0;
  let quotaCapacity = 0;
  for (const master of state.affiliateLicenses) {
    quotaCapacity += master.maxSubLicenses;
    totalSub += master.subLicenses.length;
    activeSub += master.subLicenses.filter((s) => s.status === 'ativa').length;
  }

  return {
    totalVersions: state.versions.length,
    publishedVersionTag: activeVersion?.versionTag ?? 'v1.0.0',
    activeCommitShort: state.github.activeCommitSha
      ? state.github.activeCommitSha.slice(0, 7)
      : 'HEAD',
    totalDeployments: state.deployments.length,
    totalVpsNodes: nodes.length,
    onlineVpsNodes: onlineNodes.length,
    updatedVpsNodes,
    outdatedVpsNodes,
    canaryVpsNodes,
    rollbackAlertNodes,
    avgVpsCpuPercent: avgCpu,
    avgVpsRamPercent: avgRam,
    totalMasterLicenses: state.affiliateLicenses.length,
    totalSubLicenses: totalSub,
    activeSubLicenses: activeSub,
    subLicenseQuotaCapacity: quotaCapacity,
  };
}

export function createInitialStudioState(nowMs = Date.now()): SuperAdminStudioState {
  const isoAgo = (hours: number) => new Date(nowMs - hours * 3600 * 1000).toISOString();
  const isoAhead = (days: number) => new Date(nowMs + days * 86400 * 1000).toISOString();

  const v1: SiteVersionRecord = {
    id: 'ver-prod-1-0',
    versionTag: 'v1.0.0',
    name: 'Produção Atual · Conversão Universal',
    notes: 'Versão oficial focada em todos os segmentos, com páginas dedicadas para /advogados e /dentistas.',
    status: 'published',
    commitSha: '9c4f2a1d8e7b6a5c4d3e2f1a0b9c8d7e6f5a4b3c',
    createdAt: isoAgo(72),
    publishedAt: isoAgo(48),
    content: { ...DEFAULT_SITE_CONTENT },
  };

  const v2: SiteVersionRecord = {
    id: 'ver-draft-1-1',
    versionTag: 'v1.1.0-campanha',
    name: 'Campanha Black / Lançamento API Oficial',
    notes: 'Inclui barra de anúncio promocional no topo e chamada enfatizando setup em 2 minutos.',
    status: 'draft',
    commitSha: 'f4b8e21a90c3d5e7f1a2b3c4d5e6f7a8b9c0d1e2',
    createdAt: isoAgo(18),
    content: {
      ...DEFAULT_SITE_CONTENT,
      announcementBannerEnabled: true,
      announcementText: 'Oferta de Lançamento: 14 dias grátis + Assistente IA configurado com seu site em 2 minutos.',
      announcementCtaLabel: 'Garantir 14 dias grátis',
      primaryCtaLabel: 'Começar 14 dias grátis',
    },
  };

  const master1Id = 'aff-master-01';
  const master2Id = 'aff-master-02';

  return {
    activeVersionId: v1.id,
    versions: [v1, v2],
    github: {
      repoOwner: 'zapsaaspro',
      repoName: 'zapsaaspro-platform',
      defaultBranch: 'main',
      deployTargetUrl: 'https://app.zapsaaspro.com.br',
      deployWebhookUrl: '',
      autoTelemetryPing: true,
      tokenConfigured: false,
      tokenMasked: '',
      activeCommitSha: '9c4f2a1d8e7b6a5c4d3e2f1a0b9c8d7e6f5a4b3c',
      activeVersionTag: 'v1.0.0',
      lastSyncedAt: isoAgo(1),
    },
    installerChannel: createDefaultInstallerChannelConfig(isoAgo(1)),
    fleetPolicy: {
      autoRolloutEnabled: true,
      canaryFirstEnabled: true,
      autoRollbackOnFailure: true,
      aiOrchestratedRollout: true,
      defaultMaintenanceWindow: 'imediato',
      targetCommitSha: '9c4f2a1d8e7b6a5c4d3e2f1a0b9c8d7e6f5a4b3c',
      targetVersionTag: 'v1.0.0',
      targetBranch: 'main',
      releaseNotes: 'Release estável com Studio IA, LGPD customizável e galeria por nicho.',
      urgentHotfix: false,
      waveStatus: 'promovido_frota',
      lastRolloutAt: isoAgo(2),
      lastPromotedAt: isoAgo(1),
    },
    recentCommits: [
      {
        sha: '9c4f2a1d8e7b6a5c4d3e2f1a0b9c8d7e6f5a4b3c',
        shortSha: '9c4f2a1',
        message: 'feat(studio): painel de métricas, LGPD customizável e galeria por nicho',
        authorName: 'Engenharia ZapSaaSPro',
        committedAt: isoAgo(2),
        htmlUrl: 'https://github.com/zapsaaspro/zapsaaspro-platform/commit/9c4f2a1',
        branch: 'main',
      },
      {
        sha: 'f4b8e21a90c3d5e7f1a2b3c4d5e6f7a8b9c0d1e2',
        shortSha: 'f4b8e21',
        message: 'feat(landing): páginas dedicadas /advogados e /dentistas + seção 5 passos',
        authorName: 'Engenharia ZapSaaSPro',
        committedAt: isoAgo(14),
        htmlUrl: 'https://github.com/zapsaaspro/zapsaaspro-platform/commit/f4b8e21',
        branch: 'main',
      },
      {
        sha: '3a7d910c55b4e8f2a1c0d9e8f7a6b5c4d3e2f1a0',
        shortSha: '3a7d910',
        message: 'feat(superadmin): central executiva IA autônoma e campanhas de transmissão',
        authorName: 'Engenharia ZapSaaSPro',
        committedAt: isoAgo(36),
        htmlUrl: 'https://github.com/zapsaaspro/zapsaaspro-platform/commit/3a7d910',
        branch: 'main',
      },
    ],
    deployments: [
      {
        id: 'dep-seed-01',
        commitSha: '9c4f2a1d8e7b6a5c4d3e2f1a0b9c8d7e6f5a4b3c',
        shortSha: '9c4f2a1',
        commitMessage: 'feat(studio): painel de métricas, LGPD customizável e galeria por nicho',
        branch: 'main',
        environment: 'producao',
        siteVersionId: v1.id,
        siteVersionTag: v1.versionTag,
        status: 'sucesso',
        triggeredBy: 'Super Admin',
        webhookDispatched: false,
        webhookMessage: 'Release publicado e sincronizado com telemetria.',
        createdAt: isoAgo(2),
        durationMs: 18400,
      },
    ],
    vpsBlueprints: [
      {
        id: 'vps-node-solar-01',
        name: 'VPS Produção · Solar Horizonte',
        slug: 'solar-horizonte',
        role: 'tenant',
        provider: 'hetzner',
        osImage: 'ubuntu-24.04',
        domain: 'solar.zapsaaspro.com.br',
        appPort: 3000,
        enableSsl: true,
        enableFirewall: true,
        telemetryIntervalSec: 60,
        updateChannel: 'estavel',
        autoUpdateEnabled: true,
        maintenanceWindow: 'madrugada_02_05',
        licenseKey: 'ZSP-VPS-SOLAR-9A41-B8C2',
        nodeToken: 'ntok_seed_solar_01',
        pinnedBranch: 'main',
        pinnedCommitSha: '9c4f2a1d8e7b6a5c4d3e2f1a0b9c8d7e6f5a4b3c',
        createdAt: isoAgo(40),
        telemetry: {
          status: 'online',
          cpuPercent: 18,
          ramPercent: 41,
          diskPercent: 27,
          latencyMs: 38,
          uptimeHours: 142,
          activeWhatsappSessions: 2,
          runningCommitSha: '9c4f2a1',
          runningVersionTag: 'v1.0.0',
          otaStatus: 'atualizado',
          lastOtaUpdateAt: isoAgo(2),
          lastHeartbeatAt: new Date(nowMs - 2 * 60 * 1000).toISOString(),
        },
      },
      {
        id: 'vps-node-afiliado-01',
        name: 'VPS White-Label · Agência Escala Digital',
        slug: 'agencia-escala',
        role: 'afiliado',
        provider: 'hostinger',
        osImage: 'ubuntu-24.04',
        domain: 'painel.escaladigital.com.br',
        appPort: 3000,
        enableSsl: true,
        enableFirewall: true,
        telemetryIntervalSec: 60,
        updateChannel: 'estavel',
        autoUpdateEnabled: true,
        maintenanceWindow: 'imediato',
        targetPartnerId: 'partner-01',
        licenseKey: 'ZSP-MST-ESCAL-77D1-E3F4',
        nodeToken: 'ntok_seed_afiliado_01',
        pinnedBranch: 'main',
        pinnedCommitSha: '9c4f2a1d8e7b6a5c4d3e2f1a0b9c8d7e6f5a4b3c',
        createdAt: isoAgo(22),
        telemetry: {
          status: 'online',
          cpuPercent: 26,
          ramPercent: 52,
          diskPercent: 34,
          latencyMs: 51,
          uptimeHours: 96,
          activeWhatsappSessions: 5,
          runningCommitSha: 'f4b8e21',
          runningVersionTag: 'v0.9.8',
          otaStatus: 'atualizacao_pendente',
          lastHeartbeatAt: new Date(nowMs - 4 * 60 * 1000).toISOString(),
        },
      },
      {
        id: 'vps-node-suporte-01',
        name: 'VPS NOC · Suporte & Homologação (Canary)',
        slug: 'noc-suporte',
        role: 'suporte',
        provider: 'contabo',
        osImage: 'debian-12',
        domain: 'suporte.zapsaaspro.com.br',
        appPort: 3000,
        enableSsl: true,
        enableFirewall: true,
        telemetryIntervalSec: 30,
        updateChannel: 'canary',
        autoUpdateEnabled: true,
        maintenanceWindow: 'imediato',
        licenseKey: 'ZSP-VPS-NOCSP-11B2-C9A0',
        nodeToken: 'ntok_seed_suporte_01',
        pinnedBranch: 'main',
        pinnedCommitSha: '9c4f2a1d8e7b6a5c4d3e2f1a0b9c8d7e6f5a4b3c',
        createdAt: isoAgo(12),
        telemetry: {
          status: 'online',
          cpuPercent: 14,
          ramPercent: 36,
          diskPercent: 21,
          latencyMs: 29,
          uptimeHours: 48,
          activeWhatsappSessions: 1,
          runningCommitSha: '9c4f2a1',
          runningVersionTag: 'v1.0.0',
          otaStatus: 'atualizado',
          lastOtaUpdateAt: isoAgo(2),
          lastHeartbeatAt: new Date(nowMs - 1 * 60 * 1000).toISOString(),
        },
      },
    ],
    affiliateLicenses: [
      {
        id: master1Id,
        partnerId: 'partner-01',
        partnerName: 'Agência Escala Digital',
        partnerCode: 'ESCALA20',
        masterLicenseKey: 'ZSP-MST-ESCAL-77D1-E3F4',
        maxSubLicenses: 15,
        allowedPlans: ['starter', 'pro', 'enterprise'],
        status: 'ativa',
        vpsAllowed: true,
        whiteLabelBrand: 'EscalaZap IA',
        createdAt: isoAgo(240),
        expiresAt: isoAhead(320),
        subLicenses: [
          {
            id: 'sub-lic-01',
            masterLicenseId: master1Id,
            partnerId: 'partner-01',
            licenseKey: 'ZSP-SUB-CLINI-4F21-90AA',
            clientCompanyName: 'Clínica Sorriso Pleno',
            clientEmail: 'contato@sorrisopleno.com.br',
            planId: 'pro',
            status: 'ativa',
            assignedDomain: 'sorrisopleno.escaladigital.com.br',
            vpsBlueprintId: 'vps-node-afiliado-01',
            issuedAt: isoAgo(120),
            expiresAt: isoAhead(28),
            lastHeartbeatAt: new Date(nowMs - 6 * 60 * 1000).toISOString(),
            activeSessions: 2,
            messagesUsedMonth: 4120,
          },
          {
            id: 'sub-lic-02',
            masterLicenseId: master1Id,
            partnerId: 'partner-01',
            licenseKey: 'ZSP-SUB-IMOBV-88C2-12DE',
            clientCompanyName: 'Imobiliária Vista Sul',
            clientEmail: 'diretoria@vistasulimoveis.com.br',
            planId: 'starter',
            status: 'ativa',
            assignedDomain: 'vistasul.escaladigital.com.br',
            vpsBlueprintId: 'vps-node-afiliado-01',
            issuedAt: isoAgo(72),
            expiresAt: isoAhead(25),
            lastHeartbeatAt: new Date(nowMs - 11 * 60 * 1000).toISOString(),
            activeSessions: 1,
            messagesUsedMonth: 1640,
          },
        ],
      },
      {
        id: master2Id,
        partnerId: 'partner-02',
        partnerName: 'Consultoria Vendas Pro',
        partnerCode: 'VENDASPRO',
        masterLicenseKey: 'ZSP-MST-VENDP-51A9-CC04',
        maxSubLicenses: 10,
        allowedPlans: ['starter', 'pro'],
        status: 'ativa',
        vpsAllowed: true,
        whiteLabelBrand: 'VendasPro Bot',
        createdAt: isoAgo(160),
        expiresAt: isoAhead(180),
        subLicenses: [
          {
            id: 'sub-lic-03',
            masterLicenseId: master2Id,
            partnerId: 'partner-02',
            licenseKey: 'ZSP-SUB-AUTOP-3C10-7B22',
            clientCompanyName: 'AutoPrime Multimarcas',
            clientEmail: 'vendas@autoprime.com.br',
            planId: 'pro',
            status: 'pausada',
            assignedDomain: 'autoprime.vendaspro.com.br',
            issuedAt: isoAgo(90),
            expiresAt: isoAhead(12),
            activeSessions: 0,
            messagesUsedMonth: 890,
          },
        ],
      },
    ],
  };
}
