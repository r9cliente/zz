import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  Layers,
  Loader2,
  Megaphone,
  Plus,
  Save,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  createSuperCrmAdCampaignApi,
  exportSuperCrmAdCampaignApi,
  fetchSuperCrmAdsStatusApi,
  recordSuperCrmAdCampaignExportApi,
  updateSuperCrmAdCampaignApi,
  type SuperCrmAdsStatus,
} from '../api';
import { formatBRL } from '../../shared/consortium';
import type { TenantRecord } from '../../shared/tenants';
import {
  AD_BID_STRATEGY_LABELS,
  AD_GENDER_LABELS,
  AD_OBJECTIVE_LABELS,
  AD_PLACEMENT_OPTIONS,
  DEFAULT_TARGETING,
  buildAdCampaignJsonBundle,
  buildDefaultAdCampaignDraft,
  buildGoogleAdsCustomerMatchCsv,
  buildGoogleAdsEditorCsv,
  buildMetaAdsCampaignCsv,
  buildMetaAdsCustomerCsv,
  buildSafeFinalUrlWithUtm,
  buildTrafficManagerBrief,
  clampText,
  estimateAdCampaignMetrics,
  resolveEffectiveVariants,
  sanitizeHttpUrl,
  slugifyAdToken,
  validateAdCampaignReadiness,
  type AdBidStrategy,
  type AdCampaignAudienceContext,
  type AdCampaignDraft,
  type AdCampaignObjective,
  type AdCreativeVariant,
  type AdGenderTarget,
  type AdKeywordMatchType,
  type AdPlatform,
  type AdSitelink,
  type SuperCrmAdCampaignRecord,
} from '../../shared/adCampaignExport';
import { safeCopyToClipboard } from '../utils/clipboard';

export interface InternalCampaignModalPayload {
  audienceId: string;
  projectName: string;
  customOffer: string;
  campaignName: string;
  landingUrl: string;
}

interface AudienceAdCampaignModalProps {
  audience: AdCampaignAudienceContext;
  tenants: TenantRecord[];
  defaultProjectTenantId?: string;
  existingCampaign?: SuperCrmAdCampaignRecord | null;
  onClose: () => void;
  onCampaignSaved?: (campaign: SuperCrmAdCampaignRecord) => void;
  onCreateInternalCampaign?: (payload: InternalCampaignModalPayload) => Promise<void>;
}

type StudioTab = 'setup' | 'creatives' | 'keywords' | 'export';

const CTA_OPTIONS = [
  { value: 'WHATSAPP_MESSAGE', label: 'Enviar mensagem no WhatsApp' },
  { value: 'LEARN_MORE', label: 'Saiba mais' },
  { value: 'GET_QUOTE', label: 'Solicitar orçamento' },
  { value: 'SIGN_UP', label: 'Cadastre-se' },
  { value: 'SHOP_NOW', label: 'Comprar agora' },
];

const CTA_DISPLAY_MAP: Record<string, string> = {
  WHATSAPP_MESSAGE: 'Enviar WhatsApp',
  LEARN_MORE: 'Saiba mais',
  GET_QUOTE: 'Solicitar orçamento',
  SIGN_UP: 'Cadastre-se',
  SHOP_NOW: 'Comprar agora',
};

function downloadFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function AudienceAdCampaignModal({
  audience,
  tenants,
  defaultProjectTenantId,
  existingCampaign,
  onClose,
  onCampaignSaved,
  onCreateInternalCampaign,
}: AudienceAdCampaignModalProps) {
  const initialTenant = useMemo(() => {
    const preferredId = existingCampaign?.draft.projectTenantId ?? defaultProjectTenantId;
    if (preferredId) {
      const found = tenants.find((t) => t.id === preferredId);
      if (found) return found;
    }
    return tenants[0];
  }, [defaultProjectTenantId, existingCampaign?.draft.projectTenantId, tenants]);

  const [savedCampaignId, setSavedCampaignId] = useState<string | null>(
    existingCampaign?.id ?? null,
  );
  const [draft, setDraft] = useState<AdCampaignDraft>(() => {
    if (existingCampaign) {
      const variants = resolveEffectiveVariants(existingCampaign.draft);
      return {
        ...existingCampaign.draft,
        creativeVariants: variants,
        targeting: existingCampaign.draft.targeting ?? {
          ...DEFAULT_TARGETING,
          placements: [...DEFAULT_TARGETING.placements],
          locations: [...DEFAULT_TARGETING.locations],
          languages: [...DEFAULT_TARGETING.languages],
        },
        schedule: existingCampaign.draft.schedule ?? {},
        sitelinks: existingCampaign.draft.sitelinks ?? [],
        negativeKeywords: existingCampaign.draft.negativeKeywords ?? [],
        customUtm: existingCampaign.draft.customUtm ?? { utmMedium: 'paid_social_search' },
      };
    }
    return buildDefaultAdCampaignDraft({
      audience,
      projectTenantId: initialTenant?.id,
      projectName: initialTenant?.companyName || audience.targetNicheName,
    });
  });

  const [activeTab, setActiveTab] = useState<StudioTab>('setup');
  const [activeVariantIdx, setActiveVariantIdx] = useState(0);
  const [previewPlatform, setPreviewPlatform] = useState<AdPlatform>('meta_ads');

  const [keywordsInput, setKeywordsInput] = useState<string>(() => draft.keywords.join(', '));
  const [negKeywordsInput, setNegKeywordsInput] = useState<string>(() =>
    (draft.negativeKeywords ?? []).join(', '),
  );
  const [locationsInput, setLocationsInput] = useState<string>(() =>
    (draft.targeting?.locations ?? ['Brasil']).join(', '),
  );

  const [adsStatus, setAdsStatus] = useState<SuperCrmAdsStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'info' | 'err'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchSuperCrmAdsStatusApi()
      .then((res) => {
        if (active) setAdsStatus(res);
      })
      .catch(() => {
        if (active) setAdsStatus(null);
      })
      .finally(() => {
        if (active) setLoadingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const variants = useMemo(() => resolveEffectiveVariants(draft), [draft]);
  const safeVariantIdx = Math.min(activeVariantIdx, Math.max(0, variants.length - 1));
  const activeVariant = variants[safeVariantIdx];

  const normalizedDraft: AdCampaignDraft = useMemo(() => {
    const primaryVar = variants[0];
    return {
      ...draft,
      primaryText: primaryVar?.primaryText ?? draft.primaryText,
      headline: primaryVar?.headline ?? draft.headline,
      headline2: primaryVar?.headline2 ?? draft.headline2,
      description: primaryVar?.description ?? draft.description,
      callToAction: primaryVar?.callToAction ?? draft.callToAction,
      creativeVariants: variants,
      keywords: keywordsInput
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean)
        .slice(0, 30),
      negativeKeywords: negKeywordsInput
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean)
        .slice(0, 40),
      targeting: {
        ...(draft.targeting ?? DEFAULT_TARGETING),
        locations: locationsInput
          .split(',')
          .map((loc) => loc.trim())
          .filter(Boolean)
          .slice(0, 20),
      },
    };
  }, [draft, keywordsInput, negKeywordsInput, locationsInput, variants]);

  const sanitizedLandingUrl = useMemo(
    () => sanitizeHttpUrl(normalizedDraft.landingUrl),
    [normalizedDraft.landingUrl],
  );

  const metaUtmUrl = useMemo(
    () =>
      buildSafeFinalUrlWithUtm({
        baseUrl: normalizedDraft.landingUrl,
        platform: 'meta_ads',
        campaignName: normalizedDraft.campaignName,
        projectName: normalizedDraft.projectName,
        customUtm: normalizedDraft.customUtm,
      }),
    [normalizedDraft],
  );

  const googleUtmUrl = useMemo(
    () =>
      buildSafeFinalUrlWithUtm({
        baseUrl: normalizedDraft.landingUrl,
        platform: 'google_ads',
        campaignName: normalizedDraft.campaignName,
        projectName: normalizedDraft.projectName,
        customUtm: normalizedDraft.customUtm,
      }),
    [normalizedDraft],
  );

  const readiness = useMemo(
    () => validateAdCampaignReadiness(normalizedDraft, audience.metrics.leadCount),
    [normalizedDraft, audience.metrics.leadCount],
  );

  const estimates = useMemo(
    () => estimateAdCampaignMetrics(normalizedDraft, audience.metrics.leadCount),
    [normalizedDraft, audience.metrics.leadCount],
  );

  const fileSlug = useMemo(
    () => slugifyAdToken(`${normalizedDraft.projectName}_${audience.targetNicheSlug}`) || 'campanha',
    [normalizedDraft.projectName, audience.targetNicheSlug],
  );

  const handleSelectTenantProject = (tenantId: string) => {
    const tenant = tenants.find((t) => t.id === tenantId);
    setDraft((prev) => {
      const nextProjectName = tenant ? tenant.companyName : prev.projectName;
      const oldDefaultPrefix = `${prev.projectName} — `;
      const shouldUpdateCampaignName =
        !prev.campaignName.trim() || prev.campaignName.startsWith(oldDefaultPrefix);
      return {
        ...prev,
        projectTenantId: tenantId || undefined,
        projectName: nextProjectName,
        campaignName: shouldUpdateCampaignName
          ? `${nextProjectName} — ${audience.name}`.slice(0, 100)
          : prev.campaignName,
      };
    });
  };

  const updateVariant = (idx: number, patch: Partial<AdCreativeVariant>) => {
    setDraft((prev) => {
      const current = resolveEffectiveVariants(prev);
      const next = current.map((v, i) => (i === idx ? { ...v, ...patch } : v));
      return { ...prev, creativeVariants: next };
    });
  };

  const handleAddVariant = () => {
    if (variants.length >= 3) return;
    const labelChar = String.fromCharCode(65 + variants.length);
    const cloned: AdCreativeVariant = {
      ...activeVariant,
      id: `var-${Date.now()}`,
      label: `Variação ${labelChar}`,
    };
    setDraft((prev) => ({
      ...prev,
      creativeVariants: [...resolveEffectiveVariants(prev), cloned],
    }));
    setActiveVariantIdx(variants.length);
  };

  const handleRemoveVariant = (idx: number) => {
    if (variants.length <= 1) return;
    const next = variants.filter((_, i) => i !== idx);
    setDraft((prev) => ({ ...prev, creativeVariants: next }));
    setActiveVariantIdx((prev) => Math.max(0, Math.min(prev, next.length - 1)));
  };

  const togglePlacement = (placementId: string) => {
    setDraft((prev) => {
      const current = prev.targeting ?? DEFAULT_TARGETING;
      const exists = current.placements.includes(placementId);
      const nextPlacements = exists
        ? current.placements.filter((p) => p !== placementId)
        : [...current.placements, placementId];
      return {
        ...prev,
        targeting: {
          ...current,
          placements: nextPlacements.length > 0 ? nextPlacements : [placementId],
        },
      };
    });
  };

  const handleAddSitelink = () => {
    const current = draft.sitelinks ?? [];
    if (current.length >= 4) return;
    const newItem: AdSitelink = {
      id: `sl-${Date.now()}`,
      text: '',
      description: '',
      url: sanitizedLandingUrl || 'https://seudominio.com.br',
    };
    setDraft((prev) => ({ ...prev, sitelinks: [...(prev.sitelinks ?? []), newItem] }));
  };

  const handleUpdateSitelink = (idx: number, patch: Partial<AdSitelink>) => {
    setDraft((prev) => ({
      ...prev,
      sitelinks: (prev.sitelinks ?? []).map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  };

  const handleRemoveSitelink = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      sitelinks: (prev.sitelinks ?? []).filter((_, i) => i !== idx),
    }));
  };

  const logExportIfSaved = async (
    platform: 'meta_ads' | 'google_ads' | 'json_bundle',
    mode: 'csv_download',
    detail: string,
  ) => {
    if (!savedCampaignId) return;
    try {
      const res = await recordSuperCrmAdCampaignExportApi(savedCampaignId, {
        platform,
        mode,
        detail,
      });
      if (res.campaign) onCampaignSaved?.(res.campaign);
    } catch {
      // Non-blocking audit log update
    }
  };

  const handleSaveCampaign = async () => {
    if (!normalizedDraft.projectName.trim() || !normalizedDraft.campaignName.trim()) {
      setNotice({ kind: 'err', text: 'Informe o nome do projeto e da campanha antes de salvar.' });
      setActiveTab('setup');
      return;
    }
    setBusyAction('save');
    setNotice(null);
    try {
      if (savedCampaignId) {
        const res = await updateSuperCrmAdCampaignApi(savedCampaignId, {
          draft: normalizedDraft,
          audienceMembers: audience.members,
          audienceMetrics: audience.metrics,
        });
        onCampaignSaved?.(res.campaign);
        setNotice({ kind: 'ok', text: `Campanha "${res.campaign.draft.campaignName}" atualizada na Central de Ads.` });
      } else {
        const res = await createSuperCrmAdCampaignApi({
          draft: normalizedDraft,
          audienceMembers: audience.members,
          audienceMetrics: audience.metrics,
        });
        setSavedCampaignId(res.campaign.id);
        onCampaignSaved?.(res.campaign);
        setNotice({
          kind: 'ok',
          text: `Campanha "${res.campaign.draft.campaignName}" salva na Central de Ads! Todas as exportações agora ficarão registradas no histórico.`,
        });
      }
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível salvar a campanha.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadMetaCampaignCsv = () => {
    const csv = buildMetaAdsCampaignCsv(normalizedDraft);
    downloadFile(`meta-ads-campanha-${fileSlug}.csv`, csv, 'text/csv;charset=utf-8;');
    void logExportIfSaved(
      'meta_ads',
      'csv_download',
      `CSV Campanha Meta Ads (${variants.length} variação${variants.length > 1 ? 'ões' : ''}, PAUSED)`,
    );
    setNotice({
      kind: 'ok',
      text: `CSV de campanha Meta Ads baixado com ${variants.length} variação(ões) em status PAUSED.`,
    });
  };

  const handleDownloadMetaAudienceCsv = () => {
    if (audience.members.length === 0) {
      setNotice({ kind: 'err', text: 'Este público ainda não possui leads para exportar.' });
      return;
    }
    const csv = buildMetaAdsCustomerCsv(audience.members);
    downloadFile(`meta-ads-publico-${fileSlug}.csv`, csv, 'text/csv;charset=utf-8;');
    void logExportIfSaved(
      'meta_ads',
      'csv_download',
      `Customer List Meta Ads (${audience.members.length} contatos)`,
    );
    setNotice({
      kind: 'ok',
      text: `Lista Meta Ads exportada com ${audience.members.length} contato(s) em E.164.`,
    });
  };

  const handleDownloadGoogleCampaignCsv = () => {
    const csv = buildGoogleAdsEditorCsv(normalizedDraft);
    downloadFile(`google-ads-editor-${fileSlug}.csv`, csv, 'text/csv;charset=utf-8;');
    void logExportIfSaved(
      'google_ads',
      'csv_download',
      `Google Ads Editor (${variants.length} RSA, ${normalizedDraft.keywords.length} kw, ${(normalizedDraft.negativeKeywords ?? []).length} neg)`,
    );
    setNotice({
      kind: 'ok',
      text: `CSV Google Ads Editor baixado (${variants.length} RSA + ${normalizedDraft.keywords.length} palavras-chave + ${(normalizedDraft.negativeKeywords ?? []).length} negativas, status Paused).`,
    });
  };

  const handleDownloadGoogleAudienceCsv = () => {
    if (audience.members.length === 0) {
      setNotice({ kind: 'err', text: 'Este público ainda não possui leads para exportar.' });
      return;
    }
    const csv = buildGoogleAdsCustomerMatchCsv(audience.members);
    downloadFile(`google-ads-customer-match-${fileSlug}.csv`, csv, 'text/csv;charset=utf-8;');
    void logExportIfSaved(
      'google_ads',
      'csv_download',
      `Customer Match Google Ads (${audience.members.length} contatos)`,
    );
    setNotice({
      kind: 'ok',
      text: `Customer Match Google Ads exportado com ${audience.members.length} contato(s).`,
    });
  };

  const selectedProjectTenant = useMemo(
    () => tenants.find((t) => t.id === draft.projectTenantId) ?? null,
    [draft.projectTenantId, tenants],
  );
  const selectedTenantTracking = selectedProjectTenant?.trackingConfig ?? null;

  const handleDownloadJsonBundle = () => {
    const raw = JSON.parse(
      buildAdCampaignJsonBundle(normalizedDraft, audience.members, audience.metrics),
    ) as Record<string, unknown>;
    if (selectedTenantTracking) {
      raw.tracking = {
        ga4MeasurementId: selectedTenantTracking.ga4.enabled
          ? selectedTenantTracking.ga4.measurementId
          : null,
        gtmContainerId: selectedTenantTracking.gtm.enabled
          ? selectedTenantTracking.gtm.containerId
          : null,
        metaPixelId: selectedTenantTracking.metaPixel.enabled
          ? selectedTenantTracking.metaPixel.pixelId
          : null,
        metaAdAccountId: selectedTenantTracking.metaPixel.adAccountId ?? null,
        events: selectedTenantTracking.events,
      };
    }
    const json = JSON.stringify(raw, null, 2);
    downloadFile(`campanha-ads-${fileSlug}.json`, json, 'application/json;charset=utf-8;');
    void logExportIfSaved('json_bundle', 'csv_download', 'Pacote JSON completo da campanha');
    setNotice({ kind: 'ok', text: 'Pacote JSON estruturado da campanha baixado.' });
  };

  const handleCopyBrief = async () => {
    const baseBrief = buildTrafficManagerBrief(normalizedDraft, audience.metrics);
    const trackingLines: string[] = [];
    if (selectedTenantTracking?.ga4.enabled && selectedTenantTracking.ga4.measurementId) {
      trackingLines.push(`GA4 Measurement ID: ${selectedTenantTracking.ga4.measurementId}`);
    }
    if (selectedTenantTracking?.gtm.enabled && selectedTenantTracking.gtm.containerId) {
      trackingLines.push(`Tag Manager (GTM): ${selectedTenantTracking.gtm.containerId}`);
    }
    if (selectedTenantTracking?.metaPixel.enabled && selectedTenantTracking.metaPixel.pixelId) {
      trackingLines.push(`Meta Pixel ID: ${selectedTenantTracking.metaPixel.pixelId}`);
    }
    const brief =
      trackingLines.length > 0
        ? `${baseBrief}\n\n--- Rastreamento do Tenant ---\n${trackingLines.join('\n')}`
        : baseBrief;
    const ok = await safeCopyToClipboard(brief);
    if (ok) {
      setCopiedKey('brief');
      window.setTimeout(() => setCopiedKey((prev) => (prev === 'brief' ? null : prev)), 2200);
      setNotice({ kind: 'ok', text: 'Briefing completo copiado para enviar ao gestor de tráfego.' });
    }
  };

  const handlePushApi = async (platform: AdPlatform) => {
    if (!normalizedDraft.campaignName.trim() || !normalizedDraft.projectName.trim()) {
      setNotice({ kind: 'err', text: 'Informe o nome do projeto e da campanha antes de enviar.' });
      return;
    }
    setBusyAction(`api-${platform}`);
    setNotice(null);
    try {
      const res = await exportSuperCrmAdCampaignApi({
        campaignId: savedCampaignId ?? undefined,
        platform,
        draft: normalizedDraft,
      });
      if (res.campaign) onCampaignSaved?.(res.campaign);
      if (res.exported && res.mode === 'api_created') {
        setNotice({
          kind: 'ok',
          text:
            res.message ||
            `Campanha enviada em modo PAUSED (ID: ${res.externalCampaignId ?? 'criada'}).`,
        });
      } else if (res.mode === 'csv_ready') {
        setNotice({
          kind: 'info',
          text:
            res.message ||
            'Credenciais de API ainda não estão configuradas no servidor. Use os botões de CSV acima para importar diretamente.',
        });
      } else {
        setNotice({
          kind: 'err',
          text: res.error || res.message || 'Falha ao enviar campanha para a API externa.',
        });
      }
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao comunicar com o servidor de exportação.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleInternalCampaign = async () => {
    if (!audience.audienceId || !onCreateInternalCampaign) return;
    setBusyAction('internal');
    setNotice(null);
    try {
      await onCreateInternalCampaign({
        audienceId: audience.audienceId,
        projectName: normalizedDraft.projectName.trim(),
        customOffer: normalizedDraft.description.trim() || normalizedDraft.primaryText.trim(),
        campaignName: normalizedDraft.campaignName.trim(),
        landingUrl: sanitizedLandingUrl,
      });
      onClose();
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível criar a campanha interna.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyUrl = async (key: string, url: string) => {
    if (!url) return;
    const ok = await safeCopyToClipboard(url);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    }
  };

  const previewHost = useMemo(() => {
    if (!sanitizedLandingUrl) return 'seudominio.com.br';
    try {
      return new URL(sanitizedLandingUrl).hostname.replace(/^www\./, '');
    } catch {
      return 'seudominio.com.br';
    }
  }, [sanitizedLandingUrl]);

  const targeting = draft.targeting ?? DEFAULT_TARGETING;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-2.5 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="audience-ad-campaign-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        data-testid="audience-ad-campaign-modal"
        className="w-full max-w-6xl max-h-[93vh] flex flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl"
      >
        {/* Header */}
        <div className="shrink-0 flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Studio de Campanhas Ads · Super CRM
              </span>
              {savedCampaignId && (
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  Salva na Central
                </span>
              )}
            </div>
            <h2
              id="audience-ad-campaign-modal-title"
              className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-0.5 truncate"
            >
              {normalizedDraft.campaignName || audience.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Público: <strong className="text-slate-700 dark:text-slate-200">{audience.name}</strong> ({audience.metrics.leadCount} leads · {formatBRL(audience.metrics.totalValueBRL)})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de campanha"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Studio Tabs */}
        <div
          role="tablist"
          aria-label="Etapas da campanha"
          className="shrink-0 flex flex-wrap items-center gap-1 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 px-4 py-2"
        >
          {[
            { id: 'setup' as const, label: 'Projeto & Público', icon: Settings2 },
            { id: 'creatives' as const, label: `Criativos A/B (${variants.length}/3)`, icon: Layers },
            { id: 'keywords' as const, label: 'Palavras & UTMs', icon: Search },
            { id: 'export' as const, label: `Revisão & Exportação (${readiness.score}%)`, icon: Send },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                data-testid={`ad-modal-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex h-8.5 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {notice && (
            <div
              role={notice.kind === 'err' ? 'alert' : 'status'}
              className={`rounded-xl px-3.5 py-2.5 text-xs font-medium border flex items-center justify-between gap-2 ${
                notice.kind === 'ok'
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                  : notice.kind === 'info'
                    ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-200'
                    : 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
              }`}
            >
              <span>{notice.text}</span>
              <button
                type="button"
                aria-label="Fechar aviso"
                onClick={() => setNotice(null)}
                className="opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* TAB 1: Setup & Targeting */}
          {activeTab === 'setup' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 space-y-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Identificação & orçamento
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Projeto / Tenant anunciado
                      </span>
                      <select
                        data-testid="ad-modal-tenant-select"
                        value={draft.projectTenantId ?? ''}
                        onChange={(e) => handleSelectTenantProject(e.target.value)}
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-slate-100"
                      >
                        {tenants.length === 0 && <option value="">Projeto personalizado</option>}
                        {tenants.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.companyName}
                          </option>
                        ))}
                        {tenants.length > 0 && <option value="">Outro projeto (personalizado)</option>}
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Nome do projeto *
                      </span>
                      <input
                        type="text"
                        data-testid="ad-modal-project-name"
                        value={draft.projectName}
                        onChange={(e) => setDraft((prev) => ({ ...prev, projectName: e.target.value }))}
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-slate-100"
                      />
                    </label>
                  </div>

                  {selectedProjectTenant && (
                    <div
                      data-testid="ad-modal-tenant-tracking-strip"
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-950/60 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="font-semibold text-slate-600 dark:text-slate-300">
                        Tracking de {selectedProjectTenant.companyName}:
                      </span>
                      <div className="flex flex-wrap items-center gap-2 font-mono">
                        <span
                          className={`px-2 py-0.5 rounded border ${
                            selectedTenantTracking?.ga4.enabled && selectedTenantTracking.ga4.measurementId
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-400'
                          }`}
                        >
                          GA4: {selectedTenantTracking?.ga4.enabled && selectedTenantTracking.ga4.measurementId ? selectedTenantTracking.ga4.measurementId : 'não config.'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border ${
                            selectedTenantTracking?.gtm.enabled && selectedTenantTracking.gtm.containerId
                              ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-400'
                          }`}
                        >
                          GTM: {selectedTenantTracking?.gtm.enabled && selectedTenantTracking.gtm.containerId ? selectedTenantTracking.gtm.containerId : 'não config.'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border ${
                            selectedTenantTracking?.metaPixel.enabled && selectedTenantTracking.metaPixel.pixelId
                              ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-800 text-indigo-800 dark:text-indigo-300'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-400'
                          }`}
                        >
                          Pixel: {selectedTenantTracking?.metaPixel.enabled && selectedTenantTracking.metaPixel.pixelId ? selectedTenantTracking.metaPixel.pixelId : 'não config.'}
                        </span>
                      </div>
                    </div>
                  )}

                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Nome da campanha *
                    </span>
                    <input
                      type="text"
                      data-testid="ad-modal-campaign-name"
                      value={draft.campaignName}
                      onChange={(e) => setDraft((prev) => ({ ...prev, campaignName: e.target.value }))}
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-slate-100"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      URL de destino (Landing Page)
                    </span>
                    <input
                      type="url"
                      data-testid="ad-modal-landing-url"
                      value={draft.landingUrl}
                      onChange={(e) => setDraft((prev) => ({ ...prev, landingUrl: e.target.value }))}
                      placeholder="https://seudominio.com.br/oferta"
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-slate-100"
                    />
                    {draft.landingUrl.trim() && !sanitizedLandingUrl && (
                      <span className="text-[10.5px] text-red-600 dark:text-red-400">
                        Use uma URL válida iniciando com https:// ou http://
                      </span>
                    )}
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Objetivo
                      </span>
                      <select
                        value={draft.objective}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            objective: e.target.value as AdCampaignObjective,
                          }))
                        }
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-slate-100"
                      >
                        {(Object.keys(AD_OBJECTIVE_LABELS) as AdCampaignObjective[]).map((key) => (
                          <option key={key} value={key}>
                            {AD_OBJECTIVE_LABELS[key]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Orçamento diário (R$)
                      </span>
                      <input
                        type="number"
                        min="5"
                        step="5"
                        data-testid="ad-modal-budget"
                        value={draft.dailyBudgetBRL}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            dailyBudgetBRL: Math.max(5, Number(e.target.value) || 50),
                          }))
                        }
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Estratégia de lance
                      </span>
                      <select
                        value={targeting.bidStrategy}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            targeting: {
                              ...(prev.targeting ?? DEFAULT_TARGETING),
                              bidStrategy: e.target.value as AdBidStrategy,
                            },
                          }))
                        }
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-slate-100"
                      >
                        {(Object.keys(AD_BID_STRATEGY_LABELS) as AdBidStrategy[]).map((key) => (
                          <option key={key} value={key}>
                            {AD_BID_STRATEGY_LABELS[key]}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Data de início (opcional)
                      </span>
                      <input
                        type="date"
                        value={draft.schedule?.startDate ?? ''}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            schedule: { ...prev.schedule, startDate: e.target.value || undefined },
                          }))
                        }
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Data de término (opcional)
                      </span>
                      <input
                        type="date"
                        value={draft.schedule?.endDate ?? ''}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            schedule: { ...prev.schedule, endDate: e.target.value || undefined },
                          }))
                        }
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-slate-100"
                      />
                    </label>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Segmentação & posicionamentos
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Idade mín.
                      </span>
                      <input
                        type="number"
                        min="18"
                        max="64"
                        value={targeting.ageMin}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            targeting: {
                              ...(prev.targeting ?? DEFAULT_TARGETING),
                              ageMin: Math.max(18, Math.min(64, Number(e.target.value) || 18)),
                            },
                          }))
                        }
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-2.5 text-xs font-mono tabular-nums"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Idade máx.
                      </span>
                      <input
                        type="number"
                        min="18"
                        max="65"
                        value={targeting.ageMax}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            targeting: {
                              ...(prev.targeting ?? DEFAULT_TARGETING),
                              ageMax: Math.max(
                                (prev.targeting ?? DEFAULT_TARGETING).ageMin,
                                Math.min(65, Number(e.target.value) || 55),
                              ),
                            },
                          }))
                        }
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-2.5 text-xs font-mono tabular-nums"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Gênero
                      </span>
                      <select
                        value={targeting.gender}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            targeting: {
                              ...(prev.targeting ?? DEFAULT_TARGETING),
                              gender: e.target.value as AdGenderTarget,
                            },
                          }))
                        }
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-2.5 text-xs"
                      >
                        {(Object.keys(AD_GENDER_LABELS) as AdGenderTarget[]).map((g) => (
                          <option key={g} value={g}>
                            {AD_GENDER_LABELS[g]}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Regiões / cidades (separadas por vírgula)
                    </span>
                    <input
                      type="text"
                      value={locationsInput}
                      onChange={(e) => setLocationsInput(e.target.value)}
                      placeholder="Ex.: São Paulo, Campinas, Belo Horizonte"
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3 text-xs"
                    />
                  </label>

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block">
                      Posicionamentos ativos
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {AD_PLACEMENT_OPTIONS.map((opt) => {
                        const active = targeting.placements.includes(opt.id);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => togglePlacement(opt.id)}
                            className={`inline-flex h-7.5 items-center px-2.5 rounded-lg text-[11px] font-medium border cursor-pointer transition-colors ${
                              active
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-slate-50 dark:bg-slate-950/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Audience Summary + Deterministic Budget Estimator + Notes */}
              <div className="lg:col-span-5 space-y-3.5">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                      <Users className="w-3.5 h-3.5 text-emerald-600" />
                      Público CRM vinculado
                    </span>
                    <span className="text-[10.5px] font-mono text-emerald-700 dark:text-emerald-400">
                      {audience.targetNicheName}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 py-2">
                      <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        {audience.metrics.leadCount}
                      </p>
                      <p className="text-[10px] text-slate-500">Leads</p>
                    </div>
                    <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 py-2">
                      <p className="text-lg font-bold font-mono tabular-nums text-red-700 dark:text-red-300">
                        {audience.metrics.hotCount}
                      </p>
                      <p className="text-[10px] text-slate-500">Quentes</p>
                    </div>
                    <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 py-2">
                      <p className="text-xs font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 leading-7">
                        {formatBRL(audience.metrics.totalValueBRL)}
                      </p>
                      <p className="text-[10px] text-slate-500">Potencial</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-emerald-200/90 dark:border-emerald-900/70 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-emerald-950 dark:text-emerald-100">
                      Projeção mensal de referência
                    </h3>
                    <span className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                      Estimativa s/ IA
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-white dark:bg-slate-900 border border-emerald-200/60 dark:border-emerald-900/60 p-2.5">
                      <span className="text-[10px] text-slate-500 block">Investimento 30 dias</span>
                      <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                        {formatBRL(estimates.monthlyBudgetBRL)}
                      </strong>
                    </div>
                    <div className="rounded-lg bg-white dark:bg-slate-900 border border-emerald-200/60 dark:border-emerald-900/60 p-2.5">
                      <span className="text-[10px] text-slate-500 block">CPL estimado</span>
                      <strong className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        R$ {estimates.estimatedCplLow}–{estimates.estimatedCplHigh}
                      </strong>
                    </div>
                    <div className="rounded-lg bg-white dark:bg-slate-900 border border-emerald-200/60 dark:border-emerald-900/60 p-2.5">
                      <span className="text-[10px] text-slate-500 block">Cliques estimados</span>
                      <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                        {estimates.clicksLow.toLocaleString('pt-BR')}–{estimates.clicksHigh.toLocaleString('pt-BR')}
                      </strong>
                    </div>
                    <div className="rounded-lg bg-white dark:bg-slate-900 border border-emerald-200/60 dark:border-emerald-900/60 p-2.5">
                      <span className="text-[10px] text-slate-500 block">Leads / conversas</span>
                      <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                        {estimates.leadsLow}–{estimates.leadsHigh}
                      </strong>
                    </div>
                  </div>
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                    Faixa baseada em benchmarks médios para <strong>{AD_OBJECTIVE_LABELS[draft.objective]}</strong>; resultados reais variam conforme leilão e criativo.
                  </p>
                </div>

                <label className="block rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-1.5">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Observações internas / instruções para mídia
                  </span>
                  <textarea
                    rows={3}
                    value={draft.notes ?? ''}
                    onChange={(e) => setDraft((prev) => ({ ...prev, notes: e.target.value }))}
                    placeholder="Ex.: usar vídeo depoimento na variação B, excluir compradores últimos 30 dias..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 resize-y"
                  />
                </label>
              </div>
            </div>
          )}

          {/* TAB 2: A/B Creatives & Live Previews */}
          {activeTab === 'creatives' && activeVariant && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {variants.map((v, idx) => (
                      <button
                        key={v.id}
                        type="button"
                        data-testid={`ad-variant-tab-${idx}`}
                        onClick={() => setActiveVariantIdx(idx)}
                        className={`inline-flex h-8 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
                          safeVariantIdx === idx
                            ? 'bg-slate-900 dark:bg-emerald-700 text-white border-slate-900 dark:border-emerald-600'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {v.label || `Variação ${String.fromCharCode(65 + idx)}`}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {variants.length < 3 && (
                      <button
                        type="button"
                        data-testid="ad-add-variant-btn"
                        onClick={handleAddVariant}
                        className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Adicionar A/B
                      </button>
                    )}
                    {variants.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveVariant(safeVariantIdx)}
                        className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remover
                      </button>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Rótulo da variação
                      </span>
                      <input
                        type="text"
                        value={activeVariant.label}
                        onChange={(e) => updateVariant(safeVariantIdx, { label: e.target.value })}
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3 text-xs"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Botão CTA (Meta Ads)
                      </span>
                      <select
                        value={activeVariant.callToAction}
                        onChange={(e) => updateVariant(safeVariantIdx, { callToAction: e.target.value })}
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-2.5 text-xs"
                      >
                        {CTA_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Texto principal (Feed Meta Ads)
                    </span>
                    <textarea
                      rows={4}
                      value={activeVariant.primaryText}
                      onChange={(e) => updateVariant(safeVariantIdx, { primaryText: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3 py-2 text-xs resize-y"
                    />
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-600 dark:text-slate-300">Título 1</span>
                        <span
                          className={`font-mono tabular-nums ${
                            activeVariant.headline.length > 30
                              ? 'text-amber-600 dark:text-amber-400 font-semibold'
                              : 'text-slate-400'
                          }`}
                        >
                          {activeVariant.headline.length}/30
                        </span>
                      </div>
                      <input
                        type="text"
                        value={activeVariant.headline}
                        onChange={(e) => updateVariant(safeVariantIdx, { headline: e.target.value })}
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3 text-xs"
                      />
                    </label>
                    <label className="block space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-600 dark:text-slate-300">Título 2</span>
                        <span
                          className={`font-mono tabular-nums ${
                            activeVariant.headline2.length > 30
                              ? 'text-amber-600 dark:text-amber-400 font-semibold'
                              : 'text-slate-400'
                          }`}
                        >
                          {activeVariant.headline2.length}/30
                        </span>
                      </div>
                      <input
                        type="text"
                        value={activeVariant.headline2}
                        onChange={(e) => updateVariant(safeVariantIdx, { headline2: e.target.value })}
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3 text-xs"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-600 dark:text-slate-300">
                        Descrição (Google Ads & Meta Ads)
                      </span>
                      <span
                        className={`font-mono tabular-nums ${
                          activeVariant.description.length > 90
                            ? 'text-amber-600 dark:text-amber-400 font-semibold'
                            : 'text-slate-400'
                        }`}
                      >
                        {activeVariant.description.length}/90
                      </span>
                    </div>
                    <textarea
                      rows={2}
                      value={activeVariant.description}
                      onChange={(e) => updateVariant(safeVariantIdx, { description: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3 py-2 text-xs resize-y"
                    />
                  </label>
                </div>
              </div>

              {/* Live Ad Previews */}
              <div className="lg:col-span-5 space-y-3">
                <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-950/70 p-0.5 w-full">
                  <button
                    type="button"
                    data-testid="ad-preview-meta-btn"
                    onClick={() => setPreviewPlatform('meta_ads')}
                    className={`flex-1 h-8 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      previewPlatform === 'meta_ads'
                        ? 'bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-300 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    Prévia Meta Ads Feed
                  </button>
                  <button
                    type="button"
                    data-testid="ad-preview-google-btn"
                    onClick={() => setPreviewPlatform('google_ads')}
                    className={`flex-1 h-8 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      previewPlatform === 'google_ads'
                        ? 'bg-white dark:bg-slate-800 text-amber-800 dark:text-amber-300 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    Prévia Google Pesquisa
                  </button>
                </div>

                {previewPlatform === 'meta_ads' ? (
                  <div
                    data-testid="meta-ad-preview-card"
                    className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 overflow-hidden shadow-sm"
                  >
                    <div className="px-3.5 py-2.5 flex items-center gap-2.5">
                      <div className="h-8 w-8 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                        {(draft.projectName || 'P').slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {draft.projectName || 'Seu Projeto'}
                        </p>
                        <p className="text-[10px] text-slate-500">Patrocinado · {activeVariant.label}</p>
                      </div>
                    </div>
                    <p className="px-3.5 pb-2.5 text-xs text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                      {activeVariant.primaryText || 'Seu texto principal aparecerá aqui.'}
                    </p>
                    <div className="aspect-[16/9] bg-gradient-to-br from-slate-100 via-emerald-50 to-slate-200 dark:from-slate-800 dark:via-emerald-950/60 dark:to-slate-900 flex flex-col items-center justify-center px-6 text-center border-y border-slate-200/70 dark:border-slate-800">
                      <Sparkles className="w-6 h-6 text-emerald-600 dark:text-emerald-400 mb-1.5" />
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        {draft.targetNicheName}
                      </p>
                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Espaço do criativo visual (imagem ou vídeo)
                      </p>
                    </div>
                    <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] uppercase tracking-wider text-slate-500 truncate">
                          {previewHost}
                        </p>
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {activeVariant.headline || draft.projectName}
                        </p>
                        <p className="text-[10.5px] text-slate-500 truncate">
                          {activeVariant.description}
                        </p>
                      </div>
                      <span className="shrink-0 px-2.5 py-1.5 rounded-md bg-slate-200 dark:bg-slate-800 text-[10.5px] font-bold text-slate-800 dark:text-slate-100">
                        {CTA_DISPLAY_MAP[activeVariant.callToAction] ?? 'Saiba mais'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div
                    data-testid="google-ad-preview-card"
                    className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-4 space-y-2 shadow-sm"
                  >
                    <p className="text-[10.5px] font-bold text-slate-700 dark:text-slate-300">
                      Patrocinado
                    </p>
                    <div className="flex items-center gap-2">
                      <div className="h-6 w-6 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-[10px] font-bold flex items-center justify-center">
                        {(draft.projectName || 'P').slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                          {draft.projectName}
                        </p>
                        <p className="text-[10.5px] text-slate-500 truncate">
                          https://{previewHost}/{slugifyAdToken(draft.targetNicheName).replace(/_/g, '-').slice(0, 15)}/orcamento
                        </p>
                      </div>
                    </div>
                    <h4 className="text-sm font-semibold text-blue-700 dark:text-blue-400 leading-snug">
                      {clampText(activeVariant.headline || draft.projectName, 30)} |{' '}
                      {clampText(activeVariant.headline2 || 'Atendimento Rápido', 30)}
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {clampText(activeVariant.description || activeVariant.primaryText, 90)}{' '}
                      {clampText(`Fale com ${draft.projectName} e solicite sua proposta agora.`, 90)}
                    </p>
                    {(draft.sitelinks ?? []).filter((s) => s.text.trim()).length > 0 && (
                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                        {(draft.sitelinks ?? [])
                          .filter((s) => s.text.trim())
                          .slice(0, 4)
                          .map((sl) => (
                            <div key={sl.id} className="text-[11px]">
                              <p className="font-semibold text-blue-700 dark:text-blue-400 truncate">
                                {sl.text}
                              </p>
                              {sl.description && (
                                <p className="text-[10px] text-slate-500 truncate">{sl.description}</p>
                              )}
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: Keywords, Negatives, Sitelinks & Custom UTMs */}
          {activeTab === 'keywords' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 space-y-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Palavras-chave Google Search
                    </h3>
                    <select
                      aria-label="Correspondência das palavras-chave"
                      value={draft.keywordMatchType ?? 'Phrase'}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          keywordMatchType: e.target.value as AdKeywordMatchType,
                        }))
                      }
                      className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs font-medium"
                    >
                      <option value="Phrase">Correspondência de Frase</option>
                      <option value="Exact">Correspondência Exata</option>
                      <option value="Broad">Correspondência Ampla</option>
                    </select>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Palavras-chave positivas (separadas por vírgula)
                    </span>
                    <textarea
                      rows={3}
                      value={keywordsInput}
                      onChange={(e) => setKeywordsInput(e.target.value)}
                      placeholder="nicho orçamento, projeto preço, atendimento whatsapp"
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 px-3 py-2 text-xs"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Palavras-chave negativas (evita cliques sem intenção)
                    </span>
                    <input
                      type="text"
                      data-testid="ad-modal-negative-keywords"
                      value={negKeywordsInput}
                      onChange={(e) => setNegKeywordsInput(e.target.value)}
                      placeholder="gratis, gratuito, emprego, vaga, curso"
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 px-3 text-xs"
                    />
                  </label>
                </div>

                {/* Sitelinks */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Extensões Sitelink (Google Ads)
                      </h3>
                      <p className="text-[11px] text-slate-500">Até 4 atalhos abaixo do anúncio de pesquisa.</p>
                    </div>
                    <button
                      type="button"
                      disabled={(draft.sitelinks ?? []).length >= 4}
                      onClick={handleAddSitelink}
                      className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Adicionar sitelink
                    </button>
                  </div>
                  {(draft.sitelinks ?? []).length === 0 ? (
                    <p className="text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg p-4 text-center">
                      Nenhum sitelink configurado. Adicione links para Depoimentos, Tabela de Preços ou WhatsApp.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {(draft.sitelinks ?? []).map((sl, idx) => (
                        <div
                          key={sl.id}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/50 p-3 space-y-2"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              maxLength={25}
                              value={sl.text}
                              onChange={(e) => handleUpdateSitelink(idx, { text: e.target.value })}
                              placeholder="Título (máx. 25)"
                              className="flex-1 h-8 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                            />
                            <input
                              type="text"
                              maxLength={35}
                              value={sl.description ?? ''}
                              onChange={(e) => handleUpdateSitelink(idx, { description: e.target.value })}
                              placeholder="Descrição curta (máx. 35)"
                              className="flex-1 h-8 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                            />
                            <button
                              type="button"
                              aria-label={`Remover sitelink ${idx + 1}`}
                              onClick={() => handleRemoveSitelink(idx)}
                              className="h-8 w-8 inline-flex items-center justify-center rounded-md text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <input
                            type="url"
                            value={sl.url}
                            onChange={(e) => handleUpdateSitelink(idx, { url: e.target.value })}
                            placeholder="https://seudominio.com.br/pagina"
                            className="w-full h-8 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Custom UTM builder */}
              <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Parâmetros UTM personalizados
                </h3>
                <div className="space-y-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">utm_medium</span>
                    <input
                      type="text"
                      value={draft.customUtm?.utmMedium ?? ''}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          customUtm: { ...prev.customUtm, utmMedium: e.target.value },
                        }))
                      }
                      placeholder="paid_social_search"
                      className="w-full h-8.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 px-2.5 text-xs font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">utm_campaign</span>
                    <input
                      type="text"
                      value={draft.customUtm?.utmCampaign ?? ''}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          customUtm: { ...prev.customUtm, utmCampaign: e.target.value },
                        }))
                      }
                      placeholder={slugifyAdToken(draft.campaignName)}
                      className="w-full h-8.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 px-2.5 text-xs font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">utm_content</span>
                    <input
                      type="text"
                      value={draft.customUtm?.utmContent ?? ''}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          customUtm: { ...prev.customUtm, utmContent: e.target.value },
                        }))
                      }
                      placeholder={slugifyAdToken(draft.projectName)}
                      className="w-full h-8.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 px-2.5 text-xs font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">utm_term (opcional)</span>
                    <input
                      type="text"
                      value={draft.customUtm?.utmTerm ?? ''}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          customUtm: { ...prev.customUtm, utmTerm: e.target.value },
                        }))
                      }
                      placeholder="Ex.: publico_quente_sp"
                      className="w-full h-8.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 px-2.5 text-xs font-mono"
                    />
                  </label>
                </div>

                {sanitizedLandingUrl && (
                  <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {[
                      { key: 'meta', label: 'Meta Ads', url: metaUtmUrl },
                      { key: 'google', label: 'Google Ads', url: googleUtmUrl },
                    ].map((item) => (
                      <div
                        key={item.key}
                        className="rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 px-2.5 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold text-slate-500 block">{item.label}</span>
                          <span className="text-[10.5px] font-mono text-slate-700 dark:text-slate-300 truncate block">
                            {item.url}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleCopyUrl(item.key, item.url)}
                            aria-label={`Copiar URL ${item.label}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            {copiedKey === item.key ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Abrir URL ${item.label}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: Readiness Checklist & Export Channels */}
          {activeTab === 'export' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Readiness checklist */}
              <div className="lg:col-span-6 space-y-3">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Checklist de prontidão
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Validação automática antes de subir no Meta Ads ou Google Ads.
                      </p>
                    </div>
                    <span
                      data-testid="ad-readiness-score"
                      className={`font-mono tabular-nums text-lg font-bold px-2.5 py-1 rounded-lg border ${
                        readiness.status === 'pronta'
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          : readiness.status === 'atencao'
                            ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                            : 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900'
                      }`}
                    >
                      {readiness.score}%
                    </span>
                  </div>

                  <div className="space-y-2">
                    {readiness.checks.map((check) => (
                      <div
                        key={check.id}
                        className="flex items-start gap-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 px-3 py-2 text-xs"
                      >
                        {check.level === 'ok' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        ) : check.level === 'warn' ? (
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 dark:text-slate-100">
                            {check.label}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {check.detail}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Extra utilities */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-3.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="export-json-bundle-btn"
                    onClick={handleDownloadJsonBundle}
                    className="inline-flex h-8.5 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <FileJson className="w-3.5 h-3.5" />
                    Baixar Pacote JSON
                  </button>
                  <button
                    type="button"
                    data-testid="copy-traffic-brief-btn"
                    onClick={() => void handleCopyBrief()}
                    className="inline-flex h-8.5 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {copiedKey === 'brief' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    Copiar Briefing p/ Gestor
                  </button>
                </div>
              </div>

              {/* Export platform blocks */}
              <div className="lg:col-span-6 space-y-3">
                {/* Meta Ads */}
                <div className="rounded-xl border border-blue-200/90 dark:border-blue-900/70 bg-blue-50/40 dark:bg-blue-950/20 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">Meta Ads</h3>
                    <span className="text-[10.5px] font-medium text-blue-800 dark:text-blue-300">
                      {loadingStatus
                        ? 'Verificando...'
                        : adsStatus?.metaAdsConfigured
                          ? 'API configurada'
                          : 'CSV pronto · API pendente no .env'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      data-testid="export-meta-campaign-csv"
                      onClick={handleDownloadMetaCampaignCsv}
                      className="inline-flex h-8.5 items-center justify-center gap-1.5 px-2.5 rounded-lg text-xs font-semibold text-blue-900 dark:text-blue-100 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 hover:bg-blue-50 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      CSV Campanha ({variants.length} A/B)
                    </button>
                    <button
                      type="button"
                      data-testid="export-meta-audience-csv"
                      disabled={audience.members.length === 0}
                      onClick={handleDownloadMetaAudienceCsv}
                      className="inline-flex h-8.5 items-center justify-center gap-1.5 px-2.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                    >
                      <Users className="w-3.5 h-3.5" />
                      Customer List CSV
                    </button>
                  </div>
                  <button
                    type="button"
                    data-testid="push-meta-ads-api"
                    disabled={busyAction !== null}
                    onClick={() => void handlePushApi('meta_ads')}
                    className="w-full inline-flex h-8.5 items-center justify-center gap-1.5 px-3 rounded-lg text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                  >
                    {busyAction === 'api-meta_ads' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    Enviar direto via API Meta Ads (PAUSED)
                  </button>
                </div>

                {/* Google Ads */}
                <div className="rounded-xl border border-amber-200/90 dark:border-amber-900/70 bg-amber-50/40 dark:bg-amber-950/20 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">Google Ads</h3>
                    <span className="text-[10.5px] font-medium text-amber-800 dark:text-amber-300">
                      {loadingStatus
                        ? 'Verificando...'
                        : adsStatus?.googleAdsConfigured
                          ? 'API configurada'
                          : 'CSV pronto · API pendente no .env'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      data-testid="export-google-campaign-csv"
                      onClick={handleDownloadGoogleCampaignCsv}
                      className="inline-flex h-8.5 items-center justify-center gap-1.5 px-2.5 rounded-lg text-xs font-semibold text-amber-950 dark:text-amber-100 bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 hover:bg-amber-50 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Google Ads Editor CSV
                    </button>
                    <button
                      type="button"
                      data-testid="export-google-audience-csv"
                      disabled={audience.members.length === 0}
                      onClick={handleDownloadGoogleAudienceCsv}
                      className="inline-flex h-8.5 items-center justify-center gap-1.5 px-2.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                    >
                      <Users className="w-3.5 h-3.5" />
                      Customer Match CSV
                    </button>
                  </div>
                  <button
                    type="button"
                    data-testid="push-google-ads-api"
                    disabled={busyAction !== null}
                    onClick={() => void handlePushApi('google_ads')}
                    className="w-full inline-flex h-8.5 items-center justify-center gap-1.5 px-3 rounded-lg text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 disabled:opacity-60 cursor-pointer"
                  >
                    {busyAction === 'api-google_ads' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    Enviar direto via API Google Ads (PAUSED)
                  </button>
                </div>

                {/* Internal WhatsApp Campaign */}
                {audience.audienceId && onCreateInternalCampaign && (
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/80 bg-emerald-50/50 dark:bg-emerald-950/30 p-3.5 space-y-2">
                    <h3 className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                      WhatsApp / CRM Interno
                    </h3>
                    <button
                      type="button"
                      data-testid="create-internal-whatsapp-campaign"
                      disabled={busyAction !== null || audience.metrics.leadCount === 0}
                      onClick={() => void handleInternalCampaign()}
                      className="w-full inline-flex h-9 items-center justify-center gap-1.5 px-3 rounded-lg text-xs font-semibold text-white bg-[#009966] hover:bg-[#007a55] disabled:opacity-60 cursor-pointer"
                    >
                      {busyAction === 'internal' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Megaphone className="w-3.5 h-3.5" />
                      )}
                      Criar campanha interna no WhatsApp
                    </button>
                  </div>
                )}

                <p className="flex items-start gap-1.5 text-[10.5px] text-slate-500 dark:text-slate-400 px-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    Todas as campanhas exportadas saem com status <strong>PAUSED</strong> para você revisar verba, criativo e público antes de iniciar o gasto.
                  </span>
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/80 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
            <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
              R$ {normalizedDraft.dailyBudgetBRL.toFixed(0)}/dia
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span>
              {variants.length} criativo{variants.length > 1 ? 's' : ''} · {normalizedDraft.keywords.length} kw
            </span>
            <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">|</span>
            <span className="hidden sm:inline">
              Prontidão: <strong>{readiness.score}%</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 items-center px-3.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              Fechar
            </button>
            <button
              type="button"
              data-testid="ad-modal-save-btn"
              disabled={busyAction !== null}
              onClick={() => void handleSaveCampaign()}
              className="inline-flex h-9 items-center gap-1.5 px-4 rounded-lg text-xs font-semibold text-white bg-[#009966] hover:bg-[#007a55] disabled:opacity-60 cursor-pointer"
            >
              {busyAction === 'save' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              {savedCampaignId ? 'Salvar alterações' : 'Salvar na Central de Ads'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
