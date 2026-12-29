import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSuperCrmTrackingSnapshot,
  buildTrackingInstallSnippet,
  createDefaultTenantTrackingConfig,
  evaluateTenantTrackingReadiness,
  isValidGa4MeasurementId,
  isValidGtmContainerId,
  isValidMetaPixelId,
  sanitizeTenantTrackingUpdate,
} from './tenantTracking';

test('validates GA4, GTM and Meta Pixel ID formats strictly', () => {
  assert.equal(isValidGa4MeasurementId('G-ABCD123456'), true);
  assert.equal(isValidGa4MeasurementId('UA-12345'), false);
  assert.equal(isValidGtmContainerId('GTM-AB12CD3'), true);
  assert.equal(isValidGtmContainerId('GTM-1<script>'), false);
  assert.equal(isValidMetaPixelId('123456789012345'), true);
  assert.equal(isValidMetaPixelId('abc123'), false);
});

test('sanitizeTenantTrackingUpdate keeps secrets masked and rejects invalid IDs', () => {
  const bad = sanitizeTenantTrackingUpdate({
    ga4: { enabled: true, measurementId: 'invalid' },
  });
  assert.equal(bad.ok, false);

  const ok = sanitizeTenantTrackingUpdate({
    ga4: { enabled: true, measurementId: 'g-xyz987654', propertyId: '123456789', apiSecret: 'sec_live_supersecret99' },
    gtm: { enabled: true, containerId: 'gtm-k9p12x', dataLayerEventsEnabled: true },
    metaPixel: { enabled: true, pixelId: '987654321098765', adAccountId: '44556677', capiToken: 'EAAB_token_12345678' },
    events: ['PageView', 'Lead', 'Purchase', 'InvalidEvent' as never],
  });

  assert.equal(ok.ok, true);
  if (!ok.ok) return;
  assert.equal(ok.publicConfig.ga4.measurementId, 'G-XYZ987654');
  assert.equal(ok.publicConfig.ga4.hasApiSecret, true);
  assert.ok(!ok.publicConfig.ga4.apiSecretMask?.includes('supersecret99'));
  assert.equal(ok.publicConfig.gtm.containerId, 'GTM-K9P12X');
  assert.equal(ok.publicConfig.metaPixel.adAccountId, 'act_44556677');
  assert.equal(ok.publicConfig.metaPixel.hasCapiToken, true);
  assert.deepEqual(ok.publicConfig.events, ['PageView', 'Lead', 'Purchase']);
  assert.equal(ok.secrets.ga4ApiSecret, 'sec_live_supersecret99');
  assert.equal(ok.secrets.metaCapiToken, 'EAAB_token_12345678');

  const readiness = evaluateTenantTrackingReadiness(ok.publicConfig);
  assert.equal(readiness.activeCount, 3);
  assert.equal(readiness.percent, 100);
  assert.equal(readiness.hasServerCapi, true);
  assert.equal(readiness.hasGa4Server, true);

  const snippet = buildTrackingInstallSnippet(ok.publicConfig);
  assert.ok(snippet.includes('GTM-K9P12X'));
  assert.ok(snippet.includes('G-XYZ987654'));
  assert.ok(snippet.includes('987654321098765'));
});

test('buildSuperCrmTrackingSnapshot aggregates coverage across tenants without exposing secrets', () => {
  const full = createDefaultTenantTrackingConfig();
  full.ga4 = { enabled: true, measurementId: 'G-AAA111222', hasApiSecret: true, apiSecretMask: 'sec••••123' };
  full.gtm = { enabled: true, containerId: 'GTM-AAA111', dataLayerEventsEnabled: true };
  full.metaPixel = { enabled: true, pixelId: '111222333444555', advancedMatchingEnabled: true, hasCapiToken: true, capiTokenMask: 'EAA••••999' };
  full.eventCounts = { Lead: 12, Purchase: 3 };

  const partial = createDefaultTenantTrackingConfig();
  partial.metaPixel = { enabled: true, pixelId: '555666777888999', advancedMatchingEnabled: false, hasCapiToken: false };
  partial.eventCounts = { Lead: 4 };

  const snap = buildSuperCrmTrackingSnapshot([
    { id: 't1', companyName: 'Alfa', slug: 'alfa', nicheId: 'ecommerce', trackingConfig: full },
    { id: 't2', companyName: 'Beta', slug: 'beta', nicheId: 'clinica', trackingConfig: partial },
  ]);

  assert.equal(snap.summary.totalTenants, 2);
  assert.equal(snap.summary.tenantsWithGa4, 1);
  assert.equal(snap.summary.tenantsWithGtm, 1);
  assert.equal(snap.summary.tenantsWithMetaPixel, 2);
  assert.equal(snap.summary.tenantsFullyConfigured, 1);
  assert.equal(snap.summary.totalEventsTracked, 19);
  assert.equal(snap.summary.totalConversions, 19);
  assert.equal(snap.rows[0].tenantId, 't1');
  assert.equal(snap.dailySeries.length, 7);
});

