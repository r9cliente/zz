import test from 'node:test';
import assert from 'node:assert/strict';
import type { Invoice } from './consortium.js';
import {
  buildPixWebhookLogsCsv,
  buildSamplePixWebhookPayload,
  computePixWebhookSummary,
  evaluatePixReconciliation,
  filterPixWebhookLogs,
  maskPixWebhookSecret,
  matchInvoiceForPixPayment,
  normalizeInboundPixPayload,
  type PixWebhookLogRecord,
} from './pixWebhook.js';
import {
  generatePixWebhookSecret,
  signPixWebhookPayload,
  verifyInboundPixWebhookAuth,
} from '../server/pixWebhookCrypto.js';

const SAMPLE_INVOICES: Invoice[] = [
  {
    id: 'FAT-2026-085',
    leadId: 'lead-1',
    customerName: 'Mariana Alencar',
    description: 'Adesão Consórcio Imóvel',
    amount: 1490.0,
    dueDate: '2026-12-20',
    status: 'pendente',
    pixCode: '00020126580014BR.GOV.BCB.PIX0114FAT20260855204000053039865802BR',
    boletoLine: '23793.38128 60083.013528 56000.063304 9 99350000149000',
  },
  {
    id: 'FAT-2026-084',
    leadId: 'lead-2',
    customerName: 'Rafael Mendes',
    description: '1ª Parcela Automóvel',
    amount: 890.5,
    dueDate: '2026-12-15',
    status: 'pago',
    paidAt: '2026-12-09 14:12',
    pixCode: '00020126580014BR.GOV.BCB.PIX0114FAT20260845204000053039865802BR',
    boletoLine: '23793.38128 60083.013528 56000.063304 9 99350000089050',
  },
];

test('normalizeInboundPixPayload parses Efí/BACEN, Asaas, OpenPix, Mercado Pago, and Generic payloads accurately', () => {
  const efi = normalizeInboundPixPayload(
    buildSamplePixWebhookPayload('efi', SAMPLE_INVOICES[0], 'E18236120202612101500s0000000001'),
    'efi',
  );
  assert.ok(efi);
  assert.equal(efi.provider, 'efi');
  assert.equal(efi.isPaidEvent, true);
  assert.equal(efi.txid, 'FAT2026085');
  assert.equal(efi.amountBRL, 1490);
  assert.equal(efi.payerName, 'Mariana Alencar');

  const asaas = normalizeInboundPixPayload(
    buildSamplePixWebhookPayload('asaas', SAMPLE_INVOICES[0], 'E18236120202612101500s0000000002'),
    'asaas',
  );
  assert.ok(asaas);
  assert.equal(asaas.provider, 'asaas');
  assert.equal(asaas.invoiceRef, 'FAT-2026-085');
  assert.equal(asaas.amountBRL, 1490);

  const openpix = normalizeInboundPixPayload(
    buildSamplePixWebhookPayload('openpix', SAMPLE_INVOICES[0], 'E18236120202612101500s0000000003'),
    'openpix',
  );
  assert.ok(openpix);
  assert.equal(openpix.provider, 'openpix');
  assert.equal(openpix.amountBRL, 1490);

  const mp = normalizeInboundPixPayload(
    buildSamplePixWebhookPayload('mercadopago', SAMPLE_INVOICES[0], 'E18236120202612101500s0000000004'),
    'mercadopago',
  );
  assert.ok(mp);
  assert.equal(mp.provider, 'mercadopago');
  assert.equal(mp.invoiceRef, 'FAT-2026-085');
  assert.equal(mp.amountBRL, 1490);
});

test('matchInvoiceForPixPayment resolves invoices by exact ID and normalized BACEN txid', () => {
  const exact = matchInvoiceForPixPayment(SAMPLE_INVOICES, { invoiceRef: 'FAT-2026-085' });
  assert.equal(exact?.id, 'FAT-2026-085');

  const viaTxid = matchInvoiceForPixPayment(SAMPLE_INVOICES, { txid: 'FAT2026085' });
  assert.equal(viaTxid?.id, 'FAT-2026-085');

  const missing = matchInvoiceForPixPayment(SAMPLE_INVOICES, { txid: 'FAT9999999' });
  assert.equal(missing, null);
});

