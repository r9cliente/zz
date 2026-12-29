import { formatBRL } from './consortium.js';
import { PLAN_SPECS, type PlanId, type TenantRecord } from './tenants.js';
import type {
  BillingTransactionRecord,
  CommissionRecord,
  MrrAnalyticsSummary,
  PartnerAffiliateRecord,
} from './billing.js';
import type { VpsBlueprintRecord } from './superAdminStudio.js';
import type { FleetDiagnosticsReport, SuperAdminAiConfig } from './superAdminAi.js';

export interface IntelligenceEngineInput {
  tenants: TenantRecord[];
  diagnostics: FleetDiagnosticsReport;
  mrrAnalytics: MrrAnalyticsSummary;
  billingTransactions?: BillingTransactionRecord[];
  commissions: CommissionRecord[];
  partners: PartnerAffiliateRecord[];
  vpsBlueprints?: VpsBlueprintRecord[];
  config: SuperAdminAiConfig;
  nowMs?: number;
}

export interface ForecastHorizon {
  days: 30 | 60 | 90;
  label: string;
  conservativeBRL: number;
  baseBRL: number;
  expansionBRL: number;
  expectedChurnLossBRL: number;
  expectedExpansionGainBRL: number;
}

export interface RevenueForecastReport {
  currentMrrBRL: number;
  renewingNext7dBRL: number;
  renewingNext30dBRL: number;
  projectedNrrPercent: number;
  activePayingCount: number;
  trialCount: number;
  horizons: ForecastHorizon[];
  headline: string;
}

export type AnomalySeverity = 'critica' | 'alta' | 'media';

export interface FleetAnomalyItem {
  id: string;
  source: 'tenant' | 'vps';
  targetName: string;
  metric: string;
  observedValue: string;
  baselineValue: string;
  severity: AnomalySeverity;
  probableCause: string;
  recommendedCommand: string;
  zScore?: number;
}

export interface AnomalyDetectionReport {
  baselineLatencyMs: number;
  latencyStdDevMs: number;
  majorityAgentVersion: string;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  anomalies: FleetAnomalyItem[];
  headline: string;
}

export interface NichePerformanceRow {
  nicheId: string;
  tenantsCount: number;
  payingCount: number;
  mrrBRL: number;
  sharePercent: number;
  arpaBRL: number;
  avgHealthScore: number;
  avgQuotaPercent: number;
}

export interface PlanPerformanceRow {
  planId: PlanId;
  tenantsCount: number;
  mrrBRL: number;
  sharePercent: number;
  avgHealthScore: number;
}

export interface NicheAndPlanReport {
  totalMrrBRL: number;
  byNiche: NichePerformanceRow[];
  byPlan: PlanPerformanceRow[];
  starNiche: NichePerformanceRow | null;
  riskiestNiche: NichePerformanceRow | null;
  headline: string;
}

export interface PartnerRoiRow {
  partnerId: string;
  partnerName: string;
  referralCode: string;
  status: string;
  linkedTenantsCount: number;
  grossRevenueBRL: number;
  totalCommissionBRL: number;
  pendingCommissionBRL: number;
  paidOrApprovedBRL: number;
  effectiveRatePercent: number;
  roiMultiple: number;
}

export interface PartnerRoiReport {
  totalChannelRevenueBRL: number;
  totalCommissionBRL: number;
  overallRoiMultiple: number;
  topPartnerSharePercent: number;
  concentrationAlert: boolean;
  ranking: PartnerRoiRow[];
  headline: string;
}

export interface WhatIfParams {
  churnReductionPct: number;
  upsellConversionPct: number;
  priceIncreasePct: number;
}

export interface WhatIfSimulationReport {
  params: WhatIfParams;
  currentMrrBRL: number;
  simulatedMrrBRL: number;
  deltaMrrBRL: number;
  deltaArrBRL: number;
  retentionGainBRL: number;
  upsellGainBRL: number;
  priceGainBRL: number;
  currentArpaBRL: number;
  simulatedArpaBRL: number;
  headline: string;
}

export interface UnitEconomicsReport {
  totalGrossBRL: number;
  totalGatewayFeesBRL: number;
  totalCommissionsBRL: number;
  totalNetBRL: number;
  netMarginPercent: number;
  effectiveGatewayFeePercent: number;
  effectiveCommissionPercent: number;
  topTenantName: string;
  topTenantMrrBRL: number;
  topTenantSharePercent: number;
  estimatedMonthlyChurnPercent: number;
  estimatedLtvBRL: number;
  healthLabel: 'Saudável' | 'Atenção' | 'Risco de concentração';
  headline: string;
}

