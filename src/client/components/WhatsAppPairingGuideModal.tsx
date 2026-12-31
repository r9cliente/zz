import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  KeyRound,
  Loader2,
  Plus,
  QrCode,
  RefreshCw,
  Smartphone,
  Sparkles,
  Wifi,
  X,
} from 'lucide-react';
import type { WhatsAppSession } from '../../shared/consortium';
import {
  PAIRING_GUIDE_STEPS,
  clampPairingGuideStepIndex,
  computePairingGuideLiveStatuses,
  isPairingPhoneValid,
  normalizePairingPhoneDigits,
  type PairingGuideMethod,
  type PairingLiveStepStatus,
} from '../../shared/whatsappPairingGuide';
import { safeCopyToClipboard } from '../utils/clipboard';
import {
  getQrNoticeText,
  type QrDeliveryPhase,
} from '../../shared/qrDeliveryChoreography';
import { GreenMascot, OrangeMascot } from './BrandMascots';
import { QrMascotDeliveryStage } from './QrMascotDeliveryStage';

interface WhatsAppPairingGuideModalProps {
  open: boolean;
  isFirstAccess?: boolean;
  session?: WhatsAppSession | null;
  initialPairingPhone?: string;
  onUpdateSession?: (
    id: string,
    action: 'connect' | 'disconnect' | 'refresh_qr' | 'logout' | 'set_account_type',
    pairingPhone?: string,
    accountType?: 'business' | 'personal',
  ) => Promise<void>;
  onCreateSession?: (payload: { name: string; phone: string }) => Promise<void>;
  onClose: () => void;
  onStartPairing: (method: PairingGuideMethod) => void;
}

const STEP_SHORT_LABELS: ReadonlyArray<string> = ['Preparar', 'Método', 'Vincular', 'Pronto'];

function renderLiveBadge(status: PairingLiveStepStatus) {
  if (status === 'configured') {
    return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />;
  }
  if (status === 'running') {
    return <Loader2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 animate-spin shrink-0" />;
  }
  if (status === 'attention') {
    return <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />;
  }
  return <Circle className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0" />;
}

