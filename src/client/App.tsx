import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Bike,
  Bot,
  Calculator,
  Check,
  ChevronDown,
  Code2,
  Copy,
  Download,
  FileCheck2,
  FileText,
  Globe,
  GraduationCap,
  KeyRound,
  Layers,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Maximize2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRight,
  Plug,
  Plus,
  Puzzle,
  Repeat,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
  Webhook,
  X,
  Zap,
} from 'lucide-react';
import {
  activateTenantApi,
  addCatalogItemApi,
  addPartnerApi,
  addTenantAiKeyApi,
  addTenantWebhookApi,
  applyNiche,
  createGatewayCheckoutApi,
  createInvoice,
  createLead,
  createSession,
  deleteCatalogItemApi,
  deleteLead,
  deletePartnerApi,
  deleteTenantAiKeyApi,
  deleteTenantApi,
  bulkRetryWebhookDeliveriesApi,
  bulkCatalogItemsApi,
  bulkTenantAiKeysApi,
  bulkTenantWebhooksApi,
  createCustomLeadFieldApi,
  updateCustomLeadFieldApi,
  deleteCustomLeadFieldApi,
  updateLeadCollectionRulesApi,
  applyCustomLeadFieldPresetApi,
  deleteTenantWebhookApi,
  downloadTenantInstallerExe,
  downloadTenantInstallerZip,
  fetchAppState,
  type NicheCatalogItem,
  fetchInvoiceById,
  fetchSupabaseSchemaSql,
  fetchTenantInstallerMetadataApi,
  generateSimulationCard,
  previewTtsVoiceApi,
  provisionTenantApi,
  recordBillingTransactionApi,
  recordCatalogItemEventApi,
  requestLeadCopilotApi,
  retryTenantWebhookDeliveryApi,
  dispatchSingleWebhookEventApi,
  dispatchTenantWebhookEventApi,
  rotatePixWebhookSecretApi,
  saveSettings,
  scanTenantKnowledgeApi,
  sendLeadMessage,
  sendTenantHeartbeatApi,
  simulatePixWebhookApi,
  clearPixWebhookLogsApi,
  syncBusinessCatalogApi,
  testSupabaseConnectionApi,
  testTenantAiKeyApi,
  testTenantWebhookApi,
  updateCatalogConfigApi,
  updateCatalogItemApi,
  updateCommissionStatusApi,
  bulkUpdateCommissionsApi,
  updateGatewayConfigApi,
  updateInvoiceStatus,
  updateInvoiceApi,
  deleteInvoiceApi,
  remindInvoiceApi,
  bulkUpdateInvoicesApi,
  updateLead,
  updatePartnerApi,
  updatePixWebhookConfigApi,
  updateSession,
  updateSupabaseConfigApi,
  updateTenantAiKeyApi,
  updateTenantBrandApi,
  updateTenantKnowledgeApi,
  deleteTenantKnowledgeSourceApi,
  clearTenantKnowledgeSourcesApi,
  bulkUpdateSelectedTenantsLicenseApi,
  updateTenantLicenseApi,
  addTrainingQaApi,
  autoGenerateAgentTeamApi,
  createBroadcastCampaignApi,
  createCalendarEventApi,
  bulkDecideTrainingQaApi,
  decideTrainingQaApi,
  toggleTrainingQaApi,
  syncProfileQuickNoteToCrmApi,
  deleteBroadcastCampaignApi,
  dispatchBroadcastCampaignApi,
  rotateMcpTokenApi,
  sendCalendarReminderApi,
  sendFollowUpDraftApi,
  sendBulkFollowUpApi,
  bulkUpdateLeadsApi,
  applyLeadRoutingPlanApi,
  testAgentSandboxApi,
  updateBroadcastCampaignApi,
  updatePlatformConfigApi,
  quickCreateAgentApi,
  updateTenantWebhookApi,
  saveExternalStockConfigApi,
  scanExternalStorefrontApi,
  lookupExternalStockApi,
  createBackorderRequestApi,
  bulkDecideBackordersApi,
  decideBackorderRequestApi,
  updateWhatsAppBotModeApi,
  testBotCommanderCommandApi,
  deleteBotCommanderInstructionApi,
  validateLicenseKeyApi,
  updateSuperAdminAiConfigApi,
  runSuperAdminAuditApi,
  executeSuperAdminActionApi,
  dismissSuperAdminActionApi,
  runSuperAdminAutopilotApi,
  runSuperAdminCommandApi,
  askSuperAdminAiApi,
  fetchAdminSiteAnalyticsApi,
  resetAdminSiteAnalyticsApi,
  bulkDeleteAdminSiteVisitorsApi,
  generateAiMessageTemplateApi,
  updateAdminLgpdBannerApi,
  resetAdminLgpdBannerApi,
  saveStudioSiteVersionApi,
  activateStudioSiteVersionApi,
  deleteStudioSiteVersionApi,
  updateStudioGitHubConfigApi,
  syncStudioGitHubCommitsApi,
  deployStudioGitHubCommitApi,
  createStudioVpsBlueprintApi,
  deleteStudioVpsBlueprintApi,
  simulateStudioVpsHeartbeatApi,
  downloadStudioVpsScriptApi,
  updateStudioFleetPolicyApi,
  triggerStudioFleetRolloutApi,
  updateStudioVpsOtaApi,
  simulateStudioVpsOtaApi,
  createAffiliateMasterLicenseApi,
  updateAffiliateMasterLicenseApi,
  deleteAffiliateMasterLicenseApi,
  issueAffiliateSubLicenseApi,
  updateAffiliateSubLicenseApi,
  deleteAffiliateSubLicenseApi,
  fetchUiDisplayConfigApi,
  saveTenantGoogleSetupApi,
  saveTenantTrackingApi,
  markAdminNotificationsReadApi,
  dismissAdminNotificationApi,
  dispatchTenantAlertWebhookApi,
  searchLeadsByDocumentApi,
  type AppStateResponse,
} from './api';
import {
  dispatchAutoPageView,
  dispatchTenantTrackingEvent,
  ensureTenantTrackingLoaded,
} from './trackingDispatcher';
import { countUnreadNotifications } from '../shared/adminNotifications';
import { formatBRL, type Invoice, type LeadStage } from '../shared/consortium';
import { PLAN_SPECS, resolveTenantInstallSerial, type TenantRecord } from '../shared/tenants';
import {
  SIDEBAR_COLLAPSED_STORAGE_KEY,
  getSidebarToggleMeta,
  parseSidebarCollapsed,
  serializeSidebarCollapsed,
} from '../shared/sidebarState';
import {
  extractSearchDigits,
  mergeRemoteDocumentSuggestions,
  searchSidebarIndex,
  type SidebarAutocompleteSuggestion,
  type SidebarLeadFilterMode,
  type SidebarSearchResultItem,
} from '../shared/sidebarSearch';
import type { LeadDocumentSearchResultItem } from '../shared/leadDocumentSearch';
import {
  buildLeadPrefillFromQuery,
  computeHandoffAlerts,
  type LeadPrefillFromSearch,
} from '../shared/handoffAlerts';
import type { TenantInstallerExeMetadata } from '../shared/tenantInstaller';
import { useFirebaseAuth } from './components/FirebaseAuthProvider';
import { safeCopyToClipboard } from './utils/clipboard';
import { SidebarIndexedResults, SidebarQuickSearchInput } from './components/SidebarQuickSearch';
import { DashboardIaView } from './components/DashboardIaView';
import { GreenMascot, MascotDuo } from './components/BrandMascots';
import { FollowUpView } from './components/FollowUpView';
import { computeLeadSlaStatus, getSlaThresholds } from '../shared/teamOps';
import { NICHE_PRESETS } from '../shared/niches';
import { BroadcastCampaignsView } from './components/BroadcastCampaignsView';
import { AgentStudioView } from './components/AgentStudioView';
import { MascotSalesTrainerView } from './components/MascotSalesTrainerView';
import { DevPortalView } from './components/DevPortalView';
import { AddonMarketplaceView } from './components/AddonMarketplaceView';
import { DeliveryHubView } from './components/DeliveryHubView';
import { PublicLicensePortalPage } from './components/PublicLicensePortalPage';
import { SupportCollaboratorPortalPage } from './components/SupportCollaboratorPortalPage';
import { IntegrationsHubView } from './components/IntegrationsHubView';
import { MessageTemplatesGalleryView } from './components/MessageTemplatesGalleryView';
import { LeadsView } from './components/LeadsView';
import { ConversationsView } from './components/ConversationsView';
import { CatalogRankingView } from './components/CatalogRankingView';
import { SimulatorView } from './components/SimulatorView';
import { InvoicesView } from './components/InvoicesView';
import { WhatsAppSettingsView } from './components/WhatsAppSettingsView';
import { TenantApiKeysView } from './components/TenantApiKeysView';
import { TenantWebhooksView } from './components/TenantWebhooksView';
import { NichesView } from './components/NichesView';
import { AdminLicensesView } from './components/AdminLicensesView';
import { SuperAdminShell } from './components/SuperAdminShell';
import { ChangelogPopover } from './components/ChangelogPopover';
import { AccountProfileModal } from './components/AccountProfileModal';
import {
  formatWorkspaceDocumentTitle,
  resolveTenantBrand,
} from '../shared/tenantBrand';
import {
  SIDEBAR_MORE_TOOLS_STORAGE_KEY,
  parseSidebarMoreExpanded,
  partitionSidebarNavItems,
} from '../shared/sidebarNavigation';
import {
  CANONICAL_SUPER_ADMIN_PATH,
  isSuperAdminPath,
  resolveAdminGateState,
  shouldShowTenantInspectionBar,
} from '../shared/surfaceRouting';
import {
  computeGraceBlockDeadlineIso,
  formatDateTimePtBr,
  formatLicenseCountdownBadge,
  getLicenseVisualTone,
} from '../shared/androidAndLicenseHelpers';
import { LandingPage } from './components/LandingPage';
import { AgentCreatorSalesPage } from './components/AgentCreatorSalesPage';
import { NicheSalesPage, type NicheSalesProfession } from './components/NicheSalesPage';
import { EcommerceSalesPage } from './components/EcommerceSalesPage';
import { DeliverySalesPage } from './components/DeliverySalesPage';
import { PublicFreelancePage } from './components/PublicFreelancePage';
import { AffiliateSalesPage } from './components/AffiliateSalesPage';
import { TenantSignupPage } from './components/TenantSignupPage';
import { PasswordResetPage } from './components/PasswordResetPage';
import { applyRouteSeoMeta } from '../shared/growthSeoHardening';
import { applyRouteJsonLd } from '../shared/llmDiscovery';
import { NewLeadModal } from './components/NewLeadModal';
import { QrMatrix } from './components/QrMatrix';
import { ThemeToggleButton } from './components/ThemeProvider';
import { ProductionGlobalStatusBar } from './components/ProductionGlobalStatusBar';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { TenantAndroidApkModal } from './components/TenantAndroidApkModal';
import { TenantApkManagerView } from './components/TenantApkManagerView';
import { WhatsAppExtensionHubView } from './components/WhatsAppExtensionHubView';
import {
  EXTENSION_BRIDGE_SOURCE,
  buildInsertTextBridgeMessage,
  matchLeadIdByWhatsAppContext,
  parseExtensionBridgeMessage,
  type WhatsAppWebContextPayload,
} from '../shared/browserExtension';
import { OfflineIndicator } from './components/PWAInstallPrompt';
import { getSectionMotionPreset } from '../shared/theme';
import {
  DEFAULT_UI_DISPLAY_CONFIG,
  getActiveBgClasses,
  getActiveIndicatorClasses,
  getActiveShadowClass,
  getButtonAlignClass,
  getButtonDensityClass,
  getButtonRadiusClass,
  getHoverButtonClasses,
  getIconMotionClass,
  getSectionDurationScale,
  getSidebarMotionTransition,
  getSidebarWidthClass,
  resolveEffectiveItemOrder,
  resolveEffectiveNavGroupOrder,
  type UiDisplayConfig,
} from '../shared/uiDisplayConfig';
import type { PublicVerticalPath } from '../shared/ecommercePlaybook';
import {
  NOTIFICATION_CHIME_STORAGE_KEY,
  detectLeadNotificationEvents,
  parseNotificationChimePrefs,
  serializeNotificationChimePrefs,
  snapshotLeadsForNotifications,
  type LeadNotificationSnapshot,
  type NotificationChimePrefs,
} from '../shared/notificationChimes';
import {
  playMessageArrivalChime,
  playStageChangeChime,
  unlockNotificationAudio,
} from './utils/soundChimes';
import { SoundNotificationControl } from './components/SoundNotificationControl';
import {
  DEFAULT_TENANT_URGENT_ALERT_CONFIG,
  buildUrgentAlertWebhookPayload,
  detectTenantUrgentAlerts,
  getTenantAlertStorageKey,
  parseTenantUrgentAlertConfig,
  shouldEmitTenantAlert,
  snapshotTenantUrgentAlerts,
  validateTenantAlertWebhookUrl,
  type DetectedTenantAlertEvent,
  type TenantAlertHistoryEntry,
  type TenantUrgentAlertConfig,
  type TenantUrgentAlertSnapshot,
} from '../shared/tenantAlerts';
import {
  playTenantUrgentAlertSound,
  showBrowserUrgentNotification,
} from './utils/urgentAlerts';

type SectionKey =
  | 'dashboard_ia'
  | 'crm'
  | 'conversas'
  | 'followup'
  | 'campanhas'
  | 'modelos'
  | 'adestrar_mascote'
  | 'editor_agente'
  | 'integracoes'
  | 'catalogo'
  | 'simulador'
  | 'faturas'
  | 'nichos'
  | 'chaves'
  | 'webhooks'
  | 'dev_portal'
  | 'marketplace'
  | 'delivery'
  | 'configuracoes'
  | 'apps_android'
  | 'extensao_web';

type AppSurface =
  | 'landing'
  | 'sales_agent_creator'
  | 'niche_advogados'
  | 'niche_dentistas'
  | 'niche_medicos'
  | 'niche_contadores'
  | 'niche_imobiliarias'
  | 'niche_estetica'
  | 'niche_consorcio'
  | 'niche_nail_design'
  | 'niche_barbeiro'
  | 'niche_lash'
  | 'niche_ecommerce'
  | 'niche_delivery'
  | 'public_freelas'
  | 'public_license'
  | 'support_portal'
  | 'affiliate_sales'
  | 'signup'
  | 'login'
  | 'reset_password'
  | 'super_admin'
  | 'workspace';

const REGULATED_SURFACE_TO_PROFESSION: Partial<Record<AppSurface, NicheSalesProfession>> = {
  niche_advogados: 'advogados',
  niche_dentistas: 'dentistas',
  niche_medicos: 'medicos',
  niche_contadores: 'contadores',
  niche_imobiliarias: 'imobiliarias',
  niche_estetica: 'estetica',
  niche_consorcio: 'consorcio',
  niche_nail_design: 'nail_design',
  niche_barbeiro: 'barbeiro',
  niche_lash: 'lash',
};

const REF_STORAGE_KEY = 'zapsaas_partner_ref';

type NavGroupKey = 'root' | 'agentes' | 'conectar' | 'operacao' | 'gestao';

const NAV_ITEMS: Array<{
  key: SectionKey;
  label: string;
  icon: typeof LayoutDashboard;
  group: NavGroupKey;
  badge?: string;
  badgeTone?: 'solid' | 'soft';
}> = [
  { key: 'dashboard_ia', label: 'Dashboard', icon: LayoutDashboard, group: 'root', badge: 'NOVO', badgeTone: 'solid' },
  { key: 'adestrar_mascote', label: 'Adestrar Mascote', icon: GraduationCap, group: 'agentes', badge: 'Novo', badgeTone: 'soft' },
  { key: 'editor_agente', label: 'Agentes & Estúdio', icon: Bot, group: 'agentes' },
  { key: 'followup', label: 'Follow-up', icon: Repeat, group: 'agentes', badge: 'Novo', badgeTone: 'soft' },
  { key: 'campanhas', label: 'Campanhas', icon: Megaphone, group: 'agentes' },
  { key: 'modelos', label: 'Modelos WhatsApp', icon: FileCheck2, group: 'agentes' },
  { key: 'integracoes', label: 'Integrações & MCP', icon: Plug, group: 'conectar', badge: 'Novo', badgeTone: 'soft' },
  { key: 'webhooks', label: 'Webhooks', icon: Webhook, group: 'conectar' },
  { key: 'chaves', label: 'Chaves de API', icon: KeyRound, group: 'conectar' },
  { key: 'dev_portal', label: 'Dev & Docs', icon: Code2, group: 'conectar', badge: 'API', badgeTone: 'soft' },
  { key: 'marketplace', label: 'Marketplace', icon: Store, group: 'conectar', badge: 'NOVO', badgeTone: 'solid' },
  { key: 'configuracoes', label: 'WhatsApp e IA', icon: Settings, group: 'conectar' },
  { key: 'extensao_web', label: 'Extensão WhatsApp', icon: Puzzle, group: 'conectar', badge: 'Novo', badgeTone: 'soft' },
  { key: 'conversas', label: 'Chat', icon: MessageSquare, group: 'operacao' },
  { key: 'crm', label: 'Kanban / CRM', icon: Sparkles, group: 'operacao' },
  { key: 'catalogo', label: 'Catálogo Business', icon: ShoppingBag, group: 'operacao' },
  { key: 'delivery', label: 'Delivery & Rotas', icon: Bike, group: 'operacao', badge: 'NOVO', badgeTone: 'solid' },
  { key: 'simulador', label: 'Propostas e Cards', icon: Calculator, group: 'operacao' },
  { key: 'faturas', label: 'Faturas e PIX', icon: FileText, group: 'operacao' },
  { key: 'nichos', label: 'Ambientes (Nichos)', icon: Layers, group: 'gestao' },
  { key: 'apps_android', label: 'Apps Android (.apk)', icon: Smartphone, group: 'gestao' },
];

const NAV_GROUP_TITLES: Record<NavGroupKey, string | null> = {
  root: null,
  agentes: 'AGENTES',
  conectar: 'CONECTAR',
  operacao: 'OPERAÇÃO',
  gestao: 'GESTÃO',
};

const APP_BASE_PATH = (() => {
  const raw = import.meta.env.BASE_URL || '/';
  if (raw === '/' || !raw) return '';
  return raw.endsWith('/') ? raw.slice(0, -1) : raw;
})();

function stripAppBase(pathname: string): string {
  if (!APP_BASE_PATH) return pathname || '/';
  if (pathname === APP_BASE_PATH) return '/';
  if (pathname.startsWith(`${APP_BASE_PATH}/`)) {
    return pathname.slice(APP_BASE_PATH.length) || '/';
  }
  return pathname || '/';
}

function withAppBase(targetPath: string): string {
  if (!APP_BASE_PATH) return targetPath;
  const normalized = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
  return normalized === '/' ? `${APP_BASE_PATH}/` : `${APP_BASE_PATH}${normalized}`;
}

const FALLBACK_NICHE_CATALOG: NicheCatalogItem[] = NICHE_PRESETS.map((preset) => {
  const { seedLeads, seedInvoices, ...rest } = preset;
  return {
    ...rest,
    seedLeadCount: seedLeads.length,
    seedInvoiceCount: seedInvoices.length,
  };
});

