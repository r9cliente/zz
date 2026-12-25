export type OnDemandTradeCategory =
  | 'restaurante_cozinha'
  | 'barbearia_beleza'
  | 'pintura_acabamento'
  | 'construcao_reforma'
  | 'limpeza_conservacao'
  | 'delivery_logistica'
  | 'eventos_recepcao'
  | 'comercio_balcao';

export type ShiftUrgency = 'urgente_hoje' | 'em_24h' | 'agendado';

export type ShiftRequestStatus =
  | 'aberto'
  | 'em_andamento'
  | 'concluido_retido'
  | 'em_disputa'
  | 'liberado'
  | 'reembolsado'
  | 'cancelado';

export type EscrowStatus =
  | 'aguardando_inicio'
  | 'em_garantia'
  | 'retido'
  | 'em_disputa'
  | 'liberado_auto'
  | 'liberado_manual'
  | 'reembolsado'
  | 'dividido';

export type EscrowLedgerType =
  | 'retencao_escrow'
  | 'liberacao_automatica'
  | 'liberacao_manual'
  | 'reembolso_empresa'
  | 'divisao_disputa'
  | 'disputa_aberta';

export type DisputeResolution = 'liberar_freela' | 'reembolsar_tenant' | 'dividir_50_50';

export interface OnDemandCategoryMeta {
  id: OnDemandTradeCategory;
  label: string;
  shortLabel: string;
  accentHex: string;
  examples: string[];
  suggestedRateBRL: number;
}

export const ON_DEMAND_CATEGORIES: OnDemandCategoryMeta[] = [
  {
    id: 'restaurante_cozinha',
    label: 'Restaurante & Cozinha',
    shortLabel: 'Restaurante',
    accentHex: '#f97316',
    examples: ['Garçom', 'Cozinheiro', 'Chapeiro', 'Auxiliar de cozinha', 'Caixa'],
    suggestedRateBRL: 180,
  },
  {
    id: 'barbearia_beleza',
    label: 'Barbearia & Beleza',
    shortLabel: 'Barbearia',
    accentHex: '#8b5cf6',
    examples: ['Barbeiro', 'Cabeleireiro', 'Manicure', 'Escovista', 'Recepcionista'],
    suggestedRateBRL: 220,
  },
  {
    id: 'pintura_acabamento',
    label: 'Pintura & Acabamento',
    shortLabel: 'Pintura',
    accentHex: '#0ea5e9',
    examples: ['Pintor', 'Texturizador', 'Gesseiro', 'Ajudante de pintura'],
    suggestedRateBRL: 240,
  },
  {
    id: 'construcao_reforma',
    label: 'Construção & Reforma',
    shortLabel: 'Construção',
    accentHex: '#eab308',
    examples: ['Pedreiro', 'Servente', 'Eletricista', 'Encanador', 'Azulejista'],
    suggestedRateBRL: 260,
  },
  {
    id: 'limpeza_conservacao',
    label: 'Limpeza & Conservação',
    shortLabel: 'Limpeza',
    accentHex: '#10b981',
    examples: ['Diarista', 'Auxiliar de limpeza', 'Pós-obra', 'Zelador'],
    suggestedRateBRL: 170,
  },
  {
    id: 'delivery_logistica',
    label: 'Delivery & Logística',
    shortLabel: 'Delivery',
    accentHex: '#ef4444',
    examples: ['Motoboy', 'Entregador', 'Ajudante de carga', 'Conferente'],
    suggestedRateBRL: 190,
  },
  {
    id: 'eventos_recepcao',
    label: 'Eventos & Recepção',
    shortLabel: 'Eventos',
    accentHex: '#ec4899',
    examples: ['Bartender', 'Recepcionista', 'Segurança', 'Copeira'],
    suggestedRateBRL: 200,
  },
  {
    id: 'comercio_balcao',
    label: 'Comércio & Balcão',
    shortLabel: 'Comércio',
    accentHex: '#14b8a6',
    examples: ['Vendedor', 'Repositor', 'Operador de caixa', 'Balconista'],
    suggestedRateBRL: 165,
  },
];

export const ON_DEMAND_CATEGORY_MAP: Record<OnDemandTradeCategory, OnDemandCategoryMeta> =
  Object.fromEntries(ON_DEMAND_CATEGORIES.map((c) => [c.id, c])) as Record<
    OnDemandTradeCategory,
    OnDemandCategoryMeta
  >;

export const ALLOWED_ON_DEMAND_CATEGORIES = new Set<OnDemandTradeCategory>(
  ON_DEMAND_CATEGORIES.map((c) => c.id),
);

