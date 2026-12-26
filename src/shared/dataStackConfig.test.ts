import test from 'node:test';
import assert from 'node:assert/strict';
import type { EnvVarPublicItem } from './envConfig.js';
import {
  DATA_STACK_PRESETS,
  DATA_STACK_PROVIDERS,
  evaluateDataStackProviderStatus,
  isDataStackProviderId,
  isSafeExternalProbeUrl,
  validateProviderConnectionUri,
} from './dataStackConfig.js';

function makeItem(key: string, value: string, configured = Boolean(value), source: EnvVarPublicItem['source'] = configured ? 'env_file' : 'unset'): EnvVarPublicItem {
  return {
    key,
    label: key,
    description: '',
    category: 'database_deploy',
    isSecret: false,
    isCustom: false,
    inputType: 'text',
    placeholder: '',
    requiresRestart: false,
    configured,
    source,
    value,
    maskedValue: '',
  };
}

test('DATA_STACK_PROVIDERS covers all 8 stack layers and presets use valid provider values', () => {
  const ids = DATA_STACK_PROVIDERS.map((p) => p.id);
  assert.deepEqual(ids, [
    'firestore',
    'supabase',
    'postgres',
    'storage',
    'cache',
    'search',
    'mongodb',
    'sqlite_libsql',
  ]);
  assert.equal(isDataStackProviderId('postgres'), true);
  assert.equal(isDataStackProviderId('invalid_db'), false);
  assert.ok(DATA_STACK_PRESETS.length >= 4);
  for (const preset of DATA_STACK_PRESETS) {
    assert.ok(preset.values.PRIMARY_DATA_BACKEND);
    assert.ok(preset.values.STORAGE_PROVIDER);
    assert.ok(preset.values.CACHE_PROVIDER);
  }
});

test('evaluateDataStackProviderStatus detects local defaults, partial setups, and ready providers', () => {
  const storageMeta = DATA_STACK_PROVIDERS.find((p) => p.id === 'storage')!;
  const localEval = evaluateDataStackProviderStatus(storageMeta, {
    STORAGE_PROVIDER: makeItem('STORAGE_PROVIDER', 'local', false, 'default'),
  });
  assert.equal(localEval.readiness, 'local_default');

  const partialR2 = evaluateDataStackProviderStatus(storageMeta, {
    STORAGE_PROVIDER: makeItem('STORAGE_PROVIDER', 'r2', true),
    STORAGE_BUCKET: makeItem('STORAGE_BUCKET', 'meu-bucket', true),
  });
  assert.equal(partialR2.readiness, 'partial');
  assert.ok(partialR2.missingRequired.includes('STORAGE_ENDPOINT'));

  const readyR2 = evaluateDataStackProviderStatus(storageMeta, {
    STORAGE_PROVIDER: makeItem('STORAGE_PROVIDER', 'r2', true),
    STORAGE_BUCKET: makeItem('STORAGE_BUCKET', 'meu-bucket', true),
    STORAGE_ENDPOINT: makeItem('STORAGE_ENDPOINT', 'https://acc.r2.cloudflarestorage.com', true),
    STORAGE_ACCESS_KEY_ID: makeItem('STORAGE_ACCESS_KEY_ID', '', true),
    STORAGE_SECRET_ACCESS_KEY: makeItem('STORAGE_SECRET_ACCESS_KEY', '', true),
  });
  assert.equal(readyR2.readiness, 'ready');
  assert.equal(readyR2.missingRequired.length, 0);

  const cacheMeta = DATA_STACK_PROVIDERS.find((p) => p.id === 'cache')!;
  const upstashReady = evaluateDataStackProviderStatus(cacheMeta, {
    CACHE_PROVIDER: makeItem('CACHE_PROVIDER', 'upstash', true),
    UPSTASH_REDIS_REST_URL: makeItem('UPSTASH_REDIS_REST_URL', 'https://my.upstash.io', true),
    UPSTASH_REDIS_REST_TOKEN: makeItem('UPSTASH_REDIS_REST_TOKEN', '', true),
  });
  assert.equal(upstashReady.readiness, 'ready');

  const sqliteMeta = DATA_STACK_PROVIDERS.find((p) => p.id === 'sqlite_libsql')!;
  const sqliteReady = evaluateDataStackProviderStatus(sqliteMeta, {
    DESKTOP_DB_ENGINE: makeItem('DESKTOP_DB_ENGINE', 'sqlite', true),
    SQLITE_DATABASE_PATH: makeItem('SQLITE_DATABASE_PATH', '.data/zapsaaspro.sqlite', false, 'default'),
  });
  assert.equal(sqliteReady.readiness, 'ready');
});

test('isSafeExternalProbeUrl blocks loopback, private IPs, and metadata hosts', () => {
  assert.equal(isSafeExternalProbeUrl('https://xyz.supabase.co'), true);
  assert.equal(isSafeExternalProbeUrl('https://my.upstash.io'), true);
  assert.equal(isSafeExternalProbeUrl('http://localhost:3000'), false);
  assert.equal(isSafeExternalProbeUrl('http://127.0.0.1:8080'), false);
  assert.equal(isSafeExternalProbeUrl('http://169.254.169.254/latest/meta-data'), false);
  assert.equal(isSafeExternalProbeUrl('http://10.0.0.5'), false);
  assert.equal(isSafeExternalProbeUrl('http://192.168.1.10'), false);
  assert.equal(isSafeExternalProbeUrl('http://172.16.0.1'), false);
  assert.equal(isSafeExternalProbeUrl('ftp://example.com'), false);
});

test('validateProviderConnectionUri enforces expected URI schemes', () => {
  assert.equal(validateProviderConnectionUri('postgres', 'postgresql://u:p@db.neon.tech/app').valid, true);
  assert.equal(validateProviderConnectionUri('postgres', 'mysql://u:p@host/db').valid, false);
  assert.equal(validateProviderConnectionUri('redis', 'rediss://default:p@host:6379').valid, true);
  assert.equal(validateProviderConnectionUri('redis', 'https://host').valid, false);
  assert.equal(validateProviderConnectionUri('mongodb', 'mongodb+srv://u:p@cluster.mongodb.net').valid, true);
  assert.equal(validateProviderConnectionUri('libsql', 'libsql://db-org.turso.io').valid, true);
});
