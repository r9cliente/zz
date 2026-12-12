import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDeterministicExecutiveBriefing,
  computeFleetDiagnostics,
  createDefaultSuperAdminAiConfig,
  mergeProposedActionsWithExisting,
  shouldRequireApproval,
} from './superAdminAi';
import { generateLicenseKey, type PlanId, type TenantRecord } from './tenants';
import { computeMrrAnalytics, type CommissionRecord } from './billing';

function makeTenant(
  id: string,
  companyName: string,
  planId: PlanId,
  nicheId: TenantRecord['nicheId'],
  nowMs: number,
  expiresOffsetDays: number,
): TenantRecord {
  const nowIso = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + expiresOffsetDays * 24 * 60 * 60 * 1000).toISOString();
  return {
    id,
    slug: id,
    companyName,
    ownerName: 'Gestor Teste',
    ownerEmail: `${id}@empresa.com.br`,
    ownerPhone: '5511999990001',
    nicheId,
    planId,
    licenseKey: generateLicenseKey(id),
    licenseStatus: planId === 'trial' ? 'trial' : 'ativa',
    graceHours: 48,
    createdAt: nowIso,
    expiresAt,
    telemetry: {
      messagesText: 120,
      audiosProcessed: 10,
      imagesProcessed: 5,
      leadsTotal: 15,
      activeSessions: 1,
      aiRepliesCount: 110,
      avgLatencyMs: 420,
      uptimePercent: 99.8,
      lastHeartbeatAt: nowIso,
      agentVersion: '3.2.0',
    },
  };
}

