import { auth } from './firebase';
import type {
  BotSettings,
  Invoice,
  InvoiceStatus,
  Lead,
  LeadActivityEntry,
  LeadStage,
  MessageMediaType,
  TtsVoiceName,
  TtsVoiceTone,
  WhatsAppSession,
} from '../shared/consortium';
import type {
  SuperCrmBulkActionRequest,
  SuperCrmLeadRecord,
  SuperCrmResponse,
} from '../shared/superCrm';
import type {
  IntentAudienceDiscoveryResponse,
  IntentAudienceFilters,
  IntentAudienceRecord,
} from '../shared/intentAudiences';
import type { LeadDocumentSearchResponse } from '../shared/leadDocumentSearch';
import type { BulkLeadAction, TeamOpsMetricsResponse } from '../shared/teamOps';
import type { RoutingAssignmentPayload, RoutingStrategy } from '../shared/leadRouting';
import type { BulkInvoiceAction } from '../shared/opsHardening';
import type { BulkToggleDeleteAction, BulkTrainingAction } from '../shared/studioHardening';
import type {
  InstallationContactInfo,
  TrialLicenseConfig,
  TrialLicensePublicRecord,
  TrialLicenseStats,
} from '../shared/trialLicense';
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
import type { RegisteredSupplier } from '../shared/supplierDirectory';
import type { BulkBackorderAction } from '../shared/integrationsHardening';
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
import type { VegaCommandExecutionResult } from '../shared/superAdminCommands';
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
  InstallerChannelConfig,
  InstallerChannelMode,
  ResolvedInstallerChannelPayload,
} from '../shared/installerChannel';
import type {
  BotCommandLogEntry,
  WhatsAppBotModeConfig,
  WhatsAppBotModeUpdateInput,
} from '../shared/whatsappBotMode';
import type {
  AgentCreatorProvisionMeta,
  SuperAdminTenantNotification,
} from '../shared/adminNotifications';
import type {
  AgentCreatorActivationMode,
  CreatorToolCategoryId,
  SynthesizeAgentResult,
} from '../shared/agentCreator';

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

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function parseJson<T>(res: Response): Promise<T> {
  const rawText = await res.text();
  let data: (T & { error?: string; code?: string }) | null = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText) as T & { error?: string; code?: string };
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    const fallback =
      res.status === 429
        ? 'Muitas solicitações seguidas. Aguarde alguns segundos e tente novamente.'
        : res.status >= 500
          ? 'Erro temporário no servidor. Tente novamente em instantes.'
          : `Erro HTTP ${res.status}`;
    throw new ApiError(data?.error || fallback, res.status, data?.code);
  }
  if (data === null) {
    throw new ApiError('Resposta inválida do servidor.', res.status);
  }
  return data;
}

export async function fetchAppState(): Promise<AppStateResponse> {
  const res = await authFetch('/api/state');
  return parseJson<AppStateResponse>(res);
}

export async function exportProfileConsolidatedXlsxApi(payload: {
  ownerDisplayName?: string;
  ownerEmail?: string;
  quickNotes?: unknown[];
}): Promise<{ blob: Blob; filename: string; sheetCount: number }> {
  const res = await authFetch('/api/profile/export-xlsx', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    let message = `Erro HTTP ${res.status}`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data?.error) message = data.error;
    } catch {
      // ignore non-JSON error body
    }
    throw new ApiError(message, res.status);
  }
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="([^"]+)"/i);
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = match?.[1] || `zapsaas-dados-consolidados-${stamp}.xlsx`;
  const sheetCount = Number(res.headers.get('X-Export-Sheets') || '0') || 0;
  const blob = await res.blob();
  return { blob, filename, sheetCount };
}

export async function searchLeadsByDocumentApi(
  query: string,
): Promise<LeadDocumentSearchResponse> {
  const res = await authFetch(
    `/api/profile/leads/search-document?q=${encodeURIComponent(query)}`,
  );
  return parseJson<LeadDocumentSearchResponse>(res);
}

export async function syncProfileQuickNoteToCrmApi(
  leadId: string,
  noteText: string,
): Promise<{
  ok: boolean;
  leadId: string;
  leadName: string;
  syncedAt: string;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/profile/quick-notes/sync-crm', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ leadId, noteText }),
  });
  return parseJson(res);
}

export async function restoreAgentVersionApi(
  agentId: string,
  versionId?: string,
): Promise<{
  restoredVersionId: string;
  platformConfig: TenantPlatformConfig;
  state: AppStateResponse;
}> {
  const res = await authFetch(
    `/api/platform/agents/${encodeURIComponent(agentId)}/restore-version`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(versionId ? { versionId } : {}),
    },
  );
  return parseJson(res);
}

export async function fetchAgentPerformanceReportApi(): Promise<
  import('../shared/agentPerformanceReport').AgentPerformanceReport
> {
  const res = await authFetch('/api/platform/agents/performance');
  return parseJson(res);
}

export async function fetchAdminOverviewApi(): Promise<AppStateResponse> {
  const res = await authFetch('/api/admin/overview');
  return parseJson<AppStateResponse>(res);
}

export async function fetchSuperCrmLeadsApi(): Promise<SuperCrmResponse> {
  const res = await authFetch('/api/admin/super-crm/leads');
  return parseJson<SuperCrmResponse>(res);
}

export async function createSuperCrmLeadApi(
  tenantId: string,
  payload: {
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
  },
): Promise<{ lead: SuperCrmLeadRecord; superCrm: SuperCrmResponse }> {
  const res = await authFetch(`/api/admin/super-crm/leads/${encodeURIComponent(tenantId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{ lead: SuperCrmLeadRecord; superCrm: SuperCrmResponse }>(res);
}

export async function updateSuperCrmLeadApi(
  tenantId: string,
  leadId: string,
  patch: Partial<{
    stage: LeadStage;
    aiPaused: boolean;
    assignee: string;
    notes: string;
    category: string;
    name: string;
    phone: string;
    creditAmount: number;
    termMonths: number;
    tags: string[];
  }>,
): Promise<{ lead: SuperCrmLeadRecord; superCrm: SuperCrmResponse }> {
  const res = await authFetch(
    `/api/admin/super-crm/leads/${encodeURIComponent(tenantId)}/${encodeURIComponent(leadId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    },
  );
  return parseJson<{ lead: SuperCrmLeadRecord; superCrm: SuperCrmResponse }>(res);
}

export async function deleteSuperCrmLeadApi(
  tenantId: string,
  leadId: string,
): Promise<{ ok: boolean; superCrm: SuperCrmResponse }> {
  const res = await authFetch(
    `/api/admin/super-crm/leads/${encodeURIComponent(tenantId)}/${encodeURIComponent(leadId)}`,
    { method: 'DELETE' },
  );
  return parseJson<{ ok: boolean; superCrm: SuperCrmResponse }>(res);
}

export async function bulkSuperCrmLeadsApi(
  payload: SuperCrmBulkActionRequest,
): Promise<{ affectedCount: number; skippedCount: number; superCrm: SuperCrmResponse }> {
  const res = await authFetch('/api/admin/super-crm/leads/bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{ affectedCount: number; skippedCount: number; superCrm: SuperCrmResponse }>(res);
}

export async function fetchSuperCrmAudienceDiscoveryApi(): Promise<IntentAudienceDiscoveryResponse> {
  const res = await authFetch('/api/admin/super-crm/audiences/discovery');
  return parseJson<IntentAudienceDiscoveryResponse>(res);
}

export async function createSuperCrmAudienceApi(payload: {
  name: string;
  targetNicheName: string;
  description?: string;
  baseNicheId?: string;
  recommendedOffer?: string;
  recommendedPrompt?: string;
  sourceSuggestionKey?: string;
  filters: IntentAudienceFilters;
}): Promise<{ audience: IntentAudienceRecord; discovery: IntentAudienceDiscoveryResponse }> {
  const res = await authFetch('/api/admin/super-crm/audiences', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{ audience: IntentAudienceRecord; discovery: IntentAudienceDiscoveryResponse }>(res);
}

export async function updateSuperCrmAudienceApi(
  id: string,
  payload: Partial<{
    name: string;
    targetNicheName: string;
    description: string;
    baseNicheId: string;
    recommendedOffer: string;
    recommendedPrompt: string;
    filters: IntentAudienceFilters;
    recompute: boolean;
  }>,
): Promise<{ audience: IntentAudienceRecord; discovery: IntentAudienceDiscoveryResponse }> {
  const res = await authFetch(`/api/admin/super-crm/audiences/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{ audience: IntentAudienceRecord; discovery: IntentAudienceDiscoveryResponse }>(res);
}

export async function deleteSuperCrmAudienceApi(
  id: string,
): Promise<{ ok: boolean; discovery: IntentAudienceDiscoveryResponse }> {
  const res = await authFetch(`/api/admin/super-crm/audiences/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return parseJson<{ ok: boolean; discovery: IntentAudienceDiscoveryResponse }>(res);
}

export async function tagSuperCrmAudienceLeadsApi(
  id: string,
  tag?: string,
): Promise<{
  affectedCount: number;
  skippedCount: number;
  tag: string;
  discovery: IntentAudienceDiscoveryResponse;
  superCrm: SuperCrmResponse;
}> {
  const res = await authFetch(`/api/admin/super-crm/audiences/${encodeURIComponent(id)}/tag`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tag }),
  });
  return parseJson<{
    affectedCount: number;
    skippedCount: number;
    tag: string;
    discovery: IntentAudienceDiscoveryResponse;
    superCrm: SuperCrmResponse;
  }>(res);
}

export async function createCampaignFromSuperCrmAudienceApi(
  id: string,
  payload?: {
    projectName?: string;
    customOffer?: string;
    campaignName?: string;
    landingUrl?: string;
  },
): Promise<{
  campaign: import('../shared/broadcastCampaigns').BroadcastCampaign;
  audienceName: string;
  leadCount: number;
  discovery: IntentAudienceDiscoveryResponse;
  superCrm: SuperCrmResponse;
  state: AppStateResponse;
}> {
  const res = await authFetch(
    `/api/admin/super-crm/audiences/${encodeURIComponent(id)}/create-campaign`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload ?? {}),
    },
  );
  return parseJson(res);
}

export interface SuperCrmAdsStatus {
  metaAdsConfigured: boolean;
  metaTokenSet: boolean;
  metaAccountSet: boolean;
  googleAdsConfigured: boolean;
  googleDeveloperTokenSet: boolean;
  googleCustomerIdSet: boolean;
  googleAccessTokenSet: boolean;
}

export async function fetchSuperCrmAdsStatusApi(): Promise<SuperCrmAdsStatus> {
  const res = await authFetch('/api/admin/super-crm/ads/status');
  return parseJson<SuperCrmAdsStatus>(res);
}

export async function fetchSuperCrmAdCampaignsApi(): Promise<{
  campaigns: import('../shared/adCampaignExport').SuperCrmAdCampaignRecord[];
}> {
  const res = await authFetch('/api/admin/super-crm/ads/campaigns');
  return parseJson(res);
}

export async function createSuperCrmAdCampaignApi(payload: {
  draft: import('../shared/adCampaignExport').AdCampaignDraft;
  status?: import('../shared/adCampaignExport').AdCampaignStatus;
  audienceMembers?: import('../shared/intentAudiences').AudienceMemberSnapshot[];
  audienceMetrics?: import('../shared/intentAudiences').IntentAudienceMetrics;
}): Promise<{
  campaign: import('../shared/adCampaignExport').SuperCrmAdCampaignRecord;
  campaigns: import('../shared/adCampaignExport').SuperCrmAdCampaignRecord[];
}> {
  const res = await authFetch('/api/admin/super-crm/ads/campaigns', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updateSuperCrmAdCampaignApi(
  id: string,
  payload: {
    draft?: import('../shared/adCampaignExport').AdCampaignDraft;
    status?: import('../shared/adCampaignExport').AdCampaignStatus;
    audienceMembers?: import('../shared/intentAudiences').AudienceMemberSnapshot[];
    audienceMetrics?: import('../shared/intentAudiences').IntentAudienceMetrics;
  },
): Promise<{
  campaign: import('../shared/adCampaignExport').SuperCrmAdCampaignRecord;
  campaigns: import('../shared/adCampaignExport').SuperCrmAdCampaignRecord[];
}> {
  const res = await authFetch(`/api/admin/super-crm/ads/campaigns/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function duplicateSuperCrmAdCampaignApi(id: string): Promise<{
  campaign: import('../shared/adCampaignExport').SuperCrmAdCampaignRecord;
  campaigns: import('../shared/adCampaignExport').SuperCrmAdCampaignRecord[];
}> {
  const res = await authFetch(`/api/admin/super-crm/ads/campaigns/${encodeURIComponent(id)}/duplicate`, {
    method: 'POST',
  });
  return parseJson(res);
}

export async function recordSuperCrmAdCampaignExportApi(
  id: string,
  payload: {
    platform: import('../shared/adCampaignExport').AdExportLogEntry['platform'];
    mode: import('../shared/adCampaignExport').AdExportLogEntry['mode'];
    detail?: string;
    externalCampaignId?: string;
  },
): Promise<{
  campaign: import('../shared/adCampaignExport').SuperCrmAdCampaignRecord;
  campaigns: import('../shared/adCampaignExport').SuperCrmAdCampaignRecord[];
}> {
  const res = await authFetch(`/api/admin/super-crm/ads/campaigns/${encodeURIComponent(id)}/record-export`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function deleteSuperCrmAdCampaignApi(id: string): Promise<{
  ok: true;
  campaigns: import('../shared/adCampaignExport').SuperCrmAdCampaignRecord[];
}> {
  const res = await authFetch(`/api/admin/super-crm/ads/campaigns/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}

export async function exportSuperCrmAdCampaignApi(payload: {
  campaignId?: string;
  platform: import('../shared/adCampaignExport').AdPlatform;
  draft: import('../shared/adCampaignExport').AdCampaignDraft;
}): Promise<{
  exported: boolean;
  mode: 'api_created' | 'csv_ready' | 'api_error';
  platform: import('../shared/adCampaignExport').AdPlatform;
  externalCampaignId?: string;
  status?: string;
  message?: string;
  error?: string;
  payloadPreview?: Record<string, unknown>;
  campaign?: import('../shared/adCampaignExport').SuperCrmAdCampaignRecord;
}> {
  const res = await authFetch('/api/admin/super-crm/ads/export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchUiDisplayConfigApi(): Promise<{
  config: import('../shared/uiDisplayConfig').UiDisplayConfig;
}> {
  const res = await fetch('/api/ui/display-config');
  return parseJson(res);
}

export async function updateUiDisplayConfigApi(
  config: Partial<import('../shared/uiDisplayConfig').UiDisplayConfig>,
): Promise<{
  config: import('../shared/uiDisplayConfig').UiDisplayConfig;
}> {
  const res = await authFetch('/api/admin/ui/display-config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
  });
  return parseJson(res);
}

export async function resetUiDisplayConfigApi(): Promise<{
  config: import('../shared/uiDisplayConfig').UiDisplayConfig;
}> {
  const res = await authFetch('/api/admin/ui/display-config/reset', {
    method: 'POST',
  });
  return parseJson(res);
}

export async function saveTenantGoogleSetupApi(
  setup: import('../shared/googleWorkspace').TenantGoogleSetupRecord,
): Promise<{
  setup: import('../shared/googleWorkspace').TenantGoogleSetupRecord;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/tenant/google-setup', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(setup),
  });
  return parseJson(res);
}

export async function fetchTenantTrackingApi(): Promise<{
  tracking: import('../shared/tenantTracking').TenantTrackingPublicConfig;
}> {
  const res = await authFetch('/api/tenant/tracking');
  return parseJson(res);
}

export async function saveTenantTrackingApi(
  payload: import('../shared/tenantTracking').TenantTrackingUpdateInput,
): Promise<{
  tracking: import('../shared/tenantTracking').TenantTrackingPublicConfig;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/tenant/tracking', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function recordTenantTrackingEventApi(
  payload:
    | import('../shared/tenantTracking').TrackingEventName
    | {
        eventName: import('../shared/tenantTracking').TrackingEventName;
        pagePath?: string;
        source?: string;
        value?: number;
        currency?: string;
        clientId?: string;
      },
): Promise<{
  tracking: import('../shared/tenantTracking').TenantTrackingPublicConfig;
  ga4MpDelivered?: boolean;
}> {
  const body = typeof payload === 'string' ? { eventName: payload } : payload;
  const res = await authFetch('/api/tenant/tracking/event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return parseJson(res);
}

export async function fetchSuperCrmTrackingApi(): Promise<
  import('../shared/tenantTracking').SuperCrmTrackingSnapshot
> {
  const res = await authFetch('/api/admin/super-crm/tracking');
  return parseJson(res);
}

export async function saveSuperCrmTenantTrackingApi(
  tenantId: string,
  payload: import('../shared/tenantTracking').TenantTrackingUpdateInput,
): Promise<{
  tracking: import('../shared/tenantTracking').TenantTrackingPublicConfig;
  snapshot: import('../shared/tenantTracking').SuperCrmTrackingSnapshot;
}> {
  const res = await authFetch(`/api/admin/super-crm/tracking/${encodeURIComponent(tenantId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchTenantRetargetingBlueprintApi(tenantId: string): Promise<{
  blueprint: import('../shared/tenantTracking').TenantRetargetingBlueprint;
}> {
  const res = await authFetch(
    `/api/admin/super-crm/tracking/${encodeURIComponent(tenantId)}/retargeting-blueprint`,
  );
  return parseJson(res);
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
  const res = await authFetch(`/api/tenants/${encodeURIComponent(tenantId)}/knowledge`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profile }),
  });
  return parseJson<{ knowledgeBase: TenantKnowledgeBase; tenant: TenantRecord; state: AppStateResponse }>(res);
}

export async function updateTenantBrandApi(
  tenantId: string,
  brand: { brandName: string; brandSubtitle: string },
): Promise<{ brand: { brandName: string; brandSubtitle: string }; tenant: TenantRecord; state: AppStateResponse }> {
  const res = await authFetch(`/api/tenants/${encodeURIComponent(tenantId)}/brand`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(brand),
  });
  return parseJson<{ brand: { brandName: string; brandSubtitle: string }; tenant: TenantRecord; state: AppStateResponse }>(res);
}

export async function scanTenantKnowledgeApi(
  tenantId: string,
  profile?: TenantKnowledgeInput,
): Promise<{ knowledgeBase: TenantKnowledgeBase; tenant: TenantRecord; state: AppStateResponse }> {
  const res = await authFetch(`/api/tenants/${encodeURIComponent(tenantId)}/knowledge/scan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile ? { profile } : {}),
  });
  return parseJson<{ knowledgeBase: TenantKnowledgeBase; tenant: TenantRecord; state: AppStateResponse }>(res);
}

