import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  MessageCircle,
  Send,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import heroCommunityImg from '../../assets/images/affiliate_hero_community_1798209640267.jpg';
import storyHotdogImg from '../../assets/images/affiliate_story_hotdog_1798209646986.jpg';
import storyPainterImg from '../../assets/images/affiliate_story_painter_1798209642103.jpg';
import storyLawyerClinicImg from '../../assets/images/affiliate_story_lawyer_clinic_1798209641591.jpg';
import {
  AFFILIATE_BENEFITS,
  AFFILIATE_FAQ,
  AFFILIATE_TIERS,
  NEIGHBORHOOD_PLAYBOOKS,
  buildWhatsAppShareUrl,
  calculateAffiliateEarnings,
  slugifyAffiliateCode,
  type NeighborhoodPersonaId,
  type PublicAffiliateRegistrationResponse,
} from '../../shared/affiliateProgram';
import {
  fetchPublicAffiliateProgramApi,
  registerPublicAffiliateApi,
} from '../api';
import { ThemeToggleButton } from './ThemeProvider';

export interface AffiliateSalesPageProps {
  onNavigateHome: () => void;
  onNavigateDelivery?: () => void;
  onNavigateFreelas?: () => void;
  onOpenSignup?: () => void;
}

const PLAN_PRESETS = [
  { label: 'Lanches', value: 147 },
  { label: 'Autônomos', value: 197 },
  { label: 'Escritórios', value: 297 },
  { label: 'Clínicas', value: 397 },
];

const PERSONA_IMAGES: Record<NeighborhoodPersonaId, { src: string; alt: string; position?: string }> = {
  hotdog: {
    src: storyHotdogImg,
    alt: 'Vendedora sorrindo atrás do carrinho de cachorro-quente iluminado no fim de tarde',
    position: 'object-center',
  },
  painter: {
    src: storyPainterImg,
    alt: 'Pintor profissional sorrindo ao checar mensagem no celular em sala recém-pintada',
    position: 'object-top',
  },
  lawyer: {
    src: storyLawyerClinicImg,
    alt: 'Recepção calma e iluminada de escritório de advocacia com tablet sobre a mesa',
    position: 'object-center',
  },
  clinic: {
    src: heroCommunityImg,
    alt: 'Conversa acolhedora apresentando o sistema no celular para um pequeno empreendedor local',
    position: 'object-center',
  },
};

