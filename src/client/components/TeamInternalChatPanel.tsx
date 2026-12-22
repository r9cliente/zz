import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  AtSign,
  Hash,
  MessageSquare,
  Plus,
  Search,
  Send,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { Lead } from '../../shared/consortium';
import { getLeadAvatarToneIndex, getLeadInitials } from '../../shared/inbox';
import {
  computeChannelUnreadCount,
  filterTeamChatMessages,
  formatTeamChatClock,
  resolveChannelDisplayName,
  sortTeamChannels,
  type TeamChatChannel,
  type TeamChatMember,
  type TeamChatMessage,
  type TenantTeamChatSnapshot,
} from '../../shared/teamChat';
import {
  addTeamChatMemberApi,
  createOrGetTeamChatChannelApi,
  deleteTeamChatMessageApi,
  markTeamChatChannelReadApi,
  removeTeamChatMemberApi,
  sendTeamChatMessageApi,
} from '../api';

interface TeamInternalChatPanelProps {
  tenantId: string;
  companyName: string;
  operatorName: string;
  leads: Lead[];
  initialLinkedLeadId?: string | null;
  onConsumeInitialLead?: () => void;
  onOpenLeadChat?: (leadId: string) => void;
}

const AVATAR_TONES = [
  'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300',
  'bg-sky-100 text-sky-800 dark:bg-sky-950/80 dark:text-sky-300',
  'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
  'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300',
  'bg-teal-100 text-teal-800 dark:bg-teal-950/80 dark:text-teal-300',
  'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300',
] as const;

type TeamStreamPayload =
  | { type: 'snapshot'; tenantId: string; snapshot: TenantTeamChatSnapshot }
  | { type: 'message_created'; tenantId: string; message: TeamChatMessage; channel: TeamChatChannel }
  | { type: 'message_deleted'; tenantId: string; channelId: string; messageId: string }
  | { type: 'channel_created'; tenantId: string; channel: TeamChatChannel }
  | { type: 'member_added'; tenantId: string; member: TeamChatMember }
  | { type: 'member_removed'; tenantId: string; memberId: string }
  | { type: 'read_updated'; tenantId: string; channelId: string; readAt: string };

