import React, { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  Boxes,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Globe,
  KeyRound,
  PackageSearch,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Trash2,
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
import {
  computeExternalStockSummary,
  downloadCsvFile,
  exportBackordersToCsv,
  exportScannedStockToCsv,
  filterBackorderRequests,
  filterScannedStockItems,
  type BackorderStatusFilter,
  type BulkBackorderAction,
  type ScannedStockFilter,
} from '../../shared/integrationsHardening';
import {
  buildSupplierWinnerNotification,
  groupAndRankSupplierQuotes,
} from '../../shared/supplierQuotes';
import { safeCopyToClipboard } from '../utils/clipboard';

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
  onBulkBackorders?: (payload: {
    ids: string[];
    action: BulkBackorderAction;
    managerNote?: string;
  }) => Promise<number>;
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
    colorClass:
      'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800',
  },
  aguardando_gerente: {
    label: 'Aguardando aval do gerente',
    colorClass:
      'text-indigo-800 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-800',
  },
  aprovado: {
    label: 'Aprovado para envio ao cliente',
    colorClass:
      'text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800',
  },
  cliente_notificado: {
    label: 'Cliente notificado no WhatsApp',
    colorClass:
      'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700',
  },
  recusado: {
    label: 'Recusado',
    colorClass:
      'text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800',
  },
};

const BACKORDER_FILTERS: Array<{ id: BackorderStatusFilter; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'pendentes', label: 'Pendentes' },
  { id: 'aguardando_fornecedor', label: 'Fornecedor' },
  { id: 'aguardando_gerente', label: 'Gerente' },
  { id: 'aprovado', label: 'Aprovados' },
  { id: 'cliente_notificado', label: 'Notificados' },
  { id: 'recusado', label: 'Recusados' },
];

const SCANNED_FILTERS: Array<{ id: ScannedStockFilter; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'em_estoque', label: 'Em estoque' },
  { id: 'baixo', label: 'Baixo (1–3)' },
  { id: 'zerado', label: 'Zerados' },
];

const BULK_ACTION_LABELS: Record<BulkBackorderAction, string> = {
  approve_supplier: 'Aprovar orçamento do fornecedor',
  approve_manager: 'Registrar aval do gerente',
  mark_notified: 'Marcar clientes notificados',
  reject: 'Recusar solicitações',
  delete: 'Excluir solicitações',
};

type PendingInlineConfirm =
  | { kind: 'clear_token' }
  | { kind: 'single_reject'; item: BackorderApprovalRequest }
  | { kind: 'bulk'; action: BulkBackorderAction; ids: string[] };

const INPUT_CLASS =
  'w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/30';

