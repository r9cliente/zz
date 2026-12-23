import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Clock,
  MessageSquare,
  SlidersHorizontal,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { formatBRL, type Invoice, type Lead, type LeadStage } from '../../shared/consortium';
import {
  applySimulatorLevers,
  computePredictiveClosingSummary,
  type ClosingHorizonId,
  type LeadClosingPrediction,
  type SimulatorLeverId,
} from '../../shared/predictiveClosing';

interface PredictiveClosingPanelProps {
  leads: Lead[];
  invoices?: Invoice[];
  stageLabels?: Record<LeadStage, string>;
  onOpenLeadConversation: (leadId: string) => void;
  onOpenFollowUp?: () => void;
  onOpenTrainer?: () => void;
}

type PanelTabId = 'previsoes' | 'fatores' | 'simulador';
type SortMode = 'expected' | 'probability';

const DEFAULT_STAGE_LABELS: Record<LeadStage, string> = {
  novo: 'Novo',
  qualificado: 'Qualificado',
  simulacao: 'Simulação',
  proposta: 'Proposta',
  fechado: 'Fechado',
};

const HORIZON_STYLE: Record<ClosingHorizonId, string> = {
  '7d': 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-400 dark:border-emerald-800',
  '14d': 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-400 dark:border-sky-800',
  '30d': 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-400 dark:border-amber-800',
  risco: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-400 dark:border-rose-800',
};

const HORIZON_BAR_COLOR: Record<ClosingHorizonId, string> = {
  '7d': 'bg-emerald-500 dark:bg-emerald-400',
  '14d': 'bg-sky-500 dark:bg-sky-400',
  '30d': 'bg-amber-500 dark:bg-amber-400',
  risco: 'bg-rose-500 dark:bg-rose-400',
};

function formatMinutes(min: number | null): string {
  if (min === null) return '—';
  if (min < 1) return '<1 min';
  if (min < 60) return `${Math.round(min)} min`;
  const h = min / 60;
  if (h < 24) return `${h.toFixed(1).replace('.', ',')} h`;
  return `${Math.round(h / 24)} d`;
}

function probToneClasses(pct: number): string {
  if (pct >= 70) return 'text-emerald-700 dark:text-emerald-400';
  if (pct >= 45) return 'text-amber-700 dark:text-amber-400';
  return 'text-rose-700 dark:text-rose-400';
}

