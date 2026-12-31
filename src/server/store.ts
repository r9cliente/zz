import fs from 'node:fs';
import path from 'node:path';
import {
  extractPhoneFromJid,
  normalizeWhatsAppDigits,
  phoneToWhatsAppJid,
  type BotSettings,
  type Invoice,
  type Lead,
  type LeadStage,
  type WhatsAppSession,
} from '../shared/consortium.js';
import {
  buildSuperCrmLeadKey,
  buildSuperCrmLeadRecord,
  computeSuperCrmSummary,
  isValidSuperCrmBulkAction,
  isValidSuperCrmStage,
  type SuperCrmBulkActionRequest,
  type SuperCrmLeadRecord,
  type SuperCrmResponse,
} from '../shared/superCrm.js';
import {
  analyzeLeadIntentProfile,
  discoverIntentAudiences,
  evaluateIntentAudience,
  isValidIntentSignalId,
  isValidLeadTemperature,
  slugifyNicheName,
  type IntentAudienceDiscoveryResponse,
  type IntentAudienceFilters,
  type IntentAudienceRecord,
} from '../shared/intentAudiences.js';
import {
  sanitizeAdCampaignDraft,
  type AdCampaignDraft,
  type AdCampaignStatus,
  type AdExportLogEntry,
  type SuperCrmAdCampaignRecord,
} from '../shared/adCampaignExport.js';
import {
  DEFAULT_UI_DISPLAY_CONFIG,
  sanitizeUiDisplayConfig,
  type UiDisplayConfig,
} from '../shared/uiDisplayConfig.js';
import { getNichePreset, type NicheId, type NichePreset } from '../shared/niches.js';
import {
  addDaysToIso,
  evaluateLicenseStatus,
  generateInstallSerial,
  generateLicenseKey,
  resolveTenantInstallSerial,
  slugifyCompanyName,
  type LicenseStatus,
  type PlanId,
  type TelemetryEvent,
  type TelemetryEventType,
  type TenantRecord,
} from '../shared/tenants.js';
import {
  sanitizeTenantGoogleSetupRecord,
  type TenantGoogleSetupRecord,
} from '../shared/googleWorkspace.js';
import {
  buildSuperCrmTrackingSnapshot,
  buildTenantRetargetingAudiences,
  createDefaultTenantTrackingConfig,
  sanitizeTenantTrackingUpdate,
  applyTrackingEventToConfig,
  buildGa4MeasurementProtocolPayload,
  sanitizeTrackingEventPayload,
  TRACKING_EVENT_NAMES,
  type SanitizedTrackingEventInput,
  type SuperCrmTrackingSnapshot,
  type TenantRetargetingBlueprint,
  type TenantTrackingPublicConfig,
  type TenantTrackingSecrets,
  type TrackingEventName,
} from '../shared/tenantTracking.js';
import crypto from 'node:crypto';
import {
  AI_PROVIDER_MAP,
  maskApiKey,
  type AiKeyRole,
  type AiProviderId,
  type TenantAiKeyPublic,
} from '../shared/aiProviders.js';
import {
  WEBHOOK_PRESET_MAP,
  maskWebhookHeaderValue,
  maskWebhookSecret,
  type TenantWebhookPublic,
  type WebhookDeliveryRecord,
  type WebhookEventName,
  type WebhookHeaderEntry,
  type WebhookSystemPresetId,
} from '../shared/webhooks.js';
import {
  EXTERNAL_GATEWAY_IDS,
  PAYMENT_GATEWAY_META,
  calculateCommissionForPayment,
  evaluateCommissionTransition,
  isValidWeb3Address,
  type BillingGatewayId,
  type BillingTransactionRecord,
  type CommissionRecord,
  type CommissionStatus,
  type ExternalGatewayId,
  type GatewayConfigPublic,
  type PartnerAffiliateRecord,
  type PartnerStatus,
  type TransactionStatus,
} from '../shared/billing.js';
import {
  isGatewayCredentialsConfigured,
  isGatewayWebhookSecretConfigured,
} from './billing.js';
import {
  clampManualPriority,
  clampMaxPromptItems,
  createDefaultCatalogSalesConfig,
  createSeedCatalogForNiche,
  detectMentionedCatalogProducts,
  isValidRankingStrategy,
  mapBaileysProductToCatalogItem,
  rankCatalogProducts,
  type BaileysCatalogProductLike,
  type CatalogProduct,
  type CatalogSalesConfig,
  type RankedCatalogProduct,
} from '../shared/catalog.js';
import {
  createDefaultPixWebhookConfig,
  isValidPixWebhookProvider,
  maskPixWebhookSecret,
  type PixWebhookConfig,
  type PixWebhookLogRecord,
  type PixWebhookProviderId,
} from '../shared/pixWebhook.js';
import { generatePixWebhookSecret } from './pixWebhookCrypto.js';
import { deleteTenantKeySecret, getTenantKeySecret, storeTenantKeySecret } from './keyVault.js';
import {
  createEmptyKnowledgeBase,
  synthesizeTenantOperationalDossier,
  type TenantCompanyProfile,
  type TenantKnowledgeBase,
} from '../shared/tenantKnowledge.js';
import {
  createDefaultPlatformConfig,
  type CalendarMeetingRecord,
  type FollowUpHistoryItem,
  type TenantPlatformConfig,
  type TrainingQaItem,
} from '../shared/agentPlatform.js';
import {
  createDefaultBroadcastCampaignsForNiche,
  type BroadcastCampaign,
} from '../shared/broadcastCampaigns.js';
import { computeMrrAnalytics } from '../shared/billing.js';
import {
  buildDeterministicExecutiveBriefing,
  computeFleetDiagnostics,
  createDefaultSuperAdminAiConfig,
  createDefaultSuperAdminMandates,
  mergeProposedActionsWithExisting,
  type FleetDiagnosticsReport,
  type SuperAdminAiAction,
  type SuperAdminAiConfig,
  type SuperAdminAuditLogEntry,
  type SuperAdminAutonomyMode,
  type SuperAdminBriefing,
  type SuperAdminMandateId,
} from '../shared/superAdminAi.js';
import { getStudioState, triggerFleetOtaRollout } from './studioStore.js';
import {
  BOT_COMMANDER_ROLE_LABELS,
  MAX_COMMAND_HISTORY,
  MAX_COMMANDER_INSTRUCTIONS,
  createDefaultWhatsAppBotModeConfig,
  isValidWhatsAppConnectionMode,
  matchAuthorizedCommander,
  parseBotCommanderMessage,
  validateCommanderNumbersInput,
  type BotCommandLogEntry,
  type BotCommanderNumber,
  type WhatsAppBotModeConfig,
  type WhatsAppBotModeUpdateInput,
} from '../shared/whatsappBotMode.js';
import {
  buildNewTenantNotification,
  markNotificationsRead,
  type AgentCreatorProvisionMeta,
  type SuperAdminTenantNotification,
} from '../shared/adminNotifications.js';
import { synthesizeAgentFromCreator } from '../shared/agentCreator.js';

export interface AppStore {
  leads: Lead[];
  invoices: Invoice[];
  sessions: WhatsAppSession[];
  settings: BotSettings;
  tenants: TenantRecord[];
  activeTenantId: string;
  telemetryEvents: TelemetryEvent[];
  billingTransactions: BillingTransactionRecord[];
  partners: PartnerAffiliateRecord[];
  commissions: CommissionRecord[];
  gatewayConfigs: Record<ExternalGatewayId, GatewayConfigPublic>;
  superAdminAi: SuperAdminAiConfig;
  superAdminNotifications: SuperAdminTenantNotification[];
  intentAudiences: IntentAudienceRecord[];
  superCrmAdCampaigns: SuperCrmAdCampaignRecord[];
  uiDisplayConfig: UiDisplayConfig;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const TENANTS_STATE_FILE = path.join(DATA_DIR, 'tenants-state.json');

interface PersistedTenantsState {
  tenants: TenantRecord[];
  activeTenantId: string;
  telemetryEvents: TelemetryEvent[];
  billingTransactions?: BillingTransactionRecord[];
  partners?: PartnerAffiliateRecord[];
  commissions?: CommissionRecord[];
  gatewayConfigs?: Record<ExternalGatewayId, GatewayConfigPublic>;
  superAdminAi?: SuperAdminAiConfig;
  superAdminNotifications?: SuperAdminTenantNotification[];
  workspaceLeads?: Record<string, Lead[]>;
  intentAudiences?: IntentAudienceRecord[];
  superCrmAdCampaigns?: SuperCrmAdCampaignRecord[];
  uiDisplayConfig?: UiDisplayConfig;
}

type ChangeListener = () => void;
const listeners = new Set<ChangeListener>();

export function subscribeStoreChanges(listener: ChangeListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyStoreChanged(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // ignore closed stream listeners
    }
  }
}

export function getTimeStampShort(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function cloneLeads(leads: Lead[]): Lead[] {
  return leads.map((l) => ({
    ...l,
    messages: l.messages.map((m) => ({ ...m })),
  }));
}

function cloneInvoices(invoices: Invoice[]): Invoice[] {
  return invoices.map((inv) => ({ ...inv }));
}

function createSeedTenants(): { tenants: TenantRecord[]; events: TelemetryEvent[] } {
  const now = new Date();
  const isoPlusDays = (days: number) => new Date(now.getTime() + days * 24 * 3600 * 1000).toISOString();
  const isoMinusHours = (hours: number) => new Date(now.getTime() - hours * 3600 * 1000).toISOString();
  const isoMinusMinutes = (mins: number) => new Date(now.getTime() - mins * 60 * 1000).toISOString();

  const tenants: TenantRecord[] = [
    {
      id: 'tenant-loja-viva',
      slug: 'loja-viva-digital',
      companyName: 'Loja Viva Digital',
      ownerName: 'Eduardo Nogueira',
      ownerEmail: 'eduardo@lojaviva.com.br',
      ownerPhone: '+55 11 98410-9901',
      partnerCode: 'AGENCIA20',
      billingGateway: 'stripe',
      nicheId: 'ecommerce',
      planId: 'pro',
      licenseKey: process.env.LICENSE_KEY || generateLicenseKey('loja-viva-digital'),
      licenseStatus: 'ativa',
      graceHours: Number(process.env.LICENSE_GRACE_HOURS || 72),
      createdAt: isoPlusDays(-42),
      expiresAt: isoPlusDays(26),
      telemetry: {
        messagesText: 4820,
        audiosProcessed: 615,
        imagesProcessed: 240,
        leadsTotal: 164,
        activeSessions: 2,
        aiRepliesCount: 3490,
        avgLatencyMs: 580,
        uptimePercent: 99.9,
        lastHeartbeatAt: isoMinusMinutes(2),
        agentVersion: '2.5.0',
      },
    },
    {
      id: 'tenant-odonto-prime',
      slug: 'odontoprime-clinicas',
      companyName: 'OdontoPrime Clínicas',
      ownerName: 'Dra. Camila Duarte',
      ownerEmail: 'camila@odontoprime.med.br',
      ownerPhone: '+55 11 97320-4411',
      partnerCode: 'CONSULTOR15',
      billingGateway: 'mercadopago',
      nicheId: 'clinica',
      planId: 'pro',
      licenseKey: generateLicenseKey('odontoprime-clinicas'),
      licenseStatus: 'ativa',
      graceHours: 72,
      createdAt: isoPlusDays(-31),
      expiresAt: isoPlusDays(19),
      telemetry: {
        messagesText: 6140,
        audiosProcessed: 980,
        imagesProcessed: 195,
        leadsTotal: 218,
        activeSessions: 3,
        aiRepliesCount: 4510,
        avgLatencyMs: 510,
        uptimePercent: 99.8,
        lastHeartbeatAt: isoMinusMinutes(4),
        agentVersion: '2.5.0',
      },
    },
    {
      id: 'tenant-horizonte-imoveis',
      slug: 'horizonte-imoveis-sp',
      companyName: 'Horizonte Imóveis SP',
      ownerName: 'Rodrigo Alencar',
      ownerEmail: 'rodrigo@horizonteimoveis.com.br',
      ownerPhone: '+55 11 99100-7780',
      partnerCode: 'AGENCIA20',
      billingGateway: 'stripe',
      nicheId: 'imobiliaria',
      planId: 'enterprise',
      licenseKey: generateLicenseKey('horizonte-imoveis-sp'),
      licenseStatus: 'ativa',
      graceHours: 120,
      createdAt: isoPlusDays(-85),
      expiresAt: isoPlusDays(52),
      telemetry: {
        messagesText: 18420,
        audiosProcessed: 2310,
        imagesProcessed: 1120,
        leadsTotal: 540,
        activeSessions: 7,
        aiRepliesCount: 14120,
        avgLatencyMs: 495,
        uptimePercent: 99.95,
        lastHeartbeatAt: isoMinusMinutes(1),
        agentVersion: '2.5.0',
      },
    },
    {
      id: 'tenant-solar-sul',
      slug: 'solar-sul-engenharia',
      companyName: 'Solar Sul Engenharia',
      ownerName: 'Felipe Bastos',
      ownerEmail: 'felipe@solarsul.eng.br',
      ownerPhone: '+55 48 99612-3004',
      nicheId: 'energia_solar',
      planId: 'starter',
      licenseKey: generateLicenseKey('solar-sul-engenharia'),
      licenseStatus: 'ativa',
      graceHours: 72,
      createdAt: isoPlusDays(-33),
      expiresAt: isoMinusHours(18),
      telemetry: {
        messagesText: 1890,
        audiosProcessed: 275,
        imagesProcessed: 140,
        leadsTotal: 89,
        activeSessions: 1,
        aiRepliesCount: 1320,
        avgLatencyMs: 645,
        uptimePercent: 99.2,
        lastHeartbeatAt: isoMinusMinutes(14),
        agentVersion: '2.4.8',
      },
    },
    {
      id: 'tenant-autoveloce',
      slug: 'autoveloce-multimarcas',
      companyName: 'AutoVeloce Multimarcas',
      ownerName: 'Marcelo Prado',
      ownerEmail: 'marcelo@autoveloce.com.br',
      ownerPhone: '+55 19 98840-5512',
      nicheId: 'automotivo',
      planId: 'trial',
      licenseKey: generateLicenseKey('autoveloce-multimarcas'),
      licenseStatus: 'trial',
      graceHours: 48,
      createdAt: isoPlusDays(-4),
      expiresAt: isoPlusDays(10),
      telemetry: {
        messagesText: 185,
        audiosProcessed: 42,
        imagesProcessed: 19,
        leadsTotal: 27,
        activeSessions: 1,
        aiRepliesCount: 144,
        avgLatencyMs: 530,
        uptimePercent: 100,
        lastHeartbeatAt: isoMinusMinutes(6),
        agentVersion: '2.5.0',
      },
    },
    {
      id: 'tenant-silva-advocacia',
      slug: 'silva-rocha-advocacia',
      companyName: 'Silva & Rocha Advocacia',
      ownerName: 'Dr. Henrique Silva',
      ownerEmail: 'henrique@silvarocha.adv.br',
      ownerPhone: '+55 31 99210-1890',
      nicheId: 'advocacia',
      planId: 'starter',
      licenseKey: generateLicenseKey('silva-rocha-advocacia'),
      licenseStatus: 'suspensa',
      graceHours: 72,
      createdAt: isoPlusDays(-60),
      expiresAt: isoPlusDays(12),
      telemetry: {
        messagesText: 940,
        audiosProcessed: 190,
        imagesProcessed: 32,
        leadsTotal: 61,
        activeSessions: 0,
        aiRepliesCount: 710,
        avgLatencyMs: 690,
        uptimePercent: 97.4,
        lastHeartbeatAt: isoMinusHours(28),
        agentVersion: '2.4.5',
      },
    },
  ];

  const events: TelemetryEvent[] = [
    {
      id: 'evt-1',
      tenantId: 'tenant-horizonte-imoveis',
      companyName: 'Horizonte Imóveis SP',
      type: 'heartbeat',
      summary: 'Heartbeat recebido · 7 sessões Baileys ativas · latência média 495 ms',
      timestamp: isoMinusMinutes(1),
    },
    {
      id: 'evt-2',
      tenantId: 'tenant-loja-viva',
      companyName: 'Loja Viva Digital',
      type: 'image_card',
      summary: 'Card PNG de proposta comercial enviado para cliente qualificado via WhatsApp',
      timestamp: isoMinusMinutes(5),
    },
    {
      id: 'evt-3',
      tenantId: 'tenant-odonto-prime',
      companyName: 'OdontoPrime Clínicas',
      type: 'audio_ptt',
      summary: 'Áudio de paciente transcrito e respondido com voz PTT (Gemini TTS)',
      timestamp: isoMinusMinutes(11),
    },
    {
      id: 'evt-4',
      tenantId: 'tenant-solar-sul',
      companyName: 'Solar Sul Engenharia',
      type: 'license_updated',
      summary: 'Licença entrou em período de carência (72h) aguardando renovação mensal',
      timestamp: isoMinusHours(2),
    },
  ];

  return { tenants, events };
}

function createDefaultGatewayConfigs(): Record<ExternalGatewayId, GatewayConfigPublic> {
  const configs = {} as Record<ExternalGatewayId, GatewayConfigPublic>;
  const envWeb3Wallet = process.env.WEB3_TREASURY_ADDRESS?.trim() ?? '';

  for (const id of EXTERNAL_GATEWAY_IDS) {
    const meta = PAYMENT_GATEWAY_META[id];
    const defaultWallet = id === 'web3' && isValidWeb3Address(envWeb3Wallet) ? envWeb3Wallet : '';
    configs[id] = {
      id,
      name: meta.name,
      enabled: id === 'stripe' || id === 'mercadopago',
      mode: 'test',
      credentialsConfigured: isGatewayCredentialsConfigured(id, defaultWallet),
      webhookSecretConfigured: isGatewayWebhookSecretConfigured(id),
      webhookPath: meta.webhookPath,
      acceptPix: meta.supportsPix,
      acceptCard: meta.supportsCard,
      acceptBoleto: meta.supportsBoleto,
      acceptWallet: meta.supportsWallet,
      acceptCrypto: meta.supportsCrypto,
      ...(id === 'web3' ? { walletAddress: defaultWallet } : {}),
      ...(meta.defaultNetworks ? { supportedNetworks: [...meta.defaultNetworks] } : {}),
      ...(meta.defaultTokens ? { supportedTokens: [...meta.defaultTokens] } : {}),
      autoRenewLicenses: true,
      feePercent: meta.feePercent,
      fixedFeeBRL: meta.fixedFeeBRL,
      planPriceIds: {
        starter: '',
        pro: '',
        enterprise: '',
      },
    };
  }

  return configs;
}

function createSeedBillingData(): {
  partners: PartnerAffiliateRecord[];
  transactions: BillingTransactionRecord[];
  commissions: CommissionRecord[];
} {
  const now = new Date();
  const isoMonthsAgo = (monthsAgo: number, day: number) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, day, 14, 0, 0)).toISOString();

  const partners: PartnerAffiliateRecord[] = [
    {
      id: 'partner-agencia-escala',
      name: 'Agência Escala Digital',
      email: 'financeiro@escaladigital.com.br',
      referralCode: 'AGENCIA20',
      commissionRatePercent: 20,
      pixKey: 'financeiro@escaladigital.com.br',
      status: 'ativo',
      createdAt: isoMonthsAgo(5, 3),
    },
    {
      id: 'partner-rafael-consultoria',
      name: 'Rafael Mendes · Consultoria IA',
      email: 'rafael@mendesia.com.br',
      referralCode: 'CONSULTOR15',
      commissionRatePercent: 15,
      pixKey: '11988201144',
      status: 'ativo',
      createdAt: isoMonthsAgo(3, 10),
    },
    {
      id: 'partner-rede-franquias',
      name: 'Rede Franquias Sul',
      email: 'comercial@redefranquiassul.com.br',
      referralCode: 'FRANQUIA25',
      commissionRatePercent: 25,
      pixKey: '38.442.190/0001-55',
      status: 'pausado',
      createdAt: isoMonthsAgo(4, 18),
    },
  ];

  const seedPayments: Array<{
    id: string;
    tenantId: string;
    companyName: string;
    planId: PlanId;
    gateway: BillingGatewayId;
    gross: number;
    partnerId?: string;
    monthsAgo: number;
    day: number;
    ref: string;
    commStatus?: CommissionStatus;
  }> = [
    {
      id: 'tx-2026-07-01',
      tenantId: 'tenant-horizonte-imoveis',
      companyName: 'Horizonte Imóveis SP',
      planId: 'enterprise',
      gateway: 'stripe',
      gross: 1290,
      partnerId: 'partner-agencia-escala',
      monthsAgo: 5,
      day: 12,
      ref: 'in_stripe_0701',
      commStatus: 'paga',
    },
    {
      id: 'tx-2026-08-01',
      tenantId: 'tenant-horizonte-imoveis',
      companyName: 'Horizonte Imóveis SP',
      planId: 'enterprise',
      gateway: 'stripe',
      gross: 1290,
      partnerId: 'partner-agencia-escala',
      monthsAgo: 4,
      day: 12,
      ref: 'in_stripe_0801',
      commStatus: 'paga',
    },
    {
      id: 'tx-2026-09-01',
      tenantId: 'tenant-horizonte-imoveis',
      companyName: 'Horizonte Imóveis SP',
      planId: 'enterprise',
      gateway: 'stripe',
      gross: 1290,
      partnerId: 'partner-agencia-escala',
      monthsAgo: 3,
      day: 12,
      ref: 'in_stripe_0901',
      commStatus: 'paga',
    },
    {
      id: 'tx-2026-09-02',
      tenantId: 'tenant-silva-advocacia',
      companyName: 'Silva & Rocha Advocacia',
      planId: 'starter',
      gateway: 'mercadopago',
      gross: 197,
      monthsAgo: 3,
      day: 19,
      ref: 'mp_pay_0902',
    },
    {
      id: 'tx-2026-10-01',
      tenantId: 'tenant-horizonte-imoveis',
      companyName: 'Horizonte Imóveis SP',
      planId: 'enterprise',
      gateway: 'stripe',
      gross: 1290,
      partnerId: 'partner-agencia-escala',
      monthsAgo: 2,
      day: 12,
      ref: 'in_stripe_1001',
      commStatus: 'paga',
    },
    {
      id: 'tx-2026-10-02',
      tenantId: 'tenant-loja-viva',
      companyName: 'Loja Viva Digital',
      planId: 'pro',
      gateway: 'stripe',
      gross: 497,
      partnerId: 'partner-agencia-escala',
      monthsAgo: 2,
      day: 24,
      ref: 'in_stripe_1002',
      commStatus: 'paga',
    },
    {
      id: 'tx-2026-11-01',
      tenantId: 'tenant-horizonte-imoveis',
      companyName: 'Horizonte Imóveis SP',
      planId: 'enterprise',
      gateway: 'stripe',
      gross: 1290,
      partnerId: 'partner-agencia-escala',
      monthsAgo: 1,
      day: 12,
      ref: 'in_stripe_1101',
      commStatus: 'aprovada',
    },
    {
      id: 'tx-2026-11-02',
      tenantId: 'tenant-loja-viva',
      companyName: 'Loja Viva Digital',
      planId: 'pro',
      gateway: 'stripe',
      gross: 497,
      partnerId: 'partner-agencia-escala',
      monthsAgo: 1,
      day: 24,
      ref: 'in_stripe_1102',
      commStatus: 'aprovada',
    },
    {
      id: 'tx-2026-11-03',
      tenantId: 'tenant-odonto-prime',
      companyName: 'OdontoPrime Clínicas',
      planId: 'pro',
      gateway: 'mercadopago',
      gross: 497,
      partnerId: 'partner-rafael-consultoria',
      monthsAgo: 1,
      day: 26,
      ref: 'mp_pay_1103',
      commStatus: 'paga',
    },
    {
      id: 'tx-2026-11-04',
      tenantId: 'tenant-solar-sul',
      companyName: 'Solar Sul Engenharia',
      planId: 'starter',
      gateway: 'mercadopago',
      gross: 197,
      monthsAgo: 1,
      day: 8,
      ref: 'mp_pay_1104',
    },
    {
      id: 'tx-2026-12-01',
      tenantId: 'tenant-horizonte-imoveis',
      companyName: 'Horizonte Imóveis SP',
      planId: 'enterprise',
      gateway: 'stripe',
      gross: 1290,
      partnerId: 'partner-agencia-escala',
      monthsAgo: 0,
      day: 3,
      ref: 'in_stripe_1201',
      commStatus: 'pendente',
    },
    {
      id: 'tx-2026-12-02',
      tenantId: 'tenant-loja-viva',
      companyName: 'Loja Viva Digital',
      planId: 'pro',
      gateway: 'stripe',
      gross: 497,
      partnerId: 'partner-agencia-escala',
      monthsAgo: 0,
      day: 5,
      ref: 'in_stripe_1202',
      commStatus: 'pendente',
    },
    {
      id: 'tx-2026-12-03',
      tenantId: 'tenant-odonto-prime',
      companyName: 'OdontoPrime Clínicas',
      planId: 'pro',
      gateway: 'mercadopago',
      gross: 497,
      partnerId: 'partner-rafael-consultoria',
      monthsAgo: 0,
      day: 7,
      ref: 'mp_pay_1203',
      commStatus: 'pendente',
    },
  ];

  const transactions: BillingTransactionRecord[] = [];
  const commissions: CommissionRecord[] = [];

  for (const item of seedPayments) {
    const partner = item.partnerId ? partners.find((p) => p.id === item.partnerId) : undefined;
    const calc = calculateCommissionForPayment({
      grossAmountBRL: item.gross,
      gateway: item.gateway,
      partner,
    });
    const occurredAt = isoMonthsAgo(item.monthsAgo, item.day);

    transactions.unshift({
      id: item.id,
      tenantId: item.tenantId,
      companyName: item.companyName,
      planId: item.planId,
      gateway: item.gateway,
      status: 'pago',
      grossAmountBRL: item.gross,
      gatewayFeeBRL: calc.gatewayFeeBRL,
      commissionAmountBRL: calc.commissionAmountBRL,
      netAmountBRL: calc.netAmountBRL,
      partnerId: partner?.id,
      partnerName: partner?.name,
      externalRef: item.ref,
      billingCycleDays: 30,
      occurredAt,
    });

    if (partner && calc.commissionAmountBRL > 0) {
      commissions.unshift({
        id: `comm-${item.id}`,
        partnerId: partner.id,
        partnerName: partner.name,
        referralCode: partner.referralCode,
        transactionId: item.id,
        tenantId: item.tenantId,
        companyName: item.companyName,
        baseAmountBRL: item.gross,
        ratePercent: partner.commissionRatePercent,
        commissionAmountBRL: calc.commissionAmountBRL,
        status: item.commStatus ?? 'pendente',
        createdAt: occurredAt,
        ...(item.commStatus === 'paga' ? { paidAt: occurredAt } : {}),
      });
    }
  }

  return { partners, transactions, commissions };
}

