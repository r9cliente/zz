import React, { useId, useRef, useState, useEffect, useCallback } from 'react';
import type { AgentMascotReaction } from '../../../shared/agentMascots';

export interface FaceTraits {
  shape: string;
  color: string;
  eyes: string;
  mouth: string;
  accessory: string;
  pattern: string;
  blush: boolean;
}

const VALID_SHAPES = ['circulo', 'quadrado', 'gota', 'capsula', 'estrela'];
const VALID_COLORS = [
  '34d399',
  'fb923c',
  'a78bfa',
  '38bdf8',
  'fb7185',
  'facc15',
  '2dd4bf',
  'a3e635',
  '818cf8',
  'f472b6',
];
const VALID_EYES = ['redondos', 'grandes', 'felizes', 'piscando', 'ciclope', 'oculos'];
const VALID_MOUTHS = ['sorriso', 'aberta', 'gatinho', 'reta', 'uau'];
const VALID_ACCESSORIES = ['nenhum', 'antena', 'topete', 'laço', 'boné', 'fone', 'coroa', 'óculos'];
const VALID_PATTERNS = ['liso', 'listras', 'bolinhas'];

const COLOR_MAP: Record<string, { base: string; hi: string; rim: string; cheek: string }> = {
  '34d399': { base: '#34d399', hi: '#7be2bd', rim: '#248a6b', cheek: '#f472b6' },
  'fb923c': { base: '#fb923c', hi: '#fcb880', rim: '#a06131', cheek: '#fb7185' },
  'a78bfa': { base: '#a78bfa', hi: '#c6b4fc', rim: '#6c5da5', cheek: '#f472b6' },
  '38bdf8': { base: '#38bdf8', hi: '#7ed4fa', rim: '#287a9e', cheek: '#f472b6' },
  'fb7185': { base: '#fb7185', hi: '#fca3b0', rim: '#a04b5a', cheek: '#fda4af' },
  'facc15': { base: '#facc15', hi: '#fcde67', rim: '#9f8317', cheek: '#fb7185' },
  '2dd4bf': { base: '#2dd4bf', hi: '#77e3d5', rim: '#22877c', cheek: '#f472b6' },
  'a3e635': { base: '#a3e635', hi: '#c3ef7c', rim: '#69922b', cheek: '#fb7185' },
  '818cf8': { base: '#818cf8', hi: '#b4bbfc', rim: '#4f46e5', cheek: '#f472b6' },
  'f472b6': { base: '#f472b6', hi: '#f9a8d4', rim: '#be185d', cheek: '#fda4af' },
};

export function parseFaceTraits(spec: string): FaceTraits {
  const clean = spec.startsWith('rosto:') ? spec.slice(6) : spec;
  const [shape, color, eyes, mouth, accessory, pattern, blush] = clean.split('.');
  return {
    shape: VALID_SHAPES.includes(shape) ? shape : 'circulo',
    color: VALID_COLORS.includes(color) ? color : '34d399',
    eyes: VALID_EYES.includes(eyes) ? eyes : 'redondos',
    mouth: VALID_MOUTHS.includes(mouth) ? mouth : 'sorriso',
    accessory: VALID_ACCESSORIES.includes(accessory) ? accessory : 'nenhum',
    pattern: VALID_PATTERNS.includes(pattern) ? pattern : 'liso',
    blush: blush === '1',
  };
}

function hashPhase(traits: FaceTraits): string {
  const str = `${traits.shape}.${traits.color}.${traits.eyes}.${traits.mouth}.${traits.accessory}.${traits.pattern}.${traits.blush ? '1' : '0'}`;
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `-${((h >>> 0) % 3400) / 1000}s`;
}

function renderBodyShape(shape: string, fill: string) {
  switch (shape) {
    case 'circulo':
      return <circle cx={60} cy={62} r={38} fill={fill} />;
    case 'quadrado':
      return <rect x={22} y={24} width={76} height={76} rx={24} fill={fill} />;
    case 'gota':
      return <path d="M60 20 C84 22 98 46 96 70 C94 90 78 100 60 100 C42 100 26 90 24 70 C22 46 36 22 60 20 Z" fill={fill} />;
    case 'capsula':
      return <rect x={18} y={30} width={84} height={66} rx={33} fill={fill} />;
    case 'estrela':
      return <path d="M60 20 C72 20 82 26 90 36 C98 46 100 60 96 74 C92 88 78 100 60 100 C42 100 28 88 24 74 C20 60 22 46 30 36 C38 26 48 20 60 20 Z" fill={fill} />;
    default:
      return <circle cx={60} cy={62} r={38} fill={fill} />;
  }
}

