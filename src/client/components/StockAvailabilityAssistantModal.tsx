import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  PackageCheck,
  PackageSearch,
  PackageX,
  Plus,
  RefreshCw,
  Search,
  Send,
  Server,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import type { Lead } from '../../shared/consortium';
import {
  createDefaultExternalStockConfig,
  formatBrl,
  type BackorderApprovalRequest,
  type ExternalStockConnectorConfig,
  type ExternalStockItemSnapshot,
  type ExternalStockLookupResult,
} from '../../shared/externalStockApi';
import {
  buildSimilarsWhatsAppOffer,
  buildSupplierQuoteMessage,
  buildSupplierWhatsAppUrl,
  createEffectiveSuppliersList,
  extractRequestedProductQuery,
  matchSuppliersForItem,
  validateRegisteredSupplier,
  type RegisteredSupplier,
} from '../../shared/supplierDirectory';
import { safeCopyToClipboard } from '../utils/clipboard';

interface StockAvailabilityAssistantModalProps {
  open: boolean;
  lead: Lead;
  companyName: string;
  catalogCount: number;
  externalStock?: ExternalStockConnectorConfig;
  onClose: () => void;
  onInsertIntoChat: (text: string) => void;
  onLookupStock: (payload: {
    query: string;
    quantity?: number;
    mode?: 'auto' | 'live' | 'storefront_axios' | 'catalog_fallback';
  }) => Promise<ExternalStockLookupResult>;
  onCreateBackorder: (payload: {
    sku: string;
    productName: string;
    customerName?: string;
    customerPhone?: string;
    quantity: number;
    estimatedUnitPriceBRL: number;
    supplierId?: string;
    supplierName?: string;
    supplierEtaDays?: number;
  }) => Promise<BackorderApprovalRequest>;
  onSaveSuppliers: (nextSuppliers: RegisteredSupplier[]) => Promise<void>;
}

type ModalTab = 'disponibilidade' | 'fornecedores';

function safeHostname(raw?: string): string {
  if (!raw?.trim()) return '';
  try {
    return new URL(raw).hostname.replace(/^www\./, '');
  } catch {
    return raw.trim().slice(0, 28);
  }
}

const SOURCE_LABELS: Record<ExternalStockLookupResult['source'], string> = {
  external_api: 'API / ERP Externa',
  storefront_axios: 'Site conectado (Axios)',
  catalog_fallback: 'Catálogo Local',
};

