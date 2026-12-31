import { NICHE_PRESETS, type NicheId } from './niches.js';
import type { TenantAiKeyPublic } from './aiProviders.js';
import type { TenantWebhookPublic, WebhookDeliveryRecord } from './webhooks.js';
import type { CatalogProduct, CatalogSalesConfig } from './catalog.js';
import type { PixWebhookConfig, PixWebhookLogRecord } from './pixWebhook.js';
import type { TenantKnowledgeBase } from './tenantKnowledge.js';
import type { TenantPlatformConfig } from './agentPlatform.js';
import type { WhatsAppBotModeConfig } from './whatsappBotMode.js';
import type { TenantAndroidAppConfig, TenantApkBuildRecord } from './tenantApk.js';
import type { BrowserExtensionConfig } from './browserExtension.js';

export type PlanId = 'trial' | 'starter' | 'pro' | 'enterprise';
export type LicenseStatus = 'ativa' | 'trial' | 'carencia' | 'suspensa' | 'expirada';

export interface PlanSpec {
  id: PlanId;
  name: string;
  audience: string;
  monthlyPriceBRL: number;
  maxSessions: number;
  monthlyMessagesLimit: number;
  monthlyAudioLimit: number;
  monthlyCardsLimit: number;
  trialDays?: number;
  recommended?: boolean;
  highlights: string[];
}

