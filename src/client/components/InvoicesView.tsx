import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Plus,
  Search,
  X,
  Zap,
} from 'lucide-react';
import { formatBRL, type Invoice, type InvoiceStatus, type Lead } from '../../shared/consortium';
import {
  computeInvoiceCollectionMetrics,
  exportInvoicesToCsv,
  formatCurrentIsoDateYMD,
  isInvoiceDueSoon,
  isInvoicePastDue,
  type BulkInvoiceAction,
} from '../../shared/opsHardening';
import type {
  PixWebhookConfig,
  PixWebhookLogRecord,
  PixWebhookProviderId,
  PixWebhookProviderSpec,
  PixWebhookSummary,
} from '../../shared/pixWebhook';
import { ApiError } from '../api';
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
  onRemindInvoice?: (
    id: string,
    force?: boolean,
  ) => Promise<{ whatsappDelivered: boolean }>;
  onBulkInvoiceAction?: (payload: {
    invoiceIds: string[];
    action: BulkInvoiceAction;
    force?: boolean;
  }) => Promise<{ updatedCount: number; remindedCount: number; skippedCount: number }>;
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

type InvoiceFilterTab = 'todas' | 'pendentes' | 'vencidas' | 'pagas';

const STATUS_META: Record<InvoiceStatus, { label: string; colorClass: string }> = {
  pendente: { label: 'Pendente', colorClass: 'text-amber-700 dark:text-amber-400' },
  pago: { label: 'Pago', colorClass: 'text-emerald-700 dark:text-emerald-400' },
  vencido: { label: 'Vencido', colorClass: 'text-red-700 dark:text-red-400' },
};

