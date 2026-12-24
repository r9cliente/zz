export type DeliveryOrderStatus = 'preparando' | 'pronto' | 'em_rota' | 'entregue';
export type DeliveryCourierStatus = 'disponivel' | 'em_rota' | 'offline';
export type DeliveryRouteStatus = 'montada' | 'despachada' | 'concluida';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface DeliveryOrder {
  id: string;
  code: string;
  customerName: string;
  customerPhone: string;
  address: string;
  neighborhood: string;
  lat: number | null;
  lng: number | null;
  totalBRL: number;
  size: 'normal' | 'grande';
  status: DeliveryOrderStatus;
  createdAt: string;
  readyAt?: string;
  assignedRouteId?: string;
  deliveredAt?: string;
  notes?: string;
}

export interface DeliveryCourier {
  id: string;
  name: string;
  phone: string;
  vehicleLabel: string;
  appConnected: boolean;
  trackingActive: boolean;
  status: DeliveryCourierStatus;
  queuePosition: number;
  lat: number;
  lng: number;
  lastPingAt: string;
  activeRouteId?: string;
  completedToday: number;
}

export interface DeliveryRouteStop {
  orderId: string;
  orderCode: string;
  customerName: string;
  neighborhood: string;
  address: string;
  lat: number;
  lng: number;
  sequence: number;
  legDistanceKm: number;
}

export interface DeliveryRoute {
  id: string;
  code: string;
  status: DeliveryRouteStatus;
  stops: DeliveryRouteStop[];
  totalDistanceKm: number;
  estimatedMinutes: number;
  courierId?: string;
  courierName?: string;
  builtBy: 'auto' | 'manual';
  createdAt: string;
  dispatchedAt?: string;
  completedAt?: string;
}

export interface DeliveryRoutingRules {
  maxStopsPerRoute: number;
  maxDetourKm: number;
  maxTotalDistanceKm: number;
  maxReadyWaitMinutes: number;
  prioritizeOldestFirst: boolean;
  groupSameNeighborhood: boolean;
  keepLargeOrdersSolo: boolean;
  customInstructions: string[];
}

export interface DeliveryAutomationConfig {
  autoBuildRoutes: boolean;
  autoDispatchRoutes: boolean;
  requireOrderCoordinates: boolean;
  courierAppEnabled: boolean;
  courierQueueEnabled: boolean;
  courierTrackingEnabled: boolean;
  readyColumnEnabled: boolean;
  storeName: string;
  storeLocation: GeoPoint;
}

export interface DeliveryPreconditionItem {
  key: 'coordinates' | 'courierApp' | 'courierQueue' | 'readyColumn';
  label: string;
  description: string;
  ok: boolean;
  detail: string;
  requiredForBuild: boolean;
  requiredForDispatch: boolean;
}

export interface DeliveryPreconditionsStatus {
  items: DeliveryPreconditionItem[];
  canAutoBuild: boolean;
  canAutoDispatch: boolean;
  buildBlockers: string[];
  dispatchBlockers: string[];
}

export interface DeliveryRuleChatMessage {
  id: string;
  role: 'user' | 'agent';
  text: string;
  changesSummary?: string[];
  createdAt: string;
}

export interface DeliveryWorkspaceState {
  tenantId: string;
  config: DeliveryAutomationConfig;
  rules: DeliveryRoutingRules;
  orders: DeliveryOrder[];
  couriers: DeliveryCourier[];
  routes: DeliveryRoute[];
  ruleChat: DeliveryRuleChatMessage[];
  updatedAt: string;
}

export const DEFAULT_DELIVERY_RULES: DeliveryRoutingRules = {
  maxStopsPerRoute: 4,
  maxDetourKm: 4.0,
  maxTotalDistanceKm: 12.0,
  maxReadyWaitMinutes: 8,
  prioritizeOldestFirst: true,
  groupSameNeighborhood: true,
  keepLargeOrdersSolo: false,
  customInstructions: [],
};

