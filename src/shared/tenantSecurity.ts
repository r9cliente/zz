import type { TenantRecord } from './tenants.js';
import type { SupabasePublicConfig } from './tenantInstaller.js';

export interface TenantAccessCheckInput {
  isSuperAdmin: boolean;
  activeTenantId: string;
  targetTenantId: string | undefined;
  callerEmail?: string | null;
  callerEmailVerified?: boolean;
  targetOwnerEmail?: string | null;
  enforceExplicitAuth?: boolean;
}

export function canCallerAccessTenant(input: TenantAccessCheckInput): boolean {
  const target = (input.targetTenantId ?? '').trim();
  if (!target) return false;
  if (input.isSuperAdmin) return true;

  const callerEmail = (input.callerEmail ?? '').trim().toLowerCase();
  const ownerEmail = (input.targetOwnerEmail ?? '').trim().toLowerCase();
  const hasVerifiedOwnerMatch =
    Boolean(input.callerEmailVerified) && Boolean(callerEmail) && Boolean(ownerEmail) && callerEmail === ownerEmail;

  if (input.enforceExplicitAuth) {
    return hasVerifiedOwnerMatch;
  }

  if (hasVerifiedOwnerMatch) return true;
  return target === input.activeTenantId;
}

export interface PublicTenantLicenseSummary {
  id: string;
  slug: string;
  companyName: string;
  nicheId: TenantRecord['nicheId'];
  planId: TenantRecord['planId'];
  licenseStatus: TenantRecord['licenseStatus'];
  expiresAt: string;
  graceHours: number;
}

export interface PublicTenantHeartbeatSummary extends PublicTenantLicenseSummary {
  telemetry: TenantRecord['telemetry'];
}

export function sanitizePublicLicenseValidationTenant(
  tenant: TenantRecord,
  isSuperAdmin: boolean,
): TenantRecord | PublicTenantLicenseSummary {
  if (isSuperAdmin) return tenant;
  return {
    id: tenant.id,
    slug: tenant.slug,
    companyName: tenant.companyName,
    nicheId: tenant.nicheId,
    planId: tenant.planId,
    licenseStatus: tenant.licenseStatus,
    expiresAt: tenant.expiresAt,
    graceHours: tenant.graceHours,
  };
}

export function sanitizeHeartbeatTenantResponse(
  tenant: TenantRecord,
  isSuperAdmin: boolean,
): TenantRecord | PublicTenantHeartbeatSummary {
  if (isSuperAdmin) return tenant;
  return {
    id: tenant.id,
    slug: tenant.slug,
    companyName: tenant.companyName,
    nicheId: tenant.nicheId,
    planId: tenant.planId,
    licenseStatus: tenant.licenseStatus,
    expiresAt: tenant.expiresAt,
    graceHours: tenant.graceHours,
    telemetry: tenant.telemetry,
  };
}

export function sanitizeSupabaseConfigForCaller(
  config: SupabasePublicConfig,
  isSuperAdmin: boolean,
): SupabasePublicConfig {
  if (isSuperAdmin) return config;
  return {
    projectUrl: '',
    anonKeyConfigured: false,
    serviceRoleConfigured: false,
    anonKeyMasked: '',
    autoSyncTenants: false,
    rlsEnabled: true,
  };
}

export type HeartbeatTargetResolution =
  | { ok: true; tenant: TenantRecord }
  | { ok: false; status: 401 | 403 | 404; error: string };

export function resolveHeartbeatTarget(input: {
  tenants: TenantRecord[];
  activeTenantId: string;
  isSuperAdmin: boolean;
  requestedTenantId?: string;
  requestedLicenseKey?: string;
}): HeartbeatTargetResolution {
  const reqId = (input.requestedTenantId ?? '').trim();
  const reqKey = (input.requestedLicenseKey ?? '').trim().toUpperCase();
  const activeTenant =
    input.tenants.find((t) => t.id === input.activeTenantId) ?? input.tenants[0];

  if (input.isSuperAdmin) {
    const matched =
      (reqId ? input.tenants.find((t) => t.id === reqId) : undefined) ??
      (reqKey ? input.tenants.find((t) => t.licenseKey.toUpperCase() === reqKey) : undefined) ??
      activeTenant;
    if (!matched) {
      return { ok: false, status: 404, error: 'Tenant não encontrado.' };
    }
    return { ok: true, tenant: matched };
  }

  if (reqKey) {
    const byKey = input.tenants.find((t) => t.licenseKey.toUpperCase() === reqKey);
    if (!byKey) {
      return { ok: false, status: 401, error: 'Chave de licença inválida para envio de heartbeat.' };
    }
    if (reqId && byKey.id !== reqId) {
      return {
        ok: false,
        status: 403,
        error: 'A chave de licença informada não pertence ao tenant solicitado.',
      };
    }
    return { ok: true, tenant: byKey };
  }

  if (reqId && reqId !== input.activeTenantId) {
    return {
      ok: false,
      status: 403,
      error: 'Sem permissão para consultar ou registrar telemetria de outro tenant.',
    };
  }

  if (!activeTenant) {
    return { ok: false, status: 404, error: 'Tenant ativo não encontrado.' };
  }
  return { ok: true, tenant: activeTenant };
}
