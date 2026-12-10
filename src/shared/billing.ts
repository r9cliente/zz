import { NICHE_PRESETS } from './niches.js';
import {
  PLAN_SPECS,
  evaluateLicenseStatus,
  type PlanId,
  type TenantRecord,
} from './tenants.js';

export type BillingGatewayId = 'stripe' | 'mercadopago' | 'manual_pix';
export type ExternalGatewayId = 'stripe' | 'mercadopago';
export type TransactionStatus = 'pago' | 'pendente' | 'falhou' | 'estornado';
export type CommissionStatus = 'pendente' | 'aprovada' | 'paga' | 'cancelada';
export type PartnerStatus = 'ativo' | 'pausado';

export interface GatewayConfigPublic {
  id: ExternalGatewayId;
  name: string;
  enabled: boolean;
  mode: 'test' | 'live';
  credentialsConfigured: boolean;
  webhookSecretConfigured: boolean;
  webhookPath: string;
  acceptPix: boolean;
  acceptCard: boolean;
  acceptBoleto: boolean;
  autoRenewLicenses: boolean;
  feePercent: number;
  fixedFeeBRL: number;
  planPriceIds: Record<Exclude<PlanId, 'trial'>, string>;
  lastWebhookAt?: string;
  lastWebhookEvent?: string;
}

export interface BillingTransactionRecord {
  id: string;
  tenantId: string;
  companyName: string;
  planId: PlanId;
  gateway: BillingGatewayId;
  status: TransactionStatus;
  grossAmountBRL: number;
  gatewayFeeBRL: number;
  commissionAmountBRL: number;
  netAmountBRL: number;
  partnerId?: string;
  partnerName?: string;
  externalRef: string;
  billingCycleDays: number;
  occurredAt: string;
  note?: string;
}

export interface PartnerAffiliateRecord {
  id: string;
  name: string;
  email: string;
  referralCode: string;
  commissionRatePercent: number;
  pixKey: string;
  status: PartnerStatus;
  createdAt: string;
}

export interface CommissionRecord {
  id: string;
  partnerId: string;
  partnerName: string;
  referralCode: string;
  transactionId: string;
  tenantId: string;
  companyName: string;
  baseAmountBRL: number;
  ratePercent: number;
  commissionAmountBRL: number;
  status: CommissionStatus;
  createdAt: string;
  paidAt?: string;
}

export interface MrrMonthPoint {
  monthKey: string;
  label: string;
  mrrBrutoBRL: number;
  comissoesBRL: number;
  taxasGatewayBRL: number;
  receitaLiquidaBRL: number;
  pagamentosCount: number;
}

export interface PlanRevenueBreakdown {
  planId: Exclude<PlanId, 'trial'>;
  planName: string;
  tenantsCount: number;
  mrrBRL: number;
  sharePercent: number;
}

export interface NicheRevenueBreakdown {
  nicheId: string;
  nicheName: string;
  tenantsCount: number;
  mrrBRL: number;
}

export interface MrrAnalyticsSummary {
  mrrBrutoBRL: number;
  arrBRL: number;
  arpaBRL: number;
  payingTenantsCount: number;
  trialTenantsCount: number;
  churnedOrBlockedCount: number;
  churnRatePercent: number;
  collected30dBRL: number;
  gatewayFees30dBRL: number;
  commissionsAccrued30dBRL: number;
  netRevenue30dBRL: number;
  pendingCommissionsBRL: number;
  approvedCommissionsBRL: number;
  paidCommissionsBRL: number;
  monthlySeries: MrrMonthPoint[];
  byPlan: PlanRevenueBreakdown[];
  byNiche: NicheRevenueBreakdown[];
}

export type QuotaAction =
  | 'whatsapp_message'
  | 'whatsapp_audio'
  | 'proposal_card'
  | 'new_session';