export type PlaybookBucket = 'agora' | 'hoje' | 'semana';

export interface PlaybookItem {
  id: string;
  rank: number;
  bucket: PlaybookBucket;
  bucketLabel: string;
  title: string;
  reason: string;
  impactBRL: number;
  priorityScore: number;
  command: string;
  category: 'churn' | 'receita' | 'comissao' | 'estabilidade' | 'infra';
}

export interface DailyPlaybookReport {
  totalImpactBRL: number;
  nowCount: number;
  todayCount: number;
  weekCount: number;
  items: PlaybookItem[];
  headline: string;
}

function round2(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
}

function getTenantMonthlyPrice(tenant: TenantRecord): number {
  const spec = PLAN_SPECS[tenant.planId];
  return spec ? spec.monthlyPriceBRL : 0;
}

function isPayingActiveLike(effectiveStatus: string): boolean {
  return effectiveStatus === 'ativa' || effectiveStatus === 'carencia';
}

/**
 * 1. Motor de Previsão de Receita & Churn (30/60/90 dias)
 */
export function computeRevenueForecast(input: IntelligenceEngineInput): RevenueForecastReport {
  const { tenants, diagnostics, mrrAnalytics } = input;
  const insightById = new Map(diagnostics.tenantInsights.map((i) => [i.tenantId, i]));

  let currentMrr = 0;
  let renewing7d = 0;
  let renewing30d = 0;
  let monthlyChurnRisk = 0;
  let activePayingCount = 0;
  let trialCount = 0;

  for (const t of tenants) {
    const ins = insightById.get(t.id);
    const eff = ins?.effectiveStatus ?? t.licenseStatus;
    const price = getTenantMonthlyPrice(t);
    const days = ins?.daysRemaining ?? 30;
    const health = ins?.healthScore ?? 80;

    if (eff === 'trial' || t.planId === 'trial') {
      trialCount += 1;
      continue;
    }

    if (price > 0 && isPayingActiveLike(eff)) {
      activePayingCount += 1;
      currentMrr += price;
      if (days <= 7) renewing7d += price;
      if (days <= 30) renewing30d += price;

      // Deterministic churn probability based on health score and status
      let churnProb = 0.03;
      if (eff === 'carencia') churnProb = 0.48;
      else if (health < 50) churnProb = 0.35;
      else if (health < 70) churnProb = 0.18;
      else if (days <= 5) churnProb = 0.12;
      else if (health >= 88) churnProb = 0.015;
      monthlyChurnRisk += price * churnProb;
    }
  }

  const baseMrr = currentMrr > 0 ? currentMrr : mrrAnalytics.mrrBrutoBRL;
  const monthlyTrialExpansion = trialCount * (PLAN_SPECS.starter?.monthlyPriceBRL ?? 197) * 0.22;
  const monthlyUpsellExpansion = diagnostics.upsellPotentialBRL * 0.28;
  const monthlyExpansionBase = monthlyUpsellExpansion + monthlyTrialExpansion;

  const horizons: ForecastHorizon[] = ([30, 60, 90] as const).map((days) => {
    const months = days / 30;
    const churnLoss = monthlyChurnRisk * months * (months > 1 ? 0.92 : 1);
    const expansionGain = monthlyExpansionBase * months;

    const conservative = Math.max(0, baseMrr - churnLoss * 1.3 + expansionGain * 0.25);
    const base = Math.max(0, baseMrr - churnLoss + expansionGain * 0.75);
    const expansion = Math.max(0, baseMrr - churnLoss * 0.55 + expansionGain * 1.25);

    return {
      days,
      label: `${days}d`,
      conservativeBRL: round2(conservative),
      baseBRL: round2(base),
      expansionBRL: round2(expansion),
      expectedChurnLossBRL: round2(churnLoss),
      expectedExpansionGainBRL: round2(expansionGain * 0.75),
    };
  });

  const nrr30 = baseMrr > 0 ? round2((horizons[0].baseBRL / baseMrr) * 100) : 100;
  const headline =
    baseMrr <= 0
      ? 'Sem MRR ativo no momento para projetar curva de renovação.'
      : `Base projeta ${formatBRL(horizons[0].baseBRL)} em 30d (${nrr30}% NRR) e ${formatBRL(horizons[2].baseBRL)} em 90d.`;

  return {
    currentMrrBRL: round2(baseMrr),
    renewingNext7dBRL: round2(renewing7d),
    renewingNext30dBRL: round2(renewing30d),
    projectedNrrPercent: nrr30,
    activePayingCount,
    trialCount,
    horizons,
    headline,
  };
}

