export const SIDEBAR_COLLAPSED_STORAGE_KEY = 'zapsaas_sidebar_collapsed';

export interface SidebarToggleMeta {
  expanded: boolean;
  ariaLabel: string;
  title: string;
}

export function parseSidebarCollapsed(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const normalized = raw.trim().toLowerCase();
  return normalized === 'true' || normalized === '1';
}

export function serializeSidebarCollapsed(collapsed: boolean): string {
  return collapsed ? 'true' : 'false';
}

export function getSidebarToggleMeta(collapsed: boolean): SidebarToggleMeta {
  if (collapsed) {
    return {
      expanded: false,
      ariaLabel: 'Expandir barra lateral',
      title: 'Expandir barra lateral',
    };
  }
  return {
    expanded: true,
    ariaLabel: 'Recolher barra lateral',
    title: 'Recolher barra lateral',
  };
}
