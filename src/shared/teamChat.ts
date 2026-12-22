export type TeamChatChannelKind = 'geral' | 'canal' | 'dm';
export type TeamChatMemberStatus = 'online' | 'ausente' | 'ocupado' | 'offline';

export const TEAM_MEMBER_STATUS_LABELS: Record<TeamChatMemberStatus, string> = {
  online: 'Disponível',
  ausente: 'Ausente',
  ocupado: 'Ocupado',
  offline: 'Invisível',
};

export const TEAM_MEMBER_STATUS_COLORS: Record<TeamChatMemberStatus, string> = {
  online: 'bg-emerald-500',
  ausente: 'bg-amber-400',
  ocupado: 'bg-rose-500',
  offline: 'bg-slate-400',
};

export const MAX_MEMBER_STATUS_TEXT_LEN = 80;

export interface TeamChatMember {
  id: string;
  tenantId: string;
  name: string;
  role: string;
  email?: string;
  isOwner?: boolean;
  status: TeamChatMemberStatus;
  statusText?: string;
  createdAt: string;
}

export interface TeamChatChannel {
  id: string;
  tenantId: string;
  kind: TeamChatChannelKind;
  name: string;
  topic: string;
  memberIds: string[];
  createdBy: string;
  createdAt: string;
  lastMessageAt?: string;
  lastMessagePreview?: string;
}

export interface TeamChatMessage {
  id: string;
  tenantId: string;
  channelId: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  text: string;
  createdAt: string;
  linkedLeadId?: string;
  linkedLeadName?: string;
  mentions?: string[];
  clientMessageId?: string;
}

export interface TenantTeamChatSnapshot {
  tenantId: string;
  companyName: string;
  channels: TeamChatChannel[];
  members: TeamChatMember[];
  messages: TeamChatMessage[];
  lastReadByChannel: Record<string, string>;
}

export const MAX_TEAM_MESSAGE_LEN = 2000;
export const MAX_CHANNEL_NAME_LEN = 40;
export const MAX_CHANNEL_TOPIC_LEN = 140;
export const MAX_MEMBER_NAME_LEN = 60;
export const MAX_MEMBER_ROLE_LEN = 40;
export const MAX_MESSAGES_PER_CHANNEL = 300;
export const MAX_CHANNELS_PER_TENANT = 40;
export const MAX_MEMBERS_PER_TENANT = 100;

export function stripTeamChatControlChars(raw: string): string {
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
}

export function normalizeChannelSlug(raw: string): string {
  return stripTeamChatControlChars(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-_]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_CHANNEL_NAME_LEN);
}

export function buildDmChannelId(tenantId: string, memberA: string, memberB: string): string {
  const safeA = memberA.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const safeB = memberB.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const pair = [safeA, safeB].sort();
  const safeTenant = tenantId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24);
  return `dm-${safeTenant}-${pair[0]}-${pair[1]}`;
}

export function validateCreateTeamChannelInput(input: {
  name?: unknown;
  topic?: unknown;
  kind?: unknown;
  targetMemberId?: unknown;
}):
  | {
      ok: true;
      value: {
        kind: 'canal' | 'dm';
        name: string;
        topic: string;
        targetMemberId?: string;
      };
    }
  | { ok: false; error: string } {
  const kind = input.kind === 'dm' ? 'dm' : 'canal';
  if (kind === 'dm') {
    const targetMemberId =
      typeof input.targetMemberId === 'string' ? input.targetMemberId.trim() : '';
    if (!targetMemberId) {
      return { ok: false, error: 'Selecione um colaborador para iniciar a conversa direta.' };
    }
    return {
      ok: true,
      value: {
        kind: 'dm',
        name: 'Conversa direta',
        topic: 'Mensagem privada entre colaboradores',
        targetMemberId,
      },
    };
  }

  const rawName = typeof input.name === 'string' ? input.name : '';
  const slug = normalizeChannelSlug(rawName);
  if (slug.length < 2) {
    return {
      ok: false,
      error: 'Informe um nome de canal válido (mínimo 2 caracteres).',
    };
  }
  const rawTopic = typeof input.topic === 'string' ? stripTeamChatControlChars(input.topic).trim() : '';
  return {
    ok: true,
    value: {
      kind: 'canal',
      name: slug,
      topic: rawTopic.slice(0, MAX_CHANNEL_TOPIC_LEN),
    },
  };
}

