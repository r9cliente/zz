import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Cpu,
  Gauge,
  Layers,
  Play,
  RotateCcw,
  SlidersHorizontal,
  TrendingUp,
  Users,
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
import type { FleetDiagnosticsReport, SuperAdminAiConfig } from '../../shared/superAdminAi';
import {
  buildDailyPriorityPlaybook,
  computeNicheAndPlanPerformance,
  computePartnerRoiInsights,
  computeRevenueForecast,
  computeUnitEconomics,
  detectFleetAnomalies,
  simulateWhatIfScenario,
} from '../../shared/superAdminIntelligence';

interface AdminIntelligenceEnginesPanelProps {
  config: SuperAdminAiConfig;
  diagnostics: FleetDiagnosticsReport;
  mrrAnalytics: MrrAnalyticsSummary | null;
  tenants: TenantRecord[];
  billingTransactions: BillingTransactionRecord[];
  commissions: CommissionRecord[];
  partners: PartnerAffiliateRecord[];
  vpsBlueprints: VpsBlueprintRecord[];
  onExecuteCommand: (command: string) => void;
}

const DEFAULT_SIM = {
  churnReductionPct: 10,
  upsellConversionPct: 25,
  priceIncreasePct: 0,
};

export function AdminIntelligenceEnginesPanel({
  config,
  diagnostics,
  mrrAnalytics,
  tenants,
  billingTransactions,
  commissions,
  partners,
  vpsBlueprints,
  onExecuteCommand,
}: AdminIntelligenceEnginesPanelProps) {
  const [churnReductionPct, setChurnReductionPct] = useState(DEFAULT_SIM.churnReductionPct);
  const [upsellConversionPct, setUpsellConversionPct] = useState(DEFAULT_SIM.upsellConversionPct);
  const [priceIncreasePct, setPriceIncreasePct] = useState(DEFAULT_SIM.priceIncreasePct);

  const safeMrr: MrrAnalyticsSummary = mrrAnalytics ?? {
    mrrBrutoBRL: 0,
    arrBRL: 0,
    arpaBRL: 0,
    payingTenantsCount: 0,
    trialTenantsCount: 0,
    churnedOrBlockedCount: 0,
    churnRatePercent: 0,
    collected30dBRL: 0,
    gatewayFees30dBRL: 0,
    commissionsAccrued30dBRL: 0,
    netRevenue30dBRL: 0,
    pendingCommissionsBRL: 0,
    approvedCommissionsBRL: 0,
    paidCommissionsBRL: 0,
    monthlySeries: [],
    byPlan: [],
    byNiche: [],
  };

  const engineInput = useMemo(
    () => ({
      tenants,
      diagnostics,
      mrrAnalytics: safeMrr,
      billingTransactions,
      commissions,
      partners,
      vpsBlueprints,
      config,
    }),
    [tenants, diagnostics, safeMrr, billingTransactions, commissions, partners, vpsBlueprints, config],
  );

  const forecast = useMemo(() => computeRevenueForecast(engineInput), [engineInput]);
  const anomalies = useMemo(() => detectFleetAnomalies(engineInput), [engineInput]);
  const nicheReport = useMemo(() => computeNicheAndPlanPerformance(engineInput), [engineInput]);
  const partnerRoi = useMemo(() => computePartnerRoiInsights(engineInput), [engineInput]);
  const unitEcon = useMemo(() => computeUnitEconomics(engineInput), [engineInput]);
  const playbook = useMemo(() => buildDailyPriorityPlaybook(engineInput), [engineInput]);
  const simulation = useMemo(
    () =>
      simulateWhatIfScenario(engineInput, {
        churnReductionPct,
        upsellConversionPct,
        priceIncreasePct,
      }),
    [engineInput, churnReductionPct, upsellConversionPct, priceIncreasePct],
  );

  const maxForecastValue = Math.max(
    1,
    ...forecast.horizons.map((h) => h.expansionBRL),
    forecast.currentMrrBRL,
  );

  return (
    <div className="space-y-4 sm:space-y-5" data-testid="intelligence-engines-panel">
      {/* Header banner */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 dark:border-slate-700/80 dark:bg-slate-900">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center shrink-0 dark:bg-emerald-950/60 dark:border-emerald-800/70">
            <Cpu className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              7 Motores de Inteligência Determinística (Sem IA)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Cálculos estatísticos e regras de negócio rodando em tempo real sobre MRR, licenças, comissões, telemetria e VPS — custo zero de API.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onExecuteCommand('/playbook')}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white transition-colors cursor-pointer shrink-0"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          Abrir Playbook no Vega
        </button>
      </section>

      {/* Top 4 summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-1 dark:border-slate-700/80 dark:bg-slate-900">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Projeção Base 30d
          </p>
          <p className="text-lg sm:text-xl font-extrabold tabular-nums text-slate-900 dark:text-slate-100">
            {formatBRL(forecast.horizons[0]?.baseBRL ?? 0)}
          </p>
          <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
            NRR {forecast.projectedNrrPercent}%
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-1 dark:border-slate-700/80 dark:bg-slate-900">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Anomalias Ativas
          </p>
          <p
            className={`text-lg sm:text-xl font-extrabold tabular-nums ${
              anomalies.criticalCount > 0
                ? 'text-red-600 dark:text-red-400'
                : anomalies.anomalies.length > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {anomalies.anomalies.length}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {anomalies.criticalCount} crítica(s) · {anomalies.highCount} alta(s)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-1 dark:border-slate-700/80 dark:bg-slate-900">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Margem Líquida
          </p>
          <p className="text-lg sm:text-xl font-extrabold tabular-nums text-slate-900 dark:text-slate-100">
            {unitEcon.netMarginPercent}%
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            LTV {formatBRL(unitEcon.estimatedLtvBRL)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-1 dark:border-slate-700/80 dark:bg-slate-900">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Concentração Top 1
          </p>
          <p
            className={`text-lg sm:text-xl font-extrabold tabular-nums ${
              unitEcon.topTenantSharePercent >= 50
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {unitEcon.topTenantSharePercent}%
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {unitEcon.topTenantName}
          </p>
        </div>
      </div>

      {/* Playbook Prioritário do Dia */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-700/80 dark:bg-slate-900">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 dark:border-slate-700/80">
          <div className="flex items-center gap-2">
            <Gauge className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Motor 1 · Playbook Prioritário do Dia
            </h4>
          </div>
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            {playbook.nowCount} agora · {playbook.todayCount} hoje · {playbook.weekCount} semana
          </span>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {playbook.items.length === 0 ? (
            <p className="p-5 text-xs text-slate-500 dark:text-slate-400">
              Nenhuma prioridade urgente encontrada agora. Sua operação está em dia.
            </p>
          ) : (
            playbook.items.map((item) => (
              <div
                key={item.id}
                className="p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                      #{item.rank}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                        item.bucket === 'agora'
                          ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800/80'
                          : item.bucket === 'hoje'
                            ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/80'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/80'
                      }`}
                    >
                      {item.bucketLabel}
                    </span>
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.reason}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {item.impactBRL > 0 && (
                    <span className="text-xs font-bold tabular-nums text-slate-700 dark:text-slate-200">
                      {formatBRL(item.impactBRL)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onExecuteCommand(item.command)}
                    className="px-2.5 py-1.5 rounded-md font-mono text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 transition-colors cursor-pointer dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/80 dark:hover:bg-emerald-900/70"
                  >
                    {item.command}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Forecast 30/60/90d + Interactive What-If Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3.5 dark:border-slate-700/80 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Motor 2 · Previsão de Receita 30/60/90d
              </h4>
            </div>
            <button
              type="button"
              onClick={() => onExecuteCommand('/previsao')}
              className="text-[11px] font-mono font-semibold text-emerald-700 hover:underline cursor-pointer dark:text-emerald-400"
            >
              /previsao
            </button>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Renovação próx. 7d: <strong className="text-slate-800 dark:text-slate-200 tabular-nums">{formatBRL(forecast.renewingNext7dBRL)}</strong> · 30d: <strong className="text-slate-800 dark:text-slate-200 tabular-nums">{formatBRL(forecast.renewingNext30dBRL)}</strong>
          </p>

          <div className="space-y-3 pt-1">
            {forecast.horizons.map((h) => (
              <div key={h.days} className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Horizonte {h.label}
                  </span>
                  <span className="tabular-nums text-slate-600 dark:text-slate-400">
                    Cons. {formatBRL(h.conservativeBRL)} · <strong className="text-slate-900 dark:text-slate-100">Base {formatBRL(h.baseBRL)}</strong> · Exp. {formatBRL(h.expansionBRL)}
                  </span>
                </div>
                <div className="relative h-2.5 rounded-full bg-slate-100 overflow-hidden dark:bg-slate-800">
                  <div
                    className="h-full bg-emerald-200 dark:bg-emerald-900/80 rounded-full"
                    style={{ width: `${Math.min(100, (h.expansionBRL / maxForecastValue) * 100)}%` }}
                  />
                  <div
                    className="absolute inset-y-0 left-0 bg-emerald-600 dark:bg-emerald-500 rounded-full"
                    style={{ width: `${Math.min(100, (h.baseBRL / maxForecastValue) * 100)}%` }}
                  />
                  <div
                    className="absolute inset-y-0 left-0 bg-slate-500/70 dark:bg-slate-300/60 rounded-full"
                    style={{ width: `${Math.min(100, (h.conservativeBRL / maxForecastValue) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3.5 dark:border-slate-700/80 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Motor 3 · Simulador What-If Instantâneo
              </h4>
            </div>
            <button
              type="button"
              onClick={() => {
                setChurnReductionPct(DEFAULT_SIM.churnReductionPct);
                setUpsellConversionPct(DEFAULT_SIM.upsellConversionPct);
                setPriceIncreasePct(DEFAULT_SIM.priceIncreasePct);
              }}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 cursor-pointer dark:text-slate-400 dark:hover:text-slate-200"
            >
              <RotateCcw className="w-3 h-3" />
              Resetar
            </button>
          </div>

          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="font-medium text-slate-700 dark:text-slate-300">Redução de churn em risco</span>
                <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">{churnReductionPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={churnReductionPct}
                onChange={(e) => setChurnReductionPct(Number(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="font-medium text-slate-700 dark:text-slate-300">Conversão de upsell mapeado</span>
                <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">{upsellConversionPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={upsellConversionPct}
                onChange={(e) => setUpsellConversionPct(Number(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="font-medium text-slate-700 dark:text-slate-300">Reajuste médio de preço</span>
                <span className="font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {priceIncreasePct > 0 ? `+${priceIncreasePct}%` : `${priceIncreasePct}%`}
                </span>
              </div>
              <input
                type="range"
                min={-20}
                max={40}
                step={2}
                value={priceIncreasePct}
                onChange={(e) => setPriceIncreasePct(Number(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </label>
          </div>

          <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/70 p-3 flex flex-wrap items-center justify-between gap-2 dark:border-emerald-800/70 dark:bg-emerald-950/40">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                MRR Simulado
              </p>
              <p className="text-base font-extrabold tabular-nums text-emerald-950 dark:text-emerald-100">
                {formatBRL(simulation.simulatedMrrBRL)}{' '}
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  ({simulation.deltaMrrBRL >= 0 ? '+' : ''}{formatBRL(simulation.deltaMrrBRL)}/mês)
                </span>
              </p>
              <p className="text-[11px] text-emerald-800/90 tabular-nums dark:text-emerald-300">
                ARR delta: {simulation.deltaArrBRL >= 0 ? '+' : ''}{formatBRL(simulation.deltaArrBRL)}/ano
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onExecuteCommand(`/simular ${churnReductionPct} ${upsellConversionPct} ${priceIncreasePct}`)
              }
              className="px-2.5 py-1.5 rounded-md font-mono text-[11px] font-semibold bg-emerald-700 hover:bg-emerald-800 text-white transition-colors cursor-pointer"
            >
              Enviar p/ Vega
            </button>
          </div>
        </section>
      </div>

      {/* Anomaly Radar */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-700/80 dark:bg-slate-900">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 dark:border-slate-700/80">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Motor 4 · Detecção Estatística de Anomalias (Z-Score)
            </h4>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Baseline latência: {anomalies.baselineLatencyMs} ms (σ {anomalies.latencyStdDevMs})
          </span>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {anomalies.anomalies.length === 0 ? (
            <p className="p-5 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
              Nenhuma anomalia estatística detectada na telemetria de tenants ou VPS.
            </p>
          ) : (
            anomalies.anomalies.slice(0, 8).map((a) => (
              <div
                key={a.id}
                className="p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                        a.severity === 'critica'
                          ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800/80'
                          : a.severity === 'alta'
                            ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/80'
                            : 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {a.severity}
                    </span>
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {a.targetName} · {a.metric}
                    </span>
                    <span className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                      {a.observedValue}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Baseline: {a.baselineValue} — {a.probableCause}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onExecuteCommand(a.recommendedCommand)}
                  className="self-start sm:self-center shrink-0 px-2.5 py-1 rounded-md font-mono text-[11px] font-semibold bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 border border-slate-200 hover:border-emerald-300 transition-colors cursor-pointer dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-emerald-950/60"
                >
                  {a.recommendedCommand}
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Niche & Plan Breakdown + Partner ROI & Unit Economics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-700/80 dark:bg-slate-900">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 dark:border-slate-700/80">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Motor 5 · Nichos & Planos
              </h4>
            </div>
            <button
              type="button"
              onClick={() => onExecuteCommand('/nichos')}
              className="text-[11px] font-mono font-semibold text-emerald-700 hover:underline cursor-pointer dark:text-emerald-400"
            >
              /nichos
            </button>
          </div>
          <div className="p-4 space-y-2.5">
            {nicheReport.byNiche.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">Sem dados de nicho ainda.</p>
            ) : (
              nicheReport.byNiche.slice(0, 6).map((n) => (
                <div key={n.nicheId} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 capitalize">
                      {n.nicheId.replace(/_/g, ' ')} ({n.tenantsCount})
                    </span>
                    <span className="tabular-nums text-[11px] text-slate-600 dark:text-slate-400">
                      <strong className="text-slate-900 dark:text-slate-100">{formatBRL(n.mrrBRL)}</strong> ({n.sharePercent}%) · Saúde {n.avgHealthScore}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden dark:bg-slate-800">
                    <div
                      className="h-full bg-emerald-600 dark:bg-emerald-500 rounded-full"
                      style={{ width: `${Math.min(100, Math.max(4, n.sharePercent))}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-700/80 dark:bg-slate-900">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 dark:border-slate-700/80">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Motor 6 · ROI de Parceiros & Motor 7 · Economia
              </h4>
            </div>
            <button
              type="button"
              onClick={() => onExecuteCommand('/roi-parceiros')}
              className="text-[11px] font-mono font-semibold text-emerald-700 hover:underline cursor-pointer dark:text-emerald-400"
            >
              /roi-parceiros
            </button>
          </div>
          <div className="p-4 space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border border-slate-200/80 bg-slate-50/80 p-2 dark:border-slate-800 dark:bg-slate-950/60">
                <p className="text-[10px] text-slate-500 dark:text-slate-400">Taxa Gateway</p>
                <p className="text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {unitEcon.effectiveGatewayFeePercent}%
                </p>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-slate-50/80 p-2 dark:border-slate-800 dark:bg-slate-950/60">
                <p className="text-[10px] text-slate-500 dark:text-slate-400">Comissão Ef.</p>
                <p className="text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {unitEcon.effectiveCommissionPercent}%
                </p>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-slate-50/80 p-2 dark:border-slate-800 dark:bg-slate-950/60">
                <p className="text-[10px] text-slate-500 dark:text-slate-400">ROI Canal</p>
                <p className="text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {partnerRoi.overallRoiMultiple}x
                </p>
              </div>
            </div>

            {partnerRoi.ranking.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                Nenhum parceiro com receita gerada ainda.
              </p>
            ) : (
              <div className="space-y-2">
                {partnerRoi.ranking.slice(0, 4).map((p, idx) => (
                  <div
                    key={p.partnerId}
                    className="flex items-center justify-between gap-2 text-xs rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/40"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        #{idx + 1} {p.partnerName}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        {p.linkedTenantsCount} emp. · {p.referralCode}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatBRL(p.grossRevenueBRL)}
                      </p>
                      <p className="text-[10px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                        ROI {p.roiMultiple}x
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
