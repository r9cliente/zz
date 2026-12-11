import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LGPD_BANNER_CONFIG,
  LGPD_BANNER_PRESETS,
  buildDefaultConsentPreferences,
  isSafePrivacyPolicyUrl,
  resolveConsentStatusFromPreferences,
  validateLgpdBannerConfig,
} from './lgpdBanner.js';

test('validateLgpdBannerConfig accepts valid customized footer banner configuration', () => {
  const res = validateLgpdBannerConfig({
    enabled: true,
    layout: 'floating_center',
    theme: 'dark',
    accentColor: '#2563EB',
    borderRadius: '2xl',
    delaySeconds: 3,
    consentExpirationDays: 90,
    showReopenButton: true,
    title: 'Controle de Privacidade LGPD',
    description:
      'Você escolhe quais cookies opcionais deseja permitir. Suas preferências podem ser alteradas a qualquer momento.',
    acceptAllLabel: 'Aceitar tudo',
    essentialOnlyLabel: 'Recusar opcionais',
    privacyPolicyUrl: 'https://zapsaaspro.com.br/privacidade',
    dpoContactEmail: 'dpo@zapsaaspro.com.br',
    allowGranularPreferences: true,
    categories: {
      essential: { label: 'Essenciais', description: 'Obrigatórios para o funcionamento do site.' },
      analytics: {
        enabled: true,
        defaultChecked: false,
        label: 'Analíticos',
        description: 'Métricas anônimas de desempenho.',
      },
      marketing: {
        enabled: false,
        defaultChecked: false,
        label: 'Marketing',
        description: 'Origem de campanhas.',
      },
      personalization: {
        enabled: true,
        defaultChecked: true,
        label: 'Personalização',
        description: 'Lembrar segmento selecionado.',
      },
    },
  });

  assert.equal(res.valid, true);
  if (!res.valid) return;
  assert.equal(res.config.layout, 'floating_center');
  assert.equal(res.config.theme, 'dark');
  assert.equal(res.config.accentColor, '#2563eb');
  assert.equal(res.config.delaySeconds, 3);
  assert.equal(res.config.consentExpirationDays, 90);
  assert.equal(res.config.categories.marketing.enabled, false);
  assert.equal(res.config.dpoContactEmail, 'dpo@zapsaaspro.com.br');
});

test('validateLgpdBannerConfig rejects unsafe URLs, invalid hex colors, invalid DPO email, and out-of-range timings', () => {
  const badUrl = validateLgpdBannerConfig({
    ...DEFAULT_LGPD_BANNER_CONFIG,
    privacyPolicyUrl: 'javascript:alert(1)',
  });
  assert.equal(badUrl.valid, false);

  const badColor = validateLgpdBannerConfig({
    ...DEFAULT_LGPD_BANNER_CONFIG,
    accentColor: 'red',
  });
  assert.equal(badColor.valid, false);

  const badEmail = validateLgpdBannerConfig({
    ...DEFAULT_LGPD_BANNER_CONFIG,
    dpoContactEmail: 'nao-e-email',
  });
  assert.equal(badEmail.valid, false);

  const badDelay = validateLgpdBannerConfig({
    ...DEFAULT_LGPD_BANNER_CONFIG,
    delaySeconds: 120,
  });
  assert.equal(badDelay.valid, false);

  const badExp = validateLgpdBannerConfig({
    ...DEFAULT_LGPD_BANNER_CONFIG,
    consentExpirationDays: 2,
  });
  assert.equal(badExp.valid, false);
});

test('isSafePrivacyPolicyUrl allows relative internal paths and http/https while blocking protocol-relative and javascript URIs', () => {
  assert.equal(isSafePrivacyPolicyUrl(''), true);
  assert.equal(isSafePrivacyPolicyUrl('/privacidade'), true);
  assert.equal(isSafePrivacyPolicyUrl('https://empresa.com.br/politica'), true);
  assert.equal(isSafePrivacyPolicyUrl('//evil.com/phish'), false);
  assert.equal(isSafePrivacyPolicyUrl('javascript:void(0)'), false);
  assert.equal(isSafePrivacyPolicyUrl('data:text/html,<h1>x</h1>'), false);
});

test('resolveConsentStatusFromPreferences and presets preserve honest LGPD opt-in/opt-out semantics', () => {
  assert.equal(
    resolveConsentStatusFromPreferences({
      essential: true,
      analytics: false,
      marketing: false,
      personalization: false,
    }),
    'essenciais',
  );
  assert.equal(
    resolveConsentStatusFromPreferences({
      essential: true,
      analytics: true,
      marketing: false,
      personalization: false,
    }),
    'aceito',
  );

  const defaults = buildDefaultConsentPreferences(DEFAULT_LGPD_BANNER_CONFIG);
  assert.equal(defaults.essential, true);
  assert.equal(defaults.analytics, false);
  assert.ok(LGPD_BANNER_PRESETS.length >= 3);
  for (const preset of LGPD_BANNER_PRESETS) {
    const check = validateLgpdBannerConfig({ ...DEFAULT_LGPD_BANNER_CONFIG, ...preset.patch });
    assert.equal(check.valid, true, `Preset ${preset.id} must validate cleanly`);
  }
});
