import test from 'node:test';
import assert from 'node:assert/strict';
import type { Lead } from './consortium.js';
import {
  buildLeadDocumentStatus,
  buildLeadPrefillFromQuery,
  computeHandoffAlerts,
  formatCepMask,
} from './handoffAlerts.js';

function makeLead(overrides: Partial<Lead>): Lead {
  return {
    id: 'l-1',
    name: 'Lead Teste',
    phone: '+55 11 99999-0000',
    category: 'geral',
    creditAmount: 1000,
    termMonths: 12,
    stage: 'novo',
    aiPaused: false,
    lastInteraction: 'Hoje, 10:00',
    notes: '',
    messages: [
      { id: 'm1', sender: 'cliente', text: 'Oi', timestamp: '10:00' },
    ],
    ...overrides,
  };
}

test('computeHandoffAlerts prioritizes paused+waiting over unanswered critical and warning', () => {
  const now = Date.parse('2026-12-28T12:00:00Z');
  const leads: Lead[] = [
    makeLead({
      id: 'closed',
      name: 'Fechado',
      stage: 'fechado',
      aiPaused: true,
    }),
    makeLead({
      id: 'paused-only',
      name: 'Pausado Respondido',
      aiPaused: true,
      messages: [{ id: 'm', sender: 'corretor', text: 'Certo', timestamp: '11:55' }],
    }),
    makeLead({
      id: 'warn-wait',
      name: 'Aguardando 20m',
      aiPaused: false,
      waitingSinceIso: new Date(now - 20 * 60_000).toISOString(),
    }),
    makeLead({
      id: 'crit-wait',
      name: 'Critico 90m',
      aiPaused: false,
      waitingSinceIso: new Date(now - 90 * 60_000).toISOString(),
    }),
    makeLead({
      id: 'paused-wait',
      name: 'Pausado Aguardando',
      aiPaused: true,
      waitingSinceIso: new Date(now - 12 * 60_000).toISOString(),
    }),
  ];

  const summary = computeHandoffAlerts(leads, { warningMinutes: 15, criticalMinutes: 60 }, now);
  assert.equal(summary.total, 4);
  assert.equal(summary.aiPausedCount, 2);
  assert.equal(summary.criticalCount, 2);
  assert.equal(summary.items[0]?.leadId, 'paused-wait');
  assert.equal(summary.items[1]?.leadId, 'crit-wait');
  assert.equal(summary.items[2]?.leadId, 'warn-wait');
  assert.equal(summary.items[3]?.leadId, 'paused-only');
});

test('buildLeadPrefillFromQuery maps name, CPF/CNPJ, CEP, and phone accurately', () => {
  assert.deepEqual(buildLeadPrefillFromQuery('Larissa Gomes', 'name'), { name: 'Larissa Gomes' });
  assert.deepEqual(buildLeadPrefillFromQuery('52998224725', 'document'), { document: '529.982.247-25' });
  assert.deepEqual(buildLeadPrefillFromQuery('01310100', 'cep'), { cep: '01310-100' });
  assert.deepEqual(buildLeadPrefillFromQuery('11988887777', 'phone'), { phone: '11988887777' });
  assert.deepEqual(buildLeadPrefillFromQuery('01310100', 'all'), { cep: '01310-100' });
  assert.deepEqual(buildLeadPrefillFromQuery('52998224725', 'all'), { document: '529.982.247-25' });
  assert.deepEqual(buildLeadPrefillFromQuery('11987654321', 'all'), { phone: '11987654321' });
  assert.deepEqual(buildLeadPrefillFromQuery('Ana Paula', 'all'), { name: 'Ana Paula' });
});

test('buildLeadDocumentStatus and formatCepMask validate check digits cleanly', () => {
  assert.equal(formatCepMask('01310100'), '01310-100');
  const validCpf = buildLeadDocumentStatus('52998224725');
  assert.equal(validCpf.valid, true);
  assert.equal(validCpf.kind, 'cpf');
  assert.equal(validCpf.formatted, '529.982.247-25');

  const invalidCpf = buildLeadDocumentStatus('11111111111');
  assert.equal(invalidCpf.valid, false);
  assert.equal(invalidCpf.label, 'CPF inválido');

  const validCnpj = buildLeadDocumentStatus('11222333000181');
  assert.equal(validCnpj.valid, true);
  assert.equal(validCnpj.kind, 'cnpj');
  assert.equal(validCnpj.formatted, '11.222.333/0001-81');
});
