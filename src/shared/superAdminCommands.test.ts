import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  executeVegaCommand,
  findTenantMatch,
  matchVegaAutocomplete,
  parseVegaCommand,
  resolveCommandForText,
  resolvePendingActionTarget,
  type VegaCommandContext,
  type VegaCommandEffects,
} from './superAdminCommands';
import { createDefaultSuperAdminAiConfig, computeFleetDiagnostics } from './superAdminAi';
import { computeMrrAnalytics, type CommissionRecord } from './billing';
import { generateLicenseKey, type TenantRecord } from './tenants';
import type { FleetUpdatePolicy } from './superAdminStudio';

function makeTenant(id: string, companyName: string, daysOffset: number): TenantRecord {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  return {
    id,
    slug: id,
    companyName,
    ownerName: 'Gestor',
    ownerEmail: `${id}@empresa.com`,
    ownerPhone: '11999990000',
    nicheId: 'delivery',
    planId: 'pro',
    licenseKey: generateLicenseKey(id),
    licenseStatus: 'ativa',
    graceHours: 48,
    createdAt: nowIso,
    expiresAt: new Date(now + daysOffset * 86400000).toISOString(),
    telemetry: {
      messagesText: 320,
      audiosProcessed: 40,
      imagesProcessed: 12,
      leadsTotal: 10,
      activeSessions: 1,
      aiRepliesCount: 400,
      avgLatencyMs: 650,
      uptimePercent: 99.4,
      lastHeartbeatAt: nowIso,
      agentVersion: 'v1.4.2',
    },
  };
}

function makeFixture(): {
  ctx: VegaCommandContext;
  effects: VegaCommandEffects;
  calls: string[];
} {
  const calls: string[] = [];
  const tenants = [
    makeTenant('t_alpha', 'Alpha Burger', 3),
    makeTenant('t_beta', 'Beta Studio', 25),
  ];
  const commissions: CommissionRecord[] = [
    {
      id: 'com_1',
      partnerId: 'p1',
      partnerName: 'Carlos Parceiro',
      referralCode: 'CARLOS',
      tenantId: 't_alpha',
      companyName: 'Alpha Burger',
      transactionId: 'tx_1',
      baseAmountBRL: 297,
      ratePercent: 20,
      commissionAmountBRL: 120,
      status: 'pendente',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'com_2',
      partnerId: 'p2',
      partnerName: 'Marina Vip',
      referralCode: 'MARINA',
      tenantId: 't_beta',
      companyName: 'Beta Studio',
      transactionId: 'tx_2',
      baseAmountBRL: 2997,
      ratePercent: 25,
      commissionAmountBRL: 900,
      status: 'pendente',
      createdAt: new Date().toISOString(),
    },
  ];
  const mrrAnalytics = computeMrrAnalytics(tenants, [], commissions);
  const config = createDefaultSuperAdminAiConfig();
  const fleetPolicy: FleetUpdatePolicy = {
    autoRolloutEnabled: true,
    canaryFirstEnabled: true,
    autoRollbackOnFailure: true,
    aiOrchestratedRollout: true,
    defaultMaintenanceWindow: 'imediato',
    targetCommitSha: 'abcdef1234567890',
    targetVersionTag: 'v1.4.2',
    targetBranch: 'main',
    releaseNotes: 'Atualização de estabilidade',
    urgentHotfix: false,
    waveStatus: 'ocioso',
  };
  const diagnostics = computeFleetDiagnostics({
    tenants,
    mrrAnalytics,
    billingTransactions: [],
    commissions,
    partners: [],
    gateways: [],
    telemetryEvents: [],
    vpsBlueprints: [],
    fleetPolicy,
    config,
  });
  config.actions = diagnostics.proposedActions;

  const ctx: VegaCommandContext = {
    config,
    diagnostics,
    mrrAnalytics,
    tenants,
    commissions,
    partners: [],
    telemetryEvents: [],
    activeGateways: ['asaas'],
    fleetPolicy,
    vpsBlueprints: [],
  };

  const effects: VegaCommandEffects = {
    runAudit: () => {
      calls.push('runAudit');
      return { diagnostics, headline: 'Auditoria concluída' };
    },
    runAutopilot: () => {
      calls.push('runAutopilot');
      return { executedCount: 2, skippedApprovalCount: 1, executedTitles: ['Ação A', 'Ação B'] };
    },
    executeAction: (id) => {
      calls.push(`executeAction:${id}`);
      return { ok: true, message: `Executada ${id}` };
    },
    dismissAction: (id) => {
      calls.push(`dismissAction:${id}`);
      return { ok: true, message: `Dispensada ${id}` };
    },
    approveCommission: (id) => {
      calls.push(`approveCommission:${id}`);
      return { ok: true, partnerName: 'Carlos Parceiro' };
    },
    renewTenant: (id, days) => {
      calls.push(`renewTenant:${id}:${days}`);
      return { ok: true, companyName: 'Alpha Burger' };
    },
    extendTenantGrace: (id, hours) => {
      calls.push(`extendTenantGrace:${id}:${hours}`);
      return { ok: true, companyName: 'Alpha Burger' };
    },
    suspendTenant: (id) => {
      calls.push(`suspendTenant:${id}`);
      return { ok: true, companyName: 'Alpha Burger' };
    },
    setAutonomyMode: (mode) => {
      calls.push(`setAutonomyMode:${mode}`);
      return { ok: true, mode };
    },
    triggerOta: (mode) => {
      calls.push(`triggerOta:${mode}`);
      return { ok: true, affectedNodes: 2, targetVersionTag: 'v1.4.2' };
    },
  };

  return { ctx, effects, calls };
}

