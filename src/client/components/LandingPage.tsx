import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Building2,
  Calculator,
  Check,
  CheckCircle2,
  ChevronRight,
  Eye,
  Landmark,
  Lock,
  MessageCircle,
  Play,
  Scale,
  Scissors,
  Send,
  ShieldCheck,
  ShoppingBag,
  Smile,
  Sparkles,
  Stethoscope,
  X,
  Zap,
} from 'lucide-react';
import { fetchPublicSiteStudioApi, type NicheCatalogItem } from '../api';
import { formatBRL } from '../../shared/consortium';
import {
  REGULATED_VERTICAL_DIRECTORY,
  type PublicVerticalPath,
} from '../../shared/ecommercePlaybook';
import type { ProfessionKey } from '../../shared/professionPlaybooks';
import { PLAN_LIST, PLAN_SPECS, type PlanId } from '../../shared/tenants';
import type { TenantKnowledgeInput } from '../../shared/tenantKnowledge';
import {
  DEFAULT_SITE_CONTENT,
  type SiteAccentPreset,
  type SiteContentSpec,
} from '../../shared/superAdminStudio';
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
import { LandingHeroPreview } from './LandingHeroPreview';
import { LandingHowToConnectExact } from './LandingHowToConnectExact';
import {
  LandingCalendarVideoSection,
  LandingMainDemoVideos,
  LandingMcpVideoSection,
} from './LandingVideoShowcase';
import {
  LandingControlAndFollowUpSection,
  LandingFaqSection,
  LandingTestimonialsSection,
  LandingWhiteLabelStrip,
} from './LandingSections';
import { CookieConsentBanner } from './CookieConsentBanner';
import { MascotCursorGuide, type MascotArrivalInfo } from './MascotCursorGuide';
import { LandingFollowUpExact } from './LandingFollowUpExact';
import { OnboardingModalPopover } from './OnboardingModalPopover';
import { ThemeToggleButton } from './ThemeProvider';
import type { WhatsAppBotModeUpdateInput } from '../../shared/whatsappBotMode';

interface LandingPageProps {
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
  onOpenSignup: () => void;
  onOpenWorkspace: () => void;
  onOpenAgentSalesPage?: () => void;
  onOpenAffiliatePage?: () => void;
  onNavigatePage: (path: PublicVerticalPath) => void;
}

const REGULATED_DIRECTORY_ICONS: Record<ProfessionKey, typeof Scale> = {
  advogados: Scale,
  dentistas: Smile,
  medicos: Stethoscope,
  contadores: Calculator,
  imobiliarias: Building2,
  estetica: Sparkles,
  consorcio: Landmark,
  nail_design: Sparkles,
  barbeiro: Scissors,
  lash: Eye,
};

const HERO_HIGHLIGHTS = [
  {
    title: 'Sem Instalar Nada',
    desc: 'Roda na nuvem 24h ou no instalador local',
  },
  {
    title: 'Múltiplas Contas',
    desc: 'Conecte vários números por empresa',
  },
  {
    title: 'IA Humanizada',
    desc: 'Entende texto, áudio PTT e fotos',
  },
  {
    title: 'GPT, Gemini & Claude',
    desc: 'Modelos avançados com dados do seu negócio',
  },
  {
    title: 'Varredura Web IA',
    desc: 'Lê site, redes sociais e catálogo Business',
  },
  {
    title: 'Follow-up & PIX',
    desc: 'Retoma leads e confirma cobranças na hora',
  },
];

interface QuickChatMsg {
  id: string;
  sender: 'bot' | 'user';
  text: string;
}

const QUICK_TEST_PROMPTS = [
  {
    question: 'Como funciona em 1 minuto?',
    answer:
      'Você cria sua conta, informa o site e Instagram da sua empresa e escaneia o QR Code do WhatsApp. A IA já começa a responder clientes, enviar cards PNG e agendar horários sozinha!',
  },
  {
    question: 'Ela entende áudio e agenda no Calendar?',
    answer:
      'Sim! Ela ouve áudios PTT, interpreta fotos/documentos e consulta sua disponibilidade real no Google Calendar antes de confirmar qualquer reunião ou consulta.',
  },
  {
    question: 'Posso assumir a conversa quando quiser?',
    answer:
      'Com certeza. Você alterna entre Modo IA e Modo Manual com 1 clique no painel, além de contar com follow-up automático para leads que param de responder.',
  },
];

const ACCENT_STYLES: Record<
  SiteAccentPreset,
  {
    brandText: string;
    primaryBtn: string;
    badgeWrap: string;
    badgeDot: string;
    secondaryTintBtn: string;
    bannerBg: string;
    bannerBtn: string;
  }
