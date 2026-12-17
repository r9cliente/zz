import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Lock,
  MessageSquare,
  Minus,
  Package,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Truck,
  Zap,
} from 'lucide-react';
import type { NicheCatalogItem } from '../api';
import { formatBRL } from '../../shared/consortium';
import {
  ECOMMERCE_ADDONS,
  ECOMMERCE_FAQS,
  ECOMMERCE_INTEGRATIONS,
  ECOMMERCE_METRICS,
  ECOMMERCE_SCENARIOS,
  ECOMMERCE_STOREFRONT_DEMO_ITEMS,
  EXTERNAL_STOCK_CONNECTORS,
  computeEcommerceAddonsTotal,
  computeEcommerceRecoveryImpact,
  type EcommerceAddonId,
  type ExternalStockConnectorOption,
} from '../../shared/ecommercePlaybook';
import { PLAN_LIST, PLAN_SPECS, type PlanId } from '../../shared/tenants';
import type { TenantKnowledgeInput } from '../../shared/tenantKnowledge';
import { trackDedicatedCtaEvent, useSiteAnalyticsTracker } from '../siteTracker';
import {
  buildOnboardingTrackEvent,
  type OnboardingTriggerContext,
} from '../../shared/onboardingTrigger';
import {
  CompanyIntelligenceFields,
  createEmptyCompanyIntelligenceDraft,
  draftToCompanyProfileInput,
} from './CompanyIntelligenceFields';
import { LandingHowToConnectExact } from './LandingHowToConnectExact';
import { EcommerceVisualSearchSection } from './EcommerceVisualSearchSection';
import { EcommerceAddonsSection } from './EcommerceAddonsSection';
import { CookieConsentBanner } from './CookieConsentBanner';
import { MascotCursorGuide, type MascotArrivalInfo } from './MascotCursorGuide';
import { OnboardingModalPopover } from './OnboardingModalPopover';
import { ThemeToggleButton } from './ThemeProvider';
import type { WhatsAppBotModeUpdateInput } from '../../shared/whatsappBotMode';
import ecommerceStudioPhoto from '../../assets/images/ecommerce_studio_commerce_1797079892687.jpg';

interface EcommerceSalesPageProps {
  niches: NicheCatalogItem[];
  activeTenantName?: string;
  onProvisionTenant: (payload: {
    companyName: string;
    ownerName: string;
    ownerEmail: string;
    ownerPhone: string;
    nicheId: string;
    planId: PlanId;
    companyProfile?: TenantKnowledgeInput;
    runInitialScan?: boolean;
    whatsappBotMode?: WhatsAppBotModeUpdateInput;
  }) => Promise<void>;
  onOpenSignup?: () => void;
  onOpenWorkspace: () => void;
  onNavigateHome: () => void;
}

