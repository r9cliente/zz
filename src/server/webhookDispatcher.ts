import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import {
  buildWebhookEnvelope,
  isPrivateOrReservedIp,
  validateWebhookUrl,
  webhookMatchesEvent,
  type TenantWebhookPublic,
  type WebhookDeliveryRecord,
  type WebhookEventName,
  type WebhookHeaderEntry,
} from '../shared/webhooks.js';
import type { TenantRecord } from '../shared/tenants.js';
import { getTenantKeySecret } from './keyVault.js';
import {
  getTenantWebhooks,
  recordWebhookDelivery,
  store,
  webhookHeadersVaultKey,
  webhookVaultKey,
} from './store.js';

const WEBHOOK_TIMEOUT_MS = 8000;
const MAX_RESPONSE_PREVIEW_CHARS = 320;

export function signWebhookPayload(
  secret: string,
  timestamp: string,
  rawBody: string,
): string {
  const hmac = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');
  return `sha256=${hmac}`;
}

async function assertPublicDestinationUrl(rawUrl: string): Promise<string> {
  const urlCheck = validateWebhookUrl(rawUrl);
  if (!urlCheck.valid) {
    throw new Error(urlCheck.error);
  }

  const parsed = new URL(urlCheck.normalizedUrl);
  let resolved: Array<{ address: string }>;
  try {
    resolved = await dns.lookup(parsed.hostname, { all: true });
  } catch {
    throw new Error(`Não foi possível resolver o domínio externo "${parsed.hostname}".`);
  }

  if (!resolved.length) {
    throw new Error(`Domínio "${parsed.hostname}" não retornou endereço IP público.`);
  }

  for (const record of resolved) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error(
        `Destino bloqueado: o domínio "${parsed.hostname}" resolve para um endereço interno ou privado.`,
      );
    }
  }

  return urlCheck.normalizedUrl;
}

async function readBoundedText(response: Response, maxChars: number): Promise<string> {
  try {
    const reader = response.body?.getReader();
    if (!reader) return '';
    const decoder = new TextDecoder();
    let result = '';
    while (result.length < maxChars) {
      const { value, done } = await reader.read();
      if (done) break;
      result += decoder.decode(value, { stream: true });
    }
    try {
      await reader.cancel();
    } catch {
      // ignore cancel errors
    }
    return result.slice(0, maxChars).trim();
  } catch {
    return '';
  }
}

