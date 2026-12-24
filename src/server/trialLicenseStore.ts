import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildCanonicalTrialPayload,
  computeInstallationHealth,
  createDefaultTrialLicenseConfig,
  createEmptyContactInfo,
  createEmptySystemTelemetry,
  evaluateTrialStatus,
  formatGeoLabel,
  formatHardwarePreview,
  hasUsefulContact,
  maskClientIp,
  normalizeHardwareFingerprint,
  normalizeTrialPlatform,
  resolveGeoFallbackFromContext,
  sanitizeContactInfo,
  sanitizeGeoLocation,
  sanitizeSystemTelemetry,
  validateTrialConfigPatch,
  type InstallationContactInfo,
  type InstallationEventType,
  type InstallationGeoLocation,
  type InstallationLiveEvent,
  type InstallationSystemTelemetry,
  type InstallationTelemetryEvent,
  type SignedTrialCertificate,
  type SignedTrialPayload,
  type TrialLicenseConfig,
  type TrialLicensePlatform,
  type TrialLicensePublicRecord,
  type TrialLicenseStats,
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
  firstSeenAt?: string;
  lastLaunchAt?: string;
  lastVerifiedAt: string;
  revokedAt?: string;
  revokeReason?: string;
  signatureKeyId: string;
  signatureBase64: string;
  canonicalPayload: string;
  activationCount: number;
  heartbeatCount?: number;
  contact?: InstallationContactInfo;
  telemetry?: InstallationSystemTelemetry;
  geo?: InstallationGeoLocation;
  crmLeadId?: string;
  crmSyncedAt?: string;
  recentEvents?: InstallationTelemetryEvent[];
}

