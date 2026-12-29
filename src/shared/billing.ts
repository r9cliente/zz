import { NICHE_PRESETS } from './niches.js';
import {
  PLAN_SPECS,
  evaluateLicenseStatus,
  type PlanId,
  type TenantRecord,
} from './tenants.js';

export type ExternalGatewayId =
  | 'stripe'
  | 'mercadopago'
  | 'google_pay'
  | 'apple_pay'
  | 'paypal'
  | 'binance_pay'
  | 'web3';
export type BillingGatewayId = ExternalGatewayId | 'manual_pix';
export type PaymentGatewayCategory = 'card_pix' | 'wallet' | 'crypto';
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
  acceptWallet?: boolean;
  acceptCrypto?: boolean;
  walletAddress?: string;
  supportedNetworks?: string[];
  supportedTokens?: string[];
  autoRenewLicenses: boolean;
  feePercent: number;
  fixedFeeBRL: number;
  planPriceIds: Record<Exclude<PlanId, 'trial'>, string>;
  lastWebhookAt?: string;
  lastWebhookEvent?: string;
}

export interface PaymentGatewayMeta {
  id: ExternalGatewayId;
  name: string;
  shortLabel: string;
  category: PaymentGatewayCategory;
  categoryLabel: string;
  description: string;
  feePercent: number;
  fixedFeeBRL: number;
  credentialEnvKeys: string[];
  webhookEnvKey: string;
  webhookPath: string;
  webhookPanelLabel: string;
  planIdLabel: string;
  planIdPlaceholder: string;
  checkoutLabel: string;
  supportsPix: boolean;
  supportsCard: boolean;
  supportsBoleto: boolean;
  supportsWallet: boolean;
  supportsCrypto: boolean;
  defaultNetworks?: string[];
  defaultTokens?: string[];
}

export const EXTERNAL_GATEWAY_IDS: readonly ExternalGatewayId[] = [
  'stripe',
  'mercadopago',
  'google_pay',
  'apple_pay',
  'paypal',
  'binance_pay',
  'web3',
];

export const ALL_BILLING_GATEWAY_IDS: readonly BillingGatewayId[] = [
  ...EXTERNAL_GATEWAY_IDS,
  'manual_pix',
];

