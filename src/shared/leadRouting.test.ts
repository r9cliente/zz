import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLeadRoutingPlan,
  buildSwarmTopologyData,
  computeLoadBalanceScore,
  extractLeadRegionProfile,
  scoreLeadUrgency,
  seedAttendantsFromLeads,
  validateRoutingApplyInput,
  type RoutingAttendantConfig,
} from './leadRouting';
import type { Lead } from './consortium';

const NOW_MS = Date.parse('2026-12-29T12:00:00.000Z');

function makeLead(overrides: Partial<Lead> & { id: string; name: string }): Lead {
  return {
    phone: '5511999990000',
    category: 'delivery',
    creditAmount: 5000,
    termMonths: 12,
    stage: 'novo',
    aiPaused: false,
    lastInteraction: 'agora',
    notes: '',
    messages: [],
    ...overrides,
  };
}

function makeAttendants(): RoutingAttendantConfig[] {
  return [
    { id: 'a1', name: 'Ana', available: true, maxCapacity: 5, weight: 2, skills: ['vip', 'proposta'], senior: true },
    { id: 'a2', name: 'Bruno', available: true, maxCapacity: 5, weight: 1, skills: ['delivery', 'novo'], senior: false },
    { id: 'a3', name: 'Carla', available: true, maxCapacity: 5, weight: 1, skills: ['clinica'], senior: false },
  ];
}

