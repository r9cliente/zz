import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  KeyRound,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { formatBRL, type Invoice } from '../../shared/consortium';
import {
  buildPixWebhookLogsCsv,
  buildSamplePixWebhookPayload,
  filterPixWebhookLogs,
  type PixLogStatusFilter,
  type PixWebhookConfig,
  type PixWebhookEventStatus,
  type PixWebhookLogRecord,
  type PixWebhookProviderId,
  type PixWebhookProviderSpec,
  type PixWebhookSummary,
} from '../../shared/pixWebhook';
import { safeCopyToClipboard } from '../utils/clipboard';
import { StepUpConfirmModal } from './StepUpConfirmModal';

interface PixInstantWebhookPanelProps {
  tenantSlug: string;
  publicBaseUrl: string;
  invoices: Invoice[];
  config: PixWebhookConfig;
  logs: PixWebhookLogRecord[];
  summary: PixWebhookSummary;
  providers: PixWebhookProviderSpec[];
  onUpdateConfig: (
    patch: Partial<{
      enabled: boolean;
      provider: PixWebhookProviderId;
      autoMarkInvoicePaid: boolean;
      autoMoveLeadToClosed: boolean;
      autoSendWhatsAppReceipt: boolean;
      strictAmountCheck: boolean;
      customSecret: string;
      stepUpProofToken: string;
    }>,
  ) => Promise<{ rotatedSecret?: string }>;
  onRotateSecret: () => Promise<string>;
  onSimulateWebhook: (payload: {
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
  onClearLogs?: (mode: 'simulated' | 'all') => Promise<{ clearedCount: number }>;
}

const LOG_STATUS_META: Record<PixWebhookEventStatus, { label: string; colorClass: string }> = {
  confirmed: { label: 'Confirmado', colorClass: 'text-emerald-700 dark:text-emerald-400' },
  idempotent: { label: 'Idempotente', colorClass: 'text-slate-600 dark:text-slate-400' },
  amount_mismatch: { label: 'Valor divergente', colorClass: 'text-amber-700 dark:text-amber-400' },
  not_found: { label: 'Fatura não encontrada', colorClass: 'text-amber-700 dark:text-amber-400' },
  rejected_signature: { label: 'Assinatura rejeitada', colorClass: 'text-red-700 dark:text-red-400' },
  ignored: { label: 'Ignorado', colorClass: 'text-slate-500 dark:text-slate-400' },
};

type PixLogFilter = PixLogStatusFilter;

function formatShortIsoTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function PixInstantWebhookPanel({
  tenantSlug,
  publicBaseUrl,
  invoices,
  config,
  logs,
  summary,
  providers,
  onUpdateConfig,
  onRotateSecret,
  onSimulateWebhook,
  onClearLogs,
}: PixInstantWebhookPanelProps) {
  const origin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : publicBaseUrl || 'http://localhost:3000';
  const webhookUrl = `${origin.replace(/\/$/, '')}/api/pix/webhook/${encodeURIComponent(tenantSlug)}`;

  const pendingInvoices = useMemo(
    () => invoices.filter((inv) => inv.status !== 'pago'),
    [invoices],
  );
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>(
    pendingInvoices[0]?.id ?? invoices[0]?.id ?? '',
  );
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [showCustomSecret, setShowCustomSecret] = useState(false);
  const [customSecretInput, setCustomSecretInput] = useState('');
  const [showPayloadDocs, setShowPayloadDocs] = useState(false);
  const [logFilter, setLogFilter] = useState<PixLogFilter>('todos');
  const [logSearch, setLogSearch] = useState('');
  const [showAllLogs, setShowAllLogs] = useState(false);
  const [pendingClearMode, setPendingClearMode] = useState<'simulated' | 'all' | null>(null);
  const [pendingSecretStepUp, setPendingSecretStepUp] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null,
  );

  const filteredLogs = useMemo(
    () => filterPixWebhookLogs(logs, { search: logSearch, statusFilter: logFilter }),
    [logs, logSearch, logFilter],
  );
  const simulatedCount = useMemo(() => logs.filter((l) => l.simulated).length, [logs]);

  const activeProvider =
    providers.find((p) => p.id === config.provider) ?? providers[0];

  const effectiveSelectedId =
    invoices.some((inv) => inv.id === selectedInvoiceId)
      ? selectedInvoiceId
      : pendingInvoices[0]?.id ?? invoices[0]?.id ?? '';

  const sampleInvoice =
    invoices.find((inv) => inv.id === effectiveSelectedId) ??
    pendingInvoices[0] ??
    invoices[0] ?? {
      id: 'FAT-2026-085',
      customerName: 'Cliente Exemplo',
      amount: 1490,
    };

  const samplePayloadJson = useMemo(
    () =>
      JSON.stringify(
        buildSamplePixWebhookPayload(
          config.provider,
          sampleInvoice,
          'E18236120202612101500s0123456789',
        ),
        null,
        2,
      ),
    [config.provider, sampleInvoice],
  );

  const curlSnippet = useMemo(() => {
    const tokenHeader = activeProvider?.authHeader || 'X-Pix-Token';
    const authValue =
      tokenHeader === 'Authorization'
        ? 'Bearer <SEU_SEGREDO_WEBHOOK_PIX>'
        : '<SEU_SEGREDO_WEBHOOK_PIX>';
    return `curl -X POST "${webhookUrl}" \\\n  -H "Content-Type: application/json" \\\n  -H "${tokenHeader}: ${authValue}" \\\n  -d '${JSON.stringify(
      buildSamplePixWebhookPayload(
        config.provider,
        sampleInvoice,
        'E18236120202612101500s0123456789',
      ),
    )}'`;
  }, [activeProvider, config.provider, sampleInvoice, webhookUrl]);

  const copyText = async (key: string, value: string) => {
    const copied = await safeCopyToClipboard(value);
    if (copied) {
      setCopiedField(key);
      setTimeout(() => setCopiedField((prev) => (prev === key ? null : prev)), 2000);
    } else {
      setFeedback({
        kind: 'error',
        text: 'Não foi possível copiar automaticamente. Selecione o texto manualmente.',
      });
    }
  };

  const handleExportLogsCsv = () => {
    try {
      const csv = buildPixWebhookLogsCsv(filteredLogs);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `webhook-pix-logs-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setFeedback({
        kind: 'success',
        text: `CSV exportado com segurança (${filteredLogs.length} evento(s)).`,
      });
    } catch {
      setFeedback({ kind: 'error', text: 'Não foi possível exportar o CSV neste navegador.' });
    }
  };

  const handleConfirmClearLogs = async (mode: 'simulated' | 'all') => {
    if (!onClearLogs) return;
    setBusyAction('clear-logs');
    setFeedback(null);
    setPendingClearMode(null);
    try {
      const res = await onClearLogs(mode);
      setFeedback({
        kind: 'success',
        text:
          res.clearedCount > 0
            ? `${res.clearedCount} registro(s) de log removido(s). A proteção contra duplicidade E2E continua ativa.`
            : 'Nenhum registro correspondente para limpar.',
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Erro ao limpar logs de webhook PIX.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const runUpdate = async (
    actionKey: string,
    patch: Parameters<PixInstantWebhookPanelProps['onUpdateConfig']>[0],
    successMsg?: string,
  ) => {
    setBusyAction(actionKey);
    setFeedback(null);
    try {
      const res = await onUpdateConfig(patch);
      if (res.rotatedSecret) {
        setRevealedSecret(res.rotatedSecret);
      }
      if (successMsg) {
        setFeedback({ kind: 'success', text: successMsg });
      }
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Não foi possível atualizar o webhook PIX.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRotateSecret = async () => {
    setBusyAction('rotate');
    setFeedback(null);
    try {
      const nextSecret = await onRotateSecret();
      setRevealedSecret(nextSecret);
      setFeedback({
        kind: 'success',
        text: 'Novo segredo HMAC/Token gerado. Copie e atualize no painel do seu banco/PSP.',
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Erro ao rotacionar segredo do webhook PIX.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveCustomSecret = async () => {
    const trimmed = customSecretInput.trim();
    if (trimmed.length < 12 || /\s/.test(trimmed)) {
      setFeedback({
        kind: 'error',
        text: 'Informe um token com pelo menos 12 caracteres e sem espaços.',
      });
      return;
    }
    setPendingSecretStepUp(trimmed);
  };

  const commitCustomSecret = async (trimmed: string, proofToken?: string) => {
    setPendingSecretStepUp(null);
    await runUpdate(
      'custom-secret',
      proofToken ? { customSecret: trimmed, stepUpProofToken: proofToken } : { customSecret: trimmed },
      proofToken
        ? 'Segredo personalizado salvo com confirmação extra registrada na auditoria.'
        : 'Segredo personalizado do PSP salvo no cofre criptografado.',
    );
    setCustomSecretInput('');
    setShowCustomSecret(false);
  };

  const handleSimulate = async () => {
    setBusyAction('simulate');
    setFeedback(null);
    try {
      const res = await onSimulateWebhook({
        invoiceId: effectiveSelectedId || undefined,
        provider: config.provider,
      });
      if (res.status === 'confirmed') {
        setFeedback({
          kind: 'success',
          text: `Confirmação PIX recebida (${res.invoiceId}) · E2E ${res.endToEndId} · ${res.signedHeaderPreview ?? 'HMAC-SHA256 válido'}.`,
        });
      } else if (res.status === 'idempotent') {
        setFeedback({
          kind: 'success',
          text: res.reason ?? 'Fatura já constava como paga (proteção idempotente ativa).',
        });
      } else {
        setFeedback({
          kind: 'error',
          text: res.reason ?? `Evento processado com status: ${res.status}.`,
        });
      }
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Erro ao simular webhook PIX.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <section
      aria-label="Webhook de confirmação instantânea de PIX"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 sm:px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Webhook de Confirmação Instantânea de PIX
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Receba notificações em tempo real do seu banco ou PSP (Efí, Mercado Pago, Asaas,
            OpenPix, Inter, PagBank) para dar baixa automática, mover o lead e enviar recibo no
            WhatsApp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <span
            className={`text-xs font-medium ${
              config.enabled
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {config.enabled
              ? 'Ativo · Escutando liquidações PIX'
              : 'Pausado · Ignorando recebimentos'}
          </span>
          <button
            type="button"
            disabled={busyAction === 'toggle-enabled'}
            onClick={() =>
              void runUpdate(
                'toggle-enabled',
                { enabled: !config.enabled },
                !config.enabled
                  ? 'Webhook PIX ativado para confirmações instantâneas.'
                  : 'Webhook PIX pausado.',
              )
            }
            className={`px-3 py-1.5 text-xs font-medium rounded-md border whitespace-nowrap cursor-pointer disabled:opacity-60 app-press ${
              config.enabled
                ? 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                : 'border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800'
            }`}
          >
            {config.enabled ? 'Pausar webhook' : 'Ativar webhook'}
          </button>
        </div>
      </div>

      <div className="p-4 sm:p-6 space-y-6">
        {/* Endpoint URL + Provider */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-2">
            <label
              htmlFor="pix-webhook-url"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              URL de destino do Webhook PIX (POST HTTPS)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="pix-webhook-url"
                type="text"
                readOnly
                value={webhookUrl}
                className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200"
              />
              <button
                type="button"
                onClick={() => void copyText('url', webhookUrl)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer app-press"
              >
                {copiedField === 'url' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedField === 'url' ? 'Copiado' : 'Copiar URL'}
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeProvider?.docsHint}
            </p>
          </div>

          <div className="lg:col-span-5 space-y-2">
            <label
              htmlFor="pix-provider-select"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Banco / Provedor PIX (PSP)
            </label>
            <select
              id="pix-provider-select"
              value={config.provider}
              disabled={busyAction === 'provider'}
              onChange={(e) =>
                void runUpdate(
                  'provider',
                  { provider: e.target.value as PixWebhookProviderId },
                  'Provedor PIX atualizado.',
                )
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              {providers.map((provider) => (
                <option key={provider.id} value={provider.id}>
                  {provider.name}
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Aceita assinatura{' '}
              <span className="font-mono text-slate-700 dark:text-slate-200">X-Pix-Signature</span>{' '}
              (HMAC-SHA256) ou cabeçalho{' '}
              <span className="font-mono text-slate-700 dark:text-slate-200">
                {activeProvider?.authHeader ?? 'X-Pix-Token'}
              </span>
              .
            </p>
          </div>
        </div>

        {/* Secret & Security */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-4 bg-slate-50/70 dark:bg-slate-950/60 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Segredo de Assinatura HMAC-SHA256 / Token do PSP
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Armazenado criptografado no servidor:{' '}
                  <span className="font-mono text-slate-800 dark:text-slate-200">
                    {config.maskedSecret}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCustomSecret((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Informar token do PSP
              </button>
              <button
                type="button"
                disabled={busyAction === 'rotate'}
                onClick={() => void handleRotateSecret()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'rotate' ? 'animate-spin' : ''}`} />
                Gerar novo segredo
              </button>
            </div>
          </div>

          {showCustomSecret && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-2 app-panel-enter">
              <input
                type="password"
                value={customSecretInput}
                onChange={(e) => setCustomSecretInput(e.target.value)}
                placeholder="Cole o token de webhook fornecido pelo Asaas, Efí ou Mercado Pago"
                className="flex-1 px-3 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <button
                type="button"
                disabled={busyAction === 'custom-secret'}
                onClick={() => void handleSaveCustomSecret()}
                className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                Salvar segredo
              </button>
            </div>
          )}

          {revealedSecret && (
            <div className="pt-3 border-t border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/50 -mx-4 -mb-4 px-4 py-3 rounded-b-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 app-panel-enter">
              <div className="min-w-0">
                <p className="text-xs font-medium text-emerald-900 dark:text-emerald-200">
                  Novo segredo gerado (exibido apenas agora):
                </p>
                <p className="text-xs font-mono text-emerald-800 dark:text-emerald-300 break-all mt-0.5">
                  {revealedSecret}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void copyText('secret', revealedSecret)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-900 dark:text-emerald-100 bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-md hover:bg-emerald-50 dark:hover:bg-slate-700 cursor-pointer"
                >
                  {copiedField === 'secret' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedField === 'secret' ? 'Copiado' : 'Copiar segredo'}
                </button>
                <button
                  type="button"
                  onClick={() => setRevealedSecret(null)}
                  className="px-2 py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Ocultar
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Automation checkboxes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="flex items-start gap-2.5 p-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40 rounded-md cursor-pointer hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
            <input
              type="checkbox"
              checked={config.autoMarkInvoicePaid}
              onChange={(e) =>
                void runUpdate('auto-paid', { autoMarkInvoicePaid: e.target.checked })
              }
              className="mt-0.5 accent-emerald-700"
            />
            <span className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              <strong className="block text-slate-900 dark:text-slate-100 font-medium">
                Baixa automática
              </strong>
              Marca a fatura como paga na hora
            </span>
          </label>

          <label className="flex items-start gap-2.5 p-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40 rounded-md cursor-pointer hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
            <input
              type="checkbox"
              checked={config.autoMoveLeadToClosed}
              onChange={(e) =>
                void runUpdate('auto-lead', { autoMoveLeadToClosed: e.target.checked })
              }
              className="mt-0.5 accent-emerald-700"
            />
            <span className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              <strong className="block text-slate-900 dark:text-slate-100 font-medium">
                Avançar funil CRM
              </strong>
              Move o lead para etapa Fechado
            </span>
          </label>

          <label className="flex items-start gap-2.5 p-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40 rounded-md cursor-pointer hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
            <input
              type="checkbox"
              checked={config.autoSendWhatsAppReceipt}
              onChange={(e) =>
                void runUpdate('auto-receipt', { autoSendWhatsAppReceipt: e.target.checked })
              }
              className="mt-0.5 accent-emerald-700"
            />
            <span className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              <strong className="block text-slate-900 dark:text-slate-100 font-medium">
                Recibo no WhatsApp
              </strong>
              Envia comprovante E2E ao cliente
            </span>
          </label>

          <label className="flex items-start gap-2.5 p-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40 rounded-md cursor-pointer hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
            <input
              type="checkbox"
              checked={config.strictAmountCheck}
              onChange={(e) =>
                void runUpdate('strict-amount', { strictAmountCheck: e.target.checked })
              }
              className="mt-0.5 accent-emerald-700"
            />
            <span className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              <strong className="block text-slate-900 dark:text-slate-100 font-medium">
                Validar valor exato
              </strong>
              Bloqueia PIX com valor abaixo da fatura
            </span>
          </label>
        </div>

        {/* Instant Confirmation Tester + Docs toggle */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-7 space-y-1.5">
              <label
                htmlFor="pix-sim-invoice"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Testar confirmação instantânea assinada (HMAC-SHA256 real)
              </label>
              <select
                id="pix-sim-invoice"
                value={effectiveSelectedId}
                onChange={(e) => setSelectedInvoiceId(e.target.value)}
                disabled={invoices.length === 0}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {invoices.length === 0 ? (
                  <option value="">Nenhuma fatura emitida</option>
                ) : (
                  invoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.id} · {inv.customerName} · {formatBRL(inv.amount)} ({inv.status})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="sm:col-span-5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busyAction === 'simulate' || !config.enabled || invoices.length === 0}
                onClick={() => void handleSimulate()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 whitespace-nowrap cursor-pointer disabled:opacity-50 app-press"
              >
                <Send className="w-3.5 h-3.5" />
                {busyAction === 'simulate' ? 'Enviando...' : 'Simular PIX confirmado'}
              </button>

              <button
                type="button"
                onClick={() => setShowPayloadDocs((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5" />
                Payload &amp; cURL
                {showPayloadDocs ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums lg:text-right">
            {summary.confirmedCount} confirmados · {formatBRL(summary.confirmedVolumeBRL)}
          </div>
        </div>

        {feedback && (
          <p
            role={feedback.kind === 'error' ? 'alert' : 'status'}
            className={`text-xs px-3.5 py-2.5 rounded-md border app-toast-enter ${
              feedback.kind === 'error'
                ? 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
                : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
            }`}
          >
            {feedback.text}
          </p>
        )}

        {showPayloadDocs && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 border border-slate-200 dark:border-slate-800 rounded-lg p-4 bg-slate-50 dark:bg-slate-950/70 app-panel-enter">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Exemplo JSON ({activeProvider?.shortLabel})
                </span>
                <button
                  type="button"
                  onClick={() => void copyText('json', samplePayloadJson)}
                  className="text-xs text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  {copiedField === 'json' ? 'Copiado' : 'Copiar JSON'}
                </button>
              </div>
              <pre className="text-[11px] leading-relaxed font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-3 overflow-x-auto text-slate-700 dark:text-slate-200">
                {samplePayloadJson}
              </pre>
            </div>

            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Teste via cURL
                </span>
                <button
                  type="button"
                  onClick={() => void copyText('curl', curlSnippet)}
                  className="text-xs text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  {copiedField === 'curl' ? 'Copiado' : 'Copiar cURL'}
                </button>
              </div>
              <pre className="text-[11px] leading-relaxed font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-3 overflow-x-auto text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-all">
                {curlSnippet}
              </pre>
            </div>
          </div>
        )}

        {/* Recent PIX Webhook Events Log */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Eventos recentes de confirmação PIX
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {logs.length} eventos · {summary.idempotentCount} idempotentes ·{' '}
                {summary.rejectedCount} bloqueados
              </span>
            </div>

            {logs.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportLogsCsv}
                  disabled={filteredLogs.length === 0}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  Exportar CSV
                </button>
                {onClearLogs && simulatedCount > 0 && (
                  <button
                    type="button"
                    disabled={busyAction === 'clear-logs'}
                    onClick={() => setPendingClearMode('simulated')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Limpar testes ({simulatedCount})
                  </button>
                )}
                {onClearLogs && (
                  <button
                    type="button"
                    disabled={busyAction === 'clear-logs'}
                    onClick={() => setPendingClearMode('all')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-red-700 dark:text-red-300 bg-red-50/70 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-md hover:bg-red-100 dark:hover:bg-red-900/50 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Limpar logs
                  </button>
                )}
              </div>
            )}
          </div>

          {pendingClearMode && (
            <div
              role="alertdialog"
              aria-label="Confirmar limpeza de logs PIX"
              className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-start gap-2 text-amber-900 dark:text-amber-100">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    {pendingClearMode === 'all'
                      ? `Limpar todos os ${logs.length} eventos de webhook PIX?`
                      : `Remover apenas os ${simulatedCount} eventos simulados de teste?`}
                  </p>
                  <p className="text-[11px] text-amber-800 dark:text-amber-200/90 mt-0.5">
                    Os IDs End-to-End já liquidados permanecem protegidos no servidor contra pagamentos duplicados.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setPendingClearMode(null)}
                  className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={busyAction === 'clear-logs'}
                  onClick={() => void handleConfirmClearLogs(pendingClearMode)}
                  className="px-3 py-1.5 rounded-md bg-red-600 hover:bg-red-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  Confirmar limpeza
                </button>
              </div>
            </div>
          )}

          {logs.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="relative flex-1 max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Buscar fatura, E2E ID ou pagador..."
                  aria-label="Buscar eventos de webhook PIX"
                  className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {logSearch.trim() && (
                  <button
                    type="button"
                    onClick={() => setLogSearch('')}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    Limpar
                  </button>
                )}
                <div
                  role="tablist"
                  aria-label="Filtrar eventos de webhook PIX"
                  className="inline-flex flex-wrap items-center gap-1 p-0.5 rounded-md bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700"
                >
                  {(
                    [
                      { id: 'todos', label: 'Todos' },
                      { id: 'confirmados', label: 'Confirmados' },
                      { id: 'idempotentes', label: 'Idempotentes' },
                      { id: 'alertas', label: 'Alertas' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={logFilter === tab.id}
                      onClick={() => setLogFilter(tab.id)}
                      className={`px-2 py-1 text-[11px] font-medium rounded cursor-pointer transition-colors ${
                        logFilter === tab.id
                          ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {logs.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center border border-dashed border-slate-200 dark:border-slate-700 rounded-md">
              Nenhuma notificação PIX recebida ainda. Configure a URL acima no seu banco/PSP ou
              clique em &quot;Simular PIX confirmado&quot; para validar a baixa instantânea.
            </p>
          ) : filteredLogs.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center border border-dashed border-slate-200 dark:border-slate-700 rounded-md">
              Nenhum evento encontrado para este filtro.
            </p>
          ) : (
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-md">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-3">Recebido em</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Fatura / E2E ID</th>
                    <th className="py-2.5 px-3 text-right">Valor</th>
                    <th className="py-2.5 px-3">Detalhes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {(showAllLogs ? filteredLogs : filteredLogs.slice(0, 12)).map((log) => {
                    const meta = LOG_STATUS_META[log.status];
                    return (
                      <tr
                        key={log.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {formatShortIsoTime(log.receivedAt)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className={`font-medium ${meta.colorClass}`}>{meta.label}</span>
                          {log.simulated && (
                            <span className="ml-1.5 text-[11px] text-slate-400 dark:text-slate-500">
                              · teste
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-200">
                          <div>{log.invoiceId ?? '—'}</div>
                          {log.endToEndId && (
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500">
                              <span className="truncate max-w-[180px]">{log.endToEndId}</span>
                              <button
                                type="button"
                                title="Copiar E2E ID"
                                aria-label={`Copiar E2E ID ${log.endToEndId}`}
                                onClick={() => void copyText(`e2e-${log.id}`, log.endToEndId!)}
                                className="hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer shrink-0"
                              >
                                {copiedField === `e2e-${log.id}` ? (
                                  <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {log.amountBRL !== undefined ? formatBRL(log.amountBRL) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                          <div>{log.message}</div>
                          {log.whatsappReceiptSent !== undefined && log.status === 'confirmed' && (
                            <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                              Recibo WhatsApp:{' '}
                              {log.whatsappReceiptSent
                                ? 'enviado via Baileys'
                                : 'registrado na conversa'}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {filteredLogs.length > 12 && (
            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => setShowAllLogs((v) => !v)}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                {showAllLogs
                  ? 'Mostrar apenas os 12 mais recentes'
                  : `Mostrar todos os ${filteredLogs.length} eventos`}
              </button>
            </div>
          )}
        </div>
      </div>

      {pendingSecretStepUp !== null && (
        <StepUpConfirmModal
          action="pix_webhook_config"
          title="Confirmar alteração do segredo PIX"
          description="Você está substituindo o token secreto de autenticação do webhook PIX. Deseja validar esta troca com um código único de 6 dígitos?"
          confirmLabel="Salvar segredo"
          onCancel={() => setPendingSecretStepUp(null)}
          onProceed={(proofToken) => commitCustomSecret(pendingSecretStepUp, proofToken)}
        />
      )}
    </section>
  );
}
