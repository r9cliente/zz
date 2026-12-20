import type { PartnerStatus } from './billing.js';

export interface ValidatedPartnerPatch {
  name?: string;
  email?: string;
  commissionRatePercent?: number;
  pixKey?: string;
  status?: PartnerStatus;
}

/**
 * Strictly validates partial updates to a partner/affiliate record so invalid
 * fields return a clear 400 error instead of being silently ignored.
 */
export function validatePartnerPatchInput(
  raw: Record<string, unknown>,
): { valid: true; data: ValidatedPartnerPatch } | { valid: false; error: string } {
  const data: ValidatedPartnerPatch = {};
  let hasField = false;

  if (raw.name !== undefined) {
    if (typeof raw.name !== 'string' || raw.name.trim().length < 2) {
      return { valid: false, error: 'Informe um nome de parceiro com pelo menos 2 caracteres.' };
    }
    data.name = raw.name.trim().slice(0, 100);
    hasField = true;
  }

  if (raw.email !== undefined) {
    if (typeof raw.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.email.trim())) {
      return { valid: false, error: 'Informe um e-mail válido para o parceiro.' };
    }
    data.email = raw.email.trim().toLowerCase();
    hasField = true;
  }

  if (raw.commissionRatePercent !== undefined) {
    const rate = Number(raw.commissionRatePercent);
    if (!Number.isFinite(rate) || rate < 1 || rate > 60) {
      return { valid: false, error: 'A comissão deve estar entre 1% e 60%.' };
    }
    data.commissionRatePercent = Math.round(rate * 10) / 10;
    hasField = true;
  }

  if (raw.pixKey !== undefined) {
    if (typeof raw.pixKey !== 'string' || raw.pixKey.trim().length < 4) {
      return { valid: false, error: 'Informe uma chave PIX válida (mínimo 4 caracteres).' };
    }
    data.pixKey = raw.pixKey.trim().slice(0, 140);
    hasField = true;
  }

  if (raw.status !== undefined) {
    if (raw.status !== 'ativo' && raw.status !== 'pausado') {
      return { valid: false, error: 'Status de parceiro inválido. Use ativo ou pausado.' };
    }
    data.status = raw.status;
    hasField = true;
  }

  if (!hasField) {
    return { valid: false, error: 'Nenhum campo válido informado para atualização do parceiro.' };
  }

  return { valid: true, data };
}

/**
 * Validates billing cycle renewal length (days) for manual/recurring charges.
 */
export function validateBillingCycleDays(
  raw: unknown,
): { valid: true; days: number } | { valid: false; error: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { valid: true, days: 30 };
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 1 || n > 365) {
    return {
      valid: false,
      error: 'O ciclo de renovação deve ser um número inteiro entre 1 e 365 dias.',
    };
  }
  return { valid: true, days: n };
}

/**
 * Validates gross charge amount in BRL and rejects zero/negative values for paid entries.
 */
export function validateBillingAmountBRL(
  raw: unknown,
  status: 'pago' | 'pendente' | 'falhou' | 'estornado',
): { valid: true; amount: number } | { valid: false; error: string } {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 1_000_000) {
    return { valid: false, error: 'Informe um valor bruto válido entre R$ 0,00 e R$ 1.000.000,00.' };
  }
  if (status === 'pago' && n <= 0) {
    return { valid: false, error: 'Para registrar um pagamento confirmado, informe um valor maior que R$ 0,00.' };
  }
  return { valid: true, amount: Math.round(n * 100) / 100 };
}

/**
 * Sanitizes an attachment filename for Content-Disposition headers.
 */
export function sanitizeAttachmentFilename(raw: string, fallback = 'download.json'): string {
  const base = raw.split(/[\\/]/).pop() ?? '';
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.{2,}/g, '.');
  const trimmed = cleaned.replace(/^[._-]+/, '').slice(0, 140);
  return trimmed || fallback;
}