export const PAYMENT_GATEWAY_META: Record<ExternalGatewayId, PaymentGatewayMeta> = {
  stripe: {
    id: 'stripe',
    name: 'Stripe Billing',
    shortLabel: 'Stripe',
    category: 'card_pix',
    categoryLabel: 'Cartão & Recorrente',
    description: 'Assinaturas recorrentes com cartão global e boleto via Stripe Checkout.',
    feePercent: 3.99,
    fixedFeeBRL: 0.39,
    credentialEnvKeys: ['STRIPE_SECRET_KEY'],
    webhookEnvKey: 'STRIPE_WEBHOOK_SECRET',
    webhookPath: '/api/billing/webhooks/stripe',
    webhookPanelLabel: 'Stripe',
    planIdLabel: 'Stripe price_...',
    planIdPlaceholder: 'price_...',
    checkoutLabel: 'Stripe Checkout (Cartão/Recorrente)',
    supportsPix: false,
    supportsCard: true,
    supportsBoleto: true,
    supportsWallet: false,
    supportsCrypto: false,
  },
  mercadopago: {
    id: 'mercadopago',
    name: 'Mercado Pago',
    shortLabel: 'Mercado Pago',
    category: 'card_pix',
    categoryLabel: 'Cartão & PIX',
    description: 'PIX imediato, cartão parcelado e boleto no Brasil com confirmação automática.',
    feePercent: 2.99,
    fixedFeeBRL: 0,
    credentialEnvKeys: ['MERCADOPAGO_ACCESS_TOKEN'],
    webhookEnvKey: 'MERCADOPAGO_WEBHOOK_SECRET',
    webhookPath: '/api/billing/webhooks/mercadopago',
    webhookPanelLabel: 'Mercado Pago',
    planIdLabel: 'Mercado Pago Plan ID — opcional',
    planIdPlaceholder: 'auto',
    checkoutLabel: 'Mercado Pago (PIX/Cartão)',
    supportsPix: true,
    supportsCard: true,
    supportsBoleto: true,
    supportsWallet: false,
    supportsCrypto: false,
  },
  google_pay: {
    id: 'google_pay',
    name: 'Google Pay (GPay)',
    shortLabel: 'Google Pay',
    category: 'wallet',
    categoryLabel: 'Carteira Digital',
    description: 'Pagamento rápido em 1 toque via Google Pay (tokenizado com Stripe/gateway).',
    feePercent: 3.49,
    fixedFeeBRL: 0.39,
    credentialEnvKeys: ['GOOGLE_PAY_MERCHANT_ID'],
    webhookEnvKey: 'GOOGLE_PAY_WEBHOOK_SECRET',
    webhookPath: '/api/billing/webhooks/google_pay',
    webhookPanelLabel: 'Google Pay Business Console',
    planIdLabel: 'Stripe/Merchant Price ID — opcional',
    planIdPlaceholder: 'price_...',
    checkoutLabel: 'Google Pay (GPay)',
    supportsPix: false,
    supportsCard: true,
    supportsBoleto: false,
    supportsWallet: true,
    supportsCrypto: false,
  },
  apple_pay: {
    id: 'apple_pay',
    name: 'Apple Pay',
    shortLabel: 'Apple Pay',
    category: 'wallet',
    categoryLabel: 'Carteira Digital',
    description: 'Checkout expresso via Face ID / Touch ID em Safari e iOS (merchant verificado).',
    feePercent: 3.49,
    fixedFeeBRL: 0.39,
    credentialEnvKeys: ['APPLE_PAY_MERCHANT_ID'],
    webhookEnvKey: 'APPLE_PAY_WEBHOOK_SECRET',
    webhookPath: '/api/billing/webhooks/apple_pay',
    webhookPanelLabel: 'Apple Developer / Stripe',
    planIdLabel: 'Stripe/Merchant Price ID — opcional',
    planIdPlaceholder: 'price_...',
    checkoutLabel: 'Apple Pay',
    supportsPix: false,
    supportsCard: true,
    supportsBoleto: false,
    supportsWallet: true,
    supportsCrypto: false,
  },
  paypal: {
    id: 'paypal',
    name: 'PayPal',
    shortLabel: 'PayPal',
    category: 'wallet',
    categoryLabel: 'Carteira Digital',
    description: 'Checkout internacional via PayPal Orders v2 com saldo PayPal ou cartão.',
    feePercent: 4.99,
    fixedFeeBRL: 0.6,
    credentialEnvKeys: ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET'],
    webhookEnvKey: 'PAYPAL_WEBHOOK_ID',
    webhookPath: '/api/billing/webhooks/paypal',
    webhookPanelLabel: 'PayPal Developer',
    planIdLabel: 'PayPal Plan ID (P-...) — opcional',
    planIdPlaceholder: 'P-...',
    checkoutLabel: 'PayPal (Saldo/Cartão Global)',
    supportsPix: false,
    supportsCard: true,
    supportsBoleto: false,
    supportsWallet: true,
    supportsCrypto: false,
  },
  binance_pay: {
    id: 'binance_pay',
    name: 'Binance Pay',
    shortLabel: 'Binance Pay',
    category: 'crypto',
    categoryLabel: 'Cripto & Web3',
    description: 'Cobranças cripto instantâneas (USDT/USDC/BNB) via Binance Pay API v3.',
    feePercent: 1.0,
    fixedFeeBRL: 0,
    credentialEnvKeys: ['BINANCE_PAY_API_KEY', 'BINANCE_PAY_SECRET_KEY'],
    webhookEnvKey: 'BINANCE_PAY_WEBHOOK_SECRET',
    webhookPath: '/api/billing/webhooks/binance_pay',
    webhookPanelLabel: 'Binance Pay Merchant',
    planIdLabel: 'SKU / ID interno do plano — opcional',
    planIdPlaceholder: 'zapsaas-pro',
    checkoutLabel: 'Binance Pay (USDT/Cripto)',
    supportsPix: false,
    supportsCard: false,
    supportsBoleto: false,
    supportsWallet: false,
    supportsCrypto: true,
    defaultTokens: ['USDT', 'USDC', 'BNB'],
  },
  web3: {
    id: 'web3',
    name: 'Web3 / Carteira On-Chain',
    shortLabel: 'Web3',
    category: 'crypto',
    categoryLabel: 'Cripto & Web3',
    description: 'Recebimento direto em carteira EVM (Polygon, Base, Arbitrum, BNB Chain, Ethereum).',
    feePercent: 0.5,
    fixedFeeBRL: 0,
    credentialEnvKeys: ['WEB3_TREASURY_ADDRESS'],
    webhookEnvKey: 'WEB3_WEBHOOK_SECRET',
    webhookPath: '/api/billing/webhooks/web3',
    webhookPanelLabel: 'Monitor On-Chain (Alchemy/Moralis)',
    planIdLabel: 'Referência on-chain do plano — opcional',
    planIdPlaceholder: 'plan-pro-v1',
    checkoutLabel: 'Web3 (MetaMask / WalletConnect)',
    supportsPix: false,
    supportsCard: false,
    supportsBoleto: false,
    supportsWallet: false,
    supportsCrypto: true,
    defaultNetworks: ['Polygon', 'Base', 'Arbitrum', 'BNB Chain', 'Ethereum'],
    defaultTokens: ['USDT', 'USDC', 'ETH', 'POL', 'BNB'],
  },
};

