export type SafetySeverity = 'low' | 'medium' | 'high';

export type SafetyFindingCode =
  | 'dangerous_scheme'
  | 'raw_ip_url'
  | 'shortened_url'
  | 'punycode_url'
  | 'scam_phrase'
  | 'sensitive_cpf'
  | 'sensitive_card';

export interface SafetyFinding {
  code: SafetyFindingCode;
  severity: SafetySeverity;
  message: string;
}

export interface ContentSafetyReport {
  safe: boolean;
  /** True when submission contains high-severity threats (scam, card/CPF leak, dangerous link). */
  blocked: boolean;
  riskScore: number;
  findings: SafetyFinding[];
  primaryMessage?: string;
}

const SHORTENER_HOSTS = new Set([
  'bit.ly',
  'tinyurl.com',
  'is.gd',
  'cutt.ly',
  'rb.gy',
  'shorturl.at',
  't.ly',
  'soo.gd',
  's.id',
  'tiny.cc',
  'ow.ly',
  'goo.gl',
]);

const SCAM_PATTERNS: Array<{ regex: RegExp; message: string; severity: SafetySeverity }> = [
  {
    regex: /\b(c[oó]digo\s+(de\s+)?(verifica[cç][aã]o|sms|whatsapp|6\s*d[ií]gitos))\b/i,
    message: 'Possível tentativa de golpe pedindo código de verificação.',
    severity: 'high',
  },
  {
    regex: /\b(urubu\s+do\s+pix|dobr[ao]\s+(seu\s+)?pix|taxa\s+de\s+desbloqueio|dep[oó]sito\s+antecipado)\b/i,
    message: 'Possível fraude financeira ou promessa de retorno enganoso.',
    severity: 'high',
  },
  {
    regex: /\b(informe\s+(a\s+)?senha|envie\s+(sua\s+)?senha|senha\s+do\s+banco|token\s+banc[aá]rio)\b/i,
    message: 'Solicitação suspeita de senha ou credencial bancária.',
    severity: 'high',
  },
  {
    regex: /\b(desbloquear?\s+(sua\s+)?conta|conta\s+ser[aá]\s+bloqueada\s+em|pr[eê]mio\s+exclusivo\s+clique)\b/i,
    message: 'Linguagem típica de mensagem falsa (phishing).',
    severity: 'high',
  },
];

