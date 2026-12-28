export type AdminGateState = 'loading' | 'login' | 'denied' | 'allowed';

export const CANONICAL_SUPER_ADMIN_PATH = '/superadmin';

export function normalizePathname(pathname: string): string {
  const cleaned = (pathname || '/').trim();
  if (!cleaned) return '/';
  const withLeadingSlash = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
  return withLeadingSlash.length > 1 && withLeadingSlash.endsWith('/')
    ? withLeadingSlash.slice(0, -1)
    : withLeadingSlash;
}

export function isSuperAdminPath(pathname: string): boolean {
  const path = normalizePathname(pathname).toLowerCase();
  return (
    path === '/superadmin' ||
    path.startsWith('/superadmin/') ||
    path === '/super-admin' ||
    path.startsWith('/super-admin/') ||
    path === '/admin' ||
    path.startsWith('/admin/')
  );
}

export function resolveAdminGateState(input: {
  authReady: boolean;
  hasUser: boolean;
  isSuperAdmin: boolean;
  adminAuthorized: boolean;
  syncingAdminState: boolean;
}): AdminGateState {
  if (!input.authReady) return 'loading';
  if (!input.hasUser) return 'login';
  if (!input.isSuperAdmin) return 'denied';
  if (!input.adminAuthorized && input.syncingAdminState) return 'loading';
  if (!input.adminAuthorized) return 'denied';
  return 'allowed';
}

export function shouldShowTenantInspectionBar(input: {
  surface: string;
  isSuperAdmin: boolean;
  adminAuthorized: boolean;
}): boolean {
  return input.surface === 'workspace' && input.isSuperAdmin && input.adminAuthorized;
}
