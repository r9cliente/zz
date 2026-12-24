export type TrialLicensePlatform = 'windows' | 'linux' | 'macos' | 'unknown';

export type TrialLicenseStatus = 'active' | 'expired' | 'revoked';

export interface TrialLicenseConfig {
  enabled: boolean;
  trialDays: number;
  enforceHardwareLock: boolean;
  requireDigitalSignature: boolean;
  installerPublicUrl: string;
  updatedAt: string;
}

export interface SignedTrialPayload {
  trialId: string;
  licenseKey: string;
  hardwareIdPreview: string;
  hardwareHash: string;
  platform: TrialLicensePlatform;
  installerVersion: string;
  issuedAt: string;
  expiresAt: string;
  keyId: string;
  singleUsePerHardware: true;
}

export interface SignedTrialCertificate {
  payload: SignedTrialPayload;
  canonicalPayload: string;
  algorithm: 'Ed25519';
  signatureBase64: string;
  publicKeyPem: string;
}

export interface TrialLicensePublicRecord {
  id: string;
  licenseKey: string;
  hardwareIdPreview: string;
  platform: TrialLicensePlatform;
  machineLabel: string;
  installerVersion: string;
  status: TrialLicenseStatus;
  daysRemaining: number;
  issuedAt: string;
  expiresAt: string;
  lastVerifiedAt: string;
  revokedAt?: string;
  revokeReason?: string;
  signatureKeyId: string;
  activationCount: number;
}

const HEX_64_RE = /^[a-f0-9]{64}$/;
const HW_PREFIX_RE = /^(?:hw[:\-_])?([a-f0-9]{64})$/i;

export function createDefaultTrialLicenseConfig(): TrialLicenseConfig {
  return {
    enabled: true,
    trialDays: 7,
    enforceHardwareLock: true,
    requireDigitalSignature: true,
    installerPublicUrl: '',
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Normalizes a client-supplied SHA-256 hardware fingerprint (`<64-hex>` or `HW-<64-hex>`).
 * Returns null if the value is malformed or shorter than 256 bits of hex entropy.
 */
export function normalizeHardwareFingerprint(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const match = HW_PREFIX_RE.exec(trimmed);
  if (!match) return null;
  const hex = match[1].toLowerCase();
  return HEX_64_RE.test(hex) ? hex : null;
}

export function formatHardwarePreview(hex64: string): string {
  const clean = hex64.toUpperCase();
  return `HW-${clean.slice(0, 6)}••••${clean.slice(-4)}`;
}

export function normalizeTrialPlatform(raw: unknown): TrialLicensePlatform {
  const v = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (v === 'windows' || v === 'win32' || v === 'win') return 'windows';
  if (v === 'linux') return 'linux';
  if (v === 'macos' || v === 'darwin' || v === 'mac') return 'macos';
  return 'unknown';
}

export function buildCanonicalTrialPayload(payload: SignedTrialPayload): string {
  return JSON.stringify({
    algorithm: 'Ed25519',
    expiresAt: payload.expiresAt,
    hardwareHash: payload.hardwareHash,
    hardwareIdPreview: payload.hardwareIdPreview,
    installerVersion: payload.installerVersion,
    issuedAt: payload.issuedAt,
    keyId: payload.keyId,
    licenseKey: payload.licenseKey,
    platform: payload.platform,
    singleUsePerHardware: true,
    trialId: payload.trialId,
  });
}

export function evaluateTrialStatus(
  record: Pick<TrialLicensePublicRecord, 'expiresAt' | 'revokedAt'>,
  now: Date = new Date(),
): { status: TrialLicenseStatus; daysRemaining: number } {
  if (record.revokedAt) {
    return { status: 'revoked', daysRemaining: 0 };
  }
  const expMs = Date.parse(record.expiresAt);
  if (!Number.isFinite(expMs) || expMs <= now.getTime()) {
    return { status: 'expired', daysRemaining: 0 };
  }
  const daysRemaining = Math.max(1, Math.ceil((expMs - now.getTime()) / (24 * 60 * 60 * 1000)));
  return { status: 'active', daysRemaining };
}

export function validateTrialConfigPatch(
  raw: unknown,
  current: TrialLicenseConfig,
): { ok: true; config: TrialLicenseConfig } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Configuração de licença de teste inválida.' };
  }
  const body = raw as Record<string, unknown>;
  let trialDays = current.trialDays;
  if (body.trialDays !== undefined) {
    const parsed = Number(body.trialDays);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 90) {
      return { ok: false, error: 'Os dias de teste devem estar entre 1 e 90.' };
    }
    trialDays = parsed;
  }

  let installerPublicUrl = current.installerPublicUrl;
  if (typeof body.installerPublicUrl === 'string') {
    const trimmed = body.installerPublicUrl.trim();
    if (trimmed === '') {
      installerPublicUrl = '';
    } else {
      try {
        const u = new URL(trimmed);
        if (u.protocol !== 'https:' && u.protocol !== 'http:') {
          return { ok: false, error: 'A URL pública do instalador deve usar http ou https.' };
        }
        installerPublicUrl = trimmed.slice(0, 300);
      } catch {
        return { ok: false, error: 'URL pública do instalador inválida.' };
      }
    }
  }

  return {
    ok: true,
    config: {
      enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
      trialDays,
      enforceHardwareLock:
        typeof body.enforceHardwareLock === 'boolean'
          ? body.enforceHardwareLock
          : current.enforceHardwareLock,
      requireDigitalSignature:
        typeof body.requireDigitalSignature === 'boolean'
          ? body.requireDigitalSignature
          : current.requireDigitalSignature,
      installerPublicUrl,
      updatedAt: new Date().toISOString(),
    },
  };
}
