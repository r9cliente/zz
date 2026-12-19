import { Fragment, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Webhook,
  X,
  Zap,
} from 'lucide-react';
import {
  WEBHOOK_EVENT_MAP,
  WEBHOOK_PRESET_MAP,
  buildSamplePayloadForEvent,
  isValidWebhookEventName,
  normalizeWebhookEventName,
  type TenantWebhookPublic,
  type WebhookDeliveryRecord,
  type WebhookEventName,
  type WebhookEventSpec,
  type WebhookEventType,
  type WebhookHeaderEntry,
  type WebhookSystemPreset,
  type WebhookSystemPresetId,
} from '../../shared/webhooks';
import {
  MAX_BULK_WEBHOOK_RETRIES,
  downloadCsvFile,
  exportWebhookDeliveriesToCsv,
  exportWebhooksToCsv,
  filterTenantWebhooks,
  type BulkIntegrationAction,
} from '../../shared/integrationsHardening';
import type { TenantRecord } from '../../shared/tenants';
import { GuidedConfigModal, type GuidedModalStep } from './GuidedConfigModal';
import {
  WebhookDispatchModal,
  type CustomWebhookDispatchOutcome,
} from './WebhookDispatchModal';

interface TenantWebhooksViewProps {
  tenants: TenantRecord[];
  activeTenantId: string;
  eventSpecs: WebhookEventSpec[];
  presets: WebhookSystemPreset[];
  vaultPersistent: boolean;
  onAddWebhook: (
    tenantId: string,
    payload: {
      name: string;
      targetSystem: WebhookSystemPresetId;
      url: string;
      events: WebhookEventName[];
      secret?: string;
      headers?: WebhookHeaderEntry[];
    },
  ) => Promise<{ generatedSecretOnce?: string }>;
  onUpdateWebhook: (
    tenantId: string,
    webhookId: string,
    patch: Partial<{
      name: string;
      enabled: boolean;
      rotateSecret: boolean;
    }>,
  ) => Promise<{ rotatedSecretOnce?: string }>;
  onDeleteWebhook: (tenantId: string, webhookId: string) => Promise<void>;
  onTestWebhook: (
    tenantId: string,
    webhookId: string,
    event?: WebhookEventName,
  ) => Promise<WebhookDeliveryRecord>;
  onDispatchSingleWebhook: (
    tenantId: string,
    webhookId: string,
    payload: {
      event: string;
      data: Record<string, unknown>;
      headers?: WebhookHeaderEntry[];
    },
  ) => Promise<WebhookDeliveryRecord>;
  onDispatchBroadcastWebhook: (
    tenantId: string,
    payload: {
      event: string;
      data: Record<string, unknown>;
      headers?: WebhookHeaderEntry[];
      webhookIds?: string[];
      sendToAllEnabled?: boolean;
    },
  ) => Promise<CustomWebhookDispatchOutcome>;
  onRetryDelivery: (
    tenantId: string,
    webhookId: string,
    deliveryId: string,
  ) => Promise<WebhookDeliveryRecord>;
  onBulkWebhooks?: (
    tenantId: string,
    ids: string[],
    action: BulkIntegrationAction,
  ) => Promise<{ affectedCount: number; missingIds: string[] }>;
  onBulkRetryDeliveries?: (
    tenantId: string,
    deliveryIds: string[],
  ) => Promise<{
    retriedCount: number;
    deliveredCount: number;
    failedCount: number;
    skippedCount: number;
  }>;
}

const CREATE_WEBHOOK_STEPS: GuidedModalStep[] = [
  {
    id: 'preset',
    label: 'Modelo & Payload',
    description: 'Escolha o CRM, ERP ou orquestrador para pré-selecionar os eventos e conferir o JSON.',
  },
  {
    id: 'endpoint',
    label: 'URL & Eventos',
    description: 'Informe a URL HTTPS pública de destino e ajuste quais eventos serão disparados.',
  },
  {
    id: 'security',
    label: 'HMAC & Cabeçalhos',
    description: 'Configure o segredo HMAC-SHA256 e cabeçalhos HTTP extras (opcional) antes de salvar.',
  },
];

