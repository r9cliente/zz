import assert from 'node:assert/strict';
import test from 'node:test';
import { ENV_VAR_SPECS, type EnvVarPublicItem } from './envConfig.js';
import {
  evaluateQuickApplySafety,
  generateSecureEnvSecret,
  getEnvVarQuickConfigMeta,
  isSafeHttpsUrl,
} from './envVarQuickOptions.js';

function makePublicItem(overrides: Partial<EnvVarPublicItem>): EnvVarPublicItem {
  return {
    key: 'NODE_ENV',
    label: 'Ambiente Node.js',
    description: 'Modo de execução.',
    category: 'server',
    isSecret: false,
    isCustom: false,
    inputType: 'select',
    defaultValue: 'production',
    placeholder: 'production',
    requiresRestart: true,
    configured: false,
    source: 'default',
    value: 'production',
    maskedValue: '',
    ...overrides,
  };
}

test('generateSecureEnvSecret uses injected CSPRNG bytes and matches expected formats', () => {
  const fixedBytes = (len: number) => Uint8Array.from({ length: len }, (_, i) => (i * 17 + 5) & 0xff);

  const license = generateSecureEnvSecret('license_key', fixedBytes);
  assert.match(license, /^ZAP-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);

  const hex48 = generateSecureEnvSecret('hex48', fixedBytes);
  assert.match(hex48, /^[0-9a-f]{48}$/);

  const hex64 = generateSecureEnvSecret('hex64', fixedBytes);
  assert.match(hex64, /^[0-9a-f]{64}$/);

  const token = generateSecureEnvSecret('token32', fixedBytes);
  assert.match(token, /^[A-Za-z0-9_-]{40}$/);

  // Ensure randomness produces distinct values when using real Web Crypto
  const a = generateSecureEnvSecret('hex48');
  const b = generateSecureEnvSecret('hex48');
  assert.notEqual(a, b);
});

test('all ENV_VAR_SPECS quick metadata links strictly use https:// and valid presets', () => {
  for (const spec of ENV_VAR_SPECS) {
    const item = makePublicItem({
      key: spec.key,
      label: spec.label,
      description: spec.description,
      category: spec.category,
      isSecret: spec.isSecret,
      isCustom: false,
      inputType: spec.inputType,
      options: spec.options,
      defaultValue: spec.defaultValue,
      placeholder: spec.placeholder,
      requiresRestart: Boolean(spec.requiresRestart),
      configured: false,
      value: spec.isSecret ? '' : (spec.defaultValue ?? ''),
    });

    const meta = getEnvVarQuickConfigMeta(item, {
      currentOrigin: 'https://painel.cliente.com.br',
      currentAdminEmail: 'r9cliente@gmail.com',
    });

    if (meta.externalLink) {
      assert.equal(
        isSafeHttpsUrl(meta.externalLink.url),
        true,
        `External link for ${spec.key} must be https://`,
      );
    }

    for (const preset of meta.presets) {
      const check = evaluateQuickApplySafety(item, preset.value);
      assert.equal(
        check.allowed,
        true,
        `Preset "${preset.label}" for ${spec.key} (${preset.value}) failed validation: ${check.error}`,
      );
    }
  }
});

test('getEnvVarQuickConfigMeta produces dynamic origin preset, admin email presets, and custom secret generator', () => {
  const urlItem = makePublicItem({
    key: 'SUPER_ADMIN_URL',
    inputType: 'url',
    defaultValue: '',
    value: '',
    configured: false,
  });
  const urlMeta = getEnvVarQuickConfigMeta(urlItem, {
    currentOrigin: 'https://app.minhaempresa.com.br',
  });
  assert.equal(urlMeta.presets[0]?.value, 'https://app.minhaempresa.com.br');
  assert.equal(urlMeta.rowOneClick?.kind, 'apply_value');

  const previewUrlMeta = getEnvVarQuickConfigMeta(urlItem, {
    currentOrigin: 'https://ais-dev-demo.us-west2.run.app',
  });
  assert.ok(previewUrlMeta.presets[0]?.caution);

  const emailItem = makePublicItem({
    key: 'SUPER_ADMIN_EMAILS',
    inputType: 'email_list',
    value: 'socio@empresa.com.br',
    configured: true,
  });
  const emailMeta = getEnvVarQuickConfigMeta(emailItem, {
    currentAdminEmail: 'r9cliente@gmail.com',
  });
  assert.ok(emailMeta.presets.some((p) => p.value === 'socio@empresa.com.br,r9cliente@gmail.com'));

  const customSecret = makePublicItem({
    key: 'MY_WEBHOOK_SECRET',
    category: 'custom',
    isCustom: true,
    isSecret: true,
    inputType: 'password',
    configured: false,
    value: '',
  });
  const customMeta = getEnvVarQuickConfigMeta(customSecret);
  assert.equal(customMeta.generator?.kind, 'token32');
  assert.equal(customMeta.rowOneClick?.kind, 'generate_secret');
});

test('evaluateQuickApplySafety flags risky administrative changes and rejects invalid inputs', () => {
  const saItem = makePublicItem({
    key: 'SUPER_ADMIN_ENABLED',
    inputType: 'boolean',
    value: 'true',
    configured: true,
  });
  const saOff = evaluateQuickApplySafety(saItem, 'false');
  assert.equal(saOff.allowed, true);
  assert.equal(saOff.requiresConfirm, true);

  const encItem = makePublicItem({
    key: 'TENANT_KEY_ENCRYPTION_SECRET',
    isSecret: true,
    inputType: 'password',
    configured: true,
    value: '',
  });
  assert.equal(evaluateQuickApplySafety(encItem, 'short').allowed, false);
  const encRotate = evaluateQuickApplySafety(encItem, 'a1b2c3d4e5f6g7h8i9j0');
  assert.equal(encRotate.allowed, true);
  assert.equal(encRotate.requiresConfirm, true);

  const licenseOnlyItem = makePublicItem({
    key: 'LICENSE_ONLY_MODE',
    inputType: 'boolean',
    value: 'false',
    configured: true,
  });
  assert.equal(evaluateQuickApplySafety(licenseOnlyItem, 'true').requiresConfirm, true);

  const portItem = makePublicItem({
    key: 'PORT',
    inputType: 'number',
    value: '3000',
    configured: true,
  });
  assert.equal(evaluateQuickApplySafety(portItem, '99999').allowed, false);
  assert.equal(evaluateQuickApplySafety(portItem, '8080').normalizedValue, '8080');
});
