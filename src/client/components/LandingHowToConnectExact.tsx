import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MousePointer2,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wifi,
  Zap,
} from 'lucide-react';
import {
  computeConnectAnchorY,
  computeScrollStepSync,
  computeScrollToStepTop,
  hasScrollSyncChanged,
} from '../../shared/scrollSync';
import { QrMatrix } from './QrMatrix';

interface LandingHowToConnectExactProps {
  onStartNow: () => void;
  onGoToPricing: () => void;
}

interface StepItem {
  step: number;
  title: string;
  description: string;
  caption: string;
}

const STEPS: StepItem[] = [
  {
    step: 1,
    title: 'Crie sua conta grátis',
    description:
      'Cadastre-se em menos de um minuto, sem cartão e sem instalar nada: o ZapSaaSPro roda na nuvem, no computador ou no celular.',
    caption: 'Crie sua conta grátis',
  },
  {
    step: 2,
    title: 'Preencha as Instruções',
    description:
      'Descreva como o bot deve atender seus clientes e insira as informações necessárias para personalização de acordo com seu negócio.',
    caption: 'Preencha as Instruções',
  },
  {
    step: 3,
    title: 'Clique em "Conectar WhatsApp"',
    description:
      'Aperte o botão "Conectar WhatsApp" para gerar o QR Code que vinculará seu WhatsApp ao assistente inteligente.',
    caption: 'Clique em "Conectar WhatsApp"',
  },
  {
    step: 4,
    title: 'Leia o QR Code',
    description:
      'Use o aplicativo do WhatsApp no seu celular para escanear o QR Code e conectar seu número ao ZapSaaSPro.',
    caption: 'Leia o QR Code',
  },
  {
    step: 5,
    title: 'Tudo Conectado!',
    description:
      'Pronto! Seu assistente agora está conectado e respondendo seus clientes automaticamente com inteligência artificial avançada.',
    caption: 'Tudo Conectado!',
  },
];

const LG_BREAKPOINT_PX = 1024;

