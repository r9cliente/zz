import type { ReactNode } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Bell,
  Building2,
  Globe,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { AdminGateState } from '../../shared/surfaceRouting';
import { ThemeToggleButton } from './ThemeProvider';
import { ProductionGlobalStatusBar } from './ProductionGlobalStatusBar';

interface SuperAdminShellProps {
  gateState: AdminGateState;
  user: User | null;
  authError: string | null;
  signingIn: boolean;
  unreadNotifications: number;
  activeTenantName?: string | null;
  totalTenantsCount?: number;
  onSignIn: () => void;
  onSignOut: () => void;
  onGoToTenantWorkspace: () => void;
  onGoToLanding: () => void;
  children: ReactNode;
}

export function SuperAdminShell({
  gateState,
  user,
  authError,
  signingIn,
  unreadNotifications,
  activeTenantName,
  totalTenantsCount = 0,
  onSignIn,
  onSignOut,
  onGoToTenantWorkspace,
  onGoToLanding,
  children,
}: SuperAdminShellProps) {
  const displayName = user?.displayName || user?.email?.split('@')[0] || 'Super Admin';
  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'SA';

  return (
    <div
      data-testid="super-admin-shell"
      className="min-h-screen flex flex-col bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
    >
      {/* Executive Standalone Header — completely separate from Tenant Workspace */}
      <header className="sticky top-0 z-40 border-b border-slate-800 bg-slate-900 text-white shadow-sm">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center shrink-0 shadow-xs">
              <ShieldCheck className="w-5 h-5 text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-[15px] font-bold tracking-tight truncate">
                  Console Super Admin
                </h1>
                <span className="hidden sm:inline-flex items-center rounded-md bg-emerald-500/20 border border-emerald-400/30 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-emerald-200 uppercase tracking-wider">
                  /superadmin
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                Gestão global da plataforma · Isolado dos ambientes de tenant
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {gateState === 'allowed' && (
              <>
                <span
                  data-testid="superadmin-tenants-count-pill"
                  className="hidden md:inline-flex items-center gap-1.5 rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-[11px] font-mono tabular-nums text-slate-200"
                >
                  <Building2 className="w-3.5 h-3.5 text-emerald-400" />
                  {totalTenantsCount} {totalTenantsCount === 1 ? 'tenant' : 'tenants'}
                </span>

                {unreadNotifications > 0 && (
                  <span
                    data-testid="superadmin-header-unread"
                    title={`${unreadNotifications} alertas pendentes`}
                    className="hidden sm:inline-flex items-center gap-1 rounded-lg bg-amber-500/20 border border-amber-400/40 px-2 py-1.5 text-[11px] font-mono tabular-nums font-bold text-amber-200"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    {unreadNotifications}
                  </span>
                )}

                <button
                  type="button"
                  data-testid="superadmin-inspect-tenant-btn"
                  onClick={onGoToTenantWorkspace}
                  title={
                    activeTenantName
                      ? `Entrar no painel operacional do tenant: ${activeTenantName}`
                      : 'Abrir painel de tenant'
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="hidden lg:inline">
                    {activeTenantName ? `Inspecionar: ${activeTenantName}` : 'Ir para Tenant'}
                  </span>
                  <span className="lg:hidden">Tenant</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onGoToLanding}
              title="Abrir página inicial pública"
              aria-label="Página inicial pública"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              <Globe className="w-4 h-4" />
            </button>

            <ThemeToggleButton variant="header" testId="superadmin-theme-toggle" />

            {user && (
              <div className="flex items-center gap-2 pl-2 border-l border-slate-700">
                <div
                  title={user.email || displayName}
                  className="hidden sm:flex items-center gap-2 text-xs"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600/30 border border-emerald-400/40 text-[10px] font-bold text-emerald-200">
                    {initials}
                  </span>
                  <span className="hidden xl:inline text-slate-200 max-w-[140px] truncate">
                    {user.email || displayName}
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="superadmin-signout-btn"
                  onClick={onSignOut}
                  title="Sair do Console Super Admin"
                  aria-label="Sair do Console Super Admin"
                  className="inline-flex h-8 items-center gap-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-red-900/50 border border-slate-700 hover:border-red-700 text-xs font-medium text-slate-200 hover:text-red-100 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sair</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {gateState === 'allowed' && <ProductionGlobalStatusBar isSuperAdmin />}

      <main className="flex-1 w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {gateState === 'loading' && (
          <section
            data-testid="superadmin-gate-loading"
            className="max-w-md mx-auto mt-12 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center shadow-sm space-y-3"
          >
            <Loader2 className="w-6 h-6 text-emerald-600 animate-spin mx-auto" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Verificando sessão de Super Admin...
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Validando credenciais e autorização global diretamente no servidor.
            </p>
          </section>
        )}

        {gateState === 'login' && (
          <section
            data-testid="superadmin-gate-login"
            className="max-w-md mx-auto mt-12 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-5"
          >
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-slate-900 dark:bg-emerald-600/20 border border-slate-800 dark:border-emerald-500/30 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5 text-emerald-400" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                  Acesso exclusivo · Super Admin
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Este console é separado dos ambientes de tenant. Entre com a conta Google autorizada para gerenciar clientes, licenças, Super CRM e infraestrutura.
                </p>
              </div>
            </div>

            {authError && (
              <div
                role="alert"
                className="rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200"
              >
                {authError}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
              <button
                type="button"
                data-testid="superadmin-google-signin-btn"
                disabled={signingIn}
                onClick={onSignIn}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                {signingIn ? 'Conectando ao Google...' : 'Entrar com Google (Super Admin)'}
              </button>
              <button
                type="button"
                onClick={onGoToTenantWorkspace}
                className="px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-xl transition-colors cursor-pointer"
              >
                Painel de Tenant
              </button>
            </div>
          </section>
        )}

        {gateState === 'denied' && (
          <section
            data-testid="superadmin-gate-denied"
            className="max-w-md mx-auto mt-12 rounded-2xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/70 p-6 sm:p-8 shadow-sm space-y-5"
          >
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5 text-red-700 dark:text-red-400" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                  Acesso restrito ao Super Admin
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  A conta <span className="font-mono font-semibold text-slate-900 dark:text-slate-200">{user?.email || 'atual'}</span> não possui permissão global de Super Admin e está isolada no próprio ambiente de tenant.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                data-testid="superadmin-denied-go-tenant-btn"
                onClick={onGoToTenantWorkspace}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Ir para meu painel de tenant
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-xl transition-colors cursor-pointer"
              >
                Trocar conta
              </button>
            </div>
          </section>
        )}

        {gateState === 'allowed' && children}
      </main>
    </div>
  );
}
