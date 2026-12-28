import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Loader2,
  Pin,
  Plus,
  Send,
  StickyNote,
  Trash2,
} from 'lucide-react';
import {
  clearCompletedProfileQuickNotes,
  countPendingProfileQuickNotes,
  createProfileQuickNote,
  deleteProfileQuickNote,
  formatQuickNoteRelativeTime,
  getProfileQuickNotesStorageKey,
  parseProfileQuickNotes,
  prependProfileQuickNote,
  PROFILE_QUICK_NOTES_MAX_LENGTH,
  toggleProfileQuickNoteDone,
  toggleProfileQuickNotePin,
  type ProfileQuickNote,
} from '../../shared/profileQuickNotes';
import { safeCopyToClipboard } from '../utils/clipboard';

interface QuickNoteLeadOption {
  id: string;
  name: string;
  phone: string;
}

interface ProfileQuickNotesSectionProps {
  tenantId?: string | null;
  nowMs: number;
  leads?: QuickNoteLeadOption[];
  onSyncNoteToCrm?: (leadId: string, noteText: string) => Promise<{
    leadId: string;
    leadName: string;
    syncedAt: string;
  }>;
}

function readNotesFromStorage(tenantId?: string | null): ProfileQuickNote[] {
  if (typeof window === 'undefined') return [];
  try {
    return parseProfileQuickNotes(
      window.localStorage.getItem(getProfileQuickNotesStorageKey(tenantId)),
    );
  } catch {
    return [];
  }
}

function writeNotesToStorage(
  tenantId: string | null | undefined,
  notes: readonly ProfileQuickNote[],
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      getProfileQuickNotesStorageKey(tenantId),
      JSON.stringify(notes),
    );
  } catch {
    // Ignore storage quota or private-browsing errors silently.
  }
}

