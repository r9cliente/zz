import test from 'node:test';
import assert from 'node:assert/strict';
import { PROFESSION_PLAYBOOKS, type ProfessionKey } from './professionPlaybooks';
import {
  ECOMMERCE_ADDONS,
  ECOMMERCE_FAQS,
  ECOMMERCE_INTEGRATIONS,
  ECOMMERCE_SCENARIOS,
  ECOMMERCE_STOREFRONT_DEMO_ITEMS,
  EXTERNAL_STOCK_CONNECTORS,
  REGULATED_VERTICAL_DIRECTORY,
  STOCK_FALLBACK_CATALOG,
  computeEcommerceAddonsTotal,
  computeEcommerceRecoveryImpact,
  evaluateStockFulfillmentFlow,
  resolvePublicVerticalPath,
} from './ecommercePlaybook';

test('All 10 specialized verticals have complete, domain-authentic playbooks with zero empty arrays', () => {
  const expectedKeys: ProfessionKey[] = [
    'advogados',
    'dentistas',
    'medicos',
    'contadores',
    'imobiliarias',
    'estetica',
    'consorcio',
    'nail_design',
    'barbeiro',
    'lash',
  ];

  assert.equal(REGULATED_VERTICAL_DIRECTORY.length, expectedKeys.length);

  for (const key of expectedKeys) {
    const pb = PROFESSION_PLAYBOOKS[key];
    assert.ok(pb, `Playbook missing for ${key}`);
    assert.ok(pb.councilTag.length >= 3, `Council tag missing for ${key}`);
    assert.equal(pb.pillars.length, 4, `${key} should have 4 pillars`);
    assert.equal(pb.dayInTheLife.length, 4, `${key} should have 4 day-in-the-life moments`);
    assert.equal(pb.scenarios.length, 3, `${key} should have 3 WhatsApp scenarios`);
    assert.equal(pb.specializedTeam.length, 3, `${key} should have 3 specialized agents`);
    assert.ok(pb.ethicsNote.length > 30, `${key} must document regulatory ethics compliance`);

    for (const sc of pb.scenarios) {
      assert.ok(sc.messages.length >= 4, `Scenario ${sc.id} must have >= 4 messages`);
      assert.ok(sc.crmOutcome.length > 15);
    }
  }
});

test('New regulated playbooks maintain strict council references without cross-domain leaks', () => {
  assert.match(PROFESSION_PLAYBOOKS.medicos.ethicsNote, /CFM|2\.336/i);
  assert.match(PROFESSION_PLAYBOOKS.contadores.ethicsNote, /CFC|NBC PG 01|Contador/i);
  assert.match(PROFESSION_PLAYBOOKS.imobiliarias.ethicsNote, /CRECI|COFECI/i);
  assert.match(PROFESSION_PLAYBOOKS.estetica.ethicsNote, /ANVISA|Biomedicina|Estética/i);
  assert.match(PROFESSION_PLAYBOOKS.consorcio.ethicsNote, /11\.795|Banco Central|ABAC/i);
  assert.match(PROFESSION_PLAYBOOKS.nail_design.ethicsNote, /biossegurança|esterilização|vigilância/i);
  assert.match(PROFESSION_PLAYBOOKS.barbeiro.ethicsNote, /higienização|tolerância|combos/i);
  assert.match(PROFESSION_PLAYBOOKS.lash.ethicsNote, /sensibilidade ocular|pré-anamnese|biossegurança/i);

  // No medical/legal/dental leaks inside contadores or imobiliarias
  const contJson = JSON.stringify(PROFESSION_PLAYBOOKS.contadores);
  assert.doesNotMatch(contJson, /\b(radiografia|panorâmica|alinhador|petição|CNIS|TRCT)\b/i);

  const imobJson = JSON.stringify(PROFESSION_PLAYBOOKS.imobiliarias);
  assert.doesNotMatch(imobJson, /\b(radiografia|CRO|OAB|petição|DAS|eSocial)\b/i);
});

test('computeEcommerceRecoveryImpact computes realistic cart recovery, GMV, SAC hours, and ROI multiple', () => {
  const result = computeEcommerceRecoveryImpact({
    monthlyOrders: 400,
    avgOrderValue: 280,
    cartAbandonmentPercent: 70,
    aiRecoveryRatePercent: 22,
  });

  // 400 orders at 30% completion => ~933 abandoned carts/month; 22% recovery => ~205 recovered orders
  assert.ok(result.estimatedAbandonedCartsPerMonth >= 900);
  assert.ok(result.recoveredOrdersPerMonth >= 180);
  assert.equal(result.monthlyRevenueRecovered, result.recoveredOrdersPerMonth * 280);
  assert.equal(result.annualRevenueRecovered, result.monthlyRevenueRecovered * 12);
  assert.ok(result.sacHoursSavedPerWeek > 0);
  assert.ok(result.roiMultiple >= 50);

  // Clamping guards on invalid/extreme inputs
  const clamped = computeEcommerceRecoveryImpact({
    monthlyOrders: -50,
    avgOrderValue: 0,
    cartAbandonmentPercent: 5,
    aiRecoveryRatePercent: 0,
  });
  assert.ok(clamped.estimatedAbandonedCartsPerMonth >= 1);
  assert.ok(clamped.recoveredOrdersPerMonth >= 1);
  assert.ok(clamped.monthlyRevenueRecovered >= 30);
  assert.ok(clamped.roiMultiple >= 1);
});

