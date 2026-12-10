import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Pause,
  Play,
  Plus,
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
import type { TenantRecord } from '../../shared/tenants';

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
}

export function TenantApiKeysView({
  tenants,
  activeTenantId,
  providers,
  vaultPersistent,
  onAddKey,
  onUpdateKey,
  onDeleteKey,
  onTestKey,
}: TenantApiKeysViewProps) {
  const [targetTenantId, setTargetTenantId] = useState<string>(activeTenantId);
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
  const [showAllGuides, setShowAllGuides] = useState(false);

  useEffect(() => {
    if (!tenants.some((t) => t.id === targetTenantId)) {
      setTargetTenantId(activeTenantId);
    }
  }, [tenants, activeTenantId, targetTenantId]);

  const targetTenant = useMemo(
    () => tenants.find((t) => t.id === targetTenantId) ?? tenants[0] ?? null,
    [tenants, targetTenantId],
  );

  const tenantKeys: TenantAiKeyPublic[] = useMemo(() => {
    const raw = targetTenant?.aiKeys ?? [];
    return raw.slice().sort((a, b) => a.priority - b.priority);
  }, [targetTenant]);

  const selectedSpec = AI_PROVIDER_MAP[providerId] ?? providers[0];

  const handleSelectProvider = (nextId: AiProviderId) => {
    setProviderId(nextId);
    const spec = AI_PROVIDER_MAP[nextId];
    setModel(spec.defaultModel);
    setCustomModelMode(false);
    setBaseUrl('');
    setErrorMsg(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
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
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar chave de API.');
    } finally {
      setSaving(false);
    }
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

  const activeCount = tenantKeys.filter((k) => k.enabled).length;

  return (
    <div className="space-y-6">
      {/* Header & Tenant Selector */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900">
            Cofre de Chaves de API e Provedores de IA (BYOK)
          </h2>
          <p className="text-xs text-slate-600 max-w-2xl">
            Cadastre quantas chaves quiser para cada tenant e escolha livremente o provedor de sua
            preferência. Se a chave principal atingir limite ou cota, o sistema alterna
            automaticamente para as próximas chaves ativas na fila de failover.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end gap-3 shrink-0">
          <div className="space-y-1">
            <label htmlFor="vault-tenant-select" className="block text-xs font-medium text-slate-700">
              Tenant em configuração
            </label>
            <select
              id="vault-tenant-select"
              value={targetTenant?.id ?? ''}
              onChange={(e) => {
                setTargetTenantId(e.target.value);
                setFeedback(null);
                setErrorMsg(null);
              }}
              className="w-full sm:w-72 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.companyName} ({t.aiKeys?.length ?? 0} chave{(t.aiKeys?.length ?? 0) === 1 ? '' : 's'})
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Builder: Select Provider + Add Unlimited Keys */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Adicionar nova chave para {targetTenant?.companyName ?? 'o tenant'}
            </h3>
            <p className="text-xs text-slate-500">
              Passo 1: escolha o provedor · Passo 2: cole sua chave e selecione o modelo.
            </p>
          </div>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {providers.length} provedores suportados
          </span>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left: Provider Selector Grid */}
          <div className="xl:col-span-7 space-y-3">
            <p className="text-xs font-medium text-slate-700">1. Escolha o provedor de IA</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                    className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                      selected
                        ? 'border-emerald-700 ring-1 ring-emerald-700 bg-emerald-50/30'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-slate-900 truncate">{spec.name}</span>
                      {selected && <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">{caps}</p>
                    <p className="mt-1.5 text-[11px] font-mono text-slate-400 truncate">
                      {spec.defaultModel}
                    </p>
                  </button>
                );
              })}
            </div>
            {/* Provider-specific step-by-step setup guide */}
            <div className="bg-slate-50/70 border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
                <div className="flex items-center gap-2 min-w-0">
                  <BookOpen className="w-4 h-4 text-emerald-700 shrink-0" />
                  <h4 className="text-xs font-semibold text-slate-900 truncate">
                    Como obter e adicionar sua chave — {selectedSpec.name}
                  </h4>
                </div>
                {selectedSpec.consoleUrl && (
                  <a
                    href={selectedSpec.consoleUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:text-emerald-900 hover:underline whitespace-nowrap shrink-0"
                  >
                    Abrir {selectedSpec.consoleName}
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>

              <ol className="space-y-2 text-xs text-slate-700">
                {selectedSpec.setupSteps.map((step, index) => (
                  <li key={`${selectedSpec.id}-step-${index}`} className="flex items-start gap-2.5">
                    <span className="font-mono tabular-nums font-semibold text-emerald-800 shrink-0">
                      {index + 1}.
                    </span>
                    <span className="leading-relaxed">{step}</span>
                  </li>
                ))}
              </ol>

              <p className="pt-2.5 border-t border-slate-200 text-[11px] leading-relaxed text-slate-600">
                <span className="font-semibold text-slate-800">Nota sobre créditos e recursos:</span>{' '}
                {selectedSpec.billingNote}
              </p>
            </div>
          </div>

          {/* Right: Easy Key Registration Form */}
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="xl:col-span-5 bg-slate-50/80 border border-slate-200 rounded-lg p-5 space-y-4"
            noValidate
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <p className="text-xs font-semibold text-slate-900">
                2. Credenciais — {selectedSpec.name}
              </p>
              <span className="text-[11px] font-mono text-slate-500 shrink-0 whitespace-nowrap">{selectedSpec.vendor}</span>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="aikey-label" className="block text-xs font-medium text-slate-700">
                Apelido da chave
              </label>
              <input
                id="aikey-label"
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder={`Ex: ${selectedSpec.name} Principal`}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="aikey-secret" className="block text-xs font-medium text-slate-700">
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
                  className="w-full pl-3 pr-10 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <button
                  type="button"
                  aria-label={showKey ? 'Ocultar chave de API' : 'Mostrar chave de API'}
                  onClick={() => setShowKey((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="aikey-model" className="block text-xs font-medium text-slate-700">
                    Modelo
                  </label>
                  <button
                    type="button"
                    onClick={() => setCustomModelMode((v) => !v)}
                    className="text-[11px] text-emerald-700 hover:underline cursor-pointer"
                  >
                    {customModelMode ? 'Usar lista' : 'Digitar outro'}
                  </button>
                </div>
                {customModelMode ? (
                  <input
                    id="aikey-model"
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="id-do-modelo"
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900"
                  />
                ) : (
                  <select
                    id="aikey-model"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
                  >
                    {selectedSpec.suggestedModels.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="aikey-role" className="block text-xs font-medium text-slate-700">
                  Uso preferencial
                </label>
                <select
                  id="aikey-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as AiKeyRole)}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
                >
                  {(Object.keys(AI_KEY_ROLE_LABELS) as AiKeyRole[]).map((r) => (
                    <option key={r} value={r}>
                      {AI_KEY_ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedSpec.requiresBaseUrl && (
              <div className="space-y-1.5">
                <label htmlFor="aikey-baseurl" className="block text-xs font-medium text-slate-700">
                  URL Base do Endpoint (HTTPS)
                </label>
                <input
                  id="aikey-baseurl"
                  type="url"
                  required
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://api.together.xyz/v1"
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
            )}

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              Definir como chave principal deste tenant
            </label>

            {errorMsg && (
              <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                {errorMsg}
              </p>
            )}
            {feedback && (
              <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">
                {feedback}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {saving ? 'Salvando no cofre...' : 'Salvar chave no cofre do tenant'}
            </button>

            <p className="text-[11px] text-slate-500 flex items-start gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
              <span>
                Chaves protegidas com criptografia no servidor — após salvas, nunca mais são
                exibidas em texto puro no navegador.
                {!vaultPersistent &&
                  ' Modo de cofre temporário ativo nesta instância.'}
              </span>
            </p>
          </form>
        </div>

        {/* Expandable Quick Reference Guide for All 9 Providers */}
        <div className="pt-4 border-t border-slate-200 space-y-4">
          <button
            type="button"
            aria-expanded={showAllGuides}
            onClick={() => setShowAllGuides((open) => !open)}
            className="w-full flex items-center justify-between gap-3 text-left text-xs font-semibold text-slate-800 hover:text-emerald-800 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-700 shrink-0" />
              Ver instruções passo a passo de todos os {providers.length} provedores
            </span>
            {showAllGuides ? (
              <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
            )}
          </button>

          {showAllGuides && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {providers.map((spec) => {
                const isCurrent = spec.id === providerId;
                return (
                  <article
                    key={`guide-${spec.id}`}
                    className={`rounded-lg border p-4 space-y-3 flex flex-col justify-between ${
                      isCurrent
                        ? 'border-emerald-700 bg-emerald-50/20'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-200">
                        <div className="min-w-0">
                          <h4 className="text-xs font-semibold text-slate-900">{spec.name}</h4>
                          <p className="text-[11px] font-mono text-slate-500 truncate">
                            Formato: {spec.keyPrefixHint}
                          </p>
                        </div>
                        {spec.consoleUrl && (
                          <a
                            href={spec.consoleUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 hover:underline whitespace-nowrap shrink-0"
                          >
                            {spec.consoleName}
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>

                      <ol className="space-y-1.5 text-[11px] text-slate-600">
                        {spec.setupSteps.map((step, idx) => (
                          <li key={`all-${spec.id}-${idx}`} className="flex items-start gap-2">
                            <span className="font-mono tabular-nums font-semibold text-slate-800 shrink-0">
                              {idx + 1}.
                            </span>
                            <span className="leading-snug">{step}</span>
                          </li>
                        ))}
                      </ol>

                      <p className="text-[11px] text-slate-500 leading-snug pt-1">
                        {spec.billingNote}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectProvider(spec.id)}
                      className={`w-full px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                        isCurrent
                          ? 'border-emerald-700 bg-emerald-700 text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {isCurrent ? 'Selecionado no formulário' : `Usar ${spec.name}`}
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Vault List: All Registered Keys for Selected Tenant */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Chaves cadastradas — {targetTenant?.companyName}
            </h3>
            <p className="text-xs text-slate-500">
              Ordem de execução automática (failover): a chave principal é usada primeiro, seguida
              pelas demais chaves ativas por prioridade.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-600">
            {activeCount} ativa{activeCount === 1 ? '' : 's'} · {tenantKeys.length} cadastrada
            {tenantKeys.length === 1 ? '' : 's'}
          </span>
        </div>

        {tenantKeys.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <KeyRound className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-900">
              Nenhuma chave própria cadastrada neste tenant ainda
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Use o formulário acima para adicionar chaves do Google Gemini, OpenAI, Anthropic,
              Groq, OpenRouter, DeepSeek ou qualquer endpoint compatível. Você pode cadastrar
              múltiplas chaves para redundância e backup automático.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200">
            {tenantKeys.map((key, idx) => {
              const spec = AI_PROVIDER_MAP[key.providerId];
              const isBusy = busyKeyId === key.id;
              const isTesting = testingKeyId === key.id;

              return (
                <li
                  key={key.id}
                  className="px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="flex flex-col items-center gap-0.5 pt-0.5 shrink-0">
                      <span className="text-xs font-mono font-semibold text-slate-500 tabular-nums">
                        #{idx + 1}
                      </span>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0 || isBusy || !targetTenant}
                          aria-label={`Subir prioridade de ${key.label}`}
                          onClick={() =>
                            targetTenant &&
                            void handleKeyMutation(
                              key.id,
                              `Prioridade de "${key.label}" atualizada.`,
                              () => onUpdateKey(targetTenant.id, key.id, { priority: idx }),
                            )
                          }
                          className="p-0.5 text-slate-400 hover:text-slate-800 disabled:opacity-30 cursor-pointer"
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
                          className="p-0.5 text-slate-400 hover:text-slate-800 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-semibold text-slate-900">{key.label}</span>
                        {key.isDefault && (
                          <span className="text-xs font-semibold text-emerald-700">· Principal</span>
                        )}
                        <span
                          className={`text-xs font-medium ${
                            key.enabled ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          · {key.enabled ? 'Ativa' : 'Pausada'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                        <span className="font-medium text-slate-700">{spec?.name ?? key.providerId}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-700">{key.model}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-600">{key.maskedKey}</span>
                        <span aria-hidden="true">·</span>
                        <span>{AI_KEY_ROLE_LABELS[key.role]}</span>
                      </div>

                      {key.baseUrl && (
                        <p className="text-[11px] font-mono text-slate-500 truncate">
                          Endpoint: {key.baseUrl}
                        </p>
                      )}

                      {key.lastTestMessage && (
                        <p
                          className={`text-xs ${
                            key.lastTestOk ? 'text-emerald-700' : 'text-red-700'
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
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md whitespace-nowrap cursor-pointer"
                      >
                        <Star className="w-3.5 h-3.5" />
                        Definir principal
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isTesting || isBusy}
                      onClick={() => void handleTest(key)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap cursor-pointer"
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
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap cursor-pointer"
                    >
                      {key.enabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      {key.enabled ? 'Pausar' : 'Ativar'}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy || !targetTenant}
                      aria-label={`Remover chave ${key.label}`}
                      onClick={() =>
                        targetTenant &&
                        void handleKeyMutation(
                          key.id,
                          `Chave "${key.label}" removida do cofre.`,
                          () => onDeleteKey(targetTenant.id, key.id),
                        )
                      }
                      className="p-1.5 text-slate-400 hover:text-red-700 border border-transparent hover:border-red-200 rounded-md cursor-pointer"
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
    </div>
  );
}
