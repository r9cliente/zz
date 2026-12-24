import assert from 'node:assert/strict';
import test from 'node:test';
import type { BackorderApprovalRequest } from './externalStockApi.js';
import {
  buildSupplierWinnerNotification,
  groupAndRankSupplierQuotes,
  rankSupplierQuotesForSku,
} from './supplierQuotes.js';

function makeReq(overrides: Partial<BackorderApprovalRequest>): BackorderApprovalRequest {
  return {
    id: overrides.id ?? 'bo-1',
    sku: overrides.sku ?? 'IND-INV-5000',
    productName: overrides.productName ?? 'Inversor Vetorial 5kW',
    customerName: overrides.customerName ?? 'Larissa Gomes',
    customerPhone: overrides.customerPhone ?? '+55 11 96610-3320',
    quantity: overrides.quantity ?? 2,
    estimatedUnitPriceBRL: overrides.estimatedUnitPriceBRL ?? 2890,
    supplierName: overrides.supplierName ?? 'Fornecedor A',
    supplierQuoteBRL: overrides.supplierQuoteBRL,
    supplierEtaDays: overrides.supplierEtaDays ?? 4,
    requiresManagerApproval: true,
    supplierApproved: overrides.supplierApproved ?? false,
    managerApproved: overrides.managerApproved ?? false,
    status: overrides.status ?? 'aguardando_fornecedor',
    whatsappReplyPreview: '',
    createdAt: '2026-12-23T12:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-12-23T12:00:00.000Z',
  };
}

test('rankSupplierQuotesForSku flags best price, fastest ETA, savings and excludes rejected', () => {
  const ranked = rankSupplierQuotesForSku([
    makeReq({ id: 'slow-cheap', supplierName: 'Econômico', supplierQuoteBRL: 2500, supplierEtaDays: 6 }),
    makeReq({ id: 'fast-fair', supplierName: 'Expresso', supplierQuoteBRL: 2550, supplierEtaDays: 2 }),
    makeReq({ id: 'rejected', supplierName: 'Recusado', supplierQuoteBRL: 2000, supplierEtaDays: 1, status: 'recusado' }),
  ]);

  const byId = new Map(ranked.map((r) => [r.request.id, r]));
  assert.equal(byId.get('slow-cheap')?.isBestPrice, true);
  assert.equal(byId.get('fast-fair')?.isFastest, true);
  assert.equal(byId.get('rejected')?.isBestPrice, false);
  assert.equal(byId.get('rejected')?.isRecommended, false);
  assert.equal(byId.get('slow-cheap')?.savingsVsHighestBRL, 100);
  assert.equal(ranked[0].isRecommended, true);
});

test('groupAndRankSupplierQuotes computes savings per SKU group', () => {
  const groups = groupAndRankSupplierQuotes([
    makeReq({ id: 'a1', sku: 'SKU-1', quantity: 3, supplierQuoteBRL: 100, supplierEtaDays: 2 }),
    makeReq({ id: 'a2', sku: 'SKU-1', quantity: 3, supplierQuoteBRL: 130, supplierEtaDays: 5 }),
    makeReq({ id: 'b1', sku: 'SKU-2', quantity: 1, supplierQuoteBRL: 500, supplierEtaDays: 3 }),
  ]);

  assert.equal(groups.length, 2);
  const g1 = groups.find((g) => g.sku === 'SKU-1');
  assert.ok(g1);
  assert.equal(g1.bestPriceBRL, 100);
  assert.equal(g1.highestPriceBRL, 130);
  assert.equal(g1.savingsBRL, 90);
  assert.equal(g1.fastestEtaDays, 2);
});

test('buildSupplierWinnerNotification includes formatted price, qty and ETA', () => {
  const msg = buildSupplierWinnerNotification(
    makeReq({
      customerName: 'Larissa Gomes',
      quantity: 2,
      supplierQuoteBRL: 2500,
      supplierEtaDays: 3,
      status: 'aprovado',
    }),
  );
  assert.match(msg, /Olá Larissa/);
  assert.match(msg, /2x Inversor Vetorial 5kW/);
  assert.match(msg, /5\.000,00/);
  assert.match(msg, /3 dia\(s\) úteis/);
});
