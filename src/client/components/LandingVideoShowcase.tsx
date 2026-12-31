import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  Pause,
  Play,
  Terminal,
} from 'lucide-react';
import { ZapSaaSProAgentDemoReel } from './ZapSaaSProAgentDemoReel';
import { fetchPublicProductionStatusApi } from '../api';
import {
  createDefaultLandingMediaConfig,
  normalizeLandingMediaConfig,
  type LandingMediaVisibilityConfig,
  type PublicProductionStatus,
} from '../../shared/productionControl';

const DEFAULT_ONLINE_DEMO_MP4 = 'https://www.ozapgpt.com.br/online-demo.mp4';
const DEFAULT_ONLINE_DEMO_POSTER = 'https://www.ozapgpt.com.br/online-demo-poster.jpg';

function useLandingMediaConfig(): LandingMediaVisibilityConfig {
  const [media, setMedia] = useState<LandingMediaVisibilityConfig>(() =>
    createDefaultLandingMediaConfig(),
  );

  useEffect(() => {
    let active = true;
    void fetchPublicProductionStatusApi()
      .then((res) => {
        if (active && res) {
          setMedia(normalizeLandingMediaConfig(res.landingMedia));
        }
      })
      .catch(() => {
        // Keep safe defaults (original video + all sections visible) on transient error
      });

    const onChanged = (evt: Event) => {
      const detail = (evt as CustomEvent<PublicProductionStatus>).detail;
      if (detail && typeof detail === 'object') {
        setMedia(normalizeLandingMediaConfig(detail.landingMedia));
      }
    };
    window.addEventListener('zapsaas:production-status-changed', onChanged);
    return () => {
      active = false;
      window.removeEventListener('zapsaas:production-status-changed', onChanged);
    };
  }, []);

  return media;
}

interface SeamlessLoopVideoProps {
  mp4Src: string;
  webmSrc?: string;
  poster?: string;
  ariaLabel: string;
  aspectClassName?: string;
  videoClassName?: string;
  darkLoader?: boolean;
}