export const PLAN_SPECS: Record<PlanId, PlanSpec> = {
  trial: {
    id: 'trial',
    name: 'Trial 14 dias',
    audience: 'Para validar seu nicho no WhatsApp real',
    monthlyPriceBRL: 0,
    maxSessions: 1,
    monthlyMessagesLimit: 300,
    monthlyAudioLimit: 60,
    monthlyCardsLimit: 25,
    trialDays: 14,
    highlights: [
      '1 número WhatsApp (Baileys Multi-Device)',
      'Ambiente pré-configurado no nicho escolhido',
      'Transcrição de áudio e visão de imagens IA',
      'Cards PNG de proposta e cobrança PIX',
    ],
  },
  starter: {
    id: 'starter',
    name: 'Starter',
    audience: 'Para operações enxutas e consultores',
    monthlyPriceBRL: 197,
    maxSessions: 1,
    monthlyMessagesLimit: 2500,
    monthlyAudioLimit: 400,
    monthlyCardsLimit: 150,
    highlights: [
      '1 número WhatsApp conectado 24/7',
      '2.500 mensagens IA + 400 áudios PTT/mês',
      '150 cards PNG personalizados com sua marca',
      'CRM completo com etapas do seu segmento',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    audience: 'Para equipes comerciais em escala',
    monthlyPriceBRL: 497,
    maxSessions: 5,
    monthlyMessagesLimit: 15000,
    monthlyAudioLimit: 2500,
    monthlyCardsLimit: 1000,
    recommended: true,
    highlights: [
      'Até 5 números WhatsApp simultâneos (multi-sessão)',
      '15.000 mensagens IA + 2.500 áudios PTT/mês',
      '1.000 cards PNG + página pública PIX/Boleto',
      'Telemetria em tempo real e pausa IA por conversa',
    ],
  },
  enterprise: {
    id: 'enterprise',
    name: 'Enterprise',
    audience: 'Para redes, franquias e multi-unidades',
    monthlyPriceBRL: 1290,
    maxSessions: 20,
    monthlyMessagesLimit: 80000,
    monthlyAudioLimit: 12000,
    monthlyCardsLimit: 5000,
    highlights: [
      'Até 20 números WhatsApp + multi-unidades',
      '80.000 mensagens IA + 12.000 áudios PTT/mês',
      '5.000 cards PNG + webhooks e API dedicados',
      'SLA prioritário e carência estendida de licença',
    ],
  },
};

export const PLAN_LIST: PlanSpec[] = [
  PLAN_SPECS.starter,
  PLAN_SPECS.pro,
  PLAN_SPECS.enterprise,
];

export interface TenantTelemetry {
  messagesText: number;
  audiosProcessed: number;
  imagesProcessed: number;
  leadsTotal: number;
  activeSessions: number;
  aiRepliesCount: number;
  avgLatencyMs: number;
  uptimePercent: number;
  lastHeartbeatAt: string;
  agentVersion: string;
}

export interface TenantRecord {
  id: string;
  slug: string;
  companyName: string;
  brandName?: string;
  brandSubtitle?: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  ownerUid?: string;
  partnerCode?: string;
  billingGateway?:
    | 'stripe'
    | 'mercadopago'
    | 'google_pay'
    | 'apple_pay'
    | 'paypal'
    | 'binance_pay'
    | 'web3'
    | 'manual_pix';
  nicheId: NicheId;
  planId: PlanId;
  licenseKey: string;
  installSerial?: string;
  licenseStatus: LicenseStatus;
  graceHours: number;
  createdAt: string;
  expiresAt: string;
  telemetry: TenantTelemetry;
  aiKeys?: TenantAiKeyPublic[];
  webhooks?: TenantWebhookPublic[];
  webhookDeliveries?: WebhookDeliveryRecord[];
  catalogItems?: CatalogProduct[];
  catalogConfig?: CatalogSalesConfig;
  pixWebhookConfig?: PixWebhookConfig;
  pixWebhookLogs?: PixWebhookLogRecord[];
  processedPixEndToEndIds?: string[];
  knowledgeBase?: TenantKnowledgeBase;
  platformConfig?: TenantPlatformConfig;
  whatsappBotMode?: WhatsAppBotModeConfig;
  androidAppConfig?: TenantAndroidAppConfig;
  androidApkBuilds?: TenantApkBuildRecord[];
  browserExtensionConfig?: BrowserExtensionConfig;
  googleInitialSetup?: import('./googleWorkspace').TenantGoogleSetupRecord;
  trackingConfig?: import('./tenantTracking').TenantTrackingPublicConfig;
}

export type TelemetryEventType =
  | 'tenant_created'
  | 'heartbeat'
  | 'message_text'
  | 'audio_ptt'
  | 'image_card'
  | 'license_updated'
  | 'whatsapp_session'
  | 'webhook_delivery'
  | 'billing_payment'
  | 'knowledge_scan';

export interface TelemetryEvent {
  id: string;
  tenantId: string;
  companyName: string;
  type: TelemetryEventType;
  summary: string;
  timestamp: string;
}

export interface LicenseValidationResult {
  effectiveStatus: LicenseStatus;
  allowed: boolean;
  daysRemaining: number;
  inGracePeriod: boolean;
  reason: string;
}

export interface FleetTelemetrySummary {
  totalTenants: number;
  activeCount: number;
  trialCount: number;
  graceCount: number;
  blockedCount: number;
  mrrBRL: number;
  totalMessages: number;
  totalAudios: number;
  totalImages: number;
  totalLeads: number;
  activeWhatsAppSessions: number;
  avgLatencyMs: number;
}

export interface TenantSignupInput {
  companyName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  nicheId: string;
  planId: string;
}

const LICENSE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function slugifyCompanyName(name: string): string {
  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || 'tenant';
}

export function generateLicenseKey(seed?: string): string {
  const groups: string[] = [];
  if (seed) {
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i += 1) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    for (let g = 0; g < 3; g += 1) {
      let part = '';
      for (let c = 0; c < 4; c += 1) {
        hash ^= hash >>> 13;
        hash = Math.imul(hash, 1274126177);
        hash ^= hash >>> 16;
        const idx = Math.abs(hash) % LICENSE_ALPHABET.length;
        part += LICENSE_ALPHABET[idx];
      }
      groups.push(part);
    }
  } else {
    for (let g = 0; g < 3; g += 1) {
      let part = '';
      for (let c = 0; c < 4; c += 1) {
        const idx = Math.floor(Math.random() * LICENSE_ALPHABET.length);
        part += LICENSE_ALPHABET[idx];
      }
      groups.push(part);
    }
  }
  return `ZAP-${groups.join('-')}`;
}

