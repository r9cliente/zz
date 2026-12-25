import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AFFILIATE_TIERS,
  NEIGHBORHOOD_PLAYBOOKS,
  buildWhatsAppShareUrl,
  calculateAffiliateEarnings,
  resolveAffiliateTier,
  slugifyAffiliateCode,
  validatePublicAffiliateRegistration,
} from './affiliateProgram.js';

describe('affiliateProgram', () => {
  it('resolves escalating recurring commission tiers accurately', () => {
    assert.equal(resolveAffiliateTier(0).id, 'iniciante');
    assert.equal(resolveAffiliateTier(4).commissionRatePercent, 20);
    assert.equal(resolveAffiliateTier(5).id, 'bairro');
    assert.equal(resolveAffiliateTier(14).commissionRatePercent, 25);
    assert.equal(resolveAffiliateTier(15).id, 'pro');
    assert.equal(resolveAffiliateTier(39).commissionRatePercent, 30);
    assert.equal(resolveAffiliateTier(40).id, 'embaixador');
    assert.equal(resolveAffiliateTier(120).commissionRatePercent, 35);
    assert.equal(AFFILIATE_TIERS.length, 4);
  });

  it('calculates recurring earnings, tier upgrades, and bonuses cleanly', () => {
    const starter = calculateAffiliateEarnings({ clientsCount: 3, avgPlanBRL: 200, months: 12 });
    assert.equal(starter.tier.id, 'iniciante');
    assert.equal(starter.perClientMonthlyBRL, 40);
    assert.equal(starter.monthlyCommissionBRL, 120);
    assert.equal(starter.annualCommissionBRL, 1440);
    assert.equal(starter.nextTier?.id, 'bairro');
    assert.equal(starter.clientsToNextTier, 2);

    const pro = calculateAffiliateEarnings({ clientsCount: 20, avgPlanBRL: 250, months: 12 });
    assert.equal(pro.tier.id, 'pro');
    assert.equal(pro.perClientMonthlyBRL, 75);
    assert.equal(pro.monthlyCommissionBRL, 1500);
    assert.equal(pro.activationBonusBRL, 300);
    assert.equal(pro.firstYearWithBonusesBRL, 18300);

    const ambassador = calculateAffiliateEarnings({ clientsCount: 40, avgPlanBRL: 300, months: 12 });
    assert.equal(ambassador.tier.id, 'embaixador');
    assert.equal(ambassador.monthlyCommissionBRL, 4200);
    assert.equal(ambassador.quarterlyBonusBRL, 6000);
    assert.equal(ambassador.nextTier, null);
    assert.equal(ambassador.clientsToNextTier, 0);
  });

  it('includes all four everyday neighborhood playbooks requested', () => {
    const ids = NEIGHBORHOOD_PLAYBOOKS.map((item) => item.id);
    assert.deepEqual(ids, ['hotdog', 'painter', 'lawyer', 'clinic']);
    for (const item of NEIGHBORHOOD_PLAYBOOKS) {
      assert.ok(item.whatsappScript.length > 40);
      assert.ok(item.estimatedPlanBRL >= 100);
    }
  });

  it('slugifies custom referral codes safely and falls back to first name', () => {
    assert.equal(slugifyAffiliateCode('João do Bairro!'), 'JOAODOBAIRRO');
    assert.equal(slugifyAffiliateCode('  ', 'Mariana Silva'), 'MARIANA20');
    assert.equal(slugifyAffiliateCode('ab', 'Lucas'), 'LUCAS20');
    assert.equal(slugifyAffiliateCode('DEV_SP25'), 'DEV_SP25');
  });

  it('validates public affiliate registration payloads strictly', () => {
    const badEmail = validatePublicAffiliateRegistration({
      name: 'Carlos Souza',
      email: 'invalido',
      whatsapp: '11988887777',
      city: 'Campinas - SP',
      pixKey: '11988887777',
    });
    assert.equal(badEmail.valid, false);

    const badPhone = validatePublicAffiliateRegistration({
      name: 'Carlos Souza',
      email: 'carlos@example.com',
      whatsapp: '1234',
      city: 'Campinas - SP',
      pixKey: '11988887777',
    });
    assert.equal(badPhone.valid, false);

    const shortCode = validatePublicAffiliateRegistration({
      name: 'Carlos Souza',
      email: 'carlos@example.com',
      whatsapp: '(11) 98888-7777',
      city: 'Campinas - SP',
      pixKey: 'carlos@example.com',
      preferredCode: 'ab',
    });
    assert.equal(shortCode.valid, false);

    const ok = validatePublicAffiliateRegistration({
      name: '  Carlos   Souza ',
      email: 'CARLOS@Example.com',
      whatsapp: '(11) 98888-7777',
      city: 'Campinas - SP',
      pixKey: 'carlos@example.com',
      preferredCode: 'carlos-bairro',
    });
    assert.equal(ok.valid, true);
    if (ok.valid) {
      assert.equal(ok.data.name, 'Carlos Souza');
      assert.equal(ok.data.email, 'carlos@example.com');
      assert.equal(ok.data.whatsapp, '11988887777');
      assert.equal(ok.data.referralCode, 'CARLOS-BAIRRO');
    }
  });

  it('builds safe WhatsApp share links with encoded parameters', () => {
    const url = buildWhatsAppShareUrl('https://zapsaas.app/?ref=CARLOS20', 'Oi vizinho!');
    assert.ok(url.startsWith('https://wa.me/?text='));
    assert.ok(url.includes(encodeURIComponent('https://zapsaas.app/?ref=CARLOS20')));
  });
});
