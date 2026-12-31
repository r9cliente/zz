import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PAIRING_GUIDE_STEPS,
  PAIRING_GUIDE_STORAGE_PREFIX,
  clampPairingGuideStepIndex,
  computePairingGuideLiveStatuses,
  getPairingGuideStorageKey,
  hasSeenPairingGuide,
  isPairingPhoneValid,
  normalizePairingPhoneDigits,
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

test('normalizePairingPhoneDigits and isPairingPhoneValid validate DDI+DDD numbers', () => {
  assert.equal(normalizePairingPhoneDigits('+55 (11) 99999-8888'), '5511999998888');
  assert.equal(isPairingPhoneValid('+55 (11) 99999-8888'), true);
  assert.equal(isPairingPhoneValid('12345'), false);
});

test('computePairingGuideLiveStatuses reflects live simultaneous setup progress', () => {
  const waiting = computePairingGuideLiveStatuses({
    session: { status: 'desconectado', accountType: 'business' },
    method: 'code',
    pairingPhone: '',
  });
  assert.equal(waiting.prepare, 'configured');
  assert.equal(waiting.method, 'attention');
  assert.equal(waiting.link, 'pending');
  assert.equal(waiting.done, 'pending');

  const linking = computePairingGuideLiveStatuses({
    session: { status: 'aguardando_qr', accountType: 'business', qrDataUrl: 'data:image/png;base64,abc' },
    method: 'qr',
    pairingPhone: '',
  });
  assert.equal(linking.method, 'configured');
  assert.equal(linking.link, 'running');
  assert.equal(linking.done, 'pending');

  const done = computePairingGuideLiveStatuses({
    session: { status: 'conectado', accountType: 'business', connectedPhone: '5511999998888' },
    method: 'qr',
    pairingPhone: '',
  });
  assert.equal(done.prepare, 'configured');
  assert.equal(done.method, 'configured');
  assert.equal(done.link, 'configured');
  assert.equal(done.done, 'configured');
});

