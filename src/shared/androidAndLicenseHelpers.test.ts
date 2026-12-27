import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildApkCliCommands,
  buildWhatsAppShareUrl,
  computeGraceBlockDeadlineIso,
  evaluateApkReadiness,
  formatLicenseCountdownBadge,
  getLicenseVisualTone,
  isLocalOrHttpUrl,
} from './androidAndLicenseHelpers.js';

test('getLicenseVisualTone distinguishes healthy, grace (carencia), and blocked', () => {
  assert.equal(getLicenseVisualTone(undefined), 'healthy');
  assert.equal(getLicenseVisualTone({ allowed: true, effectiveStatus: 'ativa' }), 'healthy');
  assert.equal(getLicenseVisualTone({ allowed: true, effectiveStatus: 'trial' }), 'healthy');
  assert.equal(getLicenseVisualTone({ allowed: true, effectiveStatus: 'carencia' }), 'grace');
  assert.equal(getLicenseVisualTone({ allowed: false, effectiveStatus: 'expirada' }), 'blocked');
  assert.equal(getLicenseVisualTone({ allowed: false, effectiveStatus: 'suspensa' }), 'blocked');
});

test('computeGraceBlockDeadlineIso computes exact block timestamp after graceHours', () => {
  assert.equal(
    computeGraceBlockDeadlineIso('2026-12-27T14:10:00.000Z', 72),
    '2026-12-30T14:10:00.000Z',
  );
  assert.equal(
    computeGraceBlockDeadlineIso('2026-12-27T14:10:00.000Z', 0),
    '2026-12-27T14:10:00.000Z',
  );
  assert.equal(computeGraceBlockDeadlineIso(undefined, 72), null);
  assert.equal(computeGraceBlockDeadlineIso('invalid-date', 72), null);
});

test('isLocalOrHttpUrl flags localhost/127.0.0.1 and HTTP while approving public HTTPS', () => {
  assert.deepEqual(isLocalOrHttpUrl('http://127.0.0.1:3000'), { isHttps: false, isLocal: true });
  assert.deepEqual(isLocalOrHttpUrl('http://localhost:3000'), { isHttps: false, isLocal: true });
  assert.deepEqual(isLocalOrHttpUrl('http://app.exemplo.com'), { isHttps: false, isLocal: false });
  assert.deepEqual(isLocalOrHttpUrl('https://app.exemplo.com'), { isHttps: true, isLocal: false });
});

test('evaluateApkReadiness detects local URL, missing build, missing SHA-256, and carencia license', () => {
  const report = evaluateApkReadiness({
    serverUrl: 'http://127.0.0.1:3000',
    packageId: 'br.com.zapsaas.loja_teste',
    sha256Fingerprints: [],
    hasPublishedBuild: false,
    hasExternalApkUrl: false,
    licenseValidation: {
      allowed: true,
      effectiveStatus: 'carencia',
      reason: 'Licença vencida em período de carência (68h restantes antes do bloqueio).',
    },
  });

  assert.equal(report.hasHttpsServerUrl, false);
  assert.equal(report.isLocalServerUrl, true);
  assert.equal(report.okCount, 1);
  assert.equal(report.warnCount, 4);
  assert.equal(report.failCount, 0);
  assert.equal(report.readyPercent, 20);
  assert.equal(report.items.find((i) => i.id === 'license')?.status, 'warn');
  assert.equal(report.items.find((i) => i.id === 'server_url')?.actionTab, 'identidade');
});

test('evaluateApkReadiness reaches 100% when HTTPS, packageId, SHA-256, published .apk, and active license are ready', () => {
  const report = evaluateApkReadiness({
    serverUrl: 'https://painel.minhaloja.com.br',
    packageId: 'br.com.minhaloja.equipe',
    sha256Fingerprints: ['AA:BB:CC'],
    hasPublishedBuild: true,
    hasExternalApkUrl: true,
    licenseValidation: {
      allowed: true,
      effectiveStatus: 'ativa',
      reason: 'Licença válida e operacional (20d restantes).',
    },
  });

  assert.equal(report.okCount, 5);
  assert.equal(report.warnCount, 0);
  assert.equal(report.failCount, 0);
  assert.equal(report.readyPercent, 100);
});