function isValidCpfDigits(raw11: string): boolean {
  if (!/^\d{11}$/.test(raw11)) return false;
  if (/^(\d)\1{10}$/.test(raw11)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i += 1) {
    sum += Number(raw11[i]) * (10 - i);
  }
  let rem = (sum * 10) % 11;
  if (rem === 10) rem = 0;
  if (rem !== Number(raw11[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i += 1) {
    sum += Number(raw11[i]) * (11 - i);
  }
  rem = (sum * 10) % 11;
  if (rem === 10) rem = 0;
  return rem === Number(raw11[10]);
}

function passesLuhnCheck(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits)) return false;
  if (/^(\d)\1+$/.test(digits)) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function inspectTextContentSafety(input: string): ContentSafetyReport {
  const text = typeof input === 'string' ? input : '';
  if (!text.trim()) {
    return { safe: true, blocked: false, riskScore: 0, findings: [] };
  }

  const findings: SafetyFinding[] = [];
  const seen = new Set<string>();
  const pushFinding = (finding: SafetyFinding) => {
    const key = `${finding.code}:${finding.message}`;
    if (seen.has(key)) return;
    seen.add(key);
    findings.push(finding);
  };

  // 1. Dangerous inline URI schemes
  if (/\b(javascript|vbscript)\s*:|\bdata\s*:\s*text\/html/i.test(text)) {
    pushFinding({
      code: 'dangerous_scheme',
      severity: 'high',
      message: 'Link ou esquema executável não permitido.',
    });
  }

  // 2. URL host heuristics (shorteners, raw IP links, punycode homographs)
  const urlMatches = text.match(/https?:\/\/[^\s<>"')\]]+/gi) ?? [];
  for (const rawUrl of urlMatches) {
    try {
      const parsed = new URL(rawUrl);
      const host = parsed.hostname.toLowerCase();
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || /^\[[0-9a-f:]+\]$/i.test(host)) {
        pushFinding({
          code: 'raw_ip_url',
          severity: 'high',
          message: 'Link apontando diretamente para endereço IP não é permitido.',
        });
      } else if (SHORTENER_HOSTS.has(host)) {
        pushFinding({
          code: 'shortened_url',
          severity: 'medium',
          message: `Link encurtado detectado (${host}). Prefira informar o endereço oficial completo.`,
        });
      }
      if (host.includes('xn--')) {
        pushFinding({
          code: 'punycode_url',
          severity: 'medium',
          message: 'Domínio com codificação internacional incomum (possível imitação de marca).',
        });
      }
    } catch {
      // ignore malformed fragment
    }
  }

  // 3. PT-BR scam / phishing phrases
  for (const pat of SCAM_PATTERNS) {
    if (pat.regex.test(text)) {
      pushFinding({
        code: 'scam_phrase',
        severity: pat.severity,
        message: pat.message,
      });
    }
  }

  // 4. Accidental sensitive data leakage (formatted/valid CPF and Luhn-valid payment cards)
  const cpfMatches = text.match(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g) ?? [];
  for (const m of cpfMatches) {
    const digits = m.replace(/\D/g, '');
    if (isValidCpfDigits(digits)) {
      pushFinding({
        code: 'sensitive_cpf',
        severity: 'high',
        message: 'Número de CPF detectado. Evite publicar documentos pessoais em textos abertos.',
      });
      break;
    }
  }

  const cardMatches = text.match(/\b(?:\d[ -]*?){13,19}\b/g) ?? [];
  for (const m of cardMatches) {
    const digits = m.replace(/\D/g, '');
    if (digits.length >= 13 && digits.length <= 19 && passesLuhnCheck(digits)) {
      pushFinding({
        code: 'sensitive_card',
        severity: 'high',
        message: 'Número de cartão de pagamento detectado. Remova antes de enviar.',
      });
      break;
    }
  }

  const riskScore = Math.min(
    100,
    findings.reduce((acc, f) => acc + (f.severity === 'high' ? 60 : f.severity === 'medium' ? 25 : 10), 0),
  );
  const blocked = findings.some((f) => f.severity === 'high');

  return {
    safe: findings.length === 0,
    blocked,
    riskScore,
    findings,
    primaryMessage: findings[0]?.message,
  };
}

export function normalizeDigits(raw: string | undefined): string {
  return typeof raw === 'string' ? raw.replace(/\D/g, '') : '';
}

export function normalizePixKey(raw: string | undefined): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase().replace(/\s+/g, '') : '';
}

export interface AffiliateRegistrationCandidate {
  email: string;
  whatsapp?: string;
  pixKey?: string;
  clientIp?: string;
}

export interface ExistingAffiliateSnapshot {
  email: string;
  whatsapp?: string;
  pixKey?: string;
  registeredIp?: string;
  createdAt?: string;
}

export function evaluateAffiliateAntiFraud(
  candidate: AffiliateRegistrationCandidate,
  existing: ExistingAffiliateSnapshot[],
  nowMs = Date.now(),
): { allowed: boolean; reason?: string; code?: string } {
  const candEmail = candidate.email.trim().toLowerCase();
  const candPhone = normalizeDigits(candidate.whatsapp);
  const candPix = normalizePixKey(candidate.pixKey);
  const candIp = (candidate.clientIp || '').trim();
  const isLoopback = !candIp || candIp === '127.0.0.1' || candIp === '::1' || candIp === '::ffff:127.0.0.1';

  let recentSameIpCount = 0;

  for (const partner of existing) {
    if (partner.email.trim().toLowerCase() === candEmail) {
      return {
        allowed: false,
        code: 'duplicate_email',
        reason: 'Este e-mail já possui cadastro de afiliado ativo.',
      };
    }

    const pPhone = normalizeDigits(partner.whatsapp);
    if (candPhone.length >= 10 && pPhone.length >= 10 && candPhone.slice(-10) === pPhone.slice(-10)) {
      return {
        allowed: false,
        code: 'duplicate_phone',
        reason: 'Este WhatsApp já está vinculado a outro afiliado (proteção contra autoindicação).',
      };
    }

    const pPix = normalizePixKey(partner.pixKey);
    if (candPix.length >= 5 && pPix.length >= 5 && candPix === pPix) {
      return {
        allowed: false,
        code: 'duplicate_pix',
        reason: 'Esta chave PIX já está vinculada a outro afiliado (proteção contra duplicidade/fraude).',
      };
    }

    if (!isLoopback && partner.registeredIp && partner.registeredIp === candIp && partner.createdAt) {
      const ageMs = nowMs - Date.parse(partner.createdAt);
      if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < 24 * 60 * 60_000) {
        recentSameIpCount += 1;
      }
    }
  }

  if (recentSameIpCount >= 2) {
    return {
      allowed: false,
      code: 'ip_velocity',
      reason: 'Limite de cadastros de afiliado atingido para esta rede hoje. Tente novamente amanhã.',
    };
  }

  return { allowed: true };
}

export function evaluateShiftApplicationAntiFraud(params: {
  ownerTenantId: string;
  applicantTenantId?: string;
  workerName: string;
  experienceNote: string;
}): { allowed: boolean; error?: string; safetyReport: ContentSafetyReport } {
  if (params.applicantTenantId && params.applicantTenantId === params.ownerTenantId) {
    return {
      allowed: false,
      error: 'Não é permitido candidatar-se ao próprio chamado (proteção antifraude).',
      safetyReport: { safe: true, blocked: false, riskScore: 0, findings: [] },
    };
  }

  const safetyReport = inspectTextContentSafety(`${params.workerName}\n${params.experienceNote}`);
  if (safetyReport.blocked) {
    return {
      allowed: false,
      error: safetyReport.primaryMessage || 'Conteúdo bloqueado por motivos de segurança.',
      safetyReport,
    };
  }

  return { allowed: true, safetyReport };
}

export function sanitizeNonceToken(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(trimmed)) return undefined;
  return trimmed;
}

export function isLoopbackIp(rawIp: string | undefined): boolean {
  if (!rawIp) return false;
  const ip = rawIp.trim().toLowerCase();
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1' || ip === 'localhost';
}