function loadPersistedTenants(): PersistedTenantsState | null {
  try {
    if (!fs.existsSync(TENANTS_STATE_FILE)) return null;
    const raw = fs.readFileSync(TENANTS_STATE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as PersistedTenantsState;
    if (!Array.isArray(parsed.tenants) || parsed.tenants.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface StorePersistenceMetrics {
  writesTotal: number;
  writesCoalesced: number;
  lastFlushMs: number;
  lastFlushAt: string | null;
  lastFileBytes: number;
  pendingWrite: boolean;
}

const persistenceMetrics: StorePersistenceMetrics = {
  writesTotal: 0,
  writesCoalesced: 0,
  lastFlushMs: 0,
  lastFlushAt: null,
  lastFileBytes: 0,
  pendingWrite: false,
};

let persistTimer: ReturnType<typeof setTimeout> | null = null;
let flushInFlight = false;
let flushQueuedWhileRunning = false;

function buildPersistedSnapshotPayload(): string {
  const workspaceLeads: Record<string, Lead[]> = {};
  for (const [tenantId, ws] of tenantWorkspaces.entries()) {
    if (store.tenants.some((t) => t.id === tenantId)) {
      workspaceLeads[tenantId] = ws.leads;
    }
  }
  if (store.activeTenantId) {
    workspaceLeads[store.activeTenantId] = store.leads;
  }
  const snapshot: PersistedTenantsState = {
    tenants: store.tenants,
    activeTenantId: store.activeTenantId,
    telemetryEvents: store.telemetryEvents.slice(0, 60),
    billingTransactions: store.billingTransactions.slice(0, 200),
    partners: store.partners,
    commissions: store.commissions.slice(0, 200),
    gatewayConfigs: store.gatewayConfigs,
    superAdminAi: store.superAdminAi,
    superAdminNotifications: store.superAdminNotifications.slice(0, 100),
    workspaceLeads,
    intentAudiences: store.intentAudiences.slice(0, 100),
    superCrmAdCampaigns: store.superCrmAdCampaigns.slice(0, 150),
    uiDisplayConfig: store.uiDisplayConfig,
  };
  const compact = process.env.SCALE_COMPACT_PERSIST !== 'false';
  return compact ? JSON.stringify(snapshot) : JSON.stringify(snapshot, null, 2);
}

function getPersistDebounceMs(): number {
  const raw = Number(process.env.SCALE_PERSIST_DEBOUNCE_MS);
  if (Number.isFinite(raw) && raw >= 25 && raw <= 5000) return Math.round(raw);
  return 150;
}

async function flushTenantsStateAsync(): Promise<void> {
  if (flushInFlight) {
    flushQueuedWhileRunning = true;
    return;
  }
  flushInFlight = true;
  persistenceMetrics.pendingWrite = false;
  const started = Date.now();
  const tmpFile = `${TENANTS_STATE_FILE}.tmp-${process.pid}-${started}`;
  try {
    await fs.promises.mkdir(DATA_DIR, { recursive: true });
    const serialized = buildPersistedSnapshotPayload();
    await fs.promises.writeFile(tmpFile, serialized, 'utf-8');
    await fs.promises.rename(tmpFile, TENANTS_STATE_FILE);
    persistenceMetrics.writesTotal += 1;
    persistenceMetrics.lastFlushMs = Date.now() - started;
    persistenceMetrics.lastFlushAt = new Date().toISOString();
    persistenceMetrics.lastFileBytes = Buffer.byteLength(serialized, 'utf-8');
  } catch {
    try {
      if (fs.existsSync(tmpFile)) await fs.promises.unlink(tmpFile);
    } catch {
      // ignore cleanup failures
    }
  } finally {
    flushInFlight = false;
    if (flushQueuedWhileRunning) {
      flushQueuedWhileRunning = false;
      persistenceMetrics.pendingWrite = true;
      void flushTenantsStateAsync();
    }
  }
}

export function flushTenantsStateSync(): void {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  if (!persistenceMetrics.pendingWrite && persistenceMetrics.writesTotal > 0) {
    return;
  }
  const started = Date.now();
  const tmpFile = `${TENANTS_STATE_FILE}.sync-${process.pid}-${started}`;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const serialized = buildPersistedSnapshotPayload();
    fs.writeFileSync(tmpFile, serialized, 'utf-8');
    fs.renameSync(tmpFile, TENANTS_STATE_FILE);
    persistenceMetrics.writesTotal += 1;
    persistenceMetrics.lastFlushMs = Date.now() - started;
    persistenceMetrics.lastFlushAt = new Date().toISOString();
    persistenceMetrics.lastFileBytes = Buffer.byteLength(serialized, 'utf-8');
    persistenceMetrics.pendingWrite = false;
  } catch {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // ignore disk persistence failures in read-only environments
    }
  }
}

export function getStorePersistenceMetrics(): StorePersistenceMetrics {
  return { ...persistenceMetrics };
}

export function persistTenantsState(): void {
  if (persistTimer) {
    persistenceMetrics.writesCoalesced += 1;
    persistenceMetrics.pendingWrite = true;
    return;
  }
  persistenceMetrics.pendingWrite = true;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void flushTenantsStateAsync();
  }, getPersistDebounceMs());
  if (typeof persistTimer.unref === 'function') {
    persistTimer.unref();
  }
}

export function createInitialStore(): AppStore {
  const persisted = loadPersistedTenants();
  const seeded = createSeedTenants();
  const seedBilling = createSeedBillingData();
  const defaultGateways = createDefaultGatewayConfigs();

  const rawTenants = persisted?.tenants ?? seeded.tenants;
  const tenants = rawTenants.map((t) => ({
    ...t,
    installSerial: resolveTenantInstallSerial(t),
  }));
  const activeTenantId =
    persisted?.activeTenantId && tenants.some((t) => t.id === persisted.activeTenantId)
      ? persisted.activeTenantId
      : tenants[0].id;
  const telemetryEvents = persisted?.telemetryEvents ?? seeded.events;
  const billingTransactions = persisted?.billingTransactions ?? seedBilling.transactions;
  const partners = persisted?.partners ?? seedBilling.partners;
  const commissions = persisted?.commissions ?? seedBilling.commissions;
  const gatewayConfigs = {} as Record<ExternalGatewayId, GatewayConfigPublic>;
  for (const id of EXTERNAL_GATEWAY_IDS) {
    const base = defaultGateways[id];
    const saved = persisted?.gatewayConfigs?.[id];
    const walletAddress =
      id === 'web3'
        ? typeof saved?.walletAddress === 'string' && isValidWeb3Address(saved.walletAddress)
          ? saved.walletAddress.trim()
          : base.walletAddress ?? ''
        : undefined;
    gatewayConfigs[id] = {
      ...base,
      ...(saved ?? {}),
      planPriceIds: {
        ...base.planPriceIds,
        ...(saved?.planPriceIds ?? {}),
      },
      ...(id === 'web3' ? { walletAddress } : {}),
      credentialsConfigured: isGatewayCredentialsConfigured(id, walletAddress),
      webhookSecretConfigured: isGatewayWebhookSecretConfigured(id),
    };
  }

  const activeTenant = tenants.find((t) => t.id === activeTenantId) ?? tenants[0];
  const initialNiche = getNichePreset(activeTenant?.nicheId || process.env.BOT_NICHE || 'ecommerce');

  const sessions: WhatsAppSession[] = [
    {
      id: 'sess-principal',
      name: 'Atendimento Principal',
      phone: '',
      status: 'desconectado',
      accountType: 'business',
      businessProfile: {
        businessName: activeTenant?.companyName || initialNiche.name,
        category: initialNiche.sector,
      },
      lastSync: 'Clique em Conectar para gerar QR Code real (Baileys)',
      qrPayload: '',
      messagesToday: 0,
      engine: 'baileys',
    },
  ];

  const settings: BotSettings = {
    activeNicheId: initialNiche.id,
    companyName: activeTenant?.companyName || initialNiche.name,
    botNiche: initialNiche.name,
    aiProvider: process.env.AI_SELECTED === 'OPENAI' ? 'OPENAI' : 'GEMINI',
    geminiModel: process.env.GEMINI_MODEL || 'gemini-4-hydrogen',
    systemPrompt: process.env.GEMINI_PROMPT || initialNiche.systemPrompt,
    simulateTyping: true,
    replyAudioWithAudio: true,
    ignoreGroups: true,
    ttsVoice: 'Kore',
    ttsTone: 'consultivo',
    ttsSpeed: 1.0,
    autoFollowUpHours: 24,
    publicBaseUrl: process.env.SUPER_ADMIN_URL || 'http://localhost:3000',
  };

  const defaultSuperAdminAi = createDefaultSuperAdminAiConfig();
  const superAdminAi: SuperAdminAiConfig = persisted?.superAdminAi
    ? {
        ...defaultSuperAdminAi,
        ...persisted.superAdminAi,
        mandates:
          Array.isArray(persisted.superAdminAi.mandates) && persisted.superAdminAi.mandates.length > 0
            ? persisted.superAdminAi.mandates
            : defaultSuperAdminAi.mandates,
        actions: Array.isArray(persisted.superAdminAi.actions) ? persisted.superAdminAi.actions : [],
        auditLog: Array.isArray(persisted.superAdminAi.auditLog)
          ? persisted.superAdminAi.auditLog
          : [],
      }
    : defaultSuperAdminAi;

  const initialMrr = computeMrrAnalytics(tenants, billingTransactions, commissions);
  const initialDiag = computeFleetDiagnostics({
    tenants,
    mrrAnalytics: initialMrr,
    billingTransactions,
    commissions,
    partners,
    gateways: [gatewayConfigs.stripe, gatewayConfigs.mercadopago],
    telemetryEvents,
    config: superAdminAi,
  });
  superAdminAi.actions = mergeProposedActionsWithExisting(
    superAdminAi.actions,
    initialDiag.proposedActions,
  );
  if (!superAdminAi.latestBriefing) {
    superAdminAi.latestBriefing = buildDeterministicExecutiveBriefing(
      initialDiag,
      initialMrr,
      superAdminAi,
    );
    superAdminAi.lastAuditAt = superAdminAi.latestBriefing.generatedAt;
  }

  return {
    leads: cloneLeads(initialNiche.seedLeads),
    invoices: cloneInvoices(initialNiche.seedInvoices),
    sessions,
    settings,
    tenants,
    activeTenantId,
    telemetryEvents,
    billingTransactions,
    partners,
    commissions,
    gatewayConfigs,
    superAdminAi,
    superAdminNotifications: Array.isArray(persisted?.superAdminNotifications)
      ? persisted.superAdminNotifications.slice(0, 100)
      : [],
    intentAudiences: Array.isArray(persisted?.intentAudiences)
      ? persisted.intentAudiences.slice(0, 100)
      : [],
    superCrmAdCampaigns: Array.isArray(persisted?.superCrmAdCampaigns)
      ? persisted.superCrmAdCampaigns.slice(0, 150)
      : [],
    uiDisplayConfig: persisted?.uiDisplayConfig
      ? sanitizeUiDisplayConfig(persisted.uiDisplayConfig, 'system')
      : { ...DEFAULT_UI_DISPLAY_CONFIG, navGroupOrder: [...DEFAULT_UI_DISPLAY_CONFIG.navGroupOrder] },
  };
}

export const store = createInitialStore();

interface TenantWorkspaceSnapshot {
  leads: Lead[];
  invoices: Invoice[];
  settings: BotSettings;
}

const tenantWorkspaces = new Map<string, TenantWorkspaceSnapshot>();

// Hydrate any persisted per-tenant leads so Super CRM edits survive restarts
(() => {
  const persisted = loadPersistedTenants();
  const persistedWorkspaceLeads = persisted?.workspaceLeads;
  if (!persistedWorkspaceLeads || typeof persistedWorkspaceLeads !== 'object') return;
  for (const tenant of store.tenants) {
    const savedLeads = persistedWorkspaceLeads[tenant.id];
    if (!Array.isArray(savedLeads)) continue;
    if (tenant.id === store.activeTenantId) {
      store.leads = cloneLeads(savedLeads);
      continue;
    }
    const preset = getNichePreset(tenant.nicheId);
    tenantWorkspaces.set(tenant.id, {
      leads: cloneLeads(savedLeads),
      invoices: cloneInvoices(preset.seedInvoices),
      settings: {
        ...store.settings,
        activeNicheId: preset.id,
        botNiche: preset.name,
        companyName: tenant.companyName,
        systemPrompt: preset.systemPrompt,
      },
    });
  }
})();

function saveCurrentTenantWorkspace(): void {
  if (!store.activeTenantId) return;
  tenantWorkspaces.set(store.activeTenantId, {
    leads: store.leads,
    invoices: store.invoices,
    settings: { ...store.settings },
  });
}

function buildFreshWorkspaceForTenant(
  tenant: TenantRecord,
  options?: { emptyData?: boolean },
): TenantWorkspaceSnapshot {
  const preset = getNichePreset(tenant.nicheId);
  const emptyData = options?.emptyData ?? true;
  return {
    leads: emptyData ? [] : cloneLeads(preset.seedLeads),
    invoices: emptyData ? [] : cloneInvoices(preset.seedInvoices),
    settings: {
      ...store.settings,
      activeNicheId: preset.id,
      botNiche: preset.name,
      companyName: tenant.companyName,
      systemPrompt: preset.systemPrompt,
    },
  };
}

