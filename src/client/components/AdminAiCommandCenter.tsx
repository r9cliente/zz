import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cpu,
  History,
  MessageSquare,
  Play,
  Radar,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sliders,
  Sparkles,
  Terminal,
  TrendingUp,
  X,
} from 'lucide-react';
import { formatBRL } from '../../shared/consortium';
import type {
  BillingTransactionRecord,
  CommissionRecord,
  MrrAnalyticsSummary,
  PartnerAffiliateRecord,
} from '../../shared/billing';
import type { TenantRecord } from '../../shared/tenants';
import type { VpsBlueprintRecord } from '../../shared/superAdminStudio';
import type {
  FleetDiagnosticsReport,
  SuperAdminActionCategory,
  SuperAdminAiAction,
  SuperAdminAiConfig,
  SuperAdminAutonomyMode,
  SuperAdminBriefing,
  SuperAdminMandateId,
} from '../../shared/superAdminAi';
import {
  formatCommandResultAsText,
  matchVegaAutocomplete,
  type VegaCommandExecutionResult,
} from '../../shared/superAdminCommands';
import { GreenMascot, OrangeMascot } from './BrandMascots';
import { AdminIntelligenceEnginesPanel } from './AdminIntelligenceEnginesPanel';

interface AdminAiCommandCenterProps {
  config: SuperAdminAiConfig;
  diagnostics: FleetDiagnosticsReport;
  mrrAnalytics: MrrAnalyticsSummary | null;
  tenants?: TenantRecord[];
  billingTransactions?: BillingTransactionRecord[];
  commissions?: CommissionRecord[];
  partners?: PartnerAffiliateRecord[];
  vpsBlueprints?: VpsBlueprintRecord[];
  onUpdateConfig: (patch: {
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
  onRunAudit: () => Promise<{
    briefing: SuperAdminBriefing;
    geminiUsed: boolean;
    geminiNote: string | null;
  }>;
  onExecuteAction: (actionId: string) => Promise<{ message: string }>;
  onDismissAction: (actionId: string, reason?: string) => Promise<{ message: string }>;
  onRunAutopilot: () => Promise<{
    executedCount: number;
    skippedApprovalCount: number;
    executedTitles: string[];
  }>;
  onRunCommand: (command: string) => Promise<{
    result: VegaCommandExecutionResult;
    employeeName: string;
  }>;
  onAskAi: (question: string) => Promise<{
    answer: string;
    answeredAt: string;
    employeeName: string;
    commandResult?: VegaCommandExecutionResult;
  }>;
}

type ActionFilter = 'pendentes' | 'critico' | 'oportunidade' | 'executadas';
type CommandSectionKey = 'acoes' | 'motores' | 'copiloto' | 'radar' | 'regras';

interface ExecutiveChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  commandResult?: VegaCommandExecutionResult;
}

const QUICK_EXECUTABLE_COMMANDS: Array<{ command: string; label: string; isAction?: boolean }> = [
  { command: '/playbook', label: '/playbook', isAction: true },
  { command: '/previsao', label: '/previsao' },
  { command: '/anomalias', label: '/anomalias' },
  { command: '/nichos', label: '/nichos' },
  { command: '/roi-parceiros', label: '/roi-parceiros' },
  { command: '/simular', label: '/simular' },
  { command: '/unit-economics', label: '/unit-economics' },
  { command: '/mrr', label: '/mrr' },
  { command: '/churn', label: '/churn' },
  { command: '/upsell', label: '/upsell' },
  { command: '/licencas', label: '/licencas' },
  { command: '/telemetria', label: '/telemetria' },
  { command: '/comissoes', label: '/comissoes' },
  { command: '/acoes', label: '/acoes' },
  { command: '/auditar', label: '/auditar', isAction: true },
  { command: '/autopilot', label: '/autopilot', isAction: true },
  { command: '/aprovar-comissoes', label: '/aprovar-comissoes', isAction: true },
  { command: '/ota status', label: '/ota status' },
  { command: '/ajuda', label: '/ajuda' },
];

const AUTONOMY_MODES: Array<{
  id: SuperAdminAutonomyMode;
  label: string;
  shortDesc: string;
}> = [
  {
    id: 'supervisionado',
    label: 'Supervisionado',
    shortDesc: 'IA audita tudo e prepara ações; você aprova cada execução em 1 clique.',
  },
  {
    id: 'hibrido',
    label: 'Híbrido (Recomendado)',
    shortDesc: 'IA executa rotinas seguras dentro dos seus tetos; ações críticas pedem confirmação.',
  },
  {
    id: 'autonomo_total',
    label: 'Autônomo Total',
    shortDesc: 'Piloto automático executivo para todas as missões delegadas ativas.',
  },
];

const CATEGORY_LABELS: Record<SuperAdminActionCategory, string> = {
  churn_prevention: 'Anti-Churn',
  upsell: 'Expansão & Upsell',
  commission: 'Comissões',
  stability: 'Estabilidade',
  compliance: 'Compliance',
};

const QUICK_EXECUTIVE_PROMPTS = [
  'Quais tenants têm maior risco de churn esta semana e por quê?',
  'Onde está o maior potencial imediato de upsell de MRR?',
  'O que posso delegar com segurança no modo Híbrido agora?',
  'Resumo executivo de comissões, latência e saúde da frota.',
];

function formatRelativeTime(iso?: string): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '—';
  const diffSec = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'agora mesmo';
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) return `há ${diffHours}h`;
  return `há ${Math.round(diffHours / 24)}d`;
}

function healthColorClass(score: number): string {
  if (score >= 82) return 'text-emerald-600';
  if (score >= 60) return 'text-amber-600';
  return 'text-red-600';
}

function healthBarColorClass(score: number): string {
  if (score >= 82) return 'bg-emerald-500';
  if (score >= 60) return 'bg-amber-500';
  return 'bg-red-500';
}