export function isValidLatLng(lat: unknown, lng: unknown): lat is number & number {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const c =
    sinLat * sinLat +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      sinLng *
      sinLng;
  return Number((R * 2 * Math.atan2(Math.sqrt(c), Math.sqrt(1 - c))).toFixed(2));
}

export function clampRoutingRules(raw: Partial<DeliveryRoutingRules>, base = DEFAULT_DELIVERY_RULES): DeliveryRoutingRules {
  const num = (v: unknown, fallback: number, min: number, max: number, decimals = 1) => {
    const parsed = Number(v);
    if (!Number.isFinite(parsed)) return fallback;
    const clamped = Math.max(min, Math.min(max, parsed));
    return Number(clamped.toFixed(decimals));
  };

  return {
    maxStopsPerRoute: Math.round(num(raw.maxStopsPerRoute, base.maxStopsPerRoute, 1, 12, 0)),
    maxDetourKm: num(raw.maxDetourKm, base.maxDetourKm, 0.5, 50, 1),
    maxTotalDistanceKm: num(raw.maxTotalDistanceKm, base.maxTotalDistanceKm, 1, 120, 1),
    maxReadyWaitMinutes: Math.round(num(raw.maxReadyWaitMinutes, base.maxReadyWaitMinutes, 1, 90, 0)),
    prioritizeOldestFirst:
      typeof raw.prioritizeOldestFirst === 'boolean' ? raw.prioritizeOldestFirst : base.prioritizeOldestFirst,
    groupSameNeighborhood:
      typeof raw.groupSameNeighborhood === 'boolean' ? raw.groupSameNeighborhood : base.groupSameNeighborhood,
    keepLargeOrdersSolo:
      typeof raw.keepLargeOrdersSolo === 'boolean' ? raw.keepLargeOrdersSolo : base.keepLargeOrdersSolo,
    customInstructions: Array.isArray(raw.customInstructions)
      ? raw.customInstructions
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s) => s.trim().slice(0, 180))
          .slice(-8)
      : [...base.customInstructions],
  };
}

