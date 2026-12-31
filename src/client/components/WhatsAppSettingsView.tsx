import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BellRing,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Globe,
  Info,
  KeyRound,
  LogOut,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  Search,
  ShoppingBag,
  Sparkles,
  Volume2,
  Webhook,
} from 'lucide-react';
import {
  TTS_SPEED_MAX,
  TTS_SPEED_MIN,
  TTS_SPEED_PRESETS,
  TTS_VOICE_TONE_SPECS,
  clampTtsSpeed,
  describeTtsSpeed,
  type BotSettings,
  type TtsVoiceName,
  type TtsVoiceTone,
  type WhatsAppSession,
} from '../../shared/consortium';
import type { TenantRecord } from '../../shared/tenants';
import type {
  TenantKnowledgeBase,
  TenantKnowledgeInput,
} from '../../shared/tenantKnowledge';
import {
  createDefaultWhatsAppBotModeConfig,
  type BotCommandLogEntry,
  type WhatsAppBotModeConfig,
  type WhatsAppBotModeUpdateInput,
} from '../../shared/whatsappBotMode';
import {
  downloadCsvFile,
  exportWhatsAppSessionsToCsv,
  filterWhatsAppSessions,
} from '../../shared/integrationsHardening';
import {
  DEFAULT_TENANT_URGENT_ALERT_CONFIG,
  computeWhatsAppOnboardingChecklist,
  countActiveAlertChannels,
  countActiveAlertRules,
  type OnboardingChecklistStep,
  type TenantAlertHistoryEntry,
  type TenantUrgentAlertConfig,
} from '../../shared/tenantAlerts';
import { playTenantUrgentAlertSound } from '../utils/urgentAlerts';
import {
  getPairingGuideStorageKey,
  shouldShowFirstAccessGuide,
  type PairingGuideMethod,
} from '../../shared/whatsappPairingGuide';
import { MascotDuo } from './BrandMascots';
import { GuidedConfigModal, type GuidedModalStep } from './GuidedConfigModal';
import { TenantAlertsConfigPanel } from './TenantAlertsConfigPanel';
import { TenantIntelligencePanel } from './TenantIntelligencePanel';
import { WhatsAppBotModePanel } from './WhatsAppBotModePanel';
import { WhatsAppPairingGuideModal } from './WhatsAppPairingGuideModal';

interface WhatsAppSettingsViewProps {
  sessions: WhatsAppSession[];
  settings: BotSettings;
  activeTenant?: TenantRecord;
  whatsappBotMode?: WhatsAppBotModeConfig;
  geminiConfigured: boolean;
  onSaveBotMode?: (payload: WhatsAppBotModeUpdateInput) => Promise<WhatsAppBotModeConfig>;
  onTestBotCommanderCommand?: (payload: {
    commanderPhone: string;
    text: string;
  }) => Promise<{ replyText: string; logEntry: BotCommandLogEntry }>;
  onDeleteCommanderInstruction?: (index: number) => Promise<void>;
  onCreateSession: (payload: { name: string; phone: string }) => Promise<void>;
  onUpdateSession: (
    id: string,
    action: 'connect' | 'disconnect' | 'refresh_qr' | 'logout' | 'set_account_type',
    pairingPhone?: string,
    accountType?: 'business' | 'personal',
  ) => Promise<void>;
  onSaveSettings: (settings: Partial<BotSettings>) => Promise<void>;
  onSaveTenantKnowledge?: (tenantId: string, profile: TenantKnowledgeInput) => Promise<void>;
  onScanTenantKnowledge?: (
    tenantId: string,
    profile?: TenantKnowledgeInput,
  ) => Promise<TenantKnowledgeBase>;
  onDeleteTenantKnowledgeSource?: (tenantId: string, sourceId: string) => Promise<void>;
  onClearTenantKnowledgeSources?: (tenantId: string) => Promise<void>;
  onPreviewTts: (payload: {
    voice: TtsVoiceName;
    tone: TtsVoiceTone;
    speed: number;
    text?: string;
  }) => Promise<{ audioUrl: string; mimeType: string }>;
  onOpenApiKeys?: () => void;
  onOpenCatalog?: () => void;
  onOpenWebhooks?: () => void;
  alertConfig?: TenantUrgentAlertConfig;
  onChangeAlertConfig?: (next: TenantUrgentAlertConfig) => void;
  alertHistory?: TenantAlertHistoryEntry[];
  onClearAlertHistory?: () => void;
  onTestAlertWebhook?: (url: string) => Promise<{
    ok: boolean;
    status: number | null;
    latencyMs: number;
    error?: string;
  }>;
  failedWebhooksCount?: number;
}

type ActiveModalId = 'bot_mode' | 'sessions' | 'assistant' | 'knowledge' | null;
type SettingsTabId = 'guia' | 'alertas' | 'atalhos';

const STATUS_LABELS: Record<WhatsAppSession['status'], { label: string; tone: string }> = {
  conectado: { label: 'Conectado (Baileys ativo)', tone: 'text-emerald-700' },
  aguardando_qr: { label: 'Aguardando leitura QR / Código', tone: 'text-amber-700' },
  conectando: { label: 'Conectando ao WhatsApp...', tone: 'text-slate-600' },
  desconectado: { label: 'Desconectado', tone: 'text-slate-500' },
};

const SESSION_STEPS: GuidedModalStep[] = [
  {
    id: 'pair',
    label: 'Conectar WhatsApp',
    description: 'Escaneie o QR Code oficial ou gere o código de 8 dígitos na linha principal.',
  },
  {
    id: 'extra',
    label: 'Adicionar números extras',
    description: 'Cadastre sessões adicionais para filiais ou equipes separadas (opcional).',
  },
];

const ASSISTANT_STEPS: GuidedModalStep[] = [
  {
    id: 'identity',
    label: 'Identidade e Prompt',
    description: 'Defina nome da empresa, nicho, modelo Gemini e instruções principais da IA.',
  },
  {
    id: 'voice',
    label: 'Voz IA e Áudio PTT',
    description: 'Escolha a voz, o tom de fala, a velocidade e ouça uma prévia real antes de salvar.',
  },
  {
    id: 'behavior',
    label: 'Regras no WhatsApp',
    description: 'Ajuste resposta em áudio, simulação de digitação, grupos, follow-up e URL pública.',
  },
];

