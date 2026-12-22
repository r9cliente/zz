import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildDmChannelId,
  extractMentionsFromText,
  MAX_CHANNELS_PER_TENANT,
  MAX_MEMBERS_PER_TENANT,
  MAX_MESSAGES_PER_CHANNEL,
  sortTeamChannels,
  type TeamChatChannel,
  type TeamChatMember,
  type TeamChatMessage,
  type TenantTeamChatSnapshot,
} from '../shared/teamChat.js';

export type TeamChatStreamEvent =
  | { type: 'snapshot'; tenantId: string; snapshot: TenantTeamChatSnapshot }
  | { type: 'message_created'; tenantId: string; message: TeamChatMessage; channel: TeamChatChannel }
  | { type: 'message_deleted'; tenantId: string; channelId: string; messageId: string }
  | { type: 'channel_created'; tenantId: string; channel: TeamChatChannel }
  | { type: 'member_added'; tenantId: string; member: TeamChatMember }
  | { type: 'member_updated'; tenantId: string; member: TeamChatMember }
  | { type: 'member_removed'; tenantId: string; memberId: string }
  | { type: 'nudge'; tenantId: string; channelId: string; fromName: string; at: string }
  | { type: 'read_updated'; tenantId: string; channelId: string; readAt: string };

interface PersistedTenantChatBucket {
  channels: TeamChatChannel[];
  members: TeamChatMember[];
  messages: TeamChatMessage[];
  lastReadByChannel: Record<string, string>;
}

interface PersistedTeamChatFile {
  version: 1;
  tenants: Record<string, PersistedTenantChatBucket>;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const TEAM_CHAT_FILE = path.join(DATA_DIR, 'team-chat-state.json');

type TenantStreamListener = (event: TeamChatStreamEvent) => void;
const tenantListeners = new Map<string, Set<TenantStreamListener>>();

let memoryState: PersistedTeamChatFile | null = null;

function loadState(): PersistedTeamChatFile {
  if (memoryState) return memoryState;
  try {
    if (fs.existsSync(TEAM_CHAT_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(TEAM_CHAT_FILE, 'utf-8')) as PersistedTeamChatFile;
      if (parsed && parsed.tenants && typeof parsed.tenants === 'object') {
        memoryState = { version: 1, tenants: parsed.tenants };
        return memoryState;
      }
    }
  } catch {
    // start fresh on corrupt/missing file
  }
  memoryState = { version: 1, tenants: {} };
  return memoryState;
}

function persistState(): void {
  const state = loadState();
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(TEAM_CHAT_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch {
    // keep running in memory if disk is read-only
  }
}

function emitTenantEvent(tenantId: string, event: TeamChatStreamEvent): void {
  const listeners = tenantListeners.get(tenantId);
  if (!listeners || listeners.size === 0) return;
  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      // ignore disconnected listener
    }
  }
}

export function subscribeTenantTeamChat(
  tenantId: string,
  listener: TenantStreamListener,
): () => void {
  let set = tenantListeners.get(tenantId);
  if (!set) {
    set = new Set();
    tenantListeners.set(tenantId, set);
  }
  set.add(listener);
  return () => {
    const current = tenantListeners.get(tenantId);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) {
      tenantListeners.delete(tenantId);
    }
  };
}

function ensureTenantBucket(tenant: {
  id: string;
  companyName: string;
  ownerName: string;
  ownerEmail?: string;
}): PersistedTenantChatBucket {
  const state = loadState();
  const existing = state.tenants[tenant.id];
  const nowIso = new Date().toISOString();
  const ownerId = `owner-${tenant.id}`;

  if (existing) {
    let changed = false;
    if (!existing.members.some((m) => m.isOwner || m.id === ownerId)) {
      existing.members.unshift({
        id: ownerId,
        tenantId: tenant.id,
        name: tenant.ownerName || 'Gestor',
        role: 'Gestor',
        email: tenant.ownerEmail || undefined,
        isOwner: true,
        status: 'online',
        createdAt: nowIso,
      });
      changed = true;
    }
    if (!existing.channels.some((c) => c.kind === 'geral')) {
      existing.channels.unshift({
        id: `ch-${tenant.id}-geral`,
        tenantId: tenant.id,
        kind: 'geral',
        name: 'geral',
        topic: `Avisos e alinhamento interno da equipe ${tenant.companyName}`,
        memberIds: existing.members.map((m) => m.id),
        createdBy: ownerId,
        createdAt: nowIso,
      });
      changed = true;
    }
    if (!existing.lastReadByChannel || typeof existing.lastReadByChannel !== 'object') {
      existing.lastReadByChannel = {};
      changed = true;
    }
    if (changed) persistState();
    return existing;
  }

  const ownerMember: TeamChatMember = {
    id: ownerId,
    tenantId: tenant.id,
    name: tenant.ownerName || 'Gestor',
    role: 'Gestor',
    email: tenant.ownerEmail || undefined,
    isOwner: true,
    status: 'online',
    createdAt: nowIso,
  };

  const geralChannel: TeamChatChannel = {
    id: `ch-${tenant.id}-geral`,
    tenantId: tenant.id,
    kind: 'geral',
    name: 'geral',
    topic: `Avisos e alinhamento interno da equipe ${tenant.companyName}`,
    memberIds: [ownerMember.id],
    createdBy: ownerMember.id,
    createdAt: nowIso,
  };

  const comercialChannel: TeamChatChannel = {
    id: `ch-${tenant.id}-comercial`,
    tenantId: tenant.id,
    kind: 'canal',
    name: 'comercial',
    topic: 'Passagem de bastão, objeções e fechamento de leads',
    memberIds: [ownerMember.id],
    createdBy: ownerMember.id,
    createdAt: nowIso,
  };

  const bucket: PersistedTenantChatBucket = {
    channels: [geralChannel, comercialChannel],
    members: [ownerMember],
    messages: [],
    lastReadByChannel: {},
  };

  state.tenants[tenant.id] = bucket;
  persistState();
  return bucket;
}

