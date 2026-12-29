import crypto from 'node:crypto';
import {
  PLAN_SPECS,
  type PlanId,
  type TenantRecord,
} from '../shared/tenants.js';
import {
  isValidWeb3Address,
  PAYMENT_GATEWAY_META,
  type ExternalGatewayId,
  type GatewayConfigPublic,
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

export function isGooglePayConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_PAY_MERCHANT_ID?.trim() || process.env.STRIPE_SECRET_KEY?.trim(),
  );
}

export function isGooglePayWebhookSecretConfigured(): boolean {
  return Boolean(process.env.GOOGLE_PAY_WEBHOOK_SECRET?.trim());
}

export function isApplePayConfigured(): boolean {
  return Boolean(
    process.env.APPLE_PAY_MERCHANT_ID?.trim() || process.env.STRIPE_SECRET_KEY?.trim(),
  );
}

export function isApplePayWebhookSecretConfigured(): boolean {
  return Boolean(process.env.APPLE_PAY_WEBHOOK_SECRET?.trim());
}

export function isPayPalConfigured(): boolean {
  return Boolean(
    process.env.PAYPAL_CLIENT_ID?.trim() && process.env.PAYPAL_CLIENT_SECRET?.trim(),
  );
}

export function isPayPalWebhookSecretConfigured(): boolean {
  return Boolean(process.env.PAYPAL_WEBHOOK_ID?.trim());
}

export function isBinancePayConfigured(): boolean {
  return Boolean(
    process.env.BINANCE_PAY_API_KEY?.trim() && process.env.BINANCE_PAY_SECRET_KEY?.trim(),
  );
}

export function isBinancePayWebhookSecretConfigured(): boolean {
  return Boolean(
    process.env.BINANCE_PAY_WEBHOOK_SECRET?.trim() ||
      process.env.BINANCE_PAY_SECRET_KEY?.trim(),
  );
}

export function isWeb3Configured(walletOverride?: string): boolean {
  const addr = (walletOverride || process.env.WEB3_TREASURY_ADDRESS || '').trim();
  return isValidWeb3Address(addr);
}

export function isWeb3WebhookSecretConfigured(): boolean {
  return Boolean(process.env.WEB3_WEBHOOK_SECRET?.trim());
}

export function isGatewayCredentialsConfigured(
  gatewayId: ExternalGatewayId,
  walletOverride?: string,
): boolean {
  switch (gatewayId) {
    case 'stripe':
      return isStripeConfigured();
    case 'mercadopago':
      return isMercadoPagoConfigured();
    case 'google_pay':
      return isGooglePayConfigured();
    case 'apple_pay':
      return isApplePayConfigured();
    case 'paypal':
      return isPayPalConfigured();
    case 'binance_pay':
      return isBinancePayConfigured();
    case 'web3':
      return isWeb3Configured(walletOverride);
  }
}

export function isGatewayWebhookSecretConfigured(gatewayId: ExternalGatewayId): boolean {
  switch (gatewayId) {
    case 'stripe':
      return isStripeWebhookSecretConfigured();
    case 'mercadopago':
      return isMercadoPagoWebhookSecretConfigured();
    case 'google_pay':
      return isGooglePayWebhookSecretConfigured();
    case 'apple_pay':
      return isApplePayWebhookSecretConfigured();
    case 'paypal':
      return isPayPalWebhookSecretConfigured();
    case 'binance_pay':
      return isBinancePayWebhookSecretConfigured();
    case 'web3':
      return isWeb3WebhookSecretConfigured();
  }
}

/**
 * Verifies a generic hex HMAC-SHA256 webhook signature header with constant-time comparison.
 */
export function verifyHmacSha256WebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined,
  secret: string,
): { valid: boolean; reason?: string } {
  if (!signatureHeader || !secret) {
    return { valid: false, reason: 'Assinatura ou segredo de webhook ausente.' };
  }
  const cleanHex = signatureHeader.trim().replace(/^sha256=/i, '');
  if (!/^[a-fA-F0-9]{64}$/.test(cleanHex)) {
    return { valid: false, reason: 'Formato de assinatura HMAC-SHA256 inválido.' };
  }
  const payloadBuf = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, 'utf-8');
  const expectedHex = crypto.createHmac('sha256', secret).update(payloadBuf).digest('hex');
  const providedBuf = Buffer.from(cleanHex.toLowerCase(), 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (
    providedBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return { valid: true };
  }
  return { valid: false, reason: 'Assinatura HMAC-SHA256 inválida.' };
}

