import assert from 'node:assert/strict';
import test from 'node:test';
import {
  sanitizeAttachmentFilename,
  validateBillingAmountBRL,
  validateBillingCycleDays,
  validatePartnerPatchInput,
} from './adminSubpanelHardening.js';

test('validatePartnerPatchInput accepts valid partial updates and rejects invalid values', () => {
  const ok = validatePartnerPatchInput({
    name: '  Agência Escala  ',
    email: 'CONTATO@ESCALA.COM',
    commissionRatePercent: 25.56,
    pixKey: '12.345.678/0001-99',
    status: 'pausado',
  });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.data.name, 'Agência Escala');
    assert.equal(ok.data.email, 'contato@escala.com');
    assert.equal(ok.data.commissionRatePercent, 25.6);
    assert.equal(ok.data.status, 'pausado');
  }

  assert.equal(validatePartnerPatchInput({}).valid, false);
  assert.equal(validatePartnerPatchInput({ commissionRatePercent: 0 }).valid, false);
  assert.equal(validatePartnerPatchInput({ commissionRatePercent: 61 }).valid, false);
  assert.equal(validatePartnerPatchInput({ commissionRatePercent: Number.NaN }).valid, false);
  assert.equal(validatePartnerPatchInput({ email: 'invalido' }).valid, false);
  assert.equal(validatePartnerPatchInput({ pixKey: '12' }).valid, false);
  assert.equal(validatePartnerPatchInput({ status: 'removido' }).valid, false);
});

test('validateBillingCycleDays enforces integer 1..365 days', () => {
  assert.deepEqual(validateBillingCycleDays(undefined), { valid: true, days: 30 });
  assert.deepEqual(validateBillingCycleDays(90), { valid: true, days: 90 });
  assert.equal(validateBillingCycleDays(0).valid, false);
  assert.equal(validateBillingCycleDays(-30).valid, false);
  assert.equal(validateBillingCycleDays(366).valid, false);
  assert.equal(validateBillingCycleDays(30.5).valid, false);
  assert.equal(validateBillingCycleDays(Number.NaN).valid, false);
});

test('validateBillingAmountBRL rejects negative, NaN, excessive, and zero-value paid entries', () => {
  assert.deepEqual(validateBillingAmountBRL(497.126, 'pago'), { valid: true, amount: 497.13 });
  assert.deepEqual(validateBillingAmountBRL(0, 'pendente'), { valid: true, amount: 0 });
  assert.equal(validateBillingAmountBRL(0, 'pago').valid, false);
  assert.equal(validateBillingAmountBRL(-10, 'pago').valid, false);
  assert.equal(validateBillingAmountBRL(2_000_000, 'pago').valid, false);
  assert.equal(validateBillingAmountBRL(Number.POSITIVE_INFINITY, 'pago').valid, false);
});

test('sanitizeAttachmentFilename strips path segments, quotes, and CRLF', () => {
  assert.equal(
    sanitizeAttachmentFilename('../../secret/backup"\r\nX-Inject:1.json'),
    'backup___X-Inject_1.json',
  );
  assert.equal(sanitizeAttachmentFilename('../../../', 'safe.json'), 'safe.json');
  assert.equal(
    sanitizeAttachmentFilename('zapsaas-backup-2026-12-19.json'),
    'zapsaas-backup-2026-12-19.json',
  );
});
