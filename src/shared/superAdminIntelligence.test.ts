import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailyPriorityPlaybook,
  computeNicheAndPlanPerformance,
  computePartnerRoiInsights,
  computeRevenueForecast,
  computeUnitEconomics,
  detectFleetAnomalies,
  simulateWhatIfScenario,
  type IntelligenceEngineInput,
} from './superAdminIntelligence';
import { computeFleetDiagnostics, createDefaultSuperAdminAiConfig } from './superAdminAi';
import {
  computeMrrAnalytics,
  type BillingTransactionRecord,
  type CommissionRecord,
  type PartnerAffiliateRecord,
} from './billing';
import { generateLicenseKey, type PlanId, type TenantRecord } from './tenants';
import type { VpsBlueprintRecord } from './superAdminStudio';

function makeTenant(
  id: string,
  companyName: string,
  planId: PlanId,
  nicheId: TenantRecord['nicheId'],
  daysOffset: number,
  overrides?: Partial<TenantRecord['telemetry']> & { partnerCode?: string; licenseStatus?: TenantRecord['licenseStatus'] },
): TenantRecord {
  const now = Date.parse('2026-12-28T12:00:00.000Z');
  const nowIso = new Date(now).toISOString();
  const { partnerCode, licenseStatus, ...telemetryOverrides } = overrides ?? {};
  return {
    id,
    slug: id,
    companyName,
    ownerName: 'Gestor',
    ownerEmail: `${id}@empresa.com`,
    ownerPhone: '5511999990000',
    partnerCode,
    nicheId,
    planId,
    licenseKey: generateLicenseKey(id),
    licenseStatus: licenseStatus ?? (planId === 'trial' ? 'trial' : 'ativa'),
    graceHours: 48,
    createdAt: nowIso,
    expiresAt: new Date(now + daysOffset * 86400000).toISOString(),
    telemetry: {
      messagesText: 200,
      audiosProcessed: 20,
      imagesProcessed: 10,
      leadsTotal: 30,
      activeSessions: 1,
      aiRepliesCount: 250,
      avgLatencyMs: 420,
      uptimePercent: 99.6,
      lastHeartbeatAt: nowIso,
      agentVersion: '3.2.0',
      ...telemetryOverrides,
    },
  };
}

function makeFixture(): IntelligenceEngineInput {
  const nowMs = Date.parse('2026-12-28T12:00:00.000Z');
  const staleIso = new Date(nowMs - 40 * 3_600_000).toISOString();
  const tenants = [
    makeTenant('t1', 'Pizza Prime', 'pro', 'delivery', 22, { partnerCode: 'CARLOS', avgLatencyMs: 400 }),
    makeTenant('t2', 'Burguer Vip', 'pro', 'delivery', 4, { partnerCode: 'CARLOS', avgLatencyMs: 2100, uptimePercent: 94.5 }),
    makeTenant('t3', 'Clínica Vida', 'starter', 'clinica', 18, { avgLatencyMs: 390, activeSessions: 0, aiRepliesCount: 150 }),
    makeTenant('t4', 'Loja Teste', 'trial', 'ecommerce', 5, { avgLatencyMs: 410, lastHeartbeatAt: staleIso, agentVersion: '3.0.1' }),
  ];
  const partners: PartnerAffiliateRecord[] = [
    {
      id: 'p1',
      name: 'Carlos Afiliado',
      email: 'carlos@aff.com',
      referralCode: 'CARLOS',
      commissionRatePercent: 20,
      pixKey: '123',
      status: 'ativo',
      createdAt: new Date(nowMs).toISOString(),
    },
  ];
  const commissions: CommissionRecord[] = [
    {
      id: 'c1',
      partnerId: 'p1',
      partnerName: 'Carlos Afiliado',
      referralCode: 'CARLOS',
      transactionId: 'tx1',
      tenantId: 't1',
      companyName: 'Pizza Prime',
      baseAmountBRL: 297,
      ratePercent: 20,
      commissionAmountBRL: 59.4,
      status: 'pendente',
      createdAt: new Date(nowMs).toISOString(),
    },
  ];
  const billingTransactions: BillingTransactionRecord[] = [
    {
      id: 'tx1',
      tenantId: 't1',
      companyName: 'Pizza Prime',
      planId: 'pro',
      gateway: 'stripe',
      status: 'pago',
      grossAmountBRL: 297,
      gatewayFeeBRL: 12.5,
      commissionAmountBRL: 59.4,
      netAmountBRL: 225.1,
      partnerId: 'p1',
      partnerName: 'Carlos Afiliado',
      externalRef: 'ext-1',
      billingCycleDays: 30,
      occurredAt: new Date(nowMs).toISOString(),
    },
  ];
  const mrrAnalytics = computeMrrAnalytics(tenants, billingTransactions, commissions);
  const config = createDefaultSuperAdminAiConfig();
  const diagnostics = computeFleetDiagnostics({
    tenants,
    mrrAnalytics,
    billingTransactions,
    commissions,
    partners,
    gateways: [],
    telemetryEvents: [],
    vpsBlueprints: [],
    config,
    nowMs,
  });
  config.actions = diagnostics.proposedActions;

  const vpsBlueprints: VpsBlueprintRecord[] = [
    {
      id: 'vps1',
      name: 'VPS Node SP-01',
      slug: 'sp-01',
      role: 'tenant',
      provider: 'hetzner',
      osImage: 'ubuntu-24.04',
      domain: 'sp01.local',
      appPort: 3000,
      enableSsl: true,
      enableFirewall: true,
      telemetryIntervalSec: 60,
      updateChannel: 'estavel',
      autoUpdateEnabled: true,
      maintenanceWindow: 'madrugada_02_05',
      licenseKey: 'LIC-1',
      nodeToken: 'tok-1',
      pinnedBranch: 'main',
      pinnedCommitSha: 'abcdef1',
      createdAt: new Date(nowMs).toISOString(),
      telemetry: {
        status: 'online',
        cpuPercent: 93,
        ramPercent: 72,
        diskPercent: 60,
        latencyMs: 320,
        uptimeHours: 140,
        activeWhatsappSessions: 2,
        runningCommitSha: 'abcdef1',
        runningVersionTag: 'v3.2.0',
        otaStatus: 'atualizado',
      },
    },
  ];

  return {
    tenants,
    diagnostics,
    mrrAnalytics,
    billingTransactions,
    commissions,
    partners,
    vpsBlueprints,
    config,
    nowMs,
  };
}

