import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { OrangeMascot } from './BrandMascots';
import {
  AlertCircle,
  Check,
  CheckCheck,
  Clock,
  Copy,
  Download,
  FileText,
  Layers,
  Loader2,
  MessageSquare,
  PenLine,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  User,
  Wand2,
  X,
} from 'lucide-react';
import type { Lead } from '../../shared/consortium';
import type { NichePreset } from '../../shared/niches';
import {
  NICHE_AI_PROMPT_SUGGESTIONS,
  TEMPLATE_CATEGORY_LABELS,
  TEMPLATE_TONE_LABELS,
  buildDefaultVariableValues,
  extractTemplateVariables,
  filterTemplateGallery,
  getCategoriesForNiche,
  getTemplatesForTenant,
  renderWhatsAppTemplate,
  validateCustomTemplateInput,
  type TemplateCategory,
  type TemplateTone,
  type WhatsAppMessageTemplate,
} from '../../shared/messageTemplates';
import {
  computeTemplateOpsMetrics,
  exportTemplatesToCsv,
} from '../../shared/studioHardening';
import { downloadCsvFile } from '../../shared/integrationsHardening';
import { safeCopyToClipboard } from '../utils/clipboard';

interface MessageTemplatesGalleryViewProps {
  activeNiche: Pick<NichePreset, 'id' | 'name' | 'sector' | 'tagline'>;
  companyName: string;
  leads: Lead[];
  whatsappConnected: boolean;
  customTemplates: WhatsAppMessageTemplate[];
  onSaveCustomTemplates: (templates: WhatsAppMessageTemplate[]) => Promise<void>;
  onGenerateAiTemplate: (payload: {
    brief: string;
    tone: TemplateTone;
    category?: TemplateCategory;
  }) => Promise<{ template: WhatsAppMessageTemplate; modelUsed: string }>;
  onSendToLead: (leadId: string, text: string) => Promise<void>;
  onOpenLeadConversation?: (leadId: string) => void;
}

function renderWhatsAppFormattedText(text: string): ReactNode[] {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\*[^*\n]+\*)/g);
    return (
      <span key={lineIdx} className="block min-h-[1.1em]">
        {parts.map((part, partIdx) => {
          if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
            return (
              <strong key={partIdx} className="font-semibold text-slate-950 dark:text-white">
                {part.slice(1, -1)}
              </strong>
            );
          }
          return <span key={partIdx}>{part}</span>;
        })}
      </span>
    );
  });
}

const TONE_OPTIONS: Array<{ id: TemplateTone; label: string }> = [
  { id: 'consultivo', label: 'Consultivo' },
  { id: 'direto', label: 'Objetivo' },
  { id: 'acolhedor', label: 'Acolhedor' },
  { id: 'formal', label: 'Formal' },
];

