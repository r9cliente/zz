import fs from 'node:fs';
import path from 'node:path';
import { isLoopbackIp } from '../shared/contentSafety.js';

export type SecurityEventKind =
  | 'invalid_license'
  | 'invalid_webhook_sig'
  | 'blocked_content'
  | 'anti_fraud_block'
  | 'ip_auto_blocked'
  | 'ip_manual_blocked'
  | 'ip_unblocked'
  | 'unauthorized_admin';

export interface SecurityAuditEvent {
  id: string;
  kind: SecurityEventKind;
  severity: 'info' | 'warning' | 'critical';
  ip: string;
  route: string;
  summary: string;
  createdAt: string;
}

export interface BlockedIpEntry {
  ip: string;
  reason: string;
  source: 'auto' | 'manual';
  blockedAt: string;
  expiresAt: string | null;
  violationCount: number;
}

export interface SecurityGuardConfig {
  autoBlockEnabled: boolean;
  /** Number of suspicious failures within windowMs before automatic temporary block. */
  autoBlockThreshold: number;
  autoBlockDurationMinutes: number;
  windowMinutes: number;
}

interface SecurityGuardPersistedState {
  version: 1;
  config: SecurityGuardConfig;
  blockedIps: BlockedIpEntry[];
  events: SecurityAuditEvent[];
  updatedAt: string;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'security-guard.json');

const DEFAULT_CONFIG: SecurityGuardConfig = {
  autoBlockEnabled: true,
  autoBlockThreshold: 8,
  autoBlockDurationMinutes: 15,
  windowMinutes: 10,
};

let stateCache: SecurityGuardPersistedState | null = null;
const violationTimestamps = new Map<string, number[]>();

function normalizeIp(rawIp: string | undefined): string {
  const clean = typeof rawIp === 'string' ? rawIp.trim() : '';
  if (!clean) return 'unknown';
  return clean.replace(/^::ffff:/i, '').slice(0, 64);
}

function loadState(): SecurityGuardPersistedState {
  if (stateCache) return stateCache;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) as Partial<SecurityGuardPersistedState>;
      if (parsed && parsed.config && Array.isArray(parsed.blockedIps) && Array.isArray(parsed.events)) {
        stateCache = {
          version: 1,
          config: { ...DEFAULT_CONFIG, ...parsed.config },
          blockedIps: parsed.blockedIps.slice(0, 200),
          events: parsed.events.slice(0, 120),
          updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
        };
        return stateCache;
      }
    }
  } catch {
    // fallback to clean state
  }
  stateCache = {
    version: 1,
    config: { ...DEFAULT_CONFIG },
    blockedIps: [],
    events: [],
    updatedAt: new Date().toISOString(),
  };
  return stateCache;
}

function saveState(): void {
  const st = loadState();
  st.updatedAt = new Date().toISOString();
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(st, null, 2), 'utf8');
  } catch {
    // ignore fs errors in read-only runtimes
  }
}

function pruneExpiredBlocks(st: SecurityGuardPersistedState, nowMs = Date.now()): void {
  const before = st.blockedIps.length;
  st.blockedIps = st.blockedIps.filter((entry) => {
    if (!entry.expiresAt) return true;
    const exp = Date.parse(entry.expiresAt);
    return Number.isFinite(exp) && exp > nowMs;
  });
  if (st.blockedIps.length !== before) {
    saveState();
  }
}

export function isIpBlocked(rawIp: string | undefined, nowMs = Date.now()): BlockedIpEntry | null {
  const ip = normalizeIp(rawIp);
  if (ip === 'unknown') return null;
  const st = loadState();
  pruneExpiredBlocks(st, nowMs);
  return st.blockedIps.find((entry) => entry.ip === ip) ?? null;
}

