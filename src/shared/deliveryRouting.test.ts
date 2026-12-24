import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import {
  DEFAULT_DELIVERY_RULES,
  buildOptimizedRoutes,
  createSeedDeliveryState,
  evaluateDeliveryPreconditions,
  haversineKm,
  isValidLatLng,
  parseNaturalLanguageRuleChange,
} from './deliveryRouting.js';
import {
  applyDeliveryRuleChatMessage,
  completeDeliveryRoute,
  createDeliveryOrder,
  getDeliverySnapshot,
  purgeDeliveryTenantForTest,
  resetDeliveryRulesToDefault,
  updateDeliveryConfig,
} from '../server/deliveryStore.js';

const TEST_TENANT = 'tenant_test_delivery_routing_suite';

afterEach(() => {
  purgeDeliveryTenantForTest(TEST_TENANT);
});

describe('deliveryRouting pure helpers', () => {
  it('validates lat/lng bounds and computes realistic haversine distance', () => {
    assert.equal(isValidLatLng(-23.5614, -46.6559), true);
    assert.equal(isValidLatLng(91, -46.65), false);
    assert.equal(isValidLatLng(-23.5, 181), false);
    assert.equal(isValidLatLng(null, -46.65), false);

    const dist = haversineKm(
      { lat: -23.5614, lng: -46.6559 },
      { lat: -23.5582, lng: -46.6615 },
    );
    assert.ok(dist > 0.5 && dist < 1.5, `Expected ~0.67km, got ${dist}`);
  });

  it('blocks auto-build when coordinates or ready column fail, and blocks auto-dispatch when tracking fails', () => {
    const seed = createSeedDeliveryState(TEST_TENANT);
    assert.equal(evaluateDeliveryPreconditions(seed.config, seed.orders, seed.couriers).canAutoBuild, true);
    assert.equal(evaluateDeliveryPreconditions(seed.config, seed.orders, seed.couriers).canAutoDispatch, true);

    const noReady = evaluateDeliveryPreconditions(
      { ...seed.config, readyColumnEnabled: false },
      seed.orders,
      seed.couriers,
    );
    assert.equal(noReady.canAutoBuild, false);
    assert.equal(noReady.canAutoDispatch, false);
    assert.ok(noReady.buildBlockers.some((b) => b.includes('Pronto')));

    const noTracking = evaluateDeliveryPreconditions(
      { ...seed.config, courierTrackingEnabled: false },
      seed.orders,
      seed.couriers,
    );
    assert.equal(noTracking.canAutoBuild, true);
    assert.equal(noTracking.canAutoDispatch, false);
    assert.ok(noTracking.dispatchBlockers.some((b) => b.includes('rastreio')));

    const missingCoordsOrders = seed.orders.map((o, i) => (i === 0 ? { ...o, lat: null, lng: null } : o));
    const missingCoords = evaluateDeliveryPreconditions(seed.config, missingCoordsOrders, seed.couriers);
    assert.equal(missingCoords.canAutoBuild, false);
    assert.equal(missingCoords.canAutoDispatch, false);
  });

  it('respects default 4-stop cap and splits 5 ready orders into 2 routes', () => {
    const seed = createSeedDeliveryState(TEST_TENANT);
    const { routes, unassignedOrderIds } = buildOptimizedRoutes(
      seed.config.storeLocation,
      seed.orders,
      DEFAULT_DELIVERY_RULES,
    );
    assert.equal(unassignedOrderIds.length, 0);
    assert.equal(routes.length, 2);
    assert.equal(routes[0].stops.length, 4);
    assert.equal(routes[1].stops.length, 1);
  });

  it('allows 5 stops in one route after rule change and isolates large orders when requested', () => {
    const seed = createSeedDeliveryState(TEST_TENANT);
    const fiveStops = buildOptimizedRoutes(
      seed.config.storeLocation,
      seed.orders,
      { ...DEFAULT_DELIVERY_RULES, maxStopsPerRoute: 5 },
    );
    assert.equal(fiveStops.routes.length, 1);
    assert.equal(fiveStops.routes[0].stops.length, 5);

    const soloLarge = buildOptimizedRoutes(
      seed.config.storeLocation,
      seed.orders,
      { ...DEFAULT_DELIVERY_RULES, maxStopsPerRoute: 5, keepLargeOrdersSolo: true },
    );
    const largeRoute = soloLarge.routes.find((r) => r.stops.some((s) => s.orderId === 'ord_seed_5'));
    assert.ok(largeRoute);
    assert.equal(largeRoute.stops.length, 1);
  });

  it('parses PT-BR natural language rule adjustments and resets back to defaults', () => {
    const upToFive = parseNaturalLanguageRuleChange('quero até 5 pedidos por rota', DEFAULT_DELIVERY_RULES);
    assert.equal(upToFive.nextRules.maxStopsPerRoute, 5);

    const moreThanFive = parseNaturalLanguageRuleChange('pode ter mais de 5 pedidos por rota', DEFAULT_DELIVERY_RULES);
    assert.equal(moreThanFive.nextRules.maxStopsPerRoute, 6);

    const wordNum = parseNaturalLanguageRuleChange('deixa no máximo seis entregas por rota', DEFAULT_DELIVERY_RULES);
    assert.equal(wordNum.nextRules.maxStopsPerRoute, 6);

    const radiusAndWait = parseNaturalLanguageRuleChange(
      'aumenta o raio para 6,5 km e espera máxima de 12 minutos no pronto',
      DEFAULT_DELIVERY_RULES,
    );
    assert.equal(radiusAndWait.nextRules.maxDetourKm, 6.5);
    assert.equal(radiusAndWait.nextRules.maxReadyWaitMinutes, 12);

    const solo = parseNaturalLanguageRuleChange('separar pedidos grandes', DEFAULT_DELIVERY_RULES);
    assert.equal(solo.nextRules.keepLargeOrdersSolo, true);

    const reset = parseNaturalLanguageRuleChange('voltar para o padrão original', solo.nextRules);
    assert.equal(reset.nextRules.maxStopsPerRoute, 4);
    assert.equal(reset.nextRules.keepLargeOrdersSolo, false);
  });
});

