import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  PackageCheck,
  PackageX,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatBRL } from '../../shared/consortium';
import {
  isSafeCatalogExternalUrl,
  type CatalogAnalyticsSummary,
  type CatalogRankingStrategy,
  type CatalogRankingStrategySpec,
  type CatalogSalesConfig,
  type RankedCatalogProduct,
} from '../../shared/catalog';
import {
  computeCatalogOpsMetrics,
  exportCatalogToCsv,
  filterCatalogProducts,
  type BulkCatalogAction,
  type CatalogStockFilter,
  type CatalogVisibilityFilter,
} from '../../shared/catalogSimHardening';
import { downloadCsvFile } from '../../shared/integrationsHardening';

export interface CatalogItemWritePatch {
  name: string;
  description: string;
  category: string;
  priceBRL: number;
  retailerId?: string;
  productUrl?: string;
  manualPriority: number;
  availability: 'in_stock' | 'out_of_stock';
}

interface CatalogRankingViewProps {
  isWhatsAppBusinessActive: boolean;
  businessAccountSource: 'live_baileys' | 'configured_session' | 'none';
  businessProfileName: string;
  items: RankedCatalogProduct[];
  config: CatalogSalesConfig;
  summary: CatalogAnalyticsSummary;
  strategies: CatalogRankingStrategySpec[];
  onSyncCatalog: () => Promise<{ message: string; liveSynced: boolean }>;
  onUpdateConfig: (patch: Partial<CatalogSalesConfig>) => Promise<void>;
  onAddItem: (payload: CatalogItemWritePatch) => Promise<void>;
  onUpdateItem: (
    itemId: string,
    patch: Partial<{
      name: string;
      description: string;
      category: string;
      priceBRL: number;
      retailerId: string;
      productUrl: string;
      manualPriority: number;
      availability: 'in_stock' | 'out_of_stock';
      isHidden: boolean;
    }>,
  ) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
  onRecordEvent: (itemId: string, type: 'offer' | 'sale') => Promise<void>;
  onBulkAction: (
    ids: string[],
    action: BulkCatalogAction,
  ) => Promise<{ affectedCount: number; missingIds: string[] }>;
  onOpenWhatsAppSettings: () => void;
}

type ConfirmState =
  | { kind: 'single_delete'; item: RankedCatalogProduct }
  | { kind: 'bulk'; action: BulkCatalogAction; ids: string[] }
  | null;

const BULK_ACTION_LABELS: Record<BulkCatalogAction, { label: string; done: string; danger?: boolean }> = {
  show: { label: 'exibir na IA', done: 'exibido(s) nas ofertas da IA' },
  hide: { label: 'ocultar da IA', done: 'ocultado(s) das ofertas da IA' },
  in_stock: { label: 'marcar em estoque', done: 'marcado(s) como em estoque' },
  out_of_stock: { label: 'marcar sem estoque', done: 'marcado(s) como sem estoque' },
  delete: { label: 'excluir permanentemente', done: 'excluído(s) do catálogo', danger: true },
};

function useIsDarkMode(): boolean {
  const [isDark, setIsDark] = useState(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false,
  );
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dark'));
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);
  return isDark;
}

