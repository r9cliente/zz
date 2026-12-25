import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBreakevenTenants,
  computeModuleExperimentScorecard,
  createSeedServiceModulesState,
  maskCnpjForDisplay,
  resolveTenantCohort,
  sanitizeServiceModuleConfigPatch,
  validateTenantSubscriptionInput,
} from './serviceModuleExperiments.js';

describe('serviceModuleExperiments', () => {
  it('assigns tenants deterministically in ab_test mode and respects manual overrides', () => {
    const seed = createSeedServiceModulesState();
    const mod = seed.modules[0];

    const first = resolveTenantCohort({ module: mod, tenantId: 'tenant-alpha' });
    const second = resolveTenantCohort({ module: mod, tenantId: 'tenant-alpha' });
    assert.equal(first, second);

    const forced = resolveTenantCohort({
      module: mod,
      tenantId: 'tenant-alpha',
      overrides: { 'contabilidade:tenant-alpha': first === 'in_house' ? 'partner_bridge' : 'in_house' },
    });
    assert.notEqual(forced, first);

    assert.equal(
      resolveTenantCohort({ module: { ...mod, experimentMode: 'in_house_only' }, tenantId: 't-1' }),
      'in_house',
    );
    assert.equal(
      resolveTenantCohort({ module: { ...mod, experimentMode: 'partner_bridge_only' }, tenantId: 't-2' }),
      'partner_bridge',
    );
  });

  it('computes breakeven tenant count accurately', () => {
    const seed = createSeedServiceModulesState();
    const mod = seed.modules[0];
    // inHouse unit net: 297 - 65 = 232; bridge unit net: 249 * 0.2 = 49.8; advantage = 182.2
    // ceil(3500 / 182.2) = 20 tenants
    assert.equal(computeBreakevenTenants(mod), 20);

    const impossible = {
      ...mod,
      inHouse: { ...mod.inHouse, monthlyPriceBRL: 100, variableCostPerTenantBRL: 80 },
    };
    assert.equal(computeBreakevenTenants(impossible), null);
  });

  it('scores both cohorts accurately showing why bridge wins at small scale', () => {
    const seed = createSeedServiceModulesState();
    const mod = seed.modules[0];
    const scorecard = computeModuleExperimentScorecard(mod, seed.impressions, seed.subscriptions);

    assert.equal(scorecard.inHouse.activeCount, 2);
    assert.equal(scorecard.inHouse.platformGrossRevenueBRL, 594);
    assert.equal(scorecard.inHouse.fixedCostAllocatedBRL, 3500);
    assert.equal(scorecard.inHouse.variableCostTotalBRL, 130);
    assert.equal(scorecard.inHouse.netMonthlyProfitBRL, -3036);

    assert.equal(scorecard.partnerBridge.activeCount, 2);
    assert.equal(scorecard.partnerBridge.platformGrossRevenueBRL, 99.6);
    assert.equal(scorecard.partnerBridge.fixedCostAllocatedBRL, 0);
    assert.equal(scorecard.partnerBridge.netMonthlyProfitBRL, 99.6);

    assert.equal(scorecard.currentWinningMode, 'partner_bridge');
    assert.equal(scorecard.breakevenTenants, 20);
  });

  it('flips winner to in_house once active tenants exceed breakeven', () => {
    const seed = createSeedServiceModulesState();
    const mod = seed.modules[0];
    const manySubs = Array.from({ length: 25 }, (_, i) => ({
      ...seed.subscriptions[0],
      id: `sub-ih-${i}`,
      tenantId: `t-ih-${i}`,
    }));
    const scorecard = computeModuleExperimentScorecard(mod, seed.impressions, manySubs);
    assert.equal(scorecard.currentWinningMode, 'in_house');
    assert.ok(scorecard.inHouse.netMonthlyProfitBRL > 0);
  });

  it('sanitizes config patches and validates tenant subscription inputs safely', () => {
    const seed = createSeedServiceModulesState();
    const patched = sanitizeServiceModuleConfigPatch(
      {
        experimentMode: 'ab_test',
        inHouseSplitPercent: 140,
        partnerBridge: { platformCommissionPercent: 25 },
      },
      seed.modules[0],
    );
    assert.equal(patched.valid, true);
    if (patched.valid) {
      assert.equal(patched.next.inHouseSplitPercent, 100);
      assert.equal(patched.next.partnerBridge.platformCommissionPercent, 25);
    }

    assert.equal(
      validateTenantSubscriptionInput({ taxRegime: 'mei', contactWhatsapp: '123' }).valid,
      false,
    );
    assert.equal(
      validateTenantSubscriptionInput({
        taxRegime: 'simples',
        cnpj: '12345',
        contactWhatsapp: '11988887777',
      }).valid,
      false,
    );
    const okSub = validateTenantSubscriptionInput({
      taxRegime: 'simples',
      cnpj: '12.345.678/0001-90',
      contactWhatsapp: '(11) 98888-7777',
      notes: 'Abrir empresa este mês',
    });
    assert.equal(okSub.valid, true);
    if (okSub.valid) {
      assert.equal(maskCnpjForDisplay(okSub.data.cnpjRaw), '12.***.***/0001-90');
    }
  });
});
