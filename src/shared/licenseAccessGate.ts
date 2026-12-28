import type { LicenseStatus, LicenseValidationResult } from './tenants.js';

export type LicenseGateCode =
  | 'EXEMPT'
  | 'SUPER_ADMIN'
  | 'LICENSE_ACTIVE'
  | 'LICENSE_REQUIRED'
  | 'INVALID_LICENSE_KEY'
  | 'PAID_LICENSE_REQUIRED'
  | 'LICENSE_GRACE_BLOCKED'
  | 'LICENSE_EXPIRED'
  | 'LICENSE_SUSPENDED';

export interface LicenseGatePolicy {
  strictMode: boolean;
  allowTrial: boolean;
  allowGrace: boolean;
}

export interface LicenseGateDecision {
  allowed: boolean;
  statusCode: 200 | 402;
  code: LicenseGateCode;
  effectiveStatus: LicenseStatus | 'ausente';
  reason: string;
}

export interface LicenseGateInput {
  pathname: string;
  method: string;
  isSuperAdmin: boolean;
  licenseKeyProvided: boolean;
  matchedTenantValidation: LicenseValidationResult | null;
  activeTenantValidation: LicenseValidationResult | null;
  policy: LicenseGatePolicy;
}

const EXACT_EXEMPT_PATHS = new Set<string>([
  '/api/health',
  '/api/ready',
  '/api/production/status',
  '/api/license-node/health',
  '/api/license-node/heartbeat',
  '/api/licenses/validate',
  '/api/tenants/provision',
  '/api/analytics/collect',
]);

const PREFIX_EXEMPT_PATHS: readonly string[] = [
  '/api/public/',
  '/api/auth/',
  '/api/admin/',
  '/api/billing/webhook/',
  '/api/pix/webhook/',
];

export function resolveLicenseGatePolicy(env: Record<string, string | undefined>): LicenseGatePolicy {
  const reqFlag = (env.LICENSE_REQUIRED || '').trim().toLowerCase();
  const isProd = (env.NODE_ENV || '').trim().toLowerCase() === 'production';
  const strictMode = reqFlag === 'true' || (isProd && reqFlag !== 'false');
  const allowTrial = (env.LICENSE_ALLOW_TRIAL || '').trim().toLowerCase() === 'true';
  const allowGrace = (env.LICENSE_ALLOW_GRACE || '').trim().toLowerCase() === 'true';

  return {
    strictMode,
    allowTrial,
    allowGrace,
  };
}

export function normalizeApiPathname(rawPath: string): string {
  const trimmed = rawPath.split('?')[0] || '/';
  const collapsed = trimmed.replace(/\/{2,}/g, '/');
  if (collapsed.length > 1 && collapsed.endsWith('/')) {
    return collapsed.slice(0, -1);
  }
  return collapsed;
}

export function isLicenseGateExemptPath(rawPathname: string, _method = 'GET'): boolean {
  const pathname = normalizeApiPathname(rawPathname);
  if (!pathname.startsWith('/api/')) {
    return true;
  }
  if (EXACT_EXEMPT_PATHS.has(pathname)) {
    return true;
  }
  return PREFIX_EXEMPT_PATHS.some((prefix) => pathname.startsWith(prefix));
}

export function evaluateLicenseGateAccess(input: LicenseGateInput): LicenseGateDecision {
  const pathname = normalizeApiPathname(input.pathname);

  if (isLicenseGateExemptPath(pathname, input.method)) {
    return {
      allowed: true,
      statusCode: 200,
      code: 'EXEMPT',
      effectiveStatus: input.activeTenantValidation?.effectiveStatus ?? 'ausente',
      reason: 'Rota pública ou operacional liberada pelo gateway de licenças.',
    };
  }

  if (input.isSuperAdmin) {
    return {
      allowed: true,
      statusCode: 200,
      code: 'SUPER_ADMIN',
      effectiveStatus: input.activeTenantValidation?.effectiveStatus ?? 'ativa',
      reason: 'Acesso administrativo autenticado liberado.',
    };
  }

  if (input.licenseKeyProvided) {
    if (!input.matchedTenantValidation) {
      return {
        allowed: false,
        statusCode: 402,
        code: 'INVALID_LICENSE_KEY',
        effectiveStatus: 'ausente',
        reason: 'Chave de licença inválida ou não encontrada. Verifique sua assinatura ativa.',
      };
    }
  }

  const target = input.licenseKeyProvided
    ? input.matchedTenantValidation
    : input.activeTenantValidation;

  if (!target) {
    return {
      allowed: false,
      statusCode: 402,
      code: 'LICENSE_REQUIRED',
      effectiveStatus: 'ausente',
      reason: 'Acesso bloqueado: é necessário possuir uma licença ativa e paga para carregar o ZapSaaSPro.',
    };
  }

  if (!target.allowed) {
    if (target.effectiveStatus === 'suspensa') {
      return {
        allowed: false,
        statusCode: 402,
        code: 'LICENSE_SUSPENDED',
        effectiveStatus: 'suspensa',
        reason: target.reason || 'Licença suspensa pela administração. Regularize para voltar a acessar.',
      };
    }
    return {
      allowed: false,
      statusCode: 402,
      code: 'LICENSE_EXPIRED',
      effectiveStatus: 'expirada',
      reason: target.reason || 'Licença expirada. Renove sua assinatura para continuar usando o sistema.',
    };
  }

  if (input.policy.strictMode) {
    if (target.effectiveStatus === 'trial' && !input.policy.allowTrial) {
      return {
        allowed: false,
        statusCode: 402,
        code: 'PAID_LICENSE_REQUIRED',
        effectiveStatus: 'trial',
        reason:
          'Acesso restrito a clientes com licença comercial paga e ativa. Ative um plano para liberar o sistema.',
      };
    }
    if (target.effectiveStatus === 'carencia' && !input.policy.allowGrace) {
      return {
        allowed: false,
        statusCode: 402,
        code: 'LICENSE_GRACE_BLOCKED',
        effectiveStatus: 'carencia',
        reason:
          'Licença vencida fora do período liberado. Renove o pagamento para desbloquear o acesso.',
      };
    }
  }

  return {
    allowed: true,
    statusCode: 200,
    code: 'LICENSE_ACTIVE',
    effectiveStatus: target.effectiveStatus,
    reason: target.reason,
  };
}
