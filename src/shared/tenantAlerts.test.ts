import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TENANT_URGENT_ALERT_CONFIG,
  buildUrgentAlertWebhookPayload,
  computeWhatsAppOnboardingChecklist,
  detectTenantUrgentAlerts,
  getTenantAlertStorageKey,
  parseTenantUrgentAlertConfig,
  shouldEmitTenantAlert,
  snapshotTenantUrgentAlerts,
  validateTenantAlertWebhookUrl,
} from './tenantAlerts';

test('getTenantAlertStorageKey isolates tenants and sanitizes characters', () => {
  assert.equal(getTenantAlertStorageKey('tenant-abc_1'), 'vendazap-tenant-alerts:tenant-abc_1');
  assert.equal(getTenantAlertStorageKey('bad/../id'), 'vendazap-tenant-alerts:badid');
});

test('parseTenantUrgentAlertConfig merges safely and clamps numeric bounds', () => {
  assert.deepEqual(
    parseTenantUrgentAlertConfig(null),
    DEFAULT_TENANT_URGENT_ALERT_CONFIG,
  );
  assert.deepEqual(
    parseTenantUrgentAlertConfig('{invalid'),
    DEFAULT_TENANT_URGENT_ALERT_CONFIG,
  );

  const parsed = parseTenantUrgentAlertConfig(
    JSON.stringify({
      channels: { soundChime: true, browserPush: true },
      rules: { qrTimeoutMinutes: 999, licenseWarningDays: 0 },
      cooldownMinutes: 12,
      alertWhatsappPhone: '+55 (11) 99999-8888',
      webhookUrl: ' https://hooks.slack.com/services/T0/B0/XX ',
    }),
  );

  assert.equal(parsed.channels.soundChime, true);
  assert.equal(parsed.channels.browserPush, true);
  assert.equal(parsed.channels.visualBanner, true);
  assert.equal(parsed.rules.qrTimeoutMinutes, 30);
  assert.equal(parsed.rules.licenseWarningDays, 1);
  assert.equal(parsed.cooldownMinutes, 15);
  assert.equal(parsed.alertWhatsappPhone, '5511999998888');
  assert.equal(parsed.webhookUrl, 'https://hooks.slack.com/services/T0/B0/XX');
});

test('validateTenantAlertWebhookUrl enforces https and rejects unsafe schemes', () => {
  assert.equal(validateTenantAlertWebhookUrl('').valid, false);
  assert.equal(validateTenantAlertWebhookUrl('javascript:alert(1)').valid, false);
  assert.equal(validateTenantAlertWebhookUrl('http://example.com/hook').valid, false);
  assert.equal(
    validateTenantAlertWebhookUrl('https://n8n.minhaempresa.com.br/webhook/alertas').valid,
    true,
  );
});

test('computeWhatsAppOnboardingChecklist calculates completion percentage and next step', () => {
  const start = computeWhatsAppOnboardingChecklist({
    hasBotModeConfigured: true,
    connectedSessionsCount: 0,
    geminiConfigured: true,
    hasKnowledgeSources: false,
    activeAlertChannelsCount: 1,
  });
  assert.equal(start.completedCount, 2);
  assert.equal(start.totalCount, 5);
  assert.equal(start.percent, 40);
  assert.equal(start.nextStepId, 'whatsapp_connect');
  assert.equal(start.allDone, false);

  const done = computeWhatsAppOnboardingChecklist({
    hasBotModeConfigured: true,
    connectedSessionsCount: 1,
    geminiConfigured: true,
    hasKnowledgeSources: true,
    activeAlertChannelsCount: 3,
  });
  assert.equal(done.percent, 100);
  assert.equal(done.nextStepId, null);
  assert.equal(done.allDone, true);
});

test('detectTenantUrgentAlerts stays silent on baseline and fires disconnect, QR timeout, SLA, webhook and license events', () => {
  const t0 = 1_000_000;
  const cfg = DEFAULT_TENANT_URGENT_ALERT_CONFIG;

  const base = snapshotTenantUrgentAlerts({
    sessions: [
      { id: 's1', status: 'conectado' },
      { id: 's2', status: 'aguardando_qr' },
    ],
    slaOverdueLeadIds: [],
    failedWebhookCount: 0,
    licenseValidation: { allowed: true, daysRemaining: 10 },
    nowMs: t0,
  });

  // Initial load => silent
  assert.deepEqual(detectTenantUrgentAlerts(null, base, cfg, { nowMs: t0 }), []);

  const tLater = t0 + 4 * 60_000; // 4 min later (> 3m QR timeout)
  const next = snapshotTenantUrgentAlerts({
    sessions: [
      { id: 's1', status: 'desconectado' },
      { id: 's2', status: 'aguardando_qr' },
    ],
    prevQrWaitingSince: base.qrWaitingSinceBySession,
    slaOverdueLeadIds: ['l1', 'l2'],
    failedWebhookCount: 1,
    licenseValidation: { allowed: true, daysRemaining: 2 },
    nowMs: tLater,
  });

  const events = detectTenantUrgentAlerts(base, next, cfg, {
    sessionNameById: { s1: 'Comercial', s2: 'Filial' },
    nowMs: tLater,
  });

  assert.deepEqual(
    events.map((e) => e.rule),
    [
      'whatsapp_disconnected',
      'qr_waiting_timeout',
      'sla_breached',
      'webhook_failed',
      'license_expiring',
    ],
  );
  assert.equal(events[0].severity, 'critical');
  assert.equal(events[4].severity, 'critical');

  // Cooldown check
  const sentMap: Record<string, number> = { 'whatsapp_disconnected:s1': tLater };
  assert.equal(shouldEmitTenantAlert(sentMap, 'whatsapp_disconnected:s1', 15, tLater + 60_000), false);
  assert.equal(shouldEmitTenantAlert(sentMap, 'whatsapp_disconnected:s1', 15, tLater + 16 * 60_000), true);

  // Payload formatting
  const payload = buildUrgentAlertWebhookPayload({
    tenantId: 't1',
    tenantName: 'Loja Alpha',
    event: events[0],
    alertWhatsappPhone: '5511999998888',
  });
  assert.equal(payload.event, 'alert.whatsapp_disconnected');
  assert.equal(payload.tenantName, 'Loja Alpha');
  assert.equal(payload.alertWhatsappPhone, '5511999998888');
});
