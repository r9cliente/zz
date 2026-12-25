import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock3,
  Code2,
  ExternalLink,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Trash2,
  Wand2,
  X,
  AlertTriangle,
  Ban,
  Check,
  Settings2,
  DownloadCloud,
  Briefcase,
  Users,
  Zap,
} from 'lucide-react';
import {
  ADDON_CATEGORIES,
  DEFAULT_PLATFORM_FEE_PERCENT,
  computeAddonRevenueSplit,
  extractConfigSchemaKeys,
  isSafeHttpOrHttpsUrl,
  slugifyAddonName,
  type AddonCategory,
  type AddonPricingModel,
  type MarketplaceAddonInput,
  type MarketplaceAddonRecord,
  type MarketplaceAddonStatus,
  type TenantAddonSubscription,
} from '../../shared/addonMarketplace';
import { ADDON_EXTENSION_POINT_CATALOG, type AddonExtensionPoint } from '../../shared/devPortal';
import { ADDON_CODE_TEMPLATES, type AddonSourceFile } from '../../shared/addonCodeStudio';
import { AddonCodeInspector, AddonCodeStudioEditor } from './AddonCodeStudioEditor';
import { TalentMarketplacePanel } from './TalentMarketplacePanel';
import { PublicFreelancePanel } from './PublicFreelancePanel';
import { TenantServiceModulesPanel } from './TenantServiceModulesPanel';
import {
  cancelAddonSubscriptionApi,
  createMarketplaceAddonApi,
  deleteMarketplaceAddonApi,
  fetchAdminMarketplaceAddonsApi,
  fetchCreatorMarketplaceAddonsApi,
  fetchMarketplaceAddonsApi,
  fetchTalentMarketplaceApi,
  fetchTenantShiftsApi,
  reviewAdminMarketplaceAddonApi,
  submitMarketplaceAddonApi,
  subscribeMarketplaceAddonApi,
  updateAddonSubscriptionConfigApi,
  updateMarketplaceAddonApi,
  type AdminMarketplacePayload,
  type CreatorMarketplaceStats,
} from '../api';

export type MarketplaceTabKey =
  | 'explore'
  | 'subscribed'
  | 'services'
  | 'shifts'
  | 'jobs'
  | 'freelancers'
  | 'studio'
  | 'moderation';

interface AddonMarketplaceViewProps {
  tenantId: string;
  companyName: string;
  isSuperAdmin?: boolean;
  initialTab?: MarketplaceTabKey;
}

const PRICING_LABELS: Record<AddonPricingModel, string> = {
  gratis: 'Grátis',
  mensal: 'Mensal',
  uso: 'Por uso',
  unico: 'Licença única',
};