export function ProfileQuickNotesSection({
  tenantId,
  nowMs,
  leads = [],
  onSyncNoteToCrm,
}: ProfileQuickNotesSectionProps) {
  const [expanded, setExpanded] = useState(false);
  const [notes, setNotes] = useState<ProfileQuickNote[]>(() => readNotesFromStorage(tenantId));
  const [draft, setDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [syncingNoteId, setSyncingNoteId] = useState<string | null>(null);
  const [openSyncNoteId, setOpenSyncNoteId] = useState<string | null>(null);
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [syncFeedback, setSyncFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setNotes(readNotesFromStorage(tenantId));
    setDraft('');
  }, [tenantId]);

  useEffect(() => {
    if (!expanded) return;
    const focusTimer = window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(focusTimer);
  }, [expanded]);

  const commitNotes = (next: ProfileQuickNote[]) => {
    setNotes(next);
    writeNotesToStorage(tenantId, next);
  };

  const addDraftNote = () => {
    const created = createProfileQuickNote(draft);
    if (!created) return;
    commitNotes(prependProfileQuickNote(notes, created));
    setDraft('');
    textareaRef.current?.focus();
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    addDraftNote();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      addDraftNote();
    }
  };

  const handleCopyNote = (note: ProfileQuickNote) => {
    void safeCopyToClipboard(note.text).then((ok) => {
      if (!ok) return;
      setCopiedId(note.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === note.id ? null : prev));
      }, 1500);
    });
  };

  const handleSyncNoteToLead = async (note: ProfileQuickNote) => {
    if (!onSyncNoteToCrm || !selectedLeadId) return;
    setSyncingNoteId(note.id);
    setSyncFeedback(null);
    try {
      const res = await onSyncNoteToCrm(selectedLeadId, note.text);
      const next = notes.map((item) =>
        item.id === note.id
          ? {
              ...item,
              syncedLeadId: res.leadId,
              syncedLeadName: res.leadName,
              syncedAt: res.syncedAt,
            }
          : item,
      );
      commitNotes(next);
      setOpenSyncNoteId(null);
      setSyncFeedback({
        kind: 'ok',
        text: `Nota sincronizada no CRM de ${res.leadName}.`,
      });
    } catch (err) {
      setSyncFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Falha ao sincronizar nota com o CRM.',
      });
    } finally {
      setSyncingNoteId(null);
    }
  };

  const pendingCount = countPendingProfileQuickNotes(notes);
  const completedCount = notes.length - pendingCount;
  const canSave = draft.trim().length > 0;

  return (
    <section
      data-testid="profile-quick-notes-section"
      className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 overflow-hidden"
    >
      <button
        type="button"
        data-testid="profile-quick-notes-toggle"
        aria-expanded={expanded}
        aria-controls="profile-quick-notes-panel"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-100/80 dark:hover:bg-slate-900/60 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-500/25">
            <StickyNote className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
              Anotações rápidas
              {pendingCount > 0 && (
                <span
                  data-testid="profile-quick-notes-count"
                  className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-mono tabular-nums font-bold normal-case tracking-normal bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80"
                >
                  {pendingCount}
                </span>
              )}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {pendingCount > 0
                ? `${pendingCount} ${pendingCount === 1 ? 'lembrete pendente' : 'lembretes pendentes'} de follow-up`
                : 'Registrar lembretes imediatos de follow-up'}
            </p>
          </div>
        </div>
        <ChevronDown
          aria-hidden="true"
          className={`w-4 h-4 shrink-0 text-slate-400 dark:text-slate-500 transition-transform duration-200 ${
            expanded ? 'rotate-180 text-emerald-600 dark:text-emerald-400' : ''
          }`}
        />
      </button>

      {expanded && (
        <div
          id="profile-quick-notes-panel"
          data-testid="profile-quick-notes-panel"
          className="px-4 pb-4 pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-3 bg-white/80 dark:bg-slate-900/40 app-panel-enter"
        >
          <form onSubmit={handleSubmit} className="space-y-2">
            <textarea
              ref={textareaRef}
              data-testid="profile-quick-notes-input"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={2}
              maxLength={PROFILE_QUICK_NOTES_MAX_LENGTH}
              placeholder="Ex.: Retornar cliente sobre renovação amanhã às 10h..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/80 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 resize-y min-h-[58px]"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                Ctrl+Enter para salvar ·{' '}
                <span className="font-mono tabular-nums">
                  {draft.length}/{PROFILE_QUICK_NOTES_MAX_LENGTH}
                </span>
              </span>
              <button
                type="submit"
                data-testid="profile-quick-notes-add-btn"
                disabled={!canSave}
                className="inline-flex h-7 items-center gap-1 px-2.5 rounded-md text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Salvar nota
              </button>
            </div>
          </form>

          {syncFeedback && (
            <p
              role={syncFeedback.kind === 'err' ? 'alert' : 'status'}
              data-testid="profile-quick-note-sync-feedback"
              className={`text-[11px] rounded-md px-2.5 py-1.5 border font-medium ${
                syncFeedback.kind === 'ok'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
                  : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
              }`}
            >
              {syncFeedback.text}
            </p>
          )}

          {notes.length === 0 ? (
            <p
              data-testid="profile-quick-notes-empty"
              className="text-[11px] text-slate-500 dark:text-slate-400 text-center py-2.5 px-3 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40"
            >
              Nenhum lembrete salvo ainda neste workspace.
            </p>
          ) : (
            <ul
              data-testid="profile-quick-notes-list"
              className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5"
            >
              {notes.map((note) => (
                <li
                  key={note.id}
                  data-testid="profile-quick-note-item"
                  className={`group flex items-start gap-2.5 rounded-lg border px-2.5 py-2 transition-colors ${
                    note.done
                      ? 'border-slate-200/80 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/60'
                      : note.pinned
                        ? 'border-amber-200 dark:border-amber-800/70 bg-amber-50/50 dark:bg-amber-950/25'
                        : 'border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-950/60'
                  }`}
                >
                  <button
                    type="button"
                    data-testid="profile-quick-note-toggle"
                    aria-label={note.done ? 'Reabrir lembrete' : 'Marcar como concluído'}
                    aria-pressed={note.done}
                    onClick={() => commitNotes(toggleProfileQuickNoteDone(notes, note.id))}
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors cursor-pointer ${
                      note.done
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-emerald-500'
                    }`}
                  >
                    {note.done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-xs leading-snug whitespace-pre-wrap break-words ${
                        note.done
                          ? 'line-through text-slate-500 dark:text-slate-400'
                          : 'text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {note.text}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      <span>{formatQuickNoteRelativeTime(note.createdAt, nowMs)}</span>
                      {note.pinned && (
                        <span className="font-sans font-semibold text-amber-700 dark:text-amber-400">
                          · Fixada
                        </span>
                      )}
                      {note.syncedLeadName && (
                        <span
                          data-testid="profile-quick-note-synced-badge"
                          className="font-sans font-semibold text-emerald-700 dark:text-emerald-400"
                        >
                          · No CRM ({note.syncedLeadName})
                        </span>
                      )}
                    </p>
                    {openSyncNoteId === note.id && onSyncNoteToCrm && leads.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <select
                          aria-label="Selecionar lead para sincronizar nota"
                          data-testid="profile-quick-note-lead-select"
                          value={selectedLeadId}
                          onChange={(e) => setSelectedLeadId(e.target.value)}
                          className="h-7 flex-1 min-w-[140px] rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-[11px] text-slate-800 dark:text-slate-100"
                        >
                          {leads.map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.name} ({l.phone})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          data-testid="profile-quick-note-sync-confirm"
                          disabled={syncingNoteId === note.id || !selectedLeadId}
                          onClick={() => void handleSyncNoteToLead(note)}
                          className="inline-flex h-7 items-center gap-1 px-2.5 rounded-md text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                        >
                          {syncingNoteId === note.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Send className="w-3 h-3" />
                          )}
                          Enviar
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      data-testid="profile-quick-note-pin"
                      aria-label={note.pinned ? 'Desafixar nota' : 'Fixar nota'}
                      title={note.pinned ? 'Desafixar' : 'Fixar no topo'}
                      onClick={() => commitNotes(toggleProfileQuickNotePin(notes, note.id))}
                      className={`h-6 w-6 inline-flex items-center justify-center rounded transition-colors cursor-pointer ${
                        note.pinned
                          ? 'text-amber-600 dark:text-amber-400 hover:bg-amber-100/70 dark:hover:bg-amber-900/40'
                          : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Pin className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      aria-label="Copiar nota"
                      title="Copiar"
                      onClick={() => handleCopyNote(note)}
                      className="h-6 w-6 inline-flex items-center justify-center rounded text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      {copiedId === note.id ? (
                        <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                    {onSyncNoteToCrm && leads.length > 0 && (
                      <button
                        type="button"
                        data-testid="profile-quick-note-sync-btn"
                        aria-label="Sincronizar nota com CRM"
                        title="Enviar nota para um lead no CRM"
                        onClick={() => {
                          if (openSyncNoteId === note.id) {
                            setOpenSyncNoteId(null);
                            return;
                          }
                          setOpenSyncNoteId(note.id);
                          setSelectedLeadId(note.syncedLeadId || leads[0]?.id || '');
                        }}
                        className={`h-6 w-6 inline-flex items-center justify-center rounded transition-colors cursor-pointer ${
                          note.syncedLeadId
                            ? 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                            : 'text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Send className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid="profile-quick-note-delete"
                      aria-label="Excluir nota"
                      title="Excluir"
                      onClick={() => commitNotes(deleteProfileQuickNote(notes, note.id))}
                      className="h-6 w-6 inline-flex items-center justify-center rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {notes.length > 0 && (
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-800/80 text-[10.5px] text-slate-500 dark:text-slate-400">
              <span className="font-mono tabular-nums">
                {pendingCount} pendente(s) · {notes.length} total
              </span>
              {completedCount > 0 && (
                <button
                  type="button"
                  data-testid="profile-quick-notes-clear-done"
                  onClick={() => commitNotes(clearCompletedProfileQuickNotes(notes))}
                  className="font-medium text-slate-600 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 hover:underline cursor-pointer"
                >
                  Limpar concluídas ({completedCount})
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
