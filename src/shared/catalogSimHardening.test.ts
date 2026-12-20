import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_BULK_CATALOG_IDS,
  buildSimulationWhatsappText,
  computeCatalogOpsMetrics,
  exportCatalogToCsv,
  filterCatalogProducts,
  validateBulkCatalogInput,
  validateCatalogItemPatchInput,
  validateSimulationInput,
} from './catalogSimHardening.js';
import type { RankedCatalogProduct } from './catalog.js';
import { calculateConsortiumSimulation } from './consortium.js';

function makeProduct(overrides: Partial<RankedCatalogProduct> = {}): RankedCatalogProduct {
  return {
    id: 'cat_1',
    name: 'Plano Clareamento VIP',
    description: 'Sessão completa com avaliação',
    category: 'Estética',
    priceBRL: 1200,
    currency: 'BRL',
    availability: 'in_stock',
    isHidden: false,
    source: 'manual',
    manualPriority: 80,
    offersCount: 10,
    clicksCount: 4,
    salesCount: 3,
    revenueBRL: 3600,
    syncedAt: '2026-12-01T10:00:00.000Z',
    rank: 1,
    rankingScore: 88.5,
    conversionRatePercent: 30,
    isEligibleForSales: true,
    rankReason: '3 vendas fechadas · 30.0% de conversão',
    ...overrides,
  };
}

test('validateBulkCatalogInput deduplicates IDs, enforces action and cap', () => {
  assert.equal(validateBulkCatalogInput({ ids: [], action: 'hide' }).ok, false);
  assert.equal(validateBulkCatalogInput({ ids: ['a'], action: 'invalid' }).ok, false);

  const ok = validateBulkCatalogInput({ ids: ['a', 'a', ' b\x00 '], action: 'out_of_stock' });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.deepEqual(ok.value.ids, ['a', 'b']);
    assert.equal(ok.value.action, 'out_of_stock');
  }

  const tooMany = Array.from({ length: MAX_BULK_CATALOG_IDS + 1 }, (_, i) => `id_${i}`);
  assert.equal(validateBulkCatalogInput({ ids: tooMany, action: 'delete' }).ok, false);
});

test('validateCatalogItemPatchInput validates bounds and HTTPS URLs', () => {
  assert.equal(validateCatalogItemPatchInput({}).ok, false);
  assert.equal(validateCatalogItemPatchInput({ name: 'A' }).ok, false);
  assert.equal(validateCatalogItemPatchInput({ priceBRL: -10 }).ok, false);
  assert.equal(validateCatalogItemPatchInput({ manualPriority: 105 }).ok, false);
  assert.equal(validateCatalogItemPatchInput({ productUrl: 'javascript:alert(1)' }).ok, false);
  assert.equal(validateCatalogItemPatchInput({ productUrl: 'http://127.0.0.1/secret' }).ok, false);

  const valid = validateCatalogItemPatchInput({
    name: '  Consulta Especial  ',
    priceBRL: 499.995,
    manualPriority: 84.6,
    productUrl: 'https://exemplo.com.br/produto',
    availability: 'out_of_stock',
    isHidden: true,
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value.name, 'Consulta Especial');
    assert.equal(valid.value.priceBRL, 500);
    assert.equal(valid.value.manualPriority, 85);
    assert.equal(valid.value.availability, 'out_of_stock');
    assert.equal(valid.value.isHidden, true);
  }
});

