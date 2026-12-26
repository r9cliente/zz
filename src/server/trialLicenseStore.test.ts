import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  activateSingleUseTrial,
  extendTrialLicense,
  generatePaidKeyCode,
  getAdminTrialOverview,
  lookupTrialRecordAndCert,
  markInstallationCrmSynced,
  recordInstallationHeartbeat,
  rejectTrialExtensionRequest,
  reloadTrialSigningConfig,
  requestTrialExtension,
  revokeTrialLicense,
  subscribeTrialEvents,
  updateInstallationContact,
  upgradeTrialRecordToPaid,
  verifySignedTrialCertificate,
} from './trialLicenseStore.js';
import { extractGeoFromProxyHeaders, isPublicRoutableIp } from './trialGeo.js';

function randomHwHex(): string {
  return crypto.randomBytes(32).toString('hex');
}

test('single-use trial enforces hardware lock, telemetry heartbeats, contact enrichment, CRM sync, and revocation', () => {
  const hwA = randomHwHex();
  const hwB = randomHwHex();

  // First activation captures contact + system telemetry + masked IP
  const first = activateSingleUseTrial({
    hardwareFingerprint: hwA,
    platform: 'windows',
    machineLabel: 'PC-TESTE-UNIT',
    installerVersion: '1.2.0',
    clientIp: '200.150.10.22',
    contact: {
      companyName: 'Oficina Alfa',
      contactName: 'João Souza',
      email: 'JOAO@ALFA.COM',
      phone: '11988887777',
      cityState: 'Campinas/SP',
      segment: 'Autopeças',
    },
    telemetry: {
      osVersion: 'Windows 11 Pro',
      arch: 'x64',
      cpuModel: 'Intel i5-12400',
      cpuCores: 6,
      ramTotalGb: 16,
      diskFreeGb: 250.5,
      nodeVersion: 'v20.18.0',
      timezone: 'America/Sao_Paulo',
    },
  });
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.equal(first.reusedExisting, false);
  assert.equal(first.certificate.algorithm, 'Ed25519');
  assert.equal(first.record.contact.email, 'joao@alfa.com');
  assert.equal(first.record.telemetry.ipMasked, '200.150.10.xxx');
  assert.equal(first.record.telemetry.ramTotalGb, 16);

  // Heartbeat updates usage stats
  const hb = recordInstallationHeartbeat({
    hardwareFingerprint: hwA,
    licenseKey: first.record.licenseKey,
    telemetry: {
      whatsappConnected: true,
      messagesCount: 35,
      leadsCount: 6,
      uptimeMinutes: 120,
    },
  });
  assert.equal(hb.ok, true);
  if (!hb.ok) return;
  assert.equal(hb.record.heartbeatCount, 1);
  assert.equal(hb.record.telemetry.whatsappConnected, true);
  assert.equal(hb.record.telemetry.messagesCount, 35);

  // Contact enrichment & CRM link
  const updated = updateInstallationContact(first.record.id, { notes: 'Quer plano Pro' });
  assert.equal(updated.ok, true);
  const synced = markInstallationCrmSynced(first.record.id, 'lead-999');
  assert.equal(synced?.crmLeadId, 'lead-999');

  // Second activation on SAME hardware reuses original certificate without resetting expiration
  const second = activateSingleUseTrial({
    hardwareFingerprint: `HW-${hwA.toUpperCase()}`,
    platform: 'windows',
  });
  assert.equal(second.ok, true);
  if (!second.ok) return;
  assert.equal(second.reusedExisting, true);
  assert.equal(second.record.licenseKey, first.record.licenseKey);
  assert.equal(second.record.expiresAt, first.record.expiresAt);

  // Verify valid certificate on matching hardware
  const verifiedOk = verifySignedTrialCertificate({
    canonicalPayload: first.certificate.canonicalPayload,
    signatureBase64: first.certificate.signatureBase64,
    hardwareFingerprint: hwA,
  });
  assert.equal(verifiedOk.ok, true);
  if (verifiedOk.ok) assert.equal(verifiedOk.valid, true);

  // Verify fails on DIFFERENT hardware
  const verifiedWrongHw = verifySignedTrialCertificate({
    canonicalPayload: first.certificate.canonicalPayload,
    signatureBase64: first.certificate.signatureBase64,
    hardwareFingerprint: hwB,
  });
  assert.equal(verifiedWrongHw.ok, true);
  if (verifiedWrongHw.ok) assert.equal(verifiedWrongHw.valid, false);

  // Verify fails if payload is tampered
  const tampered = first.certificate.canonicalPayload.replace('2026', '2099');
  const verifiedTampered = verifySignedTrialCertificate({
    canonicalPayload: tampered,
    signatureBase64: first.certificate.signatureBase64,
    hardwareFingerprint: hwA,
  });
  assert.equal(verifiedTampered.ok, true);
  if (verifiedTampered.ok) assert.equal(verifiedTampered.valid, false);

  // Revoke blocks re-activation on same hardware
  const rev = revokeTrialLicense(first.record.id, 'Teste automatizado');
  assert.equal(rev.ok, true);
  const afterRevoke = activateSingleUseTrial({
    hardwareFingerprint: hwA,
    platform: 'windows',
  });
  assert.equal(afterRevoke.ok, false);
  if (!afterRevoke.ok) assert.equal(afterRevoke.statusCode, 403);
});