describe('deliveryStore persistence and automation pipeline', () => {
  it('blocks enabling automation when prerequisites are disabled', () => {
    getDeliverySnapshot(TEST_TENANT);
    const offRes = updateDeliveryConfig(TEST_TENANT, { readyColumnEnabled: false });
    assert.equal(offRes.ok, true);

    const failBuild = updateDeliveryConfig(TEST_TENANT, { autoBuildRoutes: true });
    assert.equal(failBuild.ok, false);

    updateDeliveryConfig(TEST_TENANT, { readyColumnEnabled: true, courierTrackingEnabled: false });
    const failDispatch = updateDeliveryConfig(TEST_TENANT, { autoDispatchRoutes: true });
    assert.equal(failDispatch.ok, false);
  });

  it('auto-builds, auto-dispatches to queue #1, and rotates courier to back upon completion', () => {
    const snap = getDeliverySnapshot(TEST_TENANT);
    assert.equal(snap.state.rules.maxStopsPerRoute, 4);

    const enabled = updateDeliveryConfig(TEST_TENANT, {
      autoBuildRoutes: true,
      autoDispatchRoutes: true,
    });
    assert.equal(enabled.ok, true);
    if (!enabled.ok) return;
    assert.equal(enabled.autoSummary.built, 2);
    assert.equal(enabled.autoSummary.dispatched, 2);

    const dispatchedRoutes = enabled.state.routes.filter((r) => r.status === 'despachada');
    assert.equal(dispatchedRoutes.length, 2);

    const firstRoute = dispatchedRoutes[0];
    const doneRes = completeDeliveryRoute(TEST_TENANT, firstRoute.id);
    assert.equal(doneRes.ok, true);
    if (!doneRes.ok) return;
    assert.equal(doneRes.route.status, 'concluida');
    const returnedCourier = doneRes.state.couriers.find((c) => c.id === firstRoute.courierId);
    assert.ok(returnedCourier);
    assert.equal(returnedCourier.status, 'disponivel');
    assert.equal(returnedCourier.queuePosition, doneRes.state.couriers.length);
  });

  it('validates order coordinates and persists chat rule changes', () => {
    const badOrder = createDeliveryOrder(TEST_TENANT, {
      customerName: 'Cliente Teste',
      address: 'Rua A, 123',
      lat: 999,
      lng: -46.65,
    });
    assert.equal(badOrder.ok, false);

    const chatRes = applyDeliveryRuleChatMessage(TEST_TENANT, 'quero até 5 pedidos por rota');
    assert.equal(chatRes.ok, true);
    if (chatRes.ok) {
      assert.equal(chatRes.state.rules.maxStopsPerRoute, 5);
    }

    const resetRes = resetDeliveryRulesToDefault(TEST_TENANT);
    assert.equal(resetRes.state.rules.maxStopsPerRoute, 4);
  });
});
