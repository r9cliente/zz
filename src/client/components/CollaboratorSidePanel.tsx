import { useEffect, useState, type FormEvent } from 'react';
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
  sanitizeLeadTags,
} from '../../shared/inbox';
import type { NichePreset } from '../../shared/niches';
import type { AgentTeamMember } from '../../shared/agentPlatform';
import type { CustomLeadField } from '../../shared/customLeadFields';
import type { CustomLeadFieldWritePayload } from '../api';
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

  const [summaryText, setSummaryText] = useState<string | null>(null);
  const [summaryLive, setSummaryLive] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [showPixForm, setShowPixForm] = useState(false);
  const [pixDesc, setPixDesc] = useState(`Entrada / 1ª Parcela — ${activeNiche.name}`);
  const [pixAmount, setPixAmount] = useState(
    String(Math.max(100, Math.round(lead.creditAmount / Math.max(lead.termMonths, 1)))),
  );
  const [pixDueDate, setPixDueDate] = useState('2026-12-22');
  const [sendingPix, setSendingPix] = useState(false);
  const [pixFeedback, setPixFeedback] = useState<string | null>(null);

  useEffect(() => {
    setAssignee(lead.assignee ?? '');
    setFollowUpAt(lead.followUpAt ?? '');
    setNotes(lead.notes);
    setCustomTagInput('');
    setSummaryText(null);
    setPixFeedback(null);
    setShowPixForm(false);
    setPixAmount(String(Math.max(100, Math.round(lead.creditAmount / Math.max(lead.termMonths, 1)))));
  }, [lead.id, lead.assignee, lead.followUpAt, lead.notes, lead.creditAmount, lead.termMonths]);

  const activeTags = lead.tags ?? [];
  const customTags = activeTags.filter(
    (t) =>
      t.trim().toLowerCase() !== 'perdido' &&
      !COLLABORATOR_DEFAULT_TAGS.some((def) => def.toLowerCase() === t.trim().toLowerCase()),
  );
  const leadLost = isLeadLost(lead);

  const handleCopy = async (key: string, value: string) => {
    if (!value.trim()) return;
    try {
      await navigator.clipboard?.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1500);
    } catch {
      // ignore clipboard errors silently
    }
  };

  const handleToggleTag = async (tag: string) => {
    const nextTags = activeTags.includes(tag)
      ? activeTags.filter((t) => t !== tag)
      : sanitizeLeadTags([...activeTags, tag]);
    await onUpdateLead(lead.id, { tags: nextTags });
  };

  const handleAddCustomTag = async () => {
    const clean = customTagInput.trim();
    if (!clean) return;
    const nextTags = sanitizeLeadTags([...activeTags, clean]);
    setCustomTagInput('');
    await onUpdateLead(lead.id, { tags: nextTags });
  };

  const handleAssumeConversation = async () => {
    const resolved = operatorName || 'Atendente';
    setAssignee(resolved);
    await onUpdateLead(lead.id, { assignee: resolved, aiPaused: true });
  };

  const handleSaveDetails = async (e: FormEvent) => {
    e.preventDefault();
    setSavingMeta(true);
    try {
      await onUpdateLead(lead.id, {
        assignee: assignee.trim(),
        followUpAt: followUpAt.trim(),
        notes: notes.trim(),
      });
      setSavedFlag(true);
      setTimeout(() => setSavedFlag(false), 1800);
    } finally {
      setSavingMeta(false);
    }
  };

  const handleSummarize = async () => {
    setSummarizing(true);
    try {
      const res = await onRequestSummary(lead.id);
      setSummaryText(res.text);
      setSummaryLive(res.usedLiveAi);
    } finally {
      setSummarizing(false);
    }
  };

  const handleSendPix = async (e: FormEvent) => {
    e.preventDefault();
    const numeric = Number(pixAmount);
    if (!pixDesc.trim() || !Number.isFinite(numeric) || numeric <= 0) return;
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
      setPixFeedback('Cobrança PIX gerada e enviada na conversa.');
    } catch (err) {
      setPixFeedback(err instanceof Error ? err.message : 'Erro ao enviar PIX.');
    } finally {
      setSendingPix(false);
    }
  };

  return (
    <aside
      aria-label="Painel do colaborador"
      className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200 text-xs"
    >
      {/* AI Copilot Summary */}
      <div className="p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
            <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
            Resumo Copiloto IA
          </span>
          <button
            type="button"
            disabled={summarizing}
            onClick={() => void handleSummarize()}
            className="px-2.5 py-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            {summarizing ? 'Resumindo...' : summaryText ? 'Atualizar' : 'Resumir conversa'}
          </button>
        </div>

        {summaryText ? (
          <div className="p-2.5 rounded-md bg-slate-50 border border-slate-200 text-slate-700 leading-relaxed whitespace-pre-line">
            {summaryText}
            <div className="mt-2 pt-1.5 border-t border-slate-200/80 flex items-center justify-between gap-2">
              <span className="text-[10px] text-slate-400">
                {summaryLive ? 'Gerado pela IA ativa do tenant' : 'Resumo contextual rápido'}
              </span>
              <button
                type="button"
                onClick={() => void handleCopy('summary', summaryText)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:underline cursor-pointer"
              >
                {copiedKey === 'summary' ? (
                  <>
                    <Check className="w-3 h-3" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    Copiar resumo
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-slate-500">
            Gere um briefing rápido em 3 tópicos com interesse, objeções e próximo passo comercial.
          </p>
        )}
      </div>

      {/* Custom Lead Fields: Filled & Open + Inline Creator */}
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

      {/* Quick PIX Billing in Chat */}
      <div className="p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
            <Receipt className="w-3.5 h-3.5 text-emerald-700" />
            Cobrança PIX no Chat
          </span>
          <button
            type="button"
            onClick={() => setShowPixForm((prev) => !prev)}
            className="px-2.5 py-1 text-[11px] font-medium text-white bg-emerald-700 rounded hover:bg-emerald-800 whitespace-nowrap cursor-pointer"
          >
            {showPixForm ? 'Fechar' : 'Enviar PIX'}
          </button>
        </div>

        {showPixForm && (
          <form onSubmit={(e) => void handleSendPix(e)} className="space-y-2 pt-1">
            <input
              type="text"
              value={pixDesc}
              onChange={(e) => setPixDesc(e.target.value)}
              placeholder="Descrição da cobrança"
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md text-slate-900"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1}
                step="0.01"
                value={pixAmount}
                onChange={(e) => setPixAmount(e.target.value)}
                placeholder="Valor R$"
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md text-slate-900"
              />
              <input
                type="date"
                value={pixDueDate}
                onChange={(e) => setPixDueDate(e.target.value)}
                className="w-full px-2 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md text-slate-900"
              />
            </div>
            <button
              type="submit"
              disabled={sendingPix}
              className="w-full py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
            >
              {sendingPix ? 'Gerando PIX...' : 'Gerar e enviar na conversa'}
            </button>
          </form>
        )}

        {pixFeedback && (
          <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2.5 py-1.5">
            {pixFeedback}
          </p>
        )}

        {leadInvoices.length > 0 && (
          <ul className="space-y-1.5 pt-1">
            {leadInvoices.slice(0, 3).map((inv) => (
              <li
                key={inv.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <FileText className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="font-mono text-[11px] text-slate-700 truncate">{inv.id}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] font-medium ${
                        inv.status === 'pago' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {inv.status === 'pago'
                        ? inv.paidVia === 'pix_webhook'
                          ? 'Pago · PIX Webhook'
                          : 'Pago'
                        : 'Aguardando PIX'}
                    </span>
                    {inv.status !== 'pago' && inv.pixCode && (
                      <button
                        type="button"
                        onClick={() => void handleCopy(`pix-${inv.id}`, inv.pixCode)}
                        className="text-[10px] font-medium text-emerald-700 hover:underline cursor-pointer"
                      >
                        {copiedKey === `pix-${inv.id}` ? 'PIX copiado' : 'Copiar PIX'}
                      </button>
                    )}
                  </div>
                </div>
                <span className="font-mono tabular-nums font-medium text-slate-900 shrink-0">
                  {formatBRL(inv.amount)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Tags + Commercial Status */}
      <div className="p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
            <Tag className="w-3.5 h-3.5 text-slate-500" />
            Etiquetas &amp; Status
          </span>
          <button
            type="button"
            onClick={() => void onUpdateLead(lead.id, { tags: toggleLeadLostTag(activeTags, !leadLost) })}
            className={`px-2 py-0.5 text-[11px] font-medium rounded border whitespace-nowrap cursor-pointer ${
              leadLost
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                : 'bg-white border-slate-300 text-rose-700 hover:bg-rose-50'
            }`}
          >
            {leadLost ? 'Reabrir Lead' : 'Marcar Perdido'}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {COLLABORATOR_DEFAULT_TAGS.map((tag) => {
            const active = activeTags.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={active}
                onClick={() => void handleToggleTag(tag)}
                className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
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
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100 cursor-pointer"
            >
              <span>{tag}</span>
              <X className="w-3 h-3" />
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 pt-0.5">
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
            className="flex-1 min-w-0 px-2 py-1 text-[11px] bg-white border border-slate-300 rounded text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
          <button
            type="button"
            disabled={!customTagInput.trim()}
            onClick={() => void handleAddCustomTag()}
            aria-label="Adicionar etiqueta personalizada"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 border border-slate-300 rounded hover:bg-slate-200 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            Add
          </button>
        </div>
      </div>

      {/* Assignee, Follow-up & Notes */}
      <form onSubmit={(e) => void handleSaveDetails(e)} className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 whitespace-nowrap">
            <UserCheck className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            Responsável &amp; Follow-up
          </span>
          <button
            type="button"
            title="Assumir este lead para mim"
            onClick={() => void handleAssumeConversation()}
            className="text-[11px] font-medium text-emerald-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Assumir
          </button>
        </div>

        <div className="space-y-1">
          <label htmlFor="collab-assignee" className="block text-[11px] text-slate-600">
            Colaborador responsável
          </label>
          <input
            id="collab-assignee"
            type="text"
            value={assignee}
            onChange={(e) => setAssignee(e.target.value)}
            placeholder="Ex: Carla Souza"
            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="collab-followup" className="flex items-center gap-1 text-[11px] text-slate-600">
            <CalendarClock className="w-3 h-3 text-slate-400" />
            Próximo retorno agendado
          </label>
          <input
            id="collab-followup"
            type="datetime-local"
            value={followUpAt}
            onChange={(e) => setFollowUpAt(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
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
                className="px-2 py-0.5 text-[10px] font-medium text-slate-600 bg-slate-100 border border-slate-200 rounded hover:bg-slate-200 whitespace-nowrap cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
            {followUpAt && (
              <button
                type="button"
                onClick={() => setFollowUpAt('')}
                className="px-2 py-0.5 text-[10px] font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Limpar
              </button>
            )}
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="collab-notes" className="block text-[11px] text-slate-600">
            Observações do lead
          </label>
          <textarea
            id="collab-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Anotações comerciais deste cliente..."
            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <button
          type="submit"
          disabled={savingMeta}
          className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200 disabled:opacity-60 cursor-pointer"
        >
          {savedFlag ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Save className="w-3.5 h-3.5" />}
          {savedFlag ? 'Salvo no CRM' : savingMeta ? 'Salvando...' : 'Salvar dados do lead'}
        </button>
      </form>
    </aside>
  );
}
