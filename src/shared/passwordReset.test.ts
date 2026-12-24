import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  buildSafeWhatsappResetHref,
  evaluateResetStatus,
  normalizeResetTtlMinutes,
  validateNewPasswordInput,
} from './passwordReset.js';
import {
  completePasswordReset,
  createPasswordResetToken,
  deleteCredentialByTenantEmail,
  deletePasswordResetRecordsByIds,
  recordPasswordResetChannel,
  verifyPasswordResetToken,
} from '../server/passwordResetStore.js';

describe('passwordReset shared helpers & secure store', () => {
  it('normalizes allowed TTL values and validates password rules', () => {
    assert.equal(normalizeResetTtlMinutes(30), 30);
    assert.equal(normalizeResetTtlMinutes(60), 60);
    assert.equal(normalizeResetTtlMinutes(1440), 1440);
    assert.equal(normalizeResetTtlMinutes(999), 60);

    assert.equal(validateNewPasswordInput('short', 'short').valid, false);
    assert.equal(validateNewPasswordInput('StrongPass1', 'Different1').valid, false);
    assert.equal(validateNewPasswordInput('StrongPass1', 'StrongPass1').valid, true);
  });

  it('builds safe WhatsApp reset links and rejects invalid phones', () => {
    const href = buildSafeWhatsappResetHref('(11) 98765-4321', 'Olá https://example.com');
    assert.ok(href?.startsWith('https://wa.me/5511987654321?text='));
    assert.equal(buildSafeWhatsappResetHref('123', 'msg'), null);
  });

  it('evaluates status transitions properly', () => {
    const now = Date.now();
    assert.equal(evaluateResetStatus({ expiresAt: new Date(now + 60_000).toISOString() }, now), 'pendente');
    assert.equal(evaluateResetStatus({ expiresAt: new Date(now - 1000).toISOString() }, now), 'expirado');
    assert.equal(
      evaluateResetStatus({ expiresAt: new Date(now + 60_000).toISOString(), revokedAt: new Date(now).toISOString() }, now),
      'revogado',
    );
    assert.equal(
      evaluateResetStatus({ expiresAt: new Date(now + 60_000).toISOString(), usedAt: new Date(now).toISOString() }, now),
      'usado',
    );
  });

  it('revokes prior pending tokens, enforces single-use, and stores only hashes', () => {
    const tenantId = `ten-pwr-test-${Date.now()}`;
    const email = `reset-test-${Date.now()}@empresa.test`;
    const first = createPasswordResetToken({
      tenantId,
      companyName: 'Teste Reset Ltda',
      ownerName: 'Maria Reset',
      ownerEmail: email,
      ownerPhone: '11999887766',
      createdBy: 'r9cliente@gmail.com',
      ttlMinutes: 60,
    });
    const second = createPasswordResetToken({
      tenantId,
      companyName: 'Teste Reset Ltda',
      ownerName: 'Maria Reset',
      ownerEmail: email,
      ownerPhone: '11999887766',
      createdBy: 'r9cliente@gmail.com',
      ttlMinutes: 60,
    });

    try {
      const checkFirst = verifyPasswordResetToken(first.rawToken);
      assert.equal(checkFirst.valid, false);
      if (!checkFirst.valid) assert.equal(checkFirst.reason, 'revoked');

      const checkSecond = verifyPasswordResetToken(second.rawToken);
      assert.equal(checkSecond.valid, true);

      const tracked = recordPasswordResetChannel(second.entry.id, 'whatsapp');
      assert.ok(tracked?.channelsUsed.includes('whatsapp'));

      const secretPwd = 'NovaSenhaSegura!2026';
      const done = completePasswordReset({
        token: second.rawToken,
        password: secretPwd,
        confirmPassword: secretPwd,
      });
      assert.equal(done.ok, true);

      // Replaying used token must fail
      const replay = verifyPasswordResetToken(second.rawToken);
      assert.equal(replay.valid, false);
      if (!replay.valid) assert.equal(replay.reason, 'used');

      // Neither raw token nor plaintext password may appear in persisted file
      const storePath = path.resolve(process.cwd(), '.data', 'password-resets.json');
      const rawDisk = fs.readFileSync(storePath, 'utf8');
      assert.equal(rawDisk.includes(second.rawToken), false);
      assert.equal(rawDisk.includes(secretPwd), false);
    } finally {
      deletePasswordResetRecordsByIds([first.entry.id, second.entry.id]);
      deleteCredentialByTenantEmail(tenantId, email);
    }
  });
});
