import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_PROVIDER_SPECS,
  maskApiKey,
  sortKeysForFailover,
  validateCustomProviderUrl,
  validateNewAiKeyInput,
} from './aiProviders';

test('exposes comprehensive multi-provider catalog including custom OpenAI-compatible option', () => {
  assert.ok(AI_PROVIDER_SPECS.length >= 9);
  const ids = new Set(AI_PROVIDER_SPECS.map((p) => p.id));
  for (const required of ['gemini', 'openai', 'anthropic', 'groq', 'openrouter', 'deepseek', 'custom']) {
    assert.ok(ids.has(required as never), `missing provider ${required}`);
  }
});

test('masks API keys without exposing middle characters', () => {
  const masked = maskApiKey('sk-proj-1234567890abcdefghij9876');
  assert.ok(masked.startsWith('sk-pr'));
  assert.ok(masked.endsWith('9876'));
  assert.ok(masked.includes('••••'));
  assert.ok(!masked.includes('abcdefghij'));
});

test('blocks non-HTTPS and private/metadata URLs for custom providers', () => {
  assert.equal(validateCustomProviderUrl('http://api.example.com/v1').valid, false);
  assert.equal(validateCustomProviderUrl('https://127.0.0.1/v1').valid, false);
  assert.equal(validateCustomProviderUrl('https://localhost:8080/v1').valid, false);
  assert.equal(validateCustomProviderUrl('https://169.254.169.254/latest/meta-data').valid, false);
  assert.equal(validateCustomProviderUrl('https://10.0.0.5/v1').valid, false);
  assert.equal(validateCustomProviderUrl('https://192.168.1.10/v1').valid, false);

  const ok = validateCustomProviderUrl('https://api.together.xyz/v1/');
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.normalizedUrl, 'https://api.together.xyz/v1');
  }
});

test('validates new AI key input strictly and orders keys for failover', () => {
  const badKey = validateNewAiKeyInput({
    providerId: 'openai',
    label: 'OpenAI Teste',
    apiKey: 'short',
  });
  assert.equal(badKey.valid, false);

  const badCustom = validateNewAiKeyInput({
    providerId: 'custom',
    label: 'Meu Gateway',
    apiKey: 'secret-token-12345',
    baseUrl: '',
  });
  assert.equal(badCustom.valid, false);

  const valid = validateNewAiKeyInput({
    providerId: 'groq',
    label: 'Groq Rápido',
    apiKey: 'gsk_1234567890abcdef',
    model: 'llama-3.3-70b-versatile',
    isDefault: true,
  });
  assert.equal(valid.valid, true);

  const ordered = sortKeysForFailover([
    { id: 'k1', enabled: true, isDefault: false, priority: 2, role: 'fallback' as const },
    { id: 'k2', enabled: false, isDefault: true, priority: 0, role: 'geral' as const },
    { id: 'k3', enabled: true, isDefault: true, priority: 1, role: 'geral' as const },
    { id: 'k4', enabled: true, isDefault: false, priority: 1, role: 'audio_voz' as const },
  ], 'audio_voz');

  assert.deepEqual(
    ordered.map((k) => k.id),
    ['k4', 'k3', 'k1'],
  );
});

test('provides step-by-step setup instructions and valid HTTPS console URLs for every provider', () => {
  for (const spec of AI_PROVIDER_SPECS) {
    assert.ok(spec.consoleName.trim().length > 2, `${spec.id} missing consoleName`);
    assert.ok(spec.billingNote.trim().length > 15, `${spec.id} missing billingNote`);
    assert.ok(
      Array.isArray(spec.setupSteps) && spec.setupSteps.length >= 3,
      `${spec.id} needs at least 3 setup steps`,
    );
    for (const step of spec.setupSteps) {
      assert.ok(step.trim().length > 12, `${spec.id} has empty/short setup step`);
    }
    if (spec.id !== 'custom') {
      assert.ok(
        typeof spec.consoleUrl === 'string' && spec.consoleUrl.startsWith('https://'),
        `${spec.id} must have an HTTPS consoleUrl`,
      );
    }
  }
});