export function WhatsAppPairingGuideModal({
  open,
  isFirstAccess = false,
  session = null,
  initialPairingPhone = '',
  onUpdateSession,
  onCreateSession,
  onClose,
  onStartPairing,
}: WhatsAppPairingGuideModalProps) {
  const reducedMotion = useReducedMotion();
  const [stepIndex, setStepIndex] = useState(0);
  const [preferredMethod, setPreferredMethod] = useState<PairingGuideMethod>('qr');
  const [pairingPhone, setPairingPhone] = useState('');
  const [accountTypeSaved, setAccountTypeSaved] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [qrDeliveryPhase, setQrDeliveryPhase] = useState<QrDeliveryPhase>('waiting');
  const autoAdvancedRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    autoAdvancedRef.current = false;
    setLiveError(null);
    setLiveNotice(null);
    setCopiedCode(false);
    setAccountTypeSaved(Boolean(session?.accountType));
    const seedPhone = initialPairingPhone || session?.phone || '';
    setPairingPhone(normalizePairingPhoneDigits(seedPhone));
    if (session?.status === 'conectado') {
      setStepIndex(3);
    } else if (session?.qrDataUrl || session?.pairingCode || session?.status === 'aguardando_qr') {
      setStepIndex(2);
      if (session?.pairingCode && !session?.qrDataUrl) {
        setPreferredMethod('code');
      }
    } else {
      setStepIndex(0);
      setPreferredMethod('qr');
    }
  }, [open]);

  // Auto-advance simultaneously to "Tudo pronto" the moment the real phone finishes connecting
  useEffect(() => {
    if (!open || !session) return;
    if (session.status === 'conectado' && stepIndex < 3 && !autoAdvancedRef.current) {
      autoAdvancedRef.current = true;
      setStepIndex(3);
      setLiveNotice('WhatsApp conectado com sucesso! Tudo pronto para atender.');
      setLiveError(null);
    }
  }, [open, session, session?.status, stepIndex]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const liveStatuses = useMemo(
    () =>
      computePairingGuideLiveStatuses({
        session,
        method: preferredMethod,
        pairingPhone,
        accountTypeSaved,
        isBusy: Boolean(busyAction),
      }),
    [session, preferredMethod, pairingPhone, accountTypeSaved, busyAction],
  );

  const step = PAIRING_GUIDE_STEPS[clampPairingGuideStepIndex(stepIndex)];
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === PAIRING_GUIDE_STEPS.length - 1;
  const progressPercent = Math.round(((stepIndex + 1) / PAIRING_GUIDE_STEPS.length) * 100);
  const canConfigureLive = Boolean(session && onUpdateSession);
  const phoneReady = isPairingPhoneValid(pairingPhone);
  const isConnected = session?.status === 'conectado';
  const isQrDeliveryStageActive = step.id === 'link' && preferredMethod === 'qr' && !isConnected;
  const displayedNotice = isQrDeliveryStageActive && (liveNotice || session?.qrDataUrl || busyAction)
    ? getQrNoticeText({
        method: 'qr',
        phase: qrDeliveryPhase,
        hasQrImage: Boolean(session?.qrDataUrl),
      })
    : liveNotice;

  const mascotTransition = reducedMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 260, damping: 20 };

  const handleSetAccountType = async (accountType: 'business' | 'personal') => {
    if (!session || !onUpdateSession) return;
    setBusyAction('account_type');
    setLiveError(null);
    setLiveNotice(null);
    try {
      await onUpdateSession(session.id, 'set_account_type', undefined, accountType);
      setAccountTypeSaved(true);
      setLiveNotice(
        accountType === 'business'
          ? 'Linha configurada como WhatsApp Business agora.'
          : 'Linha configurada como Conta Pessoal agora.',
      );
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Não foi possível salvar o tipo de conta.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateFirstSession = async () => {
    if (!onCreateSession) return;
    setBusyAction('create_session');
    setLiveError(null);
    setLiveNotice(null);
    try {
      await onCreateSession({
        name: 'WhatsApp Principal',
        phone: normalizePairingPhoneDigits(pairingPhone),
      });
      setLiveNotice('Linha principal criada! Escolha abaixo se é Business ou Pessoal.');
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Não foi possível criar a linha inicial.');
    } finally {
      setBusyAction(null);
    }
  };

  const triggerLiveConnect = async (mode: 'connect' | 'refresh_qr') => {
    if (!session || !onUpdateSession) return false;
    if (preferredMethod === 'code' && !phoneReady && mode === 'connect') {
      setLiveError('Informe seu número com DDI + DDD (ex: 5511999998888) para gerar o código.');
      return false;
    }
    setBusyAction(mode);
    setLiveError(null);
    setLiveNotice(null);
    try {
      if (mode === 'refresh_qr') {
        await onUpdateSession(session.id, 'refresh_qr');
        setLiveNotice('QR Code atualizado em tempo real.');
      } else {
        await onUpdateSession(
          session.id,
          'connect',
          preferredMethod === 'code' ? normalizePairingPhoneDigits(pairingPhone) : undefined,
        );
        setLiveNotice(
          preferredMethod === 'code'
            ? 'Código de 8 dígitos solicitado! Digite-o no seu WhatsApp.'
            : getQrNoticeText({
                method: 'qr',
                phase: qrDeliveryPhase,
                hasQrImage: Boolean(session.qrDataUrl),
              }),
        );
      }
      return true;
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Falha ao iniciar conexão com o WhatsApp.');
      return false;
    } finally {
      setBusyAction(null);
    }
  };

  const goToStep = (nextIndex: number) => {
    setLiveNotice(null);
    setLiveError(null);
    setStepIndex(clampPairingGuideStepIndex(nextIndex));
  };

  const handleNext = async () => {
    setLiveError(null);
    // When advancing from Step 2 (method) to Step 3 (link), automatically start live pairing if disconnected
    if (step.id === 'method' && session && onUpdateSession && session.status !== 'conectado') {
      if (preferredMethod === 'code' && !phoneReady) {
        setLiveError('Informe seu número com DDI + DDD (ex: 5511999998888) para gerar o código ou escolha QR Code.');
        return;
      }
      setLiveNotice(null);
      setStepIndex(2);
      const alreadyHasCredential =
        preferredMethod === 'qr' ? Boolean(session.qrDataUrl) : Boolean(session.pairingCode);
      if (!alreadyHasCredential) {
        void triggerLiveConnect('connect');
      }
      return;
    }
    goToStep(stepIndex + 1);
  };

  const handleCopyCode = async () => {
    if (!session?.pairingCode) return;
    const ok = await safeCopyToClipboard(session.pairingCode);
    if (!ok) {
      setLiveError('Não foi possível copiar automaticamente. Selecione o código acima.');
      return;
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2000);
  };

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
            data-testid="pairing-guide-modal-card"
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: reducedMotion ? 0 : 0.2 }}
            className={`w-full max-w-xl max-h-[92dvh] ${
              isQrDeliveryStageActive ? 'overflow-y-visible overflow-x-visible' : 'overflow-y-auto'
            } bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-4 sm:px-6 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex items-start justify-between gap-3">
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
                      ? 'Configure sua linha enquanto acompanha os 4 passos ao vivo.'
                      : 'Cada passo já aplica a configuração real simultaneamente.'}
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

              {/* Simultaneous live step strip + progress bar */}
              <div className="space-y-2">
                <div className="grid grid-cols-4 gap-1.5" role="tablist" aria-label="Etapas do guia animado">
                  {PAIRING_GUIDE_STEPS.map((item, idx) => {
                    const active = idx === stepIndex;
                    const st = liveStatuses[item.id];
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => goToStep(idx)}
                        className={`flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-900 dark:text-emerald-100'
                            : st === 'configured'
                              ? 'bg-slate-50 dark:bg-slate-800/60 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300'
                              : 'bg-slate-50/70 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        {renderLiveBadge(st)}
                        <span className="truncate">{STEP_SHORT_LABELS[idx]}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="h-1 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300 motion-reduce:transition-none"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Animated Mascot Stage */}
            <div className="p-4 sm:p-6 space-y-4">
              {isQrDeliveryStageActive ? (
                <QrMascotDeliveryStage
                  qrDataUrl={session?.qrDataUrl}
                  isLoading={busyAction === 'connect' || busyAction === 'refresh_qr'}
                  onPhaseChange={setQrDeliveryPhase}
                />
              ) : (
                <div className="relative overflow-hidden rounded-2xl border border-emerald-200/70 dark:border-emerald-900/60 bg-gradient-to-br from-emerald-50 via-teal-50/60 to-amber-50/60 dark:from-emerald-950/50 dark:via-slate-900 dark:to-amber-950/30 p-4 sm:p-5">
                  <div className="flex items-end justify-center gap-4 sm:gap-7 min-h-[118px]">
                    {/* Verdinho */}
                    <motion.div
                      data-testid="guide-mascot-verdinho"
                      animate={
                        reducedMotion
                          ? {}
                          : step.id === 'done' || isConnected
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
                      className="flex flex-col items-center gap-1 shrink-0"
                    >
                      <GreenMascot
                        size={56}
                        status={isConnected ? 'respondendo' : step.greenStatus}
                        locomotion={step.greenLocomotion}
                        interactive={false}
                      />
                      <span className="text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                        Verdinho
                      </span>
                    </motion.div>

                    {/* Center visual cue synced with real live session state */}
                    <motion.div
                      key={`${step.id}-${preferredMethod}-${Boolean(session?.qrDataUrl)}-${Boolean(session?.pairingCode)}-${isConnected}`}
                      initial={reducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.9, y: 6 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      transition={mascotTransition}
                      className="mb-2 flex flex-col items-center justify-center rounded-xl bg-white/95 dark:bg-slate-950/95 border border-slate-200/80 dark:border-slate-700 shadow-sm px-3.5 py-2.5 min-w-[128px] max-w-[196px]"
                    >
                      {step.id === 'prepare' && (
                        <>
                          <motion.div
                            animate={reducedMotion ? {} : { rotate: [-6, 6, -6] }}
                            transition={{ repeat: Infinity, duration: 2.2, ease: 'easeInOut' }}
                          >
                            <Smartphone className="w-8 h-8 text-emerald-700 dark:text-emerald-400" />
                          </motion.div>
                          <span className="mt-1 text-[10px] font-mono font-semibold text-slate-600 dark:text-slate-300 text-center">
                            {session
                              ? session.accountType === 'business'
                                ? 'Business pronto'
                                : 'Pessoal pronto'
                              : 'Criar linha'}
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
                            {preferredMethod === 'qr' ? 'QR Code ao vivo' : 'Código 8 dígitos'}
                          </span>
                        </>
                      )}

                      {step.id === 'link' && !isConnected && (
                        <>
                          {preferredMethod === 'code' && session?.pairingCode ? (
                            <div className="flex flex-col items-center gap-1.5">
                              <span
                                data-testid="pairing-guide-live-code"
                                className="px-2.5 py-1.5 rounded bg-emerald-50 dark:bg-emerald-950 text-sm font-mono font-bold tracking-widest text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                              >
                                {session.pairingCode}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleCopyCode()}
                                className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                              >
                                {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                                {copiedCode ? 'Copiado!' : 'Copiar código'}
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-col items-center gap-1.5 py-1">
                              {busyAction === 'connect' || busyAction === 'refresh_qr' ? (
                                <Loader2 className="w-7 h-7 animate-spin text-emerald-700 dark:text-emerald-400" />
                              ) : (
                                <KeyRound className="w-8 h-8 text-amber-600 dark:text-amber-400" />
                              )}
                              <span className="text-[10px] font-mono font-semibold text-slate-600 dark:text-slate-300 text-center">
                                {busyAction ? 'Gerando ao vivo...' : 'Pronto para gerar'}
                              </span>
                            </div>
                          )}
                        </>
                      )}

                      {(step.id === 'done' || isConnected) && (
                        <>
                          <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
                          <span className="mt-1 text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                            {isConnected ? 'Linha conectada!' : 'Tudo configurado'}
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
                          : step.id === 'done' || isConnected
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
                      className="flex flex-col items-center gap-1 shrink-0"
                    >
                      <OrangeMascot
                        size={56}
                        status={isConnected ? 'respondendo' : step.orangeStatus}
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
                      key={`${step.id}-${isConnected}`}
                      initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                      transition={{ duration: reducedMotion ? 0 : 0.16 }}
                      className="mt-4 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200/80 dark:border-slate-700 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200 shadow-2xs"
                    >
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {isConnected ? 'Verdinho & Laranjinha' : step.speechSpeaker}:
                      </span>{' '}
                      “
                      {isConnected
                        ? 'Seu WhatsApp está online e sincronizado! Já pode atender e responder clientes.'
                        : step.speechText}
                      ”
                    </motion.div>
                  </AnimatePresence>
                </div>
              )}

              {/* Feedback Banner */}
              {liveError && (
                <div
                  role="alert"
                  className="px-3 py-2 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-xs text-red-800 dark:text-red-200 flex items-center gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{liveError}</span>
                </div>
              )}
              {displayedNotice && !liveError && (
                <div
                  role="status"
                  className="px-3 py-2 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{displayedNotice}</span>
                </div>
              )}

              {/* Step Copy + Simultaneous Interactive Configuration Controls */}
              <div className="space-y-3">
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

                {/* STEP 1 LIVE ACTION: Create first session if missing OR pick Business/Personal right now */}
                {step.id === 'prepare' && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2.5">
                    {!session && onCreateSession ? (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="text-xs text-slate-700 dark:text-slate-200">
                          <p className="font-semibold">Nenhuma linha cadastrada ainda</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Crie sua primeira linha agora mesmo sem sair deste guia.
                          </p>
                        </div>
                        <button
                          type="button"
                          data-testid="pairing-guide-create-session"
                          disabled={busyAction === 'create_session'}
                          onClick={() => void handleCreateFirstSession()}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                        >
                          {busyAction === 'create_session' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Plus className="w-3.5 h-3.5" />
                          )}
                          Criar linha principal
                        </button>
                      </div>
                    ) : session ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            Tipo de conta de &ldquo;{session.name}&rdquo;
                          </span>
                          <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                            Salva automaticamente
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {(
                            [
                              { id: 'business' as const, label: 'WhatsApp Business', desc: 'Ativa catálogo e ranking' },
                              { id: 'personal' as const, label: 'Conta Pessoal', desc: 'Atendimento direto' },
                            ]
                          ).map((opt) => {
                            const selected = (session.accountType ?? 'business') === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                data-testid={`pairing-guide-account-${opt.id}`}
                                disabled={!canConfigureLive || busyAction === 'account_type'}
                                aria-pressed={selected}
                                onClick={() => void handleSetAccountType(opt.id)}
                                className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                                  selected
                                    ? 'border-emerald-600 bg-white dark:bg-slate-900 text-emerald-900 dark:text-emerald-100 shadow-2xs'
                                    : 'border-slate-200 dark:border-slate-700 bg-white/60 dark:bg-slate-900/40 text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1 text-xs font-semibold">
                                  <span>{opt.label}</span>
                                  {selected && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                                </div>
                                <p className="mt-0.5 text-[11px] opacity-80">{opt.desc}</p>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}
                  </div>
                )}

                {/* STEP 2 LIVE ACTION: Choose QR or 8-digit code + phone number input */}
                {step.id === 'method' && (
                  <div className="space-y-3 pt-1">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        data-testid="pairing-guide-method-qr"
                        aria-pressed={preferredMethod === 'qr'}
                        onClick={() => {
                          setPreferredMethod('qr');
                          setLiveError(null);
                        }}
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
                        <p className="mt-1 text-[11px] opacity-80">Mais rápido (PC + celular)</p>
                      </button>

                      <button
                        type="button"
                        data-testid="pairing-guide-method-code"
                        aria-pressed={preferredMethod === 'code'}
                        onClick={() => {
                          setPreferredMethod('code');
                          setLiveError(null);
                        }}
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
                    </div>

                    {preferredMethod === 'code' && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-1.5">
                        <label
                          htmlFor="guide-pairing-phone"
                          className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                        >
                          Número do WhatsApp (DDI + DDD + número)
                        </label>
                        <input
                          id="guide-pairing-phone"
                          data-testid="pairing-guide-phone-input"
                          type="tel"
                          inputMode="tel"
                          value={pairingPhone}
                          onChange={(e) => {
                            setPairingPhone(normalizePairingPhoneDigits(e.target.value));
                            setLiveError(null);
                          }}
                          placeholder="5511999998888"
                          className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                        />
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Ao avançar, já solicitaremos seu código de pareamento automaticamente.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* STEP 3 LIVE ACTION: Generate or refresh real QR/code immediately inside the guide */}
                {step.id === 'link' && !isConnected && session && onUpdateSession && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="text-xs text-slate-700 dark:text-slate-200 min-w-0">
                      <p className="font-semibold">
                        {session.qrDataUrl || session.pairingCode
                          ? 'Aguardando confirmação no celular...'
                          : 'Pronto para iniciar a conexão'}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Avançamos sozinhos para a etapa 4 assim que o celular confirmar.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        data-testid="pairing-guide-trigger-connect"
                        disabled={Boolean(busyAction)}
                        onClick={() =>
                          void triggerLiveConnect(
                            preferredMethod === 'qr' && session.qrDataUrl ? 'refresh_qr' : 'connect',
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        {busyAction ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                        {preferredMethod === 'qr'
                          ? session.qrDataUrl
                            ? 'Atualizar QR'
                            : 'Gerar QR agora'
                          : session.pairingCode
                            ? 'Novo código'
                            : 'Gerar código'}
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 4 LIVE SUMMARY */}
                {step.id === 'done' && (
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Status</p>
                      <p className={`font-semibold ${isConnected ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                        {isConnected ? 'Conectado' : 'Aguardando leitura'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Linha</p>
                      <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {session?.name || 'Sem linha'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Modo</p>
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {session?.accountType === 'personal' ? 'Conta Pessoal' : 'WhatsApp Business'}
                      </p>
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 rounded-lg px-3 py-2">
                  {step.actionHint}
                </p>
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
                  onClick={() => goToStep(stepIndex - 1)}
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
                  onClick={() => (isConnected ? onClose() : onStartPairing(preferredMethod))}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[42px] text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  {isConnected ? 'Concluir' : 'Abrir pareamento completo'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="pairing-guide-next"
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleNext()}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[42px] text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {step.id === 'method' && !isConnected ? 'Iniciar conexão agora' : 'Próximo'}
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
