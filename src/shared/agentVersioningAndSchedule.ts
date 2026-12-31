export interface AgentScheduleWindow {
  enabled: boolean;
  /** Days of week where 0 = Sunday ... 6 = Saturday */
  days: number[];
  /** Start time in 24h HH:MM format */
  startTime: string;
  /** End time in 24h HH:MM format (supports overnight windows like 22:00-06:00) */
  endTime: string;
  /** Optional IANA timezone override */
  timezone?: string;
}

export interface AgentVersionSnapshotFields {
  name: string;
  role: string;
  objective: string;
  prompt: string;
  promptEnabled?: boolean;
  enabled: boolean;
  handoffTriggers: string[];
  handoffTargetId?: string;
  isEntryAgent: boolean;
  mascotId?: string;
  mascotFaceSpec?: string;
  speechTone?: string;
  ttsVoice?: string;
  ttsSpeed?: number;
  speechStyleNote?: string;
  schedule?: AgentScheduleWindow;
}

export interface AgentVersionSnapshot {
  id: string;
  agentId: string;
  savedAt: string;
  summary: string;
  actor?: string;
  snapshot: AgentVersionSnapshotFields;
}

export type AgentEffectiveStatus = 'ativo' | 'pausado' | 'fora_do_horario';

export const MAX_VERSIONS_PER_AGENT = 15;

export const DEFAULT_AGENT_SCHEDULE: AgentScheduleWindow = {
  enabled: false,
  days: [1, 2, 3, 4, 5],
  startTime: '08:00',
  endTime: '18:00',
};

export const WEEKDAY_SHORT_PT: ReadonlyArray<{ day: number; label: string; full: string }> = [
  { day: 0, label: 'D', full: 'Domingo' },
  { day: 1, label: 'S', full: 'Segunda' },
  { day: 2, label: 'T', full: 'Terça' },
  { day: 3, label: 'Q', full: 'Quarta' },
  { day: 4, label: 'Q', full: 'Quinta' },
  { day: 5, label: 'S', full: 'Sexta' },
  { day: 6, label: 'S', full: 'Sábado' },
];

export function isValidTimeHHMM(value: string | undefined | null): boolean {
  if (!value) return false;
  const match = /^(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return false;
  const h = Number(match[1]);
  const m = Number(match[2]);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

function parseTimeToMinutes(value: string): number {
  const [hStr, mStr] = value.split(':');
  return Number(hStr) * 60 + Number(mStr);
}

export function normalizeScheduleWindow(
  raw: Partial<AgentScheduleWindow> | undefined | null,
): AgentScheduleWindow {
  const days = Array.isArray(raw?.days)
    ? Array.from(new Set(raw.days.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))).sort(
        (a, b) => a - b,
      )
    : [...DEFAULT_AGENT_SCHEDULE.days];
  const startTime = isValidTimeHHMM(raw?.startTime) ? raw!.startTime!.trim() : DEFAULT_AGENT_SCHEDULE.startTime;
  const endTime = isValidTimeHHMM(raw?.endTime) ? raw!.endTime!.trim() : DEFAULT_AGENT_SCHEDULE.endTime;
  const timezone =
    typeof raw?.timezone === 'string' && raw.timezone.trim().length > 0
      ? raw.timezone.trim()
      : undefined;
  return {
    enabled: Boolean(raw?.enabled),
    days: days.length > 0 ? days : [...DEFAULT_AGENT_SCHEDULE.days],
    startTime,
    endTime,
    ...(timezone ? { timezone } : {}),
  };
}

function getLocalWeekdayAndMinutes(
  now: Date,
  timezone: string,
): { day: number; minutes: number } {
  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = dtf.formatToParts(now);
    const wdStr = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
    const hourStr = parts.find((p) => p.type === 'hour')?.value ?? '00';
    const minStr = parts.find((p) => p.type === 'minute')?.value ?? '00';
    const map: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    const h = Number(hourStr) === 24 ? 0 : Number(hourStr);
    return {
      day: map[wdStr] ?? now.getDay(),
      minutes: h * 60 + Number(minStr),
    };
  } catch {
    return { day: now.getDay(), minutes: now.getHours() * 60 + now.getMinutes() };
  }
}

