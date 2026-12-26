import assert from 'node:assert/strict';
import test from 'node:test';
import type { TenantRecord } from './tenants.js';
import type { SupabasePublicConfig } from './tenantInstaller.js';
import {
  canCallerAccessTenant,
  resolveHeartbeatTarget,
  sanitizeHeartbeatTenantResponse,
  sanitizePublicLicenseValidationTenant,
  sanitizeSupabaseConfigForCaller,
} from './tenantSecurity.js';

function makeTenant(overrides: Partial<TenantRecord> = {}): TenantRecord {
  return {
    id: 'tenant-alpha',
    slug: 'clinica-alpha',
    companyName: 'Clínica Alpha',
    ownerName: 'Dra. Ana',
    ownerEmail: 'ana@alpha.med.br',
    ownerPhone: '+55 11 99999-1111',
    partnerCode: 'AGENCIA20',
    nicheId: 'clinica',
    planId: 'pro',
    licenseKey: 'ZAP-ALPHA-1111-2222',
    licenseStatus: 'ativa',
    graceHours: 72,
    createdAt: '2026-10-01T00:00:00.000Z',
    expiresAt: '2027-01-01T00:00:00.000Z',
    aiKeys: [
      {
        id: 'key-1',
        tenantId: 'tenant-alpha',
        providerId: 'gemini',
        label: 'Gemini Principal',
        maskedKey: 'AIza...9999',
        model: 'gemini-4-hydrogen',
        role: 'geral',
        enabled: true,
        isDefault: true,
        priority: 1,
        createdAt: '2026-10-01T00:00:00.000Z',
      },
    ],
    webhooks: [
      {
        id: 'wh-1',
        tenantId: 'tenant-alpha',
        name: 'CRM Interno',
        targetSystem: 'custom_api',
        url: 'https://crm.alpha.med.br/hook',
        events: ['lead.created'],
        headers: [],
        maskedSecret: 'whsec_****abcd',
        enabled: true,
        createdAt: '2026-10-01T00:00:00.000Z',
        successCount: 5,
        failureCount: 0,
      },
    ],
    telemetry: {
      messagesText: 120,
      audiosProcessed: 15,
      imagesProcessed: 5,
      leadsTotal: 30,
      activeSessions: 1,
      aiRepliesCount: 80,
      avgLatencyMs: 420,
      uptimePercent: 99.9,
      lastHeartbeatAt: '2026-12-10T10:00:00.000Z',
      agentVersion: '2.5.0',
    },
    ...overrides,
  };
}

test('canCallerAccessTenant blocks cross-tenant access for non-admins and allows own tenant or Super Admin', () => {
  assert.equal(
    canCallerAccessTenant({
      isSuperAdmin: false,
      activeTenantId: 'tenant-alpha',
      targetTenantId: 'tenant-alpha',
    }),
    true,
  );
  assert.equal(
    canCallerAccessTenant({
      isSuperAdmin: false,
      activeTenantId: 'tenant-alpha',
      targetTenantId: 'tenant-beta',
    }),
    false,
  );
  assert.equal(
    canCallerAccessTenant({
      isSuperAdmin: true,
      activeTenantId: 'tenant-alpha',
      targetTenantId: 'tenant-beta',
    }),
    true,
  );
  assert.equal(
    canCallerAccessTenant({
      isSuperAdmin: true,
      activeTenantId: 'tenant-alpha',
      targetTenantId: '   ',
    }),
    false,
  );
});

test('canCallerAccessTenant enforces verified owner email in strict multi-tenant mode', () => {
  // Strict mode blocks anonymous callers even on activeTenantId
  assert.equal(
    canCallerAccessTenant({
      isSuperAdmin: false,
      activeTenantId: 'tenant-alpha',
      targetTenantId: 'tenant-alpha',
      targetOwnerEmail: 'ana@alpha.med.br',
      enforceExplicitAuth: true,
    }),
    false,
  );
  // Strict mode blocks unverified matching email
  assert.equal(
    canCallerAccessTenant({
      isSuperAdmin: false,
      activeTenantId: 'tenant-alpha',
      targetTenantId: 'tenant-alpha',
      callerEmail: 'ana@alpha.med.br',
      callerEmailVerified: false,
      targetOwnerEmail: 'ana@alpha.med.br',
      enforceExplicitAuth: true,
    }),
    false,
  );
  // Strict mode blocks verified different email
  assert.equal(
    canCallerAccessTenant({
      isSuperAdmin: false,
      activeTenantId: 'tenant-alpha',
      targetTenantId: 'tenant-alpha',
      callerEmail: 'intruder@evil.test',
      callerEmailVerified: true,
      targetOwnerEmail: 'ana@alpha.med.br',
      enforceExplicitAuth: true,
    }),
    false,
  );
  // Strict mode allows verified owner email (case-insensitive)
  assert.equal(
    canCallerAccessTenant({
      isSuperAdmin: false,
      activeTenantId: 'tenant-other',
      targetTenantId: 'tenant-alpha',
      callerEmail: 'ANA@alpha.med.br',
      callerEmailVerified: true,
      targetOwnerEmail: 'ana@alpha.med.br',
      enforceExplicitAuth: true,
    }),
    true,
  );
  // Strict mode still allows Super Admin unconditionally
  assert.equal(
    canCallerAccessTenant({
      isSuperAdmin: true,
      activeTenantId: 'tenant-other',
      targetTenantId: 'tenant-alpha',
      targetOwnerEmail: 'ana@alpha.med.br',
      enforceExplicitAuth: true,
    }),
    true,
  );
});