export const BILLING_GATEWAY_LABELS: Record<BillingGatewayId, string> = {
  stripe: 'Stripe',
  mercadopago: 'Mercado Pago',
  google_pay: 'Google Pay',
  apple_pay: 'Apple Pay',
  paypal: 'PayPal',
  binance_pay: 'Binance Pay',
  web3: 'Web3 / Cripto',
  manual_pix: 'PIX Manual',
};

export const BILLING_GATEWAY_OPTION_LABELS: Record<BillingGatewayId, string> = {
  stripe: 'Stripe (Cartão/Recorrente)',
  mercadopago: 'Mercado Pago (PIX/Cartão)',
  google_pay: 'Google Pay (GPay)',
  apple_pay: 'Apple Pay',
  paypal: 'PayPal (Global)',
  binance_pay: 'Binance Pay (USDT/Cripto)',
  web3: 'Web3 / On-Chain (EVM)',
  manual_pix: 'PIX Manual Direto (Taxa 0%)',
};

export function isExternalGatewayId(value: unknown): value is ExternalGatewayId {
  return (
    typeof value === 'string' &&
    (EXTERNAL_GATEWAY_IDS as readonly string[]).includes(value)
  );
}

export function isBillingGatewayId(value: unknown): value is BillingGatewayId {
  return (
    typeof value === 'string' &&
    (ALL_BILLING_GATEWAY_IDS as readonly string[]).includes(value)
  );
}