function renderPattern(pattern: string, clipId: string) {
  if (pattern === 'listras') {
    return (
      <g clipPath={`url(#${clipId})`} opacity={0.14}>
        <rect x={10} y={76} width={100} height={8} fill="#0f172a" />
        <rect x={10} y={90} width={100} height={8} fill="#0f172a" />
      </g>
    );
  }
  if (pattern === 'bolinhas') {
    return (
      <g clipPath={`url(#${clipId})`} opacity={0.15} fill="#0f172a">
        <circle cx={32} cy={38} r={4} />
        <circle cx={88} cy={42} r={3.5} />
        <circle cx={28} cy={82} r={3.5} />
        <circle cx={90} cy={80} r={4.5} />
        <circle cx={60} cy={92} r={3} />
      </g>
    );
  }
  return null;
}

function renderEyes(eyes: string) {
  switch (eyes) {
    case 'redondos':
      return (
        <g className="agent-face_lid__rQwwp">
          <ellipse cx={45} cy={59} rx={6.5} ry={7.5} fill="#fff" />
          <ellipse cx={75} cy={59} rx={6.5} ry={7.5} fill="#fff" />
          <g className="agent-face_pupils__2Wxtr">
            <circle cx={46} cy={60} r={4} fill="#0f172a" />
            <circle cx={76} cy={60} r={4} fill="#0f172a" />
            <circle cx={44.5} cy={58} r={1.6} fill="#fff" />
            <circle cx={74.5} cy={58} r={1.6} fill="#fff" />
          </g>
        </g>
      );
    case 'grandes':
      return (
        <g className="agent-face_lid__rQwwp">
          <circle cx={44} cy={59} r={9} fill="#fff" />
          <circle cx={76} cy={59} r={9} fill="#fff" />
          <g className="agent-face_pupils__2Wxtr">
            <circle cx={45} cy={60} r={5.5} fill="#0f172a" />
            <circle cx={77} cy={60} r={5.5} fill="#0f172a" />
            <circle cx={43} cy={57.5} r={2.2} fill="#fff" />
            <circle cx={75} cy={57.5} r={2.2} fill="#fff" />
            <circle cx={47} cy={62.5} r={1} fill="#fff" />
            <circle cx={79} cy={62.5} r={1} fill="#fff" />
          </g>
        </g>
      );
    case 'felizes':
      return (
        <g className="agent-face_lid__rQwwp" fill="none" stroke="#0f172a" strokeWidth={3.6} strokeLinecap="round">
          <path d="M38 61 Q45 52 52 61" />
          <path d="M68 61 Q75 52 82 61" />
        </g>
      );
    case 'piscando':
      return (
        <g className="agent-face_lid__rQwwp">
          <ellipse cx={45} cy={59} rx={6.5} ry={7.5} fill="#fff" />
          <g className="agent-face_pupils__2Wxtr">
            <circle cx={46} cy={60} r={4} fill="#0f172a" />
            <circle cx={44.5} cy={58} r={1.6} fill="#fff" />
          </g>
          <path d="M68 60 Q75 53 82 60" fill="none" stroke="#0f172a" strokeWidth={3.5} strokeLinecap="round" />
        </g>
      );
    case 'ciclope':
      return (
        <g className="agent-face_lid__rQwwp">
          <circle cx={60} cy={57} r={12} fill="#fff" />
          <g className="agent-face_pupils__2Wxtr">
            <circle cx={61} cy={58} r={7} fill="#0f172a" />
            <circle cx={58.5} cy={55} r={2.6} fill="#fff" />
            <circle cx={63.5} cy={61} r={1.2} fill="#fff" />
          </g>
        </g>
      );
    case 'oculos':
      return (
        <g className="agent-face_shades__NYDWK">
          <rect x={31} y={51} width={25} height={16} rx={5} fill="#0f172a" />
          <rect x={64} y={51} width={25} height={16} rx={5} fill="#0f172a" />
          <line x1={56} y1={57} x2={64} y2={57} stroke="#0f172a" strokeWidth={3} />
          <line x1={35} y1={55} x2={41} y2={63} stroke="#fff" strokeWidth={2} strokeLinecap="round" opacity={0.55} />
          <line x1={68} y1={55} x2={74} y2={63} stroke="#fff" strokeWidth={2} strokeLinecap="round" opacity={0.55} />
        </g>
      );
    default:
      return null;
  }
}

