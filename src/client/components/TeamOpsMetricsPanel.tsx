import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  Clock,
  Copy,
  Download,
  RefreshCw,
  Search,
  Timer,
  Users,
} from 'lucide-react';
import { formatBRL, type LeadStage } from '../../shared/consortium';
import { exportTeamOpsMetricsToCsv } from '../../shared/inbox';
import {
  formatWaitDuration,
  type TeamOpsMetricsResponse,
} from '../../shared/teamOps';
import { fetchTeamOpsMetricsApi } from '../api';
import { safeCopyToClipboard } from '../utils/clipboard';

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
  const [actionNotice, setActionNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [assigneeSearch, setAssigneeSearch] = useState('');
  const [onlySlaAlerts, setOnlySlaAlerts] = useState(false);
  const requestIdRef = useRef(0);

  const loadMetrics = async () => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchTeamOpsMetricsApi();
      if (reqId !== requestIdRef.current) return;
      setMetrics(data);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      setError(
        err instanceof Error ? err.message : 'Não foi possível carregar métricas da equipe.',
      );
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    void loadMetrics();
  }, [refreshKey]);

  const filteredAssignees = useMemo(() => {
    if (!metrics) return [];
    const q = assigneeSearch.trim().toLowerCase();
    return metrics.assignees.filter((row) => {
      if (onlySlaAlerts && row.slaBreaches === 0) return false;
      if (!q) return true;
      return row.assignee.toLowerCase().includes(q);
    });
  }, [metrics, assigneeSearch, onlySlaAlerts]);

  const handleCopySummary = async () => {
    if (!metrics) return;
    const { summary, slaSummary } = metrics;
    const text = [
      'Resumo Operacional da Equipe',
      `Taxa de conversão: ${summary.conversionRate}% (${summary.closedLeads} ganhos · ${summary.lostLeads} perdidos)`,
      `1ª resposta média: ${summary.avgFirstResponseMin !== null ? formatWaitDuration(summary.avgFirstResponseMin) : '—'}`,
      `Aguardando resposta: ${slaSummary.waitingCount} (${slaSummary.criticalCount} críticos · ${slaSummary.warningCount} atenção)`,
      `Sem responsável: ${summary.unassignedLeads} de ${summary.openLeads} abertos`,
      `Follow-ups enviados: ${summary.followUpsSent} (${summary.followUpSuccessRate}% entregues)`,
    ].join('\n');
    const ok = await safeCopyToClipboard(text);
    if (!ok) {
      setActionNotice({ kind: 'error', text: 'Não foi possível copiar o resumo automaticamente.' });
      return;
    }
    setCopiedSummary(true);
    setActionNotice({ kind: 'success', text: 'Resumo da equipe copiado.' });
    window.setTimeout(() => setCopiedSummary(false), 1600);
  };

  const handleExportCsv = () => {
    if (!metrics) return;
    const csv = exportTeamOpsMetricsToCsv(metrics, stageLabels);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `equipe-sla-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setActionNotice({ kind: 'success', text: 'Relatório CSV exportado com proteção de fórmulas.' });
  };

  if (error) {
    return (
      <section
        role="alert"
        className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-red-800 dark:text-red-200"
      >
        <span>{error}</span>
        <button
          type="button"
          onClick={() => void loadMetrics()}
          className="px-2.5 py-1 rounded border border-red-300 dark:border-red-800 font-medium hover:bg-red-100 dark:hover:bg-red-900/40 cursor-pointer whitespace-nowrap"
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
                <Timer className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                Espera média: {formatWaitDuration(sla.avgWaitMinutes)}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {metrics && (
            <>
              <button
                type="button"
                onClick={() => void handleCopySummary()}
                aria-label="Copiar resumo da equipe"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
              >
                {copiedSummary ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedSummary ? 'Copiado' : 'Copiar'}
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                aria-label="Exportar métricas da equipe em CSV"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => void loadMetrics()}
            disabled={loading}
            aria-label="Atualizar métricas da equipe"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-md hover:bg-emerald-100 dark:hover:bg-emerald-900/50 cursor-pointer whitespace-nowrap"
          >
            {expanded ? 'Ocultar detalhes' : 'Ver equipe e conversão'}
          </button>
        </div>
      </div>

      {actionNotice && (
        <div
          role={actionNotice.kind === 'error' ? 'alert' : 'status'}
          className={`px-4 sm:px-5 py-2 text-xs border-b flex items-center justify-between gap-2 ${
            actionNotice.kind === 'error'
              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
              : 'bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
          }`}
        >
          <span>{actionNotice.text}</span>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="text-xs underline cursor-pointer shrink-0"
          >
            Fechar
          </button>
        </div>
      )}

      {loading && !summary ? (
        <div className="px-4 sm:px-5 py-3 grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50/60 dark:bg-slate-900/60 animate-pulse">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="space-y-2">
              <div className="h-3 w-24 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-6 w-16 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3 w-28 rounded bg-slate-200 dark:bg-slate-800" />
            </div>
          ))}
        </div>
      ) : summary ? (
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
      ) : null}

      {expanded && metrics && (
        <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 space-y-5">
          {/* Funnel Stage Conversion */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Distribuição do funil ativo
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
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
          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <Users className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>Desempenho por responsável</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3 h-3 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={assigneeSearch}
                    onChange={(e) => setAssigneeSearch(e.target.value)}
                    placeholder="Buscar responsável..."
                    aria-label="Filtrar responsáveis"
                    className="pl-7 pr-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <button
                  type="button"
                  aria-pressed={onlySlaAlerts}
                  onClick={() => setOnlySlaAlerts((prev) => !prev)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md border cursor-pointer whitespace-nowrap transition-colors ${
                    onlySlaAlerts
                      ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                      : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  Com alertas SLA
                </button>
              </div>
            </div>

            {filteredAssignees.length === 0 ? (
              <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-lg p-6 text-center text-xs text-slate-500 dark:text-slate-400 space-y-1.5">
                <p>
                  {metrics.assignees.length === 0
                    ? 'Nenhum responsável registrado nos leads ainda.'
                    : 'Nenhum responsável encontrado para os filtros aplicados.'}
                </p>
                {(assigneeSearch || onlySlaAlerts) && (
                  <button
                    type="button"
                    onClick={() => {
                      setAssigneeSearch('');
                      setOnlySlaAlerts(false);
                    }}
                    className="text-emerald-700 dark:text-emerald-400 hover:underline font-medium cursor-pointer"
                  >
                    Limpar filtros
                  </button>
                )}
              </div>
            ) : (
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
                    {filteredAssignees.map((row) => (
                      <tr
                        key={row.assignee}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60"
                      >
                        <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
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
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {row.slaBreaches}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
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
            )}
          </div>
        </div>
      )}
    </section>
  );
}
