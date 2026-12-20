import type { CSSProperties } from 'react';

interface AnimatedCheckIconProps {
  size?: number;
  className?: string;
  strokeWidth?: number;
  withCircle?: boolean;
}

export function AnimatedCheckIcon({
  size = 16,
  className = 'text-emerald-600 dark:text-emerald-400',
  strokeWidth = 2.4,
  withCircle = false,
}: AnimatedCheckIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 cf-check-pop ${className}`}
    >
      {withCircle && (
        <circle
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth={strokeWidth - 0.3}
          strokeOpacity={0.35}
          className="cf-circle-stroke"
        />
      )}
      <path
        d="M6.5 12.6L10.3 16.4L17.8 8.4"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="cf-check-stroke"
      />
    </svg>
  );
}

const BURST_RAYS: Array<{ x: number; y: number; color: string; delay: number }> = [
  { x: -16, y: -14, color: '#10b981', delay: 0 },
  { x: 0, y: -19, color: '#34d399', delay: 30 },
  { x: 16, y: -14, color: '#059669', delay: 15 },
  { x: 20, y: 0, color: '#2dd4bf', delay: 45 },
  { x: 15, y: 15, color: '#10b981', delay: 25 },
  { x: -15, y: 15, color: '#34d399', delay: 40 },
  { x: -20, y: 0, color: '#059669', delay: 10 },
  { x: 0, y: 19, color: '#2dd4bf', delay: 35 },
];

interface CompletionBurstProps {
  active: boolean;
  triggerKey?: string | number;
  className?: string;
}

export function CompletionBurst({ active, triggerKey, className = '' }: CompletionBurstProps) {
  if (!active) return null;
  return (
    <span
      key={triggerKey}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 flex items-center justify-center ${className}`}
    >
      {BURST_RAYS.map((ray, idx) => (
        <span
          key={idx}
          className="cf-burst-dot"
          style={
            {
              backgroundColor: ray.color,
              animationDelay: `${ray.delay}ms`,
              '--burst-x': `${ray.x}px`,
              '--burst-y': `${ray.y}px`,
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
}

interface FieldCompletionBarProps {
  percent: number;
  complete?: boolean;
  heightClass?: string;
  className?: string;
  shineKey?: string | number;
  trackClassName?: string;
}

export function FieldCompletionBar({
  percent,
  complete,
  heightClass = 'h-1.5',
  className = '',
  shineKey,
  trackClassName = 'bg-slate-200 dark:bg-slate-700',
}: FieldCompletionBarProps) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const isDone = complete ?? clamped >= 100;
  return (
    <div
      className={`relative overflow-hidden rounded-full ${heightClass} ${trackClassName} ${className}`}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`h-full w-full origin-left rounded-full transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
          isDone
            ? 'bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600'
            : clamped >= 50
              ? 'bg-emerald-600 dark:bg-emerald-500'
              : 'bg-amber-500 dark:bg-amber-400'
        }`}
        style={{ transform: `scaleX(${clamped / 100})` }}
      />
      {isDone && <span key={shineKey ?? 'done'} className="cf-bar-shine-sweep" aria-hidden="true" />}
    </div>
  );
}