/**
 * 2. Motor de Detecção Estatística de Anomalias & Outliers (z-score + regras)
 */
export function detectFleetAnomalies(input: IntelligenceEngineInput): AnomalyDetectionReport {
  const { tenants, diagnostics, config, vpsBlueprints = [] } = input;
  const nowMs = input.nowMs ?? Date.now();
  const insightById = new Map(diagnostics.tenantInsights.map((i) => [i.tenantId, i]));

  const latencies = tenants
    .map((t) => t.telemetry?.avgLatencyMs ?? 0)
    .filter((v) => v > 0);
  const baselineLatencyMs =
    latencies.length > 0
      ? Math.round(latencies.reduce((sum, v) => sum + v, 0) / latencies.length)
      : 0;
  const variance =
    latencies.length > 1
      ? latencies.reduce((sum, v) => sum + (v - baselineLatencyMs) ** 2, 0) / latencies.length
      : 0;
  const latencyStdDevMs = Math.round(Math.sqrt(variance));

  // Majority agent version across tenants
  const versionCounts = new Map<string, number>();
  for (const t of tenants) {
    const ver = t.telemetry?.agentVersion?.trim();
    if (ver) versionCounts.set(ver, (versionCounts.get(ver) ?? 0) + 1);
  }
  let majorityAgentVersion = '';
  let maxVersionCount = 0;
  for (const [ver, count] of versionCounts.entries()) {
    if (count > maxVersionCount) {
      maxVersionCount = count;
      majorityAgentVersion = ver;
    }
  }

  const anomalies: FleetAnomalyItem[] = [];

  for (const t of tenants) {
    const ins = insightById.get(t.id);
    const eff = ins?.effectiveStatus ?? t.licenseStatus;
    const isActiveLike = eff === 'ativa' || eff === 'carencia' || eff === 'trial';
    const lat = t.telemetry?.avgLatencyMs ?? 0;
    const uptime = t.telemetry?.uptimePercent ?? 100;
    const activeSessions = t.telemetry?.activeSessions ?? 0;
    const hbMs = t.telemetry?.lastHeartbeatAt ? Date.parse(t.telemetry.lastHeartbeatAt) : NaN;
    const hoursSinceHb = Number.isFinite(hbMs) ? (nowMs - hbMs) / 3_600_000 : null;

    if (lat > 0 && latencyStdDevMs > 0) {
      const z = (lat - baselineLatencyMs) / latencyStdDevMs;
      if (z >= 1.5 || lat > config.maxLatencyAlertMs) {
        const isCritical = lat >= config.maxLatencyAlertMs * 1.5 || z >= 2.2;
        anomalies.push({
          id: `anom-lat-${t.id}`,
          source: 'tenant',
          targetName: t.companyName,
          metric: 'Latência IA',
          observedValue: `${lat} ms`,
          baselineValue: `${baselineLatencyMs} ms (σ ${latencyStdDevMs})`,
          severity: isCritical ? 'critica' : 'alta',
          probableCause: 'Sobrecarga de API, rede instável ou fila alta no agente do tenant.',
          recommendedCommand: '/telemetria',
          zScore: round2(z),
        });
      }
    } else if (lat > config.maxLatencyAlertMs) {
      anomalies.push({
        id: `anom-lat-${t.id}`,
        source: 'tenant',
        targetName: t.companyName,
        metric: 'Latência IA',
        observedValue: `${lat} ms`,
        baselineValue: `limite ${config.maxLatencyAlertMs} ms`,
        severity: lat >= config.maxLatencyAlertMs * 1.5 ? 'critica' : 'alta',
        probableCause: 'Latência acima do teto configurado na governança.',
        recommendedCommand: '/telemetria',
      });
    }

    if (isActiveLike && uptime < 97) {
      anomalies.push({
        id: `anom-up-${t.id}`,
        source: 'tenant',
        targetName: t.companyName,
        metric: 'Uptime',
        observedValue: `${uptime.toFixed(1)}%`,
        baselineValue: '≥ 97.0%',
        severity: uptime < 93 ? 'critica' : 'alta',
        probableCause: 'Reinicializações frequentes do serviço ou queda de conectividade.',
        recommendedCommand: '/auditar',
      });
    }

    if (isActiveLike && hoursSinceHb !== null && hoursSinceHb >= 24) {
      anomalies.push({
        id: `anom-hb-${t.id}`,
        source: 'tenant',
        targetName: t.companyName,
        metric: 'Heartbeat ausente',
        observedValue: `${Math.round(hoursSinceHb)}h sem pulso`,
        baselineValue: '< 24h',
        severity: hoursSinceHb >= 72 ? 'critica' : 'alta',
        probableCause: 'Instância desligada, token revogado ou bloqueio de firewall na VPS.',
        recommendedCommand: '/telemetria',
      });
    }

    if (
      (eff === 'ativa' || eff === 'carencia') &&
      t.planId !== 'trial' &&
      activeSessions === 0 &&
      (t.telemetry?.aiRepliesCount ?? 0) > 0
    ) {
      anomalies.push({
        id: `anom-wa-${t.id}`,
        source: 'tenant',
        targetName: t.companyName,
        metric: 'WhatsApp desconectado',
        observedValue: '0 sessões ativas',
        baselineValue: '≥ 1 sessão',
        severity: 'critica',
        probableCause: 'Sessão QR/Baileys caiu após ter histórico ativo de atendimento.',
        recommendedCommand: '/churn',
      });
    }

    const ver = t.telemetry?.agentVersion?.trim();
    if (majorityAgentVersion && ver && ver !== majorityAgentVersion && maxVersionCount >= 2) {
      anomalies.push({
        id: `anom-ver-${t.id}`,
        source: 'tenant',
        targetName: t.companyName,
        metric: 'Versão defasada',
        observedValue: ver,
        baselineValue: majorityAgentVersion,
        severity: 'media',
        probableCause: 'Nó ainda não recebeu a última onda OTA da frota.',
        recommendedCommand: '/ota status',
      });
    }
  }

  for (const vps of vpsBlueprints) {
    const cpu = vps.telemetry?.cpuPercent ?? 0;
    const ram = vps.telemetry?.ramPercent ?? 0;
    const disk = vps.telemetry?.diskPercent ?? 0;
    if (cpu >= 85 || ram >= 85 || disk >= 85) {
      const peakLabel =
        disk >= Math.max(cpu, ram)
          ? `Disco ${disk}%`
          : ram >= cpu
            ? `RAM ${ram}%`
            : `CPU ${cpu}%`;
      anomalies.push({
        id: `anom-vps-${vps.id}`,
        source: 'vps',
        targetName: vps.name,
        metric: 'Pressão de infra VPS',
        observedValue: peakLabel,
        baselineValue: '< 85%',
        severity: Math.max(cpu, ram, disk) >= 92 ? 'critica' : 'alta',
        probableCause: 'Risco de lentidão ou queda por saturação de recursos da máquina.',
        recommendedCommand: '/ota status',
      });
    }
  }

  const order: Record<AnomalySeverity, number> = { critica: 0, alta: 1, media: 2 };
  anomalies.sort((a, b) => order[a.severity] - order[b.severity]);

  const criticalCount = anomalies.filter((a) => a.severity === 'critica').length;
  const highCount = anomalies.filter((a) => a.severity === 'alta').length;
  const mediumCount = anomalies.filter((a) => a.severity === 'media').length;

  const headline =
    anomalies.length === 0
      ? 'Nenhuma anomalia estatística detectada na telemetria de tenants ou VPS.'
      : `${anomalies.length} anomalia(s) detectada(s) (${criticalCount} crítica(s), ${highCount} alta(s), ${mediumCount} média(s)).`;

  return {
    baselineLatencyMs,
    latencyStdDevMs,
    majorityAgentVersion,
    criticalCount,
    highCount,
    mediumCount,
    anomalies,
    headline,
  };
}

