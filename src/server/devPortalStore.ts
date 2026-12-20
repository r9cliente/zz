import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEV_TOKEN_SCOPE_CATALOG,
  createDefaultDevEnvironmentSettings,
  validateDevAddonInput,
  validateDevSettingsPatch,
  type DevAddonInput,
  type DevAddonRecord,
  type DevAddonTestResult,
  type DevApiTokenSummary,
  type DevEnvironmentMode,
  type DevEnvironmentSettings,
  type DevTokenScope,
} from '../shared/devPortal.js';
import { assertPublicHttpsEndpoint } from './networkGuard.js';

interface StoredDevToken {
  id: string;
  name: string;
  prefix: string;
  tokenHash: string;
  scopes: DevTokenScope[];
  environment: DevEnvironmentMode;
  createdAt: string;
  lastUsedAt?: string;
}

interface StoredDevAddon extends DevAddonRecord {
  signingSecretHash: string;
  signingSecretCipher: string;
}

interface TenantDevBucket {
  settings: DevEnvironmentSettings;
  tokens: StoredDevToken[];
  addons: StoredDevAddon[];
}

interface PersistedDevPortalFile {
  version: 1;
  tenants: Record<string, TenantDevBucket>;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'dev-portal.json');
const ALLOWED_SCOPES = new Set<DevTokenScope>(DEV_TOKEN_SCOPE_CATALOG.map((item) => item.scope));

const ephemeralWrapKey = crypto.randomBytes(32);

function getWrapKey(): Buffer {
  const envSecret = process.env.TENANT_KEY_ENCRYPTION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  return ephemeralWrapKey;
}

let cache: PersistedDevPortalFile | null = null;

function maskSecret(secret: string): string {
  if (secret.length <= 12) return '••••••';
  return `${secret.slice(0, 10)}••••${secret.slice(-4)}`;
}

function wrapSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getWrapKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}.${tag.toString('hex')}.${encrypted.toString('hex')}`;
}

function unwrapSecret(wrapped: string): string | null {
  try {
    const [ivHex, tagHex, dataHex] = wrapped.split('.');
    if (!ivHex || !tagHex || !dataHex) return null;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getWrapKey(),
      Buffer.from(ivHex, 'hex'),
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

function loadStore(): PersistedDevPortalFile {
  if (cache) return cache;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as PersistedDevPortalFile;
      if (parsed && typeof parsed === 'object' && parsed.tenants && typeof parsed.tenants === 'object') {
        cache = parsed;
        return cache;
      }
    }
  } catch {
    // fallback to clean store
  }
  cache = { version: 1, tenants: {} };
  return cache;
}

function saveStore(): void {
  const store = loadStore();
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2), 'utf8');
}

function getOrCreateTenantBucket(tenantId: string, fallbackBaseUrl = ''): TenantDevBucket {
  const store = loadStore();
  if (!store.tenants[tenantId]) {
    store.tenants[tenantId] = {
      settings: createDefaultDevEnvironmentSettings(fallbackBaseUrl),
      tokens: [],
      addons: [],
    };
    saveStore();
  }
  return store.tenants[tenantId];
}

function toPublicToken(token: StoredDevToken): DevApiTokenSummary {
  return {
    id: token.id,
    name: token.name,
    prefix: token.prefix,
    scopes: token.scopes,
    environment: token.environment,
    createdAt: token.createdAt,
    lastUsedAt: token.lastUsedAt,
  };
}

function toPublicAddon(addon: StoredDevAddon): DevAddonRecord {
  const { signingSecretHash: _h, signingSecretCipher: _c, ...publicFields } = addon;
  return publicFields;
}

export function getTenantDevPortalSnapshot(tenantId: string, fallbackBaseUrl = ''): {
  settings: DevEnvironmentSettings;
  tokens: DevApiTokenSummary[];
  addons: DevAddonRecord[];
} {
  const bucket = getOrCreateTenantBucket(tenantId, fallbackBaseUrl);
  return {
    settings: bucket.settings,
    tokens: bucket.tokens.map(toPublicToken),
    addons: bucket.addons.map(toPublicAddon),
  };
}

export function updateTenantDevSettings(
  tenantId: string,
  patch: Partial<DevEnvironmentSettings>,
  fallbackBaseUrl = '',
): { ok: true; settings: DevEnvironmentSettings } | { ok: false; errors: string[] } {
  const bucket = getOrCreateTenantBucket(tenantId, fallbackBaseUrl);
  const validation = validateDevSettingsPatch(patch, bucket.settings);
  if (!validation.ok || !validation.next) {
    return { ok: false, errors: validation.errors };
  }
  bucket.settings = validation.next;
  saveStore();
  return { ok: true, settings: bucket.settings };
}

export function createTenantDevToken(
  tenantId: string,
  input: { name: string; scopes: DevTokenScope[]; environment?: DevEnvironmentMode },
  fallbackBaseUrl = '',
):
  | { ok: true; token: DevApiTokenSummary; plaintextTokenOnce: string }
  | { ok: false; error: string } {
  const bucket = getOrCreateTenantBucket(tenantId, fallbackBaseUrl);
  const name = String(input.name ?? '').trim();
  if (name.length < 2 || name.length > 64) {
    return { ok: false, error: 'Nome da chave dev deve ter entre 2 e 64 caracteres.' };
  }
  if (bucket.tokens.length >= 20) {
    return { ok: false, error: 'Limite de 20 chaves dev por tenant atingido. Revogue uma chave antiga.' };
  }

  const scopes = Array.from(
    new Set((input.scopes ?? []).filter((s): s is DevTokenScope => ALLOWED_SCOPES.has(s))),
  );
  if (scopes.length === 0) {
    return { ok: false, error: 'Selecione ao menos um escopo de permissão para a chave dev.' };
  }

  const envMode: DevEnvironmentMode =
    input.environment && ['sandbox', 'staging', 'production'].includes(input.environment)
      ? input.environment
      : bucket.settings.mode;

  const envTag = envMode === 'production' ? 'live' : envMode === 'staging' ? 'stg' : 'sbx';
  const rawToken = `zsp_${envTag}_${crypto.randomBytes(24).toString('hex')}`;
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

  const stored: StoredDevToken = {
    id: `dtok_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    name,
    prefix: `${rawToken.slice(0, 14)}••••${rawToken.slice(-4)}`,
    tokenHash,
    scopes,
    environment: envMode,
    createdAt: new Date().toISOString(),
  };

  bucket.tokens.unshift(stored);
  saveStore();
  return {
    ok: true,
    token: toPublicToken(stored),
    plaintextTokenOnce: rawToken,
  };
}

export function deleteTenantDevToken(tenantId: string, tokenId: string): boolean {
  const bucket = getOrCreateTenantBucket(tenantId);
  const before = bucket.tokens.length;
  bucket.tokens = bucket.tokens.filter((t) => t.id !== tokenId);
  if (bucket.tokens.length !== before) {
    saveStore();
    return true;
  }
  return false;
}

