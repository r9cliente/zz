import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_SUPPORT_TIERS,
  buildSupportLeaderboard,
  calculateMultipliedBonusCents,
  computeSupportBonusSummary,
  resolveSupportTier,
  toPublicCollaborator,
  validateCollaboratorInput,
  validateGoalInput,
  validateMissionInput,
  validateMissionSubmissionInput,
  type SupportBonusLedgerEntry,
  type SupportBonusStatus,
  type SupportBonusType,
  type SupportCollaborator,
  type SupportGoal,
  type SupportMission,
  type SupportMissionSubmission,
  type SupportProgramConfig,
  type SupportTierSpec,
} from '../shared/supportProgram.js';

interface PersistedSupportProgramFile {
  version: 1;
  config: SupportProgramConfig;
  collaborators: SupportCollaborator[];
  goals: SupportGoal[];
  missions: SupportMission[];
  submissions: SupportMissionSubmission[];
  ledger: SupportBonusLedgerEntry[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'support-program.json');

let memoryState: PersistedSupportProgramFile | null = null;

function createSeedState(): PersistedSupportProgramFile {
  const now = new Date();
  const iso = (daysAgo: number) =>
    new Date(now.getTime() - daysAgo * 86_400_000).toISOString();
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0)
    .toISOString()
    .slice(0, 10);
  const weekEnd = new Date(now.getTime() + 5 * 86_400_000).toISOString().slice(0, 10);
  const quarterEnd = new Date(now.getFullYear(), now.getMonth() + 2, 28)
    .toISOString()
    .slice(0, 10);