export function getTenantTeamChatSnapshot(tenant: {
  id: string;
  companyName: string;
  ownerName: string;
  ownerEmail?: string;
}): TenantTeamChatSnapshot {
  const bucket = ensureTenantBucket(tenant);
  return {
    tenantId: tenant.id,
    companyName: tenant.companyName,
    channels: sortTeamChannels(bucket.channels).map((c) => ({
      ...c,
      memberIds: [...c.memberIds],
    })),
    members: bucket.members.map((m) => ({ ...m })),
    messages: bucket.messages.map((m) => ({
      ...m,
      mentions: m.mentions ? [...m.mentions] : undefined,
    })),
    lastReadByChannel: { ...bucket.lastReadByChannel },
  };
}

export function addTeamChatMember(
  tenant: { id: string; companyName: string; ownerName: string; ownerEmail?: string },
  input: { name: string; role: string; email?: string },
): { ok: true; member: TeamChatMember } | { ok: false; status: number; error: string } {
  const bucket = ensureTenantBucket(tenant);
  if (bucket.members.length >= MAX_MEMBERS_PER_TENANT) {
    return {
      ok: false,
      status: 400,
      error: `Limite de ${MAX_MEMBERS_PER_TENANT} colaboradores atingido neste tenant.`,
    };
  }
  const normalizedName = input.name.trim().toLowerCase();
  const duplicate = bucket.members.find(
    (m) =>
      m.name.trim().toLowerCase() === normalizedName ||
      (input.email && m.email?.toLowerCase() === input.email.toLowerCase()),
  );
  if (duplicate) {
    return {
      ok: false,
      status: 409,
      error: 'Já existe um colaborador cadastrado com esse nome ou e-mail neste tenant.',
    };
  }

  const member: TeamChatMember = {
    id: `m-${crypto.randomBytes(6).toString('hex')}`,
    tenantId: tenant.id,
    name: input.name.trim(),
    role: input.role.trim() || 'Atendente',
    email: input.email?.trim().toLowerCase() || undefined,
    status: 'online',
    createdAt: new Date().toISOString(),
  };

  bucket.members.push(member);
  for (const channel of bucket.channels) {
    if (channel.kind !== 'dm' && !channel.memberIds.includes(member.id)) {
      channel.memberIds.push(member.id);
    }
  }
  persistState();
  emitTenantEvent(tenant.id, { type: 'member_added', tenantId: tenant.id, member });
  return { ok: true, member };
}

export function removeTeamChatMember(
  tenant: { id: string; companyName: string; ownerName: string; ownerEmail?: string },
  memberId: string,
): { ok: true } | { ok: false; status: number; error: string } {
  const bucket = ensureTenantBucket(tenant);
  const idx = bucket.members.findIndex((m) => m.id === memberId);
  if (idx === -1) {
    return { ok: false, status: 404, error: 'Colaborador não encontrado neste tenant.' };
  }
  if (bucket.members[idx].isOwner) {
    return { ok: false, status: 400, error: 'Não é possível remover o responsável principal do tenant.' };
  }

  bucket.members.splice(idx, 1);
  for (const channel of bucket.channels) {
    channel.memberIds = channel.memberIds.filter((id) => id !== memberId);
  }
  persistState();
  emitTenantEvent(tenant.id, { type: 'member_removed', tenantId: tenant.id, memberId });
  return { ok: true };
}

