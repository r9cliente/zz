import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Flame,
  Loader2,
  Megaphone,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  Target,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  createCampaignFromSuperCrmAudienceApi,
  createSuperCrmAudienceApi,
  deleteSuperCrmAudienceApi,
  fetchSuperCrmAudienceDiscoveryApi,
  tagSuperCrmAudienceLeadsApi,
  updateSuperCrmAudienceApi,
  type NicheCatalogItem,
} from '../api';
import { formatBRL } from '../../shared/consortium';
import type { LeadTemperature } from '../../shared/salesIntelligence';
import type { TenantRecord } from '../../shared/tenants';
import type { SuperCrmLeadRecord, SuperCrmResponse } from '../../shared/superCrm';
import {
  buildIntentAudienceCsv,
  evaluateIntentAudience,
  INTENT_SIGNAL_SPECS,
  slugifyNicheName,
  type IntentAudienceDiscoveryResponse,
  type IntentAudienceFilters,
  type IntentAudienceRecord,
  type IntentSignalId,
  type SuggestedIntentAudience,
} from '../../shared/intentAudiences';
import { safeCopyToClipboard } from '../utils/clipboard';
import {
  AudienceAdCampaignModal,
  type InternalCampaignModalPayload,
} from './AudienceAdCampaignModal';
import type { AdCampaignAudienceContext } from '../../shared/adCampaignExport';

interface SuperCrmIntentAudiencesPanelProps {
  tenants: TenantRecord[];
  niches: NicheCatalogItem[];
  leads: SuperCrmLeadRecord[];
  onSuperCrmUpdated: (next: SuperCrmResponse) => void;
  onOpenTenantLead: (tenantId: string, leadId: string) => Promise<void>;
  onOpenCampaigns?: () => void;
}

type AudienceSubView = 'suggestions' | 'builder' | 'saved' | 'profiles';

const TEMP_BADGE: Record<LeadTemperature, string> = {
  quente: 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900',
  morno: 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  frio: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
};

const TEMP_LABELS: Record<LeadTemperature, string> = {
  quente: 'Quente',
  morno: 'Morno',
  frio: 'Frio',
};

const CATEGORY_LABELS: Record<'compra' | 'operacional' | 'vertical', string> = {
  compra: 'Intenção de Compra',
  operacional: 'Perfil Operacional',
  vertical: 'Vertical / Novo Nicho',
};

const EMPTY_FILTERS: IntentAudienceFilters = {
  intentIds: [],
  temperatures: [],
  minScore: 0,
  minValueBRL: null,
  maxValueBRL: null,
  sourceNicheIds: [],
  sourceTenantIds: [],
  customKeywords: [],
  matchMode: 'any',
};

