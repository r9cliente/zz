import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  evaluateLicenseGateAccess,
  isLicenseGateExemptPath,
  normalizeApiPathname,
  resolveLicenseGatePolicy,
} from './licenseAccessGate.js';
import type { LicenseValidationResult } from './tenants.js';

const ACTIVE: LicenseValidationResult = {
  effectiveStatus: 'ativa',
  allowed: true,
  daysRemaining: 30,
  inGracePeriod: false,
  reason: 'Licença válida e operacional (30d restantes).',
};

const TRIAL: LicenseValidationResult = {
  effectiveStatus: 'trial',
  allowed: true,
  daysRemaining: 10,
  inGracePeriod: false,
  reason: 'Período de avaliação ativo (10d restantes).',
};

const GRACE: LicenseValidationResult = {
  effectiveStatus: 'carencia',
  allowed: true,
  daysRemaining: 0,
  inGracePeriod: true,
  reason: 'Licença vencida em carência.',
};

const EXPIRED: LicenseValidationResult = {
  effectiveStatus: 'expirada',
  allowed: false,
  daysRemaining: 0,
  inGracePeriod: false,
  reason: 'Licença expirada.',
};

const SUSPENDED: LicenseValidationResult = {
  effectiveStatus: 'suspensa',
  allowed: false,
  daysRemaining: 0,
  inGracePeriod: false,
  reason: 'Licença suspensa.',
};

describe('resolveLicenseGatePolicy', () => {
  it('enables strict mode in production by default and honors explicit overrides', () => {
    assert.deepEqual(resolveLicenseGatePolicy({ NODE_ENV: 'production' }), {
      strictMode: true,
      allowTrial: false,
      allowGrace: false,
    });
    assert.deepEqual(resolveLicenseGatePolicy({ NODE_ENV: 'development', LICENSE_REQUIRED: 'true' }), {
      strictMode: true,
      allowTrial: false,
      allowGrace: false,
    });
    assert.deepEqual(resolveLicenseGatePolicy({ NODE_ENV: 'production', LICENSE_REQUIRED: 'false' }), {
      strictMode: false,
      allowTrial: false,
      allowGrace: false,
    });
    assert.deepEqual(
      resolveLicenseGatePolicy({
        LICENSE_REQUIRED: 'true',
        LICENSE_ALLOW_TRIAL: 'true',
        LICENSE_ALLOW_GRACE: 'true',
      }),
      { strictMode: true, allowTrial: true, allowGrace: true },
    );
  });
});

describe('isLicenseGateExemptPath', () => {
  it('allows SPA shell, health, license validation, billing webhooks, and admin auth routes', () => {
    assert.equal(isLicenseGateExemptPath('/'), true);
    assert.equal(isLicenseGateExemptPath('/app'), true);
    assert.equal(isLicenseGateExemptPath('/api/health'), true);
    assert.equal(isLicenseGateExemptPath('/api/licenses/validate'), true);
    assert.equal(isLicenseGateExemptPath('/api/public/installer-channel'), true);
    assert.equal(isLicenseGateExemptPath('/api/public/installer-online/zip'), true);
    assert.equal(isLicenseGateExemptPath('/api/billing/webhook/stripe'), true);
    assert.equal(isLicenseGateExemptPath('/api/pix/webhook/abc'), true);
    assert.equal(isLicenseGateExemptPath('/api/admin/overview'), true);
  });

  it('protects operational API routes including CRM, chat, agents, webhooks config, and state', () => {
    assert.equal(isLicenseGateExemptPath('/api/state'), false);
    assert.equal(isLicenseGateExemptPath('/api/leads'), false);
    assert.equal(isLicenseGateExemptPath('/api/webhooks'), false);
    assert.equal(isLicenseGateExemptPath('/api/conversations'), false);
    assert.equal(isLicenseGateExemptPath('/api/whatsapp/connect'), false);
    assert.equal(normalizeApiPathname('/api//state/'), '/api/state');
  });
});

