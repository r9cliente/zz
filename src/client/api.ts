import { auth } from './firebase';
import type {
  BotSettings,
  Invoice,
  InvoiceStatus,
  Lead,
  LeadStage,
  MessageMediaType,
  TtsVoiceName,
  TtsVoiceTone,
  WhatsAppSession,
} from '../shared/consortium';
import type { NichePreset } from '../shared/niches';
import type {
  TemplateCategory,
  TemplateTone,
  WhatsAppMessageTemplate,
} from '../shared/messageTemplates';
import type {
  FleetTelemetrySummary,
  LicenseStatus,
  LicenseValidationResult,
  PlanId,
  TelemetryEvent,
  TenantRecord,
} from '../shared/tenants';
import type {
  AiKeyRole,
  AiProviderId,
  AiProviderSpec,
  TenantAiKeyPublic,
} from '../shared/aiProviders';
import type {
  TenantWebhookPublic,
  WebhookDeliveryRecord,
  WebhookEventSpec,
  WebhookEventType,
  WebhookHeaderEntry,
  WebhookSystemPreset,
  WebhookSystemPresetId,
} from '../shared/webhooks';
import type {
  BillingGatewayId,
  BillingTransactionRecord,
  CommissionRecord,
  CommissionStatus,
  ExternalGatewayId,
  GatewayConfigPublic,
  MrrAnalyticsSummary,
  PartnerAffiliateRecord,
  PartnerStatus,
  TransactionStatus,
} from '../shared/billing';
import type { SupabasePublicConfig } from '../shared/tenantInstaller';
import type {
  CatalogAnalyticsSummary,
  CatalogProduct,
  CatalogRankingStrategySpec,
  CatalogSalesConfig,
  RankedCatalogProduct,
} from '../shared/catalog';
import type {
  PixWebhookConfig,
  PixWebhookLogRecord,
  PixWebhookProviderId,
  PixWebhookProviderSpec,
  PixWebhookSummary,
} from '../shared/pixWebhook';
import type {
  BackorderApprovalRequest,
  BackorderDecisionAction,
  ExternalStockConnectorConfig,
  ExternalStockItemSnapshot,
  ExternalStockLookupResult,
} from '../shared/externalStockApi';
import type {
  TenantKnowledgeBase,
  TenantKnowledgeInput,
} from '../shared/tenantKnowledge';
import type {
  AgentSandboxResult,
  CalendarMeetingRecord,
  FollowUpHistoryItem,
  TenantPlatformConfig,
} from '../shared/agentPlatform';
import type {
  BroadcastCampaign,
  BroadcastCampaignStatus,
} from '../shared/broadcastCampaigns';
import type {
  FleetDiagnosticsReport,
  SuperAdminAiAction,
  SuperAdminAiConfig,
  SuperAdminAutonomyMode,
  SuperAdminBriefing,
  SuperAdminMandateId,
} from '../shared/superAdminAi';
import type { SiteAnalyticsSummary } from '../shared/siteAnalytics';
import type { LgpdBannerConfig } from '../shared/lgpdBanner';
import type {
  AffiliateLicenseStatus,
  AffiliateMasterLicense,
  AffiliateSubLicense,
  DeployEnvironment,
  DeploymentRecord,
  FleetUpdatePolicy,
  GitHubCommitSummary,
  SiteContentSpec,
  SiteVersionRecord,
  StudioTelemetryOverview,
  SuperAdminStudioState,
  VpsBlueprintRecord,
  VpsMaintenanceWindow,
  VpsProviderId,
  VpsSetupRole,
  VpsUpdateChannel,
} from '../shared/superAdminStudio';
import type {
  BotCommandLogEntry,
  WhatsAppBotModeConfig,
  WhatsAppBotModeUpdateInput,
} from '../shared/whatsappBotMode';
import type {
  AgentCreatorProvisionMeta,
  SuperAdminTenantNotification,
} from '../shared/adminNotifications';

export interface NicheCatalogItem extends Omit<NichePreset, 'seedLeads' | 'seedInvoices'> {
  seedLeadCount: number;
  seedInvoiceCount: number;
}

export interface AppStateResponse {
  leads: Lead[];
  invoices: Invoice[];
  sessions: WhatsAppSession[];
  settings: BotSettings;
  activeNiche: NichePreset;
  activeTenant: TenantRecord;
  whatsappBotMode: WhatsAppBotModeConfig;
  platformConfig: TenantPlatformConfig;
  activeTenantAiKeys: TenantAiKeyPublic[];
  activeLicenseValidation: LicenseValidationResult;
  tenants: TenantRecord[];
  telemetrySummary: FleetTelemetrySummary;
  telemetryEvents: TelemetryEvent[];
  adminAuthorized: boolean;
  mrrAnalytics: MrrAnalyticsSummary | null;
  billingTransactions: BillingTransactionRecord[];
  gateways: GatewayConfigPublic[];
  partners: PartnerAffiliateRecord[];
  commissions: CommissionRecord[];
  superAdminAi: SuperAdminAiConfig | null;
  superAdminDiagnostics: FleetDiagnosticsReport | null;
  superAdminNotifications: SuperAdminTenantNotification[];
  siteAnalyticsSummary: SiteAnalyticsSummary | null;
  lgpdBannerConfig: LgpdBannerConfig;
  superAdminStudio: SuperAdminStudioState | null;
  studioOverview: StudioTelemetryOverview | null;
  supabaseConfig: SupabasePublicConfig;
  isWhatsAppBusinessActive: boolean;
  businessAccountSource: 'live_baileys' | 'configured_session' | 'none';
  businessProfileName: string;
  catalogItems: RankedCatalogProduct[];
  catalogConfig: CatalogSalesConfig;
  catalogSummary: CatalogAnalyticsSummary;
  catalogStrategies: CatalogRankingStrategySpec[];
  pixWebhookConfig: PixWebhookConfig;
  pixWebhookLogs: PixWebhookLogRecord[];
  pixWebhookSummary: PixWebhookSummary;
  pixWebhookProviders: PixWebhookProviderSpec[];
  aiProviders: AiProviderSpec[];
  webhookEvents: WebhookEventSpec[];
  webhookPresets: WebhookSystemPreset[];
  vaultPersistent: boolean;
  niches: NicheCatalogItem[];
  geminiConfigured: boolean;
  whatsappConnected: boolean;
}

async function getAuthHeaders(extra?: Record<string, string>): Promise<Record<string, string>> {
  const headers: Record<string, string> = { ...(extra ?? {}) };
  try {
    const user = auth.currentUser;
    if (user) {
      const token = await user.getIdToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }
  } catch {
    // proceed without auth header if token unavailable
  }
  return headers;
}

