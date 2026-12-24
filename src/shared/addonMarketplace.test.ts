import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeAddonRevenueSplit,
  extractConfigSchemaKeys,
  filterMarketplaceAddons,
  isSafeHttpOrHttpsUrl,
  slugifyAddonName,
  validateMarketplaceAddonInput,
} from './addonMarketplace.js';
import {
  cancelTenantAddonSubscription,
  createMarketplaceAddonDraft,
  listPublishedMarketplaceAddons,
  purgeMarketplaceTestRecords,
  reviewMarketplaceAddon,
  submitMarketplaceAddonForReview,
  subscribeTenantToAddon,
  updateMarketplaceAddonDraft,
} from '../server/addonMarketplaceStore.js';

const BASE_VALID_PAYLOAD = {
  name: 'Teste Omie ERP Sync',
  slug: 'teste-omie-erp-sync-ut',
  tagline: 'Sincroniza estoque e pedidos do Omie direto no WhatsApp.',
  description:
    'Add-on de teste automatizado para validar criação, revisão obrigatória, aprovação e contratação no Marketplace.',
  version: '1.0.0',
  category: 'erp_estoque',
  authorName: 'Dev QA Studio',
  extensionPoint: 'erp_stock_connector',
  endpointUrl: 'https://addons.example.com/omie-sync',
  docsUrl: 'https://docs.example.com/omie-sync',
  webhookEvents: ['message.received'],
  configSchemaJson: JSON.stringify({ appKey: 'Chave Omie', appSecret: 'Segredo Omie' }),
  pricingModel: 'mensal',
  priceBRL: 100,
  trialDays: 7,
  iconEmoji: '📦',
  accentHex: '#10b981',
  tags: ['ERP', 'Omie'],
};

test('slugifyAddonName normalizes accents and symbols', () => {
  assert.equal(slugifyAddonName('Integração PIX Rápida!'), 'integracao-pix-rapida');
});

test('isSafeHttpOrHttpsUrl strictly enforces HTTPS when required', () => {
  assert.equal(isSafeHttpOrHttpsUrl('https://api.example.com/hook', true), true);
  assert.equal(isSafeHttpOrHttpsUrl('http://api.example.com/hook', true), false);
  assert.equal(isSafeHttpOrHttpsUrl('javascript:alert(1)', true), false);
  assert.equal(isSafeHttpOrHttpsUrl('data:text/html,<script>', true), false);
});

test('validateMarketplaceAddonInput rejects unsafe URLs and malformed JSON schema', () => {
  const badUrl = validateMarketplaceAddonInput({
    ...BASE_VALID_PAYLOAD,
    endpointUrl: 'javascript:alert(1)',
  });
  assert.equal(badUrl.valid, false);

  const badDocs = validateMarketplaceAddonInput({
    ...BASE_VALID_PAYLOAD,
    docsUrl: 'http://insecure.example.com',
  });
  assert.equal(badDocs.valid, false);

  const badJson = validateMarketplaceAddonInput({
    ...BASE_VALID_PAYLOAD,
    configSchemaJson: '{not-valid-json',
  });
  assert.equal(badJson.valid, false);

  const badPrice = validateMarketplaceAddonInput({
    ...BASE_VALID_PAYLOAD,
    pricingModel: 'mensal',
    priceBRL: 0,
  });
  assert.equal(badPrice.valid, false);

  const good = validateMarketplaceAddonInput(BASE_VALID_PAYLOAD);
  assert.equal(good.valid, true);
});

test('computeAddonRevenueSplit splits 80/20 accurately', () => {
  const split = computeAddonRevenueSplit(100, 20);
  assert.equal(split.grossBRL, 100);
  assert.equal(split.platformFeeBRL, 20);
  assert.equal(split.devPayoutBRL, 80);

  const freeSplit = computeAddonRevenueSplit(0, 20);
  assert.equal(freeSplit.grossBRL, 0);
  assert.equal(freeSplit.platformFeeBRL, 0);
  assert.equal(freeSplit.devPayoutBRL, 0);
});

test('extractConfigSchemaKeys parses valid JSON object keys', () => {
  const keys = extractConfigSchemaKeys(BASE_VALID_PAYLOAD.configSchemaJson);
  assert.equal(keys.length, 2);
  assert.equal(keys[0].key, 'appKey');
});

