import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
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
import type {
  CatalogAnalyticsSummary,
  CatalogRankingStrategy,
  CatalogRankingStrategySpec,
  CatalogSalesConfig,
  RankedCatalogProduct,
} from '../../shared/catalog';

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
  onAddItem: (payload: {
    name: string;
    description: string;
    category: string;
    priceBRL: number;
    retailerId?: string;
    productUrl?: string;
    manualPriority: number;
  }) => Promise<void>;
  onUpdateItem: (
    itemId: string,
    patch: Partial<{
      manualPriority: number;
      availability: 'in_stock' | 'out_of_stock';
      isHidden: boolean;
    }>,
  ) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
  onRecordEvent: (itemId: string, type: 'offer' | 'sale') => Promise<void>;
  onOpenWhatsAppSettings: () => void;
}

type VisibilityFilter = 'todos' | 'elegiveis' | 'ocultos';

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
  onOpenWhatsAppSettings,
}: CatalogRankingViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<VisibilityFilter>('todos');
  const [syncing, setSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newSku, setNewSku] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newPriority, setNewPriority] = useState(80);
  const [newDescription, setNewDescription] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'elegiveis' && !item.isEligibleForSales) return false;
      if (filter === 'ocultos' && item.isEligibleForSales) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.retailerId ?? '').toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [items, search, filter]);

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
          label: `#${item.rank} ${item.name.length > 26 ? `${item.name.slice(0, 26)}…` : item.name}`,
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

  const handleSync = async () => {
    setSyncing(true);
    setSyncFeedback(null);
    try {
      const res = await onSyncCatalog();
      setSyncFeedback(res.message);
    } catch (err) {
      setSyncFeedback(
        err instanceof Error ? err.message : 'Falha ao sincronizar catálogo do WhatsApp Business.',
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleConfigPatch = async (patch: Partial<CatalogSalesConfig>) => {
    setSavingConfig(true);
    try {
      await onUpdateConfig(patch);
    } finally {
      setSavingConfig(false);
    }
  };

  const handlePriorityStep = async (item: RankedCatalogProduct, delta: number) => {
    setBusyItemId(item.id);
    try {
      const nextPriority = Math.max(1, Math.min(100, item.manualPriority + delta));
      await onUpdateItem(item.id, { manualPriority: nextPriority });
    } finally {
      setBusyItemId(null);
    }
  };

  const handleCreateItem = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsedPrice = Number(newPrice.replace(',', '.'));
    if (newName.trim().length < 2) {
      setFormError('Informe o nome do produto ou serviço (mínimo 2 caracteres).');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setFormError('Informe um preço válido em reais.');
      return;
    }
    setSubmitting(true);
    try {
      await onAddItem({
        name: newName.trim(),
        category: newCategory.trim() || 'Catálogo',
        retailerId: newSku.trim() || undefined,
        priceBRL: parsedPrice,
        description: newDescription.trim(),
        productUrl: newUrl.trim() || undefined,
        manualPriority: newPriority,
      });
      setNewName('');
      setNewCategory('');
      setNewSku('');
      setNewPrice('');
      setNewPriority(80);
      setNewDescription('');
      setNewUrl('');
      setAddModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar item no catálogo.');
    } finally {
      setSubmitting(false);
    }
  };

  const isCatalogDrivingSales = isWhatsAppBusinessActive && config.prioritizeBusinessCatalog;

  return (
    <div className="space-y-6">
      {/* Top Status & Primary Controls */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span
                className={
                  isWhatsAppBusinessActive
                    ? 'font-semibold text-emerald-700'
                    : 'font-semibold text-amber-700'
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
            <h2 className="text-lg font-semibold text-slate-900">
              Catálogo WhatsApp Business & Ranking de Ofertas
            </h2>
            <p className="text-xs text-slate-600 max-w-3xl">
              Quando a operação estiver conectada em uma conta WhatsApp Business, a IA oferece os
              itens abaixo como principais opções de venda, seguindo rigorosamente a ordem do
              ranking.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleSync()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Sincronizando...' : 'Sincronizar Catálogo'}
            </button>
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setAddModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Novo Item
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-5 text-xs text-slate-700">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.prioritizeBusinessCatalog}
                disabled={savingConfig}
                onChange={(e) =>
                  void handleConfigPatch({ prioritizeBusinessCatalog: e.target.checked })
                }
                className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <span className="font-medium text-slate-900">
                Usar catálogo como oferta principal em contas WhatsApp Business
              </span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.autoSyncOnConnect}
                disabled={savingConfig}
                onChange={(e) => void handleConfigPatch({ autoSyncOnConnect: e.target.checked })}
                className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <span>Importar catálogo automaticamente ao conectar</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.onlyInStock}
                disabled={savingConfig}
                onChange={(e) => void handleConfigPatch({ onlyInStock: e.target.checked })}
                className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <span>Somente itens em estoque</span>
            </label>
          </div>

          {!isWhatsAppBusinessActive && (
            <button
              type="button"
              onClick={onOpenWhatsAppSettings}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline whitespace-nowrap cursor-pointer self-start md:self-auto"
            >
              Ativar conta WhatsApp Business em Configurações →
            </button>
          )}
        </div>

        {syncFeedback && (
          <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-md px-3.5 py-2">
            {syncFeedback}
          </p>
        )}
      </section>

      {/* 4 KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-1">
          <p className="text-xs text-slate-500">Item #1 no Ranking de Vendas</p>
          <p className="text-sm font-semibold text-slate-900 truncate" title={summary.topProduct?.name}>
            {summary.topProduct ? summary.topProduct.name : 'Nenhum item elegível'}
          </p>
          <p className="text-xs text-emerald-700 font-mono tabular-nums">
            {summary.topProduct
              ? `Score ${summary.topProduct.rankingScore}/100 · ${formatBRL(summary.topProduct.priceBRL)}`
              : 'Adicione ou reative itens'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-1">
          <p className="text-xs text-slate-500">Conversão do Catálogo</p>
          <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {summary.avgConversionPercent.toFixed(1)}%
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {summary.totalSales} vendas em {summary.totalOffers} ofertas
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-1">
          <p className="text-xs text-slate-500">Receita Atribuída ao Catálogo</p>
          <p className="text-2xl font-semibold text-emerald-700 font-mono tabular-nums">
            {formatBRL(summary.totalRevenueBRL)}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {summary.syncedFromWhatsAppCount} sincronizados do WhatsApp Business
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-1">
          <p className="text-xs text-slate-500">Prioridade de Oferta da IA</p>
          <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            Top {Math.min(config.maxItemsInAiPrompt, summary.eligibleItems)} / {summary.eligibleItems}
          </p>
          <p className="text-xs text-slate-500">
            {isCatalogDrivingSales
              ? 'Ativo nas respostas comerciais'
              : 'Pausado até conta Business ativa'}
          </p>
        </div>
      </section>

      {/* Ranking Strategy + Recharts Chart + Live AI Lineup */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-5 sm:p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Critério de Ranking & Pontuação Comercial
                </h3>
                <p className="text-xs text-slate-500">{activeStrategySpec?.description}</p>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-600 shrink-0">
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
                  className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md bg-white text-slate-900"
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
              className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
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
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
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
              <div className="h-full flex items-center justify-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-md">
                Nenhum item ativo disponível para calcular o ranking.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={chartData}
                  layout="vertical"
                  margin={{ top: 4, right: 28, left: 8, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickLine={false}
                    axisLine={{ stroke: '#e2e8f0' }}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={170}
                    tick={{ fontSize: 11, fill: '#334155' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    formatter={(value: unknown, _name: unknown, props: { payload?: { vendas?: number; conversao?: number; fullName?: string } }) => [
                      `Score ${Number(value).toFixed(1)}/100 · ${props.payload?.vendas ?? 0} vendas (${props.payload?.conversao ?? 0}%)`,
                      props.payload?.fullName ?? 'Item',
                    ]}
                    contentStyle={{
                      fontSize: '12px',
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      boxShadow: 'none',
                    }}
                  />
                  <Bar dataKey="score" radius={[0, 4, 4, 0]} barSize={20}>
                    {chartData.map((entry, idx) => (
                      <Cell
                        key={entry.id}
                        fill={idx === 0 ? '#047857' : idx === 1 ? '#10b981' : '#94a3b8'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Live AI Offer Sequence Preview */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5 sm:p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Ordem de Oferta da IA no WhatsApp Business
              </h3>
              <span
                className={`text-xs font-medium ${
                  isCatalogDrivingSales ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {isCatalogDrivingSales ? 'Ativo no prompt' : 'Inativo'}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {isCatalogDrivingSales
                ? 'A IA inicia a oferta pelo #1 e desce no ranking conforme a necessidade do cliente.'
                : 'Ative uma conta WhatsApp Business e a opção de priorização para enviar este ranking ao assistente.'}
            </p>
          </div>

          <ol className="divide-y divide-slate-200 flex-1">
            {topAiItems.length === 0 ? (
              <li className="py-8 text-center text-xs text-slate-500">
                Cadastre ou torne visível ao menos um item em estoque para compor a fila de ofertas.
              </li>
            ) : (
              topAiItems.map((item) => (
                <li key={item.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold font-mono tabular-nums text-emerald-700 shrink-0">
                        #{item.rank}
                      </span>
                      <p className="text-xs font-semibold text-slate-900 truncate">{item.name}</p>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">{item.rankReason}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-semibold font-mono tabular-nums text-slate-900">
                      {formatBRL(item.priceBRL)}
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500">
                      Score {item.rankingScore}
                    </p>
                  </div>
                </li>
              ))
            )}
          </ol>

          <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-200">
            Cada menção em conversa ou clique em "+1 Venda" recalcula o ranking automaticamente em
            tempo real.
          </p>
        </div>
      </section>

      {/* Ranked Catalog Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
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
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="catalog-search" className="sr-only">
              Buscar item no catálogo
            </label>
            <input
              id="catalog-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome, SKU ou categoria..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                <th className="py-3 pl-5 pr-3 whitespace-nowrap">Rank</th>
                <th className="py-3 px-3">Item do Catálogo</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Preço</th>
                <th className="py-3 px-3 whitespace-nowrap">Score</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Ofertas / Vendas</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">Prioridade</th>
                <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    <div className="flex flex-col items-center gap-2">
                      <ShoppingBag className="w-6 h-6 text-slate-300" />
                      <p>Nenhum item encontrado com os filtros selecionados.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const busy = busyItemId === item.id;
                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        !item.isEligibleForSales ? 'opacity-65' : ''
                      }`}
                    >
                      <td className="py-3.5 pl-5 pr-3 align-top whitespace-nowrap">
                        <span
                          className={`font-mono font-bold tabular-nums text-sm ${
                            item.rank === 1 && item.isEligibleForSales
                              ? 'text-emerald-700'
                              : 'text-slate-700'
                          }`}
                        >
                          #{item.rank}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 align-top max-w-md">
                        <p className="font-semibold text-slate-900">{item.name}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {item.category}
                          {item.retailerId ? ` · SKU ${item.retailerId}` : ''} ·{' '}
                          {item.source === 'whatsapp_business_sync'
                            ? 'WhatsApp Business'
                            : 'Manual'}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-600">{item.rankReason}</p>
                      </td>

                      <td className="py-3.5 px-3 align-top text-right whitespace-nowrap font-mono tabular-nums font-semibold text-slate-900">
                        {formatBRL(item.priceBRL)}
                      </td>

                      <td className="py-3.5 px-3 align-top whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                item.rank === 1 && item.isEligibleForSales
                                  ? 'bg-emerald-700'
                                  : 'bg-slate-600'
                              }`}
                              style={{ width: `${Math.max(4, Math.min(100, item.rankingScore))}%` }}
                            />
                          </div>
                          <span className="font-mono tabular-nums font-medium text-slate-800">
                            {item.rankingScore.toFixed(1)}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 align-top text-right whitespace-nowrap font-mono tabular-nums">
                        <p className="text-slate-900 font-medium">
                          {item.salesCount} vendas / {item.offersCount} ofertas
                        </p>
                        <p className="text-[11px] text-emerald-700">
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
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded border border-slate-200 disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-8 text-center font-mono tabular-nums font-semibold text-slate-800">
                            {item.manualPriority}
                          </span>
                          <button
                            type="button"
                            disabled={busy || item.manualPriority >= 100}
                            aria-label={`Aumentar prioridade de ${item.name}`}
                            title="Aumentar prioridade (+5)"
                            onClick={() => void handlePriorityStep(item, 5)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded border border-slate-200 disabled:opacity-40 cursor-pointer"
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
                            onClick={async () => {
                              setBusyItemId(item.id);
                              try {
                                await onRecordEvent(item.id, 'sale');
                              } finally {
                                setBusyItemId(null);
                              }
                            }}
                            aria-label={`Registrar venda de ${item.name}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            +1 Venda
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusyItemId(item.id);
                              try {
                                await onUpdateItem(item.id, { isHidden: !item.isHidden });
                              } finally {
                                setBusyItemId(null);
                              }
                            }}
                            aria-label={
                              item.isHidden
                                ? `Reativar ${item.name} para a IA`
                                : `Ocultar ${item.name} da IA`
                            }
                            title={item.isHidden ? 'Exibir nas ofertas da IA' : 'Ocultar das ofertas'}
                            className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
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
                            onClick={async () => {
                              setBusyItemId(item.id);
                              try {
                                await onDeleteItem(item.id);
                              } finally {
                                setBusyItemId(null);
                              }
                            }}
                            aria-label={`Excluir ${item.name}`}
                            title="Excluir item"
                            className="p-1.5 text-red-600 hover:text-red-800 border border-slate-200 rounded-md hover:bg-red-50 cursor-pointer"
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

      {/* Add Catalog Item Modal */}
      {addModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-catalog-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
        >
          <div className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 id="add-catalog-title" className="text-base font-semibold text-slate-900">
                Adicionar Item ao Catálogo Business
              </h3>
              <button
                type="button"
                aria-label="Fechar modal"
                onClick={() => setAddModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateItem(e)} className="space-y-3.5 text-xs">
              <div className="space-y-1">
                <label htmlFor="cat-name" className="block font-medium text-slate-700">
                  Nome do produto ou serviço *
                </label>
                <input
                  id="cat-name"
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ex.: Protocolo Clareamento VIP + Avaliação"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label htmlFor="cat-price" className="block font-medium text-slate-700">
                    Preço (R$) *
                  </label>
                  <input
                    id="cat-price"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    placeholder="1490.00"
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-md text-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="cat-category" className="block font-medium text-slate-700">
                    Categoria
                  </label>
                  <input
                    id="cat-category"
                    type="text"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    placeholder="Ex.: Destaque"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="cat-sku" className="block font-medium text-slate-700">
                    SKU / Código
                  </label>
                  <input
                    id="cat-sku"
                    type="text"
                    value={newSku}
                    onChange={(e) => setNewSku(e.target.value)}
                    placeholder="SKU-001"
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-md text-slate-900"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label htmlFor="cat-priority" className="font-medium text-slate-700">
                    Prioridade comercial manual (1 a 100)
                  </label>
                  <span className="font-mono font-semibold text-emerald-700">{newPriority}/100</span>
                </div>
                <input
                  id="cat-priority"
                  type="range"
                  min={1}
                  max={100}
                  value={newPriority}
                  onChange={(e) => setNewPriority(Number(e.target.value))}
                  className="w-full accent-emerald-700"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="cat-desc" className="block font-medium text-slate-700">
                  Descrição comercial (usada pela IA ao ofertar)
                </label>
                <textarea
                  id="cat-desc"
                  rows={2}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Principais benefícios, prazo, condição de parcelamento ou diferenciais..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-slate-900"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="cat-url" className="block font-medium text-slate-700">
                  Link do item (opcional, HTTPS)
                </label>
                <input
                  id="cat-url"
                  type="url"
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="https://suaempresa.com.br/produto"
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-md text-slate-900"
                />
              </div>

              {formError && (
                <p role="alert" className="text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Salvando...' : 'Salvar no Catálogo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
