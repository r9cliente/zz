import assert from 'node:assert/strict';
import test from 'node:test';
import type { Invoice, Lead } from './consortium.js';
import {
  buildInvoiceReminderMessage,
  computeInvoiceCollectionMetrics,
  evaluateBroadcastDispatchGuard,
  exportInvoicesToCsv,
  filterAndSortInvoices,
  filterEligibleCampaignLeads,
  generateUniqueInvoiceId,
  isValidIsoDateYMD,
  resolveInvoiceSummaryForSelection,
  validateAgentSandboxInput,
  validateBotCommanderTestInput,
  validateBulkInvoiceActionInput,
  validateInvoiceCreateInput,
  validateInvoicePatchInput,
  validateSafeHttpsUrl,
} from './opsHardening.js';

const sampleInvoices: Invoice[] = [
  {
    id: 'FAT-2026-085',
    leadId: 'l1',
    customerName: 'Ana Souza',
    description: 'Entrada cota',
    amount: 1000,
    dueDate: '2026-12-10',
    status: 'pendente',
    pixCode: '000201',
    boletoLine: '23793',
  },
  {
    id: 'FAT-2026-086',
    leadId: 'l2',
    customerName: 'Bruno Lima',
    description: 'Parcela 2',
    amount: 2000,
    dueDate: '2026-12-21',
    status: 'pendente',
    pixCode: '000202',
    boletoLine: '23794',
  },
  {
    id: 'FAT-2026-087',
    leadId: 'l3',
    customerName: 'Clara Reis',
    description: 'Fechamento',
    amount: 3000,
    dueDate: '2026-12-15',
    status: 'pago',
    paidVia: 'pix_webhook',
    pixCode: '000203',
    boletoLine: '23795',
  },
];

test('validateInvoiceCreateInput enforces bounds, date format, and control-char stripping', () => {
  assert.equal(
    validateInvoiceCreateInput({ customerName: 'A', description: 'Teste', amount: 100 }).ok,
    false,
  );
  assert.equal(
    validateInvoiceCreateInput({
      customerName: 'Ana',
      description: 'Teste',
      amount: 100,
      dueDate: '20/12/2026',
    }).ok,
    false,
  );
  assert.equal(
    validateInvoiceCreateInput({
      customerName: 'Ana',
      description: 'Teste',
      amount: 999_999_999,
      dueDate: '2026-12-25',
    }).ok,
    false,
  );
  const ok = validateInvoiceCreateInput({
    customerName: 'Ana\u0000 Souza',
    description: 'Adesão PIX',
    amount: 1250.556,
    dueDate: '2026-12-25',
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.value.customerName, 'Ana Souza');
    assert.equal(ok.value.amount, 1250.56);
  }
});

test('generateUniqueInvoiceId avoids collisions even after deletions', () => {
  const id = generateUniqueInvoiceId(
    ['FAT-2026-085', 'FAT-2026-091'],
    new Date('2026-12-19T12:00:00Z'),
  );
  assert.equal(id, 'FAT-2026-092');
});

test('computeInvoiceCollectionMetrics and buildInvoiceReminderMessage classify overdue and dueSoon accurately', () => {
  const metrics = computeInvoiceCollectionMetrics(sampleInvoices, '2026-12-19');
  assert.equal(metrics.overdueCount, 1);
  assert.equal(metrics.overdueAmountBRL, 1000);
  assert.equal(metrics.dueSoonCount, 1);
  assert.equal(metrics.dueSoonAmountBRL, 2000);
  assert.equal(metrics.paidCount, 1);
  assert.equal(metrics.webhookPaidCount, 1);
  assert.equal(metrics.collectionRatePercent, 50);

  const overdueMsg = buildInvoiceReminderMessage({
    invoice: sampleInvoices[0],
    companyName: 'Alpha Consórcios',
    publicBaseUrl: 'https://app.example.com/',
    todayYmd: '2026-12-19',
  });
  assert.match(overdueMsg, /em aberto/);
  assert.match(overdueMsg, /https:\/\/app\.example\.com\/fatura\/FAT-2026-085/);
});