export function evaluateDeliveryPreconditions(
  config: DeliveryAutomationConfig,
  orders: readonly DeliveryOrder[],
  couriers: readonly DeliveryCourier[],
): DeliveryPreconditionsStatus {
  const activeOrders = orders.filter((o) => o.status === 'preparando' || o.status === 'pronto');
  const missingCoordsCount = activeOrders.filter((o) => !isValidLatLng(o.lat, o.lng)).length;
  const coordinatesOk = config.requireOrderCoordinates && missingCoordsCount === 0;

  const connectedAppCouriers = couriers.filter((c) => c.appConnected);
  const courierAppOk = config.courierAppEnabled && connectedAppCouriers.length > 0;

  const trackedQueueCouriers = couriers.filter(
    (c) => c.appConnected && c.trackingActive && c.status !== 'offline',
  );
  const courierQueueOk =
    config.courierQueueEnabled && config.courierTrackingEnabled && trackedQueueCouriers.length > 0;

  const readyColumnOk = config.readyColumnEnabled;

  const items: DeliveryPreconditionItem[] = [
    {
      key: 'coordinates',
      label: 'Coordenadas no mapa dos pedidos',
      description: 'Todo pedido ativo precisa ter ponto (latitude/longitude) marcado no mapa.',
      ok: coordinatesOk,
      detail: !config.requireOrderCoordinates
        ? 'Validação de coordenadas desativada.'
        : missingCoordsCount === 0
          ? `${activeOrders.length} pedido(s) ativos com pino válido no mapa.`
          : `${missingCoordsCount} pedido(s) sem coordenadas no mapa.`,
      requiredForBuild: true,
      requiredForDispatch: true,
    },
    {
      key: 'readyColumn',
      label: 'Coluna "Pronto" ativada na loja',
      description: 'Define o momento exato em que o pedido fica pronto para entrar na rota.',
      ok: readyColumnOk,
      detail: readyColumnOk
        ? 'Coluna Pronto ativa e monitorando tempo de espera.'
        : 'Ative a coluna Pronto no fluxo da loja.',
      requiredForBuild: true,
      requiredForDispatch: true,
    },
    {
      key: 'courierApp',
      label: 'App do Motoboy ativo',
      description: 'Os motoboys precisam estar conectados pelo App do Motoboy.',
      ok: courierAppOk,
      detail: !config.courierAppEnabled
        ? 'Integração com App do Motoboy desativada.'
        : connectedAppCouriers.length > 0
          ? `${connectedAppCouriers.length} motoboy(s) usando o app.`
          : 'Nenhum motoboy conectado no app.',
      requiredForBuild: false,
      requiredForDispatch: true,
    },
    {
      key: 'courierQueue',
      label: 'Fila de motoboys + rastreio ao vivo',
      description: 'O sistema usa a fila e a localização em tempo real para escolher quem leva cada rota.',
      ok: courierQueueOk,
      detail: !config.courierQueueEnabled
        ? 'Fila de motoboys desativada.'
        : !config.courierTrackingEnabled
          ? 'Rastreamento ao vivo desativado.'
          : trackedQueueCouriers.length > 0
            ? `${trackedQueueCouriers.length} motoboy(s) rastreados na fila.`
            : 'Nenhum motoboy online com GPS ativo.',
      requiredForBuild: false,
      requiredForDispatch: true,
    },
  ];

  const buildBlockers = items.filter((i) => i.requiredForBuild && !i.ok).map((i) => i.label);
  const dispatchBlockers = items.filter((i) => i.requiredForDispatch && !i.ok).map((i) => i.label);

  return {
    items,
    canAutoBuild: buildBlockers.length === 0,
    canAutoDispatch: dispatchBlockers.length === 0,
    buildBlockers,
    dispatchBlockers,
  };
}

export function findNextAvailableCourier(couriers: readonly DeliveryCourier[]): DeliveryCourier | null {
  const eligible = couriers
    .filter((c) => c.appConnected && c.trackingActive && c.status === 'disponivel')
    .sort((a, b) => a.queuePosition - b.queuePosition);
  return eligible[0] || null;
}

