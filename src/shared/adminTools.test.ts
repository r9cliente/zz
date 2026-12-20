import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBillingTransactionsCsv,
  buildTenantsCsv,
  computeTenantFleetAlerts,
  escapeCsvCell,
  evaluateAdminDiagnostics,
  filterAndSortTenants,
  planBulkLicenseOperation,
  selectOldBackupsForPrune,
  validateBulkLicenseInput,
  validateSelectedTenantBulkInput,
} from './adminTools';
import { evaluateLicenseStatus, type TenantRecord } from './tenants';

function makeTenant(
  id: string,
  overrides: Partial<TenantRecord> = {},
): TenantRecord {
  const nowIso = '2026-12-15T12:00:00.000Z';
  return {
    id,
    slug: `empresa-${id}`,
    companyName: `Empresa ${id}`,
    ownerName: `Admin ${id}`,
    ownerEmail: `${id}@empresa.test`,
    ownerPhone: '+5511999990000',
    nicheId: 'ecommerce',
    planId: 'pro',
    licenseKey: `ZAP-PRO-${id}-9999`,
    licenseStatus: 'ativa',
    graceHours: 48,
    createdAt: nowIso,
    expiresAt: '2027-01-15T12:00:00.000Z',
    telemetry: {
      messagesText: 50,
      audiosProcessed: 4,
      imagesProcessed: 2,
      leadsTotal: 10,
      activeSessions: 1,
      aiRepliesCount: 25,
      avgLatencyMs: 210,
      uptimePercent: 99.9,
      lastHeartbeatAt: nowIso,
      agentVersion: '3.2.0',
    },
    ...overrides,
  };
}

test('escapeCsvCell and buildTenantsCsv neutralize spreadsheet formula injection and include UTF-8 BOM', () => {
  assert.equal(escapeCsvCell('=CMD|calc'), "'=CMD|calc");
  assert.equal(escapeCsvCell('+SUM(A1:A2)'), "'+SUM(A1:A2)");
  assert.equal(escapeCsvCell('Empresa, "SA"'), '"Empresa, ""SA"""');

  const csv = buildTenantsCsv([
    makeTenant('t1', { companyName: '=HYPERLINK("http://evil")' }),
  ]);
  assert.ok(csv.startsWith('\uFEFFID,Empresa,'));
  assert.ok(csv.includes('"\'=HYPERLINK(""http://evil"")"'));

  const billingCsv = buildBillingTransactionsCsv([
    {
      id: 'tx-1',
      tenantId: 't1',
      companyName: 'Loja Alfa',
      planId: 'pro',
      gateway: 'stripe',
      status: 'pago',
      grossAmountBRL: 297,
      gatewayFeeBRL: 11.88,
      commissionAmountBRL: 0,
      netAmountBRL: 285.12,
      billingCycleDays: 30,
      occurredAt: '2026-12-15T10:00:00.000Z',
      externalRef: 'pi_123',
    },
  ]);
  assert.ok(billingCsv.startsWith('\uFEFFID,Data,'));
  assert.ok(billingCsv.includes('Loja Alfa'));
});

test('validateBulkLicenseInput and planBulkLicenseOperation plan extend, reconcile, reactivate, and serial sync', () => {
  const now = new Date('2026-12-15T12:00:00.000Z');
  const tenants = [
    makeTenant('t1', { licenseStatus: 'ativa', expiresAt: '2026-12-01T12:00:00.000Z' }), // expired past grace
    makeTenant('t2', { licenseStatus: 'carencia', expiresAt: '2026-12-14T12:00:00.000Z' }),
    makeTenant('t3', { licenseStatus: 'ativa', expiresAt: '2027-01-15T12:00:00.000Z' }),
  ];

  const badInput = validateBulkLicenseInput({ action: 'extend_days', daysToAdd: 999 });
  assert.equal(badInput.valid, false);

  const reconcileInput = validateBulkLicenseInput({ action: 'reconcile_expired', dryRun: true });
  assert.equal(reconcileInput.valid, true);
  if (reconcileInput.valid) {
    const plan = planBulkLicenseOperation(tenants, reconcileInput.input, now);
    assert.equal(plan.changes.length, 1);
    assert.equal(plan.changes[0].tenantId, 't1');
    assert.equal(plan.changes[0].nextStatus, 'expirada');
  }

  const reactivateInput = validateBulkLicenseInput({ action: 'reactivate_grace', daysToAdd: 15 });
  assert.equal(reactivateInput.valid, true);
  if (reactivateInput.valid) {
    const plan = planBulkLicenseOperation(tenants, reactivateInput.input, now);
    assert.equal(plan.changes.length, 1);
    assert.equal(plan.changes[0].tenantId, 't2');
    assert.equal(plan.changes[0].nextStatus, 'ativa');
  }

  const serialInput = validateBulkLicenseInput({ action: 'ensure_install_serials' });
  assert.equal(serialInput.valid, true);
  if (serialInput.valid) {
    const plan = planBulkLicenseOperation(tenants, serialInput.input, now);
    assert.equal(plan.changes.length, 3);
    assert.ok(plan.changes.every((c) => Boolean(c.installSerialAssigned)));
  }
});