describe('superAdminAi pure engine', () => {
  it('computes fleet health score, detects churn risks, upsell quota saturation, stability alerts, and pending commissions', () => {
    const nowMs = Date.parse('2026-12-11T12:00:00.000Z');
    const config = createDefaultSuperAdminAiConfig();

    const healthyTenant = makeTenant('t1', 'Clínica Sorriso Real', 'pro', 'clinica', nowMs, 25);
    healthyTenant.telemetry.messagesText = 12800; // 85% of 15,000 -> upsell candidate!
    healthyTenant.telemetry.activeSessions = 2;
    healthyTenant.telemetry.avgLatencyMs = 450;

    const expiringTenant = makeTenant('t2', 'Advocacia Mendes & Sócios', 'starter', 'advocacia', nowMs, 2);
    expiringTenant.telemetry.activeSessions = 0; // WhatsApp disconnected -> stability critical!
    expiringTenant.telemetry.avgLatencyMs = 1850; // High latency!

    const expiredTenant = makeTenant('t3', 'Imobiliária Atraso Ltda', 'starter', 'imobiliaria', nowMs, -5);
    expiredTenant.graceHours = 24;

    const commissions: CommissionRecord[] = [
      {
        id: 'comm_1',
        partnerId: 'part_1',
        partnerName: 'Agência Parceira Sul',
        referralCode: 'SUL20',
        transactionId: 'tx_1',
        tenantId: healthyTenant.id,
        companyName: healthyTenant.companyName,
        baseAmountBRL: 497,
        ratePercent: 20,
        commissionAmountBRL: 99.4,
        status: 'pendente',
        createdAt: new Date(nowMs).toISOString(),
      },
    ];

    const tenants = [healthyTenant, expiringTenant, expiredTenant];
    const mrrAnalytics = computeMrrAnalytics(tenants, [], commissions);

    const report = computeFleetDiagnostics({
      tenants,
      mrrAnalytics,
      billingTransactions: [],
      commissions,
      partners: [
        {
          id: 'part_1',
          name: 'Agência Parceira Sul',
          email: 'sul@parceiro.com.br',
          referralCode: 'SUL20',
          commissionRatePercent: 20,
          pixKey: 'sul@parceiro.com.br',
          status: 'ativo',
          createdAt: new Date(nowMs).toISOString(),
        },
      ],
      gateways: [],
      telemetryEvents: [],
      config,
      nowMs,
    });

    assert.ok(report.fleetHealthScore >= 10 && report.fleetHealthScore < 100);
    assert.ok(report.mrrAtRiskBRL >= 197);
    assert.ok(report.upsellPotentialBRL > 0);
    assert.equal(report.pendingCommissionsBRL, 99.4);

    const kinds = new Set(report.proposedActions.map((a) => a.executionKind));
    assert.ok(kinds.has('upgrade_plan'), 'Expected upsell upgrade action');
    assert.ok(kinds.has('extend_grace'), 'Expected churn prevention extend_grace action');
    assert.ok(kinds.has('send_heartbeat_check'), 'Expected stability watchdog action');
    assert.ok(kinds.has('suspend_tenant'), 'Expected compliance suspend_tenant action');
    assert.ok(kinds.has('approve_commission'), 'Expected commission approval action');

    // Commission under R$ 500 cap should be auto-executable in hybrid mode
    const commAction = report.proposedActions.find((a) => a.executionKind === 'approve_commission');
    assert.equal(commAction?.requiresApproval, false);

    // Compliance suspension should require approval in hybrid mode by default
    const suspendAction = report.proposedActions.find((a) => a.executionKind === 'suspend_tenant');
    assert.equal(suspendAction?.requiresApproval, true);

    const briefing = buildDeterministicExecutiveBriefing(report, mrrAnalytics, config);
    assert.ok(briefing.headline.length > 10);
    assert.ok(briefing.topPriorities.length >= 1);
    assert.ok(briefing.trustScorePercent >= 75 && briefing.trustScorePercent <= 99);
  });

  it('respects autonomy governance modes (supervisionado, hibrido, autonomo_total) and safety caps', () => {
    const config = createDefaultSuperAdminAiConfig();
    const commMandate = config.mandates.find((m) => m.id === 'auto_approve_commissions')!;
    const upsellMandate = config.mandates.find((m) => m.id === 'upsell_quota_detector')!;

    assert.equal(shouldRequireApproval('supervisionado', commMandate, 100, 500), true);
    assert.equal(shouldRequireApproval('hibrido', commMandate, 100, 500), false);
    assert.equal(shouldRequireApproval('hibrido', commMandate, 850, 500), true);
    assert.equal(shouldRequireApproval('hibrido', upsellMandate, 300, 500), true);
    assert.equal(shouldRequireApproval('autonomo_total', upsellMandate, 300, 500), false);
  });

  it('preserves dismissed actions and resolved history when merging new audit actions', () => {
    const nowIso = new Date().toISOString();
    const dismissed = {
      id: 'act_1',
      fingerprint: 'upsell:t1:enterprise',
      category: 'upsell' as const,
      severity: 'oportunidade' as const,
      title: 'Upgrade',
      rationale: 'Test',
      suggestedNextStep: 'Upgrade',
      impactBRL: 793,
      confidencePercent: 90,
      mandateId: 'upsell_quota_detector' as const,
      executionKind: 'upgrade_plan' as const,
      requiresApproval: true,
      status: 'dispensada' as const,
      createdAt: nowIso,
    };

    const freshSame = { ...dismissed, status: 'pendente' as const };
    const freshNew = {
      ...dismissed,
      id: 'act_2',
      fingerprint: 'commission:c9',
      status: 'pendente' as const,
    };

    const merged = mergeProposedActionsWithExisting([dismissed], [freshSame, freshNew]);
    assert.equal(merged.filter((a) => a.status === 'pendente').length, 1);
    assert.equal(merged[0].fingerprint, 'commission:c9');
    assert.equal(merged.filter((a) => a.status === 'dispensada').length, 1);
  });

  it('orchestrates Fleet OTA rollout: promotes validated Canary wave and pauses on rollback alert', async () => {
    const { createInitialStudioState } = await import('./superAdminStudio');
    const nowMs = Date.parse('2026-12-11T12:00:00.000Z');
    const config = createDefaultSuperAdminAiConfig();
    const tenant = makeTenant('t_ota', 'Empresa Escala', 'pro', 'consorcio', nowMs, 30);
    const mrrAnalytics = computeMrrAnalytics([tenant], [], []);

    // Case 1: Canary node is healthy on target SHA while stable nodes are pending -> propose promote_fleet_ota_stable
    const studioCanaryReady = createInitialStudioState();
    studioCanaryReady.fleetPolicy.waveStatus = 'canary_em_andamento';
    const reportPromote = computeFleetDiagnostics({
      tenants: [tenant],
      mrrAnalytics,
      billingTransactions: [],
      commissions: [],
      partners: [],
      gateways: [],
      telemetryEvents: [],
      vpsBlueprints: studioCanaryReady.vpsBlueprints,
      fleetPolicy: studioCanaryReady.fleetPolicy,
      config,
      nowMs,
    });
    const promoteAction = reportPromote.proposedActions.find(
      (a) => a.executionKind === 'promote_fleet_ota_stable',
    );
    assert.ok(promoteAction, 'Expected AI Employee to propose promoting validated Canary wave');
    assert.equal(promoteAction.mandateId, 'fleet_ota_rollout');
    assert.equal(promoteAction.requiresApproval, false);

    // Case 2: A VPS reports rollback_automatico -> propose critical pause_fleet_ota_rollback
    const studioRollback = createInitialStudioState();
    studioRollback.fleetPolicy.waveStatus = 'promovido_frota';
    studioRollback.vpsBlueprints[0].telemetry.otaStatus = 'rollback_automatico';
    const reportPause = computeFleetDiagnostics({
      tenants: [tenant],
      mrrAnalytics,
      billingTransactions: [],
      commissions: [],
      partners: [],
      gateways: [],
      telemetryEvents: [],
      vpsBlueprints: studioRollback.vpsBlueprints,
      fleetPolicy: studioRollback.fleetPolicy,
      config,
      nowMs,
    });
    const pauseAction = reportPause.proposedActions.find(
      (a) => a.executionKind === 'pause_fleet_ota_rollback',
    );
    assert.ok(pauseAction, 'Expected AI Employee to propose pausing fleet OTA on rollback alert');
    assert.equal(pauseAction.severity, 'critico');
  });
});

