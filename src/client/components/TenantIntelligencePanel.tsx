import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ExternalLink,
  Globe,
  Loader2,
  Radar,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  BRAND_TONE_SPECS,
  computeKnowledgeSummaryMetrics,
  filterKnowledgeSources,
  type KnowledgeSourceStatusFilter,
  type TenantKnowledgeBase,
  type TenantKnowledgeInput,
} from '../../shared/tenantKnowledge';
import {
  CompanyIntelligenceFields,
  createEmptyCompanyIntelligenceDraft,
  draftToCompanyProfileInput,
  type CompanyIntelligenceDraft,
} from './CompanyIntelligenceFields';

interface TenantIntelligencePanelProps {
  tenantId: string;
  companyName: string;
  knowledgeBase?: TenantKnowledgeBase;
  onSaveKnowledge: (tenantId: string, profile: TenantKnowledgeInput) => Promise<void>;
  onScanKnowledge: (tenantId: string, profile?: TenantKnowledgeInput) => Promise<TenantKnowledgeBase>;
  onDeleteKnowledgeSource?: (tenantId: string, sourceId: string) => Promise<void>;
  onClearKnowledgeSources?: (tenantId: string) => Promise<void>;
}

type PendingConfirm =
  | { kind: 'delete_source'; sourceId: string; label: string }
  | { kind: 'clear_all_sources'; count: number }
  | { kind: 'discard_changes' };

function knowledgeBaseToDraft(kb?: TenantKnowledgeBase): CompanyIntelligenceDraft {
  if (!kb?.profile) return createEmptyCompanyIntelligenceDraft();
  const p = kb.profile;
  return {
    cnpj: p.cnpj ?? '',
    cityRegion: p.cityRegion ?? '',
    businessHours: p.businessHours ?? '',
    communicationTone: p.communicationTone ?? 'consultivo',
    segmentDetails: p.segmentDetails ?? '',
    productsServicesSummary: p.productsServicesSummary ?? '',
    targetAudience: p.targetAudience ?? '',
    differentials: p.differentials ?? '',
    websiteUrl: p.websiteUrl ?? '',
    instagram: p.socialLinks.instagram ?? '',
    linkedin: p.socialLinks.linkedin ?? '',
    facebook: p.socialLinks.facebook ?? '',
    youtube: p.socialLinks.youtube ?? '',
    tiktok: p.socialLinks.tiktok ?? '',
    x: p.socialLinks.x ?? '',
    referenceUrls: [...(p.referenceUrls ?? [])],
    runInitialScan: true,
  };
}

function isSafeHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}

