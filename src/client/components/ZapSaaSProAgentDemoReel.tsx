import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Calendar,
  Check,
  CheckCircle2,
  LayoutDashboard,
  MessageSquare,
  MousePointer2,
  Pause,
  Play,
  QrCode,
  Sparkles,
  Wifi,
  Zap,
} from 'lucide-react';

const TOTAL_DURATION_MS = 16000;
const SCENE_DURATION_MS = 4000;
const TICK_MS = 100;

const TYPED_PROMPT =
  'Quero um agente comercial que atende no WhatsApp, agenda horários e envia PIX...';

const SCENE_LABELS = [
  '1. Descreva seu agente',
  '2. Varredura automática IA',
  '3. Teste ao vivo',
  '4. Ativo no WhatsApp',
];

const NICHES = [
  'Atendimento',
  'Vendas',
  'Agenda',
  'Imobiliária',
  'Clínica',
  'Delivery',
];

const SCAN_STEPS = [
  'Lendo site, catálogo e redes sociais',
  'Extraindo preços, horários e FAQ',
  'Configurando tom de voz acolhedor',
  'Conectando Google Calendar e PIX',
];

export function ZapSaaSProAgentDemoReel() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [elapsedMs, setElapsedMs] = useState(800);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isInView, setIsInView] = useState(true);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setIsInView(entry.isIntersecting);
      },
      { threshold: 0.25 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isPlaying || !isInView) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const id = window.setInterval(() => {
      setElapsedMs((prev) => (prev + TICK_MS) % TOTAL_DURATION_MS);
    }, TICK_MS);

    return () => window.clearInterval(id);
  }, [isPlaying, isInView]);

  const activeScene = Math.min(3, Math.floor(elapsedMs / SCENE_DURATION_MS));
  const sceneElapsed = elapsedMs - activeScene * SCENE_DURATION_MS;
  const sceneProgress = Math.min(1, sceneElapsed / SCENE_DURATION_MS);
  const overallProgressPct = Math.min(100, (elapsedMs / TOTAL_DURATION_MS) * 100);

  const typedLength = Math.floor(Math.min(1, sceneElapsed / 2400) * TYPED_PROMPT.length);
  const typedText = activeScene === 0 ? TYPED_PROMPT.slice(0, typedLength) : TYPED_PROMPT;
  const scanCompletedCount = Math.min(
    SCAN_STEPS.length,
    Math.floor(sceneProgress * (SCAN_STEPS.length + 0.65)),
  );

  const togglePlay = () => setIsPlaying((prev) => !prev);
  const jumpToScene = (index: number) => {
    setElapsedMs(index * SCENE_DURATION_MS + 400);
  };

  return (
    <div
      ref={containerRef}
      data-demo-reel="zapsaaspro-agent-creator"
      onClick={togglePlay}
      role="region"
      aria-label="Demonstração interativa da criação de agente IA no painel ZapSaaSPro"
      className="relative group aspect-video w-full overflow-hidden select-none bg-[#070d19] text-white cursor-pointer"
    >
      {/* Subtle Ambient Emerald Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-56 w-96 -translate-x-1/2 rounded-full bg-emerald-500/15 blur-3xl"
      />

      <div className="relative flex h-full w-full">
        {/* Authentic ZapSaaSPro Left Sidebar (hidden on ultra-narrow viewports) */}
        <aside className="hidden sm:flex w-[22%] max-w-[175px] shrink-0 flex-col justify-between border-r border-slate-800/80 bg-[#0b1220] p-2.5 md:p-3.5">
          <div className="space-y-3 md:space-y-4">
            <div className="flex items-center gap-2 px-1">
              <span className="flex h-6 w-6 md:h-7 md:w-7 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400 to-teal-500 shadow-[0_0_16px_rgba(16,185,129,0.4)] shrink-0">
                <Zap className="h-3.5 w-3.5 md:h-4 md:w-4 text-[#05121b] fill-[#05121b]" />
              </span>
              <span className="text-[11px] md:text-xs font-extrabold tracking-tight text-white truncate">
                Zap<span className="text-emerald-400">SaaS</span>Pro
              </span>
            </div>

            <nav aria-hidden="true" className="space-y-1 text-[10px] md:text-[11px] font-medium">
              <div className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-slate-400">
                <LayoutDashboard className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Dashboard</span>
              </div>
              <div
                className={`flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors ${
                  activeScene <= 2
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'text-slate-400'
                }`}
              >
                <Bot className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Agentes IA</span>
              </div>
              <div className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-slate-400">
                <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Conversas</span>
              </div>
              <div className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-slate-400">
                <Calendar className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Agenda</span>
              </div>
              <div
                className={`flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors ${
                  activeScene === 3
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'text-slate-400'
                }`}
              >
                <QrCode className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">WhatsApp</span>
              </div>
            </nav>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0f172a]/90 p-2 text-[9.5px] md:text-[10px]">
            <p className="font-semibold text-slate-200 truncate">Loja Exemplo</p>
            <p className="mt-0.5 flex items-center gap-1 text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Conectado
            </p>
          </div>
        </aside>

        {/* Main Animated Stage */}
        <div className="relative flex-1 overflow-hidden p-2.5 sm:p-5 md:p-6 flex flex-col justify-between">
          {/* Top Stage Header */}
          <div className="flex items-center justify-between gap-2 text-[9.5px] sm:text-[10px] md:text-[11px] shrink-0">
            <div className="flex items-center gap-1.5 sm:hidden">
              <span className="flex h-4 w-4 items-center justify-center rounded-md bg-gradient-to-br from-emerald-400 to-teal-500">
                <Zap className="h-2.5 w-2.5 text-[#05121b] fill-[#05121b]" />
              </span>
              <span className="font-extrabold text-white">
                Zap<span className="text-emerald-400">SaaS</span>Pro
              </span>
            </div>
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 font-semibold text-emerald-300">
              <Sparkles className="h-3 w-3" />
              Modo Simples · ZapSaaSPro
            </span>
            <span className="font-mono text-slate-400 truncate">{SCENE_LABELS[activeScene]}</span>
          </div>

          {/* Scene Stack */}
          <div className="relative flex-1 my-1 sm:my-2 md:my-3 min-h-0">
            {/* SCENE 1: Crie Agentes Inteligentes */}
            <div
              aria-hidden={activeScene !== 0}
              className={`absolute inset-0 flex flex-col items-center justify-center transition-all duration-500 ${
                activeScene === 0
                  ? 'opacity-100 translate-y-0 pointer-events-auto'
                  : 'opacity-0 -translate-y-2 pointer-events-none'
              }`}
            >
              <h3 className="text-center text-sm sm:text-xl md:text-2xl font-extrabold tracking-tight leading-tight">
                Crie{' '}
                <span className="bg-gradient-to-r from-emerald-300 to-teal-400 bg-clip-text text-transparent">
                  Agentes Inteligentes
                </span>
              </h3>
              <p className="hidden sm:block mt-1 text-center text-xs text-slate-400 max-w-md">
                Descreva seu negócio em português e o ZapSaaSPro monta tudo automaticamente.
              </p>

              <div className="relative mt-2 sm:mt-3 md:mt-4 w-full max-w-lg rounded-xl sm:rounded-2xl border border-slate-700/80 bg-[#0f172a]/95 p-2 sm:p-3.5 shadow-[0_14px_38px_rgba(0,0,0,0.42)]">
                <div className="min-h-[28px] sm:min-h-[48px] text-[10px] sm:text-xs text-slate-200 leading-snug sm:leading-relaxed pr-1">
                  {typedText ? (
                    <>
                      <span>{typedText}</span>
                      <span className="inline-block h-3 w-0.5 bg-emerald-400 align-middle ml-0.5 animate-pulse" />
                    </>
                  ) : (
                    <span className="text-slate-500">
                      Como você gostaria de construir seu agente?
                    </span>
                  )}
                </div>

                <div className="mt-1.5 sm:mt-2 flex items-center justify-between gap-2 border-t border-slate-800 pt-1.5 sm:pt-2">
                  <span className="text-[9px] sm:text-[10px] text-slate-400 truncate">
                    WhatsApp & Google Calendar
                  </span>
                  <span
                    className={`relative inline-flex items-center gap-1 rounded-lg px-2 py-0.5 sm:px-2.5 sm:py-1 text-[9.5px] sm:text-[11px] font-bold shrink-0 transition-all ${
                      sceneProgress > 0.72
                        ? 'bg-emerald-400 text-[#05121b] shadow-[0_0_20px_rgba(16,185,129,0.55)] scale-105'
                        : 'bg-emerald-500 text-[#05121b]'
                    }`}
                  >
                    <Sparkles className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                    Gerar com IA
                    {sceneProgress > 0.55 && (
                      <MousePointer2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-white fill-slate-900 absolute -bottom-2 -right-1 drop-shadow-md transition-transform duration-500" />
                    )}
                  </span>
                </div>
              </div>

              <div className="mt-2 sm:mt-3 md:mt-3.5 flex flex-wrap items-center justify-center gap-1 sm:gap-1.5 max-w-lg">
                {NICHES.map((niche, idx) => (
                  <span
                    key={niche}
                    className={`${
                      idx >= 3 ? 'hidden sm:inline-flex' : 'inline-flex'
                    } rounded-md sm:rounded-lg border px-2 py-0.5 sm:px-2.5 sm:py-1 text-[9px] sm:text-[10.5px] font-medium transition-colors ${
                      idx === 1
                        ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                        : 'border-slate-800 bg-[#0f172a] text-slate-300'
                    }`}
                  >
                    {niche}
                  </span>
                ))}
              </div>
            </div>

            {/* SCENE 2: Varredura IA */}
            <div
              aria-hidden={activeScene !== 1}
              className={`absolute inset-0 flex flex-col items-center justify-center transition-all duration-500 ${
                activeScene === 1
                  ? 'opacity-100 translate-y-0 pointer-events-auto'
                  : 'opacity-0 translate-y-2 pointer-events-none'
              }`}
            >
              <div className="w-full max-w-md rounded-xl sm:rounded-2xl border border-slate-700/80 bg-[#0f172a]/95 p-2 sm:p-5 shadow-2xl space-y-1.5 sm:space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                    <span className="flex h-5 w-5 sm:h-7 sm:w-7 items-center justify-center rounded-lg bg-emerald-500/20 border border-emerald-400/40 shrink-0">
                      <Sparkles className="h-2.5 w-2.5 sm:h-3.5 sm:w-3.5 text-emerald-400" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] sm:text-xs font-bold text-white leading-tight truncate">
                        Treinando seu Assistente IA
                      </p>
                      <p className="hidden sm:block text-[10px] text-slate-400">
                        Base de conhecimento personalizada
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-[9.5px] sm:text-xs font-bold text-emerald-400 tabular-nums shrink-0">
                    {Math.min(100, Math.round(sceneProgress * 110))}%
                  </span>
                </div>

                <div className="h-1 sm:h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-[width] duration-150"
                    style={{ width: `${Math.min(100, Math.round(sceneProgress * 110))}%` }}
                  />
                </div>

                <ul className="space-y-1 sm:space-y-2">
                  {SCAN_STEPS.map((label, idx) => {
                    const done = idx < scanCompletedCount;
                    return (
                      <li
                        key={label}
                        className={`${
                          idx === 3 ? 'hidden sm:flex' : 'flex'
                        } items-center gap-1.5 sm:gap-2 rounded-lg border px-2 py-0.5 sm:px-2.5 sm:py-1.5 text-[9px] sm:text-[11px] transition-all duration-300 ${
                          done
                            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-100'
                            : 'border-slate-800/80 bg-[#0b1220] text-slate-500'
                        }`}
                      >
                        <span
                          className={`flex h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 items-center justify-center rounded-full ${
                            done
                              ? 'bg-emerald-500 text-[#05121b]'
                              : 'border border-slate-700 bg-slate-900'
                          }`}
                        >
                          {done && <Check className="h-2 w-2 sm:h-2.5 sm:w-2.5" strokeWidth={3} />}
                        </span>
                        <span className="truncate">{label}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>

            {/* SCENE 3: Teste ao Vivo */}
            <div
              aria-hidden={activeScene !== 2}
              className={`absolute inset-0 flex items-center justify-center transition-all duration-500 ${
                activeScene === 2
                  ? 'opacity-100 scale-100 pointer-events-auto'
                  : 'opacity-0 scale-[0.98] pointer-events-none'
              }`}
            >
              <div className="grid w-full max-w-xl grid-cols-1 sm:grid-cols-[0.88fr_1.12fr] gap-2 sm:gap-3.5 items-stretch">
                <div className="hidden sm:flex flex-col justify-between rounded-2xl border border-slate-700/80 bg-[#0f172a]/95 p-3.5">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-white">Assistente Comercial</span>
                      <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[9.5px] font-semibold text-emerald-300">
                        Pronto
                      </span>
                    </div>
                    <p className="text-[10px] leading-relaxed text-slate-400">
                      Tom consultivo e acolhedor. Responde dúvidas de preço, consulta horários
                      livres e gera link PIX na hora.
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-2 text-[10px] text-emerald-200 flex items-center gap-1.5">
                    <Wifi className="h-3.5 w-3.5 shrink-0" />
                    <span>Simulador integrado ao WhatsApp</span>
                  </div>
                </div>

                <div className="rounded-xl sm:rounded-2xl border border-slate-700/80 bg-[#0c1424] p-2.5 sm:p-3.5 flex flex-col justify-between space-y-1.5 sm:space-y-2">
                  <div className="flex items-center gap-2 border-b border-slate-800 pb-1">
                    <span className="flex h-5 w-5 sm:h-6 sm:w-6 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300 shrink-0">
                      <Bot className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] sm:text-[11px] font-bold text-white truncate">
                        Bia · ZapSaaSPro
                      </p>
                      <p className="text-[8.5px] sm:text-[9px] text-emerald-400">online agora</p>
                    </div>
                  </div>

                  <div className="space-y-1.5 sm:space-y-2 text-[9.5px] sm:text-[11px]">
                    <div className="max-w-[85%] rounded-xl rounded-tl-sm bg-slate-800/90 px-2.5 py-1 sm:px-3 sm:py-1.5 text-slate-100 leading-snug">
                      Olá! Vocês têm horário disponível amanhã às 14h?
                    </div>

                    <div
                      className={`ml-auto max-w-[90%] rounded-xl rounded-tr-sm border border-emerald-500/40 bg-emerald-500/20 px-2.5 py-1 sm:px-3 sm:py-1.5 text-emerald-50 leading-snug transition-all duration-500 ${
                        sceneProgress > 0.25 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
                      }`}
                    >
                      Temos sim! Reservei amanhã às 14h no Google Calendar e enviei seu resumo.
                    </div>

                    <div
                      className={`ml-auto hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-0.5 text-[9.5px] font-semibold text-emerald-300 transition-all duration-500 ${
                        sceneProgress > 0.58 ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
                      }`}
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      Horário confirmado automaticamente
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* SCENE 4: Publicado & Online 24/7 */}
            <div
              aria-hidden={activeScene !== 3}
              className={`absolute inset-0 flex flex-col items-center justify-center text-center transition-all duration-500 ${
                activeScene === 3
                  ? 'opacity-100 scale-100 pointer-events-auto'
                  : 'opacity-0 scale-[0.96] pointer-events-none'
              }`}
            >
              <div className="flex h-9 w-9 sm:h-14 sm:w-14 items-center justify-center rounded-xl sm:rounded-2xl bg-emerald-500/20 border border-emerald-400/50 shadow-[0_0_32px_rgba(16,185,129,0.4)] mb-1.5 sm:mb-3">
                <CheckCircle2 className="h-5 w-5 sm:h-7 sm:w-7 text-emerald-400" />
              </div>
              <p className="text-sm sm:text-xl font-extrabold tracking-tight text-white">
                Agente publicado no <span className="text-emerald-400">ZapSaaSPro</span>!
              </p>
              <p className="hidden sm:block mt-1 text-xs text-slate-400 max-w-sm">
                Seu número já responde clientes automaticamente com IA humanizada.
              </p>

              <div className="mt-2.5 sm:mt-5 grid w-full max-w-md grid-cols-3 gap-1.5 sm:gap-3">
                {[
                  { value: '98%', label: 'Resolução IA' },
                  { value: '42s', label: 'Tempo médio' },
                  { value: '24/7', label: 'Atendimento' },
                ].map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-lg sm:rounded-xl border border-emerald-500/25 bg-[#0f172a]/90 px-1.5 py-1.5 sm:px-3 sm:py-2.5"
                  >
                    <p className="text-xs sm:text-lg font-extrabold text-emerald-400 tabular-nums">
                      {metric.value}
                    </p>
                    <p className="text-[8.5px] sm:text-[10px] text-slate-400 truncate">{metric.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Subtle Scene Selector Dots inside top-ish bottom row (revealed on hover) */}
          <div className="flex items-center justify-between gap-2 pt-0.5 sm:pt-1 text-[9px] sm:text-[10px] text-slate-400 shrink-0">
            <span className="inline-flex items-center gap-1.5 font-mono transition-opacity group-hover:opacity-0">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isPlaying ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                }`}
              />
              {isPlaying ? 'Reproduzindo' : 'Pausado'}
            </span>
            <div className="flex items-center gap-1.5">
              {SCENE_LABELS.map((label, idx) => (
                <button
                  key={label}
                  type="button"
                  aria-label={`Ir para cena ${label}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    jumpToScene(idx);
                  }}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    idx === activeScene
                      ? 'w-5 bg-emerald-400'
                      : idx < activeScene
                        ? 'w-2.5 bg-emerald-400/45 hover:bg-emerald-400/75'
                        : 'w-2.5 bg-slate-700 hover:bg-slate-500'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Synchronized Playback Progress Line */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 inset-x-0 z-20 h-[3px] bg-slate-950/35 overflow-hidden"
      >
        <div
          className="h-full bg-emerald-500 transition-[width] duration-100 ease-linear"
          style={{ width: `${overallProgressPct}%` }}
        />
      </div>

      {/* Minimal Play/Pause Control on Hover */}
      <div className="pointer-events-none absolute left-2.5 bottom-2.5 z-20 opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            togglePlay();
          }}
          aria-label={isPlaying ? 'Pausar demonstração' : 'Reproduzir demonstração'}
          className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-950/85 text-white text-[11px] font-medium hover:bg-slate-950 cursor-pointer border border-white/10"
        >
          {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          {isPlaying ? 'Pausar' : 'Reproduzir'}
        </button>
      </div>
    </div>
  );
}
