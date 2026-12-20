import { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Filter, RotateCcw, Search, X } from 'lucide-react';
import {
  computeFunnelConversionStats,
  computeFunnelHealthInsight,
  extractFunnelCategories,
  filterLeadsForFunnel,
  formatBRL,
  type FunnelStagePoint,
  type Lead,
  type LeadStage,
} from '../../shared/consortium';
import type { NichePreset } from '../../shared/niches';
import { useTheme } from './ThemeProvider';

interface CrmFunnelChartsProps {
  activeNiche: NichePreset;
  leads: Lead[];
  activeStageFilter: LeadStage | 'todos';
  onSelectStage: (stage: LeadStage | 'todos') => void;
  onOpenNewLeadModal: () => void;
}

type ChartViewMode = 'conversion' | 'volume';
type AiModeFilter = 'todos' | 'ia_ativa' | 'humano';

function formatCompactBRL(value: number): string {
  if (value >= 1_000_000) {
    return `R$ ${(value / 1_000_000).toFixed(1).replace('.', ',')}M`;
  }
  if (value >= 1_000) {
    return `R$ ${(value / 1_000).toFixed(value >= 100_000 ? 0 : 1).replace('.', ',')}k`;
  }
  return `R$ ${Math.round(value)}`;
}

function formatPercent(value: number): string {
  return `${value.toFixed(1).replace('.', ',')}%`;
}

function formatAxisStageLabel(label: string): string {
  if (label.length <= 10) return label;
  const firstWord = label.split(/\s+/)[0];
  return firstWord && firstWord.length >= 3 ? firstWord : `${label.slice(0, 9)}…`;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: FunnelStagePoint }>;
  mode: ChartViewMode;
}