test('trial events emit installed/online pings, store resolves geo, and GeoIP guards reject private IPs', () => {
  const seenEvents: string[] = [];
  const unsubscribe = subscribeTrialEvents((ev) => {
    seenEvents.push(`${ev.type}:${ev.record.id}`);
  });
  try {
    const hw = randomHwHex();
    const res = activateSingleUseTrial({
      hardwareFingerprint: hw,
      platform: 'linux',
      machineLabel: 'VPS-SP',
      contact: { companyName: 'Loja Verde', cityState: 'Curitiba/PR' },
      telemetry: { timezone: 'America/Sao_Paulo' },
    });
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.ok(res.record.geo);
    assert.equal(res.record.geo?.city, 'Curitiba');
    assert.ok(seenEvents.includes(`installed:${res.record.id}`));

    const overview = getAdminTrialOverview();
    assert.ok(overview.stats.located >= 1);

    const verified = verifySignedTrialCertificate({
      canonicalPayload: res.certificate.canonicalPayload,
      signatureBase64: res.certificate.signatureBase64,
      hardwareFingerprint: hw,
    });
    assert.equal(verified.ok, true);
    assert.ok(seenEvents.includes(`online:${res.record.id}`));
  } finally {
    unsubscribe();
  }

  // SSRF guards block private/loopback/reserved IPs
  assert.equal(isPublicRoutableIp('127.0.0.1'), false);
  assert.equal(isPublicRoutableIp('10.0.0.5'), false);
  assert.equal(isPublicRoutableIp('192.168.1.10'), false);
  assert.equal(isPublicRoutableIp('169.254.169.254'), false);
  assert.equal(isPublicRoutableIp('172.16.0.1'), false);
  assert.equal(isPublicRoutableIp('::1'), false);
  assert.equal(isPublicRoutableIp('187.45.120.88'), true);

  const hdrGeo = extractGeoFromProxyHeaders({
    'cf-iplatitude': '-23.5505',
    'cf-iplongitude': '-46.6333',
    'cf-ipcity': 'S%C3%A3o%20Paulo',
    'cf-region-code': 'SP',
    'cf-ipcountry': 'BR',
  });
  assert.ok(hdrGeo);
  assert.equal(hdrGeo.city, 'São Paulo');
  assert.equal(hdrGeo.source, 'geo_header');
});

