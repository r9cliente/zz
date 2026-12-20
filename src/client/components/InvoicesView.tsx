import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Link2,
  Plus,
  Search,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { formatBRL, type Invoice, type InvoiceStatus, type Lead } from '../../shared/consortium';
import {
  computeInvoiceCollectionMetrics,
  exportInvoicesToCsv,
  filterAndSortInvoices,
  formatCurrentIsoDateYMD,
  isInvoiceDueSoon,
  isInvoicePastDue,
  resolveInvoiceSummaryForSelection,
  type BulkInvoiceAction,
  type InvoicePaymentChannelFilter,
  type InvoiceQuickFilter,
  type InvoiceSortKey,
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
  onUpdateInvoice?: (
    id: string,
    patch: Partial<{
      customerName: string;
      description: string;
      amount: number;
      dueDate: string;
      status: InvoiceStatus;
    }>,
  ) => Promise<void>;
  onDeleteInvoice?: (id: string, force?: boolean) => Promise<void>;
  onRemindInvoice?: (
    id: string,
    force?: boolean,
  ) => Promise<{ whatsappDelivered: boolean }>;
  onBulkInvoiceAction?: (payload: {
    invoiceIds: string[];
    action: BulkInvoiceAction;
    force?: boolean;
  }) => Promise<{
    updatedCount: number;
    remindedCount: number;
    deletedCount?: number;
    skippedCount: number;
  }>;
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
  pendente: { label: 'Pendente', colorClass: 'text-amber-700 dark:text-amber-400' },
  pago: { label: 'Pago', colorClass: 'text-emerald-700 dark:text-emerald-400' },
  vencido: { label: 'Vencido', colorClass: 'text-red-700 dark:text-red-400' },
};

const BULK_ACTION_LABEL: Record<BulkInvoiceAction, string> = {
  mark_paid: 'marcar como pagas',
  send_reminder: 'enviar lembrete PIX',
  mark_overdue: 'marcar como vencidas',
  mark_pending: 'reabrir como pendentes',
  delete: 'excluir',
};

function getOffsetDueDateYmd(daysAhead: number): string {
  return formatCurrentIsoDateYMD(new Date(Date.now() + daysAhead * 86_400_000));
}

function getEndOfMonthDueDateYmd(): string {
  const now = new Date();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return formatCurrentIsoDateYMD(lastDay);
}