async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const existingHeaders =
    init.headers && !(init.headers instanceof Headers) && !Array.isArray(init.headers)
      ? (init.headers as Record<string, string>)
      : {};
  const headers = await getAuthHeaders(existingHeaders);
  return fetch(input, { ...init, headers });
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Erro HTTP ${res.status}`);
  }
  return data;
}

export async function fetchAppState(): Promise<AppStateResponse> {
  const res = await authFetch('/api/state');
  return parseJson<AppStateResponse>(res);
}

export async function fetchAdminOverviewApi(): Promise<AppStateResponse> {
  const res = await authFetch('/api/admin/overview');
  return parseJson<AppStateResponse>(res);
}

export async function applyNiche(payload: {
  nicheId: string;
  loadDemoData: boolean;
  companyName?: string;
}): Promise<AppStateResponse> {
  const res = await authFetch('/api/niche/apply', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<AppStateResponse>(res);
}

export async function provisionTenantApi(payload: {
  companyName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  nicheId: string;
  planId: PlanId;
  partnerCode?: string;
  activateImmediately?: boolean;
  companyProfile?: TenantKnowledgeInput;
  runInitialScan?: boolean;
  whatsappBotMode?: WhatsAppBotModeUpdateInput;
  agentCreator?: AgentCreatorProvisionMeta;
}): Promise<{ tenant: TenantRecord; validation: LicenseValidationResult; state: AppStateResponse }> {
  const res = await authFetch('/api/tenants/provision', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{ tenant: TenantRecord; validation: LicenseValidationResult; state: AppStateResponse }>(res);
}

export async function markAdminNotificationsReadApi(
  id?: string,
): Promise<{ superAdminNotifications: SuperAdminTenantNotification[]; state: AppStateResponse }> {
  const res = await authFetch('/api/admin/notifications/read', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(id ? { id } : {}),
  });
  return parseJson<{ superAdminNotifications: SuperAdminTenantNotification[]; state: AppStateResponse }>(res);
}

export async function dismissAdminNotificationApi(
  id: string,
): Promise<{ superAdminNotifications: SuperAdminTenantNotification[]; state: AppStateResponse }> {
  const res = await authFetch(`/api/admin/notifications/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return parseJson<{ superAdminNotifications: SuperAdminTenantNotification[]; state: AppStateResponse }>(res);
}

export async function updateTenantKnowledgeApi(
  tenantId: string,
  profile: TenantKnowledgeInput,
): Promise<{ knowledgeBase: TenantKnowledgeBase; tenant: TenantRecord; state: AppStateResponse }> {
  const res = await authFetch(`/api/tenants/${tenantId}/knowledge`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profile }),
  });
  return parseJson<{ knowledgeBase: TenantKnowledgeBase; tenant: TenantRecord; state: AppStateResponse }>(res);
}

