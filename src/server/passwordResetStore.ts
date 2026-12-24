import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  evaluateResetStatus,
  normalizeResetTtlMinutes,
  validateNewPasswordInput,
  type PasswordResetAuditEntry,
  type PasswordResetChannel,
} from '../shared/passwordReset.js';

interface StoredResetRecord {
  id: string;
  tokenHash: string;
  tenantId: string;
  companyName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone?: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  usedAt?: string;
  revokedAt?: string;
  channelsUsed: PasswordResetChannel[];
  ttlMinutes: number;
}

interface StoredCredentialRecord {
  email: string;
  tenantId: string;
  passwordHash: string;
  salt: string;
  updatedAt: string;
}

interface PersistedResetFile {
  resets: StoredResetRecord[];
  credentials: StoredCredentialRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const RESET_FILE = path.join(DATA_DIR, 'password-resets.json');
const MAX_RECORDS = 300;

function loadState(): PersistedResetFile {
  try {
    if (fs.existsSync(RESET_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(RESET_FILE, 'utf8')) as Partial<PersistedResetFile>;
      return {
        resets: Array.isArray(parsed.resets) ? parsed.resets.slice(0, MAX_RECORDS) : [],
        credentials: Array.isArray(parsed.credentials) ? parsed.credentials : [],
      };
    }
  } catch {
    // ignore corrupt/missing file
  }
  return { resets: [], credentials: [] };
}

const state: PersistedResetFile = loadState();

function persistState(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(RESET_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch {
    // ignore write failures in restricted environments
  }
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function safeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function toPublicEntry(rec: StoredResetRecord, nowMs = Date.now()): PasswordResetAuditEntry {
  return {
    id: rec.id,
    tenantId: rec.tenantId,
    companyName: rec.companyName,
    ownerName: rec.ownerName,
    ownerEmail: rec.ownerEmail,
    ownerPhone: rec.ownerPhone,
    createdBy: rec.createdBy,
    createdAt: rec.createdAt,
    expiresAt: rec.expiresAt,
    usedAt: rec.usedAt,
    revokedAt: rec.revokedAt,
    channelsUsed: [...rec.channelsUsed],
    status: evaluateResetStatus(rec, nowMs),
    ttlMinutes: rec.ttlMinutes,
  };
}

export function createPasswordResetToken(input: {
  tenantId: string;
  companyName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone?: string;
  createdBy: string;
  ttlMinutes?: unknown;
  initialChannel?: PasswordResetChannel;
}): { rawToken: string; entry: PasswordResetAuditEntry } {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const ttlMinutes = normalizeResetTtlMinutes(input.ttlMinutes);
  const expiresAt = new Date(nowMs + ttlMinutes * 60_000).toISOString();
  const cleanEmail = input.ownerEmail.trim().toLowerCase();

  // Revoke any previous pending reset links for the same tenant or e-mail
  for (const existing of state.resets) {
    if (
      !existing.usedAt &&
      !existing.revokedAt &&
      (existing.tenantId === input.tenantId || existing.ownerEmail === cleanEmail)
    ) {
      existing.revokedAt = nowIso;
    }
  }

  const rawToken = crypto.randomBytes(32).toString('base64url');
  const record: StoredResetRecord = {
    id: `pwr-${nowMs.toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    tokenHash: sha256Hex(rawToken),
    tenantId: input.tenantId,
    companyName: input.companyName,
    ownerName: input.ownerName,
    ownerEmail: cleanEmail,
    ownerPhone: input.ownerPhone,
    createdBy: input.createdBy,
    createdAt: nowIso,
    expiresAt,
    channelsUsed: input.initialChannel ? [input.initialChannel] : [],
    ttlMinutes,
  };

  state.resets.unshift(record);
  if (state.resets.length > MAX_RECORDS) {
    state.resets.length = MAX_RECORDS;
  }
  persistState();

  return { rawToken, entry: toPublicEntry(record, nowMs) };
}

export function recordPasswordResetChannel(
  id: string,
  channel: PasswordResetChannel,
): PasswordResetAuditEntry | null {
  const found = state.resets.find((r) => r.id === id);
  if (!found) return null;
  if (!found.channelsUsed.includes(channel)) {
    found.channelsUsed.push(channel);
    persistState();
  }
  return toPublicEntry(found);
}

export function listPasswordResetHistory(tenantId?: string, limit = 30): PasswordResetAuditEntry[] {
  const nowMs = Date.now();
  const filtered = tenantId
    ? state.resets.filter((r) => r.tenantId === tenantId)
    : state.resets;
  return filtered
    .slice(0, Math.max(1, Math.min(100, limit)))
    .map((r) => toPublicEntry(r, nowMs));
}

export function verifyPasswordResetToken(
  rawToken: string,
):
  | { valid: true; entry: PasswordResetAuditEntry }
  | { valid: false; reason: 'invalid' | 'expired' | 'used' | 'revoked'; error: string } {
  const cleaned = typeof rawToken === 'string' ? rawToken.trim() : '';
  if (cleaned.length < 24 || cleaned.length > 128) {
    return { valid: false, reason: 'invalid', error: 'Link de redefinição inválido.' };
  }
  const hash = sha256Hex(cleaned);
  const found = state.resets.find((r) => safeHexEqual(r.tokenHash, hash));
  if (!found) {
    return { valid: false, reason: 'invalid', error: 'Link de redefinição não encontrado.' };
  }
  const status = evaluateResetStatus(found);
  if (status === 'usado') {
    return { valid: false, reason: 'used', error: 'Este link já foi utilizado. Solicite um novo ao administrador.' };
  }
  if (status === 'revogado') {
    return { valid: false, reason: 'revoked', error: 'Este link foi substituído por um mais recente.' };
  }
  if (status === 'expirado') {
    return { valid: false, reason: 'expired', error: 'Este link expirou. Solicite um novo ao administrador.' };
  }
  return { valid: true, entry: toPublicEntry(found) };
}

export function completePasswordReset(input: {
  token: string;
  password: unknown;
  confirmPassword: unknown;
}): { ok: true; email: string; companyName: string } | { ok: false; error: string } {
  const pwdCheck = validateNewPasswordInput(input.password, input.confirmPassword);
  if (!pwdCheck.valid) {
    return { ok: false, error: pwdCheck.error };
  }
  const cleaned = typeof input.token === 'string' ? input.token.trim() : '';
  if (cleaned.length < 24 || cleaned.length > 128) {
    return { ok: false, error: 'Link de redefinição inválido.' };
  }
  const hash = sha256Hex(cleaned);
  const found = state.resets.find((r) => safeHexEqual(r.tokenHash, hash));
  if (!found) {
    return { ok: false, error: 'Link de redefinição não encontrado.' };
  }
  const status = evaluateResetStatus(found);
  if (status !== 'pendente') {
    return {
      ok: false,
      error:
        status === 'usado'
          ? 'Este link já foi utilizado.'
          : status === 'revogado'
            ? 'Este link foi substituído por um mais recente.'
            : 'Este link expirou.',
    };
  }

  const nowIso = new Date().toISOString();
  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = crypto.scryptSync(pwdCheck.password, salt, 64).toString('hex');

  const existingCred = state.credentials.find(
    (c) => c.tenantId === found.tenantId && c.email === found.ownerEmail,
  );
  if (existingCred) {
    existingCred.passwordHash = passwordHash;
    existingCred.salt = salt;
    existingCred.updatedAt = nowIso;
  } else {
    state.credentials.push({
      email: found.ownerEmail,
      tenantId: found.tenantId,
      passwordHash,
      salt,
      updatedAt: nowIso,
    });
  }

  found.usedAt = nowIso;
  persistState();

  return { ok: true, email: found.ownerEmail, companyName: found.companyName };
}

export function deletePasswordResetRecordsByIds(ids: string[]): void {
  const idSet = new Set(ids);
  const before = state.resets.length;
  state.resets = state.resets.filter((r) => !idSet.has(r.id));
  if (state.resets.length !== before) {
    persistState();
  }
}

export function deleteCredentialByTenantEmail(tenantId: string, email: string): void {
  const cleanEmail = email.trim().toLowerCase();
  const before = state.credentials.length;
  state.credentials = state.credentials.filter(
    (c) => !(c.tenantId === tenantId && c.email === cleanEmail),
  );
  if (state.credentials.length !== before) {
    persistState();
  }
}