export function generateInstallSerial(seed?: string): string {
  const groups: string[] = [];
  if (seed) {
    let hash = 3735928559;
    for (let i = 0; i < seed.length; i += 1) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    for (let g = 0; g < 3; g += 1) {
      let part = '';
      for (let c = 0; c < 4; c += 1) {
        hash ^= hash >>> 15;
        hash = Math.imul(hash, 2246822519);
        hash ^= hash >>> 13;
        const idx = Math.abs(hash) % LICENSE_ALPHABET.length;
        part += LICENSE_ALPHABET[idx];
      }
      groups.push(part);
    }
  } else {
    for (let g = 0; g < 3; g += 1) {
      let part = '';
      for (let c = 0; c < 4; c += 1) {
        const idx = Math.floor(Math.random() * LICENSE_ALPHABET.length);
        part += LICENSE_ALPHABET[idx];
      }
      groups.push(part);
    }
  }
  return `SER-${groups.join('-')}`;
}

export function resolveTenantInstallSerial(
  tenant: Pick<TenantRecord, 'id' | 'slug' | 'licenseKey' | 'installSerial'>,
): string {
  const existing = typeof tenant.installSerial === 'string' ? tenant.installSerial.trim().toUpperCase() : '';
  if (existing) return existing;
  return generateInstallSerial(`${tenant.id}:${tenant.slug}:${tenant.licenseKey}`);
}

export function evaluateLicenseStatus(
  tenant: Pick<TenantRecord, 'licenseStatus' | 'planId' | 'expiresAt' | 'graceHours'>,
  now: Date = new Date(),
): LicenseValidationResult {
  if (tenant.licenseStatus === 'suspensa') {
    return {
      effectiveStatus: 'suspensa',
      allowed: false,
      daysRemaining: 0,
      inGracePeriod: false,
      reason: 'Licença suspensa manualmente pela administração.',
    };
  }

  const expiryMs = Date.parse(tenant.expiresAt);
  if (Number.isNaN(expiryMs)) {
    return {
      effectiveStatus: 'expirada',
      allowed: false,
      daysRemaining: 0,
      inGracePeriod: false,
      reason: 'Data de validade da licença inválida.',
    };
  }

  const diffMs = expiryMs - now.getTime();
  const graceMs = Math.max(0, tenant.graceHours) * 3600 * 1000;

  if (diffMs >= 0) {
    const daysRemaining = Math.max(1, Math.ceil(diffMs / (24 * 3600 * 1000)));
    const effectiveStatus: LicenseStatus = tenant.planId === 'trial' ? 'trial' : 'ativa';
    return {
      effectiveStatus,
      allowed: true,
      daysRemaining,
      inGracePeriod: false,
      reason:
        effectiveStatus === 'trial'
          ? `Período de avaliação ativo (${daysRemaining}d restantes).`
          : `Licença válida e operacional (${daysRemaining}d restantes).`,
    };
  }

  if (Math.abs(diffMs) <= graceMs) {
    const hoursLeft = Math.max(1, Math.ceil((graceMs - Math.abs(diffMs)) / (3600 * 1000)));
    return {
      effectiveStatus: 'carencia',
      allowed: true,
      daysRemaining: 0,
      inGracePeriod: true,
      reason: `Licença vencida em período de carência (${hoursLeft}h restantes antes do bloqueio).`,
    };
  }

  return {
    effectiveStatus: 'expirada',
    allowed: false,
    daysRemaining: 0,
    inGracePeriod: false,
    reason: 'Licença expirada após término da carência. Renove para liberar envios e IA.',
  };
}

export function calculateQuotaUsagePercent(used: number, limit: number): number {
  if (limit <= 0) return 0;
  return Math.min(100, Math.round((Math.max(0, used) / limit) * 100));
}

export function addDaysToIso(baseIso: string, days: number, now: Date = new Date()): string {
  const baseMs = Date.parse(baseIso);
  const startMs = Number.isNaN(baseMs) || baseMs < now.getTime() ? now.getTime() : baseMs;
  const target = new Date(startMs + days * 24 * 3600 * 1000);
  return target.toISOString();
}