> = {
  emerald: {
    brandText: 'text-emerald-600 dark:text-emerald-400',
    primaryBtn: 'bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-slate-950',
    badgeWrap: 'bg-emerald-100/90 text-slate-950 dark:bg-emerald-500/20 dark:text-emerald-200 dark:ring-1 dark:ring-emerald-500/30',
    badgeDot: 'bg-emerald-500 ring-emerald-500/25',
    secondaryTintBtn: 'text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border-emerald-200/80 dark:text-emerald-300 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20 dark:border-emerald-500/30',
    bannerBg: 'bg-emerald-900 text-emerald-50',
    bannerBtn: 'bg-emerald-500 hover:bg-emerald-400 text-slate-950',
  },
  blue: {
    brandText: 'text-blue-600 dark:text-blue-400',
    primaryBtn: 'bg-blue-600 hover:bg-blue-700',
    badgeWrap: 'bg-blue-100/90 text-slate-950 dark:bg-blue-500/20 dark:text-blue-200',
    badgeDot: 'bg-blue-500 ring-blue-500/25',
    secondaryTintBtn: 'text-blue-800 bg-blue-50 hover:bg-blue-100 border-blue-200/80 dark:text-blue-300 dark:bg-blue-500/10 dark:border-blue-500/30',
    bannerBg: 'bg-blue-950 text-blue-50',
    bannerBtn: 'bg-blue-400 hover:bg-blue-300 text-slate-950',
  },
  violet: {
    brandText: 'text-violet-600 dark:text-violet-400',
    primaryBtn: 'bg-violet-600 hover:bg-violet-700',
    badgeWrap: 'bg-violet-100/90 text-slate-950 dark:bg-violet-500/20 dark:text-violet-200',
    badgeDot: 'bg-violet-500 ring-violet-500/25',
    secondaryTintBtn: 'text-violet-800 bg-violet-50 hover:bg-violet-100 border-violet-200/80 dark:text-violet-300 dark:bg-violet-500/10 dark:border-violet-500/30',
    bannerBg: 'bg-violet-950 text-violet-50',
    bannerBtn: 'bg-violet-400 hover:bg-violet-300 text-slate-950',
  },
  slate: {
    brandText: 'text-slate-700 dark:text-slate-200',
    primaryBtn: 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white dark:text-slate-950',
    badgeWrap: 'bg-slate-200/90 text-slate-950 dark:bg-slate-800 dark:text-slate-100',
    badgeDot: 'bg-slate-700 dark:bg-slate-300 ring-slate-700/25',
    secondaryTintBtn: 'text-slate-800 bg-slate-100 hover:bg-slate-200 border-slate-300 dark:text-slate-200 dark:bg-slate-800 dark:border-slate-700',
    bannerBg: 'bg-slate-900 text-slate-50',
    bannerBtn: 'bg-white hover:bg-slate-100 text-slate-950',
  },
};

