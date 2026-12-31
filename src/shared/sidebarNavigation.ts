export const SIDEBAR_MORE_TOOLS_STORAGE_KEY = 'zapsaas_sidebar_more_expanded';

/**
 * Core daily workflows kept visible above the fold so the sidebar stays
 * calm and scannable without scrolling on standard laptop viewports.
 */
export const CORE_SIDEBAR_NAV_KEYS = [
  'dashboard_ia',
  'conversas',
  'crm',
  'followup',
  'configuracoes',
  'integracoes',
  'editor_agente',
] as const;

const CORE_KEY_SET = new Set<string>(CORE_SIDEBAR_NAV_KEYS);

export function isCoreSidebarNavKey(key: string): boolean {
  return CORE_KEY_SET.has(key);
}

export interface PartitionedSidebarNav<T extends { key: string }> {
  primaryItems: T[];
  secondaryItems: T[];
  showSecondary: boolean;
  autoExpandedByActive: boolean;
  autoExpandedBySearch: boolean;
  secondaryCount: number;
}

export function partitionSidebarNavItems<T extends { key: string }>(
  items: readonly T[],
  options: {
    activeKey: string;
    isSearching: boolean;
    moreExpanded: boolean;
  },
): PartitionedSidebarNav<T> {
  const primaryItems: T[] = [];
  const secondaryItems: T[] = [];

  for (const item of items) {
    if (isCoreSidebarNavKey(item.key)) {
      primaryItems.push(item);
    } else {
      secondaryItems.push(item);
    }
  }

  const autoExpandedByActive = secondaryItems.some((item) => item.key === options.activeKey);
  const autoExpandedBySearch = options.isSearching && secondaryItems.length > 0;
  const showSecondary = options.moreExpanded || autoExpandedByActive || autoExpandedBySearch;

  return {
    primaryItems,
    secondaryItems,
    showSecondary,
    autoExpandedByActive,
    autoExpandedBySearch,
    secondaryCount: secondaryItems.length,
  };
}

export function parseSidebarMoreExpanded(raw: string | null | undefined): boolean {
  return raw === '1' || raw === 'true';
}