export function TenantIntelligencePanel({
  tenantId,
  companyName,
  knowledgeBase,
  onSaveKnowledge,
  onScanKnowledge,
  onDeleteKnowledgeSource,
  onClearKnowledgeSources,
}: TenantIntelligencePanelProps) {
  const [draft, setDraft] = useState<CompanyIntelligenceDraft>(() =>
    knowledgeBaseToDraft(knowledgeBase),
  );
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [mutatingSource, setMutatingSource] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sourceSearch, setSourceSearch] = useState('');
  const [sourceStatusFilter, setSourceStatusFilter] = useState<KnowledgeSourceStatusFilter>('todas');
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

  // Sync when tenant changes always; avoid clobbering unsaved edits on same tenant updates
  useEffect(() => {
    setDraft(knowledgeBaseToDraft(knowledgeBase));
    setIsDirty(false);
    setPendingConfirm(null);
    setFeedback(null);
    setErrorMsg(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId]);

  useEffect(() => {
    if (!isDirty) {
      setDraft(knowledgeBaseToDraft(knowledgeBase));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [knowledgeBase?.lastScannedAt, knowledgeBase?.operationalBriefing, isDirty]);

  const handleDraftChange = (next: CompanyIntelligenceDraft) => {
    setDraft(next);
    setIsDirty(true);
    if (errorMsg) setErrorMsg(null);
  };

  const handleSaveOnly = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await onSaveKnowledge(tenantId, draftToCompanyProfileInput(draft));
      setIsDirty(false);
      setFeedback('Dados da empresa e diretrizes operacionais atualizados na IA.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar dados empresariais.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndScan = async () => {
    setScanning(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const scanned = await onScanKnowledge(tenantId, draftToCompanyProfileInput(draft));
      setIsDirty(false);
      setFeedback(
        scanned.lastScanSummary ||
          `Varredura concluída (${scanned.sources.length} fonte(s) analisada(s)).`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao executar varredura das páginas.');
    } finally {
      setScanning(false);
    }
  };

  const handleConfirmPending = async () => {
    if (!pendingConfirm) return;
    if (pendingConfirm.kind === 'discard_changes') {
      setDraft(knowledgeBaseToDraft(knowledgeBase));
      setIsDirty(false);
      setErrorMsg(null);
      setPendingConfirm(null);
      setFeedback('Alterações não salvas descartadas.');
      return;
    }

    if (pendingConfirm.kind === 'delete_source' && onDeleteKnowledgeSource) {
      setMutatingSource(true);
      setErrorMsg(null);
      setFeedback(null);
      try {
        await onDeleteKnowledgeSource(tenantId, pendingConfirm.sourceId);
        setFeedback(`Fonte "${pendingConfirm.label}" removida e briefing atualizado.`);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Erro ao remover fonte varrida.');
      } finally {
        setMutatingSource(false);
        setPendingConfirm(null);
      }
      return;
    }

    if (pendingConfirm.kind === 'clear_all_sources' && onClearKnowledgeSources) {
      setMutatingSource(true);
      setErrorMsg(null);
      setFeedback(null);
      try {
        await onClearKnowledgeSources(tenantId);
        setFeedback('Todas as fontes varridas foram removidas e o briefing foi recalculado.');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Erro ao limpar fontes varridas.');
      } finally {
        setMutatingSource(false);
        setPendingConfirm(null);
      }
    }
  };

  const sources = knowledgeBase?.sources ?? [];
  const guidelines = knowledgeBase?.leadHandlingGuidelines ?? [];
  const keywords = knowledgeBase?.extractedKeywords ?? [];
  const toneLabel =
    BRAND_TONE_SPECS.find((t) => t.id === draft.communicationTone)?.label ?? 'Consultivo';

  const metrics = useMemo(() => {
    const input = draftToCompanyProfileInput(draft);
    return computeKnowledgeSummaryMetrics(knowledgeBase, {
      cityRegion: input.cityRegion,
      businessHours: input.businessHours,
      productsServicesSummary: input.productsServicesSummary,
      differentials: input.differentials,
      websiteUrl: input.websiteUrl,
      socialLinks: input.socialLinks ?? {},
      referenceUrls: Array.isArray(input.referenceUrls) ? input.referenceUrls : [],
      communicationTone: draft.communicationTone,
    });
  }, [knowledgeBase, draft]);

  const filteredSources = useMemo(
    () =>
      filterKnowledgeSources(sources, {
        query: sourceSearch,
        status: sourceStatusFilter,
      }),
    [sources, sourceSearch, sourceStatusFilter],
  );

  const hasSourceFilters = sourceSearch.trim().length > 0 || sourceStatusFilter !== 'todas';
  const busy = saving || scanning || mutatingSource;

  return (
    <section
      aria-label="Inteligência Operacional e Varredura Web da Empresa"
      data-testid="tenant-intelligence-panel"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800 transition-colors"
    >
      {/* Header */}
      <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Radar className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Inteligência Empresarial &amp; Varredura Web ({companyName})
            </h2>
            {isDirty && (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60">
                Alterações não salvas
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
            O bot varre o site oficial, redes sociais, blogs e matérias relacionadas para alinhar a
            inteligência operacional interna da empresa ao tratamento dos seus leads no WhatsApp e no Copiloto IA.
          </p>
          {knowledgeBase?.lastScannedAt && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums pt-0.5">
              Última varredura:{' '}
              {new Date(knowledgeBase.lastScannedAt).toLocaleString('pt-BR')} · Tom: {toneLabel}
            </p>
          )}
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleSaveAndScan()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
          {scanning ? 'Varrendo fontes...' : 'Varrer site, redes e links agora'}
        </button>
      </div>

      {/* 5-Card Live KPI Summary Strip */}
      <div
        data-testid="intelligence-kpi-strip"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-px bg-slate-200 dark:bg-slate-800"
      >
        <div className="px-4 py-3 bg-slate-50/90 dark:bg-slate-950/60">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span>Completude</span>
            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
              {metrics.profileCompletenessPercent}%
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
              style={{ width: `${metrics.profileCompletenessPercent}%` }}
            />
          </div>
        </div>

        <div className="px-4 py-3 bg-slate-50/90 dark:bg-slate-950/60">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Fontes varridas</p>
          <p className="mt-0.5 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {metrics.scannedOkCount}
            <span className="ml-1 text-[11px] font-normal text-slate-500 dark:text-slate-400">
              / {metrics.totalSources}
            </span>
          </p>
        </div>

        <div className="px-4 py-3 bg-slate-50/90 dark:bg-slate-950/60">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Canais sociais</p>
          <p className="mt-0.5 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {metrics.socialChannelsCount}
            <span className="ml-1 text-[11px] font-normal text-slate-500 dark:text-slate-400">
              · {metrics.referenceUrlsCount} ref.
            </span>
          </p>
        </div>

        <div className="px-4 py-3 bg-slate-50/90 dark:bg-slate-950/60">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Alertas / erros</p>
          <p
            className={`mt-0.5 text-lg font-bold font-mono tabular-nums ${
              metrics.errorCount > 0
                ? 'text-red-600 dark:text-red-400'
                : metrics.partialCount > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {metrics.errorCount + metrics.partialCount}
            <span className="ml-1 text-[11px] font-normal text-slate-500 dark:text-slate-400">
              ({metrics.errorCount} erro · {metrics.partialCount} parc.)
            </span>
          </p>
        </div>

        <div className="col-span-2 sm:col-span-1 px-4 py-3 bg-slate-50/90 dark:bg-slate-950/60">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Memória ativa</p>
          <p className="mt-0.5 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {metrics.keywordsCount}
            <span className="ml-1 text-[11px] font-normal text-slate-500 dark:text-slate-400">
              termos · {metrics.guidelinesCount} dir.
            </span>
          </p>
        </div>
      </div>

      {/* Inline Explicit Confirmation Dialog */}
      {pendingConfirm && (
        <div
          role="alertdialog"
          aria-modal="false"
          data-testid="intelligence-confirm-dialog"
          className="px-5 py-3.5 bg-amber-50 dark:bg-amber-950/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-start gap-2.5 text-amber-950 dark:text-amber-100">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              {pendingConfirm.kind === 'delete_source' && (
                <>
                  <p className="font-bold">Remover fonte "{pendingConfirm.label}"?</p>
                  <p className="text-amber-800 dark:text-amber-200/80 mt-0.5">
                    O briefing operacional e o vocabulário extraído serão recalculados sem esta fonte.
                  </p>
                </>
              )}
              {pendingConfirm.kind === 'clear_all_sources' && (
                <>
                  <p className="font-bold">Limpar todas as {pendingConfirm.count} fontes varridas?</p>
                  <p className="text-amber-800 dark:text-amber-200/80 mt-0.5">
                    Seus dados de perfil continuarão salvos, mas o histórico indexado de páginas será removido.
                  </p>
                </>
              )}
              {pendingConfirm.kind === 'discard_changes' && (
                <>
                  <p className="font-bold">Descartar alterações não salvas?</p>
                  <p className="text-amber-800 dark:text-amber-200/80 mt-0.5">
                    O formulário voltará para os últimos dados salvos no servidor.
                  </p>
                </>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPendingConfirm(null)}
              disabled={mutatingSource}
              className="px-3 py-1.5 rounded-lg font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              data-testid="intelligence-confirm-accept-btn"
              disabled={mutatingSource}
              onClick={() => void handleConfirmPending()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold bg-red-600 hover:bg-red-700 text-white disabled:opacity-60 cursor-pointer"
            >
              {mutatingSource && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Confirmar
            </button>
          </div>
        </div>
      )}

      {/* Editable Company Profile + Sources Form */}
      <form onSubmit={(e) => void handleSaveOnly(e)} className="p-5 sm:p-6 space-y-4">
        <CompanyIntelligenceFields
          idPrefix="tenant-intel"
          value={draft}
          onChange={handleDraftChange}
          compact
          showInitialScanToggle={false}
        />

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start justify-between gap-2 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 rounded-md px-3 py-2.5"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              aria-label="Fechar erro"
              onClick={() => setErrorMsg(null)}
              className="text-red-600 dark:text-red-300 hover:opacity-75 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {feedback && (
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 rounded-md px-3 py-2.5">
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 shrink-0" />
              {feedback}
            </span>
            <button
              type="button"
              aria-label="Fechar mensagem"
              onClick={() => setFeedback(null)}
              className="text-emerald-700 dark:text-emerald-300 hover:opacity-75 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg disabled:opacity-60 cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {saving ? 'Salvando...' : 'Salvar dados empresariais'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSaveAndScan()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 border border-emerald-200 dark:border-emerald-800 rounded-lg disabled:opacity-60 cursor-pointer"
          >
            {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Radar className="w-3.5 h-3.5" />}
            {scanning ? 'Analisando páginas...' : 'Salvar e reescanear fontes'}
          </button>
          {isDirty && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setPendingConfirm({ kind: 'discard_changes' })}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Descartar alterações
            </button>
          )}
        </div>
      </form>

      {/* Scanned Sources + Synthesized Operational Briefing */}
      <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Fontes Varridas e Indexadas ({filteredSources.length}
              {hasSourceFilters ? ` de ${sources.length}` : ''})
            </h3>
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline text-[11px] text-slate-500 dark:text-slate-400">
                Somente HTTP/HTTPS públicos
              </span>
              {onClearKnowledgeSources && sources.length > 0 && (
                <button
                  type="button"
                  data-testid="intelligence-clear-sources-btn"
                  disabled={busy}
                  onClick={() =>
                    setPendingConfirm({ kind: 'clear_all_sources', count: sources.length })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 hover:bg-red-100 dark:hover:bg-red-900/50 disabled:opacity-60 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Limpar fontes
                </button>
              )}
            </div>
          </div>

          {sources.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  data-testid="intelligence-source-search"
                  value={sourceSearch}
                  onChange={(e) => setSourceSearch(e.target.value)}
                  placeholder="Buscar fonte, URL, título ou erro..."
                  className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                {sourceSearch && (
                  <button
                    type="button"
                    aria-label="Limpar busca de fontes"
                    onClick={() => setSourceSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { id: 'todas', label: 'Todas' },
                    { id: 'varrido', label: 'Varridas' },
                    { id: 'parcial', label: 'Parciais' },
                    { id: 'erro', label: 'Erros' },
                  ] as Array<{ id: KnowledgeSourceStatusFilter; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={sourceStatusFilter === item.id}
                    onClick={() => setSourceStatusFilter(item.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                      sourceStatusFilter === item.id
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {scanning ? (
            <div className="p-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>Analisando site oficial, redes sociais e links relacionados...</span>
            </div>
          ) : sources.length === 0 ? (
            <div className="p-4 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-xs text-slate-600 dark:text-slate-400">
              Adicione o site oficial, redes sociais ou links de blogs/matérias acima e clique em{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Varrer site, redes e links agora
              </span>{' '}
              para extrair automaticamente o contexto empresarial.
            </div>
          ) : filteredSources.length === 0 ? (
            <div className="p-6 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-center space-y-2 text-xs">
              <p className="font-medium text-slate-800 dark:text-slate-200">
                Nenhuma fonte corresponde aos filtros aplicados.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSourceSearch('');
                  setSourceStatusFilter('todas');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-700 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Limpar filtros
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-950/60 overflow-hidden">
              {filteredSources.map((src) => (
                <li key={src.id} className="p-3.5 space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Globe className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {src.label}
                        </span>
                        <span
                          className={`text-[11px] font-medium ${
                            src.status === 'varrido'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : src.status === 'parcial'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-red-700 dark:text-red-400'
                          }`}
                        >
                          ·{' '}
                          {src.status === 'varrido'
                            ? 'Varrido'
                            : src.status === 'parcial'
                              ? 'Perfil indexado'
                              : 'Indisponível'}
                        </span>
                      </div>
                      {isSafeHttpUrl(src.url) ? (
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-700 dark:text-emerald-400 hover:underline break-all mt-0.5"
                        >
                          {src.url}
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ) : (
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 break-all">
                          {src.url}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {src.httpStatus && (
                        <span className="font-mono tabular-nums text-[11px] text-slate-400 dark:text-slate-500">
                          HTTP {src.httpStatus}
                        </span>
                      )}
                      {onDeleteKnowledgeSource && (
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={`Remover fonte ${src.label}`}
                          onClick={() =>
                            setPendingConfirm({
                              kind: 'delete_source',
                              sourceId: src.id,
                              label: src.label,
                            })
                          }
                          className="p-1 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {src.title && (
                    <p className="font-medium text-slate-800 dark:text-slate-200">{src.title}</p>
                  )}
                  {src.description && (
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                      {src.description}
                    </p>
                  )}
                  {src.headings.length > 0 && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        Tópicos:{' '}
                      </span>
                      {src.headings.slice(0, 4).join(' · ')}
                    </p>
                  )}
                  {src.error && (
                    <p className="text-[11px] text-red-700 dark:text-red-400">{src.error}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Active AI Operational Briefing */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Briefing Operacional Ativo na IA
            </h3>
          </div>

          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
            <p className="whitespace-pre-line text-slate-700 dark:text-slate-300 leading-relaxed">
              {knowledgeBase?.operationalBriefing ||
                'Preencha os dados da empresa ou execute a varredura para gerar o briefing operacional injetado automaticamente nas respostas aos leads.'}
            </p>

            {guidelines.length > 0 && (
              <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-1">
                <p className="font-semibold text-slate-900 dark:text-white">
                  Diretrizes de atendimento aos leads
                </p>
                <ul className="space-y-1 text-slate-600 dark:text-slate-400 list-disc pl-4">
                  {guidelines.map((rule, idx) => (
                    <li key={idx}>{rule}</li>
                  ))}
                </ul>
              </div>
            )}

            {keywords.length > 0 && (
              <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800">
                <p className="font-semibold text-slate-900 dark:text-white mb-1">
                  Vocabulário extraído da marca
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                  {keywords.join(' · ')}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