  return {
    version: 1,
    config: {
      programTitle: 'Programa de Excelência do Suporte',
      subtitle:
        'Acompanhe suas metas do ciclo, complete missões de atendimento e acompanhe cada bônus validado pela gestão.',
      cycleLabel: 'Ciclo Mensal Ativo',
      payoutDayOfMonth: 5,
      rulesSummary:
        'Missões validadas geram XP e bônus multiplicado pela sua faixa atual (Bronze 1,0×, Prata 1,15×, Ouro 1,30×, Diamante 1,50×). Bônus aprovados até o último dia útil entram no pagamento do dia 5.',
      tiers: DEFAULT_SUPPORT_TIERS.map((t) => ({ ...t })),
    },
    collaborators: [
      {
        id: 'sup-camila',
        name: 'Camila Andrade',
        email: 'camila.andrade@zapsaaspro.com.br',
        role: 'Líder',
        shift: 'Manhã (08h–17h)',
        avatarInitials: 'CA',
        xp: 5280,
        resolvedTickets: 412,
        avgFirstResponseMin: 2.8,
        csatScore: 4.94,
        slaCompliancePct: 98.4,
        activeStreakDays: 19,
        monthlyBaseSalaryCents: 480000,
        completedMissionIds: ['mis-sla-diario', 'mis-base-conhecimento', 'mis-resgate-churn'],
        active: true,
        joinedAt: '2025-04-14',
      },
      {
        id: 'sup-rafael',
        name: 'Rafael Oliveira',
        email: 'rafael.oliveira@zapsaaspro.com.br',
        role: 'N3',
        shift: 'Comercial (09h–18h)',
        avatarInitials: 'RO',
        xp: 3420,
        resolvedTickets: 318,
        avgFirstResponseMin: 3.6,
        csatScore: 4.86,
        slaCompliancePct: 96.8,
        activeStreakDays: 12,
        monthlyBaseSalaryCents: 410000,
        completedMissionIds: ['mis-sla-diario', 'mis-diagnostico-n3'],
        active: true,
        joinedAt: '2025-07-01',
      },
      {
        id: 'sup-beatriz',
        name: 'Beatriz Costa',
        email: 'beatriz.costa@zapsaaspro.com.br',
        role: 'Onboarding',
        shift: 'Comercial (09h–18h)',
        avatarInitials: 'BC',
        xp: 2940,
        resolvedTickets: 245,
        avgFirstResponseMin: 3.1,
        csatScore: 4.91,
        slaCompliancePct: 97.2,
        activeStreakDays: 15,
        monthlyBaseSalaryCents: 360000,
        completedMissionIds: ['mis-onboarding-vip', 'mis-csat-semana'],
        active: true,
        joinedAt: '2025-08-19',
      },
      {
        id: 'sup-lucas',
        name: 'Lucas Ferreira',
        email: 'lucas.ferreira@zapsaaspro.com.br',
        role: 'N2',
        shift: 'Tarde (13h–22h)',
        avatarInitials: 'LF',
        xp: 1680,
        resolvedTickets: 189,
        avgFirstResponseMin: 4.4,
        csatScore: 4.74,
        slaCompliancePct: 94.1,
        activeStreakDays: 7,
        monthlyBaseSalaryCents: 310000,
        completedMissionIds: ['mis-sla-diario'],
        active: true,
        joinedAt: '2026-01-06',
      },
      {
        id: 'sup-marina',
        name: 'Marina Souza',
        email: 'marina.souza@zapsaaspro.com.br',
        role: 'N1',
        shift: 'Tarde (13h–22h)',
        avatarInitials: 'MS',
        xp: 890,
        resolvedTickets: 134,
        avgFirstResponseMin: 5.2,
        csatScore: 4.68,
        slaCompliancePct: 92.6,
        activeStreakDays: 4,
        monthlyBaseSalaryCents: 260000,
        completedMissionIds: [],
        active: true,
        joinedAt: '2026-09-12',
      },
    ],
    goals: [
      {
        id: 'goal-tickets-mes',
        title: 'Volume de tickets resolvidos no mês',
        description:
          'Fechar 1.500 chamados com resolução definitiva na primeira semana útil antes do fechamento.',
        metric: 'tickets',
        period: 'mensal',
        targetValue: 1500,
        currentValue: 1298,
        unit: 'tickets',
        bonusCents: 35000,
        xpReward: 450,
        deadlineIso: monthEnd,
        active: true,
      },
      {
        id: 'goal-csat-mes',
        title: 'Índice de satisfação (CSAT)',
        description: 'Manter a média geral de avaliações pós-atendimento igual ou acima de 4,80.',
        metric: 'csat',
        period: 'mensal',
        targetValue: 4.8,
        currentValue: 4.83,
        unit: '/ 5,0',
        bonusCents: 30000,
        xpReward: 400,
        deadlineIso: monthEnd,
        active: true,
      },
      {
        id: 'goal-frt-semana',
        title: 'Primeira resposta em até 4 minutos',
        description: 'Reduzir o tempo médio da primeira resposta humana na fila prioritária.',
        metric: 'first_response_min',
        period: 'semanal',
        targetValue: 4,
        currentValue: 3.8,
        unit: 'min',
        bonusCents: 15000,
        xpReward: 220,
        deadlineIso: weekEnd,
        active: true,
      },
      {
        id: 'goal-sla-mes',
        title: 'Cumprimento de SLA acima de 96%',
        description: 'Evitar vencimentos nos tickets de WhatsApp, webhook e licença de tenants.',
        metric: 'sla',
        period: 'mensal',
        targetValue: 96,
        currentValue: 95.8,
        unit: '%',
        bonusCents: 25000,
        xpReward: 320,
        deadlineIso: monthEnd,
        active: true,
      },
      {
        id: 'goal-onboarding-tri',
        title: 'Empresas ativadas no Onboarding',
        description: 'Conduzir 120 novos tenants até o primeiro atendimento real via WhatsApp.',
        metric: 'onboarding',
        period: 'trimestral',
        targetValue: 120,
        currentValue: 88,
        unit: 'empresas',
        bonusCents: 50000,
        xpReward: 700,
        deadlineIso: quarterEnd,
        active: true,
      },
    ],
    missions: [
      {
        id: 'mis-sla-diario',
        title: 'Zero fila fora do SLA no turno',
        description:
          'Conclua um turno inteiro sem nenhum chamado ultrapassar o prazo de primeira resposta.',
        cadence: 'diaria',
        category: 'agilidade',
        targetCount: 1,
        xpReward: 90,
        bonusCents: 3500,
        verificationHint: 'Informe a data do turno e o resumo de tickets atendidos.',
        active: true,
      },
      {
        id: 'mis-csat-semana',
        title: 'Sequência de 10 notas 5 estrelas',
        description: 'Acumule dez avaliações consecutivas nota máxima sem reabertura do chamado.',
        cadence: 'semanal',
        category: 'qualidade',
        targetCount: 10,
        xpReward: 220,
        bonusCents: 12000,
        verificationHint: 'Liste os números dos chamados avaliados com nota 5.',
        active: true,
      },
      {
        id: 'mis-onboarding-vip',
        title: 'Ativação completa em até 24h',
        description:
          'Acompanhe 3 novos clientes da criação da conta até a conexão do WhatsApp e primeiro bot ativo.',
        cadence: 'semanal',
        category: 'retencao',
        targetCount: 3,
        xpReward: 260,
        bonusCents: 18000,
        verificationHint: 'Informe os 3 tenants ativados com data e horário.',
        active: true,
      },
      {
        id: 'mis-diagnostico-n3',
        title: 'Causa-raiz resolvida sem escalar',
        description:
          'Resolva 5 casos técnicos complexos (webhook, API ou instalador) entregando diagnóstico documentado.',
        cadence: 'semanal',
        category: 'resolucao',
        targetCount: 5,
        xpReward: 320,
        bonusCents: 22000,
        verificationHint: 'Inclua os protocolos técnicos e o resumo da solução.',
        active: true,
      },
      {
        id: 'mis-base-conhecimento',
        title: 'Novo guia na base de conhecimento',
        description:
          'Publique 2 artigos ou vídeos curtos respondendo dúvidas recorrentes dos clientes.',
        cadence: 'mensal',
        category: 'documentacao',
        targetCount: 2,
        xpReward: 380,
        bonusCents: 25000,
        verificationHint: 'Cole os links ou títulos dos materiais publicados.',
        active: true,
      },
      {
        id: 'mis-resgate-churn',
        title: 'Resgate de cliente em risco',
        description:
          'Reverta um pedido de cancelamento resolvendo o gargalo operacional com confirmação do tenant.',
        cadence: 'especial',
        category: 'retencao',
        targetCount: 1,
        xpReward: 500,
        bonusCents: 40000,
        verificationHint: 'Informe o nome da empresa e a confirmação de permanência.',
        active: true,
      },
      {
        id: 'mis-plantao-pico',
        title: 'Plantão de pico sem atrasos',
        description:
          'Apoie uma janela de alto movimento mantendo taxa de resposta acima de 97%.',
        cadence: 'especial',
        category: 'agilidade',
        targetCount: 1,
        xpReward: 300,
        bonusCents: 20000,
        verificationHint: 'Indique a janela de plantão e o volume atendido.',
        active: true,
      },
    ],
    submissions: [
      {
        id: 'sub-1',
        missionId: 'mis-csat-semana',
        collaboratorId: 'sup-rafael',
        collaboratorName: 'Rafael Oliveira',
        missionTitle: 'Sequência de 10 notas 5 estrelas',
        proofNote: 'Chamados #8102 a #8115 finalizados com avaliação 5/5 e nenhuma reabertura.',
        referenceCode: '#8102–#8115',
        status: 'pending',
        xpAwarded: 220,
        bonusCentsAwarded: 15600,
        submittedAt: iso(1),
      },
      {
        id: 'sub-2',
        missionId: 'mis-sla-diario',
        collaboratorId: 'sup-lucas',
        collaboratorName: 'Lucas Ferreira',
        missionTitle: 'Zero fila fora do SLA no turno',
        proofNote: 'Turno de 13h–22h fechado com 38 tickets e 100% dentro do prazo.',
        referenceCode: 'Turno Tarde',
        status: 'approved',
        adminNote: 'Conferido no painel de SLA.',
        xpAwarded: 90,
        bonusCentsAwarded: 4025,
        submittedAt: iso(3),
        reviewedAt: iso(2),
      },
    ],
    ledger: [
      {
        id: 'led-1',
        collaboratorId: 'sup-camila',
        collaboratorName: 'Camila Andrade',
        type: 'tier_bonus',
        status: 'pago',
        amountCents: 65000,
        baseAmountCents: 65000,
        multiplierApplied: 1,
        description: 'Fixo mensal da faixa Diamante',
        createdAt: iso(14),
        updatedAt: iso(10),
      },
      {
        id: 'led-2',
        collaboratorId: 'sup-camila',
        collaboratorName: 'Camila Andrade',
        type: 'mission_bonus',
        status: 'aprovado',
        amountCents: 60000,
        baseAmountCents: 40000,
        multiplierApplied: 1.5,
        description: 'Missão: Resgate de cliente em risco',
        referenceId: 'mis-resgate-churn',
        createdAt: iso(6),
        updatedAt: iso(4),
      },
      {
        id: 'led-3',
        collaboratorId: 'sup-rafael',
        collaboratorName: 'Rafael Oliveira',
        type: 'mission_bonus',
        status: 'aprovado',
        amountCents: 28600,
        baseAmountCents: 22000,
        multiplierApplied: 1.3,
        description: 'Missão: Causa-raiz resolvida sem escalar',
        referenceId: 'mis-diagnostico-n3',
        createdAt: iso(8),
        updatedAt: iso(5),
      },
      {
        id: 'led-4',
        collaboratorId: 'sup-beatriz',
        collaboratorName: 'Beatriz Costa',
        type: 'mission_bonus',
        status: 'pago',
        amountCents: 23400,
        baseAmountCents: 18000,
        multiplierApplied: 1.3,
        description: 'Missão: Ativação completa em até 24h',
        referenceId: 'mis-onboarding-vip',
        createdAt: iso(12),
        updatedAt: iso(9),
      },
      {
        id: 'led-5',
        collaboratorId: 'sup-lucas',
        collaboratorName: 'Lucas Ferreira',
        type: 'mission_bonus',
        status: 'pendente',
        amountCents: 4025,
        baseAmountCents: 3500,
        multiplierApplied: 1.15,
        description: 'Missão: Zero fila fora do SLA no turno',
        referenceId: 'mis-sla-diario',
        createdAt: iso(2),
        updatedAt: iso(2),
      },
      {
        id: 'led-6',
        collaboratorId: 'sup-beatriz',
        collaboratorName: 'Beatriz Costa',
        type: 'goal_bonus',
        status: 'aprovado',
        amountCents: 30000,
        baseAmountCents: 30000,
        multiplierApplied: 1,
        description: 'Meta: Índice de satisfação (CSAT)',
        referenceId: 'goal-csat-mes',
        createdAt: iso(3),
        updatedAt: iso(1),
      },
    ],
  };
}

