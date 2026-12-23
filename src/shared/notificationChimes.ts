import type { Lead, LeadStage } from './consortium';

export const NOTIFICATION_CHIME_STORAGE_KEY = 'vendazap-sound-prefs';

export interface NotificationChimePrefs {
  enabled: boolean;
  volume: number; // 0.05 .. 0.60
  onNewMessage: boolean;
  onStageChange: boolean;
}

export const DEFAULT_NOTIFICATION_CHIME_PREFS: NotificationChimePrefs = {
  enabled: true,
  volume: 0.25,
  onNewMessage: true,
  onStageChange: true,
};

export interface LeadNotificationSnapshotEntry {
  stage: LeadStage;
  incomingMessageIds: Set<string>;
}

export type LeadNotificationSnapshot = Map<string, LeadNotificationSnapshotEntry>;

export interface DetectedNotificationEvents {
  newIncomingMessages: number;
  stageChanges: Array<{
    leadId: string;
    leadName: string;
    fromStage: LeadStage;
    toStage: LeadStage;
    isWon: boolean;
  }>;
}

export function clampChimeVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_NOTIFICATION_CHIME_PREFS.volume;
  return Math.min(0.6, Math.max(0.05, Math.round(value * 100) / 100));
}

export function parseNotificationChimePrefs(raw: string | null | undefined): NotificationChimePrefs {
  if (!raw) return { ...DEFAULT_NOTIFICATION_CHIME_PREFS };
  try {
    const parsed = JSON.parse(raw) as Partial<NotificationChimePrefs>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_NOTIFICATION_CHIME_PREFS.enabled,
      volume:
        typeof parsed.volume === 'number'
          ? clampChimeVolume(parsed.volume)
          : DEFAULT_NOTIFICATION_CHIME_PREFS.volume,
      onNewMessage:
        typeof parsed.onNewMessage === 'boolean'
          ? parsed.onNewMessage
          : DEFAULT_NOTIFICATION_CHIME_PREFS.onNewMessage,
      onStageChange:
        typeof parsed.onStageChange === 'boolean'
          ? parsed.onStageChange
          : DEFAULT_NOTIFICATION_CHIME_PREFS.onStageChange,
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_CHIME_PREFS };
  }
}

export function serializeNotificationChimePrefs(prefs: NotificationChimePrefs): string {
  return JSON.stringify({
    enabled: Boolean(prefs.enabled),
    volume: clampChimeVolume(prefs.volume),
    onNewMessage: Boolean(prefs.onNewMessage),
    onStageChange: Boolean(prefs.onStageChange),
  });
}

export function snapshotLeadsForNotifications(leads: Lead[]): LeadNotificationSnapshot {
  const map: LeadNotificationSnapshot = new Map();
  for (const lead of leads) {
    const incomingIds = new Set<string>();
    for (const msg of lead.messages ?? []) {
      if (msg.sender === 'cliente' && !msg.isInternalNote) {
        incomingIds.add(msg.id);
      }
    }
    map.set(lead.id, {
      stage: lead.stage,
      incomingMessageIds: incomingIds,
    });
  }
  return map;
}

/**
 * Compares previous and next lead snapshots to detect newly arrived customer
 * WhatsApp messages and Kanban stage transitions without triggering on
 * outgoing/AI replies, internal notes, or initial baseline loads.
 */
export function detectLeadNotificationEvents(
  prevSnapshot: LeadNotificationSnapshot | null,
  nextLeads: Lead[],
): DetectedNotificationEvents {
  if (!prevSnapshot) {
    return { newIncomingMessages: 0, stageChanges: [] };
  }

  let newIncomingMessages = 0;
  const stageChanges: DetectedNotificationEvents['stageChanges'] = [];

  for (const lead of nextLeads) {
    const prev = prevSnapshot.get(lead.id);
    if (!prev) {
      const brandNewIncoming = (lead.messages ?? []).filter(
        (m) => m.sender === 'cliente' && !m.isInternalNote,
      ).length;
      newIncomingMessages += brandNewIncoming;
      continue;
    }

    if (prev.stage !== lead.stage) {
      stageChanges.push({
        leadId: lead.id,
        leadName: lead.name,
        fromStage: prev.stage,
        toStage: lead.stage,
        isWon: lead.stage === 'fechado',
      });
    }

    for (const msg of lead.messages ?? []) {
      if (
        msg.sender === 'cliente' &&
        !msg.isInternalNote &&
        !prev.incomingMessageIds.has(msg.id)
      ) {
        newIncomingMessages += 1;
      }
    }
  }

  return { newIncomingMessages, stageChanges };
}

export const AUDIT_EXPIRY_ALERT_STORAGE_KEY = 'vendazap-audit-expiry-audio-alert';

export interface AuditExpiryBreachSnapshot {
  expiringIds: Set<string>;
  criticalExpiringIds: Set<string>;
  expiredIds: Set<string>;
}

export interface AuditExpiryBreachResult {
  breached: boolean;
  isCritical: boolean;
  newlyBreachedTenantIds: string[];
}

export function parseAuditExpiryAlertEnabled(raw: string | null | undefined): boolean {
  if (!raw) return false;
  return raw === 'true' || raw === '1';
}

export function snapshotAuditExpiryState(
  items: ReadonlyArray<{ tenantId: string; kind: string; daysRemaining: number }>,
): AuditExpiryBreachSnapshot {
  const expiringIds = new Set<string>();
  const criticalExpiringIds = new Set<string>();
  const expiredIds = new Set<string>();

  for (const item of items) {
    if (item.kind === 'expirada') {
      expiredIds.add(item.tenantId);
    } else if (item.kind === 'expiring') {
      expiringIds.add(item.tenantId);
      if (item.daysRemaining <= 2) {
        criticalExpiringIds.add(item.tenantId);
      }
    }
  }

  return { expiringIds, criticalExpiringIds, expiredIds };
}

/**
 * Detects newly breached expiring-license (<=7d, <=2d critical) or expired
 * thresholds between audit evaluations without firing on initial baseline load.
 */
export function detectExpiringLicenseBreach(
  prev: AuditExpiryBreachSnapshot | null,
  next: AuditExpiryBreachSnapshot,
): AuditExpiryBreachResult {
  if (!prev) {
    return { breached: false, isCritical: false, newlyBreachedTenantIds: [] };
  }

  const newlyBreached = new Set<string>();
  let isCritical = false;

  for (const id of next.expiredIds) {
    if (!prev.expiredIds.has(id)) {
      newlyBreached.add(id);
      isCritical = true;
    }
  }

  for (const id of next.criticalExpiringIds) {
    if (!prev.criticalExpiringIds.has(id)) {
      newlyBreached.add(id);
      isCritical = true;
    }
  }

  for (const id of next.expiringIds) {
    if (!prev.expiringIds.has(id)) {
      newlyBreached.add(id);
    }
  }

  const newlyBreachedTenantIds = Array.from(newlyBreached);
  return {
    breached: newlyBreachedTenantIds.length > 0,
    isCritical,
    newlyBreachedTenantIds,
  };
}

