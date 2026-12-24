import { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCheck,
  Eye,
  Globe2,
  MapPin,
  PanelRightClose,
  PanelRightOpen,
  Radio,
  Sparkles,
  UserPlus,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { GeoJsonObject, Geometry } from 'geojson';
import countriesAtlas from 'world-atlas/countries-110m.json';
import {
  formatGeoLabel,
  resolveGeoFallbackFromContext,
  type InstallationLiveEvent,
  type TrialLicensePublicRecord,
} from '../../shared/trialLicense';
import type {
  SiteVisitorLiveEvent,
  SiteVisitorRecord,
} from '../../shared/siteAnalytics';

export type UnifiedLiveAlert =
  | { kind: 'installer'; id: string; at: string; summary: string; targetId: string; isSignup?: false; countryCode?: string }
  | { kind: 'visitor'; id: string; at: string; summary: string; targetId: string; isSignup?: boolean; countryCode?: string };

interface AdminInstallationMapProps {
  records: TrialLicensePublicRecord[];
  visitors?: SiteVisitorRecord[];
  pingingIds: Record<string, number>;
  recentAlerts: Array<InstallationLiveEvent | UnifiedLiveAlert>;
  unreadCount: number;
  streamConnected: boolean;
  soundEnabled: boolean;
  notificationsPermission: NotificationPermission | 'unsupported';
  defaultLayer?: 'all' | 'installers' | 'visitors' | 'signup';
  defaultSidebarOpen?: boolean;
  title?: string;
  onToggleSound: () => void;
  onRequestNotifications: () => void;
  onClearUnread: () => void;
  onOpenRecord?: (id: string) => void;
  onOpenVisitor?: (visitorId: string) => void;
}

type MapScope = 'brazil' | 'world';
type LayerFilter = 'all' | 'installers' | 'visitors' | 'signup';

const MAP_W = 900;
const MAP_H = 420;
const BRAZIL_NUMERIC_ID = '076';

const BRAZIL_CAPITALS: ReadonlyArray<{ label: string; lat: number; lng: number }> = [
  { label: 'SP', lat: -23.5505, lng: -46.6333 },
  { label: 'RJ', lat: -22.9068, lng: -43.1729 },
  { label: 'DF', lat: -15.7939, lng: -47.8828 },
  { label: 'BH', lat: -19.9167, lng: -43.9345 },
  { label: 'PR', lat: -25.4284, lng: -49.2733 },
  { label: 'RS', lat: -30.0346, lng: -51.2177 },
  { label: 'BA', lat: -12.9714, lng: -38.5014 },
  { label: 'PE', lat: -8.0476, lng: -34.877 },
  { label: 'CE', lat: -3.7319, lng: -38.5267 },
  { label: 'AM', lat: -3.119, lng: -60.0217 },
  { label: 'PA', lat: -1.4558, lng: -48.4902 },
];

function projectPoint(lat: number, lng: number, scope: MapScope): [number, number] {
  if (scope === 'brazil') {
    const pxPerDeg = 9.4;
    const x = MAP_W / 2 + (lng - -54) * pxPerDeg;
    const y = MAP_H / 2 - (lat - -14.2) * pxPerDeg;
    return [x, y];
  }
  const x = ((lng + 180) / 360) * MAP_W;
  const clampedLat = Math.max(-58, Math.min(82, lat));
  const y = ((82 - clampedLat) / 140) * MAP_H;
  return [x, y];
}

function ringToPath(ring: number[][], scope: MapScope): string {
  if (ring.length < 2) return '';
  const parts: string[] = [];
  let prevX = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const [lng, lat] = ring[i];
    const [x, y] = projectPoint(lat, lng, scope);
    if (i === 0 || (scope === 'world' && Math.abs(x - prevX) > MAP_W * 0.5)) {
      parts.push(`M${x.toFixed(1)},${y.toFixed(1)}`);
    } else {
      parts.push(`L${x.toFixed(1)},${y.toFixed(1)}`);
    }
    prevX = x;
  }
  parts.push('Z');
  return parts.join('');
}

