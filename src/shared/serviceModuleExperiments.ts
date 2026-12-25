export type ServiceModuleId = 'contabilidade';

export type ServiceFulfillmentMode = 'in_house' | 'partner_bridge';

export type ServiceExperimentMode =
  | 'in_house_only'
  | 'partner_bridge_only'
  | 'ab_test';

export type TaxRegimeType = 'mei' | 'simples' | 'lucro_presumido' | 'nao_sei';

export type ServiceSubscriptionStatus =
  | 'solicitado'
  | 'em_triagem'
  | 'ativo'
  | 'cancelado';

export interface InHouseServiceConfig {
  offerTitle: string;
  offerSubtitle: string;
  monthlyPriceBRL: number;
  fixedMonthlyCostBRL: number;
  variableCostPerTenantBRL: number;
  leadAccountantName: string;
  leadAccountantCrc: string;
  maxTenantsPerAccountant: number;
  includedFeatures: string[];
}

export interface PartnerBridgeServiceConfig {
  offerTitle: string;
  offerSubtitle: string;
  partnerMonthlyPriceBRL: number;
  platformCommissionPercent: number;
  payoutReleaseDays: number;
  includedFeatures: string[];
}

export interface ServicePartnerFirm {
  id: string;
  moduleId: ServiceModuleId;
  name: string;
  crcOrLicense: string;
  city: string;
  whatsapp: string;
  specialties: string[];
  active: boolean;
  createdAt: string;
}

export interface ServiceModuleConfig {
  id: ServiceModuleId;
  name: string;
  categoryLabel: string;
  enabled: boolean;
  experimentMode: ServiceExperimentMode;
  /** Percentage of tenants routed to in_house when experimentMode === 'ab_test' (0..100). */
  inHouseSplitPercent: number;
  experimentStartedAt: string;
  inHouse: InHouseServiceConfig;
  partnerBridge: PartnerBridgeServiceConfig;
}

export interface ServiceModuleImpression {
  moduleId: ServiceModuleId;
  tenantId: string;
  mode: ServiceFulfillmentMode;
  recordedAt: string;
}

export interface ServiceModuleSubscription {
  id: string;
  moduleId: ServiceModuleId;
  tenantId: string;
  companyName: string;
  assignedMode: ServiceFulfillmentMode;
  status: ServiceSubscriptionStatus;
  taxRegime: TaxRegimeType;
  cnpjMasked: string;
  contactWhatsapp: string;
  notes: string;
  /** Snapshot of economics locked on server at subscription creation */
  monthlyPriceBRL: number;
  platformGrossRevenueBRL: number;
  variableCostBRL: number;
  commissionPercentSnapshot: number;
  assignedPartnerId?: string;
  assignedPartnerName?: string;
  assignedInternalLead?: string;
  createdAt: string;
  updatedAt: string;
  activatedAt?: string;
}

export interface ServiceModulesState {
  version: 1;
  modules: ServiceModuleConfig[];
  partners: ServicePartnerFirm[];
  overrides: Record<string, ServiceFulfillmentMode>; // key: `${moduleId}:${tenantId}`
  impressions: ServiceModuleImpression[];
  subscriptions: ServiceModuleSubscription[];
}

export interface CohortScorecard {
  mode: ServiceFulfillmentMode;
  label: string;
  impressionsCount: number;
  leadsCount: number;
  activeCount: number;
  cancelledCount: number;
  conversionRatePercent: number;
  grossContractedValueBRL: number;
  platformGrossRevenueBRL: number;
  fixedCostAllocatedBRL: number;
  variableCostTotalBRL: number;
  netMonthlyProfitBRL: number;
  netMarginPercent: number;
  profitPerActiveTenantBRL: number;
}

export interface ExperimentComparisonSummary {
  moduleId: ServiceModuleId;
  experimentMode: ServiceExperimentMode;
  inHouse: CohortScorecard;
  partnerBridge: CohortScorecard;
  /** Active tenants needed for in_house net profit to beat partner_bridge per-tenant commission */
  breakevenTenants: number | null;
  currentWinningMode: ServiceFulfillmentMode | 'tie';
  monthlyDeltaBRL: number;
  recommendationHeadline: string;
  recommendationDetail: string;
  sampleConfidenceNote: string;
}

