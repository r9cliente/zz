import assert from 'node:assert/strict';
import test from 'node:test';
import { verifyAuditChain } from '../shared/securityAuditChain.js';
import {
  applyContentReportToState,
  applyResolveContentReportToState,
  buildQuarantineKey,
  createEmptySecurityGuardState,
} from './securityGuard.js';
import {
  clearStepUpStateForTests,
  consumeStepUpProof,
  createStepUpChallenge,
  verifyStepUpChallenge,
} from './stepUpGuard.js';

test('stepUpGuard enforces CSPRNG 6-digit verification, actor binding, and single-use proof tokens', () => {
  clearStepUpStateForTests();
  const baseNow = 1_700_000_000_000;
  const challenge = createStepUpChallenge('user_a', 'pix_webhook_config', baseNow);
  assert.match(challenge.code, /^\d{6}$/);

  // Wrong actor cannot verify
  const wrongActor = verifyStepUpChallenge(
    { challengeId: challenge.challengeId, code: challenge.code, actorKey: 'user_b' },
    baseNow + 1000,
  );
  assert.equal(wrongActor.ok, false);

  // Valid actor + valid code succeeds and returns proof token
  const ok = verifyStepUpChallenge(
    {
      challengeId: challenge.challengeId,
      code: challenge.code,
      actorKey: 'user_a',
      action: 'pix_webhook_config',
    },
    baseNow + 2000,
  );
  assert.equal(ok.ok, true);
  if (!ok.ok) return;

  // Proof token works once for matching actor & action
  assert.equal(
    consumeStepUpProof(
      { proofToken: ok.proofToken, actorKey: 'user_a', action: 'partner_payout_change' },
      baseNow + 3000,
    ).ok,
    false,
  );
  assert.equal(
    consumeStepUpProof(
      { proofToken: ok.proofToken, actorKey: 'user_a', action: 'pix_webhook_config' },
      baseNow + 3000,
    ).ok,
    true,
  );
  // Replay rejected
  assert.equal(
    consumeStepUpProof(
      { proofToken: ok.proofToken, actorKey: 'user_a', action: 'pix_webhook_config' },
      baseNow + 4000,
    ).ok,
    false,
  );
});

test('stepUpGuard locks out after max wrong attempts and rejects expired challenges', () => {
  clearStepUpStateForTests();
  const baseNow = 1_700_000_000_000;
  const ch = createStepUpChallenge('user_x', 'partner_payout_change', baseNow);
  const wrongCode = ch.code === '000000' ? '111111' : '000000';

  for (let i = 1; i <= 5; i += 1) {
    const attempt = verifyStepUpChallenge(
      { challengeId: ch.challengeId, code: wrongCode, actorKey: 'user_x' },
      baseNow + i * 1000,
    );
    assert.equal(attempt.ok, false);
  }
  // Even the right code fails after lockout
  assert.equal(
    verifyStepUpChallenge(
      { challengeId: ch.challengeId, code: ch.code, actorKey: 'user_x' },
      baseNow + 6000,
    ).ok,
    false,
  );

  // Expired challenge fails
  const ch2 = createStepUpChallenge('user_y', 'pix_webhook_config', baseNow);
  assert.equal(
    verifyStepUpChallenge(
      { challengeId: ch2.challengeId, code: ch2.code, actorKey: 'user_y' },
      baseNow + 11 * 60_000,
    ).ok,
    false,
  );
});

test('community reports deduplicate per reporter, auto-quarantine at threshold, and preserve audit chain integrity', () => {
  const st = createEmptySecurityGuardState();
  const qKey = buildQuarantineKey('shift', 'shift_99');

  const r1 = applyContentReportToState(st, {
    targetType: 'shift',
    targetId: 'shift_99',
    targetLabel: 'Chamado suspeito',
    reason: 'Golpe',
    details: 'Pediu taxa adiantada.',
    reporterKey: 'u1',
    reporterIp: '198.51.100.1',
    nowMs: 1_700_000_001_000,
  });
  assert.equal(r1.duplicate, false);
  assert.equal(r1.quarantined, false);

  // Duplicate by same reporter does NOT increment count
  const dup = applyContentReportToState(st, {
    targetType: 'shift',
    targetId: 'shift_99',
    targetLabel: 'Chamado suspeito',
    reason: 'Golpe',
    details: 'De novo',
    reporterKey: 'u1',
    reporterIp: '198.51.100.1',
    nowMs: 1_700_000_002_000,
  });
  assert.equal(dup.duplicate, true);
  assert.equal(dup.distinctOpenReports, 1);

  const r2 = applyContentReportToState(st, {
    targetType: 'shift',
    targetId: 'shift_99',
    targetLabel: 'Chamado suspeito',
    reason: 'Link suspeito',
    details: '',
    reporterKey: 'u2',
    reporterIp: '198.51.100.2',
    nowMs: 1_700_000_003_000,
  });
  assert.equal(r2.quarantined, false);

  // 3rd distinct reporter triggers automatic quarantine
  const r3 = applyContentReportToState(st, {
    targetType: 'shift',
    targetId: 'shift_99',
    targetLabel: 'Chamado suspeito',
    reason: 'Cobrança indevida',
    details: '',
    reporterKey: 'u3',
    reporterIp: '198.51.100.3',
    nowMs: 1_700_000_004_000,
  });
  assert.equal(r3.newlyQuarantined, true);
  assert.equal(r3.quarantined, true);
  assert.equal(st.quarantinedTargets[qKey], true);

  // Super Admin approves -> quarantine lifted
  const resolved = applyResolveContentReportToState(st, r3.report.id, 'approve', '127.0.0.1', 1_700_000_005_000);
  assert.equal(resolved.ok, true);
  assert.equal(Boolean(st.quarantinedTargets[qKey]), false);

  // Every action appended to the tamper-evident hash chain must verify cleanly
  const chainCheck = verifyAuditChain(st.auditChain, st.chainAnchorHash);
  assert.equal(chainCheck.valid, true);
  assert.equal(chainCheck.checkedCount, 4);
});