export function validateSendTeamMessageInput(input: {
  text?: unknown;
  authorId?: unknown;
  authorName?: unknown;
  authorRole?: unknown;
  linkedLeadId?: unknown;
  clientMessageId?: unknown;
}):
  | {
      ok: true;
      value: {
        text: string;
        authorId: string;
        authorName: string;
        authorRole: string;
        linkedLeadId?: string;
        clientMessageId?: string;
      };
    }
  | { ok: false; error: string } {
  const rawText = typeof input.text === 'string' ? stripTeamChatControlChars(input.text).trim() : '';
  if (!rawText) {
    return { ok: false, error: 'Digite uma mensagem antes de enviar para a equipe.' };
  }
  if (rawText.length > MAX_TEAM_MESSAGE_LEN) {
    return {
      ok: false,
      error: `A mensagem excede o limite de ${MAX_TEAM_MESSAGE_LEN} caracteres.`,
    };
  }

  const rawAuthorId =
    typeof input.authorId === 'string' ? stripTeamChatControlChars(input.authorId).trim() : '';
  const rawAuthorName =
    typeof input.authorName === 'string' ? stripTeamChatControlChars(input.authorName).trim() : '';
  const rawAuthorRole =
    typeof input.authorRole === 'string' ? stripTeamChatControlChars(input.authorRole).trim() : '';

  const linkedLeadId =
    typeof input.linkedLeadId === 'string' && input.linkedLeadId.trim()
      ? input.linkedLeadId.trim().slice(0, 80)
      : undefined;
  const clientMessageId =
    typeof input.clientMessageId === 'string' && input.clientMessageId.trim()
      ? input.clientMessageId.trim().slice(0, 80)
      : undefined;

  return {
    ok: true,
    value: {
      text: rawText,
      authorId: rawAuthorId.slice(0, 80) || 'owner',
      authorName: rawAuthorName.slice(0, MAX_MEMBER_NAME_LEN) || 'Equipe',
      authorRole: rawAuthorRole.slice(0, MAX_MEMBER_ROLE_LEN) || 'Colaborador',
      linkedLeadId,
      clientMessageId,
    },
  };
}

export function validateAddTeamMemberInput(input: {
  name?: unknown;
  role?: unknown;
  email?: unknown;
}):
  | {
      ok: true;
      value: {
        name: string;
        role: string;
        email?: string;
      };
    }
  | { ok: false; error: string } {
  const name = typeof input.name === 'string' ? stripTeamChatControlChars(input.name).trim() : '';
  if (name.length < 2) {
    return { ok: false, error: 'Informe o nome do colaborador (mínimo 2 caracteres).' };
  }
  const role =
    typeof input.role === 'string' && input.role.trim()
      ? stripTeamChatControlChars(input.role).trim().slice(0, MAX_MEMBER_ROLE_LEN)
      : 'Atendente';
  const rawEmail =
    typeof input.email === 'string' ? stripTeamChatControlChars(input.email).trim().toLowerCase() : '';
  if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
    return { ok: false, error: 'Informe um e-mail válido para o colaborador ou deixe em branco.' };
  }

  return {
    ok: true,
    value: {
      name: name.slice(0, MAX_MEMBER_NAME_LEN),
      role,
      email: rawEmail || undefined,
    },
  };
}

