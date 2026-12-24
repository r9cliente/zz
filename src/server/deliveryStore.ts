import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_DELIVERY_RULES,
  buildOptimizedRoutes,
  clampRoutingRules,
  createSeedDeliveryState,
  evaluateDeliveryPreconditions,
  findNextAvailableCourier,
  isValidLatLng,
  parseNaturalLanguageRuleChange,
  type DeliveryAutomationConfig,
  type DeliveryCourier,
  type DeliveryCourierStatus,
  type DeliveryOrder,
  type DeliveryOrderStatus,
  type DeliveryPreconditionsStatus,
  type DeliveryRoute,
  type DeliveryRoutingRules,
  type DeliveryWorkspaceState,
} from '../shared/deliveryRouting.js';

interface PersistedDeliveryFile {
  version: 1;
  tenants: Record<string, DeliveryWorkspaceState>;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'delivery-routing.json');

let cache: PersistedDeliveryFile | null = null;

function loadFile(): PersistedDeliveryFile {
  if (cache) return cache;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) as Partial<PersistedDeliveryFile>;
      if (parsed && parsed.tenants && typeof parsed.tenants === 'object') {
        cache = { version: 1, tenants: parsed.tenants };
        return cache;
      }
    }
  } catch {
    // fall through to new store
  }
  cache = { version: 1, tenants: {} };
  return cache;
}

function saveFile(): void {
  const file = loadFile();
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(file, null, 2), 'utf8');
  } catch {
    // ignore fs write failures in restricted environments
  }
}

function ensureTenantState(tenantId: string): DeliveryWorkspaceState {
  const file = loadFile();
  const key = tenantId.trim() || 'default';
  if (!file.tenants[key]) {
    file.tenants[key] = createSeedDeliveryState(key);
    saveFile();
  }
  return file.tenants[key];
}

function normalizeQueuePositions(state: DeliveryWorkspaceState): void {
  const ordered = [...state.couriers].sort((a, b) => a.queuePosition - b.queuePosition);
  ordered.forEach((c, idx) => {
    c.queuePosition = idx + 1;
  });
}

function dispatchSingleRouteInternal(
  state: DeliveryWorkspaceState,
  route: DeliveryRoute,
  courierId?: string,
): { ok: true; courier: DeliveryCourier } | { ok: false; error: string } {
  if (route.status !== 'montada') {
    return { ok: false, error: 'Apenas rotas com status "montada" podem ser despachadas.' };
  }

  let courier: DeliveryCourier | null = null;
  if (courierId) {
    const found = state.couriers.find((c) => c.id === courierId);
    if (!found) return { ok: false, error: 'Motoboy não encontrado.' };
    if (!found.appConnected) return { ok: false, error: `${found.name} precisa estar conectado no App do Motoboy.` };
    if (!found.trackingActive) return { ok: false, error: `${found.name} precisa estar com rastreamento GPS ativo.` };
    if (found.status !== 'disponivel') return { ok: false, error: `${found.name} não está disponível na fila.` };
    courier = found;
  } else {
    courier = findNextAvailableCourier(state.couriers);
    if (!courier) {
      return {
        ok: false,
        error: 'Nenhum motoboy disponível com App conectado e rastreamento ativo na fila.',
      };
    }
  }

  const nowIso = new Date().toISOString();
  route.status = 'despachada';
  route.courierId = courier.id;
  route.courierName = courier.name;
  route.dispatchedAt = nowIso;

  courier.status = 'em_rota';
  courier.activeRouteId = route.id;
  courier.lastPingAt = nowIso;

  const orderIdSet = new Set(route.stops.map((s) => s.orderId));
  for (const order of state.orders) {
    if (orderIdSet.has(order.id)) {
      order.status = 'em_rota';
      order.assignedRouteId = route.id;
    }
  }

  return { ok: true, courier };
}

