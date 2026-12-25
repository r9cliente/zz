import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bike,
  Bot,
  CheckCircle2,
  ChevronDown,
  Clock,
  MapPin,
  PackageCheck,
  Radio,
  RotateCcw,
  Route,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react';
import type { NicheCatalogItem } from '../api';
import { formatBRL } from '../../shared/consortium';
import {
  DEFAULT_DELIVERY_RULES,
  buildOptimizedRoutes,
  createSeedDeliveryState,
  parseNaturalLanguageRuleChange,
  type DeliveryRoutingRules,
} from '../../shared/deliveryRouting';
import {
  DELIVERY_HERO_METRICS,
  DELIVERY_PLAYBOOK_FAQS,
  DELIVERY_PRECONDITIONS_SHOWCASE,
  DELIVERY_SCENARIOS,
  computeDeliveryRoutingImpact,
} from '../../shared/deliveryPlaybook';
import { PLAN_LIST, PLAN_SPECS, type PlanId } from '../../shared/tenants';
import type { TenantKnowledgeInput } from '../../shared/tenantKnowledge';
import type { WhatsAppBotModeUpdateInput } from '../../shared/whatsappBotMode';
import { useSiteAnalyticsTracker } from '../siteTracker';
import { DeliveryRouteMap } from './DeliveryRouteMap';
import { CookieConsentBanner } from './CookieConsentBanner';
import { ThemeToggleButton } from './ThemeProvider';
import deliveryHeroPhoto from '../../assets/images/delivery_routing_hero_1798205897814.jpg';

interface DeliverySalesPageProps {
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
  onOpenDeliveryWorkspace: () => void;
  onOpenSignup?: () => void;
  onNavigateHome: () => void;
}

const DEMO_RULE_CHIPS = [
  'Quero até 5 pedidos por rota',
  'Aumenta o raio para 6 km',
  'Separar pedidos grandes',
  'Espera máxima de 10 minutos',
  'Voltar para o padrão',
];

const PRECONDITION_ICONS = [MapPin, PackageCheck, Smartphone, Users];

