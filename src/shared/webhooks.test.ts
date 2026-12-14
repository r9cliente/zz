import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CUSTOM_WEBHOOK_EVENT_TEMPLATES,
  WEBHOOK_EVENT_SPECS,
  WEBHOOK_SYSTEM_PRESETS,
  buildSamplePayloadForEvent,
  isPrivateOrReservedIp,
  isValidWebhookEventName,
  maskWebhookSecret,
  validateCustomWebhookDispatchInput,
  validateNewWebhookInput,
  validateWebhookHeaders,
  validateWebhookUrl,
  webhookMatchesEvent,
} from './webhooks';

test('exposes CRM/ERP webhook events and integration presets', () => {
  assert.equal(WEBHOOK_EVENT_SPECS.length, 8);
  assert.equal(WEBHOOK_SYSTEM_PRESETS.length, 5);
  assert.ok(WEBHOOK_EVENT_SPECS.some((e) => e.id === 'lead.created'));
  assert.ok(WEBHOOK_EVENT_SPECS.some((e) => e.id === 'invoice.paid'));
  assert.ok(WEBHOOK_SYSTEM_PRESETS.some((p) => p.id === 'bling_erp'));
  assert.ok(WEBHOOK_SYSTEM_PRESETS.some((p) => p.id === 'rd_station'));
  assert.ok(CUSTOM_WEBHOOK_EVENT_TEMPLATES.length >= 4);
});

test('blocks non-HTTPS, local, private, metadata, and obfuscated IPs for webhook URLs', () => {
  assert.equal(validateWebhookUrl('http://crm.example.com/hook').valid, false);
  assert.equal(validateWebhookUrl('https://localhost:8443/hook').valid, false);
  assert.equal(validateWebhookUrl('https://127.0.0.1/hook').valid, false);
  assert.equal(validateWebhookUrl('https://169.254.169.254/latest/meta-data').valid, false);
  assert.equal(validateWebhookUrl('https://10.0.0.5/erp').valid, false);
  assert.equal(validateWebhookUrl('https://172.16.0.9/erp').valid, false);
  assert.equal(validateWebhookUrl('https://192.168.1.50/erp').valid, false);
  assert.equal(validateWebhookUrl('https://2130706433/hook').valid, false);
  assert.equal(validateWebhookUrl('https://service.internal/hook').valid, false);
  assert.equal(validateWebhookUrl('https://user:pass@crm.example.com/hook').valid, false);

  assert.equal(isPrivateOrReservedIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('fe80::1'), true);
  assert.equal(isPrivateOrReservedIp('100.64.10.2'), true);
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
  assert.equal(isPrivateOrReservedIp('104.18.26.120'), false);

  const valid = validateWebhookUrl('https://hooks.meucrm.com.br/zapsaas/events');
  assert.equal(valid.valid, true);
});

test('validates custom headers and blocks forbidden or CRLF-injected values', () => {
  assert.equal(
    validateWebhookHeaders([{ key: 'Host', value: 'evil.example' }]).valid,
    false,
  );
  assert.equal(
    validateWebhookHeaders([{ key: 'X-ZapSaaS-Signature-256', value: 'fake' }]).valid,
    false,
  );
  assert.equal(
    validateWebhookHeaders([{ key: 'X-ERP-Token', value: 'abc\r\nX-Injected: 1' }]).valid,
    false,
  );
  assert.equal(
    validateWebhookHeaders([
      { key: 'X-API-Key', value: 'key-1' },
      { key: 'x-api-key', value: 'key-2' },
    ]).valid,
    false,
  );

  const ok = validateWebhookHeaders([
    { key: 'X-ERP-Token', value: 'erp_live_987654' },
    { key: 'Authorization', value: 'Bearer token_abc' },
  ]);
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.headers.length, 2);
  }
});

