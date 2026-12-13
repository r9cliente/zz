import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clamp,
  collectRelevantObstacles,
  computeArrivalRestPosition,
  computeDragDurationMs,
  pickMascotStartPoint,
  planObstacleAwarePath,
  samplePlannedTrajectory,
  selectBestCtaTarget,
  shouldIgnoreMascotTrigger,
  type MascotKind,
  type MascotLocomotion,
  type ObstacleBox,
  type Point2D,
  type RectBox,
} from '../../shared/mascotGuide';
import { GreenMascot, OrangeMascot } from './BrandMascots';

type GuidePhase = 'idle' | 'charging' | 'approaching' | 'grabbing' | 'dragging' | 'arrived';

export interface MascotArrivalInfo {
  targetButtonId: string;
  targetLabel: string;
  targetSectionId: string;
  mascotKind: MascotKind;
  gesture: 'contextmenu' | 'longpress';
}

interface MascotCursorGuideProps {
  /** Pause mascot triggers while an overlay/modal popover is open */
  disabled?: boolean;
  /** Fired automatically when the mascot finishes dragging the cursor onto the CTA button */
  onMascotArrived?: (info: MascotArrivalInfo) => void;
  /** Optional callback if visitor clicks the mascot's arrival prompt bubble */
  onActivateCta?: (info?: MascotArrivalInfo) => void;
}

const LONG_PRESS_MS = 380;
const CHARGE_RING_DELAY_MS = 110;
const MOVE_CANCEL_PX = 18;

const OBSTACLE_SELECTOR =
  'h1, h2, h3, button, article, figure, img, video, [data-video-shield="true"], [role="tablist"], form';

const CTA_HIGHLIGHT_CLASSES = [
  'ring-4',
  'ring-emerald-400/80',
  'ring-offset-2',
  'scale-[1.04]',
  'shadow-lg',
  'shadow-emerald-500/30',
];

function isInteractiveAncestor(target: Element | null): boolean {
  if (!target) return false;
  return Boolean(
    target.closest(
      'button, a, input, textarea, select, label, [role="button"], [role="tab"], [data-mascot-ignore="true"]',
    ),
  );
}

function scanViewportObstacles(
  viewportW: number,
  viewportH: number,
  targetEl: HTMLElement | null,
): ObstacleBox[] {
  const targetRect: RectBox | null = targetEl
    ? (() => {
        const r = targetEl.getBoundingClientRect();
        return { left: r.left, top: r.top, width: r.width, height: r.height };
      })()
    : null;

  const nodes = document.querySelectorAll<HTMLElement>(OBSTACLE_SELECTOR);
  const rawBoxes: ObstacleBox[] = [];

  for (let i = 0; i < nodes.length; i += 1) {
    const el = nodes[i];
    if (el === targetEl) continue;
    if (el.closest('[data-testid="mascot-cursor-guide"]')) continue;
    if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') continue;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    rawBoxes.push({
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
    });
  }

  return collectRelevantObstacles(rawBoxes, viewportW, viewportH, targetRect);
}

/**
 * Interactive mascot guide mounted on public landing & niche sales pages.
 * Whenever a visitor right-clicks (anywhere non-editable, including videos) or
 * presses and holds, Verdinho or Laranjinha runs in on animated little feet,
 * dodges and vaults over real page elements, grabs the cursor, and drags it
 * smoothly straight onto the "Começar Agora >" button.
 */