export interface TenantServiceOfferPublic {
  moduleId: ServiceModuleId;
  name: string;
  categoryLabel: string;
  assignedMode: ServiceFulfillmentMode;
  offerTitle: string;
  offerSubtitle: string;
  monthlyPriceBRL: number;
  billingLabel: string;
  fulfillmentBadge: string;
  includedFeatures: string[];
  partnerOptions: Array<{ id: string; name: string; city: string }>;
  existingSubscription: {
    id: string;
    status: ServiceSubscriptionStatus;
    taxRegime: TaxRegimeType;
    monthlyPriceBRL: number;
    assignedPartnerName?: string;
    createdAt: string;
  } | null;
}

export const TAX_REGIME_LABELS: Record<TaxRegimeType, string> = {
  mei: 'MEI',
  simples: 'Simples Nacional',
  lucro_presumido: 'Lucro Presumido',
  nao_sei: 'Ainda não sei / Preciso avaliar',
};

export const SUBSCRIPTION_STATUS_LABELS: Record<ServiceSubscriptionStatus, string> = {
  solicitado: 'Solicitado',
  em_triagem: 'Em triagem',
  ativo: 'Ativo',
  cancelado: 'Cancelado',
};

function roundBRL(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Deterministic FNV-1a 32-bit hash so each tenant stays consistently in the same A/B bucket. */
export function computeDeterministicBucket(key: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % 100;
}

export function resolveTenantCohort(input: {
  module: Pick<ServiceModuleConfig, 'id' | 'experimentMode' | 'inHouseSplitPercent'>;
  tenantId: string;
  overrides?: Record<string, ServiceFulfillmentMode>;
}): ServiceFulfillmentMode {
  const overrideKey = `${input.module.id}:${input.tenantId}`;
  const manual = input.overrides?.[overrideKey];
  if (manual === 'in_house' || manual === 'partner_bridge') {
    return manual;
  }
  if (input.module.experimentMode === 'in_house_only') return 'in_house';
  if (input.module.experimentMode === 'partner_bridge_only') return 'partner_bridge';

  const split = Math.max(0, Math.min(100, Math.round(input.module.inHouseSplitPercent)));
  if (split === 0) return 'partner_bridge';
  if (split === 100) return 'in_house';
  const bucket = computeDeterministicBucket(overrideKey);
  return bucket < split ? 'in_house' : 'partner_bridge';
}

export function computeBreakevenTenants(module: ServiceModuleConfig): number | null {
  const inHouseUnitNet =
    module.inHouse.monthlyPriceBRL - module.inHouse.variableCostPerTenantBRL;
  const bridgeUnitNet =
    (module.partnerBridge.partnerMonthlyPriceBRL *
      module.partnerBridge.platformCommissionPercent) /
    100;
  const unitAdvantage = inHouseUnitNet - bridgeUnitNet;
  const fixedCost = Math.max(0, module.inHouse.fixedMonthlyCostBRL);

  if (fixedCost === 0) {
    return unitAdvantage >= 0 ? 0 : null;
  }
  if (unitAdvantage <= 0) {
    return null;
  }
  return Math.ceil(fixedCost / unitAdvantage);
}

export function computeModuleExperimentScorecard(
  module: ServiceModuleConfig,
  impressions: ServiceModuleImpression[],
  subscriptions: ServiceModuleSubscription[],
): ExperimentComparisonSummary {
  const moduleImpressions = impressions.filter((i) => i.moduleId === module.id);
  const moduleSubs = subscriptions.filter((s) => s.moduleId === module.id);

  const buildCohort = (mode: ServiceFulfillmentMode): CohortScorecard => {
    const modeImpressions = moduleImpressions.filter((i) => i.mode === mode);
    const modeSubs = moduleSubs.filter((s) => s.assignedMode === mode);
    const activeSubs = modeSubs.filter((s) => s.status === 'ativo');
    const cancelledSubs = modeSubs.filter((s) => s.status === 'cancelado');

    const grossContractedValueBRL = roundBRL(
      activeSubs.reduce((sum, s) => sum + s.monthlyPriceBRL, 0),
    );
    const platformGrossRevenueBRL = roundBRL(
      activeSubs.reduce((sum, s) => sum + s.platformGrossRevenueBRL, 0),
    );
    const variableCostTotalBRL = roundBRL(
      activeSubs.reduce((sum, s) => sum + s.variableCostBRL, 0),
    );
    // In-house carries fixed monthly payroll as soon as the cohort is active/tested,
    // even if there are only a few paying tenants — reflecting real financial risk.
    const fixedCostAllocatedBRL =
      mode === 'in_house' &&
      (module.experimentMode !== 'partner_bridge_only' || activeSubs.length > 0)
        ? roundBRL(module.inHouse.fixedMonthlyCostBRL)
        : 0;

    const netMonthlyProfitBRL = roundBRL(
      platformGrossRevenueBRL - fixedCostAllocatedBRL - variableCostTotalBRL,
    );
    const netMarginPercent =
      platformGrossRevenueBRL > 0
        ? roundBRL((netMonthlyProfitBRL / platformGrossRevenueBRL) * 100)
        : netMonthlyProfitBRL < 0
          ? -100
          : 0;
    const profitPerActiveTenantBRL =
      activeSubs.length > 0
        ? roundBRL(netMonthlyProfitBRL / activeSubs.length)
        : 0;

    const conversionRatePercent =
      modeImpressions.length > 0
        ? roundBRL((modeSubs.length / modeImpressions.length) * 100)
        : 0;

    return {
      mode,
      label: mode === 'in_house' ? 'Operação Própria' : 'Ponte / Comissão',
      impressionsCount: modeImpressions.length,
      leadsCount: modeSubs.length,
      activeCount: activeSubs.length,
      cancelledCount: cancelledSubs.length,
      conversionRatePercent,
      grossContractedValueBRL,
      platformGrossRevenueBRL,
      fixedCostAllocatedBRL,
      variableCostTotalBRL,
      netMonthlyProfitBRL,
      netMarginPercent,
      profitPerActiveTenantBRL,
    };
  };

  const inHouse = buildCohort('in_house');
  const partnerBridge = buildCohort('partner_bridge');
  const breakevenTenants = computeBreakevenTenants(module);

  const delta = roundBRL(inHouse.netMonthlyProfitBRL - partnerBridge.netMonthlyProfitBRL);
  let currentWinningMode: ServiceFulfillmentMode | 'tie' = 'tie';
  if (delta > 0.01) currentWinningMode = 'in_house';
  else if (delta < -0.01) currentWinningMode = 'partner_bridge';

  const totalLeads = inHouse.leadsCount + partnerBridge.leadsCount;
  const sampleConfidenceNote =
    totalLeads < 10
      ? `Amostra inicial (${totalLeads} solicitações). Recomendamos acumular pelo menos 15–20 leads em cada modalidade antes de decidir em definitivo.`
      : `Amostra em evolução (${totalLeads} solicitações registradas nos dois fluxos).`;

  const formatBRL = (v: number) =>
    v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  let recommendationHeadline = 'Empate financeiro no volume atual';
  let recommendationDetail =
    'Acompanhe conversão e cancelamentos pelos próximos ciclos antes de desativar qualquer modalidade.';

  if (currentWinningMode === 'partner_bridge') {
    recommendationHeadline = `Ponte / Comissão lidera por ${formatBRL(Math.abs(delta))}/mês`;
    recommendationDetail =
      breakevenTenants !== null
        ? `Sem folha fixa, a ponte protege seu caixa agora. Operação Própria só supera a comissão por cliente a partir de ${breakevenTenants} tenants ativos.`
        : 'Com a precificação e custos atuais, a ponte de comissão rende mais por tenant sem risco de folha fixa.';
  } else if (currentWinningMode === 'in_house') {
    recommendationHeadline = `Operação Própria lidera por ${formatBRL(delta)}/mês`;
    recommendationDetail =
      breakevenTenants !== null
        ? `Você já superou o ponto de equilíbrio estimado (${breakevenTenants} tenants). O lucro líquido compensa o custo fixo da equipe interna.`
        : 'Sua carteira própria está gerando margem líquida superior à comissão de intermediação.';
  }

  return {
    moduleId: module.id,
    experimentMode: module.experimentMode,
    inHouse,
    partnerBridge,
    breakevenTenants,
    currentWinningMode,
    monthlyDeltaBRL: Math.abs(delta),
    recommendationHeadline,
    recommendationDetail,
    sampleConfidenceNote,
  };
}

export function maskCnpjForDisplay(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return 'Não informado';
  if (digits.length === 14) {
    return `${digits.slice(0, 2)}.***.***/${digits.slice(8, 12)}-${digits.slice(12)}`;
  }
  if (digits.length >= 6) {
    return `${digits.slice(0, 2)}***${digits.slice(-2)}`;
  }
  return 'Informado';
}

export function buildTenantServiceOffer(input: {
  module: ServiceModuleConfig;
  assignedMode: ServiceFulfillmentMode;
  partners: ServicePartnerFirm[];
  existingSub: ServiceModuleSubscription | null;
}): TenantServiceOfferPublic {
  const isInternal = input.assignedMode === 'in_house';
  const activePartners = input.partners
    .filter((p) => p.moduleId === input.module.id && p.active)
    .map((p) => ({ id: p.id, name: p.name, city: p.city }));

  return {
    moduleId: input.module.id,
    name: input.module.name,
    categoryLabel: input.module.categoryLabel,
    assignedMode: input.assignedMode,
    offerTitle: isInternal
      ? input.module.inHouse.offerTitle
      : input.module.partnerBridge.offerTitle,
    offerSubtitle: isInternal
      ? input.module.inHouse.offerSubtitle
      : input.module.partnerBridge.offerSubtitle,
    monthlyPriceBRL: isInternal
      ? input.module.inHouse.monthlyPriceBRL
      : input.module.partnerBridge.partnerMonthlyPriceBRL,
    billingLabel: isInternal
      ? 'Cobrança junto ao seu plano ZapSaaSPro'
      : 'Cobrança direta com o escritório parceiro',
    fulfillmentBadge: isInternal
      ? 'Atendimento Integrado'
      : 'Rede de Parceiros Homologados',
    includedFeatures: isInternal
      ? input.module.inHouse.includedFeatures
      : input.module.partnerBridge.includedFeatures,
    partnerOptions: isInternal ? [] : activePartners,
    existingSubscription: input.existingSub
      ? {
          id: input.existingSub.id,
          status: input.existingSub.status,
          taxRegime: input.existingSub.taxRegime,
          monthlyPriceBRL: input.existingSub.monthlyPriceBRL,
          assignedPartnerName: input.existingSub.assignedPartnerName,
          createdAt: input.existingSub.createdAt,
        }
      : null,
  };
}

export function sanitizeServiceModuleConfigPatch(
  raw: unknown,
  current: ServiceModuleConfig,
): { valid: true; next: ServiceModuleConfig } | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Payload de configuração inválido.' };
  }
  const body = raw as Record<string, unknown>;
  const validModes: ServiceExperimentMode[] = [
    'in_house_only',
    'partner_bridge_only',
    'ab_test',
  ];

  const experimentMode =
    typeof body.experimentMode === 'string' &&
    validModes.includes(body.experimentMode as ServiceExperimentMode)
      ? (body.experimentMode as ServiceExperimentMode)
      : current.experimentMode;

  const inHouseSplitPercent =
    body.inHouseSplitPercent !== undefined
      ? Math.max(0, Math.min(100, Math.round(Number(body.inHouseSplitPercent))))
      : current.inHouseSplitPercent;

  if (!Number.isFinite(inHouseSplitPercent)) {
    return { valid: false, error: 'Percentual do teste A/B inválido.' };
  }

  const enabled =
    typeof body.enabled === 'boolean' ? body.enabled : current.enabled;

  const inHouseRaw =
    body.inHouse && typeof body.inHouse === 'object'
      ? (body.inHouse as Record<string, unknown>)
      : {};
  const bridgeRaw =
    body.partnerBridge && typeof body.partnerBridge === 'object'
      ? (body.partnerBridge as Record<string, unknown>)
      : {};

  const num = (val: unknown, fallback: number, min: number, max: number) => {
    if (val === undefined || val === null || val === '') return fallback;
    const parsed = Number(val);
    if (!Number.isFinite(parsed)) return fallback;
    return roundBRL(Math.max(min, Math.min(max, parsed)));
  };

  const str = (val: unknown, fallback: string, maxLen: number) => {
    if (typeof val !== 'string') return fallback;
    const trimmed = val.trim();
    return trimmed ? trimmed.slice(0, maxLen) : fallback;
  };

  return {
    valid: true,
    next: {
      ...current,
      enabled,
      experimentMode,
      inHouseSplitPercent,
      inHouse: {
        ...current.inHouse,
        offerTitle: str(inHouseRaw.offerTitle, current.inHouse.offerTitle, 120),
        offerSubtitle: str(inHouseRaw.offerSubtitle, current.inHouse.offerSubtitle, 240),
        monthlyPriceBRL: num(inHouseRaw.monthlyPriceBRL, current.inHouse.monthlyPriceBRL, 49, 5000),
        fixedMonthlyCostBRL: num(
          inHouseRaw.fixedMonthlyCostBRL,
          current.inHouse.fixedMonthlyCostBRL,
          0,
          50000,
        ),
        variableCostPerTenantBRL: num(
          inHouseRaw.variableCostPerTenantBRL,
          current.inHouse.variableCostPerTenantBRL,
          0,
          3000,
        ),
        leadAccountantName: str(
          inHouseRaw.leadAccountantName,
          current.inHouse.leadAccountantName,
          100,
        ),
        leadAccountantCrc: str(
          inHouseRaw.leadAccountantCrc,
          current.inHouse.leadAccountantCrc,
          40,
        ),
        maxTenantsPerAccountant: Math.round(
          num(
            inHouseRaw.maxTenantsPerAccountant,
            current.inHouse.maxTenantsPerAccountant,
            1,
            500,
          ),
        ),
      },
      partnerBridge: {
        ...current.partnerBridge,
        offerTitle: str(bridgeRaw.offerTitle, current.partnerBridge.offerTitle, 120),
        offerSubtitle: str(bridgeRaw.offerSubtitle, current.partnerBridge.offerSubtitle, 240),
        partnerMonthlyPriceBRL: num(
          bridgeRaw.partnerMonthlyPriceBRL,
          current.partnerBridge.partnerMonthlyPriceBRL,
          49,
          5000,
        ),
        platformCommissionPercent: num(
          bridgeRaw.platformCommissionPercent,
          current.partnerBridge.platformCommissionPercent,
          1,
          60,
        ),
        payoutReleaseDays: Math.round(
          num(bridgeRaw.payoutReleaseDays, current.partnerBridge.payoutReleaseDays, 0, 60),
        ),
      },
    },
  };
}

