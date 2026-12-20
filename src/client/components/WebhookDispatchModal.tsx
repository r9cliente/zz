import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  Code2,
  Copy,
  Plus,
  Send,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import {
  CUSTOM_WEBHOOK_EVENT_TEMPLATES,
  buildSamplePayloadForEvent,
  isValidWebhookEventName,
  normalizeWebhookEventName,
  type TenantWebhookPublic,
  type WebhookDeliveryRecord,
  type WebhookEventSpec,
  type WebhookHeaderEntry,
} from '../../shared/webhooks';
import type { TenantRecord } from '../../shared/tenants';
import { safeCopyToClipboard } from '../utils/clipboard';

export interface CustomWebhookDispatchOutcome {
  event: string;
  deliveries: WebhookDeliveryRecord[];
  matchedCount: number;
  deliveredCount: number;
  failedCount: number;
}

interface WebhookDispatchModalProps {
  open: boolean;
  onClose: () => void;
  tenant: TenantRecord | null;
  webhooks: TenantWebhookPublic[];
  eventSpecs: WebhookEventSpec[];
  initialWebhookId?: string | null;
  onDispatchSingle: (
    tenantId: string,
    webhookId: string,
    payload: {
      event: string;
      data: Record<string, unknown>;
      headers?: WebhookHeaderEntry[];
    },
  ) => Promise<WebhookDeliveryRecord>;
  onDispatchBroadcast: (
    tenantId: string,
    payload: {
      event: string;
      data: Record<string, unknown>;
      headers?: WebhookHeaderEntry[];
      webhookIds?: string[];
      sendToAllEnabled?: boolean;
    },
  ) => Promise<CustomWebhookDispatchOutcome>;
  onViewHistory: () => void;
}

type DispatchTargetMode = 'single' | 'matching' | 'all_enabled';

