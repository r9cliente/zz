import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

interface EncryptedPayload {
  iv: string;
  tag: string;
  data: string;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const VAULT_FILE = path.join(DATA_DIR, 'tenant-keys.enc.json');

const ephemeralFallbackKey = crypto.randomBytes(32);

function getMasterKey(): { key: Buffer; persistent: boolean } {
  const envSecret = process.env.TENANT_KEY_ENCRYPTION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return {
      key: crypto.createHash('sha256').update(envSecret).digest(),
      persistent: true,
    };
  }
  return {
    key: ephemeralFallbackKey,
    persistent: false,
  };
}

export function hasPersistentVaultSecret(): boolean {
  return getMasterKey().persistent;
}

function encryptSecret(plaintext: string): EncryptedPayload {
  const { key } = getMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: encrypted.toString('base64'),
  };
}

function decryptSecret(payload: EncryptedPayload): string | null {
  try {
    const { key } = getMasterKey();
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(payload.iv, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(payload.tag, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(payload.data, 'base64')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

const memoryVault = new Map<string, EncryptedPayload>();

function loadPersistentVaultIfEnabled(): void {
  if (!hasPersistentVaultSecret()) return;
  try {
    if (!fs.existsSync(VAULT_FILE)) return;
    const raw = fs.readFileSync(VAULT_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, EncryptedPayload>;
    for (const [keyId, payload] of Object.entries(parsed)) {
      if (payload?.iv && payload?.tag && payload?.data) {
        memoryVault.set(keyId, payload);
      }
    }
  } catch {
    // ignore corrupt vault file
  }
}

function savePersistentVaultIfEnabled(): void {
  if (!hasPersistentVaultSecret()) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const serialized: Record<string, EncryptedPayload> = {};
    for (const [keyId, payload] of memoryVault.entries()) {
      serialized[keyId] = payload;
    }
    fs.writeFileSync(VAULT_FILE, JSON.stringify(serialized, null, 2), { mode: 0o600 });
  } catch {
    // ignore disk errors
  }
}

loadPersistentVaultIfEnabled();

export function storeTenantKeySecret(keyId: string, rawApiKey: string): void {
  memoryVault.set(keyId, encryptSecret(rawApiKey.trim()));
  savePersistentVaultIfEnabled();
}

export function getTenantKeySecret(keyId: string): string | null {
  const payload = memoryVault.get(keyId);
  if (!payload) return null;
  return decryptSecret(payload);
}

export function hasTenantKeySecret(keyId: string): boolean {
  return memoryVault.has(keyId);
}

export function deleteTenantKeySecret(keyId: string): void {
  memoryVault.delete(keyId);
  savePersistentVaultIfEnabled();
}
