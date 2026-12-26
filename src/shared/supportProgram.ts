export type SupportTierId = 'bronze' | 'prata' | 'ouro' | 'diamante';

export type SupportRole = 'N1' | 'N2' | 'N3' | 'Onboarding' | 'Líder';

export type SupportGoalMetric =
  | 'tickets'
  | 'csat'
  | 'sla'
  | 'first_response_min'
  | 'onboarding';

export type SupportGoalPeriod = 'semanal' | 'mensal' | 'trimestral';

export type SupportMissionCadence = 'diaria' | 'semanal' | 'mensal' | 'especial';

export type SupportMissionCategory =
  | 'agilidade'
  | 'qualidade'
  | 'resolucao'
  | 'documentacao'
  | 'retencao';

export type SupportSubmissionStatus = 'pending' | 'approved' | 'rejected';

export type SupportBonusType =
  | 'mission_bonus'
  | 'goal_bonus'
  | 'tier_bonus'
  | 'adjustment'
  | 'payout';

export type SupportBonusStatus = 'pendente' | 'aprovado' | 'pago' | 'cancelado';

export interface SupportTierSpec {
  id: SupportTierId;
  label: string;
  minXp: number;
  multiplier: number;
  monthlyExtraCents: number;
  benefitSummary: string;
}

export interface SupportCollaborator {
  id: string;
  name: string;
  email: string;
  role: SupportRole;
  shift: string;
  avatarInitials: string;
  xp: number;
  resolvedTickets: number;
  avgFirstResponseMin: number;
  csatScore: number; // 0..5
  slaCompliancePct: number; // 0..100
  activeStreakDays: number;
  monthlyBaseSalaryCents: number;
  completedMissionIds: string[];
  active: boolean;
  joinedAt: string;
}

export interface SupportCollaboratorPublic {
  id: string;
  name: string;
  role: SupportRole;
  shift: string;
  avatarInitials: string;
  xp: number;
  resolvedTickets: number;
  avgFirstResponseMin: number;
  csatScore: number;
  slaCompliancePct: number;
  activeStreakDays: number;
  completedMissionIds: string[];
  active: boolean;
}

export interface SupportGoal {
  id: string;
  title: string;
  description: string;
  metric: SupportGoalMetric;
  period: SupportGoalPeriod;
  targetValue: number;
  currentValue: number;
  unit: string;
  bonusCents: number;
  xpReward: number;
  deadlineIso: string;
  active: boolean;
}

export interface SupportMission {
  id: string;
  title: string;
  description: string;
  cadence: SupportMissionCadence;
  category: SupportMissionCategory;
  targetCount: number;
  xpReward: number;
  bonusCents: number;
  verificationHint: string;
  active: boolean;
}

export interface SupportMissionSubmission {
  id: string;
  missionId: string;
  collaboratorId: string;
  collaboratorName: string;
  missionTitle: string;
  proofNote: string;
  referenceCode?: string;
  status: SupportSubmissionStatus;
  adminNote?: string;
  xpAwarded: number;
  bonusCentsAwarded: number;
  submittedAt: string;
  reviewedAt?: string;
}

