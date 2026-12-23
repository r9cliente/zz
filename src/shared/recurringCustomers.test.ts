import assert from 'node:assert/strict';
import test from 'node:test';
import type { Invoice, Lead } from './consortium.js';
import {
  DEFAULT_RECURRING_CUSTOMER_CONFIG,
  RECURRING_CONFIG_STORAGE_PREFIX,
  buildRecurringCustomerMessage,
  detectInactiveRecurringCustomers,
  getRecurringConfigStorageKey,
  parseRecurringCustomerConfig,
} from './recurringCustomers.js';

const NOW = Date.parse('2026-12-23T12:00:00Z');
const daysAgoIso = (days: number) => new Date(NOW - days * 86_400_000).toISOString();

function makeLead(overrides: Partial<Lead>): Lead {
  return {
    id: 'l1',
    name: 'Maria Souza',
    phone: '5511999990001',
    category: 'produtos',
    creditAmount: 500,
    termMonths: 1,
    stage: 'fechado',
    aiPaused: false,
    lastInteraction: '',
    notes: '',
    messages: [],
    ...overrides,
  };
}

function makeInvoice(overrides: Partial<Invoice>): Invoice {
  return {
    id: 'inv1',
    leadId: 'l1',
    customerName: 'Maria Souza',
    description: 'Kit Mensal Premium',
    amount: 250,
    dueDate: daysAgoIso(75),
    status: 'pago',
    pixCode: '',
    boletoLine: '',
    paidAt: daysAgoIso(75),
    ...overrides,
  };
}

test('getRecurringConfigStorageKey and parseRecurringCustomerConfig sanitize safely', () => {
  assert.equal(
    getRecurringConfigStorageKey('loja_1/bad'),
    `${RECURRING_CONFIG_STORAGE_PREFIX}loja_1bad`,
  );
  const parsed = parseRecurringCustomerConfig(
    JSON.stringify({ inactivityDays: 5, actionMode: 'invalido', minCooldownDays: 999 }),
  );
  assert.equal(parsed.inactivityDays, 15);
  assert.equal(parsed.actionMode, DEFAULT_RECURRING_CUSTOMER_CONFIG.actionMode);
  assert.equal(parsed.minCooldownDays, 90);
});

test('detectInactiveRecurringCustomers isolates recurring inactive clients, ignores active or cold leads', () => {
  const leads: Lead[] = [
    makeLead({ id: 'l-inactive-paid', name: 'Carlos Lima', stage: 'fechado' }),
    makeLead({ id: 'l-active-paid', name: 'Ana Beatriz', stage: 'fechado' }),
    makeLead({ id: 'l-cold-new', name: 'Lead Novo', stage: 'novo', lastClientMessageAt: daysAgoIso(80) }),
    makeLead({ id: 'l-vip-tag', name: 'João Fixo', stage: 'proposta', tags: ['VIP'], lastInteraction: 'há 2 meses' }),
  ];

  const invoices: Invoice[] = [
    makeInvoice({ id: 'i1', leadId: 'l-inactive-paid', paidAt: daysAgoIso(95), description: 'Manutenção Mensal', amount: 400 }),
    makeInvoice({ id: 'i2', leadId: 'l-active-paid', paidAt: daysAgoIso(10), description: 'Recarga', amount: 150 }),
  ];

  const items = detectInactiveRecurringCustomers({
    leads,
    invoices,
    config: { ...DEFAULT_RECURRING_CUSTOMER_CONFIG, inactivityDays: 45 },
    nowMs: NOW,
  });

  assert.equal(items.length, 2);
  assert.equal(items[0].leadId, 'l-inactive-paid');
  assert.equal(items[0].urgency, 'critico');
  assert.equal(items[0].monthsSkipped, 3);
  assert.equal(items[0].lastItemName, 'Manutenção Mensal');
  assert.equal(items[0].totalPaidBRL, 400);

  assert.equal(items[1].leadId, 'l-vip-tag');
  assert.equal(items[1].reasonTag, 'tag_fixo');
});

test('snooze and cooldown sort contacted customers below urgent ones', () => {
  const leads = [
    makeLead({ id: 'snoozed', name: 'Snoozed', lastClientMessageAt: daysAgoIso(120) }),
    makeLead({ id: 'ready', name: 'Ready', lastClientMessageAt: daysAgoIso(60) }),
  ];

  const items = detectInactiveRecurringCustomers({
    leads,
    invoices: [],
    config: { ...DEFAULT_RECURRING_CUSTOMER_CONFIG, inactivityDays: 45, minCooldownDays: 21 },
    snoozeMap: { snoozed: NOW + 86_400_000 * 10 },
    nowMs: NOW,
  });

  assert.equal(items[0].leadId, 'ready');
  assert.equal(items[0].isSnoozed, false);
  assert.equal(items[1].leadId, 'snoozed');
  assert.equal(items[1].isSnoozed, true);
});

test('buildRecurringCustomerMessage generates distinct non-pushy tones for all 3 modes', () => {
  const customer = {
    name: 'Maria Souza',
    firstName: 'Maria',
    phone: '5511999990001',
    daysInactive: 68,
    monthsSkipped: 2,
    lastItemName: 'Kit Mensal',
    suggestedItemName: 'Kit Mensal Plus',
    suggestedItemPriceBRL: 299.9,
  };

  const internal = buildRecurringCustomerMessage(customer, 'avisar_colaborador', 'Loja Alfa');
  const gentle = buildRecurringCustomerMessage(customer, 'perguntar_leve', 'Loja Alfa');
  const offer = buildRecurringCustomerMessage(customer, 'oferecer_item', 'Loja Alfa');

  assert.match(internal, /Lembrete interno/);
  assert.match(gentle, /sem pressa|dúvida/i);
  assert.match(offer, /Kit Mensal Plus/);
  assert.match(offer, /Loja Alfa/);
});
