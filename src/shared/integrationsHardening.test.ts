import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BULK_INTEGRATION_ACTIONS,
  MAX_BULK_INTEGRATION_IDS,
  MAX_BULK_WEBHOOK_RETRIES,
  escapeIntegrationCsvCell,
  exportAiKeysToCsv,
  exportExternalToolsToCsv,
  exportWebhookDeliveriesToCsv,
  exportWebhooksToCsv,
  exportWhatsAppSessionsToCsv,
  filterExternalTools,
  filterTenantAiKeys,
  filterTenantWebhooks,
  filterWhatsAppSessions,
  validateBulkIntegrationIds,
  validateBulkWebhookRetryIds,
} from './integrationsHardening.js';
import type { TenantAiKeyPublic } from './aiProviders.js';
import type { TenantWebhookPublic, WebhookDeliveryRecord } from './webhooks.js';
import type { ExternalToolIntegration } from './agentPlatform.js';
import type { WhatsAppSession } from './consortium.js';

test('validateBulkIntegrationIds validates, deduplicates, strips control chars, and enforces caps', () => {
  assert.equal(validateBulkIntegrationIds({ ids: [], action: 'delete' }, BULK_INTEGRATION_ACTIONS).ok, false);
  assert.equal(validateBulkIntegrationIds({ ids: ['a'], action: 'invalid' }, BULK_INTEGRATION_ACTIONS).ok, false);

  const ok = validateBulkIntegrationIds(
    { ids: ['  id-1  ', 'id-1', 'id-2\u0000'], action: 'disable' },
    BULK_INTEGRATION_ACTIONS,
    'chaves',
  );
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.deepEqual(ok.value.ids, ['id-1', 'id-2']);
    assert.equal(ok.value.action, 'disable');
  }

  const tooMany = Array.from({ length: MAX_BULK_INTEGRATION_IDS + 1 }, (_, i) => `k-${i}`);
  assert.equal(
    validateBulkIntegrationIds({ ids: tooMany, action: 'enable' }, BULK_INTEGRATION_ACTIONS).ok,
    false,
  );
});

test('validateBulkWebhookRetryIds enforces retry cap and deduplicates ids', () => {
  assert.equal(validateBulkWebhookRetryIds({ deliveryIds: [] }).ok, false);
  const ok = validateBulkWebhookRetryIds({ deliveryIds: ['d-1', 'd-1', ' d-2 '] });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.deepEqual(ok.value.deliveryIds, ['d-1', 'd-2']);
  }
  const tooMany = Array.from({ length: MAX_BULK_WEBHOOK_RETRIES + 1 }, (_, i) => `d-${i}`);
  assert.equal(validateBulkWebhookRetryIds({ deliveryIds: tooMany }).ok, false);
});

test('filters work accurately across keys, webhooks, external tools, and WhatsApp sessions', () => {
  const keys: TenantAiKeyPublic[] = [
    {
      id: 'k1',
      tenantId: 't1',
      providerId: 'openai',
      label: 'Chave Principal',
      maskedKey: 'sk-••••9999',
      model: 'gpt-4o',
      role: 'geral',
      enabled: true,
      isDefault: true,
      priority: 1,
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'k2',
      tenantId: 't1',
      providerId: 'gemini',
      label: 'Backup Voz',
      maskedKey: 'AIza••••1234',
      model: 'gemini-2.5-flash',
      role: 'audio_voz',
      enabled: false,
      isDefault: false,
      priority: 2,
      createdAt: '2026-01-02T00:00:00Z',
    },
  ];
  assert.equal(filterTenantAiKeys(keys, { search: '', status: 'ativas' }).length, 1);
  assert.equal(filterTenantAiKeys(keys, { search: '', status: 'pausadas' }).length, 1);
  assert.equal(filterTenantAiKeys(keys, { search: 'voz', status: 'todos' }).length, 1);
  assert.equal(filterTenantAiKeys(keys, { search: '', status: 'todos', provider: 'openai' }).length, 1);

  const webhooks: TenantWebhookPublic[] = [
    {
      id: 'w1',
      tenantId: 't1',
      name: 'RD Station CRM',
      targetSystem: 'rd_station',
      url: 'https://hooks.example.com/rd',
      events: ['lead.created'],
      headers: [],
      maskedSecret: 'whsec_••••ab12',
      enabled: true,
      createdAt: '2026-01-01T00:00:00Z',
      successCount: 10,
      failureCount: 0,
    },
    {
      id: 'w2',
      tenantId: 't1',
      name: 'ERP Bling',
      targetSystem: 'bling_erp',
      url: 'https://hooks.example.com/bling',
      events: ['invoice.paid'],
      headers: [],
      maskedSecret: 'whsec_••••cd34',
      enabled: false,
      createdAt: '2026-01-02T00:00:00Z',
      successCount: 1,
      failureCount: 2,
    },
  ];
  assert.equal(filterTenantWebhooks(webhooks, { search: '', status: 'ativos' }).length, 1);
  assert.equal(filterTenantWebhooks(webhooks, { search: 'invoice.paid', status: 'pausados' }).length, 1);

  const tools: ExternalToolIntegration[] = [
    {
      id: 'tool1',
      name: 'Consulta CEP',
      description: 'Busca endereço via API',
      method: 'GET',
      url: 'https://viacep.com.br/ws',
      enabled: true,
    },
    {
      id: 'tool2',
      name: 'Gerar Boleto',
      description: 'Emite cobrança',
      method: 'POST',
      url: 'https://api.banco.com/boleto',
      enabled: false,
    },
  ];
  assert.equal(filterExternalTools(tools, { search: 'cep', status: 'ativas' }).length, 1);
  assert.equal(filterExternalTools(tools, { search: 'post', status: 'pausadas' }).length, 1);

  const sessions: WhatsAppSession[] = [
    {
      id: 's1',
      name: 'Comercial SP',
      phone: '5511999990001',
      connectedPhone: '5511999990001',
      status: 'conectado',
      accountType: 'business',
      lastSync: '2026-01-01T10:00:00Z',
      qrPayload: '',
      messagesToday: 42,
      engine: 'baileys',
    },
    {
      id: 's2',
      name: 'Suporte RJ',
      phone: '5521988880002',
      status: 'aguardando_qr',
      accountType: 'personal',
      lastSync: '2026-01-01T09:00:00Z',
      qrPayload: '',
      messagesToday: 0,
      engine: 'baileys',
    },
  ];
  assert.equal(filterWhatsAppSessions(sessions, { search: '', status: 'conectadas' }).length, 1);
  assert.equal(filterWhatsAppSessions(sessions, { search: 'rj', status: 'pendentes' }).length, 1);
});