export function isValidWeb3Address(address: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(address.trim());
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
  whatsapp?: string;
  city?: string;
  source?: 'admin' | 'self_service';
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
  if (gateway === 'manual_pix') return 0;
  const meta = PAYMENT_GATEWAY_META[gateway];
  if (!meta) return 0;
  return roundCurrency((grossAmountBRL * meta.feePercent) / 100 + meta.fixedFeeBRL);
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

function escapeBillingCsvCell(raw: unknown): string {
  let str = String(raw ?? '').replace(/\r?\n/g, ' ').trim();
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",;\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function normalizeBillingSearch(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export interface BillingTransactionFilterOptions {
  search?: string;
  status?: 'todos' | TransactionStatus;
  gateway?: 'todos' | BillingGatewayId;
}

export function filterBillingTransactions(
  transactions: readonly BillingTransactionRecord[],
  options: BillingTransactionFilterOptions = {},
): BillingTransactionRecord[] {
  const q = normalizeBillingSearch(options.search ?? '');
  const status = options.status ?? 'todos';
  const gateway = options.gateway ?? 'todos';

  return transactions.filter((tx) => {
    if (status !== 'todos' && tx.status !== status) return false;
    if (gateway !== 'todos' && tx.gateway !== gateway) return false;
    if (!q) return true;
    const haystack = normalizeBillingSearch(
      [
        tx.id,
        tx.companyName,
        tx.externalRef,
        tx.planId,
        tx.partnerName ?? '',
        tx.note ?? '',
      ].join(' '),
    );
    return haystack.includes(q);
  });
}

export interface FilteredTransactionsSummary {
  count: number;
  grossBRL: number;
  feesBRL: number;
  commissionsBRL: number;
  netBRL: number;
  paidCount: number;
  pendingCount: number;
}

export function computeFilteredTransactionsSummary(
  transactions: readonly BillingTransactionRecord[],
): FilteredTransactionsSummary {
  let grossBRL = 0;
  let feesBRL = 0;
  let commissionsBRL = 0;
  let netBRL = 0;
  let paidCount = 0;
  let pendingCount = 0;

  for (const tx of transactions) {
    if (tx.status === 'pago') {
      paidCount += 1;
      grossBRL += tx.grossAmountBRL;
      feesBRL += tx.gatewayFeeBRL;
      commissionsBRL += tx.commissionAmountBRL;
      netBRL += tx.netAmountBRL;
    } else if (tx.status === 'pendente') {
      pendingCount += 1;
    }
  }

  return {
    count: transactions.length,
    grossBRL: roundCurrency(grossBRL),
    feesBRL: roundCurrency(feesBRL),
    commissionsBRL: roundCurrency(commissionsBRL),
    netBRL: roundCurrency(netBRL),
    paidCount,
    pendingCount,
  };
}

export function filterCommissions(
  commissions: readonly CommissionRecord[],
  options: { search?: string; status?: 'todas' | CommissionStatus } = {},
): CommissionRecord[] {
  const q = normalizeBillingSearch(options.search ?? '');
  const status = options.status ?? 'todas';

  return commissions.filter((comm) => {
    if (status !== 'todas' && comm.status !== status) return false;
    if (!q) return true;
    const haystack = normalizeBillingSearch(
      [comm.partnerName, comm.referralCode, comm.companyName, comm.transactionId].join(' '),
    );
    return haystack.includes(q);
  });
}

export function filterPartners(
  partners: readonly PartnerAffiliateRecord[],
  options: { search?: string; status?: 'todos' | PartnerStatus } = {},
): PartnerAffiliateRecord[] {
  const q = normalizeBillingSearch(options.search ?? '');
  const status = options.status ?? 'todos';

  return partners.filter((p) => {
    if (status !== 'todos' && p.status !== status) return false;
    if (!q) return true;
    const haystack = normalizeBillingSearch(
      [p.name, p.email, p.referralCode, p.pixKey].join(' '),
    );
    return haystack.includes(q);
  });
}

export function evaluateCommissionTransition(
  current: CommissionStatus,
  next: CommissionStatus,
  force = false,
): { allowed: true } | { allowed: false; reason: string } {
  if (current === next) return { allowed: true };
  if (force) return { allowed: true };
  if (current === 'paga' && next !== 'paga') {
    return {
      allowed: false,
      reason: 'Esta comissão já foi paga. Confirme a ação forçada se precisar alterar o status.',
    };
  }
  if (current === 'cancelada' && next === 'paga') {
    return {
      allowed: false,
      reason: 'Não é possível pagar diretamente uma comissão cancelada. Reabra como pendente ou aprove primeiro.',
    };
  }
  return { allowed: true };
}

export type BulkCommissionAction = 'approve' | 'mark_paid' | 'cancel';
export const MAX_BULK_COMMISSION_IDS = 100;

export function bulkActionToCommissionStatus(action: BulkCommissionAction): CommissionStatus {
  if (action === 'approve') return 'aprovada';
  if (action === 'mark_paid') return 'paga';
  return 'cancelada';
}

export function validateBulkCommissionActionInput(
  raw: unknown,
):
  | { valid: true; data: { commissionIds: string[]; action: BulkCommissionAction; nextStatus: CommissionStatus; force: boolean } }
  | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Dados da ação em lote de comissões inválidos.' };
  }
  const body = raw as Record<string, unknown>;
  const action = String(body.action ?? '') as BulkCommissionAction;
  if (action !== 'approve' && action !== 'mark_paid' && action !== 'cancel') {
    return { valid: false, error: 'Ação em lote inválida. Use approve, mark_paid ou cancel.' };
  }
  if (!Array.isArray(body.commissionIds) || body.commissionIds.length === 0) {
    return { valid: false, error: 'Selecione pelo menos uma comissão.' };
  }
  const uniqueIds = Array.from(
    new Set(
      body.commissionIds
        .filter((v): v is string => typeof v === 'string')
        .map((v) => v.trim())
        .filter((v) => v.length > 0 && v.length <= 100),
    ),
  );
  if (uniqueIds.length === 0) {
    return { valid: false, error: 'Nenhum ID de comissão válido foi informado.' };
  }
  if (uniqueIds.length > MAX_BULK_COMMISSION_IDS) {
    return {
      valid: false,
      error: `Execute ações em lote para no máximo ${MAX_BULK_COMMISSION_IDS} comissões por vez.`,
    };
  }
  return {
    valid: true,
    data: {
      commissionIds: uniqueIds,
      action,
      nextStatus: bulkActionToCommissionStatus(action),
      force: Boolean(body.force),
    },
  };
}

