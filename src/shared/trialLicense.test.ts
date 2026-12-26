import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCanonicalTrialPayload,
  buildInstallationCrmNotes,
  buildStorePublicInfo,
  buildStoreWhatsAppLink,
  buildTrialTelemetryCsv,
  computeInstallationHealth,
  createDefaultTrialLicenseConfig,
  createEmptyContactInfo,
  createEmptySystemTelemetry,
  evaluateTrialStatus,
  formatGeoLabel,
  formatHardwarePreview,
  maskClientIp,
  normalizeHardwareFingerprint,
  normalizeTrialPlatform,
  resolveGeoFallbackFromContext,
  sanitizeContactInfo,
  sanitizeGeoLocation,
  sanitizeSystemTelemetry,
  validateTrialConfigPatch,
  type TrialLicensePublicRecord,
} from './trialLicense.js';

const SAMPLE_HEX = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';

test('normalizeHardwareFingerprint accepts raw or HW-prefixed SHA-256 and rejects invalid input', () => {
  assert.equal(normalizeHardwareFingerprint(SAMPLE_HEX), SAMPLE_HEX);
  assert.equal(normalizeHardwareFingerprint(`HW-${SAMPLE_HEX.toUpperCase()}`), SAMPLE_HEX);
  assert.equal(normalizeHardwareFingerprint(`hw:${SAMPLE_HEX}`), SAMPLE_HEX);
  assert.equal(normalizeHardwareFingerprint('short-id'), null);
  assert.equal(normalizeHardwareFingerprint(12345), null);
  assert.equal(formatHardwarePreview(SAMPLE_HEX), 'HW-A1B2C3••••8F90');
});

test('normalizeTrialPlatform maps runtime strings safely and maskClientIp hides host octets', () => {
  assert.equal(normalizeTrialPlatform('win32'), 'windows');
  assert.equal(normalizeTrialPlatform('Linux'), 'linux');
  assert.equal(normalizeTrialPlatform('darwin'), 'macos');
  assert.equal(normalizeTrialPlatform('other'), 'unknown');
  assert.equal(maskClientIp('187.45.120.88'), '187.45.120.xxx');
  assert.equal(maskClientIp('::ffff:10.0.0.4'), '10.0.0.xxx');
});

test('evaluateTrialStatus and computeInstallationHealth classify active/online/idle/offline/expired/revoked', () => {
  const now = new Date('2026-12-24T12:00:00.000Z');
  assert.deepEqual(evaluateTrialStatus({ expiresAt: '2026-12-31T12:00:00.000Z' }, now), {
    status: 'active',
    daysRemaining: 7,
  });
  assert.equal(
    computeInstallationHealth(
      { expiresAt: '2026-12-31T12:00:00.000Z', lastVerifiedAt: '2026-12-24T11:50:00.000Z' },
      now,
    ),
    'online',
  );
  assert.equal(
    computeInstallationHealth(
      { expiresAt: '2026-12-31T12:00:00.000Z', lastVerifiedAt: '2026-12-24T06:00:00.000Z' },
      now,
    ),
    'idle',
  );
  assert.equal(
    computeInstallationHealth(
      { expiresAt: '2026-12-31T12:00:00.000Z', lastVerifiedAt: '2026-12-20T06:00:00.000Z' },
      now,
    ),
    'offline',
  );
  assert.equal(
    computeInstallationHealth(
      { expiresAt: '2026-12-20T12:00:00.000Z', lastVerifiedAt: '2026-12-24T11:59:00.000Z' },
      now,
    ),
    'expired',
  );
});

test('sanitizers, CRM notes, and CSV export neutralize formula injection', () => {
  const contact = sanitizeContactInfo({
    companyName: '=HYPERLINK("http://evil")',
    contactName: 'Maria Silva',
    email: 'MARIA@EMPRESA.COM',
    phone: '11999998888',
    cityState: 'São Paulo/SP',
    segment: 'Autopeças',
  });
  assert.equal(contact.email, 'maria@empresa.com');

  const telemetry = sanitizeSystemTelemetry({
    osVersion: 'Windows 11 Pro',
    cpuCores: 8,
    ramTotalGb: 16.44,
    diskFreeGb: 240.2,
    messagesCount: 42,
    leadsCount: 7,
    whatsappConnected: true,
    ipMasked: '1.2.3.4', // must not trust client-supplied ipMasked
  });
  assert.equal(telemetry.ramTotalGb, 16.4);
  assert.equal(telemetry.ipMasked, '');

  const rec: TrialLicensePublicRecord = {
    id: 'trl-1',
    licenseKey: 'TRIAL-1234',
    hardwareIdPreview: formatHardwarePreview(SAMPLE_HEX),
    platform: 'windows',
    machineLabel: 'CAIXA-01',
    installerVersion: '1.0.0',
    status: 'active',
    healthStatus: 'online',
    daysRemaining: 7,
    issuedAt: '2026-12-24T12:00:00.000Z',
    expiresAt: '2026-12-31T12:00:00.000Z',
    firstSeenAt: '2026-12-24T12:00:00.000Z',
    lastLaunchAt: '2026-12-24T12:00:00.000Z',
    lastVerifiedAt: '2026-12-24T12:00:00.000Z',
    signatureKeyId: 'ed25519-test',
    activationCount: 1,
    heartbeatCount: 3,
    contact: { ...createEmptyContactInfo(), ...contact },
    telemetry: { ...createEmptySystemTelemetry(), ...telemetry, ipMasked: '187.45.120.xxx' },
    recentEvents: [],
  };
  const notes = buildInstallationCrmNotes(rec);
  assert.ok(notes.includes('TRIAL-1234'));
  assert.ok(notes.includes('16.4 GB RAM'));
  const csv = buildTrialTelemetryCsv([rec]);
  assert.ok(csv.includes("'=HYPERLINK"));
  assert.ok(csv.startsWith('\uFEFFID;'));
});