/**
 * 3. Motor de Performance por Nicho & Plano
 */
export function computeNicheAndPlanPerformance(input: IntelligenceEngineInput): NicheAndPlanReport {
  const { tenants, diagnostics } = input;
  const insightById = new Map(diagnostics.tenantInsights.map((i) => [i.tenantId, i]));

  const nicheMap = new Map<
    string,
    { count: number; paying: number; mrr: number; healthSum: number; quotaSum: number }
  >();
  const planMap = new Map<string, { count: number; mrr: number; healthSum: number }>();

  let totalMrr = 0;

  for (const t of tenants) {
    const ins = insightById.get(t.id);
    const eff = ins?.effectiveStatus ?? t.licenseStatus;
    const isPaying = eff !== 'trial' && t.planId !== 'trial' && isPayingActiveLike(eff);
    const mrr = isPaying ? getTenantMonthlyPrice(t) : 0;
    const health = ins?.healthScore ?? 80;
    const quota = ins?.quotaPercent ?? 0;
    totalMrr += mrr;

    const n = nicheMap.get(t.nicheId) ?? { count: 0, paying: 0, mrr: 0, healthSum: 0, quotaSum: 0 };
    n.count += 1;
    if (isPaying) n.paying += 1;
    n.mrr += mrr;
    n.healthSum += health;
    n.quotaSum += quota;
    nicheMap.set(t.nicheId, n);

    const p = planMap.get(t.planId) ?? { count: 0, mrr: 0, healthSum: 0 };
    p.count += 1;
    p.mrr += mrr;
    p.healthSum += health;
    planMap.set(t.planId, p);
  }

  const byNiche: NichePerformanceRow[] = [...nicheMap.entries()]
    .map(([nicheId, data]) => ({
      nicheId,
      tenantsCount: data.count,
      payingCount: data.paying,
      mrrBRL: round2(data.mrr),
      sharePercent: totalMrr > 0 ? round2((data.mrr / totalMrr) * 100) : 0,
      arpaBRL: data.paying > 0 ? round2(data.mrr / data.paying) : 0,
      avgHealthScore: data.count > 0 ? Math.round(data.healthSum / data.count) : 0,
      avgQuotaPercent: data.count > 0 ? Math.round(data.quotaSum / data.count) : 0,
    }))
    .sort((a, b) => b.mrrBRL - a.mrrBRL || b.tenantsCount - a.tenantsCount);

  const byPlan: PlanPerformanceRow[] = [...planMap.entries()]
    .map(([planId, data]) => ({
      planId: planId as PlanId,
      tenantsCount: data.count,
      mrrBRL: round2(data.mrr),
      sharePercent: totalMrr > 0 ? round2((data.mrr / totalMrr) * 100) : 0,
      avgHealthScore: data.count > 0 ? Math.round(data.healthSum / data.count) : 0,
    }))
    .sort((a, b) => b.mrrBRL - a.mrrBRL || b.tenantsCount - a.tenantsCount);

  const starNiche = byNiche.length > 0 ? byNiche[0] : null;
  const riskiestNiche =
    byNiche.length > 0
      ? [...byNiche].sort((a, b) => a.avgHealthScore - b.avgHealthScore)[0]
      : null;

  const headline = starNiche
    ? `Nicho líder: "${starNiche.nicheId}" (${formatBRL(starNiche.mrrBRL)}/mês · ${starNiche.sharePercent}% do MRR).${riskiestNiche && riskiestNiche.nicheId !== starNiche.nicheId ? ` Maior atenção: "${riskiestNiche.nicheId}" (saúde ${riskiestNiche.avgHealthScore}/100).` : ''}`
    : 'Nenhum tenant cadastrado para segmentar por nicho ou plano.';

  return {
    totalMrrBRL: round2(totalMrr),
    byNiche,
    byPlan,
    starNiche,
    riskiestNiche,
    headline,
  };
}