test('evaluatePixReconciliation enforces idempotency and strict amount verification', () => {
  const processed = new Set<string>(['E2E-ALREADY-SEEN']);

  // Valid confirmation
  const validEvent = normalizeInboundPixPayload(
    buildSamplePixWebhookPayload('efi', SAMPLE_INVOICES[0], 'E2E-FRESH-001'),
    'efi',
  )!;
  const confirmed = evaluatePixReconciliation({
    invoices: SAMPLE_INVOICES,
    event: validEvent,
    processedEndToEndIds: processed,
    strictAmountCheck: true,
  });
  assert.equal(confirmed.status, 'confirmed');
  assert.equal(confirmed.invoice?.id, 'FAT-2026-085');

  // Duplicate e2eId -> idempotent
  const duplicateEvent = { ...validEvent, endToEndId: 'E2E-ALREADY-SEEN' };
  const duplicateRes = evaluatePixReconciliation({
    invoices: SAMPLE_INVOICES,
    event: duplicateEvent,
    processedEndToEndIds: processed,
    strictAmountCheck: true,
  });
  assert.equal(duplicateRes.status, 'idempotent');

  // Already paid invoice -> idempotent
  const paidInvEvent = normalizeInboundPixPayload(
    buildSamplePixWebhookPayload('asaas', SAMPLE_INVOICES[1], 'E2E-PAID-002'),
    'asaas',
  )!;
  const alreadyPaidRes = evaluatePixReconciliation({
    invoices: SAMPLE_INVOICES,
    event: paidInvEvent,
    processedEndToEndIds: processed,
    strictAmountCheck: true,
  });
  assert.equal(alreadyPaidRes.status, 'idempotent');

  // Underpayment rejected when strictAmountCheck is enabled
  const underpaidEvent = { ...validEvent, endToEndId: 'E2E-UNDER-003', amountBRL: 500 };
  const underpaidRes = evaluatePixReconciliation({
    invoices: SAMPLE_INVOICES,
    event: underpaidEvent,
    processedEndToEndIds: processed,
    strictAmountCheck: true,
  });
  assert.equal(underpaidRes.status, 'amount_mismatch');
});

test('verifyInboundPixWebhookAuth validates HMAC-SHA256 and shared token in constant time and rejects tampering', () => {
  const secret = generatePixWebhookSecret();
  assert.ok(secret.startsWith('pixwh_'));
  assert.ok(maskPixWebhookSecret(secret).includes('••••'));
  assert.ok(!maskPixWebhookSecret(secret).includes(secret.slice(10, 24)));

  const rawBody = JSON.stringify({ invoiceId: 'FAT-2026-085', amount: 1490 });
  const validSig = signPixWebhookPayload(rawBody, secret);

  const hmacOk = verifyInboundPixWebhookAuth({
    rawBody,
    secret,
    headers: { signatureHeader: `sha256=${validSig}` },
  });
  assert.equal(hmacOk.valid, true);
  assert.equal(hmacOk.method, 'hmac_sha256');

  const hmacTampered = verifyInboundPixWebhookAuth({
    rawBody: JSON.stringify({ invoiceId: 'FAT-2026-085', amount: 1 }),
    secret,
    headers: { signatureHeader: `sha256=${validSig}` },
  });
  assert.equal(hmacTampered.valid, false);

  const tokenOk = verifyInboundPixWebhookAuth({
    rawBody,
    secret,
    headers: { asaasTokenHeader: secret },
  });
  assert.equal(tokenOk.valid, true);
  assert.equal(tokenOk.method, 'token');

  const missingAuth = verifyInboundPixWebhookAuth({
    rawBody,
    secret,
    headers: {},
  });
  assert.equal(missingAuth.valid, false);
});

test('computePixWebhookSummary aggregates confirmed volume and event counters', () => {
  const logs: PixWebhookLogRecord[] = [
    {
      id: 'l1',
      receivedAt: '2026-12-10T10:00:00Z',
      provider: 'efi',
      status: 'confirmed',
      invoiceId: 'FAT-2026-085',
      amountBRL: 1490,
      message: 'Confirmado',
    },
    {
      id: 'l2',
      receivedAt: '2026-12-10T10:01:00Z',
      provider: 'efi',
      status: 'idempotent',
      invoiceId: 'FAT-2026-085',
      amountBRL: 1490,
      message: 'Duplicado',
    },
    {
      id: 'l3',
      receivedAt: '2026-12-10T10:02:00Z',
      provider: 'asaas',
      status: 'rejected_signature',
      message: 'Assinatura inválida',
    },
  ];
  const summary = computePixWebhookSummary(logs);
  assert.equal(summary.totalEvents, 3);
  assert.equal(summary.confirmedCount, 1);
  assert.equal(summary.confirmedVolumeBRL, 1490);
  assert.equal(summary.idempotentCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.lastConfirmedAt, '2026-12-10T10:00:00Z');
});

test('filterPixWebhookLogs and buildPixWebhookLogsCsv filter accurately and neutralize CSV formulas', () => {
  const logs: PixWebhookLogRecord[] = [
    {
      id: 'l1',
      receivedAt: '2026-12-10T10:00:00Z',
      provider: 'efi',
      status: 'confirmed',
      invoiceId: 'FAT-2026-085',
      endToEndId: 'E2E-ALPHA-1',
      amountBRL: 1490,
      payerName: 'José Alencar',
      simulated: true,
      message: 'Confirmado via Efí',
    },
    {
      id: 'l2',
      receivedAt: '2026-12-10T10:05:00Z',
      provider: 'asaas',
      status: 'amount_mismatch',
      invoiceId: 'FAT-2026-090',
      endToEndId: 'E2E-BETA-2',
      amountBRL: 100,
      payerName: '=CMD()',
      message: 'Valor divergente',
    },
  ];

  assert.equal(filterPixWebhookLogs(logs, { search: 'jose alencar' }).length, 1);
  assert.equal(filterPixWebhookLogs(logs, { statusFilter: 'alertas' }).length, 1);
  assert.equal(filterPixWebhookLogs(logs, { statusFilter: 'confirmados', search: 'alpha' }).length, 1);

  const csv = buildPixWebhookLogsCsv(logs);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes("'=CMD()"));
  assert.ok(csv.includes('FAT-2026-085'));
});

