import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_UI_NAV_GROUPS,
  DEFAULT_UI_DISPLAY_CONFIG,
  applyUiDisplayPreset,
  getActiveBgClasses,
  getActiveIndicatorClasses,
  getButtonRadiusClass,
  getSectionDurationScale,
  getSidebarMotionTransition,
  moveArrayItem,
  resolveEffectiveItemOrder,
  resolveEffectiveNavGroupOrder,
  sanitizeUiDisplayConfig,
} from './uiDisplayConfig.js';

test('sanitizeUiDisplayConfig enforces allowlists and protects required nav items', () => {
  const dirty = sanitizeUiDisplayConfig(
    {
      effectPreset: 'invalid_preset',
      activeBgStyle: '<script>',
      sidebarPosition: 'right',
      buttonRadius: 'pill',
      hiddenNavItems: ['dashboard_ia', 'configuracoes', 'delivery', 'nonexistent'],
      navGroupOrder: ['operacao', 'operacao', 'bad_group', 'root'],
      itemOrderByGroup: {
        operacao: ['faturas', 'crm', 'unknown_item'],
      },
    },
    'admin@test',
  );

  assert.equal(dirty.effectPreset, DEFAULT_UI_DISPLAY_CONFIG.effectPreset);
  assert.equal(dirty.activeBgStyle, DEFAULT_UI_DISPLAY_CONFIG.activeBgStyle);
  assert.equal(dirty.sidebarPosition, 'right');
  assert.equal(dirty.buttonRadius, 'pill');
  // Protected items cannot be hidden; unknown keys dropped
  assert.deepEqual(dirty.hiddenNavItems, ['delivery']);
  // Deduplicated and completed with remaining valid groups
  assert.equal(dirty.navGroupOrder[0], 'operacao');
  assert.equal(dirty.navGroupOrder[1], 'root');
  assert.equal(dirty.navGroupOrder.length, ALL_UI_NAV_GROUPS.length);
  // Item ordering preserves remaining items cleanly
  assert.equal(dirty.itemOrderByGroup.operacao?.[0], 'faturas');
  assert.equal(dirty.itemOrderByGroup.operacao?.[1], 'crm');
  assert.ok(dirty.itemOrderByGroup.operacao?.includes('conversas'));
});

test('applyUiDisplayPreset switches effects and class helpers match config', () => {
  const glow = applyUiDisplayPreset(DEFAULT_UI_DISPLAY_CONFIG, 'neon_glow');
  assert.equal(glow.activeBgStyle, 'gradient');
  assert.ok(getActiveBgClasses(glow).includes('bg-gradient-to-r'));

  const outline = applyUiDisplayPreset(DEFAULT_UI_DISPLAY_CONFIG, 'outline_focus');
  assert.equal(outline.activeIndicatorStyle, 'bottom_bar');
  assert.ok(getActiveIndicatorClasses(outline).includes('bottom-0'));
  assert.equal(getButtonRadiusClass('sharp'), 'rounded-lg');

  const pill = applyUiDisplayPreset(DEFAULT_UI_DISPLAY_CONFIG, 'soft_pill');
  assert.equal(getButtonRadiusClass(pill.buttonRadius), 'rounded-full');
  assert.ok(getActiveIndicatorClasses(pill).includes('rounded-full'));
});

test('motion transitions honor reduceMotion and transitionSpeed', () => {
  const reduced = sanitizeUiDisplayConfig({ ...DEFAULT_UI_DISPLAY_CONFIG, reduceMotion: true });
  assert.deepEqual(getSidebarMotionTransition(reduced), { duration: 0 });
  assert.equal(getSectionDurationScale(reduced), 0);

  const snappy = sanitizeUiDisplayConfig({ ...DEFAULT_UI_DISPLAY_CONFIG, transitionSpeed: 'snappy' });
  const tSnappy = getSidebarMotionTransition(snappy);
  assert.equal(tSnappy.type, 'spring');
  assert.equal(getSectionDurationScale(snappy), 0.6);

  const off = sanitizeUiDisplayConfig({ ...DEFAULT_UI_DISPLAY_CONFIG, transitionSpeed: 'off' });
  assert.deepEqual(getSidebarMotionTransition(off), { duration: 0 });
});

test('moveArrayItem and ordering helpers swap cleanly without mutation', () => {
  const list = ['a', 'b', 'c'];
  assert.deepEqual(moveArrayItem(list, 1, -1), ['b', 'a', 'c']);
  assert.deepEqual(moveArrayItem(list, 1, 1), ['a', 'c', 'b']);
  assert.deepEqual(moveArrayItem(list, 0, -1), ['a', 'b', 'c']);
  assert.deepEqual(list, ['a', 'b', 'c']);

  assert.equal(resolveEffectiveNavGroupOrder(undefined).length, ALL_UI_NAV_GROUPS.length);
  assert.deepEqual(
    resolveEffectiveItemOrder('root', ['dashboard_ia']),
    ['dashboard_ia'],
  );
});
