import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Globe,
  Layers,
  Mic,
  Pause,
  Play,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  UserCheck,
  Zap,
} from 'lucide-react';

interface SectionActionProps {
  onStartNow: () => void;
}

const SETUP_STEPS = [
  {
    step: 1,
    title: 'Crie sua conta grátis',
    shortDesc: 'Escolha seu segmento e gere seu ambiente em menos de 1 minuto, sem instalar nada.',
    url: 'app.zapsaaspro.com.br/criar-conta',
  },
  {
    step: 2,
    title: 'Informe site e redes da empresa',
    shortDesc: 'A IA lê seu site, redes sociais e catálogo para falar no tom exato da sua equipe.',
    url: 'app.zapsaaspro.com.br/agentes/inteligencia',
  },
  {
    step: 3,
    title: 'Clique em "Conectar WhatsApp"',
    shortDesc: 'Conecte por QR Code Multi-Device ou pelo número comercial da sua empresa.',
    url: 'app.zapsaaspro.com.br/conexoes',
  },
  {
    step: 4,
    title: 'Leia o QR Code no celular',
    shortDesc: 'Abra Aparelhos Conectados no WhatsApp do celular e escaneie em 10 segundos.',
    url: 'app.zapsaaspro.com.br/conexoes/qr-code',
  },
  {
    step: 5,
    title: 'Tudo Conectado!',
    shortDesc: 'Seu assistente responde leads, agenda horários, envia propostas PNG e cobra no PIX.',
    url: 'app.zapsaaspro.com.br/equipe-ia',
  },
];

const STEP_DURATION_MS = 4800;