export interface SupportBonusLedgerEntry {
  id: string;
  collaboratorId: string;
  collaboratorName: string;
  type: SupportBonusType;
  status: SupportBonusStatus;
  amountCents: number;
  baseAmountCents: number;
  multiplierApplied: number;
  description: string;
  referenceId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SupportProgramConfig {
  programTitle: string;
  subtitle: string;
  cycleLabel: string;
  payoutDayOfMonth: number;
  rulesSummary: string;
  tiers: SupportTierSpec[];
}

export interface SupportTierProgress {
  currentTier: SupportTierSpec;
  nextTier: SupportTierSpec | null;
  xpInCurrentBand: number;
  xpNeededForNext: number | null;
  progressPct: number;
}

export interface SupportBonusSummary {
  pendingCents: number;
  approvedCents: number;
  paidCents: number;
  totalEarnedCents: number;
  currentMultiplier: number;
  monthlyTierExtraCents: number;
}

export interface SupportLeaderboardRow {
  rank: number;
  collaborator: SupportCollaboratorPublic;
  tier: SupportTierSpec;
  earnedBonusCents: number;
  completedMissionsCount: number;
}

export const SUPPORT_ROLES: SupportRole[] = ['N1', 'N2', 'N3', 'Onboarding', 'Líder'];

export const SUPPORT_GOAL_METRICS: SupportGoalMetric[] = [
  'tickets',
  'csat',
  'sla',
  'first_response_min',
  'onboarding',
];

export const SUPPORT_GOAL_PERIODS: SupportGoalPeriod[] = ['semanal', 'mensal', 'trimestral'];

export const SUPPORT_MISSION_CADENCES: SupportMissionCadence[] = [
  'diaria',
  'semanal',
  'mensal',
  'especial',
];

export const SUPPORT_MISSION_CATEGORIES: SupportMissionCategory[] = [
  'agilidade',
  'qualidade',
  'resolucao',
  'documentacao',
  'retencao',
];

export const SUPPORT_BONUS_STATUSES: SupportBonusStatus[] = [
  'pendente',
  'aprovado',
  'pago',
  'cancelado',
];

export const DEFAULT_SUPPORT_TIERS: SupportTierSpec[] = [
  {
    id: 'bronze',
    label: 'Bronze',
    minXp: 0,
    multiplier: 1.0,
    monthlyExtraCents: 0,
    benefitSummary: 'Bônus integral das metas e missões concluídas.',
  },
  {
    id: 'prata',
    label: 'Prata',
    minXp: 1200,
    multiplier: 1.15,
    monthlyExtraCents: 15000,
    benefitSummary: 'Multiplicador de 1,15× sobre missões + R$ 150 de fixo mensal.',
  },
  {
    id: 'ouro',
    label: 'Ouro',
    minXp: 2800,
    multiplier: 1.3,
    monthlyExtraCents: 35000,
    benefitSummary: 'Multiplicador de 1,30× + R$ 350 de fixo + prioridade de folga.',
  },
  {
    id: 'diamante',
    label: 'Diamante',
    minXp: 5000,
    multiplier: 1.5,
    monthlyExtraCents: 65000,
    benefitSummary: 'Multiplicador de 1,50× + R$ 650 de fixo + trilha de liderança.',
  },
];

export function formatCurrencyCentsBRL(cents: number): string {
  const safe = Number.isFinite(cents) ? cents / 100 : 0;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(safe);
}

export function buildAvatarInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'SP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function toPublicCollaborator(c: SupportCollaborator): SupportCollaboratorPublic {
  return {
    id: c.id,
    name: c.name,
    role: c.role,
    shift: c.shift,
    avatarInitials: c.avatarInitials || buildAvatarInitials(c.name),
    xp: c.xp,
    resolvedTickets: c.resolvedTickets,
    avgFirstResponseMin: c.avgFirstResponseMin,
    csatScore: c.csatScore,
    slaCompliancePct: c.slaCompliancePct,
    activeStreakDays: c.activeStreakDays,
    completedMissionIds: [...c.completedMissionIds],
    active: c.active,
  };
}

export function sortSupportTiers(tiers: SupportTierSpec[]): SupportTierSpec[] {
  const source = tiers.length > 0 ? tiers : DEFAULT_SUPPORT_TIERS;
  return [...source].sort((a, b) => a.minXp - b.minXp);
}

