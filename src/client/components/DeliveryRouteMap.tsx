import { useMemo } from 'react';
import {
  isValidLatLng,
  type DeliveryCourier,
  type DeliveryOrder,
  type DeliveryRoute,
  type GeoPoint,
} from '../../shared/deliveryRouting';

interface DeliveryRouteMapProps {
  storeName: string;
  storeLocation: GeoPoint;
  orders: readonly DeliveryOrder[];
  routes: readonly DeliveryRoute[];
  couriers: readonly DeliveryCourier[];
  maxDetourKm: number;
}

const ROUTE_COLORS = ['#10b981', '#0ea5e9', '#8b5cf6', '#f59e0b', '#ec4899', '#14b8a6'];

export function DeliveryRouteMap({
  storeName,
  storeLocation,
  orders,
  routes,
  couriers,
  maxDetourKm,
}: DeliveryRouteMapProps) {
  const width = 760;
  const height = 400;
  const pad = 42;

  const { project, activeRoutes, pendingReadyOrders, onlineCouriers } = useMemo(() => {
    const active = routes.filter((r) => r.status !== 'concluida');
    const pendingReady = orders.filter(
      (o) => (o.status === 'pronto' || o.status === 'preparando') && !o.assignedRouteId && isValidLatLng(o.lat, o.lng),
    );
    const tracked = couriers.filter((c) => c.appConnected && c.trackingActive && c.status !== 'offline');

    const pts: GeoPoint[] = [storeLocation];
    for (const o of pendingReady) pts.push({ lat: o.lat!, lng: o.lng! });
    for (const c of tracked) pts.push({ lat: c.lat, lng: c.lng });
    for (const rt of active) {
      for (const s of rt.stops) pts.push({ lat: s.lat, lng: s.lng });
    }

    const lats = pts.map((p) => p.lat);
    const lngs = pts.map((p) => p.lng);
    const minLat = Math.min(...lats) - 0.004;
    const maxLat = Math.max(...lats) + 0.004;
    const minLng = Math.min(...lngs) - 0.005;
    const maxLng = Math.max(...lngs) + 0.005;
    const latSpan = Math.max(0.008, maxLat - minLat);
    const lngSpan = Math.max(0.01, maxLng - minLng);

    const proj = (pt: GeoPoint) => {
      const x = pad + ((pt.lng - minLng) / lngSpan) * (width - pad * 2);
      const y = height - pad - ((pt.lat - minLat) / latSpan) * (height - pad * 2);
      return { x, y };
    };

    return {
      project: proj,
      activeRoutes: active,
      pendingReadyOrders: pendingReady,
      onlineCouriers: tracked,
    };
  }, [couriers, orders, routes, storeLocation]);

  const storeXY = project(storeLocation);

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#0d1520] overflow-hidden shadow-sm">
      <div className="px-4 py-2.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
        <div className="flex items-center gap-2 font-semibold text-white">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
          <span>Mapa Ao Vivo de Despacho — {storeName}</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Loja
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> Pronto (aguardando rota)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-400" /> Motoboy GPS
          </span>
          <span>Raio máx.: {maxDetourKm} km</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block select-none"
        role="img"
        aria-label="Mapa interativo de rotas de entrega e localização dos motoboys"
      >
        <defs>
          <pattern id="deliveryGrid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(148,163,184,0.08)" strokeWidth="1" />
          </pattern>
        </defs>

        <rect width={width} height={height} fill="#0b121b" />
        <rect width={width} height={height} fill="url(#deliveryGrid)" />

        {/* Subtle radius rings around store */}
        <circle cx={storeXY.x} cy={storeXY.y} r="85" fill="rgba(16,185,129,0.04)" stroke="rgba(16,185,129,0.16)" strokeDasharray="4 5" />
        <circle cx={storeXY.x} cy={storeXY.y} r="155" fill="none" stroke="rgba(148,163,184,0.12)" strokeDasharray="4 6" />

        {/* Active route polylines */}
        {activeRoutes.map((route, rIdx) => {
          const color = ROUTE_COLORS[rIdx % ROUTE_COLORS.length];
          const points = [storeXY, ...route.stops.map((s) => project({ lat: s.lat, lng: s.lng }))];
          const polyline = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
          return (
            <g key={route.id}>
              <polyline
                points={polyline}
                fill="none"
                stroke={color}
                strokeWidth={route.status === 'despachada' ? '3.5' : '2.5'}
                strokeDasharray={route.status === 'despachada' ? undefined : '7 5'}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity="0.9"
              />
              {route.stops.map((stop) => {
                const xy = project({ lat: stop.lat, lng: stop.lng });
                return (
                  <g key={stop.orderId}>
                    <circle cx={xy.x} cy={xy.y} r="12" fill={color} stroke="#0b121b" strokeWidth="2.5" />
                    <text
                      x={xy.x}
                      y={xy.y + 4}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="#04130d"
                    >
                      {stop.sequence}
                    </text>
                    <text
                      x={xy.x}
                      y={xy.y - 16}
                      textAnchor="middle"
                      fontSize="10"
                      fill="#f1f5f9"
                      fontWeight="700"
                      style={{ paintOrder: 'stroke' }}
                      stroke="#0b121b"
                      strokeWidth="4"
                      strokeLinejoin="round"
                    >
                      {stop.orderCode}
                    </text>
                  </g>
                );
              })}
            </g>
          );
        })}

        {/* Pending ready / preparing order pins */}
        {pendingReadyOrders.map((order) => {
          const xy = project({ lat: order.lat!, lng: order.lng! });
          const isReady = order.status === 'pronto';
          return (
            <g key={order.id}>
              <circle
                cx={xy.x}
                cy={xy.y}
                r={isReady ? '9' : '6.5'}
                fill={isReady ? '#f59e0b' : '#64748b'}
                stroke="#0b121b"
                strokeWidth="2"
              />
              <text
                x={xy.x}
                y={xy.y - 13}
                textAnchor="middle"
                fontSize="10"
                fill={isReady ? '#fde68a' : '#cbd5e1'}
                fontWeight="600"
                style={{ paintOrder: 'stroke' }}
                stroke="#0b121b"
                strokeWidth="4"
                strokeLinejoin="round"
              >
                {order.code}
              </text>
            </g>
          );
        })}

        {/* Tracked couriers */}
        {onlineCouriers.map((courier) => {
          const xy = project({ lat: courier.lat, lng: courier.lng });
          const label = `#${courier.queuePosition} ${courier.name.split(' ')[0]}`;
          const pillW = Math.max(54, label.length * 6.4 + 12);
          return (
            <g key={courier.id}>
              <circle cx={xy.x} cy={xy.y} r="14" fill="rgba(14,165,233,0.2)" />
              <circle cx={xy.x} cy={xy.y} r="7.5" fill={courier.status === 'em_rota' ? '#10b981' : '#38bdf8'} stroke="#0b121b" strokeWidth="2" />
              <rect
                x={xy.x - pillW / 2}
                y={xy.y - 29}
                width={pillW}
                height="16"
                rx="5"
                fill="rgba(11,18,27,0.92)"
                stroke="rgba(56,189,248,0.45)"
                strokeWidth="1"
              />
              <text x={xy.x} y={xy.y - 18} textAnchor="middle" fontSize="9.5" fill="#bae6fd" fontWeight="700">
                {label}
              </text>
            </g>
          );
        })}

        {/* Store hub */}
        <g>
          <rect
            x={storeXY.x - 13}
            y={storeXY.y - 13}
            width="26"
            height="26"
            rx="7"
            fill="#10b981"
            stroke="#ffffff"
            strokeWidth="2"
          />
          <text x={storeXY.x} y={storeXY.y + 4} textAnchor="middle" fontSize="11" fontWeight="800" fill="#04130d">
            L
          </text>
          <text
            x={storeXY.x}
            y={storeXY.y + 26}
            textAnchor="middle"
            fontSize="10"
            fontWeight="700"
            fill="#6ee7b7"
            style={{ paintOrder: 'stroke' }}
            stroke="#0b121b"
            strokeWidth="4"
            strokeLinejoin="round"
          >
            Loja
          </text>
        </g>
      </svg>
    </div>
  );
}