test('Ecommerce exclusive playbook provides 4 commerce scenarios, 3 demo storefront products, integrations, and FAQs', () => {
  assert.equal(ECOMMERCE_SCENARIOS.length, 4);
  assert.equal(ECOMMERCE_STOREFRONT_DEMO_ITEMS.length, 3);
  assert.ok(ECOMMERCE_INTEGRATIONS.length >= 6);
  assert.ok(ECOMMERCE_FAQS.length >= 6);
  assert.equal(ECOMMERCE_ADDONS.length, 6);
  assert.equal(EXTERNAL_STOCK_CONNECTORS.length, 3);
  assert.equal(STOCK_FALLBACK_CATALOG.length, 3);
});

test('computeEcommerceAddonsTotal deduplicates selections and applies 20% annual discount accurately', () => {
  const monthly = computeEcommerceAddonsTotal(
    ['external-stock-connector', 'smart-similars-engine', 'external-stock-connector'],
    'monthly',
  );
  assert.equal(monthly.count, 2);
  assert.equal(monthly.monthlyTotal, 149 + 97);
  assert.equal(monthly.effectiveTotal, 246);

  const annual = computeEcommerceAddonsTotal(
    ['external-stock-connector', 'supplier-backorder-quote', 'manager-approval-gate'],
    'annual',
  );
  assert.equal(annual.count, 3);
  assert.equal(annual.monthlyTotal, 149 + 179 + 129);
  assert.equal(annual.effectiveTotal, Math.round((149 + 179 + 129) * 0.8));

  const empty = computeEcommerceAddonsTotal([], 'annual');
  assert.equal(empty.count, 0);
  assert.equal(empty.effectiveTotal, 0);
});

test('evaluateStockFulfillmentFlow follows strict cascade: in-stock -> similars -> backorder only after supplier quote or manager approval', () => {
  const outOfStockItem = STOCK_FALLBACK_CATALOG[0]; // inStockQty = 0
  const inStockItem = STOCK_FALLBACK_CATALOG[2]; // inStockQty = 6

  // 1. Item in stock offers immediate purchase without needing approval
  const direct = evaluateStockFulfillmentFlow(inStockItem, {
    supplierQuoteStatus: 'pending',
    managerApprovalStatus: 'pending',
  });
  assert.equal(direct.stage, 'in_stock');
  assert.equal(direct.canOfferInStock, true);
  assert.equal(direct.canOfferBackorder, false);

  // 2. Out of stock & pending approvals -> offers similars, keeps backorder locked
  const pending = evaluateStockFulfillmentFlow(outOfStockItem, {
    supplierQuoteStatus: 'pending',
    managerApprovalStatus: 'pending',
  });
  assert.equal(pending.stage, 'similars_and_pending_quote');
  assert.equal(pending.canOfferSimilars, true);
  assert.equal(pending.canOfferBackorder, false);

  // 3. Supplier quote approved unlocks backorder
  const supplierOk = evaluateStockFulfillmentFlow(outOfStockItem, {
    supplierQuoteStatus: 'approved',
    managerApprovalStatus: 'pending',
  });
  assert.equal(supplierOk.stage, 'backorder_approved');
  assert.equal(supplierOk.canOfferBackorder, true);
  assert.equal(supplierOk.approvedBy, 'supplier');
  assert.match(supplierOk.aiReplyPreview, /sob encomenda/i);

  // 4. Manager explicit approval unlocks backorder even if supplier quote is still pending/rejected
  const managerOk = evaluateStockFulfillmentFlow(outOfStockItem, {
    supplierQuoteStatus: 'rejected',
    managerApprovalStatus: 'approved',
  });
  assert.equal(managerOk.stage, 'backorder_approved');
  assert.equal(managerOk.canOfferBackorder, true);
  assert.equal(managerOk.approvedBy, 'manager');

  // 5. Both approved registers 'both'
  const bothOk = evaluateStockFulfillmentFlow(outOfStockItem, {
    supplierQuoteStatus: 'approved',
    managerApprovalStatus: 'approved',
  });
  assert.equal(bothOk.approvedBy, 'both');

  // 6. Both rejected blocks backorder and focuses on in-stock similars
  const blocked = evaluateStockFulfillmentFlow(outOfStockItem, {
    supplierQuoteStatus: 'rejected',
    managerApprovalStatus: 'rejected',
  });
  assert.equal(blocked.stage, 'backorder_blocked');
  assert.equal(blocked.canOfferBackorder, false);
  assert.equal(blocked.canOfferSimilars, true);
});

test('resolvePublicVerticalPath resolves all regulated routes and /ecommerce cleanly', () => {
  assert.equal(resolvePublicVerticalPath('/'), '/');
  assert.equal(resolvePublicVerticalPath('/advogados/'), '/advogados');
  assert.equal(resolvePublicVerticalPath('/medicos'), '/medicos');
  assert.equal(resolvePublicVerticalPath('/contadores'), '/contadores');
  assert.equal(resolvePublicVerticalPath('/imobiliarias'), '/imobiliarias');
  assert.equal(resolvePublicVerticalPath('/estetica'), '/estetica');
  assert.equal(resolvePublicVerticalPath('/consorcio'), '/consorcio');
  assert.equal(resolvePublicVerticalPath('/nail-design/'), '/nail-design');
  assert.equal(resolvePublicVerticalPath('/barbeiro'), '/barbeiro');
  assert.equal(resolvePublicVerticalPath('/lash'), '/lash');
  assert.equal(resolvePublicVerticalPath('/ecommerce'), '/ecommerce');
  assert.equal(resolvePublicVerticalPath('/desconhecido'), null);
});