export function resolveSupportTier(
  xp: number,
  tiers: SupportTierSpec[] = DEFAULT_SUPPORT_TIERS,
): SupportTierProgress {
  const sorted = sortSupportTiers(tiers);
  const safeXp = Math.max(0, Math.round(Number.isFinite(xp) ? xp : 0));
  let currentIndex = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    if (safeXp >= sorted[i].minXp) {
      currentIndex = i;
    }
  }
  const currentTier = sorted[currentIndex];
  const nextTier = currentIndex < sorted.length - 1 ? sorted[currentIndex + 1] : null;
  if (!nextTier) {
    return {
      currentTier,
      nextTier: null,
      xpInCurrentBand: safeXp - currentTier.minXp,
      xpNeededForNext: null,
      progressPct: 100,
    };
  }
  const span = Math.max(1, nextTier.minXp - currentTier.minXp);
  const xpInCurrentBand = Math.max(0, safeXp - currentTier.minXp);
  const xpNeededForNext = Math.max(0, nextTier.minXp - safeXp);
  const progressPct = Math.min(100, Math.round((xpInCurrentBand / span) * 100));
  return {
    currentTier,
    nextTier,
    xpInCurrentBand,
    xpNeededForNext,
    progressPct,
  };
}

export function calculateGoalProgressPct(goal: Pick<SupportGoal, 'metric' | 'targetValue' | 'currentValue'>): number {
  const target = Number(goal.targetValue);
  const current = Number(goal.currentValue);
  if (!Number.isFinite(target) || target <= 0 || !Number.isFinite(current)) {
    return 0;
  }
  if (goal.metric === 'first_response_min') {
    if (current <= 0) return 0;
    if (current <= target) return 100;
    // Lower is better: smoothly decay from 100% as response time exceeds target
    const ratio = target / current;
    return Math.max(0, Math.min(99, Math.round(ratio * 100)));
  }
  const pct = Math.max(0, Math.min(100, Math.round((current / target) * 100)));
  if (current < target && pct >= 100) return 99;
  return pct;
}

export function isGoalAchieved(goal: Pick<SupportGoal, 'metric' | 'targetValue' | 'currentValue'>): boolean {
  if (goal.metric === 'first_response_min') {
    return goal.currentValue > 0 && goal.currentValue <= goal.targetValue;
  }
  return goal.currentValue >= goal.targetValue;
}

export function calculateMultipliedBonusCents(baseBonusCents: number, multiplier: number): number {
  const safeBase = Math.max(0, Math.round(Number.isFinite(baseBonusCents) ? baseBonusCents : 0));
  const safeMult = Number.isFinite(multiplier) && multiplier > 0 ? multiplier : 1;
  return Math.round(safeBase * safeMult);
}

export function computeSupportBonusSummary(
  collaborator: Pick<SupportCollaborator, 'id' | 'xp'>,
  ledger: SupportBonusLedgerEntry[],
  tiers: SupportTierSpec[] = DEFAULT_SUPPORT_TIERS,
): SupportBonusSummary {
  const tierInfo = resolveSupportTier(collaborator.xp, tiers);
  let pendingCents = 0;
  let approvedCents = 0;
  let paidCents = 0;

  for (const entry of ledger) {
    if (entry.collaboratorId !== collaborator.id) continue;
    if (entry.status === 'cancelado') continue;
    if (entry.status === 'pendente') pendingCents += entry.amountCents;
    else if (entry.status === 'aprovado') approvedCents += entry.amountCents;
    else if (entry.status === 'pago') paidCents += entry.amountCents;
  }

  return {
    pendingCents,
    approvedCents,
    paidCents,
    totalEarnedCents: pendingCents + approvedCents + paidCents,
    currentMultiplier: tierInfo.currentTier.multiplier,
    monthlyTierExtraCents: tierInfo.currentTier.monthlyExtraCents,
  };
}

