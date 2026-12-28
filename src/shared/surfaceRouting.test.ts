import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANONICAL_SUPER_ADMIN_PATH,
  isSuperAdminPath,
  normalizePathname,
  resolveAdminGateState,
  shouldShowTenantInspectionBar,
} from './surfaceRouting';

test('normalizePathname normalizes slashes cleanly', () => {
  assert.equal(normalizePathname(''), '/');
  assert.equal(normalizePathname('superadmin'), '/superadmin');
  assert.equal(normalizePathname('/superadmin/'), '/superadmin');
  assert.equal(normalizePathname('/'), '/');
});

test('isSuperAdminPath recognizes canonical and legacy admin routes only', () => {
  assert.equal(CANONICAL_SUPER_ADMIN_PATH, '/superadmin');
  assert.equal(isSuperAdminPath('/superadmin'), true);
  assert.equal(isSuperAdminPath('/superadmin/crm'), true);
  assert.equal(isSuperAdminPath('/super-admin'), true);
  assert.equal(isSuperAdminPath('/admin'), true);
  assert.equal(isSuperAdminPath('/admin/tenants'), true);

  assert.equal(isSuperAdminPath('/dashboard'), false);
  assert.equal(isSuperAdminPath('/administrador'), false);
  assert.equal(isSuperAdminPath('/app'), false);
  assert.equal(isSuperAdminPath('/crm'), false);
});

test('resolveAdminGateState enforces strict auth and server authorization checks', () => {
  assert.equal(
    resolveAdminGateState({
      authReady: false,
      hasUser: false,
      isSuperAdmin: false,
      adminAuthorized: false,
      syncingAdminState: false,
    }),
    'loading',
  );

  assert.equal(
    resolveAdminGateState({
      authReady: true,
      hasUser: false,
      isSuperAdmin: false,
      adminAuthorized: false,
      syncingAdminState: false,
    }),
    'login',
  );

  assert.equal(
    resolveAdminGateState({
      authReady: true,
      hasUser: true,
      isSuperAdmin: false,
      adminAuthorized: false,
      syncingAdminState: false,
    }),
    'denied',
  );

  assert.equal(
    resolveAdminGateState({
      authReady: true,
      hasUser: true,
      isSuperAdmin: true,
      adminAuthorized: false,
      syncingAdminState: true,
    }),
    'loading',
  );

  assert.equal(
    resolveAdminGateState({
      authReady: true,
      hasUser: true,
      isSuperAdmin: true,
      adminAuthorized: false,
      syncingAdminState: false,
    }),
    'denied',
  );

  assert.equal(
    resolveAdminGateState({
      authReady: true,
      hasUser: true,
      isSuperAdmin: true,
      adminAuthorized: true,
      syncingAdminState: false,
    }),
    'allowed',
  );
});

test('shouldShowTenantInspectionBar only appears for authorized Super Admin inside tenant workspace', () => {
  assert.equal(
    shouldShowTenantInspectionBar({
      surface: 'workspace',
      isSuperAdmin: true,
      adminAuthorized: true,
    }),
    true,
  );
  assert.equal(
    shouldShowTenantInspectionBar({
      surface: 'super_admin',
      isSuperAdmin: true,
      adminAuthorized: true,
    }),
    false,
  );
  assert.equal(
    shouldShowTenantInspectionBar({
      surface: 'workspace',
      isSuperAdmin: false,
      adminAuthorized: false,
    }),
    false,
  );
  assert.equal(
    shouldShowTenantInspectionBar({
      surface: 'workspace',
      isSuperAdmin: true,
      adminAuthorized: false,
    }),
    false,
  );
});
