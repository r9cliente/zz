import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Check, ChevronRight, Lock, X, Zap } from 'lucide-react';
import type { NicheCatalogItem } from '../api';
import type { PlanId } from '../../shared/tenants';
import { deriveCompanyNameFromSignup } from '../../shared/simpleSignup';
import {
  getOnboardingPopoverCopy,
  validateQuickOnboardingInput,
  type OnboardingTriggerContext,
} from '../../shared/onboardingTrigger';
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
  }) => Promise<void>;
  onOpenFullSignup: () => void;
  onOpenWorkspace: () => void;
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

  // Keep mounted briefly during exit transition so closing animates smoothly
  const [rendered, setRendered] = useState(open);
  const [visible, setVisible] = useState(false);

  const [stepMode, setStepMode] = useState<'quick' | 'email'>('quick');
  const [selectedNicheId, setSelectedNicheId] = useState(
    defaultNicheId || niches[0]?.id || 'consorcio',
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

  useEffect(() => {
    if (defaultNicheId) {
      setSelectedNicheId(defaultNicheId);
    }
  }, [defaultNicheId]);

  useEffect(() => {
    if (open) {
      setRendered(true);
      setFormError(null);
      const raf = window.requestAnimationFrame(() => {
        setVisible(true);
      });
      return () => window.cancelAnimationFrame(raf);
    }
    setVisible(false);
    const timer = window.setTimeout(() => {
      setRendered(false);
      setStepMode('quick');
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
          ownerPhone: '11999990000',
          nicheId: selectedNicheId,
          planId: 'trial',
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
  }, [googlePending, onClose, onProvisionTenant, selectedNicheId, user]);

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

  const handleGoogleContinue = async () => {
    setFormError(null);
    void trackDedicatedCtaEvent({
      buttonId: 'onboarding-popover-google-cta',
      label: 'Continuar com Google (Popover Onboarding)',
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

    setSubmitting(true);
    try {
      void trackDedicatedCtaEvent({
        buttonId: 'onboarding-popover-submit-success',
        label: `Conta criada via Popover (${check.data.nicheId})`,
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
        ownerPhone: check.data.ownerPhone,
        nicheId: check.data.nicheId,
        planId: 'trial',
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
        className="fixed inset-0 bg-slate-950/45"
      />

      {/* Popover Dialog Card */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-popover-title"
        aria-describedby="onboarding-popover-desc"
        className={`relative z-10 w-full max-w-[460px] max-h-[calc(100vh-2rem)] overflow-y-auto rounded-2xl bg-white border border-slate-200/90 shadow-[0_24px_70px_-18px_rgba(15,23,42,0.32)] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none mt-12 sm:mt-0 ${
          visible
            ? 'opacity-100 translate-y-0 scale-100'
            : 'opacity-0 -translate-y-3 scale-[0.97]'
        }`}
      >
        {/* Top Accent Hairline */}
        <div className="h-1 w-full bg-gradient-to-r from-[#00a870] via-[#00c885] to-emerald-500" />

        {/* Header */}
        <div className="px-6 pt-5 pb-4 border-b border-slate-100 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="shrink-0 mt-0.5">
              {isMascotTriggered ? (
                triggerMascot === 'orange' ? (
                  <div className="w-12 h-12 rounded-2xl bg-orange-50 border border-orange-200/80 flex items-center justify-center">
                    <OrangeMascot size={40} status="respondendo" variant="crown" interactive={false} />
                  </div>
                ) : (
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center">
                    <GreenMascot size={40} status="respondendo" interactive={false} />
                  </div>
                )
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center">
                  <Zap className="w-6 h-6 text-[#009966] fill-current" />
                </div>
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <p className="text-xs font-medium text-emerald-700">{copy.kicker}</p>
              <h2
                id="onboarding-popover-title"
                className="text-lg sm:text-xl font-bold tracking-tight text-slate-950 leading-snug [text-wrap:balance]"
              >
                {copy.headline}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseClick}
            data-dedicated-track="true"
            aria-label="Fechar janela de onboarding"
            className="shrink-0 w-9 h-9 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          <p id="onboarding-popover-desc" className="text-sm text-slate-600 leading-relaxed">
            {copy.subtitle}
          </p>

          {/* Segment Selector (Interactive Filter Controls) */}
          {quickNiches.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  Qual o segmento do seu negócio?
                </span>
                <span className="text-xs text-slate-400">Personaliza sua IA</span>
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
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-900 shadow-2xs'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-900'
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
                className="w-full h-11 px-4 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2.5 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
              >
                <GoogleIcon />
                <span>
                  {signingIn || submitting
                    ? 'Preparando seu ambiente...'
                    : 'Continuar com o Google'}
                </span>
              </button>

              <div className="relative flex items-center justify-center">
                <div className="w-full border-t border-slate-200" />
                <span className="px-3 bg-white text-xs text-slate-400 shrink-0">ou</span>
                <div className="w-full border-t border-slate-200" />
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
                  className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5"
                >
                  {formError || authError}
                </p>
              )}

              {/* Concrete value checklist */}
              <ul className="pt-1 space-y-1.5 text-xs text-slate-600">
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Agente de WhatsApp pré-treinado para o seu segmento</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Follow-up automático, CRM Kanban e agenda integrados</span>
                </li>
                <li className="flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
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
                    className="block text-xs font-semibold text-slate-700"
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
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="onboarding-popover-company"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Empresa <span className="font-normal text-slate-400">(opcional)</span>
                  </label>
                  <input
                    id="onboarding-popover-company"
                    type="text"
                    autoComplete="organization"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Ex: Studio Prime"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="onboarding-popover-email"
                  className="block text-xs font-semibold text-slate-700"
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
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="onboarding-popover-password"
                  className="block text-xs font-semibold text-slate-700"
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
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600"
                />
              </div>

              {(formError || authError) && (
                <p
                  role="alert"
                  className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5"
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
                  className="h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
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
        </div>

        {/* Quiet Footer Strip */}
        <div className="px-6 py-3.5 bg-slate-50/80 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            {!isMascotTriggered && <MascotDuo size={22} status="respondendo" />}
            <button
              type="button"
              data-dedicated-track="true"
              onClick={handleGoFullSignup}
              className="font-medium text-slate-600 hover:text-emerald-700 hover:underline cursor-pointer"
            >
              Tela completa de cadastro
            </button>
          </div>

          <button
            type="button"
            data-dedicated-track="true"
            onClick={handleGoWorkspace}
            className="font-semibold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer"
          >
            Já tenho conta · Entrar
          </button>
        </div>
      </div>
    </div>
  );
}