function loadState(): PersistedSupportProgramFile {
  if (memoryState) return memoryState;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8')) as PersistedSupportProgramFile;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.collaborators)) {
        memoryState = parsed;
        return parsed;
      }
    }
  } catch {
    // fall through to seed state
  }
  const seeded = createSeedState();
  memoryState = seeded;
  persistState(seeded);
  return seeded;
}

function persistState(state: PersistedSupportProgramFile): void {
  const tmpFile = `${DATA_FILE}.tmp-${process.pid}-${Date.now()}`;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(tmpFile, JSON.stringify(state), 'utf-8');
    fs.renameSync(tmpFile, DATA_FILE);
  } catch {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // ignore disk errors in read-only environments
    }
  }
}

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

export function getPublicSupportProgramSnapshot(selectedCollaboratorId?: string) {
  const s = loadState();
  const activeCollaborators = s.collaborators.filter((c) => c.active);
  const selected =
    activeCollaborators.find((c) => c.id === selectedCollaboratorId) ??
    activeCollaborators[0] ??
    null;

  const leaderboard = buildSupportLeaderboard(s.collaborators, s.ledger, s.config.tiers);
  const avgCsat =
    activeCollaborators.length > 0
      ? Math.round(
          (activeCollaborators.reduce((acc, c) => acc + c.csatScore, 0) /
            activeCollaborators.length) *
            100,
        ) / 100
      : 0;
  const avgSla =
    activeCollaborators.length > 0
      ? Math.round(
          (activeCollaborators.reduce((acc, c) => acc + c.slaCompliancePct, 0) /
            activeCollaborators.length) *
            10,
        ) / 10
      : 0;
  const totalTickets = activeCollaborators.reduce((acc, c) => acc + c.resolvedTickets, 0);
  const totalBonusPoolCents = s.ledger
    .filter((entry) => entry.status !== 'cancelado')
    .reduce((acc, entry) => acc + entry.amountCents, 0);

  return {
    config: s.config,
    collaborators: activeCollaborators.map(toPublicCollaborator),
    selectedCollaborator: selected
      ? {
          ...toPublicCollaborator(selected),
          tierProgress: resolveSupportTier(selected.xp, s.config.tiers),
          bonusSummary: computeSupportBonusSummary(selected, s.ledger, s.config.tiers),
        }
      : null,
    goals: s.goals.filter((g) => g.active),
    missions: s.missions.filter((m) => m.active),
    submissions: s.submissions
      .slice()
      .sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt))
      .slice(0, 60)
      .map((sub) => ({
        id: sub.id,
        missionId: sub.missionId,
        collaboratorId: sub.collaboratorId,
        collaboratorName: sub.collaboratorName,
        missionTitle: sub.missionTitle,
        proofNote: sub.proofNote,
        referenceCode: sub.referenceCode,
        status: sub.status,
        adminNote: sub.adminNote,
        xpAwarded: sub.xpAwarded,
        bonusCentsAwarded: sub.bonusCentsAwarded,
        submittedAt: sub.submittedAt,
        reviewedAt: sub.reviewedAt,
      })),
    ledger: s.ledger
      .slice()
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, 80),
    leaderboard,
    teamTotals: {
      activeCollaborators: activeCollaborators.length,
      totalTickets,
      avgCsat,
      avgSla,
      totalBonusPoolCents,
    },
  };
}

