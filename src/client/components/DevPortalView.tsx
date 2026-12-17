import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Blocks,
  Check,
  Code2,
  Copy,
  Download,
  FileCode2,
  KeyRound,
  Layers,
  Play,
  Plug,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import {
  ADDON_EXTENSION_POINT_CATALOG,
  DEV_ADDON_BLUEPRINTS,
  DEV_API_DOMAIN_LABELS,
  DEV_API_ENDPOINTS,
  DEV_CONNECTION_GUIDES,
  DEV_ENV_VARS_REFERENCE,
  DEV_IMPLEMENTATION_STEPS,
  DEV_TOKEN_SCOPE_CATALOG,
  filterDevEndpoints,
  generateAddonScaffold,
  generateApiCodeSnippet,
  normalizeAddonSlug,
  type AddonExtensionPoint,
  type CodeSnippetLanguage,
  type DevAddonBlueprint,
  type DevAddonRecord,
  type DevApiDomain,
  type DevEnvironmentMode,
  type DevPortalStatePayload,
  type DevTokenScope,
} from '../../shared/devPortal';
import {
  createDevAddonApi,
  createDevTokenApi,
  deleteDevAddonApi,
  deleteDevTokenApi,
  executeSafeGetEndpointApi,
  fetchDevPortalStateApi,
  testDevAddonApi,
  updateDevAddonApi,
  updateDevPortalSettingsApi,
} from '../api';

interface DevPortalViewProps {
  tenantId: string;
  companyName: string;
}

type DevTabKey = 'settings' | 'addons' | 'api' | 'connections' | 'implementation';

const ENV_MODE_LABELS: Record<DevEnvironmentMode, string> = {
  sandbox: 'Sandbox (Desenvolvimento)',
  staging: 'Staging (Homologação)',
  production: 'Produção',
};

const METHOD_COLOR_MAP: Record<string, string> = {
  GET: 'text-emerald-700',
  POST: 'text-sky-700',
  PUT: 'text-amber-700',
  PATCH: 'text-violet-700',
  DELETE: 'text-rose-700',
};

const AUTH_LABEL_MAP: Record<string, string> = {
  tenant_session_or_token: 'Sessão do tenant ou Bearer Dev Token',
  super_admin: 'Super Admin (Firebase Auth)',
  hmac_webhook: 'Assinatura HMAC-SHA256',
  mcp_bearer: 'Bearer MCP Token',
  public: 'Público (sem autenticação)',
};

