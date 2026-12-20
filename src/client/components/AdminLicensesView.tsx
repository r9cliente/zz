import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  Check,
  CheckCheck,
  Cloud,
  Copy,
  Cpu,
  CreditCard,
  Download,
  ExternalLink,
  FileCode2,
  Globe,
  Handshake,
  KeyRound,
  Laptop,
  Mail,
  Phone,
  Plus,
  Radar,
  RefreshCw,
  Rocket,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  Wifi,
  Workflow,
  Wrench,
  X,
} from 'lucide-react';
import { MascotDuo } from './BrandMascots';
import type { NicheCatalogItem } from '../api';
import { formatBRL } from '../../shared/consortium';
import {
  calculateQuotaUsagePercent,
  evaluateLicenseStatus,
  PLAN_SPECS,
  type FleetTelemetrySummary,
  type LicenseStatus,
  type LicenseValidationResult,
  type PlanId,
  type TelemetryEvent,
  type TenantRecord,
} from '../../shared/tenants';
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
} from '../../shared/billing';
import type { SupabasePublicConfig } from '../../shared/tenantInstaller';
import { AdminMrrPanel } from './AdminMrrPanel';
import { AdminGatewaysPanel } from './AdminGatewaysPanel';
import { AdminCommissionsPanel } from './AdminCommissionsPanel';
import { AdminInstallerSupabasePanel } from './AdminInstallerSupabasePanel';
import type { TenantInstallerExeMetadata } from '../../shared/tenantInstaller';
import { AdminAiCommandCenter } from './AdminAiCommandCenter';
import { AdminSiteAnalyticsPanel } from './AdminSiteAnalyticsPanel';
import { AdminStudioSuite } from './AdminStudioSuite';
import { AdminEnvConfigPanel } from './AdminEnvConfigPanel';
import { AdminLicenseTunnelPanel } from './AdminLicenseTunnelPanel';
import { AdminProductionControlPanel } from './AdminProductionControlPanel';
import { AdminToolsPanel } from './AdminToolsPanel';
import { AdminGlobalTelemetryPanel } from './AdminGlobalTelemetryPanel';
import { AdminAutomationsAlertsPanel } from './AdminAutomationsAlertsPanel';
import {
  CompanyIntelligenceFields,
  createEmptyCompanyIntelligenceDraft,
  draftToCompanyProfileInput,
} from './CompanyIntelligenceFields';
import type { TenantKnowledgeInput } from '../../shared/tenantKnowledge';
import type { SiteAnalyticsSummary } from '../../shared/siteAnalytics';
import type { LgpdBannerConfig } from '../../shared/lgpdBanner';
import type {
  AffiliateLicenseStatus,
  DeployEnvironment,
  SiteContentSpec,
  StudioTelemetryOverview,
  SuperAdminStudioState,
  VpsMaintenanceWindow,
  VpsProviderId,
  VpsSetupRole,
  VpsUpdateChannel,
} from '../../shared/superAdminStudio';
import type {
  FleetDiagnosticsReport,
  SuperAdminAiConfig,
  SuperAdminAutonomyMode,
  SuperAdminBriefing,
  SuperAdminMandateId,
} from '../../shared/superAdminAi';
import {
  buildTenantsCsv,
  computeTenantFleetAlerts,
  filterAndSortTenants,
  type SelectedTenantBulkAction,
  type TenantQuickStatusFilter,
  type TenantSortKey,
} from '../../shared/adminTools';
import {
  countUnreadNotifications,
  type SuperAdminTenantNotification,
} from '../../shared/adminNotifications';

type AdminTabKey =
  | 'global_telemetry'
  | 'automations_alerts'
  | 'production'
  | 'admin_tools'
  | 'ai_command'
  | 'studio'
  | 'analytics'
  | 'tenants'
  | 'license_tunnel'
  | 'mrr'
  | 'gateways'
  | 'comissoes'
  | 'instalador'
  | 'env_config';

interface AdminLicensesViewProps {
  tenants: TenantRecord[];
  activeTenantId: string;
  niches: NicheCatalogItem[];
  telemetrySummary: FleetTelemetrySummary;
  telemetryEvents: TelemetryEvent[];
  mrrAnalytics: MrrAnalyticsSummary | null;
  billingTransactions: BillingTransactionRecord[];
  gateways: GatewayConfigPublic[];
  partners: PartnerAffiliateRecord[];
  commissions: CommissionRecord[];
  superAdminAi: SuperAdminAiConfig | null;
  superAdminDiagnostics: FleetDiagnosticsReport | null;
  superAdminNotifications?: SuperAdminTenantNotification[];
  siteAnalyticsSummary: SiteAnalyticsSummary | null;
  lgpdBannerConfig: LgpdBannerConfig;
  supabaseConfig: SupabasePublicConfig;
  superAdminStudio: SuperAdminStudioState | null;
  studioOverview: StudioTelemetryOverview | null;
  whatsappSessionsOnline?: number;
  whatsappSessionsTotal?: number;
  onRefreshState?: () => Promise<void> | void;
  onMarkNotificationsRead?: (id?: string) => Promise<void>;
  onDismissNotification?: (id: string) => Promise<void>;
  onProvisionTenant: (payload: {
    companyName: string;
    ownerName: string;
    ownerEmail: string;
    ownerPhone: string;
    nicheId: string;
    planId: PlanId;
    activateImmediately: boolean;
    companyProfile?: TenantKnowledgeInput;
    runInitialScan?: boolean;
  }) => Promise<void>;
  onScanTenantKnowledge?: (tenantId: string) => Promise<void>;
  onActivateTenant: (tenantId: string) => Promise<void>;
  onUpdateLicense: (
    tenantId: string,
    patch: {
      planId?: PlanId;
      status?: LicenseStatus;
      renewDays?: number;
      graceHours?: number;
      regenerateKey?: boolean;
    },
  ) => Promise<void>;
  onDeleteTenant: (tenantId: string) => Promise<void>;
  onBulkUpdateTenantLicenses?: (payload: {
    action: SelectedTenantBulkAction;
    tenantIds: string[];
    force?: boolean;
  }) => Promise<{ appliedCount: number; skippedIds: string[]; skippedReasons: string[] }>;
  onValidateLicenseKey: (
    licenseKey: string,
  ) => Promise<{ found: boolean; tenant: TenantRecord | null; validation: LicenseValidationResult }>;
  onSendHeartbeat: (tenantId: string) => Promise<void>;
  onRecordBillingPayment: (payload: {
    tenantId: string;
    planId: PlanId;
    gateway: BillingGatewayId;
    grossAmountBRL: number;
    partnerId?: string;
    billingCycleDays?: number;
    note?: string;
  }) => Promise<void>;
  onSaveGateway: (
    gatewayId: ExternalGatewayId,
    patch: {
      enabled: boolean;
      mode: 'test' | 'live';
      acceptPix: boolean;
      acceptCard: boolean;
      acceptBoleto: boolean;
      autoRenewLicenses: boolean;
      planPriceIds: Record<Exclude<PlanId, 'trial'>, string>;
    },
  ) => Promise<void>;
  onCreateCheckout: (payload: {
    gateway: ExternalGatewayId;
    tenantId: string;
    planId: Exclude<PlanId, 'trial'>;
  }) => Promise<{ checkoutUrl: string; sessionId: string; message: string }>;
  onAddPartner: (payload: {
    name: string;
    email: string;
    referralCode: string;
    commissionRatePercent: number;
    pixKey: string;
  }) => Promise<void>;
  onUpdatePartnerStatus: (partnerId: string, status: PartnerStatus) => Promise<void>;
  onDeletePartner: (partnerId: string) => Promise<void>;
  onUpdateCommissionStatus: (commissionId: string, status: CommissionStatus) => Promise<void>;
  onSaveSupabaseConfig: (patch: {
    projectUrl?: string;
    autoSyncTenants?: boolean;
  }) => Promise<void>;
  onTestSupabase: () => Promise<{ ok: boolean; message: string }>;
  onDownloadInstallerExe: (
    tenantId: string,
    slug: string,
    options?: { superAdminUrl?: string; supabaseUrl?: string; port?: number },
  ) => Promise<{ filename: string; installSerial: string; sha256: string }>;
  onDownloadInstallerZip: (
    tenantId: string,
    slug: string,
    options?: { superAdminUrl?: string; supabaseUrl?: string; port?: number },
  ) => Promise<void>;
  onFetchInstallerMetadata: (
    tenantId: string,
    options?: { superAdminUrl?: string; supabaseUrl?: string; port?: number },
  ) => Promise<TenantInstallerExeMetadata>;
  onFetchSupabaseSql: () => Promise<string>;
  onUpdateSuperAdminAiConfig: (patch: {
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
  }) => Promise<void>;
  onRunSuperAdminAudit: () => Promise<{
    briefing: SuperAdminBriefing;
    geminiUsed: boolean;
    geminiNote: string | null;
  }>;
  onExecuteSuperAdminAction: (actionId: string) => Promise<{ message: string }>;
  onDismissSuperAdminAction: (actionId: string, reason?: string) => Promise<{ message: string }>;
  onRunSuperAdminAutopilot: () => Promise<{
    executedCount: number;
    skippedApprovalCount: number;
    executedTitles: string[];
  }>;
  onAskSuperAdminAi: (question: string) => Promise<{
    answer: string;
    answeredAt: string;
    employeeName: string;
  }>;
  onRefreshSiteAnalytics: () => Promise<void>;
  onResetSiteAnalytics: () => Promise<void>;
  onBulkDeleteSiteVisitors?: (visitorIds: string[]) => Promise<number>;
  onSaveLgpdBanner: (config: LgpdBannerConfig) => Promise<void>;
  onResetLgpdBanner: () => Promise<void>;
  onSaveSiteVersion: (payload: {
    id?: string;
    versionTag: string;
    name: string;
    notes?: string;
    commitSha?: string;
    content: SiteContentSpec;
    publishNow?: boolean;
  }) => Promise<void>;
  onActivateSiteVersion: (versionId: string) => Promise<void>;
  onDeleteSiteVersion: (versionId: string) => Promise<void>;
  onUpdateGitHubConfig: (payload: {
    repoOwner?: string;
    repoName?: string;
    defaultBranch?: string;
    deployTargetUrl?: string;
    deployWebhookUrl?: string;
    autoTelemetryPing?: boolean;
    githubToken?: string;
    clearGithubToken?: boolean;
  }) => Promise<void>;
  onSyncGitHubCommits: () => Promise<{ count: number }>;
  onDeployGitHubCommit: (payload: {
    commitSha: string;
    commitMessage?: string;
    branch?: string;
    environment: DeployEnvironment;
    siteVersionId?: string;
  }) => Promise<void>;
  onCreateVpsBlueprint: (payload: {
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
  }) => Promise<void>;
  onDeleteVpsBlueprint: (id: string) => Promise<void>;
  onSimulateVpsHeartbeat: (id: string) => Promise<void>;
  onDownloadVpsScript: (id: string, slug: string) => Promise<void>;
  onUpdateFleetPolicy: (patch: {
    autoRolloutEnabled?: boolean;
    canaryFirstEnabled?: boolean;
    autoRollbackOnFailure?: boolean;
    aiOrchestratedRollout?: boolean;
    urgentHotfix?: boolean;
    defaultMaintenanceWindow?: VpsMaintenanceWindow;
  }) => Promise<void>;
  onTriggerFleetRollout: (payload: {
    mode: 'canary_first' | 'promote_all' | 'pause';
    commitSha?: string;
    versionTag?: string;
    branch?: string;
    releaseNotes?: string;
    urgentHotfix?: boolean;
  }) => Promise<{ affectedNodes: number }>;
  onUpdateVpsOta: (
    id: string,
    patch: {
      updateChannel?: VpsUpdateChannel;
      autoUpdateEnabled?: boolean;
      maintenanceWindow?: VpsMaintenanceWindow;
    },
  ) => Promise<void>;
  onSimulateVpsOta: (id: string, simulateRollback?: boolean) => Promise<void>;
  onCreateMasterLicense: (payload: {
    partnerId?: string;
    partnerName: string;
    partnerCode: string;
    maxSubLicenses: number;
    allowedPlans?: PlanId[];
    vpsAllowed?: boolean;
    whiteLabelBrand?: string;
    validityDays?: number;
  }) => Promise<void>;
  onUpdateMasterLicense: (
    masterId: string,
    patch: {
      status?: AffiliateLicenseStatus;
      maxSubLicenses?: number;
      vpsAllowed?: boolean;
      renewDays?: number;
      cascadeStatusToSubLicenses?: boolean;
    },
  ) => Promise<void>;
  onDeleteMasterLicense: (masterId: string) => Promise<void>;
  onIssueSubLicense: (
    masterId: string,
    payload: {
      clientCompanyName: string;
      clientEmail: string;
      planId: PlanId;
      assignedDomain?: string;
      vpsBlueprintId?: string;
      validityDays?: number;
    },
  ) => Promise<void>;
  onUpdateSubLicense: (
    subId: string,
    patch: {
      status?: AffiliateLicenseStatus;
      planId?: PlanId;
      renewDays?: number;
      assignedDomain?: string;
    },
  ) => Promise<void>;
  onDeleteSubLicense: (subId: string) => Promise<void>;
}

