import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Edit3,
  History,
  Loader2,
  Megaphone,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteSuperCrmAdCampaignApi,
  duplicateSuperCrmAdCampaignApi,
  fetchSuperCrmAdCampaignsApi,
  fetchSuperCrmAdsStatusApi,
  recordSuperCrmAdCampaignExportApi,
  updateSuperCrmAdCampaignApi,
  type SuperCrmAdsStatus,
} from '../api';
import { formatBRL } from '../../shared/consortium';
import type { TenantRecord } from '../../shared/tenants';
import {
  AD_CAMPAIGN_STATUS_LABELS,
  AD_OBJECTIVE_LABELS,
  buildGoogleAdsEditorCsv,
  buildMetaAdsCampaignCsv,
  resolveEffectiveVariants,
  slugifyAdToken,
  validateAdCampaignReadiness,
  type AdCampaignAudienceContext,
  type AdCampaignStatus,
  type SuperCrmAdCampaignRecord,
} from '../../shared/adCampaignExport';
import { AudienceAdCampaignModal } from './AudienceAdCampaignModal';

interface SuperCrmAdsCampaignsPanelProps {
  tenants: TenantRecord[];
  onGoToAudiences: () => void;
}

const STATUS_BADGE: Record<AdCampaignStatus, string> = {
  rascunho: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700',
  exportada_csv: 'bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-200 border-sky-200 dark:border-sky-800',
  enviada_meta: 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200 border-blue-200 dark:border-blue-800',
  enviada_google: 'bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border-amber-200 dark:border-amber-800',
  pausada: 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  arquivada: 'bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800',
};

const PLATFORM_LABEL: Record<string, string> = {
  meta_ads: 'Meta Ads',
  google_ads: 'Google Ads',
  whatsapp_interno: 'WhatsApp Interno',
  json_bundle: 'Pacote JSON',
};

const EMPTY_AUDIENCE_CONTEXT: AdCampaignAudienceContext = {
  name: 'Segmentação Livre',
  targetNicheName: 'Captação Geral',
  targetNicheSlug: 'captacao-geral',
  members: [],
  metrics: {
    leadCount: 0,
    distinctTenantsCount: 0,
    hotCount: 0,
    warmCount: 0,
    coldCount: 0,
    totalValueBRL: 0,
    avgScore: 0,
    waitingCount: 0,
  },
};