export async function deleteTenantKnowledgeSourceApi(
  tenantId: string,
  sourceId: string,
): Promise<{
  removedCount: number;
  knowledgeBase: TenantKnowledgeBase;
  tenant: TenantRecord;
  state: AppStateResponse;
}> {
  const res = await authFetch(
    `/api/tenants/${encodeURIComponent(tenantId)}/knowledge/sources/${encodeURIComponent(sourceId)}`,
    { method: 'DELETE' },
  );
  return parseJson(res);
}

export async function clearTenantKnowledgeSourcesApi(
  tenantId: string,
): Promise<{
  removedCount: number;
  knowledgeBase: TenantKnowledgeBase;
  tenant: TenantRecord;
  state: AppStateResponse;
}> {
  const res = await authFetch(`/api/tenants/${encodeURIComponent(tenantId)}/knowledge/sources`, {
    method: 'DELETE',
  });
  return parseJson(res);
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
): Promise<{ deleted: boolean; companyName?: string; state: AppStateResponse }> {
  const res = await authFetch(`/api/tenants/${encodeURIComponent(tenantId)}`, {
    method: 'DELETE',
  });
  return parseJson<{ deleted: boolean; companyName?: string; state: AppStateResponse }>(res);
}

export async function generateTenantPasswordResetLinkApi(
  tenantId: string,
  ttlMinutes: number,
): Promise<{
  entry: import('../shared/passwordReset').PasswordResetAuditEntry;
  resetUrl: string;
  expiresInMinutes: number;
}> {
  const res = await authFetch(`/api/admin/tenants/${encodeURIComponent(tenantId)}/password-reset-link`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ttlMinutes }),
  });
  return parseJson(res);
}

export async function recordPasswordResetChannelApi(
  resetId: string,
  channel: import('../shared/passwordReset').PasswordResetChannel,
): Promise<{ entry: import('../shared/passwordReset').PasswordResetAuditEntry }> {
  const res = await authFetch(`/api/admin/password-reset/${encodeURIComponent(resetId)}/channel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ channel }),
  });
  return parseJson(res);
}

export async function fetchPasswordResetHistoryApi(
  tenantId?: string,
): Promise<{ items: import('../shared/passwordReset').PasswordResetAuditEntry[] }> {
  const qs = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : '';
  const res = await authFetch(`/api/admin/password-reset/history${qs}`);
  return parseJson(res);
}

export async function bulkUpdateSelectedTenantsLicenseApi(payload: {
  action: 'renew_30' | 'renew_90' | 'reactivate' | 'suspend' | 'ensure_serial';
  tenantIds: string[];
  force?: boolean;
}): Promise<{
  appliedCount: number;
  skippedIds: string[];
  skippedReasons: string[];
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/admin/tenants/bulk-license', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{
    appliedCount: number;
    skippedIds: string[];
    skippedReasons: string[];
    state: AppStateResponse;
  }>(res);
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
    acceptWallet: boolean;
    acceptCrypto: boolean;
    walletAddress: string;
    supportedNetworks: string[];
    supportedTokens: string[];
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
    stepUpProofToken: string;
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

export async function bulkUpdateCommissionsApi(payload: {
  commissionIds: string[];
  action: 'approve' | 'mark_paid' | 'cancel';
  force?: boolean;
}): Promise<{ updatedCount: number; skippedCount: number; state: AppStateResponse }> {
  const res = await authFetch('/api/admin/commissions/bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{ updatedCount: number; skippedCount: number; state: AppStateResponse }>(res);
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
  options?: { superAdminUrl?: string; supabaseUrl?: string; port?: number; standalone?: boolean },
): Promise<void> {
  const params = new URLSearchParams();
  if (options?.superAdminUrl?.trim()) params.set('superAdminUrl', options.superAdminUrl.trim());
  if (options?.supabaseUrl?.trim()) params.set('supabaseUrl', options.supabaseUrl.trim());
  if (options?.port) params.set('port', String(options.port));
  if (options?.standalone !== undefined) params.set('standalone', options.standalone ? '1' : '0');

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
  options?: { superAdminUrl?: string; supabaseUrl?: string; port?: number; standalone?: boolean },
): Promise<import('../shared/tenantInstaller').TenantInstallerExeMetadata> {
  const params = new URLSearchParams();
  if (options?.superAdminUrl?.trim()) params.set('superAdminUrl', options.superAdminUrl.trim());
  if (options?.supabaseUrl?.trim()) params.set('supabaseUrl', options.supabaseUrl.trim());
  if (options?.port) params.set('port', String(options.port));
  if (options?.standalone !== undefined) params.set('standalone', options.standalone ? '1' : '0');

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
  options?: { superAdminUrl?: string; supabaseUrl?: string; port?: number; standalone?: boolean },
): Promise<{ filename: string; installSerial: string; sha256: string }> {
  const params = new URLSearchParams();
  if (options?.superAdminUrl?.trim()) params.set('superAdminUrl', options.superAdminUrl.trim());
  if (options?.supabaseUrl?.trim()) params.set('supabaseUrl', options.supabaseUrl.trim());
  if (options?.port) params.set('port', String(options.port));
  if (options?.standalone !== undefined) params.set('standalone', options.standalone ? '1' : '0');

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

export async function bulkTenantAiKeysApi(
  tenantId: string,
  payload: { ids: string[]; action: 'enable' | 'disable' | 'delete' },
): Promise<{
  action: 'enable' | 'disable' | 'delete';
  affectedCount: number;
  missingIds: string[];
  state: AppStateResponse;
}> {
  const res = await authFetch(`/api/tenants/${encodeURIComponent(tenantId)}/ai-keys/bulk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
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

export async function bulkTenantWebhooksApi(
  tenantId: string,
  payload: { ids: string[]; action: 'enable' | 'disable' | 'delete' },
): Promise<{
  action: 'enable' | 'disable' | 'delete';
  affectedCount: number;
  missingIds: string[];
  state: AppStateResponse;
}> {
  const res = await authFetch(`/api/tenants/${encodeURIComponent(tenantId)}/webhooks/bulk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function bulkRetryWebhookDeliveriesApi(
  tenantId: string,
  deliveryIds: string[],
): Promise<{
  retriedCount: number;
  deliveredCount: number;
  failedCount: number;
  skippedCount: number;
  deliveries: WebhookDeliveryRecord[];
  state: AppStateResponse;
}> {
  const res = await authFetch(
    `/api/tenants/${encodeURIComponent(tenantId)}/webhooks/deliveries/bulk-retry`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deliveryIds }),
    },
  );
  return parseJson(res);
}

export async function fetchInvoiceById(id: string): Promise<Invoice> {
  const res = await fetch(`/api/invoices/${encodeURIComponent(id)}`);
  return parseJson<Invoice>(res);
}

export async function lookupCepApi(rawCep: string): Promise<{
  cep: string;
  street: string;
  neighborhood: string;
  city: string;
  state: string;
  complement?: string;
}> {
  const digits = rawCep.replace(/\D/g, '').slice(0, 8);
  const res = await authFetch(`/api/cep/${encodeURIComponent(digits)}`);
  return parseJson(res);
}

export async function createLead(payload: {
  name: string;
  phone: string;
  category: string;
  creditAmount: number;
  termMonths: number;
  notes: string;
  customFields?: Record<string, string>;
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
    customFields: Record<string, string>;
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

export async function updateInvoiceApi(
  id: string,
  patch: Partial<{
    customerName: string;
    description: string;
    amount: number;
    dueDate: string;
    status: InvoiceStatus;
  }>,
): Promise<Invoice> {
  const res = await authFetch(`/api/invoices/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson<Invoice>(res);
}

export async function deleteInvoiceApi(
  id: string,
  force = false,
): Promise<{ deletedId: string }> {
  const qs = force ? '?force=true' : '';
  const res = await authFetch(`/api/invoices/${encodeURIComponent(id)}${qs}`, {
    method: 'DELETE',
  });
  return parseJson<{ deletedId: string }>(res);
}

export async function remindInvoiceApi(
  id: string,
  force = false,
): Promise<{ whatsappDelivered: boolean; message: string; state: AppStateResponse }> {
  const res = await authFetch(`/api/invoices/${encodeURIComponent(id)}/remind`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ force }),
  });
  return parseJson(res);
}

