import { useEffect, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  Download,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MessageSquare,
  Phone,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  PLAN_SPECS,
  resolveTenantInstallSerial,
  type TenantRecord,
} from '../../shared/tenants';
import type { LicenseValidationResult } from '../../shared/tenants';
import { safeCopyToClipboard } from '../utils/clipboard';

interface AccountProfileModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  isSuperAdmin: boolean;
  signingIn: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  activeTenant: TenantRecord | null | undefined;
  licenseValidation: LicenseValidationResult | null | undefined;
  workspaceLabel: string;
  nicheName: string;
  ownerDisplayName: string;
  ownerInitials: string;
  whatsappConnected: boolean;
  activeLeadsCount: number;
  onOpenInstaller: (tenant: TenantRecord) => void;
  onOpenApks: () => void;
  onOpenSettings: () => void;
}

function formatDatePtBr(iso?: string): string {
  if (!iso) return '—';
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(parsed));
}

function formatRemainingDays(iso?: string): string | null {
  if (!iso) return null;
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return null;
  const diffDays = Math.ceil((parsed - Date.now()) / (1000 * 60 * 60 * 24));
  if (diffDays > 1) return `${diffDays} dias restantes`;
  if (diffDays === 1) return 'Vence amanhã';
  if (diffDays === 0) return 'Vence hoje';
  return `Vencida há ${Math.abs(diffDays)} dia(s)`;
}

function formatNumberPtBr(value: number): string {
  return new Intl.NumberFormat('pt-BR').format(value);
}

function formatCurrencyBrl(value: number): string {
  if (value <= 0) return 'Gratuito';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(value) + '/mês';
}

