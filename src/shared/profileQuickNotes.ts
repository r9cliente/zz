export interface ProfileQuickNote {
  id: string;
  text: string;
  createdAt: string;
  done: boolean;
  pinned?: boolean;
  syncedLeadId?: string;
  syncedLeadName?: string;
  syncedAt?: string;
}

export const PROFILE_QUICK_NOTES_MAX_LENGTH = 300;
export const PROFILE_QUICK_NOTES_MAX_ITEMS = 50;

export function getProfileQuickNotesStorageKey(tenantId?: string | null): string {
  const safeTenantId = (tenantId || '').trim() || 'default';
  return `zapsaas:profile-quick-notes:${safeTenantId}`;
}

export function sortProfileQuickNotes(notes: readonly ProfileQuickNote[]): ProfileQuickNote[] {
  return [...notes].sort((a, b) => {
    const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
    if (pinDiff !== 0) return pinDiff;
    const aMs = Date.parse(a.createdAt);
    const bMs = Date.parse(b.createdAt);
    if (Number.isFinite(aMs) && Number.isFinite(bMs) && aMs !== bMs) {
      return bMs - aMs;
    }
    return 0;
  });
}

export function parseProfileQuickNotes(raw: string | null | undefined): ProfileQuickNote[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: ProfileQuickNote[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const candidate = item as Record<string, unknown>;
      const id = typeof candidate.id === 'string' ? candidate.id.trim() : '';
      const text =
        typeof candidate.text === 'string'
          ? candidate.text.trim().slice(0, PROFILE_QUICK_NOTES_MAX_LENGTH)
          : '';
      const createdAt =
        typeof candidate.createdAt === 'string' && Number.isFinite(Date.parse(candidate.createdAt))
          ? candidate.createdAt
          : new Date().toISOString();
      if (!id || !text) continue;
      valid.push({
        id,
        text,
        createdAt,
        done: Boolean(candidate.done),
        pinned: Boolean(candidate.pinned),
        ...(typeof candidate.syncedLeadId === 'string' && candidate.syncedLeadId.trim()
          ? { syncedLeadId: candidate.syncedLeadId.trim() }
          : {}),
        ...(typeof candidate.syncedLeadName === 'string' && candidate.syncedLeadName.trim()
          ? { syncedLeadName: candidate.syncedLeadName.trim() }
          : {}),
        ...(typeof candidate.syncedAt === 'string' && Number.isFinite(Date.parse(candidate.syncedAt))
          ? { syncedAt: candidate.syncedAt }
          : {}),
      });
      if (valid.length >= PROFILE_QUICK_NOTES_MAX_ITEMS) break;
    }
    return sortProfileQuickNotes(valid);
  } catch {
    return [];
  }
}

export function createProfileQuickNote(
  rawText: string,
  nowIso?: string,
): ProfileQuickNote | null {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!normalized) return null;
  const text = normalized.slice(0, PROFILE_QUICK_NOTES_MAX_LENGTH);
  const createdAt =
    nowIso && Number.isFinite(Date.parse(nowIso)) ? nowIso : new Date().toISOString();
  const suffix = Math.random().toString(36).slice(2, 8);
  return {
    id: `note-${Date.parse(createdAt)}-${suffix}`,
    text,
    createdAt,
    done: false,
    pinned: false,
  };
}

export function prependProfileQuickNote(
  notes: readonly ProfileQuickNote[],
  note: ProfileQuickNote,
): ProfileQuickNote[] {
  return sortProfileQuickNotes([note, ...notes]).slice(0, PROFILE_QUICK_NOTES_MAX_ITEMS);
}

export function toggleProfileQuickNoteDone(
  notes: readonly ProfileQuickNote[],
  id: string,
): ProfileQuickNote[] {
  return sortProfileQuickNotes(
    notes.map((note) => (note.id === id ? { ...note, done: !note.done } : note)),
  );
}

export function toggleProfileQuickNotePin(
  notes: readonly ProfileQuickNote[],
  id: string,
): ProfileQuickNote[] {
  return sortProfileQuickNotes(
    notes.map((note) => (note.id === id ? { ...note, pinned: !note.pinned } : note)),
  );
}

export function deleteProfileQuickNote(
  notes: readonly ProfileQuickNote[],
  id: string,
): ProfileQuickNote[] {
  return notes.filter((note) => note.id !== id);
}

export function clearCompletedProfileQuickNotes(
  notes: readonly ProfileQuickNote[],
): ProfileQuickNote[] {
  return notes.filter((note) => !note.done);
}

export function countPendingProfileQuickNotes(notes: readonly ProfileQuickNote[]): number {
  return notes.reduce((count, note) => (note.done ? count : count + 1), 0);
}

export function formatQuickNoteRelativeTime(iso: string, nowMs = Date.now()): string {
  const createdMs = Date.parse(iso);
  if (!Number.isFinite(createdMs)) return '—';
  const diffSec = Math.max(0, Math.floor((nowMs - createdMs) / 1000));
  if (diffSec < 60) return 'agora';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `há ${diffHours} h`;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(createdMs));
}
