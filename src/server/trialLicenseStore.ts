import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildCanonicalTrialPayload,
  createDefaultTrialLicenseConfig,
  evaluateTrialStatus,
  formatHardwarePreview,
  normalizeHardwareFingerprint,
  normalizeTrialPlatform,
  validateTrialConfigPatch,
  type SignedTrialCertificate,
  type SignedTrialPayload,
  type TrialLicenseConfig,
  type TrialLicensePlatform,
  type TrialLicensePublicRecord,
} from '../shared/trialLicense.js';

interface StoredTrialRecord {
  id: string;
  licenseKey: string;
  hardwareHash: string;
  hardwareIdPreview: string;
  platform: TrialLicensePlatform;
  machineLabel: string;
  installerVersion: string;
  issuedAt: string;
  expiresAt: string;
  lastVerifiedAt: string;
  revokedAt?: string;
  revokeReason?: string;
  signatureKeyId: string;
  signatureBase64: string;
  canonicalPayload: string;
  activationCount: number;
}

interface TrialStoreState {
  config: TrialLicenseConfig;
  records: StoredTrialRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_FILE = path.join(DATA_DIR, 'trial-licenses.json');

const HMAC_PEPPER =
  process.env.TRIAL_HMAC_PEPPER?.trim() ||
  process.env.TENANT_KEY_ENCRYPTION_SECRET?.trim() ||
  crypto.randomBytes(32).toString('hex');

interface SigningKeyState {
  privateKey: crypto.KeyObject;
  publicKey: crypto.KeyObject;
  publicKeyPem: string;
  keyId: string;
  persistentFromEnv: boolean;
}

function initSigningKeys(): SigningKeyState {
  const envPriv = (process.env.TRIAL_SIGNING_PRIVATE_KEY_PEM || '').replace(/\\n/g, '\n').trim();
  let privateKey: crypto.KeyObject;
  let publicKey: crypto.KeyObject;
  let persistentFromEnv = false;

  if (envPriv) {
    privateKey = crypto.createPrivateKey(envPriv);
    publicKey = crypto.createPublicKey(privateKey);
    persistentFromEnv = true;
  } else {
    const generated = crypto.generateKeyPairSync('ed25519');
    privateKey = generated.privateKey;
    publicKey = generated.publicKey;
  }

  const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const keyId = `ed25519-${crypto.createHash('sha256').update(publicKeyPem).digest('hex').slice(0, 12)}`;
  return { privateKey, publicKey, publicKeyPem, keyId, persistentFromEnv };
}

const signingKeys = initSigningKeys();

let stateCache: TrialStoreState | null = null;

function loadStore(): TrialStoreState {
  if (stateCache) return stateCache;
  try {
    if (fs.existsSync(STORE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')) as Partial<TrialStoreState>;
      if (parsed && typeof parsed === 'object') {
        stateCache = {
          config: parsed.config ?? createDefaultTrialLicenseConfig(),
          records: Array.isArray(parsed.records) ? parsed.records : [],
        };
        return stateCache;
      }
    }
  } catch {
    // Fall back to empty state if file is unreadable
  }
  stateCache = {
    config: createDefaultTrialLicenseConfig(),
    records: [],
  };
  return stateCache;
}

function saveStore(state: TrialStoreState): void {
  stateCache = state;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = `${STORE_FILE}.tmp`;
  fs.writeFileSync(tmpFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  fs.renameSync(tmpFile, STORE_FILE);
}

function hashHardwareFingerprint(normalizedHex: string): string {
  return crypto.createHmac('sha256', HMAC_PEPPER).update(normalizedHex).digest('hex');
}

function generateTrialLicenseKey(): string {
  const bytes = crypto.randomBytes(8).toString('hex').toUpperCase();
  return `TRIAL-${bytes.slice(0, 4)}-${bytes.slice(4, 8)}-${bytes.slice(8, 12)}-${bytes.slice(12, 16)}`;
}

function signCanonicalPayload(canonicalPayload: string): string {
  return crypto
    .sign(null, Buffer.from(canonicalPayload, 'utf8'), signingKeys.privateKey)
    .toString('base64');
}

function toPublicRecord(rec: StoredTrialRecord, now = new Date()): TrialLicensePublicRecord {
  const evalRes = evaluateTrialStatus(rec, now);
  return {
    id: rec.id,
    licenseKey: rec.licenseKey,
    hardwareIdPreview: rec.hardwareIdPreview,
    platform: rec.platform,
    machineLabel: rec.machineLabel,
    installerVersion: rec.installerVersion,
    status: evalRes.status,
    daysRemaining: evalRes.daysRemaining,
    issuedAt: rec.issuedAt,
    expiresAt: rec.expiresAt,
    lastVerifiedAt: rec.lastVerifiedAt,
    revokedAt: rec.revokedAt,
    revokeReason: rec.revokeReason,
    signatureKeyId: rec.signatureKeyId,
    activationCount: rec.activationCount,
  };
}

function buildCertificateFromRecord(rec: StoredTrialRecord): SignedTrialCertificate {
  const payload = JSON.parse(rec.canonicalPayload) as SignedTrialPayload;
  return {
    payload,
    canonicalPayload: rec.canonicalPayload,
    algorithm: 'Ed25519',
    signatureBase64: rec.signatureBase64,
    publicKeyPem: signingKeys.publicKeyPem,
  };
}

export function getTrialSigningPublicInfo() {
  const st = loadStore();
  return {
    algorithm: 'Ed25519' as const,
    keyId: signingKeys.keyId,
    publicKeyPem: signingKeys.publicKeyPem,
    persistentKeyConfigured: signingKeys.persistentFromEnv,
    config: st.config,
  };
}

export function getAdminTrialOverview() {
  const st = loadStore();
  const now = new Date();
  const records = st.records.map((r) => toPublicRecord(r, now));
  return {
    config: st.config,
    keyId: signingKeys.keyId,
    publicKeyPem: signingKeys.publicKeyPem,
    persistentKeyConfigured: signingKeys.persistentFromEnv,
    stats: {
      total: records.length,
      active: records.filter((r) => r.status === 'active').length,
      expired: records.filter((r) => r.status === 'expired').length,
      revoked: records.filter((r) => r.status === 'revoked').length,
    },
    records,
  };
}

export function updateTrialLicenseConfig(patch: unknown) {
  const st = loadStore();
  const validated = validateTrialConfigPatch(patch, st.config);
  if (!validated.ok) return validated;
  st.config = validated.config;
  saveStore(st);
  return { ok: true as const, config: st.config };
}

export function activateSingleUseTrial(input: {
  hardwareFingerprint: unknown;
  platform?: unknown;
  machineLabel?: unknown;
  installerVersion?: unknown;
}):
  | {
      ok: true;
      reusedExisting: boolean;
      record: TrialLicensePublicRecord;
      certificate: SignedTrialCertificate;
    }
  | { ok: false; statusCode: number; error: string } {
  const st = loadStore();
  if (!st.config.enabled) {
    return {
      ok: false,
      statusCode: 403,
      error: 'A ativação automática de licença de teste está desativada no momento.',
    };
  }

  const normalizedHex = normalizeHardwareFingerprint(input.hardwareFingerprint);
  if (!normalizedHex) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Marcação de hardware inválida. Envie um hash SHA-256 válido do equipamento.',
    };
  }

  const hardwareHash = hashHardwareFingerprint(normalizedHex);
  const now = new Date();
  const existing = st.records.find((r) => r.hardwareHash === hardwareHash);

  if (existing) {
    const evalRes = evaluateTrialStatus(existing, now);
    existing.lastVerifiedAt = now.toISOString();
    existing.activationCount += 1;
    saveStore(st);

    if (evalRes.status === 'revoked') {
      return {
        ok: false,
        statusCode: 403,
        error: 'A licença de teste única deste equipamento foi revogada pelo administrador.',
      };
    }
    if (evalRes.status === 'expired') {
      return {
        ok: false,
        statusCode: 403,
        error: 'Este equipamento já utilizou a licença de teste única e o período expirou.',
      };
    }

    return {
      ok: true,
      reusedExisting: true,
      record: toPublicRecord(existing, now),
      certificate: buildCertificateFromRecord(existing),
    };
  }

  const id = `trl-${crypto.randomUUID().slice(0, 8)}`;
  const licenseKey = generateTrialLicenseKey();
  const issuedAt = now.toISOString();
  const expiresAt = new Date(
    now.getTime() + st.config.trialDays * 24 * 60 * 60 * 1000,
  ).toISOString();
  const platform = normalizeTrialPlatform(input.platform);
  const machineLabel =
    typeof input.machineLabel === 'string' && input.machineLabel.trim()
      ? input.machineLabel.trim().slice(0, 64)
      : `Equipamento ${platform}`;
  const installerVersion =
    typeof input.installerVersion === 'string' && input.installerVersion.trim()
      ? input.installerVersion.trim().slice(0, 24)
      : '1.0.0';

  const payload: SignedTrialPayload = {
    trialId: id,
    licenseKey,
    hardwareIdPreview: formatHardwarePreview(normalizedHex),
    hardwareHash,
    platform,
    installerVersion,
    issuedAt,
    expiresAt,
    keyId: signingKeys.keyId,
    singleUsePerHardware: true,
  };
  const canonicalPayload = buildCanonicalTrialPayload(payload);
  const signatureBase64 = signCanonicalPayload(canonicalPayload);

  const created: StoredTrialRecord = {
    id,
    licenseKey,
    hardwareHash,
    hardwareIdPreview: payload.hardwareIdPreview,
    platform,
    machineLabel,
    installerVersion,
    issuedAt,
    expiresAt,
    lastVerifiedAt: issuedAt,
    signatureKeyId: signingKeys.keyId,
    signatureBase64,
    canonicalPayload,
    activationCount: 1,
  };

  st.records.unshift(created);
  if (st.records.length > 5000) st.records.length = 5000;
  saveStore(st);

  return {
    ok: true,
    reusedExisting: false,
    record: toPublicRecord(created, now),
    certificate: buildCertificateFromRecord(created),
  };
}

export function verifySignedTrialCertificate(input: {
  canonicalPayload: unknown;
  signatureBase64: unknown;
  hardwareFingerprint: unknown;
}):
  | { ok: true; valid: boolean; reason: string; record?: TrialLicensePublicRecord }
  | { ok: false; statusCode: number; error: string } {
  if (typeof input.canonicalPayload !== 'string' || typeof input.signatureBase64 !== 'string') {
    return { ok: false, statusCode: 400, error: 'Certificado ou assinatura digital ausentes.' };
  }
  const normalizedHex = normalizeHardwareFingerprint(input.hardwareFingerprint);
  if (!normalizedHex) {
    return { ok: false, statusCode: 400, error: 'Marcação de hardware inválida.' };
  }

  let signatureValid = false;
  try {
    signatureValid = crypto.verify(
      null,
      Buffer.from(input.canonicalPayload, 'utf8'),
      signingKeys.publicKey,
      Buffer.from(input.signatureBase64, 'base64'),
    );
  } catch {
    signatureValid = false;
  }

  if (!signatureValid) {
    return { ok: true, valid: false, reason: 'Assinatura digital inválida ou certificado adulterado.' };
  }

  let parsed: SignedTrialPayload;
  try {
    parsed = JSON.parse(input.canonicalPayload) as SignedTrialPayload;
  } catch {
    return { ok: true, valid: false, reason: 'Estrutura do certificado inválida.' };
  }

  const st = loadStore();
  const hardwareHash = hashHardwareFingerprint(normalizedHex);
  if (st.config.enforceHardwareLock && parsed.hardwareHash !== hardwareHash) {
    return {
      ok: true,
      valid: false,
      reason: 'Esta licença de teste pertence a outro equipamento (hardware divergente).',
    };
  }

  const rec = st.records.find((r) => r.id === parsed.trialId && r.licenseKey === parsed.licenseKey);
  if (!rec) {
    return { ok: true, valid: false, reason: 'Licença de teste não encontrada no servidor.' };
  }

  const now = new Date();
  rec.lastVerifiedAt = now.toISOString();
  saveStore(st);
  const evalRes = evaluateTrialStatus(rec, now);
  if (evalRes.status === 'revoked') {
    return { ok: true, valid: false, reason: 'Licença de teste revogada pelo administrador.', record: toPublicRecord(rec, now) };
  }
  if (evalRes.status === 'expired') {
    return { ok: true, valid: false, reason: 'Período de teste expirado.', record: toPublicRecord(rec, now) };
  }
  return { ok: true, valid: true, reason: 'Licença de teste válida e assinada digitalmente.', record: toPublicRecord(rec, now) };
}

export function revokeTrialLicense(id: string, reasonRaw?: unknown) {
  const st = loadStore();
  const rec = st.records.find((r) => r.id === id);
  if (!rec) return { ok: false as const, error: 'Licença de teste não encontrada.' };
  if (rec.revokedAt) return { ok: true as const, record: toPublicRecord(rec) };
  rec.revokedAt = new Date().toISOString();
  rec.revokeReason =
    typeof reasonRaw === 'string' && reasonRaw.trim()
      ? reasonRaw.trim().slice(0, 120)
      : 'Revogada manualmente pelo Super Admin';
  saveStore(st);
  return { ok: true as const, record: toPublicRecord(rec) };
}