test('validates new webhook input, masks secrets, and builds event sample envelopes', () => {
  const noEvents = validateNewWebhookInput({
    name: 'ERP Bling',
    targetSystem: 'bling_erp',
    url: 'https://erp.empresa.com.br/webhook',
    events: [],
  });
  assert.equal(noEvents.valid, false);

  const shortSecret = validateNewWebhookInput({
    name: 'ERP Bling',
    targetSystem: 'bling_erp',
    url: 'https://erp.empresa.com.br/webhook',
    events: ['invoice.paid'],
    secret: 'short',
  });
  assert.equal(shortSecret.valid, false);

  const valid = validateNewWebhookInput({
    name: 'ERP Bling Financeiro',
    targetSystem: 'bling_erp',
    url: 'https://erp.empresa.com.br/webhook',
    events: ['invoice.created', 'invoice.paid', 'invoice.paid', 'pedido.aprovado', '*'],
    secret: 'whsec_minhachavesupersecreta2026',
    headers: [{ key: 'X-Client-Id', value: 'bling-01' }],
  });
  assert.equal(valid.valid, true);
  if (valid.valid) {
    assert.deepEqual(valid.data.events, ['invoice.created', 'invoice.paid', 'pedido.aprovado', '*']);
    assert.equal(valid.data.headers.length, 1);
  }

  const masked = maskWebhookSecret('whsec_1234567890abcdef');
  assert.equal(masked, 'whsec_••••cdef');
  assert.ok(!masked.includes('1234567890'));

  const sample = buildSamplePayloadForEvent('invoice.paid', {
    id: 'tenant-1',
    slug: 'acme',
    companyName: 'Acme Ltda',
    nicheId: 'consorcio',
  });
  assert.equal(sample.event, 'invoice.paid');
  assert.equal(sample.tenant.companyName, 'Acme Ltda');
  assert.equal(sample.data.status, 'pago');

  const customSample = buildSamplePayloadForEvent('pedido.aprovado', {
    id: 'tenant-1',
    slug: 'acme',
    companyName: 'Acme Ltda',
    nicheId: 'ecommerce',
  });
  assert.equal(customSample.event, 'pedido.aprovado');
  assert.equal(customSample.data.orderId, 'PED-2026-4821');
});

test('validates custom webhook event names, wildcard matching, and customizable dispatch payloads', () => {
  assert.equal(isValidWebhookEventName('pedido.aprovado'), true);
  assert.equal(isValidWebhookEventName('crm.vip_alert-v2'), true);
  assert.equal(isValidWebhookEventName('*', { allowWildcard: true }), true);
  assert.equal(isValidWebhookEventName('*', { allowWildcard: false }), false);
  assert.equal(isValidWebhookEventName('invalid event with spaces'), false);
  assert.equal(isValidWebhookEventName('singleword'), false);
  assert.equal(isValidWebhookEventName('a.b;drop'), false);

  assert.equal(webhookMatchesEvent(['lead.created', 'pedido.aprovado'], 'pedido.aprovado'), true);
  assert.equal(webhookMatchesEvent(['*'], 'estoque.baixo_alerta'), true);
  assert.equal(webhookMatchesEvent(['lead.created'], 'estoque.baixo_alerta'), false);

  const validDispatch = validateCustomWebhookDispatchInput({
    event: 'Pedido.Aprovado',
    data: '{"orderId": "PED-90", "totalBRL": 599.9}',
    headers: [{ key: 'X-Correlation-Id', value: 'corr-123' }],
    sendToAllEnabled: true,
  });
  assert.equal(validDispatch.valid, true);
  if (validDispatch.valid) {
    assert.equal(validDispatch.data.event, 'pedido.aprovado');
    assert.equal(validDispatch.data.payloadData.orderId, 'PED-90');
    assert.equal(validDispatch.data.sendToAllEnabled, true);
    assert.equal(validDispatch.data.headers.length, 1);
  }

  // Blocks prototype pollution keys
  const protoAttempt = validateCustomWebhookDispatchInput({
    event: 'pedido.aprovado',
    data: '{"__proto__": {"polluted": true}}',
  });
  assert.equal(protoAttempt.valid, false);

  // Blocks non-object JSON payload
  const arrayPayload = validateCustomWebhookDispatchInput({
    event: 'pedido.aprovado',
    data: '[1, 2, 3]',
  });
  assert.equal(arrayPayload.valid, false);

  // Blocks invalid JSON string
  const badJson = validateCustomWebhookDispatchInput({
    event: 'pedido.aprovado',
    data: '{invalid',
  });
  assert.equal(badJson.valid, false);

  // Blocks oversized payload (>32KB)
  const huge = validateCustomWebhookDispatchInput({
    event: 'pedido.aprovado',
    data: { blob: 'x'.repeat(35_000) },
  });
  assert.equal(huge.valid, false);
});
