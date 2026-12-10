import crypto from 'node:crypto';

export function generatePixWebhookSecret(): string {
  return `pixwh_${crypto.randomBytes(24).toString('hex')}`;
}

export function signPixWebhookPayload(rawBody: Buffer | string, secret: string): string {
  const payload = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, 'utf8');
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function timingSafeCompareHex(providedHex: string, expectedHex: string): boolean {
  const cleanProvided = providedHex.trim().replace(/^sha256=/i, '').toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(cleanProvided)) return false;
  const bufA = Buffer.from(cleanProvided, 'hex');
  const bufB = Buffer.from(expectedHex.toLowerCase(), 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface PixWebhookAuthHeaders {
  signatureHeader?: string;
  tokenHeader?: string;
  asaasTokenHeader?: string;
  authorizationHeader?: string;
}

/**
 * Authenticates an inbound PIX webhook request using either:
 * 1) HMAC-SHA256 signature over the raw body (`X-Pix-Signature` / `X-Signature` / `X-Webhook-Signature`), OR
 * 2) Exact timing-safe shared token (`X-Pix-Token`, `asaas-access-token`, or `Authorization: Bearer <secret>`).
 * Rejects all unauthenticated requests whenever a secret is configured.
 */
export function verifyInboundPixWebhookAuth(params: {
  rawBody: Buffer | string;
  secret: string;
  headers: PixWebhookAuthHeaders;
}): { valid: boolean; method?: 'hmac_sha256' | 'token'; reason?: string } {
  const secret = params.secret.trim();
  if (!secret) {
    return { valid: false, reason: 'Segredo do webhook PIX não configurado no servidor.' };
  }

  const { signatureHeader, tokenHeader, asaasTokenHeader, authorizationHeader } = params.headers;

  if (signatureHeader && signatureHeader.trim()) {
    const expectedHex = signPixWebhookPayload(params.rawBody, secret);
    if (timingSafeCompareHex(signatureHeader, expectedHex)) {
      return { valid: true, method: 'hmac_sha256' };
    }
    return { valid: false, reason: 'Assinatura HMAC-SHA256 (X-Pix-Signature) inválida.' };
  }

  const bearerToken = authorizationHeader?.trim().startsWith('Bearer ')
    ? authorizationHeader.trim().slice(7).trim()
    : undefined;
  const candidateToken = tokenHeader?.trim() || asaasTokenHeader?.trim() || bearerToken;

  if (candidateToken) {
    if (timingSafeCompareStrings(candidateToken, secret)) {
      return { valid: true, method: 'token' };
    }
    return { valid: false, reason: 'Token de autenticação do webhook PIX inválido.' };
  }

  return {
    valid: false,
    reason: 'Cabeçalho de assinatura (X-Pix-Signature) ou token (X-Pix-Token) ausente.',
  };
}
