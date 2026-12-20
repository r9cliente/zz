import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  History,
  Play,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sliders,
  Sparkles,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import { formatBRL } from '../../shared/consortium';
import type { MrrAnalyticsSummary } from '../../shared/billing';
import type {
  FleetDiagnosticsReport,
  SuperAdminActionCategory,
  SuperAdminAiAction,
  SuperAdminAiConfig,
  SuperAdminAutonomyMode,
  SuperAdminBriefing,
  SuperAdminMandateId,
} from '../../shared/superAdminAi';
import { GreenMascot, OrangeMascot } from './BrandMascots';

interface AdminAiCommandCenterProps {
  config: SuperAdminAiConfig;
  diagnostics: FleetDiagnosticsReport;
  mrrAnalytics: MrrAnalyticsSummary | null;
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
  onAskAi: (question: string) => Promise<{
    answer: string;
    answeredAt: string;
    employeeName: string;
  }>;
}

type ActionFilter = 'pendentes' | 'critico' | 'oportunidade' | 'executadas';

interface ExecutiveChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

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
  onUpdateConfig,
  onRunAudit,
  onExecuteAction,
  onDismissAction,
  onRunAutopilot,
  onAskAi,
}: AdminAiCommandCenterProps) {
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

  const handleAskQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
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
      const res = await onAskAi(trimmed);
      setChatMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.answer,
          timestamp: res.answeredAt,
        },
      ]);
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
    <div className="space-y-6">
      {/* Executive Command Banner */}
      <section className="bg-slate-950 text-white rounded-2xl border border-slate-800 p-5 sm:p-6 space-y-5 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center shrink-0">
              <GreenMascot
                size={44}
                status={auditing || runningAutopilot ? 'digitando' : 'respondendo'}
              />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-xl font-extrabold tracking-tight text-white">
                  {config.employeeName} · {config.employeeTitle}
                </h2>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 tabular-nums">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Confiabilidade {trustScore}%
                </span>
              </div>
              <p className="text-xs sm:text-[13px] text-slate-300 max-w-2xl leading-relaxed">
                Central executiva autônoma do Super Admin. Audita tenants, previne churn, detecta
                upsells, aprova comissões dentro do teto e registra cada decisão com transparência
                total para você focar no crescimento.
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3 text-slate-400" />
                  Última auditoria: {formatRelativeTime(config.lastAuditAt)}
                </span>
                {config.lastAutopilotAt && (
                  <span className="inline-flex items-center gap-1">
                    <Zap className="w-3 h-3 text-emerald-400" />
                    Último piloto automático: {formatRelativeTime(config.lastAutopilotAt)}
                  </span>
                )}
                <span>
                  {config.mandates.filter((m) => m.enabled).length} de {config.mandates.length}{' '}
                  missões delegadas ativas
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={auditing}
              onClick={() => void handleRunAudit()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${auditing ? 'animate-spin' : ''}`} />
              {auditing ? 'Auditando frota...' : 'Auditar Frota com IA'}
            </button>
            <button
              type="button"
              disabled={runningAutopilot}
              onClick={() => void handleRunAutopilot()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer disabled:opacity-60"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              {runningAutopilot
                ? 'Executando rotina...'
                : `Executar Rotina Delegada${autoReadyCount > 0 ? ` (${autoReadyCount})` : ''}`}
            </button>
          </div>
        </div>

        {/* 3-Way Autonomy Mode Selector */}
        <div className="pt-4 border-t border-slate-800/90 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Nível de Autonomia Delegada
            </span>
            <span className="text-[11px] text-slate-400">
              {autoReadyCount} ação(ões) prontas para piloto automático ·{' '}
              {pendingActions.length - autoReadyCount} aguardando sua aprovação
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {AUTONOMY_MODES.map((mode) => {
              const selected = config.autonomyMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  disabled={savingGovernance}
                  onClick={() => void handleModeChange(mode.id)}
                  className={`text-left rounded-lg p-3 border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-emerald-500/15 border-emerald-400/60 text-white'
                      : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700 hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{mode.label}</span>
                    {selected && (
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
                        Ativo
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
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

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-2.5 dark:bg-slate-900 dark:border-slate-700/80">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>Saúde da Frota</span>
            <Activity className="w-4 h-4 text-[#009966]" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span
              className={`text-3xl font-extrabold tracking-tight tabular-nums ${healthColorClass(
                diagnostics.fleetHealthScore,
              )}`}
            >
              {diagnostics.fleetHealthScore}
            </span>
            <span className="text-xs font-semibold text-slate-400">/ 100</span>
          </div>
          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden dark:bg-slate-800">
            <div
              className={`h-full rounded-full ${healthBarColorClass(diagnostics.fleetHealthScore)}`}
              style={{ width: `${Math.max(4, Math.min(100, diagnostics.fleetHealthScore))}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {diagnostics.tenantInsights.length} tenant(s) monitorados continuamente
          </p>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-2.5 dark:bg-slate-900 dark:border-slate-700/80">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>MRR sob Risco</span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-3xl font-extrabold tracking-tight tabular-nums text-slate-950 dark:text-slate-50">
            {formatBRL(diagnostics.mrrAtRiskBRL)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {diagnostics.criticalCount} crítico(s) · {diagnostics.warningCount} em atenção
          </p>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-2.5 dark:bg-slate-900 dark:border-slate-700/80">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>Potencial de Upsell</span>
            <TrendingUp className="w-4 h-4 text-[#009966]" />
          </div>
          <p className="text-3xl font-extrabold tracking-tight tabular-nums text-[#009966]">
            +{formatBRL(diagnostics.upsellPotentialBRL)}
            <span className="text-xs font-semibold text-slate-400">/mês</span>
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {diagnostics.opportunityCount} oportunidade(s) de expansão mapeadas
          </p>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-2.5 dark:bg-slate-900 dark:border-slate-700/80">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>Comissões Pendentes</span>
            <ShieldCheck className="w-4 h-4 text-slate-500 dark:text-slate-400" />
          </div>
          <p className="text-3xl font-extrabold tracking-tight tabular-nums text-slate-950 dark:text-slate-50">
            {formatBRL(diagnostics.pendingCommissionsBRL)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Teto auto-aprovação: {formatBRL(config.maxAutoApproveCommissionBRL)}
            {mrrAnalytics ? ` · MRR ${formatBRL(mrrAnalytics.mrrBrutoBRL)}` : ''}
          </p>
        </div>
      </div>

      {/* Executive AI Briefing */}
      {briefing && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 dark:bg-slate-900 dark:border-slate-700/80">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Briefing Executivo de {config.employeeName}
              </h3>
            </div>
            <div className="flex items-center gap-2 text-[11px]">
              <span
                className={`px-2 py-0.5 rounded font-medium ${
                  briefing.source === 'gemini'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/80'
                    : 'bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700/80'
                }`}
              >
                {briefing.source === 'gemini'
                  ? 'Motor Gemini Executivo'
                  : 'Análise Estruturada em Tempo Real'}
              </span>
              <span className="text-slate-400">{formatRelativeTime(briefing.generatedAt)}</span>
            </div>
          </div>

          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{briefing.headline}</p>
          <p className="text-xs text-slate-600 leading-relaxed dark:text-slate-300">{briefing.executiveSummary}</p>

          {briefing.topPriorities.length > 0 && (
            <div className="pt-2 border-t border-slate-100 space-y-1.5 dark:border-slate-800">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Top Prioridades Recomendadas
              </p>
              <ol className="space-y-1.5">
                {briefing.topPriorities.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                    <span className="w-5 h-5 rounded bg-slate-900 text-white text-[10px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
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

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Decisions Queue, Tenant Health Radar, Delegated Mandates */}
        <div className="lg:col-span-7 space-y-6">
          {/* Action Queue */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden dark:bg-slate-900 dark:border-slate-700/80">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 dark:border-slate-700/80">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Fila de Decisões & Ações Priorizadas
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tudo o que precisa da sua atenção ou já está pronto para o piloto automático.
                </p>
              </div>
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-[11px] font-medium dark:bg-slate-800">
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
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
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
                <div className="p-8 text-center space-y-2">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Nenhuma ação neste filtro
                  </p>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto dark:text-slate-400">
                    {actionFilter === 'pendentes'
                      ? 'Sua operação SaaS está saudável e sem pendências abertas.'
                      : 'Altere o filtro acima ou clique em "Auditar Frota com IA" para nova varredura.'}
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
                      className={`p-4 sm:p-5 border-l-4 ${severityTone} space-y-3`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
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
                                {action.requiresApproval
                                  ? 'Requer aprovação (1 clique)'
                                  : 'Elegível para Autopilot'}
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
                          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{action.title}</h4>
                        </div>

                        <div className="text-right shrink-0">
                          {action.impactBRL > 0 && (
                            <p className="text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100">
                              {formatBRL(action.impactBRL)}
                            </p>
                          )}
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Confiança {action.confidencePercent}%
                          </p>
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 leading-relaxed dark:text-slate-300">{action.rationale}</p>
                      <p className="text-xs text-slate-800 bg-slate-50 border border-slate-200/80 rounded-md px-3 py-2 dark:text-slate-200 dark:bg-slate-950/60 dark:border-slate-700/80">
                        <span className="font-semibold">Ação recomendada:</span>{' '}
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
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {isBusy ? 'Executando...' : 'Aprovar & Executar'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDismissAction(action)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-60 dark:text-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700"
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

          {/* Tenant Health Radar */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden dark:bg-slate-900 dark:border-slate-700/80">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2 dark:border-slate-700/80">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Radar de Saúde dos Tenants
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Ordenado por prioridade de risco — você só olha quem realmente precisa.
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-600 tabular-nums dark:text-slate-300">
                {sortedTenants.length} empresa(s)
              </span>
            </div>

            <div className="overflow-x-auto">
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
                        <span
                          className={`font-bold tabular-nums ${healthColorClass(item.healthScore)}`}
                        >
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

          {/* Delegated Mandates & Governance Form */}
          <form
            onSubmit={handleSaveGovernance}
            className="bg-white border border-slate-200 rounded-xl overflow-hidden dark:bg-slate-900 dark:border-slate-700/80"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 dark:border-slate-700/80">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Missões Delegadas & Regras de Confiança
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Defina exatamente o que seu Funcionário de IA pode fazer sozinho e seus tetos.
                  </p>
                </div>
              </div>
              <button
                type="submit"
                disabled={savingGovernance}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {savingGovernance ? 'Salvando...' : 'Salvar Governança'}
              </button>
            </div>

            <div className="p-5 space-y-5">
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
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 dark:border-slate-600"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Cargo Executivo</span>
                  <input
                    type="text"
                    value={employeeTitle}
                    onChange={(e) => setEmployeeTitle(e.target.value)}
                    maxLength={80}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 dark:border-slate-600"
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
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 dark:border-slate-600"
                  />
                </label>
              </div>

              <label className="space-y-1 block">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Diretrizes Executivas do Fundador (usadas pelo Gemini nos briefings e no copiloto)
                </span>
                <textarea
                  rows={2}
                  value={executiveInstructions}
                  onChange={(e) => setExecutiveInstructions(e.target.value)}
                  maxLength={1000}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 dark:border-slate-600"
                />
              </label>

              {/* 6 Mandates List */}
              <div className="space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Playbooks Autônomos ({mandateDrafts.length})
                </p>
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
                      <div className="space-y-0.5 max-w-md">
                        <div className="flex items-center gap-2">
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

                      <div className="flex items-center gap-3 text-[11px]">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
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
                            className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 dark:border-slate-600"
                          />
                          <span className="font-medium text-slate-700 dark:text-slate-300">Ativa</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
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
                            className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 disabled:opacity-50 dark:border-slate-600"
                          />
                          <span className="font-medium text-slate-700 dark:text-slate-300">Auto no Híbrido</span>
                        </label>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] dark:border-slate-800">
                      <span className="text-slate-500 dark:text-slate-400">{mandate.thresholdLabel}</span>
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
                        className="w-24 px-2 py-1 text-right text-xs tabular-nums border border-slate-300 rounded-md focus:outline-none focus:border-emerald-600 disabled:opacity-50 dark:border-slate-600"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </form>
        </div>

        {/* Right Column: Executive AI Copilot + Immutable Trust Audit Log */}
        <div className="lg:col-span-5 space-y-6">
          {/* Executive Copilot Chat */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col dark:bg-slate-900 dark:border-slate-700/80">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-3 dark:border-slate-700/80">
              <OrangeMascot size={36} status={askingAi ? 'digitando' : 'respondendo'} className="shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Converse com {config.employeeName}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Copiloto Executivo conectado aos dados reais de MRR, licenças e telemetria.
                </p>
              </div>
            </div>

            <div className="p-4 space-y-3 bg-slate-50/60 min-h-[260px] max-h-[380px] overflow-y-auto dark:bg-slate-950/60">
              {chatMessages.length === 0 ? (
                <div className="space-y-3">
                  <p className="text-xs text-slate-600 leading-relaxed dark:text-slate-300">
                    Pergunte qualquer coisa sobre sua operação SaaS sem precisar abrir planilhas ou
                    conferir tenant por tenant:
                  </p>
                  <div className="space-y-2">
                    {QUICK_EXECUTIVE_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        disabled={askingAi}
                        onClick={() => void handleAskQuestion(prompt)}
                        className="w-full text-left px-3 py-2 text-xs text-slate-700 bg-white hover:bg-emerald-50 hover:border-emerald-300 border border-slate-200 rounded-lg transition-colors cursor-pointer dark:text-slate-300 dark:bg-slate-900 dark:hover:bg-emerald-950/60 dark:border-slate-700/80"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-lg px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-slate-900 text-white ml-8'
                        : 'bg-white border border-slate-200 text-slate-800 mr-4 dark:bg-slate-900 dark:border-slate-700/80 dark:text-slate-200'
                    }`}
                  >
                    <p>{msg.text}</p>
                  </div>
                ))
              )}

              {askingAi && (
                <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-xs text-slate-500 mr-8 animate-pulse dark:bg-slate-900 dark:border-slate-700/80 dark:text-slate-400">
                  {config.employeeName} está analisando MRR, licenças e telemetria da frota...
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

            <form
              onSubmit={handleChatSubmit}
              className="p-3 border-t border-slate-200 bg-white flex items-center gap-2 dark:border-slate-700/80 dark:bg-slate-900"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                maxLength={600}
                placeholder={`Pergunte à ${config.employeeName} sobre MRR, churn ou tenants...`}
                className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 dark:border-slate-600"
              />
              <button
                type="submit"
                disabled={askingAi || !chatInput.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                Enviar
              </button>
            </form>
          </section>

          {/* Immutable Audit Log */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden dark:bg-slate-900 dark:border-slate-700/80">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2 dark:border-slate-700/80">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Registro de Auditoria & Confiança
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Histórico imutável de tudo que a IA executou ou que você aprovou.
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                {config.auditLog.length} registro(s)
              </span>
            </div>

            <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto dark:divide-slate-800">
              {config.auditLog.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  As ações executadas pelo piloto automático ou aprovadas por você aparecerão aqui
                  com trilha completa de auditoria.
                </div>
              ) : (
                config.auditLog.map((entry) => (
                  <div key={entry.id} className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span
                        className={`font-semibold px-2 py-0.5 rounded ${
                          entry.actor === 'ia_autonoma'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/80'
                            : 'bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700/80'
                        }`}
                      >
                        {entry.actor === 'ia_autonoma'
                          ? `${config.employeeName} (Autônoma)`
                          : 'Super Admin'}
                      </span>
                      <span className="text-slate-400">{formatRelativeTime(entry.timestamp)}</span>
                    </div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{entry.actionTitle}</p>
                    <p className="text-[11px] text-slate-600 leading-relaxed dark:text-slate-300">{entry.details}</p>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5 dark:text-slate-400">
                      <span>Alvo: {entry.targetName}</span>
                      {typeof entry.impactBRL === 'number' && entry.impactBRL > 0 && (
                        <span className="font-semibold text-slate-700 tabular-nums dark:text-slate-300">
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
      </div>
    </div>
  );
}
