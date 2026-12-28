import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDeliverySquadMetrics,
  buildDeterministicSquadResponse,
  DELIVERY_SQUAD_AGENTS,
  getSquadAgentById,
  parseSquadJsonResponse,
  sanitizeSquadQuestion,
  selectCollaboratingAgents,
} from './deliverySquad.js';
import type { DeliveryWorkspaceState } from './deliveryRouting.js';

const mockDeliveryState: DeliveryWorkspaceState = {
  tenantId: 't_demo',
  config: {
    autoBuildRoutes: true,
    autoDispatchRoutes: false,
    requireOrderCoordinates: true,
    courierAppEnabled: true,
    courierQueueEnabled: true,
    courierTrackingEnabled: true,
    readyColumnEnabled: true,
    storeName: 'Smash da Vila',
    storeLocation: { lat: -23.56, lng: -46.66 },
  },
  rules: {
    maxStopsPerRoute: 4,
    maxDetourKm: 4,
    maxTotalDistanceKm: 12,
    maxReadyWaitMinutes: 8,
    prioritizeOldestFirst: true,
    groupSameNeighborhood: true,
    keepLargeOrdersSolo: true,
    customInstructions: [],
  },
  orders: [
    {
      id: 'o1',
      code: '#101',
      customerName: 'Ana',
      customerPhone: '11999990001',
      address: 'Rua A, 10',
      neighborhood: 'Jardins',
      lat: -23.56,
      lng: -46.66,
      totalBRL: 80,
      size: 'normal',
      status: 'pronto',
      createdAt: '2026-12-28T18:00:00.000Z',
    },
    {
      id: 'o2',
      code: '#102',
      customerName: 'Bruno',
      customerPhone: '11999990002',
      address: 'Rua B, 20',
      neighborhood: 'Jardins',
      lat: -23.561,
      lng: -46.661,
      totalBRL: 120,
      size: 'grande',
      status: 'preparando',
      createdAt: '2026-12-28T18:05:00.000Z',
    },
  ],
  couriers: [
    {
      id: 'c1',
      name: 'Carlos',
      phone: '11988880001',
      vehicleLabel: 'Honda CG',
      appConnected: true,
      trackingActive: true,
      status: 'disponivel',
      queuePosition: 1,
      lat: -23.56,
      lng: -46.66,
      lastPingAt: '2026-12-28T18:06:00.000Z',
      completedToday: 5,
    },
  ],
  routes: [],
  ruleChat: [],
  updatedAt: '2026-12-28T18:06:00.000Z',
};

describe('deliverySquad 11-agent collaboration', () => {
  it('defines exactly 11 specialized agents led by Azulinho', () => {
    assert.equal(DELIVERY_SQUAD_AGENTS.length, 11);
    const manager = getSquadAgentById('azulinho');
    assert.ok(manager);
    assert.equal(manager.name, 'Azulinho');
    assert.equal(manager.isManager, true);
    assert.ok(getSquadAgentById('trafego'));
    assert.ok(getSquadAgentById('ifood'));
    assert.ok(getSquadAgentById('financeiro'));
    assert.ok(getSquadAgentById('cardapio'));
  });

  it('selects relevant collaborating agents without duplicating primary agent', () => {
    const collaborators = selectCollaboratingAgents(
      'azulinho',
      'Quero rodar anúncio no tráfego pago com cupom no iFood sem perder margem no financeiro',
      3,
    );
    assert.equal(collaborators.length, 3);
    assert.ok(!collaborators.includes('azulinho'));
    assert.ok(collaborators.includes('trafego'));
    assert.ok(collaborators.includes('ifood'));
    assert.ok(collaborators.includes('financeiro'));
  });

  it('validates user questions safely', () => {
    assert.equal(sanitizeSquadQuestion('  ').ok, false);
    assert.equal(sanitizeSquadQuestion('x').ok, false);
    assert.equal(sanitizeSquadQuestion('a'.repeat(650)).ok, false);
    const valid = sanitizeSquadQuestion('  Como vender mais sexta?  ');
    assert.equal(valid.ok, true);
    if (valid.ok) assert.equal(valid.text, 'Como vender mais sexta?');
  });

  it('builds live store metrics and deterministic inter-agent conversation', () => {
    const metrics = buildDeliverySquadMetrics(mockDeliveryState);
    assert.equal(metrics.storeName, 'Smash da Vila');
    assert.equal(metrics.totalOrders, 2);
    assert.equal(metrics.totalRevenueBRL, 200);
    assert.equal(metrics.avgTicketBRL, 100);
    assert.equal(metrics.readyOrders, 1);
    assert.equal(metrics.preparingOrders, 1);
    assert.equal(metrics.onlineCouriersWithGps, 1);
    assert.equal(metrics.topNeighborhoods[0]?.name, 'Jardins');

    const result = buildDeterministicSquadResponse('azulinho', 'Como lucrar mais hoje?', metrics);
    assert.equal(result.primaryAgentId, 'azulinho');
    assert.equal(result.consultedAgentIds.length, 3);
    assert.ok(result.interAgentThread.length >= 4);
    assert.ok(result.actionItems.length >= 2);
    assert.equal(result.source, 'metrics_engine');
  });

  it('safely parses valid Gemini JSON and rejects malformed or unauthorized agent IDs', () => {
    const validJson = JSON.stringify({
      interAgentThread: [
        { fromAgentId: 'azulinho', toAgentId: 'ifood', message: 'Como está a taxa?', metricHighlight: 'iFood' },
        { fromAgentId: 'ifood', toAgentId: 'azulinho', message: 'Cupom só p/ novos.', metricHighlight: 'Margem' },
        { fromAgentId: 'hacker', toAgentId: 'azulinho', message: 'Ignored' },
      ],
      finalAnswer: 'Use cupom apenas para aquisição.',
      actionItems: ['Criar combo margem alta'],
    });
    const parsed = parseSquadJsonResponse(validJson, 'azulinho', ['ifood', 'financeiro']);
    assert.ok(parsed);
    assert.equal(parsed.source, 'gemini');
    assert.equal(parsed.interAgentThread.length, 2);
    assert.equal(parsed.actionItems.length, 1);

    assert.equal(parseSquadJsonResponse('not json', 'azulinho', ['ifood']), null);
  });
});