export function createTenantDevAddon(
  tenantId: string,
  input: DevAddonInput,
  fallbackBaseUrl = '',
):
  | { ok: true; addon: DevAddonRecord; signingSecretOnce: string }
  | { ok: false; errors: string[] } {
  const bucket = getOrCreateTenantBucket(tenantId, fallbackBaseUrl);
  if (bucket.addons.length >= 30) {
    return { ok: false, errors: ['Limite de 30 Add-ons por workspace atingido.'] };
  }

  const validation = validateDevAddonInput(input);
  if (!validation.ok || !validation.normalized) {
    return { ok: false, errors: validation.errors };
  }

  const norm = validation.normalized;
  if (bucket.addons.some((a) => a.slug === norm.slug)) {
    return {
      ok: false,
      errors: [`Já existe um Add-on registrado com o slug "${norm.slug}". Escolha outro slug.`],
    };
  }

  const signingSecret = `zsp_whsec_${crypto.randomBytes(20).toString('hex')}`;
  const now = new Date().toISOString();
  const stored: StoredDevAddon = {
    id: `addon_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    slug: norm.slug,
    name: norm.name,
    version: norm.version,
    description: norm.description,
    author: norm.author,
    extensionPoint: norm.extensionPoint,
    endpointUrl: norm.endpointUrl,
    subscribedEvents: norm.subscribedEvents,
    timeoutMs: norm.timeoutMs,
    enabled: norm.enabled,
    hasSigningSecret: true,
    signingSecretMasked: maskSecret(signingSecret),
    signingSecretHash: crypto.createHash('sha256').update(signingSecret).digest('hex'),
    signingSecretCipher: wrapSecret(signingSecret),
    configSchemaJson: norm.configSchemaJson,
    createdAt: now,
    updatedAt: now,
  };

  bucket.addons.unshift(stored);
  saveStore();
  return {
    ok: true,
    addon: toPublicAddon(stored),
    signingSecretOnce: signingSecret,
  };
}

export function updateTenantDevAddon(
  tenantId: string,
  addonId: string,
  patch: Partial<DevAddonInput> & { enabled?: boolean },
): { ok: true; addon: DevAddonRecord } | { ok: false; errors: string[] } {
  const bucket = getOrCreateTenantBucket(tenantId);
  const existing = bucket.addons.find((a) => a.id === addonId);
  if (!existing) {
    return { ok: false, errors: ['Add-on não encontrado.'] };
  }

  const merged: DevAddonInput = {
    slug: patch.slug ?? existing.slug,
    name: patch.name ?? existing.name,
    version: patch.version ?? existing.version,
    description: patch.description ?? existing.description,
    author: patch.author ?? existing.author,
    extensionPoint: patch.extensionPoint ?? existing.extensionPoint,
    endpointUrl: patch.endpointUrl ?? existing.endpointUrl,
    subscribedEvents: patch.subscribedEvents ?? existing.subscribedEvents,
    timeoutMs: patch.timeoutMs ?? existing.timeoutMs,
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : existing.enabled,
    configSchemaJson: patch.configSchemaJson ?? existing.configSchemaJson,
  };

  const validation = validateDevAddonInput(merged);
  if (!validation.ok || !validation.normalized) {
    return { ok: false, errors: validation.errors };
  }

  const norm = validation.normalized;
  if (bucket.addons.some((a) => a.id !== addonId && a.slug === norm.slug)) {
    return { ok: false, errors: [`Slug "${norm.slug}" já está em uso por outro Add-on.`] };
  }

  existing.slug = norm.slug;
  existing.name = norm.name;
  existing.version = norm.version;
  existing.description = norm.description;
  existing.author = norm.author;
  existing.extensionPoint = norm.extensionPoint;
  existing.endpointUrl = norm.endpointUrl;
  existing.subscribedEvents = norm.subscribedEvents;
  existing.timeoutMs = norm.timeoutMs;
  existing.enabled = norm.enabled;
  existing.configSchemaJson = norm.configSchemaJson;
  existing.updatedAt = new Date().toISOString();

  saveStore();
  return { ok: true, addon: toPublicAddon(existing) };
}

export function deleteTenantDevAddon(tenantId: string, addonId: string): boolean {
  const bucket = getOrCreateTenantBucket(tenantId);
  const before = bucket.addons.length;
  bucket.addons = bucket.addons.filter((a) => a.id !== addonId);
  if (bucket.addons.length !== before) {
    saveStore();
    return true;
  }
  return false;
}

export function bulkDeleteTenantDevTokens(tenantId: string, ids: readonly string[]): number {
  const bucket = getOrCreateTenantBucket(tenantId);
  const idSet = new Set(ids);
  const before = bucket.tokens.length;
  bucket.tokens = bucket.tokens.filter((t) => !idSet.has(t.id));
  const affected = before - bucket.tokens.length;
  if (affected > 0) saveStore();
  return affected;
}

export function bulkMutateTenantDevAddons(
  tenantId: string,
  ids: readonly string[],
  action: 'enable' | 'disable' | 'delete',
): number {
  const bucket = getOrCreateTenantBucket(tenantId);
  const idSet = new Set(ids);
  let affected = 0;
  const now = new Date().toISOString();

  if (action === 'delete') {
    const before = bucket.addons.length;
    bucket.addons = bucket.addons.filter((a) => !idSet.has(a.id));
    affected = before - bucket.addons.length;
  } else {
    const nextEnabled = action === 'enable';
    for (const addon of bucket.addons) {
      if (!idSet.has(addon.id)) continue;
      addon.enabled = nextEnabled;
      addon.updatedAt = now;
      affected += 1;
    }
  }

  if (affected > 0) saveStore();
  return affected;
}

export function rotateTenantDevAddonSecret(
  tenantId: string,
  addonId: string,
): { ok: true; addon: DevAddonRecord; signingSecretOnce: string } | { ok: false; error: string } {
  const bucket = getOrCreateTenantBucket(tenantId);
  const addon = bucket.addons.find((a) => a.id === addonId);
  if (!addon) {
    return { ok: false, error: 'Add-on não encontrado.' };
  }
  const signingSecret = `zsp_whsec_${crypto.randomBytes(20).toString('hex')}`;
  addon.hasSigningSecret = true;
  addon.signingSecretMasked = maskSecret(signingSecret);
  addon.signingSecretHash = crypto.createHash('sha256').update(signingSecret).digest('hex');
  addon.signingSecretCipher = wrapSecret(signingSecret);
  addon.updatedAt = new Date().toISOString();
  saveStore();
  return {
    ok: true,
    addon: toPublicAddon(addon),
    signingSecretOnce: signingSecret,
  };
}

export async function testTenantDevAddonEndpoint(
  tenantId: string,
  addonId: string,
): Promise<{ ok: true; addon: DevAddonRecord; result: DevAddonTestResult } | { ok: false; error: string }> {
  const bucket = getOrCreateTenantBucket(tenantId);
  const addon = bucket.addons.find((a) => a.id === addonId);
  if (!addon) {
    return { ok: false, error: 'Add-on não encontrado.' };
  }

  let safeUrl: URL;
  try {
    safeUrl = await assertPublicHttpsEndpoint(addon.endpointUrl, {
      label: `Endpoint do Add-on ${addon.name}`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Endpoint bloqueado por política de rede.';
    const failedResult: DevAddonTestResult = {
      testedAt: new Date().toISOString(),
      ok: false,
      statusCode: 0,
      latencyMs: 0,
      message,
    };
    addon.lastTest = failedResult;
    saveStore();
    return { ok: true, addon: toPublicAddon(addon), result: failedResult };
  }

  const timestamp = String(Math.floor(Date.now() / 1000));
  const payloadObj = {
    event: 'addon.ping',
    addonSlug: addon.slug,
    extensionPoint: addon.extensionPoint,
    tenantId,
    environment: bucket.settings.mode,
    timestamp,
    payload: {
      message: 'Teste de conectividade assinado via Ambiente Dev ZapSaaSPro.',
    },
  };
  const rawBody = JSON.stringify(payloadObj);
  const secret = unwrapSecret(addon.signingSecretCipher) || addon.signingSecretHash;
  const sigHex = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');

  const sigHeaderName = bucket.settings.webhookSignatureHeader || 'X-ZapSaaS-Signature';
  const startedAt = Date.now();

  try {
    const response = await fetch(safeUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'ZapSaaSPro-DevPortal-AddonPing/1.0',
        'X-ZapSaaS-Timestamp': timestamp,
        'X-ZapSaaS-Addon': addon.slug,
        [sigHeaderName]: `sha256=${sigHex}`,
      },
      body: rawBody,
      redirect: 'error',
      signal: AbortSignal.timeout(Math.min(addon.timeoutMs, 8000)),
    });

    const latencyMs = Date.now() - startedAt;
    const textPreview = (await response.text().catch(() => '')).slice(0, 240);
    const result: DevAddonTestResult = {
      testedAt: new Date().toISOString(),
      ok: response.ok,
      statusCode: response.status,
      latencyMs,
      message: response.ok
        ? `Endpoint respondeu HTTP ${response.status} em ${latencyMs}ms.`
        : `Endpoint retornou HTTP ${response.status} (${latencyMs}ms).`,
      responsePreview: textPreview || undefined,
    };
    addon.lastTest = result;
    saveStore();
    return { ok: true, addon: toPublicAddon(addon), result };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const message =
      err instanceof Error
        ? `Falha de conexão (${latencyMs}ms): ${err.message}`
        : 'Falha ao conectar no endpoint do Add-on.';
    const result: DevAddonTestResult = {
      testedAt: new Date().toISOString(),
      ok: false,
      statusCode: 0,
      latencyMs,
      message,
    };
    addon.lastTest = result;
    saveStore();
    return { ok: true, addon: toPublicAddon(addon), result };
  }
}
