import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Pause,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  AI_KEY_ROLE_LABELS,
  AI_PROVIDER_MAP,
  type AiKeyRole,
  type AiProviderId,
  type AiProviderSpec,
  type TenantAiKeyPublic,
} from '../../shared/aiProviders';
import {
  computeApiKeyOpsMetrics,
  downloadCsvFile,
  exportAiKeysToCsv,
  filterTenantAiKeys,
  type BulkIntegrationAction,
} from '../../shared/integrationsHardening';
import type { TenantRecord } from '../../shared/tenants';
import { safeCopyToClipboard } from '../utils/clipboard';
import { GuidedConfigModal, type GuidedModalStep } from './GuidedConfigModal';

interface TenantApiKeysViewProps {
  tenants: TenantRecord[];
  activeTenantId: string;
  providers: AiProviderSpec[];
  vaultPersistent: boolean;
  onAddKey: (
    tenantId: string,
    payload: {
      providerId: AiProviderId;
      label: string;
      apiKey: string;
      model: string;
      role: AiKeyRole;
      baseUrl?: string;
      isDefault: boolean;
    },
  ) => Promise<void>;
  onUpdateKey: (
    tenantId: string,
    keyId: string,
    patch: Partial<{
      label: string;
      model: string;
      role: AiKeyRole;
      enabled: boolean;
      isDefault: boolean;
      priority: number;
    }>,
  ) => Promise<void>;
  onDeleteKey: (tenantId: string, keyId: string) => Promise<void>;
  onTestKey: (
    tenantId: string,
    keyId: string,
  ) => Promise<{ ok: boolean; latencyMs: number; message: string }>;
  onBulkKeys?: (
    tenantId: string,
    ids: string[],
    action: BulkIntegrationAction,
  ) => Promise<{ affectedCount: number; missingIds: string[] }>;
}

const ADD_KEY_STEPS: GuidedModalStep[] = [
  {
    id: 'provider',
    label: 'Escolher provedor',
    description: 'Selecione o provedor de IA e consulte o passo a passo rápido para obter sua chave.',
  },
  {
    id: 'credentials',
    label: 'Credenciais e modelo',
    description: 'Cole sua chave de API, escolha o modelo preferencial e salve com criptografia no cofre.',
  },
];

