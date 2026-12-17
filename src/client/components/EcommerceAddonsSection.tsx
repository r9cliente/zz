import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Database,
  Layers,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { formatBRL } from '../../shared/consortium';
import {
  ECOMMERCE_ADDONS,
  EXTERNAL_STOCK_CONNECTORS,
  STOCK_FALLBACK_CATALOG,
  computeEcommerceAddonsTotal,
  evaluateStockFulfillmentFlow,
  type ApprovalDecisionStatus,
  type EcommerceAddonId,
  type ExternalStockConnectorOption,
} from '../../shared/ecommercePlaybook';
import { GreenMascot, MascotDuo } from './BrandMascots';

interface EcommerceAddonsSectionProps {
  selectedAddons: EcommerceAddonId[];
  onToggleAddon: (id: EcommerceAddonId) => void;
  selectedConnectorId: ExternalStockConnectorOption['id'];
  onSelectConnector: (id: ExternalStockConnectorOption['id']) => void;
  billingCycle: 'annual' | 'monthly';
  onProceedToSignup: () => void;
}

export function EcommerceAddonsSection({
  selectedAddons,
  onToggleAddon,
  selectedConnectorId,
  onSelectConnector,
  billingCycle,
  onProceedToSignup,
}: EcommerceAddonsSectionProps) {
  const [selectedItemId, setSelectedItemId] = useState<string>(STOCK_FALLBACK_CATALOG[0].id);
  const [supplierQuoteStatus, setSupplierQuoteStatus] =
    useState<ApprovalDecisionStatus>('pending');
  const [managerApprovalStatus, setManagerApprovalStatus] =
    useState<ApprovalDecisionStatus>('pending');

  const activeConnector =
    EXTERNAL_STOCK_CONNECTORS.find((c) => c.id === selectedConnectorId) ??
    EXTERNAL_STOCK_CONNECTORS[0];

  const activeItem =
    STOCK_FALLBACK_CATALOG.find((item) => item.id === selectedItemId) ??
    STOCK_FALLBACK_CATALOG[0];

  const addonsSummary = useMemo(
    () => computeEcommerceAddonsTotal(selectedAddons, billingCycle),
    [selectedAddons, billingCycle],
  );

  const decision = useMemo(
    () =>
      evaluateStockFulfillmentFlow(activeItem, {
        supplierQuoteStatus,
        managerApprovalStatus,
      }),
    [activeItem, supplierQuoteStatus, managerApprovalStatus],
  );

  const handleSelectDemoItem = (itemId: string) => {
    setSelectedItemId(itemId);
    setSupplierQuoteStatus('pending');
    setManagerApprovalStatus('pending');
  };

  const resetApprovals = () => {
    setSupplierQuoteStatus('pending');
    setManagerApprovalStatus('pending');
  };

  const statusToneClasses =
    decision.stage === 'in_stock' || decision.stage === 'backorder_approved'
      ? 'text-emerald-300 border-emerald-400/35 bg-emerald-500/10'
      : decision.stage === 'backorder_blocked'
        ? 'text-amber-200 border-amber-400/35 bg-amber-500/10'
        : 'text-sky-200 border-sky-400/35 bg-sky-500/10';

  return (
    <section
      id="ecommerce-addons"
      className="scroll-mt-16 bg-slate-50/70 dark:bg-slate-900/50 border-b border-slate-200/80 dark:border-slate-800 py-16 lg:py-24"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        {/* Section Heading */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-3xl space-y-2.5">
            <p className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <Layers className="w-4 h-4 shrink-0" />
              <span>Add-ons Modulares · Estoque Externo, Similares &amp; Alçada</span>
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
              Conecte o estoque do seu servidor ou outra plataforma e venda até o que zerou
            </h2>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Ative apenas os módulos que fazem diferença na sua operação: consulte estoque já
              estruturado fora do ZapSaaSPro, ofereça itens disponíveis e similares automaticamente
              e só libere sob encomenda após aprovar orçamento com fornecedores ou aval do gerente.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <MascotDuo size={44} />
            <div className="text-xs text-slate-600 dark:text-slate-400 leading-snug">
              <p className="font-semibold text-slate-900 dark:text-slate-100">Verdinho &amp; Laranjinha</p>
              <p>Consultam estoque antes de prometer</p>
            </div>
          </div>
        </div>

        {/* Part A: Selectable E-commerce Add-ons Catalog + Live Summary */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-200/80 dark:divide-slate-800 overflow-hidden">
            {ECOMMERCE_ADDONS.map((addon) => {
              const isSelected = selectedAddons.includes(addon.id);
              const displayedPrice =
                billingCycle === 'annual'
                  ? Math.round(addon.monthlyPriceBRL * 0.8)
                  : addon.monthlyPriceBRL;

              return (
                <div
                  key={addon.id}
                  className={`p-5 sm:p-6 transition-colors ${
                    isSelected
                      ? 'bg-emerald-50/45 dark:bg-emerald-950/35'
                      : 'bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-2.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">{addon.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{addon.recommendedFor}</span>
                      </div>

                      <div>
                        <h3 className="text-base sm:text-lg font-bold text-slate-950 dark:text-white">
                          {addon.name}
                        </h3>
                        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                          {addon.description}
                        </p>
                      </div>

                      <ul className="space-y-1.5 pt-1 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                        {addon.capabilities.map((cap) => (
                          <li key={cap} className="flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                            <span>{cap}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="sm:w-44 shrink-0 flex sm:flex-col items-center sm:items-end justify-between gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
                      <div className="sm:text-right">
                        {billingCycle === 'annual' && (
                          <p className="text-[11px] text-slate-400 dark:text-slate-500 line-through font-mono tabular-nums">
                            +{formatBRL(addon.monthlyPriceBRL)}/mês
                          </p>
                        )}
                        <p className="text-lg font-extrabold text-slate-950 dark:text-white font-mono tabular-nums">
                          +{formatBRL(displayedPrice)}
                          <span className="text-xs font-normal text-slate-500 dark:text-slate-400">/mês</span>
                        </p>
                      </div>

                      <button
                        type="button"
                        data-testid={`addon-toggle-${addon.id}`}
                        aria-pressed={isSelected}
                        onClick={() => onToggleAddon(addon.id)}
                        className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                            : 'bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:border-emerald-600 dark:hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400'
                        }`}
                      >
                        {isSelected ? (
                          <>
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            <span>Selecionado</span>
                          </>
                        ) : (
                          <span>Adicionar módulo</span>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Sticky Selection Summary */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Composição sob medida</p>
              <h3 className="text-lg font-bold text-slate-950 dark:text-white">Add-ons da sua operação</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Todos podem ser ativados ou pausados depois direto no painel da loja.
              </p>
            </div>

            <div className="border-y border-slate-200 dark:border-slate-800 py-4 space-y-2.5">
              {addonsSummary.count === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Nenhum add-on selecionado. Selecione ao lado os módulos de estoque externo,
                  similares ou alçada que sua empresa precisa.
                </p>
              ) : (
                ECOMMERCE_ADDONS.filter((a) => selectedAddons.includes(a.id)).map((addon) => {
                  const unitPrice =
                    billingCycle === 'annual'
                      ? Math.round(addon.monthlyPriceBRL * 0.8)
                      : addon.monthlyPriceBRL;
                  return (
                    <div
                      key={addon.id}
                      className="flex items-start justify-between gap-3 text-xs text-slate-700 dark:text-slate-300"
                    >
                      <span className="leading-snug">{addon.name}</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white shrink-0">
                        +{formatBRL(unitPrice)}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Total de add-ons ({addonsSummary.count}{' '}
                {addonsSummary.count === 1 ? 'módulo' : 'módulos'})
              </p>
              <p
                data-testid="ecommerce-addons-total"
                className="text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white font-mono tabular-nums"
              >
                +{formatBRL(addonsSummary.effectiveTotal)}
                <span className="text-xs font-normal tracking-normal text-slate-500 dark:text-slate-400"> /mês</span>
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {billingCycle === 'annual'
                  ? 'Valores já com 20% de desconto do ciclo anual (sem comissão sobre vendas).'
                  : 'Cobrança mensal flexível sem comissão sobre pedidos fechados.'}
              </p>
            </div>

            <button
              type="button"
              data-track-id="cta-ecommerce-addons-apply"
              onClick={onProceedToSignup}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Incluir add-ons no cadastro</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </aside>
        </div>

        {/* Part B: Interactive External Stock -> Similars -> Backorder Approval Lab */}
        <div
          data-testid="ecommerce-stock-lab"
          className="bg-[#070d17] text-white rounded-2xl p-6 sm:p-8 lg:p-10 space-y-8 border border-slate-800"
        >
          {/* Lab Header + Connector Source Tabs */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-white/10">
            <div className="max-w-2xl space-y-2">
              <p className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-300">
                <Database className="w-4 h-4 shrink-0" />
                <span>Simulador de Regra Comercial · Estoque Externo &amp; Sob Encomenda</span>
              </p>
              <h3 className="text-2xl sm:text-3xl font-bold tracking-tight [text-wrap:balance]">
                Teste a cascata: Estoque Disponível → Similares → Sob Encomenda com Aval
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Escolha onde seu estoque já está estruturado e simule a aprovação do fornecedor ou
                o aval do gerente para ver a IA liberar (ou segurar) a oferta sob encomenda na hora.
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Origem do estoque externo"
              className="inline-flex flex-wrap items-center gap-1 p-1 bg-white/5 border border-white/15 rounded-xl shrink-0"
            >
              {EXTERNAL_STOCK_CONNECTORS.map((connector) => {
                const active = connector.id === activeConnector.id;
                return (
                  <button
                    key={connector.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`connector-tab-${connector.id}`}
                    onClick={() => onSelectConnector(connector.id)}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-emerald-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {connector.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected External Stock Connection Blueprint */}
          <div
            data-testid="active-connector-summary"
            className="grid grid-cols-1 md:grid-cols-12 gap-5 pb-6 border-b border-white/10 text-xs"
          >
            <div className="md:col-span-5 space-y-1.5">
              <p className="text-slate-400">Conexão ativa selecionada</p>
              <p className="text-base font-bold text-white">{activeConnector.label}</p>
              <p className="text-slate-300 leading-relaxed">{activeConnector.flowHighlight}</p>
            </div>

            <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <p className="text-slate-400">Endpoint de consulta</p>
                <p className="font-mono text-[11px] text-emerald-300 break-all">
                  {activeConnector.sampleEndpoint}
                </p>
                <p className="text-slate-400 pt-1">
                  {activeConnector.protocol} · {activeConnector.authMethod}
                </p>
              </div>

              <div className="space-y-1">
                <p className="text-slate-400">Sistemas suportados</p>
                <p className="text-slate-200 leading-relaxed">
                  {activeConnector.supportedSystems.join(' · ')}
                </p>
                <p className="text-slate-400 pt-1">{activeConnector.syncCadence}</p>
              </div>
            </div>
          </div>

          {/* Product Scenario Switcher */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-semibold text-slate-300">
                1. Escolha um pedido simulado do cliente no WhatsApp:
              </p>
              {(supplierQuoteStatus !== 'pending' || managerApprovalStatus !== 'pending') && (
                <button
                  type="button"
                  onClick={resetApprovals}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Resetar aprovações</span>
                </button>
              )}
            </div>

            <div
              role="tablist"
              aria-label="Cenários de consulta de estoque"
              className="grid grid-cols-1 md:grid-cols-3 gap-3"
            >
              {STOCK_FALLBACK_CATALOG.map((item) => {
                const active = item.id === activeItem.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`stock-item-${item.id}`}
                    onClick={() => handleSelectDemoItem(item.id)}
                    className={`text-left p-4 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                      active
                        ? 'bg-white/10 border-emerald-400 text-white'
                        : 'bg-white/[0.03] border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <p className="text-[11px] font-mono tabular-nums text-emerald-300">
                      {item.sku} ·{' '}
                      {item.inStockQty > 0 ? `${item.inStockQty} un. em estoque` : 'Saldo 0'}
                    </p>
                    <p className="text-sm font-bold text-white leading-snug">{item.name}</p>
                    <p className="text-xs text-slate-400">{item.category}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Cascade Evaluation Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: External Stock Lookup + Similars */}
            <div className="lg:col-span-6 space-y-5">
              <div className="p-5 rounded-xl bg-white/[0.04] border border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-300">Pedido recebido no WhatsApp</span>
                  <span className="font-mono tabular-nums text-slate-400">{activeItem.sku}</span>
                </div>
                <p className="text-sm text-white leading-relaxed">“{activeItem.customerRequest}”</p>
                <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-300">{activeItem.warehouseLabel}</span>
                  <span
                    className={`font-mono tabular-nums font-semibold ${
                      activeItem.inStockQty > 0 ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {activeItem.inStockQty > 0
                      ? `Disponível · ${formatBRL(activeItem.priceBRL)}`
                      : 'Indisponível para pronta entrega'}
                  </span>
                </div>
              </div>

              {/* Similars Available in Stock */}
              {activeItem.similars.length > 0 ? (
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-emerald-300">
                    2. Similares encontrados em estoque no servidor externo (oferta imediata)
                  </p>
                  <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-white/[0.03] overflow-hidden">
                    {activeItem.similars.map((sim) => (
                      <div key={sim.sku} className="p-4 space-y-1.5">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-white">{sim.name}</p>
                            <p className="text-xs text-slate-300 mt-0.5">{sim.matchReason}</p>
                          </div>
                          <span className="text-sm font-bold font-mono tabular-nums text-emerald-300 shrink-0">
                            {formatBRL(sim.priceBRL)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                          {sim.sku} · {sim.inStockQty} un. em estoque · {sim.deliveryEta}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-emerald-400/25 bg-emerald-500/10 text-xs text-emerald-200 leading-relaxed">
                  Como o SKU pedido tem saldo positivo no servidor conectado, a IA oferece compra
                  imediata com reserva automática sem precisar acionar similares ou fornecedores.
                </div>
              )}
            </div>

            {/* Right Column: Supplier Quote + Manager Approval Gate + Live AI Response */}
            <div className="lg:col-span-6 space-y-5">
              {activeItem.inStockQty === 0 && (
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-emerald-300">
                    3. Trava de sob encomenda — aprove um orçamento ou dê o aval do gerente:
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Supplier Quote Gate */}
                    <div className="p-4 rounded-xl bg-white/[0.04] border border-white/10 flex flex-col justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                          <Building2 className="w-4 h-4 text-emerald-300 shrink-0" />
                          <span>Orçamento do fornecedor</span>
                        </div>
                        <p className="text-xs text-slate-300">
                          {activeItem.supplierQuote.supplierName}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-slate-400">
                          Custo {formatBRL(activeItem.supplierQuote.costBRL)} · Venda{' '}
                          {formatBRL(activeItem.supplierQuote.customerPriceBRL)} ·{' '}
                          {activeItem.supplierQuote.leadTimeDays} dias úteis
                        </p>
                      </div>

                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          data-testid="approve-supplier-quote"
                          aria-pressed={supplierQuoteStatus === 'approved'}
                          onClick={() =>
                            setSupplierQuoteStatus((prev) =>
                              prev === 'approved' ? 'pending' : 'approved',
                            )
                          }
                          className={`flex-1 min-w-0 px-2.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap truncate cursor-pointer ${
                            supplierQuoteStatus === 'approved'
                              ? 'bg-emerald-400 text-slate-950'
                              : 'bg-white/10 text-white hover:bg-white/20'
                          }`}
                        >
                          {supplierQuoteStatus === 'approved' ? 'Aprovado' : 'Aprovar'}
                        </button>
                        <button
                          type="button"
                          data-testid="reject-supplier-quote"
                          aria-pressed={supplierQuoteStatus === 'rejected'}
                          onClick={() =>
                            setSupplierQuoteStatus((prev) =>
                              prev === 'rejected' ? 'pending' : 'rejected',
                            )
                          }
                          className={`shrink-0 px-2.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                            supplierQuoteStatus === 'rejected'
                              ? 'bg-rose-500/80 text-white'
                              : 'bg-white/5 text-slate-300 hover:bg-white/15'
                          }`}
                        >
                          Recusar
                        </button>
                      </div>
                    </div>

                    {/* Manager Approval Gate */}
                    <div className="p-4 rounded-xl bg-white/[0.04] border border-white/10 flex flex-col justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                          <UserCheck className="w-4 h-4 text-emerald-300 shrink-0" />
                          <span>Aval do gerente</span>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          {activeItem.managerRuleLabel}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          data-testid="approve-manager-gate"
                          aria-pressed={managerApprovalStatus === 'approved'}
                          onClick={() =>
                            setManagerApprovalStatus((prev) =>
                              prev === 'approved' ? 'pending' : 'approved',
                            )
                          }
                          className={`flex-1 min-w-0 px-2.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap truncate cursor-pointer ${
                            managerApprovalStatus === 'approved'
                              ? 'bg-emerald-400 text-slate-950'
                              : 'bg-white/10 text-white hover:bg-white/20'
                          }`}
                        >
                          {managerApprovalStatus === 'approved' ? 'Aval dado' : 'Dar aval'}
                        </button>
                        <button
                          type="button"
                          data-testid="reject-manager-gate"
                          aria-pressed={managerApprovalStatus === 'rejected'}
                          onClick={() =>
                            setManagerApprovalStatus((prev) =>
                              prev === 'rejected' ? 'pending' : 'rejected',
                            )
                          }
                          className={`shrink-0 px-2.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                            managerApprovalStatus === 'rejected'
                              ? 'bg-rose-500/80 text-white'
                              : 'bg-white/5 text-slate-300 hover:bg-white/15'
                          }`}
                        >
                          Negar
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Live Computed AI WhatsApp Reply Preview */}
              <div
                data-testid="stock-decision-result"
                data-stage={decision.stage}
                className={`p-5 rounded-xl border space-y-3 ${statusToneClasses}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <GreenMascot size={36} interactive={false} />
                    <div>
                      <p className="text-[11px] font-semibold opacity-90">
                        Resposta automática do agente no WhatsApp
                      </p>
                      <p
                        data-testid="stock-decision-headline"
                        className="text-sm font-bold text-white"
                      >
                        {decision.headline}
                      </p>
                    </div>
                  </div>
                  {decision.stage === 'backorder_blocked' ? (
                    <XCircle className="w-5 h-5 shrink-0 text-amber-300" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="w-5 h-5 shrink-0 text-emerald-300" aria-hidden="true" />
                  )}
                </div>

                <p
                  data-testid="stock-decision-reply"
                  className="text-sm text-slate-100 leading-relaxed bg-slate-950/55 rounded-lg p-3.5 border border-white/10"
                >
                  “{decision.aiReplyPreview}”
                </p>

                <p className="text-[11px] text-slate-300">{decision.auditSummary}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