export function validateTenantSubscriptionInput(
  raw: unknown,
):
  | {
      valid: true;
      data: {
        taxRegime: TaxRegimeType;
        cnpjRaw: string;
        contactWhatsapp: string;
        preferredPartnerId?: string;
        notes: string;
      };
    }
  | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Dados da solicitação inválidos.' };
  }
  const body = raw as Record<string, unknown>;
  const validRegimes: TaxRegimeType[] = ['mei', 'simples', 'lucro_presumido', 'nao_sei'];
  const taxRegime = validRegimes.includes(body.taxRegime as TaxRegimeType)
    ? (body.taxRegime as TaxRegimeType)
    : 'nao_sei';
  const cnpjRaw = typeof body.cnpj === 'string' ? body.cnpj.replace(/\D/g, '').slice(0, 14) : '';
  const contactWhatsapp =
    typeof body.contactWhatsapp === 'string'
      ? body.contactWhatsapp.replace(/\D/g, '').slice(0, 13)
      : '';
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 400) : '';
  const preferredPartnerId =
    typeof body.preferredPartnerId === 'string' && body.preferredPartnerId.trim()
      ? body.preferredPartnerId.trim().slice(0, 80)
      : undefined;

  if (contactWhatsapp.length < 10) {
    return { valid: false, error: 'Informe um WhatsApp válido com DDD para contato contábil.' };
  }
  if (cnpjRaw.length > 0 && cnpjRaw.length !== 14) {
    return { valid: false, error: 'Se informado, o CNPJ deve ter 14 dígitos.' };
  }

  return {
    valid: true,
    data: { taxRegime, cnpjRaw, contactWhatsapp, preferredPartnerId, notes },
  };
}