test('exportInvoicesToCsv neutralizes spreadsheet formula injection', () => {
  const csv = exportInvoicesToCsv([
    {
      ...sampleInvoices[0],
      customerName: '=CMD|calc',
    },
  ]);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.match(csv, /'=CMD\|calc/);
});

test('validateBulkInvoiceActionInput deduplicates and caps ids', () => {
  assert.equal(validateBulkInvoiceActionInput({ invoiceIds: [], action: 'mark_paid' }).ok, false);
  const res = validateBulkInvoiceActionInput({
    invoiceIds: ['FAT-1', 'FAT-1', 'FAT-2'],
    action: 'send_reminder',
    force: true,
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.deepEqual(res.value.invoiceIds, ['FAT-1', 'FAT-2']);
    assert.equal(res.value.force, true);
  }
  const delRes = validateBulkInvoiceActionInput({
    invoiceIds: ['FAT-1'],
    action: 'delete',
  });
  assert.equal(delRes.ok, true);
});

test('isValidIsoDateYMD rejects impossible calendar dates and accepts leap day', () => {
  assert.equal(isValidIsoDateYMD('2026-02-31'), false);
  assert.equal(isValidIsoDateYMD('2026-13-01'), false);
  assert.equal(isValidIsoDateYMD('2025-02-29'), false);
  assert.equal(isValidIsoDateYMD('2024-02-29'), true);
  assert.equal(isValidIsoDateYMD('2026-12-31'), true);
});

test('validateInvoicePatchInput, filterAndSortInvoices, and resolveInvoiceSummaryForSelection behave accurately', () => {
  assert.equal(validateInvoicePatchInput({}).ok, false);
  assert.equal(validateInvoicePatchInput({ amount: -10 }).ok, false);
  assert.equal(validateInvoicePatchInput({ dueDate: '2026-02-30' }).ok, false);

  const patchOk = validateInvoicePatchInput({
    customerName: 'Ana\u0000 Paula',
    amount: 450.789,
    dueDate: '2026-12-28',
  });
  assert.equal(patchOk.ok, true);
  if (patchOk.ok) {
    assert.equal(patchOk.value.customerName, 'Ana Paula');
    assert.equal(patchOk.value.amount, 450.79);
  }

  const metrics = computeInvoiceCollectionMetrics(sampleInvoices, '2026-12-19');
  assert.equal(metrics.averageTicketBRL, 2000);

  const dueSoonOnly = filterAndSortInvoices(sampleInvoices, {
    statusFilter: 'vencendo',
    todayYmd: '2026-12-19',
  });
  assert.deepEqual(dueSoonOnly.map((i) => i.id), ['FAT-2026-086']);

  const webhookOnly = filterAndSortInvoices(sampleInvoices, {
    channelFilter: 'pix_webhook',
    todayYmd: '2026-12-19',
  });
  assert.deepEqual(webhookOnly.map((i) => i.id), ['FAT-2026-087']);

  const byHighest = filterAndSortInvoices(sampleInvoices, {
    sortBy: 'maior_valor',
    todayYmd: '2026-12-19',
  });
  assert.deepEqual(byHighest.map((i) => i.id), ['FAT-2026-087', 'FAT-2026-086', 'FAT-2026-085']);

  const sel = resolveInvoiceSummaryForSelection(sampleInvoices, ['FAT-2026-085', 'FAT-2026-087']);
  assert.deepEqual(sel, {
    count: 2,
    totalAmountBRL: 4000,
    paidCount: 1,
    webhookPaidCount: 1,
    openCount: 1,
  });
});

test('evaluateBroadcastDispatchGuard and filterEligibleCampaignLeads block risky sends', () => {
  const late = new Date('2026-12-19T22:10:00');
  const blocked = evaluateBroadcastDispatchGuard({
    campaignStatus: 'agendada',
    quietHoursStart: '21:00',
    quietHoursEnd: '08:00',
    force: false,
    now: late,
  });
  assert.equal(blocked.allowed, false);
  if (!blocked.allowed) assert.equal(blocked.code, 'QUIET_HOURS');

  const already = evaluateBroadcastDispatchGuard({
    campaignStatus: 'concluida',
    quietHoursStart: '21:00',
    quietHoursEnd: '08:00',
    force: false,
    now: new Date('2026-12-19T14:00:00'),
  });
  assert.equal(already.allowed, false);
  if (!already.allowed) assert.equal(already.code, 'ALREADY_COMPLETED');

  const leads: Lead[] = [
    {
      id: '1',
      name: 'Ativo',
      phone: '11999998888',
      category: 'imovel',
      creditAmount: 100000,
      termMonths: 60,
      stage: 'novo',
      aiPaused: false,
      lastInteraction: 'Hoje',
      notes: '',
      messages: [],
    },
    {
      id: '2',
      name: 'Perdido',
      phone: '11999997777',
      category: 'imovel',
      creditAmount: 100000,
      termMonths: 60,
      stage: 'novo',
      aiPaused: false,
      tags: ['perdido'],
      lastInteraction: 'Hoje',
      notes: '',
      messages: [],
    },
  ];
  assert.deepEqual(
    filterEligibleCampaignLeads(leads, { targetStages: ['novo'] }).map((l) => l.id),
    ['1'],
  );
});

test('validateAgentSandboxInput, validateBotCommanderTestInput, and validateSafeHttpsUrl enforce strict guards', () => {
  assert.equal(validateAgentSandboxInput({ message: '' }).ok, false);
  assert.equal(validateAgentSandboxInput({ message: 'x'.repeat(2100) }).ok, false);
  assert.equal(validateBotCommanderTestInput({ commanderPhone: '12', text: 'oi' }).ok, false);
  assert.equal(
    validateSafeHttpsUrl('javascript:alert(1)', 'https://meet.google.com/safe'),
    'https://meet.google.com/safe',
  );
  assert.equal(
    validateSafeHttpsUrl('https://localhost:3000/test', 'https://meet.google.com/safe'),
    'https://meet.google.com/safe',
  );
  assert.equal(
    validateSafeHttpsUrl('https://meet.google.com/abc-defg-hij', 'https://meet.google.com/safe'),
    'https://meet.google.com/abc-defg-hij',
  );
});
