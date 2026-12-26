import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Cloud,
  Database,
  Eye,
  EyeOff,
  FileCode2,
  Flame,
  HardDrive,
  Laptop,
  Layers,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Server,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  DATA_STACK_ROUTING_KEYS,
  type DataStackPreset,
  type DataStackProbeResult,
  type DataStackProviderId,
  type DataStackReadiness,
} from '../../shared/dataStackConfig';
import type { EnvVarPublicItem } from '../../shared/envConfig';
import {
  fetchAdminDataStackApi,
  probeAdminDataStackApi,
  updateAdminEnvVarsApi,
  type DataStackSnapshotResponse,
} from '../api';

interface AdminDataStackPanelProps {
  onEnvChanged?: () => Promise<void> | void;
  onOpenEnvTab?: () => void;
  onOpenSupabaseTab?: () => void;
}

const PROVIDER_ICONS: Record<DataStackProviderId, typeof Database> = {
  firestore: Flame,
  supabase: Database,
  postgres: Server,
  storage: HardDrive,
  cache: Zap,
  search: Search,
  mongodb: Cloud,
  sqlite_libsql: Laptop,
};

const READINESS_META: Record<DataStackReadiness, { label: string; className: string }> = {
  ready: {
    label: 'Configurado',
    className:
      'text-emerald-800 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/60 dark:border-emerald-800',
  },
  local_default: {
    label: 'Local ativo',
    className:
      'text-sky-800 bg-sky-50 border-sky-200 dark:text-sky-300 dark:bg-sky-950/60 dark:border-sky-800',
  },
  partial: {
    label: 'Parcial',
    className:
      'text-amber-800 bg-amber-50 border-amber-200 dark:text-amber-300 dark:bg-amber-950/60 dark:border-amber-800',
  },
  unconfigured: {
    label: 'Opcional / Vazio',
    className:
      'text-slate-600 bg-slate-100 border-slate-200 dark:text-slate-300 dark:bg-slate-800 dark:border-slate-700',
  },
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AdminDataStackPanel({
  onEnvChanged,
  onOpenEnvTab,
  onOpenSupabaseTab,
}: AdminDataStackPanelProps) {
  const [snapshot, setSnapshot] = useState<DataStackSnapshotResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedProviderId, setSelectedProviderId] = useState<DataStackProviderId>('firestore');
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [revealedSecrets, setRevealedSecrets] = useState<Record<string, boolean>>({});
  const [probingId, setProbingId] = useState<DataStackProviderId | null>(null);
  const [probeResults, setProbeResults] = useState<Partial<Record<DataStackProviderId, DataStackProbeResult>>>({});
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [restartKeys, setRestartKeys] = useState<string[]>([]);

  const loadSnapshot = async () => {
    setLoading(true);
    try {
      const data = await fetchAdminDataStackApi();
      setSnapshot(data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao carregar configurações da stack de dados.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSnapshot();
  }, []);

  const itemsByKey = useMemo(() => snapshot?.itemsByKey ?? {}, [snapshot]);

  const dirtyKeys = useMemo(() => {
    const dirty: string[] = [];
    for (const [key, val] of Object.entries(draftValues)) {
      const item = itemsByKey[key];
      if (!item) continue;
      if (item.isSecret) {
        if (val.trim().length > 0) dirty.push(key);
      } else {
        const current = item.value || item.defaultValue || '';
        if (val !== current) dirty.push(key);
      }
    }
    return dirty;
  }, [draftValues, itemsByKey]);

  const getFieldValue = (key: string): string => {
    if (Object.prototype.hasOwnProperty.call(draftValues, key)) {
      return draftValues[key];
    }
    const item = itemsByKey[key];
    if (!item || item.isSecret) return '';
    return item.value || item.defaultValue || '';
  };

  const setFieldValue = (key: string, nextValue: string) => {
    setDraftValues((prev) => ({ ...prev, [key]: nextValue }));
    setFeedback(null);
  };

  const applyPreset = (preset: DataStackPreset) => {
    setDraftValues((prev) => ({
      ...prev,
      ...preset.values,
    }));
    setFeedback({
      type: 'ok',
      text: `Preset "${preset.name}" carregado no rascunho. Revise os campos e clique em "Aplicar alterações".`,
    });
  };

  const handleSaveAll = async () => {
    if (dirtyKeys.length === 0 || saving) return;
    setSaving(true);
    setFeedback(null);
    setRestartKeys([]);
    try {
      const updates: Record<string, string> = {};
      for (const key of dirtyKeys) {
        updates[key] = draftValues[key];
      }
      const res = await updateAdminEnvVarsApi({ updates });
      setDraftValues({});
      setRestartKeys(res.requiresRestartKeys ?? []);
      setFeedback({
        type: 'ok',
        text: `${res.appliedKeys.length} configuração(ões) salva(s) no .env e aplicadas no servidor.`,
      });
      await loadSnapshot();
      await onEnvChanged?.();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Falha ao salvar alterações no Super Admin.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleProbe = async (providerId: DataStackProviderId) => {
    setProbingId(providerId);
    setFeedback(null);
    try {
      const result = await probeAdminDataStackApi(providerId);
      setProbeResults((prev) => ({ ...prev, [providerId]: result }));
    } catch (err) {
      setProbeResults((prev) => ({
        ...prev,
        [providerId]: {
          providerId,
          ok: false,
          status: 'error',
          message: err instanceof Error ? err.message : 'Falha ao testar provedor.',
          latencyMs: 0,
          checkedAt: new Date().toISOString(),
        },
      }));
    } finally {
      setProbingId(null);
    }
  };

  const selectedProvider =
    snapshot?.providers.find((p) => p.id === selectedProviderId) ?? snapshot?.providers[0] ?? null;

  const renderFieldInput = (item: EnvVarPublicItem) => {
    const val = getFieldValue(item.key);
    const isDirty = dirtyKeys.includes(item.key);
    const isRevealed = Boolean(revealedSecrets[item.key]);

    return (
      <div
        key={item.key}
        className={`rounded-xl border p-3.5 transition-colors ${
          isDirty
            ? 'border-indigo-400 bg-indigo-50/40 dark:border-indigo-500 dark:bg-indigo-950/20'
            : 'border-slate-200 bg-white dark:border-slate-700/80 dark:bg-slate-900/60'
        }`}
      >
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor={`stack-field-${item.key}`}
            className="text-xs font-semibold text-slate-900 dark:text-slate-100"
          >
            {item.label}
          </label>
          <div className="flex items-center gap-1.5">
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {item.key}
            </code>
            {item.isSecret && item.configured && (
              <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                Salva: {item.maskedValue || '••••'}
              </span>
            )}
            {item.requiresRestart && (
              <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                Requer reinício
              </span>
            )}
          </div>
        </div>
        <p className="mb-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          {item.description}
        </p>

        {item.inputType === 'select' && item.options ? (
          <select
            id={`stack-field-${item.key}`}
            value={val}
            onChange={(e) => setFieldValue(item.key, e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
          >
            {item.options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        ) : item.inputType === 'boolean' ? (
          <div className="flex items-center gap-2">
            {(['true', 'false'] as const).map((boolStr) => {
              const active = (val || item.defaultValue || 'false') === boolStr;
              return (
                <button
                  key={boolStr}
                  type="button"
                  onClick={() => setFieldValue(item.key, boolStr)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? boolStr === 'true'
                        ? 'border-emerald-500 bg-emerald-600 text-white'
                        : 'border-slate-700 bg-slate-700 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {boolStr === 'true' ? 'Ativo (true)' : 'Desativado (false)'}
                </button>
              );
            })}
          </div>
        ) : item.isSecret ? (
          <div className="relative">
            <input
              id={`stack-field-${item.key}`}
              type={isRevealed ? 'text' : 'password'}
              value={val}
              autoComplete="new-password"
              onChange={(e) => setFieldValue(item.key, e.target.value)}
              placeholder={
                item.configured
                  ? 'Deixe em branco para manter a chave salva'
                  : item.placeholder
              }
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-10 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={() =>
                setRevealedSecrets((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
              }
              aria-label={isRevealed ? 'Ocultar valor' : 'Mostrar valor'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              {isRevealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        ) : (
          <input
            id={`stack-field-${item.key}`}
            type={item.inputType === 'number' ? 'number' : 'text'}
            value={val}
            onChange={(e) => setFieldValue(item.key, e.target.value)}
            placeholder={item.placeholder}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
          />
        )}
      </div>
    );
  };

  if (loading && !snapshot) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-slate-500 dark:border-slate-700 dark:bg-slate-900/60">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Carregando configurações de bancos, storage e cache...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-700/80 dark:bg-slate-900/70">
        <div className="max-w-2xl">
          <div className="mb-1 flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
            <Layers className="h-4 w-4" />
            <span className="text-xs font-bold uppercase tracking-wider">
              Arquitetura Híbrida & Alternativas
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Stack de Bancos, Storage, Cache & Busca
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Configure Firestore, Supabase, Cloud SQL/PostgreSQL, Neon, R2/S3/GCS, Redis/Upstash,
            Meilisearch/Typesense/Algolia, MongoDB Atlas e SQLite/LibSQL direto pelo Super Admin.
            Tudo é gravado com segurança no <code className="font-mono text-xs">.env</code> (segredos mascarados).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenSupabaseTab && (
            <button
              type="button"
              onClick={onOpenSupabaseTab}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Database className="h-3.5 w-3.5" />
              Schema SQL Supabase
            </button>
          )}
          {onOpenEnvTab && (
            <button
              type="button"
              onClick={onOpenEnvTab}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <FileCode2 className="h-3.5 w-3.5" />
              Abrir .env completo
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadSnapshot()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      {snapshot && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700/80 dark:bg-slate-900/60">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Provedores Prontos / Locais
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
              {snapshot.summary.readyCount + snapshot.summary.localDefaultCount}
              <span className="ml-1 text-sm font-medium text-slate-400">
                / {snapshot.summary.totalProviders}
              </span>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700/80 dark:bg-slate-900/60">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Estratégia Principal
            </div>
            <div className="mt-1 truncate text-lg font-bold text-indigo-700 dark:text-indigo-400">
              {getFieldValue('PRIMARY_DATA_BACKEND') || snapshot.routing.PRIMARY_DATA_BACKEND || 'hybrid'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700/80 dark:bg-slate-900/60">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Storage / Cache / Busca
            </div>
            <div className="mt-1 truncate text-sm font-bold text-slate-900 dark:text-slate-100">
              {getFieldValue('STORAGE_PROVIDER') || 'local'} · {getFieldValue('CACHE_PROVIDER') || 'memory'} ·{' '}
              {getFieldValue('SEARCH_PROVIDER') || 'local'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700/80 dark:bg-slate-900/60">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Persistência Local (.data)
            </div>
            <div className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">
              {snapshot.localStorageStats.dotDataFiles} arquivos (
              {formatBytes(snapshot.localStorageStats.dotDataBytes)})
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {snapshot.localStorageStats.backupsCount} backup(s) em data/backups/
            </div>
          </div>
        </div>
      )}

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <div className="space-y-1">
            <p className="font-medium">{feedback.text}</p>
            {restartKeys.length > 0 && (
              <p className="text-xs opacity-90">
                Reinicie o servidor para ativar completamente: <code>{restartKeys.join(', ')}</code>.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Architecture Presets */}
      {snapshot && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700/80 dark:bg-slate-900/60">
          <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
            Presets de Arquitetura (1 clique no rascunho)
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {snapshot.presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                className="flex flex-col items-start rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-left transition hover:border-indigo-400 hover:bg-indigo-50/50 dark:border-slate-700 dark:bg-slate-800/50 dark:hover:border-indigo-500 dark:hover:bg-indigo-950/30"
              >
                <div className="mb-1 flex w-full items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {preset.name}
                  </span>
                  <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                    {preset.badge}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                  {preset.description}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Global Routing Matrix */}
      {snapshot && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700/80 dark:bg-slate-900/60">
          <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
            Roteamento Global da Stack
          </h3>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {DATA_STACK_ROUTING_KEYS.map((key) => {
              const item = itemsByKey[key];
              if (!item) return null;
              return renderFieldInput(item);
            })}
          </div>
        </div>
      )}

      {/* Provider Cards + Selected Detail Editor */}
      {snapshot && (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: Provider Selector List */}
          <div className="space-y-2 lg:col-span-5 xl:col-span-4">
            {snapshot.providers.map((provider) => {
              const Icon = PROVIDER_ICONS[provider.id];
              const isSelected = selectedProvider?.id === provider.id;
              const badge = READINESS_META[provider.evaluation.readiness];
              const probe = probeResults[provider.id];
              return (
                <button
                  key={provider.id}
                  type="button"
                  onClick={() => setSelectedProviderId(provider.id)}
                  className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                    isSelected
                      ? 'border-indigo-500 bg-indigo-50/60 shadow-xs dark:border-indigo-500 dark:bg-indigo-950/30'
                      : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700/80 dark:bg-slate-900/60 dark:hover:border-slate-600'
                  }`}
                >
                  <div
                    className={`mt-0.5 rounded-lg p-2 ${
                      isSelected
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
                        {provider.name}
                      </span>
                      <span
                        className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {provider.roleLabel}
                    </div>
                    {probe && (
                      <div
                        className={`mt-1 text-[10px] font-medium ${
                          probe.ok
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {probe.ok ? '✓' : '✕'} Teste: {probe.status}
                        {probe.latencyMs > 0 ? ` (${probe.latencyMs}ms)` : ''}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Selected Provider Config Editor */}
          {selectedProvider && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700/80 dark:bg-slate-900/70 lg:col-span-7 xl:col-span-8">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {selectedProvider.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                    {selectedProvider.summary}
                  </p>
                  <p className="mt-1 text-[11px] font-medium text-indigo-700 dark:text-indigo-400">
                    Ideal para: {selectedProvider.bestFor}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleProbe(selectedProvider.id)}
                  disabled={probingId === selectedProvider.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-60 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                >
                  {probingId === selectedProvider.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Activity className="h-3.5 w-3.5" />
                  )}
                  Testar conexão
                </button>
              </div>

              {selectedProvider.id === 'firestore' && snapshot.firebaseMeta.projectId && (
                <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/30 dark:text-amber-200">
                  Instância conectada em <code>firebase-applet-config.json</code>:{' '}
                  <strong>{snapshot.firebaseMeta.projectId}</strong> /{' '}
                  <code>{snapshot.firebaseMeta.firestoreDatabaseId}</code>.
                </div>
              )}

              {probeResults[selectedProvider.id] && (
                <div
                  className={`mb-4 rounded-xl border px-3.5 py-2.5 text-xs ${
                    probeResults[selectedProvider.id]?.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                      : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
                  }`}
                >
                  <strong>Resultado do teste:</strong> {probeResults[selectedProvider.id]?.message}
                </div>
              )}

              {selectedProvider.evaluation.missingRequired.length > 0 && (
                <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                  Campos obrigatórios pendentes para este modo:{' '}
                  <code>{selectedProvider.evaluation.missingRequired.join(', ')}</code>
                </div>
              )}

              <div className="space-y-3">
                {selectedProvider.keys.map((key) => {
                  const item = itemsByKey[key];
                  if (!item) return null;
                  return renderFieldInput(item);
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Sticky Save Action Bar */}
      {dirtyKeys.length > 0 && (
        <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-300 bg-indigo-950 px-5 py-3.5 text-white shadow-xl">
          <div className="flex items-center gap-2 text-sm">
            <Check className="h-4 w-4 text-emerald-400" />
            <span>
              <strong>{dirtyKeys.length}</strong> alteração(ões) pendente(s) para aplicar no{' '}
              <code className="text-indigo-200">.env</code>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setDraftValues({});
                setFeedback(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-white/90 hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Descartar
            </button>
            <button
              type="button"
              onClick={() => void handleSaveAll()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Aplicar alterações
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
