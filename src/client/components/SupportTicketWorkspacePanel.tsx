import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  Inbox,
  Lock,
  MessageSquareText,
  Plus,
  RefreshCw,
  Search,
  Send,
  UserCheck,
  UserMinus,
  X,
} from 'lucide-react';
import {
  SUPPORT_TICKET_CATEGORIES,
  SUPPORT_TICKET_CHANNELS,
  SUPPORT_TICKET_PRIORITIES,
  SUPPORT_TICKET_STATUSES,
  TICKET_CATEGORY_LABELS,
  TICKET_CHANNEL_LABELS,
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
  TICKET_XP_BY_PRIORITY,
  evaluateTicketSla,
  filterAndSortTickets,
  type SupportShiftStatus,
  type SupportTicket,
  type SupportTicketCategory,
  type SupportTicketChannel,
  type SupportTicketPriority,
  type SupportTicketStatus,
  type TicketQueueFilter,
} from '../../shared/supportTickets';
import {
  addSupportTicketMessageApi,
  assignSupportTicketApi,
  createSupportTicketApi,
  fetchSupportWorkspaceApi,
  updateSupportShiftApi,
  updateSupportTicketStatusApi,
  type SupportWorkspaceSnapshotResponse,
} from '../api';

interface SupportTicketWorkspacePanelProps {
  collaboratorId: string | null;
  collaboratorName: string | null;
  onProgramChanged: () => Promise<void> | void;
  onNotify: (kind: 'ok' | 'err', text: string) => void;
}

const SHIFT_OPTIONS: Array<{ value: SupportShiftStatus; label: string }> = [
  { value: 'online', label: 'Online' },
  { value: 'pausa', label: 'Pausa' },
  { value: 'offline', label: 'Offline' },
];

const QUEUE_TABS: Array<{ key: TicketQueueFilter; label: string }> = [
  { key: 'todos', label: 'Fila ativa' },
  { key: 'meus', label: 'Meus' },
  { key: 'sem_dono', label: 'Sem dono' },
  { key: 'risco_sla', label: 'Risco SLA' },
  { key: 'resolvidos', label: 'Resolvidos' },
];

const PRIORITY_TEXT_CLASS: Record<SupportTicketPriority, string> = {
  urgente: 'text-rose-700 dark:text-rose-400',
  alta: 'text-amber-700 dark:text-amber-400',
  media: 'text-slate-700 dark:text-slate-300',
  baixa: 'text-slate-500 dark:text-slate-400',
};

const SLA_TEXT_CLASS = {
  estourado: 'text-rose-700 dark:text-rose-400 font-semibold',
  atencao: 'text-amber-700 dark:text-amber-400 font-medium',
  cumprido: 'text-emerald-700 dark:text-emerald-400 font-medium',
  ok: 'text-slate-600 dark:text-slate-400',
};

