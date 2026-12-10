import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBusinessCatalogPromptBlock,
  computeCatalogAnalyticsSummary,
  createDefaultCatalogSalesConfig,
  createSeedCatalogForNiche,
  detectMentionedCatalogProducts,
  mapBaileysProductToCatalogItem,
  rankCatalogProducts,
  selectPrimarySalesCatalogItems,
  validateNewCatalogItemInput,
  type CatalogProduct,
} from './catalog.js';

function makeProduct(overrides: Partial<CatalogProduct> & { id: string; name: string }): CatalogProduct {
  return {
    description: 'Produto teste do catálogo Business',
    category: 'Geral',
    priceBRL: 1000,
    currency: 'BRL',
    availability: 'in_stock',
    isHidden: false,
    source: 'whatsapp_business_sync',
    manualPriority: 50,
    offersCount: 20,
    clicksCount: 10,
    salesCount: 4,
    revenueBRL: 4000,
    syncedAt: '2026-12-10T00:00:00.000Z',
    ...overrides,
  };
}

test('rankCatalogProducts orders items accurately across ranking strategies and excludes hidden/out-of-stock from top ranks', () => {
  const items: CatalogProduct[] = [
    makeProduct({
      id: 'p-volume',
      name: 'Campeão de Vendas',
      priceBRL: 500,
      manualPriority: 60,
      offersCount: 100,
      salesCount: 30,
      revenueBRL: 15000,
    }),
    makeProduct({
      id: 'p-conv',
      name: 'Alta Conversão',
      priceBRL: 1200,
      manualPriority: 55,
      offersCount: 20,
      salesCount: 12, // 60% conversion
      revenueBRL: 14400,
    }),
    makeProduct({
      id: 'p-ticket',
      name: 'Alto Ticket VIP',
      priceBRL: 25000,
      manualPriority: 98,
      offersCount: 10,
      salesCount: 2,
      revenueBRL: 50000,
    }),
    makeProduct({
      id: 'p-hidden',
      name: 'Item Oculto',
      priceBRL: 99000,
      manualPriority: 100,
      offersCount: 50,
      salesCount: 45,
      revenueBRL: 4455000,
      isHidden: true,
    }),
  ];

  const bySales = rankCatalogProducts(items, { rankingStrategy: 'mais_vendidos', onlyInStock: true });
  assert.equal(bySales[0].id, 'p-volume');
  assert.equal(bySales[0].rank, 1);
  assert.equal(bySales[bySales.length - 1].id, 'p-hidden');
  assert.equal(bySales[bySales.length - 1].isEligibleForSales, false);

  const byConv = rankCatalogProducts(items, { rankingStrategy: 'maior_conversao', onlyInStock: true });
  assert.equal(byConv[0].id, 'p-conv');
  assert.equal(byConv[0].conversionRatePercent, 60);

  const byManual = rankCatalogProducts(items, { rankingStrategy: 'prioridade_manual', onlyInStock: true });
  assert.equal(byManual[0].id, 'p-ticket');

  const byTicket = rankCatalogProducts(items, { rankingStrategy: 'maior_ticket', onlyInStock: true });
  assert.equal(byTicket[0].id, 'p-ticket');
});

