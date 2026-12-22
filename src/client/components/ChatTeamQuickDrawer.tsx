import { useState, type FormEvent } from 'react';
import { BellRing, Hash, MessageSquare, Send, Users, X } from 'lucide-react';
import type { Lead } from '../../shared/consortium';
import { getLeadAvatarToneIndex, getLeadInitials } from '../../shared/inbox';
import {
  formatTeamChatClock,
  TEAM_MEMBER_STATUS_COLORS,
  TEAM_MEMBER_STATUS_LABELS,
  type TeamChatChannel,
  type TeamChatMember,
  type TeamChatMessage,
} from '../../shared/teamChat';

interface ChatTeamQuickDrawerProps {
  companyName: string;
  activeLead: Lead | null;
  members: TeamChatMember[];
  currentMemberId?: string;
  geralChannel: TeamChatChannel | null;
  geralMessages: TeamChatMessage[];
  onSendQuickTeamMessage: (channelId: string, text: string, linkedLeadId?: string) => Promise<void>;
  onStartDm: (member: TeamChatMember) => Promise<void>;
  onOpenChannelInMain: (channelId: string) => void;
  onNudgeChannel: (channelId: string) => Promise<void>;
  onClose?: () => void;
}

const AVATAR_TONES = [
  'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300',
  'bg-sky-100 text-sky-800 dark:bg-sky-950/80 dark:text-sky-300',
  'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
  'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300',
  'bg-teal-100 text-teal-800 dark:bg-teal-950/80 dark:text-teal-300',
  'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300',
] as const;