export interface QuotaGateResult {
  allowed: boolean;
  httpStatus: 200 | 402 | 403;
  code: 'OK' | 'LICENSE_BLOCKED' | 'QUOTA_EXCEEDED';
  reason: string;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function estimateGatewayFeeBRL(
  gateway: BillingGatewayId,
  grossAmountBRL: number,
): number {
  if (!Number.isFinite(grossAmountBRL) || grossAmountBRL <= 0) return 0;
  if (gateway === 'stripe') {
    return roundCurrency(grossAmountBRL * 0.0399 + 0.39);
  }
  if (gateway === 'mercadopago') {
    return roundCurrency(grossAmountBRL * 0.0299);
  }
  return 0;
}

export function calculateCommissionForPayment(input: {
  grossAmountBRL: number;
  gateway: BillingGatewayId;
  partner?: Pick<PartnerAffiliateRecord, 'id' | 'name' | 'referralCode' | 'commissionRatePercent' | 'status'> | null;
}): {
  gatewayFeeBRL: number;
  commissionAmountBRL: number;
  netAmountBRL: number;
} {
  const gross = Math.max(0, roundCurrency(input.grossAmountBRL));
  const gatewayFeeBRL = estimateGatewayFeeBRL(input.gateway, gross);
  const partnerActive = Boolean(input.partner && input.partner.status === 'ativo');
  const rate = partnerActive
    ? Math.max(0, Math.min(60, input.partner!.commissionRatePercent))
    : 0;
  const commissionAmountBRL = partnerActive ? roundCurrency((gross * rate) / 100) : 0;
  const netAmountBRL = roundCurrency(gross - gatewayFeeBRL - commissionAmountBRL);
  return {
    gatewayFeeBRL,
    commissionAmountBRL,
    netAmountBRL,
  };
}

export function evaluateTenantQuotaGate(
  tenant: TenantRecord,
  action: QuotaAction,
  currentSessionsCount = 1,
  now: Date = new Date(),
): QuotaGateResult {
  const license = evaluateLicenseStatus(tenant, now);
  if (!license.allowed) {
    return {
      allowed: false,
      httpStatus: 402,
      code: 'LICENSE_BLOCKED',
      reason: `Ação bloqueada: ${license.reason} Renove a licença no painel financeiro.`,
    };
  }

  const spec = PLAN_SPECS[tenant.planId];
  if (!spec) {
    return {
      allowed: false,
      httpStatus: 403,
      code: 'LICENSE_BLOCKED',
      reason: 'Plano do tenant não reconhecido.',
    };
  }

  if (action === 'new_session' && currentSessionsCount >= spec.maxSessions) {
    return {
      allowed: false,
      httpStatus: 402,
      code: 'QUOTA_EXCEEDED',
      reason: `Limite do plano ${spec.name} atingido (${spec.maxSessions} sessão WhatsApp). Faça upgrade para adicionar novos números.`,
    };
  }

  if (
    action === 'whatsapp_message' &&
    tenant.telemetry.messagesText >= spec.monthlyMessagesLimit
  ) {
    return {
      allowed: false,
      httpStatus: 402,
      code: 'QUOTA_EXCEEDED',
      reason: `Cota mensal de mensagens do plano ${spec.name} atingida (${spec.monthlyMessagesLimit.toLocaleString('pt-BR')}). Faça upgrade do plano.`,
    };
  }

  if (
    action === 'whatsapp_audio' &&
    tenant.telemetry.audiosProcessed >= spec.monthlyAudioLimit
  ) {
    return {
      allowed: false,
      httpStatus: 402,
      code: 'QUOTA_EXCEEDED',
      reason: `Cota mensal de áudios IA do plano ${spec.name} atingida (${spec.monthlyAudioLimit.toLocaleString('pt-BR')}). Faça upgrade do plano.`,
    };
  }

  if (
    action === 'proposal_card' &&
    tenant.telemetry.imagesProcessed >= spec.monthlyCardsLimit
  ) {
    return {
      allowed: false,
      httpStatus: 402,
      code: 'QUOTA_EXCEEDED',
      reason: `Cota mensal de cards PNG do plano ${spec.name} atingida (${spec.monthlyCardsLimit.toLocaleString('pt-BR')}). Faça upgrade do plano.`,
    };
  }

  return {
    allowed: true,
    httpStatus: 200,
    code: 'OK',
    reason: 'Operação liberada dentro dos limites da licença.',
  };
}

const MONTH_LABELS_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

function getMonthKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function computeMrrAnalytics(
  tenants: TenantRecord[],
  transactions: BillingTransactionRecord[],
  commissions: CommissionRecord[],
  now: Date = new Date(),
): MrrAnalyticsSummary {
  let mrrBrutoBRL = 0;
  let payingTenantsCount = 0;
  let trialTenantsCount = 0;
  let churnedOrBlockedCount = 0;

  const planCounts: Record<Exclude<PlanId, 'trial'>, { count: number; mrr: number }> = {
    starter: { count: 0, mrr: 0 },
    pro: { count: 0, mrr: 0 },
    enterprise: { count: 0, mrr: 0 },
  };

  const nicheMap = new Map<string, { nicheName: string; count: number; mrr: number }>();

  for (const tenant of tenants) {
    const status = evaluateLicenseStatus(tenant, now).effectiveStatus;
    const price = PLAN_SPECS[tenant.planId]?.monthlyPriceBRL ?? 0;

    if (status === 'trial') {
      trialTenantsCount += 1;
    } else if (status === 'ativa' || status === 'carencia') {
      if (price > 0 && tenant.planId !== 'trial') {
        payingTenantsCount += 1;
        mrrBrutoBRL += price;
        planCounts[tenant.planId].count += 1;
        planCounts[tenant.planId].mrr += price;

        const nicheName =
          NICHE_PRESETS.find((n) => n.id === tenant.nicheId)?.name ?? tenant.nicheId;
        const curr = nicheMap.get(tenant.nicheId) ?? { nicheName, count: 0, mrr: 0 };
        curr.count += 1;
        curr.mrr += price;
        nicheMap.set(tenant.nicheId, curr);
      }
    } else {
      churnedOrBlockedCount += 1;
    }
  }

  const paidBaseDenominator = payingTenantsCount + churnedOrBlockedCount;
  const churnRatePercent =
    paidBaseDenominator > 0
      ? roundCurrency((churnedOrBlockedCount / paidBaseDenominator) * 100)
      : 0;
  const arpaBRL =
    payingTenantsCount > 0 ? roundCurrency(mrrBrutoBRL / payingTenantsCount) : 0;

  const thirtyDaysAgoMs = now.getTime() - 30 * 24 * 3600 * 1000;
  let collected30dBRL = 0;
  let gatewayFees30dBRL = 0;
  let commissionsAccrued30dBRL = 0;

  for (const tx of transactions) {
    const ts = Date.parse(tx.occurredAt);
    if (tx.status === 'pago' && !Number.isNaN(ts) && ts >= thirtyDaysAgoMs) {
      collected30dBRL += tx.grossAmountBRL;
      gatewayFees30dBRL += tx.gatewayFeeBRL;
      commissionsAccrued30dBRL += tx.commissionAmountBRL;
    }
  }

  const netRevenue30dBRL = roundCurrency(
    collected30dBRL - gatewayFees30dBRL - commissionsAccrued30dBRL,
  );

  let pendingCommissionsBRL = 0;
  let approvedCommissionsBRL = 0;
  let paidCommissionsBRL = 0;
  for (const comm of commissions) {
    if (comm.status === 'pendente') pendingCommissionsBRL += comm.commissionAmountBRL;
    else if (comm.status === 'aprovada') approvedCommissionsBRL += comm.commissionAmountBRL;
    else if (comm.status === 'paga') paidCommissionsBRL += comm.commissionAmountBRL;
  }

  // Build 6-month historical series ending in current month
  const monthBuckets = new Map<string, MrrMonthPoint>();
  const orderedKeys: string[] = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = getMonthKey(d);
    const label = `${MONTH_LABELS_PT[d.getUTCMonth()]}/${String(d.getUTCFullYear()).slice(-2)}`;
    orderedKeys.push(key);
    monthBuckets.set(key, {
      monthKey: key,
      label,
      mrrBrutoBRL: 0,
      comissoesBRL: 0,
      taxasGatewayBRL: 0,
      receitaLiquidaBRL: 0,
      pagamentosCount: 0,
    });
  }