/**
 * 4. Motor de Inteligência de Parceiros & ROI de Afiliados
 */
export function computePartnerRoiInsights(input: IntelligenceEngineInput): PartnerRoiReport {
  const { partners, commissions, tenants } = input;
  const stats = new Map<string, PartnerRoiRow>();

  for (const p of partners) {
    stats.set(p.id, {
      partnerId: p.id,
      partnerName: p.name,
      referralCode: p.referralCode,
      status: p.status,
      linkedTenantsCount: 0,
      grossRevenueBRL: 0,
      totalCommissionBRL: 0,
      pendingCommissionBRL: 0,
      paidOrApprovedBRL: 0,
      effectiveRatePercent: p.commissionRatePercent,
      roiMultiple: 0,
    });
  }

  for (const t of tenants) {
    if (!t.partnerCode) continue;
    const code = t.partnerCode.trim().toUpperCase();
    const matched = [...stats.values()].find((r) => r.referralCode.trim().toUpperCase() === code);
    if (matched) {
      matched.linkedTenantsCount += 1;
    }
  }

  for (const c of commissions) {
    let row = stats.get(c.partnerId);
    if (!row) {
      row = {
        partnerId: c.partnerId,
        partnerName: c.partnerName,
        referralCode: c.referralCode,
        status: 'ativo',
        linkedTenantsCount: 0,
        grossRevenueBRL: 0,
        totalCommissionBRL: 0,
        pendingCommissionBRL: 0,
        paidOrApprovedBRL: 0,
        effectiveRatePercent: c.ratePercent,
        roiMultiple: 0,
      };
      stats.set(c.partnerId, row);
    }
    row.grossRevenueBRL += c.baseAmountBRL;
    row.totalCommissionBRL += c.commissionAmountBRL;
    if (c.status === 'pendente') row.pendingCommissionBRL += c.commissionAmountBRL;
    else if (c.status === 'aprovada' || c.status === 'paga') {
      row.paidOrApprovedBRL += c.commissionAmountBRL;
    }
  }

  const ranking = [...stats.values()]
    .map((r) => {
      const effectiveRate =
        r.grossRevenueBRL > 0 ? round2((r.totalCommissionBRL / r.grossRevenueBRL) * 100) : r.effectiveRatePercent;
      const roiMultiple =
        r.totalCommissionBRL > 0 ? round2(r.grossRevenueBRL / r.totalCommissionBRL) : 0;
      return {
        ...r,
        grossRevenueBRL: round2(r.grossRevenueBRL),
        totalCommissionBRL: round2(r.totalCommissionBRL),
        pendingCommissionBRL: round2(r.pendingCommissionBRL),
        paidOrApprovedBRL: round2(r.paidOrApprovedBRL),
        effectiveRatePercent: effectiveRate,
        roiMultiple,
      };
    })
    .sort((a, b) => b.grossRevenueBRL - a.grossRevenueBRL || b.linkedTenantsCount - a.linkedTenantsCount);

  const totalChannelRevenueBRL = round2(ranking.reduce((s, r) => s + r.grossRevenueBRL, 0));
  const totalCommissionBRL = round2(ranking.reduce((s, r) => s + r.totalCommissionBRL, 0));
  const overallRoiMultiple =
    totalCommissionBRL > 0 ? round2(totalChannelRevenueBRL / totalCommissionBRL) : 0;
  const topPartnerSharePercent =
    totalChannelRevenueBRL > 0 && ranking[0]
      ? round2((ranking[0].grossRevenueBRL / totalChannelRevenueBRL) * 100)
      : 0;
  const concentrationAlert = ranking.length > 1 && topPartnerSharePercent >= 55;

  const headline =
    ranking.length === 0
      ? 'Nenhum parceiro ou comissão registrada ainda.'
      : concentrationAlert
        ? `Alerta de concentração: ${ranking[0].partnerName} gera ${topPartnerSharePercent}% da receita de afiliados.`
        : `Canal de parceiros gerou ${formatBRL(totalChannelRevenueBRL)} com ROI médio de ${overallRoiMultiple}x.`;

  return {
    totalChannelRevenueBRL,
    totalCommissionBRL,
    overallRoiMultiple,
    topPartnerSharePercent,
    concentrationAlert,
    ranking,
    headline,
  };
}

