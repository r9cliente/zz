import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Check,
  Clock,
  Copy,
  Download,
  Eye,
  Loader2,
  Megaphone,
  Radio,
  RefreshCw,
  Search,
  Server,
  SlidersHorizontal,
  Tags,
  Target,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  fetchSuperCrmTrackingApi,
  saveSuperCrmTenantTrackingApi,
} from '../api';
import {
  buildTenantRetargetingAudiences,
  type SuperCrmTenantTrackingRow,
  type SuperCrmTrackingSnapshot,
} from '../../shared/tenantTracking';
import { formatBRL } from '../../shared/consortium';
import { safeCopyToClipboard } from '../utils/clipboard';
import { TenantTrackingPanel } from './TenantTrackingPanel';

interface SuperCrmTrackingPanelProps {
  onGoToAds: () => void;
  onGoToAudiences: () => void;
}

type ReadinessFilter = 'all' | 'full' | 'partial' | 'none';

export function SuperCrmTrackingPanel({
  onGoToAds,
  onGoToAudiences,
}: SuperCrmTrackingPanelProps) {
  const [snapshot, setSnapshot] = useState<SuperCrmTrackingSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ReadinessFilter>('all');
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [editingRow, setEditingRow] = useState<SuperCrmTenantTrackingRow | null>(null);
  const [retargetingRow, setRetargetingRow] = useState<SuperCrmTenantTrackingRow | null>(null);
  const [copiedBlueprint, setCopiedBlueprint] = useState(false);

  const loadSnapshot = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await fetchSuperCrmTrackingApi();
      setSnapshot(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar os dados de GA4, Tag Manager e Pixel dos tenants.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot(false);
  }, [loadSnapshot]);

  const filteredRows = useMemo(() => {
    if (!snapshot) return [];
    const q = query.trim().toLowerCase();
    return snapshot.rows.filter((row) => {
      if (filter === 'full' && row.readiness.activeCount !== 3) return false;
      if (filter === 'partial' && (row.readiness.activeCount === 0 || row.readiness.activeCount === 3)) return false;
      if (filter === 'none' && row.readiness.activeCount !== 0) return false;
      if (!q) return true;
      return (
        row.companyName.toLowerCase().includes(q) ||
        row.nicheId.toLowerCase().includes(q) ||
        row.tracking.ga4.measurementId.toLowerCase().includes(q) ||
        row.tracking.gtm.containerId.toLowerCase().includes(q) ||
        row.tracking.metaPixel.pixelId.toLowerCase().includes(q)
      );
    });
  }, [filter, query, snapshot]);

  const handleCopy = (key: string, value: string) => {
    void safeCopyToClipboard(value).then((ok) => {
      if (!ok) return;
      setCopiedToken(key);
      window.setTimeout(() => setCopiedToken(null), 1600);
    });
  };

  if (loading && !snapshot) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-10 text-center space-y-2 text-slate-500 dark:text-slate-400">
        <Loader2 className="w-5 h-5 animate-spin text-emerald-600 mx-auto" />
        <p className="text-xs font-medium">Consolidando GA4, Tag Manager e Meta Pixel de todos os tenants...</p>
      </div>
    );
  }

  if (error && !snapshot) {
    return (
      <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-2xl p-6 text-center space-y-3">
        <p className="text-xs font-semibold text-red-800 dark:text-red-200">{error}</p>
        <button
          type="button"
          onClick={() => void loadSnapshot(false)}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-red-700 hover:bg-red-800 cursor-pointer"
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  const summary = snapshot?.summary;
  const chartData = useMemo(
    () =>
      (snapshot?.dailySeries ?? []).map((b) => ({
        date: b.date.slice(5).split('-').reverse().join('/'),
        pageViews: b.pageViews,
        conversions: b.conversions,
        revenue: b.revenue,
      })),
    [snapshot?.dailySeries],
  );
  const hasAnyTraffic = chartData.some((d) => d.pageViews > 0 || d.conversions > 0);

  return (
    <div className="space-y-4" data-testid="super-crm-tracking-panel">
      {/* Traffic & Conversions Hero KPIs */}
      {summary && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <Eye className="w-3.5 h-3.5 text-blue-600" />
                <span>Tráfego (PageViews)</span>
              </div>
              <p
                data-testid="super-crm-total-pageviews"
                className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1"
              >
                {summary.totalPageViews.toLocaleString('pt-BR')}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <Activity className="w-3.5 h-3.5 text-emerald-600" />
                <span>Conversões Totais</span>
              </div>
              <p
                data-testid="super-crm-total-conversions"
                className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1"
              >
                {summary.totalConversions.toLocaleString('pt-BR')}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <TrendingUp className="w-3.5 h-3.5 text-amber-600" />
                <span>Taxa de Conversão</span>
              </div>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {summary.overallConversionRate.toFixed(1)}%
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <BarChart3 className="w-3.5 h-3.5 text-indigo-600" />
                <span>Valor Atribuído</span>
              </div>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {formatBRL(summary.totalConversionValue)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <BarChart3 className="w-3.5 h-3.5 text-amber-600" /> GA4
              </span>
              <span className="text-xs font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {summary.tenantsWithGa4}/{summary.totalTenants}
              </span>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <Tags className="w-3.5 h-3.5 text-blue-600" /> GTM
              </span>
              <span className="text-xs font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {summary.tenantsWithGtm}/{summary.totalTenants}
              </span>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <Radio className="w-3.5 h-3.5 text-indigo-600" /> Pixel
              </span>
              <span className="text-xs font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {summary.tenantsWithMetaPixel}/{summary.totalTenants}
              </span>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <Check className="w-3.5 h-3.5 text-emerald-600" /> 3/3
              </span>
              <span className="text-xs font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {summary.tenantsFullyConfigured}
              </span>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <Server className="w-3.5 h-3.5 text-teal-600" /> Server
              </span>
              <span className="text-xs font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {summary.tenantsWithServerSide}
              </span>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <Server className="w-3.5 h-3.5 text-emerald-600" /> GA4 MP
              </span>
              <span className="text-xs font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {summary.ga4MpDeliveredCount}
              </span>
            </div>
          </div>

          {/* 7-day Traffic & Conversions Chart */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Tráfego &amp; Conversões (últimos 7 dias)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Consolidado de eventos despachados pelo GA4 / Tag Manager em todos os tenants.
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-blue-500 inline-block" /> PageViews
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 inline-block" /> Conversões
                </span>
              </div>
            </div>
            {hasAnyTraffic ? (
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        fontSize: 11,
                        borderRadius: 8,
                        border: '1px solid #cbd5e1',
                      }}
                    />
                    <Bar dataKey="pageViews" name="PageViews" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="conversions" name="Conversões" fill="#059669" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-28 flex items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-[11px] text-slate-500 dark:text-slate-400 px-4 text-center">
                Nenhum PageView ou conversão registrada nos últimos 7 dias. Ative o GA4 de um tenant ou use o botão de teste em Integrações → GA4, Tag Manager &amp; Meta Pixel.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar tenant, G-XXXX, GTM-XXXX ou Pixel ID..."
            className="w-full h-9 pl-9 pr-3 rounded-lg text-xs border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', 'Todos'],
              ['full', 'Completos (3/3)'],
              ['partial', 'Parciais'],
              ['none', 'Sem tracking'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold border cursor-pointer whitespace-nowrap ${
                filter === id
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void loadSnapshot(true)}
            className="inline-flex h-8 items-center gap-1.5 px-2.5 rounded-lg text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Tenant / Nicho</th>
                <th className="py-2.5 px-3 font-semibold">GA4 Measurement ID</th>
                <th className="py-2.5 px-3 font-semibold">Tag Manager</th>
                <th className="py-2.5 px-3 font-semibold">Meta Pixel</th>
                <th className="py-2.5 px-3 font-semibold">Prontidão</th>
                <th className="py-2.5 px-3 font-semibold">Tráfego / Conv.</th>
                <th className="py-2.5 px-4 font-semibold text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    Nenhum tenant encontrado para o filtro selecionado.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const ga4Id = row.tracking.ga4.enabled ? row.tracking.ga4.measurementId : '';
                  const gtmId = row.tracking.gtm.enabled ? row.tracking.gtm.containerId : '';
                  const pxId = row.tracking.metaPixel.enabled ? row.tracking.metaPixel.pixelId : '';
                  return (
                    <tr key={row.tenantId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {row.companyName}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {row.nicheId} · {row.slug}
                        </p>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px]">
                        {ga4Id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                              {ga4Id}
                            </span>
                            <button
                              type="button"
                              aria-label="Copiar GA4 ID"
                              onClick={() => handleCopy(`${row.tenantId}-ga4`, ga4Id)}
                              className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                            >
                              {copiedToken === `${row.tenantId}-ga4` ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px]">
                        {gtmId ? (
                          <div className="inline-flex items-center gap-1.5">
                            <span className="text-blue-700 dark:text-blue-400 font-semibold">
                              {gtmId}
                            </span>
                            <button
                              type="button"
                              aria-label="Copiar GTM ID"
                              onClick={() => handleCopy(`${row.tenantId}-gtm`, gtmId)}
                              className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                            >
                              {copiedToken === `${row.tenantId}-gtm` ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px]">
                        {pxId ? (
                          <div className="space-y-0.5">
                            <div className="inline-flex items-center gap-1.5">
                              <span className="text-indigo-700 dark:text-indigo-400 font-semibold">
                                {pxId}
                              </span>
                              <button
                                type="button"
                                aria-label="Copiar Pixel ID"
                                onClick={() => handleCopy(`${row.tenantId}-px`, pxId)}
                                className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                              >
                                {copiedToken === `${row.tenantId}-px` ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                            {row.tracking.metaPixel.adAccountId && (
                              <p className="text-[10px] text-slate-500">
                                {row.tracking.metaPixel.adAccountId}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-emerald-600"
                              style={{ width: `${row.readiness.percent}%` }}
                            />
                          </div>
                          <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                            {row.readiness.activeCount}/3
                          </span>
                        </div>
                        {(row.readiness.hasServerCapi || row.readiness.hasGa4Server) && (
                          <p className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium mt-0.5">
                            Server-side ativo
                          </p>
                        )}
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                          Retarg. {row.tracking.retargeting?.lookbackDays ?? 30}d
                          {row.tracking.retargeting?.excludeConverters !== false ? ' · excl. comp.' : ''}
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-mono tabular-nums text-[11px] text-slate-900 dark:text-slate-100">
                          {row.readiness.pageViews} PV ·{' '}
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                            {row.readiness.conversions} conv
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {row.readiness.conversionRate.toFixed(1)}%
                          {row.readiness.conversionValueTotal > 0
                            ? ` · ${formatBRL(row.readiness.conversionValueTotal)}`
                            : ''}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            data-testid={`super-crm-edit-tracking-${row.tenantId}`}
                            onClick={() => setEditingRow(row)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3 h-3" />
                            Configurar
                          </button>
                          <button
                            type="button"
                            data-testid={`super-crm-retargeting-${row.tenantId}`}
                            onClick={() => setRetargetingRow(row)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 border border-indigo-200 dark:border-indigo-800 rounded-md cursor-pointer"
                          >
                            <Target className="w-3 h-3" />
                            Retargeting
                          </button>
                          <button
                            type="button"
                            onClick={onGoToAds}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
                          >
                            <Megaphone className="w-3 h-3" />
                            Ads
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Events Feed */}
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden"
        data-testid="super-crm-recent-events"
      >
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-emerald-600" />
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Feed de eventos recentes (GA4 &amp; conversões)
            </h3>
          </div>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {snapshot?.recentEvents.length ?? 0} evento(s)
          </span>
        </div>
        {(snapshot?.recentEvents.length ?? 0) === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            Nenhum evento recente registrado ainda.
          </p>
        ) : (
          <div className="overflow-x-auto max-h-72">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 sticky top-0">
                <tr>
                  <th className="py-2 px-4 font-semibold">Horário</th>
                  <th className="py-2 px-3 font-semibold">Tenant</th>
                  <th className="py-2 px-3 font-semibold">Evento</th>
                  <th className="py-2 px-3 font-semibold">GA4 Name</th>
                  <th className="py-2 px-3 font-semibold">Página / Origem</th>
                  <th className="py-2 px-3 font-semibold">Valor</th>
                  <th className="py-2 px-4 font-semibold text-right">Envio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-[11px]">
                {snapshot?.recentEvents.map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2 px-4 font-mono text-slate-500 whitespace-nowrap">
                      {new Date(ev.timestamp).toLocaleString('pt-BR', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100">
                      {ev.companyName || ev.tenantId}
                    </td>
                    <td className="py-2 px-3">
                      <span
                        className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          ev.eventName === 'PageView'
                            ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                            : ev.eventName === 'Purchase'
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {ev.eventName}
                      </span>
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-600 dark:text-slate-300">
                      {ev.ga4EventName}
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-500 dark:text-slate-400">
                      {ev.pagePath || '—'}
                      {ev.source ? ` · ${ev.source}` : ''}
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-200">
                      {ev.value !== undefined && ev.value > 0 ? formatBRL(ev.value) : '—'}
                    </td>
                    <td className="py-2 px-4 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          ev.deliveredToGa4Mp
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {ev.deliveredToGa4Mp ? 'GA4 MP ✓' : 'Painel'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Super Admin Per-Tenant Tracking Config Modal */}
      {editingRow && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          data-testid="super-crm-tracking-edit-modal"
          onClick={() => setEditingRow(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Configurar tracking — {editingRow.companyName}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Edite GA4, Tag Manager, Meta Pixel e regras de retargeting diretamente para este tenant.
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setEditingRow(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto">
              <TenantTrackingPanel
                companyName={editingRow.companyName}
                trackingConfig={editingRow.tracking}
                hideTestDispatcher
                onSaveTracking={async (payload) => {
                  const res = await saveSuperCrmTenantTrackingApi(editingRow.tenantId, payload);
                  setSnapshot(res.snapshot);
                  setEditingRow((prev) =>
                    prev ? { ...prev, tracking: res.tracking } : null,
                  );
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Custom Retargeting Audiences Blueprint Modal */}
      {retargetingRow && (() => {
        const blueprint = buildTenantRetargetingAudiences({
          id: retargetingRow.tenantId,
          companyName: retargetingRow.companyName,
          slug: retargetingRow.slug,
          trackingConfig: retargetingRow.tracking,
        });
        const blueprintJson = JSON.stringify(blueprint, null, 2);
        const handleDownload = () => {
          const blob = new Blob([blueprintJson], { type: 'application/json;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `retargeting-${retargetingRow.slug}.json`;
          a.click();
          URL.revokeObjectURL(url);
        };
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            data-testid="super-crm-retargeting-modal"
            onClick={() => setRetargetingRow(null)}
          >
            <div
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Audiências de Retargeting — {retargetingRow.companyName}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Regras prontas para Meta Custom Audiences / Lookalike e GA4 / Google Ads com janela de {blueprint.retargeting.lookbackDays} dias.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Fechar"
                  onClick={() => setRetargetingRow(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 overflow-y-auto space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5">
                    <span className="text-[10px] font-sans text-slate-500 block">GA4 Measurement</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {blueprint.identifiers.ga4MeasurementId || 'Pendente'}
                    </span>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5">
                    <span className="text-[10px] font-sans text-slate-500 block">GTM Container</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {blueprint.identifiers.gtmContainerId || 'Pendente'}
                    </span>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5">
                    <span className="text-[10px] font-sans text-slate-500 block">Meta Pixel</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {blueprint.identifiers.metaPixelId || 'Pendente'}
                    </span>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5">
                    <span className="text-[10px] font-sans text-slate-500 block">Meta Audience ID</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {blueprint.identifiers.metaCustomAudienceId || 'Pendente'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {blueprint.audiences.map((aud) => (
                    <div
                      key={aud.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                          {aud.name}
                        </h4>
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 whitespace-nowrap">
                          {aud.matchedEventsCount} ev.
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-indigo-700 dark:text-indigo-300">
                        {aud.metaRuleSummary}
                      </p>
                      <p className="text-[11px] font-mono text-amber-700 dark:text-amber-300">
                        {aud.ga4ConditionSummary}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void safeCopyToClipboard(blueprintJson).then((ok) => {
                          if (!ok) return;
                          setCopiedBlueprint(true);
                          window.setTimeout(() => setCopiedBlueprint(false), 1800);
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      {copiedBlueprint ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedBlueprint ? 'JSON copiado' : 'Copiar Blueprint JSON'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownload}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Baixar JSON
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRetargetingRow(null);
                        onGoToAudiences();
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Ir para Públicos
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRetargetingRow(null);
                        onGoToAds();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 cursor-pointer"
                    >
                      <Megaphone className="w-3.5 h-3.5" />
                      Criar Campanha Ads
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