test('selectOldBackupsForPrune retains newest N backups and selects older ones for cleanup', () => {
  const backups = [
    { filename: 'b1.json', createdAt: '2026-12-10T10:00:00.000Z', createdBy: 'admin', sizeBytes: 100, sections: [] },
    { filename: 'b3.json', createdAt: '2026-12-15T10:00:00.000Z', createdBy: 'admin', sizeBytes: 100, sections: [] },
    { filename: 'b2.json', createdAt: '2026-12-12T10:00:00.000Z', createdBy: 'admin', sizeBytes: 100, sections: [] },
  ];
  const { keep, prune } = selectOldBackupsForPrune(backups, 2);
  assert.deepEqual(keep.map((b) => b.filename), ['b3.json', 'b2.json']);
  assert.deepEqual(prune.map((b) => b.filename), ['b1.json']);
});

test('evaluateAdminDiagnostics reports ok, warning, and critical overall status accurately', () => {
  const okDiag = evaluateAdminDiagnostics({
    maintenanceMode: false,
    geminiConfigured: true,
    whatsappConnected: true,
    licenseTunnelSubdomainConfigured: true,
    licenseNodeTokenConfigured: true,
    instaboxConfigured: true,
    vpsOnlineCount: 3,
    vpsTotalCount: 3,
    tenantsTotal: 7,
    expiredNeedingReconcile: 0,
    backupsCount: 2,
    dataDirBytes: 48_000,
  });
  assert.equal(okDiag.overallStatus, 'ok');

  const critDiag = evaluateAdminDiagnostics({
    maintenanceMode: true,
    geminiConfigured: false,
    whatsappConnected: false,
    licenseTunnelSubdomainConfigured: false,
    licenseNodeTokenConfigured: false,
    instaboxConfigured: false,
    vpsOnlineCount: 1,
    vpsTotalCount: 3,
    tenantsTotal: 7,
    expiredNeedingReconcile: 2,
    backupsCount: 0,
    dataDirBytes: 10_000,
  });
  assert.equal(critDiag.overallStatus, 'critical');
});

test('validateSelectedTenantBulkInput, extend_days recovery, fleet alerts, and filterAndSortTenants work accurately', () => {
  const now = new Date('2026-12-15T12:00:00.000Z');
  const bad = validateSelectedTenantBulkInput({ action: 'invalid', tenantIds: ['t1'] });
  assert.equal(bad.valid, false);
  const empty = validateSelectedTenantBulkInput({ action: 'renew_30', tenantIds: ['   '] });
  assert.equal(empty.valid, false);
  const good = validateSelectedTenantBulkInput({
    action: 'renew_30',
    tenantIds: ['t1', 't1', ' t2 '],
    force: true,
  });
  assert.equal(good.valid, true);
  if (good.valid) {
    assert.deepEqual(good.input.tenantIds, ['t1', 't2']);
    assert.equal(good.input.force, true);
  }

  const tExpired = makeTenant('exp', {
    licenseStatus: 'expirada',
    expiresAt: '2026-12-01T12:00:00.000Z',
    planId: 'starter',
  });
  const extInput = validateBulkLicenseInput({ action: 'extend_days', daysToAdd: 30 });
  assert.equal(extInput.valid, true);
  if (extInput.valid) {
    const plan = planBulkLicenseOperation([tExpired], extInput.input, now);
    assert.equal(plan.changes[0].nextStatus, 'ativa');
  }

  const tSoon = makeTenant('soon', {
    companyName: 'Alfa',
    expiresAt: '2026-12-19T12:00:00.000Z',
    planId: 'enterprise',
    telemetry: {
      messagesText: 75000,
      audiosProcessed: 10,
      imagesProcessed: 5,
      leadsTotal: 20,
      activeSessions: 2,
      aiRepliesCount: 100,
      avgLatencyMs: 250,
      uptimePercent: 99.8,
      lastHeartbeatAt: '2026-12-15T11:55:00.000Z',
      agentVersion: '3.2.0',
    },
  });
  const tOk = makeTenant('ok', {
    companyName: 'Zeta',
    expiresAt: '2027-02-01T12:00:00.000Z',
    planId: 'starter',
  });

  const alerts = computeTenantFleetAlerts([tExpired, tSoon, tOk], now);
  assert.equal(alerts.expiringSoonCount, 1);
  assert.equal(alerts.highQuotaCount, 1);
  assert.equal(alerts.attentionCount, 1);

  const entries = [tExpired, tSoon, tOk].map((tenant) => ({
    tenant,
    evalRes: evaluateLicenseStatus(tenant, now),
  }));
  assert.deepEqual(
    filterAndSortTenants(entries, { statusFilter: 'vencendo' }).map((e) => e.tenant.id),
    ['soon'],
  );
  assert.deepEqual(
    filterAndSortTenants(entries, { sortBy: 'mrr_desc' }).map((e) => e.tenant.id),
    ['soon', 'exp', 'ok'],
  );
  assert.deepEqual(
    filterAndSortTenants(entries, { sortBy: 'usage_desc' })[0].tenant.id,
    'soon',
  );
});
