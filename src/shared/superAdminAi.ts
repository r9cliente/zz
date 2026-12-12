import {
  calculateQuotaUsagePercent,
  evaluateLicenseStatus,
  PLAN_SPECS,
  type PlanId,
  type TelemetryEvent,
  type TenantRecord,
} from './tenants.js';
import type {
  BillingTransactionRecord,
  CommissionRecord,
  GatewayConfigPublic,
  MrrAnalyticsSummary,
  PartnerAffiliateRecord,
} from './billing.js';
import type { FleetUpdatePolicy, VpsBlueprintRecord } from './superAdminStudio.js';
import { formatBRL } from './consortium.js';

export type SuperAdminAutonomyMode = 'supervisionado' | 'hibrido' | 'autonomo_total';

export type SuperAdminMandateId =
  | 'auto_grace_vip'
  | 'auto_approve_commissions'
  | 'upsell_quota_detector'
  | 'health_heartbeat_watchdog'
  | 'trial_conversion_coach'
  | 'compliance_suspend_expired'
  | 'fleet_ota_rollout';

export type SuperAdminActionCategory =
  | 'churn_prevention'
  | 'upsell'
  | 'commission'
  | 'stability'
  | 'compliance';

export type SuperAdminActionSeverity = 'critico' | 'atencao' | 'oportunidade';

export type SuperAdminActionExecutionKind =
  | 'extend_grace'
  | 'renew_30d'
  | 'suspend_tenant'
  | 'upgrade_plan'
  | 'approve_commission'
  | 'send_heartbeat_check'
  | 'rescan_knowledge'
  | 'dispatch_fleet_ota_canary'
  | 'promote_fleet_ota_stable'
  | 'pause_fleet_ota_rollback';

export interface SuperAdminMandate {
  id: SuperAdminMandateId;
  title: string;
  description: string;
  category: SuperAdminActionCategory;
  enabled: boolean;
  autoExecuteInHybrid: boolean;
  thresholdLabel: string;
  thresholdValue: number;
  executionsCount: number;
  lastTriggeredAt?: string;
}

export interface SuperAdminAiAction {
  id: string;
  fingerprint: string;
  category: SuperAdminActionCategory;
  severity: SuperAdminActionSeverity;
  title: string;
  rationale: string;
  suggestedNextStep: string;
  impactBRL: number;
  confidencePercent: number;
  tenantId?: string;
  tenantName?: string;
  commissionId?: string;
  targetPlanId?: PlanId;
  mandateId: SuperAdminMandateId;
  executionKind: SuperAdminActionExecutionKind;
  requiresApproval: boolean;
  status: 'pendente' | 'executada' | 'dispensada';
  createdAt: string;
  resolvedAt?: string;
  executedBy?: 'ia_autonoma' | 'super_admin';
  executionResultNote?: string;
}

export interface SuperAdminAuditLogEntry {
  id: string;
  timestamp: string;
  actor: 'ia_autonoma' | 'super_admin';
  actionTitle: string;
  category: SuperAdminActionCategory;
  targetName: string;
  outcome: 'sucesso' | 'dispensado' | 'alerta';
  details: string;
  impactBRL?: number;
}

export interface SuperAdminBriefing {
  generatedAt: string;
  source: 'gemini' | 'analise_estruturada';
  headline: string;
  executiveSummary: string;
  topPriorities: string[];
  trustScorePercent: number;
  fleetHealthScore: number;
}

export interface SuperAdminAiConfig {
  employeeName: string;
  employeeTitle: string;
  autonomyMode: SuperAdminAutonomyMode;
  maxAutoApproveCommissionBRL: number;
  quotaUpsellThresholdPercent: number;
  expiringSoonDays: number;
  maxLatencyAlertMs: number;
  executiveInstructions: string;
  mandates: SuperAdminMandate[];
  lastAuditAt?: string;
  lastAutopilotAt?: string;
  actions: SuperAdminAiAction[];
  auditLog: SuperAdminAuditLogEntry[];
  latestBriefing: SuperAdminBriefing | null;
}

export interface TenantHealthInsight {
  tenantId: string;
  companyName: string;
  planId: PlanId;
  effectiveStatus: string;
  daysRemaining: number;
  quotaPercent: number;
  healthScore: number;
  riskLevel: 'saudavel' | 'atencao' | 'critico';
  flags: string[];
}

export interface FleetDiagnosticsReport {
  fleetHealthScore: number;
  mrrAtRiskBRL: number;
  upsellPotentialBRL: number;
  pendingCommissionsBRL: number;
  criticalCount: number;
  warningCount: number;
  opportunityCount: number;
  tenantInsights: TenantHealthInsight[];
  proposedActions: SuperAdminAiAction[];
}

