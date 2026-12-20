import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  HardDrive,
  KeyRound,
  Layers,
  Play,
  RefreshCw,
  SearchCheck,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  downloadAdminExportApi,
  fetchAdminToolsDiagnosticsApi,
  generateAdminSecretApi,
  runAdminCleanupToolApi,
  runBulkLicenseToolApi,
  validateLicenseKeyApi,
} from '../api';
import type {
  AdminCleanupAction,
  AdminDiagnosticsSnapshot,
  AdminSecretPreset,
  BulkLicenseAction,
  BulkLicensePlanResult,
} from '../../shared/adminTools';
import {
  PLAN_SPECS,
  resolveTenantInstallSerial,
  type LicenseStatus,
  type LicenseValidationResult,
  type PlanId,
  type TenantRecord,
} from '../../shared/tenants';
import { safeCopyToClipboard } from '../utils/clipboard';

interface AdminToolsPanelProps {
  tenants: TenantRecord[];
  onDataChanged?: () => Promise<void> | void;
}

const CLEANUP_CONFIRM_LABELS: Record<Exclude<AdminCleanupAction, 'flush_stores'>, string> = {
  prune_backups: 'Podar backups antigos (mantendo apenas os 5 mais recentes)',
  trim_tenant_logs: 'Limpar logs antigos de webhooks e PIX (mantendo os 25 mais recentes por tenant)',
  clear_read_notifications: 'Remover permanentemente todas as notificações já lidas',
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AdminToolsPanel({ tenants, onDataChanged }: AdminToolsPanelProps) {
  const [diagnostics, setDiagnostics] = useState<AdminDiagnosticsSnapshot | null>(null);
  const [loadingDiag, setLoadingDiag] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Explicit inline confirmation states for destructive actions
  const [confirmCleanupAction, setConfirmCleanupAction] = useState<
    Exclude<AdminCleanupAction, 'flush_stores'> | null
  >(null);
  const [confirmBulkApply, setConfirmBulkApply] = useState(false);

  // Bulk license operation state
  const [bulkAction, setBulkAction] = useState<BulkLicenseAction>('reconcile_expired');
  const [filterStatus, setFilterStatus] = useState<LicenseStatus | 'all'>('all');
  const [filterPlan, setFilterPlan] = useState<PlanId | 'all'>('all');
  const [daysToAdd, setDaysToAdd] = useState(30);
  const [bulkPreview, setBulkPreview] = useState<BulkLicensePlanResult | null>(null);

  // License & serial inspector state
  const [inspectKey, setInspectKey] = useState(tenants[0]?.licenseKey ?? '');
  const [inspectSerial, setInspectSerial] = useState(
    tenants[0] ? resolveTenantInstallSerial(tenants[0]) : '',
  );
  const [inspectResult, setInspectResult] = useState<{
    found: boolean;
    tenant: TenantRecord | null;
    validation: LicenseValidationResult;
    serialMatches: boolean | null;
  } | null>(null);

  // Cryptographic secret generator state
  const [secretPreset, setSecretPreset] = useState<AdminSecretPreset>('api_token');
  const [generatedSecret, setGeneratedSecret] = useState<{
    preset: AdminSecretPreset;
    secret: string;
    entropyBits: number;
    generatedAt: string;
  } | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  async function refreshDiagnostics(silent = false) {
    if (!silent) setLoadingDiag(true);
    try {
      const snap = await fetchAdminToolsDiagnosticsApi();
      setDiagnostics(snap);
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao carregar diagnóstico administrativo.',
      });
    } finally {
      if (!silent) setLoadingDiag(false);
    }
  }

  useEffect(() => {
    void refreshDiagnostics();
  }, []);

  async function handleRunBulkLicenses(dryRun: boolean) {
    setBusyKey(dryRun ? 'bulk-preview' : 'bulk-apply');
    setBanner(null);
    if (!dryRun) setConfirmBulkApply(false);
    try {
      const res = await runBulkLicenseToolApi({
        action: bulkAction,
        filterStatus,
        filterPlan,
        daysToAdd: Math.min(365, Math.max(1, Math.round(Number(daysToAdd) || 30))),
        dryRun,
      });
      setBulkPreview(res.plan);
      if (dryRun) {
        setBanner({
          type: 'success',
          message: `Prévia concluída: ${res.plan.changes.length} tenant(s) seriam atualizados dentre ${res.plan.matchedTenants} correspondentes.`,
        });
      } else {
        await refreshDiagnostics(true);
        await onDataChanged?.();
        setBanner({
          type: 'success',
          message:
            res.appliedCount > 0
              ? `Operação aplicada em lote com sucesso: ${res.appliedCount} tenant(s) atualizado(s) e persistido(s).`
              : 'Nenhum tenant precisou de alteração para os critérios selecionados.',
        });
      }
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao executar operação em lote.',
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleExport(dataset: 'tenants_csv' | 'billing_csv' | 'executive_json') {
    setBusyKey(`export:${dataset}`);
    setBanner(null);
    try {
      const filename = await downloadAdminExportApi(dataset);
      setBanner({
        type: 'success',
        message: `Relatório exportado com sucesso: ${filename}`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao exportar relatório.',
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCleanup(action: AdminCleanupAction) {
    setBusyKey(`cleanup:${action}`);
    setConfirmCleanupAction(null);
    setBanner(null);
    try {
      const res = await runAdminCleanupToolApi({
        action,
        keepLatest: 5,
        keepPerTenant: 25,
      });
      setDiagnostics(res.diagnostics);
      if (action === 'clear_read_notifications' || action === 'trim_tenant_logs') {
        await onDataChanged?.();
      }
      setBanner({
        type: 'success',
        message: res.summary,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao executar manutenção.',
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleInspectLicense() {
    if (!inspectKey.trim()) return;
    setBusyKey('inspect');
    setBanner(null);
    try {
      const res = await validateLicenseKeyApi(inspectKey.trim());
      const expectedSerial = res.tenant ? resolveTenantInstallSerial(res.tenant) : null;
      const serialMatches =
        inspectSerial.trim() && expectedSerial
          ? inspectSerial.trim().toUpperCase() === expectedSerial.toUpperCase()
          : null;
      setInspectResult({
        found: res.found,
        tenant: res.tenant,
        validation: res.validation,
        serialMatches,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao validar licença.',
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleGenerateSecret() {
    setBusyKey('secret');
    setBanner(null);
    setCopiedSecret(false);
    try {
      const res = await generateAdminSecretApi(secretPreset);
      setGeneratedSecret(res);
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao gerar segredo.',
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCopySecret() {
    if (!generatedSecret) return;
    const ok = await safeCopyToClipboard(generatedSecret.secret);
    if (!ok) {
      setBanner({ type: 'error', message: 'Não foi possível copiar para a área de transferência.' });
      return;
    }
    setCopiedSecret(true);
    window.setTimeout(() => setCopiedSecret(false), 2000);
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-2xl bg-slate-900 dark:bg-slate-950 text-white p-6 border border-slate-800 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
              <Wrench className="w-3.5 h-3.5" />
              Caixa de Ferramentas do Super Admin
            </span>
            {diagnostics && (
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                  diagnostics.overallStatus === 'ok'
                    ? 'bg-emerald-500/20 text-emerald-200'
                    : diagnostics.overallStatus === 'warning'
                      ? 'bg-amber-500/20 text-amber-200'
                      : 'bg-red-500/20 text-red-200'
                }`}
              >
                {diagnostics.overallStatus === 'ok'
                  ? 'Tudo Saudável'
                  : diagnostics.overallStatus === 'warning'
                    ? 'Atenção'
                    : 'Alerta Crítico'}
              </span>
            )}
          </div>
          <h2 className="text-xl font-bold tracking-tight">
            Ferramentas Administrativas &amp; Manutenção Operacional
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            Execute diagnósticos completos do servidor, operações em lote nas licenças de tenants com
            prévia segura, exportações CSV/JSON prontas para auditoria, limpeza de armazenamento,
            verificação de chaves/seriais e geração criptográfica de segredos.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refreshDiagnostics()}
          disabled={loadingDiag}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingDiag ? 'animate-spin' : ''}`} />
          Reexecutar Diagnóstico
        </button>
      </section>

      {banner && (
        <div
          role={banner.type === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-900 dark:text-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
            )}
            <span>{banner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="underline text-[11px] shrink-0 cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* 1. System Health & Storage Doctor */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700/80 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              1. Diagnóstico de Saúde dos Subsistemas
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Verificação instantânea de servidor, IA, WhatsApp, nó de licenças, VPS, consistência de licenças e disco.
            </p>
          </div>
          {diagnostics && (
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Checado em {new Date(diagnostics.checkedAt).toLocaleTimeString('pt-BR')}
            </span>
          )}
        </div>

        {loadingDiag && !diagnostics ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
            Coletando diagnóstico do servidor...
          </p>
        ) : diagnostics ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {diagnostics.checks.map((item) => (
              <div
                key={item.id}
                className={`rounded-xl border p-3.5 space-y-1 ${
                  item.status === 'ok'
                    ? 'bg-slate-50/60 dark:bg-slate-950/50 border-slate-200 dark:border-slate-700/80'
                    : item.status === 'warning'
                      ? 'bg-amber-50/50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/80'
                      : 'bg-red-50/60 dark:bg-red-950/40 border-red-200 dark:border-red-800/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    {item.subsystem}
                  </span>
                  {item.status === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : item.status === 'warning' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                  )}
                </div>
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100">{item.summary}</p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {/* 2. Bulk License Operations + 3. Data Export Center */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <section className="xl:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl p-5 space-y-4">
          <div className="border-b border-slate-200 dark:border-slate-700/80 pb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              2. Operações em Lote nas Licenças de Tenants
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Simule primeiro em modo prévia (dry-run) para conferir os tenants afetados antes de gravar.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1 sm:col-span-2">
              <label
                htmlFor="tool-bulk-action"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Ação em lote
              </label>
              <select
                id="tool-bulk-action"
                value={bulkAction}
                onChange={(e) => {
                  setBulkAction(e.target.value as BulkLicenseAction);
                  setBulkPreview(null);
                  setConfirmBulkApply(false);
                }}
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="reconcile_expired">Conciliar licenças vencidas automaticamente</option>
                <option value="extend_days">Estender prazo de validade (+dias)</option>
                <option value="reactivate_grace">Reativar tenants em carência → Ativa</option>
                <option value="ensure_install_serials">Sincronizar seriais de instalação faltantes</option>
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="tool-bulk-status"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Filtrar por status
              </label>
              <select
                id="tool-bulk-status"
                value={filterStatus}
                onChange={(e) => {
                  setFilterStatus(e.target.value as LicenseStatus | 'all');
                  setBulkPreview(null);
                  setConfirmBulkApply(false);
                }}
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="all">Todos os status</option>
                <option value="ativa">Ativa</option>
                <option value="trial">Trial</option>
                <option value="carencia">Carência</option>
                <option value="suspensa">Suspensa</option>
                <option value="expirada">Expirada</option>
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="tool-bulk-plan"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Filtrar por plano
              </label>
              <select
                id="tool-bulk-plan"
                value={filterPlan}
                onChange={(e) => {
                  setFilterPlan(e.target.value as PlanId | 'all');
                  setBulkPreview(null);
                  setConfirmBulkApply(false);
                }}
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="all">Todos os planos</option>
                <option value="trial">Trial</option>
                <option value="starter">Starter</option>
                <option value="pro">Pro</option>
                <option value="enterprise">Enterprise</option>
              </select>
            </div>
          </div>

          {(bulkAction === 'extend_days' || bulkAction === 'reactivate_grace') && (
            <div className="flex flex-wrap items-center gap-3">
              <label
                htmlFor="tool-bulk-days"
                className="text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Dias a adicionar:
              </label>
              <input
                id="tool-bulk-days"
                type="number"
                min={1}
                max={365}
                value={daysToAdd}
                onChange={(e) => setDaysToAdd(Number(e.target.value) || 30)}
                className="w-24 px-3 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg text-slate-900 dark:text-slate-100"
              />
              <div className="flex items-center gap-1.5">
                {[7, 15, 30, 90].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDaysToAdd(preset)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                      daysToAdd === preset
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    +{preset}d
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => void handleRunBulkLicenses(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-600 disabled:opacity-50 cursor-pointer"
            >
              <SearchCheck className="w-3.5 h-3.5" />
              {busyKey === 'bulk-preview' ? 'Simulando...' : 'Simular (Prévia)'}
            </button>
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => setConfirmBulkApply(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-50 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {busyKey === 'bulk-apply' ? 'Aplicando...' : 'Aplicar em Lote'}
            </button>
          </div>

          {confirmBulkApply && (
            <div
              role="alertdialog"
              aria-label="Confirmar aplicação em lote nas licenças"
              className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <p className="text-amber-950 dark:text-amber-100 font-medium">
                Confirmar gravação da operação em lote para todos os tenants que atendem aos filtros atuais?
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmBulkApply(false)}
                  className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void handleRunBulkLicenses(false)}
                  className="px-3.5 py-1.5 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
                >
                  Confirmar e aplicar
                </button>
              </div>
            </div>
          )}

          {bulkPreview && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950/50 p-3 space-y-2">
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Resultado da análise: {bulkPreview.changes.length} alteração(ões) em{' '}
                {bulkPreview.matchedTenants} tenant(s) filtrados
              </p>
              {bulkPreview.changes.length > 0 ? (
                <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                  {bulkPreview.changes.map((ch) => (
                    <div
                      key={ch.tenantId}
                      className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2"
                    >
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {ch.companyName}
                      </span>
                      <span className="text-slate-600 dark:text-slate-300">{ch.reason}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Nenhuma divergência encontrada para os filtros escolhidos.
                </p>
              )}
            </div>
          )}
        </section>

        {/* 3. Exports Center */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl p-5 space-y-4">
          <div className="border-b border-slate-200 dark:border-slate-700/80 pb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Download className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              3. Exportação Administrativa
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Relatórios sanitizados (sem chaves privadas) com proteção contra injeção em planilhas.
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => void handleExport('tenants_csv')}
              className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-700/80 hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30 p-3 flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-50"
            >
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Tenants &amp; Licenças (.csv)
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Empresas, planos, validade, serial e telemetria para Excel/Sheets.
                  </p>
                </div>
              </div>
              <Download className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>

            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => void handleExport('billing_csv')}
              className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-700/80 hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30 p-3 flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-50"
            >
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Faturamento &amp; Transações (.csv)
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Histórico financeiro por tenant, gateway e status de pagamento.
                  </p>
                </div>
              </div>
              <Download className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>

            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => void handleExport('executive_json')}
              className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-700/80 hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30 p-3 flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-50"
            >
              <div className="flex items-center gap-2.5">
                <FileJson className="w-4 h-4 text-violet-700 dark:text-violet-400 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Relatório Executivo (.json)
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Consolidado de produção, túnel de licenças, VPS e tenants.
                  </p>
                </div>
              </div>
              <Download className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>
          </div>
        </section>
      </div>

      {/* 4. Storage Maintenance & Cleanup + 5. License Inspector + 6. Secret Generator */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* 4. Storage Hygiene */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700/80 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                4. Limpeza &amp; Manutenção de Armazenamento
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Mantenha a pasta <code className="font-mono">/data</code> enxuta e sincronizada.
              </p>
            </div>
            {diagnostics && (
              <span className="text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300">
                Total /data: {formatBytes(diagnostics.storage.dataDirBytes)}
              </span>
            )}
          </div>

          {confirmCleanupAction && (
            <div
              role="alertdialog"
              aria-label="Confirmar limpeza de armazenamento"
              className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <p className="text-amber-950 dark:text-amber-100 font-medium">
                {CLEANUP_CONFIRM_LABELS[confirmCleanupAction]}?
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmCleanupAction(null)}
                  className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void handleCleanup(confirmCleanupAction)}
                  className="px-3.5 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
                >
                  Confirmar limpeza
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => setConfirmCleanupAction('prune_backups')}
              className="rounded-xl border border-slate-200 dark:border-slate-700/80 hover:bg-slate-50 dark:hover:bg-slate-800/60 p-3 text-left space-y-1 cursor-pointer disabled:opacity-50"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Podar backups antigos
                </span>
                <Trash2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Mantém os 5 snapshots mais recentes ({diagnostics?.storage.backupsCount ?? 0} atuais).
              </p>
            </button>

            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => setConfirmCleanupAction('trim_tenant_logs')}
              className="rounded-xl border border-slate-200 dark:border-slate-700/80 hover:bg-slate-50 dark:hover:bg-slate-800/60 p-3 text-left space-y-1 cursor-pointer disabled:opacity-50"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Limpar logs de webhooks/PIX
                </span>
                <Trash2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Mantém últimos 25/tenant ({(diagnostics?.counters.webhookDeliveriesTotal ?? 0) + (diagnostics?.counters.pixLogsTotal ?? 0)} atuais).
              </p>
            </button>

            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => setConfirmCleanupAction('clear_read_notifications')}
              className="rounded-xl border border-slate-200 dark:border-slate-700/80 hover:bg-slate-50 dark:hover:bg-slate-800/60 p-3 text-left space-y-1 cursor-pointer disabled:opacity-50"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Limpar notificações lidas
                </span>
                <Trash2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {diagnostics?.counters.readNotifications ?? 0} lida(s) · {diagnostics?.counters.unreadNotifications ?? 0} não lida(s).
              </p>
            </button>

            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => void handleCleanup('flush_stores')}
              className="rounded-xl border border-slate-200 dark:border-slate-700/80 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30 p-3 text-left space-y-1 cursor-pointer disabled:opacity-50"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Sincronizar bancos em disco
                </span>
                <Database className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Grava imediatamente o estado de todos os {tenants.length} tenants.
              </p>
            </button>
          </div>

          {diagnostics && diagnostics.storage.files.length > 0 && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-700/80 overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700/80">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Arquivo</th>
                    <th className="px-3 py-2 font-semibold">Tamanho</th>
                    <th className="px-3 py-2 font-semibold">Atualizado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {diagnostics.storage.files.slice(0, 6).map((file) => (
                    <tr key={file.name}>
                      <td className="px-3 py-1.5 font-mono text-slate-800 dark:text-slate-200 truncate max-w-[200px]">
                        {file.name}
                      </td>
                      <td className="px-3 py-1.5 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatBytes(file.sizeBytes)}
                      </td>
                      <td className="px-3 py-1.5 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {new Date(file.updatedAt).toLocaleString('pt-BR')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* 5. Quick License/Serial Inspector + 6. Cryptographic Secret Generator */}
        <div className="space-y-6">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl p-5 space-y-3">
            <div className="border-b border-slate-200 dark:border-slate-700/80 pb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                5. Verificador Rápido de Licença &amp; Serial
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Inspecione qualquer chave de licença e valide a correspondência do serial de instalação.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={inspectKey}
                onChange={(e) => setInspectKey(e.target.value)}
                placeholder="Chave (ex: ZAP-PRO-...)"
                className="px-3 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={inspectSerial}
                onChange={(e) => setInspectSerial(e.target.value)}
                placeholder="Serial de instalação (opcional)"
                className="px-3 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                aria-label="Selecionar tenant para inspeção rápida"
                onChange={(e) => {
                  const found = tenants.find((t) => t.id === e.target.value);
                  if (found) {
                    setInspectKey(found.licenseKey);
                    setInspectSerial(resolveTenantInstallSerial(found));
                  }
                }}
                defaultValue=""
                className="px-2.5 py-1.5 text-[11px] border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200"
              >
                <option value="" disabled>
                  Preencher com tenant cadastrado...
                </option>
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.companyName} ({PLAN_SPECS[t.planId]?.name ?? t.planId})
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={busyKey === 'inspect' || !inspectKey.trim()}
                onClick={() => void handleInspectLicense()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-emerald-700 text-white hover:bg-slate-800 dark:hover:bg-emerald-600 disabled:opacity-50 cursor-pointer"
              >
                <SearchCheck className="w-3.5 h-3.5" />
                {busyKey === 'inspect' ? 'Validando...' : 'Validar Chave'}
              </button>
            </div>

            {inspectResult && (
              <div
                className={`rounded-lg border p-3 text-xs space-y-1 ${
                  inspectResult.found && inspectResult.validation.allowed
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100'
                    : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-950 dark:text-red-100'
                }`}
              >
                <p className="font-bold">
                  {inspectResult.found && inspectResult.tenant
                    ? `${inspectResult.tenant.companyName} — Status efetivo: ${inspectResult.validation.effectiveStatus.toUpperCase()}`
                    : 'Chave não encontrada na base de tenants.'}
                </p>
                <p className="text-[11px]">{inspectResult.validation.reason}</p>
                {inspectResult.serialMatches !== null && (
                  <p className="text-[11px] font-semibold">
                    Serial informado:{' '}
                    {inspectResult.serialMatches ? 'Corresponde ao tenant (OK)' : 'NÃO corresponde'}
                  </p>
                )}
              </div>
            )}
          </section>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl p-5 space-y-3">
            <div className="border-b border-slate-200 dark:border-slate-700/80 pb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                6. Gerador de Segredos Criptográficos (256 bits)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Gere tokens fortes no servidor para webhooks, nós de licença, PIX ou integrações.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={secretPreset}
                onChange={(e) => setSecretPreset(e.target.value as AdminSecretPreset)}
                className="flex-1 min-w-[180px] px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="api_token">Token de API / Integração (zap_live_...)</option>
                <option value="license_node">Token Nó de Licenças (zln_...)</option>
                <option value="webhook_secret">Segredo Webhook HMAC (whsec_...)</option>
                <option value="pix_secret">Segredo Webhook PIX (pixsec_...)</option>
              </select>

              <button
                type="button"
                disabled={busyKey === 'secret'}
                onClick={() => void handleGenerateSecret()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Gerar Segredo
              </button>
            </div>

            {generatedSecret && (
              <div className="rounded-lg bg-slate-900 dark:bg-slate-950 border border-slate-800 text-emerald-300 p-3 flex items-center justify-between gap-2">
                <code className="text-[11px] font-mono break-all">{generatedSecret.secret}</code>
                <button
                  type="button"
                  onClick={() => void handleCopySecret()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-white shrink-0 cursor-pointer"
                >
                  {copiedSecret ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedSecret ? 'Copiado' : 'Copiar'}
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
