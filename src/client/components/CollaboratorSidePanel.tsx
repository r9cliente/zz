import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  CalendarClock,
  Check,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  MessageSquare,
  Plus,
  Receipt,
  Save,
  Sparkles,
  Tag,
  UserCheck,
  UserRound,
  X,
} from 'lucide-react';
import {
  formatBRL,
  type Invoice,
  type Lead,
  type LeadActivityEntry,
  type LeadStage,
} from '../../shared/consortium';
import { isLeadLost, toggleLeadLostTag } from '../../shared/crm';
import {
  buildWhatsAppWebUrl,
  COLLABORATOR_DEFAULT_TAGS,
  computeFollowUpPresetIso,
  computeFutureDateInputValue,
  getLeadAvatarToneIndex,
  getLeadInitials,
  sanitizeLeadTags,
} from '../../shared/inbox';
import { formatLeadActivityTime } from '../../shared/teamChat';
import type { NichePreset } from '../../shared/niches';
import type { AgentTeamMember } from '../../shared/agentPlatform';
import type { CustomLeadField } from '../../shared/customLeadFields';
import { fetchLeadActivityApi, type CustomLeadFieldWritePayload } from '../api';
import { safeCopyToClipboard } from '../utils/clipboard';
import { LeadCustomFieldsPanel } from './LeadCustomFieldsPanel';

export type SidePanelTab = 'detalhes' | 'perfil';

const PROFILE_AVATAR_TONES = [
  'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300',
  'bg-sky-100 text-sky-800 dark:bg-sky-950/80 dark:text-sky-300',
  'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
  'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300',
  'bg-teal-100 text-teal-800 dark:bg-teal-950/80 dark:text-teal-300',
  'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300',
] as const;

interface CollaboratorSidePanelProps {
  lead: Lead;
  allLeads?: Lead[];
  activeNiche: NichePreset;
  leadInvoices: Invoice[];
  operatorName: string;
  customFields?: CustomLeadField[];
  agents?: AgentTeamMember[];
  activeTab?: SidePanelTab;
  onTabChange?: (tab: SidePanelTab) => void;
  onClose?: () => void;
  onDiscussWithTeam?: (lead: Lead) => void;
  onCreateCustomField?: (payload: CustomLeadFieldWritePayload) => Promise<void>;
  onUpdateCustomField?: (
    fieldId: string,
    patch: Partial<CustomLeadFieldWritePayload>,
  ) => Promise<void>;
  onUpdateLead: (
    leadId: string,
    patch: Partial<{
      name: string;
      phone: string;
      category: string;
      creditAmount: number;
      termMonths: number;
      stage: LeadStage;
      aiPaused: boolean;
      assignee: string;
      tags: string[];
      followUpAt: string;
      notes: string;
      customFields: Record<string, string>;
    }>,
  ) => Promise<void>;
  onRequestSummary: (leadId: string) => Promise<{ text: string; usedLiveAi: boolean }>;
  onCreateAndSendPix: (payload: {
    leadId: string;
    customerName: string;
    description: string;
    amount: number;
    dueDate: string;
  }) => Promise<void>;
}

