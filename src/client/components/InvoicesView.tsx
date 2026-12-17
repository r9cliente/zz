import { useMemo, useState, type FormEvent } from 'react';
import { Check, Copy, ExternalLink, Plus, X, Zap } from 'lucide-react';
import { formatBRL, type Invoice, type InvoiceStatus, type Lead } from '../../shared/consortium';
import type {
  PixWebhookConfig,
  PixWebhookLogRecord,
  PixWebhookProviderId,
  PixWebhookProviderSpec,
  PixWebhookSummary,
} from '../../shared/pixWebhook';
import { QrMatrix } from './QrMatrix';
import { PixInstantWebhookPanel } from './PixInstantWebhookPanel';

interface InvoicesViewProps {
  invoices: Invoice[];
  leads: Lead[];
  tenantSlug: string;
  publicBaseUrl: string;
  pixWebhookConfig: PixWebhookConfig;
  pixWebhookLogs: PixWebhookLogRecord[];
  pixWebhookSummary: PixWebhookSummary;
  pixWebhookProviders: PixWebhookProviderSpec[];
  onCreateInvoice: (payload: {
    leadId?: string;
    customerName: string;
    description: string;
    amount: number;
    dueDate: string;
  }) => Promise<void>;
  onUpdateStatus: (id: string, status: InvoiceStatus) => Promise<void>;
  onUpdatePixWebhookConfig: (
    patch: Partial<{
      enabled: boolean;
      provider: PixWebhookProviderId;
      autoMarkInvoicePaid: boolean;
      autoMoveLeadToClosed: boolean;
      autoSendWhatsAppReceipt: boolean;
      strictAmountCheck: boolean;
      customSecret: string;
    }>,
  ) => Promise<{ rotatedSecret?: string }>;
  onRotatePixWebhookSecret: () => Promise<string>;
  onSimulatePixWebhook: (payload: {
    invoiceId?: string;
    provider?: PixWebhookProviderId;
  }) => Promise<{
    ok: boolean;
    status: string;
    invoiceId?: string;
    endToEndId?: string;
    reason?: string;
    signedHeaderPreview?: string;
  }>;
}

const STATUS_META: Record<InvoiceStatus, { label: string; colorClass: string }> = {
  pendente: { label: 'Pendente', colorClass: 'text-amber-700' },
  pago: { label: 'Pago', colorClass: 'text-emerald-700' },
  vencido: { label: 'Vencido', colorClass: 'text-red-700' },
};

