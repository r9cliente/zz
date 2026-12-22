import { useState, type FormEvent } from 'react';
import { Hash, MessageSquare, Trash2, UserPlus, Users, X } from 'lucide-react';
import { getLeadAvatarToneIndex, getLeadInitials } from '../../shared/inbox';
import {
  TEAM_MEMBER_STATUS_COLORS,
  TEAM_MEMBER_STATUS_LABELS,
  type TeamChatChannel,
  type TeamChatMember,
} from '../../shared/teamChat';

interface TeamChatInfoDrawerProps {
  companyName: string;
  channel: TeamChatChannel;
  members: TeamChatMember[];
  currentMemberId?: string;
  onClose: () => void;
  onStartDm: (member: TeamChatMember) => Promise<void>;
  onAddMember: (payload: { name: string; role: string; email?: string }) => Promise<void>;
  onRemoveMember: (memberId: string) => Promise<void>;
}

const AVATAR_TONES = [
  'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300',
  'bg-sky-100 text-sky-800 dark:bg-sky-950/80 dark:text-sky-300',
  'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
  'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300',
  'bg-teal-100 text-teal-800 dark:bg-teal-950/80 dark:text-teal-300',
  'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300',
] as const;

export function TeamChatInfoDrawer({
  companyName,
  channel,
  members,
  currentMemberId,
  onClose,
  onStartDm,
  onAddMember,
  onRemoveMember,
}: TeamChatInfoDrawerProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState('Atendente');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const dmPartner =
    channel.kind === 'dm'
      ? members.find((m) => channel.memberIds.includes(m.id) && m.id !== currentMemberId) ??
        members.find((m) => channel.memberIds.includes(m.id))
      : undefined;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Informe o nome do colaborador (mínimo 2 caracteres).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onAddMember({
        name: name.trim(),
        role: role.trim() || 'Atendente',
        email: email.trim() || undefined,
      });
      setName('');
      setRole('Atendente');
      setEmail('');
      setShowAddForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao adicionar colaborador.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-white dark:bg-[#111B21]">
      <div className="h-14 px-4 border-b border-slate-200 dark:border-slate-800 bg-[#F0F2F5] dark:bg-[#202C33] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Users className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
            {channel.kind === 'dm' ? 'Dados do colaborador' : 'Dados do canal'}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar painel de informações"
          className="p-1.5 rounded-full text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-5">
        {/* Identity hero */}
        <div className="flex flex-col items-center text-center gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
          {channel.kind === 'dm' && dmPartner ? (
            <>
              <div className="relative">
                <div
                  className={`w-16 h-16 rounded-full flex items-center justify-center text-lg font-semibold ${
                    AVATAR_TONES[getLeadAvatarToneIndex(dmPartner.id || dmPartner.name)]
                  }`}
                >
                  {getLeadInitials(dmPartner.name)}
                </div>
                <span
                  title={TEAM_MEMBER_STATUS_LABELS[dmPartner.status] ?? 'Disponível'}
                  className={`absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full border-2 border-white dark:border-[#111B21] ${
                    TEAM_MEMBER_STATUS_COLORS[dmPartner.status] ?? 'bg-emerald-500'
                  }`}
                />
              </div>
              <div>
                <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {dmPartner.name}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {dmPartner.role} · {TEAM_MEMBER_STATUS_LABELS[dmPartner.status] ?? 'Disponível'}
                </p>
                {dmPartner.statusText && (
                  <p className="mt-1.5 text-xs italic text-emerald-700 dark:text-emerald-400">
                    “{dmPartner.statusText}”
                  </p>
                )}
                {dmPartner.email && (
                  <p className="mt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {dmPartner.email}
                  </p>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 flex items-center justify-center">
                <Hash className="w-7 h-7" />
              </div>
              <div>
                <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  #{channel.name}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Equipe {companyName} · {members.length}{' '}
                  {members.length === 1 ? 'participante' : 'participantes'}
                </p>
                {channel.topic && (
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {channel.topic}
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        {/* Members section (MSN-style contact list) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Colaboradores ({members.length})
            </p>
            <button
              type="button"
              onClick={() => {
                setShowAddForm((prev) => !prev);
                setError(null);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-md cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{showAddForm ? 'Cancelar' : 'Adicionar'}</span>
            </button>
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 rounded-lg px-2.5 py-1.5"
            >
              {error}
            </p>
          )}

          {showAddForm && (
            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="p-3 rounded-xl bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 space-y-2"
            >
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nome do colaborador"
                className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-[#111B21] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="Cargo"
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-[#111B21] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="E-mail (opcional)"
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-[#111B21] border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Salvando...' : 'Salvar colaborador'}
              </button>
            </form>
          )}

          <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {members.map((member) => {
              const isMe = member.id === currentMemberId;
              const statusColor = TEAM_MEMBER_STATUS_COLORS[member.status] ?? 'bg-emerald-500';
              const statusLabel = TEAM_MEMBER_STATUS_LABELS[member.status] ?? 'Disponível';
              return (
                <li key={member.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="relative shrink-0">
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold ${
                          AVATAR_TONES[getLeadAvatarToneIndex(member.id || member.name)]
                        }`}
                      >
                        {getLeadInitials(member.name)}
                      </div>
                      <span
                        title={statusLabel}
                        className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-[#111B21] ${statusColor}`}
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {member.name}
                        {isMe && (
                          <span className="ml-1 font-normal text-slate-400 dark:text-slate-500">
                            (você)
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {member.role} · {statusLabel}
                      </p>
                      {member.statusText && (
                        <p className="text-[10.5px] italic text-emerald-700 dark:text-emerald-400 truncate">
                          {member.statusText}
                        </p>
                      )}
                    </div>
                  </div>

                  {!isMe && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void onStartDm(member)}
                        title={`Conversar em privado com ${member.name}`}
                        aria-label={`Conversar em privado com ${member.name}`}
                        className="p-1.5 rounded-full text-slate-500 dark:text-slate-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                      </button>

                      {!member.isOwner &&
                        (confirmRemoveId === member.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmRemoveId(null);
                                void onRemoveMember(member.id).catch((err) =>
                                  setError(
                                    err instanceof Error ? err.message : 'Erro ao remover.',
                                  ),
                                );
                              }}
                              className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-rose-600 text-white cursor-pointer"
                            >
                              Sim
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveId(null)}
                              className="px-1.5 py-0.5 text-[10px] rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              Não
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(member.id)}
                            title={`Remover ${member.name}`}
                            aria-label={`Remover ${member.name}`}
                            className="p-1.5 rounded-full text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