function runPipelineIfEnabled(state: DeliveryWorkspaceState): {
  builtRoutes: DeliveryRoute[];
  dispatchedCount: number;
} {
  const pre = evaluateDeliveryPreconditions(state.config, state.orders, state.couriers);
  const builtRoutes: DeliveryRoute[] = [];
  let dispatchedCount = 0;

  if (state.config.autoBuildRoutes && pre.canAutoBuild) {
    const { routes } = buildOptimizedRoutes(
      state.config.storeLocation,
      state.orders,
      state.rules,
      state.routes.length + 1,
      'auto',
    );
    if (routes.length > 0) {
      const assignedMap = new Map<string, string>();
      for (const rt of routes) {
        state.routes.unshift(rt);
        builtRoutes.push(rt);
        for (const stop of rt.stops) assignedMap.set(stop.orderId, rt.id);
      }
      for (const ord of state.orders) {
        const rtId = assignedMap.get(ord.id);
        if (rtId) ord.assignedRouteId = rtId;
      }
    }
  }

  if (state.config.autoDispatchRoutes && pre.canAutoDispatch) {
    const pendingRoutes = [...state.routes]
      .filter((r) => r.status === 'montada')
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    for (const rt of pendingRoutes) {
      const res = dispatchSingleRouteInternal(state, rt);
      if (res.ok) dispatchedCount += 1;
      else break;
    }
  }

  return { builtRoutes, dispatchedCount };
}

export function getDeliverySnapshot(tenantId: string): {
  state: DeliveryWorkspaceState;
  preconditions: DeliveryPreconditionsStatus;
} {
  const state = ensureTenantState(tenantId);
  return {
    state,
    preconditions: evaluateDeliveryPreconditions(state.config, state.orders, state.couriers),
  };
}

export function updateDeliveryConfig(
  tenantId: string,
  patch: Partial<DeliveryAutomationConfig>,
):
  | { ok: true; state: DeliveryWorkspaceState; preconditions: DeliveryPreconditionsStatus; autoSummary: { built: number; dispatched: number } }
  | { ok: false; error: string; preconditions: DeliveryPreconditionsStatus } {
  const state = ensureTenantState(tenantId);
  const candidateConfig: DeliveryAutomationConfig = {
    ...state.config,
    ...(typeof patch.autoBuildRoutes === 'boolean' ? { autoBuildRoutes: patch.autoBuildRoutes } : {}),
    ...(typeof patch.autoDispatchRoutes === 'boolean' ? { autoDispatchRoutes: patch.autoDispatchRoutes } : {}),
    ...(typeof patch.requireOrderCoordinates === 'boolean' ? { requireOrderCoordinates: patch.requireOrderCoordinates } : {}),
    ...(typeof patch.courierAppEnabled === 'boolean' ? { courierAppEnabled: patch.courierAppEnabled } : {}),
    ...(typeof patch.courierQueueEnabled === 'boolean' ? { courierQueueEnabled: patch.courierQueueEnabled } : {}),
    ...(typeof patch.courierTrackingEnabled === 'boolean' ? { courierTrackingEnabled: patch.courierTrackingEnabled } : {}),
    ...(typeof patch.readyColumnEnabled === 'boolean' ? { readyColumnEnabled: patch.readyColumnEnabled } : {}),
    ...(typeof patch.storeName === 'string' && patch.storeName.trim() ? { storeName: patch.storeName.trim().slice(0, 80) } : {}),
    ...(patch.storeLocation && isValidLatLng(patch.storeLocation.lat, patch.storeLocation.lng)
      ? { storeLocation: { lat: patch.storeLocation.lat, lng: patch.storeLocation.lng } }
      : {}),
  };

  const pre = evaluateDeliveryPreconditions(candidateConfig, state.orders, state.couriers);

  if (candidateConfig.autoBuildRoutes && !pre.canAutoBuild) {
    return {
      ok: false,
      error: `Para ativar "Montar rotas automaticamente", cumpra: ${pre.buildBlockers.join('; ')}.`,
      preconditions: pre,
    };
  }
  if (candidateConfig.autoDispatchRoutes && !pre.canAutoDispatch) {
    return {
      ok: false,
      error: `Para ativar "Despachar automaticamente", cumpra: ${pre.dispatchBlockers.join('; ')}.`,
      preconditions: pre,
    };
  }

  // If a prerequisite was turned off, automatically turn off dependent automation toggles
  if (!pre.canAutoBuild) candidateConfig.autoBuildRoutes = false;
  if (!pre.canAutoDispatch) candidateConfig.autoDispatchRoutes = false;

  state.config = candidateConfig;
  const pipeline = runPipelineIfEnabled(state);
  state.updatedAt = new Date().toISOString();
  saveFile();

  return {
    ok: true,
    state,
    preconditions: evaluateDeliveryPreconditions(state.config, state.orders, state.couriers),
    autoSummary: { built: pipeline.builtRoutes.length, dispatched: pipeline.dispatchedCount },
  };
}