export function buildOptimizedRoutes(
  storeLocation: GeoPoint,
  readyOrders: readonly DeliveryOrder[],
  rules: DeliveryRoutingRules,
  routeSeqStart = 1,
  builtBy: 'auto' | 'manual' = 'auto',
): { routes: DeliveryRoute[]; unassignedOrderIds: string[] } {
  const eligible = readyOrders.filter(
    (o) => o.status === 'pronto' && !o.assignedRouteId && isValidLatLng(o.lat, o.lng),
  );
  const unassignedOrderIds = readyOrders
    .filter((o) => o.status === 'pronto' && !o.assignedRouteId && !isValidLatLng(o.lat, o.lng))
    .map((o) => o.id);

  if (eligible.length === 0) {
    return { routes: [], unassignedOrderIds };
  }

  const remaining = [...eligible].sort((a, b) => {
    if (rules.prioritizeOldestFirst) {
      const ta = Date.parse(a.readyAt || a.createdAt);
      const tb = Date.parse(b.readyAt || b.createdAt);
      return ta - tb;
    }
    const da = haversineKm(storeLocation, { lat: a.lat!, lng: a.lng! });
    const db = haversineKm(storeLocation, { lat: b.lat!, lng: b.lng! });
    return da - db;
  });

  const routes: DeliveryRoute[] = [];
  let seq = routeSeqStart;
  const nowIso = new Date().toISOString();

  while (remaining.length > 0) {
    const seed = remaining.shift()!;
    const group: DeliveryOrder[] = [seed];
    let currentPoint: GeoPoint = { lat: seed.lat!, lng: seed.lng! };
    let runningDist = haversineKm(storeLocation, currentPoint);

    const canAddMore = !(rules.keepLargeOrdersSolo && seed.size === 'grande');

    if (canAddMore) {
      while (group.length < rules.maxStopsPerRoute && remaining.length > 0) {
        let bestIdx = -1;
        let bestScore = Number.POSITIVE_INFINITY;

        for (let i = 0; i < remaining.length; i++) {
          const cand = remaining[i];
          if (rules.keepLargeOrdersSolo && cand.size === 'grande') continue;
          const candPt = { lat: cand.lat!, lng: cand.lng! };
          const hopDist = haversineKm(currentPoint, candPt);
          if (hopDist > rules.maxDetourKm) continue;
          if (runningDist + hopDist > rules.maxTotalDistanceKm) continue;

          const sameHoodBonus =
            rules.groupSameNeighborhood &&
            cand.neighborhood.toLowerCase() === seed.neighborhood.toLowerCase()
              ? -1.2
              : 0;
          const score = hopDist + sameHoodBonus;
          if (score < bestScore) {
            bestScore = score;
            bestIdx = i;
          }
        }

        if (bestIdx === -1) break;
        const [picked] = remaining.splice(bestIdx, 1);
        const hop = haversineKm(currentPoint, { lat: picked.lat!, lng: picked.lng! });
        runningDist = Number((runningDist + hop).toFixed(2));
        currentPoint = { lat: picked.lat!, lng: picked.lng! };
        group.push(picked);
      }
    }

    // Build stop sequence with leg distances from store
    let prevPt = storeLocation;
    let totalDistanceKm = 0;
    const stops: DeliveryRouteStop[] = group.map((order, idx) => {
      const pt = { lat: order.lat!, lng: order.lng! };
      const leg = haversineKm(prevPt, pt);
      totalDistanceKm = Number((totalDistanceKm + leg).toFixed(2));
      prevPt = pt;
      return {
        orderId: order.id,
        orderCode: order.code,
        customerName: order.customerName,
        neighborhood: order.neighborhood,
        address: order.address,
        lat: order.lat!,
        lng: order.lng!,
        sequence: idx + 1,
        legDistanceKm: leg,
      };
    });

    const estimatedMinutes = Math.max(8, Math.round(totalDistanceKm * 3.8 + stops.length * 4));
    routes.push({
      id: `rt_${Date.now().toString(36)}_${seq}_${Math.random().toString(36).slice(2, 5)}`,
      code: `R-${String(seq).padStart(3, '0')}`,
      status: 'montada',
      stops,
      totalDistanceKm,
      estimatedMinutes,
      builtBy,
      createdAt: nowIso,
    });
    seq += 1;
  }

  return { routes, unassignedOrderIds };
}

const PT_NUMBER_WORDS: Record<string, number> = {
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  tres: 3,
  três: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
  dez: 10,
  onze: 11,
  doze: 12,
};

function extractNumberFromSegment(text: string): number | null {
  const digitMatch = text.match(/(\d+(?:[.,]\d+)?)/);
  if (digitMatch) {
    return Number(digitMatch[1].replace(',', '.'));
  }
  const words = text.toLowerCase().split(/[^a-zà-ú]+/);
  for (const w of words) {
    if (w in PT_NUMBER_WORDS) return PT_NUMBER_WORDS[w];
  }
  return null;
}