const STATUS_META: Record<LicenseStatus, { label: string; tone: string }> = {
  ativa: { label: 'Ativa', tone: 'text-emerald-700 dark:text-emerald-400' },
  trial: { label: 'Trial', tone: 'text-sky-700 dark:text-sky-400' },
  carencia: { label: 'Em carência', tone: 'text-amber-700 dark:text-amber-400' },
  suspensa: { label: 'Suspensa', tone: 'text-red-700 dark:text-red-400' },
  expirada: { label: 'Expirada', tone: 'text-red-700 dark:text-red-400' },
};

const EVENT_LABELS: Record<TelemetryEvent['type'], string> = {
  tenant_created: 'Provisionamento',
  heartbeat: 'Heartbeat',
  message_text: 'Mensagem',
  audio_ptt: 'Áudio PTT',
  image_card: 'Imagem / Card',
  license_updated: 'Licença',
  whatsapp_session: 'WhatsApp',
  webhook_delivery: 'Webhook',
  billing_payment: 'Faturamento',
  knowledge_scan: 'Varredura IA',
};

const BULK_ACTION_LABELS: Record<SelectedTenantBulkAction, string> = {
  renew_30: 'Renovar +30 dias',
  renew_90: 'Renovar +90 dias',
  reactivate: 'Reativar licenças',
  suspend: 'Suspender licenças',
  ensure_serial: 'Garantir seriais',
};

function formatDateBR(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '—';
  const d = new Date(ms);
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function formatRelativeTime(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '—';
  const diffSec = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'agora';
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) return `há ${diffHours}h`;
  return `há ${Math.round(diffHours / 24)}d`;
}

