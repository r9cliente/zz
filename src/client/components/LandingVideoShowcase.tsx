import { useRef, useState } from 'react';
import { ArrowRight, Check, Pause, Play } from 'lucide-react';

interface SeamlessVideoProps {
  mp4Src: string;
  webmSrc?: string;
  poster: string;
  title: string;
  aspectClass: string;
  objectFitClass?: string;
}

function SeamlessLoopVideo({
  mp4Src,
  webmSrc,
  poster,
  title,
  aspectClass,
  objectFitClass = 'object-cover',
}: SeamlessVideoProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  const togglePlayback = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play();
      setIsPaused(false);
    } else {
      el.pause();
      setIsPaused(true);
    }
  };

  if (hasError) {
    return (
      <div
        className={`w-full ${aspectClass} bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center gap-2`}
      >
        <Play className="w-8 h-8 text-emerald-400" />
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-xs text-slate-400">
          Prévia em vídeo indisponível nesta rede.
        </p>
      </div>
    );
  }

  return (
    <div className="relative group w-full h-full bg-slate-950">
      <video
        ref={videoRef}
        className={`w-full ${aspectClass} ${objectFitClass} bg-slate-950 block`}
        poster={poster}
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        aria-label={title}
        onError={() => setHasError(true)}
      >
        {webmSrc && <source src={webmSrc} type="video/webm" />}
        <source src={mp4Src} type="video/mp4" />
      </video>

      <button
        type="button"
        onClick={togglePlayback}
        aria-label={isPaused ? `Reproduzir vídeo: ${title}` : `Pausar vídeo: ${title}`}
        className="absolute bottom-3 right-3 w-8 h-8 rounded-full bg-slate-950/70 text-white border border-white/20 flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
      >
        {isPaused ? <Play className="w-3.5 h-3.5 ml-0.5" /> : <Pause className="w-3.5 h-3.5" />}
      </button>
    </div>
  );
}

interface MainDemoShowcaseProps {
  onStartNow: () => void;
  onOpenWorkspace?: () => void;
}

export function LandingMainDemoVideos({ onStartNow }: MainDemoShowcaseProps) {
  return (
    <section
      id="video-section"
      className="scroll-mt-16 bg-white py-16 lg:py-24"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="max-w-2xl mx-auto text-center space-y-3">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 [text-wrap:balance]">
            Veja o assistente funcionando na prática
          </h2>
          <p className="text-base text-slate-600 leading-relaxed">
            Crie seu agente em minutos no painel e acompanhe as respostas humanizadas em tempo real
            no WhatsApp do cliente.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-end">
          {/* Desktop Browser Frame (matches ozapgpt.com.br 812x552 ratio) */}
          <div className="lg:col-span-8 space-y-3">
            <div className="rounded-2xl overflow-hidden border border-slate-200/90 shadow-xl shadow-slate-900/8 bg-white">
              <div className="h-9 px-4 bg-white border-b border-slate-200/80 flex items-center justify-between">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#ff5f56]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#ffbd2e]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#27c93f]" />
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  app.zapsaaspro.com.br/agentes
                </span>
                <span className="w-8" aria-hidden="true" />
              </div>
              <SeamlessLoopVideo
                mp4Src="https://www.ozapgpt.com.br/online-demo.mp4"
                poster="https://www.ozapgpt.com.br/online-demo-poster.jpg"
                title="Criação do Agente no Painel"
                aspectClass="aspect-[812/552]"
              />
            </div>
            <p className="text-sm font-semibold text-emerald-700 text-center">
              Criação do Agente no Painel
            </p>
          </div>

          {/* Smartphone Bezel Frame (matches ozapgpt.com.br 262x566 ratio) */}
          <div className="lg:col-span-4 space-y-3 flex flex-col items-center">
            <div className="w-full max-w-[272px] rounded-[2.4rem] p-2.5 bg-slate-950 ring-1 ring-slate-800 shadow-2xl shadow-slate-900/15">
              <div className="rounded-[1.9rem] overflow-hidden bg-slate-950">
                <SeamlessLoopVideo
                  mp4Src="https://www.ozapgpt.com.br/images/example-twin.mp4"
                  poster="https://www.ozapgpt.com.br/motion/example-twin-poster.jpg"
                  title="Atendimento em Tempo Real no WhatsApp"
                  aspectClass="aspect-[262/566]"
                />
              </div>
            </div>
            <p className="text-sm font-semibold text-emerald-700 text-center">
              Atendimento em Tempo Real
            </p>
          </div>
        </div>

        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={onStartNow}
            className="inline-flex items-center gap-2 px-7 py-3.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm transition-colors whitespace-nowrap cursor-pointer"
          >
            Começar Agora
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>
  );
}

