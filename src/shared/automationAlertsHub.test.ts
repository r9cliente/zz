import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCloudBlueprintPayload,
  buildCloudControlSnapshots,
  createDefaultAlertRules,
  createDefaultAutomationAlertsHubState,
  evaluateAlertRules,
  maskSecretValue,
  resolveBlueprintTargetTenantIds,
  severityMeetsMinimum,
  validateOutboundAutomationUrl,
} from './automationAlertsHub.js';
import type { GlobalTelemetrySnapshot } from './globalTelemetry.js';

function makeMockTelemetry(overrides?: Partial<GlobalTelemetrySnapshot>): GlobalTelemetrySnapshot {
  return {
    generatedAt: '2026-12-15T12:00:00.000Z',
    overallHealthScore: 95,
    overallState: 'saudavel',
    summary: {
      serversTotal: 3,
      serversOnline: 3,
      serversDegraded: 0,
      serversStandbyOrOffline: 0,
      servicesTotal: 5,
      servicesOnline: 5,
      servicesDegradedOrPaused: 0,
      tenantsTotal: 2,
      tenantsActiveOrTrial: 2,
      tenantsBlockedOrGrace: 0,
      tenantsOnlineHeartbeat: 2,
      totalMessages: 500,
      totalAiReplies: 420,
      totalAudios: 40,
      totalImages: 15,
      totalLeads: 65,
      totalActiveSessions: 2,
      avgTenantLatencyMs: 180,
      avgTenantUptimePercent: 99.8,
      estimatedMrrBRL: 1490,
    },
    http: {
      totalRequests: 100,
      status2xx: 99,
      status4xx: 1,
      status5xx: 0,
      errorRatePercent: 0,
      avgLatencyMs: 42,
      p95LatencyMs: 110,
      requestsPerMinute: 12,
      series: [],
      topRoutes: [],
    },
    servers: [
      {
        id: 'srv_1',
        tier: 'control_plane',
        name: 'Control Plane',
        host: 'app.example.com',
        providerOrOs: 'Node 20',
        role: 'API',
        status: 'online',
        cpuPercent: 32,
        ramPercent: 48,
        diskPercent: 40,
        latencyMs: 15,
        uptimeLabel: '4h',
        version: 'v1.0.0',
        lastHeartbeatAt: '2026-12-15T12:00:00.000Z',
        detail: 'OK',
      },
    ],
    services: [
      {
        id: 'svc_ai',
        name: 'Motor de IA',
        category: 'ia',
        status: 'online',
        headlineMetric: 'Gemini',
        subMetric: 'OK',
        detail: 'OK',
      },
    ],
    tenants: [
      {
        tenantId: 't_ok',
        companyName: 'Empresa Saudavel',
        ownerEmail: 'a@example.com',
        planId: 'pro',
        planName: 'Pro',
        effectiveStatus: 'ativa',
        allowed: true,
        daysRemaining: 28,
        heartbeatState: 'online',
        lastHeartbeatAt: '2026-12-15T11:59:00.000Z',
        uptimePercent: 99.9,
        avgLatencyMs: 150,
        messagesText: 200,
        aiRepliesCount: 180,
        audiosProcessed: 10,
        imagesProcessed: 5,
        leadsTotal: 30,
        activeSessions: 1,
        messageQuotaPercent: 20,
        agentVersion: 'v2.4.0',
      },
    ],
    recentFeed: [],
    ...overrides,
  };
}

test('validateOutboundAutomationUrl accepts public HTTPS and blocks HTTP, loopback, private IPs, and credentials', () => {
  const ok = validateOutboundAutomationUrl('https://n8n.minhaempresa.com.br/webhook/abc123');
  assert.equal(ok.valid, true);
  assert.equal(ok.host, 'n8n.minhaempresa.com.br');

  assert.equal(validateOutboundAutomationUrl('http://n8n.minhaempresa.com.br/webhook').valid, false);
  assert.equal(validateOutboundAutomationUrl('https://localhost:3000/hook').valid, false);
  assert.equal(validateOutboundAutomationUrl('https://127.0.0.1/hook').valid, false);
  assert.equal(validateOutboundAutomationUrl('https://192.168.0.10/hook').valid, false);
  assert.equal(validateOutboundAutomationUrl('https://169.254.169.254/latest/meta-data').valid, false);
  assert.equal(validateOutboundAutomationUrl('https://user:pass@n8n.minhaempresa.com.br/hook').valid, false);
});