test('sanitizes tracking events, maps GA4 names, and rolls up daily traffic and conversions', async () => {
  const {
    applyTrackingEventToConfig,
    buildGa4MeasurementProtocolPayload,
    mapToGa4EventName,
    sanitizeTrackingEventPayload,
  } = await import('./tenantTracking');

  assert.equal(mapToGa4EventName('PageView'), 'page_view');
  assert.equal(mapToGa4EventName('Lead'), 'generate_lead');
  assert.equal(mapToGa4EventName('Purchase'), 'purchase');
  assert.equal(mapToGa4EventName('InitiateCheckout'), 'begin_checkout');

  const badEv = sanitizeTrackingEventPayload({ eventName: 'DropTable' });
  assert.equal(badEv.ok, false);

  const badVal = sanitizeTrackingEventPayload({ eventName: 'Purchase', value: -5 });
  assert.equal(badVal.ok, false);

  const pv = sanitizeTrackingEventPayload({
    eventName: 'PageView',
    pagePath: '/crm?token=secret123#top',
    source: 'app_router',
    clientId: 'client.12345',
  });
  assert.equal(pv.ok, true);
  if (!pv.ok) return;
  assert.equal(pv.event.pagePath, '/crm'); // strips query & hash

  const purchase = sanitizeTrackingEventPayload({
    eventName: 'Purchase',
    pagePath: '/faturas',
    value: 1490.5,
    currency: 'brl',
    clientId: 'client.12345',
  });
  assert.equal(purchase.ok, true);
  if (!purchase.ok) return;

  const mpPayload = buildGa4MeasurementProtocolPayload(purchase.event, 't-alfa');
  assert.equal(mpPayload.client_id, 'client.12345');
  assert.equal(mpPayload.events[0].name, 'purchase');
  assert.equal(mpPayload.events[0].params.value, 1490.5);
  assert.equal(mpPayload.events[0].params.currency, 'BRL');
  assert.equal(mpPayload.events[0].params.tenant_id, 't-alfa');

  const now = '2026-12-29T15:00:00.000Z';
  let cfg = createDefaultTenantTrackingConfig();
  cfg = applyTrackingEventToConfig(cfg, pv.event, {
    tenantId: 't-alfa',
    companyName: 'Alfa',
    eventId: 'ev-1',
    deliveredToGa4Mp: false,
    timestamp: now,
  });
  cfg = applyTrackingEventToConfig(cfg, purchase.event, {
    tenantId: 't-alfa',
    companyName: 'Alfa',
    eventId: 'ev-2',
    deliveredToGa4Mp: true,
    timestamp: now,
  });

  const readiness = evaluateTenantTrackingReadiness(cfg);
  assert.equal(readiness.pageViews, 1);
  assert.equal(readiness.conversions, 1);
  assert.equal(readiness.conversionRate, 100);
  assert.equal(readiness.conversionValueTotal, 1490.5);
  assert.equal(cfg.recentEvents?.length, 2);
  assert.equal(cfg.recentEvents?.[0].id, 'ev-2');
  assert.equal(cfg.dailyMetrics?.length, 7);
  const todayBucket = cfg.dailyMetrics?.[6];
  assert.equal(todayBucket?.pageViews, 1);
  assert.equal(todayBucket?.conversions, 1);
  assert.equal(todayBucket?.revenue, 1490.5);

  const snap = buildSuperCrmTrackingSnapshot(
    [{ id: 't-alfa', companyName: 'Alfa', slug: 'alfa', nicheId: 'ecommerce', trackingConfig: cfg }],
    now,
  );
  assert.equal(snap.summary.totalPageViews, 1);
  assert.equal(snap.summary.totalConversions, 1);
  assert.equal(snap.summary.overallConversionRate, 100);
  assert.equal(snap.summary.totalConversionValue, 1490.5);
  assert.equal(snap.summary.ga4MpDeliveredCount, 1);
  assert.equal(snap.recentEvents.length, 2);
});

