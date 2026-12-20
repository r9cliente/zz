import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Moon, Sun, Zap } from 'lucide-react';
import type { PlanId } from '../../shared/tenants';
import {
  deriveCompanyNameFromSignup,
  validateSimpleCadastroInput,
} from '../../shared/simpleSignup';
import { useFirebaseAuth } from './FirebaseAuthProvider';
import { MascotDuo } from './BrandMascots';
import { useTheme } from './ThemeProvider';

interface TenantSignupPageProps {
  initialMode?: 'cadastro' | 'login';
  defaultNicheId?: string;
  onProvisionTenant: (payload: {
    companyName: string;
    ownerName: string;
    ownerEmail: string;
    ownerPhone: string;
    nicheId: string;
    planId: PlanId;
  }) => Promise<void>;
  onOpenWorkspace: () => void;
  onNavigateHome: () => void;
}

function GoogleLogoSvg() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

/**
 * Ultra-simple, frictionless Tenant Signup (/cadastro) and Login (/login) screen.
 * Mirrors the minimal centered auth card with 1-click Google signup first and
 * collapsible Email + Password creation ("Monte seu agente e converse com ele
 * antes de escolher um plano.").
 */
export function TenantSignupPage({
  initialMode = 'cadastro',
  defaultNicheId = 'ecommerce',
  onProvisionTenant,
  onOpenWorkspace,
  onNavigateHome,
}: TenantSignupPageProps) {
  const { user, signingIn, authError, signInWithGoogle } = useFirebaseAuth();

  const { isDark: darkTheme, theme, toggleTheme } = useTheme();
  const [mode, setMode] = useState<'cadastro' | 'login'>(initialMode);
  const [showEmailForm, setShowEmailForm] = useState(false);

  // Cadastro fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [googlePendingProvision, setGooglePendingProvision] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [showCadastroPassword, setShowCadastroPassword] = useState(false);
  const [showCadastroConfirm, setShowCadastroConfirm] = useState(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setFormError(null);
    setGooglePendingProvision(false);
  }, [initialMode]);

  useEffect(() => {
    if (authError) {
      setGooglePendingProvision(false);
    }
  }, [authError]);

  // If the visitor clicked "Criar conta com o Google" and Firebase auth succeeds,
  // auto-provision their trial workspace immediately and enter /dashboard.
  useEffect(() => {
    if (!googlePendingProvision || !user) return;
    let cancelled = false;
    setGooglePendingProvision(false);

    const run = async () => {
      if (mode === 'login') {
        onOpenWorkspace();
        return;
      }
      setSubmitting(true);
      setFormError(null);
      try {
        const resolvedName = user.displayName?.trim() || user.email?.split('@')[0] || 'Novo Gestor';
        const resolvedEmail = user.email?.trim() || 'novo.tenant@zapsaaspro.com.br';
        await onProvisionTenant({
          companyName: deriveCompanyNameFromSignup(resolvedName, resolvedEmail),
          ownerName: resolvedName,
          ownerEmail: resolvedEmail,
          ownerPhone: '11999990000',
          nicheId: defaultNicheId,
          planId: 'trial',
        });
      } catch (err) {
        if (!cancelled) {
          setFormError(
            err instanceof Error ? err.message : 'Não foi possível concluir a criação da conta.',
          );
        }
      } finally {
        if (!cancelled) setSubmitting(false);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [defaultNicheId, googlePendingProvision, mode, onOpenWorkspace, onProvisionTenant, user]);

  const handleGoogleAction = async () => {
    setFormError(null);
    if (user) {
      if (mode === 'login') {
        onOpenWorkspace();
        return;
      }
      setGooglePendingProvision(true);
      return;
    }
    setGooglePendingProvision(true);
    try {
      const result = await signInWithGoogle();
      if (!result) {
        setGooglePendingProvision(false);
      }
    } catch {
      setGooglePendingProvision(false);
    }
  };

  const handleEmailCadastroSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const check = validateSimpleCadastroInput({
      name,
      email,
      password,
      confirmPassword,
    });
    if (!check.valid) {
      setFormError(check.error);
      return;
    }

    setSubmitting(true);
    try {
      await onProvisionTenant({
        companyName: check.data.companyName,
        ownerName: check.data.ownerName,
        ownerEmail: check.data.ownerEmail,
        ownerPhone: check.data.ownerPhone,
        nicheId: defaultNicheId,
        planId: 'trial',
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível criar sua conta.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginEmail.trim())) {
      setFormError('Informe um e-mail válido para entrar.');
      return;
    }
    if (loginPassword.length < 6) {
      setFormError('Informe sua senha (mínimo 6 caracteres).');
      return;
    }
    if (!user) {
      setFormError(
        'Por segurança, o acesso ao painel exige sessão autenticada. Clique em "Continuar com o Google" abaixo para entrar.',
      );
      return;
    }
    onOpenWorkspace();
  };

  const switchMode = (nextMode: 'cadastro' | 'login') => {
    setMode(nextMode);
    setFormError(null);
    setGooglePendingProvision(false);
    if (typeof window !== 'undefined') {
      const targetPath = nextMode === 'login' ? '/login' : '/cadastro';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    }
  };

  const passwordMinOk = password.length >= 8;
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;

  const pageBg = darkTheme
    ? 'bg-[#060b16] text-slate-100'
    : 'bg-[#f8fafc] text-slate-900';

  const cardSurface = darkTheme
    ? 'bg-[#0f172a]/90 border-slate-800/90 shadow-[0_24px_80px_-24px_rgba(16,185,129,0.22)]'
    : 'bg-white border-slate-200/90 shadow-[0_20px_60px_-24px_rgba(15,23,42,0.14)]';

  const inputSurface = darkTheme
    ? 'bg-[#111b2e] border-slate-700/80 text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:ring-emerald-500/25'
    : 'bg-slate-50/70 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-emerald-600/20';

  const googleBtnSurface = darkTheme
    ? 'bg-[#131d31] hover:bg-[#1a263e] border-slate-600/70 text-white'
    : 'bg-white hover:bg-slate-50 border-slate-300 text-slate-800 shadow-2xs';

  return (
    <div
      data-testid="simple-tenant-signup-page"
      className={`relative min-h-screen flex flex-col items-center justify-center px-4 py-12 overflow-hidden transition-colors duration-300 ${pageBg}`}
    >
      {/* Subtle Emerald Ambient Radial Aura behind the auth card */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[540px] h-[540px] rounded-full blur-3xl ${
          darkTheme ? 'bg-emerald-500/10' : 'bg-emerald-400/12'
        }`}
      />

      {/* Top Left Back to Site link */}
      <div className="fixed top-5 left-5 z-20">
        <button
          type="button"
          onClick={onNavigateHome}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
            darkTheme
              ? 'bg-slate-900/75 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
              : 'bg-white/90 border-slate-200 text-slate-600 hover:text-slate-900'
          }`}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Voltar ao site
        </button>
      </div>

      {/* Top Right Universal Theme Toggle */}
      <div className="fixed top-5 right-5 z-20">
        <button
          type="button"
          data-testid="universal-theme-toggle"
          data-theme-mode={theme}
          onClick={toggleTheme}
          aria-label={darkTheme ? 'Alternar para tema claro' : 'Alternar para tema escuro'}
          aria-pressed={darkTheme}
          className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
            darkTheme
              ? 'bg-slate-900/80 border-slate-800 text-amber-300 hover:text-amber-200 hover:border-slate-700'
              : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900 shadow-2xs'
          }`}
        >
          {darkTheme ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      <main className="relative z-10 w-full max-w-[440px] flex flex-col items-center space-y-6">
        {/* Brand Emblem + Headline */}
        <div className="text-center space-y-3">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-400/20 flex items-center justify-center shadow-lg shadow-emerald-500/15">
            <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#2de39f] to-[#00a870] flex items-center justify-center text-[#052e1e] shadow-inner">
              <Zap className="w-6 h-6 fill-current" />
            </span>
          </div>

          <div className="space-y-1.5">
            <h1
              className={`text-2xl sm:text-[28px] font-extrabold tracking-tight leading-tight ${
                darkTheme ? 'text-[#2be09b]' : 'text-emerald-700'
              }`}
            >
              {mode === 'cadastro' ? 'Crie sua conta no ZapSaaSPro' : 'Bem-vindo ao ZapSaaSPro'}
            </h1>
            <p
              className={`text-sm leading-relaxed max-w-[340px] mx-auto ${
                darkTheme ? 'text-slate-400' : 'text-slate-600'
              }`}
            >
              {mode === 'cadastro'
                ? 'Monte seu agente e converse com ele antes de escolher um plano.'
                : 'Faça login para continuar sua jornada no painel.'}
            </p>
          </div>
        </div>

        {/* Focused Centered Card */}
        <div className={`w-full rounded-2xl border p-6 sm:p-7 space-y-5 backdrop-blur-sm ${cardSurface}`}>
          {mode === 'cadastro' ? (
            <>
              {/* 1-Click Google Signup First */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  data-testid="cadastro-google-btn"
                  disabled={signingIn || submitting}
                  onClick={() => void handleGoogleAction()}
                  className={`w-full h-11 px-4 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2.5 transition-all cursor-pointer disabled:opacity-60 ${googleBtnSurface}`}
                >
                  <GoogleLogoSvg />
                  <span>
                    {signingIn || submitting
                      ? 'Conectando sua conta...'
                      : 'Criar conta com o Google'}
                  </span>
                </button>
                <p
                  className={`text-center text-xs ${
                    darkTheme ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  Sem senha para criar nem para lembrar depois.
                </p>
              </div>

              {/* Divider */}
              <div className="relative flex items-center justify-center">
                <div
                  className={`w-full border-t ${
                    darkTheme ? 'border-slate-800' : 'border-slate-200'
                  }`}
                />
                <span
                  className={`px-3 text-xs shrink-0 ${
                    darkTheme
                      ? 'bg-[#0f172a] text-slate-400'
                      : 'bg-white text-slate-500'
                  }`}
                >
                  ou
                </span>
                <div
                  className={`w-full border-t ${
                    darkTheme ? 'border-slate-800' : 'border-slate-200'
                  }`}
                />
              </div>

              {/* Collapsed Toggle OR Clean 4-Field Email/Password Form */}
              {!showEmailForm ? (
                <div className="text-center">
                  <button
                    type="button"
                    data-testid="cadastro-expand-email-btn"
                    onClick={() => {
                      setShowEmailForm(true);
                      setFormError(null);
                    }}
                    className={`text-sm font-semibold transition-colors cursor-pointer ${
                      darkTheme
                        ? 'text-slate-200 hover:text-[#2be09b]'
                        : 'text-slate-700 hover:text-emerald-700'
                    }`}
                  >
                    Prefiro criar com email e senha
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={(e) => void handleEmailCadastroSubmit(e)}
                  className="space-y-3.5"
                  noValidate
                >
                  <div className="space-y-1.5">
                    <label
                      htmlFor="cadastro-nome"
                      className={`block text-xs font-semibold ${
                        darkTheme ? 'text-slate-200' : 'text-slate-700'
                      }`}
                    >
                      Nome
                    </label>
                    <input
                      id="cadastro-nome"
                      type="text"
                      required
                      autoComplete="name"
                      value={name}
                      aria-invalid={Boolean(formError && !name.trim())}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="Como podemos te chamar?"
                      className={`w-full h-11 px-3.5 rounded-xl border text-sm focus:outline-none focus:ring-2 transition-colors ${inputSurface}`}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="cadastro-email"
                      className={`block text-xs font-semibold ${
                        darkTheme ? 'text-slate-200' : 'text-slate-700'
                      }`}
                    >
                      Email
                    </label>
                    <input
                      id="cadastro-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      aria-invalid={Boolean(formError && !email.includes('@'))}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="seu@email.com"
                      className={`w-full h-11 px-3.5 rounded-xl border text-sm focus:outline-none focus:ring-2 transition-colors ${inputSurface}`}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="cadastro-senha"
                      className={`block text-xs font-semibold ${
                        darkTheme ? 'text-slate-200' : 'text-slate-700'
                      }`}
                    >
                      Senha
                    </label>
                    <div className="relative">
                      <input
                        id="cadastro-senha"
                        type={showCadastroPassword ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={password}
                        aria-invalid={Boolean(formError && !passwordMinOk)}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (formError) setFormError(null);
                        }}
                        placeholder="Mínimo de 8 caracteres"
                        className={`w-full h-11 pl-3.5 pr-10 rounded-xl border text-sm focus:outline-none focus:ring-2 transition-colors ${inputSurface}`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowCadastroPassword((prev) => !prev)}
                        aria-label={showCadastroPassword ? 'Ocultar senha' : 'Mostrar senha'}
                        className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md cursor-pointer ${
                          darkTheme
                            ? 'text-slate-400 hover:text-slate-200'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {showCadastroPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="cadastro-confirmar-senha"
                      className={`block text-xs font-semibold ${
                        darkTheme ? 'text-slate-200' : 'text-slate-700'
                      }`}
                    >
                      Confirmar senha
                    </label>
                    <div className="relative">
                      <input
                        id="cadastro-confirmar-senha"
                        type={showCadastroConfirm ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={confirmPassword}
                        aria-invalid={Boolean(confirmPassword && !passwordsMatch)}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          if (formError) setFormError(null);
                        }}
                        placeholder="Repita a senha"
                        className={`w-full h-11 pl-3.5 pr-10 rounded-xl border text-sm focus:outline-none focus:ring-2 transition-colors ${inputSurface}`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowCadastroConfirm((prev) => !prev)}
                        aria-label={
                          showCadastroConfirm
                            ? 'Ocultar confirmação de senha'
                            : 'Mostrar confirmação de senha'
                        }
                        className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md cursor-pointer ${
                          darkTheme
                            ? 'text-slate-400 hover:text-slate-200'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {showCadastroConfirm ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    {(password.length > 0 || confirmPassword.length > 0) && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1 ${
                            passwordMinOk
                              ? darkTheme
                                ? 'text-emerald-400'
                                : 'text-emerald-700'
                              : darkTheme
                                ? 'text-slate-400'
                                : 'text-slate-500'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          8+ caracteres
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 ${
                            passwordsMatch
                              ? darkTheme
                                ? 'text-emerald-400'
                                : 'text-emerald-700'
                              : darkTheme
                                ? 'text-slate-400'
                                : 'text-slate-500'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          Senhas iguais
                        </span>
                      </div>
                    )}
                  </div>

                  {(formError || authError) && (
                    <p
                      role="alert"
                      className={`text-xs rounded-xl px-3.5 py-2.5 border ${
                        darkTheme
                          ? 'bg-red-950/50 border-red-800/70 text-red-200'
                          : 'bg-red-50 border-red-200 text-red-700'
                      }`}
                    >
                      {formError || authError}
                    </p>
                  )}

                  <button
                    type="submit"
                    data-testid="cadastro-submit-btn"
                    disabled={submitting}
                    className="w-full h-11 mt-1 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-semibold text-sm shadow-md shadow-emerald-600/20 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? 'Criando seu espaço...' : 'Criar conta grátis'}
                  </button>
                </form>
              )}

              {!showEmailForm && (formError || authError) && (
                <p
                  role="alert"
                  className={`text-xs rounded-xl px-3.5 py-2.5 border ${
                    darkTheme
                      ? 'bg-red-950/50 border-red-800/70 text-red-200'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  {formError || authError}
                </p>
              )}

              {/* Switch to Login */}
              <p
                className={`text-center text-xs pt-1 ${
                  darkTheme ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Já tem uma conta?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`font-semibold hover:underline cursor-pointer ${
                    darkTheme ? 'text-[#2be09b]' : 'text-emerald-700'
                  }`}
                >
                  Entrar
                </button>
              </p>
            </>
          ) : (
            <>
              <form onSubmit={handleLoginSubmit} className="space-y-3.5" noValidate>
                <div className="space-y-1.5">
                  <label
                    htmlFor="login-email"
                    className={`block text-xs font-semibold ${
                      darkTheme ? 'text-slate-200' : 'text-slate-700'
                    }`}
                  >
                    Email
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={loginEmail}
                    aria-invalid={Boolean(formError && !loginEmail.includes('@'))}
                    onChange={(e) => {
                      setLoginEmail(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="seu@email.com"
                    className={`w-full h-11 px-3.5 rounded-xl border text-sm focus:outline-none focus:ring-2 transition-colors ${inputSurface}`}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="login-senha"
                    className={`block text-xs font-semibold ${
                      darkTheme ? 'text-slate-200' : 'text-slate-700'
                    }`}
                  >
                    Senha
                  </label>
                  <div className="relative">
                    <input
                      id="login-senha"
                      type={showLoginPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={loginPassword}
                      aria-invalid={Boolean(formError && loginPassword.length < 6)}
                      onChange={(e) => {
                        setLoginPassword(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="••••••••"
                      className={`w-full h-11 pl-3.5 pr-10 rounded-xl border text-sm focus:outline-none focus:ring-2 transition-colors ${inputSurface}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword((prev) => !prev)}
                      aria-label={showLoginPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md cursor-pointer ${
                        darkTheme
                          ? 'text-slate-400 hover:text-slate-200'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {showLoginPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {(formError || authError) && (
                  <p
                    role="alert"
                    className={`text-xs rounded-xl px-3.5 py-2.5 border ${
                      darkTheme
                        ? 'bg-red-950/50 border-red-800/70 text-red-200'
                        : 'bg-red-50 border-red-200 text-red-700'
                    }`}
                  >
                    {formError || authError}
                  </p>
                )}

                <button
                  type="submit"
                  className="w-full h-11 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-semibold text-sm shadow-md shadow-emerald-600/20 transition-colors cursor-pointer"
                >
                  Entrar
                </button>
              </form>

              <div className="relative flex items-center justify-center">
                <div
                  className={`w-full border-t ${
                    darkTheme ? 'border-slate-800' : 'border-slate-200'
                  }`}
                />
                <span
                  className={`px-3 text-xs shrink-0 ${
                    darkTheme
                      ? 'bg-[#0f172a] text-slate-400'
                      : 'bg-white text-slate-500'
                  }`}
                >
                  ou
                </span>
                <div
                  className={`w-full border-t ${
                    darkTheme ? 'border-slate-800' : 'border-slate-200'
                  }`}
                />
              </div>

              <button
                type="button"
                disabled={signingIn}
                onClick={() => void handleGoogleAction()}
                className={`w-full h-11 px-4 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2.5 transition-all cursor-pointer disabled:opacity-60 ${googleBtnSurface}`}
              >
                <GoogleLogoSvg />
                <span>{signingIn ? 'Conectando...' : 'Continuar com o Google'}</span>
              </button>

              <p
                className={`text-center text-xs pt-1 ${
                  darkTheme ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Ainda não tem conta?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('cadastro')}
                  className={`font-semibold hover:underline cursor-pointer ${
                    darkTheme ? 'text-[#2be09b]' : 'text-emerald-700'
                  }`}
                >
                  Criar conta grátis
                </button>
              </p>
            </>
          )}
        </div>

        {/* Friendly brand mascots cameo below card */}
        <div className="flex items-center gap-2.5 opacity-85">
          <MascotDuo size={28} status="respondendo" />
          <span className={`text-xs ${darkTheme ? 'text-slate-500' : 'text-slate-500'}`}>
            Seu assistente de WhatsApp pronto em menos de 1 minuto
          </span>
        </div>
      </main>
    </div>
  );
}