function downloadCsv(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function SuperCrmAdsCampaignsPanel({
  tenants,
  onGoToAudiences,
}: SuperCrmAdsCampaignsPanelProps) {
  const [campaigns, setCampaigns] = useState<SuperCrmAdCampaignRecord[]>([]);
  const [adsStatus, setAdsStatus] = useState<SuperCrmAdsStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AdCampaignStatus>('all');
  const [tenantFilter, setTenantFilter] = useState('all');
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [modalState, setModalState] = useState<{
    audience: AdCampaignAudienceContext;
    existingCampaign: SuperCrmAdCampaignRecord | null;
    defaultProjectTenantId?: string;
  } | null>(null);

  const showToast = (kind: 'ok' | 'err', text: string) => {
    setFeedback({ kind, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3800);
  };

  const loadData = useCallback(async (isSilent = false) => {
    if (isSilent) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [listRes, statusRes] = await Promise.all([
        fetchSuperCrmAdCampaignsApi(),
        fetchSuperCrmAdsStatusApi().catch(() => null),
      ]);
      setCampaigns(listRes.campaigns);
      if (statusRes) setAdsStatus(statusRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar campanhas Ads.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const filteredCampaigns = useMemo(() => {
    const q = query.trim().toLowerCase();
    return campaigns.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (tenantFilter !== 'all' && c.draft.projectTenantId !== tenantFilter) return false;
      if (!q) return true;
      const hay = [
        c.draft.campaignName,
        c.draft.projectName,
        c.draft.targetNicheName,
        c.draft.audienceName,
        ...c.draft.keywords,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [campaigns, query, statusFilter, tenantFilter]);

  const summary = useMemo(() => {
    const active = campaigns.filter((c) => c.status !== 'arquivada');
    const drafts = active.filter((c) => c.status === 'rascunho').length;
    const exported = active.filter(
      (c) =>
        c.status === 'exportada_csv' ||
        c.status === 'enviada_meta' ||
        c.status === 'enviada_google',
    ).length;
    const dailyBudgetTotal = active.reduce((sum, c) => sum + (Number(c.draft.dailyBudgetBRL) || 0), 0);
    return {
      total: campaigns.length,
      drafts,
      exported,
      dailyBudgetTotal,
    };
  }, [campaigns]);

  const openNewCampaignModal = () => {
    const preferredTenant = tenantFilter !== 'all' ? tenantFilter : tenants[0]?.id;
    setModalState({
      audience: EMPTY_AUDIENCE_CONTEXT,
      existingCampaign: null,
      defaultProjectTenantId: preferredTenant,
    });
  };

  const openEditCampaignModal = (camp: SuperCrmAdCampaignRecord) => {
    setModalState({
      audience: {
        audienceId: camp.draft.audienceId,
        name: camp.draft.audienceName,
        targetNicheName: camp.draft.targetNicheName,
        targetNicheSlug: camp.draft.targetNicheSlug,
        members: camp.audienceMembers,
        metrics: camp.audienceMetrics,
      },
      existingCampaign: camp,
      defaultProjectTenantId: camp.draft.projectTenantId,
    });
  };

  const handleCampaignSaved = (updated: SuperCrmAdCampaignRecord) => {
    setCampaigns((prev) => {
      const idx = prev.findIndex((c) => c.id === updated.id);
      if (idx === -1) return [updated, ...prev];
      const next = [...prev];
      next[idx] = updated;
      return next;
    });
  };

  const handleDuplicate = async (camp: SuperCrmAdCampaignRecord) => {
    setBusyId(`dup-${camp.id}`);
    try {
      const res = await duplicateSuperCrmAdCampaignApi(camp.id);
      setCampaigns(res.campaigns);
      showToast('ok', `Cópia "${res.campaign.draft.campaignName}" criada como rascunho.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Falha ao duplicar campanha.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleArchive = async (camp: SuperCrmAdCampaignRecord) => {
    const nextStatus: AdCampaignStatus = camp.status === 'arquivada' ? 'rascunho' : 'arquivada';
    setBusyId(`arch-${camp.id}`);
    try {
      const res = await updateSuperCrmAdCampaignApi(camp.id, { status: nextStatus });
      setCampaigns(res.campaigns);
      showToast(
        'ok',
        nextStatus === 'arquivada'
          ? `Campanha "${camp.draft.campaignName}" arquivada.`
          : `Campanha "${camp.draft.campaignName}" restaurada para rascunho.`,
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Falha ao atualizar status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (camp: SuperCrmAdCampaignRecord) => {
    setBusyId(`del-${camp.id}`);
    try {
      const res = await deleteSuperCrmAdCampaignApi(camp.id);
      setCampaigns(res.campaigns);
      setConfirmDeleteId(null);
      showToast('ok', `Campanha "${camp.draft.campaignName}" excluída.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Falha ao excluir campanha.');
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickCsv = async (camp: SuperCrmAdCampaignRecord, platform: 'meta_ads' | 'google_ads') => {
    const slug = slugifyAdToken(`${camp.draft.projectName}_${camp.draft.targetNicheSlug}`) || 'campanha';
    if (platform === 'meta_ads') {
      downloadCsv(`meta-ads-campanha-${slug}.csv`, buildMetaAdsCampaignCsv(camp.draft));
    } else {
      downloadCsv(`google-ads-editor-${slug}.csv`, buildGoogleAdsEditorCsv(camp.draft));
    }
    try {
      const res = await recordSuperCrmAdCampaignExportApi(camp.id, {
        platform,
        mode: 'csv_download',
        detail:
          platform === 'meta_ads'
            ? 'CSV Meta Ads Manager baixado (PAUSED).'
            : 'CSV Google Ads Editor baixado (Paused).',
      });
      setCampaigns(res.campaigns);
    } catch {
      // ignore non-critical log failure
    }
    showToast(
      'ok',
      platform === 'meta_ads'
        ? `CSV Meta Ads baixado para "${camp.draft.campaignName}".`
        : `CSV Google Ads Editor baixado para "${camp.draft.campaignName}".`,
    );
  };

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-10 flex flex-col items-center justify-center gap-2 text-slate-500">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
        <p className="text-xs font-medium">Carregando Central de Campanhas Ads...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-medium text-red-800 dark:text-red-200">{error}</p>
        <button
          type="button"
          onClick={() => void loadData(false)}
          className="inline-flex h-8 items-center px-3 rounded-lg text-xs font-semibold text-white bg-red-700 hover:bg-red-800 cursor-pointer"
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  return (
    <div data-testid="super-crm-ads-panel" className="space-y-4">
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
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Hairline Ledger */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 dark:divide-slate-800 overflow-hidden">
        <div className="p-4">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Campanhas salvas</p>
          <p
            data-testid="ads-summary-total"
            className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white"
          >
            {summary.total}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Rascunhos ativos</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-700 dark:text-slate-200">
            {summary.drafts}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Exportadas / API</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {summary.exported}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Verba diária planejada</p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatBRL(summary.dailyBudgetTotal)}
          </p>
        </div>
        <div className="p-4 col-span-2 lg:col-span-1">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Status das APIs</p>
          <div className="mt-1.5 space-y-1 text-[11px] font-medium">
            <p className="text-slate-700 dark:text-slate-200">
              Meta Ads:{' '}
              <strong className={adsStatus?.metaAdsConfigured ? 'text-emerald-600' : 'text-amber-600'}>
                {adsStatus?.metaAdsConfigured ? 'Conectada' : 'Modo CSV'}
              </strong>
            </p>
            <p className="text-slate-700 dark:text-slate-200">
              Google Ads:{' '}
              <strong className={adsStatus?.googleAdsConfigured ? 'text-emerald-600' : 'text-amber-600'}>
                {adsStatus?.googleAdsConfigured ? 'Conectada' : 'Modo CSV'}
              </strong>
            </p>
          </div>
        </div>
      </div>

      {/* Filter & Actions Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar campanha, projeto, nicho ou palavra-chave..."
            className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 text-xs"
          />
        </div>

        <select
          aria-label="Filtrar por status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | AdCampaignStatus)}
          className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 px-2.5 text-xs"
        >
          <option value="all">Todos os status</option>
          {(Object.keys(AD_CAMPAIGN_STATUS_LABELS) as AdCampaignStatus[]).map((st) => (
            <option key={st} value={st}>
              {AD_CAMPAIGN_STATUS_LABELS[st]}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar por projeto"
          value={tenantFilter}
          onChange={(e) => setTenantFilter(e.target.value)}
          className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 px-2.5 text-xs"
        >
          <option value="all">Todos os projetos</option>
          {tenants.map((t) => (
            <option key={t.id} value={t.id}>
              {t.companyName}
            </option>
          ))}
        </select>

        <button
          type="button"
          disabled={refreshing}
          onClick={() => void loadData(true)}
          className="inline-flex h-9 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Atualizar
        </button>

        <button
          type="button"
          data-testid="ads-new-campaign-btn"
          onClick={openNewCampaignModal}
          className="inline-flex h-9 items-center gap-1.5 px-3.5 rounded-lg text-xs font-semibold text-white bg-[#009966] hover:bg-[#007a55] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Nova campanha Ads
        </button>
      </div>

      {/* List */}
      {filteredCampaigns.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-10 text-center space-y-3">
          <Megaphone className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
          <div>
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
              {campaigns.length === 0
                ? 'Nenhuma campanha Ads salva ainda.'
                : 'Nenhuma campanha corresponde aos filtros.'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Crie uma campanha completa com criativos A/B e segmentação, ou parta direto de um público salvo em Públicos &amp; Nichos.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={openNewCampaignModal}
              className="inline-flex h-9 items-center gap-1.5 px-4 rounded-lg text-xs font-semibold text-white bg-[#009966] hover:bg-[#007a55] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Criar nova campanha
            </button>
            <button
              type="button"
              onClick={onGoToAudiences}
              className="inline-flex h-9 items-center gap-1.5 px-3.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Escolher público salvo
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredCampaigns.map((camp) => {
            const variantsCount = resolveEffectiveVariants(camp.draft).length;
            const readiness = validateAdCampaignReadiness(camp.draft, camp.audienceMetrics.leadCount);
            const isExpanded = expandedHistoryId === camp.id;
            return (
              <article
                key={camp.id}
                data-testid="saved-ad-campaign-card"
                className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded border text-[10.5px] font-semibold ${STATUS_BADGE[camp.status]}`}
                      >
                        {AD_CAMPAIGN_STATUS_LABELS[camp.status]}
                      </span>
                      <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        {camp.draft.projectName}
                      </span>
                      <span className="text-[11px] text-slate-400">·</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {AD_OBJECTIVE_LABELS[camp.draft.objective]}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {camp.draft.campaignName}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Nicho: <strong>{camp.draft.targetNicheName}</strong> · Público: {camp.draft.audienceName} ({camp.audienceMetrics.leadCount} leads)
                    </p>
                  </div>

                  <div className="flex items-center gap-4 text-right shrink-0">
                    <div>
                      <p className="text-[10px] text-slate-500 uppercase tracking-wider">Verba</p>
                      <p className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        {formatBRL(camp.draft.dailyBudgetBRL)}/dia
                      </p>
                      <p className="text-[10px] font-mono tabular-nums text-slate-400">
                        ~{formatBRL(camp.draft.dailyBudgetBRL * 30)}/mês
                      </p>
                    </div>
                    <div className="w-24">
                      <div className="flex items-center justify-between text-[10px] mb-1">
                        <span className="text-slate-500">Prontidão</span>
                        <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                          {readiness.score}%
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            readiness.status === 'pronta'
                              ? 'bg-emerald-500'
                              : readiness.status === 'atencao'
                                ? 'bg-amber-500'
                                : 'bg-red-500'
                          }`}
                          style={{ width: `${readiness.score}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-2.5">
                  <span>{variantsCount} criativo{variantsCount > 1 ? 's' : ''} A/B</span>
                  <span>{camp.draft.keywords.length} palavras-chave</span>
                  <span>{(camp.draft.negativeKeywords ?? []).length} negativas</span>
                  <span>{(camp.draft.sitelinks ?? []).length} sitelinks</span>
                  <span>{camp.exports.length} exportação(ões)</span>
                  <span className="ml-auto font-mono text-[10.5px]">
                    Atualizada em {formatShortDate(camp.updatedAt)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid={`edit-ad-campaign-${camp.id}`}
                    onClick={() => openEditCampaignModal(camp)}
                    className="inline-flex h-8 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold text-white bg-[#009966] hover:bg-[#007a55] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Editar / Exportar
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleQuickCsv(camp, 'meta_ads')}
                    className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-xs font-semibold text-blue-800 dark:text-blue-200 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV Meta
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleQuickCsv(camp, 'google_ads')}
                    className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-xs font-semibold text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV Google
                  </button>

                  <button
                    type="button"
                    data-testid={`duplicate-ad-campaign-${camp.id}`}
                    disabled={busyId === `dup-${camp.id}`}
                    onClick={() => void handleDuplicate(camp)}
                    className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-55"
                  >
                    {busyId === `dup-${camp.id}` ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    Duplicar
                  </button>

                  <button
                    type="button"
                    disabled={busyId === `arch-${camp.id}`}
                    onClick={() => void handleToggleArchive(camp)}
                    className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-55"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    {camp.status === 'arquivada' ? 'Restaurar' : 'Arquivar'}
                  </button>

                  {camp.exports.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setExpandedHistoryId(isExpanded ? null : camp.id)}
                      className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5" />
                      Histórico
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  )}

                  {confirmDeleteId === camp.id ? (
                    <div className="inline-flex items-center gap-1 ml-auto">
                      <button
                        type="button"
                        disabled={busyId === `del-${camp.id}`}
                        onClick={() => void handleDelete(camp)}
                        className="inline-flex h-8 items-center px-2.5 rounded-lg text-[11px] font-bold text-white bg-red-700 hover:bg-red-800 cursor-pointer"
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
                      data-testid={`delete-ad-campaign-${camp.id}`}
                      onClick={() => setConfirmDeleteId(camp.id)}
                      className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 hover:bg-red-100 ml-auto cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Excluir
                    </button>
                  )}
                </div>

                {isExpanded && camp.exports.length > 0 && (
                  <div className="border-t border-slate-100 dark:border-slate-800 pt-2.5 space-y-1.5 max-h-48 overflow-y-auto">
                    {camp.exports.map((ev) => (
                      <div
                        key={ev.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-[11px] rounded-lg px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950/60"
                      >
                        <div className="min-w-0">
                          <strong className="text-slate-800 dark:text-slate-100">
                            {PLATFORM_LABEL[ev.platform] ?? ev.platform}
                          </strong>
                          <span className="text-slate-500 ml-1.5">
                            {ev.detail ?? ev.mode}
                          </span>
                          {ev.externalCampaignId && (
                            <span className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400 ml-1.5">
                              ID: {ev.externalCampaignId}
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-[10.5px] text-slate-400 shrink-0">
                          {formatShortDate(ev.at)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {modalState && (
        <AudienceAdCampaignModal
          audience={modalState.audience}
          tenants={tenants}
          defaultProjectTenantId={modalState.defaultProjectTenantId}
          existingCampaign={modalState.existingCampaign}
          onClose={() => setModalState(null)}
          onCampaignSaved={handleCampaignSaved}
        />
      )}
    </div>
  );
}
