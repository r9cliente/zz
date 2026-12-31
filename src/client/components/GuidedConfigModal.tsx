import { useEffect, useId, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';

export interface GuidedModalStep {
  id: string;
  label: string;
  description?: string;
}

interface GuidedConfigModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  steps?: GuidedModalStep[];
  currentStep?: number;
  onStepChange?: (nextIndex: number) => void;
  size?: 'md' | 'lg' | 'xl';
  /** Custom footer right-side action (replaces default "Concluir" on the last step) */
  primaryAction?: ReactNode;
  /** Optional left-side status message in footer */
  footerStatus?: ReactNode;
  /** Text for final step close button when primaryAction is omitted */
  finishLabel?: string;
  /** Optional callback before closing on final step */
  onFinish?: () => void;
  children: ReactNode;
}

const SIZE_CLASSES: Record<NonNullable<GuidedConfigModalProps['size']>, string> = {
  md: 'max-w-2xl',
  lg: 'max-w-3xl',
  xl: 'max-w-5xl',
};

export function GuidedConfigModal({
  open,
  onClose,
  title,
  subtitle,
  steps,
  currentStep = 0,
  onStepChange,
  size = 'lg',
  primaryAction,
  footerStatus,
  finishLabel = 'Concluir',
  onFinish,
  children,
}: GuidedConfigModalProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const hasSteps = Boolean(steps && steps.length > 1);
  const totalSteps = steps?.length ?? 1;
  const safeStep = Math.max(0, Math.min(currentStep, totalSteps - 1));
  const activeStepMeta = steps?.[safeStep];
  const nextStepMeta = steps?.[safeStep + 1];
  const isFirstStep = safeStep === 0;
  const isLastStep = safeStep >= totalSteps - 1;

  const handleFinishClick = () => {
    if (onFinish) {
      onFinish();
    } else {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 sm:p-5 app-backdrop-enter"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`w-full ${SIZE_CLASSES[size]} max-h-[90vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl flex flex-col overflow-hidden app-modal-enter`}
      >
        {/* Header */}
        <header className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0 bg-white dark:bg-slate-900">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-semibold text-slate-900 dark:text-white tracking-tight">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de configuração"
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Guided Steps Bar */}
        {hasSteps && steps && (
          <div className="px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 shrink-0 space-y-2">
            <nav aria-label="Passos da configuração" className="flex flex-wrap items-center gap-2">
              {steps.map((step, index) => {
                const isActive = index === safeStep;
                const isCompleted = index < safeStep;
                const canJump = Boolean(onStepChange);
                return (
                  <button
                    key={step.id}
                    type="button"
                    disabled={!canJump}
                    onClick={() => onStepChange?.(index)}
                    aria-current={isActive ? 'step' : undefined}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors border ${
                      isActive
                        ? 'bg-white dark:bg-slate-800 border-emerald-700 dark:border-emerald-500 text-slate-900 dark:text-white shadow-2xs'
                        : isCompleted
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/50'
                          : 'bg-transparent border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-slate-800/70'
                    } ${canJump ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full inline-flex items-center justify-center text-[11px] font-mono tabular-nums font-semibold shrink-0 ${
                        isActive
                          ? 'bg-emerald-700 text-white'
                          : isCompleted
                            ? 'bg-emerald-700/15 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {isCompleted ? <Check className="w-3 h-3" /> : index + 1}
                    </span>
                    <span className="whitespace-nowrap">{step.label}</span>
                  </button>
                );
              })}
            </nav>

            {(activeStepMeta?.description || nextStepMeta) && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                {activeStepMeta?.description && <span>{activeStepMeta.description}</span>}
                {nextStepMeta && (
                  <span className="text-slate-500 dark:text-slate-400 font-medium">
                    A seguir: {nextStepMeta.label}
                  </span>
                )}
              </div>
            )}

            <div className="h-1 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300 motion-reduce:transition-none"
                style={{ width: `${Math.round(((safeStep + 1) / totalSteps) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 text-slate-900 dark:text-slate-100">{children}</div>

        {/* Sticky Footer */}
        <footer className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {hasSteps && (
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                Passo {safeStep + 1} de {totalSteps}
              </span>
            )}
            {footerStatus}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {hasSteps && !isFirstStep && onStepChange && (
              <button
                type="button"
                onClick={() => onStepChange(safeStep - 1)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Voltar
              </button>
            )}

            {hasSteps && !isLastStep && onStepChange ? (
              <button
                type="button"
                onClick={() => onStepChange(safeStep + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                Próximo passo
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : primaryAction ? (
              primaryAction
            ) : (
              <button
                type="button"
                onClick={handleFinishClick}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-emerald-700 rounded-lg hover:bg-slate-800 dark:hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                {finishLabel}
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