test('buildCanonicalTrialPayload is deterministic and validateTrialConfigPatch rejects invalid days', () => {
  const p = {
    trialId: 'trl-1',
    licenseKey: 'TRIAL-1234-5678',
    hardwareIdPreview: formatHardwarePreview(SAMPLE_HEX),
    hardwareHash: SAMPLE_HEX,
    platform: 'windows' as const,
    installerVersion: '1.0.0',
    issuedAt: '2026-12-24T12:00:00.000Z',
    expiresAt: '2026-12-31T12:00:00.000Z',
    keyId: 'key-1',
    singleUsePerHardware: true as const,
  };
  assert.equal(buildCanonicalTrialPayload(p), buildCanonicalTrialPayload({ ...p }));
  const def = createDefaultTrialLicenseConfig();
  assert.equal(validateTrialConfigPatch({ trialDays: 0 }, def).ok, false);
  assert.equal(validateTrialConfigPatch({ trialDays: 14, enforceHardwareLock: true }, def).ok, true);
  assert.equal(validateTrialConfigPatch({ installerPublicUrl: 'javascript:alert(1)' }, def).ok, false);
});

test('sanitizeGeoLocation, resolveGeoFallbackFromContext, and formatGeoLabel handle Brazil & global locations', () => {
  assert.equal(sanitizeGeoLocation({ lat: 999, lng: 0, source: 'geo_ip' }), undefined);
  assert.equal(sanitizeGeoLocation({ lat: 0, lng: 0, source: 'geo_ip' }), undefined);
  const sp = resolveGeoFallbackFromContext('São Paulo / SP', 'America/Sao_Paulo');
  assert.ok(sp);
  assert.equal(sp.city, 'São Paulo');
  assert.equal(sp.region, 'SP');
  assert.equal(sp.countryCode, 'BR');
  assert.equal(formatGeoLabel(sp), 'São Paulo/SP');

  const lis = resolveGeoFallbackFromContext('', 'Europe/Lisbon');
  assert.ok(lis);
  assert.equal(lis.countryCode, 'PT');
  assert.equal(formatGeoLabel(lis), 'Lisboa · PT');

  const valid = sanitizeGeoLocation({
    lat: -25.4284,
    lng: -49.2733,
    city: 'Curitiba',
    region: 'PR',
    country: 'Brasil',
    countryCode: 'br',
    source: 'geo_header',
  });
  assert.ok(valid);
  assert.equal(valid.countryCode, 'BR');
});

test('store config validation, public info projection, WhatsApp link builder, and canonical tier fields', () => {
  const def = createDefaultTrialLicenseConfig();
  assert.equal(validateTrialConfigPatch({ storeCheckoutUrl: 'javascript:alert(1)' }, def).ok, false);
  assert.equal(validateTrialConfigPatch({ storeSupportWhatsApp: '12345' }, def).ok, false);
  assert.equal(validateTrialConfigPatch({ extensionRequestDefaultDays: 0 }, def).ok, false);

  const okRes = validateTrialConfigPatch(
    {
      storeCheckoutUrl: 'https://checkout.zapsaaspro.com.br/pro',
      storeSupportWhatsApp: '(11) 98888-7777',
      storePriceLabel: 'R$ 97/mês',
      allowSelfExtensionRequest: true,
      extensionRequestDefaultDays: 10,
    },
    def,
  );
  assert.equal(okRes.ok, true);
  if (!okRes.ok) return;
  assert.equal(okRes.config.storeSupportWhatsApp, '11988887777');
  assert.equal(okRes.config.extensionRequestDefaultDays, 10);

  const pub = buildStorePublicInfo(okRes.config);
  assert.equal(pub.storeCheckoutUrl, 'https://checkout.zapsaaspro.com.br/pro');
  assert.equal(pub.storePriceLabel, 'R$ 97/mês');
  assert.equal(pub.extensionRequestDefaultDays, 10);

  const waUrl = buildStoreWhatsAppLink(okRes.config.storeSupportWhatsApp, 'Quero comprar TRIAL-123');
  assert.equal(
    waUrl,
    'https://wa.me/5511988887777?text=Quero%20comprar%20TRIAL-123',
  );
  assert.equal(buildStoreWhatsAppLink('123', 'oi'), '');

  const basePayload = {
    trialId: 'trl-1',
    licenseKey: 'TRIAL-1234-5678',
    hardwareIdPreview: formatHardwarePreview(SAMPLE_HEX),
    hardwareHash: SAMPLE_HEX,
    platform: 'windows' as const,
    installerVersion: '1.0.0',
    issuedAt: '2026-12-24T12:00:00.000Z',
    expiresAt: '2026-12-31T12:00:00.000Z',
    keyId: 'key-1',
    singleUsePerHardware: true as const,
  };
  const withTier = buildCanonicalTrialPayload({ ...basePayload, tier: 'paid', paidPlanId: 'pro' });
  assert.ok(withTier.includes('"tier":"paid"'));
  assert.ok(withTier.includes('"paidPlanId":"pro"'));
  assert.ok(!buildCanonicalTrialPayload(basePayload).includes('"tier"'));
});