export function ChatTeamQuickDrawer({
  companyName,
  activeLead,
  members,
  currentMemberId,
  geralChannel,
  geralMessages,
  onSendQuickTeamMessage,
  onStartDm,
  onOpenChannelInMain,
  onNudgeChannel,
  onClose,
}: ChatTeamQuickDrawerProps) {
  const [draft, setDraft] = useState('');
  const [linkCurrentLead, setLinkCurrentLead] = useState(Boolean(activeLead));
  const [sending, setSending] = useState(false);

  const recentMsgs = geralMessages.slice(-15);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!geralChannel || !draft.trim()) return;
    setSending(true);
    try {
      await onSendQuickTeamMessage(
        geralChannel.id,
        draft.trim(),
        linkCurrentLead && activeLead ? activeLead.id : undefined,
      );
      setDraft('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-white dark:bg-[#111B21] text-xs">
      <div className="h-12 px-3.5 border-b border-slate-200 dark:border-[#2A3942] bg-[#F0F2F5] dark:bg-[#202C33] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <Users className="w-4 h-4 text-[#00A884] shrink-0" />
          <h3 className="text-[13px] font-semibold text-slate-900 dark:text-[#E9EDEF] truncate">
            Equipe · {companyName}
          </h3>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar barra da equipe"
            className="p-1 rounded-md text-slate-500 dark:text-[#8696A0] hover:bg-slate-200/70 dark:hover:bg-[#2A3942] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* MSN-style Collaborators Presence List */}
      <div className="p-3 border-b border-slate-200 dark:border-[#2A3942] space-y-2 max-h-48 overflow-y-auto shrink-0">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-semibold text-slate-500 dark:text-[#8696A0]">
            Colaboradores ({members.length})
          </span>
          {geralChannel && (
            <button
              type="button"
              onClick={() => void onNudgeChannel(geralChannel.id)}
              title="Chamar atenção no #geral"
              className="inline-flex items-center gap-1 text-[10.5px] font-medium text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
            >
              <BellRing className="w-3 h-3" />
              Chamar atenção
            </button>
          )}
        </div>
        <ul className="space-y-1.5">
          {members.map((m) => {
            const isMe = m.id === currentMemberId;
            return (
              <li key={m.id} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="relative shrink-0">
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-semibold ${
                        AVATAR_TONES[getLeadAvatarToneIndex(m.id || m.name)]
                      }`}
                    >
                      {getLeadInitials(m.name)}
                    </div>
                    <span
                      title={TEAM_MEMBER_STATUS_LABELS[m.status]}
                      className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-[#111B21] ${
                        TEAM_MEMBER_STATUS_COLORS[m.status] ?? 'bg-emerald-500'
                      }`}
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-[#E9EDEF] truncate">
                      {m.name} {isMe && <span className="text-slate-400">(você)</span>}
                    </p>
                    <p className="text-[10.5px] text-slate-500 dark:text-[#8696A0] truncate">
                      {m.statusText ? `“${m.statusText}”` : `${m.role} · ${TEAM_MEMBER_STATUS_LABELS[m.status]}`}
                    </p>
                  </div>
                </div>
                {!isMe && (
                  <button
                    type="button"
                    onClick={() => void onStartDm(m)}
                    title={`Abrir privado com ${m.name}`}
                    className="p-1.5 rounded-md text-slate-500 dark:text-[#8696A0] hover:bg-emerald-50 dark:hover:bg-[#0A332C] hover:text-[#00A884] cursor-pointer shrink-0"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {/* Inline #geral Mini-Chat (stays visible while viewing a customer conversation!) */}
      <div className="flex items-center justify-between px-3 py-2 bg-slate-50 dark:bg-[#182229] border-b border-slate-100 dark:border-[#222E35] shrink-0">
        <span className="inline-flex items-center gap-1 font-semibold text-slate-800 dark:text-[#E9EDEF]">
          <Hash className="w-3.5 h-3.5 text-[#00A884]" />
          geral (rápido)
        </span>
        {geralChannel && (
          <button
            type="button"
            onClick={() => onOpenChannelInMain(geralChannel.id)}
            className="text-[10.5px] font-medium text-[#008069] dark:text-[#00A884] hover:underline cursor-pointer"
          >
            Expandir
          </button>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2 bg-[#EFEAE2]/50 dark:bg-[#0B141A]">
        {recentMsgs.length === 0 ? (
          <p className="py-6 text-center text-[11px] text-slate-500 dark:text-[#8696A0]">
            Envie um recado rápido sem sair do atendimento atual.
          </p>
        ) : (
          recentMsgs.map((msg) => {
            const mine = currentMemberId && msg.authorId === currentMemberId;
            return (
              <div
                key={msg.id}
                className={`p-2 rounded-lg text-[11.5px] leading-snug ${
                  mine
                    ? 'bg-[#D9FDD3] dark:bg-[#005C4B] text-slate-900 dark:text-[#E9EDEF] ml-4'
                    : 'bg-white dark:bg-[#202C33] text-slate-900 dark:text-[#E9EDEF] mr-4 border border-slate-200/70 dark:border-[#2A3942]'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2 mb-0.5">
                  <span className="font-semibold text-[10.5px] truncate">{msg.authorName}</span>
                  <span className="font-mono text-[10px] text-slate-500 dark:text-[#99BEB7] shrink-0">
                    {formatTeamChatClock(msg.createdAt)}
                  </span>
                </div>
                <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                {msg.linkedLeadName && (
                  <p className="mt-1 text-[10px] font-medium text-[#008069] dark:text-[#53BDEB]">
                    Lead: {msg.linkedLeadName}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="p-2.5 border-t border-slate-200 dark:border-[#2A3942] bg-[#F0F2F5] dark:bg-[#202C33] space-y-1.5 shrink-0"
      >
        {activeLead && (
          <label className="flex items-center gap-1.5 text-[10.5px] text-slate-600 dark:text-[#8696A0] cursor-pointer">
            <input
              type="checkbox"
              checked={linkCurrentLead}
              onChange={(e) => setLinkCurrentLead(e.target.checked)}
              className="w-3 h-3 rounded text-[#00A884]"
            />
            <span className="truncate">Vincular lead: {activeLead.name}</span>
          </label>
        )}
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Recado rápido para #geral..."
            className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-[#2A3942] border border-slate-200 dark:border-[#374248] text-slate-900 dark:text-[#E9EDEF] focus:outline-none focus:ring-2 focus:ring-[#00A884]/40"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim() || !geralChannel}
            aria-label="Enviar recado para a equipe"
            className="p-2 rounded-lg bg-[#00A884] hover:bg-[#008F72] text-white disabled:opacity-45 cursor-pointer shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </form>
    </div>
  );
}
