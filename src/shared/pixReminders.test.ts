import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Invoice, Lead } from './consortium.js';
import {
  collectLeadGeoFilterOptions,
  computeAutoResumeAiDecision,
  computePixReminderInfo,
  extractLeadGeoAndDoc,
  filterLeadsByCrmGeoAndDoc,
  parseAutoResumeMinutes,
  pickMostUrgentUnpaidInvoice,
} from './pixReminders.js';

function makeLead(overrides: Partial<Lead> = {}): Lead {
  return {
    id: 'l-1',
    name: 'Maria Silva',
    phone: '5511999990000',
    category: 'imovel',
    creditAmount: 200000,
    termMonths: 180,
    stage: 'proposta',
    aiPaused: false,
    lastInteraction: '10:00',
    notes: '',
    messages: [],
    ...overrides,
  };
}

function makeInvoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: 'FAT-001',
    leadId: 'l-1',
    customerName: 'Maria Silva',
    description: 'Entrada consórcio',
    amount: 1500,
    dueDate: '2026-12-28',
    status: 'pendente',
    pixCode: '00020126580014BR.GOV.BCB.PIX',
    boletoLine: '',
    ...overrides,
  };
}

describe('parseAutoResumeMinutes', () => {
  it('accepts valid presets and defaults invalid values to 0', () => {
    assert.equal(parseAutoResumeMinutes('10'), 10);
    assert.equal(parseAutoResumeMinutes(30), 30);
    assert.equal(parseAutoResumeMinutes('60'), 60);
    assert.equal(parseAutoResumeMinutes('15'), 0);
    assert.equal(parseAutoResumeMinutes(undefined), 0);
  });
});

describe('computeAutoResumeAiDecision', () => {
  const now = Date.parse('2026-12-28T12:00:00.000Z');

  it('does not resume when disabled or AI is already active', () => {
    const paused = makeLead({ aiPaused: true, waitingSinceIso: '2026-12-28T11:00:00.000Z' });
    assert.equal(computeAutoResumeAiDecision(paused, 0, now).shouldResume, false);
    assert.equal(
      computeAutoResumeAiDecision(makeLead({ aiPaused: false }), 10, now).shouldResume,
      false,
    );
  });

  it('computes remaining minutes while waiting and triggers resume once threshold passes', () => {
    const waiting15 = makeLead({
      aiPaused: true,
      lastOperatorReplyAt: '2026-12-28T11:45:00.000Z',
    });
    const pending = computeAutoResumeAiDecision(waiting15, 30, now);
    assert.equal(pending.shouldResume, false);
    assert.equal(pending.elapsedMinutes, 15);
    assert.equal(pending.remainingMinutes, 15);

    const overdue = makeLead({
      aiPaused: true,
      lastOperatorReplyAt: '2026-12-28T11:25:00.000Z',
    });
    const trigger = computeAutoResumeAiDecision(overdue, 30, now);
    assert.equal(trigger.shouldResume, true);
    assert.equal(trigger.elapsedMinutes, 35);
    assert.equal(trigger.remainingMinutes, 0);
  });

  it('skips closed leads even when paused', () => {
    const closed = makeLead({
      aiPaused: true,
      stage: 'fechado',
      waitingSinceIso: '2026-12-28T09:00:00.000Z',
    });
    assert.equal(computeAutoResumeAiDecision(closed, 10, now).shouldResume, false);
  });
});

