import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  THEME_STORAGE_KEY,
  getSectionMotionPreset,
  getThemeAriaLabel,
  getThemeToggleLabel,
  parseStoredTheme,
  resolveInitialTheme,
  toggleThemeMode,
} from './theme.ts';

describe('universal theme helpers', () => {
  it('parses valid stored theme values and rejects unknown inputs', () => {
    assert.equal(THEME_STORAGE_KEY, 'zapsaas_theme');
    assert.equal(parseStoredTheme('dark'), 'dark');
    assert.equal(parseStoredTheme('light'), 'light');
    assert.equal(parseStoredTheme('auto'), null);
    assert.equal(parseStoredTheme(null), null);
    assert.equal(parseStoredTheme(undefined), null);
  });

  it('prefers explicit stored preference over OS media preference', () => {
    assert.equal(resolveInitialTheme('light', true), 'light');
    assert.equal(resolveInitialTheme('dark', false), 'dark');
    assert.equal(resolveInitialTheme(null, true), 'dark');
    assert.equal(resolveInitialTheme(null, false), 'light');
  });

  it('toggles theme mode and returns accessible Brazilian Portuguese labels', () => {
    assert.equal(toggleThemeMode('light'), 'dark');
    assert.equal(toggleThemeMode('dark'), 'light');
    assert.equal(getThemeToggleLabel('light'), 'Escuro');
    assert.equal(getThemeToggleLabel('dark'), 'Claro');
    assert.match(getThemeAriaLabel('light'), /escuro/i);
    assert.match(getThemeAriaLabel('dark'), /claro/i);
  });

  it('provides distinct motion presets for dashboard_ia vs standard sidebar sections', () => {
    const dash = getSectionMotionPreset('dashboard_ia');
    const crm = getSectionMotionPreset('crm');
    assert.ok(dash.durationSec > crm.durationSec);
    assert.ok(dash.initialY >= 10);
    assert.ok(crm.initialY >= 8);
  });
});