export function createDefaultSuperAdminMandates(): SuperAdminMandate[] {
  return [
    {
      id: 'auto_grace_vip',
      title: 'Proteção Anti-Churn (Carência Inteligente)',
      description:
        'Detecta assinaturas pagas vencendo em poucos dias ou em carência, estendendo proteção de 48h e sinalizando renovação preventiva.',
      category: 'churn_prevention',
      enabled: true,
      autoExecuteInHybrid: true,
      thresholdLabel: 'Dias antes do vencimento',
      thresholdValue: 5,
      executionsCount: 0,
    },
    {
      id: 'auto_approve_commissions',
      title: 'Aprovação Automática de Comissões',
      description:
        'Aprova automaticamente comissões pendentes de parceiros ativos dentro do teto de confiança configurado.',
      category: 'commission',
      enabled: true,
      autoExecuteInHybrid: true,
      thresholdLabel: 'Teto automático (R$)',
      thresholdValue: 500,
      executionsCount: 0,
    },
    {
      id: 'upsell_quota_detector',
      title: 'Radar de Upsell por Saturação de Cota',
      description:
        'Identifica tenants Starter e Pro acima da cota mensal de mensagens IA prontos para upgrade de plano.',
      category: 'upsell',
      enabled: true,
      autoExecuteInHybrid: false,
      thresholdLabel: 'Uso mínimo da cota (%)',
      thresholdValue: 75,
      executionsCount: 0,
    },
    {
      id: 'health_heartbeat_watchdog',
      title: 'Guardião de Estabilidade, Sessões & Latência',
      description:
        'Monitora sessões WhatsApp desconectadas, heartbeats atrasados e picos de latência IA para intervenção imediata.',
      category: 'stability',
      enabled: true,
      autoExecuteInHybrid: true,
      thresholdLabel: 'Latência máxima (ms)',
      thresholdValue: 1200,
      executionsCount: 0,
    },
    {
      id: 'trial_conversion_coach',
      title: 'Conversão de Trials Engajados',
      description:
        'Sinaliza empresas em Trial com alto volume de atendimento próximas do fim para conversão em plano Starter/Pro.',
      category: 'upsell',
      enabled: true,
      autoExecuteInHybrid: false,
      thresholdLabel: 'Mín. mensagens no trial',
      thresholdValue: 20,
      executionsCount: 0,
    },
    {
      id: 'compliance_suspend_expired',
      title: 'Bloqueio de Inadimplência Expirada',
      description:
        'Suspende licenças expiradas fora do período de carência para proteger margem de infraestrutura e APIs.',
      category: 'compliance',
      enabled: true,
      autoExecuteInHybrid: false,
      thresholdLabel: 'Dias após expiração',
      thresholdValue: 2,
      executionsCount: 0,
    },
    {
      id: 'fleet_ota_rollout',
      title: 'Auto-Update OTA da Frota VPS (Canary → Produção)',
      description:
        'Distribui correções e novas versões para todas as VPS de tenants e afiliados em ondas automáticas, validando Canary antes de promover e pausando em caso de rollback.',
      category: 'stability',
      enabled: true,
      autoExecuteInHybrid: true,
      thresholdLabel: 'Falhas Canary p/ pausar',
      thresholdValue: 1,
      executionsCount: 0,
    },
  ];
}

export function createDefaultSuperAdminAiConfig(): SuperAdminAiConfig {
  return {
    employeeName: 'Vega',
    employeeTitle: 'Diretora de Operações IA (Super Admin)',
    autonomyMode: 'hibrido',
    maxAutoApproveCommissionBRL: 500,
    quotaUpsellThresholdPercent: 75,
    expiringSoonDays: 5,
    maxLatencyAlertMs: 1200,
    executiveInstructions:
      'Priorize proteção de MRR, estabilidade das sessões WhatsApp e oportunidades de upgrade sem interromper clientes pagantes em dia.',
    mandates: createDefaultSuperAdminMandates(),
    actions: [],
    auditLog: [],
    latestBriefing: null,
  };
}

export function getNextUpgradePlan(current: PlanId): PlanId | null {
  if (current === 'trial') return 'starter';
  if (current === 'starter') return 'pro';
  if (current === 'pro') return 'enterprise';
  return null;
}

export function shouldRequireApproval(
  mode: SuperAdminAutonomyMode,
  mandate: SuperAdminMandate,
  impactBRL: number,
  maxAutoApproveCommissionBRL: number,
): boolean {
  if (mode === 'supervisionado') return true;
  if (mode === 'autonomo_total') return false;
  // Hybrid mode: respect mandate autoExecuteInHybrid and commission safety cap
  if (!mandate.autoExecuteInHybrid) return true;
  if (mandate.id === 'auto_approve_commissions' && impactBRL > maxAutoApproveCommissionBRL) {
    return true;
  }
  return false;
}