export function parseNaturalLanguageRuleChange(
  userText: string,
  current: DeliveryRoutingRules,
): {
  nextRules: DeliveryRoutingRules;
  changes: string[];
  reply: string;
} {
  const normalized = userText
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  if (
    /padrao|resetar|restaurar|redefinir|original/.test(normalized) &&
    /volta|retorn|reset|restaur|redefin|usar|deix/.test(normalized)
  ) {
    return {
      nextRules: { ...DEFAULT_DELIVERY_RULES, customInstructions: [] },
      changes: ['Regras restauradas para o padrão (até 4 paradas por rota, raio 4 km, espera 8 min).'],
      reply:
        'Pronto! Restaurei as regras padrão de roteirização: até **4 paradas por rota**, raio máximo de **4 km** entre paradas e espera de **8 min** na coluna Pronto.',
    };
  }

  let next: DeliveryRoutingRules = {
    ...current,
    customInstructions: [...current.customInstructions],
  };
  const changes: string[] = [];

  // 1. Max stops / orders per route
  if (/parada|pedido|entrega|ponto/.test(normalized) && /rota|viagem|motoboy|corrida|cada|por|max|ate|mais/.test(normalized)) {
    const val = extractNumberFromSegment(normalized);
    if (val !== null) {
      const target = Math.max(1, Math.min(12, Math.round(val)));
      const adjusted =
        /mais de\s+\d+/.test(normalized) && !/ate|no max|maximo/.test(normalized)
          ? Math.min(12, target + 1)
          : target;
      if (adjusted !== next.maxStopsPerRoute) {
        changes.push(`Paradas por rota: ${next.maxStopsPerRoute} → ${adjusted}`);
        next.maxStopsPerRoute = adjusted;
      }
    }
  }

  // 2. Max total distance
  const totalDistMatch = normalized.match(/(?:total|rota inteira|distancia total|percurso)[^0-9]{0,20}(\d+(?:[.,]\d+)?)\s*(?:km)?/);
  if (totalDistMatch) {
    const km = Number(totalDistMatch[1].replace(',', '.'));
    if (Number.isFinite(km)) {
      const clamped = Math.max(1, Math.min(120, Number(km.toFixed(1))));
      if (clamped !== next.maxTotalDistanceKm) {
        changes.push(`Distância máxima da rota: ${next.maxTotalDistanceKm} km → ${clamped} km`);
        next.maxTotalDistanceKm = clamped;
      }
    }
  }

  // 3. Max radius / detour between stops
  const radiusMatch = normalized.match(/(?:raio|desvio|entre paradas|distancia entre)[^0-9]{0,20}(\d+(?:[.,]\d+)?)\s*(?:km)?/);
  if (radiusMatch) {
    const km = Number(radiusMatch[1].replace(',', '.'));
    if (Number.isFinite(km)) {
      const clamped = Math.max(0.5, Math.min(50, Number(km.toFixed(1))));
      if (clamped !== next.maxDetourKm) {
        changes.push(`Raio entre paradas: ${next.maxDetourKm} km → ${clamped} km`);
        next.maxDetourKm = clamped;
      }
    }
  }

  // 4. Ready wait time (minutes)
  const waitMatch = normalized.match(/(?:espera|aguard|pronto|tempo)[^0-9]{0,20}(\d+)\s*(?:min|m\b)?/);
  if (waitMatch) {
    const mins = Math.max(1, Math.min(90, Math.round(Number(waitMatch[1]))));
    if (mins !== next.maxReadyWaitMinutes) {
      changes.push(`Espera máx. na coluna Pronto: ${next.maxReadyWaitMinutes} min → ${mins} min`);
      next.maxReadyWaitMinutes = mins;
    }
  }

  // 5. Boolean preferences
  if (/separ.*grand|grand.*sozinh|grand.*separad|caixa grand.*unico/.test(normalized)) {
    const turnOff = /nao\s+separ|desativ|junt/.test(normalized);
    if (next.keepLargeOrdersSolo !== !turnOff) {
      next.keepLargeOrdersSolo = !turnOff;
      changes.push(
        next.keepLargeOrdersSolo
          ? 'Pedidos grandes: ativado envio individual (1 por rota)'
          : 'Pedidos grandes: permitido agrupar normalmente',
      );
    }
  }

  if (/bairro|regiao|mesmo lado/.test(normalized)) {
    const turnOff = /nao\s+agrup|sem\s+agrup|desativ|ignor/.test(normalized);
    if (next.groupSameNeighborhood !== !turnOff) {
      next.groupSameNeighborhood = !turnOff;
      changes.push(
        next.groupSameNeighborhood
          ? 'Agrupamento por bairro: ativado'
          : 'Agrupamento por bairro: desativado',
      );
    }
  }

  if (/antig|urgente|ordem de chegada|mais velho|primeiro que ficou/.test(normalized)) {
    const turnOff = /nao\s+prioriz|desativ|mais perto/.test(normalized);
    if (next.prioritizeOldestFirst !== !turnOff) {
      next.prioritizeOldestFirst = !turnOff;
      changes.push(
        next.prioritizeOldestFirst
          ? 'Prioridade: pedidos mais antigos no Pronto primeiro'
          : 'Prioridade: pedidos mais próximos da loja primeiro',
      );
    }
  }

  if (changes.length === 0) {
    const note = userText.trim().slice(0, 180);
    if (note) {
      next.customInstructions = [...next.customInstructions.slice(-7), note];
      changes.push(`Diretriz personalizada registrada: "${note}"`);
    }
    return {
      nextRules: next,
      changes,
      reply:
        'Registrei sua diretriz personalizada nas regras da loja! Para ajustes numéricos imediatos, você pode dizer por exemplo: "quero até 5 pedidos por rota", "raio de 6 km entre paradas", "espera máxima de 10 minutos" ou "separar pedidos grandes".',
    };
  }

  return {
    nextRules: next,
    changes,
    reply: `Regras atualizadas com sucesso! Apliquei:\n${changes.map((c) => `• ${c}`).join('\n')}\nA partir de agora o algoritmo de roteirização já respeita essa configuração.`,
  };
}