export function MessageTemplatesGalleryView({
  activeNiche,
  companyName,
  leads,
  whatsappConnected,
  customTemplates,
  onSaveCustomTemplates,
  onGenerateAiTemplate,
  onSendToLead,
  onOpenLeadConversation,
}: MessageTemplatesGalleryViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<TemplateCategory | 'todas'>('todas');
  const [sourceFilter, setSourceFilter] = useState<'todos' | 'custom' | 'ai'>('todos');
  const [search, setSearch] = useState('');
  const [selectedCustomIds, setSelectedCustomIds] = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [selectedLeadId, setSelectedLeadId] = useState<string>(leads[0]?.id ?? '');
  const [variableValues, setVariableValues] = useState<Record<string, string>>({});
  const [manualOverride, setManualOverride] = useState<string | null>(null);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
    leadId?: string;
  } | null>(null);

  // AI + Manual Template Creator state
  const [aiBrief, setAiBrief] = useState('');
  const [aiTone, setAiTone] = useState<TemplateTone>('consultivo');
  const [aiPreferredCategory, setAiPreferredCategory] = useState<TemplateCategory | 'auto'>('auto');
  const [aiGenerating, setAiGenerating] = useState(false);
  const [creatorError, setCreatorError] = useState<string | null>(null);
  const [draftMode, setDraftMode] = useState<'closed' | 'ai_review' | 'manual'>('closed');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftCategory, setDraftCategory] = useState<TemplateCategory>('boas_vindas');
  const [draftTiming, setDraftTiming] = useState('');
  const [draftRecommendedUse, setDraftRecommendedUse] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [draftAiGenerated, setDraftAiGenerated] = useState(false);
  const [draftVariables, setDraftVariables] = useState<WhatsAppMessageTemplate['variables']>([]);
  const [savingDraft, setSavingDraft] = useState(false);

  const nicheCategories = useMemo(
    () => getCategoriesForNiche(activeNiche.id),
    [activeNiche.id],
  );

  // Strict tenant-relational list: ONLY templates matching the active tenant's niche + its own custom templates
  const tenantTemplates = useMemo(
    () => getTemplatesForTenant(activeNiche.id, customTemplates),
    [activeNiche.id, customTemplates],
  );

  const tenantCustomTemplates = useMemo(
    () => tenantTemplates.filter((t) => t.isCustom),
    [tenantTemplates],
  );
  const builtInCount = tenantTemplates.length - tenantCustomTemplates.length;

  const tenantAiTemplates = useMemo(
    () => tenantCustomTemplates.filter((t) => t.aiGenerated),
    [tenantCustomTemplates],
  );

  const metrics = useMemo(
    () => computeTemplateOpsMetrics(tenantTemplates),
    [tenantTemplates],
  );
  const hasFilters =
    Boolean(search.trim()) || sourceFilter !== 'todos' || categoryFilter !== 'todas';

  const availableCategories = useMemo(() => {
    const present = new Set(tenantTemplates.map((t) => t.category));
    return nicheCategories.filter((cat) => present.has(cat));
  }, [tenantTemplates, nicheCategories]);

  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<TemplateCategory, number>> = {};
    for (const tpl of tenantTemplates) {
      if (sourceFilter === 'custom' && !tpl.isCustom) continue;
      if (sourceFilter === 'ai' && !tpl.aiGenerated) continue;
      counts[tpl.category] = (counts[tpl.category] ?? 0) + 1;
    }
    return counts;
  }, [tenantTemplates, sourceFilter]);

  const filteredTemplates = useMemo(() => {
    const base = filterTemplateGallery(tenantTemplates, {
      nicheId: activeNiche.id,
      category: categoryFilter,
      search,
      onlyCustom: sourceFilter === 'custom' || sourceFilter === 'ai',
    });
    if (sourceFilter === 'ai') return base.filter((t) => t.aiGenerated);
    return base;
  }, [tenantTemplates, activeNiche.id, categoryFilter, search, sourceFilter]);

  const selectedTemplate = useMemo(
    () =>
      filteredTemplates.find((t) => t.id === selectedTemplateId) ??
      tenantTemplates.find((t) => t.id === selectedTemplateId) ??
      filteredTemplates[0] ??
      tenantTemplates[0] ??
      null,
    [filteredTemplates, tenantTemplates, selectedTemplateId],
  );

  const selectedLead = useMemo(
    () => leads.find((l) => l.id === selectedLeadId) ?? leads[0] ?? null,
    [leads, selectedLeadId],
  );

  // Reset filters & selection cleanly when the active tenant niche changes
  useEffect(() => {
    setCategoryFilter('todas');
    setSourceFilter('todos');
    setSearch('');
    setDraftCategory(nicheCategories[0] ?? 'boas_vindas');
    setAiPreferredCategory('auto');
    setDraftMode('closed');
    setCreatorError(null);
  }, [activeNiche.id, nicheCategories]);

  useEffect(() => {
    if (selectedTemplate && selectedTemplate.id !== selectedTemplateId) {
      setSelectedTemplateId(selectedTemplate.id);
    }
  }, [selectedTemplate, selectedTemplateId]);

  useEffect(() => {
    if (!selectedLead && leads[0]) {
      setSelectedLeadId(leads[0].id);
    }
  }, [leads, selectedLead]);

  useEffect(() => {
    if (!selectedTemplate) return;
    setVariableValues(
      buildDefaultVariableValues(selectedTemplate, {
        companyName,
        lead: selectedLead,
      }),
    );
    setManualOverride(null);
  }, [selectedTemplate?.id, selectedLead?.id, companyName]);

  const renderedText = useMemo(() => {
    if (manualOverride !== null) return manualOverride;
    if (!selectedTemplate) return '';
    return renderWhatsAppTemplate(selectedTemplate.body, variableValues);
  }, [manualOverride, selectedTemplate, variableValues]);

  const detectedDraftVars = useMemo(() => extractTemplateVariables(draftBody), [draftBody]);

  const quickSuggestions = NICHE_AI_PROMPT_SUGGESTIONS[activeNiche.id] ?? [];

  const handleCopyText = async (text: string, id: string) => {
    const ok = await safeCopyToClipboard(text);
    if (ok) {
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } else {
      setFeedback({
        type: 'error',
        text: 'Não foi possível copiar automaticamente. Selecione o texto da prévia.',
      });
    }
  };

  const handleSendToSelectedLead = async () => {
    if (!selectedLead) {
      setFeedback({
        type: 'error',
        text: 'Cadastre ou selecione um contato para enviar este modelo.',
      });
      return;
    }
    const textToSend = renderedText.trim();
    if (!textToSend) return;
    setSending(true);
    setFeedback(null);
    try {
      await onSendToLead(selectedLead.id, textToSend);
      setFeedback({
        type: 'success',
        text: whatsappConnected
          ? `Mensagem enviada via WhatsApp para ${selectedLead.name}.`
          : `Mensagem registrada na conversa de ${selectedLead.name} (conecte o WhatsApp para disparo real).`,
        leadId: selectedLead.id,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao enviar mensagem.',
      });
    } finally {
      setSending(false);
    }
  };

  const handleGenerateWithAi = async (briefOverride?: string) => {
    const promptText = (briefOverride ?? aiBrief).trim();
    if (promptText.length < 5) {
      setCreatorError('Escreva pelo menos uma frase curta descrevendo a mensagem desejada.');
      return;
    }
    if (briefOverride) {
      setAiBrief(briefOverride);
    }
    setAiGenerating(true);
    setCreatorError(null);
    try {
      const res = await onGenerateAiTemplate({
        brief: promptText,
        tone: aiTone,
        category: aiPreferredCategory === 'auto' ? undefined : aiPreferredCategory,
      });
      setDraftTitle(res.template.title);
      setDraftCategory(res.template.category);
      setDraftTiming(res.template.timingHint);
      setDraftRecommendedUse(res.template.recommendedUse);
      setDraftBody(res.template.body);
      setDraftVariables(res.template.variables);
      setDraftAiGenerated(true);
      setDraftMode('ai_review');
    } catch (err) {
      setCreatorError(
        err instanceof Error
          ? err.message
          : 'Não foi possível gerar o modelo com IA agora. Verifique sua chave Gemini.',
      );
    } finally {
      setAiGenerating(false);
    }
  };

  const handleOpenManualCreator = () => {
    setCreatorError(null);
    setDraftTitle('');
    setDraftCategory(nicheCategories[0] ?? 'boas_vindas');
    setDraftTiming('Envio sob demanda no WhatsApp');
    setDraftRecommendedUse(`Modelo criado manualmente para ${activeNiche.name}.`);
    setDraftBody(
      `Olá *{{cliente}}*, aqui é da *{{empresa}}*.\n\nEscreva aqui a mensagem ideal para seus contatos usando {{variaveis}} quando quiser personalizar.`,
    );
    setDraftVariables([]);
    setDraftAiGenerated(false);
    setDraftMode('manual');
  };

  const handleSaveDraftTemplate = async () => {
    setCreatorError(null);
    const check = validateCustomTemplateInput({
      title: draftTitle,
      nicheId: activeNiche.id,
      audience: activeNiche.id,
      category: draftCategory,
      timingHint: draftTiming,
      recommendedUse: draftRecommendedUse,
      body: draftBody,
      variables: draftVariables,
      aiGenerated: draftAiGenerated,
    });
    if (!check.valid) {
      setCreatorError(check.error);
      return;
    }
    setSavingDraft(true);
    try {
      const nextTemplate: WhatsAppMessageTemplate = {
        ...check.template,
        id: `tpl-${draftAiGenerated ? 'ai' : 'custom'}-${Date.now()}`,
        isCustom: true,
        aiGenerated: draftAiGenerated,
      };
      await onSaveCustomTemplates([nextTemplate, ...customTemplates]);
      setCategoryFilter('todas');
      setSourceFilter('todos');
      setSelectedTemplateId(nextTemplate.id);
      setDraftMode('closed');
      setAiBrief('');
      setFeedback({
        type: 'success',
        text: `Modelo "${nextTemplate.title}" salvo na sua galeria de ${activeNiche.name}.`,
      });
    } catch (err) {
      setCreatorError(err instanceof Error ? err.message : 'Erro ao salvar modelo.');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleDeleteCustomTemplate = async (templateId: string) => {
    try {
      const next = customTemplates.filter((t) => t.id !== templateId);
      await onSaveCustomTemplates(next);
      setConfirmDeleteId(null);
      setSelectedCustomIds((prev) => prev.filter((id) => id !== templateId));
      if (selectedTemplateId === templateId) {
        const fallback = tenantTemplates.find((t) => t.id !== templateId);
        setSelectedTemplateId(fallback?.id ?? '');
      }
      setFeedback({ type: 'success', text: 'Modelo personalizado removido.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Não foi possível excluir o modelo.',
      });
    }
  };

  const handleBulkDeleteCustom = async () => {
    if (selectedCustomIds.length === 0) return;
    setBulkBusy(true);
    try {
      const idSet = new Set(selectedCustomIds);
      const next = customTemplates.filter((t) => !idSet.has(t.id));
      await onSaveCustomTemplates(next);
      const removedCount = customTemplates.length - next.length;
      setSelectedCustomIds([]);
      setConfirmBulkDelete(false);
      if (idSet.has(selectedTemplateId)) {
        const fallback = tenantTemplates.find((t) => !idSet.has(t.id));
        setSelectedTemplateId(fallback?.id ?? '');
      }
      setFeedback({
        type: 'success',
        text: `${removedCount} modelo${removedCount === 1 ? '' : 's'} personalizado${removedCount === 1 ? '' : 's'} excluído${removedCount === 1 ? '' : 's'}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao excluir modelos em lote.',
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const toggleSelectCustom = (id: string) => {
    setSelectedCustomIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleExportCsv = () => {
    const csv = exportTemplatesToCsv(filteredTemplates);
    downloadCsvFile(
      `modelos-whatsapp-${activeNiche.id}-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
    );
    setFeedback({
      type: 'success',
      text: `${filteredTemplates.length} modelo${filteredTemplates.length === 1 ? '' : 's'} exportado${filteredTemplates.length === 1 ? '' : 's'} em CSV seguro (protegido contra fórmulas).`,
    });
  };

  return (
    <div className="space-y-6">
      {/* Clean Contextual Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <Layers className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{activeNiche.name}</span>
            <span className="text-slate-300 dark:text-slate-600">·</span>
            <span className="font-medium text-slate-500 dark:text-slate-400">{companyName}</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Galeria de Modelos WhatsApp
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Modelos exclusivos para <span className="font-semibold text-slate-900 dark:text-slate-100">{activeNiche.name}</span>{' '}
            ({builtInCount} prontos do setor
            {tenantCustomTemplates.length > 0
              ? ` · ${tenantCustomTemplates.length} criado${tenantCustomTemplates.length === 1 ? '' : 's'} por você`
              : ''}
            ).
          </p>
        </div>

        <button
          type="button"
          onClick={draftMode === 'manual' ? () => setDraftMode('closed') : handleOpenManualCreator}
          className="inline-flex items-center justify-center gap-2 self-start rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-xs transition hover:border-slate-400 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800 sm:self-auto cursor-pointer"
        >
          <PenLine className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
          {draftMode === 'manual' ? 'Fechar editor manual' : 'Escrever manualmente'}
        </button>
      </div>

      {/* Summary KPI Strip */}
      <section
        aria-label="Resumo dos modelos WhatsApp"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Total do setor
          </p>
          <p className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {metrics.total}
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
              {' '}({metrics.categoriesCovered} cat.)
            </span>
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Modelos prontos
          </p>
          <p className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {metrics.builtInCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Meus personalizados
          </p>
          <p className="mt-1 text-lg font-bold font-mono tabular-nums text-sky-700 dark:text-sky-400">
            {metrics.customCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Gerados com IA
          </p>
          <p className="mt-1 text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {metrics.aiCount}
          </p>
        </div>
      </section>

      {/* Prominent, Effortless AI Template Creator */}
      <section className="rounded-2xl border border-emerald-200 dark:border-emerald-900/70 bg-gradient-to-br from-white via-white to-emerald-50/60 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/30 p-5 shadow-xs">
        <div className="flex items-start gap-3">
          <OrangeMascot size={40} status={aiGenerating ? 'digitando' : 'respondendo'} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Criar novo modelo com IA em segundos
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Digite um texto breve com sua ideia — a IA escreve no formato ideal de WhatsApp para{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">{companyName}</span> e já prepara os
              campos dinâmicos automaticamente.
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <div className="flex flex-col gap-2.5 lg:flex-row">
            <textarea
              rows={2}
              value={aiBrief}
              onChange={(e) => setAiBrief(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !aiGenerating) {
                  e.preventDefault();
                  void handleGenerateWithAi();
                }
              }}
              placeholder={
                quickSuggestions[0]
                  ? `Ex: ${quickSuggestions[0]}`
                  : 'Descreva em 1 frase a mensagem que você quer enviar no WhatsApp...'
              }
              className="min-h-[78px] flex-1 resize-none rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm leading-snug text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none lg:min-h-[58px]"
            />
            <button
              type="button"
              disabled={aiGenerating || aiBrief.trim().length < 5}
              onClick={() => void handleGenerateWithAi()}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-emerald-600/45 lg:min-w-[205px] cursor-pointer"
            >
              {aiGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Criando modelo...
                </>
              ) : (
                <>
                  <Wand2 className="h-4 w-4" />
                  Gerar modelo com IA
                </>
              )}
            </button>
          </div>

          {/* Controls + 1-click Niche Suggestions */}
          <div className="flex flex-col gap-3 border-t border-slate-200/80 dark:border-slate-800 pt-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Tom:</span>
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800 p-0.5">
                {TONE_OPTIONS.map((tone) => (
                  <button
                    key={tone.id}
                    type="button"
                    onClick={() => setAiTone(tone.id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      aiTone === tone.id
                        ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {tone.label}
                  </button>
                ))}
              </div>

              <select
                value={aiPreferredCategory}
                onChange={(e) =>
                  setAiPreferredCategory(e.target.value as TemplateCategory | 'auto')
                }
                aria-label="Categoria preferida para o modelo"
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
              >
                <option value="auto">Categoria: IA escolhe</option>
                {nicheCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {TEMPLATE_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            {quickSuggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Ideias rápidas:</span>
                {quickSuggestions.map((suggestion, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={aiGenerating}
                    onClick={() => setAiBrief(suggestion)}
                    className="max-w-[260px] truncate rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition hover:border-emerald-400 dark:hover:border-emerald-600 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/50 hover:text-emerald-800 dark:hover:text-emerald-300 disabled:opacity-50 cursor-pointer"
                    title={suggestion}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
          </div>

          {creatorError && (
            <div
              role="alert"
              className="flex items-start justify-between gap-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <span>{creatorError}</span>
              </div>
              <button
                type="button"
                aria-label="Fechar erro"
                onClick={() => setCreatorError(null)}
                className="rounded p-0.5 text-rose-500 hover:text-rose-800 dark:hover:text-rose-200 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Review & Save Draft Drawer (AI Generated or Manual) */}
          {draftMode !== 'closed' && (
            <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-900/90 p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {draftMode === 'ai_review'
                      ? 'Rascunho gerado pela IA — revise e salve'
                      : 'Criar modelo manual'}
                  </span>
                  {draftMode === 'ai_review' && (
                    <span className="rounded bg-emerald-100 dark:bg-emerald-950 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                      {TEMPLATE_TONE_LABELS[aiTone]}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setDraftMode('closed')}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  aria-label="Fechar rascunho"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="space-y-3 lg:col-span-7">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        Título do modelo
                      </label>
                      <input
                        type="text"
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        placeholder="Ex: Aprovação na Concessionária"
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        Categoria
                      </label>
                      <select
                        value={draftCategory}
                        onChange={(e) => setDraftCategory(e.target.value as TemplateCategory)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                      >
                        {nicheCategories.map((cat) => (
                          <option key={cat} value={cat}>
                            {TEMPLATE_CATEGORY_LABELS[cat]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      Quando usar (dica rápida)
                    </label>
                    <input
                      type="text"
                      value={draftTiming}
                      onChange={(e) => setDraftTiming(e.target.value)}
                      placeholder="Ex: Assim que o parecer de acesso for liberado"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        Texto da mensagem (use {'{{variavel}}'} para campos dinâmicos)
                      </label>
                      <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        {detectedDraftVars.length} campo(s) detectado(s)
                      </span>
                    </div>
                    <textarea
                      rows={6}
                      value={draftBody}
                      onChange={(e) => setDraftBody(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-xs leading-relaxed text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Live WhatsApp Preview of the Draft */}
                <div className="flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-[#efeae2] dark:bg-slate-950 p-3.5 lg:col-span-5">
                  <div>
                    <div className="mb-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      <span>Prévia no WhatsApp</span>
                      <span>{activeNiche.name}</span>
                    </div>
                    <div className="rounded-xl rounded-tr-none bg-[#d9fdd3] dark:bg-emerald-950/90 border border-emerald-200/60 dark:border-emerald-800/60 px-3.5 py-2.5 text-xs leading-relaxed text-slate-900 dark:text-emerald-50 shadow-xs">
                      {draftBody.trim() ? (
                        renderWhatsAppFormattedText(draftBody)
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">Digite a mensagem ao lado...</span>
                      )}
                      <div className="mt-1.5 flex items-center justify-end gap-1 text-[10px] text-slate-500 dark:text-emerald-300/80">
                        <span>agora</span>
                        <CheckCheck className="h-3.5 w-3.5 text-sky-500 dark:text-sky-400" />
                      </div>
                    </div>
                    {detectedDraftVars.length > 0 && (
                      <div className="mt-3 rounded-lg bg-white/80 dark:bg-slate-900/90 px-2.5 py-2 text-[11px] text-slate-600 dark:text-slate-300">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">Campos automáticos:</span>{' '}
                        {detectedDraftVars.map((k) => `{{${k}}}`).join(', ')}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-300/60 dark:border-slate-800 pt-3">
                    {draftMode === 'ai_review' && aiBrief.trim().length >= 5 && (
                      <button
                        type="button"
                        disabled={aiGenerating}
                        onClick={() => void handleGenerateWithAi()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 transition hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${aiGenerating ? 'animate-spin' : ''}`} />
                        Gerar outra
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={savingDraft}
                      onClick={() => void handleSaveDraftTemplate()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                    >
                      {savingDraft ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      Salvar na galeria
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Global Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
              : 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <div className="flex items-center gap-2">
            {feedback.leadId && onOpenLeadConversation && (
              <button
                type="button"
                onClick={() => onOpenLeadConversation(feedback.leadId!)}
                className="rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 px-2.5 py-1 font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 cursor-pointer"
              >
                Abrir conversa
              </button>
            )}
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="rounded p-0.5 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 cursor-pointer"
              aria-label="Dispensar aviso"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Search & Clean Category Filter Bar */}
      <div className="space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Buscar nos modelos de ${activeNiche.name}...`}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 py-2 pl-9 pr-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 shadow-xs focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => setSourceFilter('todos')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  sourceFilter === 'todos'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Todos ({tenantTemplates.length})
              </button>
              <button
                type="button"
                onClick={() => setSourceFilter('custom')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  sourceFilter === 'custom'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Meus ({tenantCustomTemplates.length})
              </button>
              <button
                type="button"
                onClick={() => setSourceFilter('ai')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  sourceFilter === 'ai'
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                IA ({tenantAiTemplates.length})
              </button>
            </div>

            <button
              type="button"
              disabled={filteredTemplates.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
          </div>
        </div>

        {selectedCustomIds.length > 0 && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-rose-900 dark:text-rose-200">
              {selectedCustomIds.length} modelo{selectedCustomIds.length === 1 ? '' : 's'} selecionado{selectedCustomIds.length === 1 ? '' : 's'}
            </span>
            {confirmBulkDelete ? (
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkDeleteCustom()}
                className="rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-semibold px-3 py-1 cursor-pointer disabled:opacity-50"
              >
                Confirmar exclusão ({selectedCustomIds.length})
              </button>
            ) : (
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => setConfirmBulkDelete(true)}
                className="rounded-lg border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-300 font-semibold px-3 py-1 cursor-pointer"
              >
                Excluir selecionados
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSelectedCustomIds([]);
                setConfirmBulkDelete(false);
              }}
              className="ml-auto text-rose-700 dark:text-rose-300 underline cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        )}

        {/* Categories strictly relevant to this tenant */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setCategoryFilter('todas')}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              categoryFilter === 'todas'
                ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Todas
          </button>
          {availableCategories.map((cat) => {
            const count = categoryCounts[cat] ?? 0;
            if (count === 0) return null;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                    : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {TEMPLATE_CATEGORY_LABELS[cat]}{' '}
                <span className="ml-1 opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 2-Column Organized Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Scannable Tenant-Only Gallery */}
        <div className="xl:col-span-7">
          {filteredTemplates.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center">
              <FileText className="mx-auto h-9 w-9 text-slate-400 dark:text-slate-500" />
              <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                {sourceFilter === 'custom'
                  ? 'Você ainda não criou modelos personalizados'
                  : 'Nenhum modelo encontrado para esse filtro'}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {sourceFilter === 'custom'
                  ? 'Digite uma frase no criador com IA acima e salve seu primeiro modelo exclusivo.'
                  : 'Limpe a busca ou crie um modelo sob medida com a IA acima.'}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {hasFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setSourceFilter('todos');
                      setCategoryFilter('todas');
                    }}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    Limpar filtros
                  </button>
                )}
                {sourceFilter === 'custom' && (
                  <button
                    type="button"
                    onClick={() => setSourceFilter('todos')}
                    className="rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer"
                  >
                    Ver modelos prontos de {activeNiche.name}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {filteredTemplates.map((tpl) => {
                const isSelected = selectedTemplate?.id === tpl.id;
                return (
                  <div
                    key={tpl.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedTemplateId(tpl.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedTemplateId(tpl.id);
                      }
                    }}
                    className={`group flex cursor-pointer flex-col justify-between rounded-2xl border p-4 text-left transition ${
                      isSelected
                        ? 'border-emerald-500 bg-white dark:bg-slate-900 ring-2 ring-emerald-500/15 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-xs'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {tpl.isCustom && (
                            <input
                              type="checkbox"
                              checked={selectedCustomIds.includes(tpl.id)}
                              onClick={(e) => e.stopPropagation()}
                              onChange={() => toggleSelectCustom(tpl.id)}
                              aria-label={`Selecionar modelo ${tpl.title}`}
                              className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700 cursor-pointer shrink-0"
                            />
                          )}
                          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 truncate">
                            {TEMPLATE_CATEGORY_LABELS[tpl.category]}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {tpl.aiGenerated ? (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-100 dark:bg-emerald-950 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                              <Sparkles className="h-2.5 w-2.5" />
                              IA
                            </span>
                          ) : tpl.isCustom ? (
                            <span className="rounded bg-sky-100 dark:bg-sky-950 px-1.5 py-0.5 text-[10px] font-bold text-sky-800 dark:text-sky-300">
                              Meu modelo
                            </span>
                          ) : null}

                          {tpl.isCustom &&
                            (confirmDeleteId === tpl.id ? (
                              <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                                >
                                  Não
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteCustomTemplate(tpl.id)}
                                  className="rounded-md bg-rose-700 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-rose-800 cursor-pointer"
                                >
                                  Confirmar
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteId(tpl.id);
                                }}
                                title="Excluir modelo personalizado"
                                className="rounded-md p-1 text-slate-400 transition hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            ))}
                        </div>
                      </div>

                      <h3 className="mt-1.5 text-sm font-bold leading-snug text-slate-900 dark:text-slate-100">
                        {tpl.title}
                      </h3>

                      <p className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <Clock className="h-3 w-3 shrink-0 text-slate-400" />
                        <span className="truncate">{tpl.timingHint}</span>
                      </p>

                      <p className="mt-3 line-clamp-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3 py-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                        {tpl.body.replace(/\s*\n+\s*/g, ' ')}
                      </p>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-2.5 text-[11px]">
                      <span className="text-slate-500 dark:text-slate-400">
                        {tpl.variables.length} campo{tpl.variables.length === 1 ? '' : 's'} dinâmico
                        {tpl.variables.length === 1 ? '' : 's'}
                      </span>
                      <span
                        className={`font-semibold ${
                          isSelected
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400 group-hover:text-emerald-700 dark:group-hover:text-emerald-400'
                        }`}
                      >
                        {isSelected ? 'Selecionado' : 'Usar →'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Sticky Personalizer & Live WhatsApp Preview */}
        <div className="xl:col-span-5">
          {selectedTemplate ? (
            <div className="sticky top-6 space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    {TEMPLATE_CATEGORY_LABELS[selectedTemplate.category]}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyText(renderedText, selectedTemplate.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition hover:border-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    {copiedId === selectedTemplate.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-slate-500" />
                        Copiar
                      </>
                    )}
                  </button>
                </div>
                <h2 className="mt-1 text-base font-bold text-slate-900 dark:text-slate-100">
                  {selectedTemplate.title}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{selectedTemplate.recommendedUse}</p>
              </div>

              {/* Lead selector */}
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  <User className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  Destinatário (preenche nome automaticamente)
                </label>
                {leads.length > 0 ? (
                  <select
                    value={selectedLead?.id ?? ''}
                    onChange={(e) => setSelectedLeadId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
                  >
                    {leads.map((lead) => (
                      <option key={lead.id} value={lead.id}>
                        {lead.name} · {lead.phone} ({lead.stage})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
                    Nenhum contato cadastrado — preencha os campos e copie o texto pronto.
                  </div>
                )}
              </div>

              {/* Dynamic Fields */}
              {selectedTemplate.variables.length > 0 && (
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Preencher campos
                    </span>
                    {manualOverride !== null && (
                      <button
                        type="button"
                        onClick={() => setManualOverride(null)}
                        className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        Voltar para campos automáticos
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {selectedTemplate.variables.map((v) => (
                      <div key={v.key}>
                        <label className="mb-1 block text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                          {v.label}
                        </label>
                        <input
                          type="text"
                          value={variableValues[v.key] ?? ''}
                          onChange={(e) => {
                            setManualOverride(null);
                            setVariableValues((prev) => ({
                              ...prev,
                              [v.key]: e.target.value,
                            }));
                          }}
                          placeholder={v.example}
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Authentic WhatsApp Bubble Preview or Free Edit */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    <MessageSquare className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    Prévia no WhatsApp
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setManualOverride(manualOverride === null ? renderedText : null)
                    }
                    className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 transition hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer"
                  >
                    {manualOverride === null ? 'Editar texto livre' : 'Ver prévia WhatsApp'}
                  </button>
                </div>

                {manualOverride !== null ? (
                  <textarea
                    rows={8}
                    value={manualOverride}
                    onChange={(e) => setManualOverride(e.target.value)}
                    className="w-full rounded-xl border border-emerald-400 dark:border-emerald-600 bg-white dark:bg-slate-950 p-3 text-xs leading-relaxed text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                ) : (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#efeae2] dark:bg-slate-950 p-3.5">
                    <div className="rounded-xl rounded-tr-none bg-[#d9fdd3] dark:bg-emerald-950/90 border border-emerald-200/60 dark:border-emerald-800/60 px-3.5 py-2.5 text-xs leading-relaxed text-slate-900 dark:text-emerald-50 shadow-xs">
                      {renderWhatsAppFormattedText(renderedText)}
                      <div className="mt-1.5 flex items-center justify-end gap-1 text-[10px] text-slate-500 dark:text-emerald-300/80">
                        <span>agora</span>
                        <CheckCheck className="h-3.5 w-3.5 text-sky-500 dark:text-sky-400" />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={sending || !selectedLead}
                  onClick={() => void handleSendToSelectedLead()}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  {sending
                    ? 'Enviando...'
                    : selectedLead
                      ? `Enviar para ${selectedLead.name.split(' ')[0]}`
                      : 'Enviar no WhatsApp'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyText(renderedText, selectedTemplate.id)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copiar texto
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Selecione um modelo à esquerda ou crie um novo com IA acima.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