export function simulateMonthlyBonusCents(input: {
  xp: number;
  missionsCompletedBonusCents: number;
  goalsHitBonusCents: number;
  csatScore: number;
  slaCompliancePct: number;
  tiers?: SupportTierSpec[];
}): {
  tier: SupportTierSpec;
  multipliedMissionsCents: number;
  goalsBonusCents: number;
  tierFixedCents: number;
  qualityBoosterCents: number;
  totalEstimatedCents: number;
} {
  const tier = resolveSupportTier(input.xp, input.tiers ?? DEFAULT_SUPPORT_TIERS).currentTier;
  const multipliedMissionsCents = calculateMultipliedBonusCents(
    input.missionsCompletedBonusCents,
    tier.multiplier,
  );
  const goalsBonusCents = Math.max(0, Math.round(input.goalsHitBonusCents));
  const tierFixedCents = tier.monthlyExtraCents;
  // Quality booster: +R$ 150 when CSAT >= 4.8 and SLA >= 95%
  const qualityBoosterCents = input.csatScore >= 4.8 && input.slaCompliancePct >= 95 ? 15000 : 0;
  return {
    tier,
    multipliedMissionsCents,
    goalsBonusCents,
    tierFixedCents,
    qualityBoosterCents,
    totalEstimatedCents:
      multipliedMissionsCents + goalsBonusCents + tierFixedCents + qualityBoosterCents,
  };
}

export function buildSupportLeaderboard(
  collaborators: SupportCollaborator[],
  ledger: SupportBonusLedgerEntry[],
  tiers: SupportTierSpec[] = DEFAULT_SUPPORT_TIERS,
): SupportLeaderboardRow[] {
  const active = collaborators.filter((c) => c.active);
  const rows = active.map((c) => {
    const tier = resolveSupportTier(c.xp, tiers).currentTier;
    const summary = computeSupportBonusSummary(c, ledger, tiers);
    return {
      rank: 0,
      collaborator: toPublicCollaborator(c),
      tier,
      earnedBonusCents: summary.totalEarnedCents,
      completedMissionsCount: c.completedMissionIds.length,
    };
  });

  rows.sort((a, b) => {
    if (b.collaborator.xp !== a.collaborator.xp) return b.collaborator.xp - a.collaborator.xp;
    if (b.collaborator.csatScore !== a.collaborator.csatScore) {
      return b.collaborator.csatScore - a.collaborator.csatScore;
    }
    return b.collaborator.resolvedTickets - a.collaborator.resolvedTickets;
  });

  return rows.map((row, idx) => ({ ...row, rank: idx + 1 }));
}

export type SupportValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

export function validateCollaboratorInput(
  raw: Record<string, unknown>,
  isPatch = false,
): SupportValidationResult<Partial<SupportCollaborator>> {
  const out: Partial<SupportCollaborator> = {};
  if (!isPatch || raw.name !== undefined) {
    const name = cleanText(raw.name, 80);
    if (name.length < 2) return { ok: false, error: 'Informe o nome completo do colaborador.' };
    out.name = name;
    out.avatarInitials = buildAvatarInitials(name);
  }
  if (!isPatch || raw.email !== undefined) {
    const email = cleanText(raw.email, 120).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { ok: false, error: 'Informe um e-mail corporativo válido.' };
    }
    out.email = email;
  }
  if (!isPatch || raw.role !== undefined) {
    const role = String(raw.role ?? 'N1') as SupportRole;
    if (!SUPPORT_ROLES.includes(role)) {
      return { ok: false, error: 'Função inválida. Escolha N1, N2, N3, Onboarding ou Líder.' };
    }
    out.role = role;
  }
  if (!isPatch || raw.shift !== undefined) {
    out.shift = cleanText(raw.shift, 60) || 'Comercial (09h–18h)';
  }
  if (raw.xp !== undefined) {
    const xp = Number(raw.xp);
    if (!Number.isFinite(xp) || xp < 0 || xp > 1_000_000) {
      return { ok: false, error: 'XP deve estar entre 0 e 1.000.000.' };
    }
    out.xp = Math.round(xp);
  }
  if (raw.resolvedTickets !== undefined) {
    const t = Number(raw.resolvedTickets);
    if (!Number.isFinite(t) || t < 0 || t > 1_000_000) {
      return { ok: false, error: 'Tickets resolvidos deve ser um número positivo.' };
    }
    out.resolvedTickets = Math.round(t);
  }
  if (raw.avgFirstResponseMin !== undefined) {
    const frt = Number(raw.avgFirstResponseMin);
    if (!Number.isFinite(frt) || frt < 0 || frt > 1440) {
      return { ok: false, error: 'Tempo médio de resposta inválido.' };
    }
    out.avgFirstResponseMin = Math.round(frt * 10) / 10;
  }
  if (raw.csatScore !== undefined) {
    const csat = Number(raw.csatScore);
    if (!Number.isFinite(csat) || csat < 0 || csat > 5) {
      return { ok: false, error: 'CSAT deve estar entre 0 e 5.' };
    }
    out.csatScore = Math.round(csat * 100) / 100;
  }
  if (raw.slaCompliancePct !== undefined) {
    const sla = Number(raw.slaCompliancePct);
    if (!Number.isFinite(sla) || sla < 0 || sla > 100) {
      return { ok: false, error: 'SLA deve estar entre 0% e 100%.' };
    }
    out.slaCompliancePct = Math.round(sla * 10) / 10;
  }
  if (raw.activeStreakDays !== undefined) {
    const days = Number(raw.activeStreakDays);
    if (!Number.isFinite(days) || days < 0 || days > 3650) {
      return { ok: false, error: 'Sequência de dias inválida.' };
    }
    out.activeStreakDays = Math.round(days);
  }
  if (raw.monthlyBaseSalaryCents !== undefined) {
    const sal = Number(raw.monthlyBaseSalaryCents);
    if (!Number.isFinite(sal) || sal < 0 || sal > 50_000_000) {
      return { ok: false, error: 'Salário base inválido.' };
    }
    out.monthlyBaseSalaryCents = Math.round(sal);
  }
  if (raw.active !== undefined) {
    out.active = Boolean(raw.active);
  }
  return { ok: true, value: out };
}

