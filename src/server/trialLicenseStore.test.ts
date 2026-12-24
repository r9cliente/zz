import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  activateSingleUseTrial,
  revokeTrialLicense,
  verifySignedTrialCertificate,
} from './trialLicenseStore.js';

function randomHwHex(): string {
  return crypto.randomBytes(32).toString('hex');
}

test('single-use trial enforces hardware lock, Ed25519 signature, idempotency, and revocation', () => {
  const hwA = randomHwHex();
  const hwB = randomHwHex();

  // First activation succeeds and issues signed certificate
  const first = activateSingleUseTrial({
    hardwareFingerprint: hwA,
    platform: 'windows',
    machineLabel: 'PC-TESTE-UNIT',
    installerVersion: '1.0.0',
  });
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.equal(first.reusedExisting, false);
  assert.equal(first.certificate.algorithm, 'Ed25519');

  // Second activation on SAME hardware reuses original certificate without resetting expiration
  const second = activateSingleUseTrial({
    hardwareFingerprint: `HW-${hwA.toUpperCase()}`,
    platform: 'windows',
    machineLabel: 'PC-TESTE-UNIT',
    installerVersion: '1.0.0',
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