test('buildWhatsAppShareUrl and buildApkCliCommands encode safely without secrets', () => {
  const url = buildWhatsAppShareUrl('Olá! Link: https://app.com/x?a=1');
  assert.ok(url.startsWith('https://wa.me/?text='));
  assert.ok(url.includes(encodeURIComponent('https://app.com/x?a=1')));

  const cmds = buildApkCliCommands({
    manifestUrl: 'https://app.com/api/tenants/t1/apk/manifest.webmanifest',
    tenantSlug: 'loja-teste',
    versionName: '1.0.0',
  });
  assert.ok(cmds.bubblewrapInit.includes('https://app.com/api/tenants/t1/apk/manifest.webmanifest'));
  assert.ok(cmds.bubblewrapBuild.includes('apk-loja-teste'));
  assert.ok(cmds.gradleDebug.includes('1.0.0'));
});

test('formatLicenseCountdownBadge computes accurate countdown and progress across states', () => {
  const nowMs = Date.parse('2026-12-27T18:10:00.000Z');
  const grace = formatLicenseCountdownBadge({
    validation: { allowed: true, effectiveStatus: 'carencia' },
    expiresAt: '2026-12-27T14:10:00.000Z',
    graceHours: 72,
    nowMs,
  });
  assert.equal(grace.tone, 'grace');
  assert.equal(grace.statusLabel, 'Carência');
  assert.equal(grace.hoursRemaining, 68);
  assert.equal(grace.compactBadge, '68h');
  assert.equal(grace.progressPercent, 94);
  assert.equal(grace.needsPulse, true);

  const active = formatLicenseCountdownBadge({
    validation: { allowed: true, effectiveStatus: 'ativa' },
    expiresAt: '2027-01-16T18:10:00.000Z',
    graceHours: 72,
    nowMs,
  });
  assert.equal(active.tone, 'healthy');
  assert.equal(active.statusLabel, 'Ativa');
  assert.equal(active.countdownShort, '20d');
  assert.equal(active.needsPulse, false);

  const nearExpiry72h = formatLicenseCountdownBadge({
    validation: { allowed: true, effectiveStatus: 'ativa' },
    expiresAt: new Date(nowMs + 72 * 3600 * 1000).toISOString(),
    graceHours: 72,
    nowMs,
  });
  assert.equal(nearExpiry72h.hoursRemaining, 72);
  assert.equal(nearExpiry72h.needsPulse, true);

  const above72h = formatLicenseCountdownBadge({
    validation: { allowed: true, effectiveStatus: 'ativa' },
    expiresAt: new Date(nowMs + 73 * 3600 * 1000).toISOString(),
    graceHours: 72,
    nowMs,
  });
  assert.equal(above72h.hoursRemaining, 73);
  assert.equal(above72h.needsPulse, false);

  const nearExpiryTrial = formatLicenseCountdownBadge({
    validation: { allowed: true, effectiveStatus: 'trial' },
    expiresAt: new Date(nowMs + 24 * 3600 * 1000).toISOString(),
    graceHours: 72,
    nowMs,
  });
  assert.equal(nearExpiryTrial.compactBadge, '24h');
  assert.equal(nearExpiryTrial.needsPulse, true);

  const noExpiry = formatLicenseCountdownBadge({
    validation: { allowed: true, effectiveStatus: 'ativa' },
    nowMs,
  });
  assert.equal(noExpiry.needsPulse, false);

  const blocked = formatLicenseCountdownBadge({
    validation: { allowed: false, effectiveStatus: 'expirada' },
    expiresAt: '2026-12-20T14:10:00.000Z',
    graceHours: 72,
    nowMs,
  });
  assert.equal(blocked.tone, 'blocked');
  assert.equal(blocked.compactBadge, 'Expirada');
  assert.equal(blocked.progressPercent, 0);
  assert.equal(blocked.needsPulse, false);
});
