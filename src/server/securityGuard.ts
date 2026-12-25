import fs from 'node:fs';
import path from 'node:path';
import { isLoopbackIp } from '../shared/contentSafety.js';
import {
  AUDIT_GENESIS_HASH,
  appendChainedAuditEntry,
  verifyAuditChain,
  type AuditChainVerificationResult,
  type ChainedAuditEntry,
} from '../shared/securityAuditChain.js';

export type SecurityEventKind =
  | 'invalid_license'
  | 'invalid_webhook_sig'
  | 'blocked_content'
  | 'anti_fraud_block'
  | 'ip_auto_blocked'
  | 'ip_manual_blocked'
  | 'ip_unblocked'
  | 'unauthorized_admin'
  | 'escrow_risk_hold'
  | 'pix_config_change'
  | 'partner_payout_change'
  | 'content_report_submitted'
  | 'content_quarantined'
  | 'content_report_resolved';

export type ReportTargetType = 'job' | 'freelancer' | 'shift';
export type ReportStatus = 'open' | 'approved_kept' | 'removed';

export interface ContentReportRecord {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  reason: string;
  details: string;
  reporterKey: string;
  reporterIp: string;
  status: ReportStatus;
  quarantined: boolean;
  createdAt: string;
  resolvedAt?: string;
}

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
  /** Distinct reports on the same item required for automatic quarantine. */
  autoQuarantineThreshold: number;
}

export interface SecurityGuardPersistedState {
  version: 2;
  config: SecurityGuardConfig;
  blockedIps: BlockedIpEntry[];
  events: SecurityAuditEvent[];
  auditChain: ChainedAuditEntry[];
  chainAnchorHash: string;
  reports: ContentReportRecord[];
  quarantinedTargets: Record<string, boolean>;
  updatedAt: string;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'security-guard.json');

const DEFAULT_CONFIG: SecurityGuardConfig = {
  autoBlockEnabled: true,
  autoBlockThreshold: 8,
  autoBlockDurationMinutes: 15,
  windowMinutes: 10,
  autoQuarantineThreshold: 3,
};

let stateCache: SecurityGuardPersistedState | null = null;
const violationTimestamps = new Map<string, number[]>();

function normalizeIp(rawIp: string | undefined): string {
  const clean = typeof rawIp === 'string' ? rawIp.trim() : '';
  if (!clean) return 'unknown';
  return clean.replace(/^::ffff:/i, '').slice(0, 64);
}

export function buildQuarantineKey(targetType: ReportTargetType, targetId: string): string {
  return `${targetType}:${targetId.trim()}`;
}

export function createEmptySecurityGuardState(): SecurityGuardPersistedState {
  return {
    version: 2,
    config: { ...DEFAULT_CONFIG },
    blockedIps: [],
    events: [],
    auditChain: [],
    chainAnchorHash: AUDIT_GENESIS_HASH,
    reports: [],
    quarantinedTargets: {},
    updatedAt: new Date().toISOString(),
  };
}

function appendAudit(st: SecurityGuardPersistedState, event: SecurityAuditEvent): void {
  st.events.unshift(event);
  if (st.events.length > 120) st.events.length = 120;

  const chained = appendChainedAuditEntry(
    st.auditChain,
    st.chainAnchorHash,
    {
      id: event.id,
      kind: event.kind,
      severity: event.severity,
      ip: event.ip,
      route: event.route,
      summary: event.summary,
      createdAt: event.createdAt,
    },
    300,
  );
  st.auditChain = chained.chain;
  st.chainAnchorHash = chained.anchorHash;
}

