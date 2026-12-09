import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPixCopyPaste,
  calculateConsortiumSimulation,
  computePipelineMetrics,
  filterLeads,
  type Invoice,
  type Lead,
} from './consortium';

test('calculates consortium installments and embedded bid accurately', () => {
  const result = calculateConsortiumSimulation({
    category: 'imovel',
    creditAmount: 300000,
    termMonths: 180,
    adminFeePercent: 16,
    reserveFundPercent: 2,
    bidPercent: 30,
    embeddedBidPercent: 20,
  });

  assert.equal(result.totalRatePercent, 18);
  assert.equal(result.totalPayable, 354000);
  assert.equal(result.fullInstallment, 1966.67);
  assert.equal(result.halfInstallment, 983.34);
  assert.equal(result.totalBidValue, 90000);
  assert.equal(result.embeddedBidValue, 60000);
  assert.equal(result.ownResourceBidValue, 30000);
  assert.equal(result.netCreditLetter, 240000);
  assert.equal(result.postBidInstallment, 1474.86);
});

test('clamps embedded bid to total bid percentage', () => {
  const result = calculateConsortiumSimulation({
    category: 'automovel',
    creditAmount: 100000,
    termMonths: 80,
    adminFeePercent: 14,
    reserveFundPercent: 1,
    bidPercent: 15,
    embeddedBidPercent: 25,
  });

  assert.equal(result.embeddedBidValue, 15000);
  assert.equal(result.ownResourceBidValue, 0);
  assert.equal(result.netCreditLetter, 85000);
});

test('builds deterministic PIX copy-paste string with amount and normalized customer name', () => {
  const pix = buildPixCopyPaste('FAT-2026-001', 'José Álvares', 1490.5);
  assert.ok(pix.startsWith('000201'));
  assert.ok(pix.includes('1490.50'));
  assert.ok(pix.includes('JOSE ALVARES'));
});

test('filters leads by search query, stage, and category', () => {
  const sampleLeads: Lead[] = [
    {
      id: 'L1',
      name: 'Mariana Costa',
      phone: '+55 11 99812-4410',
      category: 'imovel',
      creditAmount: 450000,
      termMonths: 200,
      stage: 'simulacao',
      aiPaused: false,
      lastInteraction: 'Hoje, 10:14',
      notes: 'Quer usar FGTS no lance',
      messages: [],
    },
    {
      id: 'L2',
      name: 'Carlos Eduardo',
      phone: '+55 51 98199-5600',
      category: 'automovel',
      creditAmount: 120000,
      termMonths: 84,
      stage: 'fechado',
      aiPaused: true,
      lastInteraction: 'Ontem, 17:40',
      notes: 'SUV seminovo',
      messages: [],
    },
  ];

  assert.equal(filterLeads(sampleLeads, 'fgts', 'todos', 'todas').length, 1);
  assert.equal(filterLeads(sampleLeads, '', 'fechado', 'todas')[0]?.id, 'L2');
  assert.equal(filterLeads(sampleLeads, '', 'todos', 'imovel')[0]?.id, 'L1');
  assert.equal(filterLeads(sampleLeads, 'inexistente', 'todos', 'todas').length, 0);
});

test('computes pipeline credit volumes and invoice totals', () => {
  const leads: Lead[] = [
    {
      id: 'L1',
      name: 'Ana',
      phone: '11999990001',
      category: 'imovel',
      creditAmount: 300000,
      termMonths: 180,
      stage: 'proposta',
      aiPaused: false,
      lastInteraction: 'Agora',
      notes: '',
      messages: [],
    },
    {
      id: 'L2',
      name: 'Bruno',
      phone: '11999990002',
      category: 'automovel',
      creditAmount: 100000,
      termMonths: 72,
      stage: 'fechado',
      aiPaused: true,
      lastInteraction: 'Agora',
      notes: '',
      messages: [],
    },
  ];
  const invoices: Invoice[] = [
    {
      id: 'FAT-1',
      leadId: 'L1',
      customerName: 'Ana',
      description: 'Adesão',
      amount: 1200,
      dueDate: '2026-12-20',
      status: 'pendente',
      pixCode: 'pix-1',
      boletoLine: '23790',
    },
    {
      id: 'FAT-2',
      leadId: 'L2',
      customerName: 'Bruno',
      description: 'Primeira Parcela',
      amount: 1850,
      dueDate: '2026-12-05',
      status: 'pago',
      pixCode: 'pix-2',
      boletoLine: '23791',
    },
  ];

  const metrics = computePipelineMetrics(leads, invoices);
  assert.equal(metrics.totalLeads, 2);
  assert.equal(metrics.activeAiCount, 1);
  assert.equal(metrics.pipelineCreditVolume, 300000);
  assert.equal(metrics.closedCreditVolume, 100000);
  assert.equal(metrics.pendingInvoicesAmount, 1200);
  assert.equal(metrics.paidInvoicesAmount, 1850);
});