export function recordSecurityEvent(input: {
  kind: SecurityEventKind;
  severity: 'info' | 'warning' | 'critical';
  ip: string | undefined;
  route: string;
  summary: string;
  countsAsViolation?: boolean;
  nowMs?: number;
}): { autoBlocked: boolean } {
  const nowMs = input.nowMs ?? Date.now();
  const ip = normalizeIp(input.ip);
  const st = loadState();

  const event: SecurityAuditEvent = {
    id: `sec_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    kind: input.kind,
    severity: input.severity,
    ip,
    route: input.route.slice(0, 120),
    summary: input.summary.slice(0, 220),
    createdAt: new Date(nowMs).toISOString(),
  };

  st.events.unshift(event);
  if (st.events.length > 120) st.events.length = 120;

  let autoBlocked = false;
  if (input.countsAsViolation && st.config.autoBlockEnabled && !isLoopbackIp(ip) && ip !== 'unknown') {
    const windowMs = Math.max(1, st.config.windowMinutes) * 60_000;
    const existing = (violationTimestamps.get(ip) ?? []).filter((ts) => nowMs - ts <= windowMs);
    existing.push(nowMs);
    violationTimestamps.set(ip, existing);

    if (existing.length >= st.config.autoBlockThreshold) {
      const expiresAt = new Date(nowMs + Math.max(1, st.config.autoBlockDurationMinutes) * 60_000).toISOString();
      const idx = st.blockedIps.findIndex((b) => b.ip === ip);
      const entry: BlockedIpEntry = {
        ip,
        reason: `Bloqueio automático após ${existing.length} tentativas suspeitas (${input.kind}).`,
        source: 'auto',
        blockedAt: new Date(nowMs).toISOString(),
        expiresAt,
        violationCount: existing.length,
      };
      if (idx >= 0) {
        st.blockedIps[idx] = entry;
      } else {
        st.blockedIps.unshift(entry);
        if (st.blockedIps.length > 200) st.blockedIps.length = 200;
      }
      st.events.unshift({
        id: `sec_${nowMs.toString(36)}_blk`,
        kind: 'ip_auto_blocked',
        severity: 'critical',
        ip,
        route: input.route.slice(0, 120),
        summary: `IP bloqueado automaticamente por ${st.config.autoBlockDurationMinutes} min.`,
        createdAt: new Date(nowMs).toISOString(),
      });
      if (st.events.length > 120) st.events.length = 120;
      violationTimestamps.delete(ip);
      autoBlocked = true;
    }
  }

  saveState();
  return { autoBlocked };
}

export function isValidBlockableIp(rawIp: string): boolean {
  const clean = rawIp.trim();
  if (!clean || clean.length > 64) return false;
  return /^[0-9a-fA-F.:]+$/.test(clean);
}

export function blockIpManual(
  rawIp: string,
  reason: string,
  durationMinutes: number | null,
): { ok: true; entry: BlockedIpEntry } | { ok: false; error: string } {
  const ip = normalizeIp(rawIp);
  if (!isValidBlockableIp(ip) || ip === 'unknown') {
    return { ok: false, error: 'Informe um endereço IP válido (IPv4 ou IPv6).' };
  }
  const st = loadState();
  const nowMs = Date.now();
  const expiresAt =
    typeof durationMinutes === 'number' && durationMinutes > 0
      ? new Date(nowMs + Math.min(durationMinutes, 43_200) * 60_000).toISOString()
      : null;

  const entry: BlockedIpEntry = {
    ip,
    reason: reason.trim().slice(0, 180) || 'Bloqueado manualmente pelo Super Admin.',
    source: 'manual',
    blockedAt: new Date(nowMs).toISOString(),
    expiresAt,
    violationCount: 0,
  };
  const idx = st.blockedIps.findIndex((b) => b.ip === ip);
  if (idx >= 0) st.blockedIps[idx] = entry;
  else st.blockedIps.unshift(entry);
  if (st.blockedIps.length > 200) st.blockedIps.length = 200;

  st.events.unshift({
    id: `sec_${nowMs.toString(36)}_mblk`,
    kind: 'ip_manual_blocked',
    severity: 'warning',
    ip,
    route: '/api/admin/security/ip-blocks',
    summary: entry.reason,
    createdAt: new Date(nowMs).toISOString(),
  });
  if (st.events.length > 120) st.events.length = 120;
  saveState();
  return { ok: true, entry };
}

export function unblockIp(rawIp: string): { ok: boolean; removed: boolean } {
  const ip = normalizeIp(rawIp);
  const st = loadState();
  const before = st.blockedIps.length;
  st.blockedIps = st.blockedIps.filter((b) => b.ip !== ip);
  violationTimestamps.delete(ip);
  const removed = st.blockedIps.length !== before;
  if (removed) {
    st.events.unshift({
      id: `sec_${Date.now().toString(36)}_unblk`,
      kind: 'ip_unblocked',
      severity: 'info',
      ip,
      route: '/api/admin/security/ip-blocks',
      summary: 'IP desbloqueado manualmente pelo Super Admin.',
      createdAt: new Date().toISOString(),
    });
    if (st.events.length > 120) st.events.length = 120;
    saveState();
  }
  return { ok: true, removed };
}

export function updateSecurityGuardConfig(patch: Partial<SecurityGuardConfig>): SecurityGuardConfig {
  const st = loadState();
  if (typeof patch.autoBlockEnabled === 'boolean') {
    st.config.autoBlockEnabled = patch.autoBlockEnabled;
  }
  if (typeof patch.autoBlockThreshold === 'number' && Number.isFinite(patch.autoBlockThreshold)) {
    st.config.autoBlockThreshold = Math.min(100, Math.max(3, Math.round(patch.autoBlockThreshold)));
  }
  if (
    typeof patch.autoBlockDurationMinutes === 'number' &&
    Number.isFinite(patch.autoBlockDurationMinutes)
  ) {
    st.config.autoBlockDurationMinutes = Math.min(
      1440,
      Math.max(1, Math.round(patch.autoBlockDurationMinutes)),
    );
  }
  if (typeof patch.windowMinutes === 'number' && Number.isFinite(patch.windowMinutes)) {
    st.config.windowMinutes = Math.min(120, Math.max(1, Math.round(patch.windowMinutes)));
  }
  saveState();
  return { ...st.config };
}

export function getSecurityOverview(): {
  config: SecurityGuardConfig;
  blockedIps: BlockedIpEntry[];
  events: SecurityAuditEvent[];
  stats: {
    activeBlocks: number;
    eventsLast24h: number;
    criticalEventsLast24h: number;
    blockedContentLast24h: number;
    invalidLicensesLast24h: number;
  };
} {
  const st = loadState();
  const nowMs = Date.now();
  pruneExpiredBlocks(st, nowMs);
  const cutoff = nowMs - 24 * 60 * 60_000;
  const recent = st.events.filter((ev) => Date.parse(ev.createdAt) >= cutoff);

  return {
    config: { ...st.config },
    blockedIps: [...st.blockedIps],
    events: [...st.events],
    stats: {
      activeBlocks: st.blockedIps.length,
      eventsLast24h: recent.length,
      criticalEventsLast24h: recent.filter((e) => e.severity === 'critical').length,
      blockedContentLast24h: recent.filter(
        (e) => e.kind === 'blocked_content' || e.kind === 'anti_fraud_block',
      ).length,
      invalidLicensesLast24h: recent.filter((e) => e.kind === 'invalid_license').length,
    },
  };
}
