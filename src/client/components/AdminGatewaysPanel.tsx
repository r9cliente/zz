import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Coins,
  Copy,
  CreditCard,
  ExternalLink,
  KeyRound,
  Save,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { PLAN_SPECS, type PlanId, type TenantRecord } from '../../shared/tenants';
import {
  EXTERNAL_GATEWAY_IDS,
  PAYMENT_GATEWAY_META,
  isValidWeb3Address,
  type ExternalGatewayId,
  type GatewayConfigPublic,
  type PaymentGatewayCategory,
} from '../../shared/billing';
import { safeCopyToClipboard } from '../utils/clipboard';

interface AdminGatewaysPanelProps {
  gateways: GatewayConfigPublic[];
  tenants: TenantRecord[];
  onSaveGateway: (
    gatewayId: ExternalGatewayId,
    patch: {
      enabled: boolean;
      mode: 'test' | 'live';
      acceptPix: boolean;
      acceptCard: boolean;
      acceptBoleto: boolean;
      acceptWallet?: boolean;
      acceptCrypto?: boolean;
      walletAddress?: string;
      supportedNetworks?: string[];
      supportedTokens?: string[];
      autoRenewLicenses: boolean;
      planPriceIds: Record<Exclude<PlanId, 'trial'>, string>;
    },
  ) => Promise<void>;
  onCreateCheckout: (payload: {
    gateway: ExternalGatewayId;
    tenantId: string;
    planId: Exclude<PlanId, 'trial'>;
  }) => Promise<{ checkoutUrl: string; sessionId: string; message: string }>;
}

type CategoryFilter = 'todos' | PaymentGatewayCategory;

const CATEGORY_TABS: Array<{ id: CategoryFilter; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'card_pix', label: 'Cartão & PIX' },
  { id: 'wallet', label: 'Carteiras Digitais' },
  { id: 'crypto', label: 'Cripto & Web3' },
];

function GatewayCategoryIcon({ category }: { category: PaymentGatewayCategory }) {
  if (category === 'wallet') {
    return <Wallet className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />;
  }
  if (category === 'crypto') {
    return <Coins className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />;
  }
  return <CreditCard className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />;
}