export interface DiagnosticsInput {
  tenants: TenantRecord[];
  mrrAnalytics: MrrAnalyticsSummary;
  billingTransactions: BillingTransactionRecord[];
  commissions: CommissionRecord[];
  partners: PartnerAffiliateRecord[];
  gateways: GatewayConfigPublic[];
  telemetryEvents: TelemetryEvent[];
  vpsBlueprints?: VpsBlueprintRecord[];
  fleetPolicy?: FleetUpdatePolicy;
  config: SuperAdminAiConfig;
  nowMs?: number;
}

export function computeFleetDiagnostics(input: DiagnosticsInput): FleetDiagnosticsReport {
  const nowMs = input.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const mandateById = new Map<SuperAdminMandateId, SuperAdminMandate>();
  for (const m of input.config.mandates) {
    mandateById.set(m.id, m);
  }

  const partnerMap = new Map<string, PartnerAffiliateRecord>();
  for (const p of input.partners) {
    partnerMap.set(p.id, p);
  }

  const proposedActions: SuperAdminAiAction[] = [];
  const tenantInsights: TenantHealthInsight[] = [];

  let mrrAtRiskBRL = 0;
  let upsellPotentialBRL = 0;
  let totalHealthAccumulator = 0;

  for (const tenant of input.tenants) {
    const evalRes = evaluateLicenseStatus(tenant, new Date(nowMs));
    const quotaPercent = calculateQuotaUsagePercent(
      tenant.telemetry.messagesText,
      PLAN_SPECS[tenant.planId].monthlyMessagesLimit,
    );
    const planPrice = PLAN_SPECS[tenant.planId].monthlyPriceBRL;
    const flags: string[] = [];
    let score = 100;

    const lastHbMs = Date.parse(tenant.telemetry.lastHeartbeatAt);
    const hoursSinceHb = Number.isNaN(lastHbMs) ? 999 : (nowMs - lastHbMs) / (1000 * 60 * 60);

    // 1. Expired / Suspended compliance check
    if (evalRes.effectiveStatus === 'expirada' || !evalRes.allowed) {
      score -= 45;
      flags.push(`Licença ${evalRes.effectiveStatus}`);
      if (planPrice > 0) mrrAtRiskBRL += planPrice;

      const complianceMandate = mandateById.get('compliance_suspend_expired');
      if (
        complianceMandate?.enabled &&
        evalRes.effectiveStatus === 'expirada' &&
        tenant.licenseStatus !== 'suspensa'
      ) {
        const fingerprint = `suspend:${tenant.id}:${evalRes.effectiveStatus}`;
        proposedActions.push({
          id: `act_${fingerprint.replace(/[^a-z0-9]/gi, '_')}`,
          fingerprint,
          category: 'compliance',
          severity: 'critico',
          title: `Suspender licença expirada — ${tenant.companyName}`,
          rationale: `${tenant.companyName} está com a licença expirada (${evalRes.reason}). Suspender impede consumo extra de API até regularização.`,
          suggestedNextStep: 'Suspender licença e disparar link de renovação imediata.',
          impactBRL: planPrice,
          confidencePercent: 97,
          tenantId: tenant.id,
          tenantName: tenant.companyName,
          mandateId: complianceMandate.id,
          executionKind: 'suspend_tenant',
          requiresApproval: shouldRequireApproval(
            input.config.autonomyMode,
            complianceMandate,
            planPrice,
            input.config.maxAutoApproveCommissionBRL,
          ),
          status: 'pendente',
          createdAt: nowIso,
        });
      }
    }

    // 2. Grace period or Expiring soon anti-churn check
    const graceMandate = mandateById.get('auto_grace_vip');
    const expiringThreshold = graceMandate?.thresholdValue ?? input.config.expiringSoonDays;
    if (
      evalRes.effectiveStatus === 'carencia' ||
      (evalRes.effectiveStatus === 'ativa' && evalRes.daysRemaining <= expiringThreshold)
    ) {
      score -= evalRes.effectiveStatus === 'carencia' ? 28 : 14;
      flags.push(
        evalRes.effectiveStatus === 'carencia'
          ? 'Em carência de pagamento'
          : `Vence em ${evalRes.daysRemaining}d`,
      );
      if (planPrice > 0) mrrAtRiskBRL += planPrice;

      if (graceMandate?.enabled) {
        const fingerprint = `grace:${tenant.id}:${evalRes.effectiveStatus}`;
        proposedActions.push({
          id: `act_${fingerprint.replace(/[^a-z0-9]/gi, '_')}`,
          fingerprint,
          category: 'churn_prevention',
          severity: evalRes.effectiveStatus === 'carencia' ? 'critico' : 'atencao',
          title: `Proteger MRR de ${tenant.companyName} (${formatBRL(planPrice)}/mês)`,
          rationale:
            evalRes.effectiveStatus === 'carencia'
              ? `${tenant.companyName} entrou em carência. Estender carência inteligente de 48h evita interrupção abrupta do atendimento enquanto o pagamento compensa.`
              : `Assinatura de ${tenant.companyName} vence em ${evalRes.daysRemaining} dia(s). Aplicar proteção preventiva de carência e sinalizar renovação.`,
          suggestedNextStep: 'Estender carência segura (+48h) e registrar alerta preventivo.',
          impactBRL: planPrice,
          confidencePercent: 94,
          tenantId: tenant.id,
          tenantName: tenant.companyName,
          mandateId: graceMandate.id,
          executionKind: 'extend_grace',
          requiresApproval: shouldRequireApproval(
            input.config.autonomyMode,
            graceMandate,
            planPrice,
            input.config.maxAutoApproveCommissionBRL,
          ),
          status: 'pendente',
          createdAt: nowIso,
        });
      }
    }

    // 3. Quota saturation upsell check
    const upsellMandate = mandateById.get('upsell_quota_detector');
    const upsellThreshold = upsellMandate?.thresholdValue ?? input.config.quotaUpsellThresholdPercent;
    const nextPlan = getNextUpgradePlan(tenant.planId);
    if (
      tenant.planId !== 'trial' &&
      nextPlan &&
      quotaPercent >= upsellThreshold &&
      evalRes.allowed
    ) {
      const deltaMrr =
        PLAN_SPECS[nextPlan].monthlyPriceBRL - PLAN_SPECS[tenant.planId].monthlyPriceBRL;
      upsellPotentialBRL += Math.max(0, deltaMrr);
      flags.push(`Cota em ${quotaPercent}% (pronto p/ ${PLAN_SPECS[nextPlan].name})`);

      if (upsellMandate?.enabled) {
        const fingerprint = `upsell:${tenant.id}:${nextPlan}`;
        proposedActions.push({
          id: `act_${fingerprint.replace(/[^a-z0-9]/gi, '_')}`,
          fingerprint,
          category: 'upsell',
          severity: 'oportunidade',
          title: `Upgrade sugerido: ${tenant.companyName} → ${PLAN_SPECS[nextPlan].name}`,
          rationale: `${tenant.companyName} já utilizou ${quotaPercent}% da cota mensal no plano ${PLAN_SPECS[tenant.planId].name}. Migrar para ${PLAN_SPECS[nextPlan].name} adiciona ${formatBRL(deltaMrr)}/mês no MRR.`,
          suggestedNextStep: `Promover plano para ${PLAN_SPECS[nextPlan].name} (+${formatBRL(deltaMrr)}/mês).`,
          impactBRL: Math.max(0, deltaMrr),
          confidencePercent: 91,
          tenantId: tenant.id,
          tenantName: tenant.companyName,
          targetPlanId: nextPlan,
          mandateId: upsellMandate.id,
          executionKind: 'upgrade_plan',
          requiresApproval: shouldRequireApproval(
            input.config.autonomyMode,
            upsellMandate,
            deltaMrr,
            input.config.maxAutoApproveCommissionBRL,
          ),
          status: 'pendente',
          createdAt: nowIso,
        });
      }
    }

    // 4. Engaged trial conversion check
    const trialMandate = mandateById.get('trial_conversion_coach');
    const minTrialMsgs = trialMandate?.thresholdValue ?? 20;
    if (
      tenant.planId === 'trial' &&
      evalRes.allowed &&
      (tenant.telemetry.messagesText >= minTrialMsgs || tenant.telemetry.leadsTotal >= 5)
    ) {
      const targetTrialPlan: PlanId = 'pro';
      const expectedMrr = PLAN_SPECS[targetTrialPlan].monthlyPriceBRL;
      upsellPotentialBRL += expectedMrr;
      flags.push(`Trial quente (${tenant.telemetry.messagesText} msgs)`);

      if (trialMandate?.enabled) {
        const fingerprint = `trial_convert:${tenant.id}`;
        proposedActions.push({
          id: `act_${fingerprint.replace(/[^a-z0-9]/gi, '_')}`,
          fingerprint,
          category: 'upsell',
          severity: 'oportunidade',
          title: `Converter Trial quente — ${tenant.companyName}`,
          rationale: `${tenant.companyName} já processou ${tenant.telemetry.messagesText} mensagens e ${tenant.telemetry.leadsTotal} leads no trial (${evalRes.daysRemaining}d restantes). Alta propensão para ativar o plano Pro.`,
          suggestedNextStep: `Ativar assinatura Pro (${formatBRL(expectedMrr)}/mês) com 30 dias.`,
          impactBRL: expectedMrr,
          confidencePercent: 88,
          tenantId: tenant.id,
          tenantName: tenant.companyName,
          targetPlanId: targetTrialPlan,
          mandateId: trialMandate.id,
          executionKind: 'upgrade_plan',
          requiresApproval: shouldRequireApproval(
            input.config.autonomyMode,
            trialMandate,
            expectedMrr,
            input.config.maxAutoApproveCommissionBRL,
          ),
          status: 'pendente',
          createdAt: nowIso,
        });
      }
    }

    // 5. Stability: WhatsApp session offline, stale heartbeat, or latency spike
    const watchdogMandate = mandateById.get('health_heartbeat_watchdog');
    const maxLatency = watchdogMandate?.thresholdValue ?? input.config.maxLatencyAlertMs;
    const isSessionOffline = evalRes.allowed && tenant.telemetry.activeSessions === 0;
    const isHighLatency = tenant.telemetry.avgLatencyMs > maxLatency;
    const isStaleHb = evalRes.allowed && hoursSinceHb > 24;

    if (isSessionOffline || isHighLatency || isStaleHb) {
      if (isSessionOffline) {
        score -= 22;
        flags.push('WhatsApp desconectado');
      }
      if (isHighLatency) {
        score -= 15;
        flags.push(`Latência ${tenant.telemetry.avgLatencyMs} ms`);
      }
      if (isStaleHb) {
        score -= 15;
        flags.push('Heartbeat atrasado (>24h)');
      }

      if (watchdogMandate?.enabled) {
        const fingerprint = `watchdog:${tenant.id}:${isSessionOffline ? 'off' : isHighLatency ? 'lat' : 'hb'}`;
        proposedActions.push({
          id: `act_${fingerprint.replace(/[^a-z0-9]/gi, '_')}`,
          fingerprint,
          category: 'stability',
          severity: isSessionOffline ? 'critico' : 'atencao',
          title: `Diagnóstico de estabilidade — ${tenant.companyName}`,
          rationale: isSessionOffline
            ? `${tenant.companyName} está com licença ativa mas 0 sessões WhatsApp online. Executar verificação imediata de heartbeat e reconexão.`
            : isHighLatency
              ? `Latência IA de ${tenant.companyName} atingiu ${tenant.telemetry.avgLatencyMs} ms (acima do teto de ${maxLatency} ms).`
              : `${tenant.companyName} não envia heartbeat há mais de 24h.`,
          suggestedNextStep: 'Executar pulso de diagnóstico & telemetria no agente.',
          impactBRL: planPrice,
          confidencePercent: 93,
          tenantId: tenant.id,
          tenantName: tenant.companyName,
          mandateId: watchdogMandate.id,
          executionKind: 'send_heartbeat_check',
          requiresApproval: shouldRequireApproval(
            input.config.autonomyMode,
            watchdogMandate,
            0,
            input.config.maxAutoApproveCommissionBRL,
          ),
          status: 'pendente',
          createdAt: nowIso,
        });
      }
    }

    const clampedScore = Math.max(10, Math.min(100, Math.round(score)));
    totalHealthAccumulator += clampedScore;

    tenantInsights.push({
      tenantId: tenant.id,
      companyName: tenant.companyName,
      planId: tenant.planId,
      effectiveStatus: evalRes.effectiveStatus,
      daysRemaining: evalRes.daysRemaining,
      quotaPercent,
      healthScore: clampedScore,
      riskLevel: clampedScore >= 80 ? 'saudavel' : clampedScore >= 55 ? 'atencao' : 'critico',
      flags,
    });
  }

  // 6. Pending partner commissions check
  let pendingCommissionsBRL = 0;
  const commissionMandate = mandateById.get('auto_approve_commissions');
  for (const comm of input.commissions) {
    if (comm.status !== 'pendente') continue;
    pendingCommissionsBRL += comm.commissionAmountBRL;
    const partner = partnerMap.get(comm.partnerId);
    const partnerIsActive = !partner || partner.status === 'ativo';

    if (commissionMandate?.enabled && partnerIsActive) {
      const fingerprint = `commission:${comm.id}`;
      const withinCap =
        comm.commissionAmountBRL <=
        (commissionMandate.thresholdValue || input.config.maxAutoApproveCommissionBRL);
      proposedActions.push({
        id: `act_${fingerprint.replace(/[^a-z0-9]/gi, '_')}`,
        fingerprint,
        category: 'commission',
        severity: withinCap ? 'oportunidade' : 'atencao',
        title: `Aprovar comissão de ${comm.partnerName} (${formatBRL(comm.commissionAmountBRL)})`,
        rationale: withinCap
          ? `Comissão referente à venda de ${comm.companyName} está dentro do teto de confiança (${formatBRL(commissionMandate.thresholdValue || input.config.maxAutoApproveCommissionBRL)}) para parceiro ativo.`
          : `Comissão de ${comm.partnerName} (${formatBRL(comm.commissionAmountBRL)}) supera o teto automático e aguarda conferência executiva.`,
        suggestedNextStep: 'Aprovar comissão para liberação no próximo repasse PIX.',
        impactBRL: comm.commissionAmountBRL,
        confidencePercent: withinCap ? 98 : 85,
        tenantName: comm.companyName,
        commissionId: comm.id,
        mandateId: commissionMandate.id,
        executionKind: 'approve_commission',
        requiresApproval: shouldRequireApproval(
          input.config.autonomyMode,
          commissionMandate,
          comm.commissionAmountBRL,
          commissionMandate.thresholdValue || input.config.maxAutoApproveCommissionBRL,
        ),
        status: 'pendente',
        createdAt: nowIso,
      });
    }
  }

  // 7. VPS Fleet OTA Auto-Update Orchestration (Canary -> Stable + Auto-Rollback Guard)
  const otaMandate = mandateById.get('fleet_ota_rollout');
  if (
    otaMandate?.enabled &&
    input.fleetPolicy &&
    Array.isArray(input.vpsBlueprints) &&
    input.vpsBlueprints.length > 0
  ) {
    const policy = input.fleetPolicy;
    const targetShort = (policy.targetCommitSha || '').slice(0, 7).toLowerCase();
    const rollbackNodes = input.vpsBlueprints.filter(
      (n) => n.telemetry.otaStatus === 'rollback_automatico' || n.telemetry.otaStatus === 'erro',
    );
    const maxAllowedFailures = Math.max(1, otaMandate.thresholdValue || 1);

    if (rollbackNodes.length >= maxAllowedFailures && policy.waveStatus !== 'pausado_erro') {
      const fingerprint = `fleet_ota_pause:${targetShort}:${rollbackNodes.length}`;
      proposedActions.push({
        id: `act_${fingerprint.replace(/[^a-z0-9]/gi, '_')}`,
        fingerprint,
        category: 'stability',
        severity: 'critico',
        title: `Pausar rollout OTA ${policy.targetVersionTag} (${rollbackNodes.length} VPS em rollback)`,
        rationale: `${rollbackNodes.map((n) => n.name).join(', ')} reverteu automaticamente após falha no healthcheck. Pausar a onda impede propagação para o restante dos tenants.`,
        suggestedNextStep: 'Pausar distribuição OTA e inspecionar log do commit.',
        impactBRL: 0,
        confidencePercent: 99,
        tenantName: 'Frota VPS Global',
        mandateId: otaMandate.id,
        executionKind: 'pause_fleet_ota_rollback',
        requiresApproval: shouldRequireApproval(
          input.config.autonomyMode,
          otaMandate,
          0,
          input.config.maxAutoApproveCommissionBRL,
        ),
        status: 'pendente',
        createdAt: nowIso,
      });
    } else if (policy.autoRolloutEnabled && policy.aiOrchestratedRollout && targetShort) {
      const canaryNodes = input.vpsBlueprints.filter(
        (n) => n.updateChannel === 'canary' && n.autoUpdateEnabled,
      );
      const stableNodes = input.vpsBlueprints.filter(
        (n) => n.updateChannel === 'estavel' && n.autoUpdateEnabled,
      );
      const outdatedCanary = canaryNodes.filter(
        (n) => (n.telemetry.runningCommitSha || '').slice(0, 7).toLowerCase() !== targetShort,
      );
      const outdatedStable = stableNodes.filter(
        (n) => (n.telemetry.runningCommitSha || '').slice(0, 7).toLowerCase() !== targetShort,
      );

      if (
        policy.waveStatus === 'canary_em_andamento' &&
        outdatedCanary.length === 0 &&
        outdatedStable.length > 0 &&
        rollbackNodes.length === 0
      ) {
        const fingerprint = `fleet_ota_promote:${targetShort}`;
        proposedActions.push({
          id: `act_${fingerprint.replace(/[^a-z0-9]/gi, '_')}`,
          fingerprint,
          category: 'stability',
          severity: 'oportunidade',
          title: `Promover OTA ${policy.targetVersionTag} para ${outdatedStable.length} VPS Estáveis`,
          rationale: `Todos os nós Canary validaram o commit ${targetShort} com saúde 100%. Pronto para liberar atualização automática para toda a frota de tenants e afiliados.`,
          suggestedNextStep: `Promover onda Estável (${outdatedStable.length} servidor(es) atualizados sem intervenção manual).`,
          impactBRL: 0,
          confidencePercent: 96,
          tenantName: 'Frota VPS Estável',
          mandateId: otaMandate.id,
          executionKind: 'promote_fleet_ota_stable',
          requiresApproval: shouldRequireApproval(
            input.config.autonomyMode,
            otaMandate,
            0,
            input.config.maxAutoApproveCommissionBRL,
          ),
          status: 'pendente',
          createdAt: nowIso,
        });
      } else if (
        (outdatedCanary.length > 0 || outdatedStable.length > 0) &&
        (policy.waveStatus === 'ocioso' || policy.waveStatus === 'promovido_frota')
      ) {
        const totalOutdated = outdatedCanary.length + outdatedStable.length;
        const fingerprint = `fleet_ota_sync:${targetShort}:${totalOutdated}`;
        proposedActions.push({
          id: `act_${fingerprint.replace(/[^a-z0-9]/gi, '_')}`,
          fingerprint,
          category: 'stability',
          severity: 'oportunidade',
          title: `Sincronizar ${totalOutdated} VPS desatualizada(s) para ${policy.targetVersionTag}`,
          rationale: `${totalOutdated} servidor(es) VPS da frota ainda rodam versão anterior ao commit ${targetShort}. Disparar sincronização OTA em onda automática mantém todos os clientes atualizados.`,
          suggestedNextStep: 'Acionar agente OTA Pull nas VPS desatualizadas com rollback automático ativo.',
          impactBRL: 0,
          confidencePercent: 95,
          tenantName: 'Frota VPS Global',
          mandateId: otaMandate.id,
          executionKind: 'dispatch_fleet_ota_canary',
          requiresApproval: shouldRequireApproval(
            input.config.autonomyMode,
            otaMandate,
            0,
            input.config.maxAutoApproveCommissionBRL,
          ),
          status: 'pendente',
          createdAt: nowIso,
        });
      }
    }
  }

  // Sort proposed actions: critico -> atencao -> oportunidade, then by impactBRL desc
  const severityRank: Record<SuperAdminActionSeverity, number> = {
    critico: 0,
    atencao: 1,
    oportunidade: 2,
  };
  proposedActions.sort((a, b) => {
    const sevDiff = severityRank[a.severity] - severityRank[b.severity];
    if (sevDiff !== 0) return sevDiff;
    return b.impactBRL - a.impactBRL;
  });

  // Sort tenant insights: lowest health score first (so problems surface immediately)
  tenantInsights.sort((a, b) => a.healthScore - b.healthScore);

  const fleetHealthScore =
    input.tenants.length > 0 ? Math.round(totalHealthAccumulator / input.tenants.length) : 100;

  return {
    fleetHealthScore,
    mrrAtRiskBRL,
    upsellPotentialBRL,
    pendingCommissionsBRL,
    criticalCount: proposedActions.filter((a) => a.severity === 'critico').length,
    warningCount: proposedActions.filter((a) => a.severity === 'atencao').length,
    opportunityCount: proposedActions.filter((a) => a.severity === 'oportunidade').length,
    tenantInsights,
    proposedActions,
  };
}

