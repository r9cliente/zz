import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Coffee,
  Dumbbell,
  Edit3,
  Globe,
  GraduationCap,
  HeartPulse,
  Home,
  Loader2,
  MessageCircle,
  RotateCcw,
  Scale,
  Scissors,
  Search,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Users,
  UtensilsCrossed,
  Wallet,
  Wand2,
  X,
} from 'lucide-react';
import {
  CREATOR_NICHE_PRESETS,
  CREATOR_PRESET_SEGMENTS,
  MAX_AGENT_TEAM_SIZE,
  computeAgentCreatorSummary,
  detectPromptTools,
  filterCreatorPresets,
  normalizeCreatorInstagramHandle,
  normalizeCreatorWebsiteUrl,
  segmentPromptWithToolChips,
  synthesizeAgentFromCreator,
  validateAgentCreatorInput,
  type AgentCreatorActivationMode,
  type CreatorNichePreset,
  type CreatorPresetSegment,
  type CreatorToolCategoryId,
  type DetectedPromptTool,
  type SynthesizeAgentResult,
} from '../../shared/agentCreator';
import type { TenantPlatformConfig } from '../../shared/agentPlatform';
import {
  getAgentMascotPreset,
  pickNextAvailableMascotPreset,
  resolveAgentMascot,
  type AgentMascotId,
} from '../../shared/agentMascots';
import type { QuickCreateAgentPayload } from '../api';
import { QrMatrix } from './QrMatrix';
import { AgentMascot, AgentMascotPicker } from './BrandMascots';
import { useTheme } from './ThemeProvider';

export interface AgentQuickCreatorProps {
  companyName: string;
  nicheId?: string;
  initialWebsiteUrl?: string;
  initialInstagram?: string;
  whatsappConnected?: boolean;
  whatsappQrDataUrl?: string | null;
  platformConfig: TenantPlatformConfig;
  onActivateAgent: (
    result: SynthesizeAgentResult,
    meta: { websiteUrl: string; instagramHandle: string }
  ) => Promise<void> | void;
  onQuickCreateAgent?: (
    payload: QuickCreateAgentPayload
  ) => Promise<SynthesizeAgentResult>;
  onOpenLiveTest?: (initialTestMessage?: string) => void;
  onSwitchToCardsView?: () => void;
}

type WizardStep = 'prompt' | 'step1_creating' | 'step2_integrations' | 'step3_connect';
type IntegrationTarget = 'mp' | 'gcal' | 'sources';

type PendingConfirmation =
  | { kind: 'switch_preset'; preset: CreatorNichePreset }
  | { kind: 'reset_draft' }
  | { kind: 'disconnect_integration'; target: IntegrationTarget; label: string }
  | { kind: 'replace_entry_agent'; existingName: string };

function renderNicheIcon(iconName: string, colorHex: string) {
  const props = { className: 'w-3.5 h-3.5 shrink-0', style: { color: colorHex } };
  switch (iconName) {
    case 'Scissors':
      return <Scissors {...props} />;
    case 'UtensilsCrossed':
      return <UtensilsCrossed {...props} />;
    case 'ShoppingBag':
      return <ShoppingBag {...props} />;
    case 'Store':
      return <Store {...props} />;
    case 'Home':
      return <Home {...props} />;
    case 'HeartPulse':
      return <HeartPulse {...props} />;
    case 'GraduationCap':
      return <GraduationCap {...props} />;
    case 'Scale':
      return <Scale {...props} />;
    case 'Coffee':
      return <Coffee {...props} />;
    case 'Dumbbell':
      return <Dumbbell {...props} />;
    default:
      return <Sparkles {...props} />;
  }
}

function findInitialPreset(nicheId?: string): CreatorNichePreset {
  if (nicheId === 'advogado') {
    return CREATOR_NICHE_PRESETS.find((p) => p.id === 'advocacia') || CREATOR_NICHE_PRESETS[0];
  }
  if (nicheId === 'dentista') {
    return CREATOR_NICHE_PRESETS.find((p) => p.id === 'consultorio') || CREATOR_NICHE_PRESETS[0];
  }
  if (nicheId === 'imobiliaria') {
    return CREATOR_NICHE_PRESETS.find((p) => p.id === 'imobiliaria') || CREATOR_NICHE_PRESETS[0];
  }
  return CREATOR_NICHE_PRESETS[0];
}

