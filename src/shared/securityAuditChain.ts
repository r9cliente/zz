import crypto from 'node:crypto';

export interface ChainedAuditEntry {
  seq: number;
  id: string;
  kind: string;
  severity: 'info' | 'warning' | 'critical';
  ip: string;
  route: string;
  summary: string;
  createdAt: string;
  prevHash: string;
  hash: string;
}

export interface AuditChainVerificationResult {
  valid: boolean;
  checkedCount: number;
  anchorHash: string;
  headHash: string;
  brokenAtSeq?: number;
  brokenAtId?: string;
}

export const AUDIT_GENESIS_HASH = 'GENESIS';

function canonicalPayload(entry: Omit<ChainedAuditEntry, 'hash'>): string {
  return [
    entry.seq,
    entry.id,
    entry.kind,
    entry.severity,
    entry.ip,
    entry.route,
    entry.summary,
    entry.createdAt,
    entry.prevHash,
  ].join('|');
}

export function computeAuditEntryHash(entry: Omit<ChainedAuditEntry, 'hash'>): string {
  return crypto.createHash('sha256').update(canonicalPayload(entry)).digest('hex');
}

export function appendChainedAuditEntry(
  chain: ChainedAuditEntry[],
  anchorHash: string,
  input: {
    id: string;
    kind: string;
    severity: 'info' | 'warning' | 'critical';
    ip: string;
    route: string;
    summary: string;
    createdAt: string;
  },
  maxEntries = 300,
): { chain: ChainedAuditEntry[]; anchorHash: string; entry: ChainedAuditEntry } {
  const last = chain.length > 0 ? chain[chain.length - 1] : null;
  const prevHash = last ? last.hash : anchorHash || AUDIT_GENESIS_HASH;
  const seq = last ? last.seq + 1 : 1;

  const base: Omit<ChainedAuditEntry, 'hash'> = {
    seq,
    id: input.id,
    kind: input.kind,
    severity: input.severity,
    ip: input.ip,
    route: input.route,
    summary: input.summary,
    createdAt: input.createdAt,
    prevHash,
  };
  const entry: ChainedAuditEntry = {
    ...base,
    hash: computeAuditEntryHash(base),
  };

  const nextChain = [...chain, entry];
  let nextAnchor = anchorHash || AUDIT_GENESIS_HASH;
  while (nextChain.length > maxEntries) {
    const removed = nextChain.shift();
    if (removed) nextAnchor = removed.hash;
  }

  return { chain: nextChain, anchorHash: nextAnchor, entry };
}

export function verifyAuditChain(
  chain: ChainedAuditEntry[],
  anchorHash: string = AUDIT_GENESIS_HASH,
): AuditChainVerificationResult {
  let expectedPrev = anchorHash || AUDIT_GENESIS_HASH;
  for (const entry of chain) {
    if (entry.prevHash !== expectedPrev) {
      return {
        valid: false,
        checkedCount: chain.length,
        anchorHash: anchorHash || AUDIT_GENESIS_HASH,
        headHash: chain.length > 0 ? chain[chain.length - 1].hash : expectedPrev,
        brokenAtSeq: entry.seq,
        brokenAtId: entry.id,
      };
    }
    const recomputed = computeAuditEntryHash({
      seq: entry.seq,
      id: entry.id,
      kind: entry.kind,
      severity: entry.severity,
      ip: entry.ip,
      route: entry.route,
      summary: entry.summary,
      createdAt: entry.createdAt,
      prevHash: entry.prevHash,
    });
    if (recomputed !== entry.hash) {
      return {
        valid: false,
        checkedCount: chain.length,
        anchorHash: anchorHash || AUDIT_GENESIS_HASH,
        headHash: chain.length > 0 ? chain[chain.length - 1].hash : expectedPrev,
        brokenAtSeq: entry.seq,
        brokenAtId: entry.id,
      };
    }
    expectedPrev = entry.hash;
  }

  return {
    valid: true,
    checkedCount: chain.length,
    anchorHash: anchorHash || AUDIT_GENESIS_HASH,
    headHash: expectedPrev,
  };
}
