export interface StepCardMetric {
  top: number;
  height: number;
}

export interface ConnectAnchorInput {
  viewportHeight: number;
  isMobileLayout: boolean;
  stickyBottom: number;
  desktopAnchorRatio?: number;
}

export interface ScrollStepSyncResult {
  activeStep: number;
  lineProgress: number[];
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/**
 * Computes the vertical viewport coordinate (px from top) where a step card
 * becomes active. On mobile, the preview window is sticky above the steps list,
 * so the reading line MUST sit cleanly below the sticky preview's real bottom edge.
 */
export interface ScrollStepSyncOptions {
  /**
   * When true (mobile/short viewports where the bottom of the page can prevent
   * the final step from reaching anchorY), allows the final step to activate
   * slightly before crossing anchorY — only once the user has scrolled at least
   * 72% through the penultimate step AND the final card is fully visible.
   */
  allowEarlyLastStep?: boolean;
}

export function computeConnectAnchorY(input: ConnectAnchorInput): number {
  const vh = Math.max(320, input.viewportHeight || 720);
  if (!input.isMobileLayout) {
    const ratio = input.desktopAnchorRatio ?? 0.42;
    return Math.round(vh * ratio);
  }
  const safeStickyBottom = Math.max(0, Math.min(vh * 0.62, input.stickyBottom || 0));
  const remaining = Math.max(80, vh - safeStickyBottom);
  const desired = safeStickyBottom + Math.max(20, Math.min(68, remaining * 0.18));
  return Math.round(Math.min(vh - 72, desired));
}

/**
 * Computes the active step (1-based) and exact 0..1 progress of every connector
 * line between consecutive step cards so each line finishes right when the next
 * step card crosses the reading anchor.
 */
export function computeScrollStepSync(
  metrics: StepCardMetric[],
  anchorY: number,
  viewportHeight?: number,
  options?: ScrollStepSyncOptions,
): ScrollStepSyncResult {
  const count = metrics.length;
  if (count === 0) {
    return { activeStep: 1, lineProgress: [] };
  }

  // Trigger slightly into each card header (first ~28px) so visual card & step circle align cleanly
  const triggerPoints = metrics.map((m) => m.top + Math.min(28, Math.max(8, m.height * 0.2)));

  let activeStep = 1;
  for (let i = 0; i < count; i += 1) {
    if (triggerPoints[i] <= anchorY) {
      activeStep = i + 1;
    }
  }

  // Optional early activation for the final step strictly on mobile/short viewports,
  // guaranteeing the penultimate step (Step 4) always retains >= 72% of its scroll zone.
  if (
    options?.allowEarlyLastStep &&
    count >= 2 &&
    typeof viewportHeight === 'number' &&
    viewportHeight > 0 &&
    activeStep === count - 1
  ) {
    const prevTrigger = triggerPoints[count - 2];
    const lastTrigger = triggerPoints[count - 1];
    const last = metrics[count - 1];
    const lastBottom = last.top + last.height;
    const span = Math.max(1, lastTrigger - prevTrigger);
    const progressToLast = (anchorY - prevTrigger) / span;
    if (progressToLast >= 0.72 && lastBottom <= viewportHeight - 16) {
      activeStep = count;
    }
  }

  const lineProgress: number[] = [];
  for (let i = 0; i < count - 1; i += 1) {
    if (activeStep > i + 1) {
      lineProgress.push(1);
      continue;
    }
    const span = Math.max(1, triggerPoints[i + 1] - triggerPoints[i]);
    const raw = (anchorY - triggerPoints[i]) / span;
    lineProgress.push(clamp01(raw));
  }

  return { activeStep, lineProgress };
}

export function computeScrollToStepTop(params: {
  currentScrollY: number;
  cardTop: number;
  anchorY: number;
  offsetPx?: number;
}): number {
  const offset = params.offsetPx ?? 16;
  return Math.max(0, Math.round(params.currentScrollY + params.cardTop - params.anchorY + offset));
}

export function hasScrollSyncChanged(
  prevStep: number,
  prevProgress: number[],
  nextStep: number,
  nextProgress: number[],
  epsilon = 0.005,
): boolean {
  if (prevStep !== nextStep) return true;
  if (prevProgress.length !== nextProgress.length) return true;
  for (let i = 0; i < prevProgress.length; i += 1) {
    if (Math.abs(prevProgress[i] - nextProgress[i]) >= epsilon) return true;
  }
  return false;
}
