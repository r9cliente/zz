import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  Check,
  CheckCircle2,
  Copy,
  Globe,
  KeyRound,
  PackageSearch,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Truck,
  XCircle,
} from 'lucide-react';
import {
  createDefaultExternalStockConfig,
  formatBrl,
  type BackorderApprovalRequest,
  type BackorderDecisionAction,
  type ExternalStockConnectorConfig,
  type ExternalStockItemSnapshot,
  type ExternalStockLookupResult,
} from '../../shared/externalStockApi';

interface ExternalStockConnectorTabProps {
  externalStock?: ExternalStockConnectorConfig;
  companyName?: string;
  onSaveConfig: (payload: {
    enabled: boolean;
    providerType: ExternalStockConnectorConfig['providerType'];
    apiUrl: string;
    storefrontUrl?: string;
    enableAxiosStorefrontFallback?: boolean;
    method: 'GET' | 'POST';
    authType: ExternalStockConnectorConfig['authType'];
    authHeaderName: string;
    authToken?: string;
    clearAuthToken?: boolean;
    timeoutMs: number;
    cacheTtlSec: number;
    allowSimilars: boolean;
    allowBackorder: boolean;
    managerApprovalThresholdBRL: number;
    supplierName: string;
    supplierWebhookUrl: string;
  }) => Promise<void>;
  onScanStorefront?: (payload: {
    storefrontUrl?: string;
    query?: string;
  }) => Promise<{
    items: ExternalStockItemSnapshot[];
    methodUsed: string;
    latencyMs: number;
    finalUrl: string;
    warning?: string;
  }>;
  onLookupStock: (payload: {
    query: string;
    quantity?: number;
    mode?: 'auto' | 'live' | 'storefront_axios' | 'catalog_fallback';
    storefrontUrl?: string;
  }) => Promise<ExternalStockLookupResult>;
  onCreateBackorder: (payload: {
    sku: string;
    productName: string;
    customerName?: string;
    customerPhone?: string;
    quantity: number;
    estimatedUnitPriceBRL: number;
    supplierName?: string;
    supplierEtaDays?: number;
  }) => Promise<BackorderApprovalRequest>;
  onDecideBackorder: (
    backorderId: string,
    payload: {
      action: BackorderDecisionAction;
      supplierQuoteBRL?: number;
      supplierEtaDays?: number;
      managerNote?: string;
    },
  ) => Promise<BackorderApprovalRequest>;
  onFeedback: (msg: { type: 'ok' | 'err'; text: string }) => void;
}

const PROVIDER_LABELS: Array<{
  id: ExternalStockConnectorConfig['providerType'];
  label: string;
  hint: string;
}> = [
  {
    id: 'erp_sync',
    label: 'ERP de Mercado (Bling, Tiny, Omie)',
    hint: 'Consulta saldo atualizado por depósito e SKU.',
  },
  {
    id: 'external_storefront',
    label: 'Site em Outra Plataforma (Shopify, VTEX, Woo)',
    hint: 'Mantém sua loja atual intacta e lê o estoque ao vivo.',
  },
  {
    id: 'custom_server',
    label: 'Servidor / API Própria da Empresa',
    hint: 'REST HTTPS no banco ou ERP interno sem duplicar catálogo.',
  },
];

const QUICK_TEST_QUERIES = [
  { label: 'Inversor 5kW (Zerado + Similares)', query: 'IND-INV-5000', qty: 1 },
  { label: 'Poltrona Bouclé (Sob Encomenda)', query: 'MOV-PLT-088', qty: 2 },
  { label: 'Inversor 5.5kW Pro (Em Estoque)', query: 'IND-INV-5500-PRO', qty: 1 },
];

const STATUS_META: Record<
  BackorderApprovalRequest['status'],
  { label: string; colorClass: string }
> = {
  aguardando_fornecedor: {
    label: 'Aguardando orçamento do fornecedor',
    colorClass: 'text-amber-800 bg-amber-50 border-amber-200',
  },
  aguardando_gerente: {
    label: 'Aguardando aval do gerente',
    colorClass: 'text-indigo-800 bg-indigo-50 border-indigo-200',
  },
  aprovado: {
    label: 'Aprovado para envio ao cliente',
    colorClass: 'text-emerald-800 bg-emerald-50 border-emerald-200',
  },
  cliente_notificado: {
    label: 'Cliente notificado no WhatsApp',
    colorClass: 'text-slate-700 bg-slate-100 border-slate-200',
  },
  recusado: {
    label: 'Recusado',
    colorClass: 'text-red-800 bg-red-50 border-red-200',
  },
};