test('sanitizePublicLicenseValidationTenant strips PII, keys, webhooks and licenseKey for non-admin callers', () => {
  const tenant = makeTenant();
  const publicView = sanitizePublicLicenseValidationTenant(tenant, false) as unknown as Record<
    string,
    unknown
  >;

  assert.equal(publicView.id, 'tenant-alpha');
  assert.equal(publicView.companyName, 'Clínica Alpha');
  assert.equal(publicView.planId, 'pro');
  assert.equal(publicView.licenseStatus, 'ativa');
  assert.equal('licenseKey' in publicView, false);
  assert.equal('ownerEmail' in publicView, false);
  assert.equal('ownerPhone' in publicView, false);
  assert.equal('ownerName' in publicView, false);
  assert.equal('partnerCode' in publicView, false);
  assert.equal('aiKeys' in publicView, false);
  assert.equal('webhooks' in publicView, false);

  const adminView = sanitizePublicLicenseValidationTenant(tenant, true) as TenantRecord;
  assert.equal(adminView.ownerEmail, 'ana@alpha.med.br');
  assert.equal(adminView.licenseKey, 'ZAP-ALPHA-1111-2222');
});

test('sanitizeHeartbeatTenantResponse never exposes licenseKey, PII, keys or webhooks to non-admins', () => {
  const tenant = makeTenant();
  const sanitized = sanitizeHeartbeatTenantResponse(tenant, false) as unknown as Record<
    string,
    unknown
  >;

  assert.equal(sanitized.id, 'tenant-alpha');
  assert.ok(sanitized.telemetry);
  assert.equal('licenseKey' in sanitized, false);
  assert.equal('ownerEmail' in sanitized, false);
  assert.equal('ownerPhone' in sanitized, false);
  assert.equal('aiKeys' in sanitized, false);
  assert.equal('webhooks' in sanitized, false);
});

test('resolveHeartbeatTarget blocks cross-tenant probing without matching licenseKey', () => {
  const alpha = makeTenant({ id: 'tenant-alpha', licenseKey: 'ZAP-ALPHA-1111-2222' });
  const beta = makeTenant({
    id: 'tenant-beta',
    slug: 'escritorio-beta',
    companyName: 'Escritório Beta',
    licenseKey: 'ZAP-BETA-3333-4444',
  });
  const tenants = [alpha, beta];

  // Non-admin trying to probe another tenant by tenantId only -> 403
  const crossProbe = resolveHeartbeatTarget({
    tenants,
    activeTenantId: 'tenant-alpha',
    isSuperAdmin: false,
    requestedTenantId: 'tenant-beta',
  });
  assert.equal(crossProbe.ok, false);
  if (!crossProbe.ok) assert.equal(crossProbe.status, 403);

  // Non-admin sending mismatched tenantId + licenseKey -> 403
  const mismatch = resolveHeartbeatTarget({
    tenants,
    activeTenantId: 'tenant-alpha',
    isSuperAdmin: false,
    requestedTenantId: 'tenant-beta',
    requestedLicenseKey: 'ZAP-ALPHA-1111-2222',
  });
  assert.equal(mismatch.ok, false);
  if (!mismatch.ok) assert.equal(mismatch.status, 403);

  // Non-admin sending invalid licenseKey -> 401
  const badKey = resolveHeartbeatTarget({
    tenants,
    activeTenantId: 'tenant-alpha',
    isSuperAdmin: false,
    requestedLicenseKey: 'ZAP-FAKE-0000-0000',
  });
  assert.equal(badKey.ok, false);
  if (!badKey.ok) assert.equal(badKey.status, 401);

  // Desktop agent authenticating with its own valid licenseKey -> ok
  const validAgent = resolveHeartbeatTarget({
    tenants,
    activeTenantId: 'tenant-alpha',
    isSuperAdmin: false,
    requestedTenantId: 'tenant-beta',
    requestedLicenseKey: 'ZAP-BETA-3333-4444',
  });
  assert.equal(validAgent.ok, true);
  if (validAgent.ok) assert.equal(validAgent.tenant.id, 'tenant-beta');

  // Super Admin can trigger heartbeat for any tenantId -> ok
  const adminHeartbeat = resolveHeartbeatTarget({
    tenants,
    activeTenantId: 'tenant-alpha',
    isSuperAdmin: true,
    requestedTenantId: 'tenant-beta',
  });
  assert.equal(adminHeartbeat.ok, true);
  if (adminHeartbeat.ok) assert.equal(adminHeartbeat.tenant.id, 'tenant-beta');
});

test('sanitizeSupabaseConfigForCaller redacts Super Admin infrastructure metadata for regular tenants', () => {
  const realCfg: SupabasePublicConfig = {
    projectUrl: 'https://secretproj.supabase.co',
    anonKeyConfigured: true,
    serviceRoleConfigured: true,
    anonKeyMasked: 'eyJhbGci...9988',
    autoSyncTenants: true,
    rlsEnabled: true,
    lastTestMessage: 'OK',
  };

  const tenantView = sanitizeSupabaseConfigForCaller(realCfg, false);
  assert.equal(tenantView.projectUrl, '');
  assert.equal(tenantView.anonKeyConfigured, false);
  assert.equal(tenantView.serviceRoleConfigured, false);
  assert.equal(tenantView.anonKeyMasked, '');
  assert.equal(tenantView.lastTestMessage, undefined);

  const adminView = sanitizeSupabaseConfigForCaller(realCfg, true);
  assert.equal(adminView.projectUrl, 'https://secretproj.supabase.co');
  assert.equal(adminView.serviceRoleConfigured, true);
});
