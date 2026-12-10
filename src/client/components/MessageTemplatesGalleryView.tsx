import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Copy,
  MessageSquare,
  Pencil,
  Plus,
  Scale,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Trash2,
  X,
} from 'lucide-react';
import type { Lead } from '../../shared/consortium';
import {
  TEMPLATE_AUDIENCE_LABELS,
  TEMPLATE_CATEGORY_LABELS,
  WHATSAPP_TEMPLATE_GALLERY,
  buildDefaultVariableValues,
  extractTemplateVariables,
  filterTemplateGallery,
  renderWhatsAppTemplate,
  validateCustomTemplateInput,
  type TemplateAudience,
  type TemplateCategory,
  type WhatsAppMessageTemplate,
} from '../../shared/messageTemplates';

interface MessageTemplatesGalleryViewProps {
  companyName: string;
  leads: Lead[];
  whatsappConnected: boolean;
  customTemplates: WhatsAppMessageTemplate[];
  onSaveCustomTemplates: (templates: WhatsAppMessageTemplate[]) => Promise<void>;
  onSendToLead: (leadId: string, text: string) => Promise<void>;
  onOpenLeadConversation: (leadId: string) => void;
}

/**
 * Safely renders WhatsApp *bold* formatting and line breaks as React nodes (never raw HTML).
 */