function geometryToPath(geom: Geometry | null | undefined, scope: MapScope): string {
  if (!geom) return '';
  if (geom.type === 'Polygon') {
    return geom.coordinates.map((ring) => ringToPath(ring, scope)).join('');
  }
  if (geom.type === 'MultiPolygon') {
    return geom.coordinates
      .map((poly) => poly.map((ring) => ringToPath(ring, scope)).join(''))
      .join('');
  }
  return '';
}

interface CountryShape {
  id: string;
  d: string;
  isBrazil: boolean;
}

const WORLD_FEATURES = (() => {
  const topo = countriesAtlas as unknown as Topology<{ countries: GeometryCollection }>;
  const fc = feature(topo, topo.objects.countries) as unknown as {
    features: Array<{ id?: string | number; geometry: Geometry }>;
  };
  return fc.features;
})();

function installerStatusColor(health: TrialLicensePublicRecord['healthStatus']) {
  switch (health) {
    case 'online':
      return { fill: '#10b981', ring: '#34d399', label: 'Online', badgeCls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' };
    case 'idle':
      return { fill: '#0ea5e9', ring: '#38bdf8', label: 'Ociosa', badgeCls: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300' };
    case 'offline':
      return { fill: '#64748b', ring: '#94a3b8', label: 'Offline', badgeCls: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300' };
    case 'expired':
      return { fill: '#f59e0b', ring: '#fbbf24', label: 'Expirada', badgeCls: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' };
    case 'revoked':
      return { fill: '#ef4444', ring: '#f87171', label: 'Revogada', badgeCls: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' };
  }
}

function getVisitorCoords(v: SiteVisitorRecord): { lat: number; lng: number; countryCode: string; label: string } | null {
  if (Number.isFinite(v.location.lat) && Number.isFinite(v.location.lng)) {
    const cityReg = [v.location.city, v.location.region].filter((s) => s && s !== '—').join('/');
    return {
      lat: v.location.lat!,
      lng: v.location.lng!,
      countryCode: v.location.countryCode || (v.location.country === 'Brasil' ? 'BR' : ''),
      label: cityReg || v.location.country || 'Localização via IP',
    };
  }
  const cityHint = [v.location.city, v.location.region].filter((s) => s && s !== '—').join(' ');
  const fb = resolveGeoFallbackFromContext(cityHint, v.location.timezone);
  if (!fb) return null;
  return {
    lat: fb.lat,
    lng: fb.lng,
    countryCode: fb.countryCode,
    label: formatGeoLabel(fb),
  };
}

function isVisitorOnline(v: SiteVisitorRecord): boolean {
  const ms = Date.parse(v.lastSeenAt);
  if (!Number.isFinite(ms)) return false;
  return Date.now() - ms <= 5 * 60 * 1000;
}

function normalizeAlert(a: InstallationLiveEvent | UnifiedLiveAlert): UnifiedLiveAlert {
  if ('kind' in a) return a;
  return {
    kind: 'installer',
    id: a.eventId,
    at: a.at,
    summary: a.summary,
    targetId: a.record.id,
    countryCode: a.record.geo?.countryCode,
  };
}

export function visitorEventToAlert(ev: SiteVisitorLiveEvent): UnifiedLiveAlert {
  return {
    kind: 'visitor',
    id: ev.eventId,
    at: ev.at,
    summary: ev.summary,
    targetId: ev.visitor.visitorId,
    isSignup: ev.type === 'signup_progress',
    countryCode: ev.visitor.location.countryCode,
  };
}

export function AdminInstallationMap({
  records,
  visitors = [],
  pingingIds,
  recentAlerts,
  unreadCount,
  streamConnected,
  soundEnabled,
  notificationsPermission,
  defaultLayer = 'all',
  defaultSidebarOpen = true,
  title = 'Mapa ao Vivo — Instalações & Visitantes',
  onToggleSound,
  onRequestNotifications,
  onClearUnread,
  onOpenRecord,
  onOpenVisitor,
}: AdminInstallationMapProps) {
  const [scope, setScope] = useState<MapScope>('brazil');
  const [layer, setLayer] = useState<LayerFilter>(defaultLayer);
  const [sidebarOpen, setSidebarOpen] = useState(defaultSidebarOpen);
  const [focusedPin, setFocusedPin] = useState<{ kind: 'installer' | 'visitor'; id: string } | null>(null);
  const [alertsOpen, setAlertsOpen] = useState(false);

  const normalizedAlerts = useMemo(() => recentAlerts.map(normalizeAlert), [recentAlerts]);

  const countryPaths = useMemo<CountryShape[]>(() => {
    return WORLD_FEATURES.map((f, idx) => {
      const id = String(f.id ?? idx).padStart(3, '0');
      const d = geometryToPath(f.geometry as unknown as GeoJsonObject & Geometry, scope);
      return { id, d, isBrazil: id === BRAZIL_NUMERIC_ID };
    }).filter((c) => Boolean(c.d));
  }, [scope]);

  type ProjectedPin = {
    key: string;
    kind: 'installer' | 'visitor';
    id: string;
    x: number;
    y: number;
    fill: string;
    ring: string;
    isOnline: boolean;
    isSignup: boolean;
    isPinging: boolean;
    pingTag: string;
    label: string;
  };

  const rawPins = useMemo(() => {
    const out: Array<Omit<ProjectedPin, 'x' | 'y'> & { lat: number; lng: number }> = [];

    if (layer === 'all' || layer === 'installers') {
      for (const rec of records) {
        if (!rec.geo || !Number.isFinite(rec.geo.lat) || !Number.isFinite(rec.geo.lng)) continue;
        const c = installerStatusColor(rec.healthStatus);
        out.push({
          key: `inst-${rec.id}`,
          kind: 'installer',
          id: rec.id,
          lat: rec.geo.lat,
          lng: rec.geo.lng,
          fill: c.fill,
          ring: c.ring,
          isOnline: rec.healthStatus === 'online',
          isSignup: false,
          isPinging: Boolean(pingingIds[rec.id]),
          pingTag: 'NOVA!',
          label: rec.contact.companyName || rec.machineLabel,
        });
      }
    }

    if (layer === 'all' || layer === 'visitors' || layer === 'signup') {
      for (const v of visitors) {
        const hasDraft = Boolean(v.signupDraft);
        if (layer === 'signup' && !hasDraft) continue;
        const coords = getVisitorCoords(v);
        if (!coords) continue;
        const online = isVisitorOnline(v);
        const fill = hasDraft ? '#f59e0b' : online ? '#10b981' : '#64748b';
        const ring = hasDraft ? '#fbbf24' : online ? '#34d399' : '#94a3b8';
        out.push({
          key: `vis-${v.visitorId}`,
          kind: 'visitor',
          id: v.visitorId,
          lat: coords.lat,
          lng: coords.lng,
          fill,
          ring,
          isOnline: online || hasDraft,
          isSignup: hasDraft,
          isPinging: Boolean(pingingIds[v.visitorId]),
          pingTag: hasDraft ? 'CADASTRO!' : 'VISITANTE!',
          label:
            v.signupDraft?.companyName ||
            v.signupDraft?.name ||
            v.user.displayName ||
            coords.label,
        });
      }
    }

    return out;
  }, [records, visitors, layer, pingingIds]);

  const visiblePins = useMemo<ProjectedPin[]>(() => {
    const coordCount = new Map<string, number>();
    return rawPins
      .map((item) => {
        const [baseX, baseY] = projectPoint(item.lat, item.lng, scope);
        const bucketKey = `${Math.round(baseX / 6)}_${Math.round(baseY / 6)}`;
        const dupIdx = coordCount.get(bucketKey) ?? 0;
        coordCount.set(bucketKey, dupIdx + 1);
        const angle = dupIdx * 2.1;
        const radius = dupIdx === 0 ? 0 : 10 + Math.floor(dupIdx / 4) * 7;
        const x = baseX + Math.cos(angle) * radius;
        const y = baseY + Math.sin(angle) * radius;
        return { ...item, x, y };
      })
      .filter((p) => p.x >= -20 && p.x <= MAP_W + 20 && p.y >= -20 && p.y <= MAP_H + 20);
  }, [rawPins, scope]);

  const focusedInstaller = useMemo(
    () =>
      focusedPin?.kind === 'installer'
        ? records.find((r) => r.id === focusedPin.id) ?? null
        : null,
    [records, focusedPin],
  );

  const focusedVisitor = useMemo(
    () =>
      focusedPin?.kind === 'visitor'
        ? visitors.find((v) => v.visitorId === focusedPin.id) ?? null
        : null,
    [visitors, focusedPin],
  );

  const stats = useMemo(() => {
    const onlineInstallers = records.filter((r) => r.healthStatus === 'online').length;
    const onlineVisitors = visitors.filter((v) => isVisitorOnline(v)).length;
    const activeSignups = visitors.filter((v) => Boolean(v.signupDraft)).sort((a, b) =>
      Date.parse(b.signupDraft?.updatedAt || '') - Date.parse(a.signupDraft?.updatedAt || ''),
    );
    const crmSyncedSignups = activeSignups.filter((v) => Boolean(v.signupDraft?.crmLeadId)).length;
    const deviceDesktop = visitors.filter((v) => v.system.deviceType === 'desktop').length;
    const deviceMobile = visitors.filter((v) => v.system.deviceType === 'mobile').length;
    const deviceTablet = visitors.filter((v) => v.system.deviceType === 'tablet').length;
    const pageCounts = new Map<string, number>();
    for (const v of visitors) {
      const p = v.lastPagePath || '/';
      pageCounts.set(p, (pageCounts.get(p) ?? 0) + 1);
    }
    const topPages = Array.from(pageCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    return {
      onlineInstallers,
      onlineVisitors,
      totalOnline: onlineInstallers + onlineVisitors,
      activeSignups,
      crmSyncedSignups,
      deviceDesktop,
      deviceMobile,
      deviceTablet,
      topPages,
    };
  }, [records, visitors]);

  return (
    <div
      data-testid="admin-installation-map"
      className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-950/60 overflow-hidden"
    >
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0">
            <Globe2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex flex-wrap items-center gap-2">
              {title}
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  streamConnected
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                    : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    streamConnected ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                  }`}
                />
                {streamConnected ? 'Ao vivo' : 'Auto-sync'}
              </span>
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {stats.totalOnline} online (verde) · {stats.activeSignups.length} em cadastro · {visiblePins.length} marcador(es) no mapa
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Layer Filter */}
          <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden text-[11px] font-semibold">
            {(
              [
                ['all', 'Todos'],
                ['installers', 'Instaladores'],
                ['visitors', 'Visitantes'],
                ['signup', 'Cadastro'],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setLayer(val)}
                className={`px-2 py-1 cursor-pointer transition-colors ${
                  layer === val
                    ? 'bg-slate-900 dark:bg-emerald-700 text-white'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {/* Scope Switch */}
          <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setScope('brazil')}
              className={`px-2 py-1 cursor-pointer transition-colors ${
                scope === 'brazil'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Brasil
            </button>
            <button
              type="button"
              onClick={() => setScope('world')}
              className={`px-2 py-1 cursor-pointer transition-colors ${
                scope === 'world'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Mundo
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleSound}
            title={soundEnabled ? 'Desativar som de ping' : 'Ativar som de ping'}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
              soundEnabled
                ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>

          {notificationsPermission !== 'unsupported' && (
            <button
              type="button"
              onClick={onRequestNotifications}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                notificationsPermission === 'granted'
                  ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {notificationsPermission === 'granted' ? (
                <Bell className="w-3.5 h-3.5" />
              ) : (
                <BellOff className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {notificationsPermission === 'granted' ? 'Alertas' : 'Ativar alertas'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setAlertsOpen((prev) => !prev);
              if (!alertsOpen && unreadCount > 0) onClearUnread();
            }}
            className="relative inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Radio className="w-3.5 h-3.5 text-emerald-600" />
            Pings
            {unreadCount > 0 && (
              <span className="ml-0.5 inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            data-testid="map-sidebar-toggle-btn"
            onClick={() => setSidebarOpen((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer"
          >
            {sidebarOpen ? (
              <PanelRightClose className="w-3.5 h-3.5" />
            ) : (
              <PanelRightOpen className="w-3.5 h-3.5" />
            )}
            <span className="hidden md:inline">Métricas</span>
          </button>
        </div>
      </div>

      {/* Collapsible recent pings strip */}
      {alertsOpen && (
        <div className="px-4 py-2.5 bg-emerald-50/50 dark:bg-emerald-950/20 border-b border-slate-200 dark:border-slate-800 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            <span>Últimas notificações em tempo real</span>
            {normalizedAlerts.length > 0 && (
              <button
                type="button"
                onClick={onClearUnread}
                className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                <CheckCheck className="w-3 h-3" />
                Marcar lidas
              </button>
            )}
          </div>
          {normalizedAlerts.length === 0 ? (
            <p className="text-[11px] text-slate-500">
              Aguardando novas instalações, visitantes ou preenchimentos de cadastro...
            </p>
          ) : (
            <ul className="space-y-1 max-h-32 overflow-y-auto">
              {normalizedAlerts.map((ev) => (
                <li
                  key={ev.id}
                  className="flex items-center justify-between gap-2 text-[11px] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded px-2.5 py-1.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setFocusedPin({ kind: ev.kind, id: ev.targetId });
                      if (ev.countryCode && ev.countryCode !== 'BR') {
                        setScope('world');
                      }
                    }}
                    className="text-left text-slate-800 dark:text-slate-200 hover:text-emerald-700 dark:hover:text-emerald-400 truncate cursor-pointer"
                  >
                    <span
                      className={`inline-block w-2 h-2 rounded-full mr-1.5 ${
                        ev.isSignup ? 'bg-amber-500' : 'bg-emerald-500'
                      }`}
                    />
                    {ev.summary}
                  </button>
                  <span className="text-[10px] text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                    {new Date(ev.at).toLocaleTimeString('pt-BR', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Map + Expandable Right Side Metrics Drawer */}
      <div className="flex flex-col lg:flex-row">
        {/* Vector Map Canvas */}
        <div className="relative flex-1 min-w-0 bg-[#e8f1f8] dark:bg-[#0b1623]">
          <svg
            viewBox={`0 0 ${MAP_W} ${MAP_H}`}
            className="w-full h-auto block select-none"
            role="img"
            aria-label="Mapa mundial e do Brasil com localização das instalações e visitantes"
          >
            <g className="stroke-slate-300/60 dark:stroke-slate-800/70" strokeWidth={0.6} strokeDasharray="3 4">
              {[0.2, 0.4, 0.6, 0.8].map((f) => (
                <line key={`h-${f}`} x1={0} y1={MAP_H * f} x2={MAP_W} y2={MAP_H * f} />
              ))}
              {[0.16, 0.33, 0.5, 0.66, 0.83].map((f) => (
                <line key={`v-${f}`} x1={MAP_W * f} y1={0} x2={MAP_W * f} y2={MAP_H} />
              ))}
            </g>

            <g>
              {countryPaths.map((c) => (
                <path
                  key={c.id}
                  d={c.d}
                  className={
                    c.isBrazil
                      ? 'fill-emerald-100/80 dark:fill-emerald-950/50 stroke-emerald-600/60 dark:stroke-emerald-500/50'
                      : 'fill-white/90 dark:fill-slate-800/85 stroke-slate-300/90 dark:stroke-slate-700/80'
                  }
                  strokeWidth={c.isBrazil ? 1.1 : 0.6}
                />
              ))}
            </g>

            {scope === 'brazil' && (
              <g className="pointer-events-none">
                {BRAZIL_CAPITALS.map((cap) => {
                  const [cx, cy] = projectPoint(cap.lat, cap.lng, 'brazil');
                  return (
                    <text
                      key={cap.label}
                      x={cx + 5}
                      y={cy + 3}
                      className="fill-slate-500/60 dark:fill-slate-400/50 text-[8px] font-medium"
                    >
                      {cap.label}
                    </text>
                  );
                })}
              </g>
            )}

            <g>
              {visiblePins.map((pin) => {
                const isFocused = focusedPin?.kind === pin.kind && focusedPin.id === pin.id;
                return (
                  <g
                    key={pin.key}
                    transform={`translate(${pin.x}, ${pin.y})`}
                    className="cursor-pointer"
                    onClick={() => setFocusedPin({ kind: pin.kind, id: pin.id })}
                    data-testid={`map-pin-${pin.key}`}
                  >
                    {(pin.isPinging || pin.isSignup) && (
                      <>
                        <circle r={10} fill="none" stroke={pin.fill} strokeWidth={2.5} opacity={0.9}>
                          <animate attributeName="r" from="6" to={pin.isPinging ? '34' : '24'} dur="1.4s" repeatCount="indefinite" />
                          <animate attributeName="opacity" from="0.95" to="0" dur="1.4s" repeatCount="indefinite" />
                        </circle>
                        <circle r={8} fill={pin.fill} opacity={0.3}>
                          <animate attributeName="r" from="6" to="20" dur="1.4s" begin="0.45s" repeatCount="indefinite" />
                          <animate attributeName="opacity" from="0.5" to="0" dur="1.4s" begin="0.45s" repeatCount="indefinite" />
                        </circle>
                      </>
                    )}

                    {pin.isOnline && !pin.isPinging && !pin.isSignup && (
                      <circle r={10} fill={pin.ring} opacity={0.35}>
                        <animate attributeName="r" from="6" to="17" dur="2.2s" repeatCount="indefinite" />
                        <animate attributeName="opacity" from="0.55" to="0" dur="2.2s" repeatCount="indefinite" />
                      </circle>
                    )}

                    {isFocused && (
                      <circle r={11} fill="none" stroke="#0f172a" className="dark:stroke-white" strokeWidth={2} />
                    )}

                    <circle
                      r={isFocused || pin.isPinging || pin.isSignup ? 6.5 : 5}
                      fill={pin.fill}
                      stroke="#ffffff"
                      strokeWidth={1.8}
                    />

                    {(pin.isPinging || pin.isSignup) && (
                      <g transform="translate(0, -14)">
                        <rect
                          x={pin.isSignup ? -34 : -26}
                          y={-12}
                          width={pin.isSignup ? 68 : 52}
                          height={15}
                          rx={4}
                          fill={pin.isSignup ? '#d97706' : '#059669'}
                        />
                        <text
                          x={0}
                          y={-2}
                          textAnchor="middle"
                          fill="#ffffff"
                          className="text-[7.5px] font-bold"
                        >
                          {pin.pingTag}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Legend */}
          <div className="absolute bottom-2.5 left-2.5 flex flex-wrap items-center gap-2.5 rounded-lg bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[10px] font-medium text-slate-700 dark:text-slate-300 backdrop-blur-sm">
            {[
              { label: 'Online', cls: 'bg-emerald-500' },
              { label: 'Em cadastro', cls: 'bg-amber-500' },
              { label: 'Ociosa', cls: 'bg-sky-500' },
              { label: 'Offline', cls: 'bg-slate-500' },
              { label: 'Revogada', cls: 'bg-red-500' },
            ].map((it) => (
              <span key={it.label} className="inline-flex items-center gap-1">
                <span className={`w-2 h-2 rounded-full ${it.cls}`} />
                {it.label}
              </span>
            ))}
          </div>

          {/* Focused Installer Card */}
          {focusedInstaller && (
            <div className="absolute top-3 right-3 w-72 max-w-[calc(100%-24px)] rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 shadow-xl p-3.5 space-y-2 backdrop-blur-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {focusedInstaller.contact.companyName || focusedInstaller.machineLabel}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3 h-3 text-emerald-600 shrink-0" />
                    {formatGeoLabel(focusedInstaller.geo, focusedInstaller.contact.cityState)}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Fechar detalhes do pino"
                  onClick={() => setFocusedPin(null)}
                  className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                <span className={`rounded px-1.5 py-0.5 ${installerStatusColor(focusedInstaller.healthStatus).badgeCls}`}>
                  {installerStatusColor(focusedInstaller.healthStatus).label}
                </span>
                <span className="rounded px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 capitalize">
                  {focusedInstaller.platform}
                </span>
                <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  <Wifi className="w-2.5 h-2.5 text-emerald-600" />
                  WA {focusedInstaller.telemetry.whatsappConnected ? 'ON' : 'OFF'}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                {focusedInstaller.telemetry.messagesCount} msg(s) · {focusedInstaller.telemetry.leadsCount} lead(s)
              </p>
              {onOpenRecord && (
                <button
                  type="button"
                  onClick={() => onOpenRecord(focusedInstaller.id)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold cursor-pointer"
                >
                  <Eye className="w-3 h-3" />
                  Abrir ficha completa
                </button>
              )}
            </div>
          )}

          {/* Focused Site Visitor / Signup Card */}
          {focusedVisitor && (
            <div className="absolute top-3 right-3 w-72 max-w-[calc(100%-24px)] rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 shadow-xl p-3.5 space-y-2 backdrop-blur-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {focusedVisitor.signupDraft?.companyName ||
                      focusedVisitor.signupDraft?.name ||
                      focusedVisitor.user.displayName ||
                      'Visitante do Site'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3 h-3 text-emerald-600 shrink-0" />
                    {[focusedVisitor.location.city, focusedVisitor.location.region]
                      .filter((s) => s && s !== '—')
                      .join('/') || focusedVisitor.location.country}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Fechar detalhes do visitante"
                  onClick={() => setFocusedPin(null)}
                  className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {focusedVisitor.signupDraft && (
                <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 p-2 space-y-1 text-[11px]">
                  <div className="flex items-center justify-between font-semibold text-amber-900 dark:text-amber-200">
                    <span className="inline-flex items-center gap-1">
                      <UserPlus className="w-3 h-3" />
                      {focusedVisitor.signupDraft.completed ? 'Tenant criado!' : 'Cadastro em andamento'}
                    </span>
                    <span className="tabular-nums">{focusedVisitor.signupDraft.progressPercent}%</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-amber-200/70 dark:bg-amber-900 overflow-hidden">
                    <div
                      className="h-full bg-amber-500 transition-all duration-300"
                      style={{ width: `${focusedVisitor.signupDraft.progressPercent}%` }}
                    />
                  </div>
                  {focusedVisitor.signupDraft.email && (
                    <p className="text-[10px] font-mono text-amber-900 dark:text-amber-200 truncate">
                      {focusedVisitor.signupDraft.email}
                    </p>
                  )}
                  {focusedVisitor.signupDraft.crmLeadId && (
                    <p className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                      Salvo automaticamente no CRM
                    </p>
                  )}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                <span className={`rounded px-1.5 py-0.5 ${isVisitorOnline(focusedVisitor) ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}>
                  {isVisitorOnline(focusedVisitor) ? 'Online agora' : 'Recente'}
                </span>
                <span className="rounded px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 capitalize">
                  {focusedVisitor.system.deviceType}
                </span>
                <span className="rounded px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800">
                  {focusedVisitor.lastPagePath}
                </span>
              </div>
              {onOpenVisitor && (
                <button
                  type="button"
                  onClick={() => onOpenVisitor(focusedVisitor.visitorId)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-slate-900 dark:bg-emerald-700 hover:bg-slate-800 dark:hover:bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                >
                  <Eye className="w-3 h-3" />
                  Ver ficha do visitante
                </button>
              )}
            </div>
          )}
        </div>

        {/* Expandable Right-Side Live Metrics Bar */}
        {sidebarOpen && (
          <aside
            data-testid="map-live-metrics-sidebar"
            className="w-full lg:w-72 shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-3.5 max-h-[460px] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h5 className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                Métricas ao Vivo
              </h5>
              <button
                type="button"
                aria-label="Recolher barra lateral de métricas"
                onClick={() => setSidebarOpen(false)}
                className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Compact Live KPIs */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-2">
                <p className="text-[10px] font-medium text-emerald-800 dark:text-emerald-300">Online agora</p>
                <p className="text-base font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {stats.totalOnline}
                </p>
              </div>
              <div className="rounded-lg border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-2">
                <p className="text-[10px] font-medium text-amber-800 dark:text-amber-300">Em cadastro</p>
                <p className="text-base font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                  {stats.activeSignups.length}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-2">
                <p className="text-[10px] font-medium text-slate-500">Visitantes</p>
                <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                  {visitors.length}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-2">
                <p className="text-[10px] font-medium text-slate-500">Salvos CRM</p>
                <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                  {stats.crmSyncedSignups}
                </p>
              </div>
            </div>

            {/* Active Tenant Signups Section */}
            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                Novos Tenants (tempo real)
              </p>
              {stats.activeSignups.length === 0 ? (
                <p className="text-[11px] text-slate-400 dark:text-slate-500 rounded-md border border-dashed border-slate-200 dark:border-slate-800 px-2.5 py-2">
                  Nenhum visitante preenchendo /cadastro agora.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {stats.activeSignups.slice(0, 5).map((v) => (
                    <li key={v.visitorId}>
                      <button
                        type="button"
                        onClick={() => setFocusedPin({ kind: 'visitor', id: v.visitorId })}
                        className="w-full text-left rounded-lg border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 hover:bg-amber-50 dark:hover:bg-amber-950/40 p-2 space-y-1 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                          <span className="truncate">
                            {v.signupDraft?.companyName || v.signupDraft?.name || 'Visitante'}
                          </span>
                          <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 tabular-nums shrink-0">
                            {v.signupDraft?.progressPercent ?? 0}%
                          </span>
                        </div>
                        <div className="w-full h-1 rounded-full bg-amber-200/70 dark:bg-amber-900 overflow-hidden">
                          <div
                            className="h-full bg-amber-500 transition-all duration-300"
                            style={{ width: `${v.signupDraft?.progressPercent ?? 0}%` }}
                          />
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {v.signupDraft?.email || v.signupDraft?.phone || v.location.city}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Devices Breakdown */}
            {visitors.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Dispositivos
                </p>
                <div className="grid grid-cols-3 gap-1.5 text-[10px] text-center">
                  <div className="rounded bg-slate-100 dark:bg-slate-800/80 py-1.5">
                    <span className="block font-bold text-slate-900 dark:text-white tabular-nums">
                      {stats.deviceDesktop}
                    </span>
                    <span className="text-slate-500">Desktop</span>
                  </div>
                  <div className="rounded bg-slate-100 dark:bg-slate-800/80 py-1.5">
                    <span className="block font-bold text-slate-900 dark:text-white tabular-nums">
                      {stats.deviceMobile}
                    </span>
                    <span className="text-slate-500">Mobile</span>
                  </div>
                  <div className="rounded bg-slate-100 dark:bg-slate-800/80 py-1.5">
                    <span className="block font-bold text-slate-900 dark:text-white tabular-nums">
                      {stats.deviceTablet}
                    </span>
                    <span className="text-slate-500">Tablet</span>
                  </div>
                </div>
              </div>
            )}

            {/* Top Pages */}
            {stats.topPages.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Páginas ativas
                </p>
                <ul className="space-y-1 text-[11px]">
                  {stats.topPages.map(([page, cnt]) => (
                    <li
                      key={page}
                      className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300"
                    >
                      <span className="truncate font-mono text-[10px]">{page}</span>
                      <span className="font-bold tabular-nums shrink-0">{cnt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