test('extension request, immediate extension re-signing, rejection, and paid key upgrade emit live events', () => {
  const seenEvents: string[] = [];
  const unsubscribe = subscribeTrialEvents((ev) => {
    seenEvents.push(`${ev.type}:${ev.record.id}`);
  });
  try {
    const hw = randomHwHex();
    const act = activateSingleUseTrial({
      hardwareFingerprint: hw,
      platform: 'windows',
      machineLabel: 'LOJA-CAIXA-02',
      contact: { companyName: 'Mercado Central', email: 'dono@central.com' },
    });
    assert.equal(act.ok, true);
    if (!act.ok) return;

    const origExpiresMs = Date.parse(act.record.expiresAt);
    const rev = revokeTrialLicense(act.record.id, 'Pausa teste');
    assert.equal(rev.ok, true);

    // Client requests immediate extension
    const reqRes = requestTrialExtension({
      licenseKey: act.record.licenseKey,
      requestedDays: 7,
      reason: 'Preciso finalizar testes com equipe',
      contactName: 'Carlos',
      contactPhone: '11977776666',
    });
    assert.equal(reqRes.ok, true);
    if (!reqRes.ok) return;
    assert.equal(reqRes.record.extensionRequest?.status, 'pending');
    assert.equal(reqRes.record.extensionRequest?.requestedDays, 7);
    assert.ok(seenEvents.includes(`extension_requested:${act.record.id}`));

    // Reject path updates status cleanly
    const rej = rejectTrialExtensionRequest(act.record.id, 'Admin Teste');
    assert.equal(rej.ok, true);
    if (rej.ok) assert.equal(rej.record.extensionRequest?.status, 'rejected');

    // Re-request and approve via extendTrialLicense (clears revoked and re-signs Ed25519 cert)
    const req2 = requestTrialExtension({
      hardwareFingerprint: hw,
      requestedDays: 14,
      reason: 'Aguardando aprovação financeira',
    });
    assert.equal(req2.ok, true);

    const ext = extendTrialLicense(act.record.id, {
      days: 14,
      actor: 'Super Admin',
      clearRevoked: true,
    });
    assert.equal(ext.ok, true);
    if (!ext.ok) return;
    assert.equal(ext.record.status, 'active');
    assert.equal(ext.record.tier, 'extended');
    assert.equal(ext.record.totalExtendedDays, 14);
    assert.equal(ext.record.extensionRequest?.status, 'approved');
    assert.ok(Date.parse(ext.record.expiresAt) > origExpiresMs);
    assert.ok(seenEvents.includes(`extended:${act.record.id}`));

    const verExt = verifySignedTrialCertificate({
      canonicalPayload: ext.certificate.canonicalPayload,
      signatureBase64: ext.certificate.signatureBase64,
      hardwareFingerprint: hw,
    });
    assert.equal(verExt.ok, true);
    if (verExt.ok) assert.equal(verExt.valid, true);

    // Generate paid key & upgrade record
    const paidKey = generatePaidKeyCode('pro');
    assert.match(paidKey, /^ZAP-PRO-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/);

    const up = upgradeTrialRecordToPaid({
      trialId: act.record.id,
      paidLicenseKey: paidKey,
      planId: 'pro',
      durationDays: 30,
      actor: 'Super Admin',
    });
    assert.equal(up.ok, true);
    if (!up.ok) return;
    assert.equal(up.record.tier, 'paid');
    assert.equal(up.record.paidLicenseKey, paidKey);
    assert.equal(up.record.paidPlanId, 'pro');
    assert.ok(seenEvents.includes(`paid_activated:${act.record.id}`));

    const verPaid = verifySignedTrialCertificate({
      canonicalPayload: up.certificate.canonicalPayload,
      signatureBase64: up.certificate.signatureBase64,
      hardwareFingerprint: hw,
    });
    assert.equal(verPaid.ok, true);
    if (verPaid.ok) assert.equal(verPaid.valid, true);

    const lookedUp = lookupTrialRecordAndCert({ licenseKey: paidKey });
    assert.ok(lookedUp);
    assert.equal(lookedUp.record.id, act.record.id);
    assert.equal(lookedUp.certificate.payload.tier, 'paid');
    assert.equal(lookedUp.certificate.payload.paidPlanId, 'pro');
  } finally {
    unsubscribe();
  }
});

test('reloadTrialSigningConfig activates Ed25519 key from env immediately without restart', () => {
  const prevKey = process.env.TRIAL_SIGNING_PRIVATE_KEY_PEM;
  const prevPepper = process.env.TRIAL_HMAC_PEPPER;
  try {
    const pair = crypto.generateKeyPairSync('ed25519');
    const privPem = pair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    const pubPem = pair.publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const expectedKeyId = `ed25519-${crypto.createHash('sha256').update(pubPem).digest('hex').slice(0, 12)}`;

    process.env.TRIAL_SIGNING_PRIVATE_KEY_PEM = privPem;
    process.env.TRIAL_HMAC_PEPPER = 'a'.repeat(64);

    const reloaded = reloadTrialSigningConfig();
    assert.equal(reloaded.persistentKeyConfigured, true);
    assert.equal(reloaded.keyId, expectedKeyId);
  } finally {
    if (prevKey === undefined) delete process.env.TRIAL_SIGNING_PRIVATE_KEY_PEM;
    else process.env.TRIAL_SIGNING_PRIVATE_KEY_PEM = prevKey;
    if (prevPepper === undefined) delete process.env.TRIAL_HMAC_PEPPER;
    else process.env.TRIAL_HMAC_PEPPER = prevPepper;
    reloadTrialSigningConfig();
  }
});