function FunnelTooltip({ active, payload, mode }: CustomTooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2.5 shadow-lg text-xs space-y-1.5 min-w-[210px]">
      <div className="flex items-center justify-between gap-3 pb-1.5 border-b border-slate-100 dark:border-slate-800">
        <span className="font-semibold text-slate-900 dark:text-white">
          {point.order}. {point.label}
        </span>
        <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
          {formatPercent(point.conversionFromTopPercent)}
        </span>
      </div>
      <div className="space-y-1 text-slate-600 dark:text-slate-300">
        <div className="flex items-center justify-between gap-4">
          <span>Chegaram até esta etapa</span>
          <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
            {point.reachedCount} {point.reachedCount === 1 ? 'lead' : 'leads'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span>Atualmente nesta etapa</span>
          <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
            {point.currentCount} {point.currentCount === 1 ? 'lead' : 'leads'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span>Avanço da etapa anterior</span>
          <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
            {formatPercent(point.stepConversionPercent)}
          </span>
        </div>
        {point.order > 1 && (
          <div className="flex items-center justify-between gap-4">
            <span>Retidos antes desta etapa</span>
            <span className="font-mono tabular-nums font-medium text-amber-700 dark:text-amber-400">
              {point.dropOffCount}
            </span>
          </div>
        )}
        {mode === 'volume' ? (
          <>
            <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-100 dark:border-slate-800">
              <span>Volume na etapa</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                {formatBRL(point.stageVolumeBRL)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span>Volume acumulado</span>
              <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                {formatBRL(point.cumulativeVolumeBRL)}
              </span>
            </div>
          </>
        ) : (
          <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-100 dark:border-slate-800">
            <span>Valor na etapa</span>
            <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
              {formatBRL(point.stageVolumeBRL)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function CrmFunnelCharts({
  activeNiche,
  leads,
  activeStageFilter,
  onSelectStage,
  onOpenNewLeadModal,
}: CrmFunnelChartsProps) {
  const { isDark } = useTheme();
  const [viewMode, setViewMode] = useState<ChartViewMode>('conversion');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('todas');
  const [aiModeFilter, setAiModeFilter] = useState<AiModeFilter>('todos');
  const [onlyWithValue, setOnlyWithValue] = useState(false);

  const categories = useMemo(() => extractFunnelCategories(leads), [leads]);

  const filteredLeads = useMemo(
    () =>
      filterLeadsForFunnel(leads, {
        query: searchQuery,
        category: categoryFilter,
        aiMode: aiModeFilter,
        onlyWithValue,
      }),
    [leads, searchQuery, categoryFilter, aiModeFilter, onlyWithValue],
  );

  const summary = useMemo(
    () => computeFunnelConversionStats(filteredLeads, activeNiche.stageLabels),
    [filteredLeads, activeNiche.stageLabels],
  );

  const health = useMemo(() => computeFunnelHealthInsight(summary), [summary]);

  const hasLocalFilters =
    searchQuery.trim().length > 0 ||
    categoryFilter !== 'todas' ||
    aiModeFilter !== 'todos' ||
    onlyWithValue;

  const hasAnyFilter = hasLocalFilters || activeStageFilter !== 'todos';

  const handleClearFilters = () => {
    setSearchQuery('');
    setCategoryFilter('todas');
    setAiModeFilter('todos');
    setOnlyWithValue(false);
    if (activeStageFilter !== 'todos') {
      onSelectStage('todos');
    }
  };

  const handleStageToggle = (stage: LeadStage) => {
    onSelectStage(activeStageFilter === stage ? 'todos' : stage);
  };

  const gridStroke = isDark ? '#1E293B' : '#E2E8F0';
  const axisLineStroke = isDark ? '#334155' : '#CBD5E1';
  const axisTickColor = isDark ? '#94A3B8' : '#475569';
  const axisNumColor = isDark ? '#94A3B8' : '#64748B';
  const areaStroke = isDark ? '#10B981' : '#047857';
  const stepLineColor = isDark ? '#E2E8F0' : '#0F172A';
  const reachedBarFill = isDark ? '#334155' : '#CBD5E1';
  const dotStroke = isDark ? '#0F172A' : '#FFFFFF';
  const cursorFill = isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(15, 23, 42, 0.04)';

  return (
    <section
      aria-label="Gráficos de conversão do funil de leads"
      data-testid="crm-funnel-charts"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden transition-colors"
    >
      {/* Header */}
      <div className="px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Taxa de Conversão por Estágio do Funil
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Sincronização em tempo real · {summary.totalLeads}
            {hasLocalFilters ? ` de ${leads.length}` : ''}{' '}
            {summary.totalLeads === 1 ? 'lead' : 'leads'} no ambiente {activeNiche.name}
          </p>
        </div>

        <div
          role="group"
          aria-label="Modo de visualização dos gráficos do funil"
          className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start sm:self-auto shrink-0"
        >
          <button
            type="button"
            aria-pressed={viewMode === 'conversion'}
            onClick={() => setViewMode('conversion')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'conversion'
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Conversão e Funil (%)
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'volume'}
            onClick={() => setViewMode('volume')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'volume'
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Volume por Estágio (R$)
          </button>
        </div>
      </div>

      {/* Quick Search & Filter Toolbar */}
      {leads.length > 0 && (
        <div className="px-4 sm:px-5 py-3 bg-slate-50/70 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              data-testid="funnel-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar lead, tag ou responsável..."
              className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Limpar busca do funil"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {categories.length > 1 && (
            <select
              aria-label="Filtrar funil por categoria"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="todas">Todas as categorias</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          )}

          <div
            role="group"
            aria-label="Filtrar funil por modo de atendimento"
            className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 text-[11px]"
          >
            {(
              [
                { id: 'todos', label: 'Todos' },
                { id: 'ia_ativa', label: 'IA ativa' },
                { id: 'humano', label: 'Humano' },
              ] as Array<{ id: AiModeFilter; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={aiModeFilter === opt.id}
                onClick={() => setAiModeFilter(opt.id)}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  aiModeFilter === opt.id
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            aria-pressed={onlyWithValue}
            onClick={() => setOnlyWithValue((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
              onlyWithValue
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-800 dark:text-emerald-300'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Filter className="w-3 h-3" />
            Com valor
          </button>

          {hasAnyFilter && (
            <button
              type="button"
              data-testid="funnel-clear-filters-btn"
              onClick={handleClearFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-slate-200/70 dark:bg-slate-800 hover:bg-slate-300/70 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Limpar filtros
            </button>
          )}
        </div>
      )}

      {/* Inline Funnel KPI Strip (Hairline Divided) */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-px bg-slate-200 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-800">
        <div className="px-4 sm:px-5 py-3.5 bg-slate-50/90 dark:bg-slate-900/95">
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
            Conversão final ({activeNiche.stageLabels.fechado})
          </p>
          <p
            data-testid="funnel-overall-conversion"
            className="mt-1 text-lg font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400"
          >
            {formatPercent(summary.overallConversionPercent)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {summary.closedLeads} de {summary.totalLeads} convertidos
          </p>
        </div>

        <div className="px-4 sm:px-5 py-3.5 bg-slate-50/90 dark:bg-slate-900/95">
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
            Avanço para {activeNiche.stageLabels.qualificado}
          </p>
          <p className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatPercent(summary.qualifiedRatePercent)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Passaram do contato inicial
          </p>
        </div>

        <div className="px-4 sm:px-5 py-3.5 bg-slate-50/90 dark:bg-slate-900/95">
          <p className="text-xs text-slate-500 dark:text-slate-400">Pipeline em aberto</p>
          <p className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatCompactBRL(health.openPipelineBRL)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Fechado: {formatCompactBRL(health.closedVolumeBRL)}
          </p>
        </div>

        <div className="px-4 sm:px-5 py-3.5 bg-slate-50/90 dark:bg-slate-900/95">
          <p className="text-xs text-slate-500 dark:text-slate-400">Ticket médio no funil</p>
          <p className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatBRL(summary.avgTicketBRL)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {activeNiche.valueLabel}
          </p>
        </div>

        <div className="col-span-2 lg:col-span-1 px-4 sm:px-5 py-3.5 bg-slate-50/90 dark:bg-slate-900/95">
          <p className="text-xs text-slate-500 dark:text-slate-400">Maior ponto de retenção</p>
          <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white truncate">
            {summary.bottleneckStage
              ? `${summary.bottleneckStage.label} (${formatPercent(summary.bottleneckStage.stepConversionPercent)})`
              : summary.totalLeads > 0
                ? 'Fluxo sem retenção'
                : 'Aguardando leads'}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {summary.bottleneckStage
              ? `${summary.bottleneckStage.dropOffCount} ${summary.bottleneckStage.dropOffCount === 1 ? 'retido' : 'retidos'} na etapa anterior`
              : `${health.activeStagesCount} estágio(s) ativo(s)`}
          </p>
        </div>
      </div>

      {leads.length === 0 ? (
        <div className="p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-900 dark:text-white">
            Sem leads suficientes para traçar a curva de conversão
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Assim que o primeiro contato chegar pelo WhatsApp ou for cadastrado no CRM, os gráficos
            de conversão por estágio serão atualizados automaticamente em tempo real.
          </p>
          <button
            type="button"
            onClick={onOpenNewLeadModal}
            className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer"
          >
            Cadastrar primeiro lead
          </button>
        </div>
      ) : summary.totalLeads === 0 ? (
        <div data-testid="funnel-filtered-empty" className="p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-900 dark:text-white">
            Nenhum lead corresponde aos filtros aplicados
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Ajuste a busca, a categoria ou o modo de atendimento para visualizar novamente as taxas
            de conversão do funil.
          </p>
          <button
            type="button"
            onClick={handleClearFilters}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-700 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Limpar filtros
          </button>
        </div>
      ) : (
        <>
          {/* Two Complementary Recharts Visualizations */}
          <div className="p-4 sm:p-5 grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Left Chart: Cumulative Conversion % & Step-by-Step Conversion % */}
            <div className="xl:col-span-7 min-w-0 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Curva de Conversão por Estágio (%)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Percentual acumulado desde o topo do funil e taxa de avanço entre estágios consecutivos
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-400 shrink-0">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span className="w-2.5 h-0.5 bg-emerald-600 dark:bg-emerald-400 inline-block" aria-hidden="true" />
                    Conversão acumulada
                  </span>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span
                      className="w-2.5 h-0.5 inline-block border-t border-dashed border-slate-800 dark:border-slate-200"
                      aria-hidden="true"
                    />
                    Avanço da etapa
                  </span>
                </div>
              </div>

              <div className="w-full h-[250px] min-w-0" data-testid="recharts-conversion-curve">
                <ResponsiveContainer width="100%" height={250} minWidth={0}>
                  <ComposedChart
                    data={summary.stages}
                    margin={{ top: 10, right: 20, left: -12, bottom: 4 }}
                  >
                    <defs>
                      <linearGradient id="funnelConversionGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={areaStroke} stopOpacity={isDark ? 0.28 : 0.2} />
                        <stop offset="95%" stopColor={areaStroke} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="label"
                      interval={0}
                      padding={{ left: 10, right: 10 }}
                      tickFormatter={formatAxisStageLabel}
                      tick={{ fontSize: 10.5, fill: axisTickColor }}
                      tickLine={false}
                      axisLine={{ stroke: axisLineStroke }}
                    />
                    <YAxis
                      domain={[0, 100]}
                      ticks={[0, 25, 50, 75, 100]}
                      tickFormatter={(val: number) => `${val}%`}
                      tick={{ fontSize: 11, fill: axisNumColor, fontFamily: 'ui-monospace, monospace' }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip content={<FunnelTooltip mode={viewMode} />} />
                    <Area
                      type="monotone"
                      dataKey="conversionFromTopPercent"
                      name="Conversão acumulada"
                      stroke={areaStroke}
                      strokeWidth={2.25}
                      fill="url(#funnelConversionGradient)"
                      dot={{ r: 4, fill: areaStroke, strokeWidth: 2, stroke: dotStroke }}
                      activeDot={{ r: 6, fill: isDark ? '#34D399' : '#065F46', stroke: dotStroke, strokeWidth: 2 }}
                      animationDuration={220}
                    />
                    <Line
                      type="monotone"
                      dataKey="stepConversionPercent"
                      name="Avanço da etapa"
                      stroke={stepLineColor}
                      strokeWidth={1.75}
                      strokeDasharray="4 4"
                      dot={{ r: 3.5, fill: stepLineColor, strokeWidth: 1.5, stroke: dotStroke }}
                      activeDot={{ r: 5, fill: stepLineColor }}
                      animationDuration={220}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Right Chart: Funnel Leads Distribution OR Financial Volume by Stage */}
            <div className="xl:col-span-5 min-w-0 space-y-3 xl:border-l xl:border-slate-200 dark:xl:border-slate-800 xl:pl-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                    {viewMode === 'conversion'
                      ? 'Leads por Estágio (Alcançaram vs. Atuais)'
                      : 'Volume Financeiro por Estágio (R$)'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {viewMode === 'conversion'
                      ? 'Clique em qualquer barra para filtrar os leads da tabela abaixo'
                      : 'Distribuição do valor estimado em cada etapa do funil'}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-400 shrink-0">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-slate-300 dark:bg-slate-700 inline-block" aria-hidden="true" />
                    {viewMode === 'conversion' ? 'Alcançaram' : 'Acumulado'}
                  </span>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-600 dark:bg-emerald-500 inline-block" aria-hidden="true" />
                    Na etapa
                  </span>
                </div>
              </div>

              <div className="w-full h-[250px] min-w-0" data-testid="recharts-stage-bars">
                <ResponsiveContainer width="100%" height={250} minWidth={0}>
                  <BarChart
                    data={summary.stages}
                    layout="vertical"
                    margin={{ top: 8, right: 24, left: 4, bottom: 4 }}
                    barGap={3}
                  >
                    <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" horizontal={false} />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tickFormatter={(val: number) =>
                        viewMode === 'volume' ? formatCompactBRL(val) : String(val)
                      }
                      tick={{ fontSize: 11, fill: axisNumColor, fontFamily: 'ui-monospace, monospace' }}
                      tickLine={false}
                      axisLine={{ stroke: axisLineStroke }}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={88}
                      tickFormatter={formatAxisStageLabel}
                      tick={{ fontSize: 11, fill: axisTickColor }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: cursorFill }}
                      content={<FunnelTooltip mode={viewMode} />}
                    />
                    <Bar
                      dataKey={viewMode === 'conversion' ? 'reachedCount' : 'cumulativeVolumeBRL'}
                      name={viewMode === 'conversion' ? 'Alcançaram' : 'Volume acumulado'}
                      fill={reachedBarFill}
                      radius={[0, 4, 4, 0]}
                      barSize={12}
                      animationDuration={220}
                      onClick={(data) => {
                        const raw = data as { stage?: LeadStage; payload?: { stage?: LeadStage } };
                        const stage = raw?.stage ?? raw?.payload?.stage;
                        if (stage) handleStageToggle(stage);
                      }}
                      className="cursor-pointer"
                    />
                    <Bar
                      dataKey={viewMode === 'conversion' ? 'currentCount' : 'stageVolumeBRL'}
                      name={viewMode === 'conversion' ? 'Na etapa' : 'Volume na etapa'}
                      radius={[0, 4, 4, 0]}
                      barSize={12}
                      animationDuration={220}
                      onClick={(data) => {
                        const raw = data as { stage?: LeadStage; payload?: { stage?: LeadStage } };
                        const stage = raw?.stage ?? raw?.payload?.stage;
                        if (stage) handleStageToggle(stage);
                      }}
                      className="cursor-pointer"
                    >
                      {summary.stages.map((entry) => {
                        const isSelected = activeStageFilter === entry.stage;
                        const fill =
                          activeStageFilter === 'todos'
                            ? areaStroke
                            : isSelected
                              ? isDark
                                ? '#34D399'
                                : '#065F46'
                              : isDark
                                ? '#475569'
                                : '#94A3B8';
                        return <Cell key={`cell-${entry.stage}`} fill={fill} />;
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Interactive Stage-by-Stage Conversion Breakdown Strip */}
          <div
            role="group"
            aria-label="Resumo de conversão por estágio — clique para filtrar"
            className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800"
          >
            {summary.stages.map((point) => {
              const selected = activeStageFilter === point.stage;
              return (
                <button
                  key={point.stage}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleStageToggle(point.stage)}
                  className={`px-4 py-3 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'bg-emerald-50/80 dark:bg-emerald-950/50'
                      : 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-semibold truncate ${
                        selected
                          ? 'text-emerald-800 dark:text-emerald-300'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {point.label}
                    </span>
                    <span className="text-xs font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                      {formatPercent(point.conversionFromTopPercent)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {point.currentCount} {point.currentCount === 1 ? 'atual' : 'atuais'} ·{' '}
                    {point.reachedCount} no funil
                  </p>
                </button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
