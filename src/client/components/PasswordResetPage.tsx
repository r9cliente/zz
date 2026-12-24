import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Moon,
  Sun,
  Zap,
} from 'lucide-react';
import { validateNewPasswordInput } from '../../shared/passwordReset';
import { MascotDuo } from './BrandMascots';
import { useTheme } from './ThemeProvider';

interface PasswordResetPageProps {
  onNavigateLogin: () => void;
  onNavigateHome: () => void;
}

interface VerifiedMeta {
  companyName: string;
  ownerName: string;
  ownerEmail: string;
  expiresAt: string;
}

export function PasswordResetPage({
  onNavigateLogin,
  onNavigateHome,
}: PasswordResetPageProps) {
  const { isDark: darkTheme, theme, toggleTheme } = useTheme();
  const [token] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('token')?.trim() || '';
  });

  const [status, setStatus] = useState<'loading' | 'valid' | 'invalid' | 'done'>('loading');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [meta, setMeta] = useState<VerifiedMeta | null>(null);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!token) {
      setStatus('invalid');
      setErrorMsg('Link de redefinição ausente ou incompleto.');
      return;
    }

    const verify = async () => {
      try {
        const res = await fetch(`/api/public/password-reset/verify?token=${encodeURIComponent(token)}`);
        const data = (await res.json()) as Partial<VerifiedMeta & { valid?: boolean; error?: string }>;
        if (cancelled) return;
        if (!res.ok || !data.valid) {
          setStatus('invalid');
          setErrorMsg(data.error || 'Este link de redefinição não é válido ou já expirou.');
          return;
        }
        setMeta({
          companyName: data.companyName || 'ZapSaaSPro',
          ownerName: data.ownerName || 'Usuário',
          ownerEmail: data.ownerEmail || '',
          expiresAt: data.expiresAt || '',
        });
        setStatus('valid');
      } catch {
        if (!cancelled) {
          setStatus('invalid');
          setErrorMsg('Não foi possível validar o link agora. Verifique sua conexão.');
        }
      }
    };

    void verify();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const check = validateNewPasswordInput(password, confirmPassword);
    if (!check.valid) {
      setFormError(check.error);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/public/password-reset/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          password,
          confirmPassword,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setFormError(data.error || 'Não foi possível concluir a redefinição de senha.');
        return;
      }
      setStatus('done');
    } catch {
      setFormError('Erro de conexão ao salvar sua nova senha. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  const passwordMinOk = password.length >= 8;
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;

  const pageBg = darkTheme ? 'bg-[#060b16] text-slate-100' : 'bg-[#f8fafc] text-slate-900';
  const cardSurface = darkTheme
    ? 'bg-[#0f172a]/90 border-slate-800/90 shadow-[0_24px_80px_-24px_rgba(16,185,129,0.22)]'
    : 'bg-white border-slate-200/90 shadow-[0_20px_60px_-24px_rgba(15,23,42,0.14)]';
  const inputSurface = darkTheme
    ? 'bg-[#111b2e] border-slate-700/80 text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:ring-emerald-500/25'
    : 'bg-slate-50/70 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-emerald-600/20';

  return (
    <div
      data-testid="password-reset-page"
      className={`relative min-h-screen flex flex-col items-center justify-center px-4 py-12 overflow-hidden transition-colors ${pageBg}`}
    >
      <div className="fixed top-5 left-5 z-20">
        <button
          type="button"
          onClick={onNavigateHome}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer ${
            darkTheme
              ? 'bg-slate-900/75 border-slate-800 text-slate-300 hover:text-white'
              : 'bg-white/90 border-slate-200 text-slate-600 hover:text-slate-900'
          }`}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Voltar ao site
        </button>
      </div>

      <div className="fixed top-5 right-5 z-20">
        <button
          type="button"
          data-theme-mode={theme}
          onClick={toggleTheme}
          aria-label={darkTheme ? 'Alternar para tema claro' : 'Alternar para tema escuro'}
          className={`w-10 h-10 rounded-xl border flex items-center justify-center cursor-pointer ${
            darkTheme
              ? 'bg-slate-900/80 border-slate-800 text-amber-300'
              : 'bg-white border-slate-200 text-slate-600'
          }`}
        >
          {darkTheme ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      <main className="relative z-10 w-full max-w-[440px] flex flex-col items-center space-y-6">
        <div className="text-center space-y-2.5">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-400/20 flex items-center justify-center">
            <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#2de39f] to-[#00a870] flex items-center justify-center text-[#052e1e]">
              <Zap className="w-6 h-6 fill-current" />
            </span>
          </div>
          <h1 className={`text-2xl font-extrabold tracking-tight ${darkTheme ? 'text-[#2be09b]' : 'text-emerald-700'}`}>
            Redefinir senha
          </h1>
        </div>

        <div className={`w-full rounded-2xl border p-6 sm:p-7 space-y-5 backdrop-blur-sm ${cardSurface}`}>
          {status === 'loading' && (
            <div className="py-8 flex flex-col items-center gap-3 text-sm text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
              Validando link seguro...
            </div>
          )}

          {status === 'invalid' && (
            <div data-testid="password-reset-invalid" className="space-y-4 text-center py-2">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-red-500/10 text-red-500 flex items-center justify-center">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold">Link indisponível</p>
                <p className={`text-xs ${darkTheme ? 'text-slate-400' : 'text-slate-600'}`}>{errorMsg}</p>
              </div>
              <button
                type="button"
                onClick={onNavigateLogin}
                className="w-full h-11 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold cursor-pointer"
              >
                Ir para o login
              </button>
            </div>
          )}

          {status === 'valid' && meta && (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
              <div className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-center gap-2.5 ${darkTheme ? 'bg-emerald-950/35 border-emerald-800/60 text-emerald-100' : 'bg-emerald-50 border-emerald-200 text-emerald-950'}`}>
                <KeyRound className="w-4 h-4 shrink-0 text-emerald-600" />
                <div className="min-w-0">
                  <p className="font-semibold truncate">{meta.ownerName} · {meta.companyName}</p>
                  <p className="font-mono text-[11px] opacity-80 truncate">{meta.ownerEmail}</p>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reset-nova-senha" className="block text-xs font-semibold">
                  Nova senha
                </label>
                <div className="relative">
                  <input
                    id="reset-nova-senha"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="Mínimo de 8 caracteres"
                    className={`w-full h-11 pl-3.5 pr-10 rounded-xl border text-sm focus:outline-none focus:ring-2 ${inputSurface}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reset-confirmar-senha" className="block text-xs font-semibold">
                  Confirmar nova senha
                </label>
                <div className="relative">
                  <input
                    id="reset-confirmar-senha"
                    type={showConfirm ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="Repita a nova senha"
                    className={`w-full h-11 pl-3.5 pr-10 rounded-xl border text-sm focus:outline-none focus:ring-2 ${inputSurface}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((prev) => !prev)}
                    aria-label={showConfirm ? 'Ocultar confirmação' : 'Mostrar confirmação'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {(password.length > 0 || confirmPassword.length > 0) && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1 pt-0.5 text-[11px]">
                    <span className={`inline-flex items-center gap-1 ${passwordMinOk ? 'text-emerald-600' : 'text-slate-400'}`}>
                      <CheckCircle2 className="w-3 h-3" /> 8+ caracteres
                    </span>
                    <span className={`inline-flex items-center gap-1 ${passwordsMatch ? 'text-emerald-600' : 'text-slate-400'}`}>
                      <CheckCircle2 className="w-3 h-3" /> Senhas iguais
                    </span>
                  </div>
                )}
              </div>

              {formError && (
                <p role="alert" className="text-xs rounded-xl px-3.5 py-2.5 border bg-red-50 border-red-200 text-red-700 dark:bg-red-950/50 dark:border-red-800 dark:text-red-200">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                data-testid="password-reset-submit-btn"
                disabled={submitting}
                className="w-full h-11 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Salvando nova senha...' : 'Salvar nova senha'}
              </button>
            </form>
          )}

          {status === 'done' && (
            <div data-testid="password-reset-success" className="space-y-4 text-center py-2">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold">Senha redefinida com sucesso!</p>
                <p className={`text-xs ${darkTheme ? 'text-slate-400' : 'text-slate-600'}`}>
                  Sua nova senha já foi salva com criptografia e este link não pode mais ser reutilizado.
                </p>
              </div>
              <button
                type="button"
                onClick={onNavigateLogin}
                className="w-full h-11 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold cursor-pointer"
              >
                Voltar para o login
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5 opacity-85">
          <MascotDuo size={28} status="respondendo" />
          <span className="text-xs text-slate-500">Link de uso único com proteção criptográfica</span>
        </div>
      </main>
    </div>
  );
}
