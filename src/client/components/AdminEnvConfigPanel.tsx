import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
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
  Trash2,
  X,
} from 'lucide-react';
import {
  buildSanitizedEnvTemplate,
  isBlockedEnvKey,
  isSensitiveEnvKey,
  isValidEnvVarKey,
  type EnvVarCategoryId,
  type EnvVarPublicItem,
} from '../../shared/envConfig';
import { evaluateLicenseTunnelSubdomainField } from '../../shared/licenseTunnel';
import {
  deleteAdminEnvVarApi,
  fetchAdminEnvVarsApi,
  updateAdminEnvVarsApi,
  type AdminEnvSnapshotResponse,
} from '../api';

interface AdminEnvConfigPanelProps {
  onEnvChanged?: () => Promise<void> | void;
}

const SOURCE_LABELS: Record<EnvVarPublicItem['source'], { label: string; style: string }> = {
  env_file: { label: 'Arquivo .env', style: 'text-emerald-800 bg-emerald-50 border-emerald-200' },
  process_env: { label: 'Ambiente', style: 'text-sky-800 bg-sky-50 border-sky-200' },
  default: { label: 'Padrão', style: 'text-slate-600 bg-slate-100 border-slate-200' },
  unset: { label: 'Não definida', style: 'text-amber-800 bg-amber-50 border-amber-200' },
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

export function AdminEnvConfigPanel({ onEnvChanged }: AdminEnvConfigPanelProps) {
  const [snapshot, setSnapshot] = useState<AdminEnvSnapshotResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<'all' | EnvVarCategoryId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyConfigured, setOnlyConfigured] = useState(false);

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
      if (onlyConfigured && !item.configured) return false;
      if (!q) return true;
      return (
        item.key.toLowerCase().includes(q) ||
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [items, selectedCategory, searchQuery, onlyConfigured]);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = { all: items.length };
    for (const item of items) {
      map[item.category] = (map[item.category] ?? 0) + 1;
    }
    return map;
  }, [items]);

  const getFieldValue = (item: EnvVarPublicItem): string => {
    if (Object.prototype.hasOwnProperty.call(draftValues, item.key)) {
      return draftValues[item.key];
    }
    return item.isSecret ? '' : item.value;
  };

  const setFieldValue = (key: string, nextValue: string) => {
    setDraftValues((prev) => ({ ...prev, [key]: nextValue }));
  };

  const handleDiscardAll = () => {
    setDraftValues({});
    setErrorMsg(null);
    setFeedback(null);
  };

  const handleSaveAll = async () => {
    if (dirtyKeys.length === 0) return;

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

  const handleClearVar = async (item: EnvVarPublicItem) => {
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

  const handleCopySanitizedTemplate = () => {
    if (!snapshot) return;
    const text = buildSanitizedEnvTemplate(snapshot.items);
    void navigator.clipboard.writeText(text);
    setCopiedTemplate(true);
    setTimeout(() => setCopiedTemplate(false), 1800);
  };

  return (
    <div className="space-y-5" data-testid="admin-env-config-panel">
      {/* Header */}
      <section className="bg-white border border-slate-200/90 rounded-2xl px-5 py-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#009966]">
              <FileCode2 className="w-3.5 h-3.5" />
              Configuração Exclusiva Super Admin
            </span>
            <span className="text-[11px] text-slate-400">·</span>
            <span className="text-[11px] font-mono text-slate-500">
              .env: {formatDateTimeBR(snapshot?.envFileUpdatedAt ?? null)}
            </span>
          </div>
          <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-950">
            Variáveis de Ambiente do Servidor (.env)
          </h2>
          <p className="text-xs text-slate-500 max-w-2xl">
            Gerencie chaves de IA, gateways de pagamento, Supabase, licenciamento e variáveis customizadas.
            Segredos são gravados apenas no servidor (permissão 0600) e nunca exibidos em texto puro.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadSnapshot()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Recarregar
          </button>

          <button
            type="button"
            onClick={handleCopySanitizedTemplate}
            disabled={!snapshot}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            {copiedTemplate ? (
              <Check className="w-3.5 h-3.5 text-emerald-700" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copiedTemplate ? 'Template copiado' : 'Copiar .env mascarado'}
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

      {/* Summary KPI strip */}
      {snapshot && (
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
            <p className="text-[11px] text-slate-500">Variáveis gerenciadas</p>
            <p className="text-lg font-extrabold text-slate-900 font-mono tabular-nums mt-0.5">
              {snapshot.summary.total}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
            <p className="text-[11px] text-slate-500">Configuradas no servidor</p>
            <p className="text-lg font-extrabold text-emerald-700 font-mono tabular-nums mt-0.5">
              {snapshot.summary.configured} / {snapshot.summary.total}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
            <p className="text-[11px] text-slate-500 flex items-center gap-1">
              <Lock className="w-3 h-3 text-emerald-700" />
              Segredos protegidos
            </p>
            <p className="text-lg font-extrabold text-slate-900 font-mono tabular-nums mt-0.5">
              {snapshot.summary.secretsConfigured}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
            <p className="text-[11px] text-slate-500">Customizadas (.env)</p>
            <p className="text-lg font-extrabold text-slate-900 font-mono tabular-nums mt-0.5">
              {snapshot.summary.customCount}
            </p>
          </div>
        </section>
      )}

      {/* Feedback / Warning / Error banners */}
      {feedback && (
        <div
          role="status"
          className="px-4 py-2.5 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-2"
        >
          <span className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            {feedback}
          </span>
          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() => setFeedback(null)}
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {restartNoticeKeys.length > 0 && (
        <div
          role="status"
          className="px-4 py-2.5 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>
            As variáveis <span className="font-mono font-bold">{restartNoticeKeys.join(', ')}</span>{' '}
            foram gravadas no <span className="font-mono">.env</span>, mas exigem reinício do servidor Node.js para entrar plenamente em vigor.
          </span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="px-4 py-2.5 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between gap-2"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            aria-label="Fechar erro"
            onClick={() => setErrorMsg(null)}
            className="text-red-700 hover:text-red-900 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Inline Add Custom Variable Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddCustomVar}
          className="bg-white border border-emerald-200 rounded-2xl p-4 space-y-3 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-emerald-700" />
              Adicionar variável personalizada ao .env
            </h3>
            <button
              type="button"
              aria-label="Fechar formulário de nova variável"
              onClick={() => setShowAddForm(false)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4 space-y-1">
              <label htmlFor="env-new-key" className="block text-[11px] font-medium text-slate-700">
                Nome da variável (MAIÚSCULAS)
              </label>
              <input
                id="env-new-key"
                type="text"
                required
                value={newKey}
                onChange={(e) => setNewKey(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))}
                placeholder="Ex: SMTP_API_KEY"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="sm:col-span-6 space-y-1">
              <label htmlFor="env-new-val" className="block text-[11px] font-medium text-slate-700">
                Valor
                {newKey && isSensitiveEnvKey(newKey) && (
                  <span className="ml-1.5 text-[10px] font-semibold text-emerald-700">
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
                  className="w-full pl-3 pr-9 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                {newKey && isSensitiveEnvKey(newKey) && (
                  <button
                    type="button"
                    aria-label={showNewValue ? 'Ocultar valor' : 'Mostrar valor'}
                    onClick={() => setShowNewValue((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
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
      <section className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
        {/* Category Tabs & Search */}
        <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50/60 space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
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
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {cat.label} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                aria-label="Buscar variável do .env"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por chave (ex: GEMINI, STRIPE, SUPABASE)..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyConfigured}
                onChange={(e) => setOnlyConfigured(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              Mostrar apenas configuradas
            </label>
          </div>
        </div>

        {/* Variable Rows */}
        {loading && !snapshot ? (
          <div className="p-10 text-center text-xs text-slate-500">
            Carregando variáveis do servidor...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            Nenhuma variável encontrada para os filtros selecionados.
          </div>
        ) : (
          <ul className="divide-y divide-slate-200">
            {filteredItems.map((item) => {
              const fieldVal = getFieldValue(item);
              const isDirty = dirtyKeys.includes(item.key);
              const isRevealed = Boolean(revealedDraftKeys[item.key]);
              const isDeleting = deletingKey === item.key;
              const sourceMeta = SOURCE_LABELS[item.source];

              return (
                <li
                  key={item.key}
                  className={`px-5 py-4 transition-colors ${
                    isDirty ? 'bg-emerald-50/35' : 'hover:bg-slate-50/60'
                  }`}
                >
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4 items-start">
                    {/* Left metadata */}
                    <div className="lg:col-span-5 space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <label
                          htmlFor={`env-input-${item.key}`}
                          className="text-xs font-bold text-slate-900"
                        >
                          {item.label}
                        </label>
                        {item.isSecret && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-slate-900 text-white">
                            <Lock className="w-2.5 h-2.5" />
                            Segredo
                          </span>
                        )}
                        {item.requiresRestart && (
                          <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-amber-100 text-amber-900">
                            Reinício
                          </span>
                        )}
                        {isDirty && (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-emerald-100 text-emerald-800">
                            Alterado
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <code className="text-[11px] font-mono font-semibold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">
                          {item.key}
                        </code>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${sourceMeta.style}`}
                        >
                          {sourceMeta.label}
                        </span>
                        {item.isSecret && item.configured && item.maskedValue && (
                          <span className="text-[11px] font-mono text-slate-500">
                            Atual: {item.maskedValue}
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] text-slate-500 leading-relaxed">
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
                            className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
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
                            className="inline-flex items-center p-1 bg-slate-100 rounded-lg gap-1"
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
                                        : 'bg-slate-800 text-white'
                                      : 'text-slate-600 hover:text-slate-900'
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
                            className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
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
                              className="w-full pl-3 pr-9 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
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
                              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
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
                                  className={`w-full px-3 py-2 text-xs font-mono bg-white border rounded-lg text-slate-900 focus:outline-none focus:ring-2 transition-colors ${
                                    isInvalid
                                      ? 'border-red-400 bg-red-50/40 focus:ring-red-500'
                                      : isWarning
                                        ? 'border-amber-400 bg-amber-50/30 focus:ring-amber-500'
                                        : isValid
                                          ? 'border-emerald-400 focus:ring-emerald-600'
                                          : 'border-slate-300 focus:ring-emerald-600'
                                  }`}
                                />
                                <div id="env-license-tunnel-subdomain-feedback" aria-live="polite">
                                  {isInvalid && subEval.message && (
                                    <div
                                      role="alert"
                                      className="rounded-md bg-red-50 border border-red-200 px-2.5 py-1.5 space-y-1"
                                    >
                                      <p className="text-[11px] font-medium text-red-800">
                                        {subEval.message}
                                      </p>
                                      {subEval.suggestedFix && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setFieldValue(item.key, subEval.suggestedFix || '')
                                          }
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-white text-red-800 border border-red-300 hover:bg-red-100/70 cursor-pointer"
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
                                      className="rounded-md bg-amber-50 border border-amber-200 px-2.5 py-1.5 space-y-1"
                                    >
                                      <p className="text-[11px] font-medium text-amber-900">
                                        {subEval.message}
                                      </p>
                                      {subEval.suggestedFix && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setFieldValue(item.key, subEval.suggestedFix || '')
                                          }
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-white text-amber-900 border border-amber-300 hover:bg-amber-100/70 cursor-pointer"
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
                                      className="text-[11px] font-medium text-emerald-700"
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
                            className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                          />
                        )}
                      </div>

                      {(item.configured || item.isCustom) && (
                        <button
                          type="button"
                          disabled={isDeleting || saving}
                          aria-label={
                            item.isCustom
                              ? `Remover variável ${item.key}`
                              : `Limpar valor de ${item.key}`
                          }
                          title={item.isCustom ? 'Remover variável' : 'Limpar valor no .env'}
                          onClick={() => void handleClearVar(item)}
                          className="p-2 text-slate-400 hover:text-red-700 bg-white border border-slate-200 hover:border-red-200 rounded-lg transition-colors cursor-pointer disabled:opacity-40 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Sticky Save Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-600">
            {dirtyKeys.length > 0 ? (
              <span className="font-semibold text-emerald-800">
                {dirtyKeys.length} alteração(ões) pendente(s):{' '}
                <span className="font-mono font-normal text-slate-600">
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
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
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
    </div>
  );
}
