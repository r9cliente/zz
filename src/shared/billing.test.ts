import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_BILLING_GATEWAY_IDS,
  EXTERNAL_GATEWAY_IDS,
  PAYMENT_GATEWAY_META,
  buildCommissionsCsv,
  buildPartnersCsv,
  calculateCommissionForPayment,
  computeFilteredTransactionsSummary,
  computeMrrAnalytics,
  estimateGatewayFeeBRL,
  evaluateCommissionTransition,
  evaluateTenantQuotaGate,
  filterBillingTransactions,
  filterCommissions,
  filterPartners,
  isBillingGatewayId,
  isExternalGatewayId,
  isValidWeb3Address,
  validateBulkCommissionActionInput,
  validateNewPartnerInput,
  type BillingTransactionRecord,
  type CommissionRecord,
  type PartnerAffiliateRecord,
} from './billing.js';
import type { TenantRecord } from './tenants.js';

function makeTenant(overrides: Partial<TenantRecord> = {}): TenantRecord {
  const now = new Date('2026-12-09T12:00:00Z');
  return {
    id: 'tenant-1',
    slug: 'empresa-1',
    companyName: 'Empresa 1',
    ownerName: 'Ana',
    ownerEmail: 'ana@empresa1.com',
    ownerPhone: '+55 11 99999-0000',
    nicheId: 'consorcio',
    planId: 'pro',
    licenseKey: 'ZAP-AAAA-BBBB-CCCC',
    licenseStatus: 'ativa',
    graceHours: 72,
    createdAt: new Date(now.getTime() - 40 * 86400_000).toISOString(),
    expiresAt: new Date(now.getTime() + 20 * 86400_000).toISOString(),
    telemetry: {
      messagesText: 500,
      audiosProcessed: 40,
      imagesProcessed: 15,
      leadsTotal: 30,
      activeSessions: 1,
      aiRepliesCount: 320,
      avgLatencyMs: 500,
      uptimePercent: 99.9,
      lastHeartbeatAt: now.toISOString(),
      agentVersion: '2.5.0',
    },
    ...overrides,
  };
}

test('estimateGatewayFeeBRL and calculateCommissionForPayment calculate exact fees and partner commission', () => {
  const stripeFee = estimateGatewayFeeBRL('stripe', 497);
  assert.equal(stripeFee, 20.22);

  const mpFee = estimateGatewayFeeBRL('mercadopago', 497);
  assert.equal(mpFee, 14.86);

  const calc = calculateCommissionForPayment({
    grossAmountBRL: 497,
    gateway: 'mercadopago',
    partner: {
      id: 'partner-1',
      name: 'Agência Growth',
      referralCode: 'GROWTH20',
      commissionRatePercent: 20,
      status: 'ativo',
    },
  });

  assert.equal(calc.gatewayFeeBRL, 14.86);
  assert.equal(calc.commissionAmountBRL, 99.4);
  assert.equal(calc.netAmountBRL, 382.74);

  const pausedPartnerCalc = calculateCommissionForPayment({
    grossAmountBRL: 497,
    gateway: 'manual_pix',
    partner: {
      id: 'partner-2',
      name: 'Parceiro Pausado',
      referralCode: 'PAUSED',
      commissionRatePercent: 25,
      status: 'pausado',
    },
  });
  assert.equal(pausedPartnerCalc.commissionAmountBRL, 0);
  assert.equal(pausedPartnerCalc.netAmountBRL, 497);
});

