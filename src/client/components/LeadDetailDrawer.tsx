import { useEffect, useState, type FormEvent } from 'react';
import {
  Clock,
  FileText,
  History,
  MessageSquare,
  Pause,
  Play,
  Receipt,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { formatBRL, type Invoice, type Lead, type LeadStage } from '../../shared/consortium';
import { isLeadLost, toggleLeadLostTag } from '../../shared/crm';
import { computeLeadSlaStatus, type SlaThresholds } from '../../shared/teamOps';
import type { NichePreset } from '../../shared/niches';
import type { AgentTeamMember } from '../../shared/agentPlatform';
import type { CustomLeadField } from '../../shared/customLeadFields';
import type { CustomLeadFieldWritePayload } from '../api';
import { AnimatedCheckIcon } from './MotionFeedback';
import { LeadCustomFieldsPanel } from './LeadCustomFieldsPanel';
import {
  buildCustomFieldsFromDocCep,
  extractDocCepFromCustomFields,
  LeadDocumentCepFields,
  type LeadDocumentCepValue,
} from './LeadDocumentCepFields';
import { buildLeadDocumentStatus } from '../../shared/handoffAlerts';

interface LeadDetailDrawerProps {
  lead: Lead;
  allLeads?: Lead[];
  activeNiche: NichePreset;
  leadInvoices: Invoice[];
  slaThresholds?: SlaThresholds;
  customFields?: CustomLeadField[];
  agents?: AgentTeamMember[];
  onCreateCustomField?: (payload: CustomLeadFieldWritePayload) => Promise<void>;
  onUpdateCustomField?: (
    fieldId: string,
    patch: Partial<CustomLeadFieldWritePayload>,
  ) => Promise<void>;
  onClose: () => void;
  onUpdateLead: (
    leadId: string,
    patch: Partial<{
      name: string;
      phone: string;
      category: string;
      stage: LeadStage;
      aiPaused: boolean;
      notes: string;
      creditAmount: number;
      termMonths: number;
      tags: string[];
      customFields: Record<string, string>;
    }>,
  ) => Promise<void>;
  onSelectConversation: (leadId: string) => void;
  onCreateQuickInvoice: (payload: {
    leadId: string;
    customerName: string;
    description: string;
    amount: number;
    dueDate: string;
  }) => Promise<void>;
  onDeleteLead: (leadId: string) => Promise<void>;
}

export function LeadDetailDrawer({
  lead,
  allLeads = [],
  activeNiche,
  leadInvoices,
  slaThresholds,
  customFields = [],
  agents = [],
  onCreateCustomField,
  onUpdateCustomField,
  onClose,
  onUpdateLead,
  onSelectConversation,
  onCreateQuickInvoice,
  onDeleteLead,
}: LeadDetailDrawerProps) {
  const slaStatus = computeLeadSlaStatus(lead, slaThresholds);
  const [name, setName] = useState(lead.name);
  const [phone, setPhone] = useState(lead.phone);
  const [category, setCategory] = useState(lead.category);
  const [creditAmount, setCreditAmount] = useState(String(lead.creditAmount));
  const [termMonths, setTermMonths] = useState(String(lead.termMonths));
  const [stage, setStage] = useState<LeadStage>(lead.stage);
  const [notes, setNotes] = useState(lead.notes);
  const [docCep, setDocCep] = useState<LeadDocumentCepValue>(() =>
    extractDocCepFromCustomFields(lead.customFields),
  );
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [showInvoiceForm, setShowInvoiceForm] = useState(false);
  const [invDesc, setInvDesc] = useState(`Entrada / 1ª Parcela — ${activeNiche.name}`);
  const [invAmount, setInvAmount] = useState(
    String(Math.max(100, Math.round(lead.creditAmount / Math.max(lead.termMonths, 1)))),
  );
  const [invDueDate, setInvDueDate] = useState('2026-12-22');
  const [invSubmitting, setInvSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setName(lead.name);
    setPhone(lead.phone);
    setCategory(lead.category);
    setCreditAmount(String(lead.creditAmount));
    setTermMonths(String(lead.termMonths));
    setStage(lead.stage);
    setNotes(lead.notes);
    setDocCep(extractDocCepFromCustomFields(lead.customFields));
    setSavedNotice(false);
    setError(null);
  }, [lead.id, lead.name, lead.phone, lead.category, lead.creditAmount, lead.termMonths, lead.stage, lead.notes, lead.customFields]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const numericCredit = Number(creditAmount);
    const numericTerm = Number(termMonths);
    if (!name.trim() || !phone.trim() || !Number.isFinite(numericCredit) || numericCredit <= 0) {
      setError('Preencha nome, WhatsApp e um valor numérico válido.');
      return;
    }

    const docStatus = buildLeadDocumentStatus(docCep.document);
    if (docStatus.valid === false) {
      setError(`Corrija o documento informado: ${docStatus.label}.`);
      return;
    }

    const nextCustomFields = buildCustomFieldsFromDocCep(docCep, lead.customFields);

    setSaving(true);
    setError(null);
    try {
      await onUpdateLead(lead.id, {
        name: name.trim(),
        phone: phone.trim(),
        category,
        stage,
        creditAmount: numericCredit,
        termMonths: Number.isFinite(numericTerm) && numericTerm >= 1 ? Math.round(numericTerm) : 1,
        notes: notes.trim(),
        customFields: nextCustomFields,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2400);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar alterações do lead.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickInvoice = async (e: FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(invAmount);
    if (!invDesc.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Informe descrição e valor maior que zero para gerar a cobrança PIX.');
      return;
    }
    setInvSubmitting(true);
    setError(null);
    try {
      await onCreateQuickInvoice({
        leadId: lead.id,
        customerName: lead.name,
        description: invDesc.trim(),
        amount: numericAmount,
        dueDate: invDueDate,
      });
      setShowInvoiceForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao emitir cobrança PIX.');
    } finally {
      setInvSubmitting(false);
    }
  };

  const recentMessages = lead.messages.slice(-4);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lead-drawer-title"
      className="fixed inset-0 z-50 bg-slate-950/60 flex justify-end app-backdrop-enter"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-slate-900 w-full max-w-xl h-full border-l border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden shadow-2xl app-drawer-enter-right">
        {/* Drawer header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] font-mono uppercase tracking-wide text-slate-400 dark:text-slate-500">
              Ficha CRM · {lead.id}
            </p>
            <h2 id="lead-drawer-title" className="text-base font-semibold text-slate-900 dark:text-white truncate">
              {lead.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
              {lead.phone} · Última interação: {lead.lastInteraction}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar ficha do lead"
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick actions strip */}
        <div className="px-6 py-3 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onClose();
              onSelectConversation(lead.id);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 whitespace-nowrap cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Abrir Chat WhatsApp
          </button>

          <button
            type="button"
            onClick={() => void onUpdateLead(lead.id, { aiPaused: !lead.aiPaused })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
          >
            {lead.aiPaused ? (
              <Play className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            ) : (
              <Pause className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
            )}
            {lead.aiPaused ? 'Retomar IA' : 'Pausar IA'}
          </button>

          <button
            type="button"
            onClick={() => setShowInvoiceForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
          >
            <Receipt className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            Gerar PIX
          </button>

          <button
            type="button"
            onClick={() => {
              const nextLost = !isLeadLost(lead);
              void onUpdateLead(lead.id, { tags: toggleLeadLostTag(lead.tags, nextLost) });
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-md whitespace-nowrap cursor-pointer ${
              isLeadLost(lead)
                ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 hover:bg-emerald-100'
                : 'text-rose-700 dark:text-rose-300 bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/40'
            }`}
          >
            {isLeadLost(lead) ? 'Reabrir Lead' : 'Marcar Perdido'}
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {error && (
            <p
              role="alert"
              className="text-xs px-3 py-2 rounded-md bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 app-toast-enter"
            >
              {error}
            </p>
          )}

          {/* Inline quick PIX invoice creator */}
          {showInvoiceForm && (
            <form
              onSubmit={(e) => void handleQuickInvoice(e)}
              className="border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/40 rounded-lg p-4 space-y-3 app-panel-enter"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                  Nova cobrança PIX vinculada ao lead
                </p>
                <button
                  type="button"
                  onClick={() => setShowInvoiceForm(false)}
                  className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6 space-y-1">
                  <label htmlFor="drawer-inv-desc" className="block text-[11px] font-medium text-slate-700 dark:text-slate-300">
                    Descrição
                  </label>
                  <input
                    id="drawer-inv-desc"
                    type="text"
                    value={invDesc}
                    onChange={(e) => setInvDesc(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="sm:col-span-3 space-y-1">
                  <label htmlFor="drawer-inv-val" className="block text-[11px] font-medium text-slate-700 dark:text-slate-300">
                    Valor (R$)
                  </label>
                  <input
                    id="drawer-inv-val"
                    type="number"
                    min={1}
                    step="0.01"
                    value={invAmount}
                    onChange={(e) => setInvAmount(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="sm:col-span-3 space-y-1">
                  <label htmlFor="drawer-inv-due" className="block text-[11px] font-medium text-slate-700 dark:text-slate-300">
                    Vencimento
                  </label>
                  <input
                    id="drawer-inv-due"
                    type="date"
                    value={invDueDate}
                    onChange={(e) => setInvDueDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={invSubmitting}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                >
                  {invSubmitting ? 'Gerando...' : 'Emitir fatura PIX'}
                </button>
              </div>
            </form>
          )}

          {/* Editable CRM fields */}
          <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Dados comerciais &amp; qualificação
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label htmlFor="drawer-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Nome do cliente
                </label>
                <input
                  id="drawer-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="drawer-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  WhatsApp
                </label>
                <input
                  id="drawer-phone"
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="drawer-stage" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Etapa do funil
                </label>
                <select
                  id="drawer-stage"
                  value={stage}
                  onChange={(e) => setStage(e.target.value as LeadStage)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {(Object.entries(activeNiche.stageLabels) as Array<[LeadStage, string]>).map(
                    ([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ),
                  )}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="drawer-cat" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Categoria
                </label>
                <select
                  id="drawer-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {activeNiche.categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="drawer-val" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {activeNiche.valueLabel} (R$)
                </label>
                <input
                  id="drawer-val"
                  type="number"
                  min={1}
                  step="1"
                  value={creditAmount}
                  onChange={(e) => setCreditAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="drawer-term" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Prazo / Parcelas
                </label>
                <input
                  id="drawer-term"
                  type="number"
                  min={1}
                  value={termMonths}
                  onChange={(e) => setTermMonths(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="drawer-notes" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Observações e contexto de negociação
              </label>
              <textarea
                id="drawer-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex: Interesse no produto/serviço principal, prefere contato após 18h..."
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <LeadDocumentCepFields
              value={docCep}
              onChange={setDocCep}
              idPrefix="drawer-lead"
              compact
            />

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => {
                  void onDeleteLead(lead.id).then(onClose);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 dark:text-red-400 hover:underline cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Excluir lead
              </button>

              <button
                type="submit"
                disabled={saving}
                className={`relative inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white rounded-md disabled:opacity-60 cursor-pointer app-press ${
                  savedNotice ? 'bg-emerald-600' : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                {savedNotice ? (
                  <AnimatedCheckIcon size={14} className="text-white" strokeWidth={2.8} />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {savedNotice ? 'Alterações salvas' : saving ? 'Salvando...' : 'Salvar ficha CRM'}
              </button>
            </div>
          </form>

          {/* Custom Lead Fields: Filled & Open + Inline Creator & Multi-Lead Assignment */}
          <div className="border-t border-slate-200 dark:border-slate-800 pt-5">
            <LeadCustomFieldsPanel
              lead={lead}
              allLeads={allLeads.length > 0 ? allLeads : [lead]}
              customFields={customFields}
              agents={agents}
              onSaveLeadCustomFields={(leadId, nextFields) =>
                onUpdateLead(leadId, { customFields: nextFields })
              }
              onCreateCustomField={onCreateCustomField}
              onUpdateCustomField={onUpdateCustomField}
            />
          </div>

          {/* Linked invoices */}
          <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Faturas PIX vinculadas
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {leadInvoices.length}
              </span>
            </div>

            {leadInvoices.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Nenhuma fatura vinculada a este lead ainda.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md">
                {leadInvoices.map((inv) => (
                  <div key={inv.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="font-mono font-medium text-slate-800 dark:text-slate-200">{inv.id}</span>
                        <span
                          className={`font-medium ${
                            inv.status === 'pago'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : inv.status === 'vencido'
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {inv.status === 'pago'
                            ? inv.paidVia === 'pix_webhook'
                              ? 'Pago · PIX Webhook'
                              : 'Pago'
                            : inv.status === 'vencido'
                              ? 'Vencido'
                              : 'Pendente'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">{inv.description}</p>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="font-medium text-slate-900 dark:text-white">{formatBRL(inv.amount)}</div>
                      <div className="text-[11px] text-slate-400 dark:text-slate-500">{inv.dueDate}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent chat snippet */}
          <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Últimas interações WhatsApp
            </h3>
            {recentMessages.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">Sem mensagens registradas ainda.</p>
            ) : (
              <div className="space-y-2">
                {recentMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`p-3 rounded-md border text-xs ${
                      msg.sender === 'cliente'
                        ? 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                        : 'bg-emerald-50/50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/60 text-slate-800 dark:text-emerald-50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {msg.sender === 'cliente'
                          ? lead.name
                          : msg.sender === 'ia'
                            ? 'Assistente IA'
                            : 'Atendente'}
                      </span>
                      <span className="font-mono tabular-nums">{msg.timestamp}</span>
                    </div>
                    <p className="leading-relaxed line-clamp-3">{msg.text}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* SLA Status & Team Activity Timeline */}
          <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                <History className="w-3.5 h-3.5" />
                Histórico da equipe
              </h3>
              {(slaStatus.level === 'ok' ||
                slaStatus.level === 'warning' ||
                slaStatus.level === 'critical') && (
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-mono font-semibold ${
                    slaStatus.level === 'critical'
                      ? 'text-rose-700 dark:text-rose-400'
                      : slaStatus.level === 'warning'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  <Clock className="w-3 h-3" />
                  Aguardando {slaStatus.waitingLabel}
                </span>
              )}
            </div>

            {!lead.activityLog || lead.activityLog.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Nenhuma alteração de equipe registrada ainda. Movimentações de etapa, atribuições e follow-ups aparecerão aqui.
              </p>
            ) : (
              <ol className="space-y-2 border-l-2 border-slate-200 dark:border-slate-700 pl-3.5">
                {lead.activityLog.slice(0, 12).map((item) => (
                  <li key={item.id} className="text-xs space-y-0.5">
                    <p className="text-slate-800 dark:text-slate-200 leading-snug">
                      {item.summary}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      @{item.actor} ·{' '}
                      {new Date(item.at).toLocaleString('pt-BR', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
