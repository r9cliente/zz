import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SIDEBAR_COLLAPSED_STORAGE_KEY,
  parseSidebarCollapsed,
  serializeSidebarCollapsed,
  getSidebarToggleMeta,
} from './sidebarState';

test('parseSidebarCollapsed handles valid, empty, and invalid values safely', () => {
  assert.equal(parseSidebarCollapsed('true'), true);
  assert.equal(parseSidebarCollapsed('TRUE'), true);
  assert.equal(parseSidebarCollapsed('1'), true);
  assert.equal(parseSidebarCollapsed('false'), false);
  assert.equal(parseSidebarCollapsed('0'), false);
  assert.equal(parseSidebarCollapsed(''), false);
  assert.equal(parseSidebarCollapsed(null), false);
  assert.equal(parseSidebarCollapsed(undefined), false);
  assert.equal(parseSidebarCollapsed('corrupt-value'), false);
});

test('serializeSidebarCollapsed round-trips with parseSidebarCollapsed', () => {
  assert.equal(parseSidebarCollapsed(serializeSidebarCollapsed(true)), true);
  assert.equal(parseSidebarCollapsed(serializeSidebarCollapsed(false)), false);
  assert.equal(typeof SIDEBAR_COLLAPSED_STORAGE_KEY, 'string');
  assert.ok(SIDEBAR_COLLAPSED_STORAGE_KEY.length > 0);
});

test('getSidebarToggleMeta returns accurate aria-expanded and accessible labels', () => {
  const expandedMeta = getSidebarToggleMeta(false);
  assert.equal(expandedMeta.expanded, true);
  assert.equal(expandedMeta.ariaLabel, 'Recolher barra lateral');

  const collapsedMeta = getSidebarToggleMeta(true);
  assert.equal(collapsedMeta.expanded, false);
  assert.equal(collapsedMeta.ariaLabel, 'Expandir barra lateral');
});