function downloadCsvFile(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function SuperCrmIntentAudiencesPanel({
  tenants,
  niches,
  leads,
  onSuperCrmUpdated,
  onOpenTenantLead,
  onOpenCampaigns,
}: SuperCrmIntentAudiencesPanelProps) {
  const [discovery, setDiscovery] = useState<IntentAudienceDiscoveryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [subView, setSubView] = useState<AudienceSubView>('suggestions');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [profileQuery, setProfileQuery] = useState('');
  const [campaignModalState, setCampaignModalState] = useState<{
    audience: AdCampaignAudienceContext;
    defaultProjectTenantId?: string;
  } | null>(null);

  // Builder state
  const [builderName, setBuilderName] = useState('');
  const [builderTargetNiche, setBuilderTargetNiche] = useState('');
  const [builderBaseNicheId, setBuilderBaseNicheId] = useState('ecommerce');
  const [builderDescription, setBuilderDescription] = useState('');
  const [builderOffer, setBuilderOffer] = useState('');
  const [builderPrompt, setBuilderPrompt] = useState('');
  const [builderSourceSuggestionKey, setBuilderSourceSuggestionKey] = useState<string | undefined>(undefined);
  const [builderIntents, setBuilderIntents] = useState<IntentSignalId[]>([]);
  const [builderTemps, setBuilderTemps] = useState<LeadTemperature[]>([]);
  const [builderMinScore, setBuilderMinScore] = useState('0');
  const [builderMinValue, setBuilderMinValue] = useState('');
  const [builderMaxValue, setBuilderMaxValue] = useState('');
  const [builderKeywords, setBuilderKeywords] = useState('');
  const [builderMatchMode, setBuilderMatchMode] = useState<'any' | 'all'>('any');
  const [builderSourceNiche, setBuilderSourceNiche] = useState('all');
  const [builderSourceTenant, setBuilderSourceTenant] = useState('all');
  const [savingBuilder, setSavingBuilder] = useState(false);

  const showToast = (kind: 'ok' | 'err', text: string) => {
    setFeedback({ kind, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3800);
  };

  const loadDiscovery = useCallback(async (isSilent = false) => {
    if (isSilent) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await fetchSuperCrmAudienceDiscoveryApi();
      setDiscovery(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível analisar as intenções dos leads.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDiscovery(false);
  }, [loadDiscovery]);

  const builderFilters: IntentAudienceFilters = useMemo(() => {
    const minScoreNum = Number(builderMinScore);
    const minValNum = builderMinValue.trim() ? Number(builderMinValue.replace(',', '.')) : Number.NaN;
    const maxValNum = builderMaxValue.trim() ? Number(builderMaxValue.replace(',', '.')) : Number.NaN;
    return {
      intentIds: builderIntents,
      temperatures: builderTemps,
      minScore: Number.isFinite(minScoreNum) ? Math.max(0, Math.min(100, minScoreNum)) : 0,
      minValueBRL: Number.isFinite(minValNum) && minValNum >= 0 ? minValNum : null,
      maxValueBRL: Number.isFinite(maxValNum) && maxValNum >= 0 ? maxValNum : null,
      sourceNicheIds: builderSourceNiche !== 'all' ? [builderSourceNiche] : [],
      sourceTenantIds: builderSourceTenant !== 'all' ? [builderSourceTenant] : [],
      customKeywords: builderKeywords
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean),
      matchMode: builderMatchMode,
    };
  }, [
    builderIntents,
    builderTemps,
    builderMinScore,
    builderMinValue,
    builderMaxValue,
    builderSourceNiche,
    builderSourceTenant,
    builderKeywords,
    builderMatchMode,
  ]);

  const builderPreview = useMemo(() => {
    if (!discovery) return null;
    return evaluateIntentAudience(leads, discovery.profiles, builderFilters);
  }, [discovery, leads, builderFilters]);

  const filteredProfiles = useMemo(() => {
    if (!discovery) return [];
    const q = profileQuery.trim().toLowerCase();
    if (!q) return discovery.profiles;
    return discovery.profiles.filter((p) => {
      const hay = [
        p.leadName,
        p.phone,
        p.tenantName,
        p.nicheName,
        p.suggestedNewNicheName,
        p.dominantIntentLabel,
        p.lastSignalText,
        ...p.detectedIntents.map((d) => d.label),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [discovery, profileQuery]);

  const loadSuggestionIntoBuilder = (sug: SuggestedIntentAudience) => {
    setBuilderName(sug.name);
    setBuilderTargetNiche(sug.targetNicheName);
    setBuilderBaseNicheId(sug.baseNicheId);
    setBuilderDescription(sug.description);
    setBuilderOffer(sug.recommendedOffer);
    setBuilderPrompt(sug.recommendedPrompt);
    setBuilderSourceSuggestionKey(sug.key);
    setBuilderIntents([...sug.filters.intentIds]);
    setBuilderTemps([...sug.filters.temperatures]);
    setBuilderMinScore(String(sug.filters.minScore ?? 0));
    setBuilderMinValue(sug.filters.minValueBRL !== null ? String(sug.filters.minValueBRL) : '');
    setBuilderMaxValue(sug.filters.maxValueBRL !== null ? String(sug.filters.maxValueBRL) : '');
    setBuilderKeywords(sug.filters.customKeywords.join(', '));
    setBuilderMatchMode(sug.filters.matchMode);
    setBuilderSourceNiche('all');
    setBuilderSourceTenant('all');
    setSubView('builder');
  };

  const resetBuilder = () => {
    setBuilderName('');
    setBuilderTargetNiche('');
    setBuilderBaseNicheId('ecommerce');
    setBuilderDescription('');
    setBuilderOffer('');
    setBuilderPrompt('');
    setBuilderSourceSuggestionKey(undefined);
    setBuilderIntents([...EMPTY_FILTERS.intentIds]);
    setBuilderTemps([...EMPTY_FILTERS.temperatures]);
    setBuilderMinScore('0');
    setBuilderMinValue('');
    setBuilderMaxValue('');
    setBuilderKeywords('');
    setBuilderMatchMode('any');
    setBuilderSourceNiche('all');
    setBuilderSourceTenant('all');
  };

  const handleSaveSuggestionDirect = async (sug: SuggestedIntentAudience) => {
    setBusyId(sug.key);
    try {
      const res = await createSuperCrmAudienceApi({
        name: sug.name,
        targetNicheName: sug.targetNicheName,
        description: sug.description,
        baseNicheId: sug.baseNicheId,
        recommendedOffer: sug.recommendedOffer,
        recommendedPrompt: sug.recommendedPrompt,
        sourceSuggestionKey: sug.key,
        filters: sug.filters,
      });
      setDiscovery(res.discovery);
      showToast('ok', `Público "${res.audience.name}" salvo para o nicho ${res.audience.targetNicheName}.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Falha ao salvar público sugerido.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveBuilder = async (e: FormEvent) => {
    e.preventDefault();
    if (!builderName.trim() || !builderTargetNiche.trim()) {
      showToast('err', 'Informe o nome do público e o novo nicho alvo.');
      return;
    }
    setSavingBuilder(true);
    try {
      const res = await createSuperCrmAudienceApi({
        name: builderName.trim(),
        targetNicheName: builderTargetNiche.trim(),
        description: builderDescription.trim() || undefined,
        baseNicheId: builderBaseNicheId,
        recommendedOffer: builderOffer.trim() || undefined,
        recommendedPrompt: builderPrompt.trim() || undefined,
        sourceSuggestionKey: builderSourceSuggestionKey,
        filters: builderFilters,
      });
      setDiscovery(res.discovery);
      resetBuilder();
      setSubView('saved');
      showToast('ok', `Público "${res.audience.name}" criado (${res.audience.metrics.leadCount} leads).`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Não foi possível criar o público.');
    } finally {
      setSavingBuilder(false);
    }
  };

  const handleTagAudience = async (aud: IntentAudienceRecord) => {
    setBusyId(`tag-${aud.id}`);
    try {
      const res = await tagSuperCrmAudienceLeadsApi(aud.id, aud.targetNicheSlug);
      setDiscovery(res.discovery);
      onSuperCrmUpdated(res.superCrm);
      showToast(
        'ok',
        `Tag #${res.tag} aplicada em ${res.affectedCount} lead(s) (${res.skippedCount} já possuíam).`,
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Falha ao aplicar tag nos leads.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateCampaignFromAudience = async (
    payload: InternalCampaignModalPayload,
  ) => {
    setBusyId(`camp-${payload.audienceId}`);
    try {
      const res = await createCampaignFromSuperCrmAudienceApi(payload.audienceId, {
        projectName: payload.projectName || undefined,
        customOffer: payload.customOffer || undefined,
        campaignName: payload.campaignName || undefined,
        landingUrl: payload.landingUrl || undefined,
      });
      setDiscovery(res.discovery);
      onSuperCrmUpdated(res.superCrm);
      showToast(
        'ok',
        `Campanha "${res.campaign.name}" criada com ${res.leadCount} lead(s)!`,
      );
      if (onOpenCampaigns) {
        onOpenCampaigns();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao criar campanha.';
      showToast('err', msg);
      throw err instanceof Error ? err : new Error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleRecomputeAudience = async (aud: IntentAudienceRecord) => {
    setBusyId(`re-${aud.id}`);
    try {
      const res = await updateSuperCrmAudienceApi(aud.id, { recompute: true });
      setDiscovery(res.discovery);
      showToast('ok', `Público "${aud.name}" recalculado (${res.audience.metrics.leadCount} leads).`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Falha ao recalcular público.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteAudience = async (aud: IntentAudienceRecord) => {
    setBusyId(`del-${aud.id}`);
    try {
      const res = await deleteSuperCrmAudienceApi(aud.id);
      setDiscovery(res.discovery);
      setConfirmDeleteId(null);
      showToast('ok', `Público "${aud.name}" removido.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Falha ao excluir público.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyPrompt = async (id: string, prompt: string) => {
    const ok = await safeCopyToClipboard(prompt);
    if (ok) {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
      showToast('ok', 'Prompt do novo nicho copiado para a área de transferência.');
    }
  };

  const handleExportAudienceCsv = (aud: { name: string; targetNicheName: string; targetNicheSlug: string; members: IntentAudienceRecord['members'] }) => {
    if (aud.members.length === 0) return;
    const csv = buildIntentAudienceCsv(aud);
    downloadCsvFile(`publico-${aud.targetNicheSlug}.csv`, csv);
    showToast('ok', `${aud.members.length} lead(s) exportado(s) para ${aud.targetNicheName}.`);
  };

  const toggleBuilderIntent = (id: IntentSignalId) => {
    setBuilderIntents((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleBuilderTemp = (temp: LeadTemperature) => {
    setBuilderTemps((prev) =>
      prev.includes(temp) ? prev.filter((item) => item !== temp) : [...prev, temp],
    );
  };

  const savedKeys = useMemo(
    () => new Set((discovery?.savedAudiences ?? []).map((a) => a.sourceSuggestionKey).filter(Boolean)),
    [discovery],
  );

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-10 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
        <p className="text-xs font-medium">
          Mapeando intenções da inteligência de cada perfil de lead...
        </p>
      </div>
    );
  }

  if (error || !discovery) {
    return (
      <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-medium text-red-800 dark:text-red-200">
          {error ?? 'Falha ao carregar análise de intenções.'}
        </p>
        <button
          type="button"
          onClick={() => void loadDiscovery(false)}
          className="inline-flex h-8 items-center px-3 rounded-lg text-xs font-semibold text-white bg-red-700 hover:bg-red-800 cursor-pointer"
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  return (
    <div data-testid="super-crm-audiences-panel" className="space-y-4">
      {feedback && (
        <div
          role={feedback.kind === 'err' ? 'alert' : 'status'}
          className={`rounded-xl px-4 py-2.5 text-xs font-medium border flex items-center justify-between gap-2 ${
            feedback.kind === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() => setFeedback(null)}
            className="cursor-pointer opacity-70 hover:opacity-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span>Perfis analisados</span>
            <Users className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {discovery.summary.totalProfiles}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {discovery.summary.hotProfilesCount} perfis quentes
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span>Com intenção clara</span>
            <Flame className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {discovery.summary.profilesWithIntents}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {discovery.summary.uniqueIntentsDetected} sinais distintos
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span>Públicos sugeridos</span>
            <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          </div>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {discovery.summary.suggestedCount}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            novos nichos detectados
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span>Públicos salvos</span>
            <Target className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p
            data-testid="super-crm-audiences-saved-count"
            className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400"
          >
            {discovery.summary.savedCount}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            prontos p/ tag e CSV
          </p>
        </div>
      </div>

      {/* Sub-navigation bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {[
            { id: 'suggestions' as const, label: `Sugestões (${discovery.suggestions.length})`, icon: Sparkles },
            { id: 'builder' as const, label: 'Criar novo público', icon: Plus },
            { id: 'saved' as const, label: `Públicos salvos (${discovery.savedAudiences.length})`, icon: Target },
            { id: 'profiles' as const, label: `Perfis de intenção (${discovery.profiles.length})`, icon: Users },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`audiences-subtab-${tab.id}`}
                onClick={() => setSubView(tab.id)}
                className={`inline-flex h-8.5 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={refreshing}
          onClick={() => void loadDiscovery(true)}
          className="inline-flex h-8.5 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Reanalisar leads
        </button>
      </div>

      {/* 1) Auto-discovered Suggestions */}
      {subView === 'suggestions' && (
        <div className="space-y-3">
          {discovery.suggestions.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Nenhuma sugestão automática detectada ainda.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Use o criador manual para definir palavras-chave e montar públicos para novos nichos.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
              {discovery.suggestions.map((sug) => {
                const alreadySaved = savedKeys.has(sug.key);
                const isExpanded = expandedKey === `sug-${sug.key}`;
                return (
                  <article
                    key={sug.key}
                    data-testid={`audience-suggestion-${sug.key}`}
                    className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-4 flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                          Novo nicho: {sug.targetNicheName}
                        </p>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                          {sug.name}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          {sug.description}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                          {sug.metrics.leadCount}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          {sug.metrics.leadCount === 1 ? 'lead' : 'leads'} · {sug.metrics.distinctTenantsCount} {sug.metrics.distinctTenantsCount === 1 ? 'tenant' : 'tenants'}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-[11px] bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 rounded-xl p-2.5">
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 block text-[10px]">Potencial</span>
                        <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                          {formatBRL(sug.metrics.totalValueBRL)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 block text-[10px]">Quentes</span>
                        <span className="font-mono tabular-nums font-bold text-red-700 dark:text-red-300">
                          {sug.metrics.hotCount} de {sug.metrics.leadCount}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 block text-[10px]">Score médio</span>
                        <span className="font-mono tabular-nums font-bold text-slate-800 dark:text-slate-100">
                          {sug.metrics.avgScore}/100
                        </span>
                      </div>
                    </div>

                    <div className="text-[11.5px] text-slate-600 dark:text-slate-300 bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/60 rounded-lg px-3 py-2">
                      <span className="font-semibold text-emerald-800 dark:text-emerald-300">Oferta sugerida: </span>
                      {sug.recommendedOffer}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1 mt-auto">
                      <button
                        type="button"
                        disabled={busyId === sug.key || alreadySaved}
                        onClick={() => void handleSaveSuggestionDirect(sug)}
                        className={`inline-flex h-8 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-60 ${
                          alreadySaved
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                            : 'bg-[#009966] hover:bg-[#007a55] text-white'
                        }`}
                      >
                        {busyId === sug.key ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : alreadySaved ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Target className="w-3.5 h-3.5" />
                        )}
                        {alreadySaved ? 'Já salvo' : 'Salvar público'}
                      </button>

                      <button
                        type="button"
                        data-testid={`suggestion-create-campaign-${sug.key}`}
                        disabled={sug.members.length === 0}
                        onClick={() =>
                          setCampaignModalState({
                            audience: {
                              name: sug.name,
                              targetNicheName: sug.targetNicheName,
                              targetNicheSlug: sug.targetNicheSlug,
                              recommendedOffer: sug.recommendedOffer,
                              members: sug.members,
                              metrics: sug.metrics,
                            },
                          })
                        }
                        className="inline-flex h-8 items-center gap-1.5 px-2.5 rounded-lg text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer disabled:opacity-50"
                      >
                        <Megaphone className="w-3.5 h-3.5" />
                        Criar campanha
                      </button>

                      <button
                        type="button"
                        onClick={() => loadSuggestionIntoBuilder(sug)}
                        className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        Personalizar
                      </button>

                      <button
                        type="button"
                        onClick={() => handleExportAudienceCsv(sug)}
                        className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        CSV
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpandedKey(isExpanded ? null : `sug-${sug.key}`)}
                        className="inline-flex h-8 items-center gap-1 px-2 rounded-lg text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white ml-auto cursor-pointer"
                      >
                        {isExpanded ? 'Ocultar' : 'Ver leads'}
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-slate-100 dark:border-slate-800 pt-2.5 space-y-1.5 max-h-56 overflow-y-auto">
                        {sug.members.map((m) => (
                          <div
                            key={m.compositeKey}
                            className="flex items-center justify-between gap-2 text-[11px] rounded-lg px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950/60"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-slate-800 dark:text-slate-100">{m.leadName}</span>
                              <span className="text-slate-500 dark:text-slate-400 ml-1.5">
                                {m.tenantName}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${TEMP_BADGE[m.temperature]}`}>
                                {m.score}
                              </span>
                              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                                {formatBRL(m.dealValueBRL)}
                              </span>
                              <button
                                type="button"
                                onClick={() => void onOpenTenantLead(m.tenantId, m.leadId)}
                                title="Abrir lead no CRM do tenant"
                                className="text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                              >
                                <ExternalLink className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 2) Interactive Custom Audience Builder */}
      {subView === 'builder' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <form
            onSubmit={handleSaveBuilder}
            data-testid="super-crm-audience-builder-form"
            className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Montar público para novo nicho
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Combine intenções detectadas, temperatura, score e palavras-chave para segmentar todos os leads existentes.
                </p>
              </div>
              <button
                type="button"
                onClick={resetBuilder}
                className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 underline cursor-pointer shrink-0"
              >
                Limpar
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Nome do público *</span>
                <input
                  type="text"
                  required
                  data-testid="builder-audience-name"
                  value={builderName}
                  onChange={(e) => setBuilderName(e.target.value)}
                  placeholder="Ex.: Compradores B2B Pronta-Entrega"
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3 text-xs text-slate-900 dark:text-slate-100"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Novo nicho alvo *</span>
                <input
                  type="text"
                  required
                  data-testid="builder-target-niche"
                  value={builderTargetNiche}
                  onChange={(e) => setBuilderTargetNiche(e.target.value)}
                  placeholder="Ex.: Distribuidora de Cosméticos B2B"
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3 text-xs text-slate-900 dark:text-slate-100"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Nicho base do sistema</span>
                <select
                  value={builderBaseNicheId}
                  onChange={(e) => setBuilderBaseNicheId(e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-2.5 text-xs text-slate-900 dark:text-slate-100"
                >
                  {niches.map((niche) => (
                    <option key={niche.id} value={niche.id}>
                      {niche.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Regra de combinação</span>
                <select
                  value={builderMatchMode}
                  onChange={(e) => setBuilderMatchMode(e.target.value as 'any' | 'all')}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-2.5 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="any">Basta ter QUALQUER intenção marcada</option>
                  <option value="all">Precisa ter TODAS as intenções marcadas</option>
                </select>
              </label>
            </div>

            {/* Intent Checkboxes grouped */}
            <div className="space-y-2.5 pt-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Intenções da inteligência ({builderIntents.length} selecionadas)
              </span>
              {(['compra', 'operacional', 'vertical'] as const).map((cat) => {
                const items = INTENT_SIGNAL_SPECS.filter((s) => s.category === cat);
                return (
                  <div key={cat} className="space-y-1.5">
                    <p className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                      {CATEGORY_LABELS[cat]}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {items.map((spec) => {
                        const active = builderIntents.includes(spec.id);
                        const count = discovery.intentsCatalog.find((c) => c.id === spec.id)?.count ?? 0;
                        return (
                          <button
                            key={spec.id}
                            type="button"
                            onClick={() => toggleBuilderIntent(spec.id)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                              active
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-slate-50 dark:bg-slate-950/60 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                            }`}
                          >
                            {spec.shortLabel}
                            <span className={`font-mono tabular-nums text-[10px] ${active ? 'text-white/85' : 'text-slate-400'}`}>
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Temperatura</span>
                <div className="flex items-center gap-1.5">
                  {(['quente', 'morno', 'frio'] as LeadTemperature[]).map((temp) => {
                    const active = builderTemps.includes(temp);
                    return (
                      <button
                        key={temp}
                        type="button"
                        onClick={() => toggleBuilderTemp(temp)}
                        className={`flex-1 h-9 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                          active
                            ? 'bg-slate-900 dark:bg-emerald-700 text-white border-slate-900 dark:border-emerald-600'
                            : 'bg-white dark:bg-slate-950/70 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {TEMP_LABELS[temp]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Score mín. (0–100)</span>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={builderMinScore}
                  onChange={(e) => setBuilderMinScore(e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-2.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Valor mín. (R$)</span>
                <input
                  type="number"
                  min="0"
                  value={builderMinValue}
                  onChange={(e) => setBuilderMinValue(e.target.value)}
                  placeholder="Opcional"
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-2.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Valor máx. (R$)</span>
                <input
                  type="number"
                  min="0"
                  value={builderMaxValue}
                  onChange={(e) => setBuilderMaxValue(e.target.value)}
                  placeholder="Opcional"
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-2.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Nicho de origem</span>
                <select
                  value={builderSourceNiche}
                  onChange={(e) => setBuilderSourceNiche(e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-2.5 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="all">Todos os nichos</option>
                  {niches.map((n) => (
                    <option key={n.id} value={n.id}>{n.name}</option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Tenant de origem</span>
                <select
                  value={builderSourceTenant}
                  onChange={(e) => setBuilderSourceTenant(e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-2.5 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="all">Todos os tenants</option>
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>{t.companyName}</option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Palavras-chave extras (separadas por vírgula)
              </span>
              <input
                type="text"
                value={builderKeywords}
                onChange={(e) => setBuilderKeywords(e.target.value)}
                placeholder="Ex.: cnpj, pronta entrega, financiamento, implante"
                className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3 text-xs text-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Oferta recomendada para este nicho</span>
              <input
                type="text"
                value={builderOffer}
                onChange={(e) => setBuilderOffer(e.target.value)}
                placeholder="Ex.: Diagnóstico gratuito + condição especial via PIX"
                className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3 text-xs text-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Prompt inicial do agente IA para o novo nicho
              </span>
              <textarea
                rows={3}
                value={builderPrompt}
                onChange={(e) => setBuilderPrompt(e.target.value)}
                placeholder="Como a IA deve abordar e converter este público neste novo nicho..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 resize-y"
              />
            </label>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                data-testid="builder-save-audience-btn"
                disabled={savingBuilder}
                className="inline-flex h-9 items-center gap-1.5 px-4 rounded-lg text-xs font-semibold text-white bg-[#009966] hover:bg-[#007a55] disabled:opacity-60 cursor-pointer"
              >
                {savingBuilder ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Target className="w-3.5 h-3.5" />}
                Salvar público para novo nicho
              </button>
              <button
                type="button"
                data-testid="builder-create-campaign-btn"
                disabled={!builderPreview || builderPreview.members.length === 0}
                onClick={() => {
                  if (!builderPreview) return;
                  const targetNiche = builderTargetNiche.trim() || 'Novo Nicho';
                  setCampaignModalState({
                    audience: {
                      name: builderName.trim() || `Público ${targetNiche}`,
                      targetNicheName: targetNiche,
                      targetNicheSlug: slugifyNicheName(targetNiche),
                      recommendedOffer: builderOffer.trim() || undefined,
                      members: builderPreview.members,
                      metrics: builderPreview.metrics,
                    },
                    defaultProjectTenantId:
                      builderSourceTenant !== 'all' ? builderSourceTenant : undefined,
                  });
                }}
                className="inline-flex h-9 items-center gap-1.5 px-3.5 rounded-lg text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer disabled:opacity-50"
              >
                <Megaphone className="w-3.5 h-3.5" />
                Criar campanha com este público
              </button>
              {builderTargetNiche.trim() && (
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  slug: {slugifyNicheName(builderTargetNiche)}
                </span>
              )}
            </div>
          </form>

          {/* Live Audience Preview */}
          <aside className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Prévia ao vivo do público
              </h3>
              <span
                data-testid="builder-preview-count"
                className="font-mono tabular-nums text-xs font-bold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
              >
                {builderPreview?.metrics.leadCount ?? 0} leads
              </span>
            </div>

            {builderPreview && (
              <>
                <div className="grid grid-cols-3 gap-2 text-[11px] bg-slate-50 dark:bg-slate-950/60 rounded-xl p-2.5 border border-slate-100 dark:border-slate-800">
                  <div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Valor total</span>
                    <strong className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatBRL(builderPreview.metrics.totalValueBRL)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Quentes</span>
                    <strong className="font-mono tabular-nums text-red-700 dark:text-red-300">
                      {builderPreview.metrics.hotCount}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Score médio</span>
                    <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                      {builderPreview.metrics.avgScore}
                    </strong>
                  </div>
                </div>

                {builderPreview.members.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center">
                    Nenhum lead corresponde aos critérios atuais. Ajuste as intenções ou score mínimo.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
                    {builderPreview.members.map((m) => (
                      <div
                        key={m.compositeKey}
                        className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-white truncate">{m.leadName}</p>
                          <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                            {m.tenantName} · {m.nicheName}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className={`inline-flex px-1.5 py-0.5 rounded border text-[10px] font-bold ${TEMP_BADGE[m.temperature]}`}>
                            {TEMP_LABELS[m.temperature]} · {m.score}
                          </span>
                          <p className="text-[10.5px] font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200 mt-0.5">
                            {formatBRL(m.dealValueBRL)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </aside>
        </div>
      )}

      {/* 3) Saved Audiences */}
      {subView === 'saved' && (
        <div className="space-y-3">
          {discovery.savedAudiences.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Você ainda não salvou nenhum público.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Salve uma sugestão automática ou monte um público personalizado para começar.
              </p>
              <button
                type="button"
                onClick={() => setSubView('suggestions')}
                className="inline-flex h-8 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold text-white bg-[#009966] hover:bg-[#007a55] cursor-pointer mt-1"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Ver sugestões automáticas
              </button>
            </div>
          ) : (
            discovery.savedAudiences.map((aud) => {
              const isExpanded = expandedKey === `aud-${aud.id}`;
              return (
                <article
                  key={aud.id}
                  data-testid="saved-audience-card"
                  className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        Nicho alvo: {aud.targetNicheName} · <span className="font-mono">#{aud.targetNicheSlug}</span>
                      </p>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                        {aud.name}
                      </h3>
                      {aud.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{aud.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-right shrink-0">
                      <div>
                        <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                          {aud.metrics.leadCount}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          {aud.metrics.distinctTenantsCount} tenants · {formatBRL(aud.metrics.totalValueBRL)}
                        </p>
                      </div>
                    </div>
                  </div>

                  {aud.recommendedOffer && (
                    <p className="text-[11.5px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 rounded-lg px-3 py-2">
                      <strong className="text-slate-800 dark:text-slate-100">Oferta: </strong>
                      {aud.recommendedOffer}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === `tag-${aud.id}` || aud.metrics.leadCount === 0}
                      onClick={() => void handleTagAudience(aud)}
                      className="inline-flex h-8 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold text-white bg-[#009966] hover:bg-[#007a55] cursor-pointer disabled:opacity-55"
                    >
                      {busyId === `tag-${aud.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Tag className="w-3.5 h-3.5" />}
                      Aplicar tag #{aud.targetNicheSlug}
                    </button>

                    <button
                      type="button"
                      data-testid={`create-campaign-audience-${aud.id}`}
                      disabled={busyId === `camp-${aud.id}` || aud.metrics.leadCount === 0}
                      onClick={() =>
                        setCampaignModalState({
                          audience: {
                            audienceId: aud.id,
                            name: aud.name,
                            targetNicheName: aud.targetNicheName,
                            targetNicheSlug: aud.targetNicheSlug,
                            recommendedOffer: aud.recommendedOffer,
                            members: aud.members,
                            metrics: aud.metrics,
                          },
                        })
                      }
                      className="inline-flex h-8 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer disabled:opacity-55"
                    >
                      {busyId === `camp-${aud.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Megaphone className="w-3.5 h-3.5" />}
                      Criar campanha
                    </button>

                    <button
                      type="button"
                      disabled={aud.members.length === 0}
                      onClick={() => handleExportAudienceCsv(aud)}
                      className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Exportar CSV
                    </button>

                    {aud.recommendedPrompt && (
                      <button
                        type="button"
                        onClick={() => void handleCopyPrompt(aud.id, aud.recommendedPrompt)}
                        className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {copiedId === aud.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        Copiar prompt IA
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busyId === `re-${aud.id}`}
                      onClick={() => void handleRecomputeAudience(aud)}
                      className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-55"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${busyId === `re-${aud.id}` ? 'animate-spin' : ''}`} />
                      Recalcular
                    </button>

                    <button
                      type="button"
                      onClick={() => setExpandedKey(isExpanded ? null : `aud-${aud.id}`)}
                      className="inline-flex h-8 items-center gap-1 px-2 rounded-lg text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      {isExpanded ? 'Ocultar leads' : `Ver ${aud.members.length} leads`}
                    </button>

                    {confirmDeleteId === aud.id ? (
                      <div className="inline-flex items-center gap-1 ml-auto">
                        <button
                          type="button"
                          disabled={busyId === `del-${aud.id}`}
                          onClick={() => void handleDeleteAudience(aud)}
                          className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-[11px] font-bold text-white bg-red-700 hover:bg-red-800 cursor-pointer"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="inline-flex h-8 items-center px-2 rounded-lg text-[11px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(aud.id)}
                        className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 hover:bg-red-100 dark:hover:bg-red-900/60 ml-auto cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Excluir
                      </button>
                    )}
                  </div>

                  {isExpanded && (
                    <div className="border-t border-slate-100 dark:border-slate-800 pt-2.5 space-y-1.5 max-h-60 overflow-y-auto">
                      {aud.members.map((m) => (
                        <div
                          key={m.compositeKey}
                          className="flex items-center justify-between gap-2 text-[11px] rounded-lg px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950/60"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-800 dark:text-slate-100">{m.leadName}</span>
                            <span className="text-slate-500 dark:text-slate-400 ml-1.5">
                              {m.tenantName} · {m.phone}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${TEMP_BADGE[m.temperature]}`}>
                              {TEMP_LABELS[m.temperature]} · {m.score}
                            </span>
                            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                              {formatBRL(m.dealValueBRL)}
                            </span>
                            <button
                              type="button"
                              onClick={() => void onOpenTenantLead(m.tenantId, m.leadId)}
                              title="Abrir lead no CRM do tenant"
                              className="text-emerald-700 dark:text-emerald-400 cursor-pointer"
                            >
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}

      {/* 4) Lead Intelligence Profiles Table */}
      {subView === 'profiles' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl overflow-hidden">
          <div className="p-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={profileQuery}
                onChange={(e) => setProfileQuery(e.target.value)}
                placeholder="Buscar perfil por lead, tenant, intenção ou nicho sugerido..."
                className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </div>
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {filteredProfiles.length} perfis
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[820px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">Lead / Tenant</th>
                  <th className="py-2.5 px-3">Inteligência</th>
                  <th className="py-2.5 px-3">Intenções detectadas</th>
                  <th className="py-2.5 px-3">Novo nicho sugerido</th>
                  <th className="py-2.5 px-3 text-right">Valor</th>
                  <th className="py-2.5 px-4 text-right">CRM</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {filteredProfiles.map((p) => (
                  <tr key={p.compositeKey} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <p className="font-bold text-slate-900 dark:text-white">{p.leadName}</p>
                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                        {p.tenantName} · {p.nicheName}
                      </p>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded border text-[10.5px] font-bold font-mono tabular-nums ${TEMP_BADGE[p.temperature]}`}>
                        {TEMP_LABELS[p.temperature]} · {p.intelligenceScore}
                      </span>
                    </td>
                    <td className="py-3 px-3 max-w-[260px]">
                      {p.detectedIntents.length === 0 ? (
                        <span className="text-[11px] text-slate-400">Sem sinal explícito</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {p.detectedIntents.slice(0, 4).map((d) => (
                            <span
                              key={d.id}
                              title={`Fonte: ${d.source}`}
                              className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[10px] font-medium"
                            >
                              {d.shortLabel}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-[11.5px] font-medium text-emerald-700 dark:text-emerald-400">
                      {p.suggestedNewNicheName}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      {formatBRL(p.dealValueBRL)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void onOpenTenantLead(p.tenantId, p.leadId)}
                        className="inline-flex h-7 items-center gap-1 px-2.5 rounded-md text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Abrir
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {campaignModalState && (
        <AudienceAdCampaignModal
          audience={campaignModalState.audience}
          tenants={tenants}
          defaultProjectTenantId={campaignModalState.defaultProjectTenantId}
          onClose={() => setCampaignModalState(null)}
          onCreateInternalCampaign={
            campaignModalState.audience.audienceId
              ? handleCreateCampaignFromAudience
              : undefined
          }
        />
      )}
    </div>
  );
}
