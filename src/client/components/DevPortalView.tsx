import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Blocks,
  BookOpen,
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
  RotateCw,
  Search,
  Settings2,
  Store,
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
  computeDevPortalSummary,
  exportDevAddonsToCsv,
  exportDevEndpointsToCsv,
  exportDevEnvVarsToCsv,
  exportDevTokensToCsv,
  filterDevAddons,
  filterDevEndpoints,
  filterDevTokens,
  generateAddonScaffold,
  generateApiCodeSnippet,
  normalizeAddonSlug,
  type AddonExtensionPoint,
  type BulkDevAddonAction,
  type CodeSnippetLanguage,
  type DevAddonBlueprint,
  type DevAddonRecord,
  type DevAddonStatusFilter,
  type DevApiDomain,
  type DevApiTokenSummary,
  type DevEnvironmentMode,
  type DevPortalStatePayload,
  type DevTokenEnvFilter,
  type DevTokenScope,
} from '../../shared/devPortal';
import { downloadCsvFile } from '../../shared/integrationsHardening';
import {
  bulkDeleteDevTokensApi,
  bulkMutateDevAddonsApi,
  createDevAddonApi,
  createDevTokenApi,
  deleteDevAddonApi,
  deleteDevTokenApi,
  executeSafeGetEndpointApi,
  fetchDevPortalStateApi,
  rotateDevAddonSecretApi,
  testDevAddonApi,
  updateDevAddonApi,
  updateDevPortalSettingsApi,
} from '../api';
import { safeCopyToClipboard } from '../utils/clipboard';

interface DevPortalViewProps {
  tenantId: string;
  companyName: string;
  onOpenMarketplace?: () => void;
}

type DevTabKey = 'settings' | 'addons' | 'api' | 'connections' | 'implementation';

type PendingConfirm =
  | { kind: 'revoke_token'; token: DevApiTokenSummary }
  | { kind: 'bulk_revoke_tokens'; ids: string[] }
  | { kind: 'delete_addon'; addon: DevAddonRecord }
  | { kind: 'rotate_addon_secret'; addon: DevAddonRecord }
  | { kind: 'bulk_addons'; action: BulkDevAddonAction; ids: string[] };

const ENV_MODE_LABELS: Record<DevEnvironmentMode, string> = {
  sandbox: 'Sandbox (Desenvolvimento)',
  staging: 'Staging (Homologação)',
  production: 'Produção',
};

const METHOD_COLOR_MAP: Record<string, string> = {
  GET: 'text-emerald-700 dark:text-emerald-400',
  POST: 'text-sky-700 dark:text-sky-400',
  PUT: 'text-amber-700 dark:text-amber-400',
  PATCH: 'text-violet-700 dark:text-violet-400',
  DELETE: 'text-rose-700 dark:text-rose-400',
};

const AUTH_LABEL_MAP: Record<string, string> = {
  tenant_session_or_token: 'Sessão do tenant ou Bearer Dev Token',
  super_admin: 'Super Admin (Firebase Auth)',
  hmac_webhook: 'Assinatura HMAC-SHA256',
  mcp_bearer: 'Bearer MCP Token',
  public: 'Público (sem autenticação)',
};

const TOKEN_ENV_FILTERS: Array<{ id: DevTokenEnvFilter; label: string }> = [
  { id: 'all', label: 'Todos' },
  { id: 'sandbox', label: 'Sandbox' },
  { id: 'staging', label: 'Staging' },
  { id: 'production', label: 'Produção' },
];

const ADDON_STATUS_FILTERS: Array<{ id: DevAddonStatusFilter; label: string }> = [
  { id: 'all', label: 'Todos' },
  { id: 'active', label: 'Ativos' },
  { id: 'paused', label: 'Pausados' },
  { id: 'failing', label: 'Com falha' },
];

const INPUT_CLASS =
  'w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/30';