export function AccountProfileModal({
  open,
  onClose,
  user,
  isSuperAdmin,
  signingIn,
  onSignIn,
  onSignOut,
  activeTenant,
  licenseValidation,
  workspaceLabel,
  nicheName,
  ownerDisplayName,
  ownerInitials,
  whatsappConnected,
  activeLeadsCount,
  onOpenInstaller,
  onOpenApks,
  onOpenSettings,
}: AccountProfileModalProps) {
  const [copiedField, setCopiedField] = useState<'serial' | 'license' | 'both' | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const plan = activeTenant ? PLAN_SPECS[activeTenant.planId] : null;
  const installSerial = activeTenant ? resolveTenantInstallSerial(activeTenant) : null;
  const licenseAllowed = licenseValidation?.allowed ?? true;
  const licenseStatusLabel = licenseValidation?.effectiveStatus ?? activeTenant?.licenseStatus ?? '—';
  const remainingLabel = formatRemainingDays(activeTenant?.expiresAt);
  const ownerEmail = user?.email || activeTenant?.ownerEmail || '';
  const ownerPhone = activeTenant?.ownerPhone || '';
  const roleLabel = isSuperAdmin ? 'Super Admin' : 'Dono / Administrador';

  const handleCopy = (field: 'serial' | 'license' | 'both', value: string) => {
    void safeCopyToClipboard(value).then((ok) => {
      if (!ok) return;
      setCopiedField(field);
      setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 1800);
    });
  };

  return (
    <div
      data-testid="account-profile-modal-backdrop"
      className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-3 sm:p-4 app-backdrop-enter"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-profile-modal-title"
        data-testid="account-profile-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700/80 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100"
      >
        {/* Header */}
        <div className="shrink-0 px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-900/60">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600/15 dark:bg-emerald-500/20 text-sm font-bold text-emerald-700 dark:text-emerald-300 ring-1 ring-inset ring-emerald-600/25 overflow-hidden">
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={ownerDisplayName}
                  className="h-full w-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                ownerInitials
              )}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="account-profile-modal-title"
                  className="text-base font-bold text-slate-900 dark:text-white truncate"
                >
                  {ownerDisplayName}
                </h2>
                <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                  {roleLabel}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {workspaceLabel} · Perfil geral, empresa e licença
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Fechar perfil"
            onClick={onClose}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-5">
          {/* Owner + Company 2-column grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Owner Card */}
            <section className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <UserIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Dados do Dono
                </h3>
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                    user
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-full ${user ? 'bg-emerald-500' : 'bg-slate-400'}`}
                  />
                  {user ? 'Google ativo' : 'Visitante'}
                </span>
              </div>

              <dl className="space-y-2.5 text-xs">
                <div>
                  <dt className="text-[11px] text-slate-500 dark:text-slate-400">Responsável</dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {activeTenant?.ownerName || ownerDisplayName}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Mail className="w-3 h-3" />
                    E-mail
                  </dt>
                  <dd
                    data-testid="profile-owner-email"
                    className="font-medium text-slate-800 dark:text-slate-200 truncate"
                    title={ownerEmail || undefined}
                  >
                    {ownerEmail || 'Não autenticado'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Phone className="w-3 h-3" />
                    WhatsApp / Telefone
                  </dt>
                  <dd className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                    {ownerPhone || 'Não informado'}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Company Card */}
            <section className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Dados da Empresa
                </h3>
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                    whatsappConnected
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                      : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                  }`}
                >
                  <MessageSquare className="w-2.5 h-2.5" />
                  {whatsappConnected ? 'Conectado' : 'Aguardando'}
                </span>
              </div>

              <dl className="space-y-2.5 text-xs">
                <div>
                  <dt className="text-[11px] text-slate-500 dark:text-slate-400">Nome do workspace</dt>
                  <dd
                    data-testid="profile-company-name"
                    className="font-semibold text-slate-900 dark:text-slate-100 truncate"
                  >
                    {workspaceLabel}
                  </dd>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400">Nicho</dt>
                    <dd className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {nicheName || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400">Leads ativos</dt>
                    <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {formatNumberPtBr(activeLeadsCount)}
                    </dd>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400">Identificador</dt>
                    <dd className="font-mono text-[11px] text-slate-700 dark:text-slate-300 truncate">
                      {activeTenant?.slug || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400">Criado em</dt>
                    <dd className="font-mono tabular-nums text-[11px] text-slate-700 dark:text-slate-300">
                      {formatDatePtBr(activeTenant?.createdAt)}
                    </dd>
                  </div>
                </div>
              </dl>
            </section>
          </div>

          {/* License & Serial Section */}
          {activeTenant && plan && (
            <section className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-950/60 p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {licenseAllowed ? (
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                  )}
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Licença &amp; Serial de Instalação
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {plan.name}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {formatCurrencyBrl(plan.monthlyPriceBRL)}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide border ${
                      licenseAllowed
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                        : 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/30'
                    }`}
                  >
                    {licenseStatusLabel}
                  </span>
                </div>
              </div>

              {!licenseAllowed && licenseValidation?.reason && (
                <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2">
                  {licenseValidation.reason}
                </p>
              )}

              {/* Serial & License Keys */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <Lock className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      Serial de Instalação
                    </span>
                    <button
                      type="button"
                      data-testid="profile-copy-serial-btn"
                      onClick={() => installSerial && handleCopy('serial', installSerial)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      {copiedField === 'serial' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedField === 'serial' ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                  <p
                    data-testid="profile-install-serial"
                    className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-slate-100 select-all"
                  >
                    {installSerial}
                  </p>
                </div>

                <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <KeyRound className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      Chave da Licença
                    </span>
                    <button
                      type="button"
                      data-testid="profile-copy-license-btn"
                      onClick={() => handleCopy('license', activeTenant.licenseKey)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      {copiedField === 'license' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedField === 'license' ? 'Copiada' : 'Copiar'}
                    </button>
                  </div>
                  <p
                    data-testid="profile-license-key"
                    className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-slate-100 break-all select-all"
                  >
                    {activeTenant.licenseKey}
                  </p>
                </div>
              </div>

              {/* Validity & Plan Quotas */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 px-2.5 py-2">
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Validade</p>
                  <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {formatDatePtBr(activeTenant.expiresAt)}
                  </p>
                  {remainingLabel && (
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{remainingLabel}</p>
                  )}
                </div>
                <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 px-2.5 py-2">
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Sessões WA</p>
                  <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {activeTenant.telemetry.activeSessions} / {plan.maxSessions}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 px-2.5 py-2">
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Mensagens IA/mês</p>
                  <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {formatNumberPtBr(plan.monthlyMessagesLimit)}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 px-2.5 py-2">
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Carência</p>
                  <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {activeTenant.graceHours}h
                  </p>
                </div>
              </div>

              {/* Action row inside license section */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenInstaller(activeTenant);
                  }}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Instalador (.exe)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenApks();
                  }}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Apps Android (.apk)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    installSerial &&
                    handleCopy('both', `${activeTenant.licenseKey} | ${installSerial}`)
                  }
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  {copiedField === 'both' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedField === 'both' ? 'Licença + Serial copiados' : 'Copiar licença + serial'}
                </button>
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-5 py-3 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSettings();
            }}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            Configurações da empresa
          </button>

          <div className="flex items-center gap-2">
            {user ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSignOut();
                }}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 hover:bg-red-100 dark:hover:bg-red-900/60 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sair da conta
              </button>
            ) : (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => {
                  onClose();
                  onSignIn();
                }}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold text-white bg-slate-900 dark:bg-emerald-700 hover:bg-slate-800 dark:hover:bg-emerald-600 transition-colors cursor-pointer disabled:opacity-60"
              >
                <LogIn className="w-3.5 h-3.5" />
                {signingIn ? 'Autenticando...' : 'Entrar com Google'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
