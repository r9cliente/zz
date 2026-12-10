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
import {
  computeFunnelConversionStats,
  formatBRL,
  type FunnelStagePoint,
  type Lead,
  type LeadStage,
} from '../../shared/consortium';
import type { NichePreset } from '../../shared/niches';

interface CrmFunnelChartsProps {
  activeNiche: NichePreset;
  leads: Lead[];
  activeStageFilter: LeadStage | 'todos';
  onSelectStage: (stage: LeadStage | 'todos') => void;
  onOpenNewLeadModal: () => void;
}

type ChartViewMode = 'conversion' | 'volume';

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
    <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 shadow-sm text-xs space-y-1.5 min-w-[210px]">
      <div className="flex items-center justify-between gap-3 pb-1.5 border-b border-slate-100">
        <span className="font-semibold text-slate-900">
          {point.order}. {point.label}
        </span>
        <span className="font-mono tabular-nums font-semibold text-emerald-700">
          {formatPercent(point.conversionFromTopPercent)}
        </span>
      </div>
      <div className="space-y-1 text-slate-600">
        <div className="flex items-center justify-between gap-4">
          <span>Chegaram até esta etapa</span>
          <span className="font-mono tabular-nums font-medium text-slate-900">
            {point.reachedCount} {point.reachedCount === 1 ? 'lead' : 'leads'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span>Atualmente nesta etapa</span>
          <span className="font-mono tabular-nums font-medium text-slate-900">
            {point.currentCount} {point.currentCount === 1 ? 'lead' : 'leads'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span>Avanço da etapa anterior</span>
          <span className="font-mono tabular-nums font-medium text-slate-900">
            {formatPercent(point.stepConversionPercent)}
          </span>
        </div>
        {point.order > 1 && (
          <div className="flex items-center justify-between gap-4">
            <span>Retidos antes desta etapa</span>
            <span className="font-mono tabular-nums font-medium text-amber-700">
              {point.dropOffCount}
            </span>
          </div>
        )}
        {mode === 'volume' ? (
          <>
            <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-100">
              <span>Volume na etapa</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {formatBRL(point.stageVolumeBRL)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span>Volume acumulado</span>
              <span className="font-mono tabular-nums font-semibold text-emerald-700">
                {formatBRL(point.cumulativeVolumeBRL)}
              </span>
            </div>
          </>
        ) : (
          <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-100">
            <span>Valor na etapa</span>
            <span className="font-mono tabular-nums font-medium text-slate-900">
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
  const [viewMode, setViewMode] = useState<ChartViewMode>('conversion');

  const summary = useMemo(
    () => computeFunnelConversionStats(leads, activeNiche.stageLabels),
    [leads, activeNiche.stageLabels],
  );

  const handleStageToggle = (stage: LeadStage) => {
    onSelectStage(activeStageFilter === stage ? 'todos' : stage);
  };

  return (
    <section
      aria-label="Gráficos de conversão do funil de leads"
      data-testid="crm-funnel-charts"
      className="bg-white border border-slate-200 rounded-lg overflow-hidden"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900">
            Taxa de Conversão por Estágio do Funil
          </h2>
          <p className="text-xs text-slate-500">
            Sincronização em tempo real · {summary.totalLeads}{' '}
            {summary.totalLeads === 1 ? 'lead' : 'leads'} no ambiente {activeNiche.name}
          </p>
        </div>

        <div
          role="group"
          aria-label="Modo de visualização dos gráficos do funil"
          className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto shrink-0"
        >
          <button
            type="button"
            aria-pressed={viewMode === 'conversion'}
            onClick={() => setViewMode('conversion')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'conversion'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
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
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Volume por Estágio (R$)
          </button>
        </div>
      </div>

      {/* Inline Funnel KPI Strip (Hairline Divided, Zero Nested Cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 border-b border-slate-200">
        <div className="px-4 sm:px-5 py-3.5 bg-slate-50/90">
          <p className="text-xs text-slate-500">Conversão final ({activeNiche.stageLabels.fechado})</p>
          <p
            data-testid="funnel-overall-conversion"
            className="mt-1 text-lg font-semibold font-mono tabular-nums text-emerald-700"
          >
            {formatPercent(summary.overallConversionPercent)}
          </p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
            {summary.closedLeads} de {summary.totalLeads} leads convertidos
          </p>
        </div>

        <div className="px-4 sm:px-5 py-3.5 bg-slate-50/90">
          <p className="text-xs text-slate-500">
            Avanço para {activeNiche.stageLabels.qualificado}
          </p>
          <p className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900">
            {formatPercent(summary.qualifiedRatePercent)}
          </p>
          <p className="text-[11px] text-slate-500">Leads que passaram do contato inicial</p>
        </div>

        <div className="px-4 sm:px-5 py-3.5 bg-slate-50/90">
          <p className="text-xs text-slate-500">Ticket médio no funil</p>
          <p className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900">
            {formatBRL(summary.avgTicketBRL)}
          </p>
          <p className="text-[11px] text-slate-500">{activeNiche.valueLabel}</p>
        </div>

        <div className="px-4 sm:px-5 py-3.5 bg-slate-50/90">
          <p className="text-xs text-slate-500">Maior ponto de retenção</p>
          <p className="mt-1 text-sm font-semibold text-slate-900 truncate">
            {summary.bottleneckStage
              ? `${summary.bottleneckStage.label} (${formatPercent(summary.bottleneckStage.stepConversionPercent)})`
              : summary.totalLeads > 0
                ? 'Fluxo sem retenção'
                : 'Aguardando leads'}
          </p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
            {summary.bottleneckStage
              ? `${summary.bottleneckStage.dropOffCount} ${summary.bottleneckStage.dropOffCount === 1 ? 'lead retido' : 'leads retidos'} na etapa anterior`
              : 'Avanço uniforme entre estágios'}
          </p>
        </div>
      </div>

      {summary.totalLeads === 0 ? (
        <div className="p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-900">
            Sem leads suficientes para traçar a curva de conversão
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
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
      ) : (
        <>
          {/* Two Complementary Recharts Visualizations */}
          <div className="p-5 grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Left Chart: Cumulative Conversion % & Step-by-Step Conversion % */}
            <div className="xl:col-span-7 min-w-0 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-slate-900">
                    Curva de Conversão por Estágio (%)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Percentual acumulado desde o topo do funil e taxa de avanço entre estágios consecutivos
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-600 shrink-0">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span className="w-2.5 h-0.5 bg-emerald-700 inline-block" aria-hidden="true" />
                    Conversão acumulada
                  </span>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span className="w-2.5 h-0.5 bg-slate-800 inline-block border-t border-dashed border-slate-800" aria-hidden="true" />
                    Avanço da etapa
                  </span>
                </div>
              </div>

              <div className="w-full h-[250px] min-w-0" data-testid="recharts-conversion-curve">
                <ResponsiveContainer width="100%" height={250} minWidth={0}>
                  <ComposedChart
                    data={summary.stages}
                    margin={{ top: 10, right: 24, left: -12, bottom: 4 }}
                  >
                    <defs>
                      <linearGradient id="funnelConversionGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#047857" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#047857" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="label"
                      interval={0}
                      padding={{ left: 10, right: 10 }}
                      tickFormatter={formatAxisStageLabel}
                      tick={{ fontSize: 10.5, fill: '#475569' }}
                      tickLine={false}
                      axisLine={{ stroke: '#CBD5E1' }}
                    />
                    <YAxis
                      domain={[0, 100]}
                      ticks={[0, 25, 50, 75, 100]}
                      tickFormatter={(val: number) => `${val}%`}
                      tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'ui-monospace, monospace' }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip content={<FunnelTooltip mode={viewMode} />} />
                    <Area
                      type="monotone"
                      dataKey="conversionFromTopPercent"
                      name="Conversão acumulada"
                      stroke="#047857"
                      strokeWidth={2.25}
                      fill="url(#funnelConversionGradient)"
                      dot={{ r: 4, fill: '#047857', strokeWidth: 2, stroke: '#FFFFFF' }}
                      activeDot={{ r: 6, fill: '#065F46', stroke: '#FFFFFF', strokeWidth: 2 }}
                      animationDuration={220}
                    />
                    <Line
                      type="monotone"
                      dataKey="stepConversionPercent"
                      name="Avanço da etapa"
                      stroke="#0F172A"
                      strokeWidth={1.75}
                      strokeDasharray="4 4"
                      dot={{ r: 3.5, fill: '#0F172A', strokeWidth: 1.5, stroke: '#FFFFFF' }}
                      activeDot={{ r: 5, fill: '#0F172A' }}
                      animationDuration={220}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Right Chart: Funnel Leads Distribution OR Financial Volume by Stage */}
            <div className="xl:col-span-5 min-w-0 space-y-3 xl:border-l xl:border-slate-200 xl:pl-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-slate-900">
                    {viewMode === 'conversion'
                      ? 'Leads por Estágio (Alcançaram vs. Atuais)'
                      : 'Volume Financeiro por Estágio (R$)'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {viewMode === 'conversion'
                      ? 'Clique em qualquer barra para filtrar os leads da tabela abaixo'
                      : 'Distribuição do valor estimado em cada etapa do funil'}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-600 shrink-0">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-slate-200 inline-block" aria-hidden="true" />
                    {viewMode === 'conversion' ? 'Alcançaram' : 'Acumulado'}
                  </span>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-700 inline-block" aria-hidden="true" />
                    {viewMode === 'conversion' ? 'Na etapa' : 'Na etapa'}
                  </span>
                </div>
              </div>

              <div className="w-full h-[250px] min-w-0" data-testid="recharts-stage-bars">
                <ResponsiveContainer width="100%" height={250} minWidth={0}>
                  <BarChart
                    data={summary.stages}
                    layout="vertical"
                    margin={{ top: 8, right: 36, left: 6, bottom: 4 }}
                    barGap={3}
                  >
                    <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" horizontal={false} />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tickFormatter={(val: number) =>
                        viewMode === 'volume' ? formatCompactBRL(val) : String(val)
                      }
                      tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'ui-monospace, monospace' }}
                      tickLine={false}
                      axisLine={{ stroke: '#CBD5E1' }}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={96}
                      tick={{ fontSize: 11, fill: '#334155' }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }}
                      content={<FunnelTooltip mode={viewMode} />}
                    />
                    <Bar
                      dataKey={viewMode === 'conversion' ? 'reachedCount' : 'cumulativeVolumeBRL'}
                      name={viewMode === 'conversion' ? 'Alcançaram' : 'Volume acumulado'}
                      fill="#CBD5E1"
                      radius={[0, 4, 4, 0]}
                      barSize={12}
                      animationDuration={220}
                      onClick={(data) => {
                        const stage = (data as { stage?: LeadStage })?.stage;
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
                        const stage = (data as { stage?: LeadStage })?.stage;
                        if (stage) handleStageToggle(stage);
                      }}
                      className="cursor-pointer"
                    >
                      {summary.stages.map((entry) => {
                        const isSelected = activeStageFilter === entry.stage;
                        const fill =
                          activeStageFilter === 'todos'
                            ? '#047857'
                            : isSelected
                              ? '#065F46'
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
            className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-t border-slate-200"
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
                      ? 'bg-emerald-50/70'
                      : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-semibold truncate ${
                        selected ? 'text-emerald-800' : 'text-slate-800'
                      }`}
                    >
                      {point.label}
                    </span>
                    <span className="text-xs font-mono tabular-nums font-semibold text-emerald-700 shrink-0">
                      {formatPercent(point.conversionFromTopPercent)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-500">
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
