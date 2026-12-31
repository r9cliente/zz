import { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Check,
  Clock,
  Copy,
  CreditCard,
  Download,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MessageSquare,
  Phone,
  RefreshCw,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  PLAN_SPECS,
  resolveTenantInstallSerial,
  type TenantRecord,
} from '../../shared/tenants';
import type { LicenseValidationResult } from '../../shared/tenants';
import {
  buildWhatsAppShareUrl,
  computeGraceBlockDeadlineIso,
  formatDateTimePtBr,
  formatLicenseCountdownBadge,
  getLicenseVisualTone,
} from '../../shared/androidAndLicenseHelpers';
import { safeCopyToClipboard } from '../utils/clipboard';
import {
  getProfileQuickNotesStorageKey,
  parseProfileQuickNotes,
} from '../../shared/profileQuickNotes';
import {
  DEFAULT_BRAND_NAME,
  DEFAULT_BRAND_SUBTITLE,
  MAX_BRAND_NAME_LENGTH,
  MAX_BRAND_SUBTITLE_LENGTH,
  validateTenantBrandInput,
} from '../../shared/tenantBrand';
import { exportProfileConsolidatedXlsxApi } from '../api';
import { ProfileDocumentSearchSection } from './ProfileDocumentSearchSection';
import { ProfileQuickNotesSection } from './ProfileQuickNotesSection';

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
  onOpenBilling?: () => void;
  onOpenAdmin?: () => void;
  onOpenSuperCrm?: () => void;
  onOpenLead?: (target: {
    tenantId: string;
    leadId: string;
    isCrossTenant: boolean;
    destination?: 'crm' | 'conversas' | 'followup';
  }) => void;
  leads?: Array<{ id: string; name: string; phone: string }>;
  onSyncQuickNoteToCrm?: (leadId: string, noteText: string) => Promise<{
    leadId: string;
    leadName: string;
    syncedAt: string;
  }>;
  onRenewDays?: (days: 30 | 90) => Promise<void>;
  onUpdateBrand?: (brand: { brandName: string; brandSubtitle: string }) => Promise<void>;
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
  onOpenBilling,
  onOpenAdmin,
  onOpenSuperCrm,
  onOpenLead,
  leads = [],
  onSyncQuickNoteToCrm,
  onRenewDays,
  onUpdateBrand,
}: AccountProfileModalProps) {
  const [copiedField, setCopiedField] = useState<'serial' | 'license' | 'both' | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [renewingDays, setRenewingDays] = useState<30 | 90 | null>(null);
  const [renewFeedback, setRenewFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [exportingXlsx, setExportingXlsx] = useState(false);
  const [exportFeedback, setExportFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [brandNameDraft, setBrandNameDraft] = useState('');
  const [brandSubtitleDraft, setBrandSubtitleDraft] = useState('');
  const [savingBrand, setSavingBrand] = useState(false);
  const [brandFeedback, setBrandFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    setNowMs(Date.now());
    setRenewFeedback(null);
    setExportFeedback(null);
    setBrandFeedback(null);
    setBrandNameDraft(activeTenant?.brandName ?? '');
    setBrandSubtitleDraft(activeTenant?.brandSubtitle ?? '');
    const interval = window.setInterval(() => setNowMs(Date.now()), 60_000);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('keydown', onKeyDown);
    };
    // Reset modal state only when opening or switching tenants, not when saving updates parent state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeTenant?.id]);

  const handleSaveBrand = async () => {
    if (!onUpdateBrand || savingBrand) return;
    const validation = validateTenantBrandInput({
      brandName: brandNameDraft,
      brandSubtitle: brandSubtitleDraft,
    });
    if (!validation.valid) {
      setBrandFeedback({ kind: 'err', text: validation.error });
      return;
    }
    setSavingBrand(true);
    setBrandFeedback(null);
    try {
      await onUpdateBrand(validation.brand);
      setBrandNameDraft(validation.brand.brandName);
      setBrandSubtitleDraft(validation.brand.brandSubtitle);
      setBrandFeedback({ kind: 'ok', text: 'Marca do workspace atualizada.' });
    } catch (err) {
      setBrandFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível salvar a marca agora.',
      });
    } finally {
      setSavingBrand(false);
    }
  };

  if (!open) return null;

  const plan = activeTenant ? PLAN_SPECS[activeTenant.planId] : null;
  const installSerial = activeTenant ? resolveTenantInstallSerial(activeTenant) : null;
  const licenseTone = getLicenseVisualTone(licenseValidation);
  const licenseStatusLabel = licenseValidation?.effectiveStatus ?? activeTenant?.licenseStatus ?? '—';
  const graceDeadlineIso = activeTenant
    ? computeGraceBlockDeadlineIso(activeTenant.expiresAt, activeTenant.graceHours)
    : null;
  const countdown = formatLicenseCountdownBadge({
    validation: licenseValidation,
    expiresAt: activeTenant?.expiresAt,
    graceHours: activeTenant?.graceHours,
    nowMs,
  });
  const remainingLabel = formatRemainingDays(activeTenant?.expiresAt);
  const ownerEmail = user?.email || activeTenant?.ownerEmail || '';
  const ownerPhone = activeTenant?.ownerPhone || '';
  const roleLabel = isSuperAdmin ? 'Super Admin' : 'Dono / Administrador';

  const renewalWhatsAppUrl = activeTenant
    ? buildWhatsAppShareUrl(
        `Olá! Preciso renovar a licença do workspace ${workspaceLabel}.\n\n` +
          `Plano: ${plan?.name ?? activeTenant.planId}\n` +
          `Status: ${countdown.statusLabel} (${countdown.countdownLong})\n` +
          `Serial: ${installSerial ?? '—'}\n` +
          `Chave: ${activeTenant.licenseKey}`,
      )
    : '';

  const handleRenew = async (days: 30 | 90) => {
    if (!onRenewDays) return;
    setRenewingDays(days);
    setRenewFeedback(null);
    try {
      await onRenewDays(days);
      setRenewFeedback({
        kind: 'ok',
        text: `Licença renovada com sucesso (+${days} dias).`,
      });
    } catch (err) {
      setRenewFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível renovar a licença agora.',
      });
    } finally {
      setRenewingDays(null);
    }
  };

  const handleCopy = (field: 'serial' | 'license' | 'both', value: string) => {
    void safeCopyToClipboard(value).then((ok) => {
      if (!ok) return;
      setCopiedField(field);
      setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 1800);
    });
  };

  const handleExportXlsx = async () => {
    if (exportingXlsx) return;
    setExportingXlsx(true);
    setExportFeedback(null);
    try {
      let quickNotes: unknown[] = [];
      try {
        quickNotes = parseProfileQuickNotes(
          window.localStorage.getItem(getProfileQuickNotesStorageKey(activeTenant?.id)),
        );
      } catch {
        quickNotes = [];
      }
      const { blob, filename, sheetCount } = await exportProfileConsolidatedXlsxApi({
        ownerDisplayName: activeTenant?.ownerName || ownerDisplayName,
        ownerEmail: ownerEmail || undefined,
        quickNotes,
      });
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = filename;
      anchor.rel = 'noopener';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      setExportFeedback({
        kind: 'ok',
        text:
          sheetCount > 0
            ? `Planilha Excel (.xlsx) exportada com ${sheetCount} abas.`
            : 'Planilha Excel (.xlsx) exportada com sucesso.',
      });
    } catch (err) {
      setExportFeedback({
        kind: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Não foi possível exportar a planilha Excel agora.',
      });
    } finally {
      setExportingXlsx(false);
    }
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
                {activeTenant && (
                  <span
                    data-testid="profile-header-status-badge"
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold font-mono tabular-nums uppercase tracking-wide border ${
                      isSuperAdmin
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                        : licenseTone === 'blocked'
                          ? 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/40'
                          : licenseTone === 'grace'
                            ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-500/40'
                            : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                    }`}
                  >
                    <Clock className="w-2.5 h-2.5 shrink-0" />
                    {isSuperAdmin
                      ? 'Acesso livre'
                      : `${countdown.statusLabel} · ${countdown.countdownShort}`}
                  </span>
                )}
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

              {activeTenant && onUpdateBrand && (
                <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
                  <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    Marca do workspace (white-label)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="sr-only">Nome da marca</span>
                      <input
                        type="text"
                        data-testid="profile-brand-name-input"
                        value={brandNameDraft}
                        maxLength={MAX_BRAND_NAME_LENGTH}
                        onChange={(e) => setBrandNameDraft(e.target.value)}
                        placeholder={DEFAULT_BRAND_NAME}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="sr-only">Subtítulo da marca</span>
                      <input
                        type="text"
                        data-testid="profile-brand-subtitle-input"
                        value={brandSubtitleDraft}
                        maxLength={MAX_BRAND_SUBTITLE_LENGTH}
                        onChange={(e) => setBrandSubtitleDraft(e.target.value)}
                        placeholder={DEFAULT_BRAND_SUBTITLE}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                      />
                    </label>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      data-testid="profile-brand-feedback"
                      className={`text-[11px] truncate ${
                        brandFeedback?.kind === 'err'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {brandFeedback?.text ?? 'Deixe vazio para usar o padrão.'}
                    </span>
                    <button
                      type="button"
                      data-testid="profile-brand-save-btn"
                      onClick={() => void handleSaveBrand()}
                      disabled={savingBrand}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors shrink-0 cursor-pointer"
                    >
                      {savingBrand ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Check className="w-3 h-3" />
                      )}
                      Salvar marca
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* License & Serial Section */}
          {activeTenant && plan && (
            <section
              className={`rounded-xl border p-4 space-y-3.5 ${
                licenseTone === 'blocked'
                  ? 'border-red-200 dark:border-red-900/70 bg-white dark:bg-slate-950/60'
                  : licenseTone === 'grace'
                    ? 'border-amber-300 dark:border-amber-800/80 bg-white dark:bg-slate-950/60'
                    : 'border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-950/60'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {licenseTone === 'healthy' ? (
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : licenseTone === 'grace' ? (
                    <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                  )}
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    {isSuperAdmin
                      ? 'Licença do Workspace Selecionado'
                      : 'Licença & Serial de Instalação'}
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
                    data-testid="profile-license-status-badge"
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide border ${
                      licenseTone === 'healthy'
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                        : licenseTone === 'grace'
                          ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-500/40'
                          : 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/30'
                    }`}
                  >
                    {licenseStatusLabel}
                  </span>
                </div>
              </div>

              {isSuperAdmin && (
                <p className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-900/60 rounded-lg px-3 py-1.5 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  Seu acesso de Super Admin nunca é bloqueado — os prazos abaixo valem apenas para o cliente deste workspace.
                </p>
              )}

              {licenseValidation?.reason && (
                <div
                  data-testid="profile-license-reason"
                  className={`text-xs rounded-lg px-3 py-2.5 border font-medium space-y-2 ${
                    licenseTone === 'blocked'
                      ? 'text-red-800 dark:text-red-200 bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900'
                      : licenseTone === 'grace'
                        ? 'text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800'
                        : 'text-emerald-800 dark:text-emerald-200 bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-200/80 dark:border-emerald-900/70'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>{licenseValidation.reason}</span>
                    <span className="font-mono tabular-nums text-[11px] font-bold shrink-0">
                      {countdown.countdownShort}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        licenseTone === 'blocked'
                          ? 'bg-red-600'
                          : licenseTone === 'grace'
                            ? 'bg-amber-500'
                            : 'bg-emerald-600'
                      }`}
                      style={{ width: `${countdown.progressPercent}%` }}
                    />
                  </div>
                </div>
              )}

              {/* One-click Renewal Actions */}
              <div
                data-testid="profile-renewal-actions"
                className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50/90 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 p-2.5"
              >
                <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mr-1">
                  Renovação rápida
                </span>
                {isSuperAdmin && onRenewDays ? (
                  <>
                    <button
                      type="button"
                      data-testid="profile-renew-30d-btn"
                      disabled={renewingDays !== null}
                      onClick={() => void handleRenew(30)}
                      className="inline-flex h-7 items-center gap-1 px-2.5 rounded-md text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                    >
                      {renewingDays === 30 ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3 h-3" />
                      )}
                      +30 dias
                    </button>
                    <button
                      type="button"
                      data-testid="profile-renew-90d-btn"
                      disabled={renewingDays !== null}
                      onClick={() => void handleRenew(90)}
                      className="inline-flex h-7 items-center gap-1 px-2.5 rounded-md text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                    >
                      {renewingDays === 90 ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3 h-3" />
                      )}
                      +90 dias
                    </button>
                    {onOpenSuperCrm && (
                      <button
                        type="button"
                        data-testid="profile-open-super-crm-btn"
                        onClick={() => {
                          onClose();
                          onOpenSuperCrm();
                        }}
                        className="inline-flex h-7 items-center gap-1 px-2.5 rounded-md text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer whitespace-nowrap"
                      >
                        <Users className="w-3 h-3" />
                        Super CRM
                      </button>
                    )}
                    {onOpenAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAdmin();
                        }}
                        className="inline-flex h-7 items-center gap-1 px-2.5 rounded-md text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
                      >
                        Admin
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    {onOpenBilling && (
                      <button
                        type="button"
                        data-testid="profile-renew-billing-btn"
                        onClick={() => {
                          onClose();
                          onOpenBilling();
                        }}
                        className={`inline-flex h-7 items-center gap-1.5 px-2.5 rounded-md text-[11px] font-semibold text-white cursor-pointer whitespace-nowrap ${
                          licenseTone === 'grace'
                            ? 'bg-amber-700 hover:bg-amber-800'
                            : licenseTone === 'blocked'
                              ? 'bg-red-700 hover:bg-red-800'
                              : 'bg-emerald-700 hover:bg-emerald-800'
                        }`}
                      >
                        <CreditCard className="w-3 h-3" />
                        Renovar agora (Faturas / PIX)
                      </button>
                    )}
                    {renewalWhatsAppUrl && (
                      <a
                        href={renewalWhatsAppUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid="profile-renew-whatsapp-link"
                        className="inline-flex h-7 items-center gap-1.5 px-2.5 rounded-md text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 whitespace-nowrap"
                      >
                        <Send className="w-3 h-3" />
                        Solicitar via WhatsApp
                      </a>
                    )}
                  </>
                )}
              </div>

              {renewFeedback && (
                <p
                  role={renewFeedback.kind === 'err' ? 'alert' : 'status'}
                  className={`text-xs rounded-lg px-3 py-1.5 border font-medium ${
                    renewFeedback.kind === 'ok'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                      : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
                  }`}
                >
                  {renewFeedback.text}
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
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Criado em</p>
                  <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 text-[11px]">
                    {formatDateTimePtBr(activeTenant.createdAt)}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 px-2.5 py-2">
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Validade</p>
                  <p
                    data-testid="profile-license-expires-at"
                    className={`font-mono tabular-nums font-semibold text-[11px] ${
                      licenseTone === 'blocked'
                        ? 'text-red-700 dark:text-red-300'
                        : licenseTone === 'grace'
                          ? 'text-amber-800 dark:text-amber-300'
                          : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {formatDateTimePtBr(activeTenant.expiresAt)}
                  </p>
                  {remainingLabel && (
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{remainingLabel}</p>
                  )}
                </div>
                <div
                  className={`rounded-lg border px-2.5 py-2 ${
                    licenseTone === 'grace'
                      ? 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800'
                      : 'bg-slate-50/80 dark:bg-slate-900/50 border-slate-200/70 dark:border-slate-800'
                  }`}
                >
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    {licenseTone === 'grace' ? 'Bloqueio previsto' : `Carência (${activeTenant.graceHours}h)`}
                  </p>
                  <p
                    data-testid="profile-license-grace-deadline"
                    className={`font-mono tabular-nums font-semibold text-[11px] ${
                      licenseTone === 'grace'
                        ? 'text-amber-900 dark:text-amber-200'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {graceDeadlineIso ? formatDateTimePtBr(graceDeadlineIso) : `${activeTenant.graceHours}h`}
                  </p>
                  {licenseTone === 'grace' && (
                    <p className="text-[10px] text-amber-800 dark:text-amber-300">Janela de {activeTenant.graceHours}h</p>
                  )}
                </div>
                <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 px-2.5 py-2">
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Quotas do plano</p>
                  <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 text-[11px]">
                    {activeTenant.telemetry.activeSessions}/{plan.maxSessions} WA · {formatNumberPtBr(plan.monthlyMessagesLimit)} IA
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

          {/* Expandable CPF/CNPJ Quick Lead Search */}
          <ProfileDocumentSearchSection
            isSuperAdmin={isSuperAdmin}
            activeTenantId={activeTenant?.id}
            onOpenLead={
              onOpenLead
                ? (target) => {
                    onClose();
                    onOpenLead(target);
                  }
                : undefined
            }
          />

          {/* Expandable Quick-Notes Notepad */}
          <ProfileQuickNotesSection
            tenantId={activeTenant?.id}
            nowMs={nowMs}
            leads={leads}
            onSyncNoteToCrm={onSyncQuickNoteToCrm}
          />
        </div>

        {/* Export feedback bar */}
        {exportFeedback && (
          <div
            role={exportFeedback.kind === 'err' ? 'alert' : 'status'}
            data-testid="profile-export-feedback"
            className={`shrink-0 px-5 py-2 border-t text-xs font-medium flex items-center justify-between gap-2 ${
              exportFeedback.kind === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
            }`}
          >
            <span className="truncate">{exportFeedback.text}</span>
            <button
              type="button"
              aria-label="Fechar aviso de exportação"
              onClick={() => setExportFeedback(null)}
              className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Footer */}
        <div className="shrink-0 px-5 py-3 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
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

            <button
              type="button"
              data-testid="profile-export-xlsx-btn"
              disabled={exportingXlsx}
              onClick={() => void handleExportXlsx()}
              title={
                isSuperAdmin
                  ? 'Exportar planilha Excel (.xlsx) consolidada com Resumo, Leads, Faturas, Todos os Tenants, Super CRM, Públicos e Anotações Rápidas'
                  : 'Exportar planilha Excel (.xlsx) consolidada com Resumo, Leads, Faturas e Anotações Rápidas'
              }
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 disabled:opacity-60 disabled:cursor-wait transition-colors cursor-pointer whitespace-nowrap"
            >
              {exportingXlsx ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5" />
              )}
              {exportingXlsx ? 'Exportando...' : 'Exportar Excel (.xlsx)'}
            </button>
          </div>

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