export function calculateFleetTelemetrySummary(
  tenants: TenantRecord[],
  now: Date = new Date(),
): FleetTelemetrySummary {
  let activeCount = 0;
  let trialCount = 0;
  let graceCount = 0;
  let blockedCount = 0;
  let mrrBRL = 0;
  let totalMessages = 0;
  let totalAudios = 0;
  let totalImages = 0;
  let totalLeads = 0;
  let activeWhatsAppSessions = 0;
  let latencySum = 0;
  let latencyCount = 0;

  for (const tenant of tenants) {
    const evalRes = evaluateLicenseStatus(tenant, now);
    if (evalRes.effectiveStatus === 'ativa') {
      activeCount += 1;
      mrrBRL += PLAN_SPECS[tenant.planId]?.monthlyPriceBRL ?? 0;
    } else if (evalRes.effectiveStatus === 'trial') {
      trialCount += 1;
    } else if (evalRes.effectiveStatus === 'carencia') {
      graceCount += 1;
      mrrBRL += PLAN_SPECS[tenant.planId]?.monthlyPriceBRL ?? 0;
    } else {
      blockedCount += 1;
    }

    totalMessages += tenant.telemetry.messagesText;
    totalAudios += tenant.telemetry.audiosProcessed;
    totalImages += tenant.telemetry.imagesProcessed;
    totalLeads += tenant.telemetry.leadsTotal;
    activeWhatsAppSessions += tenant.telemetry.activeSessions;
    if (tenant.telemetry.avgLatencyMs > 0) {
      latencySum += tenant.telemetry.avgLatencyMs;
      latencyCount += 1;
    }
  }

  return {
    totalTenants: tenants.length,
    activeCount,
    trialCount,
    graceCount,
    blockedCount,
    mrrBRL,
    totalMessages,
    totalAudios,
    totalImages,
    totalLeads,
    activeWhatsAppSessions,
    avgLatencyMs: latencyCount > 0 ? Math.round(latencySum / latencyCount) : 0,
  };
}

export function validateTenantSignupInput(
  input: Partial<TenantSignupInput>,
): { valid: true; data: { companyName: string; ownerName: string; ownerEmail: string; ownerPhone: string; nicheId: NicheId; planId: PlanId } } | { valid: false; error: string } {
  const companyName = typeof input.companyName === 'string' ? input.companyName.trim() : '';
  const ownerName = typeof input.ownerName === 'string' ? input.ownerName.trim() : '';
  const ownerEmail = typeof input.ownerEmail === 'string' ? input.ownerEmail.trim().toLowerCase() : '';
  const ownerPhone = typeof input.ownerPhone === 'string' ? input.ownerPhone.trim() : '';
  const nicheIdRaw = typeof input.nicheId === 'string' ? input.nicheId.trim() : '';
  const planIdRaw = typeof input.planId === 'string' ? input.planId.trim() : 'trial';

  if (companyName.length < 2) {
    return { valid: false, error: 'Informe o nome da sua empresa (mínimo 2 caracteres).' };
  }
  if (ownerName.length < 2) {
    return { valid: false, error: 'Informe o nome do responsável pelo tenant.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) {
    return { valid: false, error: 'Informe um e-mail corporativo válido.' };
  }
  const phoneDigits = ownerPhone.replace(/\D/g, '');
  if (phoneDigits.length < 10) {
    return { valid: false, error: 'Informe um WhatsApp com DDD válido (ex: 11 99999-8888).' };
  }

  const matchedNiche = NICHE_PRESETS.find((n) => n.id === nicheIdRaw);
  if (!matchedNiche) {
    return { valid: false, error: 'Selecione um nicho pré-configurado válido.' };
  }

  const validPlans: PlanId[] = ['trial', 'starter', 'pro', 'enterprise'];
  const planId: PlanId = validPlans.includes(planIdRaw as PlanId) ? (planIdRaw as PlanId) : 'trial';

  return {
    valid: true,
    data: {
      companyName,
      ownerName,
      ownerEmail,
      ownerPhone,
      nicheId: matchedNiche.id,
      planId,
    },
  };
}
