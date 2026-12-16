import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateCompleteLicenseFleetAudit } from './licenseFleetAudit';
import { createDefaultLicenseTunnelConfig } from './licenseTunnel';
import type { LicenseTunnelPublicConfig } from './licenseTunnel';
import type { InstaboxStatusResponse } from './instabox';
import { createInitialStudioState } from './superAdminStudio';
import type { TenantRecord } from './tenants';

function makeTenant(id: string, licenseKey: string, nowIso: string, expiresAt: string): TenantRecord {
  return {
    id,
    slug: `empresa-${id}`,
    companyName: `Empresa ${id}`,
    ownerName: `Responsável ${id}`,
    ownerEmail: `${id}@empresa.test`,
    ownerPhone: '+5511999990000',
    nicheId: 'ecommerce',
    planId: 'pro',
    licenseKey,
    licenseStatus: 'ativa',
    graceHours: 48,
    createdAt: nowIso,
    expiresAt,
    telemetry: {
      messagesText: 120,
      audiosProcessed: 15,
      imagesProcessed: 5,
      leadsTotal: 32,
      activeSessions: 1,
      aiRepliesCount: 80,
      avgLatencyMs: 240,
      uptimePercent: 99.8,
      lastHeartbeatAt: nowIso,
      agentVersion: '3.0.0',
    },
  };
}

function makePublicConfig(
  overrides: Partial<LicenseTunnelPublicConfig> = {},
): LicenseTunnelPublicConfig {
  const base = createDefaultLicenseTunnelConfig();
  return {
    ...base,
    subdomain: 'licencas.empresa.com.br',
    enabled: true,
    licenseOnlyMode: true,
    requireNodeToken: true,
    publicValidateUrl: 'https://licencas.empresa.com.br/api/licenses/validate',
    publicHealthUrl: 'https://licencas.empresa.com.br/api/license-node/health',
    cloudflareTokenConfigured: true,
    cloudflareTokenMasked: 'cf_t••••9999',
    nodeTokenConfigured: true,
    nodeTokenMasked: 'zln_••••1111',
    runningInLicenseOnlyMode: false,
    ...overrides,
  };
}

function makeInstaboxStatus(
  overrides: Partial<InstaboxStatusResponse['config']> = {},
  state: 'stopped' | 'running' = 'stopped',
): InstaboxStatusResponse {
  return {
    config: {
      configured: true,
      licenseEnabled: true,
      machineName: 'cheff',
      machineId: 'mch_cheff_1',
      shutdownMode: 'stop',
      autoStopSeconds: 0,
      apiBaseUrl: 'https://api.instabox.sh',
      apiKeyMasked: 'demo••••0000',
      ...overrides,
    },
    machine: {
      id: 'mch_cheff_1',
      name: 'cheff',
      state,
      desiredState: state,
    },
    activeLeases: 0,
    idleTimerArmed: false,
    lastError: null,
    recentEvents: [],
  };
}

test('evaluateCompleteLicenseFleetAudit produces healthy score when tunnel, nodes, Instabox, and licenses are well configured', () => {
  const now = Date.parse('2026-12-15T20:00:00.000Z');
  const nowIso = new Date(now).toISOString();
  const futureIso = new Date(now + 30 * 86_400_000).toISOString();
  const studio = createInitialStudioState(now);
  const healthyVps = studio.vpsBlueprints
    .slice(0, 1)
    .map((vps) => ({
      ...vps,
      telemetry: {
        ...vps.telemetry,
        status: 'online' as const,
        cpuPercent: 28,
        ramPercent: 42,
        diskPercent: 35,
        otaStatus: 'atualizado' as const,
        lastHeartbeatAt: nowIso,
      },
    }));

  const report = evaluateCompleteLicenseFleetAudit({
    nowMs: now,
    config: makePublicConfig(),
    machines: [
      {
        id: 'm1',
        label: 'PC-Principal-01',
        hostname: 'pc-principal',
        os: 'windows',
        role: 'primary',
        localPort: 3090,
        notes: 'Online',
        status: 'online',
        lastHeartbeatAt: new Date(now - 30_000).toISOString(),
        lastSubdomainReported: 'licencas.empresa.com.br',
        lastTunnelUrl: 'https://licencas.empresa.com.br',
        createdAt: new Date(now - 86_400_000).toISOString(),
      },
    ],
    probe: {
      ok: true,
      url: 'https://licencas.empresa.com.br/api/license-node/health',
      httpStatus: 200,
      latencyMs: 42,
      licenseOnlyConfirmed: true,
      remoteHostname: 'pc-principal',
      remoteMode: 'license_only',
      checkedAt: nowIso,
      message: 'Túnel ativo e validado em modo exclusivo de licenças (42ms).',
    },
    instabox: makeInstaboxStatus(),
    vpsNodes: healthyVps,
    tenants: [
      makeTenant('t1', 'ZAP-PRO-0001-AAAA', nowIso, futureIso),
      makeTenant('t2', 'ZAP-PRO-0002-BBBB', nowIso, futureIso),
    ],
  });

  assert.equal(report.overallGrade, 'saudavel');
  assert.equal(report.summary.criticalCount, 0);
  assert.ok(report.overallScore >= 90);
  assert.ok(report.auditedNodes.length >= 2);
});

test('evaluateCompleteLicenseFleetAudit flags critical issues for disabled LICENSE_ONLY_MODE, missing node token, duplicate keys, and idle running Instabox', () => {
  const now = Date.parse('2026-12-15T20:00:00.000Z');
  const nowIso = new Date(now).toISOString();
  const futureIso = new Date(now + 30 * 86_400_000).toISOString();
  const dupTenants = [
    makeTenant('t1', 'ZAP-DUP-9999-XXXX', nowIso, futureIso),
    makeTenant('t2', 'ZAP-DUP-9999-XXXX', nowIso, futureIso),
  ];

  const report = evaluateCompleteLicenseFleetAudit({
    nowMs: now,
    config: makePublicConfig({
      licenseOnlyMode: false,
      requireNodeToken: true,
      nodeTokenConfigured: false,
      cloudflareTokenConfigured: false,
    }),
    machines: [],
    probe: null,
    instabox: makeInstaboxStatus({}, 'running'),
    vpsNodes: [],
    tenants: dupTenants,
  });

  assert.equal(report.overallGrade, 'critico');
  assert.ok(report.summary.criticalCount >= 3);
  assert.ok(report.findings.some((f) => f.id === 'tunnel-license-only-disabled'));
  assert.ok(report.findings.some((f) => f.id === 'tunnel-node-token-missing'));
  assert.ok(report.findings.some((f) => f.id === 'licenses-duplicate-keys'));
  assert.ok(report.findings.some((f) => f.id === 'instabox-running-idle'));
});