export function mergeProposedActionsWithExisting(
  existingActions: SuperAdminAiAction[],
  freshActions: SuperAdminAiAction[],
): SuperAdminAiAction[] {
  const resolvedByFingerprint = new Map<string, SuperAdminAiAction>();
  for (const act of existingActions) {
    if (act.status !== 'pendente') {
      resolvedByFingerprint.set(act.fingerprint, act);
    }
  }

  const mergedPending: SuperAdminAiAction[] = [];
  for (const fresh of freshActions) {
    // Keep already dismissed actions from reappearing immediately unless fresh re-audit needed
    const previouslyResolved = resolvedByFingerprint.get(fresh.fingerprint);
    if (previouslyResolved && previouslyResolved.status === 'dispensada') {
      continue;
    }
    mergedPending.push(fresh);
  }

  const recentResolved = existingActions
    .filter((a) => a.status !== 'pendente')
    .slice(0, 25);

  return [...mergedPending, ...recentResolved];
}

export function buildDeterministicExecutiveBriefing(
  report: FleetDiagnosticsReport,
  mrrAnalytics: MrrAnalyticsSummary,
  config: SuperAdminAiConfig,
): SuperAdminBriefing {
  const autoReadyCount = report.proposedActions.filter((a) => !a.requiresApproval).length;
  const approvalCount = report.proposedActions.filter((a) => a.requiresApproval).length;

  const headline =
    report.criticalCount > 0
      ? `${report.criticalCount} alerta(s) crítico(s) detectado(s) — ${formatBRL(report.mrrAtRiskBRL)} de MRR sob proteção ativa`
      : report.opportunityCount > 0
        ? `Frota saudável (${report.fleetHealthScore}/100) com ${formatBRL(report.upsellPotentialBRL)}/mês em oportunidades de expansão`
        : `Operação 100% sob controle — Saúde da frota em ${report.fleetHealthScore}/100`;

  const executiveSummary = [
    `MRR atual consolidado em ${formatBRL(mrrAnalytics.mrrBrutoBRL)} (${mrrAnalytics.payingTenantsCount} pagantes ativos).`,
    report.mrrAtRiskBRL > 0
      ? `Identifiquei ${formatBRL(report.mrrAtRiskBRL)} em risco de churn/vencimento e preparei ações imediatas de contenção.`
      : 'Nenhum risco imediato de churn ou inadimplência crítica na base ativa.',
    report.upsellPotentialBRL > 0
      ? `Mapeadas oportunidades de upgrade/conversão de até +${formatBRL(report.upsellPotentialBRL)}/mês.`
      : '',
    `No modo "${config.autonomyMode}", ${autoReadyCount} ação(ões) podem ser executadas automaticamente pelo seu Funcionário de IA e ${approvalCount} aguardam sua aprovação em 1 clique.`,
  ]
    .filter(Boolean)
    .join(' ');

  const topPriorities = report.proposedActions
    .slice(0, 3)
    .map((a) => `${a.title} — ${a.suggestedNextStep}`);

  if (topPriorities.length === 0) {
    topPriorities.push(
      'Nenhuma pendência crítica no momento. Continue monitorando novas assinaturas e upgrades.',
    );
  }

  const enabledMandatesCount = config.mandates.filter((m) => m.enabled).length;
  const trustScorePercent = Math.min(
    99,
    Math.round(76 + enabledMandatesCount * 3.5 + (report.fleetHealthScore >= 80 ? 2 : 0)),
  );

  return {
    generatedAt: new Date().toISOString(),
    source: 'analise_estruturada',
    headline,
    executiveSummary,
    topPriorities,
    trustScorePercent,
    fleetHealthScore: report.fleetHealthScore,
  };
}