/**
 * 5. Motor de Simulador What-If (Retenção + Upsell + Reajuste de Preço)
 */
export function simulateWhatIfScenario(
  input: IntelligenceEngineInput,
  rawParams?: Partial<WhatIfParams>,
): WhatIfSimulationReport {
  const params: WhatIfParams = {
    churnReductionPct: clamp(rawParams?.churnReductionPct ?? 5, 0, 100),
    upsellConversionPct: clamp(rawParams?.upsellConversionPct ?? 25, 0, 100),
    priceIncreasePct: clamp(rawParams?.priceIncreasePct ?? 0, -30, 60),
  };

  const currentMrr = input.mrrAnalytics.mrrBrutoBRL;
  const payingCount = Math.max(1, input.mrrAnalytics.payingTenantsCount);
  const currentArpa = currentMrr > 0 ? input.mrrAnalytics.arpaBRL : 0;

  const retentionGain = input.diagnostics.mrrAtRiskBRL * (params.churnReductionPct / 100);
  const upsellGain = input.diagnostics.upsellPotentialBRL * (params.upsellConversionPct / 100);
  const priceGain = currentMrr * (params.priceIncreasePct / 100);

  const deltaMrr = retentionGain + upsellGain + priceGain;
  const simulatedMrr = Math.max(0, currentMrr + deltaMrr);
  const simulatedArpa = input.mrrAnalytics.payingTenantsCount > 0 ? simulatedMrr / payingCount : 0;

  const headline =
    deltaMrr >= 0
      ? `Cenário projeta +${formatBRL(deltaMrr)}/mês (+${formatBRL(deltaMrr * 12)}/ano) → novo MRR ${formatBRL(simulatedMrr)}.`
      : `Cenário projeta ${formatBRL(deltaMrr)}/mês (${formatBRL(deltaMrr * 12)}/ano) → novo MRR ${formatBRL(simulatedMrr)}.`;

  return {
    params,
    currentMrrBRL: round2(currentMrr),
    simulatedMrrBRL: round2(simulatedMrr),
    deltaMrrBRL: round2(deltaMrr),
    deltaArrBRL: round2(deltaMrr * 12),
    retentionGainBRL: round2(retentionGain),
    upsellGainBRL: round2(upsellGain),
    priceGainBRL: round2(priceGain),
    currentArpaBRL: round2(currentArpa),
    simulatedArpaBRL: round2(simulatedArpa),
    headline,
  };
}