export function createSeedDeliveryState(tenantId: string, nowIso = new Date().toISOString()): DeliveryWorkspaceState {
  const nowMs = Date.now();
  const storeLocation: GeoPoint = { lat: -23.5614, lng: -46.6559 }; // Av. Paulista, SP

  return {
    tenantId,
    config: {
      autoBuildRoutes: false,
      autoDispatchRoutes: false,
      requireOrderCoordinates: true,
      courierAppEnabled: true,
      courierQueueEnabled: true,
      courierTrackingEnabled: true,
      readyColumnEnabled: true,
      storeName: 'Matriz Paulista',
      storeLocation,
    },
    rules: { ...DEFAULT_DELIVERY_RULES },
    orders: [
      {
        id: 'ord_seed_1',
        code: '#1041',
        customerName: 'Ana Clara Souza',
        customerPhone: '(11) 99123-4401',
        address: 'Rua Augusta, 1920',
        neighborhood: 'Cerqueira César',
        lat: -23.5582,
        lng: -46.6615,
        totalBRL: 89.9,
        size: 'normal',
        status: 'pronto',
        createdAt: new Date(nowMs - 22 * 60_000).toISOString(),
        readyAt: new Date(nowMs - 7 * 60_000).toISOString(),
      },
      {
        id: 'ord_seed_2',
        code: '#1042',
        customerName: 'Bruno Almeida',
        customerPhone: '(11) 98422-1190',
        address: 'Alameda Lorena, 1140',
        neighborhood: 'Cerqueira César',
        lat: -23.5648,
        lng: -46.6641,
        totalBRL: 124.5,
        size: 'normal',
        status: 'pronto',
        createdAt: new Date(nowMs - 19 * 60_000).toISOString(),
        readyAt: new Date(nowMs - 5 * 60_000).toISOString(),
      },
      {
        id: 'ord_seed_3',
        code: '#1043',
        customerName: 'Camila Ferreira',
        customerPhone: '(11) 97701-8832',
        address: 'Rua Pamplona, 980',
        neighborhood: 'Jardim Paulista',
        lat: -23.5665,
        lng: -46.6522,
        totalBRL: 68.0,
        size: 'normal',
        status: 'pronto',
        createdAt: new Date(nowMs - 15 * 60_000).toISOString(),
        readyAt: new Date(nowMs - 3 * 60_000).toISOString(),
      },
      {
        id: 'ord_seed_4',
        code: '#1044',
        customerName: 'Diego Martins',
        customerPhone: '(11) 99610-3029',
        address: 'Rua Frei Caneca, 740',
        neighborhood: 'Consolação',
        lat: -23.5535,
        lng: -46.6542,
        totalBRL: 142.0,
        size: 'normal',
        status: 'pronto',
        createdAt: new Date(nowMs - 14 * 60_000).toISOString(),
        readyAt: new Date(nowMs - 2 * 60_000).toISOString(),
      },
      {
        id: 'ord_seed_5',
        code: '#1045',
        customerName: 'Eduarda Lima',
        customerPhone: '(11) 98888-2041',
        address: 'Av. Brigadeiro Luís Antônio, 2890',
        neighborhood: 'Jardim Paulista',
        lat: -23.5712,
        lng: -46.6584,
        totalBRL: 215.0,
        size: 'grande',
        status: 'pronto',
        createdAt: new Date(nowMs - 11 * 60_000).toISOString(),
        readyAt: new Date(nowMs - 1 * 60_000).toISOString(),
      },
      {
        id: 'ord_seed_6',
        code: '#1046',
        customerName: 'Felipe Castro',
        customerPhone: '(11) 99345-7712',
        address: 'Rua Oscar Freire, 610',
        neighborhood: 'Jardins',
        lat: -23.5629,
        lng: -46.6696,
        totalBRL: 96.0,
        size: 'normal',
        status: 'preparando',
        createdAt: new Date(nowMs - 6 * 60_000).toISOString(),
      },
    ],
    couriers: [
      {
        id: 'mot_seed_1',
        name: 'Lucas Ribeiro',
        phone: '(11) 99100-0011',
        vehicleLabel: 'Honda CG 160 • ABC-1D23',
        appConnected: true,
        trackingActive: true,
        status: 'disponivel',
        queuePosition: 1,
        lat: -23.5608,
        lng: -46.6572,
        lastPingAt: nowIso,
        completedToday: 6,
      },
      {
        id: 'mot_seed_2',
        name: 'Rafael Costa',
        phone: '(11) 99200-0022',
        vehicleLabel: 'Yamaha Factor • XYZ-4E56',
        appConnected: true,
        trackingActive: true,
        status: 'disponivel',
        queuePosition: 2,
        lat: -23.5635,
        lng: -46.6531,
        lastPingAt: nowIso,
        completedToday: 4,
      },
      {
        id: 'mot_seed_3',
        name: 'Tiago Mendes',
        phone: '(11) 99300-0033',
        vehicleLabel: 'Honda Biz • DEF-7G89',
        appConnected: true,
        trackingActive: true,
        status: 'disponivel',
        queuePosition: 3,
        lat: -23.5569,
        lng: -46.6589,
        lastPingAt: nowIso,
        completedToday: 5,
      },
      {
        id: 'mot_seed_4',
        name: 'Marcos Paulo',
        phone: '(11) 99400-0044',
        vehicleLabel: 'Pop 110 • JKL-2H10',
        appConnected: false,
        trackingActive: false,
        status: 'offline',
        queuePosition: 4,
        lat: -23.568,
        lng: -46.662,
        lastPingAt: new Date(nowMs - 45 * 60_000).toISOString(),
        completedToday: 2,
      },
    ],
    routes: [],
    ruleChat: [
      {
        id: 'rchat_init',
        role: 'agent',
        text: 'Olá! Por padrão já estou roteirizando com **até 4 paradas por rota**, raio máximo de **4 km** entre paradas e prioridade para os pedidos mais antigos na coluna **Pronto**. Me diga o que você quer ajustar — por exemplo: *"quero até 5 pedidos por rota"* ou *"separa pedidos grandes"*.',
        createdAt: nowIso,
      },
    ],
    updatedAt: nowIso,
  };
}