function toDatetimeLocalValue(raw?: string | null): string {
  const s = (raw ?? '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) return s;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function CollaboratorSidePanel({
  lead,
  allLeads = [],
  activeNiche,
  leadInvoices,
  operatorName,
  customFields = [],
  agents = [],
  activeTab,
  onTabChange,
  onClose,
  onDiscussWithTeam,
  onCreateCustomField,
  onUpdateCustomField,
  onUpdateLead,
  onRequestSummary,
  onCreateAndSendPix,
}: CollaboratorSidePanelProps) {
  const [internalTab, setInternalTab] = useState<SidePanelTab>('detalhes');
  const currentTab = activeTab ?? internalTab;
  const setTab = (next: SidePanelTab) => {
    setInternalTab(next);
    onTabChange?.(next);
  };

  // Details form state
  const [assignee, setAssignee] = useState(lead.assignee ?? '');
  const [followUpAt, setFollowUpAt] = useState(() => toDatetimeLocalValue(lead.followUpAt));
  const [notes, setNotes] = useState(lead.notes);
  const [customTagInput, setCustomTagInput] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmLostOpen, setConfirmLostOpen] = useState(false);
  const [updatingLost, setUpdatingLost] = useState(false);

  // Profile edit state
  const [profileName, setProfileName] = useState(lead.name);
  const [profilePhone, setProfilePhone] = useState(lead.phone);
  const [profileCategory, setProfileCategory] = useState(lead.category);
  const [profileAmount, setProfileAmount] = useState(String(lead.creditAmount));
  const [profileTerm, setProfileTerm] = useState(String(lead.termMonths));
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSavedFlag, setProfileSavedFlag] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [activityLog, setActivityLog] = useState<LeadActivityEntry[]>(lead.activityLog ?? []);
  const [loadingActivity, setLoadingActivity] = useState(false);

  // AI Summary & PIX
  const [summaryText, setSummaryText] = useState<string | null>(null);
  const [summaryLive, setSummaryLive] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [showPixForm, setShowPixForm] = useState(false);
  const [pixDesc, setPixDesc] = useState(`Entrada / 1ª Parcela — ${activeNiche.name}`);
  const [pixAmount, setPixAmount] = useState(
    String(Math.max(100, Math.round(lead.creditAmount / Math.max(lead.termMonths, 1)))),
  );
  const [pixDueDate, setPixDueDate] = useState(() => computeFutureDateInputValue(3));
  const [sendingPix, setSendingPix] = useState(false);
  const [pixFeedback, setPixFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [invoiceFilter, setInvoiceFilter] = useState<'todas' | 'pendentes' | 'pagas'>('todas');

  useEffect(() => {
    setAssignee(lead.assignee ?? '');
    setFollowUpAt(toDatetimeLocalValue(lead.followUpAt));
    setNotes(lead.notes);
    setCustomTagInput('');
    setProfileName(lead.name);
    setProfilePhone(lead.phone);
    setProfileCategory(lead.category);
    setProfileAmount(String(lead.creditAmount));
    setProfileTerm(String(lead.termMonths));
    setProfileError(null);
    setProfileSavedFlag(false);
    setActivityLog(lead.activityLog ?? []);
    setSummaryText(null);
    setActionError(null);
    setConfirmLostOpen(false);
    setPixFeedback(null);
    setShowPixForm(false);
    setPixDesc(`Entrada / 1ª Parcela — ${activeNiche.name}`);
    setPixDueDate(computeFutureDateInputValue(3));
    setPixAmount(String(Math.max(100, Math.round(lead.creditAmount / Math.max(lead.termMonths, 1)))));
  }, [
    lead.id,
    lead.name,
    lead.phone,
    lead.category,
    lead.assignee,
    lead.followUpAt,
    lead.notes,
    lead.creditAmount,
    lead.termMonths,
    lead.activityLog,
    activeNiche.name,
  ]);

  // Fetch full activity timeline from server whenever viewing Profile tab
  useEffect(() => {
    if (currentTab !== 'perfil') return;
    let cancelled = false;
    setLoadingActivity(true);
    void fetchLeadActivityApi(lead.id)
      .then((res) => {
        if (!cancelled) setActivityLog(res.activityLog ?? []);
      })
      .catch(() => {
        // fallback to embedded activityLog if present
      })
      .finally(() => {
        if (!cancelled) setLoadingActivity(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentTab, lead.id]);

  const activeTags = lead.tags ?? [];
  const customTags = activeTags.filter(
    (t) =>
      t.trim().toLowerCase() !== 'perdido' &&
      !COLLABORATOR_DEFAULT_TAGS.some((def) => def.toLowerCase() === t.trim().toLowerCase()),
  );
  const leadLost = isLeadLost(lead);
  const avatarTone = PROFILE_AVATAR_TONES[getLeadAvatarToneIndex(lead.id || lead.name)];
  const whatsAppUrl = buildWhatsAppWebUrl(lead.phone);
  const stageLabel = activeNiche.stageLabels[lead.stage] ?? lead.stage;
  const categoryLabel =
    activeNiche.categories.find((c) => c.id === lead.category)?.label ?? lead.category;

  const invoiceSummary = useMemo(() => {
    let paid = 0;
    let pending = 0;
    for (const inv of leadInvoices) {
      if (inv.status === 'pago') paid += 1;
      else pending += 1;
    }
    return { paid, pending };
  }, [leadInvoices]);

  const visibleInvoices = useMemo(() => {
    if (invoiceFilter === 'pagas') return leadInvoices.filter((i) => i.status === 'pago');
    if (invoiceFilter === 'pendentes') return leadInvoices.filter((i) => i.status !== 'pago');
    return leadInvoices;
  }, [leadInvoices, invoiceFilter]);

  const handleCopy = async (key: string, value: string) => {
    if (!value.trim()) return;
    setActionError(null);
    const ok = await safeCopyToClipboard(value);
    if (!ok) {
      setActionError('Não foi possível copiar automaticamente. Selecione o texto manualmente.');
      return;
    }
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((curr) => (curr === key ? null : curr));
    }, 1500);
  };

  const handleToggleTag = async (tag: string) => {
    setActionError(null);
    try {
      const nextTags = activeTags.includes(tag)
        ? activeTags.filter((t) => t !== tag)
        : sanitizeLeadTags([...activeTags, tag]);
      await onUpdateLead(lead.id, { tags: nextTags });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao atualizar etiquetas.');
    }
  };

  const handleAddCustomTag = async () => {
    const clean = customTagInput.trim();
    if (!clean) return;
    setActionError(null);
    try {
      const nextTags = sanitizeLeadTags([...activeTags, clean]);
      setCustomTagInput('');
      await onUpdateLead(lead.id, { tags: nextTags });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao adicionar etiqueta.');
    }
  };

  const handleConfirmLostToggle = async (markLost: boolean) => {
    setUpdatingLost(true);
    setActionError(null);
    try {
      await onUpdateLead(lead.id, { tags: toggleLeadLostTag(activeTags, markLost) });
      setConfirmLostOpen(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao alterar status comercial do lead.');
    } finally {
      setUpdatingLost(false);
    }
  };

  const handleAssumeConversation = async () => {
    const resolved = operatorName || 'Atendente';
    setActionError(null);
    const prev = assignee;
    setAssignee(resolved);
    try {
      await onUpdateLead(lead.id, { assignee: resolved, aiPaused: true });
    } catch (err) {
      setAssignee(prev);
      setActionError(err instanceof Error ? err.message : 'Não foi possível assumir o atendimento.');
    }
  };

  const handleSaveDetails = async (e: FormEvent) => {
    e.preventDefault();
    setSavingMeta(true);
    setActionError(null);
    try {
      await onUpdateLead(lead.id, {
        assignee: assignee.trim(),
        followUpAt: followUpAt.trim(),
        notes: notes.trim(),
      });
      setSavedFlag(true);
      setTimeout(() => setSavedFlag(false), 1800);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao salvar dados do lead.');
    } finally {
      setSavingMeta(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = profileName.trim();
    const cleanPhone = profilePhone.trim();
    const numericAmount = Number(profileAmount);
    const numericTerm = Math.max(1, Math.round(Number(profileTerm)));

    if (cleanName.length < 2) {
      setProfileError('Informe o nome do lead (mínimo 2 caracteres).');
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 10) {
      setProfileError('Informe um telefone válido com DDD.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      setProfileError('Informe um valor válido.');
      return;
    }

    setSavingProfile(true);
    setProfileError(null);
    try {
      await onUpdateLead(lead.id, {
        name: cleanName,
        phone: cleanPhone,
        category: profileCategory,
        creditAmount: numericAmount,
        termMonths: numericTerm,
      });
      setProfileSavedFlag(true);
      window.setTimeout(() => setProfileSavedFlag(false), 1800);
      // Refresh activity log after saving profile
      const res = await fetchLeadActivityApi(lead.id).catch(() => null);
      if (res) setActivityLog(res.activityLog ?? []);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Erro ao salvar perfil do lead.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSummarize = async () => {
    setSummarizing(true);
    setActionError(null);
    try {
      const res = await onRequestSummary(lead.id);
      setSummaryText(res.text);
      setSummaryLive(res.usedLiveAi);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Não foi possível gerar o resumo da conversa.');
    } finally {
      setSummarizing(false);
    }
  };

  const handleSendPix = async (e: FormEvent) => {
    e.preventDefault();
    const numeric = Number(pixAmount);
    if (!pixDesc.trim()) {
      setPixFeedback({ kind: 'error', text: 'Informe uma descrição para a cobrança PIX.' });
      return;
    }
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setPixFeedback({ kind: 'error', text: 'Informe um valor PIX maior que zero.' });
      return;
    }
    if (!pixDueDate.trim()) {
      setPixFeedback({ kind: 'error', text: 'Selecione uma data de vencimento válida.' });
      return;
    }

    setSendingPix(true);
    setPixFeedback(null);
    try {
      await onCreateAndSendPix({
        leadId: lead.id,
        customerName: lead.name,
        description: pixDesc.trim(),
        amount: numeric,
        dueDate: pixDueDate,
      });
      setShowPixForm(false);
      setPixFeedback({ kind: 'success', text: 'Cobrança PIX gerada e enviada na conversa.' });
    } catch (err) {
      setPixFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Erro ao enviar cobrança PIX.',
      });
    } finally {
      setSendingPix(false);
    }
  };

  return (
    <aside
      aria-label="Painel de detalhes e perfil do lead"
      className="flex flex-col min-h-0 h-full text-xs bg-white dark:bg-slate-900"
    >
      {/* Top Panel Tabs: Detalhes | Perfil */}
      <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 bg-white dark:bg-slate-900">
        <div
          role="tablist"
          aria-label="Alternar entre detalhes e perfil do lead"
          className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 flex-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'detalhes'}
            onClick={() => setTab('detalhes')}
            className={`flex-1 inline-flex items-center justify-center gap-1 py-1 px-2 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              currentTab === 'detalhes'
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Receipt className="w-3 h-3" />
            Detalhes
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'perfil'}
            onClick={() => setTab('perfil')}
            className={`flex-1 inline-flex items-center justify-center gap-1 py-1 px-2 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              currentTab === 'perfil'
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <UserRound className="w-3 h-3" />
            Perfil
          </button>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel do lead"
            title="Fechar"
            className="p-1 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white rounded-md cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
        {currentTab === 'perfil' ? (
          <>
            {/* Lead Profile Hero */}
            <div className="px-4 py-4 space-y-3 bg-slate-50/60 dark:bg-slate-950/40">
              <div className="flex items-start gap-3">
                <div
                  aria-hidden="true"
                  className={`w-12 h-12 rounded-full shrink-0 flex items-center justify-center text-sm font-bold ${avatarTone}`}
                >
                  {getLeadInitials(lead.name)}
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {lead.name}
                  </h3>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-mono tabular-nums truncate">{lead.phone}</span>
                    <button
                      type="button"
                      title="Copiar telefone"
                      aria-label="Copiar telefone do lead"
                      onClick={() => void handleCopy('profile-phone', lead.phone)}
                      className="p-0.5 text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer shrink-0"
                    >
                      {copiedKey === 'profile-phone' ? (
                        <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                  <div className="pt-1 flex flex-wrap items-center gap-1.5 text-[10.5px]">
                    <span className="font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 px-1.5 py-0.5 rounded">
                      {stageLabel}
                    </span>
                    <span className="font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 rounded">
                      {categoryLabel}
                    </span>
                    {leadLost && (
                      <span className="font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-1.5 py-0.5 rounded">
                        Perdido
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {whatsAppUrl && (
                  <a
                    href={whatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Abrir WhatsApp
                  </a>
                )}
                {onDiscussWithTeam && (
                  <button
                    type="button"
                    onClick={() => onDiscussWithTeam(lead)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-[11px] font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md whitespace-nowrap cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    Chamar equipe
                  </button>
                )}
              </div>

              {/* Compact Stats */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Valor estimado</p>
                  <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {formatBRL(lead.creditAmount)}
                  </p>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Mensagens</p>
                  <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {lead.messages.length}{' '}
                    <span className="text-[10px] font-normal text-slate-400">
                      · {lead.termMonths}x
                    </span>
                  </p>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Responsável</p>
                  <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                    {lead.assignee || 'Sem resp.'}
                  </p>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">1ª resposta</p>
                  <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {typeof lead.firstResponseTimeMin === 'number'
                      ? `${lead.firstResponseTimeMin} min`
                      : '—'}
                  </p>
                </div>
              </div>
            </div>

            {/* Editable Profile Data */}
            <form onSubmit={(e) => void handleSaveProfile(e)} className="px-4 py-3.5 space-y-2.5">
              <p className="font-semibold text-slate-900 dark:text-slate-100">Dados cadastrais</p>

              {profileError && (
                <p
                  role="alert"
                  className="text-[11px] rounded-md px-2.5 py-1.5 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-800 dark:text-red-200"
                >
                  {profileError}
                </p>
              )}

              <div className="space-y-1">
                <label htmlFor="profile-lead-name" className="block text-[11px] text-slate-600 dark:text-slate-300">
                  Nome completo
                </label>
                <input
                  id="profile-lead-name"
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/50"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="profile-lead-phone" className="block text-[11px] text-slate-600 dark:text-slate-300">
                  Telefone WhatsApp
                </label>
                <input
                  id="profile-lead-phone"
                  type="text"
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/50"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="profile-lead-category" className="block text-[11px] text-slate-600 dark:text-slate-300">
                  Categoria
                </label>
                <select
                  id="profile-lead-category"
                  value={profileCategory}
                  onChange={(e) => setProfileCategory(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/50"
                >
                  {activeNiche.categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label htmlFor="profile-lead-amount" className="block text-[11px] text-slate-600 dark:text-slate-300">
                    Valor (R$)
                  </label>
                  <input
                    id="profile-lead-amount"
                    type="number"
                    min={0}
                    step="0.01"
                    value={profileAmount}
                    onChange={(e) => setProfileAmount(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/50"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="profile-lead-term" className="block text-[11px] text-slate-600 dark:text-slate-300">
                    Prazo (x)
                  </label>
                  <input
                    id="profile-lead-term"
                    type="number"
                    min={1}
                    max={240}
                    value={profileTerm}
                    onChange={(e) => setProfileTerm(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/50"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60 cursor-pointer"
              >
                {profileSavedFlag ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                {profileSavedFlag ? 'Perfil atualizado' : savingProfile ? 'Salvando...' : 'Salvar perfil do lead'}
              </button>
            </form>

            {/* Activity Timeline */}
            <div className="px-4 py-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                  <Activity className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  Histórico do lead
                </span>
                <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500">
                  {activityLog.length}
                </span>
              </div>

              {loadingActivity ? (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Carregando histórico...</p>
              ) : activityLog.length === 0 ? (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Nenhuma movimentação registrada ainda para este lead.
                </p>
              ) : (
                <ol className="space-y-2 border-l border-slate-200 dark:border-slate-700 pl-3 ml-1">
                  {activityLog.slice(0, 15).map((entry) => (
                    <li key={entry.id} className="relative space-y-0.5">
                      <span
                        aria-hidden="true"
                        className="absolute -left-[16.5px] top-1.5 w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-500 ring-2 ring-white dark:ring-slate-900"
                      />
                      <p className="text-[11px] text-slate-800 dark:text-slate-200 leading-snug">
                        {entry.summary}
                      </p>
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 flex items-center gap-1 font-mono">
                        <Clock className="w-2.5 h-2.5" />
                        <span>{formatLeadActivityTime(entry.at)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-sans truncate">{entry.actor}</span>
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </>
        ) : (
          <>
            {/* Compact Opportunity Summary Strip */}
            <div className="px-4 py-3 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Valor da oportunidade</p>
                <p className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatBRL(lead.creditAmount)}{' '}
                  <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                    · {lead.termMonths}x
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setTab('perfil')}
                  className="px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                >
                  Ver perfil
                </button>
                {!lead.assignee && (
                  <button
                    type="button"
                    onClick={() => void handleAssumeConversation()}
                    className="px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 rounded-md hover:bg-emerald-100 dark:hover:bg-emerald-900/60 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Assumir
                  </button>
                )}
              </div>
            </div>

            {actionError && (
              <div
                role="alert"
                className="px-4 py-2.5 bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-200 flex items-start justify-between gap-2 text-[11px]"
              >
                <span>{actionError}</span>
                <button
                  type="button"
                  onClick={() => setActionError(null)}
                  aria-label="Fechar aviso de erro"
                  className="p-0.5 text-red-600 dark:text-red-300 hover:text-red-900 dark:hover:text-white cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* AI Copilot Summary */}
            <div className="px-4 py-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  Resumo IA
                </span>
                <button
                  type="button"
                  disabled={summarizing}
                  onClick={() => void handleSummarize()}
                  className="px-2.5 py-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-md hover:bg-emerald-100 dark:hover:bg-emerald-900/60 whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  {summarizing ? 'Resumindo...' : summaryText ? 'Atualizar' : 'Resumir'}
                </button>
              </div>

              {summaryText ? (
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                  {summaryText}
                  <div className="mt-2 pt-1.5 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      {summaryLive ? 'IA ativa do tenant' : 'Resumo contextual'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopy('summary', summaryText)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      {copiedKey === 'summary' ? (
                        <>
                          <Check className="w-3 h-3" />
                          Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          Copiar
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Gere um briefing em 3 pontos com interesse, objeções e próximo passo.
                </p>
              )}
            </div>

            {/* Quick PIX Billing in Chat */}
            <div className="px-4 py-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    <Receipt className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    Cobrança PIX
                  </span>
                  {leadInvoices.length > 0 && (
                    <p className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                      {invoiceSummary.paid} paga{invoiceSummary.paid === 1 ? '' : 's'} · {invoiceSummary.pending} pendente{invoiceSummary.pending === 1 ? '' : 's'}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowPixForm((prev) => !prev);
                    setPixFeedback(null);
                  }}
                  className="px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {showPixForm ? 'Fechar' : 'Enviar PIX'}
                </button>
              </div>

              {showPixForm && (
                <form onSubmit={(e) => void handleSendPix(e)} className="space-y-2 pt-0.5">
                  <input
                    type="text"
                    value={pixDesc}
                    onChange={(e) => setPixDesc(e.target.value)}
                    placeholder="Descrição da cobrança"
                    aria-label="Descrição da cobrança PIX"
                    className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/50"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={0.01}
                      step="0.01"
                      value={pixAmount}
                      onChange={(e) => setPixAmount(e.target.value)}
                      placeholder="Valor R$"
                      aria-label="Valor da cobrança PIX em reais"
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/50"
                    />
                    <input
                      type="date"
                      value={pixDueDate}
                      onChange={(e) => setPixDueDate(e.target.value)}
                      aria-label="Data de vencimento do PIX"
                      className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/50"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={sendingPix}
                    className="w-full py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                  >
                    {sendingPix ? 'Gerando PIX...' : 'Gerar e enviar na conversa'}
                  </button>
                </form>
              )}

              {pixFeedback && (
                <p
                  role={pixFeedback.kind === 'error' ? 'alert' : 'status'}
                  className={`text-[11px] rounded-md px-2.5 py-1.5 border ${
                    pixFeedback.kind === 'error'
                      ? 'text-red-800 dark:text-red-200 bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900'
                      : 'text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800'
                  }`}
                >
                  {pixFeedback.text}
                </p>
              )}

              {leadInvoices.length === 0 ? (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Nenhuma cobrança emitida para este lead.
                </p>
              ) : (
                <div className="space-y-2">
                  {leadInvoices.length > 1 && (
                    <div
                      role="tablist"
                      aria-label="Filtrar faturas PIX do lead"
                      className="grid grid-cols-3 gap-0.5 p-0.5 rounded-md bg-slate-100 dark:bg-slate-800"
                    >
                      {(
                        [
                          { id: 'todas', label: `Todas (${leadInvoices.length})` },
                          { id: 'pendentes', label: `Pend. (${invoiceSummary.pending})` },
                          { id: 'pagas', label: `Pagas (${invoiceSummary.paid})` },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={invoiceFilter === tab.id}
                          onClick={() => setInvoiceFilter(tab.id)}
                          className={`px-1 py-1 text-[10px] font-medium font-mono tabular-nums rounded cursor-pointer transition-colors whitespace-nowrap ${
                            invoiceFilter === tab.id
                              ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {visibleInvoices.length === 0 ? (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Nenhuma fatura neste filtro.
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                      {visibleInvoices.slice(0, 4).map((inv) => (
                        <li
                          key={inv.id}
                          className="px-2.5 py-2 bg-slate-50/70 dark:bg-slate-950/60 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <FileText className="w-3 h-3 text-slate-400 dark:text-slate-500 shrink-0" />
                              <span className="font-mono text-[11px] font-medium text-slate-800 dark:text-slate-200 truncate">
                                {inv.id}
                              </span>
                            </div>
                            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
                              {formatBRL(inv.amount)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <span
                              className={`font-medium ${
                                inv.status === 'pago'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {inv.status === 'pago'
                                ? inv.paidVia === 'pix_webhook'
                                  ? 'Pago · Webhook'
                                  : 'Pago'
                                : 'Aguardando PIX'}
                            </span>
                            {inv.status !== 'pago' && inv.pixCode && (
                              <button
                                type="button"
                                onClick={() => void handleCopy(`pix-${inv.id}`, inv.pixCode)}
                                className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap cursor-pointer"
                              >
                                {copiedKey === `pix-${inv.id}` ? (
                                  <>
                                    <Check className="w-2.5 h-2.5" />
                                    Copiado
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-2.5 h-2.5" />
                                    Copiar PIX
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* Custom Lead Fields */}
            <LeadCustomFieldsPanel
              lead={lead}
              allLeads={allLeads.length > 0 ? allLeads : [lead]}
              customFields={customFields}
              agents={agents}
              compact
              onSaveLeadCustomFields={(leadId, nextFields) =>
                onUpdateLead(leadId, { customFields: nextFields })
              }
              onCreateCustomField={onCreateCustomField}
              onUpdateCustomField={onUpdateCustomField}
            />

            {/* Tags + Commercial Status */}
            <div className="px-4 py-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                  <Tag className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                  Etiquetas &amp; Status
                </span>
                {leadLost ? (
                  <button
                    type="button"
                    disabled={updatingLost}
                    onClick={() => void handleConfirmLostToggle(false)}
                    className="px-2 py-0.5 text-[11px] font-medium rounded-md border whitespace-nowrap cursor-pointer bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 disabled:opacity-60"
                  >
                    {updatingLost ? 'Reabrindo...' : 'Reabrir'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmLostOpen(true)}
                    className="px-2 py-0.5 text-[11px] font-medium rounded-md border whitespace-nowrap cursor-pointer bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    Marcar Perdido
                  </button>
                )}
              </div>

              {confirmLostOpen && !leadLost && (
                <div
                  role="alertdialog"
                  aria-label="Confirmar marcação como perdido"
                  className="p-2.5 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50/80 dark:bg-rose-950/40 space-y-2 text-[11px]"
                >
                  <p className="text-rose-900 dark:text-rose-200 font-medium leading-snug">
                    Marcar <strong>{lead.name}</strong> como perdido? Isso retira o lead das metas ativas do funil.
                  </p>
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      disabled={updatingLost}
                      onClick={() => setConfirmLostOpen(false)}
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={updatingLost}
                      onClick={() => void handleConfirmLostToggle(true)}
                      className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-medium cursor-pointer disabled:opacity-60"
                    >
                      {updatingLost ? 'Aplicando...' : 'Confirmar'}
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-1">
                {COLLABORATOR_DEFAULT_TAGS.map((tag) => {
                  const active = activeTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={active}
                      onClick={() => void handleToggleTag(tag)}
                      className={`px-2 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                          : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {active ? `✓ ${tag}` : `+ ${tag}`}
                    </button>
                  );
                })}

                {customTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => void handleToggleTag(tag)}
                    title={`Remover etiqueta ${tag}`}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer"
                  >
                    <span>{tag}</span>
                    <X className="w-3 h-3" />
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <label htmlFor="collab-custom-tag" className="sr-only">
                  Adicionar etiqueta personalizada
                </label>
                <input
                  id="collab-custom-tag"
                  type="text"
                  value={customTagInput}
                  onChange={(e) => setCustomTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleAddCustomTag();
                    }
                  }}
                  placeholder="Nova etiqueta..."
                  maxLength={32}
                  className="flex-1 min-w-0 px-2.5 py-1 text-[11px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/50"
                />
                <button
                  type="button"
                  disabled={!customTagInput.trim()}
                  onClick={() => void handleAddCustomTag()}
                  aria-label="Adicionar etiqueta personalizada"
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-45 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  Add
                </button>
              </div>
            </div>

            {/* Assignee, Follow-up & Notes */}
            <form onSubmit={(e) => void handleSaveDetails(e)} className="px-4 py-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                  <UserCheck className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                  Responsável &amp; Follow-up
                </span>
                <button
                  type="button"
                  title="Assumir este lead para mim"
                  onClick={() => void handleAssumeConversation()}
                  className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Assumir
                </button>
              </div>

              <div className="space-y-1">
                <label htmlFor="collab-assignee" className="block text-[11px] text-slate-600 dark:text-slate-300">
                  Responsável
                </label>
                <input
                  id="collab-assignee"
                  type="text"
                  value={assignee}
                  onChange={(e) => setAssignee(e.target.value)}
                  placeholder="Ex: Carla Souza"
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/50"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="collab-followup"
                  className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300"
                >
                  <CalendarClock className="w-3 h-3 text-slate-400 dark:text-slate-500" />
                  Retorno agendado
                </label>
                <input
                  id="collab-followup"
                  type="datetime-local"
                  value={followUpAt}
                  onChange={(e) => setFollowUpAt(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/50"
                />
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      { id: '2h', label: '+2h' },
                      { id: 'amanha_9h', label: 'Amanhã 09h' },
                      { id: '3d', label: '+3 dias' },
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setFollowUpAt(toDatetimeLocalValue(computeFollowUpPresetIso(preset.id)))}
                      className="px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-200 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                  {followUpAt && (
                    <button
                      type="button"
                      onClick={() => setFollowUpAt('')}
                      className="px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                    >
                      Limpar
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="collab-notes" className="block text-[11px] text-slate-600 dark:text-slate-300">
                  Observações
                </label>
                <textarea
                  id="collab-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Anotações comerciais deste cliente..."
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/50"
                />
              </div>

              <button
                type="submit"
                disabled={savingMeta}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-60 cursor-pointer"
              >
                {savedFlag ? (
                  <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {savedFlag ? 'Salvo no CRM' : savingMeta ? 'Salvando...' : 'Salvar dados do lead'}
              </button>
            </form>
          </>
        )}
      </div>
    </aside>
  );
}