export function AdminAiCommandCenter({
  config,
  diagnostics,
  mrrAnalytics,
  tenants = [],
  billingTransactions = [],
  commissions = [],
  partners = [],
  vpsBlueprints = [],
  onUpdateConfig,
  onRunAudit,
  onExecuteAction,
  onDismissAction,
  onRunAutopilot,
  onRunCommand,
  onAskAi,
}: AdminAiCommandCenterProps) {
  const [activeSection, setActiveSection] = useState<CommandSectionKey>('acoes');
  const [briefingExpanded, setBriefingExpanded] = useState(false);
  const [actionFilter, setActionFilter] = useState<ActionFilter>('pendentes');
  const [auditing, setAuditing] = useState(false);
  const [runningAutopilot, setRunningAutopilot] = useState(false);
  const [savingGovernance, setSavingGovernance] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [geminiNote, setGeminiNote] = useState<string | null>(null);

  // Governance draft state synced with config
  const [employeeName, setEmployeeName] = useState(config.employeeName);
  const [employeeTitle, setEmployeeTitle] = useState(config.employeeTitle);
  const [maxCommissionCap, setMaxCommissionCap] = useState(
    String(config.maxAutoApproveCommissionBRL),
  );
  const [executiveInstructions, setExecutiveInstructions] = useState(config.executiveInstructions);
  const [mandateDrafts, setMandateDrafts] = useState(config.mandates);

  useEffect(() => {
    setEmployeeName(config.employeeName);
    setEmployeeTitle(config.employeeTitle);
    setMaxCommissionCap(String(config.maxAutoApproveCommissionBRL));
    setExecutiveInstructions(config.executiveInstructions);
    setMandateDrafts(config.mandates);
  }, [config]);

  // Executive AI chat state
  const [chatInput, setChatInput] = useState('');
  const [askingAi, setAskingAi] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ExecutiveChatMessage[]>([]);
  const [autocompleteIdx, setAutocompleteIdx] = useState(0);

  const slashSuggestions = useMemo(() => matchVegaAutocomplete(chatInput), [chatInput]);
  useEffect(() => {
    setAutocompleteIdx(0);
  }, [chatInput]);

  const pendingActions = useMemo(
    () => config.actions.filter((a) => a.status === 'pendente'),
    [config.actions],
  );
  const autoReadyCount = useMemo(
    () => pendingActions.filter((a) => !a.requiresApproval).length,
    [pendingActions],
  );
  const resolvedActions = useMemo(
    () => config.actions.filter((a) => a.status !== 'pendente'),
    [config.actions],
  );

  const visibleActions = useMemo(() => {
    if (actionFilter === 'pendentes') return pendingActions;
    if (actionFilter === 'critico') {
      return pendingActions.filter((a) => a.severity === 'critico' || a.severity === 'atencao');
    }
    if (actionFilter === 'oportunidade') {
      return pendingActions.filter((a) => a.severity === 'oportunidade');
    }
    return resolvedActions;
  }, [actionFilter, pendingActions, resolvedActions]);

  const sortedTenants = useMemo(
    () => [...diagnostics.tenantInsights].sort((a, b) => a.healthScore - b.healthScore),
    [diagnostics.tenantInsights],
  );

  const briefing = config.latestBriefing;
  const trustScore = briefing?.trustScorePercent ?? 92;

  const handleModeChange = async (mode: SuperAdminAutonomyMode) => {
    if (mode === config.autonomyMode) return;
    setErrorMsg(null);
    setFeedback(null);
    setSavingGovernance(true);
    try {
      await onUpdateConfig({ autonomyMode: mode });
      const label = AUTONOMY_MODES.find((m) => m.id === mode)?.label ?? mode;
      setFeedback(`Modo de governança atualizado para "${label}". Fila de ações recalculada.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao alterar modo de autonomia.');
    } finally {
      setSavingGovernance(false);
    }
  };

  const handleRunAudit = async () => {
    setAuditing(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await onRunAudit();
      setGeminiNote(res.geminiNote);
      setFeedback(
        res.geminiUsed
          ? 'Auditoria completa finalizada com briefing executivo gerado pelo Gemini.'
          : 'Auditoria da frota concluída em tempo real com motor de regras estruturado.',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao executar auditoria da frota.');
    } finally {
      setAuditing(false);
    }
  };

  const handleRunAutopilot = async () => {
    setRunningAutopilot(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await onRunAutopilot();
      if (res.executedCount > 0) {
        setFeedback(
          `Piloto Automático executou ${res.executedCount} rotina(s) delegada(s) com registro em auditoria.${
            res.skippedApprovalCount > 0
              ? ` ${res.skippedApprovalCount} ação(ões) de alto impacto continuam aguardando seu 1 clique.`
              : ''
          }`,
        );
      } else if (res.skippedApprovalCount > 0) {
        setFeedback(
          `Nenhuma ação elegível para execução silenciosa no modo "${config.autonomyMode}". ${res.skippedApprovalCount} ação(ões) aguardam sua aprovação abaixo.`,
        );
      } else {
        setFeedback('Tudo em dia! Não há pendências operacionais para executar agora.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao acionar piloto automático.');
    } finally {
      setRunningAutopilot(false);
    }
  };

  const handleExecuteAction = async (action: SuperAdminAiAction) => {
    setBusyActionId(action.id);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await onExecuteAction(action.id);
      setFeedback(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao executar ação.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleDismissAction = async (action: SuperAdminAiAction) => {
    setBusyActionId(action.id);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await onDismissAction(action.id, 'Dispensada pelo Super Admin na Central IA');
      setFeedback(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao dispensar ação.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleSaveGovernance = async (e: FormEvent) => {
    e.preventDefault();
    setSavingGovernance(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const numericCap = Number(maxCommissionCap);
      await onUpdateConfig({
        employeeName: employeeName.trim() || config.employeeName,
        employeeTitle: employeeTitle.trim() || config.employeeTitle,
        maxAutoApproveCommissionBRL: Number.isFinite(numericCap) ? numericCap : 500,
        executiveInstructions,
        mandateUpdates: mandateDrafts.map((m) => ({
          id: m.id,
          enabled: m.enabled,
          autoExecuteInHybrid: m.autoExecuteInHybrid,
          thresholdValue: m.thresholdValue,
        })),
      });
      setFeedback('Diretrizes e missões delegadas salvas. Seu Funcionário de IA já opera com as novas regras.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar governança.');
    } finally {
      setSavingGovernance(false);
    }
  };

  const handleExecuteCommand = async (rawCommand: string) => {
    const trimmed = rawCommand.trim();
    if (!trimmed || askingAi) return;
    setChatError(null);
    setAskingAi(true);
    const userMsg: ExecutiveChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };
    setChatMessages((prev) => [...prev, userMsg]);
    setChatInput('');
    try {
      const res = await onRunCommand(trimmed);
      setChatMessages((prev) => [
        ...prev,
        {
          id: `c-${Date.now()}`,
          role: 'assistant',
          text: formatCommandResultAsText(res.result),
          timestamp: res.result.executedAt,
          commandResult: res.result,
        },
      ]);
      if (res.result.stateChanged) {
        setFeedback(`${res.result.title}: ${res.result.summary}`);
      }
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : 'Não foi possível executar o comando agora.',
      );
    } finally {
      setAskingAi(false);
    }
  };

  const handleAskQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || askingAi) return;
    if (trimmed.startsWith('/')) {
      await handleExecuteCommand(trimmed);
      return;
    }
    setChatError(null);
    setAskingAi(true);
    const userMsg: ExecutiveChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };
    setChatMessages((prev) => [...prev, userMsg]);
    setChatInput('');
    try {
      const res = await onAskAi(trimmed);
      setChatMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.answer,
          timestamp: res.answeredAt,
          commandResult: res.commandResult,
        },
      ]);
      if (res.commandResult?.stateChanged) {
        setFeedback(`${res.commandResult.title}: ${res.commandResult.summary}`);
      }
    } catch (err) {
      setChatError(
        err instanceof Error
          ? err.message
          : 'Não foi possível obter resposta do Copiloto Executivo.',
      );
    } finally {
      setAskingAi(false);
    }
  };

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    void handleAskQuestion(chatInput);
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Executive Command Banner */}
      <section className="bg-slate-950 text-white rounded-2xl border border-slate-800 p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center shrink-0">
              <GreenMascot
                size={36}
                status={auditing || runningAutopilot ? 'digitando' : 'respondendo'}
              />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-xl font-extrabold tracking-tight text-white">
                  {config.employeeName} · {config.employeeTitle}
                </h2>
                <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 tabular-nums">
                  <ShieldCheck className="w-3 h-3" />
                  {trustScore}%
                </span>
              </div>
              <p className="hidden sm:block text-xs text-slate-300 max-w-2xl leading-relaxed">
                Audita tenants, previne churn, detecta upsells e registra cada decisão com transparência.
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pt-0.5 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3 text-slate-400" />
                  {formatRelativeTime(config.lastAuditAt)}
                </span>
                <span>
                  {config.mandates.filter((m) => m.enabled).length}/{config.mandates.length} missões ativas
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={auditing}
              onClick={() => void handleRunAudit()}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 sm:px-4 py-2 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${auditing ? 'animate-spin' : ''}`} />
              <span className="sm:hidden">{auditing ? 'Auditando...' : 'Auditar IA'}</span>
              <span className="hidden sm:inline">{auditing ? 'Auditando frota...' : 'Auditar Frota com IA'}</span>
            </button>
            <button
              type="button"
              disabled={runningAutopilot}
              onClick={() => void handleRunAutopilot()}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 sm:px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer disabled:opacity-60"
            >
              <Play className="w-3.5 h-3.5 fill-current shrink-0" />
              <span className="sm:hidden">
                {runningAutopilot ? 'Rodando...' : `Rotina${autoReadyCount > 0 ? ` (${autoReadyCount})` : ''}`}
              </span>
              <span className="hidden sm:inline">
                {runningAutopilot
                  ? 'Executando rotina...'
                  : `Executar Rotina Delegada${autoReadyCount > 0 ? ` (${autoReadyCount})` : ''}`}
              </span>
            </button>
          </div>
        </div>

        {/* 3-Way Autonomy Mode Selector (compact segmented bar on mobile) */}
        <div className="pt-3 border-t border-slate-800/90 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Autonomia Delegada
            </span>
            <span className="text-[10px] sm:text-[11px] text-slate-400 tabular-nums">
              {autoReadyCount} auto · {Math.max(0, pendingActions.length - autoReadyCount)} aprovação
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
            {AUTONOMY_MODES.map((mode) => {
              const selected = config.autonomyMode === mode.id;
              const shortLabel =
                mode.id === 'supervisionado'
                  ? 'Superv.'
                  : mode.id === 'hibrido'
                    ? 'Híbrido'
                    : 'Autônomo';
              return (
                <button
                  key={mode.id}
                  type="button"
                  disabled={savingGovernance}
                  onClick={() => void handleModeChange(mode.id)}
                  className={`min-h-[38px] text-center md:text-left rounded-lg px-2 py-2 md:p-3 border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-emerald-500/15 border-emerald-400/60 text-white'
                      : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700 hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-center md:justify-between gap-1.5">
                    <span className="text-[11px] sm:text-xs font-semibold md:hidden truncate">{shortLabel}</span>
                    <span className="hidden md:inline text-xs font-semibold">{mode.label}</span>
                    {selected && (
                      <span className="hidden md:inline text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
                        Ativo
                      </span>
                    )}
                  </div>
                  <p className="hidden md:block text-[11px] text-slate-400 mt-1 leading-relaxed">
                    {mode.shortDesc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Feedback & Error Notices */}
      {feedback && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3 text-xs text-emerald-900 flex items-center justify-between gap-3 dark:bg-emerald-950/50 dark:border-emerald-800/80 dark:text-emerald-200"
        >
          <span className="font-medium">{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer dark:text-emerald-400"
            aria-label="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {errorMsg && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-xs text-red-800 flex items-center justify-between gap-3 dark:bg-red-950/45 dark:border-red-800/80 dark:text-red-300"
        >
          <span className="font-medium">{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-red-700 hover:text-red-900 cursor-pointer dark:text-red-400"
            aria-label="Fechar erro"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4 Executive KPI Cards (2x2 on mobile for compact scanning) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 sm:p-5 shadow-xs space-y-1.5 sm:space-y-2.5 dark:bg-slate-900 dark:border-slate-700/80 min-w-0">
          <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 gap-1">
            <span className="truncate">Saúde</span>
            <Activity className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#009966] shrink-0" />
          </div>
          <div className="flex items-baseline gap-1">
            <span
              className={`text-xl sm:text-3xl font-extrabold tracking-tight tabular-nums ${healthColorClass(
                diagnostics.fleetHealthScore,
              )}`}
            >
              {diagnostics.fleetHealthScore}
            </span>
            <span className="text-[11px] sm:text-xs font-semibold text-slate-400">/100</span>
          </div>
          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden dark:bg-slate-800">
            <div
              className={`h-full rounded-full ${healthBarColorClass(diagnostics.fleetHealthScore)}`}
              style={{ width: `${Math.max(4, Math.min(100, diagnostics.fleetHealthScore))}%` }}
            />
          </div>
          <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {diagnostics.tenantInsights.length} tenant(s)
          </p>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 sm:p-5 shadow-xs space-y-1.5 sm:space-y-2.5 dark:bg-slate-900 dark:border-slate-700/80 min-w-0">
          <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 gap-1">
            <span className="truncate">MRR Risco</span>
            <AlertTriangle className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-500 shrink-0" />
          </div>
          <p className="text-lg sm:text-3xl font-extrabold tracking-tight tabular-nums text-slate-950 dark:text-slate-50 whitespace-nowrap">
            {formatBRL(diagnostics.mrrAtRiskBRL)}
          </p>
          <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {diagnostics.criticalCount} crít. · {diagnostics.warningCount} atenç.
          </p>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 sm:p-5 shadow-xs space-y-1.5 sm:space-y-2.5 dark:bg-slate-900 dark:border-slate-700/80 min-w-0">
          <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 gap-1">
            <span className="truncate">Upsell</span>
            <TrendingUp className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#009966] shrink-0" />
          </div>
          <p className="text-lg sm:text-3xl font-extrabold tracking-tight tabular-nums text-[#009966] whitespace-nowrap">
            +{formatBRL(diagnostics.upsellPotentialBRL)}
            <span className="hidden sm:inline text-xs font-semibold text-slate-400">/mês</span>
          </p>
          <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {diagnostics.opportunityCount} oport.
          </p>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 sm:p-5 shadow-xs space-y-1.5 sm:space-y-2.5 dark:bg-slate-900 dark:border-slate-700/80 min-w-0">
          <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 gap-1">
            <span className="truncate">Comissões</span>
            <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-500 dark:text-slate-400 shrink-0" />
          </div>
          <p className="text-lg sm:text-3xl font-extrabold tracking-tight tabular-nums text-slate-950 dark:text-slate-50 whitespace-nowrap">
            {formatBRL(diagnostics.pendingCommissionsBRL)}
          </p>
          <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate">
            Teto: {formatBRL(config.maxAutoApproveCommissionBRL)}
          </p>
        </div>
      </div>

      {/* Internal Sub-Section Switcher (keeps Super Admin short on mobile & desktop) */}
      <nav
        data-testid="ai-command-subtabs"
        aria-label="Seções da Central de IA"
        className="grid grid-cols-5 gap-1 p-1 bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 rounded-xl"
      >
        {(
          [
            {
              key: 'acoes' as const,
              label: 'Ações',
              icon: Sparkles,
              badge: pendingActions.length > 0 ? pendingActions.length : null,
            },
            {
              key: 'motores' as const,
              label: 'Motores',
              icon: Cpu,
              badge: 7,
            },
            {
              key: 'copiloto' as const,
              label: 'Copiloto',
              icon: MessageSquare,
              badge: chatMessages.length > 0 ? chatMessages.length : null,
            },
            {
              key: 'radar' as const,
              label: 'Radar',
              icon: Radar,
              badge:
                diagnostics.criticalCount + diagnostics.warningCount > 0
                  ? diagnostics.criticalCount + diagnostics.warningCount
                  : null,
            },
            {
              key: 'regras' as const,
              label: 'Regras',
              icon: Sliders,
              badge: null,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeSection === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              data-testid={`ai-command-tab-${tab.key}`}
              onClick={() => setActiveSection(tab.key)}
              className={`min-h-[40px] px-1.5 sm:px-3 py-2 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 sm:gap-1.5 transition-colors cursor-pointer min-w-0 ${
                active
                  ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-slate-50 shadow-xs border border-slate-200/70 dark:border-slate-700'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0 hidden sm:block" />
              <span className="truncate">{tab.label}</span>
              {tab.badge !== null && (
                <span
                  className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold tabular-nums shrink-0 ${
                    tab.key === 'radar' && diagnostics.criticalCount > 0
                      ? 'bg-red-600 text-white'
                      : active
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {activeSection === 'motores' && (
        <AdminIntelligenceEnginesPanel
          config={config}
          diagnostics={diagnostics}
          mrrAnalytics={mrrAnalytics}
          tenants={tenants}
          billingTransactions={billingTransactions}
          commissions={commissions}
          partners={partners}
          vpsBlueprints={vpsBlueprints}
          onExecuteCommand={(cmd) => {
            setActiveSection('copiloto');
            void handleExecuteCommand(cmd);
          }}
        />
      )}

      {/* SECTION 1: Briefing (collapsible) + Action Queue */}
      {activeSection === 'acoes' && (
        <div className="space-y-4">
          {briefing && (
            <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-2.5 dark:bg-slate-900 dark:border-slate-700/80">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                  <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    Briefing de {config.employeeName}
                  </h3>
                </div>
                <div className="flex items-center gap-2 text-[11px] shrink-0">
                  <span className="hidden sm:inline text-slate-400">
                    {formatRelativeTime(briefing.generatedAt)}
                  </span>
                  {briefing.topPriorities.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setBriefingExpanded((v) => !v)}
                      className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800/80 cursor-pointer"
                    >
                      {briefingExpanded ? (
                        <>
                          Ocultar
                          <ChevronUp className="w-3.5 h-3.5" />
                        </>
                      ) : (
                        <>
                          {briefing.topPriorities.length} prioridades
                          <ChevronDown className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                {briefing.headline}
              </p>
              <p
                className={`text-xs text-slate-600 leading-relaxed dark:text-slate-300 ${
                  briefingExpanded ? '' : 'line-clamp-2 sm:line-clamp-none'
                }`}
              >
                {briefing.executiveSummary}
              </p>

              {briefingExpanded && briefing.topPriorities.length > 0 && (
                <div className="pt-2.5 border-t border-slate-100 space-y-2 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <p className="font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Top Prioridades Recomendadas
                    </p>
                    <span className="text-slate-400">
                      {briefing.source === 'gemini' ? 'Gemini Executivo' : 'Tempo real'}
                    </span>
                  </div>
                  <ol className="space-y-1.5">
                    {briefing.topPriorities.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                        <span className="w-5 h-5 rounded bg-slate-900 dark:bg-emerald-700 text-white text-[10px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <span className="leading-relaxed">{item}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {geminiNote && (
                <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-md px-3 py-2 dark:text-slate-400 dark:bg-slate-950/60 dark:border-slate-700/80">
                  {geminiNote}
                </p>
              )}
            </section>
          )}

          {/* Action Queue */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden dark:bg-slate-900 dark:border-slate-700/80">
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 dark:border-slate-700/80">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Fila de Decisões
                </h3>
                <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400">
                  Tudo o que precisa da sua atenção ou já está pronto para o piloto automático.
                </p>
              </div>
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-[11px] font-medium overflow-x-auto no-scrollbar dark:bg-slate-800">
                {(
                  [
                    { id: 'pendentes', label: `Pendentes (${pendingActions.length})` },
                    { id: 'critico', label: 'Riscos' },
                    { id: 'oportunidade', label: 'Upsell' },
                    { id: 'executadas', label: `Resolvidas (${resolvedActions.length})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActionFilter(tab.id)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      actionFilter === tab.id
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleActions.length === 0 ? (
                <div className="p-6 sm:p-8 text-center space-y-2">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Nenhuma ação neste filtro
                  </p>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto dark:text-slate-400">
                    {actionFilter === 'pendentes'
                      ? 'Sua operação SaaS está saudável e sem pendências abertas.'
                      : 'Altere o filtro acima ou clique em "Auditar IA" para nova varredura.'}
                  </p>
                </div>
              ) : (
                visibleActions.map((action) => {
                  const isBusy = busyActionId === action.id;
                  const severityTone =
                    action.severity === 'critico'
                      ? 'border-l-red-500'
                      : action.severity === 'atencao'
                        ? 'border-l-amber-500'
                        : 'border-l-emerald-500';
                  const severityBadge =
                    action.severity === 'critico'
                      ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/45 dark:text-red-400 dark:border-red-800/80'
                      : action.severity === 'atencao'
                        ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/45 dark:text-amber-300 dark:border-amber-800/80'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/80';

                  return (
                    <div
                      key={action.id}
                      className={`p-3.5 sm:p-5 border-l-4 ${severityTone} space-y-2.5`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span
                              className={`px-2 py-0.5 rounded border font-semibold ${severityBadge}`}
                            >
                              {CATEGORY_LABELS[action.category]}
                            </span>
                            {action.status === 'pendente' ? (
                              <span
                                className={`font-medium ${
                                  action.requiresApproval ? 'text-slate-600 dark:text-slate-300' : 'text-emerald-700 dark:text-emerald-400'
                                }`}
                              >
                                {action.requiresApproval ? 'Aprovação 1 clique' : 'Autopilot'}
                              </span>
                            ) : (
                              <span className="font-medium text-slate-500 dark:text-slate-400">
                                {action.status === 'executada'
                                  ? `Executada por ${
                                      action.executedBy === 'ia_autonoma'
                                        ? config.employeeName
                                        : 'Super Admin'
                                    }`
                                  : 'Dispensada'}
                              </span>
                            )}
                          </div>
                          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                            {action.title}
                          </h4>
                        </div>

                        <div className="text-right shrink-0">
                          {action.impactBRL > 0 && (
                            <p className="text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100">
                              {formatBRL(action.impactBRL)}
                            </p>
                          )}
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {action.confidencePercent}% conf.
                          </p>
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 leading-relaxed dark:text-slate-300">{action.rationale}</p>
                      <p className="text-xs text-slate-800 bg-slate-50 border border-slate-200/80 rounded-md px-3 py-2 dark:text-slate-200 dark:bg-slate-950/60 dark:border-slate-700/80">
                        <span className="font-semibold">Próximo passo:</span>{' '}
                        {action.suggestedNextStep}
                      </p>

                      {action.executionResultNote && (
                        <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-1.5 dark:text-emerald-300 dark:bg-emerald-950/50 dark:border-emerald-800/80">
                          {action.executionResultNote}
                        </p>
                      )}

                      {action.status === 'pendente' && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleExecuteAction(action)}
                            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {isBusy ? 'Executando...' : 'Aprovar & Executar'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDismissAction(action)}
                            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-60 dark:text-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700"
                          >
                            Dispensar
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}

      {/* SECTION 2: Executive Copilot Chat */}
      {activeSection === 'copiloto' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col dark:bg-slate-900 dark:border-slate-700/80">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 dark:border-slate-700/80">
            <div className="flex items-center gap-3 min-w-0">
              <OrangeMascot size={36} status={askingAi ? 'digitando' : 'respondendo'} className="shrink-0" />
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                  Converse com {config.employeeName}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Conectado aos dados reais de MRR, licenças e telemetria. Comandos <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">/</span> executam direto, sem IA.
                </p>
              </div>
            </div>
            {chatMessages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setChatMessages([]);
                  setChatError(null);
                }}
                className="shrink-0 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer dark:text-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700"
              >
                Limpar
              </button>
            )}
          </div>

          {/* One-click executable command toolbar (works without any AI key) */}
          <div
            role="toolbar"
            aria-label="Comandos executáveis de Vega"
            className="px-3 sm:px-4 py-2 border-b border-slate-200 bg-slate-50/90 flex items-center gap-1.5 overflow-x-auto dark:border-slate-700/80 dark:bg-slate-950/70"
          >
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 shrink-0 pr-1">
              <Terminal className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              Sem IA:
            </span>
            {QUICK_EXECUTABLE_COMMANDS.map((item) => (
              <button
                key={item.command}
                type="button"
                disabled={askingAi}
                onClick={() => void handleExecuteCommand(item.command)}
                className={`shrink-0 px-2.5 py-1 text-[11px] font-mono font-semibold rounded-md border transition-colors cursor-pointer disabled:opacity-50 ${
                  item.isAction
                    ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700 dark:bg-emerald-700 dark:border-emerald-600 dark:hover:bg-emerald-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-800 dark:bg-slate-900 dark:text-slate-200 dark:border-slate-700 dark:hover:border-emerald-500/60 dark:hover:bg-emerald-950/60'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="p-4 space-y-3 bg-slate-50/60 min-h-[260px] max-h-[440px] overflow-y-auto dark:bg-slate-950/60">
            {chatMessages.length === 0 ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-600 leading-relaxed dark:text-slate-300">
                  Clique em um comando acima, digite <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">/</span> para ver todas as ações executáveis ou escolha um atalho abaixo:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {QUICK_EXECUTIVE_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={askingAi}
                      onClick={() => void handleAskQuestion(prompt)}
                      className="w-full min-h-[44px] text-left px-3 py-2.5 text-xs text-slate-700 bg-white hover:bg-emerald-50 hover:border-emerald-300 border border-slate-200 rounded-lg transition-colors cursor-pointer dark:text-slate-300 dark:bg-slate-900 dark:hover:bg-emerald-950/60 dark:border-slate-700/80"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              chatMessages.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <div
                      key={msg.id}
                      className="rounded-lg px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap bg-slate-900 text-white ml-8 dark:bg-emerald-700 font-mono"
                    >
                      <p>{msg.text}</p>
                    </div>
                  );
                }

                const cmd = msg.commandResult;
                if (!cmd) {
                  return (
                    <div
                      key={msg.id}
                      className="rounded-lg px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap bg-white border border-slate-200 text-slate-800 mr-4 dark:bg-slate-900 dark:border-slate-700/80 dark:text-slate-200"
                    >
                      <p>{msg.text}</p>
                    </div>
                  );
                }

                return (
                  <div
                    key={msg.id}
                    className={`rounded-xl border p-3.5 mr-2 sm:mr-6 space-y-2.5 bg-white dark:bg-slate-900 ${
                      cmd.ok
                        ? cmd.stateChanged
                          ? 'border-emerald-300 dark:border-emerald-700/70'
                          : 'border-slate-200 dark:border-slate-700/80'
                        : 'border-red-300 dark:border-red-800/80'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide shrink-0 ${
                            !cmd.ok
                              ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                              : cmd.stateChanged
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          <Terminal className="w-2.5 h-2.5" />
                          {!cmd.ok ? 'Erro' : cmd.stateChanged ? 'Ação aplicada' : 'Sem IA'}
                        </span>
                        <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {cmd.title}
                        </h4>
                      </div>
                      <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {cmd.command}
                      </span>
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed dark:text-slate-300">
                      {cmd.summary}
                    </p>

                    {cmd.items && cmd.items.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-0.5">
                        {cmd.items.map((item, idx) => {
                          const toneClass =
                            item.tone === 'good'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : item.tone === 'warn'
                                ? 'text-amber-700 dark:text-amber-400'
                                : item.tone === 'bad'
                                  ? 'text-red-700 dark:text-red-400'
                                  : 'text-slate-900 dark:text-slate-100';
                          return (
                            <div
                              key={`${msg.id}-i-${idx}`}
                              className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-2.5 py-2 dark:border-slate-800 dark:bg-slate-950/60"
                            >
                              <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
                                {item.label}
                              </p>
                              <p className={`text-[11px] font-semibold leading-snug ${toneClass}`}>
                                {item.value}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {cmd.suggestedFollowUps && cmd.suggestedFollowUps.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          Atalhos:
                        </span>
                        {cmd.suggestedFollowUps.map((followUp) => (
                          <button
                            key={followUp}
                            type="button"
                            disabled={askingAi}
                            onClick={() => void handleExecuteCommand(followUp)}
                            className="px-2 py-0.5 rounded font-mono text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 transition-colors cursor-pointer disabled:opacity-50 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70 dark:hover:bg-emerald-900/60"
                          >
                            {followUp}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {askingAi && (
              <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-xs text-slate-500 mr-8 animate-pulse dark:bg-slate-900 dark:border-slate-700/80 dark:text-slate-400">
                {config.employeeName} está consultando MRR, licenças e telemetria...
              </div>
            )}

            {chatError && (
              <div
                role="alert"
                className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-[11px] text-red-800 dark:bg-red-950/45 dark:border-red-800/80 dark:text-red-300"
              >
                {chatError}
              </div>
            )}
          </div>

          <div className="relative border-t border-slate-200 bg-white dark:border-slate-700/80 dark:bg-slate-900">
            {slashSuggestions.length > 0 && (
              <div
                role="listbox"
                aria-label="Sugestões de comandos"
                className="absolute bottom-full left-2 right-2 mb-1.5 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg p-1.5 space-y-0.5 z-20 dark:border-slate-700 dark:bg-slate-900"
              >
                {slashSuggestions.map((def, idx) => {
                  const selected = idx === autocompleteIdx;
                  return (
                    <button
                      key={def.command}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onMouseEnter={() => setAutocompleteIdx(idx)}
                      onClick={() => {
                        setChatInput(def.usage.includes('<') || def.usage.includes('[') ? `${def.command} ` : def.command);
                        if (!def.usage.includes('<') && !def.usage.includes('[')) {
                          void handleExecuteCommand(def.command);
                        }
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-emerald-50 text-emerald-950 dark:bg-emerald-950/60 dark:text-emerald-100'
                          : 'hover:bg-slate-50 text-slate-800 dark:hover:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                          {def.usage}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {def.description}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
                          def.category === 'acao'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {def.category === 'acao' ? 'Ação' : 'Consulta'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <form
              onSubmit={handleChatSubmit}
              className="p-3 flex items-center gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (slashSuggestions.length === 0) return;
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setAutocompleteIdx((prev) => (prev + 1) % slashSuggestions.length);
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setAutocompleteIdx(
                      (prev) => (prev - 1 + slashSuggestions.length) % slashSuggestions.length,
                    );
                  } else if (e.key === 'Tab') {
                    e.preventDefault();
                    const pick = slashSuggestions[autocompleteIdx];
                    if (pick) {
                      setChatInput(
                        pick.usage.includes('<') || pick.usage.includes('[')
                          ? `${pick.command} `
                          : pick.command,
                      );
                    }
                  } else if (e.key === 'Enter' && slashSuggestions.length > 0) {
                    const trimmed = chatInput.trim().toLowerCase();
                    const exactMatch = slashSuggestions.find(
                      (s) => s.command.toLowerCase() === trimmed,
                    );
                    if (!exactMatch) {
                      const pick = slashSuggestions[autocompleteIdx];
                      if (pick) {
                        e.preventDefault();
                        if (pick.usage.includes('<') || pick.usage.includes('[')) {
                          setChatInput(`${pick.command} `);
                        } else {
                          void handleExecuteCommand(pick.command);
                        }
                      }
                    }
                  } else if (e.key === 'Escape') {
                    setChatInput('');
                  }
                }}
                maxLength={600}
                aria-label="Comando ou pergunta para Vega"
                placeholder="Digite /mrr, /auditar, /autopilot ou /ajuda..."
                className="flex-1 min-w-0 min-h-[40px] px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 dark:border-slate-600"
              />
              <button
                type="submit"
                disabled={askingAi || !chatInput.trim()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Executar</span>
              </button>
            </form>
          </div>
        </section>
      )}

      {/* SECTION 3: Tenant Health Radar + Immutable Audit Log */}
      {activeSection === 'radar' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
          {/* Tenant Health Radar */}
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden dark:bg-slate-900 dark:border-slate-700/80">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 dark:border-slate-700/80">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Radar de Saúde dos Tenants
                </h3>
                <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400">
                  Ordenado por prioridade de risco.
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-600 tabular-nums dark:text-slate-300 shrink-0">
                {sortedTenants.length} empresa(s)
              </span>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {sortedTenants.map((item) => (
                <div key={item.tenantId} className="p-3.5 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {item.companyName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 uppercase">
                        {item.planId} · {item.daysRemaining}d · <span className="capitalize">{item.effectiveStatus}</span>
                      </p>
                    </div>
                    <span className={`text-xs font-bold tabular-nums shrink-0 ${healthColorClass(item.healthScore)}`}>
                      {item.healthScore}/100
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                    <span className="truncate">
                      {item.flags.length > 0 ? item.flags.join(' · ') : 'Operação normal'}
                    </span>
                    <span
                      className={`shrink-0 tabular-nums ${
                        item.quotaPercent >= 80 ? 'font-semibold text-amber-700 dark:text-amber-400' : ''
                      }`}
                    >
                      Cota {item.quotaPercent}%
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500 dark:bg-slate-950/60 dark:border-slate-700/80 dark:text-slate-400">
                    <th className="py-2.5 px-4 font-semibold">Tenant</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                    <th className="py-2.5 px-3 font-semibold">Cota</th>
                    <th className="py-2.5 px-3 font-semibold">Saúde</th>
                    <th className="py-2.5 px-4 font-semibold">Sinais Detectados</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sortedTenants.map((item) => (
                    <tr key={item.tenantId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/60">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">{item.companyName}</p>
                        <p className="text-[11px] text-slate-500 uppercase dark:text-slate-400">
                          {item.planId} · {item.daysRemaining}d restantes
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        <span className="capitalize font-medium text-slate-700 dark:text-slate-300">
                          {item.effectiveStatus}
                        </span>
                      </td>
                      <td className="py-3 px-3 tabular-nums">
                        <span
                          className={
                            item.quotaPercent >= 80
                              ? 'font-semibold text-amber-700 dark:text-amber-400'
                              : 'text-slate-700 dark:text-slate-300'
                          }
                        >
                          {item.quotaPercent}%
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span className={`font-bold tabular-nums ${healthColorClass(item.healthScore)}`}>
                          {item.healthScore}/100
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[11px] text-slate-600 dark:text-slate-300">
                        {item.flags.length > 0 ? item.flags.join(' · ') : 'Operação normal'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Immutable Audit Log */}
          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden dark:bg-slate-900 dark:border-slate-700/80">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 dark:border-slate-700/80">
              <div className="flex items-center gap-2 min-w-0">
                <History className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    Auditoria & Confiança
                  </h3>
                  <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400">
                    Histórico imutável de execuções.
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-semibold text-slate-500 tabular-nums dark:text-slate-400 shrink-0">
                {config.auditLog.length} reg.
              </span>
            </div>

            <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto dark:divide-slate-800">
              {config.auditLog.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  As ações executadas pelo piloto automático ou aprovadas por você aparecerão aqui.
                </div>
              ) : (
                config.auditLog.map((entry) => (
                  <div key={entry.id} className="p-3.5 sm:p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span
                        className={`font-semibold px-2 py-0.5 rounded ${
                          entry.actor === 'ia_autonoma'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/80'
                            : 'bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700/80'
                        }`}
                      >
                        {entry.actor === 'ia_autonoma'
                          ? `${config.employeeName} (Auto)`
                          : 'Super Admin'}
                      </span>
                      <span className="text-slate-400 shrink-0">{formatRelativeTime(entry.timestamp)}</span>
                    </div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{entry.actionTitle}</p>
                    <p className="text-[11px] text-slate-600 leading-relaxed dark:text-slate-300">{entry.details}</p>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5 dark:text-slate-400">
                      <span className="truncate">Alvo: {entry.targetName}</span>
                      {typeof entry.impactBRL === 'number' && entry.impactBRL > 0 && (
                        <span className="font-semibold text-slate-700 tabular-nums dark:text-slate-300 shrink-0">
                          {formatBRL(entry.impactBRL)}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* SECTION 4: Delegated Mandates & Governance Form */}
      {activeSection === 'regras' && (
        <form
          onSubmit={handleSaveGovernance}
          className="bg-white border border-slate-200 rounded-xl overflow-hidden dark:bg-slate-900 dark:border-slate-700/80"
        >
          <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 dark:border-slate-700/80">
            <div className="flex items-center gap-2 min-w-0">
              <Sliders className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  Missões Delegadas & Regras
                </h3>
                <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400">
                  Defina exatamente o que seu Funcionário de IA pode fazer sozinho e seus tetos.
                </p>
              </div>
            </div>
            <button
              type="submit"
              disabled={savingGovernance}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {savingGovernance ? 'Salvando...' : 'Salvar Regras'}
            </button>
          </div>

          <div className="p-4 sm:p-5 space-y-4 sm:space-y-5">
            {/* Identity & Financial Cap */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1 block">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Nome do Funcionário IA
                </span>
                <input
                  type="text"
                  value={employeeName}
                  onChange={(e) => setEmployeeName(e.target.value)}
                  maxLength={40}
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 dark:border-slate-600"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Cargo Executivo</span>
                <input
                  type="text"
                  value={employeeTitle}
                  onChange={(e) => setEmployeeTitle(e.target.value)}
                  maxLength={80}
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 dark:border-slate-600"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Teto Auto-Comissão (R$)
                </span>
                <input
                  type="number"
                  min={0}
                  max={50000}
                  step={50}
                  value={maxCommissionCap}
                  onChange={(e) => setMaxCommissionCap(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 dark:border-slate-600"
                />
              </label>
            </div>

            <label className="space-y-1 block">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Diretrizes Executivas do Fundador
              </span>
              <textarea
                rows={2}
                value={executiveInstructions}
                onChange={(e) => setExecutiveInstructions(e.target.value)}
                maxLength={1000}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 dark:border-slate-600"
              />
            </label>

            {/* Mandates List */}
            <div className="space-y-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Playbooks Autônomos ({mandateDrafts.length})
              </p>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                {mandateDrafts.map((mandate) => (
                  <div
                    key={mandate.id}
                    className={`rounded-lg border p-3.5 space-y-2.5 ${
                      mandate.enabled
                        ? 'border-slate-200 bg-white dark:border-slate-700/80 dark:bg-slate-900'
                        : 'border-slate-200/70 bg-slate-50/70 opacity-75 dark:border-slate-700/80 dark:bg-slate-950/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {mandate.title}
                          </span>
                          <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                            {mandate.executionsCount} exec.
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 leading-relaxed dark:text-slate-400">
                          {mandate.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-[11px] dark:border-slate-800">
                      <div className="flex items-center gap-3">
                        <label className="inline-flex items-center gap-1.5 min-h-[32px] cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={mandate.enabled}
                            onChange={(e) =>
                              setMandateDrafts((prev) =>
                                prev.map((m) =>
                                  m.id === mandate.id ? { ...m, enabled: e.target.checked } : m,
                                ),
                              )
                            }
                            className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 dark:border-slate-600"
                          />
                          <span className="font-medium text-slate-700 dark:text-slate-300">Ativa</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 min-h-[32px] cursor-pointer select-none">
                          <input
                            type="checkbox"
                            disabled={!mandate.enabled}
                            checked={mandate.autoExecuteInHybrid}
                            onChange={(e) =>
                              setMandateDrafts((prev) =>
                                prev.map((m) =>
                                  m.id === mandate.id
                                    ? { ...m, autoExecuteInHybrid: e.target.checked }
                                    : m,
                                ),
                              )
                            }
                            className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 disabled:opacity-50 dark:border-slate-600"
                          />
                          <span className="font-medium text-slate-700 dark:text-slate-300">Auto</span>
                        </label>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-slate-500 dark:text-slate-400 truncate max-w-[140px]">
                          {mandate.thresholdLabel}
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={50000}
                          disabled={!mandate.enabled}
                          value={mandate.thresholdValue}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setMandateDrafts((prev) =>
                              prev.map((m) =>
                                m.id === mandate.id
                                  ? { ...m, thresholdValue: Number.isFinite(val) ? val : m.thresholdValue }
                                  : m,
                              ),
                            );
                          }}
                          className="w-20 min-h-[36px] px-2 py-1 text-right text-xs tabular-nums bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 rounded-md focus:outline-none focus:border-emerald-600 disabled:opacity-50 dark:border-slate-600"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