test('validates dedicated retargeting fields and builds custom retargeting audience blueprints', async () => {
  const { buildTenantRetargetingAudiences } = await import('./tenantTracking');

  // Reject unsafe server GTM URL
  const badUrl = sanitizeTenantTrackingUpdate({
    gtm: { enabled: false, serverContainerUrl: 'javascript:alert(1)' },
  });
  assert.equal(badUrl.ok, false);

  const badHttp = sanitizeTenantTrackingUpdate({
    gtm: { enabled: false, serverContainerUrl: 'http://insecure.example.com' },
  });
  assert.equal(badHttp.ok, false);

  // Reject invalid lookback days
  const badDays = sanitizeTenantTrackingUpdate({
    retargeting: { lookbackDays: 45 as never },
  });
  assert.equal(badDays.ok, false);

  const valid = sanitizeTenantTrackingUpdate({
    ga4: {
      enabled: true,
      measurementId: 'G-RET123456',
      propertyId: '99887766',
      audienceId: 'aud_vip_30d',
    },
    gtm: {
      enabled: true,
      containerId: 'GTM-RET123',
      environmentName: 'Live',
      serverContainerUrl: 'https://ss.odontoprime.com.br',
      dataLayerEventsEnabled: true,
    },
    metaPixel: {
      enabled: true,
      pixelId: '222333444555666',
      adAccountId: '77889900',
      customAudienceId: '123456789012',
      catalogId: '987654321098',
      advancedMatchingEnabled: true,
    },
    retargeting: {
      lookbackDays: 60,
      highIntentEvents: ['Lead', 'InitiateCheckout'],
      excludeConverters: true,
      audienceTagPrefix: 'Odonto Prime',
    },
  });
  assert.equal(valid.ok, true);
  if (!valid.ok) return;

  assert.equal(valid.publicConfig.ga4.audienceId, 'aud_vip_30d');
  assert.equal(valid.publicConfig.gtm.environmentName, 'Live');
  assert.equal(valid.publicConfig.gtm.serverContainerUrl, 'https://ss.odontoprime.com.br');
  assert.equal(valid.publicConfig.metaPixel.customAudienceId, '123456789012');
  assert.equal(valid.publicConfig.metaPixel.catalogId, '987654321098');
  assert.equal(valid.publicConfig.metaPixel.advancedMatchingEnabled, true);
  assert.equal(valid.publicConfig.retargeting.lookbackDays, 60);
  assert.equal(valid.publicConfig.retargeting.audienceTagPrefix, 'odonto_prime');

  valid.publicConfig.eventCounts = { PageView: 120, Lead: 18, InitiateCheckout: 6, Purchase: 3 };
  const blueprint = buildTenantRetargetingAudiences({
    id: 't-odonto',
    companyName: 'OdontoPrime',
    slug: 'odontoprime',
    trackingConfig: valid.publicConfig,
  });

  assert.equal(blueprint.identifiers.ga4AudienceId, 'aud_vip_30d');
  assert.equal(blueprint.identifiers.gtmServerContainerUrl, 'https://ss.odontoprime.com.br');
  assert.equal(blueprint.identifiers.metaCustomAudienceId, '123456789012');
  assert.equal(blueprint.identifiers.metaCatalogId, '987654321098');
  assert.equal(blueprint.audiences.length, 4);
  assert.equal(blueprint.audiences[0].matchedEventsCount, 120);
  assert.equal(blueprint.audiences[1].matchedEventsCount, 24);
  assert.equal(blueprint.audiences[2].matchedEventsCount, 6);
  assert.equal(blueprint.audiences[3].matchedEventsCount, 3);
  assert.deepEqual(blueprint.audiences[0].excludedEvents, ['Purchase']);
});