export function TeamInternalChatPanel({
  tenantId,
  companyName,
  operatorName,
  leads,
  initialLinkedLeadId,
  onConsumeInitialLead,
  onOpenLeadChat,
}: TeamInternalChatPanelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(1100);
  const [mobilePane, setMobilePane] = useState<'canais' | 'mensagens' | 'equipe'>('mensagens');
  const [membersDrawerOpen, setMembersDrawerOpen] = useState(true);

  const [snapshot, setSnapshot] = useState<TenantTeamChatSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedChannelId, setSelectedChannelId] = useState<string>('');
  const [searchText, setSearchText] = useState('');
  const [draft, setDraft] = useState('');
  const [linkedLeadId, setLinkedLeadId] = useState('');
  const [sending, setSending] = useState(false);

  // Inline creation forms
  const [showNewChannel, setShowNewChannel] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelTopic, setNewChannelTopic] = useState('');
  const [creatingChannel, setCreatingChannel] = useState(false);

  const [showNewMember, setShowNewMember] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberRole, setNewMemberRole] = useState('Atendente');
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [addingMember, setAddingMember] = useState(false);

  const [confirmRemoveMemberId, setConfirmRemoveMemberId] = useState<string | null>(null);
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState<string | null>(null);

  const messagesBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width;
      if (typeof w === 'number' && w > 0) setContainerWidth(w);
    });
    obs.observe(el);
    setContainerWidth(el.getBoundingClientRect().width || 1100);
    return () => obs.disconnect();
  }, []);

  // Pre-attach lead when arriving from WhatsApp thread "Chamar equipe"
  useEffect(() => {
    if (!initialLinkedLeadId) return;
    setLinkedLeadId(initialLinkedLeadId);
    const geral = snapshot?.channels.find((c) => c.kind === 'geral');
    if (geral) setSelectedChannelId(geral.id);
    setMobilePane('mensagens');
    onConsumeInitialLead?.();
  }, [initialLinkedLeadId, snapshot?.channels, onConsumeInitialLead]);

  // Real-time SSE room strictly scoped to the active tenant
  useEffect(() => {
    setSnapshot(null);
    setLoading(true);
    setError(null);
    const source = new EventSource('/api/team-chat/stream');

    source.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data) as TeamStreamPayload;
        if (data.tenantId !== tenantId) return;

        if (data.type === 'snapshot') {
          setSnapshot(data.snapshot);
          setLoading(false);
          setSelectedChannelId((curr) => {
            if (curr && data.snapshot.channels.some((c) => c.id === curr)) return curr;
            return data.snapshot.channels[0]?.id ?? '';
          });
          return;
        }

        setSnapshot((prev) => {
          if (!prev || prev.tenantId !== tenantId) return prev;
          if (data.type === 'message_created') {
            const exists = prev.messages.some((m) => m.id === data.message.id);
            const nextMsgs = exists ? prev.messages : [...prev.messages, data.message];
            const nextChannels = sortTeamChannels(
              prev.channels.map((c) => (c.id === data.channel.id ? data.channel : c)),
            );
            return { ...prev, messages: nextMsgs, channels: nextChannels };
          }
          if (data.type === 'message_deleted') {
            return {
              ...prev,
              messages: prev.messages.filter((m) => m.id !== data.messageId),
            };
          }
          if (data.type === 'channel_created') {
            if (prev.channels.some((c) => c.id === data.channel.id)) return prev;
            return { ...prev, channels: sortTeamChannels([...prev.channels, data.channel]) };
          }
          if (data.type === 'member_added') {
            if (prev.members.some((m) => m.id === data.member.id)) return prev;
            return { ...prev, members: [...prev.members, data.member] };
          }
          if (data.type === 'member_removed') {
            return {
              ...prev,
              members: prev.members.filter((m) => m.id !== data.memberId),
            };
          }
          if (data.type === 'read_updated') {
            return {
              ...prev,
              lastReadByChannel: {
                ...prev.lastReadByChannel,
                [data.channelId]: data.readAt,
              },
            };
          }
          return prev;
        });
      } catch {
        // ignore malformed event frames
      }
    };

    source.onerror = () => {
      setError('Conexão em tempo real do chat interno oscilou. Tentando reconectar...');
      setLoading(false);
    };

    return () => {
      source.close();
    };
  }, [tenantId]);

  const currentMember = useMemo(() => {
    const members = snapshot?.members ?? [];
    const byName = members.find(
      (m) => m.name.trim().toLowerCase() === operatorName.trim().toLowerCase(),
    );
    return byName ?? members.find((m) => m.isOwner) ?? members[0] ?? null;
  }, [snapshot?.members, operatorName]);

  const activeChannel = useMemo(
    () =>
      snapshot?.channels.find((c) => c.id === selectedChannelId) ??
      snapshot?.channels[0] ??
      null,
    [snapshot?.channels, selectedChannelId],
  );

  const visibleMessages = useMemo(() => {
    if (!snapshot || !activeChannel) return [];
    return filterTeamChatMessages(snapshot.messages, activeChannel.id, searchText);
  }, [snapshot, activeChannel, searchText]);

  useEffect(() => {
    const box = messagesBoxRef.current;
    if (!box) return;
    box.scrollTop = box.scrollHeight;
  }, [visibleMessages.length, activeChannel?.id]);

  // Mark active channel read when opened
  useEffect(() => {
    if (!activeChannel) return;
    void markTeamChatChannelReadApi(activeChannel.id).catch(() => {
      // ignore transient mark-read failure
    });
  }, [activeChannel?.id]);

  const isWide3Col = containerWidth >= 980;
  const isMedium2Col = containerWidth >= 660 && containerWidth < 980;
  const isCompact = containerWidth < 660;

  const groupChannels = useMemo(
    () => (snapshot?.channels ?? []).filter((c) => c.kind !== 'dm'),
    [snapshot?.channels],
  );
  const dmChannels = useMemo(
    () => (snapshot?.channels ?? []).filter((c) => c.kind === 'dm'),
    [snapshot?.channels],
  );

  const handleCreateChannel = async (e: FormEvent) => {
    e.preventDefault();
    if (!newChannelName.trim()) {
      setError('Digite o nome do canal interno.');
      return;
    }
    setCreatingChannel(true);
    setError(null);
    try {
      const res = await createOrGetTeamChatChannelApi({
        kind: 'canal',
        name: newChannelName.trim(),
        topic: newChannelTopic.trim(),
        actorMemberId: currentMember?.id,
      });
      setNewChannelName('');
      setNewChannelTopic('');
      setShowNewChannel(false);
      setSelectedChannelId(res.channel.id);
      setMobilePane('mensagens');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar canal.');
    } finally {
      setCreatingChannel(false);
    }
  };

  const handleStartDm = async (member: TeamChatMember) => {
    if (!currentMember || member.id === currentMember.id) return;
    setError(null);
    try {
      const res = await createOrGetTeamChatChannelApi({
        kind: 'dm',
        actorMemberId: currentMember.id,
        targetMemberId: member.id,
      });
      setSelectedChannelId(res.channel.id);
      setMobilePane('mensagens');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao abrir conversa direta.');
    }
  };

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault();
    if (newMemberName.trim().length < 2) {
      setError('Informe o nome do colaborador (mínimo 2 caracteres).');
      return;
    }
    setAddingMember(true);
    setError(null);
    try {
      await addTeamChatMemberApi({
        name: newMemberName.trim(),
        role: newMemberRole.trim() || 'Atendente',
        email: newMemberEmail.trim() || undefined,
      });
      setNewMemberName('');
      setNewMemberEmail('');
      setNewMemberRole('Atendente');
      setShowNewMember(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao adicionar colaborador.');
    } finally {
      setAddingMember(false);
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    setError(null);
    try {
      await removeTeamChatMemberApi(memberId);
      setConfirmRemoveMemberId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao remover colaborador.');
    }
  };

  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeChannel || !draft.trim()) return;
    setSending(true);
    setError(null);
    const clientMessageId = `cid-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      await sendTeamChatMessageApi(activeChannel.id, {
        text: draft.trim(),
        authorId: currentMember?.id,
        authorName: currentMember?.name ?? operatorName,
        authorRole: currentMember?.role ?? 'Colaborador',
        linkedLeadId: linkedLeadId || undefined,
        clientMessageId,
      });
      setDraft('');
      setLinkedLeadId('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar mensagem.');
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    if (!activeChannel) return;
    setError(null);
    try {
      await deleteTeamChatMessageApi(activeChannel.id, msgId);
      setConfirmDeleteMsgId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir mensagem.');
    }
  };

  const gridColsClass = isWide3Col
    ? membersDrawerOpen
      ? 'grid-cols-[248px_minmax(0,1fr)_248px]'
      : 'grid-cols-[248px_minmax(0,1fr)]'
    : isMedium2Col
      ? 'grid-cols-[232px_minmax(0,1fr)]'
      : 'flex flex-col';

  const channelsPaneVisible = !isCompact || mobilePane === 'canais';
  const messagesPaneVisible = !isCompact || mobilePane === 'mensagens';
  const membersPaneVisible = isWide3Col ? membersDrawerOpen : isCompact && mobilePane === 'equipe';

  return (
    <div ref={containerRef} className="space-y-2">
      {isCompact && (
        <div
          role="tablist"
          aria-label="Navegação do chat interno"
          className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
        >
          {(
            [
              { id: 'canais', label: `Canais (${snapshot?.channels.length ?? 0})` },
              { id: 'mensagens', label: 'Chat' },
              { id: 'equipe', label: `Equipe (${snapshot?.members.length ?? 0})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={mobilePane === tab.id}
              onClick={() => setMobilePane(tab.id)}
              className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                mobilePane === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      <div
        className={`relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden ${
          isCompact ? 'flex flex-col' : `grid ${gridColsClass}`
        } h-[calc(100vh-172px)] min-h-[540px] max-h-[820px]`}
      >
        {/* LEFT: TENANT CHANNELS & DIRECT MESSAGES */}
        {channelsPaneVisible && (
          <aside
            aria-label="Canais internos do tenant"
            className={`flex flex-col min-w-0 min-h-0 overflow-hidden bg-slate-50/60 dark:bg-slate-950/50 ${
              isCompact ? 'flex-1' : 'border-r border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 shrink-0 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {companyName}
                </h2>
                <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 shrink-0">
                  Interno
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Chat exclusivo dos colaboradores deste tenant
              </p>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-4">
              {/* Public/Team Channels */}
              <div className="space-y-1">
                <div className="px-2 flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Canais
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowNewChannel((v) => !v)}
                    title="Novo canal interno"
                    aria-label="Novo canal interno"
                    className="p-0.5 text-slate-500 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {showNewChannel && (
                  <form
                    onSubmit={(e) => void handleCreateChannel(e)}
                    className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-1.5"
                  >
                    <input
                      type="text"
                      value={newChannelName}
                      onChange={(e) => setNewChannelName(e.target.value)}
                      placeholder="Ex: pos-venda"
                      className="w-full px-2 py-1 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="text"
                      value={newChannelTopic}
                      onChange={(e) => setNewChannelTopic(e.target.value)}
                      placeholder="Objetivo (opcional)"
                      className="w-full px-2 py-1 text-[11px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                    />
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => setShowNewChannel(false)}
                        className="px-2 py-1 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={creatingChannel}
                        className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-700 text-white rounded hover:bg-emerald-800 cursor-pointer disabled:opacity-60"
                      >
                        {creatingChannel ? 'Criando...' : 'Criar'}
                      </button>
                    </div>
                  </form>
                )}

                {groupChannels.map((ch) => {
                  const active = ch.id === activeChannel?.id;
                  const unread = snapshot
                    ? computeChannelUnreadCount(
                        snapshot.messages,
                        ch.id,
                        snapshot.lastReadByChannel[ch.id],
                        currentMember?.id ?? '',
                      )
                    : 0;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        setSelectedChannelId(ch.id);
                        setMobilePane('mensagens');
                      }}
                      className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-xs font-medium cursor-pointer transition-colors ${
                        active
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <Hash className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{ch.name}</span>
                      </span>
                      {unread > 0 && (
                        <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded-full bg-emerald-700 text-white shrink-0">
                          {unread}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Direct Messages */}
              <div className="space-y-1">
                <div className="px-2 flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Mensagens diretas
                  </span>
                </div>
                {dmChannels.length === 0 ? (
                  <p className="px-2 text-[11px] text-slate-400 dark:text-slate-500">
                    Clique em um colaborador para iniciar DM.
                  </p>
                ) : (
                  dmChannels.map((ch) => {
                    const active = ch.id === activeChannel?.id;
                    const displayName = resolveChannelDisplayName(
                      ch,
                      snapshot?.members ?? [],
                      currentMember?.id,
                    );
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          setSelectedChannelId(ch.id);
                          setMobilePane('mensagens');
                        }}
                        className={`w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 text-xs font-medium cursor-pointer transition-colors ${
                          active
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-full text-[9px] font-bold flex items-center justify-center shrink-0 ${
                            AVATAR_TONES[getLeadAvatarToneIndex(displayName)]
                          }`}
                        >
                          {getLeadInitials(displayName)}
                        </span>
                        <span className="truncate">{displayName}</span>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Quick Collaborator List for DMs */}
              <div className="space-y-1 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                <div className="px-2 flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Colaboradores ({snapshot?.members.length ?? 0})
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowNewMember((v) => !v)}
                    title="Adicionar colaborador ao tenant"
                    aria-label="Adicionar colaborador"
                    className="p-0.5 text-slate-500 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {showNewMember && (
                  <form
                    onSubmit={(e) => void handleAddMember(e)}
                    className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-1.5"
                  >
                    <input
                      type="text"
                      value={newMemberName}
                      onChange={(e) => setNewMemberName(e.target.value)}
                      placeholder="Nome do colaborador"
                      className="w-full px-2 py-1 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="text"
                      value={newMemberRole}
                      onChange={(e) => setNewMemberRole(e.target.value)}
                      placeholder="Cargo (ex: Vendas)"
                      className="w-full px-2 py-1 text-[11px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="email"
                      value={newMemberEmail}
                      onChange={(e) => setNewMemberEmail(e.target.value)}
                      placeholder="E-mail (opcional)"
                      className="w-full px-2 py-1 text-[11px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                    />
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => setShowNewMember(false)}
                        className="px-2 py-1 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={addingMember}
                        className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-700 text-white rounded hover:bg-emerald-800 cursor-pointer disabled:opacity-60"
                      >
                        {addingMember ? 'Salvando...' : 'Adicionar'}
                      </button>
                    </div>
                  </form>
                )}

                {(snapshot?.members ?? []).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      if (m.id !== currentMember?.id) void handleStartDm(m);
                    }}
                    className="w-full px-2 py-1.5 rounded-lg flex items-center gap-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800/70 cursor-pointer"
                  >
                    <span className="relative shrink-0">
                      <span
                        className={`w-6 h-6 rounded-full text-[10px] font-semibold flex items-center justify-center ${
                          AVATAR_TONES[getLeadAvatarToneIndex(m.name)]
                        }`}
                      >
                        {getLeadInitials(m.name)}
                      </span>
                      <span
                        aria-hidden="true"
                        className="w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-950 absolute -right-0.5 -bottom-0.5"
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {m.name} {m.id === currentMember?.id ? '(você)' : ''}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {m.role}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </aside>
        )}

        {/* CENTER: TEAM MESSAGE STREAM */}
        {messagesPaneVisible && (
          <section className="flex flex-col min-w-0 min-h-0 flex-1 overflow-hidden">
            <header className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 bg-white dark:bg-slate-900">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {isCompact && (
                  <button
                    type="button"
                    onClick={() => setMobilePane('canais')}
                    aria-label="Voltar para canais"
                    className="p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                )}
                {activeChannel?.kind === 'dm' ? (
                  <MessageSquare className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                ) : (
                  <Hash className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {activeChannel
                      ? resolveChannelDisplayName(
                          activeChannel,
                          snapshot?.members ?? [],
                          currentMember?.id,
                        )
                      : 'Chat Interno'}
                  </h3>
                  {activeChannel?.topic && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {activeChannel.topic}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <div className="relative hidden sm:block">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Buscar..."
                    aria-label="Buscar mensagens internas"
                    className="w-36 pl-7 pr-2 py-1 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (isCompact) setMobilePane('equipe');
                    else setMembersDrawerOpen((v) => !v);
                  }}
                  aria-label="Mostrar ou ocultar colaboradores do canal"
                  title="Equipe do canal"
                  className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border cursor-pointer ${
                    membersDrawerOpen && !isCompact
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span className="font-mono tabular-nums text-[11px]">
                    {snapshot?.members.length ?? 0}
                  </span>
                </button>
              </div>
            </header>

            {error && (
              <div
                role="alert"
                className="px-3.5 py-2 bg-red-50 dark:bg-red-950/50 border-b border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-200 flex items-center justify-between gap-2 shrink-0"
              >
                <span className="truncate">{error}</span>
                <button
                  type="button"
                  onClick={() => setError(null)}
                  className="p-0.5 cursor-pointer shrink-0"
                  aria-label="Dispensar erro"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div
              ref={messagesBoxRef}
              className="flex-1 min-h-0 overflow-y-auto px-4 py-4 bg-slate-50/70 dark:bg-slate-950/70 space-y-3"
            >
              {loading ? (
                <p className="text-center text-xs text-slate-500 dark:text-slate-400 py-12">
                  Carregando chat interno de {companyName}...
                </p>
              ) : visibleMessages.length === 0 ? (
                <div className="py-12 text-center space-y-1.5">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    {searchText.trim()
                      ? 'Nenhuma mensagem encontrada nesta busca.'
                      : `Nenhuma mensagem em #${activeChannel?.name ?? 'geral'} ainda.`}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Use @nome para mencionar colaboradores ou vincule um lead do WhatsApp abaixo.
                  </p>
                </div>
              ) : (
                visibleMessages.map((msg) => {
                  const isMine = msg.authorId === currentMember?.id;
                  return (
                    <div
                      key={msg.id}
                      className="group flex items-start gap-2.5 max-w-3xl"
                    >
                      <span
                        className={`w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-[11px] font-semibold ${
                          AVATAR_TONES[getLeadAvatarToneIndex(msg.authorName)]
                        }`}
                      >
                        {getLeadInitials(msg.authorName)}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-baseline gap-1.5 min-w-0">
                            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {msg.authorName}
                            </span>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              {msg.authorRole}
                            </span>
                            <span className="text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                              {formatTeamChatClock(msg.createdAt)}
                            </span>
                          </div>
                          {(isMine || currentMember?.isOwner) && (
                            <div className="flex items-center gap-1 shrink-0">
                              {confirmDeleteMsgId === msg.id ? (
                                <div className="inline-flex items-center gap-1 text-[10px]">
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteMessage(msg.id)}
                                    className="px-1.5 py-0.5 bg-rose-600 text-white rounded font-medium cursor-pointer"
                                  >
                                    Excluir
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteMsgId(null)}
                                    className="px-1.5 py-0.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded cursor-pointer"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteMsgId(msg.id)}
                                  aria-label="Excluir mensagem interna"
                                  className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        <p className="text-[13px] text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words leading-relaxed">
                          {msg.text}
                        </p>

                        {msg.linkedLeadId && msg.linkedLeadName && (
                          <button
                            type="button"
                            onClick={() => onOpenLeadChat?.(msg.linkedLeadId!)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>Lead: {msg.linkedLeadName}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => void handleSendMessage(e)}
              className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 space-y-2"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  value={linkedLeadId}
                  onChange={(e) => setLinkedLeadId(e.target.value)}
                  aria-label="Vincular lead à mensagem"
                  className="px-2 py-1 text-[11px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200 max-w-[200px]"
                >
                  <option value="">Vincular lead (opcional)</option>
                  {leads.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
                {(snapshot?.members ?? [])
                  .filter((m) => m.id !== currentMember?.id)
                  .slice(0, 3)
                  .map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setDraft((prev) =>
                          `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}@${m.name.split(' ')[0]} `,
                        )
                      }
                      className="inline-flex items-center gap-0.5 px-2 py-1 text-[10.5px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <AtSign className="w-2.5 h-2.5" />
                      {m.name.split(' ')[0]}
                    </button>
                  ))}
              </div>

              <div className="flex items-end gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 focus-within:ring-2 focus-within:ring-emerald-600/30 focus-within:border-emerald-600">
                <textarea
                  rows={1}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      if (!sending && draft.trim()) void handleSendMessage(e as unknown as FormEvent);
                    }
                  }}
                  placeholder={`Conversar em ${
                    activeChannel
                      ? `#${resolveChannelDisplayName(
                          activeChannel,
                          snapshot?.members ?? [],
                          currentMember?.id,
                        )}`
                      : 'equipe'
                  }...`}
                  className="flex-1 min-w-0 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 resize-none focus:outline-none max-h-28"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim() || !activeChannel}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  Enviar
                </button>
              </div>
            </form>
          </section>
        )}

        {/* RIGHT: CHANNEL MEMBERS */}
        {membersPaneVisible && (
          <aside
            aria-label="Colaboradores do canal"
            className={`flex flex-col min-w-0 min-h-0 overflow-hidden bg-white dark:bg-slate-900 ${
              isCompact ? 'flex-1' : 'border-l border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="px-3.5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Equipe do Tenant
              </span>
              <button
                type="button"
                onClick={() => setShowNewMember((v) => !v)}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-md cursor-pointer"
              >
                <UserPlus className="w-3 h-3" />
                Convidar
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
              {showNewMember && (
                <form
                  onSubmit={(e) => void handleAddMember(e)}
                  className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5"
                >
                  <input
                    type="text"
                    value={newMemberName}
                    onChange={(e) => setNewMemberName(e.target.value)}
                    placeholder="Nome completo"
                    className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    value={newMemberRole}
                    onChange={(e) => setNewMemberRole(e.target.value)}
                    placeholder="Cargo"
                    className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    disabled={addingMember}
                    className="w-full py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded hover:bg-emerald-800 cursor-pointer disabled:opacity-60"
                  >
                    {addingMember ? 'Adicionando...' : 'Adicionar colaborador'}
                  </button>
                </form>
              )}

              {(snapshot?.members ?? []).map((m) => (
                <div
                  key={m.id}
                  className="p-2 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-full text-[10px] font-semibold flex items-center justify-center shrink-0 ${
                          AVATAR_TONES[getLeadAvatarToneIndex(m.name)]
                        }`}
                      >
                        {getLeadInitials(m.name)}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                          {m.name}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {m.role} {m.isOwner ? '· Responsável' : ''}
                        </p>
                      </div>
                    </div>
                  </div>
                  {m.id !== currentMember?.id && (
                    <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-200/60 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => void handleStartDm(m)}
                        className="text-[10.5px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        Enviar DM
                      </button>
                      {!m.isOwner &&
                        (confirmRemoveMemberId === m.id ? (
                          <div className="inline-flex items-center gap-1 text-[10px]">
                            <button
                              type="button"
                              onClick={() => void handleRemoveMember(m.id)}
                              className="px-1.5 py-0.5 bg-rose-600 text-white rounded cursor-pointer"
                            >
                              Remover
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveMemberId(null)}
                              className="text-slate-500 cursor-pointer"
                            >
                              Não
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveMemberId(m.id)}
                            className="text-[10.5px] text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                          >
                            Remover
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </aside>
        )}

        {/* Medium overlay drawer for members */}
        {isMedium2Col && membersDrawerOpen && (
          <div className="absolute inset-0 z-30 flex justify-end bg-slate-950/35">
            <div className="w-72 max-w-[90%] h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-xl flex flex-col">
              <div className="px-3.5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Equipe do Tenant ({snapshot?.members.length ?? 0})
                </span>
                <button
                  type="button"
                  onClick={() => setMembersDrawerOpen(false)}
                  aria-label="Fechar lista de colaboradores"
                  className="p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {(snapshot?.members ?? []).map((m) => (
                  <div
                    key={m.id}
                    className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        {m.name}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {m.role}
                      </p>
                    </div>
                    {m.id !== currentMember?.id && (
                      <button
                        type="button"
                        onClick={() => {
                          void handleStartDm(m);
                          setMembersDrawerOpen(false);
                        }}
                        className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline shrink-0 cursor-pointer"
                      >
                        DM
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