export function extractMentionsFromText(text: string, members: TeamChatMember[]): string[] {
  if (!text.includes('@')) return [];
  const lower = text.toLowerCase();
  const matched = new Set<string>();
  for (const member of members) {
    const firstToken = member.name.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
    const fullLower = member.name.trim().toLowerCase();
    if (
      (fullLower && lower.includes(`@${fullLower}`)) ||
      (firstToken.length >= 2 && new RegExp(`@${escapeRegex(firstToken)}\\b`, 'i').test(text))
    ) {
      matched.add(member.name);
    }
  }
  return Array.from(matched);
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function sortTeamChannels(channels: TeamChatChannel[]): TeamChatChannel[] {
  const rank = (kind: TeamChatChannelKind): number => {
    if (kind === 'geral') return 0;
    if (kind === 'canal') return 1;
    return 2;
  };
  return [...channels].sort((a, b) => {
    const rDiff = rank(a.kind) - rank(b.kind);
    if (rDiff !== 0) return rDiff;
    if (a.kind === 'dm') {
      const tA = a.lastMessageAt ? Date.parse(a.lastMessageAt) : 0;
      const tB = b.lastMessageAt ? Date.parse(b.lastMessageAt) : 0;
      if (tA !== tB) return tB - tA;
    }
    return a.name.localeCompare(b.name, 'pt-BR');
  });
}

export function resolveChannelDisplayName(
  channel: TeamChatChannel,
  members: TeamChatMember[],
  currentMemberId?: string,
): string {
  if (channel.kind !== 'dm') return channel.name;
  const otherId = channel.memberIds.find((id) => id !== currentMemberId) ?? channel.memberIds[0];
  const other = members.find((m) => m.id === otherId);
  return other ? other.name : channel.name;
}

export function computeChannelUnreadCount(
  messages: TeamChatMessage[],
  channelId: string,
  lastReadIso: string | undefined,
  currentMemberId: string,
): number {
  const readMs = lastReadIso ? Date.parse(lastReadIso) : 0;
  let count = 0;
  for (const msg of messages) {
    if (msg.channelId !== channelId) continue;
    if (msg.authorId === currentMemberId) continue;
    const msgMs = Date.parse(msg.createdAt);
    if (Number.isFinite(msgMs) && msgMs > (Number.isFinite(readMs) ? readMs : 0)) {
      count += 1;
    }
  }
  return count;
}

export function filterTeamChatMessages(
  messages: TeamChatMessage[],
  channelId: string,
  search: string,
): TeamChatMessage[] {
  const q = search.trim().toLowerCase();
  return messages.filter((msg) => {
    if (msg.channelId !== channelId) return false;
    if (!q) return true;
    return (
      msg.text.toLowerCase().includes(q) ||
      msg.authorName.toLowerCase().includes(q) ||
      (msg.linkedLeadName?.toLowerCase().includes(q) ?? false)
    );
  });
}

export function formatTeamChatClock(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function isValidLeadActivityTimestamp(iso: string): boolean {
  const ms = Date.parse(iso);
  return Number.isFinite(ms);
}

export function validateMemberStatusInput(input: {
  status?: unknown;
  statusText?: unknown;
}):
  | { ok: true; value: { status: TeamChatMemberStatus; statusText: string } }
  | { ok: false; error: string } {
  const valid: TeamChatMemberStatus[] = ['online', 'ausente', 'ocupado', 'offline'];
  const statusRaw = typeof input.status === 'string' ? input.status.trim() : '';
  if (!valid.includes(statusRaw as TeamChatMemberStatus)) {
    return { ok: false, error: 'Status de presença inválido.' };
  }
  const statusText =
    typeof input.statusText === 'string'
      ? stripTeamChatControlChars(input.statusText).trim().slice(0, MAX_MEMBER_STATUS_TEXT_LEN)
      : '';
  return {
    ok: true,
    value: {
      status: statusRaw as TeamChatMemberStatus,
      statusText,
    },
  };
}

export function formatLeadActivityTime(iso: string): string {
  if (!isValidLeadActivityTimestamp(iso)) return iso;
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm} ${hh}:${min}`;
}
