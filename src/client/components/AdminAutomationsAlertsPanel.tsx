import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BellRing,
  Building2,
  CheckCircle2,
  CloudUpload,
  Database,
  Globe2,
  Layers,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Workflow,
  XCircle,
  Zap,
} from 'lucide-react';
import type { TenantRecord } from '../../shared/tenants';
import {
  validateOutboundAutomationUrl,
  type AlertChannelPlatform,
  type AlertSeverity,
  type AutomationAlertsHubState,
  type AutomationCategoryId,
  type AutomationOfferTier,
  type AutomationPlatformId,
  type AutomationScope,
  type EvaluatedAlertFinding,
} from '../../shared/automationAlertsHub';
import {
  createAlertChannelApi,
  createAutomationBlueprintApi,
  deleteAlertChannelApi,
  deleteAutomationBlueprintApi,
  deployAutomationBlueprintApi,
  evaluateActiveAlertsApi,
  fetchAutomationAlertsStateApi,
  fetchCloudSyncBundleApi,
  testAlertChannelApi,
  testAutomationBlueprintApi,
  updateAlertChannelApi,
  updateAlertRuleApi,
  updateAutomationAlertsSettingsApi,
  updateAutomationBlueprintApi,
} from '../api';
import {
  getFirebaseCloudMetadata,
  loadAdminCloudPersistenceState,
  syncAdminBundleToFirestore,
  type CloudSyncStatusSummary,
} from '../cloudPersistence';

interface AdminAutomationsAlertsPanelProps {
  tenants: TenantRecord[];
}

type HubSectionKey = 'automations' | 'alerts' | 'cloud';

const PLATFORM_LABELS: Record<AutomationPlatformId, string> = {
  n8n: 'n8n',
  make: 'Make / Integromat',
  zapier: 'Zapier',
  typebot: 'Typebot',
  whatsapp_ai: 'WhatsApp + IA',
  crm_erp: 'CRM / ERP',
  billing_pix: 'PIX / Pagamentos',
  webhook_https: 'Webhook HTTPS',
};

const CATEGORY_LABELS: Record<AutomationCategoryId, string> = {
  atendimento: 'Atendimento & Leads',
  crm_vendas: 'CRM & Vendas',
  financeiro: 'Financeiro & PIX',
  erp_ops: 'ERP & Fiscal',
  integracoes: 'Integrações',
  operacoes: 'Operações & NOC',
};

