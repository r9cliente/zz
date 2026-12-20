import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Globe,
  Layers,
  MessageSquare,
  Radar,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Users,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  fetchGlobalTelemetrySnapshotApi,
  resetGlobalHttpTelemetryApi,
} from '../api';
import type {
  GlobalTelemetrySnapshot,
  TelemetryHealthState,
} from '../../shared/globalTelemetry';
import { formatBRL } from '../../shared/consortium';
import { useTheme } from './ThemeProvider';

interface AdminGlobalTelemetryPanelProps {
  onOpenAdminTab?: (
    tab: 'production' | 'env_config' | 'license_tunnel' | 'gateways' | 'studio' | 'tenants',
  ) => void;
}

function statusPillClass(status: TelemetryHealthState): string {
  switch (status) {
    case 'online':
      return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
    case 'degraded':
      return 'bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border-amber-200 dark:border-amber-800';
    case 'offline':
      return 'bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800';
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
  }
}

function statusLabel(status: TelemetryHealthState): string {
  switch (status) {
    case 'online':
      return 'Online';
    case 'degraded':
      return 'Alerta';
    case 'offline':
      return 'Offline';
    default:
      return 'Standby';
  }
}

function tierLabel(tier: GlobalTelemetrySnapshot['servers'][number]['tier']): string {
  switch (tier) {
    case 'control_plane':
      return 'Control Plane';
    case 'studio_vps':
      return 'VPS Studio';
    case 'license_machine':
      return 'Máquina Licenças';
    default:
      return 'Instabox';
  }
}

