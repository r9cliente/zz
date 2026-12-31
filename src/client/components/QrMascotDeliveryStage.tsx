import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Loader2, QrCode, RotateCcw, Wifi } from 'lucide-react';
import {
  getNextQrDeliveryPhase,
  getQrDeliveryPhaseMeta,
  type QrDeliveryPhase,
} from '../../shared/qrDeliveryChoreography';
import { GreenMascot, OrangeMascot } from './BrandMascots';

interface QrMascotDeliveryStageProps {
  qrDataUrl?: string | null;
  isLoading: boolean;
  onPhaseChange?: (phase: QrDeliveryPhase) => void;
}

interface FlightCoords {
  startX: number;
  startY: number;
  pickupX: number;
  pickupY: number;
  apexY: number;
  qrDropX: number;
  qrDropY: number;
  outsideDirection: 'right' | 'top';
}

const SMOOTH_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
const SMOOTH_ARC: [number, number, number, number] = [0.32, 0.04, 0.2, 1];

/**
 * Cartoon arm + wooden hammer whose shoulder origin sits at (6, 34), anchored directly
 * against Verdinho's right side so the hammer always pivots cleanly from his body.
 */
function AttachedHammerArm({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 68 56" className={className} aria-hidden="true" fill="none">
      {/* Green cartoon arm extending cleanly out from Verdinho's shoulder */}
      <path
        d="M5 34 Q16 33 25 30"
        stroke="#065f46"
        strokeWidth="8"
        strokeLinecap="round"
      />
      <path
        d="M5 34 Q16 33 25 30"
        stroke="#34d399"
        strokeWidth="4"
        strokeLinecap="round"
      />
      {/* Wooden hammer handle gripped inside Verdinho's hand */}
      <rect
        x="24"
        y="14"
        width="7"
        height="30"
        rx="3"
        fill="#d97706"
        stroke="#78350f"
        strokeWidth="1.8"
      />
      <rect x="24" y="34" width="7" height="5" rx="1.5" fill="#92400e" opacity="0.65" />
      {/* Little hand wrapping around the handle */}
      <circle cx="27.5" cy="30" r="6" fill="#10b981" stroke="#065f46" strokeWidth="1.8" />
      <circle cx="25.8" cy="28.3" r="1.7" fill="#a7f3d0" opacity="0.7" />
      {/* Heavy steel hammer head */}
      <rect
        x="11"
        y="4"
        width="34"
        height="14"
        rx="4.5"
        fill="#334155"
        stroke="#0f172a"
        strokeWidth="2.2"
      />
      <rect x="15" y="7" width="21" height="3.2" rx="1.6" fill="#cbd5e1" opacity="0.85" />
      {/* High-contrast amber striking face */}
      <rect
        x="41"
        y="5.5"
        width="6"
        height="11"
        rx="2"
        fill="#f59e0b"
        stroke="#78350f"
        strokeWidth="1.4"
      />
      {/* Claw back */}
      <path
        d="M12 7 L6 4 L7 11 L12 12 Z"
        fill="#475569"
        stroke="#0f172a"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ImpactStarburst({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 60" className={className} aria-hidden="true" fill="none">
      <path
        d="M30 2 L35 19 L52 10 L41 26 L58 32 L40 36 L48 53 L31 41 L24 58 L22 40 L4 44 L18 30 L5 17 L23 21 Z"
        fill="#fbbf24"
        stroke="#b45309"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="30" cy="30" r="8" fill="#fef3c7" />
    </svg>
  );
}

export function QrMascotDeliveryStage({
  qrDataUrl,
  isLoading,
  onPhaseChange,
}: QrMascotDeliveryStageProps) {
  const reducedMotion = Boolean(useReducedMotion());
  const verdinhoFaceRef = useRef<HTMLDivElement | null>(null);
  const qrSlotRef = useRef<HTMLDivElement | null>(null);
  const [imgLoadedUrl, setImgLoadedUrl] = useState<string | null>(null);
  const [phase, setPhase] = useState<QrDeliveryPhase>(() =>
    reducedMotion && qrDataUrl && !isLoading ? 'settled' : 'waiting',
  );
  const [replayNonce, setReplayNonce] = useState(0);
  const [flightCoords, setFlightCoords] = useState<FlightCoords | null>(null);
  const [qrBounceActive, setQrBounceActive] = useState(false);
  const prevQrRef = useRef<string | null>(null);
  const bouncedOnRetrievalRef = useRef<string | null>(null);
  const bounceTimerRef = useRef<number | null>(null);
  const imgReady = Boolean(qrDataUrl && imgLoadedUrl === qrDataUrl);

  const triggerQrBounce = useCallback(() => {
    if (reducedMotion) return;
    setQrBounceActive(false);
    if (bounceTimerRef.current !== null) {
      window.clearTimeout(bounceTimerRef.current);
      bounceTimerRef.current = null;
    }
    window.requestAnimationFrame(() => {
      setQrBounceActive(true);
      bounceTimerRef.current = window.setTimeout(() => {
        setQrBounceActive(false);
        bounceTimerRef.current = null;
      }, 980);
    });
  }, [reducedMotion]);

  useEffect(() => {
    return () => {
      if (bounceTimerRef.current !== null) {
        window.clearTimeout(bounceTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isLoading || !qrDataUrl || !imgReady) {
      bouncedOnRetrievalRef.current = null;
      return;
    }
    const retrievalKey = `${qrDataUrl}::${replayNonce}`;
    if (bouncedOnRetrievalRef.current !== retrievalKey) {
      bouncedOnRetrievalRef.current = retrievalKey;
      triggerQrBounce();
    }
  }, [qrDataUrl, isLoading, imgReady, replayNonce, triggerQrBounce]);

  useEffect(() => {
    if (phase === 'settled' && imgReady && !isLoading && !reducedMotion) {
      triggerQrBounce();
    }
  }, [phase, imgReady, isLoading, reducedMotion, triggerQrBounce]);

  const measureFlightCoords = useCallback(() => {
    if (typeof window === 'undefined') return null;
    const vEl = verdinhoFaceRef.current;
    const qEl = qrSlotRef.current;
    if (!vEl || !qEl) return null;

    const modalEl = document.querySelector<HTMLElement>('[data-testid="pairing-guide-modal-card"]');
    const vRect = vEl.getBoundingClientRect();
    const qRect = qEl.getBoundingClientRect();
    const mRect = modalEl?.getBoundingClientRect();

    // Anchor strictly to the 56x56 mascot face center (excludes label height below)
    const startX = vRect.left + vRect.width / 2;
    const startY = vRect.top + vRect.height / 2;
    const qrDropX = qRect.left + qRect.width / 2;
    const qrDropY = qRect.top + qRect.height / 2;

    const modalRight = mRect ? mRect.right : window.innerWidth / 2 + 280;
    const spaceRight = window.innerWidth - modalRight;

    if (spaceRight >= 126) {
      // Generous space outside the white modal card's right edge
      const pickupX = Math.min(window.innerWidth - 78, modalRight + 86);
      const pickupY = Math.max(112, Math.min(window.innerHeight - 140, startY - 36));
      const apexY = Math.max(66, Math.min(startY, pickupY) - 110);
      return {
        startX,
        startY,
        pickupX,
        pickupY,
        apexY,
        qrDropX,
        qrDropY,
        outsideDirection: 'right' as const,
      };
    }

    // Narrow viewport fallback: jump smoothly outside the top border of the modal
    const modalTop = mRect ? mRect.top : Math.max(92, startY - 130);
    const pickupX = Math.min(window.innerWidth - 72, (mRect?.right ?? window.innerWidth) - 56);
    const pickupY = Math.max(58, modalTop - 54);
    return {
      startX,
      startY,
      pickupX,
      pickupY,
      apexY: Math.max(40, pickupY - 46),
      qrDropX,
      qrDropY,
      outsideDirection: 'top' as const,
    };
  }, []);

  useLayoutEffect(() => {
    if (reducedMotion) return;
    const update = () => {
      const next = measureFlightCoords();
      if (next) setFlightCoords(next);
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [measureFlightCoords, phase, replayNonce, reducedMotion]);

  useEffect(() => {
    onPhaseChange?.(phase);
  }, [phase, onPhaseChange]);

  useEffect(() => {
    if (isLoading || !qrDataUrl) {
      prevQrRef.current = null;
      setPhase('waiting');
      return;
    }
    if (reducedMotion) {
      prevQrRef.current = qrDataUrl;
      setPhase('settled');
      return;
    }
    if (prevQrRef.current !== qrDataUrl) {
      prevQrRef.current = qrDataUrl;
      setPhase('waiting');
    }
  }, [qrDataUrl, isLoading, reducedMotion, replayNonce]);

  useEffect(() => {
    if (reducedMotion) {
      if (imgReady && !isLoading && phase !== 'settled') {
        setPhase('settled');
      }
      return;
    }
    if (phase === 'settled') return;
    if (phase === 'waiting' && (isLoading || !imgReady)) return;

    const meta = getQrDeliveryPhaseMeta(phase);
    const timer = window.setTimeout(() => {
      setPhase(getNextQrDeliveryPhase(phase));
    }, meta.durationMs);

    return () => window.clearTimeout(timer);
  }, [phase, imgReady, isLoading, reducedMotion]);

  const phaseMeta = getQrDeliveryPhaseMeta(phase);
  const handleReplay = () => {
    if (!qrDataUrl || reducedMotion) return;
    const measured = measureFlightCoords();
    if (measured) setFlightCoords(measured);
    prevQrRef.current = null;
    setPhase('waiting');
    setReplayNonce((n) => n + 1);
  };

  const isFlyingOutside = !reducedMotion && (phase === 'fetch_out' || phase === 'bring_back');
  const showOutsidePickupCrate = Boolean(
    !reducedMotion &&
      qrDataUrl &&
      imgReady &&
      flightCoords &&
      (phase === 'waiting' || phase === 'fetch_out'),
  );
  const showQrInCenter = Boolean(
    qrDataUrl && (phase === 'hammer' || phase === 'align' || phase === 'settled'),
  );

  // Subtle stage impact micro-shake synced with the 3 hammer downswings (0.20, 0.48, 0.76)
  const stageShakeAnimate =
    !reducedMotion && phase === 'hammer'
      ? {
          y: [0, 0, 3.5, -1.5, 0, 0, 4.5, -2, 0, 0, 5.5, -2, 0],
          x: [0, 0, -1.5, 1.5, 0, 0, -2, 2, 0, 0, -2.5, 1.5, 0],
        }
      : { y: 0, x: 0 };

  // Inline Verdinho motion — stays seamlessly hidden during portal flight outside modal
  const greenInlineAnimate = reducedMotion
    ? {}
    : phase === 'waiting'
      ? { x: 0, y: [0, -5, 0], scaleX: [1, 0.97, 1], scaleY: [1, 1.04, 1], rotate: [0, -3, 3, 0] }
      : phase === 'hammer'
        ? {
            // Moves right beside the QR card's top-left corner so the attached hammer head strikes the outer border cleanly
            x: [0, 26, 30, 26, 30, 26, 30, 12, 0],
            y: [0, -28, -22, -30, -20, -30, -18, -8, 0],
            scaleX: [1, 0.96, 1.05, 0.95, 1.07, 0.94, 1.08, 1.02, 1],
            scaleY: [1, 1.05, 0.95, 1.06, 0.93, 1.07, 0.92, 0.98, 1],
            rotate: [0, -6, 6, -8, 8, -9, 10, 2, 0],
          }
        : phase === 'align'
          ? {
              x: 0,
              y: [0, 0, -14, 0, -8, 0],
              scaleX: [1, 1, 0.94, 1.06, 0.98, 1],
              scaleY: [1, 1, 1.08, 0.94, 1.03, 1],
              rotate: [0, 0, -5, 4, 0, 0],
            }
          : { x: 0, y: [0, -4, 0], scaleX: 1, scaleY: 1, rotate: 0 };

  const greenInlineTransition = reducedMotion
    ? { duration: 0 }
    : phase === 'hammer'
      ? {
          duration: 1.72,
          ease: 'easeInOut' as const,
          times: [0, 0.14, 0.24, 0.38, 0.5, 0.64, 0.76, 0.9, 1],
        }
      : phase === 'align'
        ? { duration: 1.42, ease: SMOOTH_OUT, times: [0, 0.52, 0.68, 0.82, 0.92, 1] }
        : { repeat: Infinity, duration: 2.1, ease: 'easeInOut' as const };

  // Expressive Laranjinha motion: watches takeoff, bounces on landing, dashes up to shove tilted card straight
  const orangeAnimate = reducedMotion
    ? {}
    : phase === 'waiting'
      ? { x: 0, y: [0, -5, 0], rotate: [0, 3, -3, 0], scaleX: 1, scaleY: 1 }
      : phase === 'fetch_out'
        ? {
            x: [0, 12, 6, 10],
            y: [0, -12, -3, -8],
            rotate: [0, 14, 6, 12],
            scaleX: [1, 0.95, 1.04, 1],
            scaleY: [1, 1.07, 0.96, 1],
          }
        : phase === 'bring_back'
          ? {
              x: [10, -4, 0],
              y: [0, -18, 0],
              rotate: [8, -6, 0],
              scaleX: [1, 0.94, 1.08, 1],
              scaleY: [1, 1.08, 0.93, 1],
            }
          : phase === 'hammer'
            ? {
                x: [0, 4, 0, 8, 2, 12, 2, 0],
                y: [0, -10, 0, -14, 0, -20, 0, 0],
                rotate: [0, 8, -4, 10, -5, 14, 0, 0],
              }
            : phase === 'align'
              ? {
                  // Physically dashes against the tilted right edge and shoves it straight twice
                  x: [0, -24, -18, -28, -12, 0],
                  y: [0, -42, -36, -46, -20, 0],
                  scaleX: [1, 1.12, 0.92, 1.15, 0.94, 1],
                  scaleY: [1, 0.92, 1.07, 0.89, 1.05, 1],
                  rotate: [0, -14, -5, -16, 4, 0],
                }
              : { x: 0, y: [0, -4, 0], rotate: 0, scaleX: 1, scaleY: 1 };

  const orangeTransition = reducedMotion
    ? { duration: 0 }
    : phase === 'align'
      ? { duration: 1.42, ease: SMOOTH_OUT, times: [0, 0.2, 0.38, 0.56, 0.78, 1] }
      : phase === 'hammer'
        ? { duration: 1.72, ease: 'easeInOut' as const }
        : phase === 'fetch_out'
          ? { duration: 1.1, ease: SMOOTH_OUT }
          : phase === 'bring_back'
            ? { duration: 1.2, ease: SMOOTH_OUT }
            : { repeat: Infinity, duration: 2.2, ease: 'easeInOut' as const, delay: 0.18 };

  // QR card physics: lands tilted (-6deg), gets hammered, swings loose right (+14deg) on 3rd strike, shoved dead level
  const qrFrameAnimate = reducedMotion
    ? { rotate: 0, x: 0, y: 0, scaleX: 1, scaleY: 1 }
    : phase === 'hammer'
      ? {
          rotate: [-6, -2, -4, 2, -1, 15, 12.5, 13.5],
          x: [0, -1, 1, -2, 2, 3, 1, 2],
          y: [0, 3, -1, 4, -1, 5, 0, 1],
          scaleX: [1.04, 1.02, 0.98, 1.03, 0.98, 1.04, 0.99, 1],
          scaleY: [0.95, 0.98, 1.02, 0.97, 1.02, 0.96, 1.01, 1],
        }
      : phase === 'align'
        ? {
            rotate: [13.5, 5.5, 8.5, -2, 0.6, 0],
            x: [2, -3, 0, -1.5, 0, 0],
            y: [1, 0, 0, -0.5, 0, 0],
            scaleX: [1, 0.98, 1.015, 0.99, 1.01, 1],
            scaleY: [1, 1.02, 0.99, 1.01, 0.99, 1],
          }
        : { rotate: 0, x: 0, y: 0, scaleX: 1, scaleY: 1 };

  const qrFrameTransition = reducedMotion
    ? { duration: 0 }
    : phase === 'hammer'
      ? {
          duration: 1.72,
          ease: 'easeInOut' as const,
          times: [0, 0.16, 0.28, 0.42, 0.54, 0.72, 0.86, 1],
        }
      : phase === 'align'
        ? { duration: 1.38, ease: SMOOTH_OUT, times: [0, 0.24, 0.42, 0.64, 0.82, 1] }
        : { type: 'spring' as const, stiffness: 280, damping: 24 };

  // Portal overlay on document.body: Verdinho leaps smoothly OUTSIDE the modal card with zero green smear or midair shadow
  const portalOverlay =
    typeof document !== 'undefined' && flightCoords && !reducedMotion
      ? createPortal(
          <div className="fixed inset-0 z-[70] pointer-events-none" aria-hidden="true">
            {/* Outside-the-modal QR pickup crate in the dimmed backdrop */}
            {showOutsidePickupCrate && qrDataUrl && (
              <motion.div
                data-testid="qr-outside-modal-pickup"
                initial={{ opacity: 0, scale: 0.65, y: 8 }}
                animate={{
                  opacity: phase === 'fetch_out' ? [1, 1, 1, 0] : 1,
                  scale: phase === 'fetch_out' ? [1, 1.04, 1, 0.82] : [0.97, 1.02, 0.97],
                  y: phase === 'fetch_out' ? [0, -3, 0, -6] : [0, -4, 0],
                }}
                transition={
                  phase === 'fetch_out'
                    ? { duration: 1.12, ease: 'linear', times: [0, 0.65, 0.88, 1] }
                    : { repeat: Infinity, duration: 1.4, ease: 'easeInOut' }
                }
                style={{
                  left: flightCoords.pickupX - 46,
                  top: flightCoords.pickupY - 56,
                }}
                className="fixed flex flex-col items-center gap-1.5"
              >
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/90 border border-slate-700 px-2.5 py-0.5 text-[10px] font-semibold text-white shadow-lg whitespace-nowrap">
                  Opa! Caiu aqui
                  <ArrowRight className="w-3 h-3 text-emerald-400" />
                </span>
                <div className="w-20 h-20 rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xl">
                  <img
                    src={qrDataUrl}
                    alt=""
                    className="w-full h-full object-contain rounded-sm"
                  />
                </div>
              </motion.div>
            )}

            {/* Flying Verdinho — seamless pixel origin from inline 56x56 slot -> outside modal -> high arc back into center */}
            {isFlyingOutside && (
              <motion.div
                key={`${phase}-${replayNonce}`}
                data-testid="qr-flying-verdinho"
                initial={
                  phase === 'fetch_out'
                    ? {
                        left: flightCoords.startX - 28,
                        top: flightCoords.startY - 28,
                        scaleX: 1,
                        scaleY: 1,
                        rotate: 0,
                      }
                    : {
                        left: flightCoords.pickupX - 28,
                        top: flightCoords.pickupY - 28,
                        scaleX: 0.96,
                        scaleY: 1.04,
                        rotate: -10,
                      }
                }
                animate={
                  phase === 'fetch_out'
                    ? {
                        left: [
                          flightCoords.startX - 28,
                          flightCoords.startX - 32,
                          (flightCoords.startX + flightCoords.pickupX) / 2 - 22,
                          flightCoords.pickupX - 28,
                        ],
                        top: [
                          flightCoords.startY - 28,
                          flightCoords.startY - 18,
                          flightCoords.apexY - 24,
                          flightCoords.pickupY - 28,
                        ],
                        scaleX: [1, 1.18, 0.88, 1.08],
                        scaleY: [1, 0.78, 1.16, 0.92],
                        rotate: [0, -10, 14, 4],
                      }
                    : {
                        left: [
                          flightCoords.pickupX - 28,
                          (flightCoords.startX + flightCoords.pickupX) / 2 - 20,
                          flightCoords.qrDropX - 28,
                          flightCoords.startX - 28,
                        ],
                        top: [
                          flightCoords.pickupY - 28,
                          flightCoords.apexY - 68,
                          flightCoords.qrDropY - 64,
                          flightCoords.startY - 28,
                        ],
                        scaleX: [1.08, 0.92, 1.1, 1],
                        scaleY: [0.92, 1.12, 0.88, 1],
                        rotate: [-12, -4, 8, 0],
                      }
                }
                transition={
                  phase === 'fetch_out'
                    ? { duration: 1.12, ease: SMOOTH_ARC, times: [0, 0.18, 0.62, 1] }
                    : { duration: 1.2, ease: SMOOTH_ARC, times: [0, 0.44, 0.8, 1] }
                }
                className="fixed flex flex-col items-center"
              >
                {/* Carried real QR Code scales smoothly from crate size to center slot size, zero green halo */}
                {phase === 'bring_back' && qrDataUrl && (
                  <motion.div
                    initial={{ scale: 0.72, rotate: 10 }}
                    animate={{ scale: [0.74, 0.9, 1.04, 1], rotate: [-8, 3, -5, -4] }}
                    transition={{ duration: 1.15, ease: SMOOTH_OUT }}
                    className="mb-1.5 w-28 h-28 rounded-xl border border-slate-200 bg-white p-2 shadow-2xl"
                  >
                    <img
                      src={qrDataUrl}
                      alt=""
                      className="w-full h-full object-contain rounded-sm"
                    />
                  </motion.div>
                )}

                <div className="drop-shadow-[0_12px_16px_rgba(15,23,42,0.32)]">
                  <GreenMascot
                    size={56}
                    status="respondendo"
                    locomotion="jumping"
                    hideGroundShadow={true}
                    interactive={false}
                  />
                </div>
              </motion.div>
            )}
          </div>,
          document.body,
        )
      : null;

  return (
    <div
      data-testid="qr-mascot-delivery-stage"
      data-delivery-phase={phase}
      className="relative overflow-visible"
    >
      {qrDataUrl && (
        <img
          src={qrDataUrl}
          alt=""
          aria-hidden="true"
          className="hidden"
          onLoad={() => setImgLoadedUrl(qrDataUrl)}
          onError={() => setImgLoadedUrl(qrDataUrl)}
        />
      )}

      {portalOverlay}

      {/* Stage Backdrop */}
      <motion.div
        animate={stageShakeAnimate}
        transition={{ duration: 1.72, ease: 'linear' }}
        className="relative overflow-visible rounded-2xl border border-emerald-200/70 dark:border-emerald-900/60 bg-gradient-to-br from-emerald-50 via-teal-50/60 to-amber-50/60 dark:from-emerald-950/50 dark:via-slate-900 dark:to-amber-950/30 p-4 sm:p-5"
      >
        <div className="relative flex items-end justify-center gap-4 sm:gap-7 min-h-[192px]">
          {/* Verdinho slot */}
          <div className="relative z-30 flex flex-col items-center gap-1 shrink-0 w-[64px]">
            <motion.div
              data-testid="guide-mascot-verdinho"
              animate={greenInlineAnimate}
              transition={greenInlineTransition}
              className={`relative flex flex-col items-center gap-1 ${
                isFlyingOutside ? 'opacity-0' : 'opacity-100'
              }`}
            >
              {/* Takeoff dust puff inside modal */}
              {phase === 'fetch_out' && !reducedMotion && (
                <motion.span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-5 w-10 h-3.5 rounded-full bg-slate-300/65 blur-[2px]"
                  initial={{ opacity: 0.85, scale: 0.45 }}
                  animate={{ opacity: 0, scale: 2, y: 4 }}
                  transition={{ duration: 0.42, ease: SMOOTH_OUT }}
                />
              )}

              {/* Exact 56x56 face wrapper measured for zero-seam flight AND exact shoulder-anchored hammer */}
              <div ref={verdinhoFaceRef} className="relative w-[56px] h-[56px]">
                {/* Attached Hammer arm anchored cleanly at Verdinho's right shoulder (never over face/headphones) */}
                {phase === 'hammer' && !reducedMotion && (
                  <motion.div
                    data-testid="qr-verdinho-hammer"
                    initial={{ opacity: 0, rotate: -64, scale: 0.9 }}
                    animate={{
                      opacity: 1,
                      rotate: [-64, 26, -62, 28, -60, 32, -16],
                      scale: [0.96, 1.04, 0.96, 1.06, 0.96, 1.1, 1],
                    }}
                    transition={{
                      duration: 1.72,
                      ease: 'easeInOut',
                      times: [0, 0.2, 0.36, 0.5, 0.64, 0.76, 1],
                    }}
                    style={{ transformOrigin: '10px 34px' }}
                    className="pointer-events-none absolute left-[40px] top-[-2px] w-[68px] h-[56px] z-40"
                  >
                    <AttachedHammerArm className="w-[68px] h-[56px] drop-shadow-[0_1px_2px_rgba(255,255,255,0.85)]" />
                  </motion.div>
                )}

                <GreenMascot
                  size={56}
                  status="respondendo"
                  locomotion={phase === 'hammer' ? 'running' : 'idle'}
                  qrBounce={qrBounceActive && !isFlyingOutside}
                  interactive={false}
                />
              </div>

              <span
                className={`text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 transition-opacity duration-150 ${
                  phase === 'hammer' ? 'opacity-0' : 'opacity-100'
                }`}
              >
                Verdinho
              </span>
            </motion.div>
          </div>

          {/* Center QR Code Slot */}
          <div
            ref={qrSlotRef}
            className="relative mb-1 flex flex-col items-center justify-center min-w-[162px] min-h-[168px] shrink-0"
          >
            {!showQrInCenter && (
              <div
                data-testid="qr-waiting-placeholder"
                className="relative w-36 h-36 rounded-xl border-2 border-dashed border-emerald-400/75 dark:border-emerald-600/65 bg-white/85 dark:bg-slate-950/85 flex flex-col items-center justify-center gap-2 overflow-hidden shadow-inner"
              >
                {!reducedMotion && (
                  <motion.span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 h-1.5 bg-gradient-to-r from-transparent via-emerald-400/60 to-transparent"
                    animate={{ y: [-64, 64, -64] }}
                    transition={{ repeat: Infinity, duration: 1.5, ease: 'easeInOut' }}
                  />
                )}
                {isLoading || phase === 'waiting' ? (
                  <Loader2 className="w-7 h-7 animate-spin text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <QrCode className="w-8 h-8 text-emerald-500/70 dark:text-emerald-400/70" />
                )}
                <span className="text-[10px] font-mono font-semibold text-slate-600 dark:text-slate-300 text-center px-1.5">
                  {phaseMeta.badgeText}
                </span>
              </div>
            )}

            {/* Final real QR Code — ZERO pins, dots, or green overlays blocking camera scan */}
            {showQrInCenter && qrDataUrl && (
              <motion.div
                animate={qrFrameAnimate}
                transition={qrFrameTransition}
                style={{ transformOrigin: '12% 14%' }}
                className={`relative flex flex-col items-center rounded-xl bg-white shadow-md border transition-shadow ${
                  phase === 'align'
                    ? 'border-emerald-400 ring-2 ring-emerald-200/80'
                    : 'border-slate-200 dark:border-slate-700'
                } p-2.5`}
              >
                {/* Hammer starburst + "PÁ!" anchored strictly OUTSIDE the top-left white border (never over QR dots) */}
                {phase === 'hammer' && !reducedMotion && (
                  <>
                    <motion.div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-6 -left-6 w-11 h-11 z-40"
                      animate={{
                        scale: [0, 0, 1.15, 0, 0, 1.25, 0, 0, 1.38, 0],
                        opacity: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
                        rotate: [0, 0, 16, 0, 0, -14, 0, 0, 24, 0],
                      }}
                      transition={{
                        duration: 1.72,
                        times: [0, 0.17, 0.22, 0.3, 0.46, 0.52, 0.6, 0.72, 0.78, 0.88],
                      }}
                    >
                      <ImpactStarburst className="w-11 h-11" />
                    </motion.div>
                    <motion.span
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-9 -left-4 rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-black text-white shadow-md z-50"
                      animate={{
                        scale: [0, 0, 1.15, 0, 0, 1.2, 0, 0, 1.35, 0],
                        opacity: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
                        y: [0, 0, -5, 0, 0, -7, 0, 0, -9, 0],
                      }}
                      transition={{
                        duration: 1.72,
                        times: [0, 0.17, 0.22, 0.32, 0.46, 0.52, 0.62, 0.72, 0.78, 0.9],
                      }}
                    >
                      PÁ!
                    </motion.span>
                  </>
                )}

                {/* Temporary "OPS!" pop strictly outside right edge on 3rd strike */}
                {phase === 'hammer' && !reducedMotion && (
                  <motion.span
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-5 -right-8 rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-black text-white shadow-md z-40"
                    initial={{ scale: 0, opacity: 0, rotate: -10 }}
                    animate={{
                      scale: [0, 0, 1.18, 1],
                      opacity: [0, 0, 1, 1],
                      rotate: [-10, -10, 10, 6],
                    }}
                    transition={{ duration: 1.72, times: [0, 0.7, 0.82, 1] }}
                  >
                    OPS!
                  </motion.span>
                )}

                {/* Temporary "Retinho! ✓" pop strictly ABOVE the white border */}
                {phase === 'align' && !reducedMotion && (
                  <motion.span
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-md whitespace-nowrap z-40"
                    initial={{ scale: 0, opacity: 0, y: 6 }}
                    animate={{ scale: [0, 0, 1.12, 1], opacity: [0, 0, 1, 1], y: [6, 6, -2, 0] }}
                    transition={{ duration: 1.38, times: [0, 0.58, 0.78, 1] }}
                  >
                    Retinho! ✓
                  </motion.span>
                )}

                {/* Completely clean, unobstructed, pure-white quiet-zone QR Code */}
                <div className="rounded-lg bg-white p-2">
                  <img
                    data-testid="qr-clean-scannable-img"
                    src={qrDataUrl}
                    alt="QR Code real para parear WhatsApp"
                    className="block w-32 h-32 bg-white"
                  />
                </div>

                {/* Action strip strictly BELOW the QR image quiet zone */}
                <div className="mt-1 flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-emerald-700">
                    <Wifi className="w-3 h-3" />
                    {phaseMeta.badgeText}
                  </span>
                  {phase === 'settled' && !reducedMotion && (
                    <button
                      type="button"
                      data-testid="qr-replay-animation-btn"
                      onClick={handleReplay}
                      aria-label="Rever animação dos mascotes trazendo o QR Code"
                      title="Rever animação"
                      className="p-0.5 text-slate-400 hover:text-emerald-700 rounded cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </div>

          {/* Laranjinha */}
          <motion.div
            data-testid="guide-mascot-laranjinha"
            animate={orangeAnimate}
            transition={orangeTransition}
            className="relative z-20 flex flex-col items-center gap-1 shrink-0 w-[64px]"
          >
            {phase === 'align' && !reducedMotion && (
              <motion.span
                aria-hidden="true"
                className="pointer-events-none absolute -top-2 -left-2 text-xs font-black text-amber-500"
                animate={{ opacity: [0, 1, 0, 1, 0], x: [0, -5, 0, -6, 0] }}
                transition={{ duration: 1.15 }}
              >
                ««
              </motion.span>
            )}
            <OrangeMascot
              size={56}
              status="respondendo"
              locomotion={phase === 'align' ? 'running' : phase === 'hammer' ? 'jumping' : 'idle'}
              qrBounce={qrBounceActive}
              interactive={false}
            />
            <span
              className={`text-[10px] font-semibold text-amber-800 dark:text-amber-300 transition-opacity duration-150 ${
                phase === 'align' ? 'opacity-0' : 'opacity-100'
              }`}
            >
              Laranjinha
            </span>
          </motion.div>
        </div>

        {/* Live Narrator Speech Bubble synced with choreography */}
        <div className="mt-3.5 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200/80 dark:border-slate-700 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200 shadow-2xs">
          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
            {phaseMeta.speaker}:
          </span>{' '}
          “{phaseMeta.caption}”
        </div>
      </motion.div>
    </div>
  );
}