export function createSeedServiceModulesState(): ServiceModulesState {
  const now = new Date();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 24 * 3600 * 1000).toISOString();

  const accountingModule: ServiceModuleConfig = {
    id: 'contabilidade',
    name: 'Módulo Contador',
    categoryLabel: 'Contabilidade & Fiscal',
    enabled: true,
    experimentMode: 'ab_test',
    inHouseSplitPercent: 50,
    experimentStartedAt: daysAgo(21),
    inHouse: {
      offerTitle: 'Contabilidade Integrada ao seu Plano',
      offerSubtitle:
        'Abertura, emissão de guias, folha e balancete com nosso contador interno — tudo em uma única fatura.',
      monthlyPriceBRL: 297,
      fixedMonthlyCostBRL: 3500,
      variableCostPerTenantBRL: 65,
      leadAccountantName: 'Dr. Henrique Vasconcelos',
      leadAccountantCrc: 'CRC-SP 312490/O',
      maxTenantsPerAccountant: 35,
      includedFeatures: [
        'Atendimento direto com nossa equipe contábil dentro do painel',
        'Fechamento mensal do Simples Nacional ou MEI e guias no WhatsApp',
        'Emissão assistida de notas fiscais e revisão de pró-labore',
        'Cobrança unificada com sua assinatura ZapSaaSPro',
      ],
    },
    partnerBridge: {
      offerTitle: 'Conecte-se a um Escritório Contábil Parceiro',
      offerSubtitle:
        'Escolha um contador homologado na plataforma, negocie direto e mantenha suas entregas fiscais em dia.',
      partnerMonthlyPriceBRL: 249,
      platformCommissionPercent: 20,
      payoutReleaseDays: 7,
      includedFeatures: [
        'Curadoria de escritórios contábeis verificados na rede',
        'Sem fidelidade com a plataforma — contratação direta com o parceiro',
        'Envio organizado de faturamento e recibos pelo ZapSaaSPro',
        'Troca de escritório assistida se sua operação mudar de porte',
      ],
    },
  };

  const partners: ServicePartnerFirm[] = [
    {
      id: 'srv-partner-atlas',
      moduleId: 'contabilidade',
      name: 'Atlas Contábil Digital',
      crcOrLicense: 'CRC-SP 024810/O',
      city: 'São Paulo - SP',
      whatsapp: '11991002233',
      specialties: ['Simples Nacional', 'E-commerce', 'Delivery'],
      active: true,
      createdAt: daysAgo(30),
    },
    {
      id: 'srv-partner-prisma',
      moduleId: 'contabilidade',
      name: 'Prisma Fiscal & Saúde',
      crcOrLicense: 'CRC-MG 019442/O',
      city: 'Belo Horizonte - MG',
      whatsapp: '31994445566',
      specialties: ['Clínicas', 'Advogados', 'Lucro Presumido'],
      active: true,
      createdAt: daysAgo(18),
    },
  ];

  // Seed realistic initial A/B production traffic so the scorecard immediately illustrates the trade-off
  const impressions: ServiceModuleImpression[] = [];
  for (let i = 0; i < 18; i += 1) {
    impressions.push({
      moduleId: 'contabilidade',
      tenantId: `seed-ih-imp-${i}`,
      mode: 'in_house',
      recordedAt: daysAgo(20 - (i % 15)),
    });
  }
  for (let i = 0; i < 21; i += 1) {
    impressions.push({
      moduleId: 'contabilidade',
      tenantId: `seed-pb-imp-${i}`,
      mode: 'partner_bridge',
      recordedAt: daysAgo(20 - (i % 15)),
    });
  }

  const subscriptions: ServiceModuleSubscription[] = [
    {
      id: 'srv-sub-seed-1',
      moduleId: 'contabilidade',
      tenantId: 'seed-tenant-burger',
      companyName: 'Bistro da Esquina Delivery',
      assignedMode: 'in_house',
      status: 'ativo',
      taxRegime: 'simples',
      cnpjMasked: '38.***.***/0001-42',
      contactWhatsapp: '11988223311',
      notes: 'Precisa fechar DAS todo dia 15 e integrar notas do delivery.',
      monthlyPriceBRL: 297,
      platformGrossRevenueBRL: 297,
      variableCostBRL: 65,
      commissionPercentSnapshot: 0,
      assignedInternalLead: 'Dr. Henrique Vasconcelos',
      createdAt: daysAgo(16),
      updatedAt: daysAgo(14),
      activatedAt: daysAgo(14),
    },
    {
      id: 'srv-sub-seed-2',
      moduleId: 'contabilidade',
      tenantId: 'seed-tenant-barber',
      companyName: 'Barbearia Corte Fino',
      assignedMode: 'in_house',
      status: 'ativo',
      taxRegime: 'mei',
      cnpjMasked: '44.***.***/0001-19',
      contactWhatsapp: '11977334422',
      notes: 'Migrar de MEI para Simples ainda neste semestre.',
      monthlyPriceBRL: 297,
      platformGrossRevenueBRL: 297,
      variableCostBRL: 65,
      commissionPercentSnapshot: 0,
      assignedInternalLead: 'Dr. Henrique Vasconcelos',
      createdAt: daysAgo(11),
      updatedAt: daysAgo(9),
      activatedAt: daysAgo(9),
    },
    {
      id: 'srv-sub-seed-3',
      moduleId: 'contabilidade',
      tenantId: 'seed-tenant-clinic',
      companyName: 'Odonto Sorriso Paulista',
      assignedMode: 'partner_bridge',
      status: 'ativo',
      taxRegime: 'simples',
      cnpjMasked: '29.***.***/0001-88',
      contactWhatsapp: '11966445533',
      notes: 'Busca escritório especializado em clínicas odontológicas.',
      monthlyPriceBRL: 249,
      platformGrossRevenueBRL: roundBRL(249 * 0.2),
      variableCostBRL: 0,
      commissionPercentSnapshot: 20,
      assignedPartnerId: 'srv-partner-prisma',
      assignedPartnerName: 'Prisma Fiscal & Saúde',
      createdAt: daysAgo(14),
      updatedAt: daysAgo(12),
      activatedAt: daysAgo(12),
    },
    {
      id: 'srv-sub-seed-4',
      moduleId: 'contabilidade',
      tenantId: 'seed-tenant-auto',
      companyName: 'Studio Estética Lumina',
      assignedMode: 'partner_bridge',
      status: 'ativo',
      taxRegime: 'simples',
      cnpjMasked: '51.***.***/0001-04',
      contactWhatsapp: '31985554433',
      notes: 'Quer manter relação direta com contador parceiro sem fidelidade.',
      monthlyPriceBRL: 249,
      platformGrossRevenueBRL: roundBRL(249 * 0.2),
      variableCostBRL: 0,
      commissionPercentSnapshot: 20,
      assignedPartnerId: 'srv-partner-atlas',
      assignedPartnerName: 'Atlas Contábil Digital',
      createdAt: daysAgo(8),
      updatedAt: daysAgo(6),
      activatedAt: daysAgo(6),
    },
    {
      id: 'srv-sub-seed-5',
      moduleId: 'contabilidade',
      tenantId: 'seed-tenant-law',
      companyName: 'Oliveira Advocacia',
      assignedMode: 'partner_bridge',
      status: 'solicitado',
      taxRegime: 'lucro_presumido',
      cnpjMasked: '40.***.***/0001-67',
      contactWhatsapp: '21999112244',
      notes: 'Aguardando contato inicial para comparar honorários.',
      monthlyPriceBRL: 249,
      platformGrossRevenueBRL: roundBRL(249 * 0.2),
      variableCostBRL: 0,
      commissionPercentSnapshot: 20,
      assignedPartnerId: 'srv-partner-prisma',
      assignedPartnerName: 'Prisma Fiscal & Saúde',
      createdAt: daysAgo(2),
      updatedAt: daysAgo(2),
    },
  ];

  return {
    version: 1,
    modules: [accountingModule],
    partners,
    overrides: {},
    impressions,
    subscriptions,
  };
}
