import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BarChart3,
  Clock,
  Cookie,
  Cpu,
  Download,
  Eye,
  FileSpreadsheet,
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
  X,
} from 'lucide-react';
import {
  formatDurationCompact,
  type SiteAnalyticsSummary,
  type SiteVisitorRecord,
} from '../../shared/siteAnalytics';
import type { LgpdBannerConfig } from '../../shared/lgpdBanner';
import {
  computeSiteConversionQuickMetrics,
  exportSiteVisitorsToCsv,
  filterSiteVisitors,
  type VisitorAuthFilter,
  type VisitorConsentFilter,
  type VisitorSortKey,
} from '../../shared/growthSeoHardening';
import { downloadCsvFile } from '../../shared/integrationsHardening';
import { AdminLgpdBannerConfigurator } from './AdminLgpdBannerConfigurator';
import {
  AdminInstallationMap,
  visitorEventToAlert,
  type UnifiedLiveAlert,
} from './AdminInstallationMap';
import { subscribeSiteVisitorEventsStreamApi } from '../api';
import type { SiteVisitorLiveEvent } from '../../shared/siteAnalytics';

function playVisitorPingChime(isSignup: boolean) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isSignup ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isSignup ? 587 : 520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(isSignup ? 880 : 740, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.07, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
    osc.onended = () => {
      void ctx.close().catch(() => {});
    };
  } catch {
    // Ignore autoplay blocks
  }
}

interface AdminSiteAnalyticsPanelProps {
  summary: SiteAnalyticsSummary | null;
  lgpdBannerConfig: LgpdBannerConfig;
  onRefresh: () => Promise<void>;
  onReset: () => Promise<void>;
  onBulkDeleteVisitors?: (visitorIds: string[]) => Promise<number>;
  onSaveLgpdBanner: (config: LgpdBannerConfig) => Promise<void>;
  onResetLgpdBanner: () => Promise<void>;
}

