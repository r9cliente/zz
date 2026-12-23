import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PAIRING_GUIDE_STEPS,
  PAIRING_GUIDE_STORAGE_PREFIX,
  clampPairingGuideStepIndex,
  getPairingGuideStorageKey,
  hasSeenPairingGuide,
  shouldShowFirstAccessGuide,
} from './whatsappPairingGuide.js';

test('getPairingGuideStorageKey isolates tenants and sanitizes invalid chars', () => {
  assert.equal(
    getPairingGuideStorageKey('tenant_abc-123'),
    `${PAIRING_GUIDE_STORAGE_PREFIX}tenant_abc-123`,
  );
  assert.equal(
    getPairingGuideStorageKey('../evil:id!'),
    `${PAIRING_GUIDE_STORAGE_PREFIX}evilid`,
  );
  assert.equal(getPairingGuideStorageKey(''), `${PAIRING_GUIDE_STORAGE_PREFIX}default`);
});

test('hasSeenPairingGuide and shouldShowFirstAccessGuide only trigger on unseen disconnected first access', () => {
  assert.equal(hasSeenPairingGuide(null), false);
  assert.equal(hasSeenPairingGuide('0'), false);
  assert.equal(hasSeenPairingGuide('1'), true);
  assert.equal(hasSeenPairingGuide('true'), true);

  assert.equal(
    shouldShowFirstAccessGuide({ seenRaw: null, connectedSessionsCount: 0 }),
    true,
  );
  assert.equal(
    shouldShowFirstAccessGuide({ seenRaw: '1', connectedSessionsCount: 0 }),
    false,
  );
  assert.equal(
    shouldShowFirstAccessGuide({ seenRaw: null, connectedSessionsCount: 1 }),
    false,
  );
});

test('PAIRING_GUIDE_STEPS covers the complete 4-step pairing flow with valid bounds', () => {
  assert.equal(PAIRING_GUIDE_STEPS.length, 4);
  assert.equal(PAIRING_GUIDE_STEPS[0].id, 'prepare');
  assert.equal(PAIRING_GUIDE_STEPS[3].id, 'done');
  assert.equal(clampPairingGuideStepIndex(-5), 0);
  assert.equal(clampPairingGuideStepIndex(99), 3);
  assert.equal(clampPairingGuideStepIndex(Number.NaN), 0);
  assert.equal(clampPairingGuideStepIndex(1.6), 2);
});