/**
 * 6. Motor de Saúde Financeira & Unit Economics
 */
export function computeUnitEconomics(input: IntelligenceEngineInput): UnitEconomicsReport {
  const { tenants, diagnostics, mrrAnalytics, billingTransactions = [], commissions } = input;
  const insightById = new Map(diagnostics.tenantInsights.map((i) => [i.tenantId, i]));

  const settledTxs = billingTransactions.filter(
    (tx) => tx.status === 'pago' || tx.status === 'pendente',
  );
  const totalGrossBRL = round2(settledTxs.reduce((s, tx) => s + tx.grossAmountBRL, 0));
  const totalGatewayFeesBRL = round2(settledTxs.reduce((s, tx) => s + tx.gatewayFeeBRL, 0));
  const txCommissions = settledTxs.reduce((s, tx) => s + tx.commissionAmountBRL, 0);
  const fallbackCommissions = commissions
    .filter((c) => c.status !== 'cancelada')
    .reduce((s, c) => s + c.commissionAmountBRL, 0);
  const totalCommissionsBRL = round2(txCommissions > 0 ? txCommissions : fallbackCommissions);
  const totalNetBRL = round2(Math.max(0, totalGrossBRL - totalGatewayFeesBRL - totalCommissionsBRL));

  const effectiveGatewayFeePercent =
    totalGrossBRL > 0 ? round2((totalGatewayFeesBRL / totalGrossBRL) * 100) : 0;
  const effectiveCommissionPercent =
    totalGrossBRL > 0 ? round2((totalCommissionsBRL / totalGrossBRL) * 100) : 0;
  const netMarginPercent =
    totalGrossBRL > 0
      ? round2((totalNetBRL / totalGrossBRL) * 100)
      : mrrAnalytics.mrrBrutoBRL > 0
        ? round2(Math.max(0, 100 - effectiveCommissionPercent - 3.5))
        : 0;

  // Top 1 tenant MRR concentration
  let topTenantName = '—';
  let topTenantMrrBRL = 0;
  let totalPayingMrr = 0;
  for (const t of tenants) {
    const ins = insightById.get(t.id);
    const eff = ins?.effectiveStatus ?? t.licenseStatus;
    if (t.planId === 'trial' || !isPayingActiveLike(eff)) continue;
    const price = getTenantMonthlyPrice(t);
    totalPayingMrr += price;
    if (price > topTenantMrrBRL) {
      topTenantMrrBRL = price;
      topTenantName = t.companyName;
    }
  }
  const denominator = totalPayingMrr > 0 ? totalPayingMrr : mrrAnalytics.mrrBrutoBRL;
  const topTenantSharePercent =
    denominator > 0 ? round2((topTenantMrrBRL / denominator) * 100) : 0;

  const estimatedMonthlyChurnPercent =
    denominator > 0
      ? clamp(round2((diagnostics.mrrAtRiskBRL / denominator) * 20), 2, 35)
      : 5;
  const marginRatio = clamp((netMarginPercent || 80) / 100, 0.1, 1);
  const estimatedLtvBRL =
    mrrAnalytics.arpaBRL > 0
      ? round2((mrrAnalytics.arpaBRL * marginRatio) / (estimatedMonthlyChurnPercent / 100))
      : 0;

  const healthLabel: UnitEconomicsReport['healthLabel'] =
    topTenantSharePercent >= 50
      ? 'Risco de concentração'
      : netMarginPercent >= 65 || totalGrossBRL === 0
        ? 'Saudável'
        : 'Atenção';

  const headline = `Margem líquida ${netMarginPercent}% · LTV estimado ${formatBRL(estimatedLtvBRL)} · Top 1 tenant representa ${topTenantSharePercent}% do MRR.`;

  return {
    totalGrossBRL,
    totalGatewayFeesBRL,
    totalCommissionsBRL,
    totalNetBRL,
    netMarginPercent,
    effectiveGatewayFeePercent,
    effectiveCommissionPercent,
    topTenantName,
    topTenantMrrBRL: round2(topTenantMrrBRL),
    topTenantSharePercent,
    estimatedMonthlyChurnPercent,
    estimatedLtvBRL,
    healthLabel,
    headline,
  };
}