export function DevPortalView({ tenantId, companyName }: DevPortalViewProps) {
  const [tab, setTab] = useState<DevTabKey>('settings');
  const [data, setData] = useState<DevPortalStatePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Settings form state
  const [mode, setMode] = useState<DevEnvironmentMode>('sandbox');
  const [publicBaseUrl, setPublicBaseUrl] = useState('');
  const [webhookSignatureHeader, setWebhookSignatureHeader] = useState('X-ZapSaaS-Signature');
  const [defaultTimeoutMs, setDefaultTimeoutMs] = useState(6000);
  const [maxWebhookRetries, setMaxWebhookRetries] = useState(3);
  const [enableCustomAddons, setEnableCustomAddons] = useState(true);
  const [enableMcpToolInjection, setEnableMcpToolInjection] = useState(true);
  const [enableSandboxSimulation, setEnableSandboxSimulation] = useState(true);
  const [enableVerboseEventPayloads, setEnableVerboseEventPayloads] = useState(false);
  const [strictManifestValidation, setStrictManifestValidation] = useState(true);

  // Token creator state
  const [tokenName, setTokenName] = useState('');
  const [tokenEnv, setTokenEnv] = useState<DevEnvironmentMode>('sandbox');
  const [tokenScopes, setTokenScopes] = useState<DevTokenScope[]>([
    'leads:read',
    'leads:write',
    'mascot:train',
  ]);
  const [createdTokenOnce, setCreatedTokenOnce] = useState<string | null>(null);

  // Add-on creator state
  const [addonName, setAddonName] = useState('');
  const [addonSlug, setAddonSlug] = useState('');
  const [addonVersion, setAddonVersion] = useState('1.0.0');
  const [addonDescription, setAddonDescription] = useState('');
  const [addonExtensionPoint, setAddonExtensionPoint] =
    useState<AddonExtensionPoint>('erp_stock_connector');
  const [addonEndpointUrl, setAddonEndpointUrl] = useState('');
  const [addonEventsText, setAddonEventsText] = useState('catalog.stock_lookup');
  const [addonTimeoutMs, setAddonTimeoutMs] = useState(6000);
  const [addonConfigJson, setAddonConfigJson] = useState('{\n  "region": "BR"\n}');
  const [createdAddonSecretOnce, setCreatedAddonSecretOnce] = useState<{
    addonName: string;
    secret: string;
  } | null>(null);
  const [scaffoldAddon, setScaffoldAddon] = useState<DevAddonRecord | null>(null);
  const [scaffoldTab, setScaffoldTab] = useState<'handler' | 'manifest'>('handler');

  // API Reference state
  const [apiSearch, setApiSearch] = useState('');
  const [apiDomain, setApiDomain] = useState<DevApiDomain | 'all'>('all');
  const [selectedEndpointId, setSelectedEndpointId] = useState<string>(DEV_API_ENDPOINTS[0].id);
  const [snippetLang, setSnippetLang] = useState<CodeSnippetLanguage>('curl');
  const [liveResponse, setLiveResponse] = useState<{
    endpointId: string;
    status: number;
    ok: boolean;
    latencyMs: number;
    bodyText: string;
  } | null>(null);

  const hydrateFromPayload = useCallback((payload: DevPortalStatePayload) => {
    setData(payload);
    setMode(payload.settings.mode);
    setPublicBaseUrl(payload.settings.publicBaseUrl);
    setWebhookSignatureHeader(payload.settings.webhookSignatureHeader);
    setDefaultTimeoutMs(payload.settings.defaultTimeoutMs);
    setMaxWebhookRetries(payload.settings.maxWebhookRetries);
    setEnableCustomAddons(payload.settings.enableCustomAddons);
    setEnableMcpToolInjection(payload.settings.enableMcpToolInjection);
    setEnableSandboxSimulation(payload.settings.enableSandboxSimulation);
    setEnableVerboseEventPayloads(payload.settings.enableVerboseEventPayloads);
    setStrictManifestValidation(payload.settings.strictManifestValidation);
  }, []);

  const loadState = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await fetchDevPortalStateApi();
      hydrateFromPayload(payload);
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Falha ao carregar ambiente dev.',
      });
    } finally {
      setLoading(false);
    }
  }, [hydrateFromPayload]);

  useEffect(() => {
    void loadState();
  }, [loadState, tenantId]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      setNotice({ tone: 'error', text: 'Não foi possível copiar automaticamente. Selecione o código.' });
    }
  };

  const effectiveBaseUrl = useMemo(() => {
    if (publicBaseUrl.trim()) return publicBaseUrl.trim().replace(/\/+$/, '');
    if (typeof window !== 'undefined') return window.location.origin;
    return 'https://app.suaempresa.com.br';
  }, [publicBaseUrl]);

  const filteredEndpoints = useMemo(
    () => filterDevEndpoints(DEV_API_ENDPOINTS, apiSearch, apiDomain),
    [apiSearch, apiDomain],
  );

  const selectedEndpoint = useMemo(() => {
    return (
      filteredEndpoints.find((ep) => ep.id === selectedEndpointId) ||
      filteredEndpoints[0] ||
      DEV_API_ENDPOINTS[0]
    );
  }, [filteredEndpoints, selectedEndpointId]);

  const activeSnippet = useMemo(
    () => generateApiCodeSnippet(selectedEndpoint, snippetLang, effectiveBaseUrl),
    [selectedEndpoint, snippetLang, effectiveBaseUrl],
  );

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setBusyKey('save_settings');
    setNotice(null);
    try {
      const updated = await updateDevPortalSettingsApi({
        mode,
        publicBaseUrl,
        webhookSignatureHeader,
        defaultTimeoutMs,
        maxWebhookRetries,
        enableCustomAddons,
        enableMcpToolInjection,
        enableSandboxSimulation,
        enableVerboseEventPayloads,
        strictManifestValidation,
      });
      hydrateFromPayload(updated);
      setNotice({ tone: 'ok', text: 'Configurações do ambiente de desenvolvimento salvas.' });
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erro ao salvar configurações dev.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleScope = (scope: DevTokenScope) => {
    setTokenScopes((prev) =>
      prev.includes(scope) ? prev.filter((item) => item !== scope) : [...prev, scope],
    );
  };

  const handleCreateToken = async (e: FormEvent) => {
    e.preventDefault();
    setBusyKey('create_token');
    setNotice(null);
    try {
      const res = await createDevTokenApi({
        name: tokenName,
        scopes: tokenScopes,
        environment: tokenEnv,
      });
      hydrateFromPayload(res);
      setCreatedTokenOnce(res.plaintextTokenOnce);
      setTokenName('');
      setNotice({
        tone: 'ok',
        text: `Chave "${res.token.name}" gerada. Copie o token agora — ele não será exibido novamente.`,
      });
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erro ao gerar chave dev.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteToken = async (id: string, name: string) => {
    setBusyKey(`del_tok_${id}`);
    setNotice(null);
    try {
      const res = await deleteDevTokenApi(id);
      hydrateFromPayload(res);
      setNotice({ tone: 'ok', text: `Chave "${name}" revogada com sucesso.` });
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erro ao revogar chave dev.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateAddon = async (e: FormEvent) => {
    e.preventDefault();
    setBusyKey('create_addon');
    setNotice(null);
    try {
      const events = addonEventsText
        .split(/[,\n]+/)
        .map((item) => item.trim())
        .filter(Boolean);
      const res = await createDevAddonApi({
        name: addonName,
        slug: addonSlug || normalizeAddonSlug(addonName),
        version: addonVersion,
        description: addonDescription,
        extensionPoint: addonExtensionPoint,
        endpointUrl: addonEndpointUrl,
        subscribedEvents: events,
        timeoutMs: addonTimeoutMs,
        configSchemaJson: addonConfigJson,
      });
      hydrateFromPayload(res);
      setCreatedAddonSecretOnce({
        addonName: res.addon.name,
        secret: res.signingSecretOnce,
      });
      setAddonName('');
      setAddonSlug('');
      setAddonDescription('');
      setAddonEndpointUrl('');
      setNotice({
        tone: 'ok',
        text: `Add-on "${res.addon.name}" registrado! Guarde o segredo HMAC-SHA256 abaixo.`,
      });
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erro ao registrar Add-on.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleInstallBlueprint = async (bp: DevAddonBlueprint) => {
    setBusyKey(`bp_${bp.id}`);
    setNotice(null);
    try {
      const res = await createDevAddonApi({
        slug: bp.slug,
        name: bp.name,
        version: bp.version,
        description: bp.description,
        extensionPoint: bp.extensionPoint,
        endpointUrl: bp.defaultEndpointUrl,
        subscribedEvents: bp.subscribedEvents,
        timeoutMs: 6000,
        configSchemaJson: bp.configSchemaJson,
      });
      hydrateFromPayload(res);
      setCreatedAddonSecretOnce({
        addonName: res.addon.name,
        secret: res.signingSecretOnce,
      });
      setNotice({
        tone: 'ok',
        text: `Blueprint "${bp.name}" instalado. Atualize a URL do endpoint e abra o scaffold para começar.`,
      });
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Não foi possível instalar o blueprint.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleAddon = async (addon: DevAddonRecord) => {
    setBusyKey(`tog_addon_${addon.id}`);
    setNotice(null);
    try {
      const res = await updateDevAddonApi(addon.id, { enabled: !addon.enabled });
      hydrateFromPayload(res);
      setNotice({
        tone: 'ok',
        text: `Add-on "${addon.name}" ${addon.enabled ? 'pausado' : 'ativado'}.`,
      });
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erro ao atualizar Add-on.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteAddon = async (addon: DevAddonRecord) => {
    setBusyKey(`del_addon_${addon.id}`);
    setNotice(null);
    try {
      const res = await deleteDevAddonApi(addon.id);
      hydrateFromPayload(res);
      if (scaffoldAddon?.id === addon.id) setScaffoldAddon(null);
      setNotice({ tone: 'ok', text: `Add-on "${addon.name}" removido.` });
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erro ao remover Add-on.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleTestAddon = async (addon: DevAddonRecord) => {
    setBusyKey(`test_addon_${addon.id}`);
    setNotice(null);
    try {
      const res = await testDevAddonApi(addon.id);
      hydrateFromPayload(res);
      setNotice({
        tone: res.result.ok ? 'ok' : 'error',
        text: `${addon.name}: ${res.result.message}`,
      });
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Falha ao testar Add-on.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleRunSafeGet = async () => {
    if (!selectedEndpoint.safeLiveTest) return;
    setBusyKey(`live_${selectedEndpoint.id}`);
    try {
      const result = await executeSafeGetEndpointApi(selectedEndpoint.path);
      setLiveResponse({
        endpointId: selectedEndpoint.id,
        status: result.status,
        ok: result.ok,
        latencyMs: result.latencyMs,
        bodyText: JSON.stringify(result.body, null, 2).slice(0, 6000),
      });
    } catch (err) {
      setLiveResponse({
        endpointId: selectedEndpoint.id,
        status: 0,
        ok: false,
        latencyMs: 0,
        bodyText: err instanceof Error ? err.message : 'Falha ao executar chamada.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const scaffoldData = useMemo(() => {
    if (!scaffoldAddon) return null;
    return generateAddonScaffold(scaffoldAddon, webhookSignatureHeader);
  }, [scaffoldAddon, webhookSignatureHeader]);

  const extPointMeta = ADDON_EXTENSION_POINT_CATALOG[addonExtensionPoint];

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="h-32 rounded-xl border border-slate-200 bg-white animate-pulse" />
        <div className="h-80 rounded-xl border border-slate-200 bg-white animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      {/* Header Banner */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 min-w-0">
            <div className="text-xs font-medium text-slate-500">
              <span>{companyName}</span>
              <span aria-hidden="true"> · </span>
              <span>Portal de Engenharia, Conexões & Add-ons</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 text-balance">
              Ambiente Dev, Documentação da API & SDK de Add-ons
            </h1>
            <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
              Configure o ambiente de desenvolvimento, emita chaves com escopo restrito, registre e
              teste Add-ons assinados com HMAC-SHA256 e consulte a documentação oficial de rotas,
              conexões MCP e arquitetura para novas implementações.
            </p>
            {data && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs text-slate-600 tabular-nums">
                <span>
                  Ambiente:{' '}
                  <strong className="text-slate-900 font-semibold">
                    {ENV_MODE_LABELS[data.settings.mode]}
                  </strong>
                </span>
                <span>
                  <strong className="text-slate-900 font-mono">{DEV_API_ENDPOINTS.length}</strong>{' '}
                  rotas documentadas
                </span>
                <span>
                  <strong className="text-slate-900 font-mono">{data.addons.length}</strong>{' '}
                  add-ons registrados
                </span>
                <span>
                  <strong className="text-slate-900 font-mono">{data.tokens.length}</strong>{' '}
                  chaves dev ativas
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a
              href="/api/dev-portal/openapi.json"
              download="zapsaaspro-openapi-3.1.json"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-slate-500" />
              <span>Baixar OpenAPI 3.1</span>
            </a>
            <button
              type="button"
              onClick={() => setTab('addons')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Blocks className="w-4 h-4" />
              <span>Registrar Add-on</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Seções do ambiente dev"
          className="flex flex-wrap items-center gap-1.5 mt-6 pt-4 border-t border-slate-100"
        >
          {(
            [
              { key: 'settings', label: 'Configurações Dev & Chaves', icon: Settings2 },
              { key: 'addons', label: 'Add-ons & Extensões', icon: Blocks },
              { key: 'api', label: 'Documentação da API', icon: Code2 },
              { key: 'connections', label: 'Conexões & Protocolos', icon: Plug },
              { key: 'implementation', label: 'Guia de Implementação', icon: Layers },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.key)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {notice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-medium ${
            notice.tone === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Fechar aviso"
            className="p-1 rounded hover:bg-black/5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 1: CONFIGURAÇÕES DEV & CHAVES                                 */}
      {/* ================================================================= */}
      {tab === 'settings' && data && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left: Environment & Feature Flags */}
          <form
            onSubmit={handleSaveSettings}
            className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
          >
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Configurações do Ambiente de Desenvolvimento
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Controle modo de operação, política de timeouts/retentativas, assinatura HMAC e
                feature flags técnicas do workspace.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Modo do Ambiente
                </label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as DevEnvironmentMode)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900"
                >
                  <option value="sandbox">Sandbox (Desenvolvimento)</option>
                  <option value="staging">Staging (Homologação)</option>
                  <option value="production">Produção</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Header de Assinatura HMAC
                </label>
                <input
                  type="text"
                  value={webhookSignatureHeader}
                  onChange={(e) => setWebhookSignatureHeader(e.target.value)}
                  placeholder="X-ZapSaaS-Signature"
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 text-slate-900"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  URL Base Pública (usada em exemplos OpenAPI, webhooks e SDK)
                </label>
                <input
                  type="url"
                  value={publicBaseUrl}
                  onChange={(e) => setPublicBaseUrl(e.target.value)}
                  placeholder="https://app.suaempresa.com.br"
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Timeout Padrão para Add-ons (ms)
                </label>
                <input
                  type="number"
                  min={1000}
                  max={20000}
                  step={500}
                  value={defaultTimeoutMs}
                  onChange={(e) => setDefaultTimeoutMs(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-300 text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Máximo de Retentativas de Webhook
                </label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={maxWebhookRetries}
                  onChange={(e) => setMaxWebhookRetries(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-300 text-slate-900"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-900">
                Feature Flags de Engenharia
              </h3>
              {(
                [
                  {
                    checked: enableCustomAddons,
                    set: setEnableCustomAddons,
                    title: 'Habilitar Add-ons e Extensões Customizadas',
                    desc: 'Permite registrar e disparar hooks HTTPS externos assinados com HMAC.',
                  },
                  {
                    checked: enableMcpToolInjection,
                    set: setEnableMcpToolInjection,
                    title: 'Injeção de Tools no Servidor MCP (/api/mcp/rpc)',
                    desc: 'Expõe ferramentas de add-ons compatíveis com JSON-RPC 2.0.',
                  },
                  {
                    checked: enableSandboxSimulation,
                    set: setEnableSandboxSimulation,
                    title: 'Simulações Sandbox (PIX, Webhooks e Arena)',
                    desc: 'Mantém endpoints de teste e simulação liberados para homologação.',
                  },
                  {
                    checked: enableVerboseEventPayloads,
                    set: setEnableVerboseEventPayloads,
                    title: 'Payloads Detalhados de Eventos',
                    desc: 'Inclui metadados extras do lead e contexto da conversa nos eventos enviados.',
                  },
                  {
                    checked: strictManifestValidation,
                    set: setStrictManifestValidation,
                    title: 'Validação Estrita de Manifest & HTTPS Público',
                    desc: 'Bloqueia HTTP sem TLS, endereços privados e JSON de configuração inválido.',
                  },
                ] as const
              ).map((flag) => (
                <label
                  key={flag.title}
                  className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={flag.checked}
                    onChange={(e) => flag.set(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#009966]"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900">{flag.title}</div>
                    <div className="text-[11px] text-slate-600">{flag.desc}</div>
                  </div>
                </label>
              ))}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={busyKey === 'save_settings'}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                {busyKey === 'save_settings' ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                <span>Salvar Configurações Dev</span>
              </button>
            </div>
          </form>

          {/* Right: Runtime Diagnostics + Scoped Dev Keys */}
          <div className="xl:col-span-5 space-y-6">
            {/* Safe Runtime Diagnostics */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Diagnóstico do Runtime
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Metadados técnicos seguros (nenhum segredo é exposto).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadState()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Atualizar</span>
                </button>
              </div>

              <dl className="grid grid-cols-2 gap-3 text-xs pt-1 tabular-nums">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                  <dt className="text-[11px] text-slate-500">Runtime Node</dt>
                  <dd className="font-mono font-semibold text-slate-900 mt-0.5">
                    {data.diagnostics.nodeVersion}
                  </dd>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                  <dt className="text-[11px] text-slate-500">Slug do Tenant</dt>
                  <dd className="font-mono font-semibold text-slate-900 mt-0.5 truncate">
                    {data.diagnostics.activeTenantSlug}
                  </dd>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                  <dt className="text-[11px] text-slate-500">Endpoint MCP</dt>
                  <dd className="font-mono font-semibold text-slate-900 mt-0.5">
                    {data.diagnostics.mcpEndpointPath}
                  </dd>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                  <dt className="text-[11px] text-slate-500">Contrato OpenAPI</dt>
                  <dd className="font-mono font-semibold text-slate-900 mt-0.5">
                    v3.1.0
                  </dd>
                </div>
              </dl>

              <div className="pt-2 border-t border-slate-100 divide-y divide-slate-100 text-xs">
                {(
                  [
                    ['Chave Gemini no servidor', data.diagnostics.integrationsConfigured.geminiApiKey],
                    ['Configuração Firebase Web', data.diagnostics.integrationsConfigured.firebaseWebConfig],
                    ['Sessão WhatsApp conectada', data.diagnostics.integrationsConfigured.whatsappConnected],
                    ['Servidor MCP habilitado', data.diagnostics.integrationsConfigured.mcpEnabled],
                    ['API de Estoque Externo', data.diagnostics.integrationsConfigured.externalStockConfigured],
                    ['Webhook PIX ativo', data.diagnostics.integrationsConfigured.pixWebhookConfigured],
                  ] as const
                ).map(([label, ready]) => (
                  <div key={label} className="flex items-center justify-between py-2">
                    <span className="text-slate-700">{label}</span>
                    <span
                      className={
                        ready ? 'font-semibold text-emerald-700' : 'font-medium text-slate-500'
                      }
                    >
                      {ready ? 'Configurado' : 'Pendente'}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Scoped Dev API Keys */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Chaves de API para Desenvolvimento
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Emita chaves com escopo mínimo necessário. Armazenadas apenas em hash SHA-256 no
                  servidor.
                </p>
              </div>

              {createdTokenOnce && (
                <div className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-900">
                      Token gerado — copie agora (exibição única)
                    </span>
                    <button
                      type="button"
                      onClick={() => setCreatedTokenOnce(null)}
                      aria-label="Fechar token"
                      className="text-emerald-800 hover:text-emerald-950 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 px-2.5 py-1.5 rounded bg-white border border-emerald-200 text-[11px] font-mono text-slate-900 break-all">
                      {createdTokenOnce}
                    </code>
                    <button
                      type="button"
                      onClick={() => void copyText('new_token', createdTokenOnce)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {copiedKey === 'new_token' ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedKey === 'new_token' ? 'Copiado' : 'Copiar'}</span>
                    </button>
                  </div>
                </div>
              )}

              <form onSubmit={handleCreateToken} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    required
                    value={tokenName}
                    onChange={(e) => setTokenName(e.target.value)}
                    placeholder="Nome (ex.: Integração ERP)"
                    aria-label="Nome da chave dev"
                    className="sm:col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-300 text-slate-900"
                  />
                  <select
                    value={tokenEnv}
                    onChange={(e) => setTokenEnv(e.target.value as DevEnvironmentMode)}
                    aria-label="Ambiente da chave dev"
                    className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900"
                  >
                    <option value="sandbox">Sandbox</option>
                    <option value="staging">Staging</option>
                    <option value="production">Produção</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-700">Escopos permitidos</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {DEV_TOKEN_SCOPE_CATALOG.map((item) => (
                      <label
                        key={item.scope}
                        className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer text-[11px]"
                      >
                        <input
                          type="checkbox"
                          checked={tokenScopes.includes(item.scope)}
                          onChange={() => handleToggleScope(item.scope)}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-[#009966]"
                        />
                        <span className="font-mono text-slate-800 truncate">{item.scope}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busyKey === 'create_token'}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Gerar Chave Dev</span>
                </button>
              </form>

              <div className="pt-3 border-t border-slate-100 space-y-2">
                {data.tokens.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Nenhuma chave dev emitida ainda. Gere uma chave acima para autenticar scripts e
                    integrações externas.
                  </p>
                ) : (
                  data.tokens.map((tok) => (
                    <div
                      key={tok.id}
                      className="flex items-center justify-between gap-3 py-2.5 px-3 rounded-lg border border-slate-200"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {tok.name}
                        </div>
                        <div className="text-[11px] font-mono text-slate-600">
                          {tok.prefix} · {tok.environment}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          Escopos: {tok.scopes.join(', ')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteToken(tok.id, tok.name)}
                        disabled={busyKey === `del_tok_${tok.id}`}
                        aria-label={`Revogar chave ${tok.name}`}
                        className="p-2 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: ADD-ONS & EXTENSÕES                                        */}
      {/* ================================================================= */}
      {tab === 'addons' && data && (
        <div className="space-y-6">
          {createdAddonSecretOnce && (
            <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-900">
                  Segredo HMAC-SHA256 de "{createdAddonSecretOnce.addonName}" (salve no .env do seu
                  servidor — exibição única)
                </span>
                <button
                  type="button"
                  onClick={() => setCreatedAddonSecretOnce(null)}
                  aria-label="Fechar segredo"
                  className="text-emerald-800 hover:text-emerald-950 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 px-3 py-2 rounded-lg bg-white border border-emerald-200 text-xs font-mono text-slate-900 break-all">
                  {createdAddonSecretOnce.secret}
                </code>
                <button
                  type="button"
                  onClick={() => void copyText('addon_sec', createdAddonSecretOnce.secret)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  {copiedKey === 'addon_sec' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === 'addon_sec' ? 'Copiado' : 'Copiar Segredo'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Installed Add-ons Registry */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Add-ons Instalados no Workspace
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Extensões HTTPS registradas para este tenant. Cada disparo inclui assinatura
                  HMAC-SHA256 e proteção contra endereços internos.
                </p>
              </div>
              <span className="text-xs text-slate-600 tabular-nums">
                <strong className="font-mono text-slate-900">{data.addons.length}</strong> / 30
                instalados
              </span>
            </div>

            {data.addons.length === 0 ? (
              <div className="p-6 rounded-lg border border-dashed border-slate-300 text-center space-y-1.5">
                <p className="text-sm font-semibold text-slate-800">
                  Nenhum Add-on registrado neste workspace
                </p>
                <p className="text-xs text-slate-600">
                  Instale um dos blueprints prontos abaixo em 1 clique ou cadastre seu próprio
                  endpoint HTTPS customizado.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {data.addons.map((addon) => {
                  const extMeta = ADDON_EXTENSION_POINT_CATALOG[addon.extensionPoint];
                  return (
                    <div
                      key={addon.id}
                      className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="text-sm font-bold text-slate-900">{addon.name}</span>
                          <span className="text-xs font-mono text-slate-500">
                            {addon.slug} · v{addon.version}
                          </span>
                          <span
                            className={`text-xs font-semibold ${
                              addon.enabled ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                          >
                            {addon.enabled ? 'Ativo' : 'Pausado'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">{addon.description}</p>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 font-mono">
                          <span>Hook: {extMeta.shortLabel}</span>
                          <span className="truncate max-w-md">{addon.endpointUrl}</span>
                          <span>Timeout: {addon.timeoutMs}ms</span>
                          <span>HMAC: {addon.signingSecretMasked}</span>
                        </div>
                        {addon.lastTest && (
                          <div
                            className={`text-[11px] pt-1 font-medium tabular-nums ${
                              addon.lastTest.ok ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            Último ping: {addon.lastTest.message}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setScaffoldAddon(addon);
                            setScaffoldTab('handler');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer whitespace-nowrap"
                        >
                          <FileCode2 className="w-3.5 h-3.5 text-slate-500" />
                          <span>Código & Manifest</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleTestAddon(addon)}
                          disabled={busyKey === `test_addon_${addon.id}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5 text-emerald-600" />
                          <span>
                            {busyKey === `test_addon_${addon.id}` ? 'Testando...' : 'Testar Ping'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleAddon(addon)}
                          disabled={busyKey === `tog_addon_${addon.id}`}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                        >
                          {addon.enabled ? 'Pausar' : 'Ativar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteAddon(addon)}
                          disabled={busyKey === `del_addon_${addon.id}`}
                          aria-label={`Remover Add-on ${addon.name}`}
                          className="p-2 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Inline Code & Manifest Scaffold Drawer */}
            {scaffoldAddon && scaffoldData && (
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Scaffold Pronto — {scaffoldAddon.name}
                    </h3>
                    <p className="text-xs text-slate-600">
                      Copie o servidor Express com validação HMAC-SHA256 ou o manifest JSON oficial.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="inline-flex p-1 rounded-lg bg-slate-100">
                      <button
                        type="button"
                        onClick={() => setScaffoldTab('handler')}
                        className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                          scaffoldTab === 'handler'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        server-addon.ts
                      </button>
                      <button
                        type="button"
                        onClick={() => setScaffoldTab('manifest')}
                        className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                          scaffoldTab === 'manifest'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        addon.manifest.json
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void copyText(
                          'scaffold_code',
                          scaffoldTab === 'handler'
                            ? scaffoldData.handlerCode
                            : scaffoldData.manifestJson,
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {copiedKey === 'scaffold_code' ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedKey === 'scaffold_code' ? 'Copiado' : 'Copiar Código'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setScaffoldAddon(null)}
                      aria-label="Fechar scaffold"
                      className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                  <code>
                    {scaffoldTab === 'handler'
                      ? scaffoldData.handlerCode
                      : scaffoldData.manifestJson}
                  </code>
                </pre>
              </div>
            )}
          </section>

          {/* 2-Column: Register Custom Add-on + Starter Blueprints */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <form
              onSubmit={handleCreateAddon}
              className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Registrar Novo Add-on Customizado
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Conecte seu próprio microsserviço, função serverless ou automação n8n via HTTPS.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nome do Add-on
                  </label>
                  <input
                    type="text"
                    required
                    value={addonName}
                    onChange={(e) => {
                      setAddonName(e.target.value);
                      if (!addonSlug) setAddonSlug(normalizeAddonSlug(e.target.value));
                    }}
                    placeholder="Ex.: Integração Estoque Bling"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Slug único
                  </label>
                  <input
                    type="text"
                    required
                    value={addonSlug}
                    onChange={(e) => setAddonSlug(e.target.value)}
                    placeholder="integracao-estoque-bling"
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ponto de Extensão
                  </label>
                  <select
                    value={addonExtensionPoint}
                    onChange={(e) => setAddonExtensionPoint(e.target.value as AddonExtensionPoint)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900"
                  >
                    {(Object.keys(ADDON_EXTENSION_POINT_CATALOG) as AddonExtensionPoint[]).map(
                      (key) => (
                        <option key={key} value={key}>
                          {ADDON_EXTENSION_POINT_CATALOG[key].label}
                        </option>
                      ),
                    )}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Versão
                    </label>
                    <input
                      type="text"
                      value={addonVersion}
                      onChange={(e) => setAddonVersion(e.target.value)}
                      placeholder="1.0.0"
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Timeout (ms)
                    </label>
                    <input
                      type="number"
                      min={1000}
                      max={15000}
                      value={addonTimeoutMs}
                      onChange={(e) => setAddonTimeoutMs(Number(e.target.value))}
                      className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-300 text-slate-900"
                    />
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1 text-[11px]">
                <div className="font-semibold text-slate-900">{extPointMeta.label}</div>
                <div className="text-slate-600">{extPointMeta.triggerDescription}</div>
                <div className="font-mono text-slate-700 break-all">
                  Contrato de retorno: {extPointMeta.responseContract}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Endpoint HTTPS do Add-on
                </label>
                <input
                  type="url"
                  required
                  value={addonEndpointUrl}
                  onChange={(e) => setAddonEndpointUrl(e.target.value)}
                  placeholder="https://api.suaempresa.com.br/addons/meu-hook"
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Descrição técnica
                </label>
                <input
                  type="text"
                  required
                  value={addonDescription}
                  onChange={(e) => setAddonDescription(e.target.value)}
                  placeholder="Ex.: Consulta saldo de estoque e prazo de entrega por SKU."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Eventos assinados (separados por vírgula)
                </label>
                <input
                  type="text"
                  value={addonEventsText}
                  onChange={(e) => setAddonEventsText(e.target.value)}
                  placeholder="lead.created, invoice.paid, catalog.stock_lookup"
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Configuração JSON (passada no manifest)
                </label>
                <textarea
                  rows={3}
                  value={addonConfigJson}
                  onChange={(e) => setAddonConfigJson(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 text-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={busyKey === 'create_addon'}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Registrar Add-on & Gerar Segredo HMAC</span>
              </button>
            </form>

            {/* Starter Blueprints Catalog */}
            <section className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Blueprints Prontos de Add-ons (1 Clique)
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Modelos oficiais com manifest, eventos e scaffold TypeScript prontos para
                  integrar ERPs, CRMs, n8n e novas tools MCP.
                </p>
              </div>

              <div className="space-y-3">
                {DEV_ADDON_BLUEPRINTS.map((bp) => {
                  const alreadyInstalled = data.addons.some((a) => a.slug === bp.slug);
                  return (
                    <div
                      key={bp.id}
                      className="p-4 rounded-lg border border-slate-200 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-500">
                            {bp.category} · {ADDON_EXTENSION_POINT_CATALOG[bp.extensionPoint].shortLabel}
                          </div>
                          <h3 className="text-sm font-bold text-slate-900">{bp.name}</h3>
                        </div>
                        <button
                          type="button"
                          disabled={alreadyInstalled || busyKey === `bp_${bp.id}`}
                          onClick={() => void handleInstallBlueprint(bp)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                            alreadyInstalled
                              ? 'bg-slate-100 text-slate-500 cursor-default'
                              : 'bg-slate-900 hover:bg-slate-800 text-white'
                          }`}
                        >
                          {alreadyInstalled
                            ? 'Instalado'
                            : busyKey === `bp_${bp.id}`
                              ? 'Instalando...'
                              : 'Instalar Blueprint'}
                        </button>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{bp.description}</p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                        {bp.highlights.map((h) => (
                          <span key={h}>{h}</span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: DOCUMENTAÇÃO DA API & PLAYGROUND                           */}
      {/* ================================================================= */}
      {tab === 'api' && (
        <div className="space-y-4">
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col gap-3">
              <div className="relative w-full max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={apiSearch}
                  onChange={(e) => setApiSearch(e.target.value)}
                  placeholder="Filtrar rotas (ex.: mascot, pix, mcp, addons, leads...)"
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 text-slate-900"
                />
              </div>

              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
                <button
                  type="button"
                  onClick={() => setApiDomain('all')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    apiDomain === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Todas ({DEV_API_ENDPOINTS.length})
                </button>
                {(Object.keys(DEV_API_DOMAIN_LABELS) as DevApiDomain[]).map((dom) => (
                  <button
                    key={dom}
                    type="button"
                    onClick={() => setApiDomain(dom)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      apiDomain === dom ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {DEV_API_DOMAIN_LABELS[dom]}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2">
              {/* Endpoint selector list */}
              <div className="lg:col-span-5 border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-[620px] overflow-y-auto">
                {filteredEndpoints.length === 0 ? (
                  <div className="p-6 text-xs text-slate-500 text-center">
                    Nenhuma rota encontrada para "{apiSearch}".
                  </div>
                ) : (
                  filteredEndpoints.map((ep) => {
                    const active = selectedEndpoint.id === ep.id;
                    return (
                      <button
                        key={ep.id}
                        type="button"
                        onClick={() => setSelectedEndpointId(ep.id)}
                        className={`w-full text-left p-3.5 transition-colors cursor-pointer space-y-1 ${
                          active ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <div className="flex items-center gap-2 font-mono text-xs">
                          <span className={`font-bold ${METHOD_COLOR_MAP[ep.method] || 'text-slate-700'}`}>
                            {ep.method}
                          </span>
                          <span className="text-slate-900 font-semibold truncate">{ep.path}</span>
                        </div>
                        <div className="text-xs font-medium text-slate-700">{ep.title}</div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Endpoint detail + Snippet + Live Safe GET Test */}
              <div className="lg:col-span-7 border border-slate-200 rounded-lg p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 font-mono text-sm">
                      <span
                        className={`font-bold ${METHOD_COLOR_MAP[selectedEndpoint.method] || 'text-slate-700'}`}
                      >
                        {selectedEndpoint.method}
                      </span>
                      <span className="font-bold text-slate-900 break-all">
                        {selectedEndpoint.path}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900">
                      {selectedEndpoint.title}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {selectedEndpoint.summary}
                    </p>
                  </div>

                  {selectedEndpoint.safeLiveTest && (
                    <button
                      type="button"
                      onClick={() => void handleRunSafeGet()}
                      disabled={busyKey === `live_${selectedEndpoint.id}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>
                        {busyKey === `live_${selectedEndpoint.id}`
                          ? 'Executando...'
                          : 'Testar GET ao vivo'}
                      </span>
                    </button>
                  )}
                </div>

                <div className="text-xs text-slate-600 pt-2 border-t border-slate-100">
                  Autenticação:{' '}
                  <strong className="text-slate-900">
                    {AUTH_LABEL_MAP[selectedEndpoint.auth] || selectedEndpoint.auth}
                  </strong>
                  {selectedEndpoint.notes && (
                    <p className="text-xs text-slate-600 mt-1">{selectedEndpoint.notes}</p>
                  )}
                </div>

                {/* Multi-language code snippet */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex p-1 bg-slate-100 rounded-lg">
                      {(
                        [
                          { id: 'curl', label: 'cURL' },
                          { id: 'typescript', label: 'TypeScript' },
                          { id: 'python', label: 'Python' },
                        ] as const
                      ).map((lang) => (
                        <button
                          key={lang.id}
                          type="button"
                          onClick={() => setSnippetLang(lang.id)}
                          className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                            snippetLang === lang.id
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          {lang.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyText('api_snippet', activeSnippet)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      {copiedKey === 'api_snippet' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedKey === 'api_snippet' ? 'Copiado' : 'Copiar Exemplo'}</span>
                    </button>
                  </div>
                  <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                    <code>{activeSnippet}</code>
                  </pre>
                </div>

                {/* Live GET response output */}
                {liveResponse && liveResponse.endpointId === selectedEndpoint.id && (
                  <div className="space-y-1.5 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="font-semibold text-slate-900">Resposta ao vivo</span>
                      <span
                        className={`font-mono font-semibold ${
                          liveResponse.ok ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        HTTP {liveResponse.status} · {liveResponse.latencyMs}ms
                      </span>
                    </div>
                    <pre className="p-3.5 rounded-lg bg-slate-950 text-emerald-200 text-[11px] font-mono overflow-x-auto max-h-64">
                      <code>{liveResponse.bodyText}</code>
                    </pre>
                  </div>
                )}

                {/* Expected JSON Response Example */}
                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <div className="text-xs font-semibold text-slate-900">
                    Exemplo de Retorno JSON
                  </div>
                  <pre className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-800 text-[11px] font-mono overflow-x-auto">
                    <code>{JSON.stringify(selectedEndpoint.responseExample, null, 2)}</code>
                  </pre>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: CONEXÕES & PROTOCOLOS                                      */}
      {/* ================================================================= */}
      {tab === 'connections' && (
        <div className="space-y-5">
          {DEV_CONNECTION_GUIDES.map((guide) => (
            <section
              key={guide.id}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-slate-900">{guide.title}</h2>
                  <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">
                    {guide.summary}
                  </p>
                </div>
                <div className="text-xs text-slate-600 font-mono shrink-0">
                  <div>{guide.endpoint}</div>
                  <div className="text-[11px] text-slate-500">{guide.authScheme}</div>
                </div>
              </div>

              <ol className="space-y-1.5 text-xs text-slate-700 list-decimal list-inside">
                {guide.steps.map((step) => (
                  <li key={step} className="leading-relaxed">
                    {step}
                  </li>
                ))}
              </ol>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">{guide.snippetTitle}</span>
                  <button
                    type="button"
                    onClick={() => void copyText(guide.id, guide.snippetCode)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                  >
                    {copiedKey === guide.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === guide.id ? 'Copiado' : 'Copiar'}</span>
                  </button>
                </div>
                <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                  <code>{guide.snippetCode}</code>
                </pre>
              </div>
            </section>
          ))}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 5: GUIA DE IMPLEMENTAÇÃO & ARQUITETURA                        */}
      {/* ================================================================= */}
      {tab === 'implementation' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Padrão Oficial para Novas Implementações no Sistema
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Siga este roteiro em 5 passos para criar novos módulos, integrações, canais ou
                  telas mantendo isolamento multi-tenant, testes automatizados e tipagem estrita.
                </p>
              </div>
              <BookOpen className="w-5 h-5 text-slate-400 shrink-0" />
            </div>

            <div className="space-y-5">
              {DEV_IMPLEMENTATION_STEPS.map((step) => (
                <div
                  key={step.number}
                  className="pt-4 border-t border-slate-100 first:pt-0 first:border-t-0 space-y-2.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <h3 className="text-sm font-bold text-slate-900">
                      {step.number}. {step.title}
                    </h3>
                    <span className="text-xs font-mono text-slate-500">{step.targetPath}</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{step.summary}</p>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => void copyText(`impl_${step.number}`, step.codeExample)}
                      className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer"
                    >
                      {copiedKey === `impl_${step.number}` ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedKey === `impl_${step.number}` ? 'Copiado' : 'Copiar'}</span>
                    </button>
                    <pre className="p-4 pr-24 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                      <code>{step.codeExample}</code>
                    </pre>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Environment Variables Reference Table */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Referência de Variáveis de Ambiente (.env)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Segredos privados permanecem sempre no servidor (process.env) e nunca devem usar
                prefixo VITE_.
              </p>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2.5 px-3 font-semibold">Variável</th>
                    <th className="py-2.5 px-3 font-semibold">Escopo</th>
                    <th className="py-2.5 px-3 font-semibold">Finalidade</th>
                    <th className="py-2.5 px-3 font-semibold">Exemplo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {DEV_ENV_VARS_REFERENCE.map((env) => (
                    <tr key={env.key} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {env.key}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        {env.scope === 'server' ? 'Servidor (privado)' : 'Cliente (público)'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{env.description}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-500 whitespace-nowrap">
                        {env.example}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