export function getAdminSupportProgramSnapshot() {
  const s = loadState();
  return {
    config: s.config,
    collaborators: s.collaborators.map((c) => ({
      ...c,
      tierProgress: resolveSupportTier(c.xp, s.config.tiers),
      bonusSummary: computeSupportBonusSummary(c, s.ledger, s.config.tiers),
    })),
    goals: s.goals,
    missions: s.missions,
    submissions: s.submissions
      .slice()
      .sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt)),
    ledger: s.ledger
      .slice()
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    leaderboard: buildSupportLeaderboard(s.collaborators, s.ledger, s.config.tiers),
    pendingSubmissionsCount: s.submissions.filter((sub) => sub.status === 'pending').length,
  };
}

export function submitMissionCompletion(missionId: string, raw: Record<string, unknown>) {
  const s = loadState();
  const mission = s.missions.find((m) => m.id === missionId && m.active);
  if (!mission) return { ok: false as const, status: 404, error: 'Missão não encontrada.' };

  const validation = validateMissionSubmissionInput(raw);
  if (!validation.ok) {
    return { ok: false as const, status: 400, error: validation.error };
  }

  const collaborator = s.collaborators.find(
    (c) => c.id === validation.value.collaboratorId && c.active,
  );
  if (!collaborator) {
    return { ok: false as const, status: 404, error: 'Colaborador não encontrado.' };
  }

  const duplicatePending = s.submissions.find(
    (sub) =>
      sub.missionId === missionId &&
      sub.collaboratorId === collaborator.id &&
      sub.status === 'pending',
  );
  if (duplicatePending) {
    return {
      ok: false as const,
      status: 409,
      error: 'Você já possui uma entrega pendente de validação para esta missão.',
    };
  }

  const tier = resolveSupportTier(collaborator.xp, s.config.tiers).currentTier;
  const bonusCentsAwarded = calculateMultipliedBonusCents(mission.bonusCents, tier.multiplier);

  const submission: SupportMissionSubmission = {
    id: makeId('sub'),
    missionId: mission.id,
    collaboratorId: collaborator.id,
    collaboratorName: collaborator.name,
    missionTitle: mission.title,
    proofNote: validation.value.proofNote,
    referenceCode: validation.value.referenceCode,
    status: 'pending',
    xpAwarded: mission.xpReward,
    bonusCentsAwarded,
    submittedAt: new Date().toISOString(),
  };

  s.submissions.unshift(submission);
  if (s.submissions.length > 300) s.submissions = s.submissions.slice(0, 300);
  persistState(s);

  return {
    ok: true as const,
    submission,
    snapshot: getPublicSupportProgramSnapshot(collaborator.id),
  };
}

