import crypto from 'node:crypto';
import {
  PLAN_SPECS,
  type PlanId,
  type TenantRecord,
} from '../shared/tenants.js';
import type {
  ExternalGatewayId,
  GatewayConfigPublic,
} from '../shared/billing.js';

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

export function isStripeWebhookSecretConfigured(): boolean {
  return Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim());
}

export function isMercadoPagoConfigured(): boolean {
  return Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN?.trim());
}

export function isMercadoPagoWebhookSecretConfigured(): boolean {
  return Boolean(process.env.MERCADOPAGO_WEBHOOK_SECRET?.trim());
}

/**
 * Verifies Stripe-Signature header (`t=<ts>,v1=<hex>`) using HMAC-SHA256
 * with constant-time comparison and 5-minute replay tolerance.
 */
export function verifyStripeWebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined,
  secret: string,
  nowSec: number = Math.floor(Date.now() / 1000),
): { valid: boolean; reason?: string } {
  if (!signatureHeader || !secret) {
    return { valid: false, reason: 'Assinatura ou segredo Stripe ausente.' };
  }

  const parts = signatureHeader.split(',').map((p) => p.trim());
  const timestampPart = parts.find((p) => p.startsWith('t='));
  const v1Sigs = parts.filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));

  if (!timestampPart || v1Sigs.length === 0) {
    return { valid: false, reason: 'Cabeçalho Stripe-Signature malformado.' };
  }

  const timestamp = Number(timestampPart.slice(2));
  if (!Number.isFinite(timestamp) || Math.abs(nowSec - timestamp) > 300) {
    return { valid: false, reason: 'Timestamp do webhook Stripe fora da janela de 5 minutos.' };
  }

  const payloadStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf-8') : rawBody;
  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${payloadStr}`)
    .digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');

  for (const sigHex of v1Sigs) {
    try {
      const providedBuf = Buffer.from(sigHex, 'hex');
      if (
        providedBuf.length === expectedBuf.length &&
        crypto.timingSafeEqual(providedBuf, expectedBuf)
      ) {
        return { valid: true };
      }
    } catch {
      // invalid hex candidate
    }
  }

  return { valid: false, reason: 'Assinatura HMAC-SHA256 Stripe inválida.' };
}

/**
 * Verifies Mercado Pago `x-signature` header (`ts=<ts>,v1=<hex>`) using
 * official manifest `id:<dataId>;request-id:<xRequestId>;ts:<ts>;`.
 */
export function verifyMercadoPagoWebhookSignature(input: {
  xSignature: string | undefined;
  xRequestId: string | undefined;
  dataId: string;
  secret: string;
}): { valid: boolean; reason?: string } {
  const { xSignature, xRequestId, dataId, secret } = input;
  if (!xSignature || !secret) {
    return { valid: false, reason: 'Assinatura ou segredo Mercado Pago ausente.' };
  }

  const parts = xSignature.split(',').map((p) => p.trim());
  const tsPart = parts.find((p) => p.startsWith('ts='));
  const v1Part = parts.find((p) => p.startsWith('v1='));
  if (!tsPart || !v1Part) {
    return { valid: false, reason: 'Cabeçalho x-signature Mercado Pago inválido.' };
  }

  const ts = tsPart.slice(3);
  const providedHex = v1Part.slice(3);
  const manifest = `id:${dataId};request-id:${xRequestId ?? ''};ts:${ts};`;
  const expectedHex = crypto.createHmac('sha256', secret).update(manifest).digest('hex');

  try {
    const providedBuf = Buffer.from(providedHex, 'hex');
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (
      providedBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      return { valid: true };
    }
  } catch {
    // ignore malformed hex
  }

  return { valid: false, reason: 'Assinatura HMAC-SHA256 Mercado Pago inválida.' };
}

export async function createGatewayCheckoutSession(input: {
  gateway: ExternalGatewayId;
  gatewayConfig: GatewayConfigPublic;
  tenant: TenantRecord;
  planId: Exclude<PlanId, 'trial'>;
  publicBaseUrl: string;
}): Promise<{
  provider: ExternalGatewayId;
  checkoutUrl: string;
  sessionId: string;
  liveGatewayUsed: boolean;
  message: string;
}> {
  const spec = PLAN_SPECS[input.planId];
  const baseUrl = input.publicBaseUrl.replace(/\/+$/, '');
  const successUrl = `${baseUrl}/app?checkout=success&tenant=${encodeURIComponent(input.tenant.id)}&plan=${input.planId}`;
  const cancelUrl = `${baseUrl}/app?checkout=cancelled&tenant=${encodeURIComponent(input.tenant.id)}`;

  if (input.gateway === 'stripe') {
    const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
    if (!secretKey) {
      throw new Error(
        'STRIPE_SECRET_KEY não configurada nas variáveis de ambiente do servidor. Adicione a chave secreta da Stripe no ambiente para gerar links reais de checkout.',
      );
    }

    const configuredPriceId = input.gatewayConfig.planPriceIds[input.planId]?.trim();
    const form = new URLSearchParams();
    form.set('mode', 'subscription');
    form.set('success_url', successUrl);
    form.set('cancel_url', cancelUrl);
    form.set('customer_email', input.tenant.ownerEmail);
    form.set('client_reference_id', input.tenant.id);
    form.set('metadata[tenantId]', input.tenant.id);
    form.set('metadata[planId]', input.planId);
    if (input.tenant.partnerCode) {
      form.set('metadata[partnerCode]', input.tenant.partnerCode);
    }

    if (configuredPriceId && configuredPriceId.startsWith('price_')) {
      form.set('line_items[0][price]', configuredPriceId);
      form.set('line_items[0][quantity]', '1');
    } else {
      form.set('line_items[0][quantity]', '1');
      form.set('line_items[0][price_data][currency]', 'brl');
      form.set('line_items[0][price_data][unit_amount]', String(Math.round(spec.monthlyPriceBRL * 100)));
      form.set('line_items[0][price_data][recurring][interval]', 'month');
      form.set(
        'line_items[0][price_data][product_data][name]',
        `ZapSaaSPro · Plano ${spec.name} (${input.tenant.companyName})`,
      );
    }

    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });

    const data = (await res.json()) as {
      id?: string;
      url?: string;
      error?: { message?: string };
    };
    if (!res.ok || !data.url || !data.id) {
      throw new Error(data.error?.message || `Stripe retornou erro HTTP ${res.status}.`);
    }

    return {
      provider: 'stripe',
      checkoutUrl: data.url,
      sessionId: data.id,
      liveGatewayUsed: true,
      message: `Checkout recorrente Stripe criado para ${input.tenant.companyName} (${spec.name}).`,
    };
  }

  // Mercado Pago Preference / Preapproval Checkout
  const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
  if (!accessToken) {
    throw new Error(
      'MERCADOPAGO_ACCESS_TOKEN não configurado nas variáveis de ambiente do servidor. Configure o token do Mercado Pago para gerar links reais de cobrança PIX/Cartão.',
    );
  }

  const mpRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      items: [
        {
          id: `zapsaas-${input.planId}`,
          title: `ZapSaaSPro · Assinatura ${spec.name} (${input.tenant.companyName})`,
          quantity: 1,
          currency_id: 'BRL',
          unit_price: spec.monthlyPriceBRL,
        },
      ],
      payer: {
        email: input.tenant.ownerEmail,
        name: input.tenant.ownerName,
      },
      external_reference: `${input.tenant.id}|${input.planId}|${input.tenant.partnerCode || ''}`,
      back_urls: {
        success: successUrl,
        failure: cancelUrl,
        pending: successUrl,
      },
      auto_return: 'approved',
      notification_url: `${baseUrl}/api/billing/webhooks/mercadopago`,
    }),
  });

  const mpData = (await mpRes.json()) as {
    id?: string;
    init_point?: string;
    sandbox_init_point?: string;
    message?: string;
  };
  const checkoutUrl =
    input.gatewayConfig.mode === 'test'
      ? mpData.sandbox_init_point || mpData.init_point
      : mpData.init_point || mpData.sandbox_init_point;

  if (!mpRes.ok || !checkoutUrl || !mpData.id) {
    throw new Error(mpData.message || `Mercado Pago retornou erro HTTP ${mpRes.status}.`);
  }

  return {
    provider: 'mercadopago',
    checkoutUrl,
    sessionId: mpData.id,
    liveGatewayUsed: true,
    message: `Checkout Mercado Pago criado para ${input.tenant.companyName} (${spec.name}).`,
  };
}