function formatTimeBR(iso?: string): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '—';
  return new Date(ms).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatJsonPreview(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export function TenantWebhooksView({
  tenants,
  activeTenantId,
  eventSpecs,
  presets,
  vaultPersistent,
  onAddWebhook,
  onUpdateWebhook,
  onDeleteWebhook,
  onTestWebhook,
  onDispatchSingleWebhook,
  onDispatchBroadcastWebhook,
  onRetryDelivery,
  onBulkWebhooks,
  onBulkRetryDeliveries,
}: TenantWebhooksViewProps) {
  const [targetTenantId, setTargetTenantId] = useState<string>(activeTenantId);
  const [activeListTab, setActiveListTab] = useState<'endpoints' | 'history'>('endpoints');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [modalStep, setModalStep] = useState(0);
  const [dispatchModalOpen, setDispatchModalOpen] = useState(false);
  const [dispatchTargetWebhookId, setDispatchTargetWebhookId] = useState<string | null>(null);

  const [targetSystem, setTargetSystem] = useState<WebhookSystemPresetId>('rd_station');
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [selectedEvents, setSelectedEvents] = useState<WebhookEventName[]>(
    WEBHOOK_PRESET_MAP.rd_station.defaultEvents,
  );
  const [customEventDraft, setCustomEventDraft] = useState('');
  const [secret, setSecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [headers, setHeaders] = useState<WebhookHeaderEntry[]>([]);

  const [previewEvent, setPreviewEvent] = useState<WebhookEventName>('lead.created');
  const [copiedPayload, setCopiedPayload] = useState(false);

  const [revealedSecret, setRevealedSecret] = useState<{ label: string; secret: string } | null>(
    null,
  );
  const [copiedRevealedSecret, setCopiedRevealedSecret] = useState(false);

  const [saving, setSaving] = useState(false);
  const [busyWebhookId, setBusyWebhookId] = useState<string | null>(null);
  const [testingWebhookId, setTestingWebhookId] = useState<string | null>(null);
  const [retryingDeliveryId, setRetryingDeliveryId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [deliveryFilter, setDeliveryFilter] = useState<'all' | 'delivered' | 'failed'>('all');
  const [deliverySearch, setDeliverySearch] = useState('');
  const [expandedDeliveryId, setExpandedDeliveryId] = useState<string | null>(null);

  const [webhookSearch, setWebhookSearch] = useState('');
  const [webhookStatusFilter, setWebhookStatusFilter] = useState<'todos' | 'ativos' | 'pausados'>('todos');
  const [selectedWebhookIds, setSelectedWebhookIds] = useState<string[]>([]);
  const [selectedRetryIds, setSelectedRetryIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<
    | { kind: 'single_delete'; webhook: TenantWebhookPublic }
    | { kind: 'single_rotate'; webhook: TenantWebhookPublic }
    | { kind: 'bulk_webhooks'; action: BulkIntegrationAction; ids: string[] }
    | { kind: 'bulk_retry'; deliveryIds: string[] }
    | null
  >(null);

  useEffect(() => {
    if (!tenants.some((t) => t.id === targetTenantId)) {
      setTargetTenantId(activeTenantId);
    }
  }, [tenants, activeTenantId, targetTenantId]);

  useEffect(() => {
    setSelectedWebhookIds([]);
    setSelectedRetryIds([]);
    setPendingConfirm(null);
  }, [targetTenantId]);

  const targetTenant = useMemo(
    () => tenants.find((t) => t.id === targetTenantId) ?? tenants[0] ?? null,
    [tenants, targetTenantId],
  );

  const webhooks: TenantWebhookPublic[] = useMemo(
    () => targetTenant?.webhooks ?? [],
    [targetTenant],
  );

  const filteredWebhooks = useMemo(
    () =>
      filterTenantWebhooks(webhooks, {
        search: webhookSearch,
        status: webhookStatusFilter,
      }),
    [webhooks, webhookSearch, webhookStatusFilter],
  );

  const filteredWebhookIdSet = useMemo(
    () => new Set(filteredWebhooks.map((w) => w.id)),
    [filteredWebhooks],
  );
  const visibleSelectedWebhookIds = useMemo(
    () => selectedWebhookIds.filter((id) => filteredWebhookIdSet.has(id)),
    [selectedWebhookIds, filteredWebhookIdSet],
  );
  const allVisibleWebhooksSelected =
    filteredWebhooks.length > 0 && visibleSelectedWebhookIds.length === filteredWebhooks.length;

  const deliveries: WebhookDeliveryRecord[] = useMemo(
    () => targetTenant?.webhookDeliveries ?? [],
    [targetTenant],
  );

  const filteredDeliveries = useMemo(() => {
    const query = deliverySearch.trim().toLowerCase();
    return deliveries.filter((d) => {
      if (deliveryFilter !== 'all' && d.status !== deliveryFilter) return false;
      if (!query) return true;
      return (
        d.event.toLowerCase().includes(query) ||
        d.webhookName.toLowerCase().includes(query) ||
        d.targetUrl.toLowerCase().includes(query) ||
        d.responsePreview.toLowerCase().includes(query)
      );
    });
  }, [deliveries, deliveryFilter, deliverySearch]);

  const selectedPreset = WEBHOOK_PRESET_MAP[targetSystem] ?? presets[0];

  const sampleJson = useMemo(() => {
    const sample = buildSamplePayloadForEvent(previewEvent, {
      id: targetTenant?.id ?? 'tenant-exemplo',
      slug: targetTenant?.slug ?? 'sua-empresa',
      companyName: targetTenant?.companyName ?? 'Sua Empresa',
      nicheId: targetTenant?.nicheId ?? 'ecommerce',
    });
    return JSON.stringify(sample, null, 2);
  }, [previewEvent, targetTenant]);

  const handleSelectPreset = (presetId: WebhookSystemPresetId) => {
    const preset = WEBHOOK_PRESET_MAP[presetId];
    setTargetSystem(presetId);
    setSelectedEvents(preset.defaultEvents);
    setPreviewEvent(preset.defaultEvents[0] ?? 'lead.created');
    setErrorMsg(null);
  };

  const openCreateModal = (presetId?: WebhookSystemPresetId, initialStep = 0) => {
    if (presetId) {
      handleSelectPreset(presetId);
    }
    setErrorMsg(null);
    setModalStep(initialStep);
    setCreateModalOpen(true);
  };

  const toggleEvent = (eventId: WebhookEventName) => {
    setSelectedEvents((prev) =>
      prev.includes(eventId) ? prev.filter((e) => e !== eventId) : [...prev, eventId],
    );
  };

  const handleAddCustomEventTag = () => {
    const normalized = normalizeWebhookEventName(customEventDraft);
    if (!normalized) return;
    if (!isValidWebhookEventName(normalized, { allowWildcard: true })) {
      setErrorMsg(
        'Nome de evento personalizado inválido. Use slug minúsculo (ex: pedido.aprovado) ou "*" para todos.',
      );
      return;
    }
    setErrorMsg(null);
    setSelectedEvents((prev) => (prev.includes(normalized) ? prev : [...prev, normalized]));
    setCustomEventDraft('');
  };

  const openDispatchModal = (webhookId?: string | null) => {
    setDispatchTargetWebhookId(webhookId ?? null);
    setDispatchModalOpen(true);
  };

  const addHeaderRow = () => {
    if (headers.length >= 5) return;
    setHeaders((prev) => [...prev, { key: '', value: '' }]);
  };

  const updateHeaderRow = (idx: number, field: 'key' | 'value', val: string) => {
    setHeaders((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row)),
    );
  };

  const removeHeaderRow = (idx: number) => {
    setHeaders((prev) => prev.filter((_, i) => i !== idx));
  };

  const submitWebhook = async () => {
    if (!targetTenant) return;
    setErrorMsg(null);
    setFeedback(null);

    if (!url.trim()) {
      setErrorMsg('Informe a URL HTTPS de destino do webhook.');
      setModalStep(1);
      return;
    }
    if (selectedEvents.length === 0) {
      setErrorMsg('Selecione ao menos um evento para disparar neste endpoint.');
      setModalStep(1);
      return;
    }

    const activeHeaders = headers.filter((h) => h.key.trim() || h.value.trim());

    setSaving(true);
    try {
      const resolvedName = name.trim() || `${selectedPreset.name} #${webhooks.length + 1}`;
      const res = await onAddWebhook(targetTenant.id, {
        name: resolvedName,
        targetSystem,
        url: url.trim(),
        events: selectedEvents,
        secret: secret.trim() || undefined,
        headers: activeHeaders,
      });

      setName('');
      setUrl('');
      setSecret('');
      setShowSecret(false);
      setHeaders([]);
      setFeedback(`Webhook "${resolvedName}" salvo para ${targetTenant.companyName}.`);
      setCreateModalOpen(false);
      setModalStep(0);
      setActiveListTab('endpoints');
      if (res.generatedSecretOnce) {
        setRevealedSecret({ label: resolvedName, secret: res.generatedSecretOnce });
        setCopiedRevealedSecret(false);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao cadastrar webhook.');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitWebhook();
  };

  const handleWebhookAction = async (
    webhookId: string,
    successText: string,
    fn: () => Promise<{ rotatedSecretOnce?: string } | void>,
    labelForSecret?: string,
  ) => {
    setBusyWebhookId(webhookId);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const result = await fn();
      setFeedback(successText);
      if (result && result.rotatedSecretOnce) {
        setRevealedSecret({
          label: labelForSecret || 'Webhook',
          secret: result.rotatedSecretOnce,
        });
        setCopiedRevealedSecret(false);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar webhook.');
    } finally {
      setBusyWebhookId(null);
    }
  };

  const handleTest = async (webhook: TenantWebhookPublic) => {
    if (!targetTenant) return;
    setTestingWebhookId(webhook.id);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const delivery = await onTestWebhook(
        targetTenant.id,
        webhook.id,
        webhook.events[0] ?? 'lead.created',
      );
      if (delivery.status === 'delivered') {
        setFeedback(
          `Teste enviado para "${webhook.name}": HTTP ${delivery.httpStatus} em ${delivery.latencyMs} ms.`,
        );
      } else {
        setErrorMsg(
          `Disparo de teste para "${webhook.name}" registrado com falha (${delivery.latencyMs} ms): ${delivery.responsePreview}`,
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao disparar teste do webhook.');
    } finally {
      setTestingWebhookId(null);
    }
  };

  const handleRetry = async (delivery: WebhookDeliveryRecord) => {
    if (!targetTenant) return;
    setRetryingDeliveryId(delivery.id);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const next = await onRetryDelivery(targetTenant.id, delivery.webhookId, delivery.id);
      if (next.status === 'delivered') {
        setFeedback(
          `Reenvio concluído para "${delivery.webhookName}": HTTP ${next.httpStatus} em ${next.latencyMs} ms.`,
        );
      } else {
        setErrorMsg(
          `Reenvio para "${delivery.webhookName}" falhou (${next.latencyMs} ms): ${next.responsePreview}`,
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível reenviar este evento.');
    } finally {
      setRetryingDeliveryId(null);
    }
  };

  const retryableFilteredIds = useMemo(
    () =>
      filteredDeliveries
        .filter((d) => d.status === 'failed' && webhooks.some((w) => w.id === d.webhookId))
        .map((d) => d.id),
    [filteredDeliveries, webhooks],
  );
  const visibleSelectedRetryIds = useMemo(
    () => selectedRetryIds.filter((id) => retryableFilteredIds.includes(id)),
    [selectedRetryIds, retryableFilteredIds],
  );

  const toggleSelectWebhook = (id: string) => {
    setSelectedWebhookIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleSelectAllWebhooks = () => {
    if (allVisibleWebhooksSelected) {
      setSelectedWebhookIds((prev) => prev.filter((id) => !filteredWebhookIdSet.has(id)));
    } else {
      setSelectedWebhookIds((prev) =>
        Array.from(new Set([...prev, ...filteredWebhooks.map((w) => w.id)])),
      );
    }
  };

  const toggleSelectRetry = (deliveryId: string) => {
    setSelectedRetryIds((prev) => {
      if (prev.includes(deliveryId)) return prev.filter((id) => id !== deliveryId);
      if (prev.length >= MAX_BULK_WEBHOOK_RETRIES) return prev;
      return [...prev, deliveryId];
    });
  };

  const selectUpToRetryCap = () => {
    if (visibleSelectedRetryIds.length > 0) {
      setSelectedRetryIds((prev) => prev.filter((id) => !retryableFilteredIds.includes(id)));
      return;
    }
    setSelectedRetryIds(retryableFilteredIds.slice(0, MAX_BULK_WEBHOOK_RETRIES));
  };

  const handleExportWebhooksCsv = () => {
    const csv = exportWebhooksToCsv(filteredWebhooks);
    downloadCsvFile(`webhooks-${targetTenant?.slug ?? 'tenant'}.csv`, csv);
    setFeedback(
      `Exportados ${filteredWebhooks.length} webhook(s) para CSV (segredos mascarados).`,
    );
  };

  const handleExportDeliveriesCsv = () => {
    const csv = exportWebhookDeliveriesToCsv(filteredDeliveries);
    downloadCsvFile(`historico-webhooks-${targetTenant?.slug ?? 'tenant'}.csv`, csv);
    setFeedback(`Exportadas ${filteredDeliveries.length} entrega(s) para CSV.`);
  };

  const executeConfirmedAction = async () => {
    if (!targetTenant || !pendingConfirm) return;
    setErrorMsg(null);
    setFeedback(null);

    if (pendingConfirm.kind === 'single_delete') {
      const wh = pendingConfirm.webhook;
      setPendingConfirm(null);
      await handleWebhookAction(wh.id, `Webhook "${wh.name}" removido.`, () =>
        onDeleteWebhook(targetTenant.id, wh.id),
      );
      setSelectedWebhookIds((prev) => prev.filter((id) => id !== wh.id));
      return;
    }

    if (pendingConfirm.kind === 'single_rotate') {
      const wh = pendingConfirm.webhook;
      setPendingConfirm(null);
      await handleWebhookAction(
        wh.id,
        `Novo segredo HMAC gerado para "${wh.name}".`,
        () => onUpdateWebhook(targetTenant.id, wh.id, { rotateSecret: true }),
        wh.name,
      );
      return;
    }

    if (pendingConfirm.kind === 'bulk_webhooks') {
      const { action, ids } = pendingConfirm;
      setPendingConfirm(null);
      if (!onBulkWebhooks) return;
      setBulkBusy(true);
      try {
        const res = await onBulkWebhooks(targetTenant.id, ids, action);
        const labelAction =
          action === 'delete' ? 'removido(s)' : action === 'enable' ? 'ativado(s)' : 'pausado(s)';
        setFeedback(`${res.affectedCount} webhook(s) ${labelAction} em lote.`);
        setSelectedWebhookIds([]);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Erro ao executar ação em lote.');
      } finally {
        setBulkBusy(false);
      }
      return;
    }

    const { deliveryIds } = pendingConfirm;
    setPendingConfirm(null);
    if (!onBulkRetryDeliveries) return;
    setBulkBusy(true);
    try {
      const res = await onBulkRetryDeliveries(targetTenant.id, deliveryIds);
      setFeedback(
        `Reenvio em lote concluído: ${res.deliveredCount} entregue(s), ${res.failedCount} falha(s)${
          res.skippedCount > 0 ? `, ${res.skippedCount} ignorada(s)` : ''
        }.`,
      );
      setSelectedRetryIds([]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao reenviar entregas em lote.');
    } finally {
      setBulkBusy(false);
    }
  };

  const activeWebhooksCount = webhooks.filter((w) => w.enabled).length;
  const deliveredCount = deliveries.filter((d) => d.status === 'delivered').length;
  const failedCount = deliveries.filter((d) => d.status === 'failed').length;

  return (
    <div className="space-y-5">
      {/* Compact Header & Primary Action */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-0.5 min-w-0">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Webhooks de Integração (CRM &amp; ERP)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Envie eventos JSON assinados com HMAC-SHA256 em tempo real para seu CRM, ERP ou n8n/Make.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {tenants.length > 1 && (
            <select
              id="webhook-tenant-select"
              aria-label="Tenant em configuração"
              value={targetTenant?.id ?? ''}
              onChange={(e) => {
                setTargetTenantId(e.target.value);
                setFeedback(null);
                setErrorMsg(null);
                setRevealedSecret(null);
                setExpandedDeliveryId(null);
              }}
              className="px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              {tenants.map((t) => {
                const count = t.webhooks?.length ?? 0;
                return (
                  <option key={t.id} value={t.id}>
                    {t.companyName} ({count})
                  </option>
                );
              })}
            </select>
          )}

          <button
            type="button"
            data-testid="open-dispatch-webhook-modal"
            onClick={() => openDispatchModal(null)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Zap className="w-3.5 h-3.5" />
            Disparar evento
          </button>

          <button
            type="button"
            data-testid="open-add-webhook-modal"
            onClick={() => openCreateModal(undefined, 0)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Novo webhook
          </button>
        </div>
      </section>

      {/* One-time signing secret banner */}
      {revealedSecret && (
        <section className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 text-xs min-w-0">
            <p className="font-semibold text-emerald-900">
              Segredo de assinatura gerado para &ldquo;{revealedSecret.label}&rdquo; (exibido apenas uma vez)
            </p>
            <p className="text-emerald-800">
              Valide o cabeçalho <span className="font-mono">X-ZapSaaS-Signature-256</span>:{' '}
              <span className="font-mono font-semibold break-all">{revealedSecret.secret}</span>
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(revealedSecret.secret);
                setCopiedRevealedSecret(true);
                setTimeout(() => setCopiedRevealedSecret(false), 1800);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-900 bg-white border border-emerald-300 rounded-md hover:bg-emerald-100/50 whitespace-nowrap cursor-pointer"
            >
              {copiedRevealedSecret ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedRevealedSecret ? 'Copiado' : 'Copiar segredo'}
            </button>
            <button
              type="button"
              aria-label="Fechar aviso de segredo gerado"
              onClick={() => setRevealedSecret(null)}
              className="p-1.5 text-emerald-700 hover:text-emerald-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {feedback && (
        <div
          role="status"
          className="px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg"
        >
          {feedback}
        </div>
      )}
      {errorMsg && !createModalOpen && (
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
              ? `Confirmar exclusão permanente do webhook "${pendingConfirm.webhook.name}"?`
              : pendingConfirm.kind === 'single_rotate'
                ? `Rotacionar o segredo HMAC de "${pendingConfirm.webhook.name}"? O segredo anterior deixará de validar entregas.`
                : pendingConfirm.kind === 'bulk_webhooks'
                  ? pendingConfirm.action === 'delete'
                    ? `Confirmar exclusão permanente de ${pendingConfirm.ids.length} webhook(s)?`
                    : `Confirmar ${pendingConfirm.action === 'enable' ? 'ativação' : 'pausa'} de ${pendingConfirm.ids.length} webhook(s)?`
                  : `Confirmar reenvio em lote de ${pendingConfirm.deliveryIds.length} entrega(s) com falha?`}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPendingConfirm(null)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void executeConfirmedAction()}
              className={`px-3 py-1.5 text-xs font-semibold text-white rounded-md cursor-pointer disabled:opacity-60 ${
                pendingConfirm.kind === 'single_delete' ||
                (pendingConfirm.kind === 'bulk_webhooks' && pendingConfirm.action === 'delete')
                  ? 'bg-red-700 hover:bg-red-800'
                  : 'bg-emerald-700 hover:bg-emerald-800'
              }`}
            >
              Confirmar
            </button>
          </div>
        </div>
      )}

      {/* Compact Main Container: Switch between Endpoints and Delivery History */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setActiveListTab('endpoints')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeListTab === 'endpoints'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Endpoints configurados ({webhooks.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveListTab('history')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeListTab === 'history'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Histórico de disparos ({deliveries.length})
            </button>
          </div>

          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {activeWebhooksCount} ativo{activeWebhooksCount === 1 ? '' : 's'} · {deliveredCount}{' '}
            entregue{deliveredCount === 1 ? '' : 's'} · {failedCount} falha
            {failedCount === 1 ? '' : 's'}
          </span>
        </div>

        {/* TAB A: Endpoints */}
        {activeListTab === 'endpoints' && (
          <>
            {webhooks.length > 0 && (
              <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  {onBulkWebhooks && (
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200 mr-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allVisibleWebhooksSelected}
                        onChange={toggleSelectAllWebhooks}
                        aria-label="Selecionar todos os webhooks visíveis"
                        className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-600"
                      />
                      Todos
                    </label>
                  )}
                  <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
                    {(
                      [
                        { id: 'todos', label: 'Todos' },
                        { id: 'ativos', label: 'Ativos' },
                        { id: 'pausados', label: 'Pausados' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setWebhookStatusFilter(tab.id)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          webhookStatusFilter === tab.id
                            ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 sm:flex-initial">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      aria-label="Buscar webhooks"
                      value={webhookSearch}
                      onChange={(e) => setWebhookSearch(e.target.value)}
                      placeholder="Buscar nome, URL ou evento..."
                      className="w-full sm:w-56 pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleExportWebhooksCsv}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV
                  </button>
                </div>
              </div>
            )}

            {onBulkWebhooks && visibleSelectedWebhookIds.length > 0 && (
              <div className="px-5 py-2.5 border-b border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-emerald-900 dark:text-emerald-200">
                  {visibleSelectedWebhookIds.length} webhook(s) selecionado(s)
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() =>
                      setPendingConfirm({
                        kind: 'bulk_webhooks',
                        action: 'enable',
                        ids: visibleSelectedWebhookIds,
                      })
                    }
                    className="px-2.5 py-1 font-medium text-emerald-800 dark:text-emerald-200 bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-md hover:bg-emerald-50 cursor-pointer"
                  >
                    Ativar
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() =>
                      setPendingConfirm({
                        kind: 'bulk_webhooks',
                        action: 'disable',
                        ids: visibleSelectedWebhookIds,
                      })
                    }
                    className="px-2.5 py-1 font-medium text-amber-800 dark:text-amber-200 bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 rounded-md hover:bg-amber-50 cursor-pointer"
                  >
                    Pausar
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() =>
                      setPendingConfirm({
                        kind: 'bulk_webhooks',
                        action: 'delete',
                        ids: visibleSelectedWebhookIds,
                      })
                    }
                    className="px-2.5 py-1 font-medium text-red-700 dark:text-red-300 bg-white dark:bg-slate-800 border border-red-300 dark:border-red-700 rounded-md hover:bg-red-50 cursor-pointer"
                  >
                    Excluir
                  </button>
                </div>
              </div>
            )}

            {webhooks.length === 0 ? (
              <div className="p-8 text-center space-y-4">
                <Webhook className="w-6 h-6 text-slate-400 mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Nenhum webhook configurado ainda
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    Selecione um modelo abaixo para abrir o assistente passo a passo e conectar seu CRM, ERP ou automação.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {presets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => openCreateModal(preset.id, 0)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:border-emerald-700 hover:text-emerald-800 dark:hover:text-emerald-300 rounded-lg transition-colors cursor-pointer"
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>
              </div>
            ) : filteredWebhooks.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Nenhum webhook encontrado para os filtros aplicados.
              </div>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredWebhooks.map((wh) => {
                  const preset = WEBHOOK_PRESET_MAP[wh.targetSystem];
                  const isBusy = busyWebhookId === wh.id;
                  const isTesting = testingWebhookId === wh.id;
                  const checked = selectedWebhookIds.includes(wh.id);

                  return (
                    <li
                      key={wh.id}
                      className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        {onBulkWebhooks && (
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelectWebhook(wh.id)}
                            aria-label={`Selecionar webhook ${wh.name}`}
                            className="mt-1 w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-600 shrink-0"
                          />
                        )}
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2 text-sm">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {wh.name}
                            </span>
                            <span
                              className={`text-xs font-medium ${
                                wh.enabled
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              · {wh.enabled ? 'Ativo' : 'Pausado'}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              · {preset?.name ?? wh.targetSystem}
                            </span>
                          </div>

                          <p className="text-xs font-mono text-slate-700 dark:text-slate-300 break-all">
                            {wh.url}
                          </p>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-mono">{wh.maskedSecret}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {wh.successCount} ok · {wh.failureCount} falhas
                            </span>
                            {wh.headers.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {wh.headers.length} cabeçalho{wh.headers.length === 1 ? '' : 's'}
                                </span>
                              </>
                            )}
                            {wh.lastDeliveryAt && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">
                                  Último: {formatTimeBR(wh.lastDeliveryAt)}
                                  {wh.lastStatusCode ? ` (HTTP ${wh.lastStatusCode})` : ''}
                                </span>
                              </>
                            )}
                          </div>

                          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                            Eventos: {wh.events.join(' · ')}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isTesting || isBusy}
                          aria-label={`Disparar evento personalizado para ${wh.name}`}
                          onClick={() => openDispatchModal(wh.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md whitespace-nowrap cursor-pointer"
                        >
                          <Zap className="w-3.5 h-3.5" />
                          Disparar
                        </button>

                        <button
                          type="button"
                          disabled={isTesting || isBusy}
                          aria-label={`Testar envio para ${wh.name}`}
                          onClick={() => void handleTest(wh)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-md whitespace-nowrap cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {isTesting ? 'Enviando...' : 'Testar envio'}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          aria-label={
                            wh.enabled ? `Pausar webhook ${wh.name}` : `Ativar webhook ${wh.name}`
                          }
                          onClick={() =>
                            targetTenant &&
                            void handleWebhookAction(
                              wh.id,
                              wh.enabled ? `"${wh.name}" pausado.` : `"${wh.name}" reativado.`,
                              () => onUpdateWebhook(targetTenant.id, wh.id, { enabled: !wh.enabled }),
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md whitespace-nowrap cursor-pointer"
                        >
                          {wh.enabled ? (
                            <Pause className="w-3.5 h-3.5" />
                          ) : (
                            <Play className="w-3.5 h-3.5" />
                          )}
                          {wh.enabled ? 'Pausar' : 'Ativar'}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          aria-label={`Rotacionar segredo de ${wh.name}`}
                          onClick={() => setPendingConfirm({ kind: 'single_rotate', webhook: wh })}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md whitespace-nowrap cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          Rotacionar
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          aria-label={`Remover webhook ${wh.name}`}
                          onClick={() => setPendingConfirm({ kind: 'single_delete', webhook: wh })}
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
          </>
        )}

        {/* TAB B: Delivery History */}
        {activeListTab === 'history' && (
          <div>
            <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
                  {(
                    [
                      { id: 'all', label: 'Todos' },
                      { id: 'delivered', label: 'Entregues' },
                      { id: 'failed', label: 'Falhas' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDeliveryFilter(tab.id)}
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        deliveryFilter === tab.id
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                {onBulkRetryDeliveries && retryableFilteredIds.length > 0 && (
                  <button
                    type="button"
                    onClick={selectUpToRetryCap}
                    className="px-2.5 py-1 text-xs font-medium text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-md hover:bg-amber-100 cursor-pointer whitespace-nowrap"
                  >
                    {visibleSelectedRetryIds.length > 0
                      ? 'Limpar seleção'
                      : `Selecionar falhas (até ${MAX_BULK_WEBHOOK_RETRIES})`}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:flex-initial">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    aria-label="Filtrar histórico de disparos"
                    value={deliverySearch}
                    onChange={(e) => setDeliverySearch(e.target.value)}
                    placeholder="Buscar evento ou URL..."
                    className="w-full sm:w-56 pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                {filteredDeliveries.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportDeliveriesCsv}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV
                  </button>
                )}
              </div>
            </div>

            {onBulkRetryDeliveries && visibleSelectedRetryIds.length > 0 && (
              <div className="px-5 py-2.5 border-b border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-amber-900 dark:text-amber-200">
                  {visibleSelectedRetryIds.length} entrega(s) com falha selecionada(s) (máx.{' '}
                  {MAX_BULK_WEBHOOK_RETRIES} por lote)
                </span>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() =>
                    setPendingConfirm({ kind: 'bulk_retry', deliveryIds: visibleSelectedRetryIds })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1 font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reenviar selecionadas
                </button>
              </div>
            )}

            {filteredDeliveries.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {deliveries.length === 0
                  ? 'Nenhum evento disparado ainda. Clique em "Testar envio" em um endpoint para registrar o primeiro disparo.'
                  : 'Nenhum disparo encontrado para os filtros aplicados.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      <th className="py-2.5 px-4">Evento</th>
                      <th className="py-2.5 px-4">Destino</th>
                      <th className="py-2.5 px-4">Resultado</th>
                      <th className="py-2.5 px-4 text-right">Latência</th>
                      <th className="py-2.5 px-4 text-right">Horário</th>
                      <th className="py-2.5 px-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                    {filteredDeliveries.map((d) => {
                      const isExpanded = expandedDeliveryId === d.id;
                      const isRetrying = retryingDeliveryId === d.id;
                      const webhookExists = webhooks.some((w) => w.id === d.webhookId);
                      const canBulkRetry = Boolean(onBulkRetryDeliveries) && d.status === 'failed' && webhookExists;
                      const retryChecked = selectedRetryIds.includes(d.id);
                      const retryLimitReached =
                        !retryChecked && selectedRetryIds.length >= MAX_BULK_WEBHOOK_RETRIES;
                      return (
                        <Fragment key={d.id}>
                          <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                            <td className="py-3 px-4">
                              <div className="flex items-start gap-2">
                                {canBulkRetry && (
                                  <input
                                    type="checkbox"
                                    checked={retryChecked}
                                    disabled={retryLimitReached}
                                    onChange={() => toggleSelectRetry(d.id)}
                                    aria-label={`Selecionar entrega ${d.id} para reenvio`}
                                    className="mt-0.5 w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-600 shrink-0 disabled:opacity-40"
                                  />
                                )}
                                <div className="min-w-0">
                                  <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                                    {d.event}
                                  </span>
                                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                                {WEBHOOK_EVENT_MAP[d.event as WebhookEventType]?.label ??
                                  'Evento personalizado'}{' '}
                                ·{' '}
                                {d.triggeredBy === 'test'
                                  ? 'Teste'
                                  : d.triggeredBy === 'retry'
                                    ? 'Reenvio'
                                    : d.triggeredBy === 'manual'
                                      ? 'Manual'
                                      : 'Automático'}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 max-w-[240px]">
                              <span className="font-medium text-slate-800 dark:text-slate-200 block truncate">
                                {d.webhookName}
                              </span>
                              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 block truncate">
                                {d.targetUrl}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`font-semibold ${
                                  d.status === 'delivered' ? 'text-emerald-700' : 'text-red-700'
                                }`}
                              >
                                {d.status === 'delivered'
                                  ? `Entregue (HTTP ${d.httpStatus ?? 200})`
                                  : d.httpStatus
                                    ? `Falha (HTTP ${d.httpStatus})`
                                    : 'Falha de entrega'}
                              </span>
                              <span className="block text-[11px] text-slate-500 max-w-[260px] truncate">
                                {d.responsePreview}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                              {d.latencyMs} ms
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {formatTimeBR(d.occurredAt)}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  aria-expanded={isExpanded}
                                  onClick={() =>
                                    setExpandedDeliveryId(isExpanded ? null : d.id)
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded cursor-pointer"
                                >
                                  {isExpanded ? (
                                    <ChevronUp className="w-3 h-3" />
                                  ) : (
                                    <ChevronDown className="w-3 h-3" />
                                  )}
                                  Detalhes
                                </button>
                                {webhookExists && (
                                  <button
                                    type="button"
                                    disabled={isRetrying}
                                    aria-label={`Reenviar disparo ${d.id}`}
                                    onClick={() => void handleRetry(d)}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded cursor-pointer"
                                  >
                                    <RefreshCw className="w-3 h-3" />
                                    {isRetrying ? 'Reenviando...' : 'Reenviar'}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-slate-50/90 dark:bg-slate-800/50">
                              <td colSpan={6} className="p-4 space-y-3">
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                  <div className="space-y-1">
                                    <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                                      Payload enviado (JSON)
                                    </p>
                                    <pre className="p-3 bg-slate-900 text-slate-100 rounded-md text-[11px] font-mono overflow-x-auto max-h-56 leading-relaxed">
                                      {formatJsonPreview(d.payloadPreview)}
                                    </pre>
                                  </div>
                                  <div className="space-y-1">
                                    <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                                      Resposta do servidor externo
                                    </p>
                                    <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-xs font-mono text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words">
                                      {d.responsePreview || 'Sem corpo de resposta.'}
                                    </div>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Guided 3-Step Modal: New Webhook */}
      <GuidedConfigModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title={`Novo webhook — ${targetTenant?.companyName ?? 'Tenant'}`}
        subtitle="Configure o destino, eventos assinados e segurança HMAC passo a passo."
        steps={CREATE_WEBHOOK_STEPS}
        currentStep={modalStep}
        onStepChange={setModalStep}
        size="lg"
        footerStatus={
          <span className="text-xs text-slate-500">
            {selectedPreset.name} ·{' '}
            <span className="font-mono tabular-nums">{selectedEvents.length} evento(s)</span>
          </span>
        }
        primaryAction={
          <button
            type="button"
            disabled={saving}
            onClick={() => void submitWebhook()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            {saving ? 'Salvando...' : 'Salvar webhook'}
          </button>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {errorMsg && (
            <p
              role="alert"
              className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2"
            >
              {errorMsg}
            </p>
          )}

          {modalStep === 0 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {presets.map((preset) => {
                  const selected = preset.id === targetSystem;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => handleSelectPreset(preset.id)}
                      className={`text-left px-3.5 py-3 rounded-lg border transition-colors cursor-pointer ${
                        selected
                          ? 'border-emerald-700 ring-1 ring-emerald-700 bg-emerald-50/30'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">{preset.name}</span>
                        <span className="text-[11px] text-slate-500 whitespace-nowrap">
                          {preset.category} · {preset.defaultEvents.length} eventos
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">{preset.hint}</p>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="webhook-preview-event"
                    className="text-xs font-medium text-slate-700"
                  >
                    Prévia do payload JSON enviado
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(sampleJson);
                      setCopiedPayload(true);
                      setTimeout(() => setCopiedPayload(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:underline cursor-pointer"
                  >
                    {copiedPayload ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedPayload ? 'JSON copiado' : 'Copiar JSON'}
                  </button>
                </div>
                <select
                  id="webhook-preview-event"
                  value={previewEvent}
                  onChange={(e) => setPreviewEvent(e.target.value as WebhookEventType)}
                  className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900"
                >
                  {eventSpecs.map((evt) => (
                    <option key={evt.id} value={evt.id}>
                      {evt.id} — {evt.label}
                    </option>
                  ))}
                </select>
                <pre className="p-3 bg-slate-900 text-slate-100 rounded-lg text-[11px] font-mono overflow-x-auto leading-relaxed max-h-48">
                  {sampleJson}
                </pre>
              </div>
            </div>
          )}

          {modalStep === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label htmlFor="webhook-name" className="block text-xs font-medium text-slate-700">
                    Nome da integração
                  </label>
                  <input
                    id="webhook-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={`Ex: ${selectedPreset.name} Produção`}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="webhook-url" className="block text-xs font-medium text-slate-700">
                    URL do endpoint de destino (HTTPS)
                  </label>
                  <input
                    id="webhook-url"
                    type="url"
                    required
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder={selectedPreset.urlPlaceholder}
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700">
                    Eventos assinados ({selectedEvents.length}/{eventSpecs.length})
                  </span>
                  <div className="flex items-center gap-3 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setSelectedEvents(eventSpecs.map((e) => e.id))}
                      className="text-emerald-700 hover:underline cursor-pointer"
                    >
                      Selecionar todos
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedEvents([])}
                      className="text-slate-500 hover:text-slate-800 hover:underline cursor-pointer"
                    >
                      Limpar
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {eventSpecs.map((evt) => {
                    const checked = selectedEvents.includes(evt.id);
                    return (
                      <label
                        key={evt.id}
                        className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'bg-emerald-50/30 border-emerald-600/60'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleEvent(evt.id)}
                          className="mt-0.5 w-3.5 h-3.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                        />
                        <span className="min-w-0 space-y-0.5">
                          <span className="block font-medium text-slate-900 leading-tight">
                            {evt.label}
                          </span>
                          <span className="block text-[11px] font-mono text-slate-500 truncate">
                            {evt.id} · {evt.category}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>

                {/* Custom events subscription */}
                <div className="pt-2 border-t border-slate-200 space-y-2">
                  <label
                    htmlFor="webhook-custom-event-input"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Eventos personalizados ou curinga (<span className="font-mono">*</span> para receber todos)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="webhook-custom-event-input"
                      type="text"
                      value={customEventDraft}
                      onChange={(e) => setCustomEventDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomEventTag();
                        }
                      }}
                      placeholder="Ex: pedido.aprovado ou *"
                      className="flex-1 px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomEventTag}
                      className="px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      Adicionar evento
                    </button>
                  </div>

                  {selectedEvents.some((evt) => !eventSpecs.some((s) => s.id === evt)) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {selectedEvents
                        .filter((evt) => !eventSpecs.some((s) => s.id === evt))
                        .map((customEvt) => (
                          <span
                            key={customEvt}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-md"
                          >
                            {customEvt}
                            <button
                              type="button"
                              aria-label={`Remover evento ${customEvt}`}
                              onClick={() => toggleEvent(customEvt)}
                              className="text-emerald-700 hover:text-red-700 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {modalStep === 2 && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="webhook-secret" className="block text-xs font-medium text-slate-700">
                  Segredo HMAC-SHA256 (opcional)
                </label>
                <div className="relative">
                  <input
                    id="webhook-secret"
                    type={showSecret ? 'text' : 'password'}
                    autoComplete="off"
                    value={secret}
                    onChange={(e) => setSecret(e.target.value)}
                    placeholder="Deixe vazio para gerar automaticamente"
                    className="w-full pl-3 pr-9 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <button
                    type="button"
                    aria-label={showSecret ? 'Ocultar segredo' : 'Mostrar segredo'}
                    onClick={() => setShowSecret((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700">
                    Cabeçalhos HTTP adicionais (opcional, até 5)
                  </span>
                  <button
                    type="button"
                    disabled={headers.length >= 5}
                    onClick={addHeaderRow}
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Adicionar cabeçalho
                  </button>
                </div>

                {headers.length > 0 && (
                  <div className="space-y-2">
                    {headers.map((row, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          aria-label={`Nome do cabeçalho ${idx + 1}`}
                          value={row.key}
                          onChange={(e) => updateHeaderRow(idx, 'key', e.target.value)}
                          placeholder="Ex: X-ERP-Token"
                          className="w-2/5 px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-900"
                        />
                        <input
                          type="text"
                          aria-label={`Valor do cabeçalho ${idx + 1}`}
                          value={row.value}
                          onChange={(e) => updateHeaderRow(idx, 'value', e.target.value)}
                          placeholder="Valor do token ou chave"
                          className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-900"
                        />
                        <button
                          type="button"
                          aria-label={`Remover cabeçalho ${idx + 1}`}
                          onClick={() => removeHeaderRow(idx)}
                          className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <p className="text-[11px] text-slate-500 flex items-start gap-1.5 pt-2 border-t border-slate-200">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                <span>
                  Envios exigem HTTPS público com assinatura HMAC-SHA256 protegida no servidor e
                  bloqueio automático de endereços locais ou redirecionamentos.
                  {!vaultPersistent && ' Cofre temporário ativo nesta instância.'}
                </span>
              </p>
            </div>
          )}
        </form>
      </GuidedConfigModal>

      {/* Custom Event Dispatch Modal */}
      <WebhookDispatchModal
        open={dispatchModalOpen}
        onClose={() => setDispatchModalOpen(false)}
        tenant={targetTenant}
        webhooks={webhooks}
        eventSpecs={eventSpecs}
        initialWebhookId={dispatchTargetWebhookId}
        onDispatchSingle={onDispatchSingleWebhook}
        onDispatchBroadcast={onDispatchBroadcastWebhook}
        onViewHistory={() => setActiveListTab('history')}
      />
    </div>
  );
}