test('filterMarketplaceAddons filters by category, pricing, and search text', () => {
  const published = listPublishedMarketplaceAddons();
  assert.ok(published.length >= 4);

  const freeOnly = filterMarketplaceAddons(published, { pricing: 'gratis' });
  assert.ok(freeOnly.every((a) => a.pricingModel === 'gratis'));

  const logistics = filterMarketplaceAddons(published, { category: 'logistica' });
  assert.ok(logistics.some((a) => a.slug === 'melhor-envio-cotador'));

  const searched = filterMarketplaceAddons(published, { search: 'bling' });
  assert.ok(searched.some((a) => a.slug === 'bling-estoque-live'));
});

test('mandatory Super Admin approval lifecycle: draft -> em_revisao -> publicado -> edit returns to em_revisao -> subscribe -> cancel', () => {
  const createdAddonIds: string[] = [];
  const createdSubIds: string[] = [];

  try {
    // 1. Even if a caller injects publishImmediately, it stays rascunho
    const created = createMarketplaceAddonDraft({
      ownerTenantId: 'tenant-ut-dev',
      authorEmail: 'dev@ut.local',
      payload: { ...BASE_VALID_PAYLOAD, publishImmediately: true },
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    createdAddonIds.push(created.addon.id);
    assert.equal(created.addon.status, 'rascunho');

    // Draft MUST NOT appear in published catalog
    assert.equal(
      listPublishedMarketplaceAddons().some((a) => a.id === created.addon.id),
      false,
    );

    // 2. Submit for review ALWAYS goes to em_revisao (never straight to publicado)
    const submitted = submitMarketplaceAddonForReview({
      addonId: created.addon.id,
      ownerTenantId: 'tenant-ut-dev',
      isSuperAdmin: true,
    });
    assert.equal(submitted.ok, true);
    if (!submitted.ok) return;
    assert.equal(submitted.addon.status, 'em_revisao');

    // Still MUST NOT appear in store before explicit approval
    assert.equal(
      listPublishedMarketplaceAddons().some((a) => a.id === created.addon.id),
      false,
    );

    // Cannot subscribe while pending review
    const blockedSub = subscribeTenantToAddon({
      tenantId: 'tenant-ut-buyer',
      tenantName: 'Loja Teste',
      addonId: created.addon.id,
      configValues: { appKey: '123' },
    });
    assert.equal(blockedSub.ok, false);

    // 3. Super Admin explicitly approves it
    const approved = reviewMarketplaceAddon({
      addonId: created.addon.id,
      decision: 'publicado',
      reviewNote: 'Aprovado após conferência do endpoint.',
    });
    assert.equal(approved.ok, true);
    if (!approved.ok) return;
    assert.equal(approved.addon.status, 'publicado');
    assert.equal(
      listPublishedMarketplaceAddons().some((a) => a.id === created.addon.id),
      true,
    );

    // 4. Tenant subscribes successfully and duplicate is rejected (409)
    const subRes = subscribeTenantToAddon({
      tenantId: 'tenant-ut-buyer',
      tenantName: 'Loja Teste',
      addonId: created.addon.id,
      configValues: { appKey: 'chave-ok' },
    });
    assert.equal(subRes.ok, true);
    if (!subRes.ok) return;
    createdSubIds.push(subRes.subscription.id);
    assert.equal(subRes.subscription.status, 'trial');
    assert.equal(subRes.subscription.platformFeeBRL, 20);
    assert.equal(subRes.subscription.devPayoutBRL, 80);

    const dupSub = subscribeTenantToAddon({
      tenantId: 'tenant-ut-buyer',
      tenantName: 'Loja Teste',
      addonId: created.addon.id,
      configValues: {},
    });
    assert.equal(dupSub.ok, false);
    if (!dupSub.ok) assert.equal(dupSub.status, 409);

    // 5. Editing sensitive field (price/endpoint) sends published add-on back to em_revisao
    const edited = updateMarketplaceAddonDraft({
      addonId: created.addon.id,
      ownerTenantId: 'tenant-ut-dev',
      isSuperAdmin: false,
      payload: { endpointUrl: 'https://addons.example.com/omie-v2' },
    });
    assert.equal(edited.ok, true);
    if (!edited.ok) return;
    assert.equal(edited.addon.status, 'em_revisao');
    assert.equal(
      listPublishedMarketplaceAddons().some((a) => a.id === created.addon.id),
      false,
    );

    // 6. Cancel subscription
    const cancelled = cancelTenantAddonSubscription({
      tenantId: 'tenant-ut-buyer',
      subscriptionId: subRes.subscription.id,
    });
    assert.equal(cancelled.ok, true);
    if (cancelled.ok) assert.equal(cancelled.subscription.status, 'cancelada');
  } finally {
    purgeMarketplaceTestRecords(createdAddonIds, createdSubIds);
  }
});