export const ExternalStockConnectorTab: React.FC<ExternalStockConnectorTabProps> = ({
  externalStock,
  companyName = 'Sua Empresa',
  onSaveConfig,
  onScanStorefront,
  onLookupStock,
  onCreateBackorder,
  onDecideBackorder,
  onFeedback,
}) => {
  const effectiveConfig = useMemo(
    () => externalStock ?? createDefaultExternalStockConfig(companyName),
    [externalStock, companyName],
  );

  const [enabled, setEnabled] = useState(effectiveConfig.enabled);
  const [providerType, setProviderType] = useState(effectiveConfig.providerType);
  const [apiUrl, setApiUrl] = useState(effectiveConfig.apiUrl);
  const [storefrontUrl, setStorefrontUrl] = useState(effectiveConfig.storefrontUrl ?? '');
  const [enableAxiosFallback, setEnableAxiosFallback] = useState(
    effectiveConfig.enableAxiosStorefrontFallback !== false,
  );
  const [method, setMethod] = useState<'GET' | 'POST'>(effectiveConfig.method);
  const [authType, setAuthType] = useState(effectiveConfig.authType);
  const [authHeaderName, setAuthHeaderName] = useState(effectiveConfig.authHeaderName);
  const [authTokenInput, setAuthTokenInput] = useState('');
  const [timeoutMs, setTimeoutMs] = useState(effectiveConfig.timeoutMs);
  const [cacheTtlSec, setCacheTtlSec] = useState(effectiveConfig.cacheTtlSec);
  const [allowSimilars, setAllowSimilars] = useState(effectiveConfig.allowSimilars);
  const [allowBackorder, setAllowBackorder] = useState(effectiveConfig.allowBackorder);
  const [managerThreshold, setManagerThreshold] = useState(
    effectiveConfig.managerApprovalThresholdBRL,
  );
  const [supplierName, setSupplierName] = useState(effectiveConfig.supplierName);
  const [supplierWebhookUrl, setSupplierWebhookUrl] = useState(
    effectiveConfig.supplierWebhookUrl,
  );

  const [saving, setSaving] = useState(false);
  const [scanningStorefront, setScanningStorefront] = useState(false);
  const [lookupMode, setLookupMode] = useState<'auto' | 'storefront_axios' | 'catalog_fallback'>('auto');
  const [lookupQuery, setLookupQuery] = useState('IND-INV-5000');
  const [lookupQty, setLookupQty] = useState(1);
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupResult, setLookupResult] = useState<ExternalStockLookupResult | null>(null);
  const [creatingBackorder, setCreatingBackorder] = useState(false);
  const [customerNameInput, setCustomerNameInput] = useState('Mariana Costa');
  const [busyBackorderId, setBusyBackorderId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setEnabled(effectiveConfig.enabled);
    setProviderType(effectiveConfig.providerType);
    setApiUrl(effectiveConfig.apiUrl);
    setStorefrontUrl(effectiveConfig.storefrontUrl ?? '');
    setEnableAxiosFallback(effectiveConfig.enableAxiosStorefrontFallback !== false);
    setMethod(effectiveConfig.method);
    setAuthType(effectiveConfig.authType);
    setAuthHeaderName(effectiveConfig.authHeaderName);
    setTimeoutMs(effectiveConfig.timeoutMs);
    setCacheTtlSec(effectiveConfig.cacheTtlSec);
    setAllowSimilars(effectiveConfig.allowSimilars);
    setAllowBackorder(effectiveConfig.allowBackorder);
    setManagerThreshold(effectiveConfig.managerApprovalThresholdBRL);
    setSupplierName(effectiveConfig.supplierName);
    setSupplierWebhookUrl(effectiveConfig.supplierWebhookUrl);
  }, [effectiveConfig]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveConfig({
        enabled,
        providerType,
        apiUrl: apiUrl.trim(),
        storefrontUrl: storefrontUrl.trim(),
        enableAxiosStorefrontFallback: enableAxiosFallback,
        method,
        authType,
        authHeaderName: authHeaderName.trim() || 'X-Stock-API-Key',
        authToken: authTokenInput.trim() || undefined,
        timeoutMs,
        cacheTtlSec,
        allowSimilars,
        allowBackorder,
        managerApprovalThresholdBRL: managerThreshold,
        supplierName: supplierName.trim() || 'Fornecedor Principal',
        supplierWebhookUrl: supplierWebhookUrl.trim(),
      });
      setAuthTokenInput('');
      onFeedback({
        type: 'ok',
        text: 'Conector de estoque REST, fallback Axios de loja virtual e regras de fornecedores salvos.',
      });
    } catch (err) {
      onFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao salvar conector de estoque externo.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleClearToken = async () => {
    setSaving(true);
    try {
      await onSaveConfig({
        enabled,
        providerType,
        apiUrl: apiUrl.trim(),
        storefrontUrl: storefrontUrl.trim(),
        enableAxiosStorefrontFallback: enableAxiosFallback,
        method,
        authType,
        authHeaderName: authHeaderName.trim() || 'X-Stock-API-Key',
        clearAuthToken: true,
        timeoutMs,
        cacheTtlSec,
        allowSimilars,
        allowBackorder,
        managerApprovalThresholdBRL: managerThreshold,
        supplierName: supplierName.trim() || 'Fornecedor Principal',
        supplierWebhookUrl: supplierWebhookUrl.trim(),
      });
      onFeedback({ type: 'ok', text: 'Credencial da API removida do cofre criptografado.' });
    } catch (err) {
      onFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao remover credencial.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleScanStorefront = async () => {
    if (!onScanStorefront) return;
    if (!storefrontUrl.trim()) {
      onFeedback({
        type: 'err',
        text: 'Informe o link HTTPS da loja virtual antes de iniciar a varredura por Axios.',
      });
      return;
    }
    setScanningStorefront(true);
    try {
      const res = await onScanStorefront({
        storefrontUrl: storefrontUrl.trim(),
      });
      if (res.items.length > 0) {
        onFeedback({
          type: 'ok',
          text: `Varredura Axios concluída: ${res.items.length} produto(s) encontrado(s) em ${res.latencyMs}ms (${res.methodUsed}).`,
        });
      } else {
        onFeedback({
          type: 'err',
          text:
            res.warning ||
            'A loja respondeu via Axios, mas não retornou marcações estruturadas de produto.',
        });
      }
    } catch (err) {
      onFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha na varredura da loja virtual via Axios.',
      });
    } finally {
      setScanningStorefront(false);
    }
  };

  const handleLookup = async (customQuery?: string, customQty?: number) => {
    const q = (customQuery ?? lookupQuery).trim();
    const qty = customQty ?? lookupQty;
    if (q.length < 2) {
      onFeedback({ type: 'err', text: 'Informe o SKU ou nome do produto para testar a consulta.' });
      return;
    }
    setLookingUp(true);
    try {
      const res = await onLookupStock({
        query: q,
        quantity: qty,
        mode: lookupMode,
        storefrontUrl: storefrontUrl.trim() || undefined,
      });
      setLookupResult(res);
    } catch (err) {
      onFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro na consulta em tempo real.',
      });
    } finally {
      setLookingUp(false);
    }
  };

  const handleOpenBackorderFromLookup = async () => {
    if (!lookupResult?.matchedItem) return;
    setCreatingBackorder(true);
    try {
      const created = await onCreateBackorder({
        sku: lookupResult.matchedItem.sku,
        productName: lookupResult.matchedItem.name,
        customerName: customerNameInput.trim() || 'Cliente WhatsApp',
        quantity: lookupQty,
        estimatedUnitPriceBRL: lookupResult.backorderOption.estimatedUnitPriceBRL,
        supplierName: lookupResult.backorderOption.supplierName,
        supplierEtaDays: lookupResult.backorderOption.estimatedEtaDays,
      });
      onFeedback({
        type: 'ok',
        text: `Cotação sob encomenda aberta para ${created.productName} (${created.sku}).`,
      });
    } catch (err) {
      onFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao abrir cotação sob encomenda.',
      });
    } finally {
      setCreatingBackorder(false);
    }
  };

  const handleDecision = async (
    id: string,
    action: BackorderDecisionAction,
    extra?: { supplierQuoteBRL?: number; supplierEtaDays?: number; managerNote?: string },
  ) => {
    setBusyBackorderId(id);
    try {
      const updated = await onDecideBackorder(id, { action, ...extra });
      const label =
        action === 'approve_supplier'
          ? 'Orçamento do fornecedor confirmado.'
          : action === 'approve_manager'
            ? 'Aval do gerente registrado — pedido aprovado!'
            : action === 'mark_notified'
              ? 'Status atualizado para cliente notificado.'
              : 'Solicitação sob encomenda recusada.';
      onFeedback({ type: 'ok', text: `${updated.productName}: ${label}` });
    } catch (err) {
      onFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao atualizar solicitação.',
      });
    } finally {
      setBusyBackorderId(null);
    }
  };

  const copyText = (id: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  const pendingCount = effectiveConfig.backorderRequests.filter(
    (r) => r.status === 'aguardando_fornecedor' || r.status === 'aguardando_gerente',
  ).length;

  return (
    <div className="space-y-6" data-testid="external-stock-tab-panel">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: API & Security Configuration */}
        <section className="xl:col-span-6 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Boxes className="w-4 h-4 text-emerald-700" />
                Conexão de Estoque Externo &amp; ERP (Tempo Real)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Consulte saldo em outro site, ERP ou servidor próprio, sugira similares disponíveis e acione sob encomenda com alçada.
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              data-testid="save-external-stock-config-btn"
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-60 shrink-0 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Salvando...' : 'Salvar conector'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="ext-stock-provider"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Tipo de Integração
              </label>
              <select
                id="ext-stock-provider"
                value={providerType}
                onChange={(e) =>
                  setProviderType(e.target.value as ExternalStockConnectorConfig['providerType'])
                }
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md"
              >
                {PROVIDER_LABELS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="ext-stock-url"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Endpoint HTTPS de Consulta (opcional para teste local)
              </label>
              <div className="flex gap-2">
                <select
                  aria-label="Método HTTP"
                  value={method}
                  onChange={(e) => setMethod(e.target.value as 'GET' | 'POST')}
                  className="w-24 px-2.5 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md"
                >
                  <option value="POST">POST</option>
                  <option value="GET">GET</option>
                </select>
                <input
                  id="ext-stock-url"
                  type="url"
                  value={apiUrl}
                  onChange={(e) => setApiUrl(e.target.value)}
                  placeholder="https://api.sualoja.com.br/v1/estoque/consulta"
                  className="flex-1 px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="ext-stock-auth-type"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Autenticação da API
              </label>
              <select
                id="ext-stock-auth-type"
                value={authType}
                onChange={(e) =>
                  setAuthType(e.target.value as ExternalStockConnectorConfig['authType'])
                }
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md"
              >
                <option value="bearer">Authorization: Bearer</option>
                <option value="api_key_header">Header API Key customizado</option>
                <option value="none">Sem autenticação</option>
              </select>
            </div>

            {authType === 'api_key_header' ? (
              <div>
                <label
                  htmlFor="ext-stock-header-name"
                  className="block text-[11px] font-medium text-slate-600 mb-1"
                >
                  Nome do Cabeçalho
                </label>
                <input
                  id="ext-stock-header-name"
                  type="text"
                  value={authHeaderName}
                  onChange={(e) => setAuthHeaderName(e.target.value)}
                  placeholder="X-Stock-API-Key"
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md"
                />
              </div>
            ) : (
              <div>
                <label
                  htmlFor="ext-stock-timeout"
                  className="block text-[11px] font-medium text-slate-600 mb-1"
                >
                  Timeout (ms) / Cache (s)
                </label>
                <div className="flex gap-2">
                  <input
                    id="ext-stock-timeout"
                    type="number"
                    min={1500}
                    max={10000}
                    step={500}
                    value={timeoutMs}
                    onChange={(e) => setTimeoutMs(Number(e.target.value) || 5000)}
                    className="w-1/2 px-2.5 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-md"
                  />
                  <input
                    aria-label="TTL do cache em segundos"
                    type="number"
                    min={10}
                    max={3600}
                    value={cacheTtlSec}
                    onChange={(e) => setCacheTtlSec(Number(e.target.value) || 60)}
                    className="w-1/2 px-2.5 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-md"
                  />
                </div>
              </div>
            )}

            {authType !== 'none' && (
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="ext-stock-token"
                    className="text-[11px] font-medium text-slate-600 flex items-center gap-1"
                  >
                    <KeyRound className="w-3 h-3 text-slate-500" />
                    Token / Chave da API (salva criptografada no servidor)
                  </label>
                  {effectiveConfig.hasAuthToken && (
                    <span className="text-[11px] font-mono text-emerald-700 flex items-center gap-2">
                      Salvo: {effectiveConfig.authTokenMasked}
                      <button
                        type="button"
                        onClick={() => void handleClearToken()}
                        className="text-red-600 hover:underline font-sans cursor-pointer"
                      >
                        Limpar
                      </button>
                    </span>
                  )}
                </div>
                <input
                  id="ext-stock-token"
                  type="password"
                  autoComplete="off"
                  value={authTokenInput}
                  onChange={(e) => setAuthTokenInput(e.target.value)}
                  placeholder={
                    effectiveConfig.hasAuthToken
                      ? 'Digite um novo token apenas se quiser substituir o atual'
                      : 'Cole o Bearer token ou API Key do seu ERP/site'
                  }
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md"
                />
              </div>
            )}
          </div>

          <div className="border-t border-slate-200 pt-4 space-y-3" data-testid="axios-storefront-fallback-section">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-emerald-700" />
                  Fallback sem API: Varredura de Loja Virtual via Axios
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Caso a API REST não esteja disponível ou configurada, o sistema varre diretamente o link da loja via Axios (JSON-LD, Shopify, WooCommerce ou vitrine HTML).
                </p>
              </div>
              {effectiveConfig.lastStorefrontScanCount !== undefined && (
                <span className="text-[11px] font-mono tabular-nums text-emerald-700 font-semibold shrink-0">
                  {effectiveConfig.lastStorefrontScanCount} item(ns)
                </span>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex-1">
                <label htmlFor="ext-stock-storefront-url" className="sr-only">
                  Link HTTPS da loja virtual para varredura via Axios
                </label>
                <input
                  id="ext-stock-storefront-url"
                  data-testid="ext-stock-storefront-url"
                  type="url"
                  value={storefrontUrl}
                  onChange={(e) => setStorefrontUrl(e.target.value)}
                  placeholder="https://www.sualoja.com.br"
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md"
                />
              </div>
              <button
                type="button"
                disabled={scanningStorefront || !onScanStorefront}
                data-testid="scan-storefront-axios-btn"
                onClick={() => void handleScanStorefront()}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md cursor-pointer disabled:opacity-60 shrink-0 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${scanningStorefront ? 'animate-spin' : ''}`} />
                {scanningStorefront ? 'Varrendo...' : 'Varrer loja (Axios)'}
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                data-testid="toggle-axios-fallback"
                checked={enableAxiosFallback}
                onChange={(e) => setEnableAxiosFallback(e.target.checked)}
                className="rounded border-slate-300 accent-emerald-700"
              />
              Usar varredura via Axios automaticamente quando a API REST estiver indisponível
            </label>

            {effectiveConfig.storefrontScannedItems &&
              effectiveConfig.storefrontScannedItems.length > 0 && (
                <div
                  data-testid="axios-scanned-preview"
                  className="rounded-md border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-600">
                    <span className="font-semibold text-slate-800">
                      Produtos capturados via Axios ({effectiveConfig.storefrontScannedItems.length})
                    </span>
                    <span className="font-mono text-slate-500">
                      {effectiveConfig.lastStorefrontScanMethod || 'axios'}
                    </span>
                  </div>
                  <div className="divide-y divide-slate-200/70 max-h-32 overflow-y-auto">
                    {effectiveConfig.storefrontScannedItems.slice(0, 6).map((item) => (
                      <button
                        key={`${item.sku}-${item.name}`}
                        type="button"
                        onClick={() => {
                          setLookupQuery(item.name);
                          setLookupMode('storefront_axios');
                        }}
                        className="w-full py-1.5 text-left flex items-center justify-between gap-2 text-[11px] hover:text-emerald-800 cursor-pointer"
                      >
                        <span className="truncate font-medium text-slate-800">{item.name}</span>
                        <span className="font-mono tabular-nums text-slate-600 shrink-0">
                          {formatBrl(item.priceBRL)} ·{' '}
                          {item.availableQty > 0 ? `${item.availableQty} un.` : 'zerado'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
          </div>

          <div className="border-t border-slate-200 pt-4 space-y-3">
            <h3 className="text-xs font-semibold text-slate-900">
              Regras de Similares, Fornecedores &amp; Aval do Gerente
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="ext-stock-supplier"
                  className="block text-[11px] font-medium text-slate-600 mb-1"
                >
                  Fornecedor Padrão para Sob Encomenda
                </label>
                <input
                  id="ext-stock-supplier"
                  type="text"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label
                  htmlFor="ext-stock-threshold"
                  className="block text-[11px] font-medium text-slate-600 mb-1"
                >
                  Exigir Aval do Gerente a partir de (R$)
                </label>
                <input
                  id="ext-stock-threshold"
                  type="number"
                  min={0}
                  max={500000}
                  step={50}
                  value={managerThreshold}
                  onChange={(e) => setManagerThreshold(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="ext-stock-supplier-webhook"
                  className="block text-[11px] font-medium text-slate-600 mb-1"
                >
                  Webhook HTTPS de Cotação com Fornecedor (opcional)
                </label>
                <input
                  id="ext-stock-supplier-webhook"
                  type="url"
                  value={supplierWebhookUrl}
                  onChange={(e) => setSupplierWebhookUrl(e.target.value)}
                  placeholder="https://fornecedor.empresa.com.br/api/cotacoes"
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="rounded border-slate-300 accent-emerald-700"
                />
                Conector ativo no agente WhatsApp
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowSimilars}
                  onChange={(e) => setAllowSimilars(e.target.checked)}
                  className="rounded border-slate-300 accent-emerald-700"
                />
                Oferecer similares em estoque automaticamente
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowBackorder}
                  onChange={(e) => setAllowBackorder(e.target.checked)}
                  className="rounded border-slate-300 accent-emerald-700"
                />
                Permitir cotação sob encomenda
              </label>
            </div>

            {effectiveConfig.lastTestMessage && (
              <div className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-3 py-2 flex items-center justify-between gap-2">
                <span>Último teste: {effectiveConfig.lastTestMessage}</span>
                <span className="font-mono text-slate-400 shrink-0">
                  {effectiveConfig.lastTestedAt
                    ? new Date(effectiveConfig.lastTestedAt).toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : ''}
                </span>
              </div>
            )}
          </div>
        </section>

        {/* Right: Real-Time Lookup Console */}
        <section className="xl:col-span-6 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <PackageSearch className="w-4 h-4 text-emerald-700" />
              Consulta em Tempo Real (Estoque, Similares &amp; Sob Encomenda)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Teste exatamente o que a IA enxerga e responde ao cliente quando um SKU está disponível ou zerado.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {QUICK_TEST_QUERIES.map((preset) => (
              <button
                key={preset.query}
                type="button"
                onClick={() => {
                  setLookupQuery(preset.query);
                  setLookupQty(preset.qty);
                  void handleLookup(preset.query, preset.qty);
                }}
                className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div className="sm:col-span-12">
              <label htmlFor="ext-lookup-mode" className="sr-only">
                Origem da consulta em tempo real
              </label>
              <select
                id="ext-lookup-mode"
                data-testid="ext-lookup-mode-select"
                value={lookupMode}
                onChange={(e) =>
                  setLookupMode(e.target.value as 'auto' | 'storefront_axios' | 'catalog_fallback')
                }
                className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-700"
              >
                <option value="auto">
                  Cascata Automática: API REST (Axios) → Loja Virtual (Axios) → Catálogo Local
                </option>
                <option value="storefront_axios">
                  Forçar Varredura Direta da Loja Virtual (Axios sem API)
                </option>
                <option value="catalog_fallback">
                  Simulação no Catálogo Local / Homologado
                </option>
              </select>
            </div>
            <div className="sm:col-span-7">
              <label htmlFor="ext-lookup-query" className="sr-only">
                SKU ou nome do produto
              </label>
              <input
                id="ext-lookup-query"
                type="text"
                value={lookupQuery}
                onChange={(e) => setLookupQuery(e.target.value)}
                placeholder="Digite SKU ou nome do produto..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="ext-lookup-qty" className="sr-only">
                Quantidade
              </label>
              <input
                id="ext-lookup-qty"
                type="number"
                min={1}
                max={999}
                value={lookupQty}
                onChange={(e) => setLookupQty(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md"
              />
            </div>
            <button
              type="button"
              disabled={lookingUp}
              data-testid="run-external-stock-lookup-btn"
              onClick={() => void handleLookup()}
              className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${lookingUp ? 'animate-spin' : ''}`} />
              {lookingUp ? 'Consultando...' : 'Consultar'}
            </button>
          </div>

          {lookupResult ? (
            <div
              data-testid="external-stock-lookup-result"
              className="space-y-3 border-t border-slate-200 pt-4"
            >
              {lookupResult.warning && (
                <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{lookupResult.warning}</span>
                </div>
              )}

              {lookupResult.matchedItem && (
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-mono text-slate-500">
                      {lookupResult.matchedItem.sku} · {lookupResult.latencyMs}ms ·{' '}
                      {lookupResult.source === 'external_api'
                        ? 'API REST (Axios)'
                        : lookupResult.source === 'storefront_axios'
                          ? `Varredura Loja Virtual (Axios${lookupResult.scanMethod ? ` · ${lookupResult.scanMethod}` : ''})`
                          : 'Catálogo / Homologado'}
                    </p>
                    <p className="text-sm font-semibold text-slate-900 mt-0.5">
                      {lookupResult.matchedItem.name}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {lookupResult.matchedItem.warehouse || lookupResult.matchedItem.category}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold font-mono tabular-nums text-slate-900">
                      {formatBrl(lookupResult.matchedItem.priceBRL)}
                    </p>
                    <p
                      className={`text-xs font-semibold mt-0.5 ${
                        lookupResult.status === 'out_of_stock'
                          ? 'text-red-700'
                          : lookupResult.status === 'low_stock'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {lookupResult.status === 'out_of_stock'
                        ? 'Estoque zerado (0 un.)'
                        : `${lookupResult.matchedItem.availableQty} un. pronta entrega`}
                    </p>
                  </div>
                </div>
              )}

              {lookupResult.similars.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-900">
                    Similares Disponíveis em Estoque ({lookupResult.similars.length})
                  </h3>
                  <div className="space-y-2">
                    {lookupResult.similars.map((sim) => (
                      <div
                        key={sim.sku}
                        className="rounded-md border border-emerald-200 bg-emerald-50/40 px-3 py-2 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {sim.name}
                          </p>
                          <p className="text-[11px] text-slate-600 truncate">
                            {sim.matchReason || sim.warehouse || sim.category}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-xs font-bold font-mono tabular-nums text-slate-900">
                            {formatBrl(sim.priceBRL)}
                          </p>
                          <p className="text-[11px] font-medium text-emerald-700 tabular-nums">
                            {sim.availableQty} em estoque
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {lookupResult.backorderOption.eligible && (
                <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Truck className="w-4 h-4 text-indigo-700" />
                      <span className="text-xs font-semibold text-slate-900">
                        Opção Sob Encomenda · {lookupResult.backorderOption.supplierName}
                      </span>
                    </div>
                    <span className="text-xs font-bold font-mono tabular-nums text-indigo-900">
                      {formatBrl(lookupResult.backorderOption.estimatedTotalBRL)} ·{' '}
                      {lookupResult.backorderOption.estimatedEtaDays}d úteis
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-700">
                    {lookupResult.backorderOption.reason}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      aria-label="Nome do cliente para cotação"
                      value={customerNameInput}
                      onChange={(e) => setCustomerNameInput(e.target.value)}
                      placeholder="Nome do cliente"
                      className="flex-1 min-w-[140px] px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                    />
                    <button
                      type="button"
                      disabled={creatingBackorder}
                      data-testid="open-backorder-quote-btn"
                      onClick={() => void handleOpenBackorderFromLookup()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-md cursor-pointer disabled:opacity-60"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {creatingBackorder ? 'Abrindo...' : 'Abrir cotação sob encomenda'}
                    </button>
                  </div>
                </div>
              )}

              <div className="rounded-lg border border-slate-200 bg-slate-950 text-slate-100 p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-emerald-400">
                    Resposta sugerida pelo agente no WhatsApp
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText('lookup-reply', lookupResult.whatsappSuggestedReply)}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white cursor-pointer"
                  >
                    {copiedId === 'lookup-reply' ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    {copiedId === 'lookup-reply' ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
                <p className="text-xs leading-relaxed whitespace-pre-line text-slate-200">
                  {lookupResult.whatsappSuggestedReply}
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center space-y-1.5">
              <p className="text-xs font-semibold text-slate-800">
                Clique em um dos atalhos acima ou informe um SKU para testar
              </p>
              <p className="text-[11px] text-slate-500">
                Quando o item estiver zerado, o motor lista similares disponíveis e calcula automaticamente o fluxo sob encomenda com fornecedor e aval do gerente.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Bottom: Supplier Quote & Manager Approval Queue */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              Fila de Orçamentos com Fornecedores &amp; Aval do Gerente
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pedidos sob encomenda só são liberados para o cliente após aprovação do orçamento do fornecedor e, acima da alçada ({formatBrl(effectiveConfig.managerApprovalThresholdBRL)}), aval da gerência.
            </p>
          </div>
          <div className="text-xs font-semibold font-mono tabular-nums text-slate-700">
            {pendingCount} pendente(s) · {effectiveConfig.backorderRequests.length} no histórico
          </div>
        </div>

        <div className="space-y-3" data-testid="backorder-approval-queue">
          {effectiveConfig.backorderRequests.map((req, index) => {
            const meta = STATUS_META[req.status];
            const unitPrice = req.supplierQuoteBRL ?? req.estimatedUnitPriceBRL;
            const total = unitPrice * req.quantity;
            const busy = busyBackorderId === req.id;

            return (
              <article
                key={req.id}
                data-testid={`backorder-row-${index}`}
                data-status={req.status}
                className="rounded-lg border border-slate-200 p-4 space-y-3 bg-slate-50/40"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono font-semibold text-slate-500">
                        {req.sku}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${meta.colorClass}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {req.quantity}x {req.productName}
                    </h3>
                    <p className="text-xs text-slate-600">
                      Cliente: <strong className="font-semibold text-slate-800">{req.customerName}</strong> ·
                      Fornecedor: {req.supplierName} · Prazo: {req.supplierEtaDays} dias úteis
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold font-mono tabular-nums text-slate-900">
                      {formatBrl(total)}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {formatBrl(unitPrice)} / un.
                      {req.requiresManagerApproval ? ' · Exige aval do gerente' : ' · Alçada direta'}
                    </p>
                  </div>
                </div>

                <div className="rounded-md bg-white border border-slate-200 px-3 py-2 flex items-start justify-between gap-3">
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {req.whatsappReplyPreview}
                  </p>
                  <button
                    type="button"
                    onClick={() => copyText(req.id, req.whatsappReplyPreview)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 shrink-0 cursor-pointer"
                  >
                    {copiedId === req.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedId === req.id ? 'Copiado' : 'Copiar msg'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  {req.status === 'aguardando_fornecedor' && (
                    <button
                      type="button"
                      disabled={busy}
                      data-testid={`approve-supplier-btn-${index}`}
                      onClick={() => void handleDecision(req.id, 'approve_supplier')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-60"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Aprovar orçamento do fornecedor
                    </button>
                  )}

                  {(req.status === 'aguardando_gerente' ||
                    (req.status === 'aguardando_fornecedor' && req.requiresManagerApproval)) && (
                    <button
                      type="button"
                      disabled={busy}
                      data-testid={`approve-manager-btn-${index}`}
                      onClick={() => void handleDecision(req.id, 'approve_manager')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-md cursor-pointer disabled:opacity-60"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Dar aval do gerente
                    </button>
                  )}

                  {req.status === 'aprovado' && (
                    <button
                      type="button"
                      disabled={busy}
                      data-testid={`notify-client-btn-${index}`}
                      onClick={() => void handleDecision(req.id, 'mark_notified')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 rounded-md cursor-pointer disabled:opacity-60"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Marcar cliente notificado
                    </button>
                  )}

                  {req.status !== 'recusado' && req.status !== 'cliente_notificado' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleDecision(req.id, 'reject', {
                          managerNote: 'Prazo ou custo fora da política comercial',
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 bg-white hover:bg-red-50 border border-red-200 rounded-md cursor-pointer disabled:opacity-60"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Recusar
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