describe('superAdminCommands deterministic engine', () => {
  it('parses slash commands, aliases, and quoted arguments', () => {
    const parsed = parseVegaCommand('/renovar "Alpha Burger" 45');
    assert.deepEqual(parsed?.command, '/renovar');
    assert.deepEqual(parsed?.args, ['Alpha Burger', '45']);

    const alias = parseVegaCommand('/piloto');
    assert.equal(alias?.command, '/autopilot');
  });

  it('resolves Portuguese natural prompts without requiring an AI model', () => {
    assert.equal(resolveCommandForText('mrr')?.command, '/mrr');
    assert.equal(
      resolveCommandForText('Quais tenants têm maior risco de churn esta semana e por quê?')?.command,
      '/churn',
    );
    assert.equal(
      resolveCommandForText('Onde está o maior potencial imediato de upsell de MRR?')?.command,
      '/upsell',
    );
    assert.equal(
      resolveCommandForText('Resumo executivo de comissões, latência e saúde da frota.')?.command,
      '/comissoes',
    );
    assert.equal(resolveCommandForText('rodar rotina delegada')?.command, '/autopilot');
    assert.equal(resolveCommandForText('pergunta completamente aberta')?.command, undefined);
  });

  it('filters autocomplete suggestions for slash prefixes', () => {
    const all = matchVegaAutocomplete('/');
    assert.ok(all.length >= 15);
    const filtered = matchVegaAutocomplete('/com');
    assert.ok(filtered.some((d) => d.command === '/comissoes'));
    assert.equal(matchVegaAutocomplete('mrr').length, 0);
  });

  it('matches tenants and numbered pending actions accurately', () => {
    const { ctx } = makeFixture();
    assert.equal(findTenantMatch(ctx.tenants, 'alpha').match?.id, 't_alpha');
    assert.equal(findTenantMatch(ctx.tenants, 't_beta').match?.id, 't_beta');
    assert.equal(resolvePendingActionTarget(ctx.config.actions, '1').match?.id, ctx.config.actions[0]?.id);
  });

  it('executes real mutating commands deterministically and respects commission cap', () => {
    const { ctx, effects, calls } = makeFixture();

    const mrrRes = executeVegaCommand(parseVegaCommand('/mrr')!, ctx, effects);
    assert.equal(mrrRes.ok, true);
    assert.equal(mrrRes.stateChanged, false);
    assert.equal(mrrRes.source, 'comando_local');

    const commRes = executeVegaCommand(parseVegaCommand('/aprovar-comissoes')!, ctx, effects);
    assert.equal(commRes.ok, true);
    assert.equal(commRes.stateChanged, true);
    assert.deepEqual(calls, ['approveCommission:com_1']); // com_2 (900) exceeds cap (500)

    const renewRes = executeVegaCommand(parseVegaCommand('/renovar "Alpha Burger" 60')!, ctx, effects);
    assert.equal(renewRes.ok, true);
    assert.ok(calls.includes('renewTenant:t_alpha:60'));

    const auditRes = executeVegaCommand(parseVegaCommand('/auditar')!, ctx, effects);
    assert.equal(auditRes.stateChanged, true);
    assert.ok(calls.includes('runAudit'));

    const modeRes = executeVegaCommand(parseVegaCommand('/modo supervisionado')!, ctx, effects);
    assert.equal(modeRes.ok, true);
    assert.ok(calls.includes('setAutonomyMode:supervisionado'));

    const otaRes = executeVegaCommand(parseVegaCommand('/ota canary')!, ctx, effects);
    assert.equal(otaRes.ok, true);
    assert.ok(calls.includes('triggerOta:canary_first'));
  });

  it('executes all 7 zero-AI intelligence engine commands cleanly', () => {
    const { ctx, effects } = makeFixture();
    const commands = [
      '/previsao',
      '/anomalias',
      '/nichos',
      '/roi-parceiros',
      '/simular 10 30 5',
      '/unit-economics',
      '/playbook',
    ];
    for (const cmd of commands) {
      const parsed = parseVegaCommand(cmd);
      assert.ok(parsed, `should parse ${cmd}`);
      const res = executeVegaCommand(parsed, ctx, effects);
      assert.equal(res.ok, true, `should succeed for ${cmd}`);
      assert.equal(res.source, 'comando_local');
      assert.equal(res.stateChanged, false);
    }

    assert.equal(resolveCommandForText('qual a previsao de 90 dias')?.command, '/previsao');
    assert.equal(resolveCommandForText('detectar anomalia na frota')?.command, '/anomalias');
    assert.equal(resolveCommandForText('unit economics e ltv')?.command, '/unit-economics');
    assert.equal(resolveCommandForText('o que fazer hoje')?.command, '/playbook');
  });
});
