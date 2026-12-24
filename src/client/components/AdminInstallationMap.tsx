import { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCheck,
  Eye,
  Globe2,
  MapPin,
  Radio,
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
  type InstallationLiveEvent,
  type TrialLicensePublicRecord,
} from '../../shared/trialLicense';

interface AdminInstallationMapProps {
  records: TrialLicensePublicRecord[];
  pingingIds: Record<string, number>;
  recentAlerts: InstallationLiveEvent[];
  unreadCount: number;
  streamConnected: boolean;
  soundEnabled: boolean;
  notificationsPermission: NotificationPermission | 'unsupported';
  onToggleSound: () => void;
  onRequestNotifications: () => void;
  onClearUnread: () => void;
  onOpenRecord: (id: string) => void;
}

type MapScope = 'brazil' | 'world';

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

function statusColor(health: TrialLicensePublicRecord['healthStatus']) {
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

export function AdminInstallationMap({
  records,
  pingingIds,
  recentAlerts,
  unreadCount,
  streamConnected,
  soundEnabled,
  notificationsPermission,
  onToggleSound,
  onRequestNotifications,
  onClearUnread,
  onOpenRecord,
}: AdminInstallationMapProps) {
  const [scope, setScope] = useState<MapScope>('brazil');
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [alertsOpen, setAlertsOpen] = useState(false);

  const countryPaths = useMemo<CountryShape[]>(() => {
    return WORLD_FEATURES.map((f, idx) => {
      const id = String(f.id ?? idx).padStart(3, '0');
      const d = geometryToPath(f.geometry as unknown as GeoJsonObject & Geometry, scope);
      return { id, d, isBrazil: id === BRAZIL_NUMERIC_ID };
    }).filter((c) => Boolean(c.d));
  }, [scope]);

  const locatedRecords = useMemo(
    () => records.filter((r) => r.geo && Number.isFinite(r.geo.lat) && Number.isFinite(r.geo.lng)),
    [records],
  );

  const projectedPins = useMemo(() => {
    const coordCount = new Map<string, number>();
    return locatedRecords.map((rec) => {
      const geo = rec.geo!;
      const [baseX, baseY] = projectPoint(geo.lat, geo.lng, scope);
      const bucketKey = `${Math.round(baseX / 6)}_${Math.round(baseY / 6)}`;
      const dupIdx = coordCount.get(bucketKey) ?? 0;
      coordCount.set(bucketKey, dupIdx + 1);
      const angle = dupIdx * 2.1;
      const radius = dupIdx === 0 ? 0 : 10 + Math.floor(dupIdx / 4) * 7;
      const x = baseX + Math.cos(angle) * radius;
      const y = baseY + Math.sin(angle) * radius;
      return { rec, x, y, geo };
    });
  }, [locatedRecords, scope]);

  const visiblePins = useMemo(
    () => projectedPins.filter((p) => p.x >= -20 && p.x <= MAP_W + 20 && p.y >= -20 && p.y <= MAP_H + 20),
    [projectedPins],
  );

  const focusedRecord = useMemo(
    () => records.find((r) => r.id === focusedId) ?? null,
    [records, focusedId],
  );

  const onlineCount = useMemo(
    () => records.filter((r) => r.healthStatus === 'online').length,
    [records],
  );

  return (
    <div
      data-testid="admin-installation-map"
      className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-950/60 overflow-hidden"
    >
      {/* Map Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0">
            <Globe2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              Mapa de Instalações em Tempo Real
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
              {onlineCount} online agora (verde) · {locatedRecords.length} de {records.length} com localização no mapa
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Scope Switch */}
          <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setScope('brazil')}
              className={`px-2.5 py-1 cursor-pointer transition-colors ${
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
              className={`px-2.5 py-1 cursor-pointer transition-colors ${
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
            Som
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
              {notificationsPermission === 'granted' ? 'Alertas ativos' : 'Ativar alertas'}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setAlertsOpen((prev) => !prev);
              if (!alertsOpen && unreadCount > 0) onClearUnread();
            }}
            className="relative inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Radio className="w-3.5 h-3.5 text-emerald-600" />
            Pings
            {unreadCount > 0 && (
              <span className="ml-0.5 inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                {unreadCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Collapsible recent pings strip */}
      {alertsOpen && (
        <div className="px-4 py-2.5 bg-emerald-50/50 dark:bg-emerald-950/20 border-b border-slate-200 dark:border-slate-800 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            <span>Últimas notificações de instalação / online</span>
            {recentAlerts.length > 0 && (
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
          {recentAlerts.length === 0 ? (
            <p className="text-[11px] text-slate-500">
              Aguardando novas instalações ou sinais online...
            </p>
          ) : (
            <ul className="space-y-1 max-h-32 overflow-y-auto">
              {recentAlerts.map((ev) => (
                <li
                  key={ev.eventId}
                  className="flex items-center justify-between gap-2 text-[11px] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded px-2.5 py-1.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setFocusedId(ev.record.id);
                      if (ev.record.geo && ev.record.geo.countryCode && ev.record.geo.countryCode !== 'BR') {
                        setScope('world');
                      }
                    }}
                    className="text-left text-slate-800 dark:text-slate-200 hover:text-emerald-700 dark:hover:text-emerald-400 truncate cursor-pointer"
                  >
                    <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 mr-1.5" />
                    {ev.summary}
                  </button>
                  <span className="text-[10px] text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                    {new Date(ev.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Vector Map Canvas */}
      <div className="relative w-full bg-[#e8f1f8] dark:bg-[#0b1623]">
        <svg
          viewBox={`0 0 ${MAP_W} ${MAP_H}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label="Mapa mundial e do Brasil com localização das instalações"
        >
          {/* Subtle graticule lines */}
          <g className="stroke-slate-300/60 dark:stroke-slate-800/70" strokeWidth={0.6} strokeDasharray="3 4">
            {[0.2, 0.4, 0.6, 0.8].map((f) => (
              <line key={`h-${f}`} x1={0} y1={MAP_H * f} x2={MAP_W} y2={MAP_H * f} />
            ))}
            {[0.16, 0.33, 0.5, 0.66, 0.83].map((f) => (
              <line key={`v-${f}`} x1={MAP_W * f} y1={0} x2={MAP_W * f} y2={MAP_H} />
            ))}
          </g>

          {/* Real country borders from world-atlas */}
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

          {/* Subtle Brazilian capital guides */}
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

          {/* Installation Pins */}
          <g>
            {visiblePins.map(({ rec, x, y }) => {
              const color = statusColor(rec.healthStatus);
              const isOnline = rec.healthStatus === 'online';
              const isPinging = Boolean(pingingIds[rec.id]);
              const isFocused = focusedId === rec.id;

              return (
                <g
                  key={rec.id}
                  transform={`translate(${x}, ${y})`}
                  className="cursor-pointer"
                  onClick={() => setFocusedId(rec.id)}
                  data-testid={`map-pin-${rec.id}`}
                >
                  {/* Dramatic ping ripple when newly installed / freshly online */}
                  {isPinging && (
                    <>
                      <circle r={10} fill="none" stroke="#10b981" strokeWidth={2.5} opacity={0.9}>
                        <animate attributeName="r" from="6" to="34" dur="1.4s" repeatCount="indefinite" />
                        <animate attributeName="opacity" from="0.95" to="0" dur="1.4s" repeatCount="indefinite" />
                      </circle>
                      <circle r={8} fill="#10b981" opacity={0.35}>
                        <animate attributeName="r" from="6" to="22" dur="1.4s" begin="0.4s" repeatCount="indefinite" />
                        <animate attributeName="opacity" from="0.5" to="0" dur="1.4s" begin="0.4s" repeatCount="indefinite" />
                      </circle>
                    </>
                  )}

                  {/* Always-on green pulse when online */}
                  {isOnline && !isPinging && (
                    <circle r={10} fill={color.ring} opacity={0.35}>
                      <animate attributeName="r" from="6" to="17" dur="2.2s" repeatCount="indefinite" />
                      <animate attributeName="opacity" from="0.55" to="0" dur="2.2s" repeatCount="indefinite" />
                    </circle>
                  )}

                  {/* Selection ring */}
                  {isFocused && (
                    <circle r={11} fill="none" stroke="#0f172a" className="dark:stroke-white" strokeWidth={2} />
                  )}

                  {/* Main marker dot */}
                  <circle
                    r={isFocused || isPinging ? 6.5 : 5.2}
                    fill={color.fill}
                    stroke="#ffffff"
                    strokeWidth={1.8}
                  />

                  {/* Live label on fresh ping */}
                  {isPinging && (
                    <g transform="translate(0, -14)">
                      <rect
                        x={-36}
                        y={-12}
                        width={72}
                        height={15}
                        rx={4}
                        fill="#059669"
                      />
                      <text
                        x={0}
                        y={-2}
                        textAnchor="middle"
                        fill="#ffffff"
                        className="text-[8px] font-bold"
                      >
                        NOVA!
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        {/* Legend bottom-left */}
        <div className="absolute bottom-2.5 left-2.5 flex flex-wrap items-center gap-2.5 rounded-lg bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[10px] font-medium text-slate-700 dark:text-slate-300 backdrop-blur-sm">
          {[
            { label: 'Online', cls: 'bg-emerald-500' },
            { label: 'Ociosa', cls: 'bg-sky-500' },
            { label: 'Offline', cls: 'bg-slate-500' },
            { label: 'Expirada', cls: 'bg-amber-500' },
            { label: 'Revogada', cls: 'bg-red-500' },
          ].map((it) => (
            <span key={it.label} className="inline-flex items-center gap-1">
              <span className={`w-2 h-2 rounded-full ${it.cls}`} />
              {it.label}
            </span>
          ))}
        </div>

        {/* Focused Pin Inspector Card */}
        {focusedRecord && (
          <div className="absolute top-3 right-3 w-72 max-w-[calc(100%-24px)] rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 shadow-xl p-3.5 space-y-2 backdrop-blur-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {focusedRecord.contact.companyName || focusedRecord.machineLabel}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3 h-3 text-emerald-600 shrink-0" />
                  {formatGeoLabel(focusedRecord.geo, focusedRecord.contact.cityState)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar detalhes do pino"
                onClick={() => setFocusedId(null)}
                className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
              <span className={`rounded px-1.5 py-0.5 ${statusColor(focusedRecord.healthStatus).badgeCls}`}>
                {statusColor(focusedRecord.healthStatus).label}
              </span>
              <span className="rounded px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 capitalize">
                {focusedRecord.platform}
              </span>
              <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                <Wifi className="w-2.5 h-2.5 text-emerald-600" />
                WA {focusedRecord.telemetry.whatsappConnected ? 'ON' : 'OFF'}
              </span>
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5 tabular-nums">
              <p className="font-mono text-[10px] text-slate-500">{focusedRecord.licenseKey}</p>
              <p>
                {focusedRecord.telemetry.messagesCount} msg(s) · {focusedRecord.telemetry.leadsCount} lead(s) · {focusedRecord.heartbeatCount} sinal(is)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenRecord(focusedRecord.id)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold cursor-pointer"
            >
              <Eye className="w-3 h-3" />
              Abrir ficha completa
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