function PillarMeter({ label, value }: { label: string; value: number }) {
  const barCls =
    value >= 70
      ? 'bg-emerald-500'
      : value >= 45
        ? 'bg-amber-500'
        : 'bg-rose-500';
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[10px]">
        <span className="text-slate-500 dark:text-slate-400">{label}</span>
        <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200">
          {value}%
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barCls}`}
          style={{ width: `${Math.max(4, Math.min(100, value))}%` }}
        />
      </div>
    </div>
  );
}

export function PredictiveClosingPanel({
  leads,
  invoices = [],
  stageLabels = DEFAULT_STAGE_LABELS,
  onOpenLeadConversation,
  onOpenFollowUp,
  onOpenTrainer,
}: PredictiveClosingPanelProps) {
  const [activeTab, setActiveTab] = useState<PanelTabId>('previsoes');
  const [horizonFilter, setHorizonFilter] = useState<ClosingHorizonId | 'todos'>('todos');
  const [sortMode, setSortMode] = useState<SortMode>('expected');
  const [expandedLeadId, setExpandedLeadId] = useState<string | null>(null);
  const [activeLevers, setActiveLevers] = useState<Set<SimulatorLeverId>>(
    () => new Set<SimulatorLeverId>(['fast_response']),
  );

  const summary = useMemo(
    () => computePredictiveClosingSummary({ leads, invoices }),
    [leads, invoices],
  );

  const simulation = useMemo(
    () => applySimulatorLevers(summary, activeLevers),
    [summary, activeLevers],
  );

  const filteredPredictions = useMemo(() => {
    const list =
      horizonFilter === 'todos'
        ? summary.predictions
        : summary.predictions.filter((p) => p.horizon === horizonFilter);
    return [...list].sort((a, b) =>
      sortMode === 'probability'
        ? b.probabilityPct - a.probabilityPct || b.expectedValueBRL - a.expectedValueBRL
        : b.expectedValueBRL - a.expectedValueBRL || b.probabilityPct - a.probabilityPct,
    );
  }, [summary.predictions, horizonFilter, sortMode]);

  const maxHorizonPipeline = Math.max(
    1,
    ...summary.horizons.map((h) => h.pipelineBRL),
  );

  const toggleLever = (id: SimulatorLeverId) => {
    setActiveLevers((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderLeadRow = (pred: LeadClosingPrediction) => {
    const isExpanded = expandedLeadId === pred.leadId;
    const horizonShort =
      summary.horizons.find((h) => h.id === pred.horizon)?.shortLabel ?? pred.horizon;
    return (
      <li
        key={pred.leadId}
        data-testid={`predictive-lead-${pred.leadId}`}
        className="py-2.5"
      >
        <div className="flex items-start sm:items-center justify-between gap-2.5">
          <button
            type="button"
            aria-expanded={isExpanded}
            onClick={() => setExpandedLeadId(isExpanded ? null : pred.leadId)}
            className="min-w-0 flex-1 text-left space-y-1 cursor-pointer group"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate group-hover:text-emerald-700 dark:group-hover:text-emerald-400">
                {pred.name}
              </span>
              <span
                className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-semibold border rounded ${HORIZON_STYLE[pred.horizon]}`}
              >
                {horizonShort}
              </span>
              <span className="text-[10px] text-slate-400 dark:text-slate-500">
                {stageLabels[pred.stage] ?? pred.stage}
              </span>
              {pred.waitingReply && (
                <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                  Aguardando
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 min-w-0">
              <div className="h-1.5 w-14 sm:w-28 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden shrink-0">
                <div
                  className={`h-full rounded-full ${HORIZON_BAR_COLOR[pred.horizon]}`}
                  style={{ width: `${pred.probabilityPct}%` }}
                />
              </div>
              <span className={`text-[11px] font-mono tabular-nums font-bold shrink-0 ${probToneClasses(pred.probabilityPct)}`}>
                {pred.probabilityPct}%
              </span>
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                <span className="hidden sm:inline">Esperado </span>
                {formatBRL(pred.expectedValueBRL)}
              </span>
            </div>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              aria-label={isExpanded ? `Recolher detalhes de ${pred.name}` : `Ver análise de ${pred.name}`}
              aria-expanded={isExpanded}
              onClick={() => setExpandedLeadId(isExpanded ? null : pred.leadId)}
              className="inline-flex items-center justify-center w-9 min-h-[38px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
            >
              {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            <button
              type="button"
              aria-label={`Abrir conversa de WhatsApp com ${pred.name}`}
              onClick={() => onOpenLeadConversation(pred.leadId)}
              className="inline-flex items-center gap-1 px-2.5 min-h-[38px] text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Abrir</span>
            </button>
          </div>
        </div>

        {isExpanded && (
          <div
            data-testid={`predictive-lead-detail-${pred.leadId}`}
            className="mt-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 p-3 space-y-3"
          >
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <PillarMeter label="Engajamento" value={pred.pillars.engagement} />
              <PillarMeter label="Intenção" value={pred.pillars.intent} />
              <PillarMeter label="Velocidade" value={pred.pillars.velocity} />
              <PillarMeter label="Recência" value={pred.pillars.recency} />
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              <span>Valor total: {formatBRL(pred.dealValueBRL)}</span>
              <span>
                {pred.messageCount} {pred.messageCount === 1 ? 'msg' : 'msgs'} analisadas
              </span>
              <span>Resposta média: {formatMinutes(pred.avgResponseMin)}</span>
              <span>Previsão: ~{pred.estimatedDaysToClose}d</span>
            </div>

            {pred.signals.length > 0 && (
              <div className="space-y-1">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Sinais detectados no WhatsApp
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {pred.signals.map((sig) => (
                    <span
                      key={sig.id}
                      title={sig.snippet || sig.label}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded border ${
                        sig.kind === 'positivo'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                          : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
                      }`}
                    >
                      {sig.label}
                      <strong className="font-mono tabular-nums">
                        {sig.impactPct > 0 ? `+${sig.impactPct}` : sig.impactPct}%
                      </strong>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
              <p className="text-[11px] text-slate-700 dark:text-slate-200">
                <strong className="text-emerald-700 dark:text-emerald-400">Próxima ação:</strong>{' '}
                {pred.recommendedAction}
              </p>
            </div>
          </div>
        )}
      </li>
    );
  };

  return (
    <section
      id="analise-preditiva-fechamento"
      data-testid="predictive-closing-panel"
      className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 sm:p-5 shadow-2xs space-y-4"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Análise Preditiva de Fechamento
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Previsão calibrada pelo histórico real de mensagens, tempo de resposta e sinais do WhatsApp.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono tabular-nums shrink-0">
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200">
            <Sparkles className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
            {summary.confidenceLabel}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300">
            <Clock className="w-3 h-3 text-slate-400" />
            {formatMinutes(summary.avgResponseMinGlobal)}
          </span>
        </div>
      </div>

      {/* 3 Scenario KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 p-3">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Cenário conservador</p>
          <p className="mt-0.5 text-base font-bold font-mono tabular-nums text-slate-800 dark:text-slate-100">
            {formatBRL(summary.scenarios.conservadorBRL)}
          </p>
          <p className="text-[10px] font-mono tabular-nums text-slate-400">
            Piso prudente (-14 pts por lead)
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-900/70 bg-emerald-50/50 dark:bg-emerald-950/30 p-3">
          <p className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
            Previsão realista (base)
          </p>
          <p className="mt-0.5 text-base font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatBRL(summary.scenarios.baseBRL)}
          </p>
          <p className="text-[10px] font-mono tabular-nums text-emerald-700/80 dark:text-emerald-400/80">
            Chance média: {summary.calibratedAvgWinRatePct}% · {summary.totalAnalyzedMessages}{' '}
            {summary.totalAnalyzedMessages === 1 ? 'msg' : 'msgs'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 p-3">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Cenário otimista</p>
          <p className="mt-0.5 text-base font-bold font-mono tabular-nums text-sky-700 dark:text-sky-400">
            {formatBRL(summary.scenarios.otimistaBRL)}
          </p>
          <p className="text-[10px] font-mono tabular-nums text-slate-400">
            {summary.historicalWinRatePct !== null
              ? `Histórico real: ${summary.historicalWinRatePct}% ganhos`
              : `Funil aberto: ${formatBRL(summary.openPipelineBRL)}`}
          </p>
        </div>
      </div>

      {/* Horizon Distribution Interactive Filters */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            Previsão por janela de fechamento
          </span>
          {horizonFilter !== 'todos' && (
            <button
              type="button"
              onClick={() => setHorizonFilter('todos')}
              className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
            >
              Mostrar todas
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          {summary.horizons.map((bucket) => {
            const active = horizonFilter === bucket.id;
            const pctWidth = Math.round((bucket.pipelineBRL / maxHorizonPipeline) * 100);
            return (
              <button
                key={bucket.id}
                type="button"
                aria-pressed={active}
                data-testid={`predictive-horizon-${bucket.id}`}
                onClick={() => {
                  setHorizonFilter(active ? 'todos' : bucket.id);
                  setActiveTab('previsoes');
                }}
                className={`text-left rounded-xl border p-2.5 space-y-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/30'
                    : 'border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900/40'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[11px]">
                  <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {bucket.shortLabel}
                  </span>
                  <span className="font-mono tabular-nums text-[10px] text-slate-400 shrink-0">
                    {bucket.leadCount} {bucket.leadCount === 1 ? 'lead' : 'leads'}
                  </span>
                </div>
                <p className="text-xs font-bold font-mono tabular-nums text-slate-900 dark:text-white truncate">
                  {formatBRL(bucket.expectedBRL)}
                </p>
                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${HORIZON_BAR_COLOR[bucket.id]}`}
                    style={{ width: `${bucket.pipelineBRL > 0 ? Math.max(8, pctWidth) : 0}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3 Sub-Tabs */}
      <div
        role="tablist"
        aria-label="Seções de análise preditiva"
        className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-800 rounded-xl"
      >
        {(
          [
            { id: 'previsoes' as const, short: 'Previsões', full: 'Previsões por lead' },
            { id: 'fatores' as const, short: 'Fatores', full: 'Fatores & sinais' },
            { id: 'simulador' as const, short: 'Simulador', full: 'Simulador E Se' },
          ]
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`predictive-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 min-w-0 min-h-[38px] px-2 sm:px-3 text-xs font-semibold rounded-lg inline-flex items-center justify-center whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-2xs border border-slate-200/80 dark:border-slate-700'
                  : 'text-slate-600 dark:text-slate-300 border border-transparent hover:text-slate-900 dark:hover:text-white'
                }`}
            >
              <span className="sm:hidden">{tab.short}</span>
              <span className="hidden sm:inline">{tab.full}</span>
            </button>
          );
        })}
      </div>

      {/* Tab: Previsões por lead */}
      {activeTab === 'previsoes' && (
        <div className="space-y-2">
          {summary.predictions.length > 0 && (
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-500 dark:text-slate-400">
                Toque em um lead para inspecionar os sinais do WhatsApp.
              </span>
              <button
                type="button"
                onClick={() =>
                  setSortMode((prev) => (prev === 'expected' ? 'probability' : 'expected'))
                }
                className="shrink-0 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer whitespace-nowrap"
              >
                Ordenar: {sortMode === 'expected' ? 'Valor' : 'Chance'}
              </button>
            </div>
          )}

          {filteredPredictions.length === 0 ? (
            <div className="py-5 text-center space-y-1.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Nenhum lead nesta janela de fechamento.
              </p>
              {horizonFilter !== 'todos' && (
                <button
                  type="button"
                  onClick={() => setHorizonFilter('todos')}
                  className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Ver todos os leads abertos
                </button>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredPredictions.map(renderLeadRow)}
            </ul>
          )}
        </div>
      )}

      {/* Tab: Fatores & Sinais */}
      {activeTab === 'fatores' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-xl border border-emerald-200/70 dark:border-emerald-900/60 bg-emerald-50/30 dark:bg-emerald-950/20 p-3 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              <TrendingUp className="w-3.5 h-3.5 shrink-0" />
              Sinais que aceleram fechamento
            </div>
            {summary.positiveFactors.length === 0 ? (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Ainda não há sinais fortes de compra nas mensagens abertas.
              </p>
            ) : (
              <ul className="space-y-2">
                {summary.positiveFactors.map((factor) => (
                  <li
                    key={factor.id}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 dark:text-slate-100 truncate">
                        {factor.label}
                      </p>
                      <p className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {factor.leadCount} {factor.leadCount === 1 ? 'lead' : 'leads'} ·{' '}
                        {formatBRL(factor.affectedValueBRL)}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono tabular-nums text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                      +{factor.avgImpactPct}%
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-rose-200/70 dark:border-rose-900/60 bg-rose-50/30 dark:bg-rose-950/20 p-3 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-800 dark:text-rose-300">
              <TrendingDown className="w-3.5 h-3.5 shrink-0" />
              Atritos que travam conversão
            </div>
            {summary.frictionFactors.length === 0 ? (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Nenhum atrito crítico detectado nas conversas abertas.
              </p>
            ) : (
              <ul className="space-y-2">
                {summary.frictionFactors.map((factor) => (
                  <li
                    key={factor.id}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 dark:text-slate-100 truncate">
                        {factor.label}
                      </p>
                      <p className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {factor.leadCount} {factor.leadCount === 1 ? 'lead' : 'leads'} ·{' '}
                        {formatBRL(factor.affectedValueBRL)}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono tabular-nums text-[11px] font-bold text-rose-700 dark:text-rose-400">
                      {factor.avgImpactPct}%
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {(onOpenTrainer || onOpenFollowUp) && (
              <div className="pt-2 border-t border-rose-200/60 dark:border-rose-900/50 flex flex-wrap gap-3">
                {onOpenTrainer && (
                  <button
                    type="button"
                    onClick={onOpenTrainer}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Treinar respostas no mascote
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                )}
                {onOpenFollowUp && (
                  <button
                    type="button"
                    onClick={onOpenFollowUp}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:underline cursor-pointer"
                  >
                    Ir para Follow-up
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab: Simulador E Se */}
      {activeTab === 'simulador' && (
        <div className="space-y-3">
          <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-900/70 bg-emerald-50/40 dark:bg-emerald-950/25 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <SlidersHorizontal className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  Projeção simulada: {formatBRL(simulation.simulatedExpectedBRL)}
                </p>
                <p className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  Ganho estimado: +{formatBRL(simulation.deltaBRL)} · Taxa {simulation.simulatedWinRatePct}%
                  {simulation.deltaWinRatePct > 0 ? ` (+${simulation.deltaWinRatePct} pts)` : ''}
                </p>
              </div>
            </div>
            <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
              Base: {formatBRL(summary.scenarios.baseBRL)}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {summary.levers.map((lever) => {
              const checked = activeLevers.has(lever.id);
              const empty = lever.eligibleLeadCount === 0;
              return (
                <button
                  key={lever.id}
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  data-testid={`predictive-lever-${lever.id}`}
                  onClick={() => toggleLever(lever.id)}
                  className={`text-left rounded-xl border p-3 transition-colors cursor-pointer space-y-1 ${
                    checked
                      ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/35'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 hover:border-slate-300 dark:hover:border-slate-700'
                  } ${empty && !checked ? 'opacity-75' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {lever.label}
                    </span>
                    <span
                      className={`shrink-0 w-8 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                        checked ? 'bg-emerald-600 justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
                      }`}
                    >
                      <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {lever.description}
                  </p>
                  <p className="text-[10px] font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                    +{formatBRL(lever.deltaExpectedBRL)} em {lever.eligibleLeadCount}{' '}
                    {lever.eligibleLeadCount === 1 ? 'lead' : 'leads'}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
