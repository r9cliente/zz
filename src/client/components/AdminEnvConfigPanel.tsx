import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  buildEnvAuditCsv,
  buildSanitizedEnvTemplate,
  isBlockedEnvKey,
  isSensitiveEnvKey,
  isValidEnvVarKey,
  type EnvQuickFilter,
  type EnvVarCategoryId,
  type EnvVarPublicItem,
} from '../../shared/envConfig';
import {
  evaluateQuickApplySafety,
  generateSecureEnvSecret,
  getEnvVarQuickConfigMeta,
} from '../../shared/envVarQuickOptions';
import { evaluateLicenseTunnelSubdomainField } from '../../shared/licenseTunnel';
import {
  deleteAdminEnvVarApi,
  fetchAdminEnvVarsApi,
  generateAdminTrialEd25519KeyApi,
  updateAdminEnvVarsApi,
  type AdminEnvSnapshotResponse,
} from '../api';
import { EnvVarQuickConfigModal } from './EnvVarQuickConfigModal';

interface AdminEnvConfigPanelProps {
  onEnvChanged?: () => Promise<void> | void;
  currentAdminEmail?: string;
}

const SOURCE_LABELS: Record<EnvVarPublicItem['source'], { label: string; style: string }> = {
  env_file: {
    label: 'Arquivo .env',
    style:
      'text-emerald-800 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/60 dark:border-emerald-800',
  },
  process_env: {
    label: 'Ambiente',
    style:
      'text-sky-800 bg-sky-50 border-sky-200 dark:text-sky-300 dark:bg-sky-950/60 dark:border-sky-800',
  },
  default: {
    label: 'Padrão',
    style:
      'text-slate-600 bg-slate-100 border-slate-200 dark:text-slate-300 dark:bg-slate-800 dark:border-slate-700',
  },
  unset: {
    label: 'Não definida',
    style:
      'text-amber-800 bg-amber-50 border-amber-200 dark:text-amber-300 dark:bg-amber-950/60 dark:border-amber-800',
  },
};