export interface FreelanceEscrowConfig {
  enabled: boolean;
  allowPublicListing: boolean;
  holdDays: number;
  autoReleaseEnabled: boolean;
  platformFeePercent: number;
  minShiftRateBRL: number;
  maxWorkersPerRequest: number;
  requireContactVerification: boolean;
  updatedAt: string;
}

export const DEFAULT_FREELANCE_ESCROW_CONFIG: FreelanceEscrowConfig = {
  enabled: true,
  allowPublicListing: true,
  holdDays: 3,
  autoReleaseEnabled: true,
  platformFeePercent: 10,
  minShiftRateBRL: 60,
  maxWorkersPerRequest: 20,
  requireContactVerification: true,
  updatedAt: new Date().toISOString(),
};

export interface ShiftWorkerApplication {
  id: string;
  shiftId: string;
  workerName: string;
  workerRole: string;
  workerPhone: string;
  workerCity: string;
  applicantTenantId?: string;
  experienceNote: string;
  status: 'pendente' | 'aceito' | 'recusado';
  createdAt: string;
}

export interface ShiftRequestRecord {
  id: string;
  ownerTenantId: string;
  tenantName: string;
  category: OnDemandTradeCategory;
  roleTitle: string;
  description: string;
  quantityNeeded: number;
  acceptedCount: number;
  ratePerWorkerBRL: number;
  grossTotalBRL: number;
  platformFeePercent: number;
  platformFeeBRL: number;
  netPayoutBRL: number;
  shiftDate: string;
  shiftHours: string;
  city: string;
  neighborhood: string;
  urgency: ShiftUrgency;
  status: ShiftRequestStatus;
  escrowStatus: EscrowStatus;
  holdDaysApplied: number;
  completedAt?: string;
  holdReleaseAt?: string;
  releasedAt?: string;
  dispute?: {
    openedBy: 'empresa' | 'freela';
    openedByName: string;
    reason: string;
    openedAt: string;
    resolvedAt?: string;
    resolution?: DisputeResolution;
    adminNote?: string;
  };
  applicationsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface EscrowLedgerEntry {
  id: string;
  shiftId: string;
  shiftTitle: string;
  tenantName: string;
  type: EscrowLedgerType;
  grossAmountBRL: number;
  platformFeeBRL: number;
  netToWorkersBRL: number;
  note: string;
  createdAt: string;
}

export interface PublicFreelanceState {
  version: 1;
  config: FreelanceEscrowConfig;
  shifts: ShiftRequestRecord[];
  applications: ShiftWorkerApplication[];
  ledger: EscrowLedgerEntry[];
  updatedAt: string;
}

export function sanitizeEscrowConfigInput(
  current: FreelanceEscrowConfig,
  patch: Record<string, unknown>,
  nowIso = new Date().toISOString(),
): { ok: true; config: FreelanceEscrowConfig } | { ok: false; error: string } {
  const holdDaysRaw = patch.holdDays !== undefined ? Number(patch.holdDays) : current.holdDays;
  if (!Number.isFinite(holdDaysRaw) || holdDaysRaw < 1 || holdDaysRaw > 30) {
    return { ok: false, error: 'O prazo de retenção deve estar entre 1 e 30 dias.' };
  }

  const feeRaw =
    patch.platformFeePercent !== undefined ? Number(patch.platformFeePercent) : current.platformFeePercent;
  if (!Number.isFinite(feeRaw) || feeRaw < 0 || feeRaw > 30) {
    return { ok: false, error: 'A taxa da plataforma deve estar entre 0% e 30%.' };
  }

  const minRateRaw =
    patch.minShiftRateBRL !== undefined ? Number(patch.minShiftRateBRL) : current.minShiftRateBRL;
  if (!Number.isFinite(minRateRaw) || minRateRaw < 20 || minRateRaw > 2000) {
    return { ok: false, error: 'O valor mínimo por diária deve estar entre R$ 20 e R$ 2.000.' };
  }

  const maxWorkersRaw =
    patch.maxWorkersPerRequest !== undefined
      ? Number(patch.maxWorkersPerRequest)
      : current.maxWorkersPerRequest;
  if (!Number.isFinite(maxWorkersRaw) || maxWorkersRaw < 1 || maxWorkersRaw > 50) {
    return { ok: false, error: 'O máximo de colaboradores por chamado deve ficar entre 1 e 50.' };
  }

  return {
    ok: true,
    config: {
      enabled: typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled,
      allowPublicListing:
        typeof patch.allowPublicListing === 'boolean'
          ? patch.allowPublicListing
          : current.allowPublicListing,
      holdDays: Math.round(holdDaysRaw),
      autoReleaseEnabled:
        typeof patch.autoReleaseEnabled === 'boolean'
          ? patch.autoReleaseEnabled
          : current.autoReleaseEnabled,
      platformFeePercent: Number(feeRaw.toFixed(1)),
      minShiftRateBRL: Math.round(minRateRaw),
      maxWorkersPerRequest: Math.round(maxWorkersRaw),
      requireContactVerification:
        typeof patch.requireContactVerification === 'boolean'
          ? patch.requireContactVerification
          : current.requireContactVerification,
      updatedAt: nowIso,
    },
  };
}

export function calculateShiftEscrowAmounts(
  quantityNeeded: number,
  ratePerWorkerBRL: number,
  platformFeePercent: number,
): {
  grossTotalBRL: number;
  platformFeeBRL: number;
  netPayoutBRL: number;
} {
  const qty = Math.max(1, Math.round(quantityNeeded));
  const rate = Math.max(0, Number(ratePerWorkerBRL));
  const feePct = Math.max(0, Math.min(30, Number(platformFeePercent)));
  const grossTotalBRL = Number((qty * rate).toFixed(2));
  const platformFeeBRL = Number(((grossTotalBRL * feePct) / 100).toFixed(2));
  const netPayoutBRL = Number((grossTotalBRL - platformFeeBRL).toFixed(2));
  return { grossTotalBRL, platformFeeBRL, netPayoutBRL };
}

export function computeHoldReleaseIso(fromIso: string, holdDays: number): string {
  const baseMs = Date.parse(fromIso);
  const safeDays = Math.max(1, Math.min(30, Math.round(holdDays)));
  return new Date((Number.isFinite(baseMs) ? baseMs : Date.now()) + safeDays * 86_400_000).toISOString();
}

export function getEscrowCountdownLabel(holdReleaseAt?: string, nowMs = Date.now()): string {
  if (!holdReleaseAt) return '';
  const targetMs = Date.parse(holdReleaseAt);
  if (!Number.isFinite(targetMs)) return '';
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) return 'Pronto para liberação';
  const totalHours = Math.ceil(diffMs / 3_600_000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) return `${days}d ${hours}h restantes`;
  return `${hours}h restantes`;
}