test('buildBusinessCatalogPromptBlock only activates for WhatsApp Business accounts with catalog priority enabled', () => {
  const items = createSeedCatalogForNiche('clinica');
  const config = createDefaultCatalogSalesConfig();

  // Personal WhatsApp account -> must NOT inject catalog priority block
  const personalBlock = buildBusinessCatalogPromptBlock({
    isBusinessAccount: false,
    items,
    config,
  });
  assert.equal(personalBlock, '');

  // Business account with feature disabled -> must NOT inject
  const disabledBlock = buildBusinessCatalogPromptBlock({
    isBusinessAccount: true,
    items,
    config: { ...config, prioritizeBusinessCatalog: false },
  });
  assert.equal(disabledBlock, '');

  // Business account with feature enabled -> injects ranked catalog items
  const businessBlock = buildBusinessCatalogPromptBlock({
    isBusinessAccount: true,
    businessProfileName: 'OdontoPrime Oficial',
    items,
    config,
    incomingText: 'Quero saber sobre alinhador invisível',
  });
  assert.match(businessBlock, /CATÁLOGO OFICIAL WHATSAPP BUSINESS ATIVO/);
  assert.match(businessBlock, /OdontoPrime Oficial/);
  assert.match(businessBlock, /Ranking #1/);
  assert.match(businessBlock, /Alinhador Invisível/);
});

test('selectPrimarySalesCatalogItems respects maxItemsInAiPrompt and boosts category/keyword relevance', () => {
  const items = createSeedCatalogForNiche('automotivo');
  const config = { ...createDefaultCatalogSalesConfig(), maxItemsInAiPrompt: 2 };

  const selected = selectPrimarySalesCatalogItems(items, config, {
    leadCategory: 'Picape',
    messageText: 'Preciso de uma picape 4x4 diesel',
  });
  assert.equal(selected.length, 2);
  assert.ok(selected.some((item) => item.category === 'Picape'));
});

test('mapBaileysProductToCatalogItem normalizes Baileys milli-unit prices and preserves existing telemetry', () => {
  const existing = makeProduct({
    id: 'wa-cat-prod99',
    externalProductId: 'prod99',
    name: 'Nome Antigo',
    priceBRL: 150,
    manualPriority: 88,
    offersCount: 40,
    salesCount: 12,
    revenueBRL: 1800,
  });

  const mapped = mapBaileysProductToCatalogItem(
    {
      id: 'prod99',
      name: 'Kit Premium Atualizado',
      retailerId: 'SKU-99',
      description: 'Descrição oficial do WhatsApp Business',
      price: 299900, // R$ 299,90 in WhatsApp price1000 format
      currency: 'BRL',
      availability: 'in stock',
      isHidden: false,
      imageUrls: { original: 'https://cdn.example.com/kit.jpg' },
    },
    existing,
  );

  assert.equal(mapped.id, 'wa-cat-prod99');
  assert.equal(mapped.name, 'Kit Premium Atualizado');
  assert.equal(mapped.priceBRL, 299.9);
  assert.equal(mapped.manualPriority, 88);
  assert.equal(mapped.offersCount, 40);
  assert.equal(mapped.salesCount, 12);
  assert.equal(mapped.source, 'whatsapp_business_sync');
});

test('detectMentionedCatalogProducts finds catalog items by name or SKU and validates new item input strictly', () => {
  const items = createSeedCatalogForNiche('delivery');
  const mentioned = detectMentionedCatalogProducts(
    'Posso enviar agora o Combo Artesanal Duplo + Fritas + Refrigerante 2L ou a opção DEL-PIZ-02!',
    items,
  );
  assert.equal(mentioned.length, 2);

  assert.equal(validateNewCatalogItemInput({ name: 'A', priceBRL: 100 }).valid, false);
  assert.equal(validateNewCatalogItemInput({ name: 'Item Válido', priceBRL: -10 }).valid, false);
  assert.equal(
    validateNewCatalogItemInput({
      name: 'Item Seguro',
      priceBRL: 199,
      productUrl: 'http://localhost:8080/x',
    }).valid,
    false,
  );
  assert.equal(
    validateNewCatalogItemInput({
      name: 'Item Seguro',
      priceBRL: 199,
      productUrl: 'https://minhaloja.com.br/item',
    }).valid,
    true,
  );

  const ranked = rankCatalogProducts(items, createDefaultCatalogSalesConfig());
  const summary = computeCatalogAnalyticsSummary(ranked);
  assert.equal(summary.totalItems, items.length);
  assert.ok(summary.topProduct !== null);
  assert.equal(summary.topProduct?.rank, 1);
});