  for (const tx of transactions) {
    if (tx.status !== 'pago') continue;
    const d = new Date(tx.occurredAt);
    if (Number.isNaN(d.getTime())) continue;
    const bucket = monthBuckets.get(getMonthKey(d));
    if (!bucket) continue;
    bucket.mrrBrutoBRL = roundCurrency(bucket.mrrBrutoBRL + tx.grossAmountBRL);
    bucket.taxasGatewayBRL = roundCurrency(bucket.taxasGatewayBRL + tx.gatewayFeeBRL);
    bucket.comissoesBRL = roundCurrency(bucket.comissoesBRL + tx.commissionAmountBRL);
    bucket.receitaLiquidaBRL = roundCurrency(
      bucket.mrrBrutoBRL - bucket.taxasGatewayBRL - bucket.comissoesBRL,
    );
    bucket.pagamentosCount += 1;
  }

  const byPlan: PlanRevenueBreakdown[] = (['starter', 'pro', 'enterprise'] as const).map(
    (planId) => ({
      planId,
      planName: PLAN_SPECS[planId].name,
      tenantsCount: planCounts[planId].count,
      mrrBRL: roundCurrency(planCounts[planId].mrr),
      sharePercent:
        mrrBrutoBRL > 0 ? roundCurrency((planCounts[planId].mrr / mrrBrutoBRL) * 100) : 0,
    }),
  );

