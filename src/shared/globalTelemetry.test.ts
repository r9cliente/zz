import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGlobalTelemetrySnapshot,
  HttpTelemetryTracker,
  normalizeTelemetryRoute,
} from './globalTelemetry';
import { createDefaultProductionControlConfig } from './productionControl';
import { createInitialStudioState } from './superAdminStudio';
import type { TenantRecord } from './tenants';

function makeTenant(id: string, nowIso: string, overrides: Partial<TenantRecord> = {}): TenantRecord {
  return {
    id,
    slug: `emp-${id}`,
    companyName: `Empresa ${id}`,
    ownerName: `Dono ${id}`,
    ownerEmail: `${id}@empresa.test`,
    ownerPhone: '+5511999990000',
    nicheId: 'ecommerce',
    planId: 'pro',
    licenseKey: `ZAP-PRO-${id}-1111`,
    licenseStatus: 'ativa',
    graceHours: 48,
    createdAt: nowIso,
    expiresAt: '2027-01-15T12:00:00.000Z',
    telemetry: {
      messagesText: 240,
      audiosProcessed: 12,
      imagesProcessed: 6,
      leadsTotal: 45,
      activeSessions: 1,
      aiRepliesCount: 180,
      avgLatencyMs: 220,
      uptimePercent: 99.7,
      lastHeartbeatAt: nowIso,
      agentVersion: '3.2.0',
    },
    ...overrides,
  };
}

test('HttpTelemetryTracker records requests, calculates p95/error rate, normalizes routes, and buckets by minute', () => {
  const tracker = new HttpTelemetryTracker({ maxSamples: 100, windowMs: 15 * 60_000 });
  const baseMs = Date.parse('2026-12-15T20:10:30.000Z');

  assert.equal(normalizeTelemetryRoute('/api/tenants/tenant-abc123/license?foo=bar'), '/api/tenants/:id/license');

  tracker.record({ route: '/api/health', statusCode: 200, durationMs: 12, nowMs: baseMs - 5_000 });
  tracker.record({ route: '/api/state', statusCode: 200, durationMs: 45, nowMs: baseMs - 3_000 });
  tracker.record({ route: '/api/state', statusCode: 500, durationMs: 320, nowMs: baseMs - 1_000 });
  tracker.record({ route: '/api/leads/lead-999', statusCode: 404, durationMs: 18, nowMs: baseMs });

  const summary = tracker.getSummary(baseMs);
  assert.equal(summary.totalRequests, 4);
  assert.equal(summary.status2xx, 2);
  assert.equal(summary.status4xx, 1);
  assert.equal(summary.status5xx, 1);
  assert.equal(summary.errorRatePercent, 25);
  assert.equal(summary.p95LatencyMs, 320);
  assert.equal(summary.series.length, 12);
  assert.ok(summary.topRoutes.some((r) => r.route === '/api/state' && r.requests === 2));

  tracker.reset();
  assert.equal(tracker.getSummary(baseMs).totalRequests, 0);
});

test('buildGlobalTelemetrySnapshot unifies control plane, VPS, license machines, Instabox, services, and tenants', () => {
  const nowMs = Date.parse('2026-12-15T20:15:00.000Z');
  const nowIso = new Date(nowMs).toISOString();
  const studio = createInitialStudioState(nowMs);
  const tracker = new HttpTelemetryTracker();
  tracker.record({ route: '/api/health', statusCode: 200, durationMs: 14, nowMs });

  const snap = buildGlobalTelemetrySnapshot({
    nowMs,
    runtimeMetrics: {
      nodeVersion: 'v22.0.0',
      platform: 'linux x64',
      pid: 1234,
      uptimeSeconds: 7200,
      memoryRssMb: 180,
      heapUsedMb: 90,
      heapTotalMb: 180,
      cpuCount: 4,
      loadAvg1m: 0.4,
      dataDirBytes: 64_000,
      dataFilesCount: 6,
      licenseOnlyModeActive: false,
      whatsappConnected: true,
      geminiConfigured: true,
      tenantsTotal: 2,
      tenantsActiveOrTrial: 2,
    },
    productionConfig: createDefaultProductionControlConfig(nowIso),
    httpSummary: tracker.getSummary(nowMs),
    vpsNodes: studio.vpsBlueprints,
    licenseMachines: [
      {
        id: 'm1',
        label: 'PC-Licencas-01',
        hostname: 'pc-01',
        os: 'windows',
        role: 'primary',
        localPort: 3090,
        notes: 'Online',
        status: 'online',
        lastHeartbeatAt: nowIso,
        lastSubdomainReported: 'licencas.empresa.com.br',
        lastTunnelUrl: 'https://licencas.empresa.com.br',
        createdAt: nowIso,
      },
    ],
    licenseTunnelEnabled: true,
    licenseTunnelSubdomain: 'licencas.empresa.com.br',
    licenseNodeTokenConfigured: true,
    licenseTunnelProbe: {
      ok: true,
      url: 'https://licencas.empresa.com.br/api/license-node/health',
      httpStatus: 200,
      latencyMs: 38,
      licenseOnlyConfirmed: true,
      remoteHostname: 'pc-01',
      remoteMode: 'license_only',
      checkedAt: nowIso,
      message: 'OK',
    },
    instaboxStatus: {
      config: {
        configured: true,
        licenseEnabled: true,
        machineName: 'cheff',
        machineId: 'mch_1',
        shutdownMode: 'stop',
        autoStopSeconds: 0,
        apiBaseUrl: 'https://api.instabox.sh',
        apiKeyMasked: 'demo••••0000',
      },
      machine: { id: 'mch_1', name: 'cheff', state: 'stopped', desiredState: 'stopped' },
      activeLeases: 0,
      idleTimerArmed: false,
      lastError: null,
      recentEvents: [],
    },
    gateways: [
      {
        id: 'stripe',
        name: 'Stripe',
        enabled: true,
        mode: 'live',
        credentialsConfigured: true,
        webhookSecretConfigured: true,
        webhookPath: '/api/webhooks/stripe',
        acceptPix: true,
        acceptCard: true,
        acceptBoleto: false,
        autoRenewLicenses: true,
        feePercent: 3.99,
        fixedFeeBRL: 0.39,
        planPriceIds: { starter: 'p1', pro: 'p2', enterprise: 'p3' },
      },
    ],
    billingTransactions: [],
    tenants: [
      makeTenant('t1', nowIso),
      makeTenant('t2', nowIso, { planId: 'enterprise', telemetry: { ...makeTenant('t2', nowIso).telemetry, messagesText: 600 } }),
    ],
    telemetryEvents: [
      {
        id: 'ev1',
        tenantId: 't1',
        companyName: 'Empresa t1',
        type: 'heartbeat',
        summary: 'Heartbeat OK',
        timestamp: nowIso,
      },
    ],
    productionAuditLog: [],
  });

  assert.equal(snap.overallState, 'saudavel');
  assert.ok(snap.overallHealthScore >= 90);
  assert.equal(snap.summary.tenantsTotal, 2);
  assert.equal(snap.summary.totalMessages, 840);
  assert.ok(snap.servers.some((s) => s.tier === 'control_plane'));
  assert.ok(snap.servers.some((s) => s.tier === 'studio_vps'));
  assert.ok(snap.servers.some((s) => s.tier === 'license_machine'));
  assert.ok(snap.servers.some((s) => s.tier === 'instabox'));
  assert.equal(snap.services.length, 8);
  assert.equal(snap.recentFeed.length, 1);
});
