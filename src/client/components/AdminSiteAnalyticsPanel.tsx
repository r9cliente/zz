import { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Clock,
  Cookie,
  Cpu,
  Download,
  Eye,
  Globe,
  Laptop,
  MapPin,
  MousePointerClick,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import {
  formatDurationCompact,
  type SiteAnalyticsSummary,
  type SiteVisitorRecord,
} from '../../shared/siteAnalytics';
import type { LgpdBannerConfig } from '../../shared/lgpdBanner';
import { AdminLgpdBannerConfigurator } from './AdminLgpdBannerConfigurator';

interface AdminSiteAnalyticsPanelProps {
  summary: SiteAnalyticsSummary | null;
  lgpdBannerConfig: LgpdBannerConfig;
  onRefresh: () => Promise<void>;
  onReset: () => Promise<void>;
  onSaveLgpdBanner: (config: LgpdBannerConfig) => Promise<void>;
  onResetLgpdBanner: () => Promise<void>;
}

function formatRelativeTime(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '—';
  const diffSec = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'agora';
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) return `há ${diffHours}h`;
  return `há ${Math.round(diffHours / 24)}d`;
}

function formatDateTimeBR(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '—';
  return new Date(ms).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminSiteAnalyticsPanel({
  summary,
  lgpdBannerConfig,
  onRefresh,
  onReset,
  onSaveLgpdBanner,
  onResetLgpdBanner,
}: AdminSiteAnalyticsPanelProps) {
  const [subTab, setSubTab] = useState<'metrics' | 'lgpd_banner'>('metrics');
  const [search, setSearch] = useState('');
  const [pageFilter, setPageFilter] = useState<string>('todas');
  const [selectedVisitorId, setSelectedVisitorId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filteredVisitors = useMemo(() => {
    if (!summary) return [];
    const q = search.trim().toLowerCase();
    return summary.visitors.filter((v) => {
      if (pageFilter !== 'todas' && !v.pagesVisited.includes(pageFilter)) return false;
      if (!q) return true;
      return (
        v.visitorId.toLowerCase().includes(q) ||
        v.location.city.toLowerCase().includes(q) ||
        v.location.region.toLowerCase().includes(q) ||
        v.location.country.toLowerCase().includes(q) ||
        v.system.os.toLowerCase().includes(q) ||
        v.system.browser.toLowerCase().includes(q) ||
        v.hardware.gpuRenderer.toLowerCase().includes(q) ||
        (v.user.email ?? '').toLowerCase().includes(q) ||
        (v.user.displayName ?? '').toLowerCase().includes(q) ||
        (v.lastButtonClicked ?? '').toLowerCase().includes(q)
      );
    });
  }, [summary, search, pageFilter]);

  const inspectedVisitor: SiteVisitorRecord | null = useMemo(() => {
    if (!filteredVisitors.length) return summary?.visitors[0] ?? null;
    return (
      filteredVisitors.find((v) => v.visitorId === selectedVisitorId) ?? filteredVisitors[0] ?? null
    );
  }, [filteredVisitors, selectedVisitorId, summary]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setFeedback(null);
    try {
      await onRefresh();
      setFeedback('Métricas atualizadas em tempo real.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    setFeedback(null);
    try {
      await onReset();
      setConfirmReset(false);
      setSelectedVisitorId(null);
      setFeedback('Histórico de métricas do site limpo com sucesso.');
    } finally {
      setResetting(false);
    }
  };

  const handleExportJson = () => {
    if (!summary) return;
    const blob = new Blob([JSON.stringify(summary, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zapsaaspro-site-analytics-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const subTabNav = (
    <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1">
      <button
        type="button"
        onClick={() => setSubTab('metrics')}
        className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
          subTab === 'metrics'
            ? 'bg-white text-slate-900 shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <BarChart3 className="w-3.5 h-3.5 text-emerald-700" />
        <span>Métricas e Visitantes</span>
      </button>
      <button
        type="button"
        onClick={() => setSubTab('lgpd_banner')}
        className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
          subTab === 'lgpd_banner'
            ? 'bg-white text-slate-900 shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <Cookie className="w-3.5 h-3.5 text-emerald-700" />
        <span>Banner LGPD no Rodapé</span>
      </button>
    </div>
  );

  if (subTab === 'lgpd_banner') {
    return (
      <div className="space-y-5">
        {subTabNav}
        <AdminLgpdBannerConfigurator
          config={lgpdBannerConfig}
          onSave={onSaveLgpdBanner}
          onReset={onResetLgpdBanner}
        />
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="space-y-5">
        {subTabNav}
        <section className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-3">
          <BarChart3 className="w-6 h-6 text-slate-400 mx-auto" />
          <p className="text-sm font-medium text-slate-900">Carregando telemetria do site...</p>
          <p className="text-xs text-slate-500">
            Clique em atualizar para sincronizar visitantes, cliques, hardware e cookies.
          </p>
          <button
            type="button"
            onClick={() => void handleRefresh()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Carregar métricas
          </button>
        </section>
      </div>
    );
  }

  const maxSectionViews = Math.max(1, ...summary.topSections.map((s) => s.views));
  const maxButtonClicks = Math.max(1, ...summary.topButtons.map((b) => b.clicks));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {subTabNav}
        <button
          type="button"
          onClick={() => setSubTab('lgpd_banner')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Personalizar Banner LGPD ({lgpdBannerConfig.enabled ? 'Ativo' : 'Pausado'})</span>
        </button>
      </div>

      {/* Header Toolbar */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-emerald-700 shrink-0" />
            <h2 className="text-base font-semibold text-slate-900">
              Inteligência de Visitantes &amp; Métricas do Site
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Auditoria em tempo real de visitas, seções mais vistas, cliques em CTAs, localização,
            sistema, hardware WebGL e cookies (LGPD · IPs mascarados · restrito ao Super Admin).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleRefresh()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Atualizando...' : 'Atualizar'}
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar JSON
          </button>

          {confirmReset ? (
            <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1">
              <span className="text-xs font-medium text-red-800">Zerar histórico?</span>
              <button
                type="button"
                disabled={resetting}
                onClick={() => void handleReset()}
                className="px-2 py-1 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded cursor-pointer"
              >
                {resetting ? '...' : 'Confirmar'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Limpar dados
            </button>
          )}
        </div>
      </section>

      {feedback && (
        <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5">
          {feedback}
        </p>
      )}

      {/* Top 6 KPI Strip */}
      <section
        aria-label="Indicadores principais de audiência"
        className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4"
      >
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Visitantes Únicos</span>
            <Users className="w-3.5 h-3.5 text-emerald-700" />
          </div>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {summary.uniqueVisitors.toLocaleString('pt-BR')}
          </p>
          <p className="text-[11px] text-slate-500">
            {summary.returningVisitors} retornantes
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total de Visitas</span>
            <Globe className="w-3.5 h-3.5 text-emerald-700" />
          </div>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {summary.totalVisits.toLocaleString('pt-BR')}
          </p>
          <p className="text-[11px] text-slate-500">
            {summary.pages.length} página(s) rastreadas
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Ativos Agora</span>
            <Activity className="w-3.5 h-3.5 text-emerald-700" />
          </div>
          <p className="text-2xl font-bold text-emerald-700 font-mono tabular-nums">
            {summary.activeNowCount}
          </p>
          <p className="text-[11px] text-slate-500">Últimos 5 minutos</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Tempo Médio</span>
            <Clock className="w-3.5 h-3.5 text-emerald-700" />
          </div>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {formatDurationCompact(summary.avgVisitDurationSec)}
          </p>
          <p className="text-[11px] text-slate-500">Duração por visita</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Cliques em Botões</span>
            <MousePointerClick className="w-3.5 h-3.5 text-emerald-700" />
          </div>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {summary.totalClicks.toLocaleString('pt-BR')}
          </p>
          <p className="text-[11px] text-slate-500 truncate">
            Top: {summary.topButtons[0]?.label ?? '—'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Rolagem Média</span>
            <Eye className="w-3.5 h-3.5 text-emerald-700" />
          </div>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {summary.avgScrollDepthPercent}%
          </p>
          <p className="text-[11px] text-slate-500">Profundidade da página</p>
        </div>
      </section>

      {/* Page Performance Breakdown (/, /advogados, /dentistas) */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Desempenho por Página (Home Geral vs Páginas de Nicho)
          </h3>
          <span className="text-xs text-slate-500 font-mono">
            Atualizado {formatRelativeTime(summary.generatedAt)}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                <th className="py-2.5 px-5 font-medium">Página</th>
                <th className="py-2.5 px-4 font-medium text-right">Visitas</th>
                <th className="py-2.5 px-4 font-medium text-right">Visitantes Únicos</th>
                <th className="py-2.5 px-4 font-medium text-right">Tempo Médio</th>
                <th className="py-2.5 px-4 font-medium text-right">Rolagem Média</th>
                <th className="py-2.5 px-5 font-medium text-right">Cliques</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {summary.pages.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    Nenhuma visita registrada ainda.
                  </td>
                </tr>
              ) : (
                summary.pages.map((p) => (
                  <tr key={p.pagePath} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5">
                      <p className="font-semibold text-slate-900">{p.pageLabel}</p>
                      <p className="font-mono text-[11px] text-slate-500">{p.pagePath}</p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      {p.visits}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {p.uniqueVisitors}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {formatDurationCompact(p.avgDurationSec)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {p.avgScrollDepthPercent}%
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {p.totalClicks}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Split Row: Most Viewed Sections + Most Clicked Buttons */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-semibold text-slate-900">Seções Mais Vistas</h3>
            </div>
            <span className="text-xs text-slate-500">Visualizações &amp; tempo médio</span>
          </div>

          {summary.topSections.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">Nenhuma seção visualizada registrada.</p>
          ) : (
            <div className="space-y-3">
              {summary.topSections.slice(0, 8).map((sec) => {
                const widthPct = Math.max(8, Math.round((sec.views / maxSectionViews) * 100));
                return (
                  <div key={`${sec.pagePath}-${sec.sectionId}`} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <span className="font-medium text-slate-900 truncate block">
                          {sec.label}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          {sec.pagePath} #{sec.sectionId}
                        </span>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <span className="font-semibold text-slate-900">{sec.views} views</span>
                        <span className="text-slate-500 ml-2">
                          · {formatDurationCompact(sec.avgDwellSec)}
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 rounded-full"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MousePointerClick className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-semibold text-slate-900">Botões Mais Clicados</h3>
            </div>
            <span className="text-xs text-slate-500">Cliques &amp; participação (%)</span>
          </div>

          {summary.topButtons.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">Nenhum clique em botão registrado ainda.</p>
          ) : (
            <div className="space-y-3">
              {summary.topButtons.slice(0, 8).map((btn) => {
                const widthPct = Math.max(8, Math.round((btn.clicks / maxButtonClicks) * 100));
                return (
                  <div key={`${btn.pagePath}-${btn.buttonId}`} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <span className="font-medium text-slate-900 truncate block">
                          {btn.label}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          {btn.pagePath} · seção #{btn.sectionId}
                        </span>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <span className="font-semibold text-slate-900">{btn.clicks}</span>
                        <span className="text-emerald-700 ml-1.5">({btn.sharePercent}%)</span>
                      </div>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-slate-800 rounded-full"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* 3-Column Audience Intelligence: Location | System | Hardware & Cookies */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Location */}
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-semibold text-slate-900">Localização dos Visitantes</h3>
          </div>
          {summary.locations.length === 0 ? (
            <p className="text-xs text-slate-500">Sem dados geográficos ainda.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-xs">
              {summary.locations.map((loc) => (
                <li key={loc.label} className="py-2 flex items-center justify-between gap-2">
                  <span className="text-slate-800 truncate">{loc.label}</span>
                  <span className="font-mono tabular-nums text-slate-600 shrink-0">
                    {loc.count} ({loc.sharePercent}%)
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* System (OS / Browser / Device) */}
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Laptop className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-semibold text-slate-900">Sistema, Navegador &amp; Dispositivo</h3>
          </div>
          <div className="space-y-3 text-xs">
            <div>
              <p className="font-semibold text-slate-500 mb-1">Sistemas Operacionais</p>
              <div className="space-y-1">
                {summary.operatingSystems.map((item) => (
                  <div key={item.label} className="flex justify-between">
                    <span className="text-slate-800">{item.label}</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      {item.count} ({item.sharePercent}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <p className="font-semibold text-slate-500 mb-1">Navegadores</p>
              <div className="space-y-1">
                {summary.browsers.map((item) => (
                  <div key={item.label} className="flex justify-between">
                    <span className="text-slate-800">{item.label}</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      {item.count} ({item.sharePercent}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <p className="font-semibold text-slate-500 mb-1">Dispositivos</p>
              <div className="space-y-1">
                {summary.devices.map((item) => (
                  <div key={item.label} className="flex justify-between">
                    <span className="text-slate-800">{item.label}</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      {item.count} ({item.sharePercent}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Hardware & Cookies */}
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-semibold text-slate-900">Hardware &amp; Cookies (LGPD)</h3>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
              <p className="text-[11px] text-slate-500">CPU Média</p>
              <p className="text-sm font-bold font-mono text-slate-900">
                {summary.hardwareAverages.avgCpuCores || '—'} cores
              </p>
            </div>
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
              <p className="text-[11px] text-slate-500">RAM Média</p>
              <p className="text-sm font-bold font-mono text-slate-900">
                {summary.hardwareAverages.avgMemoryGB || '—'} GB
              </p>
            </div>
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
              <p className="text-[11px] text-slate-500">Touch</p>
              <p className="text-sm font-bold font-mono text-slate-900">
                {summary.hardwareAverages.touchDevicePercent}%
              </p>
            </div>
          </div>

          <div className="space-y-2 text-xs pt-1 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                <Cookie className="w-3.5 h-3.5 text-emerald-700" />
                Cookies habilitados
              </span>
              <span className="font-mono font-semibold text-emerald-700">
                {summary.cookieInsights.cookiesEnabledPercent}%
              </span>
            </div>
            <p className="text-slate-600 font-mono text-[11px]">
              Aceito: {summary.cookieInsights.consentAcceptedCount} · Essenciais:{' '}
              {summary.cookieInsights.consentEssentialCount} · Pendente:{' '}
              {summary.cookieInsights.consentPendingCount}
            </p>
            {summary.cookieInsights.topCookieNames.length > 0 && (
              <div className="pt-1">
                <p className="text-[11px] text-slate-500 mb-1">Cookies próprios detectados:</p>
                <p className="font-mono text-[11px] text-slate-700 leading-relaxed">
                  {summary.cookieInsights.topCookieNames
                    .map((c) => `${c.label} (${c.count})`)
                    .join(' · ')}
                </p>
              </div>
            )}
            {summary.resolutions.length > 0 && (
              <div className="pt-2 border-t border-slate-100">
                <p className="text-[11px] text-slate-500 mb-1">Principais resoluções de tela:</p>
                <p className="font-mono text-[11px] text-slate-700">
                  {summary.resolutions
                    .slice(0, 4)
                    .map((r) => `${r.label} (${r.count})`)
                    .join(' · ')}
                </p>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Individual Visitors Table + Deep Visitor Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Visitantes Individuais ({filteredVisitors.length})
              </h3>
              <p className="text-xs text-slate-500">
                Clique em qualquer visitante para inspecionar hardware, cookies, origem e usuário.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  aria-label="Buscar visitante"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cidade, SO, GPU, e-mail..."
                  className="w-44 pl-8 pr-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <select
                aria-label="Filtrar por página visitada"
                value={pageFilter}
                onChange={(e) => setPageFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="todas">Todas páginas</option>
                <option value="/">Home (/)</option>
                <option value="/advogados">/advogados</option>
                <option value="/dentistas">/dentistas</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                  <th className="py-2.5 px-4 font-medium">Visitante / Usuário</th>
                  <th className="py-2.5 px-3 font-medium">Localização</th>
                  <th className="py-2.5 px-3 font-medium">Sistema</th>
                  <th className="py-2.5 px-3 font-medium text-right">Visitas</th>
                  <th className="py-2.5 px-4 font-medium text-right">Tempo Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredVisitors.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      Nenhum visitante encontrado com este filtro.
                    </td>
                  </tr>
                ) : (
                  filteredVisitors.map((v) => {
                    const isSelected = inspectedVisitor?.visitorId === v.visitorId;
                    return (
                      <tr
                        key={v.visitorId}
                        onClick={() => setSelectedVisitorId(v.visitorId)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-emerald-50/50' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">
                            {v.user.displayName || v.user.email || v.visitorId}
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono">
                            {v.user.authStatus === 'super_admin'
                              ? 'Super Admin'
                              : v.user.authStatus === 'logado'
                                ? 'Logado'
                                : 'Anônimo'}{' '}
                            · {formatRelativeTime(v.lastSeenAt)}
                          </p>
                        </td>
                        <td className="py-3 px-3">
                          <p className="text-slate-800">
                            {v.location.city}
                            {v.location.region && v.location.region !== '—'
                              ? `, ${v.location.region}`
                              : ''}
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono">
                            {v.location.ipMasked}
                          </p>
                        </td>
                        <td className="py-3 px-3">
                          <p className="text-slate-800">{v.system.os}</p>
                          <p className="text-[11px] text-slate-500">{v.system.browser}</p>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {v.visitCount}x
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {formatDurationCompact(v.totalDurationSec)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right: Deep Visitor Profile Inspector */}
        <aside className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          {inspectedVisitor ? (
            <>
              <div className="pb-3 border-b border-slate-200 flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-mono text-slate-500">
                    ID: {inspectedVisitor.visitorId}
                  </p>
                  <h3 className="text-sm font-bold text-slate-900 mt-0.5">
                    {inspectedVisitor.user.displayName ||
                      inspectedVisitor.user.email ||
                      'Visitante Anônimo'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Primeira visita {formatDateTimeBR(inspectedVisitor.firstSeenAt)} · Última{' '}
                    {formatRelativeTime(inspectedVisitor.lastSeenAt)}
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-emerald-700 shrink-0">
                  {inspectedVisitor.visitCount} visita(s)
                </span>
              </div>

              {/* User & Behavior */}
              <div className="space-y-1.5 text-xs">
                <p className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                  <User className="w-3.5 h-3.5 text-emerald-700" />
                  Dados do Usuário &amp; Engajamento
                </p>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-slate-600">
                  <div>
                    <dt className="text-[11px] text-slate-400">Autenticação</dt>
                    <dd className="font-medium text-slate-800">
                      {inspectedVisitor.user.authStatus}
                      {inspectedVisitor.user.email ? ` (${inspectedVisitor.user.email})` : ''}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-400">Tempo &amp; Cliques</dt>
                    <dd className="font-mono text-slate-800">
                      {formatDurationCompact(inspectedVisitor.totalDurationSec)} ·{' '}
                      {inspectedVisitor.totalClicks} clique(s)
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-400">Páginas visitadas</dt>
                    <dd className="font-mono text-slate-800">
                      {inspectedVisitor.pagesVisited.join(', ')}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-400">Último botão clicado</dt>
                    <dd className="text-slate-800 truncate">
                      {inspectedVisitor.lastButtonClicked || '—'}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[11px] text-slate-400">Origem / Referrer / UTM</dt>
                    <dd className="font-mono text-[11px] text-slate-700 break-all">
                      {inspectedVisitor.referrer || 'Direto'}
                      {inspectedVisitor.utmSource
                        ? ` · utm=${inspectedVisitor.utmSource}/${inspectedVisitor.utmMedium || '-'}/${inspectedVisitor.utmCampaign || '-'}`
                        : ''}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Location */}
              <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs">
                <p className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                  <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                  Localização &amp; Idioma
                </p>
                <p className="text-slate-700">
                  {inspectedVisitor.location.city}, {inspectedVisitor.location.region} ·{' '}
                  {inspectedVisitor.location.country}
                </p>
                <p className="font-mono text-[11px] text-slate-500">
                  Fuso: {inspectedVisitor.location.timezone} · Idioma:{' '}
                  {inspectedVisitor.location.language} · IP: {inspectedVisitor.location.ipMasked}
                </p>
              </div>

              {/* System & Hardware */}
              <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs">
                <p className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                  <Cpu className="w-3.5 h-3.5 text-emerald-700" />
                  Sistema &amp; Hardware
                </p>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-slate-600">
                  <div>
                    <dt className="text-[11px] text-slate-400">SO / Navegador</dt>
                    <dd className="text-slate-800">
                      {inspectedVisitor.system.os} · {inspectedVisitor.system.browser}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-400">Dispositivo / Plataforma</dt>
                    <dd className="font-mono text-slate-800">
                      {inspectedVisitor.system.deviceType} ({inspectedVisitor.system.platform || '—'})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-400">CPU / Memória RAM</dt>
                    <dd className="font-mono text-slate-800">
                      {inspectedVisitor.hardware.cpuCores ?? '—'} núcleos ·{' '}
                      {inspectedVisitor.hardware.deviceMemoryGB ?? '—'} GB RAM
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-400">Tela / Viewport / DPR</dt>
                    <dd className="font-mono text-slate-800">
                      {inspectedVisitor.hardware.screenWidth}×{inspectedVisitor.hardware.screenHeight}{' '}
                      ({inspectedVisitor.hardware.viewportWidth}×
                      {inspectedVisitor.hardware.viewportHeight} · {inspectedVisitor.hardware.pixelRatio}x)
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-400">Toque &amp; Rede</dt>
                    <dd className="font-mono text-slate-800">
                      {inspectedVisitor.hardware.touchPoints} pts ·{' '}
                      {inspectedVisitor.hardware.connectionType}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-400">GPU / Renderizador</dt>
                    <dd className="font-mono text-[11px] text-slate-800 truncate" title={inspectedVisitor.hardware.gpuRenderer}>
                      {inspectedVisitor.hardware.gpuRenderer || '—'}
                    </dd>
                  </div>
                </dl>
                <p className="font-mono text-[10px] text-slate-400 break-all pt-1">
                  UA: {inspectedVisitor.system.userAgent}
                </p>
              </div>

              {/* Cookies & Storage */}
              <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs">
                <p className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                  Cookies &amp; Armazenamento Local (LGPD)
                </p>
                <div className="grid grid-cols-2 gap-2 font-mono text-[11px] text-slate-700">
                  <span>
                    Cookies: {inspectedVisitor.cookies.cookiesEnabled ? 'Ativos' : 'Bloqueados'} (
                    {inspectedVisitor.cookies.cookieCount})
                  </span>
                  <span>Consentimento: {inspectedVisitor.cookies.consentStatus}</span>
                  <span>localStorage: {inspectedVisitor.cookies.localStorageKeysCount} chaves</span>
                  <span className="truncate">
                    zsp_vid: {inspectedVisitor.cookies.firstPartyVisitorCookie}
                  </span>
                </div>
                {inspectedVisitor.cookies.cookieNames.length > 0 && (
                  <p className="font-mono text-[11px] text-slate-500 break-all">
                    Nomes (higienizados): {inspectedVisitor.cookies.cookieNames.join(', ')}
                  </p>
                )}
              </div>
            </>
          ) : (
            <p className="text-xs text-slate-500 py-8 text-center">
              Selecione um visitante na tabela para ver os detalhes completos.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
