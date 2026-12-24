export type PasswordResetChannel = 'firebase_email' | 'link_copiado' | 'whatsapp' | 'mailto';

export type PasswordResetStatus = 'pendente' | 'usado' | 'expirado' | 'revogado';

export interface PasswordResetAuditEntry {
  id: string;
  tenantId: string;
  companyName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone?: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  usedAt?: string;
  revokedAt?: string;
  channelsUsed: PasswordResetChannel[];
  status: PasswordResetStatus;
  ttlMinutes: number;
}

export interface GeneratedPasswordResetLink {
  entry: PasswordResetAuditEntry;
  resetUrl: string;
  expiresInMinutes: number;
}

export const DEFAULT_RESET_TTL_MINUTES = 60;
export const ALLOWED_RESET_TTL_MINUTES = [30, 60, 1440] as const;

export function normalizeResetTtlMinutes(raw: unknown): number {
  const n = Number(raw);
  if (n === 30 || n === 60 || n === 1440) return n;
  return DEFAULT_RESET_TTL_MINUTES;
}

export function evaluateResetStatus(
  entry: Pick<PasswordResetAuditEntry, 'usedAt' | 'revokedAt' | 'expiresAt'>,
  nowMs: number = Date.now(),
): PasswordResetStatus {
  if (entry.usedAt) return 'usado';
  if (entry.revokedAt) return 'revogado';
  const expMs = Date.parse(entry.expiresAt);
  if (!Number.isFinite(expMs) || expMs <= nowMs) return 'expirado';
  return 'pendente';
}

export function validateNewPasswordInput(
  password: unknown,
  confirmPassword: unknown,
): { valid: true; password: string } | { valid: false; error: string } {
  if (typeof password !== 'string' || typeof confirmPassword !== 'string') {
    return { valid: false, error: 'Informe e confirme a nova senha.' };
  }
  if (password.length < 8) {
    return { valid: false, error: 'A nova senha precisa ter no mínimo 8 caracteres.' };
  }
  if (password.length > 128) {
    return { valid: false, error: 'A senha deve ter no máximo 128 caracteres.' };
  }
  if (password !== confirmPassword) {
    return { valid: false, error: 'As senhas não conferem. Digite exatamente igual nos dois campos.' };
  }
  return { valid: true, password };
}

export function buildResetMessageText(input: {
  ownerName: string;
  companyName: string;
  resetUrl: string;
  expiresInMinutes: number;
}): string {
  const firstName = (input.ownerName || 'Olá').trim().split(/\s+/)[0] || 'Olá';
  const ttlLabel =
    input.expiresInMinutes >= 1440
      ? '24 horas'
      : input.expiresInMinutes >= 60
        ? `${Math.round(input.expiresInMinutes / 60)} hora(s)`
        : `${input.expiresInMinutes} minutos`;
  return [
    `Olá, ${firstName}!`,
    `Segue seu link seguro e de uso único para redefinir a senha da sua conta (${input.companyName}) no ZapSaaSPro:`,
    input.resetUrl,
    `Este link expira em ${ttlLabel}. Se você não solicitou, basta ignorar esta mensagem.`,
  ].join('\n\n');
}

export function buildSafeWhatsappResetHref(phone: string | undefined, message: string): string | null {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length < 8) return null;
  const fullNumber = digits.length <= 11 && !digits.startsWith('55') ? `55${digits}` : digits;
  return `https://wa.me/${fullNumber}?text=${encodeURIComponent(message)}`;
}

export function buildSafeMailtoResetHref(email: string, companyName: string, message: string): string {
  const cleanEmail = email.trim();
  const subject = `Redefinição de senha — ${companyName || 'ZapSaaSPro'}`;
  return `mailto:${encodeURIComponent(cleanEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
}