/**
 * 7. Motor de Pontuação de Prioridade & Playbook Diário Executável
 */
export function buildDailyPriorityPlaybook(input: IntelligenceEngineInput): DailyPlaybookReport {
  const { config, commissions } = input;
  const anomalies = detectFleetAnomalies(input);
  const pending = config.actions.filter((a) => a.status === 'pendente');

  const rawItems: Array<Omit<PlaybookItem, 'rank'>> = [];

  pending.forEach((a, idx) => {
    const urgencyMult = a.severity === 'critico' ? 2.6 : a.severity === 'atencao' ? 1.5 : 1.0;
    const confidence = clamp((a.confidencePercent || 80) / 100, 0.4, 1);
    const stabilityBonus = a.category === 'stability' && a.severity === 'critico' ? 450 : 0;
    const score = Math.round(Math.max(100, a.impactBRL) * urgencyMult * confidence + stabilityBonus);
    const bucket: PlaybookBucket =
      a.severity === 'critico' ? 'agora' : a.severity === 'atencao' ? 'hoje' : 'semana';
    const category: PlaybookItem['category'] =
      a.category === 'churn_prevention'
        ? 'churn'
        : a.category === 'upsell'
          ? 'receita'
          : a.category === 'commission'
            ? 'comissao'
            : 'estabilidade';

    rawItems.push({
      id: `pb-act-${a.id}`,
      bucket,
      bucketLabel: bucket === 'agora' ? 'Agora (0–2h)' : bucket === 'hoje' ? 'Hoje' : 'Esta semana',
      title: a.title,
      reason: a.rationale,
      impactBRL: a.impactBRL,
      priorityScore: score,
      command: `/executar ${idx + 1}`,
      category,
    });
  });

  // Add batch commission approval shortcut if eligible
  const eligibleComms = commissions.filter(
    (c) => c.status === 'pendente' && c.commissionAmountBRL <= config.maxAutoApproveCommissionBRL,
  );
  if (eligibleComms.length > 0) {
    const sum = round2(eligibleComms.reduce((s, c) => s + c.commissionAmountBRL, 0));
    rawItems.push({
      id: 'pb-comm-batch',
      bucket: 'hoje',
      bucketLabel: 'Hoje',
      title: `Aprovar ${eligibleComms.length} comissão(ões) dentro do teto`,
      reason: `Libera ${formatBRL(sum)} para o próximo ciclo de repasse PIX sem ultrapassar o teto configurado.`,
      impactBRL: sum,
      priorityScore: Math.round(sum * 1.1 + 180),
      command: '/aprovar-comissoes',
      category: 'comissao',
    });
  }

  // Add top critical anomaly if not already duplicated
  const topCriticalAnom = anomalies.anomalies.find((a) => a.severity === 'critica');
  if (topCriticalAnom) {
    rawItems.push({
      id: `pb-${topCriticalAnom.id}`,
      bucket: 'agora',
      bucketLabel: 'Agora (0–2h)',
      title: `Corrigir anomalia: ${topCriticalAnom.targetName} (${topCriticalAnom.metric})`,
      reason: `${topCriticalAnom.observedValue} vs baseline ${topCriticalAnom.baselineValue}. ${topCriticalAnom.probableCause}`,
      impactBRL: 0,
      priorityScore: 950,
      command: topCriticalAnom.recommendedCommand,
      category: topCriticalAnom.source === 'vps' ? 'infra' : 'estabilidade',
    });
  }

  const sorted = rawItems
    .sort((a, b) => b.priorityScore - a.priorityScore)
    .slice(0, 8)
    .map((item, idx) => ({ ...item, rank: idx + 1 }));

  const totalImpactBRL = round2(sorted.reduce((s, i) => s + i.impactBRL, 0));
  const nowCount = sorted.filter((i) => i.bucket === 'agora').length;
  const todayCount = sorted.filter((i) => i.bucket === 'hoje').length;
  const weekCount = sorted.filter((i) => i.bucket === 'semana').length;

  const headline =
    sorted.length === 0
      ? 'Playbook limpo: nenhuma pendência crítica ou oportunidade imediata na fila.'
      : `${sorted.length} prioridade(s) ranqueada(s) (${nowCount} agora · ${todayCount} hoje · ${weekCount} semana) · impacto ${formatBRL(totalImpactBRL)}.`;

  return {
    totalImpactBRL,
    nowCount,
    todayCount,
    weekCount,
    items: sorted,
    headline,
  };
}
