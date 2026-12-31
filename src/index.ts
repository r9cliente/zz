import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  clampInstaboxAutoStopSeconds,
  normalizeInstaboxShutdownMode,
  validateInstaboxIdentifier,
} from './shared/instabox.js';
import {
  isValidSuperCrmBulkAction,
  isValidSuperCrmStage,
} from './shared/superCrm.js';
import {
  buildLlmsFullTxt,
  buildLlmsTxt,
  buildRobotsTxt,
  buildSitemapXml,
  injectSeoIntoHtml,
  isHtmlPageRouteCandidate,
  sanitizeOriginUrl,
} from './shared/llmDiscovery.js';
import {
  normalizeResetTtlMinutes,
  type PasswordResetChannel,
} from './shared/passwordReset.js';
import {
  completePasswordReset,
  createPasswordResetToken,
  listPasswordResetHistory,
  recordPasswordResetChannel,
  verifyPasswordResetToken,
} from './server/passwordResetStore.js';
import {
  computeCreatorMarketplaceStats,
  type AddonCategory,
  type AddonPricingModel,
} from './shared/addonMarketplace.js';
import {
  cancelTenantAddonSubscription,
  createMarketplaceAddonDraft,
  deleteMarketplaceAddon,
  listAllAddonSubscriptions,
  listAllMarketplaceAddons,
  listCreatorMarketplaceAddons,
  listPublishedMarketplaceAddons,
  listTenantAddonSubscriptions,
  reviewMarketplaceAddon,
  submitMarketplaceAddonForReview,
  subscribeTenantToAddon,
  updateMarketplaceAddonDraft,
  updateTenantAddonConfig,
} from './server/addonMarketplaceStore.js';
import {
  addDeliveryCourier,
  applyDeliveryRuleChatMessage,
  buildDeliveryRoutesManual,
  completeDeliveryRoute,
  createDeliveryOrder,
  dispatchDeliveryRoute,
  getDeliverySnapshot,
  pingDeliveryCourierLocation,
  resetDeliveryRulesToDefault,
  updateDeliveryConfig,
  updateDeliveryCourier,
  updateDeliveryOrderStatus,
} from './server/deliveryStore.js';
import { askDeliverySquad } from './server/deliverySquadService.js';
import {
  isValidSquadAgentId,
  sanitizeSquadQuestion,
} from './shared/deliverySquad.js';
import {
  acceptJobApplication,
  applyToTenantJob,
  completeTenantJob,
  createMutualReview,
  createTenantJob,
  deleteTenantJob,
  getTalentMarketplaceSnapshot,
  upsertFreelancerProfile,
} from './server/talentMarketplaceStore.js';
import {
  acceptShiftWorker,
  applyToPublicShift,
  createShiftRequest,
  getAdminEscrowOverview,
  getPublicFreelanceShifts,
  getTenantFreelanceShiftsSnapshot,
  markShiftCompletedIntoEscrow,
  openShiftDispute,
  resolveShiftDispute,
  runEscrowAutoReleaseSweep,
  updateAdminEscrowConfig,
} from './server/publicFreelanceStore.js';
import {
  isRouteAllowedInLicenseOnlyMode,
} from './shared/licenseTunnel.js';
import { validateRoutingApplyInput } from './shared/leadRouting.js';
import {
  evaluateAffiliateAntiFraud,
  inspectTextContentSafety,
  sanitizeNonceToken,
} from './shared/contentSafety.js';
import {
  blockIpManual,
  getSecurityOverview,
  isIpBlocked,
  listContentReports,
  recordSecurityEvent,
  resolveContentReport,
  submitContentReport,
  unblockIp,
  updateSecurityGuardConfig,
  verifySecurityAuditChain,
  type ReportTargetType,
} from './server/securityGuard.js';
import {
  consumeStepUpProof,
  createStepUpChallenge,
  isValidStepUpAction,
  verifyStepUpChallenge,
} from './server/stepUpGuard.js';
import {
  buildProviderDeployFile,
  isValidDeployProviderId,
  isValidExtendedScriptTarget,
  type ExtendedLicenseScriptTarget,
} from './shared/licenseDeployProviders.js';
import { instaboxLicenseManager } from './server/instaboxLicenseService.js';
import {
  addCompanyLicenseMachine,
  deleteCompanyLicenseMachine,
  getLastLicenseFleetAudit,
  getLicenseTunnelPublicSnapshot,
  getLicenseTunnelRawConfig,
  isNodeTokenRequired,
  isServerRunningInLicenseOnlyMode,
  probeConfiguredLicenseSubdomain,
  recordCompanyMachineHeartbeat,
  rotateLicenseNodeToken,
  runCompleteLicenseFleetAudit,
  updateLicenseTunnelConfig,
  verifyLicenseNodeToken,
} from './server/licenseTunnelStore.js';
import {
  evaluateKillSwitchBlock,
  isOriginAllowedByProductionPolicy,
  shouldBlockRequestForMaintenance,
} from './shared/productionControl.js';
import {
  createSanitizedProductionBackup,
  getProductionControlConfig,
  getProductionControlSnapshot,
  getPublicProductionStatus,
  resetProductionControlDefaults,
  resolveBackupFilePath,
  updateProductionControlConfig,
} from './server/productionControlStore.js';
import {
  buildAdminExportDataset,
  collectAdminDiagnosticsSnapshot,
  executeAdminCleanupTool,
  executeBulkLicenseTool,
  generateCryptographicSecret,
} from './server/adminToolsService.js';
import { validateSelectedTenantBulkInput } from './shared/adminTools.js';
import {
  sanitizeAttachmentFilename,
  validateBillingAmountBRL,
  validateBillingCycleDays,
  validatePartnerPatchInput,
} from './shared/adminSubpanelHardening.js';
import {
  collectGlobalTelemetrySnapshot,
  globalHttpTelemetryTracker,
} from './server/globalTelemetryService.js';
import {
  buildPixCopyPaste,
  calculateConsortiumSimulation,
  clampTtsSpeed,
  formatBRL,
  isValidTtsTone,
  phoneToWhatsAppJid,
  type InvoiceStatus,
  type Lead,
  type LeadStage,
  type TtsVoiceName,
  type TtsVoiceTone,
} from './shared/consortium.js';
import {
  buildMascotVoicePromptBlock,
  resolveAgentVoiceProfile,
  sanitizeMascotVoicePatch,
} from './shared/agentMascots.js';
import { getNichePreset, NICHE_PRESETS } from './shared/niches.js';
import {
  TEMPLATE_CATEGORY_LABELS,
  TEMPLATE_TONE_LABELS,
  validateCustomTemplateInput,
  type TemplateCategory,
  type TemplateTone,
  type WhatsAppMessageTemplate,
} from './shared/messageTemplates.js';
import {
  AI_PROVIDER_SPECS,
  sortKeysForFailover,
  validateCustomProviderUrl,
  validateNewAiKeyInput,
  type AiKeyRole,
} from './shared/aiProviders.js';
import {
  WEBHOOK_EVENT_SPECS,
  WEBHOOK_SYSTEM_PRESETS,
  buildSamplePayloadForEvent,
  isValidWebhookEventName,
  normalizeWebhookEventName,
  validateCustomWebhookDispatchInput,
  validateNewWebhookInput,
  validateWebhookHeaders,
  validateWebhookUrl,
  type WebhookEventName,
  type WebhookSystemPresetId,
} from './shared/webhooks.js';
import {
  generateTenantAwareReply,
  hasAnyAiConfiguredForTenant,
  synthesizeWithTenantOrEnv,
  testTenantAiKey,
  transcribeWithTenantOrEnv,
} from './server/aiRouter.js';
import {
  deleteTenantKeySecret,
  getTenantKeySecret,
  hasPersistentVaultSecret,
  storeTenantKeySecret,
} from './server/keyVault.js';
import {
  applyBackorderDecision,
  buildBackorderWhatsAppMessage,
  buildExternalStockPromptBlock,
  createDefaultExternalStockConfig,
  lookupLocalCatalogWithFallback,
  maskSecretToken,
  matchStorefrontCatalogQuery,
  normalizeExternalStockLookupResponse,
  validateExternalStockConfig,
  type BackorderApprovalRequest,
  type BackorderDecisionAction,
  type ExternalStockConnectorConfig,
} from './shared/externalStockApi.js';
import { sanitizeSuppliersList } from './shared/supplierDirectory.js';
import {
  activateSingleUseTrial,
  extendTrialLicense,
  generatePaidKeyCode,
  getAdminTrialOverview,
  getTrialPublicRecordById,
  getTrialSigningPublicInfo,
  getTrialStorePublicInfo,
  listAllTrialPublicRecords,
  lookupTrialRecordAndCert,
  markInstallationCrmSynced,
  recordInstallationHeartbeat,
  rejectTrialExtensionRequest,
  requestTrialExtension,
  revokeTrialLicense,
  subscribeTrialEvents,
  updateInstallationContact,
  updateTrialLicenseConfig,
  upgradeTrialRecordToPaid,
  verifySignedTrialCertificate,
} from './server/trialLicenseStore.js';
import { extractRawClientIp, resolveInstallationGeo } from './server/trialGeo.js';
import {
  getSafeLicenseServerUrl,
  readSavedTrialCert,
  startTrialSelfHeartbeat,
  writeSavedTrialCert,
} from './server/trialSelfHeartbeat.js';
import {
  buildInstallationCrmNotes,
  buildTrialTelemetryCsv,
  type TrialLicensePublicRecord,
} from './shared/trialLicense.js';
import {
  dispatchSupplierBackorderWebhookViaAxios,
  queryExternalStockViaAxios,
  scanStorefrontWithAxios,
} from './server/storefrontScanner.js';
import {
  ensureMediaDir,
  extensionFromMime,
  MEDIA_DIR,
  renderProposalCardPng,
  saveMediaBuffer,
} from './server/media.js';
import { assertPublicHttpsEndpoint } from './server/networkGuard.js';
import {
  SlidingWindowRateLimiter,
  resolveSafeMediaPath,
} from './shared/securityGuards.js';
import {
  BULK_DEV_ADDON_ACTIONS,
  BULK_DEV_TOKEN_ACTIONS,
  DEV_API_ENDPOINTS,
  buildOpenApiSpecDocument,
  validateBulkDevIds,
  type DevAddonInput,
  type DevEnvironmentMode,
  type DevEnvironmentSettings,
  type DevTokenScope,
} from './shared/devPortal.js';
import {
  bulkDeleteTenantDevTokens,
  bulkMutateTenantDevAddons,
  createTenantDevAddon,
  createTenantDevToken,
  deleteTenantDevAddon,
  deleteTenantDevToken,
  getTenantDevPortalSnapshot,
  rotateTenantDevAddonSecret,
  testTenantDevAddonEndpoint,
  updateTenantDevAddon,
  updateTenantDevSettings,
} from './server/devPortalStore.js';
import {
  addTeamChatMember,
  createOrGetTeamChatChannel,
  deleteTeamChatMessage,
  emitTeamChatNudge,
  getTenantTeamChatSnapshot,
  markTeamChatChannelRead,
  removeTeamChatMember,
  sendTeamChatMessage,
  subscribeTenantTeamChat,
  updateTeamChatMemberStatus,
} from './server/teamChatStore.js';
import {
  validateAddTeamMemberInput,
  validateCreateTeamChannelInput,
  validateMemberStatusInput,
  validateSendTeamMessageInput,
} from './shared/teamChat.js';
import type {
  AgentCreatorProvisionMeta,
  TenantAuthMethod,
  TenantSignupChannel,
} from './shared/adminNotifications.js';
import {
  AFFILIATE_TIERS,
  slugifyAffiliateCode,
  validatePublicAffiliateRegistration,
} from './shared/affiliateProgram.js';
import {
  addServicePartnerFirm,
  createTenantServiceSubscription,
  deleteServicePartnerFirm,
  getAdminServiceModulesSnapshot,
  getTenantServiceOffers,
  setTenantServiceOverride,
  toggleServicePartnerFirm,
  updateServiceModuleConfig,
  updateServiceSubscriptionStatus,
} from './server/serviceModuleStore.js';
import type {
  ServiceFulfillmentMode,
  ServiceModuleId,
} from './shared/serviceModuleExperiments.js';
import {
  activateTenantWorkspace,
  addPartnerAffiliate,
  addTenantAiKey,
  addTenantWebhook,
  applyNicheEnvironment,
  deletePartnerAffiliate,
  deleteTenantAiKey,
  deleteTenantWebhook,
  bulkUpdateSuperCrmLeads,
  createSuperCrmAudience,
  createSuperCrmAdCampaign,
  deleteSuperCrmAdCampaign,
  duplicateSuperCrmAdCampaign,
  listSuperCrmAdCampaigns,
  recordSuperCrmAdCampaignExport,
  updateSuperCrmAdCampaign,
  getUiDisplayConfig,
  resetUiDisplayConfig,
  updateUiDisplayConfig,
  updateActiveTenantGoogleSetup,
  getActiveTenantTracking,
  getActiveTenantGa4DispatchTarget,
  buildActiveTenantGa4MpPayload,
  updateActiveTenantTracking,
  updateTenantTrackingById,
  getTenantRetargetingBlueprintById,
  recordActiveTenantTrackingEvent,
  getSuperCrmTrackingSnapshot,
  createSuperCrmLead,
  deleteSuperCrmAudience,
  deleteSuperCrmLead,
  getSuperCrmIntentDiscovery,
  listSuperCrmLeads,
  tagSuperCrmAudienceLeads,
  updateSuperCrmAudience,
  updateSuperCrmLead,
  dismissSuperAdminNotification,
  getActiveNiche,
  getActiveTenant,
  getPublicGatewayConfigs,
  getSuperAdminNotifications,
  getTenantAiKeys,
  getTenantWebhookDeliveries,
  getTenantWebhooks,
  getTimeStampShort,
  markSuperAdminNotificationsRead,
  notifyStoreChanged,
  persistTenantsState,
  flushTenantsStateSync,
  provisionTenant,
  recordBillingPayment,
  recordGatewayWebhookPing,
  recordTenantTelemetry,
  store,
  subscribeStoreChanges,
  updateCommissionStatus,
  updateGatewayConfig,
  updatePartnerAffiliate,
  updateTenantAiKey,
  updateTenantLicense,
  updateTenantWebhook,
  webhookHeadersVaultKey,
  addTenantCatalogItem,
  deleteTenantCatalogItem,
  getTenantCatalogConfig,
  getTenantCatalogItems,
  getTenantKnowledgeBase,
  getTenantRankedCatalog,
  getWhatsAppBusinessStatus,
  recordCatalogItemOffer,
  recordCatalogItemSale,
  recordCatalogMentionsFromText,
  updateTenantCatalogConfig,
  updateTenantCatalogItem,
  updateTenantBrand,
  updateTenantKnowledgeBase,
  bulkUpdateCommissionStatus,
  clearTenantPixWebhookLogs,
  deleteTenantWorkspaceData,
  getTenantPixWebhookConfig,
  getTenantPixWebhookLogs,
  getTenantPixWebhookSecret,
  getTenantPlatformConfig,
  getTenantMcpSecret,
  getTenantProcessedPixEndToEndIds,
  getTenantWorkspaceData,
  mcpTokenVaultKey,
  pixWebhookVaultKey,
  recordFollowUpSent,
  recordTenantPixWebhookLog,
  resolveTenantByIdentifierStrict,
  rotateTenantMcpToken,
  rotateTenantPixWebhookSecret,
  updateTenantPixWebhookConfig,
  updateTenantPlatformConfig,
  addOrUpdateTrainingQa,
  upsertTenantCalendarEvent,
  upsertTenantBroadcastCampaign,
  deleteTenantBroadcastCampaign,
  webhookVaultKey,
  getSuperAdminDiagnosticsSnapshot,
  updateSuperAdminAiConfig,
  applySuperAdminAudit,
  executeSuperAdminAiAction,
  dismissSuperAdminAiAction,
  runSuperAdminAutopilot,
  getTenantWhatsAppBotMode,
  updateTenantWhatsAppBotMode,
  applyBotCommanderMessage,
  removeCommanderInstruction,
} from './server/store.js';
import {
  buildCommanderInstructionsPromptBlock,
  isValidWhatsAppConnectionMode,
  validateCommanderNumbersInput,
  type BotCommanderNumberInput,
  type WhatsAppBotModeUpdateInput,
} from './shared/whatsappBotMode.js';
import {
  analyzeEcommerceProductPhoto,
  answerSuperAdminExecutiveQuestion,
  generateSuperAdminExecutiveBriefing,
  generateWhatsAppTemplateWithAi,
  hasGeminiKey,
} from './server/gemini.js';
import {
  VISUAL_SEARCH_CATALOG,
  buildVisualSearchOutcome,
  validateVisualSearchPayload,
} from './shared/visualProductMatch.js';
import {
  validateBulkCatalogInput,
  validateCatalogItemPatchInput,
  validateSimulationInput,
} from './shared/catalogSimHardening.js';
import {
  DEFAULT_LEAD_COLLECTION_GLOBAL_RULES,
  MAX_CUSTOM_LEAD_FIELDS,
  TENANT_FIELD_PRESETS,
  applyCustomFieldUpdates,
  buildCustomLeadFieldsPromptBlock,
  extractCustomFieldUpdatesFromAiReply,
  extractCustomFieldValuesHeuristic,
  getCustomFieldsForLead,
  getOverwriteAllowedKeys,
  normalizeAutoFillRule,
  validateCustomLeadFieldInput,
  validateLeadCollectionGlobalRules,
  type CustomLeadField,
} from './shared/customLeadFields.js';
import {
  buildSuperAdminExecutiveContext,
  type SuperAdminAutonomyMode,
  type SuperAdminMandateId,
} from './shared/superAdminAi.js';
import {
  executeVegaCommand,
  formatCommandResultAsText,
  parseVegaCommand,
  resolveCommandForText,
  type VegaCommandExecutionResult,
} from './shared/superAdminCommands.js';
import {
  deleteSiteAnalyticsVisitors,
  getLgpdBannerConfig,
  getSiteAnalyticsSummary,
  ingestSiteAnalyticsEvent,
  resetLgpdBannerConfig,
  resetSiteAnalyticsData,
  subscribeSiteVisitorEvents,
  updateLgpdBannerConfig,
  upsertVisitorSignupDraft,
} from './server/siteAnalyticsStore.js';
import { validateBulkVisitorDeleteInput } from './shared/growthSeoHardening.js';
import {
  activateSiteVersion,
  createAffiliateMasterLicense,
  createVpsBlueprint,
  deleteAffiliateMasterLicense,
  deleteAffiliateSubLicense,
  deleteSiteVersion,
  deleteVpsBlueprint,
  getPublishedSitePayload,
  getStudioOverview,
  getStudioState,
  getVpsBlueprintById,
  getVpsReleaseManifestForNode,
  ingestVpsTelemetryHeartbeat,
  issueAffiliateSubLicense,
  saveOrCreateSiteVersion,
  simulateVpsOtaPull,
  syncGitHubCommitsFromApi,
  triggerFleetOtaRollout,
  triggerGitHubCommitDeploy,
  updateAffiliateMasterLicense,
  updateAffiliateSubLicense,
  updateFleetUpdatePolicy,
  updateGitHubDeployConfig,
  getPublicInstallerChannelPayload,
  updateInstallerChannelConfig,
  updateVpsBlueprintOtaSettings,
} from './server/studioStore.js';
import {
  buildOnlineBootstrapperPs1,
  buildOnlineBootstrapperReadme,
  buildOnlineBootstrapperVbs,
} from './shared/installerChannel.js';
import { isTrustedLicenseServerUrl } from './shared/installerSecurity.js';
import {
  buildVpsSetupScript,
  type VpsMaintenanceWindow,
  type VpsOtaStatus,
  type VpsUpdateChannel,
} from './shared/superAdminStudio.js';
import {
  sanitizeSignupDraftInput,
  type AnalyticsCollectPayload,
} from './shared/siteAnalytics.js';
import {
  filterLeadsForCampaign,
  isCampaignDueForDispatch,
  renderCampaignMessageForLead,
  validateBroadcastCampaignInput,
  type BroadcastCampaign,
  type BroadcastCampaignStatus,
  type BroadcastRecipientLog,
} from './shared/broadcastCampaigns.js';
import {
  canCallerAccessTenant,
  resolveHeartbeatTarget,
  sanitizeHeartbeatTenantResponse,
  sanitizePublicLicenseValidationTenant,
  sanitizeSupabaseConfigForCaller,
} from './shared/tenantSecurity.js';
import { scanTenantBrandSources } from './server/brandScanner.js';
import {
  buildDefaultAgentTeamForNiche,
  simulateAgentSandboxReply,
  validateCronExpression,
  validateExternalToolInput,
  validateFunnelStages,
  type CalendarMeetingRecord,
  type TenantPlatformConfig,
} from './shared/agentPlatform.js';
import {
  buildTenantIntelligencePromptBlock,
  collectCrawlTargetsFromProfile,
  removeKnowledgeSourceAndResynthesize,
  synthesizeTenantOperationalDossier,
  validateTenantCompanyProfile,
  type TenantKnowledgeInput,
} from './shared/tenantKnowledge.js';
import { validateTenantBrandInput } from './shared/tenantBrand.js';
import {
  CATALOG_RANKING_STRATEGIES,
  computeCatalogAnalyticsSummary,
  isSafeCatalogExternalUrl,
  validateNewCatalogItemInput,
} from './shared/catalog.js';
import {
  PIX_WEBHOOK_PROVIDERS,
  buildSamplePixWebhookPayload,
  computePixWebhookSummary,
  evaluatePixReconciliation,
  isValidPixWebhookProvider,
  normalizeInboundPixPayload,
  type PixWebhookProviderId,
} from './shared/pixWebhook.js';
import {
  signPixWebhookPayload,
  verifyInboundPixWebhookAuth,
} from './server/pixWebhookCrypto.js';
import {
  buildFallbackCopilotResult,
  sanitizeLeadTags,
  validateCopilotRequestInput,
} from './shared/inbox.js';
import {
  isLeadLost,
  toggleLeadLostTag,
} from './shared/crm.js';
import {
  appendAgentVersionSnapshots,
  getAgentVersionHistory,
  normalizeScheduleWindow,
  restoreAgentFromSnapshot,
} from './shared/agentVersioningAndSchedule.js';
import { buildAgentPerformanceReport } from './shared/agentPerformanceReport.js';
import {
  DEFAULT_BULK_COOLDOWN_MIN,
  MAX_BULK_FOLLOWUP_IDS,
  MAX_FOLLOWUP_MESSAGE_LEN,
  appendLeadActivity,
  computeTeamOpsMetrics,
  getSlaThresholds,
  isLeadOnFollowUpCooldown,
  isWithinQuietHours,
  normalizePhoneDigits,
  resolveStageFollowUpDraft,
  stripControlChars,
  validateBulkLeadActionInput,
  validateFollowUpConfigPatch,
  validateLeadCreateInput,
  validateLeadPatchInput,
  validateMessagePayload,
} from './shared/teamOps.js';
import {
  buildInvoiceReminderMessage,
  evaluateBroadcastDispatchGuard,
  filterEligibleCampaignLeads,
  formatCurrentLocalDateTime,
  generateUniqueInvoiceId,
  isValidInvoiceStatusValue,
  validateAgentSandboxInput,
  validateBotCommanderTestInput,
  validateBulkInvoiceActionInput,
  validateInvoiceCreateInput,
  validateInvoicePatchInput,
  validateSafeHttpsUrl,
} from './shared/opsHardening.js';
import {
  isValidTrainingDecisionStatus,
  sanitizeStudioText,
  validateBulkStudioIds,
  validateTrainingQaCreateInput,
  type BulkToggleDeleteAction,
  type BulkTrainingAction,
} from './shared/studioHardening.js';
import {
  BULK_INTEGRATION_ACTIONS,
  validateBulkBackorderAction,
  validateBulkIntegrationIds,
  validateBulkWebhookRetryIds,
} from './shared/integrationsHardening.js';
import {
  synthesizeAgentFromCreator,
  validateAgentCreatorInput,
} from './shared/agentCreator.js';
import {
  PLAN_SPECS,
  calculateFleetTelemetrySummary,
  evaluateLicenseStatus,
  resolveTenantInstallSerial,
  validateTenantSignupInput,
  type LicenseStatus,
  type PlanId,
} from './shared/tenants.js';
import {
  evaluateLicenseGateAccess,
  resolveLicenseGatePolicy,
} from './shared/licenseAccessGate.js';
import {
  EXTERNAL_GATEWAY_IDS,
  computeMrrAnalytics,
  evaluateCommissionTransition,
  evaluateTenantQuotaGate,
  isBillingGatewayId,
  isExternalGatewayId,
  isValidWeb3Address,
  validateBulkCommissionActionInput,
  validateNewPartnerInput,
  type BillingGatewayId,
  type CommissionStatus,
  type ExternalGatewayId,
  type PartnerStatus,
  type TransactionStatus,
} from './shared/billing.js';
import {
  buildTenantInstallerFiles,
  type StandaloneTenantSnapshot,
  type SupabasePublicConfig,
} from './shared/tenantInstaller.js';
import { buildCompiledTenantInstallerExe } from './server/windowsPeExeBuilder.js';
import { getBundledNodeModulesArchive } from './server/nodeModulesPacker.js';
import { BUNDLED_NODE_EXPECTED_SHA256 } from './server/windowsNodeRuntimePacker.js';
import {
  buildGoogleAdsApiPayload,
  buildMetaAdsApiPayload,
  sanitizeAdCampaignDraft,
  sanitizeHttpUrl,
  type AdCampaignStatus,
  type AdExportLogEntry,
  type AdPlatform,
} from './shared/adCampaignExport.js';
import {
  createGatewayCheckoutSession,
  verifyBinancePayWebhookSignature,
  verifyHmacSha256WebhookSignature,
  verifyMercadoPagoWebhookSignature,
  verifyStripeWebhookSignature,
} from './server/billing.js';
import { attachAuthMiddleware, requireSuperAdmin } from './server/auth.js';
import { buildZipBuffer } from './server/zipBuilder.js';
import { buildProfileConsolidatedExportFromStore } from './server/profileExportService.js';
import { searchLeadsByDocument } from './shared/leadDocumentSearch.js';
import {
  buildProviderReadmeText,
  getLicenseDeployProviderSpec,
} from './shared/licenseDeployProviders.js';
import {
  ALLOWED_APK_ICON_SIZES,
  MAX_APK_BUILDS_PER_TENANT,
  buildAssetLinksEntries,
  buildTenantAndroidAppMetadata,
  buildTenantApkInstallUrl,
  buildTenantWebManifest,
  computeApkBuildsSummary,
  resolveDefaultTenantApkConfig,
  sanitizeApkSlug,
  validateApkBuildPatchInput,
  validateNewApkBuildInput,
  validateTenantApkConfigPatch,
} from './shared/tenantApk.js';
import {
  buildTenantApkKitZip,
  renderTenantAppIconPng,
  renderTenantInstallQrSvg,
} from './server/tenantApkBundle.js';
import {
  buildExtensionSidePanelUrl,
  createDefaultBrowserExtensionConfig,
  validateBrowserExtensionConfigPatch,
} from './shared/browserExtension.js';
import { buildTenantBrowserExtensionZip } from './server/browserExtensionBundle.js';
import {
  dispatchCustomWebhookEvent,
  dispatchWebhookToEndpoint,
  emitTenantWebhookEvent,
  sendUrgentAlertWebhook,
} from './server/webhookDispatcher.js';
import {
  deleteSuperAdminEnvVar,
  listSuperAdminEnvVars,
  updateSuperAdminEnvVars,
} from './server/envManager.js';
import { getDataStackSnapshot, probeDataStackProvider } from './server/dataStackService.js';
import { isDataStackProviderId } from './shared/dataStackConfig.js';
import {
  createCompressionMiddleware,
  createConcurrencyGuardMiddleware,
  evaluateReadiness,
  getHttpTuningConfig,
  getScaleStatusSnapshot,
  markServerDraining,
} from './server/scaleRuntime.js';
import {
  buildScaleBlueprint,
  isScaleTierId,
  type ScaleBlueprintKind,
} from './shared/scaleArchitecture.js';
import {
  createSupportBonusEntry,
  createSupportCollaborator,
  createSupportGoal,
  createSupportMission,
  deleteSupportCollaborator,
  deleteSupportGoal,
  deleteSupportMission,
  getAdminSupportProgramSnapshot,
  getPublicSupportProgramSnapshot,
  reviewMissionSubmission,
  submitMissionCompletion,
  updateSupportBonusStatus,
  updateSupportCollaborator,
  updateSupportGoal,
  updateSupportMission,
  updateSupportProgramConfig,
} from './server/supportProgramStore.js';
import type { SupportBonusStatus } from './shared/supportProgram.js';
import {
  addSupportTicketMessage,
  assignSupportTicket,
  createSupportTicket,
  getSupportWorkspaceSnapshot,
  setCollaboratorShiftStatus,
  updateSupportTicketStatus,
} from './server/supportTicketsStore.js';
import type { SupportShiftStatus, SupportTicketStatus } from './shared/supportTickets.js';
import { getChangelogFeed } from './server/changelogService.js';
import { whatsappManager } from './server/whatsapp.js';
import {
  buildCloudSyncBundleForSuperAdmin,
  createAlertChannel,
  createAutomationBlueprint,
  deleteAlertChannel,
  deleteAutomationBlueprint,
  deployAutomationBlueprintToTenants,
  evaluateAndDispatchActiveAlerts,
  getAutomationAlertsHubState,
  testAlertChannel,
  testAutomationBlueprint,
  updateAlertChannel,
  updateAlertRule,
  updateAutomationAlertsSettings,
  updateAutomationBlueprint,
} from './server/automationAlertsStore.js';
import {
  addTenantMascotCommand,
  addTenantObjection,
  addTenantTextOrPresetMaterial,
  bulkUpdateTenantMascotCommands,
  bulkUpdateTenantMaterials,
  bulkUpdateTenantObjections,
  clearTenantSparringHistory,
  deleteTenantMascotCommand,
  deleteTenantMaterial,
  deleteTenantObjection,
  getMascotSalesBrainPromptForTenant,
  getTenantMascotBrainWithReadiness,
  ingestTenantUploadedFile,
  ingestTenantWebsiteUrl,
  recordTenantSparringTurn,
  toggleTenantMaterial,
  toggleTenantObjection,
  updateTenantMascotCommand,
  updateTenantMascotProfile,
} from './server/mascotSalesBrainStore.js';
import {
  analyzeSparringConversionSignals,
  buildMascotSalesBrainPromptBlock,
  matchSalesObjections,
  retrieveRelevantKnowledgePassages,
} from './shared/mascotSalesBrain.js';
import {
  isValidGa4MeasurementId,
  sanitizeTrackingEventPayload,
} from './shared/tenantTracking.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const VALID_STAGES: LeadStage[] = ['novo', 'qualificado', 'simulacao', 'proposta', 'fechado'];
const VALID_INVOICE_STATUSES: InvoiceStatus[] = ['pendente', 'pago', 'vencido'];
const VALID_VOICES: TtsVoiceName[] = ['Kore', 'Puck', 'Zephyr', 'Fenrir'];

function isValidStage(value: unknown): value is LeadStage {
  return typeof value === 'string' && VALID_STAGES.includes(value as LeadStage);
}

function isValidInvoiceStatus(value: unknown): value is InvoiceStatus {
  return typeof value === 'string' && VALID_INVOICE_STATUSES.includes(value as InvoiceStatus);
}

function isValidVoice(value: unknown): value is TtsVoiceName {
  return typeof value === 'string' && VALID_VOICES.includes(value as TtsVoiceName);
}

const supabaseRuntimeState: {
  projectUrlOverride: string;
  autoSyncTenants: boolean;
  lastTestedAt?: string;
  lastTestOk?: boolean;
  lastTestMessage?: string;
} = {
  projectUrlOverride: '',
  autoSyncTenants: true,
};

function readSupabaseSchemaSql(): string {
  try {
    const schemaPath = path.join(rootDir, 'supabase', 'schema.sql');
    if (fs.existsSync(schemaPath)) {
      return fs.readFileSync(schemaPath, 'utf-8');
    }
  } catch {
    // ignore missing schema
  }
  return '-- Execute supabase/schema.sql no SQL Editor do Supabase.\n';
}

function getSupabasePublicConfig(): SupabasePublicConfig {
  const projectUrl = (supabaseRuntimeState.projectUrlOverride || process.env.SUPABASE_URL || '').trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || '').trim();
  const serviceRole = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const anonKeyMasked =
    anonKey.length > 10 ? `${anonKey.slice(0, 8)}...${anonKey.slice(-4)}` : anonKey ? 'configurada' : '';
  return {
    projectUrl,
    anonKeyConfigured: Boolean(anonKey),
    serviceRoleConfigured: Boolean(serviceRole),
    anonKeyMasked,
    autoSyncTenants: supabaseRuntimeState.autoSyncTenants,
    rlsEnabled: true,
    ...(supabaseRuntimeState.lastTestedAt ? { lastTestedAt: supabaseRuntimeState.lastTestedAt } : {}),
    ...(typeof supabaseRuntimeState.lastTestOk === 'boolean'
      ? { lastTestOk: supabaseRuntimeState.lastTestOk }
      : {}),
    ...(supabaseRuntimeState.lastTestMessage
      ? { lastTestMessage: supabaseRuntimeState.lastTestMessage }
      : {}),
  };
}

function resolvePublicBaseUrl(req?: Request): string {
  const configured = process.env.SUPER_ADMIN_URL?.trim() || store.settings.publicBaseUrl?.trim();
  if (configured && configured.startsWith('http') && !configured.includes('localhost:3000')) {
    return configured.replace(/\/+$/, '');
  }
  if (req) {
    const proto = (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim() || req.protocol || 'http';
    const host = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim() || req.get('host');
    if (host) return `${proto}://${host}`;
  }
  return configured || 'http://localhost:3000';
}

function buildStatePayload(options?: { isSuperAdmin?: boolean }) {
  const isSuperAdmin = Boolean(options?.isSuperAdmin);
  const activeTenant = getActiveTenant();
  getTenantKnowledgeBase(activeTenant.id);
  const activeTenantAiKeys = getTenantAiKeys(activeTenant.id);
  const visibleTenants = isSuperAdmin ? store.tenants : [activeTenant];
  const bizStatus = getWhatsAppBusinessStatus();
  const rankedCatalog = getTenantRankedCatalog(activeTenant.id);
  const catalogConfig = getTenantCatalogConfig(activeTenant.id);
  const catalogSummary = computeCatalogAnalyticsSummary(rankedCatalog);
  const pixWebhookConfig = getTenantPixWebhookConfig(activeTenant.id);
  const pixWebhookLogs = getTenantPixWebhookLogs(activeTenant.id);
  const pixWebhookSummary = computePixWebhookSummary(pixWebhookLogs);
  const platformConfig = getTenantPlatformConfig(activeTenant.id);
  return {
    leads: store.leads,
    invoices: store.invoices,
    sessions: store.sessions,
    settings: store.settings,
    activeNiche: getActiveNiche(),
    activeTenant,
    whatsappBotMode: getTenantWhatsAppBotMode(activeTenant.id),
    platformConfig,
    activeTenantAiKeys,
    activeLicenseValidation: evaluateLicenseStatus(activeTenant),
    tenants: visibleTenants,
    telemetrySummary: calculateFleetTelemetrySummary(visibleTenants),
    telemetryEvents: isSuperAdmin
      ? store.telemetryEvents
      : store.telemetryEvents.filter((e) => e.tenantId === activeTenant.id).slice(0, 15),
    adminAuthorized: isSuperAdmin,
    mrrAnalytics: isSuperAdmin
      ? computeMrrAnalytics(store.tenants, store.billingTransactions, store.commissions)
      : null,
    billingTransactions: isSuperAdmin ? store.billingTransactions : [],
    gateways: isSuperAdmin ? getPublicGatewayConfigs() : [],
    partners: isSuperAdmin ? store.partners : [],
    commissions: isSuperAdmin ? store.commissions : [],
    superAdminAi: isSuperAdmin ? store.superAdminAi : null,
    superAdminDiagnostics: isSuperAdmin ? getSuperAdminDiagnosticsSnapshot() : null,
    superAdminNotifications: isSuperAdmin ? getSuperAdminNotifications() : [],
    siteAnalyticsSummary: isSuperAdmin ? getSiteAnalyticsSummary() : null,
    lgpdBannerConfig: getLgpdBannerConfig(),
    superAdminStudio: isSuperAdmin ? getStudioState() : null,
    studioOverview: isSuperAdmin ? getStudioOverview() : null,
    supabaseConfig: sanitizeSupabaseConfigForCaller(getSupabasePublicConfig(), isSuperAdmin),
    isWhatsAppBusinessActive: bizStatus.isBusinessAccount,
    businessAccountSource: bizStatus.source,
    businessProfileName: bizStatus.businessProfileName ?? store.settings.companyName,
    catalogItems: rankedCatalog,
    catalogConfig,
    catalogSummary,
    catalogStrategies: CATALOG_RANKING_STRATEGIES,
    pixWebhookConfig,
    pixWebhookLogs,
    pixWebhookSummary,
    pixWebhookProviders: PIX_WEBHOOK_PROVIDERS,
    aiProviders: AI_PROVIDER_SPECS,
    webhookEvents: WEBHOOK_EVENT_SPECS,
    webhookPresets: WEBHOOK_SYSTEM_PRESETS,
    vaultPersistent: hasPersistentVaultSecret(),
    niches: NICHE_PRESETS.map(({ seedLeads, seedInvoices, ...meta }) => ({
      ...meta,
      seedLeadCount: seedLeads.length,
      seedInvoiceCount: seedInvoices.length,
    })),
    geminiConfigured: hasAnyAiConfiguredForTenant(activeTenantAiKeys),
    whatsappConnected: whatsappManager.hasConnectedSession(),
  };
}

export async function createApp() {
  await ensureMediaDir();
  const app = express();
  app.disable('x-powered-by');
  const httpTuning = getHttpTuningConfig();
  app.set('trust proxy', httpTuning.trustProxyHops);

  // Production HTTP security headers + strict exact-origin CORS policy (iframe-compatible for AI Studio preview)
  app.use((req: Request, res: Response, next: NextFunction) => {
    const prodCfg = getProductionControlConfig();
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
    res.setHeader('X-Release-Tag', prodCfg.releaseTag);

    const allowedOrigin = isOriginAllowedByProductionPolicy(
      typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
      prodCfg,
    );
    if (allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-License-Node-Token');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }

    const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
      .split(',')[0]
      ?.trim()
      .toLowerCase();
    if (prodCfg.enforceHttpsHsts && (req.secure || forwardedProto === 'https')) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    // Lightweight HTTP API telemetry hook (records status & latency only; zero body/secret logging)
    if (req.path.startsWith('/api/')) {
      const startedAt = process.hrtime.bigint();
      res.on('finish', () => {
        const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
        globalHttpTelemetryTracker.record({
          route: req.path,
          statusCode: res.statusCode,
          durationMs,
        });
      });
    }

    next();
  });

  // High-concurrency protection (overload shedding) + HTTP Brotli/Gzip compression
  app.use(createConcurrencyGuardMiddleware());
  app.use(createCompressionMiddleware());

  const createRateLimitMiddleware = (
    limiter: SlidingWindowRateLimiter,
    label: string,
  ) => {
    return (req: Request, res: Response, next: NextFunction) => {
      const clientKey = req.ip || req.socket.remoteAddress || 'unknown';
      const result = limiter.check(clientKey);
      res.setHeader('X-RateLimit-Limit', String(result.limit));
      res.setHeader('X-RateLimit-Remaining', String(result.remaining));
      if (!result.allowed) {
        res.setHeader('Retry-After', String(result.retryAfterSec));
        res.status(429).json({
          error: `Muitas requisições em ${label}. Aguarde ${result.retryAfterSec}s e tente novamente.`,
        });
        return;
      }
      next();
    };
  };

  const visualSearchLimiter = new SlidingWindowRateLimiter({ maxRequests: 20, windowMs: 60_000 });
  const tenantProvisionLimiter = new SlidingWindowRateLimiter({ maxRequests: 10, windowMs: 10 * 60_000 });
  const analyticsCollectLimiter = new SlidingWindowRateLimiter({ maxRequests: 120, windowMs: 60_000 });
  const analyticsAdminBulkLimiter = new SlidingWindowRateLimiter({ maxRequests: 20, windowMs: 60_000 });
  const licenseValidateLimiter = new SlidingWindowRateLimiter({ maxRequests: 40, windowMs: 60_000 });
  const mcpRpcLimiter = new SlidingWindowRateLimiter({ maxRequests: 60, windowMs: 60_000 });
  const externalStockLookupLimiter = new SlidingWindowRateLimiter({
    maxRequests: 30,
    windowMs: 60_000,
  });

  app.use('/api/ecommerce/visual-search', createRateLimitMiddleware(visualSearchLimiter, 'busca visual'));
  app.use('/api/tenants/provision', createRateLimitMiddleware(tenantProvisionLimiter, 'cadastro de tenant'));
  app.use('/api/analytics/collect', createRateLimitMiddleware(analyticsCollectLimiter, 'telemetria'));
  app.use(
    '/api/admin/analytics/visitors/bulk-delete',
    createRateLimitMiddleware(analyticsAdminBulkLimiter, 'remoção em lote de visitantes'),
  );
  app.use('/api/licenses/validate', createRateLimitMiddleware(licenseValidateLimiter, 'validação de licença'));
  app.use('/api/license-node/heartbeat', createRateLimitMiddleware(licenseValidateLimiter, 'heartbeat do nó de licenças'));
  app.use('/api/mcp/rpc', createRateLimitMiddleware(mcpRpcLimiter, 'MCP RPC'));
  app.use(
    '/api/integrations/external-stock/lookup',
    createRateLimitMiddleware(externalStockLookupLimiter, 'consulta de estoque externo'),
  );
  app.use(
    '/api/integrations/external-stock/scan-storefront',
    createRateLimitMiddleware(externalStockLookupLimiter, 'varredura de loja virtual'),
  );

  const captureRawBody = (req: Request, _res: Response, buf: Buffer) => {
    req.rawBody = buf;
  };
  const largeJsonParser = express.json({ limit: '25mb', verify: captureRawBody });
  app.use(
    [
      '/api/ecommerce/visual-search',
      '/api/mascot-brain/materials/file',
      '/api/leads/:id/messages',
      '/api/dev-portal/addons',
      '/api/dev/marketplace/addons',
      '/api/catalog/items',
      '/api/settings',
    ],
    largeJsonParser,
  );
  app.use(express.json({ limit: '2mb', verify: captureRawBody }));
  app.use(attachAuthMiddleware);

  // Automatic & manual IP blocklist guard (never locks out authenticated Super Admin)
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (!req.path.startsWith('/api/') || req.authUser?.isSuperAdmin) {
      next();
      return;
    }
    if (req.path === '/api/health' || req.path === '/api/license-node/health') {
      next();
      return;
    }
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const blocked = isIpBlocked(clientIp);
    if (blocked) {
      res.status(403).json({
        error: 'Acesso temporariamente bloqueado por política de segurança.',
      });
      return;
    }
    next();
  });

  // Strict License-Only Node isolation: when LICENSE_ONLY_MODE=true (company machine / Cloudflare Tunnel),
  // block all SaaS, CRM, WhatsApp, AI, and Admin UI routes so ONLY license validation & health respond.
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (!isServerRunningInLicenseOnlyMode()) {
      next();
      return;
    }
    if (isRouteAllowedInLicenseOnlyMode(req.method, req.path)) {
      next();
      return;
    }
    res.status(403).json({
      error: 'Servidor operando em modo exclusivo de apuração de licenças (LICENSE_ONLY_MODE).',
      allowedEndpoints: ['/api/license-node/health', '/api/licenses/validate'],
    });
  });

  // Live Production Runtime Control: Dynamic global API rate limit, Maintenance Mode, and Subsystem Kill-Switches
  let dynamicGlobalApiLimiter = new SlidingWindowRateLimiter({
    maxRequests: getProductionControlConfig().apiRateLimitPerMinute,
    windowMs: 60_000,
  });
  let dynamicGlobalApiLimitValue = getProductionControlConfig().apiRateLimitPerMinute;

  app.use((req: Request, res: Response, next: NextFunction) => {
    const prodCfg = getProductionControlConfig();
    const isSuperAdmin = Boolean(req.authUser?.isSuperAdmin);

    // 1. Dynamic global API rate limit (skip Super Admin & health probes)
    if (
      req.path.startsWith('/api/') &&
      !isSuperAdmin &&
      req.path !== '/api/health' &&
      req.path !== '/api/production/status' &&
      req.path !== '/api/license-node/health'
    ) {
      if (prodCfg.apiRateLimitPerMinute !== dynamicGlobalApiLimitValue) {
        dynamicGlobalApiLimitValue = prodCfg.apiRateLimitPerMinute;
        dynamicGlobalApiLimiter = new SlidingWindowRateLimiter({
          maxRequests: dynamicGlobalApiLimitValue,
          windowMs: 60_000,
        });
      }
      const clientKey = req.ip || req.socket.remoteAddress || 'unknown';
      const rl = dynamicGlobalApiLimiter.check(clientKey);
      if (!rl.allowed) {
        res.setHeader('Retry-After', String(rl.retryAfterSec));
        res.status(429).json({
          error: `Limite global da API atingido (${rl.limit} req/min). Tente novamente em ${rl.retryAfterSec}s.`,
        });
        return;
      }
    }

    // 2. Maintenance Mode enforcement (never locks out Super Admin, auth, health, or license checks)
    if (shouldBlockRequestForMaintenance(req.path, prodCfg, isSuperAdmin)) {
      res.setHeader('Retry-After', '120');
      res.status(503).json({
        error: prodCfg.maintenanceMessage,
        maintenanceMode: true,
        maintenanceTitle: prodCfg.maintenanceTitle,
        maintenanceEta: prodCfg.maintenanceEta || null,
      });
      return;
    }

    // 3. Subsystem kill-switches enforcement
    const killBlock = evaluateKillSwitchBlock(req.method, req.path, prodCfg, isSuperAdmin);
    if (killBlock) {
      res.status(503).json({
        error: killBlock.message,
        pausedSubsystem: killBlock.subsystem,
      });
      return;
    }

    next();
  });

  // 4. Strict License Access Gate middleware:
  // Blocks protected /api/* routes with HTTP 402 unless the caller holds a valid, active license
  // (or is a cryptographically verified Super Admin). In production or when LICENSE_REQUIRED=true,
  // only active PAID licenses pass by default (unless LICENSE_ALLOW_TRIAL / LICENSE_ALLOW_GRACE=true).
  const safeLicenseKeyMatches = (provided: string, expected: string): boolean => {
    const a = crypto.createHash('sha256').update(provided.trim()).digest();
    const b = crypto.createHash('sha256').update(expected.trim()).digest();
    return crypto.timingSafeEqual(a, b);
  };

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (!req.path.startsWith('/api/')) {
      next();
      return;
    }
    const policy = resolveLicenseGatePolicy(process.env);
    const isSuperAdmin = Boolean(req.authUser?.isSuperAdmin);
    const rawHeaderKey = req.headers['x-license-key'];
    const providedLicenseKey =
      typeof rawHeaderKey === 'string' && rawHeaderKey.trim().length > 0
        ? rawHeaderKey.trim()
        : '';

    let matchedTenantValidation = null;
    if (providedLicenseKey) {
      const matched = store.tenants.find(
        (t) => t.licenseKey && safeLicenseKeyMatches(providedLicenseKey, t.licenseKey),
      );
      matchedTenantValidation = matched ? evaluateLicenseStatus(matched) : null;
    }

    let activeTenantValidation = null;
    if (!providedLicenseKey && !isSuperAdmin) {
      if (req.authUser?.email && req.authUser.emailVerified) {
        const emailLower = req.authUser.email.toLowerCase();
        const ownedTenants = store.tenants.filter(
          (t) => t.ownerEmail.toLowerCase() === emailLower,
        );
        if (ownedTenants.length > 0) {
          const evaluations = ownedTenants.map((t) => evaluateLicenseStatus(t));
          activeTenantValidation =
            evaluations.find((ev) => ev.effectiveStatus === 'ativa') ??
            evaluations.find((ev) => ev.allowed) ??
            evaluations[0];
        }
      } else if (!policy.strictMode) {
        const active = store.tenants.find((t) => t.id === store.activeTenantId) ?? null;
        activeTenantValidation = active ? evaluateLicenseStatus(active) : null;
      }
    }

    const decision = evaluateLicenseGateAccess({
      pathname: req.path,
      method: req.method,
      isSuperAdmin,
      licenseKeyProvided: Boolean(providedLicenseKey),
      matchedTenantValidation,
      activeTenantValidation,
      policy,
    });

    if (!decision.allowed) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(decision.statusCode).json({
        error: decision.reason,
        code: decision.code,
        effectiveStatus: decision.effectiveStatus,
        paymentRequired: true,
        strictMode: policy.strictMode,
      });
      return;
    }

    next();
  });

  function assertTenantAccess(req: Request, res: Response, tenantId: string | undefined): boolean {
    const enforceExplicitAuth = process.env.ENFORCE_TENANT_AUTH === 'true';
    const targetTenant = tenantId ? store.tenants.find((t) => t.id === tenantId) : undefined;
    const allowed = canCallerAccessTenant({
      isSuperAdmin: Boolean(req.authUser?.isSuperAdmin),
      activeTenantId: store.activeTenantId,
      targetTenantId: tenantId,
      callerEmail: req.authUser?.email ?? null,
      callerEmailVerified: Boolean(req.authUser?.emailVerified),
      targetOwnerEmail: targetTenant?.ownerEmail ?? null,
      enforceExplicitAuth,
    });
    if (!allowed) {
      if (enforceExplicitAuth && !req.authUser) {
        res.status(401).json({
          error: 'Autenticação necessária para acessar ou alterar recursos deste tenant.',
        });
        return false;
      }
      res.status(403).json({
        error: 'Sem permissão para acessar ou alterar recursos de outro tenant.',
      });
      return false;
    }
    return true;
  }

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'whatsapp-ai-saas',
      engine: 'baileys',
      activeNiche: store.settings.activeNicheId,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      geminiConfigured: hasAnyAiConfiguredForTenant(getTenantAiKeys(store.activeTenantId)),
      whatsappConnected: whatsappManager.hasConnectedSession(),
    });
  });

  app.get('/api/ready', (_req: Request, res: Response) => {
    const readiness = evaluateReadiness();
    res.status(readiness.ready ? 200 : 503).json(readiness);
  });

  app.post('/api/ecommerce/visual-search', async (req: Request, res: Response) => {
    const check = validateVisualSearchPayload(req.body);
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }

    if (!hasGeminiKey()) {
      res.status(503).json({
        error:
          'Serviço de Visão IA indisponível no servidor (chave GEMINI_API_KEY não configurada). Você ainda pode testar os cenários prontos abaixo ou configurar a chave no ambiente.',
      });
      return;
    }

    try {
      const { extracted, modelUsed } = await analyzeEcommerceProductPhoto(check.data);
      const outcome = buildVisualSearchOutcome(
        extracted,
        { supplierQuoteStatus: 'pending', managerApprovalStatus: 'pending' },
        VISUAL_SEARCH_CATALOG,
      );
      res.json({
        ok: true,
        analyzedWithGemini: true,
        modelUsed,
        extracted,
        outcome,
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Erro ao analisar a foto do produto com a IA.';
      res.status(502).json({
        error: `Falha na análise visual da foto: ${message}`,
      });
    }
  });

  app.get('/api/state', (req: Request, res: Response) => {
    res.json(buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }));
  });

  app.post('/api/profile/export-xlsx', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'profile_export_xlsx', 20, 60_000)) {
      res.status(429).json({
        error: 'Muitas exportações seguidas. Aguarde alguns segundos e tente novamente.',
      });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const isSuperAdmin = Boolean(req.authUser?.isSuperAdmin);
    const ownerDisplayName =
      typeof body.ownerDisplayName === 'string'
        ? body.ownerDisplayName.trim().slice(0, 120)
        : undefined;
    const ownerEmail = req.authUser?.email
      ? req.authUser.email
      : typeof body.ownerEmail === 'string'
        ? body.ownerEmail.trim().slice(0, 160)
        : undefined;
    const built = buildProfileConsolidatedExportFromStore({
      isSuperAdmin,
      ownerDisplayName,
      ownerEmail,
      whatsappConnected: whatsappManager.hasConnectedSession(),
      rawQuickNotes: body.quickNotes,
    });
    res.setHeader('Content-Type', built.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${built.filename}"`);
    res.setHeader('X-Export-Sheets', String(built.sheetNames.length));
    res.setHeader('Cache-Control', 'no-store');
    res.send(built.buffer);
  });

  app.get('/api/profile/leads/search-document', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'profile_doc_search', 60, 60_000)) {
      res.status(429).json({
        error: 'Muitas buscas seguidas. Aguarde alguns segundos e tente novamente.',
      });
      return;
    }
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.slice(0, 40) : '';
    const isSuperAdmin = Boolean(req.authUser?.isSuperAdmin);
    if (isSuperAdmin) {
      const superCrm = listSuperCrmLeads();
      const result = searchLeadsByDocument(
        superCrm.leads.map((entry) => ({
          tenantId: entry.tenantId,
          tenantName: entry.tenantName,
          tenantSlug: entry.tenantSlug,
          nicheName: entry.nicheName,
          planId: entry.tenantPlanId,
          licenseStatus: entry.tenantLicenseStatus,
          lead: entry.lead,
        })),
        rawQuery,
        { scope: 'all_tenants', limit: 25 },
      );
      res.json(result);
      return;
    }

    const activeTenant = getActiveTenant();
    const activeNiche = getActiveNiche();
    const result = searchLeadsByDocument(
      store.leads.map((lead) => ({
        tenantId: activeTenant.id,
        tenantName: activeTenant.companyName,
        tenantSlug: activeTenant.slug,
        nicheName: activeNiche.name,
        planId: activeTenant.planId,
        licenseStatus: evaluateLicenseStatus(activeTenant).effectiveStatus,
        lead,
      })),
      rawQuery,
      { scope: 'active_tenant', limit: 20 },
    );
    res.json(result);
  });

  app.post('/api/profile/quick-notes/sync-crm', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const leadId = typeof body.leadId === 'string' ? body.leadId.trim() : '';
    const noteText =
      typeof body.noteText === 'string'
        ? stripControlChars(body.noteText).trim().slice(0, 400)
        : '';
    if (!leadId || !noteText) {
      res.status(400).json({ error: 'Selecione um lead e informe o texto da nota.' });
      return;
    }
    const lead = store.leads.find((l) => l.id === leadId);
    if (!lead) {
      res.status(404).json({ error: 'Lead não encontrado neste workspace.' });
      return;
    }
    const actor = resolveActorName(req);
    const stamp = new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date());
    const formattedLine = `[Nota rápida · ${stamp}] ${noteText}`;
    const existingNotes = (lead.notes || '').trim();
    lead.notes = existingNotes ? `${existingNotes}\n${formattedLine}` : formattedLine;
    appendLeadActivity(lead, {
      action: 'updated',
      summary: `Nota rápida sincronizada do perfil: "${noteText.slice(0, 90)}"`,
      actor,
    });
    notifyStoreChanged();
    res.json({
      ok: true,
      leadId: lead.id,
      leadName: lead.name,
      syncedAt: new Date().toISOString(),
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  app.get('/api/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendState = () => {
      res.write(`data: ${JSON.stringify(buildStatePayload())}\n\n`);
    };

    sendState();
    const unsubscribe = subscribeStoreChanges(sendState);
    const keepAlive = setInterval(() => {
      res.write(': keepalive\n\n');
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      unsubscribe();
    });
  });

  app.post('/api/niche/apply', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'niche-apply', 15, 60_000)) {
      res.status(429).json({ error: 'Muitas trocas de ambiente seguidas. Aguarde um instante.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const nicheId = typeof body.nicheId === 'string' ? body.nicheId.trim().slice(0, 80) : '';
    if (!nicheId) {
      res.status(400).json({ error: 'Informe o nicho que deseja ativar.' });
      return;
    }
    const loadDemoData = body.loadDemoData !== false;
    const companyName =
      typeof body.companyName === 'string' && body.companyName.trim()
        ? body.companyName.trim().slice(0, 120)
        : undefined;
    applyNicheEnvironment(nicheId, { loadDemoData, companyName });
    res.json(buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }));
  });

  app.get('/api/media/:filename', (req: Request, res: Response) => {
    const rawParam = Array.isArray(req.params.filename)
      ? req.params.filename[0]
      : req.params.filename;
    const resolved = resolveSafeMediaPath(MEDIA_DIR, rawParam);
    if (!resolved.ok) {
      res.status(400).json({ error: resolved.error });
      return;
    }
    try {
      const stat = fs.statSync(resolved.filePath);
      if (!stat.isFile()) {
        res.status(404).json({ error: 'Mídia não encontrada.' });
        return;
      }
    } catch {
      res.status(404).json({ error: 'Mídia não encontrada.' });
      return;
    }
    res.setHeader('Content-Disposition', `inline; filename="${resolved.filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(resolved.filePath);
  });

  const opsRateBuckets = new Map<string, { count: number; resetAtMs: number }>();
  function checkOpsRateLimit(req: Request, bucket: string, maxRequests: number, windowMs: number): boolean {
    const key = `${bucket}:${req.authUser?.uid || req.ip || 'anon'}`;
    const now = Date.now();
    const current = opsRateBuckets.get(key);
    if (!current || current.resetAtMs <= now) {
      opsRateBuckets.set(key, { count: 1, resetAtMs: now + windowMs });
      if (opsRateBuckets.size > 500) {
        for (const [k, v] of opsRateBuckets) {
          if (v.resetAtMs <= now) opsRateBuckets.delete(k);
        }
      }
      return true;
    }
    if (current.count >= maxRequests) return false;
    current.count += 1;
    return true;
  }

  function resolveActorName(req: Request): string {
    if (req.authUser?.name?.trim()) return req.authUser.name.trim().slice(0, 60);
    if (req.authUser?.email?.trim()) return req.authUser.email.split('@')[0].slice(0, 60);
    return 'Equipe';
  }

  app.get('/api/crm/team-metrics', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'team_metrics', 60, 60_000)) {
      res.status(429).json({ error: 'Muitas consultas de métricas seguidas. Aguarde alguns segundos.' });
      return;
    }
    const cfg = getTenantPlatformConfig(store.activeTenantId);
    const thresholds = getSlaThresholds(cfg.followUp);
    const metrics = computeTeamOpsMetrics(
      store.leads,
      store.invoices,
      cfg.followUp.history,
      thresholds,
    );
    res.json(metrics);
  });

  app.get('/api/leads/:id/activity', (req: Request, res: Response) => {
    const lead = store.leads.find((l) => l.id === req.params.id);
    if (!lead) {
      res.status(404).json({ error: 'Lead não encontrado.' });
      return;
    }
    res.json({
      leadId: lead.id,
      activityLog: Array.isArray(lead.activityLog) ? lead.activityLog : [],
    });
  });

  // ===== Internal Collaborator Chat (Tenant-Scoped + Live SSE) =====
  app.get('/api/team-chat', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'team_chat_read', 120, 60_000)) {
      res.status(429).json({ error: 'Muitas consultas ao chat interno. Aguarde alguns segundos.' });
      return;
    }
    const tenant = getActiveTenant();
    const snapshot = getTenantTeamChatSnapshot({
      id: tenant.id,
      companyName: tenant.companyName,
      ownerName: tenant.ownerName,
      ownerEmail: tenant.ownerEmail,
    });
    res.json(snapshot);
  });

  app.get('/api/team-chat/stream', (req: Request, res: Response) => {
    const tenant = getActiveTenant();
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const initial = getTenantTeamChatSnapshot({
      id: tenant.id,
      companyName: tenant.companyName,
      ownerName: tenant.ownerName,
      ownerEmail: tenant.ownerEmail,
    });
    res.write(`data: ${JSON.stringify({ type: 'snapshot', tenantId: tenant.id, snapshot: initial })}\n\n`);

    const unsubscribe = subscribeTenantTeamChat(tenant.id, (event) => {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    });
    const keepAlive = setInterval(() => {
      res.write(': keepalive\n\n');
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      unsubscribe();
    });
  });

  app.post('/api/team-chat/members', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'team_chat_member', 30, 60_000)) {
      res.status(429).json({ error: 'Muitos cadastros em sequência. Aguarde alguns segundos.' });
      return;
    }
    const validation = validateAddTeamMemberInput((req.body ?? {}) as Record<string, unknown>);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const tenant = getActiveTenant();
    const result = addTeamChatMember(
      {
        id: tenant.id,
        companyName: tenant.companyName,
        ownerName: tenant.ownerName,
        ownerEmail: tenant.ownerEmail,
      },
      validation.value,
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ member: result.member });
  });

  app.delete('/api/team-chat/members/:memberId', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'team_chat_member_del', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas ações em sequência. Aguarde alguns segundos.' });
      return;
    }
    const tenant = getActiveTenant();
    const result = removeTeamChatMember(
      {
        id: tenant.id,
        companyName: tenant.companyName,
        ownerName: tenant.ownerName,
        ownerEmail: tenant.ownerEmail,
      },
      String(req.params.memberId || '').trim(),
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/team-chat/channels', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'team_chat_channel', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas criações de canal. Aguarde alguns segundos.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const validation = validateCreateTeamChannelInput(body);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const tenant = getActiveTenant();
    const actorMemberId =
      typeof body.actorMemberId === 'string' && body.actorMemberId.trim()
        ? body.actorMemberId.trim().slice(0, 80)
        : `owner-${tenant.id}`;
    const result = createOrGetTeamChatChannel(
      {
        id: tenant.id,
        companyName: tenant.companyName,
        ownerName: tenant.ownerName,
        ownerEmail: tenant.ownerEmail,
      },
      {
        ...validation.value,
        actorMemberId,
      },
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(result.created ? 201 : 200).json({ channel: result.channel, created: result.created });
  });

  app.post('/api/team-chat/channels/:channelId/messages', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'team_chat_msg', 90, 60_000)) {
      res.status(429).json({ error: 'Muitas mensagens seguidas. Aguarde alguns segundos.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const validation = validateSendTeamMessageInput({
      text: body.text,
      authorId: body.authorId,
      authorName: body.authorName || resolveActorName(req),
      authorRole: body.authorRole,
      linkedLeadId: body.linkedLeadId,
      clientMessageId: body.clientMessageId,
    });
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const tenant = getActiveTenant();
    let verifiedLeadId: string | undefined;
    let verifiedLeadName: string | undefined;
    if (validation.value.linkedLeadId) {
      const matchedLead = store.leads.find((l) => l.id === validation.value.linkedLeadId);
      if (matchedLead) {
        verifiedLeadId = matchedLead.id;
        verifiedLeadName = matchedLead.name;
      }
    }

    const result = sendTeamChatMessage(
      {
        id: tenant.id,
        companyName: tenant.companyName,
        ownerName: tenant.ownerName,
        ownerEmail: tenant.ownerEmail,
      },
      String(req.params.channelId || '').trim(),
      {
        ...validation.value,
        linkedLeadId: verifiedLeadId,
        linkedLeadName: verifiedLeadName,
      },
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(result.deduplicated ? 200 : 201).json({
      message: result.message,
      channel: result.channel,
      deduplicated: result.deduplicated,
    });
  });

  app.delete('/api/team-chat/channels/:channelId/messages/:messageId', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'team_chat_msg_del', 60, 60_000)) {
      res.status(429).json({ error: 'Muitas ações em sequência. Aguarde alguns segundos.' });
      return;
    }
    const tenant = getActiveTenant();
    const result = deleteTeamChatMessage(
      {
        id: tenant.id,
        companyName: tenant.companyName,
        ownerName: tenant.ownerName,
        ownerEmail: tenant.ownerEmail,
      },
      String(req.params.channelId || '').trim(),
      String(req.params.messageId || '').trim(),
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  });

  app.patch('/api/team-chat/members/:memberId/status', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'team_chat_status', 60, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações de status seguidas. Aguarde alguns segundos.' });
      return;
    }
    const validation = validateMemberStatusInput((req.body ?? {}) as Record<string, unknown>);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const tenant = getActiveTenant();
    const result = updateTeamChatMemberStatus(
      {
        id: tenant.id,
        companyName: tenant.companyName,
        ownerName: tenant.ownerName,
        ownerEmail: tenant.ownerEmail,
      },
      String(req.params.memberId || '').trim(),
      validation.value,
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ member: result.member });
  });

  app.post('/api/team-chat/channels/:channelId/nudge', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'team_chat_nudge', 20, 60_000)) {
      res.status(429).json({ error: 'Calma! Aguarde alguns segundos antes de chamar atenção novamente.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawFrom = typeof body.fromName === 'string' && body.fromName.trim()
      ? body.fromName.trim().slice(0, 60)
      : resolveActorName(req);
    const tenant = getActiveTenant();
    const result = emitTeamChatNudge(
      {
        id: tenant.id,
        companyName: tenant.companyName,
        ownerName: tenant.ownerName,
        ownerEmail: tenant.ownerEmail,
      },
      String(req.params.channelId || '').trim(),
      rawFrom,
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true, at: result.at });
  });

  app.post('/api/team-chat/channels/:channelId/read', (req: Request, res: Response) => {
    const tenant = getActiveTenant();
    const result = markTeamChatChannelRead(
      {
        id: tenant.id,
        companyName: tenant.companyName,
        ownerName: tenant.ownerName,
        ownerEmail: tenant.ownerEmail,
      },
      String(req.params.channelId || '').trim(),
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true, readAt: result.readAt });
  });

  app.post('/api/leads/bulk', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'leads_bulk', 20, 60_000)) {
      res.status(429).json({
        error: 'Muitas operações em lote seguidas. Aguarde alguns segundos e tente novamente.',
      });
      return;
    }

    const validation = validateBulkLeadActionInput((req.body ?? {}) as Record<string, unknown>);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const { leadIds, action, stage, assignee, tags, followUpAt } = validation.value;
    const actor = resolveActorName(req);
    const activeNiche = getActiveNiche();
    const errors: Array<{ leadId: string; error: string }> = [];
    let updatedCount = 0;
    let deletedCount = 0;
    let skippedCount = 0;

    for (const id of leadIds) {
      const idx = store.leads.findIndex((l) => l.id === id);
      if (idx === -1) {
        skippedCount += 1;
        errors.push({ leadId: id, error: 'Lead não encontrado.' });
        continue;
      }
      const lead = store.leads[idx];

      if (action === 'delete') {
        store.leads.splice(idx, 1);
        deletedCount += 1;
        continue;
      }

      if (action === 'set_stage' && stage) {
        if (lead.stage === stage) {
          skippedCount += 1;
          continue;
        }
        const previousStage = lead.stage;
        lead.stage = stage;
        if (stage === 'fechado') delete lead.waitingSinceIso;
        appendLeadActivity(lead, {
          action: 'stage_changed',
          summary: `Etapa alterada de "${activeNiche.stageLabels[previousStage] ?? previousStage}" para "${activeNiche.stageLabels[stage] ?? stage}" (em lote).`,
          actor,
        });
        emitTenantWebhookEvent(store.activeTenantId, 'lead.stage_changed', {
          leadId: lead.id,
          name: lead.name,
          phone: lead.phone,
          previousStage,
          currentStage: stage,
          estimatedValueBRL: lead.creditAmount,
        });
        updatedCount += 1;
      } else if (action === 'assign') {
        const cleanAssignee = assignee ?? '';
        if (cleanAssignee) {
          lead.assignee = cleanAssignee;
        } else {
          delete lead.assignee;
        }
        appendLeadActivity(lead, {
          action: 'assigned',
          summary: cleanAssignee
            ? `Atribuído para @${cleanAssignee} (em lote).`
            : 'Responsável removido (em lote).',
          actor,
        });
        updatedCount += 1;
      } else if (action === 'add_tags' && tags) {
        const merged = sanitizeLeadTags([...(lead.tags ?? []), ...tags]);
        lead.tags = merged;
        appendLeadActivity(lead, {
          action: 'tags_updated',
          summary: `Tags adicionadas: ${tags.join(', ')}.`,
          actor,
        });
        updatedCount += 1;
      } else if (action === 'remove_tags' && tags) {
        const removeSet = new Set(tags.map((t) => t.toLowerCase()));
        lead.tags = (lead.tags ?? []).filter((t) => !removeSet.has(t.toLowerCase()));
        appendLeadActivity(lead, {
          action: 'tags_updated',
          summary: `Tags removidas: ${tags.join(', ')}.`,
          actor,
        });
        updatedCount += 1;
      } else if (action === 'pause_ai') {
        if (lead.aiPaused) {
          skippedCount += 1;
          continue;
        }
        lead.aiPaused = true;
        appendLeadActivity(lead, {
          action: 'ai_toggled',
          summary: 'IA pausada para atendimento humano (em lote).',
          actor,
        });
        updatedCount += 1;
      } else if (action === 'resume_ai') {
        if (!lead.aiPaused) {
          skippedCount += 1;
          continue;
        }
        lead.aiPaused = false;
        appendLeadActivity(lead, {
          action: 'ai_toggled',
          summary: 'IA reativada (em lote).',
          actor,
        });
        updatedCount += 1;
      } else if (action === 'mark_lost') {
        lead.tags = toggleLeadLostTag(lead.tags, true);
        delete lead.waitingSinceIso;
        appendLeadActivity(lead, {
          action: 'marked_lost',
          summary: 'Lead marcado como perdido (em lote).',
          actor,
        });
        updatedCount += 1;
      } else if (action === 'reopen') {
        lead.tags = toggleLeadLostTag(lead.tags, false);
        appendLeadActivity(lead, {
          action: 'reopened',
          summary: 'Lead reaberto para atendimento (em lote).',
          actor,
        });
        updatedCount += 1;
      } else if (action === 'schedule_followup') {
        if (followUpAt) {
          lead.followUpAt = followUpAt;
        } else {
          delete lead.followUpAt;
        }
        appendLeadActivity(lead, {
          action: 'followup_scheduled',
          summary: followUpAt
            ? `Retorno agendado para ${followUpAt.replace('T', ' ')} (em lote).`
            : 'Agendamento de retorno removido (em lote).',
          actor,
        });
        updatedCount += 1;
      }
    }

    if (updatedCount > 0 || deletedCount > 0) {
      notifyStoreChanged();
    }

    res.json({
      updatedCount,
      deletedCount,
      skippedCount,
      errors,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.post('/api/leads/routing/apply', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'leads_routing', 20, 60_000)) {
      res.status(429).json({
        error: 'Muitas execuções de roteamento seguidas. Aguarde alguns segundos e tente novamente.',
      });
      return;
    }

    const validation = validateRoutingApplyInput((req.body ?? {}) as Record<string, unknown>);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const { strategy, assignments } = validation.value;
    const actor = resolveActorName(req);
    let assignedCount = 0;
    let skippedCount = 0;

    for (const item of assignments) {
      const lead = store.leads.find((l) => l.id === item.leadId);
      if (!lead) {
        skippedCount += 1;
        continue;
      }
      const prevAssignee = (lead.assignee ?? '').trim();
      if (prevAssignee === item.assignee) {
        skippedCount += 1;
        continue;
      }
      lead.assignee = item.assignee;
      const reasonSuffix = item.reason ? ` — ${item.reason}` : '';
      const summary = prevAssignee
        ? `Roteamento (${strategy}): reatribuído de @${prevAssignee} para @${item.assignee}${reasonSuffix}.`
        : `Roteamento (${strategy}): atribuído para @${item.assignee}${reasonSuffix}.`;
      appendLeadActivity(lead, {
        action: 'assigned',
        summary,
        actor,
      });
      assignedCount += 1;
    }

    if (assignedCount > 0) {
      notifyStoreChanged();
    }

    res.json({
      ok: true,
      assignedCount,
      skippedCount,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.get('/api/cep/:cep', async (req: Request, res: Response) => {
    const cleanCep = String(req.params.cep ?? '').replace(/\D/g, '');
    if (cleanCep.length !== 8) {
      res.status(400).json({ error: 'CEP inválido. Informe exatamente 8 dígitos.' });
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) {
        res.status(502).json({ error: 'Serviço de CEP indisponível no momento.' });
        return;
      }
      const data = (await response.json()) as {
        erro?: boolean | string;
        cep?: string;
        logradouro?: string;
        bairro?: string;
        localidade?: string;
        uf?: string;
        complemento?: string;
      };
      if (data.erro) {
        res.status(404).json({ error: 'CEP não encontrado.' });
        return;
      }
      res.json({
        cep: data.cep || `${cleanCep.slice(0, 5)}-${cleanCep.slice(5)}`,
        street: data.logradouro || '',
        neighborhood: data.bairro || '',
        city: data.localidade || '',
        state: data.uf || '',
        complement: data.complemento || '',
      });
    } catch {
      res.status(502).json({ error: 'Não foi possível consultar o CEP agora.' });
    } finally {
      clearTimeout(timer);
    }
  });

  app.post('/api/leads', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const activeNiche = getActiveNiche();
    const validCatIds = activeNiche.categories.map((c) => c.id);
    const validation = validateLeadCreateInput(body, validCatIds);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const {
      name,
      phone,
      creditAmount,
      termMonths,
      category,
      notes,
      assignee,
      tags,
      followUpAt,
      allowDuplicate,
      customFields,
    } = validation.value;

    const incomingDigits = normalizePhoneDigits(phone);
    if (!allowDuplicate && incomingDigits.length >= 10) {
      const existing = store.leads.find(
        (l) => !isLeadLost(l) && normalizePhoneDigits(l.phone) === incomingDigits,
      );
      if (existing) {
        res.status(409).json({
          error: `Já existe um lead ativo com este WhatsApp: ${existing.name}.`,
          code: 'DUPLICATE_PHONE',
          existingLeadId: existing.id,
        });
        return;
      }
    }

    const catLabel = activeNiche.categories.find((c) => c.id === category)?.label ?? category;
    const nowIso = new Date().toISOString();
    const actor = resolveActorName(req);

    const newLead: Lead = {
      id: `lead-${Date.now()}`,
      name,
      phone,
      jid: phoneToWhatsAppJid(phone),
      category,
      creditAmount,
      termMonths,
      stage: 'novo' as LeadStage,
      aiPaused: false,
      ...(assignee ? { assignee } : {}),
      ...(tags.length > 0 ? { tags } : {}),
      ...(followUpAt ? { followUpAt } : {}),
      ...(customFields ? { customFields } : {}),
      waitingSinceIso: nowIso,
      lastClientMessageAt: nowIso,
      lastInteraction: `Hoje, ${getTimeStampShort()}`,
      notes,
      activityLog: [],
      messages: [
        {
          id: `msg-${Date.now()}`,
          sender: 'cliente' as const,
          text: `Olá, tenho interesse em ${catLabel} (${activeNiche.name}) no valor estimado de R$ ${creditAmount.toLocaleString('pt-BR')}.`,
          timestamp: getTimeStampShort(),
          mediaType: 'text' as const,
        },
      ],
    };

    appendLeadActivity(newLead, {
      action: 'created',
      summary: `Lead cadastrado manualmente em "${catLabel}" (${formatBRL(creditAmount)}).`,
      actor,
      at: nowIso,
    });

    store.leads.unshift(newLead);
    recordTenantTelemetry(
      store.activeTenantId,
      'message_text',
      `Novo lead cadastrado no CRM: ${newLead.name} (${catLabel})`,
      { leadsTotal: 1 },
    );
    emitTenantWebhookEvent(store.activeTenantId, 'lead.created', {
      leadId: newLead.id,
      name: newLead.name,
      phone: newLead.phone,
      category: newLead.category,
      categoryLabel: catLabel,
      stage: newLead.stage,
      estimatedValueBRL: newLead.creditAmount,
      termMonths: newLead.termMonths,
      source: 'crm_manual',
    });
    notifyStoreChanged();
    res.status(201).json(newLead);
  });

  app.patch('/api/leads/:id', (req: Request, res: Response) => {
    const lead = store.leads.find((l) => l.id === req.params.id);
    if (!lead) {
      res.status(404).json({ error: 'Lead não encontrado.' });
      return;
    }

    const validation = validateLeadPatchInput((req.body ?? {}) as Record<string, unknown>);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const patch = validation.value;
    const actor = resolveActorName(req);
    const activeNiche = getActiveNiche();
    const previousStage = lead.stage;
    const wasLost = isLeadLost(lead);
    const prevAssignee = lead.assignee ?? '';
    const prevAiPaused = lead.aiPaused;

    if (patch.name !== undefined) lead.name = patch.name;
    if (patch.phone !== undefined) {
      lead.phone = patch.phone;
      lead.jid = phoneToWhatsAppJid(lead.phone);
    }
    if (patch.category !== undefined) lead.category = patch.category;
    if (patch.stage !== undefined) lead.stage = patch.stage;
    if (patch.aiPaused !== undefined) lead.aiPaused = patch.aiPaused;
    if (patch.assignee !== undefined) {
      if (patch.assignee) {
        lead.assignee = patch.assignee;
      } else {
        delete lead.assignee;
      }
    }
    if (patch.tags !== undefined) {
      lead.tags = patch.tags;
    }
    if (patch.followUpAt !== undefined) {
      if (patch.followUpAt) {
        lead.followUpAt = patch.followUpAt;
      } else {
        delete lead.followUpAt;
      }
    }
    if (patch.notes !== undefined) lead.notes = patch.notes;
    if (patch.creditAmount !== undefined) lead.creditAmount = patch.creditAmount;
    if (patch.termMonths !== undefined) lead.termMonths = patch.termMonths;
    if (patch.customFields !== undefined) {
      applyCustomFieldUpdates(lead, patch.customFields, { onlyEmpty: false });
    }
    if (patch.proposalNote) {
      const nowTime = getTimeStampShort();
      lead.messages.push({
        id: `msg-${Date.now()}`,
        sender: 'corretor',
        text: patch.proposalNote,
        timestamp: nowTime,
        mediaType: 'text',
      });
      lead.lastInteraction = `Hoje, ${nowTime}`;
      lead.lastOperatorReplyAt = new Date().toISOString();
      delete lead.waitingSinceIso;
    }

    const nowLost = isLeadLost(lead);
    if (lead.stage === 'fechado' || nowLost) {
      delete lead.waitingSinceIso;
    }

    if (lead.stage !== previousStage) {
      appendLeadActivity(lead, {
        action: 'stage_changed',
        summary: `Movido de "${activeNiche.stageLabels[previousStage] ?? previousStage}" para "${activeNiche.stageLabels[lead.stage] ?? lead.stage}".`,
        actor,
      });
      emitTenantWebhookEvent(store.activeTenantId, 'lead.stage_changed', {
        leadId: lead.id,
        name: lead.name,
        phone: lead.phone,
        previousStage,
        currentStage: lead.stage,
        estimatedValueBRL: lead.creditAmount,
      });
    } else if (patch.assignee !== undefined && (lead.assignee ?? '') !== prevAssignee) {
      appendLeadActivity(lead, {
        action: 'assigned',
        summary: lead.assignee ? `Atribuído para @${lead.assignee}.` : 'Responsável removido.',
        actor,
      });
    } else if (patch.aiPaused !== undefined && lead.aiPaused !== prevAiPaused) {
      appendLeadActivity(lead, {
        action: 'ai_toggled',
        summary: lead.aiPaused ? 'IA pausada para atendimento humano.' : 'IA reativada.',
        actor,
      });
    } else if (!wasLost && nowLost) {
      appendLeadActivity(lead, {
        action: 'marked_lost',
        summary: 'Lead marcado como perdido.',
        actor,
      });
    } else if (wasLost && !nowLost) {
      appendLeadActivity(lead, {
        action: 'reopened',
        summary: 'Lead reaberto no funil.',
        actor,
      });
    } else if (patch.followUpAt !== undefined) {
      appendLeadActivity(lead, {
        action: 'followup_scheduled',
        summary: patch.followUpAt
          ? `Retorno agendado para ${patch.followUpAt.replace('T', ' ')}.`
          : 'Agendamento de retorno removido.',
        actor,
      });
    } else if (patch.tags !== undefined) {
      appendLeadActivity(lead, {
        action: 'tags_updated',
        summary: patch.tags.length > 0 ? `Tags atualizadas: ${patch.tags.join(', ')}.` : 'Tags removidas.',
        actor,
      });
    } else if (patch.name || patch.phone || patch.notes !== undefined || patch.creditAmount !== undefined) {
      appendLeadActivity(lead, {
        action: 'updated',
        summary: 'Dados cadastrais do lead atualizados.',
        actor,
      });
    }

    notifyStoreChanged();
    res.json(lead);
  });

  app.delete('/api/leads/:id', (req: Request, res: Response) => {
    const idx = store.leads.findIndex((l) => l.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Lead não encontrado.' });
      return;
    }
    store.leads.splice(idx, 1);
    notifyStoreChanged();
    res.json({ deleted: true });
  });

  app.post('/api/leads/:id/messages', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'lead_message', 60, 60_000)) {
      res.status(429).json({ error: 'Muitas mensagens enviadas em sequência. Aguarde alguns segundos.' });
      return;
    }
    const lead = store.leads.find((l) => l.id === req.params.id);
    if (!lead) {
      res.status(404).json({ error: 'Lead não encontrado.' });
      return;
    }

    const msgValidation = validateMessagePayload((req.body ?? {}) as Record<string, unknown>);
    if (!msgValidation.ok) {
      res.status(400).json({ error: msgValidation.error });
      return;
    }
    const {
      text,
      sender,
      isInternalNote,
      authorName,
      triggerAi,
      sendAsVoiceTts,
      mediaBase64,
      mediaMimeType,
      mediaType,
    } = msgValidation.value;

    if (isInternalNote) {
      lead.messages.push({
        id: `note-${Date.now()}`,
        sender: 'corretor',
        text,
        timestamp: getTimeStampShort(),
        mediaType: 'text',
        isInternalNote: true,
        authorName: authorName ?? resolveActorName(req),
      });
      notifyStoreChanged();
      res.json({ lead, aiError: null, whatsappDelivered: false });
      return;
    }

    const activeTenant = getActiveTenant();
    const quotaGate = evaluateTenantQuotaGate(
      activeTenant,
      mediaType === 'audio' || sendAsVoiceTts ? 'whatsapp_audio' : 'whatsapp_message',
      store.sessions.length,
    );
    if (!quotaGate.allowed) {
      res.status(quotaGate.httpStatus).json({ error: quotaGate.reason, code: quotaGate.code });
      return;
    }

    const time = getTimeStampShort();
    let mediaUrl: string | undefined;
    let mediaBuffer: Buffer | undefined;
    let transcript: string | undefined;
    let whatsappDelivered = false;
    let aiError: string | null = null;
    const targetJid = lead.jid || phoneToWhatsAppJid(lead.phone);

    if (mediaBase64) {
      const cleanBase64 = mediaBase64.includes(',') ? mediaBase64.split(',')[1] ?? '' : mediaBase64;
      mediaBuffer = Buffer.from(cleanBase64, 'base64');
      const resolvedMime =
        mediaMimeType || (mediaType === 'image' ? 'image/png' : 'audio/webm');
      const saved = await saveMediaBuffer(
        mediaBuffer,
        resolvedMime,
        mediaType === 'image' ? 'crm-img' : 'crm-audio',
      );
      mediaUrl = saved.url;

      if (mediaType === 'audio' && sender === 'cliente') {
        try {
          transcript = await transcribeWithTenantOrEnv(
            getTenantAiKeys(store.activeTenantId),
            mediaBuffer,
            resolvedMime,
          );
        } catch (err) {
          aiError = err instanceof Error ? err.message : 'Erro ao transcrever o áudio.';
        }
      }
    }

    if (sender === 'corretor' && sendAsVoiceTts && text && !mediaBuffer) {
      try {
        const wavBuffer = await synthesizeWithTenantOrEnv(
          getTenantAiKeys(store.activeTenantId),
          text,
          store.settings.ttsVoice,
          store.settings.ttsTone,
          store.settings.ttsSpeed,
        );
        const saved = await saveMediaBuffer(wavBuffer, 'audio/wav', 'broker-tts');
        mediaUrl = saved.url;
        mediaBuffer = wavBuffer;
        transcript = text;
        if (whatsappManager.hasConnectedSession()) {
          whatsappDelivered = await whatsappManager.sendAudioPtt(targetJid, wavBuffer, 'wav');
        }
        lead.messages.push({
          id: `msg-${Date.now()}`,
          sender: 'corretor',
          text,
          timestamp: time,
          mediaType: 'audio',
          mediaUrl,
          mediaMimeType: 'audio/wav',
          transcript: text,
          whatsappDelivered,
        });
      } catch (err) {
        aiError = err instanceof Error ? err.message : 'Erro ao sintetizar áudio de voz.';
        res.status(502).json({ error: aiError, lead, aiError });
        return;
      }
    } else {
      if (sender === 'corretor' && whatsappManager.hasConnectedSession()) {
        try {
          if (mediaType === 'image' && mediaBuffer) {
            whatsappDelivered = await whatsappManager.sendImage(
              targetJid,
              mediaBuffer,
              mediaMimeType || 'image/png',
              text || undefined,
            );
          } else if (mediaType === 'audio' && mediaBuffer) {
            whatsappDelivered = await whatsappManager.sendAudioPtt(
              targetJid,
              mediaBuffer,
              extensionFromMime(mediaMimeType || 'audio/webm'),
            );
          } else if (text) {
            whatsappDelivered = await whatsappManager.sendText(targetJid, text);
          }
        } catch (err) {
          aiError =
            err instanceof Error
              ? `Falha no envio via WhatsApp (Baileys): ${err.message}`
              : 'Falha ao entregar mensagem pelo WhatsApp.';
        }
      }

      lead.messages.push({
        id: `msg-${Date.now()}`,
        sender,
        text:
          text ||
          transcript ||
          (mediaType === 'image' ? 'Imagem anexada' : 'Mensagem de voz'),
        timestamp: time,
        mediaType,
        mediaUrl,
        mediaMimeType: mediaMimeType || undefined,
        transcript,
        whatsappDelivered,
      });
    }

    const nowIso = new Date().toISOString();
    lead.lastInteraction = `Hoje, ${time}`;
    if (sender === 'cliente') {
      lead.lastClientMessageAt = nowIso;
      if (!lead.waitingSinceIso && lead.stage !== 'fechado' && !isLeadLost(lead)) {
        lead.waitingSinceIso = nowIso;
      }
    } else {
      lead.lastOperatorReplyAt = nowIso;
      if (lead.firstResponseTimeMin === undefined && lead.waitingSinceIso) {
        const startMs = Date.parse(lead.waitingSinceIso);
        if (Number.isFinite(startMs)) {
          lead.firstResponseTimeMin = Math.max(1, Math.round((Date.now() - startMs) / 60_000));
        }
      }
      delete lead.waitingSinceIso;
    }

    if (sender === 'corretor' && text) {
      recordCatalogMentionsFromText(store.activeTenantId, text);
    }

    if (triggerAi && sender === 'cliente' && !lead.aiPaused) {
      try {
        const activeKeys = getTenantAiKeys(store.activeTenantId);
        const bizStatus = getWhatsAppBusinessStatus();
        const platformCfgForFields = getTenantPlatformConfig(store.activeTenantId);
        const customFields = platformCfgForFields.customLeadFields ?? [];
        const leadCustomFields = getCustomFieldsForLead(customFields, lead.id);
        const leadCollectionRules = platformCfgForFields.leadCollectionRules;
        const overwriteAllowedKeys = getOverwriteAllowedKeys(leadCustomFields);
        const activeMascot =
          platformCfgForFields.agentTeam.find((a) => a.enabled && a.isEntryAgent) ??
          platformCfgForFields.agentTeam.find((a) => a.enabled);
        const clientTextForExtract = [text || '', transcript || ''].filter(Boolean).join('\n');
        if (leadCollectionRules?.enabled !== false && leadCustomFields.length > 0 && clientTextForExtract) {
          const heuristicUpdates = extractCustomFieldValuesHeuristic(
            clientTextForExtract,
            leadCustomFields,
            lead.customFields,
          );
          applyCustomFieldUpdates(lead, heuristicUpdates, {
            onlyEmpty: true,
            overwriteAllowedKeys,
          });
        }
        const effectiveSettings =
          platformCfgForFields.aiRuntime.systemPromptEnabled === false
            ? { ...store.settings, systemPrompt: '' }
            : store.settings;
        const activeMascotIndex = Math.max(
          0,
          activeMascot ? platformCfgForFields.agentTeam.findIndex((a) => a.id === activeMascot.id) : 0,
        );
        const mascotVoice = resolveAgentVoiceProfile(activeMascot, activeMascotIndex, store.settings);
        const { text: rawReplyText } = await generateTenantAwareReply(activeKeys, lead, effectiveSettings, {
          text: text || undefined,
          imageBuffer: mediaType === 'image' ? mediaBuffer : undefined,
          imageMimeType: mediaType === 'image' ? mediaMimeType || 'image/jpeg' : undefined,
          audioTranscript: transcript,
          businessCatalog: {
            isBusinessAccount: bizStatus.isBusinessAccount,
            businessProfileName: bizStatus.businessProfileName,
            items: getTenantCatalogItems(store.activeTenantId),
            config: getTenantCatalogConfig(store.activeTenantId),
          },
          tenantKnowledge: getTenantKnowledgeBase(store.activeTenantId),
          commanderInstructionsBlock: [
            buildCommanderInstructionsPromptBlock(
              getTenantWhatsAppBotMode(store.activeTenantId),
            ),
            buildMascotVoicePromptBlock(activeMascot, activeMascotIndex),
            getMascotSalesBrainPromptForTenant(
              store.activeTenantId,
              text || transcript || '',
              getActiveTenant().companyName,
            ).promptBlock,
            buildExternalStockPromptBlock(platformCfgForFields.externalStock),
            buildCustomLeadFieldsPromptBlock(
              leadCustomFields,
              lead,
              activeMascot?.id,
              leadCollectionRules,
            ),
          ]
            .filter(Boolean)
            .join('\n\n'),
        });
        const extracted = extractCustomFieldUpdatesFromAiReply(rawReplyText, leadCustomFields);
        if (leadCollectionRules?.enabled !== false && Object.keys(extracted.updates).length > 0) {
          applyCustomFieldUpdates(lead, extracted.updates, {
            onlyEmpty: true,
            overwriteAllowedKeys,
          });
        }
        const replyText = extracted.cleanText || rawReplyText.trim();
        recordCatalogMentionsFromText(store.activeTenantId, replyText);

        const shouldUseAudioReply =
          (mediaType === 'audio' && store.settings.replyAudioWithAudio) || sendAsVoiceTts;

        if (shouldUseAudioReply) {
          const wavBuffer = await synthesizeWithTenantOrEnv(
            activeKeys,
            replyText,
            mascotVoice.ttsVoice,
            mascotVoice.speechTone,
            mascotVoice.ttsSpeed,
          );
          const savedReply = await saveMediaBuffer(wavBuffer, 'audio/wav', 'ai-tts');
          let deliveredAi = false;
          if (whatsappManager.hasConnectedSession()) {
            deliveredAi = await whatsappManager
              .sendAudioPtt(targetJid, wavBuffer, 'wav')
              .catch(() => false);
          }
          lead.messages.push({
            id: `msg-${Date.now() + 1}`,
            sender: 'ia',
            text: replyText,
            timestamp: getTimeStampShort(),
            mediaType: 'audio',
            mediaUrl: savedReply.url,
            mediaMimeType: 'audio/wav',
            transcript: replyText,
            whatsappDelivered: deliveredAi,
          });
        } else {
          lead.messages.push({
            id: `msg-${Date.now() + 1}`,
            sender: 'ia',
            text: replyText,
            timestamp: getTimeStampShort(),
            mediaType: 'text',
          });
        }
      } catch (err) {
        aiError = err instanceof Error ? err.message : 'Erro ao consultar o modelo Gemini.';
      }
    }

    const usedAudio = mediaType === 'audio' || sendAsVoiceTts;
    const usedImage = mediaType === 'image';
    recordTenantTelemetry(
      store.activeTenantId,
      usedAudio ? 'audio_ptt' : usedImage ? 'image_card' : 'message_text',
      usedAudio
        ? `Áudio PTT processado na conversa com ${lead.name}`
        : usedImage
          ? `Imagem processada na conversa com ${lead.name}`
          : `Mensagem trocada com ${lead.name}`,
      {
        messagesText: !usedAudio && !usedImage ? 1 : 0,
        audiosProcessed: usedAudio ? 1 : 0,
        imagesProcessed: usedImage ? 1 : 0,
        aiRepliesCount: triggerAi && sender === 'cliente' && !lead.aiPaused && !aiError ? 1 : 0,
      },
    );

    emitTenantWebhookEvent(
      store.activeTenantId,
      sender === 'cliente' ? 'message.received' : 'message.sent',
      {
        leadId: lead.id,
        customerName: lead.name,
        phone: lead.phone,
        sender,
        mediaType,
        text: text || transcript || '',
        whatsappDelivered,
      },
    );

    notifyStoreChanged();
    res.json({ lead, aiError, whatsappDelivered });
  });

  app.post('/api/leads/:id/copilot', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'lead_copilot', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas consultas ao Copiloto IA em sequência. Aguarde alguns segundos.' });
      return;
    }
    const lead = store.leads.find((l) => l.id === req.params.id);
    if (!lead) {
      res.status(404).json({ error: 'Lead não encontrado.' });
      return;
    }

    const copilotValidation = validateCopilotRequestInput((req.body ?? {}) as Record<string, unknown>);
    if (!copilotValidation.ok) {
      res.status(400).json({ error: copilotValidation.error });
      return;
    }
    const { mode, draft } = copilotValidation.value;

    const niche = getActiveNiche();
    const categoryLabel =
      niche.categories.find((c) => c.id === lead.category)?.label ?? lead.category;
    const stageLabel = niche.stageLabels[lead.stage] ?? lead.stage;
    const rankedCatalog = getTenantRankedCatalog(store.activeTenantId);
    const topProduct = rankedCatalog.find((p) => p.isEligibleForSales) ?? null;
    const bizStatus = getWhatsAppBusinessStatus();
    const activeKeys = getTenantAiKeys(store.activeTenantId);

    const fallbackText = buildFallbackCopilotResult({
      mode,
      lead,
      categoryLabel,
      stageLabel,
      draft,
      topProduct: topProduct ? { name: topProduct.name, priceBRL: topProduct.priceBRL } : null,
    });

    if (!hasAnyAiConfiguredForTenant(activeKeys)) {
      res.json({ text: fallbackText, usedLiveAi: false, mode });
      return;
    }

    const copilotDirective =
      mode === 'summarize'
        ? 'MODO COPILOTO INTERNO: Gere um resumo executivo curto em 3 tópicos (bullets com •) para o atendente humano contendo: 1) Interesse/valor do cliente, 2) Contexto ou objeção atual, 3) Próximo passo comercial recomendado. Responda apenas os 3 tópicos em português.'
        : mode === 'improve_draft' && draft
          ? `MODO COPILOTO INTERNO: Reescreva e melhore o rascunho abaixo do atendente humano para WhatsApp, deixando natural, persuasivo, cordial e objetivo (máximo 3 frases, sem inventar valores). Rascunho: "${draft}"`
          : 'MODO COPILOTO INTERNO: Sugira a melhor próxima mensagem pronta para o atendente humano enviar ao cliente no WhatsApp agora, respondendo ao contexto recente e conduzindo para o próximo passo comercial. Retorne apenas o texto da mensagem pronta.';

    try {
      const { text, providerUsed } = await generateTenantAwareReply(
        activeKeys,
        lead,
        store.settings,
        {
          text: copilotDirective,
          businessCatalog: {
            isBusinessAccount: bizStatus.isBusinessAccount,
            businessProfileName: bizStatus.businessProfileName,
            items: getTenantCatalogItems(store.activeTenantId),
            config: getTenantCatalogConfig(store.activeTenantId),
          },
          tenantKnowledge: getTenantKnowledgeBase(store.activeTenantId),
          commanderInstructionsBlock: [
            buildCommanderInstructionsPromptBlock(
              getTenantWhatsAppBotMode(store.activeTenantId),
            ),
            getMascotSalesBrainPromptForTenant(
              store.activeTenantId,
              copilotDirective,
              getActiveTenant().companyName,
            ).promptBlock,
          ]
            .filter(Boolean)
            .join('\n\n'),
        },
      );
      res.json({
        text: text.trim() || fallbackText,
        usedLiveAi: true,
        providerName: providerUsed,
        mode,
      });
    } catch {
      res.json({ text: fallbackText, usedLiveAi: false, mode });
    }
  });

  app.post('/api/simulations', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'simulations', 60, 60_000)) {
      res.status(429).json({ error: 'Muitas simulações em sequência. Aguarde alguns segundos.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const activeNiche = getActiveNiche();
    const validation = validateSimulationInput(body, {
      mode: activeNiche.calculatorMode,
      defaultCategory: activeNiche.categories[0]?.id ?? 'geral',
      defaultCreditAmount: activeNiche.categories[0]?.defaultValue || 1000,
      defaultTermMonths: activeNiche.categories[0]?.defaultTerm || 12,
    });
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const result = calculateConsortiumSimulation({
      mode: activeNiche.calculatorMode,
      ...validation.value,
    });
    res.json(result);
  });

  app.post('/api/simulations/card', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'simulations-card', 20, 60_000)) {
      res.status(429).json({ error: 'Muitos cards gerados em sequência. Aguarde um instante.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const leadId = typeof body.leadId === 'string' ? body.leadId.trim() : '';
    const lead = store.leads.find((l) => l.id === leadId);
    if (!lead) {
      res.status(404).json({ error: 'Lead não encontrado para gerar o card da proposta.' });
      return;
    }

    const cardQuota = evaluateTenantQuotaGate(
      getActiveTenant(),
      'proposal_card',
      store.sessions.length,
    );
    if (!cardQuota.allowed) {
      res.status(cardQuota.httpStatus).json({ error: cardQuota.reason, code: cardQuota.code });
      return;
    }

    const activeNiche = getActiveNiche();
    const validation = validateSimulationInput(body, {
      mode: activeNiche.calculatorMode,
      defaultCategory: lead.category || activeNiche.categories[0]?.id || 'geral',
      defaultCreditAmount: lead.creditAmount || activeNiche.categories[0]?.defaultValue || 1000,
      defaultTermMonths: lead.termMonths || activeNiche.categories[0]?.defaultTerm || 12,
    });
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const category = validation.value.category;
    const categoryLabel =
      activeNiche.categories.find((c) => c.id === category)?.label ?? category;

    const simulation = calculateConsortiumSimulation({
      mode: activeNiche.calculatorMode,
      ...validation.value,
    });

    const pngBuffer = await renderProposalCardPng({
      companyName: store.settings.companyName || activeNiche.name,
      nicheName: activeNiche.name,
      customerName: lead.name,
      categoryLabel,
      simulation,
    });
    const saved = await saveMediaBuffer(pngBuffer, 'image/png', 'proposta-card');
    const caption = `Proposta ${categoryLabel} — Valor R$ ${simulation.creditAmount.toLocaleString('pt-BR')} (${simulation.termMonths}x de R$ ${simulation.fullInstallment.toLocaleString('pt-BR', { minimumFractionDigits: 2 })})`;

    let whatsappDelivered = false;
    if (whatsappManager.hasConnectedSession()) {
      const targetJid = lead.jid || phoneToWhatsAppJid(lead.phone);
      whatsappDelivered = await whatsappManager
        .sendImage(targetJid, pngBuffer, 'image/png', caption)
        .catch(() => false);
    }

    lead.creditAmount = simulation.creditAmount;
    lead.termMonths = simulation.termMonths;
    lead.stage = 'simulacao';
    lead.lastInteraction = `Hoje, ${getTimeStampShort()}`;
    lead.messages.push({
      id: `msg-${Date.now()}`,
      sender: 'corretor',
      text: caption,
      timestamp: getTimeStampShort(),
      mediaType: 'image',
      mediaUrl: saved.url,
      mediaMimeType: 'image/png',
      whatsappDelivered,
    });

    recordTenantTelemetry(
      store.activeTenantId,
      'image_card',
      `Card PNG de proposta (${categoryLabel}) gerado para ${lead.name}`,
      { imagesProcessed: 1 },
    );

    emitTenantWebhookEvent(store.activeTenantId, 'proposal.generated', {
      leadId: lead.id,
      customerName: lead.name,
      category,
      categoryLabel,
      amountBRL: simulation.creditAmount,
      termMonths: simulation.termMonths,
      installmentBRL: simulation.fullInstallment,
      cardImageUrl: saved.url,
      whatsappDelivered,
    });

    notifyStoreChanged();
    res.json({ lead, imageUrl: saved.url, whatsappDelivered });
  });

  app.get('/api/invoices/:id', (req: Request, res: Response) => {
    const invoice = store.invoices.find((inv) => inv.id === req.params.id);
    if (!invoice) {
      res.status(404).json({ error: 'Fatura não encontrada.' });
      return;
    }
    res.json(invoice);
  });

  app.post('/api/invoices', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'invoices_create', 25, 60_000)) {
      res.status(429).json({ error: 'Muitas emissões de faturas seguidas. Aguarde alguns segundos.' });
      return;
    }
    const validation = validateInvoiceCreateInput((req.body ?? {}) as Record<string, unknown>);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const { customerName, description, amount, dueDate, leadId } = validation.value;
    const verifiedLeadId = leadId && store.leads.some((l) => l.id === leadId) ? leadId : '';
    const id = generateUniqueInvoiceId(store.invoices.map((i) => i.id));
    const invoice = {
      id,
      leadId: verifiedLeadId,
      customerName,
      description,
      amount,
      dueDate,
      status: 'pendente' as InvoiceStatus,
      pixCode: buildPixCopyPaste(id, customerName, amount),
      boletoLine: `23793.38128 60083.013528 56000.063304 9 9935${String(Math.round(amount * 100)).padStart(10, '0')}`,
    };

    store.invoices.unshift(invoice);
    emitTenantWebhookEvent(store.activeTenantId, 'invoice.created', {
      invoiceId: invoice.id,
      leadId: invoice.leadId || null,
      customerName: invoice.customerName,
      description: invoice.description,
      amountBRL: invoice.amount,
      dueDate: invoice.dueDate,
      status: invoice.status,
    });
    notifyStoreChanged();
    res.status(201).json(invoice);
  });

  app.post('/api/invoices/bulk', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'invoices_bulk', 12, 60_000)) {
      res.status(429).json({
        error: 'Muitas operações em lote de faturas. Aguarde alguns segundos e tente novamente.',
      });
      return;
    }
    const validation = validateBulkInvoiceActionInput((req.body ?? {}) as Record<string, unknown>);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const { invoiceIds, action, force } = validation.value;
    const activeTenant = getActiveTenant();
    const cfg = getTenantPlatformConfig(activeTenant.id);
    if (
      action === 'send_reminder' &&
      !force &&
      isWithinQuietHours(cfg.followUp.quietHoursStart, cfg.followUp.quietHoursEnd)
    ) {
      res.status(409).json({
        error: `Horário de silêncio ativo (${cfg.followUp.quietHoursStart} às ${cfg.followUp.quietHoursEnd}). Confirme o envio forçado se desejar enviar lembretes agora.`,
        code: 'QUIET_HOURS',
      });
      return;
    }
    if (action === 'send_reminder') {
      const quotaGate = evaluateTenantQuotaGate(activeTenant, 'whatsapp_message', store.sessions.length);
      if (!quotaGate.allowed) {
        res.status(quotaGate.httpStatus).json({ error: quotaGate.reason, code: quotaGate.code });
        return;
      }
    }

    const baseUrl = resolvePublicBaseUrl(req);
    const actor = resolveActorName(req);
    let updatedCount = 0;
    let remindedCount = 0;
    let deletedCount = 0;
    let skippedCount = 0;

    for (const id of invoiceIds) {
      const invIndex = store.invoices.findIndex((i) => i.id === id);
      if (invIndex === -1) {
        skippedCount += 1;
        continue;
      }
      const inv = store.invoices[invIndex];

      if (action === 'delete') {
        if (inv.status === 'pago' && !force) {
          skippedCount += 1;
          continue;
        }
        store.invoices.splice(invIndex, 1);
        deletedCount += 1;
      } else if (action === 'mark_paid') {
        if (inv.status === 'pago') {
          skippedCount += 1;
          continue;
        }
        inv.status = 'pago';
        inv.paidAt = formatCurrentLocalDateTime();
        inv.paidVia = 'manual';
        emitTenantWebhookEvent(store.activeTenantId, 'invoice.paid', {
          invoiceId: inv.id,
          leadId: inv.leadId || null,
          customerName: inv.customerName,
          amountBRL: inv.amount,
          paidAt: inv.paidAt,
          paidVia: 'manual',
          status: 'pago',
        });
        updatedCount += 1;
      } else if (action === 'mark_pending' || action === 'mark_overdue') {
        const targetStatus: InvoiceStatus = action === 'mark_pending' ? 'pendente' : 'vencido';
        if (inv.status === targetStatus) {
          skippedCount += 1;
          continue;
        }
        if (inv.status === 'pago' && inv.paidVia === 'pix_webhook' && !force) {
          skippedCount += 1;
          continue;
        }
        inv.status = targetStatus;
        delete inv.paidAt;
        delete inv.paidVia;
        delete inv.pixEndToEndId;
        delete inv.pixTxid;
        delete inv.pixPayerName;
        delete inv.pixProvider;
        updatedCount += 1;
      } else if (action === 'send_reminder') {
        if (inv.status === 'pago') {
          skippedCount += 1;
          continue;
        }
        const matchedLead = store.leads.find(
          (l) =>
            (inv.leadId && l.id === inv.leadId) ||
            l.name.trim().toLowerCase() === inv.customerName.trim().toLowerCase(),
        );
        if (!matchedLead) {
          skippedCount += 1;
          continue;
        }
        const reminderMsg = buildInvoiceReminderMessage({
          invoice: inv,
          companyName: activeTenant.companyName,
          publicBaseUrl: baseUrl,
        });
        let delivered = false;
        if (whatsappManager.hasConnectedSession()) {
          delivered = await whatsappManager
            .sendText(matchedLead.jid || matchedLead.phone, reminderMsg)
            .catch(() => false);
        }
        const nowTime = getTimeStampShort();
        matchedLead.messages.push({
          id: `msg-inv-${Date.now()}-${remindedCount}`,
          sender: 'corretor',
          text: reminderMsg,
          timestamp: nowTime,
          mediaType: 'text',
          authorName: `Cobrança: ${actor}`,
          whatsappDelivered: delivered,
        });
        matchedLead.lastInteraction = `Hoje, ${nowTime}`;
        appendLeadActivity(matchedLead, {
          action: 'followup_sent',
          summary: `Lembrete de pagamento da fatura ${inv.id} (${formatBRL(inv.amount)}) enviado.`,
          actor,
        });
        remindedCount += 1;
      }
    }

    if (updatedCount > 0 || remindedCount > 0 || deletedCount > 0) {
      notifyStoreChanged();
    }

    res.json({
      updatedCount,
      remindedCount,
      deletedCount,
      skippedCount,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.post('/api/invoices/:id/remind', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'invoices_remind', 20, 60_000)) {
      res.status(429).json({ error: 'Muitos lembretes PIX enviados em sequência. Aguarde um instante.' });
      return;
    }
    const invoice = store.invoices.find((inv) => inv.id === req.params.id);
    if (!invoice) {
      res.status(404).json({ error: 'Fatura não encontrada.' });
      return;
    }
    if (invoice.status === 'pago') {
      res.status(409).json({ error: 'Esta fatura já está paga.' });
      return;
    }
    const activeTenant = getActiveTenant();
    const cfg = getTenantPlatformConfig(activeTenant.id);
    const force = Boolean((req.body as { force?: boolean } | undefined)?.force);
    if (!force && isWithinQuietHours(cfg.followUp.quietHoursStart, cfg.followUp.quietHoursEnd)) {
      res.status(409).json({
        error: `Horário de silêncio ativo (${cfg.followUp.quietHoursStart} às ${cfg.followUp.quietHoursEnd}). Confirme para enviar mesmo assim.`,
        code: 'QUIET_HOURS',
      });
      return;
    }

    const quotaGate = evaluateTenantQuotaGate(activeTenant, 'whatsapp_message', store.sessions.length);
    if (!quotaGate.allowed) {
      res.status(quotaGate.httpStatus).json({ error: quotaGate.reason, code: quotaGate.code });
      return;
    }

    const matchedLead = store.leads.find(
      (l) =>
        (invoice.leadId && l.id === invoice.leadId) ||
        l.name.trim().toLowerCase() === invoice.customerName.trim().toLowerCase(),
    );
    if (!matchedLead) {
      res.status(404).json({
        error: 'Nenhum lead vinculado a este cliente foi encontrado no CRM para envio no WhatsApp.',
      });
      return;
    }

    const baseUrl = resolvePublicBaseUrl(req);
    const reminderMsg = buildInvoiceReminderMessage({
      invoice,
      companyName: activeTenant.companyName,
      publicBaseUrl: baseUrl,
    });
    let delivered = false;
    if (whatsappManager.hasConnectedSession()) {
      delivered = await whatsappManager
        .sendText(matchedLead.jid || matchedLead.phone, reminderMsg)
        .catch(() => false);
    }

    const nowTime = getTimeStampShort();
    matchedLead.messages.push({
      id: `msg-inv-${Date.now()}`,
      sender: 'corretor',
      text: reminderMsg,
      timestamp: nowTime,
      mediaType: 'text',
      authorName: `Cobrança: ${resolveActorName(req)}`,
      whatsappDelivered: delivered,
    });
    matchedLead.lastInteraction = `Hoje, ${nowTime}`;
    appendLeadActivity(matchedLead, {
      action: 'followup_sent',
      summary: `Lembrete PIX da fatura ${invoice.id} (${formatBRL(invoice.amount)}) enviado.`,
      actor: resolveActorName(req),
    });
    notifyStoreChanged();

    res.json({
      whatsappDelivered: delivered,
      message: reminderMsg,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.patch('/api/invoices/:id', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'invoices_write', 40, 60_000)) {
      res.status(429).json({ error: 'Muitas atualizações de faturas seguidas. Aguarde um instante.' });
      return;
    }
    const invoice = store.invoices.find((inv) => inv.id === req.params.id);
    if (!invoice) {
      res.status(404).json({ error: 'Fatura não encontrada.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const validation = validateInvoicePatchInput(body);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const patch = validation.value;
    const previousStatus = invoice.status;
    const targetStatus = patch.status ?? invoice.status;

    const changingChargeIdentity =
      (patch.amount !== undefined && patch.amount !== invoice.amount) ||
      (patch.customerName !== undefined && patch.customerName !== invoice.customerName);
    if (changingChargeIdentity && targetStatus === 'pago') {
      res.status(409).json({
        error: 'Reabra a fatura como pendente antes de alterar o cliente ou o valor da cobrança.',
      });
      return;
    }

    if (patch.customerName !== undefined) invoice.customerName = patch.customerName;
    if (patch.description !== undefined) invoice.description = patch.description;
    if (patch.amount !== undefined) invoice.amount = patch.amount;
    if (patch.dueDate !== undefined) invoice.dueDate = patch.dueDate;

    if (changingChargeIdentity) {
      invoice.pixCode = buildPixCopyPaste(invoice.id, invoice.customerName, invoice.amount);
      invoice.boletoLine = `23793.38128 60083.013528 56000.063304 9 9935${String(Math.round(invoice.amount * 100)).padStart(10, '0')}`;
    }

    if (patch.status !== undefined && isValidInvoiceStatus(patch.status)) {
      invoice.status = patch.status;
      if (patch.status === 'pago') {
        if (previousStatus !== 'pago') {
          invoice.paidAt = formatCurrentLocalDateTime();
          invoice.paidVia = 'manual';
        }
      } else {
        delete invoice.paidAt;
        delete invoice.paidVia;
        delete invoice.pixEndToEndId;
        delete invoice.pixTxid;
        delete invoice.pixPayerName;
        delete invoice.pixProvider;
      }
    }
    if (previousStatus !== 'pago' && invoice.status === 'pago') {
      emitTenantWebhookEvent(store.activeTenantId, 'invoice.paid', {
        invoiceId: invoice.id,
        leadId: invoice.leadId || null,
        customerName: invoice.customerName,
        amountBRL: invoice.amount,
        paidAt: invoice.paidAt ?? new Date().toISOString(),
        paidVia: invoice.paidVia ?? 'manual',
        status: invoice.status,
      });
    }
    notifyStoreChanged();
    res.json(invoice);
  });

  app.delete('/api/invoices/:id', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'invoices_write', 25, 60_000)) {
      res.status(429).json({ error: 'Muitas exclusões de faturas seguidas. Aguarde um instante.' });
      return;
    }
    const idx = store.invoices.findIndex((inv) => inv.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Fatura não encontrada.' });
      return;
    }
    const force = req.query.force === 'true';
    const inv = store.invoices[idx];
    if (inv.status === 'pago' && !force) {
      res.status(409).json({
        error: 'Fatura já paga. Confirme a exclusão forçada caso deseje removê-la do histórico.',
        code: 'PAID_INVOICE',
      });
      return;
    }
    store.invoices.splice(idx, 1);
    notifyStoreChanged();
    res.json({ deletedId: inv.id });
  });

  // =========================================================================
  // PIX INSTANT CONFIRMATION WEBHOOK (INBOUND PSP + CONFIG + SIMULATOR)
  // =========================================================================

  async function processInboundPixWebhook(params: {
    tenantId: string;
    payload: unknown;
    rawBody: Buffer | string;
    headers: {
      signatureHeader?: string;
      tokenHeader?: string;
      asaasTokenHeader?: string;
      authorizationHeader?: string;
    };
    simulated?: boolean;
  }) {
    const config = getTenantPixWebhookConfig(params.tenantId);
    if (!config.enabled) {
      return {
        httpStatus: 403,
        body: {
          ok: false,
          error: 'Webhook de confirmação instantânea de PIX está desativado para este tenant.',
        },
      };
    }

    const secret = getTenantPixWebhookSecret(params.tenantId);
    const authCheck = verifyInboundPixWebhookAuth({
      rawBody: params.rawBody,
      secret,
      headers: params.headers,
    });

    if (!authCheck.valid) {
      const log = recordTenantPixWebhookLog(params.tenantId, {
        provider: config.provider,
        status: 'rejected_signature',
        simulated: params.simulated,
        message: authCheck.reason ?? 'Falha na autenticação do webhook PIX.',
      });
      return {
        httpStatus: 401,
        body: {
          ok: false,
          error: authCheck.reason ?? 'Assinatura ou token do webhook PIX inválido.',
          log,
        },
      };
    }

    const normalized = normalizeInboundPixPayload(params.payload, config.provider);
    if (!normalized) {
      return {
        httpStatus: 400,
        body: {
          ok: false,
          error:
            'Payload PIX inválido. Envie o formato BACEN/Efí (pix[]), Asaas, Mercado Pago, OpenPix ou JSON com invoiceId/txid e endToEndId.',
        },
      };
    }

    const tenantWorkspace = getTenantWorkspaceData(params.tenantId);
    if (!tenantWorkspace) {
      return {
        httpStatus: 404,
        body: { ok: false, error: 'Tenant não encontrado para reconciliação PIX.' },
      };
    }

    const processedIds = getTenantProcessedPixEndToEndIds(params.tenantId);
    const outcome = evaluatePixReconciliation({
      invoices: tenantWorkspace.invoices,
      event: normalized,
      processedEndToEndIds: processedIds,
      strictAmountCheck: config.strictAmountCheck,
    });

    let whatsappReceiptSent = false;

    if (outcome.status === 'confirmed' && outcome.invoice) {
      const invoice = outcome.invoice;
      if (config.autoMarkInvoicePaid) {
        invoice.status = 'pago';
        invoice.paidAt = `${new Date().toISOString().slice(0, 10)} ${getTimeStampShort()}`;
        invoice.paidVia = 'pix_webhook';
        invoice.pixEndToEndId = normalized.endToEndId;
        invoice.pixTxid = normalized.txid ?? invoice.id;
        invoice.pixPayerName = normalized.payerName ?? invoice.customerName;
        invoice.pixProvider = normalized.provider;
      }

      const linkedLead =
        (invoice.leadId ? tenantWorkspace.leads.find((l) => l.id === invoice.leadId) : undefined) ??
        tenantWorkspace.leads.find(
          (l) => l.name.trim().toLowerCase() === invoice.customerName.trim().toLowerCase(),
        );

      if (linkedLead && config.autoMoveLeadToClosed && linkedLead.stage !== 'fechado') {
        linkedLead.stage = 'fechado';
        linkedLead.lastInteraction = getTimeStampShort();
      }

      if (linkedLead && config.autoSendWhatsAppReceipt) {
        const receiptText = `Pagamento PIX confirmado instantaneamente! Recebemos ${formatBRL(
          normalized.amountBRL ?? invoice.amount,
        )} referente à fatura ${invoice.id} (${invoice.description}). Comprovante E2E: ${normalized.endToEndId}. Obrigado!`;

        let delivered = false;
        if (params.tenantId === store.activeTenantId && whatsappManager.hasConnectedSession()) {
          const targetJid = linkedLead.jid || phoneToWhatsAppJid(linkedLead.phone);
          delivered = await whatsappManager.sendText(targetJid, receiptText);
        }
        whatsappReceiptSent = delivered;
        linkedLead.messages.push({
          id: `msg-pix-${Date.now()}`,
          sender: 'ia',
          text: receiptText,
          timestamp: getTimeStampShort(),
          mediaType: 'text',
          whatsappDelivered: delivered,
        });
        linkedLead.lastInteraction = getTimeStampShort();
      }

      emitTenantWebhookEvent(params.tenantId, 'invoice.paid', {
        invoiceId: invoice.id,
        leadId: invoice.leadId || linkedLead?.id || null,
        customerName: invoice.customerName,
        payerName: normalized.payerName ?? invoice.customerName,
        amountBRL: normalized.amountBRL ?? invoice.amount,
        paidAt: invoice.paidAt ?? normalized.paidAt,
        paidVia: 'pix_webhook',
        pixProvider: normalized.provider,
        pixEndToEndId: normalized.endToEndId,
        pixTxid: normalized.txid ?? invoice.id,
        status: invoice.status,
      });

      const log = recordTenantPixWebhookLog(
        params.tenantId,
        {
          provider: normalized.provider,
          status: 'confirmed',
          invoiceId: invoice.id,
          txid: normalized.txid,
          endToEndId: normalized.endToEndId,
          amountBRL: normalized.amountBRL ?? invoice.amount,
          payerName: normalized.payerName ?? invoice.customerName,
          simulated: params.simulated,
          whatsappReceiptSent,
          message: outcome.reason,
        },
        normalized.endToEndId,
      );

      return {
        httpStatus: 200,
        body: {
          ok: true,
          status: 'confirmed',
          authMethod: authCheck.method,
          invoiceId: invoice.id,
          endToEndId: normalized.endToEndId,
          whatsappReceiptSent,
          invoice,
          log,
        },
      };
    }

    const log = recordTenantPixWebhookLog(params.tenantId, {
      provider: normalized.provider,
      status: outcome.status,
      invoiceId: outcome.invoice?.id ?? normalized.invoiceRef,
      txid: normalized.txid,
      endToEndId: normalized.endToEndId,
      amountBRL: normalized.amountBRL,
      payerName: normalized.payerName,
      simulated: params.simulated,
      message: outcome.reason,
    });

    return {
      httpStatus: outcome.status === 'amount_mismatch' ? 422 : 200,
      body: {
        ok: outcome.status === 'idempotent' || outcome.status === 'ignored',
        idempotent: outcome.status === 'idempotent',
        status: outcome.status,
        invoiceId: outcome.invoice?.id ?? normalized.invoiceRef,
        endToEndId: normalized.endToEndId,
        reason: outcome.reason,
        log,
      },
    };
  }

  app.get('/api/pix/webhook/config', (req: Request, res: Response) => {
    const tenant = getActiveTenant();
    const config = getTenantPixWebhookConfig(tenant.id);
    const logs = getTenantPixWebhookLogs(tenant.id);
    const baseUrl = resolvePublicBaseUrl(req);
    const sampleInvoice =
      store.invoices.find((inv) => inv.status !== 'pago') ??
      store.invoices[0] ?? {
        id: 'FAT-2026-085',
        customerName: 'Cliente Exemplo',
        amount: 1490,
      };
    res.json({
      config,
      logs,
      summary: computePixWebhookSummary(logs),
      providers: PIX_WEBHOOK_PROVIDERS,
      webhookUrl: `${baseUrl}/api/pix/webhook/${encodeURIComponent(tenant.slug)}`,
      samplePayload: buildSamplePixWebhookPayload(config.provider, sampleInvoice),
    });
  });

  app.put('/api/pix/webhook/config', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'pix_webhook_config', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações de webhook PIX em sequência. Aguarde um instante.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    let customSecret: string | undefined;
    if (typeof body.customSecret === 'string' && body.customSecret.trim()) {
      const candidate = body.customSecret.trim();
      if (candidate.length < 12 || /\s/.test(candidate)) {
        res.status(400).json({
          error: 'O segredo personalizado do webhook PIX deve ter ao menos 12 caracteres e sem espaços.',
        });
        return;
      }
      customSecret = candidate;
    }

    if (body.provider !== undefined && !isValidPixWebhookProvider(body.provider)) {
      res.status(400).json({ error: 'Provedor PIX inválido.' });
      return;
    }

    if (typeof body.stepUpProofToken === 'string' && body.stepUpProofToken.trim()) {
      const actorKey = req.authUser?.uid || req.ip || 'anon';
      const proofCheck = consumeStepUpProof({
        proofToken: body.stepUpProofToken,
        actorKey,
        action: 'pix_webhook_config',
      });
      if (!proofCheck.ok) {
        res.status(403).json({ error: proofCheck.error });
        return;
      }
    }

    const result = updateTenantPixWebhookConfig(store.activeTenantId, {
      enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
      provider: isValidPixWebhookProvider(body.provider) ? body.provider : undefined,
      autoMarkInvoicePaid:
        typeof body.autoMarkInvoicePaid === 'boolean' ? body.autoMarkInvoicePaid : undefined,
      autoMoveLeadToClosed:
        typeof body.autoMoveLeadToClosed === 'boolean' ? body.autoMoveLeadToClosed : undefined,
      autoSendWhatsAppReceipt:
        typeof body.autoSendWhatsAppReceipt === 'boolean'
          ? body.autoSendWhatsAppReceipt
          : undefined,
      strictAmountCheck:
        typeof body.strictAmountCheck === 'boolean' ? body.strictAmountCheck : undefined,
      customSecret,
    });

    recordSecurityEvent({
      kind: 'pix_config_change',
      severity: customSecret || result.rotatedSecret ? 'critical' : 'warning',
      ip: req.ip,
      route: '/api/pix/webhook/config',
      summary: `Configuração de webhook PIX atualizada (provedor: ${result.config.provider}, ativo: ${result.config.enabled ? 'sim' : 'não'}${result.rotatedSecret ? ', segredo rotacionado' : ''}).`,
    });

    res.json({
      config: result.config,
      rotatedSecret: result.rotatedSecret,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.delete('/api/pix/webhook/logs', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'pix_webhook_clear_logs', 10, 60_000)) {
      res.status(429).json({ error: 'Muitas limpezas de log PIX seguidas. Aguarde um minuto.' });
      return;
    }
    const modeRaw = typeof req.query.mode === 'string' ? req.query.mode.trim() : 'simulated';
    if (modeRaw !== 'simulated' && modeRaw !== 'all') {
      res.status(400).json({ error: 'Parâmetro mode inválido. Use simulated ou all.' });
      return;
    }
    const cleared = clearTenantPixWebhookLogs(store.activeTenantId, modeRaw);
    res.json({
      clearedCount: cleared.clearedCount,
      logs: cleared.logs,
      summary: computePixWebhookSummary(cleared.logs),
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.post('/api/pix/webhook/rotate-secret', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'pix_webhook_rotate', 10, 60_000)) {
      res.status(429).json({ error: 'Muitas rotações de segredo seguidas. Aguarde um minuto.' });
      return;
    }
    const { secret, config } = rotateTenantPixWebhookSecret(store.activeTenantId);
    res.json({
      secret,
      config,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.post('/api/pix/webhook/simulate', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'pix_webhook_simulate', 15, 60_000)) {
      res.status(429).json({ error: 'Muitas simulações de webhook PIX seguidas. Aguarde um instante.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const invoiceId = typeof body.invoiceId === 'string' ? body.invoiceId.trim() : '';
    const providerOverride = isValidPixWebhookProvider(body.provider)
      ? (body.provider as PixWebhookProviderId)
      : undefined;

    const targetInvoice =
      (invoiceId ? store.invoices.find((inv) => inv.id === invoiceId) : undefined) ??
      store.invoices.find((inv) => inv.status !== 'pago') ??
      store.invoices[0];

    if (!targetInvoice) {
      res.status(404).json({ error: 'Nenhuma fatura disponível para simular confirmação PIX.' });
      return;
    }

    const tenantId = store.activeTenantId;
    const config = getTenantPixWebhookConfig(tenantId);
    const provider = providerOverride ?? config.provider;
    const secret = getTenantPixWebhookSecret(tenantId);
    const e2eId = `E18236120${new Date().toISOString().replace(/\D/g, '').slice(0, 12)}s${Math.floor(100000 + Math.random() * 900000)}`;
    const samplePayload = buildSamplePixWebhookPayload(provider, targetInvoice, e2eId);
    const rawBody = Buffer.from(JSON.stringify(samplePayload), 'utf8');
    const signature = `sha256=${signPixWebhookPayload(rawBody, secret)}`;

    const outcome = await processInboundPixWebhook({
      tenantId,
      payload: samplePayload,
      rawBody,
      headers: { signatureHeader: signature },
      simulated: true,
    });

    res.status(outcome.httpStatus).json({
      ...outcome.body,
      samplePayload,
      signedHeaderPreview: `X-Pix-Signature: ${signature.slice(0, 24)}...`,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  const handlePublicPixWebhook = async (req: Request, res: Response) => {
    const tenantSlug = Array.isArray(req.params.tenantSlug)
      ? req.params.tenantSlug[0]
      : req.params.tenantSlug;
    const tenant = tenantSlug
      ? resolveTenantByIdentifierStrict(tenantSlug)
      : getActiveTenant();
    if (!tenant) {
      res.status(404).json({ ok: false, error: 'Tenant não encontrado para o endpoint de webhook PIX.' });
      return;
    }
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}), 'utf8');

    const signatureHeader =
      req.header('x-pix-signature') ??
      req.header('x-signature') ??
      req.header('x-webhook-signature') ??
      undefined;
    const tokenHeader = req.header('x-pix-token') ?? req.header('x-webhook-token') ?? undefined;
    const asaasTokenHeader = req.header('asaas-access-token') ?? undefined;
    const authorizationHeader = req.header('authorization') ?? undefined;

    const outcome = await processInboundPixWebhook({
      tenantId: tenant.id,
      payload: req.body,
      rawBody,
      headers: {
        signatureHeader,
        tokenHeader,
        asaasTokenHeader,
        authorizationHeader,
      },
      simulated: false,
    });

    res.status(outcome.httpStatus).json(outcome.body);
  };

  app.post('/api/pix/webhook', (req: Request, res: Response) => {
    void handlePublicPixWebhook(req, res);
  });

  app.post('/api/pix/webhook/:tenantSlug', (req: Request, res: Response) => {
    void handlePublicPixWebhook(req, res);
  });

  app.post('/api/sessions', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    if (!name) {
      res.status(400).json({ error: 'Informe o nome da sessão WhatsApp.' });
      return;
    }
    const sessionQuota = evaluateTenantQuotaGate(
      getActiveTenant(),
      'new_session',
      store.sessions.length,
    );
    if (!sessionQuota.allowed) {
      res.status(sessionQuota.httpStatus).json({ error: sessionQuota.reason, code: sessionQuota.code });
      return;
    }
    const id = `sess-${Date.now()}`;
    const session = {
      id,
      name,
      phone,
      status: 'desconectado' as const,
      lastSync: 'Pronto para conectar via Baileys',
      qrPayload: '',
      messagesToday: 0,
      engine: 'baileys' as const,
    };
    store.sessions.push(session);
    notifyStoreChanged();
    res.status(201).json(session);
  });

  app.patch('/api/sessions/:id', async (req: Request, res: Response) => {
    const sessionId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const session = store.sessions.find((s) => s.id === sessionId);
    if (!session) {
      res.status(404).json({ error: 'Sessão não encontrada.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const action = typeof body.action === 'string' ? body.action : '';
    const pairingPhone = typeof body.pairingPhone === 'string' ? body.pairingPhone.trim() : '';

    try {
      if (action === 'connect' || action === 'refresh_qr') {
        const updated = await whatsappManager.connectSession(session.id, {
          pairingPhone: pairingPhone || undefined,
        });
        res.json(updated);
        return;
      }
      if (action === 'disconnect') {
        const updated = await whatsappManager.disconnectSession(session.id, false);
        res.json(updated ?? session);
        return;
      }
      if (action === 'logout') {
        const updated = await whatsappManager.disconnectSession(session.id, true);
        res.json(updated ?? session);
        return;
      }
      if (action === 'set_account_type') {
        const accountType = body.accountType === 'personal' ? 'personal' : 'business';
        session.accountType = accountType;
        if (accountType === 'business' && !session.businessProfile) {
          session.businessProfile = {
            businessName: store.settings.companyName,
            category: getActiveNiche().sector,
          };
        }
        notifyStoreChanged();
        res.json(session);
        return;
      }
      if (action === 'sync_catalog') {
        const syncResult = await whatsappManager.syncBusinessCatalog(session.id);
        res.json({ session, syncResult });
        return;
      }
      res.status(400).json({ error: 'Ação de sessão inválida.' });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao atualizar sessão WhatsApp.',
      });
    }
  });

  // =========================================================================
  // WHATSAPP BUSINESS CATALOG & SALES RANKING ROUTES
  // =========================================================================

  app.get('/api/catalog', (_req: Request, res: Response) => {
    const tenantId = store.activeTenantId;
    const bizStatus = getWhatsAppBusinessStatus();
    const items = getTenantRankedCatalog(tenantId);
    const config = getTenantCatalogConfig(tenantId);
    res.json({
      isWhatsAppBusinessActive: bizStatus.isBusinessAccount,
      businessAccountSource: bizStatus.source,
      businessProfileName: bizStatus.businessProfileName ?? store.settings.companyName,
      items,
      config,
      summary: computeCatalogAnalyticsSummary(items),
      strategies: CATALOG_RANKING_STRATEGIES,
    });
  });

  app.post('/api/catalog/sync', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'catalog-sync', 10, 60_000)) {
      res.status(429).json({ error: 'Muitas sincronizações seguidas. Aguarde um minuto.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : undefined;
    try {
      const result = await whatsappManager.syncBusinessCatalog(sessionId);
      res.json({
        ...result,
        state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
      });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error ? err.message : 'Erro ao sincronizar catálogo do WhatsApp Business.',
      });
    }
  });

  app.put('/api/catalog/config', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'catalog-config', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas atualizações de configuração. Aguarde um instante.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const updated = updateTenantCatalogConfig(store.activeTenantId, {
      prioritizeBusinessCatalog:
        typeof body.prioritizeBusinessCatalog === 'boolean'
          ? body.prioritizeBusinessCatalog
          : undefined,
      rankingStrategy: typeof body.rankingStrategy === 'string' ? (body.rankingStrategy as never) : undefined,
      maxItemsInAiPrompt:
        body.maxItemsInAiPrompt !== undefined ? Number(body.maxItemsInAiPrompt) : undefined,
      autoSyncOnConnect:
        typeof body.autoSyncOnConnect === 'boolean' ? body.autoSyncOnConnect : undefined,
      autoDetectOfferMentions:
        typeof body.autoDetectOfferMentions === 'boolean'
          ? body.autoDetectOfferMentions
          : undefined,
      onlyInStock: typeof body.onlyInStock === 'boolean' ? body.onlyInStock : undefined,
    });
    res.json({
      config: updated,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.post('/api/catalog/items', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'catalog-items-write', 40, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações no catálogo. Aguarde um instante.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const validation = validateNewCatalogItemInput(body);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const created = addTenantCatalogItem(store.activeTenantId, {
      name: String(body.name),
      description: typeof body.description === 'string' ? body.description : '',
      category: typeof body.category === 'string' ? body.category : getActiveNiche().name,
      priceBRL: Number(body.priceBRL),
      retailerId: typeof body.retailerId === 'string' ? body.retailerId : undefined,
      productUrl: typeof body.productUrl === 'string' ? body.productUrl : undefined,
      imageUrl: typeof body.imageUrl === 'string' ? body.imageUrl : undefined,
      manualPriority: body.manualPriority !== undefined ? Number(body.manualPriority) : 70,
      availability: body.availability === 'out_of_stock' ? 'out_of_stock' : 'in_stock',
    });
    res.status(201).json({
      item: created,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.post('/api/catalog/items/bulk', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'catalog-items-bulk', 15, 60_000)) {
      res.status(429).json({ error: 'Muitas ações em lote no catálogo. Aguarde um instante.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const validation = validateBulkCatalogInput(body);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const { ids, action } = validation.value;
    let affectedCount = 0;
    const missingIds: string[] = [];

    for (const itemId of ids) {
      if (action === 'delete') {
        const deleted = deleteTenantCatalogItem(store.activeTenantId, itemId);
        if (deleted) affectedCount += 1;
        else missingIds.push(itemId);
        continue;
      }
      const patch =
        action === 'show'
          ? { isHidden: false }
          : action === 'hide'
            ? { isHidden: true }
            : action === 'in_stock'
              ? { availability: 'in_stock' as const }
              : { availability: 'out_of_stock' as const };
      const updated = updateTenantCatalogItem(store.activeTenantId, itemId, patch);
      if (updated) affectedCount += 1;
      else missingIds.push(itemId);
    }

    res.json({
      action,
      affectedCount,
      missingIds,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.patch('/api/catalog/items/:id', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'catalog-items-write', 40, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações no catálogo. Aguarde um instante.' });
      return;
    }
    const itemId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const validation = validateCatalogItemPatchInput(body);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const updated = updateTenantCatalogItem(store.activeTenantId, itemId, validation.value);
    if (!updated) {
      res.status(404).json({ error: 'Item do catálogo não encontrado.' });
      return;
    }
    res.json({
      item: updated,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.delete('/api/catalog/items/:id', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'catalog-items-write', 40, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações no catálogo. Aguarde um instante.' });
      return;
    }
    const itemId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const deleted = deleteTenantCatalogItem(store.activeTenantId, itemId);
    if (!deleted) {
      res.status(404).json({ error: 'Item do catálogo não encontrado.' });
      return;
    }
    res.json({
      deleted: true,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.post('/api/catalog/items/:id/event', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'catalog-items-event', 60, 60_000)) {
      res.status(429).json({ error: 'Muitos registros seguidos. Aguarde alguns segundos.' });
      return;
    }
    const itemId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (body.type !== 'sale' && body.type !== 'offer') {
      res.status(400).json({ error: 'Tipo de evento inválido. Use offer ou sale.' });
      return;
    }
    let amountBRL: number | undefined;
    if (body.amountBRL !== undefined) {
      const parsed = Number(body.amountBRL);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100_000_000) {
        res.status(400).json({ error: 'Valor da venda inválido.' });
        return;
      }
      amountBRL = parsed;
    }

    const updated =
      body.type === 'sale'
        ? recordCatalogItemSale(store.activeTenantId, itemId, amountBRL)
        : recordCatalogItemOffer(store.activeTenantId, itemId);

    if (!updated) {
      res.status(404).json({ error: 'Item do catálogo não encontrado.' });
      return;
    }
    res.json({
      item: updated,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.put('/api/settings', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    if (typeof body.companyName === 'string' && body.companyName.trim()) {
      store.settings.companyName = body.companyName.trim();
    }
    if (typeof body.botNiche === 'string' && body.botNiche.trim()) {
      store.settings.botNiche = body.botNiche.trim();
    }
    if (typeof body.systemPrompt === 'string' && body.systemPrompt.trim()) {
      store.settings.systemPrompt = body.systemPrompt.trim();
    }
    if (typeof body.geminiModel === 'string' && body.geminiModel.trim()) {
      store.settings.geminiModel = body.geminiModel.trim();
    }
    if (typeof body.simulateTyping === 'boolean') {
      store.settings.simulateTyping = body.simulateTyping;
    }
    if (typeof body.replyAudioWithAudio === 'boolean') {
      store.settings.replyAudioWithAudio = body.replyAudioWithAudio;
    }
    if (typeof body.ignoreGroups === 'boolean') {
      store.settings.ignoreGroups = body.ignoreGroups;
    }
    if (isValidVoice(body.ttsVoice)) {
      store.settings.ttsVoice = body.ttsVoice;
    }
    if (isValidTtsTone(body.ttsTone)) {
      store.settings.ttsTone = body.ttsTone;
    }
    if (body.ttsSpeed !== undefined) {
      store.settings.ttsSpeed = clampTtsSpeed(body.ttsSpeed);
    }
    if (typeof body.autoFollowUpHours === 'number' && body.autoFollowUpHours >= 1) {
      store.settings.autoFollowUpHours = Math.min(168, Math.round(body.autoFollowUpHours));
    }
    if (typeof body.publicBaseUrl === 'string' && body.publicBaseUrl.trim()) {
      store.settings.publicBaseUrl = body.publicBaseUrl.trim();
    }
    notifyStoreChanged();
    res.json(store.settings);
  });

  app.put('/api/tenant/google-setup', (req: Request, res: Response) => {
    const setup = updateActiveTenantGoogleSetup(req.body ?? {});
    res.json({
      setup,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.get('/api/tenant/tracking', (_req: Request, res: Response) => {
    res.json({ tracking: getActiveTenantTracking() });
  });

  app.put('/api/tenant/tracking', (req: Request, res: Response) => {
    const result = updateActiveTenantTracking(req.body ?? {});
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({
      tracking: result.tracking,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.post('/api/tenant/tracking/event', async (req: Request, res: Response) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const target = getActiveTenantGa4DispatchTarget();

    // Validate before attempting any outbound call
    const preview = sanitizeTrackingEventPayload(body);
    if (!preview.ok) {
      res.status(400).json({ error: preview.error });
      return;
    }

    let ga4MpDelivered = false;
    if (
      target.enabled &&
      target.apiSecret &&
      isValidGa4MeasurementId(target.measurementId)
    ) {
      try {
        const endpoint = new URL('https://www.google-analytics.com/mp/collect');
        endpoint.searchParams.set('measurement_id', target.measurementId);
        endpoint.searchParams.set('api_secret', target.apiSecret);
        const mpRes = await fetch(endpoint.toString(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(buildActiveTenantGa4MpPayload(preview.event)),
          signal: AbortSignal.timeout(4000),
        });
        ga4MpDelivered = mpRes.ok;
      } catch {
        ga4MpDelivered = false;
      }
    }

    const result = recordActiveTenantTrackingEvent(preview.event, {
      deliveredToGa4Mp: ga4MpDelivered,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({
      tracking: result.tracking,
      ga4MpDelivered,
    });
  });

  app.get('/api/admin/super-crm/tracking', requireSuperAdmin, (_req: Request, res: Response) => {
    res.json(getSuperCrmTrackingSnapshot());
  });

  app.put('/api/admin/super-crm/tracking/:tenantId', requireSuperAdmin, (req: Request, res: Response) => {
    const tenantId = String(req.params.tenantId || '').trim();
    if (!tenantId) {
      res.status(400).json({ error: 'tenantId é obrigatório.' });
      return;
    }
    const result = updateTenantTrackingById(tenantId, req.body ?? {});
    if (!result.ok) {
      res.status(result.statusCode || 400).json({ error: result.error });
      return;
    }
    res.json({
      tracking: result.tracking,
      snapshot: getSuperCrmTrackingSnapshot(),
    });
  });

  app.get(
    '/api/admin/super-crm/tracking/:tenantId/retargeting-blueprint',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const tenantId = String(req.params.tenantId || '').trim();
      const blueprint = getTenantRetargetingBlueprintById(tenantId);
      if (!blueprint) {
        res.status(404).json({ error: 'Tenant não encontrado.' });
        return;
      }
      res.json({ blueprint });
    },
  );

  app.post('/api/settings/tts-preview', async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const voice: TtsVoiceName = isValidVoice(body.voice) ? body.voice : store.settings.ttsVoice;
    const tone: TtsVoiceTone = isValidTtsTone(body.tone) ? body.tone : store.settings.ttsTone;
    const speed =
      body.speed !== undefined ? clampTtsSpeed(body.speed) : store.settings.ttsSpeed;
    const sampleText =
      typeof body.text === 'string' && body.text.trim().length > 0
        ? body.text.trim().slice(0, 320)
        : `Olá! Aqui é o assistente da ${store.settings.companyName || 'sua empresa'}. Posso te ajudar agora mesmo pelo WhatsApp?`;

    const activeKeys = getTenantAiKeys(store.activeTenantId);
    try {
      const wavBuffer = await synthesizeWithTenantOrEnv(activeKeys, sampleText, voice, tone, speed);
      const saved = await saveMediaBuffer(wavBuffer, 'audio/wav', 'tts-preview');
      res.json({
        audioUrl: saved.url,
        mimeType: 'audio/wav',
        voice,
        tone,
        speed,
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Não foi possível gerar a amostra de voz. Cadastre uma chave do Google Gemini em Chaves de API.';
      res.status(400).json({ error: message });
    }
  });

  app.put('/api/whatsapp/bot-mode', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'bot_mode_update', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações de modo do bot em sequência. Aguarde alguns segundos.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (!isValidWhatsAppConnectionMode(body.mode)) {
      res.status(400).json({ error: 'Selecione um modo válido: próprio número ou número exclusivo do bot.' });
      return;
    }
    const rawCommanders = Array.isArray(body.commanderNumbers)
      ? (body.commanderNumbers as BotCommanderNumberInput[])
      : undefined;

    const updated = updateTenantWhatsAppBotMode(store.activeTenantId, {
      mode: body.mode,
      commanderNumbers: rawCommanders,
    });
    if (!updated.ok) {
      res.status(400).json({ error: updated.error });
      return;
    }

    res.json({
      whatsappBotMode: updated.config,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.post('/api/whatsapp/bot-mode/test-command', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'bot_cmd_test', 30, 60_000)) {
      res.status(429).json({ error: 'Muitos testes de comando em sequência. Aguarde alguns segundos.' });
      return;
    }
    const validation = validateBotCommanderTestInput((req.body ?? {}) as Record<string, unknown>);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const result = applyBotCommanderMessage(
      store.activeTenantId,
      validation.value.commanderPhone,
      validation.value.text,
    );
    if (!result.handled) {
      res.status(400).json({ error: result.error || 'Não foi possível aplicar o comando.' });
      return;
    }
    res.json({
      handled: true,
      replyText: result.replyText,
      logEntry: result.logEntry,
      whatsappBotMode: result.config,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.delete('/api/whatsapp/bot-mode/instructions/:index', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'bot_cmd_delete', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas remoções de instrução em sequência. Aguarde alguns segundos.' });
      return;
    }
    const rawIdx = Array.isArray(req.params.index) ? req.params.index[0] : req.params.index;
    const index = Number(rawIdx);
    if (!Number.isInteger(index) || index < 0) {
      res.status(400).json({ error: 'Índice de instrução inválido.' });
      return;
    }
    const updated = removeCommanderInstruction(store.activeTenantId, index);
    if (!updated) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    res.json({
      whatsappBotMode: updated,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  // =========================================================================
  // TENANT MASCOT SALES TRAINER & CONVERSION BRAIN (/api/mascot-brain/*)
  // =========================================================================
  app.get('/api/mascot-brain', (_req: Request, res: Response) => {
    const active = getActiveTenant();
    res.json(getTenantMascotBrainWithReadiness(active.id, active.companyName));
  });

  app.put('/api/mascot-brain/profile', (req: Request, res: Response) => {
    try {
      const active = getActiveTenant();
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = updateTenantMascotProfile(
        active.id,
        {
          mascotName: typeof body.mascotName === 'string' ? body.mascotName : undefined,
          mascotId: typeof body.mascotId === 'string' ? (body.mascotId as never) : undefined,
          customFaceSpec: typeof body.customFaceSpec === 'string' ? body.customFaceSpec : undefined,
          roleTitle: typeof body.roleTitle === 'string' ? body.roleTitle : undefined,
          aggressionLevel:
            typeof body.aggressionLevel === 'string' ? (body.aggressionLevel as never) : undefined,
          salesFrameworks: Array.isArray(body.salesFrameworks)
            ? (body.salesFrameworks as never[])
            : undefined,
          conversionGoal:
            typeof body.conversionGoal === 'string' ? (body.conversionGoal as never) : undefined,
          closingOfferHook:
            typeof body.closingOfferHook === 'string' ? body.closingOfferHook : undefined,
          checkoutOrPixInstruction:
            typeof body.checkoutOrPixInstruction === 'string'
              ? body.checkoutOrPixInstruction
              : undefined,
          forbiddenTopics: Array.isArray(body.forbiddenTopics)
            ? body.forbiddenTopics.filter((v): v is string => typeof v === 'string')
            : undefined,
          enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
          ...sanitizeMascotVoicePatch(body),
        },
        active.companyName,
      );
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Falha ao salvar perfil do mascote.' });
    }
  });

  app.post('/api/mascot-brain/commands', (req: Request, res: Response) => {
    try {
      const active = getActiveTenant();
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = addTenantMascotCommand(
        active.id,
        {
          commandText: String(body.commandText ?? ''),
          priority: typeof body.priority === 'string' ? (body.priority as never) : undefined,
          category: typeof body.category === 'string' ? (body.category as never) : undefined,
        },
        active.companyName,
      );
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Falha ao adicionar ordem.' });
    }
  });

  app.patch('/api/mascot-brain/commands/:id', (req: Request, res: Response) => {
    try {
      const active = getActiveTenant();
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = updateTenantMascotCommand(active.id, String(req.params.id || ''), {
        active: typeof body.active === 'boolean' ? body.active : undefined,
        priority: typeof body.priority === 'string' ? (body.priority as never) : undefined,
        commandText: typeof body.commandText === 'string' ? body.commandText : undefined,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Falha ao atualizar ordem.' });
    }
  });

  app.delete('/api/mascot-brain/commands/:id', (req: Request, res: Response) => {
    const active = getActiveTenant();
    res.json(deleteTenantMascotCommand(active.id, String(req.params.id || '')));
  });

  app.post('/api/mascot-brain/commands/bulk', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'mascot_commands_bulk', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas ações em lote em sequência. Aguarde alguns segundos.' });
      return;
    }
    const validation = validateBulkStudioIds(
      (req.body ?? {}) as Record<string, unknown>,
      new Set<BulkToggleDeleteAction>(['enable', 'disable', 'delete']),
      'ordens',
    );
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const active = getActiveTenant();
    res.json(bulkUpdateTenantMascotCommands(active.id, validation.value.ids, validation.value.action));
  });

  app.post('/api/mascot-brain/materials/text', (req: Request, res: Response) => {
    try {
      const active = getActiveTenant();
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = addTenantTextOrPresetMaterial(
        active.id,
        {
          presetId: typeof body.presetId === 'string' ? body.presetId : undefined,
          title: typeof body.title === 'string' ? body.title : undefined,
          type: typeof body.type === 'string' ? (body.type as never) : undefined,
          summary: typeof body.summary === 'string' ? body.summary : undefined,
          content: typeof body.content === 'string' ? body.content : undefined,
        },
        active.companyName,
      );
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Falha ao salvar material.' });
    }
  });

  app.post('/api/mascot-brain/materials/file', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'mascot_upload_file', 15, 60_000)) {
      res.status(429).json({ error: 'Muitos uploads em sequência. Aguarde alguns segundos.' });
      return;
    }
    try {
      const active = getActiveTenant();
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = ingestTenantUploadedFile(
        active.id,
        {
          fileName: String(body.fileName ?? ''),
          mimeType: typeof body.mimeType === 'string' ? body.mimeType : undefined,
          base64Content: String(body.base64Content ?? ''),
          title: typeof body.title === 'string' ? body.title : undefined,
          type: typeof body.type === 'string' ? (body.type as never) : undefined,
        },
        active.companyName,
      );
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Falha ao processar arquivo.' });
    }
  });

  app.post('/api/mascot-brain/materials/url', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'mascot_ingest_url', 10, 60_000)) {
      res.status(429).json({ error: 'Muitas leituras de site em sequência. Aguarde alguns segundos.' });
      return;
    }
    try {
      const active = getActiveTenant();
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await ingestTenantWebsiteUrl(
        active.id,
        {
          url: String(body.url ?? ''),
          title: typeof body.title === 'string' ? body.title : undefined,
          type: typeof body.type === 'string' ? (body.type as never) : 'site',
        },
        active.companyName,
      );
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Falha ao absorver site.' });
    }
  });

  app.patch('/api/mascot-brain/materials/:id', (req: Request, res: Response) => {
    try {
      const active = getActiveTenant();
      const body = (req.body ?? {}) as Record<string, unknown>;
      res.json(
        toggleTenantMaterial(active.id, String(req.params.id || ''), body.enabled !== false),
      );
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Falha ao atualizar material.' });
    }
  });

  app.delete('/api/mascot-brain/materials/:id', (req: Request, res: Response) => {
    const active = getActiveTenant();
    res.json(deleteTenantMaterial(active.id, String(req.params.id || '')));
  });

  app.post('/api/mascot-brain/materials/bulk', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'mascot_materials_bulk', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas ações em lote em sequência. Aguarde alguns segundos.' });
      return;
    }
    const validation = validateBulkStudioIds(
      (req.body ?? {}) as Record<string, unknown>,
      new Set<BulkToggleDeleteAction>(['enable', 'disable', 'delete']),
      'materiais',
    );
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const active = getActiveTenant();
    res.json(bulkUpdateTenantMaterials(active.id, validation.value.ids, validation.value.action));
  });

  app.post('/api/mascot-brain/objections', (req: Request, res: Response) => {
    try {
      const active = getActiveTenant();
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = addTenantObjection(
        active.id,
        {
          triggerPhrase: String(body.triggerPhrase ?? ''),
          triggerKeywords: Array.isArray(body.triggerKeywords)
            ? body.triggerKeywords.filter((v): v is string => typeof v === 'string')
            : undefined,
          winningResponse: String(body.winningResponse ?? ''),
          closingQuestion: typeof body.closingQuestion === 'string' ? body.closingQuestion : undefined,
        },
        active.companyName,
      );
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Falha ao cadastrar objeção.' });
    }
  });

  app.patch('/api/mascot-brain/objections/:id', (req: Request, res: Response) => {
    try {
      const active = getActiveTenant();
      const body = (req.body ?? {}) as Record<string, unknown>;
      res.json(
        toggleTenantObjection(active.id, String(req.params.id || ''), body.enabled !== false),
      );
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Falha ao atualizar objeção.' });
    }
  });

  app.delete('/api/mascot-brain/objections/:id', (req: Request, res: Response) => {
    const active = getActiveTenant();
    res.json(deleteTenantObjection(active.id, String(req.params.id || '')));
  });

  app.post('/api/mascot-brain/objections/bulk', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'mascot_objections_bulk', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas ações em lote em sequência. Aguarde alguns segundos.' });
      return;
    }
    const validation = validateBulkStudioIds(
      (req.body ?? {}) as Record<string, unknown>,
      new Set<BulkToggleDeleteAction>(['enable', 'disable', 'delete']),
      'objeções',
    );
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const active = getActiveTenant();
    res.json(bulkUpdateTenantObjections(active.id, validation.value.ids, validation.value.action));
  });

  app.delete('/api/mascot-brain/sparring', (_req: Request, res: Response) => {
    const active = getActiveTenant();
    res.json(clearTenantSparringHistory(active.id));
  });

  app.post('/api/mascot-brain/sparring', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'mascot_sparring_test', 25, 60_000)) {
      res.status(429).json({ error: 'Muitos testes na arena em sequência. Aguarde alguns segundos.' });
      return;
    }
    const active = getActiveTenant();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const buyerMessage = sanitizeStudioText(body.buyerMessage, 800);
    if (buyerMessage.length < 2) {
      res.status(400).json({ error: 'Escreva a mensagem do lead para testar o seu mascote.' });
      return;
    }

    const { brain } = getTenantMascotBrainWithReadiness(active.id, active.companyName);
    const assembled = buildMascotSalesBrainPromptBlock(brain, buyerMessage);
    const activeKeys = getTenantAiKeys(active.id);
    const bizStatus = getWhatsAppBusinessStatus();

    const syntheticLead: Lead = {
      id: 'sparring_lead',
      name: typeof body.buyerName === 'string' && body.buyerName.trim() ? body.buyerName.trim() : 'Lead Simulado',
      phone: '5511999990000',
      category: store.leads[0]?.category || 'geral',
      creditAmount: store.leads[0]?.creditAmount || 2500,
      termMonths: 12,
      stage: 'qualificado',
      aiPaused: false,
      lastInteraction: new Date().toISOString(),
      notes: 'Simulação na Arena de Conversão do Mascote.',
      messages: [],
    };

    let mascotReply = '';
    let providerUsed = 'Motor Local de Playbook';

    try {
      const liveRes = await generateTenantAwareReply(activeKeys, syntheticLead, store.settings, {
        text: buyerMessage,
        businessCatalog: {
          isBusinessAccount: bizStatus.isBusinessAccount,
          businessProfileName: bizStatus.businessProfileName,
          items: getTenantCatalogItems(active.id),
          config: getTenantCatalogConfig(active.id),
        },
        tenantKnowledge: getTenantKnowledgeBase(active.id),
        commanderInstructionsBlock: assembled.promptBlock,
      });
      mascotReply = liveRes.text.trim();
      providerUsed = liveRes.providerUsed;
    } catch {
      // Deterministic trained fallback built directly from tenant's matched objection + RAG excerpt + closing hook
      const matchedObjs = matchSalesObjections(brain.objections, buyerMessage);
      const ragHits = retrieveRelevantKnowledgePassages(brain.materials, buyerMessage, 1);
      const parts: string[] = [];
      if (matchedObjs.length > 0) {
        parts.push(matchedObjs[0]!.winningResponse);
        if (matchedObjs[0]!.closingQuestion) parts.push(matchedObjs[0]!.closingQuestion);
      } else {
        if (ragHits.length > 0) {
          parts.push(
            `Ótima pergunta! Segundo nossa base (${ragHits[0]!.materialTitle}), ${ragHits[0]!.excerpt.slice(0, 170)}.`,
          );
        } else {
          parts.push(`Perfeito! Aqui na ${active.companyName} conseguimos resolver isso hoje mesmo para você.`);
        }
        parts.push(
          brain.profile.closingOfferHook ||
            'Prefere garantir agora no PIX com condição especial ou parcelar no cartão?',
        );
      }
      mascotReply = parts.join(' ').trim();
    }

    const conversionSignals = analyzeSparringConversionSignals(
      mascotReply,
      assembled.matchedObjections.length,
    );

    const saved = recordTenantSparringTurn(
      active.id,
      {
        buyerMessage,
        mascotReply,
        providerUsed,
        citedMaterialTitles: assembled.citedMaterialTitles,
        matchedObjections: assembled.matchedObjections,
        appliedCommandsCount: assembled.appliedCommandsCount,
        conversionSignals,
      },
      active.companyName,
    );

    res.json(saved);
  });

  // =========================================================================
  // Developer Portal, API Docs, OpenAPI 3.1, Scoped Tokens & Add-ons Studio
  // =========================================================================
  const buildDevPortalResponse = (req: Request) => {
    const active = getActiveTenant();
    const proto = req.header('x-forwarded-proto') || req.protocol || 'http';
    const host = req.header('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
    const fallbackBaseUrl = process.env.APP_URL?.trim() || `${proto}://${host}`;
    const snapshot = getTenantDevPortalSnapshot(active.id, fallbackBaseUrl);
    const platformCfg = getTenantPlatformConfig(active.id);
    const pixCfg = getTenantPixWebhookConfig(active.id);
    const hasFirebaseCfg = fs.existsSync(path.resolve(process.cwd(), 'firebase-applet-config.json'));

    return {
      ...snapshot,
      diagnostics: {
        nodeVersion: process.version,
        platform: process.platform,
        activeTenantId: active.id,
        activeTenantSlug: active.slug,
        activeCompanyName: active.companyName,
        registeredEndpointsCount: DEV_API_ENDPOINTS.length,
        mcpEndpointPath: '/api/mcp/rpc',
        openApiSpecPath: '/api/dev-portal/openapi.json',
        integrationsConfigured: {
          geminiApiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
          firebaseWebConfig: hasFirebaseCfg,
          whatsappConnected: store.sessions.some((s) => s.status === 'conectado'),
          mcpEnabled: Boolean(platformCfg.mcp?.enabled),
          externalStockConfigured: Boolean(platformCfg.externalStock?.apiUrl?.trim()),
          pixWebhookConfigured: Boolean(pixCfg.enabled),
        },
      },
    };
  };

  app.get('/api/dev-portal/state', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'dev_portal_read', 90, 60_000)) {
      res.status(429).json({ error: 'Muitas consultas ao ambiente dev. Aguarde um instante.' });
      return;
    }
    res.json(buildDevPortalResponse(req));
  });

  app.get('/api/dev-portal/openapi.json', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'dev_portal_openapi', 60, 60_000)) {
      res.status(429).json({ error: 'Muitos downloads do contrato OpenAPI. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const proto = req.header('x-forwarded-proto') || req.protocol || 'http';
    const host = req.header('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
    const fallbackBaseUrl = process.env.APP_URL?.trim() || `${proto}://${host}`;
    const snapshot = getTenantDevPortalSnapshot(active.id, fallbackBaseUrl);
    const baseUrl = snapshot.settings.publicBaseUrl || fallbackBaseUrl;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.json(buildOpenApiSpecDocument(baseUrl));
  });

  app.put('/api/dev-portal/settings', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'dev_portal_settings', 25, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações no ambiente dev. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const body = (req.body ?? {}) as Partial<DevEnvironmentSettings>;
    const updated = updateTenantDevSettings(active.id, body);
    if (!updated.ok) {
      res.status(400).json({ error: updated.errors.join(' '), errors: updated.errors });
      return;
    }
    res.json(buildDevPortalResponse(req));
  });

  app.post('/api/dev-portal/tokens', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'dev_portal_token_create', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas chaves criadas em sequência. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const body = (req.body ?? {}) as {
      name?: string;
      scopes?: DevTokenScope[];
      environment?: DevEnvironmentMode;
    };
    const created = createTenantDevToken(active.id, {
      name: String(body.name ?? ''),
      scopes: Array.isArray(body.scopes) ? body.scopes : [],
      environment: body.environment,
    });
    if (!created.ok) {
      res.status(400).json({ error: created.error });
      return;
    }
    res.status(201).json({
      token: created.token,
      plaintextTokenOnce: created.plaintextTokenOnce,
      ...buildDevPortalResponse(req),
    });
  });

  app.post('/api/dev-portal/tokens/bulk', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'dev_portal_token_bulk', 15, 60_000)) {
      res.status(429).json({ error: 'Muitas revogações em lote. Aguarde um instante.' });
      return;
    }
    const validation = validateBulkDevIds(
      (req.body ?? {}) as Record<string, unknown>,
      BULK_DEV_TOKEN_ACTIONS,
      'chaves dev',
    );
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const active = getActiveTenant();
    const affectedCount = bulkDeleteTenantDevTokens(active.id, validation.ids);
    if (affectedCount === 0) {
      res.status(404).json({ error: 'Nenhuma chave dev correspondente foi encontrada.' });
      return;
    }
    res.json({ affectedCount, ...buildDevPortalResponse(req) });
  });

  app.delete('/api/dev-portal/tokens/:id', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'dev_portal_token_delete', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas revogações em sequência. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const deleted = deleteTenantDevToken(active.id, String(req.params.id || ''));
    if (!deleted) {
      res.status(404).json({ error: 'Chave dev não encontrada.' });
      return;
    }
    res.json({ deleted: true, ...buildDevPortalResponse(req) });
  });

  app.post('/api/dev-portal/addons', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'dev_portal_addon_create', 25, 60_000)) {
      res.status(429).json({ error: 'Muitos Add-ons criados em sequência. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const body = (req.body ?? {}) as DevAddonInput;
    const created = createTenantDevAddon(active.id, body);
    if (!created.ok) {
      res.status(400).json({ error: created.errors.join(' '), errors: created.errors });
      return;
    }
    res.status(201).json({
      addon: created.addon,
      signingSecretOnce: created.signingSecretOnce,
      ...buildDevPortalResponse(req),
    });
  });

  app.post('/api/dev-portal/addons/bulk', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'dev_portal_addon_bulk', 15, 60_000)) {
      res.status(429).json({ error: 'Muitas ações em lote em Add-ons. Aguarde um instante.' });
      return;
    }
    const validation = validateBulkDevIds(
      (req.body ?? {}) as Record<string, unknown>,
      BULK_DEV_ADDON_ACTIONS,
      'add-ons',
    );
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const active = getActiveTenant();
    const affectedCount = bulkMutateTenantDevAddons(active.id, validation.ids, validation.action);
    if (affectedCount === 0) {
      res.status(404).json({ error: 'Nenhum Add-on correspondente foi encontrado.' });
      return;
    }
    res.json({ affectedCount, action: validation.action, ...buildDevPortalResponse(req) });
  });

  app.patch('/api/dev-portal/addons/:id', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'dev_portal_addon_patch', 40, 60_000)) {
      res.status(429).json({ error: 'Muitas atualizações de Add-ons. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const body = (req.body ?? {}) as Partial<DevAddonInput> & { enabled?: boolean };
    const updated = updateTenantDevAddon(active.id, String(req.params.id || ''), body);
    if (!updated.ok) {
      const notFound = updated.errors.some((e) => e.toLowerCase().includes('não encontrado'));
      res.status(notFound ? 404 : 400).json({ error: updated.errors.join(' '), errors: updated.errors });
      return;
    }
    res.json({ addon: updated.addon, ...buildDevPortalResponse(req) });
  });

  app.post('/api/dev-portal/addons/:id/rotate-secret', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'dev_portal_addon_rotate', 15, 60_000)) {
      res.status(429).json({ error: 'Muitas rotações de segredo em sequência. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const rotated = rotateTenantDevAddonSecret(active.id, String(req.params.id || ''));
    if (!rotated.ok) {
      res.status(404).json({ error: rotated.error });
      return;
    }
    res.json({
      addon: rotated.addon,
      signingSecretOnce: rotated.signingSecretOnce,
      ...buildDevPortalResponse(req),
    });
  });

  app.delete('/api/dev-portal/addons/:id', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'dev_portal_addon_delete', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas remoções de Add-ons em sequência. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const deleted = deleteTenantDevAddon(active.id, String(req.params.id || ''));
    if (!deleted) {
      res.status(404).json({ error: 'Add-on não encontrado.' });
      return;
    }
    res.json({ deleted: true, ...buildDevPortalResponse(req) });
  });

  app.post('/api/dev-portal/addons/:id/test', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'dev_portal_addon_test', 20, 60_000)) {
      res.status(429).json({ error: 'Muitos pings de Add-on em pouco tempo. Aguarde alguns segundos.' });
      return;
    }
    const active = getActiveTenant();
    const tested = await testTenantDevAddonEndpoint(active.id, String(req.params.id || ''));
    if (!tested.ok) {
      res.status(404).json({ error: tested.error });
      return;
    }
    res.json({
      addon: tested.addon,
      result: tested.result,
      ...buildDevPortalResponse(req),
    });
  });

  // ── Developer Add-on Creator Studio & Marketplace ───────────────────────────
  const toPublicAddonView = <T extends { sourceFiles?: Array<{ language: string }> }>(addon: T) => {
    const { sourceFiles, ...rest } = addon;
    return {
      ...rest,
      sourceFileCount: sourceFiles?.length ?? 0,
      sourceLanguages: Array.from(new Set((sourceFiles || []).map((f) => f.language))),
    };
  };

  const buildMarketplaceSummary = () => {
    const active = getActiveTenant();
    const published = listPublishedMarketplaceAddons().map(toPublicAddonView);
    const subscriptions = listTenantAddonSubscriptions(active.id);
    return { addons: published, subscriptions };
  };

  app.get('/api/marketplace/addons', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_read', 90, 60_000)) {
      res.status(429).json({ error: 'Muitas consultas ao Marketplace. Aguarde um instante.' });
      return;
    }
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const category =
      typeof req.query.category === 'string' ? (req.query.category as AddonCategory | 'all') : 'all';
    const pricing =
      typeof req.query.pricing === 'string' ? (req.query.pricing as AddonPricingModel | 'all') : 'all';
    const active = getActiveTenant();
    const addons = listPublishedMarketplaceAddons({ search, category, pricing }).map(toPublicAddonView);
    const subscriptions = listTenantAddonSubscriptions(active.id);
    res.json({ addons, subscriptions });
  });

  app.get('/api/dev/marketplace/my-addons', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_dev_read', 60, 60_000)) {
      res.status(429).json({ error: 'Muitas consultas ao Estúdio do Dev. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const isSuperAdmin = Boolean(req.authUser?.isSuperAdmin);
    const addons = listCreatorMarketplaceAddons(active.id, isSuperAdmin);
    const allSubs = listAllAddonSubscriptions();
    const stats = computeCreatorMarketplaceStats(addons, allSubs, active.id);
    res.json({
      addons,
      stats,
      isSuperAdmin,
    });
  });

  app.post('/api/dev/marketplace/addons', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_dev_create', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas criações de add-ons em sequência. Aguarde um minuto.' });
      return;
    }
    const active = getActiveTenant();
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const result = createMarketplaceAddonDraft({
      ownerTenantId: active.id,
      authorEmail: req.authUser?.email || active.ownerEmail || 'dev@parceiro.local',
      payload: body,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.errors[0], errors: result.errors });
      return;
    }
    res.status(201).json({
      addon: result.addon,
      ...buildMarketplaceSummary(),
    });
  });

  app.patch('/api/dev/marketplace/addons/:id', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_dev_update', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas atualizações em sequência. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const isSuperAdmin = Boolean(req.authUser?.isSuperAdmin);
    const result = updateMarketplaceAddonDraft({
      addonId: String(req.params.id || ''),
      ownerTenantId: active.id,
      isSuperAdmin,
      payload: req.body,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.errors[0], errors: result.errors });
      return;
    }
    res.json({
      addon: result.addon,
      ...buildMarketplaceSummary(),
    });
  });

  app.post('/api/dev/marketplace/addons/:id/submit', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_dev_submit', 20, 60_000)) {
      res.status(429).json({ error: 'Muitos envios para revisão. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const isSuperAdmin = Boolean(req.authUser?.isSuperAdmin);
    const result = submitMarketplaceAddonForReview({
      addonId: String(req.params.id || ''),
      ownerTenantId: active.id,
      isSuperAdmin,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({
      addon: result.addon,
      ...buildMarketplaceSummary(),
    });
  });

  app.delete('/api/dev/marketplace/addons/:id', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_dev_delete', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas exclusões em sequência. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const isSuperAdmin = Boolean(req.authUser?.isSuperAdmin);
    const result = deleteMarketplaceAddon({
      addonId: String(req.params.id || ''),
      ownerTenantId: active.id,
      isSuperAdmin,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ deleted: true, ...buildMarketplaceSummary() });
  });

  app.post('/api/marketplace/addons/:id/subscribe', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_subscribe', 25, 60_000)) {
      res.status(429).json({ error: 'Muitas contratações em sequência. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const result = subscribeTenantToAddon({
      tenantId: active.id,
      tenantName: active.companyName,
      addonId: String(req.params.id || ''),
      configValues: body.configValues,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({
      subscription: result.subscription,
      addon: result.addon,
      ...buildMarketplaceSummary(),
    });
  });

  app.patch('/api/marketplace/subscriptions/:id/config', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_sub_config', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações de configuração. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const result = updateTenantAddonConfig({
      tenantId: active.id,
      subscriptionId: String(req.params.id || ''),
      configValues: body.configValues,
    });
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json({
      subscription: result.subscription,
      ...buildMarketplaceSummary(),
    });
  });

  app.post('/api/marketplace/subscriptions/:id/cancel', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_sub_cancel', 20, 60_000)) {
      res.status(429).json({ error: 'Muitos cancelamentos em sequência. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const result = cancelTenantAddonSubscription({
      tenantId: active.id,
      subscriptionId: String(req.params.id || ''),
    });
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json({
      subscription: result.subscription,
      ...buildMarketplaceSummary(),
    });
  });

  // ── Marketplace: Vagas para Freelancers, Perfis & Avaliações Mútuas ─────────
  app.get('/api/marketplace/talent', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_talent_read', 90, 60_000)) {
      res.status(429).json({ error: 'Muitas consultas ao mural de talentos. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const isSuperAdmin = Boolean(req.authUser?.isSuperAdmin);
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const snapshot = getTalentMarketplaceSnapshot({
      viewerTenantId: active.id,
      viewerTenantName: active.companyName,
      isSuperAdmin,
      category,
      search,
    });
    res.json(snapshot);
  });

  app.post('/api/marketplace/talent/jobs', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_talent_job_create', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas publicações de vagas em sequência. Aguarde um minuto.' });
      return;
    }
    const active = getActiveTenant();
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const result = createTenantJob(active.id, active.companyName, body);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ job: result.job });
  });

  app.delete('/api/marketplace/talent/jobs/:id', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_talent_job_delete', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas exclusões em sequência. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const isSuperAdmin = Boolean(req.authUser?.isSuperAdmin);
    const result = deleteTenantJob(active.id, isSuperAdmin, String(req.params.id || ''));
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ deleted: true });
  });

  app.post('/api/marketplace/talent/jobs/:id/apply', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_talent_apply', 25, 60_000)) {
      res.status(429).json({ error: 'Muitas candidaturas em sequência. Aguarde um minuto.' });
      return;
    }
    const active = getActiveTenant();
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const result = applyToTenantJob(active.id, String(req.params.id || ''), body);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ application: result.application });
  });

  app.post('/api/marketplace/talent/jobs/:id/applications/:appId/accept', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_talent_accept', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas ações em sequência. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const isSuperAdmin = Boolean(req.authUser?.isSuperAdmin);
    const result = acceptJobApplication(
      active.id,
      isSuperAdmin,
      String(req.params.id || ''),
      String(req.params.appId || ''),
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ job: result.job, application: result.application });
  });

  app.post('/api/marketplace/talent/jobs/:id/complete', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_talent_complete', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas ações em sequência. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const isSuperAdmin = Boolean(req.authUser?.isSuperAdmin);
    const result = completeTenantJob(active.id, isSuperAdmin, String(req.params.id || ''));
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ job: result.job });
  });

  app.post('/api/marketplace/talent/freelancers', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_talent_profile_upsert', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas atualizações de perfil em sequência. Aguarde um minuto.' });
      return;
    }
    const active = getActiveTenant();
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const result = upsertFreelancerProfile(active.id, body);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(result.created ? 201 : 200).json({ freelancer: result.freelancer, created: result.created });
  });

  app.post('/api/marketplace/talent/reviews', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_talent_review_create', 25, 60_000)) {
      res.status(429).json({ error: 'Muitas avaliações enviadas em sequência. Aguarde um minuto.' });
      return;
    }
    const active = getActiveTenant();
    const isSuperAdmin = Boolean(req.authUser?.isSuperAdmin);
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const result = createMutualReview(active.id, active.companyName, isSuperAdmin, body);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ review: result.review });
  });

  // ── Marketplace Público de Freelas (Chamados Rápidos + Escrow 3 dias) ───────
  const escrowSweepTimer = setInterval(() => {
    try {
      runEscrowAutoReleaseSweep();
    } catch {
      // ignore background sweep error
    }
  }, 60_000);
  if (typeof escrowSweepTimer.unref === 'function') {
    escrowSweepTimer.unref();
  }

  app.get('/api/public/affiliates/program', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'public_affiliates_read', 120, 60_000)) {
      res.status(429).json({ error: 'Muitas consultas ao programa de afiliados. Aguarde um instante.' });
      return;
    }
    const activePartnersCount = store.partners.filter((p) => p.status === 'ativo').length;
    res.json({
      tiers: AFFILIATE_TIERS,
      activePartnersCount,
      startingCommissionPercent: AFFILIATE_TIERS[0].commissionRatePercent,
      maxCommissionPercent: AFFILIATE_TIERS[AFFILIATE_TIERS.length - 1].commissionRatePercent,
      payoutMethod: 'PIX mensal',
      cookieAttributionNote: 'Vínculo registrado via parâmetro ?ref=CODIGO na visita e no cadastro.',
    });
  });

  const affiliateRegistrationIps = new Map<string, { ip: string; createdAt: string }>();

  app.post('/api/public/affiliates/register', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'public_affiliates_register', 10, 60_000)) {
      res.status(429).json({ error: 'Muitas tentativas de cadastro em sequência. Aguarde um minuto.' });
      return;
    }
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const check = validatePublicAffiliateRegistration(req.body);
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }

    const contentCheck = inspectTextContentSafety(
      `${check.data.name}\n${check.data.city || ''}\n${check.data.referralCode || ''}`,
    );
    if (contentCheck.blocked) {
      recordSecurityEvent({
        kind: 'blocked_content',
        severity: 'warning',
        ip: clientIp,
        route: '/api/public/affiliates/register',
        summary: contentCheck.primaryMessage || 'Texto bloqueado no cadastro de afiliado.',
        countsAsViolation: true,
      });
      res.status(400).json({ error: contentCheck.primaryMessage || 'Dados inválidos.' });
      return;
    }

    const fraudCheck = evaluateAffiliateAntiFraud(
      {
        email: check.data.email,
        whatsapp: check.data.whatsapp,
        pixKey: check.data.pixKey,
        clientIp,
      },
      store.partners.map((p) => {
        const meta = affiliateRegistrationIps.get(p.email.trim().toLowerCase());
        return {
          email: p.email,
          whatsapp: p.whatsapp,
          pixKey: p.pixKey,
          registeredIp: meta?.ip,
          createdAt: meta?.createdAt || p.createdAt,
        };
      }),
    );
    if (!fraudCheck.allowed) {
      if (fraudCheck.code !== 'duplicate_email') {
        recordSecurityEvent({
          kind: 'anti_fraud_block',
          severity: 'warning',
          ip: clientIp,
          route: '/api/public/affiliates/register',
          summary: `Autoindicação/duplicidade bloqueada (${fraudCheck.code}).`,
          countsAsViolation: fraudCheck.code === 'ip_velocity',
        });
      }
      res.status(fraudCheck.code === 'ip_velocity' ? 429 : 409).json({
        error: fraudCheck.reason || 'Cadastro bloqueado por política antifraude.',
      });
      return;
    }

    affiliateRegistrationIps.set(check.data.email, {
      ip: clientIp,
      createdAt: new Date().toISOString(),
    });
    const finalCode = check.data.referralCode || slugifyAffiliateCode('', check.data.name);
    const codeExists = store.partners.some(
      (p) => p.referralCode.trim().toUpperCase() === finalCode.toUpperCase(),
    );
    if (codeExists) {
      res.status(409).json({
        error: `O código ${finalCode} já está em uso por outro afiliado. Escolha outro código.`,
      });
      return;
    }

    const startingTier = AFFILIATE_TIERS[0];
    try {
      const created = addPartnerAffiliate({
        name: check.data.name,
        email: check.data.email,
        referralCode: finalCode,
        commissionRatePercent: startingTier.commissionRatePercent,
        pixKey: check.data.pixKey,
        whatsapp: check.data.whatsapp,
        city: check.data.city,
        source: 'self_service',
      });

      const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
      const proto = forwardedProto === 'https' || forwardedProto === 'http' ? forwardedProto : req.protocol;
      const host = String(req.headers['x-forwarded-host'] || req.get('host') || '').split(',')[0].trim();
      const safeOrigin = host && /^[a-zA-Z0-9.:-]+$/.test(host) ? `${proto}://${host}` : '';
      const referralUrl = safeOrigin
        ? `${safeOrigin}/?ref=${encodeURIComponent(created.referralCode)}`
        : `/?ref=${encodeURIComponent(created.referralCode)}`;

      res.status(201).json({
        partner: {
          id: created.id,
          name: created.name,
          referralCode: created.referralCode,
          referralUrl,
          commissionRatePercent: created.commissionRatePercent,
          status: created.status,
          tier: startingTier,
          createdAt: created.createdAt,
        },
        tiers: AFFILIATE_TIERS,
        message: 'Cadastro concluído! Seu link de afiliado já está pronto para divulgar.',
      });
    } catch (err) {
      res.status(409).json({
        error: err instanceof Error ? err.message : 'Não foi possível concluir o cadastro.',
      });
    }
  });

  app.get('/api/public/freelance-shifts', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'public_freela_shifts_read', 120, 60_000)) {
      res.status(429).json({ error: 'Muitas consultas ao mural público de freelas. Aguarde um instante.' });
      return;
    }
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const urgency = typeof req.query.urgency === 'string' ? req.query.urgency : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    res.json(getPublicFreelanceShifts({ category, urgency, search }));
  });

  app.post('/api/public/freelance-shifts/:id/apply', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'public_freela_shifts_apply', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas candidaturas em sequência. Aguarde um minuto.' });
      return;
    }
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const applicantTenantId = req.authUser ? getActiveTenant().id : undefined;
    const result = applyToPublicShift(String(req.params.id || ''), body, applicantTenantId);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ application: result.application });
  });

  app.get('/api/marketplace/shifts', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_shifts_read', 90, 60_000)) {
      res.status(429).json({ error: 'Muitas consultas de chamados. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const isSuperAdmin = Boolean(req.authUser?.isSuperAdmin);
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    res.json(
      getTenantFreelanceShiftsSnapshot({
        viewerTenantId: active.id,
        isSuperAdmin,
        category,
        search,
      }),
    );
  });

  app.post('/api/marketplace/shifts', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_shifts_create', 20, 60_000)) {
      res.status(429).json({ error: 'Muitos chamados criados em sequência. Aguarde um minuto.' });
      return;
    }
    const active = getActiveTenant();
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const result = createShiftRequest(active.id, active.companyName, body);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ shift: result.shift });
  });

  app.post('/api/marketplace/shifts/:id/applications/:appId/accept', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_shifts_accept', 25, 60_000)) {
      res.status(429).json({ error: 'Muitas ações em sequência. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const isSuperAdmin = Boolean(req.authUser?.isSuperAdmin);
    const result = acceptShiftWorker(
      active.id,
      isSuperAdmin,
      String(req.params.id || ''),
      String(req.params.appId || ''),
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ shift: result.shift, application: result.application });
  });

  app.post('/api/marketplace/shifts/:id/complete', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_shifts_complete', 25, 60_000)) {
      res.status(429).json({ error: 'Muitas ações em sequência. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const isSuperAdmin = Boolean(req.authUser?.isSuperAdmin);
    const result = markShiftCompletedIntoEscrow(
      active.id,
      isSuperAdmin,
      String(req.params.id || ''),
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ shift: result.shift });
  });

  app.post('/api/marketplace/shifts/:id/dispute', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_shifts_dispute', 15, 60_000)) {
      res.status(429).json({ error: 'Muitas contestações em sequência. Aguarde um minuto.' });
      return;
    }
    const active = getActiveTenant();
    const isSuperAdmin = Boolean(req.authUser?.isSuperAdmin);
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const result = openShiftDispute(
      active.id,
      active.companyName,
      isSuperAdmin,
      String(req.params.id || ''),
      body,
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ shift: result.shift });
  });

  app.get('/api/admin/freelance-escrow', requireSuperAdmin, (_req: Request, res: Response) => {
    res.json(getAdminEscrowOverview());
  });

  app.patch('/api/admin/freelance-escrow/config', requireSuperAdmin, (req: Request, res: Response) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const result = updateAdminEscrowConfig(body);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ config: result.config, overview: getAdminEscrowOverview() });
  });

  app.post('/api/admin/freelance-escrow/shifts/:id/resolve', requireSuperAdmin, (req: Request, res: Response) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const resolution = body.resolution as import('./shared/publicFreelanceEscrow.js').DisputeResolution;
    const adminNote = typeof body.adminNote === 'string' ? body.adminNote : undefined;
    const result = resolveShiftDispute(String(req.params.id || ''), resolution, adminNote);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ shift: result.shift, overview: getAdminEscrowOverview() });
  });

  app.post('/api/admin/freelance-escrow/run-sweep', requireSuperAdmin, (_req: Request, res: Response) => {
    const sweep = runEscrowAutoReleaseSweep();
    res.json({ sweep, overview: getAdminEscrowOverview() });
  });

  // ── Módulos de Serviço Dual-Mode (Operação Própria vs Ponte / Teste A/B) ───
  app.get('/api/marketplace/services', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_services_read', 90, 60_000)) {
      res.status(429).json({ error: 'Muitas consultas aos módulos de serviço. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    res.json(getTenantServiceOffers(active.id));
  });

  app.post('/api/marketplace/services/:moduleId/subscribe', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_services_sub', 15, 60_000)) {
      res.status(429).json({ error: 'Muitas solicitações em sequência. Aguarde um minuto.' });
      return;
    }
    const active = getActiveTenant();
    const moduleId = String(req.params.moduleId || '') as ServiceModuleId;
    const result = createTenantServiceSubscription(active.id, active.companyName, moduleId, req.body);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({
      subscription: {
        id: result.subscription.id,
        status: result.subscription.status,
        taxRegime: result.subscription.taxRegime,
        monthlyPriceBRL: result.subscription.monthlyPriceBRL,
        assignedPartnerName: result.subscription.assignedPartnerName,
        createdAt: result.subscription.createdAt,
      },
      offer: result.offer,
    });
  });

  app.get('/api/admin/service-modules', requireSuperAdmin, (_req: Request, res: Response) => {
    res.json(getAdminServiceModulesSnapshot());
  });

  app.patch('/api/admin/service-modules/:moduleId/config', requireSuperAdmin, (req: Request, res: Response) => {
    const moduleId = String(req.params.moduleId || '') as ServiceModuleId;
    const result = updateServiceModuleConfig(moduleId, req.body);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json(result.payload);
  });

  app.post('/api/admin/service-modules/:moduleId/partners', requireSuperAdmin, (req: Request, res: Response) => {
    const moduleId = String(req.params.moduleId || '') as ServiceModuleId;
    const result = addServicePartnerFirm(moduleId, req.body);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json(result.payload);
  });

  app.patch('/api/admin/service-modules/:moduleId/partners/:partnerId', requireSuperAdmin, (req: Request, res: Response) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const result = toggleServicePartnerFirm(String(req.params.partnerId || ''), Boolean(body.active));
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json(result.payload);
  });

  app.delete('/api/admin/service-modules/:moduleId/partners/:partnerId', requireSuperAdmin, (req: Request, res: Response) => {
    const result = deleteServicePartnerFirm(String(req.params.partnerId || ''));
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json(result.payload);
  });

  app.put('/api/admin/service-modules/:moduleId/overrides/:tenantId', requireSuperAdmin, (req: Request, res: Response) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const rawMode = body.mode;
    const mode: ServiceFulfillmentMode | null =
      rawMode === null || rawMode === 'auto' || rawMode === ''
        ? null
        : (rawMode as ServiceFulfillmentMode);
    const result = setTenantServiceOverride(
      String(req.params.moduleId || '') as ServiceModuleId,
      String(req.params.tenantId || ''),
      mode,
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json(result.payload);
  });

  app.patch('/api/admin/service-modules/subscriptions/:subId', requireSuperAdmin, (req: Request, res: Response) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const result = updateServiceSubscriptionStatus(String(req.params.subId || ''), {
      status: body.status,
      assignedPartnerId: body.assignedPartnerId,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json(result.payload);
  });

  app.get('/api/admin/marketplace/addons', requireSuperAdmin, (_req: Request, res: Response) => {
    const addons = listAllMarketplaceAddons();
    const subscriptions = listAllAddonSubscriptions();
    const activeSubs = subscriptions.filter((s) => s.status === 'ativa' || s.status === 'trial');
    const platformFeeMrrBRL = Number(
      subscriptions
        .filter((s) => s.status === 'ativa' && s.pricingModel === 'mensal')
        .reduce((acc, s) => acc + s.platformFeeBRL, 0)
        .toFixed(2),
    );
    const grossMrrBRL = Number(
      subscriptions
        .filter((s) => s.status === 'ativa' && s.pricingModel === 'mensal')
        .reduce((acc, s) => acc + s.monthlyPriceBRL, 0)
        .toFixed(2),
    );
    res.json({
      addons,
      subscriptions,
      totals: {
        totalAddons: addons.length,
        inReviewCount: addons.filter((a) => a.status === 'em_revisao').length,
        publishedCount: addons.filter((a) => a.status === 'publicado').length,
        activeSubscribers: activeSubs.length,
        grossMrrBRL,
        platformFeeMrrBRL,
      },
    });
  });

  app.post('/api/admin/marketplace/addons/:id/review', requireSuperAdmin, (req: Request, res: Response) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const decision = body.decision;
    if (decision !== 'publicado' && decision !== 'rejeitado' && decision !== 'suspenso') {
      res.status(400).json({ error: 'Decisão inválida. Use publicado, rejeitado ou suspenso.' });
      return;
    }
    const result = reviewMarketplaceAddon({
      addonId: String(req.params.id || ''),
      decision,
      reviewNote: typeof body.reviewNote === 'string' ? body.reviewNote : undefined,
      featured: typeof body.featured === 'boolean' ? body.featured : undefined,
    });
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json({ addon: result.addon });
  });

  // ── Delivery & Roteirização Automática ──────────────────────────────────────
  app.get('/api/delivery/state', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'delivery_read', 90, 60_000)) {
      res.status(429).json({ error: 'Muitas consultas ao painel de Delivery. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    res.json(getDeliverySnapshot(active.id));
  });

  app.post('/api/delivery/squad/ask', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'delivery_squad_ask', 25, 60_000)) {
      res.status(429).json({ error: 'Muitas perguntas seguidas ao esquadrão. Aguarde alguns segundos.' });
      return;
    }
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const agentId = isValidSquadAgentId(body.agentId) ? body.agentId : 'azulinho';
    const check = sanitizeSquadQuestion(body.question);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    try {
      const active = getActiveTenant();
      const snapshot = getDeliverySnapshot(active.id);
      const result = await askDeliverySquad({
        agentId,
        question: check.text,
        deliveryState: snapshot.state,
      });
      res.json(result);
    } catch (err) {
      console.error('[DeliverySquad] Erro ao consultar esquadrão:', err instanceof Error ? err.message : err);
      res.status(500).json({ error: 'Não foi possível consultar a equipe de agentes agora.' });
    }
  });

  app.patch('/api/delivery/config', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'delivery_config', 40, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações de configuração. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const result = updateDeliveryConfig(active.id, body);
    if (!result.ok) {
      res.status(400).json({ error: result.error, preconditions: result.preconditions });
      return;
    }
    res.json(result);
  });

  app.post('/api/delivery/rules/chat', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'delivery_rule_chat', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas mensagens para o agente de regras. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const message = typeof body.message === 'string' ? body.message : '';
    const result = applyDeliveryRuleChatMessage(active.id, message);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/delivery/rules/reset', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'delivery_rule_reset', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas redefinições. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    res.json(resetDeliveryRulesToDefault(active.id));
  });

  app.post('/api/delivery/orders', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'delivery_order_create', 40, 60_000)) {
      res.status(429).json({ error: 'Muitos pedidos criados em sequência. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const result = createDeliveryOrder(active.id, body);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  });

  app.patch('/api/delivery/orders/:id/status', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'delivery_order_status', 60, 60_000)) {
      res.status(429).json({ error: 'Muitas atualizações de pedido. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const status = body.status;
    if (status !== 'preparando' && status !== 'pronto' && status !== 'em_rota' && status !== 'entregue') {
      res.status(400).json({ error: 'Status de pedido inválido.' });
      return;
    }
    const result = updateDeliveryOrderStatus(active.id, String(req.params.id || ''), status);
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/delivery/routes/build', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'delivery_route_build', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas montagens de rota. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const result = buildDeliveryRoutesManual(active.id);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/delivery/routes/:id/dispatch', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'delivery_route_dispatch', 40, 60_000)) {
      res.status(429).json({ error: 'Muitos despachos em sequência. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const courierId = typeof body.courierId === 'string' && body.courierId.trim() ? body.courierId.trim() : undefined;
    const result = dispatchDeliveryRoute(active.id, String(req.params.id || ''), courierId);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/delivery/routes/:id/complete', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'delivery_route_complete', 40, 60_000)) {
      res.status(429).json({ error: 'Muitas conclusões em sequência. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const result = completeDeliveryRoute(active.id, String(req.params.id || ''));
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/delivery/couriers', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'delivery_courier_create', 25, 60_000)) {
      res.status(429).json({ error: 'Muitos cadastros de motoboys. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const result = addDeliveryCourier(active.id, body);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  });

  app.patch('/api/delivery/couriers/:id', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'delivery_courier_update', 40, 60_000)) {
      res.status(429).json({ error: 'Muitas atualizações de motoboy. Aguarde um instante.' });
      return;
    }
    const active = getActiveTenant();
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const result = updateDeliveryCourier(active.id, String(req.params.id || ''), body);
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/delivery/couriers/:id/ping', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'delivery_courier_ping', 90, 60_000)) {
      res.status(429).json({ error: 'Muitos pings de localização.' });
      return;
    }
    const active = getActiveTenant();
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const result = pingDeliveryCourierLocation(
      active.id,
      String(req.params.id || ''),
      Number(body.lat),
      Number(body.lng),
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/tenants/provision', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'tenant_provision', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas tentativas de provisionamento em sequência. Aguarde um minuto.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const validation = validateTenantSignupInput({
      companyName: typeof body.companyName === 'string' ? body.companyName : '',
      ownerName: typeof body.ownerName === 'string' ? body.ownerName : '',
      ownerEmail: typeof body.ownerEmail === 'string' ? body.ownerEmail : '',
      ownerPhone: typeof body.ownerPhone === 'string' ? body.ownerPhone : '',
      nicheId: typeof body.nicheId === 'string' ? body.nicheId : '',
      planId: typeof body.planId === 'string' ? body.planId : 'trial',
    });

    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const rawCompanyProfile =
      body.companyProfile && typeof body.companyProfile === 'object'
        ? (body.companyProfile as TenantKnowledgeInput)
        : undefined;

    const profileValidation = validateTenantCompanyProfile(rawCompanyProfile);
    if (!profileValidation.valid) {
      res.status(400).json({ error: profileValidation.error });
      return;
    }

    let parsedBotMode: WhatsAppBotModeUpdateInput | undefined;
    if (body.whatsappBotMode && typeof body.whatsappBotMode === 'object') {
      const bm = body.whatsappBotMode as Record<string, unknown>;
      if (!isValidWhatsAppConnectionMode(bm.mode)) {
        res.status(400).json({ error: 'Modo inicial de WhatsApp inválido.' });
        return;
      }
      const rawCommanders = Array.isArray(bm.commanderNumbers)
        ? (bm.commanderNumbers as BotCommanderNumberInput[])
        : [];
      if (bm.mode === 'dedicated_bot' && rawCommanders.length > 0) {
        const checkCmd = validateCommanderNumbersInput(rawCommanders);
        if (!checkCmd.valid) {
          res.status(400).json({ error: checkCmd.error });
          return;
        }
      }
      parsedBotMode = {
        mode: bm.mode,
        commanderNumbers: bm.mode === 'dedicated_bot' ? rawCommanders : [],
      };
    }

    const isAdminCaller = Boolean(req.authUser?.isSuperAdmin);
    const activateImmediately = isAdminCaller ? body.activateImmediately !== false : true;
    const partnerCode = typeof body.partnerCode === 'string' ? body.partnerCode.trim() : undefined;
    // Public signups always start as Trial unless provisioned by a verified Super Admin
    const enforcedPlanId: PlanId = isAdminCaller ? validation.data.planId : 'trial';

    let parsedAgentCreator: AgentCreatorProvisionMeta | undefined;
    if (body.agentCreator && typeof body.agentCreator === 'object' && !Array.isArray(body.agentCreator)) {
      const ac = body.agentCreator as Record<string, unknown>;
      const validChannels: TenantSignupChannel[] = [
        'agent_sales_page',
        'landing_page',
        'signup_page',
        'admin_panel',
      ];
      const validAuthMethods: TenantAuthMethod[] = ['google', 'email', 'admin'];
      const rawChannel = typeof ac.sourceChannel === 'string' ? ac.sourceChannel : '';
      const rawAuth = typeof ac.authMethod === 'string' ? ac.authMethod : '';
      const rawPhoto = typeof ac.ownerPhotoUrl === 'string' ? ac.ownerPhotoUrl.trim() : '';
      const safePhoto = /^https:\/\/[^\s]+$/i.test(rawPhoto) ? rawPhoto.slice(0, 500) : undefined;
      const detectedTools = Array.isArray(ac.detectedTools)
        ? ac.detectedTools
            .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
            .map((t) => t.trim().slice(0, 80))
            .slice(0, 8)
        : undefined;

      const rawWorkspaceScopes = Array.isArray(ac.googleWorkspaceScopes)
        ? ac.googleWorkspaceScopes
            .filter(
              (s): s is string =>
                typeof s === 'string' &&
                /^https:\/\/www\.googleapis\.com\/auth\/[a-z0-9._-]+$/i.test(s.trim()),
            )
            .map((s) => s.trim())
            .slice(0, 6)
        : undefined;

      parsedAgentCreator = {
        agentName: typeof ac.agentName === 'string' ? ac.agentName.trim().slice(0, 120) : '',
        agentRole: typeof ac.agentRole === 'string' ? ac.agentRole.trim().slice(0, 160) : '',
        promptText: typeof ac.promptText === 'string' ? ac.promptText.trim().slice(0, 4000) : '',
        ...(typeof ac.websiteUrl === 'string' && ac.websiteUrl.trim()
          ? { websiteUrl: ac.websiteUrl.trim().slice(0, 300) }
          : {}),
        ...(typeof ac.instagramHandle === 'string' && ac.instagramHandle.trim()
          ? { instagramHandle: ac.instagramHandle.trim().slice(0, 120) }
          : {}),
        ...(detectedTools && detectedTools.length > 0 ? { detectedTools } : {}),
        ...(typeof ac.mascotId === 'string' && ac.mascotId.trim()
          ? { mascotId: ac.mascotId.trim().slice(0, 60) }
          : {}),
        ...(typeof ac.presetId === 'string' && ac.presetId.trim()
          ? { presetId: ac.presetId.trim().slice(0, 60) }
          : {}),
        sourceChannel: validChannels.includes(rawChannel as TenantSignupChannel)
          ? (rawChannel as TenantSignupChannel)
          : 'agent_sales_page',
        authMethod: validAuthMethods.includes(rawAuth as TenantAuthMethod)
          ? (rawAuth as TenantAuthMethod)
          : req.authUser?.uid
            ? 'google'
            : 'email',
        ...(safePhoto ? { ownerPhotoUrl: safePhoto } : {}),
        ...(typeof ac.googleWorkspaceAuthorized === 'boolean'
          ? { googleWorkspaceAuthorized: ac.googleWorkspaceAuthorized }
          : {}),
        ...(rawWorkspaceScopes && rawWorkspaceScopes.length > 0
          ? { googleWorkspaceScopes: rawWorkspaceScopes }
          : {}),
      };
    }

    let tenant = provisionTenant({
      ...validation.data,
      planId: enforcedPlanId,
      partnerCode,
      ownerUid: req.authUser?.uid,
      activateImmediately,
      companyProfile: profileValidation.profile,
      whatsappBotMode: parsedBotMode,
      agentCreator: parsedAgentCreator,
    });

    const runInitialScan = body.runInitialScan !== false;
    const targets = collectCrawlTargetsFromProfile(profileValidation.profile);
    if (runInitialScan && targets.length > 0) {
      const matchedNiche = NICHE_PRESETS.find((n) => n.id === tenant.nicheId);
      const scannedKb = await scanTenantBrandSources({
        companyName: tenant.companyName,
        nicheName: matchedNiche?.name ?? tenant.nicheId,
        profile: profileValidation.profile,
      });
      tenant =
        updateTenantKnowledgeBase(
          tenant.id,
          scannedKb,
          scannedKb.lastScanSummary ||
            `Varredura inicial executada (${scannedKb.sources.length} fontes analisadas).`,
        ) ?? tenant;
    }

    res.status(201).json({
      tenant,
      validation: evaluateLicenseStatus(tenant),
      state: buildStatePayload({ isSuperAdmin: isAdminCaller }),
    });
  });

  app.patch('/api/tenants/:id/knowledge', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'tenant_knowledge_write', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas atualizações em sequência. Aguarde alguns segundos.' });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const isAdminCaller = Boolean(req.authUser?.isSuperAdmin);
    if (!assertTenantAccess(req, res, tenantId)) {
      return;
    }

    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const rawProfile =
      body.profile && typeof body.profile === 'object'
        ? (body.profile as TenantKnowledgeInput)
        : (body as TenantKnowledgeInput);

    const profileValidation = validateTenantCompanyProfile(rawProfile);
    if (!profileValidation.valid) {
      res.status(400).json({ error: profileValidation.error });
      return;
    }

    const existingKb = getTenantKnowledgeBase(tenant.id);
    const activeTargets = new Set(
      collectCrawlTargetsFromProfile(profileValidation.profile).map((t) => t.url.toLowerCase()),
    );
    const preservedSources = existingKb.sources.filter((s) => activeTargets.has(s.url.toLowerCase()));
    const matchedNiche = NICHE_PRESETS.find((n) => n.id === tenant.nicheId);

    const dossier = synthesizeTenantOperationalDossier({
      companyName: tenant.companyName,
      nicheName: matchedNiche?.name ?? tenant.nicheId,
      profile: profileValidation.profile,
      sources: preservedSources,
    });

    const nextKb = {
      ...existingKb,
      profile: profileValidation.profile,
      sources: preservedSources,
      operationalBriefing: dossier.operationalBriefing,
      leadHandlingGuidelines: dossier.leadHandlingGuidelines,
      extractedKeywords: dossier.extractedKeywords,
    };

    const updated = updateTenantKnowledgeBase(
      tenant.id,
      nextKb,
      `Dados empresariais e fontes digitais de ${tenant.companyName} atualizados.`,
    );

    res.json({
      knowledgeBase: nextKb,
      tenant: updated ?? tenant,
      state: buildStatePayload({ isSuperAdmin: isAdminCaller }),
    });
  });

  app.patch('/api/tenants/:id/brand', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'tenant_brand_write', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas atualizações em sequência. Aguarde alguns segundos.' });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const isAdminCaller = Boolean(req.authUser?.isSuperAdmin);
    if (!assertTenantAccess(req, res, tenantId)) {
      return;
    }

    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const validation = validateTenantBrandInput({
      brandName: body.brandName,
      brandSubtitle: body.brandSubtitle,
    });
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const updated = updateTenantBrand(tenant.id, validation.brand);
    res.json({
      brand: validation.brand,
      tenant: updated ?? tenant,
      state: buildStatePayload({ isSuperAdmin: isAdminCaller }),
    });
  });

  app.post('/api/tenants/:id/knowledge/scan', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'tenant_knowledge_scan', 10, 60_000)) {
      res.status(429).json({ error: 'Limite de varreduras atingido. Aguarde um minuto antes de tentar novamente.' });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const isAdminCaller = Boolean(req.authUser?.isSuperAdmin);
    if (!assertTenantAccess(req, res, tenantId)) {
      return;
    }

    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const existingKb = getTenantKnowledgeBase(tenant.id);

    let profileToScan = existingKb.profile;
    if (body.profile && typeof body.profile === 'object') {
      const profileValidation = validateTenantCompanyProfile(body.profile as TenantKnowledgeInput);
      if (!profileValidation.valid) {
        res.status(400).json({ error: profileValidation.error });
        return;
      }
      profileToScan = profileValidation.profile;
    }

    const matchedNiche = NICHE_PRESETS.find((n) => n.id === tenant.nicheId);
    const scannedKb = await scanTenantBrandSources({
      companyName: tenant.companyName,
      nicheName: matchedNiche?.name ?? tenant.nicheId,
      profile: profileToScan,
    });

    const updated = updateTenantKnowledgeBase(
      tenant.id,
      scannedKb,
      scannedKb.lastScanSummary ||
        `Varredura concluída para ${tenant.companyName} (${scannedKb.sources.length} fontes).`,
    );

    res.json({
      knowledgeBase: scannedKb,
      tenant: updated ?? tenant,
      state: buildStatePayload({ isSuperAdmin: isAdminCaller }),
    });
  });

  app.delete('/api/tenants/:id/knowledge/sources/:sourceId', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'tenant_knowledge_write', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas atualizações em sequência. Aguarde alguns segundos.' });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const sourceId = Array.isArray(req.params.sourceId) ? req.params.sourceId[0] : req.params.sourceId;
    const isAdminCaller = Boolean(req.authUser?.isSuperAdmin);
    if (!assertTenantAccess(req, res, tenantId)) {
      return;
    }
    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    const existingKb = getTenantKnowledgeBase(tenant.id);
    const matchedNiche = NICHE_PRESETS.find((n) => n.id === tenant.nicheId);
    const outcome = removeKnowledgeSourceAndResynthesize({
      companyName: tenant.companyName,
      nicheName: matchedNiche?.name ?? tenant.nicheId,
      knowledgeBase: existingKb,
      sourceId: sourceId ?? '',
    });
    if (outcome.removedCount === 0) {
      res.status(404).json({ error: 'Fonte varrida não encontrada.' });
      return;
    }
    const updated = updateTenantKnowledgeBase(
      tenant.id,
      outcome.knowledgeBase,
      `Fonte removida da inteligência de ${tenant.companyName}.`,
    );
    res.json({
      removedCount: outcome.removedCount,
      knowledgeBase: outcome.knowledgeBase,
      tenant: updated ?? tenant,
      state: buildStatePayload({ isSuperAdmin: isAdminCaller }),
    });
  });

  app.delete('/api/tenants/:id/knowledge/sources', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'tenant_knowledge_clear', 15, 60_000)) {
      res.status(429).json({ error: 'Muitas limpezas em sequência. Aguarde alguns segundos.' });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const isAdminCaller = Boolean(req.authUser?.isSuperAdmin);
    if (!assertTenantAccess(req, res, tenantId)) {
      return;
    }
    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    const existingKb = getTenantKnowledgeBase(tenant.id);
    const matchedNiche = NICHE_PRESETS.find((n) => n.id === tenant.nicheId);
    const outcome = removeKnowledgeSourceAndResynthesize({
      companyName: tenant.companyName,
      nicheName: matchedNiche?.name ?? tenant.nicheId,
      knowledgeBase: existingKb,
      clearAll: true,
    });
    const updated = updateTenantKnowledgeBase(
      tenant.id,
      outcome.knowledgeBase,
      `${outcome.removedCount} fonte(s) varrida(s) limpa(s) em ${tenant.companyName}.`,
    );
    res.json({
      removedCount: outcome.removedCount,
      knowledgeBase: outcome.knowledgeBase,
      tenant: updated ?? tenant,
      state: buildStatePayload({ isSuperAdmin: isAdminCaller }),
    });
  });

  app.post('/api/tenants/:id/activate', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_tenants_write', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas alternâncias de tenant em sequência. Aguarde um instante.' });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const tenant = activateTenantWorkspace(tenantId ?? '');
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    res.json({
      tenant,
      validation: evaluateLicenseStatus(tenant),
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  app.post('/api/admin/tenants/bulk-license', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_tenants_bulk', 15, 60_000)) {
      res.status(429).json({ error: 'Muitas ações em lote de licenças. Aguarde um minuto.' });
      return;
    }
    const check = validateSelectedTenantBulkInput(req.body);
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }
    const { action, tenantIds, force } = check.input;
    let appliedCount = 0;
    const skippedIds: string[] = [];
    const skippedReasons: string[] = [];

    for (const id of tenantIds) {
      const tenant = store.tenants.find((t) => t.id === id);
      if (!tenant) {
        skippedIds.push(id);
        skippedReasons.push(`Tenant ${id} não encontrado.`);
        continue;
      }
      if (action === 'suspend' && id === store.activeTenantId && !force) {
        skippedIds.push(id);
        skippedReasons.push(`${tenant.companyName} está em uso no painel atual.`);
        continue;
      }
      if (action === 'renew_30' || action === 'renew_90') {
        const renewDays = action === 'renew_90' ? 90 : 30;
        const nextStatus: LicenseStatus = tenant.planId === 'trial' ? 'trial' : 'ativa';
        if (updateTenantLicense(id, { renewDays, status: nextStatus })) {
          appliedCount += 1;
        }
      } else if (action === 'reactivate') {
        const nextStatus: LicenseStatus = tenant.planId === 'trial' ? 'trial' : 'ativa';
        if (updateTenantLicense(id, { status: nextStatus })) {
          appliedCount += 1;
        }
      } else if (action === 'suspend') {
        if (updateTenantLicense(id, { status: 'suspensa' })) {
          appliedCount += 1;
        }
      } else if (action === 'ensure_serial') {
        const serial = resolveTenantInstallSerial(tenant);
        if (tenant.installSerial !== serial) {
          tenant.installSerial = serial;
          appliedCount += 1;
        }
      }
    }

    if (action === 'ensure_serial' && appliedCount > 0) {
      persistTenantsState();
      notifyStoreChanged();
    }

    res.json({
      appliedCount,
      skippedIds,
      skippedReasons,
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  app.patch('/api/tenants/:id/license', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_tenants_write', 40, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações de licença seguidas. Aguarde alguns segundos.' });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const body = req.body as Record<string, unknown>;
    const validPlans: PlanId[] = ['trial', 'starter', 'pro', 'enterprise'];
    const validStatuses: LicenseStatus[] = ['ativa', 'trial', 'carencia', 'suspensa', 'expirada'];

    const planId =
      typeof body.planId === 'string' && validPlans.includes(body.planId as PlanId)
        ? (body.planId as PlanId)
        : undefined;
    const status =
      typeof body.status === 'string' && validStatuses.includes(body.status as LicenseStatus)
        ? (body.status as LicenseStatus)
        : undefined;
    const renewDays =
      typeof body.renewDays === 'number' && Number.isFinite(body.renewDays) && body.renewDays > 0
        ? Math.min(3650, Math.round(body.renewDays))
        : undefined;
    const graceHours =
      typeof body.graceHours === 'number' && Number.isFinite(body.graceHours) && body.graceHours >= 0
        ? Math.min(720, Math.round(body.graceHours))
        : undefined;
    const regenerateKey = Boolean(body.regenerateKey);

    const updated = updateTenantLicense(tenantId ?? '', {
      planId,
      status,
      renewDays,
      graceHours,
      regenerateKey,
    });

    if (!updated) {
      res.status(404).json({ error: 'Tenant não encontrado para atualização de licença.' });
      return;
    }

    res.json({
      tenant: updated,
      validation: evaluateLicenseStatus(updated),
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  app.post('/api/admin/tenants/:id/password-reset-link', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_password_reset_create', 25, 60_000)) {
      res.status(429).json({
        error: 'Muitos links de redefinição gerados em pouco tempo. Aguarde um instante.',
      });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Usuário/tenant não encontrado.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const ttlMinutes = normalizeResetTtlMinutes(body.ttlMinutes);
    const createdBy = req.authUser?.email || 'super_admin';

    const { rawToken, entry } = createPasswordResetToken({
      tenantId: tenant.id,
      companyName: tenant.companyName,
      ownerName: tenant.ownerName,
      ownerEmail: tenant.ownerEmail,
      ownerPhone: tenant.ownerPhone,
      createdBy,
      ttlMinutes,
    });

    const forwardedProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
      .split(',')[0]
      ?.trim();
    const safeProto = forwardedProto === 'http' ? 'http' : 'https';
    const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000')
      .split(',')[0]
      ?.trim();
    const baseUrl =
      sanitizeOriginUrl(process.env.APP_URL?.trim()) ||
      sanitizeOriginUrl(`${safeProto}://${host}`) ||
      'http://localhost:3000';
    const resetUrl = `${baseUrl}/redefinir-senha?token=${encodeURIComponent(rawToken)}`;

    res.json({
      entry,
      resetUrl,
      expiresInMinutes: ttlMinutes,
    });
  });

  app.post('/api/admin/password-reset/:resetId/channel', requireSuperAdmin, (req: Request, res: Response) => {
    const resetId = Array.isArray(req.params.resetId) ? req.params.resetId[0] : req.params.resetId;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const allowedChannels: PasswordResetChannel[] = [
      'firebase_email',
      'link_copiado',
      'whatsapp',
      'mailto',
    ];
    const channel =
      typeof body.channel === 'string' &&
      allowedChannels.includes(body.channel as PasswordResetChannel)
        ? (body.channel as PasswordResetChannel)
        : null;
    if (!channel) {
      res.status(400).json({ error: 'Canal inválido.' });
      return;
    }
    const updated = recordPasswordResetChannel(resetId ?? '', channel);
    if (!updated) {
      res.status(404).json({ error: 'Registro de redefinição não encontrado.' });
      return;
    }
    res.json({ entry: updated });
  });

  app.get('/api/admin/password-reset/history', requireSuperAdmin, (req: Request, res: Response) => {
    const tenantId = typeof req.query.tenantId === 'string' ? req.query.tenantId.trim() : undefined;
    const items = listPasswordResetHistory(tenantId || undefined, 40);
    res.json({ items });
  });

  app.get('/api/public/password-reset/verify', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'public_password_reset_verify', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas verificações seguidas. Aguarde um minuto.' });
      return;
    }
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    const check = verifyPasswordResetToken(token);
    if (!check.valid) {
      res.status(400).json({ valid: false, reason: check.reason, error: check.error });
      return;
    }
    res.json({
      valid: true,
      companyName: check.entry.companyName,
      ownerName: check.entry.ownerName,
      ownerEmail: check.entry.ownerEmail,
      expiresAt: check.entry.expiresAt,
    });
  });

  app.post('/api/public/password-reset/complete', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'public_password_reset_complete', 15, 60_000)) {
      res.status(429).json({ error: 'Muitas tentativas em pouco tempo. Aguarde um minuto.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = completePasswordReset({
      token: typeof body.token === 'string' ? body.token : '',
      password: body.password,
      confirmPassword: body.confirmPassword,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({
      ok: true,
      email: result.email,
      companyName: result.companyName,
    });
  });

  app.delete('/api/tenants/:id', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_tenants_delete', 15, 60_000)) {
      res.status(429).json({ error: 'Muitas exclusões de tenant seguidas. Aguarde um minuto.' });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (store.tenants.length <= 1) {
      res.status(400).json({ error: 'É necessário manter ao menos um tenant ativo na plataforma.' });
      return;
    }
    const idx = store.tenants.findIndex((t) => t.id === tenantId);
    if (idx === -1) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    const [removed] = store.tenants.splice(idx, 1);
    for (const k of removed.aiKeys ?? []) {
      deleteTenantKeySecret(k.id);
    }
    for (const w of removed.webhooks ?? []) {
      deleteTenantKeySecret(webhookVaultKey(w.id));
      deleteTenantKeySecret(webhookHeadersVaultKey(w.id));
    }
    deleteTenantKeySecret(pixWebhookVaultKey(removed.id));
    deleteTenantKeySecret(mcpTokenVaultKey(removed.id));
    deleteTenantWorkspaceData(removed.id);
    if (store.activeTenantId === removed.id && store.tenants[0]) {
      activateTenantWorkspace(store.tenants[0].id);
    } else {
      persistTenantsState();
      notifyStoreChanged();
    }
    res.json({
      deleted: true,
      companyName: removed.companyName,
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  function buildTenantStandaloneSnapshot(
    tenant: typeof store.tenants[number],
    standaloneMode: boolean,
  ): StandaloneTenantSnapshot {
    const niche = getNichePreset(tenant.nicheId);
    const workspace = getTenantWorkspaceData(tenant.id);
    const platformCfg = getTenantPlatformConfig(tenant.id);
    const { brain } = getTenantMascotBrainWithReadiness(tenant.id, tenant.companyName);
    const kb = getTenantKnowledgeBase(tenant.id);
    const catalogItems = getTenantCatalogItems(tenant.id);
    const botMode = getTenantWhatsAppBotMode(tenant.id);
    const entryAgent =
      platformCfg.agentTeam.find((a) => a.enabled && a.isEntryAgent) ??
      platformCfg.agentTeam.find((a) => a.enabled);

    const commanderDirectives = (botMode.commanderInstructions ?? []).map((txt, idx) => ({
      id: `cmd-bot-${idx}`,
      commandText: txt,
      priority: 'alta',
      category: 'comando_whatsapp',
      active: true,
    }));

    const brainNotes = brain.materials
      .filter((m) => m.enabled)
      .slice(0, 20)
      .map((m) => ({
        id: m.id,
        title: m.title,
        summary: m.summary,
        content: m.content.slice(0, 4000),
      }));

    const kbNotes = kb.operationalBriefing
      ? [
          {
            id: 'kb-dossier',
            title: `Briefing Operacional — ${tenant.companyName}`,
            summary: kb.operationalBriefing.slice(0, 240),
            content: kb.operationalBriefing.slice(0, 4000),
          },
          ...kb.sources
            .filter((s) => s.excerpt || s.description)
            .slice(0, 8)
            .map((s) => ({
              id: s.id,
              title: s.title || s.label || s.url,
              summary: (s.description || s.excerpt || '').slice(0, 240),
              content: (s.excerpt || s.description || '').slice(0, 2500),
            })),
        ]
      : [];

    return {
      tenantId: tenant.id,
      slug: tenant.slug,
      companyName: tenant.companyName,
      nicheId: tenant.nicheId,
      nicheName: niche.name,
      planId: tenant.planId,
      installSerial: resolveTenantInstallSerial(tenant),
      licenseKey: tenant.licenseKey,
      licenseStatus: tenant.licenseStatus,
      standaloneMode,
      generatedAt: tenant.createdAt || '2026-12-13T12:00:00.000Z',
      agent: {
        assistantName: entryAgent?.name || brain.profile.mascotName || 'Lumi',
        role: entryAgent?.role || brain.profile.roleTitle || 'Consultor Comercial',
        systemPrompt:
          workspace?.settings.systemPrompt ||
          entryAgent?.prompt ||
          niche.systemPrompt,
        welcomeMessage:
          niche.quickReplies[0] ||
          `Olá! Seja bem-vindo(a) à ${tenant.companyName}. Como posso te ajudar hoje?`,
        aiProvider: 'local_rules',
        model: platformCfg.aiRuntime.selectedModel || 'gemini-2.5-flash',
        responseDelaySec: platformCfg.aiRuntime.responseDelaySec ?? 3,
        singleMessageMode: platformCfg.aiRuntime.singleMessageMode ?? true,
        cancelOnNewMessage: platformCfg.aiRuntime.cancelOnNewMessage ?? true,
        includeContactName: platformCfg.aiRuntime.includeContactName ?? true,
        autoReplyEnabled: true,
      },
      mascot: {
        mascotName: brain.profile.mascotName || entryAgent?.name || 'Mascote Vendedor',
        roleTitle: brain.profile.roleTitle || 'Fechador Comercial',
        aggressionLevel: brain.profile.aggressionLevel || 'consultivo',
        conversionGoal: brain.profile.conversionGoal || 'fechar_pix_agora',
        closingOfferHook:
          brain.profile.closingOfferHook ||
          niche.quickReplies[1] ||
          'Posso gerar seu PIX agora mesmo para garantir seu pedido.',
        checkoutOrPixInstruction:
          brain.profile.checkoutOrPixInstruction ||
          'Informe seu nome completo ou item escolhido para emitirmos o PIX.',
        commands: [
          ...brain.commands.map((c) => ({
            id: c.id,
            commandText: c.commandText,
            priority: c.priority,
            category: c.category,
            active: c.active,
          })),
          ...commanderDirectives,
        ].slice(0, 40),
        objections: brain.objections.map((o) => ({
          id: o.id,
          triggerPhrase: o.triggerPhrase,
          triggerKeywords: o.triggerKeywords,
          winningResponse: o.winningResponse,
          closingQuestion: o.closingQuestion,
          enabled: o.enabled,
        })),
        knowledgeNotes: [...brainNotes, ...kbNotes].slice(0, 25),
      },
      catalogItems: catalogItems.slice(0, 100).map((item) => ({
        id: item.id,
        name: item.name,
        sku: item.retailerId || item.externalProductId || '',
        category: item.category,
        priceBRL: item.priceBRL,
        stock: item.availability === 'in_stock' ? 99 : 0,
        unit: 'un',
        description: item.description,
      })),
      funnelStages: platformCfg.customFunnel
        .slice()
        .sort((a, b) => a.order - b.order)
        .map((s) => ({
          id: s.id,
          name: s.name,
          color: s.color,
        })),
      templates: (platformCfg.customMessageTemplates ?? []).slice(0, 30).map((t) => ({
        id: t.id,
        title: t.title,
        category: t.category,
        body: t.body,
      })),
      pix: {
        pixKey: '',
        receiverName: tenant.companyName.slice(0, 25),
        receiverCity: 'SAO PAULO',
      },
      followUp: {
        enabled: Boolean(platformCfg.followUp?.enabled),
        delayMinutes: Math.max(15, (platformCfg.followUp?.stalledThresholdHours ?? 2) * 60),
        maxAttempts: platformCfg.followUp?.maxAttempts ?? 2,
        message:
          `Olá {nome}! Passando para saber se restou alguma dúvida sobre sua proposta na ${tenant.companyName}.`,
      },
    };
  }

  // Small bounded cache so requesting /installer/metadata immediately followed by /installer.exe
  // reuses the exact compiled PE32+ buffer instead of re-packing/re-XORing ~31 MB twice.
  const compiledExeCache = new Map<string, Awaited<ReturnType<typeof buildCompiledTenantInstallerExe>>>();
  const getCachedCompiledExe = async (
    tenant: Parameters<typeof buildCompiledTenantInstallerExe>[0],
    cacheKey: string,
    options: Parameters<typeof buildCompiledTenantInstallerExe>[1],
  ): Promise<Awaited<ReturnType<typeof buildCompiledTenantInstallerExe>>> => {
    const existing = compiledExeCache.get(cacheKey);
    if (existing) {
      compiledExeCache.delete(cacheKey);
      compiledExeCache.set(cacheKey, existing);
      return existing;
    }
    const compiled = await buildCompiledTenantInstallerExe(tenant, options);
    if (compiledExeCache.size >= 2) {
      const oldestKey = compiledExeCache.keys().next().value;
      if (oldestKey) compiledExeCache.delete(oldestKey);
    }
    compiledExeCache.set(cacheKey, compiled);
    return compiled;
  };

  // Per-tenant compiled & obfuscated Windows .exe installer metadata
  app.get('/api/tenants/:id/installer/metadata', async (req: Request, res: Response) => {
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const activeTenant = getActiveTenant();
    const isAdmin = Boolean(req.authUser?.isSuperAdmin);
    if (!canCallerAccessTenant({ isSuperAdmin: isAdmin, activeTenantId: activeTenant.id, targetTenantId: tenantId })) {
      res.status(403).json({
        error: 'Você só pode consultar os metadados do instalador do seu próprio tenant.',
      });
      return;
    }
    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    if (!tenant.installSerial) {
      tenant.installSerial = resolveTenantInstallSerial(tenant);
      persistTenantsState();
    }

    const standaloneMode = req.query.standalone !== '0';
    const customUrl = typeof req.query.superAdminUrl === 'string' ? req.query.superAdminUrl : '';
    const customSupabaseUrl = typeof req.query.supabaseUrl === 'string' ? req.query.supabaseUrl : '';
    const customPort = Number(req.query.port || 3845);
    const supabaseCfg = getSupabasePublicConfig();
    const resolvedAdminUrl = customUrl || resolvePublicBaseUrl(req);
    const resolvedSupaUrl = customSupabaseUrl || supabaseCfg.projectUrl;
    const resolvedPort = Number.isFinite(customPort) ? customPort : 3845;
    const standaloneSnapshot = buildTenantStandaloneSnapshot(tenant, standaloneMode);
    const snapshotHash = crypto
      .createHash('sha256')
      .update(JSON.stringify(standaloneSnapshot))
      .digest('hex')
      .slice(0, 16);
    const buildSeed = crypto
      .createHmac('sha256', process.env.TENANT_KEY_ENCRYPTION_SECRET || 'zapsaaspro-pe-build-v4')
      .update(`${tenant.id}|${tenant.installSerial}|${tenant.licenseKey}|${resolvedAdminUrl}|${resolvedSupaUrl}|${resolvedPort}|${standaloneMode}|${snapshotHash}|${BUNDLED_NODE_EXPECTED_SHA256}`)
      .digest('hex');

    const compiled = await getCachedCompiledExe(tenant, buildSeed, {
      superAdminUrl: resolvedAdminUrl,
      supabaseUrl: resolvedSupaUrl,
      supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
      appPort: resolvedPort,
      standaloneMode,
      standaloneSnapshot,
      deterministicSeed: buildSeed,
    });

    res.setHeader('Cache-Control', 'no-store');
    res.json({ metadata: compiled.metadata });
  });

  // Per-tenant compiled & obfuscated Windows PE32+ GUI executable installer (.exe)
  app.get('/api/tenants/:id/installer.exe', async (req: Request, res: Response) => {
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const activeTenant = getActiveTenant();
    const isAdmin = Boolean(req.authUser?.isSuperAdmin);
    if (!canCallerAccessTenant({ isSuperAdmin: isAdmin, activeTenantId: activeTenant.id, targetTenantId: tenantId })) {
      res.status(403).json({
        error: 'Você só pode baixar o instalador compilado (.exe) do seu próprio tenant.',
      });
      return;
    }
    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    if (!tenant.installSerial) {
      tenant.installSerial = resolveTenantInstallSerial(tenant);
      persistTenantsState();
    }

    const standaloneMode = req.query.standalone !== '0';
    const customUrl = typeof req.query.superAdminUrl === 'string' ? req.query.superAdminUrl : '';
    const customSupabaseUrl = typeof req.query.supabaseUrl === 'string' ? req.query.supabaseUrl : '';
    const customPort = Number(req.query.port || 3845);
    const supabaseCfg = getSupabasePublicConfig();
    const resolvedAdminUrl = customUrl || resolvePublicBaseUrl(req);
    const resolvedSupaUrl = customSupabaseUrl || supabaseCfg.projectUrl;
    const resolvedPort = Number.isFinite(customPort) ? customPort : 3845;
    const standaloneSnapshot = buildTenantStandaloneSnapshot(tenant, standaloneMode);
    const snapshotHash = crypto
      .createHash('sha256')
      .update(JSON.stringify(standaloneSnapshot))
      .digest('hex')
      .slice(0, 16);
    const buildSeed = crypto
      .createHmac('sha256', process.env.TENANT_KEY_ENCRYPTION_SECRET || 'zapsaaspro-pe-build-v4')
      .update(`${tenant.id}|${tenant.installSerial}|${tenant.licenseKey}|${resolvedAdminUrl}|${resolvedSupaUrl}|${resolvedPort}|${standaloneMode}|${snapshotHash}|${BUNDLED_NODE_EXPECTED_SHA256}`)
      .digest('hex');

    const compiled = await getCachedCompiledExe(tenant, buildSeed, {
      superAdminUrl: resolvedAdminUrl,
      supabaseUrl: resolvedSupaUrl,
      supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
      appPort: resolvedPort,
      standaloneMode,
      standaloneSnapshot,
      deterministicSeed: buildSeed,
    });

    res.setHeader('Content-Type', 'application/vnd.microsoft.portable-executable');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${compiled.metadata.exeFilename}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Installer-Serial', compiled.metadata.installSerial);
    res.setHeader('X-Installer-Sha256', compiled.metadata.sha256);
    res.send(compiled.buffer);
  });

  // Per-tenant local desktop installer (.zip) — available to Super Admin or the active tenant
  app.get('/api/tenants/:id/installer.zip', async (req: Request, res: Response) => {
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const activeTenant = getActiveTenant();
    const isAdmin = Boolean(req.authUser?.isSuperAdmin);
    if (!isAdmin && tenantId !== activeTenant.id) {
      res.status(403).json({
        error: 'Você só pode baixar o instalador local do seu próprio tenant.',
      });
      return;
    }
    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    if (!tenant.installSerial) {
      tenant.installSerial = resolveTenantInstallSerial(tenant);
      persistTenantsState();
    }

    const standaloneMode = req.query.standalone !== '0';
    const customUrl = typeof req.query.superAdminUrl === 'string' ? req.query.superAdminUrl : '';
    const customSupabaseUrl = typeof req.query.supabaseUrl === 'string' ? req.query.supabaseUrl : '';
    const customPort = Number(req.query.port || 3845);
    const supabaseCfg = getSupabasePublicConfig();
    const resolvedAdminUrl = customUrl || resolvePublicBaseUrl(req);
    const resolvedSupaUrl = customSupabaseUrl || supabaseCfg.projectUrl;
    const resolvedPort = Number.isFinite(customPort) ? customPort : 3845;
    const standaloneSnapshot = buildTenantStandaloneSnapshot(tenant, standaloneMode);
    const snapshotHash = crypto
      .createHash('sha256')
      .update(JSON.stringify(standaloneSnapshot))
      .digest('hex')
      .slice(0, 16);
    const buildSeed = crypto
      .createHmac('sha256', process.env.TENANT_KEY_ENCRYPTION_SECRET || 'zapsaaspro-pe-build-v4')
      .update(`${tenant.id}|${tenant.installSerial}|${tenant.licenseKey}|${resolvedAdminUrl}|${resolvedSupaUrl}|${resolvedPort}|${standaloneMode}|${snapshotHash}|${BUNDLED_NODE_EXPECTED_SHA256}`)
      .digest('hex');
    const bundleOptions = {
      superAdminUrl: resolvedAdminUrl,
      supabaseUrl: resolvedSupaUrl,
      supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
      appPort: resolvedPort,
      standaloneMode,
      standaloneSnapshot,
      deterministicSeed: buildSeed,
    };

    const files = buildTenantInstallerFiles(tenant, bundleOptions, readSupabaseSchemaSql());
    const compiledExe = await getCachedCompiledExe(tenant, buildSeed, bundleOptions);
    const nodeModulesArchive = getBundledNodeModulesArchive();

    const zipEntries: Array<{ name: string; content: string | Buffer }> = [
      {
        name: `zapsaaspro-${tenant.slug}/${compiledExe.metadata.exeFilename}`,
        content: compiledExe.buffer,
      },
      {
        name: `zapsaaspro-${tenant.slug}/tenant-config.json`,
        content: JSON.stringify(standaloneSnapshot, null, 2),
      },
      ...files.map((f) => ({
        name: `zapsaaspro-${tenant.slug}/${f.filename}`,
        content: f.content,
      })),
    ];
    if (nodeModulesArchive) {
      zipEntries.push({
        name: `zapsaaspro-${tenant.slug}/node-modules-bundle.zip`,
        content: nodeModulesArchive.zipBuffer,
      });
    }

    const zipBuffer = buildZipBuffer(zipEntries);

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="instalador-zapsaaspro-${tenant.slug}.zip"`,
    );
    res.setHeader('X-Installer-Serial', compiledExe.metadata.installSerial);
    res.setHeader('X-Installer-Sha256', compiledExe.metadata.sha256);
    res.send(zipBuffer);
  });

  app.get('/api/supabase/schema.sql', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/sql; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="zapsaaspro-supabase-schema.sql"');
    res.send(readSupabaseSchemaSql());
  });

  // --- Per-Tenant Android App (PWA / TWA / APK Build Kit) Routes ---
  const findTenantByIdOrSlug = (value: string) => {
    const clean = value.trim();
    return (
      store.tenants.find((t) => t.id === clean) ||
      store.tenants.find((t) => sanitizeApkSlug(t.slug) === sanitizeApkSlug(clean)) ||
      null
    );
  };

  app.get('/.well-known/assetlinks.json', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'assetlinks', 120, 60_000)) {
      res.status(429).json({ error: 'Muitas requisições. Aguarde alguns segundos.' });
      return;
    }
    const baseUrl = resolvePublicBaseUrl(req);
    const entries = buildAssetLinksEntries(store.tenants, baseUrl);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json(entries);
  });

  app.get('/manifest.webmanifest', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'pwa_manifest', 120, 60_000)) {
      res.status(429).json({ error: 'Muitas requisições. Aguarde alguns segundos.' });
      return;
    }
    const tenantQuery = typeof req.query.tenant === 'string' ? req.query.tenant.trim() : '';
    const tenant = (tenantQuery ? findTenantByIdOrSlug(tenantQuery) : null) || getActiveTenant();
    const baseUrl = resolvePublicBaseUrl(req);
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildTenantWebManifest(tenant, baseUrl));
  });

  app.get('/api/pwa/icon/:sizeFile', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'pwa_icon', 180, 60_000)) {
      res.status(429).json({ error: 'Muitas requisições.' });
      return;
    }
    const sizeFile = Array.isArray(req.params.sizeFile) ? req.params.sizeFile[0] : req.params.sizeFile;
    const sizeMatch = /^(\d+)\.png$/.exec(sizeFile || '');
    const size = sizeMatch ? Number(sizeMatch[1]) : 0;
    if (!ALLOWED_APK_ICON_SIZES.includes(size as (typeof ALLOWED_APK_ICON_SIZES)[number])) {
      res.status(400).json({ error: 'Tamanho de ícone inválido. Use 180, 192 ou 512.' });
      return;
    }
    const tenant = getActiveTenant();
    const cfg = resolveDefaultTenantApkConfig(tenant, resolvePublicBaseUrl(req));
    const png = await renderTenantAppIconPng({
      companyName: tenant.companyName,
      themeColor: cfg.themeColor,
      backgroundColor: cfg.backgroundColor,
      size,
      maskable: req.query.maskable === '1',
    });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(png);
  });

  app.get('/api/tenants/:id/apk/icon/:sizeFile', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'tenant_apk_icon', 180, 60_000)) {
      res.status(429).json({ error: 'Muitas requisições.' });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const sizeFile = Array.isArray(req.params.sizeFile) ? req.params.sizeFile[0] : req.params.sizeFile;
    const sizeMatch = /^(\d+)\.png$/.exec(sizeFile || '');
    const size = sizeMatch ? Number(sizeMatch[1]) : 0;
    if (!ALLOWED_APK_ICON_SIZES.includes(size as (typeof ALLOWED_APK_ICON_SIZES)[number])) {
      res.status(400).json({ error: 'Tamanho de ícone inválido. Use 180, 192 ou 512.' });
      return;
    }
    const tenant = findTenantByIdOrSlug(tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    const cfg = resolveDefaultTenantApkConfig(tenant, resolvePublicBaseUrl(req));
    const png = await renderTenantAppIconPng({
      companyName: tenant.companyName,
      themeColor: cfg.themeColor,
      backgroundColor: cfg.backgroundColor,
      size,
      maskable: req.query.maskable === '1',
    });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(png);
  });

  app.get('/api/tenants/:id/apk/manifest.webmanifest', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'tenant_apk_manifest', 120, 60_000)) {
      res.status(429).json({ error: 'Muitas requisições.' });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const tenant = findTenantByIdOrSlug(tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    const baseUrl = resolvePublicBaseUrl(req);
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildTenantWebManifest(tenant, baseUrl));
  });

  app.get('/api/tenants/:id/apk/config', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'tenant_apk_config_get', 60, 60_000)) {
      res.status(429).json({ error: 'Muitas requisições.' });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const activeTenant = getActiveTenant();
    const isAdmin = Boolean(req.authUser?.isSuperAdmin);
    if (!canCallerAccessTenant({ isSuperAdmin: isAdmin, activeTenantId: activeTenant.id, targetTenantId: tenantId })) {
      res.status(403).json({
        error: 'Você só pode consultar a configuração Android do seu próprio tenant.',
      });
      return;
    }
    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    const metadata = buildTenantAndroidAppMetadata(tenant, resolvePublicBaseUrl(req));
    res.setHeader('Cache-Control', 'no-store');
    res.json({ metadata });
  });

  app.put('/api/tenants/:id/apk/config', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'tenant_apk_config_put', 30, 60_000)) {
      res.status(429).json({ error: 'Limite de alterações atingido. Aguarde um minuto.' });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!assertTenantAccess(req, res, tenantId)) {
      return;
    }
    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    const baseUrl = resolvePublicBaseUrl(req);
    const currentConfig = resolveDefaultTenantApkConfig(tenant, baseUrl);
    const parsed = validateTenantApkConfigPatch(req.body, currentConfig);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    tenant.androidAppConfig = parsed.config;
    persistTenantsState();
    notifyStoreChanged();
    const metadata = buildTenantAndroidAppMetadata(tenant, baseUrl);
    res.json({ ok: true, metadata });
  });

  app.get('/api/tenants/:id/extension/config', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'tenant_extension_config_get', 60, 60_000)) {
      res.status(429).json({ error: 'Muitas requisições.' });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!assertTenantAccess(req, res, tenantId)) {
      return;
    }
    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    const baseUrl = resolvePublicBaseUrl(req);
    const config = tenant.browserExtensionConfig ?? createDefaultBrowserExtensionConfig();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      config,
      sidePanelUrl: buildExtensionSidePanelUrl({
        baseUrl,
        tenantSlug: tenant.slug,
        defaultSection: config.defaultSection,
      }),
      downloadUrl: `/api/tenants/${encodeURIComponent(tenant.id)}/extension/download`,
    });
  });

  app.put('/api/tenants/:id/extension/config', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'tenant_extension_config_put', 30, 60_000)) {
      res.status(429).json({ error: 'Limite de alterações atingido. Aguarde um minuto.' });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!assertTenantAccess(req, res, tenantId)) {
      return;
    }
    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    const current = tenant.browserExtensionConfig ?? createDefaultBrowserExtensionConfig();
    const parsed = validateBrowserExtensionConfigPatch(req.body, current);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    tenant.browserExtensionConfig = parsed.config;
    persistTenantsState();
    notifyStoreChanged();
    const baseUrl = resolvePublicBaseUrl(req);
    res.json({
      ok: true,
      config: parsed.config,
      sidePanelUrl: buildExtensionSidePanelUrl({
        baseUrl,
        tenantSlug: tenant.slug,
        defaultSection: parsed.config.defaultSection,
      }),
      downloadUrl: `/api/tenants/${encodeURIComponent(tenant.id)}/extension/download`,
    });
  });

  app.get('/api/tenants/:id/extension/download', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'tenant_extension_download', 20, 60_000)) {
      res.status(429).json({ error: 'Muitos downloads em sequência. Aguarde alguns segundos.' });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const activeTenant = getActiveTenant();
    const isAdmin = Boolean(req.authUser?.isSuperAdmin);
    if (!canCallerAccessTenant({ isSuperAdmin: isAdmin, activeTenantId: activeTenant.id, targetTenantId: tenantId })) {
      res.status(403).json({ error: 'Você só pode baixar a extensão do seu próprio tenant.' });
      return;
    }
    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    const baseUrl = resolvePublicBaseUrl(req);
    const bundle = await buildTenantBrowserExtensionZip(tenant, baseUrl);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${bundle.filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.send(bundle.buffer);
  });

  app.get('/api/tenants/:id/apk/assetlinks.json', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'tenant_apk_assetlinks', 60, 60_000)) {
      res.status(429).json({ error: 'Muitas requisições.' });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const activeTenant = getActiveTenant();
    const isAdmin = Boolean(req.authUser?.isSuperAdmin);
    if (!canCallerAccessTenant({ isSuperAdmin: isAdmin, activeTenantId: activeTenant.id, targetTenantId: tenantId })) {
      res.status(403).json({
        error: 'Você só pode baixar o assetlinks.json do seu próprio tenant.',
      });
      return;
    }
    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    const entries = buildAssetLinksEntries([tenant], resolvePublicBaseUrl(req));
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="assetlinks-${sanitizeApkSlug(tenant.slug)}.json"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(JSON.stringify(entries, null, 2));
  });

  app.get('/api/tenants/:id/apk/qr.svg', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'tenant_apk_qr', 120, 60_000)) {
      res.status(429).json({ error: 'Muitas requisições.' });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const tenant = findTenantByIdOrSlug(tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    const baseUrl = resolvePublicBaseUrl(req);
    const cfg = resolveDefaultTenantApkConfig(tenant, baseUrl);
    const installUrl = buildTenantApkInstallUrl(cfg.serverUrl, tenant.slug, cfg.defaultSection);
    const svg = await renderTenantInstallQrSvg(installUrl);
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.send(svg);
  });

  app.get('/api/tenants/:id/apk/builds', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'tenant_apk_builds_get', 90, 60_000)) {
      res.status(429).json({ error: 'Muitas requisições. Aguarde alguns segundos.' });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const activeTenant = getActiveTenant();
    const isAdmin = Boolean(req.authUser?.isSuperAdmin);
    if (!canCallerAccessTenant({ isSuperAdmin: isAdmin, activeTenantId: activeTenant.id, targetTenantId: tenantId })) {
      res.status(403).json({
        error: 'Você só pode gerenciar builds Android do seu próprio tenant.',
      });
      return;
    }
    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    const builds = Array.isArray(tenant.androidApkBuilds) ? tenant.androidApkBuilds : [];
    const metadata = buildTenantAndroidAppMetadata(tenant, resolvePublicBaseUrl(req));
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      builds,
      summary: computeApkBuildsSummary(builds),
      metadata,
    });
  });

  app.post('/api/tenants/:id/apk/builds', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'tenant_apk_builds_create', 25, 60_000)) {
      res.status(429).json({ error: 'Limite de criação de builds atingido. Aguarde um minuto.' });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!assertTenantAccess(req, res, tenantId)) {
      return;
    }
    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    const existing = Array.isArray(tenant.androidApkBuilds) ? tenant.androidApkBuilds : [];
    if (existing.length >= MAX_APK_BUILDS_PER_TENANT) {
      res.status(400).json({
        error: `Limite máximo de ${MAX_APK_BUILDS_PER_TENANT} builds por tenant atingido. Arquive ou remova versões antigas.`,
      });
      return;
    }
    const baseCfg = resolveDefaultTenantApkConfig(tenant, resolvePublicBaseUrl(req));
    const author = req.authUser?.email ? req.authUser.email.split('@')[0] : tenant.ownerName || 'Equipe';
    const parsed = validateNewApkBuildInput(req.body, tenant.id, baseCfg, existing, author);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    const nowIso = new Date().toISOString();
    const newBuild = {
      id: `apk-${crypto.randomBytes(6).toString('hex')}`,
      ...parsed.build,
      downloadsCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    tenant.androidApkBuilds = [newBuild, ...existing];
    persistTenantsState();
    notifyStoreChanged();
    res.status(201).json({
      ok: true,
      build: newBuild,
      builds: tenant.androidApkBuilds,
      summary: computeApkBuildsSummary(tenant.androidApkBuilds),
    });
  });

  app.patch('/api/tenants/:id/apk/builds/:buildId', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'tenant_apk_builds_update', 40, 60_000)) {
      res.status(429).json({ error: 'Limite de alterações atingido. Aguarde um minuto.' });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const buildId = Array.isArray(req.params.buildId) ? req.params.buildId[0] : req.params.buildId;
    if (!assertTenantAccess(req, res, tenantId)) {
      return;
    }
    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    const list = Array.isArray(tenant.androidApkBuilds) ? tenant.androidApkBuilds : [];
    const idx = list.findIndex((b) => b.id === buildId);
    if (idx < 0) {
      res.status(404).json({ error: 'Build não encontrada.' });
      return;
    }
    const parsed = validateApkBuildPatchInput(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    const nowIso = new Date().toISOString();
    const current = list[idx];
    const nextChannel = parsed.patch.channel ?? current.channel;
    const nextStatus = parsed.patch.status ?? current.status;
    const updated = {
      ...current,
      ...parsed.patch,
      updatedAt: nowIso,
      ...(nextStatus === 'publicado' && !current.publishedAt ? { publishedAt: nowIso } : {}),
    };
    if ('externalApkUrl' in parsed.patch && parsed.patch.externalApkUrl === undefined) {
      delete updated.externalApkUrl;
    }
    if ('sha256Checksum' in parsed.patch && parsed.patch.sha256Checksum === undefined) {
      delete updated.sha256Checksum;
    }
    if ('fileSizeMb' in parsed.patch && parsed.patch.fileSizeMb === undefined) {
      delete updated.fileSizeMb;
    }

    const nextList = list.map((b, i) => {
      if (i === idx) return updated;
      if (
        parsed.archivePreviousInChannel &&
        nextStatus === 'publicado' &&
        b.channel === nextChannel &&
        b.status === 'publicado'
      ) {
        return { ...b, status: 'arquivado' as const, updatedAt: nowIso };
      }
      return b;
    });
    tenant.androidApkBuilds = nextList;
    persistTenantsState();
    notifyStoreChanged();
    res.json({
      ok: true,
      build: updated,
      builds: nextList,
      summary: computeApkBuildsSummary(nextList),
    });
  });

  app.delete('/api/tenants/:id/apk/builds/:buildId', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'tenant_apk_builds_delete', 30, 60_000)) {
      res.status(429).json({ error: 'Limite de exclusões atingido. Aguarde um minuto.' });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const buildId = Array.isArray(req.params.buildId) ? req.params.buildId[0] : req.params.buildId;
    if (!assertTenantAccess(req, res, tenantId)) {
      return;
    }
    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    const list = Array.isArray(tenant.androidApkBuilds) ? tenant.androidApkBuilds : [];
    const nextList = list.filter((b) => b.id !== buildId);
    if (nextList.length === list.length) {
      res.status(404).json({ error: 'Build não encontrada.' });
      return;
    }
    tenant.androidApkBuilds = nextList;
    persistTenantsState();
    notifyStoreChanged();
    res.json({
      ok: true,
      builds: nextList,
      summary: computeApkBuildsSummary(nextList),
    });
  });

  app.post('/api/tenants/:id/apk/builds/:buildId/track-download', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'tenant_apk_builds_track', 60, 60_000)) {
      res.status(429).json({ error: 'Muitas requisições.' });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const buildId = Array.isArray(req.params.buildId) ? req.params.buildId[0] : req.params.buildId;
    if (!assertTenantAccess(req, res, tenantId)) {
      return;
    }
    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    const list = Array.isArray(tenant.androidApkBuilds) ? tenant.androidApkBuilds : [];
    const target = list.find((b) => b.id === buildId);
    if (!target) {
      res.status(404).json({ error: 'Build não encontrada.' });
      return;
    }
    target.downloadsCount = (Number.isFinite(target.downloadsCount) ? target.downloadsCount : 0) + 1;
    target.updatedAt = new Date().toISOString();
    persistTenantsState();
    res.json({
      ok: true,
      build: target,
      summary: computeApkBuildsSummary(list),
    });
  });

  app.get('/api/tenants/:id/android-apk-kit.zip', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'tenant_apk_zip', 20, 60_000)) {
      res.status(429).json({ error: 'Limite de downloads atingido. Aguarde um minuto.' });
      return;
    }
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const activeTenant = getActiveTenant();
    const isAdmin = Boolean(req.authUser?.isSuperAdmin);
    if (!canCallerAccessTenant({ isSuperAdmin: isAdmin, activeTenantId: activeTenant.id, targetTenantId: tenantId })) {
      res.status(403).json({
        error: 'Você só pode baixar o kit APK Android do seu próprio tenant.',
      });
      return;
    }
    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    const buildId = typeof req.query.buildId === 'string' ? req.query.buildId.trim() : '';
    const matchedBuild = buildId
      ? (tenant.androidApkBuilds ?? []).find((b) => b.id === buildId)
      : undefined;
    if (matchedBuild) {
      matchedBuild.downloadsCount =
        (Number.isFinite(matchedBuild.downloadsCount) ? matchedBuild.downloadsCount : 0) + 1;
      matchedBuild.updatedAt = new Date().toISOString();
      persistTenantsState();
    }
    const built = await buildTenantApkKitZip(
      tenant,
      resolvePublicBaseUrl(req),
      matchedBuild
        ? {
            versionName: matchedBuild.versionName,
            versionCode: matchedBuild.versionCode,
            packageId: matchedBuild.packageId,
            defaultSection: matchedBuild.defaultSection,
            channel: matchedBuild.channel,
            releaseNotes: matchedBuild.releaseNotes,
          }
        : undefined,
    );
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${built.filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Apk-Package-Id', built.config.packageId);
    res.setHeader('X-Apk-Version', built.config.versionName);
    res.send(built.zipBuffer);
  });

  // --- Super Admin Recurring Revenue (MRR), Gateways, Partners, Commissions & Supabase Routes ---
  app.get('/api/admin/overview', requireSuperAdmin, (_req: Request, res: Response) => {
    res.json(buildStatePayload({ isSuperAdmin: true }));
  });

  // --- Super Admin Global CRM (All Leads Across All Tenants) ---
  app.get('/api/admin/super-crm/leads', requireSuperAdmin, (_req: Request, res: Response) => {
    res.json(listSuperCrmLeads());
  });

  app.post('/api/admin/super-crm/leads/bulk', requireSuperAdmin, (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const action = body.action;
    if (!isValidSuperCrmBulkAction(action)) {
      res.status(400).json({ error: 'Ação em lote inválida.' });
      return;
    }
    if (rawItems.length === 0) {
      res.status(400).json({ error: 'Selecione ao menos um lead para executar a ação.' });
      return;
    }
    if (action === 'move_stage' && !isValidSuperCrmStage(body.stage)) {
      res.status(400).json({ error: 'Informe uma etapa válida para mover os leads.' });
      return;
    }
    if (action === 'add_tag' && (typeof body.tag !== 'string' || !body.tag.trim())) {
      res.status(400).json({ error: 'Informe uma tag válida para aplicar.' });
      return;
    }
    const items = rawItems
      .filter(
        (entry): entry is { tenantId: string; leadId: string } =>
          Boolean(entry) &&
          typeof (entry as Record<string, unknown>).tenantId === 'string' &&
          typeof (entry as Record<string, unknown>).leadId === 'string',
      )
      .map((entry) => ({ tenantId: entry.tenantId, leadId: entry.leadId }));
    if (items.length === 0) {
      res.status(400).json({ error: 'Lista de leads selecionados inválida.' });
      return;
    }
    const result = bulkUpdateSuperCrmLeads({
      items,
      action,
      stage: isValidSuperCrmStage(body.stage) ? body.stage : undefined,
      assignee: typeof body.assignee === 'string' ? body.assignee : undefined,
      tag: typeof body.tag === 'string' ? body.tag : undefined,
    });
    res.json({
      affectedCount: result.affectedCount,
      skippedCount: result.skippedCount,
      superCrm: listSuperCrmLeads(),
    });
  });

  // --- Super Admin Intent Audiences for New Niches ---
  app.get('/api/admin/super-crm/audiences/discovery', requireSuperAdmin, (_req: Request, res: Response) => {
    res.json(getSuperCrmIntentDiscovery());
  });

  app.post('/api/admin/super-crm/audiences', requireSuperAdmin, (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const targetNicheName = typeof body.targetNicheName === 'string' ? body.targetNicheName.trim() : '';
    if (!name || !targetNicheName) {
      res.status(400).json({ error: 'Informe o nome do público e o novo nicho alvo.' });
      return;
    }
    const created = createSuperCrmAudience({
      name,
      targetNicheName,
      description: typeof body.description === 'string' ? body.description : undefined,
      baseNicheId: typeof body.baseNicheId === 'string' ? body.baseNicheId : undefined,
      recommendedOffer: typeof body.recommendedOffer === 'string' ? body.recommendedOffer : undefined,
      recommendedPrompt: typeof body.recommendedPrompt === 'string' ? body.recommendedPrompt : undefined,
      sourceSuggestionKey: typeof body.sourceSuggestionKey === 'string' ? body.sourceSuggestionKey : undefined,
      filters: (body.filters && typeof body.filters === 'object' ? body.filters : {}) as Record<string, unknown>,
    });
    res.status(201).json({ audience: created, discovery: getSuperCrmIntentDiscovery() });
  });

  app.patch('/api/admin/super-crm/audiences/:id', requireSuperAdmin, (req: Request, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id || id.length > 128) {
      res.status(400).json({ error: 'ID de público inválido.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const updated = updateSuperCrmAudience(id, {
      name: typeof body.name === 'string' ? body.name : undefined,
      description: typeof body.description === 'string' ? body.description : undefined,
      targetNicheName: typeof body.targetNicheName === 'string' ? body.targetNicheName : undefined,
      baseNicheId: typeof body.baseNicheId === 'string' ? body.baseNicheId : undefined,
      recommendedOffer: typeof body.recommendedOffer === 'string' ? body.recommendedOffer : undefined,
      recommendedPrompt: typeof body.recommendedPrompt === 'string' ? body.recommendedPrompt : undefined,
      filters: body.filters && typeof body.filters === 'object' ? (body.filters as Record<string, unknown>) : undefined,
      recompute: Boolean(body.recompute),
    });
    if (!updated) {
      res.status(404).json({ error: 'Público não encontrado.' });
      return;
    }
    res.json({ audience: updated, discovery: getSuperCrmIntentDiscovery() });
  });

  app.delete('/api/admin/super-crm/audiences/:id', requireSuperAdmin, (req: Request, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id || id.length > 128) {
      res.status(400).json({ error: 'ID de público inválido.' });
      return;
    }
    const deleted = deleteSuperCrmAudience(id);
    if (!deleted) {
      res.status(404).json({ error: 'Público não encontrado.' });
      return;
    }
    res.json({ ok: true, discovery: getSuperCrmIntentDiscovery() });
  });

  app.post('/api/admin/super-crm/audiences/:id/tag', requireSuperAdmin, (req: Request, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id || id.length > 128) {
      res.status(400).json({ error: 'ID de público inválido.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const tag = typeof body.tag === 'string' ? body.tag : undefined;
    const result = tagSuperCrmAudienceLeads(id, tag);
    if (!result) {
      res.status(404).json({ error: 'Público não encontrado.' });
      return;
    }
    res.json({
      ...result,
      discovery: getSuperCrmIntentDiscovery(),
      superCrm: listSuperCrmLeads(),
    });
  });

  app.post('/api/admin/super-crm/audiences/:id/create-campaign', requireSuperAdmin, (req: Request, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id || id.length > 128) {
      res.status(400).json({ error: 'ID de público inválido.' });
      return;
    }
    const discovery = getSuperCrmIntentDiscovery();
    const audience = discovery.savedAudiences.find((a) => a.id === id);
    if (!audience) {
      res.status(404).json({ error: 'Público não encontrado.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const customProjectName =
      typeof body.projectName === 'string' ? body.projectName.trim().slice(0, 80) : '';
    const customOffer =
      typeof body.customOffer === 'string' ? body.customOffer.trim().slice(0, 260) : '';
    const customCampaignName =
      typeof body.campaignName === 'string' ? body.campaignName.trim().slice(0, 100) : '';
    const safeLandingUrl =
      typeof body.landingUrl === 'string' ? sanitizeHttpUrl(body.landingUrl) : '';

    // Also apply the niche tag to audience leads so targeting is consistent across CRM
    tagSuperCrmAudienceLeads(id, audience.targetNicheSlug);

    const activeTenant = getActiveTenant();
    const projectLabel = customProjectName || activeTenant.companyName;
    const session = store.sessions[0];
    const tomorrow = new Date(Date.now() + 24 * 3600 * 1000);
    const tomorrowIso = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(
      tomorrow.getDate(),
    ).padStart(2, '0')}`;
    const targetStages = Array.from(
      new Set(
        audience.members
          .map((m) => m.stage)
          .filter((s): s is LeadStage =>
            ['novo', 'qualificado', 'simulacao', 'proposta', 'fechado'].includes(s),
          ),
      ),
    );
    const effectiveStages: LeadStage[] =
      targetStages.length > 0 ? targetStages : ['novo', 'qualificado', 'simulacao', 'proposta'];
    const offerText =
      customOffer ||
      audience.recommendedOffer?.trim() ||
      `temos uma condição especial em ${audience.targetNicheName} para você`;
    const linkSuffix = safeLandingUrl ? ` Detalhes: ${safeLandingUrl}` : '';
    const messageTemplate = `Olá {{primeiro_nome}}! Aqui é da ${projectLabel}. Identificamos seu interesse e ${offerText}.${linkSuffix} Posso te enviar os detalhes agora?`;

    const created: BroadcastCampaign = {
      id: `camp-aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: (customCampaignName || `${projectLabel} — ${audience.name}`).slice(0, 100),
      targetStages: effectiveStages,
      targetCategories: [],
      onlyActiveAiLeads: false,
      sessionId: session?.id || 'default',
      messageTemplate,
      scheduledDateIso: tomorrowIso,
      scheduledTimeSlot: '10:00',
      scheduledAtIso: `${tomorrowIso}T13:00:00.000Z`,
      timezone: getTenantPlatformConfig(store.activeTenantId).aiRuntime.timezone || 'America/Sao_Paulo',
      throttleDelaySec: 8,
      status: 'agendada',
      createdAt: new Date().toISOString(),
      totalTargeted: audience.members.length,
      sentCount: 0,
      deliveredCount: 0,
      recipientLogs: [],
    };
    const savedCampaign = upsertTenantBroadcastCampaign(store.activeTenantId, created);
    res.status(201).json({
      campaign: savedCampaign,
      audienceName: audience.name,
      leadCount: audience.members.length,
      discovery: getSuperCrmIntentDiscovery(),
      superCrm: listSuperCrmLeads(),
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  app.get('/api/admin/super-crm/ads/status', requireSuperAdmin, (_req: Request, res: Response) => {
    const metaToken = Boolean(process.env.META_ADS_ACCESS_TOKEN?.trim());
    const metaAccount = Boolean(process.env.META_ADS_AD_ACCOUNT_ID?.trim());
    const googleDev = Boolean(process.env.GOOGLE_ADS_DEVELOPER_TOKEN?.trim());
    const googleCust = Boolean(process.env.GOOGLE_ADS_CUSTOMER_ID?.trim());
    const googleToken = Boolean(process.env.GOOGLE_ADS_ACCESS_TOKEN?.trim());
    res.json({
      metaAdsConfigured: metaToken && metaAccount,
      metaTokenSet: metaToken,
      metaAccountSet: metaAccount,
      googleAdsConfigured: googleDev && googleCust && googleToken,
      googleDeveloperTokenSet: googleDev,
      googleCustomerIdSet: googleCust,
      googleAccessTokenSet: googleToken,
    });
  });

  app.get('/api/admin/super-crm/ads/campaigns', requireSuperAdmin, (_req: Request, res: Response) => {
    const campaigns = listSuperCrmAdCampaigns();
    res.json({ campaigns });
  });

  app.post('/api/admin/super-crm/ads/campaigns', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_ads_create', 40, 60_000)) {
      res.status(429).json({ error: 'Muitas criações em sequência. Aguarde um minuto.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const draft = sanitizeAdCampaignDraft(body.draft);
    if (!draft) {
      res.status(400).json({ error: 'Informe ao menos o nome do projeto e da campanha.' });
      return;
    }
    const created = createSuperCrmAdCampaign({
      draft,
      status: typeof body.status === 'string' ? (body.status as AdCampaignStatus) : 'rascunho',
      audienceMembers: Array.isArray(body.audienceMembers)
        ? (body.audienceMembers as Parameters<typeof createSuperCrmAdCampaign>[0]['audienceMembers'])
        : undefined,
      audienceMetrics:
        body.audienceMetrics && typeof body.audienceMetrics === 'object'
          ? (body.audienceMetrics as Parameters<typeof createSuperCrmAdCampaign>[0]['audienceMetrics'])
          : undefined,
    });
    if (!created) {
      res.status(400).json({ error: 'Não foi possível salvar a campanha.' });
      return;
    }
    res.status(201).json({ campaign: created, campaigns: listSuperCrmAdCampaigns() });
  });

  app.patch('/api/admin/super-crm/ads/campaigns/:id', requireSuperAdmin, (req: Request, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id || id.length > 128) {
      res.status(400).json({ error: 'ID de campanha inválido.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const draft = body.draft ? sanitizeAdCampaignDraft(body.draft) : undefined;
    if (body.draft && !draft) {
      res.status(400).json({ error: 'Dados da campanha inválidos.' });
      return;
    }
    const updated = updateSuperCrmAdCampaign(id, {
      draft: draft ?? undefined,
      status: typeof body.status === 'string' ? (body.status as AdCampaignStatus) : undefined,
      audienceMembers: Array.isArray(body.audienceMembers)
        ? (body.audienceMembers as Parameters<typeof updateSuperCrmAdCampaign>[1]['audienceMembers'])
        : undefined,
      audienceMetrics:
        body.audienceMetrics && typeof body.audienceMetrics === 'object'
          ? (body.audienceMetrics as Parameters<typeof updateSuperCrmAdCampaign>[1]['audienceMetrics'])
          : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'Campanha Ads não encontrada.' });
      return;
    }
    res.json({ campaign: updated, campaigns: listSuperCrmAdCampaigns() });
  });

  app.post('/api/admin/super-crm/ads/campaigns/:id/duplicate', requireSuperAdmin, (req: Request, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id || id.length > 128) {
      res.status(400).json({ error: 'ID de campanha inválido.' });
      return;
    }
    const copy = duplicateSuperCrmAdCampaign(id);
    if (!copy) {
      res.status(404).json({ error: 'Campanha Ads não encontrada.' });
      return;
    }
    res.status(201).json({ campaign: copy, campaigns: listSuperCrmAdCampaigns() });
  });

  app.post('/api/admin/super-crm/ads/campaigns/:id/record-export', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_ads_log_export', 60, 60_000)) {
      res.status(429).json({ error: 'Muitos registros de exportação em sequência.' });
      return;
    }
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id || id.length > 128) {
      res.status(400).json({ error: 'ID de campanha inválido.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const validPlatforms: AdExportLogEntry['platform'][] = [
      'meta_ads',
      'google_ads',
      'whatsapp_interno',
      'json_bundle',
    ];
    const validModes: AdExportLogEntry['mode'][] = [
      'csv_download',
      'api_created',
      'csv_ready',
      'api_error',
      'internal_created',
    ];
    const platform = body.platform as AdExportLogEntry['platform'];
    const mode = body.mode as AdExportLogEntry['mode'];
    if (!validPlatforms.includes(platform) || !validModes.includes(mode)) {
      res.status(400).json({ error: 'Plataforma ou modo de exportação inválido.' });
      return;
    }
    const updated = recordSuperCrmAdCampaignExport(id, {
      platform,
      mode,
      detail: typeof body.detail === 'string' ? body.detail.trim().slice(0, 240) : undefined,
      externalCampaignId:
        typeof body.externalCampaignId === 'string'
          ? body.externalCampaignId.trim().slice(0, 120)
          : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'Campanha Ads não encontrada.' });
      return;
    }
    res.json({ campaign: updated, campaigns: listSuperCrmAdCampaigns() });
  });

  app.delete('/api/admin/super-crm/ads/campaigns/:id', requireSuperAdmin, (req: Request, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id || id.length > 128) {
      res.status(400).json({ error: 'ID de campanha inválido.' });
      return;
    }
    const ok = deleteSuperCrmAdCampaign(id);
    if (!ok) {
      res.status(404).json({ error: 'Campanha Ads não encontrada.' });
      return;
    }
    res.json({ ok: true, campaigns: listSuperCrmAdCampaigns() });
  });

  app.get('/api/ui/display-config', (_req: Request, res: Response) => {
    res.json({ config: getUiDisplayConfig() });
  });

  app.put('/api/admin/ui/display-config', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_ui_display_config', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas atualizações visuais em sequência. Aguarde um minuto.' });
      return;
    }
    const actor = req.authUser?.email || 'superadmin';
    const next = updateUiDisplayConfig(req.body ?? {}, actor);
    res.json({ config: next });
  });

  app.post('/api/admin/ui/display-config/reset', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_ui_display_reset', 15, 60_000)) {
      res.status(429).json({ error: 'Muitas restaurações em sequência. Aguarde um minuto.' });
      return;
    }
    const actor = req.authUser?.email || 'superadmin';
    const next = resetUiDisplayConfig(actor);
    res.json({ config: next });
  });

  app.post('/api/admin/super-crm/ads/export', requireSuperAdmin, async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_ads_export', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas exportações de anúncio em sequência. Aguarde um minuto.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const platform = body.platform as AdPlatform;
    if (platform !== 'meta_ads' && platform !== 'google_ads') {
      res.status(400).json({ error: 'Plataforma inválida. Use meta_ads ou google_ads.' });
      return;
    }
    const campaignId =
      typeof body.campaignId === 'string' && body.campaignId.trim().length <= 128
        ? body.campaignId.trim()
        : undefined;
    const draft = sanitizeAdCampaignDraft(body.draft);
    if (!draft) {
      res.status(400).json({ error: 'Informe o nome do projeto e o nome da campanha.' });
      return;
    }

    if (platform === 'meta_ads') {
      const token = process.env.META_ADS_ACCESS_TOKEN?.trim() ?? '';
      const rawAccountId = process.env.META_ADS_AD_ACCOUNT_ID?.trim().replace(/^act_/i, '') ?? '';
      const payloadPreview = buildMetaAdsApiPayload(draft);
      if (!token || !rawAccountId || !/^\d+$/.test(rawAccountId)) {
        const msg =
          'Credenciais META_ADS_ACCESS_TOKEN e META_ADS_AD_ACCOUNT_ID ainda não estão configuradas no .env do servidor. Use a exportação CSV pronta para o Meta Ads Manager ou configure as variáveis para envio direto.';
        const campaign = campaignId
          ? recordSuperCrmAdCampaignExport(campaignId, {
              platform,
              mode: 'csv_ready',
              detail: 'API Meta Ads não configurada (.env) · CSV pronto.',
            }) ?? undefined
          : undefined;
        res.json({
          exported: false,
          mode: 'csv_ready',
          platform,
          message: msg,
          payloadPreview,
          campaign,
        });
        return;
      }
      try {
        const metaRes = await fetch(
          `https://graph.facebook.com/v21.0/act_${rawAccountId}/campaigns`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(payloadPreview),
          },
        );
        const data = (await metaRes.json().catch(() => ({}))) as {
          id?: string;
          error?: { message?: string };
        };
        if (!metaRes.ok || !data.id) {
          const errMsg = data.error?.message || `Meta Ads respondeu HTTP ${metaRes.status}.`;
          const campaign = campaignId
            ? recordSuperCrmAdCampaignExport(campaignId, {
                platform,
                mode: 'api_error',
                detail: errMsg,
              }) ?? undefined
            : undefined;
          res.status(502).json({
            exported: false,
            mode: 'api_error',
            platform,
            error: errMsg,
            campaign,
          });
          return;
        }
        const campaign = campaignId
          ? recordSuperCrmAdCampaignExport(campaignId, {
              platform,
              mode: 'api_created',
              externalCampaignId: data.id,
              detail: 'Criada em modo PAUSED via Marketing API.',
            }) ?? undefined
          : undefined;
        res.status(201).json({
          exported: true,
          mode: 'api_created',
          platform,
          externalCampaignId: data.id,
          status: 'PAUSED',
          message: `Campanha criada em modo PAUSED no Meta Ads (ID: ${data.id}). Revise os criativos e público antes de ativar.`,
          campaign,
        });
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Falha de comunicação com Meta Marketing API.';
        const campaign = campaignId
          ? recordSuperCrmAdCampaignExport(campaignId, {
              platform,
              mode: 'api_error',
              detail: errMsg,
            }) ?? undefined
          : undefined;
        res.status(502).json({
          exported: false,
          mode: 'api_error',
          platform,
          error: errMsg,
          campaign,
        });
      }
      return;
    }

    // Google Ads direct API export
    const devToken = process.env.GOOGLE_ADS_DEVELOPER_TOKEN?.trim() ?? '';
    const customerId = (process.env.GOOGLE_ADS_CUSTOMER_ID?.trim() ?? '').replace(/-/g, '');
    const accessToken = process.env.GOOGLE_ADS_ACCESS_TOKEN?.trim() ?? '';
    const payloadPreview = buildGoogleAdsApiPayload(draft);
    if (!devToken || !customerId || !accessToken || !/^\d+$/.test(customerId)) {
      const msg =
        'Credenciais GOOGLE_ADS_DEVELOPER_TOKEN, GOOGLE_ADS_CUSTOMER_ID e GOOGLE_ADS_ACCESS_TOKEN ainda não estão configuradas no .env do servidor. Use o CSV do Google Ads Editor ou configure as variáveis para envio direto.';
      const campaign = campaignId
        ? recordSuperCrmAdCampaignExport(campaignId, {
            platform,
            mode: 'csv_ready',
            detail: 'API Google Ads não configurada (.env) · CSV pronto.',
          }) ?? undefined
        : undefined;
      res.json({
        exported: false,
        mode: 'csv_ready',
        platform,
        message: msg,
        payloadPreview,
        campaign,
      });
      return;
    }
    try {
      const gRes = await fetch(
        `https://googleads.googleapis.com/v18/customers/${customerId}/campaigns:mutate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'developer-token': devToken,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            operations: [
              {
                create: {
                  name: draft.campaignName.slice(0, 120),
                  advertisingChannelType: 'SEARCH',
                  status: 'PAUSED',
                },
              },
            ],
          }),
        },
      );
      const data = (await gRes.json().catch(() => ({}))) as {
        results?: Array<{ resourceName?: string }>;
        error?: { message?: string };
      };
      if (!gRes.ok || !data.results?.[0]?.resourceName) {
        const errMsg = data.error?.message || `Google Ads API respondeu HTTP ${gRes.status}.`;
        const campaign = campaignId
          ? recordSuperCrmAdCampaignExport(campaignId, {
              platform,
              mode: 'api_error',
              detail: errMsg,
            }) ?? undefined
          : undefined;
        res.status(502).json({
          exported: false,
          mode: 'api_error',
          platform,
          error: errMsg,
          campaign,
        });
        return;
      }
      const extId = data.results[0].resourceName;
      const campaign = campaignId
        ? recordSuperCrmAdCampaignExport(campaignId, {
            platform,
            mode: 'api_created',
            externalCampaignId: extId,
            detail: 'Criada em modo PAUSED via Google Ads API.',
          }) ?? undefined
        : undefined;
      res.status(201).json({
        exported: true,
        mode: 'api_created',
        platform,
        externalCampaignId: extId,
        status: 'PAUSED',
        message: `Campanha criada em modo PAUSED no Google Ads (${extId}). Revise grupos e palavras-chave antes de ativar.`,
        campaign,
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Falha de comunicação com Google Ads API.';
      const campaign = campaignId
        ? recordSuperCrmAdCampaignExport(campaignId, {
            platform,
            mode: 'api_error',
            detail: errMsg,
          }) ?? undefined
        : undefined;
      res.status(502).json({
        exported: false,
        mode: 'api_error',
        platform,
        error: errMsg,
        campaign,
      });
    }
  });

  app.post('/api/admin/super-crm/leads/:tenantId', requireSuperAdmin, (req: Request, res: Response) => {
    const tenantId = Array.isArray(req.params.tenantId) ? req.params.tenantId[0] : req.params.tenantId;
    if (!tenantId || tenantId.length > 128) {
      res.status(400).json({ error: 'Tenant inválido.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    if (!name || !phone) {
      res.status(400).json({ error: 'Informe nome e telefone do lead.' });
      return;
    }
    const created = createSuperCrmLead(tenantId, {
      name,
      phone,
      category: typeof body.category === 'string' ? body.category : undefined,
      creditAmount: typeof body.creditAmount === 'number' ? body.creditAmount : Number(body.creditAmount),
      termMonths: typeof body.termMonths === 'number' ? body.termMonths : Number(body.termMonths),
      stage: typeof body.stage === 'string' ? (body.stage as LeadStage) : undefined,
      notes: typeof body.notes === 'string' ? body.notes : undefined,
      assignee: typeof body.assignee === 'string' ? body.assignee : undefined,
      tags: Array.isArray(body.tags)
        ? body.tags.filter((t): t is string => typeof t === 'string')
        : undefined,
      aiPaused: typeof body.aiPaused === 'boolean' ? body.aiPaused : undefined,
    });
    if (!created) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    res.status(201).json({ lead: created, superCrm: listSuperCrmLeads() });
  });

  app.patch('/api/admin/super-crm/leads/:tenantId/:leadId', requireSuperAdmin, (req: Request, res: Response) => {
    const tenantId = Array.isArray(req.params.tenantId) ? req.params.tenantId[0] : req.params.tenantId;
    const leadId = Array.isArray(req.params.leadId) ? req.params.leadId[0] : req.params.leadId;
    if (!tenantId || !leadId || tenantId.length > 128 || leadId.length > 128) {
      res.status(400).json({ error: 'Identificador de tenant ou lead inválido.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const updated = updateSuperCrmLead(tenantId, leadId, {
      stage: typeof body.stage === 'string' ? (body.stage as LeadStage) : undefined,
      aiPaused: typeof body.aiPaused === 'boolean' ? body.aiPaused : undefined,
      assignee: typeof body.assignee === 'string' ? body.assignee : undefined,
      notes: typeof body.notes === 'string' ? body.notes : undefined,
      category: typeof body.category === 'string' ? body.category : undefined,
      name: typeof body.name === 'string' ? body.name : undefined,
      phone: typeof body.phone === 'string' ? body.phone : undefined,
      creditAmount:
        body.creditAmount !== undefined && body.creditAmount !== ''
          ? Number(body.creditAmount)
          : undefined,
      termMonths:
        body.termMonths !== undefined && body.termMonths !== ''
          ? Number(body.termMonths)
          : undefined,
      tags: Array.isArray(body.tags)
        ? body.tags.filter((t): t is string => typeof t === 'string')
        : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'Lead não encontrado neste tenant.' });
      return;
    }
    res.json({ lead: updated, superCrm: listSuperCrmLeads() });
  });

  app.delete('/api/admin/super-crm/leads/:tenantId/:leadId', requireSuperAdmin, (req: Request, res: Response) => {
    const tenantId = Array.isArray(req.params.tenantId) ? req.params.tenantId[0] : req.params.tenantId;
    const leadId = Array.isArray(req.params.leadId) ? req.params.leadId[0] : req.params.leadId;
    if (!tenantId || !leadId) {
      res.status(400).json({ error: 'Identificador inválido.' });
      return;
    }
    const deleted = deleteSuperCrmLead(tenantId, leadId);
    if (!deleted) {
      res.status(404).json({ error: 'Lead não encontrado neste tenant.' });
      return;
    }
    res.json({ ok: true, superCrm: listSuperCrmLeads() });
  });

  app.post('/api/admin/notifications/read', requireSuperAdmin, (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const notificationId = typeof body?.id === 'string' && body.id.trim() ? body.id.trim() : undefined;
    const superAdminNotifications = markSuperAdminNotificationsRead(notificationId);
    res.json({
      superAdminNotifications,
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  app.delete('/api/admin/notifications/:id', requireSuperAdmin, (req: Request, res: Response) => {
    const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!rawId) {
      res.status(400).json({ error: 'ID da notificação inválido.' });
      return;
    }
    const superAdminNotifications = dismissSuperAdminNotification(rawId);
    res.json({
      superAdminNotifications,
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  app.get('/api/admin/env', requireSuperAdmin, (_req: Request, res: Response) => {
    res.json(listSuperAdminEnvVars());
  });

  app.put('/api/admin/env', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_env_write', 25, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações no .env em sequência. Aguarde um minuto.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const result = updateSuperAdminEnvVars({
      updates:
        body?.updates && typeof body.updates === 'object' && !Array.isArray(body.updates)
          ? (body.updates as Record<string, unknown>)
          : undefined,
      clearKeys: Array.isArray(body?.clearKeys) ? body.clearKeys : undefined,
    });

    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }

    res.json({
      ...result.snapshot,
      appliedKeys: result.appliedKeys,
      clearedKeys: result.clearedKeys,
      requiresRestartKeys: result.requiresRestartKeys,
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  app.post('/api/admin/env/generate-ed25519', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_env_ed25519', 10, 60_000)) {
      res.status(429).json({ error: 'Muitas gerações de chave em sequência. Aguarde um minuto.' });
      return;
    }
    try {
      const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
      const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
      const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
      const result = updateSuperAdminEnvVars({
        updates: { TRIAL_SIGNING_PRIVATE_KEY_PEM: privatePem },
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      recordSecurityEvent({
        kind: 'pix_config_change',
        severity: 'critical',
        ip: req.ip,
        route: '/api/admin/env/generate-ed25519',
        summary: 'Nova chave Ed25519 gerada e gravada em TRIAL_SIGNING_PRIVATE_KEY_PEM pelo Super Admin.',
      });
      res.status(201).json({
        ...result.snapshot,
        appliedKeys: result.appliedKeys,
        requiresRestartKeys: result.requiresRestartKeys,
        publicKeyFingerprint: crypto.createHash('sha256').update(publicPem).digest('hex').slice(0, 16),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao gerar chave Ed25519 no servidor.',
      });
    }
  });

  app.delete('/api/admin/env/:key', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_env_write', 25, 60_000)) {
      res.status(429).json({ error: 'Muitas remoções no .env em sequência. Aguarde um minuto.' });
      return;
    }
    const rawKey = Array.isArray(req.params.key) ? req.params.key[0] : req.params.key;
    const result = deleteSuperAdminEnvVar(rawKey ?? '');
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({
      ...result.snapshot,
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  app.get('/api/admin/data-stack', requireSuperAdmin, (_req: Request, res: Response) => {
    res.json(getDataStackSnapshot());
  });

  app.post('/api/admin/data-stack/probe', requireSuperAdmin, async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_data_stack_probe', 20, 60_000)) {
      res.status(429).json({ error: 'Muitos testes de conexão em sequência. Aguarde um minuto.' });
      return;
    }
    const rawProvider = (req.body as Record<string, unknown> | undefined)?.providerId;
    if (typeof rawProvider !== 'string' || !isDataStackProviderId(rawProvider)) {
      res.status(400).json({ error: 'Provedor inválido para teste de conexão.' });
      return;
    }
    const result = await probeDataStackProvider(rawProvider);
    res.json(result);
  });

  app.get('/api/admin/scale/status', requireSuperAdmin, (_req: Request, res: Response) => {
    res.json(getScaleStatusSnapshot());
  });

  const ALLOWED_BLUEPRINT_KINDS = new Set<ScaleBlueprintKind>([
    'cloudrun',
    'kubernetes',
    'docker_compose',
    'nginx',
    'dockerfile',
  ]);

  app.get(
    '/api/admin/scale/blueprint/:kind',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const rawKind = (Array.isArray(req.params.kind) ? req.params.kind[0] : req.params.kind) || '';
      if (!ALLOWED_BLUEPRINT_KINDS.has(rawKind as ScaleBlueprintKind)) {
        res.status(400).json({ error: 'Tipo de manifesto inválido.' });
        return;
      }
      const rawTier = typeof req.query.tier === 'string' ? req.query.tier : '1k';
      const tier = isScaleTierId(rawTier) ? rawTier : '1k';
      const blueprint = buildScaleBlueprint(rawKind as ScaleBlueprintKind, tier);
      res.json({
        kind: rawKind as ScaleBlueprintKind,
        tier,
        ...blueprint,
      });
    },
  );

  // Support Collaborators Program — Public portal (/suporte) & Super Admin management
  app.get('/api/support-program', (req: Request, res: Response) => {
    const collaboratorId =
      typeof req.query.collaboratorId === 'string' ? req.query.collaboratorId : undefined;
    res.json(getPublicSupportProgramSnapshot(collaboratorId));
  });

  app.post('/api/support-program/missions/:id/submit', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'support_mission_submit', 15, 60_000)) {
      res.status(429).json({ error: 'Muitos envios em sequência. Aguarde um minuto.' });
      return;
    }
    const missionId = (Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) || '';
    const result = submitMissionCompletion(missionId, (req.body ?? {}) as Record<string, unknown>);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  });

  // Support Collaborators Working Desk (/suporte -> Atendimento)
  app.get('/api/support-workspace', (req: Request, res: Response) => {
    const collaboratorId =
      typeof req.query.collaboratorId === 'string' ? req.query.collaboratorId : undefined;
    res.json(getSupportWorkspaceSnapshot(collaboratorId));
  });

  app.post('/api/support-workspace/tickets', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'support_ticket_create', 20, 60_000)) {
      res.status(429).json({ error: 'Muitos chamados criados em sequência. Aguarde um minuto.' });
      return;
    }
    const result = createSupportTicket((req.body ?? {}) as Record<string, unknown>);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  });

  app.post('/api/support-workspace/tickets/:id/assign', (req: Request, res: Response) => {
    const ticketId = (Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) || '';
    const body = (req.body ?? {}) as Record<string, unknown>;
    const collaboratorId =
      typeof body.collaboratorId === 'string' && body.collaboratorId.trim()
        ? body.collaboratorId.trim()
        : null;
    const activeCollaboratorId =
      typeof body.activeCollaboratorId === 'string' && body.activeCollaboratorId.trim()
        ? body.activeCollaboratorId.trim()
        : collaboratorId;
    const result = assignSupportTicket(ticketId, collaboratorId, activeCollaboratorId);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/support-workspace/tickets/:id/messages', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'support_ticket_message', 60, 60_000)) {
      res.status(429).json({ error: 'Muitas mensagens em sequência. Aguarde um minuto.' });
      return;
    }
    const ticketId = (Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) || '';
    const result = addSupportTicketMessage(ticketId, (req.body ?? {}) as Record<string, unknown>);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  });

  app.patch('/api/support-workspace/tickets/:id/status', (req: Request, res: Response) => {
    const ticketId = (Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) || '';
    const body = (req.body ?? {}) as Record<string, unknown>;
    const nextStatus = String(body.status ?? '') as SupportTicketStatus;
    const actorId =
      typeof body.actorId === 'string' && body.actorId.trim() ? body.actorId.trim() : null;
    const result = updateSupportTicketStatus(ticketId, nextStatus, actorId);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.put('/api/support-workspace/shift', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const collaboratorId = typeof body.collaboratorId === 'string' ? body.collaboratorId.trim() : '';
    const status = String(body.status ?? '') as SupportShiftStatus;
    if (!collaboratorId) {
      res.status(400).json({ error: 'Selecione um colaborador ativo.' });
      return;
    }
    const result = setCollaboratorShiftStatus(collaboratorId, status);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  // Real-time Changelog / Novidades feed (GitHub live + local git + Studio + platform milestones)
  app.get('/api/changelog', async (req: Request, res: Response) => {
    const rawFilter = typeof req.query.filter === 'string' ? req.query.filter : 'all';
    const filter: 'all' | 'feature' | 'fix' =
      rawFilter === 'feature' || rawFilter === 'fix' ? rawFilter : 'all';
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const feed = await getChangelogFeed({
      isSuperAdmin: Boolean(req.authUser?.isSuperAdmin),
      forceRefresh,
      filter,
    });
    res.json(feed);
  });

  app.post('/api/changelog/refresh', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'changelog_refresh', 12, 60_000)) {
      res.status(429).json({ error: 'Aguarde alguns segundos antes de atualizar novamente.' });
      return;
    }
    const rawFilter = typeof req.query.filter === 'string' ? req.query.filter : 'all';
    const filter: 'all' | 'feature' | 'fix' =
      rawFilter === 'feature' || rawFilter === 'fix' ? rawFilter : 'all';
    const feed = await getChangelogFeed({
      isSuperAdmin: Boolean(req.authUser?.isSuperAdmin),
      forceRefresh: true,
      filter,
    });
    res.json(feed);
  });

  app.get('/api/admin/support-program', requireSuperAdmin, (_req: Request, res: Response) => {
    res.json(getAdminSupportProgramSnapshot());
  });

  app.put('/api/admin/support-program/config', requireSuperAdmin, (req: Request, res: Response) => {
    res.json(updateSupportProgramConfig((req.body ?? {}) as Record<string, unknown>));
  });

  app.post(
    '/api/admin/support-program/collaborators',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const result = createSupportCollaborator((req.body ?? {}) as Record<string, unknown>);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(201).json(result.snapshot);
    },
  );

  app.put(
    '/api/admin/support-program/collaborators/:id',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const id = (Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) || '';
      const result = updateSupportCollaborator(id, (req.body ?? {}) as Record<string, unknown>);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json(result.snapshot);
    },
  );

  app.delete(
    '/api/admin/support-program/collaborators/:id',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const id = (Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) || '';
      const result = deleteSupportCollaborator(id);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json(result.snapshot);
    },
  );

  app.post('/api/admin/support-program/goals', requireSuperAdmin, (req: Request, res: Response) => {
    const result = createSupportGoal((req.body ?? {}) as Record<string, unknown>);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json(result.snapshot);
  });

  app.put(
    '/api/admin/support-program/goals/:id',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const id = (Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) || '';
      const result = updateSupportGoal(id, (req.body ?? {}) as Record<string, unknown>);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json(result.snapshot);
    },
  );

  app.delete(
    '/api/admin/support-program/goals/:id',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const id = (Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) || '';
      const result = deleteSupportGoal(id);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json(result.snapshot);
    },
  );

  app.post(
    '/api/admin/support-program/missions',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const result = createSupportMission((req.body ?? {}) as Record<string, unknown>);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(201).json(result.snapshot);
    },
  );

  app.put(
    '/api/admin/support-program/missions/:id',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const id = (Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) || '';
      const result = updateSupportMission(id, (req.body ?? {}) as Record<string, unknown>);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json(result.snapshot);
    },
  );

  app.delete(
    '/api/admin/support-program/missions/:id',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const id = (Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) || '';
      const result = deleteSupportMission(id);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json(result.snapshot);
    },
  );

  app.post(
    '/api/admin/support-program/submissions/:id/review',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const id = (Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) || '';
      const body = (req.body ?? {}) as Record<string, unknown>;
      const decision = body.decision === 'rejected' ? 'rejected' : 'approved';
      const adminNote = typeof body.adminNote === 'string' ? body.adminNote : undefined;
      const result = reviewMissionSubmission(id, decision, adminNote);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json(result.snapshot);
    },
  );

  app.post(
    '/api/admin/support-program/bonuses',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const result = createSupportBonusEntry((req.body ?? {}) as Record<string, unknown>);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(201).json(result.snapshot);
    },
  );

  app.put(
    '/api/admin/support-program/bonuses/:id/status',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const id = (Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) || '';
      const rawStatus = String((req.body as Record<string, unknown> | undefined)?.status ?? '');
      const result = updateSupportBonusStatus(id, rawStatus as SupportBonusStatus);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json(result.snapshot);
    },
  );

  app.put('/api/admin/billing/gateways/:id', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_gateway_cfg', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações de gateway em sequência. Aguarde um minuto.' });
      return;
    }
    const gatewayId = (Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) as string;
    if (!isExternalGatewayId(gatewayId)) {
      res.status(400).json({
        error: `Gateway inválido. Utilize: ${EXTERNAL_GATEWAY_IDS.join(', ')}.`,
      });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    let cleanPriceIds: Partial<Record<Exclude<PlanId, 'trial'>, string>> | undefined;
    if (body.planPriceIds && typeof body.planPriceIds === 'object' && !Array.isArray(body.planPriceIds)) {
      const rawPrices = body.planPriceIds as Record<string, unknown>;
      cleanPriceIds = {};
      for (const pid of ['starter', 'pro', 'enterprise'] as const) {
        if (typeof rawPrices[pid] === 'string') {
          cleanPriceIds[pid] = rawPrices[pid]
            .replace(/[\x00-\x1F\x7F]/g, '')
            .trim()
            .slice(0, 80);
        }
      }
    }
    let cleanWalletAddress: string | undefined;
    if (gatewayId === 'web3' && typeof body.walletAddress === 'string') {
      const trimmedWallet = body.walletAddress.replace(/[\x00-\x1F\x7F]/g, '').trim();
      if (trimmedWallet && !isValidWeb3Address(trimmedWallet)) {
        res.status(400).json({
          error: 'Endereço de carteira Web3 inválido. Informe um endereço EVM público (0x + 40 caracteres hexadecimais).',
        });
        return;
      }
      cleanWalletAddress = trimmedWallet;
    }
    const sanitizeList = (raw: unknown, maxLen: number, maxItems: number, upper = false): string[] | undefined => {
      if (!Array.isArray(raw)) return undefined;
      return Array.from(
        new Set(
          raw
            .filter((item): item is string => typeof item === 'string')
            .map((item) => {
              const cleaned = item.replace(/[\x00-\x1F\x7F]/g, '').trim().slice(0, maxLen);
              return upper ? cleaned.toUpperCase() : cleaned;
            })
            .filter(Boolean),
        ),
      ).slice(0, maxItems);
    };
    const updated = updateGatewayConfig(gatewayId as ExternalGatewayId, {
      enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
      mode: body.mode === 'live' || body.mode === 'test' ? body.mode : undefined,
      acceptPix: typeof body.acceptPix === 'boolean' ? body.acceptPix : undefined,
      acceptCard: typeof body.acceptCard === 'boolean' ? body.acceptCard : undefined,
      acceptBoleto: typeof body.acceptBoleto === 'boolean' ? body.acceptBoleto : undefined,
      acceptWallet: typeof body.acceptWallet === 'boolean' ? body.acceptWallet : undefined,
      acceptCrypto: typeof body.acceptCrypto === 'boolean' ? body.acceptCrypto : undefined,
      walletAddress: cleanWalletAddress,
      supportedNetworks: sanitizeList(body.supportedNetworks, 24, 10),
      supportedTokens: sanitizeList(body.supportedTokens, 12, 12, true),
      autoRenewLicenses:
        typeof body.autoRenewLicenses === 'boolean' ? body.autoRenewLicenses : undefined,
      planPriceIds: cleanPriceIds,
    });
    res.json({ gateway: updated, state: buildStatePayload({ isSuperAdmin: true }) });
  });

  app.post('/api/admin/billing/checkout', requireSuperAdmin, async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_billing_checkout', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas sessões de checkout solicitadas. Aguarde um minuto.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    if (!isExternalGatewayId(body.gateway)) {
      res.status(400).json({
        error: `Gateway de checkout inválido. Utilize: ${EXTERNAL_GATEWAY_IDS.join(', ')}.`,
      });
      return;
    }
    const gateway = body.gateway;
    const tenantId = typeof body.tenantId === 'string' ? body.tenantId.trim() : '';
    const planIdRaw = typeof body.planId === 'string' ? body.planId.trim() : 'pro';
    const validPaidPlans: Array<Exclude<PlanId, 'trial'>> = ['starter', 'pro', 'enterprise'];
    const planId = validPaidPlans.includes(planIdRaw as Exclude<PlanId, 'trial'>)
      ? (planIdRaw as Exclude<PlanId, 'trial'>)
      : 'pro';

    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado para gerar link de checkout.' });
      return;
    }

    try {
      const result = await createGatewayCheckoutSession({
        gateway,
        gatewayConfig: store.gatewayConfigs[gateway],
        tenant,
        planId,
        publicBaseUrl: resolvePublicBaseUrl(req),
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Falha ao criar sessão de checkout no gateway.',
      });
    }
  });

  app.post('/api/admin/billing/transactions', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_billing_tx', 30, 60_000)) {
      res.status(429).json({ error: 'Muitos registros de cobrança em sequência. Aguarde um minuto.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const tenantId = typeof body.tenantId === 'string' ? body.tenantId.trim() : '';
    const validPlans: PlanId[] = ['trial', 'starter', 'pro', 'enterprise'];
    const planId = validPlans.includes(body.planId as PlanId) ? (body.planId as PlanId) : 'pro';
    const gateway: BillingGatewayId = isBillingGatewayId(body.gateway)
      ? body.gateway
      : 'manual_pix';
    const validStatuses: TransactionStatus[] = ['pago', 'pendente', 'falhou', 'estornado'];
    const status = validStatuses.includes(body.status as TransactionStatus)
      ? (body.status as TransactionStatus)
      : 'pago';
    const amountCheck = validateBillingAmountBRL(
      body.grossAmountBRL ?? PLAN_SPECS[planId].monthlyPriceBRL,
      status,
    );
    if (!amountCheck.valid) {
      res.status(400).json({ error: amountCheck.error });
      return;
    }
    const cycleCheck = validateBillingCycleDays(body.billingCycleDays);
    if (!cycleCheck.valid) {
      res.status(400).json({ error: cycleCheck.error });
      return;
    }

    const result = recordBillingPayment({
      tenantId,
      planId,
      gateway,
      grossAmountBRL: amountCheck.amount,
      status,
      partnerId: typeof body.partnerId === 'string' ? body.partnerId.trim() : undefined,
      partnerCode: typeof body.partnerCode === 'string' ? body.partnerCode.trim() : undefined,
      billingCycleDays: cycleCheck.days,
      externalRef: typeof body.externalRef === 'string' ? body.externalRef.trim() : undefined,
      note: typeof body.note === 'string' ? body.note.trim() : undefined,
      renewLicense: body.renewLicense !== false,
    });

    if (!result) {
      res.status(404).json({ error: 'Tenant não encontrado para registrar cobrança.' });
      return;
    }

    res.status(201).json({
      ...result,
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  app.post('/api/admin/partners', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_partners_mut', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações de parceiros em sequência. Aguarde um minuto.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const check = validateNewPartnerInput({
      name: body.name,
      email: body.email,
      referralCode: body.referralCode,
      commissionRatePercent: body.commissionRatePercent,
      pixKey: body.pixKey,
    });
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }
    try {
      const partner = addPartnerAffiliate(check.data);
      res.status(201).json({ partner, state: buildStatePayload({ isSuperAdmin: true }) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao criar parceiro.' });
    }
  });

  app.patch('/api/admin/partners/:id', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_partners_mut', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações de parceiros em sequência. Aguarde um minuto.' });
      return;
    }
    const partnerId = (Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) ?? '';
    const check = validatePartnerPatchInput((req.body ?? {}) as Record<string, unknown>);
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }
    const bodyRaw = (req.body ?? {}) as Record<string, unknown>;
    if (typeof bodyRaw.stepUpProofToken === 'string' && bodyRaw.stepUpProofToken.trim()) {
      const actorKey = req.authUser?.uid || req.ip || 'anon';
      const proofCheck = consumeStepUpProof({
        proofToken: bodyRaw.stepUpProofToken,
        actorKey,
        action: 'partner_payout_change',
      });
      if (!proofCheck.ok) {
        res.status(403).json({ error: proofCheck.error });
        return;
      }
    }
    const updated = updatePartnerAffiliate(partnerId, check.data);
    if (!updated) {
      res.status(404).json({ error: 'Parceiro não encontrado.' });
      return;
    }
    if (check.data.pixKey !== undefined || check.data.commissionRatePercent !== undefined) {
      recordSecurityEvent({
        kind: 'partner_payout_change',
        severity: 'critical',
        ip: req.ip,
        route: `/api/admin/partners/${partnerId}`,
        summary: `Dados de pagamento/comissão do parceiro ${updated.name || partnerId} alterados pelo Super Admin.`,
      });
    }
    res.json({ partner: updated, state: buildStatePayload({ isSuperAdmin: true }) });
  });

  app.delete('/api/admin/partners/:id', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_partners_mut', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas remoções em sequência. Aguarde um minuto.' });
      return;
    }
    const partnerId = (Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) ?? '';
    const deleted = deletePartnerAffiliate(partnerId);
    if (!deleted) {
      res.status(404).json({ error: 'Parceiro não encontrado.' });
      return;
    }
    res.json({ deleted: true, state: buildStatePayload({ isSuperAdmin: true }) });
  });

  app.post('/api/admin/commissions/bulk', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_commissions_mut', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações de comissões em sequência. Aguarde um minuto.' });
      return;
    }
    const check = validateBulkCommissionActionInput(req.body);
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }
    const result = bulkUpdateCommissionStatus(
      check.data.commissionIds,
      check.data.nextStatus,
      check.data.force,
    );
    res.json({
      updatedCount: result.updatedCount,
      skippedCount: result.skippedCount,
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  app.patch('/api/admin/commissions/:id', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_commissions_mut', 40, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações de comissões em sequência. Aguarde um minuto.' });
      return;
    }
    const commissionId = (Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) ?? '';
    const body = (req.body ?? {}) as Record<string, unknown>;
    const validStatuses: CommissionStatus[] = ['pendente', 'aprovada', 'paga', 'cancelada'];
    if (!validStatuses.includes(body.status as CommissionStatus)) {
      res.status(400).json({ error: 'Status de comissão inválido.' });
      return;
    }
    const existing = store.commissions.find((c) => c.id === commissionId);
    if (!existing) {
      res.status(404).json({ error: 'Comissão não encontrada.' });
      return;
    }
    const guard = evaluateCommissionTransition(
      existing.status,
      body.status as CommissionStatus,
      Boolean(body.force),
    );
    if (!guard.allowed) {
      res.status(409).json({ error: guard.reason });
      return;
    }
    const updated = updateCommissionStatus(commissionId, body.status as CommissionStatus);
    if (!updated) {
      res.status(404).json({ error: 'Comissão não encontrada.' });
      return;
    }
    res.json({ commission: updated, state: buildStatePayload({ isSuperAdmin: true }) });
  });

  app.put('/api/admin/supabase/config', requireSuperAdmin, (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    if (typeof body.projectUrl === 'string') {
      const trimmed = body.projectUrl.trim().replace(/\/+$/, '');
      if (trimmed) {
        try {
          const parsed = new URL(trimmed);
          if (parsed.protocol !== 'https:' || !parsed.hostname.endsWith('.supabase.co')) {
            res.status(400).json({
              error: 'A URL do Supabase deve usar HTTPS no formato https://<projeto>.supabase.co',
            });
            return;
          }
          supabaseRuntimeState.projectUrlOverride = parsed.origin;
        } catch {
          res.status(400).json({ error: 'URL do projeto Supabase inválida.' });
          return;
        }
      } else {
        supabaseRuntimeState.projectUrlOverride = '';
      }
    }
    if (typeof body.autoSyncTenants === 'boolean') {
      supabaseRuntimeState.autoSyncTenants = body.autoSyncTenants;
    }
    notifyStoreChanged();
    res.json({
      supabaseConfig: getSupabasePublicConfig(),
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  // =========================================================================
  // UNIVERSAL INSTALLER — SINGLE-USE HARDWARE-BOUND TRIAL & ED25519 SIGNATURE
  // =========================================================================
  app.get('/api/trial/public-key', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getTrialSigningPublicInfo());
  });

  app.post('/api/trial/activate', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'trial_activate', 15, 60_000)) {
      res.status(429).json({
        error: 'Muitas tentativas de ativação em pouco tempo. Aguarde um minuto.',
      });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const clientIp = extractRawClientIp(req.headers['x-forwarded-for'], req.ip);
    const contactObj =
      body.contact && typeof body.contact === 'object' && !Array.isArray(body.contact)
        ? (body.contact as Record<string, unknown>)
        : undefined;
    const telemetryObj =
      body.telemetry && typeof body.telemetry === 'object' && !Array.isArray(body.telemetry)
        ? (body.telemetry as Record<string, unknown>)
        : undefined;
    const geo = await resolveInstallationGeo({
      headers: req.headers as Record<string, unknown>,
      clientIp,
      cityState: typeof contactObj?.cityState === 'string' ? contactObj.cityState : undefined,
      timezone: typeof telemetryObj?.timezone === 'string' ? telemetryObj.timezone : undefined,
    });
    const result = activateSingleUseTrial({
      hardwareFingerprint: body.hardwareFingerprint,
      platform: body.platform,
      machineLabel: body.machineLabel,
      installerVersion: body.installerVersion,
      contact: body.contact,
      telemetry: body.telemetry,
      geo,
      clientIp,
    });
    if (!result.ok) {
      res.status(result.statusCode).json({ error: result.error });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      reusedExisting: result.reusedExisting,
      record: result.record,
      certificate: result.certificate,
    });
  });

  app.post('/api/trial/verify', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'trial_verify', 40, 60_000)) {
      res.status(429).json({
        error: 'Muitas verificações de licença em pouco tempo. Aguarde um instante.',
      });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const clientIp = extractRawClientIp(req.headers['x-forwarded-for'], req.ip);
    const geo = await resolveInstallationGeo({
      headers: req.headers as Record<string, unknown>,
      clientIp,
    });
    const result = verifySignedTrialCertificate({
      canonicalPayload: body.canonicalPayload,
      signatureBase64: body.signatureBase64,
      hardwareFingerprint: body.hardwareFingerprint,
      geo,
      clientIp,
    });
    if (!result.ok) {
      res.status(result.statusCode).json({ error: result.error });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      valid: result.valid,
      reason: result.reason,
      ...(result.record ? { record: result.record } : {}),
    });
  });

  app.post('/api/trial/telemetry', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'trial_telemetry', 60, 60_000)) {
      res.status(429).json({
        error: 'Muitos eventos de telemetria em pouco tempo. Aguarde um instante.',
      });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const clientIp = extractRawClientIp(req.headers['x-forwarded-for'], req.ip);
    const contactObj =
      body.contact && typeof body.contact === 'object' && !Array.isArray(body.contact)
        ? (body.contact as Record<string, unknown>)
        : undefined;
    const telemetryObj =
      body.telemetry && typeof body.telemetry === 'object' && !Array.isArray(body.telemetry)
        ? (body.telemetry as Record<string, unknown>)
        : undefined;
    const geo = await resolveInstallationGeo({
      headers: req.headers as Record<string, unknown>,
      clientIp,
      cityState: typeof contactObj?.cityState === 'string' ? contactObj.cityState : undefined,
      timezone: typeof telemetryObj?.timezone === 'string' ? telemetryObj.timezone : undefined,
    });
    const result = recordInstallationHeartbeat({
      hardwareFingerprint: body.hardwareFingerprint,
      licenseKey: body.licenseKey,
      telemetry: body.telemetry,
      contact: body.contact,
      geo,
      installerVersion: body.installerVersion,
      clientIp,
    });
    if (!result.ok) {
      res.status(result.statusCode).json({ error: result.error });
      return;
    }
    const looked = lookupTrialRecordAndCert({
      hardwareFingerprint: body.hardwareFingerprint,
      licenseKey: body.licenseKey,
    });
    res.json({
      ok: true,
      record: result.record,
      ...(looked ? { certificate: looked.certificate } : {}),
      store: getTrialStorePublicInfo(),
    });
  });

  app.get('/api/trial/store-info', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, store: getTrialStorePublicInfo() });
  });

  app.get('/api/trial/self-status', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'trial_self_status', 60, 60_000)) {
      res.status(429).json({ error: 'Muitas consultas em pouco tempo. Aguarde alguns segundos.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    const saved = readSavedTrialCert();
    const remoteBase = getSafeLicenseServerUrl(
      saved?.licenseServerUrl || process.env.ZAPSAASPRO_LICENSE_SERVER_URL,
    );
    const queryKey =
      typeof req.query.licenseKey === 'string' ? req.query.licenseKey.trim().toUpperCase() : '';
    const hwHash = typeof saved?.hardwareHash === 'string' ? saved.hardwareHash.trim() : '';

    // If running locally on an installed EXE pointing to a remote license server, refresh from server first
    if (remoteBase && (hwHash || queryKey)) {
      try {
        const selfHost = `${req.protocol}://${req.get('host')}`;
        if (!remoteBase.startsWith(selfHost)) {
          const remoteRes = await fetch(`${remoteBase}/api/trial/lookup`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              hardwareFingerprint: hwHash || undefined,
              licenseKey: queryKey || saved?.record?.licenseKey || undefined,
            }),
            signal: AbortSignal.timeout(8000),
          });
          if (remoteRes.ok) {
            const remoteData = (await remoteRes.json()) as {
              ok?: boolean;
              record?: TrialLicensePublicRecord;
              certificate?: import('./shared/trialLicense.js').SignedTrialCertificate;
              store?: import('./shared/trialLicense.js').TrialStorePublicInfo;
            };
            if (remoteData.ok && remoteData.record) {
              writeSavedTrialCert({
                ...(saved || {}),
                licenseServerUrl: remoteBase,
                hardwareHash: hwHash || saved?.hardwareHash,
                record: remoteData.record,
                ...(remoteData.certificate ? { certificate: remoteData.certificate } : {}),
                ...(remoteData.store ? { store: remoteData.store } : {}),
                lastSyncedAt: new Date().toISOString(),
              });
              res.json({
                ok: true,
                installedLocally: Boolean(saved),
                syncedOnline: true,
                record: remoteData.record,
                store: remoteData.store || getTrialStorePublicInfo(),
              });
              return;
            }
          }
        }
      } catch {
        // Fallback to local snapshot when offline
      }
    }

    const localLook = lookupTrialRecordAndCert({
      hardwareFingerprint: hwHash || undefined,
      licenseKey: queryKey || saved?.record?.licenseKey || undefined,
    });
    if (localLook) {
      res.json({
        ok: true,
        installedLocally: Boolean(saved),
        syncedOnline: true,
        record: localLook.record,
        store: getTrialStorePublicInfo(),
      });
      return;
    }

    res.json({
      ok: true,
      installedLocally: Boolean(saved),
      syncedOnline: false,
      record: saved?.record || null,
      store: saved?.store || getTrialStorePublicInfo(),
    });
  });

  app.post('/api/trial/lookup', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'trial_lookup', 40, 60_000)) {
      res.status(429).json({ error: 'Muitas consultas em pouco tempo. Aguarde um instante.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const looked = lookupTrialRecordAndCert({
      hardwareFingerprint: body.hardwareFingerprint,
      licenseKey: body.licenseKey,
    });
    res.setHeader('Cache-Control', 'no-store');
    if (!looked) {
      res.status(404).json({ error: 'Instalação não encontrada.' });
      return;
    }
    res.json({
      ok: true,
      record: looked.record,
      certificate: looked.certificate,
      store: getTrialStorePublicInfo(),
    });
  });

  const shouldForwardToRemoteLicenseServer = (req: Request, saved: ReturnType<typeof readSavedTrialCert>): string | null => {
    const remoteBase = getSafeLicenseServerUrl(
      saved?.licenseServerUrl || process.env.ZAPSAASPRO_LICENSE_SERVER_URL,
    );
    if (!remoteBase) return null;
    const selfHost = `${req.protocol}://${req.get('host')}`;
    if (remoteBase.startsWith(selfHost)) return null;
    return remoteBase;
  };

  app.post('/api/trial/activate-key', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'trial_activate_key', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas tentativas de ativação. Aguarde um minuto.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const paidKeyRaw =
      typeof body.paidLicenseKey === 'string' ? body.paidLicenseKey.trim().toUpperCase() : '';
    if (!paidKeyRaw || paidKeyRaw.length < 6) {
      res.status(400).json({ error: 'Informe uma chave de licença válida (ex: ZAP-PRO-XXXX-XXXX-XXXX).' });
      return;
    }
    const saved = readSavedTrialCert();
    const hwFingerprint =
      (typeof body.hardwareFingerprint === 'string' && body.hardwareFingerprint.trim()) ||
      saved?.hardwareHash ||
      undefined;
    const currentLicenseKey =
      (typeof body.currentLicenseKey === 'string' && body.currentLicenseKey.trim().toUpperCase()) ||
      saved?.record?.licenseKey ||
      undefined;

    const remoteBase = shouldForwardToRemoteLicenseServer(req, saved);
    if (remoteBase) {
      try {
        const remoteRes = await fetch(`${remoteBase}/api/trial/activate-key`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            paidLicenseKey: paidKeyRaw,
            hardwareFingerprint: hwFingerprint,
            currentLicenseKey,
          }),
          signal: AbortSignal.timeout(12_000),
        });
        const remoteData = (await remoteRes.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          record?: TrialLicensePublicRecord;
          certificate?: import('./shared/trialLicense.js').SignedTrialCertificate;
          store?: import('./shared/trialLicense.js').TrialStorePublicInfo;
        };
        if (!remoteRes.ok) {
          res.status(remoteRes.status).json({ error: remoteData.error || 'Chave não pôde ser ativada no servidor.' });
          return;
        }
        if (remoteData.ok && remoteData.record) {
          writeSavedTrialCert({
            ...(saved || {}),
            licenseServerUrl: remoteBase,
            hardwareHash: hwFingerprint || saved?.hardwareHash,
            record: remoteData.record,
            ...(remoteData.certificate ? { certificate: remoteData.certificate } : {}),
            ...(remoteData.store ? { store: remoteData.store } : {}),
            lastSyncedAt: new Date().toISOString(),
          });
        }
        res.json(remoteData);
        return;
      } catch {
        res.status(502).json({ error: 'Servidor de licenças indisponível no momento. Tente novamente em instantes.' });
        return;
      }
    }

    // 1. Check real tenant license keys in Super Admin store
    const matchingTenant = store.tenants.find(
      (t) => t.licenseKey.trim().toUpperCase() === paidKeyRaw,
    );
    if (matchingTenant) {
      if (matchingTenant.licenseStatus === 'suspensa' || matchingTenant.licenseStatus === 'expirada') {
        res.status(403).json({
          error: `Esta chave está com status "${matchingTenant.licenseStatus}". Fale com o suporte para regularizar.`,
        });
        return;
      }
      const upgraded = upgradeTrialRecordToPaid({
        hardwareFingerprint: hwFingerprint,
        currentLicenseKey,
        paidLicenseKey: paidKeyRaw,
        planId: matchingTenant.planId,
        expiresAt: matchingTenant.expiresAt,
        durationDays: 30,
        actor: `Chave ${matchingTenant.companyName || matchingTenant.planId}`,
      });
      if (!upgraded.ok) {
        res.status(upgraded.statusCode).json({ error: upgraded.error });
        return;
      }
      if (saved) {
        writeSavedTrialCert({
          ...saved,
          hardwareHash: hwFingerprint || saved.hardwareHash,
          record: upgraded.record,
          certificate: upgraded.certificate,
          store: getTrialStorePublicInfo(),
          lastSyncedAt: new Date().toISOString(),
        });
      }
      res.json({
        ok: true,
        record: upgraded.record,
        certificate: upgraded.certificate,
        store: getTrialStorePublicInfo(),
      });
      return;
    }

    // 2. Check if already assigned as a paid key inside trialLicenseStore
    const existingByPaidKey = lookupTrialRecordAndCert({ licenseKey: paidKeyRaw });
    if (existingByPaidKey && existingByPaidKey.record.tier === 'paid') {
      if (saved) {
        writeSavedTrialCert({
          ...saved,
          record: existingByPaidKey.record,
          certificate: existingByPaidKey.certificate,
          store: getTrialStorePublicInfo(),
          lastSyncedAt: new Date().toISOString(),
        });
      }
      res.json({
        ok: true,
        record: existingByPaidKey.record,
        certificate: existingByPaidKey.certificate,
        store: getTrialStorePublicInfo(),
      });
      return;
    }

    res.status(404).json({
      error: 'Chave não encontrada no servidor. Confira o código recebido ou solicite uma nova chave.',
    });
  });

  app.post('/api/trial/request-extension', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'trial_request_ext', 15, 60_000)) {
      res.status(429).json({ error: 'Muitas solicitações em pouco tempo. Aguarde um minuto.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const saved = readSavedTrialCert();
    const hwFingerprint =
      (typeof body.hardwareFingerprint === 'string' && body.hardwareFingerprint.trim()) ||
      saved?.hardwareHash ||
      undefined;
    const licenseKey =
      (typeof body.licenseKey === 'string' && body.licenseKey.trim().toUpperCase()) ||
      saved?.record?.licenseKey ||
      undefined;

    const remoteBase = shouldForwardToRemoteLicenseServer(req, saved);
    if (remoteBase) {
      try {
        const remoteRes = await fetch(`${remoteBase}/api/trial/request-extension`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            hardwareFingerprint: hwFingerprint,
            licenseKey,
            requestedDays: body.requestedDays,
            reason: body.reason,
            contactName: body.contactName,
            contactPhone: body.contactPhone,
            contactEmail: body.contactEmail,
          }),
          signal: AbortSignal.timeout(12_000),
        });
        const remoteData = (await remoteRes.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          record?: TrialLicensePublicRecord;
        };
        if (!remoteRes.ok) {
          res.status(remoteRes.status).json({ error: remoteData.error || 'Falha ao enviar solicitação.' });
          return;
        }
        if (remoteData.ok && remoteData.record && saved) {
          writeSavedTrialCert({
            ...saved,
            record: remoteData.record,
            lastSyncedAt: new Date().toISOString(),
          });
        }
        res.json(remoteData);
        return;
      } catch {
        res.status(502).json({ error: 'Servidor de licenças indisponível no momento. Tente novamente em instantes.' });
        return;
      }
    }

    const result = requestTrialExtension({
      hardwareFingerprint: hwFingerprint,
      licenseKey,
      requestedDays: body.requestedDays,
      reason: body.reason,
      contactName: body.contactName,
      contactPhone: body.contactPhone,
      contactEmail: body.contactEmail,
    });
    if (!result.ok) {
      res.status(result.statusCode).json({ error: result.error });
      return;
    }
    if (saved) {
      writeSavedTrialCert({
        ...saved,
        record: result.record,
        lastSyncedAt: new Date().toISOString(),
      });
    }
    res.json({ ok: true, record: result.record, request: result.request });
  });

  const syncTrialRecordToCrm = (rec: TrialLicensePublicRecord, actor: string) => {
    const nowIso = new Date().toISOString();
    const displayName =
      rec.contact.companyName ||
      rec.contact.contactName ||
      rec.machineLabel ||
      rec.licenseKey;
    const phone = rec.contact.phone || rec.licenseKey;
    const notes = buildInstallationCrmNotes(rec);
    const customFields: Record<string, string> = {
      origem_instalador: 'Instalador Universal',
      licenca_trial: rec.licenseKey,
      hardware_id: rec.hardwareIdPreview,
      sistema_operacional: `${rec.platform}${rec.telemetry.osVersion ? ` ${rec.telemetry.osVersion}` : ''}`,
      email_contato: rec.contact.email || '',
      cidade_uf: rec.contact.cityState || '',
      segmento: rec.contact.segment || '',
    };

    const existing =
      (rec.crmLeadId ? store.leads.find((l) => l.id === rec.crmLeadId) : undefined) ||
      store.leads.find((l) => l.customFields?.licenca_trial === rec.licenseKey);

    if (existing) {
      existing.name = displayName;
      if (rec.contact.phone) existing.phone = rec.contact.phone;
      existing.notes = notes;
      existing.customFields = { ...existing.customFields, ...customFields };
      existing.lastInteraction = `Hoje, ${getTimeStampShort()}`;
      appendLeadActivity(existing, {
        action: 'updated',
        summary: `Telemetria atualizada a partir da instalação ${rec.licenseKey} (${rec.hardwareIdPreview}).`,
        actor,
        at: nowIso,
      });
      markInstallationCrmSynced(rec.id, existing.id);
      return { leadId: existing.id, created: false };
    }

    const newLeadId = `lead-trl-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const newLead: Lead = {
      id: newLeadId,
      name: displayName,
      phone,
      category: rec.contact.segment || 'Instalação Trial',
      creditAmount: 0,
      termMonths: 12,
      stage: 'novo' as LeadStage,
      aiPaused: true,
      tags: ['Instalador Universal', 'Trial Hardware', rec.platform],
      waitingSinceIso: nowIso,
      lastClientMessageAt: nowIso,
      lastInteraction: `Hoje, ${getTimeStampShort()}`,
      notes,
      customFields,
      activityLog: [],
      messages: [
        {
          id: `msg-${Date.now()}`,
          sender: 'cliente' as const,
          text: `Instalação trial ativada (${rec.licenseKey}) em ${rec.machineLabel} — ${rec.platform}${rec.telemetry.osVersion ? ` ${rec.telemetry.osVersion}` : ''}.`,
          timestamp: getTimeStampShort(),
          mediaType: 'text' as const,
        },
      ],
    };
    appendLeadActivity(newLead, {
      action: 'created',
      summary: `Lead importado automaticamente da telemetria do instalador (${rec.hardwareIdPreview}).`,
      actor,
      at: nowIso,
    });
    store.leads.unshift(newLead);
    markInstallationCrmSynced(rec.id, newLead.id);
    return { leadId: newLead.id, created: true };
  };

  app.get('/api/admin/trial-licenses', requireSuperAdmin, (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getAdminTrialOverview());
  });

  app.get('/api/admin/trial-licenses/events', requireSuperAdmin, (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    res.write(`data: ${JSON.stringify({ type: 'connected', at: new Date().toISOString() })}\n\n`);

    const unsubscribe = subscribeTrialEvents((event) => {
      try {
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      } catch {
        // Ignore broken stream writes
      }
    });

    const keepalive = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepalive);
      }
    }, 20_000);

    req.on('close', () => {
      clearInterval(keepalive);
      unsubscribe();
      res.end();
    });
  });

  app.get('/api/admin/trial-licenses/export.csv', requireSuperAdmin, (_req: Request, res: Response) => {
    const csv = buildTrialTelemetryCsv(listAllTrialPublicRecords());
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="telemetria-instalacoes-crm.csv"');
    res.setHeader('Cache-Control', 'no-store');
    res.send(csv);
  });

  app.put('/api/admin/trial-licenses/config', requireSuperAdmin, (req: Request, res: Response) => {
    const result = updateTrialLicenseConfig(req.body ?? {});
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ ok: true, ...getAdminTrialOverview() });
  });

  app.put('/api/admin/trial-licenses/:id/contact', requireSuperAdmin, (req: Request, res: Response) => {
    const id = String(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id || '').trim();
    const result = updateInstallationContact(id, req.body ?? {});
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json({ ok: true, record: result.record, ...getAdminTrialOverview() });
  });

  app.post('/api/admin/trial-licenses/:id/sync-crm', requireSuperAdmin, (req: Request, res: Response) => {
    const id = String(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id || '').trim();
    const rec = getTrialPublicRecordById(id);
    if (!rec) {
      res.status(404).json({ error: 'Instalação não encontrada.' });
      return;
    }
    const actor = req.authUser?.email || 'Super Admin';
    const syncRes = syncTrialRecordToCrm(rec, actor);
    notifyStoreChanged();
    res.json({ ok: true, ...syncRes, ...getAdminTrialOverview() });
  });

  app.post('/api/admin/trial-licenses/sync-crm-all', requireSuperAdmin, (req: Request, res: Response) => {
    const actor = req.authUser?.email || 'Super Admin';
    const records = listAllTrialPublicRecords();
    let createdCount = 0;
    let updatedCount = 0;
    for (const rec of records) {
      const r = syncTrialRecordToCrm(rec, actor);
      if (r.created) createdCount += 1;
      else updatedCount += 1;
    }
    if (records.length > 0) notifyStoreChanged();
    res.json({ ok: true, createdCount, updatedCount, ...getAdminTrialOverview() });
  });

  app.post('/api/admin/trial-licenses/:id/revoke', requireSuperAdmin, (req: Request, res: Response) => {
    const id = String(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id || '').trim();
    if (!id) {
      res.status(400).json({ error: 'ID da licença de teste ausente.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = revokeTrialLicense(id, body.reason);
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json({ ok: true, record: result.record, ...getAdminTrialOverview() });
  });

  app.post('/api/admin/trial-licenses/:id/extend', requireSuperAdmin, (req: Request, res: Response) => {
    const id = String(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id || '').trim();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const actor = req.authUser?.email || 'Super Admin';
    const result = extendTrialLicense(id, {
      days: body.days ?? 7,
      reason: body.reason,
      clearRevoked: body.clearRevoked !== false,
      actor,
    });
    if (!result.ok) {
      res.status(result.statusCode).json({ error: result.error });
      return;
    }
    res.json({ ok: true, record: result.record, ...getAdminTrialOverview() });
  });

  app.post('/api/admin/trial-licenses/:id/reject-extension', requireSuperAdmin, (req: Request, res: Response) => {
    const id = String(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id || '').trim();
    const actor = req.authUser?.email || 'Super Admin';
    const result = rejectTrialExtensionRequest(id, actor);
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json({ ok: true, record: result.record, ...getAdminTrialOverview() });
  });

  app.post('/api/admin/trial-licenses/:id/grant-paid-key', requireSuperAdmin, (req: Request, res: Response) => {
    const id = String(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id || '').trim();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const planRaw = typeof body.planId === 'string' ? body.planId.trim().toLowerCase() : 'pro';
    const validPaidPlans: PlanId[] = ['starter', 'pro', 'enterprise'];
    const planId: PlanId = validPaidPlans.includes(planRaw as PlanId) ? (planRaw as PlanId) : 'pro';
    const daysRaw = Number(body.durationDays ?? 30);
    const durationDays = Number.isInteger(daysRaw) && daysRaw >= 1 && daysRaw <= 3650 ? daysRaw : 30;
    const customKey =
      typeof body.licenseKey === 'string' && body.licenseKey.trim().length >= 6
        ? body.licenseKey.trim().toUpperCase()
        : '';
    const paidLicenseKey = customKey || generatePaidKeyCode(planId);
    const actor = req.authUser?.email || 'Super Admin';

    const result = upgradeTrialRecordToPaid({
      trialId: id,
      paidLicenseKey,
      planId,
      durationDays,
      actor,
    });
    if (!result.ok) {
      res.status(result.statusCode).json({ error: result.error });
      return;
    }
    res.json({
      ok: true,
      paidLicenseKey,
      record: result.record,
      ...getAdminTrialOverview(),
    });
  });

  app.post('/api/admin/supabase/test', requireSuperAdmin, async (_req: Request, res: Response) => {
    const cfg = getSupabasePublicConfig();
    if (!cfg.projectUrl) {
      res.status(400).json({
        error: 'Informe a URL do projeto Supabase (ex: https://seu-projeto.supabase.co) ou configure SUPABASE_URL no servidor.',
      });
      return;
    }
    const apiKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
    const start = Date.now();
    try {
      const parsed = await assertPublicHttpsEndpoint(cfg.projectUrl, {
        label: 'URL Supabase',
        allowedHostSuffix: '.supabase.co',
      });
      const probe = await fetch(`${parsed.origin}/rest/v1/`, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
        headers: apiKey ? { apikey: apiKey, Authorization: `Bearer ${apiKey}` } : {},
      });
      const latencyMs = Date.now() - start;
      if (probe.status >= 300 && probe.status < 400) {
        res.status(400).json({ error: 'Redirecionamento não permitido durante teste Supabase.' });
        return;
      }
      const ok = probe.status >= 200 && probe.status < 500;
      supabaseRuntimeState.lastTestedAt = new Date().toISOString();
      supabaseRuntimeState.lastTestOk = ok;
      supabaseRuntimeState.lastTestMessage = ok
        ? `Projeto Supabase acessível (HTTP ${probe.status} · ${latencyMs} ms).`
        : `Resposta inesperada do Supabase (HTTP ${probe.status}).`;
      res.json({
        ok,
        latencyMs,
        message: supabaseRuntimeState.lastTestMessage,
        supabaseConfig: getSupabasePublicConfig(),
      });
    } catch (err) {
      supabaseRuntimeState.lastTestedAt = new Date().toISOString();
      supabaseRuntimeState.lastTestOk = false;
      supabaseRuntimeState.lastTestMessage =
        err instanceof Error ? err.message : 'Falha de rede ao alcançar o projeto Supabase.';
      res.status(502).json({
        ok: false,
        message: supabaseRuntimeState.lastTestMessage,
        supabaseConfig: getSupabasePublicConfig(),
      });
    }
  });

  // =========================================================================
  // SUPER ADMIN AI COMMAND CENTER (Estritamente protegido por requireSuperAdmin)
  // =========================================================================
  const VALID_AUTONOMY_MODES: SuperAdminAutonomyMode[] = [
    'supervisionado',
    'hibrido',
    'autonomo_total',
  ];
  const VALID_MANDATE_IDS: SuperAdminMandateId[] = [
    'auto_grace_vip',
    'auto_approve_commissions',
    'upsell_quota_detector',
    'health_heartbeat_watchdog',
    'trial_conversion_coach',
    'compliance_suspend_expired',
    'fleet_ota_rollout',
  ];

  app.put('/api/admin/ai-employee/config', requireSuperAdmin, (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const patch: Parameters<typeof updateSuperAdminAiConfig>[0] = {};

    if (body.employeeName !== undefined) {
      if (
        typeof body.employeeName !== 'string' ||
        !body.employeeName.trim() ||
        body.employeeName.trim().length > 40
      ) {
        res.status(400).json({ error: 'Nome do funcionário de IA inválido (1 a 40 caracteres).' });
        return;
      }
      patch.employeeName = body.employeeName.trim();
    }
    if (body.employeeTitle !== undefined) {
      if (
        typeof body.employeeTitle !== 'string' ||
        !body.employeeTitle.trim() ||
        body.employeeTitle.trim().length > 80
      ) {
        res.status(400).json({ error: 'Cargo do funcionário de IA inválido (1 a 80 caracteres).' });
        return;
      }
      patch.employeeTitle = body.employeeTitle.trim();
    }
    if (body.autonomyMode !== undefined) {
      if (!VALID_AUTONOMY_MODES.includes(body.autonomyMode as SuperAdminAutonomyMode)) {
        res.status(400).json({ error: 'Modo de autonomia inválido.' });
        return;
      }
      patch.autonomyMode = body.autonomyMode as SuperAdminAutonomyMode;
    }
    if (body.executiveInstructions !== undefined) {
      if (typeof body.executiveInstructions !== 'string' || body.executiveInstructions.length > 1000) {
        res.status(400).json({ error: 'Diretrizes executivas inválidas (máximo de 1000 caracteres).' });
        return;
      }
      patch.executiveInstructions = body.executiveInstructions;
    }
    if (body.maxAutoApproveCommissionBRL !== undefined) {
      const cap = Number(body.maxAutoApproveCommissionBRL);
      if (!Number.isFinite(cap) || cap < 0 || cap > 50000) {
        res.status(400).json({ error: 'Teto financeiro de comissão inválido (0 a 50.000).' });
        return;
      }
      patch.maxAutoApproveCommissionBRL = cap;
    }
    if (body.quotaUpsellThresholdPercent !== undefined) {
      const pct = Number(body.quotaUpsellThresholdPercent);
      if (!Number.isFinite(pct) || pct < 50 || pct > 99) {
        res.status(400).json({ error: 'Limiar de cota para upsell inválido (50% a 99%).' });
        return;
      }
      patch.quotaUpsellThresholdPercent = pct;
    }
    if (body.expiringSoonDays !== undefined) {
      const days = Number(body.expiringSoonDays);
      if (!Number.isFinite(days) || days < 1 || days > 30) {
        res.status(400).json({ error: 'Antecedência de vencimento inválida (1 a 30 dias).' });
        return;
      }
      patch.expiringSoonDays = days;
    }
    if (body.maxLatencyAlertMs !== undefined) {
      const ms = Number(body.maxLatencyAlertMs);
      if (!Number.isFinite(ms) || ms < 400 || ms > 10000) {
        res.status(400).json({ error: 'Limiar de latência inválido (400 a 10.000 ms).' });
        return;
      }
      patch.maxLatencyAlertMs = ms;
    }

    const rawMandates = body.mandateUpdates ?? body.mandates;
    if (rawMandates !== undefined) {
      if (!Array.isArray(rawMandates)) {
        res.status(400).json({ error: 'Lista de missões delegadas inválida.' });
        return;
      }
      const sanitizedMandates: NonNullable<typeof patch.mandateUpdates> = [];
      for (const item of rawMandates) {
        if (!item || typeof item !== 'object') continue;
        const m = item as Record<string, unknown>;
        if (!VALID_MANDATE_IDS.includes(m.id as SuperAdminMandateId)) continue;
        const threshold =
          m.thresholdValue !== undefined && Number.isFinite(Number(m.thresholdValue))
            ? Number(m.thresholdValue)
            : undefined;
        sanitizedMandates.push({
          id: m.id as SuperAdminMandateId,
          enabled: typeof m.enabled === 'boolean' ? m.enabled : undefined,
          autoExecuteInHybrid:
            typeof m.autoExecuteInHybrid === 'boolean' ? m.autoExecuteInHybrid : undefined,
          thresholdValue: threshold,
        });
      }
      patch.mandateUpdates = sanitizedMandates;
    }

    const updated = updateSuperAdminAiConfig(patch);
    res.json({
      superAdminAi: updated,
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  app.post('/api/admin/ai-employee/audit', requireSuperAdmin, async (_req: Request, res: Response) => {
    const preDiagnostics = getSuperAdminDiagnosticsSnapshot();
    const mrrAnalytics = computeMrrAnalytics(
      store.tenants,
      store.billingTransactions,
      store.commissions,
    );
    const activeGateways = getPublicGatewayConfigs()
      .filter((g) => g.enabled)
      .map((g) => g.id);

    let geminiUsed = false;
    let geminiNote: string | null = null;
    let briefingOverride: Parameters<typeof applySuperAdminAudit>[0] = undefined;

    if (hasGeminiKey()) {
      try {
        const contextPrompt = buildSuperAdminExecutiveContext({
          config: store.superAdminAi,
          report: preDiagnostics,
          mrrAnalytics,
          partnersCount: store.partners.length,
          activeGateways,
        });
        const aiBriefing = await generateSuperAdminExecutiveBriefing(contextPrompt);
        briefingOverride = {
          source: 'gemini',
          headline: aiBriefing.headline,
          executiveSummary: aiBriefing.executiveSummary,
          topPriorities: aiBriefing.topPriorities,
        };
        geminiUsed = true;
      } catch (err) {
        geminiNote =
          err instanceof Error
            ? `Gemini indisponível (${err.message}); auditoria estruturada aplicada.`
            : 'Gemini indisponível no momento; auditoria estruturada aplicada.';
      }
    } else {
      geminiNote =
        'Configure GEMINI_API_KEY no ambiente do servidor para briefings generativos; análise estruturada em tempo real aplicada.';
    }

    const auditResult = applySuperAdminAudit(briefingOverride);
    res.json({
      diagnostics: auditResult.diagnostics,
      briefing: auditResult.briefing,
      geminiUsed,
      geminiNote,
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  app.post('/api/admin/ai-employee/actions/:actionId/execute', requireSuperAdmin, (req: Request, res: Response) => {
    const actionId =
      (Array.isArray(req.params.actionId) ? req.params.actionId[0] : req.params.actionId) ?? '';
    if (!actionId.trim()) {
      res.status(400).json({ error: 'Identificador da ação obrigatório.' });
      return;
    }
    const result = executeSuperAdminAiAction(actionId.trim(), 'super_admin');
    if (!result.ok) {
      res.status(404).json({ error: result.message });
      return;
    }
    res.json({
      ok: true,
      action: result.action,
      message: result.message,
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  app.post('/api/admin/ai-employee/actions/:actionId/dismiss', requireSuperAdmin, (req: Request, res: Response) => {
    const actionId =
      (Array.isArray(req.params.actionId) ? req.params.actionId[0] : req.params.actionId) ?? '';
    const body = req.body as Record<string, unknown>;
    const reason =
      typeof body.reason === 'string' && body.reason.trim()
        ? body.reason.trim().slice(0, 200)
        : undefined;
    if (!actionId.trim()) {
      res.status(400).json({ error: 'Identificador da ação obrigatório.' });
      return;
    }
    const result = dismissSuperAdminAiAction(actionId.trim(), reason);
    if (!result.ok) {
      res.status(404).json({ error: result.message });
      return;
    }
    res.json({
      ok: true,
      action: result.action,
      message: result.message,
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  app.post('/api/admin/ai-employee/run-autopilot', requireSuperAdmin, (_req: Request, res: Response) => {
    const result = runSuperAdminAutopilot();
    res.json({
      ...result,
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  function runVegaCommandLocally(rawInput: string): VegaCommandExecutionResult {
    const parsed = resolveCommandForText(rawInput) ?? parseVegaCommand('/ajuda')!;
    const studioState = getStudioState();
    const diagnostics = getSuperAdminDiagnosticsSnapshot();
    const mrrAnalytics = computeMrrAnalytics(
      store.tenants,
      store.billingTransactions,
      store.commissions,
    );
    const activeGateways = getPublicGatewayConfigs()
      .filter((g) => g.enabled)
      .map((g) => g.id);

    return executeVegaCommand(
      parsed,
      {
        config: store.superAdminAi,
        diagnostics,
        mrrAnalytics,
        billingTransactions: store.billingTransactions,
        tenants: store.tenants,
        commissions: store.commissions,
        partners: store.partners,
        telemetryEvents: store.telemetryEvents,
        activeGateways,
        fleetPolicy: studioState.fleetPolicy,
        vpsBlueprints: studioState.vpsBlueprints,
      },
      {
        runAudit: () => {
          const audit = applySuperAdminAudit();
          return { diagnostics: audit.diagnostics, headline: audit.briefing.headline };
        },
        runAutopilot: () => runSuperAdminAutopilot(),
        executeAction: (actionId) => executeSuperAdminAiAction(actionId, 'super_admin'),
        dismissAction: (actionId, reason) => dismissSuperAdminAiAction(actionId, reason),
        approveCommission: (commissionId) => {
          const updated = updateCommissionStatus(commissionId, 'aprovada');
          return updated ? { ok: true, partnerName: updated.partnerName } : { ok: false };
        },
        renewTenant: (tenantId, days) => {
          const updated = updateTenantLicense(tenantId, { renewDays: days, status: 'ativa' });
          return updated ? { ok: true, companyName: updated.companyName } : { ok: false };
        },
        extendTenantGrace: (tenantId, hours) => {
          const updated = updateTenantLicense(tenantId, { graceHours: hours });
          return updated ? { ok: true, companyName: updated.companyName } : { ok: false };
        },
        suspendTenant: (tenantId) => {
          const updated = updateTenantLicense(tenantId, { status: 'suspensa' });
          return updated ? { ok: true, companyName: updated.companyName } : { ok: false };
        },
        setAutonomyMode: (mode) => {
          updateSuperAdminAiConfig({ autonomyMode: mode });
          return { ok: true, mode };
        },
        triggerOta: (mode) => {
          const res = triggerFleetOtaRollout({ mode });
          if (!res.ok) return { ok: false, error: res.error };
          return {
            ok: true,
            affectedNodes: res.affectedNodes,
            targetVersionTag: res.policy.targetVersionTag,
          };
        },
      },
    );
  }

  app.post('/api/admin/ai-employee/command', requireSuperAdmin, (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawCommand = typeof body.command === 'string' ? body.command.trim() : '';
    if (!rawCommand || rawCommand.length > 600) {
      res.status(400).json({ error: 'Informe um comando válido (1 a 600 caracteres).' });
      return;
    }
    const result = runVegaCommandLocally(rawCommand);
    res.json({
      result,
      employeeName: store.superAdminAi.employeeName,
      state: result.stateChanged ? buildStatePayload({ isSuperAdmin: true }) : undefined,
    });
  });

  app.post('/api/admin/ai-employee/ask', requireSuperAdmin, async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const question = typeof body.question === 'string' ? body.question.trim() : '';
    if (!question || question.length > 600) {
      res.status(400).json({ error: 'Digite uma pergunta ou comando (1 a 600 caracteres).' });
      return;
    }

    // Always execute deterministic commands directly without calling an AI model.
    const matchedCommand = resolveCommandForText(question);
    if (matchedCommand) {
      const result = runVegaCommandLocally(question);
      res.json({
        answer: formatCommandResultAsText(result),
        answeredAt: result.executedAt,
        employeeName: store.superAdminAi.employeeName,
        commandResult: result,
        state: result.stateChanged ? buildStatePayload({ isSuperAdmin: true }) : undefined,
      });
      return;
    }

    if (!hasGeminiKey()) {
      const helpResult = runVegaCommandLocally('/ajuda');
      const fallbackResult = {
        ...helpResult,
        title: `Modo direto (sem IA) — ${store.superAdminAi.employeeName}`,
        summary:
          'GEMINI_API_KEY não configurada para perguntas abertas, mas todos os comandos abaixo executam diretamente com dados reais:',
      };
      res.json({
        answer: formatCommandResultAsText(fallbackResult),
        answeredAt: fallbackResult.executedAt,
        employeeName: store.superAdminAi.employeeName,
        commandResult: fallbackResult,
      });
      return;
    }

    try {
      const diagnostics = getSuperAdminDiagnosticsSnapshot();
      const mrrAnalytics = computeMrrAnalytics(
        store.tenants,
        store.billingTransactions,
        store.commissions,
      );
      const activeGateways = getPublicGatewayConfigs()
        .filter((g) => g.enabled)
        .map((g) => g.id);
      const contextPrompt = buildSuperAdminExecutiveContext({
        config: store.superAdminAi,
        report: diagnostics,
        mrrAnalytics,
        partnersCount: store.partners.length,
        activeGateways,
      });
      const answer = await answerSuperAdminExecutiveQuestion(contextPrompt, question);
      res.json({
        answer,
        answeredAt: new Date().toISOString(),
        employeeName: store.superAdminAi.employeeName,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Erro ao consultar o modelo Gemini para o Copiloto Executivo.';
      res.status(502).json({ error: msg });
    }
  });

  // =========================================================================
  // SITE ANALYTICS & VISITOR INTELLIGENCE
  // Coleta pública validada; leitura e reset estritamente Super Admin
  // =========================================================================
  app.post('/api/analytics/collect', async (req: Request, res: Response) => {
    const body = req.body as AnalyticsCollectPayload | null;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Payload de telemetria inválido.' });
      return;
    }
    const verifiedUser = req.authUser
      ? {
          authStatus: req.authUser.isSuperAdmin
            ? ('super_admin' as const)
            : ('logado' as const),
          email: req.authUser.email,
          displayName: req.authUser.name,
        }
      : { authStatus: 'anonimo' as const };

    const clientIp = extractRawClientIp(req.headers['x-forwarded-for'], req.ip);
    const resolvedGeo = await resolveInstallationGeo({
      headers: req.headers as Record<string, unknown>,
      clientIp,
      timezone: typeof body.timezone === 'string' ? body.timezone : undefined,
    });

    const result = ingestSiteAnalyticsEvent({
      payload: body,
      headers: req.headers,
      remoteIp: req.ip || req.socket?.remoteAddress,
      userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '',
      verifiedUser,
      resolvedGeo,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error ?? 'Evento inválido.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/public/signup-draft', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'signup_draft', 30, 60_000)) {
      res.status(429).json({
        error: 'Muitas atualizações de rascunho em pouco tempo. Aguarde um instante.',
      });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const visitorId = typeof body.visitorId === 'string' ? body.visitorId.trim() : '';
    const clean = sanitizeSignupDraftInput(body);
    if (!visitorId || !clean) {
      res.status(400).json({ error: 'Dados insuficientes para salvar rascunho.' });
      return;
    }

    const clientIp = extractRawClientIp(req.headers['x-forwarded-for'], req.ip);
    const resolvedGeo = await resolveInstallationGeo({
      headers: req.headers as Record<string, unknown>,
      clientIp,
      timezone: typeof body.timezone === 'string' ? body.timezone : undefined,
    });

    const nowIso = new Date().toISOString();
    const displayName = clean.companyName || clean.name || clean.email || 'Visitante em Cadastro';
    const placeLabel = resolvedGeo
      ? [resolvedGeo.city, resolvedGeo.region].filter(Boolean).join('/')
      : '';
    const statusTag = clean.completed ? 'Cadastro concluído' : 'Cadastro em andamento';

    // Immediately create or update a deduplicated CRM lead so progress is never lost
    let existingLead =
      store.leads.find((l) => l.customFields?.signup_visitor_id === visitorId) ||
      (clean.email
        ? store.leads.find(
            (l) =>
              l.customFields?.origem_cadastro_site === 'true' &&
              (l.customFields?.email_contato || '').toLowerCase() === clean.email,
          )
        : undefined);

    const draftNotes = [
      `[${statusTag} — ${clean.progressPercent}%] Origem: Página /cadastro`,
      clean.companyName ? `Empresa: ${clean.companyName}` : '',
      clean.name ? `Responsável: ${clean.name}` : '',
      clean.email ? `E-mail: ${clean.email}` : '',
      clean.phone ? `WhatsApp: ${clean.phone}` : '',
      `Nicho: ${clean.nicheId}`,
      placeLabel ? `Localização: ${placeLabel}` : '',
      `Atualizado em: ${new Date(nowIso).toLocaleString('pt-BR')}`,
    ]
      .filter(Boolean)
      .join('\n');

    const customFields: Record<string, string> = {
      origem_cadastro_site: 'true',
      signup_visitor_id: visitorId,
      progresso_cadastro: `${clean.progressPercent}%`,
      email_contato: clean.email,
      nicho_interesse: clean.nicheId,
      ...(placeLabel ? { cidade_uf: placeLabel } : {}),
    };

    if (existingLead) {
      existingLead.name = displayName;
      if (clean.phone) existingLead.phone = clean.phone;
      existingLead.category = clean.nicheId || existingLead.category;
      existingLead.notes = draftNotes;
      existingLead.customFields = { ...existingLead.customFields, ...customFields };
      existingLead.tags = Array.from(
        new Set([
          ...(existingLead.tags ?? []).filter(
            (t) => t !== 'Cadastro em andamento' && t !== 'Cadastro concluído',
          ),
          'Site',
          statusTag,
          clean.nicheId,
        ]),
      );
      existingLead.lastInteraction = `Hoje, ${getTimeStampShort()}`;
      appendLeadActivity(existingLead, {
        action: 'updated',
        summary: clean.completed
          ? `Cadastro do tenant concluído (${displayName}).`
          : `Rascunho atualizado em tempo real (${clean.progressPercent}% preenchido).`,
        actor: 'Visitante do Site',
        at: nowIso,
      });
    } else {
      existingLead = {
        id: `lead-site-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name: displayName,
        phone: clean.phone || clean.email || visitorId,
        category: clean.nicheId || 'Novo Tenant',
        creditAmount: 0,
        termMonths: 12,
        stage: (clean.completed ? 'qualificado' : 'novo') as LeadStage,
        aiPaused: true,
        tags: ['Site', statusTag, clean.nicheId],
        waitingSinceIso: nowIso,
        lastClientMessageAt: nowIso,
        lastInteraction: `Hoje, ${getTimeStampShort()}`,
        notes: draftNotes,
        customFields,
        activityLog: [],
        messages: [
          {
            id: `msg-${Date.now()}`,
            sender: 'cliente' as const,
            text: `Visitante iniciou o preenchimento do novo tenant em /cadastro (${clean.progressPercent}% concluído).`,
            timestamp: getTimeStampShort(),
            mediaType: 'text' as const,
          },
        ],
      };
      appendLeadActivity(existingLead, {
        action: 'created',
        summary: `Lead criado automaticamente ao iniciar cadastro no site (${placeLabel || 'Localização via IP'}).`,
        actor: 'Visitante do Site',
        at: nowIso,
      });
      store.leads.unshift(existingLead);
    }

    const storeResult = upsertVisitorSignupDraft({
      visitorId,
      sessionId: typeof body.sessionId === 'string' ? body.sessionId : undefined,
      draft: clean,
      crmLeadId: existingLead.id,
      headers: req.headers,
      remoteIp: req.ip || req.socket?.remoteAddress,
      userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '',
      timezone: typeof body.timezone === 'string' ? body.timezone : undefined,
      language: typeof body.language === 'string' ? body.language : undefined,
      resolvedGeo,
    });

    notifyStoreChanged();

    if (!storeResult.ok) {
      res.status(400).json({ error: storeResult.error });
      return;
    }

    res.json({
      ok: true,
      crmLeadId: existingLead.id,
      progressPercent: clean.progressPercent,
      updatedAt: nowIso,
    });
  });

  app.get('/api/admin/analytics/events', requireSuperAdmin, (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    res.write(`data: ${JSON.stringify({ type: 'connected', at: new Date().toISOString() })}\n\n`);

    const unsubscribe = subscribeSiteVisitorEvents((event) => {
      try {
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      } catch {
        // Ignore broken stream writes
      }
    });

    const keepalive = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepalive);
      }
    }, 20_000);

    req.on('close', () => {
      clearInterval(keepalive);
      unsubscribe();
      res.end();
    });
  });

  app.get('/api/admin/analytics', requireSuperAdmin, (_req: Request, res: Response) => {
    res.json({
      summary: getSiteAnalyticsSummary(),
    });
  });

  app.delete('/api/admin/analytics', requireSuperAdmin, (_req: Request, res: Response) => {
    const summary = resetSiteAnalyticsData();
    res.json({
      summary,
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  app.post(
    '/api/admin/analytics/visitors/bulk-delete',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const check = validateBulkVisitorDeleteInput(req.body);
      if (!check.valid) {
        res.status(400).json({ error: check.error });
        return;
      }
      const { removedCount, summary } = deleteSiteAnalyticsVisitors(check.visitorIds);
      res.json({
        removedCount,
        summary,
        state: buildStatePayload({ isSuperAdmin: true }),
      });
    },
  );

  app.get('/api/public/lgpd-banner', (_req: Request, res: Response) => {
    res.json({
      config: getLgpdBannerConfig(),
    });
  });

  app.put('/api/admin/lgpd-banner', requireSuperAdmin, (req: Request, res: Response) => {
    const result = updateLgpdBannerConfig(req.body);
    if (!result.valid) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({
      config: result.config,
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  app.post('/api/admin/lgpd-banner/reset', requireSuperAdmin, (_req: Request, res: Response) => {
    const config = resetLgpdBannerConfig();
    res.json({
      config,
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  // =========================================================================
  // SUPER ADMIN STUDIO: SITE VERSIONS, GITHUB DEPLOY, VPS SETUP & SUB-LICENSES
  // =========================================================================
  app.get('/api/public/site-studio', (_req: Request, res: Response) => {
    res.json(getPublishedSitePayload());
  });

  const resolvePublicInstallerBaseUrl = (req: Request): string => {
    const fromEnv = sanitizeOriginUrl(process.env.APP_URL?.trim() || '');
    if (fromEnv && isTrustedLicenseServerUrl(fromEnv)) return fromEnv;
    const configuredTarget = sanitizeOriginUrl(getStudioState().github.deployTargetUrl?.trim() || '');
    if (configuredTarget && isTrustedLicenseServerUrl(configuredTarget)) return configuredTarget;
    const rawHost = String(req.headers['x-forwarded-host'] || req.get('host') || '')
      .split(',')[0]
      .trim();
    const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const proto = rawProto === 'http' ? 'http' : 'https';
    const candidate = sanitizeOriginUrl(`${proto}://${rawHost}`);
    return candidate && isTrustedLicenseServerUrl(candidate) ? candidate : '';
  };

  app.get('/api/public/installer-channel', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getPublicInstallerChannelPayload());
  });

  app.get('/api/public/installer-online/ps1', (req: Request, res: Response) => {
    const target = getPublicInstallerChannelPayload();
    const appBaseUrl = resolvePublicInstallerBaseUrl(req);
    const ps1 = '\uFEFF' + buildOnlineBootstrapperPs1({ appBaseUrl, target });
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ZapSaaSPro-Online-Setup.ps1"');
    res.setHeader('Cache-Control', 'no-store');
    res.send(ps1);
  });

  app.get('/api/public/installer-online/vbs', (_req: Request, res: Response) => {
    const vbs = buildOnlineBootstrapperVbs();
    res.setHeader('Content-Type', 'text/plain; charset=ascii');
    res.setHeader('Content-Disposition', 'attachment; filename="Iniciar-Instalador-Online.vbs"');
    res.setHeader('Cache-Control', 'no-store');
    res.send(vbs);
  });

  app.get('/api/public/installer-online/zip', (req: Request, res: Response) => {
    const target = getPublicInstallerChannelPayload();
    const appBaseUrl = resolvePublicInstallerBaseUrl(req);
    const channelEndpointUrl = appBaseUrl ? `${appBaseUrl}/api/public/installer-channel` : '';
    const zipBuffer = buildZipBuffer([
      {
        name: 'Iniciar-Instalador-Online.vbs',
        content: Buffer.from(buildOnlineBootstrapperVbs(), 'ascii'),
      },
      {
        name: 'ZapSaaSPro-Online-Setup.ps1',
        content: Buffer.from('\uFEFF' + buildOnlineBootstrapperPs1({ appBaseUrl, target }), 'utf8'),
      },
      {
        name: 'LEIA-ME.txt',
        content: Buffer.from(buildOnlineBootstrapperReadme(target, channelEndpointUrl), 'utf8'),
      },
    ]);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="ZapSaaSPro-Instalador-Online.zip"');
    res.setHeader('Cache-Control', 'no-store');
    res.send(zipBuffer);
  });

  app.get('/api/studio/vps/release-manifest', (req: Request, res: Response) => {
    const blueprintId =
      typeof req.query.blueprintId === 'string' ? req.query.blueprintId.trim() : '';
    const headerToken =
      typeof req.headers['x-vps-node-token'] === 'string'
        ? req.headers['x-vps-node-token'].trim()
        : '';
    if (!blueprintId) {
      res.status(400).json({ error: 'blueprintId é obrigatório.' });
      return;
    }
    const bp = getVpsBlueprintById(blueprintId);
    let licenseAllowed = true;
    if (bp?.targetTenantId) {
      const tenant = store.tenants.find((t) => t.id === bp.targetTenantId);
      if (tenant) {
        licenseAllowed = evaluateLicenseStatus(tenant).allowed;
      }
    }
    const result = getVpsReleaseManifestForNode(blueprintId, headerToken, licenseAllowed);
    if (!result.ok) {
      res.status(result.statusCode).json({ error: result.error });
      return;
    }
    res.json(result.manifest);
  });

  app.post('/api/studio/vps/telemetry', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const blueprintId = typeof body?.blueprintId === 'string' ? body.blueprintId.trim() : '';
    const headerToken =
      typeof req.headers['x-vps-node-token'] === 'string'
        ? req.headers['x-vps-node-token'].trim()
        : typeof body?.nodeToken === 'string'
          ? body.nodeToken.trim()
          : '';
    if (!blueprintId) {
      res.status(400).json({ error: 'blueprintId é obrigatório.' });
      return;
    }
    const result = ingestVpsTelemetryHeartbeat({
      blueprintId,
      nodeToken: headerToken,
      cpuPercent: Number(body?.cpuPercent),
      ramPercent: Number(body?.ramPercent),
      diskPercent: Number(body?.diskPercent),
      latencyMs: Number(body?.latencyMs),
      uptimeHours: Number(body?.uptimeHours),
      activeWhatsappSessions: Number(body?.activeWhatsappSessions),
      runningCommitSha:
        typeof body?.runningCommitSha === 'string' ? body.runningCommitSha : undefined,
      runningVersionTag:
        typeof body?.runningVersionTag === 'string' ? body.runningVersionTag : undefined,
      otaStatus: typeof body?.otaStatus === 'string' ? (body.otaStatus as VpsOtaStatus) : undefined,
      lastOtaError: typeof body?.lastOtaError === 'string' ? body.lastOtaError : undefined,
    });
    if (!result.ok) {
      res.status(result.statusCode).json({ error: result.error });
      return;
    }
    res.json({
      ok: true,
      status: result.blueprint.telemetry.status,
      otaStatus: result.blueprint.telemetry.otaStatus,
    });
  });

  app.get('/api/admin/studio', requireSuperAdmin, (_req: Request, res: Response) => {
    res.json({
      studio: getStudioState(),
      overview: getStudioOverview(),
    });
  });

  app.post('/api/admin/studio/versions', requireSuperAdmin, (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const result = saveOrCreateSiteVersion({
      id: typeof body?.id === 'string' ? body.id : undefined,
      versionTag: typeof body?.versionTag === 'string' ? body.versionTag : '',
      name: typeof body?.name === 'string' ? body.name : '',
      notes: typeof body?.notes === 'string' ? body.notes : '',
      commitSha: typeof body?.commitSha === 'string' ? body.commitSha : undefined,
      content: body?.content,
      publishNow: Boolean(body?.publishNow),
    });
    if (!result.valid) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({
      version: result.version,
      studio: getStudioState(),
      overview: getStudioOverview(),
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  app.post(
    '/api/admin/studio/versions/:id/activate',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const result = activateSiteVersion(id);
      if (!result.ok) {
        res.status(404).json({ error: result.error });
        return;
      }
      res.json({
        version: result.version,
        studio: getStudioState(),
        overview: getStudioOverview(),
        state: buildStatePayload({ isSuperAdmin: true }),
      });
    },
  );

  app.delete('/api/admin/studio/versions/:id', requireSuperAdmin, (req: Request, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const result = deleteSiteVersion(id);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({
      deleted: true,
      studio: getStudioState(),
      overview: getStudioOverview(),
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  app.put('/api/admin/studio/github', requireSuperAdmin, (req: Request, res: Response) => {
    const result = updateGitHubDeployConfig(req.body ?? {});
    if (!result.valid) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({
      github: result.config,
      studio: getStudioState(),
      overview: getStudioOverview(),
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  app.put('/api/admin/studio/installer-channel', requireSuperAdmin, (req: Request, res: Response) => {
    const actor = req.authUser?.name || req.authUser?.email || 'Super Admin';
    const result = updateInstallerChannelConfig(req.body ?? {}, actor);
    if (!result.valid) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({
      channel: result.channel,
      resolved: result.resolved,
      studio: getStudioState(),
      overview: getStudioOverview(),
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  app.post(
    '/api/admin/studio/github/sync-commits',
    requireSuperAdmin,
    async (_req: Request, res: Response) => {
      const result = await syncGitHubCommitsFromApi();
      if (!result.ok) {
        res.status(result.statusCode).json({ error: result.error });
        return;
      }
      res.json({
        commits: result.commits,
        syncedAt: result.syncedAt,
        studio: getStudioState(),
        overview: getStudioOverview(),
        state: buildStatePayload({ isSuperAdmin: true }),
      });
    },
  );

  app.post(
    '/api/admin/studio/github/deploy',
    requireSuperAdmin,
    async (req: Request, res: Response) => {
      const actor = req.authUser?.name || req.authUser?.email || 'Super Admin';
      const result = await triggerGitHubCommitDeploy(req.body, actor);
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        deployment: result.deployment,
        studio: getStudioState(),
        overview: getStudioOverview(),
        state: buildStatePayload({ isSuperAdmin: true }),
      });
    },
  );

  app.post('/api/admin/studio/vps-blueprints', requireSuperAdmin, (req: Request, res: Response) => {
    const result = createVpsBlueprint(req.body);
    if (!result.valid) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({
      blueprint: result.blueprint,
      studio: getStudioState(),
      overview: getStudioOverview(),
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  app.delete(
    '/api/admin/studio/vps-blueprints/:id',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      if (!deleteVpsBlueprint(id)) {
        res.status(404).json({ error: 'Perfil VPS não encontrado.' });
        return;
      }
      res.json({
        deleted: true,
        studio: getStudioState(),
        overview: getStudioOverview(),
        state: buildStatePayload({ isSuperAdmin: true }),
      });
    },
  );

  app.get(
    '/api/admin/studio/vps-blueprints/:id/script',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const blueprint = getVpsBlueprintById(id);
      if (!blueprint) {
        res.status(404).json({ error: 'Perfil VPS não encontrado.' });
        return;
      }
      const studio = getStudioState();
      const proto = req.headers['x-forwarded-proto'] === 'https' ? 'https' : req.protocol;
      const host = req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000';
      const adminUrl = process.env.SUPER_ADMIN_URL?.trim() || `${proto}://${host}`;
      const script = buildVpsSetupScript(blueprint, {
        superAdminUrl: adminUrl,
        githubRepoOwner: studio.github.repoOwner,
        githubRepoName: studio.github.repoName,
      });
      res.setHeader('Content-Type', 'text/x-shellscript; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="setup-vps-${blueprint.slug}.sh"`,
      );
      res.send(script);
    },
  );

  app.post(
    '/api/admin/studio/vps-blueprints/:id/simulate-heartbeat',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const result = ingestVpsTelemetryHeartbeat({
        blueprintId: id,
        bypassTokenForAdmin: true,
        cpuPercent: 14 + Math.floor(Math.random() * 26),
        ramPercent: 34 + Math.floor(Math.random() * 24),
        diskPercent: 22 + Math.floor(Math.random() * 18),
        latencyMs: 28 + Math.floor(Math.random() * 35),
        activeWhatsappSessions: 1 + Math.floor(Math.random() * 3),
        runningCommitSha: getStudioState().github.activeCommitSha.slice(0, 7),
        runningVersionTag: getStudioState().github.activeVersionTag,
      });
      if (!result.ok) {
        res.status(result.statusCode).json({ error: result.error });
        return;
      }
      res.json({
        blueprint: result.blueprint,
        studio: getStudioState(),
        overview: getStudioOverview(),
        state: buildStatePayload({ isSuperAdmin: true }),
      });
    },
  );

  app.put('/api/admin/studio/fleet-policy', requireSuperAdmin, (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const policy = updateFleetUpdatePolicy({
      autoRolloutEnabled:
        typeof body.autoRolloutEnabled === 'boolean' ? body.autoRolloutEnabled : undefined,
      canaryFirstEnabled:
        typeof body.canaryFirstEnabled === 'boolean' ? body.canaryFirstEnabled : undefined,
      autoRollbackOnFailure:
        typeof body.autoRollbackOnFailure === 'boolean' ? body.autoRollbackOnFailure : undefined,
      aiOrchestratedRollout:
        typeof body.aiOrchestratedRollout === 'boolean' ? body.aiOrchestratedRollout : undefined,
      urgentHotfix: typeof body.urgentHotfix === 'boolean' ? body.urgentHotfix : undefined,
      defaultMaintenanceWindow:
        typeof body.defaultMaintenanceWindow === 'string'
          ? (body.defaultMaintenanceWindow as VpsMaintenanceWindow)
          : undefined,
    });
    res.json({
      policy,
      studio: getStudioState(),
      overview: getStudioOverview(),
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  app.post('/api/admin/studio/fleet-rollout', requireSuperAdmin, (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawMode = String(body.mode || 'canary_first');
    const mode =
      rawMode === 'promote_all' || rawMode === 'pause' ? rawMode : 'canary_first';
    const result = triggerFleetOtaRollout({
      mode,
      commitSha: typeof body.commitSha === 'string' ? body.commitSha : undefined,
      versionTag: typeof body.versionTag === 'string' ? body.versionTag : undefined,
      branch: typeof body.branch === 'string' ? body.branch : undefined,
      releaseNotes: typeof body.releaseNotes === 'string' ? body.releaseNotes : undefined,
      urgentHotfix: typeof body.urgentHotfix === 'boolean' ? body.urgentHotfix : undefined,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({
      policy: result.policy,
      affectedNodes: result.affectedNodes,
      studio: getStudioState(),
      overview: getStudioOverview(),
      state: buildStatePayload({ isSuperAdmin: true }),
    });
  });

  app.patch(
    '/api/admin/studio/vps-blueprints/:id/ota',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const updated = updateVpsBlueprintOtaSettings(id, {
        updateChannel:
          typeof body.updateChannel === 'string'
            ? (body.updateChannel as VpsUpdateChannel)
            : undefined,
        autoUpdateEnabled:
          typeof body.autoUpdateEnabled === 'boolean' ? body.autoUpdateEnabled : undefined,
        maintenanceWindow:
          typeof body.maintenanceWindow === 'string'
            ? (body.maintenanceWindow as VpsMaintenanceWindow)
            : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: 'Perfil VPS não encontrado.' });
        return;
      }
      res.json({
        blueprint: updated,
        studio: getStudioState(),
        overview: getStudioOverview(),
        state: buildStatePayload({ isSuperAdmin: true }),
      });
    },
  );

  app.post(
    '/api/admin/studio/vps-blueprints/:id/simulate-ota',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = simulateVpsOtaPull(id, Boolean(body.simulateRollback));
      if (!result.ok) {
        res.status(404).json({ error: result.error });
        return;
      }
      res.json({
        blueprint: result.blueprint,
        applied: result.applied,
        message: result.message,
        studio: getStudioState(),
        overview: getStudioOverview(),
        state: buildStatePayload({ isSuperAdmin: true }),
      });
    },
  );

  app.post(
    '/api/admin/studio/affiliate-licenses',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const result = createAffiliateMasterLicense({
        partnerId: typeof body?.partnerId === 'string' ? body.partnerId : '',
        partnerName: typeof body?.partnerName === 'string' ? body.partnerName : '',
        partnerCode: typeof body?.partnerCode === 'string' ? body.partnerCode : '',
        maxSubLicenses: Number(body?.maxSubLicenses ?? 10),
        allowedPlans: Array.isArray(body?.allowedPlans) ? (body.allowedPlans as PlanId[]) : undefined,
        vpsAllowed: body?.vpsAllowed !== false,
        whiteLabelBrand: typeof body?.whiteLabelBrand === 'string' ? body.whiteLabelBrand : undefined,
        validityDays: Number(body?.validityDays ?? 365),
      });
      if (!result.valid) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        master: result.master,
        studio: getStudioState(),
        overview: getStudioOverview(),
        state: buildStatePayload({ isSuperAdmin: true }),
      });
    },
  );

  app.patch(
    '/api/admin/studio/affiliate-licenses/:id',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const result = updateAffiliateMasterLicense(id, req.body ?? {});
      if (!result.ok) {
        res.status(404).json({ error: result.error });
        return;
      }
      res.json({
        master: result.master,
        studio: getStudioState(),
        overview: getStudioOverview(),
        state: buildStatePayload({ isSuperAdmin: true }),
      });
    },
  );

  app.delete(
    '/api/admin/studio/affiliate-licenses/:id',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      if (!deleteAffiliateMasterLicense(id)) {
        res.status(404).json({ error: 'Licença master não encontrada.' });
        return;
      }
      res.json({
        deleted: true,
        studio: getStudioState(),
        overview: getStudioOverview(),
        state: buildStatePayload({ isSuperAdmin: true }),
      });
    },
  );

  app.post(
    '/api/admin/studio/affiliate-licenses/:id/sub-licenses',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const body = req.body as Record<string, unknown>;
      const result = issueAffiliateSubLicense(id, {
        clientCompanyName:
          typeof body?.clientCompanyName === 'string' ? body.clientCompanyName : '',
        clientEmail: typeof body?.clientEmail === 'string' ? body.clientEmail : '',
        planId: (typeof body?.planId === 'string' ? body.planId : 'pro') as PlanId,
        assignedDomain: typeof body?.assignedDomain === 'string' ? body.assignedDomain : '',
        vpsBlueprintId: typeof body?.vpsBlueprintId === 'string' ? body.vpsBlueprintId : undefined,
        validityDays: Number(body?.validityDays ?? 30),
      });
      if (!result.valid) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        subLicense: result.subLicense,
        studio: getStudioState(),
        overview: getStudioOverview(),
        state: buildStatePayload({ isSuperAdmin: true }),
      });
    },
  );

  app.patch(
    '/api/admin/studio/sub-licenses/:subId',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const subId = Array.isArray(req.params.subId) ? req.params.subId[0] : req.params.subId;
      const result = updateAffiliateSubLicense(subId, req.body ?? {});
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        subLicense: result.subLicense,
        studio: getStudioState(),
        overview: getStudioOverview(),
        state: buildStatePayload({ isSuperAdmin: true }),
      });
    },
  );

  app.delete(
    '/api/admin/studio/sub-licenses/:subId',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const subId = Array.isArray(req.params.subId) ? req.params.subId[0] : req.params.subId;
      if (!deleteAffiliateSubLicense(subId)) {
        res.status(404).json({ error: 'Sub-licença não encontrada.' });
        return;
      }
      res.json({
        deleted: true,
        studio: getStudioState(),
        overview: getStudioOverview(),
        state: buildStatePayload({ isSuperAdmin: true }),
      });
    },
  );

  app.post('/api/tenants/:id/ai-keys', (req: Request, res: Response) => {
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!assertTenantAccess(req, res, tenantId)) return;
    if (!checkOpsRateLimit(req, 'ai_keys_write', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações em chaves de API. Aguarde um instante.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const validation = validateNewAiKeyInput({
      providerId: typeof body.providerId === 'string' ? body.providerId : '',
      label: typeof body.label === 'string' ? body.label : '',
      apiKey: typeof body.apiKey === 'string' ? body.apiKey : '',
      model: typeof body.model === 'string' ? body.model : '',
      role: typeof body.role === 'string' ? body.role : 'geral',
      baseUrl: typeof body.baseUrl === 'string' ? body.baseUrl : undefined,
      isDefault: Boolean(body.isDefault),
    });

    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const created = addTenantAiKey(tenantId ?? '', validation.data);
    if (!created) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }

    res.status(201).json({
      key: created,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.post('/api/tenants/:id/ai-keys/bulk', (req: Request, res: Response) => {
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!assertTenantAccess(req, res, tenantId)) return;
    if (!checkOpsRateLimit(req, 'ai_keys_bulk', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas ações em lote em chaves de API. Aguarde um instante.' });
      return;
    }
    const validation = validateBulkIntegrationIds(
      (req.body ?? {}) as Record<string, unknown>,
      BULK_INTEGRATION_ACTIONS,
      'chaves de API',
    );
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const safeTenantId = tenantId ?? '';
    let affectedCount = 0;
    const missingIds: string[] = [];
    for (const keyId of validation.value.ids) {
      if (validation.value.action === 'delete') {
        if (deleteTenantAiKey(safeTenantId, keyId)) affectedCount += 1;
        else missingIds.push(keyId);
      } else {
        const updated = updateTenantAiKey(safeTenantId, keyId, {
          enabled: validation.value.action === 'enable',
        });
        if (updated) affectedCount += 1;
        else missingIds.push(keyId);
      }
    }
    res.json({
      action: validation.value.action,
      affectedCount,
      missingIds,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.patch('/api/tenants/:id/ai-keys/:keyId', (req: Request, res: Response) => {
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!assertTenantAccess(req, res, tenantId)) return;
    if (!checkOpsRateLimit(req, 'ai_keys_write', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações em chaves de API. Aguarde um instante.' });
      return;
    }
    const keyId = Array.isArray(req.params.keyId) ? req.params.keyId[0] : req.params.keyId;
    const body = req.body as Record<string, unknown>;

    const validRoles: AiKeyRole[] = ['geral', 'chat_visao', 'audio_voz', 'fallback'];
    const role =
      typeof body.role === 'string' && validRoles.includes(body.role as AiKeyRole)
        ? (body.role as AiKeyRole)
        : undefined;

    let baseUrlPatch: string | undefined;
    if (typeof body.baseUrl === 'string' && body.baseUrl.trim()) {
      const check = validateCustomProviderUrl(body.baseUrl);
      if (!check.valid) {
        res.status(400).json({ error: check.error });
        return;
      }
      baseUrlPatch = check.normalizedUrl;
    }

    if (typeof body.apiKey === 'string' && body.apiKey.trim()) {
      const candidate = body.apiKey.trim();
      if (candidate.length < 8 || /\s/.test(candidate)) {
        res.status(400).json({ error: 'Chave de API inválida (mínimo 8 caracteres, sem espaços).' });
        return;
      }
    }

    const updated = updateTenantAiKey(tenantId ?? '', keyId ?? '', {
      label: typeof body.label === 'string' ? body.label : undefined,
      model: typeof body.model === 'string' ? body.model : undefined,
      role,
      ...(baseUrlPatch ? { baseUrl: baseUrlPatch } : {}),
      enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
      isDefault: typeof body.isDefault === 'boolean' ? body.isDefault : undefined,
      priority: typeof body.priority === 'number' ? body.priority : undefined,
      apiKey: typeof body.apiKey === 'string' && body.apiKey.trim() ? body.apiKey.trim() : undefined,
    });

    if (!updated) {
      res.status(404).json({ error: 'Chave de API não encontrada para este tenant.' });
      return;
    }

    res.json({
      key: updated,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.delete('/api/tenants/:id/ai-keys/:keyId', (req: Request, res: Response) => {
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!assertTenantAccess(req, res, tenantId)) return;
    if (!checkOpsRateLimit(req, 'ai_keys_write', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações em chaves de API. Aguarde um instante.' });
      return;
    }
    const keyId = Array.isArray(req.params.keyId) ? req.params.keyId[0] : req.params.keyId;
    const deleted = deleteTenantAiKey(tenantId ?? '', keyId ?? '');
    if (!deleted) {
      res.status(404).json({ error: 'Chave de API não encontrada.' });
      return;
    }
    res.json({
      deleted: true,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.post('/api/tenants/:id/ai-keys/:keyId/test', async (req: Request, res: Response) => {
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!assertTenantAccess(req, res, tenantId)) return;
    if (!checkOpsRateLimit(req, 'ai_keys_test', 20, 60_000)) {
      res.status(429).json({ error: 'Muitos testes de chave em seguida. Aguarde um instante.' });
      return;
    }
    const keyId = Array.isArray(req.params.keyId) ? req.params.keyId[0] : req.params.keyId;
    const keyMeta = getTenantAiKeys(tenantId ?? '').find((k) => k.id === keyId);
    if (!keyMeta) {
      res.status(404).json({ error: 'Chave de API não encontrada.' });
      return;
    }

    const result = await testTenantAiKey(keyMeta);
    updateTenantAiKey(tenantId ?? '', keyId ?? '', {
      lastTestedAt: new Date().toISOString(),
      lastTestOk: result.ok,
      lastTestMessage: result.message,
      lastLatencyMs: result.latencyMs,
    });

    res.json({
      result,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.post('/api/tenants/:id/webhooks', (req: Request, res: Response) => {
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!assertTenantAccess(req, res, tenantId)) return;
    if (!checkOpsRateLimit(req, 'webhooks_write', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações em webhooks. Aguarde um instante.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const validation = validateNewWebhookInput({
      name: body.name,
      targetSystem: body.targetSystem,
      url: body.url,
      events: body.events,
      secret: body.secret,
      headers: Array.isArray(body.headers)
        ? (body.headers as Array<{ key?: unknown; value?: unknown }>)
        : [],
    });

    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const created = addTenantWebhook(tenantId ?? '', validation.data);
    if (!created) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }

    res.status(201).json({
      webhook: created.webhook,
      generatedSecretOnce: created.generatedSecretOnce,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.post('/api/tenants/:id/webhooks/bulk', (req: Request, res: Response) => {
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!assertTenantAccess(req, res, tenantId)) return;
    if (!checkOpsRateLimit(req, 'webhooks_bulk', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas ações em lote em webhooks. Aguarde um instante.' });
      return;
    }
    const validation = validateBulkIntegrationIds(
      (req.body ?? {}) as Record<string, unknown>,
      BULK_INTEGRATION_ACTIONS,
      'webhooks',
    );
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const safeTenantId = tenantId ?? '';
    let affectedCount = 0;
    const missingIds: string[] = [];
    for (const webhookId of validation.value.ids) {
      if (validation.value.action === 'delete') {
        if (deleteTenantWebhook(safeTenantId, webhookId)) affectedCount += 1;
        else missingIds.push(webhookId);
      } else {
        const updated = updateTenantWebhook(safeTenantId, webhookId, {
          enabled: validation.value.action === 'enable',
        });
        if (updated) affectedCount += 1;
        else missingIds.push(webhookId);
      }
    }
    res.json({
      action: validation.value.action,
      affectedCount,
      missingIds,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.post('/api/tenants/:id/webhooks/deliveries/bulk-retry', async (req: Request, res: Response) => {
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!assertTenantAccess(req, res, tenantId)) return;
    if (!checkOpsRateLimit(req, 'webhooks_bulk_retry', 8, 60_000)) {
      res.status(429).json({ error: 'Limite de reenvios em lote atingido. Aguarde um minuto.' });
      return;
    }
    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }
    const validation = validateBulkWebhookRetryIds((req.body ?? {}) as Record<string, unknown>);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const webhooks = getTenantWebhooks(tenant.id);
    const deliveriesLog = getTenantWebhookDeliveries(tenant.id);
    const newDeliveries = [];
    let deliveredCount = 0;
    let failedCount = 0;
    let skippedCount = 0;
    for (const deliveryId of validation.value.deliveryIds) {
      const previous = deliveriesLog.find((d) => d.id === deliveryId);
      const webhook = previous ? webhooks.find((w) => w.id === previous.webhookId) : undefined;
      if (!previous || !webhook || previous.status !== 'failed') {
        skippedCount += 1;
        continue;
      }
      let data: Record<string, unknown> = { retriedFromDeliveryId: previous.id };
      try {
        const parsed = JSON.parse(previous.payloadPreview) as { data?: Record<string, unknown> };
        if (parsed?.data && typeof parsed.data === 'object') {
          data = { ...parsed.data, retriedFromDeliveryId: previous.id };
        }
      } catch {
        // fallback to minimal retry payload
      }
      const retried = await dispatchWebhookToEndpoint(
        tenant,
        webhook,
        previous.event,
        data,
        'retry',
      );
      newDeliveries.push(retried);
      if (retried.status === 'delivered') deliveredCount += 1;
      else failedCount += 1;
    }
    res.json({
      retriedCount: newDeliveries.length,
      deliveredCount,
      failedCount,
      skippedCount,
      deliveries: newDeliveries,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.patch('/api/tenants/:id/webhooks/:webhookId', (req: Request, res: Response) => {
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!assertTenantAccess(req, res, tenantId)) return;
    if (!checkOpsRateLimit(req, 'webhooks_write', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações em webhooks. Aguarde um instante.' });
      return;
    }
    const webhookId = Array.isArray(req.params.webhookId)
      ? req.params.webhookId[0]
      : req.params.webhookId;
    const body = req.body as Record<string, unknown>;

    let urlPatch: string | undefined;
    if (typeof body.url === 'string' && body.url.trim()) {
      const check = validateWebhookUrl(body.url);
      if (!check.valid) {
        res.status(400).json({ error: check.error });
        return;
      }
      urlPatch = check.normalizedUrl;
    }

    let eventsPatch: WebhookEventName[] | undefined;
    if (Array.isArray(body.events)) {
      const filtered: WebhookEventName[] = [];
      for (const evt of body.events) {
        if (typeof evt !== 'string') continue;
        const normalized = normalizeWebhookEventName(evt);
        if (isValidWebhookEventName(normalized, { allowWildcard: true }) && !filtered.includes(normalized)) {
          filtered.push(normalized);
        }
      }
      if (filtered.length === 0) {
        res.status(400).json({ error: 'Selecione ao menos um evento válido para o webhook.' });
        return;
      }
      eventsPatch = filtered;
    }

    let headersPatch = undefined;
    if (Array.isArray(body.headers)) {
      const hCheck = validateWebhookHeaders(
        body.headers as Array<{ key?: unknown; value?: unknown }>,
      );
      if (!hCheck.valid) {
        res.status(400).json({ error: hCheck.error });
        return;
      }
      headersPatch = hCheck.headers;
    }

    if (typeof body.secret === 'string' && body.secret.trim()) {
      const candidate = body.secret.trim();
      if (candidate.length < 12 || /\s/.test(candidate)) {
        res.status(400).json({
          error: 'O segredo de assinatura deve ter no mínimo 12 caracteres sem espaços.',
        });
        return;
      }
    }

    const validPresets = new Set<string>(WEBHOOK_SYSTEM_PRESETS.map((p) => p.id));
    const targetSystem =
      typeof body.targetSystem === 'string' && validPresets.has(body.targetSystem)
        ? (body.targetSystem as WebhookSystemPresetId)
        : undefined;

    const updated = updateTenantWebhook(tenantId ?? '', webhookId ?? '', {
      name: typeof body.name === 'string' ? body.name : undefined,
      targetSystem,
      url: urlPatch,
      events: eventsPatch,
      headers: headersPatch,
      enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
      rotateSecret: Boolean(body.rotateSecret),
      secret: typeof body.secret === 'string' && body.secret.trim() ? body.secret.trim() : undefined,
    });

    if (!updated) {
      res.status(404).json({ error: 'Webhook não encontrado para este tenant.' });
      return;
    }

    res.json({
      webhook: updated.webhook,
      rotatedSecretOnce: updated.rotatedSecretOnce,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.delete('/api/tenants/:id/webhooks/:webhookId', (req: Request, res: Response) => {
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!assertTenantAccess(req, res, tenantId)) return;
    if (!checkOpsRateLimit(req, 'webhooks_write', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações em webhooks. Aguarde um instante.' });
      return;
    }
    const webhookId = Array.isArray(req.params.webhookId)
      ? req.params.webhookId[0]
      : req.params.webhookId;
    const deleted = deleteTenantWebhook(tenantId ?? '', webhookId ?? '');
    if (!deleted) {
      res.status(404).json({ error: 'Webhook não encontrado.' });
      return;
    }
    res.json({
      deleted: true,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.post('/api/tenants/:id/webhooks/dispatch', async (req: Request, res: Response) => {
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!assertTenantAccess(req, res, tenantId)) return;
    if (!checkOpsRateLimit(req, 'webhooks_dispatch', 20, 60_000)) {
      res.status(429).json({ error: 'Muitos disparos manuais de webhook. Aguarde um instante.' });
      return;
    }

    const tenant = store.tenants.find((t) => t.id === tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant não encontrado.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const validation = validateCustomWebhookDispatchInput({
      event: body.event,
      data: body.data,
      headers: Array.isArray(body.headers)
        ? (body.headers as Array<{ key?: unknown; value?: unknown }>)
        : [],
      webhookIds: body.webhookIds,
      sendToAllEnabled: body.sendToAllEnabled,
    });

    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const outcome = await dispatchCustomWebhookEvent(tenant, {
      event: validation.data.event,
      data: validation.data.payloadData,
      webhookIds: validation.data.webhookIds,
      sendToAllEnabled: validation.data.sendToAllEnabled,
      extraHeaders: validation.data.headers,
    });

    if (outcome.matchedCount === 0) {
      res.status(404).json({
        error:
          'Nenhum endpoint de webhook ativo compatível encontrado para este evento. Cadastre um endpoint ou selecione "Enviar para todos os ativos".',
      });
      return;
    }

    res.json({
      event: validation.data.event,
      ...outcome,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.post(
    '/api/tenants/:id/webhooks/:webhookId/dispatch',
    async (req: Request, res: Response) => {
      const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      if (!assertTenantAccess(req, res, tenantId)) return;
      if (!checkOpsRateLimit(req, 'webhooks_dispatch', 20, 60_000)) {
        res.status(429).json({ error: 'Muitos disparos manuais de webhook. Aguarde um instante.' });
        return;
      }
      const webhookId = Array.isArray(req.params.webhookId)
        ? req.params.webhookId[0]
        : req.params.webhookId;

      const tenant = store.tenants.find((t) => t.id === tenantId);
      const webhook = getTenantWebhooks(tenantId ?? '').find((w) => w.id === webhookId);
      if (!tenant || !webhook) {
        res.status(404).json({ error: 'Webhook não encontrado para este tenant.' });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const validation = validateCustomWebhookDispatchInput({
        event: body.event ?? webhook.events[0] ?? 'lead.created',
        data: body.data,
        headers: Array.isArray(body.headers)
          ? (body.headers as Array<{ key?: unknown; value?: unknown }>)
          : [],
      });

      if (!validation.valid) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const delivery = await dispatchWebhookToEndpoint(
        tenant,
        webhook,
        validation.data.event,
        validation.data.payloadData,
        'manual',
        validation.data.headers,
      );

      res.json({
        event: validation.data.event,
        delivery,
        state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
      });
    },
  );

  app.post('/api/tenants/:id/webhooks/:webhookId/test', async (req: Request, res: Response) => {
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!assertTenantAccess(req, res, tenantId)) return;
    if (!checkOpsRateLimit(req, 'webhooks_test', 20, 60_000)) {
      res.status(429).json({ error: 'Muitos testes de webhook em seguida. Aguarde um instante.' });
      return;
    }
    const webhookId = Array.isArray(req.params.webhookId)
      ? req.params.webhookId[0]
      : req.params.webhookId;
    const tenant = store.tenants.find((t) => t.id === tenantId);
    const webhook = getTenantWebhooks(tenantId ?? '').find((w) => w.id === webhookId);
    if (!tenant || !webhook) {
      res.status(404).json({ error: 'Webhook não encontrado para este tenant.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const rawCandidate = typeof body.event === 'string' ? normalizeWebhookEventName(body.event) : '';
    const fallbackEvent = webhook.events.find((e) => e !== '*') ?? 'lead.created';
    const event: WebhookEventName =
      rawCandidate && isValidWebhookEventName(rawCandidate, { allowWildcard: false })
        ? rawCandidate
        : fallbackEvent;

    const sample = buildSamplePayloadForEvent(event, {
      id: tenant.id,
      slug: tenant.slug,
      companyName: tenant.companyName,
      nicheId: tenant.nicheId,
    });

    const delivery = await dispatchWebhookToEndpoint(
      tenant,
      webhook,
      event,
      { ...sample.data, testDispatch: true },
      'test',
    );

    res.json({
      delivery,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.post(
    '/api/tenants/:id/webhooks/:webhookId/deliveries/:deliveryId/retry',
    async (req: Request, res: Response) => {
      const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      if (!assertTenantAccess(req, res, tenantId)) return;
      if (!checkOpsRateLimit(req, 'webhooks_retry', 20, 60_000)) {
        res.status(429).json({ error: 'Muitos reenvios de webhook em seguida. Aguarde um instante.' });
        return;
      }
      const webhookId = Array.isArray(req.params.webhookId)
        ? req.params.webhookId[0]
        : req.params.webhookId;
      const deliveryId = Array.isArray(req.params.deliveryId)
        ? req.params.deliveryId[0]
        : req.params.deliveryId;

      const tenant = store.tenants.find((t) => t.id === tenantId);
      const webhook = getTenantWebhooks(tenantId ?? '').find((w) => w.id === webhookId);
      const previous = getTenantWebhookDeliveries(tenantId ?? '').find((d) => d.id === deliveryId);

      if (!tenant || !webhook || !previous) {
        res.status(404).json({ error: 'Disparo ou webhook não encontrado para reenvio.' });
        return;
      }

      let data: Record<string, unknown> = { retriedFromDeliveryId: previous.id };
      try {
        const parsed = JSON.parse(previous.payloadPreview) as { data?: Record<string, unknown> };
        if (parsed?.data && typeof parsed.data === 'object') {
          data = { ...parsed.data, retriedFromDeliveryId: previous.id };
        }
      } catch {
        // fallback to default retry data
      }

      const delivery = await dispatchWebhookToEndpoint(
        tenant,
        webhook,
        previous.event,
        data,
        'retry',
      );
      res.json({
        delivery,
        state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
      });
    },
  );

  app.post('/api/tenants/:id/alerts/webhook', async (req: Request, res: Response) => {
    const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!assertTenantAccess(req, res, tenantId)) return;
    if (!checkOpsRateLimit(req, 'tenant_alert_webhook', 15, 60_000)) {
      res.status(429).json({
        ok: false,
        status: 429,
        latencyMs: 0,
        responsePreview: '',
        error: 'Muitos disparos de alerta em seguida. Aguarde um instante.',
      });
      return;
    }

    const body = (req.body ?? {}) as { webhookUrl?: unknown; payload?: unknown };
    const webhookUrl = typeof body.webhookUrl === 'string' ? body.webhookUrl.trim() : '';
    if (!webhookUrl) {
      res.status(400).json({
        ok: false,
        status: 400,
        latencyMs: 0,
        responsePreview: '',
        error: 'Informe a URL HTTPS do webhook de alerta.',
      });
      return;
    }

    const rawPayload =
      body.payload && typeof body.payload === 'object' && !Array.isArray(body.payload)
        ? (body.payload as Record<string, unknown>)
        : {};
    const serialized = JSON.stringify(rawPayload);
    if (serialized.length > 16_384) {
      res.status(400).json({
        ok: false,
        status: 400,
        latencyMs: 0,
        responsePreview: '',
        error: 'Payload de alerta excede o limite permitido (16 KB).',
      });
      return;
    }

    const tenant = store.tenants.find((t) => t.id === tenantId);
    const enrichedPayload: Record<string, unknown> = {
      ...rawPayload,
      source: 'zapsaaspro',
      tenantId: tenant?.id ?? tenantId,
      tenantName: tenant?.companyName ?? 'Tenant',
    };

    const result = await sendUrgentAlertWebhook(webhookUrl, enrichedPayload);
    res.status(result.ok ? 200 : 502).json(result);
  });

  function evaluateLicenseValidationPayload(
    rawKey: string,
    rawSerial: string,
    isSuperAdmin: boolean,
  ) {
    const tenant = store.tenants.find((t) => t.licenseKey.toUpperCase() === rawKey);
    if (!tenant) {
      return {
        found: false,
        serialVerified: false,
        tenant: null,
        validation: {
          effectiveStatus: 'expirada' as LicenseStatus,
          allowed: false,
          daysRemaining: 0,
          inGracePeriod: false,
          reason: 'Chave de licença não encontrada na base de tenants.',
        },
      };
    }

    const expectedSerial = resolveTenantInstallSerial(tenant);
    if (rawSerial && rawSerial !== expectedSerial) {
      return {
        found: true,
        serialVerified: false,
        tenant: sanitizePublicLicenseValidationTenant(tenant, isSuperAdmin),
        validation: {
          effectiveStatus: 'suspensa' as LicenseStatus,
          allowed: false,
          daysRemaining: 0,
          inGracePeriod: false,
          reason: 'Serial de instalação divergente da licença vinculada a este tenant.',
        },
      };
    }

    return {
      found: true,
      serialVerified: rawSerial ? rawSerial === expectedSerial : true,
      tenant: sanitizePublicLicenseValidationTenant(tenant, isSuperAdmin),
      validation: evaluateLicenseStatus(tenant),
    };
  }

  function hasValidLicenseNodeAccess(req: Request): boolean {
    if (req.authUser?.isSuperAdmin) return true;
    const supplied = String(req.header('x-license-node-token') ?? '').trim();
    if (!supplied) return false;
    return verifyLicenseNodeToken(supplied);
  }

  app.get(['/api/license-node/health', '/healthz'], (_req: Request, res: Response) => {
    const cfg = getLicenseTunnelRawConfig();
    res.json({
      ok: true,
      mode: isServerRunningInLicenseOnlyMode() ? 'license_only' : 'full_saas',
      hostname: os.hostname(),
      subdomain: cfg.subdomain || (process.env.LICENSE_TUNNEL_SUBDOMAIN ?? '').trim() || null,
      tenantsCount: store.tenants.length,
      requireNodeToken: isNodeTokenRequired(),
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/licenses/audit-summary', (req: Request, res: Response) => {
    if (!hasValidLicenseNodeAccess(req)) {
      res.status(401).json({
        error: 'Autenticação necessária (Super Admin ou cabeçalho X-License-Node-Token válido).',
      });
      return;
    }

    const summary = {
      total: store.tenants.length,
      ativa: 0,
      trial: 0,
      carencia: 0,
      suspensa: 0,
      expirada: 0,
    };

    for (const tenant of store.tenants) {
      const status = evaluateLicenseStatus(tenant).effectiveStatus;
      if (status in summary) {
        summary[status as keyof typeof summary] += 1;
      }
    }

    res.json({
      ok: true,
      mode: isServerRunningInLicenseOnlyMode() ? 'license_only' : 'full_saas',
      checkedAt: new Date().toISOString(),
      summary,
    });
  });

  app.post('/api/license-node/heartbeat', (req: Request, res: Response) => {
    const tokenConfigured = Boolean((process.env.LICENSE_NODE_TOKEN ?? '').trim());
    if ((tokenConfigured || isNodeTokenRequired()) && !hasValidLicenseNodeAccess(req)) {
      res.status(401).json({ error: 'Token do nó de licenças inválido ou ausente.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const machine = recordCompanyMachineHeartbeat({
      machineId: typeof body.machineId === 'string' ? body.machineId : undefined,
      hostname: typeof body.hostname === 'string' ? body.hostname : undefined,
      label: typeof body.label === 'string' ? body.label : undefined,
      os:
        body.os === 'windows' || body.os === 'linux' || body.os === 'macos' || body.os === 'docker'
          ? body.os
          : undefined,
      subdomain: typeof body.subdomain === 'string' ? body.subdomain : undefined,
      tunnelUrl: typeof body.tunnelUrl === 'string' ? body.tunnelUrl : undefined,
      localPort: typeof body.localPort === 'number' ? body.localPort : undefined,
    });

    res.json({ ok: true, machine });
  });

  app.post('/api/licenses/validate', async (req: Request, res: Response) => {
    if (isServerRunningInLicenseOnlyMode() && isNodeTokenRequired() && !hasValidLicenseNodeAccess(req)) {
      res.status(401).json({
        error: 'Este nó de licenças exige o cabeçalho X-License-Node-Token válido.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawKey = typeof body.licenseKey === 'string' ? body.licenseKey.trim().toUpperCase() : '';
    const rawSerial =
      typeof body.installSerial === 'string' ? body.installSerial.trim().toUpperCase() : '';
    if (!rawKey) {
      res.status(400).json({ error: 'Informe uma chave de licença (ex: ZAP-XXXX-XXXX-XXXX).' });
      return;
    }

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const nonce = sanitizeNonceToken(body.nonce);
    const finalizeLicenseResponse = <T extends Record<string, unknown>>(payload: T) => {
      const serverEpochMs = Date.now();
      const serverTimeIso = new Date(serverEpochMs).toISOString();
      if (payload.found === false) {
        recordSecurityEvent({
          kind: 'invalid_license',
          severity: 'warning',
          ip: clientIp,
          route: '/api/licenses/validate',
          summary: `Tentativa de validação com chave não encontrada (${rawKey.slice(0, 6)}...).`,
          countsAsViolation: true,
        });
      }
      const sigSecret = (process.env.LICENSE_NODE_TOKEN || process.env.TENANT_KEY_ENCRYPTION_SECRET || '').trim();
      const responseSig =
        nonce && sigSecret
          ? crypto
              .createHmac('sha256', sigSecret)
              .update(`${nonce}:${serverEpochMs}:${rawKey}:${String(Boolean((payload as { validation?: { allowed?: boolean } }).validation?.allowed))}`)
              .digest('hex')
          : undefined;
      return {
        ...payload,
        serverTimeIso,
        serverEpochMs,
        ...(nonce ? { nonce } : {}),
        ...(responseSig ? { responseSig } : {}),
      };
    };

    const isSuperAdmin = Boolean(req.authUser?.isSuperAdmin);
    const explicitlyRequestedInstabox = body.useInstabox === true;
    const shouldUseInstabox =
      explicitlyRequestedInstabox ||
      (body.useInstabox !== false && instaboxLicenseManager.isAutoValidationEnabled());

    if (shouldUseInstabox) {
      try {
        const { result, receipt } = await instaboxLicenseManager.runLicenseValidationCycle(
          async () => evaluateLicenseValidationPayload(rawKey, rawSerial, isSuperAdmin),
          { forceImmediateStop: true, reason: 'api_licenses_validate' },
        );
        res.json(finalizeLicenseResponse({ ...result, instabox: receipt }));
        return;
      } catch (err) {
        if (explicitlyRequestedInstabox) {
          res.status(502).json({
            error:
              err instanceof Error
                ? `Falha no ciclo Instabox ao validar licença: ${err.message}`
                : 'Falha ao acionar máquina Instabox para validação.',
          });
          return;
        }
        const fallback = evaluateLicenseValidationPayload(rawKey, rawSerial, isSuperAdmin);
        res.json(
          finalizeLicenseResponse({
            ...fallback,
            instabox: {
              enabled: true,
              configured: instaboxLicenseManager.getPublicConfig().configured,
              started: false,
              stopped: false,
              autoStopped: false,
              error: err instanceof Error ? err.message : 'Erro ao comunicar com Instabox.',
            },
          }),
        );
        return;
      }
    }

    res.json(finalizeLicenseResponse(evaluateLicenseValidationPayload(rawKey, rawSerial, isSuperAdmin)));
  });

  // Super Admin: Security Center (IP Blocklist, Anti-Fraud Events & Live Content Scanner)
  app.get('/api/admin/security/overview', requireSuperAdmin, (_req: Request, res: Response) => {
    res.json(getSecurityOverview());
  });

  app.patch('/api/admin/security/config', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_security_cfg', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações de segurança em sequência. Aguarde um minuto.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const config = updateSecurityGuardConfig({
      autoBlockEnabled: typeof body.autoBlockEnabled === 'boolean' ? body.autoBlockEnabled : undefined,
      autoBlockThreshold: typeof body.autoBlockThreshold === 'number' ? body.autoBlockThreshold : undefined,
      autoBlockDurationMinutes:
        typeof body.autoBlockDurationMinutes === 'number' ? body.autoBlockDurationMinutes : undefined,
      windowMinutes: typeof body.windowMinutes === 'number' ? body.windowMinutes : undefined,
      autoQuarantineThreshold:
        typeof body.autoQuarantineThreshold === 'number' ? body.autoQuarantineThreshold : undefined,
    });
    res.json({ config, overview: getSecurityOverview() });
  });

  app.post('/api/admin/security/ip-blocks', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_security_block', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas operações de bloqueio em sequência. Aguarde um minuto.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const ip = typeof body.ip === 'string' ? body.ip : '';
    const reason = typeof body.reason === 'string' ? body.reason : '';
    const durationMinutes =
      typeof body.durationMinutes === 'number' && Number.isFinite(body.durationMinutes)
        ? body.durationMinutes
        : null;
    const result = blockIpManual(ip, reason, durationMinutes);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json({ entry: result.entry, overview: getSecurityOverview() });
  });

  app.delete('/api/admin/security/ip-blocks/:ip', requireSuperAdmin, (req: Request, res: Response) => {
    const rawIp = Array.isArray(req.params.ip) ? req.params.ip[0] : req.params.ip;
    const result = unblockIp(decodeURIComponent(rawIp || ''));
    res.json({ ...result, overview: getSecurityOverview() });
  });

  app.post('/api/admin/security/scan-text', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_security_scan', 60, 60_000)) {
      res.status(429).json({ error: 'Muitas análises em sequência. Aguarde um instante.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const text = typeof body.text === 'string' ? body.text.slice(0, 5000) : '';
    res.json(inspectTextContentSafety(text));
  });

  // Security Phase 2: Hash-chained audit integrity verification
  app.get('/api/admin/security/audit/verify', requireSuperAdmin, (_req: Request, res: Response) => {
    res.json(verifySecurityAuditChain());
  });

  // Security Phase 2: Community reports & automatic quarantine
  app.post('/api/marketplace/reports', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'marketplace_report', 10, 60_000)) {
      res.status(429).json({ error: 'Muitas denúncias enviadas em sequência. Aguarde um minuto.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawType = typeof body.targetType === 'string' ? body.targetType.trim() : '';
    if (rawType !== 'job' && rawType !== 'freelancer' && rawType !== 'shift') {
      res.status(400).json({ error: 'Tipo de denúncia inválido. Use job, freelancer ou shift.' });
      return;
    }
    const targetId = typeof body.targetId === 'string' ? body.targetId.trim() : '';
    if (!targetId || targetId.length > 120) {
      res.status(400).json({ error: 'Informe um identificador válido para o item denunciado.' });
      return;
    }
    const targetLabel = typeof body.targetLabel === 'string' ? body.targetLabel.trim().slice(0, 140) : targetId;
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 120) : '';
    const details = typeof body.details === 'string' ? body.details.trim().slice(0, 500) : '';
    if (details) {
      const safety = inspectTextContentSafety(details);
      if (safety.blocked) {
        recordSecurityEvent({
          kind: 'blocked_content',
          severity: 'warning',
          ip: req.ip,
          route: '/api/marketplace/reports',
          summary: safety.primaryMessage || 'Texto suspeito bloqueado no formulário de denúncia.',
          countsAsViolation: true,
        });
        res.status(400).json({ error: safety.primaryMessage || 'Conteúdo não permitido na descrição.' });
        return;
      }
    }

    const reporterKey = req.authUser?.uid || `ip:${req.ip || 'anon'}`;
    const result = submitContentReport({
      targetType: rawType as ReportTargetType,
      targetId,
      targetLabel,
      reason,
      details,
      reporterKey,
      reporterIp: req.ip,
    });
    res.status(result.duplicate ? 200 : 201).json({
      ok: true,
      duplicate: result.duplicate,
      quarantined: result.quarantined,
      reportId: result.report.id,
      message: result.duplicate
        ? 'Sua denúncia para este item já está registrada e em análise.'
        : result.newlyQuarantined
          ? 'Denúncia registrada. O item foi ocultado temporariamente para revisão de segurança.'
          : 'Denúncia registrada com sucesso. Nossa equipe irá revisar.',
    });
  });

  app.get('/api/admin/security/reports', requireSuperAdmin, (_req: Request, res: Response) => {
    res.json(listContentReports());
  });

  app.post('/api/admin/security/reports/:id/resolve', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_security_reports', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas ações de moderação em sequência. Aguarde um minuto.' });
      return;
    }
    const reportId = (Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) ?? '';
    const body = (req.body ?? {}) as Record<string, unknown>;
    const decision = body.decision === 'approve' ? 'approve' : body.decision === 'remove' ? 'remove' : null;
    if (!decision) {
      res.status(400).json({ error: 'Decisão inválida. Use approve ou remove.' });
      return;
    }
    const resolved = resolveContentReport(reportId, decision, req.ip);
    if (!resolved.ok) {
      res.status(404).json({ error: resolved.error });
      return;
    }
    res.json({ ...resolved, overview: getSecurityOverview() });
  });

  // Security Phase 2: Step-up confirmation for critical financial/PIX actions
  app.post('/api/security/step-up/request', (req: Request, res: Response) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Autenticação necessária para solicitar confirmação extra.' });
      return;
    }
    if (!checkOpsRateLimit(req, 'step_up_request', 6, 10 * 60_000)) {
      res.status(429).json({ error: 'Muitas solicitações de código em sequência. Aguarde alguns minutos.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (!isValidStepUpAction(body.action)) {
      res.status(400).json({ error: 'Ação de confirmação inválida.' });
      return;
    }
    const challenge = createStepUpChallenge(req.authUser.uid, body.action);
    res.status(201).json({
      challengeId: challenge.challengeId,
      action: challenge.action,
      expiresAtIso: challenge.expiresAtIso,
      maxAttempts: challenge.maxAttempts,
      deliveryChannel: 'conta_autenticada',
    });
  });

  app.post('/api/security/step-up/verify', (req: Request, res: Response) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Autenticação necessária para validar a confirmação extra.' });
      return;
    }
    if (!checkOpsRateLimit(req, 'step_up_verify', 15, 10 * 60_000)) {
      res.status(429).json({ error: 'Muitas tentativas de confirmação. Aguarde alguns minutos.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const challengeId = typeof body.challengeId === 'string' ? body.challengeId : '';
    const code = typeof body.code === 'string' ? body.code : '';
    if (!challengeId || !code) {
      res.status(400).json({ error: 'Informe o identificador do desafio e o código de 6 dígitos.' });
      return;
    }
    const action = isValidStepUpAction(body.action) ? body.action : undefined;
    const result = verifyStepUpChallenge({
      challengeId,
      code,
      actorKey: req.authUser.uid,
      action,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error, remainingAttempts: result.remainingAttempts });
      return;
    }
    res.json({
      ok: true,
      proofToken: result.proofToken,
      action: result.action,
      expiresAtIso: result.expiresAtIso,
    });
  });

  // Super Admin: Cloudflare Tunnel & Company Machines (License-Only Node)
  app.get('/api/admin/license-tunnel/config', requireSuperAdmin, (_req: Request, res: Response) => {
    res.json(getLicenseTunnelPublicSnapshot());
  });

  app.put('/api/admin/license-tunnel/config', requireSuperAdmin, (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = updateLicenseTunnelConfig({
      patch: {
        enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
        hostMode:
          body.hostMode === 'company_machine' ||
          body.hostMode === 'dedicated_server' ||
          body.hostMode === 'instabox_ondemand'
            ? body.hostMode
            : undefined,
        deployProvider: isValidDeployProviderId(body.deployProvider)
          ? body.deployProvider
          : undefined,
        subdomain: typeof body.subdomain === 'string' ? body.subdomain : undefined,
        tunnelAuthMode:
          body.tunnelAuthMode === 'token' ||
          body.tunnelAuthMode === 'named_credentials' ||
          body.tunnelAuthMode === 'quick_trycloudflare'
            ? body.tunnelAuthMode
            : undefined,
        tunnelName: typeof body.tunnelName === 'string' ? body.tunnelName : undefined,
        localPort: typeof body.localPort === 'number' ? body.localPort : undefined,
        licenseOnlyMode:
          typeof body.licenseOnlyMode === 'boolean' ? body.licenseOnlyMode : undefined,
        requireNodeToken:
          typeof body.requireNodeToken === 'boolean' ? body.requireNodeToken : undefined,
        autoStopAfterValidation:
          typeof body.autoStopAfterValidation === 'boolean'
            ? body.autoStopAfterValidation
            : undefined,
        repoUrl: typeof body.repoUrl === 'string' ? body.repoUrl : undefined,
        syncSuperAdminUrl:
          typeof body.syncSuperAdminUrl === 'string' ? body.syncSuperAdminUrl : undefined,
        activeMachineId:
          typeof body.activeMachineId === 'string' || body.activeMachineId === null
            ? (body.activeMachineId as string | null)
            : undefined,
      },
      cloudflareTunnelToken:
        typeof body.cloudflareTunnelToken === 'string' ? body.cloudflareTunnelToken : undefined,
      clearCloudflareToken: body.clearCloudflareToken === true,
    });

    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result.snapshot);
  });

  app.post('/api/admin/license-tunnel/token/rotate', requireSuperAdmin, (_req: Request, res: Response) => {
    const rotated = rotateLicenseNodeToken();
    if (!rotated.ok) {
      res.status(400).json({ error: rotated.error });
      return;
    }
    res.json(rotated);
  });

  app.post('/api/admin/license-tunnel/machines', requireSuperAdmin, (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const created = addCompanyLicenseMachine(body);
    if (!created.ok) {
      res.status(400).json({ error: created.error });
      return;
    }
    res.status(201).json(created);
  });

  app.delete(
    '/api/admin/license-tunnel/machines/:machineId',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const machineId = String(req.params.machineId ?? '').trim();
      const result = deleteCompanyLicenseMachine(machineId);
      if (!result.deleted) {
        res.status(404).json({ error: 'Máquina não encontrada.' });
        return;
      }
      res.json(result);
    },
  );

  app.post('/api/admin/license-tunnel/probe', requireSuperAdmin, async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const overrideSub = typeof body.subdomain === 'string' ? body.subdomain : undefined;
    const probe = await probeConfiguredLicenseSubdomain(overrideSub);
    res.json({ probe, snapshot: getLicenseTunnelPublicSnapshot() });
  });

  app.get('/api/admin/license-tunnel/audit', requireSuperAdmin, (_req: Request, res: Response) => {
    res.json({
      report: getLastLicenseFleetAudit(),
      snapshot: getLicenseTunnelPublicSnapshot(),
    });
  });

  app.post('/api/admin/license-tunnel/audit', requireSuperAdmin, async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = await runCompleteLicenseFleetAudit({
      liveProbe: body.liveProbe !== false,
      liveInstabox: body.liveInstabox !== false,
    });
    res.json(result);
  });

  app.get('/api/admin/license-tunnel/script', requireSuperAdmin, (req: Request, res: Response) => {
    const rawTarget = String(req.query.target ?? 'windows_ps1').trim();
    const target: ExtendedLicenseScriptTarget = isValidExtendedScriptTarget(rawTarget)
      ? rawTarget
      : 'windows_ps1';

    const generated = buildProviderDeployFile(getLicenseTunnelRawConfig(), target);
    if (String(req.query.download ?? '') === '1') {
      res.setHeader('Content-Type', generated.contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${generated.filename}"`);
      res.send(generated.content);
      return;
    }
    res.json(generated);
  });

  app.get('/api/admin/license-tunnel/deploy-kit/:providerId/zip', requireSuperAdmin, (req: Request, res: Response) => {
    const rawProvider = String(req.params.providerId ?? '').trim();
    if (!isValidDeployProviderId(rawProvider)) {
      res.status(400).json({ error: 'Provedor de deploy inválido.' });
      return;
    }
    const cfg = getLicenseTunnelRawConfig();
    const spec = getLicenseDeployProviderSpec(rawProvider);
    const entries = spec.files.map((fileSpec) => {
      const built = buildProviderDeployFile(cfg, fileSpec.target);
      return {
        name: built.filename,
        content: built.content,
        compress: true,
      };
    });
    entries.push({
      name: 'LEIA-ME.txt',
      content: buildProviderReadmeText(cfg, rawProvider),
      compress: true,
    });
    const zipBuffer = buildZipBuffer(entries);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="kit-licencas-${rawProvider}.zip"`);
    res.send(zipBuffer);
  });

  // Super Admin: Instabox On-Demand Machine Lifecycle (Start / Stop / Validate with Auto-Shutdown)
  app.get('/api/admin/instabox/status', requireSuperAdmin, async (req: Request, res: Response) => {
    const live = String(req.query.live ?? '1') !== '0';
    const status = await instaboxLicenseManager.getStatus({ live });
    res.json(status);
  });

  app.post('/api/admin/instabox/start', requireSuperAdmin, async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const machineId =
      typeof body.machineId === 'string' && body.machineId.trim()
        ? validateInstaboxIdentifier(body.machineId) ?? undefined
        : undefined;
    const machineName =
      typeof body.machineName === 'string' && body.machineName.trim()
        ? validateInstaboxIdentifier(body.machineName) ?? undefined
        : undefined;
    const autoStopAfterSec =
      body.autoStopAfterSec !== undefined
        ? clampInstaboxAutoStopSeconds(body.autoStopAfterSec)
        : undefined;

    try {
      const result = await instaboxLicenseManager.startMachine({
        machineId,
        machineName,
        autoStopAfterSec,
        reason: 'super_admin_manual_start',
      });
      const status = await instaboxLicenseManager.getStatus({ live: false });
      res.json({ ok: true, ...result, status });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Falha ao ligar máquina Instabox.',
      });
    }
  });

  app.post('/api/admin/instabox/stop', requireSuperAdmin, async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const machineId =
      typeof body.machineId === 'string' && body.machineId.trim()
        ? validateInstaboxIdentifier(body.machineId) ?? undefined
        : undefined;
    const machineName =
      typeof body.machineName === 'string' && body.machineName.trim()
        ? validateInstaboxIdentifier(body.machineName) ?? undefined
        : undefined;
    const mode = body.mode ? normalizeInstaboxShutdownMode(body.mode) : undefined;

    try {
      const result = await instaboxLicenseManager.stopMachine({
        machineId,
        machineName,
        mode,
        reason: 'super_admin_manual_stop',
      });
      const status = await instaboxLicenseManager.getStatus({ live: false });
      res.json({ ok: true, ...result, status });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Falha ao desligar máquina Instabox.',
      });
    }
  });

  app.post(
    '/api/admin/instabox/validate-license',
    requireSuperAdmin,
    async (req: Request, res: Response) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawKey = typeof body.licenseKey === 'string' ? body.licenseKey.trim().toUpperCase() : '';
      const rawSerial =
        typeof body.installSerial === 'string' ? body.installSerial.trim().toUpperCase() : '';
      if (!rawKey) {
        res.status(400).json({ error: 'Informe uma chave de licença para validar via Instabox.' });
        return;
      }

      try {
        const { result, receipt } = await instaboxLicenseManager.runLicenseValidationCycle(
          async () => evaluateLicenseValidationPayload(rawKey, rawSerial, true),
          { forceImmediateStop: true, reason: 'super_admin_validate_license' },
        );
        const status = await instaboxLicenseManager.getStatus({ live: false });
        res.json({ ...result, instabox: receipt, status });
      } catch (err) {
        res.status(502).json({
          error:
            err instanceof Error
              ? err.message
              : 'Falha ao executar validação de licença via Instabox.',
        });
      }
    },
  );

  // =========================================================================
  // PRODUCTION ENVIRONMENT CONTROL CENTER (Public Status + Super Admin Control)
  // =========================================================================
  app.get('/api/production/status', (_req: Request, res: Response) => {
    res.json(getPublicProductionStatus());
  });

  app.get('/api/admin/production/state', requireSuperAdmin, (_req: Request, res: Response) => {
    res.json(getProductionControlSnapshot());
  });

  app.put('/api/admin/production/config', requireSuperAdmin, (req: Request, res: Response) => {
    const actor = req.authUser?.email || 'superadmin';
    const updated = updateProductionControlConfig(req.body, actor, 'config_updated');
    if (!updated.ok) {
      res.status(400).json({ error: updated.error });
      return;
    }
    res.json(updated.snapshot);
  });

  app.post('/api/admin/production/maintenance', requireSuperAdmin, (req: Request, res: Response) => {
    const actor = req.authUser?.email || 'superadmin';
    const body = (req.body ?? {}) as Record<string, unknown>;
    const updated = updateProductionControlConfig(
      {
        maintenanceMode: Boolean(body.maintenanceMode),
        ...(body.maintenanceTitle !== undefined ? { maintenanceTitle: body.maintenanceTitle } : {}),
        ...(body.maintenanceMessage !== undefined ? { maintenanceMessage: body.maintenanceMessage } : {}),
        ...(body.maintenanceEta !== undefined ? { maintenanceEta: body.maintenanceEta } : {}),
      },
      actor,
      Boolean(body.maintenanceMode) ? 'maintenance_enabled' : 'maintenance_disabled',
    );
    if (!updated.ok) {
      res.status(400).json({ error: updated.error });
      return;
    }
    res.json(updated.snapshot);
  });

  app.post('/api/admin/production/kill-switches', requireSuperAdmin, (req: Request, res: Response) => {
    const actor = req.authUser?.email || 'superadmin';
    const body = (req.body ?? {}) as Record<string, unknown>;
    const preset = typeof body.preset === 'string' ? body.preset : '';
    const patch: Record<string, unknown> =
      preset === 'restore_all'
        ? {
            allowNewTenantSignups: true,
            allowAiReplies: true,
            allowWhatsappDispatch: true,
            allowBroadcastCampaigns: true,
            allowWebhooksOutbound: true,
            allowPublicVisualSearch: true,
            strictLicenseEnforcement: true,
          }
        : preset === 'emergency_pause_outbound'
          ? {
              allowWhatsappDispatch: false,
              allowBroadcastCampaigns: false,
              allowWebhooksOutbound: false,
            }
          : {
              ...(body.allowNewTenantSignups !== undefined
                ? { allowNewTenantSignups: Boolean(body.allowNewTenantSignups) }
                : {}),
              ...(body.allowAiReplies !== undefined ? { allowAiReplies: Boolean(body.allowAiReplies) } : {}),
              ...(body.allowWhatsappDispatch !== undefined
                ? { allowWhatsappDispatch: Boolean(body.allowWhatsappDispatch) }
                : {}),
              ...(body.allowBroadcastCampaigns !== undefined
                ? { allowBroadcastCampaigns: Boolean(body.allowBroadcastCampaigns) }
                : {}),
              ...(body.allowWebhooksOutbound !== undefined
                ? { allowWebhooksOutbound: Boolean(body.allowWebhooksOutbound) }
                : {}),
              ...(body.allowPublicVisualSearch !== undefined
                ? { allowPublicVisualSearch: Boolean(body.allowPublicVisualSearch) }
                : {}),
              ...(body.strictLicenseEnforcement !== undefined
                ? { strictLicenseEnforcement: Boolean(body.strictLicenseEnforcement) }
                : {}),
            };

    const updated = updateProductionControlConfig(
      patch,
      actor,
      preset ? `killswitch_${preset}` : 'killswitch_toggled',
    );
    if (!updated.ok) {
      res.status(400).json({ error: updated.error });
      return;
    }
    res.json(updated.snapshot);
  });

  app.post('/api/admin/production/backup', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_production_backup', 10, 60_000)) {
      res.status(429).json({ error: 'Muitos backups gerados em sequência. Aguarde um minuto.' });
      return;
    }
    const actor = req.authUser?.email || 'superadmin';
    try {
      const result = createSanitizedProductionBackup(actor);
      res.status(201).json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Falha ao gerar backup operacional.',
      });
    }
  });

  app.get(
    '/api/admin/production/backups/:filename',
    requireSuperAdmin,
    (req: Request, res: Response) => {
      const filename = String(req.params.filename || '');
      const resolved = resolveBackupFilePath(filename);
      if (!resolved || !fs.existsSync(resolved)) {
        res.status(404).json({ error: 'Arquivo de backup não encontrado.' });
        return;
      }
      const safeName = sanitizeAttachmentFilename(path.basename(resolved), 'backup.json');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      res.sendFile(resolved);
    },
  );

  app.post('/api/admin/production/reset-defaults', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_production_reset', 6, 60_000)) {
      res.status(429).json({ error: 'Muitas restaurações em sequência. Aguarde um minuto.' });
      return;
    }
    const actor = req.authUser?.email || 'superadmin';
    const snapshot = resetProductionControlDefaults(actor);
    res.json(snapshot);
  });

  // =========================================================================
  // SUPER ADMIN OPERATIONAL TOOLKIT (/api/admin/tools/*)
  // =========================================================================
  app.get('/api/admin/tools/diagnostics', requireSuperAdmin, async (_req: Request, res: Response) => {
    try {
      const snapshot = await collectAdminDiagnosticsSnapshot();
      res.json(snapshot);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Falha ao coletar diagnóstico administrativo.',
      });
    }
  });

  app.post('/api/admin/tools/bulk-licenses', requireSuperAdmin, (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_tools_bulk', 15, 60_000)) {
      res.status(429).json({ error: 'Muitas execuções em lote. Aguarde um minuto.' });
      return;
    }
    const result = executeBulkLicenseTool(req.body);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.get('/api/admin/tools/export/:dataset', requireSuperAdmin, (req: Request, res: Response) => {
    const dataset = String(req.params.dataset || '');
    const built = buildAdminExportDataset(dataset);
    if (!built) {
      res.status(400).json({ error: 'Conjunto de exportação inválido.' });
      return;
    }
    res.setHeader('Content-Type', built.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${built.filename}"`);
    res.send(built.content);
  });

  app.post('/api/admin/tools/cleanup', requireSuperAdmin, async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_tools_cleanup', 10, 60_000)) {
      res.status(429).json({ error: 'Muitas operações de limpeza em sequência. Aguarde um minuto.' });
      return;
    }
    const result = executeAdminCleanupTool(req.body);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const diagnostics = await collectAdminDiagnosticsSnapshot();
    res.json({ ...result, diagnostics });
  });

  app.post('/api/admin/tools/generate-secret', requireSuperAdmin, (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    res.json(generateCryptographicSecret(body.preset));
  });

  // =========================================================================
  // GLOBAL TELEMETRY CENTER (Servers, Services & Tenants)
  // =========================================================================
  app.get('/api/admin/telemetry/global', requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const liveInstabox = req.query.liveInstabox === '1' || req.query.liveInstabox === 'true';
      const snapshot = await collectGlobalTelemetrySnapshot({ liveInstabox });
      res.json(snapshot);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Falha ao coletar telemetria global.',
      });
    }
  });

  app.post('/api/admin/telemetry/reset-http', requireSuperAdmin, async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_telemetry_reset', 10, 60_000)) {
      res.status(429).json({ error: 'Muitas reinicializações de contadores. Aguarde um minuto.' });
      return;
    }
    globalHttpTelemetryTracker.reset();
    const snapshot = await collectGlobalTelemetrySnapshot({ liveInstabox: false });
    res.json(snapshot);
  });

  // =========================================================================
  // ACTIVE ALERTS & MULTI-COMPANY AUTOMATION HUB (/api/admin/automations-alerts/*)
  // =========================================================================
  app.get('/api/admin/automations-alerts/state', requireSuperAdmin, (_req: Request, res: Response) => {
    res.json(getAutomationAlertsHubState());
  });

  app.put('/api/admin/automations-alerts/settings', requireSuperAdmin, (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const updated = updateAutomationAlertsSettings({
      techCompanyName: typeof body.techCompanyName === 'string' ? body.techCompanyName : undefined,
      autoEvaluateEnabled:
        typeof body.autoEvaluateEnabled === 'boolean' ? body.autoEvaluateEnabled : undefined,
    });
    res.json(updated);
  });

  app.post('/api/admin/automations-alerts/channels', requireSuperAdmin, (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const channel = createAlertChannel({
        name: String(body.name ?? ''),
        platform: String(body.platform ?? 'custom_https') as never,
        endpointUrl: String(body.endpointUrl ?? ''),
        minSeverity: typeof body.minSeverity === 'string' ? (body.minSeverity as never) : undefined,
        secret: typeof body.secret === 'string' ? body.secret : undefined,
        enabled: typeof body.enabled === 'boolean' ? body.enabled : true,
      });
      res.status(201).json({ channel, state: getAutomationAlertsHubState() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Falha ao criar canal.' });
    }
  });

  app.patch('/api/admin/automations-alerts/channels/:id', requireSuperAdmin, (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const channel = updateAlertChannel(String(req.params.id || ''), {
        name: typeof body.name === 'string' ? body.name : undefined,
        enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
        minSeverity: typeof body.minSeverity === 'string' ? (body.minSeverity as never) : undefined,
        endpointUrl: typeof body.endpointUrl === 'string' ? body.endpointUrl : undefined,
        secret: typeof body.secret === 'string' ? body.secret : undefined,
        clearSecret: body.clearSecret === true,
      });
      res.json({ channel, state: getAutomationAlertsHubState() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Falha ao atualizar canal.' });
    }
  });

  app.delete('/api/admin/automations-alerts/channels/:id', requireSuperAdmin, (req: Request, res: Response) => {
    const removed = deleteAlertChannel(String(req.params.id || ''));
    if (!removed) {
      res.status(404).json({ error: 'Canal de alerta não encontrado.' });
      return;
    }
    res.json({ ok: true, state: getAutomationAlertsHubState() });
  });

  app.post('/api/admin/automations-alerts/channels/:id/test', requireSuperAdmin, async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_alerts_test', 15, 60_000)) {
      res.status(429).json({ error: 'Muitos testes de canal em sequência. Aguarde um minuto.' });
      return;
    }
    try {
      const result = await testAlertChannel(String(req.params.id || ''));
      res.json({ ...result, state: getAutomationAlertsHubState() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Falha ao testar canal.' });
    }
  });

  app.put('/api/admin/automations-alerts/rules/:id', requireSuperAdmin, (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const rule = updateAlertRule(String(req.params.id || ''), {
        enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
        threshold: typeof body.threshold === 'number' ? body.threshold : undefined,
        cooldownMinutes: typeof body.cooldownMinutes === 'number' ? body.cooldownMinutes : undefined,
        severity: typeof body.severity === 'string' ? (body.severity as never) : undefined,
      });
      res.json({ rule, state: getAutomationAlertsHubState() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Falha ao atualizar regra.' });
    }
  });

  app.post('/api/admin/automations-alerts/evaluate', requireSuperAdmin, async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'admin_alerts_evaluate', 12, 60_000)) {
      res.status(429).json({ error: 'Muitas avaliações manuais em sequência. Aguarde um minuto.' });
      return;
    }
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await evaluateAndDispatchActiveAlerts({ dryRun: body.dryRun === true });
      res.json({ ...result, state: getAutomationAlertsHubState() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Falha ao avaliar alertas.' });
    }
  });

  app.post('/api/admin/automations-alerts/blueprints', requireSuperAdmin, (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const blueprint = createAutomationBlueprint({
        name: String(body.name ?? ''),
        description: String(body.description ?? ''),
        providerCompany: typeof body.providerCompany === 'string' ? body.providerCompany : undefined,
        platform: String(body.platform ?? 'n8n') as never,
        category: String(body.category ?? 'atendimento') as never,
        triggerEvent: String(body.triggerEvent ?? 'lead.created'),
        endpointUrl: String(body.endpointUrl ?? ''),
        scope: body.scope === 'selected_tenants' ? 'selected_tenants' : 'all_tenants',
        targetTenantIds: Array.isArray(body.targetTenantIds)
          ? body.targetTenantIds.filter((v): v is string => typeof v === 'string')
          : [],
        autoProvisionNewTenants: body.autoProvisionNewTenants !== false,
        offerTier: typeof body.offerTier === 'string' ? (body.offerTier as never) : 'incluso',
        secret: typeof body.secret === 'string' ? body.secret : undefined,
        enabled: body.enabled !== false,
      });
      res.status(201).json({ blueprint, state: getAutomationAlertsHubState() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Falha ao criar automação.' });
    }
  });

  app.patch('/api/admin/automations-alerts/blueprints/:id', requireSuperAdmin, (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const blueprint = updateAutomationBlueprint(String(req.params.id || ''), {
        name: typeof body.name === 'string' ? body.name : undefined,
        description: typeof body.description === 'string' ? body.description : undefined,
        providerCompany: typeof body.providerCompany === 'string' ? body.providerCompany : undefined,
        endpointUrl: typeof body.endpointUrl === 'string' ? body.endpointUrl : undefined,
        triggerEvent: typeof body.triggerEvent === 'string' ? body.triggerEvent : undefined,
        scope:
          body.scope === 'all_tenants' || body.scope === 'selected_tenants'
            ? body.scope
            : undefined,
        targetTenantIds: Array.isArray(body.targetTenantIds)
          ? body.targetTenantIds.filter((v): v is string => typeof v === 'string')
          : undefined,
        autoProvisionNewTenants:
          typeof body.autoProvisionNewTenants === 'boolean'
            ? body.autoProvisionNewTenants
            : undefined,
        offerTier: typeof body.offerTier === 'string' ? (body.offerTier as never) : undefined,
        enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
        secret: typeof body.secret === 'string' ? body.secret : undefined,
        clearSecret: body.clearSecret === true,
      });
      res.json({ blueprint, state: getAutomationAlertsHubState() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Falha ao atualizar automação.' });
    }
  });

  app.delete('/api/admin/automations-alerts/blueprints/:id', requireSuperAdmin, (req: Request, res: Response) => {
    const removed = deleteAutomationBlueprint(String(req.params.id || ''));
    if (!removed) {
      res.status(404).json({ error: 'Automação não encontrada.' });
      return;
    }
    res.json({ ok: true, state: getAutomationAlertsHubState() });
  });

  app.post('/api/admin/automations-alerts/blueprints/:id/deploy', requireSuperAdmin, (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = deployAutomationBlueprintToTenants(String(req.params.id || ''), {
        forceAllTenants: body.forceAllTenants === true,
        targetTenantIds: Array.isArray(body.targetTenantIds)
          ? body.targetTenantIds.filter((v): v is string => typeof v === 'string')
          : undefined,
      });
      res.json({ ...result, state: getAutomationAlertsHubState() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Falha ao implantar automação.' });
    }
  });

  app.post('/api/admin/automations-alerts/blueprints/:id/test', requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const result = await testAutomationBlueprint(String(req.params.id || ''));
      res.json({ ...result, state: getAutomationAlertsHubState() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Falha ao testar automação.' });
    }
  });

  app.get('/api/admin/automations-alerts/cloud-sync-bundle', requireSuperAdmin, async (_req: Request, res: Response) => {
    try {
      const bundle = await buildCloudSyncBundleForSuperAdmin();
      res.json(bundle);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Falha ao montar pacote para sincronização na nuvem.',
      });
    }
  });

  app.post('/api/telemetry/heartbeat', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const tenantId = typeof body.tenantId === 'string' ? body.tenantId.trim() : '';
    const licenseKey = typeof body.licenseKey === 'string' ? body.licenseKey.trim().toUpperCase() : '';
    const installSerial =
      typeof body.installSerial === 'string' ? body.installSerial.trim().toUpperCase() : '';
    const isSuperAdmin = Boolean(req.authUser?.isSuperAdmin);

    const resolution = resolveHeartbeatTarget({
      tenants: store.tenants,
      activeTenantId: store.activeTenantId,
      isSuperAdmin,
      requestedTenantId: tenantId || undefined,
      requestedLicenseKey: licenseKey || undefined,
    });

    if (!resolution.ok) {
      res.status(resolution.status).json({ error: resolution.error });
      return;
    }

    const target = resolution.tenant;
    const expectedSerial = resolveTenantInstallSerial(target);
    if (installSerial && installSerial !== expectedSerial && !isSuperAdmin) {
      res.status(403).json({
        error: 'Serial de instalação inválido para o tenant informado.',
      });
      return;
    }

    const latencyMs =
      typeof body.latencyMs === 'number' && Number.isFinite(body.latencyMs) && body.latencyMs > 0
        ? Math.round(body.latencyMs)
        : target.telemetry.avgLatencyMs;
    const activeSessions =
      typeof body.activeSessions === 'number' && Number.isFinite(body.activeSessions)
        ? Math.max(0, Math.round(body.activeSessions))
        : target.id === store.activeTenantId
          ? store.sessions.filter((s) => s.status === 'conectado').length
          : target.telemetry.activeSessions;
    const agentVersion =
      typeof body.agentVersion === 'string' && body.agentVersion.trim()
        ? body.agentVersion.trim()
        : target.telemetry.agentVersion;

    const serialSuffix = installSerial ? ` · serial ${installSerial}` : '';
    const updated = recordTenantTelemetry(
      target.id,
      'heartbeat',
      `Heartbeat recebido · ${activeSessions} sessão(ões) Baileys · latência ${latencyMs} ms · agente v${agentVersion}${serialSuffix}`,
      {
        activeSessions,
        avgLatencyMs: latencyMs,
        agentVersion,
      },
    );
    notifyStoreChanged();

    res.json({
      ok: true,
      receivedAt: new Date().toISOString(),
      tenant: updated ? sanitizeHeartbeatTenantResponse(updated, isSuperAdmin) : null,
      validation: updated ? evaluateLicenseStatus(updated) : null,
      state: buildStatePayload({ isSuperAdmin }),
    });
  });

  // Real Stripe webhook with HMAC-SHA256 signature verification
  app.post('/api/billing/webhooks/stripe', (req: Request, res: Response) => {
    const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    if (!secret) {
      res.status(503).json({
        error: 'STRIPE_WEBHOOK_SECRET não configurada no servidor.',
      });
      return;
    }
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));
    const sigCheck = verifyStripeWebhookSignature(
      rawBody,
      req.header('stripe-signature') ?? undefined,
      secret,
    );
    if (!sigCheck.valid) {
      res.status(400).json({ error: sigCheck.reason || 'Assinatura Stripe inválida.' });
      return;
    }

    const event = req.body as {
      id?: string;
      type?: string;
      data?: {
        object?: {
          id?: string;
          client_reference_id?: string;
          amount_total?: number;
          amount_paid?: number;
          metadata?: Record<string, string>;
        };
      };
    };
    const eventType = event.type || 'unknown';
    recordGatewayWebhookPing('stripe', eventType);

    const obj = event.data?.object;
    const tenantId = obj?.metadata?.tenantId || obj?.client_reference_id || '';
    const planRaw = obj?.metadata?.planId || 'pro';
    const validPlans: PlanId[] = ['trial', 'starter', 'pro', 'enterprise'];
    const planId: PlanId = validPlans.includes(planRaw as PlanId) ? (planRaw as PlanId) : 'pro';
    const partnerCode = obj?.metadata?.partnerCode;
    const amountCents = obj?.amount_paid ?? obj?.amount_total ?? PLAN_SPECS[planId].monthlyPriceBRL * 100;
    const grossAmountBRL = Math.max(0, Number(amountCents) / 100);

    if (
      tenantId &&
      (eventType === 'checkout.session.completed' || eventType === 'invoice.paid')
    ) {
      recordBillingPayment({
        tenantId,
        planId,
        gateway: 'stripe',
        grossAmountBRL,
        status: 'pago',
        partnerCode,
        externalRef: obj?.id || event.id || `stripe_${Date.now()}`,
        billingCycleDays: 30,
        renewLicense: store.gatewayConfigs.stripe.autoRenewLicenses,
        note: `Webhook Stripe: ${eventType}`,
      });
    } else if (
      tenantId &&
      (eventType === 'invoice.payment_failed' || eventType === 'customer.subscription.deleted')
    ) {
      recordBillingPayment({
        tenantId,
        planId,
        gateway: 'stripe',
        grossAmountBRL,
        status: 'falhou',
        externalRef: obj?.id || event.id || `stripe_fail_${Date.now()}`,
        renewLicense: false,
        note: `Webhook Stripe: ${eventType}`,
      });
    }

    res.json({ received: true, provider: 'stripe', eventType });
  });

  // Real Mercado Pago webhook with x-signature HMAC-SHA256 verification
  app.post('/api/billing/webhooks/mercadopago', (req: Request, res: Response) => {
    const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET?.trim();
    if (!secret) {
      res.status(503).json({
        error: 'MERCADOPAGO_WEBHOOK_SECRET não configurada no servidor.',
      });
      return;
    }

    const body = req.body as {
      id?: string | number;
      type?: string;
      action?: string;
      data?: { id?: string | number };
      external_reference?: string;
      transaction_amount?: number;
      status?: string;
    };
    const dataId = String(body.data?.id ?? req.query['data.id'] ?? body.id ?? '');
    const sigCheck = verifyMercadoPagoWebhookSignature({
      xSignature: req.header('x-signature') ?? undefined,
      xRequestId: req.header('x-request-id') ?? undefined,
      dataId,
      secret,
    });
    if (!sigCheck.valid) {
      res.status(400).json({ error: sigCheck.reason || 'Assinatura Mercado Pago inválida.' });
      return;
    }

    const eventName = body.action || body.type || 'payment.updated';
    recordGatewayWebhookPing('mercadopago', eventName);

    const extRef = typeof body.external_reference === 'string' ? body.external_reference : '';
    const [tenantId, planRaw, partnerCode] = extRef.split('|');
    const validPlans: PlanId[] = ['trial', 'starter', 'pro', 'enterprise'];
    const planId: PlanId = validPlans.includes(planRaw as PlanId) ? (planRaw as PlanId) : 'pro';
    const amountBRL =
      typeof body.transaction_amount === 'number' && body.transaction_amount > 0
        ? body.transaction_amount
        : PLAN_SPECS[planId].monthlyPriceBRL;

    if (tenantId) {
      const paymentApproved =
        !body.status || body.status === 'approved' || body.status === 'accredited';
      recordBillingPayment({
        tenantId,
        planId,
        gateway: 'mercadopago',
        grossAmountBRL: amountBRL,
        status: paymentApproved ? 'pago' : 'falhou',
        partnerCode: partnerCode || undefined,
        externalRef: dataId || `mp_${Date.now()}`,
        billingCycleDays: 30,
        renewLicense: paymentApproved && store.gatewayConfigs.mercadopago.autoRenewLicenses,
        note: `Webhook Mercado Pago: ${eventName}`,
      });
    }

    res.json({ received: true, provider: 'mercadopago', eventName });
  });

  const handleHmacWalletOrWeb3Webhook = (input: {
    req: Request;
    res: Response;
    gateway: 'google_pay' | 'apple_pay' | 'paypal' | 'web3';
    secretEnvName: string;
    signatureHeader: string | undefined;
    providerLabel: string;
    defaultEvent: string;
    approvedStatuses: string[];
  }) => {
    const { req, res, gateway, secretEnvName, signatureHeader, providerLabel, defaultEvent, approvedStatuses } = input;
    const secret = process.env[secretEnvName]?.trim();
    if (!secret) {
      res.status(503).json({
        error: `${secretEnvName} não configurada no servidor.`,
      });
      return;
    }
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));
    const sigCheck = verifyHmacSha256WebhookSignature(rawBody, signatureHeader, secret);
    if (!sigCheck.valid) {
      res.status(400).json({ error: sigCheck.reason || `Assinatura ${providerLabel} inválida.` });
      return;
    }

    const body = (req.body ?? {}) as {
      id?: string;
      event?: string;
      event_type?: string;
      type?: string;
      status?: string;
      tenantId?: string;
      planId?: string;
      partnerCode?: string;
      amountBRL?: number;
      txHash?: string;
      externalRef?: string;
      network?: string;
      token?: string;
      resource?: {
        id?: string;
        custom_id?: string;
        status?: string;
        amount?: { value?: string };
      };
    };
    const eventName = body.event_type || body.event || body.type || defaultEvent;
    recordGatewayWebhookPing(gateway, eventName);

    const extRefRaw = body.resource?.custom_id || '';
    const [refTenant, refPlan, refPartner] = extRefRaw.split('|');
    const tenantId = (body.tenantId || refTenant || '').trim();
    const planRaw = (body.planId || refPlan || 'pro').trim();
    const validPlans: PlanId[] = ['trial', 'starter', 'pro', 'enterprise'];
    const planId: PlanId = validPlans.includes(planRaw as PlanId) ? (planRaw as PlanId) : 'pro';
    const partnerCode = (body.partnerCode || refPartner || '').trim() || undefined;
    const parsedResourceAmount = body.resource?.amount?.value ? Number(body.resource.amount.value) : NaN;
    const amountBRL =
      typeof body.amountBRL === 'number' && body.amountBRL > 0
        ? body.amountBRL
        : Number.isFinite(parsedResourceAmount) && parsedResourceAmount > 0
          ? parsedResourceAmount
          : PLAN_SPECS[planId].monthlyPriceBRL;

    if (tenantId) {
      const statusRaw = String(body.status || body.resource?.status || '').toUpperCase();
      const paymentApproved = !statusRaw || approvedStatuses.includes(statusRaw);
      const extRef =
        body.txHash ||
        body.externalRef ||
        body.resource?.id ||
        body.id ||
        `${gateway}_${Date.now()}`;
      const extraMeta =
        gateway === 'web3' && (body.network || body.token)
          ? ` (${[body.token, body.network].filter(Boolean).join(' · ')})`
          : '';
      recordBillingPayment({
        tenantId,
        planId,
        gateway,
        grossAmountBRL: amountBRL,
        status: paymentApproved ? 'pago' : 'falhou',
        partnerCode,
        externalRef: String(extRef).slice(0, 120),
        billingCycleDays: 30,
        renewLicense: paymentApproved && store.gatewayConfigs[gateway].autoRenewLicenses,
        note: `Webhook ${providerLabel}: ${eventName}${extraMeta}`,
      });
    }

    res.json({ received: true, provider: gateway, eventName });
  };

  app.post('/api/billing/webhooks/google_pay', (req: Request, res: Response) => {
    handleHmacWalletOrWeb3Webhook({
      req,
      res,
      gateway: 'google_pay',
      secretEnvName: 'GOOGLE_PAY_WEBHOOK_SECRET',
      signatureHeader: req.header('x-gpay-signature') ?? undefined,
      providerLabel: 'Google Pay',
      defaultEvent: 'payment.authorized',
      approvedStatuses: ['PAID', 'APPROVED', 'SUCCEEDED', 'COMPLETED'],
    });
  });

  app.post('/api/billing/webhooks/apple_pay', (req: Request, res: Response) => {
    handleHmacWalletOrWeb3Webhook({
      req,
      res,
      gateway: 'apple_pay',
      secretEnvName: 'APPLE_PAY_WEBHOOK_SECRET',
      signatureHeader: req.header('x-applepay-signature') ?? undefined,
      providerLabel: 'Apple Pay',
      defaultEvent: 'payment.authorized',
      approvedStatuses: ['PAID', 'APPROVED', 'SUCCEEDED', 'COMPLETED'],
    });
  });

  app.post('/api/billing/webhooks/paypal', (req: Request, res: Response) => {
    handleHmacWalletOrWeb3Webhook({
      req,
      res,
      gateway: 'paypal',
      secretEnvName: 'PAYPAL_WEBHOOK_ID',
      signatureHeader:
        req.header('x-paypal-signature') ?? req.header('paypal-transmission-sig') ?? undefined,
      providerLabel: 'PayPal',
      defaultEvent: 'PAYMENT.CAPTURE.COMPLETED',
      approvedStatuses: ['COMPLETED', 'APPROVED', 'PAID'],
    });
  });

  app.post('/api/billing/webhooks/binance_pay', (req: Request, res: Response) => {
    const secret =
      process.env.BINANCE_PAY_WEBHOOK_SECRET?.trim() ||
      process.env.BINANCE_PAY_SECRET_KEY?.trim();
    if (!secret) {
      res.status(503).json({
        error: 'BINANCE_PAY_WEBHOOK_SECRET ou BINANCE_PAY_SECRET_KEY não configurada no servidor.',
      });
      return;
    }
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));
    const sigCheck = verifyBinancePayWebhookSignature({
      rawBody,
      timestamp: req.header('binancepay-timestamp') ?? undefined,
      nonce: req.header('binancepay-nonce') ?? undefined,
      signature: req.header('binancepay-signature') ?? undefined,
      secret,
    });
    if (!sigCheck.valid) {
      res.status(400).json({ error: sigCheck.reason || 'Assinatura Binance Pay inválida.' });
      return;
    }

    const body = (req.body ?? {}) as {
      bizType?: string;
      bizStatus?: string;
      bizIdStr?: string;
      data?: string | Record<string, unknown>;
    };
    const eventName = `${body.bizType || 'PAY'}.${body.bizStatus || 'SUCCESS'}`;
    recordGatewayWebhookPing('binance_pay', eventName);

    let parsedData: Record<string, unknown> = {};
    if (typeof body.data === 'string') {
      try {
        parsedData = JSON.parse(body.data) as Record<string, unknown>;
      } catch {
        parsedData = {};
      }
    } else if (body.data && typeof body.data === 'object') {
      parsedData = body.data;
    }

    const merchantTradeNo = String(parsedData.merchantTradeNo ?? '');
    const noteRaw = String(parsedData.note ?? parsedData.goodsName ?? '');
    const [tenantId, planRaw, partnerCode] = (
      typeof parsedData.externalRef === 'string' ? parsedData.externalRef : noteRaw
    ).split('|');
    const cleanTenantId = (typeof parsedData.tenantId === 'string' ? parsedData.tenantId : tenantId || '').trim();
    const validPlans: PlanId[] = ['trial', 'starter', 'pro', 'enterprise'];
    const planId: PlanId = validPlans.includes(planRaw as PlanId) ? (planRaw as PlanId) : 'pro';
    const orderAmount = Number(parsedData.totalFee ?? parsedData.amountBRL ?? NaN);
    const amountBRL =
      Number.isFinite(orderAmount) && orderAmount > 0
        ? orderAmount
        : PLAN_SPECS[planId].monthlyPriceBRL;

    if (cleanTenantId) {
      const paymentApproved =
        !body.bizStatus || ['PAY_SUCCESS', 'SUCCESS', 'PAID'].includes(body.bizStatus.toUpperCase());
      recordBillingPayment({
        tenantId: cleanTenantId,
        planId,
        gateway: 'binance_pay',
        grossAmountBRL: amountBRL,
        status: paymentApproved ? 'pago' : 'falhou',
        partnerCode: partnerCode || undefined,
        externalRef: (body.bizIdStr || merchantTradeNo || `bpay_${Date.now()}`).slice(0, 120),
        billingCycleDays: 30,
        renewLicense: paymentApproved && store.gatewayConfigs.binance_pay.autoRenewLicenses,
        note: `Webhook Binance Pay: ${eventName}`,
      });
    }

    res.json({ returnCode: 'SUCCESS', returnMessage: null, received: true, provider: 'binance_pay' });
  });

  app.post('/api/billing/webhooks/web3', (req: Request, res: Response) => {
    handleHmacWalletOrWeb3Webhook({
      req,
      res,
      gateway: 'web3',
      secretEnvName: 'WEB3_WEBHOOK_SECRET',
      signatureHeader: req.header('x-web3-signature') ?? undefined,
      providerLabel: 'Web3',
      defaultEvent: 'onchain.transfer.confirmed',
      approvedStatuses: ['CONFIRMED', 'FINALIZED', 'PAID', 'SUCCESS'],
    });
  });

  app.post('/api/billing/webhook/:provider', requireSuperAdmin, (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const invoiceId = typeof body.invoiceId === 'string' ? body.invoiceId : '';
    const invoice = store.invoices.find((inv) => inv.id === invoiceId);
    if (invoice) {
      invoice.status = 'pago';
      invoice.paidAt = `2026-12-09 ${getTimeStampShort()}`;
      emitTenantWebhookEvent(store.activeTenantId, 'invoice.paid', {
        invoiceId: invoice.id,
        leadId: invoice.leadId || null,
        customerName: invoice.customerName,
        amountBRL: invoice.amount,
        paidAt: invoice.paidAt,
        status: invoice.status,
        provider: req.params.provider,
      });
      notifyStoreChanged();
    }
    res.json({ received: true, provider: req.params.provider, matchedInvoice: invoice?.id ?? null });
  });

  // --- Platform Suite Routes: AI Dashboard Training, Follow-up, Agent Studio, Team, Funnel, Calendar & MCP ---
  app.patch('/api/platform/config', (req: Request, res: Response) => {
    const body = req.body as Partial<TenantPlatformConfig> & { systemPrompt?: string };
    const patch: Partial<TenantPlatformConfig> = {};

    if (body.customFunnel) {
      const check = validateFunnelStages(body.customFunnel);
      if (!check.valid) {
        res.status(400).json({ error: check.error });
        return;
      }
      patch.customFunnel = check.stages;
    }

    if (body.externalTools) {
      const validatedTools = [];
      for (const tool of body.externalTools.slice(0, 20)) {
        const check = validateExternalToolInput(tool);
        if (!check.valid) {
          res.status(400).json({ error: check.error });
          return;
        }
        validatedTools.push({
          ...check.data,
          id: typeof tool.id === 'string' && tool.id.trim() ? tool.id.trim() : `tool-${Date.now()}`,
          enabled: Boolean(tool.enabled),
          lastTestedAt: tool.lastTestedAt,
          lastStatus: tool.lastStatus,
        });
      }
      patch.externalTools = validatedTools;
    }

    if (body.groups) {
      if (Array.isArray(body.groups.scheduledPosts)) {
        for (const post of body.groups.scheduledPosts) {
          if (!validateCronExpression(post.cronExpression)) {
            res.status(400).json({
              error: `Expressão cron inválida para "${post.groupName}": ${post.cronExpression}`,
            });
            return;
          }
        }
      }
      patch.groups = body.groups;
    }

    if (Array.isArray(body.agentTeam)) {
      const currentCfgForVersions = getTenantPlatformConfig(store.activeTenantId);
      const normalizedTeam = body.agentTeam.slice(0, 12).map((member) => {
        const sanitizedVoice = sanitizeMascotVoicePatch(member);
        return {
          ...member,
          speechTone: sanitizedVoice.speechTone,
          ttsVoice: sanitizedVoice.ttsVoice,
          ttsSpeed: sanitizedVoice.ttsSpeed,
          speechStyleNote: sanitizedVoice.speechStyleNote,
          ...(member.schedule
            ? { schedule: normalizeScheduleWindow(member.schedule) }
            : {}),
        };
      });
      patch.agentTeam = normalizedTeam;
      patch.agentVersions = appendAgentVersionSnapshots(
        currentCfgForVersions.agentVersions,
        currentCfgForVersions.agentTeam,
        normalizedTeam,
        new Date().toISOString(),
        resolveActorName(req),
      );
    }
    if (body.handoff) patch.handoff = body.handoff;
    if (body.numberFilters) patch.numberFilters = body.numberFilters;
    if (body.aiRuntime) patch.aiRuntime = body.aiRuntime;
    if (body.calendar) patch.calendar = body.calendar;
    if (body.mcp) patch.mcp = body.mcp;
    if (body.followUp) {
      const currentCfg = getTenantPlatformConfig(store.activeTenantId);
      const fuValidation = validateFollowUpConfigPatch(
        body.followUp as unknown as Record<string, unknown>,
        currentCfg.followUp.history,
      );
      if (!fuValidation.ok) {
        res.status(400).json({ error: fuValidation.error });
        return;
      }
      patch.followUp = fuValidation.value;
    }

    if (Array.isArray(body.customMessageTemplates)) {
      const activeTenant = getActiveTenant();
      const validatedTemplates: WhatsAppMessageTemplate[] = [];
      const seenTemplateIds = new Set<string>();
      for (const item of body.customMessageTemplates.slice(0, 60)) {
        const check = validateCustomTemplateInput({
          title: sanitizeStudioText(item?.title, 100),
          nicheId: item?.nicheId ?? activeTenant.nicheId,
          audience: item?.audience ?? activeTenant.nicheId,
          category: item?.category,
          body: sanitizeStudioText(item?.body, 2000),
          timingHint: typeof item?.timingHint === 'string' ? sanitizeStudioText(item.timingHint, 120) : undefined,
          recommendedUse:
            typeof item?.recommendedUse === 'string' ? sanitizeStudioText(item.recommendedUse, 200) : undefined,
          ethicsNote: typeof item?.ethicsNote === 'string' ? sanitizeStudioText(item.ethicsNote, 120) : undefined,
          variables: Array.isArray(item?.variables) ? item.variables : undefined,
          aiGenerated: Boolean(item?.aiGenerated),
        });
        if (!check.valid) {
          res.status(400).json({ error: check.error });
          return;
        }
        let templateId = sanitizeStudioText(item?.id, 80);
        if (!templateId || seenTemplateIds.has(templateId)) {
          templateId = `tpl-custom-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
        }
        seenTemplateIds.add(templateId);
        validatedTemplates.push({
          ...check.template,
          id: templateId,
          ethicsNote:
            sanitizeStudioText(item?.ethicsNote, 120) || check.template.ethicsNote,
          recommendedUse:
            sanitizeStudioText(item?.recommendedUse, 200) || check.template.recommendedUse,
          isCustom: true,
          aiGenerated: Boolean(item?.aiGenerated),
        });
      }
      patch.customMessageTemplates = validatedTemplates;
    }

    if (typeof body.systemPrompt === 'string' && body.systemPrompt.trim()) {
      store.settings.systemPrompt = sanitizeStudioText(body.systemPrompt, 4000);
    }

    const updated = updateTenantPlatformConfig(store.activeTenantId, patch);
    res.json({
      platformConfig: updated,
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  app.post('/api/platform/agents/:id/restore-version', (req: Request, res: Response) => {
    const agentId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const versionId = typeof body.versionId === 'string' ? body.versionId.trim() : '';
    const cfg = getTenantPlatformConfig(store.activeTenantId);
    const history = getAgentVersionHistory(cfg.agentVersions, agentId);
    const targetSnapshot = versionId
      ? history.find((v) => v.id === versionId)
      : history[0];
    if (!targetSnapshot) {
      res.status(404).json({ error: 'Nenhuma versão anterior encontrada para este agente.' });
      return;
    }
    const restoredTeam = restoreAgentFromSnapshot(cfg.agentTeam, targetSnapshot);
    const nextVersions = appendAgentVersionSnapshots(
      cfg.agentVersions,
      cfg.agentTeam,
      restoredTeam,
      new Date().toISOString(),
      resolveActorName(req),
    );
    const updated = updateTenantPlatformConfig(store.activeTenantId, {
      agentTeam: restoredTeam,
      agentVersions: nextVersions,
    });
    res.json({
      restoredVersionId: targetSnapshot.id,
      platformConfig: updated,
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  app.get('/api/platform/agents/performance', (_req: Request, res: Response) => {
    const active = getActiveTenant();
    const cfg = getTenantPlatformConfig(active.id);
    const { brain } = getTenantMascotBrainWithReadiness(active.id, active.companyName);
    const report = buildAgentPerformanceReport({
      leads: store.leads,
      agentTeam: cfg.agentTeam,
      trainingItems: cfg.trainingItems,
      versions: cfg.agentVersions,
      mascotBrain: brain,
      timezone: cfg.aiRuntime.timezone || 'America/Sao_Paulo',
    });
    res.json(report);
  });

  app.post('/api/agent-studio/quick-create', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'agent_quick_create', 20, 60_000)) {
      res.status(429).json({
        error: 'Muitas criações de agente em sequência. Aguarde alguns segundos.',
      });
      return;
    }

    const activeTenant = getActiveTenant();
    const existingConfig = getTenantPlatformConfig(store.activeTenantId);
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;

    const check = validateAgentCreatorInput({
      agentName: body.agentName,
      role: body.role,
      promptText: body.promptText,
      websiteUrl: body.websiteUrl,
      instagramHandle: body.instagramHandle,
      mascotId: body.mascotId,
      activationMode: body.activationMode,
      selectedOptionByCategory: body.selectedOptionByCategory,
      chipOverrides: body.chipOverrides,
      connectMercadoPago: body.connectMercadoPago,
      connectGoogleCalendar: body.connectGoogleCalendar,
      connectCompanySources: body.connectCompanySources,
      currentTeamSize: existingConfig.agentTeam.length,
    });
    if (!check.ok) {
      res.status(400).json({ error: check.error, field: check.field });
      return;
    }

    const result = synthesizeAgentFromCreator({
      companyName: activeTenant.companyName,
      agentName: check.value.agentName,
      role: check.value.role,
      promptText: check.value.promptText,
      websiteUrl: check.value.websiteUrl,
      instagramHandle: check.value.instagramHandle,
      mascotId: check.value.mascotId,
      chipOverrides: check.value.chipOverrides,
      selectedOptionByCategory: check.value.selectedOptionByCategory,
      connectMercadoPago: check.value.connectMercadoPago,
      connectGoogleCalendar: check.value.connectGoogleCalendar,
      connectCompanySources: check.value.connectCompanySources,
      activationMode: check.value.activationMode,
      existingConfig,
    });

    if (check.value.activationMode === 'replace_entry' || existingConfig.agentTeam.length === 0) {
      store.settings.systemPrompt = sanitizeStudioText(result.systemPrompt, 4000);
    }

    const updated = updateTenantPlatformConfig(store.activeTenantId, result.platformConfigPatch);
    res.status(201).json({
      result,
      platformConfig: updated,
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  app.post('/api/templates/ai-generate', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'templates_ai_generate', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas gerações de modelo em sequência. Aguarde alguns segundos.' });
      return;
    }
    const body = req.body as {
      brief?: string;
      tone?: string;
      category?: string;
    };
    const brief = sanitizeStudioText(body.brief, 600);
    if (brief.length < 5) {
      res.status(400).json({
        error: 'Descreva a ideia do modelo com pelo menos 5 caracteres (máx. 600).',
      });
      return;
    }

    const tone: TemplateTone =
      typeof body.tone === 'string' && body.tone in TEMPLATE_TONE_LABELS
        ? (body.tone as TemplateTone)
        : 'consultivo';

    const preferredCategory: TemplateCategory | undefined =
      typeof body.category === 'string' && body.category in TEMPLATE_CATEGORY_LABELS
        ? (body.category as TemplateCategory)
        : undefined;

    const activeTenant = getActiveTenant();
    const activeNiche = getActiveNiche();
    const knowledge = getTenantKnowledgeBase(store.activeTenantId);
    const companyDossier = buildTenantIntelligencePromptBlock(activeTenant.companyName, knowledge);

    let tenantGeminiKey: string | undefined;
    const tenantKeys = sortKeysForFailover(getTenantAiKeys(store.activeTenantId), 'chat_visao');
    for (const keyMeta of tenantKeys) {
      if (keyMeta.providerId !== 'gemini') continue;
      const secret = getTenantKeySecret(keyMeta.id);
      if (secret) {
        tenantGeminiKey = secret;
        break;
      }
    }

    try {
      const result = await generateWhatsAppTemplateWithAi({
        brief,
        tone,
        preferredCategory,
        companyName: activeTenant.companyName,
        nicheId: activeNiche.id,
        nicheName: activeNiche.name,
        nicheSector: activeNiche.sector,
        nicheTagline: activeNiche.tagline,
        companyDossier: companyDossier || undefined,
        tenantApiKey: tenantGeminiKey,
      });
      res.json(result);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Erro ao gerar modelo de WhatsApp com IA.';
      const status =
        message.includes('Nenhuma chave do Google Gemini') || message.includes('inválido')
          ? 400
          : message.includes('429') || message.toLowerCase().includes('quota')
            ? 429
            : 502;
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/platform/custom-fields', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'custom-fields-write', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações de campos seguidas. Aguarde um instante.' });
      return;
    }
    const cfg = getTenantPlatformConfig(store.activeTenantId);
    const existing = cfg.customLeadFields ?? [];
    if (existing.length >= MAX_CUSTOM_LEAD_FIELDS) {
      res.status(400).json({ error: `Limite máximo de ${MAX_CUSTOM_LEAD_FIELDS} campos atingido.` });
      return;
    }
    const allowedAgentIds = cfg.agentTeam.map((a) => a.id);
    const allowedLeadIds = store.leads.map((l) => l.id);
    const validation = validateCustomLeadFieldInput(
      (req.body ?? {}) as Record<string, unknown>,
      existing,
      { allowedAgentIds, allowedLeadIds },
    );
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const newField: CustomLeadField = {
      id: `cf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ...validation.value,
      order: existing.length + 1,
      createdAt: new Date().toISOString(),
    };
    updateTenantPlatformConfig(store.activeTenantId, {
      customLeadFields: [...existing, newField],
    });
    res.status(201).json({
      field: newField,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.patch('/api/platform/custom-fields/:id', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'custom-fields-write', 40, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações de campos seguidas. Aguarde um instante.' });
      return;
    }
    const fieldId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const cfg = getTenantPlatformConfig(store.activeTenantId);
    const existing = [...(cfg.customLeadFields ?? [])];
    const idx = existing.findIndex((f) => f.id === fieldId);
    if (idx === -1) {
      res.status(404).json({ error: 'Campo personalizado não encontrado.' });
      return;
    }
    const current = existing[idx];
    const body = (req.body ?? {}) as Record<string, unknown>;
    const allowedAgentIds = cfg.agentTeam.map((a) => a.id);
    const allowedLeadIds = store.leads.map((l) => l.id);
    const merged = {
      label: body.label !== undefined ? body.label : current.label,
      key: body.key !== undefined ? body.key : current.key,
      description: body.description !== undefined ? body.description : current.description,
      type: body.type !== undefined ? body.type : current.type,
      options: body.options !== undefined ? body.options : current.options,
      required: body.required !== undefined ? body.required : current.required,
      assignedAgentId:
        body.assignedAgentId !== undefined ? body.assignedAgentId : current.assignedAgentId,
      enabled: body.enabled !== undefined ? body.enabled : current.enabled,
      targetLeadIds:
        body.targetLeadIds !== undefined ? body.targetLeadIds : current.targetLeadIds,
      autoFillRule:
        body.autoFillRule !== undefined ? body.autoFillRule : current.autoFillRule,
    };
    const validation = validateCustomLeadFieldInput(merged, existing, {
      editingId: current.id,
      allowedAgentIds,
      allowedLeadIds,
    });
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const nextOrder =
      body.order !== undefined && Number.isFinite(Number(body.order))
        ? Math.max(1, Math.min(MAX_CUSTOM_LEAD_FIELDS, Math.round(Number(body.order))))
        : current.order;
    const updatedField: CustomLeadField = {
      ...current,
      ...validation.value,
      order: nextOrder,
    };
    if (validation.value.targetLeadIds && validation.value.targetLeadIds.length > 0) {
      updatedField.targetLeadIds = validation.value.targetLeadIds;
    } else {
      delete updatedField.targetLeadIds;
    }
    existing[idx] = updatedField;
    existing.sort((a, b) => a.order - b.order);
    existing.forEach((f, i) => {
      f.order = i + 1;
    });
    updateTenantPlatformConfig(store.activeTenantId, { customLeadFields: existing });
    res.json({
      field: updatedField,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.delete('/api/platform/custom-fields/:id', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'custom-fields-write', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações de campos seguidas. Aguarde um instante.' });
      return;
    }
    const fieldId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const cfg = getTenantPlatformConfig(store.activeTenantId);
    const existing = cfg.customLeadFields ?? [];
    const next = existing.filter((f) => f.id !== fieldId);
    if (next.length === existing.length) {
      res.status(404).json({ error: 'Campo personalizado não encontrado.' });
      return;
    }
    next.forEach((f, i) => {
      f.order = i + 1;
    });
    updateTenantPlatformConfig(store.activeTenantId, { customLeadFields: next });
    res.json({
      deleted: true,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.put('/api/platform/custom-fields/rules', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'custom-fields-write', 30, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações de regras seguidas. Aguarde um instante.' });
      return;
    }
    const cfg = getTenantPlatformConfig(store.activeTenantId);
    const current = cfg.leadCollectionRules ?? DEFAULT_LEAD_COLLECTION_GLOBAL_RULES;
    const check = validateLeadCollectionGlobalRules(req.body, current);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    updateTenantPlatformConfig(store.activeTenantId, { leadCollectionRules: check.value });
    res.json({
      rules: check.value,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.post('/api/platform/custom-fields/apply-preset', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'custom-fields-write', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas aplicações de pré-configuração seguidas. Aguarde um instante.' });
      return;
    }
    const body = (req.body ?? {}) as {
      presetId?: unknown;
      mode?: unknown;
      applyTone?: unknown;
    };
    const presetId = typeof body.presetId === 'string' ? body.presetId.trim() : '';
    const preset = TENANT_FIELD_PRESETS.find((p) => p.id === presetId);
    if (!preset) {
      res.status(400).json({ error: 'Pré-configuração de campos não encontrada.' });
      return;
    }
    const mode = body.mode === 'replace' ? 'replace' : 'merge';
    const cfg = getTenantPlatformConfig(store.activeTenantId);
    const existing = mode === 'replace' ? [] : [...(cfg.customLeadFields ?? [])];
    const existingKeys = new Set(existing.map((f) => f.key.toLowerCase()));
    const now = new Date().toISOString();
    let createdCount = 0;

    for (const spec of preset.fields) {
      if (existing.length >= MAX_CUSTOM_LEAD_FIELDS) break;
      if (existingKeys.has(spec.key.toLowerCase())) continue;
      existingKeys.add(spec.key.toLowerCase());
      existing.push({
        id: `cf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}_${createdCount}`,
        key: spec.key,
        label: spec.label,
        description: spec.description,
        type: spec.type,
        ...(spec.options ? { options: [...spec.options] } : {}),
        required: spec.required,
        assignedAgentId: 'auto',
        enabled: true,
        order: existing.length + 1,
        autoFillRule: normalizeAutoFillRule(spec.autoFillRule),
        createdAt: now,
      });
      createdCount += 1;
    }

    existing.forEach((f, idx) => {
      f.order = idx + 1;
    });

    const patch: {
      customLeadFields: CustomLeadField[];
      leadCollectionRules?: typeof DEFAULT_LEAD_COLLECTION_GLOBAL_RULES;
    } = { customLeadFields: existing };

    if (body.applyTone !== false) {
      const currentRules = cfg.leadCollectionRules ?? DEFAULT_LEAD_COLLECTION_GLOBAL_RULES;
      patch.leadCollectionRules = {
        ...currentRules,
        tone: preset.recommendedTone,
      };
    }

    updateTenantPlatformConfig(store.activeTenantId, patch);
    res.json({
      presetId: preset.id,
      presetName: preset.name,
      mode,
      createdCount,
      totalCount: existing.length,
      state: buildStatePayload({ isSuperAdmin: Boolean(req.authUser?.isSuperAdmin) }),
    });
  });

  app.post('/api/platform/training', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'training_create', 30, 60_000)) {
      res.status(429).json({ error: 'Muitos cadastros de treino em sequência. Aguarde alguns segundos.' });
      return;
    }
    const validation = validateTrainingQaCreateInput((req.body ?? {}) as Record<string, unknown>);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const updated = addOrUpdateTrainingQa(store.activeTenantId, {
      id: `qa-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      question: validation.value.question,
      suggestedAnswer: validation.value.suggestedAnswer,
      category: validation.value.category,
      confidence: 100,
      status: 'approved',
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({
      platformConfig: updated,
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  app.post('/api/platform/training/bulk', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'training_bulk', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas ações em lote em sequência. Aguarde alguns segundos.' });
      return;
    }
    const validation = validateBulkStudioIds(
      (req.body ?? {}) as Record<string, unknown>,
      new Set<BulkTrainingAction>(['approve', 'dismiss', 'pending', 'delete']),
      'itens de treino',
    );
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const cfg = getTenantPlatformConfig(store.activeTenantId);
    const idSet = new Set(validation.value.ids);
    const nowIso = new Date().toISOString();
    let affectedCount = 0;
    let nextItems = cfg.trainingItems;
    if (validation.value.action === 'delete') {
      nextItems = cfg.trainingItems.filter((item) => !idSet.has(item.id));
      affectedCount = cfg.trainingItems.length - nextItems.length;
    } else {
      const nextStatus =
        validation.value.action === 'approve'
          ? 'approved'
          : validation.value.action === 'dismiss'
            ? 'dismissed'
            : 'pending';
      nextItems = cfg.trainingItems.map((item) => {
        if (!idSet.has(item.id) || item.status === nextStatus) return item;
        affectedCount += 1;
        return { ...item, status: nextStatus, updatedAt: nowIso };
      });
    }
    const updated =
      affectedCount > 0
        ? updateTenantPlatformConfig(store.activeTenantId, { trainingItems: nextItems })
        : cfg;
    res.json({
      affectedCount,
      platformConfig: updated,
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  app.post('/api/platform/training/:id/decision', (req: Request, res: Response) => {
    const { id } = req.params;
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (!isValidTrainingDecisionStatus(body.status)) {
      res.status(400).json({
        error: 'Status inválido. Use approved, dismissed ou pending.',
      });
      return;
    }
    const cfg = getTenantPlatformConfig(store.activeTenantId);
    const existing = cfg.trainingItems.find((item) => item.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Item de treino não encontrado.' });
      return;
    }
    const cleanAnswer = sanitizeStudioText(body.suggestedAnswer, 800);
    const updated = addOrUpdateTrainingQa(store.activeTenantId, {
      ...existing,
      status: body.status,
      enabled: typeof body.enabled === 'boolean' ? body.enabled : existing.enabled,
      suggestedAnswer: cleanAnswer.length >= 3 ? cleanAnswer : existing.suggestedAnswer,
      updatedAt: new Date().toISOString(),
    });
    res.json({
      platformConfig: updated,
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  app.patch('/api/platform/training/:id/toggle', (req: Request, res: Response) => {
    const { id } = req.params;
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (typeof body.enabled !== 'boolean') {
      res.status(400).json({ error: 'Informe o campo booleano enabled.' });
      return;
    }
    const cfg = getTenantPlatformConfig(store.activeTenantId);
    const existing = cfg.trainingItems.find((item) => item.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Item de treino não encontrado.' });
      return;
    }
    const updated = addOrUpdateTrainingQa(store.activeTenantId, {
      ...existing,
      enabled: body.enabled,
      updatedAt: new Date().toISOString(),
    });
    res.json({
      platformConfig: updated,
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  app.get('/api/platform/followup/stage-preview/:leadId', (req: Request, res: Response) => {
    const lead = store.leads.find((l) => l.id === req.params.leadId);
    if (!lead) {
      res.status(404).json({ error: 'Lead não encontrado.' });
      return;
    }
    const activeNiche = getActiveNiche();
    const activeTenant = getActiveTenant();
    const cfg = getTenantPlatformConfig(activeTenant.id);
    const categoryLabel =
      activeNiche.categories.find((c) => c.id === lead.category)?.label ?? lead.category;
    const stageLabel = activeNiche.stageLabels[lead.stage] ?? lead.stage;
    const message = resolveStageFollowUpDraft({
      lead,
      companyName: activeTenant.companyName,
      categoryLabel,
      stageLabel,
      stageRules: cfg.followUp.stageRules,
    });
    res.json({ leadId: lead.id, stage: lead.stage, stageLabel, message });
  });

  app.post('/api/platform/followup/send', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      leadId?: string;
      sessionId?: string;
      message?: string;
      triggerType?: 'manual' | 'stage_auto' | 'bulk';
      force?: boolean;
    };
    const lead = store.leads.find((l) => l.id === body.leadId);
    if (!lead) {
      res.status(404).json({ error: 'Lead não encontrado para follow-up.' });
      return;
    }
    const message = stripControlChars(String(body.message ?? '').trim());
    if (message.length < 3 || message.length > MAX_FOLLOWUP_MESSAGE_LEN) {
      res.status(400).json({
        error: `A mensagem de follow-up deve ter entre 3 e ${MAX_FOLLOWUP_MESSAGE_LEN} caracteres.`,
      });
      return;
    }

    const activeTenant = getActiveTenant();
    const cfg = getTenantPlatformConfig(activeTenant.id);
    const force = Boolean(body.force);

    if (!force && (lead.stage === 'fechado' || isLeadLost(lead))) {
      res.status(409).json({
        error: 'Este lead já está encerrado ou marcado como perdido. Reabra antes de enviar follow-up.',
        code: 'LEAD_CLOSED',
      });
      return;
    }

    if (!force && isWithinQuietHours(cfg.followUp.quietHoursStart, cfg.followUp.quietHoursEnd)) {
      res.status(409).json({
        error: `Horário de silêncio ativo (${cfg.followUp.quietHoursStart} às ${cfg.followUp.quietHoursEnd}). Confirme o envio forçado se desejar disparar mesmo assim.`,
        code: 'QUIET_HOURS',
      });
      return;
    }

    const cooldownMin = cfg.followUp.bulkCooldownMinutes ?? DEFAULT_BULK_COOLDOWN_MIN;
    if (!force) {
      const cd = isLeadOnFollowUpCooldown(lead.id, cfg.followUp.history, cooldownMin);
      if (cd.onCooldown) {
        res.status(409).json({
          error: `Proteção anti-duplicação ativa: este lead já recebeu follow-up recentemente (aguarde ${cd.remainingMinutes} min ou force o envio).`,
          code: 'COOLDOWN_ACTIVE',
        });
        return;
      }
    }

    const quotaGate = evaluateTenantQuotaGate(activeTenant, 'whatsapp_message', store.sessions.length);
    if (!quotaGate.allowed) {
      res.status(quotaGate.httpStatus).json({ error: quotaGate.reason, code: quotaGate.code });
      return;
    }

    const sessionId = String(body.sessionId ?? store.sessions[0]?.id ?? 'sess-1').slice(0, 60);
    const time = getTimeStampShort();
    let delivered = false;
    let errorMessage: string | undefined;

    if (whatsappManager.hasConnectedSession()) {
      try {
        delivered = await whatsappManager.sendText(lead.jid || lead.phone, message);
      } catch (err) {
        errorMessage = err instanceof Error ? err.message : 'Erro ao enviar no WhatsApp';
      }
    }

    lead.messages.push({
      id: `msg-fu-${Date.now()}`,
      sender: 'ia',
      text: message,
      timestamp: time,
      mediaType: 'text',
      whatsappDelivered: delivered,
    });
    lead.lastInteraction = `Hoje, ${time}`;
    lead.lastOperatorReplyAt = new Date().toISOString();
    delete lead.waitingSinceIso;
    appendLeadActivity(lead, {
      action: 'followup_sent',
      summary: errorMessage
        ? `Tentativa de follow-up falhou: ${errorMessage}`
        : `Follow-up enviado (${delivered ? 'entregue no WhatsApp' : 'registrado na conversa'}).`,
      actor: resolveActorName(req),
    });

    const historyItem = recordFollowUpSent(store.activeTenantId, {
      leadId: lead.id,
      leadName: lead.name,
      sessionId,
      message,
      status: errorMessage ? 'error' : 'sent',
      stage: lead.stage,
      triggerType: body.triggerType ?? 'manual',
      ...(errorMessage ? { errorMessage } : {}),
    });

    res.json({
      historyItem,
      whatsappDelivered: delivered,
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  app.post('/api/platform/followup/send-bulk', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'followup_bulk', 6, 60_000)) {
      res.status(429).json({
        error: 'Muitos disparos em lote em sequência. Aguarde um minuto antes de tentar novamente.',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      leadIds?: unknown;
      sessionId?: string;
      messageOverrides?: Record<string, string>;
      useStageTemplate?: boolean;
      force?: boolean;
    };

    if (!Array.isArray(body.leadIds) || body.leadIds.length === 0) {
      res.status(400).json({ error: 'Selecione pelo menos um lead para o disparo de follow-up.' });
      return;
    }

    const uniqueIds = Array.from(
      new Set(
        body.leadIds
          .filter((id): id is string => typeof id === 'string')
          .map((id) => id.trim())
          .filter(Boolean),
      ),
    );
    if (uniqueIds.length === 0 || uniqueIds.length > MAX_BULK_FOLLOWUP_IDS) {
      res.status(400).json({
        error: `Selecione entre 1 e ${MAX_BULK_FOLLOWUP_IDS} leads por lote de follow-up.`,
      });
      return;
    }

    const activeTenant = getActiveTenant();
    const activeNiche = getActiveNiche();
    const cfg = getTenantPlatformConfig(activeTenant.id);
    const force = Boolean(body.force);
    const sessionId = String(body.sessionId ?? store.sessions[0]?.id ?? 'sess-1').slice(0, 60);
    const cooldownMin = cfg.followUp.bulkCooldownMinutes ?? DEFAULT_BULK_COOLDOWN_MIN;

    if (!force && isWithinQuietHours(cfg.followUp.quietHoursStart, cfg.followUp.quietHoursEnd)) {
      res.status(409).json({
        error: `Horário de silêncio ativo (${cfg.followUp.quietHoursStart} às ${cfg.followUp.quietHoursEnd}). Marque "Forçar envio fora do horário" se realmente quiser disparar agora.`,
        code: 'QUIET_HOURS',
      });
      return;
    }

    const quotaGate = evaluateTenantQuotaGate(activeTenant, 'whatsapp_message', store.sessions.length);
    if (!quotaGate.allowed) {
      res.status(quotaGate.httpStatus).json({ error: quotaGate.reason, code: quotaGate.code });
      return;
    }

    const overrides =
      body.messageOverrides && typeof body.messageOverrides === 'object'
        ? body.messageOverrides
        : {};
    const actor = resolveActorName(req);

    const results: Array<{
      leadId: string;
      leadName: string;
      status: 'sent' | 'skipped' | 'error';
      reason?: string;
      whatsappDelivered?: boolean;
    }> = [];
    let sentCount = 0;
    let skippedCount = 0;
    let errorCount = 0;

    for (const leadId of uniqueIds) {
      const lead = store.leads.find((l) => l.id === leadId);
      if (!lead) {
        skippedCount += 1;
        results.push({ leadId, leadName: leadId, status: 'skipped', reason: 'Lead não encontrado.' });
        continue;
      }
      if (!force && (lead.stage === 'fechado' || isLeadLost(lead))) {
        skippedCount += 1;
        results.push({ leadId, leadName: lead.name, status: 'skipped', reason: 'Lead encerrado/perdido.' });
        continue;
      }
      if (!force) {
        const cd = isLeadOnFollowUpCooldown(lead.id, cfg.followUp.history, cooldownMin);
        if (cd.onCooldown) {
          skippedCount += 1;
          results.push({
            leadId,
            leadName: lead.name,
            status: 'skipped',
            reason: `Cooldown ativo (${cd.remainingMinutes} min restantes).`,
          });
          continue;
        }
      }

      const categoryLabel =
        activeNiche.categories.find((c) => c.id === lead.category)?.label ?? lead.category;
      const stageLabel = activeNiche.stageLabels[lead.stage] ?? lead.stage;
      const rawOverride = typeof overrides[leadId] === 'string' ? overrides[leadId] : '';
      const message = stripControlChars(
        (rawOverride.trim() ||
          resolveStageFollowUpDraft({
            lead,
            companyName: activeTenant.companyName,
            categoryLabel,
            stageLabel,
            stageRules: cfg.followUp.stageRules,
          })).trim(),
      ).slice(0, MAX_FOLLOWUP_MESSAGE_LEN);

      if (message.length < 3) {
        skippedCount += 1;
        results.push({ leadId, leadName: lead.name, status: 'skipped', reason: 'Mensagem muito curta.' });
        continue;
      }

      let delivered = false;
      let errorMessage: string | undefined;
      if (whatsappManager.hasConnectedSession()) {
        try {
          delivered = await whatsappManager.sendText(lead.jid || lead.phone, message);
        } catch (err) {
          errorMessage = err instanceof Error ? err.message : 'Erro ao enviar no WhatsApp';
        }
      }

      const time = getTimeStampShort();
      lead.messages.push({
        id: `msg-fub-${Date.now()}-${sentCount + errorCount}`,
        sender: 'ia',
        text: message,
        timestamp: time,
        mediaType: 'text',
        whatsappDelivered: delivered,
      });
      lead.lastInteraction = `Hoje, ${time}`;
      lead.lastOperatorReplyAt = new Date().toISOString();
      delete lead.waitingSinceIso;
      appendLeadActivity(lead, {
        action: 'followup_sent',
        summary: errorMessage
          ? `Follow-up em lote falhou: ${errorMessage}`
          : `Follow-up enviado em lote (${delivered ? 'entregue' : 'registrado'}).`,
        actor,
      });

      recordFollowUpSent(store.activeTenantId, {
        leadId: lead.id,
        leadName: lead.name,
        sessionId,
        message,
        status: errorMessage ? 'error' : 'sent',
        stage: lead.stage,
        triggerType: body.useStageTemplate ? 'stage_auto' : 'bulk',
        ...(errorMessage ? { errorMessage } : {}),
      });

      if (errorMessage) {
        errorCount += 1;
        results.push({ leadId, leadName: lead.name, status: 'error', reason: errorMessage });
      } else {
        sentCount += 1;
        results.push({ leadId, leadName: lead.name, status: 'sent', whatsappDelivered: delivered });
      }
    }

    res.json({
      sentCount,
      skippedCount,
      errorCount,
      results,
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  app.post('/api/platform/agent/test', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'agent_sandbox_test', 30, 60_000)) {
      res.status(429).json({ error: 'Muitos testes de agente em sequência. Aguarde alguns segundos.' });
      return;
    }
    const validation = validateAgentSandboxInput((req.body ?? {}) as Record<string, unknown>);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const activeTenant = getActiveTenant();
    const cfg = getTenantPlatformConfig(activeTenant.id);
    const result = simulateAgentSandboxReply({
      message: validation.value.message,
      systemPrompt:
        cfg.aiRuntime.systemPromptEnabled === false
          ? ''
          : (validation.value.systemPrompt ?? store.settings.systemPrompt),
      companyName: activeTenant.companyName,
      team: cfg.agentTeam,
      funnel: cfg.customFunnel,
      handoff: cfg.handoff,
      trainingItems: cfg.trainingItems,
      separateLinksFromAudio: cfg.aiRuntime.separateLinksFromAudio,
      timezone: cfg.aiRuntime.timezone || 'America/Sao_Paulo',
    });
    res.json(result);
  });

  app.post('/api/platform/team/auto-generate', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'team_auto_generate', 10, 60_000)) {
      res.status(429).json({ error: 'Muitas recriações de equipe em sequência. Aguarde alguns segundos.' });
      return;
    }
    const activeTenant = getActiveTenant();
    const activeNiche = getActiveNiche();
    const generatedTeam = buildDefaultAgentTeamForNiche(activeNiche, activeTenant.companyName);
    const updated = updateTenantPlatformConfig(activeTenant.id, { agentTeam: generatedTeam });
    res.json({
      platformConfig: updated,
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  app.post('/api/platform/calendar/events', (req: Request, res: Response) => {
    const body = req.body as Partial<CalendarMeetingRecord>;
    const customerName = String(body.customerName ?? '').trim();
    const customerPhone = String(body.customerPhone ?? '').trim();
    const dateIso = String(body.dateIso ?? '').trim();
    const timeSlot = String(body.timeSlot ?? '').trim();
    if (customerName.length < 2 || customerPhone.length < 8 || !dateIso || !timeSlot) {
      res.status(400).json({ error: 'Informe nome, WhatsApp, data e horário da reunião.' });
      return;
    }
    const safeLink = validateSafeHttpsUrl(
      String(body.meetingLink ?? ''),
      'https://meet.google.com/zap-reuniao',
    );
    const cfg = getTenantPlatformConfig(store.activeTenantId);
    const created = upsertTenantCalendarEvent(store.activeTenantId, {
      id: `cal-${Date.now()}`,
      leadId: body.leadId,
      customerName: customerName.slice(0, 80),
      customerPhone: customerPhone.slice(0, 30),
      customerEmail: body.customerEmail?.trim().slice(0, 120),
      title: String(body.title ?? cfg.calendar.customEventTitle).trim().slice(0, 120),
      dateIso,
      timeSlot,
      meetingLink: safeLink,
      status: 'agendada',
    });
    res.status(201).json({
      event: created,
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  app.post('/api/platform/calendar/events/:id/remind', async (req: Request, res: Response) => {
    const cfg = getTenantPlatformConfig(store.activeTenantId);
    const evt = cfg.calendar.events.find((e) => e.id === req.params.id);
    if (!evt) {
      res.status(404).json({ error: 'Reunião não encontrada na agenda.' });
      return;
    }
    const reminderText = `Olá ${evt.customerName}! Lembrete da sua reunião "${evt.title}" hoje às ${evt.timeSlot}. Link da chamada: ${evt.meetingLink}`;
    let delivered = false;
    if (whatsappManager.hasConnectedSession()) {
      delivered = await whatsappManager.sendText(evt.customerPhone, reminderText).catch(() => false);
    }
    const updatedEvt = upsertTenantCalendarEvent(store.activeTenantId, {
      ...evt,
      status: 'lembrete_enviado',
      reminderSentAt: new Date().toISOString(),
    });
    res.json({
      event: updatedEvt,
      reminderText,
      whatsappDelivered: delivered,
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  async function executeBroadcastCampaignDispatch(
    tenantId: string,
    campaign: BroadcastCampaign,
    actorName = 'Sistema',
  ): Promise<BroadcastCampaign> {
    const activeNiche = getActiveNiche();
    const activeTenant = getActiveTenant();
    const targetLeads = filterEligibleCampaignLeads(store.leads, {
      targetStages: campaign.targetStages,
      targetCategories: campaign.targetCategories,
      onlyActiveAiLeads: campaign.onlyActiveAiLeads,
    });

    const recipientLogs: BroadcastRecipientLog[] = [];
    let sentCount = 0;
    let deliveredCount = 0;
    const nowIso = new Date().toISOString();
    const timeShort = getTimeStampShort();
    const whatsappOnline = whatsappManager.hasConnectedSession();

    // Mark campaign as enviando while transmitting so concurrent triggers cannot double-send
    upsertTenantBroadcastCampaign(tenantId, {
      ...campaign,
      status: 'enviando',
      totalTargeted: targetLeads.length,
    });

    for (const lead of targetLeads) {
      const renderedMessage = renderCampaignMessageForLead(campaign.messageTemplate, lead, {
        companyName: activeTenant.companyName,
        niche: activeNiche,
      });

      let delivered = false;
      if (whatsappOnline) {
        const targetJid = lead.jid || phoneToWhatsAppJid(lead.phone);
        delivered = await whatsappManager.sendText(targetJid, renderedMessage).catch(() => false);
      }

      lead.messages.push({
        id: `msg-camp-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        sender: 'corretor',
        text: renderedMessage,
        timestamp: timeShort,
        mediaType: 'text',
        authorName: `Campanha: ${campaign.name}`,
        whatsappDelivered: delivered,
      });
      lead.lastInteraction = `Hoje, ${timeShort}`;
      appendLeadActivity(lead, {
        action: 'followup_sent',
        summary: `Campanha "${campaign.name}" enviada (${delivered ? 'entregue' : 'registrada'}).`,
        actor: actorName,
      });

      sentCount += 1;
      if (delivered) {
        deliveredCount += 1;
      }

      recipientLogs.push({
        leadId: lead.id,
        leadName: lead.name,
        leadPhone: lead.phone,
        stage: lead.stage,
        renderedMessage,
        status: 'sent',
        whatsappDelivered: delivered,
        sentAt: nowIso,
      });
    }

    if (sentCount > 0) {
      recordTenantTelemetry(
        tenantId,
        'message_text',
        `Campanha "${campaign.name}" transmitida para ${sentCount} lead(s) do funil`,
        { messagesText: sentCount },
      );
    }

    const completed: BroadcastCampaign = {
      ...campaign,
      status: 'concluida',
      dispatchedAt: nowIso,
      totalTargeted: targetLeads.length,
      sentCount,
      deliveredCount,
      recipientLogs,
    };

    return upsertTenantBroadcastCampaign(tenantId, completed);
  }

  app.post('/api/platform/campaigns', async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const check = validateBroadcastCampaignInput(body);
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }

    const { normalized } = check;
    const matchedLeads = filterEligibleCampaignLeads(store.leads, {
      targetStages: normalized.targetStages,
      targetCategories: normalized.targetCategories,
      onlyActiveAiLeads: normalized.onlyActiveAiLeads,
    });

    if (Boolean(body.dispatchNow) && !checkOpsRateLimit(req, 'campaign_dispatch', 8, 60_000)) {
      res.status(429).json({
        error: 'Muitos disparos de campanha em sequência. Aguarde um minuto antes de tentar novamente.',
      });
      return;
    }

    const created: BroadcastCampaign = {
      id: `camp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: normalized.name,
      targetStages: normalized.targetStages,
      targetCategories: normalized.targetCategories,
      onlyActiveAiLeads: normalized.onlyActiveAiLeads,
      sessionId: normalized.sessionId,
      messageTemplate: normalized.messageTemplate,
      scheduledDateIso: normalized.scheduledDateIso,
      scheduledTimeSlot: normalized.scheduledTimeSlot,
      scheduledAtIso: normalized.scheduledAtIso,
      timezone: normalized.timezone,
      throttleDelaySec: normalized.throttleDelaySec,
      status: 'agendada',
      createdAt: new Date().toISOString(),
      totalTargeted: matchedLeads.length,
      sentCount: 0,
      deliveredCount: 0,
      recipientLogs: [],
    };

    let finalCampaign = upsertTenantBroadcastCampaign(store.activeTenantId, created);
    if (Boolean(body.dispatchNow)) {
      const cfg = getTenantPlatformConfig(store.activeTenantId);
      const guard = evaluateBroadcastDispatchGuard({
        campaignStatus: finalCampaign.status,
        quietHoursStart: cfg.followUp.quietHoursStart,
        quietHoursEnd: cfg.followUp.quietHoursEnd,
        force: Boolean(body.force),
      });
      if (!guard.allowed) {
        res.status(guard.status).json({ error: guard.error, code: guard.code, campaign: finalCampaign });
        return;
      }
      const quotaGate = evaluateTenantQuotaGate(getActiveTenant(), 'whatsapp_message', store.sessions.length);
      if (!quotaGate.allowed) {
        res.status(quotaGate.httpStatus).json({ error: quotaGate.reason, code: quotaGate.code, campaign: finalCampaign });
        return;
      }
      finalCampaign = await executeBroadcastCampaignDispatch(
        store.activeTenantId,
        finalCampaign,
        resolveActorName(req),
      );
    }

    res.status(201).json({
      campaign: finalCampaign,
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  app.patch('/api/platform/campaigns/:id', (req: Request, res: Response) => {
    const cfg = getTenantPlatformConfig(store.activeTenantId);
    const list = cfg.broadcastCampaigns ?? [];
    const existing = list.find((c) => c.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Campanha de transmissão não encontrada.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const mergedInput = {
      name: body.name ?? existing.name,
      targetStages: body.targetStages ?? existing.targetStages,
      targetCategories: body.targetCategories ?? existing.targetCategories,
      onlyActiveAiLeads: body.onlyActiveAiLeads ?? existing.onlyActiveAiLeads,
      sessionId: body.sessionId ?? existing.sessionId,
      messageTemplate: body.messageTemplate ?? existing.messageTemplate,
      scheduledDateIso: body.scheduledDateIso ?? existing.scheduledDateIso,
      scheduledTimeSlot: body.scheduledTimeSlot ?? existing.scheduledTimeSlot,
      timezone: body.timezone ?? existing.timezone,
      throttleDelaySec: body.throttleDelaySec ?? existing.throttleDelaySec,
    };

    const check = validateBroadcastCampaignInput(mergedInput);
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }

    const allowedStatuses: BroadcastCampaignStatus[] = [
      'agendada',
      'enviando',
      'concluida',
      'pausada',
      'cancelada',
    ];
    if (body.status !== undefined) {
      if (typeof body.status !== 'string' || !(allowedStatuses as string[]).includes(body.status)) {
        res.status(400).json({
          error: 'Status de campanha inválido. Use agendada, pausada, cancelada, enviando ou concluida.',
        });
        return;
      }
    }
    const nextStatus =
      body.status !== undefined
        ? (body.status as BroadcastCampaignStatus)
        : existing.status;

    const matchedLeads = filterEligibleCampaignLeads(store.leads, {
      targetStages: check.normalized.targetStages,
      targetCategories: check.normalized.targetCategories,
      onlyActiveAiLeads: check.normalized.onlyActiveAiLeads,
    });

    const updated = upsertTenantBroadcastCampaign(store.activeTenantId, {
      ...existing,
      ...check.normalized,
      status: nextStatus,
      totalTargeted: matchedLeads.length,
    });

    res.json({
      campaign: updated,
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  app.post('/api/platform/campaigns/:id/dispatch', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'campaign_dispatch', 8, 60_000)) {
      res.status(429).json({
        error: 'Muitos disparos de campanha em sequência. Aguarde um minuto antes de tentar novamente.',
      });
      return;
    }
    const cfg = getTenantPlatformConfig(store.activeTenantId);
    const list = cfg.broadcastCampaigns ?? [];
    const existing = list.find((c) => c.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Campanha de transmissão não encontrada.' });
      return;
    }
    if (existing.status === 'cancelada') {
      res.status(409).json({
        error: 'Esta campanha foi cancelada. Reative ou reagende antes de disparar.',
        code: 'CANCELED',
      });
      return;
    }
    const force = Boolean((req.body as { force?: boolean } | undefined)?.force);
    const guard = evaluateBroadcastDispatchGuard({
      campaignStatus: existing.status,
      quietHoursStart: cfg.followUp.quietHoursStart,
      quietHoursEnd: cfg.followUp.quietHoursEnd,
      force,
    });
    if (!guard.allowed) {
      res.status(guard.status).json({ error: guard.error, code: guard.code });
      return;
    }
    const quotaGate = evaluateTenantQuotaGate(getActiveTenant(), 'whatsapp_message', store.sessions.length);
    if (!quotaGate.allowed) {
      res.status(quotaGate.httpStatus).json({ error: quotaGate.reason, code: quotaGate.code });
      return;
    }

    const dispatched = await executeBroadcastCampaignDispatch(
      store.activeTenantId,
      existing,
      resolveActorName(req),
    );
    res.json({
      campaign: dispatched,
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  app.delete('/api/platform/campaigns/:id', (req: Request, res: Response) => {
    const deleted = deleteTenantBroadcastCampaign(store.activeTenantId, String(req.params.id));
    if (!deleted) {
      res.status(404).json({ error: 'Campanha de transmissão não encontrada.' });
      return;
    }
    res.json({
      deleted: true,
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  // Background check every 30s for scheduled campaigns that reached their scheduled date & time
  const campaignTimer = setInterval(() => {
    const cfg = getTenantPlatformConfig(store.activeTenantId);
    const due = (cfg.broadcastCampaigns ?? []).filter((c) => isCampaignDueForDispatch(c));
    for (const camp of due) {
      void executeBroadcastCampaignDispatch(store.activeTenantId, camp);
    }
  }, 30_000);
  campaignTimer.unref();

  app.post('/api/platform/mcp/rotate-token', (req: Request, res: Response) => {
    const result = rotateTenantMcpToken(store.activeTenantId);
    res.json({
      token: result.token,
      platformConfig: result.config,
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  const externalStockVaultKey = (tenantId: string) => `tenant:${tenantId}:external_stock_token`;

  const getOrInitExternalStock = (tenantId: string): ExternalStockConnectorConfig => {
    const cfg = getTenantPlatformConfig(tenantId);
    if (cfg.externalStock) return cfg.externalStock;
    const activeTenant = getActiveTenant();
    return createDefaultExternalStockConfig(activeTenant.companyName);
  };

  app.put('/api/integrations/external-stock/config', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'external_stock_config', 25, 60_000)) {
      res.status(429).json({ error: 'Muitas alterações no conector de estoque. Aguarde um instante.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const validation = validateExternalStockConfig({
      enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
      providerType: typeof body.providerType === 'string' ? body.providerType : undefined,
      apiUrl: typeof body.apiUrl === 'string' ? body.apiUrl : undefined,
      storefrontUrl: typeof body.storefrontUrl === 'string' ? body.storefrontUrl : undefined,
      enableAxiosStorefrontFallback:
        typeof body.enableAxiosStorefrontFallback === 'boolean'
          ? body.enableAxiosStorefrontFallback
          : undefined,
      method: typeof body.method === 'string' ? body.method : undefined,
      authType: typeof body.authType === 'string' ? body.authType : undefined,
      authHeaderName: typeof body.authHeaderName === 'string' ? body.authHeaderName : undefined,
      timeoutMs: typeof body.timeoutMs === 'number' ? body.timeoutMs : Number(body.timeoutMs),
      cacheTtlSec: typeof body.cacheTtlSec === 'number' ? body.cacheTtlSec : Number(body.cacheTtlSec),
      allowSimilars: typeof body.allowSimilars === 'boolean' ? body.allowSimilars : undefined,
      allowBackorder: typeof body.allowBackorder === 'boolean' ? body.allowBackorder : undefined,
      managerApprovalThresholdBRL:
        typeof body.managerApprovalThresholdBRL === 'number'
          ? body.managerApprovalThresholdBRL
          : Number(body.managerApprovalThresholdBRL),
      supplierName: typeof body.supplierName === 'string' ? body.supplierName : undefined,
      supplierWebhookUrl:
        typeof body.supplierWebhookUrl === 'string' ? body.supplierWebhookUrl : undefined,
    });

    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const tenantId = store.activeTenantId;
    const current = getOrInitExternalStock(tenantId);
    const vaultKey = externalStockVaultKey(tenantId);
    const rawToken = typeof body.authToken === 'string' ? body.authToken.trim() : '';
    const clearToken = Boolean(body.clearAuthToken);

    let authTokenMasked = current.authTokenMasked;
    let hasAuthToken = current.hasAuthToken;

    if (clearToken || validation.data.authType === 'none') {
      deleteTenantKeySecret(vaultKey);
      authTokenMasked = '';
      hasAuthToken = false;
    } else if (rawToken.length > 0) {
      if (rawToken.length > 512) {
        res.status(400).json({ error: 'Token da API excede o limite de 512 caracteres.' });
        return;
      }
      storeTenantKeySecret(vaultKey, rawToken);
      authTokenMasked = maskSecretToken(rawToken);
      hasAuthToken = true;
    }

    let nextSuppliers = current.suppliers;
    if (body.suppliers !== undefined) {
      const supCheck = sanitizeSuppliersList(body.suppliers);
      if (!supCheck.valid) {
        res.status(400).json({ error: supCheck.error });
        return;
      }
      nextSuppliers = supCheck.data;
    }

    const nextExternalStock: ExternalStockConnectorConfig = {
      ...current,
      ...validation.data,
      suppliers: nextSuppliers,
      authTokenMasked,
      hasAuthToken,
    };

    const updated = updateTenantPlatformConfig(tenantId, { externalStock: nextExternalStock });
    res.json({
      externalStock: updated.externalStock,
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  app.post('/api/integrations/external-stock/scan-storefront', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'external_stock_scan', 12, 60_000)) {
      res.status(429).json({ error: 'Muitas varreduras de loja em pouco tempo. Aguarde alguns segundos.' });
      return;
    }
    const body = (req.body ?? {}) as { storefrontUrl?: string; query?: string };
    const tenantId = store.activeTenantId;
    const cfg = getOrInitExternalStock(tenantId);
    const candidateUrl = String(body.storefrontUrl ?? cfg.storefrontUrl ?? '').trim();

    if (!candidateUrl) {
      res.status(400).json({
        error: 'Informe o link HTTPS da loja virtual para executar a varredura via Axios.',
      });
      return;
    }

    const urlCheck = validateExternalStockConfig({
      ...cfg,
      storefrontUrl: candidateUrl,
    });
    if (!urlCheck.valid) {
      res.status(400).json({ error: urlCheck.error });
      return;
    }

    try {
      const scan = await scanStorefrontWithAxios({
        storefrontUrl: urlCheck.data.storefrontUrl,
        query: typeof body.query === 'string' ? body.query.trim().slice(0, 120) : undefined,
        timeoutMs: cfg.timeoutMs,
        cacheTtlSec: cfg.cacheTtlSec,
        bypassCache: true,
      });

      const nowIso = new Date().toISOString();
      const updated = updateTenantPlatformConfig(tenantId, {
        externalStock: {
          ...cfg,
          storefrontUrl: urlCheck.data.storefrontUrl,
          lastStorefrontScanAt: nowIso,
          lastStorefrontScanCount: scan.items.length,
          lastStorefrontScanMethod: scan.methodUsed,
          storefrontScannedItems: scan.items.slice(0, 40),
          lastTestedAt: nowIso,
          lastTestOk: scan.items.length > 0,
          lastTestMessage:
            scan.items.length > 0
              ? `Varredura Axios concluída: ${scan.items.length} produto(s) extraído(s) (${scan.methodUsed} · ${scan.latencyMs}ms).`
              : scan.warning || 'Loja acessada via Axios sem produtos estruturados.',
        },
      });

      res.json({
        items: scan.items,
        methodUsed: scan.methodUsed,
        latencyMs: scan.latencyMs,
        finalUrl: scan.finalUrl,
        warning: scan.warning,
        externalStock: updated.externalStock,
        state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Não foi possível varrer a loja virtual via Axios.';
      updateTenantPlatformConfig(tenantId, {
        externalStock: {
          ...cfg,
          lastTestedAt: new Date().toISOString(),
          lastTestOk: false,
          lastTestMessage: `Varredura Axios falhou: ${message}`,
        },
      });
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/integrations/external-stock/lookup', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'external_stock_lookup', 45, 60_000)) {
      res.status(429).json({ error: 'Limite de consultas de estoque atingido. Tente novamente em instantes.' });
      return;
    }
    const body = (req.body ?? {}) as {
      query?: string;
      quantity?: number;
      mode?: 'auto' | 'live' | 'storefront_axios' | 'catalog_fallback';
      storefrontUrl?: string;
    };
    const query = String(body.query ?? '').trim();
    if (query.length < 2 || query.length > 160) {
      res.status(400).json({
        error: 'Informe o SKU ou nome do produto (entre 2 e 160 caracteres) para consultar o estoque.',
      });
      return;
    }

    const quantity = Math.max(1, Math.min(999, Math.floor(Number(body.quantity ?? 1) || 1)));
    const tenantId = store.activeTenantId;
    const cfg = getOrInitExternalStock(tenantId);
    const tenantCatalog = getTenantCatalogItems(tenantId);
    const requestedMode = body.mode ?? 'auto';
    const storefrontUrlCandidate = String(body.storefrontUrl ?? cfg.storefrontUrl ?? '').trim();

    let restWarning: string | undefined;

    // 1) Primary source: Live REST Stock API via Axios
    const shouldTryRestApi =
      requestedMode !== 'catalog_fallback' &&
      requestedMode !== 'storefront_axios' &&
      Boolean(cfg.apiUrl.trim());

    if (shouldTryRestApi) {
      try {
        const storedSecret = getTenantKeySecret(externalStockVaultKey(tenantId));
        const liveRes = await queryExternalStockViaAxios({
          config: cfg,
          storedSecret: storedSecret || undefined,
          query,
          quantity,
        });

        const result = normalizeExternalStockLookupResponse({
          rawPayload: liveRes.payload,
          query,
          quantity,
          latencyMs: liveRes.latencyMs,
          rawStatusCode: liveRes.status,
          config: cfg,
        });

        updateTenantPlatformConfig(tenantId, {
          externalStock: {
            ...cfg,
            lastTestedAt: new Date().toISOString(),
            lastTestOk: true,
            lastTestMessage: `API REST (Axios) OK (${liveRes.latencyMs}ms · HTTP ${liveRes.status}).`,
          },
        });

        res.json({
          result,
          state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
        });
        return;
      } catch (err) {
        const errMessage =
          err instanceof Error ? err.message : 'Falha ao consultar a API REST de estoque externo.';
        restWarning = `API REST indisponível (${errMessage}).`;
      }
    }

    // 2) Secondary automatic fallback: Virtual Storefront Scan via Axios (no API needed!)
    const shouldTryStorefrontAxios =
      requestedMode !== 'catalog_fallback' &&
      Boolean(storefrontUrlCandidate) &&
      (requestedMode === 'storefront_axios' || cfg.enableAxiosStorefrontFallback !== false);

    if (shouldTryStorefrontAxios) {
      const urlCheck = validateExternalStockConfig({
        ...cfg,
        storefrontUrl: storefrontUrlCandidate,
      });
      if (urlCheck.valid && urlCheck.data.storefrontUrl) {
        try {
          const scan = await scanStorefrontWithAxios({
            storefrontUrl: urlCheck.data.storefrontUrl,
            query,
            timeoutMs: cfg.timeoutMs,
            cacheTtlSec: cfg.cacheTtlSec,
          });

          const itemsToUse =
            scan.items.length > 0 ? scan.items : (cfg.storefrontScannedItems ?? []);

          if (itemsToUse.length > 0) {
            const combinedWarning = [
              restWarning ? `${restWarning} Acionada varredura automática da loja via Axios.` : '',
              scan.items.length === 0
                ? 'Usando snapshot recente da loja virtual (página atual sem marcação de produtos).'
                : '',
            ]
              .filter(Boolean)
              .join(' ');

            const result = matchStorefrontCatalogQuery({
              scannedItems: itemsToUse,
              query,
              quantity,
              latencyMs: scan.latencyMs,
              storefrontUrl: scan.finalUrl,
              scanMethod: scan.methodUsed,
              tenantCatalog,
              config: cfg,
              warning: combinedWarning || undefined,
            });

            const nowIso = new Date().toISOString();
            updateTenantPlatformConfig(tenantId, {
              externalStock: {
                ...cfg,
                storefrontUrl: urlCheck.data.storefrontUrl,
                lastStorefrontScanAt: nowIso,
                lastStorefrontScanCount: itemsToUse.length,
                lastStorefrontScanMethod: scan.methodUsed,
                storefrontScannedItems: itemsToUse.slice(0, 40),
                lastTestedAt: nowIso,
                lastTestOk: true,
                lastTestMessage: `Varredura Axios na loja OK (${scan.latencyMs}ms · ${itemsToUse.length} item(ns) · ${scan.methodUsed}).`,
              },
            });

            res.json({
              result,
              state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
            });
            return;
          }

          restWarning = [
            restWarning,
            scan.warning || 'Varredura Axios não encontrou produtos estruturados na loja virtual.',
          ]
            .filter(Boolean)
            .join(' ');
        } catch (err) {
          const scanErr =
            err instanceof Error ? err.message : 'Falha ao acessar a loja virtual via Axios.';
          restWarning = [restWarning, `Varredura Axios da loja falhou (${scanErr}).`]
            .filter(Boolean)
            .join(' ');
        }
      }
    }

    // 3) Tertiary fallback: Local / homologated catalog + similars + supplier backorder engine
    const fallbackWarning = restWarning
      ? `${restWarning} Resultado exibido via catálogo local/homologado.`
      : undefined;

    const result = lookupLocalCatalogWithFallback({
      query,
      quantity,
      tenantCatalog,
      config: cfg,
      warning: fallbackWarning,
    });

    updateTenantPlatformConfig(tenantId, {
      externalStock: {
        ...cfg,
        lastTestedAt: new Date().toISOString(),
        lastTestOk: !restWarning,
        lastTestMessage: restWarning
          ? restWarning
          : `Consulta em tempo real concluída (${result.latencyMs}ms · catálogo + fornecedores).`,
      },
    });
    res.json({
      result,
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  app.post('/api/integrations/external-stock/backorders', async (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'external_stock_backorder_create', 25, 60_000)) {
      res.status(429).json({ error: 'Muitas cotações abertas em sequência. Aguarde um instante.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const sku = String(body.sku ?? '').trim().slice(0, 60);
    const productName = String(body.productName ?? '').trim().slice(0, 140);
    const customerName = String(body.customerName ?? 'Cliente WhatsApp').trim().slice(0, 80);
    const customerPhone = String(body.customerPhone ?? '').replace(/\D+/g, '').slice(0, 20);
    const quantity = Math.max(1, Math.min(999, Math.floor(Number(body.quantity ?? 1) || 1)));
    const estimatedUnitPriceBRL = Math.max(
      1,
      Math.min(500_000, Number(body.estimatedUnitPriceBRL ?? 199.9) || 199.9),
    );
    const supplierEtaDays = Math.max(
      1,
      Math.min(60, Math.floor(Number(body.supplierEtaDays ?? 4) || 4)),
    );

    if (!sku || !productName) {
      res.status(400).json({ error: 'Informe SKU e nome do produto para abrir cotação sob encomenda.' });
      return;
    }

    const tenantId = store.activeTenantId;
    const cfg = getOrInitExternalStock(tenantId);
    const activeTenant = getActiveTenant();
    const requestedSupplierId =
      typeof body.supplierId === 'string' ? body.supplierId.trim() : '';
    const matchedSupplier = requestedSupplierId
      ? (cfg.suppliers ?? []).find((s) => s.id === requestedSupplierId && s.active)
      : undefined;

    const supplierName =
      matchedSupplier?.name ||
      String(body.supplierName ?? cfg.supplierName).trim().slice(0, 80) ||
      cfg.supplierName;
    const effectiveEtaDays = matchedSupplier?.etaDays ?? supplierEtaDays;
    const effectiveWebhookUrl = matchedSupplier?.webhookUrl || cfg.supplierWebhookUrl;
    const total = estimatedUnitPriceBRL * quantity;
    const requiresManagerApproval = total >= cfg.managerApprovalThresholdBRL;
    const now = new Date().toISOString();

    const baseRequest = {
      id: `bo-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      sku,
      productName,
      customerName: customerName || 'Cliente WhatsApp',
      customerPhone: customerPhone || '5511999990000',
      quantity,
      estimatedUnitPriceBRL: Number(estimatedUnitPriceBRL.toFixed(2)),
      supplierName,
      supplierEtaDays: effectiveEtaDays,
      requiresManagerApproval,
      supplierApproved: false,
      managerApproved: false,
      status: 'aguardando_fornecedor' as const,
      createdAt: now,
      updatedAt: now,
    };

    const created: BackorderApprovalRequest = {
      ...baseRequest,
      whatsappReplyPreview: buildBackorderWhatsAppMessage(baseRequest),
    };

    const nextList = [created, ...cfg.backorderRequests].slice(0, 40);
    const updated = updateTenantPlatformConfig(tenantId, {
      externalStock: { ...cfg, backorderRequests: nextList },
    });

    const webhookDelivery = effectiveWebhookUrl
      ? await dispatchSupplierBackorderWebhookViaAxios({
          webhookUrl: effectiveWebhookUrl,
          backorder: created,
          companyName: activeTenant.companyName,
          timeoutMs: cfg.timeoutMs,
        })
      : undefined;

    res.status(201).json({
      backorder: created,
      webhookDelivery,
      externalStock: updated.externalStock,
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  app.post('/api/integrations/external-stock/backorders/bulk', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'external_stock_backorder_bulk', 20, 60_000)) {
      res.status(429).json({ error: 'Muitas ações em lote em sequência. Aguarde um instante.' });
      return;
    }
    const validation = validateBulkBackorderAction((req.body ?? {}) as Record<string, unknown>);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const { ids, action, managerNote } = validation.value;
    const idSet = new Set(ids);
    const tenantId = store.activeTenantId;
    const cfg = getOrInitExternalStock(tenantId);

    let affectedCount = 0;
    let nextList: BackorderApprovalRequest[];

    if (action === 'delete') {
      nextList = cfg.backorderRequests.filter((item) => {
        if (idSet.has(item.id)) {
          affectedCount += 1;
          return false;
        }
        return true;
      });
    } else {
      nextList = cfg.backorderRequests.map((item) => {
        if (!idSet.has(item.id)) return item;
        affectedCount += 1;
        return applyBackorderDecision(item, action as BackorderDecisionAction, {
          managerNote,
        });
      });
    }

    if (affectedCount === 0) {
      res.status(404).json({ error: 'Nenhuma solicitação sob encomenda correspondente foi encontrada.' });
      return;
    }

    const updated = updateTenantPlatformConfig(tenantId, {
      externalStock: { ...cfg, backorderRequests: nextList },
    });

    res.json({
      affectedCount,
      action,
      externalStock: updated.externalStock,
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  app.patch('/api/integrations/external-stock/backorders/:id', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'external_stock_backorder_patch', 40, 60_000)) {
      res.status(429).json({ error: 'Muitas atualizações de cotação. Aguarde um instante.' });
      return;
    }
    const { id } = req.params;
    const body = (req.body ?? {}) as {
      action?: string;
      supplierQuoteBRL?: number;
      supplierEtaDays?: number;
      managerNote?: string;
    };

    const allowedActions: BackorderDecisionAction[] = [
      'approve_supplier',
      'approve_manager',
      'reject',
      'mark_notified',
    ];
    if (!body.action || !(allowedActions as string[]).includes(body.action)) {
      res.status(400).json({ error: 'Ação inválida para solicitação sob encomenda.' });
      return;
    }

    const tenantId = store.activeTenantId;
    const cfg = getOrInitExternalStock(tenantId);
    const existing = cfg.backorderRequests.find((item) => item.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Solicitação sob encomenda não encontrada.' });
      return;
    }

    const updatedItem = applyBackorderDecision(
      existing,
      body.action as BackorderDecisionAction,
      {
        supplierQuoteBRL:
          typeof body.supplierQuoteBRL === 'number' ? body.supplierQuoteBRL : undefined,
        supplierEtaDays:
          typeof body.supplierEtaDays === 'number' ? body.supplierEtaDays : undefined,
        managerNote: typeof body.managerNote === 'string' ? body.managerNote : undefined,
      },
    );

    const nextList = cfg.backorderRequests.map((item) =>
      item.id === id ? updatedItem : item,
    );
    const updated = updateTenantPlatformConfig(tenantId, {
      externalStock: { ...cfg, backorderRequests: nextList },
    });

    res.json({
      backorder: updatedItem,
      externalStock: updated.externalStock,
      state: buildStatePayload({ isSuperAdmin: req.authUser?.isSuperAdmin }),
    });
  });

  app.post('/api/mcp/rpc', (req: Request, res: Response) => {
    if (!checkOpsRateLimit(req, 'mcp_rpc', 90, 60_000)) {
      res.status(429).json({ error: 'Limite de chamadas MCP excedido. Aguarde um instante.' });
      return;
    }
    const cfg = getTenantPlatformConfig(store.activeTenantId);
    if (!cfg.mcp.enabled) {
      res.status(403).json({ error: 'Integração Claude MCP está desativada para este tenant.' });
      return;
    }
    const authHeader = String(req.header('authorization') ?? '');
    const suppliedToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const expectedToken = getTenantMcpSecret(store.activeTenantId);
    const a = Buffer.from(suppliedToken);
    const b = Buffer.from(expectedToken);
    if (!expectedToken || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(401).json({ error: 'Token MCP inválido ou ausente.' });
      return;
    }

    const body = req.body as { tool?: string; args?: Record<string, unknown> };
    const tool = String(body.tool ?? '');
    cfg.mcp.callsCount += 1;
    cfg.mcp.lastUsedAt = new Date().toISOString();

    if (tool === 'list_conversations') {
      res.json({
        ok: true,
        conversations: store.leads.map((l) => ({
          id: l.id,
          name: l.name,
          phone: l.phone,
          stage: l.stage,
          aiPaused: l.aiPaused,
          lastInteraction: l.lastInteraction,
          messagesCount: l.messages.length,
        })),
      });
      return;
    }
    if (tool === 'read_messages') {
      const lead = store.leads.find((l) => l.id === String(body.args?.leadId ?? ''));
      if (!lead) {
        res.status(404).json({ error: 'Conversa não encontrada.' });
        return;
      }
      res.json({ ok: true, leadId: lead.id, name: lead.name, messages: lead.messages.slice(-30) });
      return;
    }
    if (tool === 'toggle_ai_pause') {
      const lead = store.leads.find((l) => l.id === String(body.args?.leadId ?? ''));
      if (!lead) {
        res.status(404).json({ error: 'Conversa não encontrada.' });
        return;
      }
      lead.aiPaused = Boolean(body.args?.paused);
      notifyStoreChanged();
      res.json({ ok: true, leadId: lead.id, aiPaused: lead.aiPaused });
      return;
    }
    if (tool === 'send_reply') {
      const lead = store.leads.find((l) => l.id === String(body.args?.leadId ?? ''));
      const text = String(body.args?.text ?? '').trim();
      if (!lead || !text) {
        res.status(400).json({ error: 'Informe leadId e text válidos.' });
        return;
      }
      const time = getTimeStampShort();
      lead.messages.push({
        id: `msg-mcp-${Date.now()}`,
        sender: 'corretor',
        text,
        timestamp: time,
        mediaType: 'text',
        authorName: 'Claude MCP',
      });
      lead.lastInteraction = `Hoje, ${time}`;
      notifyStoreChanged();
      res.json({ ok: true, leadId: lead.id, sent: true });
      return;
    }
    if (tool === 'update_agent_prompt') {
      const prompt = String(body.args?.systemPrompt ?? '').trim();
      if (prompt.length < 10) {
        res.status(400).json({ error: 'Prompt muito curto.' });
        return;
      }
      store.settings.systemPrompt = prompt.slice(0, 4000);
      notifyStoreChanged();
      res.json({ ok: true, updated: true });
      return;
    }

    res.status(400).json({
      error:
        'Ferramenta MCP não suportada. Use: list_conversations, read_messages, send_reply, toggle_ai_pause ou update_agent_prompt.',
    });
  });

  const resolveRequestPublicOrigin = (req: Request): string => {
    const envOrigin = process.env.APP_URL?.trim();
    if (envOrigin) return sanitizeOriginUrl(envOrigin);
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const proto = forwardedProto === 'https' || forwardedProto === 'http' ? forwardedProto : req.protocol || 'http';
    const rawHost = String(req.headers.host || '').trim();
    const safeHost = /^[a-zA-Z0-9.:-]+$/.test(rawHost) ? rawHost : `localhost:${PORT}`;
    return sanitizeOriginUrl(`${proto}://${safeHost}`);
  };

  app.get('/robots.txt', (req: Request, res: Response) => {
    const origin = resolveRequestPublicOrigin(req);
    res
      .status(200)
      .set('Content-Type', 'text/plain; charset=utf-8')
      .set('Cache-Control', 'public, max-age=3600')
      .send(buildRobotsTxt(origin));
  });

  app.get('/sitemap.xml', (req: Request, res: Response) => {
    const origin = resolveRequestPublicOrigin(req);
    res
      .status(200)
      .set('Content-Type', 'application/xml; charset=utf-8')
      .set('Cache-Control', 'public, max-age=3600')
      .send(buildSitemapXml(origin));
  });

  app.get('/llms.txt', (req: Request, res: Response) => {
    const origin = resolveRequestPublicOrigin(req);
    res
      .status(200)
      .set('Content-Type', 'text/plain; charset=utf-8')
      .set('Cache-Control', 'public, max-age=3600')
      .send(buildLlmsTxt(origin));
  });

  app.get('/llms-full.txt', (req: Request, res: Response) => {
    const origin = resolveRequestPublicOrigin(req);
    res
      .status(200)
      .set('Content-Type', 'text/plain; charset=utf-8')
      .set('Cache-Control', 'public, max-age=3600')
      .send(buildLlmsFullTxt(origin));
  });

  const isProd = process.env.NODE_ENV === 'production';
  const clientDistDir = path.join(rootDir, 'dist', 'client');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    const devIndexHtmlPath = path.join(rootDir, 'index.html');
    app.use(async (req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET' || !isHtmlPageRouteCandidate(req.path)) {
        next();
        return;
      }
      try {
        const rawTemplate = fs.readFileSync(devIndexHtmlPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
        const origin = resolveRequestPublicOrigin(req);
        res
          .status(200)
          .set('Content-Type', 'text/html; charset=utf-8')
          .send(injectSeoIntoHtml(transformed, req.path, origin));
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(clientDistDir)) {
    const clientAssetsDir = path.join(clientDistDir, 'assets');
    if (fs.existsSync(clientAssetsDir)) {
      app.use(
        '/assets',
        express.static(clientAssetsDir, {
          immutable: true,
          maxAge: '1y',
          fallthrough: false,
        }),
      );
    }
    app.use(
      express.static(clientDistDir, {
        index: false,
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-store');
          }
        },
      }),
    );
    const prodIndexHtmlPath = path.join(clientDistDir, 'index.html');
    const cachedProdTemplate = fs.existsSync(prodIndexHtmlPath)
      ? fs.readFileSync(prodIndexHtmlPath, 'utf-8')
      : null;
    app.use((req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Rota API não encontrada.' });
        return;
      }
      if (cachedProdTemplate) {
        const origin = resolveRequestPublicOrigin(req);
        res
          .status(200)
          .set('Content-Type', 'text/html; charset=utf-8')
          .set('Cache-Control', 'no-store')
          .send(injectSeoIntoHtml(cachedProdTemplate, req.path, origin));
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.sendFile(prodIndexHtmlPath);
    });
  }

  // Global error handler — never expose internal stack traces to clients
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status =
      typeof (err as { status?: unknown })?.status === 'number'
        ? (err as { status: number }).status
        : typeof (err as { statusCode?: unknown })?.statusCode === 'number'
          ? (err as { statusCode: number }).statusCode
          : 500;
    const isClientError = status >= 400 && status < 500;
    if (!isClientError) {
      console.error('[Express Error]', err instanceof Error ? err.message : 'Unexpected error');
    }
    res.status(isClientError ? status : 500).json({
      error: isClientError
        ? 'Requisição inválida ou JSON malformado.'
        : 'Erro interno inesperado no servidor.',
    });
  });

  return app;
}

const PORT = Number(process.env.PORT || 3000);

createApp()
  .then((app) => {
    const httpTuning = getHttpTuningConfig();
    const server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`WhatsApp IA SaaS (Baileys Multi-Nicho) rodando em http://0.0.0.0:${PORT}`);
      startTrialSelfHeartbeat(() => ({
        whatsappConnected: whatsappManager.hasConnectedSession(),
        messagesCount: store.leads.reduce((acc, l) => acc + (l.messages?.length ?? 0), 0),
        leadsCount: store.leads.length,
      }));
    });
    server.keepAliveTimeout = httpTuning.keepAliveTimeoutMs;
    server.headersTimeout = httpTuning.headersTimeoutMs;
    server.requestTimeout = httpTuning.requestTimeoutMs;

    let shuttingDown = false;
    const gracefulShutdown = (signal: string) => {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log(`[Shutdown] Recebido ${signal}. Drenando conexões e gravando estado...`);
      markServerDraining(true);
      flushTenantsStateSync();
      const forceTimer = setTimeout(() => {
        flushTenantsStateSync();
        process.exit(0);
      }, 10_000);
      if (typeof forceTimer.unref === 'function') forceTimer.unref();
      server.close(() => {
        flushTenantsStateSync();
        clearTimeout(forceTimer);
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
    process.on('beforeExit', () => flushTenantsStateSync());
  })
  .catch((err) => {
    console.error('Falha ao iniciar o servidor:', err);
    process.exit(1);
  });
