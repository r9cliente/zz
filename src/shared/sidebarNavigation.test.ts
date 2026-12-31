import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CORE_SIDEBAR_NAV_KEYS,
  isCoreSidebarNavKey,
  parseSidebarMoreExpanded,
  partitionSidebarNavItems,
} from './sidebarNavigation.ts';

const SAMPLE_ITEMS = [
  { key: 'dashboard_ia', label: 'Dashboard' },
  { key: 'conversas', label: 'Chat' },
  { key: 'crm', label: 'Kanban / CRM' },
  { key: 'followup', label: 'Follow-up' },
  { key: 'configuracoes', label: 'WhatsApp e IA' },
  { key: 'integracoes', label: 'Integrações & MCP' },
  { key: 'editor_agente', label: 'Agentes & Estúdio' },
  { key: 'webhooks', label: 'Webhooks' },
  { key: 'marketplace', label: 'Marketplace' },
  { key: 'faturas', label: 'Faturas e PIX' },
  { key: 'apps_android', label: 'Apps Android (.apk)' },
];

test('CORE_SIDEBAR_NAV_KEYS stays compact (7 core daily routes)', () => {
  assert.equal(CORE_SIDEBAR_NAV_KEYS.length, 7);
  assert.equal(isCoreSidebarNavKey('dashboard_ia'), true);
  assert.equal(isCoreSidebarNavKey('conversas'), true);
  assert.equal(isCoreSidebarNavKey('webhooks'), false);
});

test('partitionSidebarNavItems collapses secondary tools by default', () => {
  const result = partitionSidebarNavItems(SAMPLE_ITEMS, {
    activeKey: 'dashboard_ia',
    isSearching: false,
    moreExpanded: false,
  });
  assert.equal(result.primaryItems.length, 7);
  assert.equal(result.secondaryItems.length, 4);
  assert.equal(result.secondaryCount, 4);
  assert.equal(result.showSecondary, false);
  assert.equal(result.autoExpandedByActive, false);
  assert.equal(result.autoExpandedBySearch, false);
});

test('partitionSidebarNavItems auto-expands when active route is secondary', () => {
  const result = partitionSidebarNavItems(SAMPLE_ITEMS, {
    activeKey: 'faturas',
    isSearching: false,
    moreExpanded: false,
  });
  assert.equal(result.showSecondary, true);
  assert.equal(result.autoExpandedByActive, true);
});

test('partitionSidebarNavItems auto-expands when user searches secondary tools', () => {
  const result = partitionSidebarNavItems(
    [{ key: 'webhooks', label: 'Webhooks' }],
    { activeKey: 'dashboard_ia', isSearching: true, moreExpanded: false },
  );
  assert.equal(result.primaryItems.length, 0);
  assert.equal(result.secondaryItems.length, 1);
  assert.equal(result.showSecondary, true);
  assert.equal(result.autoExpandedBySearch, true);
});

test('parseSidebarMoreExpanded parses persisted toggle safely', () => {
  assert.equal(parseSidebarMoreExpanded('1'), true);
  assert.equal(parseSidebarMoreExpanded('true'), true);
  assert.equal(parseSidebarMoreExpanded('0'), false);
  assert.equal(parseSidebarMoreExpanded(null), false);
});