test('validateSimulationInput rejects invalid numeric ranges and embedded > bid', () => {
  assert.equal(
    validateSimulationInput(
      { creditAmount: 5000, termMonths: 60 },
      {
        mode: 'consorcio',
        defaultCategory: 'imovel',
        defaultCreditAmount: 200000,
        defaultTermMonths: 180,
      },
    ).ok,
    false,
  );

  assert.equal(
    validateSimulationInput(
      { creditAmount: 200000, termMonths: 120, bidPercent: 10, embeddedBidPercent: 20 },
      {
        mode: 'consorcio',
        defaultCategory: 'imovel',
        defaultCreditAmount: 200000,
        defaultTermMonths: 180,
      },
    ).ok,
    false,
  );

  const orc = validateSimulationInput(
    { creditAmount: 1500, termMonths: 6, adminFeePercent: -10, bidPercent: 20 },
    {
      mode: 'orcamento',
      defaultCategory: 'geral',
      defaultCreditAmount: 1500,
      defaultTermMonths: 6,
    },
  );
  assert.equal(orc.ok, true);
  if (orc.ok) {
    assert.equal(orc.value.embeddedBidPercent, 0);
  }
});

test('filterCatalogProducts filters by visibility, category, stock, and search', () => {
  const items = [
    makeProduct({ id: '1', name: 'Implante Total', category: 'Implantes', availability: 'in_stock' }),
    makeProduct({
      id: '2',
      name: 'Clareamento Express',
      category: 'Estética',
      availability: 'out_of_stock',
      isEligibleForSales: false,
      isHidden: true,
    }),
  ];

  assert.equal(
    filterCatalogProducts(items, {
      search: '',
      visibility: 'elegiveis',
      category: 'todas',
      stock: 'todos',
    }).length,
    1,
  );
  assert.equal(
    filterCatalogProducts(items, {
      search: '',
      visibility: 'todos',
      category: 'Estética',
      stock: 'sem_estoque',
    })[0]?.id,
    '2',
  );
  assert.equal(
    filterCatalogProducts(items, {
      search: 'implante',
      visibility: 'todos',
      category: 'todas',
      stock: 'em_estoque',
    })[0]?.id,
    '1',
  );
});

test('computeCatalogOpsMetrics calculates average ticket, out of stock, hidden, and categories', () => {
  const metrics = computeCatalogOpsMetrics([
    makeProduct({ id: '1', category: 'Implantes', priceBRL: 2000, availability: 'in_stock', isHidden: false, offersCount: 4, salesCount: 0 }),
    makeProduct({ id: '2', category: 'Estética', priceBRL: 1000, availability: 'out_of_stock', isHidden: true, offersCount: 5, salesCount: 2 }),
  ]);
  assert.equal(metrics.averageTicketBRL, 1500);
  assert.equal(metrics.outOfStockCount, 1);
  assert.equal(metrics.hiddenCount, 1);
  assert.equal(metrics.zeroConversionOffersCount, 1);
  assert.deepEqual(metrics.categories, ['Estética', 'Implantes']);
});

test('exportCatalogToCsv includes UTF-8 BOM and neutralizes formula injection', () => {
  const csv = exportCatalogToCsv([
    makeProduct({ name: '=cmd|"/C calc"!A0', retailerId: '+SKU-1', category: '@Cat' }),
  ]);
  assert.ok(csv.startsWith('\uFEFFRank,Nome,Categoria'));
  assert.ok(csv.includes("'=cmd"));
  assert.ok(csv.includes("'+SKU-1"));
  assert.ok(csv.includes("'@Cat"));
});

test('buildSimulationWhatsappText generates readable proposal copy for both modes', () => {
  const sim = calculateConsortiumSimulation({
    mode: 'orcamento',
    category: 'geral',
    creditAmount: 2000,
    termMonths: 10,
    adminFeePercent: 0,
    reserveFundPercent: 0,
    bidPercent: 20,
    embeddedBidPercent: 0,
  });
  const text = buildSimulationWhatsappText({
    nicheName: 'Clínica Odonto',
    categoryLabel: 'Clareamento',
    isConsorcio: false,
    result: sim,
    leadName: 'Ana',
  });
  assert.ok(text.includes('Olá, Ana!'));
  assert.ok(text.includes('Clareamento'));
  assert.ok(text.includes('À vista no PIX (-10%)'));
});
