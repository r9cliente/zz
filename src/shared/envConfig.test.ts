import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ENV_VAR_SPECS,
  ENV_VAR_SPEC_MAP,
  buildEnvAuditCsv,
  buildSanitizedEnvTemplate,
  isBlockedEnvKey,
  isSensitiveEnvKey,
  isValidEnvVarKey,
  maskEnvSecretValue,
  parseDotEnvContent,
  serializeDotEnvUpdate,
  validateEnvVarValue,
} from './envConfig';

test('covers every single variable declared in .env.example', () => {
  const envExamplePath = path.resolve(process.cwd(), '.env.example');
  const content = fs.readFileSync(envExamplePath, 'utf8');
  const parsedKeys = Object.keys(parseDotEnvContent(content));

  assert.ok(parsedKeys.length >= 28, 'expected at least 28 keys in .env.example');
  for (const key of parsedKeys) {
    assert.ok(
      ENV_VAR_SPEC_MAP[key],
      `Expected ${key} from .env.example to exist in ENV_VAR_SPECS`,
    );
  }
  assert.equal(ENV_VAR_SPECS.length, parsedKeys.length);
});

test('covers every process.env variable referenced across src/', () => {
  const srcRoot = path.resolve(process.cwd(), 'src');
  const referenced = new Set<string>();
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules') continue;
        walk(full);
      } else if (/\.(ts|tsx|js|mjs)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) {
        const text = fs.readFileSync(full, 'utf8');
        for (const m of text.matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/g)) {
          referenced.add(m[1]);
        }
      }
    }
  };
  walk(srcRoot);
  // Ignore code-generation template vars that are only emitted as documentation inside string literals?
  // Nope — we actually cataloged all of them!
  for (const key of referenced) {
    assert.ok(
      ENV_VAR_SPEC_MAP[key],
      `Expected process.env.${key} referenced in src/ to be configurable in ENV_VAR_SPECS`,
    );
  }
});

test('validates env key syntax and blocks dangerous OS/runtime variables', () => {
  assert.equal(isValidEnvVarKey('GEMINI_API_KEY'), true);
  assert.equal(isValidEnvVarKey('CUSTOM_VAR_2'), true);
  assert.equal(isValidEnvVarKey('lowercase_key'), false);
  assert.equal(isValidEnvVarKey('123_INVALID'), false);
  assert.equal(isValidEnvVarKey('BAD-KEY'), false);

  assert.equal(isBlockedEnvKey('PATH'), true);
  assert.equal(isBlockedEnvKey('LD_PRELOAD'), true);
  assert.equal(isBlockedEnvKey('NODE_OPTIONS'), true);
  assert.equal(isBlockedEnvKey('GOOGLE_APPLICATION_CREDENTIALS'), true);
  assert.equal(isBlockedEnvKey('STRIPE_SECRET_KEY'), false);
  assert.equal(isBlockedEnvKey('CUSTOM_SMTP_HOST'), false);
});

test('detects and masks secret env variables without exposing raw values', () => {
  assert.equal(isSensitiveEnvKey('GEMINI_API_KEY'), true);
  assert.equal(isSensitiveEnvKey('STRIPE_SECRET_KEY'), true);
  assert.equal(isSensitiveEnvKey('CUSTOM_WEBHOOK_TOKEN'), true);
  assert.equal(isSensitiveEnvKey('PORT'), false);
  assert.equal(isSensitiveEnvKey('AI_SELECTED'), false);

  const maskedLong = maskEnvSecretValue('sk_live_1234567890abcdef');
  assert.equal(maskedLong, 'sk_l••••cdef');
  assert.ok(!maskedLong.includes('1234567890'));

  assert.equal(maskEnvSecretValue('short'), '••••••••');
  assert.equal(maskEnvSecretValue(''), '');
});

test('validates typed env variable constraints', () => {
  assert.equal(validateEnvVarValue('PORT', '3000').valid, true);
  assert.equal(validateEnvVarValue('PORT', '99999').valid, false);
  assert.equal(validateEnvVarValue('PORT', 'abc').valid, false);

  assert.equal(validateEnvVarValue('AI_SELECTED', 'GEMINI').valid, true);
  assert.equal(validateEnvVarValue('AI_SELECTED', 'INVALID_AI').valid, false);

  assert.equal(validateEnvVarValue('LICENSE_REQUIRED', 'true').valid, true);
  assert.equal(validateEnvVarValue('LICENSE_REQUIRED', 'maybe').valid, false);

  assert.equal(validateEnvVarValue('SUPABASE_URL', 'https://abc.supabase.co/').valid, true);
  assert.equal(validateEnvVarValue('SUPABASE_URL', 'ftp://invalid').valid, false);

  const emailsOk = validateEnvVarValue('SUPER_ADMIN_EMAILS', 'Admin@Example.com, other@test.com');
  assert.equal(emailsOk.valid, true);
  if (emailsOk.valid) {
    assert.equal(emailsOk.value, 'admin@example.com,other@test.com');
  }
  assert.equal(validateEnvVarValue('SUPER_ADMIN_EMAILS', 'not-an-email').valid, false);

  assert.equal(validateEnvVarValue('TENANT_KEY_ENCRYPTION_SECRET', 'short123').valid, false);
  assert.equal(
    validateEnvVarValue('TENANT_KEY_ENCRYPTION_SECRET', 'super-secure-aes-key-2026').valid,
    true,
  );
  assert.equal(validateEnvVarValue('CUSTOM_TEXT', 'abc\0def').valid, false);
});

