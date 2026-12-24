import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  CloudOff,
  Eye,
  EyeOff,
  Loader2,
  Moon,
  RotateCcw,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import type { PlanId } from '../../shared/tenants';
import {
  deriveCompanyNameFromSignup,
  validateSimpleCadastroInput,
} from '../../shared/simpleSignup';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../firebase';
import { useFirebaseAuth } from './FirebaseAuthProvider';
import { GreenMascot, MascotDuo, OrangeMascot } from './BrandMascots';
import { useTheme } from './ThemeProvider';
import { getOrCreateSiteVisitorId, useSiteAnalyticsTracker } from '../siteTracker';

const SIGNUP_DRAFT_STORAGE_KEY = 'zsp_tenant_signup_draft_v1';
const TYPEWRITER_CHAR_MS = 28;
const TYPEWRITER_FIELD_PAUSE_MS = 110;

interface SignupDraftLocal {
  name: string;
  companyName: string;
  phone: string;
  email: string;
  nicheId: string;
  mode: 'cadastro' | 'login';
  showEmailForm: boolean;
  updatedAt: string;
  pendingSync: boolean;
}

type DraftFieldKey = 'name' | 'companyName' | 'phone' | 'email';
type SyncState = 'idle' | 'saving' | 'synced' | 'offline' | 'error';

function hasDraftContent(draft: Pick<SignupDraftLocal, 'name' | 'companyName' | 'phone' | 'email'>): boolean {
  return Boolean(
    draft.name.trim() ||
      draft.companyName.trim() ||
      draft.phone.trim() ||
      draft.email.trim(),
  );
}

function readLocalSignupDraft(): SignupDraftLocal | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SIGNUP_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SignupDraftLocal>;
    // Defensive: ensure secret fields are never carried even if manually injected
    const draft: SignupDraftLocal = {
      name: typeof parsed.name === 'string' ? parsed.name.slice(0, 80) : '',
      companyName: typeof parsed.companyName === 'string' ? parsed.companyName.slice(0, 100) : '',
      phone: typeof parsed.phone === 'string' ? parsed.phone.slice(0, 32) : '',
      email: typeof parsed.email === 'string' ? parsed.email.slice(0, 120) : '',
      nicheId: typeof parsed.nicheId === 'string' && parsed.nicheId ? parsed.nicheId.slice(0, 48) : 'ecommerce',
      mode: parsed.mode === 'login' ? 'login' : 'cadastro',
      showEmailForm: Boolean(parsed.showEmailForm),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      pendingSync: Boolean(parsed.pendingSync),
    };
    return hasDraftContent(draft) ? draft : null;
  } catch {
    return null;
  }
}

function writeLocalSignupDraft(draft: SignupDraftLocal): void {
  if (typeof window === 'undefined') return;
  try {
    if (!hasDraftContent(draft)) {
      window.localStorage.removeItem(SIGNUP_DRAFT_STORAGE_KEY);
      return;
    }
    const safeDraft: SignupDraftLocal = {
      name: draft.name.slice(0, 80),
      companyName: draft.companyName.slice(0, 100),
      phone: draft.phone.slice(0, 32),
      email: draft.email.slice(0, 120),
      nicheId: draft.nicheId.slice(0, 48),
      mode: draft.mode,
      showEmailForm: draft.showEmailForm,
      updatedAt: draft.updatedAt,
      pendingSync: draft.pendingSync,
    };
    window.localStorage.setItem(SIGNUP_DRAFT_STORAGE_KEY, JSON.stringify(safeDraft));
  } catch {
    // storage quota or privacy mode — ignore gracefully
  }
}

