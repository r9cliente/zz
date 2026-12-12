export interface Point2D {
  x: number;
  y: number;
}

export interface RectBox {
  left: number;
  top: number;
  width: number;
  height: number;
  priority?: number;
}

export interface MascotTriggerContext {
  triggerType: 'contextmenu' | 'longpress';
  tagName: string;
  isContentEditable: boolean;
  insideInteractiveControl: boolean;
  insideVideoShield: boolean;
}

export type MascotKind = 'green' | 'orange';

export function clamp(value: number, min: number, max: number): number {
  if (min > max) return min;
  return Math.max(min, Math.min(max, value));
}

export function easeOutCubic(t: number): number {
  const clamped = clamp(t, 0, 1);
  return 1 - Math.pow(1 - clamped, 3);
}

export function easeInOutCubic(t: number): number {
  const clamped = clamp(t, 0, 1);
  return clamped < 0.5
    ? 4 * clamped * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

/**
 * Picks an off-edge entry coordinate so the mascot visibly swoops in from
 * the nearest clear edge of the viewport directly toward the visitor's cursor.
 */
export function pickMascotStartPoint(
  cursorX: number,
  cursorY: number,
  viewportW: number,
  viewportH: number,
  margin = 76,
): Point2D {
  const safeW = Math.max(320, viewportW);
  const safeH = Math.max(320, viewportH);
  const x = clamp(cursorX, 0, safeW);
  const y = clamp(cursorY, 0, safeH);

  const distLeft = x;
  const distRight = safeW - x;
  const distTop = y;
  const distBottom = safeH - y;

  const minDist = Math.min(distLeft, distRight, distTop, distBottom);

  if (minDist === distRight) {
    return { x: safeW + margin, y: clamp(y - 40, 64, safeH - 64) };
  }
  if (minDist === distLeft) {
    return { x: -margin, y: clamp(y - 40, 64, safeH - 64) };
  }
  if (minDist === distTop) {
    return { x: clamp(x + 60, 64, safeW - 64), y: -margin };
  }
  return { x: clamp(x + 60, 64, safeW - 64), y: safeH + margin };
}

/**
 * Computes a smooth, lively curved arc from start (visitor cursor) to target
 * ("Começar Agora" button center) along with a subtle tilt angle.
 */
export function computeDragBezierPoint(
  rawT: number,
  start: Point2D,
  target: Point2D,
): { x: number; y: number; tiltDeg: number } {
  const t = easeInOutCubic(rawT);
  const dx = target.x - start.x;
  const dy = target.y - start.y;
  const dist = Math.hypot(dx, dy);

  // Subtle upward/sideways playful arc proportional to travel distance
  const arcLift = clamp(dist * 0.16, 24, 110);
  const midX = (start.x + target.x) / 2;
  const midY = (start.y + target.y) / 2;

  // Lift arc slightly upward (or downward if already very close to top bar)
  const controlX = midX - dy * 0.08;
  const controlY = midY < 130 ? midY + arcLift * 0.6 : midY - arcLift;

  const inv = 1 - t;
  const x = inv * inv * start.x + 2 * inv * t * controlX + t * t * target.x;
  const y = inv * inv * start.y + 2 * inv * t * controlY + t * t * target.y;

  // Tangent direction for subtle mascot lean (-16deg .. +16deg)
  const tangentX = 2 * inv * (controlX - start.x) + 2 * t * (target.x - controlX);
  const leanFactor = clamp(tangentX / Math.max(120, dist || 120), -1, 1);
  const tiltDeg = Math.round(leanFactor * 14 * Math.sin(t * Math.PI) * 10) / 10;

  return { x, y, tiltDeg };
}

/**
 * Selects the best visible "Começar Agora" CTA candidate currently in viewport.
 * Prefers buttons completely inside the viewport with highest explicit priority
 * (e.g. sticky topbar "Começar Agora >"), breaking ties by shortest distance.
 */
export function selectBestCtaTarget(
  candidates: RectBox[],
  viewportW: number,
  viewportH: number,
  cursor: Point2D,
): { index: number; center: Point2D } | null {
  if (candidates.length === 0) return null;

  let bestIdx = -1;
  let bestScore = Number.NEGATIVE_INFINITY;
  let bestCenter: Point2D = { x: viewportW - 110, y: 32 };

  for (let i = 0; i < candidates.length; i += 1) {
    const box = candidates[i];
    if (!box || box.width <= 0 || box.height <= 0) continue;

    const cx = box.left + box.width / 2;
    const cy = box.top + box.height / 2;

    const fullyVisible =
      box.left >= 0 &&
      box.top >= 0 &&
      box.left + box.width <= viewportW &&
      box.top + box.height <= viewportH;

    const partiallyVisible =
      box.left + box.width > 0 &&
      box.top + box.height > 0 &&
      box.left < viewportW &&
      box.top < viewportH;

    if (!partiallyVisible) continue;

    const dist = Math.hypot(cx - cursor.x, cy - cursor.y);
    const visibilityBonus = fullyVisible ? 10_000 : 2_000;
    const priorityBonus = (box.priority ?? 0) * 500;
    // Prefer a button at least slightly away from the cursor so the drag is fun,
    // while still preferring nearer buttons when multiple are visible.
    const distancePenalty = dist * 0.4;
    const score = visibilityBonus + priorityBonus - distancePenalty;

    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
      bestCenter = {
        x: clamp(cx, 24, Math.max(24, viewportW - 24)),
        y: clamp(cy, 20, Math.max(20, viewportH - 20)),
      };
    }
  }

  if (bestIdx === -1) return null;
  return { index: bestIdx, center: bestCenter };
}

/**
 * Determines whether a right-click or long-press event should be ignored by the
 * mascot guide so normal form input editing and button clicking stay frictionless.
 */
export function shouldIgnoreMascotTrigger(ctx: MascotTriggerContext): boolean {
  const tag = ctx.tagName.toUpperCase();
  const isEditable =
    ctx.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

  if (isEditable) return true;

  // On video shields, BOTH right-click and long-press ALWAYS summon the mascot
  if (ctx.insideVideoShield) return false;

  // On right-click anywhere else on the page (non-editable), always summon the mascot
  if (ctx.triggerType === 'contextmenu') return false;

  // On long-press, avoid hijacking normal clicks/holds on buttons, links, or form controls
  return ctx.insideInteractiveControl;
}

/**
 * Computes a safe viewport position for the mascot + speech bubble once it arrives
 * at the CTA button so it never clips outside the right/top edge of the screen.
 */
export function computeArrivalRestPosition(
  ctaCenter: Point2D,
  viewportW: number,
  viewportH: number,
): { mascotX: number; mascotY: number; bubbleAlign: 'left' | 'right' } {
  const nearRight = ctaCenter.x > viewportW - 210;
  const nearTop = ctaCenter.y < 110;

  const mascotX = clamp(
    nearRight ? ctaCenter.x - 92 : ctaCenter.x + 84,
    56,
    Math.max(56, viewportW - 56),
  );
  const mascotY = clamp(
    nearTop ? ctaCenter.y + 52 : ctaCenter.y - 44,
    56,
    Math.max(56, viewportH - 56),
  );

  return {
    mascotX,
    mascotY,
    bubbleAlign: mascotX > viewportW * 0.58 ? 'left' : 'right',
  };
}