export function applyDeliveryRuleChatMessage(
  tenantId: string,
  userMessage: string,
): {
  ok: true;
  state: DeliveryWorkspaceState;
  preconditions: DeliveryPreconditionsStatus;
  changes: string[];
  reply: string;
} | { ok: false; error: string } {
  const clean = userMessage.trim().slice(0, 400);
  if (!clean) return { ok: false, error: 'Escreva uma regra ou ajuste para o agente.' };

  const state = ensureTenantState(tenantId);
  const nowIso = new Date().toISOString();
  const result = parseNaturalLanguageRuleChange(clean, state.rules);

  state.rules = clampRoutingRules(result.nextRules, state.rules);
  state.ruleChat.push(
    {
      id: `rc_u_${Date.now().toString(36)}`,
      role: 'user',
      text: clean,
      createdAt: nowIso,
    },
    {
      id: `rc_a_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      role: 'agent',
      text: result.reply,
      changesSummary: result.changes,
      createdAt: nowIso,
    },
  );
  if (state.ruleChat.length > 40) {
    state.ruleChat = state.ruleChat.slice(-40);
  }
  state.updatedAt = nowIso;
  saveFile();

  return {
    ok: true,
    state,
    preconditions: evaluateDeliveryPreconditions(state.config, state.orders, state.couriers),
    changes: result.changes,
    reply: result.reply,
  };
}

export function resetDeliveryRulesToDefault(tenantId: string): {
  state: DeliveryWorkspaceState;
  preconditions: DeliveryPreconditionsStatus;
} {
  const state = ensureTenantState(tenantId);
  const nowIso = new Date().toISOString();
  state.rules = { ...DEFAULT_DELIVERY_RULES, customInstructions: [] };
  state.ruleChat.push({
    id: `rc_rst_${Date.now().toString(36)}`,
    role: 'agent',
    text: 'Regras restauradas para o padrão de fábrica: até **4 paradas por rota**, raio máximo de **4 km** entre paradas e espera de **8 min**.',
    changesSummary: ['Padrão restaurado (4 paradas/rota)'],
    createdAt: nowIso,
  });
  state.updatedAt = nowIso;
  saveFile();
  return getDeliverySnapshot(tenantId);
}

export function createDeliveryOrder(
  tenantId: string,
  payload: Record<string, unknown>,
):
  | { ok: true; order: DeliveryOrder; state: DeliveryWorkspaceState; preconditions: DeliveryPreconditionsStatus }
  | { ok: false; error: string } {
  const state = ensureTenantState(tenantId);
  const customerName = typeof payload.customerName === 'string' ? payload.customerName.trim().slice(0, 80) : '';
  const customerPhone = typeof payload.customerPhone === 'string' ? payload.customerPhone.trim().slice(0, 32) : '';
  const address = typeof payload.address === 'string' ? payload.address.trim().slice(0, 140) : '';
  const neighborhood = typeof payload.neighborhood === 'string' ? payload.neighborhood.trim().slice(0, 60) : '';
  const totalBRL = Number(payload.totalBRL ?? 0);
  const size = payload.size === 'grande' ? 'grande' : 'normal';
  const status: DeliveryOrderStatus = payload.status === 'pronto' ? 'pronto' : 'preparando';

  if (customerName.length < 2) return { ok: false, error: 'Informe o nome do cliente.' };
  if (address.length < 4) return { ok: false, error: 'Informe o endereço de entrega.' };

  const latRaw = payload.lat === null || payload.lat === '' || payload.lat === undefined ? null : Number(payload.lat);
  const lngRaw = payload.lng === null || payload.lng === '' || payload.lng === undefined ? null : Number(payload.lng);
  if ((latRaw !== null || lngRaw !== null) && !isValidLatLng(latRaw, lngRaw)) {
    return { ok: false, error: 'Coordenadas inválidas (latitude -90..90, longitude -180..180).' };
  }

  const nowIso = new Date().toISOString();
  const nextNum = 1041 + state.orders.length;
  const order: DeliveryOrder = {
    id: `ord_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    code: `#${nextNum}`,
    customerName,
    customerPhone: customerPhone || '(11) 90000-0000',
    address,
    neighborhood: neighborhood || 'Centro',
    lat: latRaw,
    lng: lngRaw,
    totalBRL: Number.isFinite(totalBRL) && totalBRL >= 0 ? Number(totalBRL.toFixed(2)) : 0,
    size,
    status,
    createdAt: nowIso,
    ...(status === 'pronto' ? { readyAt: nowIso } : {}),
    notes: typeof payload.notes === 'string' ? payload.notes.trim().slice(0, 200) : undefined,
  };

  state.orders.unshift(order);
  if (status === 'pronto') {
    runPipelineIfEnabled(state);
  }
  state.updatedAt = nowIso;
  saveFile();

  return {
    ok: true,
    order,
    state,
    preconditions: evaluateDeliveryPreconditions(state.config, state.orders, state.couriers),
  };
}

export function updateDeliveryOrderStatus(
  tenantId: string,
  orderId: string,
  status: DeliveryOrderStatus,
):
  | {
      ok: true;
      order: DeliveryOrder;
      autoBuilt: number;
      autoDispatched: number;
      state: DeliveryWorkspaceState;
      preconditions: DeliveryPreconditionsStatus;
    }
  | { ok: false; error: string } {
  const state = ensureTenantState(tenantId);
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) return { ok: false, error: 'Pedido não encontrado.' };

  const nowIso = new Date().toISOString();
  order.status = status;
  if (status === 'pronto' && !order.readyAt) order.readyAt = nowIso;
  if (status === 'entregue' && !order.deliveredAt) order.deliveredAt = nowIso;
  if (status === 'preparando') {
    order.readyAt = undefined;
    order.assignedRouteId = undefined;
  }

  let autoBuilt = 0;
  let autoDispatched = 0;
  if (status === 'pronto') {
    const pipeline = runPipelineIfEnabled(state);
    autoBuilt = pipeline.builtRoutes.length;
    autoDispatched = pipeline.dispatchedCount;
  }

  state.updatedAt = nowIso;
  saveFile();

  return {
    ok: true,
    order,
    autoBuilt,
    autoDispatched,
    state,
    preconditions: evaluateDeliveryPreconditions(state.config, state.orders, state.couriers),
  };
}