test('CSV exports neutralize formula injection and never leak raw secrets', () => {
  assert.equal(escapeIntegrationCsvCell('=CMD|"/C calc"!A0'), '"\'=CMD|""/C calc""!A0"');
  assert.equal(escapeIntegrationCsvCell('+1+1'), "'+1+1");
  assert.equal(escapeIntegrationCsvCell('@SUM(A1)'), "'@SUM(A1)");
  assert.equal(escapeIntegrationCsvCell('-100'), "'-100");

  const keyCsv = exportAiKeysToCsv([
    {
      id: 'k1',
      tenantId: 't1',
      providerId: 'openai',
      label: '=HYPERLINK("evil")',
      maskedKey: 'sk-••••9999',
      model: 'gpt-4o',
      role: 'geral',
      enabled: true,
      isDefault: true,
      priority: 1,
      createdAt: '2026-01-01T00:00:00Z',
    },
  ]);
  assert.ok(keyCsv.startsWith('\uFEFF'));
  assert.ok(keyCsv.includes('sk-••••9999'));
  assert.ok(keyCsv.includes("'=HYPERLINK"));

  const webhookCsv = exportWebhooksToCsv([
    {
      id: 'w1',
      tenantId: 't1',
      name: '+Malicious',
      targetSystem: 'custom_api',
      url: 'https://hooks.example.com/a',
      events: ['lead.created'],
      headers: [{ key: 'Authorization', value: 'Bearer SECRET_TOKEN_123' }],
      maskedSecret: 'whsec_••••0000',
      enabled: true,
      createdAt: '2026-01-01T00:00:00Z',
      successCount: 5,
      failureCount: 1,
    },
  ]);
  assert.ok(webhookCsv.includes("'+Malicious"));
  assert.ok(!webhookCsv.includes('SECRET_TOKEN_123'));

  const delivery: WebhookDeliveryRecord = {
    id: 'd1',
    webhookId: 'w1',
    webhookName: 'CRM',
    tenantId: 't1',
    event: 'lead.created',
    targetUrl: 'https://hooks.example.com/a',
    status: 'failed',
    httpStatus: 500,
    latencyMs: 320,
    triggeredBy: 'event',
    occurredAt: '2026-01-01T10:00:00Z',
    responsePreview: '@error payload',
    payloadPreview: '{"secret":"should-not-export"}',
  };
  const delCsv = exportWebhookDeliveriesToCsv([delivery]);
  assert.ok(delCsv.includes("'@error payload"));
  assert.ok(!delCsv.includes('should-not-export'));

  const toolsCsv = exportExternalToolsToCsv([
    {
      id: 'tool1',
      name: '-Tool',
      description: 'Consulta',
      method: 'GET',
      url: 'https://api.example.com',
      enabled: true,
    },
  ]);
  assert.ok(toolsCsv.includes("'-Tool"));

  const sessionsCsv = exportWhatsAppSessionsToCsv([
    {
      id: 's1',
      name: '@Linha1',
      phone: '5511999990001',
      status: 'conectado',
      lastSync: '2026-01-01T10:00:00Z',
      qrPayload: 'PRIVATE_QR_DATA',
      messagesToday: 12,
      engine: 'baileys',
    },
  ]);
  assert.ok(sessionsCsv.includes("'@Linha1"));
  assert.ok(!sessionsCsv.includes('PRIVATE_QR_DATA'));
});
