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

export interface ObstacleBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type MascotLocomotion = 'idle' | 'running' | 'jumping' | 'landing';

export interface JumpSpan {
  startU: number;
  endU: number;
  peakHeight: number;
}

export interface PlannedTrajectory {
  waypoints: Point2D[];
  cumulativeLengths: number[];
  totalLength: number;
  jumpSpans: JumpSpan[];
  obstaclesDodgedCount: number;
  jumpsCount: number;
}

export interface SampledTrajectoryPoint {
  x: number;
  y: number;
  jumpHeightPx: number;
  tiltDeg: number;
  squashX: number;
  squashY: number;
  facing: 1 | -1;
  locomotion: MascotLocomotion;
  stridePhase: number;
  progress: number;
}

function easeInOutSine(t: number): number {
  const c = clamp(t, 0, 1);
  return -(Math.cos(Math.PI * c) - 1) / 2;
}

function smoothLocomotionEase(t: number): number {
  const c = clamp(t, 0, 1);
  return 0.55 * easeInOutCubic(c) + 0.45 * easeInOutSine(c);
}

function rectsOverlap(a: ObstacleBox, b: ObstacleBox, pad = 0): boolean {
  return (
    a.left - pad < b.left + b.width &&
    a.left + a.width + pad > b.left &&
    a.top - pad < b.top + b.height &&
    a.top + a.height + pad > b.top
  );
}

/**
 * Filters raw DOM element boxes into meaningful foreground obstacles the mascot
 * should steer around or jump over, removing huge page wrappers, tiny icons,
 * off-screen rects, duplicates, and the target CTA itself.
 */
export function collectRelevantObstacles(
  rawBoxes: ObstacleBox[],
  viewportW: number,
  viewportH: number,
  excludeRect?: RectBox | null,
): ObstacleBox[] {
  const maxW = viewportW * 0.72;
  const maxH = viewportH * 0.62;
  const filtered: ObstacleBox[] = [];

  for (const box of rawBoxes) {
    if (!box) continue;
    if (box.width < 28 || box.height < 20) continue;
    if (box.width > maxW || box.height > maxH) continue;
    if (
      box.left + box.width <= 4 ||
      box.top + box.height <= 4 ||
      box.left >= viewportW - 4 ||
      box.top >= viewportH - 4
    ) {
      continue;
    }
    if (excludeRect && rectsOverlap(box, excludeRect, 14)) {
      continue;
    }

    // Deduplicate near-identical overlapping rectangles
    let duplicate = false;
    for (const existing of filtered) {
      const ix1 = Math.max(box.left, existing.left);
      const iy1 = Math.max(box.top, existing.top);
      const ix2 = Math.min(box.left + box.width, existing.left + existing.width);
      const iy2 = Math.min(box.top + box.height, existing.top + existing.height);
      const iw = Math.max(0, ix2 - ix1);
      const ih = Math.max(0, iy2 - iy1);
      const interArea = iw * ih;
      if (interArea <= 0) continue;
      const boxArea = box.width * box.height;
      const existArea = existing.width * existing.height;
      const minArea = Math.min(boxArea, existArea);
      if (interArea / minArea > 0.72) {
        duplicate = true;
        break;
      }
    }

    if (!duplicate) {
      filtered.push(box);
      if (filtered.length >= 28) break;
    }
  }

  return filtered;
}

/**
 * Liang-Barsky segment-vs-AABB intersection returning entry/exit parameter
 * interval [tEnter, tExit] along segment a -> b, or null if no intersection.
 */
function segmentIntersectsRect(
  a: Point2D,
  b: Point2D,
  rect: ObstacleBox,
  pad: number,
): { tEnter: number; tExit: number } | null {
  const minX = rect.left - pad;
  const maxX = rect.left + rect.width + pad;
  const minY = rect.top - pad;
  const maxY = rect.top + rect.height + pad;

  const dx = b.x - a.x;
  const dy = b.y - a.y;

  let t0 = 0;
  let t1 = 1;

  const p = [-dx, dx, -dy, dy];
  const q = [a.x - minX, maxX - a.x, a.y - minY, maxY - a.y];

  for (let i = 0; i < 4; i += 1) {
    if (Math.abs(p[i]) < 1e-8) {
      if (q[i] < 0) return null;
    } else {
      const t = q[i] / p[i];
      if (p[i] < 0) {
        if (t > t1) return null;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return null;
        if (t < t1) t1 = t;
      }
    }
  }

  if (t0 > t1 || t1 < 0 || t0 > 1) return null;
  return { tEnter: clamp(t0, 0, 1), tExit: clamp(t1, 0, 1) };
}