function clearLocalSignupDraft(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SIGNUP_DRAFT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function buildDraftPayload(
  draft: Pick<SignupDraftLocal, 'mode' | 'name' | 'companyName' | 'phone' | 'email' | 'nicheId'>,
  completed = false,
) {
  return {
    visitorId: getOrCreateSiteVisitorId(),
    mode: draft.mode,
    name: draft.name,
    companyName: draft.companyName,
    phone: draft.phone,
    email: draft.email,
    nicheId: draft.nicheId,
    completed,
    timezone:
      typeof Intl !== 'undefined'
        ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo'
        : 'America/Sao_Paulo',
    language: typeof navigator !== 'undefined' ? navigator.language || 'pt-BR' : 'pt-BR',
  };
}

function WavingHandBadge() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 32 32"
      aria-hidden="true"
      className="drop-shadow-xs select-none"
    >
      <g>
        <animateTransform
          attributeName="transform"
          type="rotate"
          values="0 16 24; 22 16 24; -14 16 24; 22 16 24; 0 16 24"
          dur="1.05s"
          repeatCount="indefinite"
        />
        <text x="5" y="24" fontSize="20">
          👋
        </text>
      </g>
    </svg>
  );
}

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

  // Track /cadastro & /login visits live on the Super Admin map
  useSiteAnalyticsTracker(mode === 'login' ? '/login' : '/cadastro', true);

  // Cadastro fields (only non-secret fields are saved in draft/CRM)
  const [name, setName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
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
  const [sendingReset, setSendingReset] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  // Offline resilience + real-time CRM sync + waving mascot typewriter recovery
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [recoveryVisible, setRecoveryVisible] = useState(false);
  const [recoveryMascot, setRecoveryMascot] = useState<'green' | 'orange'>('green');
  const [recoveryPhase, setRecoveryPhase] = useState<'typing' | 'done'>('typing');
  const [activeTypeField, setActiveTypeField] = useState<DraftFieldKey | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false,
  );

  const typewriterTimerRef = useRef<number | null>(null);
  const syncDebounceRef = useRef<number | null>(null);
  const isRecoveringRef = useRef(false);
  const recoveryDraftRef = useRef<SignupDraftLocal | null>(null);
  const latestDraftRef = useRef<SignupDraftLocal>({
    name: '',
    companyName: '',
    phone: '',
    email: '',
    nicheId: defaultNicheId,
    mode: initialMode,
    showEmailForm: false,
    updatedAt: '',
    pendingSync: false,
  });
  const hydrationDoneRef = useRef(false);
  const completedRef = useRef(false);

  const stopTypewriter = useCallback(() => {
    if (typewriterTimerRef.current !== null) {
      window.clearTimeout(typewriterTimerRef.current);
      typewriterTimerRef.current = null;
    }
    isRecoveringRef.current = false;
    setActiveTypeField(null);
  }, []);

  const syncDraftToServer = useCallback(
    async (draft: SignupDraftLocal, completed = false) => {
      if (!completed && !hasDraftContent(draft)) {
        setSyncState('idle');
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setIsOnline(false);
        setSyncState('offline');
        if (!completed) {
          writeLocalSignupDraft({ ...draft, pendingSync: true });
          latestDraftRef.current = { ...draft, pendingSync: true };
        }
        return;
      }
      if (!completed) setSyncState('saving');
      try {
        const res = await fetch('/api/public/signup-draft', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(buildDraftPayload(draft, completed)),
          keepalive: true,
        });
        if (!res.ok) {
          if (!completed) setSyncState('error');
          return;
        }
        if (!completed) {
          // Only clear pendingSync if the draft hasn't changed while in flight
          if (latestDraftRef.current.updatedAt === draft.updatedAt) {
            const synced = { ...draft, pendingSync: false };
            latestDraftRef.current = synced;
            writeLocalSignupDraft(synced);
          }
          setSyncState('synced');
        }
      } catch {
        if (!completed) {
          const onlineNow = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
          setIsOnline(onlineNow);
          setSyncState(onlineNow ? 'error' : 'offline');
        }
      }
    },
    [],
  );

  const scheduleDraftPersistence = useCallback(
    (patch: Partial<Pick<SignupDraftLocal, 'name' | 'companyName' | 'phone' | 'email' | 'showEmailForm' | 'mode'>>) => {
      if (completedRef.current) return;
      const next: SignupDraftLocal = {
        ...latestDraftRef.current,
        ...patch,
        nicheId: defaultNicheId,
        updatedAt: new Date().toISOString(),
        pendingSync: true,
      };
      latestDraftRef.current = next;
      if (hasDraftContent(next)) {
        writeLocalSignupDraft(next);
        if (syncDebounceRef.current !== null) {
          window.clearTimeout(syncDebounceRef.current);
        }
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          setIsOnline(false);
          setSyncState('offline');
        } else {
          setSyncState('saving');
          syncDebounceRef.current = window.setTimeout(() => {
            void syncDraftToServer(latestDraftRef.current, false);
          }, 650);
        }
      } else {
        clearLocalSignupDraft();
        setSyncState('idle');
      }
    },
    [defaultNicheId, syncDraftToServer],
  );

  const handleManualFieldEdit = useCallback(
    (field: DraftFieldKey, value: string) => {
      // If user starts typing while mascot is refilling, yield immediately without losing untouched fields
      if (isRecoveringRef.current && recoveryDraftRef.current) {
        const saved = recoveryDraftRef.current;
        stopTypewriter();
        setRecoveryPhase('done');
        const nextValues: Record<DraftFieldKey, string> = {
          name: field === 'name' ? value : name || saved.name,
          companyName: field === 'companyName' ? value : companyName || saved.companyName,
          phone: field === 'phone' ? value : phone || saved.phone,
          email: field === 'email' ? value : email || saved.email,
        };
        setName(nextValues.name);
        setCompanyName(nextValues.companyName);
        setPhone(nextValues.phone);
        setEmail(nextValues.email);
        recoveryDraftRef.current = null;
        scheduleDraftPersistence({ ...nextValues, showEmailForm: true, mode: 'cadastro' });
        if (formError) setFormError(null);
        return;
      }

      if (field === 'name') setName(value);
      else if (field === 'companyName') setCompanyName(value);
      else if (field === 'phone') setPhone(value);
      else setEmail(value);

      scheduleDraftPersistence({ [field]: value, showEmailForm: true, mode: 'cadastro' });
      if (formError) setFormError(null);
    },
    [companyName, email, formError, name, phone, scheduleDraftPersistence, stopTypewriter],
  );

  const handleClearDraft = useCallback(() => {
    stopTypewriter();
    if (syncDebounceRef.current !== null) {
      window.clearTimeout(syncDebounceRef.current);
      syncDebounceRef.current = null;
    }
    recoveryDraftRef.current = null;
    setRecoveryVisible(false);
    setName('');
    setCompanyName('');
    setPhone('');
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setFormError(null);
    setSyncState('idle');
    latestDraftRef.current = {
      name: '',
      companyName: '',
      phone: '',
      email: '',
      nicheId: defaultNicheId,
      mode: 'cadastro',
      showEmailForm: true,
      updatedAt: '',
      pendingSync: false,
    };
    clearLocalSignupDraft();
  }, [defaultNicheId, stopTypewriter]);

  // Recover saved draft on mount with waving mascot + typewriter refill effect
  useEffect(() => {
    if (initialMode !== 'cadastro') return;

    if (!hydrationDoneRef.current) {
      hydrationDoneRef.current = true;
      const saved = readLocalSignupDraft();
      if (!saved) return;
      latestDraftRef.current = saved;
      recoveryDraftRef.current = saved;
    }

    const saved = recoveryDraftRef.current;
    if (!saved) return;

    let cancelled = false;
    setMode('cadastro');
    setShowEmailForm(true);
    setRecoveryMascot(saved.updatedAt.length % 2 === 0 ? 'green' : 'orange');
    setRecoveryVisible(true);
    setRecoveryPhase('typing');
    isRecoveringRef.current = true;
    setSyncState(
      typeof navigator !== 'undefined' && navigator.onLine === false
        ? 'offline'
        : saved.pendingSync
          ? 'saving'
          : 'synced',
    );

    const allSteps: Array<{ key: DraftFieldKey; target: string }> = [
      { key: 'name', target: saved.name },
      { key: 'companyName', target: saved.companyName },
      { key: 'phone', target: saved.phone },
      { key: 'email', target: saved.email },
    ];
    const sequence = allSteps.filter((step) => step.target.length > 0);

    let fieldIdx = 0;
    let charIdx = 0;

    const stepNext = () => {
      if (cancelled || !isRecoveringRef.current) return;
      if (fieldIdx >= sequence.length) {
        isRecoveringRef.current = false;
        recoveryDraftRef.current = null;
        setActiveTypeField(null);
        setRecoveryPhase('done');
        // Ensure server/CRM also has the recovered progress
        if (saved.pendingSync && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
          void syncDraftToServer(saved, false);
        }
        return;
      }

      const current = sequence[fieldIdx];
      setActiveTypeField(current.key);
      charIdx += 1;
      const slice = current.target.slice(0, charIdx);

      if (current.key === 'name') setName(slice);
      else if (current.key === 'companyName') setCompanyName(slice);
      else if (current.key === 'phone') setPhone(slice);
      else setEmail(slice);

      if (charIdx >= current.target.length) {
        fieldIdx += 1;
        charIdx = 0;
        typewriterTimerRef.current = window.setTimeout(stepNext, TYPEWRITER_FIELD_PAUSE_MS);
      } else {
        typewriterTimerRef.current = window.setTimeout(stepNext, TYPEWRITER_CHAR_MS);
      }
    };

    typewriterTimerRef.current = window.setTimeout(stepNext, 220);

    return () => {
      cancelled = true;
      stopTypewriter();
    };
  }, [initialMode, stopTypewriter, syncDraftToServer]);

  // Listen to online/offline transitions + flush via sendBeacon on exit/refresh
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      if (latestDraftRef.current && hasDraftContent(latestDraftRef.current) && !completedRef.current) {
        void syncDraftToServer(latestDraftRef.current, false);
      }
    };
    const onOffline = () => {
      setIsOnline(false);
      if (hasDraftContent(latestDraftRef.current)) {
        setSyncState('offline');
      }
    };
    const onExitBeacon = () => {
      if (completedRef.current) return;
      const current = latestDraftRef.current;
      if (!hasDraftContent(current)) return;
      if (current.pendingSync) {
        writeLocalSignupDraft({ ...current, pendingSync: true });
      }
      if (typeof navigator.sendBeacon === 'function') {
        try {
          const blob = new Blob([JSON.stringify(buildDraftPayload(current, false))], {
            type: 'application/json',
          });
          navigator.sendBeacon('/api/public/signup-draft', blob);
        } catch {
          // ignore beacon failures
        }
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('pagehide', onExitBeacon);
    window.addEventListener('beforeunload', onExitBeacon);
    return () => {
      if (syncDebounceRef.current !== null) {
        window.clearTimeout(syncDebounceRef.current);
      }
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('pagehide', onExitBeacon);
      window.removeEventListener('beforeunload', onExitBeacon);
    };
  }, [syncDraftToServer]);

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
        const resolvedCompany = companyName.trim() || deriveCompanyNameFromSignup(resolvedName, resolvedEmail);
        const resolvedPhone = phone.trim() || '11999990000';
        await onProvisionTenant({
          companyName: resolvedCompany,
          ownerName: resolvedName,
          ownerEmail: resolvedEmail,
          ownerPhone: resolvedPhone,
          nicheId: defaultNicheId,
          planId: 'trial',
        });
        completedRef.current = true;
        void syncDraftToServer(
          {
            ...latestDraftRef.current,
            name: resolvedName,
            email: resolvedEmail,
            companyName: resolvedCompany,
            phone: phone.trim(),
            nicheId: defaultNicheId,
            mode: 'cadastro',
            pendingSync: false,
          },
          true,
        );
        clearLocalSignupDraft();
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
  }, [
    companyName,
    defaultNicheId,
    googlePendingProvision,
    mode,
    onOpenWorkspace,
    onProvisionTenant,
    phone,
    syncDraftToServer,
    user,
  ]);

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
    stopTypewriter();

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

    const resolvedCompany = companyName.trim() || check.data.companyName;
    const resolvedPhone = phone.trim() || check.data.ownerPhone;

    setSubmitting(true);
    try {
      await onProvisionTenant({
        companyName: resolvedCompany,
        ownerName: check.data.ownerName,
        ownerEmail: check.data.ownerEmail,
        ownerPhone: resolvedPhone,
        nicheId: defaultNicheId,
        planId: 'trial',
      });
      completedRef.current = true;
      void syncDraftToServer(
        {
          ...latestDraftRef.current,
          name: check.data.ownerName,
          email: check.data.ownerEmail,
          companyName: companyName.trim(),
          phone: phone.trim(),
          nicheId: defaultNicheId,
          mode: 'cadastro',
          pendingSync: false,
        },
        true,
      );
      clearLocalSignupDraft();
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
                  {/* Waving Mascot Draft Recovery Banner */}
                  {recoveryVisible && (
                    <div
                      data-testid="cadastro-mascot-recovery"
                      className={`relative flex items-center gap-3 rounded-2xl border p-3 transition-colors ${
                        darkTheme
                          ? 'bg-emerald-950/40 border-emerald-700/60 text-emerald-100'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      }`}
                    >
                      <button
                        type="button"
                        data-testid="cadastro-dismiss-recovery-btn"
                        onClick={() => {
                          stopTypewriter();
                          if (recoveryDraftRef.current) {
                            const saved = recoveryDraftRef.current;
                            setName((prev) => prev || saved.name);
                            setCompanyName((prev) => prev || saved.companyName);
                            setPhone((prev) => prev || saved.phone);
                            setEmail((prev) => prev || saved.email);
                            recoveryDraftRef.current = null;
                          }
                          setRecoveryVisible(false);
                        }}
                        aria-label="Fechar aviso de recuperação"
                        className={`absolute top-2 right-2 p-1 rounded-md cursor-pointer ${
                          darkTheme
                            ? 'text-emerald-300/70 hover:text-emerald-100'
                            : 'text-emerald-700/70 hover:text-emerald-900'
                        }`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      <div className="relative shrink-0 pr-2">
                        {recoveryMascot === 'green' ? (
                          <GreenMascot
                            size={46}
                            status={recoveryPhase === 'typing' ? 'digitando' : 'respondendo'}
                          />
                        ) : (
                          <OrangeMascot
                            size={46}
                            status={recoveryPhase === 'typing' ? 'digitando' : 'respondendo'}
                          />
                        )}
                        <span className="absolute -bottom-0.5 -right-0.5">
                          <WavingHandBadge />
                        </span>
                      </div>
                      <div className="min-w-0 flex-1 pr-4 space-y-0.5">
                        <p className="text-xs font-bold leading-snug">
                          {recoveryMascot === 'green' ? 'Verdinho' : 'Laranjinha'} guardou seu progresso!
                        </p>
                        <p
                          className={`text-[11px] leading-relaxed ${
                            darkTheme ? 'text-emerald-200/85' : 'text-emerald-900/80'
                          }`}
                        >
                          {recoveryPhase === 'typing'
                            ? 'Oi! Que bom te ver de volta — estou preenchendo seus dados novamente...'
                            : 'Prontinho! Seus dados foram restaurados. É só criar sua senha e continuar.'}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Real-time CRM Sync & Offline Status Row */}
                  {(syncState !== 'idle' || hasDraftContent({ name, companyName, phone, email })) && (
                    <div
                      data-testid="cadastro-sync-status"
                      data-sync-state={syncState}
                      className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-[11px] border ${
                        syncState === 'offline' || !isOnline
                          ? darkTheme
                            ? 'bg-amber-950/40 border-amber-800/60 text-amber-200'
                            : 'bg-amber-50 border-amber-200 text-amber-800'
                          : darkTheme
                            ? 'bg-slate-900/60 border-slate-800 text-slate-300'
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        {syncState === 'offline' || !isOnline ? (
                          <>
                            <CloudOff className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">Salvo offline — enviamos ao reconectar</span>
                          </>
                        ) : syncState === 'saving' ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-emerald-500" />
                            <span className="truncate">Salvando progresso...</span>
                          </>
                        ) : syncState === 'synced' ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
                            <span className="truncate">Progresso salvo em tempo real no CRM</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-amber-500" />
                            <span className="truncate">Salvo no navegador (sem perda de dados)</span>
                          </>
                        )}
                      </span>
                      <button
                        type="button"
                        data-testid="cadastro-clear-draft-btn"
                        onClick={handleClearDraft}
                        className="inline-flex items-center gap-1 shrink-0 font-semibold hover:underline cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Limpar
                      </button>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label
                      htmlFor="cadastro-nome"
                      className={`flex items-center justify-between text-xs font-semibold ${
                        darkTheme ? 'text-slate-200' : 'text-slate-700'
                      }`}
                    >
                      <span>Nome</span>
                      {activeTypeField === 'name' && (
                        <span
                          data-testid="cadastro-typewriter-active"
                          className="text-[10px] font-medium text-emerald-500"
                        >
                          preenchendo...
                        </span>
                      )}
                    </label>
                    <input
                      id="cadastro-nome"
                      type="text"
                      required
                      autoComplete="name"
                      value={name}
                      aria-invalid={Boolean(formError && !name.trim())}
                      onChange={(e) => handleManualFieldEdit('name', e.target.value)}
                      placeholder="Como podemos te chamar?"
                      className={`w-full h-11 px-3.5 rounded-xl border text-sm focus:outline-none focus:ring-2 transition-colors ${inputSurface} ${
                        activeTypeField === 'name'
                          ? 'ring-2 ring-emerald-500/45 border-emerald-500'
                          : ''
                      }`}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="cadastro-empresa"
                        className={`flex items-center justify-between text-xs font-semibold ${
                          darkTheme ? 'text-slate-200' : 'text-slate-700'
                        }`}
                      >
                        <span>Empresa</span>
                        {activeTypeField === 'companyName' && (
                          <span className="text-[10px] font-medium text-emerald-500">
                            preenchendo...
                          </span>
                        )}
                      </label>
                      <input
                        id="cadastro-empresa"
                        type="text"
                        autoComplete="organization"
                        value={companyName}
                        onChange={(e) => handleManualFieldEdit('companyName', e.target.value)}
                        placeholder="Nome da empresa"
                        className={`w-full h-11 px-3.5 rounded-xl border text-sm focus:outline-none focus:ring-2 transition-colors ${inputSurface} ${
                          activeTypeField === 'companyName'
                            ? 'ring-2 ring-emerald-500/45 border-emerald-500'
                            : ''
                        }`}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="cadastro-telefone"
                        className={`flex items-center justify-between text-xs font-semibold ${
                          darkTheme ? 'text-slate-200' : 'text-slate-700'
                        }`}
                      >
                        <span>WhatsApp</span>
                        {activeTypeField === 'phone' && (
                          <span className="text-[10px] font-medium text-emerald-500">
                            preenchendo...
                          </span>
                        )}
                      </label>
                      <input
                        id="cadastro-telefone"
                        type="tel"
                        autoComplete="tel"
                        value={phone}
                        onChange={(e) => handleManualFieldEdit('phone', e.target.value)}
                        placeholder="(11) 99999-9999"
                        className={`w-full h-11 px-3.5 rounded-xl border text-sm focus:outline-none focus:ring-2 transition-colors ${inputSurface} ${
                          activeTypeField === 'phone'
                            ? 'ring-2 ring-emerald-500/45 border-emerald-500'
                            : ''
                        }`}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="cadastro-email"
                      className={`flex items-center justify-between text-xs font-semibold ${
                        darkTheme ? 'text-slate-200' : 'text-slate-700'
                      }`}
                    >
                      <span>Email</span>
                      {activeTypeField === 'email' && (
                        <span className="text-[10px] font-medium text-emerald-500">
                          preenchendo...
                        </span>
                      )}
                    </label>
                    <input
                      id="cadastro-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      aria-invalid={Boolean(formError && !email.includes('@'))}
                      onChange={(e) => handleManualFieldEdit('email', e.target.value)}
                      placeholder="seu@email.com"
                      className={`w-full h-11 px-3.5 rounded-xl border text-sm focus:outline-none focus:ring-2 transition-colors ${inputSurface} ${
                        activeTypeField === 'email'
                          ? 'ring-2 ring-emerald-500/45 border-emerald-500'
                          : ''
                      }`}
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
                  <div className="flex justify-end">
                    <button
                      type="button"
                      data-testid="login-forgot-password-btn"
                      disabled={sendingReset}
                      onClick={async () => {
                        setFormError(null);
                        setResetNotice(null);
                        const trimmed = loginEmail.trim();
                        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
                          setFormError('Digite seu e-mail acima para receber o link de redefinição.');
                          return;
                        }
                        setSendingReset(true);
                        try {
                          await sendPasswordResetEmail(auth, trimmed);
                          setResetNotice(
                            `Se existir uma conta com senha para ${trimmed}, enviamos o link de redefinição para sua caixa de entrada.`,
                          );
                        } catch (err) {
                          const code =
                            typeof err === 'object' && err && 'code' in err
                              ? String((err as { code: unknown }).code)
                              : '';
                          if (code === 'auth/operation-not-allowed') {
                            setFormError(
                              'Redefinição por e-mail ainda não ativada no Firebase. Solicite ao administrador um link seguro de redefinição.',
                            );
                          } else {
                            setResetNotice(
                              `Se existir uma conta com senha para ${trimmed}, enviamos o link de redefinição. Caso use login Google, clique em "Continuar com o Google".`,
                            );
                          }
                        } finally {
                          setSendingReset(false);
                        }
                      }}
                      className={`text-[11px] font-semibold hover:underline cursor-pointer disabled:opacity-60 ${
                        darkTheme ? 'text-[#2be09b]' : 'text-emerald-700'
                      }`}
                    >
                      {sendingReset ? 'Enviando link...' : 'Esqueci minha senha'}
                    </button>
                  </div>
                </div>

                {resetNotice && (
                  <p
                    role="status"
                    className={`text-xs rounded-xl px-3.5 py-2.5 border ${
                      darkTheme
                        ? 'bg-emerald-950/40 border-emerald-800/70 text-emerald-200'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    }`}
                  >
                    {resetNotice}
                  </p>
                )}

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