export function createOrGetTeamChatChannel(
  tenant: { id: string; companyName: string; ownerName: string; ownerEmail?: string },
  input: {
    kind: 'canal' | 'dm';
    name: string;
    topic: string;
    actorMemberId: string;
    targetMemberId?: string;
  },
): { ok: true; channel: TeamChatChannel; created: boolean } | { ok: false; status: number; error: string } {
  const bucket = ensureTenantBucket(tenant);
  const actorExists = bucket.members.some((m) => m.id === input.actorMemberId);
  const resolvedActorId = actorExists ? input.actorMemberId : bucket.members[0].id;

  if (input.kind === 'dm') {
    const target = bucket.members.find((m) => m.id === input.targetMemberId);
    if (!target) {
      return { ok: false, status: 404, error: 'Colaborador selecionado não pertence a este tenant.' };
    }
    const dmId = buildDmChannelId(tenant.id, resolvedActorId, target.id);
    const existingDm = bucket.channels.find((c) => c.id === dmId);
    if (existingDm) {
      return { ok: true, channel: { ...existingDm, memberIds: [...existingDm.memberIds] }, created: false };
    }
    if (bucket.channels.length >= MAX_CHANNELS_PER_TENANT) {
      return {
        ok: false,
        status: 400,
        error: `Limite de ${MAX_CHANNELS_PER_TENANT} canais atingido neste tenant.`,
      };
    }
    const dmChannel: TeamChatChannel = {
      id: dmId,
      tenantId: tenant.id,
      kind: 'dm',
      name: target.name,
      topic: `Conversa direta com ${target.name}`,
      memberIds: Array.from(new Set([resolvedActorId, target.id])),
      createdBy: resolvedActorId,
      createdAt: new Date().toISOString(),
    };
    bucket.channels.push(dmChannel);
    persistState();
    emitTenantEvent(tenant.id, { type: 'channel_created', tenantId: tenant.id, channel: dmChannel });
    return { ok: true, channel: dmChannel, created: true };
  }

  const existing = bucket.channels.find((c) => c.kind !== 'dm' && c.name === input.name);
  if (existing) {
    return { ok: false, status: 409, error: `O canal #${input.name} já existe neste tenant.` };
  }
  if (bucket.channels.length >= MAX_CHANNELS_PER_TENANT) {
    return {
      ok: false,
      status: 400,
      error: `Limite de ${MAX_CHANNELS_PER_TENANT} canais atingido neste tenant.`,
    };
  }

  const channel: TeamChatChannel = {
    id: `ch-${crypto.randomBytes(6).toString('hex')}`,
    tenantId: tenant.id,
    kind: 'canal',
    name: input.name,
    topic: input.topic || `Canal interno #${input.name}`,
    memberIds: bucket.members.map((m) => m.id),
    createdBy: resolvedActorId,
    createdAt: new Date().toISOString(),
  };

  bucket.channels.push(channel);
  persistState();
  emitTenantEvent(tenant.id, { type: 'channel_created', tenantId: tenant.id, channel });
  return { ok: true, channel, created: true };
}

export function sendTeamChatMessage(
  tenant: { id: string; companyName: string; ownerName: string; ownerEmail?: string },
  channelId: string,
  input: {
    text: string;
    authorId: string;
    authorName: string;
    authorRole: string;
    linkedLeadId?: string;
    linkedLeadName?: string;
    clientMessageId?: string;
  },
):
  | { ok: true; message: TeamChatMessage; channel: TeamChatChannel; deduplicated: boolean }
  | { ok: false; status: number; error: string } {
  const bucket = ensureTenantBucket(tenant);
  const channel = bucket.channels.find((c) => c.id === channelId && c.tenantId === tenant.id);
  if (!channel) {
    return { ok: false, status: 404, error: 'Canal interno não encontrado neste tenant.' };
  }

  if (input.clientMessageId) {
    const existingMsg = bucket.messages.find(
      (m) => m.channelId === channelId && m.clientMessageId === input.clientMessageId,
    );
    if (existingMsg) {
      return { ok: true, message: existingMsg, channel, deduplicated: true };
    }
  }

  const member = bucket.members.find((m) => m.id === input.authorId);
  const createdAt = new Date().toISOString();
  const mentions = extractMentionsFromText(input.text, bucket.members);

  const message: TeamChatMessage = {
    id: `tmsg-${crypto.randomBytes(6).toString('hex')}`,
    tenantId: tenant.id,
    channelId: channel.id,
    authorId: member ? member.id : input.authorId || bucket.members[0].id,
    authorName: member ? member.name : input.authorName,
    authorRole: member ? member.role : input.authorRole,
    text: input.text,
    createdAt,
    linkedLeadId: input.linkedLeadId,
    linkedLeadName: input.linkedLeadName,
    mentions: mentions.length > 0 ? mentions : undefined,
    clientMessageId: input.clientMessageId,
  };

  bucket.messages.push(message);

  // Enforce bounded retention per channel
  const channelMsgs = bucket.messages.filter((m) => m.channelId === channel.id);
  if (channelMsgs.length > MAX_MESSAGES_PER_CHANNEL) {
    const toRemoveIds = new Set(
      channelMsgs
        .slice(0, channelMsgs.length - MAX_MESSAGES_PER_CHANNEL)
        .map((m) => m.id),
    );
    bucket.messages = bucket.messages.filter((m) => !toRemoveIds.has(m.id));
  }

  channel.lastMessageAt = createdAt;
  channel.lastMessagePreview = input.text.slice(0, 90);
  bucket.lastReadByChannel[channel.id] = createdAt;

  persistState();
  emitTenantEvent(tenant.id, {
    type: 'message_created',
    tenantId: tenant.id,
    message,
    channel: { ...channel, memberIds: [...channel.memberIds] },
  });

  return { ok: true, message, channel, deduplicated: false };
}