function getInitialRoute(): { surface: AppSurface; section: SectionKey } {
  if (typeof window === 'undefined') return { surface: 'landing', section: 'dashboard_ia' };
  const path = stripAppBase(window.location.pathname);
  const params = new URLSearchParams(window.location.search);
  const refParam = params.get('ref')?.trim();
  if (refParam) {
    try {
      window.sessionStorage.setItem(REF_STORAGE_KEY, refParam.toUpperCase());
    } catch {
      // ignore storage quota error
    }
  }
  if (
    path === '/criar-agente' ||
    path.startsWith('/criar-agente/') ||
    path === '/vender' ||
    path.startsWith('/vender/') ||
    path === '/vendas-agente' ||
    path.startsWith('/vendas-agente/')
  ) {
    return { surface: 'sales_agent_creator', section: 'dashboard_ia' };
  }
  if (path === '/cadastro' || path.startsWith('/cadastro/')) {
    return { surface: 'signup', section: 'dashboard_ia' };
  }
  if (path === '/login' || path.startsWith('/login/')) {
    return { surface: 'login', section: 'dashboard_ia' };
  }
  if (path === '/redefinir-senha' || path.startsWith('/redefinir-senha/')) {
    return { surface: 'reset_password', section: 'dashboard_ia' };
  }
  if (path === '/advogados' || path.startsWith('/advogados/')) {
    return { surface: 'niche_advogados', section: 'dashboard_ia' };
  }
  if (path === '/dentistas' || path.startsWith('/dentistas/')) {
    return { surface: 'niche_dentistas', section: 'dashboard_ia' };
  }
  if (path === '/medicos' || path.startsWith('/medicos/')) {
    return { surface: 'niche_medicos', section: 'dashboard_ia' };
  }
  if (path === '/contadores' || path.startsWith('/contadores/')) {
    return { surface: 'niche_contadores', section: 'dashboard_ia' };
  }
  if (path === '/imobiliarias' || path.startsWith('/imobiliarias/')) {
    return { surface: 'niche_imobiliarias', section: 'dashboard_ia' };
  }
  if (path === '/estetica' || path.startsWith('/estetica/')) {
    return { surface: 'niche_estetica', section: 'dashboard_ia' };
  }
  if (path === '/consorcio' || path.startsWith('/consorcio/')) {
    return { surface: 'niche_consorcio', section: 'dashboard_ia' };
  }
  if (path === '/nail-design' || path.startsWith('/nail-design/')) {
    return { surface: 'niche_nail_design', section: 'dashboard_ia' };
  }
  if (path === '/barbeiro' || path.startsWith('/barbeiro/')) {
    return { surface: 'niche_barbeiro', section: 'dashboard_ia' };
  }
  if (path === '/lash' || path.startsWith('/lash/')) {
    return { surface: 'niche_lash', section: 'dashboard_ia' };
  }
  if (path === '/ecommerce' || path.startsWith('/ecommerce/')) {
    return { surface: 'niche_ecommerce', section: 'dashboard_ia' };
  }
  if (
    path === '/para-delivery' ||
    path.startsWith('/para-delivery/') ||
    path === '/vendas-delivery' ||
    path.startsWith('/vendas-delivery/') ||
    path === '/delivery-vendas' ||
    path.startsWith('/delivery-vendas/')
  ) {
    return { surface: 'niche_delivery', section: 'dashboard_ia' };
  }
  if (
    path === '/freelas' ||
    path.startsWith('/freelas/') ||
    path === '/diarias' ||
    path.startsWith('/diarias/')
  ) {
    return { surface: 'public_freelas', section: 'dashboard_ia' };
  }
  if (
    path === '/licenca' ||
    path.startsWith('/licenca/') ||
    path === '/minha-licenca' ||
    path === '/ativar' ||
    path === '/loja'
  ) {
    return { surface: 'public_license', section: 'dashboard_ia' };
  }
  if (
    path === '/suporte' ||
    path.startsWith('/suporte/') ||
    path === '/colaboradores' ||
    path.startsWith('/colaboradores/') ||
    path === '/suporte-metas'
  ) {
    return { surface: 'support_portal', section: 'dashboard_ia' };
  }
  if (
    path === '/afiliados' ||
    path.startsWith('/afiliados/') ||
    path === '/parceiros' ||
    path.startsWith('/parceiros/') ||
    path === '/lucrar-como-dev' ||
    path.startsWith('/lucrar-como-dev/')
  ) {
    return { surface: 'affiliate_sales', section: 'dashboard_ia' };
  }
  if (isSuperAdminPath(path)) {
    return { surface: 'super_admin', section: 'dashboard_ia' };
  }
  if (path.startsWith('/dashboard')) {
    return { surface: 'workspace', section: 'dashboard_ia' };
  }
  if (path.startsWith('/followup')) {
    return { surface: 'workspace', section: 'followup' };
  }
  if (path.startsWith('/campanhas')) {
    return { surface: 'workspace', section: 'campanhas' };
  }
  if (path.startsWith('/modelos')) {
    return { surface: 'workspace', section: 'modelos' };
  }
  if (path.startsWith('/adestrar-mascote') || path.startsWith('/mascote')) {
    return { surface: 'workspace', section: 'adestrar_mascote' };
  }
  if (path.startsWith('/agente')) {
    return { surface: 'workspace', section: 'editor_agente' };
  }
  if (path.startsWith('/integracoes')) {
    return { surface: 'workspace', section: 'integracoes' };
  }
  if (path.startsWith('/catalogo')) {
    return { surface: 'workspace', section: 'catalogo' };
  }
  if (path.startsWith('/chaves')) {
    return { surface: 'workspace', section: 'chaves' };
  }
  if (path.startsWith('/webhooks')) {
    return { surface: 'workspace', section: 'webhooks' };
  }
  if (path.startsWith('/dev') || path.startsWith('/docs')) {
    return { surface: 'workspace', section: 'dev_portal' };
  }
  if (path.startsWith('/marketplace') || path.startsWith('/loja')) {
    return { surface: 'workspace', section: 'marketplace' };
  }
  if (path.startsWith('/delivery') || path.startsWith('/rotas')) {
    return { surface: 'workspace', section: 'delivery' };
  }
  if (path.startsWith('/apps-android') || path.startsWith('/apk')) {
    return { surface: 'workspace', section: 'apps_android' };
  }
  if (path.startsWith('/extensao') || path.startsWith('/extension')) {
    return { surface: 'workspace', section: 'extensao_web' };
  }
  if (path.startsWith('/app') || params.get('autostart') === '1') {
    const requestedSection = params.get('section')?.trim();
    if (
      requestedSection === 'conversas' ||
      requestedSection === 'dashboard_ia' ||
      requestedSection === 'crm' ||
      requestedSection === 'followup' ||
      requestedSection === 'catalogo' ||
      requestedSection === 'marketplace' ||
      requestedSection === 'delivery' ||
      requestedSection === 'extensao_web'
    ) {
      return { surface: 'workspace', section: requestedSection };
    }
    return { surface: 'workspace', section: 'dashboard_ia' };
  }
  return { surface: 'landing', section: 'dashboard_ia' };
}

function getSavedPartnerRef(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const val = window.sessionStorage.getItem(REF_STORAGE_KEY)?.trim();
    return val || undefined;
  } catch {
    return undefined;
  }
}