export function WhatsAppSettingsView({
  sessions,
  settings,
  activeTenant,
  whatsappBotMode,
  geminiConfigured,
  onSaveBotMode,
  onTestBotCommanderCommand,
  onDeleteCommanderInstruction,
  onCreateSession,
  onUpdateSession,
  onSaveSettings,
  onSaveTenantKnowledge,
  onScanTenantKnowledge,
  onDeleteTenantKnowledgeSource,
  onClearTenantKnowledgeSources,
  onPreviewTts,
  onOpenApiKeys,
  onOpenCatalog,
  onOpenWebhooks,
  alertConfig,
  onChangeAlertConfig,
  alertHistory = [],
  onClearAlertHistory,
  onTestAlertWebhook,
  failedWebhooksCount = 0,
}: WhatsAppSettingsViewProps) {
  const effectiveBotMode =
    whatsappBotMode ?? activeTenant?.whatsappBotMode ?? createDefaultWhatsAppBotModeConfig('own_number');

  const [activeTab, setActiveTab] = useState<SettingsTabId>('guia');
  const [checklistExpanded, setChecklistExpanded] = useState(false);
  const [activeModal, setActiveModal] = useState<ActiveModalId>(null);
  const [modalStep, setModalStep] = useState(0);
  const [pairingGuideOpen, setPairingGuideOpen] = useState(false);
  const [pairingGuideFirstAccess, setPairingGuideFirstAccess] = useState(false);

  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [pairingInputs, setPairingInputs] = useState<Record<string, string>>({});
  const [busySessionId, setBusySessionId] = useState<string | null>(null);
  const [creatingSession, setCreatingSession] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sessionFeedback, setSessionFeedback] = useState<string | null>(null);
  const [sessionSearch, setSessionSearch] = useState('');
  const [sessionStatusFilter, setSessionStatusFilter] = useState<'todos' | 'conectadas' | 'pendentes'>('todos');
  const [pendingSessionConfirm, setPendingSessionConfirm] = useState<{
    session: WhatsAppSession;
    action: 'disconnect' | 'logout';
  } | null>(null);

  const [companyName, setCompanyName] = useState(settings.companyName);
  const [botNiche, setBotNiche] = useState(settings.botNiche);
  const [geminiModel, setGeminiModel] = useState(settings.geminiModel);
  const [ttsVoice, setTtsVoice] = useState<TtsVoiceName>(settings.ttsVoice);
  const [ttsTone, setTtsTone] = useState<TtsVoiceTone>(settings.ttsTone ?? 'consultivo');
  const [ttsSpeed, setTtsSpeed] = useState<number>(clampTtsSpeed(settings.ttsSpeed ?? 1.0));
  const [systemPrompt, setSystemPrompt] = useState(settings.systemPrompt);
  const [simulateTyping, setSimulateTyping] = useState(settings.simulateTyping);
  const [replyAudioWithAudio, setReplyAudioWithAudio] = useState(settings.replyAudioWithAudio);
  const [ignoreGroups, setIgnoreGroups] = useState(settings.ignoreGroups);
  const [autoFollowUpHours, setAutoFollowUpHours] = useState(settings.autoFollowUpHours);
  const [publicBaseUrl, setPublicBaseUrl] = useState(settings.publicBaseUrl);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewAudioUrl, setPreviewAudioUrl] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const filteredSessions = useMemo(
    () =>
      filterWhatsAppSessions(sessions, {
        search: sessionSearch,
        status: sessionStatusFilter,
      }),
    [sessions, sessionSearch, sessionStatusFilter],
  );

  useEffect(() => {
    setCompanyName(settings.companyName);
    setBotNiche(settings.botNiche);
    setGeminiModel(settings.geminiModel);
    setTtsVoice(settings.ttsVoice);
    setTtsTone(settings.ttsTone ?? 'consultivo');
    setTtsSpeed(clampTtsSpeed(settings.ttsSpeed ?? 1.0));
    setSystemPrompt(settings.systemPrompt);
    setSimulateTyping(settings.simulateTyping);
    setReplyAudioWithAudio(settings.replyAudioWithAudio);
    setIgnoreGroups(settings.ignoreGroups);
    setAutoFollowUpHours(settings.autoFollowUpHours);
    setPublicBaseUrl(settings.publicBaseUrl);
  }, [settings]);

  const openModal = (id: ActiveModalId, initialStep = 0) => {
    setActiveModal(id);
    setModalStep(initialStep);
    setSettingsSaved(false);
    setSettingsError(null);
    setSessionError(null);
    setSessionFeedback(null);
    setPendingSessionConfirm(null);
  };

  const closeModal = () => {
    setActiveModal(null);
    setModalStep(0);
    setPendingSessionConfirm(null);
  };

  const handleSessionAction = async (
    id: string,
    action: 'connect' | 'disconnect' | 'refresh_qr' | 'logout' | 'set_account_type',
    pairingPhone?: string,
    accountType?: 'business' | 'personal',
  ) => {
    setBusySessionId(id);
    setSessionError(null);
    setSessionFeedback(null);
    try {
      await onUpdateSession(id, action, pairingPhone, accountType);
      if (action === 'disconnect') setSessionFeedback('Sessão desconectada.');
      if (action === 'logout') setSessionFeedback('Sessão limpa com sucesso.');
    } catch (err) {
      setSessionError(err instanceof Error ? err.message : 'Erro ao atualizar conexão WhatsApp.');
    } finally {
      setBusySessionId(null);
    }
  };

  const confirmSessionAction = async () => {
    if (!pendingSessionConfirm) return;
    const { session, action } = pendingSessionConfirm;
    setPendingSessionConfirm(null);
    await handleSessionAction(session.id, action);
  };

  const handleExportSessionsCsv = () => {
    const csv = exportWhatsAppSessionsToCsv(filteredSessions);
    downloadCsvFile(`sessoes-whatsapp-${activeTenant?.slug ?? 'tenant'}.csv`, csv);
    setSessionFeedback(`Exportadas ${filteredSessions.length} sessão(ões) para CSV.`);
  };

  const handleAddSession = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setSessionError('Informe o nome da nova sessão WhatsApp.');
      return;
    }
    setCreatingSession(true);
    setSessionError(null);
    setSessionFeedback(null);
    try {
      await onCreateSession({ name: newName.trim(), phone: newPhone.trim() });
      setNewName('');
      setNewPhone('');
      setSessionFeedback('Nova sessão criada com sucesso.');
      setModalStep(0);
    } catch (err) {
      setSessionError(
        err instanceof Error ? err.message : 'Não foi possível criar a nova sessão WhatsApp.',
      );
    } finally {
      setCreatingSession(false);
    }
  };

  const saveAssistantSettings = async () => {
    setSavingSettings(true);
    setSettingsSaved(false);
    setSettingsError(null);
    try {
      await onSaveSettings({
        companyName,
        botNiche,
        geminiModel,
        ttsVoice,
        ttsTone,
        ttsSpeed: clampTtsSpeed(ttsSpeed),
        systemPrompt,
        simulateTyping,
        replyAudioWithAudio,
        ignoreGroups,
        autoFollowUpHours,
        publicBaseUrl,
      });
      setSettingsSaved(true);
    } catch (err) {
      setSettingsError(
        err instanceof Error ? err.message : 'Erro ao salvar configurações do assistente.',
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const handlePreviewVoice = async () => {
    setPreviewLoading(true);
    setPreviewError(null);
    setPreviewAudioUrl(null);
    try {
      const result = await onPreviewTts({
        voice: ttsVoice,
        tone: ttsTone,
        speed: clampTtsSpeed(ttsSpeed),
      });
      setPreviewAudioUrl(result.audioUrl);
    } catch (err) {
      setPreviewError(
        err instanceof Error
          ? err.message
          : 'Não foi possível gerar o áudio de teste. Verifique se há uma chave do Google Gemini em Chaves de API.',
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  const connectedSessions = sessions.filter((s) => s.status === 'conectado');
  const primarySession = sessions[0];
  const toneLabel = TTS_VOICE_TONE_SPECS.find((t) => t.id === ttsTone)?.label ?? ttsTone;
  const scannedSourcesCount = activeTenant?.knowledgeBase?.sources?.length ?? 0;
  const hasBotModeHandlers = Boolean(
    onSaveBotMode && onTestBotCommanderCommand && onDeleteCommanderInstruction,
  );
  const hasKnowledgeHandlers = Boolean(
    activeTenant && onSaveTenantKnowledge && onScanTenantKnowledge,
  );

  const effectiveAlertConfig = alertConfig ?? DEFAULT_TENANT_URGENT_ALERT_CONFIG;
  const activeAlertChannels = countActiveAlertChannels(effectiveAlertConfig);
  const activeAlertRules = countActiveAlertRules(effectiveAlertConfig);

  const tenantGuideKey = getPairingGuideStorageKey(activeTenant?.id ?? 'default');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let seenRaw: string | null = null;
    try {
      seenRaw = window.localStorage.getItem(tenantGuideKey);
    } catch {
      return;
    }
    if (!shouldShowFirstAccessGuide({ seenRaw, connectedSessionsCount: connectedSessions.length })) {
      return;
    }
    const timer = window.setTimeout(() => {
      setPairingGuideFirstAccess(true);
      setPairingGuideOpen(true);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [tenantGuideKey, connectedSessions.length]);

  const markPairingGuideSeen = () => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(tenantGuideKey, '1');
    } catch {
      // ignore storage errors
    }
  };

  const openPairingGuideManually = () => {
    setPairingGuideFirstAccess(false);
    setPairingGuideOpen(true);
  };

  const closePairingGuide = () => {
    markPairingGuideSeen();
    setPairingGuideOpen(false);
  };

  const startPairingFromGuide = (method: PairingGuideMethod) => {
    markPairingGuideSeen();
    setPairingGuideOpen(false);
    openModal('sessions', 0);
    if (method === 'code' && primarySession?.id) {
      window.setTimeout(() => {
        document.getElementById(`pair-${primarySession.id}`)?.focus();
      }, 220);
    }
  };

  const onboardingChecklist = useMemo(
    () =>
      computeWhatsAppOnboardingChecklist({
        hasBotModeConfigured:
          effectiveBotMode.mode === 'own_number' || effectiveBotMode.commanderNumbers.length > 0,
        connectedSessionsCount: connectedSessions.length,
        geminiConfigured,
        hasKnowledgeSources: scannedSourcesCount > 0,
        activeAlertChannelsCount: activeAlertChannels,
      }),
    [
      effectiveBotMode.mode,
      effectiveBotMode.commanderNumbers.length,
      connectedSessions.length,
      geminiConfigured,
      scannedSourcesCount,
      activeAlertChannels,
    ],
  );

  const runOnboardingStep = (stepId: OnboardingChecklistStep['id']) => {
    if (stepId === 'bot_mode') openModal('bot_mode');
    else if (stepId === 'whatsapp_connect') openModal('sessions', 0);
    else if (stepId === 'ai_voice') openModal('assistant', 0);
    else if (stepId === 'company_knowledge') openModal('knowledge');
    else if (stepId === 'urgent_alerts') setActiveTab('alertas');
  };

  const nextOnboardingStep = onboardingChecklist.nextStepId
    ? onboardingChecklist.steps.find((s) => s.id === onboardingChecklist.nextStepId) ?? null
    : null;

  return (
    <div className="space-y-4">
      {/* Compact Configuration Header */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Central de Configuração — WhatsApp e IA
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Checklist guiado, conexão rápida e alertas urgentes por tenant.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300 shrink-0 font-mono tabular-nums">
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {onboardingChecklist.completedCount}/{onboardingChecklist.totalCount} passos
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
          <span className={connectedSessions.length > 0 ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-amber-700 dark:text-amber-400 font-medium'}>
            {connectedSessions.length}/{sessions.length} WhatsApp
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
          <span className={geminiConfigured ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-slate-500 dark:text-slate-400'}>
            {geminiConfigured ? 'IA pronta' : 'IA sem chave'}
          </span>
        </div>
      </section>

      {/* Compact 3-Tab Mobile Navigation */}
      <nav
        aria-label="Seções de configuração do WhatsApp"
        data-testid="whatsapp-settings-tabs"
        className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto no-scrollbar"
      >
        {(
          [
            {
              id: 'guia' as const,
              shortLabel: 'Guia',
              fullLabel: 'Guia & Conexão',
              meta: `${onboardingChecklist.percent}%`,
            },
            {
              id: 'alertas' as const,
              shortLabel: 'Alertas',
              fullLabel: 'Alertas',
              meta: `${activeAlertChannels}C·${activeAlertRules}R`,
            },
            {
              id: 'atalhos' as const,
              shortLabel: 'Atalhos',
              fullLabel: 'Atalhos & API',
              meta: failedWebhooksCount > 0 ? `${failedWebhooksCount}!` : undefined,
            },
          ]
        ).map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`whatsapp-tab-${tab.id}`}
              aria-pressed={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 min-w-0 min-h-[40px] px-2 sm:px-3 py-2 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                isActive
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-2xs border border-slate-200/80 dark:border-slate-700'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-transparent'
              }`}
            >
              {tab.id === 'alertas' && <BellRing className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />}
              <span className="sm:hidden">{tab.shortLabel}</span>
              <span className="hidden sm:inline">{tab.fullLabel}</span>
              {tab.meta && (
                <span
                  className={`text-[10px] sm:text-[11px] font-mono tabular-nums ${
                    tab.id === 'atalhos' && failedWebhooksCount > 0
                      ? 'text-red-600 dark:text-red-400 font-bold'
                      : isActive
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {tab.meta}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* TAB 1: Guia & Conexão */}
      {activeTab === 'guia' && (
        <div className="space-y-4">
          {/* Guided Onboarding Progress Card */}
          <section
            data-testid="whatsapp-onboarding-card"
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {onboardingChecklist.allDone
                      ? 'Onboarding concluído — operação pronta'
                      : 'Progresso da primeira conexão'}
                  </span>
                  <span className="text-xs font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                    {onboardingChecklist.completedCount}/{onboardingChecklist.totalCount} · {onboardingChecklist.percent}%
                  </span>
                </div>
                <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 dark:bg-emerald-500 rounded-full transition-all duration-300"
                    style={{ width: `${onboardingChecklist.percent}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="open-whatsapp-pairing-guide"
                  onClick={openPairingGuideManually}
                  className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  <MascotDuo size={20} className="shrink-0" />
                  <span>Guia animado</span>
                </button>
                {nextOnboardingStep && (
                  <button
                    type="button"
                    data-testid="whatsapp-onboarding-next-step"
                    onClick={() => runOnboardingStep(nextOnboardingStep.id)}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[40px] text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap cursor-pointer"
                  >
                    {nextOnboardingStep.actionLabel}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  data-testid="whatsapp-onboarding-toggle-steps"
                  aria-expanded={checklistExpanded}
                  onClick={() => setChecklistExpanded((prev) => !prev)}
                  className="inline-flex items-center justify-center gap-1 px-3 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  <span>{checklistExpanded ? 'Ocultar' : 'Passos'}</span>
                  {checklistExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {checklistExpanded && (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 pt-1 border-t border-slate-100 dark:border-slate-800">
                {onboardingChecklist.steps.map((step, idx) => (
                  <li
                    key={step.id}
                    className="py-2.5 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-mono shrink-0 mt-0.5 ${
                          step.done
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {step.done ? <Check className="w-3 h-3" /> : idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`text-xs font-semibold ${
                            step.done
                              ? 'text-slate-500 dark:text-slate-400 line-through'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {step.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {step.shortDesc}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => runOnboardingStep(step.id)}
                      className="shrink-0 px-2.5 sm:px-3 min-h-[36px] text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md whitespace-nowrap cursor-pointer"
                    >
                      {step.done ? 'Revisar' : step.actionLabel}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* 2x2 Compact Module Hub */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
            {/* Card 1: Bot Operation Mode */}
            {hasBotModeHandlers && (
              <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-3.5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                        <Bot className="w-4.5 h-4.5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          Modo de Operação &amp; Comandantes
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {effectiveBotMode.mode === 'dedicated_bot'
                            ? `Número exclusivo · ${(effectiveBotMode.commanderNumbers ?? []).length}/3 comandantes`
                            : 'Conectado no próprio número comercial'}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                      {effectiveBotMode.mode === 'dedicated_bot' ? 'Bot Exclusivo' : 'Próprio Número'}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Escolha entre atender no seu número atual ou usar um chip dedicado controlado via WhatsApp por até 3 comandantes.
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {(effectiveBotMode.commanderInstructions ?? []).length} instrução(ões)
                  </span>
                  <button
                    type="button"
                    data-testid="open-whatsapp-modal-bot_mode"
                    onClick={() => openModal('bot_mode')}
                    className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Configurar modo
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            )}

            {/* Card 2: WhatsApp Real Connection */}
            <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-3.5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <QrCode className="w-4.5 h-4.5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Conexão WhatsApp Real (QR Code)
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                        {primarySession?.connectedPhone || primarySession?.phone || 'Aguardando pareamento'}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                      connectedSessions.length > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {connectedSessions.length > 0
                      ? `${connectedSessions.length} conectada(s)`
                      : 'Desconectado'}
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Pareie via QR Code ou código de 8 dígitos (ideal no celular), defina conta Business ou Pessoal e gerencie linhas.
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {sessions.length} sessão(ões) · {primarySession?.messagesToday ?? 0} msgs
                </span>
                <button
                  type="button"
                  data-testid="open-whatsapp-modal-sessions"
                  onClick={() => openModal('sessions', 0)}
                  className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  {connectedSessions.length > 0 ? 'Gerenciar conexão' : 'Conectar WhatsApp'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>

            {/* Card 3: Multimodal AI, Prompt & Voice */}
            <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-3.5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                      <Volume2 className="w-4.5 h-4.5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Assistente IA, Prompt &amp; Voz (Áudio PTT)
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                        {ttsVoice} · {toneLabel} · {ttsSpeed.toFixed(2)}x
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                      geminiConfigured ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {geminiConfigured ? 'IA pronta' : 'Sem chave IA'}
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Personalize o prompt do agente, escolha o modelo Gemini, teste a voz dos áudios PTT e ajuste digitação e follow-up.
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                  {geminiModel}
                </span>
                <button
                  type="button"
                  data-testid="open-whatsapp-modal-assistant"
                  onClick={() => openModal('assistant', 0)}
                  className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  Configurar IA e Voz
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>

            {/* Card 4: Company Intelligence */}
            {hasKnowledgeHandlers && (
              <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-3.5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                        <Globe className="w-4.5 h-4.5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          Inteligência da Empresa (Site &amp; Redes)
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {activeTenant?.knowledgeBase?.profile?.websiteUrl ||
                            'Treinamento automático a partir do site e redes'}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                        scannedSourcesCount > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {scannedSourcesCount > 0 ? `${scannedSourcesCount} fonte(s)` : 'Pendente'}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Informe seu site, Instagram e links oficiais para a IA aprender seus produtos, serviços e diferenciais.
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    Dossiê automático
                  </span>
                  <button
                    type="button"
                    data-testid="open-whatsapp-modal-knowledge"
                    onClick={() => openModal('knowledge')}
                    className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Configurar base
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Alertas Urgentes por Tenant */}
      {activeTab === 'alertas' && (
        <TenantAlertsConfigPanel
          tenantId={activeTenant?.id ?? 'default'}
          tenantName={activeTenant?.companyName ?? 'Tenant'}
          config={effectiveAlertConfig}
          onChangeConfig={(next) => onChangeAlertConfig?.(next)}
          alertHistory={alertHistory}
          onClearHistory={() => onClearAlertHistory?.()}
          onTestWebhook={async (url) => {
            if (!onTestAlertWebhook) {
              return {
                ok: false,
                status: null,
                latencyMs: 0,
                error: 'Envio de webhook não configurado nesta tela.',
              };
            }
            return onTestAlertWebhook(url);
          }}
          onPreviewSound={() => playTenantUrgentAlertSound({ forcePreview: true })}
        />
      )}

      {/* TAB 3: Atalhos & API */}
      {activeTab === 'atalhos' && (
        <div className="space-y-4" data-testid="whatsapp-shortcuts-panel">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center">
                  <KeyRound className="w-4.5 h-4.5" />
                </div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Chaves de API (Gemini)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {geminiConfigured
                    ? 'Chave configurada e pronta para responder e gerar áudios PTT.'
                    : 'Adicione uma chave Gemini para ativar IA e prévia de voz.'}
                </p>
              </div>
              {onOpenApiKeys && (
                <button
                  type="button"
                  onClick={onOpenApiKeys}
                  className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
                >
                  Abrir Chaves de API
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </article>

            <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center">
                  <ShoppingBag className="w-4.5 h-4.5" />
                </div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Catálogo Business
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sincronize itens e ranking de produtos do WhatsApp Business para a IA indicar ofertas.
                </p>
              </div>
              {onOpenCatalog && (
                <button
                  type="button"
                  onClick={onOpenCatalog}
                  className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
                >
                  Abrir Catálogo
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </article>

            <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center">
                  <Webhook className="w-4.5 h-4.5" />
                </div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Webhooks &amp; Integrações
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {failedWebhooksCount > 0
                    ? `${failedWebhooksCount} falha(s) recente(s) detectada(s). Verifique os destinos.`
                    : 'Acompanhe entregas, reenvios e integrações com n8n, Make ou CRM.'}
                </p>
              </div>
              {onOpenWebhooks && (
                <button
                  type="button"
                  onClick={onOpenWebhooks}
                  className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
                >
                  Abrir Webhooks
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </article>
          </div>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums text-slate-600 dark:text-slate-300">
              <span>Sessões: {connectedSessions.length}/{sessions.length}</span>
              <span>Modelo: {geminiModel}</span>
              <span>Fontes IA: {scannedSourcesCount}</span>
              <span>Alertas: {activeAlertChannels}/5 canais</span>
            </div>
            <button
              type="button"
              onClick={() => openModal('sessions', 0)}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Abrir pareamento →
            </button>
          </section>
        </div>
      )}

      {/* MODAL 1: Bot Mode & Commanders */}
      {hasBotModeHandlers && onSaveBotMode && onTestBotCommanderCommand && onDeleteCommanderInstruction && (
        <GuidedConfigModal
          open={activeModal === 'bot_mode'}
          onClose={closeModal}
          title="Modo de Operação & Comandantes do Bot"
          subtitle="Escolha como o WhatsApp opera e configure até 3 números autorizados a enviar comandos ao bot."
          size="xl"
          footerStatus={
            <button
              type="button"
              onClick={() => openModal('sessions', 0)}
              className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              Próximo módulo: Conectar WhatsApp Real →
            </button>
          }
          finishLabel="Concluir"
        >
          <div className="[&>section]:border-0 [&>section]:p-0 [&>section]:rounded-none">
            <WhatsAppBotModePanel
              config={effectiveBotMode}
              onSaveBotMode={onSaveBotMode}
              onTestBotCommanderCommand={onTestBotCommanderCommand}
              onDeleteCommanderInstruction={onDeleteCommanderInstruction}
            />
          </div>
        </GuidedConfigModal>
      )}

      {/* MODAL 2: WhatsApp Real Sessions (2 Guided Steps) */}
      <GuidedConfigModal
        open={activeModal === 'sessions'}
        onClose={closeModal}
        title={
          effectiveBotMode.mode === 'dedicated_bot'
            ? 'Login do Número Exclusivo do Bot (Baileys)'
            : 'Conexão WhatsApp Real (Baileys Multi-Device)'
        }
        subtitle="Conecte via QR Code oficial ou código de pareamento de 8 dígitos e gerencie suas linhas."
        steps={SESSION_STEPS}
        currentStep={modalStep}
        onStepChange={setModalStep}
        size={sessions.length > 1 ? 'xl' : 'lg'}
        footerStatus={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="font-mono tabular-nums text-slate-500">
              {connectedSessions.length} de {sessions.length} conectada(s)
            </span>
            <button
              type="button"
              data-testid="modal-open-pairing-guide"
              onClick={() => {
                closeModal();
                openPairingGuideManually();
              }}
              className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Ver guia animado
            </button>
          </div>
        }
        finishLabel="Concluir conexão"
      >
        {modalStep === 0 && (
          <div className="space-y-4">
            <div
              className={`grid gap-4 ${
                sessions.length > 1 ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
              }`}
            >
              {sessions.map((session, sessionIdx) => {
                const meta = STATUS_LABELS[session.status];
                const isBusy = busySessionId === session.id;
                const pairingPhone = pairingInputs[session.id] ?? session.phone ?? '';
                const isPrimaryBotSession =
                  effectiveBotMode.mode === 'dedicated_bot' && sessionIdx === 0;
                return (
                  <div
                    key={session.id}
                    className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg p-4 flex flex-col sm:flex-row gap-4 justify-between"
                  >
                    <div className="space-y-3 flex-1 min-w-0">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{session.name}</h3>
                          {isPrimaryBotSession && (
                            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                              Conta principal do bot
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {session.connectedPhone || session.phone || 'Número aguardando pareamento'} · Motor Baileys
                        </p>
                      </div>

                      <div className="text-xs space-y-1 text-slate-700 dark:text-slate-300">
                        <p>
                          Status: <span className={`font-semibold ${meta.tone}`}>{meta.label}</span>
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          Mensagens hoje: {session.messagesToday} · {session.lastSync}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                        <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleSessionAction(
                                session.id,
                                'set_account_type',
                                undefined,
                                'business',
                              )
                            }
                            className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                              session.accountType === 'business'
                                ? 'bg-white dark:bg-slate-950 text-emerald-800 dark:text-emerald-300 shadow-2xs'
                                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            WhatsApp Business
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleSessionAction(
                                session.id,
                                'set_account_type',
                                undefined,
                                'personal',
                              )
                            }
                            className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                              session.accountType !== 'business'
                                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-2xs'
                                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            Conta Pessoal
                          </button>
                        </div>

                        {session.accountType === 'business' && onOpenCatalog && (
                          <button
                            type="button"
                            onClick={() => {
                              closeModal();
                              onOpenCatalog();
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 hover:underline cursor-pointer whitespace-nowrap"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            Catálogo &amp; Ranking →
                          </button>
                        )}
                      </div>

                      {session.pairingCode && (
                        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-md">
                          <p className="text-xs text-emerald-800 dark:text-emerald-200 font-medium">
                            Código de pareamento WhatsApp (Aparelhos conectados → Conectar com número):
                          </p>
                          <p className="mt-1 text-xl font-bold font-mono tracking-widest text-emerald-900 dark:text-emerald-100">
                            {session.pairingCode}
                          </p>
                        </div>
                      )}

                      {session.lastError && (
                        <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-md px-3 py-2">
                          {session.lastError}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-2 pt-1">
                        {session.status === 'desconectado' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSessionAction(session.id, 'connect')}
                            className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            {isBusy ? 'Iniciando...' : 'Conectar via QR Code'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              setPendingSessionConfirm({ session, action: 'disconnect' })
                            }
                            className="px-3 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                          >
                            Desconectar
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleSessionAction(session.id, 'refresh_qr')}
                          className="inline-flex items-center justify-center gap-1 px-3 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Atualizar QR
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setPendingSessionConfirm({ session, action: 'logout' })}
                          className="inline-flex items-center justify-center gap-1 px-3 min-h-[40px] text-xs font-medium text-red-700 dark:text-red-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          Limpar sessão
                        </button>
                      </div>

                      {session.status !== 'conectado' && (
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2">
                          <label htmlFor={`pair-${session.id}`} className="sr-only">
                            Número com DDI+DDD para código de pareamento
                          </label>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              id={`pair-${session.id}`}
                              type="text"
                              value={pairingPhone}
                              onChange={(e) =>
                                setPairingInputs((prev) => ({
                                  ...prev,
                                  [session.id]: e.target.value,
                                }))
                              }
                              placeholder="5511999998888"
                              className="flex-1 min-w-[140px] min-h-[40px] px-2.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                            />
                            <button
                              type="button"
                              disabled={isBusy || !pairingPhone.trim()}
                              onClick={() =>
                                void handleSessionAction(session.id, 'connect', pairingPhone.trim())
                              }
                              className="inline-flex items-center justify-center gap-1 px-3 min-h-[40px] text-xs font-medium text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md whitespace-nowrap disabled:opacity-50 cursor-pointer"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                              Código 8 dígitos
                            </button>
                          </div>

                          <div className="flex items-start gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300">
                            <Info className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                            <p>
                              <strong>Conectando pelo mesmo celular?</strong> Informe seu número acima e toque em <strong>Código 8 dígitos</strong> — depois abra o WhatsApp → Aparelhos conectados → Conectar com número de telefone.
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                    {session.qrDataUrl && session.status === 'aguardando_qr' && (
                      <div className="flex flex-col items-center justify-center gap-2 shrink-0">
                        <img
                          src={session.qrDataUrl}
                          alt={`QR Code oficial WhatsApp Baileys para ${session.name}`}
                          className="w-44 h-44 rounded-lg border border-slate-200 dark:border-slate-700 bg-white p-1.5"
                        />
                        <span className="text-xs text-slate-500 dark:text-slate-400">Escaneie no WhatsApp</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {pendingSessionConfirm && (
              <div
                role="alertdialog"
                className="p-3 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <span className="font-medium text-amber-950 dark:text-amber-100">
                  {pendingSessionConfirm.action === 'logout'
                    ? `Limpar credenciais e encerrar a sessão "${pendingSessionConfirm.session.name}"? Será necessário ler o QR Code novamente.`
                    : `Desconectar temporariamente a sessão "${pendingSessionConfirm.session.name}"?`}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPendingSessionConfirm(null)}
                    className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => void confirmSessionAction()}
                    className={`px-2.5 py-1 text-xs font-semibold text-white rounded cursor-pointer ${
                      pendingSessionConfirm.action === 'logout'
                        ? 'bg-red-700 hover:bg-red-800'
                        : 'bg-emerald-700 hover:bg-emerald-800'
                    }`}
                  >
                    Confirmar
                  </button>
                </div>
              </div>
            )}
            {sessionFeedback && (
              <p role="status" className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-md px-3 py-2">
                {sessionFeedback}
              </p>
            )}
            {sessionError && (
              <p role="alert" className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-md px-3 py-2">
                {sessionError}
              </p>
            )}
          </div>
        )}

        {modalStep === 1 && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => void handleAddSession(e)}
              className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end p-4 bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <div className="sm:col-span-5 space-y-1">
                <label htmlFor="sess-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Nome da nova sessão WhatsApp
                </label>
                <input
                  id="sess-name"
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ex: Comercial Filial SP"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div className="sm:col-span-5 space-y-1">
                <label htmlFor="sess-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Número de referência (opcional)
                </label>
                <input
                  id="sess-phone"
                  type="text"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="+55 11 99999-0000"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={creatingSession}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {creatingSession ? 'Criando...' : 'Adicionar'}
                </button>
              </div>
            </form>

            {sessionError && (
              <p role="alert" className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-md px-3 py-2">
                {sessionError}
              </p>
            )}

            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  Sessões cadastradas ({filteredSessions.length}/{sessions.length})
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
                    {(
                      [
                        { id: 'todos', label: 'Todas' },
                        { id: 'conectadas', label: 'Conectadas' },
                        { id: 'pendentes', label: 'Pendentes' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSessionStatusFilter(tab.id)}
                        className={`px-2 py-1 text-[11px] font-medium rounded cursor-pointer ${
                          sessionStatusFilter === tab.id
                            ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      aria-label="Buscar sessões WhatsApp"
                      value={sessionSearch}
                      onChange={(e) => setSessionSearch(e.target.value)}
                      placeholder="Buscar sessão ou número..."
                      className="w-44 pl-7 pr-2 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleExportSessionsCsv}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 rounded-md cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV
                  </button>
                </div>
              </div>
              <ul className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                {filteredSessions.length === 0 ? (
                  <li className="px-4 py-5 text-center text-xs text-slate-500 dark:text-slate-400">
                    Nenhuma sessão encontrada para os filtros aplicados.
                  </li>
                ) : (
                  filteredSessions.map((s) => (
                    <li key={s.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{s.name}</span>
                        <span className="ml-2 font-mono text-slate-500 dark:text-slate-400">
                          {s.connectedPhone || s.phone || 'Sem número'}
                        </span>
                      </div>
                      <span className={`font-medium ${STATUS_LABELS[s.status].tone}`}>
                        {STATUS_LABELS[s.status].label}
                      </span>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </div>
        )}
      </GuidedConfigModal>

      {/* MODAL 3: Multimodal AI, Prompt & Voice (3 Guided Steps) */}
      <GuidedConfigModal
        open={activeModal === 'assistant'}
        onClose={closeModal}
        title="Assistente Multimodal, Prompt & Voz IA"
        subtitle="Configure identidade, instruções do agente, voz PTT e comportamento no WhatsApp."
        steps={ASSISTANT_STEPS}
        currentStep={modalStep}
        onStepChange={setModalStep}
        size="lg"
        footerStatus={
          settingsError ? (
            <span role="alert" className="text-xs font-medium text-red-700 dark:text-red-300">
              {settingsError}
            </span>
          ) : settingsSaved ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <Check className="w-3.5 h-3.5" />
              Configurações salvas
            </span>
          ) : (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {geminiConfigured ? 'Provedor IA pronto' : 'Configure sua chave em Chaves de API'}
            </span>
          )
        }
        primaryAction={
          <button
            type="button"
            disabled={savingSettings}
            onClick={() => void saveAssistantSettings()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            {savingSettings ? 'Salvando...' : 'Salvar configurações'}
          </button>
        }
      >
        {modalStep === 0 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="set-company" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Nome da empresa (exibido nos cards PNG)
                </label>
                <input
                  id="set-company"
                  type="text"
                  value={companyName}
                  onChange={(e) => {
                    setCompanyName(e.target.value);
                    setSettingsSaved(false);
                  }}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="set-niche" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Descrição do nicho ativo
                </label>
                <input
                  id="set-niche"
                  type="text"
                  value={botNiche}
                  onChange={(e) => {
                    setBotNiche(e.target.value);
                    setSettingsSaved(false);
                  }}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="set-model" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Modelo Gemini (Texto + Visão de imagens)
              </label>
              <select
                id="set-model"
                value={geminiModel}
                onChange={(e) => {
                  setGeminiModel(e.target.value);
                  setSettingsSaved(false);
                }}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="gemini-4-hydrogen">gemini-4-hydrogen (Recomendado multimodal)</option>
                <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Alta escala)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="set-prompt" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Instruções do sistema (Prompt do assistente)
              </label>
              <textarea
                id="set-prompt"
                rows={5}
                value={systemPrompt}
                onChange={(e) => {
                  setSystemPrompt(e.target.value);
                  setSettingsSaved(false);
                }}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
        )}

        {modalStep === 1 && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="flex-1 space-y-1.5">
                <label htmlFor="set-voice" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Voz para envio de áudios PTT (Gemini TTS)
                </label>
                <select
                  id="set-voice"
                  value={ttsVoice}
                  onChange={(e) => {
                    setTtsVoice(e.target.value as TtsVoiceName);
                    setSettingsSaved(false);
                  }}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="Kore">Kore (Feminina clara e consultiva)</option>
                  <option value="Puck">Puck (Masculina dinâmica)</option>
                  <option value="Zephyr">Zephyr (Neutra suave)</option>
                  <option value="Fenrir">Fenrir (Masculina grave)</option>
                </select>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap pb-2">
                {ttsVoice} · {toneLabel} · {ttsSpeed.toFixed(2)}x
              </span>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">Tom de voz da IA</span>
              <div
                role="group"
                aria-label="Selecionar tom de voz da IA"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5"
              >
                {TTS_VOICE_TONE_SPECS.map((spec) => {
                  const selected = spec.id === ttsTone;
                  return (
                    <button
                      key={spec.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        setTtsTone(spec.id);
                        setSettingsSaved(false);
                      }}
                      className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                        selected
                          ? 'border-emerald-600 ring-1 ring-emerald-600 bg-emerald-50/40 dark:bg-emerald-950/50'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`text-xs font-semibold ${
                            selected ? 'text-emerald-800 dark:text-emerald-300' : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {spec.label}
                        </span>
                        {selected && <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />}
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                        {spec.shortDescription}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end pt-1">
              <div className="md:col-span-7 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="set-tts-speed" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Velocidade de fala
                  </label>
                  <span className="text-xs font-mono tabular-nums font-semibold text-emerald-800 dark:text-emerald-400">
                    {ttsSpeed.toFixed(2)}x · {describeTtsSpeed(ttsSpeed)}
                  </span>
                </div>
                <input
                  id="set-tts-speed"
                  type="range"
                  min={TTS_SPEED_MIN}
                  max={TTS_SPEED_MAX}
                  step={0.05}
                  value={ttsSpeed}
                  onChange={(e) => {
                    setTtsSpeed(clampTtsSpeed(Number(e.target.value)));
                    setSettingsSaved(false);
                  }}
                  className="w-full accent-emerald-700 cursor-pointer"
                />
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  <span>0.75x Pausado</span>
                  <span>1.00x Natural</span>
                  <span>1.50x Rápido</span>
                </div>
              </div>

              <div className="md:col-span-5 space-y-2">
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">Atalhos rápidos</span>
                <div
                  role="group"
                  aria-label="Atalhos rápidos de velocidade da voz"
                  className="grid grid-cols-4 gap-2"
                >
                  {TTS_SPEED_PRESETS.map((preset) => {
                    const active = Math.abs(ttsSpeed - preset) < 0.01;
                    return (
                      <button
                        key={preset}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setTtsSpeed(preset);
                          setSettingsSaved(false);
                        }}
                        className={`px-2 py-2 text-xs font-mono tabular-nums font-medium rounded-md border transition-colors cursor-pointer ${
                          active
                            ? 'border-emerald-700 bg-emerald-700 text-white'
                            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {preset.toFixed(2)}x
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <button
                type="button"
                disabled={previewLoading}
                onClick={() => void handlePreviewVoice()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-60 whitespace-nowrap cursor-pointer self-start"
              >
                <Volume2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                {previewLoading ? 'Gerando amostra...' : 'Testar voz configurada'}
              </button>

              {previewAudioUrl && (
                <audio
                  controls
                  src={previewAudioUrl}
                  aria-label="Prévia de áudio gerada com a voz configurada"
                  className="h-9 max-w-full sm:w-64"
                />
              )}
            </div>

            {previewError && (
              <div
                role="alert"
                className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-md px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <span>{previewError}</span>
                {onOpenApiKeys && (
                  <button
                    type="button"
                    onClick={() => {
                      closeModal();
                      onOpenApiKeys();
                    }}
                    className="text-xs font-semibold text-red-800 dark:text-red-200 underline hover:text-red-900 dark:hover:text-white whitespace-nowrap self-start sm:self-auto cursor-pointer"
                  >
                    Ir para Chaves de API
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {modalStep === 2 && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="set-url" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  URL pública do servidor (faturas e webhooks)
                </label>
                <input
                  id="set-url"
                  type="url"
                  value={publicBaseUrl}
                  onChange={(e) => {
                    setPublicBaseUrl(e.target.value);
                    setSettingsSaved(false);
                  }}
                  className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="set-followup" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Follow-up automático (horas sem resposta)
                </label>
                <input
                  id="set-followup"
                  type="number"
                  min={1}
                  max={168}
                  value={autoFollowUpHours}
                  onChange={(e) => {
                    setAutoFollowUpHours(Number(e.target.value));
                    setSettingsSaved(false);
                  }}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-700">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">Comportamento no atendimento</p>
              <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={replyAudioWithAudio}
                  onChange={(e) => {
                    setReplyAudioWithAudio(e.target.checked);
                    setSettingsSaved(false);
                  }}
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-600"
                />
                Responder automaticamente em áudio (PTT) quando o cliente enviar mensagem de voz
              </label>

              <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={simulateTyping}
                  onChange={(e) => {
                    setSimulateTyping(e.target.checked);
                    setSettingsSaved(false);
                  }}
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-600"
                />
                Simular status &ldquo;digitando...&rdquo; e &ldquo;gravando áudio...&rdquo; no WhatsApp
              </label>

              <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ignoreGroups}
                  onChange={(e) => {
                    setIgnoreGroups(e.target.checked);
                    setSettingsSaved(false);
                  }}
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-600"
                />
                Ignorar mensagens recebidas em grupos do WhatsApp (@g.us)
              </label>
            </div>
          </div>
        )}
      </GuidedConfigModal>

      {/* MODAL 4: Company Intelligence (Website & Social Scan) */}
      {hasKnowledgeHandlers && activeTenant && onSaveTenantKnowledge && onScanTenantKnowledge && (
        <GuidedConfigModal
          open={activeModal === 'knowledge'}
          onClose={closeModal}
          title="Inteligência da Empresa (Site & Redes Sociais)"
          subtitle="Preencha os canais oficiais e execute a varredura para atualizar a memória operacional da IA."
          size="xl"
          finishLabel="Concluir"
        >
          <div className="[&>section]:border-0 [&>section]:rounded-none">
            <TenantIntelligencePanel
              tenantId={activeTenant.id}
              companyName={activeTenant.companyName}
              knowledgeBase={activeTenant.knowledgeBase}
              onSaveKnowledge={onSaveTenantKnowledge}
              onScanKnowledge={onScanTenantKnowledge}
              onDeleteKnowledgeSource={onDeleteTenantKnowledgeSource}
              onClearKnowledgeSources={onClearTenantKnowledgeSources}
            />
          </div>
        </GuidedConfigModal>
      )}

      <WhatsAppPairingGuideModal
        open={pairingGuideOpen}
        isFirstAccess={pairingGuideFirstAccess}
        session={primarySession ?? null}
        initialPairingPhone={
          primarySession ? pairingInputs[primarySession.id] ?? primarySession.phone ?? '' : ''
        }
        onUpdateSession={handleSessionAction}
        onCreateSession={onCreateSession}
        onClose={closePairingGuide}
        onStartPairing={startPairingFromGuide}
      />
    </div>
  );
}