export function EcommerceSalesPage({
  niches,
  activeTenantName,
  onProvisionTenant,
  onOpenSignup,
  onOpenWorkspace,
  onNavigateHome,
}: EcommerceSalesPageProps) {
  const { consent, updateConsent } = useSiteAnalyticsTracker('/ecommerce', true);
  const ecommerceNiche = niches.find((n) => n.id === 'ecommerce') ?? niches[0] ?? null;

  // Interactive Commerce Scenarios
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const activeScenario = ECOMMERCE_SCENARIOS[scenarioIdx] ?? ECOMMERCE_SCENARIOS[0];

  // Interactive WhatsApp Storefront & Bag Simulator
  const [bagQty, setBagQty] = useState<Record<string, number>>({
    [ECOMMERCE_STOREFRONT_DEMO_ITEMS[0].id]: 1,
  });
  const [checkoutSimulated, setCheckoutSimulated] = useState(false);

  // Live GMV & Cart Recovery Calculator
  const [monthlyOrders, setMonthlyOrders] = useState(400);
  const [avgOrderValue, setAvgOrderValue] = useState(290);
  const [cartAbandonmentPercent, setCartAbandonmentPercent] = useState(68);
  const [aiRecoveryRatePercent, setAiRecoveryRatePercent] = useState(26);

  const recoveryImpact = useMemo(
    () =>
      computeEcommerceRecoveryImpact({
        monthlyOrders,
        avgOrderValue,
        cartAbandonmentPercent,
        aiRecoveryRatePercent,
      }),
    [monthlyOrders, avgOrderValue, cartAbandonmentPercent, aiRecoveryRatePercent],
  );

  // Hero visual error fallback
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  // Signup form, add-ons & pricing state
  const [planId, setPlanId] = useState<PlanId>('pro');
  const [billingCycle, setBillingCycle] = useState<'annual' | 'monthly'>('annual');
  const [selectedAddons, setSelectedAddons] = useState<EcommerceAddonId[]>([
    'external-stock-connector',
    'smart-similars-engine',
  ]);
  const [selectedConnectorId, setSelectedConnectorId] =
    useState<ExternalStockConnectorOption['id']>('custom-server');
  const [companyName, setCompanyName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [storePlatform, setStorePlatform] = useState('Shopify');
  const [companyDraft, setCompanyDraft] = useState(() => createEmptyCompanyIntelligenceDraft());
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingTrigger, setOnboardingTrigger] = useState<OnboardingTriggerContext | null>(null);

  const toggleAddon = (id: EcommerceAddonId) => {
    setSelectedAddons((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const selectedAddonsSummary = useMemo(
    () => computeEcommerceAddonsTotal(selectedAddons, billingCycle),
    [selectedAddons, billingCycle],
  );

  const bagItems = ECOMMERCE_STOREFRONT_DEMO_ITEMS.map((item) => ({
    item,
    qty: bagQty[item.id] ?? 0,
  })).filter((entry) => entry.qty > 0);

  const bagCount = bagItems.reduce((sum, entry) => sum + entry.qty, 0);
  const bagSubtotal = bagItems.reduce((sum, entry) => sum + entry.item.priceBRL * entry.qty, 0);
  const bagPixTotal = Math.round(bagSubtotal * 0.95);

  const adjustBag = (productId: string, delta: number) => {
    setCheckoutSimulated(false);
    setBagQty((prev) => {
      const next = Math.max(0, Math.min(5, (prev[productId] ?? 0) + delta));
      return { ...prev, [productId]: next };
    });
  };

  const openOnboardingWithTracking = (ctx: OnboardingTriggerContext) => {
    const tracked = buildOnboardingTrackEvent(ctx);
    void trackDedicatedCtaEvent(tracked);
    setOnboardingTrigger(ctx);
    setOnboardingOpen(true);
  };

  const handleHeaderComecarClick = () => {
    openOnboardingWithTracking({
      source: 'direct_click',
      buttonId: 'header-cta-ecommerce',
      buttonLabel: 'Começar Agora',
      sectionId: 'header',
      pagePath: '/ecommerce',
      gesture: 'click',
      triggeredAt: new Date().toISOString(),
    });
  };

  const handleMascotArrived = (info: MascotArrivalInfo) => {
    openOnboardingWithTracking({
      source: 'mascot_drag',
      buttonId: info.targetButtonId,
      buttonLabel: info.targetLabel,
      sectionId: info.targetSectionId,
      pagePath: '/ecommerce',
      mascotKind: info.mascotKind,
      gesture: info.gesture,
      triggeredAt: new Date().toISOString(),
    });
  };

  const scrollToSection = (sectionId: string, presetPlan?: PlanId) => {
    if (presetPlan) setPlanId(presetPlan);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (companyName.trim().length < 2) {
      setFormError('Informe o nome da sua loja virtual para criar o ambiente.');
      return;
    }
    if (ownerName.trim().length < 2) {
      setFormError('Informe o nome do responsável pela operação.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail.trim())) {
      setFormError('Informe um e-mail válido.');
      return;
    }
    if (ownerPhone.replace(/\D/g, '').length < 10) {
      setFormError('Informe um WhatsApp com DDD válido (ex: 11 99999-8888).');
      return;
    }

    setSubmitting(true);
    try {
      const profileInput = draftToCompanyProfileInput(companyDraft);
      const selectedAddonNames = ECOMMERCE_ADDONS.filter((a) =>
        selectedAddons.includes(a.id),
      ).map((a) => a.name);
      const activeConnectorLabel =
        EXTERNAL_STOCK_CONNECTORS.find((c) => c.id === selectedConnectorId)?.label ??
        'Servidor Próprio / API';
      const addonsSuffix =
        selectedAddonNames.length > 0
          ? ` · Conexão de estoque: ${activeConnectorLabel} · Add-ons: ${selectedAddonNames.join(', ')}`
          : ` · Conexão de estoque: ${activeConnectorLabel}`;

      await onProvisionTenant({
        companyName: companyName.trim(),
        ownerName: ownerName.trim(),
        ownerEmail: ownerEmail.trim(),
        ownerPhone: ownerPhone.trim(),
        nicheId: 'ecommerce',
        planId,
        companyProfile: {
          ...profileInput,
          productsServicesSummary: profileInput.productsServicesSummary
            ? `${profileInput.productsServicesSummary} · Plataforma: ${storePlatform}${addonsSuffix}`
            : `Loja virtual integrada via ${storePlatform} com recuperação de carrinho, PIX e rastreio no WhatsApp${addonsSuffix}.`,
        },
        runInitialScan: companyDraft.runInitialScan,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível criar o ambiente.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="antialiased min-h-screen bg-white dark:bg-[#090e1a] text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {/* 3-Zone Editorial Commerce Header */}
      <header className="sticky top-0 z-30 bg-[#070d17]/95 backdrop-blur border-b border-white/10">
        <div className="max-w-6xl mx-auto h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigateHome();
            }}
            className="text-xl font-extrabold tracking-tight whitespace-nowrap shrink-0 flex items-center gap-2"
          >
            <span>
              <span className="text-emerald-400">Zap</span>
              <span className="text-white">SaaSPro</span>
            </span>
            <span className="text-[11px] font-semibold text-emerald-300/90 border-l border-white/20 pl-2">
              Commerce
            </span>
          </a>

          <nav
            aria-label="Navegação E-commerce"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300"
          >
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigateHome();
              }}
              className="inline-flex items-center gap-1.5 hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Site Geral
            </a>
            <a
              href="#ecommerce-busca-foto"
              className="hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
            >
              Busca por Foto
            </a>
            <a
              href="#ecommerce-addons"
              className="hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
            >
              Add-ons
            </a>
            <a
              href="#ecommerce-roi"
              className="hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
            >
              Calculadora GMV
            </a>
            <a
              href="#ecommerce-pricing"
              className="hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
            >
              Planos
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggleButton
              variant="header"
              className="!bg-white/10 !border-white/15 !text-white hover:!bg-white/15"
            />
            <button
              type="button"
              data-track-id="header-cta-ecommerce"
              data-dedicated-track="true"
              data-mascot-cta="comecar-agora"
              data-mascot-cta-priority="3"
              onClick={handleHeaderComecarClick}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs sm:text-sm font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Começar Agora</span>
              <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* 1. Flagship Obsidian E-commerce Hero */}
        <section
          id="ecommerce-hero"
          className="scroll-mt-16 bg-[#070d17] text-white pt-10 pb-12 lg:pt-14 lg:pb-16 border-b border-white/10"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 lg:space-y-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              <div className="lg:col-span-6 space-y-5">
                <p className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-400 tracking-wide">
                  <ShoppingBag className="w-4 h-4 shrink-0" />
                  <span>ZapSaaSPro E-commerce · WhatsApp Commerce &amp; Recuperação de Checkout</span>
                </p>

                <h1 className="text-[clamp(2.1rem,3.9vw,3.25rem)] font-extrabold tracking-tight text-white leading-[1.1] [text-wrap:balance]">
                  Recupere carrinhos abandonados e venda no{' '}
                  <span className="text-emerald-400">WhatsApp</span> no piloto automático
                </h1>

                <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
                  Conecte Shopify, Nuvemshop, WooCommerce, VTEX ou Tray ao seu WhatsApp em minutos.
                  Seu vendedor de IA tira dúvidas de tamanho e frete em segundos, gera PIX Copia e
                  Cola na conversa, rastreia pedidos no ERP e reativa clientes para recompra.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    data-track-id="cta-ecommerce-hero-start"
                    data-mascot-cta="comecar-agora"
                    data-mascot-cta-priority="1"
                    onClick={() => scrollToSection('ecommerce-signup', 'pro')}
                    className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Ativar IA na minha loja
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    data-track-id="cta-ecommerce-open-workspace"
                    onClick={onOpenWorkspace}
                    title={activeTenantName ? `Abrir painel de ${activeTenantName}` : 'Abrir Painel'}
                    className="px-6 py-3.5 text-sm font-semibold text-white bg-white/10 hover:bg-white/15 border border-white/15 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Abrir Painel
                  </button>
                </div>

                <p className="text-xs text-slate-400">
                  14 dias grátis · QR Code ou API Oficial Meta · Catálogo e PIX sincronizados
                </p>
              </div>

              <div className="lg:col-span-6">
                <div className="relative rounded-2xl overflow-hidden border border-white/15 bg-slate-900 shadow-2xl">
                  {!heroImgFailed ? (
                    <img
                      src={ecommerceStudioPhoto}
                      alt="Operação contemporânea de e-commerce direto ao consumidor com preparação de pedidos e atendimento digital"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="w-full aspect-[16/10] object-cover"
                    />
                  ) : (
                    <div className="w-full aspect-[16/10] bg-gradient-to-br from-slate-800 to-slate-950 flex items-center justify-center p-8 text-slate-300">
                      <span className="text-sm font-medium">ZapSaaSPro Commerce Studio</span>
                    </div>
                  )}
                  <div className="bg-slate-950/90 border-t border-white/10 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-emerald-400">
                        Recuperação em tempo real · Webhook de Checkout
                      </p>
                      <p className="text-xs text-slate-300">
                        Pedido #8492 · Jaqueta Linho (M) · PIX confirmado 3 min após abandono
                      </p>
                    </div>
                    <span className="font-mono font-bold tabular-nums text-sm text-white shrink-0">
                      +R$ 369,55
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 4 Key Commerce Metrics Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 pt-6 border-t border-white/10">
              {ECOMMERCE_METRICS.map((metric) => (
                <div key={metric.label} className="space-y-1">
                  <p className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-emerald-400">
                    {metric.value}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-300 leading-snug">{metric.label}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 2. Interactive 4-Scenario WhatsApp Commerce Simulator */}
        <section
          id="ecommerce-conversas"
          className="scroll-mt-16 bg-slate-50/80 dark:bg-slate-900/50 border-b border-slate-200/80 dark:border-slate-800 py-16 lg:py-24"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="max-w-3xl space-y-3">
              <p className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>Simulador de Conversas · Venda, Recuperação &amp; Pós-Venda</span>
              </p>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
                Veja como sua equipe de IA atua em cada etapa da jornada de compra
              </h2>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Alterne entre os quatro fluxos que mais geram faturamento e reduzem custos de SAC em
                lojas virtuais brasileiras.
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Cenários de E-commerce no WhatsApp"
              className="flex flex-wrap gap-2"
            >
              {ECOMMERCE_SCENARIOS.map((sc, idx) => (
                <button
                  key={sc.id}
                  type="button"
                  role="tab"
                  aria-selected={scenarioIdx === idx}
                  onClick={() => setScenarioIdx(idx)}
                  className={`px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-xl border transition-colors whitespace-nowrap cursor-pointer ${
                    scenarioIdx === idx
                      ? 'bg-slate-950 dark:bg-emerald-500 text-white dark:text-slate-950 border-slate-950 dark:border-emerald-500'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {sc.tabLabel}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* WhatsApp Conversation Window */}
              <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 bg-[#0b4f44] text-white flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold truncate">{activeScenario.customerName}</p>
                    <p className="text-emerald-200/90 truncate text-[11px]">
                      {activeScenario.channelTag}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-emerald-200 whitespace-nowrap shrink-0">
                    {activeScenario.impactBadge}
                  </span>
                </div>

                <div className="p-5 space-y-3 bg-[#f6f5f0] dark:bg-slate-950">
                  {activeScenario.messages.map((msg, idx) => (
                    <div
                      key={`${activeScenario.id}-${idx}`}
                      className={`flex ${msg.sender === 'ia' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[88%] rounded-xl px-4 py-2.5 text-xs sm:text-sm leading-relaxed border space-y-2 ${
                          msg.sender === 'ia'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800/70 text-slate-900 dark:text-emerald-50'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        <p>{msg.text}</p>
                        {msg.card && (
                          <div className="rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-bold text-slate-900 dark:text-white">{msg.card.title}</p>
                              {msg.card.priceBRL && (
                                <span className="text-xs font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                                  {msg.card.priceBRL}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">{msg.card.subtitle}</p>
                            {msg.card.badge && (
                              <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 pt-0.5">
                                {msg.card.badge}
                              </p>
                            )}
                          </div>
                        )}
                        <p className="text-[10px] font-mono tabular-nums text-slate-400 text-right">
                          {msg.sender === 'ia' ? 'Vendedor IA · ' : ''}
                          {msg.time}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="px-5 py-3.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <p>
                    <span className="font-semibold text-slate-900 dark:text-white">Automação executada: </span>
                    {activeScenario.automationSummary}
                  </p>
                </div>
              </div>

              {/* Commerce AI Squad Summary */}
              <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    Operação de E-commerce em 3 Agentes
                  </p>
                  <h3 className="text-lg font-bold text-slate-950 dark:text-white">{activeScenario.headline}</h3>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  <div className="py-3.5 first:pt-0 space-y-1">
                    <p className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                      Recuperador de Carrinho &amp; PIX
                    </p>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                      Aciona clientes 15 minutos após o abandono de checkout ou vencimento do PIX,
                      quebra objeções de frete/tamanho e gera novo código na hora.
                    </p>
                  </div>
                  <div className="py-3.5 space-y-1">
                    <p className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                      Consultor de Vitrine Multimodal
                    </p>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                      Lê fotos de inspiração, consulta estoque real por SKU, recomenda variações e
                      sugere combos de cross-sell para elevar o ticket médio.
                    </p>
                  </div>
                  <div className="py-3.5 last:pb-0 space-y-1">
                    <p className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <Truck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                      SAC Pós-Venda, Rastreio &amp; Recompra
                    </p>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                      Envia atualizações automáticas de entrega, resolve dúvidas de troca com
                      etiqueta reversa e reativa clientes no ciclo de reposição.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => scrollToSection('ecommerce-signup', 'pro')}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer"
                >
                  Testar na minha loja por 14 dias
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Interactive WhatsApp Storefront & Live Bag Checkout Demo */}
        <section
          id="ecommerce-vitrine"
          className="scroll-mt-16 bg-white dark:bg-[#090e1a] border-b border-slate-200/80 dark:border-slate-800 py-16 lg:py-24"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="max-w-2xl space-y-2.5">
                <p className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <Package className="w-4 h-4 shrink-0" />
                  <span>Vitrine Interativa no WhatsApp Business</span>
                </p>
                <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
                  Seu catálogo sincronizado vira um checkout sem fricção dentro da conversa
                </h2>
                <p className="text-base text-slate-600 dark:text-slate-300">
                  Experimente adicionar produtos à sacola simulada abaixo e veja o resumo automático
                  de PIX que o cliente recebe no WhatsApp.
                </p>
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400 shrink-0">
                Sacola demo:{' '}
                <strong data-testid="ecommerce-bag-count" className="text-slate-950 dark:text-white">
                  {bagCount} {bagCount === 1 ? 'item' : 'itens'}
                </strong>{' '}
                · {formatBRL(bagSubtotal)}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
                {ECOMMERCE_STOREFRONT_DEMO_ITEMS.map((product) => {
                  const qty = bagQty[product.id] ?? 0;
                  return (
                    <article
                      key={product.id}
                      className="bg-slate-50/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">{product.tag}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{product.category}</p>
                        <h3 className="text-sm font-bold text-slate-950 dark:text-white leading-snug">
                          {product.name}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{product.variant}</p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pt-1">
                          “{product.aiPitch}”
                        </p>
                      </div>

                      <div className="space-y-3 pt-3 border-t border-slate-200/80 dark:border-slate-800">
                        <div className="space-y-0.5">
                          <p className="text-lg font-extrabold font-mono tabular-nums text-slate-950 dark:text-white whitespace-nowrap">
                            {formatBRL(product.priceBRL)}
                          </p>
                          <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500 whitespace-nowrap">
                            SKU · {product.sku}
                          </p>
                        </div>

                        {qty === 0 ? (
                          <button
                            type="button"
                            onClick={() => adjustBag(product.id, 1)}
                            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 rounded-xl transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Adicionar à sacola
                          </button>
                        ) : (
                          <div className="flex items-center justify-between bg-white dark:bg-slate-950 border border-emerald-300 dark:border-emerald-700 rounded-xl p-1">
                            <button
                              type="button"
                              aria-label={`Remover 1 unidade de ${product.name}`}
                              onClick={() => adjustBag(product.id, -1)}
                              className="p-1.5 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-xs font-bold font-mono tabular-nums text-emerald-800 dark:text-emerald-300">
                              {qty} na sacola
                            </span>
                            <button
                              type="button"
                              aria-label={`Adicionar 1 unidade de ${product.name}`}
                              onClick={() => adjustBag(product.id, 1)}
                              className="p-1.5 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Simulated WhatsApp Checkout Card */}
              <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5 shadow-xs">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      Prévia do Checkout no WhatsApp
                    </p>
                    <h3 className="text-base font-bold text-slate-950 dark:text-white">
                      Resumo automático enviado pela IA
                    </h3>
                  </div>
                  <ShoppingBag className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                </div>

                {bagItems.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
                    Adicione pelo menos 1 produto ao lado para simular o carrinho e o código PIX
                    instantâneo no WhatsApp.
                  </p>
                ) : (
                  <>
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {bagItems.map(({ item, qty }) => (
                        <li
                          key={item.id}
                          className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 dark:text-white truncate">
                              {qty}× {item.name}
                            </p>
                            <p className="text-slate-500 dark:text-slate-400">{item.sku}</p>
                          </div>
                          <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white shrink-0">
                            {formatBRL(item.priceBRL * qty)}
                          </span>
                        </li>
                      ))}
                    </ul>

                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                        <span>Subtotal</span>
                        <span className="font-mono tabular-nums">{formatBRL(bagSubtotal)}</span>
                      </div>
                      <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400 font-semibold">
                        <span>Desconto incentivo PIX (5%)</span>
                        <span className="font-mono tabular-nums">
                          -{formatBRL(bagSubtotal - bagPixTotal)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-sm font-bold text-slate-950 dark:text-white">
                        <span>Total no PIX</span>
                        <span
                          data-testid="ecommerce-bag-pix-total"
                          className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400"
                        >
                          {formatBRL(bagPixTotal)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid="simulate-whatsapp-pix-btn"
                      onClick={() => setCheckoutSimulated(true)}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer"
                    >
                      <Zap className="w-4 h-4" />
                      Simular Checkout PIX no WhatsApp
                    </button>

                    {checkoutSimulated && (
                      <div
                        data-testid="ecommerce-checkout-confirmed"
                        role="status"
                        className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/80 space-y-1 text-xs"
                      >
                        <p className="font-bold text-emerald-900 dark:text-emerald-200">
                          Pedido #4829 confirmado — PIX aprovado · Preparando envio
                        </p>
                        <p className="text-emerald-800 dark:text-emerald-300 leading-relaxed">
                          Baixa automática no ERP concluída, NF-e emitida e código de rastreio
                          agendado para disparo no WhatsApp do cliente.
                        </p>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 4. Interactive E-commerce Cart Abandonment & GMV Recovery Calculator */}
        <section
          id="ecommerce-roi"
          className="scroll-mt-16 bg-[#070d17] text-white py-16 lg:py-24 border-b border-white/10"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="max-w-3xl space-y-2.5">
              <p className="text-xs font-semibold text-emerald-400">
                Simulador exclusivo de faturamento recuperado (GMV)
              </p>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
                Quanto dinheiro sua loja deixa na mesa em carrinhos abandonados?
              </h2>
              <p className="text-sm sm:text-base text-slate-300">
                Ajuste o volume real da sua operação e veja a projeção conservadora de pedidos
                recuperados via WhatsApp IA.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-5 bg-white/5 border border-white/10 rounded-2xl p-6">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="ecom-orders-month" className="text-slate-200 font-medium">
                      Pedidos pagos por mês
                    </label>
                    <span className="font-mono font-bold tabular-nums text-emerald-300">
                      {monthlyOrders.toLocaleString('pt-BR')} pedidos
                    </span>
                  </div>
                  <input
                    id="ecom-orders-month"
                    type="range"
                    min={50}
                    max={5000}
                    step={50}
                    value={monthlyOrders}
                    onChange={(e) => setMonthlyOrders(Number(e.target.value))}
                    className="w-full accent-emerald-400 cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="ecom-aov" className="text-slate-200 font-medium">
                      Ticket médio da loja
                    </label>
                    <span className="font-mono font-bold tabular-nums text-emerald-300">
                      {formatBRL(avgOrderValue)}
                    </span>
                  </div>
                  <input
                    id="ecom-aov"
                    type="range"
                    min={60}
                    max={2500}
                    step={10}
                    value={avgOrderValue}
                    onChange={(e) => setAvgOrderValue(Number(e.target.value))}
                    className="w-full accent-emerald-400 cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="ecom-abandonment" className="text-slate-200 font-medium">
                      Taxa atual de abandono de checkout
                    </label>
                    <span className="font-mono font-bold tabular-nums text-emerald-300">
                      {cartAbandonmentPercent}%
                    </span>
                  </div>
                  <input
                    id="ecom-abandonment"
                    type="range"
                    min={35}
                    max={85}
                    step={1}
                    value={cartAbandonmentPercent}
                    onChange={(e) => setCartAbandonmentPercent(Number(e.target.value))}
                    className="w-full accent-emerald-400 cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="ecom-recovery" className="text-slate-200 font-medium">
                      Conversão de recuperação no WhatsApp IA
                    </label>
                    <span className="font-mono font-bold tabular-nums text-emerald-300">
                      {aiRecoveryRatePercent}%
                    </span>
                  </div>
                  <input
                    id="ecom-recovery"
                    type="range"
                    min={10}
                    max={40}
                    step={1}
                    value={aiRecoveryRatePercent}
                    onChange={(e) => setAiRecoveryRatePercent(Number(e.target.value))}
                    className="w-full accent-emerald-400 cursor-pointer"
                  />
                </div>
              </div>

              <div className="lg:col-span-6 bg-white/5 border border-white/15 rounded-2xl p-6 space-y-5">
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                    <p className="text-xs text-slate-300">Carrinhos abandonados/mês</p>
                    <p
                      data-testid="ecom-abandoned-carts"
                      className="mt-1 text-2xl font-bold font-mono tabular-nums text-white"
                    >
                      {recoveryImpact.estimatedAbandonedCartsPerMonth.toLocaleString('pt-BR')}
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                    <p className="text-xs text-slate-300">Pedidos recuperados/mês</p>
                    <p
                      data-testid="ecom-recovered-orders"
                      className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-300"
                    >
                      +{recoveryImpact.recoveredOrdersPerMonth.toLocaleString('pt-BR')}
                    </p>
                  </div>
                </div>

                <div className="p-5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 space-y-1.5">
                  <p className="text-xs font-medium text-emerald-200">
                    Faturamento extra recuperado (GMV)
                  </p>
                  <p
                    data-testid="ecom-monthly-gmv"
                    className="text-3xl sm:text-4xl font-extrabold font-mono tabular-nums text-white"
                  >
                    {formatBRL(recoveryImpact.monthlyRevenueRecovered)}
                    <span className="text-sm font-normal text-emerald-200"> / mês</span>
                  </p>
                  <p className="text-xs text-emerald-200/90 font-mono tabular-nums">
                    Projeção 12 meses: {formatBRL(recoveryImpact.annualRevenueRecovered)} ·{' '}
                    {recoveryImpact.sacHoursSavedPerWeek}h/sem poupadas no SAC · ROI estimado{' '}
                    {recoveryImpact.roiMultiple}×
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => scrollToSection('ecommerce-signup', 'pro')}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 text-sm font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-xl transition-colors cursor-pointer"
                >
                  Ativar recuperação de carrinho na minha loja
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Native E-commerce Ecosystem Integrations */}
        <section
          id="ecommerce-integracoes"
          className="scroll-mt-16 bg-white dark:bg-[#090e1a] border-b border-slate-200/80 dark:border-slate-800 py-16 lg:py-24"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="max-w-3xl space-y-2.5">
              <p className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <RefreshCw className="w-4 h-4 shrink-0" />
                <span>Integrações Nativas via Webhook &amp; API</span>
              </p>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
                Pluga direto na sua plataforma de loja, ERP, gateway de PIX e frete
              </h2>
              <p className="text-base text-slate-600 dark:text-slate-300">
                Sem planilhas manuais: cada evento da sua loja dispara a conversa certa no momento
                exato.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {ECOMMERCE_INTEGRATIONS.map((integration) => (
                <article
                  key={integration.name}
                  className="bg-slate-50/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2"
                >
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    {integration.category}
                  </p>
                  <h3 className="text-base font-bold text-slate-950 dark:text-white">{integration.name}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{integration.triggers}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 5A. Intelligent Visual Product Search by Customer Photo (Gemini Vision + OCR + Stock/Similars/Backorder) */}
        <EcommerceVisualSearchSection
          isAddonSelected={selectedAddons.includes('visual-photo-search')}
          onToggleVisualAddon={toggleAddon}
          billingCycle={billingCycle}
          onProceedToSignup={() => scrollToSection('ecommerce-signup')}
        />

        {/* 5B. E-commerce Add-ons: External Stock/Server, Similars & Supplier/Manager Backorder Approval */}
        <EcommerceAddonsSection
          selectedAddons={selectedAddons}
          onToggleAddon={toggleAddon}
          selectedConnectorId={selectedConnectorId}
          onSelectConnector={setSelectedConnectorId}
          billingCycle={billingCycle}
          onProceedToSignup={() => scrollToSection('ecommerce-signup')}
        />

        {/* 6. Exact 5-Step Connection Experience */}
        <LandingHowToConnectExact
          onStartNow={() => scrollToSection('ecommerce-signup', 'pro')}
          onGoToPricing={() => scrollToSection('ecommerce-pricing')}
        />

        {/* 7. Dedicated E-commerce Provisioning Form */}
        <section
          id="ecommerce-signup"
          className="scroll-mt-16 bg-slate-50/70 dark:bg-slate-900/50 border-y border-slate-200/80 dark:border-slate-800 py-16 lg:py-24"
        >
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="text-center space-y-2.5">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Exclusivo para Lojas Virtuais &amp; D2C
              </p>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
                Ative o WhatsApp Commerce da sua loja em menos de 2 minutos
              </h2>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Seu ambiente já nasce configurado com recuperação de carrinho abandonado, PIX Copia
                e Cola, consulta de rastreio e catálogo sincronizado.
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
              {ecommerceNiche && (
                <div className="pb-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">Ambiente pré-configurado</p>
                    <p className="text-base font-bold text-slate-900 dark:text-white">{ecommerceNiche.name}</p>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">14 dias grátis</span>
                </div>
              )}

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label
                      htmlFor="ecom-signup-company"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Nome da loja virtual
                    </label>
                    <input
                      id="ecom-signup-company"
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Ex: Atelier Urbano Store"
                      className="w-full px-3 py-2.5 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="ecom-signup-owner"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Responsável
                    </label>
                    <input
                      id="ecom-signup-owner"
                      type="text"
                      required
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="Ex: Marina Vasconcelos"
                      className="w-full px-3 py-2.5 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label
                      htmlFor="ecom-signup-email"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      E-mail da loja
                    </label>
                    <input
                      id="ecom-signup-email"
                      type="email"
                      required
                      value={ownerEmail}
                      onChange={(e) => setOwnerEmail(e.target.value)}
                      placeholder="contato@sualoja.com.br"
                      className="w-full px-3 py-2.5 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="ecom-signup-phone"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      WhatsApp comercial
                    </label>
                    <input
                      id="ecom-signup-phone"
                      type="tel"
                      required
                      value={ownerPhone}
                      onChange={(e) => setOwnerPhone(e.target.value)}
                      placeholder="(11) 99999-8888"
                      className="w-full px-3 py-2.5 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label
                      htmlFor="ecom-signup-platform"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Plataforma principal
                    </label>
                    <select
                      id="ecom-signup-platform"
                      value={storePlatform}
                      onChange={(e) => setStorePlatform(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    >
                      <option value="Shopify">Shopify</option>
                      <option value="Nuvemshop">Nuvemshop</option>
                      <option value="WooCommerce">WooCommerce</option>
                      <option value="VTEX">VTEX</option>
                      <option value="Tray / Yampi">Tray / Yampi</option>
                      <option value="Loja Integrada / Outra">Loja Integrada / Outra</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="ecom-signup-plan"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Licença inicial
                    </label>
                    <select
                      id="ecom-signup-plan"
                      value={planId}
                      onChange={(e) => setPlanId(e.target.value as PlanId)}
                      className="w-full px-3 py-2.5 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    >
                      <option value="trial">Trial 14 dias — R$ 0 (300 msgs, 1 WhatsApp)</option>
                      <option value="starter">Starter — R$ 197/mês (2.500 msgs, 1 WhatsApp)</option>
                      <option value="pro">Pro — R$ 497/mês (15.000 msgs, 5 WhatsApps)</option>
                      <option value="enterprise">
                        Enterprise — R$ 1.290/mês (80.000 msgs, 20 WhatsApps)
                      </option>
                    </select>
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                    <div className="space-y-1">
                      <label
                        htmlFor="ecom-signup-stock-origin"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Origem do estoque externo
                      </label>
                      <select
                        id="ecom-signup-stock-origin"
                        value={selectedConnectorId}
                        onChange={(e) =>
                          setSelectedConnectorId(
                            e.target.value as ExternalStockConnectorOption['id'],
                          )
                        }
                        className="w-full px-3 py-2.5 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      >
                        {EXTERNAL_STOCK_CONNECTORS.map((connector) => (
                          <option key={connector.id} value={connector.id}>
                            {connector.label} — {connector.subtitle}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 text-xs pb-2">
                      <span className="text-slate-600 dark:text-slate-400">
                        Add-ons incluídos ({selectedAddonsSummary.count}):
                      </span>
                      <span
                        data-testid="signup-addons-summary-total"
                        className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400"
                      >
                        +{formatBRL(selectedAddonsSummary.effectiveTotal)}/mês
                      </span>
                      <button
                        type="button"
                        onClick={() => scrollToSection('ecommerce-addons')}
                        className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline cursor-pointer whitespace-nowrap"
                      >
                        Ajustar
                      </button>
                    </div>
                  </div>

                  {selectedAddons.length > 0 && (
                    <p
                      data-testid="signup-selected-addons-list"
                      className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed"
                    >
                      Módulos ativos:{' '}
                      {ECOMMERCE_ADDONS.filter((a) => selectedAddons.includes(a.id))
                        .map((a) => a.name)
                        .join(' · ')}
                    </p>
                  )}
                </div>

                <CompanyIntelligenceFields
                  idPrefix="ecom"
                  value={companyDraft}
                  onChange={setCompanyDraft}
                  compact
                />

                {formError && (
                  <p
                    role="alert"
                    className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800/70 rounded-lg px-3 py-2"
                  >
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  data-track-id="submit-signup-ecommerce"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {submitting ? 'Provisionando sua loja...' : 'Criar ambiente de E-commerce agora'}
                  <ArrowRight className="w-4 h-4" />
                </button>

                <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
                  Licença imediata ({PLAN_SPECS[planId].maxSessions} sessão(ões) ·{' '}
                  {PLAN_SPECS[planId].monthlyMessagesLimit.toLocaleString('pt-BR')} msgs/mês).
                </p>
              </form>
            </div>
          </div>
        </section>

        {/* 8. Vertical Pricing */}
        <section id="ecommerce-pricing" className="scroll-mt-16 bg-white dark:bg-[#090e1a] py-16 lg:py-24">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="text-center max-w-2xl mx-auto space-y-4">
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white">
                Planos para E-commerce e Operações D2C
              </h2>
              <p className="text-base text-slate-600 dark:text-slate-300">
                Pague com a primeira semana de carrinhos recuperados. Sem comissão sobre suas
                vendas.
              </p>

              <div className="pt-2 flex justify-center">
                <div
                  role="tablist"
                  aria-label="Ciclo de cobrança"
                  className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={billingCycle === 'annual'}
                    onClick={() => setBillingCycle('annual')}
                    className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                      billingCycle === 'annual'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Anual (20% de desconto)
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={billingCycle === 'monthly'}
                    onClick={() => setBillingCycle('monthly')}
                    className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                      billingCycle === 'monthly'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Mensal
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {PLAN_LIST.map((plan) => {
                const effectivePrice =
                  billingCycle === 'annual'
                    ? Math.round(plan.monthlyPriceBRL * 0.8)
                    : plan.monthlyPriceBRL;

                return (
                  <article
                    key={plan.id}
                    className={`bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6 border transition-all ${
                      plan.recommended
                        ? 'border-emerald-600 dark:border-emerald-500 ring-1 ring-emerald-600 dark:ring-emerald-500 shadow-lg shadow-emerald-900/5'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white">{plan.name}</h3>
                        {plan.recommended && (
                          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            Ideal para Lojas
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-600 dark:text-slate-300">{plan.audience}</p>
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                        {billingCycle === 'annual' && (
                          <p className="text-xs text-slate-400 dark:text-slate-500 line-through font-mono">
                            {formatBRL(plan.monthlyPriceBRL)}/mês
                          </p>
                        )}
                        <span className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums">
                          {formatBRL(effectivePrice)}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400"> / mês</span>
                      </div>

                      <ul className="space-y-2.5 pt-2 text-sm text-slate-700 dark:text-slate-300">
                        {plan.highlights.map((item) => (
                          <li key={item} className="flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      data-track-id={`ecommerce-pricing-${plan.id}`}
                      onClick={() => scrollToSection('ecommerce-signup', plan.id)}
                      className={`w-full py-3 px-4 text-sm font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                        plan.recommended
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                          : 'bg-slate-900 dark:bg-slate-800 text-white hover:bg-slate-800 dark:hover:bg-slate-700'
                      }`}
                    >
                      Começar com {plan.name}
                    </button>
                  </article>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-8 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-start gap-3">
                <Lock className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Zero Comissão sobre Vendas</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Assinatura fixa mensal — 100% do GMV recuperado fica na sua loja.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Zap className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Pronto para Black Friday</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Suporte à API Oficial do WhatsApp para picos simultâneos sem fila.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">14 Dias de Teste Real</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Conecte seus webhooks, meça as vendas recuperadas e decida sem amarras.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 9. E-commerce FAQs */}
        <section
          id="faq"
          className="scroll-mt-16 bg-slate-50/70 dark:bg-slate-900/50 border-t border-slate-200/80 dark:border-slate-800 py-16 lg:py-20"
        >
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="text-center space-y-2">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
                Perguntas frequentes sobre WhatsApp Commerce
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
                Tudo o que lojistas perguntam antes de conectar a loja ao ZapSaaSPro.
              </p>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 overflow-hidden">
              {ECOMMERCE_FAQS.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={item.question}>
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                    >
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{item.question}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 transition-transform ${
                          isOpen ? 'rotate-180 text-emerald-600 dark:text-emerald-400' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-6 pb-5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {item.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Clean Footer */}
      <footer className="bg-white dark:bg-[#090e1a] border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row items-center justify-between gap-6 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
            <span className="text-base font-extrabold tracking-tight">
              <span className="text-emerald-600 dark:text-emerald-400">Zap</span>
              <span className="text-slate-900 dark:text-white">SaaSPro</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>WhatsApp Commerce &amp; Recuperação de Carrinho com IA para E-commerce</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 font-medium">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigateHome();
              }}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Página Geral (Todos os Negócios)
            </a>
            <a href="#ecommerce-conversas" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Recuperação IA
            </a>
            <a href="#ecommerce-roi" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Calculadora GMV
            </a>
            <a href="#ecommerce-pricing" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Planos
            </a>
            <button
              type="button"
              onClick={onOpenWorkspace}
              className="text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors cursor-pointer"
            >
              Acessar meu Painel
            </button>
          </div>
        </div>
      </footer>

      <CookieConsentBanner consent={consent} onDecide={updateConsent} />
      <MascotCursorGuide
        disabled={onboardingOpen}
        onMascotArrived={handleMascotArrived}
        onActivateCta={(info) =>
          openOnboardingWithTracking({
            source: 'mascot_bubble',
            buttonId: info?.targetButtonId ?? 'header-cta-ecommerce',
            buttonLabel: info?.targetLabel ?? 'Começar Agora',
            sectionId: info?.targetSectionId ?? 'header',
            pagePath: '/ecommerce',
            mascotKind: info?.mascotKind ?? 'green',
            gesture: 'click',
            triggeredAt: new Date().toISOString(),
          })
        }
      />
      <OnboardingModalPopover
        open={onboardingOpen}
        triggerContext={onboardingTrigger}
        niches={niches}
        defaultNicheId="ecommerce"
        pagePath="/ecommerce"
        onClose={() => setOnboardingOpen(false)}
        onProvisionTenant={onProvisionTenant}
        onOpenFullSignup={() =>
          onOpenSignup ? onOpenSignup() : scrollToSection('ecommerce-signup', 'pro')
        }
        onOpenWorkspace={onOpenWorkspace}
      />
    </div>
  );
}