test('evaluateAlertRules fires alerts on offline server, 5xx spike, high CPU, expiring license, and respects cooldown', () => {
  const rules = createDefaultAlertRules();
  const nowMs = Date.parse('2026-12-15T12:30:00.000Z');
  // Put server_offline in cooldown (triggered 5 minutes ago, cooldown is 15m)
  rules[0]!.lastTriggeredAt = '2026-12-15T12:25:00.000Z';

  const snapshot = makeMockTelemetry({
    http: {
      totalRequests: 20,
      status2xx: 16,
      status4xx: 1,
      status5xx: 3, // 15% >= 5%
      errorRatePercent: 15,
      avgLatencyMs: 250,
      p95LatencyMs: 900,
      requestsPerMinute: 4,
      series: [],
      topRoutes: [{ route: '/api/ai', requests: 10, errors: 3, avgLatencyMs: 400 }],
    },
    servers: [
      {
        id: 'srv_bad',
        tier: 'studio_vps',
        name: 'VPS SP-01',
        host: 'vps1.example.com',
        providerOrOs: 'Ubuntu 24.04',
        role: 'Tenant',
        status: 'offline',
        cpuPercent: 93,
        ramPercent: 91,
        diskPercent: 50,
        latencyMs: null,
        uptimeLabel: '0m',
        version: 'v1.0.0',
        lastHeartbeatAt: null,
        detail: 'Sem heartbeat',
      },
    ],
    services: [
      {
        id: 'svc_wa',
        name: 'WhatsApp Gateway',
        category: 'mensageria',
        status: 'degraded',
        headlineMetric: '0/2',
        subMetric: 'Offline',
        detail: 'Reconectando',
      },
    ],
    tenants: [
      {
        tenantId: 't_exp',
        companyName: 'Clinica Alfa',
        ownerEmail: 'c@example.com',
        planId: 'starter',
        planName: 'Starter',
        effectiveStatus: 'carencia',
        allowed: true,
        daysRemaining: 2,
        heartbeatState: 'stale',
        lastHeartbeatAt: '2026-12-14T12:00:00.000Z',
        uptimePercent: 95,
        avgLatencyMs: 300,
        messagesText: 50,
        aiRepliesCount: 40,
        audiosProcessed: 2,
        imagesProcessed: 1,
        leadsTotal: 10,
        activeSessions: 0,
        messageQuotaPercent: 10,
        agentVersion: 'v2.4.0',
      },
    ],
  });

  const findings = evaluateAlertRules(snapshot, rules, { maintenanceMode: true, nowMs });
  const byMetric = new Map(findings.map((f) => [f.metricKey, f]));

  assert.equal(byMetric.get('server_offline')?.suppressedByCooldown, true);
  assert.equal(byMetric.get('http_5xx_spike')?.suppressedByCooldown, false);
  assert.equal(byMetric.get('http_5xx_spike')?.currentValue, 15);
  assert.equal(byMetric.get('high_cpu_ram')?.currentValue, 93);
  assert.equal(byMetric.get('license_expiring')?.currentValue, 1);
  assert.equal(byMetric.get('service_degraded')?.currentValue, 1);
  assert.equal(byMetric.get('maintenance_active')?.currentValue, 1);
});

test('resolveBlueprintTargetTenantIds targets all non-blocked tenants when scope is all_tenants', () => {
  const tenants = [
    { id: 't1', licenseStatus: 'ativa' as const },
    { id: 't2', licenseStatus: 'trial' as const },
    { id: 't3', licenseStatus: 'suspensa' as const },
    { id: 't4', licenseStatus: 'expirada' as const },
  ];

  const allTargets = resolveBlueprintTargetTenantIds(
    { scope: 'all_tenants', targetTenantIds: [] },
    tenants,
  );
  assert.deepEqual(allTargets, ['t1', 't2']);

  const selectedTargets = resolveBlueprintTargetTenantIds(
    { scope: 'selected_tenants', targetTenantIds: ['t2', 'missing_id', 't2'] },
    tenants,
  );
  assert.deepEqual(selectedTargets, ['t2']);
});

test('buildCloudControlSnapshots and buildCloudBlueprintPayload never include raw secrets or URLs with tokens', () => {
  const hubState = createDefaultAutomationAlertsHubState('2026-12-15T12:00:00.000Z');
  const telemetry = makeMockTelemetry();
  const snapshots = buildCloudControlSnapshots({
    hubState,
    telemetry,
    tunnelPublicHost: 'licencas.minhaempresa.com.br',
    tunnelNodesCount: 4,
  });

  assert.ok(snapshots.some((s) => s.id === 'alert_rules_summary'));
  assert.ok(snapshots.some((s) => s.id === 'automation_hub_summary'));
  assert.ok(snapshots.some((s) => s.id === 'telemetry_summary'));
  assert.ok(snapshots.some((s) => s.id === 'license_tunnel_public'));

  const bp = buildCloudBlueprintPayload(hubState.blueprints[0]!);
  assert.equal(bp.webhookHost, 'n8n.suaempresa.com.br');
  assert.equal('endpointUrl' in bp, false);
  assert.equal('secretMask' in bp, false);
  assert.equal(maskSecretValue('whsec_1234567890abcdef'), 'whse••••cdef');
  assert.equal(severityMeetsMinimum('critical', 'warning'), true);
  assert.equal(severityMeetsMinimum('info', 'warning'), false);
});