test('evaluateTenantQuotaGate blocks suspended/expired licenses and over-quota actions', () => {
  const now = new Date('2026-12-09T12:00:00Z');

  const activeStarter = makeTenant({ planId: 'starter' });
  assert.equal(evaluateTenantQuotaGate(activeStarter, 'whatsapp_message', 1, now).allowed, true);
  assert.equal(evaluateTenantQuotaGate(activeStarter, 'new_session', 1, now).allowed, false);
  assert.equal(evaluateTenantQuotaGate(activeStarter, 'new_session', 1, now).code, 'QUOTA_EXCEEDED');

  const overAudio = makeTenant({
    planId: 'trial',
    licenseStatus: 'trial',
    telemetry: {
      ...makeTenant().telemetry,
      audiosProcessed: 60,
    },
  });
  const audioCheck = evaluateTenantQuotaGate(overAudio, 'whatsapp_audio', 1, now);
  assert.equal(audioCheck.allowed, false);
  assert.equal(audioCheck.httpStatus, 402);

  const suspended = makeTenant({ licenseStatus: 'suspensa' });
  const suspendedCheck = evaluateTenantQuotaGate(suspended, 'proposal_card', 1, now);
  assert.equal(suspendedCheck.allowed, false);
  assert.equal(suspendedCheck.code, 'LICENSE_BLOCKED');
});

test('computeMrrAnalytics aggregates MRR, ARR, churn, ARPA, plan/niche breakdown and 6-month series', () => {
  const now = new Date('2026-12-09T12:00:00Z');
  const tenants: TenantRecord[] = [
    makeTenant({ id: 't1', planId: 'pro', nicheId: 'consorcio', licenseStatus: 'ativa' }), // 497
    makeTenant({ id: 't2', planId: 'enterprise', nicheId: 'imobiliaria', licenseStatus: 'ativa' }), // 1290
    makeTenant({ id: 't3', planId: 'trial', nicheId: 'clinica', licenseStatus: 'trial' }), // 0
    makeTenant({ id: 't4', planId: 'starter', nicheId: 'advocacia', licenseStatus: 'suspensa' }), // blocked
  ];

  const transactions: BillingTransactionRecord[] = [
    {
      id: 'tx-1',
      tenantId: 't1',
      companyName: 'Empresa 1',
      planId: 'pro',
      gateway: 'stripe',
      status: 'pago',
      grossAmountBRL: 497,
      gatewayFeeBRL: 20.22,
      commissionAmountBRL: 99.4,
      netAmountBRL: 377.38,
      partnerId: 'p1',
      partnerName: 'Agência Growth',
      externalRef: 'pi_123',
      billingCycleDays: 30,
      occurredAt: '2026-12-05T10:00:00Z',
    },
    {
      id: 'tx-2',
      tenantId: 't2',
      companyName: 'Empresa 2',
      planId: 'enterprise',
      gateway: 'mercadopago',
      status: 'pago',
      grossAmountBRL: 1290,
      gatewayFeeBRL: 38.57,
      commissionAmountBRL: 0,
      netAmountBRL: 1251.43,
      externalRef: 'mp_456',
      billingCycleDays: 30,
      occurredAt: '2026-11-15T10:00:00Z',
    },
  ];

  const commissions: CommissionRecord[] = [
    {
      id: 'comm-1',
      partnerId: 'p1',
      partnerName: 'Agência Growth',
      referralCode: 'GROWTH20',
      transactionId: 'tx-1',
      tenantId: 't1',
      companyName: 'Empresa 1',
      baseAmountBRL: 497,
      ratePercent: 20,
      commissionAmountBRL: 99.4,
      status: 'pendente',
      createdAt: '2026-12-05T10:00:00Z',
    },
  ];

  const analytics = computeMrrAnalytics(tenants, transactions, commissions, now);
  assert.equal(analytics.mrrBrutoBRL, 1787);
  assert.equal(analytics.arrBRL, 21444);
  assert.equal(analytics.payingTenantsCount, 2);
  assert.equal(analytics.trialTenantsCount, 1);
  assert.equal(analytics.churnedOrBlockedCount, 1);
  assert.equal(analytics.churnRatePercent, 33.33);
  assert.equal(analytics.collected30dBRL, 1787);
  assert.equal(analytics.pendingCommissionsBRL, 99.4);
  assert.equal(analytics.monthlySeries.length, 6);
  assert.equal(analytics.byPlan.find((p) => p.planId === 'enterprise')?.mrrBRL, 1290);
});

