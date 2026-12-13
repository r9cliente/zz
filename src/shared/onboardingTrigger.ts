import type { MascotKind } from './mascotGuide';
import { deriveCompanyNameFromSignup } from './simpleSignup';

export type OnboardingTriggerSource = 'direct_click' | 'mascot_drag' | 'mascot_bubble';
export type OnboardingGesture = 'click' | 'contextmenu' | 'longpress';

export interface OnboardingTriggerContext {
  source: OnboardingTriggerSource;
  buttonId: string;
  buttonLabel: string;
  sectionId: string;
  pagePath: string;
  mascotKind?: MascotKind;
  gesture?: OnboardingGesture;
  triggeredAt: string;
}

export interface OnboardingTrackEventPayload {
  buttonId: string;
  label: string;
  sectionId: string;
  pagePath: string;
  clickedAt: string;
  eventName: 'cta_direct_click' | 'cta_mascot_drag' | 'cta_mascot_bubble';
  source: OnboardingTriggerSource;
  mascotKind?: MascotKind;
  gesture: OnboardingGesture;
}

export interface OnboardingPopoverCopy {
  kicker: string;
  headline: string;
  subtitle: string;
  submitLabel: string;
}

export interface QuickOnboardingFormInput {
  ownerName: string;
  companyName: string;
  ownerEmail: string;
  password: string;
  nicheId: string;
}

export interface QuickOnboardingValidationResult {
  valid: boolean;
  error?: string;
  data?: {
    ownerName: string;
    companyName: string;
    ownerEmail: string;
    ownerPhone: string;
    nicheId: string;
  };
}

/**
 * Produces a deterministic analytics event payload for both direct clicks on
 * "Começar Agora >" and mascot-guided drags onto the CTA button.
 */
export function buildOnboardingTrackEvent(
  ctx: OnboardingTriggerContext,
): OnboardingTrackEventPayload {
  const baseButtonId = (ctx.buttonId || 'cta-header-comecar-agora').trim();
  const baseLabel = (ctx.buttonLabel || 'Começar Agora').trim();
  const sectionId = (ctx.sectionId || 'header').trim();
  const pagePath = ctx.pagePath?.startsWith('/') ? ctx.pagePath : '/';

  if (ctx.source === 'mascot_drag') {
    const mascotName = ctx.mascotKind === 'orange' ? 'Laranjinha' : 'Verdinho';
    const gestureTag = ctx.gesture === 'longpress' ? 'segurar' : 'botao-direito';
    return {
      buttonId: `${baseButtonId}-mascot-drag`,
      label: `${baseLabel} (arrastado por ${mascotName} · ${gestureTag})`,
      sectionId,
      pagePath,
      clickedAt: ctx.triggeredAt,
      eventName: 'cta_mascot_drag',
      source: 'mascot_drag',
      mascotKind: ctx.mascotKind ?? 'green',
      gesture: ctx.gesture ?? 'contextmenu',
    };
  }

  if (ctx.source === 'mascot_bubble') {
    const mascotName = ctx.mascotKind === 'orange' ? 'Laranjinha' : 'Verdinho';
    return {
      buttonId: `${baseButtonId}-mascot-bubble`,
      label: `${baseLabel} (balão do ${mascotName})`,
      sectionId,
      pagePath,
      clickedAt: ctx.triggeredAt,
      eventName: 'cta_mascot_bubble',
      source: 'mascot_bubble',
      mascotKind: ctx.mascotKind ?? 'green',
      gesture: 'click',
    };
  }

  return {
    buttonId: baseButtonId,
    label: baseLabel,
    sectionId,
    pagePath,
    clickedAt: ctx.triggeredAt,
    eventName: 'cta_direct_click',
    source: 'direct_click',
    gesture: 'click',
  };
}

/**
 * Selects context-aware Portuguese onboarding copy depending on whether the
 * visitor clicked directly or was guided there by Verdinho or Laranjinha.
 */
export function getOnboardingPopoverCopy(
  ctx: Pick<OnboardingTriggerContext, 'source' | 'mascotKind'> | null,
): OnboardingPopoverCopy {
  if (ctx && (ctx.source === 'mascot_drag' || ctx.source === 'mascot_bubble')) {
    const isOrange = ctx.mascotKind === 'orange';
    return {
      kicker: 'Ativação guiada · 14 dias grátis · Sem cartão',
      headline: isOrange
        ? 'Laranjinha trouxe você até aqui!'
        : 'Verdinho trouxe você até aqui!',
      subtitle:
        'Em menos de 1 minuto você cria seu ambiente, testa seu agente de WhatsApp IA e já sai atendendo.',
      submitLabel: 'Criar meu agente grátis',
    };
  }

  return {
    kicker: '14 dias grátis · Sem cartão · Cancele quando quiser',
    headline: 'Ative seu WhatsApp IA em 1 minuto',
    subtitle:
      'Escolha seu segmento ou entre com o Google para conversar com seu agente antes de escolher um plano.',
    submitLabel: 'Criar conta e abrir painel',
  };
}

/**
 * Validates the quick onboarding popover form without ever silently bypassing
 * invalid or missing user inputs.
 */
export function validateQuickOnboardingInput(
  input: QuickOnboardingFormInput,
): QuickOnboardingValidationResult {
  const ownerName = input.ownerName.trim();
  const rawCompany = input.companyName.trim();
  const ownerEmail = input.ownerEmail.trim().toLowerCase();
  const password = input.password;
  const nicheId = input.nicheId.trim() || 'ecommerce';

  if (ownerName.length < 2) {
    return {
      valid: false,
      error: 'Informe seu nome (mínimo 2 caracteres) para personalizar seu ambiente.',
    };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) {
    return {
      valid: false,
      error: 'Informe um endereço de e-mail válido.',
    };
  }

  if (password.length < 6) {
    return {
      valid: false,
      error: 'Crie uma senha com pelo menos 6 caracteres.',
    };
  }

  const companyName =
    rawCompany.length >= 2
      ? rawCompany
      : deriveCompanyNameFromSignup(ownerName, ownerEmail);

  return {
    valid: true,
    data: {
      ownerName,
      companyName,
      ownerEmail,
      ownerPhone: '11999990000',
      nicheId,
    },
  };
}
