import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  ChevronRight,
  Lock,
  Plus,
  ShieldCheck,
  Smartphone,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type { NicheCatalogItem } from '../api';
import type { PlanId } from '../../shared/tenants';
import { deriveCompanyNameFromSignup } from '../../shared/simpleSignup';
import {
  getOnboardingPopoverCopy,
  validateQuickOnboardingInput,
  type OnboardingTriggerContext,
} from '../../shared/onboardingTrigger';
import {
  BOT_COMMANDER_ROLE_LABELS,
  MAX_BOT_COMMANDER_NUMBERS,
  validateCommanderNumbersInput,
  type BotCommanderNumberInput,
  type BotCommanderRole,
  type WhatsAppBotModeUpdateInput,
  type WhatsAppConnectionMode,
} from '../../shared/whatsappBotMode';
import { trackDedicatedCtaEvent } from '../siteTracker';
import { useFirebaseAuth } from './FirebaseAuthProvider';
import { GreenMascot, MascotDuo, OrangeMascot } from './BrandMascots';

interface OnboardingModalPopoverProps {
  open: boolean;
  triggerContext: OnboardingTriggerContext | null;
  niches: NicheCatalogItem[];
  defaultNicheId?: string;
  pagePath: string;
  onClose: () => void;
  onProvisionTenant: (payload: {
    companyName: string;
    ownerName: string;
    ownerEmail: string;
    ownerPhone: string;
    nicheId: string;
    planId: PlanId;
    whatsappBotMode?: WhatsAppBotModeUpdateInput;
  }) => Promise<void>;
  onOpenFullSignup: () => void;
  onOpenWorkspace: () => void;
}

interface CommanderDraftRow {
  key: string;
  label: string;
  phone: string;
  role: BotCommanderRole;
}