function formatDateTimeBR(iso: string | null): string {
  if (!iso) return 'Ainda não salvo em disco';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '—';
  return new Date(ms).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

async function safeCopyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function AdminEnvConfigPanel({ onEnvChanged, currentAdminEmail }: AdminEnvConfigPanelProps) {
  const [snapshot, setSnapshot] = useState<AdminEnvSnapshotResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [quickSavingKey, setQuickSavingKey] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [pendingDeleteItem, setPendingDeleteItem] = useState<EnvVarPublicItem | null>(null);
  const [activeModalItem, setActiveModalItem] = useState<EnvVarPublicItem | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<'all' | EnvVarCategoryId>('all');
  const [quickFilter, setQuickFilter] = useState<EnvQuickFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Draft values for edited fields (only keys present here are considered dirty)
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [revealedDraftKeys, setRevealedDraftKeys] = useState<Record<string, boolean>>({});

  // Add custom variable form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newKey, setNewKey] = useState('');
  const [newValue, setNewValue] = useState('');
  const [showNewValue, setShowNewValue] = useState(false);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [restartNoticeKeys, setRestartNoticeKeys] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedTemplate, setCopiedTemplate] = useState(false);

  const loadSnapshot = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchAdminEnvVarsApi();
      setSnapshot(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar as variáveis do arquivo .env.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSnapshot();
  }, []);

  const items = useMemo(() => snapshot?.items ?? [], [snapshot]);

  const dirtyKeys = useMemo(() => {
    const keys: string[] = [];
    for (const [key, draftVal] of Object.entries(draftValues)) {
      const item = items.find((i) => i.key === key);
      if (!item) continue;
      if (item.isSecret) {
        if (draftVal.trim().length > 0) keys.push(key);
      } else if (draftVal !== item.value) {
        keys.push(key);
      }
    }
    return keys;
  }, [draftValues, items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (quickFilter === 'configured' && !item.configured) return false;
      if (quickFilter === 'unset' && item.configured) return false;
      if (quickFilter === 'secrets' && !item.isSecret) return false;
      if (quickFilter === 'restart' && !item.requiresRestart) return false;
      if (quickFilter === 'dirty' && !dirtyKeys.includes(item.key)) return false;
      if (!q) return true;
      return (
        item.key.toLowerCase().includes(q) ||
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [items, selectedCategory, quickFilter, searchQuery, dirtyKeys]);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = { all: items.length };
    for (const item of items) {
      map[item.category] = (map[item.category] ?? 0) + 1;
    }
    return map;
  }, [items]);

  const quickCounts = useMemo(
    () => ({
      all: items.length,
      configured: items.filter((i) => i.configured).length,
      unset: items.filter((i) => !i.configured).length,
      secrets: items.filter((i) => i.isSecret).length,
      restart: items.filter((i) => i.requiresRestart).length,
      dirty: dirtyKeys.length,
    }),
    [items, dirtyKeys],
  );

  const hasActiveFilters =
    selectedCategory !== 'all' || quickFilter !== 'all' || searchQuery.trim().length > 0;

  const getFieldValue = (item: EnvVarPublicItem): string => {
    if (Object.prototype.hasOwnProperty.call(draftValues, item.key)) {
      return draftValues[item.key];
    }
    return item.isSecret ? '' : item.value;
  };

  const setFieldValue = (key: string, nextValue: string) => {
    setDraftValues((prev) => ({ ...prev, [key]: nextValue }));
  };

  const handleClearFilters = () => {
    setSelectedCategory('all');
    setQuickFilter('all');
    setSearchQuery('');
  };

  const handleDiscardAll = () => {
    setDraftValues({});
    setErrorMsg(null);
    setFeedback(null);
  };

  const handleSaveAll = async () => {
    if (dirtyKeys.length === 0 || saving) return;

    if (dirtyKeys.includes('LICENSE_TUNNEL_SUBDOMAIN')) {
      const subEval = evaluateLicenseTunnelSubdomainField(
        draftValues.LICENSE_TUNNEL_SUBDOMAIN ?? '',
        { enabled: false, tunnelAuthMode: 'token' },
      );
      if (subEval.state === 'invalid') {
        setErrorMsg(
          subEval.message ??
            'Corrija o formato de LICENSE_TUNNEL_SUBDOMAIN antes de salvar as variáveis.',
        );
        return;
      }
    }

    setSaving(true);
    setErrorMsg(null);
    setFeedback(null);
    setRestartNoticeKeys([]);

    const updates: Record<string, string> = {};
    for (const key of dirtyKeys) {
      if (key === 'LICENSE_TUNNEL_SUBDOMAIN') {
        const subEval = evaluateLicenseTunnelSubdomainField(draftValues[key] ?? '', {
          enabled: false,
          tunnelAuthMode: 'token',
        });
        updates[key] = subEval.normalizedHostname || (draftValues[key] ?? '').trim();
      } else {
        updates[key] = draftValues[key] ?? '';
      }
    }

    try {
      const res = await updateAdminEnvVarsApi({ updates });
      setSnapshot({
        envFileExists: res.envFileExists,
        envFileUpdatedAt: res.envFileUpdatedAt,
        categories: res.categories,
        items: res.items,
        summary: res.summary,
      });
      setDraftValues({});
      if (quickFilter === 'dirty') setQuickFilter('all');
      setRestartNoticeKeys(res.requiresRestartKeys);
      setFeedback(
        `${res.appliedKeys.length} variável(is) salva(s) no .env e aplicada(s) em tempo real no servidor.`,
      );
      if (onEnvChanged) {
        await onEnvChanged();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar variáveis no .env.');
    } finally {
      setSaving(false);
    }
  };

  // Productivity shortcut: Ctrl/Cmd+S saves pending .env edits
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && dirtyKeys.length > 0) {
        e.preventDefault();
        void handleSaveAll();
      }
      if (e.key === 'Escape' && pendingDeleteItem && !activeModalItem) {
        setPendingDeleteItem(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const quickConfigContext = useMemo(
    () => ({
      currentOrigin: typeof window !== 'undefined' ? window.location.origin : undefined,
      currentAdminEmail,
    }),
    [currentAdminEmail],
  );

  const handleQuickApplySingle = async (item: EnvVarPublicItem, value: string) => {
    if (saving || quickSavingKey) return;
    setQuickSavingKey(item.key);
    setErrorMsg(null);
    setFeedback(null);
    setRestartNoticeKeys([]);
    try {
      const res = await updateAdminEnvVarsApi({ updates: { [item.key]: value } });
      setSnapshot({
        envFileExists: res.envFileExists,
        envFileUpdatedAt: res.envFileUpdatedAt,
        categories: res.categories,
        items: res.items,
        summary: res.summary,
      });
      setDraftValues((prev) => {
        const next = { ...prev };
        delete next[item.key];
        return next;
      });
      if (quickFilter === 'dirty') setQuickFilter('all');
      setRestartNoticeKeys(res.requiresRestartKeys);
      setActiveModalItem(null);
      setFeedback(
        `Variável ${item.key} configurada e aplicada no .env com um clique.`,
      );
      if (onEnvChanged) {
        await onEnvChanged();
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : `Erro ao aplicar ${item.key} no .env.`,
      );
    } finally {
      setQuickSavingKey(null);
    }
  };

  const handleGenerateEd25519Server = async (item: EnvVarPublicItem) => {
    setQuickSavingKey(item.key);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await generateAdminTrialEd25519KeyApi();
      setSnapshot({
        envFileExists: res.envFileExists,
        envFileUpdatedAt: res.envFileUpdatedAt,
        categories: res.categories,
        items: res.items,
        summary: res.summary,
      });
      setDraftValues((prev) => {
        const next = { ...prev };
        delete next[item.key];
        return next;
      });
      setRestartNoticeKeys(res.requiresRestartKeys);
      setActiveModalItem(null);
      setFeedback(
        res.requiresRestartKeys.length > 0
          ? `Chave Ed25519 permanente gerada no servidor e salva em ${item.key} (impressão digital: ${res.publicKeyFingerprint}). Reinicie o servidor para ativar.`
          : `Chave Ed25519 permanente gerada no servidor, salva em ${item.key} e ativada imediatamente (impressão digital: ${res.publicKeyFingerprint}).`,
      );
      if (onEnvChanged) {
        await onEnvChanged();
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao gerar chave Ed25519 no servidor.',
      );
    } finally {
      setQuickSavingKey(null);
    }
  };

  const handleRowOneClick = async (item: EnvVarPublicItem) => {
    const meta = getEnvVarQuickConfigMeta(item, quickConfigContext);
    const action = meta.rowOneClick;
    if (!action || action.kind === 'open_modal') {
      setActiveModalItem(item);
      return;
    }

    if (action.kind === 'generate_secret' && meta.generator) {
      if (meta.generator.kind === 'ed25519_pem') {
        await handleGenerateEd25519Server(item);
        return;
      }
      try {
        const secret = generateSecureEnvSecret(meta.generator.kind);
        const safety = evaluateQuickApplySafety(item, secret);
        if (!safety.allowed || safety.requiresConfirm) {
          setActiveModalItem(item);
          return;
        }
        await handleQuickApplySingle(item, safety.normalizedValue);
      } catch {
        setActiveModalItem(item);
      }
      return;
    }

    if (action.kind === 'apply_value' && action.value !== undefined) {
      const safety = evaluateQuickApplySafety(item, action.value);
      if (!safety.allowed || safety.requiresConfirm) {
        setActiveModalItem(item);
        return;
      }
      await handleQuickApplySingle(item, safety.normalizedValue);
    }
  };

  const handleConfirmClearVar = async (item: EnvVarPublicItem) => {
    setDeletingKey(item.key);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await deleteAdminEnvVarApi(item.key);
      setSnapshot({
        envFileExists: res.envFileExists,
        envFileUpdatedAt: res.envFileUpdatedAt,
        categories: res.categories,
        items: res.items,
        summary: res.summary,
      });
      setDraftValues((prev) => {
        const next = { ...prev };
        delete next[item.key];
        return next;
      });
      setPendingDeleteItem(null);
      setActiveModalItem(null);
      setFeedback(
        item.isCustom
          ? `Variável customizada ${item.key} removida do .env.`
          : `Valor de ${item.key} limpo do .env e do ambiente ativo.`,
      );
      if (onEnvChanged) {
        await onEnvChanged();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : `Erro ao limpar ${item.key}.`);
    } finally {
      setDeletingKey(null);
    }
  };

  const handleAddCustomVar = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);

    const normalizedKey = newKey.trim().toUpperCase();
    if (!isValidEnvVarKey(normalizedKey)) {
      setErrorMsg(
        'Nome inválido. Use apenas LETRAS MAIÚSCULAS, números e underscore (ex: SMTP_HOST).',
      );
      return;
    }
    if (isBlockedEnvKey(normalizedKey)) {
      setErrorMsg(`A variável de sistema "${normalizedKey}" é protegida e não pode ser editada.`);
      return;
    }

    setSaving(true);
    try {
      const res = await updateAdminEnvVarsApi({
        updates: { [normalizedKey]: newValue },
      });
      setSnapshot({
        envFileExists: res.envFileExists,
        envFileUpdatedAt: res.envFileUpdatedAt,
        categories: res.categories,
        items: res.items,
        summary: res.summary,
      });
      setNewKey('');
      setNewValue('');
      setShowNewValue(false);
      setShowAddForm(false);
      setFeedback(`Variável ${normalizedKey} salva no .env e carregada no servidor.`);
      if (onEnvChanged) {
        await onEnvChanged();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao adicionar variável customizada.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopySanitizedTemplate = async () => {
    if (!snapshot) return;
    const text = buildSanitizedEnvTemplate(filteredItems.length > 0 ? filteredItems : snapshot.items);
    const ok = await safeCopyToClipboard(text);
    if (ok) {
      setCopiedTemplate(true);
      setFeedback('Template sanitizado copiado com todos os segredos mascarados.');
      setTimeout(() => setCopiedTemplate(false), 1800);
    } else {
      setErrorMsg('Não foi possível copiar automaticamente. Use a exportação CSV segura.');
    }
  };

  const handleExportSafeCsv = () => {
    if (!snapshot || filteredItems.length === 0) return;
    const csv = buildEnvAuditCsv(filteredItems);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `auditoria-env-mascarado-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setFeedback(`${filteredItems.length} variável(is) exportada(s) em CSV seguro (segredos mascarados).`);
  };

  const handleCopyGitHubBuildVars = async () => {
    if (!snapshot) return;
    const findVal = (key: string) => snapshot.items.find((i) => i.key === key)?.value?.trim() || '';
    const licenseUrl =
      findVal('LICENSE_SERVER_URL') ||
      findVal('SUPER_ADMIN_URL') ||
      findVal('APP_URL') ||
      (typeof window !== 'undefined' ? window.location.origin : '');
    const extUrl = findVal('EXTENSION_BASE_URL') || licenseUrl;
    const lines = [
      '# Variáveis públicas (não secretas) para GitHub Actions → Settings → Variables → Actions',
      `LICENSE_SERVER_URL=${licenseUrl}`,
      `EXTENSION_BASE_URL=${extUrl}`,
    ];
    const ok = await safeCopyToClipboard(`${lines.join('\n')}\n`);
    if (ok) {
      setFeedback('Variáveis públicas de build (.exe / extensão) copiadas para colar no GitHub Actions (sem expor segredos).');
    } else {
      setErrorMsg('Não foi possível copiar automaticamente as variáveis de build.');
    }
  };

  return (
    <div className="space-y-5" data-testid="admin-env-config-panel">
      {/* Header */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl px-5 py-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#009966] dark:text-emerald-400">
              <FileCode2 className="w-3.5 h-3.5" />
              Configuração Exclusiva Super Admin
            </span>
            <span className="text-[11px] text-slate-400 dark:text-slate-600">·</span>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              .env: {formatDateTimeBR(snapshot?.envFileUpdatedAt ?? null)}
            </span>
          </div>
          <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-950 dark:text-slate-50">
            Variáveis de Ambiente do Servidor (.env)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl">
            Configure cada variável com um clique ou abra o pop-up de opções prontas (presets, gerador seguro e links oficiais).
            Segredos são gravados apenas no servidor (permissão 0600) e nunca exibidos em texto puro.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadSnapshot()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Recarregar
          </button>

          <button
            type="button"
            onClick={handleExportSafeCsv}
            disabled={!snapshot || filteredItems.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar CSV
          </button>

          <button
            type="button"
            onClick={() => void handleCopySanitizedTemplate()}
            disabled={!snapshot}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            {copiedTemplate ? (
              <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copiedTemplate ? 'Template copiado' : 'Copiar .env mascarado'}
          </button>

          <button
            type="button"
            onClick={() => void handleCopyGitHubBuildVars()}
            disabled={!snapshot}
            data-testid="copy-github-build-vars"
            title="Copia apenas variáveis públicas de build (sem segredos) para o GitHub Actions"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            <Zap className="w-3.5 h-3.5" />
            Vars GitHub Actions
          </button>

          <button
            type="button"
            data-testid="open-add-env-var"
            onClick={() => {
              setShowAddForm((v) => !v);
              setErrorMsg(null);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#009966] hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Nova variável
          </button>
        </div>
      </section>

      {/* Clickable Summary KPI strip */}
      {snapshot && (
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setQuickFilter('all');
            }}
            className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 hover:border-emerald-400 dark:hover:border-emerald-600 rounded-xl px-4 py-3 transition-colors cursor-pointer"
          >
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Variáveis gerenciadas</p>
            <p className="text-lg font-extrabold text-slate-900 dark:text-slate-50 font-mono tabular-nums mt-0.5">
              {snapshot.summary.total}
            </p>
          </button>
          <button
            type="button"
            onClick={() => setQuickFilter((v) => (v === 'configured' ? 'all' : 'configured'))}
            className={`text-left bg-white dark:bg-slate-900 border rounded-xl px-4 py-3 transition-colors cursor-pointer ${
              quickFilter === 'configured'
                ? 'border-emerald-500 ring-1 ring-emerald-500/30'
                : 'border-slate-200 dark:border-slate-700/80 hover:border-emerald-400 dark:hover:border-emerald-600'
            }`}
          >
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Configuradas no servidor</p>
            <p className="text-lg font-extrabold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums mt-0.5">
              {snapshot.summary.configured} / {snapshot.summary.total}
            </p>
          </button>
          <button
            type="button"
            onClick={() => setQuickFilter((v) => (v === 'secrets' ? 'all' : 'secrets'))}
            className={`text-left bg-white dark:bg-slate-900 border rounded-xl px-4 py-3 transition-colors cursor-pointer ${
              quickFilter === 'secrets'
                ? 'border-emerald-500 ring-1 ring-emerald-500/30'
                : 'border-slate-200 dark:border-slate-700/80 hover:border-emerald-400 dark:hover:border-emerald-600'
            }`}
          >
            <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Lock className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
              Segredos protegidos
            </p>
            <p className="text-lg font-extrabold text-slate-900 dark:text-slate-50 font-mono tabular-nums mt-0.5">
              {snapshot.summary.secretsConfigured}
            </p>
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory(snapshot.summary.customCount > 0 ? 'custom' : 'all');
              setQuickFilter('all');
            }}
            className={`text-left bg-white dark:bg-slate-900 border rounded-xl px-4 py-3 transition-colors cursor-pointer ${
              selectedCategory === 'custom'
                ? 'border-emerald-500 ring-1 ring-emerald-500/30'
                : 'border-slate-200 dark:border-slate-700/80 hover:border-emerald-400 dark:hover:border-emerald-600'
            }`}
          >
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Customizadas (.env)</p>
            <p className="text-lg font-extrabold text-slate-900 dark:text-slate-50 font-mono tabular-nums mt-0.5">
              {snapshot.summary.customCount}
            </p>
          </button>
        </section>
      )}

      {/* Explicit Confirmation Banner Before Clearing/Deleting an Env Variable */}
      {pendingDeleteItem && (
        <div
          role="alertdialog"
          aria-label={`Confirmar remoção de ${pendingDeleteItem.key}`}
          className="px-4 py-3.5 rounded-2xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-xs text-red-900 dark:text-red-200">
            <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                {pendingDeleteItem.isCustom
                  ? `Remover variável customizada ${pendingDeleteItem.key}?`
                  : `Limpar valor de ${pendingDeleteItem.key} no .env?`}
              </p>
              <p className="mt-0.5 text-red-800 dark:text-red-300">
                {pendingDeleteItem.isSecret
                  ? 'Este é um segredo sensível. Serviços que dependem desta chave poderão parar imediatamente.'
                  : 'O valor será removido do arquivo .env e do ambiente ativo do servidor.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={deletingKey === pendingDeleteItem.key}
              onClick={() => setPendingDeleteItem(null)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={deletingKey === pendingDeleteItem.key}
              onClick={() => void handleConfirmClearVar(pendingDeleteItem)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer disabled:opacity-60"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {deletingKey === pendingDeleteItem.key
                ? 'Removendo...'
                : pendingDeleteItem.isCustom
                  ? 'Confirmar remoção'
                  : 'Confirmar limpeza'}
            </button>
          </div>
        </div>
      )}

      {/* Feedback / Warning / Error banners */}
      {feedback && (
        <div
          role="status"
          className="px-4 py-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-xl flex items-center justify-between gap-2"
        >
          <span className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            {feedback}
          </span>
          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() => setFeedback(null)}
            className="text-emerald-700 dark:text-emerald-400 hover:text-emerald-900 dark:hover:text-emerald-200 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {restartNoticeKeys.length > 0 && (
        <div
          role="status"
          className="px-4 py-2.5 text-xs font-medium text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-xl flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <span>
            As variáveis <span className="font-mono font-bold">{restartNoticeKeys.join(', ')}</span>{' '}
            foram gravadas no <span className="font-mono">.env</span>, mas exigem reinício do servidor Node.js para entrar plenamente em vigor.
          </span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="px-4 py-2.5 text-xs font-medium text-red-800 dark:text-red-200 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-xl flex items-center justify-between gap-2"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            aria-label="Fechar erro"
            onClick={() => setErrorMsg(null)}
            className="text-red-700 dark:text-red-400 hover:text-red-900 dark:hover:text-red-200 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Inline Add Custom Variable Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddCustomVar}
          className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 rounded-2xl p-4 space-y-3 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              Adicionar variável personalizada ao .env
            </h3>
            <button
              type="button"
              aria-label="Fechar formulário de nova variável"
              onClick={() => setShowAddForm(false)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4 space-y-1">
              <label
                htmlFor="env-new-key"
                className="block text-[11px] font-medium text-slate-700 dark:text-slate-300"
              >
                Nome da variável (MAIÚSCULAS)
              </label>
              <input
                id="env-new-key"
                type="text"
                required
                value={newKey}
                onChange={(e) => setNewKey(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))}
                placeholder="Ex: SMTP_API_KEY"
                className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="sm:col-span-6 space-y-1">
              <label
                htmlFor="env-new-val"
                className="block text-[11px] font-medium text-slate-700 dark:text-slate-300"
              >
                Valor
                {newKey && isSensitiveEnvKey(newKey) && (
                  <span className="ml-1.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                    (detectado como segredo — ficará mascarado)
                  </span>
                )}
              </label>
              <div className="relative">
                <input
                  id="env-new-val"
                  type={newKey && isSensitiveEnvKey(newKey) && !showNewValue ? 'password' : 'text'}
                  autoComplete="off"
                  value={newValue}
                  onChange={(e) => setNewValue(e.target.value)}
                  placeholder="Informe o valor da variável"
                  className="w-full pl-3 pr-9 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                {newKey && isSensitiveEnvKey(newKey) && (
                  <button
                    type="button"
                    aria-label={showNewValue ? 'Ocultar valor' : 'Mostrar valor'}
                    onClick={() => setShowNewValue((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showNewValue ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                )}
              </div>
            </div>

            <div className="sm:col-span-2 flex items-end">
              <button
                type="submit"
                disabled={saving || !newKey.trim()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#009966] hover:bg-emerald-800 rounded-lg disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Salvar
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Main Filter + Variables List Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl overflow-hidden shadow-xs">
        {/* Category Tabs, Quick Filters & Search */}
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-950/40 space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              Todas ({categoryCounts.all ?? 0})
            </button>
            {(snapshot?.categories ?? []).map((cat) => {
              const count = categoryCounts[cat.id] ?? 0;
              if (cat.id === 'custom' && count === 0) return null;
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#009966] text-white'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  {cat.label} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `Tudo (${quickCounts.all})` },
                  { id: 'configured', label: `Configuradas (${quickCounts.configured})` },
                  { id: 'unset', label: `Não definidas (${quickCounts.unset})` },
                  { id: 'secrets', label: `Segredos (${quickCounts.secrets})` },
                  { id: 'restart', label: `Exigem reinício (${quickCounts.restart})` },
                  ...(quickCounts.dirty > 0
                    ? [{ id: 'dirty' as const, label: `Alteradas (${quickCounts.dirty})` }]
                    : []),
                ] as const
              ).map((chip) => {
                const active = quickFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setQuickFilter(chip.id)}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-700 text-white'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-72">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  aria-label="Buscar variável do .env"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar chave (ex: GEMINI, CODESIGN)..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline whitespace-nowrap cursor-pointer"
                >
                  Limpar filtros
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Variable Rows */}
        {loading && !snapshot ? (
          <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
            Carregando variáveis do servidor...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-10 text-center space-y-2 text-xs text-slate-500 dark:text-slate-400">
            <p>Nenhuma variável encontrada para os filtros selecionados.</p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
              >
                Limpar filtros e exibir todas
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredItems.map((item) => {
              const fieldVal = getFieldValue(item);
              const isDirty = dirtyKeys.includes(item.key);
              const isRevealed = Boolean(revealedDraftKeys[item.key]);
              const isDeleting = deletingKey === item.key;
              const isQuickSaving = quickSavingKey === item.key;
              const sourceMeta = SOURCE_LABELS[item.source];
              const quickMeta = getEnvVarQuickConfigMeta(item, quickConfigContext);
              const rowOneClick = quickMeta.rowOneClick;
              const showSeparateOneClick = rowOneClick && rowOneClick.kind !== 'open_modal';

              return (
                <li
                  key={item.key}
                  className={`px-5 py-4 transition-colors ${
                    isDirty
                      ? 'bg-emerald-50/35 dark:bg-emerald-950/25'
                      : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4 items-start">
                    {/* Left metadata */}
                    <div className="lg:col-span-5 space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <label
                          htmlFor={`env-input-${item.key}`}
                          className="text-xs font-bold text-slate-900 dark:text-slate-100"
                        >
                          {item.label}
                        </label>
                        {item.isSecret && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-slate-900 dark:bg-slate-700 text-white">
                            <Lock className="w-2.5 h-2.5" />
                            Segredo
                          </span>
                        )}
                        {item.requiresRestart && (
                          <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300">
                            Reinício
                          </span>
                        )}
                        {isDirty && (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300">
                            Alterado
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <code className="text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                          {item.key}
                        </code>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${sourceMeta.style}`}
                        >
                          {sourceMeta.label}
                        </span>
                        {item.isSecret && item.configured && item.maskedValue && (
                          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            Atual: {item.maskedValue}
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        {item.description}
                      </p>
                    </div>

                    {/* Right input & actions */}
                    <div className="lg:col-span-7 flex items-start gap-2">
                      <div className="flex-1 min-w-0">
                        {item.inputType === 'select' && item.options ? (
                          <select
                            id={`env-input-${item.key}`}
                            value={fieldVal}
                            onChange={(e) => setFieldValue(item.key, e.target.value)}
                            className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                          >
                            {item.options.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        ) : item.inputType === 'boolean' ? (
                          <div
                            id={`env-input-${item.key}`}
                            className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg gap-1"
                          >
                            {(['true', 'false'] as const).map((boolOpt) => {
                              const selected =
                                (fieldVal || item.defaultValue || 'false').toLowerCase() === boolOpt;
                              return (
                                <button
                                  key={boolOpt}
                                  type="button"
                                  aria-pressed={selected}
                                  onClick={() => setFieldValue(item.key, boolOpt)}
                                  className={`px-3 py-1 text-xs font-mono font-semibold rounded-md transition-colors cursor-pointer ${
                                    selected
                                      ? boolOpt === 'true'
                                        ? 'bg-emerald-700 text-white'
                                        : 'bg-slate-800 dark:bg-slate-600 text-white'
                                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                                  }`}
                                >
                                  {boolOpt}
                                </button>
                              );
                            })}
                          </div>
                        ) : item.inputType === 'textarea' ? (
                          <textarea
                            id={`env-input-${item.key}`}
                            rows={2}
                            value={fieldVal}
                            onChange={(e) => setFieldValue(item.key, e.target.value)}
                            placeholder={item.placeholder}
                            className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                          />
                        ) : item.isSecret ? (
                          <div className="relative">
                            <input
                              id={`env-input-${item.key}`}
                              type={isRevealed ? 'text' : 'password'}
                              autoComplete="off"
                              value={fieldVal}
                              onChange={(e) => setFieldValue(item.key, e.target.value)}
                              placeholder={
                                item.configured
                                  ? `Manter atual (${item.maskedValue}) ou digite novo valor`
                                  : item.placeholder
                              }
                              className="w-full pl-3 pr-9 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                            />
                            <button
                              type="button"
                              aria-label={
                                isRevealed
                                  ? `Ocultar valor digitado para ${item.key}`
                                  : `Mostrar valor digitado para ${item.key}`
                              }
                              onClick={() =>
                                setRevealedDraftKeys((prev) => ({
                                  ...prev,
                                  [item.key]: !prev[item.key],
                                }))
                              }
                              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                            >
                              {isRevealed ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        ) : item.key === 'LICENSE_TUNNEL_SUBDOMAIN' ? (
                          (() => {
                            const subEval = evaluateLicenseTunnelSubdomainField(fieldVal, {
                              enabled: false,
                              tunnelAuthMode: 'token',
                            });
                            const isInvalid = subEval.state === 'invalid';
                            const isWarning = subEval.state === 'warning';
                            const isValid = subEval.state === 'valid';
                            return (
                              <div className="space-y-1.5">
                                <input
                                  id={`env-input-${item.key}`}
                                  type="text"
                                  autoComplete="off"
                                  spellCheck={false}
                                  value={fieldVal}
                                  onChange={(e) => setFieldValue(item.key, e.target.value)}
                                  placeholder={item.placeholder}
                                  aria-invalid={isInvalid}
                                  aria-describedby="env-license-tunnel-subdomain-feedback"
                                  className={`w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 transition-colors ${
                                    isInvalid
                                      ? 'border-red-400 bg-red-50/40 dark:bg-red-950/30 focus:ring-red-500'
                                      : isWarning
                                        ? 'border-amber-400 bg-amber-50/30 dark:bg-amber-950/30 focus:ring-amber-500'
                                        : isValid
                                          ? 'border-emerald-400 focus:ring-emerald-600'
                                          : 'border-slate-300 dark:border-slate-700 focus:ring-emerald-600'
                                  }`}
                                />
                                <div id="env-license-tunnel-subdomain-feedback" aria-live="polite">
                                  {isInvalid && subEval.message && (
                                    <div
                                      role="alert"
                                      className="rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-2.5 py-1.5 space-y-1"
                                    >
                                      <p className="text-[11px] font-medium text-red-800 dark:text-red-200">
                                        {subEval.message}
                                      </p>
                                      {subEval.suggestedFix && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setFieldValue(item.key, subEval.suggestedFix || '')
                                          }
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-white dark:bg-slate-900 text-red-800 dark:text-red-300 border border-red-300 dark:border-red-700 hover:bg-red-100/70 dark:hover:bg-red-950 cursor-pointer"
                                        >
                                          Corrigir para{' '}
                                          <code className="font-mono">{subEval.suggestedFix}</code>
                                        </button>
                                      )}
                                    </div>
                                  )}
                                  {isWarning && subEval.message && (
                                    <div
                                      role="status"
                                      className="rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-2.5 py-1.5 space-y-1"
                                    >
                                      <p className="text-[11px] font-medium text-amber-900 dark:text-amber-200">
                                        {subEval.message}
                                      </p>
                                      {subEval.suggestedFix && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setFieldValue(item.key, subEval.suggestedFix || '')
                                          }
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-white dark:bg-slate-900 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-700 hover:bg-amber-100/70 dark:hover:bg-amber-950 cursor-pointer"
                                        >
                                          Usar{' '}
                                          <code className="font-mono">{subEval.suggestedFix}</code>
                                        </button>
                                      )}
                                    </div>
                                  )}
                                  {isValid && subEval.message && (
                                    <p
                                      role="status"
                                      className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400"
                                    >
                                      {subEval.message}
                                    </p>
                                  )}
                                </div>
                              </div>
                            );
                          })()
                        ) : (
                          <input
                            id={`env-input-${item.key}`}
                            type={item.inputType === 'number' ? 'number' : 'text'}
                            value={fieldVal}
                            onChange={(e) => setFieldValue(item.key, e.target.value)}
                            placeholder={item.placeholder}
                            className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                          />
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {showSeparateOneClick && (
                          <button
                            type="button"
                            data-testid={`env-oneclick-${item.key}`}
                            disabled={isQuickSaving || saving || isDeleting}
                            title={rowOneClick.title}
                            onClick={() => void handleRowOneClick(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-2 text-[11px] font-semibold text-white bg-[#009966] hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            <Zap className="w-3 h-3" />
                            {isQuickSaving ? 'Aplicando...' : rowOneClick.label}
                          </button>
                        )}
                        <button
                          type="button"
                          data-testid={`env-open-modal-${item.key}`}
                          disabled={isQuickSaving || saving || isDeleting}
                          title={`Abrir pop-up com opções para ${item.key}`}
                          onClick={() => setActiveModalItem(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:border-emerald-500 hover:text-emerald-800 dark:hover:text-emerald-300 rounded-lg transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          <SlidersHorizontal className="w-3 h-3" />
                          Opções
                        </button>
                        {(item.configured || item.isCustom) && (
                          <button
                            type="button"
                            disabled={isDeleting || saving || isQuickSaving}
                            aria-label={
                              item.isCustom
                                ? `Remover variável ${item.key}`
                                : `Limpar valor de ${item.key}`
                            }
                            title={item.isCustom ? 'Remover variável' : 'Limpar valor no .env'}
                            onClick={() => setPendingDeleteItem(item)}
                            className="p-2 text-slate-400 hover:text-red-700 dark:hover:text-red-400 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-red-300 dark:hover:border-red-800 rounded-lg transition-colors cursor-pointer disabled:opacity-40 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Sticky Save Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-700/80 bg-slate-50/90 dark:bg-slate-950/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-600 dark:text-slate-400">
            {dirtyKeys.length > 0 ? (
              <span className="font-semibold text-emerald-800 dark:text-emerald-400">
                {dirtyKeys.length} alteração(ões) pendente(s) (Ctrl+S):{' '}
                <span className="font-mono font-normal text-slate-600 dark:text-slate-400">
                  {dirtyKeys.slice(0, 4).join(', ')}
                  {dirtyKeys.length > 4 ? ` +${dirtyKeys.length - 4}` : ''}
                </span>
              </span>
            ) : (
              <span>Nenhuma alteração pendente. Edite qualquer variável acima para atualizar o .env.</span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {dirtyKeys.length > 0 && (
              <button
                type="button"
                disabled={saving}
                onClick={handleDiscardAll}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Descartar
              </button>
            )}
            <button
              type="button"
              data-testid="save-admin-env-vars"
              disabled={saving || dirtyKeys.length === 0}
              onClick={() => void handleSaveAll()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#009966] hover:bg-emerald-800 rounded-lg disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Salvando no .env...' : 'Salvar no .env e aplicar'}
            </button>
          </div>
        </div>
      </section>

      {/* Per-Variable 1-Click Quick Configuration Pop-Up */}
      {activeModalItem && (
        <EnvVarQuickConfigModal
          item={activeModalItem}
          meta={getEnvVarQuickConfigMeta(activeModalItem, quickConfigContext)}
          initialDraftValue={
            Object.prototype.hasOwnProperty.call(draftValues, activeModalItem.key)
              ? draftValues[activeModalItem.key]
              : undefined
          }
          saving={quickSavingKey === activeModalItem.key}
          deleting={deletingKey === activeModalItem.key}
          onClose={() => setActiveModalItem(null)}
          onApplyValue={handleQuickApplySingle}
          onServerGenerateEd25519={handleGenerateEd25519Server}
          onDeleteVar={handleConfirmClearVar}
          onCopyText={safeCopyToClipboard}
        />
      )}
    </div>
  );
}
