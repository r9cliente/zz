import test from 'node:test';
import assert from 'node:assert/strict';
import type { Lead } from './consortium';
import {
  applySimulatorLevers,
  computePredictiveClosingSummary,
  predictLeadClosing,
  type SimulatorLeverId,
} from './predictiveClosing';

const NOW_MS = Date.parse('2026-12-23T14:00:00.000Z');

function makeLead(overrides: Partial<Lead>): Lead {
  return {
    id: overrides.id ?? 'l-default',
    name: overrides.name ?? 'Lead Teste',
    phone: overrides.phone ?? '5511999990000',
    category: overrides.category ?? 'Produto',
    creditAmount: overrides.creditAmount ?? 2000,
    termMonths: overrides.termMonths ?? 12,
    stage: overrides.stage ?? 'qualificado',
    aiPaused: overrides.aiPaused ?? false,
    lastInteraction: overrides.lastInteraction ?? 'Agora',
    notes: overrides.notes ?? '',
    messages: overrides.messages ?? [],
    ...overrides,
  };
}

test('predictLeadClosing ranks hot PIX buyer with fast replies well above stalled price-objection lead', () => {
  const hotLead = makeLead({
    id: 'l-hot',
    name: 'Larissa Gomes',
    stage: 'proposta',
    creditAmount: 5000,
    messages: [
      { id: 'm1', sender: 'cliente', text: 'Gostei da proposta, qual o pix para pagar agora?', timestamp: '2026-12-23T13:30:00.000Z' },
      { id: 'm2', sender: 'ia', text: 'Segue a chave PIX!', timestamp: '2026-12-23T13:32:00.000Z' },
      { id: 'm3', sender: 'cliente', text: 'Vou fechar ainda hoje, obrigado!', timestamp: '2026-12-23T13:35:00.000Z' },
    ],
  });

  const stalledLead = makeLead({
    id: 'l-cold',
    name: 'Carlos Mendes',
    stage: 'novo',
    creditAmount: 5000,
    messages: [
      { id: 'm4', sender: 'cliente', text: 'Achei muito caro, vou pensar e depois te aviso', timestamp: '2026-12-10T10:00:00.000Z' },
      { id: 'm5', sender: 'corretor', text: 'Podemos ajustar a condição se precisar.', timestamp: '2026-12-10T18:00:00.000Z' },
    ],
  });

  const hotPred = predictLeadClosing(hotLead, { nowMs: NOW_MS });
  const coldPred = predictLeadClosing(stalledLead, { nowMs: NOW_MS });

  assert.ok(hotPred.probabilityPct >= 75, `expected hot >= 75, got ${hotPred.probabilityPct}`);
  assert.equal(hotPred.horizon, '7d');
  assert.equal(hotPred.waitingReply, true);
  assert.equal(hotPred.avgResponseMin, 2);
  assert.ok(hotPred.signals.some((s) => s.id === 'pix_payment_ask'));
  assert.ok(hotPred.signals.some((s) => s.id === 'closing_commitment'));

  assert.ok(coldPred.probabilityPct <= 25, `expected cold <= 25, got ${coldPred.probabilityPct}`);
  assert.equal(coldPred.horizon, 'risco');
  assert.ok(coldPred.signals.some((s) => s.id === 'price_pushback'));
  assert.ok(coldPred.signals.some((s) => s.id === 'delay_stall'));
});

test('predictLeadClosing uses audio transcripts and ignores internal notes', () => {
  const lead = makeLead({
    id: 'l-audio',
    stage: 'simulacao',
    messages: [
      {
        id: 'm1',
        sender: 'cliente',
        text: '[Áudio]',
        mediaType: 'audio',
        transcript: 'Pode fechar, manda o pix que vou pagar agora',
        timestamp: '2026-12-23T13:50:00.000Z',
      },
      {
        id: 'm2',
        sender: 'corretor',
        text: 'muito caro cliente disse antes',
        isInternalNote: true,
        timestamp: '2026-12-23T13:51:00.000Z',
      },
    ],
  });

  const pred = predictLeadClosing(lead, { nowMs: NOW_MS });
  assert.equal(pred.messageCount, 1);
  assert.ok(pred.signals.some((s) => s.id === 'pix_payment_ask'));
  assert.ok(pred.signals.some((s) => s.id === 'rich_media_shared'));
  assert.ok(!pred.signals.some((s) => s.id === 'price_pushback'));
});

test('computePredictiveClosingSummary builds calibrated scenarios, horizons, factors and simulator deltas', () => {
  const leads: Lead[] = [
    makeLead({
      id: 'w1',
      stage: 'fechado',
      creditAmount: 3000,
    }),
    makeLead({
      id: 'lost1',
      stage: 'qualificado',
      tags: ['perdido'],
      creditAmount: 2000,
    }),
    makeLead({
      id: 'o1',
      name: 'Ana',
      stage: 'proposta',
      creditAmount: 4000,
      messages: [
        { id: '1', sender: 'cliente', text: 'Qual o pix? Quero fechar hoje', timestamp: '2026-12-23T13:40:00.000Z' },
      ],
    }),
    makeLead({
      id: 'o2',
      name: 'Bruno',
      stage: 'simulacao',
      creditAmount: 3000,
      messages: [
        { id: '2', sender: 'cliente', text: 'Achei caro, tem concorrente mais barato', timestamp: '2026-12-22T10:00:00.000Z' },
        { id: '3', sender: 'ia', text: 'Entendo! Temos garantia completa.', timestamp: '2026-12-22T12:00:00.000Z' },
      ],
    }),
  ];

  const summary = computePredictiveClosingSummary({ leads, nowMs: NOW_MS });
  assert.equal(summary.closedLeadsCount, 1);
  assert.equal(summary.lostLeadsCount, 1);
  assert.equal(summary.historicalWinRatePct, 50);
  assert.equal(summary.totalOpenLeads, 2);
  assert.equal(summary.openPipelineBRL, 7000);
  assert.ok(summary.scenarios.conservadorBRL <= summary.scenarios.baseBRL);
  assert.ok(summary.scenarios.baseBRL <= summary.scenarios.otimistaBRL);
  assert.ok(summary.positiveFactors.length > 0);
  assert.ok(summary.frictionFactors.length > 0);

  const active = new Set<SimulatorLeverId>(['fast_response', 'price_objection_playbook']);
  const sim = applySimulatorLevers(summary, active);
  assert.ok(sim.deltaBRL > 0);
  assert.ok(sim.simulatedExpectedBRL > summary.scenarios.baseBRL);
  assert.ok(sim.simulatedExpectedBRL <= summary.openPipelineBRL);
});