export function AdminGlobalTelemetryPanel({
  onOpenAdminTab,
}: AdminGlobalTelemetryPanelProps) {
  const { isDark } = useTheme();
  const [snapshot, setSnapshot] = useState<GlobalTelemetrySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoRefreshSec, setAutoRefreshSec] = useState<number>(15);
  const [confirmResetHttp, setConfirmResetHttp] = useState(false);

  // Filters
  const [serverFilter, setServerFilter] = useState<'all' | TelemetryHealthState>('all');
  const [tenantSearch, setTenantSearch] = useState('');
  const [tenantStatusFilter, setTenantStatusFilter] = useState<string>('all');

  async function loadSnapshot(silent = false) {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    setError(null);
    try {
      const data = await fetchGlobalTelemetrySnapshotApi(false);
      setSnapshot(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar telemetria global.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void loadSnapshot(false);
  }, []);

  useEffect(() => {
    if (autoRefreshSec <= 0) return;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void loadSnapshot(true);
    }, autoRefreshSec * 1000);
    return () => window.clearInterval(timer);
  }, [autoRefreshSec]);

  async function handleResetHttpCounters() {
    setConfirmResetHttp(false);
    setRefreshing(true);
    setError(null);
    try {
      const data = await resetGlobalHttpTelemetryApi();
      setSnapshot(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao zerar métricas HTTP.');
    } finally {
      setRefreshing(false);
    }
  }

  const filteredServers = useMemo(() => {
    if (!snapshot) return [];
    if (serverFilter === 'all') return snapshot.servers;
    return snapshot.servers.filter((s) => s.status === serverFilter);
  }, [snapshot, serverFilter]);

  const filteredTenants = useMemo(() => {
    if (!snapshot) return [];
    const q = tenantSearch.trim().toLowerCase();
    return snapshot.tenants.filter((t) => {
      const matchesStatus =
        tenantStatusFilter === 'all' || t.effectiveStatus === tenantStatusFilter;
      const matchesQuery =
        !q ||
        t.companyName.toLowerCase().includes(q) ||
        t.ownerEmail.toLowerCase().includes(q) ||
        t.planName.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [snapshot, tenantSearch, tenantStatusFilter]);

  const serverResourceChartData = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.servers
      .filter((s) => s.cpuPercent !== null || s.ramPercent !== null || s.diskPercent !== null)
      .map((s) => ({
        name: s.name.length > 22 ? `${s.name.slice(0, 20)}…` : s.name,
        CPU: s.cpuPercent ?? 0,
        RAM: s.ramPercent ?? 0,
        Disco: s.diskPercent ?? 0,
      }));
  }, [snapshot]);

  const gridStroke = isDark ? '#334155' : '#e2e8f0';
  const axisTick = isDark ? '#94a3b8' : '#64748b';
  const tooltipStyle = {
    fontSize: '12px',
    borderRadius: '10px',
    borderColor: isDark ? '#475569' : '#cbd5e1',
    backgroundColor: isDark ? '#0f172a' : '#ffffff',
    color: isDark ? '#f1f5f9' : '#0f172a',
  };

  if (loading && !snapshot) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl p-8 text-center text-xs text-slate-500 dark:text-slate-400">
        Coletando telemetria global de servidores, serviços e tenants...
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div
        role="alert"
        className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-xl p-6 text-xs text-red-900 dark:text-red-100 space-y-2"
      >
        <p className="font-bold">Não foi possível carregar a telemetria global.</p>
        {error && <p>{error}</p>}
        <button
          type="button"
          onClick={() => void loadSnapshot(false)}
          className="px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white font-semibold cursor-pointer"
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  const gradeBadge =
    snapshot.overallState === 'saudavel'
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
      : snapshot.overallState === 'atencao'
        ? 'bg-amber-500/20 text-amber-200 border-amber-500/40'
        : 'bg-red-500/20 text-red-200 border-red-500/40';

  return (
    <div className="space-y-6">
      {/* Executive NOC Telemetry Header */}
      <section className="rounded-2xl bg-slate-900 dark:bg-slate-950 text-white p-6 border border-slate-800 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border ${gradeBadge}`}
              >
                <Radar className="w-3.5 h-3.5" />
                Saúde Global: {snapshot.overallHealthScore}/100
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-slate-800 text-slate-300 border border-slate-700">
                Atualizado {new Date(snapshot.generatedAt).toLocaleTimeString('pt-BR')}
              </span>
            </div>
            <h2 className="text-xl font-bold tracking-tight">
              Telemetria Geral — Servidores, Serviços &amp; Tenants
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Visão consolidada em tempo real do servidor principal, nós VPS do Studio, frota de
              máquinas de licença, Instabox sob demanda, 8 serviços críticos, tráfego HTTP e uso de
              todos os tenants.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Intervalo de atualização automática"
              value={autoRefreshSec}
              onChange={(e) => setAutoRefreshSec(Number(e.target.value))}
              className="px-2.5 py-2 rounded-lg text-xs font-semibold bg-slate-800 text-slate-100 border border-slate-700"
            >
              <option value={10}>Auto: 10s</option>
              <option value={15}>Auto: 15s</option>
              <option value={30}>Auto: 30s</option>
              <option value={0}>Manual</option>
            </select>

            <button
              type="button"
              onClick={() => void loadSnapshot(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Atualizar
            </button>

            <button
              type="button"
              onClick={() => setConfirmResetHttp(true)}
              disabled={refreshing}
              title="Zerar janela de contagem HTTP"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Zerar HTTP
            </button>
          </div>
        </div>

        {confirmResetHttp && (
          <div
            role="alertdialog"
            aria-label="Confirmar reinicialização dos contadores HTTP"
            className="rounded-xl border border-amber-500/40 bg-amber-950/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
          >
            <span className="text-amber-100">
              Zerar a janela atual de contagem de requisições, erros e latência HTTP?
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmResetHttp(false)}
                className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleResetHttpCounters()}
                className="px-3.5 py-1.5 rounded-md bg-amber-600 hover:bg-amber-500 text-white font-semibold cursor-pointer"
              >
                Confirmar reset
              </button>
            </div>
          </div>
        )}

        {/* 5 Unified KPI Tiles */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="rounded-xl bg-slate-800/80 border border-slate-700/80 p-3">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Servidores &amp; Nós</span>
              <Server className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <p className="mt-1 text-lg font-bold font-mono tabular-nums text-white">
              {snapshot.summary.serversOnline}/{snapshot.summary.serversTotal} online
            </p>
            <p className="text-[11px] text-slate-400">
              {snapshot.summary.serversDegraded} alerta · {snapshot.summary.serversStandbyOrOffline} standby/off
            </p>
          </div>

          <div className="rounded-xl bg-slate-800/80 border border-slate-700/80 p-3">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Serviços Ativos</span>
              <Layers className="w-3.5 h-3.5 text-sky-400" />
            </div>
            <p className="mt-1 text-lg font-bold font-mono tabular-nums text-white">
              {snapshot.summary.servicesOnline}/{snapshot.summary.servicesTotal} OK
            </p>
            <p className="text-[11px] text-slate-400">
              {snapshot.summary.servicesDegradedOrPaused} com alerta/pausa
            </p>
          </div>

          <div className="rounded-xl bg-slate-800/80 border border-slate-700/80 p-3">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Tenants &amp; Licenças</span>
              <Users className="w-3.5 h-3.5 text-violet-400" />
            </div>
            <p className="mt-1 text-lg font-bold font-mono tabular-nums text-white">
              {snapshot.summary.tenantsActiveOrTrial}/{snapshot.summary.tenantsTotal} ativos
            </p>
            <p className="text-[11px] text-slate-400">
              MRR est.: {formatBRL(snapshot.summary.estimatedMrrBRL)}
            </p>
          </div>

          <div className="rounded-xl bg-slate-800/80 border border-slate-700/80 p-3">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Tráfego API (15m)</span>
              <Zap className="w-3.5 h-3.5 text-amber-400" />
            </div>
            <p className="mt-1 text-lg font-bold font-mono tabular-nums text-white">
              {snapshot.http.requestsPerMinute} req/min
            </p>
            <p className="text-[11px] text-slate-400 font-mono">
              p95 {snapshot.http.p95LatencyMs}ms · 5xx {snapshot.http.errorRatePercent}%
            </p>
          </div>

          <div className="rounded-xl bg-slate-800/80 border border-slate-700/80 p-3 col-span-2 lg:col-span-1">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Volume da Frota</span>
              <MessageSquare className="w-3.5 h-3.5 text-teal-400" />
            </div>
            <p className="mt-1 text-lg font-bold font-mono tabular-nums text-white">
              {snapshot.summary.totalMessages.toLocaleString('pt-BR')} msgs
            </p>
            <p className="text-[11px] text-slate-400">
              {snapshot.summary.totalAiReplies.toLocaleString('pt-BR')} IA · {snapshot.summary.totalLeads.toLocaleString('pt-BR')} leads
            </p>
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-xs text-red-900 dark:text-red-100 flex items-center justify-between gap-2"
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline cursor-pointer">
            Fechar
          </button>
        </div>
      )}

      {/* Charts Row: HTTP Traffic & Latency + Server CPU/RAM/Disk */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl p-5 space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                Tráfego &amp; Latência HTTP por Minuto
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Total na janela: {snapshot.http.totalRequests} reqs (2xx: {snapshot.http.status2xx} · 4xx:{' '}
                {snapshot.http.status4xx} · 5xx: {snapshot.http.status5xx})
              </p>
            </div>
            <span className="text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300">
              Média: {snapshot.http.avgLatencyMs}ms
            </span>
          </div>

          <div className="h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart data={snapshot.http.series} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: axisTick }} />
                <YAxis tick={{ fontSize: 11, fill: axisTick }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Area
                  type="monotone"
                  dataKey="requests"
                  name="Requisições"
                  stroke="#059669"
                  fill="#10b981"
                  fillOpacity={0.2}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="avgLatencyMs"
                  name="Latência média (ms)"
                  stroke="#0284c7"
                  fill="#38bdf8"
                  fillOpacity={0.14}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl p-5 space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Cpu className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                Uso de CPU, RAM &amp; Disco por Servidor (%)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Comparativo em tempo real do servidor principal e nós VPS do Studio.
              </p>
            </div>
            <span className="text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300">
              {serverResourceChartData.length} servidor(es) com métricas
            </span>
          </div>

          <div className="h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={serverResourceChartData}
                margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: axisTick }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: axisTick }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="CPU" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="RAM" fill="#0284c7" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Disco" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* 1. All Servers & Compute Nodes Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-700/80 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Server className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              1. Todos os Servidores &amp; Nós ({filteredServers.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Control Plane, VPS do Studio, máquinas locais de licenças e máquina Instabox sob demanda.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'online', label: 'Online' },
                { id: 'degraded', label: 'Alerta' },
                { id: 'standby', label: 'Standby' },
                { id: 'offline', label: 'Offline' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setServerFilter(opt.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                  serverFilter === opt.id
                    ? 'bg-slate-900 dark:bg-emerald-700 text-white border-slate-900 dark:border-emerald-700'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700/80 text-[11px]">
              <tr>
                <th className="px-3 py-2 font-semibold">Servidor / Nó</th>
                <th className="px-3 py-2 font-semibold">Camada</th>
                <th className="px-3 py-2 font-semibold">Status</th>
                <th className="px-3 py-2 font-semibold">CPU / RAM / Disco</th>
                <th className="px-3 py-2 font-semibold">Uptime / Versão</th>
                <th className="px-3 py-2 font-semibold">Detalhes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredServers.map((node) => (
                <tr key={node.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-3 py-2.5">
                    <p className="font-bold text-slate-900 dark:text-slate-100">{node.name}</p>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {node.host}
                    </p>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="inline-block px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-semibold">
                      {tierLabel(node.tier)}
                    </span>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {node.providerOrOs}
                    </p>
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${statusPillClass(node.status)}`}
                    >
                      {statusLabel(node.status)}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {node.cpuPercent !== null ? `CPU ${node.cpuPercent}%` : 'CPU —'} ·{' '}
                    {node.ramPercent !== null ? `RAM ${node.ramPercent}%` : 'RAM —'}
                    {node.diskPercent !== null ? ` · DSK ${node.diskPercent}%` : ''}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    <div>{node.uptimeLabel}</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      {node.version}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-[11px] text-slate-600 dark:text-slate-300 max-w-xs">
                    {node.detail}
                  </td>
                </tr>
              ))}
              {filteredServers.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    Nenhum servidor corresponde ao filtro selecionado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. All Services & Subsystems Grid */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl p-5 space-y-4">
        <div className="border-b border-slate-200 dark:border-slate-700/80 pb-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Globe className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            2. Telemetria de Serviços &amp; Subsistemas ({snapshot.services.length})
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Estado operacional e métricas em tempo real de cada camada do sistema.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {snapshot.services.map((svc) => (
            <div
              key={svc.id}
              className="rounded-xl border border-slate-200 dark:border-slate-700/80 p-3.5 flex flex-col justify-between gap-2.5 bg-slate-50/40 dark:bg-slate-950/50"
            >
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                    {svc.name}
                  </p>
                  <span
                    className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusPillClass(svc.status)}`}
                  >
                    {svc.status === 'online' ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : svc.status === 'degraded' ? (
                      <AlertTriangle className="w-3 h-3" />
                    ) : (
                      <ShieldAlert className="w-3 h-3" />
                    )}
                    {statusLabel(svc.status)}
                  </span>
                </div>
                <p className="text-sm font-bold font-mono text-slate-900 dark:text-slate-100 truncate">
                  {svc.headlineMetric}
                </p>
                <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  {svc.subMetric}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {svc.detail}
                </p>
              </div>

              {svc.actionTab && onOpenAdminTab && (
                <div>
                  <button
                    type="button"
                    onClick={() => onOpenAdminTab(svc.actionTab!)}
                    className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 hover:underline cursor-pointer"
                  >
                    Gerenciar serviço →
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 3. Full Tenant Telemetry Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-700/80 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              3. Telemetria Completa por Tenant ({filteredTenants.length}/{snapshot.tenants.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Uptime médio da frota: <strong>{snapshot.summary.avgTenantUptimePercent}%</strong> · Latência
              média: <strong>{snapshot.summary.avgTenantLatencyMs}ms</strong> · Sessões WhatsApp ativas:{' '}
              <strong>{snapshot.summary.totalActiveSessions}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={tenantSearch}
                onChange={(e) => setTenantSearch(e.target.value)}
                placeholder="Buscar empresa ou e-mail..."
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg text-slate-900 dark:text-slate-100 w-52"
              />
            </div>

            <select
              aria-label="Filtrar tenants por status de licença"
              value={tenantStatusFilter}
              onChange={(e) => setTenantStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="all">Todos os status</option>
              <option value="ativa">Ativa</option>
              <option value="trial">Trial</option>
              <option value="carencia">Carência</option>
              <option value="suspensa">Suspensa</option>
              <option value="expirada">Expirada</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700/80 text-[11px]">
              <tr>
                <th className="px-3 py-2 font-semibold">Tenant / Plano</th>
                <th className="px-3 py-2 font-semibold">Licença</th>
                <th className="px-3 py-2 font-semibold">Sinal / Agente</th>
                <th className="px-3 py-2 font-semibold">Uptime / Latência</th>
                <th className="px-3 py-2 font-semibold">Mensagens &amp; IA</th>
                <th className="px-3 py-2 font-semibold">Leads / Sessões</th>
                <th className="px-3 py-2 font-semibold">Cota Mensal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredTenants.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    Nenhum tenant corresponde aos filtros aplicados.
                  </td>
                </tr>
              ) : (
                filteredTenants.map((t) => (
                  <tr key={t.tenantId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-3 py-2.5">
                      <p className="font-bold text-slate-900 dark:text-slate-100">{t.companyName}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t.planName} · {t.ownerEmail}
                      </p>
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                          t.effectiveStatus === 'ativa'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : t.effectiveStatus === 'trial'
                              ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                              : t.effectiveStatus === 'carencia'
                                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                : 'bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800'
                        }`}
                      >
                        {t.effectiveStatus}
                      </span>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                        {t.daysRemaining >= 0 ? `${t.daysRemaining}d restantes` : `Expirada`}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                          t.heartbeatState === 'online'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : t.heartbeatState === 'idle'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            t.heartbeatState === 'online'
                              ? 'bg-emerald-500'
                              : t.heartbeatState === 'idle'
                                ? 'bg-amber-500'
                                : 'bg-slate-400'
                          }`}
                        />
                        {t.heartbeatState === 'online'
                          ? 'Online'
                          : t.heartbeatState === 'idle'
                            ? 'Ocioso'
                            : 'Sem sinal'}
                      </span>
                      <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        v{t.agentVersion}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      <div>{t.uptimePercent}%</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        {t.avgLatencyMs} ms
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      <div>{t.messagesText.toLocaleString('pt-BR')} msgs</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        {t.aiRepliesCount.toLocaleString('pt-BR')} IA · {t.audiosProcessed} áudios
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      <div>{t.leadsTotal} leads</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        {t.activeSessions} WA ativa(s)
                      </div>
                    </td>
                    <td className="px-3 py-2.5 min-w-[110px]">
                      <div className="flex items-center justify-between text-[10px] font-mono text-slate-600 dark:text-slate-300 mb-1">
                        <span>{t.messageQuotaPercent}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            t.messageQuotaPercent >= 90
                              ? 'bg-red-500'
                              : t.messageQuotaPercent >= 70
                                ? 'bg-amber-500'
                                : 'bg-emerald-600'
                          }`}
                          style={{ width: `${Math.min(100, t.messageQuotaPercent)}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. Top API Routes + Unified Event Stream */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl p-5 space-y-3">
          <div className="border-b border-slate-200 dark:border-slate-700/80 pb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Rotas HTTP Mais Acessadas (15 min)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Monitoramento de latência e erros 5xx por endpoint normalizado.
            </p>
          </div>
          {snapshot.http.topRoutes.length > 0 ? (
            <div className="space-y-1.5">
              {snapshot.http.topRoutes.map((r) => (
                <div
                  key={r.route}
                  className="rounded-lg border border-slate-200 dark:border-slate-700/80 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <code className="font-mono text-[11px] text-slate-900 dark:text-slate-100 truncate">
                    {r.route}
                  </code>
                  <div className="flex items-center gap-3 font-mono text-[11px] shrink-0">
                    <span className="text-slate-700 dark:text-slate-300 font-semibold">
                      {r.requests} req
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">{r.avgLatencyMs}ms</span>
                    {r.errors > 0 && (
                      <span className="text-red-700 dark:text-red-400 font-bold">
                        {r.errors} err
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
              Ainda não há requisições registradas nesta janela. Navegue no painel para popular os dados.
            </p>
          )}
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl p-5 space-y-3">
          <div className="border-b border-slate-200 dark:border-slate-700/80 pb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Feed Unificado de Eventos
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Combina eventos de telemetria dos tenants e ações recentes do ambiente de produção.
            </p>
          </div>
          {snapshot.recentFeed.length > 0 ? (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {snapshot.recentFeed.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg bg-slate-50 dark:bg-slate-950/50 border border-slate-200/80 dark:border-slate-800 px-3 py-2 text-xs space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {item.title}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                      {new Date(item.timestamp).toLocaleTimeString('pt-BR')}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">{item.summary}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
              Nenhum evento registrado ainda.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