  const byNiche: NicheRevenueBreakdown[] = Array.from(nicheMap.entries())
    .map(([nicheId, info]) => ({
      nicheId,
      nicheName: info.nicheName,
      tenantsCount: info.count,
      mrrBRL: roundCurrency(info.mrr),
    }))
    .sort((a, b) => b.mrrBRL - a.mrrBRL);

  return {
    mrrBrutoBRL: roundCurrency(mrrBrutoBRL),
    arrBRL: roundCurrency(mrrBrutoBRL * 12),
    arpaBRL,
    payingTenantsCount,
    trialTenantsCount,
    churnedOrBlockedCount,
    churnRatePercent,
    collected30dBRL: roundCurrency(collected30dBRL),
    gatewayFees30dBRL: roundCurrency(gatewayFees30dBRL),
    commissionsAccrued30dBRL: roundCurrency(commissionsAccrued30dBRL),
    netRevenue30dBRL,
    pendingCommissionsBRL: roundCurrency(pendingCommissionsBRL),
    approvedCommissionsBRL: roundCurrency(approvedCommissionsBRL),
    paidCommissionsBRL: roundCurrency(paidCommissionsBRL),
    monthlySeries: orderedKeys.map((k) => monthBuckets.get(k)!),
    byPlan,
    byNiche,
  };
}

export function normalizeReferralCode(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
}

export function validateNewPartnerInput(input: {
  name?: unknown;
  email?: unknown;
  referralCode?: unknown;
  commissionRatePercent?: unknown;
  pixKey?: unknown;
}):
  | {
      valid: true;
      data: {
        name: string;
        email: string;
        referralCode: string;
        commissionRatePercent: number;
        pixKey: string;
      };
    }
  | { valid: false; error: string } {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const referralCode = normalizeReferralCode(
    typeof input.referralCode === 'string' ? input.referralCode : '',
  );
  const commissionRatePercent = Number(input.commissionRatePercent);
  const pixKey = typeof input.pixKey === 'string' ? input.pixKey.trim() : '';

  if (name.length < 2) {
    return { valid: false, error: 'Informe o nome completo do parceiro/afiliado.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { valid: false, error: 'Informe um e-mail válido para o parceiro.' };
  }
  if (referralCode.length < 3) {
    return { valid: false, error: 'O código de indicação precisa ter ao menos 3 caracteres (ex: AGENCIA20).' };
  }
  if (!Number.isFinite(commissionRatePercent) || commissionRatePercent < 1 || commissionRatePercent > 60) {
    return { valid: false, error: 'A comissão recorrente deve ficar entre 1% e 60%.' };
  }
  if (pixKey.length < 4) {
    return { valid: false, error: 'Informe a chave PIX de repasse do parceiro.' };
  }

  return {
    valid: true,
    data: {
      name: name.slice(0, 100),
      email: email.slice(0, 160),
      referralCode,
      commissionRatePercent: roundCurrency(commissionRatePercent),
      pixKey: pixKey.slice(0, 140),
    },
  };
}