export const ExternalStockConnectorTab: React.FC<ExternalStockConnectorTabProps> = ({
  externalStock,
  companyName = 'Sua Empresa',
  onSaveConfig,
  onScanStorefront,
  onLookupStock,
  onCreateBackorder,
  onDecideBackorder,
  onBulkBackorders,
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
  const [busyBulk, setBusyBulk] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [scannedSearch, setScannedSearch] = useState('');
  const [scannedFilter, setScannedFilter] = useState<ScannedStockFilter>('todos');
  const [backorderSearch, setBackorderSearch] = useState('');
  const [backorderFilter, setBackorderFilter] = useState<BackorderStatusFilter>('todos');
  const [selectedBackorderIds, setSelectedBackorderIds] = useState<string[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<PendingInlineConfirm | null>(null);
  const prefersReducedMotion = useReducedMotion();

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

  useEffect(() => {
    const validIds = new Set(effectiveConfig.backorderRequests.map((r) => r.id));
    setSelectedBackorderIds((prev) => prev.filter((id) => validIds.has(id)));
  }, [effectiveConfig.backorderRequests]);

  const summary = useMemo(
    () => computeExternalStockSummary(effectiveConfig),
    [effectiveConfig],
  );

  const scannedItems = useMemo(
    () => effectiveConfig.storefrontScannedItems ?? [],
    [effectiveConfig.storefrontScannedItems],
  );

  const filteredScannedItems = useMemo(
    () =>
      filterScannedStockItems(scannedItems, {
        search: scannedSearch,
        stockStatus: scannedFilter,
      }),
    [scannedItems, scannedSearch, scannedFilter],
  );

  const filteredBackorders = useMemo(
    () =>
      filterBackorderRequests(effectiveConfig.backorderRequests, {
        search: backorderSearch,
        status: backorderFilter,
      }),
    [effectiveConfig.backorderRequests, backorderSearch, backorderFilter],
  );

  const comparisonGroups = useMemo(
    () =>
      groupAndRankSupplierQuotes(effectiveConfig.backorderRequests).filter(
        (group) => group.quotes.length > 1,
      ),
    [effectiveConfig.backorderRequests],
  );

  const visibleSelectedIds = useMemo(() => {
    const visibleSet = new Set(filteredBackorders.map((r) => r.id));
    return selectedBackorderIds.filter((id) => visibleSet.has(id));
  }, [filteredBackorders, selectedBackorderIds]);

  const allVisibleSelected =
    filteredBackorders.length > 0 && visibleSelectedIds.length === filteredBackorders.length;

  const toggleSelectBackorder = (id: string) => {
    setSelectedBackorderIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(filteredBackorders.map((r) => r.id));
      setSelectedBackorderIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const merged = new Set([...selectedBackorderIds, ...filteredBackorders.map((r) => r.id)]);
      setSelectedBackorderIds(Array.from(merged));
    }
  };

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
      setPendingConfirm(null);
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
      setPendingConfirm(null);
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

  const handleExecuteBulk = async (action: BulkBackorderAction, ids: string[]) => {
    if (!onBulkBackorders || ids.length === 0) return;
    setBusyBulk(true);
    try {
      const managerNote =
        action === 'reject' ? 'Recusado em lote pela política comercial' : undefined;
      const count = await onBulkBackorders({ ids, action, managerNote });
      setPendingConfirm(null);
      setSelectedBackorderIds((prev) => prev.filter((id) => !ids.includes(id)));
      onFeedback({
        type: 'ok',
        text: `${BULK_ACTION_LABELS[action]} concluído para ${count} solicitação(ões).`,
      });
    } catch (err) {
      onFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao executar ação em lote.',
      });
    } finally {
      setBusyBulk(false);
    }
  };

  const handleConfirmInlineAction = async () => {
    if (!pendingConfirm) return;
    if (pendingConfirm.kind === 'clear_token') {
      await handleClearToken();
    } else if (pendingConfirm.kind === 'single_reject') {
      await handleDecision(pendingConfirm.item.id, 'reject', {
        managerNote: 'Prazo ou custo fora da política comercial',
      });
    } else if (pendingConfirm.kind === 'bulk') {
      await handleExecuteBulk(pendingConfirm.action, pendingConfirm.ids);
    }
  };

  const copyText = async (id: string, text: string) => {
    const ok = await safeCopyToClipboard(text);
    if (!ok) {
      onFeedback({
        type: 'err',
        text: 'Não foi possível copiar automaticamente. Selecione o texto e use Ctrl+C.',
      });
      return;
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  const handleExportScannedCsv = () => {
    if (filteredScannedItems.length === 0) {
      onFeedback({ type: 'err', text: 'Nenhum item varrido corresponde ao filtro atual para exportar.' });
      return;
    }
    downloadCsvFile(
      'estoque-externo-itens-varridos.csv',
      exportScannedStockToCsv(filteredScannedItems),
    );
    onFeedback({
      type: 'ok',
      text: `Exportados ${filteredScannedItems.length} produto(s) em CSV seguro.`,
    });
  };

  const handleExportBackordersCsv = () => {
    if (filteredBackorders.length === 0) {
      onFeedback({ type: 'err', text: 'Nenhuma cotação sob encomenda corresponde ao filtro atual.' });
      return;
    }
    downloadCsvFile(
      'estoque-externo-cotacoes.csv',
      exportBackordersToCsv(filteredBackorders),
    );
    onFeedback({
      type: 'ok',
      text: `Exportadas ${filteredBackorders.length} cotação(ões) em CSV seguro.`,
    });
  };

  return (
    <div className="space-y-5" data-testid="external-stock-tab-panel">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3" data-testid="external-stock-summary-strip">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">SKUs varridos</p>
          <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
            {summary.scannedCount}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
            {summary.inStockCount} em estoque
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Baixo / zerado</p>
          <p className="text-lg font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">
            {summary.lowStockCount + summary.outOfStockCount}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
            {summary.outOfStockCount} zerado(s) · {summary.lowStockCount} baixo(s)
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Cotações pendentes</p>
          <p className="text-lg font-bold font-mono tabular-nums text-indigo-700 dark:text-indigo-400 mt-0.5">
            {summary.pendingBackorders}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
            {summary.approvedBackorders} aprovada(s) · {summary.totalBackorders} total
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Valor pendente</p>
          <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5 truncate">
            {formatBrl(summary.pendingValueBRL)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
            Alçada: {formatBrl(effectiveConfig.managerApprovalThresholdBRL)}
          </p>
        </div>
      </div>

      {/* Inline explicit confirmation alertdialog */}
      {pendingConfirm && (
        <div
          role="alertdialog"
          aria-modal="false"
          data-testid="external-stock-inline-confirm"
          className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-950 dark:text-amber-100">
              {pendingConfirm.kind === 'clear_token' && (
                <>
                  <strong className="font-semibold">Remover credencial salva?</strong> A chave da API será apagada do cofre criptografado e chamadas autenticadas deixarão de funcionar até novo cadastro.
                </>
              )}
              {pendingConfirm.kind === 'single_reject' && (
                <>
                  <strong className="font-semibold">Recusar cotação de {pendingConfirm.item.productName}?</strong> Esta solicitação ({pendingConfirm.item.sku}) será marcada como recusada.
                </>
              )}
              {pendingConfirm.kind === 'bulk' && (
                <>
                  <strong className="font-semibold">Confirmar ação em lote:</strong> {BULK_ACTION_LABELS[pendingConfirm.action]} para{' '}
                  <span className="font-mono tabular-nums font-bold">{pendingConfirm.ids.length}</span> solicitação(ões) selecionada(s).
                  {pendingConfirm.action === 'delete' && ' Esta ação não pode ser desfeita.'}
                </>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={saving || busyBulk || Boolean(busyBackorderId)}
              onClick={() => setPendingConfirm(null)}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              Cancelar
            </button>
            <button
              type="button"
              data-testid="external-stock-inline-confirm-submit"
              disabled={saving || busyBulk || Boolean(busyBackorderId)}
              onClick={() => void handleConfirmInlineAction()}
              className={`px-3 py-1.5 text-xs font-semibold text-white rounded-md cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                pendingConfirm.kind === 'clear_token' ||
                pendingConfirm.kind === 'single_reject' ||
                (pendingConfirm.kind === 'bulk' &&
                  (pendingConfirm.action === 'delete' || pendingConfirm.action === 'reject'))
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-emerald-700 hover:bg-emerald-800'
              }`}
            >
              Confirmar
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: API & Security Configuration */}
        <section className="xl:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Boxes className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                Conexão de Estoque Externo &amp; ERP (Tempo Real)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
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
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Tipo de Integração
              </label>
              <select
                id="ext-stock-provider"
                value={providerType}
                onChange={(e) =>
                  setProviderType(e.target.value as ExternalStockConnectorConfig['providerType'])
                }
                className={INPUT_CLASS}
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
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Endpoint HTTPS de Consulta (opcional para teste local)
              </label>
              <div className="flex gap-2">
                <select
                  aria-label="Método HTTP"
                  value={method}
                  onChange={(e) => setMethod(e.target.value as 'GET' | 'POST')}
                  className="w-24 px-2.5 py-2 text-xs font-mono bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-md"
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
                  className={`${INPUT_CLASS} flex-1 font-mono`}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="ext-stock-auth-type"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Autenticação da API
              </label>
              <select
                id="ext-stock-auth-type"
                value={authType}
                onChange={(e) =>
                  setAuthType(e.target.value as ExternalStockConnectorConfig['authType'])
                }
                className={INPUT_CLASS}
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
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
                >
                  Nome do Cabeçalho
                </label>
                <input
                  id="ext-stock-header-name"
                  type="text"
                  value={authHeaderName}
                  onChange={(e) => setAuthHeaderName(e.target.value)}
                  placeholder="X-Stock-API-Key"
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>
            ) : (
              <div>
                <label
                  htmlFor="ext-stock-timeout"
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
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
                    className="w-1/2 px-2.5 py-2 text-xs font-mono tabular-nums bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                  <input
                    aria-label="TTL do cache em segundos"
                    type="number"
                    min={10}
                    max={3600}
                    value={cacheTtlSec}
                    onChange={(e) => setCacheTtlSec(Number(e.target.value) || 60)}
                    className="w-1/2 px-2.5 py-2 text-xs font-mono tabular-nums bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
              </div>
            )}

            {authType !== 'none' && (
              <div className="sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="ext-stock-token"
                    className="text-[11px] font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1"
                  >
                    <KeyRound className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                    Token / Chave da API (salva criptografada no servidor)
                  </label>
                  {effectiveConfig.hasAuthToken && (
                    <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
                      Salvo: {effectiveConfig.authTokenMasked}
                      <button
                        type="button"
                        data-testid="clear-ext-stock-token-btn"
                        onClick={() => setPendingConfirm({ kind: 'clear_token' })}
                        className="text-red-600 dark:text-red-400 hover:underline font-sans cursor-pointer"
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
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>
            )}
          </div>

          <div
            className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3"
            data-testid="axios-storefront-fallback-section"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  Fallback sem API: Varredura de Loja Virtual via Axios
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Caso a API REST não esteja disponível ou configurada, o sistema varre diretamente o link da loja via Axios (JSON-LD, Shopify, WooCommerce ou vitrine HTML).
                </p>
              </div>
              {effectiveConfig.lastStorefrontScanCount !== undefined && (
                <span className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold shrink-0">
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
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>
              <button
                type="button"
                disabled={scanningStorefront || !onScanStorefront}
                data-testid="scan-storefront-axios-btn"
                onClick={() => void handleScanStorefront()}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer disabled:opacity-60 shrink-0 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${scanningStorefront ? 'animate-spin' : ''}`} />
                {scanningStorefront ? 'Varrendo...' : 'Varrer loja (Axios)'}
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                data-testid="toggle-axios-fallback"
                checked={enableAxiosFallback}
                onChange={(e) => setEnableAxiosFallback(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-600 accent-emerald-700"
              />
              Usar varredura via Axios automaticamente quando a API REST estiver indisponível
            </label>

            {scannedItems.length > 0 && (
              <div
                data-testid="axios-scanned-preview"
                className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                  <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                    Produtos capturados ({filteredScannedItems.length}/{scannedItems.length})
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-slate-500 dark:text-slate-400">
                      {effectiveConfig.lastStorefrontScanMethod || 'axios'}
                    </span>
                    <button
                      type="button"
                      onClick={handleExportScannedCsv}
                      data-testid="export-scanned-csv-btn"
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3 h-3" />
                      CSV
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={scannedSearch}
                      onChange={(e) => setScannedSearch(e.target.value)}
                      placeholder="Buscar SKU, nome ou depósito..."
                      aria-label="Buscar produtos varridos"
                      className="w-full pl-8 pr-2.5 py-1.5 text-[11px] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {SCANNED_FILTERS.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setScannedFilter(f.id)}
                        className={`px-2 py-1 text-[11px] font-medium rounded border cursor-pointer whitespace-nowrap shrink-0 ${
                          scannedFilter === f.id
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredScannedItems.length === 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center py-3">
                    Nenhum item varrido corresponde ao filtro aplicado.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200/70 dark:divide-slate-800 max-h-40 overflow-y-auto">
                    {filteredScannedItems.map((item) => (
                      <button
                        key={`${item.sku}-${item.name}`}
                        type="button"
                        onClick={() => {
                          setLookupQuery(item.name);
                          setLookupMode('storefront_axios');
                        }}
                        className="w-full py-1.5 text-left flex items-center justify-between gap-2 text-[11px] hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer"
                      >
                        <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                          {item.name}
                        </span>
                        <span
                          className={`font-mono tabular-nums shrink-0 ${
                            item.availableQty <= 0
                              ? 'text-red-600 dark:text-red-400'
                              : item.availableQty <= 3
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {formatBrl(item.priceBRL)} ·{' '}
                          {item.availableQty > 0 ? `${item.availableQty} un.` : 'zerado'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Regras de Similares, Fornecedores &amp; Aval do Gerente
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="ext-stock-supplier"
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
                >
                  Fornecedor Padrão para Sob Encomenda
                </label>
                <input
                  id="ext-stock-supplier"
                  type="text"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label
                  htmlFor="ext-stock-threshold"
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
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
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="ext-stock-supplier-webhook"
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
                >
                  Webhook HTTPS de Cotação com Fornecedor (opcional)
                </label>
                <input
                  id="ext-stock-supplier-webhook"
                  type="url"
                  value={supplierWebhookUrl}
                  onChange={(e) => setSupplierWebhookUrl(e.target.value)}
                  placeholder="https://fornecedor.empresa.com.br/api/cotacoes"
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600 accent-emerald-700"
                />
                Conector ativo no agente WhatsApp
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowSimilars}
                  onChange={(e) => setAllowSimilars(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600 accent-emerald-700"
                />
                Oferecer similares em estoque automaticamente
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowBackorder}
                  onChange={(e) => setAllowBackorder(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600 accent-emerald-700"
                />
                Permitir cotação sob encomenda
              </label>
            </div>

            {effectiveConfig.lastTestMessage && (
              <div className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-700 rounded-md px-3 py-2 flex items-center justify-between gap-2">
                <span className="truncate">Último teste: {effectiveConfig.lastTestMessage}</span>
                <span className="font-mono text-slate-400 dark:text-slate-500 shrink-0 tabular-nums">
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
        <section className="xl:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <PackageSearch className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              Consulta em Tempo Real (Estoque, Similares &amp; Sob Encomenda)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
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
                className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer whitespace-nowrap"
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
                className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200"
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
                className={INPUT_CLASS}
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
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>
            <button
              type="button"
              disabled={lookingUp}
              data-testid="run-external-stock-lookup-btn"
              onClick={() => void handleLookup()}
              className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-emerald-700 hover:bg-slate-800 dark:hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${lookingUp ? 'animate-spin' : ''}`} />
              {lookingUp ? 'Consultando...' : 'Consultar'}
            </button>
          </div>

          {lookupResult ? (
            <div
              data-testid="external-stock-lookup-result"
              className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-4"
            >
              {lookupResult.warning && (
                <div className="text-[11px] text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-md px-3 py-2 flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{lookupResult.warning}</span>
                </div>
              )}

              {lookupResult.matchedItem && (
                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {lookupResult.matchedItem.sku} · {lookupResult.latencyMs}ms ·{' '}
                      {lookupResult.source === 'external_api'
                        ? 'API REST (Axios)'
                        : lookupResult.source === 'storefront_axios'
                          ? `Varredura Loja Virtual (Axios${lookupResult.scanMethod ? ` · ${lookupResult.scanMethod}` : ''})`
                          : 'Catálogo / Homologado'}
                    </p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      {lookupResult.matchedItem.name}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {lookupResult.matchedItem.warehouse || lookupResult.matchedItem.category}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatBrl(lookupResult.matchedItem.priceBRL)}
                    </p>
                    <p
                      className={`text-xs font-semibold mt-0.5 ${
                        lookupResult.status === 'out_of_stock'
                          ? 'text-red-700 dark:text-red-400'
                          : lookupResult.status === 'low_stock'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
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
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Similares Disponíveis em Estoque ({lookupResult.similars.length})
                  </h3>
                  <div className="space-y-2">
                    {lookupResult.similars.map((sim) => (
                      <div
                        key={sim.sku}
                        className="rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/30 px-3 py-2 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {sim.name}
                          </p>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                            {sim.matchReason || sim.warehouse || sim.category}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-xs font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {formatBrl(sim.priceBRL)}
                          </p>
                          <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {sim.availableQty} em estoque
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {lookupResult.backorderOption.eligible && (
                <div className="rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 dark:bg-indigo-950/30 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Truck className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Opção Sob Encomenda · {lookupResult.backorderOption.supplierName}
                      </span>
                    </div>
                    <span className="text-xs font-bold font-mono tabular-nums text-indigo-900 dark:text-indigo-300">
                      {formatBrl(lookupResult.backorderOption.estimatedTotalBRL)} ·{' '}
                      {lookupResult.backorderOption.estimatedEtaDays}d úteis
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-700 dark:text-slate-300">
                    {lookupResult.backorderOption.reason}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      aria-label="Nome do cliente para cotação"
                      value={customerNameInput}
                      onChange={(e) => setCustomerNameInput(e.target.value)}
                      placeholder="Nome do cliente"
                      className="flex-1 min-w-[140px] px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-md"
                    />
                    <button
                      type="button"
                      disabled={creatingBackorder}
                      data-testid="open-backorder-quote-btn"
                      onClick={() => void handleOpenBackorderFromLookup()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-md cursor-pointer disabled:opacity-60 whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {creatingBackorder ? 'Abrindo...' : 'Abrir cotação sob encomenda'}
                    </button>
                  </div>
                </div>
              )}

              <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-950 text-slate-100 p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-emerald-400">
                    Resposta sugerida pelo agente no WhatsApp
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText('lookup-reply', lookupResult.whatsappSuggestedReply)}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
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
            <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/40 p-6 text-center space-y-1.5">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Clique em um dos atalhos acima ou informe um SKU para testar
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Quando o item estiver zerado, o motor lista similares disponíveis e calcula automaticamente o fluxo sob encomenda com fornecedor e aval do gerente.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Bottom: Supplier Quote & Manager Approval Queue */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              Fila de Orçamentos com Fornecedores &amp; Aval do Gerente
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Pedidos sob encomenda só são liberados após aprovação do fornecedor e, acima da alçada ({formatBrl(effectiveConfig.managerApprovalThresholdBRL)}), aval da gerência.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold font-mono tabular-nums text-slate-700 dark:text-slate-300">
              {summary.pendingBackorders} pendente(s) · {summary.totalBackorders} total
            </span>
            <button
              type="button"
              data-testid="export-backorders-csv-btn"
              onClick={handleExportBackordersCsv}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
          </div>
        </div>

        {/* Search + Quick Filters */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              data-testid="backorder-search-input"
              value={backorderSearch}
              onChange={(e) => setBackorderSearch(e.target.value)}
              placeholder="Buscar SKU, produto, cliente ou fornecedor..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {BACKORDER_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                data-testid={`backorder-filter-${f.id}`}
                onClick={() => setBackorderFilter(f.id)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md border cursor-pointer whitespace-nowrap shrink-0 ${
                  backorderFilter === f.id
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Select-all & Bulk Action Bar */}
        {onBulkBackorders && filteredBackorders.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3 py-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                data-testid="backorder-select-all-checkbox"
                checked={allVisibleSelected}
                onChange={toggleSelectAllVisible}
                className="rounded border-slate-300 dark:border-slate-600 accent-emerald-700"
              />
              {visibleSelectedIds.length > 0
                ? `${visibleSelectedIds.length} selecionada(s)`
                : `Selecionar todas (${filteredBackorders.length})`}
            </label>

            {visibleSelectedIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5" data-testid="backorder-bulk-actions">
                <button
                  type="button"
                  disabled={busyBulk}
                  onClick={() =>
                    setPendingConfirm({
                      kind: 'bulk',
                      action: 'approve_supplier',
                      ids: visibleSelectedIds,
                    })
                  }
                  className="px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  Aprovar fornecedor
                </button>
                <button
                  type="button"
                  disabled={busyBulk}
                  onClick={() =>
                    setPendingConfirm({
                      kind: 'bulk',
                      action: 'approve_manager',
                      ids: visibleSelectedIds,
                    })
                  }
                  className="px-2.5 py-1 text-[11px] font-semibold text-indigo-800 dark:text-indigo-200 bg-white dark:bg-slate-800 border border-indigo-300 dark:border-indigo-700 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  Aval gerente
                </button>
                <button
                  type="button"
                  disabled={busyBulk}
                  onClick={() =>
                    setPendingConfirm({
                      kind: 'bulk',
                      action: 'mark_notified',
                      ids: visibleSelectedIds,
                    })
                  }
                  className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 rounded cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  Notificar cliente
                </button>
                <button
                  type="button"
                  disabled={busyBulk}
                  onClick={() =>
                    setPendingConfirm({
                      kind: 'bulk',
                      action: 'reject',
                      ids: visibleSelectedIds,
                    })
                  }
                  className="px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-200 bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/50 rounded cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  Recusar
                </button>
                <button
                  type="button"
                  disabled={busyBulk}
                  data-testid="backorder-bulk-delete-btn"
                  onClick={() =>
                    setPendingConfirm({
                      kind: 'bulk',
                      action: 'delete',
                      ids: visibleSelectedIds,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-red-700 dark:text-red-300 bg-white dark:bg-slate-800 border border-red-300 dark:border-red-700 hover:bg-red-50 dark:hover:bg-red-950/50 rounded cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <Trash2 className="w-3 h-3" />
                  Excluir
                </button>
              </div>
            )}
          </div>
        )}

        {comparisonGroups.length > 0 && (
          <div
            data-testid="external-stock-sku-comparison"
            className="space-y-3 pb-4 border-b border-slate-200 dark:border-slate-800"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Comparativo por SKU ({comparisonGroups.length})
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Ranking automático por preço e prazo de entrega
              </span>
            </div>

            <div className={`grid gap-3 ${comparisonGroups.length > 1 ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'}`}>
              {comparisonGroups.map((group) => (
                <div
                  key={group.sku}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-3 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200 truncate">
                        {group.sku}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                        {group.productName}
                      </p>
                    </div>
                    {group.savingsBRL > 0 && (
                      <span className="shrink-0 text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded">
                        Economia {formatBrl(group.savingsBRL)}
                      </span>
                    )}
                  </div>

                  <ul className="space-y-2">
                    {group.quotes.map((ranked, idx) => {
                      const req = ranked.request;
                      const busy = busyBackorderId === req.id || busyBulk;
                      return (
                        <motion.li
                          key={req.id}
                          data-testid={`ext-comparison-card-${req.id}`}
                          initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                          transition={{
                            duration: 0.28,
                            delay: prefersReducedMotion ? 0 : Math.min(idx * 0.06, 0.24),
                            ease: [0.22, 1, 0.36, 1],
                            y: { duration: 0.18, ease: 'easeOut' },
                          }}
                          className={`rounded-lg border p-2.5 space-y-1.5 transition-[box-shadow,border-color] duration-200 ease-out hover:shadow-md dark:hover:shadow-black/40 motion-reduce:transition-none ${
                            ranked.isRecommended
                              ? 'border-emerald-300 hover:border-emerald-400 dark:border-emerald-700 dark:hover:border-emerald-500 bg-white dark:bg-slate-900'
                              : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-600 bg-white/80 dark:bg-slate-900/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {req.supplierName}
                            </span>
                            <span className="text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                              {formatBrl(ranked.effectiveUnitPriceBRL)}/un.
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <div className="flex flex-wrap gap-1 font-semibold">
                              {ranked.isRecommended && (
                                <span className="text-[10px] text-emerald-800 dark:text-emerald-300 bg-emerald-100/80 dark:bg-emerald-900/50 px-1.5 py-0.5 rounded">
                                  Melhor opção
                                </span>
                              )}
                              {ranked.isBestPrice && (
                                <span className="text-[10px] text-sky-800 dark:text-sky-300 bg-sky-100/80 dark:bg-sky-900/50 px-1.5 py-0.5 rounded">
                                  Menor preço
                                </span>
                              )}
                              {ranked.isFastest && (
                                <span className="text-[10px] text-amber-800 dark:text-amber-300 bg-amber-100/80 dark:bg-amber-900/50 px-1.5 py-0.5 rounded">
                                  Mais rápido
                                </span>
                              )}
                              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                ~{req.supplierEtaDays}d úteis
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              {req.status === 'aprovado' ? (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={async () => {
                                    await handleDecision(req.id, 'mark_notified');
                                    await copyText(
                                      `winner-${req.id}`,
                                      buildSupplierWinnerNotification(req),
                                    );
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer disabled:opacity-60"
                                >
                                  <Send className="w-3 h-3" />
                                  Avisar cliente
                                </button>
                              ) : (
                                (req.status === 'aguardando_fornecedor' ||
                                  req.status === 'aguardando_gerente') && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleDecision(req.id, 'approve_manager')}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-700 rounded cursor-pointer disabled:opacity-60"
                                  >
                                    <ShieldCheck className="w-3 h-3" />
                                    Aprovar
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        </motion.li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-3" data-testid="backorder-approval-queue">
          {filteredBackorders.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/40 p-6 text-center space-y-2">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {effectiveConfig.backorderRequests.length === 0
                  ? 'Nenhuma cotação sob encomenda registrada ainda.'
                  : 'Nenhuma solicitação encontrada para os filtros aplicados.'}
              </p>
              {(backorderSearch || backorderFilter !== 'todos') && (
                <button
                  type="button"
                  onClick={() => {
                    setBackorderSearch('');
                    setBackorderFilter('todos');
                  }}
                  className="px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Limpar filtros
                </button>
              )}
            </div>
          ) : (
            filteredBackorders.map((req, index) => {
              const meta = STATUS_META[req.status];
              const unitPrice = req.supplierQuoteBRL ?? req.estimatedUnitPriceBRL;
              const total = unitPrice * req.quantity;
              const busy = busyBackorderId === req.id || busyBulk;
              const isSelected = selectedBackorderIds.includes(req.id);

              return (
                <article
                  key={req.id}
                  data-testid={`backorder-row-${index}`}
                  data-status={req.status}
                  className={`rounded-lg border p-4 space-y-3 transition-colors ${
                    isSelected
                      ? 'border-emerald-400 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/50'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {onBulkBackorders && (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectBackorder(req.id)}
                          aria-label={`Selecionar cotação ${req.sku} de ${req.customerName}`}
                          className="mt-1 rounded border-slate-300 dark:border-slate-600 accent-emerald-700 shrink-0"
                        />
                      )}
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                            {req.sku}
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${meta.colorClass}`}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {req.quantity}x {req.productName}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          Cliente:{' '}
                          <strong className="font-semibold text-slate-800 dark:text-slate-200">
                            {req.customerName}
                          </strong>{' '}
                          · Fornecedor: {req.supplierName} · Prazo: {req.supplierEtaDays} dias úteis
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatBrl(total)}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatBrl(unitPrice)} / un.
                        {req.requiresManagerApproval ? ' · Exige aval do gerente' : ' · Alçada direta'}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 flex items-start justify-between gap-3">
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      {req.whatsappReplyPreview}
                    </p>
                    <button
                      type="button"
                      onClick={() => void copyText(req.id, req.whatsappReplyPreview)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white shrink-0 cursor-pointer whitespace-nowrap"
                    >
                      {copiedId === req.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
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
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-60 whitespace-nowrap"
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
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-md cursor-pointer disabled:opacity-60 whitespace-nowrap"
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
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded-md cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Marcar cliente notificado
                      </button>
                    )}

                    {req.status !== 'recusado' && req.status !== 'cliente_notificado' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setPendingConfirm({ kind: 'single_reject', item: req })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-400 bg-white dark:bg-slate-900 hover:bg-red-50 dark:hover:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-md cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Recusar
                      </button>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