function loadState(): SecurityGuardPersistedState {
  if (stateCache) return stateCache;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) as Partial<SecurityGuardPersistedState>;
      if (parsed && parsed.config && Array.isArray(parsed.blockedIps) && Array.isArray(parsed.events)) {
        stateCache = {
          version: 2,
          config: { ...DEFAULT_CONFIG, ...parsed.config },
          blockedIps: parsed.blockedIps.slice(0, 200),
          events: parsed.events.slice(0, 120),
          auditChain: Array.isArray(parsed.auditChain) ? parsed.auditChain.slice(-300) : [],
          chainAnchorHash:
            typeof parsed.chainAnchorHash === 'string' && parsed.chainAnchorHash
              ? parsed.chainAnchorHash
              : AUDIT_GENESIS_HASH,
          reports: Array.isArray(parsed.reports) ? parsed.reports.slice(0, 300) : [],
          quarantinedTargets:
            parsed.quarantinedTargets && typeof parsed.quarantinedTargets === 'object'
              ? parsed.quarantinedTargets
              : {},
          updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
        };
        return stateCache;
      }
    }
  } catch {
    // fallback to clean state
  }
  stateCache = createEmptySecurityGuardState();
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

  appendAudit(st, event);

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
      appendAudit(st, {
        id: `sec_${nowMs.toString(36)}_blk`,
        kind: 'ip_auto_blocked',
        severity: 'critical',
        ip,
        route: input.route.slice(0, 120),
        summary: `IP bloqueado automaticamente por ${st.config.autoBlockDurationMinutes} min.`,
        createdAt: new Date(nowMs).toISOString(),
      });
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

  appendAudit(st, {
    id: `sec_${nowMs.toString(36)}_mblk`,
    kind: 'ip_manual_blocked',
    severity: 'warning',
    ip,
    route: '/api/admin/security/ip-blocks',
    summary: entry.reason,
    createdAt: new Date(nowMs).toISOString(),
  });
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
    appendAudit(st, {
      id: `sec_${Date.now().toString(36)}_unblk`,
      kind: 'ip_unblocked',
      severity: 'info',
      ip,
      route: '/api/admin/security/ip-blocks',
      summary: 'IP desbloqueado manualmente pelo Super Admin.',
      createdAt: new Date().toISOString(),
    });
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
  if (
    typeof patch.autoQuarantineThreshold === 'number' &&
    Number.isFinite(patch.autoQuarantineThreshold)
  ) {
    st.config.autoQuarantineThreshold = Math.min(20, Math.max(2, Math.round(patch.autoQuarantineThreshold)));
  }
  saveState();
  return { ...st.config };
}