export function deleteTeamChatMessage(
  tenant: { id: string; companyName: string; ownerName: string; ownerEmail?: string },
  channelId: string,
  messageId: string,
): { ok: true } | { ok: false; status: number; error: string } {
  const bucket = ensureTenantBucket(tenant);
  const idx = bucket.messages.findIndex(
    (m) => m.id === messageId && m.channelId === channelId && m.tenantId === tenant.id,
  );
  if (idx === -1) {
    return { ok: false, status: 404, error: 'Mensagem interna não encontrada.' };
  }
  bucket.messages.splice(idx, 1);

  const channel = bucket.channels.find((c) => c.id === channelId);
  if (channel) {
    const remaining = bucket.messages.filter((m) => m.channelId === channelId);
    const last = remaining[remaining.length - 1];
    channel.lastMessageAt = last?.createdAt;
    channel.lastMessagePreview = last?.text.slice(0, 90);
  }

  persistState();
  emitTenantEvent(tenant.id, {
    type: 'message_deleted',
    tenantId: tenant.id,
    channelId,
    messageId,
  });
  return { ok: true };
}

export function updateTeamChatMemberStatus(
  tenant: { id: string; companyName: string; ownerName: string; ownerEmail?: string },
  memberId: string,
  input: { status: TeamChatMember['status']; statusText: string },
): { ok: true; member: TeamChatMember } | { ok: false; status: number; error: string } {
  const bucket = ensureTenantBucket(tenant);
  const member =
    bucket.members.find((m) => m.id === memberId) ??
    bucket.members.find((m) => m.isOwner) ??
    bucket.members[0];
  if (!member) {
    return { ok: false, status: 404, error: 'Colaborador não encontrado neste tenant.' };
  }
  member.status = input.status;
  member.statusText = input.statusText;
  persistState();
  emitTenantEvent(tenant.id, { type: 'member_updated', tenantId: tenant.id, member: { ...member } });
  return { ok: true, member: { ...member } };
}

export function emitTeamChatNudge(
  tenant: { id: string; companyName: string; ownerName: string; ownerEmail?: string },
  channelId: string,
  fromName: string,
): { ok: true; at: string } | { ok: false; status: number; error: string } {
  const bucket = ensureTenantBucket(tenant);
  const exists = bucket.channels.some((c) => c.id === channelId && c.tenantId === tenant.id);
  if (!exists) {
    return { ok: false, status: 404, error: 'Canal interno não encontrado.' };
  }
  const at = new Date().toISOString();
  emitTenantEvent(tenant.id, {
    type: 'nudge',
    tenantId: tenant.id,
    channelId,
    fromName: fromName.trim().slice(0, 60) || 'Equipe',
    at,
  });
  return { ok: true, at };
}

export function markTeamChatChannelRead(
  tenant: { id: string; companyName: string; ownerName: string; ownerEmail?: string },
  channelId: string,
): { ok: true; readAt: string } | { ok: false; status: number; error: string } {
  const bucket = ensureTenantBucket(tenant);
  const exists = bucket.channels.some((c) => c.id === channelId && c.tenantId === tenant.id);
  if (!exists) {
    return { ok: false, status: 404, error: 'Canal interno não encontrado.' };
  }
  const readAt = new Date().toISOString();
  bucket.lastReadByChannel[channelId] = readAt;
  persistState();
  emitTenantEvent(tenant.id, { type: 'read_updated', tenantId: tenant.id, channelId, readAt });
  return { ok: true, readAt };
}
