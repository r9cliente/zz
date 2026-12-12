import { useCallback, useEffect, useRef, useState } from 'react';
import {
  computeArrivalRestPosition,
  computeDragBezierPoint,
  easeOutCubic,
  pickMascotStartPoint,
  selectBestCtaTarget,
  shouldIgnoreMascotTrigger,
  type MascotKind,
  type Point2D,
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

const LONG_PRESS_MS = 460;
const CHARGE_RING_DELAY_MS = 150;
const MOVE_CANCEL_PX = 14;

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

/**
 * Interactive mascot guide mounted on public landing & niche sales pages.
 * Whenever a visitor right-clicks (anywhere non-editable, including videos) or
 * presses and holds, Verdinho or Laranjinha swoops toward the cursor, grabs it,
 * and drags it smoothly across the screen straight onto the "Começar Agora >" button.
 */
export function MascotCursorGuide({
  disabled = false,
  onMascotArrived,
  onActivateCta,
}: MascotCursorGuideProps) {
  const [phase, setPhase] = useState<GuidePhase>('idle');
  const [mascotKind, setMascotKind] = useState<MascotKind>('green');
  const [chargeOrigin, setChargeOrigin] = useState<Point2D | null>(null);
  const [bubbleAlign, setBubbleAlign] = useState<'left' | 'right'>('left');

  const overlayGroupRef = useRef<HTMLDivElement | null>(null);
  const cursorGraphicRef = useRef<HTMLDivElement | null>(null);
  const mascotFlipRef = useRef<MascotKind>('green');
  const rafRef = useRef<number | null>(null);
  const fallbackIntervalRef = useRef<number | null>(null);
  const arrivalTriggerTimerRef = useRef<number | null>(null);
  const dismissTimerRef = useRef<number | null>(null);
  const highlightedElRef = useRef<HTMLElement | null>(null);
  const phaseRef = useRef<GuidePhase>('idle');
  const disabledRef = useRef<boolean>(disabled);
  disabledRef.current = disabled;
  const onMascotArrivedRef = useRef(onMascotArrived);
  onMascotArrivedRef.current = onMascotArrived;
  const activeArrivalInfoRef = useRef<MascotArrivalInfo | null>(null);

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
    if (fallbackIntervalRef.current !== null) {
      window.clearInterval(fallbackIntervalRef.current);
      fallbackIntervalRef.current = null;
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
    setPhase('idle');
    setChargeOrigin(null);
  }, [clearAnimationLoops, clearTargetHighlight, restoreSystemCursor]);

  const applyTransform = useCallback(
    (mascotX: number, mascotY: number, tiltDeg: number, cursorX: number, cursorY: number, scale = 1) => {
      const group = overlayGroupRef.current;
      if (group) {
        group.style.transform = `translate3d(${Math.round(mascotX)}px, ${Math.round(mascotY)}px, 0) rotate(${tiltDeg}deg) scale(${scale})`;
      }
      const cursorNode = cursorGraphicRef.current;
      if (cursorNode) {
        cursorNode.style.transform = `translate3d(${Math.round(cursorX)}px, ${Math.round(cursorY)}px, 0)`;
      }
    },
    [],
  );

  const launchMascotDrag = useCallback(
    (originX: number, originY: number, gesture: 'contextmenu' | 'longpress') => {
      if (disabledRef.current) return;
      // Cancel any prior run cleanly
      clearAnimationLoops();
      clearTargetHighlight();

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const cursorOrigin: Point2D = {
        x: Math.max(20, Math.min(vw - 20, originX)),
        y: Math.max(20, Math.min(vh - 20, originY)),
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

      // Alternate between Verdinho and Laranjinha on each trigger
      const nextMascot: MascotKind = mascotFlipRef.current;
      mascotFlipRef.current = nextMascot === 'green' ? 'orange' : 'green';
      setMascotKind(nextMascot);

      const startPt = pickMascotStartPoint(cursorOrigin.x, cursorOrigin.y, vw, vh);
      const arrivalRest = computeArrivalRestPosition(targetCenter, vw, vh);
      setBubbleAlign(arrivalRest.bubbleAlign);
      setChargeOrigin(null);

      const reducedMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const approachMs = reducedMotion ? 160 : 380;
      const grabMs = reducedMotion ? 80 : 170;
      const dragMs = reducedMotion ? 320 : 900;
      const totalMs = approachMs + grabMs + dragMs;

      phaseRef.current = 'approaching';
      setPhase('approaching');

      const startedAt = Date.now();
      let highlighted = false;
      let finished = false;

      const advanceFrame = () => {
        if (finished) return;
        const elapsed = Date.now() - startedAt;

        if (elapsed < approachMs) {
          const t = easeOutCubic(elapsed / approachMs);
          const mx = startPt.x + (cursorOrigin.x + 26 - startPt.x) * t;
          const my = startPt.y + (cursorOrigin.y + 18 - startPt.y) * t;
          const dir = cursorOrigin.x >= startPt.x ? 1 : -1;
          const tilt = dir * (1 - t) * 14;
          applyTransform(mx, my, tilt, cursorOrigin.x, cursorOrigin.y, 0.92 + 0.08 * t);
          return;
        }

        if (elapsed < approachMs + grabMs) {
          if (phaseRef.current !== 'grabbing') {
            phaseRef.current = 'grabbing';
            setPhase('grabbing');
            document.documentElement.classList.add('cursor-none');
            document.body.classList.add('cursor-none');
          }
          const grabT = (elapsed - approachMs) / grabMs;
          const bounce = 1 + Math.sin(grabT * Math.PI) * 0.14;
          applyTransform(
            cursorOrigin.x + 24,
            cursorOrigin.y + 16,
            -8 * Math.sin(grabT * Math.PI),
            cursorOrigin.x,
            cursorOrigin.y,
            bounce,
          );
          return;
        }

        if (elapsed < totalMs) {
          if (phaseRef.current !== 'dragging') {
            phaseRef.current = 'dragging';
            setPhase('dragging');
          }
          const dragT = (elapsed - approachMs - grabMs) / dragMs;
          const pt = computeDragBezierPoint(dragT, cursorOrigin, targetCenter);

          // Offset mascot snugly next to the synthetic pointer tip as it pulls it along
          const mascotOffsetX = pt.x > vw - 140 ? -46 : 30;
          const mascotOffsetY = pt.y < 84 ? 38 : 18;
          applyTransform(
            pt.x + mascotOffsetX,
            pt.y + mascotOffsetY,
            pt.tiltDeg,
            pt.x,
            pt.y,
            1.04,
          );

          if (!highlighted && dragT >= 0.72 && targetEl) {
            highlighted = true;
            targetEl.classList.add(...CTA_HIGHLIGHT_CLASSES);
            highlightedElRef.current = targetEl;
          }
          return;
        }

        // Arrived right on "Começar Agora >"
        finished = true;
        clearAnimationLoops();
        restoreSystemCursor();
        if (!highlighted && targetEl) {
          targetEl.classList.add(...CTA_HIGHLIGHT_CLASSES);
          highlightedElRef.current = targetEl;
        }
        applyTransform(
          arrivalRest.mascotX,
          arrivalRest.mascotY,
          0,
          targetCenter.x,
          targetCenter.y,
          1,
        );
        phaseRef.current = 'arrived';
        setPhase('arrived');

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
          }, 240);
        }

        dismissTimerRef.current = window.setTimeout(
          () => {
            stopAnimation();
          },
          onMascotArrivedRef.current ? 1150 : 2100,
        );
      };

      const rafLoop = () => {
        advanceFrame();
        if (!finished) {
          rafRef.current = window.requestAnimationFrame(rafLoop);
        }
      };

      // Dual driver: native rAF for 60/120Hz fluidity + 24ms timer so phases never stall
      fallbackIntervalRef.current = window.setInterval(advanceFrame, 24);
      rafRef.current = window.requestAnimationFrame(rafLoop);
    },
    [applyTransform, clearAnimationLoops, clearTargetHighlight, restoreSystemCursor, stopAnimation],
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
      const insideVideoShield = Boolean(target?.closest('[data-video-shield="true"], [data-video-locked="true"]'));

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
      // Only primary mouse button or touch triggers press-and-hold
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      // If mascot already arrived and visitor clicks elsewhere, dismiss cleanly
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
      aria-live="polite"
      className="pointer-events-none fixed inset-0 z-[90] overflow-hidden select-none"
    >
      {/* Subtle press-and-hold radial indicator before mascot swoops in */}
      {phase === 'charging' && chargeOrigin && (
        <div
          aria-hidden="true"
          style={{
            transform: `translate3d(${Math.round(chargeOrigin.x - 22)}px, ${Math.round(chargeOrigin.y - 22)}px, 0)`,
          }}
          className="fixed left-0 top-0 w-11 h-11 rounded-full border-2 border-emerald-500/80 bg-emerald-400/15 animate-ping"
        />
      )}

      {/* Synthetic grabbed pointer cursor dragged smoothly to Começar Agora > */}
      {isActive && (
        <div
          ref={cursorGraphicRef}
          aria-hidden="true"
          className={`fixed left-0 top-0 -ml-1 -mt-1 will-change-transform transition-opacity duration-200 ${
            phase === 'arrived' ? 'opacity-90' : 'opacity-100'
          }`}
        >
          <span className="relative block">
            {phase === 'grabbing' && (
              <span className="absolute -inset-2.5 rounded-full bg-emerald-400/35 animate-ping" />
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

      {/* Animated Brand Mascot (Verdinho or Laranjinha) + playful speech bubble */}
      {isActive && (
        <div
          ref={overlayGroupRef}
          className="fixed left-0 top-0 -ml-8 -mt-8 will-change-transform flex items-center gap-2"
        >
          <div className="relative flex items-center">
            {bubbleAlign === 'left' && (
              <button
                type="button"
                onClick={() => {
                  const info = activeArrivalInfoRef.current ?? undefined;
                  stopAnimation();
                  onActivateCta?.(info);
                }}
                className={`${
                  phase === 'arrived' ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
                } mr-2 px-3 py-1.5 rounded-xl bg-slate-950/92 text-white text-xs font-semibold shadow-lg border border-white/15 whitespace-nowrap transition-transform hover:scale-105`}
              >
                {bubbleCopy}
              </button>
            )}

            <div
              className={`relative rounded-full p-1 shadow-xl ${
                mascotKind === 'green'
                  ? 'bg-emerald-50/95 ring-2 ring-emerald-400/80'
                  : 'bg-orange-50/95 ring-2 ring-orange-400/80'
              }`}
            >
              {mascotKind === 'green' ? (
                <GreenMascot
                  size={54}
                  status={phase === 'arrived' ? 'respondendo' : 'digitando'}
                  interactive={false}
                />
              ) : (
                <OrangeMascot
                  size={54}
                  status={phase === 'arrived' ? 'respondendo' : 'digitando'}
                  variant="crown"
                  interactive={false}
                />
              )}
            </div>

            {bubbleAlign === 'right' && (
              <button
                type="button"
                onClick={() => {
                  const info = activeArrivalInfoRef.current ?? undefined;
                  stopAnimation();
                  onActivateCta?.(info);
                }}
                className={`${
                  phase === 'arrived' ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
                } ml-2 px-3 py-1.5 rounded-xl bg-slate-950/92 text-white text-xs font-semibold shadow-lg border border-white/15 whitespace-nowrap transition-transform hover:scale-105`}
              >
                {bubbleCopy}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