export function buildDeliveryRoutesManual(tenantId: string):
  | {
      ok: true;
      createdRoutes: DeliveryRoute[];
      unassignedOrderIds: string[];
      state: DeliveryWorkspaceState;
      preconditions: DeliveryPreconditionsStatus;
    }
  | { ok: false; error: string } {
  const state = ensureTenantState(tenantId);
  if (!state.config.readyColumnEnabled) {
    return { ok: false, error: 'Ative a coluna "Pronto" na loja antes de montar rotas.' };
  }

  const { routes, unassignedOrderIds } = buildOptimizedRoutes(
    state.config.storeLocation,
    state.orders,
    state.rules,
    state.routes.length + 1,
    'manual',
  );

  if (routes.length === 0) {
    return {
      ok: false,
      error:
        unassignedOrderIds.length > 0
          ? 'Os pedidos na coluna Pronto não possuem coordenadas válidas no mapa.'
          : 'Não há pedidos livres na coluna "Pronto" para montar uma nova rota.',
    };
  }

  const assignedMap = new Map<string, string>();
  for (const rt of routes) {
    state.routes.unshift(rt);
    for (const stop of rt.stops) assignedMap.set(stop.orderId, rt.id);
  }
  for (const ord of state.orders) {
    const rtId = assignedMap.get(ord.id);
    if (rtId) ord.assignedRouteId = rtId;
  }

  if (state.config.autoDispatchRoutes) {
    const pre = evaluateDeliveryPreconditions(state.config, state.orders, state.couriers);
    if (pre.canAutoDispatch) {
      for (const rt of routes) {
        const res = dispatchSingleRouteInternal(state, rt);
        if (!res.ok) break;
      }
    }
  }

  state.updatedAt = new Date().toISOString();
  saveFile();

  return {
    ok: true,
    createdRoutes: routes,
    unassignedOrderIds,
    state,
    preconditions: evaluateDeliveryPreconditions(state.config, state.orders, state.couriers),
  };
}