function createCommanderDraft(index: number): CommanderDraftRow {
  return {
    key: `cmd-row-${Date.now()}-${index}-${Math.random().toString(16).slice(2, 6)}`,
    label: index === 0 ? 'Gestor Principal' : index === 1 ? 'Sócio / Gerente' : 'Operação',
    phone: '',
    role: index === 0 ? 'admin' : index === 1 ? 'gestor' : 'operacao',
  };
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

/**
 * Smooth, GPU-composited onboarding modal popover triggered when a visitor
 * clicks "Começar Agora >" directly or when Verdinho / Laranjinha drags the
 * cursor onto the CTA button.
 *
 * Step 1 lets the user choose between:
 *  - Conectar no próprio número (own_number)
 *  - Conectar em número exclusivo do bot (dedicated_bot) with up to 3 authorized commander numbers
 * Step 2 completes 1-click Google or Email account creation.
 */
export function OnboardingModalPopover({
  open,
  triggerContext,
  niches,
  defaultNicheId,
  pagePath,
  onClose,
  onProvisionTenant,
  onOpenFullSignup,
  onOpenWorkspace,
}: OnboardingModalPopoverProps) {
  const { user, signingIn, authError, signInWithGoogle } = useFirebaseAuth();

  const [rendered, setRendered] = useState(open);
  const [visible, setVisible] = useState(false);

  const [stepMode, setStepMode] = useState<'choose_mode' | 'quick' | 'email'>('choose_mode');
  const [connectionMode, setConnectionMode] = useState<WhatsAppConnectionMode>('own_number');
  const [commanderRows, setCommanderRows] = useState<CommanderDraftRow[]>(() => [
    createCommanderDraft(0),
  ]);
  const [modeError, setModeError] = useState<string | null>(null);

  const [selectedNicheId, setSelectedNicheId] = useState(
    defaultNicheId || niches[0]?.id || 'ecommerce',
  );
  const [ownerName, setOwnerName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googlePending, setGooglePending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const firstButtonRef = useRef<HTMLButtonElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const quickNiches = useMemo(() => niches.slice(0, 6), [niches]);
  const copy = useMemo(() => getOnboardingPopoverCopy(triggerContext), [triggerContext]);

  const filledCommanders = useMemo(
    () => commanderRows.filter((row) => row.phone.trim().length > 0),
    [commanderRows],
  );

  const buildBotModePayload = (): WhatsAppBotModeUpdateInput => {
    if (connectionMode !== 'dedicated_bot') {
      return { mode: 'own_number', commanderNumbers: [] };
    }
    const commanderNumbers: BotCommanderNumberInput[] = filledCommanders.map((row) => ({
      label: row.label.trim(),
      phone: row.phone.trim(),
      role: row.role,
    }));
    return {
      mode: 'dedicated_bot',
      commanderNumbers,
    };
  };

  useEffect(() => {
    if (defaultNicheId) {
      setSelectedNicheId(defaultNicheId);
    }
  }, [defaultNicheId]);

  useEffect(() => {
    if (open) {
      setRendered(true);
      setFormError(null);
      setModeError(null);
      const raf = window.requestAnimationFrame(() => {
        setVisible(true);
      });
      return () => window.cancelAnimationFrame(raf);
    }
    setVisible(false);
    const timer = window.setTimeout(() => {
      setRendered(false);
      setStepMode('choose_mode');
      setModeError(null);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [open]);

  // Focus first control on open & handle Escape key cleanly
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      if (stepMode === 'email') {
        nameInputRef.current?.focus();
      } else {
        firstButtonRef.current?.focus();
      }
    }, 60);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        void trackDedicatedCtaEvent({
          buttonId: 'onboarding-popover-dismiss-esc',
          label: 'Fechar popover onboarding (Esc)',
          sectionId: 'onboarding-popover',
          pagePath,
          eventName: 'onboarding_dismissed',
        });
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, open, pagePath, stepMode]);

  // Complete Google onboarding once Firebase user is authenticated
  useEffect(() => {
    if (!googlePending || !user) return;
    let cancelled = false;
    setGooglePending(false);

    const run = async () => {
      setSubmitting(true);
      setFormError(null);
      try {
        const resolvedName = user.displayName?.trim() || user.email?.split('@')[0] || 'Novo Gestor';
        const resolvedEmail = user.email?.trim() || 'novo.tenant@zapsaaspro.com.br';
        await onProvisionTenant({
          companyName: deriveCompanyNameFromSignup(resolvedName, resolvedEmail),
          ownerName: resolvedName,
          ownerEmail: resolvedEmail,
          ownerPhone: filledCommanders[0]?.phone.trim() || '11999990000',
          nicheId: selectedNicheId,
          planId: 'trial',
          whatsappBotMode: buildBotModePayload(),
        });
        if (!cancelled) {
          onClose();
        }
      } catch (err) {
        if (!cancelled) {
          setFormError(
            err instanceof Error ? err.message : 'Não foi possível criar seu ambiente.',
          );
        }
      } finally {
        if (!cancelled) setSubmitting(false);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [connectionMode, filledCommanders, googlePending, onClose, onProvisionTenant, selectedNicheId, user]);

  if (!rendered) return null;

  const isMascotTriggered =
    triggerContext?.source === 'mascot_drag' || triggerContext?.source === 'mascot_bubble';
  const triggerMascot = triggerContext?.mascotKind;

  const handleCloseClick = () => {
    void trackDedicatedCtaEvent({
      buttonId: 'onboarding-popover-close',
      label: 'Fechar popover onboarding',
      sectionId: 'onboarding-popover',
      pagePath,
      eventName: 'onboarding_dismissed',
    });
    onClose();
  };

  const handleAddCommanderRow = () => {
    if (commanderRows.length >= MAX_BOT_COMMANDER_NUMBERS) return;
    setCommanderRows((prev) => [...prev, createCommanderDraft(prev.length)]);
    setModeError(null);
  };

  const handleRemoveCommanderRow = (key: string) => {
    setCommanderRows((prev) => {
      const next = prev.filter((r) => r.key !== key);
      return next.length > 0 ? next : [createCommanderDraft(0)];
    });
    setModeError(null);
  };

  const handleUpdateCommanderRow = (
    key: string,
    patch: Partial<Pick<CommanderDraftRow, 'label' | 'phone' | 'role'>>,
  ) => {
    setCommanderRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    setModeError(null);
  };

  const handleContinueFromMode = () => {
    setModeError(null);
    if (connectionMode === 'dedicated_bot' && filledCommanders.length > 0) {
      const check = validateCommanderNumbersInput(
        filledCommanders.map((row) => ({
          label: row.label,
          phone: row.phone,
          role: row.role,
        })),
      );
      if (!check.valid) {
        setModeError(check.error ?? 'Verifique os números comandantes informados.');
        return;
      }
    }

    void trackDedicatedCtaEvent({
      buttonId: `onboarding-mode-${connectionMode}`,
      label:
        connectionMode === 'dedicated_bot'
          ? `Modo Número Exclusivo do Bot (${filledCommanders.length}/3 comandantes)`
          : 'Modo Conectar no Próprio Número',
      sectionId: 'onboarding-popover',
      pagePath,
      eventName: 'onboarding_mode_selected',
      source: triggerContext?.source,
      mascotKind: triggerMascot,
    });

    setStepMode('quick');
  };

  const handleGoogleContinue = async () => {
    setFormError(null);
    void trackDedicatedCtaEvent({
      buttonId: 'onboarding-popover-google-cta',
      label: `Continuar com Google (${connectionMode})`,
      sectionId: 'onboarding-popover',
      pagePath,
      eventName: 'onboarding_google_click',
      source: triggerContext?.source,
      mascotKind: triggerMascot,
    });

    if (user) {
      setGooglePending(true);
      return;
    }
    setGooglePending(true);
    await signInWithGoogle();
  };

  const handleOpenEmailStep = () => {
    setFormError(null);
    setStepMode('email');
    void trackDedicatedCtaEvent({
      buttonId: 'onboarding-popover-expand-email',
      label: 'Criar com e-mail no Popover Onboarding',
      sectionId: 'onboarding-popover',
      pagePath,
      eventName: 'onboarding_email_expanded',
      source: triggerContext?.source,
    });
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const check = validateQuickOnboardingInput({
      ownerName,
      companyName,
      ownerEmail,
      password,
      nicheId: selectedNicheId,
    });
    if (!check.valid || !check.data) {
      setFormError(check.error ?? 'Verifique os campos preenchidos.');
      return;
    }

    const botModePayload = buildBotModePayload();
    if (botModePayload.mode === 'dedicated_bot' && botModePayload.commanderNumbers?.length) {
      const cmdCheck = validateCommanderNumbersInput(botModePayload.commanderNumbers);
      if (!cmdCheck.valid) {
        setFormError(cmdCheck.error ?? 'Verifique os números comandantes configurados.');
        return;
      }
    }

    setSubmitting(true);
    try {
      void trackDedicatedCtaEvent({
        buttonId: 'onboarding-popover-submit-success',
        label: `Conta criada via Popover (${check.data.nicheId} · ${connectionMode})`,
        sectionId: 'onboarding-popover',
        pagePath,
        eventName: 'onboarding_submitted',
        source: triggerContext?.source,
        mascotKind: triggerMascot,
      });

      await onProvisionTenant({
        companyName: check.data.companyName,
        ownerName: check.data.ownerName,
        ownerEmail: check.data.ownerEmail,
        ownerPhone: filledCommanders[0]?.phone.trim() || check.data.ownerPhone,
        nicheId: check.data.nicheId,
        planId: 'trial',
        whatsappBotMode: botModePayload,
      });
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível criar seu ambiente.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoFullSignup = () => {
    void trackDedicatedCtaEvent({
      buttonId: 'onboarding-popover-full-cadastro',
      label: 'Abrir página completa de cadastro',
      sectionId: 'onboarding-popover',
      pagePath,
      eventName: 'onboarding_full_signup',
      source: triggerContext?.source,
    });
    onClose();
    onOpenFullSignup();
  };

  const handleGoWorkspace = () => {
    void trackDedicatedCtaEvent({
      buttonId: 'onboarding-popover-open-workspace',
      label: 'Já tenho conta · Entrar no painel',
      sectionId: 'onboarding-popover',
      pagePath,
      eventName: 'onboarding_existing_login',
    });
    onClose();
    onOpenWorkspace();
  };

  return (
    <div
      data-testid="onboarding-modal-popover"
      data-onboarding-popover="true"
      data-trigger-source={triggerContext?.source ?? 'direct_click'}
      data-trigger-mascot={triggerMascot ?? 'none'}
      data-mascot-ignore="true"
      className={`fixed inset-0 z-[95] flex items-start sm:items-center justify-center sm:justify-end p-4 sm:p-6 md:pr-10 transition-opacity duration-200 ease-out motion-reduce:transition-none ${
        visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
    >
      {/* Calibrated backdrop scrim */}
      <div
        aria-hidden="true"
        onClick={handleCloseClick}
        className="fixed inset-0 bg-slate-950/60"
      />

      {/* Popover Dialog Card */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-popover-title"
        aria-describedby="onboarding-popover-desc"
        className={`relative z-10 w-full max-w-[520px] max-h-[calc(100vh-2rem)] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-[0_24px_70px_-18px_rgba(15,23,42,0.32)] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none mt-12 sm:mt-0 ${
          visible
            ? 'opacity-100 translate-y-0 scale-100'
            : 'opacity-0 -translate-y-3 scale-[0.97]'
        }`}
      >
        {/* Top Accent Hairline */}
        <div className="h-1 w-full bg-gradient-to-r from-[#00a870] via-[#00c885] to-emerald-500" />

        {/* Header */}
        <div className="px-6 pt-5 pb-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="shrink-0 mt-0.5">
              {isMascotTriggered ? (
                triggerMascot === 'orange' ? (
                  <div className="w-12 h-12 rounded-2xl bg-orange-50 dark:bg-orange-950/50 border border-orange-200/80 dark:border-orange-800/60 flex items-center justify-center">
                    <OrangeMascot size={40} status="respondendo" variant="crown" interactive={false} />
                  </div>
                ) : (
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-center">
                    <GreenMascot size={40} status="respondendo" interactive={false} />
                  </div>
                )
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-center">
                  <Zap className="w-6 h-6 text-[#009966] dark:text-[#00d492] fill-current" />
                </div>
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {stepMode === 'choose_mode'
                  ? 'Passo 1 de 2 · Escolha como o WhatsApp vai operar'
                  : 'Passo 2 de 2 · Crie sua conta gratuita'}
              </p>
              <h2
                id="onboarding-popover-title"
                className="text-lg sm:text-xl font-bold tracking-tight text-slate-950 dark:text-white leading-snug [text-wrap:balance]"
              >
                {stepMode === 'choose_mode'
                  ? 'Como você quer conectar seu WhatsApp?'
                  : copy.headline}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseClick}
            data-dedicated-track="true"
            aria-label="Fechar janela de onboarding"
            className="shrink-0 w-9 h-9 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {stepMode === 'choose_mode' ? (
            <div className="space-y-4">
              <p id="onboarding-popover-desc" className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Escolha o formato inicial de conexão. Você poderá ajustar os números ou alternar o
                modo depois no painel.
              </p>

              {/* Two Initial Connection Options */}
              <div
                role="radiogroup"
                aria-label="Modo inicial de conexão do WhatsApp"
                className="space-y-2.5"
              >
                {/* Option 1: Own Number */}
                <button
                  ref={firstButtonRef}
                  type="button"
                  role="radio"
                  aria-checked={connectionMode === 'own_number'}
                  data-testid="onboarding-mode-own-number"
                  data-dedicated-track="true"
                  onClick={() => {
                    setConnectionMode('own_number');
                    setModeError(null);
                  }}
                  className={`w-full text-left p-4 rounded-xl border transition-all duration-150 cursor-pointer flex items-start gap-3.5 ${
                    connectionMode === 'own_number'
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/50 border-emerald-600 dark:border-emerald-500 ring-1 ring-emerald-600/20'
                      : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/60 dark:hover:bg-slate-900'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                      connectionMode === 'own_number'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-950 dark:text-white">
                        Conectar no próprio número
                      </span>
                      <span
                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          connectionMode === 'own_number'
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                        }`}
                      >
                        {connectionMode === 'own_number' && <Check className="w-2.5 h-2.5" />}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      Conecte o WhatsApp atual da sua empresa ou pessoal. A IA responde seus
                      clientes e você pausa ou assume a conversa quando quiser.
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                      QR Code ou código de 8 dígitos · Atendimento híbrido humano + IA
                    </p>
                  </div>
                </button>

                {/* Option 2: Dedicated Bot Primary Account + Up to 3 Commander Numbers */}
                <button
                  type="button"
                  role="radio"
                  aria-checked={connectionMode === 'dedicated_bot'}
                  data-testid="onboarding-mode-dedicated-bot"
                  data-dedicated-track="true"
                  onClick={() => {
                    setConnectionMode('dedicated_bot');
                    setModeError(null);
                  }}
                  className={`w-full text-left p-4 rounded-xl border transition-all duration-150 cursor-pointer flex items-start gap-3.5 ${
                    connectionMode === 'dedicated_bot'
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/50 border-emerald-600 dark:border-emerald-500 ring-1 ring-emerald-600/20'
                      : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/60 dark:hover:bg-slate-900'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                      connectionMode === 'dedicated_bot'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Bot className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-950 dark:text-white">
                        Número exclusivo do bot
                      </span>
                      <span
                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          connectionMode === 'dedicated_bot'
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                        }`}
                      >
                        {connectionMode === 'dedicated_bot' && <Check className="w-2.5 h-2.5" />}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      O WhatsApp exclusivo do bot faz login no sistema como conta principal e você
                      designa até 3 números autorizados para enviar comandos, informações e
                      instruções direto ao bot.
                    </p>
                    <p className="text-[11px] text-emerald-800 dark:text-emerald-300 font-medium pt-0.5">
                      Conta principal no sistema · Até 3 números comandantes
                    </p>
                  </div>
                </button>
              </div>

              {/* Dedicated Bot Commander Numbers Builder (Up to 3 Numbers) */}
              {connectionMode === 'dedicated_bot' && (
                <div
                  data-testid="onboarding-commanders-builder"
                  className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-slate-50/80 dark:bg-slate-950 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                        <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                        <span>Números autorizados a comandar o bot</span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Informe agora ou depois no painel até {MAX_BOT_COMMANDER_NUMBERS} números
                        que enviarão comandos, avisos e novas instruções pelo WhatsApp.
                      </p>
                    </div>
                    <span className="text-xs font-mono tabular-nums font-semibold text-emerald-800 dark:text-emerald-300 shrink-0">
                      {filledCommanders.length}/{MAX_BOT_COMMANDER_NUMBERS}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {commanderRows.map((row, idx) => (
                      <div
                        key={row.key}
                        className="grid grid-cols-12 gap-1.5 items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-2"
                      >
                        <div className="col-span-4">
                          <label htmlFor={`cmd-phone-${idx}`} className="sr-only">
                            Número WhatsApp comandante {idx + 1}
                          </label>
                          <input
                            id={`cmd-phone-${idx}`}
                            data-testid={`onboarding-commander-phone-${idx}`}
                            type="tel"
                            value={row.phone}
                            onChange={(e) =>
                              handleUpdateCommanderRow(row.key, { phone: e.target.value })
                            }
                            placeholder="(11) 99999-8888"
                            className="w-full h-9 px-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600"
                          />
                        </div>
                        <div className="col-span-4">
                          <label htmlFor={`cmd-label-${idx}`} className="sr-only">
                            Nome ou identificação do comandante {idx + 1}
                          </label>
                          <input
                            id={`cmd-label-${idx}`}
                            type="text"
                            value={row.label}
                            onChange={(e) =>
                              handleUpdateCommanderRow(row.key, { label: e.target.value })
                            }
                            placeholder="Ex: Dono"
                            className="w-full h-9 px-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600"
                          />
                        </div>
                        <div className="col-span-4 flex items-center gap-1">
                          <label htmlFor={`cmd-role-${idx}`} className="sr-only">
                            Papel do comandante {idx + 1}
                          </label>
                          <select
                            id={`cmd-role-${idx}`}
                            value={row.role}
                            onChange={(e) =>
                              handleUpdateCommanderRow(row.key, {
                                role: e.target.value as BotCommanderRole,
                              })
                            }
                            className="flex-1 min-w-0 h-9 px-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600"
                          >
                            {(Object.entries(BOT_COMMANDER_ROLE_LABELS) as Array<
                              [BotCommanderRole, string]
                            >).map(([roleKey, roleLabel]) => (
                              <option key={roleKey} value={roleKey}>
                                {roleLabel}
                              </option>
                            ))}
                          </select>
                          {commanderRows.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveCommanderRow(row.key)}
                              aria-label={`Remover comandante ${idx + 1}`}
                              className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {commanderRows.length < MAX_BOT_COMMANDER_NUMBERS && (
                    <button
                      type="button"
                      data-testid="onboarding-add-commander-btn"
                      onClick={handleAddCommanderRow}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Adicionar outro número ({commanderRows.length}/{MAX_BOT_COMMANDER_NUMBERS})
                    </button>
                  )}
                </div>
              )}

              {modeError && (
                <p
                  role="alert"
                  className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 rounded-xl px-3.5 py-2.5"
                >
                  {modeError}
                </p>
              )}

              <button
                type="button"
                data-testid="onboarding-mode-continue-btn"
                data-dedicated-track="true"
                onClick={handleContinueFromMode}
                className="w-full h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>
                  {connectionMode === 'dedicated_bot'
                    ? 'Continuar com número exclusivo do bot'
                    : 'Continuar com meu próprio número'}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          ) : (
            <>
              {/* Active Connection Mode Summary Strip */}
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  {connectionMode === 'dedicated_bot' ? (
                    <Bot className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <Smartphone className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white truncate">
                      {connectionMode === 'dedicated_bot'
                        ? 'Número exclusivo do bot (Conta principal)'
                        : 'Conectar no próprio número'}
                    </p>
                    {connectionMode === 'dedicated_bot' && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {filledCommanders.length}/{MAX_BOT_COMMANDER_NUMBERS} números comandantes
                        {filledCommanders.length === 0 ? ' · configure no painel' : ' pré-definidos'}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStepMode('choose_mode');
                    setFormError(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-3 h-3" />
                  Alterar
                </button>
              </div>

              <p id="onboarding-popover-desc" className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {copy.subtitle}
              </p>

              {/* Segment Selector */}
              {quickNiches.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      Qual o segmento do seu negócio?
                    </span>
                    <span className="text-xs text-slate-400 dark:text-slate-500">Personaliza sua IA</span>
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="Segmento do negócio"
                    className="grid grid-cols-2 gap-2"
                  >
                    {quickNiches.map((niche) => {
                      const selected = selectedNicheId === niche.id;
                      return (
                        <button
                          key={niche.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          data-dedicated-track="true"
                          onClick={() => setSelectedNicheId(niche.id)}
                          className={`px-3 py-2 rounded-xl border text-xs font-semibold text-left transition-all cursor-pointer truncate ${
                            selected
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-200 shadow-2xs'
                              : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {niche.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Mode A: 1-Click Google + Expandable Email */}
              {stepMode === 'quick' ? (
                <div className="space-y-3.5">
                  <button
                    ref={firstButtonRef}
                    type="button"
                    data-testid="onboarding-popover-google-btn"
                    data-dedicated-track="true"
                    disabled={signingIn || submitting}
                    onClick={() => void handleGoogleContinue()}
                    className="w-full h-11 px-4 rounded-xl bg-slate-950 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 border border-transparent dark:border-slate-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2.5 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <GoogleIcon />
                    <span>
                      {signingIn || submitting
                        ? 'Preparando seu ambiente...'
                        : 'Continuar com o Google'}
                    </span>
                  </button>
                  <p className="text-[11px] text-center text-slate-500 dark:text-slate-400 leading-snug -mt-1.5">
                    Configura Drive, Sheets, Apps Script, API Gemini e Firebase com sua permissão.
                  </p>

                  <div className="relative flex items-center justify-center">
                    <div className="w-full border-t border-slate-200 dark:border-slate-800" />
                    <span className="px-3 bg-white dark:bg-slate-900 text-xs text-slate-400 dark:text-slate-500 shrink-0">ou</span>
                    <div className="w-full border-t border-slate-200 dark:border-slate-800" />
                  </div>

                  <button
                    type="button"
                    data-testid="onboarding-popover-email-toggle"
                    data-dedicated-track="true"
                    onClick={handleOpenEmailStep}
                    className="w-full h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                  >
                    <span>Criar conta com e-mail e senha</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  {(formError || authError) && (
                    <p
                      role="alert"
                      className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 rounded-xl px-3.5 py-2.5"
                    >
                      {formError || authError}
                    </p>
                  )}

                  {/* Concrete value checklist */}
                  <ul className="pt-1 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>
                        {connectionMode === 'dedicated_bot'
                          ? 'Conta principal do bot pronta para receber comandos de até 3 números'
                          : 'Agente de WhatsApp pré-treinado para o seu segmento'}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>Follow-up automático, CRM Kanban e agenda integrados</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>Sem fidelidade e sem pedir cartão no período de teste</span>
                    </li>
                  </ul>
                </div>
              ) : (
                /* Mode B: Compact Validated Email Form */
                <form
                  onSubmit={(e) => void handleEmailSubmit(e)}
                  className="space-y-3"
                  noValidate
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label
                        htmlFor="onboarding-popover-name"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Seu nome
                      </label>
                      <input
                        ref={nameInputRef}
                        id="onboarding-popover-name"
                        type="text"
                        required
                        autoComplete="name"
                        value={ownerName}
                        onChange={(e) => setOwnerName(e.target.value)}
                        placeholder="Ex: Marina Costa"
                        className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600"
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="onboarding-popover-company"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Empresa <span className="font-normal text-slate-400 dark:text-slate-500">(opcional)</span>
                      </label>
                      <input
                        id="onboarding-popover-company"
                        type="text"
                        autoComplete="organization"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="Ex: Studio Prime"
                        className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="onboarding-popover-email"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      E-mail
                    </label>
                    <input
                      id="onboarding-popover-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={ownerEmail}
                      onChange={(e) => setOwnerEmail(e.target.value)}
                      placeholder="voce@suaempresa.com.br"
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="onboarding-popover-password"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Senha
                    </label>
                    <input
                      id="onboarding-popover-password"
                      type="password"
                      required
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600"
                    />
                  </div>

                  {(formError || authError) && (
                    <p
                      role="alert"
                      className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 rounded-xl px-3.5 py-2.5"
                    >
                      {formError || authError}
                    </p>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      data-dedicated-track="true"
                      onClick={() => {
                        setStepMode('quick');
                        setFormError(null);
                      }}
                      className="h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Voltar
                    </button>
                    <button
                      type="submit"
                      data-testid="onboarding-popover-submit-btn"
                      data-dedicated-track="true"
                      disabled={submitting}
                      className="flex-1 h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                    >
                      <span>{submitting ? 'Criando ambiente...' : copy.submitLabel}</span>
                      <ChevronRight className="w-4 h-4 shrink-0" />
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>

        {/* Quiet Footer Strip */}
        <div className="px-6 py-3.5 bg-slate-50/80 dark:bg-slate-950 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            {!isMascotTriggered && <MascotDuo size={22} status="respondendo" />}
            <button
              type="button"
              data-dedicated-track="true"
              onClick={handleGoFullSignup}
              className="font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline cursor-pointer"
            >
              Tela completa de cadastro
            </button>
          </div>

          <button
            type="button"
            data-dedicated-track="true"
            onClick={handleGoWorkspace}
            className="font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 hover:underline cursor-pointer"
          >
            Já tenho conta · Entrar
          </button>
        </div>
      </div>
    </div>
  );
}
