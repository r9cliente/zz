import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCanonicalTrialPayload,
  createDefaultTrialLicenseConfig,
  evaluateTrialStatus,
  formatHardwarePreview,
  normalizeHardwareFingerprint,
  normalizeTrialPlatform,
  validateTrialConfigPatch,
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

test('normalizeTrialPlatform maps runtime strings safely', () => {
  assert.equal(normalizeTrialPlatform('win32'), 'windows');
  assert.equal(normalizeTrialPlatform('Linux'), 'linux');
  assert.equal(normalizeTrialPlatform('darwin'), 'macos');
  assert.equal(normalizeTrialPlatform('other'), 'unknown');
});

test('evaluateTrialStatus distinguishes active, expired, and revoked licenses', () => {
  const now = new Date('2026-12-24T12:00:00.000Z');
  assert.deepEqual(evaluateTrialStatus({ expiresAt: '2026-12-31T12:00:00.000Z' }, now), {
    status: 'active',
    daysRemaining: 7,
  });
  assert.deepEqual(evaluateTrialStatus({ expiresAt: '2026-12-20T12:00:00.000Z' }, now), {
    status: 'expired',
    daysRemaining: 0,
  });
  assert.deepEqual(
    evaluateTrialStatus(
      { expiresAt: '2026-12-31T12:00:00.000Z', revokedAt: '2026-12-24T10:00:00.000Z' },
      now,
    ),
    { status: 'revoked', daysRemaining: 0 },
  );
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