export function LandingMcpVideoSection({
  onStartNow,
  onOpenWorkspace,
}: MainDemoShowcaseProps) {
  return (
    <section id="mcp" className="scroll-mt-16 bg-white py-10 lg:py-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#0d1526] text-white rounded-3xl overflow-hidden shadow-2xl shadow-slate-950/15 border border-slate-800/80 grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Full-bleed dark loop video on left, matching ozapgpt.com.br */}
          <div className="lg:col-span-7 bg-slate-950">
            <SeamlessLoopVideo
              webmSrc="https://www.ozapgpt.com.br/mcp-loop.webm"
              mp4Src="https://www.ozapgpt.com.br/mcp-loop.mp4"
              poster="https://www.ozapgpt.com.br/mcp-loop-poster.jpg"
              title="Integração de WhatsApp com Claude e MCP"
              aspectClass="aspect-[653/408] lg:h-full"
            />
          </div>

          <div className="lg:col-span-5 p-8 sm:p-10 lg:p-12 flex flex-col justify-center space-y-5">
            <p className="text-xs font-semibold tracking-wide text-emerald-400">
              MCP · Claude & Cursor
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white leading-tight [text-wrap:balance]">
              Use o seu WhatsApp de dentro do Claude
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              Conecte o ZapSaaSPro ao Claude ou ao Cursor por MCP e peça em linguagem natural: quem
              pediu orçamento hoje, quem ficou sem resposta ou pause a IA para assumir — tudo com a
              sua autorização.
            </p>
            <div className="flex flex-col items-start gap-2.5 pt-1 text-sm font-semibold">
              <button
                type="button"
                onClick={onStartNow}
                className="inline-flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 transition-colors cursor-pointer"
              >
                Ativar MCP no meu tenant
                <ArrowRight className="w-4 h-4" />
              </button>
              {onOpenWorkspace && (
                <button
                  type="button"
                  onClick={onOpenWorkspace}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  Ver tela de integrações no painel
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function LandingCalendarVideoSection({ onStartNow }: MainDemoShowcaseProps) {
  return (
    <section
      id="calendar"
      className="scroll-mt-16 bg-white py-16 lg:py-24"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="max-w-2xl space-y-3">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 [text-wrap:balance]">
            Integração com Google Calendar
          </h2>
          <p className="text-base text-slate-600 leading-relaxed">
            Seu assistente consulta horários livres, agenda consultas ou reuniões direto na agenda e
            dispara lembrete automático no WhatsApp.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left: Clean 1-2-3 flow matching ozapgpt.com.br */}
          <div className="lg:col-span-7 space-y-7">
            <h3 className="text-xl font-bold text-slate-900">
              Como Funciona o Agendamento Inteligente
            </h3>

            <ol className="space-y-5">
              {[
                {
                  num: '1',
                  title: 'Cliente solicita agendamento',
                  desc: 'O cliente conversa naturalmente no WhatsApp e pede para marcar uma consulta ou reunião.',
                },
                {
                  num: '2',
                  title: 'IA consulta e confirma o horário',
                  desc: 'O assistente entende data, profissional e disponibilidade em tempo real sem duplicar horários.',
                },
                {
                  num: '3',
                  title: 'Evento criado no Calendar + lembrete',
                  desc: 'O compromisso entra automaticamente no seu Google Calendar com lembrete anti-falta no WhatsApp.',
                },
              ].map((step) => (
                <li key={step.num} className="flex items-start gap-4">
                  <span className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-700 font-mono text-sm font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {step.num}
                  </span>
                  <div className="space-y-0.5">
                    <h4 className="text-sm sm:text-base font-bold text-slate-900">{step.title}</h4>
                    <p className="text-sm text-slate-600 leading-relaxed">{step.desc}</p>
                  </div>
                </li>
              ))}
            </ol>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-1" />
                <div>
                  <p className="text-sm font-bold text-slate-900">Agendar Reuniões e Consultas</p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Cria eventos automaticamente com data, hora e link.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-1" />
                <div>
                  <p className="text-sm font-bold text-slate-900">Remarcar e Cancelar</p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Atualiza compromissos na agenda por conversa natural.
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-emerald-50/85 border border-emerald-200/70 p-5 space-y-1">
              <p className="text-sm font-bold text-slate-900">Economia de Tempo Garantida</p>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                Automatize 100% dos agendamentos e confirmações sem depender de troca manual de
                mensagens o dia inteiro.
              </p>
            </div>

            <div>
              <button
                type="button"
                onClick={onStartNow}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                Testar agendamento grátis
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Right: True Vertical Portrait 9:16 Calendar Video (matches ozapgpt.com.br 300x533) */}
          <div className="lg:col-span-5 flex justify-center">
            <div className="w-full max-w-[300px] rounded-[1.75rem] overflow-hidden shadow-2xl shadow-slate-900/15 border border-slate-200 bg-slate-950">
              <SeamlessLoopVideo
                mp4Src="https://www.ozapgpt.com.br/images/calendar.mp4"
                poster="https://www.ozapgpt.com.br/motion/calendar-poster.jpg"
                title="Integração com Google Calendar no celular em tempo real"
                aspectClass="aspect-[300/533]"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