export function getTenantWorkspaceData(tenantId: string): TenantWorkspaceSnapshot | null {
  if (tenantId === store.activeTenantId) {
    return {
      leads: store.leads,
      invoices: store.invoices,
      settings: store.settings,
    };
  }
  const existing = tenantWorkspaces.get(tenantId);
  if (existing) return existing;
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant) return null;
  const fresh = buildFreshWorkspaceForTenant(tenant);
  tenantWorkspaces.set(tenantId, fresh);
  return fresh;
}

export function deleteTenantWorkspaceData(tenantId: string): void {
  tenantWorkspaces.delete(tenantId);
}

export function getActiveNiche(): NichePreset {
  return getNichePreset(store.settings.activeNicheId);
}

export function getActiveTenant(): TenantRecord {
  return (
    store.tenants.find((t) => t.id === store.activeTenantId) ??
    store.tenants[0]
  );
}

export function recordTenantTelemetry(
  tenantId: string,
  type: TelemetryEventType,
  summary: string,
  deltas?: Partial<{
    messagesText: number;
    audiosProcessed: number;
    imagesProcessed: number;
    leadsTotal: number;
    aiRepliesCount: number;
    activeSessions: number;
    avgLatencyMs: number;
    uptimePercent: number;
    agentVersion: string;
  }>,
): TenantRecord | null {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant) return null;

  if (deltas) {
    if (deltas.messagesText) tenant.telemetry.messagesText += deltas.messagesText;
    if (deltas.audiosProcessed) tenant.telemetry.audiosProcessed += deltas.audiosProcessed;
    if (deltas.imagesProcessed) tenant.telemetry.imagesProcessed += deltas.imagesProcessed;
    if (deltas.leadsTotal) tenant.telemetry.leadsTotal += deltas.leadsTotal;
    if (deltas.aiRepliesCount) tenant.telemetry.aiRepliesCount += deltas.aiRepliesCount;
    if (typeof deltas.activeSessions === 'number') {
      tenant.telemetry.activeSessions = Math.max(0, deltas.activeSessions);
    }
    if (typeof deltas.avgLatencyMs === 'number' && deltas.avgLatencyMs > 0) {
      tenant.telemetry.avgLatencyMs = Math.round(deltas.avgLatencyMs);
    }
    if (typeof deltas.uptimePercent === 'number' && deltas.uptimePercent > 0) {
      tenant.telemetry.uptimePercent = Math.min(100, Number(deltas.uptimePercent.toFixed(2)));
    }
    if (deltas.agentVersion) {
      tenant.telemetry.agentVersion = deltas.agentVersion;
    }
  }

  tenant.telemetry.lastHeartbeatAt = new Date().toISOString();

  store.telemetryEvents.unshift({
    id: `evt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    tenantId: tenant.id,
    companyName: tenant.companyName,
    type,
    summary,
    timestamp: new Date().toISOString(),
  });
  if (store.telemetryEvents.length > 60) {
    store.telemetryEvents.length = 60;
  }

  persistTenantsState();
  return tenant;
}

export function applyNicheEnvironment(
  nicheId: NicheId | string,
  options?: { loadDemoData?: boolean; companyName?: string },
): NichePreset {
  const preset = getNichePreset(nicheId);
  store.settings.activeNicheId = preset.id;
  store.settings.botNiche = preset.name;
  store.settings.companyName = options?.companyName?.trim() || preset.name;
  store.settings.systemPrompt = preset.systemPrompt;

  const activeTenant = getActiveTenant();
  if (activeTenant) {
    activeTenant.nicheId = preset.id;
    if (options?.companyName?.trim()) {
      activeTenant.companyName = options.companyName.trim();
    }
    persistTenantsState();
  }

  if (options?.loadDemoData !== false) {
    store.leads = cloneLeads(preset.seedLeads);
    store.invoices = cloneInvoices(preset.seedInvoices);
    if (activeTenant) {
      activeTenant.catalogItems = createSeedCatalogForNiche(preset.id);
      activeTenant.platformConfig = createDefaultPlatformConfig(preset, activeTenant.companyName);
      persistTenantsState();
    }
  }

  notifyStoreChanged();
  return preset;
}

export function provisionTenant(input: {
  companyName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  nicheId: NicheId;
  planId: PlanId;
  partnerCode?: string;
  ownerUid?: string;
  activateImmediately?: boolean;
  companyProfile?: TenantCompanyProfile;
  whatsappBotMode?: WhatsAppBotModeUpdateInput;
  agentCreator?: AgentCreatorProvisionMeta;
}): TenantRecord {
  const now = new Date();
  const preset = getNichePreset(input.nicheId);
  const slugBase = slugifyCompanyName(input.companyName);
  const uniqueSuffix = String(Date.now()).slice(-4);
  const id = `tenant-${slugBase}-${uniqueSuffix}`;
  const days = input.planId === 'trial' ? 14 : 30;
  const expiresAt = addDaysToIso(now.toISOString(), days, now);
  const licenseStatus: LicenseStatus = input.planId === 'trial' ? 'trial' : 'ativa';

  const resolvedBotMode: WhatsAppBotModeConfig = (() => {
    const mode = isValidWhatsAppConnectionMode(input.whatsappBotMode?.mode)
      ? input.whatsappBotMode.mode
      : 'own_number';
    const base = createDefaultWhatsAppBotModeConfig(mode);
    if (mode === 'dedicated_bot' && input.whatsappBotMode?.commanderNumbers) {
      const checked = validateCommanderNumbersInput(
        input.whatsappBotMode.commanderNumbers,
        now.toISOString(),
      );
      if (checked.valid && checked.commanders) {
        base.commanderNumbers = checked.commanders;
      }
    }
    return base;
  })();

  const initialKnowledge: TenantKnowledgeBase = (() => {
    const base = createEmptyKnowledgeBase(input.companyProfile);
    if (input.companyProfile) {
      const dossier = synthesizeTenantOperationalDossier({
        companyName: input.companyName,
        nicheName: preset.name,
        profile: base.profile,
        sources: [],
      });
      return {
        ...base,
        operationalBriefing: dossier.operationalBriefing,
        leadHandlingGuidelines: dossier.leadHandlingGuidelines,
        extractedKeywords: dossier.extractedKeywords,
      };
    }
    return base;
  })();

  // Always initialize new tenants cleanly with ZERO fictional data
  let customPlatformConfig: TenantPlatformConfig = createDefaultPlatformConfig(
    preset,
    input.companyName,
    { emptyData: true },
  );
  let resolvedSystemPrompt = preset.systemPrompt;
  if (input.agentCreator && (input.agentCreator.promptText.trim() || input.agentCreator.agentName.trim())) {
    const synthesized = synthesizeAgentFromCreator({
      companyName: input.companyName,
      agentName: input.agentCreator.agentName,
      role: input.agentCreator.agentRole,
      promptText: input.agentCreator.promptText,
      websiteUrl: input.agentCreator.websiteUrl,
      instagramHandle: input.agentCreator.instagramHandle,
      mascotId: input.agentCreator.mascotId,
      connectMercadoPago: false,
      connectGoogleCalendar: false,
      connectCompanySources: Boolean(input.agentCreator.websiteUrl || input.agentCreator.instagramHandle),
      existingConfig: customPlatformConfig,
    });
    customPlatformConfig = {
      ...customPlatformConfig,
      agentTeam: [synthesized.newAgentMember],
      ...(synthesized.platformConfigPatch.aiRuntime
        ? { aiRuntime: synthesized.platformConfigPatch.aiRuntime }
        : {}),
      ...(synthesized.platformConfigPatch.calendar
        ? { calendar: { ...customPlatformConfig.calendar, connected: false, events: [] } }
        : {}),
    };
    resolvedSystemPrompt = synthesized.systemPrompt;
  }

  const tenant: TenantRecord = {
    id,
    slug: `${slugBase}-${uniqueSuffix}`,
    companyName: input.companyName,
    ownerName: input.ownerName,
    ownerEmail: input.ownerEmail,
    ownerPhone: input.ownerPhone,
    ...(input.ownerUid ? { ownerUid: input.ownerUid } : {}),
    ...(input.partnerCode?.trim() ? { partnerCode: input.partnerCode.trim().toUpperCase() } : {}),
    nicheId: preset.id,
    planId: input.planId,
    licenseKey: generateLicenseKey(),
    installSerial: generateInstallSerial(),
    licenseStatus,
    graceHours: Number(process.env.LICENSE_GRACE_HOURS || 72),
    createdAt: now.toISOString(),
    expiresAt,
    knowledgeBase: initialKnowledge,
    whatsappBotMode: resolvedBotMode,
    catalogItems: [],
    platformConfig: customPlatformConfig,
    telemetry: {
      messagesText: 0,
      audiosProcessed: 0,
      imagesProcessed: 0,
      leadsTotal: 0,
      activeSessions: 0,
      aiRepliesCount: 0,
      avgLatencyMs: 0,
      uptimePercent: 100,
      lastHeartbeatAt: now.toISOString(),
      agentVersion: '2.5.0',
    },
  };

  store.tenants.unshift(tenant);

  if (input.activateImmediately !== false) {
    saveCurrentTenantWorkspace();
    store.activeTenantId = tenant.id;
    store.settings.activeNicheId = preset.id;
    store.settings.botNiche = preset.name;
    store.settings.companyName = tenant.companyName;
    store.settings.systemPrompt = resolvedSystemPrompt;
    store.leads = [];
    store.invoices = [];
    if (store.sessions[0]) {
      store.sessions[0].name =
        resolvedBotMode.mode === 'dedicated_bot'
          ? 'Conta Principal do Bot (Exclusivo)'
          : 'WhatsApp Comercial Principal';
    }
    saveCurrentTenantWorkspace();
  } else {
    const freshWs = buildFreshWorkspaceForTenant(tenant, { emptyData: true });
    freshWs.settings.systemPrompt = resolvedSystemPrompt;
    tenantWorkspaces.set(tenant.id, freshWs);
  }

  const adminNotification = buildNewTenantNotification({
    tenantId: tenant.id,
    companyName: tenant.companyName,
    ownerName: tenant.ownerName,
    ownerEmail: tenant.ownerEmail,
    ownerPhone: tenant.ownerPhone,
    nicheId: preset.id,
    nicheName: preset.name,
    planId: tenant.planId,
    licenseKey: tenant.licenseKey,
    installSerial: tenant.installSerial,
    createdAt: tenant.createdAt,
    agentCreator: input.agentCreator ?? {
      agentName: '',
      agentRole: '',
      promptText: '',
      sourceChannel: input.activateImmediately === false ? 'admin_panel' : 'signup_page',
      authMethod: input.ownerUid ? 'google' : 'email',
    },
  });
  store.superAdminNotifications.unshift(adminNotification);
  if (store.superAdminNotifications.length > 100) {
    store.superAdminNotifications = store.superAdminNotifications.slice(0, 100);
  }

  recordTenantTelemetry(
    tenant.id,
    'tenant_created',
    `Novo tenant provisionado no nicho ${preset.name} (${input.planId.toUpperCase()}) · Modo ${resolvedBotMode.mode === 'dedicated_bot' ? `Bot Exclusivo (${resolvedBotMode.commanderNumbers.length} comandantes)` : 'Próprio Número'} · Licença ${tenant.licenseKey}`,
  );
  notifyStoreChanged();
  return tenant;
}

export function getSuperAdminNotifications(): SuperAdminTenantNotification[] {
  return store.superAdminNotifications;
}

export function markSuperAdminNotificationsRead(
  notificationId?: string,
): SuperAdminTenantNotification[] {
  store.superAdminNotifications = markNotificationsRead(
    store.superAdminNotifications,
    notificationId,
  );
  persistTenantsState();
  notifyStoreChanged();
  return store.superAdminNotifications;
}

export function dismissSuperAdminNotification(
  notificationId: string,
): SuperAdminTenantNotification[] {
  store.superAdminNotifications = store.superAdminNotifications.filter(
    (item) => item.id !== notificationId,
  );
  persistTenantsState();
  notifyStoreChanged();
  return store.superAdminNotifications;
}

export function getTenantWhatsAppBotMode(tenantId: string): WhatsAppBotModeConfig {
  const tenant = store.tenants.find((t) => t.id === tenantId) ?? getActiveTenant();
  if (!tenant.whatsappBotMode) {
    tenant.whatsappBotMode = createDefaultWhatsAppBotModeConfig('own_number');
  }
  return tenant.whatsappBotMode;
}

export function updateTenantWhatsAppBotMode(
  tenantId: string,
  input: WhatsAppBotModeUpdateInput,
): { ok: true; config: WhatsAppBotModeConfig } | { ok: false; error: string } {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant) {
    return { ok: false, error: 'Tenant não encontrado.' };
  }
  if (!isValidWhatsAppConnectionMode(input.mode)) {
    return { ok: false, error: 'Modo de conexão WhatsApp inválido.' };
  }

  const current = getTenantWhatsAppBotMode(tenant.id);
  let commanders = current.commanderNumbers;
  if (input.commanderNumbers !== undefined) {
    const validation = validateCommanderNumbersInput(input.commanderNumbers);
    if (!validation.valid) {
      return { ok: false, error: validation.error || 'Lista de números comandantes inválida.' };
    }
    commanders = validation.commanders ?? [];
  }

  const updated: WhatsAppBotModeConfig = {
    mode: input.mode,
    isPrimaryAccount: input.mode === 'dedicated_bot',
    commanderNumbers: commanders,
    commanderInstructions: current.commanderInstructions,
    commandHistory: current.commandHistory,
  };

  tenant.whatsappBotMode = updated;

  if (store.activeTenantId === tenant.id && store.sessions[0]) {
    store.sessions[0].name =
      updated.mode === 'dedicated_bot'
        ? 'Conta Principal do Bot (Exclusivo)'
        : 'WhatsApp Comercial Principal';
  }

  persistTenantsState();
  notifyStoreChanged();
  return { ok: true, config: updated };
}

export function removeCommanderInstruction(
  tenantId: string,
  index: number,
): WhatsAppBotModeConfig | null {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant) return null;
  const config = getTenantWhatsAppBotMode(tenant.id);
  if (index < 0 || index >= config.commanderInstructions.length) {
    return config;
  }
  config.commanderInstructions = config.commanderInstructions.filter((_, idx) => idx !== index);
  persistTenantsState();
  notifyStoreChanged();
  return config;
}

export function applyBotCommanderMessage(
  tenantId: string,
  senderPhoneOrJid: string,
  rawText: string,
): {
  handled: boolean;
  error?: string;
  replyText?: string;
  commander?: BotCommanderNumber;
  logEntry?: BotCommandLogEntry;
  config?: WhatsAppBotModeConfig;
} {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant) {
    return { handled: false, error: 'Tenant não encontrado.' };
  }

  const config = getTenantWhatsAppBotMode(tenant.id);
  if (config.mode !== 'dedicated_bot') {
    return {
      handled: false,
      error: 'O workspace está no modo "Próprio Número". Ative "Número Exclusivo do Bot" para receber comandos.',
    };
  }

  const commander = matchAuthorizedCommander(senderPhoneOrJid, config);
  if (!commander) {
    return {
      handled: false,
      error: 'Este número não está autorizado na lista de até 3 comandantes do bot.',
    };
  }

  const cleanText = rawText.trim();
  if (!cleanText) {
    return {
      handled: false,
      error: 'Envie uma instrução, informação ou comando para o bot.',
    };
  }

  const parsed = parseBotCommanderMessage(cleanText);
  const nowIso = new Date().toISOString();
  let replyText = '';

  if (parsed.type === 'status') {
    const activeLeadsCount = store.leads.length;
    const pausedCount = store.leads.filter((l) => l.aiPaused).length;
    replyText = [
      `Status do Bot Principal (${tenant.companyName}):`,
      `• Modo: Número Exclusivo do Bot (Conta Principal)`,
      `• Comandantes autorizados: ${config.commanderNumbers.length}/3`,
      `• Instruções ativas: ${config.commanderInstructions.length}`,
      `• Conversas no CRM: ${activeLeadsCount} (${pausedCount} com IA pausada)`,
      `Solicitado por ${commander.label} (${BOT_COMMANDER_ROLE_LABELS[commander.role]}).`,
    ].join('\n');
  } else if (parsed.type === 'limpar_instrucoes') {
    const removedCount = config.commanderInstructions.length;
    config.commanderInstructions = [];
    replyText = `Confirmado, ${commander.label}! ${removedCount} instrução(ões) ativa(s) foram limpas. O bot volta a seguir apenas o prompt base da empresa.`;
  } else if (parsed.type === 'pausar_ia') {
    for (const lead of store.leads) {
      lead.aiPaused = true;
    }
    replyText = `Confirmado, ${commander.label}! As respostas automáticas da IA foram pausadas para os ${store.leads.length} contatos ativos. Envie /retomar quando quiser religar.`;
  } else if (parsed.type === 'retomar_ia') {
    for (const lead of store.leads) {
      lead.aiPaused = false;
    }
    replyText = `Confirmado, ${commander.label}! As respostas automáticas da IA foram retomadas para os ${store.leads.length} contatos ativos.`;
  } else {
    const prefix = parsed.type === 'informacao' ? '[Informação] ' : '';
    const storedEntry = `${prefix}${parsed.content} (por ${commander.label})`;
    config.commanderInstructions = [
      ...config.commanderInstructions,
      storedEntry,
    ].slice(-MAX_COMMANDER_INSTRUCTIONS);
    replyText = `Anotado, ${commander.label}! ${parsed.summary}. Já estou aplicando esta diretriz nas próximas respostas aos clientes (${config.commanderInstructions.length} ativa(s)).`;
  }

  const logEntry: BotCommandLogEntry = {
    id: `cmdlog-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
    commanderPhone: commander.phone,
    commanderLabel: commander.label,
    commandType: parsed.type,
    rawText: cleanText.slice(0, 500),
    appliedSummary: parsed.summary,
    createdAt: nowIso,
  };

  config.commandHistory = [logEntry, ...config.commandHistory].slice(0, MAX_COMMAND_HISTORY);

  persistTenantsState();
  notifyStoreChanged();
  return {
    handled: true,
    replyText,
    commander,
    logEntry,
    config,
  };
}

export function getTenantKnowledgeBase(tenantId: string): TenantKnowledgeBase {
  const tenant = store.tenants.find((t) => t.id === tenantId) ?? getActiveTenant();
  if (!tenant.knowledgeBase) {
    const preset = getNichePreset(tenant.nicheId);
    const empty = createEmptyKnowledgeBase({
      segmentDetails: preset.tagline,
      communicationTone: 'consultivo',
    });
    const dossier = synthesizeTenantOperationalDossier({
      companyName: tenant.companyName,
      nicheName: preset.name,
      profile: empty.profile,
      sources: [],
    });
    tenant.knowledgeBase = {
      ...empty,
      operationalBriefing: dossier.operationalBriefing,
      leadHandlingGuidelines: dossier.leadHandlingGuidelines,
      extractedKeywords: dossier.extractedKeywords,
    };
  }
  return tenant.knowledgeBase;
}

export function updateTenantKnowledgeBase(
  tenantId: string,
  knowledgeBase: TenantKnowledgeBase,
  logSummary?: string,
): TenantRecord | null {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant) return null;
  tenant.knowledgeBase = knowledgeBase;
  if (logSummary) {
    recordTenantTelemetry(tenant.id, 'knowledge_scan', logSummary);
  } else {
    persistTenantsState();
  }
  notifyStoreChanged();
  return tenant;
}

export function updateTenantBrand(
  tenantId: string,
  patch: { brandName: string; brandSubtitle: string },
): TenantRecord | null {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant) return null;
  if (patch.brandName) {
    tenant.brandName = patch.brandName;
  } else {
    delete tenant.brandName;
  }
  if (patch.brandSubtitle) {
    tenant.brandSubtitle = patch.brandSubtitle;
  } else {
    delete tenant.brandSubtitle;
  }
  persistTenantsState();
  notifyStoreChanged();
  return tenant;
}

export function activateTenantWorkspace(tenantId: string): TenantRecord | null {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant) return null;

  if (store.activeTenantId !== tenant.id) {
    saveCurrentTenantWorkspace();
  }

  const saved = tenantWorkspaces.get(tenant.id) ?? buildFreshWorkspaceForTenant(tenant);
  tenantWorkspaces.set(tenant.id, saved);

  store.activeTenantId = tenant.id;
  store.settings = { ...saved.settings, companyName: tenant.companyName };
  store.leads = saved.leads;
  store.invoices = saved.invoices;

  persistTenantsState();
  notifyStoreChanged();
  return tenant;
}

