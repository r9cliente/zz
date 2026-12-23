import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  QrCode,
  Smartphone,
  Sparkles,
  Wifi,
  X,
} from 'lucide-react';
import {
  PAIRING_GUIDE_STEPS,
  clampPairingGuideStepIndex,
  type PairingGuideMethod,
} from '../../shared/whatsappPairingGuide';
import { GreenMascot, OrangeMascot } from './BrandMascots';

interface WhatsAppPairingGuideModalProps {
  open: boolean;
  isFirstAccess?: boolean;
  onClose: () => void;
  onStartPairing: (method: PairingGuideMethod) => void;
}

export function WhatsAppPairingGuideModal({
  open,
  isFirstAccess = false,
  onClose,
  onStartPairing,
}: WhatsAppPairingGuideModalProps) {
  const reducedMotion = useReducedMotion();
  const [stepIndex, setStepIndex] = useState(0);
  const [preferredMethod, setPreferredMethod] = useState<PairingGuideMethod>('code');

  useEffect(() => {
    if (open) {
      setStepIndex(0);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const step = PAIRING_GUIDE_STEPS[clampPairingGuideStepIndex(stepIndex)];
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === PAIRING_GUIDE_STEPS.length - 1;

  const mascotTransition = reducedMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 260, damping: 20 };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pairing-guide-title"
          data-testid="whatsapp-pairing-guide-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/65"
          onClick={onClose}
        >
          <motion.div
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: reducedMotion ? 0 : 0.2 }}
            className="w-full max-w-lg max-h-[92dvh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-4 sm:px-6 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <h2
                    id="pairing-guide-title"
                    className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100"
                  >
                    Guia animado de conexão WhatsApp
                  </h2>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {isFirstAccess
                    ? 'Bem-vindo! Veja em 4 passos rápidos como conectar sua linha.'
                    : 'Reveja o passo a passo com Verdinho e Laranjinha.'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar guia de pareamento"
                data-testid="pairing-guide-close"
                onClick={onClose}
                className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Animated Mascot Stage */}
            <div className="p-4 sm:p-6 space-y-4">
              <div className="relative overflow-hidden rounded-2xl border border-emerald-200/70 dark:border-emerald-900/60 bg-gradient-to-br from-emerald-50 via-teal-50/60 to-amber-50/60 dark:from-emerald-950/50 dark:via-slate-900 dark:to-amber-950/30 p-4 sm:p-5">
                <div className="flex items-end justify-center gap-5 sm:gap-8 min-h-[108px]">
                  {/* Verdinho */}
                  <motion.div
                    data-testid="guide-mascot-verdinho"
                    animate={
                      reducedMotion
                        ? {}
                        : step.id === 'done'
                          ? { y: [0, -14, 0, -8, 0], rotate: [0, -4, 4, 0] }
                          : step.id === 'prepare' || step.id === 'link'
                            ? { y: [0, -8, 0] }
                            : { y: [0, -3, 0] }
                    }
                    transition={
                      reducedMotion
                        ? { duration: 0 }
                        : {
                            repeat: Infinity,
                            duration: step.id === 'done' ? 1.5 : 2.1,
                            ease: 'easeInOut',
                          }
                    }
                    className="flex flex-col items-center gap-1"
                  >
                    <GreenMascot
                      size={60}
                      status={step.greenStatus}
                      locomotion={step.greenLocomotion}
                      interactive={false}
                    />
                    <span className="text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                      Verdinho
                    </span>
                  </motion.div>

                  {/* Center visual cue synced with the current step */}
                  <motion.div
                    key={`${step.id}-${preferredMethod}`}
                    initial={reducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.85, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={mascotTransition}
                    className="mb-3 flex flex-col items-center justify-center rounded-xl bg-white/90 dark:bg-slate-950/90 border border-slate-200/80 dark:border-slate-700 shadow-sm px-3.5 py-2.5 min-w-[104px]"
                  >
                    {step.id === 'prepare' && (
                      <>
                        <motion.div
                          animate={reducedMotion ? {} : { rotate: [-6, 6, -6] }}
                          transition={{ repeat: Infinity, duration: 2.2, ease: 'easeInOut' }}
                        >
                          <Smartphone className="w-8 h-8 text-emerald-700 dark:text-emerald-400" />
                        </motion.div>
                        <span className="mt-1 text-[10px] font-mono font-semibold text-slate-600 dark:text-slate-300">
                          WhatsApp aberto
                        </span>
                      </>
                    )}

                    {step.id === 'method' && (
                      <>
                        {preferredMethod === 'qr' ? (
                          <QrCode className="w-8 h-8 text-emerald-700 dark:text-emerald-400" />
                        ) : (
                          <KeyRound className="w-8 h-8 text-amber-600 dark:text-amber-400" />
                        )}
                        <span className="mt-1 text-[10px] font-mono font-semibold text-slate-700 dark:text-slate-200">
                          {preferredMethod === 'qr' ? 'QR Code' : '8 dígitos'}
                        </span>
                      </>
                    )}

                    {step.id === 'link' && (
                      <>
                        <div className="relative flex items-center justify-center">
                          {preferredMethod === 'qr' ? (
                            <QrCode className="w-8 h-8 text-emerald-700 dark:text-emerald-400" />
                          ) : (
                            <span className="px-2 py-1 rounded bg-emerald-50 dark:bg-emerald-950 text-xs font-mono font-bold tracking-widest text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                              A1B2-C3D4
                            </span>
                          )}
                          {!reducedMotion && (
                            <motion.span
                              aria-hidden="true"
                              className="absolute inset-0 rounded-lg border-2 border-emerald-500/60"
                              animate={{ scale: [1, 1.18, 1], opacity: [0.7, 0, 0.7] }}
                              transition={{ repeat: Infinity, duration: 1.8, ease: 'easeInOut' }}
                            />
                          )}
                        </div>
                        <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                          <Wifi className="w-3 h-3" />
                          Sincronizando...
                        </span>
                      </>
                    )}

                    {step.id === 'done' && (
                      <>
                        <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
                        <span className="mt-1 text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                          Pronto!
                        </span>
                      </>
                    )}
                  </motion.div>

                  {/* Laranjinha */}
                  <motion.div
                    data-testid="guide-mascot-laranjinha"
                    animate={
                      reducedMotion
                        ? {}
                        : step.id === 'done'
                          ? { y: [0, -14, 0, -8, 0], rotate: [0, 4, -4, 0] }
                          : step.id === 'method'
                            ? { y: [0, -9, 0] }
                            : { y: [0, -4, 0] }
                    }
                    transition={
                      reducedMotion
                        ? { duration: 0 }
                        : {
                            repeat: Infinity,
                            duration: step.id === 'done' ? 1.5 : 2.3,
                            delay: 0.2,
                            ease: 'easeInOut',
                          }
                    }
                    className="flex flex-col items-center gap-1"
                  >
                    <OrangeMascot
                      size={60}
                      status={step.orangeStatus}
                      locomotion={step.orangeLocomotion}
                      interactive={false}
                    />
                    <span className="text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                      Laranjinha
                    </span>
                  </motion.div>
                </div>

                {/* Speech Bubble */}
                <AnimatePresence mode="wait">
                  <motion.div
                    key={step.id}
                    initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                    transition={{ duration: reducedMotion ? 0 : 0.16 }}
                    className="mt-4 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200/80 dark:border-slate-700 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200 shadow-2xs"
                  >
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      {step.speechSpeaker}:
                    </span>{' '}
                    “{step.speechText}”
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Step Copy & Optional Method Picker */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {step.title}
                  </h3>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                    {stepIndex + 1}/{PAIRING_GUIDE_STEPS.length}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {step.subtitle}
                </p>

                {step.id === 'method' && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      data-testid="pairing-guide-method-code"
                      aria-pressed={preferredMethod === 'code'}
                      onClick={() => setPreferredMethod('code')}
                      className={`p-3 min-h-[60px] rounded-xl border text-left transition-colors cursor-pointer ${
                        preferredMethod === 'code'
                          ? 'border-emerald-600 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        <KeyRound className="w-4 h-4 shrink-0" />
                        <span>Código 8 dígitos</span>
                      </div>
                      <p className="mt-1 text-[11px] opacity-80">Ideal no mesmo celular</p>
                    </button>

                    <button
                      type="button"
                      data-testid="pairing-guide-method-qr"
                      aria-pressed={preferredMethod === 'qr'}
                      onClick={() => setPreferredMethod('qr')}
                      className={`p-3 min-h-[60px] rounded-xl border text-left transition-colors cursor-pointer ${
                        preferredMethod === 'qr'
                          ? 'border-emerald-600 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        <QrCode className="w-4 h-4 shrink-0" />
                        <span>QR Code</span>
                      </div>
                      <p className="mt-1 text-[11px] opacity-80">Usando PC + celular</p>
                    </button>
                  </div>
                )}

                <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 rounded-lg px-3 py-2">
                  {step.actionHint}
                </p>
              </div>

              {/* Progress Dots */}
              <div className="flex items-center justify-center gap-2" aria-label="Progresso do guia">
                {PAIRING_GUIDE_STEPS.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={`Ir para o passo ${idx + 1}: ${item.title}`}
                    aria-current={idx === stepIndex ? 'step' : undefined}
                    onClick={() => setStepIndex(idx)}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      idx === stepIndex
                        ? 'w-7 bg-emerald-600 dark:bg-emerald-500'
                        : 'w-2 bg-slate-300 dark:bg-slate-700 hover:bg-slate-400'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="px-4 sm:px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              {isFirstStep ? (
                <button
                  type="button"
                  onClick={() => onStartPairing(preferredMethod)}
                  className="px-3 min-h-[40px] text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  Pular guia
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="pairing-guide-prev"
                  onClick={() => setStepIndex((prev) => clampPairingGuideStepIndex(prev - 1))}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[40px] text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Anterior
                </button>
              )}

              {isLastStep ? (
                <button
                  type="button"
                  data-testid="pairing-guide-finish"
                  onClick={() => onStartPairing(preferredMethod)}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[42px] text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  Ir para pareamento
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="pairing-guide-next"
                  onClick={() => setStepIndex((prev) => clampPairingGuideStepIndex(prev + 1))}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[42px] text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  Próximo
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