export function LandingHowToConnectSection({ onStartNow }: SectionActionProps) {
  const [activeStep, setActiveStep] = useState(1);
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (isPaused) return;
    const tickMs = 80;
    const inc = (tickMs / STEP_DURATION_MS) * 100;

    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev + inc >= 100) {
          setActiveStep((curr) => (curr % SETUP_STEPS.length) + 1);
          return 0;
        }
        return prev + inc;
      });
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [isPaused]);

  const handleSelectStep = (stepNumber: number) => {
    setActiveStep(stepNumber);
    setProgress(0);
  };

  const current = SETUP_STEPS.find((s) => s.step === activeStep) ?? SETUP_STEPS[0];

  return (
    <section
      id="how-to-connect"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="scroll-mt-16 bg-slate-50/70 dark:bg-slate-900/50 border-y border-slate-200/80 dark:border-slate-800 py-16 lg:py-24"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="max-w-2xl space-y-3">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
              Configure em 5 passos simples!
            </h2>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Sem fluxogramas complicados nem código. Em poucos minutos seu WhatsApp já responde
              clientes com inteligência artificial.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsPaused((p) => !p)}
            aria-label={isPaused ? 'Retomar avanço automático dos passos' : 'Pausar avanço automático'}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {isPaused ? (
              <>
                <Play className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 fill-emerald-600 dark:fill-emerald-400" />
                <span>Passos pausados</span>
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Sincronia ativa</span>
              </>
            )}
          </button>
        </div>

        {/* Synchronized 5-Step Grid matching ozapgpt.com.br (lg:grid-cols-[0.88fr_1.12fr]) */}
        <div className="grid grid-cols-1 lg:grid-cols-[0.88fr_1.12fr] gap-8 lg:gap-10 items-start">
          {/* Left Column: Connected Timeline with Animated Vertical Connector Lines */}
          <div className="space-y-0">
            {SETUP_STEPS.map((item, idx) => {
              const isSelected = item.step === activeStep;
              const isCompleted = item.step < activeStep;
              const isLast = idx === SETUP_STEPS.length - 1;

              return (
                <div key={item.step} className="flex items-stretch gap-3.5">
                  {/* Number Badge + Vertical Progress Connector */}
                  <div className="flex flex-col items-center shrink-0 pt-3">
                    <button
                      type="button"
                      onClick={() => handleSelectStep(item.step)}
                      aria-label={`Ir para passo ${item.step}: ${item.title}`}
                      className={`w-9 h-9 rounded-full text-xs font-bold flex items-center justify-center font-mono transition-all duration-300 cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-600 text-white ring-4 ring-emerald-500/20 scale-105 shadow-sm'
                          : isCompleted
                            ? 'bg-emerald-600 text-white'
                            : 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-200 dark:hover:bg-emerald-900/80'
                      }`}
                    >
                      {isCompleted ? <Check className="w-4 h-4" /> : item.step}
                    </button>
                    {!isLast && (
                      <div className="w-0.5 flex-1 bg-slate-200 dark:bg-slate-800 my-1.5 overflow-hidden rounded-full min-h-[24px]">
                        <div
                          className="w-full h-full bg-emerald-600 origin-top transition-transform duration-300 ease-linear"
                          style={{
                            transform: `scaleY(${
                              isCompleted ? 1 : isSelected ? Math.min(1, progress / 100) : 0
                            })`,
                          }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Step Content Card */}
                  <div className="flex-1 pb-3">
                    <button
                      type="button"
                      onClick={() => handleSelectStep(item.step)}
                      aria-pressed={isSelected}
                      className={`relative overflow-hidden w-full text-left p-4 rounded-xl border transition-all duration-300 cursor-pointer ${
                        isSelected
                          ? 'bg-white dark:bg-slate-900 border-emerald-600/70 dark:border-emerald-500/70 ring-1 ring-emerald-500/20 shadow-md opacity-100'
                          : 'bg-white/65 dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800 opacity-75 hover:opacity-100 hover:bg-white dark:hover:bg-slate-900'
                      }`}
                    >
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {item.shortDesc}
                      </p>

                      {isSelected && (
                        <span
                          aria-hidden="true"
                          className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-slate-100 dark:bg-slate-800"
                        >
                          <span
                            className="block h-full bg-emerald-500 origin-left transition-transform duration-100 ease-linear"
                            style={{ transform: `scaleX(${Math.min(1, progress / 100)})` }}
                          />
                        </span>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Column: Sticky macOS Window with 5 Rich Visual Screens (#zp-connect-shot) */}
          <div
            id="zp-connect-shot"
            className="lg:sticky lg:top-24 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xl shadow-slate-900/5 dark:shadow-black/40"
          >
            {/* macOS Window Chrome */}
            <div className="h-10 px-4 bg-slate-50/90 dark:bg-slate-950/80 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full bg-[#ff5f56]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#ffbd2e]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#27c93f]" />
              </div>
              <div className="px-3 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                {current.url}
              </div>
              <div className="flex items-center gap-1" aria-hidden="true">
                {SETUP_STEPS.map((s) => (
                  <span
                    key={s.step}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      s.step === activeStep ? 'w-5 bg-emerald-600 dark:bg-emerald-500' : 'w-2 bg-slate-200 dark:bg-slate-700'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Dynamic Visual Screen per Step */}
            <div className="p-6 sm:p-7 min-h-[340px] flex flex-col justify-between gap-6 bg-gradient-to-b from-white to-slate-50/50 dark:from-slate-900 dark:to-slate-950/80">
              {activeStep === 1 && (
                <div className="space-y-5 transition-all duration-500">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        PASSO 1 DE 5 · CONTA GRÁTIS
                      </span>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                        Crie sua conta em menos de 1 minuto
                      </h3>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/80 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                      14 dias grátis
                    </span>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 space-y-3 shadow-2xs">
                    <div className="flex items-center justify-between text-xs pb-2.5 border-b border-slate-100 dark:border-slate-800">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">Segmento pré-configurado</span>
                      <span className="font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
                        10 nichos prontos
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                      {[
                        'E-commerce & Varejo',
                        'Advocacia & Jurídico',
                        'Odontologia & Saúde',
                        'Imobiliárias',
                        'Estética & Beleza',
                        'Energia Solar',
                      ].map((nicheName, i) => (
                        <div
                          key={nicheName}
                          className={`px-2.5 py-2 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 ${
                            i === 0
                              ? 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-400 dark:border-emerald-500/70 text-emerald-900 dark:text-emerald-200 font-semibold'
                              : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span className="truncate">{nicheName}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeStep === 2 && (
                <div className="space-y-5 transition-all duration-500">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        PASSO 2 DE 5 · VARREDURA WEB IA
                      </span>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                        O agente absorve o site e as redes da empresa
                      </h3>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/80 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                      Scanner ativo
                    </span>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 space-y-3 shadow-2xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Site oficial</p>
                        <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 truncate">
                          https://suaempresa.com.br
                        </p>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Instagram & Redes</p>
                        <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 truncate">
                          @suaempresa.oficial
                        </p>
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800/70 space-y-1 text-xs">
                      <p className="font-semibold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        Memória operacional calibrada automaticamente
                      </p>
                      <p className="text-emerald-900/80 dark:text-emerald-300/90 text-[11px]">
                        Serviços, horários, diferenciais, matérias do blog e ranking do Catálogo
                        Business sincronizados no prompt do agente.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {activeStep === 3 && (
                <div className="space-y-5 transition-all duration-500">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        PASSO 3 DE 5 · CONEXÃO MULTI-DEVICE
                      </span>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                        Clique em &quot;Conectar WhatsApp&quot; no painel
                      </h3>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/80 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                      1 clique
                    </span>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
                    <div className="flex items-center gap-3">
                      <span className="w-11 h-11 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                        <Smartphone className="w-5 h-5" />
                      </span>
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">WhatsApp Comercial #01</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Pronto para pareamento QR Code ou código de 8 dígitos
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold shadow-xs">
                      <QrCode className="w-3.5 h-3.5" />
                      Conectar WhatsApp
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>Não precisa deixar o celular ligado</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>Suporta múltiplos números</span>
                    </div>
                  </div>
                </div>
              )}

              {activeStep === 4 && (
                <div className="space-y-5 transition-all duration-500">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        PASSO 4 DE 5 · LEITURA DO QR CODE
                      </span>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                        Escaneie em Aparelhos Conectados no celular
                      </h3>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/80 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                      10 segundos
                    </span>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center shadow-2xs">
                    <div className="sm:col-span-5 flex justify-center">
                      <div className="p-3 rounded-xl border-2 border-emerald-500/60 bg-white relative">
                        <QrCode className="w-24 h-24 text-slate-900" />
                        <span className="absolute inset-x-2 top-1/2 h-0.5 bg-emerald-500 shadow-sm animate-pulse" />
                      </div>
                    </div>
                    <div className="sm:col-span-7 space-y-2 text-xs text-slate-700 dark:text-slate-300">
                      <p className="font-bold text-slate-900 dark:text-white">No seu WhatsApp:</p>
                      <p>1. Toque em Mais opções ou Configurações</p>
                      <p>2. Selecione Aparelhos Conectados</p>
                      <p>3. Toque em Conectar um aparelho e aponte a câmera</p>
                      <p className="text-emerald-700 dark:text-emerald-400 font-semibold pt-1">
                        ✓ Histórico e conversas permanecem intactos
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {activeStep === 5 && (
                <div className="space-y-5 transition-all duration-500">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        PASSO 5 DE 5 · OPERAÇÃO 24H NO AR
                      </span>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                        Tudo conectado! Sua equipe de IA já está atendendo
                      </h3>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                      <span className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400 animate-ping" />
                      Online
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/60 dark:bg-emerald-950/50 p-3.5 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          Agente Principal IA
                        </span>
                        <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">Ativo 24h</span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        Respondendo texto, áudio PTT, enviando cards PNG e agendando no Calendar.
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3.5 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          Follow-up & Cobrança PIX
                        </span>
                        <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">Automático</span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        Move leads no CRM Kanban e confirma pagamentos via webhook instantâneo.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Passo <strong className="text-slate-800 dark:text-slate-200">{current.step}</strong> de 5 · Clique em
                  qualquer etapa ao lado para inspecionar
                </p>
                <button
                  type="button"
                  onClick={onStartNow}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  Começar Agora
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Clean 2-Column Connection Comparison matching ozapgpt.com.br */}
        <div className="pt-10 border-t border-slate-200 dark:border-slate-800 space-y-6">
          <div className="max-w-2xl space-y-2">
            <h3 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
              Conecte pelo QR Code ou WhatsApp Business
            </h3>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
              Escolha o modo ideal para a sua operação no mesmo painel — na nuvem ou no instalador
              local da sua empresa.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
              <div>
                <h4 className="text-base font-bold text-slate-900 dark:text-white">QR Code Multi-Device</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">O número que você já usa, ativo em segundos</p>
              </div>
              <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300 pt-1">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>Conecta em segundos por QR Code ou código de 8 dígitos</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>Recebe e envia áudios PTT, imagens e documentos nativamente</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>Roda na nuvem 24h ou no instalador local com Supabase</span>
                </li>
              </ul>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
              <div>
                <h4 className="text-base font-bold text-slate-900 dark:text-white">
                  WhatsApp Business + Catálogo
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">Ideal para vendas, ranking e cobrança PIX</p>
              </div>
              <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300 pt-1">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>Prioriza os itens mais vendidos do catálogo automaticamente</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>Gera cards PNG de proposta e PIX com baixa instantânea via webhook</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>CRM Kanban e Follow-up automático integrados no mesmo painel</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function LandingControlAndFollowUpSection({ onStartNow }: SectionActionProps) {
  return (
    <section
      id="features"
      className="scroll-mt-16 bg-white dark:bg-slate-950 border-t border-slate-200/80 dark:border-slate-800 py-16 lg:py-24"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
        {/* Top Row: Modo IA e Modo Manual (Clean editorial layout matching ozapgpt.com.br) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          <div className="lg:col-span-5 space-y-5">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
              Modo IA e Modo Manual no seu controle
            </h2>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Operação híbrida simples: a IA atende e faz follow-up 24h, e sua equipe assume
              qualquer conversa com um clique.
            </p>
            <button
              type="button"
              onClick={onStartNow}
              className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors whitespace-nowrap cursor-pointer"
            >
              Experimentar Agora
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div className="flex items-start gap-4">
              <Sparkles className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Atendimento e Follow-up 24h</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  A IA responde usando o contexto do seu site, catálogo e modelos prontos, e retoma
                  leads parados ou PIX pendentes no horário comercial.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4">
              <UserCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Modo Manual com Copiloto</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Pause a IA em uma conversa específica quando quiser assumir pessoalmente, com
                  notas internas, resumo automático do lead e rascunhos sugeridos.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Governança e Transparência</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Veja claramente na linha do tempo o que foi enviado pela IA e o que foi enviado
                  pela sua equipe humana.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Row: Clean Unboxed 4-Column Capabilities Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 pt-12 border-t border-slate-200 dark:border-slate-800">
          {[
            {
              icon: Mic,
              title: 'Áudio PTT, Fotos e Cards PNG',
              desc: 'Transcreve áudios, lê imagens/documentos e envia propostas visuais com a sua marca.',
            },
            {
              icon: Globe,
              title: 'Varredura do Site e Redes',
              desc: 'Lê site, Instagram, blogs e matérias da empresa para alinhar o discurso do assistente.',
            },
            {
              icon: ShoppingBag,
              title: 'Catálogo Business Ranqueado',
              desc: 'Prioriza automaticamente os produtos e serviços campeões de conversão nas ofertas.',
            },
            {
              icon: Layers,
              title: 'CRM Kanban & Webhook PIX',
              desc: 'Funil visual completo com cobranças PIX e baixa financeira instantânea na ficha do lead.',
            },
          ].map((cap) => {
            const Icon = cap.icon;
            return (
              <div key={cap.title} className="space-y-2.5">
                <Icon className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{cap.title}</h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{cap.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const TESTIMONIAL_BUBBLES = [
  {
    name: 'Dra. Patrícia L.',
    role: 'Clínica Odontológica & Estética',
    time: '14:22',
    quote:
      'Em 10 minutos a IA leu nosso site, aprendeu os protocolos da clínica e passou a fazer triagem e agendar avaliações sozinha à noite. Preenchemos 14 horários extras na primeira semana.',
    outcome: '+38% avaliações agendadas fora do horário',
  },
  {
    name: 'Fernanda C.',
    role: 'Diretora de Imobiliária & Lançamentos',
    time: '16:05',
    quote:
      'O assistente qualifica o comprador, envia plantas e fotos automaticamente e já agenda a visita no Google Calendar dos nossos corretores com o resumo pronto.',
    outcome: 'Atendimento 24h com visitas qualificadas',
  },
  {
    name: 'Bruno A.',
    role: 'Fundador de E-commerce & Varejo',
    time: '18:40',
    quote:
      'Conectamos nosso Catálogo do WhatsApp Business e ativamos o follow-up automático. A IA tira dúvidas de entrega, envia o link PIX e recuperou dezenas de pedidos por semana.',
    outcome: '+42% pedidos recuperados no WhatsApp',
  },
];

/**
 * WhatsApp-Bubble Customer Testimonials matching ozapgpt.com.br (#testimonials)
 */
export function LandingTestimonialsSection() {
  return (
    <section
      id="testimonials"
      className="scroll-mt-16 bg-slate-50/70 dark:bg-slate-900/50 border-y border-slate-200/80 dark:border-slate-800 py-16 lg:py-20"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-2.5">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white">
            O que nossos usuários dizem
          </h2>
          <p className="text-base text-slate-600 dark:text-slate-300">
            Empresas reais automatizando atendimento, agendamento e vendas no WhatsApp.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {TESTIMONIAL_BUBBLES.map((item) => (
            <article
              key={item.name}
              className="bg-white dark:bg-slate-900 rounded-2xl rounded-tl-xs border border-slate-200/90 dark:border-slate-800 p-5 shadow-xs flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{item.name}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{item.role}</p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400">
                    {item.time}
                    <CheckCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  </span>
                </div>

                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">&ldquo;{item.quote}&rdquo;</p>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{item.outcome}</span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

interface WhiteLabelBannerProps {
  onStartNow: () => void;
}

export function LandingWhiteLabelStrip({ onStartNow }: WhiteLabelBannerProps) {
  return (
    <section className="bg-white dark:bg-slate-950 py-10 lg:py-14">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#0d1526] dark:bg-slate-900 dark:border dark:border-slate-800 text-white rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-xs font-semibold text-emerald-400 inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              Aplicativo Desktop Windows &amp; Nuvem
            </p>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
              Conecte seu WhatsApp em minutos e deixe seus agentes vendendo 24h
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Crie sua conta, baixe o instalador oficial com ícone na bandeja do Windows e acompanhe
              atendimentos, CRM e vendas em tempo real.
            </p>
          </div>
          <button
            type="button"
            onClick={onStartNow}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Começar Agora
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>
  );
}

const FAQ_ITEMS = [
  {
    q: 'Preciso saber programar ou montar fluxogramas complexos?',
    a: 'Não. Você escolhe seu segmento, informa o site e as redes da sua empresa e o assistente já nasce configurado para conversar de forma natural no WhatsApp.',
  },
  {
    q: 'A IA entende áudios e imagens enviados pelos clientes?',
    a: 'Sim. O assistente transcreve mensagens de voz (PTT), interpreta fotos e documentos enviados no WhatsApp e pode responder em texto, áudio natural ou cards PNG.',
  },
  {
    q: 'Como funciona quando alguém da equipe quer assumir a conversa?',
    a: 'Na aba Conversas IA, qualquer colaborador pausa a IA com um clique, consulta o resumo do lead, usa modelos prontos e conta com o Copiloto IA antes de responder.',
  },
  {
    q: 'O sistema lê o site e as redes sociais da minha empresa?',
    a: 'Sim. Ao criar um novo tenant, você informa site, Instagram, LinkedIn e páginas relacionadas; o scanner extrai a realidade operacional da empresa para treinar o atendimento.',
  },
  {
    q: 'Funciona com Catálogo do WhatsApp Business, Google Calendar e PIX?',
    a: 'Sim. Inclui ranking do catálogo Business, agendamento com Google Calendar, galeria de modelos de mensagens pré-configuradas por segmento e cobranças PIX com confirmação instantânea via webhook.',
  },
  {
    q: 'Posso rodar na nuvem ou instalar no meu próprio computador?',
    a: 'Os dois modelos funcionam juntos: cada tenant começa na hora na web e pode baixar seu instalador local pré-configurado com Supabase.',
  },
];

export function LandingFaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      id="faq"
      className="scroll-mt-16 bg-slate-50/70 dark:bg-slate-900/50 border-t border-slate-200/80 dark:border-slate-800 py-16 lg:py-24"
    >
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="text-center space-y-2.5">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white">
            Perguntas Frequentes
          </h2>
          <p className="text-base text-slate-600 dark:text-slate-300">
            Tire as principais dúvidas antes de criar seu ambiente gratuito.
          </p>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-2xl overflow-hidden">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                >
                  <span className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 transition-transform ${
                      isOpen ? 'rotate-180 text-emerald-600 dark:text-emerald-400' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{item.a}</div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