export function MascotCursorGuide({
  disabled = false,
  onMascotArrived,
  onActivateCta,
}: MascotCursorGuideProps) {
  const [phase, setPhase] = useState<GuidePhase>('idle');
  const [mascotKind, setMascotKind] = useState<MascotKind>('green');
  const [locomotion, setLocomotion] = useState<MascotLocomotion>('idle');
  const [chargeOrigin, setChargeOrigin] = useState<Point2D | null>(null);
  const [bubbleAlign, setBubbleAlign] = useState<'left' | 'right'>('left');
  const [routeStats, setRouteStats] = useState({ dodged: 0, jumps: 0 });

  const overlayGroupRef = useRef<HTMLDivElement | null>(null);
  const mascotSpriteRef = useRef<HTMLDivElement | null>(null);
  const floorShadowRef = useRef<HTMLDivElement | null>(null);
  const cursorGraphicRef = useRef<HTMLDivElement | null>(null);
  const tetherPathRef = useRef<SVGPathElement | null>(null);

  const mascotFlipRef = useRef<MascotKind>('green');
  const rafRef = useRef<number | null>(null);
  const stallGuardRef = useRef<number | null>(null);
  const arrivalTriggerTimerRef = useRef<number | null>(null);
  const dismissTimerRef = useRef<number | null>(null);
  const highlightedElRef = useRef<HTMLElement | null>(null);
  const phaseRef = useRef<GuidePhase>('idle');
  const locomotionRef = useRef<MascotLocomotion>('idle');
  const disabledRef = useRef<boolean>(disabled);
  disabledRef.current = disabled;
  const onMascotArrivedRef = useRef(onMascotArrived);
  onMascotArrivedRef.current = onMascotArrived;
  const activeArrivalInfoRef = useRef<MascotArrivalInfo | null>(null);

  const setLocomotionSmooth = useCallback((next: MascotLocomotion) => {
    if (locomotionRef.current !== next) {
      locomotionRef.current = next;
      setLocomotion(next);
    }
  }, []);

  const clearTargetHighlight = useCallback(() => {
    const el = highlightedElRef.current;
    if (el) {
      el.classList.remove(...CTA_HIGHLIGHT_CLASSES);
      highlightedElRef.current = null;
    }
  }, []);

  const restoreSystemCursor = useCallback(() => {
    document.documentElement.classList.remove('cursor-none');
    document.body.classList.remove('cursor-none');
  }, []);

  const clearAnimationLoops = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (stallGuardRef.current !== null) {
      window.clearTimeout(stallGuardRef.current);
      stallGuardRef.current = null;
    }
    if (arrivalTriggerTimerRef.current !== null) {
      window.clearTimeout(arrivalTriggerTimerRef.current);
      arrivalTriggerTimerRef.current = null;
    }
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
  }, []);

  const stopAnimation = useCallback(() => {
    clearAnimationLoops();
    restoreSystemCursor();
    clearTargetHighlight();
    phaseRef.current = 'idle';
    locomotionRef.current = 'idle';
    setPhase('idle');
    setLocomotion('idle');
    setChargeOrigin(null);
    if (tetherPathRef.current) {
      tetherPathRef.current.setAttribute('d', '');
    }
  }, [clearAnimationLoops, clearTargetHighlight, restoreSystemCursor]);

  const applyFrameTransform = useCallback(
    (
      mascotX: number,
      mascotY: number,
      jumpHeightPx: number,
      tiltDeg: number,
      squashX: number,
      squashY: number,
      cursorX: number,
      cursorY: number,
      showTether: boolean,
    ) => {
      const elevatedY = mascotY - jumpHeightPx;
      const group = overlayGroupRef.current;
      if (group) {
        group.style.transform = `translate3d(${mascotX.toFixed(2)}px, ${elevatedY.toFixed(2)}px, 0)`;
        group.style.opacity = '1';
      }

      const sprite = mascotSpriteRef.current;
      if (sprite) {
        sprite.style.transform = `rotate(${tiltDeg.toFixed(2)}deg) scale(${squashX.toFixed(3)}, ${squashY.toFixed(3)})`;
      }

      const shadow = floorShadowRef.current;
      if (shadow) {
        const shadowScale = clamp(1 - jumpHeightPx / 92, 0.42, 1);
        const shadowOpacity = clamp(0.28 - jumpHeightPx / 240, 0.08, 0.28);
        shadow.style.transform = `translate3d(${mascotX.toFixed(2)}px, ${(mascotY + 28).toFixed(2)}px, 0) scale(${shadowScale.toFixed(3)}, ${(shadowScale * 0.85).toFixed(3)})`;
        shadow.style.opacity = shadowOpacity.toFixed(3);
      }

      const cursorNode = cursorGraphicRef.current;
      if (cursorNode) {
        cursorNode.style.transform = `translate3d(${cursorX.toFixed(2)}px, ${cursorY.toFixed(2)}px, 0)`;
        cursorNode.style.opacity = '1';
      }

      const tether = tetherPathRef.current;
      if (tether) {
        if (showTether) {
          const midX = (mascotX + cursorX) / 2;
          const midY = (elevatedY + cursorY) / 2 + 12;
          tether.setAttribute(
            'd',
            `M ${mascotX.toFixed(1)} ${(elevatedY + 4).toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${cursorX.toFixed(1)} ${cursorY.toFixed(1)}`,
          );
        } else {
          tether.setAttribute('d', '');
        }
      }
    },
    [],
  );

  const launchMascotDrag = useCallback(
    (originX: number, originY: number, gesture: 'contextmenu' | 'longpress') => {
      if (disabledRef.current) return;
      clearAnimationLoops();
      clearTargetHighlight();

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const cursorOrigin: Point2D = {
        x: clamp(originX, 24, Math.max(24, vw - 24)),
        y: clamp(originY, 24, Math.max(24, vh - 24)),
      };

      // Locate all Começar Agora CTA candidates on the page
      const ctaNodes = Array.from(
        document.querySelectorAll<HTMLElement>('[data-mascot-cta="comecar-agora"]'),
      );
      const candidates = ctaNodes.map((node) => {
        const rect = node.getBoundingClientRect();
        const priority = Number(node.getAttribute('data-mascot-cta-priority') ?? '1');
        return {
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
          priority,
        };
      });

      const picked = selectBestCtaTarget(candidates, vw, vh, cursorOrigin);
      const targetEl = picked ? ctaNodes[picked.index] ?? null : null;
      const targetCenter: Point2D = picked
        ? picked.center
        : { x: Math.max(120, vw - 110), y: 32 };

      // Scan visible page elements as obstacles to dodge & vault over
      const obstacles = scanViewportObstacles(vw, vh, targetEl);

      // Alternate between Verdinho (leads first) and Laranjinha
      const nextMascot: MascotKind = mascotFlipRef.current;
      mascotFlipRef.current = nextMascot === 'green' ? 'orange' : 'green';
      setMascotKind(nextMascot);

      const startPt = pickMascotStartPoint(cursorOrigin.x, cursorOrigin.y, vw, vh);
      const approachTarget: Point2D = {
        x: clamp(cursorOrigin.x + (cursorOrigin.x > vw - 140 ? -36 : 30), 36, Math.max(36, vw - 36)),
        y: clamp(cursorOrigin.y + 14, 48, Math.max(48, vh - 48)),
      };
      const arrivalRest = computeArrivalRestPosition(targetCenter, vw, vh);
      setBubbleAlign(arrivalRest.bubbleAlign);
      setChargeOrigin(null);

      const reducedMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const approachPlan = planObstacleAwarePath(startPt, approachTarget, obstacles, vw, vh);
      const dragPlan = planObstacleAwarePath(cursorOrigin, targetCenter, obstacles, vw, vh);

      setRouteStats({
        dodged: approachPlan.obstaclesDodgedCount + dragPlan.obstaclesDodgedCount,
        jumps: approachPlan.jumpsCount + dragPlan.jumpsCount,
      });

      const approachMs = reducedMotion
        ? 160
        : Math.round(clamp(approachPlan.totalLength * 0.85, 340, 580));
      const grabMs = reducedMotion ? 80 : 145;
      const dragMs = computeDragDurationMs(dragPlan.totalLength, reducedMotion);
      const totalMs = approachMs + grabMs + dragMs;

      phaseRef.current = 'approaching';
      setPhase('approaching');
      setLocomotionSmooth('running');

      const startedAt = performance.now();
      let highlighted = false;
      let finished = false;

      const completeArrival = () => {
        if (finished) return;
        finished = true;
        clearAnimationLoops();
        restoreSystemCursor();
        if (!highlighted && targetEl) {
          targetEl.classList.add(...CTA_HIGHLIGHT_CLASSES);
          highlightedElRef.current = targetEl;
        }
        applyFrameTransform(
          arrivalRest.mascotX,
          arrivalRest.mascotY,
          0,
          0,
          1,
          1,
          targetCenter.x,
          targetCenter.y,
          false,
        );
        phaseRef.current = 'arrived';
        setPhase('arrived');
        setLocomotionSmooth('idle');

        const arrivalInfo: MascotArrivalInfo = {
          targetButtonId:
            targetEl?.getAttribute('data-track-id') || 'cta-header-comecar-agora',
          targetLabel:
            targetEl?.textContent?.replace(/\s+/g, ' ').trim() || 'Começar Agora',
          targetSectionId:
            targetEl?.closest<HTMLElement>('section[id]')?.id || 'header',
          mascotKind: nextMascot,
          gesture,
        };
        activeArrivalInfoRef.current = arrivalInfo;

        if (onMascotArrivedRef.current) {
          arrivalTriggerTimerRef.current = window.setTimeout(() => {
            onMascotArrivedRef.current?.(arrivalInfo);
          }, 220);
        }

        dismissTimerRef.current = window.setTimeout(
          () => {
            stopAnimation();
          },
          onMascotArrivedRef.current ? 1150 : 2100,
        );
      };

      const renderFrame = (now: number) => {
        if (finished) return;
        const elapsed = now - startedAt;

        if (elapsed < approachMs) {
          const sample = samplePlannedTrajectory(approachPlan, elapsed / approachMs, vh);
          setLocomotionSmooth(sample.locomotion === 'idle' ? 'running' : sample.locomotion);
          applyFrameTransform(
            sample.x,
            sample.y,
            reducedMotion ? 0 : sample.jumpHeightPx,
            reducedMotion ? 0 : sample.tiltDeg,
            reducedMotion ? 1 : sample.squashX,
            reducedMotion ? 1 : sample.squashY,
            cursorOrigin.x,
            cursorOrigin.y,
            false,
          );
          rafRef.current = window.requestAnimationFrame(renderFrame);
          return;
        }

        if (elapsed < approachMs + grabMs) {
          if (phaseRef.current !== 'grabbing') {
            phaseRef.current = 'grabbing';
            setPhase('grabbing');
            setLocomotionSmooth('landing');
            document.documentElement.classList.add('cursor-none');
            document.body.classList.add('cursor-none');
          }
          const grabT = clamp((elapsed - approachMs) / grabMs, 0, 1);
          const pulse = Math.sin(grabT * Math.PI);
          applyFrameTransform(
            approachTarget.x,
            approachTarget.y,
            pulse * 5,
            -7 * pulse,
            1 + 0.1 * pulse,
            1 - 0.08 * pulse,
            cursorOrigin.x,
            cursorOrigin.y,
            true,
          );
          rafRef.current = window.requestAnimationFrame(renderFrame);
          return;
        }

        if (elapsed < totalMs) {
          if (phaseRef.current !== 'dragging') {
            phaseRef.current = 'dragging';
            setPhase('dragging');
          }
          const dragT = clamp((elapsed - approachMs - grabMs) / dragMs, 0, 1);
          const sample = samplePlannedTrajectory(dragPlan, dragT, vh);
          setLocomotionSmooth(sample.locomotion === 'idle' ? 'running' : sample.locomotion);

          // Keep mascot snug beside the grabbed pointer tip without clipping edges
          const mascotOffsetX = sample.x > vw - 145 ? -44 : 32;
          const mascotOffsetY = sample.y < 86 ? 34 : 14;
          const mascotX = clamp(sample.x + mascotOffsetX, 34, Math.max(34, vw - 34));
          const mascotY = clamp(sample.y + mascotOffsetY, 44, Math.max(44, vh - 40));

          applyFrameTransform(
            mascotX,
            mascotY,
            reducedMotion ? 0 : sample.jumpHeightPx,
            reducedMotion ? 0 : sample.tiltDeg,
            reducedMotion ? 1 : sample.squashX,
            reducedMotion ? 1 : sample.squashY,
            sample.x,
            sample.y,
            true,
          );

          if (!highlighted && dragT >= 0.72 && targetEl) {
            highlighted = true;
            targetEl.classList.add(...CTA_HIGHLIGHT_CLASSES);
            highlightedElRef.current = targetEl;
          }
          rafRef.current = window.requestAnimationFrame(renderFrame);
          return;
        }

        completeArrival();
      };

      // Passive safety guard only if rAF is throttled in a hidden tab
      stallGuardRef.current = window.setTimeout(completeArrival, totalMs + 280);
      rafRef.current = window.requestAnimationFrame(renderFrame);
    },
    [
      applyFrameTransform,
      clearAnimationLoops,
      clearTargetHighlight,
      restoreSystemCursor,
      setLocomotionSmooth,
      stopAnimation,
    ],
  );

  useEffect(() => {
    let holdTimer: number | null = null;
    let chargeTimer: number | null = null;
    let holdStart: Point2D | null = null;

    const clearHoldTimers = () => {
      if (holdTimer !== null) {
        window.clearTimeout(holdTimer);
        holdTimer = null;
      }
      if (chargeTimer !== null) {
        window.clearTimeout(chargeTimer);
        chargeTimer = null;
      }
      holdStart = null;
      if (phaseRef.current === 'charging') {
        phaseRef.current = 'idle';
        setPhase('idle');
        setChargeOrigin(null);
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      if (disabledRef.current) return;
      const target = e.target instanceof Element ? e.target : null;
      const htmlTarget = e.target instanceof HTMLElement ? e.target : null;
      const insideVideoShield = Boolean(
        target?.closest('[data-video-shield="true"], [data-video-locked="true"]'),
      );

      const ignored = shouldIgnoreMascotTrigger({
        triggerType: 'contextmenu',
        tagName: target?.tagName ?? 'BODY',
        isContentEditable: Boolean(htmlTarget?.isContentEditable),
        insideInteractiveControl: isInteractiveAncestor(target),
        insideVideoShield,
      });

      if (ignored) return;

      e.preventDefault();
      clearHoldTimers();
      launchMascotDrag(e.clientX, e.clientY, 'contextmenu');
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (disabledRef.current) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      if (phaseRef.current === 'arrived') {
        const targetEl = e.target instanceof Element ? e.target : null;
        if (!targetEl?.closest('[data-testid="mascot-cursor-guide"]')) {
          stopAnimation();
        }
      }

      const target = e.target instanceof Element ? e.target : null;
      const htmlTarget = e.target instanceof HTMLElement ? e.target : null;
      const insideVideoShield = Boolean(target?.closest('[data-video-shield="true"]'));

      const ignored = shouldIgnoreMascotTrigger({
        triggerType: 'longpress',
        tagName: target?.tagName ?? 'BODY',
        isContentEditable: Boolean(htmlTarget?.isContentEditable),
        insideInteractiveControl: isInteractiveAncestor(target),
        insideVideoShield,
      });

      if (ignored) return;

      clearHoldTimers();
      holdStart = { x: e.clientX, y: e.clientY };

      chargeTimer = window.setTimeout(() => {
        if (!holdStart) return;
        phaseRef.current = 'charging';
        setPhase('charging');
        setChargeOrigin(holdStart);
      }, CHARGE_RING_DELAY_MS);

      holdTimer = window.setTimeout(() => {
        if (!holdStart) return;
        const { x, y } = holdStart;
        clearHoldTimers();
        launchMascotDrag(x, y, 'longpress');
      }, LONG_PRESS_MS);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!holdStart) return;
      if (Math.hypot(e.clientX - holdStart.x, e.clientY - holdStart.y) > MOVE_CANCEL_PX) {
        clearHoldTimers();
      }
    };

    const handlePointerEnd = () => {
      clearHoldTimers();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && phaseRef.current !== 'idle') {
        clearHoldTimers();
        stopAnimation();
      }
    };

    const handleBlur = () => {
      clearHoldTimers();
      if (phaseRef.current !== 'idle') {
        stopAnimation();
      }
    };

    window.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('blur', handleBlur);

    return () => {
      clearHoldTimers();
      stopAnimation();
      window.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('blur', handleBlur);
    };
  }, [launchMascotDrag, stopAnimation]);

  const isActive =
    phase === 'approaching' || phase === 'grabbing' || phase === 'dragging' || phase === 'arrived';

  const bubbleCopy =
    phase === 'arrived'
      ? mascotKind === 'green'
        ? 'Comece por aqui!'
        : 'Clique em Começar Agora!'
      : mascotKind === 'green'
        ? 'Vem comigo!'
        : 'Opa! É por aqui!';

  return (
    <div
      data-testid="mascot-cursor-guide"
      data-phase={phase}
      data-mascot={mascotKind}
      data-locomotion={locomotion}
      data-obstacles-dodged={routeStats.dodged}
      data-jumps-planned={routeStats.jumps}
      aria-live="polite"
      className="pointer-events-none fixed inset-0 z-[90] overflow-hidden select-none"
    >
      {/* Smooth SVG radial progress ring while press-and-hold charges */}
      {phase === 'charging' && chargeOrigin && (
        <div
          aria-hidden="true"
          style={{
            transform: `translate3d(${(chargeOrigin.x - 22).toFixed(1)}px, ${(chargeOrigin.y - 22).toFixed(1)}px, 0)`,
          }}
          className="fixed left-0 top-0 w-11 h-11 will-change-transform"
        >
          <svg width="44" height="44" viewBox="0 0 44 44" className="-rotate-90 drop-shadow-xs">
            <circle
              cx="22"
              cy="22"
              r="18"
              fill="rgba(16, 185, 129, 0.1)"
              stroke="rgba(16, 185, 129, 0.28)"
              strokeWidth="3"
            />
            <circle
              cx="22"
              cy="22"
              r="18"
              fill="none"
              stroke="#10b981"
              strokeWidth="3.2"
              strokeLinecap="round"
              className="mascot-charge-ring-progress"
            />
            <circle cx="22" cy="22" r="3.2" fill="#10b981" />
          </svg>
        </div>
      )}

      {/* Subtle elastic pull tether connecting mascot to grabbed pointer during drag */}
      {isActive && (
        <svg
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 w-full h-full overflow-visible"
        >
          <path
            ref={tetherPathRef}
            fill="none"
            stroke={mascotKind === 'green' ? 'rgba(16, 185, 129, 0.55)' : 'rgba(249, 115, 22, 0.55)'}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeDasharray="4 4"
          />
        </svg>
      )}

      {/* Synthetic grabbed pointer cursor dragged smoothly to Começar Agora > */}
      {isActive && (
        <div
          ref={cursorGraphicRef}
          aria-hidden="true"
          className="fixed left-0 top-0 -ml-1 -mt-1 opacity-0 will-change-transform"
        >
          <span className="relative block">
            {phase === 'grabbing' && (
              <span className="absolute -inset-2 rounded-full bg-emerald-400/35 animate-ping" />
            )}
            <svg
              width="26"
              height="26"
              viewBox="0 0 24 24"
              fill="none"
              className="drop-shadow-[0_3px_6px_rgba(15,23,42,0.35)]"
            >
              <path
                d="M4.5 3.2L19.2 11.4L12.6 13.3L9.8 19.6L4.5 3.2Z"
                fill="#0F172A"
                stroke="#FFFFFF"
                strokeWidth="2"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        </div>
      )}

      {/* Dynamic floor shadow anchored to the route plane (shrinks & softens on obstacle jumps) */}
      {isActive && (
        <div
          ref={floorShadowRef}
          aria-hidden="true"
          className="fixed left-0 top-0 -ml-6 -mt-1.5 w-12 h-3 rounded-full bg-slate-950/80 blur-[2px] opacity-0 will-change-transform"
        />
      )}

      {/* Animated Brand Mascot on animated little feet (no circular badge) + playful speech bubble */}
      {isActive && (
        <div
          ref={overlayGroupRef}
          className="fixed left-0 top-0 w-[62px] h-[62px] -ml-[31px] -mt-[31px] opacity-0 will-change-transform"
        >
          <div className="relative w-full h-full flex items-center justify-center">
            <button
              type="button"
              onClick={() => {
                const info = activeArrivalInfoRef.current ?? undefined;
                stopAnimation();
                onActivateCta?.(info);
              }}
              className={`${
                phase === 'arrived' ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
              } absolute top-1/2 -translate-y-1/2 ${
                bubbleAlign === 'left' ? 'right-full mr-2.5' : 'left-full ml-2.5'
              } px-3 py-1.5 rounded-xl bg-slate-950/92 text-white text-xs font-semibold shadow-lg border border-white/15 whitespace-nowrap transition-transform hover:scale-105`}
            >
              {bubbleCopy}
            </button>

            <div
              ref={mascotSpriteRef}
              className="relative will-change-transform drop-shadow-[0_6px_12px_rgba(15,23,42,0.18)]"
            >
              {mascotKind === 'green' ? (
                <GreenMascot
                  size={62}
                  status="respondendo"
                  interactive={false}
                  showFeet
                  hideGroundShadow
                  locomotion={locomotion}
                />
              ) : (
                <OrangeMascot
                  size={62}
                  status="respondendo"
                  variant="crown"
                  interactive={false}
                  showFeet
                  hideGroundShadow
                  locomotion={locomotion}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