/**
 * Verifies Binance Pay HMAC-SHA512 webhook signature (`timestamp\nnonce\nbody\n`).
 */
export function verifyBinancePayWebhookSignature(input: {
  rawBody: Buffer | string;
  timestamp: string | undefined;
  nonce: string | undefined;
  signature: string | undefined;
  secret: string;
}): { valid: boolean; reason?: string } {
  const { rawBody, timestamp, nonce, signature, secret } = input;
  if (!timestamp || !nonce || !signature || !secret) {
    return { valid: false, reason: 'Cabeçalhos de assinatura Binance Pay ausentes.' };
  }
  const payloadStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf-8') : rawBody;
  const canonical = `${timestamp}\n${nonce}\n${payloadStr}\n`;
  const expectedHex = crypto
    .createHmac('sha512', secret)
    .update(canonical)
    .digest('hex')
    .toUpperCase();
  const providedHex = signature.trim().toUpperCase();
  if (!/^[A-F0-9]{128}$/.test(providedHex)) {
    return { valid: false, reason: 'Formato de assinatura Binance Pay inválido.' };
  }
  const providedBuf = Buffer.from(providedHex, 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (
    providedBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return { valid: true };
  }
  return { valid: false, reason: 'Assinatura HMAC-SHA512 Binance Pay inválida.' };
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

  if (input.gateway === 'google_pay' || input.gateway === 'apple_pay') {
    const label = PAYMENT_GATEWAY_META[input.gateway].name;
    const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
    if (!stripeKey) {
      const merchantEnv =
        input.gateway === 'google_pay' ? 'GOOGLE_PAY_MERCHANT_ID' : 'APPLE_PAY_MERCHANT_ID';
      throw new Error(
        `Configure ${merchantEnv} ou STRIPE_SECRET_KEY nas variáveis de ambiente do servidor para gerar checkout ${label}.`,
      );
    }
    const configuredPriceId = input.gatewayConfig.planPriceIds[input.planId]?.trim();
    const form = new URLSearchParams();
    form.set('mode', 'subscription');
    form.set('success_url', successUrl);
    form.set('cancel_url', cancelUrl);
    form.set('customer_email', input.tenant.ownerEmail);
    form.set('client_reference_id', input.tenant.id);
    form.set('payment_method_types[0]', 'card');
    form.set('metadata[tenantId]', input.tenant.id);
    form.set('metadata[planId]', input.planId);
    form.set('metadata[walletMethod]', input.gateway);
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
        `ZapSaaSPro · Plano ${spec.name} (${label})`,
      );
    }

    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeKey}`,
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
      throw new Error(data.error?.message || `${label} retornou erro HTTP ${res.status}.`);
    }
    return {
      provider: input.gateway,
      checkoutUrl: data.url,
      sessionId: data.id,
      liveGatewayUsed: true,
      message: `Sessão ${label} criada para ${input.tenant.companyName} (${spec.name}).`,
    };
  }

  if (input.gateway === 'paypal') {
    const clientId = process.env.PAYPAL_CLIENT_ID?.trim();
    const clientSecret = process.env.PAYPAL_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
      throw new Error(
        'PAYPAL_CLIENT_ID e PAYPAL_CLIENT_SECRET não configurados nas variáveis de ambiente do servidor.',
      );
    }
    const apiBase =
      input.gatewayConfig.mode === 'live'
        ? 'https://api-m.paypal.com'
        : 'https://api-m.sandbox.paypal.com';
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const tokenRes = await fetch(`${apiBase}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    });
    const tokenData = (await tokenRes.json()) as { access_token?: string; error_description?: string };
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(
        tokenData.error_description || `PayPal OAuth retornou erro HTTP ${tokenRes.status}.`,
      );
    }
    const orderRes = await fetch(`${apiBase}/v2/checkout/orders`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [
          {
            reference_id: input.tenant.id,
            custom_id: `${input.tenant.id}|${input.planId}|${input.tenant.partnerCode || ''}`,
            description: `ZapSaaSPro · Plano ${spec.name} (${input.tenant.companyName})`,
            amount: {
              currency_code: 'BRL',
              value: spec.monthlyPriceBRL.toFixed(2),
            },
          },
        ],
        application_context: {
          brand_name: 'ZapSaaSPro',
          return_url: successUrl,
          cancel_url: cancelUrl,
          user_action: 'PAY_NOW',
        },
      }),
    });
    const orderData = (await orderRes.json()) as {
      id?: string;
      message?: string;
      links?: Array<{ rel?: string; href?: string }>;
    };
    const approveUrl = orderData.links?.find((l) => l.rel === 'approve')?.href;
    if (!orderRes.ok || !orderData.id || !approveUrl) {
      throw new Error(orderData.message || `PayPal retornou erro HTTP ${orderRes.status}.`);
    }
    return {
      provider: 'paypal',
      checkoutUrl: approveUrl,
      sessionId: orderData.id,
      liveGatewayUsed: true,
      message: `Ordem PayPal criada para ${input.tenant.companyName} (${spec.name}).`,
    };
  }

  if (input.gateway === 'binance_pay') {
    const apiKey = process.env.BINANCE_PAY_API_KEY?.trim();
    const secretKey = process.env.BINANCE_PAY_SECRET_KEY?.trim();
    if (!apiKey || !secretKey) {
      throw new Error(
        'BINANCE_PAY_API_KEY e BINANCE_PAY_SECRET_KEY não configurados nas variáveis de ambiente do servidor.',
      );
    }
    const timestamp = String(Date.now());
    const nonce = crypto.randomBytes(16).toString('hex');
    const merchantTradeNo = `zsp${Date.now()}${crypto.randomBytes(3).toString('hex')}`;
    const payload = JSON.stringify({
      env: { terminalType: 'WEB' },
      merchantTradeNo,
      orderAmount: Number(spec.monthlyPriceBRL.toFixed(2)),
      currency: 'BRL',
      goods: {
        goodsType: '02',
        goodsCategory: 'Z000',
        referenceGoodsId: `zapsaas-${input.planId}`,
        goodsName: `ZapSaaSPro · Plano ${spec.name}`,
        goodsDetail: `${input.tenant.companyName}|${input.tenant.id}|${input.planId}|${input.tenant.partnerCode || ''}`,
      },
      returnUrl: successUrl,
      cancelUrl,
      webhookUrl: `${baseUrl}/api/billing/webhooks/binance_pay`,
    });
    const signPayload = `${timestamp}\n${nonce}\n${payload}\n`;
    const signature = crypto
      .createHmac('sha512', secretKey)
      .update(signPayload)
      .digest('hex')
      .toUpperCase();

    const bpRes = await fetch('https://bpay.binanceapi.com/binancepay/openapi/v3/order', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'BinancePay-Timestamp': timestamp,
        'BinancePay-Nonce': nonce,
        'BinancePay-Certificate-SN': apiKey,
        'BinancePay-Signature': signature,
      },
      body: payload,
    });
    const bpData = (await bpRes.json()) as {
      status?: string;
      errorMessage?: string;
      data?: { prepayId?: string; checkoutUrl?: string; universalUrl?: string };
    };
    const checkoutUrl = bpData.data?.checkoutUrl || bpData.data?.universalUrl;
    if (!bpRes.ok || bpData.status !== 'SUCCESS' || !checkoutUrl || !bpData.data?.prepayId) {
      throw new Error(bpData.errorMessage || `Binance Pay retornou erro HTTP ${bpRes.status}.`);
    }
    return {
      provider: 'binance_pay',
      checkoutUrl,
      sessionId: bpData.data.prepayId,
      liveGatewayUsed: true,
      message: `Cobrança Binance Pay criada para ${input.tenant.companyName} (${spec.name}).`,
    };
  }

  if (input.gateway === 'web3') {
    const treasury = (
      input.gatewayConfig.walletAddress ||
      process.env.WEB3_TREASURY_ADDRESS ||
      ''
    ).trim();
    if (!isValidWeb3Address(treasury)) {
      throw new Error(
        'Informe um endereço de carteira EVM válido (0x...) na configuração Web3 ou em WEB3_TREASURY_ADDRESS.',
      );
    }
    const sessionId = `web3_${crypto.randomBytes(6).toString('hex')}`;
    const networks = input.gatewayConfig.supportedNetworks?.length
      ? input.gatewayConfig.supportedNetworks.join(', ')
      : 'Polygon, Base, Arbitrum, BNB Chain, Ethereum';
    const checkoutUrl = `${baseUrl}/app?checkout=web3&session=${sessionId}&tenant=${encodeURIComponent(input.tenant.id)}&plan=${input.planId}&to=${encodeURIComponent(treasury)}`;
    return {
      provider: 'web3',
      checkoutUrl,
      sessionId,
      liveGatewayUsed: true,
      message: `Solicitação Web3 gerada para ${input.tenant.companyName} (${spec.name}) · Destino: ${treasury.slice(0, 6)}...${treasury.slice(-4)} (${networks}).`,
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