function getDefaultDueDateYmd(): string {
  return formatCurrentIsoDateYMD(new Date(Date.now() + 7 * 86_400_000));
}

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
  onRemindInvoice,
  onBulkInvoiceAction,
  onUpdatePixWebhookConfig,
  onRotatePixWebhookSecret,
  onSimulatePixWebhook,
}: InvoicesViewProps) {
  const [customerName, setCustomerName] = useState(leads[0]?.name ?? '');
  const [description, setDescription] = useState('Pedido / Contratação — Pagamento PIX');
  const [amount, setAmount] = useState('1490');
  const [dueDate, setDueDate] = useState<string>(() => getDefaultDueDateYmd());
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [quietConfirm, setQuietConfirm] = useState<
    | { kind: 'single'; invoiceId: string; message: string }
    | { kind: 'bulk'; invoiceIds: string[]; message: string }
    | null
  >(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<InvoiceFilterTab>('todas');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const todayYmd = useMemo(() => formatCurrentIsoDateYMD(), []);

  const collection = useMemo(
    () => computeInvoiceCollectionMetrics(invoices, todayYmd),
    [invoices, todayYmd],
  );

  const filteredInvoices = useMemo(() => {
    const term = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter === 'pagas' && inv.status !== 'pago') return false;
      if (statusFilter === 'vencidas' && !isInvoicePastDue(inv, todayYmd)) return false;
      if (
        statusFilter === 'pendentes' &&
        (inv.status === 'pago' || isInvoicePastDue(inv, todayYmd))
      ) {
        return false;
      }
      if (!term) return true;
      return (
        inv.id.toLowerCase().includes(term) ||
        inv.customerName.toLowerCase().includes(term) ||
        inv.description.toLowerCase().includes(term)
      );
    });
  }, [invoices, search, statusFilter, todayYmd]);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allVisibleSelected =
    filteredInvoices.length > 0 && filteredInvoices.every((inv) => selectedIdSet.has(inv.id));

  const toggleSelectInvoice = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(filteredInvoices.map((inv) => inv.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...filteredInvoices.map((inv) => inv.id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (
      !customerName.trim() ||
      !description.trim() ||
      !Number.isFinite(numericAmount) ||
      numericAmount <= 0
    ) {
      setFormError('Preencha cliente, descrição e um valor maior que zero.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    setActionBanner(null);
    try {
      const matchedLead = leads.find(
        (l) => l.name.toLowerCase() === customerName.trim().toLowerCase(),
      );
      await onCreateInvoice({
        leadId: matchedLead?.id,
        customerName: customerName.trim(),
        description: description.trim(),
        amount: numericAmount,
        dueDate,
      });
      setDescription('Pedido / Contratação — Pagamento PIX');
      setActionBanner({ type: 'ok', text: `Fatura criada para ${customerName.trim()}.` });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível criar a fatura.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (invoiceId: string, nextStatus: InvoiceStatus) => {
    setBusyId(invoiceId);
    setActionBanner(null);
    try {
      await onUpdateStatus(invoiceId, nextStatus);
      setActionBanner({
        type: 'ok',
        text:
          nextStatus === 'pago'
            ? `Fatura ${invoiceId} marcada como paga.`
            : nextStatus === 'vencido'
              ? `Fatura ${invoiceId} marcada como vencida.`
              : `Fatura ${invoiceId} reaberta como pendente.`,
      });
    } catch (err) {
      setActionBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível atualizar o status da fatura.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRemind = async (invoiceId: string, force = false) => {
    if (!onRemindInvoice) return;
    setBusyId(invoiceId);
    setActionBanner(null);
    setQuietConfirm(null);
    try {
      const res = await onRemindInvoice(invoiceId, force);
      setActionBanner({
        type: 'ok',
        text: res.whatsappDelivered
          ? `Lembrete PIX da fatura ${invoiceId} enviado pelo WhatsApp.`
          : `Lembrete PIX da fatura ${invoiceId} registrado na conversa do cliente.`,
      });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'QUIET_HOURS') {
        setQuietConfirm({ kind: 'single', invoiceId, message: err.message });
      } else {
        setActionBanner({
          type: 'err',
          text: err instanceof Error ? err.message : 'Não foi possível enviar o lembrete PIX.',
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkAction = async (
    action: BulkInvoiceAction,
    overrideIds?: string[],
    force = false,
  ) => {
    if (!onBulkInvoiceAction) return;
    const ids = overrideIds ?? selectedIds;
    if (ids.length === 0) return;
    setBulkBusy(true);
    setActionBanner(null);
    setQuietConfirm(null);
    try {
      const res = await onBulkInvoiceAction({ invoiceIds: ids, action, force });
      setSelectedIds([]);
      if (action === 'send_reminder') {
        setActionBanner({
          type: 'ok',
          text: `Lembretes PIX enviados: ${res.remindedCount}${
            res.skippedCount > 0 ? ` · ${res.skippedCount} ignorada(s)` : ''
          }.`,
        });
      } else {
        setActionBanner({
          type: 'ok',
          text: `Ação em lote concluída: ${res.updatedCount} atualizada(s)${
            res.skippedCount > 0 ? ` · ${res.skippedCount} sem alteração` : ''
          }.`,
        });
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'QUIET_HOURS') {
        setQuietConfirm({ kind: 'bulk', invoiceIds: ids, message: err.message });
      } else {
        setActionBanner({
          type: 'err',
          text: err instanceof Error ? err.message : 'Falha ao executar ação em lote.',
        });
      }
    } finally {
      setBulkBusy(false);
    }
  };

  const handleExportCsv = () => {
    const csv = exportInvoicesToCsv(filteredInvoices);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `faturas-pix-${todayYmd}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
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
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Cobranças em aberto</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {formatBRL(collection.pendingAmountBRL)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {collection.pendingCount + collection.overdueCount} faturas aguardando PIX
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Total recebido (PIX &amp; Boleto)
          </p>
          <p className="mt-1.5 text-2xl font-semibold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
            {formatBRL(collection.paidAmountBRL)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {collection.paidCount} liquidadas · {collection.webhookPaidCount} automáticas
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Confirmação instantânea PIX</p>
          <p
            className={`mt-1.5 text-2xl font-semibold font-mono tabular-nums ${
              pixWebhookConfig.enabled
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {pixWebhookConfig.enabled ? 'Ativo' : 'Pausado'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {pixWebhookSummary.confirmedCount} webhooks confirmados ·{' '}
            {formatBRL(pixWebhookSummary.confirmedVolumeBRL)}
          </p>
        </div>
      </div>

      {/* Aging & collection health strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-rose-200/80 dark:border-rose-900/60 rounded-lg px-4 py-3 flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium text-rose-700 dark:text-rose-400">Vencidas</p>
            <p className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatBRL(collection.overdueAmountBRL)}
            </p>
          </div>
          <span className="text-xs font-mono font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
            {collection.overdueCount} fat.
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-900/60 rounded-lg px-4 py-3 flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
              Vencem em até 3 dias
            </p>
            <p className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatBRL(collection.dueSoonAmountBRL)}
            </p>
          </div>
          <span className="text-xs font-mono font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
            {collection.dueSoonCount} fat.
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3 flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Taxa de recebimento
            </p>
            <p className="text-base font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {collection.collectionRatePercent}%
            </p>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {collection.paidCount}/{collection.totalCount}
          </span>
        </div>
      </div>

      {/* Feedback & Quiet-Hours confirmation banners */}
      {actionBanner && (
        <div
          role={actionBanner.type === 'err' ? 'alert' : 'status'}
          className={`px-4 py-3 rounded-lg border text-xs font-medium flex items-center justify-between gap-3 ${
            actionBanner.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {actionBanner.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
            )}
            {actionBanner.text}
          </span>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="text-xs underline opacity-80 hover:opacity-100 cursor-pointer shrink-0"
          >
            Fechar
          </button>
        </div>
      )}

      {quietConfirm && (
        <div
          role="alert"
          className="px-4 py-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-xs flex flex-wrap items-center justify-between gap-3"
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
            {quietConfirm.message}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setQuietConfirm(null)}
              className="px-2.5 py-1.5 rounded-md border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-amber-900 dark:text-amber-200 font-medium cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={bulkBusy || busyId !== null}
              onClick={() => {
                if (quietConfirm.kind === 'single') {
                  void handleRemind(quietConfirm.invoiceId, true);
                } else {
                  void handleBulkAction('send_reminder', quietConfirm.invoiceIds, true);
                }
              }}
              className="px-3 py-1.5 rounded-md bg-amber-700 hover:bg-amber-800 text-white font-semibold cursor-pointer disabled:opacity-60"
            >
              Confirmar envio agora
            </button>
          </div>
        </div>
      )}

      {/* Create invoice */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Emitir nova fatura PIX / Boleto
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Gere cobranças com código PIX Copia e Cola, link público{' '}
          <span className="font-mono">/fatura/:id</span> e baixa automática via webhook PIX.
        </p>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
        >
          <div className="md:col-span-3 space-y-1.5">
            <label
              htmlFor="inv-customer"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Cliente
            </label>
            <input
              id="inv-customer"
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Nome completo"
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="md:col-span-4 space-y-1.5">
            <label
              htmlFor="inv-desc"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Descrição da cobrança
            </label>
            <input
              id="inv-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Adesão cota imóvel"
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label
              htmlFor="inv-amount"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Valor (R$)
            </label>
            <input
              id="inv-amount"
              type="number"
              min={1}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label
              htmlFor="inv-due"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Vencimento
            </label>
            <input
              id="inv-due"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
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
          <p role="alert" className="mt-3 text-xs text-red-700 dark:text-red-400">
            {formError}
          </p>
        )}
      </section>

      {/* Invoices table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Faturas emitidas
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {filteredInvoices.length}/{invoices.length}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:flex-none">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <label htmlFor="inv-search" className="sr-only">
                  Buscar faturas por cliente, ID ou descrição
                </label>
                <input
                  id="inv-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar fatura ou cliente..."
                  className="w-full sm:w-56 pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredInvoices.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Exportar CSV
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Filtrar faturas por situação"
              className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg"
            >
              {(
                [
                  { id: 'todas' as const, label: `Todas (${invoices.length})` },
                  { id: 'pendentes' as const, label: `Pendentes (${collection.pendingCount})` },
                  { id: 'vencidas' as const, label: `Vencidas (${collection.overdueCount})` },
                  { id: 'pagas' as const, label: `Pagas (${collection.paidCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === tab.id}
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {onBulkInvoiceAction && selectedIds.length > 0 && (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-emerald-900 dark:text-emerald-200 mr-1">
                {selectedIds.length} selecionada{selectedIds.length === 1 ? '' : 's'}
              </span>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkAction('mark_paid')}
                className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-medium cursor-pointer disabled:opacity-50"
              >
                Marcar pagas
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkAction('send_reminder')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/60 dark:hover:bg-emerald-950/60 font-medium cursor-pointer disabled:opacity-50"
              >
                <Bell className="w-3 h-3" />
                Enviar lembrete PIX
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkAction('mark_overdue')}
                className="px-2.5 py-1 rounded bg-white dark:bg-slate-800 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-medium cursor-pointer disabled:opacity-50"
              >
                Marcar vencidas
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkAction('mark_pending')}
                className="px-2.5 py-1 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 font-medium cursor-pointer disabled:opacity-50"
              >
                Reabrir
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                aria-label="Limpar seleção de faturas"
                className="ml-auto p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                {onBulkInvoiceAction && (
                  <th className="py-3 pl-4 w-8">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      aria-label="Selecionar todas as faturas visíveis"
                      className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700 cursor-pointer"
                    />
                  </th>
                )}
                <th className="py-3 px-4">Fatura</th>
                <th className="py-3 px-4">Cliente e referência</th>
                <th className="py-3 px-4">Vencimento</th>
                <th className="py-3 px-4 text-right">Valor</th>
                <th className="py-3 px-4">Situação</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td
                    colSpan={onBulkInvoiceAction ? 7 : 6}
                    className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400"
                  >
                    Nenhuma fatura encontrada para os filtros aplicados.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((invoice) => {
                  const statusMeta = STATUS_META[invoice.status];
                  const pastDue = isInvoicePastDue(invoice, todayYmd);
                  const dueSoon = isInvoiceDueSoon(invoice, todayYmd, 3);
                  const isChecked = selectedIdSet.has(invoice.id);
                  const isBusy = busyId === invoice.id;
                  return (
                    <tr
                      key={invoice.id}
                      className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                        isChecked ? 'bg-emerald-50/40 dark:bg-emerald-950/25' : ''
                      }`}
                    >
                      {onBulkInvoiceAction && (
                        <td className="py-3.5 pl-4 w-8">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectInvoice(invoice.id)}
                            aria-label={`Selecionar fatura ${invoice.id}`}
                            className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700 cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {invoice.id}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {invoice.customerName}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {invoice.description}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs whitespace-nowrap">
                        <span
                          className={
                            pastDue
                              ? 'text-rose-700 dark:text-rose-400 font-semibold'
                              : dueSoon
                                ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                : 'text-slate-600 dark:text-slate-300'
                          }
                        >
                          {invoice.dueDate}
                        </span>
                        {pastDue && (
                          <div className="text-[10px] font-sans font-medium text-rose-700 dark:text-rose-400">
                            Atrasada
                          </div>
                        )}
                        {!pastDue && dueSoon && (
                          <div className="text-[10px] font-sans font-medium text-amber-700 dark:text-amber-400">
                            Vence em breve
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatBRL(invoice.amount)}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className={`text-xs font-medium ${statusMeta.colorClass}`}>
                            {statusMeta.label}
                          </span>
                          {invoice.paidVia === 'pix_webhook' && (
                            <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                              · <Zap className="w-3 h-3" /> PIX Webhook
                            </span>
                          )}
                        </div>
                        {invoice.paidAt && (
                          <div className="text-xs text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                            {invoice.paidAt}
                          </div>
                        )}
                        {invoice.pixEndToEndId && (
                          <div
                            title={invoice.pixEndToEndId}
                            className="text-[11px] text-slate-400 dark:text-slate-500 font-mono truncate max-w-[180px]"
                          >
                            E2E {invoice.pixEndToEndId}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewInvoice(invoice)}
                            aria-label={`Visualizar fatura ${invoice.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Ver PIX
                          </button>
                          {onRemindInvoice && invoice.status !== 'pago' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleRemind(invoice.id)}
                              aria-label={`Enviar lembrete PIX da fatura ${invoice.id}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-md hover:bg-amber-100 dark:hover:bg-amber-950/70 whitespace-nowrap cursor-pointer disabled:opacity-50"
                            >
                              <Bell className="w-3.5 h-3.5" />
                              Lembrar
                            </button>
                          )}
                          {invoice.status !== 'pago' ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleStatusChange(invoice.id, 'pago')}
                              aria-label={`Marcar fatura ${invoice.id} como paga`}
                              className="px-2.5 py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 whitespace-nowrap cursor-pointer disabled:opacity-50"
                            >
                              Marcar paga
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleStatusChange(invoice.id, 'pendente')}
                              aria-label={`Reabrir fatura ${invoice.id}`}
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer disabled:opacity-50"
                            >
                              Reabrir
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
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
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-lg w-full p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h3
                  id="invoice-modal-title"
                  className="text-base font-semibold text-slate-900 dark:text-slate-100"
                >
                  Fatura {livePreviewInvoice.id}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {livePreviewInvoice.customerName} · Vencimento {livePreviewInvoice.dueDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewInvoice(null)}
                aria-label="Fechar visualização da fatura"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md cursor-pointer"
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
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {livePreviewInvoice.description}
                </p>
                <p className="text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                  {formatBRL(livePreviewInvoice.amount)}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Link público:{' '}
                  <a
                    href={`/fatura/${encodeURIComponent(livePreviewInvoice.id)}`}
                    className="font-mono text-emerald-700 dark:text-emerald-400 underline underline-offset-2"
                  >
                    /fatura/{livePreviewInvoice.id}
                  </a>
                </p>
                {livePreviewInvoice.paidVia === 'pix_webhook' &&
                  livePreviewInvoice.pixEndToEndId && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-emerald-800 dark:text-emerald-300 space-y-0.5">
                      <p className="font-medium">Confirmado via Webhook PIX</p>
                      <p className="font-mono text-[11px] break-all">
                        E2E: {livePreviewInvoice.pixEndToEndId}
                      </p>
                      {livePreviewInvoice.pixPayerName && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">
                          Pagador: {livePreviewInvoice.pixPayerName}
                        </p>
                      )}
                    </div>
                  )}
              </div>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="pix-copy-field"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                PIX Copia e Cola
              </label>
              <div className="flex gap-2">
                <input
                  id="pix-copy-field"
                  type="text"
                  readOnly
                  value={livePreviewInvoice.pixCode}
                  className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyPix(livePreviewInvoice)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                >
                  {copiedId === livePreviewInvoice.id ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedId === livePreviewInvoice.id ? 'Copiado' : 'Copiar PIX'}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Linha digitável (Boleto FEBRABAN)
              </p>
              <p className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md px-3 py-2 break-all">
                {livePreviewInvoice.boletoLine}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