function renderFormattedWhatsAppText(text: string): ReactNode[] {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\*[^*\n]+\*)/g);
    return (
      <span key={lineIdx} className="block min-h-[1.15em]">
        {parts.map((part, partIdx) => {
          if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
            return (
              <strong key={partIdx} className="font-semibold text-slate-950">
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

export function MessageTemplatesGalleryView({
  companyName,
  leads,
  whatsappConnected,
  customTemplates,
  onSaveCustomTemplates,
  onSendToLead,
  onOpenLeadConversation,
}: MessageTemplatesGalleryViewProps) {
  const allTemplates = useMemo(
    () => [...customTemplates, ...WHATSAPP_TEMPLATE_GALLERY],
    [customTemplates],
  );

  const [audienceFilter, setAudienceFilter] = useState<TemplateAudience>('advogados');
  const [categoryFilter, setCategoryFilter] = useState<'todas' | TemplateCategory>('todas');
  const [search, setSearch] = useState('');

  const audienceTemplates = useMemo(
    () => allTemplates.filter((t) => t.audience === audienceFilter),
    [allTemplates, audienceFilter],
  );

  const filteredTemplates = useMemo(
    () =>
      filterTemplateGallery(allTemplates, {
        audience: audienceFilter,
        category: categoryFilter,
        search,
      }),
    [allTemplates, audienceFilter, categoryFilter, search],
  );

  const [selectedId, setSelectedId] = useState<string>(
    () =>
      WHATSAPP_TEMPLATE_GALLERY.find((t) => t.audience === 'advogados')?.id ??
      WHATSAPP_TEMPLATE_GALLERY[0].id,
  );
  const [selectedLeadId, setSelectedLeadId] = useState<string>(leads[0]?.id ?? '');
  const [varValues, setVarValues] = useState<Record<string, string>>({});
  const [customBodyOverride, setCustomBodyOverride] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string; sentLeadId?: string } | null>(
    null,
  );

  // New custom template composer
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newAudience, setNewAudience] = useState<TemplateAudience>('advogados');
  const [newCategory, setNewCategory] = useState<TemplateCategory>('peticao_protocolo');
  const [newTiming, setNewTiming] = useState('');
  const [newBody, setNewBody] = useState('');
  const [savingCustom, setSavingCustom] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const selectedTemplate = useMemo(
    () =>
      filteredTemplates.find((t) => t.id === selectedId) ??
      audienceTemplates.find((t) => t.id === selectedId) ??
      filteredTemplates[0] ??
      audienceTemplates[0] ??
      allTemplates[0],
    [allTemplates, audienceTemplates, filteredTemplates, selectedId],
  );

  const selectedLead = useMemo(
    () => leads.find((l) => l.id === selectedLeadId) ?? null,
    [leads, selectedLeadId],
  );

  // Sync default variable values when template, lead, or company changes
  useEffect(() => {
    if (!selectedTemplate) return;
    setVarValues(
      buildDefaultVariableValues(selectedTemplate, {
        companyName,
        lead: selectedLead,
      }),
    );
    setCustomBodyOverride(null);
  }, [selectedTemplate, selectedLead, companyName]);

  // Keep selectedLeadId valid if leads list changes
  useEffect(() => {
    if (leads.length > 0 && !leads.some((l) => l.id === selectedLeadId)) {
      setSelectedLeadId(leads[0].id);
    }
  }, [leads, selectedLeadId]);

  const activeTemplateVariables = useMemo(() => {
    if (!selectedTemplate) return [];
    const keys = extractTemplateVariables(selectedTemplate.body);
    const labelMap = new Map(selectedTemplate.variables.map((v) => [v.key, v]));
    return keys.map((key) => ({
      key,
      label:
        labelMap.get(key)?.label ??
        key.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()),
      example: labelMap.get(key)?.example ?? '',
    }));
  }, [selectedTemplate]);

  const renderedPreview = useMemo(() => {
    if (!selectedTemplate) return '';
    if (customBodyOverride !== null) return customBodyOverride;
    return renderWhatsAppTemplate(selectedTemplate.body, varValues);
  }, [selectedTemplate, customBodyOverride, varValues]);

  const handleCopy = async () => {
    if (!renderedPreview.trim()) return;
    try {
      await navigator.clipboard.writeText(renderedPreview);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setFeedback({ type: 'err', text: 'Não foi possível copiar automaticamente. Selecione o texto na prévia.' });
    }
  };

  const handleSend = async () => {
    if (!selectedLead) {
      setFeedback({ type: 'err', text: 'Selecione um lead destinatário para enviar a mensagem.' });
      return;
    }
    if (!renderedPreview.trim()) return;
    setSending(true);
    setFeedback(null);
    try {
      await onSendToLead(selectedLead.id, renderedPreview.trim());
      setFeedback({
        type: 'ok',
        text: whatsappConnected
          ? `Mensagem enviada no WhatsApp de ${selectedLead.name}.`
          : `Mensagem registrada na conversa de ${selectedLead.name} (conecte o WhatsApp para entrega imediata no aparelho).`,
        sentLeadId: selectedLead.id,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao enviar mensagem para o lead.',
      });
    } finally {
      setSending(false);
    }
  };

  const handleCreateCustomTemplate = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    const check = validateCustomTemplateInput({
      title: newTitle,
      body: newBody,
      audience: newAudience,
      category: newCategory,
      timingHint: newTiming,
    });
    if (!check.valid) {
      setCreateError(check.error);
      return;
    }

    setSavingCustom(true);
    try {
      const nextList = [check.template, ...customTemplates];
      await onSaveCustomTemplates(nextList);
      setSelectedId(check.template.id);
      setAudienceFilter(check.template.audience);
      setCategoryFilter('todas');
      setSearch('');
      setNewTitle('');
      setNewTiming('');
      setNewBody('');
      setCreateOpen(false);
      setFeedback({
        type: 'ok',
        text: `Modelo "${check.template.title}" salvo na biblioteca da sua equipe.`,
      });
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : 'Não foi possível salvar o modelo personalizado.',
      );
    } finally {
      setSavingCustom(false);
    }
  };

  const handleDeleteCustom = async (tplId: string) => {
    const nextList = customTemplates.filter((t) => t.id !== tplId);
    try {
      await onSaveCustomTemplates(nextList);
      if (selectedId === tplId) {
        setSelectedId(WHATSAPP_TEMPLATE_GALLERY[0].id);
      }
      setFeedback({ type: 'ok', text: 'Modelo personalizado removido.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao remover modelo.',
      });
    }
  };

  const categoryEntries = useMemo(() => {
    const validCategories = new Set(audienceTemplates.map((t) => t.category));
    return (Object.entries(TEMPLATE_CATEGORY_LABELS) as Array<[TemplateCategory, string]>).filter(
      ([catKey]) => validCategories.has(catKey),
    );
  }, [audienceTemplates]);

  const switchAudience = (nextAudience: TemplateAudience) => {
    setAudienceFilter(nextAudience);
    setCategoryFilter('todas');
    setNewAudience(nextAudience);
    setNewCategory(nextAudience === 'advogados' ? 'peticao_protocolo' : 'confirmacao_consulta');
    const firstMatch = allTemplates.find((t) => t.audience === nextAudience);
    if (firstMatch) {
      setSelectedId(firstMatch.id);
    }
  };

  return (
    <div className="space-y-6">
      {/* Profession-Focused Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold text-slate-900">
            {audienceFilter === 'advogados'
              ? 'Galeria de Modelos WhatsApp — Escritórios de Advocacia'
              : 'Galeria de Modelos WhatsApp — Clínicas Odontológicas'}
          </h1>
          <p className="text-sm text-slate-600">
            {audienceFilter === 'advogados'
              ? 'Mensagens prontas com variáveis dinâmicas para protocolo de petições, coleta de documentos, procurações, reuniões e audiências (ética OAB — Provimento 205/2021).'
              : 'Mensagens prontas com variáveis dinâmicas para confirmação de consultas anti-falta, preparo pós-operatório, retorno semestral de profilaxia e orçamentos (ética CRO).'}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {filteredTemplates.length} de {audienceTemplates.length} modelos
          </span>
          <button
            type="button"
            onClick={() => {
              setCreateOpen((v) => !v);
              setCreateError(null);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            {createOpen ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            {createOpen ? 'Fechar formulário' : 'Novo modelo'}
          </button>
        </div>
      </header>

      {/* Global Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`px-4 py-2.5 rounded-lg border text-xs font-medium flex flex-wrap items-center justify-between gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {feedback.type === 'ok' ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            {feedback.text}
          </span>
          {feedback.sentLeadId && (
            <button
              type="button"
              onClick={() => onOpenLeadConversation(feedback.sentLeadId!)}
              className="text-xs font-semibold text-emerald-900 underline cursor-pointer"
            >
              Abrir conversa →
            </button>
          )}
        </div>
      )}

      {/* Collapsible Custom Template Creator */}
      {createOpen && (
        <form
          onSubmit={(e) => void handleCreateCustomTemplate(e)}
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Criar modelo personalizado para sua equipe
              </h2>
              <p className="text-xs text-slate-500">
                Use variáveis entre chaves duplas, como <code className="font-mono">{'{{cliente}}'}</code>, <code className="font-mono">{'{{data}}'}</code> ou <code className="font-mono">{'{{numero_processo}}'}</code>.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label htmlFor="custom-tpl-title" className="block text-xs font-medium text-slate-700 mb-1">
                Título do modelo
              </label>
              <input
                id="custom-tpl-title"
                type="text"
                placeholder="Ex: Aviso de Alvará Expedido"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
              />
            </div>

            <div>
              <label htmlFor="custom-tpl-audience" className="block text-xs font-medium text-slate-700 mb-1">
                Especialidade
              </label>
              <select
                id="custom-tpl-audience"
                value={newAudience}
                onChange={(e) => setNewAudience(e.target.value as TemplateAudience)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
              >
                <option value="advogados">Advogados & Escritórios</option>
                <option value="dentistas">Dentistas & Clínicas</option>
              </select>
            </div>

            <div>
              <label htmlFor="custom-tpl-category" className="block text-xs font-medium text-slate-700 mb-1">
                Categoria
              </label>
              <select
                id="custom-tpl-category"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as TemplateCategory)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
              >
                {categoryEntries.map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="custom-tpl-timing" className="block text-xs font-medium text-slate-700 mb-1">
              Momento ideal de envio (opcional)
            </label>
            <input
              id="custom-tpl-timing"
              type="text"
              placeholder="Ex: Assim que sair a expedição no PJe"
              value={newTiming}
              onChange={(e) => setNewTiming(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
            />
          </div>

          <div>
            <label htmlFor="custom-tpl-body" className="block text-xs font-medium text-slate-700 mb-1">
              Texto da mensagem (use *asteriscos* para negrito no WhatsApp)
            </label>
            <textarea
              id="custom-tpl-body"
              rows={4}
              placeholder="Olá {{cliente}}, temos uma atualização importante no processo {{numero_processo}} pela *{{empresa}}*..."
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md font-sans"
            />
          </div>

          {createError && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {createError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingCustom}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer disabled:opacity-60"
            >
              <Check className="w-3.5 h-3.5" />
              {savingCustom ? 'Salvando...' : 'Salvar modelo'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Audience Segmented Control (Strictly one profession at a time) */}
          <div
            role="tablist"
            aria-label="Selecionar área profissional"
            className="inline-flex flex-wrap p-1 bg-slate-100 rounded-lg border border-slate-200/70 gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={audienceFilter === 'advogados'}
              onClick={() => switchAudience('advogados')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                audienceFilter === 'advogados'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
              Modelos para Advogados
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={audienceFilter === 'dentistas'}
              onClick={() => switchAudience('dentistas')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                audienceFilter === 'dentistas'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Smile className="w-3.5 h-3.5" />
              Modelos para Dentistas
            </button>
          </div>

          {/* Search */}
          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="tpl-search" className="sr-only">
              Buscar modelo de mensagem
            </label>
            <input
              id="tpl-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                audienceFilter === 'advogados'
                  ? 'Buscar petição, PJe, procuração, audiência...'
                  : 'Buscar avaliação, profilaxia, retorno, pós-op...'
              }
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div
          role="tablist"
          aria-label="Filtrar por categoria"
          className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 overflow-x-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={categoryFilter === 'todas'}
            onClick={() => setCategoryFilter('todas')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              categoryFilter === 'todas'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Todas categorias
          </button>
          {categoryEntries.map(([catKey, catLabel]) => (
            <button
              key={catKey}
              type="button"
              role="tab"
              aria-selected={categoryFilter === catKey}
              onClick={() => setCategoryFilter(catKey)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                categoryFilter === catKey
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {catLabel}
            </button>
          ))}
        </div>
      </section>

      {/* Main 2-Column Split: Gallery List + Live WhatsApp Composer/Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Template Gallery Cards */}
        <section aria-label="Lista de modelos" className="xl:col-span-7 space-y-3">
          {filteredTemplates.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-2">
              <p className="text-sm font-medium text-slate-900">
                Nenhum modelo encontrado para esse filtro.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('todas');
                  setSearch('');
                }}
                className="px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md cursor-pointer"
              >
                Limpar filtros
              </button>
            </div>
          ) : (
            filteredTemplates.map((tpl) => {
              const active = selectedTemplate?.id === tpl.id;
              return (
                <article
                  key={tpl.id}
                  className={`bg-white border rounded-lg p-4 transition-colors ${
                    active
                      ? 'border-emerald-600 ring-1 ring-emerald-600/20'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedId(tpl.id)}
                      className="text-left flex-1 min-w-0 space-y-1.5 cursor-pointer"
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                        <span
                          className={`font-semibold ${
                            tpl.audience === 'advogados' ? 'text-slate-900' : 'text-emerald-700'
                          }`}
                        >
                          {TEMPLATE_AUDIENCE_LABELS[tpl.audience]}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{TEMPLATE_CATEGORY_LABELS[tpl.category]}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {tpl.timingHint}
                        </span>
                      </div>

                      <h2 className="text-sm font-semibold text-slate-900">
                        {tpl.title}
                      </h2>

                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                        {tpl.body.replace(/\n+/g, ' ')}
                      </p>

                      <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1 text-emerald-800 font-medium">
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          {tpl.ethicsNote}
                        </span>
                        <span className="font-mono tabular-nums">
                          {extractTemplateVariables(tpl.body).length} variáveis
                        </span>
                      </div>
                    </button>

                    <div className="flex flex-col items-end gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setSelectedId(tpl.id)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-emerald-700 text-white'
                            : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                        }`}
                      >
                        {active ? 'Em edição' : 'Usar modelo'}
                      </button>

                      {tpl.isCustom && (
                        <button
                          type="button"
                          aria-label={`Remover modelo ${tpl.title}`}
                          onClick={() => void handleDeleteCustom(tpl.id)}
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </section>

        {/* Right: Sticky Live Variables Editor + WhatsApp Preview + Send */}
        {selectedTemplate && (
          <aside className="xl:col-span-5 xl:sticky xl:top-4 xl:max-h-[calc(100vh-5rem)] xl:overflow-y-auto bg-white border border-slate-200 rounded-lg">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 space-y-0.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-emerald-700">
                  Personalizar & Enviar no WhatsApp
                </p>
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  {renderedPreview.length} caracteres
                </span>
              </div>
              <h2 className="text-sm font-semibold text-slate-900">
                {selectedTemplate.title}
              </h2>
              <p className="text-xs text-slate-500">{selectedTemplate.recommendedUse}</p>
            </div>

            <div className="p-3.5 space-y-3">
              {/* Target Lead Selector */}
              <div className="space-y-1">
                <label
                  htmlFor="tpl-target-lead"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Lead destinatário (preenche nome automaticamente)
                </label>
                <select
                  id="tpl-target-lead"
                  value={selectedLeadId}
                  onChange={(e) => setSelectedLeadId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900"
                >
                  {leads.length === 0 ? (
                    <option value="">Nenhum lead cadastrado ainda</option>
                  ) : (
                    leads.map((lead) => (
                      <option key={lead.id} value={lead.id}>
                        {lead.name} ({lead.phone})
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* Dynamic Variables Form */}
              {activeTemplateVariables.length > 0 && customBodyOverride === null && (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-700">
                      Campos do modelo
                    </h3>
                    <button
                      type="button"
                      onClick={() => setCustomBodyOverride(renderedPreview)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      Editar texto livre
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {activeTemplateVariables.map((v) => (
                      <div key={v.key} className={v.key.includes('link') || v.key.includes('doc') || v.key.includes('resumo') || v.key.includes('proximo') ? 'sm:col-span-2' : ''}>
                        <label
                          htmlFor={`tpl-var-${v.key}`}
                          className="block text-[11px] font-medium text-slate-600 mb-0.5"
                        >
                          {v.label}
                        </label>
                        <input
                          id={`tpl-var-${v.key}`}
                          type="text"
                          value={varValues[v.key] ?? ''}
                          placeholder={v.example}
                          onChange={(e) =>
                            setVarValues((prev) => ({ ...prev, [v.key]: e.target.value }))
                          }
                          className="w-full px-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Free Text Edit Mode */}
              {customBodyOverride !== null && (
                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <label htmlFor="tpl-free-edit" className="text-xs font-semibold text-slate-700">
                      Edição livre da mensagem
                    </label>
                    <button
                      type="button"
                      onClick={() => setCustomBodyOverride(null)}
                      className="text-[11px] font-medium text-emerald-700 hover:underline cursor-pointer"
                    >
                      Voltar aos campos
                    </button>
                  </div>
                  <textarea
                    id="tpl-free-edit"
                    rows={5}
                    value={customBodyOverride}
                    onChange={(e) => setCustomBodyOverride(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md text-slate-900"
                  />
                </div>
              )}

              {/* Live WhatsApp Bubble Preview */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                    <MessageSquare className="w-3.5 h-3.5 text-emerald-700" />
                    Prévia no WhatsApp
                  </span>
                  <span>
                    {selectedLead ? selectedLead.name : 'Contato de exemplo'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#f6f5f0] border border-slate-200">
                  <div
                    data-testid="whatsapp-template-preview"
                    className="ml-auto max-w-[96%] bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-xs text-slate-800 leading-relaxed space-y-0.5"
                  >
                    {renderFormattedWhatsAppText(renderedPreview)}
                    <p className="pt-0.5 text-[10px] font-mono tabular-nums text-slate-400 text-right">
                      Agora ✓✓
                    </p>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copied ? 'Copiado!' : 'Copiar mensagem'}
                </button>

                <button
                  type="button"
                  disabled={sending || !selectedLead}
                  onClick={() => void handleSend()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sending ? 'Enviando...' : 'Enviar no WhatsApp'}
                </button>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