async function safeCopyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function AdminLicensesView({
  tenants,
  activeTenantId,
  niches,
  telemetrySummary,
  telemetryEvents,
  mrrAnalytics,
  billingTransactions,
  gateways,
  partners,
  commissions,
  superAdminAi,
  superAdminDiagnostics,
  superAdminNotifications = [],
  siteAnalyticsSummary,
  lgpdBannerConfig,
  supabaseConfig,
  superAdminStudio,
  studioOverview,
  whatsappSessionsOnline = 0,
  whatsappSessionsTotal = 0,
  onRefreshState,
  onMarkNotificationsRead,
  onDismissNotification,
  onProvisionTenant,
  onActivateTenant,
  onUpdateLicense,
  onDeleteTenant,
  onBulkUpdateTenantLicenses,
  onValidateLicenseKey,
  onSendHeartbeat,
  onRecordBillingPayment,
  onSaveGateway,
  onCreateCheckout,
  onAddPartner,
  onUpdatePartnerStatus,
  onDeletePartner,
  onUpdateCommissionStatus,
  onSaveSupabaseConfig,
  onTestSupabase,
  onDownloadInstallerExe,
  onDownloadInstallerZip,
  onFetchInstallerMetadata,
  onFetchSupabaseSql,
  onScanTenantKnowledge,
  onUpdateSuperAdminAiConfig,
  onRunSuperAdminAudit,
  onExecuteSuperAdminAction,
  onDismissSuperAdminAction,
  onRunSuperAdminAutopilot,
  onAskSuperAdminAi,
  onRefreshSiteAnalytics,
  onResetSiteAnalytics,
  onBulkDeleteSiteVisitors,
  onSaveLgpdBanner,
  onResetLgpdBanner,
  onSaveSiteVersion,
  onActivateSiteVersion,
  onDeleteSiteVersion,
  onUpdateGitHubConfig,
  onSyncGitHubCommits,
  onDeployGitHubCommit,
  onCreateVpsBlueprint,
  onDeleteVpsBlueprint,
  onSimulateVpsHeartbeat,
  onDownloadVpsScript,
  onUpdateFleetPolicy,
  onTriggerFleetRollout,
  onUpdateVpsOta,
  onSimulateVpsOta,
  onCreateMasterLicense,
  onUpdateMasterLicense,
  onDeleteMasterLicense,
  onIssueSubLicense,
  onUpdateSubLicense,
  onDeleteSubLicense,
}: AdminLicensesViewProps) {
  const [activeTab, setActiveTab] = useState<AdminTabKey>('ai_command');
  const [notificationsExpanded, setNotificationsExpanded] = useState<boolean>(true);
  const [liveClock, setLiveClock] = useState(() =>
    new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
  );
  const [refreshingLive, setRefreshingLive] = useState(false);
  const unreadNotificationsCount = useMemo(
    () => countUnreadNotifications(superAdminNotifications),
    [superAdminNotifications],
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setLiveClock(
        new Date().toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const handleManualSync = async () => {
    if (!onRefreshState || refreshingLive) return;
    setRefreshingLive(true);
    try {
      await onRefreshState();
    } finally {
      setRefreshingLive(false);
    }
  };

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<TenantQuickStatusFilter>('todos');
  const [nicheFilter, setNicheFilter] = useState<string>('todos');
  const [sortBy, setSortBy] = useState<TenantSortKey>('company_asc');
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(tenants[0]?.id ?? null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pendingBulkAction, setPendingBulkAction] = useState<SelectedTenantBulkAction | null>(null);
  const [bulkForceActive, setBulkForceActive] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [pendingSingleConfirm, setPendingSingleConfirm] = useState<
    | null
    | { kind: 'suspend' | 'regenerate_key' | 'delete'; tenant: TenantRecord }
  >(null);
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // License key validator state
  const [keyToValidate, setKeyToValidate] = useState('');
  const [validatingKey, setValidatingKey] = useState(false);
  const [validationOutput, setValidationOutput] = useState<{
    found: boolean;
    tenant: TenantRecord | null;
    validation: LicenseValidationResult;
  } | null>(null);

  // Create tenant inline form
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newCompany, setNewCompany] = useState('');
  const [newOwner, setNewOwner] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newNicheId, setNewNicheId] = useState<string>(niches[0]?.id ?? 'ecommerce');
  const [newPlanId, setNewPlanId] = useState<PlanId>('pro');
  const [companyDraft, setCompanyDraft] = useState(() => createEmptyCompanyIntelligenceDraft());
  const [creatingTenant, setCreatingTenant] = useState(false);

  // Escape closes pending confirmation banners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingSingleConfirm) setPendingSingleConfirm(null);
        if (pendingBulkAction) {
          setPendingBulkAction(null);
          setBulkForceActive(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingSingleConfirm, pendingBulkAction]);

  // Keep selectedIds pruned when tenants list changes
  useEffect(() => {
    const existing = new Set(tenants.map((t) => t.id));
    setSelectedIds((prev) => prev.filter((id) => existing.has(id)));
  }, [tenants]);

  const nicheMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const n of niches) map[n.id] = n.name;
    return map;
  }, [niches]);

  const enrichedTenants = useMemo(
    () =>
      tenants.map((tenant) => ({
        tenant,
        evalRes: evaluateLicenseStatus(tenant),
      })),
    [tenants],
  );

  const fleetAlerts = useMemo(() => computeTenantFleetAlerts(tenants), [tenants]);

  const filteredTenants = useMemo(
    () =>
      filterAndSortTenants(enrichedTenants, {
        search,
        statusFilter,
        nicheFilter,
        sortBy,
      }),
    [enrichedTenants, search, statusFilter, nicheFilter, sortBy],
  );

  const hasActiveTenantFilters =
    search.trim().length > 0 || statusFilter !== 'todos' || nicheFilter !== 'todos' || sortBy !== 'company_asc';

  const allVisibleSelected =
    filteredTenants.length > 0 && filteredTenants.every(({ tenant }) => selectedIds.includes(tenant.id));

  const inspectedEntry = useMemo(
    () =>
      enrichedTenants.find((e) => e.tenant.id === selectedTenantId) ??
      filteredTenants[0] ??
      enrichedTenants[0] ??
      null,
    [enrichedTenants, filteredTenants, selectedTenantId],
  );

  const toggleSelectTenant = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(filteredTenants.map(({ tenant }) => tenant.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredTenants.map(({ tenant }) => tenant.id)])));
    }
  };

  const handleClearTenantFilters = () => {
    setSearch('');
    setStatusFilter('todos');
    setNicheFilter('todos');
    setSortBy('company_asc');
  };

  const handleExportTenantsCsv = () => {
    const sourceEntries =
      selectedIds.length > 0
        ? enrichedTenants.filter(({ tenant }) => selectedIds.includes(tenant.id))
        : filteredTenants;
    if (sourceEntries.length === 0) return;
    const csv = buildTenantsCsv(sourceEntries.map((e) => e.tenant));
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tenants-licencas-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setFeedback(`${sourceEntries.length} tenant(s) exportado(s) em CSV seguro.`);
  };

  const handleExecuteBulkAction = async () => {
    if (!pendingBulkAction || !onBulkUpdateTenantLicenses || selectedIds.length === 0) return;
    setBulkBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await onBulkUpdateTenantLicenses({
        action: pendingBulkAction,
        tenantIds: selectedIds,
        force: pendingBulkAction === 'suspend' ? bulkForceActive : false,
      });
      const skippedMsg =
        res.skippedReasons.length > 0 ? ` Ignorados: ${res.skippedReasons.join(' ')}` : '';
      setFeedback(
        `Ação "${BULK_ACTION_LABELS[pendingBulkAction]}" aplicada em ${res.appliedCount} tenant(s).${skippedMsg}`,
      );
      setPendingBulkAction(null);
      setBulkForceActive(false);
      setSelectedIds([]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao executar ação em lote de licenças.');
    } finally {
      setBulkBusy(false);
    }
  };

  const runAction = async (tenantId: string, label: string, fn: () => Promise<void>) => {
    setBusyId(tenantId);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await fn();
      setFeedback(label);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao executar ação.');
    } finally {
      setBusyId(null);
    }
  };

  const handleValidateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!keyToValidate.trim()) return;
    setValidatingKey(true);
    setErrorMsg(null);
    try {
      const result = await onValidateLicenseKey(keyToValidate.trim());
      setValidationOutput(result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao validar chave.');
    } finally {
      setValidatingKey(false);
    }
  };

  const handleCreateTenant = async (e: FormEvent) => {
    e.preventDefault();
    setCreatingTenant(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await onProvisionTenant({
        companyName: newCompany.trim(),
        ownerName: newOwner.trim(),
        ownerEmail: newEmail.trim(),
        ownerPhone: newPhone.trim(),
        nicheId: newNicheId,
        planId: newPlanId,
        activateImmediately: false,
        companyProfile: draftToCompanyProfileInput(companyDraft),
        runInitialScan: companyDraft.runInitialScan,
      });
      setNewCompany('');
      setNewOwner('');
      setNewEmail('');
      setNewPhone('');
      setCompanyDraft(createEmptyCompanyIntelligenceDraft());
      setShowCreateForm(false);
      setFeedback(
        companyDraft.runInitialScan
          ? 'Novo tenant provisionado com varredura inicial das fontes da empresa concluída.'
          : 'Novo tenant provisionado com dados empresariais e chave de licença ativa.',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao provisionar tenant.');
    } finally {
      setCreatingTenant(false);
    }
  };

  const copyLicense = async (tenant: TenantRecord) => {
    const ok = await safeCopyToClipboard(tenant.licenseKey);
    if (ok) {
      setCopiedKeyId(tenant.id);
      setTimeout(() => setCopiedKeyId(null), 1800);
    } else {
      setErrorMsg('Não foi possível copiar a chave de licença para a área de transferência.');
    }
  };

  const fleetHealthScore = superAdminDiagnostics?.fleetHealthScore ?? 94;
  const pendingAiCount = superAdminAi
    ? superAdminAi.actions.filter((a) => a.status === 'pendente').length
    : 0;
  const activeTenantsCount = enrichedTenants.filter(
    (item) => item.evalRes.effectiveStatus === 'ativa' || item.evalRes.effectiveStatus === 'trial',
  ).length;
  const vpsOnline = studioOverview?.onlineVpsNodes ?? 0;
  const vpsTotal = studioOverview?.totalVpsNodes ?? 0;
  const vpsUpdated = studioOverview?.updatedVpsNodes ?? 0;
  const avgLatencyMs = telemetrySummary.avgLatencyMs || 0;

  return (
    <div className="space-y-6">
      {/* Executive Super Admin Masthead + Real-Time Status Indicators */}
      <section
        aria-label="Cabeçalho executivo e status em tempo real do Super Admin"
        className="rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-xs overflow-hidden"
      >
        <div className="px-5 sm:px-6 py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#009966] dark:text-emerald-400">
                Super Admin · Governança Multi-Tenant
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 font-mono tabular-nums">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00bc7d] opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00bc7d]" />
                </span>
                Ao vivo · {liveClock}
              </span>
            </div>
            <h1 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-slate-950 dark:text-slate-50 leading-tight">
              Central de Comando ZapSaaSPro
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
              Monitore saúde da frota, receita recorrente, auto-update OTA de VPS e delegue rotinas
              ao seu funcionário executivo de IA.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <MascotDuo size={38} status="respondendo" />
            {onRefreshState && (
              <button
                type="button"
                disabled={refreshingLive}
                onClick={() => void handleManualSync()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingLive ? 'animate-spin' : ''}`} />
                Sincronizar
              </button>
            )}
          </div>
        </div>

        {/* Real-Time Telemetry Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800 bg-slate-50/50 dark:bg-slate-950/40">
          <div className="px-4 py-3 flex items-center gap-2.5">
            <span
              className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                fleetHealthScore >= 82
                  ? 'bg-[#00bc7d]'
                  : fleetHealthScore >= 60
                    ? 'bg-amber-400'
                    : 'bg-red-500'
              }`}
            />
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 truncate">
                Saúde da Frota
              </p>
              <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                {fleetHealthScore}/100
              </p>
            </div>
          </div>

          <div className="px-4 py-3 flex items-center gap-2.5">
            <Wifi
              className={`w-4 h-4 shrink-0 ${
                whatsappSessionsOnline > 0 ? 'text-[#009966] dark:text-emerald-400' : 'text-amber-500'
              }`}
            />
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 truncate">
                Baileys / WhatsApp
              </p>
              <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                {whatsappSessionsOnline}/{Math.max(1, whatsappSessionsTotal)}{' '}
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">online</span>
              </p>
            </div>
          </div>

          <div className="px-4 py-3 flex items-center gap-2.5">
            <Server
              className={`w-4 h-4 shrink-0 ${
                vpsOnline === vpsTotal && vpsTotal > 0 ? 'text-[#009966] dark:text-emerald-400' : 'text-sky-600 dark:text-sky-400'
              }`}
            />
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 truncate">
                Frota VPS · OTA
              </p>
              <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                {vpsOnline}/{vpsTotal}{' '}
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  ({vpsUpdated} OTA)
                </span>
              </p>
            </div>
          </div>

          <div className="px-4 py-3 flex items-center gap-2.5">
            <Activity
              className={`w-4 h-4 shrink-0 ${
                avgLatencyMs <= 900 ? 'text-[#009966] dark:text-emerald-400' : 'text-amber-500'
              }`}
            />
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 truncate">
                Latência Média IA
              </p>
              <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                {avgLatencyMs > 0 ? `${avgLatencyMs} ms` : 'Nominal'}
              </p>
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1 px-4 py-3 flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 shrink-0 text-[#009966] dark:text-emerald-400" />
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 truncate">
                Tenants · Fila IA
              </p>
              <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                {activeTenantsCount}/{tenants.length}{' '}
                <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                  · {pendingAiCount} ação(ões)
                </span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Live Super Admin New Tenant Notifications Inbox */}
      {superAdminNotifications.length > 0 && (
        <section
          data-testid="super-admin-notifications-panel"
          className={`rounded-2xl border shadow-xs overflow-hidden transition-colors ${
            unreadNotificationsCount > 0
              ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/90 dark:border-emerald-800'
              : 'bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-700/80'
          }`}
        >
          <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 dark:border-slate-800 bg-white/80 dark:bg-slate-900/90">
            <button
              type="button"
              onClick={() => setNotificationsExpanded((v) => !v)}
              className="flex items-center gap-2.5 text-left cursor-pointer"
            >
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                  unreadNotificationsCount > 0
                    ? 'bg-[#00bc7d] text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Bell className="w-4 h-4" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                    Notificações de Novos Tenants
                  </h3>
                  {unreadNotificationsCount > 0 ? (
                    <span
                      data-testid="super-admin-unread-badge"
                      className="rounded-full bg-[#00bc7d] px-2 py-0.5 text-[10px] font-bold text-white font-mono tabular-nums"
                    >
                      {unreadNotificationsCount} {unreadNotificationsCount === 1 ? 'nova' : 'novas'}
                    </span>
                  ) : (
                    <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      Tudo lido ({superAdminNotifications.length})
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Avisos em tempo real com perfil completo de cada novo tenant criado pelo site ou Google.
                </p>
              </div>
            </button>

            <div className="flex items-center gap-2">
              {unreadNotificationsCount > 0 && onMarkNotificationsRead && (
                <button
                  type="button"
                  data-testid="super-admin-mark-all-read-btn"
                  onClick={() => void onMarkNotificationsRead()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 transition-colors cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Marcar todas como lidas
                </button>
              )}
              <button
                type="button"
                onClick={() => setNotificationsExpanded((v) => !v)}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {notificationsExpanded ? 'Recolher' : `Mostrar (${superAdminNotifications.length})`}
              </button>
            </div>
          </div>

          {notificationsExpanded && (
            <div className="p-3.5 space-y-2.5 max-h-[380px] overflow-y-auto">
              {superAdminNotifications.slice(0, 12).map((notif) => {
                const p = notif.tenantProfile;
                const cleanPhone = p.ownerPhone && p.ownerPhone !== '5511000000000' ? p.ownerPhone : null;
                const authLabel =
                  p.authMethod === 'google'
                    ? 'Google'
                    : p.authMethod === 'admin'
                      ? 'Super Admin'
                      : 'E-mail';
                const channelLabel =
                  notif.sourceChannel === 'agent_sales_page'
                    ? 'Página Criador de Agente'
                    : notif.sourceChannel === 'signup_page'
                      ? 'Cadastro Rápido'
                      : notif.sourceChannel === 'admin_panel'
                        ? 'Painel Admin'
                        : 'Landing Page';

                return (
                  <div
                    key={notif.id}
                    data-testid={`super-admin-notification-card-${p.tenantId}`}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      notif.read
                        ? 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-700/80'
                        : 'bg-white dark:bg-slate-900 border-emerald-300 dark:border-emerald-700 shadow-xs ring-1 ring-emerald-500/15 dark:ring-emerald-500/25'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        {p.ownerPhotoUrl ? (
                          <img
                            src={p.ownerPhotoUrl}
                            alt={p.ownerName}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-full object-cover border border-emerald-200 dark:border-emerald-700 shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0">
                            {p.companyName.slice(0, 2).toUpperCase()}
                          </div>
                        )}

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {!notif.read && (
                              <span
                                className="w-2 h-2 rounded-full bg-[#00bc7d] shrink-0"
                                title="Não lida"
                              />
                            )}
                            <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                              {p.companyName}
                            </span>
                            <span className="rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/80 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                              {authLabel}
                            </span>
                            {p.googleWorkspaceAuthorized && (
                              <span className="rounded-md bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/80 px-1.5 py-0.5 text-[10px] font-bold text-teal-800 dark:text-teal-300">
                                Sheets · Drive · Apps Script
                              </span>
                            )}
                            <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                              {channelLabel}
                            </span>
                            <span className="rounded-md bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800/80 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800 dark:text-sky-300">
                              {p.nicheName} · {PLAN_SPECS[p.planId]?.name ?? p.planId}
                            </span>
                            <span className="text-[11px] text-slate-400 dark:text-slate-500 font-mono">
                              {formatRelativeTime(notif.createdAt)}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                            <span className="font-semibold text-slate-800 dark:text-slate-100">{p.ownerName}</span>
                            <span className="inline-flex items-center gap-1">
                              <Mail className="w-3 h-3 text-slate-400 dark:text-slate-500" />
                              {p.ownerEmail}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Phone className="w-3 h-3 text-slate-400 dark:text-slate-500" />
                              {cleanPhone ?? 'WhatsApp a informar'}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              Licença: <strong className="text-slate-700 dark:text-slate-200">{p.licenseKey}</strong>
                            </span>
                          </div>

                          {(p.agentName || p.agentPromptSummary || p.websiteUrl || p.instagramHandle) && (
                            <div className="rounded-lg bg-slate-50 dark:bg-slate-950/50 border border-slate-200/80 dark:border-slate-800 p-2.5 space-y-1.5 text-xs">
                              {p.agentName && (
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="inline-flex items-center gap-1 font-bold text-slate-900 dark:text-slate-100">
                                    <Bot className="w-3.5 h-3.5 text-[#009966] dark:text-[#00d68f]" />
                                    {p.agentName}
                                  </span>
                                  {p.agentRole && (
                                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                      · {p.agentRole}
                                    </span>
                                  )}
                                </div>
                              )}
                              {p.agentPromptSummary && (
                                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                                  “{p.agentPromptSummary}”
                                </p>
                              )}
                              <div className="flex flex-wrap items-center gap-1.5">
                                {p.detectedTools?.map((tool) => (
                                  <span
                                    key={tool}
                                    className="rounded bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/80 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300"
                                  >
                                    {tool}
                                  </span>
                                ))}
                                {p.websiteUrl && (
                                  <span className="inline-flex items-center gap-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-600 dark:text-slate-300">
                                    <Globe className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                    {p.websiteUrl}
                                  </span>
                                )}
                                {p.instagramHandle && (
                                  <span className="rounded bg-pink-50 dark:bg-pink-950/50 border border-pink-200/80 dark:border-pink-800/80 px-1.5 py-0.5 text-[10px] font-medium text-pink-700 dark:text-pink-300">
                                    {p.instagramHandle}
                                  </span>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTenantId(p.tenantId);
                            setActiveTab('tenants');
                            if (!notif.read && onMarkNotificationsRead) {
                              void onMarkNotificationsRead(notif.id);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#009966] hover:bg-[#007a55] transition-colors cursor-pointer"
                        >
                          <ExternalLink className="w-3 h-3" />
                          Ver Tenant
                        </button>
                        {!notif.read && onMarkNotificationsRead && (
                          <button
                            type="button"
                            onClick={() => void onMarkNotificationsRead(notif.id)}
                            title="Marcar como lida"
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onDismissNotification && (
                          <button
                            type="button"
                            aria-label="Dispensar notificação"
                            onClick={() => void onDismissNotification(notif.id)}
                            className="p-1.5 rounded-lg text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Super Admin Sub-Navigation Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-1.5 shadow-xs flex flex-wrap items-center gap-1">
        {(
          [
            { key: 'global_telemetry', label: 'Telemetria Geral', icon: Radar, count: 0 },
            { key: 'automations_alerts', label: 'Automações & Alertas', icon: Workflow, count: 0 },
            { key: 'production', label: 'Ambiente de Produção', icon: SlidersHorizontal, count: 0 },
            { key: 'admin_tools', label: 'Ferramentas Admin', icon: Wrench, count: 0 },
            { key: 'ai_command', label: 'Central IA (Comando)', icon: Cpu, count: pendingAiCount },
            { key: 'studio', label: 'Studio, Deploy & VPS', icon: Rocket, count: 0 },
            { key: 'analytics', label: 'Métricas do Site', icon: BarChart3, count: 0 },
            { key: 'tenants', label: 'Tenants & Licenças', icon: ShieldCheck, count: tenants.length },
            { key: 'license_tunnel', label: 'Tunnel & Servidor (Licenças)', icon: Cloud, count: 0 },
            { key: 'mrr', label: 'Faturamento (MRR)', icon: TrendingUp, count: 0 },
            { key: 'gateways', label: 'Gateways (Stripe & MP)', icon: CreditCard, count: 0 },
            { key: 'comissoes', label: 'Comissões & Parceiros', icon: Handshake, count: 0 },
            { key: 'instalador', label: 'Instalador & Supabase', icon: Laptop, count: 0 },
            { key: 'env_config', label: 'Variáveis (.env)', icon: FileCode2, count: 0 },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#009966] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {tab.count > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-mono tabular-nums font-bold leading-none ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeTab === 'global_telemetry' && (
        <AdminGlobalTelemetryPanel
          onOpenAdminTab={(tab) => setActiveTab(tab)}
        />
      )}

      {activeTab === 'automations_alerts' && (
        <AdminAutomationsAlertsPanel tenants={tenants} />
      )}

      {activeTab === 'production' && (
        <AdminProductionControlPanel
          onOpenAdminTab={(tab) => setActiveTab(tab)}
        />
      )}

      {activeTab === 'admin_tools' && (
        <AdminToolsPanel
          tenants={tenants}
          onDataChanged={onRefreshState}
        />
      )}

      {activeTab === 'ai_command' && superAdminAi && superAdminDiagnostics && (
        <AdminAiCommandCenter
          config={superAdminAi}
          diagnostics={superAdminDiagnostics}
          mrrAnalytics={mrrAnalytics}
          onUpdateConfig={onUpdateSuperAdminAiConfig}
          onRunAudit={onRunSuperAdminAudit}
          onExecuteAction={onExecuteSuperAdminAction}
          onDismissAction={onDismissSuperAdminAction}
          onRunAutopilot={onRunSuperAdminAutopilot}
          onAskAi={onAskSuperAdminAi}
        />
      )}

      {activeTab === 'studio' && superAdminStudio && studioOverview && (
        <AdminStudioSuite
          studio={superAdminStudio}
          overview={studioOverview}
          tenants={tenants}
          partners={partners}
          onSaveSiteVersion={onSaveSiteVersion}
          onActivateSiteVersion={onActivateSiteVersion}
          onDeleteSiteVersion={onDeleteSiteVersion}
          onUpdateGitHubConfig={onUpdateGitHubConfig}
          onSyncGitHubCommits={onSyncGitHubCommits}
          onDeployGitHubCommit={onDeployGitHubCommit}
          onCreateVpsBlueprint={onCreateVpsBlueprint}
          onDeleteVpsBlueprint={onDeleteVpsBlueprint}
          onSimulateVpsHeartbeat={onSimulateVpsHeartbeat}
          onDownloadVpsScript={onDownloadVpsScript}
          onUpdateFleetPolicy={onUpdateFleetPolicy}
          onTriggerFleetRollout={onTriggerFleetRollout}
          onUpdateVpsOta={onUpdateVpsOta}
          onSimulateVpsOta={onSimulateVpsOta}
          onCreateMasterLicense={onCreateMasterLicense}
          onUpdateMasterLicense={onUpdateMasterLicense}
          onDeleteMasterLicense={onDeleteMasterLicense}
          onIssueSubLicense={onIssueSubLicense}
          onUpdateSubLicense={onUpdateSubLicense}
          onDeleteSubLicense={onDeleteSubLicense}
        />
      )}

      {activeTab === 'analytics' && (
        <AdminSiteAnalyticsPanel
          summary={siteAnalyticsSummary}
          lgpdBannerConfig={lgpdBannerConfig}
          onRefresh={onRefreshSiteAnalytics}
          onReset={onResetSiteAnalytics}
          onBulkDeleteVisitors={onBulkDeleteSiteVisitors}
          onSaveLgpdBanner={onSaveLgpdBanner}
          onResetLgpdBanner={onResetLgpdBanner}
        />
      )}

      {activeTab === 'mrr' && mrrAnalytics && (
        <AdminMrrPanel
          analytics={mrrAnalytics}
          transactions={billingTransactions}
          tenants={tenants}
          partners={partners}
          onRecordPayment={onRecordBillingPayment}
        />
      )}

      {activeTab === 'gateways' && (
        <AdminGatewaysPanel
          gateways={gateways}
          tenants={tenants}
          onSaveGateway={onSaveGateway}
          onCreateCheckout={onCreateCheckout}
        />
      )}

      {activeTab === 'comissoes' && mrrAnalytics && (
        <AdminCommissionsPanel
          analytics={mrrAnalytics}
          partners={partners}
          commissions={commissions}
          onAddPartner={onAddPartner}
          onUpdatePartnerStatus={onUpdatePartnerStatus}
          onDeletePartner={onDeletePartner}
          onUpdateCommissionStatus={onUpdateCommissionStatus}
        />
      )}

      {activeTab === 'instalador' && (
        <AdminInstallerSupabasePanel
          tenants={tenants}
          supabaseConfig={supabaseConfig}
          onSaveSupabaseConfig={onSaveSupabaseConfig}
          onTestSupabase={onTestSupabase}
          onDownloadInstallerExe={onDownloadInstallerExe}
          onDownloadInstallerZip={onDownloadInstallerZip}
          onFetchInstallerMetadata={onFetchInstallerMetadata}
          onFetchSupabaseSql={onFetchSupabaseSql}
        />
      )}

      {activeTab === 'env_config' && (
        <AdminEnvConfigPanel onEnvChanged={onRefreshState} />
      )}

      {activeTab === 'license_tunnel' && (
        <AdminLicenseTunnelPanel
          sampleLicenseKey={tenants[0]?.licenseKey}
          onOpenEnvTab={() => setActiveTab('env_config')}
        />
      )}

      {activeTab === 'tenants' && (
        <>
      {/* Clickable KPI Fleet Summary */}
      <section aria-label="Resumo da frota de tenants" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setStatusFilter((v) => (v === 'ativa' ? 'todos' : 'ativa'))}
          className={`text-left bg-white dark:bg-slate-900 border rounded-xl p-5 space-y-1 transition-colors cursor-pointer ${
            statusFilter === 'ativa'
              ? 'border-emerald-500 ring-1 ring-emerald-500/30'
              : 'border-slate-200 dark:border-slate-700/80 hover:border-emerald-400 dark:hover:border-emerald-600'
          }`}
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">Tenants ativos e em trial</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-50 font-mono tabular-nums">
            {telemetrySummary.activeCount + telemetrySummary.trialCount} / {telemetrySummary.totalTenants}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {telemetrySummary.graceCount} em carência · {telemetrySummary.blockedCount} bloqueados
          </p>
        </button>

        <button
          type="button"
          onClick={() => setSortBy('mrr_desc')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 hover:border-emerald-400 dark:hover:border-emerald-600 rounded-xl p-5 space-y-1 transition-colors cursor-pointer"
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">Receita recorrente (MRR)</p>
          <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
            {formatBRL(telemetrySummary.mrrBRL)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {telemetrySummary.activeCount + telemetrySummary.graceCount} assinaturas pagas · ordenar por MRR
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((v) => (v === 'vencendo' ? 'todos' : 'vencendo'))}
          className={`text-left bg-white dark:bg-slate-900 border rounded-xl p-5 space-y-1 transition-colors cursor-pointer ${
            statusFilter === 'vencendo'
              ? 'border-amber-500 ring-1 ring-amber-500/30'
              : 'border-slate-200 dark:border-slate-700/80 hover:border-amber-400 dark:hover:border-amber-600'
          }`}
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">Vencendo em até 7 dias</p>
          <p className="text-2xl font-bold text-amber-700 dark:text-amber-400 font-mono tabular-nums">
            {fleetAlerts.expiringSoonCount}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {fleetAlerts.attentionCount} em atenção · {fleetAlerts.highQuotaCount} com cota ≥ 80%
          </p>
        </button>

        <button
          type="button"
          onClick={() => setSortBy('usage_desc')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 hover:border-emerald-400 dark:hover:border-emerald-600 rounded-xl p-5 space-y-1 transition-colors cursor-pointer"
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">Mensagens & mídia / Sessões</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-50 font-mono tabular-nums">
            {(
              telemetrySummary.totalMessages +
              telemetrySummary.totalAudios +
              telemetrySummary.totalImages
            ).toLocaleString('pt-BR')}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {telemetrySummary.activeWhatsAppSessions} online · {telemetrySummary.avgLatencyMs} ms · {telemetrySummary.totalLeads.toLocaleString('pt-BR')} leads
          </p>
        </button>
      </section>

      {/* License Validator + Create Tenant Action Bar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <form onSubmit={(e) => void handleValidateSubmit(e)} className="flex flex-wrap items-center gap-2 flex-1">
            <label htmlFor="validate-license-input" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
              Validar licença:
            </label>
            <input
              id="validate-license-input"
              type="text"
              value={keyToValidate}
              onChange={(e) => setKeyToValidate(e.target.value)}
              placeholder="ZAP-XXXX-XXXX-XXXX"
              className="w-56 px-3 py-2 text-xs font-mono uppercase bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <button
              type="submit"
              disabled={validatingKey || !keyToValidate.trim()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {validatingKey ? 'Validando...' : 'Verificar chave'}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportTenantsCsv}
              disabled={filteredTenants.length === 0 && selectedIds.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              {selectedIds.length > 0 ? `Exportar CSV (${selectedIds.length})` : 'Exportar CSV'}
            </button>

            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap cursor-pointer"
            >
              {showCreateForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              {showCreateForm ? 'Fechar cadastro' : 'Provisionar novo tenant'}
            </button>
          </div>
        </div>

        {validationOutput && (
          <div
            className={`p-3.5 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
              validationOutput.validation.allowed
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-900 dark:text-red-200'
            }`}
          >
            <div className="flex items-start gap-2">
              {validationOutput.validation.allowed ? (
                <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-semibold">
                  {validationOutput.found && validationOutput.tenant
                    ? `${validationOutput.tenant.companyName} (${PLAN_SPECS[validationOutput.tenant.planId].name})`
                    : 'Chave não localizada'}
                </p>
                <p className="mt-0.5">{validationOutput.validation.reason}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setValidationOutput(null)}
              className="text-xs underline self-end sm:self-center cursor-pointer"
            >
              Limpar
            </button>
          </div>
        )}

        {showCreateForm && (
          <form
            onSubmit={(e) => void handleCreateTenant(e)}
            className="pt-4 border-t border-slate-200 dark:border-slate-700/80 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
              <div className="space-y-1">
                <label htmlFor="admin-new-company" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Empresa
                </label>
                <input
                  id="admin-new-company"
                  type="text"
                  required
                  value={newCompany}
                  onChange={(e) => setNewCompany(e.target.value)}
                  placeholder="Ex: Clínica Vida"
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="admin-new-owner" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Responsável
                </label>
                <input
                  id="admin-new-owner"
                  type="text"
                  required
                  value={newOwner}
                  onChange={(e) => setNewOwner(e.target.value)}
                  placeholder="Nome completo"
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="admin-new-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  E-mail
                </label>
                <input
                  id="admin-new-email"
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="contato@empresa.com"
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="admin-new-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  WhatsApp
                </label>
                <input
                  id="admin-new-phone"
                  type="tel"
                  required
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="11 99999-8888"
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="admin-new-niche" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Nicho
                </label>
                <select
                  id="admin-new-niche"
                  value={newNicheId}
                  onChange={(e) => setNewNicheId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  {niches.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="admin-new-plan" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Plano
                </label>
                <select
                  id="admin-new-plan"
                  value={newPlanId}
                  onChange={(e) => setNewPlanId(e.target.value as PlanId)}
                  className="w-full px-2.5 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value="trial">Trial</option>
                  <option value="starter">Starter</option>
                  <option value="pro">Pro</option>
                  <option value="enterprise">Enterprise</option>
                </select>
              </div>
            </div>

            <CompanyIntelligenceFields
              idPrefix="admin-new"
              value={companyDraft}
              onChange={setCompanyDraft}
              compact
            />

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={creatingTenant}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <Radar className="w-3.5 h-3.5" />
                {creatingTenant
                  ? 'Provisionando e varrendo fontes...'
                  : 'Criar tenant e alimentar IA'}
              </button>
            </div>
          </form>
        )}

        {feedback && (
          <div
            role="status"
            className="text-xs font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg px-3 py-2 flex items-center justify-between gap-2"
          >
            <span>{feedback}</span>
            <button
              type="button"
              aria-label="Fechar aviso"
              onClick={() => setFeedback(null)}
              className="cursor-pointer opacity-75 hover:opacity-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {errorMsg && (
          <div
            role="alert"
            className="text-xs font-medium text-red-700 dark:text-red-200 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg px-3 py-2 flex items-center justify-between gap-2"
          >
            <span>{errorMsg}</span>
            <button
              type="button"
              aria-label="Fechar erro"
              onClick={() => setErrorMsg(null)}
              className="cursor-pointer opacity-75 hover:opacity-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </section>

      {/* Bulk Selection Action Bar */}
      {selectedIds.length > 0 && onBulkUpdateTenantLicenses && (
        <section
          aria-label="Ações em lote para tenants selecionados"
          className="bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl px-4 py-3 space-y-3"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-900 dark:text-emerald-200">
              <span className="font-bold">{selectedIds.length} tenant(s) selecionado(s)</span>
              <button
                type="button"
                onClick={() => {
                  setSelectedIds([]);
                  setPendingBulkAction(null);
                  setBulkForceActive(false);
                }}
                className="underline font-medium hover:text-emerald-950 dark:hover:text-white cursor-pointer"
              >
                Limpar seleção
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                ['renew_30', 'renew_90', 'reactivate', 'ensure_serial', 'suspend'] as SelectedTenantBulkAction[]
              ).map((action) => (
                <button
                  key={action}
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => {
                    setPendingBulkAction(action);
                    setBulkForceActive(false);
                  }}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
                    action === 'suspend'
                      ? 'text-red-700 dark:text-red-300 bg-white dark:bg-slate-900 border border-red-200 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-950/60'
                      : 'text-emerald-900 dark:text-emerald-200 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/50'
                  }`}
                >
                  {BULK_ACTION_LABELS[action]}
                </button>
              ))}
            </div>
          </div>

          {pendingBulkAction && (
            <div
              role="alertdialog"
              className="pt-3 border-t border-emerald-200/80 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <div className="space-y-1.5 text-slate-800 dark:text-slate-200">
                <p className="font-bold">
                  Confirmar "{BULK_ACTION_LABELS[pendingBulkAction]}" em {selectedIds.length} tenant(s)?
                </p>
                {pendingBulkAction === 'suspend' && selectedIds.includes(activeTenantId) && (
                  <label className="inline-flex items-center gap-2 text-amber-800 dark:text-amber-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bulkForceActive}
                      onChange={(e) => setBulkForceActive(e.target.checked)}
                      className="rounded border-amber-400 text-red-600 focus:ring-red-500"
                    />
                    Incluir também o workspace atualmente em uso
                  </label>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => {
                    setPendingBulkAction(null);
                    setBulkForceActive(false);
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void handleExecuteBulkAction()}
                  className={`px-3 py-1.5 text-xs font-semibold text-white rounded-lg cursor-pointer disabled:opacity-60 ${
                    pendingBulkAction === 'suspend'
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  {bulkBusy ? 'Aplicando...' : 'Confirmar ação em lote'}
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Main Split: Tenants License Table + Selected Tenant Telemetry Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-700/80 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div
                className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto"
                role="tablist"
                aria-label="Filtrar tenants por status de licença"
              >
                {(['todos', 'ativa', 'trial', 'vencendo', 'carencia', 'suspensa', 'expirada'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    role="tab"
                    aria-selected={statusFilter === st}
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                      statusFilter === st
                        ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {st === 'todos' ? 'Todos' : st === 'vencendo' ? 'Vencendo 7d' : STATUS_META[st].label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:flex-none">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <label htmlFor="tenant-search" className="sr-only">
                    Buscar tenant ou chave
                  </label>
                  <input
                    id="tenant-search"
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Empresa, e-mail, ZAP-... ou serial"
                    className="w-full sm:w-48 pl-8 pr-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <label htmlFor="tenant-niche-filter" className="sr-only">
                  Filtrar por nicho
                </label>
                <select
                  id="tenant-niche-filter"
                  value={nicheFilter}
                  onChange={(e) => setNicheFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value="todos">Todos os nichos</option>
                  {niches.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}
                    </option>
                  ))}
                </select>

                <label htmlFor="tenant-sort-select" className="sr-only">
                  Ordenar tenants
                </label>
                <select
                  id="tenant-sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as TenantSortKey)}
                  className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value="company_asc">Empresa (A–Z)</option>
                  <option value="expires_asc">Vence primeiro</option>
                  <option value="usage_desc">Maior uso de cota</option>
                  <option value="mrr_desc">Maior MRR</option>
                  <option value="heartbeat_desc">Heartbeat recente</option>
                </select>

                {hasActiveTenantFilters && (
                  <button
                    type="button"
                    onClick={handleClearTenantFilters}
                    className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap cursor-pointer"
                  >
                    Limpar filtros
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Mobile Responsive Card List */}
          <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-800">
            {filteredTenants.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
                <p>Nenhum tenant encontrado com os filtros aplicados.</p>
                {hasActiveTenantFilters && (
                  <button
                    type="button"
                    onClick={handleClearTenantFilters}
                    className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                  >
                    Limpar filtros
                  </button>
                )}
              </div>
            ) : (
              filteredTenants.map(({ tenant, evalRes }) => {
                const plan = PLAN_SPECS[tenant.planId];
                const usagePct = calculateQuotaUsagePercent(
                  tenant.telemetry.messagesText,
                  plan.monthlyMessagesLimit,
                );
                const meta = STATUS_META[evalRes.effectiveStatus];
                const checked = selectedIds.includes(tenant.id);
                return (
                  <div
                    key={tenant.id}
                    className={`p-4 space-y-2.5 text-xs ${
                      inspectedEntry?.tenant.id === tenant.id
                        ? 'bg-emerald-50/40 dark:bg-emerald-950/25'
                        : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          aria-label={`Selecionar ${tenant.companyName}`}
                          checked={checked}
                          onChange={() => toggleSelectTenant(tenant.id)}
                          className="mt-0.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-600"
                        />
                        <button
                          type="button"
                          onClick={() => setSelectedTenantId(tenant.id)}
                          className="text-left min-w-0 cursor-pointer"
                        >
                          <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {tenant.companyName}
                            {tenant.id === activeTenantId && (
                              <span className="ml-1 text-emerald-700 dark:text-emerald-400 font-normal">· em uso</span>
                            )}
                          </p>
                          <p className="text-slate-500 dark:text-slate-400">
                            {plan.name} · {formatBRL(plan.monthlyPriceBRL)} · {nicheMap[tenant.nicheId] ?? tenant.nicheId}
                          </p>
                        </button>
                      </div>
                      <span className={`font-semibold shrink-0 ${meta.tone}`}>{meta.label}</span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      <button
                        type="button"
                        onClick={() => void copyLicense(tenant)}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        {tenant.licenseKey}
                        {copiedKeyId === tenant.id ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                      <span>Vence {formatDateBR(tenant.expiresAt)}</span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex-1 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            usagePct >= 90 ? 'bg-red-600' : usagePct >= 70 ? 'bg-amber-600' : 'bg-emerald-700'
                          }`}
                          style={{ width: `${usagePct}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-mono text-slate-600 dark:text-slate-300">{usagePct}%</span>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setSelectedTenantId(tenant.id)}
                        className="flex-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md cursor-pointer"
                      >
                        Gerenciar
                      </button>
                      <button
                        type="button"
                        disabled={busyId === tenant.id}
                        onClick={() =>
                          void runAction(
                            tenant.id,
                            `Workspace alternado para ${tenant.companyName}.`,
                            () => onActivateTenant(tenant.id),
                          )
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 rounded-md cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Abrir
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700/80 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                  <th className="py-3 pl-4 pr-2 w-8">
                    <input
                      type="checkbox"
                      aria-label="Selecionar todos os tenants visíveis"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      className="rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-600"
                    />
                  </th>
                  <th className="py-3 px-3 font-medium">Tenant / Nicho</th>
                  <th className="py-3 px-3 font-medium">Plano & Licença</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                  <th className="py-3 px-3 font-medium text-right">Cota Msgs</th>
                  <th className="py-3 px-4 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {filteredTenants.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 px-4 text-center text-slate-500 dark:text-slate-400">
                      Nenhum tenant encontrado com os filtros aplicados.
                    </td>
                  </tr>
                ) : (
                  filteredTenants.map(({ tenant, evalRes }) => {
                    const plan = PLAN_SPECS[tenant.planId];
                    const usagePct = calculateQuotaUsagePercent(
                      tenant.telemetry.messagesText,
                      plan.monthlyMessagesLimit,
                    );
                    const isSelected = inspectedEntry?.tenant.id === tenant.id;
                    const isCurrentWorkspace = tenant.id === activeTenantId;
                    const meta = STATUS_META[evalRes.effectiveStatus];
                    const checked = selectedIds.includes(tenant.id);

                    return (
                      <tr
                        key={tenant.id}
                        className={`transition-colors ${
                          isSelected
                            ? 'bg-emerald-50/40 dark:bg-emerald-950/25'
                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-3.5 pl-4 pr-2">
                          <input
                            type="checkbox"
                            aria-label={`Selecionar ${tenant.companyName}`}
                            checked={checked}
                            onChange={() => toggleSelectTenant(tenant.id)}
                            className="rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-600"
                          />
                        </td>
                        <td className="py-3.5 px-3">
                          <button
                            type="button"
                            onClick={() => setSelectedTenantId(tenant.id)}
                            className="text-left group cursor-pointer"
                          >
                            <p className="font-semibold text-slate-900 dark:text-slate-100 group-hover:text-emerald-700 dark:group-hover:text-emerald-400">
                              {tenant.companyName}
                              {isCurrentWorkspace && (
                                <span className="ml-1.5 text-emerald-700 dark:text-emerald-400 font-normal">· em uso</span>
                              )}
                            </p>
                            <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                              {nicheMap[tenant.nicheId] ?? tenant.nicheId} · {tenant.ownerName}
                            </p>
                          </button>
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            {plan.name} · {formatBRL(plan.monthlyPriceBRL)}
                          </p>
                          <div className="mt-0.5 flex items-center gap-1.5 font-mono text-slate-500 dark:text-slate-400">
                            <span className="whitespace-nowrap">{tenant.licenseKey}</span>
                            <button
                              type="button"
                              aria-label={`Copiar chave ${tenant.licenseKey}`}
                              onClick={() => void copyLicense(tenant)}
                              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                            >
                              {copiedKeyId === tenant.id ? (
                                <Check className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          <p className={`font-semibold ${meta.tone}`}>{meta.label}</p>
                          <p className="text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                            Vence {formatDateBR(tenant.expiresAt)}
                          </p>
                        </td>

                        <td className="py-3.5 px-3 text-right font-mono tabular-nums">
                          <p className="text-slate-900 dark:text-slate-100 font-medium">
                            {tenant.telemetry.messagesText.toLocaleString('pt-BR')} /{' '}
                            {plan.monthlyMessagesLimit.toLocaleString('pt-BR')}
                          </p>
                          <div className="mt-1 w-24 ml-auto h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                usagePct >= 90 ? 'bg-red-600' : usagePct >= 70 ? 'bg-amber-600' : 'bg-emerald-700'
                              }`}
                              style={{ width: `${usagePct}%` }}
                            />
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedTenantId(tenant.id)}
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                            >
                              Gerenciar
                            </button>
                            <button
                              type="button"
                              disabled={busyId === tenant.id}
                              onClick={() =>
                                void runAction(
                                  tenant.id,
                                  `Workspace alternado para ${tenant.companyName}.`,
                                  () => onActivateTenant(tenant.id),
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-md cursor-pointer"
                            >
                              <ExternalLink className="w-3 h-3" />
                              Abrir
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right: License Control & Deep Telemetry Panel */}
        <aside className="xl:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl p-5 space-y-5">
          {inspectedEntry ? (
            <>
              <div className="space-y-1 pb-4 border-b border-slate-200 dark:border-slate-700/80">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                      {inspectedEntry.tenant.companyName}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {inspectedEntry.tenant.ownerName} · {inspectedEntry.tenant.ownerEmail}
                    </p>
                  </div>
                  <span className={`text-xs font-semibold ${STATUS_META[inspectedEntry.evalRes.effectiveStatus].tone}`}>
                    {STATUS_META[inspectedEntry.evalRes.effectiveStatus].label}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">{inspectedEntry.evalRes.reason}</p>
              </div>

              {/* License Controls */}
              <div className="space-y-3">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">Controle de licença</p>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label htmlFor="inspect-plan" className="block text-xs text-slate-600 dark:text-slate-400">
                      Plano contratado
                    </label>
                    <select
                      id="inspect-plan"
                      value={inspectedEntry.tenant.planId}
                      disabled={busyId === inspectedEntry.tenant.id}
                      onChange={(e) =>
                        void runAction(
                          inspectedEntry.tenant.id,
                          `Plano de ${inspectedEntry.tenant.companyName} atualizado.`,
                          () =>
                            onUpdateLicense(inspectedEntry.tenant.id, {
                              planId: e.target.value as PlanId,
                            }),
                        )
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                    >
                      <option value="trial">Trial (R$ 0)</option>
                      <option value="starter">Starter (R$ 197)</option>
                      <option value="pro">Pro (R$ 497)</option>
                      <option value="enterprise">Enterprise (R$ 1.290)</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="inspect-grace" className="block text-xs text-slate-600 dark:text-slate-400">
                      Carência (horas)
                    </label>
                    <select
                      id="inspect-grace"
                      value={inspectedEntry.tenant.graceHours}
                      disabled={busyId === inspectedEntry.tenant.id}
                      onChange={(e) =>
                        void runAction(
                          inspectedEntry.tenant.id,
                          `Carência ajustada para ${e.target.value}h.`,
                          () =>
                            onUpdateLicense(inspectedEntry.tenant.id, {
                              graceHours: Number(e.target.value),
                            }),
                        )
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 font-mono"
                    >
                      <option value={24}>24h</option>
                      <option value={48}>48h</option>
                      <option value={72}>72h</option>
                      <option value={120}>120h</option>
                      <option value={168}>168h (7d)</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyId === inspectedEntry.tenant.id}
                    onClick={() =>
                      void runAction(
                        inspectedEntry.tenant.id,
                        `Licença de ${inspectedEntry.tenant.companyName} renovada por +30 dias.`,
                        () =>
                          onUpdateLicense(inspectedEntry.tenant.id, {
                            renewDays: 30,
                            status: inspectedEntry.tenant.planId === 'trial' ? 'trial' : 'ativa',
                          }),
                      )
                    }
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
                  >
                    Renovar +30 dias
                  </button>

                  {inspectedEntry.evalRes.effectiveStatus === 'suspensa' ? (
                    <button
                      type="button"
                      disabled={busyId === inspectedEntry.tenant.id}
                      onClick={() =>
                        void runAction(
                          inspectedEntry.tenant.id,
                          `Licença de ${inspectedEntry.tenant.companyName} reativada.`,
                          () =>
                            onUpdateLicense(inspectedEntry.tenant.id, {
                              status: inspectedEntry.tenant.planId === 'trial' ? 'trial' : 'ativa',
                            }),
                        )
                      }
                      className="px-3 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-md hover:bg-emerald-100 cursor-pointer"
                    >
                      Reativar licença
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === inspectedEntry.tenant.id}
                      onClick={() =>
                        setPendingSingleConfirm({ kind: 'suspend', tenant: inspectedEntry.tenant })
                      }
                      className="px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 bg-white dark:bg-slate-800 border border-red-200 dark:border-red-800 rounded-md hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                    >
                      Suspender licença
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busyId === inspectedEntry.tenant.id}
                    onClick={() =>
                      setPendingSingleConfirm({
                        kind: 'regenerate_key',
                        tenant: inspectedEntry.tenant,
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Nova chave
                  </button>
                </div>

                {/* Inline Explicit Confirmation for Sensitive Single-Tenant Actions */}
                {pendingSingleConfirm &&
                  pendingSingleConfirm.tenant.id === inspectedEntry.tenant.id && (
                    <div
                      role="alertdialog"
                      className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 text-xs space-y-2"
                    >
                      <p className="font-bold text-red-900 dark:text-red-200">
                        {pendingSingleConfirm.kind === 'delete'
                          ? `Remover definitivamente "${pendingSingleConfirm.tenant.companyName}"?`
                          : pendingSingleConfirm.kind === 'suspend'
                            ? `Suspender licença de "${pendingSingleConfirm.tenant.companyName}"?`
                            : `Emitir nova chave para "${pendingSingleConfirm.tenant.companyName}"?`}
                      </p>
                      <p className="text-red-800 dark:text-red-300">
                        {pendingSingleConfirm.kind === 'delete'
                          ? 'Todos os dados, chaves de API e webhooks deste tenant serão removidos.'
                          : pendingSingleConfirm.kind === 'suspend'
                            ? 'O tenant ficará bloqueado imediatamente até ser reativado.'
                            : 'A chave de licença anterior deixará de validar novas instalações.'}
                      </p>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setPendingSingleConfirm(null)}
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={busyId === inspectedEntry.tenant.id}
                          onClick={() => {
                            const { kind, tenant } = pendingSingleConfirm;
                            setPendingSingleConfirm(null);
                            if (kind === 'delete') {
                              void runAction(tenant.id, `Tenant ${tenant.companyName} removido.`, () =>
                                onDeleteTenant(tenant.id),
                              );
                            } else if (kind === 'suspend') {
                              void runAction(
                                tenant.id,
                                `Licença de ${tenant.companyName} suspensa.`,
                                () => onUpdateLicense(tenant.id, { status: 'suspensa' }),
                              );
                            } else {
                              void runAction(
                                tenant.id,
                                `Nova chave de licença emitida para ${tenant.companyName}.`,
                                () => onUpdateLicense(tenant.id, { regenerateKey: true }),
                              );
                            }
                          }}
                          className="px-2.5 py-1 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer"
                        >
                          Confirmar
                        </button>
                      </div>
                    </div>
                  )}
              </div>

              {/* Company Intelligence & Web Scan Summary */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-700/80 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    <Radar className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    Inteligência Empresarial &amp; Fontes IA
                  </span>
                  {onScanTenantKnowledge && (
                    <button
                      type="button"
                      disabled={busyId === inspectedEntry.tenant.id}
                      onClick={() =>
                        void runAction(
                          inspectedEntry.tenant.id,
                          `Varredura web concluída para ${inspectedEntry.tenant.companyName}.`,
                          () => onScanTenantKnowledge(inspectedEntry.tenant.id),
                        )
                      }
                      className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap cursor-pointer"
                    >
                      Reescanear fontes
                    </button>
                  )}
                </div>
                <div className="p-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-md text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                  <p>
                    <span className="font-medium text-slate-800 dark:text-slate-200">Site: </span>
                    {inspectedEntry.tenant.knowledgeBase?.profile.websiteUrl || 'Não informado'}
                  </p>
                  <p>
                    <span className="font-medium text-slate-800 dark:text-slate-200">Fontes varridas: </span>
                    <span className="font-mono tabular-nums">
                      {inspectedEntry.tenant.knowledgeBase?.sources.length ?? 0}
                    </span>{' '}
                    ·{' '}
                    <span className="font-medium text-slate-800 dark:text-slate-200">Links relacionados: </span>
                    <span className="font-mono tabular-nums">
                      {inspectedEntry.tenant.knowledgeBase?.profile.referenceUrls.length ?? 0}
                    </span>
                  </p>
                  {inspectedEntry.tenant.knowledgeBase?.lastScanSummary && (
                    <p className="text-slate-500 dark:text-slate-400">
                      {inspectedEntry.tenant.knowledgeBase.lastScanSummary}
                    </p>
                  )}
                </div>
              </div>

              {/* Telemetry Breakdown */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-700/80 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">Telemetria do tenant</p>
                  <button
                    type="button"
                    disabled={busyId === inspectedEntry.tenant.id}
                    onClick={() =>
                      void runAction(
                        inspectedEntry.tenant.id,
                        `Heartbeat de telemetria registrado para ${inspectedEntry.tenant.companyName}.`,
                        () => onSendHeartbeat(inspectedEntry.tenant.id),
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    Coletar heartbeat
                  </button>
                </div>

                <dl className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-2.5 bg-slate-50 dark:bg-slate-950/50 rounded-md">
                    <dt className="text-slate-500 dark:text-slate-400">Áudios PTT / Transcrições</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                      {inspectedEntry.tenant.telemetry.audiosProcessed.toLocaleString('pt-BR')} /{' '}
                      {PLAN_SPECS[inspectedEntry.tenant.planId].monthlyAudioLimit.toLocaleString('pt-BR')}
                    </dd>
                  </div>
                  <div className="p-2.5 bg-slate-50 dark:bg-slate-950/50 rounded-md">
                    <dt className="text-slate-500 dark:text-slate-400">Imagens & Cards PNG</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                      {inspectedEntry.tenant.telemetry.imagesProcessed.toLocaleString('pt-BR')} /{' '}
                      {PLAN_SPECS[inspectedEntry.tenant.planId].monthlyCardsLimit.toLocaleString('pt-BR')}
                    </dd>
                  </div>
                  <div className="p-2.5 bg-slate-50 dark:bg-slate-950/50 rounded-md">
                    <dt className="text-slate-500 dark:text-slate-400">Respostas IA / Latência</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                      {inspectedEntry.tenant.telemetry.aiRepliesCount.toLocaleString('pt-BR')} ·{' '}
                      {inspectedEntry.tenant.telemetry.avgLatencyMs} ms
                    </dd>
                  </div>
                  <div className="p-2.5 bg-slate-50 dark:bg-slate-950/50 rounded-md">
                    <dt className="text-slate-500 dark:text-slate-400">Último heartbeat</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                      {formatRelativeTime(inspectedEntry.tenant.telemetry.lastHeartbeatAt)} ·{' '}
                      {inspectedEntry.tenant.telemetry.uptimePercent}%
                    </dd>
                  </div>
                </dl>

                <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono">
                    Sessões Baileys: {inspectedEntry.tenant.telemetry.activeSessions}/
                    {PLAN_SPECS[inspectedEntry.tenant.planId].maxSessions}
                  </span>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        void onDownloadInstallerExe(
                          inspectedEntry.tenant.id,
                          inspectedEntry.tenant.slug,
                        )
                      }
                      className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Instalador (.exe)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onDownloadInstallerZip(
                          inspectedEntry.tenant.id,
                          inspectedEntry.tenant.slug,
                        )
                      }
                      className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Pacote (.zip)
                    </button>
                    {tenants.length > 1 && (
                      <button
                        type="button"
                        disabled={busyId === inspectedEntry.tenant.id}
                        onClick={() =>
                          setPendingSingleConfirm({
                            kind: 'delete',
                            tenant: inspectedEntry.tenant,
                          })
                        }
                        className="inline-flex items-center gap-1 text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remover tenant
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Selecione um tenant na tabela para inspecionar.
            </p>
          )}
        </aside>
      </div>

      {/* Live Telemetry Event Log */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700/80 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Eventos recentes de telemetria e licenciamento
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {telemetryEvents.length} registros
          </span>
        </div>
        <ul className="divide-y divide-slate-200 dark:divide-slate-800 max-h-72 overflow-y-auto">
          {telemetryEvents.slice(0, 15).map((evt) => (
            <li
              key={evt.id}
              className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <span className="font-semibold text-slate-900 dark:text-slate-100">{evt.companyName}</span>
                <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">{EVENT_LABELS[evt.type]}</span>
                <p className="text-slate-600 dark:text-slate-400 mt-0.5">{evt.summary}</p>
              </div>
              <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap shrink-0">
                {formatRelativeTime(evt.timestamp)}
              </span>
            </li>
          ))}
        </ul>
      </section>
        </>
      )}
    </div>
  );
}
