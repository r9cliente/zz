import type { MouseEvent } from 'react';

interface StatusToggleProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  size?: 'sm' | 'md';
  disabled?: boolean;
  testId?: string;
  title?: string;
  showStateText?: boolean;
  activeText?: string;
  inactiveText?: string;
  stopPropagation?: boolean;
}

export function StatusToggle({
  checked,
  onChange,
  label,
  size = 'md',
  disabled = false,
  testId,
  title,
  showStateText = false,
  activeText = 'Ativo',
  inactiveText = 'Desativado',
  stopPropagation = false,
}: StatusToggleProps) {
  const trackCls = size === 'sm' ? 'h-4 w-7' : 'h-6 w-11';
  const thumbCls = size === 'sm' ? 'h-3 w-3' : 'h-5 w-5';
  const translateCls =
    size === 'sm'
      ? checked
        ? 'translate-x-3.5'
        : 'translate-x-0.5'
      : checked
        ? 'translate-x-5'
        : 'translate-x-0.5';

  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    if (stopPropagation) e.stopPropagation();
    if (disabled) return;
    onChange(!checked);
  };

  return (
    <span className="inline-flex items-center gap-1.5 shrink-0">
      <button
        type="button"
        role="switch"
        data-testid={testId}
        aria-checked={checked}
        aria-label={label}
        title={title ?? label}
        disabled={disabled}
        onClick={handleClick}
        className={`relative inline-flex ${trackCls} shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900 ${
          disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
        } ${
          checked
            ? 'bg-[#00bc7d] hover:bg-[#00a870]'
            : 'bg-slate-300 dark:bg-slate-700 hover:bg-slate-400/80 dark:hover:bg-slate-600'
        }`}
      >
        <span
          aria-hidden="true"
          className={`inline-block ${thumbCls} transform rounded-full bg-white shadow-sm transition-transform duration-150 ${translateCls}`}
        />
      </button>
      {showStateText && (
        <span
          className={`text-[11px] font-semibold whitespace-nowrap ${
            checked
              ? 'text-emerald-700 dark:text-emerald-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {checked ? activeText : inactiveText}
        </span>
      )}
    </span>
  );
}