export function DevPortalView({ tenantId, companyName, onOpenMarketplace }: DevPortalViewProps) {
  const [tab, setTab] = useState<DevTabKey>('settings');
  const [data, setData] = useState<DevPortalStatePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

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

  // Token creator & filter state
  const [tokenName, setTokenName] = useState('');
  const [tokenEnv, setTokenEnv] = useState<DevEnvironmentMode>('sandbox');
  const [tokenScopes, setTokenScopes] = useState<DevTokenScope[]>([
    'leads:read',
    'leads:write',
    'mascot:train',
  ]);
  const [createdTokenOnce, setCreatedTokenOnce] = useState<string | null>(null);
  const [tokenSearch, setTokenSearch] = useState('');
  const [tokenEnvFilter, setTokenEnvFilter] = useState<DevTokenEnvFilter>('all');
  const [selectedTokenIds, setSelectedTokenIds] = useState<string[]>([]);

  // Add-on creator & filter state
  const [addonName, setAddonName] = useState('');
  const [addonSlug, setAddonSlug] = useState('');
  const [addonSlugTouched, setAddonSlugTouched] = useState(false);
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
  const [addonSearch, setAddonSearch] = useState('');
  const [addonStatusFilter, setAddonStatusFilter] = useState<DevAddonStatusFilter>('all');
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);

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
    setLoadError(null);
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
    setLoadError(null);
    try {
      const payload = await fetchDevPortalStateApi();
      hydrateFromPayload(payload);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Falha ao carregar ambiente dev.';
      setLoadError(message);
      setNotice({ tone: 'error', text: message });
    } finally {
      setLoading(false);
    }
  }, [hydrateFromPayload]);

  useEffect(() => {
    void loadState();
  }, [loadState, tenantId]);

  useEffect(() => {
    if (!data) return;
    const validTok = new Set(data.tokens.map((t) => t.id));
    setSelectedTokenIds((prev) => prev.filter((id) => validTok.has(id)));
    const validAddon = new Set(data.addons.map((a) => a.id));
    setSelectedAddonIds((prev) => prev.filter((id) => validAddon.has(id)));
  }, [data]);

  const copyText = async (key: string, text: string) => {
    const ok = await safeCopyToClipboard(text);
    if (!ok) {
      setNotice({
        tone: 'error',
        text: 'Não foi possível copiar automaticamente. Selecione o código e use Ctrl+C.',
      });
      return;
    }
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
  };

  const summary = useMemo(
    () =>
      computeDevPortalSummary({
        tokens: data?.tokens ?? [],
        addons: data?.addons ?? [],
        endpointsCount: DEV_API_ENDPOINTS.length,
        integrationsConfigured: data?.diagnostics.integrationsConfigured,
      }),
    [data],
  );

  const effectiveBaseUrl = useMemo(() => {
    if (publicBaseUrl.trim()) return publicBaseUrl.trim().replace(/\/+$/, '');
    if (typeof window !== 'undefined') return window.location.origin;
    return 'https://app.suaempresa.com.br';
  }, [publicBaseUrl]);

  const filteredTokens = useMemo(
    () => filterDevTokens(data?.tokens ?? [], { search: tokenSearch, env: tokenEnvFilter }),
    [data?.tokens, tokenSearch, tokenEnvFilter],
  );

  const visibleSelectedTokenIds = useMemo(() => {
    const visibleSet = new Set(filteredTokens.map((t) => t.id));
    return selectedTokenIds.filter((id) => visibleSet.has(id));
  }, [filteredTokens, selectedTokenIds]);

  const filteredAddons = useMemo(
    () => filterDevAddons(data?.addons ?? [], { search: addonSearch, status: addonStatusFilter }),
    [data?.addons, addonSearch, addonStatusFilter],
  );

  const visibleSelectedAddonIds = useMemo(() => {
    const visibleSet = new Set(filteredAddons.map((a) => a.id));
    return selectedAddonIds.filter((id) => visibleSet.has(id));
  }, [filteredAddons, selectedAddonIds]);

  const filteredEndpoints = useMemo(
    () => filterDevEndpoints(DEV_API_ENDPOINTS, apiSearch, apiDomain),
    [apiSearch, apiDomain],
  );

  // Return null when search yields zero matches so stale details aren't shown
  const selectedEndpoint = useMemo(() => {
    if (filteredEndpoints.length === 0) return null;
    return filteredEndpoints.find((ep) => ep.id === selectedEndpointId) || filteredEndpoints[0];
  }, [filteredEndpoints, selectedEndpointId]);

  const activeSnippet = useMemo(() => {
    if (!selectedEndpoint) return '';
    return generateApiCodeSnippet(selectedEndpoint, snippetLang, effectiveBaseUrl);
  }, [selectedEndpoint, snippetLang, effectiveBaseUrl]);

  const toggleSelectToken = (id: string) => {
    setSelectedTokenIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleSelectAllTokens = () => {
    const allSelected =
      filteredTokens.length > 0 && visibleSelectedTokenIds.length === filteredTokens.length;
    if (allSelected) {
      const visibleSet = new Set(filteredTokens.map((t) => t.id));
      setSelectedTokenIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedTokenIds(
        Array.from(new Set([...selectedTokenIds, ...filteredTokens.map((t) => t.id)])),
      );
    }
  };

  const toggleSelectAddon = (id: string) => {
    setSelectedAddonIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleSelectAllAddons = () => {
    const allSelected =
      filteredAddons.length > 0 && visibleSelectedAddonIds.length === filteredAddons.length;
    if (allSelected) {
      const visibleSet = new Set(filteredAddons.map((a) => a.id));
      setSelectedAddonIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedAddonIds(
        Array.from(new Set([...selectedAddonIds, ...filteredAddons.map((a) => a.id)])),
      );
    }
  };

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
      setAddonSlugTouched(false);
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

  const handleExecuteConfirmedAction = async () => {
    if (!pendingConfirm) return;
    setBusyKey('confirm_action');
    setNotice(null);
    try {
      if (pendingConfirm.kind === 'revoke_token') {
        const res = await deleteDevTokenApi(pendingConfirm.token.id);
        hydrateFromPayload(res);
        setNotice({
          tone: 'ok',
          text: `Chave "${pendingConfirm.token.name}" revogada com sucesso.`,
        });
      } else if (pendingConfirm.kind === 'bulk_revoke_tokens') {
        const res = await bulkDeleteDevTokensApi(pendingConfirm.ids);
        hydrateFromPayload(res);
        setSelectedTokenIds([]);
        setNotice({
          tone: 'ok',
          text: `${res.affectedCount} chave(s) dev revogada(s) com sucesso.`,
        });
      } else if (pendingConfirm.kind === 'delete_addon') {
        const res = await deleteDevAddonApi(pendingConfirm.addon.id);
        hydrateFromPayload(res);
        if (scaffoldAddon?.id === pendingConfirm.addon.id) setScaffoldAddon(null);
        setNotice({ tone: 'ok', text: `Add-on "${pendingConfirm.addon.name}" removido.` });
      } else if (pendingConfirm.kind === 'rotate_addon_secret') {
        const res = await rotateDevAddonSecretApi(pendingConfirm.addon.id);
        hydrateFromPayload(res);
        setCreatedAddonSecretOnce({
          addonName: res.addon.name,
          secret: res.signingSecretOnce,
        });
        setNotice({
          tone: 'ok',
          text: `Segredo HMAC de "${res.addon.name}" rotacionado. Atualize o .env do servidor destino.`,
        });
      } else if (pendingConfirm.kind === 'bulk_addons') {
        const res = await bulkMutateDevAddonsApi(pendingConfirm.ids, pendingConfirm.action);
        hydrateFromPayload(res);
        setSelectedAddonIds([]);
        const label =
          pendingConfirm.action === 'enable'
            ? 'ativado(s)'
            : pendingConfirm.action === 'disable'
              ? 'pausado(s)'
              : 'removido(s)';
        setNotice({
          tone: 'ok',
          text: `${res.affectedCount} Add-on(s) ${label} com sucesso.`,
        });
      }
      setPendingConfirm(null);
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Falha ao executar ação.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleRunSafeGet = async () => {
    if (!selectedEndpoint?.safeLiveTest) return;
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
        <div className="h-36 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-20 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse"
            />
          ))}
        </div>
        <div className="h-80 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
      </div>
    );
  }

  if (loadError && !data) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-6 text-center space-y-3"
      >
        <AlertTriangle className="w-6 h-6 text-rose-600 dark:text-rose-400 mx-auto" />
        <p className="text-sm font-semibold text-rose-900 dark:text-rose-200">
          Não foi possível carregar o Portal do Desenvolvedor
        </p>
        <p className="text-xs text-rose-800 dark:text-rose-300">{loadError}</p>
        <button
          type="button"
          onClick={() => void loadState()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Tentar novamente
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      {/* Header Banner */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 min-w-0">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>{companyName}</span>
              <span aria-hidden="true"> · </span>
              <span>Portal de Engenharia, Conexões &amp; Add-ons</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
              Ambiente Dev, Documentação da API &amp; SDK de Add-ons
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
              Configure o ambiente de desenvolvimento, emita chaves com escopo restrito, registre e
              teste Add-ons assinados com HMAC-SHA256 e consulte a documentação oficial de rotas,
              conexões MCP e arquitetura para novas implementações.
            </p>
            {data && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                <span>
                  Ambiente:{' '}
                  <strong className="text-slate-900 dark:text-slate-100 font-semibold">
                    {ENV_MODE_LABELS[data.settings.mode]}
                  </strong>
                </span>
                <span>
                  <strong className="text-slate-900 dark:text-slate-100 font-mono">
                    {DEV_API_ENDPOINTS.length}
                  </strong>{' '}
                  rotas documentadas
                </span>
                <span>
                  <strong className="text-slate-900 dark:text-slate-100 font-mono">
                    {data.addons.length}
                  </strong>{' '}
                  add-ons registrados
                </span>
                <span>
                  <strong className="text-slate-900 dark:text-slate-100 font-mono">
                    {data.tokens.length}
                  </strong>{' '}
                  chaves dev ativas
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a
              href="/api/dev-portal/openapi.json"
              download="zapsaaspro-openapi-3.1.json"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              <span>Baixar OpenAPI 3.1</span>
            </a>
            {onOpenMarketplace && (
              <button
                type="button"
                onClick={onOpenMarketplace}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Store className="w-4 h-4" />
                <span>Publicar no Marketplace</span>
              </button>
            )}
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
          className="flex items-center gap-1.5 mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 overflow-x-auto"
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
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-slate-900 dark:bg-emerald-700 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* KPI Summary Strip */}
      {data && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3" data-testid="dev-portal-summary-strip">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Chaves Dev</p>
            <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {summary.totalTokens}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
              {summary.productionTokens} em produção
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Add-ons</p>
            <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
              {summary.activeAddons}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
              {summary.pausedAddons} pausado(s) · {summary.totalAddons} total
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Saúde dos pings</p>
            <p
              className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${
                summary.failingAddons > 0
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {summary.healthyAddons} OK
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
              {summary.failingAddons} com falha
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Integrações</p>
            <p className="text-lg font-bold font-mono tabular-nums text-sky-700 dark:text-sky-400 mt-0.5">
              {summary.integrationsReadyCount}/{summary.integrationsTotalCount}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              configuradas
            </p>
          </div>
          <div className="col-span-2 md:col-span-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Rotas OpenAPI</p>
            <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {summary.endpointsCount}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              contrato v3.1.0
            </p>
          </div>
        </div>
      )}

      {notice && (
        <div
          role={notice.tone === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-medium ${
            notice.tone === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Fechar aviso"
            className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Explicit inline confirmation alertdialog */}
      {pendingConfirm && (
        <div
          role="alertdialog"
          aria-modal="false"
          data-testid="dev-portal-inline-confirm"
          className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0 text-xs text-amber-950 dark:text-amber-100">
            <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              {pendingConfirm.kind === 'revoke_token' && (
                <>
                  <strong className="font-semibold">Revogar chave "{pendingConfirm.token.name}"?</strong> Scripts e integrações usando este token deixarão de autenticar imediatamente.
                </>
              )}
              {pendingConfirm.kind === 'bulk_revoke_tokens' && (
                <>
                  <strong className="font-semibold">
                    Revogar {pendingConfirm.ids.length} chave(s) dev selecionada(s)?
                  </strong>{' '}
                  Esta ação não pode ser desfeita.
                </>
              )}
              {pendingConfirm.kind === 'delete_addon' && (
                <>
                  <strong className="font-semibold">Remover Add-on "{pendingConfirm.addon.name}"?</strong> O endpoint deixará de receber eventos assinados.
                </>
              )}
              {pendingConfirm.kind === 'rotate_addon_secret' && (
                <>
                  <strong className="font-semibold">
                    Rotacionar segredo HMAC de "{pendingConfirm.addon.name}"?
                  </strong>{' '}
                  O segredo anterior será invalidado imediatamente.
                </>
              )}
              {pendingConfirm.kind === 'bulk_addons' && (
                <>
                  <strong className="font-semibold">
                    Confirmar ação em lote ({pendingConfirm.action === 'enable' ? 'Ativar' : pendingConfirm.action === 'disable' ? 'Pausar' : 'Remover'})
                  </strong>{' '}
                  para {pendingConfirm.ids.length} Add-on(s) selecionado(s).
                  {pendingConfirm.action === 'delete' && ' Esta ação não pode ser desfeita.'}
                </>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={busyKey === 'confirm_action'}
              onClick={() => setPendingConfirm(null)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="button"
              data-testid="dev-portal-inline-confirm-submit"
              disabled={busyKey === 'confirm_action'}
              onClick={() => void handleExecuteConfirmedAction()}
              className={`px-3 py-1.5 rounded-lg text-white text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                pendingConfirm.kind === 'bulk_addons' && pendingConfirm.action === 'enable'
                  ? 'bg-emerald-700 hover:bg-emerald-800'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {busyKey === 'confirm_action' ? 'Executando...' : 'Confirmar'}
            </button>
          </div>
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
            className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5"
          >
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Configurações do Ambiente de Desenvolvimento
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Controle modo de operação, política de timeouts/retentativas, assinatura HMAC e
                feature flags técnicas do workspace.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Modo do Ambiente
                </label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as DevEnvironmentMode)}
                  className={INPUT_CLASS}
                >
                  <option value="sandbox">Sandbox (Desenvolvimento)</option>
                  <option value="staging">Staging (Homologação)</option>
                  <option value="production">Produção</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Header de Assinatura HMAC
                </label>
                <input
                  type="text"
                  value={webhookSignatureHeader}
                  onChange={(e) => setWebhookSignatureHeader(e.target.value)}
                  placeholder="X-ZapSaaS-Signature"
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  URL Base Pública (usada em exemplos OpenAPI, webhooks e SDK)
                </label>
                <input
                  type="url"
                  value={publicBaseUrl}
                  onChange={(e) => setPublicBaseUrl(e.target.value)}
                  placeholder="https://app.suaempresa.com.br"
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Timeout Padrão para Add-ons (ms)
                </label>
                <input
                  type="number"
                  min={1000}
                  max={20000}
                  step={500}
                  value={defaultTimeoutMs}
                  onChange={(e) => setDefaultTimeoutMs(Number(e.target.value))}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Máximo de Retentativas de Webhook
                </label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={maxWebhookRetries}
                  onChange={(e) => setMaxWebhookRetries(Number(e.target.value))}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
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
                  className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={flag.checked}
                    onChange={(e) => flag.set(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-[#009966]"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {flag.title}
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400">
                      {flag.desc}
                    </div>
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
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Diagnóstico do Runtime
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Metadados técnicos seguros (nenhum segredo é exposto).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadState()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Atualizar</span>
                </button>
              </div>

              <dl className="grid grid-cols-2 gap-3 text-xs pt-1 tabular-nums">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                  <dt className="text-[11px] text-slate-500 dark:text-slate-400">Runtime Node</dt>
                  <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    {data.diagnostics.nodeVersion}
                  </dd>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                  <dt className="text-[11px] text-slate-500 dark:text-slate-400">Slug do Tenant</dt>
                  <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                    {data.diagnostics.activeTenantSlug}
                  </dd>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                  <dt className="text-[11px] text-slate-500 dark:text-slate-400">Endpoint MCP</dt>
                  <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    {data.diagnostics.mcpEndpointPath}
                  </dd>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                  <dt className="text-[11px] text-slate-500 dark:text-slate-400">Contrato OpenAPI</dt>
                  <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    v3.1.0
                  </dd>
                </div>
              </dl>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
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
                    <span className="text-slate-700 dark:text-slate-300">{label}</span>
                    <span
                      className={
                        ready
                          ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                          : 'font-medium text-slate-500 dark:text-slate-400'
                      }
                    >
                      {ready ? 'Configurado' : 'Pendente'}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Scoped Dev API Keys */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Chaves de API para Desenvolvimento
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Emita chaves com escopo mínimo necessário. Armazenadas apenas em hash SHA-256.
                  </p>
                </div>
                {data.tokens.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      downloadCsvFile('dev-tokens.csv', exportDevTokensToCsv(filteredTokens));
                      setNotice({
                        tone: 'ok',
                        text: `Exportadas ${filteredTokens.length} chave(s) (prefixo mascarado) em CSV.`,
                      });
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3 h-3" />
                    CSV
                  </button>
                )}
              </div>

              {createdTokenOnce && (
                <div className="p-3.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                      Token gerado — copie agora (exibição única)
                    </span>
                    <button
                      type="button"
                      onClick={() => setCreatedTokenOnce(null)}
                      aria-label="Fechar token"
                      className="text-emerald-800 dark:text-emerald-300 hover:text-emerald-950 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 px-2.5 py-1.5 rounded bg-white dark:bg-slate-950 border border-emerald-200 dark:border-emerald-800 text-[11px] font-mono text-slate-900 dark:text-slate-100 break-all">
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
                    className={`${INPUT_CLASS} sm:col-span-2`}
                  />
                  <select
                    value={tokenEnv}
                    onChange={(e) => setTokenEnv(e.target.value as DevEnvironmentMode)}
                    aria-label="Ambiente da chave dev"
                    className={INPUT_CLASS}
                  >
                    <option value="sandbox">Sandbox</option>
                    <option value="staging">Staging</option>
                    <option value="production">Produção</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Escopos permitidos
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {DEV_TOKEN_SCOPE_CATALOG.map((item) => (
                      <label
                        key={item.scope}
                        className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer text-[11px]"
                      >
                        <input
                          type="checkbox"
                          checked={tokenScopes.includes(item.scope)}
                          onChange={() => handleToggleScope(item.scope)}
                          className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-[#009966]"
                        />
                        <span className="font-mono text-slate-800 dark:text-slate-200 truncate">
                          {item.scope}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busyKey === 'create_token'}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-900 dark:bg-emerald-700 hover:bg-slate-800 dark:hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Gerar Chave Dev</span>
                </button>
              </form>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                {data.tokens.length > 0 && (
                  <div className="space-y-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={tokenSearch}
                        onChange={(e) => setTokenSearch(e.target.value)}
                        placeholder="Buscar chave ou escopo..."
                        aria-label="Buscar chaves dev"
                        className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1">
                        {TOKEN_ENV_FILTERS.map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setTokenEnvFilter(f.id)}
                            className={`px-2 py-1 rounded text-[11px] font-medium border cursor-pointer whitespace-nowrap ${
                              tokenEnvFilter === f.id
                                ? 'bg-slate-900 dark:bg-emerald-700 text-white border-slate-900 dark:border-emerald-700'
                                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                      {filteredTokens.length > 0 && (
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={
                              filteredTokens.length > 0 &&
                              visibleSelectedTokenIds.length === filteredTokens.length
                            }
                            onChange={toggleSelectAllTokens}
                            className="rounded border-slate-300 dark:border-slate-600 accent-emerald-700"
                          />
                          Todas
                        </label>
                      )}
                    </div>

                    {visibleSelectedTokenIds.length > 0 && (
                      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-xs">
                        <span className="font-medium text-rose-900 dark:text-rose-200 tabular-nums">
                          {visibleSelectedTokenIds.length} selecionada(s)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingConfirm({
                              kind: 'bulk_revoke_tokens',
                              ids: visibleSelectedTokenIds,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                        >
                          <Trash2 className="w-3 h-3" />
                          Revogar em lote
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {data.tokens.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Nenhuma chave dev emitida ainda. Gere uma chave acima para autenticar scripts e
                    integrações externas.
                  </p>
                ) : filteredTokens.length === 0 ? (
                  <div className="p-4 text-center rounded-lg border border-dashed border-slate-200 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400 space-y-1.5">
                    <p>Nenhuma chave encontrada para os filtros atuais.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setTokenSearch('');
                        setTokenEnvFilter('all');
                      }}
                      className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Limpar filtros
                    </button>
                  </div>
                ) : (
                  filteredTokens.map((tok) => {
                    const selected = selectedTokenIds.includes(tok.id);
                    return (
                      <div
                        key={tok.id}
                        className={`flex items-center justify-between gap-3 py-2.5 px-3 rounded-lg border ${
                          selected
                            ? 'border-emerald-400 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/20'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => toggleSelectToken(tok.id)}
                            aria-label={`Selecionar chave ${tok.name}`}
                            className="mt-1 rounded border-slate-300 dark:border-slate-600 accent-emerald-700 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {tok.name}
                            </div>
                            <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                              {tok.prefix} · {tok.environment}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              Escopos: {tok.scopes.join(', ')}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPendingConfirm({ kind: 'revoke_token', token: tok })}
                          disabled={busyKey === 'confirm_action'}
                          aria-label={`Revogar chave ${tok.name}`}
                          className="p-2 rounded-lg text-slate-500 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })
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
            <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  Segredo HMAC-SHA256 de "{createdAddonSecretOnce.addonName}" (salve no .env do seu
                  servidor — exibição única)
                </span>
                <button
                  type="button"
                  onClick={() => setCreatedAddonSecretOnce(null)}
                  aria-label="Fechar segredo"
                  className="text-emerald-800 dark:text-emerald-300 hover:text-emerald-950 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-emerald-200 dark:border-emerald-800 text-xs font-mono text-slate-900 dark:text-slate-100 break-all">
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
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Add-ons Instalados no Workspace
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Extensões HTTPS registradas para este tenant. Cada disparo inclui assinatura
                  HMAC-SHA256 e proteção contra endereços internos.
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  <strong className="font-mono text-slate-900 dark:text-slate-100">
                    {data.addons.length}
                  </strong>{' '}
                  / 30 instalados
                </span>
                {data.addons.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      downloadCsvFile('dev-addons.csv', exportDevAddonsToCsv(filteredAddons));
                      setNotice({
                        tone: 'ok',
                        text: `Exportados ${filteredAddons.length} Add-on(s) em CSV seguro.`,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Exportar CSV
                  </button>
                )}
              </div>
            </div>

            {data.addons.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={addonSearch}
                      onChange={(e) => setAddonSearch(e.target.value)}
                      placeholder="Buscar nome, slug, evento ou URL..."
                      aria-label="Buscar add-ons"
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ADDON_STATUS_FILTERS.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setAddonStatusFilter(f.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer whitespace-nowrap ${
                          addonStatusFilter === f.id
                            ? 'bg-slate-900 dark:bg-emerald-700 text-white border-slate-900 dark:border-emerald-700'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredAddons.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={
                          filteredAddons.length > 0 &&
                          visibleSelectedAddonIds.length === filteredAddons.length
                        }
                        onChange={toggleSelectAllAddons}
                        className="rounded border-slate-300 dark:border-slate-600 accent-emerald-700"
                      />
                      {visibleSelectedAddonIds.length > 0
                        ? `${visibleSelectedAddonIds.length} selecionado(s)`
                        : `Selecionar todos (${filteredAddons.length})`}
                    </label>
                    {visibleSelectedAddonIds.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setPendingConfirm({
                              kind: 'bulk_addons',
                              action: 'enable',
                              ids: visibleSelectedAddonIds,
                            })
                          }
                          className="px-2.5 py-1 rounded text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 cursor-pointer whitespace-nowrap"
                        >
                          Ativar
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingConfirm({
                              kind: 'bulk_addons',
                              action: 'disable',
                              ids: visibleSelectedAddonIds,
                            })
                          }
                          className="px-2.5 py-1 rounded text-[11px] font-semibold text-amber-800 dark:text-amber-200 bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 cursor-pointer whitespace-nowrap"
                        >
                          Pausar
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingConfirm({
                              kind: 'bulk_addons',
                              action: 'delete',
                              ids: visibleSelectedAddonIds,
                            })
                          }
                          className="px-2.5 py-1 rounded text-[11px] font-semibold text-rose-700 dark:text-rose-300 bg-white dark:bg-slate-800 border border-rose-300 dark:border-rose-700 cursor-pointer whitespace-nowrap"
                        >
                          Remover
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {data.addons.length === 0 ? (
              <div className="p-6 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-1.5">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Nenhum Add-on registrado neste workspace
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Instale um dos blueprints prontos abaixo em 1 clique ou cadastre seu próprio
                  endpoint HTTPS customizado.
                </p>
              </div>
            ) : filteredAddons.length === 0 ? (
              <div className="p-6 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Nenhum Add-on corresponde aos filtros aplicados.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setAddonSearch('');
                    setAddonStatusFilter('all');
                  }}
                  className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Limpar filtros
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                {filteredAddons.map((addon) => {
                  const extMeta = ADDON_EXTENSION_POINT_CATALOG[addon.extensionPoint];
                  const selected = selectedAddonIds.includes(addon.id);
                  return (
                    <div
                      key={addon.id}
                      className={`p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                        selected ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : ''
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleSelectAddon(addon.id)}
                          aria-label={`Selecionar Add-on ${addon.name}`}
                          className="mt-1 rounded border-slate-300 dark:border-slate-600 accent-emerald-700 shrink-0"
                        />
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                              {addon.name}
                            </span>
                            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                              {addon.slug} · v{addon.version}
                            </span>
                            <span
                              className={`text-xs font-semibold ${
                                addon.enabled
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {addon.enabled ? 'Ativo' : 'Pausado'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            {addon.description}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                            <span>Hook: {extMeta.shortLabel}</span>
                            <span className="truncate max-w-md">{addon.endpointUrl}</span>
                            <span className="tabular-nums">Timeout: {addon.timeoutMs}ms</span>
                            <span>HMAC: {addon.signingSecretMasked}</span>
                          </div>
                          {addon.lastTest && (
                            <div
                              className={`text-[11px] pt-1 font-medium tabular-nums ${
                                addon.lastTest.ok
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              Último ping: {addon.lastTest.message}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setScaffoldAddon(addon);
                            setScaffoldTab('handler');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                        >
                          <FileCode2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                          <span>Código</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleTestAddon(addon)}
                          disabled={busyKey === `test_addon_${addon.id}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>
                            {busyKey === `test_addon_${addon.id}` ? 'Testando...' : 'Testar Ping'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingConfirm({ kind: 'rotate_addon_secret', addon })
                          }
                          disabled={busyKey === 'confirm_action'}
                          title="Rotacionar segredo HMAC"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                          <span>HMAC</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleAddon(addon)}
                          disabled={busyKey === `tog_addon_${addon.id}`}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                        >
                          {addon.enabled ? 'Pausar' : 'Ativar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingConfirm({ kind: 'delete_addon', addon })}
                          disabled={busyKey === 'confirm_action'}
                          aria-label={`Remover Add-on ${addon.name}`}
                          className="p-2 rounded-lg text-slate-500 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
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
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Scaffold Pronto — {scaffoldAddon.name}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Copie o servidor Express com validação HMAC-SHA256 ou o manifest JSON oficial.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                      <button
                        type="button"
                        onClick={() => setScaffoldTab('handler')}
                        className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                          scaffoldTab === 'handler'
                            ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        server-addon.ts
                      </button>
                      <button
                        type="button"
                        onClick={() => setScaffoldTab('manifest')}
                        className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                          scaffoldTab === 'manifest'
                            ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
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
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-emerald-700 hover:bg-slate-800 dark:hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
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
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed border border-slate-800">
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
              className="xl:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4"
            >
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Registrar Novo Add-on Customizado
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Conecte seu próprio microsserviço, função serverless ou automação n8n via HTTPS.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nome do Add-on
                  </label>
                  <input
                    type="text"
                    required
                    value={addonName}
                    onChange={(e) => {
                      setAddonName(e.target.value);
                      if (!addonSlugTouched) setAddonSlug(normalizeAddonSlug(e.target.value));
                    }}
                    placeholder="Ex.: Integração Estoque Bling"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Slug único
                  </label>
                  <input
                    type="text"
                    required
                    value={addonSlug}
                    onChange={(e) => {
                      setAddonSlugTouched(true);
                      setAddonSlug(e.target.value);
                    }}
                    placeholder="integracao-estoque-bling"
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Ponto de Extensão
                  </label>
                  <select
                    value={addonExtensionPoint}
                    onChange={(e) => setAddonExtensionPoint(e.target.value as AddonExtensionPoint)}
                    className={INPUT_CLASS}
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
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Versão
                    </label>
                    <input
                      type="text"
                      value={addonVersion}
                      onChange={(e) => setAddonVersion(e.target.value)}
                      placeholder="1.0.0"
                      className={`${INPUT_CLASS} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Timeout (ms)
                    </label>
                    <input
                      type="number"
                      min={1000}
                      max={15000}
                      value={addonTimeoutMs}
                      onChange={(e) => setAddonTimeoutMs(Number(e.target.value))}
                      className={`${INPUT_CLASS} font-mono tabular-nums`}
                    />
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1 text-[11px]">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  {extPointMeta.label}
                </div>
                <div className="text-slate-600 dark:text-slate-400">
                  {extPointMeta.triggerDescription}
                </div>
                <div className="font-mono text-slate-700 dark:text-slate-300 break-all">
                  Contrato de retorno: {extPointMeta.responseContract}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Endpoint HTTPS do Add-on
                </label>
                <input
                  type="url"
                  required
                  value={addonEndpointUrl}
                  onChange={(e) => setAddonEndpointUrl(e.target.value)}
                  placeholder="https://api.suaempresa.com.br/addons/meu-hook"
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Descrição técnica
                </label>
                <input
                  type="text"
                  required
                  value={addonDescription}
                  onChange={(e) => setAddonDescription(e.target.value)}
                  placeholder="Ex.: Consulta saldo de estoque e prazo de entrega por SKU."
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Eventos assinados (separados por vírgula)
                </label>
                <input
                  type="text"
                  value={addonEventsText}
                  onChange={(e) => setAddonEventsText(e.target.value)}
                  placeholder="lead.created, invoice.paid, catalog.stock_lookup"
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Configuração JSON (passada no manifest)
                </label>
                <textarea
                  rows={3}
                  value={addonConfigJson}
                  onChange={(e) => setAddonConfigJson(e.target.value)}
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>

              <button
                type="submit"
                disabled={busyKey === 'create_addon'}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Registrar Add-on &amp; Gerar Segredo HMAC</span>
              </button>
            </form>

            {/* Starter Blueprints Catalog */}
            <section className="xl:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Blueprints Prontos de Add-ons (1 Clique)
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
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
                      className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            {bp.category} ·{' '}
                            {ADDON_EXTENSION_POINT_CATALOG[bp.extensionPoint].shortLabel}
                          </div>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {bp.name}
                          </h3>
                        </div>
                        <button
                          type="button"
                          disabled={alreadyInstalled || busyKey === `bp_${bp.id}`}
                          onClick={() => void handleInstallBlueprint(bp)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                            alreadyInstalled
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-default'
                              : 'bg-slate-900 dark:bg-emerald-700 hover:bg-slate-800 dark:hover:bg-emerald-800 text-white'
                          }`}
                        >
                          {alreadyInstalled
                            ? 'Instalado'
                            : busyKey === `bp_${bp.id}`
                              ? 'Instalando...'
                              : 'Instalar Blueprint'}
                        </button>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {bp.description}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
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
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative w-full max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={apiSearch}
                    onChange={(e) => setApiSearch(e.target.value)}
                    placeholder="Filtrar rotas (ex.: mascot, pix, mcp, addons, leads...)"
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    downloadCsvFile(
                      'zapsaaspro-rotas-api.csv',
                      exportDevEndpointsToCsv(filteredEndpoints),
                    );
                    setNotice({
                      tone: 'ok',
                      text: `Exportadas ${filteredEndpoints.length} rota(s) em CSV seguro.`,
                    });
                  }}
                  disabled={filteredEndpoints.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Exportar CSV
                </button>
              </div>

              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
                <button
                  type="button"
                  onClick={() => setApiDomain('all')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    apiDomain === 'all'
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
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
                      apiDomain === dom
                        ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {DEV_API_DOMAIN_LABELS[dom]}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2">
              {/* Endpoint selector list */}
              <div className="lg:col-span-5 border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800 max-h-[620px] overflow-y-auto">
                {filteredEndpoints.length === 0 ? (
                  <div className="p-6 text-xs text-slate-500 dark:text-slate-400 text-center space-y-2">
                    <p>Nenhuma rota encontrada para "{apiSearch}".</p>
                    <button
                      type="button"
                      onClick={() => {
                        setApiSearch('');
                        setApiDomain('all');
                      }}
                      className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Limpar filtros
                    </button>
                  </div>
                ) : (
                  filteredEndpoints.map((ep) => {
                    const active = selectedEndpoint?.id === ep.id;
                    return (
                      <button
                        key={ep.id}
                        type="button"
                        onClick={() => setSelectedEndpointId(ep.id)}
                        className={`w-full text-left p-3.5 transition-colors cursor-pointer space-y-1 ${
                          active
                            ? 'bg-emerald-50/60 dark:bg-emerald-950/30'
                            : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="flex items-center gap-2 font-mono text-xs">
                          <span
                            className={`font-bold ${
                              METHOD_COLOR_MAP[ep.method] || 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {ep.method}
                          </span>
                          <span className="text-slate-900 dark:text-slate-100 font-semibold truncate">
                            {ep.path}
                          </span>
                        </div>
                        <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          {ep.title}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Endpoint detail + Snippet + Live Safe GET Test */}
              <div className="lg:col-span-7 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
                {!selectedEndpoint ? (
                  <div className="p-10 text-center space-y-2">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      Nenhuma rota selecionada
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Ajuste a busca ou limpe o filtro de domínio para inspecionar exemplos de código e respostas JSON.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 font-mono text-sm">
                          <span
                            className={`font-bold ${
                              METHOD_COLOR_MAP[selectedEndpoint.method] ||
                              'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {selectedEndpoint.method}
                          </span>
                          <span className="font-bold text-slate-900 dark:text-slate-100 break-all">
                            {selectedEndpoint.path}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                          {selectedEndpoint.title}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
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

                    <div className="text-xs text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                      Autenticação:{' '}
                      <strong className="text-slate-900 dark:text-slate-100">
                        {AUTH_LABEL_MAP[selectedEndpoint.auth] || selectedEndpoint.auth}
                      </strong>
                      {selectedEndpoint.notes && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                          {selectedEndpoint.notes}
                        </p>
                      )}
                    </div>

                    {/* Multi-language code snippet */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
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
                                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                                  : 'text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {lang.label}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => void copyText('api_snippet', activeSnippet)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                        >
                          {copiedKey === 'api_snippet' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedKey === 'api_snippet' ? 'Copiado' : 'Copiar Exemplo'}</span>
                        </button>
                      </div>
                      <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed border border-slate-800">
                        <code>{activeSnippet}</code>
                      </pre>
                    </div>

                    {/* Live GET response output */}
                    {liveResponse && liveResponse.endpointId === selectedEndpoint.id && (
                      <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div className="flex items-center justify-between text-xs tabular-nums">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            Resposta ao vivo
                          </span>
                          <span
                            className={`font-mono font-semibold ${
                              liveResponse.ok
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            HTTP {liveResponse.status} · {liveResponse.latencyMs}ms
                          </span>
                        </div>
                        <pre className="p-3.5 rounded-lg bg-slate-950 text-emerald-200 text-[11px] font-mono overflow-x-auto max-h-64 border border-slate-800">
                          <code>{liveResponse.bodyText}</code>
                        </pre>
                      </div>
                    )}

                    {/* Expected JSON Response Example */}
                    <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Exemplo de Retorno JSON
                      </div>
                      <pre className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 text-[11px] font-mono overflow-x-auto">
                        <code>{JSON.stringify(selectedEndpoint.responseExample, null, 2)}</code>
                      </pre>
                    </div>
                  </>
                )}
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
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {guide.title}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
                    {guide.summary}
                  </p>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 font-mono shrink-0">
                  <div>{guide.endpoint}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {guide.authScheme}
                  </div>
                </div>
              </div>

              <ol className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-decimal list-inside">
                {guide.steps.map((step) => (
                  <li key={step} className="leading-relaxed">
                    {step}
                  </li>
                ))}
              </ol>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {guide.snippetTitle}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText(guide.id, guide.snippetCode)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                  >
                    {copiedKey === guide.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === guide.id ? 'Copiado' : 'Copiar'}</span>
                  </button>
                </div>
                <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed border border-slate-800">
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
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Padrão Oficial para Novas Implementações no Sistema
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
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
                  className="pt-4 border-t border-slate-100 dark:border-slate-800 first:pt-0 first:border-t-0 space-y-2.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {step.number}. {step.title}
                    </h3>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {step.targetPath}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {step.summary}
                  </p>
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
                    <pre className="p-4 pr-24 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed border border-slate-800">
                      <code>{step.codeExample}</code>
                    </pre>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Environment Variables Reference Table */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Referência de Variáveis de Ambiente (.env)
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Segredos privados permanecem sempre no servidor (process.env) e nunca devem usar
                  prefixo VITE_.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  downloadCsvFile(
                    'zapsaaspro-env-vars.csv',
                    exportDevEnvVarsToCsv(DEV_ENV_VARS_REFERENCE),
                  );
                  setNotice({
                    tone: 'ok',
                    text: `Exportadas ${DEV_ENV_VARS_REFERENCE.length} variáveis de referência em CSV.`,
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Exportar CSV
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                    <th className="py-2.5 px-3 font-semibold">Variável</th>
                    <th className="py-2.5 px-3 font-semibold">Escopo</th>
                    <th className="py-2.5 px-3 font-semibold">Finalidade</th>
                    <th className="py-2.5 px-3 font-semibold">Exemplo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {DEV_ENV_VARS_REFERENCE.map((env) => (
                    <tr key={env.key} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {env.key}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {env.scope === 'server' ? 'Servidor (privado)' : 'Cliente (público)'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                        {env.description}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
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