export const AgentQuickCreator: React.FC<AgentQuickCreatorProps> = ({
  companyName,
  nicheId,
  initialWebsiteUrl = '',
  initialInstagram = '',
  whatsappConnected = false,
  whatsappQrDataUrl = null,
  platformConfig,
  onActivateAgent,
  onQuickCreateAgent,
  onOpenLiveTest,
  onSwitchToCardsView,
}) => {
  const { isDark } = useTheme();
  const initialPreset = useMemo(() => findInitialPreset(nicheId), [nicheId]);
  const initialMascot = useMemo(
    () => pickNextAvailableMascotPreset(platformConfig.agentTeam, initialPreset.agentName),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [selectedPresetId, setSelectedPresetId] = useState<string>(initialPreset.id);
  const [selectedMascotId, setSelectedMascotId] = useState<AgentMascotId>(initialMascot.id);
  const [agentName, setAgentName] = useState<string>(initialPreset.agentName);
  const [agentRole, setAgentRole] = useState<string>(initialPreset.role);
  const [promptText, setPromptText] = useState<string>(initialPreset.promptText);
  const [chipOverrides, setChipOverrides] = useState<Partial<Record<CreatorToolCategoryId, string>>>(
    initialPreset.chipOverrides
  );
  const [selectedOptionByCategory, setSelectedOptionByCategory] = useState<
    Partial<Record<CreatorToolCategoryId, string>>
  >({});
  const [activePopoverCategory, setActivePopoverCategory] = useState<CreatorToolCategoryId | null>(null);
  const [isEditingRawText, setIsEditingRawText] = useState<boolean>(false);
  const [isDraftModified, setIsDraftModified] = useState<boolean>(false);

  // Preset search & quick filters
  const [presetSearch, setPresetSearch] = useState<string>('');
  const [presetSegment, setPresetSegment] = useState<CreatorPresetSegment>('all');

  // Company sources state
  const [websiteUrl, setWebsiteUrl] = useState<string>(initialWebsiteUrl);
  const [instagramHandle, setInstagramHandle] = useState<string>(initialInstagram);
  const [sourcesSynced, setSourcesSynced] = useState<boolean>(
    Boolean(initialWebsiteUrl || initialInstagram)
  );
  const [syncingSources, setSyncingSources] = useState<boolean>(false);

  // Inline validation & feedback errors
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    agentName?: string;
    role?: string;
    promptText?: string;
    websiteUrl?: string;
    instagramHandle?: string;
  }>({});
  const [activationError, setActivationError] = useState<string | null>(null);
  const [sourcesNotice, setSourcesNotice] = useState<string | null>(null);

  // Explicit inline confirmation dialog state
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);

  // 3-Step Activation Wizard state
  const [wizardStep, setWizardStep] = useState<WizardStep>('prompt');
  const [creationProgress, setCreationProgress] = useState<number>(0);
  const [activationMode, setActivationMode] = useState<AgentCreatorActivationMode>(
    platformConfig.agentTeam.length > 0 ? 'replace_entry' : 'replace_entry'
  );

  // Step 2 Integration connection states
  const [mpStatus, setMpStatus] = useState<'idle' | 'connecting' | 'connected'>('idle');
  const [gcalStatus, setGcalStatus] = useState<'idle' | 'connecting' | 'connected'>(
    platformConfig.calendar?.connected ? 'connected' : 'idle'
  );
  const [sourcesStatus, setSourcesStatus] = useState<'idle' | 'connecting' | 'connected'>(
    initialWebsiteUrl || initialInstagram ? 'connected' : 'idle'
  );

  // Step 3 Final activation state
  const [isActivating, setIsActivating] = useState<boolean>(false);
  const [activatedResult, setActivatedResult] = useState<SynthesizeAgentResult | null>(null);

  // Track timeouts so none fire after unmount
  const timersRef = useRef<number[]>([]);
  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const scheduleTimeout = (cb: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((item) => item !== id);
      cb();
    }, ms);
    timersRef.current.push(id);
  };

  // Sync external calendar connection updates into Step 2 indicator
  useEffect(() => {
    if (platformConfig.calendar?.connected && gcalStatus === 'idle') {
      setGcalStatus('connected');
    }
  }, [platformConfig.calendar?.connected, gcalStatus]);

  const detectedTools = useMemo(
    () => detectPromptTools(promptText, selectedOptionByCategory, chipOverrides),
    [promptText, selectedOptionByCategory, chipOverrides]
  );
  const promptSegments = useMemo(
    () => segmentPromptWithToolChips(promptText, detectedTools),
    [promptText, detectedTools]
  );

  const filteredPresets = useMemo(
    () => filterCreatorPresets(CREATOR_NICHE_PRESETS, { query: presetSearch, segment: presetSegment }),
    [presetSearch, presetSegment]
  );

  const usedTeamMascotIds = useMemo(
    () => platformConfig.agentTeam.map((ag, idx) => resolveAgentMascot(ag, idx).id),
    [platformConfig.agentTeam]
  );

  const activeMascotPreset =
    getAgentMascotPreset(selectedMascotId) ??
    pickNextAvailableMascotPreset(platformConfig.agentTeam, agentName);

  const summaryMetrics = useMemo(
    () =>
      computeAgentCreatorSummary({
        agentName,
        role: agentRole,
        promptText,
        websiteUrl,
        instagramHandle,
        detectedToolCount: detectedTools.length,
        mpConnected: mpStatus === 'connected',
        gcalConnected: gcalStatus === 'connected',
        sourcesConnected: sourcesStatus === 'connected' || sourcesSynced,
        selectedMascotId: activeMascotPreset.id,
        usedTeamMascotIds,
        agentTeam: platformConfig.agentTeam,
      }),
    [
      agentName,
      agentRole,
      promptText,
      websiteUrl,
      instagramHandle,
      detectedTools.length,
      mpStatus,
      gcalStatus,
      sourcesStatus,
      sourcesSynced,
      activeMascotPreset.id,
      usedTeamMascotIds,
      platformConfig.agentTeam,
    ]
  );

  // Progress bar animation during Step 1 ("Criando agente")
  useEffect(() => {
    if (wizardStep !== 'step1_creating') return;
    setCreationProgress(14);
    const t1 = window.setTimeout(() => setCreationProgress(48), 280);
    const t2 = window.setTimeout(() => setCreationProgress(82), 620);
    const t3 = window.setTimeout(() => setCreationProgress(100), 960);
    const t4 = window.setTimeout(() => {
      setWizardStep('step2_integrations');
    }, 1260);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, [wizardStep]);

  const applyPreset = (preset: CreatorNichePreset) => {
    setSelectedPresetId(preset.id);
    setAgentName(preset.agentName);
    setAgentRole(preset.role);
    setPromptText(preset.promptText);
    setChipOverrides(preset.chipOverrides);
    setSelectedOptionByCategory({});
    setActivePopoverCategory(null);
    setIsEditingRawText(false);
    setIsDraftModified(false);
    setActivatedResult(null);
    setFormError(null);
    setFieldErrors({});
    setActivationError(null);
    setPendingConfirm(null);
  };

  const handleRequestSelectPreset = (preset: CreatorNichePreset) => {
    if (preset.id === selectedPresetId && !isDraftModified) return;
    if (isDraftModified) {
      setPendingConfirm({ kind: 'switch_preset', preset });
      return;
    }
    applyPreset(preset);
  };

  const handleResetDraft = () => {
    const preset =
      CREATOR_NICHE_PRESETS.find((p) => p.id === selectedPresetId) ?? initialPreset;
    applyPreset(preset);
    setWebsiteUrl(initialWebsiteUrl);
    setInstagramHandle(initialInstagram);
    setSourcesSynced(Boolean(initialWebsiteUrl || initialInstagram));
    setSourcesStatus(initialWebsiteUrl || initialInstagram ? 'connected' : 'idle');
    setMpStatus('idle');
    setGcalStatus(platformConfig.calendar?.connected ? 'connected' : 'idle');
    setSourcesNotice(null);
    setWizardStep('prompt');
  };

  const handleSelectToolOption = (categoryId: CreatorToolCategoryId, optionId: string) => {
    setSelectedOptionByCategory((prev) => ({
      ...prev,
      [categoryId]: optionId,
    }));
    setIsDraftModified(true);
    setActivePopoverCategory(null);
  };

  const validateSourcesFields = (): {
    ok: boolean;
    normalizedWeb: string;
    normalizedIg: string;
  } => {
    const webRes = normalizeCreatorWebsiteUrl(websiteUrl);
    const igRes = normalizeCreatorInstagramHandle(instagramHandle);
    const nextErrs: typeof fieldErrors = { ...fieldErrors };
    if (!webRes.ok) nextErrs.websiteUrl = webRes.error;
    else delete nextErrs.websiteUrl;
    if (!igRes.ok) nextErrs.instagramHandle = igRes.error;
    else delete nextErrs.instagramHandle;
    setFieldErrors(nextErrs);

    if (!webRes.ok || !igRes.ok) {
      setFormError(!webRes.ok ? webRes.error : !igRes.ok ? igRes.error : null);
      return { ok: false, normalizedWeb: '', normalizedIg: '' };
    }
    setFormError(null);
    return { ok: true, normalizedWeb: webRes.url, normalizedIg: igRes.handle };
  };

  const handleSyncCompanySources = () => {
    setSourcesNotice(null);
    const check = validateSourcesFields();
    if (!check.ok) return;

    if (!check.normalizedWeb && !check.normalizedIg) {
      setSourcesNotice('Informe ao menos o site ou o Instagram da empresa para conectar as fontes.');
      return;
    }

    setWebsiteUrl(check.normalizedWeb);
    setInstagramHandle(check.normalizedIg);
    setSyncingSources(true);
    scheduleTimeout(() => {
      setSyncingSources(false);
      setSourcesSynced(true);
      setSourcesStatus('connected');
      setSourcesNotice('Fontes validadas e prontas para vincular ao agente.');
    }, 420);
  };

  const handleStartWizard = () => {
    setActivationError(null);
    const check = validateAgentCreatorInput({
      agentName,
      role: agentRole,
      promptText,
      websiteUrl,
      instagramHandle,
      mascotId: activeMascotPreset.id,
      chipOverrides,
      selectedOptionByCategory,
      activationMode,
      currentTeamSize: platformConfig.agentTeam.length,
    });

    if (!check.ok) {
      setFormError(check.error);
      if (check.field && check.field !== 'team') {
        setFieldErrors({ [check.field]: check.error });
      } else {
        setFieldErrors({});
      }
      return;
    }

    setWebsiteUrl(check.value.websiteUrl);
    setInstagramHandle(check.value.instagramHandle);
    setFormError(null);
    setFieldErrors({});
    setActivatedResult(null);
    setActivePopoverCategory(null);
    setWizardStep('step1_creating');
  };

  const handleConnectIntegration = (target: IntegrationTarget) => {
    if (target === 'mp') {
      if (mpStatus === 'connected') {
        setPendingConfirm({
          kind: 'disconnect_integration',
          target: 'mp',
          label: 'Mercado Pago',
        });
        return;
      }
      if (mpStatus === 'connecting') return;
      setMpStatus('connecting');
      scheduleTimeout(() => setMpStatus('connected'), 420);
      return;
    }

    if (target === 'gcal') {
      if (gcalStatus === 'connected') {
        setPendingConfirm({
          kind: 'disconnect_integration',
          target: 'gcal',
          label: 'Google Calendar',
        });
        return;
      }
      if (gcalStatus === 'connecting') return;
      setGcalStatus('connecting');
      scheduleTimeout(() => setGcalStatus('connected'), 420);
      return;
    }

    if (sourcesStatus === 'connected') {
      setPendingConfirm({
        kind: 'disconnect_integration',
        target: 'sources',
        label: 'Fontes da Empresa',
      });
      return;
    }
    if (sourcesStatus === 'connecting') return;
    setSourcesStatus('connecting');
    scheduleTimeout(() => {
      setSourcesStatus('connected');
      setSourcesSynced(true);
    }, 420);
  };

  const executeFinalActivation = async () => {
    setPendingConfirm(null);
    setActivationError(null);
    setIsActivating(true);
    try {
      const check = validateAgentCreatorInput({
        agentName,
        role: agentRole,
        promptText,
        websiteUrl,
        instagramHandle,
        mascotId: activeMascotPreset.id,
        chipOverrides,
        selectedOptionByCategory,
        connectMercadoPago: mpStatus === 'connected',
        connectGoogleCalendar: gcalStatus === 'connected',
        connectCompanySources: sourcesStatus === 'connected' || sourcesSynced,
        activationMode,
        currentTeamSize: platformConfig.agentTeam.length,
      });

      if (!check.ok) {
        setActivationError(check.error);
        return;
      }

      if (onQuickCreateAgent) {
        const result = await onQuickCreateAgent({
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
        });
        setActivatedResult(result);
        setIsDraftModified(false);
        return;
      }

      const result = synthesizeAgentFromCreator({
        companyName,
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
        existingConfig: platformConfig,
      });
      await onActivateAgent(result, {
        websiteUrl: check.value.websiteUrl,
        instagramHandle: check.value.instagramHandle,
      });
      setActivatedResult(result);
      setIsDraftModified(false);
    } catch (err) {
      setActivationError(
        err instanceof Error
          ? err.message
          : 'Não foi possível ativar o agente agora. Verifique os dados e tente novamente.'
      );
    } finally {
      setIsActivating(false);
    }
  };

  const handleRequestFinalActivate = () => {
    setActivationError(null);
    if (
      activationMode === 'replace_entry' &&
      summaryMetrics.hasEntryAgent &&
      summaryMetrics.entryAgentName
    ) {
      setPendingConfirm({
        kind: 'replace_entry_agent',
        existingName: summaryMetrics.entryAgentName,
      });
      return;
    }
    void executeFinalActivation();
  };

  const handleConfirmPendingAction = () => {
    if (!pendingConfirm) return;
    if (pendingConfirm.kind === 'switch_preset') {
      applyPreset(pendingConfirm.preset);
      return;
    }
    if (pendingConfirm.kind === 'reset_draft') {
      handleResetDraft();
      return;
    }
    if (pendingConfirm.kind === 'disconnect_integration') {
      if (pendingConfirm.target === 'mp') setMpStatus('idle');
      else if (pendingConfirm.target === 'gcal') setGcalStatus('idle');
      else {
        setSourcesStatus('idle');
        setSourcesSynced(false);
      }
      setPendingConfirm(null);
      return;
    }
    if (pendingConfirm.kind === 'replace_entry_agent') {
      void executeFinalActivation();
    }
  };

  const activePopoverTool: DetectedPromptTool | undefined = activePopoverCategory
    ? detectedTools.find((d) => d.categoryId === activePopoverCategory)
    : undefined;

  const hasPresetFilters = presetSearch.trim().length > 0 || presetSegment !== 'all';

  return (
    <div
      data-testid="agent-quick-creator"
      className="relative rounded-3xl bg-white dark:bg-[#0d1117] text-slate-900 dark:text-white border border-slate-200 dark:border-slate-800 shadow-lg dark:shadow-2xl overflow-hidden transition-colors"
    >
      {/* Subtle radial emerald glow */}
      <div
        className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[680px] h-[340px] rounded-full opacity-15 dark:opacity-20 blur-3xl"
        style={{
          background: 'radial-gradient(circle, rgba(0,188,125,0.45) 0%, rgba(13,17,23,0) 70%)',
        }}
      />

      {/* Top Studio Bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-white/10 bg-slate-50/90 dark:bg-[#111722]/90 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#00bc7d] text-white shadow-sm">
              <Sparkles className="h-4 w-4" />
            </span>
            <span className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-white">
              ZapSaaS<span className="text-[#00bc7d]">Pro</span>
            </span>
          </div>
          <span className="hidden sm:inline-block text-xs text-slate-300 dark:text-white/30">|</span>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-white/70">
            <Wand2 className="w-3.5 h-3.5 text-[#00bc7d]" />
            Criação do Agente no Painel • Ative em menos de 2 minutos
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="reset-creator-draft-btn"
            onClick={() => {
              if (isDraftModified || wizardStep !== 'prompt' || websiteUrl !== initialWebsiteUrl || instagramHandle !== initialInstagram) {
                setPendingConfirm({ kind: 'reset_draft' });
              } else {
                handleResetDraft();
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 dark:bg-white/10 dark:hover:bg-white/15 dark:text-white/90 dark:border-white/10 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restaurar padrão
          </button>
          {wizardStep !== 'prompt' && (
            <button
              type="button"
              onClick={() => setWizardStep('prompt')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 dark:bg-white/10 dark:hover:bg-white/15 dark:text-white/90 transition cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Voltar ao Prompt
            </button>
          )}
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-semibold bg-[#00bc7d]/10 dark:bg-[#00bc7d]/15 text-emerald-700 dark:text-[#00bc7d] border border-[#00bc7d]/30">
            <span className="w-1.5 h-1.5 rounded-full bg-[#00bc7d] animate-pulse" />
            Pronto em &lt; 2 min
          </span>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="relative z-10 px-4 sm:px-8 lg:px-10 py-6 sm:py-8 space-y-5">
        {/* Live 5-Card KPI Summary Strip */}
        <div
          data-testid="creator-kpi-strip"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 max-w-5xl mx-auto"
        >
          <div className="rounded-xl bg-slate-50 dark:bg-[#151c28] border border-slate-200 dark:border-white/10 p-3">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-white/55">
              <span>Prontidão</span>
              <span className="text-emerald-700 dark:text-[#00bc7d] font-bold">
                {summaryMetrics.readinessScore}%
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#00bc7d] transition-all duration-300"
                style={{ width: `${summaryMetrics.readinessScore}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-[#151c28] border border-slate-200 dark:border-white/10 p-3">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-white/55">
              Ferramentas
            </div>
            <div className="mt-0.5 text-lg font-extrabold text-slate-900 dark:text-white">
              {summaryMetrics.detectedToolCount}
              <span className="ml-1 text-[11px] font-medium text-slate-500 dark:text-white/45">
                detectadas
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-[#151c28] border border-slate-200 dark:border-white/10 p-3">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-white/55">
              Integrações
            </div>
            <div className="mt-0.5 text-lg font-extrabold text-slate-900 dark:text-white">
              {summaryMetrics.connectedIntegrationsCount}/{summaryMetrics.totalIntegrationsCount}
              <span className="ml-1 text-[11px] font-medium text-slate-500 dark:text-white/45">
                ativas
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-[#151c28] border border-slate-200 dark:border-white/10 p-3">
            <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-white/55">
              <Users className="w-3 h-3" />
              <span>Equipe atual</span>
            </div>
            <div className="mt-0.5 text-lg font-extrabold text-slate-900 dark:text-white">
              {summaryMetrics.totalTeamCount}/{MAX_AGENT_TEAM_SIZE}
              <span className="ml-1 text-[11px] font-medium text-slate-500 dark:text-white/45">
                ({summaryMetrics.activeTeamCount} ativos)
              </span>
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1 rounded-xl bg-slate-50 dark:bg-[#151c28] border border-slate-200 dark:border-white/10 p-3">
            <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-white/55">
              <ShieldCheck className="w-3 h-3" />
              <span>Mascote</span>
            </div>
            <div className="mt-0.5 text-xs font-bold truncate flex items-center gap-1.5">
              <span
                className={
                  summaryMetrics.hasUniqueMascot
                    ? 'text-emerald-700 dark:text-[#00bc7d]'
                    : 'text-amber-600 dark:text-amber-400'
                }
              >
                {summaryMetrics.hasUniqueMascot ? 'Cor exclusiva' : 'Cor já em uso'}
              </span>
            </div>
            <p className="text-[10px] text-slate-500 dark:text-white/45 truncate">
              {activeMascotPreset.name}
            </p>
          </div>
        </div>

        {/* Team Limit Warning */}
        {summaryMetrics.teamLimitReached && (
          <div
            role="alert"
            className="max-w-5xl mx-auto flex items-start gap-2.5 rounded-2xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:text-amber-200"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="flex-1">
              Sua equipe atingiu o limite de {MAX_AGENT_TEAM_SIZE} agentes. Remova um agente existente em{' '}
              {onSwitchToCardsView ? (
                <button
                  type="button"
                  onClick={onSwitchToCardsView}
                  className="underline font-bold cursor-pointer"
                >
                  Meus Agentes
                </button>
              ) : (
                <strong>Meus Agentes</strong>
              )}{' '}
              antes de ativar um novo.
            </div>
          </div>
        )}

        {/* Inline Explicit Confirmation Banner (never window.confirm) */}
        {pendingConfirm && (
          <div
            role="alertdialog"
            aria-modal="false"
            data-testid="creator-confirm-dialog"
            className="max-w-5xl mx-auto rounded-2xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-start gap-2.5 text-amber-950 dark:text-amber-100">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                {pendingConfirm.kind === 'switch_preset' && (
                  <>
                    <p className="font-bold">Substituir rascunho atual?</p>
                    <p className="text-amber-800 dark:text-amber-200/80 mt-0.5">
                      Você fez alterações manuais. Trocar para o modelo "{pendingConfirm.preset.label}" vai sobrescrever nome, papel e prompt atuais.
                    </p>
                  </>
                )}
                {pendingConfirm.kind === 'reset_draft' && (
                  <>
                    <p className="font-bold">Restaurar modelo padrão?</p>
                    <p className="text-amber-800 dark:text-amber-200/80 mt-0.5">
                      Todas as edições manuais, escolhas de ferramentas e conexões temporárias serão reiniciadas.
                    </p>
                  </>
                )}
                {pendingConfirm.kind === 'disconnect_integration' && (
                  <>
                    <p className="font-bold">Desconectar {pendingConfirm.label}?</p>
                    <p className="text-amber-800 dark:text-amber-200/80 mt-0.5">
                      Essa integração deixará de ser vinculada automaticamente durante a ativação deste agente.
                    </p>
                  </>
                )}
                {pendingConfirm.kind === 'replace_entry_agent' && (
                  <>
                    <p className="font-bold">Substituir o agente principal?</p>
                    <p className="text-amber-800 dark:text-amber-200/80 mt-0.5">
                      "{pendingConfirm.existingName}" deixará de ser a recepção principal e "{agentName}" assumirá o primeiro atendimento no WhatsApp.
                    </p>
                  </>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="creator-confirm-cancel-btn"
                onClick={() => setPendingConfirm(null)}
                className="px-3 py-1.5 rounded-lg font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                data-testid="creator-confirm-accept-btn"
                onClick={handleConfirmPendingAction}
                className="px-3 py-1.5 rounded-lg font-bold bg-amber-600 hover:bg-amber-700 text-white transition cursor-pointer"
              >
                Confirmar
              </button>
            </div>
          </div>
        )}

        {wizardStep === 'prompt' ? (
          <div className="max-w-5xl mx-auto">
            {/* Hero Title */}
            <div className="text-center mb-6">
              <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Crie <span className="text-[#00bc7d]">Agentes Inteligentes</span>
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-white/55 mt-2">
                Defina o papel, conecte as fontes da empresa e ative conversando com IA
              </p>
            </div>

            {/* Inline Form Error Banner */}
            {formError && (
              <div
                role="alert"
                data-testid="creator-form-error"
                className="mb-4 flex items-start justify-between gap-3 rounded-2xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-xs text-rose-800 dark:text-rose-200"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
                <button
                  type="button"
                  aria-label="Fechar aviso de erro"
                  onClick={() => setFormError(null)}
                  className="text-rose-600 dark:text-rose-300 hover:opacity-75 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* 1. Role & Company Sources Bar */}
            <div className="mb-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-slate-50 dark:bg-[#151c28] border border-slate-200 dark:border-white/10 rounded-2xl p-3">
              <div
                className={`bg-white dark:bg-[#0d1117]/80 border rounded-xl px-3 py-2 ${
                  fieldErrors.agentName
                    ? 'border-rose-400 dark:border-rose-500/60'
                    : 'border-slate-200 dark:border-white/10'
                }`}
              >
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-white/45">
                  1. Nome do Agente
                </label>
                <input
                  type="text"
                  data-testid="creator-agent-name-input"
                  value={agentName}
                  onChange={(e) => {
                    setAgentName(e.target.value);
                    setIsDraftModified(true);
                    if (fieldErrors.agentName) setFieldErrors((p) => ({ ...p, agentName: undefined }));
                  }}
                  placeholder="Ex: Bia Consultora"
                  className="w-full mt-0.5 bg-transparent text-xs sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-white/30 focus:outline-none"
                />
              </div>

              <div
                className={`bg-white dark:bg-[#0d1117]/80 border rounded-xl px-3 py-2 ${
                  fieldErrors.role
                    ? 'border-rose-400 dark:border-rose-500/60'
                    : 'border-slate-200 dark:border-white/10'
                }`}
              >
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-white/45">
                  2. Papel na Empresa
                </label>
                <input
                  type="text"
                  data-testid="creator-agent-role-input"
                  value={agentRole}
                  onChange={(e) => {
                    setAgentRole(e.target.value);
                    setIsDraftModified(true);
                    if (fieldErrors.role) setFieldErrors((p) => ({ ...p, role: undefined }));
                  }}
                  placeholder="Ex: Triagem, Catálogo e Agenda"
                  className="w-full mt-0.5 bg-transparent text-xs sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-white/30 focus:outline-none"
                />
              </div>

              <div
                className={`bg-white dark:bg-[#0d1117]/80 border rounded-xl px-3 py-2 ${
                  fieldErrors.websiteUrl
                    ? 'border-rose-400 dark:border-rose-500/60'
                    : 'border-slate-200 dark:border-white/10'
                }`}
              >
                <label className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-white/45">
                  <Globe className="w-3 h-3 text-[#00bc7d]" />
                  3. Site da Empresa
                </label>
                <input
                  type="text"
                  data-testid="creator-website-input"
                  value={websiteUrl}
                  onChange={(e) => {
                    setWebsiteUrl(e.target.value);
                    setSourcesSynced(false);
                    if (fieldErrors.websiteUrl) setFieldErrors((p) => ({ ...p, websiteUrl: undefined }));
                  }}
                  placeholder="https://suaempresa.com.br"
                  className="w-full mt-0.5 bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white/90 placeholder:text-slate-400 dark:placeholder:text-white/30 focus:outline-none"
                />
              </div>

              <div
                className={`bg-white dark:bg-[#0d1117]/80 border rounded-xl px-3 py-2 flex items-center justify-between gap-2 ${
                  fieldErrors.instagramHandle
                    ? 'border-rose-400 dark:border-rose-500/60'
                    : 'border-slate-200 dark:border-white/10'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <label className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-white/45">
                    <Share2 className="w-3 h-3 text-pink-500 dark:text-pink-400" />
                    4. Instagram / Fonte
                  </label>
                  <input
                    type="text"
                    data-testid="creator-instagram-input"
                    value={instagramHandle}
                    onChange={(e) => {
                      setInstagramHandle(e.target.value);
                      setSourcesSynced(false);
                      if (fieldErrors.instagramHandle) {
                        setFieldErrors((p) => ({ ...p, instagramHandle: undefined }));
                      }
                    }}
                    placeholder="@suaempresa"
                    className="w-full mt-0.5 bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white/90 placeholder:text-slate-400 dark:placeholder:text-white/30 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSyncCompanySources}
                  disabled={syncingSources}
                  title="Validar e conectar fontes da empresa"
                  className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer disabled:opacity-60 ${
                    sourcesSynced
                      ? 'bg-[#00bc7d]/15 text-emerald-700 dark:text-[#00bc7d] border border-[#00bc7d]/40'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-white/10 dark:hover:bg-white/15 dark:text-white'
                  }`}
                >
                  {syncingSources ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : sourcesSynced ? (
                    '✓ Fontes'
                  ) : (
                    'Conectar'
                  )}
                </button>
              </div>
            </div>

            {sourcesNotice && (
              <p className="mb-3 px-2 text-xs text-slate-600 dark:text-white/65 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#00bc7d] shrink-0" />
                <span>{sourcesNotice}</span>
              </p>
            )}

            {/* 1b. Mascot Identity Picker */}
            <div
              data-testid="creator-mascot-picker"
              className="mb-4 rounded-2xl bg-slate-50 dark:bg-[#151c28] border border-slate-200 dark:border-white/10 p-4 sm:p-5 flex flex-col md:flex-row md:items-center gap-5"
            >
              <div className="flex items-center gap-4 shrink-0">
                <div
                  className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-2xl flex items-center justify-center border border-slate-200 dark:border-white/10 overflow-hidden shrink-0"
                  style={{ backgroundColor: `${activeMascotPreset.colorHex}20` }}
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute w-20 h-20 rounded-full blur-2xl opacity-35 dark:opacity-30"
                    style={{ backgroundColor: activeMascotPreset.colorHex }}
                  />
                  <div className="relative z-10 flex items-center justify-center">
                    <AgentMascot
                      mascotId={activeMascotPreset.id}
                      size={96}
                      status="respondendo"
                      showFeet={true}
                      className="w-20 h-20 sm:w-24 sm:h-24 drop-shadow-sm"
                    />
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>Mascote: {activeMascotPreset.name}</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-white/55 mt-0.5">
                    {activeMascotPreset.colorLabel} · {activeMascotPreset.personality}
                  </p>
                </div>
              </div>
              <div className="flex-1 min-w-0">
                <AgentMascotPicker
                  selectedMascotId={activeMascotPreset.id}
                  usedMascotIds={usedTeamMascotIds}
                  variant={isDark ? 'dark' : 'light'}
                  ariaPrefix="Selecionar mascote"
                  onSelect={(preset) => {
                    setSelectedMascotId(preset.id);
                    setIsDraftModified(true);
                  }}
                />
              </div>
            </div>

            {/* 2. Conversational Prompt Box */}
            <div
              className={`relative rounded-2xl bg-slate-50 dark:bg-[#161c28] border shadow-sm dark:shadow-xl p-4 sm:p-6 transition-all focus-within:border-[#00bc7d]/70 ${
                fieldErrors.promptText
                  ? 'border-rose-400 dark:border-rose-500/60'
                  : 'border-slate-200 dark:border-white/15'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="text-[11px] font-medium text-slate-500 dark:text-white/50">
                  Descreva como você gostaria de construir seu agente (clique nos destaques verdes para trocar a ferramenta):
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-400 dark:text-white/40">
                    {summaryMetrics.promptWordCount} palavras
                  </span>
                  <button
                    type="button"
                    data-testid="toggle-edit-prompt-btn"
                    onClick={() => setIsEditingRawText((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 dark:bg-white/10 dark:hover:bg-white/15 dark:text-white/80 dark:border-transparent transition cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    {isEditingRawText ? 'Ver Ferramentas Destacadas' : 'Editar Texto'}
                  </button>
                </div>
              </div>

              {isEditingRawText ? (
                <textarea
                  data-testid="creator-prompt-textarea"
                  value={promptText}
                  onChange={(e) => {
                    setPromptText(e.target.value);
                    setIsDraftModified(true);
                    if (fieldErrors.promptText) setFieldErrors((p) => ({ ...p, promptText: undefined }));
                  }}
                  rows={4}
                  placeholder="Como você gostaria de construir seu agente?"
                  className="w-full bg-white dark:bg-[#0d1117]/70 border border-slate-200 dark:border-white/10 rounded-xl p-3.5 text-sm sm:text-base text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-white/35 focus:outline-none focus:border-[#00bc7d] resize-none leading-relaxed"
                />
              ) : (
                <div
                  data-testid="creator-highlighted-prompt"
                  className="min-h-[96px] text-sm sm:text-[17px] leading-relaxed text-slate-800 dark:text-white/95 font-normal select-text pr-2 sm:pr-10"
                >
                  {promptSegments.length === 0 ? (
                    <span className="text-slate-400 dark:text-white/40 italic">
                      Seu prompt está vazio. Clique em "Editar Texto" ou escolha um modelo abaixo.
                    </span>
                  ) : (
                    promptSegments.map((seg, idx) => {
                      if (seg.type === 'chip' && seg.tool) {
                        const tool = seg.tool;
                        const isOpen = activePopoverCategory === tool.categoryId;
                        return (
                          <button
                            key={`${tool.categoryId}_${idx}`}
                            type="button"
                            data-testid={`prompt-tool-chip-${tool.categoryId}`}
                            onClick={() =>
                              setActivePopoverCategory((prev) =>
                                prev === tool.categoryId ? null : tool.categoryId
                              )
                            }
                            className={`inline-flex items-center gap-1.5 mx-1 my-0.5 px-2.5 py-0.5 rounded-md font-semibold text-white transition shadow-sm cursor-pointer ${
                              isOpen
                                ? 'bg-[#00a870] ring-2 ring-slate-900/20 dark:ring-white/80'
                                : 'bg-[#00bc7d] hover:bg-[#00a870]'
                            }`}
                          >
                            <span>{seg.text}</span>
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-black/25 text-white/95">
                              {tool.selectedOption.name}
                            </span>
                          </button>
                        );
                      }
                      return <span key={idx}>{seg.text}</span>;
                    })
                  )}
                </div>
              )}

              {/* Bottom Bar inside Prompt Box */}
              <div className="mt-4 pt-3 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-500 dark:text-white/45 mr-1">
                    Ferramentas detectadas:
                  </span>
                  {detectedTools.length === 0 ? (
                    <span className="text-[11px] text-slate-500 dark:text-white/45 italic">
                      Nenhuma ainda — mencione palavras como "catálogo", "endereço", "PIX" ou "agenda".
                    </span>
                  ) : (
                    detectedTools.map((tool) => {
                      const isOpen = activePopoverCategory === tool.categoryId;
                      return (
                        <button
                          key={tool.categoryId}
                          type="button"
                          data-testid={`detected-bar-chip-${tool.categoryId}`}
                          onClick={() =>
                            setActivePopoverCategory((prev) =>
                              prev === tool.categoryId ? null : tool.categoryId
                            )
                          }
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                            isOpen
                              ? 'bg-[#00bc7d] text-white'
                              : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 dark:bg-white/10 dark:hover:bg-white/15 dark:text-white/85 dark:border-transparent'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isOpen ? 'bg-white' : 'bg-[#00bc7d]'
                            }`}
                          />
                          <span>{tool.categoryTitle}:</span>
                          <span
                            className={`font-bold ${
                              isOpen ? 'text-white' : 'text-emerald-700 dark:text-[#00bc7d]'
                            }`}
                          >
                            {tool.selectedOption.name}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>

                <button
                  type="button"
                  data-testid="start-agent-creation-btn"
                  disabled={summaryMetrics.teamLimitReached}
                  onClick={handleStartWizard}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#00bc7d] hover:bg-[#00a870] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs sm:text-sm shadow-lg shadow-[#00bc7d]/25 transition cursor-pointer"
                >
                  <span>Criar e Conectar</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {/* Tool Switcher Popover */}
              {activePopoverTool && (
                <div
                  data-testid="tool-switcher-popover"
                  className="mt-3 sm:absolute sm:left-6 sm:bottom-16 z-30 w-full sm:w-80 rounded-2xl bg-white dark:bg-[#1a2232] border border-slate-200 dark:border-white/15 shadow-2xl p-3.5 text-left"
                >
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200 dark:border-white/10">
                    <div>
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {activePopoverTool.categoryTitle}
                      </span>
                      <span className="ml-1.5 text-[11px] text-slate-500 dark:text-white/45">
                        — detectado
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label="Fechar seletor de ferramenta"
                      onClick={() => setActivePopoverCategory(null)}
                      className="text-xs text-slate-500 hover:text-slate-900 dark:text-white/50 dark:hover:text-white px-1.5 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {activePopoverTool.allOptions.map((option) => {
                      const isSelected = option.id === activePopoverTool.selectedOption.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          data-testid={`tool-option-${option.id}`}
                          onClick={() =>
                            handleSelectToolOption(activePopoverTool.categoryId, option.id)
                          }
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left transition cursor-pointer ${
                            isSelected
                              ? 'bg-[#00bc7d]/15 dark:bg-[#00bc7d]/20 border border-[#00bc7d]/50 text-slate-900 dark:text-white'
                              : 'bg-slate-50 hover:bg-slate-100 dark:bg-white/5 dark:hover:bg-white/10 border border-transparent text-slate-700 dark:text-white/80'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                isSelected ? 'bg-[#00bc7d]' : 'bg-slate-300 dark:bg-white/25'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold truncate">{option.name}</div>
                              <div className="text-[10px] text-slate-500 dark:text-white/50 truncate">
                                {option.description}
                              </div>
                            </div>
                          </div>
                          {isSelected && <Check className="w-3.5 h-3.5 text-[#00bc7d] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-slate-200 dark:border-white/10 text-[10px] text-slate-500 dark:text-white/40 text-center">
                    Clique para alternar entre ferramentas
                  </div>
                </div>
              )}
            </div>

            {/* 3. Search, Segment Filters & Quick-Start Niche Templates */}
            <div className="mt-6 space-y-3">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-3.5 h-3.5 text-slate-400 dark:text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    data-testid="creator-preset-search"
                    value={presetSearch}
                    onChange={(e) => setPresetSearch(e.target.value)}
                    placeholder="Buscar modelo, ramo ou ferramenta..."
                    className="w-full pl-9 pr-8 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#151c28] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-white/35 focus:outline-none focus:border-[#00bc7d]"
                  />
                  {presetSearch && (
                    <button
                      type="button"
                      aria-label="Limpar busca"
                      onClick={() => setPresetSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {CREATOR_PRESET_SEGMENTS.map((seg) => {
                    const active = presetSegment === seg.id;
                    return (
                      <button
                        key={seg.id}
                        type="button"
                        data-testid={`creator-segment-${seg.id}`}
                        onClick={() => setPresetSegment(seg.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition border cursor-pointer ${
                          active
                            ? 'bg-[#00bc7d] text-white border-[#00bc7d]'
                            : 'bg-white dark:bg-[#151c28] text-slate-600 dark:text-white/70 border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10'
                        }`}
                      >
                        {seg.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {filteredPresets.length === 0 ? (
                <div
                  data-testid="creator-presets-empty"
                  className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#151c28]/60 py-8 px-4 text-center space-y-2"
                >
                  <p className="text-xs font-semibold text-slate-700 dark:text-white/80">
                    Nenhum modelo encontrado para os filtros aplicados.
                  </p>
                  {hasPresetFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setPresetSearch('');
                        setPresetSegment('all');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#00bc7d]/15 text-emerald-700 dark:text-[#00bc7d] border border-[#00bc7d]/30 hover:bg-[#00bc7d]/25 transition cursor-pointer"
                    >
                      Limpar filtros
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {filteredPresets.map((preset) => {
                    const isSelected = selectedPresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`creator-niche-pill-${preset.id}`}
                        onClick={() => handleRequestSelectPreset(preset)}
                        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition border cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-50 dark:bg-white/15 text-emerald-900 dark:text-white border-[#00bc7d] shadow-sm'
                            : 'bg-white dark:bg-[#161c28]/90 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-700 dark:text-white/75 border-slate-200 dark:border-white/10'
                        }`}
                      >
                        {renderNicheIcon(preset.iconName, preset.colorHex)}
                        <span>{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* 3-STEP GUIDED ACTIVATION WIZARD */
          <div className="max-w-4xl mx-auto">
            {/* Horizontal 3-Step Stepper */}
            <div className="flex items-center justify-center gap-2 sm:gap-4 mb-8 flex-wrap">
              <button
                type="button"
                onClick={() => setWizardStep('step1_creating')}
                className="flex items-center gap-2 text-xs sm:text-sm font-semibold cursor-pointer"
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                    wizardStep === 'step1_creating'
                      ? 'bg-[#00bc7d] text-white'
                      : 'bg-[#00bc7d]/20 text-emerald-700 dark:text-[#00bc7d]'
                  }`}
                >
                  {wizardStep === 'step1_creating' ? '1' : <Check className="w-3.5 h-3.5" />}
                </span>
                <span
                  className={
                    wizardStep === 'step1_creating'
                      ? 'text-emerald-700 dark:text-[#00bc7d]'
                      : 'text-slate-600 dark:text-white/70'
                  }
                >
                  Criando agente
                </span>
              </button>

              <div
                className={`w-8 sm:w-14 h-0.5 rounded ${
                  wizardStep !== 'step1_creating'
                    ? 'bg-[#00bc7d]'
                    : 'bg-slate-200 dark:bg-white/15'
                }`}
              />

              <button
                type="button"
                onClick={() => setWizardStep('step2_integrations')}
                className="flex items-center gap-2 text-xs sm:text-sm font-semibold cursor-pointer"
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                    wizardStep === 'step2_integrations'
                      ? 'bg-[#00bc7d] text-white'
                      : wizardStep === 'step3_connect'
                      ? 'bg-[#00bc7d]/20 text-emerald-700 dark:text-[#00bc7d]'
                      : 'bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-white/45'
                  }`}
                >
                  {wizardStep === 'step3_connect' ? <Check className="w-3.5 h-3.5" /> : '2'}
                </span>
                <span
                  className={
                    wizardStep === 'step2_integrations'
                      ? 'text-emerald-700 dark:text-[#00bc7d]'
                      : wizardStep === 'step3_connect'
                      ? 'text-slate-600 dark:text-white/70'
                      : 'text-slate-400 dark:text-white/45'
                  }
                >
                  Conectar integrações
                </span>
              </button>

              <div
                className={`w-8 sm:w-14 h-0.5 rounded ${
                  wizardStep === 'step3_connect'
                    ? 'bg-[#00bc7d]'
                    : 'bg-slate-200 dark:bg-white/15'
                }`}
              />

              <button
                type="button"
                onClick={() => setWizardStep('step3_connect')}
                className="flex items-center gap-2 text-xs sm:text-sm font-semibold cursor-pointer"
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                    wizardStep === 'step3_connect'
                      ? 'bg-[#00bc7d] text-white'
                      : 'bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-white/45'
                  }`}
                >
                  3
                </span>
                <span
                  className={
                    wizardStep === 'step3_connect'
                      ? 'text-emerald-700 dark:text-[#00bc7d]'
                      : 'text-slate-400 dark:text-white/45'
                  }
                >
                  Conectar
                </span>
              </button>
            </div>

            {/* STEP 1 CONTENT: Criando agente */}
            {wizardStep === 'step1_creating' && (
              <div
                data-testid="wizard-step-1"
                className="max-w-lg mx-auto text-center py-10 px-6 rounded-2xl bg-slate-50 dark:bg-[#161c28] border border-slate-200 dark:border-white/10"
              >
                <div
                  className="mx-auto mb-5 w-16 h-16 rounded-2xl border border-slate-200 dark:border-white/15 flex items-center justify-center"
                  style={{ backgroundColor: `${activeMascotPreset.colorHex}22` }}
                >
                  <AgentMascot mascotId={activeMascotPreset.id} size={50} status="digitando" />
                </div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Construindo {agentName}...
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-white/55 mt-1 mb-6">
                  Estruturando o papel ({agentRole}) e vinculando {detectedTools.length} ferramentas detectadas
                </p>

                <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#00bc7d] transition-all duration-300 rounded-full"
                    style={{ width: `${creationProgress}%` }}
                  />
                </div>

                <ul className="mt-5 text-left max-w-xs mx-auto space-y-1.5 text-xs">
                  {[
                    { label: 'Validando identidade e papel', done: creationProgress >= 14 },
                    { label: 'Mapeando ferramentas detectadas', done: creationProgress >= 48 },
                    { label: 'Gerando prompt estruturado', done: creationProgress >= 82 },
                    { label: 'Preparando conexões e agenda', done: creationProgress >= 100 },
                  ].map((item) => (
                    <li
                      key={item.label}
                      className={`flex items-center gap-2 ${
                        item.done
                          ? 'text-emerald-700 dark:text-[#00bc7d] font-medium'
                          : 'text-slate-400 dark:text-white/40'
                      }`}
                    >
                      {item.done ? (
                        <Check className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      )}
                      <span>{item.label}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-6 flex justify-center">
                  <button
                    type="button"
                    data-testid="skip-to-step2-btn"
                    onClick={() => setWizardStep('step2_integrations')}
                    className="text-xs font-semibold text-emerald-700 dark:text-[#00bc7d] hover:underline cursor-pointer"
                  >
                    Avançar para integrações →
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2 CONTENT: Conectar integrações */}
            {wizardStep === 'step2_integrations' && (
              <div data-testid="wizard-step-2" className="space-y-6">
                <p className="text-center text-xs sm:text-sm text-slate-600 dark:text-white/60">
                  Conecte suas ferramentas e fontes da empresa. Clique em um card conectado caso precise desconectá-lo.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Card 1: Mercado Pago */}
                  <div className="rounded-2xl bg-slate-50 dark:bg-[#161c28] border border-slate-200 dark:border-white/10 p-5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-3 mb-4">
                        <div className="w-10 h-10 rounded-xl bg-sky-500/15 dark:bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-600 dark:text-sky-400">
                          <Wallet className="w-5 h-5" />
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                            Mercado Pago
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-white/50">
                            Pagamentos e cobranças
                          </p>
                        </div>
                      </div>

                      <ul className="space-y-2 text-xs text-slate-700 dark:text-white/75 mb-6">
                        <li className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-[#00bc7d] shrink-0" />
                          <span>Pagamentos PIX instantâneos</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-[#00bc7d] shrink-0" />
                          <span>Links de pagamento automáticos</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-[#00bc7d] shrink-0" />
                          <span>Confirmação em tempo real</span>
                        </li>
                      </ul>
                    </div>

                    <button
                      type="button"
                      data-testid="connect-mp-btn"
                      onClick={() => handleConnectIntegration('mp')}
                      className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-2 cursor-pointer ${
                        mpStatus === 'connected'
                          ? 'bg-[#00bc7d]/15 dark:bg-[#00bc7d]/20 text-emerald-700 dark:text-[#00bc7d] border border-[#00bc7d]/40 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 dark:hover:bg-rose-500/15 dark:hover:text-rose-300 dark:hover:border-rose-500/40'
                          : 'bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 dark:bg-white/10 dark:hover:bg-white/15 dark:text-white dark:border-white/10'
                      }`}
                    >
                      {mpStatus === 'connecting' ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Conectando...</span>
                        </>
                      ) : mpStatus === 'connected' ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Conectado (desconectar)</span>
                        </>
                      ) : (
                        <span>Conectar agora</span>
                      )}
                    </button>
                  </div>

                  {/* Card 2: Google Calendar */}
                  <div className="relative rounded-2xl p-[1.5px] bg-gradient-to-r from-[#00bc7d] via-sky-500 to-pink-500 shadow-lg">
                    <div className="h-full rounded-2xl bg-white dark:bg-[#161c28] p-5 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-3 mb-4">
                          <div className="w-10 h-10 rounded-xl bg-blue-500/15 dark:bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-blue-600 dark:text-blue-400">
                            <Calendar className="w-5 h-5" />
                          </div>
                          <div>
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                              Google Calendar
                            </h4>
                            <p className="text-xs text-slate-500 dark:text-white/50">
                              Agendamento de compromissos
                            </p>
                          </div>
                        </div>

                        <ul className="space-y-2 text-xs text-slate-700 dark:text-white/75 mb-6">
                          <li className="flex items-center gap-2">
                            <Check className="w-3.5 h-3.5 text-[#00bc7d] shrink-0" />
                            <span>Agendamentos automáticos</span>
                          </li>
                          <li className="flex items-center gap-2">
                            <Check className="w-3.5 h-3.5 text-[#00bc7d] shrink-0" />
                            <span>Lembretes inteligentes</span>
                          </li>
                          <li className="flex items-center gap-2">
                            <Check className="w-3.5 h-3.5 text-[#00bc7d] shrink-0" />
                            <span>Sincronização em tempo real</span>
                          </li>
                        </ul>
                      </div>

                      <button
                        type="button"
                        data-testid="connect-gcal-btn"
                        onClick={() => handleConnectIntegration('gcal')}
                        className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-2 cursor-pointer ${
                          gcalStatus === 'connected'
                            ? 'bg-[#00bc7d]/15 dark:bg-[#00bc7d]/20 text-emerald-700 dark:text-[#00bc7d] border border-[#00bc7d]/40 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 dark:hover:bg-rose-500/15 dark:hover:text-rose-300 dark:hover:border-rose-500/40'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 dark:bg-white/10 dark:hover:bg-white/15 dark:text-white dark:border-white/10'
                        }`}
                      >
                        {gcalStatus === 'connecting' ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Conectando...</span>
                          </>
                        ) : gcalStatus === 'connected' ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Conectado (desconectar)</span>
                          </>
                        ) : (
                          <span>Conectar agora</span>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Card 3: Fontes da Empresa */}
                  <div className="rounded-2xl bg-slate-50 dark:bg-[#161c28] border border-slate-200 dark:border-white/10 p-5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-3 mb-4">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/15 dark:bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-700 dark:text-[#00bc7d]">
                          <Globe className="w-5 h-5" />
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                            Fontes da Empresa
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-white/50">
                            Site, Redes Sociais e PDFs
                          </p>
                        </div>
                      </div>

                      <ul className="space-y-2 text-xs text-slate-700 dark:text-white/75 mb-6">
                        <li className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-[#00bc7d] shrink-0" />
                          <span>Varredura do site e Instagram</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-[#00bc7d] shrink-0" />
                          <span>Catálogo, FAQ e documentos ativos</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-[#00bc7d] shrink-0" />
                          <span>Respostas 100% fiéis à empresa</span>
                        </li>
                      </ul>
                    </div>

                    <button
                      type="button"
                      data-testid="connect-sources-btn"
                      onClick={() => handleConnectIntegration('sources')}
                      className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-2 cursor-pointer ${
                        sourcesStatus === 'connected'
                          ? 'bg-[#00bc7d]/15 dark:bg-[#00bc7d]/20 text-emerald-700 dark:text-[#00bc7d] border border-[#00bc7d]/40 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 dark:hover:bg-rose-500/15 dark:hover:text-rose-300 dark:hover:border-rose-500/40'
                          : 'bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 dark:bg-white/10 dark:hover:bg-white/15 dark:text-white dark:border-white/10'
                      }`}
                    >
                      {sourcesStatus === 'connecting' ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Sincronizando...</span>
                        </>
                      ) : sourcesStatus === 'connected' ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Conectadas (desconectar)</span>
                        </>
                      ) : (
                        <span>Conectar agora</span>
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    data-testid="proceed-to-step3-btn"
                    onClick={() => setWizardStep('step3_connect')}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#00bc7d] hover:bg-[#00a870] text-white font-bold text-xs sm:text-sm shadow-lg shadow-[#00bc7d]/25 transition cursor-pointer"
                  >
                    <span>Continuar para Conectar WhatsApp</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3 CONTENT: Conectar WhatsApp & Ativar Agente */}
            {wizardStep === 'step3_connect' && (
              <div data-testid="wizard-step-3" className="max-w-lg mx-auto">
                <div className="rounded-3xl bg-slate-50 dark:bg-[#161c28] border border-slate-200 dark:border-white/10 p-5 sm:p-8 text-center shadow-lg dark:shadow-2xl">
                  <div className="mx-auto mb-3 w-12 h-12 rounded-full bg-[#00bc7d]/15 dark:bg-[#00bc7d]/20 border border-[#00bc7d]/40 flex items-center justify-center text-emerald-700 dark:text-[#00bc7d]">
                    <MessageCircle className="w-6 h-6" />
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                    Conectar WhatsApp
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-white/55 mt-1">
                    {whatsappConnected
                      ? 'Sessão WhatsApp conectada! Seu agente está pronto para ser ativado.'
                      : 'Escaneie esse QR code para se conectar e ativar seu agente'}
                  </p>

                  {/* QR Code Card (always crisp white for camera scanning) */}
                  <div className="my-5 mx-auto w-48 h-48 rounded-2xl bg-white p-3.5 shadow-md border border-slate-200 flex items-center justify-center">
                    {whatsappQrDataUrl ? (
                      <img
                        src={whatsappQrDataUrl}
                        alt="QR Code WhatsApp"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <QrMatrix
                          value={`https://app.zapsaaspro.com.br/connect/${encodeURIComponent(companyName)}`}
                          size={160}
                          label="QR Code de conexão WhatsApp"
                        />
                      </div>
                    )}
                  </div>

                  {/* Activation Mode Selector */}
                  {platformConfig.agentTeam.length > 0 && (
                    <div className="mb-4 grid grid-cols-1 sm:grid-cols-2 gap-2 text-left">
                      <button
                        type="button"
                        data-testid="activation-mode-replace"
                        onClick={() => setActivationMode('replace_entry')}
                        className={`rounded-xl border p-2.5 text-xs transition cursor-pointer ${
                          activationMode === 'replace_entry'
                            ? 'bg-emerald-50 dark:bg-[#00bc7d]/15 border-[#00bc7d] text-slate-900 dark:text-white'
                            : 'bg-white dark:bg-[#0d1117]/70 border-slate-200 dark:border-white/10 text-slate-600 dark:text-white/70'
                        }`}
                      >
                        <div className="font-bold">Agente principal</div>
                        <div className="text-[10px] opacity-75 mt-0.5">
                          Assume o primeiro atendimento
                        </div>
                      </button>
                      <button
                        type="button"
                        data-testid="activation-mode-specialist"
                        onClick={() => setActivationMode('add_specialist')}
                        className={`rounded-xl border p-2.5 text-xs transition cursor-pointer ${
                          activationMode === 'add_specialist'
                            ? 'bg-emerald-50 dark:bg-[#00bc7d]/15 border-[#00bc7d] text-slate-900 dark:text-white'
                            : 'bg-white dark:bg-[#0d1117]/70 border-slate-200 dark:border-white/10 text-slate-600 dark:text-white/70'
                        }`}
                      >
                        <div className="font-bold">Especialista</div>
                        <div className="text-[10px] opacity-75 mt-0.5">
                          Mantém a recepção atual
                        </div>
                      </button>
                    </div>
                  )}

                  {/* Summary Card */}
                  <div className="mb-5 text-left rounded-2xl bg-white dark:bg-[#0d1117]/90 border border-slate-200 dark:border-white/10 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500 dark:text-white/50">Agente &amp; Mascote:</span>
                      <span className="inline-flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                        <AgentMascot mascotId={activeMascotPreset.id} size={26} status="respondendo" />
                        <span>
                          {agentName} · {activeMascotPreset.name}
                        </span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500 dark:text-white/50">Papel:</span>
                      <span className="font-semibold text-slate-800 dark:text-white/90 text-right">
                        {agentRole}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500 dark:text-white/50">Ferramentas ativas:</span>
                      <span className="font-semibold text-emerald-700 dark:text-[#00bc7d] text-right">
                        {detectedTools.length > 0
                          ? detectedTools.map((d) => d.selectedOption.name).join(', ')
                          : 'Padrão do estúdio'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500 dark:text-white/50">Fontes da empresa:</span>
                      <span className="text-slate-700 dark:text-white/80 text-right truncate max-w-[220px]">
                        {websiteUrl || instagramHandle
                          ? `${websiteUrl || ''} ${instagramHandle || ''}`.trim()
                          : 'Base de Conhecimento & Catálogo IA'}
                      </span>
                    </div>
                  </div>

                  {/* Activation Error Banner */}
                  {activationError && (
                    <div
                      role="alert"
                      data-testid="creator-activation-error"
                      className="mb-4 rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 p-3 text-left text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{activationError}</span>
                    </div>
                  )}

                  {!activatedResult ? (
                    <button
                      type="button"
                      data-testid="activate-created-agent-btn"
                      disabled={isActivating || summaryMetrics.teamLimitReached}
                      onClick={handleRequestFinalActivate}
                      className="w-full py-3.5 px-6 rounded-xl bg-[#00bc7d] hover:bg-[#00a870] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm shadow-lg shadow-[#00bc7d]/30 transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {isActivating ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Ativando Agente...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Ativar Agente Agora (&lt; 2 min)</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <div
                      data-testid="agent-activated-banner"
                      className="rounded-2xl bg-emerald-50 dark:bg-[#00bc7d]/15 border border-[#00bc7d]/40 p-4 text-left space-y-3"
                    >
                      <div className="flex items-center gap-2 text-emerald-700 dark:text-[#00bc7d] font-bold text-sm">
                        <CheckCircle2 className="w-5 h-5 shrink-0" />
                        <span>Agente "{activatedResult.newAgentMember.name}" ativado no painel!</span>
                      </div>
                      <ul className="space-y-1 text-xs text-slate-700 dark:text-white/80 pl-1">
                        {activatedResult.summaryBullets.map((b, i) => (
                          <li key={i} className="flex items-center gap-1.5">
                            <Check className="w-3 h-3 text-[#00bc7d] shrink-0" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                      <div className="pt-2 flex flex-wrap items-center gap-2">
                        {onOpenLiveTest && (
                          <button
                            type="button"
                            data-testid="test-created-agent-btn"
                            onClick={() =>
                              onOpenLiveTest(
                                'Olá! Gostaria de conhecer as opções disponíveis e agendar um horário.'
                              )
                            }
                            className="flex-1 py-2.5 px-4 rounded-xl bg-[#00bc7d] hover:bg-[#00a870] text-white font-bold text-xs text-center transition cursor-pointer"
                          >
                            Testar Agente no Simulador ao Vivo →
                          </button>
                        )}
                        {onSwitchToCardsView && (
                          <button
                            type="button"
                            data-testid="view-agent-cards-btn"
                            onClick={onSwitchToCardsView}
                            className="py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 dark:bg-white/10 dark:hover:bg-white/15 dark:text-white dark:border-transparent font-semibold text-xs transition cursor-pointer"
                          >
                            Ver Meus Agentes
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
