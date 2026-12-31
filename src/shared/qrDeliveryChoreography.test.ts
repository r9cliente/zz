import assert from 'node:assert/strict';
import test from 'node:test';
import {
  QR_DELIVERY_SEQUENCE,
  getInitialQrDeliveryPhase,
  getNextQrDeliveryPhase,
  getQrDeliveryPhaseMeta,
  getQrNoticeText,
} from './qrDeliveryChoreography';

test('QR delivery sequence runs waiting -> fetch_out -> bring_back -> hammer -> align -> settled', () => {
  assert.deepEqual(QR_DELIVERY_SEQUENCE, [
    'waiting',
    'fetch_out',
    'bring_back',
    'hammer',
    'align',
    'settled',
  ]);
  assert.equal(getNextQrDeliveryPhase('waiting'), 'fetch_out');
  assert.equal(getNextQrDeliveryPhase('fetch_out'), 'bring_back');
  assert.equal(getNextQrDeliveryPhase('bring_back'), 'hammer');
  assert.equal(getNextQrDeliveryPhase('hammer'), 'align');
  assert.equal(getNextQrDeliveryPhase('align'), 'settled');
  assert.equal(getNextQrDeliveryPhase('settled'), 'settled');
});

test('getInitialQrDeliveryPhase respects reduced motion and loading state', () => {
  assert.equal(
    getInitialQrDeliveryPhase({ hasQrImage: false, isLoading: true, reducedMotion: false }),
    'waiting',
  );
  assert.equal(
    getInitialQrDeliveryPhase({ hasQrImage: true, isLoading: false, reducedMotion: false }),
    'fetch_out',
  );
  assert.equal(
    getInitialQrDeliveryPhase({ hasQrImage: true, isLoading: false, reducedMotion: true }),
    'settled',
  );
  assert.equal(
    getInitialQrDeliveryPhase({ hasQrImage: false, isLoading: false, reducedMotion: true }),
    'waiting',
  );
});

test('getQrNoticeText always refers to the QR Code above (never below)', () => {
  for (const phase of QR_DELIVERY_SEQUENCE) {
    const text = getQrNoticeText({ method: 'qr', phase, hasQrImage: phase !== 'waiting' });
    assert.equal(text.toLowerCase().includes('abaixo'), false, `Phase ${phase} must not say abaixo`);
  }
  assert.equal(
    getQrNoticeText({ method: 'qr', phase: 'settled', hasQrImage: true }),
    'Sessão iniciada! Aponte a câmera para o QR Code acima.',
  );
});

test('every delivery phase provides metadata with positive duration before settled', () => {
  for (const phase of QR_DELIVERY_SEQUENCE) {
    const meta = getQrDeliveryPhaseMeta(phase);
    assert.ok(meta.caption.length > 0);
    if (phase === 'settled') {
      assert.equal(meta.durationMs, 0);
    } else {
      assert.ok(meta.durationMs > 0);
    }
  }
});