export function TenantApiKeysView({
  tenants,
  activeTenantId,
  providers,
  vaultPersistent,
  onAddKey,
  onUpdateKey,
  onDeleteKey,
  onTestKey,
  onBulkKeys,
}: TenantApiKeysViewProps) {
  const [targetTenantId, setTargetTenantId] = useState<string>(activeTenantId);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [modalStep, setModalStep] = useState(0);

  const [providerId, setProviderId] = useState<AiProviderId>('gemini');
  const [label, setLabel] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [model, setModel] = useState<string>(AI_PROVIDER_MAP.gemini.defaultModel);
  const [customModelMode, setCustomModelMode] = useState(false);
  const [role, setRole] = useState<AiKeyRole>('geral');
  const [baseUrl, setBaseUrl] = useState('');
  const [isDefault, setIsDefault] = useState(true);

  const [saving, setSaving] = useState(false);
  const [busyKeyId, setBusyKeyId] = useState<string | null>(null);
  const [testingKeyId, setTestingKeyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todos' | 'ativas' | 'pausadas'>('todos');
  const [providerFilter, setProviderFilter] = useState<string>('todos');
  const [roleFilter, setRoleFilter] = useState<string>('todos');
  const [copiedModelKeyId, setCopiedModelKeyId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<
    | { kind: 'single_delete'; key: TenantAiKeyPublic }
    | { kind: 'bulk'; action: BulkIntegrationAction; ids: string[] }
    | null
  >(null);

  useEffect(() => {
    if (!tenants.some((t) => t.id === targetTenantId)) {
      setTargetTenantId(activeTenantId);
    }
  }, [tenants, activeTenantId, targetTenantId]);

  useEffect(() => {
    setSelectedIds([]);
    setPendingConfirm(null);
  }, [targetTenantId]);

  const targetTenant = useMemo(
    () => tenants.find((t) => t.id === targetTenantId) ?? tenants[0] ?? null,
    [tenants, targetTenantId],
  );

  const tenantKeys: TenantAiKeyPublic[] = useMemo(() => {
    const raw = targetTenant?.aiKeys ?? [];
    return raw.slice().sort((a, b) => a.priority - b.priority);
  }, [targetTenant]);

  const filteredKeys = useMemo(
    () =>
      filterTenantAiKeys(tenantKeys, {
        search: searchQuery,
        status: statusFilter,
        provider: providerFilter,
        role: roleFilter,
      }),
    [tenantKeys, searchQuery, statusFilter, providerFilter, roleFilter],
  );

  const filteredIdSet = useMemo(() => new Set(filteredKeys.map((k) => k.id)), [filteredKeys]);
  const visibleSelectedIds = useMemo(
    () => selectedIds.filter((id) => filteredIdSet.has(id)),
    [selectedIds, filteredIdSet],
  );
  const allVisibleSelected =
    filteredKeys.length > 0 && visibleSelectedIds.length === filteredKeys.length;

  const selectedSpec = AI_PROVIDER_MAP[providerId] ?? providers[0];

  const handleSelectProvider = (nextId: AiProviderId) => {
    setProviderId(nextId);
    const spec = AI_PROVIDER_MAP[nextId];
    setModel(spec.defaultModel);
    setCustomModelMode(false);
    setBaseUrl('');
    setErrorMsg(null);
  };

  const openAddKeyModal = (initialProvider?: AiProviderId, initialStep = 0) => {
    if (initialProvider) {
      handleSelectProvider(initialProvider);
    }
    setErrorMsg(null);
    setModalStep(initialStep);
    setAddModalOpen(true);
  };

  const submitKey = async () => {
    if (!targetTenant) return;
    setErrorMsg(null);
    setFeedback(null);

    if (apiKey.trim().length < 8) {
      setErrorMsg('Informe uma chave de API válida (mínimo 8 caracteres).');
      return;
    }
    if (selectedSpec.requiresBaseUrl && !baseUrl.trim()) {
      setErrorMsg('Informe a URL base HTTPS para provedor customizado.');
      return;
    }

    setSaving(true);
    try {
      await onAddKey(targetTenant.id, {
        providerId,
        label: label.trim() || `${selectedSpec.name} #${tenantKeys.length + 1}`,
        apiKey: apiKey.trim(),
        model: model.trim() || selectedSpec.defaultModel,
        role,
        baseUrl: baseUrl.trim() || undefined,
        isDefault: isDefault || tenantKeys.length === 0,
      });
      setLabel('');
      setApiKey('');
      setShowKey(false);
      setBaseUrl('');
      setIsDefault(false);
      setFeedback(
        `Chave "${selectedSpec.name}" salva com criptografia no cofre de ${targetTenant.companyName}.`,
      );
      setAddModalOpen(false);
      setModalStep(0);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar chave de API.');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitKey();
  };

  const handleKeyMutation = async (
    keyId: string,
    successText: string,
    fn: () => Promise<void>,
  ) => {
    setBusyKeyId(keyId);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await fn();
      setFeedback(successText);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar chave.');
    } finally {
      setBusyKeyId(null);
    }
  };

  const handleTest = async (key: TenantAiKeyPublic) => {
    if (!targetTenant) return;
    setTestingKeyId(key.id);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await onTestKey(targetTenant.id, key.id);
      if (res.ok) {
        setFeedback(`${key.label}: ${res.message}`);
      } else {
        setErrorMsg(`${key.label}: ${res.message}`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao testar conexão com o provedor.');
    } finally {
      setTestingKeyId(null);
    }
  };

  const toggleSelectKey = (keyId: string) => {
    setSelectedIds((prev) =>
      prev.includes(keyId) ? prev.filter((id) => id !== keyId) : [...prev, keyId],
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !filteredIdSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredKeys.map((k) => k.id)])));
    }
  };

  const handleExportCsv = () => {
    const csv = exportAiKeysToCsv(filteredKeys);
    downloadCsvFile(`chaves-api-${targetTenant?.slug ?? 'tenant'}.csv`, csv);
    setFeedback(
      `Exportadas ${filteredKeys.length} chave(s) para CSV (somente metadados mascarados, sem segredos).`,
    );
  };

  const executeConfirmedAction = async () => {
    if (!targetTenant || !pendingConfirm) return;
    setErrorMsg(null);
    setFeedback(null);
    if (pendingConfirm.kind === 'single_delete') {
      const targetKey = pendingConfirm.key;
      setPendingConfirm(null);
      await handleKeyMutation(
        targetKey.id,
        `Chave "${targetKey.label}" removida do cofre.`,
        () => onDeleteKey(targetTenant.id, targetKey.id),
      );
      setSelectedIds((prev) => prev.filter((id) => id !== targetKey.id));
      return;
    }

    const { action, ids } = pendingConfirm;
    setPendingConfirm(null);
    if (!onBulkKeys) return;
    setBulkBusy(true);
    try {
      const res = await onBulkKeys(targetTenant.id, ids, action);
      const labelAction =
        action === 'delete'
          ? 'removida(s)'
          : action === 'enable'
            ? 'ativada(s)'
            : 'pausada(s)';
      setFeedback(`${res.affectedCount} chave(s) ${labelAction} em lote.`);
      setSelectedIds([]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao executar ação em lote.');
    } finally {
      setBulkBusy(false);
    }
  };

  const metrics = useMemo(() => computeApiKeyOpsMetrics(tenantKeys), [tenantKeys]);
  const hasFilters =
    Boolean(searchQuery.trim()) ||
    statusFilter !== 'todos' ||
    providerFilter !== 'todos' ||
    roleFilter !== 'todos';

  const handleCopyModel = async (key: TenantAiKeyPublic) => {
    const ok = await safeCopyToClipboard(key.model);
    if (ok) {
      setCopiedModelKeyId(key.id);
      setTimeout(
        () => setCopiedModelKeyId((prev) => (prev === key.id ? null : prev)),
        1600,
      );
    } else {
      setErrorMsg('Não foi possível copiar o identificador do modelo automaticamente.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Compact Header & Primary Action */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-0.5 min-w-0">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Cofre de Chaves de API e Provedores de IA (BYOK)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Gerencie suas chaves com failover automático entre {providers.length} provedores suportados.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {tenants.length > 1 && (
            <select
              id="vault-tenant-select"
              aria-label="Tenant em configuração"
              value={targetTenant?.id ?? ''}
              onChange={(e) => {
                setTargetTenantId(e.target.value);
                setFeedback(null);
                setErrorMsg(null);
              }}
              className="px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.companyName} ({t.aiKeys?.length ?? 0})
                </option>
              ))}
            </select>
          )}

          {tenantKeys.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
          )}

          <button
            type="button"
            data-testid="open-add-apikey-modal"
            onClick={() => openAddKeyModal(undefined, 0)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Adicionar chave de IA
          </button>
        </div>
      </section>

      {/* Summary KPI Strip */}
      <section
        aria-label="Resumo operacional de chaves de API"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Chaves ativas
          </p>
          <p className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {metrics.activeKeys}
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
              {' '}/ {metrics.totalKeys}
            </span>
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Provedores conectados
          </p>
          <p className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {metrics.uniqueProviders}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Testadas com sucesso
          </p>
          <p className="mt-1 text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {metrics.testedOkCount}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Falhas no último teste
          </p>
          <p
            className={`mt-1 text-lg font-bold font-mono tabular-nums ${
              metrics.testedErrorCount > 0
                ? 'text-red-700 dark:text-red-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {metrics.testedErrorCount}
          </p>
        </div>
      </section>

      {feedback && (
        <div
          role="status"
          className="px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg"
        >
          {feedback}
        </div>
      )}
      {errorMsg && !addModalOpen && (
        <div
          role="alert"
          className="px-4 py-2.5 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-lg"
        >
          {errorMsg}
        </div>
      )}

      {pendingConfirm && (
        <div
          role="alertdialog"
          aria-live="assertive"
          className="px-4 py-3 text-xs bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p className="text-amber-950 dark:text-amber-100 font-medium">
            {pendingConfirm.kind === 'single_delete'
              ? `Confirmar exclusão permanente da chave "${pendingConfirm.key.label}" (${pendingConfirm.key.maskedKey})?`
              : pendingConfirm.action === 'delete'
                ? `Confirmar exclusão permanente de ${pendingConfirm.ids.length} chave(s) selecionada(s)?`
                : `Confirmar ${pendingConfirm.action === 'enable' ? 'ativação' : 'pausa'} de ${pendingConfirm.ids.length} chave(s) selecionada(s)?`}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPendingConfirm(null)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void executeConfirmedAction()}
              className={`px-3 py-1.5 text-xs font-semibold text-white rounded-md cursor-pointer disabled:opacity-60 ${
                pendingConfirm.kind === 'single_delete' || pendingConfirm.action === 'delete'
                  ? 'bg-red-700 hover:bg-red-800'
                  : 'bg-emerald-700 hover:bg-emerald-800'
              }`}
            >
              Confirmar
            </button>
          </div>
        </div>
      )}

      {/* Vault List: Directly visible without scrolling */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Chaves cadastradas — {targetTenant?.companyName}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ordem de failover automático: a chave principal responde primeiro, seguida pelas próximas ativas.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
            {metrics.activeKeys} ativa{metrics.activeKeys === 1 ? '' : 's'} · {metrics.totalKeys}{' '}
            cadastrada{metrics.totalKeys === 1 ? '' : 's'}
          </span>
        </div>

        {tenantKeys.length > 0 && (
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {onBulkKeys && (
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200 mr-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAllVisible}
                    aria-label="Selecionar todas as chaves visíveis"
                    className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-600"
                  />
                  Todas
                </label>
              )}
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
                {(
                  [
                    { id: 'todos', label: 'Todas' },
                    { id: 'ativas', label: 'Ativas' },
                    { id: 'pausadas', label: 'Pausadas' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      statusFilter === tab.id
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <select
                aria-label="Filtrar por provedor"
                value={providerFilter}
                onChange={(e) => setProviderFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="todos">Todos os provedores</option>
                {providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filtrar por função"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="todos">Todas as funções</option>
                {(Object.keys(AI_KEY_ROLE_LABELS) as AiKeyRole[]).map((r) => (
                  <option key={r} value={r}>
                    {AI_KEY_ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                aria-label="Buscar chaves de API"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar apelido, modelo ou provedor..."
                className="w-full lg:w-64 pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
        )}

        {onBulkKeys && visibleSelectedIds.length > 0 && (
          <div className="px-5 py-2.5 border-b border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-emerald-900 dark:text-emerald-200">
              {visibleSelectedIds.length} chave(s) selecionada(s)
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() =>
                  setPendingConfirm({ kind: 'bulk', action: 'enable', ids: visibleSelectedIds })
                }
                className="px-2.5 py-1 font-medium text-emerald-800 dark:text-emerald-200 bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-md hover:bg-emerald-50 dark:hover:bg-emerald-950/60 cursor-pointer"
              >
                Ativar selecionadas
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() =>
                  setPendingConfirm({ kind: 'bulk', action: 'disable', ids: visibleSelectedIds })
                }
                className="px-2.5 py-1 font-medium text-amber-800 dark:text-amber-200 bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 rounded-md hover:bg-amber-50 dark:hover:bg-amber-950/60 cursor-pointer"
              >
                Pausar selecionadas
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() =>
                  setPendingConfirm({ kind: 'bulk', action: 'delete', ids: visibleSelectedIds })
                }
                className="px-2.5 py-1 font-medium text-red-700 dark:text-red-300 bg-white dark:bg-slate-800 border border-red-300 dark:border-red-700 rounded-md hover:bg-red-50 dark:hover:bg-red-950/60 cursor-pointer"
              >
                Excluir selecionadas
              </button>
            </div>
          </div>
        )}

        {tenantKeys.length === 0 ? (
          <div className="p-8 text-center space-y-4">
            <KeyRound className="w-6 h-6 text-slate-400 mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Nenhuma chave própria cadastrada ainda
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Escolha um provedor abaixo para abrir o passo a passo guiado e conectar sua chave em segundos.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {providers.slice(0, 5).map((spec) => (
                <button
                  key={spec.id}
                  type="button"
                  onClick={() => openAddKeyModal(spec.id, 0)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:border-emerald-700 hover:text-emerald-800 dark:hover:text-emerald-300 rounded-lg transition-colors cursor-pointer"
                >
                  Configurar {spec.name}
                </button>
              ))}
            </div>
          </div>
        ) : filteredKeys.length === 0 ? (
          <div className="p-8 text-center space-y-2.5 text-xs text-slate-500 dark:text-slate-400">
            <p>Nenhuma chave encontrada para os filtros aplicados.</p>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('todos');
                  setProviderFilter('todos');
                  setRoleFilter('todos');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md cursor-pointer"
              >
                Limpar filtros
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredKeys.map((key) => {
              const idx = tenantKeys.findIndex((k) => k.id === key.id);
              const spec = AI_PROVIDER_MAP[key.providerId];
              const isBusy = busyKeyId === key.id;
              const isTesting = testingKeyId === key.id;
              const checked = selectedIds.includes(key.id);

              return (
                <li
                  key={key.id}
                  className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    {onBulkKeys && (
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelectKey(key.id)}
                        aria-label={`Selecionar chave ${key.label}`}
                        className="mt-1.5 w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-600 shrink-0"
                      />
                    )}
                    <div className="flex flex-col items-center gap-0.5 pt-0.5 shrink-0">
                      <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                        #{idx + 1}
                      </span>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx <= 0 || isBusy || !targetTenant}
                          aria-label={`Subir prioridade de ${key.label}`}
                          onClick={() =>
                            targetTenant &&
                            void handleKeyMutation(
                              key.id,
                              `Prioridade de "${key.label}" atualizada.`,
                              () => onUpdateKey(targetTenant.id, key.id, { priority: idx }),
                            )
                          }
                          className="p-0.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === tenantKeys.length - 1 || isBusy || !targetTenant}
                          aria-label={`Descer prioridade de ${key.label}`}
                          onClick={() =>
                            targetTenant &&
                            void handleKeyMutation(
                              key.id,
                              `Prioridade de "${key.label}" atualizada.`,
                              () => onUpdateKey(targetTenant.id, key.id, { priority: idx + 2 }),
                            )
                          }
                          className="p-0.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {key.label}
                        </span>
                        {key.isDefault && (
                          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            · Principal
                          </span>
                        )}
                        <span
                          className={`text-xs font-medium ${
                            key.enabled
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          · {key.enabled ? 'Ativa' : 'Pausada'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {spec?.name ?? key.providerId}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-mono text-slate-700 dark:text-slate-300">
                          {key.model}
                          <button
                            type="button"
                            aria-label={`Copiar modelo ${key.model}`}
                            title="Copiar ID do modelo"
                            onClick={() => void handleCopyModel(key)}
                            className="p-0.5 text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer"
                          >
                            {copiedModelKeyId === key.id ? (
                              <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-600 dark:text-slate-300">
                          {key.maskedKey}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{AI_KEY_ROLE_LABELS[key.role]}</span>
                      </div>

                      {key.baseUrl && (
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                          Endpoint: {key.baseUrl}
                        </p>
                      )}

                      {key.lastTestMessage && (
                        <p
                          className={`text-xs ${
                            key.lastTestOk
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-700 dark:text-red-400'
                          }`}
                        >
                          Último teste: {key.lastTestMessage}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!key.isDefault && (
                      <button
                        type="button"
                        disabled={isBusy || !targetTenant}
                        onClick={() =>
                          targetTenant &&
                          void handleKeyMutation(
                            key.id,
                            `"${key.label}" definida como chave principal.`,
                            () => onUpdateKey(targetTenant.id, key.id, { isDefault: true }),
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-md whitespace-nowrap cursor-pointer"
                      >
                        <Star className="w-3.5 h-3.5" />
                        Definir principal
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isTesting || isBusy}
                      onClick={() => void handleTest(key)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md whitespace-nowrap cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      {isTesting ? 'Testando...' : 'Testar'}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy || !targetTenant}
                      onClick={() =>
                        targetTenant &&
                        void handleKeyMutation(
                          key.id,
                          key.enabled
                            ? `"${key.label}" pausada.`
                            : `"${key.label}" reativada.`,
                          () => onUpdateKey(targetTenant.id, key.id, { enabled: !key.enabled }),
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md whitespace-nowrap cursor-pointer"
                    >
                      {key.enabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      {key.enabled ? 'Pausar' : 'Ativar'}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy || !targetTenant}
                      aria-label={`Remover chave ${key.label}`}
                      onClick={() => setPendingConfirm({ kind: 'single_delete', key })}
                      className="p-1.5 text-slate-400 hover:text-red-700 dark:hover:text-red-400 border border-transparent hover:border-red-200 dark:hover:border-red-800 rounded-md cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Guided Modal: Add AI Provider Key (2 Steps) */}
      <GuidedConfigModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title={`Adicionar chave de IA — ${targetTenant?.companyName ?? 'Tenant'}`}
        subtitle="Escolha o provedor desejado e informe sua chave para criptografar no cofre."
        steps={ADD_KEY_STEPS}
        currentStep={modalStep}
        onStepChange={setModalStep}
        size="lg"
        footerStatus={
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Provedor selecionado:{' '}
            <strong className="text-slate-800 dark:text-slate-100">{selectedSpec.name}</strong>
          </span>
        }
        primaryAction={
          <button
            type="button"
            disabled={saving}
            onClick={() => void submitKey()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            {saving ? 'Salvando...' : 'Salvar chave no cofre'}
          </button>
        }
      >
        {errorMsg && modalStep === 0 && (
          <p
            role="alert"
            className="mb-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-md px-3 py-2"
          >
            {errorMsg}
          </p>
        )}

        {modalStep === 0 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {providers.map((spec) => {
                const selected = spec.id === providerId;
                const caps = [
                  'Texto',
                  spec.supportsVision ? 'Visão' : null,
                  spec.supportsAudio ? 'Áudio' : null,
                ]
                  .filter(Boolean)
                  .join(' · ');

                return (
                  <button
                    key={spec.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleSelectProvider(spec.id)}
                    className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                      selected
                        ? 'border-emerald-700 dark:border-emerald-500 ring-1 ring-emerald-700 dark:ring-emerald-500 bg-emerald-50/30 dark:bg-emerald-950/40'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 bg-white dark:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {spec.name}
                      </span>
                      {selected && (
                        <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{caps}</p>
                    <p className="mt-1 text-[11px] font-mono text-slate-400 dark:text-slate-500 truncate">
                      {spec.defaultModel}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg p-4 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
                <div className="flex items-center gap-2 min-w-0">
                  <BookOpen className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    Como obter sua chave — {selectedSpec.name}
                  </h4>
                </div>
                {selectedSpec.consoleUrl && (
                  <a
                    href={selectedSpec.consoleUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
                  >
                    Abrir {selectedSpec.consoleName}
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>

              <ol className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                {selectedSpec.setupSteps.map((step, index) => (
                  <li key={`${selectedSpec.id}-step-${index}`} className="flex items-start gap-2">
                    <span className="font-mono tabular-nums font-semibold text-emerald-800 dark:text-emerald-400 shrink-0">
                      {index + 1}.
                    </span>
                    <span className="leading-relaxed">{step}</span>
                  </li>
                ))}
              </ol>

              <p className="pt-2 border-t border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-400">
                <strong className="text-slate-800 dark:text-slate-200">Nota:</strong>{' '}
                {selectedSpec.billingNote}
              </p>
            </div>
          </div>
        )}

        {modalStep === 1 && (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="aikey-label"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Apelido da chave
                </label>
                <input
                  id="aikey-label"
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder={`Ex: ${selectedSpec.name} Principal`}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="aikey-role"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Uso preferencial
                </label>
                <select
                  id="aikey-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as AiKeyRole)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  {(Object.keys(AI_KEY_ROLE_LABELS) as AiKeyRole[]).map((r) => (
                    <option key={r} value={r}>
                      {AI_KEY_ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="aikey-secret"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Chave de API ({selectedSpec.keyPrefixHint})
              </label>
              <div className="relative">
                <input
                  id="aikey-secret"
                  type={showKey ? 'text' : 'password'}
                  autoComplete="off"
                  required
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={
                    selectedSpec.id === 'custom'
                      ? 'Cole sua chave Bearer do endpoint...'
                      : `Cole sua chave ${selectedSpec.keyPrefixHint}`
                  }
                  className="w-full pl-3 pr-10 py-2 text-sm font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <button
                  type="button"
                  aria-label={showKey ? 'Ocultar chave de API' : 'Mostrar chave de API'}
                  onClick={() => setShowKey((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="aikey-model"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Modelo de IA
                </label>
                <button
                  type="button"
                  onClick={() => setCustomModelMode((v) => !v)}
                  className="text-[11px] text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  {customModelMode ? 'Usar lista sugerida' : 'Digitar outro modelo'}
                </button>
              </div>
              {customModelMode ? (
                <input
                  id="aikey-model"
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="id-do-modelo"
                  className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              ) : (
                <select
                  id="aikey-model"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  {selectedSpec.suggestedModels.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {selectedSpec.requiresBaseUrl && (
              <div className="space-y-1.5">
                <label
                  htmlFor="aikey-baseurl"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  URL Base do Endpoint (HTTPS)
                </label>
                <input
                  id="aikey-baseurl"
                  type="url"
                  required
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://api.together.xyz/v1"
                  className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>
            )}

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-600"
              />
              Definir como chave principal deste tenant
            </label>

            {errorMsg && (
              <p
                role="alert"
                className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-md px-3 py-2"
              >
                {errorMsg}
              </p>
            )}

            <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>
                Chaves protegidas com criptografia no servidor — nunca exibidas em texto puro após salvas.
                {!vaultPersistent && ' Modo de cofre temporário ativo nesta instância.'}
              </span>
            </p>
          </form>
        )}
      </GuidedConfigModal>
    </div>
  );
}