export function buildCommissionsCsv(commissions: readonly CommissionRecord[]): string {
  const headers = [
    'ID',
    'Data',
    'Parceiro',
    'Codigo',
    'TenantOrigem',
    'TransacaoID',
    'BaseBRL',
    'TaxaPercent',
    'ComissaoBRL',
    'Status',
    'PagoEm',
  ];
  const rows = commissions.map((c) =>
    [
      c.id,
      c.createdAt,
      c.partnerName,
      c.referralCode,
      c.companyName,
      c.transactionId,
      c.baseAmountBRL.toFixed(2),
      c.ratePercent,
      c.commissionAmountBRL.toFixed(2),
      c.status,
      c.paidAt ?? '',
    ]
      .map(escapeBillingCsvCell)
      .join(','),
  );
  return `\uFEFF${headers.join(',')}\r\n${rows.join('\r\n')}\r\n`;
}

export function buildPartnersCsv(
  partners: readonly PartnerAffiliateRecord[],
  commissions: readonly CommissionRecord[],
): string {
  const headers = [
    'ID',
    'Nome',
    'Email',
    'CodigoIndicacao',
    'TaxaPercent',
    'ChavePIX',
    'Status',
    'TotalGeradoBRL',
    'TotalPagoBRL',
    'CriadoEm',
  ];
  const rows = partners.map((p) => {
    let generated = 0;
    let paid = 0;
    for (const c of commissions) {
      if (c.partnerId !== p.id) continue;
      if (c.status !== 'cancelada') generated += c.commissionAmountBRL;
      if (c.status === 'paga') paid += c.commissionAmountBRL;
    }
    return [
      p.id,
      p.name,
      p.email,
      p.referralCode,
      p.commissionRatePercent,
      p.pixKey,
      p.status,
      roundCurrency(generated).toFixed(2),
      roundCurrency(paid).toFixed(2),
      p.createdAt,
    ]
      .map(escapeBillingCsvCell)
      .join(',');
  });
  return `\uFEFF${headers.join(',')}\r\n${rows.join('\r\n')}\r\n`;
}