export function dispatchDeliveryRoute(
  tenantId: string,
  routeId: string,
  courierId?: string,
):
  | { ok: true; route: DeliveryRoute; courier: DeliveryCourier; state: DeliveryWorkspaceState; preconditions: DeliveryPreconditionsStatus }
  | { ok: false; error: string } {
  const state = ensureTenantState(tenantId);
  const route = state.routes.find((r) => r.id === routeId);
  if (!route) return { ok: false, error: 'Rota não encontrada.' };

  const res = dispatchSingleRouteInternal(state, route, courierId);
  if (!res.ok) return { ok: false, error: res.error };

  state.updatedAt = new Date().toISOString();
  saveFile();
  return {
    ok: true,
    route,
    courier: res.courier,
    state,
    preconditions: evaluateDeliveryPreconditions(state.config, state.orders, state.couriers),
  };
}

export function completeDeliveryRoute(tenantId: string, routeId: string):
  | { ok: true; route: DeliveryRoute; state: DeliveryWorkspaceState; preconditions: DeliveryPreconditionsStatus }
  | { ok: false; error: string } {
  const state = ensureTenantState(tenantId);
  const route = state.routes.find((r) => r.id === routeId);
  if (!route) return { ok: false, error: 'Rota não encontrada.' };

  const nowIso = new Date().toISOString();
  route.status = 'concluida';
  route.completedAt = nowIso;

  const stopIds = new Set(route.stops.map((s) => s.orderId));
  for (const ord of state.orders) {
    if (stopIds.has(ord.id)) {
      ord.status = 'entregue';
      ord.deliveredAt = nowIso;
    }
  }

  if (route.courierId) {
    const courier = state.couriers.find((c) => c.id === route.courierId);
    if (courier) {
      courier.status = courier.appConnected ? 'disponivel' : 'offline';
      courier.activeRouteId = undefined;
      courier.completedToday += route.stops.length;
      courier.queuePosition = Math.max(...state.couriers.map((c) => c.queuePosition), 0) + 1;
      courier.lastPingAt = nowIso;
      normalizeQueuePositions(state);
    }
  }

  state.updatedAt = nowIso;
  saveFile();
  return {
    ok: true,
    route,
    state,
    preconditions: evaluateDeliveryPreconditions(state.config, state.orders, state.couriers),
  };
}