export function WebhookDispatchModal({
  open,
  onClose,
  tenant,
  webhooks,
  eventSpecs,
  initialWebhookId,
  onDispatchSingle,
  onDispatchBroadcast,
  onViewHistory,
}: WebhookDispatchModalProps) {
  const [targetMode, setTargetMode] = useState<DispatchTargetMode>('single');
  const [selectedWebhookId, setSelectedWebhookId] = useState<string>('');
  const [eventMode, setEventMode] = useState<'custom' | 'standard'>('custom');
  const [standardEvent, setStandardEvent] = useState<string>('lead.created');
  const [customEvent, setCustomEvent] = useState<string>('pedido.aprovado');
  const [payloadText, setPayloadText] = useState<string>('');
  const [extraHeaders, setExtraHeaders] = useState<WebhookHeaderEntry[]>([]);
  const [showHeaders, setShowHeaders] = useState(false);

  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<CustomWebhookDispatchOutcome | null>(null);
  const [copiedEndpoint, setCopiedEndpoint] = useState(false);
  const resultRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (result && resultRef.current) {
      resultRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [result]);

  const effectiveEvent = useMemo(
    () =>
      normalizeWebhookEventName(eventMode === 'custom' ? customEvent : standardEvent),
    [eventMode, customEvent, standardEvent],
  );

  const buildDefaultPayloadText = (eventName: string): string => {
    const sample = buildSamplePayloadForEvent(eventName, {
      id: tenant?.id ?? 'tenant-exemplo',
      slug: tenant?.slug ?? 'sua-empresa',
      companyName: tenant?.companyName ?? 'Sua Empresa',
      nicheId: tenant?.nicheId ?? 'ecommerce',
    });
    return JSON.stringify(sample.data, null, 2);
  };

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setResult(null);

    if (initialWebhookId && webhooks.some((w) => w.id === initialWebhookId)) {
      setTargetMode('single');
      setSelectedWebhookId(initialWebhookId);
      const chosen = webhooks.find((w) => w.id === initialWebhookId);
      const firstCustom = chosen?.events.find(
        (e) => e !== '*' && !eventSpecs.some((s) => s.id === e),
      );
      if (firstCustom) {
        setEventMode('custom');
        setCustomEvent(firstCustom);
        setPayloadText(buildDefaultPayloadText(firstCustom));
      } else {
        const firstStd = chosen?.events.find((e) => e !== '*') ?? 'pedido.aprovado';
        if (eventSpecs.some((s) => s.id === firstStd)) {
          setEventMode('standard');
          setStandardEvent(firstStd);
        } else {
          setEventMode('custom');
          setCustomEvent(firstStd);
        }
        setPayloadText(buildDefaultPayloadText(firstStd));
      }
    } else {
      const defaultWh = webhooks.find((w) => w.enabled) ?? webhooks[0];
      if (defaultWh) {
        setTargetMode('single');
        setSelectedWebhookId(defaultWh.id);
      } else {
        setTargetMode('matching');
        setSelectedWebhookId('');
      }
      setEventMode('custom');
      setCustomEvent('pedido.aprovado');
      setPayloadText(buildDefaultPayloadText('pedido.aprovado'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialWebhookId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const jsonValidation = useMemo(() => {
    const trimmed = payloadText.trim();
    if (!trimmed) return { valid: true as const, parsed: {} as Record<string, unknown> };
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return {
          valid: false as const,
          error: 'O payload precisa ser um objeto JSON (entre chaves { ... }).',
        };
      }
      return { valid: true as const, parsed: parsed as Record<string, unknown> };
    } catch {
      return { valid: false as const, error: 'Sintaxe JSON inválida.' };
    }
  }, [payloadText]);

  if (!open || !tenant) return null;

  const activeEndpointPath =
    targetMode === 'single' && selectedWebhookId
      ? `/api/tenants/${tenant.id}/webhooks/${selectedWebhookId}/dispatch`
      : `/api/tenants/${tenant.id}/webhooks/dispatch`;

  const applyTemplate = (eventName: string, data?: Record<string, unknown>) => {
    setEventMode('custom');
    setCustomEvent(eventName);
    setPayloadText(
      data ? JSON.stringify(data, null, 2) : buildDefaultPayloadText(eventName),
    );
    setErrorMsg(null);
  };

  const handleFormatJson = () => {
    if (jsonValidation.valid) {
      setPayloadText(JSON.stringify(jsonValidation.parsed, null, 2));
      setErrorMsg(null);
    } else {
      setErrorMsg(jsonValidation.error);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setResult(null);

    if (webhooks.length === 0) {
      setErrorMsg('Cadastre ao menos um endpoint de webhook antes de disparar eventos.');
      return;
    }

    if (!isValidWebhookEventName(effectiveEvent, { allowWildcard: false })) {
      setErrorMsg(
        'Informe um nome de evento válido (ex: pedido.aprovado, cliente.vip_identificado ou lead.created).',
      );
      return;
    }

    if (!jsonValidation.valid) {
      setErrorMsg(jsonValidation.error);
      return;
    }

    const activeHeaders = extraHeaders.filter((h) => h.key.trim() || h.value.trim());

    setSending(true);
    try {
      if (targetMode === 'single') {
        const targetId = selectedWebhookId || webhooks[0]?.id;
        if (!targetId) {
          setErrorMsg('Selecione o endpoint de destino.');
          return;
        }
        const delivery = await onDispatchSingle(tenant.id, targetId, {
          event: effectiveEvent,
          data: jsonValidation.parsed,
          headers: activeHeaders,
        });
        setResult({
          event: effectiveEvent,
          deliveries: [delivery],
          matchedCount: 1,
          deliveredCount: delivery.status === 'delivered' ? 1 : 0,
          failedCount: delivery.status === 'delivered' ? 0 : 1,
        });
      } else {
        const outcome = await onDispatchBroadcast(tenant.id, {
          event: effectiveEvent,
          data: jsonValidation.parsed,
          headers: activeHeaders,
          sendToAllEnabled: targetMode === 'all_enabled',
        });
        setResult(outcome);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Falha ao disparar evento de webhook.',
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-3 sm:p-5 app-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dispatch-webhook-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden app-modal-enter">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 bg-slate-50/70 dark:bg-slate-950">
          <div className="space-y-0.5 min-w-0">
            <h3
              id="dispatch-webhook-modal-title"
              className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2"
            >
              <Zap className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              Disparar Evento Personalizado — {tenant.companyName}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Envie um evento padrão ou customizado com payload JSON editável e assinatura HMAC-SHA256.
            </p>
          </div>
          <button
            type="button"
            aria-label="Fechar modal de disparo de webhook"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body + Pinned Footer */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {/* Endpoint API reference strip */}
            <div className="flex items-center justify-between gap-3 px-3 py-2 bg-slate-900 dark:bg-slate-950 border border-transparent dark:border-slate-800 text-slate-100 rounded-lg text-[11px] font-mono">
              <span className="min-w-0 flex-1 truncate" title={activeEndpointPath}>
                <span className="text-emerald-400 font-semibold">POST</span> {activeEndpointPath}
              </span>
              <button
                type="button"
                onClick={async () => {
                  const ok = await safeCopyToClipboard(activeEndpointPath);
                  if (ok) {
                    setCopiedEndpoint(true);
                    setTimeout(() => setCopiedEndpoint(false), 1600);
                  } else {
                    setErrorMsg('Não foi possível copiar a rota automaticamente.');
                  }
                }}
                className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 shrink-0 whitespace-nowrap cursor-pointer"
              >
                {copiedEndpoint ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedEndpoint ? 'Copiado' : 'Copiar rota'}
              </button>
            </div>

          {errorMsg && (
            <div
              role="alert"
              className="px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 rounded-lg app-toast-enter"
            >
              {errorMsg}
            </div>
          )}

          {/* Destination selection */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Destino do disparo</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  {
                    id: 'single',
                    label: 'Endpoint específico',
                    hint: 'Envia direto para 1 webhook',
                  },
                  {
                    id: 'matching',
                    label: 'Assinantes do evento',
                    hint: 'Ativos que escutam o evento ou *',
                  },
                  {
                    id: 'all_enabled',
                    label: 'Todos os ativos',
                    hint: `Broadcast (${webhooks.filter((w) => w.enabled).length} ativo(s))`,
                  },
                ] as const
              ).map((opt) => {
                const selected = targetMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setTargetMode(opt.id)}
                    className={`text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                      selected
                        ? 'border-emerald-700 dark:border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/50 ring-1 ring-emerald-700 dark:ring-emerald-500'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <span className="block text-xs font-semibold text-slate-900 dark:text-white">{opt.label}</span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">{opt.hint}</span>
                  </button>
                );
              })}
            </div>

            {targetMode === 'single' && (
              <div className="pt-1">
                <label
                  htmlFor="dispatch-target-webhook"
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Endpoint de destino
                </label>
                {webhooks.length === 0 ? (
                  <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
                    Nenhum webhook cadastrado ainda para este tenant.
                  </p>
                ) : (
                  <select
                    id="dispatch-target-webhook"
                    value={selectedWebhookId}
                    onChange={(e) => setSelectedWebhookId(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    {webhooks.map((wh) => (
                      <option key={wh.id} value={wh.id}>
                        {wh.name} — {wh.url} {wh.enabled ? '' : '(Pausado)'}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>

          {/* Event selection: Custom vs Standard */}
          <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Tipo de evento</span>
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setEventMode('custom');
                    setPayloadText(buildDefaultPayloadText(customEvent));
                  }}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                    eventMode === 'custom'
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Evento personalizado
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEventMode('standard');
                    setPayloadText(buildDefaultPayloadText(standardEvent));
                  }}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                    eventMode === 'standard'
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Evento padrão do CRM
                </button>
              </div>
            </div>

            {eventMode === 'custom' ? (
              <div className="space-y-2">
                <label
                  htmlFor="dispatch-custom-event-name"
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400"
                >
                  Nome do evento (slug minúsculo com ponto, hífen ou underscore)
                </label>
                <input
                  id="dispatch-custom-event-name"
                  type="text"
                  value={customEvent}
                  onChange={(e) => setCustomEvent(e.target.value)}
                  placeholder="Ex: pedido.aprovado, cliente.vip_identificado"
                  className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                    Modelos rápidos:
                  </span>
                  {CUSTOM_WEBHOOK_EVENT_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.event}
                      type="button"
                      onClick={() => applyTemplate(tpl.event, tpl.sampleData)}
                      className={`px-2 py-0.5 text-[11px] font-mono rounded border transition-colors cursor-pointer ${
                        normalizeWebhookEventName(customEvent) === tpl.event
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-600 dark:border-emerald-500 text-emerald-800 dark:text-emerald-300'
                          : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      {tpl.event}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <label
                  htmlFor="dispatch-standard-event"
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Selecione o evento padrão
                </label>
                <select
                  id="dispatch-standard-event"
                  value={standardEvent}
                  onChange={(e) => {
                    setStandardEvent(e.target.value);
                    setPayloadText(buildDefaultPayloadText(e.target.value));
                  }}
                  className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {eventSpecs.map((evt) => (
                    <option key={evt.id} value={evt.id}>
                      {evt.id} — {evt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Customizable JSON payload */}
          <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="dispatch-payload-json"
                className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
              >
                <Code2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                Payload JSON (campo <span className="font-mono">data</span>)
              </label>
              <div className="flex items-center gap-3 text-[11px]">
                <span
                  className={`font-medium ${
                    jsonValidation.valid ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {jsonValidation.valid ? 'JSON válido' : 'JSON inválido'}
                </span>
                <button
                  type="button"
                  onClick={handleFormatJson}
                  className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:underline cursor-pointer"
                >
                  Formatar
                </button>
                <button
                  type="button"
                  onClick={() => setPayloadText(buildDefaultPayloadText(effectiveEvent))}
                  className="text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Restaurar exemplo
                </button>
              </div>
            </div>

            <textarea
              id="dispatch-payload-json"
              rows={7}
              spellCheck={false}
              value={payloadText}
              onChange={(e) => setPayloadText(e.target.value)}
              className="w-full p-3 text-xs font-mono bg-slate-900 dark:bg-slate-950 text-slate-100 border border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 leading-relaxed"
            />
          </div>

          {/* Optional extra headers for this dispatch */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowHeaders((v) => !v)}
                className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                {showHeaders ? 'Ocultar cabeçalhos extras' : '+ Cabeçalhos HTTP extras neste disparo (opcional)'}
              </button>
              {showHeaders && (
                <button
                  type="button"
                  disabled={extraHeaders.length >= 5}
                  onClick={() => setExtraHeaders((prev) => [...prev, { key: '', value: '' }])}
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar
                </button>
              )}
            </div>

            {showHeaders && (
              <div className="space-y-2 app-panel-enter">
                {extraHeaders.length === 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Os cabeçalhos configurados no endpoint continuam sendo enviados automaticamente.
                  </p>
                ) : (
                  extraHeaders.map((row, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        aria-label={`Cabeçalho extra ${idx + 1} nome`}
                        value={row.key}
                        onChange={(e) =>
                          setExtraHeaders((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, key: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="Ex: X-Correlation-Id"
                        className="w-2/5 px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                      />
                      <input
                        type="text"
                        aria-label={`Cabeçalho extra ${idx + 1} valor`}
                        value={row.value}
                        onChange={(e) =>
                          setExtraHeaders((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, value: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="Valor"
                        className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        aria-label={`Remover cabeçalho extra ${idx + 1}`}
                        onClick={() =>
                          setExtraHeaders((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="p-1.5 text-slate-400 hover:text-red-700 dark:hover:text-red-400 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Live dispatch result */}
          {result && (
            <div
              ref={resultRef}
              data-testid="custom-webhook-dispatch-result"
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-2.5 app-toast-enter"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Disparo concluído para <span className="font-mono">{result.event}</span>:{' '}
                  <span className="text-emerald-700 dark:text-emerald-400">{result.deliveredCount} entregue(s)</span> ·{' '}
                  <span className={result.failedCount > 0 ? 'text-red-700 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'}>
                    {result.failedCount} falha(s)
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onViewHistory();
                    onClose();
                  }}
                  className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Ver no histórico →
                </button>
              </div>
              <ul className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
                {result.deliveries.map((d) => (
                  <li key={d.id} className="px-3 py-2 text-xs flex flex-col gap-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white truncate">
                        {d.webhookName}
                      </span>
                      <span
                        className={`font-mono font-semibold shrink-0 ${
                          d.status === 'delivered' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {d.status === 'delivered'
                          ? `HTTP ${d.httpStatus ?? 200} · ${d.latencyMs} ms`
                          : d.httpStatus
                            ? `HTTP ${d.httpStatus} · ${d.latencyMs} ms`
                            : `Falha · ${d.latencyMs} ms`}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                      {d.responsePreview}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          </div>

          {/* Pinned footer actions */}
          <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950 flex items-center justify-between gap-3 shrink-0">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
              Evento: {effectiveEvent || '—'}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="submit"
                data-testid="submit-custom-webhook-dispatch"
                disabled={sending || webhooks.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                {sending ? 'Disparando...' : 'Disparar agora'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