export function StockAvailabilityAssistantModal({
  open,
  lead,
  companyName,
  catalogCount,
  externalStock,
  onClose,
  onInsertIntoChat,
  onLookupStock,
  onCreateBackorder,
  onSaveSuppliers,
}: StockAvailabilityAssistantModalProps) {
  const effectiveConfig = useMemo(
    () => externalStock ?? createDefaultExternalStockConfig(companyName),
    [externalStock, companyName],
  );

  const suppliersList = useMemo(
    () =>
      createEffectiveSuppliersList({
        suppliers: effectiveConfig.suppliers,
        fallbackSupplierName: effectiveConfig.supplierName,
        fallbackWebhookUrl: effectiveConfig.supplierWebhookUrl,
      }),
    [effectiveConfig],
  );

  const [activeTab, setActiveTab] = useState<ModalTab>('disponibilidade');
  const [query, setQuery] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [lookupMode, setLookupMode] = useState<'auto' | 'storefront_axios' | 'catalog_fallback'>('auto');
  const [searching, setSearching] = useState(false);
  const [lookupResult, setLookupResult] = useState<ExternalStockLookupResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [quotingSupplierId, setQuotingSupplierId] = useState<string | null>(null);
  const [quotedSupplierIds, setQuotedSupplierIds] = useState<Set<string>>(() => new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Inline new supplier form state
  const [supName, setSupName] = useState('');
  const [supCategory, setSupCategory] = useState(lead.category || 'Geral');
  const [supPhone, setSupPhone] = useState('');
  const [supWebhook, setSupWebhook] = useState('');
  const [supEtaDays, setSupEtaDays] = useState(4);
  const [savingSupplier, setSavingSupplier] = useState(false);

  useEffect(() => {
    if (!open) return;
    const suggested = extractRequestedProductQuery(lead);
    setQuery(suggested);
    setSupCategory(lead.category || 'Geral');
    setLookupResult(null);
    setErrorMsg(null);
    setNoticeMsg(null);
    setQuotedSupplierIds(new Set());
    setActiveTab('disponibilidade');
  }, [open, lead.id]);

  if (!open) return null;

  const matchedSuppliers = matchSuppliersForItem(suppliersList, {
    category: lookupResult?.matchedItem?.category || lead.category,
    query: lookupResult?.matchedItem?.name || query,
  });

  const activeSupplierCount = suppliersList.filter((s) => s.active).length;
  const apiHost = safeHostname(effectiveConfig.apiUrl);
  const siteHost = safeHostname(effectiveConfig.storefrontUrl);

  const runLookup = async (overrideMode?: 'auto' | 'storefront_axios' | 'catalog_fallback') => {
    const clean = query.trim();
    if (clean.length < 2) {
      setErrorMsg('Digite pelo menos 2 caracteres do item ou SKU solicitado.');
      return;
    }
    setSearching(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await onLookupStock({
        query: clean,
        quantity: Math.max(1, quantity),
        mode: overrideMode ?? lookupMode,
      });
      setLookupResult(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao verificar disponibilidade.');
    } finally {
      setSearching(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    const ok = await safeCopyToClipboard(text);
    if (ok) {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    }
  };

  const handleOfferSimilar = (item: ExternalStockItemSnapshot) => {
    const firstName = lead.name.trim().split(/\s+/)[0] || '';
    const msg =
      `${firstName ? `Oi ${firstName}! ` : 'Oi! '}Temos a opção similar *${item.name}* ` +
      `(SKU ${item.sku}) disponível a pronta entrega (${item.availableQty} un.) por ${formatBrl(item.priceBRL)}. ` +
      `Quer reservar ou ver mais detalhes?`;
    onInsertIntoChat(msg);
    onClose();
  };

  const handleOfferAllSimilars = () => {
    if (!lookupResult) return;
    const msg = buildSimilarsWhatsAppOffer({
      customerName: lead.name,
      requestedQuery: query,
      matchedItem: lookupResult.matchedItem,
      similars: lookupResult.similars,
    });
    onInsertIntoChat(msg);
    onClose();
  };

  const handleQuoteSupplier = async (sup: RegisteredSupplier) => {
    const productName = lookupResult?.matchedItem?.name || query.trim();
    const sku = lookupResult?.matchedItem?.sku || `CONS-${query.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'ITEM'}`;
    const unitPrice = lookupResult?.matchedItem?.priceBRL || 199.9;
    if (!productName) {
      setErrorMsg('Consulte ou informe um produto antes de cotar com o fornecedor.');
      return;
    }

    setQuotingSupplierId(sup.id);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      await onCreateBackorder({
        sku,
        productName,
        customerName: lead.name,
        customerPhone: lead.phone,
        quantity: Math.max(1, quantity),
        estimatedUnitPriceBRL: unitPrice,
        supplierId: sup.id,
        supplierName: sup.name,
        supplierEtaDays: sup.etaDays,
      });
      setQuotedSupplierIds((prev) => new Set(prev).add(sup.id));
      setNoticeMsg(`Cotação aberta com ${sup.name} (${sup.etaDays}d úteis).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : `Não foi possível cotar com ${sup.name}.`);
    } finally {
      setQuotingSupplierId(null);
    }
  };

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateRegisteredSupplier({
      name: supName,
      category: supCategory,
      whatsappPhone: supPhone,
      webhookUrl: supWebhook,
      etaDays: supEtaDays,
      active: true,
    });
    if (!check.valid) {
      setErrorMsg(check.error);
      return;
    }
    setSavingSupplier(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      await onSaveSuppliers([check.data, ...suppliersList].slice(0, 30));
      setSupName('');
      setSupPhone('');
      setSupWebhook('');
      setSupEtaDays(4);
      setNoticeMsg(`Fornecedor "${check.data.name}" cadastrado e pronto para cotações.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar fornecedor.');
    } finally {
      setSavingSupplier(false);
    }
  };

  const handleToggleSupplierActive = async (id: string) => {
    setSavingSupplier(true);
    setErrorMsg(null);
    try {
      const next = suppliersList.map((s) => (s.id === id ? { ...s, active: !s.active } : s));
      await onSaveSuppliers(next);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar fornecedor.');
    } finally {
      setSavingSupplier(false);
    }
  };

  const handleDeleteSupplier = async (id: string) => {
    setSavingSupplier(true);
    setErrorMsg(null);
    try {
      const next = suppliersList.filter((s) => s.id !== id);
      await onSaveSuppliers(next);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao remover fornecedor.');
    } finally {
      setSavingSupplier(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="stock-assistant-title"
        data-testid="stock-availability-modal"
        className="w-full max-w-2xl max-h-[92vh] sm:max-h-[88vh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f172a] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <PackageSearch className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="stock-assistant-title"
                className="text-sm font-bold text-slate-900 dark:text-white truncate"
              >
                Estoque, Similares e Fornecedores
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Atendimento de {lead.name}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Fechar assistente de estoque"
            onClick={onClose}
            className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Connected Sources Status Strip */}
        <div className="px-4 py-2 bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center gap-1.5 text-[10px] font-medium shrink-0">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800">
            <PackageCheck className="w-3 h-3" />
            Catálogo ({catalogCount})
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border ${
              siteHost
                ? 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800'
                : 'bg-white text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
            }`}
          >
            <Globe className="w-3 h-3" />
            {siteHost ? `Site: ${siteHost}` : 'Site não conectado'}
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border ${
              apiHost
                ? 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800'
                : 'bg-white text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
            }`}
          >
            <Server className="w-3 h-3" />
            {apiHost ? `API: ${apiHost}` : 'API não conectada'}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800">
            <Truck className="w-3 h-3" />
            {activeSupplierCount} {activeSupplierCount === 1 ? 'fornecedor' : 'fornecedores'}
          </span>
        </div>

        {/* Sub-Tabs */}
        <div className="px-4 pt-3 shrink-0">
          <div
            role="tablist"
            aria-label="Opções de estoque e fornecedores"
            className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-800 rounded-xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'disponibilidade'}
              data-testid="stock-modal-tab-disponibilidade"
              onClick={() => setActiveTab('disponibilidade')}
              className={`flex-1 min-h-[38px] text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
                activeTab === 'disponibilidade'
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-2xs border border-slate-200/80 dark:border-slate-700'
                  : 'text-slate-600 dark:text-slate-300 border border-transparent'
              }`}
            >
              Disponibilidade & Cotação
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'fornecedores'}
              data-testid="stock-modal-tab-fornecedores"
              onClick={() => setActiveTab('fornecedores')}
              className={`flex-1 min-h-[38px] text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
                activeTab === 'fornecedores'
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-2xs border border-slate-200/80 dark:border-slate-700'
                  : 'text-slate-600 dark:text-slate-300 border border-transparent'
              }`}
            >
              Fornecedores ({suppliersList.length})
            </button>
          </div>
        </div>

        {/* Feedback Banners */}
        {(errorMsg || noticeMsg) && (
          <div className="px-4 pt-2.5 shrink-0">
            {errorMsg && (
              <div
                role="alert"
                className="px-3 py-2 text-xs rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300"
              >
                {errorMsg}
              </div>
            )}
            {noticeMsg && (
              <div className="px-3 py-2 text-xs rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1.5 w-full">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{noticeMsg}</span>
              </div>
            )}
          </div>
        )}

        {/* Scrollable Body */}
        <div className="p-4 overflow-y-auto space-y-4 flex-1">
          {activeTab === 'disponibilidade' && (
            <>
              {/* Search Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runLookup();
                }}
                className="space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="flex-1 min-w-0">
                    <label htmlFor="stock-query-input" className="sr-only">
                      Item ou SKU solicitado pelo cliente
                    </label>
                    <input
                      id="stock-query-input"
                      data-testid="stock-query-input"
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Ex: IND-INV-5000 ou nome do produto..."
                      className="w-full min-h-[40px] px-3 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={999}
                      aria-label="Quantidade"
                      value={quantity}
                      onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                      className="w-16 min-h-[40px] px-2 text-xs font-mono tabular-nums text-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      data-testid="stock-lookup-btn"
                      disabled={searching}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      {searching ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Search className="w-3.5 h-3.5" />
                      )}
                      Verificar fontes
                    </button>
                  </div>
                </div>

                {/* Source selector chips */}
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-slate-400">Fonte:</span>
                  {(
                    [
                      { id: 'auto' as const, label: 'Todas conectadas' },
                      { id: 'storefront_axios' as const, label: 'Site' },
                      { id: 'catalog_fallback' as const, label: 'Catálogo local' },
                    ]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLookupMode(opt.id)}
                      className={`px-2 py-1 rounded-md border cursor-pointer transition-colors ${
                        lookupMode === opt.id
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700 font-semibold'
                          : 'bg-white text-slate-600 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('IND-INV-5000');
                      void onLookupStock({ query: 'IND-INV-5000', quantity: 1, mode: 'auto' })
                        .then(setLookupResult)
                        .catch((err) =>
                          setErrorMsg(err instanceof Error ? err.message : 'Erro na consulta.'),
                        );
                    }}
                    className="ml-auto text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Testar zerado + similares
                  </button>
                </div>
              </form>

              {/* Lookup Result */}
              {lookupResult && (
                <div data-testid="stock-lookup-result" className="space-y-4">
                  {/* Matched Item */}
                  <div
                    className={`rounded-xl border p-3.5 space-y-2.5 ${
                      lookupResult.status === 'out_of_stock'
                        ? 'border-rose-200 dark:border-rose-900 bg-rose-50/40 dark:bg-rose-950/20'
                        : lookupResult.status === 'low_stock'
                          ? 'border-amber-200 dark:border-amber-900 bg-amber-50/40 dark:bg-amber-950/20'
                          : 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {lookupResult.status === 'out_of_stock' ? (
                            <PackageX className="w-4 h-4 text-rose-600 shrink-0" />
                          ) : (
                            <PackageCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                          )}
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {lookupResult.matchedItem?.name || lookupResult.query}
                          </span>
                          <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                            {lookupResult.matchedItem?.sku}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          {lookupResult.status === 'out_of_stock'
                            ? 'Sem estoque imediato'
                            : `${lookupResult.matchedItem?.availableQty ?? 0} un. disponíveis`}{' '}
                          · {SOURCE_LABELS[lookupResult.source]} ({lookupResult.latencyMs}ms)
                          {lookupResult.matchedItem?.warehouse
                            ? ` · ${lookupResult.matchedItem.warehouse}`
                            : ''}
                        </p>
                      </div>
                      <span className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        {formatBrl(lookupResult.matchedItem?.priceBRL ?? 0)}
                      </span>
                    </div>

                    {lookupResult.warning && (
                      <p className="text-[11px] text-amber-800 dark:text-amber-300">
                        {lookupResult.warning}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onInsertIntoChat(lookupResult.whatsappSuggestedReply);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 min-h-[36px] text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Inserir resposta no chat
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopy('reply', lookupResult.whatsappSuggestedReply)}
                        className="inline-flex items-center gap-1 px-3 min-h-[36px] text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
                      >
                        {copiedId === 'reply' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedId === 'reply' ? 'Copiado' : 'Copiar texto'}
                      </button>
                    </div>
                  </div>

                  {/* Available Similars */}
                  {lookupResult.similars.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                          Similares disponíveis ({lookupResult.similars.length})
                        </h3>
                        <button
                          type="button"
                          onClick={handleOfferAllSimilars}
                          className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          Oferecer todos no chat →
                        </button>
                      </div>
                      <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 px-3">
                        {lookupResult.similars.map((sim) => (
                          <li
                            key={sim.sku}
                            className="py-2.5 flex items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {sim.name}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                                {formatBrl(sim.priceBRL)} · {sim.availableQty} em estoque
                                {sim.matchReason ? ` · ${sim.matchReason}` : ''}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleOfferSimilar(sim)}
                              className="shrink-0 px-2.5 min-h-[34px] text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              Oferecer
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Registered Suppliers Quote Section */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                    Cotar com fornecedores cadastrados
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('fornecedores')}
                    className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    + Gerenciar fornecedores
                  </button>
                </div>

                {matchedSuppliers.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                    Nenhum fornecedor ativo cadastrado ainda. Adicione na aba <strong>Fornecedores</strong>.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {matchedSuppliers.map((sup) => {
                      const rfqText = buildSupplierQuoteMessage({
                        supplierName: sup.name,
                        companyName,
                        productName: lookupResult?.matchedItem?.name || query || 'Item solicitado',
                        sku: lookupResult?.matchedItem?.sku || 'SOB-CONSULTA',
                        quantity,
                        customerName: lead.name,
                      });
                      const waUrl = buildSupplierWhatsAppUrl(sup.whatsappPhone, rfqText);
                      const isQuoted = quotedSupplierIds.has(sup.id);
                      const isBusy = quotingSupplierId === sup.id;

                      return (
                        <li
                          key={sup.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                                {sup.name}
                              </span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                {sup.category}
                              </span>
                              {sup.matchesCategory && (
                                <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                                  Compatível
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              Prazo ~{sup.etaDays}d úteis
                              {sup.webhookUrl ? ' · Webhook ativo' : ''}
                              {sup.whatsappPhone ? ` · ${sup.whatsappPhone}` : ''}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              aria-label={`Copiar mensagem de cotação para ${sup.name}`}
                              onClick={() => void handleCopy(`sup-${sup.id}`, rfqText)}
                              className="inline-flex items-center gap-1 px-2.5 min-h-[34px] text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
                            >
                              {copiedId === `sup-${sup.id}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>RFQ</span>
                            </button>

                            {waUrl && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 min-h-[34px] text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-lg"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                WhatsApp
                              </a>
                            )}

                            <button
                              type="button"
                              disabled={isBusy || isQuoted}
                              data-testid={`quote-supplier-${sup.id}`}
                              onClick={() => void handleQuoteSupplier(sup)}
                              className={`inline-flex items-center gap-1 px-3 min-h-[34px] text-[11px] font-semibold rounded-lg cursor-pointer whitespace-nowrap ${
                                isQuoted
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                  : 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-emerald-700 dark:hover:bg-emerald-600 disabled:opacity-60'
                              }`}
                            >
                              {isQuoted ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  Cotado
                                </>
                              ) : isBusy ? (
                                'Cotando...'
                              ) : (
                                'Abrir cotação'
                              )}
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </>
          )}

          {activeTab === 'fornecedores' && (
            <div className="space-y-4">
              <form
                onSubmit={handleAddSupplier}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3.5 space-y-2.5"
              >
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  Cadastrar novo fornecedor
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={supName}
                    onChange={(e) => setSupName(e.target.value)}
                    placeholder="Nome da distribuidora / fornecedor"
                    aria-label="Nome do fornecedor"
                    data-testid="supplier-name-input"
                    className="min-h-[38px] px-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    value={supCategory}
                    onChange={(e) => setSupCategory(e.target.value)}
                    placeholder="Categoria (ex: Solar, Calçados, Geral)"
                    aria-label="Categoria do fornecedor"
                    className="min-h-[38px] px-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="tel"
                    value={supPhone}
                    onChange={(e) => setSupPhone(e.target.value)}
                    placeholder="WhatsApp (ex: 5511999990000)"
                    aria-label="WhatsApp do fornecedor"
                    className="min-h-[38px] px-2.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={supEtaDays}
                    onChange={(e) => setSupEtaDays(Math.max(1, Number(e.target.value) || 4))}
                    placeholder="Prazo em dias"
                    aria-label="Prazo médio em dias"
                    className="min-h-[38px] px-2.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <input
                  type="url"
                  value={supWebhook}
                  onChange={(e) => setSupWebhook(e.target.value)}
                  placeholder="Webhook HTTPS opcional para envio automático de cotação"
                  aria-label="Webhook HTTPS opcional"
                  className="w-full min-h-[38px] px-2.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  data-testid="supplier-add-btn"
                  disabled={savingSupplier}
                  className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar fornecedor
                </button>
              </form>

              <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 px-3">
                {suppliersList.map((sup) => (
                  <li key={sup.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {sup.name}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        {sup.category} · ~{sup.etaDays}d
                        {sup.whatsappPhone ? ` · ${sup.whatsappPhone}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={savingSupplier}
                        onClick={() => void handleToggleSupplierActive(sup.id)}
                        className={`px-2 min-h-[32px] text-[10px] font-semibold rounded-md border cursor-pointer ${
                          sup.active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                            : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                        }`}
                      >
                        {sup.active ? 'Ativo' : 'Pausado'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Remover fornecedor ${sup.name}`}
                        disabled={savingSupplier}
                        onClick={() => void handleDeleteSupplier(sup.id)}
                        className="w-8 h-8 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