function SeamlessLoopVideo({
  mp4Src,
  webmSrc,
  poster,
  ariaLabel,
  aspectClassName = 'aspect-video',
  videoClassName = 'w-full h-full object-cover',
  darkLoader = false,
}: SeamlessLoopVideoProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const pointerDownAtRef = useRef<number>(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isLoaded, setIsLoaded] = useState(false);
  const [progressPct, setProgressPct] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    const vid = videoRef.current;
    if (!el || !vid) return;

    // Enforce locked-down playback properties directly on the DOM node
    vid.controls = false;
    vid.disablePictureInPicture = true;
    const extendedVid = vid as HTMLVideoElement & {
      disableRemotePlayback?: boolean;
    };
    extendedVid.disableRemotePlayback = true;

    const handleFullscreenGuard = () => {
      if (document.fullscreenElement === vid && typeof document.exitFullscreen === 'function') {
        void document.exitFullscreen().catch(() => {
          // Ignore fullscreen exit rejection
        });
      }
    };
    document.addEventListener('fullscreenchange', handleFullscreenGuard);

    if (typeof IntersectionObserver === 'undefined') {
      return () => {
        document.removeEventListener('fullscreenchange', handleFullscreenGuard);
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry || !videoRef.current) return;
        if (entry.isIntersecting) {
          videoRef.current
            .play()
            .then(() => setIsPlaying(true))
            .catch(() => {
              // Autoplay fallback
            });
        } else {
          videoRef.current.pause();
          setIsPlaying(false);
        }
      },
      { threshold: 0.25 },
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      document.removeEventListener('fullscreenchange', handleFullscreenGuard);
    };
  }, []);

  const togglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      void vid.play();
      setIsPlaying(true);
    } else {
      vid.pause();
      setIsPlaying(false);
    }
  };

  const handleShieldClick = () => {
    // Ignore click immediately following a long-press gesture (handled by mascot guide)
    if (pointerDownAtRef.current > 0 && Date.now() - pointerDownAtRef.current >= 420) {
      pointerDownAtRef.current = 0;
      return;
    }
    pointerDownAtRef.current = 0;
    togglePlay();
  };

  const handleTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid || !vid.duration) return;
    setProgressPct(Math.min(100, (vid.currentTime / vid.duration) * 100));
  };

  return (
    <div
      ref={containerRef}
      data-video-locked="true"
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      className={`relative group overflow-hidden select-none ${
        darkLoader ? 'bg-slate-900' : 'bg-slate-100'
      } ${aspectClassName}`}
    >
      {/* Smooth Loading Shimmer Overlay before video data is ready */}
      {!isLoaded && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-10 flex items-center justify-center transition-opacity duration-500 ${
            darkLoader ? 'bg-slate-900/60' : 'bg-slate-100/75'
          }`}
        >
          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-950/75 text-white text-[11px] font-medium backdrop-blur-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            Sincronizando vídeo...
          </span>
        </div>
      )}

      <video
        ref={videoRef}
        autoPlay
        loop
        muted
        playsInline
        controls={false}
        controlsList="nodownload nofullscreen noremoteplayback"
        disablePictureInPicture
        disableRemotePlayback
        draggable={false}
        tabIndex={-1}
        preload="metadata"
        poster={poster}
        aria-label={ariaLabel}
        onContextMenu={(e) => e.preventDefault()}
        onDragStart={(e) => e.preventDefault()}
        onLoadedData={() => setIsLoaded(true)}
        onCanPlay={() => setIsLoaded(true)}
        onTimeUpdate={handleTimeUpdate}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        className={`${videoClassName} pointer-events-none select-none transition-opacity duration-500 ${
          isLoaded ? 'opacity-100' : 'opacity-90'
        }`}
      >
        {webmSrc && <source src={webmSrc} type="video/webm" />}
        <source src={mp4Src} type="video/mp4" />
      </video>

      {/* Transparent protective shield: blocks native video menus, drag-save, PiP & fullscreen expand */}
      <div
        data-video-shield="true"
        role="presentation"
        draggable={false}
        onPointerDown={(e) => {
          if (e.button === 0 || e.pointerType === 'touch') {
            pointerDownAtRef.current = Date.now();
          }
        }}
        onClick={handleShieldClick}
        onDoubleClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onContextMenu={(e) => {
          // Block browser native menu while letting event bubble to MascotCursorGuide
          e.preventDefault();
        }}
        onDragStart={(e) => e.preventDefault()}
        className="absolute inset-0 z-10 cursor-pointer select-none"
      />

      {/* Bottom Synchronized Playback Progress Line */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 inset-x-0 z-20 h-[3px] bg-slate-950/15 overflow-hidden"
      >
        <div
          className="h-full bg-emerald-500 transition-[width] duration-150 ease-linear"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Minimal Locked Control: Play/Pause only (no fullscreen, no download, no PiP, no speed menu) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 p-2.5 flex items-center justify-start opacity-0 group-hover:opacity-100 transition-opacity bg-gradient-to-t from-slate-950/45 to-transparent">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            togglePlay();
          }}
          aria-label={isPlaying ? 'Pausar vídeo' : 'Reproduzir vídeo'}
          className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-950/75 text-white text-[11px] font-medium hover:bg-slate-950 cursor-pointer"
        >
          {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          {isPlaying ? 'Pausar' : 'Reproduzir'}
        </button>
      </div>
    </div>
  );
}

interface MainDemoProps {
  onStartNow: () => void;
}

/**
 * Section 1 (#video-section):
 * Matches ozapgpt.com.br's flagship 2-video section right below the Hero:
 * - Left (~74% width): macOS window frame playing online-demo.mp4 ("Criação do Agente no Painel")
 * - Right (~26% width): Authentic hardware-button dark smartphone bezel playing example-twin.mp4 ("Atendimento em Tempo Real")
 */
export function LandingMainDemoVideos({ onStartNow }: MainDemoProps) {
  const media = useLandingMediaConfig();
  const showMain = media.mainDemoMode !== 'hidden';
  const showPhone = media.showTwinPhoneVideo;

  if (!showMain && !showPhone) {
    return null;
  }

  const mainMp4Src = media.mainDemoCustomMp4Url || DEFAULT_ONLINE_DEMO_MP4;
  const mainPosterSrc = media.mainDemoCustomMp4Url
    ? media.mainDemoCustomPosterUrl || undefined
    : media.mainDemoCustomPosterUrl || DEFAULT_ONLINE_DEMO_POSTER;
  const bothVisible = showMain && showPhone;

  return (
    <section
      id="video-section"
      className="scroll-mt-16 bg-gradient-to-b from-slate-50/70 via-white to-white dark:from-slate-900/70 dark:via-slate-950 dark:to-slate-950 py-16 lg:py-24"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            {media.mainDemoMode === 'reel' && !showPhone
              ? 'Demonstração interativa do painel'
              : 'Demonstração real em vídeo'}
          </span>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white">
            Veja em Ação
          </h2>
          <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            Assista como você configura seu assistente em segundos no painel e como ele conversa
            naturalmente com os clientes no WhatsApp.
          </p>
        </div>

        {/* Exact Asymmetric Proportion from ozapgpt.com.br when both are visible */}
        <div
          className={
            bothVisible
              ? 'grid grid-cols-1 lg:grid-cols-[2.89fr_1fr] gap-8 lg:gap-10 items-start'
              : showMain
                ? 'max-w-4xl mx-auto'
                : 'flex justify-center'
          }
        >
          {/* Desktop Panel Video or Native Demo Reel (16:9 macOS Frame) */}
          {showMain && (
            <div className="space-y-3 w-full">
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xl shadow-slate-900/5 overflow-hidden">
                <div className="h-9 px-4 bg-slate-50/90 dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#ff5f56]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#ffbd2e]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#27c93f]" />
                  </div>
                  <span className="text-[11px] font-mono text-slate-400 truncate whitespace-nowrap">
                    app.zapsaaspro.com.br<span className="hidden sm:inline"> · Criação do Agente</span>
                  </span>
                  <span className="w-6 sm:w-8 shrink-0" aria-hidden="true" />
                </div>

                {media.mainDemoMode === 'reel' ? (
                  <ZapSaaSProAgentDemoReel />
                ) : (
                  <SeamlessLoopVideo
                    key={mainMp4Src}
                    mp4Src={mainMp4Src}
                    poster={mainPosterSrc}
                    ariaLabel="Demonstração em vídeo da criação do agente de atendimento no painel"
                    aspectClassName="aspect-video"
                    videoClassName="w-full h-full object-cover"
                  />
                )}
              </div>
              <div className="text-center space-y-1.5">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Criação do Agente no Painel</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Defina o papel, conecte as fontes da empresa e ative em menos de 2 minutos
                </p>
                <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
                  <a
                    href="/agente?mode=simple"
                    data-testid="landing-open-simple-mode-link"
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition shadow-xs"
                  >
                    <span>
                      {media.mainDemoMode === 'reel'
                        ? 'Abrir Modo Simples (igual à demo)'
                        : 'Abrir Modo Simples (igual ao vídeo)'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href="/agente"
                    data-testid="landing-open-agent-creator-link"
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs font-semibold transition"
                  >
                    <span>Abrir Estúdio Completo</span>
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* Smartphone WhatsApp Video (9:16 Realistic Hardware Phone Frame matching ozapgpt.com.br) */}
          {showPhone && (
            <div
              className={`space-y-3 max-w-[270px] sm:max-w-[285px] mx-auto w-full ${
                bothVisible ? 'lg:max-w-none' : 'lg:max-w-[300px]'
              }`}
            >
              <div className="relative rounded-[42px] p-[9px] bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 shadow-[0_24px_50px_-14px_rgba(15,23,42,0.38),0_0_0_1px_rgba(255,255,255,0.08)_inset]">
                {/* Side hardware buttons matching ozapgpt.com.br */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-[2.5px] top-20 h-6 w-[2.5px] rounded-l bg-slate-700"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-[2.5px] top-30 h-10 w-[2.5px] rounded-l bg-slate-700"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-[2.5px] top-43 h-10 w-[2.5px] rounded-l bg-slate-700"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-[2.5px] top-32 h-14 w-[2.5px] rounded-r bg-slate-700"
                />

                <div className="relative overflow-hidden rounded-[33px] bg-slate-950 ring-1 ring-white/10">
                  <SeamlessLoopVideo
                    mp4Src="https://www.ozapgpt.com.br/images/example-twin.mp4"
                    poster="https://www.ozapgpt.com.br/motion/example-twin-poster.jpg"
                    ariaLabel="Demonstração do atendimento automático no WhatsApp em tempo real"
                    aspectClassName="aspect-[9/16]"
                    videoClassName="w-full h-full object-cover"
                    darkLoader
                  />
                </div>
              </div>
              <div className="text-center space-y-0.5">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Atendimento em Tempo Real</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Respostas humanizadas no WhatsApp 24 horas por dia
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-center pt-2">
          <button
            type="button"
            data-mascot-cta="comecar-agora"
            data-mascot-cta-priority="2"
            onClick={onStartNow}
            className="inline-flex items-center gap-2 px-7 py-3.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm transition-all whitespace-nowrap cursor-pointer"
          >
            Começar Agora
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>
  );
}

interface McpVideoSectionProps {
  onStartNow: () => void;
  onOpenWorkspace: () => void;
}

const MCP_SAMPLE_PROMPTS = [
  'Responda todos os clientes não lidos com base no catálogo da empresa',
  'Quem pediu orçamento hoje e ainda está com PIX pendente?',
  'Envie confirmação das reuniões e consultas agendadas para amanhã',
];

/**
 * Section 2 (#mcp):
 * Matches ozapgpt.com.br's dark rounded-3xl split panel showcasing mcp-loop.webm / mcp-loop.mp4
 */
export function LandingMcpVideoSection({ onStartNow, onOpenWorkspace }: McpVideoSectionProps) {
  const media = useLandingMediaConfig();
  const [selectedPromptIdx, setSelectedPromptIdx] = useState(0);

  if (!media.showMcpVideoSection) {
    return null;
  }

  return (
    <section id="mcp" className="scroll-mt-16 bg-white dark:bg-slate-950 py-12 lg:py-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#0d1526] dark:bg-slate-900 dark:border dark:border-slate-800 text-white rounded-3xl p-6 sm:p-10 lg:p-14 shadow-xl">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-5 space-y-5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-xs font-semibold text-emerald-300">
                <Terminal className="w-3.5 h-3.5" />
                NOVO · Integração MCP
              </span>

              <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-white leading-tight [text-wrap:balance]">
                Use o seu WhatsApp de dentro do{' '}
                <span className="text-emerald-400">Claude</span>
              </h2>

              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                Conecte sua operação via MCP (Model Context Protocol). Peça em linguagem natural
                para o Claude listar conversas não lidas, responder clientes, agendar horários ou
                disparar follow-ups.
              </p>

              {/* Interactive Prompt Examples */}
              <div className="space-y-2 pt-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Exemplos de comandos diretos:
                </p>
                <div className="space-y-1.5">
                  {MCP_SAMPLE_PROMPTS.map((promptText, idx) => (
                    <button
                      key={promptText}
                      type="button"
                      onClick={() => setSelectedPromptIdx(idx)}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs transition-colors flex items-center gap-2 cursor-pointer ${
                        selectedPromptIdx === idx
                          ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-medium'
                          : 'bg-white/5 border border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <span className="text-emerald-400 font-mono">&gt;</span>
                      <span className="truncate">&quot;{promptText}&quot;</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onStartNow}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  Testar Agora
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onOpenWorkspace}
                  className="px-5 py-3 text-sm font-semibold text-white bg-white/10 hover:bg-white/15 border border-white/15 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  Abrir Copiloto no Painel
                </button>
              </div>
            </div>

            {/* Right MCP Loop Video */}
            <div className="lg:col-span-7">
              <div className="rounded-2xl overflow-hidden border border-white/15 bg-slate-950 shadow-2xl">
                <SeamlessLoopVideo
                  webmSrc="https://www.ozapgpt.com.br/mcp-loop.webm"
                  mp4Src="https://www.ozapgpt.com.br/mcp-loop.mp4"
                  poster="https://www.ozapgpt.com.br/mcp-loop-poster.jpg"
                  ariaLabel="Vídeo demonstrando integração do WhatsApp dentro do Claude via MCP"
                  aspectClassName="aspect-video"
                  videoClassName="w-full h-full object-cover"
                  darkLoader
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

interface CalendarVideoSectionProps {
  onStartNow: () => void;
}

/**
 * Section 3 (#google-calendar-demo):
 * Matches ozapgpt.com.br's 2-column Google Calendar showcase with sticky vertical phone video (calendar.mp4)
 */
export function LandingCalendarVideoSection({ onStartNow }: CalendarVideoSectionProps) {
  const media = useLandingMediaConfig();

  if (!media.showCalendarVideoSection) {
    return null;
  }

  return (
    <section
      id="google-calendar-demo"
      className="scroll-mt-16 bg-gradient-to-b from-white via-emerald-50/25 to-white dark:from-slate-950 dark:via-emerald-950/15 dark:to-slate-950 py-16 lg:py-24"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
            <Calendar className="w-4 h-4" />
            Integração Nativa com Google Calendar
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
            Agende Reuniões e Consultas Automaticamente pelo WhatsApp
          </h2>
          <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            Seu assistente consulta sua disponibilidade em tempo real e marca horários na sua
            agenda enquanto conversa com o cliente.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Sticky Portrait Video (calendar.mp4) */}
          <div className="lg:col-span-5 flex justify-center">
            <div className="w-full max-w-[295px] rounded-[24px] overflow-hidden border border-slate-200/90 dark:border-slate-800 shadow-2xl bg-slate-950">
              <SeamlessLoopVideo
                mp4Src="https://www.ozapgpt.com.br/images/calendar.mp4"
                poster="https://www.ozapgpt.com.br/motion/calendar-poster.jpg"
                ariaLabel="Demonstração de agendamento automático no Google Calendar pelo WhatsApp"
                aspectClassName="aspect-[9/16]"
                videoClassName="w-full h-full object-cover"
                darkLoader
              />
            </div>
          </div>

          {/* Right 1-2-3 Steps & Checklist */}
          <div className="lg:col-span-7 space-y-8">
            <div className="space-y-6">
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white">Como Funciona</h3>

              <div className="space-y-5">
                {[
                  {
                    step: '1',
                    title: 'Conecte sua agenda em 1 clique',
                    desc: 'Vincule o Google Calendar da sua clínica, escritório ou equipe comercial direto no painel.',
                  },
                  {
                    step: '2',
                    title: 'O cliente pede um horário no WhatsApp',
                    desc: 'A IA verifica apenas os horários livres, sugere opções e confirma os dados do cliente na conversa.',
                  },
                  {
                    step: '3',
                    title: 'Agendamento criado e confirmado',
                    desc: 'O compromisso entra na sua agenda com lembrete automático para reduzir faltas.',
                  },
                ].map((item) => (
                  <div key={item.step} className="flex items-start gap-4">
                    <span className="w-8 h-8 rounded-full bg-emerald-600 text-white text-sm font-bold flex items-center justify-center shrink-0 font-mono">
                      {item.step}
                    </span>
                    <div className="space-y-1">
                      <h4 className="text-base font-bold text-slate-900 dark:text-slate-100">{item.title}</h4>
                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-3">
              {[
                'Consulta disponibilidade real antes de oferecer horários',
                'Agenda, reagenda e cancela compromissos automaticamente',
                'Envia lembretes de confirmação no WhatsApp do cliente',
              ].map((benefit) => (
                <div key={benefit} className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>{benefit}</span>
                </div>
              ))}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={onStartNow}
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm transition-colors whitespace-nowrap cursor-pointer"
              >
                Experimentar Agendamento Inteligente
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