export function buildSuperAdminExecutiveContext(input: {
  config: SuperAdminAiConfig;
  report: FleetDiagnosticsReport;
  mrrAnalytics: MrrAnalyticsSummary;
  partnersCount: number;
  activeGateways: string[];
}): string {
  const { config, report, mrrAnalytics, partnersCount, activeGateways } = input;
  const tenantLines = report.tenantInsights
    .slice(0, 15)
    .map(
      (t) =>
        `- ${t.companyName} | plano=${t.planId} | status=${t.effectiveStatus} | diasRestantes=${t.daysRemaining} | cota=${t.quotaPercent}% | saude=${t.healthScore}/100 | flags=${t.flags.join('; ') || 'nenhuma'}`,
    )
    .join('\n');

  const actionLines = report.proposedActions
    .slice(0, 10)
    .map(
      (a) =>
        `- [${a.severity.toUpperCase()}] ${a.title} | impacto=${formatBRL(a.impactBRL)} | requerAprovacao=${a.requiresApproval ? 'sim' : 'nao'} | motivo=${a.rationale}`,
    )
    .join('\n');

  return [
    `PERFIL DO FUNCIONÁRIO DE IA DO SUPER ADMIN:`,
    `Nome: ${config.employeeName} (${config.employeeTitle})`,
    `Modo de autonomia: ${config.autonomyMode}`,
    `Diretrizes do fundador: ${config.executiveInstructions}`,
    '',
    `RESUMO EXECUTIVO DA PLATAFORMA SAAS:`,
    `- Saúde geral da frota: ${report.fleetHealthScore}/100`,
    `- MRR atual: ${formatBRL(mrrAnalytics.mrrBrutoBRL)} | ARR projetado: ${formatBRL(mrrAnalytics.arrBRL)}`,
    `- Receita líquida 30d: ${formatBRL(mrrAnalytics.netRevenue30dBRL)} | Ticket médio (ARPA): ${formatBRL(mrrAnalytics.arpaBRL)}`,
    `- MRR em risco: ${formatBRL(report.mrrAtRiskBRL)} | Potencial de Upsell: ${formatBRL(report.upsellPotentialBRL)}/mês`,
    `- Comissões pendentes: ${formatBRL(report.pendingCommissionsBRL)} | Parceiros: ${partnersCount}`,
    `- Gateways ativos: ${activeGateways.length > 0 ? activeGateways.join(', ') : 'nenhum'}`,
    '',
    `DIAGNÓSTICO DOS TENANTS:`,
    tenantLines || '- Nenhum tenant cadastrado',
    '',
    `FILA DE AÇÕES DETECTADAS:`,
    actionLines || '- Nenhuma ação pendente',
  ].join('\n');
}