async function safeCopyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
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
  onUpdateInvoice,
  onDeleteInvoice,
  onRemindInvoice,
  onBulkInvoiceAction,
  onUpdatePixWebhookConfig,
  onRotatePixWebhookSecret,
  onSimulatePixWebhook,
}: InvoicesViewProps) {
  const [customerName, setCustomerName] = useState(leads[0]?.name ?? '');
  const [description, setDescription] = useState('Pedido / Contratação — Pagamento PIX');
  const [amount, setAmount] = useState('1490');
  const [dueDate, setDueDate] = useState<string>(() => getOffsetDueDateYmd(7));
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

  const [pendingBulkConfirm, setPendingBulkConfirm] = useState<{
    action: BulkInvoiceAction;
    invoiceIds: string[];
    includePaidForce: boolean;
  } | null>(null);

  const [pendingSingleConfirm, setPendingSingleConfirm] = useState<
    | { kind: 'delete'; invoice: Invoice; force: boolean }
    | { kind: 'reopen_webhook'; invoice: Invoice }
    | null
  >(null);

  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [editCustomer, setEditCustomer] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<InvoiceQuickFilter>('todas');
  const [channelFilter, setChannelFilter] = useState<InvoicePaymentChannelFilter>('todos');
  const [sortBy, setSortBy] = useState<InvoiceSortKey>('recentes');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const todayYmd = useMemo(() => formatCurrentIsoDateYMD(), []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewInvoice) setPreviewInvoice(null);
        else if (editingInvoice) setEditingInvoice(null);
        else if (pendingBulkConfirm) setPendingBulkConfirm(null);
        else if (pendingSingleConfirm) setPendingSingleConfirm(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewInvoice, editingInvoice, pendingBulkConfirm, pendingSingleConfirm]);

  const collection = useMemo(
    () => computeInvoiceCollectionMetrics(invoices, todayYmd),
    [invoices, todayYmd],
  );

  const filteredInvoices = useMemo(
    () =>
      filterAndSortInvoices(invoices, {
        search,
        statusFilter,
        channelFilter,
        sortBy,
        todayYmd,
      }),
    [invoices, search, statusFilter, channelFilter, sortBy, todayYmd],
  );

  const hasActiveFilters =
    search.trim().length > 0 ||
    statusFilter !== 'todas' ||
    channelFilter !== 'todos' ||
    sortBy !== 'recentes';

  const matchedCreateLead = useMemo(
    () =>
      leads.find((l) => l.name.trim().toLowerCase() === customerName.trim().toLowerCase()) ??
      null,
    [leads, customerName],
  );

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectionSummary = useMemo(
    () => resolveInvoiceSummaryForSelection(invoices, selectedIds),
    [invoices, selectedIds],
  );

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

  const leadMatchesInvoice = (inv: Invoice): boolean => {
    return leads.some(
      (l) =>
        (inv.leadId && l.id === inv.leadId) ||
        l.name.trim().toLowerCase() === inv.customerName.trim().toLowerCase(),
    );
  };

  const handleClearFilters = () => {
    setSearch('');
    setStatusFilter('todas');
    setChannelFilter('todos');
    setSortBy('recentes');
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
      await onCreateInvoice({
        leadId: matchedCreateLead?.id,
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
    setPendingSingleConfirm(null);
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

  const openEditModal = (inv: Invoice) => {
    setEditingInvoice(inv);
    setEditCustomer(inv.customerName);
    setEditDesc(inv.description);
    setEditAmount(String(inv.amount));
    setEditDueDate(inv.dueDate);
    setEditError(null);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingInvoice || !onUpdateInvoice) return;
    const numericAmount = Number(editAmount);
    if (
      editCustomer.trim().length < 2 ||
      editDesc.trim().length < 3 ||
      !Number.isFinite(numericAmount) ||
      numericAmount <= 0
    ) {
      setEditError('Informe cliente (mín. 2 caracteres), descrição e valor válido.');
      return;
    }
    setEditSaving(true);
    setEditError(null);
    try {
      const patch: Partial<{
        customerName: string;
        description: string;
        amount: number;
        dueDate: string;
      }> = {
        description: editDesc.trim(),
        dueDate: editDueDate,
      };
      if (editingInvoice.status !== 'pago') {
        patch.customerName = editCustomer.trim();
        patch.amount = numericAmount;
      }
      await onUpdateInvoice(editingInvoice.id, patch);
      setActionBanner({
        type: 'ok',
        text: `Fatura ${editingInvoice.id} atualizada com sucesso.`,
      });
      setEditingInvoice(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Não foi possível salvar a fatura.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleConfirmDeleteSingle = async (invoice: Invoice, force: boolean) => {
    if (!onDeleteInvoice) return;
    setBusyId(invoice.id);
    setActionBanner(null);
    setPendingSingleConfirm(null);
    try {
      await onDeleteInvoice(invoice.id, force);
      setSelectedIds((prev) => prev.filter((id) => id !== invoice.id));
      setActionBanner({ type: 'ok', text: `Fatura ${invoice.id} excluída.` });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PAID_INVOICE') {
        setPendingSingleConfirm({ kind: 'delete', invoice, force: true });
      } else {
        setActionBanner({
          type: 'err',
          text: err instanceof Error ? err.message : 'Não foi possível excluir a fatura.',
        });
      }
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
    setPendingBulkConfirm(null);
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
      } else if (action === 'delete') {
        setActionBanner({
          type: 'ok',
          text: `Faturas excluídas: ${res.deletedCount ?? 0}${
            res.skippedCount > 0 ? ` · ${res.skippedCount} protegida(s)/ignorada(s)` : ''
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
    try {
      const csv = exportInvoicesToCsv(filteredInvoices, todayYmd);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `faturas-pix-${todayYmd}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setActionBanner({
        type: 'ok',
        text: `CSV exportado com segurança (${filteredInvoices.length} fatura(s)).`,
      });
    } catch {
      setActionBanner({
        type: 'err',
        text: 'Não foi possível gerar o arquivo CSV neste navegador.',
      });
    }
  };

  const handleCopy = async (key: string, value: string, label: string) => {
    const ok = await safeCopyToClipboard(value);
    if (ok) {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } else {
      setActionBanner({
        type: 'err',
        text: `Não foi possível copiar ${label} automaticamente. Copie manualmente pelo campo.`,
      });
    }
  };

  const buildPublicInvoiceUrl = (invoiceId: string) => {
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : publicBaseUrl || '';
    return `${origin.replace(/\/+$/, '')}/fatura/${encodeURIComponent(invoiceId)}`;
  };

  const livePreviewInvoice = previewInvoice
    ? invoices.find((inv) => inv.id === previewInvoice.id) ?? previewInvoice
    : null;

  return (
    <div className="space-y-6">
      {/* Top KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setStatusFilter('pendentes')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-lg p-5 transition-colors cursor-pointer"
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">Cobranças em aberto</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {formatBRL(collection.pendingAmountBRL)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {collection.pendingCount + collection.overdueCount} aguardando PIX
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('pagas')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-800 rounded-lg p-5 transition-colors cursor-pointer"
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">Total recebido</p>
          <p className="mt-1.5 text-2xl font-semibold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
            {formatBRL(collection.paidAmountBRL)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {collection.paidCount} liquidadas · {collection.webhookPaidCount} automáticas
          </p>
        </button>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Ticket médio emitido</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {formatBRL(collection.averageTicketBRL)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {collection.totalCount} fatura(s) · {collection.collectionRatePercent}% recebido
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
            {pixWebhookSummary.confirmedCount} confirmados ·{' '}
            {formatBRL(pixWebhookSummary.confirmedVolumeBRL)}
          </p>
        </div>
      </div>

      {/* Aging & collection health quick filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => setStatusFilter((curr) => (curr === 'vencidas' ? 'todas' : 'vencidas'))}
          className={`text-left bg-white dark:bg-slate-900 border rounded-lg px-4 py-3 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
            statusFilter === 'vencidas'
              ? 'border-rose-400 dark:border-rose-700 ring-1 ring-rose-300/60 dark:ring-rose-800/60'
              : 'border-rose-200/80 dark:border-rose-900/60 hover:border-rose-300 dark:hover:border-rose-800'
          }`}
        >
          <div>
            <p className="text-[11px] font-medium text-rose-700 dark:text-rose-400">Vencidas</p>
            <p className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatBRL(collection.overdueAmountBRL)}
            </p>
          </div>
          <span className="text-xs font-mono font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
            {collection.overdueCount} fat.
          </span>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((curr) => (curr === 'vencendo' ? 'todas' : 'vencendo'))}
          className={`text-left bg-white dark:bg-slate-900 border rounded-lg px-4 py-3 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
            statusFilter === 'vencendo'
              ? 'border-amber-400 dark:border-amber-700 ring-1 ring-amber-300/60 dark:ring-amber-800/60'
              : 'border-amber-200/80 dark:border-amber-900/60 hover:border-amber-300 dark:hover:border-amber-800'
          }`}
        >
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
        </button>

        <button
          type="button"
          onClick={() =>
            setChannelFilter((curr) => (curr === 'pix_webhook' ? 'todos' : 'pix_webhook'))
          }
          className={`text-left bg-white dark:bg-slate-900 border rounded-lg px-4 py-3 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
            channelFilter === 'pix_webhook'
              ? 'border-emerald-400 dark:border-emerald-700 ring-1 ring-emerald-300/60 dark:ring-emerald-800/60'
              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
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
        </button>
      </div>

      {/* Feedback & Quiet-Hours confirmation banners */}
      {actionBanner && (
        <div
          role={actionBanner.type === 'err' ? 'alert' : 'status'}
          className={`px-4 py-3 rounded-lg border text-xs font-medium flex items-center justify-between gap-3 app-toast-enter ${
            actionBanner.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
          }`}
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            {actionBanner.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
            )}
            <span className="break-words">{actionBanner.text}</span>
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
          className="px-4 py-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-xs flex flex-wrap items-center justify-between gap-3 app-panel-enter"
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

      {/* Explicit single-action confirmation banner (reopen webhook-paid or delete) */}
      {pendingSingleConfirm && (
        <div
          role="alert"
          className="px-4 py-3 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 text-xs flex flex-wrap items-center justify-between gap-3 app-panel-enter"
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0" />
            {pendingSingleConfirm.kind === 'delete'
              ? pendingSingleConfirm.invoice.status === 'pago'
                ? `A fatura ${pendingSingleConfirm.invoice.id} (${formatBRL(pendingSingleConfirm.invoice.amount)}) já está PAGA. Deseja realmente removê-la do histórico?`
                : `Confirmar exclusão da fatura ${pendingSingleConfirm.invoice.id} (${pendingSingleConfirm.invoice.customerName} · ${formatBRL(pendingSingleConfirm.invoice.amount)})?`
              : `A fatura ${pendingSingleConfirm.invoice.id} foi liquidada via Webhook PIX (${pendingSingleConfirm.invoice.pixEndToEndId ?? 'E2E'}). Reabrir apagará os dados de conciliação.`}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPendingSingleConfirm(null)}
              className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={busyId !== null}
              onClick={() => {
                if (pendingSingleConfirm.kind === 'delete') {
                  void handleConfirmDeleteSingle(
                    pendingSingleConfirm.invoice,
                    pendingSingleConfirm.force,
                  );
                } else {
                  void handleStatusChange(pendingSingleConfirm.invoice.id, 'pendente');
                }
              }}
              className="px-3 py-1.5 rounded-md bg-rose-700 hover:bg-rose-800 text-white font-semibold cursor-pointer disabled:opacity-60"
            >
              {pendingSingleConfirm.kind === 'delete' ? 'Confirmar exclusão' : 'Confirmar reabertura'}
            </button>
          </div>
        </div>
      )}

      {/* Create invoice */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Emitir nova fatura PIX / Boleto
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Gere cobranças com código PIX Copia e Cola, link público{' '}
              <span className="font-mono">/fatura/:id</span> e baixa automática via webhook PIX.
            </p>
          </div>
          {matchedCreateLead && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Vinculada ao lead no CRM
            </span>
          )}
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
            <div className="lg:col-span-3 space-y-1.5">
              <label
                htmlFor="inv-customer"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Cliente
              </label>
              <input
                id="inv-customer"
                type="text"
                list="invoice-leads-datalist"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Nome completo ou lead"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <datalist id="invoice-leads-datalist">
                {leads.map((lead) => (
                  <option key={lead.id} value={lead.name} />
                ))}
              </datalist>
            </div>

            <div className="lg:col-span-3 space-y-1.5">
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

            <div className="lg:col-span-2 space-y-1.5">
              <label
                htmlFor="inv-amount"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Valor (R$)
              </label>
              <input
                id="inv-amount"
                type="number"
                min={0.01}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="lg:col-span-2 space-y-1.5">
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

            <div className="sm:col-span-2 lg:col-span-2">
              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap cursor-pointer app-press"
              >
                <Plus className="w-4 h-4" />
                {submitting ? 'Gerando...' : 'Gerar fatura'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-slate-500 dark:text-slate-400 mr-1">Vencimento rápido:</span>
            {[
              { label: '+3 dias', value: getOffsetDueDateYmd(3) },
              { label: '+7 dias', value: getOffsetDueDateYmd(7) },
              { label: '+15 dias', value: getOffsetDueDateYmd(15) },
              { label: 'Fim do mês', value: getEndOfMonthDueDateYmd() },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setDueDate(preset.value)}
                className={`px-2 py-0.5 rounded border transition-colors cursor-pointer ${
                  dueDate === preset.value
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 font-medium'
                    : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                {preset.label}
              </button>
            ))}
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
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Faturas emitidas
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {filteredInvoices.length}/{invoices.length}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:flex-none min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <label htmlFor="inv-search" className="sr-only">
                  Buscar faturas por cliente, ID, descrição ou E2E
                </label>
                <input
                  id="inv-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar cliente, ID ou E2E..."
                  className="w-full sm:w-56 pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <select
                aria-label="Filtrar por canal de pagamento"
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value as InvoicePaymentChannelFilter)}
                className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="todos">Todos os canais</option>
                <option value="pix_webhook">PIX Webhook</option>
                <option value="manual">Baixa manual</option>
                <option value="em_aberto">Sem baixa</option>
              </select>

              <select
                aria-label="Ordenar faturas"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as InvoiceSortKey)}
                className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="recentes">Mais recentes</option>
                <option value="vencimento_asc">Vencimento próximo</option>
                <option value="maior_valor">Maior valor</option>
                <option value="menor_valor">Menor valor</option>
              </select>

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
                  { id: 'vencendo' as const, label: `Vencendo (${collection.dueSoonCount})` },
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

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Limpar filtros
              </button>
            )}
          </div>

          {/* Bulk action bar with explicit confirmation */}
          {onBulkInvoiceAction && selectedIds.length > 0 && (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 space-y-2.5 text-xs app-panel-enter">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-emerald-900 dark:text-emerald-200 mr-1 font-mono tabular-nums">
                  {selectionSummary.count} selecionada{selectionSummary.count === 1 ? '' : 's'} ·{' '}
                  {formatBRL(selectionSummary.totalAmountBRL)}
                </span>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() =>
                    setPendingBulkConfirm({
                      action: 'mark_paid',
                      invoiceIds: [...selectedIds],
                      includePaidForce: false,
                    })
                  }
                  className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-medium cursor-pointer disabled:opacity-50"
                >
                  Marcar pagas
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() =>
                    setPendingBulkConfirm({
                      action: 'send_reminder',
                      invoiceIds: [...selectedIds],
                      includePaidForce: false,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/60 dark:hover:bg-emerald-950/60 font-medium cursor-pointer disabled:opacity-50"
                >
                  <Bell className="w-3 h-3" />
                  Enviar lembrete PIX
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() =>
                    setPendingBulkConfirm({
                      action: 'mark_overdue',
                      invoiceIds: [...selectedIds],
                      includePaidForce: false,
                    })
                  }
                  className="px-2.5 py-1 rounded bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 font-medium cursor-pointer disabled:opacity-50"
                >
                  Marcar vencidas
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() =>
                    setPendingBulkConfirm({
                      action: 'mark_pending',
                      invoiceIds: [...selectedIds],
                      includePaidForce: false,
                    })
                  }
                  className="px-2.5 py-1 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 font-medium cursor-pointer disabled:opacity-50"
                >
                  Reabrir
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() =>
                    setPendingBulkConfirm({
                      action: 'delete',
                      invoiceIds: [...selectedIds],
                      includePaidForce: false,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white dark:bg-slate-800 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-medium cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3 h-3" />
                  Excluir
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedIds([]);
                    setPendingBulkConfirm(null);
                  }}
                  aria-label="Limpar seleção de faturas"
                  className="ml-auto p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {pendingBulkConfirm && (
                <div className="pt-2.5 border-t border-emerald-200/80 dark:border-emerald-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="space-y-1">
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      Confirmar <strong>{BULK_ACTION_LABEL[pendingBulkConfirm.action]}</strong> para{' '}
                      {selectionSummary.count} fatura(s) ({formatBRL(selectionSummary.totalAmountBRL)})?
                    </p>
                    {(pendingBulkConfirm.action === 'delete' && selectionSummary.paidCount > 0) ||
                    ((pendingBulkConfirm.action === 'mark_pending' ||
                      pendingBulkConfirm.action === 'mark_overdue') &&
                      selectionSummary.webhookPaidCount > 0) ? (
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-rose-700 dark:text-rose-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pendingBulkConfirm.includePaidForce}
                          onChange={(e) =>
                            setPendingBulkConfirm((prev) =>
                              prev ? { ...prev, includePaidForce: e.target.checked } : prev,
                            )
                          }
                          className="accent-rose-700"
                        />
                        {pendingBulkConfirm.action === 'delete'
                          ? `Incluir ${selectionSummary.paidCount} fatura(s) já paga(s) na exclusão`
                          : `Incluir ${selectionSummary.webhookPaidCount} fatura(s) confirmada(s) via PIX Webhook`}
                      </label>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPendingBulkConfirm(null)}
                      className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={() =>
                        void handleBulkAction(
                          pendingBulkConfirm.action,
                          pendingBulkConfirm.invoiceIds,
                          pendingBulkConfirm.includePaidForce,
                        )
                      }
                      className={`px-3 py-1 rounded text-white font-semibold cursor-pointer disabled:opacity-50 ${
                        pendingBulkConfirm.action === 'delete'
                          ? 'bg-rose-700 hover:bg-rose-800'
                          : 'bg-emerald-700 hover:bg-emerald-800'
                      }`}
                    >
                      {bulkBusy ? 'Processando...' : 'Confirmar ação'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Mobile cards view */}
        <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-800">
          {filteredInvoices.length === 0 ? (
            <p className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
              Nenhuma fatura encontrada para os filtros aplicados.
            </p>
          ) : (
            filteredInvoices.map((invoice) => {
              const statusMeta = STATUS_META[invoice.status];
              const pastDue = isInvoicePastDue(invoice, todayYmd);
              const dueSoon = isInvoiceDueSoon(invoice, todayYmd, 3);
              const isChecked = selectedIdSet.has(invoice.id);
              const isBusy = busyId === invoice.id;
              return (
                <div
                  key={invoice.id}
                  className={`p-4 space-y-2.5 ${
                    isChecked ? 'bg-emerald-50/40 dark:bg-emerald-950/25' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {onBulkInvoiceAction && (
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectInvoice(invoice.id)}
                          aria-label={`Selecionar fatura ${invoice.id}`}
                          className="mt-1 w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700 cursor-pointer"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {invoice.id}
                        </p>
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {invoice.customerName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                          {invoice.description}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {formatBRL(invoice.amount)}
                      </p>
                      <span className={`text-[11px] font-medium ${statusMeta.colorClass}`}>
                        {statusMeta.label}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    <span
                      className={
                        pastDue
                          ? 'text-rose-700 dark:text-rose-400 font-semibold'
                          : dueSoon
                            ? 'text-amber-700 dark:text-amber-400 font-semibold'
                            : ''
                      }
                    >
                      Venc. {invoice.dueDate}
                      {pastDue ? ' · Atrasada' : dueSoon ? ' · Vence em breve' : ''}
                    </span>
                    {invoice.paidVia === 'pix_webhook' && (
                      <span className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400 font-sans font-medium">
                        <Zap className="w-3 h-3" /> PIX Webhook
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setPreviewInvoice(invoice)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Ver PIX
                    </button>
                    {onUpdateInvoice && (
                      <button
                        type="button"
                        onClick={() => openEditModal(invoice)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        Editar
                      </button>
                    )}
                    {onRemindInvoice && invoice.status !== 'pago' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRemind(invoice.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-md cursor-pointer disabled:opacity-50"
                      >
                        <Bell className="w-3 h-3" />
                        Lembrar
                      </button>
                    )}
                    {invoice.status !== 'pago' ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleStatusChange(invoice.id, 'pago')}
                        className="px-2.5 py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-md cursor-pointer disabled:opacity-50"
                      >
                        Marcar paga
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          invoice.paidVia === 'pix_webhook'
                            ? setPendingSingleConfirm({ kind: 'reopen_webhook', invoice })
                            : void handleStatusChange(invoice.id, 'pendente')
                        }
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer disabled:opacity-50"
                      >
                        Reabrir
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop table view */}
        <div className="hidden md:block overflow-x-auto">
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
                  const hasLead = leadMatchesInvoice(invoice);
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
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy(
                                `link-${invoice.id}`,
                                buildPublicInvoiceUrl(invoice.id),
                                'o link da fatura',
                              )
                            }
                            aria-label={`Copiar link da fatura ${invoice.id}`}
                            title="Copiar link público da fatura"
                            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                          >
                            {copiedKey === `link-${invoice.id}` ? (
                              <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                            ) : (
                              <Link2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {onUpdateInvoice && (
                            <button
                              type="button"
                              onClick={() => openEditModal(invoice)}
                              aria-label={`Editar fatura ${invoice.id}`}
                              title="Editar fatura"
                              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {onRemindInvoice && invoice.status !== 'pago' && (
                            <button
                              type="button"
                              disabled={isBusy || !hasLead}
                              title={
                                hasLead
                                  ? 'Enviar lembrete PIX pelo WhatsApp'
                                  : 'Nenhum lead com este nome encontrado no CRM'
                              }
                              onClick={() => void handleRemind(invoice.id)}
                              aria-label={`Enviar lembrete PIX da fatura ${invoice.id}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-md hover:bg-amber-100 dark:hover:bg-amber-950/70 whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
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
                              onClick={() =>
                                invoice.paidVia === 'pix_webhook'
                                  ? setPendingSingleConfirm({ kind: 'reopen_webhook', invoice })
                                  : void handleStatusChange(invoice.id, 'pendente')
                              }
                              aria-label={`Reabrir fatura ${invoice.id}`}
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer disabled:opacity-50"
                            >
                              Reabrir
                            </button>
                          )}
                          {onDeleteInvoice && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                setPendingSingleConfirm({
                                  kind: 'delete',
                                  invoice,
                                  force: invoice.status === 'pago',
                                })
                              }
                              aria-label={`Excluir fatura ${invoice.id}`}
                              title="Excluir fatura"
                              className="p-1.5 text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 rounded-md cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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

      {/* Edit Invoice Modal */}
      {editingInvoice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-invoice-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingInvoice(null);
          }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-4 app-backdrop-enter"
        >
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-md w-full p-6 space-y-4 shadow-2xl app-modal-enter"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3
                  id="edit-invoice-modal-title"
                  className="text-base font-semibold text-slate-900 dark:text-slate-100"
                >
                  Editar fatura {editingInvoice.id}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {editingInvoice.status === 'pago'
                    ? 'Fatura paga: apenas descrição e vencimento podem ser ajustados sem reabrir.'
                    : 'Alterar cliente ou valor recalcula automaticamente o PIX Copia e Cola e o boleto.'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar edição da fatura"
                onClick={() => setEditingInvoice(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editError && (
              <p
                role="alert"
                className="text-xs px-3 py-2 rounded-md border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300"
              >
                {editError}
              </p>
            )}

            <div className="space-y-3">
              <div className="space-y-1">
                <label
                  htmlFor="edit-inv-customer"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Cliente
                </label>
                <input
                  id="edit-inv-customer"
                  type="text"
                  value={editCustomer}
                  disabled={editingInvoice.status === 'pago'}
                  onChange={(e) => setEditCustomer(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 disabled:opacity-60"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="edit-inv-desc"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Descrição
                </label>
                <input
                  id="edit-inv-desc"
                  type="text"
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="edit-inv-amount"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Valor (R$)
                  </label>
                  <input
                    id="edit-inv-amount"
                    type="number"
                    min={0.01}
                    step="0.01"
                    disabled={editingInvoice.status === 'pago'}
                    value={editAmount}
                    onChange={(e) => setEditAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 disabled:opacity-60"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="edit-inv-due"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Vencimento
                  </label>
                  <input
                    id="edit-inv-due"
                    type="date"
                    value={editDueDate}
                    onChange={(e) => setEditDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingInvoice(null)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={editSaving}
                className="px-4 py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-60 cursor-pointer app-press"
              >
                {editSaving ? 'Salvando...' : 'Salvar alterações'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Preview PIX Modal */}
      {livePreviewInvoice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="invoice-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewInvoice(null);
          }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-4 app-backdrop-enter"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-lg w-full p-6 space-y-5 shadow-2xl app-modal-enter">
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
                  onClick={() =>
                    void handleCopy(
                      `pix-${livePreviewInvoice.id}`,
                      livePreviewInvoice.pixCode,
                      'o código PIX',
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                >
                  {copiedKey === `pix-${livePreviewInvoice.id}` ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === `pix-${livePreviewInvoice.id}` ? 'Copiado' : 'Copiar PIX'}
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