export function validateGoalInput(
  raw: Record<string, unknown>,
  isPatch = false,
): SupportValidationResult<Partial<SupportGoal>> {
  const out: Partial<SupportGoal> = {};
  if (!isPatch || raw.title !== undefined) {
    const title = cleanText(raw.title, 100);
    if (title.length < 3) return { ok: false, error: 'Informe um título claro para a meta.' };
    out.title = title;
  }
  if (!isPatch || raw.description !== undefined) {
    out.description = cleanText(raw.description, 320);
  }
  if (!isPatch || raw.metric !== undefined) {
    const metric = String(raw.metric ?? 'tickets') as SupportGoalMetric;
    if (!SUPPORT_GOAL_METRICS.includes(metric)) {
      return { ok: false, error: 'Métrica da meta inválida.' };
    }
    out.metric = metric;
  }
  if (!isPatch || raw.period !== undefined) {
    const period = String(raw.period ?? 'mensal') as SupportGoalPeriod;
    if (!SUPPORT_GOAL_PERIODS.includes(period)) {
      return { ok: false, error: 'Período da meta inválido.' };
    }
    out.period = period;
  }
  if (!isPatch || raw.targetValue !== undefined) {
    const target = Number(raw.targetValue);
    if (!Number.isFinite(target) || target <= 0 || target > 1_000_000) {
      return { ok: false, error: 'O alvo da meta deve ser maior que zero.' };
    }
    out.targetValue = Math.round(target * 100) / 100;
  }
  if (raw.currentValue !== undefined) {
    const curr = Number(raw.currentValue);
    if (!Number.isFinite(curr) || curr < 0 || curr > 1_000_000) {
      return { ok: false, error: 'Valor atual inválido.' };
    }
    out.currentValue = Math.round(curr * 100) / 100;
  }
  if (!isPatch || raw.unit !== undefined) {
    out.unit = cleanText(raw.unit, 20) || 'un.';
  }
  if (!isPatch || raw.bonusCents !== undefined) {
    const bonus = Number(raw.bonusCents ?? 0);
    if (!Number.isFinite(bonus) || bonus < 0 || bonus > 10_000_000) {
      return { ok: false, error: 'Valor de bônus inválido.' };
    }
    out.bonusCents = Math.round(bonus);
  }
  if (!isPatch || raw.xpReward !== undefined) {
    const xp = Number(raw.xpReward ?? 0);
    if (!Number.isFinite(xp) || xp < 0 || xp > 100_000) {
      return { ok: false, error: 'Recompensa de XP inválida.' };
    }
    out.xpReward = Math.round(xp);
  }
  if (raw.deadlineIso !== undefined) {
    const d = cleanText(raw.deadlineIso, 40);
    out.deadlineIso = d || new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  }
  if (raw.active !== undefined) {
    out.active = Boolean(raw.active);
  }
  return { ok: true, value: out };
}

