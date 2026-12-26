import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Gauge,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  ShieldAlert,
  Sparkles,
  Terminal,
} from 'lucide-react';
import {
  SCALE_CONFIG_KEYS,
  type ScaleBlueprintKind,
  type ScaleTierId,
  type ScaleTierSpec,
} from '../../shared/scaleArchitecture';
import type { EnvVarPublicItem } from '../../shared/envConfig';
import {
  fetchAdminScaleBlueprintApi,
  fetchAdminScaleStatusApi,
  updateAdminEnvVarsApi,
  type ScaleStatusSnapshotResponse,
} from '../api';
import { safeCopyToClipboard } from '../utils/clipboard';

interface AdminScalePanelProps {
  onEnvChanged?: () => Promise<void> | void;
  onOpenDataStackTab?: () => void;
  onOpenEnvTab?: () => void;
}

const BLUEPRINT_OPTIONS: Array<{ kind: ScaleBlueprintKind; label: string; desc: string }> = [
  { kind: 'cloudrun', label: 'Cloud Run v2', desc: 'Autoscaling serverless (2 → 400)' },
  { kind: 'kubernetes', label: 'Kubernetes + HPA', desc: 'Deployment, Readiness & HPA' },
  { kind: 'docker_compose', label: 'Docker Compose', desc: 'App + Nginx + PgBouncer + Redis' },
  { kind: 'nginx', label: 'Nginx LB', desc: 'Keep-Alive, SSE & Rate Limit' },
  { kind: 'dockerfile', label: 'Dockerfile', desc: 'Multi-stage Node 22 non-root' },
];

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function AdminScalePanel({
  onEnvChanged,
  onOpenDataStackTab,
  onOpenEnvTab,
}: AdminScalePanelProps) {
  const [snapshot, setSnapshot] = useState<ScaleStatusSnapshotResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [selectedTierId, setSelectedTierId] = useState<ScaleTierId>('1k');
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [restartKeys, setRestartKeys] = useState<string[]>([]);

  const [selectedBlueprint, setSelectedBlueprint] = useState<ScaleBlueprintKind>('cloudrun');
  const [blueprintData, setBlueprintData] = useState<{ filename: string; content: string } | null>(null);
  const [loadingBlueprint, setLoadingBlueprint] = useState(false);
  const [copiedBlueprint, setCopiedBlueprint] = useState(false);

  const loadSnapshot = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await fetchAdminScaleStatusApi();
      setSnapshot(data);
      if (!silent) {
        setSelectedTierId(data.targetTier.id);
      }
    } catch (err) {
      if (!silent) {
        setFeedback({
          type: 'error',
          text: err instanceof Error ? err.message : 'Erro ao carregar status de escala.',
        });
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    void loadSnapshot(false);
  }, []);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => {
      void loadSnapshot(true);
    }, 5000);
    return () => clearInterval(timer);
  }, [autoRefresh]);

  useEffect(() => {
    let cancelled = false;
    const loadBp = async () => {
      setLoadingBlueprint(true);
      try {
        const res = await fetchAdminScaleBlueprintApi(selectedBlueprint, selectedTierId);
        if (!cancelled) setBlueprintData({ filename: res.filename, content: res.content });
      } catch {
        if (!cancelled) setBlueprintData(null);
      } finally {
        if (!cancelled) setLoadingBlueprint(false);
      }
    };
    void loadBp();
    return () => {
      cancelled = true;
    };
  }, [selectedBlueprint, selectedTierId]);

  const itemsByKey = useMemo(() => snapshot?.itemsByKey ?? {}, [snapshot]);

  const dirtyKeys = useMemo(() => {
    const dirty: string[] = [];
    for (const [key, val] of Object.entries(draftValues)) {
      const item = itemsByKey[key];
      if (!item) continue;
      const current = item.value || item.defaultValue || '';
      if (val !== current) dirty.push(key);
    }
    return dirty;
  }, [draftValues, itemsByKey]);

  const getFieldValue = (key: string): string => {
    if (Object.prototype.hasOwnProperty.call(draftValues, key)) {
      return draftValues[key];
    }
    const item = itemsByKey[key];
    return item?.value || item?.defaultValue || '';
  };

  const applyTierPreset = (tier: ScaleTierSpec) => {
    setSelectedTierId(tier.id);
    const nextDraft: Record<string, string> = {};
    for (const [k, v] of Object.entries(tier.recommendedEnv)) {
      if (itemsByKey[k]) {
        nextDraft[k] = v;
      }
    }
    setDraftValues((prev) => ({ ...prev, ...nextDraft }));
    setFeedback({
      type: 'ok',
      text: `Limites recomendados para "${tier.label}" carregados no rascunho. Revise e clique em "Aplicar alterações".`,
    });
  };

  const handleSave = async () => {
    if (dirtyKeys.length === 0 || saving) return;
    setSaving(true);
    setFeedback(null);
    setRestartKeys([]);
    try {
      const updates: Record<string, string> = {};
      for (const key of dirtyKeys) updates[key] = draftValues[key];
      const res = await updateAdminEnvVarsApi({ updates });
      setDraftValues({});
      setRestartKeys(res.requiresRestartKeys ?? []);
      setFeedback({
        type: 'ok',
        text: `${res.appliedKeys.length} parâmetro(s) de escala salvo(s) no .env.`,
      });
      await loadSnapshot(true);
      await onEnvChanged?.();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Falha ao salvar parâmetros de escala.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCopyBlueprint = async () => {
    if (!blueprintData) return;
    const ok = await safeCopyToClipboard(blueprintData.content);
    if (ok) {
      setCopiedBlueprint(true);
      setTimeout(() => setCopiedBlueprint(false), 1800);
    }
  };

  const handleDownloadBlueprint = () => {
    if (!blueprintData) return;
    const blob = new Blob([blueprintData.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = blueprintData.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedTier =
    snapshot?.tiers.find((t) => t.id === selectedTierId) ?? snapshot?.targetTier ?? null;

  const renderScaleField = (item: EnvVarPublicItem) => {
    const val = getFieldValue(item.key);
    const isDirty = dirtyKeys.includes(item.key);
    return (
      <div
        key={item.key}
        className={`rounded-xl border p-3.5 transition-colors ${
          isDirty
            ? 'border-indigo-400 bg-indigo-50/40 dark:border-indigo-500 dark:bg-indigo-950/20'
            : 'border-slate-200 bg-white dark:border-slate-700/80 dark:bg-slate-900/60'
        }`}
      >
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor={`scale-env-${item.key}`}
            className="text-xs font-semibold text-slate-900 dark:text-slate-100"
          >
            {item.label}
          </label>
          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {item.key}
          </code>
        </div>
        <p className="mb-2 text-[11px] text-slate-500 dark:text-slate-400">{item.description}</p>
        {item.inputType === 'select' && item.options ? (
          <select
            id={`scale-env-${item.key}`}
            value={val}
            onChange={(e) => setDraftValues((prev) => ({ ...prev, [item.key]: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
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
              const active = (val || item.defaultValue || 'true') === boolStr;
              return (
                <button
                  key={boolStr}
                  type="button"
                  onClick={() => setDraftValues((prev) => ({ ...prev, [item.key]: boolStr }))}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    active
                      ? boolStr === 'true'
                        ? 'border-emerald-500 bg-emerald-600 text-white'
                        : 'border-slate-700 bg-slate-700 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {boolStr === 'true' ? 'Ativo' : 'Desativado'}
                </button>
              );
            })}
          </div>
        ) : (
          <input
            id={`scale-env-${item.key}`}
            type={item.inputType === 'number' ? 'number' : 'text'}
            value={val}
            placeholder={item.placeholder}
            onChange={(e) => setDraftValues((prev) => ({ ...prev, [item.key]: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
          />
        )}
      </div>
    );
  };

  if (loading && !snapshot) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-slate-500 dark:border-slate-700 dark:bg-slate-900/60">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Medindo capacidade e prontidão de escala...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-700/80 dark:bg-slate-900/70">
        <div className="max-w-2xl">
          <div className="mb-1 flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
            <Gauge className="h-4 w-4" />
            <span className="text-xs font-bold uppercase tracking-wider">
              Alta Concorrência & Hiperescala
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Escala da Plataforma (1.000 Simultâneos → 1.000.000+ Usuários)
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Persistência assíncrona atômica, compressão Brotli/Gzip, proteção contra sobrecarga (503),
            readiness probe (<code className="text-xs">/api/ready</code>) e manifests prontos para
            Cloud Run, Kubernetes HPA, Docker Compose e Nginx.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
              autoRefresh
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            <Activity className={`h-3.5 w-3.5 ${autoRefresh ? 'animate-pulse' : ''}`} />
            {autoRefresh ? 'Ao vivo (5s)' : 'Ativar ao vivo'}
          </button>
          <button
            type="button"
            onClick={() => void loadSnapshot(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
        </div>
      </div>

      {/* Live Telemetry Strip */}
      {snapshot && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700/80 dark:bg-slate-900/60">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Prontidão (Score)
            </div>
            <div className="mt-1 text-2xl font-bold text-indigo-700 dark:text-indigo-400">
              {snapshot.summary.scorePercent}%
            </div>
            <div className="text-[11px] text-slate-500">
              {snapshot.summary.readyCount}/{snapshot.checklist.length} itens prontos
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700/80 dark:bg-slate-900/60">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Requisições Ativas
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
              {snapshot.runtime.activeRequests}
              <span className="ml-1 text-xs font-medium text-slate-400">
                / {snapshot.runtime.maxConcurrentRequests}
              </span>
            </div>
            <div className="text-[11px] text-slate-500">
              Pico: {snapshot.runtime.peakConcurrentRequests} · {snapshot.runtime.requestsPerMinute} rpm
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700/80 dark:bg-slate-900/60">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Event Loop Lag (p95)
            </div>
            <div className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-400">
              {snapshot.runtime.eventLoop.p95Ms}
              <span className="ml-0.5 text-xs font-medium text-slate-400">ms</span>
            </div>
            <div className="text-[11px] text-slate-500">
              Média: {snapshot.runtime.eventLoop.meanMs}ms · {snapshot.runtime.status}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700/80 dark:bg-slate-900/60">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Memória & CPU
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
              {snapshot.runtime.memory.rssMb}
              <span className="ml-0.5 text-xs font-medium text-slate-400">MB</span>
            </div>
            <div className="text-[11px] text-slate-500">
              Heap {snapshot.runtime.memory.heapUsedMb}MB · {snapshot.runtime.cpuCount} vCPU ·{' '}
              {formatUptime(snapshot.runtime.uptimeSeconds)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700/80 dark:bg-slate-900/60">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Escrita Atômica
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
              {snapshot.runtime.persistence.writesTotal}
            </div>
            <div className="text-[11px] text-slate-500">
              {snapshot.runtime.persistence.writesCoalesced} agrupadas ·{' '}
              {snapshot.runtime.persistence.lastFlushMs}ms
            </div>
          </div>
        </div>
      )}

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
          <div>
            <p className="font-medium">{feedback.text}</p>
            {restartKeys.length > 0 && (
              <p className="mt-0.5 text-xs opacity-90">
                Reinicie o servidor para aplicar em sockets/proxy: <code>{restartKeys.join(', ')}</code>.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Tier Selector */}
      {snapshot && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700/80 dark:bg-slate-900/60">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
              Perfis de Capacidade (1K → 1M+)
            </div>
            {selectedTier && (
              <button
                type="button"
                onClick={() => applyTierPreset(selectedTier)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-indigo-500"
              >
                <Check className="h-3.5 w-3.5" />
                Aplicar limites de {selectedTier.label} no rascunho
              </button>
            )}
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {snapshot.tiers.map((tier) => {
              const active = selectedTier?.id === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => setSelectedTierId(tier.id)}
                  className={`rounded-xl border p-4 text-left transition ${
                    active
                      ? 'border-indigo-500 bg-indigo-50/70 shadow-xs dark:border-indigo-500 dark:bg-indigo-950/30'
                      : 'border-slate-200 bg-slate-50/60 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {tier.label}
                    </span>
                    <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white dark:bg-indigo-500">
                      {tier.concurrentUsers}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    {tier.estRequestsPerSec} · p95 ≤ {tier.targetP95LatencyMs}ms
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {tier.monthlyActiveUsers} · {tier.appReplicas}
                  </div>
                </button>
              );
            })}
          </div>

          {selectedTier && (
            <div className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs dark:border-slate-700/80 dark:bg-slate-800/40 md:grid-cols-2 xl:grid-cols-3">
              <div>
                <span className="font-bold text-slate-700 dark:text-slate-200">Compute:</span>{' '}
                <span className="text-slate-600 dark:text-slate-300">{selectedTier.computePerNode}</span>
              </div>
              <div>
                <span className="font-bold text-slate-700 dark:text-slate-200">Banco Principal:</span>{' '}
                <span className="text-slate-600 dark:text-slate-300">{selectedTier.databasePlan}</span>
              </div>
              <div>
                <span className="font-bold text-slate-700 dark:text-slate-200">Pooler SQL:</span>{' '}
                <span className="text-slate-600 dark:text-slate-300">{selectedTier.poolerPlan}</span>
              </div>
              <div>
                <span className="font-bold text-slate-700 dark:text-slate-200">Cache & Filas:</span>{' '}
                <span className="text-slate-600 dark:text-slate-300">{selectedTier.cachePlan}</span>
              </div>
              <div>
                <span className="font-bold text-slate-700 dark:text-slate-200">Storage & CDN:</span>{' '}
                <span className="text-slate-600 dark:text-slate-300">{selectedTier.storageCdnPlan}</span>
              </div>
              <div>
                <span className="font-bold text-slate-700 dark:text-slate-200">Busca / Workers:</span>{' '}
                <span className="text-slate-600 dark:text-slate-300">
                  {selectedTier.searchPlan} · {selectedTier.workersPlan}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Checklist + Honest Scale Notice */}
      {snapshot && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700/80 dark:bg-slate-900/60">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Server className="h-4 w-4 text-indigo-500" />
            Checklist de Prontidão (Avaliação Real da Configuração)
          </h3>
          <div className="grid gap-3 md:grid-cols-2">
            {snapshot.checklist.map((item) => {
              const isReady = item.status === 'ready';
              const isRequired = item.status === 'required_for_scale';
              return (
                <div
                  key={item.id}
                  className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 ${
                    isReady
                      ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-800/70 dark:bg-emerald-950/20'
                      : isRequired
                        ? 'border-rose-200 bg-rose-50/50 dark:border-rose-800/70 dark:bg-rose-950/20'
                        : 'border-amber-200 bg-amber-50/50 dark:border-amber-800/70 dark:bg-amber-950/20'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                      {isReady ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      ) : isRequired ? (
                        <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                      )}
                      {item.title}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">{item.detail}</p>
                  </div>
                  {!isReady && item.actionTab && (
                    <button
                      type="button"
                      onClick={() =>
                        item.actionTab === 'data_stack' ? onOpenDataStackTab?.() : onOpenEnvTab?.()
                      }
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      Abrir
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Editable Scale Env Controls */}
      {snapshot && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700/80 dark:bg-slate-900/60">
          <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
            Parâmetros de Concorrência, Timeouts & Resiliência (.env)
          </h3>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {SCALE_CONFIG_KEYS.map((key) => {
              const item = itemsByKey[key];
              if (!item) return null;
              return renderScaleField(item);
            })}
          </div>
        </div>
      )}

      {/* Deploy Blueprints (Cloud Run, K8s HPA, Docker Compose, Nginx, Dockerfile) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700/80 dark:bg-slate-900/60">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Terminal className="h-4 w-4 text-indigo-500" />
              Manifests de Infraestrutura ({selectedTier?.label ?? selectedTierId})
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Copie ou baixe os arquivos prontos para escalar horizontalmente com Load Balancer, HPA e PgBouncer.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyBlueprint()}
              disabled={!blueprintData}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {copiedBlueprint ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedBlueprint ? 'Copiado' : 'Copiar'}
            </button>
            <button
              type="button"
              onClick={handleDownloadBlueprint}
              disabled={!blueprintData}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              <Download className="h-3.5 w-3.5" />
              Baixar {blueprintData?.filename ?? 'manifest'}
            </button>
          </div>
        </div>

        <div className="mb-3 flex flex-wrap gap-2">
          {BLUEPRINT_OPTIONS.map((bp) => {
            const active = selectedBlueprint === bp.kind;
            return (
              <button
                key={bp.kind}
                type="button"
                onClick={() => setSelectedBlueprint(bp.kind)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'border-indigo-500 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {bp.label}
              </button>
            );
          })}
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
          {loadingBlueprint ? (
            <div className="flex items-center gap-2 p-6 text-xs text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" /> Gerando manifest...
            </div>
          ) : (
            <pre className="max-h-96 overflow-auto p-4 font-mono text-[11px] leading-relaxed text-emerald-300">
              {blueprintData?.content || 'Manifest indisponível.'}
            </pre>
          )}
        </div>
      </div>

      {/* Sticky Save Bar */}
      {dirtyKeys.length > 0 && (
        <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-300 bg-indigo-950 px-5 py-3.5 text-white shadow-xl">
          <div className="flex items-center gap-2 text-sm">
            <Check className="h-4 w-4 text-emerald-400" />
            <span>
              <strong>{dirtyKeys.length}</strong> parâmetro(s) de escala pendente(s) no{' '}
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
              onClick={() => void handleSave()}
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