export function CatalogRankingView({
  isWhatsAppBusinessActive,
  businessAccountSource,
  businessProfileName,
  items,
  config,
  summary,
  strategies,
  onSyncCatalog,
  onUpdateConfig,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  onRecordEvent,
  onBulkAction,
  onOpenWhatsAppSettings,
}: CatalogRankingViewProps) {
  const isDark = useIsDarkMode();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<CatalogVisibilityFilter>('todos');
  const [categoryFilter, setCategoryFilter] = useState<string>('todas');
  const [stockFilter, setStockFilter] = useState<CatalogStockFilter>('todos');

  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<RankedCatalogProduct | null>(null);
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState('');
  const [formSku, setFormSku] = useState('');
  const [formPrice, setFormPrice] = useState('');
  const [formPriority, setFormPriority] = useState(80);
  const [formAvailability, setFormAvailability] = useState<'in_stock' | 'out_of_stock'>('in_stock');
  const [formDescription, setFormDescription] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const opsMetrics = useMemo(() => computeCatalogOpsMetrics(items), [items]);

  const filteredItems = useMemo(
    () =>
      filterCatalogProducts(items, {
        search,
        visibility: filter,
        category: categoryFilter,
        stock: stockFilter,
      }),
    [items, search, filter, categoryFilter, stockFilter],
  );

  useEffect(() => {
    const validSet = new Set(items.map((item) => item.id));
    setSelectedIds((prev) => prev.filter((id) => validSet.has(id)));
  }, [items]);

  const selectedVisibleCount = useMemo(
    () => filteredItems.filter((item) => selectedIds.includes(item.id)).length,
    [filteredItems, selectedIds],
  );
  const allVisibleSelected =
    filteredItems.length > 0 && selectedVisibleCount === filteredItems.length;

  const topAiItems = useMemo(
    () => items.filter((item) => item.isEligibleForSales).slice(0, config.maxItemsInAiPrompt),
    [items, config.maxItemsInAiPrompt],
  );

  const chartData = useMemo(
    () =>
      items
        .filter((item) => item.isEligibleForSales)
        .slice(0, 6)
        .map((item) => ({
          id: item.id,
          label: `#${item.rank} ${item.name.length > 24 ? `${item.name.slice(0, 24)}…` : item.name}`,
          fullName: item.name,
          score: item.rankingScore,
          vendas: item.salesCount,
          conversao: item.conversionRatePercent,
          rank: item.rank,
        })),
    [items],
  );

  const activeStrategySpec =
    strategies.find((s) => s.id === config.rankingStrategy) ?? strategies[0];

  const showError = (err: unknown, fallback: string) => {
    setFeedback({
      kind: 'error',
      text: err instanceof Error ? err.message : fallback,
    });
  };

  const handleSync = async () => {
    setSyncing(true);
    setFeedback(null);
    try {
      const res = await onSyncCatalog();
      setFeedback({ kind: 'success', text: res.message });
    } catch (err) {
      showError(err, 'Falha ao sincronizar catálogo do WhatsApp Business.');
    } finally {
      setSyncing(false);
    }
  };

  const handleConfigPatch = async (patch: Partial<CatalogSalesConfig>) => {
    setSavingConfig(true);
    setFeedback(null);
    try {
      await onUpdateConfig(patch);
    } catch (err) {
      showError(err, 'Não foi possível salvar a configuração do catálogo.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handlePriorityStep = async (item: RankedCatalogProduct, delta: number) => {
    setBusyItemId(item.id);
    setFeedback(null);
    try {
      const nextPriority = Math.max(1, Math.min(100, item.manualPriority + delta));
      await onUpdateItem(item.id, { manualPriority: nextPriority });
    } catch (err) {
      showError(err, `Erro ao ajustar prioridade de "${item.name}".`);
    } finally {
      setBusyItemId(null);
    }
  };

  const handleItemAction = async (
    item: RankedCatalogProduct,
    action: () => Promise<void>,
    successMsg: string,
    errorFallback: string,
  ) => {
    setBusyItemId(item.id);
    setFeedback(null);
    try {
      await action();
      setFeedback({ kind: 'success', text: successMsg });
    } catch (err) {
      showError(err, errorFallback);
    } finally {
      setBusyItemId(null);
    }
  };

  const handleExportCsv = () => {
    const target = filteredItems.length > 0 ? filteredItems : items;
    if (target.length === 0) {
      setFeedback({ kind: 'error', text: 'Não há itens para exportar no catálogo.' });
      return;
    }
    const csv = exportCatalogToCsv(target);
    downloadCsvFile('catalogo-ranking-vendas.csv', csv);
    setFeedback({
      kind: 'success',
      text: `${target.length} item(ns) exportado(s) em CSV com proteção contra fórmulas.`,
    });
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(filteredItems.map((i) => i.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredItems.map((i) => i.id)])));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const executeConfirmedAction = async () => {
    if (!confirmState) return;
    if (confirmState.kind === 'single_delete') {
      const item = confirmState.item;
      setConfirmState(null);
      await handleItemAction(
        item,
        () => onDeleteItem(item.id),
        `Item "${item.name}" excluído do catálogo.`,
        `Não foi possível excluir "${item.name}".`,
      );
      return;
    }

    const { action, ids } = confirmState;
    setConfirmState(null);
    setBulkBusy(true);
    setFeedback(null);
    try {
      const res = await onBulkAction(ids, action);
      setSelectedIds([]);
      const meta = BULK_ACTION_LABELS[action];
      const missingNote =
        res.missingIds.length > 0 ? ` (${res.missingIds.length} não encontrado(s)).` : '.';
      setFeedback({
        kind: 'success',
        text: `${res.affectedCount} item(ns) ${meta.done}${missingNote}`,
      });
    } catch (err) {
      showError(err, 'Falha ao executar ação em lote no catálogo.');
    } finally {
      setBulkBusy(false);
    }
  };

  const openCreateModal = () => {
    setEditingItem(null);
    setFormName('');
    setFormCategory('');
    setFormSku('');
    setFormPrice('');
    setFormPriority(80);
    setFormAvailability('in_stock');
    setFormDescription('');
    setFormUrl('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (item: RankedCatalogProduct) => {
    setEditingItem(item);
    setFormName(item.name);
    setFormCategory(item.category);
    setFormSku(item.retailerId ?? '');
    setFormPrice(String(item.priceBRL));
    setFormPriority(item.manualPriority);
    setFormAvailability(item.availability);
    setFormDescription(item.description);
    setFormUrl(item.productUrl ?? '');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveModal = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedName = formName.trim();
    const parsedPrice = Number(formPrice.replace(',', '.'));
    const trimmedUrl = formUrl.trim();

    if (trimmedName.length < 2 || trimmedName.length > 120) {
      setFormError('Informe um nome entre 2 e 120 caracteres.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0 || parsedPrice > 100_000_000) {
      setFormError('Informe um preço válido em reais.');
      return;
    }
    if (trimmedUrl && !isSafeCatalogExternalUrl(trimmedUrl)) {
      setFormError('O link do item deve usar HTTPS público válido.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingItem) {
        await onUpdateItem(editingItem.id, {
          name: trimmedName,
          category: formCategory.trim() || 'Catálogo',
          retailerId: formSku.trim(),
          priceBRL: Math.round(parsedPrice * 100) / 100,
          description: formDescription.trim(),
          productUrl: trimmedUrl,
          manualPriority: formPriority,
          availability: formAvailability,
        });
        setFeedback({ kind: 'success', text: `Item "${trimmedName}" atualizado com sucesso.` });
      } else {
        await onAddItem({
          name: trimmedName,
          category: formCategory.trim() || 'Catálogo',
          retailerId: formSku.trim() || undefined,
          priceBRL: Math.round(parsedPrice * 100) / 100,
          description: formDescription.trim(),
          productUrl: trimmedUrl || undefined,
          manualPriority: formPriority,
          availability: formAvailability,
        });
        setFeedback({ kind: 'success', text: `Item "${trimmedName}" adicionado ao catálogo.` });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar item no catálogo.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetFilters = () => {
    setSearch('');
    setFilter('todos');
    setCategoryFilter('todas');
    setStockFilter('todos');
  };

  const hasActiveFilters =
    Boolean(search.trim()) ||
    filter !== 'todos' ||
    categoryFilter !== 'todas' ||
    stockFilter !== 'todos';

  const isCatalogDrivingSales = isWhatsAppBusinessActive && config.prioritizeBusinessCatalog;

  return (
    <div className="space-y-6">
      {/* Top Status & Primary Controls */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span
                className={
                  isWhatsAppBusinessActive
                    ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                    : 'font-semibold text-amber-700 dark:text-amber-400'
                }
              >
                {isWhatsAppBusinessActive
                  ? 'Conta WhatsApp Business ativa'
                  : 'Conta WhatsApp Pessoal (catálogo em espera)'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {businessAccountSource === 'live_baileys'
                  ? 'Detectada via Baileys ao vivo'
                  : businessAccountSource === 'configured_session'
                    ? `Perfil pré-configurado (${businessProfileName})`
                    : 'Sem sessão Business configurada'}
              </span>
            </div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Catálogo WhatsApp Business & Ranking de Ofertas
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-3xl">
              Quando a operação estiver conectada em uma conta WhatsApp Business, a IA oferece os
              itens abaixo como principais opções de venda, seguindo rigorosamente a ordem do
              ranking.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleSync()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Sincronizando...' : 'Sincronizar Catálogo'}
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Novo Item
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-5 text-xs text-slate-700 dark:text-slate-300">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.prioritizeBusinessCatalog}
                disabled={savingConfig}
                onChange={(e) =>
                  void handleConfigPatch({ prioritizeBusinessCatalog: e.target.checked })
                }
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-600"
              />
              <span className="font-medium text-slate-900 dark:text-slate-100">
                Usar catálogo como oferta principal em contas WhatsApp Business
              </span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.autoSyncOnConnect}
                disabled={savingConfig}
                onChange={(e) => void handleConfigPatch({ autoSyncOnConnect: e.target.checked })}
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-600"
              />
              <span>Importar catálogo automaticamente ao conectar</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.onlyInStock}
                disabled={savingConfig}
                onChange={(e) => void handleConfigPatch({ onlyInStock: e.target.checked })}
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-600"
              />
              <span>Somente itens em estoque</span>
            </label>
          </div>

          {!isWhatsAppBusinessActive && (
            <button
              type="button"
              onClick={onOpenWhatsAppSettings}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 hover:underline whitespace-nowrap cursor-pointer self-start md:self-auto"
            >
              Ativar conta WhatsApp Business em Configurações →
            </button>
          )}
        </div>

        {feedback && (
          <div
            role={feedback.kind === 'error' ? 'alert' : 'status'}
            className={`flex items-center justify-between gap-3 text-xs rounded-md px-3.5 py-2.5 border ${
              feedback.kind === 'error'
                ? 'bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 border-red-200 dark:border-red-900'
                : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900'
            }`}
          >
            <span className="flex items-center gap-2">
              {feedback.kind === 'error' ? (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              {feedback.text}
            </span>
            <button
              type="button"
              aria-label="Fechar aviso"
              onClick={() => setFeedback(null)}
              className="p-0.5 hover:opacity-70 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </section>

      {/* 5 KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">Item #1 no Ranking</p>
          <p
            className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate"
            title={summary.topProduct?.name}
          >
            {summary.topProduct ? summary.topProduct.name : 'Nenhum item elegível'}
          </p>
          <p className="text-xs text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
            {summary.topProduct
              ? `Score ${summary.topProduct.rankingScore}/100 · ${formatBRL(summary.topProduct.priceBRL)}`
              : 'Adicione ou reative itens'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">Conversão do Catálogo</p>
          <p className="text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {summary.avgConversionPercent.toFixed(1)}%
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {summary.totalSales} vendas em {summary.totalOffers} ofertas
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">Receita Atribuída</p>
          <p className="text-2xl font-semibold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
            {formatBRL(summary.totalRevenueBRL)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {summary.syncedFromWhatsAppCount} via WhatsApp Business
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">Ticket Médio do Catálogo</p>
          <p className="text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {formatBRL(opsMetrics.averageTicketBRL)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {opsMetrics.categories.length} categoria(s) cadastrada(s)
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">Atenção Comercial</p>
          <p className="text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            Top {Math.min(config.maxItemsInAiPrompt, summary.eligibleItems)} / {summary.eligibleItems}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {opsMetrics.outOfStockCount} sem estoque · {opsMetrics.zeroConversionOffersCount} sem venda
          </p>
        </div>
      </section>

      {/* Ranking Strategy + Recharts Chart + Live AI Lineup */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 sm:p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Critério de Ranking & Pontuação Comercial
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {activeStrategySpec?.description}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 shrink-0">
                <label htmlFor="max-ai-items" className="whitespace-nowrap">
                  Ofertas na IA:
                </label>
                <select
                  id="max-ai-items"
                  value={config.maxItemsInAiPrompt}
                  disabled={savingConfig}
                  onChange={(e) =>
                    void handleConfigPatch({ maxItemsInAiPrompt: Number(e.target.value) })
                  }
                  className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  {[3, 5, 8, 12].map((n) => (
                    <option key={n} value={n}>
                      Top {n}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div
              role="tablist"
              aria-label="Critério de ranking do catálogo"
              className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
            >
              {strategies.map((spec) => {
                const active = config.rankingStrategy === spec.id;
                return (
                  <button
                    key={spec.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    disabled={savingConfig}
                    onClick={() =>
                      void handleConfigPatch({
                        rankingStrategy: spec.id as CatalogRankingStrategy,
                      })
                    }
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {spec.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-60 w-full min-w-0">
            {chartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-md">
                Nenhum item ativo disponível para calcular o ranking.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={chartData}
                  layout="vertical"
                  margin={{ top: 4, right: 28, left: 8, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={isDark ? '#334155' : '#e2e8f0'}
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#64748b' }}
                    tickLine={false}
                    axisLine={{ stroke: isDark ? '#334155' : '#e2e8f0' }}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={170}
                    tick={{ fontSize: 11, fill: isDark ? '#cbd5e1' : '#334155' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    formatter={(
                      value: unknown,
                      _name: unknown,
                      props: { payload?: { vendas?: number; conversao?: number; fullName?: string } },
                    ) => [
                      `Score ${Number(value).toFixed(1)}/100 · ${props.payload?.vendas ?? 0} vendas (${props.payload?.conversao ?? 0}%)`,
                      props.payload?.fullName ?? 'Item',
                    ]}
                    contentStyle={{
                      fontSize: '12px',
                      borderRadius: '8px',
                      backgroundColor: isDark ? '#0f172a' : '#ffffff',
                      color: isDark ? '#f1f5f9' : '#0f172a',
                      border: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
                      boxShadow: 'none',
                    }}
                    labelStyle={{ color: isDark ? '#cbd5e1' : '#334155' }}
                  />
                  <Bar dataKey="score" radius={[0, 4, 4, 0]} barSize={20}>
                    {chartData.map((entry, idx) => (
                      <Cell
                        key={entry.id}
                        fill={
                          idx === 0
                            ? '#059669'
                            : idx === 1
                              ? '#10b981'
                              : isDark
                                ? '#64748b'
                                : '#94a3b8'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Live AI Offer Sequence Preview */}
        <div className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 sm:p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Ordem de Oferta da IA no WhatsApp Business
              </h3>
              <span
                className={`text-xs font-medium ${
                  isCatalogDrivingSales
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {isCatalogDrivingSales ? 'Ativo no prompt' : 'Inativo'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isCatalogDrivingSales
                ? 'A IA inicia a oferta pelo #1 e desce no ranking conforme a necessidade do cliente.'
                : 'Ative uma conta WhatsApp Business e a opção de priorização para enviar este ranking ao assistente.'}
            </p>
          </div>

          <ol className="divide-y divide-slate-200 dark:divide-slate-800 flex-1">
            {topAiItems.length === 0 ? (
              <li className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Cadastre ou torne visível ao menos um item em estoque para compor a fila de ofertas.
              </li>
            ) : (
              topAiItems.map((item) => (
                <li key={item.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                        #{item.rank}
                      </span>
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {item.name}
                      </p>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {item.rankReason}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatBRL(item.priceBRL)}
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      Score {item.rankingScore}
                    </p>
                  </div>
                </li>
              ))
            )}
          </ol>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800">
            Cada menção em conversa ou clique em "+1 Oferta" / "+1 Venda" recalcula o ranking em
            tempo real.
          </p>
        </div>
      </section>

      {/* Ranked Catalog Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
              {(
                [
                  { id: 'todos', label: `Todos (${items.length})` },
                  { id: 'elegiveis', label: `Ativos na IA (${summary.eligibleItems})` },
                  {
                    id: 'ocultos',
                    label: `Ocultos / Sem estoque (${items.length - summary.eligibleItems})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    filter === tab.id
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <select
                aria-label="Filtrar por categoria"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="todas">Todas as categorias</option>
                {opsMetrics.categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por estoque"
                value={stockFilter}
                onChange={(e) => setStockFilter(e.target.value as CatalogStockFilter)}
                className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="todos">Todo estoque</option>
                <option value="em_estoque">Em estoque</option>
                <option value="sem_estoque">Sem estoque</option>
              </select>

              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <label htmlFor="catalog-search" className="sr-only">
                  Buscar item no catálogo
                </label>
                <input
                  id="catalog-search"
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por nome, SKU ou descrição..."
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  Limpar
                </button>
              )}
            </div>
          </div>

          {/* Bulk action bar */}
          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                {selectedIds.length} item(ns) selecionado(s)
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => setConfirmState({ kind: 'bulk', action: 'show', ids: selectedIds })}
                  className="px-2.5 py-1.5 font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md cursor-pointer disabled:opacity-50"
                >
                  Exibir na IA
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => setConfirmState({ kind: 'bulk', action: 'hide', ids: selectedIds })}
                  className="px-2.5 py-1.5 font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md cursor-pointer disabled:opacity-50"
                >
                  Ocultar
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() =>
                    setConfirmState({ kind: 'bulk', action: 'in_stock', ids: selectedIds })
                  }
                  className="px-2.5 py-1.5 font-medium text-emerald-700 dark:text-emerald-400 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded-md cursor-pointer disabled:opacity-50"
                >
                  Em estoque
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() =>
                    setConfirmState({ kind: 'bulk', action: 'out_of_stock', ids: selectedIds })
                  }
                  className="px-2.5 py-1.5 font-medium text-amber-700 dark:text-amber-400 bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 hover:bg-amber-50 dark:hover:bg-amber-950/50 rounded-md cursor-pointer disabled:opacity-50"
                >
                  Sem estoque
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() =>
                    setConfirmState({ kind: 'bulk', action: 'delete', ids: selectedIds })
                  }
                  className="px-2.5 py-1.5 font-semibold text-red-700 dark:text-red-400 bg-white dark:bg-slate-900 border border-red-300 dark:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md cursor-pointer disabled:opacity-50"
                >
                  Excluir
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="px-2 py-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  Cancelar seleção
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                <th className="py-3 pl-5 pr-2 w-10">
                  <input
                    type="checkbox"
                    aria-label="Selecionar todos os itens visíveis"
                    checked={allVisibleSelected}
                    disabled={filteredItems.length === 0}
                    onChange={toggleSelectAllVisible}
                    className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-600"
                  />
                </th>
                <th className="py-3 px-2 whitespace-nowrap">Rank</th>
                <th className="py-3 px-3">Item do Catálogo</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Preço</th>
                <th className="py-3 px-3 whitespace-nowrap">Score</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Ofertas / Vendas</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">Prioridade</th>
                <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    <div className="flex flex-col items-center gap-2">
                      <ShoppingBag className="w-6 h-6 text-slate-300 dark:text-slate-600" />
                      <p>Nenhum item encontrado com os filtros selecionados.</p>
                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          Limpar filtros
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const busy = busyItemId === item.id || bulkBusy;
                  const checked = selectedIds.includes(item.id);
                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors ${
                        !item.isEligibleForSales ? 'opacity-70' : ''
                      } ${checked ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : ''}`}
                    >
                      <td className="py-3.5 pl-5 pr-2 align-top">
                        <input
                          type="checkbox"
                          aria-label={`Selecionar ${item.name}`}
                          checked={checked}
                          onChange={() => toggleSelectOne(item.id)}
                          className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-600"
                        />
                      </td>

                      <td className="py-3.5 px-2 align-top whitespace-nowrap">
                        <span
                          className={`font-mono font-bold tabular-nums text-sm ${
                            item.rank === 1 && item.isEligibleForSales
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          #{item.rank}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 align-top max-w-md">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {item.name}
                          </p>
                          {item.availability === 'out_of_stock' && (
                            <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                              Sem estoque
                            </span>
                          )}
                          {item.isHidden && (
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              Oculto
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {item.category}
                          {item.retailerId ? ` · SKU ${item.retailerId}` : ''} ·{' '}
                          {item.source === 'whatsapp_business_sync'
                            ? 'WhatsApp Business'
                            : 'Manual'}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                          {item.rankReason}
                        </p>
                      </td>

                      <td className="py-3.5 px-3 align-top text-right whitespace-nowrap font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {formatBRL(item.priceBRL)}
                      </td>

                      <td className="py-3.5 px-3 align-top whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                item.rank === 1 && item.isEligibleForSales
                                  ? 'bg-emerald-600'
                                  : 'bg-slate-500 dark:bg-slate-400'
                              }`}
                              style={{ width: `${Math.max(4, Math.min(100, item.rankingScore))}%` }}
                            />
                          </div>
                          <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                            {item.rankingScore.toFixed(1)}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 align-top text-right whitespace-nowrap font-mono tabular-nums">
                        <p className="text-slate-900 dark:text-slate-100 font-medium">
                          {item.salesCount} vendas / {item.offersCount} ofertas
                        </p>
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                          {item.conversionRatePercent.toFixed(1)}% conv. ·{' '}
                          {formatBRL(item.revenueBRL)}
                        </p>
                      </td>

                      <td className="py-3.5 px-3 align-top whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            disabled={busy || item.manualPriority <= 1}
                            aria-label={`Diminuir prioridade de ${item.name}`}
                            title="Diminuir prioridade (-5)"
                            onClick={() => void handlePriorityStep(item, -5)}
                            className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-8 text-center font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                            {item.manualPriority}
                          </span>
                          <button
                            type="button"
                            disabled={busy || item.manualPriority >= 100}
                            aria-label={`Aumentar prioridade de ${item.name}`}
                            title="Aumentar prioridade (+5)"
                            onClick={() => void handlePriorityStep(item, 5)}
                            className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>

                      <td className="py-3.5 pl-3 pr-5 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleItemAction(
                                item,
                                () => onRecordEvent(item.id, 'offer'),
                                `+1 oferta registrada para "${item.name}".`,
                                `Erro ao registrar oferta de "${item.name}".`,
                              )
                            }
                            aria-label={`Registrar oferta de ${item.name}`}
                            title="Registrar oferta feita (+1)"
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md cursor-pointer disabled:opacity-50"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            +1 Oferta
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleItemAction(
                                item,
                                () => onRecordEvent(item.id, 'sale'),
                                `+1 venda registrada para "${item.name}".`,
                                `Erro ao registrar venda de "${item.name}".`,
                              )
                            }
                            aria-label={`Registrar venda de ${item.name}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-md cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            +1 Venda
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleItemAction(
                                item,
                                () =>
                                  onUpdateItem(item.id, {
                                    availability:
                                      item.availability === 'in_stock'
                                        ? 'out_of_stock'
                                        : 'in_stock',
                                  }),
                                item.availability === 'in_stock'
                                  ? `"${item.name}" marcado como sem estoque.`
                                  : `"${item.name}" marcado como em estoque.`,
                                `Erro ao atualizar estoque de "${item.name}".`,
                              )
                            }
                            aria-label={
                              item.availability === 'in_stock'
                                ? `Marcar ${item.name} como sem estoque`
                                : `Marcar ${item.name} como em estoque`
                            }
                            title={
                              item.availability === 'in_stock'
                                ? 'Marcar sem estoque'
                                : 'Marcar em estoque'
                            }
                            className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                          >
                            {item.availability === 'in_stock' ? (
                              <PackageCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                            ) : (
                              <PackageX className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openEditModal(item)}
                            aria-label={`Editar ${item.name}`}
                            title="Editar item"
                            className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleItemAction(
                                item,
                                () => onUpdateItem(item.id, { isHidden: !item.isHidden }),
                                item.isHidden
                                  ? `"${item.name}" reativado nas ofertas da IA.`
                                  : `"${item.name}" ocultado das ofertas da IA.`,
                                `Erro ao alterar visibilidade de "${item.name}".`,
                              )
                            }
                            aria-label={
                              item.isHidden
                                ? `Reativar ${item.name} para a IA`
                                : `Ocultar ${item.name} da IA`
                            }
                            title={item.isHidden ? 'Exibir nas ofertas da IA' : 'Ocultar das ofertas'}
                            className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                          >
                            {item.isHidden ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmState({ kind: 'single_delete', item })}
                            aria-label={`Excluir ${item.name}`}
                            title="Excluir item"
                            className="p-1.5 text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Confirmation Dialog */}
      {confirmState && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-catalog-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-[2px] app-backdrop-enter"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg max-w-md w-full p-6 space-y-4 shadow-2xl app-modal-enter">
            <h3
              id="confirm-catalog-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              {confirmState.kind === 'single_delete'
                ? 'Confirmar exclusão do item'
                : 'Confirmar ação em lote no catálogo'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {confirmState.kind === 'single_delete'
                ? `Tem certeza que deseja excluir permanentemente "${confirmState.item.name}"? Esta ação não pode ser desfeita.`
                : `Deseja ${BULK_ACTION_LABELS[confirmState.action].label} para ${confirmState.ids.length} item(ns) selecionado(s)?${
                    confirmState.action === 'delete' ? ' Esta ação não pode ser desfeita.' : ''
                  }`}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setConfirmState(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void executeConfirmedAction()}
                className={`px-4 py-2 text-xs font-semibold text-white rounded-lg cursor-pointer ${
                  confirmState.kind === 'single_delete' ||
                  BULK_ACTION_LABELS[confirmState.action].danger
                    ? 'bg-red-700 hover:bg-red-800'
                    : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Catalog Item Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="catalog-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-[2px] app-backdrop-enter"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg max-w-lg w-full p-6 space-y-4 shadow-2xl app-modal-enter">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3
                id="catalog-modal-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                {editingItem
                  ? 'Editar Item do Catálogo'
                  : 'Adicionar Item ao Catálogo Business'}
              </h3>
              <button
                type="button"
                aria-label="Fechar modal"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveModal(e)} className="space-y-3.5 text-xs">
              <div className="space-y-1">
                <label
                  htmlFor="cat-name"
                  className="block font-medium text-slate-700 dark:text-slate-300"
                >
                  Nome do produto ou serviço *
                </label>
                <input
                  id="cat-name"
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Ex.: Protocolo Clareamento VIP + Avaliação"
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="cat-price"
                    className="block font-medium text-slate-700 dark:text-slate-300"
                  >
                    Preço (R$) *
                  </label>
                  <input
                    id="cat-price"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    placeholder="1490.00"
                    className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="cat-category"
                    className="block font-medium text-slate-700 dark:text-slate-300"
                  >
                    Categoria
                  </label>
                  <input
                    id="cat-category"
                    type="text"
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    placeholder="Ex.: Destaque"
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="cat-sku"
                    className="block font-medium text-slate-700 dark:text-slate-300"
                  >
                    SKU / Código
                  </label>
                  <input
                    id="cat-sku"
                    type="text"
                    value={formSku}
                    onChange={(e) => setFormSku(e.target.value)}
                    placeholder="SKU-001"
                    className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="cat-priority"
                      className="font-medium text-slate-700 dark:text-slate-300"
                    >
                      Prioridade manual (1–100)
                    </label>
                    <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      {formPriority}/100
                    </span>
                  </div>
                  <input
                    id="cat-priority"
                    type="range"
                    min={1}
                    max={100}
                    value={formPriority}
                    onChange={(e) => setFormPriority(Number(e.target.value))}
                    className="w-full accent-emerald-700"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="cat-stock"
                    className="block font-medium text-slate-700 dark:text-slate-300"
                  >
                    Disponibilidade
                  </label>
                  <select
                    id="cat-stock"
                    value={formAvailability}
                    onChange={(e) =>
                      setFormAvailability(e.target.value as 'in_stock' | 'out_of_stock')
                    }
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="in_stock">Em estoque</option>
                    <option value="out_of_stock">Sem estoque</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="cat-desc"
                  className="block font-medium text-slate-700 dark:text-slate-300"
                >
                  Descrição comercial (usada pela IA ao ofertar)
                </label>
                <textarea
                  id="cat-desc"
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Principais benefícios, prazo, condição de parcelamento ou diferenciais..."
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="cat-url"
                  className="block font-medium text-slate-700 dark:text-slate-300"
                >
                  Link do item (opcional, HTTPS)
                </label>
                <input
                  id="cat-url"
                  type="url"
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  placeholder="https://suaempresa.com.br/produto"
                  className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              {formError && (
                <p
                  role="alert"
                  className="text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-md px-3 py-2"
                >
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {submitting
                    ? 'Salvando...'
                    : editingItem
                      ? 'Salvar Alterações'
                      : 'Salvar no Catálogo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