export function validateMissionInput(
  raw: Record<string, unknown>,
  isPatch = false,
): SupportValidationResult<Partial<SupportMission>> {
  const out: Partial<SupportMission> = {};
  if (!isPatch || raw.title !== undefined) {
    const title = cleanText(raw.title, 100);
    if (title.length < 3) return { ok: false, error: 'Informe um título claro para a missão.' };
    out.title = title;
  }
  if (!isPatch || raw.description !== undefined) {
    out.description = cleanText(raw.description, 320);
  }
  if (!isPatch || raw.cadence !== undefined) {
    const cadence = String(raw.cadence ?? 'semanal') as SupportMissionCadence;
    if (!SUPPORT_MISSION_CADENCES.includes(cadence)) {
      return { ok: false, error: 'Frequência da missão inválida.' };
    }
    out.cadence = cadence;
  }
  if (!isPatch || raw.category !== undefined) {
    const category = String(raw.category ?? 'qualidade') as SupportMissionCategory;
    if (!SUPPORT_MISSION_CATEGORIES.includes(category)) {
      return { ok: false, error: 'Categoria da missão inválida.' };
    }
    out.category = category;
  }
  if (!isPatch || raw.targetCount !== undefined) {
    const target = Number(raw.targetCount ?? 1);
    if (!Number.isFinite(target) || target < 1 || target > 10_000) {
      return { ok: false, error: 'Quantidade necessária da missão inválida.' };
    }
    out.targetCount = Math.round(target);
  }
  if (!isPatch || raw.xpReward !== undefined) {
    const xp = Number(raw.xpReward ?? 0);
    if (!Number.isFinite(xp) || xp < 0 || xp > 100_000) {
      return { ok: false, error: 'XP da missão inválido.' };
    }
    out.xpReward = Math.round(xp);
  }
  if (!isPatch || raw.bonusCents !== undefined) {
    const bonus = Number(raw.bonusCents ?? 0);
    if (!Number.isFinite(bonus) || bonus < 0 || bonus > 10_000_000) {
      return { ok: false, error: 'Bônus da missão inválido.' };
    }
    out.bonusCents = Math.round(bonus);
  }
  if (!isPatch || raw.verificationHint !== undefined) {
    out.verificationHint =
      cleanText(raw.verificationHint, 180) || 'Informe os IDs de chamado ou link de evidência.';
  }
  if (raw.active !== undefined) {
    out.active = Boolean(raw.active);
  }
  return { ok: true, value: out };
}

export function validateMissionSubmissionInput(raw: Record<string, unknown>): SupportValidationResult<{
  collaboratorId: string;
  proofNote: string;
  referenceCode?: string;
}> {
  const collaboratorId = cleanText(raw.collaboratorId, 64);
  if (!collaboratorId) {
    return { ok: false, error: 'Selecione um colaborador antes de registrar a conclusão.' };
  }
  const proofNote = cleanText(raw.proofNote, 500);
  if (proofNote.length < 5) {
    return {
      ok: false,
      error: 'Descreva brevemente como a missão foi concluída (mínimo de 5 caracteres).',
    };
  }
  const referenceCode = cleanText(raw.referenceCode, 80);
  return {
    ok: true,
    value: {
      collaboratorId,
      proofNote,
      referenceCode: referenceCode || undefined,
    },
  };
}
