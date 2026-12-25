import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AUDIT_GENESIS_HASH,
  appendChainedAuditEntry,
  verifyAuditChain,
} from './securityAuditChain.js';
import { scoreShiftEscrowRisk } from './escrowRisk.js';

test('hash-chained audit log verifies intact entries, catches tampering, and prunes cleanly with anchorHash', () => {
  let chain: ReturnType<typeof appendChainedAuditEntry>['chain'] = [];
  let anchor = AUDIT_GENESIS_HASH;

  for (let i = 1; i <= 5; i += 1) {
    const res = appendChainedAuditEntry(
      chain,
      anchor,
      {
        id: `evt_${i}`,
        kind: 'invalid_license',
        severity: 'warning',
        ip: '203.0.113.5',
        route: '/api/licenses/validate',
        summary: `Evento ${i}`,
        createdAt: `2026-12-25T10:0${i}:00Z`,
      },
      3, // force pruning after 3 entries
    );
    chain = res.chain;
    anchor = res.anchorHash;
  }

  assert.equal(chain.length, 3);
  assert.notEqual(anchor, AUDIT_GENESIS_HASH);
  const ok = verifyAuditChain(chain, anchor);
  assert.equal(ok.valid, true);
  assert.equal(ok.checkedCount, 3);

  // Tamper one summary character -> verification MUST fail
  const tampered = chain.map((e, idx) => (idx === 1 ? { ...e, summary: 'ALTERADO' } : e));
  const bad = verifyAuditChain(tampered, anchor);
  assert.equal(bad.valid, false);
  assert.equal(bad.brokenAtId, tampered[1].id);
});

test('scoreShiftEscrowRisk allows normal low-risk shifts and holds high-risk payouts', () => {
  const normal = scoreShiftEscrowRisk(
    {
      grossTotalBRL: 360,
      quantityNeeded: 2,
      urgency: 'agendado',
      roleTitle: 'Garçom para jantar',
      description: 'Atendimento de salão no sábado à noite.',
    },
    { priorDisputesByTenant: 0, totalShiftsByTenant: 6 },
  );
  assert.equal(normal.level, 'baixo');
  assert.equal(normal.shouldHoldAutoRelease, false);

  const risky = scoreShiftEscrowRisk(
    {
      grossTotalBRL: 3600,
      quantityNeeded: 5,
      urgency: 'urgente_hoje',
      roleTitle: 'Equipe urgente',
      description: 'Pagamento liberado mediante depósito antecipado.',
    },
    { priorDisputesByTenant: 2, totalShiftsByTenant: 1, hasRecentPayoutChange: true },
  );
  assert.equal(risky.level, 'alto');
  assert.equal(risky.shouldHoldAutoRelease, true);
  assert.ok(risky.reasons.length >= 4);
});