export function reviewMissionSubmission(
  submissionId: string,
  decision: 'approved' | 'rejected',
  adminNote?: string,
) {
  const s = loadState();
  const submission = s.submissions.find((sub) => sub.id === submissionId);
  if (!submission) return { ok: false as const, status: 404, error: 'Entrega não encontrada.' };
  if (submission.status !== 'pending') {
    return { ok: false as const, status: 409, error: 'Esta entrega já foi avaliada.' };
  }

  const nowIso = new Date().toISOString();
  submission.status = decision;
  submission.reviewedAt = nowIso;
  submission.adminNote = typeof adminNote === 'string' ? adminNote.trim().slice(0, 240) : undefined;

  if (decision === 'approved') {
    const collaborator = s.collaborators.find((c) => c.id === submission.collaboratorId);
    const mission = s.missions.find((m) => m.id === submission.missionId);
    if (collaborator) {
      const tier = resolveSupportTier(collaborator.xp, s.config.tiers).currentTier;
      const baseCents = mission ? mission.bonusCents : submission.bonusCentsAwarded;
      const effectiveCents = calculateMultipliedBonusCents(baseCents, tier.multiplier);
      submission.bonusCentsAwarded = effectiveCents;
      collaborator.xp += submission.xpAwarded;
      collaborator.activeStreakDays += 1;
      if (!collaborator.completedMissionIds.includes(submission.missionId)) {
        collaborator.completedMissionIds.push(submission.missionId);
      }

      if (effectiveCents > 0) {
        s.ledger.unshift({
          id: makeId('led'),
          collaboratorId: collaborator.id,
          collaboratorName: collaborator.name,
          type: 'mission_bonus',
          status: 'aprovado',
          amountCents: effectiveCents,
          baseAmountCents: baseCents,
          multiplierApplied: tier.multiplier,
          description: `Missão aprovada: ${submission.missionTitle}`,
          referenceId: submission.id,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
    }
  }

  persistState(s);
  return { ok: true as const, submission, snapshot: getAdminSupportProgramSnapshot() };
}

export function updateSupportProgramConfig(raw: Record<string, unknown>) {
  const s = loadState();
  if (typeof raw.programTitle === 'string' && raw.programTitle.trim().length >= 3) {
    s.config.programTitle = raw.programTitle.trim().slice(0, 90);
  }
  if (typeof raw.subtitle === 'string') {
    s.config.subtitle = raw.subtitle.trim().slice(0, 240);
  }
  if (typeof raw.cycleLabel === 'string' && raw.cycleLabel.trim().length >= 2) {
    s.config.cycleLabel = raw.cycleLabel.trim().slice(0, 60);
  }
  if (raw.payoutDayOfMonth !== undefined) {
    const day = Number(raw.payoutDayOfMonth);
    if (Number.isFinite(day) && day >= 1 && day <= 28) {
      s.config.payoutDayOfMonth = Math.round(day);
    }
  }
  if (typeof raw.rulesSummary === 'string') {
    s.config.rulesSummary = raw.rulesSummary.trim().slice(0, 500);
  }
  if (Array.isArray(raw.tiers) && raw.tiers.length > 0) {
    const validTiers: SupportTierSpec[] = [];
    for (const item of raw.tiers) {
      if (!item || typeof item !== 'object') continue;
      const t = item as Record<string, unknown>;
      const id = String(t.id);
      if (!['bronze', 'prata', 'ouro', 'diamante'].includes(id)) continue;
      validTiers.push({
        id: id as SupportTierSpec['id'],
        label: String(t.label || id).trim().slice(0, 30),
        minXp: Math.max(0, Math.round(Number(t.minXp) || 0)),
        multiplier: Math.max(1, Math.min(3, Number(t.multiplier) || 1)),
        monthlyExtraCents: Math.max(0, Math.round(Number(t.monthlyExtraCents) || 0)),
        benefitSummary: String(t.benefitSummary || '').trim().slice(0, 180),
      });
    }
    if (validTiers.length === 4) {
      s.config.tiers = validTiers;
    }
  }
  persistState(s);
  return getAdminSupportProgramSnapshot();
}

export function createSupportCollaborator(raw: Record<string, unknown>) {
  const v = validateCollaboratorInput(raw, false);
  if (!v.ok) return { ok: false as const, status: 400, error: v.error };
  const s = loadState();
  const created: SupportCollaborator = {
    id: makeId('sup'),
    name: v.value.name!,
    email: v.value.email!,
    role: v.value.role ?? 'N1',
    shift: v.value.shift ?? 'Comercial (09h–18h)',
    avatarInitials: v.value.avatarInitials!,
    xp: v.value.xp ?? 0,
    resolvedTickets: v.value.resolvedTickets ?? 0,
    avgFirstResponseMin: v.value.avgFirstResponseMin ?? 5,
    csatScore: v.value.csatScore ?? 4.5,
    slaCompliancePct: v.value.slaCompliancePct ?? 90,
    activeStreakDays: v.value.activeStreakDays ?? 0,
    monthlyBaseSalaryCents: v.value.monthlyBaseSalaryCents ?? 250000,
    completedMissionIds: [],
    active: v.value.active ?? true,
    joinedAt: new Date().toISOString().slice(0, 10),
  };
  s.collaborators.push(created);
  persistState(s);
  return { ok: true as const, collaborator: created, snapshot: getAdminSupportProgramSnapshot() };
}

export function updateSupportCollaborator(id: string, raw: Record<string, unknown>) {
  const s = loadState();
  const idx = s.collaborators.findIndex((c) => c.id === id);
  if (idx === -1) return { ok: false as const, status: 404, error: 'Colaborador não encontrado.' };
  const v = validateCollaboratorInput(raw, true);
  if (!v.ok) return { ok: false as const, status: 400, error: v.error };
  s.collaborators[idx] = { ...s.collaborators[idx], ...v.value };
  persistState(s);
  return {
    ok: true as const,
    collaborator: s.collaborators[idx],
    snapshot: getAdminSupportProgramSnapshot(),
  };
}

export function deleteSupportCollaborator(id: string) {
  const s = loadState();
  const before = s.collaborators.length;
  s.collaborators = s.collaborators.filter((c) => c.id !== id);
  if (s.collaborators.length === before) {
    return { ok: false as const, status: 404, error: 'Colaborador não encontrado.' };
  }
  persistState(s);
  return { ok: true as const, snapshot: getAdminSupportProgramSnapshot() };
}

export function createSupportGoal(raw: Record<string, unknown>) {
  const v = validateGoalInput(raw, false);
  if (!v.ok) return { ok: false as const, status: 400, error: v.error };
  const s = loadState();
  const created: SupportGoal = {
    id: makeId('goal'),
    title: v.value.title!,
    description: v.value.description ?? '',
    metric: v.value.metric ?? 'tickets',
    period: v.value.period ?? 'mensal',
    targetValue: v.value.targetValue ?? 100,
    currentValue: v.value.currentValue ?? 0,
    unit: v.value.unit ?? 'un.',
    bonusCents: v.value.bonusCents ?? 0,
    xpReward: v.value.xpReward ?? 100,
    deadlineIso:
      v.value.deadlineIso ?? new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10),
    active: v.value.active ?? true,
  };
  s.goals.unshift(created);
  persistState(s);
  return { ok: true as const, goal: created, snapshot: getAdminSupportProgramSnapshot() };
}

export function updateSupportGoal(id: string, raw: Record<string, unknown>) {
  const s = loadState();
  const idx = s.goals.findIndex((g) => g.id === id);
  if (idx === -1) return { ok: false as const, status: 404, error: 'Meta não encontrada.' };
  const v = validateGoalInput(raw, true);
  if (!v.ok) return { ok: false as const, status: 400, error: v.error };
  s.goals[idx] = { ...s.goals[idx], ...v.value };
  persistState(s);
  return { ok: true as const, goal: s.goals[idx], snapshot: getAdminSupportProgramSnapshot() };
}

export function deleteSupportGoal(id: string) {
  const s = loadState();
  const before = s.goals.length;
  s.goals = s.goals.filter((g) => g.id !== id);
  if (s.goals.length === before) {
    return { ok: false as const, status: 404, error: 'Meta não encontrada.' };
  }
  persistState(s);
  return { ok: true as const, snapshot: getAdminSupportProgramSnapshot() };
}

export function createSupportMission(raw: Record<string, unknown>) {
  const v = validateMissionInput(raw, false);
  if (!v.ok) return { ok: false as const, status: 400, error: v.error };
  const s = loadState();
  const created: SupportMission = {
    id: makeId('mis'),
    title: v.value.title!,
    description: v.value.description ?? '',
    cadence: v.value.cadence ?? 'semanal',
    category: v.value.category ?? 'qualidade',
    targetCount: v.value.targetCount ?? 1,
    xpReward: v.value.xpReward ?? 100,
    bonusCents: v.value.bonusCents ?? 0,
    verificationHint:
      v.value.verificationHint ?? 'Informe os IDs de chamado ou link de evidência.',
    active: v.value.active ?? true,
  };
  s.missions.unshift(created);
  persistState(s);
  return { ok: true as const, mission: created, snapshot: getAdminSupportProgramSnapshot() };
}

export function updateSupportMission(id: string, raw: Record<string, unknown>) {
  const s = loadState();
  const idx = s.missions.findIndex((m) => m.id === id);
  if (idx === -1) return { ok: false as const, status: 404, error: 'Missão não encontrada.' };
  const v = validateMissionInput(raw, true);
  if (!v.ok) return { ok: false as const, status: 400, error: v.error };
  s.missions[idx] = { ...s.missions[idx], ...v.value };
  persistState(s);
  return {
    ok: true as const,
    mission: s.missions[idx],
    snapshot: getAdminSupportProgramSnapshot(),
  };
}

export function deleteSupportMission(id: string) {
  const s = loadState();
  const before = s.missions.length;
  s.missions = s.missions.filter((m) => m.id !== id);
  if (s.missions.length === before) {
    return { ok: false as const, status: 404, error: 'Missão não encontrada.' };
  }
  persistState(s);
  return { ok: true as const, snapshot: getAdminSupportProgramSnapshot() };
}

export function createSupportBonusEntry(raw: Record<string, unknown>) {
  const s = loadState();
  const collaboratorId = String(raw.collaboratorId ?? '').trim();
  const collaborator = s.collaborators.find((c) => c.id === collaboratorId);
  if (!collaborator) {
    return { ok: false as const, status: 404, error: 'Colaborador não encontrado.' };
  }
  const amountCents = Math.round(Number(raw.amountCents));
  if (!Number.isFinite(amountCents) || amountCents <= 0 || amountCents > 10_000_000) {
    return { ok: false as const, status: 400, error: 'Valor do bônus deve ser maior que zero.' };
  }
  const description = String(raw.description ?? '').trim().slice(0, 180);
  if (description.length < 3) {
    return { ok: false as const, status: 400, error: 'Descreva o motivo do lançamento.' };
  }
  const allowedTypes: SupportBonusType[] = [
    'mission_bonus',
    'goal_bonus',
    'tier_bonus',
    'adjustment',
    'payout',
  ];
  const rawType = String(raw.type ?? 'adjustment') as SupportBonusType;
  const type = allowedTypes.includes(rawType) ? rawType : 'adjustment';
  const rawStatus = String(raw.status ?? 'aprovado') as SupportBonusStatus;
  const status: SupportBonusStatus = ['pendente', 'aprovado', 'pago', 'cancelado'].includes(
    rawStatus,
  )
    ? rawStatus
    : 'aprovado';

  const nowIso = new Date().toISOString();
  const entry: SupportBonusLedgerEntry = {
    id: makeId('led'),
    collaboratorId: collaborator.id,
    collaboratorName: collaborator.name,
    type,
    status,
    amountCents,
    baseAmountCents: amountCents,
    multiplierApplied: 1,
    description,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  s.ledger.unshift(entry);
  persistState(s);
  return { ok: true as const, entry, snapshot: getAdminSupportProgramSnapshot() };
}

export function updateSupportBonusStatus(id: string, nextStatus: SupportBonusStatus) {
  const s = loadState();
  const entry = s.ledger.find((l) => l.id === id);
  if (!entry) return { ok: false as const, status: 404, error: 'Lançamento não encontrado.' };
  if (!['pendente', 'aprovado', 'pago', 'cancelado'].includes(nextStatus)) {
    return { ok: false as const, status: 400, error: 'Status inválido.' };
  }
  entry.status = nextStatus;
  entry.updatedAt = new Date().toISOString();
  persistState(s);
  return { ok: true as const, entry, snapshot: getAdminSupportProgramSnapshot() };
}

export function findSupportCollaboratorById(id: string): { id: string; name: string } | null {
  const s = loadState();
  const c = s.collaborators.find((item) => item.id === id && item.active);
  return c ? { id: c.id, name: c.name } : null;
}

export function creditCollaboratorTicketResolution(
  collaboratorId: string,
  xpAmount: number,
): { ok: boolean; newXp?: number; newResolvedTickets?: number } {
  const s = loadState();
  const c = s.collaborators.find((item) => item.id === collaboratorId && item.active);
  if (!c) return { ok: false };
  const safeXp = Math.max(0, Math.round(Number.isFinite(xpAmount) ? xpAmount : 0));
  c.xp += safeXp;
  c.resolvedTickets += 1;
  // Advance active monthly tickets goal automatically so resolved work visibly moves team goals
  const ticketGoal = s.goals.find((g) => g.active && g.metric === 'tickets' && g.period === 'mensal');
  if (ticketGoal) {
    ticketGoal.currentValue += 1;
  }
  persistState(s);
  return { ok: true, newXp: c.xp, newResolvedTickets: c.resolvedTickets };
}