test('parses, updates, escapes, and clears .env content losslessly', () => {
  const initial = [
    '# Comentário importante',
    'NODE_ENV=production',
    'PORT=3000',
    'GEMINI_PROMPT="Linha 1\\nLinha 2"',
    'CUSTOM_OLD=abc',
  ].join('\n');

  const parsed = parseDotEnvContent(initial);
  assert.equal(parsed.NODE_ENV, 'production');
  assert.equal(parsed.PORT, '3000');
  assert.equal(parsed.GEMINI_PROMPT, 'Linha 1\nLinha 2');
  assert.equal(parsed.CUSTOM_OLD, 'abc');

  const updated = serializeDotEnvUpdate(
    initial,
    {
      PORT: '4000',
      GEMINI_PROMPT: 'Atendente "VIP"\nSempre educado',
      CUSTOM_NEW: 'valor com espaço # ok',
    },
    ['CUSTOM_OLD', 'NODE_ENV'],
  );

  assert.ok(updated.includes('# Comentário importante'));
  assert.ok(updated.includes('NODE_ENV=\n'));
  assert.ok(!updated.includes('CUSTOM_OLD'));

  const reparsed = parseDotEnvContent(updated);
  assert.equal(reparsed.PORT, '4000');
  assert.equal(reparsed.GEMINI_PROMPT, 'Atendente "VIP"\nSempre educado');
  assert.equal(reparsed.CUSTOM_NEW, 'valor com espaço # ok');
  assert.equal(reparsed.NODE_ENV, '');
});

test('sanitized .env template export masks all secret entries', () => {
  const template = buildSanitizedEnvTemplate([
    {
      key: 'PORT',
      label: 'Porta',
      description: '',
      category: 'server',
      isSecret: false,
      isCustom: false,
      inputType: 'number',
      placeholder: '3000',
      requiresRestart: true,
      configured: true,
      source: 'env_file',
      value: '3000',
      maskedValue: '',
    },
    {
      key: 'STRIPE_SECRET_KEY',
      label: 'Stripe',
      description: '',
      category: 'payments',
      isSecret: true,
      isCustom: false,
      inputType: 'password',
      placeholder: 'sk_...',
      requiresRestart: false,
      configured: true,
      source: 'env_file',
      value: '',
      maskedValue: 'sk_l••••9999',
    },
  ]);

  assert.ok(template.includes('PORT=3000'));
  assert.ok(template.includes('STRIPE_SECRET_KEY=sk_l••••9999'));
});

test('validates CODESIGN file paths against traversal and exports safe masked env CSV', () => {
  assert.equal(validateEnvVarValue('CODESIGN_CERT_FILE', '../secret.pem').valid, false);
  assert.equal(validateEnvVarValue('CODESIGN_KEY_FILE', '/run/secrets/../../etc/passwd').valid, false);
  assert.equal(validateEnvVarValue('CODESIGN_CERT_FILE', '/run/secrets/codesign-cert.pem').valid, true);
  assert.equal(isSensitiveEnvKey('CODESIGN_KEY_PEM'), true);
  assert.equal(isSensitiveEnvKey('CODESIGN_KEY_FILE'), true);

  const csv = buildEnvAuditCsv([
    {
      key: 'GEMINI_PROMPT',
      label: '=PROMPT()',
      description: '',
      category: 'ai',
      isSecret: false,
      isCustom: false,
      inputType: 'textarea',
      placeholder: '',
      requiresRestart: false,
      configured: true,
      source: 'env_file',
      value: '=SUM(1,2)',
      maskedValue: '',
    },
    {
      key: 'CODESIGN_KEY_PEM',
      label: 'Chave Privada',
      description: '',
      category: 'security',
      isSecret: true,
      isCustom: false,
      inputType: 'password',
      placeholder: '',
      requiresRestart: false,
      configured: true,
      source: 'env_file',
      value: 'SHOULD_NEVER_LEAK',
      maskedValue: '----••••----',
    },
  ]);

  assert.ok(csv.startsWith('\uFEFFChave,Rotulo,'));
  assert.ok(csv.includes("'=PROMPT()"));
  assert.ok(csv.includes('"\'=SUM(1,2)"'));
  assert.ok(csv.includes('----••••----'));
  assert.ok(!csv.includes('SHOULD_NEVER_LEAK'));
});