export function InvoicesView({
  invoices,
  leads,
  tenantSlug,
  publicBaseUrl,
  pixWebhookConfig,
  pixWebhookLogs,
  pixWebhookSummary,
  pixWebhookProviders,
  onCreateInvoice,
  onUpdateStatus,
  onUpdatePixWebhookConfig,
  onRotatePixWebhookSecret,
  onSimulatePixWebhook,
}: InvoicesViewProps) {
  const [customerName, setCustomerName] = useState(leads[0]?.name ?? '');
  const [description, setDescription] = useState('Pedido / Contratação — Pagamento PIX');
  const [amount, setAmount] = useState('1490');
  const [dueDate, setDueDate] = useState('2026-12-20');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const totals = useMemo(() => {
    let pendingAmount = 0;
    let paidAmount = 0;
    let webhookPaidCount = 0;
    for (const inv of invoices) {
      if (inv.status === 'pago') {
        paidAmount += inv.amount;
        if (inv.paidVia === 'pix_webhook') webhookPaidCount += 1;
      } else {
        pendingAmount += inv.amount;
      }
    }
    return { pendingAmount, paidAmount, webhookPaidCount };
  }, [invoices]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!customerName.trim() || !description.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError('Preencha cliente, descrição e um valor maior que zero.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const matchedLead = leads.find((l) => l.name.toLowerCase() === customerName.trim().toLowerCase());
      await onCreateInvoice({
        leadId: matchedLead?.id,
        customerName: customerName.trim(),
        description: description.trim(),
        amount: numericAmount,
        dueDate,
      });
      setDescription('Pedido / Contratação — Pagamento PIX');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível criar a fatura.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyPix = async (invoice: Invoice) => {
    try {
      await navigator.clipboard.writeText(invoice.pixCode);
      setCopiedId(invoice.id);
      setTimeout(() => setCopiedId((prev) => (prev === invoice.id ? null : prev)), 2000);
    } catch {
      setCopiedId(invoice.id);
    }
  };

  const livePreviewInvoice = previewInvoice
    ? invoices.find((inv) => inv.id === previewInvoice.id) ?? previewInvoice
    : null;

  return (
    <div className="space-y-6">
      {/* Top KPI strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Cobranças em aberto</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {formatBRL(totals.pendingAmount)}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {invoices.filter((i) => i.status !== 'pago').length} faturas aguardando PIX
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Total recebido (PIX &amp; Boleto)</p>
          <p className="mt-1.5 text-2xl font-semibold text-emerald-700 font-mono tabular-nums">
            {formatBRL(totals.paidAmount)}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {invoices.filter((i) => i.status === 'pago').length} liquidadas · {totals.webhookPaidCount}{' '}
            automáticas
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Confirmação instantânea PIX</p>
          <p
            className={`mt-1.5 text-2xl font-semibold font-mono tabular-nums ${
              pixWebhookConfig.enabled ? 'text-emerald-700' : 'text-slate-500'
            }`}
          >
            {pixWebhookConfig.enabled ? 'Ativo' : 'Pausado'}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {pixWebhookSummary.confirmedCount} webhooks confirmados ·{' '}
            {formatBRL(pixWebhookSummary.confirmedVolumeBRL)}
          </p>
        </div>
      </div>

      {/* Create invoice */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <h2 className="text-base font-semibold text-slate-900">Emitir nova fatura PIX / Boleto</h2>
        <p className="mt-1 text-xs text-slate-500">
          Gere cobranças com código PIX Copia e Cola, link público{' '}
          <span className="font-mono">/fatura/:id</span> e baixa automática via webhook PIX.
        </p>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-3 space-y-1.5">
            <label htmlFor="inv-customer" className="block text-xs font-medium text-slate-700">
              Cliente
            </label>
            <input
              id="inv-customer"
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Nome completo"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="md:col-span-4 space-y-1.5">
            <label htmlFor="inv-desc" className="block text-xs font-medium text-slate-700">
              Descrição da cobrança
            </label>
            <input
              id="inv-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Adesão cota imóvel"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label htmlFor="inv-amount" className="block text-xs font-medium text-slate-700">
              Valor (R$)
            </label>
            <input
              id="inv-amount"
              type="number"
              min={1}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label htmlFor="inv-due" className="block text-xs font-medium text-slate-700">
              Vencimento
            </label>
            <input
              id="inv-due"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="md:col-span-1">
            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Gerar
            </button>
          </div>
        </form>

        {formError && (
          <p role="alert" className="mt-3 text-xs text-red-700">
            {formError}
          </p>
        )}
      </section>

      {/* Invoices table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Faturas emitidas</h2>
          <span className="text-xs text-slate-500 font-mono tabular-nums">{invoices.length} registros</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Fatura</th>
                <th className="py-3 px-4">Cliente e referência</th>
                <th className="py-3 px-4">Vencimento</th>
                <th className="py-3 px-4 text-right">Valor</th>
                <th className="py-3 px-4">Situação</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {invoices.map((invoice) => {
                const statusMeta = STATUS_META[invoice.status];
                return (
                  <tr key={invoice.id} className="hover:bg-slate-50/80">
                    <td className="py-3.5 px-4 font-mono tabular-nums text-xs font-medium text-slate-700">
                      {invoice.id}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-900">{invoice.customerName}</div>
                      <div className="text-xs text-slate-500">{invoice.description}</div>
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-600">{invoice.dueDate}</td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatBRL(invoice.amount)}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <span className={`text-xs font-medium ${statusMeta.colorClass}`}>
                          {statusMeta.label}
                        </span>
                        {invoice.paidVia === 'pix_webhook' && (
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-emerald-700">
                            · <Zap className="w-3 h-3" /> PIX Webhook
                          </span>
                        )}
                      </div>
                      {invoice.paidAt && (
                        <div className="text-xs text-slate-400 font-mono tabular-nums">{invoice.paidAt}</div>
                      )}
                      {invoice.pixEndToEndId && (
                        <div
                          title={invoice.pixEndToEndId}
                          className="text-[11px] text-slate-400 font-mono truncate max-w-[180px]"
                        >
                          E2E {invoice.pixEndToEndId}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setPreviewInvoice(invoice)}
                          aria-label={`Visualizar fatura ${invoice.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Ver PIX
                        </button>
                        {invoice.status !== 'pago' ? (
                          <button
                            type="button"
                            onClick={() => void onUpdateStatus(invoice.id, 'pago')}
                            aria-label={`Marcar fatura ${invoice.id} como paga`}
                            className="px-2.5 py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 whitespace-nowrap cursor-pointer"
                          >
                            Marcar paga
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void onUpdateStatus(invoice.id, 'pendente')}
                            aria-label={`Reabrir fatura ${invoice.id}`}
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                          >
                            Reabrir
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Instant PIX Confirmation Webhook Panel */}
      <PixInstantWebhookPanel
        tenantSlug={tenantSlug}
        publicBaseUrl={publicBaseUrl}
        invoices={invoices}
        config={pixWebhookConfig}
        logs={pixWebhookLogs}
        summary={pixWebhookSummary}
        providers={pixWebhookProviders}
        onUpdateConfig={onUpdatePixWebhookConfig}
        onRotateSecret={onRotatePixWebhookSecret}
        onSimulateWebhook={onSimulatePixWebhook}
      />

      {livePreviewInvoice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="invoice-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 id="invoice-modal-title" className="text-base font-semibold text-slate-900">
                  Fatura {livePreviewInvoice.id}
                </h3>
                <p className="text-xs text-slate-500">
                  {livePreviewInvoice.customerName} · Vencimento {livePreviewInvoice.dueDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewInvoice(null)}
                aria-label="Fechar visualização da fatura"
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-5 items-center">
              <div className="rounded-md bg-white p-1.5 border border-slate-200 dark:border-slate-700 shrink-0">
                <QrMatrix
                  value={livePreviewInvoice.pixCode}
                  size={148}
                  label={`QR Code PIX da fatura ${livePreviewInvoice.id}`}
                />
              </div>
              <div className="flex-1 space-y-2 text-sm w-full">
                <p className="text-xs text-slate-500">{livePreviewInvoice.description}</p>
                <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
                  {formatBRL(livePreviewInvoice.amount)}
                </p>
                <p className="text-xs text-slate-500">
                  Link público:{' '}
                  <a
                    href={`/fatura/${livePreviewInvoice.id}`}
                    className="font-mono text-emerald-700 underline underline-offset-2"
                  >
                    /fatura/{livePreviewInvoice.id}
                  </a>
                </p>
                {livePreviewInvoice.paidVia === 'pix_webhook' && livePreviewInvoice.pixEndToEndId && (
                  <div className="pt-2 border-t border-slate-200 text-xs text-emerald-800 space-y-0.5">
                    <p className="font-medium">Confirmado via Webhook PIX</p>
                    <p className="font-mono text-[11px] break-all">
                      E2E: {livePreviewInvoice.pixEndToEndId}
                    </p>
                    {livePreviewInvoice.pixPayerName && (
                      <p className="text-[11px] text-slate-600">
                        Pagador: {livePreviewInvoice.pixPayerName}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="pix-copy-field" className="block text-xs font-medium text-slate-700">
                PIX Copia e Cola
              </label>
              <div className="flex gap-2">
                <input
                  id="pix-copy-field"
                  type="text"
                  readOnly
                  value={livePreviewInvoice.pixCode}
                  className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-700"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyPix(livePreviewInvoice)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                >
                  {copiedId === livePreviewInvoice.id ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedId === livePreviewInvoice.id ? 'Copiado' : 'Copiar PIX'}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-700">Linha digitável (Boleto FEBRABAN)</p>
              <p className="text-xs font-mono tabular-nums text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-3 py-2 break-all">
                {livePreviewInvoice.boletoLine}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