export async function bulkUpdateInvoicesApi(payload: {
  invoiceIds: string[];
  action: BulkInvoiceAction;
  force?: boolean;
}): Promise<{
  updatedCount: number;
  remindedCount: number;
  deletedCount?: number;
  skippedCount: number;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/invoices/bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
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

export async function bulkCatalogItemsApi(payload: {
  ids: string[];
  action: 'show' | 'hide' | 'in_stock' | 'out_of_stock' | 'delete';
}): Promise<{
  action: 'show' | 'hide' | 'in_stock' | 'out_of_stock' | 'delete';
  affectedCount: number;
  missingIds: string[];
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/catalog/items/bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{
    action: 'show' | 'hide' | 'in_stock' | 'out_of_stock' | 'delete';
    affectedCount: number;
    missingIds: string[];
    state: AppStateResponse;
  }>(res);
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
    stepUpProofToken: string;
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

export async function clearPixWebhookLogsApi(
  mode: 'simulated' | 'all' = 'simulated',
): Promise<{
  clearedCount: number;
  logs: PixWebhookLogRecord[];
  summary: PixWebhookSummary;
  state: AppStateResponse;
}> {
  const res = await authFetch(`/api/pix/webhook/logs?mode=${encodeURIComponent(mode)}`, {
    method: 'DELETE',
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

export interface QuickCreateAgentPayload {
  agentName: string;
  role: string;
  promptText: string;
  websiteUrl?: string;
  instagramHandle?: string;
  mascotId?: string;
  chipOverrides?: Partial<Record<CreatorToolCategoryId, string>>;
  selectedOptionByCategory?: Partial<Record<CreatorToolCategoryId, string>>;
  connectMercadoPago?: boolean;
  connectGoogleCalendar?: boolean;
  connectCompanySources?: boolean;
  activationMode?: AgentCreatorActivationMode;
}

export async function quickCreateAgentApi(
  payload: QuickCreateAgentPayload,
): Promise<{
  result: SynthesizeAgentResult;
  platformConfig: TenantPlatformConfig;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/agent-studio/quick-create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export interface CustomLeadFieldWritePayload {
  label: string;
  key?: string;
  description?: string;
  type: 'text' | 'number' | 'email' | 'phone' | 'date' | 'select' | 'cpf_cnpj' | 'boolean';
  options?: string[];
  required: boolean;
  assignedAgentId: 'auto' | string;
  enabled: boolean;
  order?: number;
  targetLeadIds?: string[];
  autoFillRule?: {
    autoAsk: boolean;
    askStrategy: 'natural' | 'direct' | 'on_interest';
    triggerStages: Array<'novo' | 'qualificado' | 'simulacao' | 'proposta' | 'fechado'>;
    questionTemplate?: string;
    keywords?: string[];
    overwriteExisting: boolean;
  };
}

export async function createCustomLeadFieldApi(
  payload: CustomLeadFieldWritePayload,
): Promise<{ field: unknown; state: AppStateResponse }> {
  const res = await authFetch('/api/platform/custom-fields', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updateCustomLeadFieldApi(
  fieldId: string,
  patch: Partial<CustomLeadFieldWritePayload>,
): Promise<{ field: unknown; state: AppStateResponse }> {
  const res = await authFetch(`/api/platform/custom-fields/${encodeURIComponent(fieldId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function deleteCustomLeadFieldApi(
  fieldId: string,
): Promise<{ deleted: boolean; state: AppStateResponse }> {
  const res = await authFetch(`/api/platform/custom-fields/${encodeURIComponent(fieldId)}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}

export async function updateLeadCollectionRulesApi(payload: {
  enabled: boolean;
  silentExtractOnly: boolean;
  maxQuestionsPerReply: 1 | 2;
  tone: 'consultivo' | 'objetivo' | 'amigavel';
  respectTriggerStages: boolean;
}): Promise<{ rules: unknown; state: AppStateResponse }> {
  const res = await authFetch('/api/platform/custom-fields/rules', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function applyCustomLeadFieldPresetApi(payload: {
  presetId: string;
  mode: 'merge' | 'replace';
  applyTone?: boolean;
}): Promise<{
  presetId: string;
  presetName: string;
  mode: 'merge' | 'replace';
  createdCount: number;
  totalCount: number;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/platform/custom-fields/apply-preset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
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
  payload: { status: 'approved' | 'dismissed' | 'pending'; suggestedAnswer?: string; enabled?: boolean },
): Promise<{ platformConfig: TenantPlatformConfig; state: AppStateResponse }> {
  const res = await authFetch(`/api/platform/training/${encodeURIComponent(id)}/decision`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function toggleTrainingQaApi(
  id: string,
  enabled: boolean,
): Promise<{ platformConfig: TenantPlatformConfig; state: AppStateResponse }> {
  const res = await authFetch(`/api/platform/training/${encodeURIComponent(id)}/toggle`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled }),
  });
  return parseJson(res);
}

export async function bulkDecideTrainingQaApi(payload: {
  ids: string[];
  action: BulkTrainingAction;
}): Promise<{ affectedCount: number; platformConfig: TenantPlatformConfig; state: AppStateResponse }> {
  const res = await authFetch('/api/platform/training/bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchTeamOpsMetricsApi(): Promise<TeamOpsMetricsResponse> {
  const res = await authFetch('/api/crm/team-metrics');
  return parseJson<TeamOpsMetricsResponse>(res);
}

export async function fetchLeadActivityApi(leadId: string): Promise<{
  leadId: string;
  activityLog: LeadActivityEntry[];
}> {
  const res = await authFetch(`/api/leads/${encodeURIComponent(leadId)}/activity`);
  return parseJson(res);
}

export async function bulkUpdateLeadsApi(payload: {
  leadIds: string[];
  action: BulkLeadAction;
  stage?: LeadStage;
  assignee?: string;
  tags?: string[];
  followUpAt?: string;
}): Promise<{
  updatedCount: number;
  deletedCount: number;
  skippedCount: number;
  errors: Array<{ leadId: string; error: string }>;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/leads/bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function applyLeadRoutingPlanApi(payload: {
  strategy: RoutingStrategy;
  assignments: RoutingAssignmentPayload[];
}): Promise<{
  ok: boolean;
  assignedCount: number;
  skippedCount: number;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/leads/routing/apply', {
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
  triggerType?: 'manual' | 'stage_auto' | 'bulk';
  force?: boolean;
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

export async function sendBulkFollowUpApi(payload: {
  leadIds: string[];
  sessionId: string;
  messageOverrides?: Record<string, string>;
  useStageTemplate?: boolean;
  force?: boolean;
}): Promise<{
  sentCount: number;
  skippedCount: number;
  errorCount: number;
  results: Array<{
    leadId: string;
    leadName: string;
    status: 'sent' | 'skipped' | 'error';
    reason?: string;
    whatsappDelivered?: boolean;
  }>;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/platform/followup/send-bulk', {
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
  force = false,
): Promise<{ campaign: BroadcastCampaign; state: AppStateResponse }> {
  const res = await authFetch(
    `/api/platform/campaigns/${encodeURIComponent(campaignId)}/dispatch`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ force }),
    },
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

export async function runSuperAdminCommandApi(command: string): Promise<{
  result: VegaCommandExecutionResult;
  employeeName: string;
  state?: AppStateResponse;
}> {
  const res = await authFetch('/api/admin/ai-employee/command', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ command }),
  });
  return parseJson(res);
}

export async function askSuperAdminAiApi(question: string): Promise<{
  answer: string;
  answeredAt: string;
  employeeName: string;
  commandResult?: VegaCommandExecutionResult;
  state?: AppStateResponse;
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

export async function bulkDeleteAdminSiteVisitorsApi(visitorIds: string[]): Promise<{
  removedCount: number;
  summary: SiteAnalyticsSummary;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/admin/analytics/visitors/bulk-delete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ visitorIds }),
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

export async function updateStudioInstallerChannelApi(payload: {
  mode: InstallerChannelMode;
  pinnedCommitSha?: string;
  pinnedBranch?: string;
  pinnedReleaseTag?: string;
  pinnedLabel?: string;
}): Promise<{
  channel: InstallerChannelConfig;
  resolved: ResolvedInstallerChannelPayload;
  studio: SuperAdminStudioState;
  overview: StudioTelemetryOverview;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/admin/studio/installer-channel', {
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
  suppliers?: RegisteredSupplier[];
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
  supplierId?: string;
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

export async function bulkDecideBackordersApi(payload: {
  ids: string[];
  action: BulkBackorderAction;
  managerNote?: string;
}): Promise<{
  affectedCount: number;
  action: BulkBackorderAction;
  externalStock: ExternalStockConnectorConfig;
  state: AppStateResponse;
}> {
  const res = await authFetch('/api/integrations/external-stock/backorders/bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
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

export interface DataStackSnapshotResponse {
  envFileExists: boolean;
  envFileUpdatedAt: string | null;
  routing: Record<string, string>;
  providers: Array<
    import('../shared/dataStackConfig').DataStackProviderMeta & {
      evaluation: import('../shared/dataStackConfig').ProviderEvaluation;
    }
  >;
  presets: import('../shared/dataStackConfig').DataStackPreset[];
  itemsByKey: Record<string, import('../shared/envConfig').EnvVarPublicItem>;
  firebaseMeta: {
    projectId: string | null;
    firestoreDatabaseId: string | null;
  };
  localStorageStats: {
    dotDataFiles: number;
    dotDataBytes: number;
    dataFiles: number;
    backupsCount: number;
  };
  summary: {
    totalProviders: number;
    readyCount: number;
    localDefaultCount: number;
    partialCount: number;
    unconfiguredCount: number;
  };
}

export async function fetchAdminDataStackApi(): Promise<DataStackSnapshotResponse> {
  const res = await authFetch('/api/admin/data-stack');
  return parseJson<DataStackSnapshotResponse>(res);
}

export async function probeAdminDataStackApi(
  providerId: import('../shared/dataStackConfig').DataStackProviderId,
): Promise<import('../shared/dataStackConfig').DataStackProbeResult> {
  const res = await authFetch('/api/admin/data-stack/probe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ providerId }),
  });
  return parseJson(res);
}

export interface ScaleStatusSnapshotResponse {
  runtime: {
    ready: boolean;
    status: string;
    activeRequests: number;
    peakConcurrentRequests: number;
    maxConcurrentRequests: number;
    requestsPerMinute: number;
    totalRequests: number;
    total5xx: number;
    shedCount: number;
    uptimeSeconds: number;
    cpuCount: number;
    nodeVersion: string;
    eventLoop: { meanMs: number; p95Ms: number; maxMs: number };
    memory: { rssMb: number; heapUsedMb: number; heapTotalMb: number; externalMb: number };
    persistence: {
      writesTotal: number;
      writesCoalesced: number;
      lastFlushMs: number;
      lastFlushAt: string | null;
      lastFileBytes: number;
      pendingWrite: boolean;
    };
  };
  targetTier: import('../shared/scaleArchitecture').ScaleTierSpec;
  tiers: import('../shared/scaleArchitecture').ScaleTierSpec[];
  checklist: import('../shared/scaleArchitecture').ScaleChecklistItem[];
  itemsByKey: Record<string, import('../shared/envConfig').EnvVarPublicItem>;
  summary: {
    readyCount: number;
    attentionCount: number;
    requiredCount: number;
    scorePercent: number;
  };
}

export async function fetchAdminScaleStatusApi(): Promise<ScaleStatusSnapshotResponse> {
  const res = await authFetch('/api/admin/scale/status');
  return parseJson<ScaleStatusSnapshotResponse>(res);
}

export async function fetchAdminScaleBlueprintApi(
  kind: import('../shared/scaleArchitecture').ScaleBlueprintKind,
  tier: import('../shared/scaleArchitecture').ScaleTierId,
): Promise<{
  kind: import('../shared/scaleArchitecture').ScaleBlueprintKind;
  tier: import('../shared/scaleArchitecture').ScaleTierId;
  filename: string;
  language: string;
  content: string;
}> {
  const params = new URLSearchParams({ tier });
  const res = await authFetch(
    `/api/admin/scale/blueprint/${encodeURIComponent(kind)}?${params.toString()}`,
  );
  return parseJson(res);
}

export interface SupportProgramPublicSnapshotResponse {
  config: import('../shared/supportProgram').SupportProgramConfig;
  collaborators: import('../shared/supportProgram').SupportCollaboratorPublic[];
  selectedCollaborator:
    | (import('../shared/supportProgram').SupportCollaboratorPublic & {
        tierProgress: import('../shared/supportProgram').SupportTierProgress;
        bonusSummary: import('../shared/supportProgram').SupportBonusSummary;
      })
    | null;
  goals: import('../shared/supportProgram').SupportGoal[];
  missions: import('../shared/supportProgram').SupportMission[];
  submissions: import('../shared/supportProgram').SupportMissionSubmission[];
  ledger: import('../shared/supportProgram').SupportBonusLedgerEntry[];
  leaderboard: import('../shared/supportProgram').SupportLeaderboardRow[];
  teamTotals: {
    activeCollaborators: number;
    totalTickets: number;
    avgCsat: number;
    avgSla: number;
    totalBonusPoolCents: number;
  };
}

export interface AdminSupportProgramSnapshotResponse {
  config: import('../shared/supportProgram').SupportProgramConfig;
  collaborators: Array<
    import('../shared/supportProgram').SupportCollaborator & {
      tierProgress: import('../shared/supportProgram').SupportTierProgress;
      bonusSummary: import('../shared/supportProgram').SupportBonusSummary;
    }
  >;
  goals: import('../shared/supportProgram').SupportGoal[];
  missions: import('../shared/supportProgram').SupportMission[];
  submissions: import('../shared/supportProgram').SupportMissionSubmission[];
  ledger: import('../shared/supportProgram').SupportBonusLedgerEntry[];
  leaderboard: import('../shared/supportProgram').SupportLeaderboardRow[];
  pendingSubmissionsCount: number;
}

export async function fetchSupportProgramApi(
  collaboratorId?: string,
): Promise<SupportProgramPublicSnapshotResponse> {
  const query = collaboratorId
    ? `?collaboratorId=${encodeURIComponent(collaboratorId)}`
    : '';
  const res = await fetch(`/api/support-program${query}`);
  return parseJson<SupportProgramPublicSnapshotResponse>(res);
}

export async function submitSupportMissionApi(
  missionId: string,
  payload: {
    collaboratorId: string;
    proofNote: string;
    referenceCode?: string;
  },
): Promise<{
  ok: true;
  submission: import('../shared/supportProgram').SupportMissionSubmission;
  snapshot: SupportProgramPublicSnapshotResponse;
}> {
  const res = await fetch(
    `/api/support-program/missions/${encodeURIComponent(missionId)}/submit`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  return parseJson(res);
}

export interface SupportWorkspaceSnapshotResponse {
  tickets: import('../shared/supportTickets').SupportTicket[];
  macros: import('../shared/supportTickets').SupportMacro[];
  metrics: import('../shared/supportTickets').TicketQueueMetrics;
  shifts: Record<string, import('../shared/supportTickets').SupportShiftRecord>;
  currentShift: import('../shared/supportTickets').SupportShiftStatus;
}

export async function fetchSupportWorkspaceApi(
  collaboratorId?: string,
): Promise<SupportWorkspaceSnapshotResponse> {
  const query = collaboratorId
    ? `?collaboratorId=${encodeURIComponent(collaboratorId)}`
    : '';
  const res = await fetch(`/api/support-workspace${query}`);
  return parseJson<SupportWorkspaceSnapshotResponse>(res);
}

export async function createSupportTicketApi(payload: {
  subject: string;
  tenantName: string;
  contactName: string;
  channel: import('../shared/supportTickets').SupportTicketChannel;
  category: import('../shared/supportTickets').SupportTicketCategory;
  priority: import('../shared/supportTickets').SupportTicketPriority;
  initialMessage: string;
  assignedCollaboratorId?: string | null;
}): Promise<{
  ok: true;
  ticket: import('../shared/supportTickets').SupportTicket;
  snapshot: SupportWorkspaceSnapshotResponse;
}> {
  const res = await fetch('/api/support-workspace/tickets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function assignSupportTicketApi(
  ticketId: string,
  collaboratorId: string | null,
  activeCollaboratorId?: string | null,
): Promise<{
  ok: true;
  ticket: import('../shared/supportTickets').SupportTicket;
  snapshot: SupportWorkspaceSnapshotResponse;
}> {
  const res = await fetch(
    `/api/support-workspace/tickets/${encodeURIComponent(ticketId)}/assign`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ collaboratorId, activeCollaboratorId }),
    },
  );
  return parseJson(res);
}

export async function addSupportTicketMessageApi(
  ticketId: string,
  payload: {
    authorType: 'colaborador' | 'nota_interna';
    authorId: string;
    body: string;
  },
): Promise<{
  ok: true;
  ticket: import('../shared/supportTickets').SupportTicket;
  message: import('../shared/supportTickets').SupportTicketMessage;
  snapshot: SupportWorkspaceSnapshotResponse;
}> {
  const res = await fetch(
    `/api/support-workspace/tickets/${encodeURIComponent(ticketId)}/messages`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  return parseJson(res);
}

export async function updateSupportTicketStatusApi(
  ticketId: string,
  status: import('../shared/supportTickets').SupportTicketStatus,
  actorId: string | null,
): Promise<{
  ok: true;
  ticket: import('../shared/supportTickets').SupportTicket;
  xpAwarded: number;
  snapshot: SupportWorkspaceSnapshotResponse;
}> {
  const res = await fetch(
    `/api/support-workspace/tickets/${encodeURIComponent(ticketId)}/status`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, actorId }),
    },
  );
  return parseJson(res);
}

export async function updateSupportShiftApi(
  collaboratorId: string,
  status: import('../shared/supportTickets').SupportShiftStatus,
): Promise<{
  ok: true;
  snapshot: SupportWorkspaceSnapshotResponse;
}> {
  const res = await fetch('/api/support-workspace/shift', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ collaboratorId, status }),
  });
  return parseJson(res);
}

export async function fetchChangelogFeedApi(
  filter: 'all' | 'feature' | 'fix' = 'all',
): Promise<import('../shared/changelog').ChangelogFeedResponse> {
  const res = await authFetch(`/api/changelog?filter=${encodeURIComponent(filter)}`);
  return parseJson<import('../shared/changelog').ChangelogFeedResponse>(res);
}

export async function refreshChangelogFeedApi(
  filter: 'all' | 'feature' | 'fix' = 'all',
): Promise<import('../shared/changelog').ChangelogFeedResponse> {
  const res = await authFetch(`/api/changelog/refresh?filter=${encodeURIComponent(filter)}`, {
    method: 'POST',
  });
  return parseJson<import('../shared/changelog').ChangelogFeedResponse>(res);
}

export async function fetchAdminSupportProgramApi(): Promise<AdminSupportProgramSnapshotResponse> {
  const res = await authFetch('/api/admin/support-program');
  return parseJson<AdminSupportProgramSnapshotResponse>(res);
}

export async function updateAdminSupportConfigApi(
  payload: Partial<import('../shared/supportProgram').SupportProgramConfig>,
): Promise<AdminSupportProgramSnapshotResponse> {
  const res = await authFetch('/api/admin/support-program/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function createAdminSupportCollaboratorApi(
  payload: Record<string, unknown>,
): Promise<AdminSupportProgramSnapshotResponse> {
  const res = await authFetch('/api/admin/support-program/collaborators', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updateAdminSupportCollaboratorApi(
  id: string,
  payload: Record<string, unknown>,
): Promise<AdminSupportProgramSnapshotResponse> {
  const res = await authFetch(
    `/api/admin/support-program/collaborators/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  return parseJson(res);
}

export async function deleteAdminSupportCollaboratorApi(
  id: string,
): Promise<AdminSupportProgramSnapshotResponse> {
  const res = await authFetch(
    `/api/admin/support-program/collaborators/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  );
  return parseJson(res);
}

export async function createAdminSupportGoalApi(
  payload: Record<string, unknown>,
): Promise<AdminSupportProgramSnapshotResponse> {
  const res = await authFetch('/api/admin/support-program/goals', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updateAdminSupportGoalApi(
  id: string,
  payload: Record<string, unknown>,
): Promise<AdminSupportProgramSnapshotResponse> {
  const res = await authFetch(`/api/admin/support-program/goals/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function deleteAdminSupportGoalApi(
  id: string,
): Promise<AdminSupportProgramSnapshotResponse> {
  const res = await authFetch(`/api/admin/support-program/goals/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}

export async function createAdminSupportMissionApi(
  payload: Record<string, unknown>,
): Promise<AdminSupportProgramSnapshotResponse> {
  const res = await authFetch('/api/admin/support-program/missions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updateAdminSupportMissionApi(
  id: string,
  payload: Record<string, unknown>,
): Promise<AdminSupportProgramSnapshotResponse> {
  const res = await authFetch(
    `/api/admin/support-program/missions/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  return parseJson(res);
}

export async function deleteAdminSupportMissionApi(
  id: string,
): Promise<AdminSupportProgramSnapshotResponse> {
  const res = await authFetch(
    `/api/admin/support-program/missions/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  );
  return parseJson(res);
}

export async function reviewAdminSupportSubmissionApi(
  id: string,
  payload: { decision: 'approved' | 'rejected'; adminNote?: string },
): Promise<AdminSupportProgramSnapshotResponse> {
  const res = await authFetch(
    `/api/admin/support-program/submissions/${encodeURIComponent(id)}/review`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  return parseJson(res);
}

export async function createAdminSupportBonusApi(payload: {
  collaboratorId: string;
  amountCents: number;
  type: import('../shared/supportProgram').SupportBonusType;
  status: import('../shared/supportProgram').SupportBonusStatus;
  description: string;
}): Promise<AdminSupportProgramSnapshotResponse> {
  const res = await authFetch('/api/admin/support-program/bonuses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updateAdminSupportBonusStatusApi(
  id: string,
  status: import('../shared/supportProgram').SupportBonusStatus,
): Promise<AdminSupportProgramSnapshotResponse> {
  const res = await authFetch(
    `/api/admin/support-program/bonuses/${encodeURIComponent(id)}/status`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    },
  );
  return parseJson(res);
}

export interface LicenseTunnelSnapshotResponse {
  config: import('../shared/licenseTunnel').LicenseTunnelPublicConfig;
  machines: import('../shared/licenseTunnel').CompanyLicenseMachine[];
  lastProbe: import('../shared/licenseTunnel').LicenseTunnelProbeResult | null;
  localRuntime: {
    hostname: string;
    platform: string;
    port: number;
    licenseOnlyMode: boolean;
  };
}

export async function fetchLicenseTunnelConfigApi(): Promise<LicenseTunnelSnapshotResponse> {
  const res = await authFetch('/api/admin/license-tunnel/config');
  return parseJson<LicenseTunnelSnapshotResponse>(res);
}

export async function saveLicenseTunnelConfigApi(payload: {
  enabled?: boolean;
  hostMode?: import('../shared/licenseTunnel').LicenseNodeHostMode;
  deployProvider?: import('../shared/licenseDeployProviders').LicenseDeployProviderId;
  subdomain?: string;
  tunnelAuthMode?: import('../shared/licenseTunnel').CloudflareTunnelAuthMode;
  tunnelName?: string;
  localPort?: number;
  licenseOnlyMode?: boolean;
  requireNodeToken?: boolean;
  autoStopAfterValidation?: boolean;
  repoUrl?: string;
  syncSuperAdminUrl?: string;
  activeMachineId?: string | null;
  cloudflareTunnelToken?: string;
  clearCloudflareToken?: boolean;
}): Promise<LicenseTunnelSnapshotResponse> {
  const res = await authFetch('/api/admin/license-tunnel/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<LicenseTunnelSnapshotResponse>(res);
}

export async function rotateLicenseNodeTokenApi(): Promise<{
  ok: true;
  tokenPreview: string;
  newTokenOnce: string;
  snapshot: LicenseTunnelSnapshotResponse;
}> {
  const res = await authFetch('/api/admin/license-tunnel/token/rotate', {
    method: 'POST',
  });
  return parseJson(res);
}

export async function addCompanyLicenseMachineApi(payload: {
  label: string;
  hostname?: string;
  os: import('../shared/licenseTunnel').CompanyMachineOs;
  role: 'primary' | 'backup' | 'ondemand';
  localPort: number;
  notes?: string;
}): Promise<{
  ok: true;
  machine: import('../shared/licenseTunnel').CompanyLicenseMachine;
  snapshot: LicenseTunnelSnapshotResponse;
}> {
  const res = await authFetch('/api/admin/license-tunnel/machines', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function deleteCompanyLicenseMachineApi(machineId: string): Promise<{
  deleted: boolean;
  snapshot: LicenseTunnelSnapshotResponse;
}> {
  const res = await authFetch(`/api/admin/license-tunnel/machines/${encodeURIComponent(machineId)}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}

export async function probeLicenseTunnelSubdomainApi(subdomain?: string): Promise<{
  probe: import('../shared/licenseTunnel').LicenseTunnelProbeResult;
  snapshot: LicenseTunnelSnapshotResponse;
}> {
  const res = await authFetch('/api/admin/license-tunnel/probe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(subdomain ? { subdomain } : {}),
  });
  return parseJson(res);
}

export async function downloadLicenseNodeScriptApi(
  target: import('../shared/licenseDeployProviders').ExtendedLicenseScriptTarget,
): Promise<{ filename: string; content: string; contentType: string }> {
  const res = await authFetch(`/api/admin/license-tunnel/script?target=${encodeURIComponent(target)}`);
  return parseJson(res);
}

export async function downloadLicenseProviderKitZipApi(
  providerId: import('../shared/licenseDeployProviders').LicenseDeployProviderId,
): Promise<void> {
  const res = await authFetch(
    `/api/admin/license-tunnel/deploy-kit/${encodeURIComponent(providerId)}/zip`,
  );
  if (!res.ok) {
    let errMsg = `Erro ao gerar kit ZIP (HTTP ${res.status})`;
    try {
      const json = (await res.json()) as { error?: string };
      if (json?.error) errMsg = json.error;
    } catch {
      // ignore non-JSON body
    }
    throw new Error(errMsg);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `kit-licencas-${providerId}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function fetchInstaboxStatusApi(
  live = true,
): Promise<import('../shared/instabox').InstaboxStatusResponse> {
  const res = await authFetch(`/api/admin/instabox/status?live=${live ? '1' : '0'}`);
  return parseJson(res);
}

export async function startInstaboxMachineApi(payload?: {
  machineId?: string;
  machineName?: string;
  autoStopAfterSec?: number;
}): Promise<{
  ok: true;
  started: boolean;
  action: 'start' | 'resume' | 'already_running';
  machine: import('../shared/instabox').InstaboxMachineInfo;
  durationMs: number;
  status: import('../shared/instabox').InstaboxStatusResponse;
}> {
  const res = await authFetch('/api/admin/instabox/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload ?? {}),
  });
  return parseJson(res);
}

export async function stopInstaboxMachineApi(payload?: {
  machineId?: string;
  machineName?: string;
  mode?: import('../shared/instabox').InstaboxShutdownMode;
}): Promise<{
  ok: true;
  stopped: boolean;
  action: 'stop' | 'suspend' | 'already_stopped';
  machine: import('../shared/instabox').InstaboxMachineInfo;
  durationMs: number;
  status: import('../shared/instabox').InstaboxStatusResponse;
}> {
  const res = await authFetch('/api/admin/instabox/stop', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload ?? {}),
  });
  return parseJson(res);
}

export async function validateLicenseViaInstaboxApi(payload: {
  licenseKey: string;
  installSerial?: string;
}): Promise<{
  found: boolean;
  serialVerified: boolean;
  tenant: TenantRecord | null;
  validation: LicenseValidationResult;
  instabox: import('../shared/instabox').InstaboxLifecycleReceipt;
  status: import('../shared/instabox').InstaboxStatusResponse;
}> {
  const res = await authFetch('/api/admin/instabox/validate-license', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchLicenseFleetAuditApi(): Promise<{
  report: import('../shared/licenseFleetAudit').LicenseFleetAuditReport | null;
  snapshot: LicenseTunnelSnapshotResponse;
}> {
  const res = await authFetch('/api/admin/license-tunnel/audit');
  return parseJson(res);
}

export async function runLicenseFleetAuditApi(options?: {
  liveProbe?: boolean;
  liveInstabox?: boolean;
}): Promise<{
  report: import('../shared/licenseFleetAudit').LicenseFleetAuditReport;
  snapshot: LicenseTunnelSnapshotResponse;
}> {
  const res = await authFetch('/api/admin/license-tunnel/audit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(options ?? {}),
  });
  return parseJson(res);
}

// =========================================================================
// Production Environment Control Center APIs
// =========================================================================
export interface ProductionControlSnapshotResponse {
  config: import('../shared/productionControl').ProductionControlConfig;
  publicStatus: import('../shared/productionControl').PublicProductionStatus;
  metrics: import('../shared/productionControl').ProductionRuntimeMetrics;
  readiness: import('../shared/productionControl').ProductionReadinessReport;
  auditLog: import('../shared/productionControl').ProductionChangeEvent[];
  backups: import('../shared/productionControl').ProductionBackupRecord[];
}

export async function fetchPublicProductionStatusApi(): Promise<
  import('../shared/productionControl').PublicProductionStatus
> {
  const res = await fetch('/api/production/status');
  return parseJson(res);
}

export async function fetchAdminProductionStateApi(): Promise<ProductionControlSnapshotResponse> {
  const res = await authFetch('/api/admin/production/state');
  return parseJson(res);
}

export async function saveAdminProductionConfigApi(
  patch: Partial<import('../shared/productionControl').ProductionControlConfig>,
): Promise<ProductionControlSnapshotResponse> {
  const res = await authFetch('/api/admin/production/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function toggleAdminMaintenanceModeApi(payload: {
  maintenanceMode: boolean;
  maintenanceTitle?: string;
  maintenanceMessage?: string;
  maintenanceEta?: string;
}): Promise<ProductionControlSnapshotResponse> {
  const res = await authFetch('/api/admin/production/maintenance', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updateAdminKillSwitchesApi(
  payload:
    | { preset: 'restore_all' | 'emergency_pause_outbound' }
    | Partial<
        Record<import('../shared/productionControl').ProductionSubsystemKey, boolean>
      >,
): Promise<ProductionControlSnapshotResponse> {
  const res = await authFetch('/api/admin/production/kill-switches', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function createAdminProductionBackupApi(): Promise<{
  record: import('../shared/productionControl').ProductionBackupRecord;
  snapshot: ProductionControlSnapshotResponse;
}> {
  const res = await authFetch('/api/admin/production/backup', {
    method: 'POST',
  });
  return parseJson(res);
}

export async function downloadAdminProductionBackupApi(filename: string): Promise<void> {
  const res = await authFetch(`/api/admin/production/backups/${encodeURIComponent(filename)}`);
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({ error: 'Falha ao baixar backup.' }));
    throw new Error(
      typeof (errBody as { error?: string }).error === 'string'
        ? (errBody as { error: string }).error
        : 'Falha ao baixar backup.',
    );
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function resetAdminProductionDefaultsApi(): Promise<ProductionControlSnapshotResponse> {
  const res = await authFetch('/api/admin/production/reset-defaults', {
    method: 'POST',
  });
  return parseJson(res);
}

// =========================================================================
// Super Admin Operational Toolkit APIs
// =========================================================================
export async function fetchAdminToolsDiagnosticsApi(): Promise<
  import('../shared/adminTools').AdminDiagnosticsSnapshot
> {
  const res = await authFetch('/api/admin/tools/diagnostics');
  return parseJson(res);
}

export async function runBulkLicenseToolApi(
  payload: import('../shared/adminTools').BulkLicenseOperationInput,
): Promise<{
  ok: true;
  dryRun: boolean;
  appliedCount: number;
  plan: import('../shared/adminTools').BulkLicensePlanResult;
}> {
  const res = await authFetch('/api/admin/tools/bulk-licenses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function downloadAdminExportApi(
  dataset: 'tenants_csv' | 'billing_csv' | 'executive_json',
): Promise<string> {
  const res = await authFetch(`/api/admin/tools/export/${encodeURIComponent(dataset)}`);
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({ error: 'Falha ao exportar relatório.' }));
    throw new Error(
      typeof (errBody as { error?: string }).error === 'string'
        ? (errBody as { error: string }).error
        : 'Falha ao exportar relatório.',
    );
  }
  const disp = res.headers.get('content-disposition') || '';
  const match = disp.match(/filename="([^"]+)"/);
  const filename = match?.[1] || `zapsaas-${dataset}.${dataset.endsWith('json') ? 'json' : 'csv'}`;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return filename;
}

export async function runAdminCleanupToolApi(payload: {
  action: import('../shared/adminTools').AdminCleanupAction;
  keepLatest?: number;
  keepPerTenant?: number;
}): Promise<{
  ok: true;
  action: import('../shared/adminTools').AdminCleanupAction;
  summary: string;
  removedCount: number;
  reclaimedBytes: number;
  diagnostics: import('../shared/adminTools').AdminDiagnosticsSnapshot;
}> {
  const res = await authFetch('/api/admin/tools/cleanup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function generateAdminSecretApi(
  preset: import('../shared/adminTools').AdminSecretPreset,
): Promise<{
  preset: import('../shared/adminTools').AdminSecretPreset;
  secret: string;
  entropyBits: number;
  generatedAt: string;
}> {
  const res = await authFetch('/api/admin/tools/generate-secret', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ preset }),
  });
  return parseJson(res);
}

// =========================================================================
// Global Telemetry Center APIs
// =========================================================================
export async function fetchGlobalTelemetrySnapshotApi(
  liveInstabox = false,
): Promise<import('../shared/globalTelemetry').GlobalTelemetrySnapshot> {
  const res = await authFetch(
    `/api/admin/telemetry/global?liveInstabox=${liveInstabox ? '1' : '0'}`,
  );
  return parseJson(res);
}

export async function resetGlobalHttpTelemetryApi(): Promise<
  import('../shared/globalTelemetry').GlobalTelemetrySnapshot
> {
  const res = await authFetch('/api/admin/telemetry/reset-http', {
    method: 'POST',
  });
  return parseJson(res);
}

// =========================================================================
// Active Alerts & Multi-Company Automation Hub APIs
// =========================================================================
export async function fetchAutomationAlertsStateApi(): Promise<
  import('../shared/automationAlertsHub').AutomationAlertsHubState
> {
  const res = await authFetch('/api/admin/automations-alerts/state');
  return parseJson(res);
}

export async function updateAutomationAlertsSettingsApi(payload: {
  techCompanyName?: string;
  autoEvaluateEnabled?: boolean;
}): Promise<import('../shared/automationAlertsHub').AutomationAlertsHubState> {
  const res = await authFetch('/api/admin/automations-alerts/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function createAlertChannelApi(payload: {
  name: string;
  platform: import('../shared/automationAlertsHub').AlertChannelPlatform;
  endpointUrl: string;
  minSeverity?: import('../shared/automationAlertsHub').AlertSeverity;
  secret?: string;
  enabled?: boolean;
}): Promise<{
  channel: import('../shared/automationAlertsHub').AlertChannelRecord;
  state: import('../shared/automationAlertsHub').AutomationAlertsHubState;
}> {
  const res = await authFetch('/api/admin/automations-alerts/channels', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updateAlertChannelApi(
  id: string,
  payload: {
    name?: string;
    enabled?: boolean;
    minSeverity?: import('../shared/automationAlertsHub').AlertSeverity;
    endpointUrl?: string;
    secret?: string;
    clearSecret?: boolean;
  },
): Promise<{
  channel: import('../shared/automationAlertsHub').AlertChannelRecord;
  state: import('../shared/automationAlertsHub').AutomationAlertsHubState;
}> {
  const res = await authFetch(`/api/admin/automations-alerts/channels/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function deleteAlertChannelApi(id: string): Promise<{
  ok: true;
  state: import('../shared/automationAlertsHub').AutomationAlertsHubState;
}> {
  const res = await authFetch(`/api/admin/automations-alerts/channels/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}

export async function testAlertChannelApi(id: string): Promise<{
  channel: import('../shared/automationAlertsHub').AlertChannelRecord;
  delivery: import('../shared/automationAlertsHub').AlertDeliveryLogItem;
  state: import('../shared/automationAlertsHub').AutomationAlertsHubState;
}> {
  const res = await authFetch(
    `/api/admin/automations-alerts/channels/${encodeURIComponent(id)}/test`,
    { method: 'POST' },
  );
  return parseJson(res);
}

export async function updateAlertRuleApi(
  id: string,
  payload: {
    enabled?: boolean;
    threshold?: number;
    cooldownMinutes?: number;
    severity?: import('../shared/automationAlertsHub').AlertSeverity;
  },
): Promise<{
  rule: import('../shared/automationAlertsHub').AlertRuleRecord;
  state: import('../shared/automationAlertsHub').AutomationAlertsHubState;
}> {
  const res = await authFetch(`/api/admin/automations-alerts/rules/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function evaluateActiveAlertsApi(dryRun = false): Promise<{
  evaluatedAt: string;
  findings: import('../shared/automationAlertsHub').EvaluatedAlertFinding[];
  dispatchedCount: number;
  deliveries: import('../shared/automationAlertsHub').AlertDeliveryLogItem[];
  state: import('../shared/automationAlertsHub').AutomationAlertsHubState;
}> {
  const res = await authFetch('/api/admin/automations-alerts/evaluate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dryRun }),
  });
  return parseJson(res);
}

export async function createAutomationBlueprintApi(payload: {
  name: string;
  description: string;
  providerCompany?: string;
  platform: import('../shared/automationAlertsHub').AutomationPlatformId;
  category: import('../shared/automationAlertsHub').AutomationCategoryId;
  triggerEvent: string;
  endpointUrl: string;
  scope?: import('../shared/automationAlertsHub').AutomationScope;
  targetTenantIds?: string[];
  autoProvisionNewTenants?: boolean;
  offerTier?: import('../shared/automationAlertsHub').AutomationOfferTier;
  secret?: string;
  enabled?: boolean;
}): Promise<{
  blueprint: import('../shared/automationAlertsHub').AutomationHubBlueprint;
  state: import('../shared/automationAlertsHub').AutomationAlertsHubState;
}> {
  const res = await authFetch('/api/admin/automations-alerts/blueprints', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updateAutomationBlueprintApi(
  id: string,
  payload: {
    name?: string;
    description?: string;
    providerCompany?: string;
    endpointUrl?: string;
    triggerEvent?: string;
    scope?: import('../shared/automationAlertsHub').AutomationScope;
    targetTenantIds?: string[];
    autoProvisionNewTenants?: boolean;
    offerTier?: import('../shared/automationAlertsHub').AutomationOfferTier;
    enabled?: boolean;
    secret?: string;
    clearSecret?: boolean;
  },
): Promise<{
  blueprint: import('../shared/automationAlertsHub').AutomationHubBlueprint;
  state: import('../shared/automationAlertsHub').AutomationAlertsHubState;
}> {
  const res = await authFetch(
    `/api/admin/automations-alerts/blueprints/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  return parseJson(res);
}

export async function deleteAutomationBlueprintApi(id: string): Promise<{
  ok: true;
  state: import('../shared/automationAlertsHub').AutomationAlertsHubState;
}> {
  const res = await authFetch(
    `/api/admin/automations-alerts/blueprints/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  );
  return parseJson(res);
}

export async function deployAutomationBlueprintApi(
  id: string,
  payload?: { forceAllTenants?: boolean; targetTenantIds?: string[] },
): Promise<{
  blueprint: import('../shared/automationAlertsHub').AutomationHubBlueprint;
  deployedCount: number;
  tenantNames: string[];
  state: import('../shared/automationAlertsHub').AutomationAlertsHubState;
}> {
  const res = await authFetch(
    `/api/admin/automations-alerts/blueprints/${encodeURIComponent(id)}/deploy`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload ?? {}),
    },
  );
  return parseJson(res);
}

export async function testAutomationBlueprintApi(id: string): Promise<{
  blueprint: import('../shared/automationAlertsHub').AutomationHubBlueprint;
  delivery: import('../shared/automationAlertsHub').AlertDeliveryLogItem;
  state: import('../shared/automationAlertsHub').AutomationAlertsHubState;
}> {
  const res = await authFetch(
    `/api/admin/automations-alerts/blueprints/${encodeURIComponent(id)}/test`,
    { method: 'POST' },
  );
  return parseJson(res);
}

export async function fetchCloudSyncBundleApi(): Promise<{
  generatedAt: string;
  snapshots: import('../shared/automationAlertsHub').CloudControlSnapshotPayload[];
  blueprints: import('../shared/automationAlertsHub').CloudAutomationBlueprintPayload[];
}> {
  const res = await authFetch('/api/admin/automations-alerts/cloud-sync-bundle');
  return parseJson(res);
}

// =========================================================================
// Tenant Mascot Sales Trainer & Conversion Brain APIs
// =========================================================================
export type MascotBrainResponse = {
  brain: import('../shared/mascotSalesBrain').TenantMascotSalesBrain;
  readiness: import('../shared/mascotSalesBrain').MascotReadinessReport;
};

export async function fetchMascotBrainApi(): Promise<MascotBrainResponse> {
  const res = await authFetch('/api/mascot-brain');
  return parseJson(res);
}

export async function updateMascotProfileApi(
  patch: Partial<import('../shared/mascotSalesBrain').MascotSalesProfile>,
): Promise<MascotBrainResponse> {
  const res = await authFetch('/api/mascot-brain/profile', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function addMascotCommandApi(payload: {
  commandText: string;
  priority?: import('../shared/mascotSalesBrain').MascotCommandPriority;
  category?: import('../shared/mascotSalesBrain').MascotCommandCategory;
}): Promise<
  MascotBrainResponse & { command: import('../shared/mascotSalesBrain').MascotDirectCommand }
> {
  const res = await authFetch('/api/mascot-brain/commands', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updateMascotCommandApi(
  id: string,
  patch: {
    active?: boolean;
    priority?: import('../shared/mascotSalesBrain').MascotCommandPriority;
    commandText?: string;
  },
): Promise<MascotBrainResponse> {
  const res = await authFetch(`/api/mascot-brain/commands/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function deleteMascotCommandApi(id: string): Promise<MascotBrainResponse> {
  const res = await authFetch(`/api/mascot-brain/commands/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}

export async function addMascotTextMaterialApi(payload: {
  presetId?: string;
  title?: string;
  type?: import('../shared/mascotSalesBrain').TrainingMaterialType;
  summary?: string;
  content?: string;
}): Promise<
  MascotBrainResponse & { material: import('../shared/mascotSalesBrain').MascotTrainingMaterial }
> {
  const res = await authFetch('/api/mascot-brain/materials/text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function uploadMascotFileMaterialApi(payload: {
  fileName: string;
  mimeType?: string;
  base64Content: string;
  title?: string;
  type?: import('../shared/mascotSalesBrain').TrainingMaterialType;
}): Promise<
  MascotBrainResponse & { material: import('../shared/mascotSalesBrain').MascotTrainingMaterial }
> {
  const res = await authFetch('/api/mascot-brain/materials/file', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function ingestMascotUrlMaterialApi(payload: {
  url: string;
  title?: string;
  type?: import('../shared/mascotSalesBrain').TrainingMaterialType;
}): Promise<
  MascotBrainResponse & { material: import('../shared/mascotSalesBrain').MascotTrainingMaterial }
> {
  const res = await authFetch('/api/mascot-brain/materials/url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function toggleMascotMaterialApi(
  id: string,
  enabled: boolean,
): Promise<MascotBrainResponse> {
  const res = await authFetch(`/api/mascot-brain/materials/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled }),
  });
  return parseJson(res);
}

export async function deleteMascotMaterialApi(id: string): Promise<MascotBrainResponse> {
  const res = await authFetch(`/api/mascot-brain/materials/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}

export async function addMascotObjectionApi(payload: {
  triggerPhrase: string;
  triggerKeywords?: string[];
  winningResponse: string;
  closingQuestion?: string;
}): Promise<
  MascotBrainResponse & { objection: import('../shared/mascotSalesBrain').SalesObjectionPlaybook }
> {
  const res = await authFetch('/api/mascot-brain/objections', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function toggleMascotObjectionApi(
  id: string,
  enabled: boolean,
): Promise<MascotBrainResponse> {
  const res = await authFetch(`/api/mascot-brain/objections/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled }),
  });
  return parseJson(res);
}

export async function deleteMascotObjectionApi(id: string): Promise<MascotBrainResponse> {
  const res = await authFetch(`/api/mascot-brain/objections/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}

export async function bulkMascotCommandsApi(payload: {
  ids: string[];
  action: BulkToggleDeleteAction;
}): Promise<MascotBrainResponse & { affectedCount: number }> {
  const res = await authFetch('/api/mascot-brain/commands/bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function bulkMascotMaterialsApi(payload: {
  ids: string[];
  action: BulkToggleDeleteAction;
}): Promise<MascotBrainResponse & { affectedCount: number }> {
  const res = await authFetch('/api/mascot-brain/materials/bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function bulkMascotObjectionsApi(payload: {
  ids: string[];
  action: BulkToggleDeleteAction;
}): Promise<MascotBrainResponse & { affectedCount: number }> {
  const res = await authFetch('/api/mascot-brain/objections/bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function runMascotSparringApi(payload: {
  buyerMessage: string;
  buyerName?: string;
}): Promise<
  MascotBrainResponse & { turn: import('../shared/mascotSalesBrain').SparringTurnRecord }
> {
  const res = await authFetch('/api/mascot-brain/sparring', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function clearMascotSparringApi(): Promise<MascotBrainResponse> {
  const res = await authFetch('/api/mascot-brain/sparring', {
    method: 'DELETE',
  });
  return parseJson(res);
}

// =========================================================================
// Developer Portal, Docs, Scoped Tokens & Add-ons API
// =========================================================================
export async function fetchDevPortalStateApi(): Promise<
  import('../shared/devPortal').DevPortalStatePayload
> {
  const res = await authFetch('/api/dev-portal/state');
  return parseJson(res);
}

export async function updateDevPortalSettingsApi(
  patch: Partial<import('../shared/devPortal').DevEnvironmentSettings>,
): Promise<import('../shared/devPortal').DevPortalStatePayload> {
  const res = await authFetch('/api/dev-portal/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function createDevTokenApi(payload: {
  name: string;
  scopes: import('../shared/devPortal').DevTokenScope[];
  environment?: import('../shared/devPortal').DevEnvironmentMode;
}): Promise<
  import('../shared/devPortal').DevPortalStatePayload & {
    token: import('../shared/devPortal').DevApiTokenSummary;
    plaintextTokenOnce: string;
  }
> {
  const res = await authFetch('/api/dev-portal/tokens', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function deleteDevTokenApi(
  id: string,
): Promise<import('../shared/devPortal').DevPortalStatePayload> {
  const res = await authFetch(`/api/dev-portal/tokens/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}

export async function createDevAddonApi(
  payload: import('../shared/devPortal').DevAddonInput,
): Promise<
  import('../shared/devPortal').DevPortalStatePayload & {
    addon: import('../shared/devPortal').DevAddonRecord;
    signingSecretOnce: string;
  }
> {
  const res = await authFetch('/api/dev-portal/addons', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updateDevAddonApi(
  id: string,
  patch: Partial<import('../shared/devPortal').DevAddonInput> & { enabled?: boolean },
): Promise<import('../shared/devPortal').DevPortalStatePayload> {
  const res = await authFetch(`/api/dev-portal/addons/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function deleteDevAddonApi(
  id: string,
): Promise<import('../shared/devPortal').DevPortalStatePayload> {
  const res = await authFetch(`/api/dev-portal/addons/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}

export async function testDevAddonApi(
  id: string,
): Promise<
  import('../shared/devPortal').DevPortalStatePayload & {
    result: import('../shared/devPortal').DevAddonTestResult;
  }
> {
  const res = await authFetch(`/api/dev-portal/addons/${encodeURIComponent(id)}/test`, {
    method: 'POST',
  });
  return parseJson(res);
}

export async function bulkDeleteDevTokensApi(
  ids: string[],
): Promise<import('../shared/devPortal').DevPortalStatePayload & { affectedCount: number }> {
  const res = await authFetch('/api/dev-portal/tokens/bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids, action: 'revoke' }),
  });
  return parseJson(res);
}

export async function bulkMutateDevAddonsApi(
  ids: string[],
  action: import('../shared/devPortal').BulkDevAddonAction,
): Promise<
  import('../shared/devPortal').DevPortalStatePayload & {
    affectedCount: number;
    action: import('../shared/devPortal').BulkDevAddonAction;
  }
> {
  const res = await authFetch('/api/dev-portal/addons/bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids, action }),
  });
  return parseJson(res);
}

export async function rotateDevAddonSecretApi(
  id: string,
): Promise<
  import('../shared/devPortal').DevPortalStatePayload & {
    addon: import('../shared/devPortal').DevAddonRecord;
    signingSecretOnce: string;
  }
> {
  const res = await authFetch(`/api/dev-portal/addons/${encodeURIComponent(id)}/rotate-secret`, {
    method: 'POST',
  });
  return parseJson(res);
}

export async function executeSafeGetEndpointApi(
  path: string,
): Promise<{ status: number; ok: boolean; latencyMs: number; body: unknown }> {
  if (!path.startsWith('/api/')) {
    throw new Error('Apenas rotas internas /api/* podem ser testadas ao vivo.');
  }
  const startedAt = performance.now();
  const res = await authFetch(path);
  const latencyMs = Math.round(performance.now() - startedAt);
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = await res.text();
  }
  return { status: res.status, ok: res.ok, latencyMs, body };
}

export async function fetchTenantApkMetadataApi(
  tenantId: string,
): Promise<import('../shared/tenantApk').TenantAndroidAppMetadata> {
  const res = await authFetch(`/api/tenants/${encodeURIComponent(tenantId)}/apk/config`);
  const data = (await parseJson(res)) as {
    metadata: import('../shared/tenantApk').TenantAndroidAppMetadata;
  };
  return data.metadata;
}

export async function saveTenantApkConfigApi(
  tenantId: string,
  patch: Partial<import('../shared/tenantApk').TenantAndroidAppConfig>,
): Promise<import('../shared/tenantApk').TenantAndroidAppMetadata> {
  const res = await authFetch(`/api/tenants/${encodeURIComponent(tenantId)}/apk/config`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const data = (await parseJson(res)) as {
    ok: boolean;
    metadata: import('../shared/tenantApk').TenantAndroidAppMetadata;
  };
  return data.metadata;
}

export async function downloadTenantApkKitZip(
  tenantId: string,
  fallbackFilename: string,
  buildId?: string,
): Promise<{ filename: string; packageId: string; version: string }> {
  const qs = buildId ? `?buildId=${encodeURIComponent(buildId)}` : '';
  const res = await authFetch(`/api/tenants/${encodeURIComponent(tenantId)}/android-apk-kit.zip${qs}`);
  if (!res.ok) {
    let errMsg = `Erro ao gerar kit APK Android (HTTP ${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) errMsg = data.error;
    } catch {
      // ignore non-json
    }
    throw new Error(errMsg);
  }
  const packageId = res.headers.get('X-Apk-Package-Id') ?? '';
  const version = res.headers.get('X-Apk-Version') ?? '';
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fallbackFilename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  return { filename: fallbackFilename, packageId, version };
}

export interface TenantApkBuildsResponse {
  builds: import('../shared/tenantApk').TenantApkBuildRecord[];
  summary: import('../shared/tenantApk').ApkBuildsSummary;
  metadata: import('../shared/tenantApk').TenantAndroidAppMetadata;
}

export async function fetchTenantApkBuildsApi(
  tenantId: string,
): Promise<TenantApkBuildsResponse> {
  const res = await authFetch(`/api/tenants/${encodeURIComponent(tenantId)}/apk/builds`);
  return (await parseJson(res)) as TenantApkBuildsResponse;
}

export async function createTenantApkBuildApi(
  tenantId: string,
  payload: {
    versionName: string;
    versionCode: number;
    channel: import('../shared/tenantApk').ApkBuildChannel;
    status: import('../shared/tenantApk').ApkBuildStatus;
    defaultSection: import('../shared/tenantApk').TenantApkDefaultSection;
    packageId?: string;
    releaseNotes?: string;
    externalApkUrl?: string;
    sha256Checksum?: string;
    fileSizeMb?: number | string;
  },
): Promise<{
  ok: boolean;
  build: import('../shared/tenantApk').TenantApkBuildRecord;
  builds: import('../shared/tenantApk').TenantApkBuildRecord[];
  summary: import('../shared/tenantApk').ApkBuildsSummary;
}> {
  const res = await authFetch(`/api/tenants/${encodeURIComponent(tenantId)}/apk/builds`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updateTenantApkBuildApi(
  tenantId: string,
  buildId: string,
  patch: Partial<{
    channel: import('../shared/tenantApk').ApkBuildChannel;
    status: import('../shared/tenantApk').ApkBuildStatus;
    defaultSection: import('../shared/tenantApk').TenantApkDefaultSection;
    releaseNotes: string;
    externalApkUrl: string;
    sha256Checksum: string;
    fileSizeMb: number | string;
    archivePreviousInChannel: boolean;
  }>,
): Promise<{
  ok: boolean;
  build: import('../shared/tenantApk').TenantApkBuildRecord;
  builds: import('../shared/tenantApk').TenantApkBuildRecord[];
  summary: import('../shared/tenantApk').ApkBuildsSummary;
}> {
  const res = await authFetch(
    `/api/tenants/${encodeURIComponent(tenantId)}/apk/builds/${encodeURIComponent(buildId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    },
  );
  return parseJson(res);
}

export async function deleteTenantApkBuildApi(
  tenantId: string,
  buildId: string,
): Promise<{
  ok: boolean;
  builds: import('../shared/tenantApk').TenantApkBuildRecord[];
  summary: import('../shared/tenantApk').ApkBuildsSummary;
}> {
  const res = await authFetch(
    `/api/tenants/${encodeURIComponent(tenantId)}/apk/builds/${encodeURIComponent(buildId)}`,
    { method: 'DELETE' },
  );
  return parseJson(res);
}

export async function trackTenantApkBuildDownloadApi(
  tenantId: string,
  buildId: string,
): Promise<{
  ok: boolean;
  build: import('../shared/tenantApk').TenantApkBuildRecord;
  summary: import('../shared/tenantApk').ApkBuildsSummary;
}> {
  const res = await authFetch(
    `/api/tenants/${encodeURIComponent(tenantId)}/apk/builds/${encodeURIComponent(buildId)}/track-download`,
    { method: 'POST' },
  );
  return parseJson(res);
}

export async function downloadTenantAssetLinksApi(
  tenantId: string,
  slug: string,
): Promise<void> {
  const res = await authFetch(`/api/tenants/${encodeURIComponent(tenantId)}/apk/assetlinks.json`);
  if (!res.ok) {
    let errMsg = `Erro ao baixar assetlinks.json (HTTP ${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) errMsg = data.error;
    } catch {
      // ignore non-json
    }
    throw new Error(errMsg);
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = `assetlinks-${slug}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

// ===== Internal Collaborator Chat API (Tenant-Scoped) =====
export async function fetchTeamChatSnapshotApi(): Promise<
  import('../shared/teamChat').TenantTeamChatSnapshot
> {
  const res = await authFetch('/api/team-chat');
  return parseJson(res);
}

export async function addTeamChatMemberApi(payload: {
  name: string;
  role: string;
  email?: string;
}): Promise<{ member: import('../shared/teamChat').TeamChatMember }> {
  const res = await authFetch('/api/team-chat/members', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function removeTeamChatMemberApi(memberId: string): Promise<{ ok: boolean }> {
  const res = await authFetch(`/api/team-chat/members/${encodeURIComponent(memberId)}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}

export async function createOrGetTeamChatChannelApi(payload: {
  kind: 'canal' | 'dm';
  name?: string;
  topic?: string;
  actorMemberId?: string;
  targetMemberId?: string;
}): Promise<{ channel: import('../shared/teamChat').TeamChatChannel; created: boolean }> {
  const res = await authFetch('/api/team-chat/channels', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function sendTeamChatMessageApi(
  channelId: string,
  payload: {
    text: string;
    authorId?: string;
    authorName?: string;
    authorRole?: string;
    linkedLeadId?: string;
    clientMessageId?: string;
  },
): Promise<{
  message: import('../shared/teamChat').TeamChatMessage;
  channel: import('../shared/teamChat').TeamChatChannel;
  deduplicated: boolean;
}> {
  const res = await authFetch(
    `/api/team-chat/channels/${encodeURIComponent(channelId)}/messages`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  return parseJson(res);
}

export async function deleteTeamChatMessageApi(
  channelId: string,
  messageId: string,
): Promise<{ ok: boolean }> {
  const res = await authFetch(
    `/api/team-chat/channels/${encodeURIComponent(channelId)}/messages/${encodeURIComponent(messageId)}`,
    { method: 'DELETE' },
  );
  return parseJson(res);
}

export async function markTeamChatChannelReadApi(
  channelId: string,
): Promise<{ ok: boolean; readAt: string }> {
  const res = await authFetch(
    `/api/team-chat/channels/${encodeURIComponent(channelId)}/read`,
    { method: 'POST' },
  );
  return parseJson(res);
}

export async function updateTeamChatMemberStatusApi(
  memberId: string,
  payload: {
    status: import('../shared/teamChat').TeamChatMemberStatus;
    statusText: string;
  },
): Promise<{ member: import('../shared/teamChat').TeamChatMember }> {
  const res = await authFetch(
    `/api/team-chat/members/${encodeURIComponent(memberId)}/status`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  return parseJson(res);
}

export async function sendTeamChatNudgeApi(
  channelId: string,
  payload?: { fromName?: string },
): Promise<{ ok: boolean; at: string }> {
  const res = await authFetch(
    `/api/team-chat/channels/${encodeURIComponent(channelId)}/nudge`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload ?? {}),
    },
  );
  return parseJson(res);
}

export async function dispatchTenantAlertWebhookApi(
  tenantId: string,
  body: { webhookUrl: string; payload: Record<string, unknown> },
): Promise<{
  ok: boolean;
  status: number | null;
  latencyMs: number;
  responsePreview: string;
  error?: string;
}> {
  const res = await authFetch(
    `/api/tenants/${encodeURIComponent(tenantId)}/alerts/webhook`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  );
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    status?: number | null;
    latencyMs?: number;
    responsePreview?: string;
    error?: string;
  };
  return {
    ok: Boolean(data.ok),
    status: typeof data.status === 'number' ? data.status : res.ok ? res.status : null,
    latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : 0,
    responsePreview: typeof data.responsePreview === 'string' ? data.responsePreview : '',
    ...(data.error ? { error: data.error } : {}),
  };
}

export interface BrowserExtensionMetaResponse {
  config: import('../shared/browserExtension').BrowserExtensionConfig;
  sidePanelUrl: string;
  downloadUrl: string;
}

export async function fetchBrowserExtensionConfigApi(
  tenantId: string,
): Promise<BrowserExtensionMetaResponse> {
  const res = await authFetch(
    `/api/tenants/${encodeURIComponent(tenantId)}/extension/config`,
  );
  return parseJson<BrowserExtensionMetaResponse>(res);
}

export async function updateBrowserExtensionConfigApi(
  tenantId: string,
  patch: Partial<import('../shared/browserExtension').BrowserExtensionConfig>,
): Promise<BrowserExtensionMetaResponse & { ok: boolean }> {
  const res = await authFetch(
    `/api/tenants/${encodeURIComponent(tenantId)}/extension/config`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    },
  );
  return parseJson<BrowserExtensionMetaResponse & { ok: boolean }>(res);
}

export async function downloadBrowserExtensionZipApi(
  tenantId: string,
  fallbackFilename: string,
): Promise<string> {
  const res = await authFetch(
    `/api/tenants/${encodeURIComponent(tenantId)}/extension/download`,
  );
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Falha ao gerar o pacote da extensão (.zip).');
  }
  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackFilename;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return filename;
}

export interface AdminTrialOverviewResponse {
  config: TrialLicenseConfig;
  keyId: string;
  publicKeyPem: string;
  persistentKeyConfigured: boolean;
  stats: TrialLicenseStats;
  records: TrialLicensePublicRecord[];
}

export async function fetchAdminTrialOverviewApi(): Promise<AdminTrialOverviewResponse> {
  const res = await authFetch('/api/admin/trial-licenses');
  return parseJson(res);
}

export async function updateAdminTrialConfigApi(
  patch: Partial<TrialLicenseConfig>,
): Promise<AdminTrialOverviewResponse & { ok: true }> {
  const res = await authFetch('/api/admin/trial-licenses/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function updateAdminTrialContactApi(
  id: string,
  contact: Partial<InstallationContactInfo>,
): Promise<AdminTrialOverviewResponse & { ok: true; record: TrialLicensePublicRecord }> {
  const res = await authFetch(`/api/admin/trial-licenses/${encodeURIComponent(id)}/contact`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(contact),
  });
  return parseJson(res);
}

export async function syncTrialInstallationToCrmApi(
  id: string,
): Promise<AdminTrialOverviewResponse & { ok: true; leadId: string; created: boolean }> {
  const res = await authFetch(`/api/admin/trial-licenses/${encodeURIComponent(id)}/sync-crm`, {
    method: 'POST',
  });
  return parseJson(res);
}

export async function syncAllTrialInstallationsToCrmApi(): Promise<
  AdminTrialOverviewResponse & { ok: true; createdCount: number; updatedCount: number }
> {
  const res = await authFetch('/api/admin/trial-licenses/sync-crm-all', {
    method: 'POST',
  });
  return parseJson(res);
}

export async function downloadTrialTelemetryCsvApi(): Promise<void> {
  const res = await authFetch('/api/admin/trial-licenses/export.csv');
  if (!res.ok) {
    throw new Error(`Falha ao exportar CSV (HTTP ${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'telemetria-instalacoes-crm.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function revokeAdminTrialLicenseApi(
  id: string,
  reason?: string,
): Promise<AdminTrialOverviewResponse & { ok: true; record: TrialLicensePublicRecord }> {
  const res = await authFetch(`/api/admin/trial-licenses/${encodeURIComponent(id)}/revoke`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  });
  return parseJson(res);
}

export async function extendAdminTrialLicenseApi(
  id: string,
  payload: { days: number; reason?: string; clearRevoked?: boolean },
): Promise<AdminTrialOverviewResponse & { ok: true; record: TrialLicensePublicRecord }> {
  const res = await authFetch(`/api/admin/trial-licenses/${encodeURIComponent(id)}/extend`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function rejectAdminTrialExtensionApi(
  id: string,
): Promise<AdminTrialOverviewResponse & { ok: true; record: TrialLicensePublicRecord }> {
  const res = await authFetch(
    `/api/admin/trial-licenses/${encodeURIComponent(id)}/reject-extension`,
    { method: 'POST' },
  );
  return parseJson(res);
}

export async function grantAdminTrialPaidKeyApi(
  id: string,
  payload: { planId: 'starter' | 'pro' | 'enterprise'; durationDays: number; licenseKey?: string },
): Promise<
  AdminTrialOverviewResponse & {
    ok: true;
    paidLicenseKey: string;
    record: TrialLicensePublicRecord;
  }
> {
  const res = await authFetch(`/api/admin/trial-licenses/${encodeURIComponent(id)}/grant-paid-key`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export interface TrialSelfStatusResponse {
  ok: true;
  installedLocally: boolean;
  syncedOnline: boolean;
  record: TrialLicensePublicRecord | null;
  store: import('../shared/trialLicense').TrialStorePublicInfo;
}

export async function fetchTrialSelfStatusApi(licenseKey?: string): Promise<TrialSelfStatusResponse> {
  const qs = licenseKey ? `?licenseKey=${encodeURIComponent(licenseKey.trim())}` : '';
  const res = await fetch(`/api/trial/self-status${qs}`, { cache: 'no-store' });
  return parseJson(res);
}

export async function activateTrialPaidKeyApi(payload: {
  paidLicenseKey: string;
  currentLicenseKey?: string;
}): Promise<{
  ok: true;
  record: TrialLicensePublicRecord;
  store: import('../shared/trialLicense').TrialStorePublicInfo;
}> {
  const res = await fetch('/api/trial/activate-key', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function requestTrialExtensionApi(payload: {
  licenseKey?: string;
  requestedDays?: number;
  reason?: string;
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
}): Promise<{
  ok: true;
  record: TrialLicensePublicRecord;
  request: import('../shared/trialLicense').InstallationExtensionRequest;
}> {
  const res = await fetch('/api/trial/request-extension', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

/**
 * Connects to the Super Admin live installation ping stream via authenticated fetch
 * (preserves Authorization Bearer headers without exposing tokens in query strings).
 */
export function subscribeTrialEventsStreamApi(handlers: {
  onConnected?: () => void;
  onEvent: (event: import('../shared/trialLicense').InstallationLiveEvent) => void;
  onDisconnect?: () => void;
}): () => void {
  const controller = new AbortController();
  let closed = false;

  const connect = async () => {
    try {
      const res = await authFetch('/api/admin/trial-licenses/events', {
        signal: controller.signal,
        headers: { Accept: 'text/event-stream' },
      });
      if (!res.ok || !res.body) {
        handlers.onDisconnect?.();
        return;
      }
      handlers.onConnected?.();
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (!closed) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';
        for (const frame of frames) {
          const dataLine = frame
            .split('\n')
            .find((line) => line.startsWith('data:'));
          if (!dataLine) continue;
          const jsonStr = dataLine.slice(5).trim();
          if (!jsonStr) continue;
          try {
            const parsed = JSON.parse(jsonStr) as { type?: string };
            if (parsed.type === 'connected') continue;
            handlers.onEvent(parsed as import('../shared/trialLicense').InstallationLiveEvent);
          } catch {
            // Skip malformed SSE frame
          }
        }
      }
      if (!closed) handlers.onDisconnect?.();
    } catch {
      if (!closed) handlers.onDisconnect?.();
    }
  };

  void connect();
  return () => {
    closed = true;
    controller.abort();
  };
}

/**
 * Connects to the Super Admin live site visitor & tenant signup draft stream via authenticated fetch.
 */
export function subscribeSiteVisitorEventsStreamApi(handlers: {
  onConnected?: () => void;
  onEvent: (event: import('../shared/siteAnalytics').SiteVisitorLiveEvent) => void;
  onDisconnect?: () => void;
}): () => void {
  const controller = new AbortController();
  let closed = false;

  const connect = async () => {
    try {
      const res = await authFetch('/api/admin/analytics/events', {
        signal: controller.signal,
        headers: { Accept: 'text/event-stream' },
      });
      if (!res.ok || !res.body) {
        handlers.onDisconnect?.();
        return;
      }
      handlers.onConnected?.();
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (!closed) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';
        for (const frame of frames) {
          const dataLine = frame
            .split('\n')
            .find((line) => line.startsWith('data:'));
          if (!dataLine) continue;
          const jsonStr = dataLine.slice(5).trim();
          if (!jsonStr) continue;
          try {
            const parsed = JSON.parse(jsonStr) as { type?: string };
            if (parsed.type === 'connected') continue;
            handlers.onEvent(parsed as import('../shared/siteAnalytics').SiteVisitorLiveEvent);
          } catch {
            // Skip malformed SSE frame
          }
        }
      }
      if (!closed) handlers.onDisconnect?.();
    } catch {
      if (!closed) handlers.onDisconnect?.();
    }
  };

  void connect();
  return () => {
    closed = true;
    controller.abort();
  };
}

// ── Developer Add-on Creator Studio & Marketplace ─────────────────────────────
export interface MarketplaceCatalogPayload {
  addons: import('../shared/addonMarketplace').MarketplaceAddonRecord[];
  subscriptions: import('../shared/addonMarketplace').TenantAddonSubscription[];
}

export interface CreatorMarketplaceStats {
  totalAddons: number;
  publishedAddons: number;
  inReviewAddons: number;
  activeSubscribers: number;
  grossMrrBRL: number;
  netCreatorMrrBRL: number;
}

export interface AdminMarketplacePayload {
  addons: import('../shared/addonMarketplace').MarketplaceAddonRecord[];
  subscriptions: import('../shared/addonMarketplace').TenantAddonSubscription[];
  totals: {
    totalAddons: number;
    inReviewCount: number;
    publishedCount: number;
    activeSubscribers: number;
    grossMrrBRL: number;
    platformFeeMrrBRL: number;
  };
}

export async function fetchMarketplaceAddonsApi(filters?: {
  search?: string;
  category?: import('../shared/addonMarketplace').AddonCategory | 'all';
  pricing?: import('../shared/addonMarketplace').AddonPricingModel | 'all';
}): Promise<MarketplaceCatalogPayload> {
  const params = new URLSearchParams();
  if (filters?.search?.trim()) params.set('search', filters.search.trim());
  if (filters?.category && filters.category !== 'all') params.set('category', filters.category);
  if (filters?.pricing && filters.pricing !== 'all') params.set('pricing', filters.pricing);
  const qs = params.toString();
  const res = await authFetch(`/api/marketplace/addons${qs ? `?${qs}` : ''}`);
  return parseJson(res);
}

export async function fetchCreatorMarketplaceAddonsApi(): Promise<{
  addons: import('../shared/addonMarketplace').MarketplaceAddonRecord[];
  stats: CreatorMarketplaceStats;
  isSuperAdmin: boolean;
}> {
  const res = await authFetch('/api/dev/marketplace/my-addons');
  return parseJson(res);
}

export async function createMarketplaceAddonApi(
  payload: import('../shared/addonMarketplace').MarketplaceAddonInput,
): Promise<
  MarketplaceCatalogPayload & {
    addon: import('../shared/addonMarketplace').MarketplaceAddonRecord;
  }
> {
  const res = await authFetch('/api/dev/marketplace/addons', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updateMarketplaceAddonApi(
  id: string,
  payload: Partial<import('../shared/addonMarketplace').MarketplaceAddonInput>,
): Promise<
  MarketplaceCatalogPayload & {
    addon: import('../shared/addonMarketplace').MarketplaceAddonRecord;
  }
> {
  const res = await authFetch(`/api/dev/marketplace/addons/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function submitMarketplaceAddonApi(
  id: string,
): Promise<
  MarketplaceCatalogPayload & {
    addon: import('../shared/addonMarketplace').MarketplaceAddonRecord;
  }
> {
  const res = await authFetch(`/api/dev/marketplace/addons/${encodeURIComponent(id)}/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  return parseJson(res);
}

export async function deleteMarketplaceAddonApi(
  id: string,
): Promise<MarketplaceCatalogPayload & { deleted: boolean }> {
  const res = await authFetch(`/api/dev/marketplace/addons/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}

export async function subscribeMarketplaceAddonApi(
  addonId: string,
  configValues: Record<string, string>,
): Promise<
  MarketplaceCatalogPayload & {
    subscription: import('../shared/addonMarketplace').TenantAddonSubscription;
    addon: import('../shared/addonMarketplace').MarketplaceAddonRecord;
  }
> {
  const res = await authFetch(`/api/marketplace/addons/${encodeURIComponent(addonId)}/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ configValues }),
  });
  return parseJson(res);
}

export async function updateAddonSubscriptionConfigApi(
  subscriptionId: string,
  configValues: Record<string, string>,
): Promise<
  MarketplaceCatalogPayload & {
    subscription: import('../shared/addonMarketplace').TenantAddonSubscription;
  }
> {
  const res = await authFetch(
    `/api/marketplace/subscriptions/${encodeURIComponent(subscriptionId)}/config`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ configValues }),
    },
  );
  return parseJson(res);
}

export async function cancelAddonSubscriptionApi(
  subscriptionId: string,
): Promise<
  MarketplaceCatalogPayload & {
    subscription: import('../shared/addonMarketplace').TenantAddonSubscription;
  }
> {
  const res = await authFetch(
    `/api/marketplace/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`,
    { method: 'POST' },
  );
  return parseJson(res);
}

export async function fetchAdminMarketplaceAddonsApi(): Promise<AdminMarketplacePayload> {
  const res = await authFetch('/api/admin/marketplace/addons');
  return parseJson(res);
}

export async function reviewAdminMarketplaceAddonApi(
  id: string,
  payload: {
    decision: 'publicado' | 'rejeitado' | 'suspenso';
    reviewNote?: string;
    featured?: boolean;
  },
): Promise<{ addon: import('../shared/addonMarketplace').MarketplaceAddonRecord }> {
  const res = await authFetch(`/api/admin/marketplace/addons/${encodeURIComponent(id)}/review`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

// ── Marketplace: Vagas, Freelancers & Avaliações Mútuas ───────────────────────
export interface TalentMarketplacePayload {
  jobs: import('../shared/talentMarketplace').TenantJobRecord[];
  freelancers: import('../shared/talentMarketplace').FreelancerProfileRecord[];
  applications: import('../shared/talentMarketplace').JobApplicationRecord[];
  reviews: import('../shared/talentMarketplace').TalentReviewRecord[];
  tenantReputations: Record<string, import('../shared/talentMarketplace').TenantReputationSummary>;
  myFreelancerProfile: import('../shared/talentMarketplace').FreelancerProfileRecord | null;
  myTenantReputation: import('../shared/talentMarketplace').TenantReputationSummary | null;
  stats: {
    openJobs: number;
    inProgressJobs: number;
    completedJobs: number;
    totalFreelancers: number;
    availableFreelancers: number;
    totalReviews: number;
    avgCommunityRating: number;
  };
}

export async function fetchTalentMarketplaceApi(params?: {
  category?: string;
  search?: string;
}): Promise<TalentMarketplacePayload> {
  const qs = new URLSearchParams();
  if (params?.category && params.category !== 'all') qs.set('category', params.category);
  if (params?.search && params.search.trim()) qs.set('search', params.search.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await authFetch(`/api/marketplace/talent${suffix}`);
  return parseJson(res);
}

export async function createTalentJobApi(payload: {
  title: string;
  description: string;
  category: import('../shared/talentMarketplace').TalentCategory;
  skills: string[];
  budgetType: import('../shared/talentMarketplace').TalentBudgetType;
  budgetMinBRL: number;
  budgetMaxBRL: number;
  deadlineDays: number;
  workMode: import('../shared/talentMarketplace').TalentWorkMode;
}): Promise<{ job: import('../shared/talentMarketplace').TenantJobRecord }> {
  const res = await authFetch('/api/marketplace/talent/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function deleteTalentJobApi(jobId: string): Promise<{ deleted: boolean }> {
  const res = await authFetch(`/api/marketplace/talent/jobs/${encodeURIComponent(jobId)}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}

export async function applyToTalentJobApi(
  jobId: string,
  payload: { coverLetter: string; proposedBudgetBRL: number; estimatedDays: number },
): Promise<{ application: import('../shared/talentMarketplace').JobApplicationRecord }> {
  const res = await authFetch(`/api/marketplace/talent/jobs/${encodeURIComponent(jobId)}/apply`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function acceptTalentJobApplicationApi(
  jobId: string,
  appId: string,
): Promise<{
  job: import('../shared/talentMarketplace').TenantJobRecord;
  application: import('../shared/talentMarketplace').JobApplicationRecord;
}> {
  const res = await authFetch(
    `/api/marketplace/talent/jobs/${encodeURIComponent(jobId)}/applications/${encodeURIComponent(appId)}/accept`,
    { method: 'POST' },
  );
  return parseJson(res);
}

export async function completeTalentJobApi(
  jobId: string,
): Promise<{ job: import('../shared/talentMarketplace').TenantJobRecord }> {
  const res = await authFetch(`/api/marketplace/talent/jobs/${encodeURIComponent(jobId)}/complete`, {
    method: 'POST',
  });
  return parseJson(res);
}

export async function upsertFreelancerProfileApi(payload: {
  name: string;
  headline: string;
  bio: string;
  category: import('../shared/talentMarketplace').TalentCategory;
  secondaryCategories: import('../shared/talentMarketplace').TalentCategory[];
  qualifications: string[];
  interests: string[];
  skills: string[];
  portfolioUrl: string;
  hourlyRateBRL: number;
  availability: import('../shared/talentMarketplace').FreelancerAvailability;
  workMode: import('../shared/talentMarketplace').TalentWorkMode;
  city: string;
}): Promise<{
  freelancer: import('../shared/talentMarketplace').FreelancerProfileRecord;
  created: boolean;
}> {
  const res = await authFetch('/api/marketplace/talent/freelancers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function createTalentReviewApi(payload: {
  jobId: string;
  direction: import('../shared/talentMarketplace').ReviewDirection;
  rating: number;
  criteria: import('../shared/talentMarketplace').ReviewCriteriaScores;
  comment: string;
}): Promise<{ review: import('../shared/talentMarketplace').TalentReviewRecord }> {
  const res = await authFetch('/api/marketplace/talent/reviews', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

// ── Marketplace Público de Freelas (Chamados Rápidos + Escrow 3 dias) ─────────
export interface PublicFreelanceShiftsPayload {
  enabled: boolean;
  allowPublicListing: boolean;
  holdDays: number;
  autoReleaseEnabled: boolean;
  shifts: Array<
    Omit<import('../shared/publicFreelanceEscrow').ShiftRequestRecord, 'dispute'> & {
      slotsRemaining: number;
    }
  >;
  stats: {
    openShifts: number;
    openSlots: number;
    paidAutomaticallyCount: number;
  };
}

export interface TenantFreelanceShiftsPayload {
  config: import('../shared/publicFreelanceEscrow').FreelanceEscrowConfig;
  shifts: import('../shared/publicFreelanceEscrow').ShiftRequestRecord[];
  applications: import('../shared/publicFreelanceEscrow').ShiftWorkerApplication[];
  stats: {
    openShifts: number;
    inProgressShifts: number;
    heldEscrowShifts: number;
    heldEscrowAmountBRL: number;
    disputedShifts: number;
    releasedShifts: number;
  };
}

export interface AdminEscrowShiftRiskAssessment {
  score: number;
  level: 'baixo' | 'medio' | 'alto';
  shouldHoldAutoRelease: boolean;
  reasons: string[];
}

export interface AdminEscrowOverviewPayload {
  config: import('../shared/publicFreelanceEscrow').FreelanceEscrowConfig;
  shifts: Array<
    import('../shared/publicFreelanceEscrow').ShiftRequestRecord & {
      riskAssessment?: AdminEscrowShiftRiskAssessment;
    }
  >;
  ledger: import('../shared/publicFreelanceEscrow').EscrowLedgerEntry[];
  totals: {
    heldAmountBRL: number;
    heldCount: number;
    disputedAmountBRL: number;
    disputedCount: number;
    autoReleasedCount: number;
    platformFeeRevenueBRL: number;
    openPublicShifts: number;
    highRiskCount?: number;
  };
}

export async function fetchPublicFreelanceShiftsApi(params?: {
  category?: string;
  urgency?: string;
  search?: string;
}): Promise<PublicFreelanceShiftsPayload> {
  const qs = new URLSearchParams();
  if (params?.category && params.category !== 'all') qs.set('category', params.category);
  if (params?.urgency && params.urgency !== 'all') qs.set('urgency', params.urgency);
  if (params?.search && params.search.trim()) qs.set('search', params.search.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetch(`/api/public/freelance-shifts${suffix}`);
  return parseJson(res);
}

export async function applyToPublicShiftApi(
  shiftId: string,
  payload: {
    workerName: string;
    workerRole: string;
    workerPhone: string;
    workerCity: string;
    experienceNote: string;
  },
): Promise<{ application: import('../shared/publicFreelanceEscrow').ShiftWorkerApplication }> {
  const res = await authFetch(`/api/public/freelance-shifts/${encodeURIComponent(shiftId)}/apply`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchTenantShiftsApi(params?: {
  category?: string;
  search?: string;
}): Promise<TenantFreelanceShiftsPayload> {
  const qs = new URLSearchParams();
  if (params?.category && params.category !== 'all') qs.set('category', params.category);
  if (params?.search && params.search.trim()) qs.set('search', params.search.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await authFetch(`/api/marketplace/shifts${suffix}`);
  return parseJson(res);
}

export async function createShiftRequestApi(payload: {
  category: import('../shared/publicFreelanceEscrow').OnDemandTradeCategory;
  roleTitle: string;
  description: string;
  quantityNeeded: number;
  ratePerWorkerBRL: number;
  shiftDate: string;
  shiftHours: string;
  city: string;
  neighborhood: string;
  urgency: import('../shared/publicFreelanceEscrow').ShiftUrgency;
}): Promise<{ shift: import('../shared/publicFreelanceEscrow').ShiftRequestRecord }> {
  const res = await authFetch('/api/marketplace/shifts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function acceptShiftWorkerApi(
  shiftId: string,
  appId: string,
): Promise<{
  shift: import('../shared/publicFreelanceEscrow').ShiftRequestRecord;
  application: import('../shared/publicFreelanceEscrow').ShiftWorkerApplication;
}> {
  const res = await authFetch(
    `/api/marketplace/shifts/${encodeURIComponent(shiftId)}/applications/${encodeURIComponent(appId)}/accept`,
    { method: 'POST' },
  );
  return parseJson(res);
}

export async function completeShiftIntoEscrowApi(
  shiftId: string,
): Promise<{ shift: import('../shared/publicFreelanceEscrow').ShiftRequestRecord }> {
  const res = await authFetch(`/api/marketplace/shifts/${encodeURIComponent(shiftId)}/complete`, {
    method: 'POST',
  });
  return parseJson(res);
}

export async function openShiftDisputeApi(
  shiftId: string,
  reason: string,
): Promise<{ shift: import('../shared/publicFreelanceEscrow').ShiftRequestRecord }> {
  const res = await authFetch(`/api/marketplace/shifts/${encodeURIComponent(shiftId)}/dispute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  });
  return parseJson(res);
}

export async function fetchAdminEscrowOverviewApi(): Promise<AdminEscrowOverviewPayload> {
  const res = await authFetch('/api/admin/freelance-escrow');
  return parseJson(res);
}

export async function updateAdminEscrowConfigApi(
  patch: Partial<import('../shared/publicFreelanceEscrow').FreelanceEscrowConfig>,
): Promise<{
  config: import('../shared/publicFreelanceEscrow').FreelanceEscrowConfig;
  overview: AdminEscrowOverviewPayload;
}> {
  const res = await authFetch('/api/admin/freelance-escrow/config', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function resolveAdminEscrowShiftApi(
  shiftId: string,
  payload: {
    resolution: import('../shared/publicFreelanceEscrow').DisputeResolution;
    adminNote?: string;
  },
): Promise<{
  shift: import('../shared/publicFreelanceEscrow').ShiftRequestRecord;
  overview: AdminEscrowOverviewPayload;
}> {
  const res = await authFetch(
    `/api/admin/freelance-escrow/shifts/${encodeURIComponent(shiftId)}/resolve`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  return parseJson(res);
}

export async function runAdminEscrowSweepApi(): Promise<{
  sweep: { releasedCount: number; releasedIds: string[]; heldForRiskIds?: string[] };
  overview: AdminEscrowOverviewPayload;
}> {
  const res = await authFetch('/api/admin/freelance-escrow/run-sweep', {
    method: 'POST',
  });
  return parseJson(res);
}

export async function submitMarketplaceReportApi(payload: {
  targetType: 'job' | 'freelancer' | 'shift';
  targetId: string;
  targetLabel: string;
  reason: string;
  details: string;
}): Promise<{
  ok: true;
  duplicate: boolean;
  quarantined: boolean;
  reportId: string;
  message: string;
}> {
  const res = await authFetch('/api/marketplace/reports', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

// ── Delivery & Roteirização Automática ────────────────────────────────────────
export interface DeliverySnapshotPayload {
  state: import('../shared/deliveryRouting').DeliveryWorkspaceState;
  preconditions: import('../shared/deliveryRouting').DeliveryPreconditionsStatus;
}

export async function fetchDeliveryStateApi(): Promise<DeliverySnapshotPayload> {
  const res = await authFetch('/api/delivery/state');
  return parseJson(res);
}

export async function updateDeliveryConfigApi(
  patch: Partial<import('../shared/deliveryRouting').DeliveryAutomationConfig>,
): Promise<DeliverySnapshotPayload & { autoSummary?: { built: number; dispatched: number } }> {
  const res = await authFetch('/api/delivery/config', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function sendDeliveryRuleChatApi(
  message: string,
): Promise<DeliverySnapshotPayload & { changes: string[]; reply: string }> {
  const res = await authFetch('/api/delivery/rules/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  });
  return parseJson(res);
}

export async function askDeliverySquadApi(payload: {
  agentId: import('../shared/deliverySquad').DeliverySquadAgentId;
  question: string;
}): Promise<import('../shared/deliverySquad').SquadConversationResult> {
  const res = await authFetch('/api/delivery/squad/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function resetDeliveryRulesApi(): Promise<DeliverySnapshotPayload> {
  const res = await authFetch('/api/delivery/rules/reset', { method: 'POST' });
  return parseJson(res);
}

export async function createDeliveryOrderApi(payload: {
  customerName: string;
  customerPhone?: string;
  address: string;
  neighborhood?: string;
  lat: number | null;
  lng: number | null;
  totalBRL: number;
  size: 'normal' | 'grande';
  status: 'preparando' | 'pronto';
  notes?: string;
}): Promise<DeliverySnapshotPayload & { order: import('../shared/deliveryRouting').DeliveryOrder }> {
  const res = await authFetch('/api/delivery/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updateDeliveryOrderStatusApi(
  orderId: string,
  status: import('../shared/deliveryRouting').DeliveryOrderStatus,
): Promise<
  DeliverySnapshotPayload & {
    order: import('../shared/deliveryRouting').DeliveryOrder;
    autoBuilt: number;
    autoDispatched: number;
  }
> {
  const res = await authFetch(`/api/delivery/orders/${encodeURIComponent(orderId)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  return parseJson(res);
}

export async function buildDeliveryRoutesApi(): Promise<
  DeliverySnapshotPayload & {
    createdRoutes: import('../shared/deliveryRouting').DeliveryRoute[];
    unassignedOrderIds: string[];
  }
> {
  const res = await authFetch('/api/delivery/routes/build', { method: 'POST' });
  return parseJson(res);
}

export async function dispatchDeliveryRouteApi(
  routeId: string,
  courierId?: string,
): Promise<
  DeliverySnapshotPayload & {
    route: import('../shared/deliveryRouting').DeliveryRoute;
    courier: import('../shared/deliveryRouting').DeliveryCourier;
  }
> {
  const res = await authFetch(`/api/delivery/routes/${encodeURIComponent(routeId)}/dispatch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ courierId }),
  });
  return parseJson(res);
}

export async function completeDeliveryRouteApi(
  routeId: string,
): Promise<DeliverySnapshotPayload & { route: import('../shared/deliveryRouting').DeliveryRoute }> {
  const res = await authFetch(`/api/delivery/routes/${encodeURIComponent(routeId)}/complete`, {
    method: 'POST',
  });
  return parseJson(res);
}

export async function addDeliveryCourierApi(payload: {
  name: string;
  phone?: string;
  vehicleLabel?: string;
  appConnected?: boolean;
  trackingActive?: boolean;
}): Promise<DeliverySnapshotPayload & { courier: import('../shared/deliveryRouting').DeliveryCourier }> {
  const res = await authFetch('/api/delivery/couriers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updateDeliveryCourierApi(
  courierId: string,
  patch: Partial<{
    appConnected: boolean;
    trackingActive: boolean;
    status: import('../shared/deliveryRouting').DeliveryCourierStatus;
  }>,
): Promise<DeliverySnapshotPayload & { courier: import('../shared/deliveryRouting').DeliveryCourier }> {
  const res = await authFetch(`/api/delivery/couriers/${encodeURIComponent(courierId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function pingDeliveryCourierApi(
  courierId: string,
  lat: number,
  lng: number,
): Promise<DeliverySnapshotPayload & { courier: import('../shared/deliveryRouting').DeliveryCourier }> {
  const res = await authFetch(`/api/delivery/couriers/${encodeURIComponent(courierId)}/ping`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lat, lng }),
  });
  return parseJson(res);
}

export async function fetchPublicAffiliateProgramApi(): Promise<
  import('../shared/affiliateProgram').PublicAffiliateProgramPayload
> {
  const res = await fetch('/api/public/affiliates/program');
  return parseJson(res);
}

export async function registerPublicAffiliateApi(payload: {
  name: string;
  email: string;
  whatsapp: string;
  city: string;
  pixKey: string;
  preferredCode?: string;
}): Promise<import('../shared/affiliateProgram').PublicAffiliateRegistrationResponse> {
  const res = await fetch('/api/public/affiliates/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export interface AdminServiceModulesPayload {
  modules: import('../shared/serviceModuleExperiments').ServiceModuleConfig[];
  partners: import('../shared/serviceModuleExperiments').ServicePartnerFirm[];
  subscriptions: import('../shared/serviceModuleExperiments').ServiceModuleSubscription[];
  overrides: Record<string, import('../shared/serviceModuleExperiments').ServiceFulfillmentMode>;
  scorecards: import('../shared/serviceModuleExperiments').ExperimentComparisonSummary[];
}

export async function fetchTenantServiceOffersApi(): Promise<{
  offers: import('../shared/serviceModuleExperiments').TenantServiceOfferPublic[];
}> {
  const res = await authFetch('/api/marketplace/services');
  return parseJson(res);
}

export async function subscribeTenantServiceModuleApi(
  moduleId: import('../shared/serviceModuleExperiments').ServiceModuleId,
  payload: {
    taxRegime: import('../shared/serviceModuleExperiments').TaxRegimeType;
    cnpj?: string;
    contactWhatsapp: string;
    preferredPartnerId?: string;
    notes?: string;
  },
): Promise<{
  subscription: {
    id: string;
    status: import('../shared/serviceModuleExperiments').ServiceSubscriptionStatus;
  };
  offer: import('../shared/serviceModuleExperiments').TenantServiceOfferPublic;
}> {
  const res = await authFetch(`/api/marketplace/services/${encodeURIComponent(moduleId)}/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchAdminServiceModulesApi(): Promise<AdminServiceModulesPayload> {
  const res = await authFetch('/api/admin/service-modules');
  return parseJson(res);
}

export async function updateAdminServiceModuleConfigApi(
  moduleId: import('../shared/serviceModuleExperiments').ServiceModuleId,
  patch: Record<string, unknown>,
): Promise<AdminServiceModulesPayload> {
  const res = await authFetch(`/api/admin/service-modules/${encodeURIComponent(moduleId)}/config`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function addAdminServicePartnerApi(
  moduleId: import('../shared/serviceModuleExperiments').ServiceModuleId,
  payload: {
    name: string;
    crcOrLicense: string;
    city: string;
    whatsapp: string;
    specialties: string;
  },
): Promise<AdminServiceModulesPayload> {
  const res = await authFetch(`/api/admin/service-modules/${encodeURIComponent(moduleId)}/partners`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function toggleAdminServicePartnerApi(
  moduleId: import('../shared/serviceModuleExperiments').ServiceModuleId,
  partnerId: string,
  active: boolean,
): Promise<AdminServiceModulesPayload> {
  const res = await authFetch(
    `/api/admin/service-modules/${encodeURIComponent(moduleId)}/partners/${encodeURIComponent(partnerId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active }),
    },
  );
  return parseJson(res);
}

export async function deleteAdminServicePartnerApi(
  moduleId: import('../shared/serviceModuleExperiments').ServiceModuleId,
  partnerId: string,
): Promise<AdminServiceModulesPayload> {
  const res = await authFetch(
    `/api/admin/service-modules/${encodeURIComponent(moduleId)}/partners/${encodeURIComponent(partnerId)}`,
    { method: 'DELETE' },
  );
  return parseJson(res);
}

export async function setAdminTenantServiceOverrideApi(
  moduleId: import('../shared/serviceModuleExperiments').ServiceModuleId,
  tenantId: string,
  mode: import('../shared/serviceModuleExperiments').ServiceFulfillmentMode | 'auto',
): Promise<AdminServiceModulesPayload> {
  const res = await authFetch(
    `/api/admin/service-modules/${encodeURIComponent(moduleId)}/overrides/${encodeURIComponent(tenantId)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode }),
    },
  );
  return parseJson(res);
}

export async function updateAdminServiceSubscriptionApi(
  subId: string,
  patch: {
    status?: import('../shared/serviceModuleExperiments').ServiceSubscriptionStatus;
    assignedPartnerId?: string;
  },
): Promise<AdminServiceModulesPayload> {
  const res = await authFetch(`/api/admin/service-modules/subscriptions/${encodeURIComponent(subId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

// ── Central de Segurança & Antifraude (Super Admin) ──────────────────────────
export interface AdminAuditChainVerification {
  valid: boolean;
  checkedCount: number;
  anchorHash: string;
  headHash: string;
  brokenAtSeq?: number;
  brokenAtId?: string;
}

export interface AdminSecurityReportItem {
  id: string;
  targetType: 'job' | 'freelancer' | 'shift';
  targetId: string;
  targetLabel: string;
  reason: string;
  details: string;
  reporterKey: string;
  reporterIp: string;
  status: 'open' | 'approved_kept' | 'removed';
  quarantined: boolean;
  createdAt: string;
  resolvedAt?: string;
}

export interface AdminSecurityOverviewPayload {
  config: {
    autoBlockEnabled: boolean;
    autoBlockThreshold: number;
    autoBlockDurationMinutes: number;
    windowMinutes: number;
    autoQuarantineThreshold: number;
  };
  blockedIps: Array<{
    ip: string;
    reason: string;
    source: 'auto' | 'manual';
    blockedAt: string;
    expiresAt: string | null;
    violationCount: number;
  }>;
  events: Array<{
    id: string;
    kind: string;
    severity: 'info' | 'warning' | 'critical';
    ip: string;
    route: string;
    summary: string;
    createdAt: string;
  }>;
  auditChainStatus: AdminAuditChainVerification;
  reports: AdminSecurityReportItem[];
  quarantinedKeys: string[];
  stats: {
    activeBlocks: number;
    eventsLast24h: number;
    criticalEventsLast24h: number;
    blockedContentLast24h: number;
    invalidLicensesLast24h: number;
    openReports: number;
    quarantinedItems: number;
    heldForRiskLast24h: number;
  };
}

export async function fetchAdminSecurityOverviewApi(): Promise<AdminSecurityOverviewPayload> {
  const res = await authFetch('/api/admin/security/overview');
  return parseJson(res);
}

export async function updateAdminSecurityConfigApi(
  patch: Partial<AdminSecurityOverviewPayload['config']>,
): Promise<{ config: AdminSecurityOverviewPayload['config']; overview: AdminSecurityOverviewPayload }> {
  const res = await authFetch('/api/admin/security/config', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function blockAdminIpApi(payload: {
  ip: string;
  reason: string;
  durationMinutes: number | null;
}): Promise<{ entry: AdminSecurityOverviewPayload['blockedIps'][number]; overview: AdminSecurityOverviewPayload }> {
  const res = await authFetch('/api/admin/security/ip-blocks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function unblockAdminIpApi(
  ip: string,
): Promise<{ ok: boolean; removed: boolean; overview: AdminSecurityOverviewPayload }> {
  const res = await authFetch(`/api/admin/security/ip-blocks/${encodeURIComponent(ip)}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}

export async function scanAdminTextSafetyApi(
  text: string,
): Promise<import('../shared/contentSafety').ContentSafetyReport> {
  const res = await authFetch('/api/admin/security/scan-text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  return parseJson(res);
}

export async function verifyAdminAuditChainApi(): Promise<AdminAuditChainVerification> {
  const res = await authFetch('/api/admin/security/audit/verify');
  return parseJson(res);
}

export async function fetchAdminSecurityReportsApi(): Promise<{
  reports: AdminSecurityReportItem[];
  quarantinedKeys: string[];
  openCount: number;
  quarantinedCount: number;
}> {
  const res = await authFetch('/api/admin/security/reports');
  return parseJson(res);
}

export async function resolveAdminSecurityReportApi(
  reportId: string,
  decision: 'approve' | 'remove',
): Promise<{ ok: true; report: AdminSecurityReportItem; quarantined: boolean; overview: AdminSecurityOverviewPayload }> {
  const res = await authFetch(`/api/admin/security/reports/${encodeURIComponent(reportId)}/resolve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ decision }),
  });
  return parseJson(res);
}

export type StepUpClientAction =
  | 'pix_webhook_config'
  | 'partner_payout_change'
  | 'security_config'
  | 'escrow_manual_release';

export async function requestStepUpChallengeApi(action: StepUpClientAction): Promise<{
  challengeId: string;
  action: StepUpClientAction;
  expiresAtIso: string;
  maxAttempts: number;
  deliveryChannel: string;
}> {
  const res = await authFetch('/api/security/step-up/request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action }),
  });
  return parseJson(res);
}

export async function verifyStepUpChallengeApi(payload: {
  challengeId: string;
  code: string;
  action?: StepUpClientAction;
}): Promise<{
  ok: true;
  proofToken: string;
  action: StepUpClientAction;
  expiresAtIso: string;
}> {
  const res = await authFetch('/api/security/step-up/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function generateAdminTrialEd25519KeyApi(): Promise<
  AdminEnvSnapshotResponse & {
    appliedKeys: string[];
    requiresRestartKeys: string[];
    publicKeyFingerprint: string;
  }
> {
  const res = await authFetch('/api/admin/env/generate-ed25519', {
    method: 'POST',
  });
  return parseJson(res);
}

