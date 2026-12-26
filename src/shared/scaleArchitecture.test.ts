import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SCALE_TIER_LIST,
  buildScaleBlueprint,
  evaluateScaleReadinessChecklist,
  getScaleTierSpec,
  isScaleTierId,
} from './scaleArchitecture.js';

test('SCALE_TIER_LIST covers 1k, 10k, 100k, and 1m+ capacity profiles with monotonic limits', () => {
  assert.deepEqual(
    SCALE_TIER_LIST.map((t) => t.id),
    ['1k', '10k', '100k', '1m'],
  );
  assert.equal(isScaleTierId('100k'), true);
  assert.equal(isScaleTierId('999m'), false);
  assert.equal(getScaleTierSpec('unknown').id, '1k');

  const maxReqs = SCALE_TIER_LIST.map((t) => Number(t.recommendedEnv.MAX_CONCURRENT_REQUESTS));
  for (let i = 1; i < maxReqs.length; i++) {
    assert.ok(maxReqs[i] >= maxReqs[i - 1], 'expected monotonic MAX_CONCURRENT_REQUESTS');
  }
});

test('evaluateScaleReadinessChecklist highlights bottlenecks on local config and greens full cloud stack', () => {
  const localChecklist = evaluateScaleReadinessChecklist({
    primaryDataBackend: 'local_json',
    cacheProvider: 'memory',
    storageProvider: 'local',
    searchProvider: 'local',
    compressionEnabled: false,
    compactPersistEnabled: false,
    enforceTenantAuth: false,
    trustProxyHops: 0,
    cdnConfigured: false,
    targetTier: '100k',
  });
  assert.ok(localChecklist.some((c) => c.id === 'primary_db' && c.status === 'required_for_scale'));
  assert.ok(localChecklist.some((c) => c.id === 'redis_cache' && c.status === 'required_for_scale'));
  assert.ok(localChecklist.some((c) => c.id === 'tenant_auth' && c.status === 'required_for_scale'));

  const cloudChecklist = evaluateScaleReadinessChecklist({
    primaryDataBackend: 'postgres',
    cacheProvider: 'redis',
    storageProvider: 'r2',
    searchProvider: 'typesense',
    compressionEnabled: true,
    compactPersistEnabled: true,
    enforceTenantAuth: true,
    trustProxyHops: 2,
    cdnConfigured: true,
    targetTier: '1m',
  });
  assert.ok(cloudChecklist.every((c) => c.status === 'ready'));
});

test('buildScaleBlueprint generates valid Cloud Run, K8s HPA, Docker Compose, Nginx, and Dockerfile artifacts', () => {
  const cr = buildScaleBlueprint('cloudrun', '1m');
  assert.ok(cr.content.includes('maxScale: "400"'));
  assert.ok(cr.content.includes('ENFORCE_TENANT_AUTH'));

  const k8s = buildScaleBlueprint('kubernetes', '100k');
  assert.ok(k8s.content.includes('HorizontalPodAutoscaler'));
  assert.ok(k8s.content.includes('path: /api/ready'));

  const dc = buildScaleBlueprint('docker_compose', '10k');
  assert.ok(dc.content.includes('pgbouncer'));
  assert.ok(dc.content.includes('redis'));

  const nginx = buildScaleBlueprint('nginx', '1k');
  assert.ok(nginx.content.includes('proxy_buffering off'));
  assert.ok(nginx.content.includes('least_conn'));

  const df = buildScaleBlueprint('dockerfile', '1k');
  assert.ok(df.content.includes('HEALTHCHECK'));
  assert.ok(df.content.includes('USER appuser'));
});