const STATUS_META: Record<MarketplaceAddonStatus, { label: string; badgeClass: string }> = {
  rascunho: {
    label: 'Rascunho',
    badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  em_revisao: {
    label: 'Em revisão',
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  },
  publicado: {
    label: 'Publicado',
    badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  rejeitado: {
    label: 'Rejeitado',
    badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
  },
  suspenso: {
    label: 'Suspenso',
    badgeClass: 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300',
  },
};

const DEFAULT_FORM_STATE: MarketplaceAddonInput = {
  name: '',
  slug: '',
  tagline: '',
  description: '',
  version: '1.0.0',
  category: 'vendas_crm',
  authorName: '',
  extensionPoint: 'crm_event_webhook',
  endpointUrl: 'https://',
  docsUrl: '',
  webhookEvents: ['lead.created', 'message.received'],
  configSchemaJson: JSON.stringify(
    {
      apiKey: 'Chave de acesso da sua integração',
      ambiente: 'producao ou homologacao',
    },
    null,
    2,
  ),
  pricingModel: 'mensal',
  priceBRL: 49,
  trialDays: 7,
  iconEmoji: '🧩',
  accentHex: '#10b981',
  tags: [],
  sourceFiles: [],
};

const EMOJI_PRESETS = ['🧩', '📦', '🚚', '⚡', '🏢', '🤖', '📊', '🎯', '🔔', '💳'];
const ACCENT_PRESETS = ['#10b981', '#0ea5e9', '#8b5cf6', '#f59e0b', '#ec4899', '#14b8a6'];
const WEBHOOK_EVENT_OPTIONS = [
  'lead.created',
  'lead.updated',
  'message.received',
  'catalog.offer',
  'invoice.created',
  'invoice.paid',
];

function formatBRLCurrency(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function getCategoryLabel(category: AddonCategory): string {
  return ADDON_CATEGORIES.find((c) => c.id === category)?.label || 'Outros';
}

function getAddonPriceLabel(addon: MarketplaceAddonRecord): string {
  if (addon.pricingModel === 'gratis' || addon.priceBRL <= 0) return 'Grátis';
  const suffix = addon.pricingModel === 'mensal' ? '/mês' : addon.pricingModel === 'uso' ? '/uso' : ' único';
  return `${formatBRLCurrency(addon.priceBRL)}${suffix}`;
}

export function AddonMarketplaceView({
  tenantId,
  companyName,
  isSuperAdmin = false,
  initialTab = 'explore',
}: AddonMarketplaceViewProps) {
  const [tab, setTab] = useState<MarketplaceTabKey>(initialTab);
  const [addons, setAddons] = useState<MarketplaceAddonRecord[]>([]);
  const [subscriptions, setSubscriptions] = useState<TenantAddonSubscription[]>([]);
  const [myAddons, setMyAddons] = useState<MarketplaceAddonRecord[]>([]);
  const [creatorStats, setCreatorStats] = useState<CreatorMarketplaceStats>({
    totalAddons: 0,
    publishedAddons: 0,
    inReviewAddons: 0,
    activeSubscribers: 0,
    grossMrrBRL: 0,
    netCreatorMrrBRL: 0,
  });
  const [serverIsSuperAdmin, setServerIsSuperAdmin] = useState<boolean>(isSuperAdmin);
  const [adminData, setAdminData] = useState<AdminMarketplacePayload | null>(null);

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  // Explore filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<AddonCategory | 'all'>('all');
  const [pricingFilter, setPricingFilter] = useState<AddonPricingModel | 'all'>('all');

  // Hire / Detail modal
  const [inspectAddon, setInspectAddon] = useState<MarketplaceAddonRecord | null>(null);
  const [hireConfigValues, setHireConfigValues] = useState<Record<string, string>>({});

  // Subscribed config edit & cancel confirm
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [editingSubValues, setEditingSubValues] = useState<Record<string, string>>({});
  const [confirmCancelSubId, setConfirmCancelSubId] = useState<string | null>(null);

  // Creator studio form modal
  const [studioModalOpen, setStudioModalOpen] = useState(false);
  const [studioModalTab, setStudioModalTab] = useState<'details' | 'code'>('details');
  const [editingAddonId, setEditingAddonId] = useState<string | null>(null);
  const [formState, setFormState] = useState<MarketplaceAddonInput>({
    ...DEFAULT_FORM_STATE,
    authorName: companyName || 'Estúdio Parceiro',
  });
  const [tagsText, setTagsText] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [confirmDeleteAddonId, setConfirmDeleteAddonId] = useState<string | null>(null);

  // Moderation note & code inspector state
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [inspectedCodeIds, setInspectedCodeIds] = useState<Record<string, boolean>>({});

  // Talent marketplace counts & refresh trigger
  const [talentStats, setTalentStats] = useState<{ openJobs: number; totalFreelancers: number }>({
    openJobs: 0,
    totalFreelancers: 0,
  });
  const [shiftStats, setShiftStats] = useState<{ openShifts: number }>({ openShifts: 0 });
  const [talentRefreshSignal, setTalentRefreshSignal] = useState(0);

  const effectiveIsSuperAdmin = isSuperAdmin || serverIsSuperAdmin;

  const activeSubByAddonId = useMemo(() => {
    const map = new Map<string, TenantAddonSubscription>();
    for (const sub of subscriptions) {
      if (sub.status === 'ativa' || sub.status === 'trial') {
        map.set(sub.addonId, sub);
      }
    }
    return map;
  }, [subscriptions]);

  const showToast = useCallback((tone: 'ok' | 'error', text: string) => {
    setNotice({ tone, text });
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const loadCatalog = useCallback(async () => {
    const res = await fetchMarketplaceAddonsApi({
      search,
      category: categoryFilter,
      pricing: pricingFilter,
    });
    setAddons(res.addons);
    setSubscriptions(res.subscriptions);
  }, [search, categoryFilter, pricingFilter]);

  const loadCreator = useCallback(async () => {
    const res = await fetchCreatorMarketplaceAddonsApi();
    setMyAddons(res.addons);
    setCreatorStats(res.stats);
    setServerIsSuperAdmin(Boolean(res.isSuperAdmin));
  }, []);

  const loadAdminModeration = useCallback(async () => {
    if (!effectiveIsSuperAdmin) return;
    const res = await fetchAdminMarketplaceAddonsApi();
    setAdminData(res);
  }, [effectiveIsSuperAdmin]);

  const loadTalentCounts = useCallback(async () => {
    try {
      const [snap, shiftSnap] = await Promise.all([
        fetchTalentMarketplaceApi(),
        fetchTenantShiftsApi(),
      ]);
      setTalentStats({
        openJobs: snap.stats.openJobs,
        totalFreelancers: snap.stats.totalFreelancers,
      });
      setShiftStats({ openShifts: shiftSnap.stats.openShifts });
    } catch {
      // non-fatal for initial badge counts
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([loadCatalog(), loadCreator(), loadTalentCounts()]);
      setTalentRefreshSignal((n) => n + 1);
      if (effectiveIsSuperAdmin) {
        await loadAdminModeration();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao carregar o Marketplace.';
      showToast('error', msg);
    } finally {
      setLoading(false);
    }
  }, [effectiveIsSuperAdmin, loadAdminModeration, loadCatalog, loadCreator, loadTalentCounts, showToast]);

  useEffect(() => {
    void refreshAll();
  }, [tenantId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadCatalog().catch(() => {});
    }, 180);
    return () => window.clearTimeout(t);
  }, [loadCatalog]);

  useEffect(() => {
    if (tab === 'moderation' && effectiveIsSuperAdmin) {
      void loadAdminModeration().catch((err) => {
        showToast('error', err instanceof Error ? err.message : 'Erro ao carregar fila de moderação.');
      });
    }
    if (tab === 'studio') {
      void loadCreator().catch(() => {});
    }
  }, [tab, effectiveIsSuperAdmin, loadAdminModeration, loadCreator, showToast]);

  const openInspectModal = (addon: MarketplaceAddonRecord) => {
    const schemaKeys = extractConfigSchemaKeys(addon.configSchemaJson);
    const defaults: Record<string, string> = {};
    for (const field of schemaKeys) {
      defaults[field.key] = '';
    }
    setHireConfigValues(defaults);
    setInspectAddon(addon);
  };

  const handleSubscribe = async () => {
    if (!inspectAddon) return;
    setBusyId(inspectAddon.id);
    try {
      const res = await subscribeMarketplaceAddonApi(inspectAddon.id, hireConfigValues);
      setAddons(res.addons);
      setSubscriptions(res.subscriptions);
      setInspectAddon(null);
      showToast(
        'ok',
        res.subscription.status === 'trial'
          ? `Add-on "${res.addon.name}" ativado em período de teste!`
          : `Add-on "${res.addon.name}" contratado e ativo no workspace.`,
      );
      await loadCreator();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao contratar add-on.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveSubConfig = async (sub: TenantAddonSubscription) => {
    setBusyId(sub.id);
    try {
      const res = await updateAddonSubscriptionConfigApi(sub.id, editingSubValues);
      setSubscriptions(res.subscriptions);
      setEditingSubId(null);
      showToast('ok', `Configuração de "${sub.addonName}" salva.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Falha ao salvar configuração.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelSub = async (sub: TenantAddonSubscription) => {
    setBusyId(sub.id);
    try {
      const res = await cancelAddonSubscriptionApi(sub.id);
      setSubscriptions(res.subscriptions);
      setConfirmCancelSubId(null);
      showToast('ok', `Assinatura de "${sub.addonName}" cancelada.`);
      await loadCreator();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Falha ao cancelar assinatura.');
    } finally {
      setBusyId(null);
    }
  };

  const openCreateModal = () => {
    setEditingAddonId(null);
    setStudioModalTab('details');
    setSlugTouched(false);
    setTagsText('');
    const starterFiles: AddonSourceFile[] = [
      {
        id: `init_${Date.now().toString(36)}`,
        path: ADDON_CODE_TEMPLATES[0].path,
        language: ADDON_CODE_TEMPLATES[0].language,
        content: ADDON_CODE_TEMPLATES[0].content,
        updatedAt: new Date().toISOString(),
      },
    ];
    setFormState({
      ...DEFAULT_FORM_STATE,
      authorName: companyName || 'Estúdio Parceiro',
      sourceFiles: starterFiles,
    });
    setStudioModalOpen(true);
  };

  const openEditModal = (addon: MarketplaceAddonRecord) => {
    setEditingAddonId(addon.id);
    setStudioModalTab('details');
    setSlugTouched(true);
    setTagsText(addon.tags.join(', '));
    setFormState({
      name: addon.name,
      slug: addon.slug,
      tagline: addon.tagline,
      description: addon.description,
      version: addon.version,
      category: addon.category,
      authorName: addon.authorName,
      extensionPoint: addon.extensionPoint,
      endpointUrl: addon.endpointUrl,
      docsUrl: addon.docsUrl,
      webhookEvents: [...addon.webhookEvents],
      configSchemaJson: addon.configSchemaJson,
      pricingModel: addon.pricingModel,
      priceBRL: addon.priceBRL,
      trialDays: addon.trialDays,
      iconEmoji: addon.iconEmoji,
      accentHex: addon.accentHex,
      tags: [...addon.tags],
      sourceFiles: (addon.sourceFiles || []).map((f) => ({ ...f })),
    });
    setStudioModalOpen(true);
  };

  const toggleWebhookEvent = (evt: string) => {
    setFormState((prev) => {
      const current = prev.webhookEvents || [];
      const exists = current.includes(evt);
      return {
        ...prev,
        webhookEvents: exists ? current.filter((e) => e !== evt) : [...current, evt],
      };
    });
  };

  const handleSaveAddon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      formState.name.trim().length < 3 ||
      formState.tagline.trim().length < 8 ||
      formState.description.trim().length < 20 ||
      !isSafeHttpOrHttpsUrl(formState.endpointUrl, true)
    ) {
      setStudioModalTab('details');
      showToast(
        'error',
        'Preencha nome, resumo, descrição (mín. 20 chars) e endpoint HTTPS na aba "1. Dados & Preço".',
      );
      return;
    }
    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 6);

    const payload: MarketplaceAddonInput = {
      ...formState,
      slug: (formState.slug || slugifyAddonName(formState.name)).trim(),
      tags,
      priceBRL: formState.pricingModel === 'gratis' ? 0 : Number(formState.priceBRL || 0),
      trialDays: Number(formState.trialDays || 0),
    };

    setBusyId('studio_save');
    try {
      if (editingAddonId) {
        const res = await updateMarketplaceAddonApi(editingAddonId, payload);
        setAddons(res.addons);
        showToast(
          'ok',
          res.addon.status === 'em_revisao'
            ? `Alterações salvas! "${res.addon.name}" voltou para aprovação antes de retornar à loja.`
            : `Add-on "${res.addon.name}" atualizado com sucesso.`,
        );
      } else {
        const res = await createMarketplaceAddonApi(payload);
        setAddons(res.addons);
        showToast(
          'ok',
          `Rascunho "${res.addon.name}" criado! Envie para aprovação do Super Admin antes de ir para a loja.`,
        );
      }
      setStudioModalOpen(false);
      await loadCreator();
      if (effectiveIsSuperAdmin) await loadAdminModeration();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Verifique os campos do add-on.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitAddon = async (addon: MarketplaceAddonRecord) => {
    setBusyId(addon.id);
    try {
      const res = await submitMarketplaceAddonApi(addon.id);
      setAddons(res.addons);
      showToast(
        'ok',
        `"${res.addon.name}" enviado para aprovação obrigatória do Super Admin antes de ir para a loja.`,
      );
      await loadCreator();
      if (effectiveIsSuperAdmin) await loadAdminModeration();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Falha ao enviar add-on.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteAddon = async (addon: MarketplaceAddonRecord) => {
    setBusyId(addon.id);
    try {
      const res = await deleteMarketplaceAddonApi(addon.id);
      setAddons(res.addons);
      setConfirmDeleteAddonId(null);
      showToast('ok', `Add-on "${addon.name}" removido.`);
      await loadCreator();
      if (effectiveIsSuperAdmin) await loadAdminModeration();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Não foi possível excluir este add-on.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewAddon = async (
    addon: MarketplaceAddonRecord,
    decision: 'publicado' | 'rejeitado' | 'suspenso',
    featured?: boolean,
  ) => {
    setBusyId(addon.id);
    try {
      await reviewAdminMarketplaceAddonApi(addon.id, {
        decision,
        reviewNote: reviewNotes[addon.id],
        featured,
      });
      showToast(
        'ok',
        decision === 'publicado'
          ? `"${addon.name}" aprovado e publicado!`
          : decision === 'rejeitado'
            ? `"${addon.name}" marcado como rejeitado.`
            : `"${addon.name}" suspenso do catálogo.`,
      );
      await Promise.all([loadCatalog(), loadCreator(), loadAdminModeration()]);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro na moderação do add-on.');
    } finally {
      setBusyId(null);
    }
  };

  const featuredAddons = useMemo(() => addons.filter((a) => a.featured), [addons]);
  const activeSubs = useMemo(
    () => subscriptions.filter((s) => s.status === 'ativa' || s.status === 'trial'),
    [subscriptions],
  );
  const previewSplit = useMemo(
    () => computeAddonRevenueSplit(formState.pricingModel === 'gratis' ? 0 : Number(formState.priceBRL || 0)),
    [formState.pricingModel, formState.priceBRL],
  );
  const pendingReviewCount = adminData?.totals.inReviewCount ?? 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6" data-testid="marketplace-view">
      {/* Header Banner */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              <Store className="w-4 h-4" />
              <span>Ecossistema ZapSaaSPro</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Marketplace & Estúdio do Dev
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              Add-ons prontos com repasse de <strong className="text-slate-900 dark:text-slate-100">{100 - DEFAULT_PLATFORM_FEE_PERCENT}% para o dev</strong>, mural de vagas para freelancers e perfis avaliados mutuamente por categoria.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void refreshAll()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Atualizar</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('studio');
                openCreateModal();
              }}
              data-testid="marketplace-new-addon-btn"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Criar Add-on</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Seções do Marketplace de Add-ons"
          className="flex flex-wrap items-center gap-1 mt-6 pt-4 border-t border-slate-100 dark:border-slate-800"
        >
          {(
            [
              { key: 'explore', label: 'Add-ons', icon: Store, count: addons.length },
              { key: 'subscribed', label: 'Contratados', icon: CheckCircle2, count: activeSubs.length },
              { key: 'services', label: 'Serviços', icon: Building2 },
              { key: 'shifts', label: 'Chamados', icon: Zap, count: shiftStats.openShifts },
              { key: 'jobs', label: 'Vagas', icon: Briefcase, count: talentStats.openJobs },
              { key: 'freelancers', label: 'Freelancers', icon: Users, count: talentStats.totalFreelancers },
              { key: 'studio', label: 'Estúdio', icon: Wand2, count: myAddons.length },
              ...(effectiveIsSuperAdmin
                ? [{ key: 'moderation' as const, label: 'Moderação', icon: ShieldCheck, count: pendingReviewCount }]
                : []),
            ] as Array<{ key: MarketplaceTabKey; label: string; icon: typeof Store; count?: number }>
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`marketplace-tab-${item.key}`}
                onClick={() => setTab(item.key)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {typeof item.count === 'number' && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      active
                        ? 'bg-white/20 text-white'
                        : item.key === 'moderation' && item.count > 0
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          : 'bg-slate-200/80 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Inline Toast Notice */}
      {notice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
            notice.tone === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: EXPLORAR MARKETPLACE */}
      {tab === 'explore' && (
        <div className="space-y-6">
          {/* Search & Filters */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar add-ons por nome, autor, ERP, PIX, frete..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>
            <select
              aria-label="Filtrar por categoria"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as AddonCategory | 'all')}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-800 dark:text-slate-100"
            >
              <option value="all">Todas as categorias</option>
              {ADDON_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Filtrar por preço"
              value={pricingFilter}
              onChange={(e) => setPricingFilter(e.target.value as AddonPricingModel | 'all')}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-800 dark:text-slate-100"
            >
              <option value="all">Todos os planos</option>
              <option value="gratis">Grátis</option>
              <option value="mensal">Mensal</option>
              <option value="uso">Por uso</option>
              <option value="unico">Licença única</option>
            </select>
          </div>

          {/* Featured Strip */}
          {!search.trim() && categoryFilter === 'all' && pricingFilter === 'all' && featuredAddons.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Em destaque no Marketplace</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {featuredAddons.map((addon) => {
                  const sub = activeSubByAddonId.get(addon.id);
                  return (
                    <div
                      key={addon.id}
                      className="app-card-lift rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-gradient-to-br from-emerald-50/70 via-white to-white dark:from-emerald-950/30 dark:via-slate-900 dark:to-slate-900 p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3.5 min-w-0">
                          <div
                            className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl shrink-0 border border-slate-200/70 dark:border-slate-700"
                            style={{ backgroundColor: `${addon.accentHex}18` }}
                          >
                            {addon.iconEmoji}
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-bold text-slate-900 dark:text-white leading-snug">
                              {addon.name}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              por {addon.authorName} · v{addon.version} · {getCategoryLabel(addon.category)}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            {getAddonPriceLabel(addon)}
                          </span>
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wider bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                            DESTAQUE
                          </span>
                        </div>
                      </div>
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {addon.tagline}
                      </p>
                      <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <DownloadCloud className="w-3.5 h-3.5" />
                            {addon.installCount} instalações
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                            {addon.ratingAvg.toFixed(1)}
                          </span>
                          {addon.trialDays > 0 && addon.pricingModel !== 'gratis' && (
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                              {addon.trialDays} dias grátis
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => (sub ? setTab('subscribed') : openInspectModal(addon))}
                          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                            sub
                              ? 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-300'
                              : 'bg-[#009966] hover:bg-[#007a52] text-white'
                          }`}
                        >
                          {sub ? 'Gerenciar ativo' : 'Ver e Contratar'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Full Grid */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Catálogo completo ({addons.length})
              </h2>
            </div>

            {addons.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-2">
                <Store className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Nenhum add-on encontrado com esse filtro.
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tente limpar a busca ou crie o primeiro add-on nessa categoria no Estúdio do Dev.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {addons.map((addon) => {
                  const sub = activeSubByAddonId.get(addon.id);
                  const extMeta = ADDON_EXTENSION_POINT_CATALOG[addon.extensionPoint];
                  return (
                    <div
                      key={addon.id}
                      data-testid={`marketplace-card-${addon.slug}`}
                      className="app-card-lift rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0 border border-slate-200/60 dark:border-slate-700"
                              style={{ backgroundColor: `${addon.accentHex}1A` }}
                            >
                              {addon.iconEmoji}
                            </div>
                            <div className="min-w-0">
                              <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                {addon.name}
                              </h3>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {addon.authorName} · v{addon.version}
                              </p>
                            </div>
                          </div>
                          <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                            {getAddonPriceLabel(addon)}
                          </span>
                        </div>

                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                          {addon.tagline}
                        </p>

                        <div className="flex flex-wrap gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                            {getCategoryLabel(addon.category)}
                          </span>
                          {extMeta && (
                            <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                              {extMeta.shortLabel}
                            </span>
                          )}
                          {addon.tags.slice(0, 2).map((tag) => (
                            <span
                              key={tag}
                              className="px-2 py-0.5 rounded bg-slate-50 dark:bg-slate-800/70 text-[10px] text-slate-500 dark:text-slate-400 border border-slate-200/70 dark:border-slate-700"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                        <div className="flex items-center gap-2.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <DownloadCloud className="w-3 h-3" />
                            {addon.installCount}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                            {addon.ratingAvg.toFixed(1)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => (sub ? setTab('subscribed') : openInspectModal(addon))}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                            sub
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                              : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90'
                          }`}
                        >
                          {sub ? 'Ativo' : 'Contratar'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MEUS CONTRATADOS */}
      {tab === 'subscribed' && (
        <div className="space-y-4">
          {subscriptions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-3">
              <Layers className="w-8 h-8 text-slate-400 mx-auto" />
              <div>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Nenhum add-on contratado ainda
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Explore o Marketplace para ativar integrações de ERP, frete, PIX e IA no workspace {companyName}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('explore')}
                className="px-4 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer"
              >
                Explorar Marketplace
              </button>
            </div>
          ) : (
            subscriptions.map((sub) => {
              const addonMeta = addons.find((a) => a.id === sub.addonId);
              const isEditing = editingSubId === sub.id;
              const isConfirmingCancel = confirmCancelSubId === sub.id;
              const configEntries = Object.entries(sub.configValues || {});
              const schemaKeys = addonMeta ? extractConfigSchemaKeys(addonMeta.configSchemaJson) : [];
              const mergedKeys = Array.from(
                new Set([...schemaKeys.map((k) => k.key), ...configEntries.map(([k]) => k)]),
              );

              return (
                <div
                  key={sub.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-xl">
                        {addonMeta?.iconEmoji || '🧩'}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                            {sub.addonName}
                          </h3>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              sub.status === 'ativa'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : sub.status === 'trial'
                                  ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                                  : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {sub.status === 'ativa' ? 'Ativo' : sub.status === 'trial' ? 'Em teste' : 'Cancelado'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {sub.pricingModel === 'gratis'
                            ? 'Plano gratuito'
                            : `${formatBRLCurrency(sub.monthlyPriceBRL)} (${PRICING_LABELS[sub.pricingModel]})`}
                          {sub.trialEndsAt && sub.status === 'trial'
                            ? ` · teste até ${new Date(sub.trialEndsAt).toLocaleDateString('pt-BR')}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    {sub.status !== 'cancelada' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) {
                              setEditingSubId(null);
                            } else {
                              const nextValues: Record<string, string> = {};
                              for (const key of mergedKeys) {
                                nextValues[key] = sub.configValues[key] || '';
                              }
                              setEditingSubValues(nextValues);
                              setEditingSubId(sub.id);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Settings2 className="w-3.5 h-3.5" />
                          <span>{isEditing ? 'Fechar config' : 'Configurar'}</span>
                        </button>
                        {!isConfirmingCancel ? (
                          <button
                            type="button"
                            onClick={() => setConfirmCancelSubId(sub.id)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            Cancelar
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === sub.id}
                              onClick={() => void handleCancelSub(sub)}
                              className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                            >
                              Confirmar cancelamento
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmCancelSubId(null)}
                              className="px-2 py-1.5 rounded-lg text-xs text-slate-500 cursor-pointer"
                            >
                              Voltar
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {isEditing && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                      {mergedKeys.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          Este add-on não exige parâmetros adicionais de configuração.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {mergedKeys.map((key) => {
                            const hint = schemaKeys.find((k) => k.key === key)?.hint;
                            return (
                              <label key={key} className="block space-y-1">
                                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                  {key}
                                </span>
                                <input
                                  type="text"
                                  value={editingSubValues[key] ?? ''}
                                  onChange={(e) =>
                                    setEditingSubValues((prev) => ({ ...prev, [key]: e.target.value }))
                                  }
                                  placeholder={hint || `Valor para ${key}`}
                                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                                />
                              </label>
                            );
                          })}
                        </div>
                      )}
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingSubId(null)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-400 cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={busyId === sub.id}
                          onClick={() => void handleSaveSubConfig(sub)}
                          className="px-3.5 py-1.5 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer"
                        >
                          Salvar parâmetros
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: ESTÚDIO DO DEV */}
      {tab === 'studio' && (
        <div className="space-y-6">
          {/* Creator KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Seus Add-ons
              </p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 font-mono">
                {creatorStats.totalAddons}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Publicados
              </p>
              <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 font-mono">
                {creatorStats.publishedAddons}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Tenants ativos
              </p>
              <p className="text-2xl font-bold text-sky-600 dark:text-sky-400 mt-1 font-mono">
                {creatorStats.activeSubscribers}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Receita líquida ({100 - DEFAULT_PLATFORM_FEE_PERCENT}%)
              </p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 font-mono">
                {formatBRLCurrency(creatorStats.netCreatorMrrBRL)}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/80 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <p>
              <strong>Aprovação obrigatória antes da loja:</strong> nenhum add-on aparece no Marketplace automaticamente. Após criar ou editar campos sensíveis de um add-on publicado, ele entra em <strong>Em revisão</strong> até ser aprovado pelo Super Admin.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Meus add-ons no Estúdio
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Crie rascunhos, defina o schema de configuração para tenants e envie para aprovação do Super Admin.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Novo Add-on</span>
            </button>
          </div>

          {myAddons.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-3">
              <Wand2 className="w-8 h-8 text-emerald-500 mx-auto" />
              <div>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Publique seu primeiro add-on para tenants
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-1">
                  Defina ponto de extensão, endpoint HTTPS, modelo de preço (grátis, mensal, uso ou único) e schema JSON de configuração.
                </p>
              </div>
              <button
                type="button"
                onClick={openCreateModal}
                className="px-4 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer"
              >
                Começar agora
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {myAddons.map((addon) => {
                const statusMeta = STATUS_META[addon.status];
                const split = computeAddonRevenueSplit(addon.priceBRL, addon.platformFeePercent);
                const confirmingDelete = confirmDeleteAddonId === addon.id;
                return (
                  <div
                    key={addon.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div
                        className="w-11 h-11 rounded-xl flex items-center justify-center text-2xl shrink-0 border border-slate-200/70 dark:border-slate-700"
                        style={{ backgroundColor: `${addon.accentHex}1A` }}
                      >
                        {addon.iconEmoji}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                            {addon.name}
                          </h3>
                          <span className="text-[11px] font-mono text-slate-500">v{addon.version}</span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusMeta.badgeClass}`}>
                            {statusMeta.label}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400">{addon.tagline}</p>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                          <span>{getAddonPriceLabel(addon)}</span>
                          {addon.pricingModel !== 'gratis' && (
                            <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                              Você recebe {formatBRLCurrency(split.devPayoutBRL)}
                            </span>
                          )}
                          <span>{addon.installCount} instalações</span>
                          {(addon.sourceFiles?.length ?? 0) > 0 && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-mono text-[10px]">
                              <Code2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                              {addon.sourceFiles?.length} arq ·{' '}
                              {Array.from(new Set((addon.sourceFiles || []).map((f) => f.language.toUpperCase()))).join(', ')}
                            </span>
                          )}
                        </div>
                        {addon.reviewNote && addon.status !== 'publicado' && (
                          <div className="flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 rounded-lg px-2.5 py-1.5 mt-1">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{addon.reviewNote}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(addon)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>

                      {(addon.status === 'rascunho' || addon.status === 'rejeitado') && (
                        <button
                          type="button"
                          disabled={busyId === addon.id}
                          onClick={() => void handleSubmitAddon(addon)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Enviar p/ aprovação</span>
                        </button>
                      )}

                      {effectiveIsSuperAdmin && addon.status === 'em_revisao' && (
                        <button
                          type="button"
                          onClick={() => setTab('moderation')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Revisar e aprovar</span>
                        </button>
                      )}

                      {!confirmingDelete ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAddonId(addon.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          aria-label={`Excluir ${addon.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === addon.id}
                            onClick={() => void handleDeleteAddon(addon)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteAddonId(null)}
                            className="px-2 py-1.5 text-xs text-slate-500 cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: MODERAÇÃO SUPER ADMIN */}
      {tab === 'moderation' && effectiveIsSuperAdmin && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Fila de revisão
              </p>
              <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1 font-mono">
                {adminData?.totals.inReviewCount ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Publicados
              </p>
              <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 font-mono">
                {adminData?.totals.publishedCount ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Assinaturas ativas
              </p>
              <p className="text-2xl font-bold text-sky-600 dark:text-sky-400 mt-1 font-mono">
                {adminData?.totals.activeSubscribers ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Taxa plataforma ({DEFAULT_PLATFORM_FEE_PERCENT}%)
              </p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 font-mono">
                {formatBRLCurrency(adminData?.totals.platformFeeMrrBRL ?? 0)}
              </p>
            </div>
          </div>

          {(() => {
            const allAdminAddons = adminData?.addons || [];
            const pendingQueue = allAdminAddons.filter((a) => a.status === 'em_revisao');
            const others = allAdminAddons.filter((a) => a.status !== 'em_revisao');
            const renderModerationCard = (addon: MarketplaceAddonRecord, highlightPending: boolean) => {
              const statusMeta = STATUS_META[addon.status];
              return (
                <div
                  key={addon.id}
                  data-testid={`moderation-card-${addon.slug}`}
                  className={`rounded-2xl border p-5 space-y-3 ${
                    highlightPending
                      ? 'border-amber-300 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0"
                        style={{ backgroundColor: `${addon.accentHex}1A` }}
                      >
                        {addon.iconEmoji}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                            {addon.name}
                          </h3>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusMeta.badgeClass}`}>
                            {statusMeta.label}
                          </span>
                          {addon.featured && (
                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                              DESTAQUE
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {addon.authorName} ({addon.authorEmail}) · {getAddonPriceLabel(addon)} · {addon.endpointUrl}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === addon.id}
                        onClick={() => void handleReviewAddon(addon, 'publicado', addon.featured)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{highlightPending ? 'Aprovar e Publicar na Loja' : 'Aprovar'}</span>
                      </button>
                      {addon.status === 'publicado' && (
                        <button
                          type="button"
                          disabled={busyId === addon.id}
                          onClick={() => void handleReviewAddon(addon, 'publicado', !addon.featured)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-xs font-semibold hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer"
                        >
                          <Star className="w-3.5 h-3.5" />
                          <span>{addon.featured ? 'Tirar destaque' : 'Destacar'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === addon.id}
                        onClick={() => void handleReviewAddon(addon, 'rejeitado', false)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Rejeitar</span>
                      </button>
                      {addon.status === 'publicado' && (
                        <button
                          type="button"
                          disabled={busyId === addon.id}
                          onClick={() => void handleReviewAddon(addon, 'suspenso', false)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>Suspender</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <input
                      type="text"
                      value={reviewNotes[addon.id] ?? addon.reviewNote ?? ''}
                      onChange={(e) => setReviewNotes((prev) => ({ ...prev, [addon.id]: e.target.value }))}
                      placeholder="Nota de revisão (exibida ao desenvolvedor em caso de ajuste/rejeição)..."
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setInspectedCodeIds((prev) => ({ ...prev, [addon.id]: !prev[addon.id] }))
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                    >
                      <Code2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>
                        {inspectedCodeIds[addon.id] ? 'Ocultar código' : `Inspecionar código (${addon.sourceFiles?.length ?? 0})`}
                      </span>
                    </button>
                  </div>
                  {inspectedCodeIds[addon.id] && (
                    <AddonCodeInspector files={addon.sourceFiles || []} />
                  )}
                </div>
              );
            };
            return (
              <div className="space-y-6">
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Clock3 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Aguardando sua aprovação ({pendingQueue.length})
                    </h2>
                  </div>
                  {pendingQueue.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      Nenhum add-on pendente de revisão no momento. Todos os novos envios aparecerão aqui antes de irem para a loja.
                    </div>
                  ) : (
                    pendingQueue.map((addon) => renderModerationCard(addon, true))
                  )}
                </div>

                {others.length > 0 && (
                  <div className="space-y-3">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Demais add-ons do catálogo ({others.length})
                    </h2>
                    {others.map((addon) => renderModerationCard(addon, false))}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* TAB: SERVIÇOS (CONTADOR · PRÓPRIA VS PONTE A/B) */}
      {tab === 'services' && (
        <TenantServiceModulesPanel onNotify={(msg) => showToast('ok', msg)} />
      )}

      {/* TAB: CHAMADOS RÁPIDOS (DIÁRIAS & ESCROW) */}
      {tab === 'shifts' && (
        <PublicFreelancePanel
          tenantId={tenantId}
          companyName={companyName}
          isSuperAdmin={effectiveIsSuperAdmin}
          refreshSignal={talentRefreshSignal}
          onStatsChange={setShiftStats}
          onNotify={showToast}
        />
      )}

      {/* TABS: VAGAS & FREELANCERS */}
      {(tab === 'jobs' || tab === 'freelancers') && (
        <TalentMarketplacePanel
          mode={tab}
          tenantId={tenantId}
          companyName={companyName}
          isSuperAdmin={effectiveIsSuperAdmin}
          refreshSignal={talentRefreshSignal}
          onStatsChange={setTalentStats}
          onNotify={showToast}
        />
      )}

      {/* MODAL: DETALHE & CONTRATAR ADD-ON */}
      {inspectAddon && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Contratar ${inspectAddon.name}`}
        >
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl"
                  style={{ backgroundColor: `${inspectAddon.accentHex}1A` }}
                >
                  {inspectAddon.iconEmoji}
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    {inspectAddon.name}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    por {inspectAddon.authorName} · v{inspectAddon.version} · {getCategoryLabel(inspectAddon.category)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectAddon(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                aria-label="Fechar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5">
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {inspectAddon.description}
              </p>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Investimento
                  </p>
                  <p className="text-lg font-bold text-emerald-700 dark:text-emerald-400">
                    {getAddonPriceLabel(inspectAddon)}
                  </p>
                </div>
                {inspectAddon.trialDays > 0 && inspectAddon.pricingModel !== 'gratis' && (
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 px-3 py-1.5 rounded-lg">
                    <Clock3 className="w-3.5 h-3.5" />
                    <span>{inspectAddon.trialDays} dias de teste grátis</span>
                  </div>
                )}
              </div>

              {extractConfigSchemaKeys(inspectAddon.configSchemaJson).length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Configuração inicial para {companyName}
                  </h3>
                  {extractConfigSchemaKeys(inspectAddon.configSchemaJson).map((field) => (
                    <label key={field.key} className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {field.key}
                      </span>
                      <input
                        type="text"
                        value={hireConfigValues[field.key] ?? ''}
                        onChange={(e) =>
                          setHireConfigValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        placeholder={field.hint}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                      />
                    </label>
                  ))}
                </div>
              )}

              {isSafeHttpOrHttpsUrl(inspectAddon.docsUrl, true) && (
                <a
                  href={inspectAddon.docsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  <span>Abrir documentação do desenvolvedor</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5 bg-slate-50/70 dark:bg-slate-900/80">
              <button
                type="button"
                onClick={() => setInspectAddon(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={busyId === inspectAddon.id}
                onClick={() => void handleSubscribe()}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {busyId === inspectAddon.id
                    ? 'Ativando...'
                    : inspectAddon.trialDays > 0 && inspectAddon.pricingModel !== 'gratis'
                      ? `Iniciar teste (${inspectAddon.trialDays} dias)`
                      : 'Contratar e Ativar'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ESTÚDIO DO DEV (CRIAR / EDITAR ADD-ON) */}
      {studioModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingAddonId ? 'Editar add-on' : 'Criar novo add-on'}
        >
          <form
            onSubmit={(e) => void handleSaveAddon(e)}
            className={`w-full ${
              studioModalTab === 'code' ? 'max-w-6xl' : 'max-w-4xl'
            } rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col transition-all`}
          >
            <div className="p-5 pb-3 border-b border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    {editingAddonId ? 'Editar Add-on no Marketplace' : 'Novo Add-on — Estúdio do Dev'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Configure metadados comerciais e cole código Java, TypeScript, JS, CSS, HTML, JSON, SQL ou Python com auditoria integrada.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStudioModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  aria-label="Fechar editor"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="studio-modal-tab-details"
                  onClick={() => setStudioModalTab('details')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    studioModalTab === 'details'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  <span>1. Dados & Preço</span>
                </button>
                <button
                  type="button"
                  data-testid="studio-modal-tab-code"
                  onClick={() => setStudioModalTab('code')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    studioModalTab === 'code'
                      ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <Code2 className="w-3.5 h-3.5" />
                  <span>2. Código-Fonte & IDE</span>
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-white/20">
                    {formState.sourceFiles?.length ?? 0}
                  </span>
                </button>
              </div>
            </div>

            {studioModalTab === 'code' ? (
              <div className="p-5 overflow-y-auto flex-1">
                <AddonCodeStudioEditor
                  addonSlug={formState.slug || slugifyAddonName(formState.name || 'meu-addon')}
                  files={formState.sourceFiles || []}
                  onChange={(nextFiles) =>
                    setFormState((prev) => ({ ...prev, sourceFiles: nextFiles }))
                  }
                />
              </div>
            ) : (
            <div className="p-5 overflow-y-auto grid grid-cols-1 lg:grid-cols-5 gap-6">
              {/* Left Form Fields */}
              <div className="lg:col-span-3 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Nome do Add-on *</span>
                    <input
                      required
                      type="text"
                      value={formState.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormState((prev) => ({
                          ...prev,
                          name: val,
                          slug: slugTouched ? prev.slug : slugifyAddonName(val),
                        }));
                      }}
                      placeholder="Ex.: Integração Omie ERP"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Slug único *</span>
                    <input
                      required
                      type="text"
                      value={formState.slug || ''}
                      onChange={(e) => {
                        setSlugTouched(true);
                        setFormState((prev) => ({ ...prev, slug: e.target.value.toLowerCase() }));
                      }}
                      placeholder="integracao-omie-erp"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Resumo curto (tagline) *</span>
                  <input
                    required
                    type="text"
                    maxLength={110}
                    value={formState.tagline}
                    onChange={(e) => setFormState((prev) => ({ ...prev, tagline: e.target.value }))}
                    placeholder="Ex.: Sincronize pedidos, estoque e NF-e automaticamente pelo WhatsApp."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Descrição completa *</span>
                  <textarea
                    required
                    rows={3}
                    value={formState.description}
                    onChange={(e) => setFormState((prev) => ({ ...prev, description: e.target.value }))}
                    placeholder="Explique benefícios, pré-requisitos e como o tenant utiliza esse add-on no dia a dia."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Versão *</span>
                    <input
                      required
                      type="text"
                      value={formState.version || '1.0.0'}
                      onChange={(e) => setFormState((prev) => ({ ...prev, version: e.target.value }))}
                      placeholder="1.0.0"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Categoria</span>
                    <select
                      value={formState.category}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, category: e.target.value as AddonCategory }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                    >
                      {ADDON_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Autor</span>
                    <input
                      type="text"
                      value={formState.authorName || ''}
                      onChange={(e) => setFormState((prev) => ({ ...prev, authorName: e.target.value }))}
                      placeholder="Seu estúdio"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Ponto de extensão</span>
                  <select
                    value={formState.extensionPoint}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        extensionPoint: e.target.value as AddonExtensionPoint,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                  >
                    {(Object.keys(ADDON_EXTENSION_POINT_CATALOG) as AddonExtensionPoint[]).map((key) => (
                      <option key={key} value={key}>
                        {ADDON_EXTENSION_POINT_CATALOG[key].label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Endpoint HTTPS *</span>
                    <input
                      required
                      type="url"
                      value={formState.endpointUrl}
                      onChange={(e) => setFormState((prev) => ({ ...prev, endpointUrl: e.target.value }))}
                      placeholder="https://api.seusistema.com/addon"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">URL Documentação (opcional)</span>
                    <input
                      type="url"
                      value={formState.docsUrl || ''}
                      onChange={(e) => setFormState((prev) => ({ ...prev, docsUrl: e.target.value }))}
                      placeholder="https://docs.seusistema.com"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100"
                    />
                  </label>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Eventos Webhook assinados</span>
                  <div className="flex flex-wrap gap-1.5">
                    {WEBHOOK_EVENT_OPTIONS.map((evt) => {
                      const active = (formState.webhookEvents || []).includes(evt);
                      return (
                        <button
                          key={evt}
                          type="button"
                          onClick={() => toggleWebhookEvent(evt)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold border cursor-pointer ${
                            active
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {evt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Modelo de cobrança</span>
                    <select
                      value={formState.pricingModel}
                      onChange={(e) =>
                        setFormState((prev) => ({
                          ...prev,
                          pricingModel: e.target.value as AddonPricingModel,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                    >
                      <option value="gratis">Grátis</option>
                      <option value="mensal">Assinatura mensal</option>
                      <option value="uso">Por uso</option>
                      <option value="unico">Licença única</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Preço (R$)</span>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      disabled={formState.pricingModel === 'gratis'}
                      value={formState.pricingModel === 'gratis' ? 0 : formState.priceBRL ?? 0}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, priceBRL: Number(e.target.value) }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-50"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Dias de teste</span>
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={formState.trialDays ?? 0}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, trialDays: Number(e.target.value) }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Schema de configuração (JSON) — campos pedidos ao tenant
                  </span>
                  <textarea
                    rows={4}
                    value={formState.configSchemaJson || '{}'}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, configSchemaJson: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-950 text-emerald-300 text-[11px] font-mono"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Tags (separadas por vírgula)
                  </span>
                  <input
                    type="text"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="ERP, Estoque, Webhook"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                  />
                </label>
              </div>

              {/* Right Live Card Preview */}
              <div className="lg:col-span-2 space-y-4">
                <div className="space-y-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Prévia ao vivo no Marketplace
                  </span>
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-11 h-11 rounded-xl flex items-center justify-center text-2xl border border-slate-200 dark:border-slate-700"
                          style={{ backgroundColor: `${formState.accentHex || '#10b981'}1F` }}
                        >
                          {formState.iconEmoji || '🧩'}
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-900 dark:text-white">
                            {formState.name || 'Nome do seu add-on'}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {formState.authorName || companyName} · v{formState.version || '1.0.0'}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                        {formState.pricingModel === 'gratis'
                          ? 'Grátis'
                          : formatBRLCurrency(Number(formState.priceBRL || 0))}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {formState.tagline || 'Seu resumo curto aparecerá aqui no card do Marketplace.'}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                        {getCategoryLabel(formState.category)}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                        {ADDON_EXTENSION_POINT_CATALOG[formState.extensionPoint]?.shortLabel || 'Hook'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Visual Pickers */}
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Ícone</span>
                  <div className="flex flex-wrap gap-1.5">
                    {EMOJI_PRESETS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setFormState((prev) => ({ ...prev, iconEmoji: em }))}
                        className={`w-9 h-9 rounded-lg text-lg border cursor-pointer ${
                          formState.iconEmoji === em
                            ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Cor de destaque</span>
                  <div className="flex items-center gap-2">
                    {ACCENT_PRESETS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setFormState((prev) => ({ ...prev, accentHex: hex }))}
                        className={`w-7 h-7 rounded-full cursor-pointer border-2 ${
                          formState.accentHex === hex ? 'border-slate-900 dark:border-white scale-110' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: hex }}
                        aria-label={`Cor ${hex}`}
                      />
                    ))}
                  </div>
                </div>

                {/* Split Preview */}
                <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 space-y-1.5 text-xs">
                  <p className="font-bold text-emerald-900 dark:text-emerald-300">
                    Divisão transparente por assinatura
                  </p>
                  <div className="flex justify-between text-slate-700 dark:text-slate-300">
                    <span>Você recebe ({100 - DEFAULT_PLATFORM_FEE_PERCENT}%)</span>
                    <span className="font-bold font-mono">{formatBRLCurrency(previewSplit.devPayoutBRL)}</span>
                  </div>
                  <div className="flex justify-between text-slate-500 dark:text-slate-400">
                    <span>Taxa do Marketplace ({DEFAULT_PLATFORM_FEE_PERCENT}%)</span>
                    <span className="font-mono">{formatBRLCurrency(previewSplit.platformFeeBRL)}</span>
                  </div>
                </div>

                <div className="rounded-xl border border-amber-200/80 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                  <span>
                    Todo novo add-on é salvo como rascunho e precisa da aprovação do Super Admin antes de ficar disponível na loja.
                  </span>
                </div>
              </div>
            </div>
            )}

            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5 bg-slate-50/70 dark:bg-slate-900/80">
              <button
                type="button"
                onClick={() => setStudioModalOpen(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busyId === 'studio_save'}
                className="px-5 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer"
              >
                {busyId === 'studio_save'
                  ? 'Salvando...'
                  : editingAddonId
                    ? 'Salvar alterações'
                    : 'Salvar rascunho'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
