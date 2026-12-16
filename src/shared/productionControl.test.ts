import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultProductionControlConfig,
  evaluateKillSwitchBlock,
  evaluateProductionReadiness,
  isOriginAllowedByProductionPolicy,
  shouldBlockRequestForMaintenance,
  validateOriginUrl,
  validateProductionControlPatch,
} from './productionControl';

test('validateOriginUrl accepts valid HTTPS origins and blocks wildcards, credentials, and unsafe schemes', () => {
  assert.deepEqual(validateOriginUrl('https://app.minhaempresa.com.br/'), {
    valid: true,
    origin: 'https://app.minhaempresa.com.br',
  });
  assert.deepEqual(validateOriginUrl('app.minhaempresa.com.br'), {
    valid: true,
    origin: 'https://app.minhaempresa.com.br',
  });
  assert.equal(validateOriginUrl('*').valid, false);
  assert.equal(validateOriginUrl('https://*.empresa.com').valid, false);
  assert.equal(validateOriginUrl('http://app.empresa.com').valid, false);
  assert.equal(validateOriginUrl('https://user:pass@app.empresa.com').valid, false);
  assert.equal(validateOriginUrl('http://localhost:3000', { allowLocalhost: false }).valid, false);
  assert.deepEqual(validateOriginUrl('http://localhost:3000', { allowLocalhost: true }), {
    valid: true,
    origin: 'http://localhost:3000',
  });
});

test('validateProductionControlPatch validates ranges, domains, announcements, and tracks changed fields', () => {
  const base = createDefaultProductionControlConfig('2026-12-15T20:00:00.000Z');

  const ok = validateProductionControlPatch(
    base,
    {
      stage: 'staging',
      primaryDomain: 'https://staging.zapsaas.com.br',
      apiRateLimitPerMinute: 300,
      allowedCorsOrigins: ['https://painel.zapsaas.com.br'],
      announcementEnabled: true,
      announcementSeverity: 'warning',
      announcementText: 'Janela de atualização hoje às 23h.',
    },
    'admin@zapsaas.com.br',
  );
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.next.stage, 'staging');
    assert.equal(ok.next.primaryDomain, 'https://staging.zapsaas.com.br');
    assert.equal(ok.next.apiRateLimitPerMinute, 300);
    assert.ok(ok.changedFields.includes('stage'));
    assert.ok(ok.changedFields.includes('primaryDomain'));
  }

  // Rejects wildcard CORS
  const badCors = validateProductionControlPatch(base, {
    allowedCorsOrigins: ['*'],
  });
  assert.equal(badCors.valid, false);

  // Rejects enabled announcement with empty text
  const badAnnouncement = validateProductionControlPatch(base, {
    announcementEnabled: true,
    announcementText: '',
  });
  assert.equal(badAnnouncement.valid, false);

  // Rejects out-of-range rate limit
  const badRate = validateProductionControlPatch(base, {
    apiRateLimitPerMinute: 5,
  });
  assert.equal(badRate.valid, false);
});

test('shouldBlockRequestForMaintenance pauses tenant APIs while never locking out Super Admin, auth, health, or license routes', () => {
  assert.equal(shouldBlockRequestForMaintenance('/api/state', { maintenanceMode: false }, false), false);
  assert.equal(shouldBlockRequestForMaintenance('/api/state', { maintenanceMode: true }, false), true);
  assert.equal(shouldBlockRequestForMaintenance('/api/leads', { maintenanceMode: true }, false), true);
  assert.equal(shouldBlockRequestForMaintenance('/api/state', { maintenanceMode: true }, true), false);
  assert.equal(shouldBlockRequestForMaintenance('/api/admin/production/state', { maintenanceMode: true }, false), false);
  assert.equal(shouldBlockRequestForMaintenance('/api/health', { maintenanceMode: true }, false), false);
  assert.equal(shouldBlockRequestForMaintenance('/api/production/status', { maintenanceMode: true }, false), false);
  assert.equal(shouldBlockRequestForMaintenance('/api/licenses/validate', { maintenanceMode: true }, false), false);
  assert.equal(shouldBlockRequestForMaintenance('/api/auth/session', { maintenanceMode: true }, false), false);
  assert.equal(shouldBlockRequestForMaintenance('/dashboard', { maintenanceMode: true }, false), false);
});

test('evaluateKillSwitchBlock enforces subsystem toggles accurately', () => {
  const cfg = createDefaultProductionControlConfig();
  cfg.allowNewTenantSignups = false;
  cfg.allowWhatsappDispatch = false;
  cfg.allowPublicVisualSearch = false;

  assert.equal(
    evaluateKillSwitchBlock('POST', '/api/tenants/provision', cfg, false)?.subsystem,
    'allowNewTenantSignups',
  );
  assert.equal(evaluateKillSwitchBlock('POST', '/api/tenants/provision', cfg, true), null);
  assert.equal(
    evaluateKillSwitchBlock('POST', '/api/whatsapp/send', cfg, false)?.subsystem,
    'allowWhatsappDispatch',
  );
  assert.equal(
    evaluateKillSwitchBlock('POST', '/api/ecommerce/visual-search', cfg, false)?.subsystem,
    'allowPublicVisualSearch',
  );
});

test('isOriginAllowedByProductionPolicy enforces strict exact origin allowlist', () => {
  const cfg = {
    primaryDomain: 'https://app.empresa.com.br',
    apiDomain: 'https://api.empresa.com.br',
    allowedCorsOrigins: ['https://painel.parceiro.com.br'],
  };
  assert.equal(isOriginAllowedByProductionPolicy('https://app.empresa.com.br', cfg), 'https://app.empresa.com.br');
  assert.equal(isOriginAllowedByProductionPolicy('https://painel.parceiro.com.br', cfg), 'https://painel.parceiro.com.br');
  assert.equal(isOriginAllowedByProductionPolicy('https://evil.com', cfg), null);
  assert.equal(isOriginAllowedByProductionPolicy('*', cfg), null);
});

test('evaluateProductionReadiness scores ready vs maintenance/missing-config states cleanly', () => {
  const readyConfig = createDefaultProductionControlConfig();
  readyConfig.primaryDomain = 'https://app.empresa.com.br';

  const readyReport = evaluateProductionReadiness({
    config: readyConfig,
    geminiConfigured: true,
    licenseTunnelSubdomainConfigured: true,
    licenseNodeTokenConfigured: true,
    anyGatewayEnabled: true,
    backupsCount: 2,
    lastBackupAt: '2026-12-15T20:00:00.000Z',
  });
  assert.equal(readyReport.grade, 'pronto');
  assert.equal(readyReport.score, 100);
  assert.equal(readyReport.criticalCount, 0);

  const maintConfig = createDefaultProductionControlConfig();
  maintConfig.maintenanceMode = true;
  maintConfig.allowWhatsappDispatch = false;
  const maintReport = evaluateProductionReadiness({
    config: maintConfig,
    geminiConfigured: false,
    licenseTunnelSubdomainConfigured: false,
    licenseNodeTokenConfigured: false,
    anyGatewayEnabled: false,
    backupsCount: 0,
    lastBackupAt: null,
  });
  assert.equal(maintReport.grade, 'critico');
  assert.ok(maintReport.criticalCount >= 1);
});