test('validateNewPartnerInput enforces referral code, email, PIX key and 1-60% rate bounds', () => {
  const bad = validateNewPartnerInput({
    name: 'A',
    email: 'invalid',
    referralCode: 'X',
    commissionRatePercent: 80,
    pixKey: '',
  });
  assert.equal(bad.valid, false);

  const ok = validateNewPartnerInput({
    name: 'Agência Escala Digital',
    email: 'PARCEIRO@ESCALA.COM.BR',
    referralCode: 'escala-25!',
    commissionRatePercent: 25,
    pixKey: 'financeiro@escala.com.br',
  });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.data.referralCode, 'ESCALA-25');
    assert.equal(ok.data.email, 'parceiro@escala.com.br');
  }
});

test('filterBillingTransactions and computeFilteredTransactionsSummary filter by accent-insensitive search, status, and gateway', () => {
  const txs: BillingTransactionRecord[] = [
    {
      id: 'tx-1',
      tenantId: 't1',
      companyName: 'Clínica São Lucas',
      planId: 'pro',
      gateway: 'stripe',
      status: 'pago',
      grossAmountBRL: 497,
      gatewayFeeBRL: 20.22,
      commissionAmountBRL: 99.4,
      netAmountBRL: 377.38,
      partnerName: 'Agência Escala',
      externalRef: 'pi_abc',
      billingCycleDays: 30,
      occurredAt: '2026-12-05T10:00:00Z',
    },
    {
      id: 'tx-2',
      tenantId: 't2',
      companyName: 'Padaria Central',
      planId: 'starter',
      gateway: 'manual_pix',
      status: 'pendente',
      grossAmountBRL: 197,
      gatewayFeeBRL: 0,
      commissionAmountBRL: 0,
      netAmountBRL: 197,
      externalRef: 'pix_xyz',
      billingCycleDays: 30,
      occurredAt: '2026-12-06T10:00:00Z',
    },
  ];

  const bySearch = filterBillingTransactions(txs, { search: 'sao lucas' });
  assert.equal(bySearch.length, 1);
  assert.equal(bySearch[0].id, 'tx-1');

  const byGw = filterBillingTransactions(txs, { gateway: 'manual_pix', status: 'pendente' });
  assert.equal(byGw.length, 1);
  assert.equal(byGw[0].id, 'tx-2');

  const summary = computeFilteredTransactionsSummary(txs);
  assert.equal(summary.count, 2);
  assert.equal(summary.paidCount, 1);
  assert.equal(summary.pendingCount, 1);
  assert.equal(summary.grossBRL, 497);
  assert.equal(summary.netBRL, 377.38);
});

test('evaluateCommissionTransition, validateBulkCommissionActionInput, filters, and CSV formula protection work accurately', () => {
  assert.equal(evaluateCommissionTransition('pendente', 'aprovada').allowed, true);
  assert.equal(evaluateCommissionTransition('paga', 'pendente').allowed, false);
  assert.equal(evaluateCommissionTransition('paga', 'pendente', true).allowed, true);
  assert.equal(evaluateCommissionTransition('cancelada', 'paga').allowed, false);

  assert.equal(validateBulkCommissionActionInput({ action: 'invalid', commissionIds: ['c1'] }).valid, false);
  assert.equal(validateBulkCommissionActionInput({ action: 'approve', commissionIds: [] }).valid, false);
  const validBulk = validateBulkCommissionActionInput({
    action: 'mark_paid',
    commissionIds: ['c1', 'c1', ' c2 '],
  });
  assert.equal(validBulk.valid, true);
  if (validBulk.valid) {
    assert.deepEqual(validBulk.data.commissionIds, ['c1', 'c2']);
    assert.equal(validBulk.data.nextStatus, 'paga');
  }

  const partners: PartnerAffiliateRecord[] = [
    {
      id: 'p1',
      name: '=HYPERLINK("http://evil")',
      email: 'ag@escala.com',
      referralCode: 'ESCALA20',
      commissionRatePercent: 20,
      pixKey: '+5511999990000',
      status: 'ativo',
      createdAt: '2026-12-01T10:00:00Z',
    },
  ];
  const comms: CommissionRecord[] = [
    {
      id: 'c1',
      partnerId: 'p1',
      partnerName: 'Agência Escala',
      referralCode: 'ESCALA20',
      transactionId: 'tx-1',
      tenantId: 't1',
      companyName: '=SUM(A1:A2)',
      baseAmountBRL: 497,
      ratePercent: 20,
      commissionAmountBRL: 99.4,
      status: 'paga',
      createdAt: '2026-12-05T10:00:00Z',
      paidAt: '2026-12-06T10:00:00Z',
    },
  ];

  assert.equal(filterPartners(partners, { search: 'escala20', status: 'ativo' }).length, 1);
  assert.equal(filterCommissions(comms, { search: 'agencia escala', status: 'paga' }).length, 1);

  const commCsv = buildCommissionsCsv(comms);
  assert.ok(commCsv.startsWith('\uFEFF'));
  assert.ok(commCsv.includes("'=SUM(A1:A2)"));

  const partnerCsv = buildPartnersCsv(partners, comms);
  assert.ok(partnerCsv.startsWith('\uFEFF'));
  assert.ok(partnerCsv.includes("'=HYPERLINK"));
  assert.ok(partnerCsv.includes('99.40'));
});