export function updateTenantLicense(
  tenantId: string,
  patch: {
    planId?: PlanId;
    status?: LicenseStatus;
    renewDays?: number;
    graceHours?: number;
    regenerateKey?: boolean;
  },
): TenantRecord | null {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant) return null;

  const changes: string[] = [];

  if (patch.planId && patch.planId !== tenant.planId) {
    tenant.planId = patch.planId;
    if (patch.planId !== 'trial' && tenant.licenseStatus === 'trial') {
      tenant.licenseStatus = 'ativa';
    }
    changes.push(`plano alterado para ${patch.planId.toUpperCase()}`);
  }

  if (typeof patch.renewDays === 'number' && patch.renewDays > 0) {
    tenant.expiresAt = addDaysToIso(tenant.expiresAt, patch.renewDays);
    if (tenant.licenseStatus === 'expirada' || tenant.licenseStatus === 'carencia') {
      tenant.licenseStatus = tenant.planId === 'trial' ? 'trial' : 'ativa';
    }
    changes.push(`validade estendida em +${patch.renewDays} dias`);
  }

  if (patch.status) {
    tenant.licenseStatus = patch.status;
    changes.push(`status definido para ${patch.status}`);
  }

  if (typeof patch.graceHours === 'number' && patch.graceHours >= 0) {
    tenant.graceHours = Math.min(720, Math.round(patch.graceHours));
    changes.push(`carência ajustada para ${tenant.graceHours}h`);
  }

  if (patch.regenerateKey) {
    tenant.licenseKey = generateLicenseKey();
    tenant.installSerial = generateInstallSerial();
    changes.push(`nova chave (${tenant.licenseKey}) e serial (${tenant.installSerial}) emitidos`);
  }

  const evalRes = evaluateLicenseStatus(tenant);
  recordTenantTelemetry(
    tenant.id,
    'license_updated',
    changes.length > 0
      ? `Licença atualizada: ${changes.join(', ')} · Status efetivo: ${evalRes.effectiveStatus}`
      : `Verificação administrativa da licença (${evalRes.effectiveStatus})`,
  );

  notifyStoreChanged();
  return tenant;
}

export function findOrCreateLeadFromWhatsApp(jid: string, pushName?: string): Lead {
  const digits = normalizeWhatsAppDigits(jid.split('@')[0] ?? '');
  const existing = store.leads.find((lead) => {
    const leadDigits = normalizeWhatsAppDigits(lead.jid?.split('@')[0] ?? lead.phone);
    return leadDigits && digits && leadDigits === digits;
  });

  if (existing) {
    existing.jid = jid;
    if (pushName && existing.name.startsWith('WhatsApp ')) {
      existing.name = pushName;
    }
    return existing;
  }

  const activeNiche = getActiveNiche();
  const defaultCat = activeNiche.categories[0];
  const formattedPhone = extractPhoneFromJid(jid);
  const created: Lead = {
    id: `lead-${Date.now()}`,
    name: pushName?.trim() || `WhatsApp ${formattedPhone}`,
    phone: formattedPhone,
    jid: phoneToWhatsAppJid(jid),
    category: defaultCat?.id ?? 'geral',
    creditAmount: defaultCat?.defaultValue ?? 1000,
    termMonths: defaultCat?.defaultTerm ?? 12,
    stage: 'novo',
    aiPaused: false,
    lastInteraction: `Hoje, ${getTimeStampShort()}`,
    notes: `Lead criado automaticamente via WhatsApp (Baileys) no ambiente ${activeNiche.name}.`,
    messages: [],
  };

  store.leads.unshift(created);
  recordTenantTelemetry(
    store.activeTenantId,
    'whatsapp_session',
    `Novo contato WhatsApp capturado: ${created.name}`,
    { leadsTotal: 1 },
  );
  return created;
}

export function getTenantAiKeys(tenantId: string): TenantAiKeyPublic[] {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant) return [];
  if (!Array.isArray(tenant.aiKeys)) {
    tenant.aiKeys = [];
  }
  return tenant.aiKeys.slice().sort((a, b) => a.priority - b.priority);
}

export function addTenantAiKey(
  tenantId: string,
  input: {
    providerId: AiProviderId;
    label: string;
    apiKey: string;
    model: string;
    role: AiKeyRole;
    baseUrl?: string;
    isDefault: boolean;
  },
): TenantAiKeyPublic | null {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant) return null;
  if (!Array.isArray(tenant.aiKeys)) tenant.aiKeys = [];

  const shouldBeDefault = input.isDefault || tenant.aiKeys.length === 0;
  if (shouldBeDefault) {
    for (const k of tenant.aiKeys) k.isDefault = false;
  }

  const keyId = `aikey-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  storeTenantKeySecret(keyId, input.apiKey);

  const record: TenantAiKeyPublic = {
    id: keyId,
    tenantId: tenant.id,
    providerId: input.providerId,
    label: input.label,
    maskedKey: maskApiKey(input.apiKey),
    model: input.model,
    role: input.role,
    baseUrl: input.baseUrl,
    enabled: true,
    isDefault: shouldBeDefault,
    priority: tenant.aiKeys.length + 1,
    createdAt: new Date().toISOString(),
  };

  tenant.aiKeys.push(record);
  recordTenantTelemetry(
    tenant.id,
    'license_updated',
    `Nova chave de API cadastrada: ${record.label} (${AI_PROVIDER_MAP[record.providerId].name} · ${record.model})`,
  );
  notifyStoreChanged();
  return record;
}

export function updateTenantAiKey(
  tenantId: string,
  keyId: string,
  patch: Partial<{
    label: string;
    model: string;
    role: AiKeyRole;
    baseUrl: string | undefined;
    enabled: boolean;
    isDefault: boolean;
    priority: number;
    apiKey: string;
    lastTestedAt: string;
    lastTestOk: boolean;
    lastTestMessage: string;
    lastLatencyMs: number;
  }>,
): TenantAiKeyPublic | null {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant || !Array.isArray(tenant.aiKeys)) return null;

  const target = tenant.aiKeys.find((k) => k.id === keyId);
  if (!target) return null;

  if (typeof patch.label === 'string' && patch.label.trim().length >= 2) {
    target.label = patch.label.trim().slice(0, 60);
  }
  if (typeof patch.model === 'string' && patch.model.trim().length >= 2) {
    target.model = patch.model.trim().slice(0, 100);
  }
  if (patch.role) target.role = patch.role;
  if ('baseUrl' in patch) target.baseUrl = patch.baseUrl;
  if (typeof patch.enabled === 'boolean') target.enabled = patch.enabled;
  if (typeof patch.apiKey === 'string' && patch.apiKey.trim().length >= 8) {
    storeTenantKeySecret(target.id, patch.apiKey.trim());
    target.maskedKey = maskApiKey(patch.apiKey.trim());
  }
  if (patch.isDefault) {
    for (const k of tenant.aiKeys) k.isDefault = k.id === target.id;
    target.enabled = true;
  }
  if (typeof patch.priority === 'number' && Number.isFinite(patch.priority)) {
    const clamped = Math.max(1, Math.min(tenant.aiKeys.length, Math.round(patch.priority)));
    const others = tenant.aiKeys
      .filter((k) => k.id !== target.id)
      .sort((a, b) => a.priority - b.priority);
    others.splice(clamped - 1, 0, target);
    others.forEach((k, idx) => {
      k.priority = idx + 1;
    });
  }
  if (patch.lastTestedAt) target.lastTestedAt = patch.lastTestedAt;
  if (typeof patch.lastTestOk === 'boolean') target.lastTestOk = patch.lastTestOk;
  if (typeof patch.lastTestMessage === 'string') target.lastTestMessage = patch.lastTestMessage;
  if (typeof patch.lastLatencyMs === 'number') target.lastLatencyMs = patch.lastLatencyMs;

  persistTenantsState();
  notifyStoreChanged();
  return target;
}

export function deleteTenantAiKey(tenantId: string, keyId: string): boolean {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant || !Array.isArray(tenant.aiKeys)) return false;

  const idx = tenant.aiKeys.findIndex((k) => k.id === keyId);
  if (idx === -1) return false;

  const [removed] = tenant.aiKeys.splice(idx, 1);
  deleteTenantKeySecret(removed.id);

  tenant.aiKeys.sort((a, b) => a.priority - b.priority).forEach((k, i) => {
    k.priority = i + 1;
  });
  if (removed.isDefault && tenant.aiKeys.length > 0) {
    const nextDefault = tenant.aiKeys.find((k) => k.enabled) ?? tenant.aiKeys[0];
    if (nextDefault) nextDefault.isDefault = true;
  }

  recordTenantTelemetry(
    tenant.id,
    'license_updated',
    `Chave de API removida: ${removed.label} (${AI_PROVIDER_MAP[removed.providerId].name})`,
  );
  notifyStoreChanged();
  return true;
}

export function webhookVaultKey(webhookId: string): string {
  return `whsec:${webhookId}`;
}

export function webhookHeadersVaultKey(webhookId: string): string {
  return `whhdr:${webhookId}`;
}

export function generateWebhookSigningSecret(): string {
  return `whsec_${crypto.randomBytes(24).toString('hex')}`;
}

export function getTenantWebhooks(tenantId: string): TenantWebhookPublic[] {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant) return [];
  if (!Array.isArray(tenant.webhooks)) {
    tenant.webhooks = [];
  }
  return tenant.webhooks;
}

export function getTenantWebhookDeliveries(tenantId: string): WebhookDeliveryRecord[] {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant) return [];
  if (!Array.isArray(tenant.webhookDeliveries)) {
    tenant.webhookDeliveries = [];
  }
  return tenant.webhookDeliveries;
}

export function addTenantWebhook(
  tenantId: string,
  input: {
    name: string;
    targetSystem: WebhookSystemPresetId;
    url: string;
    events: WebhookEventName[];
    secret?: string;
    headers: WebhookHeaderEntry[];
  },
): { webhook: TenantWebhookPublic; generatedSecretOnce?: string } | null {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant) return null;
  if (!Array.isArray(tenant.webhooks)) tenant.webhooks = [];
  if (!Array.isArray(tenant.webhookDeliveries)) tenant.webhookDeliveries = [];

  const webhookId = `wh-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const rawSecret = input.secret?.trim() || generateWebhookSigningSecret();
  const autoGenerated = !input.secret?.trim();
  storeTenantKeySecret(webhookVaultKey(webhookId), rawSecret);
  if (input.headers.length > 0) {
    storeTenantKeySecret(webhookHeadersVaultKey(webhookId), JSON.stringify(input.headers));
  }

  const record: TenantWebhookPublic = {
    id: webhookId,
    tenantId: tenant.id,
    name: input.name,
    targetSystem: input.targetSystem,
    url: input.url,
    events: input.events,
    headers: input.headers.map((h) => ({
      key: h.key,
      value: maskWebhookHeaderValue(h.value),
    })),
    maskedSecret: maskWebhookSecret(rawSecret),
    enabled: true,
    createdAt: new Date().toISOString(),
    successCount: 0,
    failureCount: 0,
  };

  tenant.webhooks.unshift(record);
  recordTenantTelemetry(
    tenant.id,
    'webhook_delivery',
    `Novo webhook cadastrado: ${record.name} (${WEBHOOK_PRESET_MAP[record.targetSystem].name} · ${record.events.length} eventos)`,
  );
  notifyStoreChanged();
  return {
    webhook: record,
    ...(autoGenerated ? { generatedSecretOnce: rawSecret } : {}),
  };
}

export function updateTenantWebhook(
  tenantId: string,
  webhookId: string,
  patch: Partial<{
    name: string;
    targetSystem: WebhookSystemPresetId;
    url: string;
    events: WebhookEventName[];
    headers: WebhookHeaderEntry[];
    enabled: boolean;
    rotateSecret: boolean;
    secret: string;
  }>,
): { webhook: TenantWebhookPublic; rotatedSecretOnce?: string } | null {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant || !Array.isArray(tenant.webhooks)) return null;

  const target = tenant.webhooks.find((w) => w.id === webhookId);
  if (!target) return null;

  let rotatedSecretOnce: string | undefined;

  if (typeof patch.name === 'string' && patch.name.trim().length >= 2) {
    target.name = patch.name.trim().slice(0, 60);
  }
  if (patch.targetSystem) target.targetSystem = patch.targetSystem;
  if (typeof patch.url === 'string' && patch.url.trim()) target.url = patch.url.trim();
  if (Array.isArray(patch.events) && patch.events.length > 0) target.events = patch.events;
  if (Array.isArray(patch.headers)) {
    if (patch.headers.length > 0) {
      storeTenantKeySecret(webhookHeadersVaultKey(target.id), JSON.stringify(patch.headers));
    } else {
      deleteTenantKeySecret(webhookHeadersVaultKey(target.id));
    }
    target.headers = patch.headers.map((h) => ({
      key: h.key,
      value: maskWebhookHeaderValue(h.value),
    }));
  }
  if (typeof patch.enabled === 'boolean') target.enabled = patch.enabled;

  if (patch.rotateSecret) {
    const nextSecret = generateWebhookSigningSecret();
    storeTenantKeySecret(webhookVaultKey(target.id), nextSecret);
    target.maskedSecret = maskWebhookSecret(nextSecret);
    rotatedSecretOnce = nextSecret;
  } else if (typeof patch.secret === 'string' && patch.secret.trim().length >= 12) {
    const nextSecret = patch.secret.trim();
    storeTenantKeySecret(webhookVaultKey(target.id), nextSecret);
    target.maskedSecret = maskWebhookSecret(nextSecret);
  }

  persistTenantsState();
  notifyStoreChanged();
  return {
    webhook: target,
    ...(rotatedSecretOnce ? { rotatedSecretOnce } : {}),
  };
}

export function deleteTenantWebhook(tenantId: string, webhookId: string): boolean {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant || !Array.isArray(tenant.webhooks)) return false;

  const idx = tenant.webhooks.findIndex((w) => w.id === webhookId);
  if (idx === -1) return false;

  const [removed] = tenant.webhooks.splice(idx, 1);
  deleteTenantKeySecret(webhookVaultKey(removed.id));
  deleteTenantKeySecret(webhookHeadersVaultKey(removed.id));

  recordTenantTelemetry(
    tenant.id,
    'webhook_delivery',
    `Webhook removido: ${removed.name}`,
  );
  notifyStoreChanged();
  return true;
}

export function recordWebhookDelivery(
  tenantId: string,
  delivery: WebhookDeliveryRecord,
): void {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant) return;
  if (!Array.isArray(tenant.webhookDeliveries)) tenant.webhookDeliveries = [];
  if (!Array.isArray(tenant.webhooks)) tenant.webhooks = [];

  tenant.webhookDeliveries.unshift(delivery);
  if (tenant.webhookDeliveries.length > 40) {
    tenant.webhookDeliveries.length = 40;
  }

  const webhook = tenant.webhooks.find((w) => w.id === delivery.webhookId);
  if (webhook) {
    webhook.lastDeliveryAt = delivery.occurredAt;
    webhook.lastStatusCode = delivery.httpStatus;
    webhook.lastDeliveryOk = delivery.status === 'delivered';
    if (delivery.status === 'delivered') {
      webhook.successCount += 1;
      delete webhook.lastErrorMessage;
    } else {
      webhook.failureCount += 1;
      webhook.lastErrorMessage = delivery.responsePreview;
    }
  }

  persistTenantsState();
  notifyStoreChanged();
}

export function getPublicGatewayConfigs(): GatewayConfigPublic[] {
  return EXTERNAL_GATEWAY_IDS.map((id) => {
    const current = store.gatewayConfigs[id];
    return {
      ...current,
      credentialsConfigured: isGatewayCredentialsConfigured(id, current.walletAddress),
      webhookSecretConfigured: isGatewayWebhookSecretConfigured(id),
    };
  });
}

export function updateGatewayConfig(
  gatewayId: ExternalGatewayId,
  patch: Partial<{
    enabled: boolean;
    mode: 'test' | 'live';
    acceptPix: boolean;
    acceptCard: boolean;
    acceptBoleto: boolean;
    acceptWallet: boolean;
    acceptCrypto: boolean;
    walletAddress: string;
    supportedNetworks: string[];
    supportedTokens: string[];
    autoRenewLicenses: boolean;
    planPriceIds: Partial<Record<Exclude<PlanId, 'trial'>, string>>;
  }>,
): GatewayConfigPublic {
  const current = store.gatewayConfigs[gatewayId];
  if (typeof patch.enabled === 'boolean') current.enabled = patch.enabled;
  if (patch.mode === 'test' || patch.mode === 'live') current.mode = patch.mode;
  if (typeof patch.acceptPix === 'boolean') current.acceptPix = patch.acceptPix;
  if (typeof patch.acceptCard === 'boolean') current.acceptCard = patch.acceptCard;
  if (typeof patch.acceptBoleto === 'boolean') current.acceptBoleto = patch.acceptBoleto;
  if (typeof patch.acceptWallet === 'boolean') current.acceptWallet = patch.acceptWallet;
  if (typeof patch.acceptCrypto === 'boolean') current.acceptCrypto = patch.acceptCrypto;
  if (gatewayId === 'web3' && typeof patch.walletAddress === 'string') {
    const trimmed = patch.walletAddress.trim();
    if (!trimmed) {
      current.walletAddress = '';
    } else if (isValidWeb3Address(trimmed)) {
      current.walletAddress = trimmed;
    }
  }
  if (Array.isArray(patch.supportedNetworks)) {
    current.supportedNetworks = Array.from(
      new Set(
        patch.supportedNetworks
          .filter((n): n is string => typeof n === 'string')
          .map((n) => n.trim().slice(0, 24))
          .filter(Boolean),
      ),
    ).slice(0, 10);
  }
  if (Array.isArray(patch.supportedTokens)) {
    current.supportedTokens = Array.from(
      new Set(
        patch.supportedTokens
          .filter((t): t is string => typeof t === 'string')
          .map((t) => t.trim().toUpperCase().slice(0, 12))
          .filter(Boolean),
      ),
    ).slice(0, 12);
  }
  if (typeof patch.autoRenewLicenses === 'boolean') {
    current.autoRenewLicenses = patch.autoRenewLicenses;
  }
  if (patch.planPriceIds) {
    if (typeof patch.planPriceIds.starter === 'string') {
      current.planPriceIds.starter = patch.planPriceIds.starter.trim().slice(0, 120);
    }
    if (typeof patch.planPriceIds.pro === 'string') {
      current.planPriceIds.pro = patch.planPriceIds.pro.trim().slice(0, 120);
    }
    if (typeof patch.planPriceIds.enterprise === 'string') {
      current.planPriceIds.enterprise = patch.planPriceIds.enterprise.trim().slice(0, 120);
    }
  }
  current.credentialsConfigured = isGatewayCredentialsConfigured(gatewayId, current.walletAddress);
  current.webhookSecretConfigured = isGatewayWebhookSecretConfigured(gatewayId);

  persistTenantsState();
  notifyStoreChanged();
  return current;
}

export function recordGatewayWebhookPing(gatewayId: ExternalGatewayId, eventName: string): void {
  const current = store.gatewayConfigs[gatewayId];
  current.lastWebhookAt = new Date().toISOString();
  current.lastWebhookEvent = eventName;
  persistTenantsState();
}

