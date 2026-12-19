import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Clock,
  RefreshCw,
  Timer,
  Users,
} from 'lucide-react';
import { formatBRL, type LeadStage } from '../../shared/consortium';
import {
  formatWaitDuration,
  type TeamOpsMetricsResponse,
} from '../../shared/teamOps';
import { fetchTeamOpsMetricsApi } from '../api';

interface TeamOpsMetricsPanelProps {
  refreshKey: string;
  stageLabels: Record<LeadStage, string>;
  onFilterByAssignee?: (assignee: string) => void;
}

export function TeamOpsMetricsPanel({
  refreshKey,
  stageLabels,
  onFilterByAssignee,
}: TeamOpsMetricsPanelProps) {
  const [metrics, setMetrics] = useState<TeamOpsMetricsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const loadMetrics = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchTeamOpsMetricsApi();
      setMetrics(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível carregar métricas da equipe.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMetrics();
  }, [refreshKey]);

  if (error) {
    return (
      <section
        role="alert"
        className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-lg px-4 py-3 flex items-center justify-between gap-3 text-xs text-red-800 dark:text-red-200"
      >
        <span>{error}</span>
        <button
          type="button"
          onClick={() => void loadMetrics()}
          className="px-2.5 py-1 rounded border border-red-300 dark:border-red-800 font-medium hover:bg-red-100 dark:hover:bg-red-900/40 cursor-pointer"
        >
          Tentar novamente
        </button>
      </section>
    );
  }

  const sla = metrics?.slaSummary;
  const summary = metrics?.summary;

  return (
    <section
      aria-label="SLA da fila e desempenho da equipe"
      data-testid="team-ops-metrics-panel"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
    >
      <div className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <BarChart3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Fila, SLA e Equipe</span>
          </div>

          {sla && (
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
              <span
                className={`inline-flex items-center gap-1 font-semibold ${
                  sla.criticalCount > 0
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                {sla.criticalCount} crítico{sla.criticalCount === 1 ? '' : 's'}
              </span>
              <span
                className={`inline-flex items-center gap-1 font-semibold ${
                  sla.warningCount > 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                {sla.warningCount} atenção
              </span>
              <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                <Timer className="w-3.5 h-3.5 text-slate-400" />
                Espera média: {formatWaitDuration(sla.avgWaitMinutes)}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadMetrics()}
            disabled={loading}
            aria-label="Atualizar métricas da equipe"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-md hover:bg-emerald-100 dark:hover:bg-emerald-900/40 cursor-pointer"
          >
            {expanded ? 'Ocultar detalhes' : 'Ver equipe e conversão'}
          </button>
        </div>
      </div>

      {summary && (
        <div className="px-4 sm:px-5 py-3 grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50/60 dark:bg-slate-900/60">
          <div>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Taxa de conversão
            </p>
            <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {summary.conversionRate}%
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {summary.closedLeads} ganhos · {summary.lostLeads} perdidos
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              1ª resposta média
            </p>
            <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {summary.avgFirstResponseMin !== null
                ? formatWaitDuration(summary.avgFirstResponseMin)
                : '—'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {sla?.waitingCount ?? 0} aguardando resposta
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Sem responsável
            </p>
            <p
              className={`text-lg font-bold font-mono tabular-nums ${
                summary.unassignedLeads > 0
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {summary.unassignedLeads}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              de {summary.openLeads} abertos
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Follow-ups enviados
            </p>
            <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {summary.followUpsSent}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {summary.followUpSuccessRate}% entregues sem erro
            </p>
          </div>
        </div>
      )}

      {expanded && metrics && (
        <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 space-y-5">
          {/* Funnel Stage Conversion */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Distribuição do funil ativo
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {metrics.stageConversion.map((st) => (
                <div
                  key={st.stage}
                  className="border border-slate-200 dark:border-slate-700 rounded-lg p-2.5 bg-white dark:bg-slate-800/60"
                >
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    {stageLabels[st.stage] ?? st.stage}
                  </p>
                  <p className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                    {st.count}{' '}
                    <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                      ({st.sharePercent}%)
                    </span>
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                    {formatBRL(st.volumeBRL)}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Assignee Leaderboard */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <Users className="w-3.5 h-3.5 text-slate-500" />
              <span>Desempenho por responsável</span>
            </div>
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2 px-3">Responsável</th>
                    <th className="py-2 px-3 text-right">Abertos</th>
                    <th className="py-2 px-3 text-right">Aguardando</th>
                    <th className="py-2 px-3 text-right">Alertas SLA</th>
                    <th className="py-2 px-3 text-right">Pipeline</th>
                    <th className="py-2 px-3 text-right">Fechados</th>
                    <th className="py-2 px-3 text-right">Conversão</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                  {metrics.assignees.map((row) => (
                    <tr
                      key={row.assignee}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60"
                    >
                      <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100">
                        {onFilterByAssignee ? (
                          <button
                            type="button"
                            onClick={() => onFilterByAssignee(row.assignee)}
                            className="hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline cursor-pointer"
                          >
                            {row.assignee}
                          </button>
                        ) : (
                          row.assignee
                        )}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {row.openLeads}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {row.waitingReply}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-mono tabular-nums font-semibold ${
                          row.slaBreaches > 0
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {row.slaBreaches}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {formatBRL(row.pipelineBRL)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        {row.closedLeads}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {row.conversionRate}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
