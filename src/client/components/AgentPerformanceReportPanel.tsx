import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Download, Loader2, RefreshCw } from 'lucide-react';
import {
  buildAgentPerformanceCsv,
  type AgentPerformanceReport,
} from '../../shared/agentPerformanceReport';
import { fetchAgentPerformanceReportApi } from '../api';
import { downloadCsvFile } from '../../shared/integrationsHardening';

const STATUS_STYLE: Record<string, { label: string; cls: string }> = {
  ativo: {
    label: 'Ativo agora',
    cls: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  },
  fora_do_horario: {
    label: 'Fora do horário',
    cls: 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  },
  pausado: {
    label: 'Pausado',
    cls: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  },
};

function formatBRLShort(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '—';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(value);
}

export function AgentPerformanceReportPanel({ refreshKey = 0 }: { refreshKey?: number }) {
  const [report, setReport] = useState<AgentPerformanceReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAgentPerformanceReportApi();
      setReport(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível carregar o relatório de desempenho.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const handleExportCsv = () => {
    if (!report) return;
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCsvFile(`desempenho-agentes-${stamp}.csv`, buildAgentPerformanceCsv(report));
  };

  if (loading && !report) {
    return (
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 flex items-center justify-center gap-2 text-xs text-slate-600 dark:text-slate-300">
        <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
        Carregando desempenho por agente e mascote...
      </section>
    );
  }

  if (error) {
    return (
      <section className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-2xl p-5 flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-red-800 dark:text-red-200">{error}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="h-8 px-3 rounded-lg bg-red-700 text-white text-xs font-semibold cursor-pointer"
        >
          Tentar novamente
        </button>
      </section>
    );
  }

  if (!report) return null;

  return (
    <section
      data-testid="agent-performance-report"
      className="space-y-4"
    >
      {/* Header & Summary */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-600" />
              Desempenho por Agente &amp; Mascote
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Métricas ao vivo do CRM ({report.timezone}) · {report.totalLeads} conversas ·{' '}
              {report.totalClosed} fechamentos ({report.overallConversionPct}%).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex h-8 items-center gap-1.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Atualizar
            </button>
            <button
              type="button"
              data-testid="agent-performance-export-csv"
              onClick={handleExportCsv}
              className="inline-flex h-8 items-center gap-1.5 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
          </div>
        </div>

        {/* Mascot Conversion Brain summary card */}
        <div
          data-testid="mascot-performance-summary"
          className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs"
        >
          <div className="col-span-2 sm:col-span-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Mascote Vendedor
            </p>
            <p className="font-bold text-slate-900 dark:text-white truncate mt-0.5">
              {report.mascot.mascotName}
            </p>
            <span
              className={`inline-flex mt-1 rounded px-1.5 py-0.5 text-[10px] font-semibold border ${
                report.mascot.enabled ? STATUS_STYLE.ativo.cls : STATUS_STYLE.pausado.cls
              }`}
            >
              {report.mascot.enabled ? 'Ativo' : 'Pausado'}
            </span>
          </div>
          <div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">Ordens ativas</p>
            <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
              {report.mascot.activeCommands}/{report.mascot.totalCommands}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">Materiais ativos</p>
            <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
              {report.mascot.activeMaterials}/{report.mascot.totalMaterials}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">Objeções ativas</p>
            <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
              {report.mascot.activeObjections}/{report.mascot.totalObjections}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">Dúvidas treinadas</p>
            <p className="text-base font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
              {report.mascot.approvedKnowledgeCount}
              <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                {' '}
                (+{report.mascot.pendingTrainingCount} pend.)
              </span>
            </p>
          </div>
        </div>

        {/* Per-agent metrics table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-3">Agente</th>
                <th className="py-2 px-2">Status / Agenda</th>
                <th className="py-2 px-2 text-right">Conversas</th>
                <th className="py-2 px-2 text-right">Msgs IA</th>
                <th className="py-2 px-2 text-right">Fechamentos</th>
                <th className="py-2 px-2 text-right">Conversão</th>
                <th className="py-2 px-2 text-right">Pipeline</th>
                <th className="py-2 pl-2 text-right">Versões</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {report.agents.map((row) => {
                const st = STATUS_STYLE[row.effectiveStatus] ?? STATUS_STYLE.ativo;
                return (
                  <tr
                    key={row.agentId}
                    data-testid={`agent-perf-row-${row.agentId}`}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {row.name}
                        {row.isEntryAgent && (
                          <span className="ml-1.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                            · Principal
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {row.role} · Instrução {row.promptActive ? 'ativa' : 'pausada'}
                      </p>
                    </td>
                    <td className="py-2.5 px-2 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold border ${st.cls}`}
                      >
                        {st.label}
                      </span>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {row.scheduleSummary}
                      </p>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      {row.conversationsCount}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {row.aiMessagesCount}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                      {row.closedCount}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      {row.conversionRatePct}%
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      {formatBRLShort(row.pipelineValueBRL)}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {row.versionsCount}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
