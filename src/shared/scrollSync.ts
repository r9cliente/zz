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
export function computeConnectAnchorY(input: ConnectAnchorInput): number {
  const vh = Math.max(320, input.viewportHeight || 720);
  if (!input.isMobileLayout) {
    const ratio = input.desktopAnchorRatio ?? 0.42;
    return Math.round(vh * ratio);
  }
  const safeStickyBottom = Math.max(0, Math.min(vh * 0.72, input.stickyBottom || 0));
  const remaining = Math.max(80, vh - safeStickyBottom);
  const desired = safeStickyBottom + Math.max(20, Math.min(72, remaining * 0.2));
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
): ScrollStepSyncResult {
  const count = metrics.length;
  if (count === 0) {
    return { activeStep: 1, lineProgress: [] };
  }

  // Trigger slightly into each card header (first ~24px) so visual card & step circle align cleanly
  const triggerPoints = metrics.map((m) => m.top + Math.min(28, Math.max(8, m.height * 0.2)));

  let activeStep = 1;
  for (let i = 0; i < count; i += 1) {
    if (triggerPoints[i] <= anchorY) {
      activeStep = i + 1;
    }
  }

  // On short/mobile viewports, ensure the final step activates cleanly once its
  // card sits well inside the visible zone below the sticky preview.
  if (count >= 2 && typeof viewportHeight === 'number' && viewportHeight > 0) {
    const last = metrics[count - 1];
    const lastBottom = last.top + last.height;
    const prevTop = metrics[count - 2].top;
    if (
      prevTop <= anchorY &&
      lastBottom <= viewportHeight - 12 &&
      last.top <= anchorY + Math.max(84, (viewportHeight - anchorY) * 0.45)
    ) {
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