function renderFormattedText(text: string) {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function DeliverySalesPage({
  niches,
  activeTenantName,
  onProvisionTenant,
  onOpenDeliveryWorkspace,
  onOpenSignup,
  onNavigateHome,
}: DeliverySalesPageProps) {
  const { consent, updateConsent } = useSiteAnalyticsTracker('/para-delivery', true);
  const deliveryNiche = niches.find((n) => n.id === 'delivery') ?? niches[0] ?? null;

  // Live Interactive Preview: 2 independent automation toggles + real routing engine + PT-BR chat
  const demoSeed = useMemo(() => createSeedDeliveryState('demo_sales_preview'), []);
  const [demoAutoBuild, setDemoAutoBuild] = useState(true);
  const [demoAutoDispatch, setDemoAutoDispatch] = useState(false);
  const [demoRules, setDemoRules] = useState<DeliveryRoutingRules>({ ...DEFAULT_DELIVERY_RULES });
  const [demoChatInput, setDemoChatInput] = useState('');
  const [demoChatLog, setDemoChatLog] = useState<
    Array<{ id: string; role: 'user' | 'agent'; text: string; changes?: string[] }>
  >([
    {
      id: 'init',
      role: 'agent',
      text: 'Por padrão já estou agrupando **até 4 paradas por rota**, raio de **4 km** e espera de **8 min** no Pronto. Teste mudar agora: *"quero até 5 pedidos por rota"* ou *"separar pedidos grandes"*.',
    },
  ]);

  const demoRoutesResult = useMemo(() => {
    if (!demoAutoBuild) return { routes: [], unassignedOrderIds: [] };
    const built = buildOptimizedRoutes(demoSeed.config.storeLocation, demoSeed.orders, demoRules, 1, 'auto');
    if (demoAutoDispatch) {
      return {
        ...built,
        routes: built.routes.map((rt, idx) => ({
          ...rt,
          status: 'despachada' as const,
          courierId: demoSeed.couriers[idx]?.id,
          courierName: demoSeed.couriers[idx]?.name,
        })),
      };
    }
    return built;
  }, [demoAutoBuild, demoAutoDispatch, demoRules, demoSeed]);

  const demoOrders = useMemo(() => {
    const map = new Map<string, string>();
    for (const rt of demoRoutesResult.routes) {
      for (const stop of rt.stops) map.set(stop.orderId, rt.id);
    }
    return demoSeed.orders.map((ord) => ({
      ...ord,
      assignedRouteId: map.get(ord.id),
      status: map.has(ord.id) && demoAutoDispatch ? ('em_rota' as const) : ord.status,
    }));
  }, [demoAutoDispatch, demoRoutesResult.routes, demoSeed.orders]);

  const handleApplyDemoRule = (rawMessage: string) => {
    const msg = rawMessage.trim();
    if (!msg) return;
    const res = parseNaturalLanguageRuleChange(msg, demoRules);
    setDemoRules(res.nextRules);
    setDemoAutoBuild(true);
    setDemoChatLog((prev) => [
      ...prev.slice(-6),
      { id: `u_${Date.now()}`, role: 'user', text: msg },
      { id: `a_${Date.now() + 1}`, role: 'agent', text: res.reply, changes: res.changes },
    ]);
    setDemoChatInput('');
  };

  const handleResetDemoRules = () => {
    setDemoRules({ ...DEFAULT_DELIVERY_RULES });
    setDemoChatLog((prev) => [
      ...prev.slice(-6),
      {
        id: `rst_${Date.now()}`,
        role: 'agent',
        text: 'Regras restauradas para o padrão: **4 paradas por rota**, raio de **4 km** e espera de **8 min**.',
        changes: ['Padrão restaurado (4 paradas/rota)'],
      },
    ]);
  };

  // Scenarios Tabs
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const activeScenario = DELIVERY_SCENARIOS[scenarioIdx] ?? DELIVERY_SCENARIOS[0];

  // Savings Calculator
  const [ordersPerDay, setOrdersPerDay] = useState(110);
  const [activeCouriers, setActiveCouriers] = useState(6);
  const [avgMinutesDispatchManual, setAvgMinutesDispatchManual] = useState(3);
  const [avgTicketBRL, setAvgTicketBRL] = useState(80);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [demoChatLog]);

  const savings = useMemo(
    () =>
      computeDeliveryRoutingImpact({
        ordersPerDay,
        activeCouriers,
        avgMinutesDispatchManual,
        avgTicketBRL,
      }),
    [ordersPerDay, activeCouriers, avgMinutesDispatchManual, avgTicketBRL],
  );

  // Plans & Provisioning Form
  const [planId, setPlanId] = useState<PlanId>('pro');
  const [billingCycle, setBillingCycle] = useState<'annual' | 'monthly'>('annual');
  const [companyName, setCompanyName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [operationType, setOperationType] = useState('Hamburgueria / Restaurante');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const scrollToSection = (sectionId: string, presetPlan?: PlanId) => {
    if (presetPlan) setPlanId(presetPlan);
    const el = document.getElementById(sectionId);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (companyName.trim().length < 2) {
      setFormError('Informe o nome do seu restaurante, loja ou operação de delivery.');
      return;
    }
    if (ownerName.trim().length < 2) {
      setFormError('Informe o nome do responsável.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail.trim())) {
      setFormError('Informe um e-mail válido para ativar seu painel.');
      return;
    }
    if (ownerPhone.replace(/\D/g, '').length < 10) {
      setFormError('Informe um WhatsApp válido com DDD.');
      return;
    }

    setSubmitting(true);
    try {
      await onProvisionTenant({
        companyName: companyName.trim(),
        ownerName: ownerName.trim(),
        ownerEmail: ownerEmail.trim().toLowerCase(),
        ownerPhone: ownerPhone.trim(),
        nicheId: deliveryNiche?.id ?? 'delivery',
        planId,
        companyProfile: {
          segmentDetails: `Delivery & Roteirização Automática (${operationType})`,
        },
      });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Não foi possível criar seu ambiente de delivery agora.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-x-hidden">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Início</span>
            </button>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#009966] text-white flex items-center justify-center shrink-0">
                <Bike className="w-4 h-4" />
              </div>
              <div className="leading-tight truncate">
                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  ZapSaaSPro <span className="text-emerald-600 dark:text-emerald-400">Delivery</span>
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 hidden sm:block">
                  Roteirização Automática &amp; Despacho Inteligente
                </p>
              </div>
            </div>
          </div>

          <nav className="hidden lg:flex items-center gap-6 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => scrollToSection('simulador-rotas')}
              className="hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
            >
              Como Funciona
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('pre-requisitos')}
              className="hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
            >
              Condições
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('economia-delivery')}
              className="hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
            >
              Simulador
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('planos-delivery')}
              className="hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
            >
              Planos
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('faq-delivery')}
              className="hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
            >
              FAQ
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggleButton variant="icon" />
            <button
              type="button"
              onClick={onOpenDeliveryWorkspace}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              {activeTenantName ? 'Abrir Painel Delivery' : 'Ver Painel'}
            </button>
            <button
              type="button"
              data-testid="delivery-sales-header-cta"
              onClick={() => scrollToSection('planos-delivery')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold whitespace-nowrap cursor-pointer shadow-sm"
            >
              Testar grátis
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* 1. Hero Section */}
        <section className="relative bg-gradient-to-b from-slate-50 via-white to-white dark:from-slate-900 dark:via-slate-950 dark:to-slate-950 border-b border-slate-200/70 dark:border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-6 space-y-6">
                <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  <Radio className="w-3.5 h-3.5" />
                  <span>Especial para Restaurantes, Pizzarias, Dark Kitchens &amp; Lojas</span>
                </p>

                <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-950 dark:text-white leading-[1.08] [text-wrap:balance]">
                  Pare de montar rotas no grito.{' '}
                  <span className="text-[#009966] dark:text-emerald-400">
                    Deixe o Delivery despachar sozinho.
                  </span>
                </h1>

                <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                  Assim que o pedido entra na coluna <strong>Pronto</strong>, o sistema agrupa até{' '}
                  <strong>4 paradas por rota</strong> (ou a regra que você pedir conversando em
                  português) e envia direto para o próximo motoboy da fila com rastreio GPS ao vivo.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    data-testid="delivery-sales-hero-cta"
                    onClick={() => scrollToSection('planos-delivery', 'pro')}
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#009966] hover:bg-[#007a52] text-white text-sm font-bold shadow-sm transition-colors cursor-pointer"
                  >
                    Ativar Roteirização Automática
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToSection('simulador-rotas')}
                    className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold cursor-pointer"
                  >
                    <Route className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    Testar Agente de Regras
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-4 pt-6 border-t border-slate-200/80 dark:border-slate-800">
                  {DELIVERY_HERO_METRICS.map((metric) => (
                    <div key={metric.label}>
                      <p className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-slate-950 dark:text-white">
                        {metric.value}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {metric.label}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-lg bg-slate-900">
                  {!heroImgFailed ? (
                    <img
                      src={deliveryHeroPhoto}
                      alt="Gerente de operações acompanhando roteirização automática de delivery em tablet junto aos pedidos prontos e motoboy saindo para entrega"
                      onError={() => setHeroImgFailed(true)}
                      className="w-full h-[320px] sm:h-[420px] object-cover object-center"
                    />
                  ) : (
                    <div className="w-full h-[320px] sm:h-[420px] bg-gradient-to-br from-slate-800 to-slate-950 flex items-center justify-center p-8 text-center text-slate-200">
                      <div className="space-y-2">
                        <Bike className="w-10 h-10 mx-auto text-emerald-400" />
                        <p className="font-semibold">Central de Roteirização Automática</p>
                      </div>
                    </div>
                  )}
                  <div className="bg-slate-950/92 px-5 py-4 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-white">
                    <div>
                      <p className="text-xs font-bold text-emerald-400">
                        Coluna Pronto → Rota → Fila de Motoboys
                      </p>
                      <p className="text-xs text-slate-300">
                        Duas chaves independentes para você escolher entre controle manual ou piloto automático.
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-mono font-bold text-emerald-300">
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                      14 dias grátis
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Interactive 2-Toggle + Live Rule Agent Demo + Real SVG Map */}
        <section
          id="simulador-rotas"
          className="scroll-mt-16 py-16 lg:py-24 bg-white dark:bg-slate-950"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="max-w-3xl space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Teste na prática agora mesmo
              </p>
              <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
                Duas chaves independentes + regras que você muda conversando
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Ligue apenas a <strong>montagem automática</strong> se quiser revisar na bancada
                antes de despachar, ou ative o <strong>despacho automático</strong> para rodar tudo
                sem intervenção manual. Em seguida, diga ao agente como quer agrupar suas rotas e
                veja o mapa reorganizar na hora.
              </p>
            </div>

            {/* Two Independent Toggle Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div
                className={`rounded-2xl border p-5 flex items-start justify-between gap-4 transition-colors ${
                  demoAutoBuild
                    ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/25'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Route className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      1. Montar rotas automaticamente
                    </h3>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Agrupa os pedidos prontos respeitando até{' '}
                    <strong className="font-mono">{demoRules.maxStopsPerRoute} paradas</strong> por
                    viagem. Ideal para quem prefere controlar o clique final de despacho.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={demoAutoBuild}
                  data-testid="sales-demo-toggle-build"
                  onClick={() => {
                    const next = !demoAutoBuild;
                    setDemoAutoBuild(next);
                    if (!next) setDemoAutoDispatch(false);
                  }}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    demoAutoBuild ? 'bg-[#009966]' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      demoAutoBuild ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div
                className={`rounded-2xl border p-5 flex items-start justify-between gap-4 transition-colors ${
                  demoAutoDispatch
                    ? 'border-sky-300 dark:border-sky-700 bg-sky-50/40 dark:bg-sky-950/25'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      2. Despachar automaticamente
                    </h3>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Envia cada rota montada direto para o próximo motoboy disponível da fila com
                    rastreamento GPS ativo. Automação de ponta a ponta.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={demoAutoDispatch}
                  data-testid="sales-demo-toggle-dispatch"
                  onClick={() => {
                    const next = !demoAutoDispatch;
                    if (next) setDemoAutoBuild(true);
                    setDemoAutoDispatch(next);
                  }}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    demoAutoDispatch ? 'bg-sky-600' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      demoAutoDispatch ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Interactive Map + Conversational Rules Agent */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-7 space-y-3 flex flex-col">
                <DeliveryRouteMap
                  storeName="Demo Paulista"
                  storeLocation={demoSeed.config.storeLocation}
                  orders={demoOrders}
                  routes={demoRoutesResult.routes}
                  couriers={demoSeed.couriers}
                  maxDetourKm={demoRules.maxDetourKm}
                />

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-3">
                    <p className="text-[10px] font-semibold uppercase text-slate-500">Paradas / rota</p>
                    <p
                      data-testid="sales-demo-max-stops"
                      className="text-xl font-bold font-mono text-slate-950 dark:text-white"
                    >
                      {demoRules.maxStopsPerRoute}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-3">
                    <p className="text-[10px] font-semibold uppercase text-slate-500">Rotas geradas</p>
                    <p
                      data-testid="sales-demo-route-count"
                      className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-400"
                    >
                      {demoRoutesResult.routes.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-3">
                    <p className="text-[10px] font-semibold uppercase text-slate-500">Raio máx.</p>
                    <p className="text-xl font-bold font-mono text-slate-950 dark:text-white">
                      {demoRules.maxDetourKm} km
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-3">
                    <p className="text-[10px] font-semibold uppercase text-slate-500">Modo</p>
                    <p className="text-sm font-bold text-slate-900 dark:text-white mt-1 truncate">
                      {!demoAutoBuild
                        ? 'Manual'
                        : demoAutoDispatch
                          ? 'Auto + Despacho'
                          : 'Só Montagem'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 shrink-0 rounded-lg bg-emerald-100 dark:bg-emerald-950/70 flex items-center justify-center text-emerald-700 dark:text-emerald-300">
                      <Bot className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        Agente de Regras (Demo ao vivo)
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Mude as regras em português
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetDemoRules}
                    className="inline-flex shrink-0 items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Padrão
                  </button>
                </div>

                <div ref={chatScrollRef} className="flex-1 overflow-y-auto p-4 space-y-2.5 max-h-[300px]">
                  {demoChatLog.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[90%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed whitespace-pre-line ${
                          msg.role === 'user'
                            ? 'bg-[#009966] text-white rounded-br-sm'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-bl-sm'
                        }`}
                      >
                        {renderFormattedText(msg.text)}
                        {msg.changes && msg.changes.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-2 pt-1.5 border-t border-slate-200/70 dark:border-slate-700">
                            {msg.changes.map((chg, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[10px] font-semibold"
                              >
                                {chg}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="px-3.5 py-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex flex-wrap gap-1.5">
                  {DEMO_RULE_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => handleApplyDemoRule(chip)}
                      className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-emerald-400 text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleApplyDemoRule(demoChatInput);
                  }}
                  className="p-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={demoChatInput}
                    onChange={(e) => setDemoChatInput(e.target.value)}
                    placeholder='Ex.: "quero até 5 pedidos por rota"...'
                    data-testid="sales-demo-chat-input"
                    className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                  <button
                    type="submit"
                    disabled={!demoChatInput.trim()}
                    data-testid="sales-demo-chat-send"
                    className="inline-flex shrink-0 items-center gap-1 px-3 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Testar
                  </button>
                </form>
              </div>
            </div>
          </div>
        </section>

        {/* 3. The 4 Mandatory Preconditions */}
        <section
          id="pre-requisitos"
          className="scroll-mt-16 py-16 lg:py-20 bg-slate-50 dark:bg-slate-900/50 border-y border-slate-200/80 dark:border-slate-800"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="max-w-3xl space-y-2.5">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="w-4 h-4" />
                Segurança operacional desde o primeiro clique
              </p>
              <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
                As 4 condições que garantem zero despacho errado
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                O painel valida automaticamente cada requisito antes de ligar a automação. Assim sua
                loja nunca despacha um pedido sem endereço no mapa ou para um motoboy offline.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              {DELIVERY_PRECONDITIONS_SHOWCASE.map((item, idx) => {
                const Icon = PRECONDITION_ICONS[idx] ?? CheckCircle2;
                return (
                  <article
                    key={item.index}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="font-mono text-xs font-bold text-slate-400">
                          {item.index}
                        </span>
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-950 dark:text-white leading-snug">
                          {item.title}
                        </h3>
                        <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 mt-1">
                          {item.subtitle}
                        </p>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {item.whyItMatters}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Obrigatório para: {item.requiredFor}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. Use-case Scenarios */}
        <section className="py-16 lg:py-20 bg-white dark:bg-slate-950">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="max-w-3xl space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Feito para a sua operação
              </p>
              <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white">
                Cada operação ajusta a lógica do seu jeito
              </h2>
            </div>

            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Tipos de operação de delivery">
              {DELIVERY_SCENARIOS.map((sc, idx) => (
                <button
                  key={sc.id}
                  type="button"
                  role="tab"
                  aria-selected={scenarioIdx === idx}
                  onClick={() => setScenarioIdx(idx)}
                  className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
                    scenarioIdx === idx
                      ? 'bg-slate-900 dark:bg-emerald-500 text-white dark:text-slate-950'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-7 space-y-4">
                <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  {activeScenario.gainBadge}
                </p>
                <h3 className="text-xl sm:text-2xl font-bold text-slate-950 dark:text-white leading-snug">
                  {activeScenario.headline}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-4 space-y-1.5">
                    <p className="text-xs font-bold text-slate-500">Sem roteirização automática</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {activeScenario.painBefore}
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 p-4 space-y-1.5">
                    <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                      Com ZapSaaSPro Delivery
                    </p>
                    <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                      {activeScenario.solutionAfter}
                    </p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-5 space-y-4">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                  <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Configuração recomendada
                </div>
                <p className="text-sm font-mono font-bold text-emerald-700 dark:text-emerald-400">
                  {activeScenario.recommendedRules}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Você entra no painel já com as regras padrão prontas e pode ir refinando pelo chat
                  conforme o movimento da loja cresce.
                </p>
                <button
                  type="button"
                  onClick={() => scrollToSection('planos-delivery')}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-bold cursor-pointer"
                >
                  Usar esta configuração grátis
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Savings & Capacity Calculator */}
        <section id="economia-delivery" className="scroll-mt-16 py-16 lg:py-20 bg-white dark:bg-slate-950">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="bg-[#0d1526] text-white rounded-3xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-5">
                <div className="space-y-1.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                    Simulador conservador de operação
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight [text-wrap:balance]">
                    Quanto tempo e dinheiro você recupera automatizando o despacho?
                  </h2>
                </div>

                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <label htmlFor="calc-orders-day" className="text-slate-200 font-medium">
                        Pedidos de delivery por dia
                      </label>
                      <span className="font-mono font-bold text-emerald-300">{ordersPerDay} / dia</span>
                    </div>
                    <input
                      id="calc-orders-day"
                      type="range"
                      min={20}
                      max={400}
                      step={10}
                      value={ordersPerDay}
                      onChange={(e) => setOrdersPerDay(Number(e.target.value))}
                      className="w-full accent-emerald-500 cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <label htmlFor="calc-couriers" className="text-slate-200 font-medium">
                        Motoboys ativos na fila
                      </label>
                      <span className="font-mono font-bold text-emerald-300">
                        {activeCouriers} motoboy(s)
                      </span>
                    </div>
                    <input
                      id="calc-couriers"
                      type="range"
                      min={1}
                      max={30}
                      step={1}
                      value={activeCouriers}
                      onChange={(e) => setActiveCouriers(Number(e.target.value))}
                      className="w-full accent-emerald-500 cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <label htmlFor="calc-dispatch-min" className="text-slate-200 font-medium">
                        Tempo manual por pedido no balcão
                      </label>
                      <span className="font-mono font-bold text-emerald-300">
                        {avgMinutesDispatchManual} min
                      </span>
                    </div>
                    <input
                      id="calc-dispatch-min"
                      type="range"
                      min={1}
                      max={8}
                      step={0.5}
                      value={avgMinutesDispatchManual}
                      onChange={(e) => setAvgMinutesDispatchManual(Number(e.target.value))}
                      className="w-full accent-emerald-500 cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <label htmlFor="calc-ticket" className="text-slate-200 font-medium">
                        Ticket médio do pedido
                      </label>
                      <span className="font-mono font-bold text-emerald-300">
                        {formatBRL(avgTicketBRL)}
                      </span>
                    </div>
                    <input
                      id="calc-ticket"
                      type="range"
                      min={25}
                      max={250}
                      step={5}
                      value={avgTicketBRL}
                      onChange={(e) => setAvgTicketBRL(Number(e.target.value))}
                      className="w-full accent-emerald-500 cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 bg-white/5 border border-white/15 rounded-2xl p-6 space-y-5">
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                    <p className="text-xs text-slate-300 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-emerald-400" />
                      Horas livres / mês
                    </p>
                    <p
                      data-testid="delivery-roi-hours"
                      className="mt-1 text-2xl font-bold font-mono tabular-nums text-white"
                    >
                      {savings.hoursSavedPerMonth}h
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                    <p className="text-xs text-slate-300 flex items-center gap-1.5">
                      <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                      Capacidade extra
                    </p>
                    <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-300">
                      +{savings.extraOrdersCapacityPerMonth} pedidos
                    </p>
                  </div>
                </div>

                <div className="p-5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 space-y-1">
                  <p className="text-xs font-medium text-emerald-200">
                    Economia operacional estimada
                  </p>
                  <p
                    data-testid="delivery-roi-savings"
                    className="text-3xl font-extrabold font-mono tabular-nums text-white"
                  >
                    {formatBRL(savings.monthlyCostSavedBRL)}
                    <span className="text-sm font-normal text-emerald-200"> / mês</span>
                  </p>
                  <p className="text-xs text-emerald-200/90 font-mono tabular-nums">
                    Retorno estimado de {savings.roiMultiple}x · saída até {savings.fasterDispatchMinutes} min mais rápida
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => scrollToSection('planos-delivery', 'pro')}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-sm font-bold cursor-pointer transition-colors"
                >
                  Começar teste grátis de 14 dias
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 6. Plans & Provisioning Form */}
        <section
          id="planos-delivery"
          className="scroll-mt-16 py-16 lg:py-24 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-200/80 dark:border-slate-800"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Planos transparentes
                </p>
                <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white">
                  Ative seu ambiente de Delivery hoje
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Todos os planos incluem painel Delivery &amp; Rotas, mapa ao vivo, fila de motoboys
                  e atendimento integrado no WhatsApp.
                </p>
              </div>

              <div className="inline-flex p-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shrink-0">
                <button
                  type="button"
                  onClick={() => setBillingCycle('annual')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    billingCycle === 'annual'
                      ? 'bg-[#009966] text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Anual (-20%)
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    billingCycle === 'monthly'
                      ? 'bg-[#009966] text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Mensal
                </button>
              </div>
            </div>

            <div className="space-y-8">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {PLAN_LIST.map((spec) => {
                  const price =
                    billingCycle === 'annual'
                      ? Math.round(spec.monthlyPriceBRL * 0.8)
                      : spec.monthlyPriceBRL;
                  const selected = planId === spec.id;
                  return (
                    <button
                      key={spec.id}
                      type="button"
                      onClick={() => setPlanId(spec.id)}
                      className={`text-left rounded-2xl border p-6 space-y-3 transition-all cursor-pointer flex flex-col justify-between ${
                        selected
                          ? 'border-[#009966] ring-2 ring-emerald-500/20 bg-white dark:bg-slate-900 shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-300'
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-base font-bold text-slate-950 dark:text-white">
                            {spec.name}
                          </span>
                          {spec.recommended && (
                            <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                              RECOMENDADO
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {spec.audience}
                        </p>
                        <p className="text-3xl font-extrabold font-mono text-slate-950 dark:text-white pt-1">
                          {formatBRL(price)}
                          <span className="text-xs font-normal text-slate-500"> / mês</span>
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                          Até {spec.maxSessions} WhatsApp(s) · {spec.monthlyMessagesLimit.toLocaleString('pt-BR')} msgs/mês
                        </p>
                      </div>
                      <ul className="space-y-1.5 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300">
                        <li className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          Montagem + Despacho automático
                        </li>
                        <li className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          Agente de Regras em português
                        </li>
                        <li className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          Mapa ao vivo e fila de motoboys
                        </li>
                      </ul>
                    </button>
                  );
                })}
              </div>

              {/* Provisioning Form */}
              <form
                onSubmit={handleSubmit}
                data-testid="delivery-sales-signup-form"
                className="max-w-3xl mx-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm space-y-5"
              >
                <div>
                  <h3 className="text-xl font-bold text-slate-950 dark:text-white">
                    Criar ambiente Delivery (14 dias grátis)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Plano selecionado: <strong className="text-emerald-600">{PLAN_SPECS[planId].name}</strong> · Acesso imediato ao painel de rotas.
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Nome da loja / restaurante
                    </label>
                    <input
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Ex.: Brasa Burger Paulista"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Tipo de operação
                    </label>
                    <select
                      value={operationType}
                      onChange={(e) => setOperationType(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    >
                      <option>Hamburgueria / Restaurante</option>
                      <option>Pizzaria / Esfiharia</option>
                      <option>Dark Kitchen Multi-marca</option>
                      <option>Farmácia / Conveniência</option>
                      <option>Mercado / Hortifrúti</option>
                      <option>Distribuidora / Bebidas</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Seu nome
                    </label>
                    <input
                      type="text"
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="Nome completo"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        E-mail
                      </label>
                      <input
                        type="email"
                        value={ownerEmail}
                        onChange={(e) => setOwnerEmail(e.target.value)}
                        placeholder="voce@loja.com.br"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        WhatsApp
                      </label>
                      <input
                        type="tel"
                        value={ownerPhone}
                        onChange={(e) => setOwnerPhone(e.target.value)}
                        placeholder="(11) 99999-9999"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      />
                    </div>
                  </div>
                </div>

                {formError && (
                  <p className="rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#009966] hover:bg-[#007a52] disabled:opacity-60 text-white text-sm font-bold cursor-pointer shadow-sm"
                >
                  {submitting ? 'Criando seu ambiente...' : 'Ativar Delivery & Rotas agora'}
                  <ArrowRight className="w-4 h-4" />
                </button>

                <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
                  Sem cartão de crédito no teste. Já tem conta?{' '}
                  <button
                    type="button"
                    onClick={onOpenDeliveryWorkspace}
                    className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Abrir painel
                  </button>
                  {onOpenSignup ? (
                    <>
                      {' · '}
                      <button
                        type="button"
                        onClick={onOpenSignup}
                        className="font-semibold text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                      >
                        Cadastro geral
                      </button>
                    </>
                  ) : null}
                </p>
              </form>
            </div>
          </div>
        </section>

        {/* 7. FAQ */}
        <section id="faq-delivery" className="scroll-mt-16 py-16 lg:py-20 bg-white dark:bg-slate-950">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-6">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white text-center">
              Perguntas frequentes
            </h2>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
              {DELIVERY_PLAYBOOK_FAQS.map((faq, idx) => {
                const open = openFaqIdx === idx;
                return (
                  <div key={faq.question} className="py-4">
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(open ? null : idx)}
                      aria-expanded={open}
                      className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                    >
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {faq.question}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 text-slate-500 transition-transform ${
                          open ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {open && (
                      <p className="pt-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {faq.answer}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
            <Bike className="w-4 h-4 text-emerald-600" />
            <span>ZapSaaSPro Delivery &amp; Rotas</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={onNavigateHome}
              className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Página Inicial
            </button>
            <button
              type="button"
              onClick={onOpenDeliveryWorkspace}
              className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Painel Delivery &amp; Rotas
            </button>
            <a
              href="#simulador-rotas"
              className="hover:text-slate-900 dark:hover:text-white"
            >
              Agente de Regras
            </a>
            <a
              href="#planos-delivery"
              className="hover:text-slate-900 dark:hover:text-white"
            >
              Planos
            </a>
          </div>
        </div>
      </footer>

      <CookieConsentBanner consent={consent} onDecide={updateConsent} />
    </div>
  );
}