export async function dispatchWebhookToEndpoint(
  tenant: TenantRecord,
  webhook: TenantWebhookPublic,
  event: WebhookEventName,
  data: Record<string, unknown>,
  triggeredBy: 'event' | 'test' | 'retry' | 'manual' = 'event',
  extraHeaders?: WebhookHeaderEntry[],
): Promise<WebhookDeliveryRecord> {
  const deliveryId = `whdel_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const occurredAt = new Date().toISOString();
  const envelope = buildWebhookEnvelope({
    deliveryId,
    event,
    tenant: {
      id: tenant.id,
      slug: tenant.slug,
      companyName: tenant.companyName,
      nicheId: tenant.nicheId,
    },
    data,
    occurredAt,
  });

  const rawBody = JSON.stringify(envelope);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const secret = getTenantKeySecret(webhookVaultKey(webhook.id)) ?? '';
  const signature = secret ? signWebhookPayload(secret, timestamp, rawBody) : '';

  const start = Date.now();
  let status: 'delivered' | 'failed' = 'failed';
  let httpStatus: number | null = null;
  let responsePreview = '';

  try {
    const safeUrl = await assertPublicDestinationUrl(webhook.url);
    const headers: Record<string, string> = {};

    const rawHeadersJson = getTenantKeySecret(webhookHeadersVaultKey(webhook.id));
    if (rawHeadersJson) {
      try {
        const decryptedHeaders = JSON.parse(rawHeadersJson) as Array<{
          key?: string;
          value?: string;
        }>;
        for (const custom of decryptedHeaders) {
          if (custom?.key && custom?.value) {
            headers[custom.key] = custom.value;
          }
        }
      } catch {
        // ignore corrupt header entry
      }
    }

    if (Array.isArray(extraHeaders)) {
      for (const extra of extraHeaders) {
        if (extra?.key && extra?.value) {
          headers[extra.key] = extra.value;
        }
      }
    }

    // Apply system-authoritative headers last so custom headers can never spoof them
    headers['Content-Type'] = 'application/json; charset=utf-8';
    headers['User-Agent'] = 'ZapSaaSPro-Webhooks/1.0';
    headers['X-ZapSaaS-Event'] = event;
    headers['X-ZapSaaS-Delivery'] = deliveryId;
    headers['X-ZapSaaS-Timestamp'] = timestamp;
    headers['X-ZapSaaS-Tenant'] = tenant.slug;
    headers['X-ZapSaaS-Trigger'] = triggeredBy;

    if (signature) {
      headers['X-ZapSaaS-Signature-256'] = signature;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), WEBHOOK_TIMEOUT_MS);

    try {
      const res = await fetch(safeUrl, {
        method: 'POST',
        headers,
        body: rawBody,
        redirect: 'manual',
        signal: controller.signal,
      });
      httpStatus = res.status;
      const bodySnippet = await readBoundedText(res, MAX_RESPONSE_PREVIEW_CHARS);

      if (res.status >= 200 && res.status < 300) {
        status = 'delivered';
        responsePreview = bodySnippet || `HTTP ${res.status} OK`;
      } else if (res.status >= 300 && res.status < 400) {
        status = 'failed';
        responsePreview = `Redirecionamento HTTP ${res.status} não permitido por segurança — informe a URL final do endpoint.`;
      } else {
        status = 'failed';
        responsePreview = bodySnippet
          ? `HTTP ${res.status}: ${bodySnippet}`
          : `Endpoint respondeu com HTTP ${res.status}.`;
      }
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (err) {
    status = 'failed';
    if (err instanceof Error && err.name === 'AbortError') {
      responsePreview = `Tempo limite excedido (${WEBHOOK_TIMEOUT_MS / 1000}s) aguardando resposta do endpoint.`;
    } else {
      responsePreview =
        err instanceof Error
          ? err.message
          : 'Falha de rede ao enviar evento para o endpoint externo.';
    }
  }

  const latencyMs = Math.max(1, Date.now() - start);

  const delivery: WebhookDeliveryRecord = {
    id: deliveryId,
    webhookId: webhook.id,
    webhookName: webhook.name,
    tenantId: tenant.id,
    event,
    targetUrl: webhook.url,
    status,
    httpStatus,
    latencyMs,
    triggeredBy,
    occurredAt,
    responsePreview: responsePreview.slice(0, MAX_RESPONSE_PREVIEW_CHARS),
    payloadPreview: rawBody.slice(0, 1400),
  };

  recordWebhookDelivery(tenant.id, delivery);
  return delivery;
}

export async function dispatchCustomWebhookEvent(
  tenant: TenantRecord,
  options: {
    event: WebhookEventName;
    data: Record<string, unknown>;
    webhookIds?: string[];
    sendToAllEnabled?: boolean;
    extraHeaders?: WebhookHeaderEntry[];
  },
): Promise<{
  deliveries: WebhookDeliveryRecord[];
  matchedCount: number;
  deliveredCount: number;
  failedCount: number;
}> {
  const allWebhooks = getTenantWebhooks(tenant.id);
  let targets: TenantWebhookPublic[];

  if (options.webhookIds && options.webhookIds.length > 0) {
    const idSet = new Set(options.webhookIds);
    targets = allWebhooks.filter((w) => idSet.has(w.id));
  } else if (options.sendToAllEnabled) {
    targets = allWebhooks.filter((w) => w.enabled);
  } else {
    targets = allWebhooks.filter((w) => w.enabled && webhookMatchesEvent(w.events, options.event));
  }

  if (targets.length === 0) {
    return { deliveries: [], matchedCount: 0, deliveredCount: 0, failedCount: 0 };
  }

  const deliveries = await Promise.all(
    targets.map((webhook) =>
      dispatchWebhookToEndpoint(
        tenant,
        webhook,
        options.event,
        options.data,
        'manual',
        options.extraHeaders,
      ),
    ),
  );

  const deliveredCount = deliveries.filter((d) => d.status === 'delivered').length;
  const failedCount = deliveries.length - deliveredCount;

  return {
    deliveries,
    matchedCount: targets.length,
    deliveredCount,
    failedCount,
  };
}

export function emitTenantWebhookEvent(
  tenantId: string,
  event: WebhookEventName,
  data: Record<string, unknown>,
): void {
  const tenant = store.tenants.find((t) => t.id === tenantId);
  if (!tenant) return;

  const matching = getTenantWebhooks(tenantId).filter(
    (w) => w.enabled && webhookMatchesEvent(w.events, event),
  );
  if (matching.length === 0) return;

  void Promise.allSettled(
    matching.map((webhook) => dispatchWebhookToEndpoint(tenant, webhook, event, data, 'event')),
  );
}

export interface UrgentAlertWebhookResult {
  ok: boolean;
  status: number | null;
  latencyMs: number;
  responsePreview: string;
  error?: string;
}

export async function sendUrgentAlertWebhook(
  webhookUrl: string,
  payload: Record<string, unknown>,
): Promise<UrgentAlertWebhookResult> {
  const startedAt = Date.now();
  let safeUrl: string;
  try {
    safeUrl = await assertPublicDestinationUrl(webhookUrl);
  } catch (err) {
    return {
      ok: false,
      status: null,
      latencyMs: Date.now() - startedAt,
      responsePreview: '',
      error: err instanceof Error ? err.message : 'URL de alerta inválida ou não permitida.',
    };
  }

  if (!safeUrl.startsWith('https://')) {
    return {
      ok: false,
      status: null,
      latencyMs: Date.now() - startedAt,
      responsePreview: '',
      error: 'O webhook de alerta deve utilizar HTTPS.',
    };
  }

  try {
    const response = await fetch(safeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'ZapSaaSPro-UrgentAlerts/1.0',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
      redirect: 'manual',
    });

    const responsePreview = await readBoundedText(response, MAX_RESPONSE_PREVIEW_CHARS);
    const ok = response.ok;
    return {
      ok,
      status: response.status,
      latencyMs: Date.now() - startedAt,
      responsePreview,
      ...(ok ? {} : { error: `Destino retornou HTTP ${response.status}.` }),
    };
  } catch (err) {
    return {
      ok: false,
      status: null,
      latencyMs: Date.now() - startedAt,
      responsePreview: '',
      error: err instanceof Error ? err.message : 'Falha de rede ao enviar alerta.',
    };
  }
}