export function isWithinScheduleWindow(
  schedule: AgentScheduleWindow | undefined | null,
  now: Date = new Date(),
  fallbackTimezone = 'America/Sao_Paulo',
): boolean {
  if (!schedule || !schedule.enabled) return true;
  if (!Array.isArray(schedule.days) || schedule.days.length === 0) return false;
  if (!isValidTimeHHMM(schedule.startTime) || !isValidTimeHHMM(schedule.endTime)) return true;

  const tz = schedule.timezone || fallbackTimezone;
  const { day, minutes } = getLocalWeekdayAndMinutes(now, tz);
  const startMin = parseTimeToMinutes(schedule.startTime);
  const endMin = parseTimeToMinutes(schedule.endTime);

  if (startMin === endMin) {
    return schedule.days.includes(day);
  }
  if (startMin < endMin) {
    // Same-day window (e.g. 08:00 - 18:00)
    return schedule.days.includes(day) && minutes >= startMin && minutes < endMin;
  }
  // Overnight window (e.g. 22:00 - 06:00)
  const prevDay = (day + 6) % 7;
  if (minutes >= startMin) {
    return schedule.days.includes(day);
  }
  if (minutes < endMin) {
    return schedule.days.includes(prevDay);
  }
  return false;
}

export function getAgentEffectiveStatus(
  member: { enabled: boolean; schedule?: AgentScheduleWindow },
  now: Date = new Date(),
  fallbackTimezone = 'America/Sao_Paulo',
): AgentEffectiveStatus {
  if (!member.enabled) return 'pausado';
  if (member.schedule?.enabled && !isWithinScheduleWindow(member.schedule, now, fallbackTimezone)) {
    return 'fora_do_horario';
  }
  return 'ativo';
}

export function isAgentActiveBySchedule(
  member: { enabled: boolean; schedule?: AgentScheduleWindow },
  now: Date = new Date(),
  fallbackTimezone = 'America/Sao_Paulo',
): boolean {
  return getAgentEffectiveStatus(member, now, fallbackTimezone) === 'ativo';
}

export function formatScheduleSummaryPt(schedule: AgentScheduleWindow | undefined | null): string {
  if (!schedule || !schedule.enabled) return 'Sempre ativo (24/7)';
  const dayNames = WEEKDAY_SHORT_PT.filter((w) => schedule.days.includes(w.day)).map((w) =>
    w.full.slice(0, 3),
  );
  const daysText =
    schedule.days.length === 7
      ? 'Todos os dias'
      : schedule.days.length === 5 &&
          [1, 2, 3, 4, 5].every((d) => schedule.days.includes(d))
        ? 'Seg–Sex'
        : dayNames.join(', ');
  return `${daysText} · ${schedule.startTime}–${schedule.endTime}`;
}

export function cloneAgentSnapshotFields<
  T extends AgentVersionSnapshotFields,
>(member: T): AgentVersionSnapshotFields {
  return {
    name: member.name,
    role: member.role,
    objective: member.objective,
    prompt: member.prompt,
    promptEnabled: member.promptEnabled,
    enabled: member.enabled,
    handoffTriggers: [...(member.handoffTriggers ?? [])],
    handoffTargetId: member.handoffTargetId,
    isEntryAgent: member.isEntryAgent,
    mascotId: member.mascotId,
    mascotFaceSpec: member.mascotFaceSpec,
    speechTone: member.speechTone,
    ttsVoice: member.ttsVoice,
    ttsSpeed: member.ttsSpeed,
    speechStyleNote: member.speechStyleNote,
    schedule: member.schedule ? { ...member.schedule, days: [...member.schedule.days] } : undefined,
  };
}

