import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DELIVERY_PLAYBOOK_FAQS,
  DELIVERY_PRECONDITIONS_SHOWCASE,
  DELIVERY_SCENARIOS,
  computeDeliveryRoutingImpact,
} from './deliveryPlaybook.js';
import { resolvePublicVerticalPath } from './ecommercePlaybook.js';
import { normalizeSeoPathname, resolveRouteSeoMeta } from './growthSeoHardening.js';
import { buildLlmsFullTxt, buildLlmsTxt, buildRouteJsonLd } from './llmDiscovery.js';

describe('deliveryPlaybook and /para-delivery routing/SEO', () => {
  it('computes conservative savings and capacity metrics safely', () => {
    const result = computeDeliveryRoutingImpact({
      ordersPerDay: 100,
      activeCouriers: 5,
      avgMinutesDispatchManual: 3,
      avgTicketBRL: 80,
    });
    assert.equal(result.ordersPerMonth, 3000);
    assert.ok(result.hoursSavedPerMonth > 50, `Expected >50h saved, got ${result.hoursSavedPerMonth}`);
    assert.ok(result.monthlyCostSavedBRL > 2000, `Expected >R$2000 saved, got ${result.monthlyCostSavedBRL}`);
    assert.ok(result.extraOrdersCapacityPerMonth > 0);
    assert.ok(result.roiMultiple >= 1.2);
  });

  it('clamps extreme slider values without returning NaN', () => {
    const low = computeDeliveryRoutingImpact({
      ordersPerDay: -50,
      activeCouriers: 0,
      avgMinutesDispatchManual: 0,
      avgTicketBRL: -10,
    });
    assert.equal(Number.isFinite(low.monthlyCostSavedBRL), true);
    assert.equal(low.ordersPerMonth, 300);
  });

  it('includes complete showcase content (4 preconditions, scenarios, FAQs)', () => {
    assert.equal(DELIVERY_PRECONDITIONS_SHOWCASE.length, 4);
    assert.ok(DELIVERY_SCENARIOS.length >= 3);
    assert.ok(DELIVERY_PLAYBOOK_FAQS.length >= 4);
  });

  it('registers /para-delivery as public indexable route and keeps /delivery noindex', () => {
    assert.equal(resolvePublicVerticalPath('/para-delivery'), '/para-delivery');
    assert.equal(normalizeSeoPathname('/vendas-delivery'), '/para-delivery');
    assert.equal(normalizeSeoPathname('/delivery-vendas'), '/para-delivery');

    const salesSeo = resolveRouteSeoMeta('/para-delivery', 'https://example.com');
    assert.equal(salesSeo.robots, 'index, follow');
    assert.match(salesSeo.title, /Delivery/i);

    const workspaceSeo = resolveRouteSeoMeta('/delivery', 'https://example.com');
    assert.match(workspaceSeo.robots, /noindex/i);
  });

  it('publishes /para-delivery in llms.txt, llms-full.txt, and JSON-LD schema', () => {
    const origin = 'https://example.com';
    assert.match(buildLlmsTxt(origin), /\/para-delivery/);
    assert.match(buildLlmsFullTxt(origin), /Delivery & Roteirização Automática/);

    const ld = buildRouteJsonLd('/para-delivery', origin) as { '@graph': Array<{ '@type': string }> };
    const types = ld['@graph'].map((n) => n['@type']);
    assert.ok(types.includes('SoftwareApplication'));
    assert.ok(types.includes('FAQPage'));
    assert.ok(types.includes('BreadcrumbList'));
  });
});
