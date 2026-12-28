import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';

interface AdminOperationProgressProps {
  active: boolean;
  title: string;
  stages: readonly string[];
  completeMessage?: string | null;
  errorMessage?: string | null;
  estimatedMs?: number;
  testId?: string;
}

type VisualPhase = 'idle' | 'running' | 'done' | 'error';

export function AdminOperationProgress({
  active,
  title,
  stages,
  completeMessage,
  errorMessage,
  estimatedMs = 2600,
  testId = 'admin-operation-progress',
}: AdminOperationProgressProps) {
  const [phase, setPhase] = useState<VisualPhase>(active ? 'running' : 'idle');
  const [progress, setProgress] = useState<number>(active ? 8 : 0);
  const [stageIndex, setStageIndex] = useState<number>(0);
  const wasActiveRef = useRef(active);
  const startTimeRef = useRef<number>(0);
  const hideTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }

    if (active) {
      wasActiveRef.current = true;
      startTimeRef.current = Date.now();
      setPhase('running');
      setProgress(10);
      setStageIndex(0);

      const safeEstimate = Math.max(900, estimatedMs);
      const tickId = window.setInterval(() => {
        const elapsed = Date.now() - startTimeRef.current;
        // Smooth asymptotic progression: climbs quickly at first, glides gently up to 92%.
        const ratio = elapsed / safeEstimate;
        const curved = Math.round(10 + 82 * (1 - Math.exp(-ratio * 2.15)));
        const nextPercent = Math.min(92, Math.max(10, curved));
        setProgress(nextPercent);

        if (stages.length > 1) {
          const normalized = (nextPercent - 10) / 82;
          const nextIdx = Math.min(
            stages.length - 1,
            Math.floor(normalized * stages.length),
          );
          setStageIndex(nextIdx);
        }
      }, 90);

      return () => {
        window.clearInterval(tickId);
      };
    }

    if (wasActiveRef.current) {
      wasActiveRef.current = false;
      const failed = Boolean(errorMessage);
      setPhase(failed ? 'error' : 'done');
      setProgress(100);
      setStageIndex(Math.max(0, stages.length - 1));

      hideTimerRef.current = window.setTimeout(() => {
        setPhase('idle');
        setProgress(0);
      }, failed ? 2600 : 1400);
    }
  }, [active, estimatedMs, errorMessage, stages.length]);

  if (phase === 'idle') return null;

  const isRunning = phase === 'running';
  const isError = phase === 'error';
  const isDone = phase === 'done';

  const statusText = isRunning
    ? stages[stageIndex] ?? title
    : isError
      ? errorMessage || 'Não foi possível concluir a operação.'
      : completeMessage || 'Concluído com sucesso.';

  return (
    <div
      data-testid={testId}
      role="status"
      aria-live="polite"
      className={`app-panel-enter rounded-lg border px-3.5 py-3 space-y-2 transition-colors duration-200 ${
        isError
          ? 'bg-rose-50/80 border-rose-200 dark:bg-rose-950/40 dark:border-rose-800/80'
          : isDone
            ? 'bg-emerald-50/90 border-emerald-300 dark:bg-emerald-950/50 dark:border-emerald-700/80'
            : 'bg-slate-50/95 border-emerald-200/90 dark:bg-slate-950/80 dark:border-emerald-800/70'
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          {isRunning && (
            <Loader2
              className="w-4 h-4 text-emerald-600 dark:text-emerald-400 animate-spin shrink-0"
              aria-hidden="true"
            />
          )}
          {isDone && (
            <CheckCircle2
              className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0"
              aria-hidden="true"
            />
          )}
          {isError && (
            <AlertCircle
              className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0"
              aria-hidden="true"
            />
          )}
          <div className="min-w-0">
            <p
              className={`text-xs font-semibold truncate ${
                isError
                  ? 'text-rose-900 dark:text-rose-200'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {title}
            </p>
            <p
              className={`text-[11px] truncate ${
                isError
                  ? 'text-rose-700 dark:text-rose-300'
                  : isDone
                    ? 'text-emerald-800 dark:text-emerald-300'
                    : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {statusText}
            </p>
          </div>
        </div>
        <span
          className={`text-[11px] font-mono font-semibold tabular-nums shrink-0 ${
            isError
              ? 'text-rose-700 dark:text-rose-300'
              : 'text-emerald-800 dark:text-emerald-300'
          }`}
        >
          {progress}%
        </span>
      </div>

      <div
        role="progressbar"
        aria-label={title}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        className={`relative h-2 w-full overflow-hidden rounded-full ${
          isError
            ? 'bg-rose-200/70 dark:bg-rose-900/50'
            : 'bg-emerald-100/90 dark:bg-slate-800'
        }`}
      >
        <div
          className={`relative h-full overflow-hidden rounded-full transition-[width] duration-300 ease-out ${
            isError
              ? 'bg-rose-600 dark:bg-rose-500'
              : isDone
                ? 'bg-emerald-600 dark:bg-emerald-400'
                : 'bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 dark:from-emerald-500 dark:via-emerald-400 dark:to-teal-400'
          }`}
          style={{ width: `${progress}%` }}
        >
          {isRunning && <span className="admin-progress-shimmer" aria-hidden="true" />}
        </div>
      </div>
    </div>
  );
}
