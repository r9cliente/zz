import crypto from 'node:crypto';

export type StepUpAction =
  | 'pix_webhook_config'
  | 'partner_payout_change'
  | 'security_config'
  | 'escrow_manual_release';

export const ALLOWED_STEP_UP_ACTIONS = new Set<StepUpAction>([
  'pix_webhook_config',
  'partner_payout_change',
  'security_config',
  'escrow_manual_release',
]);

export interface StepUpChallengeRecord {
  challengeId: string;
  actorKey: string;
  action: StepUpAction;
  codeHash: string;
  salt: string;
  attempts: number;
  maxAttempts: number;
  createdAtMs: number;
  expiresAtMs: number;
  verified: boolean;
}

export interface StepUpProofRecord {
  tokenHash: string;
  actorKey: string;
  action: StepUpAction;
  createdAtMs: number;
  expiresAtMs: number;
  used: boolean;
}

const CHALLENGE_TTL_MS = 10 * 60_000;
const PROOF_TTL_MS = 10 * 60_000;
const MAX_ATTEMPTS = 5;
const MAX_STORE_SIZE = 500;

const challenges = new Map<string, StepUpChallengeRecord>();
const proofs = new Map<string, StepUpProofRecord>();

function hashSecret(secret: string, salt: string): string {
  return crypto.createHash('sha256').update(`${salt}:${secret}`).digest('hex');
}

function safeHexEqual(aHex: string, bHex: string): boolean {
  if (aHex.length !== bHex.length) return false;
  const aBuf = Buffer.from(aHex, 'hex');
  const bBuf = Buffer.from(bHex, 'hex');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function pruneExpired(nowMs: number): void {
  for (const [id, rec] of challenges.entries()) {
    if (rec.expiresAtMs <= nowMs || rec.verified) {
      challenges.delete(id);
    }
  }
  for (const [id, rec] of proofs.entries()) {
    if (rec.expiresAtMs <= nowMs || rec.used) {
      proofs.delete(id);
    }
  }
  if (challenges.size > MAX_STORE_SIZE) {
    const excess = challenges.size - MAX_STORE_SIZE;
    let removed = 0;
    for (const key of challenges.keys()) {
      challenges.delete(key);
      removed += 1;
      if (removed >= excess) break;
    }
  }
  if (proofs.size > MAX_STORE_SIZE) {
    const excess = proofs.size - MAX_STORE_SIZE;
    let removed = 0;
    for (const key of proofs.keys()) {
      proofs.delete(key);
      removed += 1;
      if (removed >= excess) break;
    }
  }
}

export function isValidStepUpAction(raw: unknown): raw is StepUpAction {
  return typeof raw === 'string' && ALLOWED_STEP_UP_ACTIONS.has(raw as StepUpAction);
}

export function createStepUpChallenge(
  actorKey: string,
  action: StepUpAction,
  nowMs = Date.now(),
): {
  challengeId: string;
  code: string;
  action: StepUpAction;
  expiresAtIso: string;
  maxAttempts: number;
} {
  pruneExpired(nowMs);
  const cleanActor = actorKey.trim();
  const code = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(16).toString('hex');
  const challengeId = `su_${crypto.randomBytes(12).toString('hex')}`;
  const expiresAtMs = nowMs + CHALLENGE_TTL_MS;

  challenges.set(challengeId, {
    challengeId,
    actorKey: cleanActor,
    action,
    codeHash: hashSecret(code, salt),
    salt,
    attempts: 0,
    maxAttempts: MAX_ATTEMPTS,
    createdAtMs: nowMs,
    expiresAtMs,
    verified: false,
  });

  return {
    challengeId,
    code,
    action,
    expiresAtIso: new Date(expiresAtMs).toISOString(),
    maxAttempts: MAX_ATTEMPTS,
  };
}

export function verifyStepUpChallenge(
  input: {
    challengeId: string;
    code: string;
    actorKey: string;
    action?: StepUpAction;
  },
  nowMs = Date.now(),
):
  | { ok: true; proofToken: string; action: StepUpAction; expiresAtIso: string }
  | { ok: false; error: string; remainingAttempts?: number } {
  pruneExpired(nowMs);
  const rec = challenges.get(input.challengeId.trim());
  if (!rec) {
    return { ok: false, error: 'Código expirado ou inválido. Solicite um novo código.' };
  }
  if (rec.actorKey !== input.actorKey.trim()) {
    return { ok: false, error: 'Este código não pertence à sessão atual.' };
  }
  if (input.action && rec.action !== input.action) {
    return { ok: false, error: 'Este código foi emitido para outra ação.' };
  }
  if (rec.expiresAtMs <= nowMs) {
    challenges.delete(rec.challengeId);
    return { ok: false, error: 'O código expirou. Solicite um novo código.' };
  }
  if (rec.attempts >= rec.maxAttempts) {
    challenges.delete(rec.challengeId);
    return { ok: false, error: 'Limite de tentativas atingido. Solicite um novo código.' };
  }

  const normalizedCode = input.code.replace(/\D/g, '');
  const candidateHash = hashSecret(normalizedCode, rec.salt);
  const matched = normalizedCode.length === 6 && safeHexEqual(candidateHash, rec.codeHash);

  if (!matched) {
    rec.attempts += 1;
    const remaining = Math.max(0, rec.maxAttempts - rec.attempts);
    if (remaining === 0) {
      challenges.delete(rec.challengeId);
      return { ok: false, error: 'Código incorreto. Limite de tentativas atingido.' };
    }
    return {
      ok: false,
      error: `Código incorreto. Restam ${remaining} tentativa(s).`,
      remainingAttempts: remaining,
    };
  }

  rec.verified = true;
  challenges.delete(rec.challengeId);

  const proofToken = `sp_${crypto.randomBytes(24).toString('base64url')}`;
  const proofExpiresAtMs = nowMs + PROOF_TTL_MS;
  const tokenHash = crypto.createHash('sha256').update(proofToken).digest('hex');

  proofs.set(tokenHash, {
    tokenHash,
    actorKey: rec.actorKey,
    action: rec.action,
    createdAtMs: nowMs,
    expiresAtMs: proofExpiresAtMs,
    used: false,
  });

  return {
    ok: true,
    proofToken,
    action: rec.action,
    expiresAtIso: new Date(proofExpiresAtMs).toISOString(),
  };
}

export function consumeStepUpProof(
  input: {
    proofToken: string;
    actorKey: string;
    action: StepUpAction;
  },
  nowMs = Date.now(),
): { ok: true } | { ok: false; error: string } {
  pruneExpired(nowMs);
  const cleanToken = input.proofToken.trim();
  if (!cleanToken) {
    return { ok: false, error: 'Confirmação extra ausente.' };
  }
  const tokenHash = crypto.createHash('sha256').update(cleanToken).digest('hex');
  const rec = proofs.get(tokenHash);
  if (!rec || rec.used || rec.expiresAtMs <= nowMs) {
    return { ok: false, error: 'Comprovante de confirmação expirado ou já utilizado.' };
  }
  if (rec.actorKey !== input.actorKey.trim() || rec.action !== input.action) {
    return { ok: false, error: 'Comprovante inválido para esta ação ou conta.' };
  }
  rec.used = true;
  proofs.delete(tokenHash);
  return { ok: true };
}

export function clearStepUpStateForTests(): void {
  challenges.clear();
  proofs.clear();
}