const KNOWN_PUBLIC_PATHS = [
  '/',
  '/cadastro',
  '/login',
  '/criar-agente',
  '/advogados',
  '/dentistas',
  '/medicos',
  '/contadores',
  '/imobiliarias',
  '/estetica',
  '/consorcio',
  '/nail-design',
  '/barbeiro',
  '/lash',
  '/ecommerce',
];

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
  onBulkDeleteVisitors,
  onSaveLgpdBanner,
  onResetLgpdBanner,
}: AdminSiteAnalyticsPanelProps) {
  const [subTab, setSubTab] = useState<'metrics' | 'lgpd_banner'>('metrics');
  const [search, setSearch] = useState('');
  const [pageFilter, setPageFilter] = useState<string>('todas');
  const [consentFilter, setConsentFilter] = useState<VisitorConsentFilter>('todos');
  const [authFilter, setAuthFilter] = useState<VisitorAuthFilter>('todos');
  const [sortBy, setSortBy] = useState<VisitorSortKey>('recentes');
  const [selectedVisitorId, setSelectedVisitorId] = useState<string | null>(null);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Live visitor & tenant signup map state
  const [liveVisitors, setLiveVisitors] = useState<SiteVisitorRecord[]>([]);
  const [streamConnected, setStreamConnected] = useState(false);
  const [pingingIds, setPingingIds] = useState<Record<string, number>>({});
  const [recentAlerts, setRecentAlerts] = useState<UnifiedLiveAlert[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [liveToast, setLiveToast] = useState<SiteVisitorLiveEvent | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundEnabledRef = useRef(true);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);
  const [notificationsPermission, setNotificationsPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported',
  );

  // Merge SSE live visitors with summary.visitors
  const mergedVisitors = useMemo(() => {
    const map = new Map<string, SiteVisitorRecord>();
    for (const v of summary?.visitors ?? []) map.set(v.visitorId, v);
    for (const v of liveVisitors) {
      const prev = map.get(v.visitorId);
      if (!prev || Date.parse(v.lastSeenAt) >= Date.parse(prev.lastSeenAt)) {
        map.set(v.visitorId, v);
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt),
    );
  }, [summary?.visitors, liveVisitors]);

  useEffect(() => {
    const triggerPing = (vid: string, durationMs: number) => {
      const stamp = Date.now();
      setPingingIds((prev) => ({ ...prev, [vid]: stamp }));
      window.setTimeout(() => {
        setPingingIds((prev) => {
          if (prev[vid] !== stamp) return prev;
          const next = { ...prev };
          delete next[vid];
          return next;
        });
      }, durationMs);
    };

    const unsubscribe = subscribeSiteVisitorEventsStreamApi({
      onConnected: () => setStreamConnected(true),
      onDisconnect: () => setStreamConnected(false),
      onEvent: (ev) => {
        setLiveVisitors((prev) => {
          const rest = prev.filter((v) => v.visitorId !== ev.visitor.visitorId);
          return [ev.visitor, ...rest].slice(0, 100);
        });
        const isSignup = ev.type === 'signup_progress';
        triggerPing(ev.visitor.visitorId, isSignup ? 16_000 : 10_000);
        setRecentAlerts((prev) => [visitorEventToAlert(ev), ...prev].slice(0, 20));
        setUnreadCount((c) => c + 1);
        setLiveToast(ev);
        window.setTimeout(() => {
          setLiveToast((curr) => (curr?.eventId === ev.eventId ? null : curr));
        }, 9_000);
        if (soundEnabledRef.current) playVisitorPingChime(isSignup);
        if (
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          try {
            new Notification(
              isSignup ? 'Visitante preenchendo novo tenant!' : 'Visitante online no site!',
              { body: ev.summary },
            );
          } catch {
            // Ignore notification errors
          }
        }
      },
    });

    return () => unsubscribe();
  }, []);

  const handleRequestNotifications = () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    void Notification.requestPermission().then((perm) => setNotificationsPermission(perm));
  };

  const availablePages = useMemo(() => {
    const set = new Set<string>(KNOWN_PUBLIC_PATHS);
    for (const p of summary?.pages ?? []) set.add(p.pagePath);
    for (const v of summary?.visitors ?? []) {
      for (const path of v.pagesVisited) set.add(path);
    }
    return Array.from(set);
  }, [summary]);

  const filteredVisitors = useMemo(() => {
    if (!summary) return [];
    return filterSiteVisitors(summary.visitors, {
      search,
      pagePath: pageFilter,
      consentStatus: consentFilter,
      authStatus: authFilter,
      sortBy,
    });
  }, [summary, search, pageFilter, consentFilter, authFilter, sortBy]);

  const quickMetrics = useMemo(
    () => computeSiteConversionQuickMetrics(summary?.visitors ?? []),
    [summary],
  );

  const visibleCheckedIds = useMemo(() => {
    const visibleSet = new Set(filteredVisitors.map((v) => v.visitorId));
    return checkedIds.filter((id) => visibleSet.has(id));
  }, [checkedIds, filteredVisitors]);

  const allVisibleSelected =
    filteredVisitors.length > 0 && visibleCheckedIds.length === filteredVisitors.length;

  const hasActiveFilters =
    Boolean(search.trim()) ||
    pageFilter !== 'todas' ||
    consentFilter !== 'todos' ||
    authFilter !== 'todos' ||
    sortBy !== 'recentes';

  const inspectedVisitor: SiteVisitorRecord | null = useMemo(() => {
    if (!filteredVisitors.length) return summary?.visitors[0] ?? null;
    return (
      filteredVisitors.find((v) => v.visitorId === selectedVisitorId) ?? filteredVisitors[0] ?? null
    );
  }, [filteredVisitors, selectedVisitorId, summary]);

  const clearFilters = () => {
    setSearch('');
    setPageFilter('todas');
    setConsentFilter('todos');
    setAuthFilter('todos');
    setSortBy('recentes');
  };

  const toggleSelectVisitor = (visitorId: string) => {
    setCheckedIds((prev) =>
      prev.includes(visitorId) ? prev.filter((id) => id !== visitorId) : [...prev, visitorId],
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(filteredVisitors.map((v) => v.visitorId));
      setCheckedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const merged = new Set([...checkedIds, ...filteredVisitors.map((v) => v.visitorId)]);
      setCheckedIds(Array.from(merged));
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    setFeedback(null);
    try {
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Métricas atualizadas em tempo real.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao atualizar métricas do site.',
      });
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
      setCheckedIds([]);
      setFeedback({ type: 'ok', text: 'Histórico de métricas do site limpo com sucesso.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao limpar histórico de métricas.',
      });
    } finally {
      setResetting(false);
    }
  };

  const handleBulkDelete = async () => {
    if (!onBulkDeleteVisitors || visibleCheckedIds.length === 0) return;
    setBulkDeleting(true);
    setFeedback(null);
    try {
      const removed = await onBulkDeleteVisitors(visibleCheckedIds);
      setCheckedIds([]);
      setConfirmBulkDelete(false);
      if (selectedVisitorId && visibleCheckedIds.includes(selectedVisitorId)) {
        setSelectedVisitorId(null);
      }
      setFeedback({
        type: 'ok',
        text: `${removed} visitante(s) removido(s) com sucesso.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao remover visitantes selecionados.',
      });
    } finally {
      setBulkDeleting(false);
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
    setFeedback({ type: 'ok', text: 'Relatório JSON exportado.' });
  };

  const handleExportCsv = (onlySelected = false) => {
    const source = onlySelected
      ? filteredVisitors.filter((v) => visibleCheckedIds.includes(v.visitorId))
      : filteredVisitors;
    if (source.length === 0) {
      setFeedback({ type: 'err', text: 'Nenhum visitante disponível para exportar.' });
      return;
    }
    const csv = exportSiteVisitorsToCsv(source);
    downloadCsvFile(
      `zapsaaspro-visitantes-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
    );
    setFeedback({
      type: 'ok',
      text: `${source.length} visitante(s) exportado(s) em CSV seguro.`,
    });
  };

  const subTabNav = (
    <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900 p-1">
      <button
        type="button"
        onClick={() => setSubTab('metrics')}
        className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
          subTab === 'metrics'
            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
        }`}
      >
        <BarChart3 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
        <span>Métricas e Visitantes</span>
      </button>
      <button
        type="button"
        onClick={() => setSubTab('lgpd_banner')}
        className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
          subTab === 'lgpd_banner'
            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
        }`}
      >
        <Cookie className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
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
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-8 text-center space-y-3">
          <BarChart3 className="w-6 h-6 text-slate-400 mx-auto" />
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            Carregando telemetria do site...
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Clique em atualizar para sincronizar visitantes, cliques, hardware e cookies.
          </p>
          {feedback && feedback.type === 'err' && (
            <p
              role="alert"
              className="mx-auto max-w-md text-xs font-medium text-rose-700 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 rounded-lg px-3.5 py-2"
            >
              {feedback.text}
            </p>
          )}
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleRefresh()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Carregando...' : 'Carregar métricas'}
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
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Personalizar Banner LGPD ({lgpdBannerConfig.enabled ? 'Ativo' : 'Pausado'})</span>
        </button>
      </div>

      {liveToast && (
        <div
          role="status"
          data-testid="live-visitor-toast"
          className={`px-4 py-3 rounded-xl border flex items-center justify-between gap-3 shadow-sm ${
            liveToast.type === 'signup_progress'
              ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 text-amber-950 dark:text-amber-100'
              : 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-100'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="relative flex h-3 w-3 shrink-0">
              <span
                className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  liveToast.type === 'signup_progress' ? 'bg-amber-400' : 'bg-emerald-400'
                }`}
              />
              <span
                className={`relative inline-flex rounded-full h-3 w-3 ${
                  liveToast.type === 'signup_progress' ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
              />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">
                {liveToast.type === 'signup_progress'
                  ? 'Visitante preenchendo novo tenant (salvo no CRM)!'
                  : 'Novo sinal de visitante no mapa!'}
              </p>
              <p className="text-[11px] opacity-90 truncate">{liveToast.summary}</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Dispensar alerta"
            onClick={() => setLiveToast(null)}
            className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Live Visitor & Tenant Signup Map with Expandable Side Metrics Bar */}
      <AdminInstallationMap
        records={[]}
        visitors={mergedVisitors}
        pingingIds={pingingIds}
        recentAlerts={recentAlerts}
        unreadCount={unreadCount}
        streamConnected={streamConnected}
        soundEnabled={soundEnabled}
        notificationsPermission={notificationsPermission}
        defaultLayer="visitors"
        defaultSidebarOpen={true}
        title="Mapa ao Vivo — Visitantes do Site & Novos Tenants"
        onToggleSound={() => setSoundEnabled((prev) => !prev)}
        onRequestNotifications={handleRequestNotifications}
        onClearUnread={() => setUnreadCount(0)}
        onOpenVisitor={(vid) => setSelectedVisitorId(vid)}
      />

      {/* Header Toolbar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Inteligência de Visitantes &amp; Métricas do Site
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Auditoria em tempo real de visitas, seções mais vistas, cliques em CTAs, localização,
            sistema, hardware WebGL e cookies (LGPD · IPs mascarados · restrito ao Super Admin).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleRefresh()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Atualizando...' : 'Atualizar'}
          </button>

          <button
            type="button"
            onClick={() => handleExportCsv(false)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            CSV seguro
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            JSON
          </button>

          {confirmReset ? (
            <div className="inline-flex items-center gap-1.5 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800/70 rounded-lg px-2.5 py-1">
              <span className="text-xs font-medium text-red-800 dark:text-red-200">
                Zerar histórico?
              </span>
              <button
                type="button"
                disabled={resetting}
                onClick={() => void handleReset()}
                className="px-2 py-1 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded cursor-pointer disabled:opacity-60"
              >
                {resetting ? '...' : 'Confirmar'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 dark:text-red-300 bg-white dark:bg-slate-800 border border-red-200 dark:border-red-900/70 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Limpar dados
            </button>
          )}
        </div>
      </section>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-2 text-xs font-medium rounded-lg px-4 py-2.5 border ${
            feedback.type === 'ok'
              ? 'text-emerald-700 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/70'
              : 'text-rose-700 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/70'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {feedback.type === 'err' && <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
            {feedback.text}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Fechar aviso"
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top 6 KPI Strip */}
      <section
        aria-label="Indicadores principais de audiência"
        className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4"
      >
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Visitantes Únicos</span>
            <Users className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {summary.uniqueVisitors.toLocaleString('pt-BR')}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {summary.returningVisitors} retornantes ({quickMetrics.returningRatePct}%)
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Total de Visitas</span>
            <Globe className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {summary.totalVisits.toLocaleString('pt-BR')}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {summary.pages.length} página(s) rastreadas
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Ativos Agora</span>
            <Activity className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
            {summary.activeNowCount}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Últimos 5 minutos</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Tempo Médio</span>
            <Clock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {formatDurationCompact(summary.avgVisitDurationSec)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {quickMetrics.authenticatedRatePct}% autenticados
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Cliques em Botões</span>
            <MousePointerClick className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {summary.totalClicks.toLocaleString('pt-BR')}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            Top: {summary.topButtons[0]?.label ?? '—'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Aceite LGPD</span>
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {quickMetrics.consentAcceptRatePct}%
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Rolagem média {summary.avgScrollDepthPercent}%
          </p>
        </div>
      </section>

      {/* Page Performance Breakdown */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Desempenho por Página (Home Geral vs Páginas de Nicho)
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
            Atualizado {formatRelativeTime(summary.generatedAt)}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-5 font-medium">Página</th>
                <th className="py-2.5 px-4 font-medium text-right">Visitas</th>
                <th className="py-2.5 px-4 font-medium text-right">Visitantes Únicos</th>
                <th className="py-2.5 px-4 font-medium text-right">Tempo Médio</th>
                <th className="py-2.5 px-4 font-medium text-right">Rolagem Média</th>
                <th className="py-2.5 px-5 font-medium text-right">Cliques</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {summary.pages.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-slate-500 dark:text-slate-400"
                  >
                    Nenhuma visita registrada ainda.
                  </td>
                </tr>
              ) : (
                summary.pages.map((p) => (
                  <tr
                    key={p.pagePath}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-3 px-5">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {p.pageLabel}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {p.pagePath}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                      {p.visits}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {p.uniqueVisitors}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatDurationCompact(p.avgDurationSec)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {p.avgScrollDepthPercent}%
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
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
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Seções Mais Vistas
              </h3>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Visualizações &amp; tempo médio
            </span>
          </div>

          {summary.topSections.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
              Nenhuma seção visualizada registrada.
            </p>
          ) : (
            <div className="space-y-3">
              {summary.topSections.slice(0, 8).map((sec) => {
                const widthPct = Math.max(8, Math.round((sec.views / maxSectionViews) * 100));
                return (
                  <div key={`${sec.pagePath}-${sec.sectionId}`} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <span className="font-medium text-slate-900 dark:text-slate-100 truncate block">
                          {sec.label}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {sec.pagePath} #{sec.sectionId}
                        </span>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {sec.views} views
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 ml-2">
                          · {formatDurationCompact(sec.avgDwellSec)}
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 dark:bg-emerald-500 rounded-full"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MousePointerClick className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Botões Mais Clicados
              </h3>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Cliques &amp; participação (%)
            </span>
          </div>

          {summary.topButtons.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
              Nenhum clique em botão registrado ainda.
            </p>
          ) : (
            <div className="space-y-3">
              {summary.topButtons.slice(0, 8).map((btn) => {
                const widthPct = Math.max(8, Math.round((btn.clicks / maxButtonClicks) * 100));
                return (
                  <div key={`${btn.pagePath}-${btn.buttonId}`} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <span className="font-medium text-slate-900 dark:text-slate-100 truncate block">
                          {btn.label}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {btn.pagePath} · seção #{btn.sectionId}
                        </span>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {btn.clicks}
                        </span>
                        <span className="text-emerald-700 dark:text-emerald-400 ml-1.5">
                          ({btn.sharePercent}%)
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-slate-800 dark:bg-slate-300 rounded-full"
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
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Localização dos Visitantes
            </h3>
          </div>
          {summary.locations.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sem dados geográficos ainda.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {summary.locations.map((loc) => (
                <li key={loc.label} className="py-2 flex items-center justify-between gap-2">
                  <span className="text-slate-800 dark:text-slate-200 truncate">{loc.label}</span>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400 shrink-0">
                    {loc.count} ({loc.sharePercent}%)
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Laptop className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Sistema, Navegador &amp; Dispositivo
            </h3>
          </div>
          <div className="space-y-3 text-xs">
            <div>
              <p className="font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Sistemas Operacionais
              </p>
              <div className="space-y-1">
                {summary.operatingSystems.map((item) => (
                  <div key={item.label} className="flex justify-between">
                    <span className="text-slate-800 dark:text-slate-200">{item.label}</span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {item.count} ({item.sharePercent}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="font-semibold text-slate-500 dark:text-slate-400 mb-1">Navegadores</p>
              <div className="space-y-1">
                {summary.browsers.map((item) => (
                  <div key={item.label} className="flex justify-between">
                    <span className="text-slate-800 dark:text-slate-200">{item.label}</span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {item.count} ({item.sharePercent}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="font-semibold text-slate-500 dark:text-slate-400 mb-1">Dispositivos</p>
              <div className="space-y-1">
                {summary.devices.map((item) => (
                  <div key={item.label} className="flex justify-between">
                    <span className="text-slate-800 dark:text-slate-200">{item.label}</span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {item.count} ({item.sharePercent}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Hardware &amp; Cookies (LGPD)
            </h3>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">CPU Média</p>
              <p className="text-sm font-bold font-mono text-slate-900 dark:text-slate-100">
                {summary.hardwareAverages.avgCpuCores || '—'} cores
              </p>
            </div>
            <div className="p-2.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">RAM Média</p>
              <p className="text-sm font-bold font-mono text-slate-900 dark:text-slate-100">
                {summary.hardwareAverages.avgMemoryGB || '—'} GB
              </p>
            </div>
            <div className="p-2.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Touch</p>
              <p className="text-sm font-bold font-mono text-slate-900 dark:text-slate-100">
                {summary.hardwareAverages.touchDevicePercent}%
              </p>
            </div>
          </div>

          <div className="space-y-2 text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                <Cookie className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                Cookies habilitados
              </span>
              <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                {summary.cookieInsights.cookiesEnabledPercent}%
              </span>
            </div>
            <p className="text-slate-600 dark:text-slate-400 font-mono text-[11px]">
              Aceito: {summary.cookieInsights.consentAcceptedCount} · Essenciais:{' '}
              {summary.cookieInsights.consentEssentialCount} · Pendente:{' '}
              {summary.cookieInsights.consentPendingCount}
            </p>
            {summary.cookieInsights.topCookieNames.length > 0 && (
              <div className="pt-1">
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Cookies próprios detectados:
                </p>
                <p className="font-mono text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                  {summary.cookieInsights.topCookieNames
                    .map((c) => `${c.label} (${c.count})`)
                    .join(' · ')}
                </p>
              </div>
            )}
            {summary.resolutions.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Principais resoluções de tela:
                </p>
                <p className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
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
        <section className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Visitantes Individuais ({filteredVisitors.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Filtre, exporte em CSV seguro ou selecione visitantes para ações em lote.
                </p>
              </div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Limpar filtros
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
              <div className="relative sm:col-span-2 lg:col-span-2">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  aria-label="Buscar visitante"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cidade, SO, GPU, UTM, e-mail..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 rounded-lg"
                />
              </div>

              <select
                aria-label="Filtrar por página visitada"
                value={pageFilter}
                onChange={(e) => setPageFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
              >
                <option value="todas">Todas páginas</option>
                {availablePages.map((p) => (
                  <option key={p} value={p}>
                    {p === '/' ? 'Home (/)' : p}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por consentimento LGPD"
                value={consentFilter}
                onChange={(e) => setConsentFilter(e.target.value as VisitorConsentFilter)}
                className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
              >
                <option value="todos">LGPD: todos</option>
                <option value="aceito">Aceito</option>
                <option value="essenciais">Essenciais</option>
                <option value="pendente">Pendente</option>
              </select>

              <select
                aria-label="Filtrar por autenticação"
                value={authFilter}
                onChange={(e) => setAuthFilter(e.target.value as VisitorAuthFilter)}
                className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
              >
                <option value="todos">Auth: todos</option>
                <option value="logado">Logados</option>
                <option value="super_admin">Super Admin</option>
                <option value="anonimo">Anônimos</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>Ordenar:</span>
                <select
                  aria-label="Ordenar visitantes"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as VisitorSortKey)}
                  className="px-2 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
                >
                  <option value="recentes">Mais recentes</option>
                  <option value="tempo">Maior tempo</option>
                  <option value="cliques">Mais cliques</option>
                  <option value="visitas">Mais visitas</option>
                </select>
              </div>

              {visibleCheckedIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/40 px-2.5 py-1">
                  <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                    {visibleCheckedIds.length} selecionado(s)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleExportCsv(true)}
                    className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3 h-3" />
                    Exportar CSV
                  </button>
                  {onBulkDeleteVisitors && (
                    <button
                      type="button"
                      onClick={() => setConfirmBulkDelete(true)}
                      className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold bg-red-600 hover:bg-red-700 text-white cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Remover
                    </button>
                  )}
                </div>
              )}
            </div>

            {confirmBulkDelete && visibleCheckedIds.length > 0 && (
              <div
                role="alertdialog"
                aria-label="Confirmar remoção em lote"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-xs"
              >
                <span className="font-medium text-red-800 dark:text-red-200">
                  Remover permanentemente {visibleCheckedIds.length} visitante(s) e suas sessões?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={bulkDeleting}
                    onClick={() => void handleBulkDelete()}
                    className="px-2.5 py-1 rounded font-semibold bg-red-700 hover:bg-red-800 text-white disabled:opacity-60 cursor-pointer"
                  >
                    {bulkDeleting ? 'Removendo...' : 'Confirmar exclusão'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmBulkDelete(false)}
                    className="px-2 py-1 rounded text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pl-4 pr-2 w-8">
                    <input
                      type="checkbox"
                      aria-label="Selecionar todos os visitantes visíveis"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-600"
                    />
                  </th>
                  <th className="py-2.5 px-3 font-medium">Visitante / Usuário</th>
                  <th className="py-2.5 px-3 font-medium">Localização</th>
                  <th className="py-2.5 px-3 font-medium">Sistema</th>
                  <th className="py-2.5 px-3 font-medium text-right">Visitas</th>
                  <th className="py-2.5 px-4 font-medium text-right">Tempo Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredVisitors.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 text-center text-slate-500 dark:text-slate-400"
                    >
                      Nenhum visitante encontrado com este filtro.
                    </td>
                  </tr>
                ) : (
                  filteredVisitors.map((v) => {
                    const isSelected = inspectedVisitor?.visitorId === v.visitorId;
                    const isChecked = visibleCheckedIds.includes(v.visitorId);
                    return (
                      <tr
                        key={v.visitorId}
                        onClick={() => setSelectedVisitorId(v.visitorId)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-emerald-50/60 dark:bg-emerald-950/30'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <td
                          className="py-3 pl-4 pr-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Selecionar visitante ${v.visitorId}`}
                            checked={isChecked}
                            onChange={() => toggleSelectVisitor(v.visitorId)}
                            className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-600"
                          />
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {v.user.displayName || v.user.email || v.visitorId}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                            {v.user.authStatus === 'super_admin'
                              ? 'Super Admin'
                              : v.user.authStatus === 'logado'
                                ? 'Logado'
                                : 'Anônimo'}{' '}
                            · {v.cookies.consentStatus} · {formatRelativeTime(v.lastSeenAt)}
                          </p>
                        </td>
                        <td className="py-3 px-3">
                          <p className="text-slate-800 dark:text-slate-200">
                            {v.location.city}
                            {v.location.region && v.location.region !== '—'
                              ? `, ${v.location.region}`
                              : ''}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                            {v.location.ipMasked}
                          </p>
                        </td>
                        <td className="py-3 px-3">
                          <p className="text-slate-800 dark:text-slate-200">{v.system.os}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {v.system.browser}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                          {v.visitCount}x
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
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
        <aside className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
          {inspectedVisitor ? (
            <>
              <div className="pb-3 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    ID: {inspectedVisitor.visitorId}
                  </p>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                    {inspectedVisitor.user.displayName ||
                      inspectedVisitor.user.email ||
                      'Visitante Anônimo'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Primeira visita {formatDateTimeBR(inspectedVisitor.firstSeenAt)} · Última{' '}
                    {formatRelativeTime(inspectedVisitor.lastSeenAt)}
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                  {inspectedVisitor.visitCount} visita(s)
                </span>
              </div>

              <div className="space-y-1.5 text-xs">
                <p className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                  <User className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  Dados do Usuário &amp; Engajamento
                </p>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-slate-600 dark:text-slate-400">
                  <div>
                    <dt className="text-[11px] text-slate-400 dark:text-slate-500">Autenticação</dt>
                    <dd className="font-medium text-slate-800 dark:text-slate-200 break-all">
                      {inspectedVisitor.user.authStatus}
                      {inspectedVisitor.user.email ? ` (${inspectedVisitor.user.email})` : ''}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-400 dark:text-slate-500">
                      Tempo &amp; Cliques
                    </dt>
                    <dd className="font-mono text-slate-800 dark:text-slate-200">
                      {formatDurationCompact(inspectedVisitor.totalDurationSec)} ·{' '}
                      {inspectedVisitor.totalClicks} clique(s)
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-400 dark:text-slate-500">
                      Páginas visitadas
                    </dt>
                    <dd className="font-mono text-slate-800 dark:text-slate-200">
                      {inspectedVisitor.pagesVisited.join(', ')}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-400 dark:text-slate-500">
                      Último botão clicado
                    </dt>
                    <dd className="text-slate-800 dark:text-slate-200 truncate">
                      {inspectedVisitor.lastButtonClicked || '—'}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[11px] text-slate-400 dark:text-slate-500">
                      Origem / Referrer / UTM
                    </dt>
                    <dd className="font-mono text-[11px] text-slate-700 dark:text-slate-300 break-all">
                      {inspectedVisitor.referrer || 'Direto'}
                      {inspectedVisitor.utmSource
                        ? ` · utm=${inspectedVisitor.utmSource}/${inspectedVisitor.utmMedium || '-'}/${inspectedVisitor.utmCampaign || '-'}`
                        : ''}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
                <p className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                  <MapPin className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  Localização &amp; Idioma
                </p>
                <p className="text-slate-700 dark:text-slate-300">
                  {inspectedVisitor.location.city}, {inspectedVisitor.location.region} ·{' '}
                  {inspectedVisitor.location.country}
                </p>
                <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  Fuso: {inspectedVisitor.location.timezone} · Idioma:{' '}
                  {inspectedVisitor.location.language} · IP: {inspectedVisitor.location.ipMasked}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
                <p className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                  <Cpu className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  Sistema &amp; Hardware
                </p>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-slate-600 dark:text-slate-400">
                  <div>
                    <dt className="text-[11px] text-slate-400 dark:text-slate-500">
                      SO / Navegador
                    </dt>
                    <dd className="text-slate-800 dark:text-slate-200">
                      {inspectedVisitor.system.os} · {inspectedVisitor.system.browser}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-400 dark:text-slate-500">
                      Dispositivo / Plataforma
                    </dt>
                    <dd className="font-mono text-slate-800 dark:text-slate-200">
                      {inspectedVisitor.system.deviceType} ({inspectedVisitor.system.platform || '—'})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-400 dark:text-slate-500">
                      CPU / Memória RAM
                    </dt>
                    <dd className="font-mono text-slate-800 dark:text-slate-200">
                      {inspectedVisitor.hardware.cpuCores ?? '—'} núcleos ·{' '}
                      {inspectedVisitor.hardware.deviceMemoryGB ?? '—'} GB RAM
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-400 dark:text-slate-500">
                      Tela / Viewport / DPR
                    </dt>
                    <dd className="font-mono text-slate-800 dark:text-slate-200">
                      {inspectedVisitor.hardware.screenWidth}×{inspectedVisitor.hardware.screenHeight}{' '}
                      ({inspectedVisitor.hardware.viewportWidth}×
                      {inspectedVisitor.hardware.viewportHeight} · {inspectedVisitor.hardware.pixelRatio}x)
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-400 dark:text-slate-500">
                      Toque &amp; Rede
                    </dt>
                    <dd className="font-mono text-slate-800 dark:text-slate-200">
                      {inspectedVisitor.hardware.touchPoints} pts ·{' '}
                      {inspectedVisitor.hardware.connectionType}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-400 dark:text-slate-500">
                      GPU / Renderizador
                    </dt>
                    <dd
                      className="font-mono text-[11px] text-slate-800 dark:text-slate-200 truncate"
                      title={inspectedVisitor.hardware.gpuRenderer}
                    >
                      {inspectedVisitor.hardware.gpuRenderer || '—'}
                    </dd>
                  </div>
                </dl>
                <p className="font-mono text-[10px] text-slate-400 dark:text-slate-500 break-all pt-1">
                  UA: {inspectedVisitor.system.userAgent}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
                <p className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  Cookies &amp; Armazenamento Local (LGPD)
                </p>
                <div className="grid grid-cols-2 gap-2 font-mono text-[11px] text-slate-700 dark:text-slate-300">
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
                  <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 break-all">
                    Nomes (higienizados): {inspectedVisitor.cookies.cookieNames.join(', ')}
                  </p>
                )}
              </div>
            </>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
              Selecione um visitante na tabela para ver os detalhes completos.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