function PublicInvoicePage({ invoiceId }: { invoiceId: string }) {
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetchInvoiceById(invoiceId)
      .then(setInvoice)
      .catch((err) => setError(err instanceof Error ? err.message : 'Fatura não encontrada.'));
  }, [invoiceId]);

  if (error) {
    return (
      <main className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-md w-full p-6 text-center space-y-3">
          <h1 className="text-lg font-semibold text-slate-900 dark:text-white">Fatura indisponível</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">{error}</p>
          <a
            href="/app"
            className="inline-block px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
          >
            Voltar ao painel
          </a>
        </div>
      </main>
    );
  }

  if (!invoice) {
    return (
      <main className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">Carregando fatura...</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 py-10 px-4">
      <div className="max-w-xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Cobrança oficial PIX / Boleto</p>
            <h1 className="mt-1 text-xl font-semibold text-slate-900 dark:text-white">Fatura {invoice.id}</h1>
          </div>
          <span
            className={`text-sm font-semibold ${
              invoice.status === 'pago' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
            }`}
          >
            {invoice.status === 'pago' ? 'Pago' : 'Aguardando pagamento'}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-6">
          <div className="rounded-lg bg-white p-2 border border-slate-200 dark:border-slate-700 shrink-0">
            <QrMatrix value={invoice.pixCode} size={160} label={`QR Code PIX ${invoice.id}`} />
          </div>
          <div className="space-y-2 flex-1 w-full">
            <p className="text-sm font-medium text-slate-900 dark:text-white">{invoice.customerName}</p>
            <p className="text-xs text-slate-600 dark:text-slate-300">{invoice.description}</p>
            <p className="text-3xl font-semibold text-slate-900 dark:text-white font-mono tabular-nums">
              {formatBRL(invoice.amount)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">Vencimento: {invoice.dueDate}</p>
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="public-pix" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
            Código PIX Copia e Cola
          </label>
          <div className="flex gap-2">
            <input
              id="public-pix"
              type="text"
              readOnly
              value={invoice.pixCode}
              className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={() => {
                void safeCopyToClipboard(invoice.pixCode).then((ok) => {
                  if (!ok) return;
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 whitespace-nowrap cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copiado' : 'Copiar PIX'}
            </button>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>Boleto: {invoice.boletoLine}</span>
          <a href="/app" className="text-emerald-700 dark:text-emerald-400 font-medium hover:underline whitespace-nowrap ml-4">
            Ir ao painel
          </a>
        </div>
      </div>
    </main>
  );
}

export function App() {
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  const invoiceMatch = pathname.match(/^\/fatura\/([^/]+)/);
  if (invoiceMatch) {
    return <PublicInvoicePage invoiceId={decodeURIComponent(invoiceMatch[1])} />;
  }

  const { user, authReady, isSuperAdmin, authError, signingIn, signInWithGoogle, signOut } =
    useFirebaseAuth();
  const prefersReducedMotion = useReducedMotion();
  const isSuperAdminRef = useRef(isSuperAdmin);
  isSuperAdminRef.current = isSuperAdmin;

  const initialRoute = getInitialRoute();
  const [surface, setSurface] = useState<AppSurface>(initialRoute.surface);
  const [section, setSection] = useState<SectionKey>(initialRoute.section);
  const [state, setState] = useState<AppStateResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [newLeadOpen, setNewLeadOpen] = useState(false);
  const [newLeadPrefill, setNewLeadPrefill] = useState<LeadPrefillFromSearch | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [welcomeTenant, setWelcomeTenant] = useState<TenantRecord | null>(null);
  const [copiedWelcomeKey, setCopiedWelcomeKey] = useState(false);
  const [downloadingInstaller, setDownloadingInstaller] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [installerError, setInstallerError] = useState<string | null>(null);
  const [installerModalOpen, setInstallerModalOpen] = useState(false);
  const [apkModalOpen, setApkModalOpen] = useState(false);
  const [isExtensionMode, setIsExtensionMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('mode') === 'extension';
  });
  const [wppExtContext, setWppExtContext] = useState<WhatsAppWebContextPayload | null>(null);
  const [creatingWppLead, setCreatingWppLead] = useState(false);
  const [installerModalMeta, setInstallerModalMeta] = useState<TenantInstallerExeMetadata | null>(null);
  const [loadingInstallerModalMeta, setLoadingInstallerModalMeta] = useState(false);
  const [installerStandaloneMode, setInstallerStandaloneMode] = useState(true);
  const [copiedInstallerField, setCopiedInstallerField] = useState<string | null>(null);
  const [syncingAdminState, setSyncingAdminState] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [changelogUnreadCount, setChangelogUnreadCount] = useState(0);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return parseSidebarCollapsed(window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY));
    } catch {
      return false;
    }
  });
  const [sidebarMoreExpanded, setSidebarMoreExpanded] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return parseSidebarMoreExpanded(window.localStorage.getItem(SIDEBAR_MORE_TOOLS_STORAGE_KEY));
    } catch {
      return false;
    }
  });
  const toggleSidebarMoreExpanded = () => {
    setSidebarMoreExpanded((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_MORE_TOOLS_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage failures
      }
      return next;
    });
  };
  useEffect(() => {
    if (typeof document === 'undefined' || surface !== 'workspace') return;
    const navLabel = NAV_ITEMS.find((item) => item.key === section)?.label ?? 'Dashboard';
    const resolvedBrand = resolveTenantBrand(state?.activeTenant, state?.settings.companyName);
    document.title = formatWorkspaceDocumentTitle(navLabel, resolvedBrand.brandName);
  }, [surface, section, state?.activeTenant?.brandName, state?.activeTenant?.companyName, state?.settings.companyName]);
  const [uiDisplayConfig, setUiDisplayConfig] = useState<UiDisplayConfig>(DEFAULT_UI_DISPLAY_CONFIG);

  useEffect(() => {
    let active = true;
    fetchUiDisplayConfigApi()
      .then((res) => {
        if (!active || !res?.config) return;
        setUiDisplayConfig(res.config);
        try {
          if (window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === null && res.config.sidebarDefaultCollapsed) {
            setSidebarCollapsed(true);
          }
        } catch {
          // ignore storage restrictions
        }
      })
      .catch(() => {
        // fallback cleanly to DEFAULT_UI_DISPLAY_CONFIG
      });
    return () => {
      active = false;
    };
  }, []);
  const [sidebarSearchQuery, setSidebarSearchQuery] = useState('');
  const [sidebarFilterMode, setSidebarFilterMode] = useState<SidebarLeadFilterMode>('all');
  const [sidebarRemoteDocResults, setSidebarRemoteDocResults] = useState<LeadDocumentSearchResultItem[]>([]);
  const [sidebarRemoteDocLoading, setSidebarRemoteDocLoading] = useState(false);
  const sidebarDocReqSeqRef = useRef(0);
  const sidebarSearchInputRef = useRef<HTMLInputElement | null>(null);
  const mainScrollRef = useRef<HTMLDivElement | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [requestedAdminTab, setRequestedAdminTab] = useState<'super_crm' | null>(null);
  const [copiedGraceSerial, setCopiedGraceSerial] = useState(false);
  const [soundPrefs, setSoundPrefs] = useState<NotificationChimePrefs>(() => {
    if (typeof window === 'undefined') return parseNotificationChimePrefs(null);
    try {
      return parseNotificationChimePrefs(window.localStorage.getItem(NOTIFICATION_CHIME_STORAGE_KEY));
    } catch {
      return parseNotificationChimePrefs(null);
    }
  });
  const soundPrefsRef = useRef<NotificationChimePrefs>(soundPrefs);
  soundPrefsRef.current = soundPrefs;
  const prevLeadsSnapRef = useRef<LeadNotificationSnapshot | null>(null);
  const prevLeadsTenantIdRef = useRef<string | null>(null);

  const updateSoundPrefs = (next: NotificationChimePrefs) => {
    setSoundPrefs(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          NOTIFICATION_CHIME_STORAGE_KEY,
          serializeNotificationChimePrefs(next),
        );
      } catch {
        // ignore storage quota errors
      }
    }
  };

  // Unlock Web Audio API on first user gesture so chimes work reliably
  useEffect(() => {
    const unlock = () => {
      unlockNotificationAudio();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Subtle audio notification chimes on new WhatsApp messages or Kanban stage changes
  useEffect(() => {
    const activeId = state?.activeTenant?.id ?? null;
    const leads = state?.leads;
    if (!activeId || !leads) {
      prevLeadsSnapRef.current = null;
      prevLeadsTenantIdRef.current = null;
      return;
    }
    if (prevLeadsTenantIdRef.current !== activeId) {
      prevLeadsTenantIdRef.current = activeId;
      prevLeadsSnapRef.current = snapshotLeadsForNotifications(leads);
      return;
    }
    const events = detectLeadNotificationEvents(prevLeadsSnapRef.current, leads);
    prevLeadsSnapRef.current = snapshotLeadsForNotifications(leads);

    const prefs = soundPrefsRef.current;
    if (events.newIncomingMessages > 0 && prefs.enabled && prefs.onNewMessage) {
      playMessageArrivalChime(prefs);
    } else if (events.stageChanges.length > 0 && prefs.enabled && prefs.onStageChange) {
      const hasWon = events.stageChanges.some((c) => c.isWon);
      playStageChangeChime(prefs, { isWon: hasWon });
    }
  }, [state?.activeTenant?.id, state?.leads]);

  // Inject active tenant's GA4/GTM snippet and dispatch automatic PageView on section changes
  useEffect(() => {
    const activeTenant = state?.activeTenant;
    if (!activeTenant) return;
    const cfg = activeTenant.trackingConfig;
    ensureTenantTrackingLoaded(cfg, activeTenant.id);
    const hasActiveTracker = Boolean(
      cfg?.ga4?.enabled || cfg?.gtm?.enabled || cfg?.metaPixel?.enabled,
    );
    if (!hasActiveTracker) return;
    const currentPath =
      typeof window !== 'undefined' ? window.location.pathname || `/${section}` : `/${section}`;
    dispatchAutoPageView(activeTenant.id, currentPath, (updatedTracking) => {
      setState((prev) =>
        prev && prev.activeTenant && prev.activeTenant.id === activeTenant.id
          ? {
              ...prev,
              activeTenant: { ...prev.activeTenant, trackingConfig: updatedTracking },
            }
          : prev,
      );
    });
  }, [
    state?.activeTenant?.id,
    state?.activeTenant?.trackingConfig?.ga4?.enabled,
    state?.activeTenant?.trackingConfig?.ga4?.measurementId,
    state?.activeTenant?.trackingConfig?.gtm?.enabled,
    state?.activeTenant?.trackingConfig?.gtm?.containerId,
    state?.activeTenant?.trackingConfig?.metaPixel?.enabled,
    section,
  ]);

  // Per-tenant urgent alerts (visual banner, subtle sound, browser push, SSRF-safe webhook)
  const [tenantAlertConfig, setTenantAlertConfig] = useState<TenantUrgentAlertConfig>(
    DEFAULT_TENANT_URGENT_ALERT_CONFIG,
  );
  const tenantAlertConfigRef = useRef<TenantUrgentAlertConfig>(tenantAlertConfig);
  tenantAlertConfigRef.current = tenantAlertConfig;
  const [tenantAlertHistory, setTenantAlertHistory] = useState<TenantAlertHistoryEntry[]>([]);
  const [activeUrgentAlertBanner, setActiveUrgentAlertBanner] = useState<{
    event: DetectedTenantAlertEvent;
    occurredAt: string;
  } | null>(null);
  const [alertTick, setAlertTick] = useState(0);
  const prevAlertSnapRef = useRef<TenantUrgentAlertSnapshot | null>(null);
  const prevAlertTenantIdRef = useRef<string | null>(null);
  const lastAlertSentRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const activeId = state?.activeTenant?.id;
    if (!activeId) return;
    if (typeof window !== 'undefined') {
      try {
        setTenantAlertConfig(
          parseTenantUrgentAlertConfig(
            window.localStorage.getItem(getTenantAlertStorageKey(activeId)),
          ),
        );
      } catch {
        setTenantAlertConfig(DEFAULT_TENANT_URGENT_ALERT_CONFIG);
      }
    }
    setActiveUrgentAlertBanner(null);
    setTenantAlertHistory([]);
    prevAlertSnapRef.current = null;
    prevAlertTenantIdRef.current = null;
    lastAlertSentRef.current = {};
  }, [state?.activeTenant?.id]);

  const updateTenantAlertConfig = (next: TenantUrgentAlertConfig) => {
    setTenantAlertConfig(next);
    const activeId = state?.activeTenant?.id;
    if (activeId && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(getTenantAlertStorageKey(activeId), JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
    }
  };

  useEffect(() => {
    if (!state?.activeTenant?.id) return;
    const timer = window.setInterval(() => {
      setAlertTick((n) => n + 1);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [state?.activeTenant?.id]);

  const failedWebhooksCount = useMemo(
    () =>
      (state?.activeTenant?.webhookDeliveries ?? []).filter((d) => d.status === 'failed').length,
    [state?.activeTenant?.webhookDeliveries],
  );

  useEffect(() => {
    const activeTenant = state?.activeTenant;
    if (!activeTenant) return;

    const nowMs = Date.now();
    const cfg = tenantAlertConfigRef.current;
    const slaThresholds = getSlaThresholds(state.platformConfig.followUp);
    const slaOverdueLeadIds = (state.leads ?? [])
      .filter((lead) => computeLeadSlaStatus(lead, slaThresholds, nowMs).level === 'critical')
      .map((lead) => lead.id);

    const nextSnap = snapshotTenantUrgentAlerts({
      sessions: state.sessions ?? [],
      prevQrWaitingSince:
        prevAlertTenantIdRef.current === activeTenant.id
          ? prevAlertSnapRef.current?.qrWaitingSinceBySession
          : undefined,
      slaOverdueLeadIds,
      failedWebhookCount: failedWebhooksCount,
      licenseValidation: state.activeLicenseValidation,
      warningDays: cfg.rules.licenseWarningDays,
      nowMs,
    });

    if (prevAlertTenantIdRef.current !== activeTenant.id) {
      prevAlertTenantIdRef.current = activeTenant.id;
      prevAlertSnapRef.current = nextSnap;
      return;
    }

    const sessionNameById: Record<string, string> = {};
    for (const s of state.sessions ?? []) {
      sessionNameById[s.id] = s.name;
    }

    const detected = detectTenantUrgentAlerts(prevAlertSnapRef.current, nextSnap, cfg, {
      sessionNameById,
      nowMs,
    });
    prevAlertSnapRef.current = nextSnap;

    if (detected.length === 0) return;

    const isTabHidden = typeof document !== 'undefined' ? document.hidden : false;
    const allowInterruptive = !cfg.quietOnlyWhenTabHidden || isTabHidden;
    const newEntries: TenantAlertHistoryEntry[] = [];

    for (const event of detected) {
      if (!shouldEmitTenantAlert(lastAlertSentRef.current, event.dedupeKey, cfg.cooldownMinutes, nowMs)) {
        continue;
      }
      lastAlertSentRef.current[event.dedupeKey] = nowMs;
      const occurredAt = new Date(nowMs).toISOString();
      const channelsUsed: string[] = [];

      if (cfg.channels.visualBanner) {
        setActiveUrgentAlertBanner({ event, occurredAt });
        channelsUsed.push('Banner');
      }
      if (cfg.channels.soundChime && allowInterruptive) {
        playTenantUrgentAlertSound({ critical: event.severity === 'critical' });
        channelsUsed.push('Som');
      }
      if (cfg.channels.browserPush && allowInterruptive) {
        const shown = showBrowserUrgentNotification({
          title: `${activeTenant.companyName} · ${event.title}`,
          body: event.message,
          tag: `vendazap-${activeTenant.id}-${event.dedupeKey}`,
        });
        if (shown) channelsUsed.push('Push');
      }
      if (cfg.channels.webhookEnabled) {
        const check = validateTenantAlertWebhookUrl(cfg.webhookUrl);
        if (check.valid && check.normalizedUrl) {
          channelsUsed.push('Webhook');
          const payload = buildUrgentAlertWebhookPayload({
            tenantId: activeTenant.id,
            tenantName: activeTenant.companyName,
            event,
            alertWhatsappPhone: cfg.channels.whatsappAlertEnabled
              ? cfg.alertWhatsappPhone
              : undefined,
            occurredAt,
          });
          void dispatchTenantAlertWebhookApi(activeTenant.id, {
            webhookUrl: check.normalizedUrl,
            payload,
          }).catch(() => {
            // Best-effort delivery; avoid breaking UI loop
          });
        }
      }

      newEntries.push({
        id: `${event.dedupeKey}:${nowMs}`,
        rule: event.rule,
        severity: event.severity,
        title: event.title,
        message: event.message,
        occurredAt,
        channelsUsed,
      });
    }

    if (newEntries.length > 0) {
      setTenantAlertHistory((prev) => [...newEntries, ...prev].slice(0, 8));
    }
  }, [
    state?.activeTenant,
    state?.sessions,
    state?.leads,
    state?.platformConfig?.followUp,
    state?.activeLicenseValidation,
    failedWebhooksCount,
    alertTick,
  ]);

  const setSidebarCollapsedPersisted = (next: boolean) => {
    setSidebarCollapsed(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          SIDEBAR_COLLAPSED_STORAGE_KEY,
          serializeSidebarCollapsed(next),
        );
      } catch {
        // ignore storage quota errors
      }
    }
  };

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(
            SIDEBAR_COLLAPSED_STORAGE_KEY,
            serializeSidebarCollapsed(next),
          );
        } catch {
          // ignore storage quota errors
        }
      }
      return next;
    });
  };
  const expandAndFocusSidebarSearch = () => {
    if (sidebarCollapsed) {
      setSidebarCollapsedPersisted(false);
    }
    window.setTimeout(() => {
      sidebarSearchInputRef.current?.focus();
      sidebarSearchInputRef.current?.select();
    }, 60);
  };
  const sidebarToggleMeta = getSidebarToggleMeta(sidebarCollapsed);

  useEffect(() => {
    if (surface !== 'workspace') return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSidebarCollapsedPersisted(false);
        window.setTimeout(() => {
          sidebarSearchInputRef.current?.focus();
          sidebarSearchInputRef.current?.select();
        }, 60);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [surface]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    applyRouteSeoMeta(window.location.pathname);
    applyRouteJsonLd(window.location.pathname);
  }, [surface, section]);

  const navigateSurface = (nextSurface: AppSurface, nextSection?: SectionKey) => {
    setSurface(nextSurface);
    if (nextSection) setSection(nextSection);
    if (typeof window !== 'undefined') {
      const targetPath =
        nextSurface === 'landing'
          ? '/'
          : nextSurface === 'sales_agent_creator'
            ? '/criar-agente'
            : nextSurface === 'signup'
              ? '/cadastro'
              : nextSurface === 'login'
                ? '/login'
                : nextSurface === 'reset_password'
                  ? '/redefinir-senha'
                : nextSurface === 'niche_advogados'
                  ? '/advogados'
                  : nextSurface === 'niche_dentistas'
                    ? '/dentistas'
                    : nextSurface === 'niche_medicos'
                      ? '/medicos'
                      : nextSurface === 'niche_contadores'
                        ? '/contadores'
                        : nextSurface === 'niche_imobiliarias'
                          ? '/imobiliarias'
                          : nextSurface === 'niche_estetica'
                            ? '/estetica'
                            : nextSurface === 'niche_consorcio'
                              ? '/consorcio'
                              : nextSurface === 'niche_nail_design'
                                ? '/nail-design'
                                : nextSurface === 'niche_barbeiro'
                                  ? '/barbeiro'
                                  : nextSurface === 'niche_lash'
                                    ? '/lash'
                                    : nextSurface === 'niche_ecommerce'
                                      ? '/ecommerce'
                                      : nextSurface === 'niche_delivery'
                                        ? '/para-delivery'
                                        : nextSurface === 'public_freelas'
                                          ? '/freelas'
                                          : nextSurface === 'public_license'
                                            ? '/licenca'
                                            : nextSurface === 'support_portal'
                                              ? '/suporte'
                                              : nextSurface === 'affiliate_sales'
                                              ? '/afiliados'
                                              : nextSurface === 'super_admin'
                                                ? CANONICAL_SUPER_ADMIN_PATH
                                                : '/app';
      const fullTargetPath = withAppBase(targetPath);
      if (window.location.pathname !== fullTargetPath) {
        window.history.pushState({}, '', fullTargetPath);
      }
      if (mainScrollRef.current) {
        mainScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const navigatePublicPath = (path: PublicVerticalPath) => {
    if (path === '/advogados') navigateSurface('niche_advogados');
    else if (path === '/dentistas') navigateSurface('niche_dentistas');
    else if (path === '/medicos') navigateSurface('niche_medicos');
    else if (path === '/contadores') navigateSurface('niche_contadores');
    else if (path === '/imobiliarias') navigateSurface('niche_imobiliarias');
    else if (path === '/estetica') navigateSurface('niche_estetica');
    else if (path === '/consorcio') navigateSurface('niche_consorcio');
    else if (path === '/nail-design') navigateSurface('niche_nail_design');
    else if (path === '/barbeiro') navigateSurface('niche_barbeiro');
    else if (path === '/lash') navigateSurface('niche_lash');
    else if (path === '/ecommerce') navigateSurface('niche_ecommerce');
    else if (path === '/para-delivery') navigateSurface('niche_delivery');
    else navigateSurface('landing');
  };

  const reloadState = async () => {
    try {
      const data = await fetchAppState();
      setState(data);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Falha ao conectar ao servidor.');
    }
  };

  const handleDownloadActiveTenantExe = async (tenant: TenantRecord) => {
    setDownloadingInstaller(true);
    setInstallerError(null);
    try {
      await downloadTenantInstallerExe(tenant.id, tenant.slug, {
        superAdminUrl: typeof window !== 'undefined' ? window.location.origin : undefined,
        standalone: installerStandaloneMode,
      });
    } catch (err) {
      setInstallerError(
        err instanceof Error ? err.message : 'Não foi possível compilar o instalador (.exe).',
      );
    } finally {
      setDownloadingInstaller(false);
    }
  };

  const handleDownloadActiveTenantInstaller = async (tenant: TenantRecord) => {
    setDownloadingZip(true);
    setInstallerError(null);
    try {
      await downloadTenantInstallerZip(tenant.id, tenant.slug, {
        superAdminUrl: typeof window !== 'undefined' ? window.location.origin : undefined,
        standalone: installerStandaloneMode,
      });
    } catch (err) {
      setInstallerError(
        err instanceof Error ? err.message : 'Não foi possível gerar o pacote local (.zip).',
      );
    } finally {
      setDownloadingZip(false);
    }
  };

  const refreshInstallerModalMeta = async (tenant: TenantRecord, standaloneValue: boolean) => {
    setLoadingInstallerModalMeta(true);
    try {
      const meta = await fetchTenantInstallerMetadataApi(tenant.id, {
        superAdminUrl: typeof window !== 'undefined' ? window.location.origin : undefined,
        standalone: standaloneValue,
      });
      setInstallerModalMeta(meta);
    } catch {
      setInstallerModalMeta(null);
    } finally {
      setLoadingInstallerModalMeta(false);
    }
  };

  const handleOpenInstallerModal = async (tenant: TenantRecord) => {
    setInstallerModalOpen(true);
    setInstallerError(null);
    await refreshInstallerModalMeta(tenant, installerStandaloneMode);
  };

  // Sync dynamic PWA manifest & touch icon to active tenant for Android home-screen install
  useEffect(() => {
    const tenant = state?.activeTenant;
    if (!tenant || typeof document === 'undefined') return;
    const encodedId = encodeURIComponent(tenant.id);
    const manifestHref = `/api/tenants/${encodedId}/apk/manifest.webmanifest`;
    let manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (!manifestLink) {
      manifestLink = document.createElement('link');
      manifestLink.rel = 'manifest';
      document.head.appendChild(manifestLink);
    }
    manifestLink.href = manifestHref;

    const touchIconHref = `/api/tenants/${encodedId}/apk/icon/180.png`;
    let touchIcon = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    if (touchIcon) {
      touchIcon.href = touchIconHref;
    }

    const appTitle = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');
    if (appTitle) {
      appTitle.content = tenant.androidAppConfig?.shortName || tenant.companyName.slice(0, 12);
    }

    const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (themeMeta && tenant.androidAppConfig?.themeColor) {
      themeMeta.content = tenant.androidAppConfig.themeColor;
    }
  }, [
    state?.activeTenant?.id,
    state?.activeTenant?.companyName,
    state?.activeTenant?.androidAppConfig?.shortName,
    state?.activeTenant?.androidAppConfig?.themeColor,
  ]);

  useEffect(() => {
    const eventSource = new EventSource('/api/events');
    eventSource.onmessage = (event) => {
      try {
        const next = JSON.parse(event.data) as AppStateResponse;
        setState((prev) => {
          if (prev && (prev.adminAuthorized || isSuperAdminRef.current)) {
            return {
              ...prev,
              leads: next.leads,
              invoices: next.invoices,
              sessions: next.sessions,
              settings: next.settings,
              activeNiche: next.activeNiche,
              activeTenant: next.activeTenant,
              activeTenantAiKeys: next.activeTenantAiKeys,
              activeLicenseValidation: next.activeLicenseValidation,
              isWhatsAppBusinessActive: next.isWhatsAppBusinessActive,
              businessAccountSource: next.businessAccountSource,
              businessProfileName: next.businessProfileName,
              catalogItems: next.catalogItems,
              catalogConfig: next.catalogConfig,
              catalogSummary: next.catalogSummary,
              catalogStrategies: next.catalogStrategies,
              pixWebhookConfig: next.pixWebhookConfig,
              pixWebhookLogs: next.pixWebhookLogs,
              pixWebhookSummary: next.pixWebhookSummary,
              pixWebhookProviders: next.pixWebhookProviders,
              platformConfig: next.platformConfig,
              geminiConfigured: next.geminiConfigured,
              whatsappConnected: next.whatsappConnected,
            };
          }
          return next;
        });
        setLoadError(null);
      } catch {
        // ignore malformed keepalive
      }
    };

    const handlePopState = () => {
      const route = getInitialRoute();
      setSurface(route.surface);
      setSection(route.section);
    };
    window.addEventListener('popstate', handlePopState);

    return () => {
      eventSource.close();
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  useEffect(() => {
    if (!authReady) return;
    setSyncingAdminState(true);
    void reloadState().finally(() => setSyncingAdminState(false));
  }, [authReady, user?.uid, isSuperAdmin]);

  // Normalize legacy /admin or /super-admin URLs to canonical /superadmin
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (surface === 'super_admin') {
      const currentPath = stripAppBase(window.location.pathname);
      if (isSuperAdminPath(currentPath) && currentPath !== CANONICAL_SUPER_ADMIN_PATH) {
        window.history.replaceState({}, '', withAppBase(CANONICAL_SUPER_ADMIN_PATH));
      }
    }
  }, [surface]);

  // Tenant workspace navigation NEVER contains Super Admin items
  const visibleNavItems = NAV_ITEMS;
  const isSidebarSearching = sidebarSearchQuery.trim().length > 0;
  const sidebarSearchResult = useMemo(
    () =>
      searchSidebarIndex(
        sidebarSearchQuery,
        {
          navItems: visibleNavItems.map((item) => ({
            key: item.key,
            label: item.label,
            group: item.group,
            badge: item.badge,
          })),
          leads: state?.leads,
          invoices: state?.invoices,
          catalogItems: state?.catalogItems,
          sessions: state?.sessions,
          activeTenant: state?.activeTenant,
          settings: state?.settings,
          platformConfig: state?.platformConfig,
        },
        24,
        sidebarFilterMode,
      ),
    [sidebarSearchQuery, sidebarFilterMode, visibleNavItems, state],
  );
  const handoffSummary = useMemo(
    () =>
      computeHandoffAlerts(
        state?.leads ?? [],
        getSlaThresholds(state?.platformConfig?.followUp),
      ),
    [state?.leads, state?.platformConfig?.followUp],
  );
  const matchedNavKeySet = useMemo(
    () => new Set(sidebarSearchResult.matchedNavKeys),
    [sidebarSearchResult.matchedNavKeys],
  );

  useEffect(() => {
    if (surface !== 'workspace') return;
    const digits = extractSearchDigits(sidebarSearchQuery).slice(0, 14);
    const shouldQueryRemote =
      digits.length >= 3 &&
      (sidebarFilterMode === 'document' || sidebarSearchResult.detectedKind === 'document');

    if (!shouldQueryRemote) {
      sidebarDocReqSeqRef.current += 1;
      setSidebarRemoteDocResults([]);
      setSidebarRemoteDocLoading(false);
      return;
    }

    const seq = ++sidebarDocReqSeqRef.current;
    setSidebarRemoteDocLoading(true);
    const timer = window.setTimeout(() => {
      void searchLeadsByDocumentApi(digits)
        .then((res) => {
          if (seq !== sidebarDocReqSeqRef.current) return;
          setSidebarRemoteDocResults(res.results ?? []);
        })
        .catch(() => {
          if (seq !== sidebarDocReqSeqRef.current) return;
          setSidebarRemoteDocResults([]);
        })
        .finally(() => {
          if (seq === sidebarDocReqSeqRef.current) {
            setSidebarRemoteDocLoading(false);
          }
        });
    }, 220);

    return () => {
      window.clearTimeout(timer);
    };
  }, [surface, sidebarSearchQuery, sidebarFilterMode, sidebarSearchResult.detectedKind]);

  const sidebarAutocompleteSuggestions = useMemo(
    () =>
      mergeRemoteDocumentSuggestions(
        sidebarSearchResult.autocompleteSuggestions,
        sidebarRemoteDocResults,
        state?.activeTenant?.id ?? null,
        8,
      ),
    [sidebarSearchResult.autocompleteSuggestions, sidebarRemoteDocResults, state?.activeTenant?.id],
  );

  const sidebarIndexedRecords = useMemo(() => {
    const existingIds = new Set(
      sidebarSearchResult.records.filter((r) => r.leadId).map((r) => r.leadId),
    );
    const extraRemote: SidebarSearchResultItem[] = [];
    for (const r of sidebarRemoteDocResults) {
      if (existingIds.has(r.leadId)) continue;
      const isCrossTenant = Boolean(state?.activeTenant?.id && r.tenantId !== state.activeTenant.id);
      extraRemote.push({
        id: `remote-lead:${r.compositeKey}`,
        category: 'lead',
        categoryLabel: 'Leads',
        title: r.name,
        subtitle: `${r.matchedDocument.formatted} · ${r.phone}${isCrossTenant ? ` · ${r.tenantName}` : ''}`,
        meta: formatBRL(r.creditAmount),
        targetSection: 'crm',
        leadId: r.leadId,
        tenantId: r.tenantId,
        isCrossTenant,
        score: r.matchType === 'exact' ? 140 : 105,
        matchedHint:
          r.matchType === 'exact'
            ? `${r.matchedDocument.kind.toUpperCase()} exato ✓`
            : r.matchedDocument.kind.toUpperCase(),
      });
    }
    return [...extraRemote, ...sidebarSearchResult.records];
  }, [sidebarSearchResult.records, sidebarRemoteDocResults, state?.activeTenant?.id]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleBridgeMessage = (event: MessageEvent) => {
      const parsed = parseExtensionBridgeMessage(event.data);
      if (!parsed) return;
      if (parsed.type === 'wpp_ext_context') {
        setWppExtContext(parsed.payload);
        if (parsed.payload.active && state?.leads?.length) {
          const matchedId = matchLeadIdByWhatsAppContext(state.leads, parsed.payload);
          if (matchedId) {
            setSelectedLeadId(matchedId);
          }
        }
      }
    };
    window.addEventListener('message', handleBridgeMessage);
    if (isExtensionMode && window.parent && window.parent !== window) {
      window.parent.postMessage(
        { source: EXTENSION_BRIDGE_SOURCE, type: 'wpp_ext_ready', payload: { version: '1.0.0' } },
        '*',
      );
    }
    return () => window.removeEventListener('message', handleBridgeMessage);
  }, [isExtensionMode, state?.leads]);

  const wppMatchedLeadId = useMemo(() => {
    if (!wppExtContext?.active || !state?.leads?.length) return null;
    return matchLeadIdByWhatsAppContext(state.leads, wppExtContext);
  }, [wppExtContext, state?.leads]);

  const hiddenNavSet = useMemo(
    () => new Set(uiDisplayConfig.hiddenNavItems),
    [uiDisplayConfig.hiddenNavItems],
  );

  if (
    surface === 'landing' ||
    surface === 'niche_advogados' ||
    surface === 'niche_dentistas' ||
    surface === 'niche_medicos' ||
    surface === 'niche_contadores' ||
    surface === 'niche_imobiliarias' ||
    surface === 'niche_estetica' ||
    surface === 'niche_consorcio' ||
    surface === 'niche_nail_design' ||
    surface === 'niche_barbeiro' ||
    surface === 'niche_lash' ||
    surface === 'niche_ecommerce' ||
    surface === 'niche_delivery' ||
    surface === 'public_freelas' ||
    surface === 'public_license' ||
    surface === 'support_portal' ||
    surface === 'affiliate_sales' ||
    surface === 'sales_agent_creator' ||
    surface === 'signup' ||
    surface === 'login' ||
    surface === 'reset_password'
  ) {
    const publicNiches = state?.niches ?? FALLBACK_NICHE_CATALOG;
    const publicActiveTenantName = state?.activeTenant?.companyName;

    const handlePublicProvision = async (payload: {
      companyName: string;
      ownerName: string;
      ownerEmail: string;
      ownerPhone: string;
      nicheId: string;
      planId: 'trial' | 'starter' | 'pro' | 'enterprise';
      partnerCode?: string;
      companyProfile?: Parameters<typeof provisionTenantApi>[0]['companyProfile'];
      runInitialScan?: boolean;
      whatsappBotMode?: Parameters<typeof provisionTenantApi>[0]['whatsappBotMode'];
      agentCreator?: Parameters<typeof provisionTenantApi>[0]['agentCreator'];
    }) => {
      const res = await provisionTenantApi({
        ...payload,
        partnerCode: payload.partnerCode || getSavedPartnerRef(),
        activateImmediately: true,
      });
      setState(res.state);
      setSelectedLeadId(res.state.leads[0]?.id ?? null);
      setWelcomeTenant(res.tenant);
      navigateSurface(
        'workspace',
        payload.agentCreator?.sourceChannel === 'agent_sales_page'
          ? 'editor_agente'
          : payload.nicheId === 'delivery'
            ? 'delivery'
            : payload.whatsappBotMode?.mode === 'dedicated_bot'
              ? 'configuracoes'
              : 'dashboard_ia',
      );
    };

    if (surface === 'sales_agent_creator') {
      return (
        <AgentCreatorSalesPage
          initialPartnerCode={getSavedPartnerRef()}
          onProvisionTenant={handlePublicProvision}
          onBackToLanding={() => navigatePublicPath('/')}
          onEnterExistingWorkspace={() => navigateSurface('workspace', 'dashboard_ia')}
        />
      );
    }

    if (surface === 'reset_password') {
      return (
        <PasswordResetPage
          onNavigateLogin={() => navigateSurface('login')}
          onNavigateHome={() => navigatePublicPath('/')}
        />
      );
    }

    if (surface === 'signup' || surface === 'login') {
      return (
        <TenantSignupPage
          initialMode={surface === 'login' ? 'login' : 'cadastro'}
          defaultNicheId={state?.niches[0]?.id ?? 'ecommerce'}
          onProvisionTenant={handlePublicProvision}
          onOpenWorkspace={() => navigateSurface('workspace', 'dashboard_ia')}
          onNavigateHome={() => navigatePublicPath('/')}
        />
      );
    }

    if (surface === 'niche_ecommerce') {
      return (
        <EcommerceSalesPage
          niches={publicNiches}
          activeTenantName={publicActiveTenantName}
          onProvisionTenant={handlePublicProvision}
          onOpenSignup={() => navigateSurface('signup')}
          onOpenWorkspace={() => navigateSurface('workspace', 'dashboard_ia')}
          onNavigateHome={() => navigatePublicPath('/')}
        />
      );
    }

    if (surface === 'public_freelas') {
      return (
        <PublicFreelancePage
          onNavigateHome={() => navigatePublicPath('/')}
          onOpenMarketplace={() => navigateSurface('workspace', 'marketplace')}
        />
      );
    }

    if (surface === 'public_license') {
      return (
        <PublicLicensePortalPage
          onNavigateHome={() => navigatePublicPath('/')}
          onOpenWorkspace={() => navigateSurface('workspace', 'dashboard_ia')}
        />
      );
    }

    if (surface === 'support_portal') {
      return (
        <SupportCollaboratorPortalPage
          onNavigateHome={() => navigatePublicPath('/')}
          onOpenWorkspace={() => navigateSurface('workspace', 'dashboard_ia')}
        />
      );
    }

    if (surface === 'affiliate_sales') {
      return (
        <AffiliateSalesPage
          onNavigateHome={() => navigatePublicPath('/')}
          onNavigateDelivery={() => navigateSurface('niche_delivery')}
          onNavigateFreelas={() => navigateSurface('public_freelas')}
          onOpenSignup={() => navigateSurface('signup')}
        />
      );
    }

    if (surface === 'niche_delivery') {
      return (
        <DeliverySalesPage
          niches={publicNiches}
          activeTenantName={publicActiveTenantName}
          onProvisionTenant={handlePublicProvision}
          onOpenSignup={() => navigateSurface('signup')}
          onOpenDeliveryWorkspace={() => navigateSurface('workspace', 'delivery')}
          onNavigateHome={() => navigatePublicPath('/')}
        />
      );
    }

    const regulatedProfession = REGULATED_SURFACE_TO_PROFESSION[surface];
    if (regulatedProfession) {
      return (
        <NicheSalesPage
          profession={regulatedProfession}
          niches={publicNiches}
          activeTenantName={publicActiveTenantName}
          onProvisionTenant={handlePublicProvision}
          onOpenSignup={() => navigateSurface('signup')}
          onOpenWorkspace={() => navigateSurface('workspace', 'dashboard_ia')}
          onNavigateHome={() => navigatePublicPath('/')}
        />
      );
    }

    return (
      <LandingPage
        niches={publicNiches}
        activeTenantName={publicActiveTenantName}
        onProvisionTenant={handlePublicProvision}
        onOpenSignup={() => navigateSurface('signup')}
        onOpenWorkspace={() => navigateSurface('workspace', 'dashboard_ia')}
        onOpenAgentSalesPage={() => navigateSurface('sales_agent_creator')}
        onOpenAffiliatePage={() => navigateSurface('affiliate_sales')}
        onNavigatePage={navigatePublicPath}
      />
    );
  }

  const currentNav = NAV_ITEMS.find((item) => item.key === section) ?? NAV_ITEMS[0];
  const activeBrand = resolveTenantBrand(state?.activeTenant, state?.settings.companyName);
  const workspaceLabel = state?.activeTenant?.companyName || state?.settings.companyName || activeBrand.brandName;
  const ownerDisplayName =
    user?.displayName ||
    state?.activeTenant?.ownerName ||
    user?.email?.split('@')[0] ||
    'Gestor';
  const ownerInitials = ownerDisplayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'ZS';
  const activeLicenseTone = getLicenseVisualTone(state?.activeLicenseValidation);
  const activeLicenseCountdown = state?.activeTenant
    ? formatLicenseCountdownBadge({
        validation: state.activeLicenseValidation,
        expiresAt: state.activeTenant.expiresAt,
        graceHours: state.activeTenant.graceHours,
      })
    : null;
  const activeLicenseDotClass =
    activeLicenseTone === 'blocked'
      ? 'bg-red-500'
      : activeLicenseTone === 'grace'
        ? 'bg-amber-500'
        : 'bg-emerald-500';

  const navigateSection = (target: SectionKey) => {
    setSection(target);
    if (typeof window !== 'undefined') {
      const nextUrl =
        target === 'dashboard_ia'
            ? '/dashboard'
            : target === 'followup'
              ? '/followup'
              : target === 'campanhas'
                ? '/campanhas'
                : target === 'modelos'
                  ? '/modelos'
                  : target === 'adestrar_mascote'
                    ? '/adestrar-mascote'
                    : target === 'editor_agente'
                      ? '/agente'
                    : target === 'integracoes'
                      ? '/integracoes'
                      : target === 'catalogo'
                        ? '/catalogo'
                        : target === 'chaves'
                          ? '/chaves'
                          : target === 'webhooks'
                            ? '/webhooks'
                        : target === 'dev_portal'
                          ? '/dev'
                          : target === 'marketplace'
                            ? '/marketplace'
                            : target === 'delivery'
                              ? '/delivery'
                              : target === 'apps_android'
                              ? '/apps-android'
                              : target === 'extensao_web'
                                ? '/extensao'
                                : '/app';
      const nextUrlWithMode = isExtensionMode ? `${nextUrl}?mode=extension` : nextUrl;
      if (window.location.pathname + window.location.search !== nextUrlWithMode) {
        window.history.pushState({}, '', nextUrlWithMode);
      }
      if (mainScrollRef.current && mainScrollRef.current.scrollTop > 0) {
        mainScrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
      }
    }
  };

  const toggleExtensionMode = (next: boolean) => {
    setIsExtensionMode(next);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (next) {
        url.searchParams.set('mode', 'extension');
      } else {
        url.searchParams.delete('mode');
      }
      window.history.replaceState({}, '', url.pathname + url.search);
    }
  };

  const sendTextToWhatsAppWeb = (text: string, autoSend = false) => {
    if (typeof window === 'undefined' || !text.trim()) return;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(buildInsertTextBridgeMessage(text, autoSend), '*');
    }
  };

  const handleQuickCreateLeadFromWhatsApp = async () => {
    if (!wppExtContext?.active || !wppExtContext.contactName || !state) return;
    setCreatingWppLead(true);
    try {
      const defaultCategory = state.activeNiche.categories?.[0];
      const createdLead = await createLead({
        name: wppExtContext.contactName,
        phone: wppExtContext.contactPhone || '',
        category: defaultCategory?.label || 'Geral',
        creditAmount: defaultCategory?.defaultValue || 0,
        termMonths: defaultCategory?.defaultTerm || 1,
        notes: wppExtContext.lastIncomingMessage
          ? `Capturado via Extensão WhatsApp Web: "${wppExtContext.lastIncomingMessage}"`
          : 'Capturado via Extensão WhatsApp Web',
      });
      if (wppExtContext.lastIncomingMessage) {
        await sendLeadMessage(createdLead.id, {
          text: wppExtContext.lastIncomingMessage,
          sender: 'cliente',
          triggerAi: false,
        });
      }
      const refreshed = await fetchAppState();
      setState(refreshed);
      setSelectedLeadId(createdLead.id);
      void dispatchTenantTrackingEvent('Lead', {
        source: 'whatsapp_extension',
        value: createdLead.creditAmount > 0 ? createdLead.creditAmount : undefined,
      });
      navigateSection('conversas');
    } catch {
      // Keep UI responsive; user can retry via + Novo Lead modal
      setNewLeadOpen(true);
    } finally {
      setCreatingWppLead(false);
    }
  };

  const navGroupOrder: NavGroupKey[] = resolveEffectiveNavGroupOrder(uiDisplayConfig.navGroupOrder);
  const filteredNavItems = (
    isSidebarSearching
      ? visibleNavItems.filter((item) => matchedNavKeySet.has(item.key))
      : visibleNavItems.filter((item) => !hiddenNavSet.has(item.key))
  );
  const sidebarPartition = partitionSidebarNavItems(filteredNavItems, {
    activeKey: section,
    isSearching: isSidebarSearching,
    moreExpanded: sidebarMoreExpanded,
  });
  const sidebarMotionTransition = getSidebarMotionTransition(uiDisplayConfig, Boolean(prefersReducedMotion));
  const sidebarActiveBgClass = getActiveBgClasses(uiDisplayConfig);
  const sidebarActiveBarClass = getActiveIndicatorClasses(uiDisplayConfig);
  const sidebarActiveShadowClass = getActiveShadowClass(uiDisplayConfig.shadowIntensity);
  const sidebarHoverClass = getHoverButtonClasses(uiDisplayConfig);
  const sidebarBtnRadiusClass = getButtonRadiusClass(uiDisplayConfig.buttonRadius);
  const sidebarIconMotionClass = getIconMotionClass(uiDisplayConfig.iconMotion, Boolean(prefersReducedMotion || uiDisplayConfig.reduceMotion));
  const effectiveReducedMotion = Boolean(prefersReducedMotion || uiDisplayConfig.reduceMotion || uiDisplayConfig.transitionSpeed === 'off');
  const sectionDurationScale = getSectionDurationScale(uiDisplayConfig);

  const clearSidebarSearch = () => {
    setSidebarSearchQuery('');
    setSidebarFilterMode('all');
    setSidebarRemoteDocResults([]);
    setSidebarRemoteDocLoading(false);
  };

  const handleCreateLeadFromSidebarSearch = () => {
    const prefill = buildLeadPrefillFromQuery(sidebarSearchQuery, sidebarFilterMode);
    setNewLeadPrefill(Object.keys(prefill).length > 0 ? prefill : null);
    setNewLeadOpen(true);
    setMobileMenuOpen(false);
  };

  const handleSelectAutocompleteSuggestion = (
    suggestion: SidebarAutocompleteSuggestion,
    destination: 'conversas' | 'crm' = 'crm',
  ) => {
    if (suggestion.isCrossTenant && isSuperAdmin) {
      setRequestedAdminTab('super_crm');
      navigateSurface('super_admin');
      clearSidebarSearch();
      setMobileMenuOpen(false);
      return;
    }
    setSelectedLeadId(suggestion.leadId);
    navigateSection(destination);
    clearSidebarSearch();
    setMobileMenuOpen(false);
  };

  const handleSelectSearchRecord = (record: SidebarSearchResultItem) => {
    if (record.isCrossTenant && isSuperAdmin) {
      setRequestedAdminTab('super_crm');
      navigateSurface('super_admin');
      clearSidebarSearch();
      setMobileMenuOpen(false);
      return;
    }
    if (record.leadId) {
      setSelectedLeadId(record.leadId);
    }
    navigateSection(record.targetSection as SectionKey);
    clearSidebarSearch();
    setMobileMenuOpen(false);
  };

  const handleSubmitTopSearchResult = () => {
    if (sidebarFilterMode !== 'all' && sidebarAutocompleteSuggestions.length > 0) {
      handleSelectAutocompleteSuggestion(sidebarAutocompleteSuggestions[0]);
      return;
    }
    if (sidebarSearchResult.matchedNavKeys.length > 0) {
      navigateSection(sidebarSearchResult.matchedNavKeys[0] as SectionKey);
      clearSidebarSearch();
      setMobileMenuOpen(false);
      return;
    }
    if (sidebarIndexedRecords.length > 0) {
      handleSelectSearchRecord(sidebarIndexedRecords[0]);
    }
  };


  if (surface === 'super_admin') {
    const adminGateState = resolveAdminGateState({
      authReady,
      hasUser: Boolean(user),
      isSuperAdmin,
      adminAuthorized: Boolean(state?.adminAuthorized),
      syncingAdminState,
    });
    const unreadAdminAlerts = state
      ? countUnreadNotifications(state.superAdminNotifications ?? [])
      : 0;

    return (
      <>
        <SuperAdminShell
          gateState={adminGateState}
          user={user}
          authError={authError}
          signingIn={signingIn}
          unreadNotifications={unreadAdminAlerts}
          activeTenantName={state?.activeTenant?.companyName ?? null}
          totalTenantsCount={state?.tenants.length ?? 0}
          onSignIn={() => void signInWithGoogle()}
          onSignOut={() => void signOut()}
          onGoToTenantWorkspace={() => navigateSurface('workspace', 'dashboard_ia')}
          onGoToLanding={() => navigateSurface('landing')}
        >
          {state && adminGateState === 'allowed' ? (
            <AdminLicensesView
                      tenants={state.tenants}
                      activeTenantId={state.activeTenant.id}
                      niches={state.niches}
                      requestedTab={requestedAdminTab}
                      onRequestedTabHandled={() => setRequestedAdminTab(null)}
                      telemetrySummary={state.telemetrySummary}
                      telemetryEvents={state.telemetryEvents}
                      mrrAnalytics={state.mrrAnalytics}
                      billingTransactions={state.billingTransactions}
                      gateways={state.gateways}
                      partners={state.partners}
                      commissions={state.commissions}
                      superAdminAi={state.superAdminAi}
                      superAdminDiagnostics={state.superAdminDiagnostics}
                      superAdminNotifications={state.superAdminNotifications ?? []}
                      siteAnalyticsSummary={state.siteAnalyticsSummary}
                      lgpdBannerConfig={state.lgpdBannerConfig}
                      supabaseConfig={state.supabaseConfig}
                      superAdminStudio={state.superAdminStudio}
                      studioOverview={state.studioOverview}
                      whatsappSessionsOnline={state.sessions.filter((s) => s.status === 'conectado').length}
                      whatsappSessionsTotal={state.sessions.length}
                      onRefreshState={reloadState}
                      onDisplayConfigUpdated={(next) => setUiDisplayConfig(next)}
                      onOpenSupportPortal={() => navigateSurface('support_portal')}
                      onMarkNotificationsRead={async (id) => {
                        const res = await markAdminNotificationsReadApi(id);
                        setState(res.state);
                      }}
                      onDismissNotification={async (id) => {
                        const res = await dismissAdminNotificationApi(id);
                        setState(res.state);
                      }}
                      onProvisionTenant={async (payload) => {
                        const res = await provisionTenantApi(payload);
                        setState(res.state);
                      }}
                      onScanTenantKnowledge={async (tenantId) => {
                        const res = await scanTenantKnowledgeApi(tenantId);
                        setState(res.state);
                      }}
                      onActivateTenant={async (tenantId) => {
                        const res = await activateTenantApi(tenantId);
                        setState(res.state);
                        setSelectedLeadId(res.state.leads[0]?.id ?? null);
                        navigateSurface('workspace', 'crm');
                      }}
                      onOpenTenantLead={async (tenantId, leadId) => {
                        const res = await activateTenantApi(tenantId);
                        setState(res.state);
                        const match = res.state.leads.find((l) => l.id === leadId);
                        setSelectedLeadId(match?.id ?? res.state.leads[0]?.id ?? null);
                        navigateSurface('workspace', 'crm');
                      }}
                      onOpenCampaigns={() => {
                        void reloadState();
                        navigateSurface('workspace', 'campanhas');
                      }}
                      onUpdateLicense={async (tenantId, patch) => {
                        const res = await updateTenantLicenseApi(tenantId, patch);
                        setState(res.state);
                      }}
                      onDeleteTenant={async (tenantId) => {
                        const res = await deleteTenantApi(tenantId);
                        setState(res.state);
                      }}
                      onBulkUpdateTenantLicenses={async (payload) => {
                        const res = await bulkUpdateSelectedTenantsLicenseApi(payload);
                        setState(res.state);
                        return {
                          appliedCount: res.appliedCount,
                          skippedIds: res.skippedIds,
                          skippedReasons: res.skippedReasons,
                        };
                      }}
                      onValidateLicenseKey={async (licenseKey) => validateLicenseKeyApi(licenseKey)}
                      onSendHeartbeat={async (tenantId) => {
                        const res = await sendTenantHeartbeatApi({
                          tenantId,
                          latencyMs: 380 + Math.floor(Math.random() * 190),
                        });
                        setState(res.state);
                      }}
                      onRecordBillingPayment={async (payload) => {
                        const res = await recordBillingTransactionApi(payload);
                        setState(res.state);
                      }}
                      onSaveGateway={async (gatewayId, patch) => {
                        const res = await updateGatewayConfigApi(gatewayId, patch);
                        setState(res.state);
                      }}
                      onCreateCheckout={async (payload) => {
                        const res = await createGatewayCheckoutApi(payload);
                        return {
                          checkoutUrl: res.checkoutUrl,
                          sessionId: res.sessionId,
                          message: res.message,
                        };
                      }}
                      onAddPartner={async (payload) => {
                        const res = await addPartnerApi(payload);
                        setState(res.state);
                      }}
                      onUpdatePartner={async (partnerId, patch) => {
                        const res = await updatePartnerApi(partnerId, patch);
                        setState(res.state);
                      }}
                      onUpdatePartnerStatus={async (partnerId, status) => {
                        const res = await updatePartnerApi(partnerId, { status });
                        setState(res.state);
                      }}
                      onDeletePartner={async (partnerId) => {
                        const res = await deletePartnerApi(partnerId);
                        setState(res.state);
                      }}
                      onUpdateCommissionStatus={async (commissionId, status) => {
                        const res = await updateCommissionStatusApi(commissionId, status);
                        setState(res.state);
                      }}
                      onBulkUpdateCommissions={async (payload) => {
                        const res = await bulkUpdateCommissionsApi(payload);
                        setState(res.state);
                        return {
                          updatedCount: res.updatedCount,
                          skippedCount: res.skippedCount,
                        };
                      }}
                      onSaveSupabaseConfig={async (patch) => {
                        const res = await updateSupabaseConfigApi(patch);
                        setState(res.state);
                      }}
                      onTestSupabase={async () => {
                        const res = await testSupabaseConnectionApi();
                        setState((prev) =>
                          prev ? { ...prev, supabaseConfig: res.supabaseConfig } : prev,
                        );
                        return { ok: res.ok, message: res.message };
                      }}
                      onDownloadInstallerExe={async (tenantId, slug, options) =>
                        downloadTenantInstallerExe(tenantId, slug, options)
                      }
                      onDownloadInstallerZip={async (tenantId, slug, options) => {
                        await downloadTenantInstallerZip(tenantId, slug, options);
                      }}
                      onFetchInstallerMetadata={async (tenantId, options) =>
                        fetchTenantInstallerMetadataApi(tenantId, options)
                      }
                      onFetchSupabaseSql={async () => fetchSupabaseSchemaSql()}
                      onUpdateSuperAdminAiConfig={async (patch) => {
                        const res = await updateSuperAdminAiConfigApi(patch);
                        setState(res.state);
                      }}
                      onRunSuperAdminAudit={async () => {
                        const res = await runSuperAdminAuditApi();
                        setState(res.state);
                        return {
                          briefing: res.briefing,
                          geminiUsed: res.geminiUsed,
                          geminiNote: res.geminiNote,
                        };
                      }}
                      onExecuteSuperAdminAction={async (actionId) => {
                        const res = await executeSuperAdminActionApi(actionId);
                        setState(res.state);
                        return { message: res.message };
                      }}
                      onDismissSuperAdminAction={async (actionId, reason) => {
                        const res = await dismissSuperAdminActionApi(actionId, reason);
                        setState(res.state);
                        return { message: res.message };
                      }}
                      onRunSuperAdminAutopilot={async () => {
                        const res = await runSuperAdminAutopilotApi();
                        setState(res.state);
                        return {
                          executedCount: res.executedCount,
                          skippedApprovalCount: res.skippedApprovalCount,
                          executedTitles: res.executedTitles,
                        };
                      }}
                      onRunSuperAdminCommand={async (command) => {
                        const res = await runSuperAdminCommandApi(command);
                        if (res.state) {
                          setState(res.state);
                        }
                        return { result: res.result, employeeName: res.employeeName };
                      }}
                      onAskSuperAdminAi={async (question) => {
                        const res = await askSuperAdminAiApi(question);
                        if (res.state) {
                          setState(res.state);
                        }
                        return {
                          answer: res.answer,
                          answeredAt: res.answeredAt,
                          employeeName: res.employeeName,
                          commandResult: res.commandResult,
                        };
                      }}
                      onRefreshSiteAnalytics={async () => {
                        const res = await fetchAdminSiteAnalyticsApi();
                        setState((prev) =>
                          prev ? { ...prev, siteAnalyticsSummary: res.summary } : prev,
                        );
                      }}
                      onResetSiteAnalytics={async () => {
                        const res = await resetAdminSiteAnalyticsApi();
                        setState((prev) =>
                          prev ? { ...prev, siteAnalyticsSummary: res.summary } : prev,
                        );
                      }}
                      onBulkDeleteSiteVisitors={async (visitorIds) => {
                        const res = await bulkDeleteAdminSiteVisitorsApi(visitorIds);
                        setState((prev) =>
                          prev ? { ...prev, siteAnalyticsSummary: res.summary } : prev,
                        );
                        return res.removedCount;
                      }}
                      onSaveLgpdBanner={async (config) => {
                        const res = await updateAdminLgpdBannerApi(config);
                        setState(res.state);
                      }}
                      onResetLgpdBanner={async () => {
                        const res = await resetAdminLgpdBannerApi();
                        setState(res.state);
                      }}
                      onSaveSiteVersion={async (payload) => {
                        const res = await saveStudioSiteVersionApi(payload);
                        setState(res.state);
                      }}
                      onActivateSiteVersion={async (versionId) => {
                        const res = await activateStudioSiteVersionApi(versionId);
                        setState(res.state);
                      }}
                      onDeleteSiteVersion={async (versionId) => {
                        const res = await deleteStudioSiteVersionApi(versionId);
                        setState(res.state);
                      }}
                      onUpdateGitHubConfig={async (payload) => {
                        const res = await updateStudioGitHubConfigApi(payload);
                        setState(res.state);
                      }}
                      onSyncGitHubCommits={async () => {
                        const res = await syncStudioGitHubCommitsApi();
                        setState(res.state);
                        return { count: res.commits.length };
                      }}
                      onDeployGitHubCommit={async (payload) => {
                        const res = await deployStudioGitHubCommitApi(payload);
                        setState(res.state);
                      }}
                      onCreateVpsBlueprint={async (payload) => {
                        const res = await createStudioVpsBlueprintApi(payload);
                        setState(res.state);
                      }}
                      onDeleteVpsBlueprint={async (id) => {
                        const res = await deleteStudioVpsBlueprintApi(id);
                        setState(res.state);
                      }}
                      onSimulateVpsHeartbeat={async (id) => {
                        const res = await simulateStudioVpsHeartbeatApi(id);
                        setState(res.state);
                      }}
                      onDownloadVpsScript={async (id, slug) => {
                        await downloadStudioVpsScriptApi(id, slug);
                      }}
                      onUpdateFleetPolicy={async (patch) => {
                        const res = await updateStudioFleetPolicyApi(patch);
                        setState(res.state);
                      }}
                      onTriggerFleetRollout={async (payload) => {
                        const res = await triggerStudioFleetRolloutApi(payload);
                        setState(res.state);
                        return { affectedNodes: res.affectedNodes };
                      }}
                      onUpdateVpsOta={async (id, patch) => {
                        const res = await updateStudioVpsOtaApi(id, patch);
                        setState(res.state);
                      }}
                      onSimulateVpsOta={async (id, simulateRollback) => {
                        const res = await simulateStudioVpsOtaApi(id, simulateRollback);
                        setState(res.state);
                      }}
                      onCreateMasterLicense={async (payload) => {
                        const res = await createAffiliateMasterLicenseApi(payload);
                        setState(res.state);
                      }}
                      onUpdateMasterLicense={async (masterId, patch) => {
                        const res = await updateAffiliateMasterLicenseApi(masterId, patch);
                        setState(res.state);
                      }}
                      onDeleteMasterLicense={async (masterId) => {
                        const res = await deleteAffiliateMasterLicenseApi(masterId);
                        setState(res.state);
                      }}
                      onIssueSubLicense={async (masterId, payload) => {
                        const res = await issueAffiliateSubLicenseApi(masterId, payload);
                        setState(res.state);
                      }}
                      onUpdateSubLicense={async (subId, patch) => {
                        const res = await updateAffiliateSubLicenseApi(subId, patch);
                        setState(res.state);
                      }}
                      onDeleteSubLicense={async (subId) => {
                        const res = await deleteAffiliateSubLicenseApi(subId);
                        setState(res.state);
                      }}
                    />
          ) : null}
        </SuperAdminShell>
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div
      className={`${
        isExtensionMode && section === 'conversas'
          ? 'h-dvh overflow-hidden'
          : 'min-h-screen md:h-dvh md:overflow-hidden'
      } bg-[#f8fafc] dark:bg-[#090e1a] text-slate-900 dark:text-slate-100 flex transition-colors duration-200`}
    >
      {/* Desktop Sidebar matching site demo shell (hidden in WhatsApp Web Extension Mode) */}
      <aside
        data-collapsed={sidebarCollapsed ? 'true' : 'false'}
        data-sidebar-position={uiDisplayConfig.sidebarPosition}
        className={`${isExtensionMode ? 'hidden' : 'hidden lg:flex lg:flex-col'} lg:h-dvh lg:min-h-0 lg:overflow-hidden shrink-0 bg-white dark:bg-[#0f172a] ${
          uiDisplayConfig.sidebarPosition === 'right'
            ? 'order-last border-l border-slate-200/90 dark:border-slate-800'
            : 'border-r border-slate-200/90 dark:border-slate-800'
        } transition-[width,background-color,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${getSidebarWidthClass(
          uiDisplayConfig.sidebarWidth,
          sidebarCollapsed,
        )}`}
      >
        <div
          className={`border-b border-slate-100 dark:border-slate-800 flex items-center transition-all duration-300 ${
            sidebarCollapsed
              ? 'flex-col justify-center gap-2 py-3 px-2'
              : 'h-16 px-4 justify-between gap-2'
          }`}
        >
          <a
            href="/dashboard"
            onClick={(e) => {
              e.preventDefault();
              navigateSection('dashboard_ia');
            }}
            title={`${activeBrand.brandName} — ${activeBrand.brandSubtitle}`}
            aria-label={`${activeBrand.brandName} — Ir ao Dashboard`}
            className={`flex items-center gap-2.5 min-w-0 group ${
              sidebarCollapsed ? 'justify-center' : ''
            }`}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#00bc7d] to-[#009966] text-white shadow-sm transition-transform duration-200 ease-out group-hover:scale-105">
              <Zap className="h-5 w-5 fill-current" />
            </span>
            {!sidebarCollapsed && (
              <span className="min-w-0 leading-tight">
                <span
                  data-testid="sidebar-brand-name"
                  className="block text-[15px] font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap truncate"
                >
                  {activeBrand.primaryPart}
                  {activeBrand.accentPart && (
                    <span className="text-[#009966] dark:text-[#00d492]">{activeBrand.accentPart}</span>
                  )}
                </span>
                <span
                  data-testid="sidebar-brand-subtitle"
                  className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap truncate"
                >
                  {activeBrand.brandSubtitle}
                </span>
              </span>
            )}
          </a>
          <button
            type="button"
            data-testid="sidebar-toggle-btn"
            onClick={toggleSidebarCollapsed}
            aria-expanded={sidebarToggleMeta.expanded}
            aria-label={sidebarToggleMeta.ariaLabel}
            title={sidebarToggleMeta.title}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/80 text-slate-500 dark:text-slate-300 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-emerald-200 dark:hover:border-emerald-500/40 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 hover:text-emerald-700 dark:hover:text-emerald-300 hover:shadow-xs active:translate-y-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#009966]"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Busca rápida no topo do menu lateral */}
        <SidebarQuickSearchInput
          query={sidebarSearchQuery}
          filterMode={sidebarFilterMode}
          detectedKind={sidebarSearchResult.detectedKind}
          suggestions={sidebarAutocompleteSuggestions}
          remoteLoading={sidebarRemoteDocLoading}
          onChange={setSidebarSearchQuery}
          onFilterModeChange={setSidebarFilterMode}
          onClear={clearSidebarSearch}
          onSubmitTopResult={handleSubmitTopSearchResult}
          onSelectSuggestion={handleSelectAutocompleteSuggestion}
          onCreateNewLead={handleCreateLeadFromSidebarSearch}
          collapsed={sidebarCollapsed}
          onExpandAndFocus={expandAndFocusSidebarSearch}
          inputRef={sidebarSearchInputRef}
        />

        {/* Número selecionado card */}
        {!isSidebarSearching && (
          <div className={sidebarCollapsed ? 'px-2 pt-2 pb-2' : 'px-3 pt-2 pb-2'}>
            {!sidebarCollapsed && (
              <p className="px-1.5 pb-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
                Número selecionado
              </p>
            )}
            <button
              type="button"
              onClick={() => navigateSection('configuracoes')}
              title={`${workspaceLabel} · ${state?.whatsappConnected ? 'Conectado' : 'Aguardando conexão'}`}
              aria-label={`Número selecionado: ${workspaceLabel} (${state?.whatsappConnected ? 'Conectado' : 'Aguardando conexão'})`}
              className={`w-full flex items-center rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/70 text-left transition-all duration-200 ease-out hover:-translate-y-0.5 hover:bg-emerald-50/60 dark:hover:bg-emerald-500/15 hover:border-emerald-200 dark:hover:border-emerald-500/40 hover:shadow-xs cursor-pointer ${
                sidebarCollapsed ? 'justify-center p-2 relative' : 'justify-between gap-2 px-3 py-2.5'
              }`}
            >
              {sidebarCollapsed ? (
                <>
                  <GreenMascot
                    size={26}
                    status="respondendo"
                    interactive={false}
                    className="shrink-0"
                  />
                  <span
                    className={`absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-slate-900 ${
                      state?.whatsappConnected ? 'bg-[#00bc7d]' : 'bg-amber-400'
                    }`}
                  />
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                        state?.whatsappConnected
                          ? 'bg-[#00bc7d] ring-4 ring-emerald-500/15'
                          : 'bg-amber-400 ring-4 ring-amber-400/20'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">{workspaceLabel}</p>
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                        {state?.whatsappConnected ? 'Conectado' : 'Aguardando conexão'}
                      </p>
                    </div>
                  </div>
                  <GreenMascot
                    size={28}
                    status="respondendo"
                    interactive={false}
                    className="shrink-0"
                  />
                </>
              )}
            </button>
          </div>
        )}

        <nav
          aria-label="Navegação principal"
          data-testid="desktop-sidebar-nav"
          className={`flex-1 min-h-0 py-2 space-y-3 overflow-y-auto overflow-x-hidden overscroll-contain app-sidebar-scroll ${
            sidebarCollapsed ? 'px-2' : 'px-2.5'
          }`}
        >
          {(() => {
            const renderDesktopGroup = (groupKey: NavGroupKey, sourceItems: typeof filteredNavItems, keyPrefix: string) => {
              const rawGroupItems = sourceItems.filter((item) => item.group === groupKey);
              if (rawGroupItems.length === 0) return null;
              const orderedKeys = resolveEffectiveItemOrder(
                groupKey,
                rawGroupItems.map((i) => i.key),
                uiDisplayConfig,
              );
              const items = orderedKeys
                .map((k) => rawGroupItems.find((i) => i.key === k))
                .filter((x): x is (typeof rawGroupItems)[number] => Boolean(x));
              const title = NAV_GROUP_TITLES[groupKey];
              return (
                <div key={`${keyPrefix}-${groupKey}`} className="space-y-1">
                  {title &&
                    (sidebarCollapsed ? (
                      <div
                        aria-hidden="true"
                        className="mx-2 my-1.5 border-t border-slate-200/80 dark:border-slate-800"
                      />
                    ) : (
                      <p className="px-3 pt-1 pb-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
                        {title}
                      </p>
                    ))}
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active = section === item.key;
                    const effectiveBadge =
                      uiDisplayConfig.showBadges
                        ? item.key === 'conversas' && handoffSummary.total > 0
                          ? String(handoffSummary.total)
                          : item.badge
                        : undefined;
                    const effectiveBadgeTone =
                      item.key === 'conversas' && handoffSummary.criticalCount > 0
                        ? 'alert'
                        : item.badgeTone;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        data-nav-section={item.key}
                        onClick={() => navigateSection(item.key)}
                        title={sidebarCollapsed ? item.label : undefined}
                        aria-label={item.label}
                        aria-current={active ? 'page' : undefined}
                        className={`group relative flex items-center gap-2 font-medium border whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#009966] ${sidebarBtnRadiusClass} ${getButtonDensityClass(
                          uiDisplayConfig.menuDensity,
                          sidebarCollapsed,
                        )} ${getButtonAlignClass(uiDisplayConfig.buttonContentAlign, sidebarCollapsed)} ${
                          active
                            ? `text-emerald-900 dark:text-emerald-200 font-semibold border-emerald-200/80 dark:border-emerald-500/30 ${sidebarActiveShadowClass} hover:border-emerald-300/80 dark:hover:border-emerald-500/45`
                            : `text-slate-600 dark:text-slate-300 border-transparent ${sidebarHoverClass}`
                        }`}
                      >
                        {active && sidebarActiveBgClass && (
                          <motion.span
                            layoutId="app-sidebar-active-bg"
                            aria-hidden="true"
                            transition={sidebarMotionTransition}
                            className={sidebarActiveBgClass}
                          />
                        )}
                        {active && sidebarActiveBarClass && (
                          <motion.span
                            layoutId="app-sidebar-active-bar"
                            aria-hidden="true"
                            transition={sidebarMotionTransition}
                            className={sidebarActiveBarClass}
                          />
                        )}
                        <span
                          className={`relative z-10 flex items-center gap-2.5 min-w-0 ${
                            uiDisplayConfig.iconPosition === 'right' ? 'flex-row-reverse' : 'flex-row'
                          }`}
                        >
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              active
                                ? 'text-[#009966] dark:text-[#00d492]'
                                : `text-slate-400 dark:text-slate-400 group-hover:text-[#009966] dark:group-hover:text-[#00d492] ${sidebarIconMotionClass}`
                            }`}
                          />
                          {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                          {!sidebarCollapsed && effectiveBadge && uiDisplayConfig.badgePosition === 'inline' && (
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold leading-none transition-colors duration-200 ${
                                effectiveBadgeTone === 'alert'
                                  ? 'bg-rose-600 text-white'
                                  : effectiveBadgeTone === 'solid'
                                    ? 'bg-[#00bc7d] text-white'
                                    : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-500/30'
                              }`}
                            >
                              {effectiveBadge}
                            </span>
                          )}
                        </span>
                        {effectiveBadge &&
                          (sidebarCollapsed ? (
                            <span
                              aria-hidden="true"
                              className="relative z-10 absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#00bc7d] ring-2 ring-white dark:ring-slate-900"
                            />
                          ) : uiDisplayConfig.badgePosition === 'right' ? (
                            <span
                              className={`relative z-10 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold leading-none transition-colors duration-200 ${
                                effectiveBadgeTone === 'alert'
                                  ? 'bg-rose-600 text-white'
                                  : effectiveBadgeTone === 'solid'
                                    ? 'bg-[#00bc7d] text-white'
                                    : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-500/30 group-hover:bg-white dark:group-hover:bg-slate-900'
                              }`}
                            >
                              {effectiveBadge}
                            </span>
                          ) : null)}
                      </button>
                    );
                  })}
                </div>
              );
            };

            return (
              <>
                {navGroupOrder.map((groupKey) =>
                  renderDesktopGroup(groupKey, sidebarPartition.primaryItems, 'core'),
                )}
                {sidebarPartition.secondaryCount > 0 && !isSidebarSearching && (
                  <div className="pt-1 border-t border-slate-200/70 dark:border-slate-800/80">
                    <button
                      type="button"
                      data-testid="sidebar-more-tools-toggle"
                      aria-expanded={sidebarPartition.showSecondary}
                      onClick={toggleSidebarMoreExpanded}
                      title={
                        sidebarCollapsed
                          ? sidebarPartition.showSecondary
                            ? 'Ocultar ferramentas extras'
                            : `Mais ferramentas (${sidebarPartition.secondaryCount})`
                          : undefined
                      }
                      className={`w-full flex items-center rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors cursor-pointer ${
                        sidebarCollapsed ? 'justify-center px-0' : 'justify-between gap-2'
                      }`}
                    >
                      {!sidebarCollapsed && (
                        <span className="truncate">
                          {sidebarPartition.showSecondary
                            ? 'Ocultar extras'
                            : `Mais ferramentas (${sidebarPartition.secondaryCount})`}
                        </span>
                      )}
                      <ChevronDown
                        className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                          sidebarPartition.showSecondary ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  </div>
                )}
                {sidebarPartition.showSecondary &&
                  navGroupOrder.map((groupKey) =>
                    renderDesktopGroup(groupKey, sidebarPartition.secondaryItems, 'extra'),
                  )}
              </>
            );
          })()}
          {!sidebarCollapsed && (
            <SidebarIndexedResults
              query={sidebarSearchQuery}
              filterMode={sidebarFilterMode}
              matchedNavCount={filteredNavItems.length}
              records={sidebarIndexedRecords}
              onSelectRecord={handleSelectSearchRecord}
              onClear={clearSidebarSearch}
            />
          )}
        </nav>

        <div
          data-testid="desktop-sidebar-footer"
          className={`shrink-0 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/60 text-xs text-slate-500 dark:text-slate-400 ${
            sidebarCollapsed ? 'p-2 flex flex-col items-center gap-1.5' : 'p-2 space-y-1.5'
          }`}
        >
          {sidebarCollapsed ? (
            <>
              <button
                type="button"
                id="sidebar-account-profile-btn-collapsed"
                data-testid="sidebar-account-profile-btn"
                onClick={() => setProfileModalOpen(true)}
                aria-label={`Abrir perfil, empresa e licença${
                  activeLicenseCountdown
                    ? ` (${activeLicenseCountdown.statusLabel}: ${activeLicenseCountdown.countdownLong})`
                    : ''
                }`}
                title={`${ownerDisplayName} · Perfil e Licença${
                  activeLicenseCountdown
                    ? ` · ${activeLicenseCountdown.statusLabel} (${activeLicenseCountdown.countdownShort})`
                    : ''
                }`}
                className={`relative inline-flex h-8 w-8 items-center justify-center rounded-lg border bg-white dark:bg-slate-800 text-[10px] font-bold transition-colors cursor-pointer ${
                  isSuperAdmin
                    ? 'border-emerald-200 dark:border-emerald-800/80 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                    : activeLicenseTone === 'grace' || activeLicenseCountdown?.needsPulse
                      ? 'border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                      : activeLicenseTone === 'blocked'
                        ? 'border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40'
                        : 'border-slate-200 dark:border-slate-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 hover:border-emerald-300'
                }`}
              >
                {ownerInitials}
                {state?.activeTenant && (
                  <span
                    aria-hidden="true"
                    data-testid="sidebar-license-status-dot"
                    className={`absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-white dark:ring-slate-900 ${
                      isSuperAdmin
                        ? 'bg-emerald-500'
                        : activeLicenseCountdown?.needsPulse
                          ? 'bg-amber-500 text-amber-500 app-license-dot-ping'
                          : activeLicenseDotClass
                    }`}
                  />
                )}
              </button>
              {state?.activeTenant && (
                <>
                  <button
                    type="button"
                    data-testid="sidebar-open-installer-btn"
                    onClick={() => void handleOpenInstallerModal(state.activeTenant)}
                    title="Instalador (.exe Ofuscado)"
                    aria-label="Instalador (.exe Ofuscado)"
                    className="inline-flex h-8 w-8 items-center justify-center text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                  </button>
                  <button
                    type="button"
                    data-testid="sidebar-open-apk-btn"
                    onClick={() => navigateSection('apps_android')}
                    title="Gerenciar APKs (.apk)"
                    aria-label="Gerenciar APKs (.apk)"
                    className="inline-flex h-8 w-8 items-center justify-center text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-lg transition-colors cursor-pointer"
                  >
                    <Smartphone className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </>
              )}
              {user ? (
                <button
                  type="button"
                  onClick={() => void signOut()}
                  aria-label="Sair da conta Google"
                  title={`Sair (${user.email})`}
                  className="inline-flex h-8 w-8 items-center justify-center text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 hover:border-emerald-200 hover:text-emerald-800 dark:hover:text-emerald-300 rounded-lg transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => void signInWithGoogle()}
                  aria-label="Entrar com Google"
                  title="Entrar com Google"
                  className="inline-flex h-8 w-8 items-center justify-center text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 hover:border-emerald-200 hover:text-emerald-800 dark:hover:text-emerald-300 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                >
                  <LogIn className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => navigateSurface('landing')}
                aria-label="Página de Vendas"
                title="Página de Vendas"
                className="inline-flex h-8 w-8 items-center justify-center text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 hover:border-emerald-200 hover:text-emerald-800 dark:hover:text-emerald-300 rounded-lg transition-colors cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <>
              {state?.activeTenant && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="sidebar-open-installer-btn"
                    onClick={() => void handleOpenInstallerModal(state.activeTenant)}
                    title="Instalador (.exe Ofuscado)"
                    className="flex-1 min-w-0 h-8 inline-flex items-center justify-center gap-1.5 px-2 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Instalador .exe</span>
                  </button>
                  <button
                    type="button"
                    data-testid="sidebar-open-apk-btn"
                    onClick={() => navigateSection('apps_android')}
                    title="Gerenciar APKs (.apk)"
                    aria-label="Gerenciar APKs (.apk)"
                    className="h-8 px-2 inline-flex items-center justify-center gap-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-lg transition-colors cursor-pointer shrink-0"
                  >
                    <Smartphone className="w-3.5 h-3.5 shrink-0" />
                    <span>APK</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateSurface('landing')}
                    title="Página de Vendas"
                    aria-label="Página de Vendas"
                    className="h-8 w-8 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer shrink-0"
                  >
                    <Globe className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {installerError && (
                <p className="px-1 text-[11px] text-red-700 dark:text-red-400 truncate" title={installerError}>
                  {installerError}
                </p>
              )}

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  id="sidebar-account-profile-btn"
                  data-testid="sidebar-account-profile-btn"
                  onClick={() => setProfileModalOpen(true)}
                  title={`${user?.email || ownerDisplayName} · Ver perfil, empresa e licença${
                    isSuperAdmin
                      ? ' · Acesso Super Admin livre'
                      : ''
                  }${
                    activeLicenseCountdown
                      ? ` · Workspace: ${activeLicenseCountdown.statusLabel} (${activeLicenseCountdown.countdownLong})`
                      : ''
                  }${
                    state?.activeTenant
                      ? ` · Serial: ${resolveTenantInstallSerial(state.activeTenant)}`
                      : ''
                  }`}
                  className={`flex-1 min-w-0 h-9 flex items-center gap-1.5 px-2 rounded-lg bg-white dark:bg-slate-800/80 border transition-colors cursor-pointer text-left ${
                    isSuperAdmin
                      ? 'border-emerald-200 dark:border-emerald-800/80 hover:border-emerald-300 dark:hover:border-emerald-600 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30'
                      : activeLicenseTone === 'grace' || activeLicenseCountdown?.needsPulse
                        ? 'border-amber-300 dark:border-amber-700/80 hover:bg-amber-50/70 dark:hover:bg-amber-950/30'
                        : activeLicenseTone === 'blocked'
                          ? 'border-red-300 dark:border-red-800 hover:bg-red-50/70 dark:hover:bg-red-950/30'
                          : 'border-slate-200/80 dark:border-slate-700/80 hover:border-emerald-300 dark:hover:border-emerald-600 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30'
                  }`}
                >
                  <span className="relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 dark:bg-emerald-500/20 text-[9px] font-bold text-emerald-700 dark:text-emerald-300 ring-1 ring-inset ring-emerald-600/20">
                    {ownerInitials}
                    {state?.activeTenant && (
                      <span
                        aria-hidden="true"
                        data-testid="sidebar-license-status-dot"
                        className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-1 ring-white dark:ring-slate-900 ${
                          isSuperAdmin
                            ? 'bg-emerald-500'
                            : activeLicenseCountdown?.needsPulse
                              ? 'bg-amber-500'
                              : activeLicenseDotClass
                        }`}
                      />
                    )}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-slate-700 dark:text-slate-200">
                    {user?.email?.split('@')[0] || ownerDisplayName}
                  </span>
                  {isSuperAdmin ? (
                    <span
                      data-testid="sidebar-account-countdown-badge"
                      className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-mono tabular-nums text-[9.5px] font-bold leading-none border whitespace-nowrap bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                    >
                      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      Admin
                    </span>
                  ) : activeLicenseCountdown && (
                    <span
                      data-testid="sidebar-account-countdown-badge"
                      className={`shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-mono tabular-nums text-[9.5px] font-bold leading-none border whitespace-nowrap ${
                        activeLicenseTone === 'blocked'
                          ? 'bg-red-50 dark:bg-red-950/70 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
                          : activeLicenseTone === 'grace'
                            ? 'bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700'
                            : activeLicenseCountdown.needsPulse
                              ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700/80'
                              : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      } ${activeLicenseCountdown.needsPulse ? 'app-license-pulse' : ''}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full ${
                          activeLicenseTone === 'healthy' && activeLicenseCountdown.needsPulse
                            ? 'bg-amber-500 text-amber-500'
                            : activeLicenseTone === 'grace'
                              ? `${activeLicenseDotClass} text-amber-500`
                              : activeLicenseDotClass
                        } ${activeLicenseCountdown.needsPulse ? 'app-license-dot-ping' : ''}`}
                      />
                      {activeLicenseCountdown.compactBadge}
                    </span>
                  )}
                </button>
                {user ? (
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    aria-label="Sair da conta Google"
                    title="Sair"
                    className="h-8 w-8 inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={() => void signInWithGoogle()}
                    aria-label="Entrar com Google"
                    title={signingIn ? 'Autenticando...' : 'Entrar com Google'}
                    className="h-8 w-8 inline-flex items-center justify-center text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer disabled:opacity-60 shrink-0"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                  </button>
                )}
                {!state?.activeTenant && (
                  <button
                    type="button"
                    onClick={() => navigateSurface('landing')}
                    title="Página de Vendas"
                    aria-label="Página de Vendas"
                    className="h-8 w-8 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer shrink-0"
                  >
                    <Globe className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60 app-backdrop-enter" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-[#0f172a] border-r border-slate-200 dark:border-slate-800 flex flex-col z-10 shadow-2xl app-drawer-enter-left pt-safe pb-safe">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#00bc7d] to-[#009966] text-white">
                  <Zap className="h-4 w-4 fill-current" />
                </span>
                <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                  {activeBrand.primaryPart}
                  {activeBrand.accentPart && (
                    <span className="text-[#009966] dark:text-[#00d492]">{activeBrand.accentPart}</span>
                  )}
                </span>
              </div>
              <button
                type="button"
                aria-label="Fechar menu"
                onClick={() => setMobileMenuOpen(false)}
                className="w-10 h-10 -mr-1.5 inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <SidebarQuickSearchInput
              query={sidebarSearchQuery}
              filterMode={sidebarFilterMode}
              detectedKind={sidebarSearchResult.detectedKind}
              suggestions={sidebarAutocompleteSuggestions}
              remoteLoading={sidebarRemoteDocLoading}
              onChange={setSidebarSearchQuery}
              onFilterModeChange={setSidebarFilterMode}
              onClear={clearSidebarSearch}
              onSubmitTopResult={handleSubmitTopSearchResult}
              onSelectSuggestion={handleSelectAutocompleteSuggestion}
              onCreateNewLead={handleCreateLeadFromSidebarSearch}
              testId="mobile-sidebar-quick-search"
            />
            <nav aria-label="Navegação mobile" className="flex-1 p-3 space-y-3 overflow-y-auto">
              {(() => {
                const renderMobileGroup = (groupKey: NavGroupKey, sourceItems: typeof filteredNavItems, keyPrefix: string) => {
                  const rawGroupItems = sourceItems.filter((item) => item.group === groupKey);
                  if (rawGroupItems.length === 0) return null;
                  const orderedKeys = resolveEffectiveItemOrder(
                    groupKey,
                    rawGroupItems.map((i) => i.key),
                    uiDisplayConfig,
                  );
                  const items = orderedKeys
                    .map((k) => rawGroupItems.find((i) => i.key === k))
                    .filter((x): x is (typeof rawGroupItems)[number] => Boolean(x));
                  const title = NAV_GROUP_TITLES[groupKey];
                  return (
                    <div key={`${keyPrefix}-${groupKey}`} className="space-y-0.5">
                      {title && (
                        <p className="px-3 pt-1 pb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
                          {title}
                        </p>
                      )}
                      {items.map((item) => {
                        const Icon = item.icon;
                        const active = section === item.key;
                        const effectiveBadge = uiDisplayConfig.showBadges
                          ? item.key === 'conversas' && handoffSummary.total > 0
                            ? String(handoffSummary.total)
                            : item.badge
                          : undefined;
                        const effectiveBadgeTone =
                          item.key === 'conversas' && handoffSummary.criticalCount > 0
                            ? 'alert'
                            : item.badgeTone;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            aria-current={active ? 'page' : undefined}
                            onClick={() => {
                              navigateSection(item.key);
                              setMobileMenuOpen(false);
                            }}
                            className={`group w-full min-h-[44px] flex items-center gap-2 px-3 py-2.5 text-sm font-medium border cursor-pointer ${sidebarBtnRadiusClass} ${getButtonAlignClass(
                              uiDisplayConfig.buttonContentAlign,
                              false,
                            )} ${
                              active
                                ? `bg-emerald-50/95 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-200 font-semibold border-emerald-200/80 dark:border-emerald-500/30 ${sidebarActiveShadowClass}`
                                : `text-slate-600 dark:text-slate-300 border-transparent ${sidebarHoverClass}`
                            }`}
                          >
                            <span
                              className={`flex items-center gap-2.5 min-w-0 ${
                                uiDisplayConfig.iconPosition === 'right' ? 'flex-row-reverse' : 'flex-row'
                              }`}
                            >
                              <Icon
                                className={`w-4 h-4 shrink-0 ${
                                  active
                                    ? 'text-[#009966] dark:text-[#00d492]'
                                    : `text-slate-400 group-hover:text-[#009966] dark:group-hover:text-[#00d492] ${sidebarIconMotionClass}`
                                }`}
                              />
                              <span className="truncate">{item.label}</span>
                              {effectiveBadge && uiDisplayConfig.badgePosition === 'inline' && (
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold leading-none ${
                                    effectiveBadgeTone === 'solid'
                                      ? 'bg-[#00bc7d] text-white'
                                      : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  }`}
                                >
                                  {effectiveBadge}
                                </span>
                              )}
                            </span>
                            {effectiveBadge && uiDisplayConfig.badgePosition === 'right' && (
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold leading-none ${
                                  effectiveBadgeTone === 'solid'
                                    ? 'bg-[#00bc7d] text-white'
                                    : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                {effectiveBadge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  );
                };

                return (
                  <>
                    {navGroupOrder.map((groupKey) =>
                      renderMobileGroup(groupKey, sidebarPartition.primaryItems, 'm-core'),
                    )}
                    {sidebarPartition.secondaryCount > 0 && !isSidebarSearching && (
                      <div className="pt-1 border-t border-slate-200/70 dark:border-slate-800/80">
                        <button
                          type="button"
                          data-testid="mobile-sidebar-more-tools-toggle"
                          aria-expanded={sidebarPartition.showSecondary}
                          onClick={toggleSidebarMoreExpanded}
                          className="w-full min-h-[44px] flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                        >
                          <span>
                            {sidebarPartition.showSecondary
                              ? 'Ocultar extras'
                              : `Mais ferramentas (${sidebarPartition.secondaryCount})`}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                              sidebarPartition.showSecondary ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                      </div>
                    )}
                    {sidebarPartition.showSecondary &&
                      navGroupOrder.map((groupKey) =>
                        renderMobileGroup(groupKey, sidebarPartition.secondaryItems, 'm-extra'),
                      )}
                  </>
                );
              })()}
              <SidebarIndexedResults
                query={sidebarSearchQuery}
                filterMode={sidebarFilterMode}
                matchedNavCount={filteredNavItems.length}
                records={sidebarIndexedRecords}
                onSelectRecord={handleSelectSearchRecord}
                onClear={clearSidebarSearch}
              />
            </nav>
            <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between px-1 pb-1">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">{workspaceLabel}</span>
                <MascotDuo size={24} status={state?.whatsappConnected ? 'respondendo' : 'pausado'} />
              </div>
              <ThemeToggleButton variant="sidebar" testId="mobile-sidebar-theme-toggle" />
              {state?.activeTenant && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void handleOpenInstallerModal(state.activeTenant);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  Instalador (.exe Ofuscado)
                </button>
              )}
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void signOut();
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sair ({user.email?.split('@')[0]})
                </button>
              ) : (
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void signInWithGoogle();
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Entrar com Google
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigateSurface('landing');
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg"
              >
                <Globe className="w-3.5 h-3.5" />
                Página de Vendas
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 min-h-0 md:h-dvh md:overflow-hidden flex flex-col">
        {shouldShowTenantInspectionBar({
          surface,
          isSuperAdmin,
          adminAuthorized: Boolean(state?.adminAuthorized),
        }) && (
          <div
            data-testid="superadmin-inspection-banner"
            className="shrink-0 bg-slate-900 text-white border-b border-slate-700 px-3 sm:px-6 py-2 flex items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="truncate">
                <strong className="font-semibold text-emerald-300">Modo inspeção Super Admin</strong>
                {' · '}
                Visualizando tenant <span className="font-mono font-semibold">{workspaceLabel}</span>
              </span>
            </div>
            <button
              type="button"
              data-testid="back-to-superadmin-btn"
              onClick={() => navigateSurface('super_admin')}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1 text-[11px] font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Voltar ao Super Admin
            </button>
          </div>
        )}
        <header className="sticky top-0 z-30 md:relative shrink-0 h-14 md:h-16 bg-white/95 dark:bg-[#0f172a]/95 md:bg-white/95 border-b border-slate-200/90 dark:border-slate-800 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 transition-colors duration-200">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              aria-label="Abrir menu de navegação"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden w-10 h-10 -ml-1.5 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white rounded-lg shrink-0 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 dark:text-slate-400 hidden sm:inline whitespace-nowrap truncate max-w-[220px]">
                {workspaceLabel}
              </span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="text-[15px] sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                {currentNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <SoundNotificationControl prefs={soundPrefs} onChangePrefs={updateSoundPrefs} />
            <ThemeToggleButton variant="header" testId="universal-theme-toggle" />

            {isExtensionMode && (
              <button
                type="button"
                data-testid="exit-extension-mode-btn"
                onClick={() => toggleExtensionMode(false)}
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1.5 text-xs font-semibold text-[#008069] dark:text-[#00A884] cursor-pointer whitespace-nowrap"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Painel amplo</span>
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setChangelogOpen((v) => !v)}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#009966] via-[#00bc7d] to-teal-500 hover:opacity-95 py-1.5 pl-2.5 pr-3.5 text-xs font-semibold text-white shadow-sm transition-opacity cursor-pointer whitespace-nowrap"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/20">
                  <Megaphone className="h-3 w-3 text-white" />
                </span>
                <span>Novidades</span>
                {changelogUnreadCount > 0 && (
                  <span
                    aria-label={`${changelogUnreadCount} novas atualizações`}
                    className="ml-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-white text-[10px] font-bold text-emerald-700 px-1 tabular-nums"
                  >
                    {changelogUnreadCount}
                  </span>
                )}
              </button>
              <ChangelogPopover
                open={changelogOpen}
                isSuperAdmin={isSuperAdmin}
                onClose={() => setChangelogOpen(false)}
                onOpenStudio={() => navigateSurface('super_admin')}
                onLatestSeenChange={(_hasUnread, count) => setChangelogUnreadCount(count)}
              />
            </div>

            <button
              type="button"
              data-testid="header-account-profile-btn"
              onClick={() => setProfileModalOpen(true)}
              title="Abrir perfil geral, empresa e licença"
              className={`hidden xl:flex items-center gap-2 rounded-full py-1 pl-1 pr-2.5 text-xs text-slate-700 dark:text-slate-200 border bg-slate-50/70 dark:bg-slate-800/80 transition-colors cursor-pointer ${
                activeLicenseTone === 'grace'
                  ? 'border-amber-300 dark:border-amber-700/80 hover:bg-amber-50/70 dark:hover:bg-amber-950/30'
                  : activeLicenseTone === 'blocked'
                    ? 'border-red-300 dark:border-red-800 hover:bg-red-50/70 dark:hover:bg-red-950/30'
                    : 'border-slate-200/70 dark:border-slate-700 hover:border-emerald-300 dark:hover:border-emerald-600 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30'
              }`}
            >
              <span className="relative flex h-6 w-6 items-center justify-center rounded-full bg-emerald-50 dark:bg-emerald-500/20 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 ring-1 ring-inset ring-emerald-600/20">
                {ownerInitials}
                {state?.activeTenant && (
                  <span
                    aria-hidden="true"
                    data-testid="header-license-status-dot"
                    className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-1 ring-white dark:ring-slate-900 ${activeLicenseDotClass}`}
                  />
                )}
              </span>
              <span className="max-w-[120px] truncate font-medium text-slate-700 dark:text-slate-200">
                {ownerDisplayName}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setNewLeadOpen(true)}
              className="inline-flex items-center justify-center gap-1 sm:gap-1.5 min-h-[40px] sm:min-h-0 px-2.5 sm:px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="hidden min-[380px]:inline">Novo Lead</span>
            </button>
          </div>
        </header>

        <ProductionGlobalStatusBar isSuperAdmin={isSuperAdmin} />

        {isExtensionMode && (
          <div
            data-testid="extension-mode-shell-bar"
            className="bg-[#008069] dark:bg-[#111B21] border-b border-emerald-800/30 dark:border-[#2A3942] px-2.5 sm:px-4 py-2 text-white flex flex-col gap-1.5"
          >
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-semibold truncate">
                <PanelRight className="w-3.5 h-3.5 text-emerald-200 dark:text-[#00A884] shrink-0" />
                <span className="truncate">
                  {wppExtContext?.active && wppExtContext.contactName
                    ? `WhatsApp Web: ${wppExtContext.contactName}`
                    : 'Modo Extensão WhatsApp Web ativo'}
                </span>
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                {wppExtContext?.active && wppExtContext.contactName && !wppMatchedLeadId && (
                  <button
                    type="button"
                    disabled={creatingWppLead}
                    data-testid="ext-quick-create-lead-btn"
                    onClick={() => void handleQuickCreateLeadFromWhatsApp()}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white text-[#008069] hover:bg-emerald-50 text-[10px] font-bold cursor-pointer disabled:opacity-60"
                  >
                    <Plus className="w-3 h-3" />
                    {creatingWppLead ? 'Criando...' : 'Criar lead'}
                  </button>
                )}
                <span className="shrink-0 font-mono text-[10px] bg-white/15 px-1.5 py-0.5 rounded">
                  MV3
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {(
                [
                  { key: 'conversas' as SectionKey, label: 'Chat' },
                  { key: 'dashboard_ia' as SectionKey, label: 'Dashboard' },
                  { key: 'crm' as SectionKey, label: 'CRM' },
                  { key: 'followup' as SectionKey, label: 'Follow-up' },
                  { key: 'catalogo' as SectionKey, label: 'Catálogo' },
                  { key: 'extensao_web' as SectionKey, label: 'Extensão' },
                ] as const
              ).map((tab) => {
                const active = section === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => navigateSection(tab.key)}
                    className={`shrink-0 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                      active
                        ? 'bg-white text-[#008069] dark:bg-[#00A884] dark:text-[#0B141A]'
                        : 'text-emerald-50 hover:bg-white/15 dark:text-[#AEBAC1] dark:hover:bg-[#202C33]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div
          ref={mainScrollRef}
          data-testid="app-main-scroll"
          className="flex-1 min-h-0 flex flex-col md:overflow-y-auto md:overscroll-contain"
        >
        <main
          className={
            isExtensionMode
              ? 'flex-1 min-h-0 p-2 sm:p-3 max-w-none w-full flex flex-col gap-2 overflow-x-hidden'
              : section === 'conversas'
                ? 'flex-1 min-h-0 p-1.5 sm:p-3 pb-[max(0.375rem,env(safe-area-inset-bottom,0px))] md:pb-3 max-w-none w-full flex flex-col gap-1.5 sm:gap-2 overflow-x-hidden'
                : 'flex-1 p-4 sm:p-6 lg:px-8 lg:py-7 pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:pb-10 max-w-[1440px] 2xl:max-w-[1520px] w-full mx-auto space-y-5 lg:space-y-6'
          }
        >
          <AppErrorBoundary key={section} sectionLabel={section}>
          {/* Welcome banner for newly provisioned tenant */}
          {welcomeTenant && (
            <div className="bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 text-xs">
                <p className="font-semibold text-emerald-900 dark:text-emerald-200">
                  Tenant "{welcomeTenant.companyName}" iniciado com sucesso!
                </p>
                <p className="text-emerald-800 dark:text-emerald-300">
                  Licença:{' '}
                  <span className="font-mono font-semibold">{welcomeTenant.licenseKey}</span> · Serial:{' '}
                  <span className="font-mono font-semibold">
                    {resolveTenantInstallSerial(welcomeTenant)}
                  </span>{' '}
                  · Plano {PLAN_SPECS[welcomeTenant.planId].name}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => navigateSection('integracoes')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
                >
                  Configurar com Google
                </button>
                <button
                  type="button"
                  disabled={downloadingInstaller}
                  onClick={() => void handleDownloadActiveTenantExe(welcomeTenant)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-emerald-900 dark:text-emerald-100 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 rounded-md hover:bg-emerald-100/50 dark:hover:bg-emerald-900/40 cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5" />
                  {downloadingInstaller ? 'Compilando .exe...' : 'Baixar Instalador (.exe)'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void safeCopyToClipboard(
                      `${welcomeTenant.licenseKey} | ${resolveTenantInstallSerial(welcomeTenant)}`,
                    ).then((ok) => {
                      if (!ok) return;
                      setCopiedWelcomeKey(true);
                      setTimeout(() => setCopiedWelcomeKey(false), 1800);
                    });
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-emerald-900 dark:text-emerald-100 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 rounded-md hover:bg-emerald-100/50 dark:hover:bg-emerald-900/40 cursor-pointer"
                >
                  {copiedWelcomeKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedWelcomeKey ? 'Copiado' : 'Copiar licença e serial'}
                </button>
                <button
                  type="button"
                  aria-label="Fechar aviso de boas-vindas"
                  onClick={() => setWelcomeTenant(null)}
                  className="p-1.5 text-emerald-700 dark:text-emerald-300 hover:text-emerald-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Discrete real-time urgent alert banner per tenant */}
          {activeUrgentAlertBanner && (
            <div
              role="alert"
              data-testid="tenant-urgent-alert-banner"
              className={`rounded-lg p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs border ${
                activeUrgentAlertBanner.event.severity === 'critical'
                  ? 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-900/70 text-red-900 dark:text-red-100'
                  : 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-900/70 text-amber-900 dark:text-amber-100'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-semibold">{activeUrgentAlertBanner.event.title}</p>
                  <p className="mt-0.5 opacity-90">{activeUrgentAlertBanner.event.message}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const rule = activeUrgentAlertBanner.event.rule;
                    if (rule === 'sla_breached') setSection('conversas');
                    else if (rule === 'webhook_failed') setSection('webhooks');
                    else if (rule === 'license_expiring') {
                      if (isSuperAdmin) navigateSurface('super_admin');
                      else setSection('faturas');
                    }
                    else setSection('configuracoes');
                    setActiveUrgentAlertBanner(null);
                  }}
                  className={`px-3 min-h-[36px] font-semibold text-white rounded-md whitespace-nowrap cursor-pointer ${
                    activeUrgentAlertBanner.event.severity === 'critical'
                      ? 'bg-red-700 hover:bg-red-800'
                      : 'bg-amber-700 hover:bg-amber-800'
                  }`}
                >
                  Resolver agora
                </button>
                <button
                  type="button"
                  aria-label="Dispensar alerta urgente"
                  onClick={() => setActiveUrgentAlertBanner(null)}
                  className="p-2 rounded-md hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* License alert banner if active tenant is blocked or in grace period */}
          {state && !state.activeLicenseValidation.allowed && (
            <div
              role="alert"
              className={`rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs border ${
                isSuperAdmin
                  ? 'bg-slate-50 dark:bg-slate-900/80 border-slate-300 dark:border-slate-700'
                  : 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-900/70'
              }`}
            >
              <div className={`flex items-start gap-2 ${isSuperAdmin ? 'text-slate-800 dark:text-slate-200' : 'text-red-900 dark:text-red-200'}`}>
                <ShieldAlert className={`w-4 h-4 shrink-0 mt-0.5 ${isSuperAdmin ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`} />
                <div>
                  <p className="font-semibold">
                    {isSuperAdmin
                      ? `Seu acesso Super Admin está liberado · Workspace selecionado (${state.activeTenant.companyName}) está ${state.activeLicenseValidation.effectiveStatus}`
                      : `Licença de ${state.activeTenant.companyName} está ${state.activeLicenseValidation.effectiveStatus}.`}
                  </p>
                  <p className={`mt-0.5 ${isSuperAdmin ? 'text-slate-600 dark:text-slate-400' : 'text-red-800 dark:text-red-300'}`}>
                    {isSuperAdmin
                      ? 'Como Super Admin você não é bloqueado por licenças de clientes. '
                      : ''}
                    {state.activeLicenseValidation.reason}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (isSuperAdmin) navigateSurface('super_admin');
                  else setSection('faturas');
                }}
                className={`px-3.5 py-1.5 font-semibold text-white rounded-md whitespace-nowrap cursor-pointer ${
                  isSuperAdmin ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-red-700 hover:bg-red-800'
                }`}
              >
                {isSuperAdmin ? 'Gerenciar licença' : 'Ver Faturas e Assinatura'}
              </button>
            </div>
          )}

          {/* Amber warning banner when active tenant license is in grace period (carencia) */}
          {state &&
            state.activeLicenseValidation.allowed &&
            activeLicenseTone === 'grace' && (() => {
              const activeSerial = resolveTenantInstallSerial(state.activeTenant);
              const blockIso = computeGraceBlockDeadlineIso(
                state.activeTenant.expiresAt,
                state.activeTenant.graceHours,
              );
              return (
                <div
                  role="alert"
                  data-testid="license-grace-banner"
                  className={`rounded-lg px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs border ${
                    isSuperAdmin
                      ? 'bg-slate-50 dark:bg-slate-900/70 border-amber-300/80 dark:border-amber-800/70'
                      : 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800/80'
                  }`}
                >
                  <div className="flex items-start gap-2.5 text-amber-950 dark:text-amber-100 min-w-0">
                    <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-semibold flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>
                          {isSuperAdmin
                            ? `Acesso Super Admin livre · Workspace ${state.activeTenant.companyName} em carência`
                            : `Licença de ${state.activeTenant.companyName} em carência`}
                        </span>
                        <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 border border-amber-300/80 dark:border-amber-700 text-amber-900 dark:text-amber-200">
                          Serial: {activeSerial}
                        </span>
                      </p>
                      <p className="text-amber-900/90 dark:text-amber-200/90">
                        {isSuperAdmin
                          ? 'Você nunca é bloqueado por esta licença. '
                          : ''}
                        {state.activeLicenseValidation.reason}{' '}
                        <span className="font-mono tabular-nums">
                          Validade: {formatDateTimePtBr(state.activeTenant.expiresAt)}
                          {blockIso ? ` · Bloqueio previsto: ${formatDateTimePtBr(blockIso)}` : ''}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      data-testid="grace-banner-copy-serial-btn"
                      onClick={() => {
                        void safeCopyToClipboard(activeSerial).then((ok) => {
                          if (!ok) return;
                          setCopiedGraceSerial(true);
                          setTimeout(() => setCopiedGraceSerial(false), 1800);
                        });
                      }}
                      className="inline-flex h-8 items-center gap-1.5 px-2.5 rounded-md font-medium text-amber-900 dark:text-amber-100 bg-white/80 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900/60 whitespace-nowrap cursor-pointer"
                    >
                      {copiedGraceSerial ? (
                        <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedGraceSerial ? 'Copiado' : 'Copiar serial'}
                    </button>
                    <button
                      type="button"
                      data-testid="grace-banner-open-profile-btn"
                      onClick={() => setProfileModalOpen(true)}
                      className="inline-flex h-8 items-center gap-1.5 px-3 rounded-md font-semibold text-white bg-amber-700 hover:bg-amber-800 whitespace-nowrap cursor-pointer"
                    >
                      Ver licença e serial
                    </button>
                  </div>
                </div>
              );
            })()}

          {loadError ? (
            <div className="bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 rounded-lg p-6 space-y-3">
              <p className="text-sm font-medium text-red-700 dark:text-red-400">Erro ao carregar dados do servidor</p>
              <p className="text-xs text-slate-600 dark:text-slate-400">{loadError}</p>
              <button
                type="button"
                onClick={() => void reloadState()}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-emerald-600 rounded-lg cursor-pointer"
              >
                Tentar novamente
              </button>
            </div>
          ) : !state ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Carregando painel">
              {[1, 2, 3, 4].map((idx) => (
                <div key={idx} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 h-28 animate-pulse" />
              ))}
            </div>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={section}
                data-section-animated={section}
                initial={
                  effectiveReducedMotion
                    ? false
                    : {
                        opacity: 0,
                        y: getSectionMotionPreset(section).initialY,
                        scale: getSectionMotionPreset(section).initialScale,
                      }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={
                  effectiveReducedMotion
                    ? undefined
                    : {
                        opacity: 0,
                        y: getSectionMotionPreset(section).exitY,
                        transition: { duration: 0.14 * sectionDurationScale, ease: [0.4, 0, 1, 1] },
                      }
                }
                transition={{
                  duration: effectiveReducedMotion
                    ? 0
                    : getSectionMotionPreset(section).durationSec * sectionDurationScale,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className={
                  section === 'dashboard_ia'
                    ? 'section-stage-dashboard w-full min-w-0'
                    : 'section-stage-generic w-full min-w-0'
                }
              >
              {section === 'dashboard_ia' && (
                <DashboardIaView
                  tenantId={state.activeTenant.id}
                  leads={state.leads}
                  invoices={state.invoices}
                  catalogItems={state.catalogItems}
                  platformConfig={state.platformConfig}
                  companyName={workspaceLabel}
                  ownerName={ownerDisplayName}
                  onRefresh={reloadState}
                  onDecideTraining={async (id, payload) => {
                    const res = await decideTrainingQaApi(id, payload);
                    setState(res.state);
                  }}
                  onBulkDecideTraining={async (payload) => {
                    const res = await bulkDecideTrainingQaApi(payload);
                    setState(res.state);
                  }}
                  onToggleTraining={async (id, enabled) => {
                    const res = await toggleTrainingQaApi(id, enabled);
                    setState(res.state);
                  }}
                  onAddTraining={async (payload) => {
                    const res = await addTrainingQaApi(payload);
                    setState(res.state);
                  }}
                  onOpenLeadConversation={(leadId) => {
                    setSelectedLeadId(leadId);
                    navigateSection('conversas');
                  }}
                  onOpenFollowUp={() => navigateSection('followup')}
                  onOpenAgentStudio={() => navigateSection('editor_agente')}
                  onOpenKanban={() => navigateSection('crm')}
                  onOpenInvoices={() => navigateSection('faturas')}
                  onOpenTrainer={() => navigateSection('adestrar_mascote')}
                  stageLabels={state.activeNiche.stageLabels}
                />
              )}

              {section === 'followup' && (
                <FollowUpView
                  tenantId={state.activeTenant.id}
                  leads={state.leads}
                  invoices={state.invoices}
                  catalogItems={state.catalogItems}
                  sessions={state.sessions}
                  companyName={state.activeTenant.companyName}
                  stageLabels={state.activeNiche.stageLabels}
                  categoryLabels={Object.fromEntries(
                    state.activeNiche.categories.map((c) => [c.id, c.label]),
                  )}
                  platformConfig={state.platformConfig}
                  onSendFollowUp={async (payload) => {
                    const res = await sendFollowUpDraftApi(payload);
                    setState(res.state);
                    return { whatsappDelivered: res.whatsappDelivered };
                  }}
                  onSendBulkFollowUp={async (payload) => {
                    const res = await sendBulkFollowUpApi(payload);
                    setState(res.state);
                    return {
                      sentCount: res.sentCount,
                      skippedCount: res.skippedCount,
                      errorCount: res.errorCount,
                      results: res.results,
                    };
                  }}
                  onSaveFollowUpConfig={async (followUp) => {
                    const res = await updatePlatformConfigApi({ followUp });
                    setState(res.state);
                  }}
                  onOpenLeadConversation={(leadId) => {
                    setSelectedLeadId(leadId);
                    setSection('conversas');
                  }}
                />
              )}

              {section === 'campanhas' && (
                <BroadcastCampaignsView
                  activeNiche={state.activeNiche}
                  companyName={state.activeTenant.companyName}
                  leads={state.leads}
                  sessions={state.sessions}
                  whatsappConnected={state.whatsappConnected}
                  campaigns={state.platformConfig.broadcastCampaigns ?? []}
                  defaultTimezone={state.platformConfig.aiRuntime.timezone || 'America/Sao_Paulo'}
                  onCreateCampaign={async (payload) => {
                    const res = await createBroadcastCampaignApi(payload);
                    setState(res.state);
                    return res.campaign;
                  }}
                  onUpdateCampaign={async (campaignId, patch) => {
                    const res = await updateBroadcastCampaignApi(campaignId, patch);
                    setState(res.state);
                    return res.campaign;
                  }}
                  onDispatchCampaign={async (campaignId, force) => {
                    const res = await dispatchBroadcastCampaignApi(campaignId, force);
                    setState(res.state);
                    return res.campaign;
                  }}
                  onDeleteCampaign={async (campaignId) => {
                    const res = await deleteBroadcastCampaignApi(campaignId);
                    setState(res.state);
                  }}
                  onOpenLeadConversation={(leadId) => {
                    setSelectedLeadId(leadId);
                    setSection('conversas');
                  }}
                />
              )}

              {section === 'modelos' && (
                <MessageTemplatesGalleryView
                  activeNiche={state.activeNiche}
                  companyName={state.activeTenant.companyName}
                  leads={state.leads}
                  whatsappConnected={state.whatsappConnected}
                  customTemplates={state.platformConfig.customMessageTemplates ?? []}
                  onSaveCustomTemplates={async (customMessageTemplates) => {
                    const res = await updatePlatformConfigApi({ customMessageTemplates });
                    setState(res.state);
                  }}
                  onGenerateAiTemplate={generateAiMessageTemplateApi}
                  onSendToLead={async (leadId, text) => {
                    const res = await sendLeadMessage(leadId, {
                      text,
                      sender: 'corretor',
                      triggerAi: false,
                      authorName:
                        user?.displayName ||
                        user?.email?.split('@')[0] ||
                        state.activeTenant.ownerName,
                    });
                    setState((prev) =>
                      prev
                        ? {
                            ...prev,
                            leads: prev.leads.map((l) => (l.id === leadId ? res.lead : l)),
                          }
                        : prev,
                    );
                  }}
                  onOpenLeadConversation={(leadId) => {
                    setSelectedLeadId(leadId);
                    setSection('conversas');
                  }}
                />
              )}

              {section === 'adestrar_mascote' && (
                <MascotSalesTrainerView
                  tenantId={state.activeTenant.id}
                  companyName={state.activeTenant.companyName}
                />
              )}

              {section === 'dev_portal' && (
                <DevPortalView
                  tenantId={state.activeTenant.id}
                  companyName={state.activeTenant.companyName}
                  onOpenMarketplace={() => navigateSection('marketplace')}
                />
              )}

              {section === 'marketplace' && (
                <AddonMarketplaceView
                  tenantId={state.activeTenant.id}
                  companyName={state.activeTenant.companyName}
                  isSuperAdmin={isSuperAdmin}
                />
              )}

              {section === 'delivery' && (
                <DeliveryHubView
                  tenantId={state.activeTenant.id}
                  companyName={state.activeTenant.companyName}
                />
              )}

              {section === 'editor_agente' && (
                <AgentStudioView
                  companyName={state.activeTenant.companyName}
                  nicheId={state.activeTenant.nicheId}
                  websiteUrl={state.activeTenant.knowledgeBase?.profile.websiteUrl || ''}
                  instagramHandle={state.activeTenant.knowledgeBase?.profile.socialLinks?.instagram || ''}
                  whatsappConnected={state.whatsappConnected}
                  whatsappQrDataUrl={state.sessions[0]?.qrDataUrl || null}
                  systemPrompt={state.settings.systemPrompt}
                  platformConfig={state.platformConfig}
                  onSavePlatformConfig={async (patch) => {
                    const res = await updatePlatformConfigApi(patch);
                    setState(res.state);
                  }}
                  onQuickCreateAgent={async (payload) => {
                    const res = await quickCreateAgentApi(payload);
                    setState(res.state);
                    return { result: res.result, platformConfig: res.platformConfig };
                  }}
                  onTestAgent={async (payload) => testAgentSandboxApi(payload)}
                  onAutoGenerateTeam={async () => {
                    const res = await autoGenerateAgentTeamApi();
                    setState(res.state);
                  }}
                />
              )}

              {section === 'integracoes' && (
                <IntegrationsHubView
                  tenantId={state.activeTenant.id}
                  companyName={state.activeTenant.companyName}
                  leads={state.leads}
                  invoices={state.invoices}
                  catalogItems={state.catalogItems}
                  platformConfig={state.platformConfig}
                  googleInitialSetup={state.activeTenant.googleInitialSetup}
                  onSaveGoogleSetup={async (record) => {
                    const res = await saveTenantGoogleSetupApi(record);
                    setState(res.state);
                  }}
                  trackingConfig={state.activeTenant.trackingConfig}
                  onSaveTracking={async (payload) => {
                    const res = await saveTenantTrackingApi(payload);
                    setState(res.state);
                    ensureTenantTrackingLoaded(res.tracking, res.state.activeTenant?.id);
                  }}
                  whatsappConnectedCount={state.sessions.filter((s) => s.status === 'conectado').length}
                  whatsappTotalSessions={state.sessions.length}
                  onOpenWhatsApp={() => navigateSection('configuracoes')}
                  onSavePlatformConfig={async (patch) => {
                    const res = await updatePlatformConfigApi(patch);
                    setState(res.state);
                  }}
                  onCreateCalendarEvent={async (payload) => {
                    const res = await createCalendarEventApi(payload);
                    setState(res.state);
                    void dispatchTenantTrackingEvent('Schedule', {
                      source: 'calendar_booking',
                    });
                  }}
                  onSendCalendarReminder={async (eventId) => {
                    const res = await sendCalendarReminderApi(eventId);
                    setState(res.state);
                    return {
                      reminderText: res.reminderText,
                      whatsappDelivered: res.whatsappDelivered,
                    };
                  }}
                  onRotateMcpToken={async () => {
                    const res = await rotateMcpTokenApi();
                    setState(res.state);
                    return { token: res.token };
                  }}
                  onSaveExternalStockConfig={async (payload) => {
                    const res = await saveExternalStockConfigApi(payload);
                    setState(res.state);
                  }}
                  onScanExternalStorefront={async (payload) => {
                    const res = await scanExternalStorefrontApi(payload);
                    setState(res.state);
                    return {
                      items: res.items,
                      methodUsed: res.methodUsed,
                      latencyMs: res.latencyMs,
                      finalUrl: res.finalUrl,
                      warning: res.warning,
                    };
                  }}
                  onLookupExternalStock={async (payload) => {
                    const res = await lookupExternalStockApi(payload);
                    setState(res.state);
                    return res.result;
                  }}
                  onCreateBackorderRequest={async (payload) => {
                    const res = await createBackorderRequestApi(payload);
                    setState(res.state);
                    return res.backorder;
                  }}
                  onDecideBackorderRequest={async (backorderId, payload) => {
                    const res = await decideBackorderRequestApi(backorderId, payload);
                    setState(res.state);
                    return res.backorder;
                  }}
                  onBulkBackordersRequest={async (payload) => {
                    const res = await bulkDecideBackordersApi(payload);
                    setState(res.state);
                    return res.affectedCount;
                  }}
                />
              )}

              {section === 'crm' && (
                <LeadsView
                  activeNiche={state.activeNiche}
                  leads={state.leads}
                  invoices={state.invoices}
                  onOpenNewLeadModal={() => setNewLeadOpen(true)}
                  onSelectConversation={(leadId) => {
                    setSelectedLeadId(leadId);
                    setSection('conversas');
                  }}
                  onStageChange={async (leadId, stage: LeadStage) => {
                    const updated = await updateLead(leadId, { stage });
                    setState((prev) =>
                      prev
                        ? { ...prev, leads: prev.leads.map((l) => (l.id === leadId ? updated : l)) }
                        : prev,
                    );
                  }}
                  onToggleAi={async (leadId, paused) => {
                    const updated = await updateLead(leadId, { aiPaused: paused });
                    setState((prev) =>
                      prev
                        ? { ...prev, leads: prev.leads.map((l) => (l.id === leadId ? updated : l)) }
                        : prev,
                    );
                  }}
                  onUpdateLead={async (leadId, patch) => {
                    const updated = await updateLead(leadId, patch);
                    setState((prev) =>
                      prev
                        ? { ...prev, leads: prev.leads.map((l) => (l.id === leadId ? updated : l)) }
                        : prev,
                    );
                  }}
                  onCreateQuickInvoice={async (payload) => {
                    const created = await createInvoice(payload);
                    setState((prev) =>
                      prev ? { ...prev, invoices: [created, ...prev.invoices] } : prev,
                    );
                  }}
                  onDeleteLead={async (leadId) => {
                    await deleteLead(leadId);
                    setState((prev) =>
                      prev ? { ...prev, leads: prev.leads.filter((l) => l.id !== leadId) } : prev,
                    );
                  }}
                  slaThresholds={getSlaThresholds(state.platformConfig.followUp)}
                  operatorName={user?.displayName || user?.email?.split('@')[0] || state.activeTenant.ownerName}
                  customFields={state.platformConfig.customLeadFields ?? []}
                  leadCollectionRules={state.platformConfig.leadCollectionRules}
                  tenantId={state.activeTenant.id}
                  tenantNicheId={state.activeTenant.nicheId}
                  tenantCompanyName={state.activeTenant.companyName}
                  agents={state.platformConfig.agentTeam}
                  onCreateCustomField={async (payload) => {
                    const res = await createCustomLeadFieldApi(payload);
                    setState(res.state);
                  }}
                  onUpdateCustomField={async (fieldId, patch) => {
                    const res = await updateCustomLeadFieldApi(fieldId, patch);
                    setState(res.state);
                  }}
                  onDeleteCustomField={async (fieldId) => {
                    const res = await deleteCustomLeadFieldApi(fieldId);
                    setState(res.state);
                  }}
                  onSaveLeadCollectionRules={async (rules) => {
                    const res = await updateLeadCollectionRulesApi(rules);
                    setState(res.state);
                  }}
                  onApplyCustomFieldPreset={async (payload) => {
                    const res = await applyCustomLeadFieldPresetApi(payload);
                    setState(res.state);
                    return {
                      presetName: res.presetName,
                      createdCount: res.createdCount,
                      totalCount: res.totalCount,
                    };
                  }}
                  onBulkAction={async (payload) => {
                    const res = await bulkUpdateLeadsApi(payload);
                    setState(res.state);
                    return {
                      updatedCount: res.updatedCount,
                      deletedCount: res.deletedCount,
                      skippedCount: res.skippedCount,
                    };
                  }}
                  onApplyLeadRouting={async (payload) => {
                    const res = await applyLeadRoutingPlanApi(payload);
                    setState(res.state);
                    return {
                      assignedCount: res.assignedCount,
                      skippedCount: res.skippedCount,
                    };
                  }}
                />
              )}

              {section === 'conversas' && (
                <ConversationsView
                  tenantId={state.activeTenant.id}
                  companyName={state.activeTenant.companyName}
                  activeNiche={state.activeNiche}
                  leads={state.leads}
                  invoices={state.invoices}
                  selectedLeadId={selectedLeadId}
                  operatorName={user?.displayName || user?.email?.split('@')[0] || state.activeTenant.ownerName}
                  geminiConfigured={state.geminiConfigured}
                  whatsappConnected={state.whatsappConnected}
                  isWhatsAppBusinessActive={state.isWhatsAppBusinessActive}
                  extensionMode={isExtensionMode}
                  catalogPrioritized={state.catalogConfig.prioritizeBusinessCatalog}
                  catalogItems={state.catalogItems}
                  customFields={state.platformConfig.customLeadFields ?? []}
                  agents={state.platformConfig.agentTeam}
                  onCreateCustomField={async (payload) => {
                    const res = await createCustomLeadFieldApi(payload);
                    setState(res.state);
                  }}
                  onUpdateCustomField={async (fieldId, patch) => {
                    const res = await updateCustomLeadFieldApi(fieldId, patch);
                    setState(res.state);
                  }}
                  onRecordCatalogOffer={async (itemId) => {
                    const res = await recordCatalogItemEventApi(itemId, { type: 'offer' });
                    setState(res.state);
                  }}
                  onSelectLead={setSelectedLeadId}
                  onToggleAi={async (leadId, paused) => {
                    const updated = await updateLead(leadId, { aiPaused: paused });
                    setState((prev) =>
                      prev
                        ? { ...prev, leads: prev.leads.map((l) => (l.id === leadId ? updated : l)) }
                        : prev,
                    );
                  }}
                  onUpdateLead={async (leadId, patch) => {
                    const updated = await updateLead(leadId, patch);
                    setState((prev) =>
                      prev
                        ? { ...prev, leads: prev.leads.map((l) => (l.id === leadId ? updated : l)) }
                        : prev,
                    );
                  }}
                  onRequestCopilot={async (leadId, payload) => {
                    return requestLeadCopilotApi(leadId, payload);
                  }}
                  onCreateAndSendPix={async (payload) => {
                    const created = await createInvoice(payload);
                    const pixLink = `${window.location.origin}/fatura/${created.id}`;
                    const pixText = `Segue sua cobrança PIX (${created.id}) no valor de ${formatBRL(created.amount)} — ${created.description}.\n\nLink da fatura: ${pixLink}\n\nPIX Copia e Cola:\n${created.pixCode}`;
                    const { lead: updated } = await sendLeadMessage(payload.leadId, {
                      text: pixText,
                      sender: 'corretor',
                      triggerAi: false,
                    });
                    setState((prev) =>
                      prev
                        ? {
                            ...prev,
                            invoices: [created, ...prev.invoices],
                            leads: prev.leads.map((l) => (l.id === payload.leadId ? updated : l)),
                          }
                        : prev,
                    );
                  }}
                  onSendMessage={async (leadId, payload) => {
                    const { lead: updated, aiError } = await sendLeadMessage(leadId, payload);
                    setState((prev) =>
                      prev
                        ? { ...prev, leads: prev.leads.map((l) => (l.id === leadId ? updated : l)) }
                        : prev,
                    );
                    return aiError;
                  }}
                  slaThresholds={getSlaThresholds(state.platformConfig.followUp)}
                  onBulkAction={async (payload) => {
                    const res = await bulkUpdateLeadsApi(payload);
                    setState(res.state);
                    return {
                      updatedCount: res.updatedCount,
                      deletedCount: res.deletedCount,
                      skippedCount: res.skippedCount,
                    };
                  }}
                  externalStock={state.platformConfig.externalStock}
                  onLookupExternalStock={async (payload) => {
                    const res = await lookupExternalStockApi(payload);
                    setState(res.state);
                    return res.result;
                  }}
                  onCreateBackorderRequest={async (payload) => {
                    const res = await createBackorderRequestApi(payload);
                    setState(res.state);
                    return res.backorder;
                  }}
                  onDecideBackorderRequest={async (backorderId, payload) => {
                    const res = await decideBackorderRequestApi(backorderId, payload);
                    setState(res.state);
                    return res.backorder;
                  }}
                  whatsappContext={wppExtContext}
                  onSendToWhatsAppWeb={sendTextToWhatsAppWeb}
                  onSaveSuppliers={async (nextSuppliers) => {
                    const cur = state.platformConfig.externalStock;
                    const res = await saveExternalStockConfigApi({
                      enabled: cur?.enabled ?? true,
                      providerType: cur?.providerType ?? 'erp_sync',
                      apiUrl: cur?.apiUrl ?? '',
                      storefrontUrl: cur?.storefrontUrl ?? '',
                      enableAxiosStorefrontFallback:
                        cur?.enableAxiosStorefrontFallback !== false,
                      method: cur?.method ?? 'POST',
                      authType: cur?.authType ?? 'bearer',
                      authHeaderName: cur?.authHeaderName ?? 'X-Stock-API-Key',
                      timeoutMs: cur?.timeoutMs ?? 5000,
                      cacheTtlSec: cur?.cacheTtlSec ?? 60,
                      allowSimilars: cur?.allowSimilars !== false,
                      allowBackorder: cur?.allowBackorder !== false,
                      managerApprovalThresholdBRL:
                        cur?.managerApprovalThresholdBRL ?? 500,
                      supplierName:
                        cur?.supplierName ||
                        `Fornecedor Homologado ${state.activeTenant.companyName}`.slice(0, 80),
                      supplierWebhookUrl: cur?.supplierWebhookUrl ?? '',
                      suppliers: nextSuppliers,
                    });
                    setState(res.state);
                  }}
                />
              )}

              {section === 'catalogo' && (
                <CatalogRankingView
                  isWhatsAppBusinessActive={state.isWhatsAppBusinessActive}
                  businessAccountSource={state.businessAccountSource}
                  businessProfileName={state.businessProfileName}
                  items={state.catalogItems}
                  config={state.catalogConfig}
                  summary={state.catalogSummary}
                  strategies={state.catalogStrategies}
                  onSyncCatalog={async () => {
                    const res = await syncBusinessCatalogApi();
                    setState(res.state);
                    return { message: res.message, liveSynced: res.liveSynced };
                  }}
                  onUpdateConfig={async (patch) => {
                    const res = await updateCatalogConfigApi(patch);
                    setState(res.state);
                  }}
                  onAddItem={async (payload) => {
                    const res = await addCatalogItemApi(payload);
                    setState(res.state);
                  }}
                  onUpdateItem={async (itemId, patch) => {
                    const res = await updateCatalogItemApi(itemId, patch);
                    setState(res.state);
                  }}
                  onDeleteItem={async (itemId) => {
                    const res = await deleteCatalogItemApi(itemId);
                    setState(res.state);
                  }}
                  onRecordEvent={async (itemId, type) => {
                    const res = await recordCatalogItemEventApi(itemId, { type });
                    setState(res.state);
                  }}
                  onBulkAction={async (ids, action) => {
                    const res = await bulkCatalogItemsApi({ ids, action });
                    setState(res.state);
                    return { affectedCount: res.affectedCount, missingIds: res.missingIds };
                  }}
                  onOpenWhatsAppSettings={() => setSection('configuracoes')}
                />
              )}

              {section === 'simulador' && (
                <SimulatorView
                  activeNiche={state.activeNiche}
                  leads={state.leads}
                  whatsappConnected={state.whatsappConnected}
                  onAttachProposal={async (leadId, creditAmount, termMonths, summary) => {
                    const updated = await updateLead(leadId, {
                      creditAmount,
                      termMonths,
                      stage: 'simulacao',
                      proposalNote: summary,
                    });
                    setState((prev) =>
                      prev
                        ? { ...prev, leads: prev.leads.map((l) => (l.id === leadId ? updated : l)) }
                        : prev,
                    );
                  }}
                  onGenerateCard={async (payload) => {
                    const res = await generateSimulationCard(payload);
                    setState((prev) =>
                      prev
                        ? { ...prev, leads: prev.leads.map((l) => (l.id === payload.leadId ? res.lead : l)) }
                        : prev,
                    );
                    return { imageUrl: res.imageUrl, whatsappDelivered: res.whatsappDelivered };
                  }}
                />
              )}

              {section === 'faturas' && (
                <InvoicesView
                  invoices={state.invoices}
                  leads={state.leads}
                  tenantSlug={state.activeTenant.slug}
                  publicBaseUrl={state.settings.publicBaseUrl}
                  pixWebhookConfig={state.pixWebhookConfig}
                  pixWebhookLogs={state.pixWebhookLogs}
                  pixWebhookSummary={state.pixWebhookSummary}
                  pixWebhookProviders={state.pixWebhookProviders}
                  onCreateInvoice={async (payload) => {
                    const created = await createInvoice(payload);
                    setState((prev) =>
                      prev ? { ...prev, invoices: [created, ...prev.invoices] } : prev,
                    );
                    void dispatchTenantTrackingEvent('InitiateCheckout', {
                      source: 'invoice_created',
                      value: created.amount,
                      currency: 'BRL',
                    });
                  }}
                  onUpdateStatus={async (id, status) => {
                    const updated = await updateInvoiceStatus(id, status);
                    setState((prev) =>
                      prev
                        ? { ...prev, invoices: prev.invoices.map((inv) => (inv.id === id ? updated : inv)) }
                        : prev,
                    );
                    if (status === 'pago') {
                      void dispatchTenantTrackingEvent('Purchase', {
                        source: 'invoice_paid',
                        value: updated.amount,
                        currency: 'BRL',
                      });
                    }
                  }}
                  onUpdateInvoice={async (id, patch) => {
                    const updated = await updateInvoiceApi(id, patch);
                    setState((prev) =>
                      prev
                        ? { ...prev, invoices: prev.invoices.map((inv) => (inv.id === id ? updated : inv)) }
                        : prev,
                    );
                  }}
                  onDeleteInvoice={async (id, force) => {
                    await deleteInvoiceApi(id, force);
                    setState((prev) =>
                      prev
                        ? { ...prev, invoices: prev.invoices.filter((inv) => inv.id !== id) }
                        : prev,
                    );
                  }}
                  onRemindInvoice={async (id, force) => {
                    const res = await remindInvoiceApi(id, force);
                    setState(res.state);
                    return { whatsappDelivered: res.whatsappDelivered };
                  }}
                  onBulkInvoiceAction={async (payload) => {
                    const res = await bulkUpdateInvoicesApi(payload);
                    setState(res.state);
                    return {
                      updatedCount: res.updatedCount,
                      remindedCount: res.remindedCount,
                      deletedCount: res.deletedCount,
                      skippedCount: res.skippedCount,
                    };
                  }}
                  onUpdatePixWebhookConfig={async (patch) => {
                    const res = await updatePixWebhookConfigApi(patch);
                    setState(res.state);
                    return { rotatedSecret: res.rotatedSecret };
                  }}
                  onRotatePixWebhookSecret={async () => {
                    const res = await rotatePixWebhookSecretApi();
                    setState(res.state);
                    return res.secret;
                  }}
                  onSimulatePixWebhook={async (payload) => {
                    const res = await simulatePixWebhookApi(payload);
                    setState(res.state);
                    return {
                      ok: res.ok,
                      status: res.status,
                      invoiceId: res.invoiceId,
                      endToEndId: res.endToEndId,
                      reason: res.reason,
                      signedHeaderPreview: res.signedHeaderPreview,
                    };
                  }}
                  onClearPixWebhookLogs={async (mode) => {
                    const res = await clearPixWebhookLogsApi(mode);
                    setState(res.state);
                    return { clearedCount: res.clearedCount };
                  }}
                />
              )}

              {section === 'nichos' && (
                <NichesView
                  niches={state.niches}
                  activeNicheId={state.activeNiche.id}
                  currentCompanyName={state.settings.companyName}
                  onApplyNiche={async (payload) => {
                    const updatedState = await applyNiche(payload);
                    setState(updatedState);
                    setSelectedLeadId(updatedState.leads[0]?.id ?? null);
                  }}
                />
              )}

              {section === 'apps_android' && (
                <TenantApkManagerView
                  activeTenant={state.activeTenant}
                  tenants={state.tenants}
                  isSuperAdmin={isSuperAdmin}
                  licenseValidation={state.activeLicenseValidation}
                  onOpenProfile={() => setProfileModalOpen(true)}
                />
              )}

              {section === 'extensao_web' && (
                <WhatsAppExtensionHubView
                  activeTenant={state.activeTenant}
                  leads={state.leads}
                  isExtensionMode={isExtensionMode}
                  onToggleExtensionMode={toggleExtensionMode}
                  onOpenSection={(target) => navigateSection(target)}
                />
              )}

              {section === 'chaves' && (
                <TenantApiKeysView
                  tenants={state.tenants}
                  activeTenantId={state.activeTenant.id}
                  providers={state.aiProviders}
                  vaultPersistent={state.vaultPersistent}
                  onAddKey={async (tenantId, payload) => {
                    const res = await addTenantAiKeyApi(tenantId, payload);
                    setState(res.state);
                  }}
                  onUpdateKey={async (tenantId, keyId, patch) => {
                    const res = await updateTenantAiKeyApi(tenantId, keyId, patch);
                    setState(res.state);
                  }}
                  onDeleteKey={async (tenantId, keyId) => {
                    const res = await deleteTenantAiKeyApi(tenantId, keyId);
                    setState(res.state);
                  }}
                  onTestKey={async (tenantId, keyId) => {
                    const res = await testTenantAiKeyApi(tenantId, keyId);
                    setState(res.state);
                    return res.result;
                  }}
                  onBulkKeys={async (tenantId, ids, action) => {
                    const res = await bulkTenantAiKeysApi(tenantId, { ids, action });
                    setState(res.state);
                    return { affectedCount: res.affectedCount, missingIds: res.missingIds };
                  }}
                />
              )}

              {section === 'webhooks' && (
                <TenantWebhooksView
                  tenants={state.tenants}
                  activeTenantId={state.activeTenant.id}
                  eventSpecs={state.webhookEvents}
                  presets={state.webhookPresets}
                  vaultPersistent={state.vaultPersistent}
                  onAddWebhook={async (tenantId, payload) => {
                    const res = await addTenantWebhookApi(tenantId, payload);
                    setState(res.state);
                    return { generatedSecretOnce: res.generatedSecretOnce };
                  }}
                  onUpdateWebhook={async (tenantId, webhookId, patch) => {
                    const res = await updateTenantWebhookApi(tenantId, webhookId, patch);
                    setState(res.state);
                    return { rotatedSecretOnce: res.rotatedSecretOnce };
                  }}
                  onDeleteWebhook={async (tenantId, webhookId) => {
                    const res = await deleteTenantWebhookApi(tenantId, webhookId);
                    setState(res.state);
                  }}
                  onTestWebhook={async (tenantId, webhookId, event) => {
                    const res = await testTenantWebhookApi(tenantId, webhookId, event);
                    setState(res.state);
                    return res.delivery;
                  }}
                  onDispatchSingleWebhook={async (tenantId, webhookId, payload) => {
                    const res = await dispatchSingleWebhookEventApi(tenantId, webhookId, payload);
                    setState(res.state);
                    return res.delivery;
                  }}
                  onDispatchBroadcastWebhook={async (tenantId, payload) => {
                    const res = await dispatchTenantWebhookEventApi(tenantId, payload);
                    setState(res.state);
                    return {
                      event: res.event,
                      deliveries: res.deliveries,
                      matchedCount: res.matchedCount,
                      deliveredCount: res.deliveredCount,
                      failedCount: res.failedCount,
                    };
                  }}
                  onRetryDelivery={async (tenantId, webhookId, deliveryId) => {
                    const res = await retryTenantWebhookDeliveryApi(
                      tenantId,
                      webhookId,
                      deliveryId,
                    );
                    setState(res.state);
                    return res.delivery;
                  }}
                  onBulkWebhooks={async (tenantId, ids, action) => {
                    const res = await bulkTenantWebhooksApi(tenantId, { ids, action });
                    setState(res.state);
                    return { affectedCount: res.affectedCount, missingIds: res.missingIds };
                  }}
                  onBulkRetryDeliveries={async (tenantId, deliveryIds) => {
                    const res = await bulkRetryWebhookDeliveriesApi(tenantId, deliveryIds);
                    setState(res.state);
                    return {
                      retriedCount: res.retriedCount,
                      deliveredCount: res.deliveredCount,
                      failedCount: res.failedCount,
                      skippedCount: res.skippedCount,
                    };
                  }}
                />
              )}

              {section === 'configuracoes' && (
                <WhatsAppSettingsView
                  sessions={state.sessions}
                  settings={state.settings}
                  activeTenant={state.activeTenant}
                  whatsappBotMode={state.whatsappBotMode}
                  geminiConfigured={state.geminiConfigured}
                  onSaveBotMode={async (payload) => {
                    const res = await updateWhatsAppBotModeApi(payload);
                    setState(res.state);
                    return res.whatsappBotMode;
                  }}
                  onTestBotCommanderCommand={async (payload) => {
                    const res = await testBotCommanderCommandApi(payload);
                    setState(res.state);
                    return { replyText: res.replyText, logEntry: res.logEntry };
                  }}
                  onDeleteCommanderInstruction={async (index) => {
                    const res = await deleteBotCommanderInstructionApi(index);
                    setState(res.state);
                  }}
                  onCreateSession={async (payload) => {
                    const created = await createSession(payload);
                    setState((prev) =>
                      prev ? { ...prev, sessions: [...prev.sessions, created] } : prev,
                    );
                  }}
                  onUpdateSession={async (id, action, pairingPhone, accountType) => {
                    const updated = await updateSession(id, action, pairingPhone, accountType);
                    setState((prev) =>
                      prev
                        ? { ...prev, sessions: prev.sessions.map((s) => (s.id === id ? updated : s)) }
                        : prev,
                    );
                    if (action === 'set_account_type') {
                      void reloadState();
                    }
                  }}
                  onSaveSettings={async (patch) => {
                    const updated = await saveSettings(patch);
                    setState((prev) => (prev ? { ...prev, settings: updated } : prev));
                  }}
                  onSaveTenantKnowledge={async (tenantId, profile) => {
                    const res = await updateTenantKnowledgeApi(tenantId, profile);
                    setState(res.state);
                  }}
                  onScanTenantKnowledge={async (tenantId, profile) => {
                    const res = await scanTenantKnowledgeApi(tenantId, profile);
                    setState(res.state);
                    return res.knowledgeBase;
                  }}
                  onDeleteTenantKnowledgeSource={async (tenantId, sourceId) => {
                    const res = await deleteTenantKnowledgeSourceApi(tenantId, sourceId);
                    setState(res.state);
                  }}
                  onClearTenantKnowledgeSources={async (tenantId) => {
                    const res = await clearTenantKnowledgeSourcesApi(tenantId);
                    setState(res.state);
                  }}
                  onPreviewTts={async (payload) => previewTtsVoiceApi(payload)}
                  onOpenApiKeys={() => setSection('chaves')}
                  onOpenCatalog={() => setSection('catalogo')}
                  onOpenWebhooks={() => setSection('webhooks')}
                  alertConfig={tenantAlertConfig}
                  onChangeAlertConfig={updateTenantAlertConfig}
                  alertHistory={tenantAlertHistory}
                  onClearAlertHistory={() => setTenantAlertHistory([])}
                  failedWebhooksCount={failedWebhooksCount}
                  onTestAlertWebhook={async (webhookUrl) => {
                    const testPayload = buildUrgentAlertWebhookPayload({
                      tenantId: state.activeTenant.id,
                      tenantName: state.activeTenant.companyName,
                      event: {
                        rule: 'whatsapp_disconnected',
                        severity: 'warning',
                        title: 'Teste de alerta urgente',
                        message: 'Canal de webhook configurado corretamente para este tenant.',
                        dedupeKey: 'test',
                      },
                      alertWhatsappPhone: tenantAlertConfig.channels.whatsappAlertEnabled
                        ? tenantAlertConfig.alertWhatsappPhone
                        : undefined,
                    });
                    return dispatchTenantAlertWebhookApi(state.activeTenant.id, {
                      webhookUrl,
                      payload: testPayload,
                    });
                  }}
                />
              )}

              </motion.div>
            </AnimatePresence>
          )}
          </AppErrorBoundary>
        </main>
        </div>

        {/* Mobile Fixed Bottom Tab Bar (Thumb-Zone Anchor — hidden on Chat and Extension Mode) */}
        {section !== 'conversas' && !isExtensionMode && (
          <nav
            aria-label="Navegação rápida no celular"
            data-testid="mobile-bottom-nav"
            className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white dark:bg-[#0f172a] border-t border-slate-200 dark:border-slate-800 pb-safe shadow-[0_-4px_16px_-6px_rgba(15,23,42,0.12)]"
          >
            <div className="grid grid-cols-5 items-stretch h-[58px]">
              {(
                [
                  { key: 'dashboard_ia' as SectionKey, label: 'Início', icon: LayoutDashboard },
                  { key: 'conversas' as SectionKey, label: 'Chat', icon: MessageSquare },
                  { key: 'crm' as SectionKey, label: 'Funil', icon: Sparkles },
                  { key: 'followup' as SectionKey, label: 'Follow-up', icon: Repeat },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = section === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => navigateSection(tab.key)}
                    className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer transition-colors ${
                      active
                        ? 'text-[#009966] dark:text-[#00d492] font-semibold'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[2.5px] rounded-b-full bg-[#00bc7d]"
                      />
                    )}
                    <Icon className="w-[19px] h-[19px] shrink-0" />
                    <span className="text-[10px] leading-none tracking-tight">{tab.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                aria-label="Abrir mais opções do menu"
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen(true)}
                className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer transition-colors ${
                  mobileMenuOpen
                    ? 'text-[#009966] dark:text-[#00d492] font-semibold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
                }`}
              >
                <Menu className="w-[19px] h-[19px] shrink-0" />
                <span className="text-[10px] leading-none tracking-tight">Mais</span>
              </button>
            </div>
          </nav>
        )}
      </div>

      {state && (
        <NewLeadModal
          open={newLeadOpen}
          activeNiche={state.activeNiche}
          prefill={newLeadPrefill}
          onClose={() => {
            setNewLeadOpen(false);
            setNewLeadPrefill(null);
          }}
          onCreate={async (payload) => {
            const created = await createLead(payload);
            setState((prev) => (prev ? { ...prev, leads: [created, ...prev.leads] } : prev));
            setSelectedLeadId(created.id);
            setNewLeadPrefill(null);
            void dispatchTenantTrackingEvent('Lead', {
              source: 'crm_modal',
              value: created.creditAmount > 0 ? created.creditAmount : undefined,
            });
            setSection('crm');
          }}
        />
      )}

      {installerModalOpen && state?.activeTenant && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4 app-backdrop-enter"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tenant-exe-modal-title"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl max-w-xl w-full p-5 space-y-4 app-modal-enter">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-3">
                <div
                  data-testid="modal-mascot-app-icon"
                  className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-800 border border-emerald-400/50 shadow-sm flex items-center justify-center shrink-0 overflow-hidden"
                  title="Ícone embutido no .exe e na bandeja do Windows"
                >
                  <MascotDuo size={44} />
                </div>
                <div>
                  <h2
                    id="tenant-exe-modal-title"
                    className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-1.5"
                  >
                    <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    Instalador Desktop Windows (.exe com Mascotes)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Janela animada com Verdinho &amp; Laranjinha, conexão WhatsApp local e ícone na bandeja do Windows
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Fechar modal do instalador"
                onClick={() => setInstallerModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Standalone vs Server-Synced Mode Selector */}
            <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Modo de Operação do Executável
                </span>
                <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  {installerStandaloneMode ? 'Sem servidor externo' : 'Conectado ao servidor'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!installerStandaloneMode) {
                      setInstallerStandaloneMode(true);
                      void refreshInstallerModalMeta(state.activeTenant, true);
                    }
                  }}
                  className={`text-left p-2.5 rounded-lg border text-xs transition cursor-pointer ${
                    installerStandaloneMode
                      ? 'bg-emerald-50/90 dark:bg-emerald-950/60 border-emerald-500 text-emerald-950 dark:text-emerald-100'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <p className="font-semibold">Modo 100% Autônomo (Recomendado)</p>
                  <p className="text-[11px] opacity-80 mt-0.5">
                    Banco local JSON, Chat, CRM, IA, Mascote e PIX offline no PC do cliente.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (installerStandaloneMode) {
                      setInstallerStandaloneMode(false);
                      void refreshInstallerModalMeta(state.activeTenant, false);
                    }
                  }}
                  className={`text-left p-2.5 rounded-lg border text-xs transition cursor-pointer ${
                    !installerStandaloneMode
                      ? 'bg-emerald-50/90 dark:bg-emerald-950/60 border-emerald-500 text-emerald-950 dark:text-emerald-100'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <p className="font-semibold">Sincronizar com este Servidor</p>
                  <p className="text-[11px] opacity-80 mt-0.5">
                    Envia telemetria e valida licença contra a URL do seu servidor central.
                  </p>
                </button>
              </div>
            </div>

            {/* Live Windows GUI & Tray Experience Preview */}
            <div className="bg-emerald-50/75 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800/70 rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-[1fr_220px] gap-3.5 items-center">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <p className="text-xs font-semibold text-emerald-950 dark:text-emerald-100">
                    Instalador 100% visual · Zero tela preta de comando
                  </p>
                </div>
                <p className="text-[11px] text-emerald-900/85 dark:text-emerald-200/85 leading-relaxed">
                  Ao abrir o <span className="font-mono font-medium">.exe</span>, uma janela gráfica guiada pelos mascotes prepara tudo sozinha e deixa um ícone nativo ao lado do relógio do Windows com menu de acesso rápido.
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-medium text-emerald-800 dark:text-emerald-300">
                  <span>1. Validar licença</span>
                  <span>→</span>
                  <span>2. Preparar motor</span>
                  <span>→</span>
                  <span>3. Ativar na bandeja</span>
                </div>
              </div>

              {/* Miniature Native Windows Tray Quick-Access Card */}
              <div
                aria-label="Prévia do menu rápido na bandeja do Windows"
                className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm text-[10px]"
              >
                <div className="bg-emerald-700 px-2.5 py-1.5 flex items-center justify-between text-white">
                  <div className="min-w-0">
                    <p className="font-semibold truncate leading-tight">ZapSaaSPro Desktop</p>
                    <p className="text-[9px] text-emerald-100 truncate">Motor ativo · sem console</p>
                  </div>
                  <span className="w-2 h-2 rounded-full bg-emerald-300 shrink-0" />
                </div>
                <div className="p-2 space-y-1 text-slate-700 dark:text-slate-200">
                  <div className="bg-emerald-600 text-white font-semibold rounded px-2 py-1 text-center">
                    Abrir Painel Completo
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    <div className="border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5 text-center truncate">
                      Chat ao Vivo
                    </div>
                    <div className="border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5 text-center truncate">
                      QR Code
                    </div>
                    <div className="border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5 text-center truncate">
                      Catálogo/PIX
                    </div>
                    <div className="border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5 text-center truncate">
                      Reiniciar
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Lock className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                    Serial de Instalação
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const val =
                        installerModalMeta?.installSerial ||
                        resolveTenantInstallSerial(state.activeTenant);
                      void safeCopyToClipboard(val).then((ok) => {
                        if (!ok) return;
                        setCopiedInstallerField('serial');
                        setTimeout(() => setCopiedInstallerField(null), 1600);
                      });
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    {copiedInstallerField === 'serial' ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    {copiedInstallerField === 'serial' ? 'Copiada' : 'Copiar'}
                  </button>
                </div>
                <p
                  data-testid="modal-install-serial"
                  className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums"
                >
                  {installerModalMeta?.installSerial ||
                    resolveTenantInstallSerial(state.activeTenant)}
                </p>
              </div>

              <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <KeyRound className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                    Licença Pré-Configurada
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void safeCopyToClipboard(state.activeTenant.licenseKey).then((ok) => {
                        if (!ok) return;
                        setCopiedInstallerField('license');
                        setTimeout(() => setCopiedInstallerField(null), 1600);
                      });
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    {copiedInstallerField === 'license' ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    {copiedInstallerField === 'license' ? 'Copiada' : 'Copiar'}
                  </button>
                </div>
                <p
                  data-testid="modal-license-key"
                  className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums"
                >
                  {state.activeTenant.licenseKey}
                </p>
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {installerModalMeta?.exeFilename ||
                    `ZapSaaSPro-Setup-${state.activeTenant.slug}.exe`}
                </span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {loadingInstallerModalMeta
                    ? 'Compilando metadados PE32+...'
                    : installerModalMeta
                      ? `${installerModalMeta.architecture} · ${
                          installerModalMeta.exeSizeBytes >= 1024 * 1024
                            ? `${(installerModalMeta.exeSizeBytes / (1024 * 1024)).toFixed(1)} MB`
                            : `${(installerModalMeta.exeSizeBytes / 1024).toFixed(1)} KB`
                        }`
                      : 'Windows x64 (PE32+)'}
                </span>
              </div>
              {installerModalMeta?.offlineComplete && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/80 dark:border-slate-800">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Pacote 100% offline:
                  </span>
                  <span
                    data-testid="modal-exe-offline"
                    className="font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-400"
                  >
                    Node.js {installerModalMeta.bundledNodeVersion || 'v20'} + {installerModalMeta.bundledPackageCount || 0} pacotes embutidos
                  </span>
                </div>
              )}
              {installerModalMeta && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/80 dark:border-slate-800">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Assinatura PE32+:
                  </span>
                  <span
                    data-testid="modal-exe-authenticode"
                    className={`font-mono text-[11px] font-medium ${
                      installerModalMeta.authenticodeSigned
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {installerModalMeta.authenticodeSigned
                      ? `Authenticode PKCS#7 (${installerModalMeta.publisherSubject || 'Assinado'})`
                      : 'VersionInfo + ZSPX SHA-256 (configure certificado EV/OV para SmartScreen)'}
                  </span>
                </div>
              )}
              {installerModalMeta?.sha256 && (
                <div className="flex items-start justify-between gap-2 pt-1 border-t border-slate-200/80 dark:border-slate-800">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">SHA-256:</span>
                  <span
                    data-testid="modal-exe-sha256"
                    className="font-mono text-[10px] leading-tight text-slate-700 dark:text-slate-300 min-w-0 break-all text-right"
                    title={installerModalMeta.sha256}
                  >
                    {installerModalMeta.sha256}
                  </span>
                </div>
              )}
              <ul className="pt-1.5 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                {(installerModalMeta?.obfuscationLayers ?? [
                  'Assistente GUI Windows x64 (.exe) 100% amigável — zero tela preta CMD',
                  'Runtime Node.js e todas as dependências WhatsApp/QR/Pino embarcados dentro do instalador',
                  'Verificação anti-adulteração SHA-256 (manifesto integrity-manifest.json + ZSPX)',
                  'Bloqueio de hardware SHA-256, licença assinada Ed25519 e checksums públicos na release',
                ]).map((layer) => (
                  <li key={layer} className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    <span>{layer}</span>
                  </li>
                ))}
              </ul>
            </div>

            {installerError && (
              <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 rounded-md px-3 py-2">
                {installerError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                data-testid="modal-download-zip-btn"
                disabled={downloadingZip}
                onClick={() => void handleDownloadActiveTenantInstaller(state.activeTenant)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                {downloadingZip ? 'Empacotando .zip...' : 'Pacote .zip (Linux/macOS + .exe)'}
              </button>
              <button
                type="button"
                data-testid="modal-download-exe-btn"
                disabled={downloadingInstaller}
                onClick={() => void handleDownloadActiveTenantExe(state.activeTenant)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                {downloadingInstaller
                  ? 'Compilando .exe...'
                  : 'Baixar Instalador (.exe Ofuscado)'}
              </button>
            </div>
          </div>
        </div>
      )}

      {apkModalOpen && state?.activeTenant && (
        <TenantAndroidApkModal
          tenant={state.activeTenant}
          onClose={() => setApkModalOpen(false)}
        />
      )}

      <AccountProfileModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        user={user}
        isSuperAdmin={isSuperAdmin}
        signingIn={signingIn}
        onSignIn={() => void signInWithGoogle()}
        onSignOut={() => void signOut()}
        activeTenant={state?.activeTenant}
        licenseValidation={state?.activeLicenseValidation}
        workspaceLabel={workspaceLabel}
        nicheName={state?.activeNiche.name || ''}
        ownerDisplayName={ownerDisplayName}
        ownerInitials={ownerInitials}
        whatsappConnected={Boolean(state?.whatsappConnected)}
        activeLeadsCount={state?.leads.length ?? 0}
        onOpenInstaller={(tenant) => void handleOpenInstallerModal(tenant)}
        onOpenApks={() => navigateSection('apps_android')}
        onOpenSettings={() => navigateSection('configuracoes')}
        onOpenBilling={() => navigateSection('faturas')}
        onOpenAdmin={() => navigateSurface('super_admin')}
        onOpenSuperCrm={() => {
          setRequestedAdminTab('super_crm');
          navigateSurface('super_admin');
        }}
        onOpenLead={({ leadId, isCrossTenant, destination = 'crm' }) => {
          if (isCrossTenant && isSuperAdmin) {
            setRequestedAdminTab('super_crm');
            navigateSurface('super_admin');
            return;
          }
          setSelectedLeadId(leadId);
          navigateSection(destination);
        }}
        leads={(state?.leads ?? []).map((l) => ({ id: l.id, name: l.name, phone: l.phone }))}
        onSyncQuickNoteToCrm={async (leadId, noteText) => {
          const res = await syncProfileQuickNoteToCrmApi(leadId, noteText);
          setState(res.state);
          return {
            leadId: res.leadId,
            leadName: res.leadName,
            syncedAt: res.syncedAt,
          };
        }}
        onRenewDays={
          isSuperAdmin && state?.activeTenant
            ? async (days) => {
                const res = await updateTenantLicenseApi(state.activeTenant.id, {
                  renewDays: days,
                  status: 'ativa',
                });
                setState(res.state);
              }
            : undefined
        }
        onUpdateBrand={
          state?.activeTenant
            ? async (brand) => {
                const res = await updateTenantBrandApi(state.activeTenant.id, brand);
                setState(res.state);
              }
            : undefined
        }
      />

      <OfflineIndicator />
    </div>
  );
}