export function LandingHowToConnectExact({
  onStartNow,
  onGoToPricing,
}: LandingHowToConnectExactProps) {
  const [activeStep, setActiveStep] = useState<number>(1);
  const [lineProgress, setLineProgress] = useState<number[]>([0, 0, 0, 0]);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const stickyPreviewRef = useRef<HTMLDivElement | null>(null);
  const manualLockUntilRef = useRef<number>(0);
  const activeStepRef = useRef<number>(1);
  const lineProgressRef = useRef<number[]>([0, 0, 0, 0]);
  const rafIdRef = useRef<number | null>(null);

  const measureAnchorY = useCallback((): number => {
    const vh = window.visualViewport?.height || window.innerHeight || 900;
    const isMobileLayout = window.innerWidth < LG_BREAKPOINT_PX;
    const stickyBottom =
      isMobileLayout && stickyPreviewRef.current
        ? stickyPreviewRef.current.getBoundingClientRect().bottom
        : 0;
    return computeConnectAnchorY({
      viewportHeight: vh,
      isMobileLayout,
      stickyBottom,
      desktopAnchorRatio: 0.42,
    });
  }, []);

  useEffect(() => {
    const runSync = () => {
      rafIdRef.current = null;
      if (Date.now() < manualLockUntilRef.current) return;

      const vh = window.visualViewport?.height || window.innerHeight || 900;
      const isMobileLayout = window.innerWidth < LG_BREAKPOINT_PX;
      const anchorY = measureAnchorY();
      const metrics = cardRefs.current
        .filter((el): el is HTMLDivElement => el !== null)
        .map((el) => {
          const rect = el.getBoundingClientRect();
          return { top: rect.top, height: rect.height };
        });

      if (metrics.length === 0) return;

      const next = computeScrollStepSync(metrics, anchorY, vh, {
        allowEarlyLastStep: isMobileLayout,
      });
      if (
        hasScrollSyncChanged(
          activeStepRef.current,
          lineProgressRef.current,
          next.activeStep,
          next.lineProgress,
        )
      ) {
        activeStepRef.current = next.activeStep;
        lineProgressRef.current = next.lineProgress;
        setActiveStep(next.activeStep);
        setLineProgress(next.lineProgress);
      }
    };

    const scheduleSync = () => {
      if (rafIdRef.current !== null) return;
      rafIdRef.current = window.requestAnimationFrame(runSync);
    };

    const releaseManualLock = () => {
      manualLockUntilRef.current = 0;
      scheduleSync();
    };

    runSync();
    window.addEventListener('scroll', scheduleSync, { passive: true });
    window.addEventListener('resize', scheduleSync, { passive: true });
    window.addEventListener('wheel', releaseManualLock, { passive: true });
    window.addEventListener('touchstart', releaseManualLock, { passive: true });
    window.visualViewport?.addEventListener('resize', scheduleSync, { passive: true });

    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
      }
      window.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
      window.removeEventListener('wheel', releaseManualLock);
      window.removeEventListener('touchstart', releaseManualLock);
      window.visualViewport?.removeEventListener('resize', scheduleSync);
    };
  }, [measureAnchorY]);

  const handleSelectStep = (stepNumber: number) => {
    const nextProgress = [0, 1, 2, 3].map((idx) => (idx < stepNumber - 1 ? 1 : 0));
    manualLockUntilRef.current = Date.now() + 850;
    activeStepRef.current = stepNumber;
    lineProgressRef.current = nextProgress;
    setActiveStep(stepNumber);
    setLineProgress(nextProgress);

    const cardEl = cardRefs.current[stepNumber - 1];
    if (cardEl && typeof window !== 'undefined') {
      const isMobileLayout = window.innerWidth < LG_BREAKPOINT_PX;
      const anchorY = measureAnchorY();
      const targetTop = computeScrollToStepTop({
        currentScrollY: window.scrollY,
        cardTop: cardEl.getBoundingClientRect().top,
        anchorY,
        offsetPx: isMobileLayout ? 0 : 14,
      });
      window.scrollTo({ top: targetTop, behavior: 'smooth' });
    }
  };

  const currentStep = STEPS.find((s) => s.step === activeStep) ?? STEPS[0];

  return (
    <section
      id="how-to-connect"
      data-active-step={activeStep}
      data-track-section="Configure em 5 Passos + API Oficial"
      className="relative scroll-mt-[72px] bg-[#f8fafc] dark:bg-slate-900/60 border-y border-slate-200/70 dark:border-slate-800"
    >
      <div className="relative mx-auto max-w-[1200px] px-4 py-16 sm:px-6 md:px-8 md:py-24">
        <header className="mb-10 flex flex-col gap-6 md:mb-14 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#007a55] dark:text-emerald-400">
              <span aria-hidden="true" className="h-0.5 w-6 rounded-full bg-[#009966]" />
              Passo a passo · em menos de 2 minutos
            </p>
            <h2 className="mt-3 text-[clamp(1.85rem,3.6vw,2.75rem)] font-bold leading-[1.12] tracking-[-0.025em] text-[#0f172a] dark:text-white">
              Configure o ZapSaaSPro em 5 Passos Simples!
            </h2>
            <p className="mt-4 text-base sm:text-lg leading-relaxed text-slate-600 dark:text-slate-300">
              Role a página ou clique em qualquer etapa para ver exatamente como conectar seu
              WhatsApp ao assistente inteligente.
            </p>
          </div>

          <div className="w-full max-w-xs shrink-0 space-y-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 px-4 py-3 shadow-2xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span>Progresso do guia</span>
              <span className="font-mono tabular-nums text-[#007a55] dark:text-emerald-400">
                Passo {activeStep} de {STEPS.length}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Atalhos dos 5 passos">
              {STEPS.map((s) => {
                const isDone = s.step < activeStep;
                const isCurrent = s.step === activeStep;
                return (
                  <button
                    key={s.step}
                    type="button"
                    aria-label={`Ir para o passo ${s.step}: ${s.title}`}
                    aria-pressed={isCurrent}
                    onClick={() => handleSelectStep(s.step)}
                    className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                      isCurrent
                        ? 'bg-[#009966] ring-2 ring-[#009966]/25'
                        : isDone
                          ? 'bg-[#009966]/55 hover:bg-[#009966]/80'
                          : 'bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </header>

        {/* Exact Scrollytelling 2-Column Layout */}
        <div className="grid gap-8 lg:grid-cols-[0.88fr_1.12fr] lg:gap-12">
          {/* Left Column: 5 Scroll-Driven Steps with Animated Vertical Progress Lines */}
          <ol className="lg:pb-[10vh]">
            {STEPS.map((item, idx) => {
              const isActive = activeStep === item.step;
              const isCompleted = item.step < activeStep;
              const isLast = idx === STEPS.length - 1;
              const fillRatio = isLast ? 0 : (lineProgress[idx] ?? 0);

              return (
                <li
                  key={item.step}
                  className={`relative ${
                    isLast
                      ? 'pb-2 lg:min-h-[26vh]'
                      : 'min-h-[24vh] pb-5 lg:min-h-[30vh] lg:pb-6'
                  }`}
                >
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-[-0.4rem] left-[calc(2.35rem-1px)] top-[4.1rem] w-0.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700/70"
                    >
                      <span
                        className="block h-full w-full origin-top bg-[#009966] transition-transform duration-150 ease-out"
                        style={{ transform: `scaleY(${fillRatio})` }}
                      />
                    </span>
                  )}

                  <div
                    ref={(el) => {
                      cardRefs.current[idx] = el;
                    }}
                    className={`rounded-2xl border px-4 py-4 transition-[opacity,background-color,box-shadow,border-color,transform] duration-300 ${
                      isActive
                        ? 'border-[#009966]/45 border-l-4 border-l-[#009966] bg-white dark:bg-slate-900 shadow-[0_14px_34px_rgba(0,153,102,0.10)] opacity-100 lg:translate-x-1'
                        : isCompleted
                          ? 'border-emerald-200/70 dark:border-emerald-900/60 bg-white/75 dark:bg-slate-900/55 opacity-85 hover:opacity-100 hover:bg-white dark:hover:bg-slate-900'
                          : 'border-slate-200/65 dark:border-slate-800/80 bg-white/55 dark:bg-slate-900/35 opacity-75 hover:opacity-100 hover:bg-white/90 dark:hover:bg-slate-900/75'
                    }`}
                  >
                    <h3>
                      <button
                        type="button"
                        aria-pressed={isActive}
                        aria-controls="zp-connect-shot"
                        data-track-cta={`Passo ${item.step}: ${item.title}`}
                        onClick={() => handleSelectStep(item.step)}
                        className="grid w-full grid-cols-[2.5rem_1fr] items-center gap-x-3.5 text-left text-base sm:text-lg font-bold text-[#0f172a] dark:text-slate-100 cursor-pointer"
                      >
                        <span
                          aria-hidden="true"
                          className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold tabular-nums transition-all duration-300 ${
                            isActive
                              ? 'bg-[#009966] text-white shadow-[0_0_0_4px_rgba(0,153,102,0.16)]'
                              : isCompleted
                                ? 'bg-[#009966]/15 text-[#007a55] dark:bg-emerald-500/20 dark:text-emerald-300'
                                : 'bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {isCompleted ? <Check className="w-4 h-4" strokeWidth={2.8} /> : item.step}
                        </span>
                        <span className="leading-snug">{item.title}</span>
                      </button>
                    </h3>
                    <p className="mt-1.5 pl-[3.375rem] text-[0.92rem] leading-relaxed text-slate-600 dark:text-slate-400">
                      {item.description}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>

          {/* Right Column: Sticky macOS Window with 5 Cross-Fading Dark Screens */}
          <div
            ref={stickyPreviewRef}
            className="sticky top-[64px] z-10 order-first -mx-4 bg-[#f8fafc] dark:bg-slate-950 px-4 pb-1.5 pt-2 sm:-mx-6 sm:px-6 lg:order-none lg:top-[max(5.5rem,calc(50vh_-_17rem))] lg:mx-0 lg:self-start lg:bg-transparent lg:dark:bg-transparent lg:p-0"
          >
            <figure
              id="zp-connect-shot"
              className="mx-auto max-w-[520px] lg:max-w-none overflow-hidden rounded-2xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-[0_24px_60px_rgba(15,23,42,0.12)]"
            >
              {/* macOS Window Chrome + Interactive 5-Step Progress Indicators */}
              <div className="flex items-center gap-1.5 border-b border-slate-200/80 dark:border-slate-800 px-3 py-2 sm:px-4 sm:py-2.5 bg-white dark:bg-slate-900">
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
                <span className="ml-3 hidden text-[11px] font-medium text-slate-500 dark:text-slate-400 sm:inline truncate">
                  {currentStep.caption}
                </span>
                <div className="ml-auto flex items-center gap-2">
                  <span className="font-mono text-[11px] font-semibold tabular-nums text-[#007a55] dark:text-emerald-400">
                    {activeStep}/{STEPS.length}
                  </span>
                  <div className="flex items-center gap-1" aria-label="Navegar entre as telas">
                    {STEPS.map((s) => (
                      <button
                        key={s.step}
                        type="button"
                        aria-label={`Visualizar passo ${s.step}: ${s.title}`}
                        onClick={() => handleSelectStep(s.step)}
                        className={`block h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                          s.step === activeStep
                            ? 'w-6 bg-[#009966]'
                            : s.step < activeStep
                              ? 'w-3.5 bg-[#009966]/45 hover:bg-[#009966]/70'
                              : 'w-3.5 bg-slate-900/15 dark:bg-slate-700 hover:bg-slate-900/30 dark:hover:bg-slate-500'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Aspect 2000/1546 Dark Product Viewport */}
              <div
                className="relative overflow-hidden bg-[#0b1220] text-white select-none"
                style={{ aspectRatio: '2000 / 1546' }}
              >
                {/* STEP 1 SCREEN: Crie sua conta no ZapSaaSPro (Google CTA + Glowing Frame) */}
                <div
                  aria-hidden={activeStep !== 1}
                  className={`absolute inset-0 flex flex-col items-center justify-center p-3.5 sm:p-8 transition-all duration-500 ${
                    activeStep === 1
                      ? 'opacity-100 scale-100 pointer-events-auto'
                      : 'opacity-0 scale-[1.03] pointer-events-none'
                  }`}
                >
                  <div className="w-8 h-8 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 shadow-[0_0_28px_rgba(16,185,129,0.45)] flex items-center justify-center mb-2 sm:mb-4 shrink-0">
                    <Zap className="w-4 h-4 sm:w-6 sm:h-6 text-[#06131f] fill-[#06131f]" />
                  </div>
                  <p className="text-base sm:text-2xl font-bold text-emerald-400 tracking-tight text-center leading-tight">
                    Crie sua conta no ZapSaaSPro
                  </p>
                  <p className="text-[11px] sm:text-sm text-slate-400 text-center mt-1 sm:mt-1.5 max-w-sm leading-snug">
                    Monte seu agente e converse com ele antes de escolher um plano.
                  </p>

                  <div className="mt-2.5 sm:mt-6 w-full max-w-md rounded-xl sm:rounded-2xl border border-slate-800 bg-[#0f172a]/90 p-2.5 sm:p-6 space-y-2 sm:space-y-4">
                    <div className="relative rounded-xl border-2 border-emerald-400/80 bg-[#131d31] px-3 py-2 sm:px-4 sm:py-3.5 shadow-[0_0_25px_rgba(16,185,129,0.3)] flex items-center justify-center gap-2.5 sm:gap-3">
                      <span className="w-5 h-5 rounded-full bg-white text-[#0f172a] font-extrabold text-xs flex items-center justify-center shrink-0">
                        G
                      </span>
                      <span className="text-xs sm:text-sm font-semibold text-white">
                        Criar conta com o Google
                      </span>
                      <MousePointer2 className="w-4 h-4 sm:w-5 sm:h-5 text-white fill-slate-900 absolute -bottom-2.5 right-10 sm:right-14 drop-shadow-md" />
                    </div>
                    <p className="text-[10.5px] sm:text-[11px] text-slate-400 text-center">
                      Sem senha para criar nem para lembrar depois.
                    </p>
                    <div className="flex items-center gap-3 text-[10.5px] sm:text-[11px] text-slate-500">
                      <span className="h-px flex-1 bg-slate-800" />
                      <span>ou</span>
                      <span className="h-px flex-1 bg-slate-800" />
                    </div>
                    <p className="text-[11px] sm:text-xs font-medium text-slate-300 text-center">
                      Prefiro criar com email e senha
                    </p>
                    <p className="text-[10.5px] sm:text-[11px] text-slate-500 text-center">
                      Já tem uma conta? <span className="text-emerald-400 font-semibold">Entrar</span>
                    </p>
                  </div>
                </div>

                {/* STEP 2 SCREEN: Preencha as Instruções / Assistente guiado */}
                <div
                  aria-hidden={activeStep !== 2}
                  className={`absolute inset-0 flex flex-col justify-between p-3 sm:p-7 transition-all duration-500 ${
                    activeStep === 2
                      ? 'opacity-100 scale-100 pointer-events-auto'
                      : 'opacity-0 scale-[1.03] pointer-events-none'
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2 sm:pb-3">
                    <div className="flex items-center gap-2 sm:gap-2.5">
                      <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
                        <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" />
                      </span>
                      <div>
                        <p className="text-[11.5px] sm:text-xs font-bold text-white leading-tight">
                          Assistente de Configuração IA
                        </p>
                        <p className="hidden sm:block text-[11px] text-slate-400">
                          Defina o papel e conecte site, catálogo e regras
                        </p>
                      </div>
                    </div>
                    <span className="text-[10.5px] sm:text-[11px] font-semibold text-emerald-300 shrink-0">
                      Em 2 min
                    </span>
                  </div>

                  <div className="space-y-2 sm:space-y-3 my-auto py-1.5 sm:py-3">
                    <div className="rounded-xl border border-slate-800 bg-[#111b2e] p-2.5 sm:p-3.5 text-[11px] sm:text-xs leading-snug text-slate-200 max-w-[96%] sm:max-w-[90%]">
                      Olá! Me diga o que sua empresa faz ou cole o link do seu site que eu já monto
                      as instruções do seu agente de atendimento.
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
                      <div className="rounded-xl border-2 border-emerald-400/75 bg-emerald-500/10 p-2 sm:p-3 shadow-[0_0_18px_rgba(16,185,129,0.2)]">
                        <p className="text-[10.5px] sm:text-xs font-bold text-white leading-tight">
                          Criar agente do zero
                        </p>
                        <p className="text-[9.5px] sm:text-[11px] text-slate-300 mt-1 leading-tight">
                          Atendimento, vendas e agenda
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-800 bg-[#111b2e] p-2 sm:p-3">
                        <p className="text-[10.5px] sm:text-xs font-semibold text-slate-200 leading-tight">
                          Ler site & redes
                        </p>
                        <p className="text-[9.5px] sm:text-[11px] text-slate-400 mt-1 leading-tight">
                          Importa preços e FAQ
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-800 bg-[#111b2e] p-2 sm:p-3">
                        <p className="text-[10.5px] sm:text-xs font-semibold text-slate-200 leading-tight">
                          Ajustar tom de voz
                        </p>
                        <p className="text-[9.5px] sm:text-[11px] text-slate-400 mt-1 leading-tight">
                          Formal ou acolhedor
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#0f172a] px-2.5 py-1.5 sm:px-3.5 sm:py-2.5 flex items-center justify-between gap-2 text-[10.5px] sm:text-xs text-slate-400">
                    <span className="truncate">
                      “Atender clientes no WhatsApp, tirar dúvidas e agendar horários...”
                    </span>
                    <span className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg bg-emerald-500 text-[#06131f] font-bold text-[10.5px] sm:text-[11px] shrink-0">
                      Gerar
                    </span>
                  </div>
                </div>

                {/* STEP 3 SCREEN: Clique em "Conectar WhatsApp" */}
                <div
                  aria-hidden={activeStep !== 3}
                  className={`absolute inset-0 flex flex-col justify-between p-3 sm:p-7 transition-all duration-500 ${
                    activeStep === 3
                      ? 'opacity-100 scale-100 pointer-events-auto'
                      : 'opacity-0 scale-[1.03] pointer-events-none'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2 sm:pb-3">
                    <div>
                      <p className="text-[11.5px] sm:text-xs font-bold text-white">Conexões de WhatsApp</p>
                      <p className="hidden sm:block text-[11px] text-slate-400">
                        Vincule seu número ao agente configurado
                      </p>
                    </div>
                    <span className="text-[10.5px] sm:text-[11px] text-amber-300 font-medium shrink-0">
                      Aguardando conexão
                    </span>
                  </div>

                  <div className="rounded-2xl border border-slate-800 bg-[#111b2e] p-3.5 sm:p-5 space-y-3 sm:space-y-4 my-auto">
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                        <span className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center shrink-0">
                          <Smartphone className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-400" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-bold text-white truncate">WhatsApp Principal</p>
                          <p className="text-[10.5px] sm:text-[11px] text-slate-400 truncate">
                            Agente vinculado: Assistente Comercial IA
                          </p>
                        </div>
                      </div>
                      <span className="hidden sm:inline text-[11px] text-slate-400 shrink-0">QR Code ou API Oficial</span>
                    </div>

                    <div className="relative pt-1 sm:pt-2 flex flex-wrap items-center gap-2 sm:gap-3">
                      <div className="relative inline-flex items-center gap-1.5 sm:gap-2 rounded-xl border-2 border-emerald-400 bg-emerald-500 px-3.5 py-2 sm:px-5 sm:py-3 text-[11.5px] sm:text-sm font-bold text-[#06131f] shadow-[0_0_28px_rgba(16,185,129,0.45)]">
                        <QrCode className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                        <span>Conectar WhatsApp</span>
                        <MousePointer2 className="w-4 h-4 sm:w-5 sm:h-5 text-white fill-slate-900 absolute -bottom-2.5 right-2 sm:-bottom-3 sm:right-3 drop-shadow-md" />
                      </div>
                      <span className="px-3 py-2 sm:px-4 sm:py-3 rounded-xl border border-slate-700 text-[11px] sm:text-xs font-semibold text-slate-300">
                        Conectar com a Meta
                      </span>
                    </div>
                  </div>

                  <p className="text-[10.5px] sm:text-[11px] leading-snug text-slate-400">
                    Escolha conectar pelo QR Code do seu celular ou pela API oficial do WhatsApp no
                    mesmo painel.
                  </p>
                </div>

                {/* STEP 4 SCREEN: Leia o QR Code */}
                <div
                  aria-hidden={activeStep !== 4}
                  className={`absolute inset-0 flex items-center justify-center p-3 sm:p-7 transition-all duration-500 ${
                    activeStep === 4
                      ? 'opacity-100 scale-100 pointer-events-auto'
                      : 'opacity-0 scale-[1.03] pointer-events-none'
                  }`}
                >
                  <div className="w-full max-w-lg rounded-2xl border border-slate-700/80 bg-[#111b2e] p-3 sm:p-6 grid grid-cols-[1fr_auto] gap-3 sm:gap-5 items-center shadow-2xl">
                    <div className="space-y-1.5 sm:space-y-3 min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-white leading-tight">Conectar WhatsApp</p>
                      <ol className="space-y-1 sm:space-y-2 text-[10.5px] sm:text-xs text-slate-300 leading-snug sm:leading-relaxed">
                        <li>1. Abra o WhatsApp no seu celular</li>
                        <li>2. Toque em Aparelhos Conectados</li>
                        <li>3. Aponte a câmera para este QR Code</li>
                      </ol>
                      <p className="text-[10px] sm:text-[11px] text-emerald-400 font-medium flex items-center gap-1 sm:gap-1.5 leading-tight pt-0.5">
                        <Wifi className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                        <span>Conexão criptografada ponta a ponta</span>
                      </p>
                    </div>

                    <div className="relative bg-white p-1.5 sm:p-3 rounded-xl border-2 border-emerald-400 shadow-[0_0_28px_rgba(16,185,129,0.34)] mx-auto overflow-hidden shrink-0">
                      <span aria-hidden="true" className="pointer-events-none absolute left-1 top-1 sm:left-1.5 sm:top-1.5 h-2.5 w-2.5 sm:h-3.5 sm:w-3.5 rounded-tl-md border-l-2 border-t-2 border-emerald-600" />
                      <span aria-hidden="true" className="pointer-events-none absolute right-1 top-1 sm:right-1.5 sm:top-1.5 h-2.5 w-2.5 sm:h-3.5 sm:w-3.5 rounded-tr-md border-r-2 border-t-2 border-emerald-600" />
                      <span aria-hidden="true" className="pointer-events-none absolute bottom-1 left-1 sm:bottom-1.5 sm:left-1.5 h-2.5 w-2.5 sm:h-3.5 sm:w-3.5 rounded-bl-md border-b-2 border-l-2 border-emerald-600" />
                      <span aria-hidden="true" className="pointer-events-none absolute bottom-1 right-1 sm:bottom-1.5 sm:right-1.5 h-2.5 w-2.5 sm:h-3.5 sm:w-3.5 rounded-br-md border-b-2 border-r-2 border-emerald-600" />
                      {activeStep === 4 && (
                        <span
                          aria-hidden="true"
                          className="zp-qr-scanline pointer-events-none absolute inset-x-1.5 sm:inset-x-2 top-1.5 sm:top-2 h-2 sm:h-2.5 rounded-full bg-gradient-to-b from-emerald-400/0 via-emerald-400/75 to-emerald-400/0"
                        />
                      )}
                      <QrMatrix
                        value="zapsaaspro-demo-qr-connect-step4"
                        size={136}
                        className="w-[92px] h-[92px] sm:w-[136px] sm:h-[136px]"
                        label="QR Code demonstrativo de conexão WhatsApp ZapSaaSPro"
                      />
                    </div>
                  </div>
                </div>

                {/* STEP 5 SCREEN: Tudo Conectado! Agentes de IA ativos */}
                <div
                  aria-hidden={activeStep !== 5}
                  className={`absolute inset-0 flex flex-col justify-between p-3 sm:p-7 transition-all duration-500 ${
                    activeStep === 5
                      ? 'opacity-100 scale-100 pointer-events-auto'
                      : 'opacity-0 scale-[1.03] pointer-events-none'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2 sm:pb-3">
                    <div className="flex items-center gap-1.5 sm:gap-2">
                      <Bot className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400 shrink-0" />
                      <p className="text-[11.5px] sm:text-xs font-bold text-white">Agentes de IA · Ativos</p>
                    </div>
                    <span className="inline-flex items-center gap-1 sm:gap-1.5 text-[10.5px] sm:text-[11px] font-semibold text-emerald-400 shrink-0">
                      <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                      WhatsApp Conectado
                    </span>
                  </div>

                  <div className="space-y-1.5 sm:space-y-2.5 my-auto py-1 sm:py-2">
                    {[
                      {
                        name: 'Recepção & Triagem IA',
                        desc: 'Responde texto, áudio PTT e qualifica leads 24h',
                        active: true,
                      },
                      {
                        name: 'Agendamento Google Calendar',
                        desc: 'Consulta horários livres e envia lembrete automático',
                        active: true,
                      },
                      {
                        name: 'Follow-up & Recuperação',
                        desc: 'Retoma clientes parados e confirma pagamentos PIX',
                        active: true,
                      },
                    ].map((agent) => (
                      <div
                        key={agent.name}
                        className="rounded-xl border border-emerald-500/30 bg-[#111b2e] px-2.5 py-2 sm:px-4 sm:py-3 flex items-center justify-between gap-2 sm:gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-[11px] sm:text-xs font-bold text-white leading-tight truncate">{agent.name}</p>
                          <p className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 leading-tight truncate">{agent.desc}</p>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] sm:text-[11px] font-semibold shrink-0">
                          <Check className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                          Ativo
                        </span>
                      </div>
                    ))}
                  </div>

                  <p className="text-[10px] sm:text-[11px] leading-snug text-slate-400">
                    Pronto! Seu atendimento já roda 24 horas por dia com painel em tempo real.
                  </p>
                </div>
              </div>

              <figcaption className="flex items-center justify-between gap-3 border-t border-slate-200/80 dark:border-slate-800 px-3 py-1.5 sm:px-4 sm:py-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900">
                <span className="truncate">
                  <strong className="font-semibold text-slate-900 dark:text-white">
                    Passo {activeStep}:
                  </strong>{' '}
                  {currentStep.caption}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label="Passo anterior"
                    disabled={activeStep <= 1}
                    onClick={() => handleSelectStep(Math.max(1, activeStep - 1))}
                    className="inline-flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#009966] hover:text-[#007a55] dark:hover:text-emerald-300 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Próximo passo"
                    disabled={activeStep >= STEPS.length}
                    onClick={() => handleSelectStep(Math.min(STEPS.length, activeStep + 1))}
                    className="inline-flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#009966] hover:text-[#007a55] dark:hover:text-emerald-300 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>
                </div>
              </figcaption>
            </figure>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-full block h-2.5 bg-gradient-to-b from-[#f8fafc]/90 dark:from-slate-950/90 to-transparent lg:hidden"
            />
          </div>
        </div>

        {/* Exact #api-oficial Subsection */}
        <div
          id="api-oficial"
          className="mt-16 scroll-mt-[84px] border-t border-slate-200 dark:border-slate-800 pt-12 md:mt-20"
        >
          <p className="text-sm font-semibold uppercase tracking-wide text-[#007a55] dark:text-emerald-400">
            API oficial
          </p>
          <h3 className="mt-2 max-w-3xl text-[clamp(1.5rem,3vw,2.1rem)] font-bold leading-[1.15] tracking-[-0.02em] text-[#0f172a] dark:text-white">
            Conecte pelo QR Code{' '}
            <span className="text-[#007a55] dark:text-emerald-400">ou pela API oficial do WhatsApp</span>
          </h3>
          <p className="mt-4 max-w-3xl text-base leading-relaxed text-slate-600 dark:text-slate-300 md:text-lg">
            Além do QR Code, você pode conectar um número pela API oficial do WhatsApp, com a conta
            da sua empresa na Meta. Você escolhe na hora de conectar, no mesmo painel.
          </p>

          <div className="mt-8 grid gap-5 md:grid-cols-2">
            {/* Card 1: QR Code */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs sm:p-6">
              <h4 className="text-lg font-bold text-[#0f172a] dark:text-white">QR Code</h4>
              <p className="text-sm text-slate-600 dark:text-slate-400">O número que você já usa</p>
              <ul className="mt-4 space-y-2.5">
                <li className="flex items-start gap-2.5 text-[0.95rem] leading-snug text-[#0f172a] dark:text-slate-200">
                  <Check className="w-4 h-4 mt-[3px] shrink-0 text-[#007a55] dark:text-emerald-400" strokeWidth={2.6} />
                  <span>Conecta em segundos, com o QR Code ou um código no celular</span>
                </li>
                <li className="flex items-start gap-2.5 text-[0.95rem] leading-snug text-[#0f172a] dark:text-slate-200">
                  <Check className="w-4 h-4 mt-[3px] shrink-0 text-[#007a55] dark:text-emerald-400" strokeWidth={2.6} />
                  <span>Funciona também em grupos</span>
                </li>
                <li className="flex items-start gap-2.5 text-[0.95rem] leading-snug text-[#0f172a] dark:text-slate-200">
                  <Check className="w-4 h-4 mt-[3px] shrink-0 text-[#007a55] dark:text-emerald-400" strokeWidth={2.6} />
                  <span>Sem custo por mensagem</span>
                </li>
              </ul>
            </div>

            {/* Card 2: API oficial do WhatsApp */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs sm:p-6">
              <h4 className="text-lg font-bold text-[#0f172a] dark:text-white">API oficial do WhatsApp</h4>
              <p className="text-sm text-slate-600 dark:text-slate-400">Pela conta da sua empresa na Meta</p>

              <div className="mt-3 inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-[0.8rem] leading-snug text-slate-600 dark:text-slate-300 shadow-2xs">
                <ShieldCheck className="w-4 h-4 shrink-0 text-[#007a55] dark:text-emerald-400" strokeWidth={2.4} />
                <span>
                  <span className="font-semibold text-slate-900 dark:text-white">WhatsApp Business Platform</span>
                  <span aria-hidden="true"> · </span>
                  API oficial do WhatsApp
                </span>
              </div>

              <ul className="mt-4 space-y-2.5">
                <li className="flex items-start gap-2.5 text-[0.95rem] leading-snug text-[#0f172a] dark:text-slate-200">
                  <Check className="w-4 h-4 mt-[3px] shrink-0 text-[#007a55] dark:text-emerald-400" strokeWidth={2.6} />
                  <span>Não depende de um celular ligado</span>
                </li>
                <li className="flex items-start gap-2.5 text-[0.95rem] leading-snug text-[#0f172a] dark:text-slate-200">
                  <Check className="w-4 h-4 mt-[3px] shrink-0 text-[#007a55] dark:text-emerald-400" strokeWidth={2.6} />
                  <span>Conecta pelo botão Conectar com a Meta, no painel</span>
                </li>
                <li className="flex items-start gap-2.5 text-[0.95rem] leading-snug text-[#0f172a] dark:text-slate-200">
                  <Check className="w-4 h-4 mt-[3px] shrink-0 text-[#007a55] dark:text-emerald-400" strokeWidth={2.6} />
                  <span>A Meta cobra as mensagens direto da sua empresa</span>
                </li>
              </ul>

              <p className="mt-4 text-[0.8rem] leading-snug text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-700 dark:text-slate-200">Bom saber:</span> Use um número que
                não esteja ativo no aplicativo do WhatsApp. Não há grupos, as respostas saem em
                texto e, depois de 24 horas sem mensagem do cliente, só vão modelos aprovados pela
                Meta.
              </p>
            </div>
          </div>
        </div>

        {/* Exact Bottom Pill CTAs */}
        <div className="mt-12 flex flex-col gap-3.5 sm:flex-row sm:flex-wrap sm:items-center">
          <button
            type="button"
            data-track-id="cta-steps-comecar-gratis"
            data-track-cta="Começar Grátis e Configurar"
            onClick={onStartNow}
            className="inline-flex items-center justify-center gap-2.5 text-center rounded-full bg-[#009966] hover:bg-[#007a55] px-7 py-4 font-semibold text-white shadow-[0_8px_24px_rgba(0,153,102,0.26)] transition-colors duration-200 cursor-pointer"
          >
            Começar Grátis e Configurar
          </button>
          <button
            type="button"
            data-track-id="cta-steps-assinar"
            data-track-cta="Assinar"
            onClick={onGoToPricing}
            className="inline-flex items-center justify-center gap-2.5 text-center rounded-full border-2 border-slate-900/15 dark:border-slate-700 px-7 py-[0.875rem] font-semibold text-[#0f172a] dark:text-slate-100 transition-colors duration-200 hover:border-[#009966] hover:text-[#007a55] dark:hover:text-emerald-300 cursor-pointer"
          >
            Assinar
          </button>
        </div>
      </div>
    </section>
  );
}
