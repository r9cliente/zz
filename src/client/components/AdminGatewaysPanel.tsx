import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  KeyRound,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { PLAN_SPECS, type PlanId, type TenantRecord } from '../../shared/tenants';
import type { ExternalGatewayId, GatewayConfigPublic } from '../../shared/billing';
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

export function AdminGatewaysPanel({
  gateways,
  tenants,
  onSaveGateway,
  onCreateCheckout,
}: AdminGatewaysPanelProps) {
  const [drafts, setDrafts] = useState<Record<ExternalGatewayId, GatewayConfigPublic>>(() => {
    const map = {} as Record<ExternalGatewayId, GatewayConfigPublic>;
    for (const g of gateways) {
      map[g.id] = { ...g, planPriceIds: { ...g.planPriceIds } };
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

  // Keep local drafts synced when gateway configs refresh from server.
  useEffect(() => {
    setDrafts((prev) => {
      const next = { ...prev } as Record<ExternalGatewayId, GatewayConfigPublic>;
      for (const g of gateways) {
        if (!savingId || savingId !== g.id) {
          next[g.id] = { ...g, planPriceIds: { ...g.planPriceIds } };
        }
      }
      return next;
    });
  }, [gateways, savingId]);

  // Keep selected checkout tenant valid if tenants list loads or deletes.
  useEffect(() => {
    if (tenants.length === 0) {
      setCheckoutTenantId('');
      return;
    }
    if (!tenants.some((t) => t.id === checkoutTenantId)) {
      setCheckoutTenantId(tenants[0].id);
    }
  }, [tenants, checkoutTenantId]);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://seu-dominio.com.br';

  const updateDraft = (
    id: ExternalGatewayId,
    updater: (prev: GatewayConfigPublic) => GatewayConfigPublic,
  ) => {
    setDrafts((prev) => ({ ...prev, [id]: updater(prev[id]) }));
  };

  const handleSave = async (id: ExternalGatewayId) => {
    const draft = drafts[id];
    if (!draft) return;
    setSavingId(id);
    setStatusMessage(null);
    try {
      await onSaveGateway(id, {
        enabled: draft.enabled,
        mode: draft.mode,
        acceptPix: draft.acceptPix,
        acceptCard: draft.acceptCard,
        acceptBoleto: draft.acceptBoleto,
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

      {/* Gateway Cards: Stripe & Mercado Pago */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {gateways.map((gw) => {
          const draft = drafts[gw.id] ?? gw;
          const webhookFullUrl = `${origin}${gw.webhookPath}`;
          const envKeyName =
            gw.id === 'stripe' ? 'STRIPE_SECRET_KEY' : 'MERCADOPAGO_ACCESS_TOKEN';
          const envWhName =
            gw.id === 'stripe' ? 'STRIPE_WEBHOOK_SECRET' : 'MERCADOPAGO_WEBHOOK_SECRET';

          return (
            <section
              key={gw.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-lg p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    {gw.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Taxa estimada: {gw.feePercent}%
                    {gw.fixedFeeBRL > 0 ? ` + R$ ${gw.fixedFeeBRL.toFixed(2)}` : ''} por cobrança
                  </p>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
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
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-slate-700 dark:text-slate-300">{envKeyName}</span>
                  <span
                    className={`font-semibold ${
                      gw.credentialsConfigured
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {gw.credentialsConfigured ? 'Configurada no servidor' : 'Pendente no .env'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-slate-700 dark:text-slate-300">{envWhName}</span>
                  <span
                    className={`font-semibold ${
                      gw.webhookSecretConfigured
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {gw.webhookSecretConfigured ? 'Assinatura HMAC ativa' : 'Pendente no .env'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                  Segredos de pagamento ficam exclusivamente nas variáveis de ambiente do servidor e nunca são expostos ao navegador.
                </p>
              </div>

              {/* Webhook Endpoint URL */}
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Endpoint de Webhook (cadastre no painel {gw.id === 'stripe' ? 'Stripe' : 'Mercado Pago'})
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
              <div className="space-y-2 pt-1">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  IDs de Plano / Preço ({gw.id === 'stripe' ? 'Stripe price_...' : 'Mercado Pago Plan ID — opcional'})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(['starter', 'pro', 'enterprise'] as const).map((pid) => (
                    <div key={pid}>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-0.5">
                        {PLAN_SPECS[pid].name} (R$ {PLAN_SPECS[pid].monthlyPriceBRL})
                      </label>
                      <input
                        type="text"
                        placeholder={gw.id === 'stripe' ? 'price_...' : 'auto'}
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

              <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {gw.lastWebhookAt
                    ? `Último webhook: ${gw.lastWebhookEvent} (${new Date(gw.lastWebhookAt).toLocaleString('pt-BR')})`
                    : 'Aguardando primeiro evento de webhook'}
                </span>
                <button
                  type="button"
                  disabled={savingId === gw.id}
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
            Gerar Link de Checkout Recorrente para Tenant
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Cria uma sessão oficial na Stripe ou preferência de pagamento no Mercado Pago com renovação automática via webhook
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
              <option value="stripe">Stripe Checkout</option>
              <option value="mercadopago">Mercado Pago (PIX/Cartão)</option>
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
                {copiedId === 'checkout-url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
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