function formatTimeBr(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  return new Date(ms).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateTimeBr(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  return new Date(ms).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SupportTicketWorkspacePanel({
  collaboratorId,
  collaboratorName,
  onProgramChanged,
  onNotify,
}: SupportTicketWorkspacePanelProps) {
  const [snapshot, setSnapshot] = useState<SupportWorkspaceSnapshotResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Filters
  const [queueFilter, setQueueFilter] = useState<TicketQueueFilter>('todos');
  const [categoryFilter, setCategoryFilter] = useState<'all' | SupportTicketCategory>('all');
  const [search, setSearch] = useState('');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);

  // Composer
  const [replyMode, setReplyMode] = useState<'colaborador' | 'nota_interna'>('colaborador');
  const [replyBody, setReplyBody] = useState('');
  const [macrosOpen, setMacrosOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const timelineEndRef = useRef<HTMLDivElement | null>(null);

  // New ticket modal
  const [newTicketOpen, setNewTicketOpen] = useState(false);
  const [newSubject, setNewSubject] = useState('');
  const [newTenant, setNewTenant] = useState('');
  const [newContact, setNewContact] = useState('');
  const [newChannel, setNewChannel] = useState<SupportTicketChannel>('whatsapp');
  const [newCategory, setNewCategory] = useState<SupportTicketCategory>('whatsapp');
  const [newPriority, setNewPriority] = useState<SupportTicketPriority>('media');
  const [newMessage, setNewMessage] = useState('');
  const [newAssignToMe, setNewAssignToMe] = useState(true);
  const [newError, setNewError] = useState<string | null>(null);

  const loadWorkspace = useCallback(async (colId: string | null) => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchSupportWorkspaceApi(colId || undefined);
      setSnapshot(data);
      setNowMs(Date.now());
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar a fila de atendimento agora.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace(collaboratorId);
  }, [collaboratorId, loadWorkspace]);

  // Keep SLA countdowns accurate every 30s without unnecessary network chatter
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const filteredTickets = useMemo(() => {
    if (!snapshot) return [];
    return filterAndSortTickets(
      snapshot.tickets,
      {
        queue: queueFilter,
        collaboratorId,
        category: categoryFilter,
        search,
      },
      nowMs,
    );
  }, [snapshot, queueFilter, collaboratorId, categoryFilter, search, nowMs]);

  const activeTicket: SupportTicket | null = useMemo(() => {
    if (!snapshot) return null;
    if (selectedTicketId) {
      const exact = snapshot.tickets.find((t) => t.id === selectedTicketId);
      if (exact && filteredTickets.some((ft) => ft.id === exact.id)) return exact;
    }
    return filteredTickets[0] ?? null;
  }, [snapshot, selectedTicketId, filteredTickets]);

  const activeSla = activeTicket ? evaluateTicketSla(activeTicket, nowMs) : null;
  const activeXpReward = activeTicket ? TICKET_XP_BY_PRIORITY[activeTicket.priority] : 0;

  const queueCountByKey: Record<TicketQueueFilter, number> = useMemo(() => {
    if (!snapshot) {
      return { todos: 0, meus: 0, sem_dono: 0, risco_sla: 0, resolvidos: 0 };
    }
    return {
      todos: snapshot.metrics.totalOpen,
      meus: snapshot.metrics.mineOpen,
      sem_dono: snapshot.metrics.unassignedOpen,
      risco_sla: snapshot.metrics.slaRiskCount,
      resolvidos: snapshot.metrics.resolvedCount,
    };
  }, [snapshot]);

  const handleShiftChange = async (nextShift: SupportShiftStatus) => {
    if (!collaboratorId) return;
    setBusyAction('shift');
    try {
      const result = await updateSupportShiftApi(collaboratorId, nextShift);
      setSnapshot(result.snapshot);
      onNotify('ok', `Status de turno atualizado para ${SHIFT_OPTIONS.find((s) => s.value === nextShift)?.label ?? nextShift}.`);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Erro ao alterar status de turno.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleAssign = async (targetCollaboratorId: string | null) => {
    if (!activeTicket) return;
    setBusyAction('assign');
    try {
      const result = await assignSupportTicketApi(
        activeTicket.id,
        targetCollaboratorId,
        collaboratorId,
      );
      setSnapshot(result.snapshot);
      setSelectedTicketId(result.ticket.id);
      onNotify(
        'ok',
        targetCollaboratorId
          ? `Você assumiu o chamado ${result.ticket.code}.`
          : `Chamado ${result.ticket.code} devolvido para a fila aberta.`,
      );
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Não foi possível alterar o responsável.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleStatusChange = async (nextStatus: SupportTicketStatus) => {
    if (!activeTicket || activeTicket.status === nextStatus) return;
    setBusyAction('status');
    try {
      const result = await updateSupportTicketStatusApi(
        activeTicket.id,
        nextStatus,
        collaboratorId,
      );
      setSnapshot(result.snapshot);
      setNowMs(Date.now());
      if (nextStatus === 'resolvido') {
        if (result.xpAwarded > 0) {
          onNotify(
            'ok',
            `Chamado ${result.ticket.code} concluído. +${result.xpAwarded} XP creditados e meta mensal atualizada.`,
          );
        } else {
          onNotify('ok', `Chamado ${result.ticket.code} marcado como resolvido.`);
        }
        await onProgramChanged();
      } else {
        onNotify(
          'ok',
          `Status de ${result.ticket.code} atualizado para ${TICKET_STATUS_LABELS[nextStatus]}.`,
        );
      }
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Não foi possível atualizar o status.');
    } finally {
      setBusyAction(null);
    }
  };

  const submitMessage = async () => {
    if (!activeTicket || !collaboratorId) return;
    const trimmed = replyBody.trim();
    if (trimmed.length < 2) {
      onNotify('err', 'Escreva uma mensagem antes de enviar.');
      return;
    }
    setBusyAction('message');
    try {
      const result = await addSupportTicketMessageApi(activeTicket.id, {
        authorType: replyMode,
        authorId: collaboratorId,
        body: trimmed,
      });
      setSnapshot(result.snapshot);
      setSelectedTicketId(result.ticket.id);
      setReplyBody('');
      setMacrosOpen(false);
      onNotify(
        'ok',
        replyMode === 'nota_interna'
          ? `Nota interna adicionada em ${result.ticket.code}.`
          : `Resposta enviada em ${result.ticket.code}.`,
      );
      window.setTimeout(() => {
        timelineEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Erro ao enviar mensagem.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleComposerSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitMessage();
  };

  const handleComposerKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      void submitMessage();
    }
  };

  const handleInsertMacro = (macroBody: string) => {
    setReplyMode('colaborador');
    setReplyBody((prev) => (prev.trim() ? `${prev.trim()}\n\n${macroBody}` : macroBody));
    setMacrosOpen(false);
  };

  const handleCreateTicket = async (e: FormEvent) => {
    e.preventDefault();
    setNewError(null);
    setBusyAction('create');
    try {
      const result = await createSupportTicketApi({
        subject: newSubject.trim(),
        tenantName: newTenant.trim(),
        contactName: newContact.trim() || 'Cliente',
        channel: newChannel,
        category: newCategory,
        priority: newPriority,
        initialMessage: newMessage.trim(),
        assignedCollaboratorId: newAssignToMe && collaboratorId ? collaboratorId : null,
      });
      setSnapshot(result.snapshot);
      setQueueFilter('todos');
      setCategoryFilter('all');
      setSearch('');
      setSelectedTicketId(result.ticket.id);
      setNewTicketOpen(false);
      setNewSubject('');
      setNewTenant('');
      setNewContact('');
      setNewMessage('');
      onNotify('ok', `Chamado ${result.ticket.code} criado e adicionado à fila.`);
    } catch (err) {
      setNewError(err instanceof Error ? err.message : 'Não foi possível criar o chamado.');
    } finally {
      setBusyAction(null);
    }
  };

  const isAssignedToMe = Boolean(
    activeTicket && collaboratorId && activeTicket.assignedCollaboratorId === collaboratorId,
  );

  if (loading && !snapshot) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Carregando fila de atendimento">
        <div className="h-14 rounded-lg bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 h-[460px] rounded-lg bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
          <div className="lg:col-span-7 h-[460px] rounded-lg bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        </div>
      </div>
    );
  }

  if (loadError && !snapshot) {
    return (
      <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 p-8 text-center space-y-4">
        <p className="text-sm text-rose-700 dark:text-rose-300">{loadError}</p>
        <button
          type="button"
          onClick={() => void loadWorkspace(collaboratorId)}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-emerald-600 px-4 py-2 text-sm font-semibold text-white min-h-[40px]"
        >
          <RefreshCw className="h-4 w-4" />
          Tentar novamente
        </button>
      </div>
    );
  }

  if (!snapshot) return null;

  return (
    <section aria-label="Bancada de atendimento do suporte" className="space-y-4">
      {/* Operational strip: Shift status + unboxed metrics + actions */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Meu turno
            </span>
            <div
              role="group"
              aria-label="Status de turno do colaborador"
              className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5"
            >
              {SHIFT_OPTIONS.map((opt) => {
                const active = snapshot.currentShift === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={!collaboratorId || busyAction === 'shift'}
                    onClick={() => void handleShiftChange(opt.value)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap min-h-[34px] ${
                      active
                        ? opt.value === 'online'
                          ? 'bg-emerald-600 text-white'
                          : opt.value === 'pausa'
                            ? 'bg-amber-600 text-white'
                            : 'bg-slate-700 text-white dark:bg-slate-600'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="hidden sm:block h-4 w-px bg-slate-200 dark:bg-slate-700" />

          <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {snapshot.metrics.totalOpen}
            </span>{' '}
            abertos ·{' '}
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {snapshot.metrics.mineOpen}
            </span>{' '}
            comigo ·{' '}
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {snapshot.metrics.unassignedOpen}
            </span>{' '}
            sem dono ·{' '}
            <span
              className={`font-semibold ${
                snapshot.metrics.slaRiskCount > 0
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {snapshot.metrics.slaRiskCount}
            </span>{' '}
            em risco SLA
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadWorkspace(collaboratorId)}
            aria-label="Atualizar fila de chamados"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px] whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar fila
          </button>
          <button
            type="button"
            onClick={() => {
              setNewError(null);
              setNewTicketOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-emerald-500 min-h-[40px] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Novo chamado
          </button>
        </div>
      </div>

      {/* Queue filter bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filtrar fila de chamados"
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 overflow-x-auto self-start max-w-full"
        >
          {QUEUE_TABS.map((qt) => {
            const active = queueFilter === qt.key;
            return (
              <button
                key={qt.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setQueueFilter(qt.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${
                  active
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {qt.label}
                <span className="font-mono tabular-nums text-[11px] opacity-75">
                  {queueCountByKey[qt.key]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar ticket, empresa..."
              aria-label="Buscar chamados na fila"
              className="min-h-[40px] w-full sm:w-60 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | SupportTicketCategory)}
            aria-label="Filtrar por categoria"
            className="min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <option value="all">Todas categorias</option>
            {SUPPORT_TICKET_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {TICKET_CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Split-pane workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left column: Queue list */}
        <div className="lg:col-span-5 flex flex-col rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Fila de atendimento
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {filteredTickets.length}{' '}
              {filteredTickets.length === 1 ? 'chamado' : 'chamados'}
            </span>
          </div>

          {filteredTickets.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-2">
              <Inbox className="h-6 w-6 mx-auto text-slate-400" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Nenhum chamado nesta visualização.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Troque o filtro da fila ou crie um novo chamado.
              </p>
            </div>
          ) : (
            <ul
              role="listbox"
              aria-label="Lista de chamados"
              className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[640px] overflow-y-auto"
            >
              {filteredTickets.map((ticket) => {
                const selected = activeTicket?.id === ticket.id;
                const sla = evaluateTicketSla(ticket, nowMs);
                return (
                  <li key={ticket.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        setSelectedTicketId(ticket.id);
                        setMacrosOpen(false);
                      }}
                      className={`w-full text-left px-4 py-3.5 transition-colors space-y-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 ${
                        selected
                          ? 'bg-emerald-50/80 dark:bg-emerald-950/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                          {ticket.code}
                          <span className="mx-1.5 font-normal text-slate-300 dark:text-slate-600">
                            ·
                          </span>
                          <span className={`font-sans font-medium ${PRIORITY_TEXT_CLASS[ticket.priority]}`}>
                            {TICKET_PRIORITY_LABELS[ticket.priority]}
                          </span>
                        </span>
                        <span className={`inline-flex items-center gap-1 tabular-nums ${SLA_TEXT_CLASS[sla.state]}`}>
                          <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                          {sla.label}
                        </span>
                      </div>

                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 line-clamp-1">
                        {ticket.subject}
                      </p>

                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {ticket.tenantName} · {TICKET_STATUS_LABELS[ticket.status]} ·{' '}
                        {ticket.assignedCollaboratorName ?? 'Sem responsável'}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Right column: Active ticket details + timeline + composer */}
        <div className="lg:col-span-7 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col min-h-[540px]">
          {!activeTicket ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-2">
              <MessageSquareText className="h-7 w-7 text-slate-400" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Selecione um chamado para iniciar o atendimento
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                Escolha um ticket na fila ao lado para responder o cliente, registrar notas internas ou concluir o protocolo e somar XP.
              </p>
            </div>
          ) : (
            <>
              {/* Ticket header */}
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                        {activeTicket.code}
                      </span>{' '}
                      · {TICKET_CHANNEL_LABELS[activeTicket.channel]} ·{' '}
                      {TICKET_CATEGORY_LABELS[activeTicket.category]} ·{' '}
                      <span className={PRIORITY_TEXT_CLASS[activeTicket.priority]}>
                        Prioridade {TICKET_PRIORITY_LABELS[activeTicket.priority]}
                      </span>
                    </p>
                    <h3 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white leading-snug">
                      {activeTicket.subject}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {activeTicket.tenantName} · Contato: {activeTicket.contactName} · Aberto em{' '}
                      <span className="tabular-nums">{formatDateTimeBr(activeTicket.createdAt)}</span>
                    </p>
                  </div>

                  <div className="text-right space-y-1 shrink-0">
                    <p className={`text-xs tabular-nums ${activeSla ? SLA_TEXT_CLASS[activeSla.state] : ''}`}>
                      {activeSla?.label}
                    </p>
                    <p className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {activeTicket.status === 'resolvido'
                        ? `+${activeTicket.xpAwardedOnResolve ?? activeXpReward} XP creditados`
                        : `+${activeXpReward} XP ao concluir`}
                    </p>
                  </div>
                </div>

                {/* Action toolbar */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {collaboratorId && !isAssignedToMe && activeTicket.status !== 'resolvido' && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleAssign(collaboratorId)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px]"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      Assumir chamado
                    </button>
                  )}

                  {activeTicket.assignedCollaboratorId && activeTicket.status !== 'resolvido' && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleAssign(null)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px]"
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                      Devolver à fila
                    </button>
                  )}

                  <select
                    value={activeTicket.status}
                    disabled={busyAction !== null}
                    onChange={(e) => void handleStatusChange(e.target.value as SupportTicketStatus)}
                    aria-label="Alterar status do chamado"
                    className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                  >
                    {SUPPORT_TICKET_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {TICKET_STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>

                  {activeTicket.status !== 'resolvido' && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleStatusChange('resolvido')}
                      className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60 min-h-[38px]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Concluir (+{activeXpReward} XP)
                    </button>
                  )}
                </div>
              </div>

              {/* Message timeline */}
              <div
                aria-label="Histórico da conversa"
                className="flex-1 overflow-y-auto px-5 py-4 space-y-3 bg-slate-50/70 dark:bg-slate-950/40 max-h-[340px]"
              >
                {activeTicket.messages.map((msg) => {
                  if (msg.authorType === 'sistema') {
                    return (
                      <div key={msg.id} className="text-center py-1">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {msg.body} · {formatTimeBr(msg.createdAt)}
                        </span>
                      </div>
                    );
                  }

                  const isInternal = msg.authorType === 'nota_interna';
                  const isAgent = msg.authorType === 'colaborador';

                  return (
                    <div
                      key={msg.id}
                      className={`rounded-lg border px-4 py-3 text-sm space-y-1 ${
                        isInternal
                          ? 'border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/25'
                          : isAgent
                            ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/20 ml-0 sm:ml-8'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 mr-0 sm:mr-8'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                          {isInternal && <Lock className="h-3 w-3 text-amber-700 dark:text-amber-400" />}
                          {msg.authorName}
                          <span className="font-normal text-slate-500 dark:text-slate-400">
                            {isInternal
                              ? '· Nota interna'
                              : isAgent
                                ? '· Suporte'
                                : '· Cliente'}
                          </span>
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatTimeBr(msg.createdAt)}
                        </span>
                      </div>
                      <p className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed text-[13px]">
                        {msg.body}
                      </p>
                    </div>
                  );
                })}
                <div ref={timelineEndRef} />
              </div>

              {/* Reply composer */}
              <form
                onSubmit={handleComposerSubmit}
                className="mt-auto border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    role="tablist"
                    aria-label="Tipo de mensagem"
                    className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={replyMode === 'colaborador'}
                      onClick={() => setReplyMode('colaborador')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors min-h-[34px] ${
                        replyMode === 'colaborador'
                          ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Responder ao cliente
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={replyMode === 'nota_interna'}
                      onClick={() => setReplyMode('nota_interna')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors min-h-[34px] ${
                        replyMode === 'nota_interna'
                          ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Lock className="h-3 w-3" />
                      Nota interna
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setMacrosOpen((prev) => !prev)}
                    className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline min-h-[34px] px-2"
                  >
                    {macrosOpen ? 'Fechar respostas rápidas' : 'Respostas rápidas (6)'}
                  </button>
                </div>

                {macrosOpen && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 max-h-44 overflow-y-auto">
                    {snapshot.macros.map((macro) => (
                      <button
                        key={macro.id}
                        type="button"
                        onClick={() => handleInsertMacro(macro.body)}
                        className="text-left rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 hover:border-emerald-500 transition-colors"
                      >
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {macro.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {TICKET_CATEGORY_LABELS[macro.category]}
                        </p>
                      </button>
                    ))}
                  </div>
                )}

                <textarea
                  rows={3}
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  placeholder={
                    replyMode === 'nota_interna'
                      ? 'Registre um detalhe técnico para a equipe (não enviado ao cliente)...'
                      : `Escreva a resposta como ${collaboratorName ?? 'Suporte'}... (Ctrl+Enter para enviar)`
                  }
                  maxLength={2500}
                  aria-label={replyMode === 'nota_interna' ? 'Nota interna' : 'Resposta ao cliente'}
                  className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 ${
                    replyMode === 'nota_interna'
                      ? 'border-amber-300 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/10 focus-visible:ring-amber-500'
                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus-visible:ring-emerald-600'
                  }`}
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {replyMode === 'nota_interna'
                      ? 'Visível apenas internamente no histórico do chamado.'
                      : 'Responder assume automaticamente chamados sem responsável.'}
                  </span>
                  <button
                    type="submit"
                    disabled={!collaboratorId || busyAction !== null || replyBody.trim().length < 2}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 min-h-[40px] ${
                      replyMode === 'nota_interna'
                        ? 'bg-amber-600 hover:bg-amber-500'
                        : 'bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500'
                    }`}
                  >
                    <Send className="h-3.5 w-3.5" />
                    {busyAction === 'message'
                      ? 'Enviando...'
                      : replyMode === 'nota_interna'
                        ? 'Salvar nota interna'
                        : 'Enviar resposta'}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>

      {/* Create Ticket Modal */}
      {newTicketOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-ticket-modal-title"
        >
          <div className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="new-ticket-modal-title"
                  className="text-lg font-semibold text-slate-900 dark:text-white"
                >
                  Abrir novo chamado
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  O prazo de SLA e a pontuação em XP são definidos automaticamente pela prioridade.
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar modal"
                onClick={() => setNewTicketOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateTicket} className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Assunto do chamado
                </span>
                <input
                  type="text"
                  required
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  placeholder="Ex.: Erro ao conectar sessão WhatsApp no setor comercial"
                  maxLength={140}
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Empresa / Tenant
                  </span>
                  <input
                    type="text"
                    required
                    value={newTenant}
                    onChange={(e) => setNewTenant(e.target.value)}
                    placeholder="Ex.: Clínica Saúde Total"
                    maxLength={90}
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Nome do contato
                  </span>
                  <input
                    type="text"
                    value={newContact}
                    onChange={(e) => setNewContact(e.target.value)}
                    placeholder="Ex.: Mariana Souza"
                    maxLength={80}
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Canal
                  </span>
                  <select
                    value={newChannel}
                    onChange={(e) => setNewChannel(e.target.value as SupportTicketChannel)}
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    {SUPPORT_TICKET_CHANNELS.map((ch) => (
                      <option key={ch} value={ch}>
                        {TICKET_CHANNEL_LABELS[ch]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Categoria
                  </span>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as SupportTicketCategory)}
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    {SUPPORT_TICKET_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {TICKET_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Prioridade
                  </span>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as SupportTicketPriority)}
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    {SUPPORT_TICKET_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {TICKET_PRIORITY_LABELS[p]} (+{TICKET_XP_BY_PRIORITY[p]} XP)
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Relato inicial do cliente
                </span>
                <textarea
                  required
                  rows={4}
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Descreva o problema, passos para reproduzir ou impacto no atendimento..."
                  maxLength={2000}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                />
              </label>

              {collaboratorId && (
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={newAssignToMe}
                    onChange={(e) => setNewAssignToMe(e.target.checked)}
                    className="rounded border-slate-300 accent-emerald-600"
                  />
                  Já atribuir este chamado para {collaboratorName ?? 'mim'}
                </label>
              )}

              {newError && (
                <p className="text-xs text-rose-700 dark:text-rose-400">{newError}</p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setNewTicketOpen(false)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busyAction === 'create'}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:hover:bg-emerald-500 disabled:opacity-60 min-h-[40px]"
                >
                  {busyAction === 'create' ? 'Criando...' : 'Criar chamado'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