export function addPartnerAffiliate(input: {
  name: string;
  email: string;
  referralCode: string;
  commissionRatePercent: number;
  pixKey: string;
  whatsapp?: string;
  city?: string;
  source?: 'admin' | 'self_service';
}): PartnerAffiliateRecord {
  const duplicate = store.partners.find(
    (p) => p.referralCode.toUpperCase() === input.referralCode.toUpperCase(),
  );
  if (duplicate) {
    throw new Error(`Já existe um parceiro cadastrado com o código ${input.referralCode}.`);
  }

  const record: PartnerAffiliateRecord = {
    id: `partner-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: input.name,
    email: input.email,
    referralCode: input.referralCode,
    commissionRatePercent: input.commissionRatePercent,
    pixKey: input.pixKey,
    status: 'ativo',
    whatsapp: input.whatsapp,
    city: input.city,
    source: input.source ?? 'admin',
    createdAt: new Date().toISOString(),
  };
  store.partners.unshift(record);
  persistTenantsState();
  notifyStoreChanged();
  return record;
}

export function updatePartnerAffiliate(
  partnerId: string,
  patch: Partial<{
    name: string;
    email: string;
    commissionRatePercent: number;
    pixKey: string;
    status: PartnerStatus;
  }>,
): PartnerAffiliateRecord | null {
  const partner = store.partners.find((p) => p.id === partnerId);
  if (!partner) return null;
  if (typeof patch.name === 'string' && patch.name.trim().length >= 2) {
    partner.name = patch.name.trim().slice(0, 100);
  }
  if (typeof patch.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(patch.email.trim())) {
    partner.email = patch.email.trim().toLowerCase();
  }
  if (
    typeof patch.commissionRatePercent === 'number' &&
    patch.commissionRatePercent >= 1 &&
    patch.commissionRatePercent <= 60
  ) {
    partner.commissionRatePercent = patch.commissionRatePercent;
  }
  if (typeof patch.pixKey === 'string' && patch.pixKey.trim().length >= 4) {
    partner.pixKey = patch.pixKey.trim().slice(0, 140);
  }
  if (patch.status === 'ativo' || patch.status === 'pausado') {
    partner.status = patch.status;
  }
  persistTenantsState();
  notifyStoreChanged();
  return partner;
}

export function deletePartnerAffiliate(partnerId: string): boolean {
  const idx = store.partners.findIndex((p) => p.id === partnerId);
  if (idx === -1) return false;
  store.partners.splice(idx, 1);
  persistTenantsState();
  notifyStoreChanged();
  return true;
}

export function recordBillingPayment(input: {
  tenantId: string;
  planId: PlanId;
  gateway: BillingGatewayId;
  grossAmountBRL: number;
  status?: TransactionStatus;
  externalRef?: string;
  partnerId?: string;
  partnerCode?: string;
  billingCycleDays?: number;
  renewLicense?: boolean;
  note?: string;
}): {
  transaction: BillingTransactionRecord;
  commission: CommissionRecord | null;
  tenant: TenantRecord;
} | null {
  const tenant = store.tenants.find((t) => t.id === input.tenantId);
  if (!tenant) return null;

  const status: TransactionStatus = input.status ?? 'pago';
  const cycleDays = Math.max(1, Math.min(365, Math.round(input.billingCycleDays ?? 30)));

  const resolvedPartner =
    (input.partnerId ? store.partners.find((p) => p.id === input.partnerId) : undefined) ??
    (input.partnerCode
      ? store.partners.find((p) => p.referralCode.toUpperCase() === input.partnerCode!.toUpperCase())
      : undefined) ??
    (tenant.partnerCode
      ? store.partners.find((p) => p.referralCode.toUpperCase() === tenant.partnerCode!.toUpperCase())
      : undefined) ??
    null;

  if (resolvedPartner && !tenant.partnerCode) {
    tenant.partnerCode = resolvedPartner.referralCode;
  }
  tenant.billingGateway = input.gateway;

  const calc = calculateCommissionForPayment({
    grossAmountBRL: input.grossAmountBRL,
    gateway: input.gateway,
    partner: status === 'pago' ? resolvedPartner : null,
  });

  const nowIso = new Date().toISOString();
  const txId = `tx-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const transaction: BillingTransactionRecord = {
    id: txId,
    tenantId: tenant.id,
    companyName: tenant.companyName,
    planId: input.planId,
    gateway: input.gateway,
    status,
    grossAmountBRL: input.grossAmountBRL,
    gatewayFeeBRL: calc.gatewayFeeBRL,
    commissionAmountBRL: calc.commissionAmountBRL,
    netAmountBRL: calc.netAmountBRL,
    partnerId: resolvedPartner?.id,
    partnerName: resolvedPartner?.name,
    externalRef: input.externalRef?.trim() || `${input.gateway}_${Date.now()}`,
    billingCycleDays: cycleDays,
    occurredAt: nowIso,
    ...(input.note?.trim() ? { note: input.note.trim().slice(0, 180) } : {}),
  };

  store.billingTransactions.unshift(transaction);

  let commission: CommissionRecord | null = null;
  if (status === 'pago' && resolvedPartner && calc.commissionAmountBRL > 0) {
    commission = {
      id: `comm-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      partnerId: resolvedPartner.id,
      partnerName: resolvedPartner.name,
      referralCode: resolvedPartner.referralCode,
      transactionId: transaction.id,
      tenantId: tenant.id,
      companyName: tenant.companyName,
      baseAmountBRL: transaction.grossAmountBRL,
      ratePercent: resolvedPartner.commissionRatePercent,
      commissionAmountBRL: calc.commissionAmountBRL,
      status: 'pendente',
      createdAt: nowIso,
    };
    store.commissions.unshift(commission);
  }

  if (status === 'pago' && input.renewLicense !== false) {
    tenant.planId = input.planId;
    tenant.licenseStatus = input.planId === 'trial' ? 'trial' : 'ativa';
    tenant.expiresAt = addDaysToIso(tenant.expiresAt, cycleDays);
  } else if (status === 'falhou' || status === 'estornado') {
    tenant.licenseStatus = 'suspensa';
  }

  recordTenantTelemetry(
    tenant.id,
    'billing_payment',
    status === 'pago'
      ? `Pagamento confirmado via ${input.gateway.toUpperCase()} · R$ ${transaction.grossAmountBRL.toFixed(2)} (${input.planId.toUpperCase()}) · licença renovada +${cycleDays}d`
      : `Evento de cobrança (${status}) via ${input.gateway.toUpperCase()} · Ref ${transaction.externalRef}`,
  );

  notifyStoreChanged();
  return { transaction, commission, tenant };
}

export function updateCommissionStatus(
  commissionId: string,
  status: CommissionStatus,
): CommissionRecord | null {
  const target = store.commissions.find((c) => c.id === commissionId);
  if (!target) return null;
  target.status = status;
  if (status === 'paga') {
    target.paidAt = new Date().toISOString();
  }
  persistTenantsState();
  notifyStoreChanged();
  return target;
}

export function bulkUpdateCommissionStatus(
  commissionIds: readonly string[],
  nextStatus: CommissionStatus,
  force = false,
): { updatedCount: number; skippedCount: number; commissions: CommissionRecord[] } {
  const idSet = new Set(commissionIds);
  const nowIso = new Date().toISOString();
  let updatedCount = 0;
  let skippedCount = 0;
  const touched: CommissionRecord[] = [];

  for (const comm of store.commissions) {
    if (!idSet.has(comm.id)) continue;
    const check = evaluateCommissionTransition(comm.status, nextStatus, force);
    if (!check.allowed || comm.status === nextStatus) {
      skippedCount += 1;
      continue;
    }
    comm.status = nextStatus;
    if (nextStatus === 'paga') {
      comm.paidAt = nowIso;
    } else if (force) {
      delete comm.paidAt;
    }
    touched.push(comm);
    updatedCount += 1;
  }

  if (updatedCount > 0) {
    persistTenantsState();
    notifyStoreChanged();
  }
  return { updatedCount, skippedCount, commissions: touched };
}

export function getWhatsAppBusinessStatus(): {
  isBusinessAccount: boolean;
  source: 'live_baileys' | 'configured_session' | 'none';
  businessProfileName?: string;
  sessionId?: string;
} {
  const connected = store.sessions.filter((s) => s.status === 'conectado');
  if (connected.length > 0) {
    const bizLive = connected.find((s) => s.accountType === 'business');
    if (bizLive) {
      return {
        isBusinessAccount: true,
        source: 'live_baileys',
        businessProfileName: bizLive.businessProfile?.businessName || store.settings.companyName,
        sessionId: bizLive.id,
      };
    }
    return {
      isBusinessAccount: false,
      source: 'live_baileys',
      sessionId: connected[0].id,
    };
  }

  const configuredBiz = store.sessions.find((s) => s.accountType === 'business');
  if (configuredBiz) {
    return {
      isBusinessAccount: true,
      source: 'configured_session',
      businessProfileName:
        configuredBiz.businessProfile?.businessName || store.settings.companyName,
      sessionId: configuredBiz.id,
    };
  }

  return { isBusinessAccount: false, source: 'none' };
}

export function getTenantCatalogConfig(tenantId: string): CatalogSalesConfig {
  const tenant = store.tenants.find((t) => t.id === tenantId) ?? getActiveTenant();
  if (!tenant.catalogConfig) {
    tenant.catalogConfig = createDefaultCatalogSalesConfig();
  }
  return tenant.catalogConfig;
}

export function getTenantCatalogItems(tenantId: string): CatalogProduct[] {
  const tenant = store.tenants.find((t) => t.id === tenantId) ?? getActiveTenant();
  if (!Array.isArray(tenant.catalogItems)) {
    tenant.catalogItems = [];
  }
  return tenant.catalogItems;
}

export function getTenantRankedCatalog(tenantId: string): RankedCatalogProduct[] {
  const items = getTenantCatalogItems(tenantId);
  const config = getTenantCatalogConfig(tenantId);
  return rankCatalogProducts(items, config);
}

export function updateTenantCatalogConfig(
  tenantId: string,
  patch: Partial<CatalogSalesConfig>,
): CatalogSalesConfig {
  const tenant = store.tenants.find((t) => t.id === tenantId) ?? getActiveTenant();
  const current = getTenantCatalogConfig(tenant.id);
  const next: CatalogSalesConfig = {
    ...current,
    ...(typeof patch.prioritizeBusinessCatalog === 'boolean'
      ? { prioritizeBusinessCatalog: patch.prioritizeBusinessCatalog }
      : {}),
    ...(isValidRankingStrategy(patch.rankingStrategy)
      ? { rankingStrategy: patch.rankingStrategy }
      : {}),
    ...(patch.maxItemsInAiPrompt !== undefined
      ? { maxItemsInAiPrompt: clampMaxPromptItems(patch.maxItemsInAiPrompt) }
      : {}),
    ...(typeof patch.autoSyncOnConnect === 'boolean'
      ? { autoSyncOnConnect: patch.autoSyncOnConnect }
      : {}),
    ...(typeof patch.autoDetectOfferMentions === 'boolean'
      ? { autoDetectOfferMentions: patch.autoDetectOfferMentions }
      : {}),
    ...(typeof patch.onlyInStock === 'boolean' ? { onlyInStock: patch.onlyInStock } : {}),
  };
  tenant.catalogConfig = next;
  persistTenantsState();
  notifyStoreChanged();
  return next;
}

export function addTenantCatalogItem(
  tenantId: string,
  input: {
    name: string;
    description?: string;
    category?: string;
    priceBRL: number;
    retailerId?: string;
    productUrl?: string;
    imageUrl?: string;
    manualPriority?: number;
    availability?: 'in_stock' | 'out_of_stock';
  },
): CatalogProduct {
  const tenant = store.tenants.find((t) => t.id === tenantId) ?? getActiveTenant();
  const list = getTenantCatalogItems(tenant.id);
  const item: CatalogProduct = {
    id: `cat-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    retailerId: input.retailerId?.trim() || undefined,
    name: input.name.trim().slice(0, 120),
    description: (input.description ?? '').trim().slice(0, 400),
    category: (input.category ?? '').trim().slice(0, 60) || 'Catálogo',
    priceBRL: Math.max(0, Number(input.priceBRL) || 0),
    currency: 'BRL',
    availability: input.availability === 'out_of_stock' ? 'out_of_stock' : 'in_stock',
    isHidden: false,
    productUrl: input.productUrl?.trim() || undefined,
    imageUrl: input.imageUrl?.trim() || undefined,
    source: 'manual',
    manualPriority: clampManualPriority(input.manualPriority ?? 70),
    offersCount: 0,
    clicksCount: 0,
    salesCount: 0,
    revenueBRL: 0,
    syncedAt: new Date().toISOString(),
  };
  list.unshift(item);
  persistTenantsState();
  notifyStoreChanged();
  return item;
}

export function updateTenantCatalogItem(
  tenantId: string,
  itemId: string,
  patch: Partial<{
    name: string;
    description: string;
    category: string;
    priceBRL: number;
    retailerId: string;
    productUrl: string;
    imageUrl: string;
    manualPriority: number;
    availability: 'in_stock' | 'out_of_stock';
    isHidden: boolean;
  }>,
): CatalogProduct | null {
  const tenant = store.tenants.find((t) => t.id === tenantId) ?? getActiveTenant();
  const list = getTenantCatalogItems(tenant.id);
  const item = list.find((p) => p.id === itemId);
  if (!item) return null;

  if (typeof patch.name === 'string' && patch.name.trim().length >= 2) {
    item.name = patch.name.trim().slice(0, 120);
  }
  if (typeof patch.description === 'string') {
    item.description = patch.description.trim().slice(0, 400);
  }
  if (typeof patch.category === 'string' && patch.category.trim()) {
    item.category = patch.category.trim().slice(0, 60);
  }
  if (typeof patch.priceBRL === 'number' && Number.isFinite(patch.priceBRL) && patch.priceBRL >= 0) {
    item.priceBRL = Math.round(patch.priceBRL * 100) / 100;
  }
  if (typeof patch.retailerId === 'string') {
    item.retailerId = patch.retailerId.trim() || undefined;
  }
  if (typeof patch.productUrl === 'string') {
    item.productUrl = patch.productUrl.trim() || undefined;
  }
  if (typeof patch.imageUrl === 'string') {
    item.imageUrl = patch.imageUrl.trim() || undefined;
  }
  if (patch.manualPriority !== undefined) {
    item.manualPriority = clampManualPriority(patch.manualPriority);
  }
  if (patch.availability === 'in_stock' || patch.availability === 'out_of_stock') {
    item.availability = patch.availability;
  }
  if (typeof patch.isHidden === 'boolean') {
    item.isHidden = patch.isHidden;
  }

  persistTenantsState();
  notifyStoreChanged();
  return item;
}

export function deleteTenantCatalogItem(tenantId: string, itemId: string): boolean {
  const tenant = store.tenants.find((t) => t.id === tenantId) ?? getActiveTenant();
  const list = getTenantCatalogItems(tenant.id);
  const idx = list.findIndex((p) => p.id === itemId);
  if (idx === -1) return false;
  list.splice(idx, 1);
  persistTenantsState();
  notifyStoreChanged();
  return true;
}

export function upsertSyncedWhatsAppCatalogItems(
  tenantId: string,
  baileysProducts: BaileysCatalogProductLike[],
): { syncedCount: number; items: CatalogProduct[] } {
  const tenant = store.tenants.find((t) => t.id === tenantId) ?? getActiveTenant();
  const existingList = getTenantCatalogItems(tenant.id);
  const byExternalId = new Map<string, CatalogProduct>();
  for (const item of existingList) {
    if (item.externalProductId) {
      byExternalId.set(item.externalProductId, item);
    }
  }

  const mapped = baileysProducts.map((bp) =>
    mapBaileysProductToCatalogItem(bp, byExternalId.get(bp.id), getActiveNiche().name),
  );
  const syncedExternalIds = new Set(mapped.map((m) => m.externalProductId).filter(Boolean));
  const manualOnly = existingList.filter(
    (item) => item.source === 'manual' && !syncedExternalIds.has(item.externalProductId),
  );

  tenant.catalogItems = [...mapped, ...manualOnly];
  persistTenantsState();
  notifyStoreChanged();
  return { syncedCount: mapped.length, items: tenant.catalogItems };
}

export function recordCatalogItemOffer(tenantId: string, itemId: string): CatalogProduct | null {
  const tenant = store.tenants.find((t) => t.id === tenantId) ?? getActiveTenant();
  const list = getTenantCatalogItems(tenant.id);
  const item = list.find((p) => p.id === itemId);
  if (!item) return null;
  item.offersCount += 1;
  persistTenantsState();
  notifyStoreChanged();
  return item;
}

export function recordCatalogItemSale(
  tenantId: string,
  itemId: string,
  amountBRL?: number,
): CatalogProduct | null {
  const tenant = store.tenants.find((t) => t.id === tenantId) ?? getActiveTenant();
  const list = getTenantCatalogItems(tenant.id);
  const item = list.find((p) => p.id === itemId);
  if (!item) return null;
  const saleValue =
    typeof amountBRL === 'number' && Number.isFinite(amountBRL) && amountBRL > 0
      ? amountBRL
      : item.priceBRL;
  item.salesCount += 1;
  item.offersCount = Math.max(item.offersCount, item.salesCount);
  item.revenueBRL = Math.round((item.revenueBRL + saleValue) * 100) / 100;
  persistTenantsState();
  notifyStoreChanged();
  return item;
}

export function recordCatalogMentionsFromText(tenantId: string, text: string): CatalogProduct[] {
  const config = getTenantCatalogConfig(tenantId);
  const biz = getWhatsAppBusinessStatus();
  if (!biz.isBusinessAccount || !config.prioritizeBusinessCatalog || !config.autoDetectOfferMentions) {
    return [];
  }
  const list = getTenantCatalogItems(tenantId);
  const matched = detectMentionedCatalogProducts(text, list);
  if (matched.length === 0) return [];
  for (const item of matched) {
    item.offersCount += 1;
  }
  persistTenantsState();
  return matched;
}

// =========================================================================
// PIX INSTANT CONFIRMATION WEBHOOK STATE & VAULT HELPERS
// =========================================================================

export function pixWebhookVaultKey(tenantId: string): string {
  return `pix-webhook:${tenantId}`;
}

export function resolveTenantByIdentifierStrict(identifier?: string): TenantRecord | null {
  if (!identifier || !identifier.trim()) return null;
  const clean = identifier.trim().toLowerCase();
  return (
    store.tenants.find(
      (t) => t.id.toLowerCase() === clean || t.slug.toLowerCase() === clean,
    ) ?? null
  );
}

export function resolveTenantByIdentifier(identifier?: string): TenantRecord {
  return resolveTenantByIdentifierStrict(identifier) ?? getActiveTenant();
}

export function getTenantPixWebhookSecret(tenantId: string): string {
  const tenant = store.tenants.find((t) => t.id === tenantId) ?? getActiveTenant();
  const vaultId = pixWebhookVaultKey(tenant.id);
  const stored = getTenantKeySecret(vaultId);
  if (stored) return stored;

  const envSecret = process.env.PIX_WEBHOOK_SECRET?.trim();
  if (envSecret) {
    if (!tenant.pixWebhookConfig) {
      tenant.pixWebhookConfig = createDefaultPixWebhookConfig(maskPixWebhookSecret(envSecret));
    } else {
      tenant.pixWebhookConfig.maskedSecret = maskPixWebhookSecret(envSecret);
      tenant.pixWebhookConfig.secretConfigured = true;
    }
    return envSecret;
  }

  const generated = generatePixWebhookSecret();
  storeTenantKeySecret(vaultId, generated);
  const masked = maskPixWebhookSecret(generated);
  if (!tenant.pixWebhookConfig) {
    tenant.pixWebhookConfig = createDefaultPixWebhookConfig(masked);
  } else {
    tenant.pixWebhookConfig.maskedSecret = masked;
    tenant.pixWebhookConfig.secretConfigured = true;
  }
  persistTenantsState();
  return generated;
}

export function getTenantPixWebhookConfig(tenantId: string): PixWebhookConfig {
  const tenant = store.tenants.find((t) => t.id === tenantId) ?? getActiveTenant();
  const secret = getTenantPixWebhookSecret(tenant.id);
  const masked = maskPixWebhookSecret(secret);
  if (!tenant.pixWebhookConfig) {
    tenant.pixWebhookConfig = createDefaultPixWebhookConfig(masked);
  } else {
    tenant.pixWebhookConfig.maskedSecret = masked;
    tenant.pixWebhookConfig.secretConfigured = Boolean(secret);
  }
  return tenant.pixWebhookConfig;
}

export function updateTenantPixWebhookConfig(
  tenantId: string,
  patch: Partial<{
    enabled: boolean;
    provider: PixWebhookProviderId;
    autoMarkInvoicePaid: boolean;
    autoMoveLeadToClosed: boolean;
    autoSendWhatsAppReceipt: boolean;
    strictAmountCheck: boolean;
    customSecret: string;
  }>,
): { config: PixWebhookConfig; rotatedSecret?: string } {
  const tenant = store.tenants.find((t) => t.id === tenantId) ?? getActiveTenant();
  const current = getTenantPixWebhookConfig(tenant.id);

  let rotatedSecret: string | undefined;
  let maskedSecret = current.maskedSecret;
  if (typeof patch.customSecret === 'string' && patch.customSecret.trim().length >= 12) {
    const cleanSecret = patch.customSecret.trim();
    storeTenantKeySecret(pixWebhookVaultKey(tenant.id), cleanSecret);
    maskedSecret = maskPixWebhookSecret(cleanSecret);
    rotatedSecret = cleanSecret;
  }

  const next: PixWebhookConfig = {
    ...current,
    ...(typeof patch.enabled === 'boolean' ? { enabled: patch.enabled } : {}),
    ...(isValidPixWebhookProvider(patch.provider) ? { provider: patch.provider } : {}),
    ...(typeof patch.autoMarkInvoicePaid === 'boolean'
      ? { autoMarkInvoicePaid: patch.autoMarkInvoicePaid }
      : {}),
    ...(typeof patch.autoMoveLeadToClosed === 'boolean'
      ? { autoMoveLeadToClosed: patch.autoMoveLeadToClosed }
      : {}),
    ...(typeof patch.autoSendWhatsAppReceipt === 'boolean'
      ? { autoSendWhatsAppReceipt: patch.autoSendWhatsAppReceipt }
      : {}),
    ...(typeof patch.strictAmountCheck === 'boolean'
      ? { strictAmountCheck: patch.strictAmountCheck }
      : {}),
    maskedSecret,
    secretConfigured: true,
    updatedAt: new Date().toISOString(),
  };

  tenant.pixWebhookConfig = next;
  persistTenantsState();
  notifyStoreChanged();
  return { config: next, rotatedSecret };
}

export function rotateTenantPixWebhookSecret(tenantId: string): {
  secret: string;
  config: PixWebhookConfig;
} {
  const tenant = store.tenants.find((t) => t.id === tenantId) ?? getActiveTenant();
  const fresh = generatePixWebhookSecret();
  storeTenantKeySecret(pixWebhookVaultKey(tenant.id), fresh);
  const current = getTenantPixWebhookConfig(tenant.id);
  const next: PixWebhookConfig = {
    ...current,
    maskedSecret: maskPixWebhookSecret(fresh),
    secretConfigured: true,
    updatedAt: new Date().toISOString(),
  };
  tenant.pixWebhookConfig = next;
  persistTenantsState();
  notifyStoreChanged();
  return { secret: fresh, config: next };
}

export function getTenantPixWebhookLogs(tenantId: string): PixWebhookLogRecord[] {
  const tenant = store.tenants.find((t) => t.id === tenantId) ?? getActiveTenant();
  if (!Array.isArray(tenant.pixWebhookLogs)) {
    tenant.pixWebhookLogs = [];
  }
  return tenant.pixWebhookLogs;
}

export function clearTenantPixWebhookLogs(
  tenantId: string,
  mode: 'simulated' | 'all' = 'simulated',
): { clearedCount: number; logs: PixWebhookLogRecord[] } {
  const tenant = store.tenants.find((t) => t.id === tenantId) ?? getActiveTenant();
  const current = Array.isArray(tenant.pixWebhookLogs) ? tenant.pixWebhookLogs : [];
  const next = mode === 'all' ? [] : current.filter((entry) => !entry.simulated);
  const clearedCount = current.length - next.length;
  tenant.pixWebhookLogs = next;
  // Intentionally keep tenant.processedPixEndToEndIds intact for replay protection.
  if (clearedCount > 0) {
    persistTenantsState();
    notifyStoreChanged();
  }
  return { clearedCount, logs: next };
}

export function getTenantProcessedPixEndToEndIds(tenantId: string): Set<string> {
  const tenant = store.tenants.find((t) => t.id === tenantId) ?? getActiveTenant();
  if (!Array.isArray(tenant.processedPixEndToEndIds)) {
    tenant.processedPixEndToEndIds = [];
  }
  return new Set(tenant.processedPixEndToEndIds);
}

export function recordTenantPixWebhookLog(
  tenantId: string,
  entry: Omit<PixWebhookLogRecord, 'id' | 'receivedAt'>,
  processedEndToEndId?: string,
): PixWebhookLogRecord {
  const tenant = store.tenants.find((t) => t.id === tenantId) ?? getActiveTenant();
  const logs = getTenantPixWebhookLogs(tenant.id);
  const record: PixWebhookLogRecord = {
    id: `pixlog-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    receivedAt: new Date().toISOString(),
    ...entry,
  };
  logs.unshift(record);
  if (logs.length > 40) {
    logs.length = 40;
  }
  tenant.pixWebhookLogs = logs;

  if (processedEndToEndId) {
    if (!Array.isArray(tenant.processedPixEndToEndIds)) {
      tenant.processedPixEndToEndIds = [];
    }
    if (!tenant.processedPixEndToEndIds.includes(processedEndToEndId)) {
      tenant.processedPixEndToEndIds.unshift(processedEndToEndId);
      if (tenant.processedPixEndToEndIds.length > 200) {
        tenant.processedPixEndToEndIds.length = 200;
      }
    }
  }

  persistTenantsState();
  notifyStoreChanged();
  return record;
}

export function mcpTokenVaultKey(tenantId: string): string {
  return `mcp_token_${tenantId}`;
}

function maskMcpToken(raw: string): string {
  if (raw.length <= 10) return 'mcp_••••';
  return `${raw.slice(0, 8)}••••${raw.slice(-4)}`;
}

export function getTenantPlatformConfig(tenantId: string): TenantPlatformConfig {
  const tenant = store.tenants.find((t) => t.id === tenantId) ?? getActiveTenant();
  if (!tenant.platformConfig) {
    const niche = getNichePreset(tenant.nicheId);
    tenant.platformConfig = createDefaultPlatformConfig(niche, tenant.companyName);
  }
  if (!Array.isArray(tenant.platformConfig.broadcastCampaigns)) {
    const niche = getNichePreset(tenant.nicheId);
    tenant.platformConfig.broadcastCampaigns = createDefaultBroadcastCampaignsForNiche(
      niche,
      tenant.companyName,
      tenant.id === store.activeTenantId ? store.leads : niche.seedLeads,
    );
  }
  const existingSecret = getTenantKeySecret(mcpTokenVaultKey(tenant.id));
  if (!existingSecret) {
    const freshToken = `mcp_live_${crypto.randomBytes(18).toString('hex')}`;
    storeTenantKeySecret(mcpTokenVaultKey(tenant.id), freshToken);
    tenant.platformConfig.mcp.tokenMasked = maskMcpToken(freshToken);
  } else {
    tenant.platformConfig.mcp.tokenMasked = maskMcpToken(existingSecret);
  }
  return tenant.platformConfig;
}

export function getTenantMcpSecret(tenantId: string): string {
  getTenantPlatformConfig(tenantId);
  return getTenantKeySecret(mcpTokenVaultKey(tenantId)) ?? '';
}

export function rotateTenantMcpToken(tenantId: string): {
  token: string;
  config: TenantPlatformConfig;
} {
  const tenant = store.tenants.find((t) => t.id === tenantId) ?? getActiveTenant();
  const cfg = getTenantPlatformConfig(tenant.id);
  const freshToken = `mcp_live_${crypto.randomBytes(18).toString('hex')}`;
  storeTenantKeySecret(mcpTokenVaultKey(tenant.id), freshToken);
  cfg.mcp.tokenMasked = maskMcpToken(freshToken);
  tenant.platformConfig = cfg;
  persistTenantsState();
  notifyStoreChanged();
  return { token: freshToken, config: cfg };
}

export function updateTenantPlatformConfig(
  tenantId: string,
  patch: Partial<TenantPlatformConfig>,
): TenantPlatformConfig {
  const tenant = store.tenants.find((t) => t.id === tenantId) ?? getActiveTenant();
  const current = getTenantPlatformConfig(tenant.id);
  const next: TenantPlatformConfig = {
    ...current,
    ...(patch.trainingItems ? { trainingItems: patch.trainingItems } : {}),
    ...(patch.agentTeam ? { agentTeam: patch.agentTeam } : {}),
    ...(patch.customFunnel ? { customFunnel: patch.customFunnel } : {}),
    ...(patch.handoff ? { handoff: { ...current.handoff, ...patch.handoff } } : {}),
    ...(patch.numberFilters
      ? { numberFilters: { ...current.numberFilters, ...patch.numberFilters } }
      : {}),
    ...(patch.groups ? { groups: { ...current.groups, ...patch.groups } } : {}),
    ...(patch.aiRuntime ? { aiRuntime: { ...current.aiRuntime, ...patch.aiRuntime } } : {}),
    ...(patch.calendar ? { calendar: { ...current.calendar, ...patch.calendar } } : {}),
    ...(patch.externalTools ? { externalTools: patch.externalTools } : {}),
    ...(patch.mcp
      ? {
          mcp: {
            ...current.mcp,
            ...patch.mcp,
            tokenMasked: current.mcp.tokenMasked,
          },
        }
      : {}),
    ...(patch.followUp ? { followUp: { ...current.followUp, ...patch.followUp } } : {}),
    ...(patch.customMessageTemplates
      ? { customMessageTemplates: patch.customMessageTemplates.slice(0, 60) }
      : {}),
    ...(patch.broadcastCampaigns
      ? { broadcastCampaigns: patch.broadcastCampaigns.slice(0, 100) }
      : {}),
    ...(patch.externalStock ? { externalStock: patch.externalStock } : {}),
    ...(patch.customLeadFields
      ? { customLeadFields: patch.customLeadFields.slice(0, 40) }
      : {}),
    ...(patch.leadCollectionRules
      ? { leadCollectionRules: patch.leadCollectionRules }
      : {}),
    ...(patch.agentVersions
      ? { agentVersions: patch.agentVersions.slice(0, 180) }
      : {}),
  };

  tenant.platformConfig = next;
  if (patch.aiRuntime?.selectedModel && tenant.id === store.activeTenantId) {
    store.settings.geminiModel = patch.aiRuntime.selectedModel;
  }
  persistTenantsState();
  notifyStoreChanged();
  return next;
}

export function addOrUpdateTrainingQa(
  tenantId: string,
  item: TrainingQaItem,
): TenantPlatformConfig {
  const cfg = getTenantPlatformConfig(tenantId);
  const idx = cfg.trainingItems.findIndex((t) => t.id === item.id);
  if (idx >= 0) {
    cfg.trainingItems[idx] = item;
  } else {
    cfg.trainingItems.unshift(item);
  }
  persistTenantsState();
  notifyStoreChanged();
  return cfg;
}

export function recordFollowUpSent(
  tenantId: string,
  entry: Omit<FollowUpHistoryItem, 'id' | 'sentAt'>,
): FollowUpHistoryItem {
  const cfg = getTenantPlatformConfig(tenantId);
  const record: FollowUpHistoryItem = {
    id: `fu-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    sentAt: new Date().toISOString(),
    ...entry,
  };
  cfg.followUp.history.unshift(record);
  if (cfg.followUp.history.length > 50) {
    cfg.followUp.history.length = 50;
  }
  persistTenantsState();
  notifyStoreChanged();
  return record;
}

export function upsertTenantCalendarEvent(
  tenantId: string,
  event: CalendarMeetingRecord,
): CalendarMeetingRecord {
  const cfg = getTenantPlatformConfig(tenantId);
  const idx = cfg.calendar.events.findIndex((e) => e.id === event.id);
  if (idx >= 0) {
    cfg.calendar.events[idx] = event;
  } else {
    cfg.calendar.events.unshift(event);
  }
  persistTenantsState();
  notifyStoreChanged();
  return event;
}

export function upsertTenantBroadcastCampaign(
  tenantId: string,
  campaign: BroadcastCampaign,
): BroadcastCampaign {
  const cfg = getTenantPlatformConfig(tenantId);
  if (!Array.isArray(cfg.broadcastCampaigns)) {
    cfg.broadcastCampaigns = [];
  }
  const idx = cfg.broadcastCampaigns.findIndex((c) => c.id === campaign.id);
  if (idx >= 0) {
    cfg.broadcastCampaigns[idx] = campaign;
  } else {
    cfg.broadcastCampaigns.unshift(campaign);
  }
  persistTenantsState();
  notifyStoreChanged();
  return campaign;
}

export function deleteTenantBroadcastCampaign(
  tenantId: string,
  campaignId: string,
): boolean {
  const cfg = getTenantPlatformConfig(tenantId);
  if (!Array.isArray(cfg.broadcastCampaigns)) {
    return false;
  }
  const before = cfg.broadcastCampaigns.length;
  cfg.broadcastCampaigns = cfg.broadcastCampaigns.filter((c) => c.id !== campaignId);
  const removed = cfg.broadcastCampaigns.length < before;
  if (removed) {
    persistTenantsState();
    notifyStoreChanged();
  }
  return removed;
}

// --- Super Admin AI Employee Governance, Audit & Execution ---

function ensureAllDefaultMandates(): void {
  const defaults = createDefaultSuperAdminMandates();
  for (const def of defaults) {
    if (!store.superAdminAi.mandates.some((m) => m.id === def.id)) {
      store.superAdminAi.mandates.push({ ...def });
    }
  }
}

export function getSuperAdminDiagnosticsSnapshot(): FleetDiagnosticsReport {
  ensureAllDefaultMandates();
  const studio = getStudioState();
  const mrrAnalytics = computeMrrAnalytics(
    store.tenants,
    store.billingTransactions,
    store.commissions,
  );
  return computeFleetDiagnostics({
    tenants: store.tenants,
    mrrAnalytics,
    billingTransactions: store.billingTransactions,
    commissions: store.commissions,
    partners: store.partners,
    gateways: getPublicGatewayConfigs(),
    telemetryEvents: store.telemetryEvents,
    vpsBlueprints: studio.vpsBlueprints,
    fleetPolicy: studio.fleetPolicy,
    config: store.superAdminAi,
  });
}

export function updateSuperAdminAiConfig(patch: {
  employeeName?: string;
  employeeTitle?: string;
  autonomyMode?: SuperAdminAutonomyMode;
  maxAutoApproveCommissionBRL?: number;
  quotaUpsellThresholdPercent?: number;
  expiringSoonDays?: number;
  maxLatencyAlertMs?: number;
  executiveInstructions?: string;
  mandateUpdates?: Array<{
    id: SuperAdminMandateId;
    enabled?: boolean;
    autoExecuteInHybrid?: boolean;
    thresholdValue?: number;
  }>;
}): SuperAdminAiConfig {
  const cfg = store.superAdminAi;
  if (typeof patch.employeeName === 'string' && patch.employeeName.trim()) {
    cfg.employeeName = patch.employeeName.trim().slice(0, 40);
  }
  if (typeof patch.employeeTitle === 'string' && patch.employeeTitle.trim()) {
    cfg.employeeTitle = patch.employeeTitle.trim().slice(0, 80);
  }
  if (
    patch.autonomyMode === 'supervisionado' ||
    patch.autonomyMode === 'hibrido' ||
    patch.autonomyMode === 'autonomo_total'
  ) {
    cfg.autonomyMode = patch.autonomyMode;
  }
  if (
    typeof patch.maxAutoApproveCommissionBRL === 'number' &&
    Number.isFinite(patch.maxAutoApproveCommissionBRL)
  ) {
    cfg.maxAutoApproveCommissionBRL = Math.max(
      0,
      Math.min(50000, Math.round(patch.maxAutoApproveCommissionBRL)),
    );
  }
  if (
    typeof patch.quotaUpsellThresholdPercent === 'number' &&
    Number.isFinite(patch.quotaUpsellThresholdPercent)
  ) {
    cfg.quotaUpsellThresholdPercent = Math.max(
      50,
      Math.min(99, Math.round(patch.quotaUpsellThresholdPercent)),
    );
  }
  if (typeof patch.expiringSoonDays === 'number' && Number.isFinite(patch.expiringSoonDays)) {
    cfg.expiringSoonDays = Math.max(1, Math.min(30, Math.round(patch.expiringSoonDays)));
  }
  if (typeof patch.maxLatencyAlertMs === 'number' && Number.isFinite(patch.maxLatencyAlertMs)) {
    cfg.maxLatencyAlertMs = Math.max(400, Math.min(10000, Math.round(patch.maxLatencyAlertMs)));
  }
  if (typeof patch.executiveInstructions === 'string') {
    cfg.executiveInstructions = patch.executiveInstructions.trim().slice(0, 1000);
  }
  if (Array.isArray(patch.mandateUpdates)) {
    for (const upd of patch.mandateUpdates) {
      const target = cfg.mandates.find((m) => m.id === upd.id);
      if (!target) continue;
      if (typeof upd.enabled === 'boolean') target.enabled = upd.enabled;
      if (typeof upd.autoExecuteInHybrid === 'boolean') {
        target.autoExecuteInHybrid = upd.autoExecuteInHybrid;
      }
      if (typeof upd.thresholdValue === 'number' && Number.isFinite(upd.thresholdValue)) {
        target.thresholdValue = Math.max(1, Math.min(50000, Math.round(upd.thresholdValue)));
      }
    }
  }

  // Recompute pending queue against updated governance rules
  const fresh = getSuperAdminDiagnosticsSnapshot();
  cfg.actions = mergeProposedActionsWithExisting(cfg.actions, fresh.proposedActions);

  persistTenantsState();
  notifyStoreChanged();
  return cfg;
}

export function applySuperAdminAudit(briefingOverride?: Partial<SuperAdminBriefing>): {
  diagnostics: FleetDiagnosticsReport;
  briefing: SuperAdminBriefing;
} {
  ensureAllDefaultMandates();
  const studio = getStudioState();
  const mrrAnalytics = computeMrrAnalytics(
    store.tenants,
    store.billingTransactions,
    store.commissions,
  );
  const diagnostics = computeFleetDiagnostics({
    tenants: store.tenants,
    mrrAnalytics,
    billingTransactions: store.billingTransactions,
    commissions: store.commissions,
    partners: store.partners,
    gateways: getPublicGatewayConfigs(),
    telemetryEvents: store.telemetryEvents,
    vpsBlueprints: studio.vpsBlueprints,
    fleetPolicy: studio.fleetPolicy,
    config: store.superAdminAi,
  });

  const baseBriefing = buildDeterministicExecutiveBriefing(
    diagnostics,
    mrrAnalytics,
    store.superAdminAi,
  );
  const briefing: SuperAdminBriefing = briefingOverride
    ? {
        ...baseBriefing,
        ...briefingOverride,
        generatedAt: new Date().toISOString(),
        fleetHealthScore: diagnostics.fleetHealthScore,
      }
    : baseBriefing;

  store.superAdminAi.actions = mergeProposedActionsWithExisting(
    store.superAdminAi.actions,
    diagnostics.proposedActions,
  );
  store.superAdminAi.latestBriefing = briefing;
  store.superAdminAi.lastAuditAt = briefing.generatedAt;

  persistTenantsState();
  notifyStoreChanged();
  return { diagnostics, briefing };
}

function appendSuperAdminAuditLog(entry: Omit<SuperAdminAuditLogEntry, 'id' | 'timestamp'>): void {
  store.superAdminAi.auditLog.unshift({
    id: `salog-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (store.superAdminAi.auditLog.length > 80) {
    store.superAdminAi.auditLog.length = 80;
  }
}

export function executeSuperAdminAiAction(
  actionId: string,
  actor: 'ia_autonoma' | 'super_admin' = 'super_admin',
): { ok: boolean; action?: SuperAdminAiAction; message: string } {
  const action = store.superAdminAi.actions.find((a) => a.id === actionId);
  if (!action) {
    return { ok: false, message: 'Ação não encontrada na fila do Funcionário de IA.' };
  }
  if (action.status !== 'pendente') {
    return { ok: false, action, message: `Esta ação já foi marcada como "${action.status}".` };
  }

  let resultNote = 'Ação executada com sucesso.';
  if (action.executionKind === 'extend_grace' && action.tenantId) {
    const tenant = store.tenants.find((t) => t.id === action.tenantId);
    if (!tenant) return { ok: false, message: 'Tenant alvo não encontrado.' };
    const nextGrace = Math.min(168, Math.max(48, (tenant.graceHours || 48) + 48));
    updateTenantLicense(tenant.id, { graceHours: nextGrace });
    resultNote = `Carência estendida para ${nextGrace}h em ${tenant.companyName} para proteger o MRR sem interromper o WhatsApp.`;
  } else if (action.executionKind === 'renew_30d' && action.tenantId) {
    const updated = updateTenantLicense(action.tenantId, { renewDays: 30, status: 'ativa' });
    if (!updated) return { ok: false, message: 'Tenant alvo não encontrado.' };
    resultNote = `Licença de ${updated.companyName} renovada por +30 dias com status ativo.`;
  } else if (action.executionKind === 'suspend_tenant' && action.tenantId) {
    const updated = updateTenantLicense(action.tenantId, { status: 'suspensa' });
    if (!updated) return { ok: false, message: 'Tenant alvo não encontrado.' };
    resultNote = `Licença expirada de ${updated.companyName} suspensa para proteger consumo de infraestrutura.`;
  } else if (action.executionKind === 'upgrade_plan' && action.tenantId && action.targetPlanId) {
    const updated = updateTenantLicense(action.tenantId, {
      planId: action.targetPlanId,
      status: 'ativa',
      renewDays: 30,
    });
    if (!updated) return { ok: false, message: 'Tenant alvo não encontrado.' };
    resultNote = `${updated.companyName} migrado para o plano ${action.targetPlanId.toUpperCase()} (+30 dias ativos).`;
  } else if (action.executionKind === 'approve_commission' && action.commissionId) {
    const updated = updateCommissionStatus(action.commissionId, 'aprovada');
    if (!updated) return { ok: false, message: 'Comissão alvo não encontrada.' };
    resultNote = `Comissão de ${updated.partnerName} aprovada para o próximo repasse PIX.`;
  } else if (action.executionKind === 'send_heartbeat_check' && action.tenantId) {
    const tenant = store.tenants.find((t) => t.id === action.tenantId);
    if (!tenant) return { ok: false, message: 'Tenant alvo não encontrado.' };
    recordTenantTelemetry(
      tenant.id,
      'heartbeat',
      `Diagnóstico de estabilidade validado pelo Funcionário de IA (${store.superAdminAi.employeeName}).`,
      {
        activeSessions: Math.max(1, tenant.telemetry.activeSessions),
        avgLatencyMs: Math.min(tenant.telemetry.avgLatencyMs, 520),
      },
    );
    resultNote = `Pulso de diagnóstico e estabilidade validado em ${tenant.companyName} (sessão e latência normalizadas).`;
  } else if (action.executionKind === 'dispatch_fleet_ota_canary') {
    const res = triggerFleetOtaRollout({ mode: 'canary_first' });
    if (!res.ok) return { ok: false, message: res.error };
    resultNote = `Onda OTA iniciada para ${res.policy.targetVersionTag} (${res.policy.targetCommitSha.slice(0, 7)}) — ${res.affectedNodes} VPS sinalizada(s) para atualização automática.`;
  } else if (action.executionKind === 'promote_fleet_ota_stable') {
    const res = triggerFleetOtaRollout({ mode: 'promote_all' });
    if (!res.ok) return { ok: false, message: res.error };
    resultNote = `Release ${res.policy.targetVersionTag} promovido automaticamente para 100% da frota Estável (${res.affectedNodes} VPS liberadas para auto-update OTA).`;
  } else if (action.executionKind === 'pause_fleet_ota_rollback') {
    triggerFleetOtaRollout({ mode: 'pause' });
    resultNote =
      'Rollout OTA pausado automaticamente pela IA após detecção de rollback em nó da frota, protegendo os demais tenants.';
  }

  const nowIso = new Date().toISOString();
  action.status = 'executada';
  action.resolvedAt = nowIso;
  action.executedBy = actor;
  action.executionResultNote = resultNote;

  const mandate = store.superAdminAi.mandates.find((m) => m.id === action.mandateId);
  if (mandate) {
    mandate.executionsCount += 1;
    mandate.lastTriggeredAt = nowIso;
  }

  appendSuperAdminAuditLog({
    actor,
    actionTitle: action.title,
    category: action.category,
    targetName: action.tenantName || 'Frota Global',
    outcome: 'sucesso',
    details: resultNote,
    impactBRL: action.impactBRL,
  });

  // Refresh remaining queue without losing resolved entries
  const refreshed = getSuperAdminDiagnosticsSnapshot();
  store.superAdminAi.actions = mergeProposedActionsWithExisting(
    store.superAdminAi.actions,
    refreshed.proposedActions,
  );
  persistTenantsState();
  notifyStoreChanged();

  return { ok: true, action, message: resultNote };
}

export function dismissSuperAdminAiAction(
  actionId: string,
  reason = 'Dispensada pelo Super Admin',
): { ok: boolean; action?: SuperAdminAiAction; message: string } {
  const action = store.superAdminAi.actions.find((a) => a.id === actionId);
  if (!action) {
    return { ok: false, message: 'Ação não encontrada.' };
  }
  action.status = 'dispensada';
  action.resolvedAt = new Date().toISOString();
  action.executedBy = 'super_admin';
  action.executionResultNote = reason;

  appendSuperAdminAuditLog({
    actor: 'super_admin',
    actionTitle: action.title,
    category: action.category,
    targetName: action.tenantName || 'Frota Global',
    outcome: 'dispensado',
    details: reason,
    impactBRL: action.impactBRL,
  });

  persistTenantsState();
  notifyStoreChanged();
  return { ok: true, action, message: 'Ação dispensada e registrada no histórico.' };
}

export function runSuperAdminAutopilot(): {
  executedCount: number;
  skippedApprovalCount: number;
  executedTitles: string[];
} {
  // First refresh diagnostics so pending queue matches latest store state
  const fresh = getSuperAdminDiagnosticsSnapshot();
  store.superAdminAi.actions = mergeProposedActionsWithExisting(
    store.superAdminAi.actions,
    fresh.proposedActions,
  );

  const pending = store.superAdminAi.actions.filter((a) => a.status === 'pendente');
  const autoEligible = pending.filter((a) => !a.requiresApproval);
  const skippedApprovalCount = pending.length - autoEligible.length;

  const executedTitles: string[] = [];
  for (const act of autoEligible) {
    const res = executeSuperAdminAiAction(act.id, 'ia_autonoma');
    if (res.ok) {
      executedTitles.push(act.title);
    }
  }

  store.superAdminAi.lastAutopilotAt = new Date().toISOString();
  applySuperAdminAudit();

  return {
    executedCount: executedTitles.length,
    skippedApprovalCount,
    executedTitles,
  };
}

// --- Super Admin Global CRM (Cross-Tenant Leads) ---

function ensureSuperCrmWorkspaceLeads(tenant: TenantRecord): Lead[] {
  if (tenant.id === store.activeTenantId) {
    return store.leads;
  }
  const existing = tenantWorkspaces.get(tenant.id);
  if (existing) return existing.leads;

  // Lazy-seed existing fleet tenants with their niche's sample leads so the
  // Super CRM immediately shows realistic cross-tenant pipeline data.
  // Newly provisioned blank tenants explicitly store `leads: []` in createTenant().
  const seededWs = buildFreshWorkspaceForTenant(tenant, { emptyData: false });
  tenantWorkspaces.set(tenant.id, seededWs);
  return seededWs.leads;
}

export function listSuperCrmLeads(): SuperCrmResponse {
  const allRecords: SuperCrmLeadRecord[] = [];
  const nicheNameMap: Record<string, string> = {};

  for (const tenant of store.tenants) {
    const preset = getNichePreset(tenant.nicheId);
    nicheNameMap[tenant.nicheId] = preset.name;
    const leads = ensureSuperCrmWorkspaceLeads(tenant);
    for (const lead of leads) {
      allRecords.push(buildSuperCrmLeadRecord(tenant, preset.name, lead));
    }
  }

  return {
    leads: allRecords,
    summary: computeSuperCrmSummary(allRecords, store.tenants, nicheNameMap),
    generatedAt: new Date().toISOString(),
  };
}

export interface SuperCrmCreateLeadInput {
  name: string;
  phone: string;
  category?: string;
  creditAmount?: number;
  termMonths?: number;
  stage?: LeadStage;
  notes?: string;
  assignee?: string;
  tags?: string[];
  aiPaused?: boolean;
}

export function createSuperCrmLead(
  tenantId: string,
  input: SuperCrmCreateLeadInput,
): SuperCrmLeadRecord | null {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant) return null;

  const preset = getNichePreset(tenant.nicheId);
  const leads = ensureSuperCrmWorkspaceLeads(tenant);
  const nowIso = new Date().toISOString();
  const digits = normalizeWhatsAppDigits(input.phone);
  const cleanPhone = digits || input.phone.trim();
  const safeStage: LeadStage = isValidSuperCrmStage(input.stage) ? input.stage : 'novo';
  const safeValue =
    typeof input.creditAmount === 'number' && Number.isFinite(input.creditAmount) && input.creditAmount >= 0
      ? Math.min(100_000_000, input.creditAmount)
      : 0;
  const safeTerm =
    typeof input.termMonths === 'number' && Number.isFinite(input.termMonths) && input.termMonths >= 1
      ? Math.min(360, Math.round(input.termMonths))
      : 1;
  const safeTags = Array.isArray(input.tags)
    ? [...new Set(input.tags.map((tag) => tag.trim().slice(0, 32)).filter(Boolean))].slice(0, 12)
    : undefined;

  const newLead: Lead = {
    id: `lead-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: input.name.trim().slice(0, 120),
    phone: cleanPhone.slice(0, 40),
    ...(digits ? { jid: phoneToWhatsAppJid(digits) } : {}),
    category: (input.category?.trim() || preset.categories[0]?.label || 'Geral').slice(0, 80),
    creditAmount: safeValue,
    termMonths: safeTerm,
    stage: safeStage,
    aiPaused: Boolean(input.aiPaused),
    ...(input.assignee?.trim() ? { assignee: input.assignee.trim().slice(0, 80) } : {}),
    ...(safeTags && safeTags.length > 0 ? { tags: safeTags } : {}),
    lastInteraction: nowIso,
    notes: (input.notes ?? '').trim().slice(0, 2000),
    activityLog: [
      {
        id: `act-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        action: 'created',
        summary: 'Lead criado pelo Super Admin (Super CRM Global).',
        actor: 'Super Admin',
        at: nowIso,
      },
    ],
    messages: [],
  };

  leads.unshift(newLead);
  tenant.telemetry.leadsTotal += 1;
  persistTenantsState();
  notifyStoreChanged();
  return buildSuperCrmLeadRecord(tenant, preset.name, newLead);
}

export interface SuperCrmUpdateLeadPatch {
  stage?: LeadStage;
  aiPaused?: boolean;
  assignee?: string;
  notes?: string;
  creditAmount?: number;
  termMonths?: number;
  category?: string;
  tags?: string[];
  name?: string;
  phone?: string;
}

export function updateSuperCrmLead(
  tenantId: string,
  leadId: string,
  patch: SuperCrmUpdateLeadPatch,
): SuperCrmLeadRecord | null {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant) return null;

  const preset = getNichePreset(tenant.nicheId);
  const leads = ensureSuperCrmWorkspaceLeads(tenant);
  const lead = leads.find((item) => item.id === leadId);
  if (!lead) return null;

  const nowIso = new Date().toISOString();
  const changes: string[] = [];

  if (patch.name !== undefined && patch.name.trim()) {
    lead.name = patch.name.trim().slice(0, 120);
    changes.push('nome');
  }
  if (patch.phone !== undefined && patch.phone.trim()) {
    const digits = normalizeWhatsAppDigits(patch.phone);
    lead.phone = (digits || patch.phone.trim()).slice(0, 40);
    if (digits) lead.jid = phoneToWhatsAppJid(digits);
    changes.push('telefone');
  }
  if (patch.category !== undefined && patch.category.trim()) {
    lead.category = patch.category.trim().slice(0, 80);
    changes.push('categoria');
  }
  if (patch.stage !== undefined && isValidSuperCrmStage(patch.stage) && patch.stage !== lead.stage) {
    lead.stage = patch.stage;
    changes.push(`etapa → ${patch.stage}`);
  }
  if (typeof patch.aiPaused === 'boolean' && patch.aiPaused !== lead.aiPaused) {
    lead.aiPaused = patch.aiPaused;
    changes.push(patch.aiPaused ? 'IA pausada' : 'IA reativada');
  }
  if (patch.assignee !== undefined) {
    const nextAssignee = patch.assignee.trim().slice(0, 80);
    lead.assignee = nextAssignee || undefined;
    changes.push('responsável');
  }
  if (patch.notes !== undefined) {
    lead.notes = patch.notes.trim().slice(0, 2000);
    changes.push('notas');
  }
  if (typeof patch.creditAmount === 'number' && Number.isFinite(patch.creditAmount) && patch.creditAmount >= 0) {
    lead.creditAmount = Math.min(100_000_000, patch.creditAmount);
    changes.push('valor');
  }
  if (typeof patch.termMonths === 'number' && Number.isFinite(patch.termMonths) && patch.termMonths >= 1) {
    lead.termMonths = Math.min(360, Math.round(patch.termMonths));
    changes.push('prazo');
  }
  if (Array.isArray(patch.tags)) {
    lead.tags = [...new Set(patch.tags.map((tag) => tag.trim().slice(0, 32)).filter(Boolean))].slice(0, 12);
    changes.push('tags');
  }

  lead.lastInteraction = nowIso;
  if (changes.length > 0) {
    const existingLog = Array.isArray(lead.activityLog) ? lead.activityLog : [];
    const activityAction: 'stage_changed' | 'ai_toggled' | 'updated' =
      patch.stage !== undefined
        ? 'stage_changed'
        : patch.aiPaused !== undefined
          ? 'ai_toggled'
          : 'updated';
    lead.activityLog = [
      {
        id: `act-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        action: activityAction,
        summary: `Super Admin atualizou: ${changes.join(', ')}.`,
        actor: 'Super Admin',
        at: nowIso,
      },
      ...existingLog,
    ].slice(0, 40);
  }

  persistTenantsState();
  notifyStoreChanged();
  return buildSuperCrmLeadRecord(tenant, preset.name, lead);
}

export function deleteSuperCrmLead(tenantId: string, leadId: string): boolean {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant) return false;
  const leads = ensureSuperCrmWorkspaceLeads(tenant);
  const idx = leads.findIndex((item) => item.id === leadId);
  if (idx === -1) return false;
  leads.splice(idx, 1);
  persistTenantsState();
  notifyStoreChanged();
  return true;
}

const MAX_SUPER_CRM_BULK_ITEMS = 200;

export function bulkUpdateSuperCrmLeads(
  payload: SuperCrmBulkActionRequest,
): { affectedCount: number; skippedCount: number } {
  if (!isValidSuperCrmBulkAction(payload.action) || !Array.isArray(payload.items)) {
    return { affectedCount: 0, skippedCount: 0 };
  }

  const deduped = new Map<string, { tenantId: string; leadId: string }>();
  for (const rawItem of payload.items) {
    if (!rawItem || typeof rawItem.tenantId !== 'string' || typeof rawItem.leadId !== 'string') {
      continue;
    }
    const tenantId = rawItem.tenantId.trim();
    const leadId = rawItem.leadId.trim();
    if (!tenantId || !leadId || tenantId.length > 128 || leadId.length > 128) continue;
    deduped.set(buildSuperCrmLeadKey(tenantId, leadId), { tenantId, leadId });
    if (deduped.size >= MAX_SUPER_CRM_BULK_ITEMS) break;
  }

  if (deduped.size === 0) {
    return { affectedCount: 0, skippedCount: 0 };
  }

  const nowIso = new Date().toISOString();
  const tenantById = new Map(store.tenants.map((t) => [t.id, t]));
  const cleanAssignee = typeof payload.assignee === 'string' ? payload.assignee.trim().slice(0, 80) : '';
  const cleanTag = typeof payload.tag === 'string' ? payload.tag.trim().slice(0, 32) : '';

  let affectedCount = 0;
  let skippedCount = 0;

  for (const { tenantId, leadId } of deduped.values()) {
    const tenant = tenantById.get(tenantId);
    if (!tenant) {
      skippedCount += 1;
      continue;
    }
    const leads = ensureSuperCrmWorkspaceLeads(tenant);
    const idx = leads.findIndex((item) => item.id === leadId);
    if (idx === -1) {
      skippedCount += 1;
      continue;
    }

    const lead = leads[idx];
    let changed = false;
    let summary = '';
    let activityAction: 'stage_changed' | 'ai_toggled' | 'updated' = 'updated';

    switch (payload.action) {
      case 'move_stage': {
        if (!isValidSuperCrmStage(payload.stage)) {
          skippedCount += 1;
          continue;
        }
        if (lead.stage !== payload.stage) {
          lead.stage = payload.stage;
          activityAction = 'stage_changed';
          summary = `Super Admin (em lote): etapa → ${payload.stage}.`;
          changed = true;
        }
        break;
      }
      case 'pause_ai': {
        if (!lead.aiPaused) {
          lead.aiPaused = true;
          activityAction = 'ai_toggled';
          summary = 'Super Admin (em lote): IA pausada.';
          changed = true;
        }
        break;
      }
      case 'resume_ai': {
        if (lead.aiPaused) {
          lead.aiPaused = false;
          activityAction = 'ai_toggled';
          summary = 'Super Admin (em lote): IA reativada.';
          changed = true;
        }
        break;
      }
      case 'assign': {
        const nextAssignee = cleanAssignee || undefined;
        if (lead.assignee !== nextAssignee) {
          lead.assignee = nextAssignee;
          summary = nextAssignee
            ? `Super Admin (em lote): responsável → ${nextAssignee}.`
            : 'Super Admin (em lote): responsável removido.';
          changed = true;
        }
        break;
      }
      case 'add_tag': {
        if (!cleanTag) {
          skippedCount += 1;
          continue;
        }
        const existingTags = Array.isArray(lead.tags) ? lead.tags : [];
        const hasTag = existingTags.some((t) => t.trim().toLowerCase() === cleanTag.toLowerCase());
        if (!hasTag) {
          lead.tags = [...existingTags, cleanTag].slice(0, 12);
          summary = `Super Admin (em lote): tag "${cleanTag}" adicionada.`;
          changed = true;
        }
        break;
      }
      case 'delete': {
        leads.splice(idx, 1);
        affectedCount += 1;
        continue;
      }
      default: {
        skippedCount += 1;
        continue;
      }
    }

    if (changed) {
      lead.lastInteraction = nowIso;
      const existingLog = Array.isArray(lead.activityLog) ? lead.activityLog : [];
      lead.activityLog = [
        {
          id: `act-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          action: activityAction,
          summary,
          actor: 'Super Admin',
          at: nowIso,
        },
        ...existingLog,
      ].slice(0, 40);
      affectedCount += 1;
    } else {
      skippedCount += 1;
    }
  }

  if (affectedCount > 0) {
    persistTenantsState();
    notifyStoreChanged();
  }

  return { affectedCount, skippedCount };
}

// --- Super Admin Intent Audiences for New Niches ---

export interface SaveSuperCrmAudienceInput {
  name: string;
  description?: string;
  targetNicheName: string;
  baseNicheId?: string;
  recommendedOffer?: string;
  recommendedPrompt?: string;
  sourceSuggestionKey?: string;
  filters: Partial<IntentAudienceFilters>;
}

const VALID_AUDIENCE_NICHE_IDS = new Set<string>([
  'ecommerce',
  'clinica',
  'imobiliaria',
  'automotivo',
  'advocacia',
  'estetica',
  'energia_solar',
  'delivery',
  'educacao',
  'consorcio',
]);

function normalizeAudienceFilters(raw: Partial<IntentAudienceFilters> | undefined): IntentAudienceFilters {
  const intentIds = Array.isArray(raw?.intentIds)
    ? [...new Set(raw.intentIds.filter(isValidIntentSignalId))]
    : [];
  const temperatures = Array.isArray(raw?.temperatures)
    ? [...new Set(raw.temperatures.filter(isValidLeadTemperature))]
    : [];
  const minScoreRaw = typeof raw?.minScore === 'number' ? raw.minScore : Number(raw?.minScore);
  const minScore = Number.isFinite(minScoreRaw)
    ? Math.max(0, Math.min(100, Math.round(minScoreRaw)))
    : 0;
  const minValRaw = raw?.minValueBRL !== null && raw?.minValueBRL !== undefined ? Number(raw.minValueBRL) : Number.NaN;
  const maxValRaw = raw?.maxValueBRL !== null && raw?.maxValueBRL !== undefined ? Number(raw.maxValueBRL) : Number.NaN;

  return {
    intentIds,
    temperatures,
    minScore,
    minValueBRL: Number.isFinite(minValRaw) && minValRaw >= 0 ? Math.min(100_000_000, minValRaw) : null,
    maxValueBRL: Number.isFinite(maxValRaw) && maxValRaw >= 0 ? Math.min(100_000_000, maxValRaw) : null,
    sourceNicheIds: Array.isArray(raw?.sourceNicheIds)
      ? [...new Set(raw.sourceNicheIds.map((v) => String(v).trim()).filter(Boolean))].slice(0, 20)
      : [],
    sourceTenantIds: Array.isArray(raw?.sourceTenantIds)
      ? [...new Set(raw.sourceTenantIds.map((v) => String(v).trim()).filter(Boolean))].slice(0, 50)
      : [],
    customKeywords: Array.isArray(raw?.customKeywords)
      ? [...new Set(raw.customKeywords.map((v) => String(v).trim().slice(0, 40)).filter(Boolean))].slice(0, 20)
      : [],
    matchMode: raw?.matchMode === 'all' ? 'all' : 'any',
  };
}

function resolveBaseNicheId(value: unknown): NicheId {
  if (typeof value === 'string' && VALID_AUDIENCE_NICHE_IDS.has(value)) {
    return value as NicheId;
  }
  return 'ecommerce';
}

export function getSuperCrmIntentDiscovery(): IntentAudienceDiscoveryResponse {
  const { leads } = listSuperCrmLeads();
  return discoverIntentAudiences(leads, store.intentAudiences);
}

export function createSuperCrmAudience(
  input: SaveSuperCrmAudienceInput,
): IntentAudienceRecord {
  const { leads } = listSuperCrmLeads();
  const profiles = leads.map((rec) => analyzeLeadIntentProfile(rec));
  const filters = normalizeAudienceFilters(input.filters);
  const evaluated = evaluateIntentAudience(leads, profiles, filters);
  const nowIso = new Date().toISOString();
  const targetNicheName = input.targetNicheName.trim().slice(0, 100);
  const record: IntentAudienceRecord = {
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: input.name.trim().slice(0, 120),
    description: (input.description ?? '').trim().slice(0, 400),
    targetNicheName,
    targetNicheSlug: slugifyNicheName(targetNicheName),
    baseNicheId: resolveBaseNicheId(input.baseNicheId),
    recommendedOffer: (input.recommendedOffer ?? '').trim().slice(0, 400),
    recommendedPrompt: (input.recommendedPrompt ?? '').trim().slice(0, 1600),
    ...(input.sourceSuggestionKey ? { sourceSuggestionKey: input.sourceSuggestionKey.trim().slice(0, 80) } : {}),
    filters,
    metrics: evaluated.metrics,
    members: evaluated.members,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  store.intentAudiences.unshift(record);
  if (store.intentAudiences.length > 100) {
    store.intentAudiences = store.intentAudiences.slice(0, 100);
  }
  persistTenantsState();
  notifyStoreChanged();
  return record;
}

export function updateSuperCrmAudience(
  audienceId: string,
  patch: Partial<SaveSuperCrmAudienceInput> & { recompute?: boolean },
): IntentAudienceRecord | null {
  const idx = store.intentAudiences.findIndex((item) => item.id === audienceId);
  if (idx === -1) return null;
  const existing = store.intentAudiences[idx];
  const nextFilters = patch.filters ? normalizeAudienceFilters(patch.filters) : existing.filters;
  const shouldRecompute = Boolean(patch.recompute || patch.filters);
  let members = existing.members;
  let metrics = existing.metrics;

  if (shouldRecompute) {
    const { leads } = listSuperCrmLeads();
    const profiles = leads.map((rec) => analyzeLeadIntentProfile(rec));
    const evaluated = evaluateIntentAudience(leads, profiles, nextFilters);
    members = evaluated.members;
    metrics = evaluated.metrics;
  }

  const nextTargetNicheName =
    patch.targetNicheName !== undefined && patch.targetNicheName.trim()
      ? patch.targetNicheName.trim().slice(0, 100)
      : existing.targetNicheName;

  const updated: IntentAudienceRecord = {
    ...existing,
    name: patch.name !== undefined && patch.name.trim() ? patch.name.trim().slice(0, 120) : existing.name,
    description:
      patch.description !== undefined ? patch.description.trim().slice(0, 400) : existing.description,
    targetNicheName: nextTargetNicheName,
    targetNicheSlug: slugifyNicheName(nextTargetNicheName),
    baseNicheId: patch.baseNicheId !== undefined ? resolveBaseNicheId(patch.baseNicheId) : existing.baseNicheId,
    recommendedOffer:
      patch.recommendedOffer !== undefined
        ? patch.recommendedOffer.trim().slice(0, 400)
        : existing.recommendedOffer,
    recommendedPrompt:
      patch.recommendedPrompt !== undefined
        ? patch.recommendedPrompt.trim().slice(0, 1600)
        : existing.recommendedPrompt,
    filters: nextFilters,
    members,
    metrics,
    updatedAt: new Date().toISOString(),
  };

  store.intentAudiences[idx] = updated;
  persistTenantsState();
  notifyStoreChanged();
  return updated;
}

export function deleteSuperCrmAudience(audienceId: string): boolean {
  const idx = store.intentAudiences.findIndex((item) => item.id === audienceId);
  if (idx === -1) return false;
  store.intentAudiences.splice(idx, 1);
  persistTenantsState();
  notifyStoreChanged();
  return true;
}

export function tagSuperCrmAudienceLeads(
  audienceId: string,
  rawTag?: string,
): { affectedCount: number; skippedCount: number; tag: string } | null {
  const audience = store.intentAudiences.find((item) => item.id === audienceId);
  if (!audience) return null;
  const tag = (rawTag?.trim() || audience.targetNicheSlug).slice(0, 32);
  if (!tag) return { affectedCount: 0, skippedCount: 0, tag: '' };

  const { leads } = listSuperCrmLeads();
  const profiles = leads.map((rec) => analyzeLeadIntentProfile(rec));
  const evaluated = evaluateIntentAudience(leads, profiles, audience.filters);
  const targetMembers = evaluated.members.length > 0 ? evaluated.members : audience.members;
  if (targetMembers.length === 0) {
    return { affectedCount: 0, skippedCount: 0, tag };
  }

  const bulkResult = bulkUpdateSuperCrmLeads({
    items: targetMembers.map((m) => ({ tenantId: m.tenantId, leadId: m.leadId })),
    action: 'add_tag',
    tag,
  });
  return { ...bulkResult, tag };
}

const VALID_AD_CAMPAIGN_STATUSES = new Set<AdCampaignStatus>([
  'rascunho',
  'exportada_csv',
  'enviada_meta',
  'enviada_google',
  'pausada',
  'arquivada',
]);

function computeMetricsFromMembers(
  members: SuperCrmAdCampaignRecord['audienceMembers'],
): SuperCrmAdCampaignRecord['audienceMetrics'] {
  const hotCount = members.filter((m) => m.temperature === 'quente').length;
  const warmCount = members.filter((m) => m.temperature === 'morno').length;
  const coldCount = members.filter((m) => m.temperature === 'frio').length;
  const totalValueBRL = members.reduce(
    (sum, m) => sum + (Number.isFinite(m.dealValueBRL) ? m.dealValueBRL : 0),
    0,
  );
  const avgScore =
    members.length > 0
      ? Math.round(members.reduce((sum, m) => sum + (Number(m.score) || 0), 0) / members.length)
      : 0;
  const distinctTenantsCount = new Set(members.map((m) => m.tenantId)).size;
  return {
    leadCount: members.length,
    distinctTenantsCount,
    hotCount,
    warmCount,
    coldCount,
    totalValueBRL,
    avgScore,
    waitingCount: 0,
  };
}

export function listSuperCrmAdCampaigns(): SuperCrmAdCampaignRecord[] {
  return [...store.superCrmAdCampaigns];
}

export function getSuperCrmAdCampaignById(campaignId: string): SuperCrmAdCampaignRecord | null {
  return store.superCrmAdCampaigns.find((c) => c.id === campaignId) ?? null;
}

export function createSuperCrmAdCampaign(input: {
  draft: AdCampaignDraft;
  status?: AdCampaignStatus;
  audienceMembers?: SuperCrmAdCampaignRecord['audienceMembers'];
  audienceMetrics?: SuperCrmAdCampaignRecord['audienceMetrics'];
}): SuperCrmAdCampaignRecord | null {
  const cleanDraft = sanitizeAdCampaignDraft(input.draft);
  if (!cleanDraft) return null;

  let members = Array.isArray(input.audienceMembers) ? input.audienceMembers.slice(0, 500) : [];
  if (members.length === 0 && cleanDraft.audienceId) {
    const linked = store.intentAudiences.find((a) => a.id === cleanDraft.audienceId);
    if (linked) {
      members = linked.members.slice(0, 500);
    }
  }
  const metrics = input.audienceMetrics ?? computeMetricsFromMembers(members);
  const nowIso = new Date().toISOString();
  const status: AdCampaignStatus =
    input.status && VALID_AD_CAMPAIGN_STATUSES.has(input.status) ? input.status : 'rascunho';

  const record: SuperCrmAdCampaignRecord = {
    id: `adcamp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    status,
    draft: cleanDraft,
    audienceMembers: members,
    audienceMetrics: metrics,
    exports: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  store.superCrmAdCampaigns.unshift(record);
  if (store.superCrmAdCampaigns.length > 150) {
    store.superCrmAdCampaigns = store.superCrmAdCampaigns.slice(0, 150);
  }
  persistTenantsState();
  notifyStoreChanged();
  return record;
}

export function updateSuperCrmAdCampaign(
  campaignId: string,
  patch: {
    draft?: AdCampaignDraft;
    status?: AdCampaignStatus;
    audienceMembers?: SuperCrmAdCampaignRecord['audienceMembers'];
    audienceMetrics?: SuperCrmAdCampaignRecord['audienceMetrics'];
  },
): SuperCrmAdCampaignRecord | null {
  const idx = store.superCrmAdCampaigns.findIndex((c) => c.id === campaignId);
  if (idx === -1) return null;
  const existing = store.superCrmAdCampaigns[idx];
  const nextDraft = patch.draft ? sanitizeAdCampaignDraft(patch.draft) : existing.draft;
  if (!nextDraft) return null;

  const nextStatus: AdCampaignStatus =
    patch.status && VALID_AD_CAMPAIGN_STATUSES.has(patch.status) ? patch.status : existing.status;
  const nextMembers = Array.isArray(patch.audienceMembers)
    ? patch.audienceMembers.slice(0, 500)
    : existing.audienceMembers;
  const nextMetrics =
    patch.audienceMetrics ??
    (Array.isArray(patch.audienceMembers)
      ? computeMetricsFromMembers(nextMembers)
      : existing.audienceMetrics);

  const updated: SuperCrmAdCampaignRecord = {
    ...existing,
    status: nextStatus,
    draft: nextDraft,
    audienceMembers: nextMembers,
    audienceMetrics: nextMetrics,
    updatedAt: new Date().toISOString(),
  };

  store.superCrmAdCampaigns[idx] = updated;
  persistTenantsState();
  notifyStoreChanged();
  return updated;
}

export function duplicateSuperCrmAdCampaign(campaignId: string): SuperCrmAdCampaignRecord | null {
  const existing = store.superCrmAdCampaigns.find((c) => c.id === campaignId);
  if (!existing) return null;
  const nowIso = new Date().toISOString();
  const clonedDraft: AdCampaignDraft = {
    ...existing.draft,
    campaignName: `${existing.draft.campaignName} (Cópia)`.slice(0, 100),
    creativeVariants: existing.draft.creativeVariants?.map((v) => ({ ...v })),
    targeting: existing.draft.targeting
      ? {
          ...existing.draft.targeting,
          placements: [...existing.draft.targeting.placements],
          locations: [...existing.draft.targeting.locations],
          languages: [...existing.draft.targeting.languages],
        }
      : undefined,
    schedule: existing.draft.schedule ? { ...existing.draft.schedule } : undefined,
    sitelinks: existing.draft.sitelinks?.map((s) => ({ ...s })),
    customUtm: existing.draft.customUtm ? { ...existing.draft.customUtm } : undefined,
  };
  const copy: SuperCrmAdCampaignRecord = {
    id: `adcamp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    status: 'rascunho',
    draft: clonedDraft,
    audienceMembers: existing.audienceMembers.slice(0, 500),
    audienceMetrics: { ...existing.audienceMetrics },
    exports: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  store.superCrmAdCampaigns.unshift(copy);
  if (store.superCrmAdCampaigns.length > 150) {
    store.superCrmAdCampaigns = store.superCrmAdCampaigns.slice(0, 150);
  }
  persistTenantsState();
  notifyStoreChanged();
  return copy;
}

export function recordSuperCrmAdCampaignExport(
  campaignId: string,
  entry: Omit<AdExportLogEntry, 'id' | 'at'>,
): SuperCrmAdCampaignRecord | null {
  const idx = store.superCrmAdCampaigns.findIndex((c) => c.id === campaignId);
  if (idx === -1) return null;
  const existing = store.superCrmAdCampaigns[idx];
  const logItem: AdExportLogEntry = {
    id: `exp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    at: new Date().toISOString(),
    platform: entry.platform,
    mode: entry.mode,
    ...(entry.externalCampaignId ? { externalCampaignId: entry.externalCampaignId.slice(0, 120) } : {}),
    ...(entry.detail ? { detail: entry.detail.slice(0, 240) } : {}),
  };

  let nextStatus: AdCampaignStatus = existing.status;
  if (entry.mode === 'api_created') {
    nextStatus = entry.platform === 'meta_ads' ? 'enviada_meta' : 'enviada_google';
  } else if (entry.mode === 'csv_download' && existing.status === 'rascunho') {
    nextStatus = 'exportada_csv';
  }

  const updated: SuperCrmAdCampaignRecord = {
    ...existing,
    status: nextStatus,
    exports: [logItem, ...existing.exports].slice(0, 40),
    updatedAt: logItem.at,
  };
  store.superCrmAdCampaigns[idx] = updated;
  persistTenantsState();
  notifyStoreChanged();
  return updated;
}

export function deleteSuperCrmAdCampaign(campaignId: string): boolean {
  const idx = store.superCrmAdCampaigns.findIndex((c) => c.id === campaignId);
  if (idx === -1) return false;
  store.superCrmAdCampaigns.splice(idx, 1);
  persistTenantsState();
  notifyStoreChanged();
  return true;
}

export function getUiDisplayConfig(): UiDisplayConfig {
  return store.uiDisplayConfig;
}

export function updateUiDisplayConfig(raw: unknown, updatedBy: string): UiDisplayConfig {
  const next = sanitizeUiDisplayConfig(raw, updatedBy);
  next.updatedAt = new Date().toISOString();
  next.updatedBy = updatedBy.trim().slice(0, 120) || 'superadmin';
  store.uiDisplayConfig = next;
  persistTenantsState();
  notifyStoreChanged();
  return next;
}

export function resetUiDisplayConfig(updatedBy: string): UiDisplayConfig {
  const next: UiDisplayConfig = {
    ...DEFAULT_UI_DISPLAY_CONFIG,
    navGroupOrder: [...DEFAULT_UI_DISPLAY_CONFIG.navGroupOrder],
    itemOrderByGroup: {},
    hiddenNavItems: [],
    updatedAt: new Date().toISOString(),
    updatedBy: updatedBy.trim().slice(0, 120) || 'superadmin',
  };
  store.uiDisplayConfig = next;
  persistTenantsState();
  notifyStoreChanged();
  return next;
}

export function getActiveTenantGoogleSetup(): TenantGoogleSetupRecord | null {
  return getActiveTenant().googleInitialSetup ?? null;
}

export function updateActiveTenantGoogleSetup(raw: unknown): TenantGoogleSetupRecord {
  const activeTenant = getActiveTenant();
  const sanitized = sanitizeTenantGoogleSetupRecord(raw);
  sanitized.updatedAt = new Date().toISOString();
  activeTenant.googleInitialSetup = sanitized;
  persistTenantsState();
  notifyStoreChanged();
  return sanitized;
}

// Strictly server-side in-memory secret vault for tenant GA4 API Secret & Meta CAPI Token (never serialized in API responses)
const tenantTrackingSecretsVault = new Map<string, TenantTrackingSecrets>();

export function getActiveTenantTracking(): TenantTrackingPublicConfig {
  const activeTenant = getActiveTenant();
  return activeTenant.trackingConfig ?? createDefaultTenantTrackingConfig();
}

export function updateTenantTrackingById(
  tenantId: string,
  raw: unknown,
):
  | { ok: true; tracking: TenantTrackingPublicConfig }
  | { ok: false; error: string; statusCode?: number } {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant) {
    return { ok: false, error: 'Tenant não encontrado.', statusCode: 404 };
  }
  const existingSecrets = tenantTrackingSecretsVault.get(tenant.id) ?? null;
  const res = sanitizeTenantTrackingUpdate(raw, tenant.trackingConfig ?? null, existingSecrets);
  if (!res.ok) return { ok: false, error: res.error, statusCode: 400 };

  tenantTrackingSecretsVault.set(tenant.id, res.secrets);
  tenant.trackingConfig = res.publicConfig;
  persistTenantsState();
  notifyStoreChanged();
  return { ok: true, tracking: res.publicConfig };
}

export function updateActiveTenantTracking(
  raw: unknown,
): { ok: true; tracking: TenantTrackingPublicConfig } | { ok: false; error: string } {
  const activeTenant = getActiveTenant();
  return updateTenantTrackingById(activeTenant.id, raw);
}

export function getTenantRetargetingBlueprintById(
  tenantId: string,
): TenantRetargetingBlueprint | null {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant) return null;
  return buildTenantRetargetingAudiences(tenant);
}

export function getActiveTenantGa4DispatchTarget(): {
  tenantId: string;
  companyName: string;
  measurementId: string;
  apiSecret: string | null;
  enabled: boolean;
} {
  const activeTenant = getActiveTenant();
  const cfg = activeTenant.trackingConfig ?? createDefaultTenantTrackingConfig();
  const secrets = tenantTrackingSecretsVault.get(activeTenant.id);
  return {
    tenantId: activeTenant.id,
    companyName: activeTenant.companyName,
    measurementId: cfg.ga4.measurementId,
    apiSecret: secrets?.ga4ApiSecret ?? null,
    enabled: Boolean(cfg.ga4.enabled && cfg.ga4.measurementId),
  };
}

export function buildActiveTenantGa4MpPayload(event: SanitizedTrackingEventInput) {
  const activeTenant = getActiveTenant();
  return buildGa4MeasurementProtocolPayload(event, activeTenant.id);
}

export function recordActiveTenantTrackingEvent(
  rawPayload: unknown,
  opts?: { deliveredToGa4Mp?: boolean },
):
  | { ok: true; tracking: TenantTrackingPublicConfig; event: SanitizedTrackingEventInput }
  | { ok: false; error: string } {
  const normalizedInput =
    typeof rawPayload === 'string' ? { eventName: rawPayload } : rawPayload;
  const parsed = sanitizeTrackingEventPayload(normalizedInput);
  if (!parsed.ok) return parsed;

  const activeTenant = getActiveTenant();
  const next = applyTrackingEventToConfig(activeTenant.trackingConfig ?? null, parsed.event, {
    tenantId: activeTenant.id,
    companyName: activeTenant.companyName,
    eventId: `tev_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    deliveredToGa4Mp: Boolean(opts?.deliveredToGa4Mp),
  });
  activeTenant.trackingConfig = next;
  persistTenantsState();
  notifyStoreChanged();
  return { ok: true, tracking: next, event: parsed.event };
}

export function getSuperCrmTrackingSnapshot(): SuperCrmTrackingSnapshot {
  return buildSuperCrmTrackingSnapshot(store.tenants);
}