describe('evaluateLicenseGateAccess', () => {
  const strictPolicy = { strictMode: true, allowTrial: false, allowGrace: false };
  const devPolicy = { strictMode: false, allowTrial: false, allowGrace: false };

  it('blocks missing, invalid key, trial, grace, expired, and suspended licenses in strict mode', () => {
    assert.equal(
      evaluateLicenseGateAccess({
        pathname: '/api/state',
        method: 'GET',
        isSuperAdmin: false,
        licenseKeyProvided: false,
        matchedTenantValidation: null,
        activeTenantValidation: null,
        policy: strictPolicy,
      }).statusCode,
      402,
    );

    const badKey = evaluateLicenseGateAccess({
      pathname: '/api/leads',
      method: 'GET',
      isSuperAdmin: false,
      licenseKeyProvided: true,
      matchedTenantValidation: null,
      activeTenantValidation: ACTIVE,
      policy: strictPolicy,
    });
    assert.equal(badKey.allowed, false);
    assert.equal(badKey.code, 'INVALID_LICENSE_KEY');

    const trialRes = evaluateLicenseGateAccess({
      pathname: '/api/leads',
      method: 'GET',
      isSuperAdmin: false,
      licenseKeyProvided: false,
      matchedTenantValidation: null,
      activeTenantValidation: TRIAL,
      policy: strictPolicy,
    });
    assert.equal(trialRes.allowed, false);
    assert.equal(trialRes.code, 'PAID_LICENSE_REQUIRED');

    const graceRes = evaluateLicenseGateAccess({
      pathname: '/api/leads',
      method: 'GET',
      isSuperAdmin: false,
      licenseKeyProvided: false,
      matchedTenantValidation: null,
      activeTenantValidation: GRACE,
      policy: strictPolicy,
    });
    assert.equal(graceRes.allowed, false);
    assert.equal(graceRes.code, 'LICENSE_GRACE_BLOCKED');

    const expiredRes = evaluateLicenseGateAccess({
      pathname: '/api/leads',
      method: 'GET',
      isSuperAdmin: false,
      licenseKeyProvided: false,
      matchedTenantValidation: null,
      activeTenantValidation: EXPIRED,
      policy: devPolicy,
    });
    assert.equal(expiredRes.allowed, false);
    assert.equal(expiredRes.code, 'LICENSE_EXPIRED');

    const suspendedRes = evaluateLicenseGateAccess({
      pathname: '/api/leads',
      method: 'GET',
      isSuperAdmin: false,
      licenseKeyProvided: false,
      matchedTenantValidation: null,
      activeTenantValidation: SUSPENDED,
      policy: devPolicy,
    });
    assert.equal(suspendedRes.allowed, false);
    assert.equal(suspendedRes.code, 'LICENSE_SUSPENDED');
  });

  it('allows active paid licenses and verified Super Admin in strict mode', () => {
    const okPaid = evaluateLicenseGateAccess({
      pathname: '/api/leads',
      method: 'GET',
      isSuperAdmin: false,
      licenseKeyProvided: true,
      matchedTenantValidation: ACTIVE,
      activeTenantValidation: EXPIRED,
      policy: strictPolicy,
    });
    assert.equal(okPaid.allowed, true);
    assert.equal(okPaid.code, 'LICENSE_ACTIVE');

    const okAdmin = evaluateLicenseGateAccess({
      pathname: '/api/state',
      method: 'GET',
      isSuperAdmin: true,
      licenseKeyProvided: false,
      matchedTenantValidation: null,
      activeTenantValidation: EXPIRED,
      policy: strictPolicy,
    });
    assert.equal(okAdmin.allowed, true);
    assert.equal(okAdmin.code, 'SUPER_ADMIN');
  });

  it('allows trial/grace in non-strict dev preview while still blocking expired/suspended', () => {
    const graceDev = evaluateLicenseGateAccess({
      pathname: '/api/state',
      method: 'GET',
      isSuperAdmin: false,
      licenseKeyProvided: false,
      matchedTenantValidation: null,
      activeTenantValidation: GRACE,
      policy: devPolicy,
    });
    assert.equal(graceDev.allowed, true);
    assert.equal(graceDev.code, 'LICENSE_ACTIVE');
  });
});