function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatBRLWhole(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

export const AffiliateSalesPage: React.FC<AffiliateSalesPageProps> = ({
  onNavigateHome,
  onNavigateDelivery,
  onNavigateFreelas,
  onOpenSignup,
}) => {
  const [clientsCount, setClientsCount] = useState(12);
  const [avgPlanBRL, setAvgPlanBRL] = useState(197);
  const [activePersonaId, setActivePersonaId] = useState<NeighborhoodPersonaId>('hotdog');
  const [copiedScriptId, setCopiedScriptId] = useState<string | null>(null);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [activePartnersCount, setActivePartnersCount] = useState<number | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [city, setCity] = useState('');
  const [pixKey, setPixKey] = useState('');
  const [preferredCode, setPreferredCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [registration, setRegistration] = useState<PublicAffiliateRegistrationResponse | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    let active = true;
    fetchPublicAffiliateProgramApi()
      .then((data) => {
        if (!active) return;
        setActivePartnersCount(data.activePartnersCount);
      })
      .catch(() => {
        // Non-critical live counter; keep page clean without error banners.
      });
    return () => {
      active = false;
    };
  }, []);

  const earnings = useMemo(
    () => calculateAffiliateEarnings({ clientsCount, avgPlanBRL, months: 12 }),
    [clientsCount, avgPlanBRL],
  );

  const activePersona = useMemo(
    () => NEIGHBORHOOD_PLAYBOOKS.find((item) => item.id === activePersonaId) ?? NEIGHBORHOOD_PLAYBOOKS[0],
    [activePersonaId],
  );

  const activePersonaMedia = PERSONA_IMAGES[activePersona.id];

  const previewCode = useMemo(
    () => slugifyAffiliateCode(preferredCode, name) || 'SEUCODIGO',
    [preferredCode, name],
  );

  const tierProgressPct = useMemo(() => {
    if (!earnings.nextTier) return 100;
    const span = Math.max(1, earnings.nextTier.minClients - earnings.tier.minClients);
    const done = Math.max(0, clientsCount - earnings.tier.minClients);
    return Math.min(100, Math.round((done / span) * 100));
  }, [clientsCount, earnings.nextTier, earnings.tier.minClients]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCopyText = async (text: string, onSuccess: () => void) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        onSuccess();
      }
    } catch {
      // Clipboard API unavailable in restricted contexts.
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const response = await registerPublicAffiliateApi({
        name,
        email,
        whatsapp,
        city,
        pixKey,
        preferredCode,
      });
      setRegistration(response);
      setActivePartnersCount((prev) => (typeof prev === 'number' ? prev + 1 : 1));
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Não foi possível concluir seu cadastro agora.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#090e1a] text-slate-900 dark:text-slate-100 transition-colors duration-200 overflow-x-clip">
      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-[#FAF9F6]/90 dark:bg-[#090e1a]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigateHome();
            }}
            className="text-lg font-extrabold tracking-tight text-slate-950 dark:text-white whitespace-nowrap shrink-0"
          >
            ZapSaaS<span className="text-[#009966] dark:text-emerald-400">Pro</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => scrollToSection('simulador')}
              className="whitespace-nowrap hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer"
            >
              Simulador
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('exemplos')}
              className="whitespace-nowrap hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer"
            >
              Onde indicar
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('beneficios')}
              className="whitespace-nowrap hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer"
            >
              Benefícios
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('duvidas')}
              className="whitespace-nowrap hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer"
            >
              Dúvidas
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <ThemeToggleButton />
            <button
              type="button"
              onClick={() => scrollToSection('cadastro-afiliado')}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#047857] hover:bg-[#065f46] dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              Quero ser afiliado
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Split */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-18 lg:pb-22">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-10 items-center">
            <div className="lg:col-span-5 flex flex-col justify-between gap-7">
              <div className="space-y-5">
                <p className="text-sm font-semibold text-[#047857] dark:text-emerald-400">
                  Programa de Afiliados · 20% a 35% recorrente
                </p>
                <h1 className="text-[clamp(2.2rem,3.9vw,3.35rem)] font-extrabold tracking-tight leading-[1.06] text-slate-950 dark:text-white [text-wrap:balance]">
                  Lucre como dev, sem escrever uma linha de código
                </h1>
                <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-lg">
                  Recomende o ZapSaaSPro para negócios que você já conhece — a tia do
                  cachorro-quente do bairro, o pintor que perde orçamentos no WhatsApp, o advogado
                  da família sem secretária ou clínicas da sua cidade — e receba comissão todo mês
                  direto no PIX.
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <button
                    type="button"
                    onClick={() => scrollToSection('cadastro-afiliado')}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm sm:text-base font-semibold text-white bg-[#047857] hover:bg-[#065f46] dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-xl transition-colors cursor-pointer"
                  >
                    Criar meu link grátis
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToSection('simulador')}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:text-[#047857] dark:hover:text-emerald-400 transition-colors cursor-pointer"
                  >
                    Simular meus ganhos
                  </button>
                </div>
              </div>

              <div className="pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-slate-600 dark:text-slate-400">
                <span className="whitespace-nowrap">
                  <strong className="font-bold text-slate-950 dark:text-white tabular-nums">
                    R$ 0
                  </strong>{' '}
                  para começar
                </span>
                <span className="whitespace-nowrap">
                  <strong className="font-bold text-slate-950 dark:text-white">PIX mensal</strong>{' '}
                  recorrente
                </span>
                {activePartnersCount !== null && activePartnersCount > 0 && (
                  <span className="whitespace-nowrap">
                    <strong className="font-bold text-slate-950 dark:text-white tabular-nums">
                      {activePartnersCount}
                    </strong>{' '}
                    {activePartnersCount === 1 ? 'parceiro ativo' : 'parceiros ativos'}
                  </span>
                )}
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col gap-3">
              <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-800 aspect-[16/10]">
                <img
                  src={heroCommunityImg}
                  alt="Empreendedora conversando com comerciante local sobre atendimento pelo WhatsApp"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center"
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Você indica quem já confia em você · Nós cuidamos do sistema, suporte e cobrança
              </p>
            </div>
          </div>
        </section>

        {/* Interactive Recurring Earnings Simulator */}
        <section
          id="simulador"
          className="scroll-mt-20 border-y border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1424] py-16 lg:py-24"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="max-w-2xl mb-12 space-y-3">
              <p className="text-sm font-semibold text-[#047857] dark:text-emerald-400">
                Simulador de renda recorrente
              </p>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
                Faça a conta do que uma carteira de bairro paga todo mês
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Cada cliente ativo gera mensalidade recorrente no seu PIX. Conforme a carteira
                cresce, sua faixa de comissão sobe automaticamente de 20% até 35%.
              </p>
            </div>

            <div className="grid lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#FAF9F6] dark:bg-[#090e1a] p-6 sm:p-8 flex flex-col justify-between gap-8">
                <div className="space-y-4">
                  <div className="flex items-baseline justify-between gap-4">
                    <label
                      htmlFor="affiliate-clients-slider"
                      className="text-sm font-semibold text-slate-900 dark:text-slate-100"
                    >
                      Quantos clientes ativos você indicou?
                    </label>
                    <span className="text-3xl font-extrabold tracking-tight text-[#047857] dark:text-emerald-400 tabular-nums">
                      {clientsCount}
                    </span>
                  </div>
                  <input
                    id="affiliate-clients-slider"
                    type="range"
                    min={1}
                    max={60}
                    step={1}
                    value={clientsCount}
                    onChange={(e) => setClientsCount(Number(e.target.value))}
                    className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-[#047857]"
                  />
                  <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>1 cliente</span>
                    <span>5 · 25%</span>
                    <span>15 · 30%</span>
                    <span>40 · 35%</span>
                    <span>60</span>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex items-baseline justify-between gap-4">
                    <label
                      htmlFor="affiliate-plan-slider"
                      className="text-sm font-semibold text-slate-900 dark:text-slate-100"
                    >
                      Mensalidade média dos clientes
                    </label>
                    <span className="text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white tabular-nums">
                      {formatBRLWhole(avgPlanBRL)}
                    </span>
                  </div>
                  <input
                    id="affiliate-plan-slider"
                    type="range"
                    min={97}
                    max={497}
                    step={10}
                    value={avgPlanBRL}
                    onChange={(e) => setAvgPlanBRL(Number(e.target.value))}
                    className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-[#047857]"
                  />
                  <div className="flex flex-wrap gap-2">
                    {PLAN_PRESETS.map((preset) => (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => setAvgPlanBRL(preset.value)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer tabular-nums ${
                          avgPlanBRL === preset.value
                            ? 'bg-[#047857] text-white border-[#047857]'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500'
                        }`}
                      >
                        {preset.label} · {formatBRLWhole(preset.value)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      Nível atingido: {earnings.tier.name} ({earnings.tier.commissionRatePercent}%)
                    </span>
                    <span className="text-slate-600 dark:text-slate-400 tabular-nums">
                      {earnings.nextTier
                        ? `Faltam ${earnings.clientsToNextTier} para ${earnings.nextTier.name} (${earnings.nextTier.commissionRatePercent}%)`
                        : 'Nível máximo atingido'}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-[#047857] dark:bg-emerald-500 transition-all duration-300"
                      style={{ width: `${tierProgressPct}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-2xl bg-slate-950 dark:bg-[#060912] border border-slate-800 text-white p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-2">
                  <p className="text-sm text-emerald-400 font-semibold">
                    Seu ganho recorrente estimado
                  </p>
                  <p className="text-4xl sm:text-5xl font-extrabold tracking-tight tabular-nums">
                    {formatBRL(earnings.monthlyCommissionBRL)}
                    <span className="text-base font-medium text-slate-400">/mês</span>
                  </p>
                  <p className="text-sm text-slate-300 tabular-nums">
                    {formatBRL(earnings.perClientMonthlyBRL)} por cliente ativo · faixa{' '}
                    {earnings.tier.commissionRatePercent}%
                  </p>
                </div>

                <div className="divide-y divide-slate-800 text-sm">
                  <div className="py-3 flex items-center justify-between gap-4">
                    <span className="text-slate-400">Acumulado em 12 meses</span>
                    <span className="font-bold text-white tabular-nums">
                      {formatBRL(earnings.annualCommissionBRL)}
                    </span>
                  </div>
                  {(earnings.activationBonusBRL > 0 || earnings.quarterlyBonusBRL > 0) && (
                    <div className="py-3 flex items-center justify-between gap-4">
                      <span className="text-slate-400">Bônus estimados do nível</span>
                      <span className="font-bold text-emerald-400 tabular-nums">
                        + {formatBRL(earnings.activationBonusBRL + earnings.quarterlyBonusBRL)}
                      </span>
                    </div>
                  )}
                  <div className="py-3 flex items-center justify-between gap-4">
                    <span className="text-slate-400">Total 1º ano (com bônus)</span>
                    <span className="font-extrabold text-emerald-300 tabular-nums">
                      {formatBRL(earnings.firstYearWithBonusesBRL)}
                    </span>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <span className="text-slate-400">Se fosse comissão única (1x)</span>
                    <span className="font-medium text-slate-400 line-through tabular-nums">
                      {formatBRL(earnings.oneTimeComparisonBRL)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => scrollToSection('cadastro-afiliado')}
                  className="w-full py-3.5 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
                >
                  Garantir meu código {previewCode !== 'SEUCODIGO' ? previewCode : 'de afiliado'}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Real-Life Neighborhood Pitch Playbook */}
        <section id="exemplos" className="scroll-mt-20 max-w-6xl mx-auto px-4 sm:px-6 py-16 lg:py-24">
          <div className="max-w-2xl mb-10 space-y-3">
            <p className="text-sm font-semibold text-[#047857] dark:text-emerald-400">
              Quem precisa disso perto de você
            </p>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
              Não precisa inventar cliente: olhe para a sua própria rua
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Escolha um perfil abaixo para ver a dor real do dia a dia e copiar uma mensagem pronta
              e humana para mandar no WhatsApp.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 mb-8 border-b border-slate-200 dark:border-slate-800 pb-4">
            {NEIGHBORHOOD_PLAYBOOKS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePersonaId(item.id)}
                className={`px-4 py-2 text-sm font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                  activePersona.id === item.id
                    ? 'bg-slate-950 dark:bg-white text-white dark:text-slate-950 border-slate-950 dark:border-white'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
                }`}
              >
                {item.shortLabel}
              </button>
            ))}
          </div>

          <div className="grid lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-5 flex flex-col gap-3">
              <div className="flex-1 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-800 min-h-[260px] lg:min-h-[380px]">
                <img
                  src={activePersonaMedia.src}
                  alt={activePersonaMedia.alt}
                  referrerPolicy="no-referrer"
                  className={`w-full h-full object-cover ${activePersonaMedia.position ?? 'object-center'}`}
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activePersona.locationContext} · Plano médio {formatBRLWhole(activePersona.estimatedPlanBRL)}/mês
              </p>
            </div>

            <div className="lg:col-span-7 flex flex-col justify-between gap-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1424] p-6 sm:p-8">
              <div className="space-y-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white">
                    {activePersona.title}
                  </h3>
                  <span className="text-sm font-bold text-[#047857] dark:text-emerald-400 tabular-nums">
                    +{formatBRL((activePersona.estimatedPlanBRL * earnings.tier.commissionRatePercent) / 100)}/mês por indicação
                  </span>
                </div>

                <div className="grid sm:grid-cols-2 gap-6 pt-2">
                  <div className="space-y-1.5">
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      O problema no dia a dia
                    </p>
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {activePersona.painPoint}
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-xs font-bold text-[#047857] dark:text-emerald-400">
                      Como o sistema ajuda
                    </p>
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {activePersona.howItHelps}
                    </p>
                  </div>
                </div>

                <p className="text-sm text-slate-600 dark:text-slate-400 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <strong className="font-semibold text-slate-900 dark:text-slate-200">
                    Dica de abordagem:
                  </strong>{' '}
                  {activePersona.conversationTip}
                </p>
              </div>

              <div className="rounded-xl bg-[#FAF9F6] dark:bg-[#090e1a] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
                    <MessageCircle className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400" />
                    Mensagem pronta para copiar e enviar
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(activePersona.whatsappScript, () => {
                        setCopiedScriptId(activePersona.id);
                        setTimeout(() => setCopiedScriptId(null), 2200);
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#047857] hover:bg-[#065f46] text-white transition-colors cursor-pointer shrink-0"
                  >
                    {copiedScriptId === activePersona.id ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Copiada
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copiar texto
                      </>
                    )}
                  </button>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  “{activePersona.whatsappScript}”
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Escalating Benefits Ladder & Numbered Benefits */}
        <section
          id="beneficios"
          className="scroll-mt-20 border-y border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1424] py-16 lg:py-24"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-16">
            <div>
              <div className="max-w-2xl mb-10 space-y-3">
                <p className="text-sm font-semibold text-[#047857] dark:text-emerald-400">
                  Plano de carreira sem chefe
                </p>
                <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
                  Quanto mais gente você ajuda, maior sua fatia recorrente
                </h2>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {AFFILIATE_TIERS.map((tier) => {
                  const isHighlighted = earnings.tier.id === tier.id;
                  const rangeLabel =
                    tier.maxClients === null
                      ? `${tier.minClients}+ clientes ativos`
                      : `${tier.minClients} a ${tier.maxClients} clientes ativos`;
                  return (
                    <div
                      key={tier.id}
                      className={`rounded-2xl border p-6 flex flex-col gap-5 transition-colors ${
                        isHighlighted
                          ? 'border-[#047857] dark:border-emerald-500 bg-[#FAF9F6] dark:bg-[#090e1a]'
                          : 'border-slate-200 dark:border-slate-800 bg-[#FAF9F6]/60 dark:bg-[#090e1a]/60'
                      }`}
                    >
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-slate-950 dark:text-white">
                          {tier.name}
                        </p>
                        <p className="text-4xl font-extrabold tracking-tight text-[#047857] dark:text-emerald-400 tabular-nums">
                          {tier.commissionRatePercent}%
                        </p>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                          {rangeLabel}
                        </p>
                      </div>

                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {tier.summary}
                      </p>

                      <ul className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300 pt-2 border-t border-slate-200 dark:border-slate-800 mt-auto">
                        {tier.perks.map((perk) => (
                          <li key={perk} className="flex items-start gap-2 leading-relaxed">
                            <Check className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 shrink-0 mt-0.5" />
                            <span>{perk}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-12 border-t border-slate-200 dark:border-slate-800">
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-8">
                {AFFILIATE_BENEFITS.map((benefit) => (
                  <div key={benefit.number} className="space-y-2">
                    <span className="text-xs font-bold text-[#047857] dark:text-emerald-400 tabular-nums">
                      {benefit.number}
                    </span>
                    <h3 className="text-lg font-bold tracking-tight text-slate-950 dark:text-white">
                      {benefit.title}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {benefit.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Real Self-Service Signup Form */}
        <section
          id="cadastro-afiliado"
          className="scroll-mt-20 max-w-6xl mx-auto px-4 sm:px-6 py-16 lg:py-24"
        >
          <div className="grid lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5 space-y-5">
              <p className="text-sm font-semibold text-[#047857] dark:text-emerald-400">
                Ative seu link agora
              </p>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
                Cadastre-se grátis e comece a indicar ainda hoje
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Seu link exclusivo é gerado imediatamente após o envio e já fica registrado no
                nosso painel financeiro de parceiros para acompanhar cada indicação.
              </p>

              <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-300">
                <div className="flex items-start gap-3">
                  <Sparkles className="w-4 h-4 text-[#047857] dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>Começa imediatamente com 20% recorrente sobre cada cliente ativo.</span>
                </div>
                <div className="flex items-start gap-3">
                  <Wallet className="w-4 h-4 text-[#047857] dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>Repasse mensal na chave PIX cadastrada, sem valor mínimo abusivo.</span>
                </div>
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-4 h-4 text-[#047857] dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>Seus dados de contato e chave PIX ficam privados apenas para o repasse.</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1424] p-6 sm:p-8">
              {registration ? (
                <div className="space-y-6">
                  <div className="space-y-2">
                    <p className="text-sm font-bold text-[#047857] dark:text-emerald-400">
                      Link de afiliado ativado
                    </p>
                    <h3 className="text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white">
                      Bem-vindo(a), {registration.partner.name}!
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      {registration.message} Você começa no nível{' '}
                      <strong className="font-semibold text-slate-900 dark:text-white">
                        {registration.partner.tier.name} ({registration.partner.commissionRatePercent}% recorrente)
                      </strong>
                      .
                    </p>
                  </div>

                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-2">
                    <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                      Seu link exclusivo de indicação
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <code className="flex-1 px-3 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100 break-all">
                        {registration.partner.referralUrl}
                      </code>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(registration.partner.referralUrl, () => {
                            setCopiedLink(true);
                            setTimeout(() => setCopiedLink(false), 2200);
                          })
                        }
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#047857] hover:bg-[#065f46] text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        {copiedLink ? 'Copiado' : 'Copiar link'}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      href={buildWhatsAppShareUrl(
                        registration.partner.referralUrl,
                        activePersona.whatsappScript,
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-slate-950 dark:bg-white text-white dark:text-slate-950 text-sm font-semibold hover:opacity-90 transition-opacity"
                    >
                      <Send className="w-4 h-4" />
                      Enviar no WhatsApp
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setRegistration(null);
                        setName('');
                        setEmail('');
                        setWhatsapp('');
                        setCity('');
                        setPixKey('');
                        setPreferredCode('');
                      }}
                      className="text-sm font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white cursor-pointer px-3 py-2"
                    >
                      Fazer outro cadastro
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <label className="space-y-1.5 block">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Nome completo
                      </span>
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={100}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ex: Juliana Ferreira"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090e1a] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#047857]"
                      />
                    </label>
                    <label className="space-y-1.5 block">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        E-mail
                      </span>
                      <input
                        type="email"
                        required
                        maxLength={160}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="seuemail@exemplo.com"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090e1a] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#047857]"
                      />
                    </label>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <label className="space-y-1.5 block">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        WhatsApp com DDD
                      </span>
                      <input
                        type="tel"
                        required
                        value={whatsapp}
                        onChange={(e) => setWhatsapp(e.target.value)}
                        placeholder="(11) 99999-8888"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090e1a] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#047857]"
                      />
                    </label>
                    <label className="space-y-1.5 block">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Cidade e estado
                      </span>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Ex: Campinas - SP"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090e1a] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#047857]"
                      />
                    </label>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <label className="space-y-1.5 block">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Chave PIX para receber comissões
                      </span>
                      <input
                        type="text"
                        required
                        maxLength={140}
                        value={pixKey}
                        onChange={(e) => setPixKey(e.target.value)}
                        placeholder="CPF, e-mail, celular ou aleatória"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090e1a] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#047857]"
                      />
                    </label>
                    <label className="space-y-1.5 block">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Código do seu link (opcional)
                      </span>
                      <input
                        type="text"
                        maxLength={20}
                        value={preferredCode}
                        onChange={(e) => setPreferredCode(e.target.value)}
                        placeholder="Ex: JULIANA20"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090e1a] text-sm text-slate-900 dark:text-slate-100 uppercase focus:outline-none focus:ring-2 focus:ring-[#047857]"
                      />
                    </label>
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Prévia do seu link:{' '}
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                      /?ref={previewCode}
                    </span>
                  </p>

                  {formError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300"
                    >
                      {formError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl bg-[#047857] hover:bg-[#065f46] disabled:opacity-60 text-white font-bold text-sm transition-colors cursor-pointer"
                  >
                    {submitting ? 'Ativando seu link...' : 'Quero meu link de afiliado grátis'}
                    {!submitting && <ArrowRight className="w-4 h-4" />}
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section
          id="duvidas"
          className="scroll-mt-20 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1424] py-16 lg:py-20"
        >
          <div className="max-w-3xl mx-auto px-4 sm:px-6">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white mb-8">
              Dúvidas frequentes
            </h2>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
              {AFFILIATE_FAQ.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={item.question}>
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer"
                    >
                      <span className="text-sm sm:text-base font-semibold text-slate-950 dark:text-white">
                        {item.question}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="pb-5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {item.answer}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-[#FAF9F6] dark:bg-[#090e1a] py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
          <div className="font-bold text-slate-950 dark:text-white">
            ZapSaaS<span className="text-[#009966] dark:text-emerald-400">Pro</span> · Programa de Afiliados
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigateHome();
              }}
              className="hover:text-slate-950 dark:hover:text-white transition-colors"
            >
              Início
            </a>
            {onNavigateDelivery && (
              <a
                href="/para-delivery"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateDelivery();
                }}
                className="hover:text-slate-950 dark:hover:text-white transition-colors"
              >
                Para Delivery
              </a>
            )}
            {onNavigateFreelas && (
              <a
                href="/freelas"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateFreelas();
                }}
                className="hover:text-slate-950 dark:hover:text-white transition-colors"
              >
                Freelas &amp; Diárias
              </a>
            )}
            {onOpenSignup && (
              <button
                type="button"
                onClick={onOpenSignup}
                className="text-[#047857] dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
              >
                Criar conta na plataforma
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
};