test('new payment gateways (google_pay, apple_pay, paypal, binance_pay, web3) calculate fees and validate IDs/addresses', () => {
  assert.equal(EXTERNAL_GATEWAY_IDS.length, 7);
  assert.equal(ALL_BILLING_GATEWAY_IDS.length, 8);

  for (const gw of ['google_pay', 'apple_pay', 'paypal', 'binance_pay', 'web3'] as const) {
    assert.equal(isExternalGatewayId(gw), true);
    assert.equal(isBillingGatewayId(gw), true);
    assert.ok(PAYMENT_GATEWAY_META[gw].webhookPath.endsWith(`/${gw}`));
    assert.ok(PAYMENT_GATEWAY_META[gw].credentialEnvKeys.length >= 1);
  }
  assert.equal(isExternalGatewayId('manual_pix'), false);
  assert.equal(isBillingGatewayId('manual_pix'), true);
  assert.equal(isBillingGatewayId('pix_fake'), false);

  assert.equal(estimateGatewayFeeBRL('google_pay', 497), 17.74);
  assert.equal(estimateGatewayFeeBRL('apple_pay', 497), 17.74);
  assert.equal(estimateGatewayFeeBRL('paypal', 497), 25.4);
  assert.equal(estimateGatewayFeeBRL('binance_pay', 497), 4.97);
  assert.equal(estimateGatewayFeeBRL('web3', 497), 2.49);
  assert.equal(estimateGatewayFeeBRL('manual_pix', 497), 0);

  assert.equal(isValidWeb3Address('0x1234567890abcdef1234567890ABCDEF12345678'), true);
  assert.equal(isValidWeb3Address('0x1234'), false);
  assert.equal(isValidWeb3Address('1234567890abcdef1234567890abcdef12345678'), false);
  assert.equal(isValidWeb3Address('0xZZZZ567890abcdef1234567890abcdef12345678'), false);

  const web3Tx: BillingTransactionRecord = {
    id: 'tx-web3',
    tenantId: 't1',
    companyName: 'Empresa Web3',
    planId: 'pro',
    gateway: 'web3',
    status: 'pago',
    grossAmountBRL: 497,
    gatewayFeeBRL: 2.49,
    commissionAmountBRL: 0,
    netAmountBRL: 494.51,
    externalRef: '0xabc123',
    billingCycleDays: 30,
    occurredAt: '2026-12-20T10:00:00Z',
  };
  assert.equal(filterBillingTransactions([web3Tx], { gateway: 'web3' }).length, 1);
  assert.equal(filterBillingTransactions([web3Tx], { gateway: 'binance_pay' }).length, 0);
});
