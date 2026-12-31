import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_BRAND_NAME,
  DEFAULT_BRAND_SUBTITLE,
  MAX_BRAND_NAME_LENGTH,
  formatFriendlyOwnerFirstName,
  formatWorkspaceDocumentTitle,
  resolveTenantBrand,
  sanitizeBrandText,
  validateTenantBrandInput,
} from './tenantBrand.ts';

test('sanitizeBrandText strips HTML tags, angle brackets, and control chars', () => {
  assert.equal(sanitizeBrandText('  <b>CheffBot</b>\nPro\x00  ', 40), 'CheffBot Pro');
  assert.equal(sanitizeBrandText('<script>alert(1)</script>Clinica', 40), 'alert(1)Clinica');
  assert.equal(sanitizeBrandText('   ', 40), '');
  assert.equal(sanitizeBrandText('A'.repeat(60), MAX_BRAND_NAME_LENGTH).length, MAX_BRAND_NAME_LENGTH);
});

test('validateTenantBrandInput accepts valid names and rejects single-char names', () => {
  const ok = validateTenantBrandInput({ brandName: 'CheffBot Pro', brandSubtitle: 'Atendimento IA' });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.brand.brandName, 'CheffBot Pro');
    assert.equal(ok.brand.brandSubtitle, 'Atendimento IA');
  }

  const bad = validateTenantBrandInput({ brandName: 'X', brandSubtitle: '' });
  assert.equal(bad.valid, false);

  const cleared = validateTenantBrandInput({ brandName: '', brandSubtitle: '' });
  assert.equal(cleared.valid, true);
});

test('resolveTenantBrand returns default and splits accent cleanly', () => {
  const fallback = resolveTenantBrand(null);
  assert.equal(fallback.brandName, DEFAULT_BRAND_NAME);
  assert.equal(fallback.brandSubtitle, DEFAULT_BRAND_SUBTITLE);
  assert.equal(fallback.isCustom, false);
  assert.equal(fallback.primaryPart, 'ZapSaaS');
  assert.equal(fallback.accentPart, 'Pro');

  const custom = resolveTenantBrand({
    companyName: 'Clínica Aurora',
    brandName: 'CheffBot Pro',
    brandSubtitle: 'Pedidos & IA',
  });
  assert.equal(custom.brandName, 'CheffBot Pro');
  assert.equal(custom.brandSubtitle, 'Pedidos & IA');
  assert.equal(custom.isCustom, true);
  assert.equal(custom.primaryPart, 'CheffBot ');
  assert.equal(custom.accentPart, 'Pro');

  const singleWord = resolveTenantBrand({
    companyName: 'ACME',
    brandName: 'AtendeMax',
  });
  assert.equal(singleWord.primaryPart, 'AtendeMax');
  assert.equal(singleWord.accentPart, '');
});

test('formatWorkspaceDocumentTitle produces clean page titles', () => {
  assert.equal(formatWorkspaceDocumentTitle('Dashboard', 'CheffBot Pro'), 'Dashboard — CheffBot Pro');
  assert.equal(formatWorkspaceDocumentTitle('Chat', ''), 'Chat — ZapSaaSPro');
});

test('formatFriendlyOwnerFirstName prevents double dots with honorifics', () => {
  assert.equal(formatFriendlyOwnerFirstName('Dra. Camila Duarte'), 'Dra. Camila');
  assert.equal(formatFriendlyOwnerFirstName('Dr. João Silva'), 'Dr. João');
  assert.equal(formatFriendlyOwnerFirstName('Carlos Mendes'), 'Carlos');
  assert.equal(formatFriendlyOwnerFirstName('  '), 'Gestor');
});