export function AdminGatewaysPanel({
  gateways,
  tenants,
  onSaveGateway,
  onCreateCheckout,
}: AdminGatewaysPanelProps) {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('todos');
  const [drafts, setDrafts] = useState<Record<ExternalGatewayId, GatewayConfigPublic>>(() => {
    const map = {} as Record<ExternalGatewayId, GatewayConfigPublic>;
    for (const g of gateways) {
      map[g.id] = {
        ...g,
        planPriceIds: { ...g.planPriceIds },
        supportedNetworks: g.supportedNetworks ? [...g.supportedNetworks] : undefined,
        supportedTokens: g.supportedTokens ? [...g.supportedTokens] : undefined,
      };
    }
    return map;
  });
  const [savingId, setSavingId] = useState<ExternalGatewayId | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null,
  );

  // Checkout link generator state
  const [checkoutGateway, setCheckoutGateway] = useState<ExternalGatewayId>('stripe');
  const [checkoutTenantId, setCheckoutTenantId] = useState<string>(tenants[0]?.id ?? '');
  const [checkoutPlanId, setCheckoutPlanId] = useState<Exclude<PlanId, 'trial'>>('pro');
  const [creatingCheckout, setCreatingCheckout] = useState(false);
  const [generatedCheckout, setGeneratedCheckout] = useState<{
    checkoutUrl: string;
    sessionId: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    setDrafts((prev) => {
      const next = { ...prev } as Record<ExternalGatewayId, GatewayConfigPublic>;
      for (const g of gateways) {
        if (!savingId || savingId !== g.id) {
          next[g.id] = {
            ...g,
            planPriceIds: { ...g.planPriceIds },
            supportedNetworks: g.supportedNetworks ? [...g.supportedNetworks] : undefined,
            supportedTokens: g.supportedTokens ? [...g.supportedTokens] : undefined,
          };
        }
      }
      return next;
    });
  }, [gateways, savingId]);

  useEffect(() => {
    if (tenants.length === 0) {
      setCheckoutTenantId('');
      return;
    }
    if (!tenants.some((t) => t.id === checkoutTenantId)) {
      setCheckoutTenantId(tenants[0].id);
    }
  }, [tenants, checkoutTenantId]);

  const orderedGateways = useMemo(() => {
    const byId = new Map(gateways.map((g) => [g.id, g]));
    return EXTERNAL_GATEWAY_IDS.map((id) => byId.get(id)).filter(
      (g): g is GatewayConfigPublic => Boolean(g),
    );
  }, [gateways]);

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      todos: orderedGateways.length,
      card_pix: 0,
      wallet: 0,
      crypto: 0,
    };
    for (const gw of orderedGateways) {
      const cat = PAYMENT_GATEWAY_META[gw.id].category;
      counts[cat] += 1;
    }
    return counts;
  }, [orderedGateways]);

  const visibleGateways = useMemo(() => {
    if (categoryFilter === 'todos') return orderedGateways;
    return orderedGateways.filter((gw) => PAYMENT_GATEWAY_META[gw.id].category === categoryFilter);
  }, [orderedGateways, categoryFilter]);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://seu-dominio.com.br';

  const updateDraft = (
    id: ExternalGatewayId,
    updater: (prev: GatewayConfigPublic) => GatewayConfigPublic,
  ) => {
    setDrafts((prev) => ({ ...prev, [id]: updater(prev[id]) }));
  };

  const toggleArrayItem = (
    id: ExternalGatewayId,
    field: 'supportedNetworks' | 'supportedTokens',
    value: string,
    fallback: string[],
  ) => {
    updateDraft(id, (prev) => {
      const current = prev[field] ?? fallback;
      const exists = current.includes(value);
      const next = exists ? current.filter((item) => item !== value) : [...current, value];
      return { ...prev, [field]: next };
    });
  };

  const handleSave = async (id: ExternalGatewayId) => {
    const draft = drafts[id];
    if (!draft) return;
    if (id === 'web3') {
      const addr = (draft.walletAddress ?? '').trim();
      if (addr && !isValidWeb3Address(addr)) {
        setStatusMessage({
          kind: 'err',
          text: 'Endereço EVM inválido. Use um endereço público começando com 0x seguido de 40 caracteres hexadecimais.',
        });
        return;
      }
    }
    setSavingId(id);
    setStatusMessage(null);
    try {
      await onSaveGateway(id, {
        enabled: draft.enabled,
        mode: draft.mode,
        acceptPix: draft.acceptPix,
        acceptCard: draft.acceptCard,
        acceptBoleto: draft.acceptBoleto,
        acceptWallet: draft.acceptWallet,
        acceptCrypto: draft.acceptCrypto,
        walletAddress: id === 'web3' ? (draft.walletAddress ?? '').trim() : undefined,
        supportedNetworks: draft.supportedNetworks,
        supportedTokens: draft.supportedTokens,
        autoRenewLicenses: draft.autoRenewLicenses,
        planPriceIds: draft.planPriceIds,
      });
      setStatusMessage({
        kind: 'ok',
        text: `Configurações do gateway ${draft.name} salvas com sucesso.`,
      });
    } catch (err) {
      setStatusMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao salvar configuração do gateway.',
      });
    } finally {
      setSavingId(null);
    }
  };

  const handleCreateCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutTenantId) {
      setStatusMessage({ kind: 'err', text: 'Selecione um tenant antes de gerar o checkout.' });
      return;
    }
    setCreatingCheckout(true);
    setStatusMessage(null);
    setGeneratedCheckout(null);
    try {
      const res = await onCreateCheckout({
        gateway: checkoutGateway,
        tenantId: checkoutTenantId,
        planId: checkoutPlanId,
      });
      setGeneratedCheckout(res);
    } catch (err) {
      setStatusMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao criar sessão de checkout.',
      });
    } finally {
      setCreatingCheckout(false);
    }
  };

  const copyText = async (key: string, text: string) => {
    const ok = await safeCopyToClipboard(text);
    if (!ok) {
      setStatusMessage({
        kind: 'err',
        text: 'Não foi possível copiar automaticamente. Selecione o campo e copie manualmente.',
      });
      return;
    }
    setCopiedId(key);
    window.setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1800);
  };

  const activeCount = orderedGateways.filter((g) => g.enabled).length;

  return (
    <div className="space-y-6">
      {statusMessage && (
        <div
          role={statusMessage.kind === 'err' ? 'alert' : 'status'}
          className={`px-4 py-3 rounded-lg border text-xs font-medium ${
            statusMessage.kind === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {/* Category Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-lg px-4 py-3">
        <div
          role="tablist"
          aria-label="Filtrar meios de pagamento"
          className="flex flex-wrap items-center gap-1.5"
        >
          {CATEGORY_TABS.map((tab) => {
            const isActive = categoryFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setCategoryFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-slate-900 dark:bg-emerald-700 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label} ({categoryCounts[tab.id]})
              </button>
            );
          })}
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {activeCount} de {orderedGateways.length} gateways ativos
        </span>
      </div>

      {/* Gateway Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {visibleGateways.map((gw) => {
          const meta = PAYMENT_GATEWAY_META[gw.id];
          const draft = drafts[gw.id] ?? gw;
          const webhookFullUrl = `${origin}${meta.webhookPath}`;
          const walletValue = (draft.walletAddress ?? '').trim();
          const walletInvalid = gw.id === 'web3' && Boolean(walletValue) && !isValidWeb3Address(walletValue);

          return (
            <section
              key={gw.id}
              data-testid={`gateway-card-${gw.id}`}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-lg p-5 space-y-4 flex flex-col"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <GatewayCategoryIcon category={meta.category} />
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {gw.name}
                    </h3>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      · {meta.categoryLabel}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {meta.description}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Taxa estimada: {gw.feePercent}%
                    {gw.fixedFeeBRL > 0 ? ` + R$ ${gw.fixedFeeBRL.toFixed(2)}` : ''} por cobrança
                  </p>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer shrink-0 pt-0.5">
                  <input
                    type="checkbox"
                    checked={draft.enabled}
                    onChange={(e) =>
                      updateDraft(gw.id, (prev) => ({ ...prev, enabled: e.target.checked }))
                    }
                    className="rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-600"
                  />
                  Ativo
                </label>
              </div>

              {/* Server Environment Credentials Status */}
              <div className="bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-md p-3 space-y-1.5 text-xs">
                {meta.credentialEnvKeys.map((envKey) => (
                  <div key={envKey} className="flex items-center justify-between gap-2">
                    <span className="font-mono text-slate-700 dark:text-slate-300 truncate">
                      {envKey}
                    </span>
                    <span
                      className={`font-semibold shrink-0 ${
                        gw.credentialsConfigured
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {gw.credentialsConfigured ? 'Configurada' : 'Pendente no .env'}
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between gap-2 pt-0.5 border-t border-slate-200/70 dark:border-slate-800">
                  <span className="font-mono text-slate-700 dark:text-slate-300 truncate">
                    {meta.webhookEnvKey}
                  </span>
                  <span
                    className={`font-semibold shrink-0 ${
                      gw.webhookSecretConfigured
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {gw.webhookSecretConfigured ? 'HMAC ativo' : 'Pendente no .env'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                  Segredos de pagamento ficam exclusivamente no servidor e nunca são expostos ao navegador.
                </p>
              </div>

              {/* Web3 Public Receiving Wallet Input */}
              {gw.id === 'web3' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="web3-treasury-address"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Carteira EVM pública de recebimento (somente endereço 0x...)
                  </label>
                  <input
                    id="web3-treasury-address"
                    type="text"
                    spellCheck={false}
                    placeholder="0x0000000000000000000000000000000000000000"
                    value={draft.walletAddress ?? ''}
                    onChange={(e) =>
                      updateDraft('web3', (prev) => ({ ...prev, walletAddress: e.target.value }))
                    }
                    className={`w-full px-3 py-1.5 bg-white dark:bg-slate-950 border rounded-md text-xs font-mono text-slate-900 dark:text-slate-100 ${
                      walletInvalid
                        ? 'border-red-400 dark:border-red-600'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                  <p
                    className={`text-[11px] ${
                      walletInvalid
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {walletInvalid
                      ? 'Formato inválido: informe 0x seguido de 40 caracteres hexadecimais.'
                      : 'Informe apenas o endereço público da tesouraria. Chaves privadas ou seed phrases nunca são solicitadas.'}
                  </p>
                </div>
              )}

              {/* Supported Crypto Networks / Tokens */}
              {(meta.defaultNetworks?.length || meta.defaultTokens?.length) && (
                <div className="space-y-2.5 text-xs">
                  {meta.defaultNetworks && meta.defaultNetworks.length > 0 && (
                    <div>
                      <span className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Redes aceitas
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {meta.defaultNetworks.map((net) => {
                          const selected = (draft.supportedNetworks ?? meta.defaultNetworks ?? []).includes(
                            net,
                          );
                          return (
                            <button
                              key={net}
                              type="button"
                              onClick={() =>
                                toggleArrayItem(
                                  gw.id,
                                  'supportedNetworks',
                                  net,
                                  meta.defaultNetworks ?? [],
                                )
                              }
                              className={`px-2.5 py-1 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                                selected
                                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
                                  : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-slate-300'
                              }`}
                            >
                              {net}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {meta.defaultTokens && meta.defaultTokens.length > 0 && (
                    <div>
                      <span className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Ativos / Tokens aceitos
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {meta.defaultTokens.map((tok) => {
                          const selected = (draft.supportedTokens ?? meta.defaultTokens ?? []).includes(
                            tok,
                          );
                          return (
                            <button
                              key={tok}
                              type="button"
                              onClick={() =>
                                toggleArrayItem(
                                  gw.id,
                                  'supportedTokens',
                                  tok,
                                  meta.defaultTokens ?? [],
                                )
                              }
                              className={`px-2.5 py-1 rounded text-[11px] font-mono font-medium border transition-colors cursor-pointer ${
                                selected
                                  ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200'
                                  : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-slate-300'
                              }`}
                            >
                              {tok}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Webhook Endpoint URL */}
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Endpoint de Webhook ({meta.webhookPanelLabel})
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={webhookFullUrl}
                    className="flex-1 min-w-0 px-3 py-1.5 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-700 rounded-md text-xs font-mono text-slate-700 dark:text-slate-200"
                  />
                  <button
                    type="button"
                    onClick={() => void copyText(`wh-${gw.id}`, webhookFullUrl)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md cursor-pointer shrink-0"
                  >
                    {copiedId === `wh-${gw.id}` ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedId === `wh-${gw.id}` ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
              </div>

              {/* Mode & Payment Methods */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Ambiente
                  </label>
                  <select
                    value={draft.mode}
                    onChange={(e) =>
                      updateDraft(gw.id, (prev) => ({
                        ...prev,
                        mode: e.target.value === 'live' ? 'live' : 'test',
                      }))
                    }
                    className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="test">Sandbox / Teste</option>
                    <option value="live">Produção (Live)</option>
                  </select>
                </div>

                <div className="space-y-1.5 pt-1 text-slate-700 dark:text-slate-300">
                  <span className="block font-medium">Opções habilitadas</span>
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {meta.supportsCard && (
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.acceptCard}
                          onChange={(e) =>
                            updateDraft(gw.id, (prev) => ({ ...prev, acceptCard: e.target.checked }))
                          }
                        />
                        Cartão
                      </label>
                    )}
                    {meta.supportsPix && (
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.acceptPix}
                          onChange={(e) =>
                            updateDraft(gw.id, (prev) => ({ ...prev, acceptPix: e.target.checked }))
                          }
                        />
                        PIX
                      </label>
                    )}
                    {meta.supportsBoleto && (
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.acceptBoleto}
                          onChange={(e) =>
                            updateDraft(gw.id, (prev) => ({
                              ...prev,
                              acceptBoleto: e.target.checked,
                            }))
                          }
                        />
                        Boleto
                      </label>
                    )}
                    {meta.supportsWallet && (
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.acceptWallet ?? true}
                          onChange={(e) =>
                            updateDraft(gw.id, (prev) => ({
                              ...prev,
                              acceptWallet: e.target.checked,
                            }))
                          }
                        />
                        Carteira Digital
                      </label>
                    )}
                    {meta.supportsCrypto && (
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.acceptCrypto ?? true}
                          onChange={(e) =>
                            updateDraft(gw.id, (prev) => ({
                              ...prev,
                              acceptCrypto: e.target.checked,
                            }))
                          }
                        />
                        Cripto
                      </label>
                    )}
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.autoRenewLicenses}
                        onChange={(e) =>
                          updateDraft(gw.id, (prev) => ({
                            ...prev,
                            autoRenewLicenses: e.target.checked,
                          }))
                        }
                      />
                      Auto-renovar +30d
                    </label>
                  </div>
                </div>
              </div>

              {/* Plan Price IDs */}
              <div className="space-y-2 pt-1 mt-auto">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  IDs de Plano / Preço ({meta.planIdLabel})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(['starter', 'pro', 'enterprise'] as const).map((pid) => (
                    <div key={pid}>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-0.5">
                        {PLAN_SPECS[pid].name} (R$ {PLAN_SPECS[pid].monthlyPriceBRL})
                      </label>
                      <input
                        type="text"
                        placeholder={meta.planIdPlaceholder}
                        value={draft.planPriceIds[pid]}
                        onChange={(e) =>
                          updateDraft(gw.id, (prev) => ({
                            ...prev,
                            planPriceIds: { ...prev.planPriceIds, [pid]: e.target.value },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-xs font-mono text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {gw.lastWebhookAt
                    ? `Último webhook: ${gw.lastWebhookEvent} (${new Date(gw.lastWebhookAt).toLocaleString('pt-BR')})`
                    : 'Aguardando primeiro evento de webhook'}
                </span>
                <button
                  type="button"
                  disabled={savingId === gw.id || walletInvalid}
                  onClick={() => void handleSave(gw.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-emerald-700 hover:bg-slate-800 dark:hover:bg-emerald-600 rounded-md disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingId === gw.id ? 'Salvando...' : 'Salvar Gateway'}
                </button>
              </div>
            </section>
          );
        })}
      </div>

      {/* Live Checkout Session Generator */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-lg p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            Gerar Link de Checkout para Tenant
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Cria uma sessão oficial no gateway selecionado (Stripe, Mercado Pago, Google Pay, Apple Pay, PayPal, Binance Pay ou Web3) com baixa e renovação automática via webhook assinado.
          </p>
        </div>

        <form
          onSubmit={handleCreateCheckout}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs items-end"
        >
          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Tenant
            </label>
            <select
              value={checkoutTenantId}
              onChange={(e) => setCheckoutTenantId(e.target.value)}
              disabled={tenants.length === 0}
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-xs text-slate-900 dark:text-slate-100 disabled:opacity-50"
            >
              {tenants.length === 0 ? (
                <option value="">Nenhum tenant cadastrado</option>
              ) : (
                tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.companyName}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Plano
            </label>
            <select
              value={checkoutPlanId}
              onChange={(e) => setCheckoutPlanId(e.target.value as Exclude<PlanId, 'trial'>)}
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="starter">Starter — R$ 197/mês</option>
              <option value="pro">Pro — R$ 497/mês</option>
              <option value="enterprise">Enterprise — R$ 1.290/mês</option>
            </select>
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Gateway
            </label>
            <select
              value={checkoutGateway}
              onChange={(e) => setCheckoutGateway(e.target.value as ExternalGatewayId)}
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-xs text-slate-900 dark:text-slate-100"
            >
              {EXTERNAL_GATEWAY_IDS.map((id) => (
                <option key={id} value={id}>
                  {PAYMENT_GATEWAY_META[id].checkoutLabel}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={creatingCheckout || !checkoutTenantId}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md disabled:opacity-50 cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            {creatingCheckout ? 'Gerando link...' : 'Gerar Checkout Real'}
          </button>
        </form>

        {generatedCheckout && (
          <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-md p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="space-y-0.5 min-w-0">
              <p className="font-semibold text-emerald-900 dark:text-emerald-200">
                {generatedCheckout.message}
              </p>
              <p className="font-mono text-emerald-800 dark:text-emerald-300 truncate">
                {generatedCheckout.checkoutUrl}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void copyText('checkout-url', generatedCheckout.checkoutUrl)}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 rounded-md font-medium cursor-pointer"
              >
                {copiedId === 'checkout-url' ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedId === 'checkout-url' ? 'Copiado' : 'Copiar link'}
              </button>
              <a
                href={generatedCheckout.checkoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-700 text-white rounded-md font-semibold hover:bg-emerald-800"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Abrir
              </a>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
