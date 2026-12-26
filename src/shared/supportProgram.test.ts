import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SUPPORT_TIERS,
  buildSupportLeaderboard,
  calculateGoalProgressPct,
  calculateMultipliedBonusCents,
  computeSupportBonusSummary,
  isGoalAchieved,
  resolveSupportTier,
  simulateMonthlyBonusCents,
  validateCollaboratorInput,
  validateGoalInput,
  validateMissionSubmissionInput,
  type SupportBonusLedgerEntry,
  type SupportCollaborator,
} from './supportProgram';

test('resolveSupportTier maps XP to exact tier boundaries and progress', () => {
  const b = resolveSupportTier(400, DEFAULT_SUPPORT_TIERS);
  assert.equal(b.currentTier.id, 'bronze');
  assert.equal(b.nextTier?.id, 'prata');
  assert.equal(b.xpNeededForNext, 800);
  assert.equal(b.progressPct, 33);

  const o = resolveSupportTier(2800, DEFAULT_SUPPORT_TIERS);
  assert.equal(o.currentTier.id, 'ouro');
  assert.equal(o.nextTier?.id, 'diamante');
  assert.equal(o.progressPct, 0);

  const d = resolveSupportTier(6200, DEFAULT_SUPPORT_TIERS);
  assert.equal(d.currentTier.id, 'diamante');
  assert.equal(d.nextTier, null);
  assert.equal(d.progressPct, 100);
});

test('calculateGoalProgressPct and isGoalAchieved support higher-is-better and lower-is-better metrics', () => {
  assert.equal(
    calculateGoalProgressPct({ metric: 'tickets', targetValue: 200, currentValue: 150 }),
    75,
  );
  assert.equal(
    isGoalAchieved({ metric: 'tickets', targetValue: 200, currentValue: 200 }),
    true,
  );
  assert.equal(
    calculateGoalProgressPct({ metric: 'sla', targetValue: 96, currentValue: 95.8 }),
    99,
  );
  assert.equal(
    isGoalAchieved({ metric: 'sla', targetValue: 96, currentValue: 95.8 }),
    false,
  );

  // Lower first response time is better
  assert.equal(
    calculateGoalProgressPct({ metric: 'first_response_min', targetValue: 5, currentValue: 4 }),
    100,
  );
  assert.equal(
    isGoalAchieved({ metric: 'first_response_min', targetValue: 5, currentValue: 4 }),
    true,
  );
  assert.equal(
    calculateGoalProgressPct({ metric: 'first_response_min', targetValue: 5, currentValue: 10 }),
    50,
  );
  assert.equal(
    isGoalAchieved({ metric: 'first_response_min', targetValue: 5, currentValue: 10 }),
    false,
  );
});

test('bonus calculation, tier multiplier, simulator, and leaderboard order', () => {
  assert.equal(calculateMultipliedBonusCents(10000, 1.3), 13000);

  const sim = simulateMonthlyBonusCents({
    xp: 3100,
    missionsCompletedBonusCents: 40000,
    goalsHitBonusCents: 25000,
    csatScore: 4.9,
    slaCompliancePct: 97,
  });
  assert.equal(sim.tier.id, 'ouro');
  assert.equal(sim.multipliedMissionsCents, 52000);
  assert.equal(sim.tierFixedCents, 35000);
  assert.equal(sim.qualityBoosterCents, 15000);
  assert.equal(sim.totalEstimatedCents, 127000);

  const collaborators: SupportCollaborator[] = [
    {
      id: 'c1',
      name: 'Ana Silva',
      email: 'ana@empresa.com',
      role: 'N2',
      shift: 'Comercial',
      avatarInitials: 'AS',
      xp: 1800,
      resolvedTickets: 120,
      avgFirstResponseMin: 4.2,
      csatScore: 4.8,
      slaCompliancePct: 96,
      activeStreakDays: 8,
      monthlyBaseSalaryCents: 350000,
      completedMissionIds: ['m1'],
      active: true,
      joinedAt: '2026-01-10',
    },
    {
      id: 'c2',
      name: 'Bruno Rocha',
      email: 'bruno@empresa.com',
      role: 'N3',
      shift: 'Manhã',
      avatarInitials: 'BR',
      xp: 3400,
      resolvedTickets: 210,
      avgFirstResponseMin: 3.5,
      csatScore: 4.9,
      slaCompliancePct: 98,
      activeStreakDays: 14,
      monthlyBaseSalaryCents: 450000,
      completedMissionIds: ['m1', 'm2'],
      active: true,
      joinedAt: '2025-11-01',
    },
  ];

  const ledger: SupportBonusLedgerEntry[] = [
    {
      id: 'b1',
      collaboratorId: 'c1',
      collaboratorName: 'Ana Silva',
      type: 'mission_bonus',
      status: 'pendente',
      amountCents: 11500,
      baseAmountCents: 10000,
      multiplierApplied: 1.15,
      description: 'Missão Zero Fila',
      createdAt: '2026-12-20T10:00:00.000Z',
      updatedAt: '2026-12-20T10:00:00.000Z',
    },
    {
      id: 'b2',
      collaboratorId: 'c1',
      collaboratorName: 'Ana Silva',
      type: 'goal_bonus',
      status: 'pago',
      amountCents: 20000,
      baseAmountCents: 20000,
      multiplierApplied: 1,
      description: 'Meta mensal CSAT',
      createdAt: '2026-12-10T10:00:00.000Z',
      updatedAt: '2026-12-15T10:00:00.000Z',
    },
    {
      id: 'b3',
      collaboratorId: 'c1',
      collaboratorName: 'Ana Silva',
      type: 'adjustment',
      status: 'cancelado',
      amountCents: 50000,
      baseAmountCents: 50000,
      multiplierApplied: 1,
      description: 'Cancelado',
      createdAt: '2026-12-12T10:00:00.000Z',
      updatedAt: '2026-12-12T10:00:00.000Z',
    },
  ];

  const summary = computeSupportBonusSummary(collaborators[0], ledger);
  assert.equal(summary.pendingCents, 11500);
  assert.equal(summary.paidCents, 20000);
  assert.equal(summary.totalEarnedCents, 31500);

  const board = buildSupportLeaderboard(collaborators, ledger);
  assert.equal(board[0].collaborator.id, 'c2');
  assert.equal(board[0].rank, 1);
  assert.equal(board[1].collaborator.id, 'c1');
  assert.equal(board[1].rank, 2);
});

test('validators enforce required fields and numeric boundaries', () => {
  assert.equal(validateCollaboratorInput({ name: 'A', email: 'bad' }).ok, false);
  const okCol = validateCollaboratorInput({
    name: 'Carla Mendes',
    email: 'carla@empresa.com',
    role: 'Onboarding',
    csatScore: 4.9,
  });
  assert.equal(okCol.ok, true);

  assert.equal(validateGoalInput({ title: 'Meta', targetValue: -1 }).ok, false);
  assert.equal(
    validateMissionSubmissionInput({ collaboratorId: '', proofNote: 'curto' }).ok,
    false,
  );
  assert.equal(
    validateMissionSubmissionInput({
      collaboratorId: 'c1',
      proofNote: 'Resolvido chamado #4421 e #4422 dentro do SLA.',
      referenceCode: '#4421',
    }).ok,
    true,
  );
});
