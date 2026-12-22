import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CalendarClock,
  Check,
  Copy,
  FileText,
  Plus,
  Receipt,
  Save,
  Sparkles,
  Tag,
  UserCheck,
  X,
} from 'lucide-react';
import { formatBRL, type Invoice, type Lead, type LeadStage } from '../../shared/consortium';
import { isLeadLost, toggleLeadLostTag } from '../../shared/crm';
import {
  COLLABORATOR_DEFAULT_TAGS,
  computeFollowUpPresetIso,
  computeFutureDateInputValue,
  sanitizeLeadTags,
} from '../../shared/inbox';
import type { NichePreset } from '../../shared/niches';
import type { AgentTeamMember } from '../../shared/agentPlatform';
import type { CustomLeadField } from '../../shared/customLeadFields';
import type { CustomLeadFieldWritePayload } from '../api';
import { safeCopyToClipboard } from '../utils/clipboard';
import { LeadCustomFieldsPanel } from './LeadCustomFieldsPanel';

interface CollaboratorSidePanelProps {
  lead: Lead;
  allLeads?: Lead[];
  activeNiche: NichePreset;
  leadInvoices: Invoice[];
  operatorName: string;
  customFields?: CustomLeadField[];
  agents?: AgentTeamMember[];
  onCreateCustomField?: (payload: CustomLeadFieldWritePayload) => Promise<void>;
  onUpdateCustomField?: (
    fieldId: string,
    patch: Partial<CustomLeadFieldWritePayload>,
  ) => Promise<void>;
  onUpdateLead: (
    leadId: string,
    patch: Partial<{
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

export function CollaboratorSidePanel({
  lead,
  allLeads = [],
  activeNiche,
  leadInvoices,
  operatorName,
  customFields = [],
  agents = [],
  onCreateCustomField,
  onUpdateCustomField,
  onUpdateLead,
  onRequestSummary,
  onCreateAndSendPix,
}: CollaboratorSidePanelProps) {
  const [assignee, setAssignee] = useState(lead.assignee ?? '');
  const [followUpAt, setFollowUpAt] = useState(lead.followUpAt ?? '');
  const [notes, setNotes] = useState(lead.notes);
  const [customTagInput, setCustomTagInput] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmLostOpen, setConfirmLostOpen] = useState(false);
  const [updatingLost, setUpdatingLost] = useState(false);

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
    setFollowUpAt(lead.followUpAt ?? '');
    setNotes(lead.notes);
    setCustomTagInput('');
    setSummaryText(null);
    setActionError(null);
    setConfirmLostOpen(false);
    setPixFeedback(null);
    setShowPixForm(false);
    setPixDesc(`Entrada / 1ª Parcela — ${activeNiche.name}`);
    setPixDueDate(computeFutureDateInputValue(3));
    setPixAmount(String(Math.max(100, Math.round(lead.creditAmount / Math.max(lead.termMonths, 1)))));
  }, [lead.id, lead.assignee, lead.followUpAt, lead.notes, lead.creditAmount, lead.termMonths, activeNiche.name]);

  const activeTags = lead.tags ?? [];
  const customTags = activeTags.filter(
    (t) =>
      t.trim().toLowerCase() !== 'perdido' &&
      !COLLABORATOR_DEFAULT_TAGS.some((def) => def.toLowerCase() === t.trim().toLowerCase()),
  );
  const leadLost = isLeadLost(lead);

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
      aria-label="Painel do colaborador"
      className="divide-y divide-slate-200 dark:divide-slate-800 text-xs"
    >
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
                onClick={() => setFollowUpAt(computeFollowUpPresetIso(preset.id))}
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
    </aside>
  );
}