function renderMouth(mouth: string) {
  switch (mouth) {
    case 'sorriso':
      return <path d="M51 75 Q60 83 69 75" fill="none" stroke="#0f172a" strokeWidth={3.2} strokeLinecap="round" />;
    case 'aberta':
      return (
        <g>
          <path d="M49 73 Q60 73 71 73 Q70 86 60 86 Q50 86 49 73 Z" fill="#0f172a" />
          <ellipse cx={60} cy={82} rx={6} ry={3.2} fill="#fb7185" />
        </g>
      );
    case 'gatinho':
      return <path d="M50 76 Q55 81 60 76 Q65 81 70 76" fill="none" stroke="#0f172a" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />;
    case 'reta':
      return <line x1={52} y1={77} x2={68} y2={77} stroke="#0f172a" strokeWidth={3.2} strokeLinecap="round" />;
    case 'uau':
      return <ellipse cx={60} cy={78} rx={4.5} ry={5.5} fill="#0f172a" />;
    default:
      return null;
  }
}

function renderAccessory(accessory: string, palette: { base: string; hi: string }) {
  switch (accessory) {
    case 'nenhum':
      return null;
    case 'antena':
      return (
        <g>
          <line x1={60} y1={24} x2={60} y2={11} stroke="#0f172a" strokeWidth={3} strokeLinecap="round" />
          <circle cx={60} cy={9} r={5} fill="#facc15" />
          <circle cx={58.5} cy={7.5} r={1.8} fill="#fff" opacity={0.8} />
        </g>
      );
    case 'topete':
      return (
        <path
          d="M54 25 C50 14 62 10 66 19 C70 12 78 18 71 26 Z"
          fill={palette.base}
          stroke={palette.hi}
          strokeWidth={1.5}
        />
      );
    case 'laço':
      return (
        <g transform="translate(76 26) rotate(16)">
          <path d="M0 0 L-11 -6 L-11 6 Z" fill="#f43f5e" />
          <path d="M0 0 L11 -6 L11 6 Z" fill="#f43f5e" />
          <circle cx={0} cy={0} r={3.2} fill="#be123c" />
        </g>
      );
    case 'boné':
      return (
        <g>
          <path d="M26 36 C28 20 44 14 60 14 C76 14 90 22 92 36 Z" fill="#1e293b" />
          <path d="M24 35 Q60 30 98 35 Q104 36 102 39 Q62 36 24 38 Z" fill="#0f172a" />
          <circle cx={60} cy={14} r={2.5} fill="#64748b" />
        </g>
      );
    case 'fone':
      return (
        <g>
          <path d="M22 58 A38 38 0 0 1 98 58" fill="none" stroke="#1e293b" strokeWidth={5} strokeLinecap="round" />
          <rect x={15} y={50} width={10} height={20} rx={5} fill="#1e293b" />
          <rect x={95} y={50} width={10} height={20} rx={5} fill="#1e293b" />
        </g>
      );
    case 'coroa':
      return (
        <g>
          <path
            d="M42 26 L45 12 L54 20 L60 10 L66 20 L75 12 L78 26 Z"
            fill="#facc15"
            stroke="#ca8a04"
            strokeWidth={1.5}
            strokeLinejoin="round"
          />
          <circle cx={60} cy={18} r={1.8} fill="#ef4444" />
        </g>
      );
    case 'óculos':
      return (
        <g fill="none" stroke="#0f172a" strokeWidth={2.6}>
          <circle cx={45} cy={59} r={10} />
          <circle cx={75} cy={59} r={10} />
          <line x1={55} y1={59} x2={65} y2={59} />
        </g>
      );
    default:
      return null;
  }
}