interface TrialStoreState {
  config: TrialLicenseConfig;
  records: StoredTrialRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_FILE = path.join(DATA_DIR, 'trial-licenses.json');
const MAX_EVENTS_PER_RECORD = 30;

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

function pushEvent(
  rec: StoredTrialRecord,
  type: InstallationEventType,
  summary: string,
  at: string = new Date().toISOString(),
) {
  const list = Array.isArray(rec.recentEvents) ? rec.recentEvents : [];
  list.unshift({ at, type, summary: summary.slice(0, 220) });
  rec.recentEvents = list.slice(0, MAX_EVENTS_PER_RECORD);
}

type TrialEventListener = (event: InstallationLiveEvent) => void;
const trialEventListeners = new Set<TrialEventListener>();

export function subscribeTrialEvents(listener: TrialEventListener): () => void {
  trialEventListeners.add(listener);
  return () => {
    trialEventListeners.delete(listener);
  };
}

function emitTrialEvent(
  type: InstallationLiveEvent['type'],
  record: TrialLicensePublicRecord,
  summary: string,
  at: string = new Date().toISOString(),
) {
  if (trialEventListeners.size === 0) return;
  const event: InstallationLiveEvent = {
    eventId: `ev-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    type,
    at,
    record,
    summary,
  };
  for (const listener of trialEventListeners) {
    try {
      listener(event);
    } catch {
      // Never break store writes due to a subscriber error
    }
  }
}

function resolveEffectiveGeo(
  incomingGeo: unknown,
  currentGeo: InstallationGeoLocation | undefined,
  cityState: string | undefined,
  timezone: string | undefined,
): InstallationGeoLocation | undefined {
  const sanitized = sanitizeGeoLocation(incomingGeo);
  if (sanitized) return sanitized;
  if (currentGeo && (currentGeo.source === 'geo_header' || currentGeo.source === 'geo_ip')) {
    return currentGeo;
  }
  const fallback = resolveGeoFallbackFromContext(cityState, timezone);
  if (fallback) return fallback;
  return currentGeo;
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
    healthStatus: computeInstallationHealth(rec, now),
    daysRemaining: evalRes.daysRemaining,
    issuedAt: rec.issuedAt,
    expiresAt: rec.expiresAt,
    firstSeenAt: rec.firstSeenAt || rec.issuedAt,
    lastLaunchAt: rec.lastLaunchAt || rec.lastVerifiedAt,
    lastVerifiedAt: rec.lastVerifiedAt,
    revokedAt: rec.revokedAt,
    revokeReason: rec.revokeReason,
    signatureKeyId: rec.signatureKeyId,
    activationCount: rec.activationCount,
    heartbeatCount: rec.heartbeatCount ?? 0,
    contact: rec.contact ? { ...createEmptyContactInfo(), ...rec.contact } : createEmptyContactInfo(),
    telemetry: rec.telemetry
      ? { ...createEmptySystemTelemetry(), ...rec.telemetry }
      : createEmptySystemTelemetry(),
    geo: rec.geo,
    crmLeadId: rec.crmLeadId,
    crmSyncedAt: rec.crmSyncedAt,
    recentEvents: Array.isArray(rec.recentEvents) ? rec.recentEvents : [],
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

function computeStats(records: TrialLicensePublicRecord[]): TrialLicenseStats {
  return {
    total: records.length,
    active: records.filter((r) => r.status === 'active').length,
    expired: records.filter((r) => r.status === 'expired').length,
    revoked: records.filter((r) => r.status === 'revoked').length,
    online: records.filter((r) => r.healthStatus === 'online').length,
    withContact: records.filter((r) => hasUsefulContact(r.contact)).length,
    syncedToCrm: records.filter((r) => Boolean(r.crmLeadId)).length,
    whatsappConnected: records.filter((r) => r.telemetry.whatsappConnected).length,
    totalMessages: records.reduce((acc, r) => acc + (r.telemetry.messagesCount || 0), 0),
    totalLeads: records.reduce((acc, r) => acc + (r.telemetry.leadsCount || 0), 0),
    located: records.filter((r) => Boolean(r.geo)).length,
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
    stats: computeStats(records),
    records,
  };
}

export function getTrialPublicRecordById(id: string): TrialLicensePublicRecord | null {
  const st = loadStore();
  const rec = st.records.find((r) => r.id === id);
  return rec ? toPublicRecord(rec) : null;
}

export function listAllTrialPublicRecords(): TrialLicensePublicRecord[] {
  const st = loadStore();
  const now = new Date();
  return st.records.map((r) => toPublicRecord(r, now));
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
  contact?: unknown;
  telemetry?: unknown;
  geo?: unknown;
  clientIp?: string;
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
  const nowIso = now.toISOString();
  const ipMasked = maskClientIp(input.clientIp);
  const existing = st.records.find((r) => r.hardwareHash === hardwareHash);

  if (existing) {
    const evalRes = evaluateTrialStatus(existing, now);
    existing.lastVerifiedAt = nowIso;
    existing.lastLaunchAt = nowIso;
    existing.activationCount += 1;
    if (input.contact !== undefined) {
      existing.contact = sanitizeContactInfo(input.contact, existing.contact);
    }
    if (input.telemetry !== undefined || ipMasked) {
      existing.telemetry = {
        ...sanitizeSystemTelemetry(input.telemetry, existing.telemetry),
        ...(ipMasked ? { ipMasked } : {}),
      };
    }
    const updatedGeo = resolveEffectiveGeo(
      input.geo,
      existing.geo,
      existing.contact?.cityState,
      existing.telemetry?.timezone,
    );
    if (updatedGeo) existing.geo = updatedGeo;

    if (evalRes.status === 'revoked') {
      pushEvent(existing, 'blocked_revoked', 'Nova tentativa de ativação bloqueada (licença revogada).', nowIso);
      saveStore(st);
      return {
        ok: false,
        statusCode: 403,
        error: 'A licença de teste única deste equipamento foi revogada pelo administrador.',
      };
    }
    if (evalRes.status === 'expired') {
      pushEvent(existing, 'blocked_expired', 'Nova tentativa de ativação bloqueada (teste expirado).', nowIso);
      saveStore(st);
      return {
        ok: false,
        statusCode: 403,
        error: 'Este equipamento já utilizou a licença de teste única e o período expirou.',
      };
    }

    pushEvent(
      existing,
      'reactivated',
      `Mesmo hardware reutilizou certificado original (tentativa #${existing.activationCount}).`,
      nowIso,
    );
    saveStore(st);
    const pubExisting = toPublicRecord(existing, now);
    emitTrialEvent(
      'online',
      pubExisting,
      `${pubExisting.contact.companyName || pubExisting.machineLabel} ficou online (${formatGeoLabel(pubExisting.geo, pubExisting.contact.cityState)}).`,
      nowIso,
    );
    return {
      ok: true,
      reusedExisting: true,
      record: pubExisting,
      certificate: buildCertificateFromRecord(existing),
    };
  }

  const id = `trl-${crypto.randomUUID().slice(0, 8)}`;
  const licenseKey = generateTrialLicenseKey();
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

  const contact = sanitizeContactInfo(input.contact);
  const telemetry = {
    ...sanitizeSystemTelemetry(input.telemetry),
    ipMasked,
  };
  const geo = resolveEffectiveGeo(input.geo, undefined, contact.cityState, telemetry.timezone);

  const payload: SignedTrialPayload = {
    trialId: id,
    licenseKey,
    hardwareIdPreview: formatHardwarePreview(normalizedHex),
    hardwareHash,
    platform,
    installerVersion,
    issuedAt: nowIso,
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
    issuedAt: nowIso,
    expiresAt,
    firstSeenAt: nowIso,
    lastLaunchAt: nowIso,
    lastVerifiedAt: nowIso,
    signatureKeyId: signingKeys.keyId,
    signatureBase64,
    canonicalPayload,
    activationCount: 1,
    heartbeatCount: 0,
    contact,
    telemetry,
    geo,
    recentEvents: [],
  };
  pushEvent(
    created,
    'activated',
    `Primeira ativação em ${machineLabel} (${platform}${telemetry.osVersion ? ` · ${telemetry.osVersion}` : ''}${geo ? ` · ${formatGeoLabel(geo, contact.cityState)}` : ''}).`,
    nowIso,
  );

  st.records.unshift(created);
  if (st.records.length > 5000) st.records.length = 5000;
  saveStore(st);

  const pubCreated = toPublicRecord(created, now);
  emitTrialEvent(
    'installed',
    pubCreated,
    `Nova instalação! ${pubCreated.contact.companyName || pubCreated.machineLabel} em ${formatGeoLabel(pubCreated.geo, pubCreated.contact.cityState)} (${pubCreated.platform}).`,
    nowIso,
  );

  return {
    ok: true,
    reusedExisting: false,
    record: pubCreated,
    certificate: buildCertificateFromRecord(created),
  };
}

export function verifySignedTrialCertificate(input: {
  canonicalPayload: unknown;
  signatureBase64: unknown;
  hardwareFingerprint: unknown;
  geo?: unknown;
  clientIp?: string;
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
  const rec = st.records.find((r) => r.id === parsed.trialId && r.licenseKey === parsed.licenseKey);

  if (st.config.enforceHardwareLock && parsed.hardwareHash !== hardwareHash) {
    if (rec) {
      pushEvent(rec, 'blocked_hardware', 'Tentativa de uso em hardware divergente bloqueada.');
      saveStore(st);
    }
    return {
      ok: true,
      valid: false,
      reason: 'Esta licença de teste pertence a outro equipamento (hardware divergente).',
    };
  }

  if (!rec) {
    return { ok: true, valid: false, reason: 'Licença de teste não encontrada no servidor.' };
  }

  const now = new Date();
  const nowIso = now.toISOString();
  rec.lastVerifiedAt = nowIso;
  rec.lastLaunchAt = nowIso;
  const ipMasked = maskClientIp(input.clientIp);
  if (ipMasked) {
    rec.telemetry = { ...createEmptySystemTelemetry(), ...rec.telemetry, ipMasked };
  }
  const updatedGeo = resolveEffectiveGeo(
    input.geo,
    rec.geo,
    rec.contact?.cityState,
    rec.telemetry?.timezone,
  );
  if (updatedGeo) rec.geo = updatedGeo;
  const evalRes = evaluateTrialStatus(rec, now);
  if (evalRes.status === 'revoked') {
    pushEvent(rec, 'blocked_revoked', 'Verificação bloqueada: licença revogada.', nowIso);
    saveStore(st);
    return { ok: true, valid: false, reason: 'Licença de teste revogada pelo administrador.', record: toPublicRecord(rec, now) };
  }
  if (evalRes.status === 'expired') {
    pushEvent(rec, 'blocked_expired', 'Verificação bloqueada: período de teste expirado.', nowIso);
    saveStore(st);
    return { ok: true, valid: false, reason: 'Período de teste expirado.', record: toPublicRecord(rec, now) };
  }
  pushEvent(rec, 'verified', 'Certificado Ed25519 e hardware verificados na inicialização.', nowIso);
  saveStore(st);
  const pubRec = toPublicRecord(rec, now);
  emitTrialEvent(
    'online',
    pubRec,
    `${pubRec.contact.companyName || pubRec.machineLabel} está online (${formatGeoLabel(pubRec.geo, pubRec.contact.cityState)}).`,
    nowIso,
  );
  return { ok: true, valid: true, reason: 'Licença de teste válida e assinada digitalmente.', record: pubRec };
}

export function recordInstallationHeartbeat(input: {
  hardwareFingerprint: unknown;
  licenseKey?: unknown;
  telemetry?: unknown;
  contact?: unknown;
  geo?: unknown;
  installerVersion?: unknown;
  clientIp?: string;
}):
  | { ok: true; record: TrialLicensePublicRecord }
  | { ok: false; statusCode: number; error: string } {
  const normalizedHex = normalizeHardwareFingerprint(input.hardwareFingerprint);
  if (!normalizedHex) {
    return { ok: false, statusCode: 400, error: 'Marcação de hardware inválida.' };
  }
  const hardwareHash = hashHardwareFingerprint(normalizedHex);
  const st = loadStore();
  const rec = st.records.find(
    (r) =>
      r.hardwareHash === hardwareHash &&
      (typeof input.licenseKey !== 'string' || !input.licenseKey.trim() || r.licenseKey === input.licenseKey.trim()),
  );
  if (!rec) {
    return { ok: false, statusCode: 404, error: 'Instalação não encontrada para este hardware.' };
  }

  const now = new Date();
  const prevHealth = computeInstallationHealth(rec, now);
  const nowIso = now.toISOString();
  const ipMasked = maskClientIp(input.clientIp);
  rec.lastVerifiedAt = nowIso;
  rec.heartbeatCount = (rec.heartbeatCount ?? 0) + 1;
  if (typeof input.installerVersion === 'string' && input.installerVersion.trim()) {
    rec.installerVersion = input.installerVersion.trim().slice(0, 24);
  }
  rec.telemetry = {
    ...sanitizeSystemTelemetry(input.telemetry, rec.telemetry),
    ...(ipMasked ? { ipMasked } : {}),
  };
  if (input.contact !== undefined) {
    rec.contact = sanitizeContactInfo(input.contact, rec.contact);
  }
  const updatedGeo = resolveEffectiveGeo(
    input.geo,
    rec.geo,
    rec.contact?.cityState,
    rec.telemetry?.timezone,
  );
  if (updatedGeo) rec.geo = updatedGeo;
  pushEvent(
    rec,
    'heartbeat',
    `Telemetria recebida: ${rec.telemetry.messagesCount} msg(s), ${rec.telemetry.leadsCount} lead(s), WhatsApp ${rec.telemetry.whatsappConnected ? 'online' : 'off'}.`,
    nowIso,
  );
  saveStore(st);
  const pubRec = toPublicRecord(rec, now);
  const eventType = prevHealth !== 'online' && pubRec.healthStatus === 'online' ? 'online' : 'heartbeat';
  emitTrialEvent(
    eventType,
    pubRec,
    eventType === 'online'
      ? `${pubRec.contact.companyName || pubRec.machineLabel} voltou a ficar online (${formatGeoLabel(pubRec.geo, pubRec.contact.cityState)}).`
      : `Sinal recebido de ${pubRec.contact.companyName || pubRec.machineLabel}.`,
    nowIso,
  );
  return { ok: true, record: pubRec };
}

export function updateInstallationContact(id: string, rawContact: unknown) {
  const st = loadStore();
  const rec = st.records.find((r) => r.id === id);
  if (!rec) return { ok: false as const, error: 'Instalação não encontrada.' };
  rec.contact = sanitizeContactInfo(rawContact, rec.contact);
  const updatedGeo = resolveEffectiveGeo(
    undefined,
    rec.geo,
    rec.contact?.cityState,
    rec.telemetry?.timezone,
  );
  if (updatedGeo) rec.geo = updatedGeo;
  pushEvent(rec, 'contact_updated', 'Dados de contato/CRM atualizados pelo Super Admin.');
  saveStore(st);
  const pubRec = toPublicRecord(rec);
  emitTrialEvent('contact_updated', pubRec, `Contato atualizado: ${pubRec.contact.companyName || pubRec.machineLabel}.`);
  return { ok: true as const, record: pubRec };
}

export function markInstallationCrmSynced(id: string, crmLeadId: string) {
  const st = loadStore();
  const rec = st.records.find((r) => r.id === id);
  if (!rec) return null;
  const nowIso = new Date().toISOString();
  rec.crmLeadId = crmLeadId;
  rec.crmSyncedAt = nowIso;
  pushEvent(rec, 'synced_crm', `Sincronizado com o CRM interno (Lead ${crmLeadId}).`, nowIso);
  saveStore(st);
  const pubRec = toPublicRecord(rec);
  emitTrialEvent('synced_crm', pubRec, `Sincronizado com o CRM interno (${pubRec.contact.companyName || pubRec.machineLabel}).`, nowIso);
  return pubRec;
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
  pushEvent(rec, 'blocked_revoked', `Licença revogada: ${rec.revokeReason}.`);
  saveStore(st);
  const pubRec = toPublicRecord(rec);
  emitTrialEvent('revoked', pubRec, `Licença revogada: ${pubRec.contact.companyName || pubRec.machineLabel}.`);
  return { ok: true as const, record: pubRec };
}
