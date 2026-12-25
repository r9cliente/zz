import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_FREELANCE_ESCROW_CONFIG,
  ON_DEMAND_CATEGORIES,
  calculateShiftEscrowAmounts,
  maskPhoneForPublic,
  sanitizeEscrowConfigInput,
} from './publicFreelanceEscrow.js';
import {
  acceptShiftWorker,
  applyToPublicShift,
  createShiftRequest,
  getPublicFreelanceShifts,
  markShiftCompletedIntoEscrow,
  openShiftDispute,
  purgePublicShiftTestRecords,
  resolveShiftDispute,
  runEscrowAutoReleaseSweep,
  setShiftHoldReleaseForTest,
} from '../server/publicFreelanceStore.js';

describe('publicFreelanceEscrow pure logic', () => {
  it('defines 8 on-demand trade categories including restaurant, barber, painting and construction', () => {
    const ids = ON_DEMAND_CATEGORIES.map((c) => c.id);
    assert.equal(ids.length, 8);
    assert.ok(ids.includes('restaurante_cozinha'));
    assert.ok(ids.includes('barbearia_beleza'));
    assert.ok(ids.includes('pintura_acabamento'));
    assert.ok(ids.includes('construcao_reforma'));
  });

  it('calculates shift escrow total, platform fee and net payout accurately', () => {
    const calc = calculateShiftEscrowAmounts(2, 180, 10);
    assert.deepEqual(calc, {
      grossTotalBRL: 360,
      platformFeeBRL: 36,
      netPayoutBRL: 324,
    });
  });

  it('validates Super Admin escrow config bounds', () => {
    assert.equal(sanitizeEscrowConfigInput(DEFAULT_FREELANCE_ESCROW_CONFIG, { holdDays: 0 }).ok, false);
    assert.equal(sanitizeEscrowConfigInput(DEFAULT_FREELANCE_ESCROW_CONFIG, { holdDays: 31 }).ok, false);
    assert.equal(sanitizeEscrowConfigInput(DEFAULT_FREELANCE_ESCROW_CONFIG, { platformFeePercent: 35 }).ok, false);
    const ok = sanitizeEscrowConfigInput(DEFAULT_FREELANCE_ESCROW_CONFIG, {
      holdDays: 5,
      platformFeePercent: 12.5,
      autoReleaseEnabled: true,
    });
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.config.holdDays, 5);
      assert.equal(ok.config.platformFeePercent, 12.5);
    }
  });

  it('masks worker phone numbers for non-owners', () => {
    assert.equal(maskPhoneForPublic('11988112233'), '(**) *****-2233');
  });
});

describe('publicFreelanceStore escrow lifecycle', () => {
  const ownerA = '__test_shift_owner_a__';
  const otherTenant = '__test_shift_other__';

  it('enforces hold days, pauses on dispute, resolves 50/50, and auto-releases when undisputed', () => {
    try {
      // Shift 1: disputed case
      const s1 = createShiftRequest(ownerA, 'Restaurante Teste', {
        category: 'restaurante_cozinha',
        roleTitle: '2 Garçons Urgentes',
        description: 'Falta de 2 colaboradores no jantar de hoje.',
        quantityNeeded: 2,
        ratePerWorkerBRL: 200,
        city: 'São Paulo, SP',
        neighborhood: 'Centro',
        urgency: 'urgente_hoje',
      });
      assert.equal(s1.ok, true);
      if (!s1.ok) return;

      // Public worker applies
      const app1 = applyToPublicShift(s1.shift.id, {
        workerName: 'João Teste',
        workerRole: 'Garçom',
        workerPhone: '11999990001',
        workerCity: 'São Paulo, SP',
        experienceNote: 'Experiência de 5 anos em salão cheio.',
      });
      assert.equal(app1.ok, true);
      if (!app1.ok) return;

      // Duplicate phone blocked
      const dup = applyToPublicShift(s1.shift.id, {
        workerName: 'João Duplicado',
        workerPhone: '11999990001',
        experienceNote: 'Segunda tentativa com mesmo telefone.',
      });
      assert.equal(dup.ok, false);
      if (!dup.ok) assert.equal(dup.status, 409);

      // Non-owner cannot accept worker
      const badAccept = acceptShiftWorker(otherTenant, false, s1.shift.id, app1.application.id);
      assert.equal(badAccept.ok, false);
      if (!badAccept.ok) assert.equal(badAccept.status, 403);

      // Public listing includes shift and hides disputes
      const pub = getPublicFreelanceShifts({ category: 'restaurante_cozinha' });
      assert.ok(pub.shifts.some((s) => s.id === s1.shift.id));

      // Owner accepts and moves to 3-day escrow
      assert.equal(acceptShiftWorker(ownerA, false, s1.shift.id, app1.application.id).ok, true);
      const held1 = markShiftCompletedIntoEscrow(ownerA, false, s1.shift.id);
      assert.equal(held1.ok, true);
      if (!held1.ok) return;
      assert.equal(held1.shift.escrowStatus, 'retido');
      assert.equal(held1.shift.holdDaysApplied, 3);

      // Sweep BEFORE expiry must NOT release
      const earlySweep = runEscrowAutoReleaseSweep();
      assert.ok(!earlySweep.releasedIds.includes(s1.shift.id));

      // Open dispute pauses auto-release even after deadline passes
      const disp = openShiftDispute(ownerA, 'Restaurante Teste', false, s1.shift.id, {
        reason: 'Colaborador saiu 2 horas antes do término combinado.',
      });
      assert.equal(disp.ok, true);
      setShiftHoldReleaseForTest(s1.shift.id, new Date(Date.now() - 3_600_000).toISOString());
      const pausedSweep = runEscrowAutoReleaseSweep();
      assert.ok(!pausedSweep.releasedIds.includes(s1.shift.id));

      // Super Admin resolves 50/50
      const resolved = resolveShiftDispute(s1.shift.id, 'dividir_50_50', 'Acordo entre as partes.');
      assert.equal(resolved.ok, true);
      if (resolved.ok) assert.equal(resolved.shift.escrowStatus, 'dividido');

      // Shift 2: clean auto-release after hold deadline
      const s2 = createShiftRequest(ownerA, 'Barbearia Teste', {
        category: 'barbearia_beleza',
        roleTitle: '1 Barbeiro Substituto',
        description: 'Substituição de agenda completa no sábado.',
        quantityNeeded: 1,
        ratePerWorkerBRL: 220,
        city: 'Curitiba, PR',
        neighborhood: 'Batel',
        urgency: 'em_24h',
      });
      assert.equal(s2.ok, true);
      if (!s2.ok) return;
      const app2 = applyToPublicShift(s2.shift.id, {
        workerName: 'Pedro Barbeiro',
        workerPhone: '41988887777',
        experienceNote: 'Especialista em degradê e barba.',
      });
      assert.equal(app2.ok, true);
      if (!app2.ok) return;
      assert.equal(acceptShiftWorker(ownerA, false, s2.shift.id, app2.application.id).ok, true);
      assert.equal(markShiftCompletedIntoEscrow(ownerA, false, s2.shift.id).ok, true);
      setShiftHoldReleaseForTest(s2.shift.id, new Date(Date.now() - 60_000).toISOString());

      const autoSweep = runEscrowAutoReleaseSweep();
      assert.ok(autoSweep.releasedIds.includes(s2.shift.id));
    } finally {
      purgePublicShiftTestRecords({ ownerTenantId: ownerA });
    }
  });
});