export type AgentLocomotion = 'idle' | 'running' | 'jumping' | 'landing';

export interface AgentFaceProps {
  traits?: FaceTraits;
  size?: number;
  status?: 'respondendo' | 'digitando' | 'assumiu' | 'semnumero' | 'semchave';
  interactive?: boolean;
  showFeet?: boolean;
  hideGroundShadow?: boolean;
  locomotion?: AgentLocomotion;
  reaction?: AgentMascotReaction;
  reactionKey?: number;
  qrBounce?: boolean;
  speechBubble?: boolean;
  speechBubbleSide?: 'right' | 'left';
  className?: string;
}

const DEFAULT_FACE_TRAITS: FaceTraits = parseFaceTraits(
  'rosto:circulo.34d399.grandes.sorriso.antena.liso.1'
);

export const AgentFace: React.FC<AgentFaceProps> = ({
  traits = DEFAULT_FACE_TRAITS,
  size = 44,
  status = 'respondendo',
  interactive = true,
  showFeet = false,
  hideGroundShadow = false,
  locomotion = 'idle',
  reaction = 'none',
  reactionKey = 0,
  qrBounce = false,
  speechBubble = false,
  speechBubbleSide = 'right',
  className,
}) => {
  const rawId = useId().replace(/:/g, '');
  const gradId = `fg-${rawId}`;
  const clipId = `fc-${rawId}`;
  const palette = COLOR_MAP[traits.color] || COLOR_MAP['34d399'];
  const phase = hashPhase(traits);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const faceRef = useRef<SVGGElement | null>(null);
  const [booping, setBooping] = useState(false);
  const [tracking, setTracking] = useState(false);
  const [winkToggled, setWinkToggled] = useState(false);
  const boopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (boopTimerRef.current) clearTimeout(boopTimerRef.current);
    };
  }, []);

  const canTrack = interactive && status !== 'semnumero' && status !== 'digitando';

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (!canTrack || !svgRef.current || !faceRef.current) return;
      const rect = svgRef.current.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const dx = Math.max(-1, Math.min(1, (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)));
      const dy = Math.max(-1, Math.min(1, (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)));
      setTracking(true);
      svgRef.current
        .querySelectorAll<SVGGElement>('.agent-face_pupils__2Wxtr')
        .forEach((el) => {
          el.style.transform = `translate(${(3.2 * dx).toFixed(2)}px, ${(2.4 * dy).toFixed(2)}px)`;
        });
      faceRef.current.style.transform = `translate(${(1.2 * dx).toFixed(2)}px, ${(0.9 * dy).toFixed(2)}px)`;
    },
    [canTrack]
  );

  const handlePointerLeave = useCallback(() => {
    if (!svgRef.current || !faceRef.current) return;
    setTracking(false);
    svgRef.current
      .querySelectorAll<SVGGElement>('.agent-face_pupils__2Wxtr')
      .forEach((el) => {
        el.style.transform = '';
      });
    faceRef.current.style.transform = '';
  }, []);

  const handleClick = useCallback(() => {
    if (!interactive) return;
    setWinkToggled((prev) => !prev);
    setBooping(false);
    requestAnimationFrame(() => {
      setBooping(true);
      if (boopTimerRef.current) clearTimeout(boopTimerRef.current);
      boopTimerRef.current = setTimeout(() => setBooping(false), 560);
    });
  }, [interactive]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<SVGSVGElement>) => {
      if (!interactive) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleClick();
      }
    },
    [interactive, handleClick],
  );

  const effectiveReaction: AgentMascotReaction =
    reaction !== 'none' ? reaction : winkToggled ? 'wink' : 'none';

  const svgClasses = [
    'agent-face_face__VtBD_',
    interactive ? 'agent-face_interactive__ApieM' : '',
    booping && !winkToggled ? 'agent-face_boop__6Oxyf' : '',
    tracking ? 'agent-face_tracking__9b6u0' : '',
    qrBounce ? 'agent-face_qrBounce' : '',
    winkToggled ? 'agent-face_winkToggled' : '',
    className || '',
  ]
    .filter(Boolean)
    .join(' ');

  const isCyclops = traits.eyes === 'ciclope';

  return (
    <svg
      ref={svgRef}
      data-testid="agent-face"
      viewBox={showFeet ? '0 0 120 132' : '0 0 120 120'}
      width={size}
      height={size}
      className={svgClasses}
      data-state={status}
      data-feet={showFeet ? 'true' : 'false'}
      data-locomotion={locomotion}
      data-reaction={effectiveReaction}
      data-wink-toggle={winkToggled ? 'true' : undefined}
      data-qr-bounce={qrBounce ? 'true' : undefined}
      data-speech-bubble={speechBubble ? 'true' : undefined}
      data-speech-side={speechBubbleSide}
      style={
        {
          '--face-phase': phase,
          overflow: effectiveReaction !== 'none' || speechBubble ? 'visible' : undefined,
        } as React.CSSProperties
      }
      aria-hidden={interactive ? undefined : 'true'}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-pressed={interactive ? effectiveReaction === 'wink' : undefined}
      aria-label={interactive ? 'Alternar piscada feliz do mascote' : undefined}
      onPointerMove={interactive ? handlePointerMove : undefined}
      onPointerLeave={interactive ? handlePointerLeave : undefined}
      onClick={interactive ? handleClick : undefined}
      onKeyDown={interactive ? handleKeyDown : undefined}
    >
      <defs>
        <radialGradient id={gradId} cx="36%" cy="28%" r="72%">
          <stop offset="0%" stopColor={palette.hi} />
          <stop offset="58%" stopColor={palette.base} />
          <stop offset="100%" stopColor={palette.rim} />
        </radialGradient>
        <clipPath id={clipId}>{renderBodyShape(traits.shape, '#000')}</clipPath>
      </defs>
      {!hideGroundShadow && (
        <ellipse
          className="agent-face_ground__dVjCi"
          cx={60}
          cy={showFeet ? 122 : 108}
          rx={showFeet ? 28 : 26}
          ry={4}
          fill="#0f172a"
          opacity={0.18}
        />
      )}
      {reaction === 'celebrate' && (
        <circle
          key={`halo-${reactionKey}`}
          className="agent-face_celebrateHalo"
          cx={60}
          cy={62}
          r={48}
          fill="none"
          stroke="#facc15"
          strokeWidth={4}
          strokeDasharray="10 8"
          strokeLinecap="round"
        />
      )}
      <g key={`boopg-${reaction}-${reactionKey}`} className="agent-face_boopg__rifIj">
        {showFeet && (
          <g className="agent-face_feet__wrap">
            <g className="agent-face_foot__left">
              <rect x={42} y={91} width={8} height={15} rx={4} fill={palette.rim} />
              <rect
                x={29}
                y={102}
                width={24}
                height={13}
                rx={6.5}
                fill={palette.rim}
                stroke="#0f172a"
                strokeOpacity={0.22}
                strokeWidth={1.6}
              />
              <ellipse cx={39} cy={106} rx={6} ry={2.3} fill={palette.hi} opacity={0.68} />
              <line
                x1={34}
                y1={112.4}
                x2={49}
                y2={112.4}
                stroke="#fff"
                strokeWidth={2}
                strokeLinecap="round"
                opacity={0.88}
              />
            </g>
            <g className="agent-face_foot__right">
              <rect x={70} y={91} width={8} height={15} rx={4} fill={palette.rim} />
              <rect
                x={67}
                y={102}
                width={24}
                height={13}
                rx={6.5}
                fill={palette.rim}
                stroke="#0f172a"
                strokeOpacity={0.22}
                strokeWidth={1.6}
              />
              <ellipse cx={77} cy={106} rx={6} ry={2.3} fill={palette.hi} opacity={0.68} />
              <line
                x1={71}
                y1={112.4}
                x2={86}
                y2={112.4}
                stroke="#fff"
                strokeWidth={2}
                strokeLinecap="round"
                opacity={0.88}
              />
            </g>
          </g>
        )}
        <g className="agent-face_float__JbbDt">
          {/* Left cheering arm (visible during celebrate) */}
          <g className="agent-face_cheerArmLeft">
            <rect
              x={10}
              y={54}
              width={20}
              height={16}
              rx={8}
              transform="rotate(-24 20 62)"
              fill={palette.base}
              stroke="#0f172a"
              strokeOpacity={0.22}
              strokeWidth={1.6}
            />
            <ellipse cx={14} cy={56} rx={4.5} ry={3} transform="rotate(-24 14 56)" fill={palette.hi} opacity={0.65} />
            <circle cx={20} cy={52} r={4.2} fill={palette.base} stroke="#0f172a" strokeOpacity={0.18} strokeWidth={1.2} />
          </g>
          {/* Right waving / cheering arm (visible during wave & celebrate) */}
          <g className="agent-face_waveArm">
            <rect
              x={90}
              y={54}
              width={20}
              height={16}
              rx={8}
              transform="rotate(24 100 62)"
              fill={palette.base}
              stroke="#0f172a"
              strokeOpacity={0.22}
              strokeWidth={1.6}
            />
            <ellipse cx={106} cy={56} rx={4.5} ry={3} transform="rotate(24 106 56)" fill={palette.hi} opacity={0.65} />
            <circle cx={100} cy={52} r={4.2} fill={palette.base} stroke="#0f172a" strokeOpacity={0.18} strokeWidth={1.2} />
            <g
              className="agent-face_waveArcs"
              fill="none"
              stroke={palette.rim}
              strokeWidth={2.2}
              strokeLinecap="round"
            >
              <path d="M111 45 Q116 49 114 54" />
              <path d="M116 41 Q122 47 119 55" />
            </g>
          </g>
          <g className="agent-face_bodyg__6ztoI">
            {renderBodyShape(traits.shape, `url(#${gradId})`)}
            {renderPattern(traits.pattern, clipId)}
            <ellipse
              cx={46}
              cy={36}
              rx={14}
              ry={6}
              transform="rotate(-18 46 36)"
              fill="#fff"
              opacity={0.28}
              clipPath={`url(#${clipId})`}
            />
          </g>
          {traits.blush && (
            <g opacity={0.45} fill={palette.cheek}>
              <ellipse cx={33} cy={69} rx={6} ry={3.2} />
              <ellipse cx={87} cy={69} rx={6} ry={3.2} />
            </g>
          )}
          <g ref={faceRef} style={{ transition: 'transform 0.14s ease-out' }}>
            {renderEyes(traits.eyes)}
            <g
              className="agent-face_closed__74Zzw"
              fill="none"
              stroke="#0f172a"
              strokeWidth={3.2}
              strokeLinecap="round"
            >
              {isCyclops ? (
                <path d="M50 58 Q60 65 70 58" />
              ) : (
                <>
                  <path d="M38 60 Q45 66 52 60" />
                  <path d="M68 60 Q75 66 82 60" />
                </>
              )}
            </g>
            <g
              className="agent-face_happy__sCDOg"
              fill="none"
              stroke="#0f172a"
              strokeWidth={3.6}
              strokeLinecap="round"
            >
              {isCyclops ? (
                <path d="M50 60 Q60 50 70 60" />
              ) : (
                <>
                  <path d="M38 61 Q45 52 52 61" />
                  <path d="M68 61 Q75 52 82 61" />
                </>
              )}
            </g>
            <g
              className="agent-face_brow__fOFGg"
              fill="none"
              stroke="#0f172a"
              strokeWidth={3}
              strokeLinecap="round"
            >
              <line x1={37} y1={49} x2={51} y2={46} />
              <line x1={83} y1={49} x2={69} y2={46} />
            </g>
            <g className="agent-face_wink">
              {/* Warm rosy happy cheek glow */}
              <ellipse className="agent-face_winkCheek" cx={33} cy={69} rx={7.5} ry={4.2} fill="#fb7185" opacity={0.55} />
              <ellipse className="agent-face_winkCheek" cx={87} cy={69} rx={7.5} ry={4.2} fill="#fb7185" opacity={0.55} />
              {isCyclops ? (
                <path
                  className="agent-face_winkLid"
                  d="M48 58 Q60 66 72 58"
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth={4}
                  strokeLinecap="round"
                />
              ) : (
                <>
                  {/* Open sparkling left eye with star specular highlight */}
                  <ellipse cx={45} cy={59} rx={7.2} ry={8.2} fill="#fff" />
                  <circle cx={46} cy={60} r={4.6} fill="#0f172a" />
                  <path
                    className="agent-face_winkEyeGlint"
                    d="M44 54.4 L45 56.8 L47.4 57.8 L45 58.8 L44 61.2 L43 58.8 L40.6 57.8 L43 56.8 Z"
                    fill="#fff"
                  />
                  <circle cx={48.3} cy={62.4} r={1.25} fill="#fef08a" />
                  {/* Happy winking right eye arc */}
                  <path
                    className="agent-face_winkLid"
                    d="M67 60 Q75 50 83 60"
                    fill="none"
                    stroke="#0f172a"
                    strokeWidth={3.9}
                    strokeLinecap="round"
                  />
                </>
              )}
              {/* Primary golden sparkle */}
              <path
                className="agent-face_winkSparkle"
                d="M90 42 L91.8 47.2 L97 49 L91.8 50.8 L90 56 L88.2 50.8 L83 49 L88.2 47.2 Z"
                fill="#facc15"
                stroke="#fff"
                strokeWidth={0.9}
              />
              {/* Secondary twinkling eye-corner mini sparkles */}
              <path
                className="agent-face_winkSparkleMini"
                d="M37 43 L38.2 46.2 L41.4 47.4 L38.2 48.6 L37 51.8 L35.8 48.6 L32.6 47.4 L35.8 46.2 Z"
                fill="#facc15"
                stroke="#fff"
                strokeWidth={0.85}
              />
              <circle
                className="agent-face_winkSparkleMini agent-face_winkSparkleDot"
                cx={85}
                cy={62.5}
                r={2.5}
                fill="#fef08a"
                stroke="#fff"
                strokeWidth={0.75}
              />
            </g>
            <g className="agent-face_mouth__8__Vi">{renderMouth(traits.mouth)}</g>
            <g className="agent-face_mouthCheer">
              <path d="M46 72 Q60 72 74 72 Q73 88 60 88 Q47 88 46 72 Z" fill="#0f172a" />
              <ellipse cx={60} cy={83.5} rx={7} ry={3.8} fill="#fb7185" />
              <path d="M51 74 Q60 75.5 69 74" fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" />
            </g>
            <g className="agent-face_mouthWow__i8MgC">
              <ellipse cx={60} cy={78} rx={5} ry={6} fill="#0f172a" />
            </g>
          </g>
          {renderAccessory(traits.accessory, palette)}
          <path
            className="agent-face_sweat__hALgq"
            d="M92 42 C96 48 96 53 92 55 C88 53 88 48 92 42 Z"
            fill="#38bdf8"
          />
          <g className="agent-face_typing__iSAb2">
            <rect x={76} y={14} width={34} height={20} rx={10} fill="#fff" stroke="#0f172a" strokeWidth={2.5} />
            <circle cx={85} cy={24} r={2.3} fill="#0f172a" />
            <circle cx={93} cy={24} r={2.3} fill="#0f172a" />
            <circle cx={101} cy={24} r={2.3} fill="#0f172a" />
          </g>
          <g className="agent-face_badge__q_Duj">
            <circle cx={94} cy={24} r={11} fill="#f59e0b" stroke="#fff" strokeWidth={2.5} />
            <rect x={92.3} y={17} width={3.4} height={8.5} rx={1.7} fill="#fff" />
            <circle cx={94} cy={29.2} r={1.9} fill="#fff" />
          </g>
        </g>
      </g>
      <g
        className="agent-face_zz__UUNuq"
        fill="#64748b"
        fontFamily="ui-rounded, system-ui, sans-serif"
        fontWeight={800}
      >
        <text x={88} y={32} fontSize={14}>
          z
        </text>
        <text x={96} y={22} fontSize={18}>
          Z
        </text>
      </g>
      <g
        className={`agent-face_speechBubble ${
          speechBubbleSide === 'left' ? 'agent-face_speechBubbleLeft' : 'agent-face_speechBubbleRight'
        }`}
        aria-hidden="true"
      >
        <g className="agent-face_speechBubbleFloat">
          <path
            className="agent-face_speechShell"
            d={
              speechBubbleSide === 'left'
                ? 'M13 -22 H-17 A19 19 0 0 0 -17 16 H13 Q17 16 21 19 Q30 25 33 24 Q35 23 31 16 Q29 12 28.5 8 A19 19 0 0 0 13 -22 Z'
                : 'M107 -22 H137 A19 19 0 0 1 137 16 H107 Q103 16 99 19 Q90 25 87 24 Q85 23 89 16 Q91 12 91.5 8 A19 19 0 0 1 107 -22 Z'
            }
          />
          <circle
            className="agent-face_speechDot"
            cx={speechBubbleSide === 'left' ? -18 : 106}
            cy={-3}
            r={4.6}
          />
          <circle
            className="agent-face_speechDot"
            cx={speechBubbleSide === 'left' ? -2 : 122}
            cy={-3}
            r={4.6}
          />
          <circle
            className="agent-face_speechDot"
            cx={speechBubbleSide === 'left' ? 14 : 138}
            cy={-3}
            r={4.6}
          />
        </g>
      </g>
      {reaction === 'celebrate' && (
        <g key={`confetti-${reactionKey}`} className="agent-face_confetti">
          <rect
            className="agent-face_confettiPiece"
            x={26}
            y={22}
            width={7}
            height={4}
            rx={1.5}
            fill="#f43f5e"
            style={{ '--cx': '-18px', '--cy': '-22px', '--confetti-delay': '0ms' } as React.CSSProperties}
          />
          <circle
            className="agent-face_confettiPiece"
            cx={44}
            cy={18}
            r={3.5}
            fill="#38bdf8"
            style={{ '--cx': '-10px', '--cy': '-28px', '--confetti-delay': '40ms' } as React.CSSProperties}
          />
          <rect
            className="agent-face_confettiPiece"
            x={72}
            y={16}
            width={7}
            height={4}
            rx={1.5}
            fill="#facc15"
            style={{ '--cx': '14px', '--cy': '-26px', '--confetti-delay': '20ms' } as React.CSSProperties}
          />
          <circle
            className="agent-face_confettiPiece"
            cx={92}
            cy={24}
            r={3.5}
            fill="#a78bfa"
            style={{ '--cx': '22px', '--cy': '-18px', '--confetti-delay': '70ms' } as React.CSSProperties}
          />
          <path
            className="agent-face_confettiPiece"
            d="M18 38 L20 43 L25 45 L20 47 L18 52 L16 47 L11 45 L16 43 Z"
            fill="#facc15"
            style={{ '--cx': '-20px', '--cy': '-12px', '--confetti-delay': '60ms' } as React.CSSProperties}
          />
          <path
            className="agent-face_confettiPiece"
            d="M102 36 L104 41 L109 43 L104 45 L102 50 L100 45 L95 43 L100 41 Z"
            fill="#34d399"
            style={{ '--cx': '20px', '--cy': '-14px', '--confetti-delay': '90ms' } as React.CSSProperties}
          />
          <rect
            className="agent-face_confettiPiece"
            x={58}
            y={12}
            width={6}
            height={6}
            rx={1.5}
            fill="#fb923c"
            style={{ '--cx': '2px', '--cy': '-30px', '--confetti-delay': '10ms' } as React.CSSProperties}
          />
          <circle
            className="agent-face_confettiPiece"
            cx={12}
            cy={60}
            r={3}
            fill="#f472b6"
            style={{ '--cx': '-16px', '--cy': '-20px', '--confetti-delay': '110ms' } as React.CSSProperties}
          />
          <circle
            className="agent-face_confettiPiece"
            cx={108}
            cy={58}
            r={3}
            fill="#38bdf8"
            style={{ '--cx': '16px', '--cy': '-22px', '--confetti-delay': '100ms' } as React.CSSProperties}
          />
          {/* Floating conversion badge (+$) */}
          <g className="agent-face_coinBadge">
            <rect
              x={38}
              y={-2}
              width={44}
              height={18}
              rx={9}
              fill="#009966"
              stroke="#fff"
              strokeWidth={2}
            />
            <text
              x={60}
              y={11}
              textAnchor="middle"
              fill="#fff"
              fontFamily="ui-sans-serif, system-ui, sans-serif"
              fontSize={10}
              fontWeight={800}
            >
              +1 venda
            </text>
          </g>
        </g>
      )}
    </svg>
  );
};