const TIER_LABELS: Record<AutomationOfferTier, { label: string; tone: string }> = {
  incluso: { label: 'Incluso p/ Todos', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  addon_pro: { label: 'Add-on Pro', tone: 'bg-sky-50 text-sky-700 border-sky-200' },
  enterprise: { label: 'Enterprise', tone: 'bg-violet-50 text-violet-700 border-violet-200' },
};

const CHANNEL_PLATFORM_LABELS: Record<AlertChannelPlatform, string> = {
  n8n: 'n8n Webhook',
  make: 'Make Scenario',
  zapier: 'Zapier Catch Hook',
  slack: 'Slack Incoming Webhook',
  discord: 'Discord Webhook',
  telegram_bot: 'Telegram Bot Bridge',
  whatsapp_gateway: 'WhatsApp Gateway',
  custom_https: 'Webhook HTTPS Custom',
};

const SEVERITY_BADGE: Record<AlertSeverity, { label: string; cls: string }> = {
  info: { label: 'Info', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  warning: { label: 'Atenção', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  critical: { label: 'Crítico', cls: 'bg-red-50 text-red-700 border-red-200' },
};

function formatDateTimeBR(iso: string | null): string {
  if (!iso) return 'Nunca';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '—';
  return new Date(ms).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminAutomationsAlertsPanel({ tenants }: AdminAutomationsAlertsPanelProps) {
  const [section, setSection] = useState<HubSectionKey>('automations');
  const [hub, setHub] = useState<AutomationAlertsHubState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  // Tech company brand settings
  const [techCompanyDraft, setTechCompanyDraft] = useState('');

  // Blueprint catalog filters & creator
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [showNewBlueprint, setShowNewBlueprint] = useState(false);
  const [bpName, setBpName] = useState('');
  const [bpDesc, setBpDesc] = useState('');
  const [bpPlatform, setBpPlatform] = useState<AutomationPlatformId>('n8n');
  const [bpCategory, setBpCategory] = useState<AutomationCategoryId>('atendimento');
  const [bpTrigger, setBpTrigger] = useState('lead.created');
  const [bpUrl, setBpUrl] = useState('');
  const [bpScope, setBpScope] = useState<AutomationScope>('all_tenants');
  const [bpTier, setBpTier] = useState<AutomationOfferTier>('incluso');
  const [bpAutoNew, setBpAutoNew] = useState(true);
  const [bpSecret, setBpSecret] = useState('');
  const [editingEndpointId, setEditingEndpointId] = useState<string | null>(null);
  const [editingEndpointUrl, setEditingEndpointUrl] = useState('');

  // Alert channels creator & findings
  const [showNewChannel, setShowNewChannel] = useState(false);
  const [chName, setChName] = useState('');
  const [chPlatform, setChPlatform] = useState<AlertChannelPlatform>('n8n');
  const [chUrl, setChUrl] = useState('');
  const [chSeverity, setChSeverity] = useState<AlertSeverity>('warning');
  const [chSecret, setChSecret] = useState('');
  const [lastFindings, setLastFindings] = useState<EvaluatedAlertFinding[]>([]);

  // Firebase Cloud Sync
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatusSummary>(() => ({
    ...getFirebaseCloudMetadata(),
    snapshots: [],
    blueprints: [],
  }));
  const [cloudBusy, setCloudBusy] = useState(false);

  const loadHub = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAutomationAlertsStateApi();
      setHub(data);
      setTechCompanyDraft(data.techCompanyName);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Falha ao carregar Hub de Automações e Alertas.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshCloudStatus = useCallback(async () => {
    setCloudBusy(true);
    try {
      const summary = await loadAdminCloudPersistenceState();
      setCloudStatus(summary);
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error
            ? `Firestore: ${err.message}`
            : 'Falha ao consultar dados na nuvem.',
      });
    } finally {
      setCloudBusy(false);
    }
  }, []);

  useEffect(() => {
    void loadHub();
    void refreshCloudStatus();
  }, [loadHub, refreshCloudStatus]);

  const filteredBlueprints = useMemo(() => {
    if (!hub) return [];
    if (categoryFilter === 'all') return hub.blueprints;
    return hub.blueprints.filter((b) => b.category === categoryFilter);
  }, [hub, categoryFilter]);

  const activeTenantsCount = useMemo(
    () => tenants.filter((t) => t.licenseStatus !== 'suspensa' && t.licenseStatus !== 'expirada').length,
    [tenants],
  );

  const handleSaveTechBrand = async () => {
    if (!techCompanyDraft.trim()) return;
    setBusyKey('save_brand');
    setBanner(null);
    try {
      const updated = await updateAutomationAlertsSettingsApi({
        techCompanyName: techCompanyDraft.trim(),
      });
      setHub(updated);
      setBanner({ type: 'ok', text: `Marca da empresa de automações atualizada para "${updated.techCompanyName}".` });
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao salvar empresa.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateBlueprint = async (e: FormEvent) => {
    e.preventDefault();
    const urlCheck = validateOutboundAutomationUrl(bpUrl);
    if (!urlCheck.valid) {
      setBanner({ type: 'error', text: urlCheck.error || 'URL inválida.' });
      return;
    }
    setBusyKey('create_bp');
    setBanner(null);
    try {
      const res = await createAutomationBlueprintApi({
        name: bpName,
        description: bpDesc,
        providerCompany: techCompanyDraft || hub?.techCompanyName,
        platform: bpPlatform,
        category: bpCategory,
        triggerEvent: bpTrigger,
        endpointUrl: bpUrl,
        scope: bpScope,
        offerTier: bpTier,
        autoProvisionNewTenants: bpAutoNew,
        secret: bpSecret || undefined,
      });
      setHub(res.state);
      setBpName('');
      setBpDesc('');
      setBpUrl('');
      setBpSecret('');
      setShowNewBlueprint(false);
      setBanner({ type: 'ok', text: `Automação "${res.blueprint.name}" criada no catálogo.` });
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Falha ao criar automação.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeployBlueprint = async (id: string, forceAllTenants: boolean) => {
    setBusyKey(`deploy_${id}`);
    setBanner(null);
    try {
      const res = await deployAutomationBlueprintApi(id, { forceAllTenants });
      setHub(res.state);
      setBanner({
        type: 'ok',
        text: `Automação "${res.blueprint.name}" ativada para ${res.deployedCount} tenant(s) ativos.`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao implantar automação.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleBlueprint = async (id: string, enabled: boolean) => {
    setBusyKey(`toggle_bp_${id}`);
    try {
      const res = await updateAutomationBlueprintApi(id, { enabled });
      setHub(res.state);
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao alterar status.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveBlueprintEndpoint = async (id: string) => {
    const check = validateOutboundAutomationUrl(editingEndpointUrl);
    if (!check.valid) {
      setBanner({ type: 'error', text: check.error || 'URL HTTPS inválida.' });
      return;
    }
    setBusyKey(`edit_bp_${id}`);
    try {
      const res = await updateAutomationBlueprintApi(id, { endpointUrl: editingEndpointUrl });
      setHub(res.state);
      setEditingEndpointId(null);
      setEditingEndpointUrl('');
      setBanner({ type: 'ok', text: `Endpoint atualizado para ${check.host}.` });
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Falha ao atualizar URL.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleTestBlueprint = async (id: string) => {
    setBusyKey(`test_bp_${id}`);
    setBanner(null);
    try {
      const res = await testAutomationBlueprintApi(id);
      setHub(res.state);
      setBanner({
        type: res.delivery.status === 'delivered' ? 'ok' : 'error',
        text: `Teste de "${res.blueprint.name}": ${res.delivery.detail}`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Falha ao testar automação.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteBlueprint = async (id: string) => {
    setBusyKey(`del_bp_${id}`);
    try {
      const res = await deleteAutomationBlueprintApi(id);
      setHub(res.state);
      setBanner({ type: 'ok', text: 'Automação removida do hub.' });
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao remover.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateChannel = async (e: FormEvent) => {
    e.preventDefault();
    const check = validateOutboundAutomationUrl(chUrl);
    if (!check.valid) {
      setBanner({ type: 'error', text: check.error || 'URL HTTPS inválida.' });
      return;
    }
    setBusyKey('create_ch');
    setBanner(null);
    try {
      const res = await createAlertChannelApi({
        name: chName,
        platform: chPlatform,
        endpointUrl: chUrl,
        minSeverity: chSeverity,
        secret: chSecret || undefined,
      });
      setHub(res.state);
      setChName('');
      setChUrl('');
      setChSecret('');
      setShowNewChannel(false);
      setBanner({ type: 'ok', text: `Canal "${res.channel.name}" cadastrado com assinatura HTTPS.` });
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Falha ao criar canal.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleTestChannel = async (id: string) => {
    setBusyKey(`test_ch_${id}`);
    setBanner(null);
    try {
      const res = await testAlertChannelApi(id);
      setHub(res.state);
      setBanner({
        type: res.delivery.status === 'delivered' ? 'ok' : 'error',
        text: `Teste em "${res.channel.name}": ${res.delivery.detail}`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao testar canal.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteChannel = async (id: string) => {
    setBusyKey(`del_ch_${id}`);
    try {
      const res = await deleteAlertChannelApi(id);
      setHub(res.state);
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao remover canal.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleChannel = async (id: string, enabled: boolean) => {
    setBusyKey(`toggle_ch_${id}`);
    try {
      const res = await updateAlertChannelApi(id, { enabled });
      setHub(res.state);
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao atualizar canal.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpdateRule = async (
    id: string,
    patch: { enabled?: boolean; threshold?: number; cooldownMinutes?: number },
  ) => {
    setBusyKey(`rule_${id}`);
    try {
      const res = await updateAlertRuleApi(id, patch);
      setHub(res.state);
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao salvar regra.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleEvaluateAlerts = async (dryRun: boolean) => {
    setBusyKey(dryRun ? 'eval_dry' : 'eval_live');
    setBanner(null);
    try {
      const res = await evaluateActiveAlertsApi(dryRun);
      setHub(res.state);
      setLastFindings(res.findings);
      setBanner({
        type: 'ok',
        text:
          res.findings.length === 0
            ? 'Avaliação concluída: todos os indicadores estão dentro dos limites normais.'
            : `${res.findings.length} alerta(s) detectado(s) · ${res.dispatchedCount} disparo(s) entregue(s) via webhook.`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao avaliar alertas.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSyncToFirestore = async () => {
    setCloudBusy(true);
    setBanner(null);
    try {
      const bundle = await fetchCloudSyncBundleApi();
      const result = await syncAdminBundleToFirestore(bundle);
      const refreshed = await loadAdminCloudPersistenceState();
      setCloudStatus(refreshed);
      setBanner({
        type: 'ok',
        text: `Sincronizado no Firebase Firestore: ${result.syncedSnapshots} snapshots operacionais + ${result.syncedBlueprints} automações salvos na nuvem (zero segredos expostos).`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Falha ao sincronizar com o Firebase Firestore.',
      });
    } finally {
      setCloudBusy(false);
    }
  };

  const bpUrlCheck = bpUrl ? validateOutboundAutomationUrl(bpUrl) : null;
  const chUrlCheck = chUrl ? validateOutboundAutomationUrl(chUrl) : null;

  if (loading && !hub) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 flex items-center justify-center gap-3 text-slate-500 text-sm">
        <RefreshCw className="w-4 h-4 animate-spin text-[#009966]" />
        <span>Carregando Hub de Automações, Alertas Ativos e Nuvem Firestore...</span>
      </div>
    );
  }

  const enabledBlueprintsCount = hub?.blueprints.filter((b) => b.enabled).length ?? 0;
  const enabledRulesCount = hub?.rules.filter((r) => r.enabled).length ?? 0;
  const enabledChannelsCount = hub?.channels.filter((c) => c.enabled).length ?? 0;

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#009966]">
              <Workflow className="w-4 h-4" />
              <span>Hub Multi-Empresa · Alertas Ativos · Nuvem Firestore</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              Automações para Todos, Alertas NOC & Persistência em Nuvem
            </h2>
            <p className="text-sm text-slate-600 max-w-3xl">
              Conecte o catálogo de automações da sua empresa de tecnologia (n8n, Make, Zapier,
              Typebot, WhatsApp IA, ERP e PIX) para distribuir a todos os tenants em 1 clique,
              monitore incidentes em tempo real e sincronize o estado operacional no Firebase Firestore.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleEvaluateAlerts(false)}
              disabled={busyKey !== null}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>{busyKey === 'eval_live' ? 'Avaliando...' : 'Avaliar Alertas Agora'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSyncToFirestore()}
              disabled={cloudBusy}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#009966] hover:bg-[#007f54] text-white text-xs font-semibold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              <span>{cloudBusy ? 'Sincronizando...' : 'Sincronizar no Firestore'}</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Automações Ativas
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {enabledBlueprintsCount}
              </span>
              <span className="text-xs text-slate-500">de {hub?.blueprints.length ?? 0} receitas</span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Tenants Elegíveis
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono tabular-nums text-emerald-700">
                {activeTenantsCount}
              </span>
              <span className="text-xs text-slate-500">de {tenants.length} cadastrados</span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Motor de Alertas
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {enabledRulesCount}
              </span>
              <span className="text-xs text-slate-500">
                regras · {enabledChannelsCount} canal(is)
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Nuvem Firestore
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono tabular-nums text-sky-700">
                {cloudStatus.snapshots.length + cloudStatus.blueprints.length}
              </span>
              <span className="text-xs text-slate-500">
                docs ({cloudStatus.authenticatedAsAdmin ? 'Admin conectado' : 'faça login Google'})
              </span>
            </div>
          </div>
        </div>

        {/* Sub-section Switcher */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
          {(
            [
              {
                key: 'automations',
                label: 'Hub de Automações para Todos',
                icon: Layers,
                badge: hub?.blueprints.length ?? 0,
              },
              {
                key: 'alerts',
                label: 'Alertas Ativos & Canais NOC',
                icon: BellRing,
                badge: enabledRulesCount,
              },
              {
                key: 'cloud',
                label: 'Persistência Firebase Firestore',
                icon: Database,
                badge: cloudStatus.snapshots.length,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = section === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setSection(item.key)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                  }`}
                >
                  {item.badge}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {banner && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm flex items-center justify-between gap-3 ${
            banner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-semibold opacity-70 hover:opacity-100 cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* SECTION 1: HUB DE AUTOMAÇÕES PARA TODOS                           */}
      {/* ================================================================= */}
      {section === 'automations' && hub && (
        <div className="space-y-4">
          {/* Tech Company Identity + Actions Bar */}
          <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="flex-1 max-w-xl">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nome da sua Empresa de Tecnologia / Parceira de Automações
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={techCompanyDraft}
                      onChange={(e) => setTechCompanyDraft(e.target.value)}
                      placeholder="Ex.: R9 Tech Automações & IA"
                      className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#009966]/30 focus:border-[#009966]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSaveTechBrand()}
                    disabled={busyKey === 'save_brand'}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Salvar Marca
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-700"
                >
                  <option value="all">Todas as categorias ({hub.blueprints.length})</option>
                  {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowNewBlueprint((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#009966] hover:bg-[#007f54] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nova Automação</span>
                </button>
              </div>
            </div>

            {showNewBlueprint && (
              <form
                onSubmit={handleCreateBlueprint}
                className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#009966]" />
                    <span>Cadastrar Nova Automação Multi-Tenant</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowNewBlueprint(false)}
                    className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nome da Automação *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      value={bpName}
                      onChange={(e) => setBpName(e.target.value)}
                      placeholder="Ex.: n8n — Agendamento Google Calendar"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Plataforma
                    </label>
                    <select
                      value={bpPlatform}
                      onChange={(e) => setBpPlatform(e.target.value as AutomationPlatformId)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                    >
                      {Object.entries(PLATFORM_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Categoria
                    </label>
                    <select
                      value={bpCategory}
                      onChange={(e) => setBpCategory(e.target.value as AutomationCategoryId)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                    >
                      {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Evento Gatilho
                    </label>
                    <input
                      type="text"
                      required
                      value={bpTrigger}
                      onChange={(e) => setBpTrigger(e.target.value)}
                      placeholder="lead.created / billing.paid / sale.won"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Alcance de Oferta
                    </label>
                    <select
                      value={bpScope}
                      onChange={(e) => setBpScope(e.target.value as AutomationScope)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="all_tenants">Todos os Tenants Ativos</option>
                      <option value="selected_tenants">Tenants Selecionados</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Modelo Comercial
                    </label>
                    <select
                      value={bpTier}
                      onChange={(e) => setBpTier(e.target.value as AutomationOfferTier)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="incluso">Incluso para Todos</option>
                      <option value="addon_pro">Add-on Pro</option>
                      <option value="enterprise">Enterprise</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Endpoint HTTPS do Webhook / Orquestrador *
                    </label>
                    <input
                      type="url"
                      required
                      value={bpUrl}
                      onChange={(e) => setBpUrl(e.target.value)}
                      placeholder="https://n8n.suaempresa.com.br/webhook/meu-fluxo"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white font-mono"
                    />
                    {bpUrlCheck && !bpUrlCheck.valid && (
                      <p className="text-[11px] text-red-600 mt-1">{bpUrlCheck.error}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Segredo HMAC-SHA256 (opcional — guardado no cofre do servidor)
                    </label>
                    <input
                      type="password"
                      value={bpSecret}
                      onChange={(e) => setBpSecret(e.target.value)}
                      placeholder="Assina X-ZapSaaS-Signature-256"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Descrição da Automação
                  </label>
                  <input
                    type="text"
                    value={bpDesc}
                    onChange={(e) => setBpDesc(e.target.value)}
                    placeholder="Explique o ganho para os clientes e o que o fluxo automatiza."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bpAutoNew}
                      onChange={(e) => setBpAutoNew(e.target.checked)}
                      className="rounded border-slate-300 text-[#009966]"
                    />
                    <span>Habilitar automaticamente para novos tenants cadastrados</span>
                  </label>
                  <button
                    type="submit"
                    disabled={busyKey === 'create_bp'}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#009966] hover:bg-[#007f54] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Salvar Automação no Hub</span>
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Automation Blueprints Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {filteredBlueprints.map((bp) => {
              const tierMeta = TIER_LABELS[bp.offerTier];
              const isEditingUrl = editingEndpointId === bp.id;
              return (
                <article
                  key={bp.id}
                  className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold uppercase tracking-wide">
                            {PLATFORM_LABELS[bp.platform]}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-slate-600 text-[10px] font-semibold">
                            {CATEGORY_LABELS[bp.category]}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${tierMeta.tone}`}
                          >
                            {tierMeta.label}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-slate-900">{bp.name}</h3>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleToggleBlueprint(bp.id, !bp.enabled)}
                        disabled={busyKey === `toggle_bp_${bp.id}`}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                          bp.enabled
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                            : 'bg-slate-100 border-slate-200 text-slate-500 hover:bg-slate-200'
                        }`}
                      >
                        {bp.enabled ? 'Ativa' : 'Pausada'}
                      </button>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">{bp.description}</p>

                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3 space-y-1.5 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-slate-500 font-medium">
                          Gatilho: <code className="text-slate-800 font-mono">{bp.triggerEvent}</code>
                        </span>
                        <span className="text-slate-500 font-medium">
                          Implantada em{' '}
                          <strong className="text-slate-900 font-mono tabular-nums">
                            {bp.deployedTenantIds.length}
                          </strong>{' '}
                          tenant(s)
                        </span>
                      </div>

                      {isEditingUrl ? (
                        <div className="flex items-center gap-1.5 pt-1">
                          <input
                            type="url"
                            value={editingEndpointUrl}
                            onChange={(e) => setEditingEndpointUrl(e.target.value)}
                            className="flex-1 px-2.5 py-1.5 text-[11px] font-mono rounded-lg border border-slate-300 bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveBlueprintEndpoint(bp.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#009966] text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Salvar
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingEndpointId(null)}
                            className="px-2 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <code className="text-[11px] text-slate-700 font-mono truncate">
                            {bp.endpointUrl}
                          </code>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingEndpointId(bp.id);
                              setEditingEndpointUrl(bp.endpointUrl);
                            }}
                            className="text-[11px] font-semibold text-[#009966] hover:underline shrink-0 cursor-pointer"
                          >
                            Editar URL
                          </button>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 pt-0.5">
                        <span>
                          Escopo:{' '}
                          <strong className="text-slate-700">
                            {bp.scope === 'all_tenants' ? 'Todos os Tenants' : 'Tenants Selecionados'}
                          </strong>
                          {bp.autoProvisionNewTenants ? ' · Auto-ativa novos clientes' : ''}
                        </span>
                        <span>
                          Último deploy: {formatDateTimeBR(bp.lastDeployedAt)} · {bp.runCount} teste(s)
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleDeployBlueprint(bp.id, true)}
                        disabled={busyKey === `deploy_${bp.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#009966] hover:bg-[#007f54] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <Rocket className="w-3.5 h-3.5" />
                        <span>
                          {busyKey === `deploy_${bp.id}`
                            ? 'Implantando...'
                            : `Ativar para Todos (${activeTenantsCount})`}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleTestBlueprint(bp.id)}
                        disabled={busyKey === `test_bp_${bp.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{busyKey === `test_bp_${bp.id}` ? 'Testando...' : 'Testar Webhook'}</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleDeleteBlueprint(bp.id)}
                      disabled={busyKey === `del_bp_${bp.id}`}
                      title="Remover automação"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SECTION 2: ALERTAS ATIVOS & CANAIS NOC                            */}
      {/* ================================================================= */}
      {section === 'alerts' && hub && (
        <div className="space-y-4">
          {/* Channels Card */}
          <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Canais de Notificação & Disparo (n8n, Make, Zapier, Slack, Discord, WhatsApp)
                </h3>
                <p className="text-xs text-slate-500">
                  Cada disparo usa HTTPS público verificado e assinatura HMAC-SHA256 opcional.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleEvaluateAlerts(true)}
                  disabled={busyKey !== null}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Simular (Dry-Run)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowNewChannel((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#009966] hover:bg-[#007f54] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar Canal</span>
                </button>
              </div>
            </div>

            {showNewChannel && (
              <form
                onSubmit={handleCreateChannel}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nome do Canal *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={chName}
                      onChange={(e) => setChName(e.target.value)}
                      placeholder="Ex.: Plantão NOC n8n / Slack Ops"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Plataforma
                    </label>
                    <select
                      value={chPlatform}
                      onChange={(e) => setChPlatform(e.target.value as AlertChannelPlatform)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                    >
                      {Object.entries(CHANNEL_PLATFORM_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Severidade Mínima
                    </label>
                    <select
                      value={chSeverity}
                      onChange={(e) => setChSeverity(e.target.value as AlertSeverity)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="info">Info (Todos)</option>
                      <option value="warning">Atenção e Crítico</option>
                      <option value="critical">Somente Crítico</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Endpoint HTTPS do Canal *
                    </label>
                    <input
                      type="url"
                      required
                      value={chUrl}
                      onChange={(e) => setChUrl(e.target.value)}
                      placeholder="https://hooks.slack.com/services/... ou https://n8n.../webhook/..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white font-mono"
                    />
                    {chUrlCheck && !chUrlCheck.valid && (
                      <p className="text-[11px] text-red-600 mt-1">{chUrlCheck.error}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Segredo HMAC (opcional)
                    </label>
                    <input
                      type="password"
                      value={chSecret}
                      onChange={(e) => setChSecret(e.target.value)}
                      placeholder="Guardado somente no cofre criptografado"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white font-mono"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewChannel(false)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={busyKey === 'create_ch'}
                    className="px-4 py-1.5 rounded-lg bg-[#009966] hover:bg-[#007f54] text-white text-xs font-semibold cursor-pointer"
                  >
                    Cadastrar Canal
                  </button>
                </div>
              </form>
            )}

            {hub.channels.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500">
                Nenhum canal externo cadastrado ainda. Clique em <strong>Adicionar Canal</strong> para
                receber alertas automáticos no n8n, Make, Slack, Discord ou WhatsApp.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden">
                {hub.channels.map((ch) => (
                  <div
                    key={ch.id}
                    className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{ch.name}</span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-semibold">
                          {CHANNEL_PLATFORM_LABELS[ch.platform]}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${SEVERITY_BADGE[ch.minSeverity].cls}`}
                        >
                          Mín: {SEVERITY_BADGE[ch.minSeverity].label}
                        </span>
                        {ch.hasSecret && (
                          <span className="text-[10px] font-mono text-emerald-700">
                            HMAC {ch.secretMask}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono truncate mt-0.5">
                        {ch.endpointUrl}
                      </div>
                      {ch.lastTestedAt && (
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Último teste: {formatDateTimeBR(ch.lastTestedAt)} ·{' '}
                          <span className={ch.lastStatus === 'ok' ? 'text-emerald-700 font-semibold' : 'text-red-600 font-semibold'}>
                            {ch.lastStatus === 'ok' ? `HTTP ${ch.lastHttpCode} OK` : ch.lastError || 'Falha'}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleToggleChannel(ch.id, !ch.enabled)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                          ch.enabled
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-slate-100 border-slate-200 text-slate-500'
                        }`}
                      >
                        {ch.enabled ? 'Ativo' : 'Pausado'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleTestChannel(ch.id)}
                        disabled={busyKey === `test_ch_${ch.id}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
                      >
                        <Send className="w-3 h-3" />
                        <span>{busyKey === `test_ch_${ch.id}` ? '...' : 'Testar'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteChannel(ch.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Latest Findings */}
          {lastFindings.length > 0 && (
            <section className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-bold text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Ocorrências Detectadas na Última Avaliação ({lastFindings.length})</span>
              </div>
              <div className="space-y-2">
                {lastFindings.map((f) => (
                  <div
                    key={f.ruleId}
                    className="rounded-xl bg-white border border-amber-200/80 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${SEVERITY_BADGE[f.severity].cls}`}
                        >
                          {SEVERITY_BADGE[f.severity].label}
                        </span>
                        <span className="text-xs font-bold text-slate-900">{f.ruleName}</span>
                        {f.suppressedByCooldown && (
                          <span className="text-[10px] text-slate-500">(em cooldown)</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">{f.summary}</p>
                    </div>
                    <div className="text-xs font-mono tabular-nums font-bold text-slate-800">
                      {f.currentValue} {f.unit} (limite {f.threshold})
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Rules Table */}
          <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Regras de Alerta em Tempo Real</h3>
                <p className="text-xs text-slate-500">
                  Última avaliação: {formatDateTimeBR(hub.lastEvaluationAt)}
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden">
              {hub.rules.map((rule) => (
                <div
                  key={rule.id}
                  className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${SEVERITY_BADGE[rule.severity].cls}`}
                      >
                        {SEVERITY_BADGE[rule.severity].label}
                      </span>
                      <span className="text-sm font-bold text-slate-900">{rule.name}</span>
                      <span className="text-[11px] text-slate-400 font-mono">
                        ({rule.triggerCount} disparos)
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">{rule.description}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <label className="inline-flex items-center gap-1 text-xs text-slate-600">
                      <span>Limite:</span>
                      <input
                        type="number"
                        min={1}
                        max={1000}
                        defaultValue={rule.threshold}
                        onBlur={(e) => {
                          const next = Number(e.target.value);
                          if (Number.isFinite(next) && next !== rule.threshold) {
                            void handleUpdateRule(rule.id, { threshold: next });
                          }
                        }}
                        className="w-16 px-2 py-1 text-xs font-mono tabular-nums rounded-lg border border-slate-200"
                      />
                      <span className="text-[11px] text-slate-500">{rule.unit}</span>
                    </label>
                    <label className="inline-flex items-center gap-1 text-xs text-slate-600">
                      <span>Cooldown:</span>
                      <input
                        type="number"
                        min={1}
                        max={1440}
                        defaultValue={rule.cooldownMinutes}
                        onBlur={(e) => {
                          const next = Number(e.target.value);
                          if (Number.isFinite(next) && next !== rule.cooldownMinutes) {
                            void handleUpdateRule(rule.id, { cooldownMinutes: next });
                          }
                        }}
                        className="w-16 px-2 py-1 text-xs font-mono tabular-nums rounded-lg border border-slate-200"
                      />
                      <span className="text-[11px] text-slate-500">min</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleUpdateRule(rule.id, { enabled: !rule.enabled })}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                        rule.enabled
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-slate-100 border-slate-200 text-slate-500'
                      }`}
                    >
                      {rule.enabled ? 'Ativa' : 'Desativada'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Delivery Log */}
          <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Histórico de Disparos, Testes e Implantações ({hub.deliveries.length})
            </h3>
            {hub.deliveries.length === 0 ? (
              <p className="text-xs text-slate-500">
                Nenhum disparo registrado ainda. Clique em <strong>Avaliar Alertas Agora</strong> ou
                teste uma automação.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden max-h-72 overflow-y-auto">
                {hub.deliveries.slice(0, 25).map((item) => (
                  <div
                    key={item.id}
                    className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                            item.status === 'delivered'
                              ? 'bg-emerald-50 text-emerald-700'
                              : item.status === 'dry_run'
                                ? 'bg-sky-50 text-sky-700'
                                : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {item.status === 'delivered'
                            ? 'Entregue'
                            : item.status === 'dry_run'
                              ? 'Simulação'
                              : 'Falha'}
                        </span>
                        <span className="font-semibold text-slate-900">{item.title}</span>
                        <span className="text-slate-500">→ {item.targetName}</span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5 truncate">{item.detail}</p>
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                      {formatDateTimeBR(item.timestamp)} · {item.latencyMs}ms
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* SECTION 3: PERSISTÊNCIA EM NUVEM (FIREBASE FIRESTORE)             */}
      {/* ================================================================= */}
      {section === 'cloud' && (
        <div className="space-y-4">
          <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-sky-700 uppercase tracking-wide">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Firebase Firestore · Regras Endurecidas (Apenas Super Admin)</span>
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  Sincronização na Nuvem sem Exposição de Segredos
                </h3>
                <p className="text-xs text-slate-600 max-w-2xl">
                  Persiste configurações de produção, resumo do túnel público, regras de alertas,
                  telemetria e catálogo de automações em documentos nativos nas coleções{' '}
                  <code className="font-mono text-slate-800">adminControlSnapshots</code> e{' '}
                  <code className="font-mono text-slate-800">automationBlueprints</code>. Chaves de
                  API, tokens do túnel e segredos HMAC nunca são enviados ao Firestore.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void refreshCloudStatus()}
                  disabled={cloudBusy}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${cloudBusy ? 'animate-spin' : ''}`} />
                  <span>Atualizar Nuvem</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSyncToFirestore()}
                  disabled={cloudBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#009966] hover:bg-[#007f54] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  <span>{cloudBusy ? 'Sincronizando...' : 'Sincronizar Tudo Agora'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                <div className="text-[10px] font-semibold uppercase text-slate-500">Projeto GCP</div>
                <div className="font-mono font-semibold text-slate-900 mt-1 truncate">
                  {cloudStatus.projectId}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                <div className="text-[10px] font-semibold uppercase text-slate-500">
                  Banco Firestore
                </div>
                <div className="font-mono font-semibold text-slate-900 mt-1 truncate">
                  {cloudStatus.databaseId}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                <div className="text-[10px] font-semibold uppercase text-slate-500">
                  Sessão Firebase Auth
                </div>
                <div className="font-semibold mt-1 flex items-center gap-1.5">
                  {cloudStatus.authenticatedAsAdmin ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700 truncate">{cloudStatus.adminEmail}</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                      <span className="text-amber-700">
                        Entre com Google Super Admin no topo para gravar
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Persisted Snapshots */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600 flex items-center gap-1.5">
                <Globe2 className="w-3.5 h-3.5 text-[#009966]" />
                <span>Snapshots em /adminControlSnapshots ({cloudStatus.snapshots.length})</span>
              </h4>
              {cloudStatus.snapshots.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-500">
                  Nenhum snapshot gravado ainda na nuvem. Clique em{' '}
                  <strong>Sincronizar Tudo Agora</strong> para persistir o estado atual.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {cloudStatus.snapshots.map((snap) => (
                    <div
                      key={snap.id}
                      className="rounded-xl border border-slate-200/80 p-3.5 bg-slate-50/40 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold font-mono text-slate-900">{snap.id}</span>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-semibold uppercase">
                          {snap.status} · v{snap.version}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700">{snap.label}</p>
                      <div className="text-[11px] text-slate-500 flex items-center justify-between">
                        <span>{snap.updatedByEmail}</span>
                        <span>{formatDateTimeBR(snap.updatedAtIso)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Persisted Blueprints */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-[#009966]" />
                <span>Automações em /automationBlueprints ({cloudStatus.blueprints.length})</span>
              </h4>
              {cloudStatus.blueprints.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-500">
                  Catálogo ainda não sincronizado com o Firestore.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden">
                  {cloudStatus.blueprints.map((bp) => (
                    <div
                      key={bp.id}
                      className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs bg-white"
                    >
                      <div>
                        <span className="font-semibold text-slate-900">{bp.name}</span>
                        <span className="ml-2 text-[11px] font-mono text-slate-500">
                          {bp.webhookHost}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500">
                        <span>{bp.deployedCount} tenant(s)</span>
                        <span>·</span>
                        <span>{formatDateTimeBR(bp.updatedAtIso)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