describe('computePixReminderInfo & pickMostUrgentUnpaidInvoice', () => {
  const now = new Date(2026, 11, 28, 12, 0, 0).getTime(); // 2026-12-28 local

  it('classifies overdue, due today, upcoming, future, and paid invoices', () => {
    const overdue = computePixReminderInfo(
      makeInvoice({ dueDate: '2026-12-25', status: 'vencido' }),
      'Maria Silva',
      now,
    );
    assert.equal(overdue.status, 'vencido');
    assert.equal(overdue.isUrgent, true);
    assert.match(overdue.badgeLabel, /Vencida há 3d/);
    assert.match(overdue.messageText, /PIX Copia e Cola/);

    const today = computePixReminderInfo(
      makeInvoice({ dueDate: '28/12/2026', status: 'pendente' }),
      'Maria Silva',
      now,
    );
    assert.equal(today.status, 'vence_hoje');
    assert.equal(today.isUrgent, true);
    assert.equal(today.badgeLabel, 'Vence hoje');

    const soon = computePixReminderInfo(
      makeInvoice({ dueDate: '2026-12-30', status: 'pendente' }),
      'Maria Silva',
      now,
    );
    assert.equal(soon.status, 'vence_em_breve');
    assert.equal(soon.badgeLabel, 'Vence em 2d');

    const paid = computePixReminderInfo(
      makeInvoice({ status: 'pago' }),
      'Maria Silva',
      now,
    );
    assert.equal(paid.status, 'pago');
    assert.equal(paid.isUrgent, false);
  });

  it('selects the most urgent unpaid invoice', () => {
    const picked = pickMostUrgentUnpaidInvoice(
      [
        makeInvoice({ id: 'F-PAID', status: 'pago', dueDate: '2026-12-01' }),
        makeInvoice({ id: 'F-FUTURE', status: 'pendente', dueDate: '2027-01-10' }),
        makeInvoice({ id: 'F-TODAY', status: 'pendente', dueDate: '2026-12-28' }),
        makeInvoice({ id: 'F-OVERDUE', status: 'vencido', dueDate: '2026-12-26' }),
      ],
      now,
    );
    assert.equal(picked?.invoice.id, 'F-OVERDUE');
  });
});

describe('CRM geo, CPF/CNPJ validity, and handoff filters', () => {
  const leads: Lead[] = [
    makeLead({
      id: 'a',
      name: 'Ana SP',
      customFields: {
        cidade: 'São Paulo',
        bairro: 'Pinheiros',
        cpf: '52998224725', // valid CPF
      },
      aiPaused: true,
    }),
    makeLead({
      id: 'b',
      name: 'Bruno RJ',
      customFields: {
        cidade: 'Rio de Janeiro',
        bairro: 'Botafogo',
        cpf: '111.111.111-11', // invalid CPF
      },
      aiPaused: false,
    }),
    makeLead({
      id: 'c',
      name: 'Carla Empresa',
      customFields: {
        cidade: 'São Paulo',
        bairro: 'Moema',
        cnpj: '11.222.333/0001-81', // valid CNPJ
      },
      aiPaused: false,
      stage: 'qualificado',
    }),
  ];

  it('extracts structured location and valid document metadata', () => {
    const infoA = extractLeadGeoAndDoc(leads[0]);
    assert.equal(infoA.city, 'São Paulo');
    assert.equal(infoA.neighborhood, 'Pinheiros');
    assert.equal(infoA.hasValidCpf, true);
    assert.equal(infoA.hasValidDoc, true);

    const infoB = extractLeadGeoAndDoc(leads[1]);
    assert.equal(infoB.hasValidDoc, false);

    const infoC = extractLeadGeoAndDoc(leads[2]);
    assert.equal(infoC.hasValidCnpj, true);
    assert.equal(infoC.docKind, 'cnpj');
  });

  it('collects unique sorted filter options and filters cleanly', () => {
    const opts = collectLeadGeoFilterOptions(leads);
    assert.deepEqual(opts.cities, ['Rio de Janeiro', 'São Paulo']);
    assert.deepEqual(opts.neighborhoods, ['Botafogo', 'Moema', 'Pinheiros']);

    assert.deepEqual(
      filterLeadsByCrmGeoAndDoc(leads, {
        city: 'São Paulo',
        neighborhood: 'todos',
        onlyValidDoc: true,
        onlyHandoff: false,
      }).map((l) => l.id),
      ['a', 'c'],
    );

    assert.deepEqual(
      filterLeadsByCrmGeoAndDoc(leads, {
        city: 'todas',
        neighborhood: 'todos',
        onlyValidDoc: false,
        onlyHandoff: true,
      }).map((l) => l.id),
      ['a'],
    );
  });
});