describe('superAdminIntelligence zero-AI engines', () => {
  it('computes 30/60/90d revenue forecast with conservative <= base <= expansion', () => {
    const report = computeRevenueForecast(makeFixture());
    assert.equal(report.horizons.length, 3);
    for (const h of report.horizons) {
      assert.ok(h.conservativeBRL <= h.baseBRL);
      assert.ok(h.baseBRL <= h.expansionBRL);
    }
    assert.ok(report.currentMrrBRL > 0);
    assert.ok(report.trialCount === 1);
  });

  it('detects latency outlier, uptime drop, stale heartbeat, dropped WhatsApp, outdated version, and VPS pressure', () => {
    const report = detectFleetAnomalies(makeFixture());
    assert.ok(report.anomalies.some((a) => a.metric === 'Latência IA' && a.targetName === 'Burguer Vip'));
    assert.ok(report.anomalies.some((a) => a.metric === 'Uptime' && a.targetName === 'Burguer Vip'));
    assert.ok(report.anomalies.some((a) => a.metric === 'Heartbeat ausente' && a.targetName === 'Loja Teste'));
    assert.ok(report.anomalies.some((a) => a.metric === 'WhatsApp desconectado' && a.targetName === 'Clínica Vida'));
    assert.ok(report.anomalies.some((a) => a.metric === 'Versão defasada' && a.targetName === 'Loja Teste'));
    assert.ok(report.anomalies.some((a) => a.metric === 'Pressão de infra VPS' && a.targetName === 'VPS Node SP-01'));
    assert.ok(report.criticalCount >= 2);
  });

  it('segments revenue and health by niche and plan', () => {
    const report = computeNicheAndPlanPerformance(makeFixture());
    assert.equal(report.starNiche?.nicheId, 'delivery');
    assert.ok(report.byPlan.some((p) => p.planId === 'pro'));
    assert.ok(report.starNiche!.sharePercent > 50);
  });

  it('calculates partner ROI accurately', () => {
    const report = computePartnerRoiInsights(makeFixture());
    assert.equal(report.ranking.length, 1);
    assert.equal(report.ranking[0].linkedTenantsCount, 2);
    assert.equal(report.ranking[0].grossRevenueBRL, 297);
    assert.ok(report.overallRoiMultiple > 4);
  });

  it('simulates what-if scenarios cleanly and clamps out-of-range params', () => {
    const input = makeFixture();
    const sim = simulateWhatIfScenario(input, {
      churnReductionPct: 200, // clamps to 100
      upsellConversionPct: 50,
      priceIncreasePct: 10,
    });
    assert.equal(sim.params.churnReductionPct, 100);
    assert.ok(sim.deltaMrrBRL > 0);
    assert.equal(sim.deltaArrBRL, Math.round(sim.deltaMrrBRL * 12 * 100) / 100);
  });

  it('computes unit economics, net margin, LTV, and concentration risk', () => {
    const report = computeUnitEconomics(makeFixture());
    assert.equal(report.totalGrossBRL, 297);
    assert.ok(report.netMarginPercent > 70 && report.netMarginPercent < 100);
    assert.ok(report.estimatedLtvBRL > 0);
    assert.ok(report.topTenantSharePercent > 0);
  });

  it('builds a ranked daily priority playbook with executable Vega commands', () => {
    const report = buildDailyPriorityPlaybook(makeFixture());
    assert.ok(report.items.length > 0);
    assert.equal(report.items[0].rank, 1);
    assert.ok(report.items.every((i) => i.command.startsWith('/')));
    assert.ok(report.items.some((i) => i.command === '/aprovar-comissoes'));
  });
});