export function maskPhoneForPublic(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 6) return 'Contato protegido';
  return `(**) *****-${digits.slice(-4)}`;
}

export function isShiftDueForAutoRelease(
  shift: ShiftRequestRecord,
  config: FreelanceEscrowConfig,
  nowMs = Date.now(),
): boolean {
  if (!config.autoReleaseEnabled) return false;
  if (shift.escrowStatus !== 'retido') return false;
  if (shift.status !== 'concluido_retido') return false;
  if (shift.dispute && !shift.dispute.resolvedAt) return false;
  if (!shift.holdReleaseAt) return false;
  const releaseMs = Date.parse(shift.holdReleaseAt);
  return Number.isFinite(releaseMs) && nowMs >= releaseMs;
}

export function createSeedPublicFreelanceState(nowIso = new Date().toISOString()): PublicFreelanceState {
  const nowMs = Date.now();
  const hoursAgo = (h: number) => new Date(nowMs - h * 3_600_000).toISOString();
  const hoursAhead = (h: number) => new Date(nowMs + h * 3_600_000).toISOString();
  const todayStr = new Date(nowMs).toISOString().slice(0, 10);
  const tomorrowStr = new Date(nowMs + 86_400_000).toISOString().slice(0, 10);

  const feePct = DEFAULT_FREELANCE_ESCROW_CONFIG.platformFeePercent;

  const s1Amounts = calculateShiftEscrowAmounts(2, 180, feePct);
  const s2Amounts = calculateShiftEscrowAmounts(1, 220, feePct);
  const s3Amounts = calculateShiftEscrowAmounts(2, 240, feePct);
  const s4Amounts = calculateShiftEscrowAmounts(1, 260, feePct);
  const s5Amounts = calculateShiftEscrowAmounts(2, 170, feePct);

  const shifts: ShiftRequestRecord[] = [
    {
      id: 'shift_seed_1',
      ownerTenantId: 'tenant_seed_brasa',
      tenantName: 'Brasa Burger Paulista',
      category: 'restaurante_cozinha',
      roleTitle: '2 Auxiliares de Cozinha / Chapeiro (Emergência)',
      description:
        'Tivemos falta de 2 colaboradores no turno da noite. Precisamos de experiência com chapa e montagem rápida de pedidos delivery.',
      quantityNeeded: 2,
      acceptedCount: 1,
      ratePerWorkerBRL: 180,
      platformFeePercent: feePct,
      ...s1Amounts,
      shiftDate: todayStr,
      shiftHours: '18:00 às 00:00',
      city: 'São Paulo, SP',
      neighborhood: 'Bela Vista',
      urgency: 'urgente_hoje',
      status: 'aberto',
      escrowStatus: 'em_garantia',
      holdDaysApplied: 3,
      applicationsCount: 2,
      createdAt: hoursAgo(2),
      updatedAt: hoursAgo(1),
    },
    {
      id: 'shift_seed_2',
      ownerTenantId: 'tenant_seed_barber',
      tenantName: 'Barbearia Navalha Prime',
      category: 'barbearia_beleza',
      roleTitle: '1 Barbeiro Substituto (Degradê & Barboterapia)',
      description:
        'Nosso barbeiro titular precisou se ausentar amanhã. Agenda já preenchida com 11 clientes confirmados.',
      quantityNeeded: 1,
      acceptedCount: 0,
      ratePerWorkerBRL: 220,
      platformFeePercent: feePct,
      ...s2Amounts,
      shiftDate: tomorrowStr,
      shiftHours: '09:00 às 19:00',
      city: 'Curitiba, PR',
      neighborhood: 'Batel',
      urgency: 'em_24h',
      status: 'aberto',
      escrowStatus: 'em_garantia',
      holdDaysApplied: 3,
      applicationsCount: 1,
      createdAt: hoursAgo(5),
      updatedAt: hoursAgo(4),
    },
    {
      id: 'shift_seed_3',
      ownerTenantId: 'tenant_seed_obra',
      tenantName: 'Construtora Horizonte Sul',
      category: 'pintura_acabamento',
      roleTitle: '2 Pintores Profissionais para Sala Comercial',
      description:
        'Acabamento em massa corrida e 2 demãos de tinta acrílica em loja de 120m². Material já está no local.',
      quantityNeeded: 2,
      acceptedCount: 2,
      ratePerWorkerBRL: 240,
      platformFeePercent: feePct,
      ...s3Amounts,
      shiftDate: new Date(nowMs - 86_400_000).toISOString().slice(0, 10),
      shiftHours: '08:00 às 17:00',
      city: 'Belo Horizonte, MG',
      neighborhood: 'Savassi',
      urgency: 'agendado',
      status: 'concluido_retido',
      escrowStatus: 'retido',
      holdDaysApplied: 3,
      completedAt: hoursAgo(14),
      holdReleaseAt: hoursAhead(58),
      applicationsCount: 2,
      createdAt: hoursAgo(38),
      updatedAt: hoursAgo(14),
    },
    {
      id: 'shift_seed_4',
      ownerTenantId: 'tenant_seed_reforma',
      tenantName: 'Engenharia Alfa Reformas',
      category: 'construcao_reforma',
      roleTitle: '1 Eletricista para Quadro de Distribuição',
      description:
        'Revisão de disjuntores e troca de tomadas 220V em restaurante parceiro antes da vistoria.',
      quantityNeeded: 1,
      acceptedCount: 1,
      ratePerWorkerBRL: 260,
      platformFeePercent: feePct,
      ...s4Amounts,
      shiftDate: new Date(nowMs - 4 * 86_400_000).toISOString().slice(0, 10),
      shiftHours: '08:00 às 16:00',
      city: 'São Paulo, SP',
      neighborhood: 'Pinheiros',
      urgency: 'urgente_hoje',
      status: 'liberado',
      escrowStatus: 'liberado_auto',
      holdDaysApplied: 3,
      completedAt: hoursAgo(80),
      holdReleaseAt: hoursAgo(8),
      releasedAt: hoursAgo(8),
      applicationsCount: 1,
      createdAt: hoursAgo(96),
      updatedAt: hoursAgo(8),
    },
    {
      id: 'shift_seed_5',
      ownerTenantId: 'tenant_seed_clinica',
      tenantName: 'Clínica Sorriso Prime',
      category: 'limpeza_conservacao',
      roleTitle: '2 Diaristas para Limpeza Pós-Reforma',
      description:
        'Divergência no horário de saída informado pela equipe — em análise anti-fraude pelo Super Admin.',
      quantityNeeded: 2,
      acceptedCount: 2,
      ratePerWorkerBRL: 170,
      platformFeePercent: feePct,
      ...s5Amounts,
      shiftDate: new Date(nowMs - 2 * 86_400_000).toISOString().slice(0, 10),
      shiftHours: '09:00 às 17:00',
      city: 'Campinas, SP',
      neighborhood: 'Cambuí',
      urgency: 'em_24h',
      status: 'em_disputa',
      escrowStatus: 'em_disputa',
      holdDaysApplied: 3,
      completedAt: hoursAgo(30),
      holdReleaseAt: hoursAhead(42),
      dispute: {
        openedBy: 'empresa',
        openedByName: 'Clínica Sorriso Prime',
        reason: 'Uma das salas acordadas não foi finalizada antes do encerramento do turno.',
        openedAt: hoursAgo(20),
      },
      applicationsCount: 2,
      createdAt: hoursAgo(54),
      updatedAt: hoursAgo(20),
    },
  ];

  const applications: ShiftWorkerApplication[] = [
    {
      id: 'sapp_seed_1',
      shiftId: 'shift_seed_1',
      workerName: 'Diego Ferreira',
      workerRole: 'Chapeiro & Aux. de Cozinha',
      workerPhone: '11988112233',
      workerCity: 'São Paulo, SP',
      experienceNote: '4 anos em hamburguerias artesanais e preparo em chapa quente.',
      status: 'aceito',
      createdAt: hoursAgo(1.5),
    },
    {
      id: 'sapp_seed_2',
      shiftId: 'shift_seed_1',
      workerName: 'Carlos Eduardo',
      workerRole: 'Auxiliar de Cozinha',
      workerPhone: '11977445566',
      workerCity: 'São Paulo, SP',
      experienceNote: 'Disponível hoje à noite, moro a 15 minutos da Bela Vista.',
      status: 'pendente',
      createdAt: hoursAgo(1),
    },
    {
      id: 'sapp_seed_3',
      shiftId: 'shift_seed_2',
      workerName: 'Renato Moraes',
      workerRole: 'Barbeiro Profissional',
      workerPhone: '41999887766',
      workerCity: 'Curitiba, PR',
      experienceNote: '7 anos com degradê, navalhado e toalha quente. Levo kit próprio.',
      status: 'pendente',
      createdAt: hoursAgo(3),
    },
    {
      id: 'sapp_seed_4',
      shiftId: 'shift_seed_3',
      workerName: 'Marcos Pereira',
      workerRole: 'Pintor Acabamento',
      workerPhone: '31988001122',
      workerCity: 'Belo Horizonte, MG',
      experienceNote: 'Especialista em massa corrida, pintura acrílica e acabamento fino.',
      status: 'aceito',
      createdAt: hoursAgo(36),
    },
  ];

  const ledger: EscrowLedgerEntry[] = [
    {
      id: 'led_seed_1',
      shiftId: 'shift_seed_3',
      shiftTitle: '2 Pintores Profissionais para Sala Comercial',
      tenantName: 'Construtora Horizonte Sul',
      type: 'retencao_escrow',
      grossAmountBRL: s3Amounts.grossTotalBRL,
      platformFeeBRL: s3Amounts.platformFeeBRL,
      netToWorkersBRL: s3Amounts.netPayoutBRL,
      note: 'Pagamento retido por 3 dias após conclusão (proteção anti-fraude).',
      createdAt: hoursAgo(14),
    },
    {
      id: 'led_seed_2',
      shiftId: 'shift_seed_5',
      shiftTitle: '2 Diaristas para Limpeza Pós-Reforma',
      tenantName: 'Clínica Sorriso Prime',
      type: 'disputa_aberta',
      grossAmountBRL: s5Amounts.grossTotalBRL,
      platformFeeBRL: s5Amounts.platformFeeBRL,
      netToWorkersBRL: s5Amounts.netPayoutBRL,
      note: 'Liberação automática pausada até resolução do Super Admin.',
      createdAt: hoursAgo(20),
    },
    {
      id: 'led_seed_3',
      shiftId: 'shift_seed_4',
      shiftTitle: '1 Eletricista para Quadro de Distribuição',
      tenantName: 'Engenharia Alfa Reformas',
      type: 'liberacao_automatica',
      grossAmountBRL: s4Amounts.grossTotalBRL,
      platformFeeBRL: s4Amounts.platformFeeBRL,
      netToWorkersBRL: s4Amounts.netPayoutBRL,
      note: 'Prazo de 3 dias encerrado sem contestação. Repasse liberado automaticamente.',
      createdAt: hoursAgo(8),
    },
  ];

  return {
    version: 1,
    config: { ...DEFAULT_FREELANCE_ESCROW_CONFIG, updatedAt: nowIso },
    shifts,
    applications,
    ledger,
    updatedAt: nowIso,
  };
}