export function describeAgentDiff(
  prev: AgentVersionSnapshotFields,
  next: AgentVersionSnapshotFields,
): string | null {
  const changes: string[] = [];
  if (prev.enabled !== next.enabled) changes.push(next.enabled ? 'ativado' : 'pausado');
  if (prev.name !== next.name) changes.push('nome');
  if (prev.role !== next.role) changes.push('cargo');
  if (prev.objective !== next.objective) changes.push('objetivo');
  if (prev.prompt !== next.prompt) changes.push('instrução');
  if ((prev.promptEnabled !== false) !== (next.promptEnabled !== false)) {
    changes.push(next.promptEnabled !== false ? 'instrução ativada' : 'instrução pausada');
  }
  if (prev.handoffTriggers.join('|') !== next.handoffTriggers.join('|')) changes.push('gatilhos');
  if (prev.handoffTargetId !== next.handoffTargetId) changes.push('roteamento');
  if (prev.isEntryAgent !== next.isEntryAgent) changes.push('agente principal');
  if (prev.mascotId !== next.mascotId || prev.mascotFaceSpec !== next.mascotFaceSpec) {
    changes.push('mascote');
  }
  if (
    prev.speechTone !== next.speechTone ||
    prev.ttsVoice !== next.ttsVoice ||
    prev.ttsSpeed !== next.ttsSpeed ||
    prev.speechStyleNote !== next.speechStyleNote
  ) {
    changes.push('tom e voz');
  }
  const prevSched = JSON.stringify(prev.schedule ?? null);
  const nextSched = JSON.stringify(next.schedule ?? null);
  if (prevSched !== nextSched) changes.push('agendamento');
  if (changes.length === 0) return null;
  return `Antes de alterar: ${changes.slice(0, 3).join(', ')}${changes.length > 3 ? ` (+${changes.length - 3})` : ''}`;
}

export function appendAgentVersionSnapshots<
  T extends AgentVersionSnapshotFields & { id: string },
>(
  existingVersions: readonly AgentVersionSnapshot[] | undefined,
  prevTeam: readonly T[],
  nextTeam: readonly T[],
  nowIso: string = new Date().toISOString(),
  actor?: string,
): AgentVersionSnapshot[] {
  const base = Array.isArray(existingVersions) ? [...existingVersions] : [];
  const nextById = new Map(nextTeam.map((m) => [m.id, m]));
  const added: AgentVersionSnapshot[] = [];

  for (const prevMember of prevTeam) {
    const nextMember = nextById.get(prevMember.id);
    if (!nextMember) continue;
    const summary = describeAgentDiff(prevMember, nextMember);
    if (!summary) continue;
    added.push({
      id: `ver-${prevMember.id}-${Date.parse(nowIso) || Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      agentId: prevMember.id,
      savedAt: nowIso,
      summary,
      ...(actor ? { actor } : {}),
      snapshot: cloneAgentSnapshotFields(prevMember),
    });
  }

  if (added.length === 0) return base;
  const combined = [...added, ...base];

  // Keep up to MAX_VERSIONS_PER_AGENT per agentId
  const countByAgent = new Map<string, number>();
  const trimmed: AgentVersionSnapshot[] = [];
  for (const item of combined) {
    const count = countByAgent.get(item.agentId) ?? 0;
    if (count >= MAX_VERSIONS_PER_AGENT) continue;
    countByAgent.set(item.agentId, count + 1);
    trimmed.push(item);
  }
  return trimmed;
}

export function getAgentVersionHistory(
  versions: readonly AgentVersionSnapshot[] | undefined,
  agentId: string,
): AgentVersionSnapshot[] {
  if (!Array.isArray(versions)) return [];
  return versions
    .filter((v) => v.agentId === agentId)
    .sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt));
}

export function restoreAgentFromSnapshot<
  T extends AgentVersionSnapshotFields & { id: string },
>(team: readonly T[], snapshot: AgentVersionSnapshot): T[] {
  return team.map((member) => {
    if (member.id !== snapshot.agentId) return member;
    return {
      ...member,
      ...cloneAgentSnapshotFields(snapshot.snapshot),
      id: member.id,
    };
  });
}