export function applyContentReportToState(
  st: SecurityGuardPersistedState,
  input: {
    targetType: ReportTargetType;
    targetId: string;
    targetLabel: string;
    reason: string;
    details: string;
    reporterKey: string;
    reporterIp: string;
    nowMs?: number;
  },
): {
  duplicate: boolean;
  report: ContentReportRecord;
  distinctOpenReports: number;
  quarantined: boolean;
  newlyQuarantined: boolean;
} {
  const nowMs = input.nowMs ?? Date.now();
  const targetId = input.targetId.trim().slice(0, 120);
  const reporterKey = input.reporterKey.trim().slice(0, 120) || 'anon';
  const ip = normalizeIp(input.reporterIp);
  const qKey = buildQuarantineKey(input.targetType, targetId);

  const existingDup = st.reports.find(
    (r) =>
      r.targetType === input.targetType &&
      r.targetId === targetId &&
      r.reporterKey === reporterKey &&
      r.status === 'open',
  );
  if (existingDup) {
    const distinct = new Set(
      st.reports
        .filter((r) => r.targetType === input.targetType && r.targetId === targetId && r.status === 'open')
        .map((r) => r.reporterKey),
    ).size;
    return {
      duplicate: true,
      report: existingDup,
      distinctOpenReports: distinct,
      quarantined: Boolean(st.quarantinedTargets[qKey]),
      newlyQuarantined: false,
    };
  }

  const nowIso = new Date(nowMs).toISOString();
  const report: ContentReportRecord = {
    id: `rep_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    targetType: input.targetType,
    targetId,
    targetLabel: (input.targetLabel || targetId).trim().slice(0, 140),
    reason: input.reason.trim().slice(0, 120) || 'Suspeita de fraude ou conteúdo inadequado',
    details: input.details.trim().slice(0, 500),
    reporterKey,
    reporterIp: ip,
    status: 'open',
    quarantined: Boolean(st.quarantinedTargets[qKey]),
    createdAt: nowIso,
  };

  st.reports.unshift(report);
  if (st.reports.length > 300) st.reports.length = 300;

  const distinct = new Set(
    st.reports
      .filter((r) => r.targetType === input.targetType && r.targetId === targetId && r.status === 'open')
      .map((r) => r.reporterKey),
  ).size;

  const threshold = Math.max(2, st.config.autoQuarantineThreshold || 3);
  let newlyQuarantined = false;
  if (distinct >= threshold && !st.quarantinedTargets[qKey]) {
    st.quarantinedTargets[qKey] = true;
    newlyQuarantined = true;
    for (const r of st.reports) {
      if (r.targetType === input.targetType && r.targetId === targetId && r.status === 'open') {
        r.quarantined = true;
      }
    }
    appendAudit(st, {
      id: `sec_${nowMs.toString(36)}_qtn`,
      kind: 'content_quarantined',
      severity: 'critical',
      ip,
      route: '/api/marketplace/reports',
      summary: `Item ${input.targetType}:${targetId} colocado em quarentena automática (${distinct} denúncias distintas).`,
      createdAt: nowIso,
    });
  } else {
    appendAudit(st, {
      id: `sec_${nowMs.toString(36)}_rep`,
      kind: 'content_report_submitted',
      severity: 'warning',
      ip,
      route: '/api/marketplace/reports',
      summary: `Denúncia registrada para ${input.targetType}:${targetId} (${distinct}/${threshold}).`,
      createdAt: nowIso,
    });
  }

  return {
    duplicate: false,
    report,
    distinctOpenReports: distinct,
    quarantined: Boolean(st.quarantinedTargets[qKey]),
    newlyQuarantined,
  };
}

export function applyResolveContentReportToState(
  st: SecurityGuardPersistedState,
  reportId: string,
  decision: 'approve' | 'remove',
  actorIp: string | undefined,
  nowMs = Date.now(),
): { ok: true; report: ContentReportRecord; quarantined: boolean } | { ok: false; error: string } {
  const target = st.reports.find((r) => r.id === reportId);
  if (!target) {
    return { ok: false, error: 'Denúncia não encontrada.' };
  }
  const qKey = buildQuarantineKey(target.targetType, target.targetId);
  const nextStatus: ReportStatus = decision === 'approve' ? 'approved_kept' : 'removed';
  const nowIso = new Date(nowMs).toISOString();

  if (decision === 'approve') {
    delete st.quarantinedTargets[qKey];
  } else {
    st.quarantinedTargets[qKey] = true;
  }

  for (const r of st.reports) {
    if (r.targetType === target.targetType && r.targetId === target.targetId && r.status === 'open') {
      r.status = nextStatus;
      r.quarantined = decision === 'remove';
      r.resolvedAt = nowIso;
    }
  }
  target.status = nextStatus;
  target.quarantined = decision === 'remove';
  target.resolvedAt = nowIso;

  appendAudit(st, {
    id: `sec_${nowMs.toString(36)}_rsl`,
    kind: 'content_report_resolved',
    severity: decision === 'remove' ? 'warning' : 'info',
    ip: normalizeIp(actorIp),
    route: `/api/admin/security/reports/${reportId}/resolve`,
    summary:
      decision === 'approve'
        ? `Denúncia revisada: ${target.targetType}:${target.targetId} liberado.`
        : `Denúncia confirmada: ${target.targetType}:${target.targetId} mantido oculto/removido.`,
    createdAt: nowIso,
  });

  return { ok: true, report: target, quarantined: Boolean(st.quarantinedTargets[qKey]) };
}

export function submitContentReport(input: {
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  reason: string;
  details: string;
  reporterKey: string;
  reporterIp: string | undefined;
}): {
  duplicate: boolean;
  report: ContentReportRecord;
  distinctOpenReports: number;
  quarantined: boolean;
  newlyQuarantined: boolean;
} {
  const st = loadState();
  const res = applyContentReportToState(st, {
    ...input,
    reporterIp: normalizeIp(input.reporterIp),
  });
  saveState();
  return res;
}

export function listContentReports(): {
  reports: ContentReportRecord[];
  quarantinedKeys: string[];
  openCount: number;
  quarantinedCount: number;
} {
  const st = loadState();
  const quarantinedKeys = Object.keys(st.quarantinedTargets).filter((k) => st.quarantinedTargets[k]);
  return {
    reports: st.reports.map((r) => ({ ...r })),
    quarantinedKeys,
    openCount: st.reports.filter((r) => r.status === 'open').length,
    quarantinedCount: quarantinedKeys.length,
  };
}

export function resolveContentReport(
  reportId: string,
  decision: 'approve' | 'remove',
  actorIp?: string,
): { ok: true; report: ContentReportRecord; quarantined: boolean } | { ok: false; error: string } {
  const st = loadState();
  const res = applyResolveContentReportToState(st, reportId, decision, actorIp);
  if (res.ok) saveState();
  return res;
}

export function isTargetQuarantined(targetType: ReportTargetType, targetId: string): boolean {
  const st = loadState();
  return Boolean(st.quarantinedTargets[buildQuarantineKey(targetType, targetId)]);
}

export function getQuarantinedIds(targetType: ReportTargetType): Set<string> {
  const st = loadState();
  const prefix = `${targetType}:`;
  const ids = new Set<string>();
  for (const [k, active] of Object.entries(st.quarantinedTargets)) {
    if (active && k.startsWith(prefix)) {
      ids.add(k.slice(prefix.length));
    }
  }
  return ids;
}

export function verifySecurityAuditChain(): AuditChainVerificationResult {
  const st = loadState();
  return verifyAuditChain(st.auditChain, st.chainAnchorHash);
}

export function getSecurityOverview(): {
  config: SecurityGuardConfig;
  blockedIps: BlockedIpEntry[];
  events: SecurityAuditEvent[];
  auditChainStatus: AuditChainVerificationResult;
  reports: ContentReportRecord[];
  quarantinedKeys: string[];
  stats: {
    activeBlocks: number;
    eventsLast24h: number;
    criticalEventsLast24h: number;
    blockedContentLast24h: number;
    invalidLicensesLast24h: number;
    openReports: number;
    quarantinedItems: number;
    heldForRiskLast24h: number;
  };
} {
  const st = loadState();
  const nowMs = Date.now();
  pruneExpiredBlocks(st, nowMs);
  const cutoff = nowMs - 24 * 60 * 60_000;
  const recent = st.events.filter((ev) => Date.parse(ev.createdAt) >= cutoff);
  const quarantinedKeys = Object.keys(st.quarantinedTargets).filter((k) => st.quarantinedTargets[k]);

  return {
    config: { ...st.config },
    blockedIps: [...st.blockedIps],
    events: [...st.events],
    auditChainStatus: verifyAuditChain(st.auditChain, st.chainAnchorHash),
    reports: st.reports.slice(0, 60).map((r) => ({ ...r })),
    quarantinedKeys,
    stats: {
      activeBlocks: st.blockedIps.length,
      eventsLast24h: recent.length,
      criticalEventsLast24h: recent.filter((e) => e.severity === 'critical').length,
      blockedContentLast24h: recent.filter(
        (e) => e.kind === 'blocked_content' || e.kind === 'anti_fraud_block',
      ).length,
      invalidLicensesLast24h: recent.filter((e) => e.kind === 'invalid_license').length,
      openReports: st.reports.filter((r) => r.status === 'open').length,
      quarantinedItems: quarantinedKeys.length,
      heldForRiskLast24h: recent.filter((e) => e.kind === 'escrow_risk_hold').length,
    },
  };
}

