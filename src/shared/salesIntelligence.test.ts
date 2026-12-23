import assert from 'node:assert/strict';
import test from 'node:test';
import type { Invoice, Lead } from './consortium.js';
import {
  computeSalesIntelligence,
  getSalesGoalStorageKey,
  parseSalesGoalBRL,
  scoreLeadOpportunity,
} from './salesIntelligence.js';

const NOW = Date.parse('2026-12-23T12:00:00Z');
const hoursAgoIso = (h: number) => new Date(NOW - h * 3_600_000).toISOString();

function makeLead(overrides: Partial<Lead>): Lead {
  return {
    id: 'l1',
    name: 'Pedro Alves',
    phone: '5511999990001',
    category: 'geral',
    creditAmount: 1000,
    termMonths: 1,
    stage: 'novo',
    aiPaused: false,
    lastInteraction: '',
    notes: '',
    messages: [],
    ...overrides,
  };
}

test('sales goal storage helpers sanitize tenant id and numeric values', () => {
  assert.equal(getSalesGoalStorageKey('tenant/1!'), 'vendazap-sales-goal:tenant1');
  assert.equal(parseSalesGoalBRL('25000'), 25000);
  assert.equal(parseSalesGoalBRL('-10', 12000), 12000);
  assert.equal(parseSalesGoalBRL('abc', 12000), 12000);
});

test('scoreLeadOpportunity ranks hot buyer ready for PIX above cold new lead', () => {
  const hot = scoreLeadOpportunity(
    makeLead({
      id: 'hot',
      stage: 'proposta',
      creditAmount: 12000,
      messages: [
        { id: 'm1', sender: 'cliente', text: 'Qual o valor e prazo de entrega?', timestamp: hoursAgoIso(10) },
        { id: 'm2', sender: 'ia', text: 'R$ 12.000, envio em 2 dias.', timestamp: hoursAgoIso(9) },
        { id: 'm3', sender: 'cliente', text: 'Quero fechar hoje, manda o pix por favor!', timestamp: hoursAgoIso(2) },
      ],
    }),
    NOW,
  );
  const cold = scoreLeadOpportunity(
    makeLead({ id: 'cold', stage: 'novo', creditAmount: 200, messages: [] }),
    NOW,
  );

  assert.equal(hot.temperature, 'quente');
  assert.ok(hot.score >= 70);
  assert.equal(hot.waitingReply, true);
  assert.equal(hot.weightedValueBRL, Math.round(12000 * 0.7));
  assert.equal(cold.temperature, 'frio');
  assert.ok(hot.score > cold.score);
});

test('computeSalesIntelligence aggregates forecast, paid/pending invoices, recurring risks, and objection topics', () => {
  const leads: Lead[] = [
    makeLead({
      id: 'l-prop',
      name: 'Julia',
      stage: 'proposta',
      creditAmount: 10000,
      messages: [
        { id: 'm1', sender: 'cliente', text: 'Achei caro, tem desconto no pix?', timestamp: hoursAgoIso(3) },
      ],
    }),
    makeLead({
      id: 'l-qual',
      name: 'Lucas',
      stage: 'qualificado',
      creditAmount: 4000,
      messages: [
        { id: 'm2', sender: 'cliente', text: 'Qual o prazo de entrega e garantia?', timestamp: hoursAgoIso(5) },
      ],
    }),
    makeLead({
      id: 'l-closed-old',
      name: 'Roberto',
      stage: 'fechado',
      creditAmount: 2000,
      lastClientMessageAt: hoursAgoIso(24 * 75),
    }),
  ];

  const invoices: Invoice[] = [
    {
      id: 'i1',
      leadId: 'l-closed-old',
      customerName: 'Roberto',
      description: 'Plano Mensal',
      amount: 2000,
      dueDate: hoursAgoIso(24 * 75),
      paidAt: hoursAgoIso(24 * 75),
      status: 'pago',
      pixCode: '',
      boletoLine: '',
    },
    {
      id: 'i2',
      leadId: 'l-prop',
      customerName: 'Julia',
      description: 'Sinal',
      amount: 1500,
      dueDate: hoursAgoIso(-24 * 3),
      status: 'pendente',
      pixCode: '',
      boletoLine: '',
    },
  ];

  const summary = computeSalesIntelligence({ leads, invoices, nowMs: NOW });

  assert.equal(summary.realizedPaidBRL, 2000);
  assert.equal(summary.pendingInvoicesBRL, 1500);
  assert.equal(summary.pendingInvoicesCount, 1);
  assert.equal(summary.pipelineOpenBRL, 14000);
  assert.equal(summary.weightedForecastBRL, 8000); // 10000*0.7 + 4000*0.25
  assert.equal(summary.projectedTotalBRL, 10000);
  assert.equal(summary.inactiveRecurringCount, 1);
  assert.ok(summary.objectionInsights.some((t) => t.id === 'preco_desconto' && t.count === 1));
  assert.ok(summary.objectionInsights.some((t) => t.id === 'prazo_entrega' && t.count === 1));
});