export async function scanTenantKnowledgeApi(
  tenantId: string,
  profile?: TenantKnowledgeInput,
): Promise<{ knowledgeBase: TenantKnowledgeBase; tenant: TenantRecord; state: AppStateResponse }> {
  const res = await authFetch(`/api/tenants/${tenantId}/knowledge/scan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile ? { profile } : {}),
  });
  return parseJson<{ knowledgeBase: TenantKnowledgeBase; tenant: TenantRecord; state: AppStateResponse }>(res);
}

export async function activateTenantApi(
  tenantId: string,
): Promise<{ tenant: TenantRecord; validation: LicenseValidationResult; state: AppStateResponse }> {
  const res = await authFetch(`/api/tenants/${encodeURIComponent(tenantId)}/activate`, {
    method: 'POST',
  });
  return parseJson<{ tenant: TenantRecord; validation: LicenseValidationResult; state: AppStateResponse }>(res);
}

export async function updateTenantLicenseApi(
  tenantId: string,
  patch: {
    planId?: PlanId;
    status?: LicenseStatus;
    renewDays?: number;
    graceHours?: number;
    regenerateKey?: boolean;
  },
): Promise<{ tenant: TenantRecord; validation: LicenseValidationResult; state: AppStateResponse }> {
  const res = await authFetch(`/api/tenants/${encodeURIComponent(tenantId)}/license`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson<{ tenant: TenantRecord; validation: LicenseValidationResult; state: AppStateResponse }>(res);
}

export async function deleteTenantApi(
  tenantId: string,
): Promise<{ deleted: boolean; state: AppStateResponse }> {
  const res = await authFetch(`/api/tenants/${encodeURIComponent(tenantId)}`, {
    method: 'DELETE',
  });
  return parseJson<{ deleted: boolean; state: AppStateResponse }>(res);
}

export async function validateLicenseKeyApi(
  licenseKey: string,
): Promise<{ found: boolean; tenant: TenantRecord | null; validation: LicenseValidationResult }> {
  const res = await authFetch('/api/licenses/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ licenseKey }),
  });
  return parseJson<{ found: boolean; tenant: TenantRecord | null; validation: LicenseValidationResult }>(res);
}

export async function sendTenantHeartbeatApi(payload: {
  tenantId: string;
  latencyMs?: number;
  activeSessions?: number;
}): Promise<{ ok: boolean; tenant: TenantRecord; state: AppStateResponse }> {
  const res = await authFetch('/api/telemetry/heartbeat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{ ok: boolean; tenant: TenantRecord; state: AppStateResponse }>(res);
}

export async function updateGatewayConfigApi(
  gatewayId: ExternalGatewayId,
  patch: Partial<{
    enabled: boolean;
    mode: 'test' | 'live';
    acceptPix: boolean;
    acceptCard: boolean;
    acceptBoleto: boolean;
    autoRenewLicenses: boolean;
    planPriceIds: Partial<Record<Exclude<PlanId, 'trial'>, string>>;
  }>,
): Promise<{ gateway: GatewayConfigPublic; state: AppStateResponse }> {
  const res = await authFetch(`/api/admin/billing/gateways/${encodeURIComponent(gatewayId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson<{ gateway: GatewayConfigPublic; state: AppStateResponse }>(res);
}

export async function createGatewayCheckoutApi(payload: {
  gateway: ExternalGatewayId;
  tenantId: string;
  planId: Exclude<PlanId, 'trial'>;
}): Promise<{
  provider: ExternalGatewayId;
  checkoutUrl: string;
  sessionId: string;
  liveGatewayUsed: boolean;
  message: string;
}> {
  const res = await authFetch('/api/admin/billing/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{
    provider: ExternalGatewayId;
    checkoutUrl: string;
    sessionId: string;
    liveGatewayUsed: boolean;
    message: string;
  }>(res);
}

export async function recordBillingTransactionApi(payload: {
  tenantId: string;
  planId: PlanId;
  gateway: BillingGatewayId;
  grossAmountBRL: number;
  status?: TransactionStatus;
  partnerId?: string;
  partnerCode?: string;
  billingCycleDays?: number;
  externalRef?: string;
  note?: string;
  renewLicense?: boolean;
}): Promise<{
  transaction: BillingTransactionRecord;
  commission: CommissionRecord | null;
  tenant: TenantRecord;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/admin/billing/transactions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{
    transaction: BillingTransactionRecord;
    commission: CommissionRecord | null;
    tenant: TenantRecord;
    state: AppStateResponse;
  }>(res);
}

export async function addPartnerApi(payload: {
  name: string;
  email: string;
  referralCode: string;
  commissionRatePercent: number;
  pixKey: string;
}): Promise<{ partner: PartnerAffiliateRecord; state: AppStateResponse }> {
  const res = await authFetch('/api/admin/partners', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{ partner: PartnerAffiliateRecord; state: AppStateResponse }>(res);
}

export async function updatePartnerApi(
  partnerId: string,
  patch: Partial<{
    name: string;
    email: string;
    commissionRatePercent: number;
    pixKey: string;
    status: PartnerStatus;
  }>,
): Promise<{ partner: PartnerAffiliateRecord; state: AppStateResponse }> {
  const res = await authFetch(`/api/admin/partners/${encodeURIComponent(partnerId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson<{ partner: PartnerAffiliateRecord; state: AppStateResponse }>(res);
}

export async function deletePartnerApi(
  partnerId: string,
): Promise<{ deleted: boolean; state: AppStateResponse }> {
  const res = await authFetch(`/api/admin/partners/${encodeURIComponent(partnerId)}`, {
    method: 'DELETE',
  });
  return parseJson<{ deleted: boolean; state: AppStateResponse }>(res);
}

export async function updateCommissionStatusApi(
  commissionId: string,
  status: CommissionStatus,
): Promise<{ commission: CommissionRecord; state: AppStateResponse }> {
  const res = await authFetch(`/api/admin/commissions/${encodeURIComponent(commissionId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  return parseJson<{ commission: CommissionRecord; state: AppStateResponse }>(res);
}

export async function updateSupabaseConfigApi(patch: {
  projectUrl?: string;
  autoSyncTenants?: boolean;
}): Promise<{ supabaseConfig: SupabasePublicConfig; state: AppStateResponse }> {
  const res = await authFetch('/api/admin/supabase/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson<{ supabaseConfig: SupabasePublicConfig; state: AppStateResponse }>(res);
}

export async function testSupabaseConnectionApi(): Promise<{
  ok: boolean;
  latencyMs?: number;
  message: string;
  supabaseConfig: SupabasePublicConfig;
}> {
  const res = await authFetch('/api/admin/supabase/test', {
    method: 'POST',
  });
  return parseJson<{
    ok: boolean;
    latencyMs?: number;
    message: string;
    supabaseConfig: SupabasePublicConfig;
  }>(res);
}

export async function fetchSupabaseSchemaSql(): Promise<string> {
  const res = await authFetch('/api/supabase/schema.sql');
  if (!res.ok) {
    throw new Error('Falha ao carregar o schema SQL do Supabase.');
  }
  return res.text();
}

export async function downloadTenantInstallerZip(
  tenantId: string,
  slug: string,
  options?: { superAdminUrl?: string; supabaseUrl?: string; port?: number },
): Promise<void> {
  const params = new URLSearchParams();
  if (options?.superAdminUrl?.trim()) params.set('superAdminUrl', options.superAdminUrl.trim());
  if (options?.supabaseUrl?.trim()) params.set('supabaseUrl', options.supabaseUrl.trim());
  if (options?.port) params.set('port', String(options.port));

  const queryStr = params.toString();
  const url = `/api/tenants/${encodeURIComponent(tenantId)}/installer.zip${queryStr ? `?${queryStr}` : ''}`;
  const res = await authFetch(url);
  if (!res.ok) {
    let errMsg = `Erro ao gerar instalador (HTTP ${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) errMsg = data.error;
    } catch {
      // ignore non-json error
    }
    throw new Error(errMsg);
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = `instalador-zapsaaspro-${slug}.zip`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export async function fetchTenantInstallerMetadataApi(
  tenantId: string,
  options?: { superAdminUrl?: string; supabaseUrl?: string; port?: number },
): Promise<import('../shared/tenantInstaller').TenantInstallerExeMetadata> {
  const params = new URLSearchParams();
  if (options?.superAdminUrl?.trim()) params.set('superAdminUrl', options.superAdminUrl.trim());
  if (options?.supabaseUrl?.trim()) params.set('supabaseUrl', options.supabaseUrl.trim());
  if (options?.port) params.set('port', String(options.port));

  const queryStr = params.toString();
  const url = `/api/tenants/${encodeURIComponent(tenantId)}/installer/metadata${queryStr ? `?${queryStr}` : ''}`;
  const res = await authFetch(url);
  if (!res.ok) {
    let errMsg = `Erro ao consultar metadados do instalador (HTTP ${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) errMsg = data.error;
    } catch {
      // ignore
    }
    throw new Error(errMsg);
  }
  const data = (await res.json()) as {
    metadata: import('../shared/tenantInstaller').TenantInstallerExeMetadata;
  };
  return data.metadata;
}

export async function downloadTenantInstallerExe(
  tenantId: string,
  slug: string,
  options?: { superAdminUrl?: string; supabaseUrl?: string; port?: number },
): Promise<{ filename: string; installSerial: string; sha256: string }> {
  const params = new URLSearchParams();
  if (options?.superAdminUrl?.trim()) params.set('superAdminUrl', options.superAdminUrl.trim());
  if (options?.supabaseUrl?.trim()) params.set('supabaseUrl', options.supabaseUrl.trim());
  if (options?.port) params.set('port', String(options.port));

  const queryStr = params.toString();
  const url = `/api/tenants/${encodeURIComponent(tenantId)}/installer.exe${queryStr ? `?${queryStr}` : ''}`;
  const res = await authFetch(url);
  if (!res.ok) {
    let errMsg = `Erro ao compilar instalador .exe (HTTP ${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) errMsg = data.error;
    } catch {
      // ignore non-json error
    }
    throw new Error(errMsg);
  }

  const installSerial = res.headers.get('X-Installer-Serial') ?? '';
  const sha256 = res.headers.get('X-Installer-Sha256') ?? '';
  const filename = `ZapSaaSPro-Setup-${slug}.exe`;

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

  return { filename, installSerial, sha256 };
}

export async function addTenantAiKeyApi(
  tenantId: string,
  payload: {
    providerId: AiProviderId;
    label: string;
    apiKey: string;
    model: string;
    role: AiKeyRole;
    baseUrl?: string;
    isDefault: boolean;
  },
): Promise<{ key: TenantAiKeyPublic; state: AppStateResponse }> {
  const res = await authFetch(`/api/tenants/${encodeURIComponent(tenantId)}/ai-keys`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{ key: TenantAiKeyPublic; state: AppStateResponse }>(res);
}

export async function updateTenantAiKeyApi(
  tenantId: string,
  keyId: string,
  patch: Partial<{
    label: string;
    model: string;
    role: AiKeyRole;
    baseUrl: string;
    enabled: boolean;
    isDefault: boolean;
    priority: number;
    apiKey: string;
  }>,
): Promise<{ key: TenantAiKeyPublic; state: AppStateResponse }> {
  const res = await authFetch(
    `/api/tenants/${encodeURIComponent(tenantId)}/ai-keys/${encodeURIComponent(keyId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    },
  );
  return parseJson<{ key: TenantAiKeyPublic; state: AppStateResponse }>(res);
}

export async function deleteTenantAiKeyApi(
  tenantId: string,
  keyId: string,
): Promise<{ deleted: boolean; state: AppStateResponse }> {
  const res = await authFetch(
    `/api/tenants/${encodeURIComponent(tenantId)}/ai-keys/${encodeURIComponent(keyId)}`,
    {
      method: 'DELETE',
    },
  );
  return parseJson<{ deleted: boolean; state: AppStateResponse }>(res);
}

export async function testTenantAiKeyApi(
  tenantId: string,
  keyId: string,
): Promise<{
  result: { ok: boolean; latencyMs: number; message: string };
  state: AppStateResponse;
}> {
  const res = await authFetch(
    `/api/tenants/${encodeURIComponent(tenantId)}/ai-keys/${encodeURIComponent(keyId)}/test`,
    {
      method: 'POST',
    },
  );
  return parseJson<{
    result: { ok: boolean; latencyMs: number; message: string };
    state: AppStateResponse;
  }>(res);
}

export async function addTenantWebhookApi(
  tenantId: string,
  payload: {
    name: string;
    targetSystem: WebhookSystemPresetId;
    url: string;
    events: string[];
    secret?: string;
    headers?: WebhookHeaderEntry[];
  },
): Promise<{
  webhook: TenantWebhookPublic;
  generatedSecretOnce?: string;
  state: AppStateResponse;
}> {
  const res = await authFetch(`/api/tenants/${encodeURIComponent(tenantId)}/webhooks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{
    webhook: TenantWebhookPublic;
    generatedSecretOnce?: string;
    state: AppStateResponse;
  }>(res);
}

export async function updateTenantWebhookApi(
  tenantId: string,
  webhookId: string,
  patch: Partial<{
    name: string;
    targetSystem: WebhookSystemPresetId;
    url: string;
    events: string[];
    headers: WebhookHeaderEntry[];
    enabled: boolean;
    rotateSecret: boolean;
    secret: string;
  }>,
): Promise<{
  webhook: TenantWebhookPublic;
  rotatedSecretOnce?: string;
  state: AppStateResponse;
}> {
  const res = await authFetch(
    `/api/tenants/${encodeURIComponent(tenantId)}/webhooks/${encodeURIComponent(webhookId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    },
  );
  return parseJson<{
    webhook: TenantWebhookPublic;
    rotatedSecretOnce?: string;
    state: AppStateResponse;
  }>(res);
}

export async function deleteTenantWebhookApi(
  tenantId: string,
  webhookId: string,
): Promise<{ deleted: boolean; state: AppStateResponse }> {
  const res = await authFetch(
    `/api/tenants/${encodeURIComponent(tenantId)}/webhooks/${encodeURIComponent(webhookId)}`,
    {
      method: 'DELETE',
    },
  );
  return parseJson<{ deleted: boolean; state: AppStateResponse }>(res);
}

export async function testTenantWebhookApi(
  tenantId: string,
  webhookId: string,
  event?: string,
): Promise<{ delivery: WebhookDeliveryRecord; state: AppStateResponse }> {
  const res = await authFetch(
    `/api/tenants/${encodeURIComponent(tenantId)}/webhooks/${encodeURIComponent(webhookId)}/test`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(event ? { event } : {}),
    },
  );
  return parseJson<{ delivery: WebhookDeliveryRecord; state: AppStateResponse }>(res);
}

export async function dispatchTenantWebhookEventApi(
  tenantId: string,
  payload: {
    event: string;
    data: Record<string, unknown>;
    headers?: WebhookHeaderEntry[];
    webhookIds?: string[];
    sendToAllEnabled?: boolean;
  },
): Promise<{
  event: string;
  deliveries: WebhookDeliveryRecord[];
  matchedCount: number;
  deliveredCount: number;
  failedCount: number;
  state: AppStateResponse;
}> {
  const res = await authFetch(`/api/tenants/${encodeURIComponent(tenantId)}/webhooks/dispatch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function dispatchSingleWebhookEventApi(
  tenantId: string,
  webhookId: string,
  payload: {
    event: string;
    data: Record<string, unknown>;
    headers?: WebhookHeaderEntry[];
  },
): Promise<{
  event: string;
  delivery: WebhookDeliveryRecord;
  state: AppStateResponse;
}> {
  const res = await authFetch(
    `/api/tenants/${encodeURIComponent(tenantId)}/webhooks/${encodeURIComponent(webhookId)}/dispatch`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  return parseJson(res);
}

export async function retryTenantWebhookDeliveryApi(
  tenantId: string,
  webhookId: string,
  deliveryId: string,
): Promise<{ delivery: WebhookDeliveryRecord; state: AppStateResponse }> {
  const res = await authFetch(
    `/api/tenants/${encodeURIComponent(tenantId)}/webhooks/${encodeURIComponent(webhookId)}/deliveries/${encodeURIComponent(deliveryId)}/retry`,
    {
      method: 'POST',
    },
  );
  return parseJson<{ delivery: WebhookDeliveryRecord; state: AppStateResponse }>(res);
}

export async function fetchInvoiceById(id: string): Promise<Invoice> {
  const res = await fetch(`/api/invoices/${encodeURIComponent(id)}`);
  return parseJson<Invoice>(res);
}

export async function createLead(payload: {
  name: string;
  phone: string;
  category: string;
  creditAmount: number;
  termMonths: number;
  notes: string;
}): Promise<Lead> {
  const res = await authFetch('/api/leads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<Lead>(res);
}

export async function updateLead(
  id: string,
  patch: Partial<{
    name: string;
    phone: string;
    category: string;
    stage: LeadStage;
    aiPaused: boolean;
    assignee: string;
    tags: string[];
    followUpAt: string;
    notes: string;
    creditAmount: number;
    termMonths: number;
    proposalNote: string;
  }>,
): Promise<Lead> {
  const res = await authFetch(`/api/leads/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson<Lead>(res);
}

export async function deleteLead(id: string): Promise<void> {
  const res = await authFetch(`/api/leads/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await parseJson<{ deleted: boolean }>(res);
}

export async function sendLeadMessage(
  id: string,
  payload: {
    text: string;
    sender: 'cliente' | 'corretor';
    triggerAi: boolean;
    mediaType?: MessageMediaType;
    mediaBase64?: string;
    mediaMimeType?: string;
    sendAsVoiceTts?: boolean;
    isInternalNote?: boolean;
    authorName?: string;
  },
): Promise<{ lead: Lead; aiError: string | null; whatsappDelivered?: boolean }> {
  const res = await authFetch(`/api/leads/${encodeURIComponent(id)}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{ lead: Lead; aiError: string | null; whatsappDelivered?: boolean }>(res);
}

export async function requestLeadCopilotApi(
  id: string,
  payload: {
    mode: 'suggest_reply' | 'summarize' | 'improve_draft';
    draft?: string;
  },
): Promise<{
  text: string;
  usedLiveAi: boolean;
  providerName?: string;
  mode: 'suggest_reply' | 'summarize' | 'improve_draft';
}> {
  const res = await authFetch(`/api/leads/${encodeURIComponent(id)}/copilot`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function generateSimulationCard(payload: {
  leadId: string;
  category: string;
  creditAmount: number;
  termMonths: number;
  adminFeePercent: number;
  reserveFundPercent: number;
  bidPercent: number;
  embeddedBidPercent: number;
}): Promise<{ lead: Lead; imageUrl: string; whatsappDelivered: boolean }> {
  const res = await authFetch('/api/simulations/card', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{ lead: Lead; imageUrl: string; whatsappDelivered: boolean }>(res);
}

export async function createInvoice(payload: {
  leadId?: string;
  customerName: string;
  description: string;
  amount: number;
  dueDate: string;
}): Promise<Invoice> {
  const res = await authFetch('/api/invoices', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<Invoice>(res);
}

export async function updateInvoiceStatus(id: string, status: InvoiceStatus): Promise<Invoice> {
  const res = await authFetch(`/api/invoices/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  return parseJson<Invoice>(res);
}

export async function createSession(payload: {
  name: string;
  phone: string;
}): Promise<WhatsAppSession> {
  const res = await authFetch('/api/sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<WhatsAppSession>(res);
}

export async function updateSession(
  id: string,
  action: 'connect' | 'disconnect' | 'refresh_qr' | 'logout' | 'set_account_type',
  pairingPhone?: string,
  accountType?: 'business' | 'personal',
): Promise<WhatsAppSession> {
  const res = await authFetch(`/api/sessions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, pairingPhone, accountType }),
  });
  return parseJson<WhatsAppSession>(res);
}

export async function syncBusinessCatalogApi(sessionId?: string): Promise<{
  liveSynced: boolean;
  isBusinessAccount: boolean;
  syncedCount: number;
  message: string;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/catalog/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(sessionId ? { sessionId } : {}),
  });
  return parseJson<{
    liveSynced: boolean;
    isBusinessAccount: boolean;
    syncedCount: number;
    message: string;
    state: AppStateResponse;
  }>(res);
}

export async function updateCatalogConfigApi(
  patch: Partial<CatalogSalesConfig>,
): Promise<{ config: CatalogSalesConfig; state: AppStateResponse }> {
  const res = await authFetch('/api/catalog/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson<{ config: CatalogSalesConfig; state: AppStateResponse }>(res);
}

export async function addCatalogItemApi(payload: {
  name: string;
  description?: string;
  category?: string;
  priceBRL: number;
  retailerId?: string;
  productUrl?: string;
  manualPriority?: number;
  availability?: 'in_stock' | 'out_of_stock';
}): Promise<{ item: CatalogProduct; state: AppStateResponse }> {
  const res = await authFetch('/api/catalog/items', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{ item: CatalogProduct; state: AppStateResponse }>(res);
}

export async function updateCatalogItemApi(
  itemId: string,
  patch: Partial<{
    name: string;
    description: string;
    category: string;
    priceBRL: number;
    retailerId: string;
    productUrl: string;
    manualPriority: number;
    availability: 'in_stock' | 'out_of_stock';
    isHidden: boolean;
  }>,
): Promise<{ item: CatalogProduct; state: AppStateResponse }> {
  const res = await authFetch(`/api/catalog/items/${encodeURIComponent(itemId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson<{ item: CatalogProduct; state: AppStateResponse }>(res);
}

export async function deleteCatalogItemApi(
  itemId: string,
): Promise<{ deleted: boolean; state: AppStateResponse }> {
  const res = await authFetch(`/api/catalog/items/${encodeURIComponent(itemId)}`, {
    method: 'DELETE',
  });
  return parseJson<{ deleted: boolean; state: AppStateResponse }>(res);
}

export async function recordCatalogItemEventApi(
  itemId: string,
  payload: { type: 'offer' | 'sale'; amountBRL?: number },
): Promise<{ item: CatalogProduct; state: AppStateResponse }> {
  const res = await authFetch(`/api/catalog/items/${encodeURIComponent(itemId)}/event`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{ item: CatalogProduct; state: AppStateResponse }>(res);
}

export async function saveSettings(settings: Partial<BotSettings>): Promise<BotSettings> {
  const res = await authFetch('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  });
  return parseJson<BotSettings>(res);
}

export async function previewTtsVoiceApi(payload: {
  voice: TtsVoiceName;
  tone: TtsVoiceTone;
  speed: number;
  text?: string;
}): Promise<{
  audioUrl: string;
  mimeType: string;
  voice: TtsVoiceName;
  tone: TtsVoiceTone;
  speed: number;
}> {
  const res = await authFetch('/api/settings/tts-preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{
    audioUrl: string;
    mimeType: string;
    voice: TtsVoiceName;
    tone: TtsVoiceTone;
    speed: number;
  }>(res);
}

export async function updatePixWebhookConfigApi(
  patch: Partial<{
    enabled: boolean;
    provider: PixWebhookProviderId;
    autoMarkInvoicePaid: boolean;
    autoMoveLeadToClosed: boolean;
    autoSendWhatsAppReceipt: boolean;
    strictAmountCheck: boolean;
    customSecret: string;
  }>,
): Promise<{ config: PixWebhookConfig; rotatedSecret?: string; state: AppStateResponse }> {
  const res = await authFetch('/api/pix/webhook/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson<{ config: PixWebhookConfig; rotatedSecret?: string; state: AppStateResponse }>(
    res,
  );
}

export async function rotatePixWebhookSecretApi(): Promise<{
  secret: string;
  config: PixWebhookConfig;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/pix/webhook/rotate-secret', {
    method: 'POST',
  });
  return parseJson<{ secret: string; config: PixWebhookConfig; state: AppStateResponse }>(res);
}

export async function simulatePixWebhookApi(payload: {
  invoiceId?: string;
  provider?: PixWebhookProviderId;
}): Promise<{
  ok: boolean;
  status: string;
  invoiceId?: string;
  endToEndId?: string;
  whatsappReceiptSent?: boolean;
  reason?: string;
  signedHeaderPreview?: string;
  samplePayload?: Record<string, unknown>;
  log: PixWebhookLogRecord;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/pix/webhook/simulate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updatePlatformConfigApi(
  patch: Partial<TenantPlatformConfig> & { systemPrompt?: string },
): Promise<{ platformConfig: TenantPlatformConfig; state: AppStateResponse }> {
  const res = await authFetch('/api/platform/config', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function addTrainingQaApi(payload: {
  question: string;
  suggestedAnswer: string;
  category?: string;
}): Promise<{ platformConfig: TenantPlatformConfig; state: AppStateResponse }> {
  const res = await authFetch('/api/platform/training', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function decideTrainingQaApi(
  id: string,
  payload: { status: 'approved' | 'dismissed' | 'pending'; suggestedAnswer?: string },
): Promise<{ platformConfig: TenantPlatformConfig; state: AppStateResponse }> {
  const res = await authFetch(`/api/platform/training/${encodeURIComponent(id)}/decision`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function sendFollowUpDraftApi(payload: {
  leadId: string;
  sessionId: string;
  message: string;
}): Promise<{
  historyItem: FollowUpHistoryItem;
  whatsappDelivered: boolean;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/platform/followup/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function testAgentSandboxApi(payload: {
  message: string;
  systemPrompt?: string;
}): Promise<AgentSandboxResult> {
  const res = await authFetch('/api/platform/agent/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function autoGenerateAgentTeamApi(): Promise<{
  platformConfig: TenantPlatformConfig;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/platform/team/auto-generate', {
    method: 'POST',
  });
  return parseJson(res);
}

export async function createCalendarEventApi(
  payload: Partial<CalendarMeetingRecord>,
): Promise<{ event: CalendarMeetingRecord; state: AppStateResponse }> {
  const res = await authFetch('/api/platform/calendar/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function sendCalendarReminderApi(eventId: string): Promise<{
  event: CalendarMeetingRecord;
  reminderText: string;
  whatsappDelivered: boolean;
  state: AppStateResponse;
}> {
  const res = await authFetch(
    `/api/platform/calendar/events/${encodeURIComponent(eventId)}/remind`,
    { method: 'POST' },
  );
  return parseJson(res);
}

export async function rotateMcpTokenApi(): Promise<{
  token: string;
  platformConfig: TenantPlatformConfig;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/platform/mcp/rotate-token', {
    method: 'POST',
  });
  return parseJson(res);
}

export async function createBroadcastCampaignApi(payload: {
  name: string;
  targetStages: LeadStage[];
  targetCategories?: string[];
  onlyActiveAiLeads?: boolean;
  sessionId: string;
  messageTemplate: string;
  scheduledDateIso: string;
  scheduledTimeSlot: string;
  timezone?: string;
  throttleDelaySec?: number;
  dispatchNow?: boolean;
}): Promise<{ campaign: BroadcastCampaign; state: AppStateResponse }> {
  const res = await authFetch('/api/platform/campaigns', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updateBroadcastCampaignApi(
  campaignId: string,
  patch: Partial<{
    name: string;
    targetStages: LeadStage[];
    targetCategories: string[];
    onlyActiveAiLeads: boolean;
    sessionId: string;
    messageTemplate: string;
    scheduledDateIso: string;
    scheduledTimeSlot: string;
    timezone: string;
    throttleDelaySec: number;
    status: BroadcastCampaignStatus;
  }>,
): Promise<{ campaign: BroadcastCampaign; state: AppStateResponse }> {
  const res = await authFetch(`/api/platform/campaigns/${encodeURIComponent(campaignId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function dispatchBroadcastCampaignApi(
  campaignId: string,
): Promise<{ campaign: BroadcastCampaign; state: AppStateResponse }> {
  const res = await authFetch(
    `/api/platform/campaigns/${encodeURIComponent(campaignId)}/dispatch`,
    { method: 'POST' },
  );
  return parseJson(res);
}

export async function deleteBroadcastCampaignApi(
  campaignId: string,
): Promise<{ deleted: boolean; state: AppStateResponse }> {
  const res = await authFetch(`/api/platform/campaigns/${encodeURIComponent(campaignId)}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}

export async function updateSuperAdminAiConfigApi(patch: {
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
}): Promise<{ superAdminAi: SuperAdminAiConfig; state: AppStateResponse }> {
  const res = await authFetch('/api/admin/ai-employee/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function runSuperAdminAuditApi(): Promise<{
  diagnostics: FleetDiagnosticsReport;
  briefing: SuperAdminBriefing;
  geminiUsed: boolean;
  geminiNote: string | null;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/admin/ai-employee/audit', {
    method: 'POST',
  });
  return parseJson(res);
}

export async function executeSuperAdminActionApi(actionId: string): Promise<{
  ok: boolean;
  action?: SuperAdminAiAction;
  message: string;
  state: AppStateResponse;
}> {
  const res = await authFetch(
    `/api/admin/ai-employee/actions/${encodeURIComponent(actionId)}/execute`,
    { method: 'POST' },
  );
  return parseJson(res);
}

export async function dismissSuperAdminActionApi(
  actionId: string,
  reason?: string,
): Promise<{
  ok: boolean;
  action?: SuperAdminAiAction;
  message: string;
  state: AppStateResponse;
}> {
  const res = await authFetch(
    `/api/admin/ai-employee/actions/${encodeURIComponent(actionId)}/dismiss`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reason ? { reason } : {}),
    },
  );
  return parseJson(res);
}

export async function runSuperAdminAutopilotApi(): Promise<{
  executedCount: number;
  skippedApprovalCount: number;
  executedTitles: string[];
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/admin/ai-employee/run-autopilot', {
    method: 'POST',
  });
  return parseJson(res);
}

export async function askSuperAdminAiApi(question: string): Promise<{
  answer: string;
  answeredAt: string;
  employeeName: string;
}> {
  const res = await authFetch('/api/admin/ai-employee/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question }),
  });
  return parseJson(res);
}

export async function fetchAdminSiteAnalyticsApi(): Promise<{
  summary: SiteAnalyticsSummary;
}> {
  const res = await authFetch('/api/admin/analytics');
  return parseJson(res);
}

export async function resetAdminSiteAnalyticsApi(): Promise<{
  summary: SiteAnalyticsSummary;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/admin/analytics', {
    method: 'DELETE',
  });
  return parseJson(res);
}

export async function generateAiMessageTemplateApi(payload: {
  brief: string;
  tone: TemplateTone;
  category?: TemplateCategory;
}): Promise<{
  template: WhatsAppMessageTemplate;
  modelUsed: string;
}> {
  const res = await authFetch('/api/templates/ai-generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchPublicLgpdBannerApi(): Promise<{ config: LgpdBannerConfig }> {
  const res = await fetch('/api/public/lgpd-banner');
  return parseJson(res);
}

export async function updateAdminLgpdBannerApi(
  config: Partial<LgpdBannerConfig>,
): Promise<{ config: LgpdBannerConfig; state: AppStateResponse }> {
  const res = await authFetch('/api/admin/lgpd-banner', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
  });
  return parseJson(res);
}

export async function resetAdminLgpdBannerApi(): Promise<{
  config: LgpdBannerConfig;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/admin/lgpd-banner/reset', {
    method: 'POST',
  });
  return parseJson(res);
}

export async function fetchPublicSiteStudioApi(): Promise<{
  versionId: string;
  versionTag: string;
  versionName: string;
  publishedAt: string;
  content: SiteContentSpec;
}> {
  const res = await fetch('/api/public/site-studio');
  return parseJson(res);
}

export async function saveStudioSiteVersionApi(payload: {
  id?: string;
  versionTag: string;
  name: string;
  notes?: string;
  commitSha?: string;
  content: SiteContentSpec;
  publishNow?: boolean;
}): Promise<{
  version: SiteVersionRecord;
  studio: SuperAdminStudioState;
  overview: StudioTelemetryOverview;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/admin/studio/versions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function activateStudioSiteVersionApi(versionId: string): Promise<{
  version: SiteVersionRecord;
  studio: SuperAdminStudioState;
  overview: StudioTelemetryOverview;
  state: AppStateResponse;
}> {
  const res = await authFetch(
    `/api/admin/studio/versions/${encodeURIComponent(versionId)}/activate`,
    { method: 'POST' },
  );
  return parseJson(res);
}

export async function deleteStudioSiteVersionApi(versionId: string): Promise<{
  deleted: boolean;
  studio: SuperAdminStudioState;
  overview: StudioTelemetryOverview;
  state: AppStateResponse;
}> {
  const res = await authFetch(`/api/admin/studio/versions/${encodeURIComponent(versionId)}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}

export async function updateStudioGitHubConfigApi(payload: {
  repoOwner?: string;
  repoName?: string;
  defaultBranch?: string;
  deployTargetUrl?: string;
  deployWebhookUrl?: string;
  autoTelemetryPing?: boolean;
  githubToken?: string;
  clearGithubToken?: boolean;
}): Promise<{
  studio: SuperAdminStudioState;
  overview: StudioTelemetryOverview;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/admin/studio/github', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function syncStudioGitHubCommitsApi(): Promise<{
  commits: GitHubCommitSummary[];
  syncedAt: string;
  studio: SuperAdminStudioState;
  overview: StudioTelemetryOverview;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/admin/studio/github/sync-commits', {
    method: 'POST',
  });
  return parseJson(res);
}

export async function deployStudioGitHubCommitApi(payload: {
  commitSha: string;
  commitMessage?: string;
  branch?: string;
  environment: DeployEnvironment;
  siteVersionId?: string;
}): Promise<{
  deployment: DeploymentRecord;
  studio: SuperAdminStudioState;
  overview: StudioTelemetryOverview;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/admin/studio/github/deploy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function createStudioVpsBlueprintApi(payload: {
  name: string;
  role: VpsSetupRole;
  provider: VpsProviderId;
  osImage: 'ubuntu-24.04' | 'debian-12';
  domain?: string;
  appPort?: number;
  enableSsl?: boolean;
  enableFirewall?: boolean;
  telemetryIntervalSec?: number;
  targetTenantId?: string;
  targetPartnerId?: string;
  licenseKey?: string;
  pinnedBranch?: string;
  pinnedCommitSha?: string;
  updateChannel?: VpsUpdateChannel;
  maintenanceWindow?: VpsMaintenanceWindow;
}): Promise<{
  blueprint: VpsBlueprintRecord;
  studio: SuperAdminStudioState;
  overview: StudioTelemetryOverview;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/admin/studio/vps-blueprints', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function deleteStudioVpsBlueprintApi(id: string): Promise<{
  deleted: boolean;
  studio: SuperAdminStudioState;
  overview: StudioTelemetryOverview;
  state: AppStateResponse;
}> {
  const res = await authFetch(`/api/admin/studio/vps-blueprints/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}

export async function simulateStudioVpsHeartbeatApi(id: string): Promise<{
  blueprint: VpsBlueprintRecord;
  studio: SuperAdminStudioState;
  overview: StudioTelemetryOverview;
  state: AppStateResponse;
}> {
  const res = await authFetch(
    `/api/admin/studio/vps-blueprints/${encodeURIComponent(id)}/simulate-heartbeat`,
    { method: 'POST' },
  );
  return parseJson(res);
}

export async function downloadStudioVpsScriptApi(id: string, slug: string): Promise<void> {
  const res = await authFetch(`/api/admin/studio/vps-blueprints/${encodeURIComponent(id)}/script`);
  if (!res.ok) {
    throw new Error('Não foi possível baixar o script da VPS.');
  }
  const text = await res.text();
  const blob = new Blob([text], { type: 'text/x-shellscript;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `setup-vps-${slug}.sh`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function updateStudioFleetPolicyApi(patch: {
  autoRolloutEnabled?: boolean;
  canaryFirstEnabled?: boolean;
  autoRollbackOnFailure?: boolean;
  aiOrchestratedRollout?: boolean;
  urgentHotfix?: boolean;
  defaultMaintenanceWindow?: VpsMaintenanceWindow;
}): Promise<{
  policy: FleetUpdatePolicy;
  studio: SuperAdminStudioState;
  overview: StudioTelemetryOverview;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/admin/studio/fleet-policy', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function triggerStudioFleetRolloutApi(payload: {
  mode: 'canary_first' | 'promote_all' | 'pause';
  commitSha?: string;
  versionTag?: string;
  branch?: string;
  releaseNotes?: string;
  urgentHotfix?: boolean;
}): Promise<{
  policy: FleetUpdatePolicy;
  affectedNodes: number;
  studio: SuperAdminStudioState;
  overview: StudioTelemetryOverview;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/admin/studio/fleet-rollout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updateStudioVpsOtaApi(
  id: string,
  patch: {
    updateChannel?: VpsUpdateChannel;
    autoUpdateEnabled?: boolean;
    maintenanceWindow?: VpsMaintenanceWindow;
  },
): Promise<{
  blueprint: VpsBlueprintRecord;
  studio: SuperAdminStudioState;
  overview: StudioTelemetryOverview;
  state: AppStateResponse;
}> {
  const res = await authFetch(`/api/admin/studio/vps-blueprints/${encodeURIComponent(id)}/ota`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function simulateStudioVpsOtaApi(
  id: string,
  simulateRollback = false,
): Promise<{
  blueprint: VpsBlueprintRecord;
  studio: SuperAdminStudioState;
  overview: StudioTelemetryOverview;
  state: AppStateResponse;
}> {
  const res = await authFetch(
    `/api/admin/studio/vps-blueprints/${encodeURIComponent(id)}/simulate-ota`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ simulateRollback }),
    },
  );
  return parseJson(res);
}

export async function createAffiliateMasterLicenseApi(payload: {
  partnerId?: string;
  partnerName: string;
  partnerCode: string;
  maxSubLicenses: number;
  allowedPlans?: PlanId[];
  vpsAllowed?: boolean;
  whiteLabelBrand?: string;
  validityDays?: number;
}): Promise<{
  master: AffiliateMasterLicense;
  studio: SuperAdminStudioState;
  overview: StudioTelemetryOverview;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/admin/studio/affiliate-licenses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updateAffiliateMasterLicenseApi(
  masterId: string,
  patch: {
    status?: AffiliateLicenseStatus;
    maxSubLicenses?: number;
    vpsAllowed?: boolean;
    renewDays?: number;
    cascadeStatusToSubLicenses?: boolean;
  },
): Promise<{
  master: AffiliateMasterLicense;
  studio: SuperAdminStudioState;
  overview: StudioTelemetryOverview;
  state: AppStateResponse;
}> {
  const res = await authFetch(
    `/api/admin/studio/affiliate-licenses/${encodeURIComponent(masterId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    },
  );
  return parseJson(res);
}

export async function deleteAffiliateMasterLicenseApi(masterId: string): Promise<{
  deleted: boolean;
  studio: SuperAdminStudioState;
  overview: StudioTelemetryOverview;
  state: AppStateResponse;
}> {
  const res = await authFetch(
    `/api/admin/studio/affiliate-licenses/${encodeURIComponent(masterId)}`,
    { method: 'DELETE' },
  );
  return parseJson(res);
}

export async function issueAffiliateSubLicenseApi(
  masterId: string,
  payload: {
    clientCompanyName: string;
    clientEmail: string;
    planId: PlanId;
    assignedDomain?: string;
    vpsBlueprintId?: string;
    validityDays?: number;
  },
): Promise<{
  subLicense: AffiliateSubLicense;
  studio: SuperAdminStudioState;
  overview: StudioTelemetryOverview;
  state: AppStateResponse;
}> {
  const res = await authFetch(
    `/api/admin/studio/affiliate-licenses/${encodeURIComponent(masterId)}/sub-licenses`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  return parseJson(res);
}

export async function updateAffiliateSubLicenseApi(
  subId: string,
  patch: {
    status?: AffiliateLicenseStatus;
    planId?: PlanId;
    renewDays?: number;
    assignedDomain?: string;
  },
): Promise<{
  subLicense: AffiliateSubLicense;
  studio: SuperAdminStudioState;
  overview: StudioTelemetryOverview;
  state: AppStateResponse;
}> {
  const res = await authFetch(`/api/admin/studio/sub-licenses/${encodeURIComponent(subId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function deleteAffiliateSubLicenseApi(subId: string): Promise<{
  deleted: boolean;
  studio: SuperAdminStudioState;
  overview: StudioTelemetryOverview;
  state: AppStateResponse;
}> {
  const res = await authFetch(`/api/admin/studio/sub-licenses/${encodeURIComponent(subId)}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}

export async function saveExternalStockConfigApi(payload: {
  enabled: boolean;
  providerType: ExternalStockConnectorConfig['providerType'];
  apiUrl: string;
  storefrontUrl?: string;
  enableAxiosStorefrontFallback?: boolean;
  method: 'GET' | 'POST';
  authType: ExternalStockConnectorConfig['authType'];
  authHeaderName: string;
  authToken?: string;
  clearAuthToken?: boolean;
  timeoutMs: number;
  cacheTtlSec: number;
  allowSimilars: boolean;
  allowBackorder: boolean;
  managerApprovalThresholdBRL: number;
  supplierName: string;
  supplierWebhookUrl: string;
}): Promise<{
  externalStock: ExternalStockConnectorConfig;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/integrations/external-stock/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function scanExternalStorefrontApi(payload: {
  storefrontUrl?: string;
  query?: string;
}): Promise<{
  items: ExternalStockItemSnapshot[];
  methodUsed: string;
  latencyMs: number;
  finalUrl: string;
  warning?: string;
  externalStock: ExternalStockConnectorConfig;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/integrations/external-stock/scan-storefront', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function lookupExternalStockApi(payload: {
  query: string;
  quantity?: number;
  mode?: 'auto' | 'live' | 'storefront_axios' | 'catalog_fallback';
  storefrontUrl?: string;
}): Promise<{
  result: ExternalStockLookupResult;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/integrations/external-stock/lookup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function createBackorderRequestApi(payload: {
  sku: string;
  productName: string;
  customerName?: string;
  customerPhone?: string;
  quantity: number;
  estimatedUnitPriceBRL: number;
  supplierName?: string;
  supplierEtaDays?: number;
}): Promise<{
  backorder: BackorderApprovalRequest;
  externalStock: ExternalStockConnectorConfig;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/integrations/external-stock/backorders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function decideBackorderRequestApi(
  backorderId: string,
  payload: {
    action: BackorderDecisionAction;
    supplierQuoteBRL?: number;
    supplierEtaDays?: number;
    managerNote?: string;
  },
): Promise<{
  backorder: BackorderApprovalRequest;
  externalStock: ExternalStockConnectorConfig;
  state: AppStateResponse;
}> {
  const res = await authFetch(
    `/api/integrations/external-stock/backorders/${encodeURIComponent(backorderId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  return parseJson(res);
}

export async function updateWhatsAppBotModeApi(
  payload: WhatsAppBotModeUpdateInput,
): Promise<{
  whatsappBotMode: WhatsAppBotModeConfig;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/whatsapp/bot-mode', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function testBotCommanderCommandApi(payload: {
  commanderPhone: string;
  text: string;
}): Promise<{
  handled: boolean;
  replyText: string;
  logEntry: BotCommandLogEntry;
  whatsappBotMode: WhatsAppBotModeConfig;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/whatsapp/bot-mode/test-command', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function deleteBotCommanderInstructionApi(index: number): Promise<{
  whatsappBotMode: WhatsAppBotModeConfig;
  state: AppStateResponse;
}> {
  const res = await authFetch(`/api/whatsapp/bot-mode/instructions/${index}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}

export interface AdminEnvSnapshotResponse {
  envFileExists: boolean;
  envFileUpdatedAt: string | null;
  categories: import('../shared/envConfig').EnvCategoryMeta[];
  items: import('../shared/envConfig').EnvVarPublicItem[];
  summary: {
    total: number;
    configured: number;
    secretsConfigured: number;
    customCount: number;
  };
}

export async function fetchAdminEnvVarsApi(): Promise<AdminEnvSnapshotResponse> {
  const res = await authFetch('/api/admin/env');
  return parseJson<AdminEnvSnapshotResponse>(res);
}

export async function updateAdminEnvVarsApi(payload: {
  updates?: Record<string, string | null>;
  clearKeys?: string[];
}): Promise<
  AdminEnvSnapshotResponse & {
    appliedKeys: string[];
    clearedKeys: string[];
    requiresRestartKeys: string[];
    state: AppStateResponse;
  }
> {
  const res = await authFetch('/api/admin/env', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function deleteAdminEnvVarApi(
  key: string,
): Promise<AdminEnvSnapshotResponse & { state: AppStateResponse }> {
  const res = await authFetch(`/api/admin/env/${encodeURIComponent(key)}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}