describe('leadRouting smart dispatch engine', () => {
  it('scores critical SLA + aiPaused + proposal leads above fresh leads', () => {
    const criticalLead = makeLead({
      id: 'l1',
      name: 'Cliente Urgente',
      stage: 'proposta',
      aiPaused: true,
      creditAmount: 60000,
      waitingSinceIso: new Date(NOW_MS - 90 * 60_000).toISOString(),
      messages: [
        {
          id: 'm1',
          sender: 'cliente',
          text: 'Aguardando retorno da proposta',
          timestamp: 'há 90 min',
        },
      ],
    });
    const freshLead = makeLead({ id: 'l2', name: 'Novo Lead', stage: 'novo', creditAmount: 2000 });

    const uCrit = scoreLeadUrgency(criticalLead, { warningMinutes: 15, criticalMinutes: 60 }, NOW_MS);
    const uFresh = scoreLeadUrgency(freshLead, { warningMinutes: 15, criticalMinutes: 60 }, NOW_MS);

    assert.equal(uCrit.level, 'critico');
    assert.equal(uCrit.slaLevel, 'critical');
    assert.ok(uCrit.score > uFresh.score + 40);
  });

  it('distributes unassigned leads using balanced lowest load and respects maxCapacity & availability', () => {
    const attendants: RoutingAttendantConfig[] = [
      { id: 'a1', name: 'Ana', available: true, maxCapacity: 2, weight: 1, skills: [] },
      { id: 'a2', name: 'Bruno', available: false, maxCapacity: 5, weight: 1, skills: [] },
    ];
    const leads = [
      makeLead({ id: 'l1', name: 'Lead 1', assignee: 'Ana' }),
      makeLead({ id: 'l2', name: 'Lead 2' }),
      makeLead({ id: 'l3', name: 'Lead 3' }),
    ];

    const plan = buildLeadRoutingPlan({
      leads,
      attendants,
      config: {
        strategy: 'balanceado',
        scope: 'unassigned_only',
        respectCapacity: true,
        highValueThresholdBRL: 15000,
        prioritizeWaitingReply: true,
      },
      nowMs: NOW_MS,
    });

    assert.equal(plan.assignments.length, 1);
    assert.equal(plan.assignments[0].targetAssignee, 'Ana');
    assert.equal(plan.unrouted.length, 1);
  });

  it('routes leads by skill affinity when strategy is afinidade', () => {
    const leads = [
      makeLead({ id: 'l1', name: 'Clínica Alpha', category: 'clinica', tags: [] }),
      makeLead({ id: 'l2', name: 'Pedido Beta', category: 'delivery', tags: [] }),
    ];
    const plan = buildLeadRoutingPlan({
      leads,
      attendants: makeAttendants(),
      config: {
        strategy: 'afinidade',
        scope: 'unassigned_only',
        respectCapacity: true,
        highValueThresholdBRL: 15000,
        prioritizeWaitingReply: true,
      },
      nowMs: NOW_MS,
    });

    const clinica = plan.assignments.find((a) => a.leadId === 'l1');
    const delivery = plan.assignments.find((a) => a.leadId === 'l2');
    assert.equal(clinica?.targetAssignee, 'Carla');
    assert.equal(clinica?.skillMatched, true);
    assert.equal(delivery?.targetAssignee, 'Bruno');
  });

  it('routes VIP high-value proposals to senior attendant under valor_prioritario', () => {
    const leads = [
      makeLead({ id: 'l1', name: 'Big Deal', stage: 'proposta', creditAmount: 120000 }),
    ];
    const plan = buildLeadRoutingPlan({
      leads,
      attendants: makeAttendants(),
      config: {
        strategy: 'valor_prioritario',
        scope: 'unassigned_only',
        respectCapacity: true,
        highValueThresholdBRL: 15000,
        prioritizeWaitingReply: true,
      },
      nowMs: NOW_MS,
    });
    assert.equal(plan.assignments[0]?.targetAssignee, 'Ana');
  });

  it('rebalances overloaded queues while skipping closed and lost leads', () => {
    const leads = [
      makeLead({ id: 'l1', name: 'A', assignee: 'Ana' }),
      makeLead({ id: 'l2', name: 'B', assignee: 'Ana' }),
      makeLead({ id: 'l3', name: 'C', assignee: 'Ana' }),
      makeLead({ id: 'l4', name: 'D', assignee: 'Ana' }),
      makeLead({ id: 'l5', name: 'Closed', assignee: 'Ana', stage: 'fechado' }),
      makeLead({ id: 'l6', name: 'Lost', assignee: 'Ana', tags: ['perdido'] }),
    ];
    const plan = buildLeadRoutingPlan({
      leads,
      attendants: makeAttendants(),
      config: {
        strategy: 'balanceado',
        scope: 'rebalance_all',
        respectCapacity: true,
        highValueThresholdBRL: 15000,
        prioritizeWaitingReply: true,
      },
      nowMs: NOW_MS,
    });
    assert.ok(plan.metrics.balanceScoreAfter >= plan.metrics.balanceScoreBefore);
    assert.ok(!plan.assignments.some((a) => a.leadId === 'l5' || a.leadId === 'l6'));
    assert.equal(computeLoadBalanceScore([2, 2, 2]), 100);
  });

  it('seeds attendants from leads and validates apply payload strictly', () => {
    const seeded = seedAttendantsFromLeads(
      [makeLead({ id: 'l1', name: 'X', assignee: 'Maria' })],
      'João',
    );
    assert.equal(seeded.length, 2);

    assert.equal(validateRoutingApplyInput({ strategy: 'balanceado', assignments: [] }).ok, false);
    const valid = validateRoutingApplyInput({
      strategy: 'regiao_especialidade',
      assignments: [{ leadId: 'l1', assignee: 'Maria\u0007', reason: 'Região SP + skill' }],
    });
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.equal(valid.value.strategy, 'regiao_especialidade');
      assert.equal(valid.value.assignments[0].assignee, 'Maria');
    }
  });

  it('extracts region from customFields and DDD fallback', () => {
    const cfLead = makeLead({
      id: 'r1',
      name: 'Curitiba Lead',
      phone: '5541999991111',
      customFields: { cidade: 'Curitiba', uf: 'PR' },
    });
    const dddLead = makeLead({
      id: 'r2',
      name: 'Recife DDD',
      phone: '5581998887777',
    });

    const p1 = extractLeadRegionProfile(cfLead);
    const p2 = extractLeadRegionProfile(dddLead);

    assert.equal(p1.city, 'Curitiba');
    assert.equal(p1.uf, 'PR');
    assert.equal(p1.macroRegion, 'Sul');
    assert.equal(p2.uf, 'PE');
    assert.equal(p2.macroRegion, 'Nordeste');
    assert.equal(p2.ddd, '81');
  });

  it('routes by combined region + specialty and enforces strictRegionMode', () => {
    const attendants: RoutingAttendantConfig[] = [
      { id: 'a1', name: 'Sul Tech', available: true, maxCapacity: 5, weight: 1, skills: ['clinica'], regions: ['PR', 'Sul'] },
      { id: 'a2', name: 'Nordeste Sales', available: true, maxCapacity: 5, weight: 1, skills: ['delivery'], regions: ['PE', 'Nordeste'] },
    ];
    const leads = [
      makeLead({ id: 'l1', name: 'Odonto PR', category: 'clinica', phone: '5541988881111', customFields: { cidade: 'Curitiba', uf: 'PR' } }),
      makeLead({ id: 'l2', name: 'Bistro PE', category: 'delivery', phone: '5581977772222' }),
      makeLead({ id: 'l3', name: 'Lead AM', category: 'delivery', phone: '5592966663333' }),
    ];

    const plan = buildLeadRoutingPlan({
      leads,
      attendants,
      config: {
        strategy: 'regiao_especialidade',
        scope: 'unassigned_only',
        respectCapacity: true,
        highValueThresholdBRL: 15000,
        prioritizeWaitingReply: true,
        preferRegionMatch: true,
        strictRegionMode: true,
      },
      nowMs: NOW_MS,
    });

    const pr = plan.assignments.find((a) => a.leadId === 'l1');
    const pe = plan.assignments.find((a) => a.leadId === 'l2');
    assert.equal(pr?.targetAssignee, 'Sul Tech');
    assert.equal(pr?.regionMatched, true);
    assert.equal(pr?.skillMatched, true);
    assert.equal(pe?.targetAssignee, 'Nordeste Sales');
    assert.equal(pe?.regionMatched, true);
    assert.equal(plan.unrouted.length, 1);
    assert.equal(plan.unrouted[0].leadId, 'l3');
    assert.equal(plan.metrics.regionMatchedCount, 2);

    const swarm = buildSwarmTopologyData(plan);
    assert.equal(swarm.nodes.length, 2);
    assert.equal(swarm.links.filter((l) => l.active).length, 2);
    assert.equal(swarm.nodes[0].clusterLeads.length, 1);
  });
});