function chaikinSmooth(points: Point2D[], passes: number): Point2D[] {
  let current = points;
  for (let pass = 0; pass < passes; pass += 1) {
    if (current.length <= 2) break;
    const next: Point2D[] = [current[0]];
    for (let i = 0; i < current.length - 1; i += 1) {
      const p0 = current[i];
      const p1 = current[i + 1];
      if (i > 0) {
        next.push({ x: 0.75 * p0.x + 0.25 * p1.x, y: 0.75 * p0.y + 0.25 * p1.y });
      }
      if (i < current.length - 2) {
        next.push({ x: 0.25 * p0.x + 0.75 * p1.x, y: 0.25 * p0.y + 0.75 * p1.y });
      }
    }
    next.push(current[current.length - 1]);
    current = next;
  }
  return current;
}

function buildCumulativeLengths(waypoints: Point2D[]): number[] {
  const lengths: number[] = [0];
  let acc = 0;
  for (let i = 1; i < waypoints.length; i += 1) {
    acc += Math.hypot(waypoints[i].x - waypoints[i - 1].x, waypoints[i].y - waypoints[i - 1].y);
    lengths.push(acc);
  }
  return lengths;
}

function mergeJumpSpans(spans: JumpSpan[]): JumpSpan[] {
  if (spans.length === 0) return [];
  const sorted = [...spans].sort((a, b) => a.startU - b.startU);
  const merged: JumpSpan[] = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = merged[merged.length - 1];
    const curr = sorted[i];
    if (curr.startU <= prev.endU + 0.04) {
      prev.endU = Math.max(prev.endU, curr.endU);
      prev.peakHeight = Math.max(prev.peakHeight, curr.peakHeight);
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

/**
 * Plans a smooth, obstacle-aware 2D path from `start` to `target` across the
 * live DOM layout. The mascot steers laterally around compact elements with
 * viewport clearance (`desviar`) and vaults cleanly over blocking elements with
 * parabolic jump arcs (`pular sobre`).
 */
export function planObstacleAwarePath(
  start: Point2D,
  target: Point2D,
  obstacles: ObstacleBox[],
  viewportW: number,
  viewportH: number,
): PlannedTrajectory {
  const safeW = Math.max(320, viewportW);
  const safeH = Math.max(320, viewportH);
  const dx = target.x - start.x;
  const dy = target.y - start.y;
  const straightDist = Math.hypot(dx, dy);

  if (straightDist < 12) {
    return {
      waypoints: [start, target],
      cumulativeLengths: [0, straightDist],
      totalLength: straightDist,
      jumpSpans: [],
      obstaclesDodgedCount: 0,
      jumpsCount: 0,
    };
  }

  // Unit perpendicular vector for subtle organic arc & detour projection
  const ux = dx / straightDist;
  const uy = dy / straightDist;
  const nx = -uy;
  const ny = ux;

  const clearance = 28;
  const safeMinX = 42;
  const safeMaxX = Math.max(safeMinX, safeW - 42);
  const safeMinY = 52;
  const safeMaxY = Math.max(safeMinY, safeH - 48);

  // Find obstacles intersecting the direct line between start and target
  interface HitObstacle {
    box: ObstacleBox;
    tMid: number;
    tEnter: number;
    tExit: number;
  }

  const hits: HitObstacle[] = [];
  for (const box of obstacles) {
    const hit = segmentIntersectsRect(start, target, box, clearance * 0.7);
    if (!hit) continue;
    const tMid = (hit.tEnter + hit.tExit) / 2;
    // Skip obstacles practically on top of exact start/target endpoints
    if (tMid < 0.07 || tMid > 0.93) continue;
    hits.push({ box, tMid, tEnter: hit.tEnter, tExit: hit.tExit });
  }
  hits.sort((a, b) => a.tMid - b.tMid);

  const rawWaypoints: Point2D[] = [start];
  let obstaclesDodgedCount = 0;
  let lastAcceptedT = 0.04;

  for (const hit of hits) {
    if (hit.tMid - lastAcceptedT < 0.14) continue;
    if (rawWaypoints.length >= 5) break;

    const { box, tMid } = hit;
    const linePt: Point2D = {
      x: start.x + dx * tMid,
      y: start.y + dy * tMid,
    };

    // Evaluate lateral detour candidates on all 4 sides of the obstacle
    const candidates: Point2D[] = [
      { x: linePt.x, y: box.top - clearance },
      { x: linePt.x, y: box.top + box.height + clearance },
      { x: box.left - clearance, y: linePt.y },
      { x: box.left + box.width + clearance, y: linePt.y },
    ];

    let bestDetour: Point2D | null = null;
    let bestDetourDist = Number.POSITIVE_INFINITY;

    for (const cand of candidates) {
      const inBounds =
        cand.x >= safeMinX && cand.x <= safeMaxX && cand.y >= safeMinY && cand.y <= safeMaxY;
      if (!inBounds) continue;
      const detourDist = Math.hypot(cand.x - linePt.x, cand.y - linePt.y);
      if (detourDist < bestDetourDist) {
        bestDetourDist = detourDist;
        bestDetour = cand;
      }
    }

    // Compact/offset obstacles with a clean nearby flank -> steer around them (detour)
    // Wide/tall obstacles blocking the corridor -> curve slightly & vault right over!
    const isWideBlocking = box.width > 180 && bestDetourDist > 78;
    if (bestDetour && bestDetourDist <= 115 && !isWideBlocking) {
      rawWaypoints.push(bestDetour);
      obstaclesDodgedCount += 1;
      lastAcceptedT = tMid;
    } else {
      // Vault over the obstacle: keep route near top edge of obstacle with a slight lively curve
      const lateralShift = clamp((box.height * 0.18 + 18) * (nx >= 0 ? 1 : -1), -36, 36);
      const vaultPt: Point2D = {
        x: clamp(linePt.x + nx * lateralShift, safeMinX, safeMaxX),
        y: clamp(linePt.y + ny * lateralShift, safeMinY, safeMaxY),
      };
      rawWaypoints.push(vaultPt);
      obstaclesDodgedCount += 1;
      lastAcceptedT = tMid;
    }
  }

  // If no obstacles blocked the direct path, add a graceful organic curve so motion stays lively
  if (rawWaypoints.length === 1) {
    const midX = (start.x + target.x) / 2;
    const midY = (start.y + target.y) / 2;
    const arcLift = clamp(straightDist * 0.12, 18, 72);
    const controlPt: Point2D = {
      x: clamp(midX - dy * 0.06, safeMinX, safeMaxX),
      y: clamp(midY < 130 ? midY + arcLift * 0.55 : midY - arcLift, safeMinY, safeMaxY),
    };
    rawWaypoints.push(controlPt);
  }

  rawWaypoints.push(target);

  // Smooth corners cleanly while preserving exact start and target endpoints
  const smoothed = chaikinSmooth(rawWaypoints, 2).map((pt, idx, arr) => {
    if (idx === 0 || idx === arr.length - 1) return pt;
    return {
      x: clamp(pt.x, safeMinX, safeMaxX),
      y: clamp(pt.y, safeMinY, safeMaxY),
    };
  });

  const cumulativeLengths = buildCumulativeLengths(smoothed);
  const totalLength = cumulativeLengths[cumulativeLengths.length - 1] || straightDist;

  // Scan the smoothed polyline against all obstacles to generate exact parabolic jump arcs
  // whenever the mascot vaults over or skims tightly past any DOM element.
  const rawJumpSpans: JumpSpan[] = [];
  for (const box of obstacles) {
    let minHitU = Number.POSITIVE_INFINITY;
    let maxHitU = Number.NEGATIVE_INFINITY;

    for (let i = 0; i < smoothed.length - 1; i += 1) {
      const segStart = smoothed[i];
      const segEnd = smoothed[i + 1];
      const segHit = segmentIntersectsRect(segStart, segEnd, box, 14);
      if (!segHit) continue;

      const segLen = cumulativeLengths[i + 1] - cumulativeLengths[i];
      const u0 = (cumulativeLengths[i] + segLen * segHit.tEnter) / Math.max(1, totalLength);
      const u1 = (cumulativeLengths[i] + segLen * segHit.tExit) / Math.max(1, totalLength);
      if (u0 < minHitU) minHitU = u0;
      if (u1 > maxHitU) maxHitU = u1;
    }

    if (minHitU < Number.POSITIVE_INFINITY && maxHitU > Number.NEGATIVE_INFINITY) {
      const centerU = (minHitU + maxHitU) / 2;
      if (centerU < 0.05 || centerU > 0.94) continue;
      const spanWidth = Math.max(0.18, maxHitU - minHitU + 0.08);
      const startU = clamp(centerU - spanWidth / 2, 0.04, 0.82);
      const endU = clamp(startU + spanWidth, startU + 0.14, 0.95);
      const peakHeight = clamp(34 + Math.min(box.height, 140) * 0.2, 36, 62);
      rawJumpSpans.push({ startU, endU, peakHeight });
    }
  }

  const jumpSpans = mergeJumpSpans(rawJumpSpans);

  return {
    waypoints: smoothed,
    cumulativeLengths,
    totalLength,
    jumpSpans,
    obstaclesDodgedCount: Math.max(obstaclesDodgedCount, jumpSpans.length),
    jumpsCount: jumpSpans.length,
  };
}

/**
 * Samples a planned trajectory at normalized time `rawT` (0..1) using
 * arc-length parameterization for fluid visual velocity, parabolic jump elevation,
 * dynamic squash-and-stretch, facing direction, and foot stride phase.
 */
export function samplePlannedTrajectory(
  plan: PlannedTrajectory,
  rawT: number,
  viewportH = 900,
): SampledTrajectoryPoint {
  const t = clamp(rawT, 0, 1);
  const u = smoothLocomotionEase(t);
  const { waypoints, cumulativeLengths, totalLength, jumpSpans } = plan;

  if (waypoints.length === 0) {
    return {
      x: 0,
      y: 0,
      jumpHeightPx: 0,
      tiltDeg: 0,
      squashX: 1,
      squashY: 1,
      facing: 1,
      locomotion: 'idle',
      stridePhase: 0,
      progress: t,
    };
  }

  if (waypoints.length === 1 || totalLength < 1e-4) {
    return {
      x: waypoints[0].x,
      y: waypoints[0].y,
      jumpHeightPx: 0,
      tiltDeg: 0,
      squashX: 1,
      squashY: 1,
      facing: 1,
      locomotion: 'idle',
      stridePhase: 0,
      progress: t,
    };
  }

  const targetDist = u * totalLength;
  let segIdx = 0;
  for (let i = 0; i < cumulativeLengths.length - 1; i += 1) {
    if (targetDist >= cumulativeLengths[i] && targetDist <= cumulativeLengths[i + 1]) {
      segIdx = i;
      break;
    }
    if (i === cumulativeLengths.length - 2) {
      segIdx = i;
    }
  }

  const segStartLen = cumulativeLengths[segIdx];
  const segEndLen = cumulativeLengths[segIdx + 1];
  const segSpan = Math.max(1e-5, segEndLen - segStartLen);
  const localT = clamp((targetDist - segStartLen) / segSpan, 0, 1);

  const p0 = waypoints[segIdx];
  const p1 = waypoints[segIdx + 1];
  const x = p0.x + (p1.x - p0.x) * localT;
  const y = p0.y + (p1.y - p0.y) * localT;

  const segDx = p1.x - p0.x;
  const segDy = p1.y - p0.y;
  const segMag = Math.hypot(segDx, segDy) || 1;
  const dirX = segDx / segMag;
  const facing: 1 | -1 = dirX >= -0.05 ? 1 : -1;

  // Continuous stride phase driven by actual distance covered (pixels per step)
  const stridePhase = targetDist / 13.5;

  if (t <= 0.001 || t >= 0.999) {
    return {
      x: t >= 0.999 ? waypoints[waypoints.length - 1].x : waypoints[0].x,
      y: t >= 0.999 ? waypoints[waypoints.length - 1].y : waypoints[0].y,
      jumpHeightPx: 0,
      tiltDeg: 0,
      squashX: 1,
      squashY: 1,
      facing,
      locomotion: 'idle',
      stridePhase,
      progress: t,
    };
  }

  // Evaluate jump arcs and landing recovery
  let jumpHeightPx = 0;
  let locomotion: MascotLocomotion = 'running';
  let squashX = 1;
  let squashY = 1;
  let jumpTiltBonus = 0;

  let activeSpan: JumpSpan | null = null;
  let recentLandingProgress = -1;

  for (const span of jumpSpans) {
    if (u >= span.startU && u <= span.endU) {
      activeSpan = span;
      break;
    }
    if (u > span.endU && u <= span.endU + 0.055) {
      recentLandingProgress = (u - span.endU) / 0.055;
    }
  }

  if (activeSpan) {
    const p = clamp((u - activeSpan.startU) / Math.max(1e-4, activeSpan.endU - activeSpan.startU), 0, 1);
    const maxSafeLift = Math.max(14, Math.min(activeSpan.peakHeight, y - 34));
    jumpHeightPx = Math.sin(p * Math.PI) * maxSafeLift;

    if (p < 0.16) {
      // Spring takeoff stretch
      const k = Math.sin((p / 0.16) * (Math.PI / 2));
      locomotion = 'jumping';
      squashX = 1 - 0.08 * k;
      squashY = 1 + 0.1 * k;
      jumpTiltBonus = -facing * 5 * k;
    } else if (p <= 0.84) {
      // Mid-air vault pose
      locomotion = 'jumping';
      squashX = 0.95;
      squashY = 1.06;
      jumpTiltBonus = facing * (p - 0.5) * 14;
    } else {
      // Touchdown squash
      const k = (p - 0.84) / 0.16;
      locomotion = 'landing';
      squashX = 1 + 0.12 * k;
      squashY = 1 - 0.11 * k;
      jumpTiltBonus = facing * 4 * (1 - k);
    }
  } else if (recentLandingProgress >= 0) {
    const recover = 1 - recentLandingProgress;
    locomotion = 'landing';
    squashX = 1 + 0.09 * recover;
    squashY = 1 - 0.08 * recover;
  } else {
    // Grounded rhythmic foot-stride bounce
    locomotion = 'running';
    const hop = Math.abs(Math.sin(stridePhase));
    jumpHeightPx = hop * 4.5;
    squashX = 1 + (0.5 - hop) * 0.05;
    squashY = 1 - (0.5 - hop) * 0.05;
  }

  // Clamp elevation cleanly within top of viewport
  const maxHeightAboveFloor = Math.max(0, Math.min(viewportH - 40, y - 28));
  jumpHeightPx = clamp(jumpHeightPx, 0, Math.max(jumpHeightPx > 0 ? 12 : 0, maxHeightAboveFloor));

  const speedEnvelope = Math.sin(t * Math.PI);
  const baseLean = dirX * 11.5 * speedEnvelope;
  const tiltDeg = Math.round(clamp(baseLean + jumpTiltBonus, -16, 16) * 10) / 10;

  return {
    x,
    y,
    jumpHeightPx: Math.round(jumpHeightPx * 100) / 100,
    tiltDeg,
    squashX: Math.round(squashX * 1000) / 1000,
    squashY: Math.round(squashY * 1000) / 1000,
    facing,
    locomotion,
    stridePhase,
    progress: t,
  };
}

/**
 * Computes a natural drag duration proportional to the planned path length
 * so short drags stay crisp and longer obstacle-course runs stay readable.
 */
export function computeDragDurationMs(totalLength: number, reducedMotion: boolean): number {
  if (reducedMotion) return 320;
  return Math.round(clamp(totalLength * 1.15, 760, 1400));
}