export function addDeliveryCourier(
  tenantId: string,
  payload: Record<string, unknown>,
):
  | { ok: true; courier: DeliveryCourier; state: DeliveryWorkspaceState; preconditions: DeliveryPreconditionsStatus }
  | { ok: false; error: string } {
  const state = ensureTenantState(tenantId);
  const name = typeof payload.name === 'string' ? payload.name.trim().slice(0, 60) : '';
  if (name.length < 2) return { ok: false, error: 'Informe o nome do motoboy.' };

  const phone = typeof payload.phone === 'string' ? payload.phone.trim().slice(0, 32) : '';
  const vehicleLabel = typeof payload.vehicleLabel === 'string' ? payload.vehicleLabel.trim().slice(0, 50) : 'Moto';
  const appConnected = payload.appConnected !== false;
  const trackingActive = appConnected && payload.trackingActive !== false;
  const nowIso = new Date().toISOString();

  const courier: DeliveryCourier = {
    id: `mot_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    name,
    phone: phone || '(11) 99000-0000',
    vehicleLabel,
    appConnected,
    trackingActive,
    status: appConnected ? 'disponivel' : 'offline',
    queuePosition: state.couriers.length + 1,
    lat: state.config.storeLocation.lat + (Math.random() - 0.5) * 0.012,
    lng: state.config.storeLocation.lng + (Math.random() - 0.5) * 0.012,
    lastPingAt: nowIso,
    completedToday: 0,
  };

  state.couriers.push(courier);
  normalizeQueuePositions(state);
  state.updatedAt = nowIso;
  saveFile();

  return {
    ok: true,
    courier,
    state,
    preconditions: evaluateDeliveryPreconditions(state.config, state.orders, state.couriers),
  };
}

export function updateDeliveryCourier(
  tenantId: string,
  courierId: string,
  patch: Partial<{ appConnected: boolean; trackingActive: boolean; status: DeliveryCourierStatus }>,
):
  | { ok: true; courier: DeliveryCourier; state: DeliveryWorkspaceState; preconditions: DeliveryPreconditionsStatus }
  | { ok: false; error: string } {
  const state = ensureTenantState(tenantId);
  const courier = state.couriers.find((c) => c.id === courierId);
  if (!courier) return { ok: false, error: 'Motoboy não encontrado.' };

  if (typeof patch.appConnected === 'boolean') courier.appConnected = patch.appConnected;
  if (typeof patch.trackingActive === 'boolean') courier.trackingActive = patch.trackingActive;
  if (!courier.appConnected) {
    courier.trackingActive = false;
    if (courier.status !== 'em_rota') courier.status = 'offline';
  } else if (patch.status === 'disponivel' || patch.status === 'offline') {
    if (courier.status !== 'em_rota') courier.status = patch.status;
  } else if (courier.status === 'offline' && courier.appConnected) {
    courier.status = 'disponivel';
  }
  courier.lastPingAt = new Date().toISOString();

  state.updatedAt = courier.lastPingAt;
  saveFile();
  return {
    ok: true,
    courier,
    state,
    preconditions: evaluateDeliveryPreconditions(state.config, state.orders, state.couriers),
  };
}

export function pingDeliveryCourierLocation(
  tenantId: string,
  courierId: string,
  lat: number,
  lng: number,
):
  | { ok: true; courier: DeliveryCourier; state: DeliveryWorkspaceState; preconditions: DeliveryPreconditionsStatus }
  | { ok: false; error: string } {
  if (!isValidLatLng(lat, lng)) {
    return { ok: false, error: 'Coordenadas de GPS inválidas.' };
  }
  const state = ensureTenantState(tenantId);
  const courier = state.couriers.find((c) => c.id === courierId);
  if (!courier) return { ok: false, error: 'Motoboy não encontrado.' };

  courier.lat = Number(lat.toFixed(6));
  courier.lng = Number(lng.toFixed(6));
  courier.appConnected = true;
  courier.trackingActive = true;
  if (courier.status === 'offline') courier.status = 'disponivel';
  courier.lastPingAt = new Date().toISOString();
  state.updatedAt = courier.lastPingAt;
  saveFile();

  return {
    ok: true,
    courier,
    state,
    preconditions: evaluateDeliveryPreconditions(state.config, state.orders, state.couriers),
  };
}

export function purgeDeliveryTenantForTest(tenantId: string): void {
  const file = loadFile();
  delete file.tenants[tenantId];
  saveFile();
}
