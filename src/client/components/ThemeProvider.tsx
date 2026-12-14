import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Moon, Sun } from 'lucide-react';
import {
  THEME_STORAGE_KEY,
  type ThemeMode,
  getThemeAriaLabel,
  getThemeToggleLabel,
  parseStoredTheme,
  resolveInitialTheme,
  toggleThemeMode,
} from '../../shared/theme';

interface ThemeContextValue {
  theme: ThemeMode;
  isDark: boolean;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readInitialClientTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    const prefersDark =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    return resolveInitialTheme(stored, prefersDark);
  } catch {
    return 'light';
  }
}

function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const isDark = theme === 'dark';
  const root = document.documentElement;
  root.classList.toggle('dark', isDark);
  root.dataset.theme = theme;
  root.style.colorScheme = isDark ? 'dark' : 'light';
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeMode>(readInitialClientTheme);

  useEffect(() => {
    applyThemeToDocument(theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }, [theme]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY) return;
      const parsed = parseStoredTheme(event.newValue);
      if (parsed) {
        setThemeState(parsed);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => toggleThemeMode(prev));
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      isDark: theme === 'dark',
      setTheme,
      toggleTheme,
    }),
    [theme, setTheme, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme deve ser usado dentro de ThemeProvider.');
  }
  return ctx;
}

interface ThemeToggleButtonProps {
  variant?: 'header' | 'icon' | 'sidebar';
  className?: string;
  showLabelOnMobile?: boolean;
  testId?: string;
}

export const ThemeToggleButton: React.FC<ThemeToggleButtonProps> = ({
  variant = 'header',
  className = '',
  showLabelOnMobile = false,
  testId = 'universal-theme-toggle',
}) => {
  const { theme, isDark, toggleTheme } = useTheme();
  const prefersReducedMotion = useReducedMotion();
  const label = getThemeToggleLabel(theme);
  const ariaLabel = getThemeAriaLabel(theme);

  const icon = (
    <span className="relative inline-flex w-4 h-4 items-center justify-center shrink-0">
      <AnimatePresence mode="wait" initial={false}>
        {isDark ? (
          <motion.span
            key="sun"
            initial={prefersReducedMotion ? false : { rotate: -45, scale: 0.65, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { rotate: 45, scale: 0.65, opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex items-center justify-center text-amber-300"
          >
            <Sun className="w-4 h-4" />
          </motion.span>
        ) : (
          <motion.span
            key="moon"
            initial={prefersReducedMotion ? false : { rotate: 45, scale: 0.65, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { rotate: -45, scale: 0.65, opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex items-center justify-center text-slate-600 dark:text-slate-200"
          >
            <Moon className="w-4 h-4" />
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );

  if (variant === 'icon') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        data-testid={testId}
        data-theme-mode={theme}
        aria-label={ariaLabel}
        aria-pressed={isDark}
        title={ariaLabel}
        className={`inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/90 transition-colors cursor-pointer shrink-0 ${className}`}
      >
        {icon}
      </button>
    );
  }

  if (variant === 'sidebar') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        data-testid={testId}
        data-theme-mode={theme}
        aria-label={ariaLabel}
        aria-pressed={isDark}
        title={ariaLabel}
        className={`w-full inline-flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/80 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/80 transition-colors cursor-pointer whitespace-nowrap ${className}`}
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          {icon}
          <span className="truncate">Tema {isDark ? 'Escuro' : 'Claro'}</span>
        </span>
        <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-300 border border-slate-200 dark:border-slate-700 shrink-0">
          {label}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      data-testid={testId}
      data-theme-mode={theme}
      aria-label={ariaLabel}
      aria-pressed={isDark}
      title={ariaLabel}
      className={`inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/90 text-xs font-semibold text-slate-700 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700/90 hover:border-slate-300 dark:hover:border-slate-600 shadow-2xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${className}`}
    >
      {icon}
      <span className={showLabelOnMobile ? 'inline' : 'hidden sm:inline'}>{label}</span>
    </button>
  );
};
