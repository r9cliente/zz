export type ThemeMode = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'zapsaas_theme';

export function parseStoredTheme(raw: unknown): ThemeMode | null {
  if (raw === 'light' || raw === 'dark') {
    return raw;
  }
  return null;
}

export function resolveInitialTheme(storedRaw: unknown, prefersDark: boolean): ThemeMode {
  const stored = parseStoredTheme(storedRaw);
  if (stored) return stored;
  return prefersDark ? 'dark' : 'light';
}

export function toggleThemeMode(current: ThemeMode): ThemeMode {
  return current === 'dark' ? 'light' : 'dark';
}

export function getThemeToggleLabel(current: ThemeMode): string {
  return current === 'dark' ? 'Claro' : 'Escuro';
}

export function getThemeAriaLabel(current: ThemeMode): string {
  return current === 'dark' ? 'Alternar para tema claro' : 'Alternar para tema escuro';
}

export interface SectionMotionPreset {
  initialY: number;
  exitY: number;
  initialScale: number;
  durationSec: number;
}

export function getSectionMotionPreset(sectionKey: string): SectionMotionPreset {
  if (sectionKey === 'dashboard_ia') {
    return {
      initialY: 14,
      exitY: -8,
      initialScale: 0.992,
      durationSec: 0.36,
    };
  }
  return {
    initialY: 12,
    exitY: -6,
    initialScale: 0.994,
    durationSec: 0.28,
  };
}