export function LandingPage({
  niches,
  activeTenantName,
  onProvisionTenant,
  onOpenSignup,
  onOpenWorkspace,
  onOpenAgentSalesPage,
  onOpenAffiliatePage,
  onNavigatePage,
}: LandingPageProps) {
  const { consent, updateConsent } = useSiteAnalyticsTracker('/', true);
  const [siteContent, setSiteContent] = useState<SiteContentSpec>(DEFAULT_SITE_CONTENT);
  const [sectorFilter, setSectorFilter] = useState<string>('todos');
  const [selectedNicheId, setSelectedNicheId] = useState<string>(niches[0]?.id ?? 'ecommerce');

  useEffect(() => {
    let cancelled = false;
    fetchPublicSiteStudioApi()
      .then((res) => {
        if (!cancelled && res?.content) {
          setSiteContent(res.content);
        }
      })
      .catch(() => {
        // Fallback silently to DEFAULT_SITE_CONTENT
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const accent = ACCENT_STYLES[siteContent.accentPreset] ?? ACCENT_STYLES.emerald;
  const vis = siteContent.sectionVisibility;
  const [planId, setPlanId] = useState<PlanId>('trial');
  const [billingCycle, setBillingCycle] = useState<'annual' | 'monthly'>('annual');
  const [companyName, setCompanyName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [companyDraft, setCompanyDraft] = useState(() => createEmptyCompanyIntelligenceDraft());
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Smooth Onboarding Modal Popover state (triggered by direct CTA click or mascot drag)
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingTrigger, setOnboardingTrigger] = useState<OnboardingTriggerContext | null>(null);

  const openOnboardingWithTracking = (ctx: OnboardingTriggerContext) => {
    const tracked = buildOnboardingTrackEvent(ctx);
    void trackDedicatedCtaEvent(tracked);
    setOnboardingTrigger(ctx);
    setOnboardingOpen(true);
  };

  const handleComecarAgoraClick = (meta: {
    buttonId: string;
    buttonLabel: string;
    sectionId: string;
  }) => {
    openOnboardingWithTracking({
      source: 'direct_click',
      buttonId: meta.buttonId,
      buttonLabel: meta.buttonLabel,
      sectionId: meta.sectionId,
      pagePath: '/',
      gesture: 'click',
      triggeredAt: new Date().toISOString(),
    });
  };

  const handleMascotArrivedAtCta = (info: MascotArrivalInfo) => {
    openOnboardingWithTracking({
      source: 'mascot_drag',
      buttonId: info.targetButtonId,
      buttonLabel: info.targetLabel,
      sectionId: info.targetSectionId,
      pagePath: '/',
      mascotKind: info.mascotKind,
      gesture: info.gesture,
      triggeredAt: new Date().toISOString(),
    });
  };

  const handleMascotBubbleActivate = (info?: MascotArrivalInfo) => {
    openOnboardingWithTracking({
      source: 'mascot_bubble',
      buttonId: info?.targetButtonId ?? 'cta-header-comecar-agora',
      buttonLabel: info?.targetLabel ?? siteContent.headerCtaLabel,
      sectionId: info?.targetSectionId ?? 'header',
      pagePath: '/',
      mascotKind: info?.mascotKind ?? 'green',
      gesture: 'click',
      triggeredAt: new Date().toISOString(),
    });
  };

  // Floating Live Assistant Test Chat state
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<QuickChatMsg[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: 'Olá! Sou o assistente demonstrativo do ZapSaaSPro. Clique em uma pergunta abaixo ou digite sua dúvida para ver como atendo no WhatsApp:',
    },
  ]);

  const sectors = useMemo(() => {
    const unique = Array.from(new Set(niches.map((n) => n.sector)));
    return ['todos', ...unique];
  }, [niches]);

  const filteredNiches = useMemo(() => {
    if (sectorFilter === 'todos') return niches;
    return niches.filter((n) => n.sector === sectorFilter);
  }, [niches, sectorFilter]);

  const selectedNiche = useMemo(
    () => niches.find((n) => n.id === selectedNicheId) ?? niches[0] ?? null,
    [niches, selectedNicheId],
  );

  const scrollToSection = (sectionId: string, presetPlan?: PlanId) => {
    if (presetPlan) setPlanId(presetPlan);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleQuickPrompt = (question: string, answer: string) => {
    setChatMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'user', text: question },
      { id: `b-${Date.now() + 1}`, sender: 'bot', text: answer },
    ]);
  };

  const handleChatSend = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    setChatInput('');
    setChatMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'user', text: trimmed },
      {
        id: `b-${Date.now() + 1}`,
        sender: 'bot',
        text: 'Excelente pergunta! No seu ambiente real, eu uso os dados do seu site, catálogo Business e agenda Google Calendar para responder isso com precisão em menos de 3 segundos. Quer criar sua conta grátis de 14 dias agora?',
      },
    ]);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (companyName.trim().length < 2) {
      setFormError('Informe o nome da sua empresa para criar o ambiente.');
      return;
    }
    if (ownerName.trim().length < 2) {
      setFormError('Informe o nome do responsável pelo tenant.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail.trim())) {
      setFormError('Informe um e-mail corporativo válido.');
      return;
    }
    if (ownerPhone.replace(/\D/g, '').length < 10) {
      setFormError('Informe um WhatsApp com DDD válido (ex: 11 99999-8888).');
      return;
    }

    setSubmitting(true);
    try {
      await onProvisionTenant({
        companyName: companyName.trim(),
        ownerName: ownerName.trim(),
        ownerEmail: ownerEmail.trim(),
        ownerPhone: ownerPhone.trim(),
        nicheId: selectedNiche?.id ?? 'ecommerce',
        planId,
        companyProfile: draftToCompanyProfileInput(companyDraft),
        runInitialScan: companyDraft.runInitialScan,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível criar o tenant.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="antialiased">
    <div className="min-h-screen bg-white dark:bg-[#090e1a] text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {/* Optional Studio Announcement Bar */}
      {siteContent.announcementBannerEnabled && (
        <div className={`${accent.bannerBg} px-4 py-2 text-xs`}>
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-center gap-3 text-center">
            <span className="font-medium">{siteContent.announcementText}</span>
            <button
              type="button"
              onClick={() => scrollToSection('iniciar-tenant', 'trial')}
              className={`px-3 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${accent.bannerBtn}`}
            >
              {siteContent.announcementCtaLabel}
            </button>
          </div>
        </div>
      )}

      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0b1120]/90 backdrop-blur border-b border-slate-200/80 dark:border-slate-800/90 transition-colors duration-200">
        <div className="max-w-6xl mx-auto h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sm:gap-8">
          <a
            href="#home"
            className="text-xl font-extrabold tracking-tight whitespace-nowrap shrink-0"
          >
            <span className={accent.brandText}>{siteContent.brandHighlight}</span>
            <span className="text-slate-900 dark:text-white">{siteContent.brandRest}</span>
          </a>

          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            {vis.howToConnect && (
              <a
                href="#how-to-connect"
                className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
              >
                Como Usar
              </a>
            )}
            {vis.videos && (
              <a
                href="#video-section"
                className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
              >
                Vídeos
              </a>
            )}
            {vis.segments && (
              <a
                href="#iniciar-tenant"
                className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
              >
                Segmentos
              </a>
            )}
            {vis.pricing && (
              <a
                href="#pricing"
                className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
              >
                Preços
              </a>
            )}
            {vis.faq && (
              <a
                href="#faq"
                className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
              >
                FAQ
              </a>
            )}
          </nav>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <ThemeToggleButton variant="header" />
            <button
              type="button"
              data-track-id="cta-header-comecar-agora"
              data-dedicated-track="true"
              data-mascot-cta="comecar-agora"
              data-mascot-cta-priority="3"
              onClick={() =>
                handleComecarAgoraClick({
                  buttonId: 'cta-header-comecar-agora',
                  buttonLabel: siteContent.headerCtaLabel,
                  sectionId: 'header',
                })
              }
              className={`inline-flex items-center gap-1.5 px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-semibold text-white rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer ${accent.primaryBtn}`}
            >
              <span>{siteContent.headerCtaLabel}</span>
              <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* 1. Centered Hero + Synchronized Interactive App Tour + Clean 6-Column Borderless Strip */}
        <section id="home" className="scroll-mt-16 bg-white dark:bg-[#090e1a] pt-10 pb-14 lg:pt-14 lg:pb-20 transition-colors duration-200">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="max-w-5xl mx-auto text-center space-y-5">
              <h1 className="text-[clamp(2.1rem,4.3vw,3.55rem)] font-extrabold tracking-tight text-slate-950 dark:text-white leading-[1.15]">
                {siteContent.heroTitlePrefix}
                <br className="hidden md:block" />{' '}
                <span
                  className={`inline-flex items-center gap-2.5 px-4 py-0.5 rounded-2xl align-baseline ${accent.badgeWrap}`}
                >
                  <span
                    aria-hidden="true"
                    className={`w-3 h-3 rounded-full ring-4 animate-pulse ${accent.badgeDot}`}
                  />
                  <span>{siteContent.heroBadgeText}</span>
                </span>{' '}
                {siteContent.heroTitleSuffix}
              </h1>

              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl mx-auto">
                {siteContent.heroSubtitle}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  data-track-id="cta-hero-testar-gratis"
                  data-dedicated-track="true"
                  data-mascot-cta="comecar-agora"
                  data-mascot-cta-priority="1"
                  onClick={() =>
                    handleComecarAgoraClick({
                      buttonId: 'cta-hero-testar-gratis',
                      buttonLabel: siteContent.primaryCtaLabel,
                      sectionId: 'home',
                    })
                  }
                  className={`inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white rounded-xl shadow-sm transition-all whitespace-nowrap cursor-pointer ${accent.primaryBtn}`}
                >
                  {siteContent.primaryCtaLabel}
                </button>
                {onOpenAgentSalesPage && (
                  <button
                    type="button"
                    data-testid="landing-open-agent-sales-btn"
                    onClick={onOpenAgentSalesPage}
                    className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border dark:border-slate-700 rounded-xl shadow-sm transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-[#00bc7d]" />
                    Criar Agente com IA
                  </button>
                )}
                <button
                  type="button"
                  data-track-id="cta-hero-abrir-painel"
                  onClick={onOpenWorkspace}
                  title={activeTenantName ? `Abrir painel de ${activeTenantName}` : 'Abrir Painel'}
                  className="px-6 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  {siteContent.secondaryCtaLabel}
                </button>
                {vis.videos && (
                  <button
                    type="button"
                    data-track-id="cta-hero-ver-videos"
                    onClick={() => scrollToSection('video-section')}
                    className={`inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold border rounded-xl transition-colors whitespace-nowrap cursor-pointer ${accent.secondaryTintBtn}`}
                  >
                    <Play className="w-4 h-4 fill-current" />
                    {siteContent.videoCtaLabel}
                  </button>
                )}
              </div>

              <div className="space-y-1.5 pt-1">
                {vis.howToConnect && (
                  <p>
                    <button
                      type="button"
                      onClick={() => scrollToSection('how-to-connect')}
                      className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 hover:underline cursor-pointer"
                    >
                      Como Funciona?
                    </button>
                  </p>
                )}
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {siteContent.trustStripText}
                </p>
              </div>
            </div>

            {/* Interactive Synchronized App Tour (Dashboard | Follow-up | Editar agente) */}
            <div className="mt-12 md:mt-16">
              <LandingHeroPreview />
            </div>

            {/* Clean 6-Column Borderless Strip matching ozapgpt.com.br */}
            <ul className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-y-6 pt-6 border-t border-slate-200/80 dark:border-slate-800 lg:divide-x lg:divide-slate-200/80 dark:lg:divide-slate-800 text-center">
              {HERO_HIGHLIGHTS.map((item) => (
                <li key={item.title} className="px-3 space-y-1">
                  <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">{item.title}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{item.desc}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 2. Exact How-To-Connect Section matching ozapgpt.com.br main > section[2] */}
        {vis.howToConnect && (
          <LandingHowToConnectExact
            onStartNow={() =>
              handleComecarAgoraClick({
                buttonId: 'cta-steps-comecar-gratis',
                buttonLabel: 'Começar Grátis e Configurar',
                sectionId: 'how-to-connect',
              })
            }
            onGoToPricing={() => scrollToSection('pricing')}
          />
        )}

        {/* 3-5. Flagship Real Videos Showcase */}
        {vis.videos && (
          <>
            <LandingMainDemoVideos
              onStartNow={() =>
                handleComecarAgoraClick({
                  buttonId: 'cta-videos-comecar-agora',
                  buttonLabel: 'Começar Agora',
                  sectionId: 'video-section',
                })
              }
            />
            <LandingMcpVideoSection
              onStartNow={() =>
                handleComecarAgoraClick({
                  buttonId: 'cta-mcp-comecar-agora',
                  buttonLabel: 'Começar Agora',
                  sectionId: 'mcp-section',
                })
              }
              onOpenWorkspace={onOpenWorkspace}
            />
            <LandingCalendarVideoSection
              onStartNow={() =>
                handleComecarAgoraClick({
                  buttonId: 'cta-calendar-comecar-agora',
                  buttonLabel: 'Começar Agora',
                  sectionId: 'calendar-section',
                })
              }
            />
          </>
        )}

        {/* 6. Modo IA e Modo Manual + 4 Clean Capabilities + Exact Follow-Up Automático Inteligente */}
        {vis.controlFollowUp && (
          <>
            <LandingControlAndFollowUpSection
              onStartNow={() =>
                handleComecarAgoraClick({
                  buttonId: 'cta-control-comecar-agora',
                  buttonLabel: 'Começar Agora',
                  sectionId: 'control-followup',
                })
              }
            />
            <LandingFollowUpExact
              onStartNow={() =>
                handleComecarAgoraClick({
                  buttonId: 'cta-followup-comecar-recuperar',
                  buttonLabel: 'Começar a Recuperar Vendas Agora',
                  sectionId: 'follow-up',
                })
              }
            />
          </>
        )}

        {/* 9. Interactive 10-Niche Selector & Tenant Provisioner */}
        {vis.segments && (
        <section
          id="iniciar-tenant"
          className="scroll-mt-16 bg-white dark:bg-[#090e1a] border-b border-slate-200/80 dark:border-slate-800 py-16 lg:py-24 transition-colors duration-200"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="max-w-2xl space-y-2.5">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Comece agora em menos de 1 minuto
              </p>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
                Escolha seu segmento e crie seu ambiente WhatsApp IA
              </h2>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Seu tenant já nasce configurado com CRM, catálogo, modelos de mensagem e varredura
                do site e redes da sua empresa.
              </p>
            </div>

            <div
              className="flex flex-nowrap sm:flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-transparent dark:border-slate-800 rounded-xl max-w-full overflow-x-auto"
              role="tablist"
              aria-label="Filtrar nichos por setor"
            >
              {sectors.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  role="tab"
                  aria-selected={sectorFilter === sec}
                  onClick={() => setSectorFilter(sec)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    sectorFilter === sec
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {sec === 'todos' ? 'Todos os setores' : sec}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left: Scannable Niche Selection Grid */}
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {filteredNiches.map((niche) => {
                  const isSelected = selectedNiche?.id === niche.id;
                  return (
                    <button
                      key={niche.id}
                      type="button"
                      onClick={() => setSelectedNicheId(niche.id)}
                      aria-pressed={isSelected}
                      className={`text-left bg-white dark:bg-slate-900/90 border rounded-xl p-4 space-y-2 transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-emerald-600 dark:border-emerald-500 ring-1 ring-emerald-600/20 bg-emerald-50/30 dark:bg-emerald-500/10'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>{niche.sector}</span>
                        {isSelected && (
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold inline-flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" />
                            Selecionado
                          </span>
                        )}
                      </div>

                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{niche.name}</h3>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                          {niche.tagline}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right: Tenant Provisioning Form + Company Intelligence Scanner */}
              <div className="lg:col-span-5 lg:sticky lg:top-24 bg-slate-50/70 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
                <div className="space-y-1 pb-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">Ambiente selecionado</p>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                      {selectedNiche?.name ?? 'Selecione um nicho'}
                    </h3>
                    {selectedNiche && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {selectedNiche.categories.map((c) => c.label).join(' · ')}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={onOpenSignup}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    Cadastro rápido
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>

                <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5" noValidate>
                  <div className="space-y-1">
                    <label
                      htmlFor="signup-company"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Nome da empresa
                    </label>
                    <input
                      id="signup-company"
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder={
                        selectedNiche
                          ? `Ex: ${selectedNiche.name.split('&')[0]?.trim()} Prime`
                          : 'Ex: Clínica Sorriso'
                      }
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label
                        htmlFor="signup-owner"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Responsável
                      </label>
                      <input
                        id="signup-owner"
                        type="text"
                        required
                        value={ownerName}
                        onChange={(e) => setOwnerName(e.target.value)}
                        placeholder="Seu nome completo"
                        className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="signup-phone"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        WhatsApp comercial
                      </label>
                      <input
                        id="signup-phone"
                        type="tel"
                        required
                        value={ownerPhone}
                        onChange={(e) => setOwnerPhone(e.target.value)}
                        placeholder="(11) 99999-8888"
                        className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="signup-email"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      E-mail corporativo
                    </label>
                    <input
                      id="signup-email"
                      type="email"
                      required
                      value={ownerEmail}
                      onChange={(e) => setOwnerEmail(e.target.value)}
                      placeholder="contato@suaempresa.com.br"
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="signup-plan"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Licença inicial
                    </label>
                    <select
                      id="signup-plan"
                      value={planId}
                      onChange={(e) => setPlanId(e.target.value as PlanId)}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    >
                      <option value="trial">Trial 14 dias — R$ 0 (300 msgs, 1 WhatsApp)</option>
                      <option value="starter">Starter — R$ 197/mês (2.500 msgs, 1 WhatsApp)</option>
                      <option value="pro">Pro — R$ 497/mês (15.000 msgs, 5 WhatsApps)</option>
                      <option value="enterprise">
                        Enterprise — R$ 1.290/mês (80.000 msgs, 20 WhatsApps)
                      </option>
                    </select>
                  </div>

                  <CompanyIntelligenceFields
                    idPrefix="landing-signup"
                    value={companyDraft}
                    onChange={setCompanyDraft}
                    compact
                    narrow
                  />

                  {formError && (
                    <p
                      role="alert"
                      className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-lg px-3 py-2"
                    >
                      {formError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {submitting
                      ? 'Provisionando e varrendo fontes da empresa...'
                      : 'Criar e acessar meu tenant'}
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Licença imediata ({PLAN_SPECS[planId].maxSessions} sessão(ões) ·{' '}
                    {PLAN_SPECS[planId].monthlyMessagesLimit.toLocaleString('pt-BR')} msgs/mês).
                  </p>
                </form>
              </div>
            </div>

            {/* Dedicated standalone pages directory: 6 Regulated Areas + Exclusive E-commerce */}
            <div
              data-testid="regulated-verticals-directory"
              className="pt-8 border-t border-slate-200/80 dark:border-slate-800 space-y-6"
            >
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    Apresentações exclusivas por área
                  </p>
                  <h3 className="text-lg sm:text-xl font-bold tracking-tight text-slate-950 dark:text-white">
                    O ZapSaaSPro funciona para todos os negócios. Precisa de uma página exclusiva
                    para área regulada?
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                  Cada vertical abaixo possui página própria com roteiros aderentes ao conselho da
                  classe, simulador de conversas e calculadora de retorno.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {REGULATED_VERTICAL_DIRECTORY.map((vertical) => {
                  const VerticalIcon = REGULATED_DIRECTORY_ICONS[vertical.key];
                  return (
                    <a
                      key={vertical.key}
                      href={vertical.path}
                      data-track-id={`link-niche-${vertical.key}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigatePage(vertical.path);
                      }}
                      className="group bg-white dark:bg-slate-900/90 hover:bg-emerald-50/40 dark:hover:bg-slate-800/90 border border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-500/40 rounded-xl p-4 flex flex-col justify-between gap-2.5 transition-all"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                            <VerticalIcon className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-950 dark:text-slate-100 group-hover:text-emerald-800 dark:group-hover:text-emerald-300 transition-colors truncate">
                              Para {vertical.shortLabel}
                            </p>
                            <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 truncate">
                              {vertical.councilTag}
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{vertical.tagline}</p>
                    </a>
                  );
                })}
              </div>

              {/* Ultra-Exclusive Flagship E-commerce Spotlight Card */}
              <div className="rounded-2xl bg-[#070d17] text-white border border-slate-800 p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-2 max-w-2xl">
                  <p className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-400">
                    <ShoppingBag className="w-4 h-4 shrink-0" />
                    <span>Página Ultra-Exclusiva · WhatsApp Commerce para Lojas Virtuais</span>
                  </p>
                  <h4 className="text-xl sm:text-2xl font-bold tracking-tight text-white [text-wrap:balance]">
                    Tem um E-commerce ou operação D2C? Recupere carrinhos e venda no PIX pelo
                    WhatsApp
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    Integração nativa com Shopify, Nuvemshop, WooCommerce, VTEX, Tray, Bling/Tiny e
                    Mercado Pago — com vitrine interativa, rastreio automático e calculadora de GMV
                    recuperado.
                  </p>
                </div>

                <a
                  href="/ecommerce"
                  data-track-id="link-niche-ecommerce"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('/ecommerce');
                  }}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 text-sm font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  Página Exclusiva E-commerce
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="space-y-2 max-w-2xl">
                <p className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>Página Exclusiva · Delivery &amp; Roteirização Automática</span>
                </p>
                <h4 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
                  Tem restaurante, pizzaria ou dark kitchen? Roteirize e despache no automático
                </h4>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Duas chaves independentes (montar rotas e despachar automático), fila de motoboys
                  com GPS ao vivo e regras ajustáveis conversando em português direto no painel.
                </p>
              </div>
              <a
                href="/para-delivery"
                data-track-id="link-niche-delivery"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigatePage('/para-delivery');
                }}
                className="inline-flex items-center justify-center gap-2 px-5 py-3.5 text-sm font-semibold text-white bg-[#009966] hover:bg-[#007a52] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                Página Exclusiva Delivery
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        </section>
        )}

        {/* 10. WhatsApp-Bubble Customer Testimonials (#testimonials) */}
        {vis.testimonials && <LandingTestimonialsSection />}

        {/* 11. Planos e Preços with Annual/Monthly Toggle */}
        {vis.pricing && (
        <section id="pricing" className="scroll-mt-16 bg-white dark:bg-[#090e1a] py-16 lg:py-24 transition-colors duration-200">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="text-center max-w-2xl mx-auto space-y-4">
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white">
                Escolha o plano ideal para sua operação
              </h2>
              <p className="text-base text-slate-600 dark:text-slate-300">
                Comece grátis por 14 dias e faça upgrade quando precisar de mais conexões e volume.
              </p>

              {/* Billing Cycle Toggle matching ozapgpt.com.br */}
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
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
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
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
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
                    className={`bg-white dark:bg-slate-900/90 rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6 border transition-all ${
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
                            Mais escolhido
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-600 dark:text-slate-400">{plan.audience}</p>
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

                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        Até {plan.maxSessions} WhatsApp ·{' '}
                        {plan.monthlyMessagesLimit.toLocaleString('pt-BR')} msgs/mês ·{' '}
                        {plan.monthlyAudioLimit.toLocaleString('pt-BR')} áudios
                      </p>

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
                      onClick={() => scrollToSection('iniciar-tenant', plan.id)}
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

            {/* 3 Trust Guarantees matching ozapgpt.com.br */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-8 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-start gap-3">
                <Lock className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Pagamento Seguro</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Checkout protegido com Stripe, MercadoPago e PIX instantâneo.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Zap className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Acesso Imediato</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Seu tenant e licença são ativados automaticamente na hora.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Satisfação Garantida</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Teste 14 dias sem compromisso e cancele quando quiser.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
        )}

        {/* 12. Compact Desktop + Multi-Agent Callout */}
        {vis.whiteLabel && <LandingWhiteLabelStrip onStartNow={onOpenSignup ?? onOpenWorkspace} />}

        {/* 13. Perguntas Frequentes (FAQ) */}
        {vis.faq && <LandingFaqSection />}
      </main>

      {/* Quiet Footer */}
      <footer className="bg-white dark:bg-[#0b1120] border-t border-slate-200 dark:border-slate-800 transition-colors duration-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row items-center justify-between gap-6 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
            <span className="text-base font-extrabold tracking-tight">
              <span className={accent.brandText}>{siteContent.brandHighlight}</span>
              <span className="text-slate-900 dark:text-white">{siteContent.brandRest}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>{siteContent.customFooterNote}</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 font-medium">
            <a href="#home" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Início
            </a>
            <a href="#how-to-connect" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Como Usar
            </a>
            <a href="#video-section" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Vídeos
            </a>
            <a
              href="/advogados"
              data-track-id="footer-link-advogados"
              onClick={(e) => {
                e.preventDefault();
                onNavigatePage('/advogados');
              }}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Advogados
            </a>
            <a
              href="/dentistas"
              data-track-id="footer-link-dentistas"
              onClick={(e) => {
                e.preventDefault();
                onNavigatePage('/dentistas');
              }}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Dentistas
            </a>
            <a
              href="/medicos"
              data-track-id="footer-link-medicos"
              onClick={(e) => {
                e.preventDefault();
                onNavigatePage('/medicos');
              }}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Médicos
            </a>
            <a
              href="/contadores"
              data-track-id="footer-link-contadores"
              onClick={(e) => {
                e.preventDefault();
                onNavigatePage('/contadores');
              }}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Contadores
            </a>
            <a
              href="/imobiliarias"
              data-track-id="footer-link-imobiliarias"
              onClick={(e) => {
                e.preventDefault();
                onNavigatePage('/imobiliarias');
              }}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Imobiliárias
            </a>
            <a
              href="/estetica"
              data-track-id="footer-link-estetica"
              onClick={(e) => {
                e.preventDefault();
                onNavigatePage('/estetica');
              }}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Estética
            </a>
            <a
              href="/consorcio"
              data-track-id="footer-link-consorcio"
              onClick={(e) => {
                e.preventDefault();
                onNavigatePage('/consorcio');
              }}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Consórcio
            </a>
            <a
              href="/nail-design"
              data-track-id="footer-link-nail-design"
              onClick={(e) => {
                e.preventDefault();
                onNavigatePage('/nail-design');
              }}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Nail Design
            </a>
            <a
              href="/barbeiro"
              data-track-id="footer-link-barbeiro"
              onClick={(e) => {
                e.preventDefault();
                onNavigatePage('/barbeiro');
              }}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Barbeiro
            </a>
            <a
              href="/lash"
              data-track-id="footer-link-lash"
              onClick={(e) => {
                e.preventDefault();
                onNavigatePage('/lash');
              }}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Lash Design
            </a>
            <a
              href="/ecommerce"
              data-track-id="footer-link-ecommerce"
              onClick={(e) => {
                e.preventDefault();
                onNavigatePage('/ecommerce');
              }}
              className="font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors"
            >
              E-commerce
            </a>
            <a
              href="/para-delivery"
              data-track-id="footer-link-delivery"
              onClick={(e) => {
                e.preventDefault();
                onNavigatePage('/para-delivery');
              }}
              className="font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors"
            >
              Delivery &amp; Rotas
            </a>
            <a
              href="/afiliados"
              data-track-id="footer-link-afiliados"
              onClick={(e) => {
                if (onOpenAffiliatePage) {
                  e.preventDefault();
                  onOpenAffiliatePage();
                }
              }}
              className="font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors"
            >
              Afiliados
            </a>
            <a href="#pricing" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Preços
            </a>
            <a href="#faq" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              FAQ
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

      {/* Floating Bottom-Right Interactive WhatsApp Test Dock matching ozapgpt.com.br */}
      <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2">
        {chatOpen && (
          <div
            role="dialog"
            aria-label="Testar assistente de WhatsApp ao vivo"
            className="w-[330px] sm:w-[360px] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col origin-bottom-right app-modal-enter"
          >
            <div className="px-4 py-3 bg-[#075e54] dark:bg-emerald-950 text-white flex items-center justify-between gap-2 border-b border-emerald-900/30">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-full bg-emerald-500 text-white font-bold text-xs flex items-center justify-center">
                  IA
                </span>
                <div>
                  <p className="text-xs font-bold leading-tight">Assistente ZapSaaSPro</p>
                  <p className="text-[10px] text-emerald-200 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
                    Online · responde em segundos
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                aria-label="Fechar demonstração do chat"
                className="p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 bg-[#efeae2] dark:bg-slate-950 max-h-64 overflow-y-auto space-y-2.5 text-xs">
              {chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`max-w-[88%] rounded-xl p-2.5 leading-relaxed shadow-2xs ${
                    msg.sender === 'user'
                      ? 'ml-auto bg-[#d9fdd3] dark:bg-emerald-900/80 text-slate-900 dark:text-emerald-50 rounded-tr-xs'
                      : 'mr-auto bg-white dark:bg-slate-900 dark:border dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-tl-xs'
                  }`}
                >
                  {msg.text}
                </div>
              ))}
            </div>

            <div className="p-2.5 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {QUICK_TEST_PROMPTS.map((p) => (
                  <button
                    key={p.question}
                    type="button"
                    onClick={() => handleQuickPrompt(p.question, p.answer)}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-950 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 border border-slate-200 dark:border-slate-700 hover:border-emerald-300 dark:hover:border-emerald-600 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                  >
                    {p.question}
                  </button>
                ))}
              </div>

              <form onSubmit={handleChatSend} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Digite uma mensagem de teste..."
                  className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <button
                  type="submit"
                  aria-label="Enviar mensagem de teste"
                  className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setChatOpen((o) => !o)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#25D366] hover:bg-[#1ebe57] text-white font-semibold text-xs sm:text-sm shadow-lg shadow-emerald-950/20 transition-transform hover:scale-[1.02] cursor-pointer"
        >
          <MessageCircle className="w-4 h-4 fill-white" />
          <span>{chatOpen ? 'Fechar chat de teste' : 'Teste o chat agora!'}</span>
        </button>
      </div>
      <CookieConsentBanner consent={consent} onDecide={updateConsent} />
      <MascotCursorGuide
        disabled={onboardingOpen}
        onMascotArrived={handleMascotArrivedAtCta}
        onActivateCta={handleMascotBubbleActivate}
      />
      <OnboardingModalPopover
        open={onboardingOpen}
        triggerContext={onboardingTrigger}
        niches={niches}
        defaultNicheId={selectedNicheId}
        pagePath="/"
        onClose={() => setOnboardingOpen(false)}
        onProvisionTenant={onProvisionTenant}
        onOpenFullSignup={onOpenSignup}
        onOpenWorkspace={onOpenWorkspace}
      />
    </div>
    </div>
  );
}
