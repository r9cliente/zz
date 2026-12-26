import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SUPPORT_MACROS,
  computeTicketQueueMetrics,
  evaluateTicketSla,
  filterAndSortTickets,
  validateNewTicketInput,
  validateTicketMessageInput,
  type SupportTicket,
} from './supportTickets';

const BASE_NOW = Date.parse('2026-12-26T12:00:00.000Z');

function makeTicket(overrides: Partial<SupportTicket>): SupportTicket {
  return {
    id: 't-1',
    code: 'SUP-1001',
    subject: 'Dúvida geral',
    tenantName: 'Loja Teste',
    contactName: 'João',
    channel: 'whatsapp',
    category: 'whatsapp',
    priority: 'media',
    status: 'aberto',
    assignedCollaboratorId: null,
    assignedCollaboratorName: null,
    slaMinutesLimit: 60,
    createdAt: '2026-12-26T11:30:00.000Z',
    updatedAt: '2026-12-26T11:30:00.000Z',
    messages: [],
    ...overrides,
  };
}

test('evaluateTicketSla classifies ok, atencao, estourado, and cumprido states accurately', () => {
  const ok = evaluateTicketSla(
    makeTicket({ slaMinutesLimit: 120, createdAt: '2026-12-26T11:30:00.000Z' }),
    BASE_NOW,
  );
  assert.equal(ok.state, 'ok');
  assert.equal(ok.minutesRemaining, 90);

  const warn = evaluateTicketSla(
    makeTicket({ slaMinutesLimit: 40, createdAt: '2026-12-26T11:30:00.000Z' }),
    BASE_NOW,
  );
  assert.equal(warn.state, 'atencao');
  assert.equal(warn.minutesRemaining, 10);

  const overdue = evaluateTicketSla(
    makeTicket({ slaMinutesLimit: 20, createdAt: '2026-12-26T11:30:00.000Z' }),
    BASE_NOW,
  );
  assert.equal(overdue.state, 'estourado');
  assert.equal(overdue.minutesRemaining, -10);

  const met = evaluateTicketSla(
    makeTicket({
      status: 'resolvido',
      slaMinutesLimit: 60,
      createdAt: '2026-12-26T11:00:00.000Z',
      resolvedAt: '2026-12-26T11:45:00.000Z',
    }),
    BASE_NOW,
  );
  assert.equal(met.state, 'cumprido');
});

test('filterAndSortTickets orders urgent and SLA-tight tickets first and computes queue KPIs', () => {
  const list: SupportTicket[] = [
    makeTicket({ id: 't1', priority: 'baixa', status: 'aberto', slaMinutesLimit: 240 }),
    makeTicket({
      id: 't2',
      priority: 'urgente',
      status: 'em_atendimento',
      assignedCollaboratorId: 'sup-a',
      slaMinutesLimit: 20,
    }),
    makeTicket({ id: 't3', priority: 'alta', status: 'aberto', slaMinutesLimit: 40 }),
    makeTicket({
      id: 't4',
      priority: 'media',
      status: 'resolvido',
      resolvedAt: '2026-12-26T11:50:00.000Z',
    }),
  ];

  const all = filterAndSortTickets(list, { queue: 'todos' }, BASE_NOW);
  assert.deepEqual(
    all.map((t) => t.id),
    ['t2', 't3', 't1'],
  );

  const mine = filterAndSortTickets(list, { queue: 'meus', collaboratorId: 'sup-a' }, BASE_NOW);
  assert.deepEqual(
    mine.map((t) => t.id),
    ['t2'],
  );

  const unassigned = filterAndSortTickets(list, { queue: 'sem_dono' }, BASE_NOW);
  assert.equal(unassigned.length, 2);

  const metrics = computeTicketQueueMetrics(list, 'sup-a', BASE_NOW);
  assert.equal(metrics.totalOpen, 3);
  assert.equal(metrics.mineOpen, 1);
  assert.equal(metrics.unassignedOpen, 2);
  assert.equal(metrics.resolvedCount, 1);
  assert.equal(metrics.slaRiskCount, 2);
});

test('validators reject invalid ticket/message payloads and macros are populated', () => {
  assert.ok(DEFAULT_SUPPORT_MACROS.length >= 5);
  assert.equal(validateNewTicketInput({ subject: 'Oi', tenantName: '' }).ok, false);
  assert.equal(
    validateNewTicketInput({
      subject: 'QR Code não carrega',
      tenantName: 'Clínica Sol',
      contactName: 'Paula',
      channel: 'whatsapp',
      category: 'whatsapp',
      priority: 'alta',
      initialMessage: 'Ao abrir a tela de sessões o QR expira antes de escanear.',
    }).ok,
    true,
  );
  assert.equal(
    validateTicketMessageInput({ authorType: 'colaborador', authorId: '', body: 'Oi' }).ok,
    false,
  );
  assert.equal(
    validateTicketMessageInput({
      authorType: 'nota_interna',
      authorId: 'sup-a',
      body: 'Conferir logs do container.',
    }).ok,
    true,
  );
});
