import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BULK_INTEGRATION_ACTIONS,
  MAX_BULK_INTEGRATION_IDS,
  MAX_BULK_WEBHOOK_RETRIES,
  computeApiKeyOpsMetrics,
  computeDriveFilesSummary,
  computeExternalStockSummary,
  computeWebhookOpsMetrics,
  escapeIntegrationCsvCell,
  exportAiKeysToCsv,
  exportBackordersToCsv,
  exportDriveFilesToCsv,
  exportExternalToolsToCsv,
  exportScannedStockToCsv,
  exportWebhookDeliveriesToCsv,
  exportWebhooksToCsv,
  exportWhatsAppSessionsToCsv,
  filterBackorderRequests,
  filterDriveFiles,
  filterExternalTools,
  filterScannedStockItems,
  filterTenantAiKeys,
  filterTenantWebhooks,
  filterWhatsAppSessions,
  validateBulkBackorderAction,
  validateBulkIntegrationIds,
  validateBulkWebhookRetryIds,
} from './integrationsHardening.js';
import type { TenantAiKeyPublic } from './aiProviders.js';
import type { TenantWebhookPublic, WebhookDeliveryRecord } from './webhooks.js';
import type { ExternalToolIntegration } from './agentPlatform.js';
import type { WhatsAppSession } from './consortium.js';
import type {
  BackorderApprovalRequest,
  ExternalStockItemSnapshot,
} from './externalStockApi.js';
import type { DriveFileSummary } from './googleWorkspace.js';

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
  assert.equal(filterTenantAiKeys(keys, { search: '', status: 'todos', role: 'audio_voz' }).length, 1);
  assert.equal(filterTenantAiKeys(keys, { search: '', status: 'todos', role: 'fallback' }).length, 0);

  const keyMetrics = computeApiKeyOpsMetrics([
    { ...keys[0], lastTestOk: true },
    { ...keys[1], lastTestOk: false },
  ]);
  assert.equal(keyMetrics.totalKeys, 2);
  assert.equal(keyMetrics.activeKeys, 1);
  assert.equal(keyMetrics.pausedKeys, 1);
  assert.equal(keyMetrics.uniqueProviders, 2);
  assert.equal(keyMetrics.testedOkCount, 1);
  assert.equal(keyMetrics.testedErrorCount, 1);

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
  assert.equal(filterTenantWebhooks(webhooks, { search: '', status: 'todos', system: 'rd_station' }).length, 1);
  assert.equal(filterTenantWebhooks(webhooks, { search: '', status: 'todos', system: 'bling_erp' }).length, 1);
  assert.equal(filterTenantWebhooks(webhooks, { search: '', status: 'todos', system: 'hubspot' }).length, 0);

  const whMetrics = computeWebhookOpsMetrics(webhooks, [
    {
      id: 'd1',
      webhookId: 'w1',
      webhookName: 'RD Station CRM',
      tenantId: 't1',
      event: 'lead.created',
      targetUrl: 'https://hooks.example.com/rd',
      status: 'delivered',
      httpStatus: 200,
      latencyMs: 120,
      triggeredBy: 'event',
      occurredAt: '2026-01-01T10:00:00Z',
      responsePreview: 'ok',
      payloadPreview: '{}',
    },
    {
      id: 'd2',
      webhookId: 'w2',
      webhookName: 'ERP Bling',
      tenantId: 't1',
      event: 'invoice.paid',
      targetUrl: 'https://hooks.example.com/bling',
      status: 'failed',
      httpStatus: 500,
      latencyMs: 280,
      triggeredBy: 'event',
      occurredAt: '2026-01-01T10:05:00Z',
      responsePreview: 'err',
      payloadPreview: '{}',
    },
  ]);
  assert.equal(whMetrics.totalEndpoints, 2);
  assert.equal(whMetrics.activeEndpoints, 1);
  assert.equal(whMetrics.pausedEndpoints, 1);
  assert.equal(whMetrics.totalDeliveries, 2);
  assert.equal(whMetrics.deliveredCount, 1);
  assert.equal(whMetrics.failedCount, 1);
  assert.equal(whMetrics.deliveryRatePercent, 50);
  assert.equal(whMetrics.avgLatencyMs, 200);
  assert.equal(computeWebhookOpsMetrics([], []).deliveryRatePercent, 100);
  assert.equal(computeWebhookOpsMetrics([], []).avgLatencyMs, 0);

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

test('validateBulkBackorderAction enforces allowed actions, sanitizes notes, and deduplicates IDs', () => {
  assert.equal(validateBulkBackorderAction({ ids: [], action: 'delete' }).ok, false);
  assert.equal(validateBulkBackorderAction({ ids: ['bo-1'], action: 'unknown' }).ok, false);

  const ok = validateBulkBackorderAction({
    ids: ['bo-1', 'bo-1', ' bo-2\u0007 '],
    action: 'approve_manager',
    managerNote: '  Aprovado\u0000 pela diretoria  ',
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.deepEqual(ok.value.ids, ['bo-1', 'bo-2']);
    assert.equal(ok.value.action, 'approve_manager');
    assert.equal(ok.value.managerNote, 'Aprovado pela diretoria');
  }
});

test('external stock summary, filters, and CSV exports handle edge cases safely', () => {
  const scanned: ExternalStockItemSnapshot[] = [
    {
      sku: 'SKU-1',
      name: 'Inversor 5kW',
      category: 'Energia',
      priceBRL: 4500,
      availableQty: 0,
      warehouse: 'CD SP',
    },
    {
      sku: 'SKU-2',
      name: 'Inversor 5.5kW',
      category: 'Energia',
      priceBRL: 4900,
      availableQty: 2,
      warehouse: 'CD RJ',
    },
    {
      sku: 'SKU-3',
      name: '=Painel Solar 550W',
      category: 'Energia',
      priceBRL: 890,
      availableQty: 14,
      warehouse: 'CD SP',
    },
  ];

  const backorders: BackorderApprovalRequest[] = [
    {
      id: 'bo-1',
      sku: 'SKU-1',
      productName: '=Inversor 5kW',
      customerName: 'Ana Silva',
      customerPhone: '5511999990001',
      quantity: 2,
      estimatedUnitPriceBRL: 4500,
      supplierQuoteBRL: 4200,
      supplierName: 'SolTech',
      supplierEtaDays: 5,
      requiresManagerApproval: true,
      supplierApproved: false,
      managerApproved: false,
      status: 'aguardando_fornecedor',
      whatsappReplyPreview: 'Em cotação',
      createdAt: '2026-01-01T10:00:00Z',
      updatedAt: '2026-01-01T10:00:00Z',
    },
    {
      id: 'bo-2',
      sku: 'SKU-2',
      productName: 'Poltrona Bouclé',
      customerName: 'Bruno Dias',
      customerPhone: '5511988880002',
      quantity: 1,
      estimatedUnitPriceBRL: 1200,
      supplierName: 'MoveisSul',
      supplierEtaDays: 7,
      requiresManagerApproval: false,
      supplierApproved: true,
      managerApproved: false,
      status: 'aguardando_gerente',
      whatsappReplyPreview: 'Aguardando gerente',
      createdAt: '2026-01-02T10:00:00Z',
      updatedAt: '2026-01-02T10:00:00Z',
    },
    {
      id: 'bo-3',
      sku: 'SKU-3',
      productName: 'Painel Solar',
      customerName: 'Carla',
      customerPhone: '5511977770003',
      quantity: 1,
      estimatedUnitPriceBRL: 890,
      supplierName: 'SolTech',
      supplierEtaDays: 3,
      requiresManagerApproval: false,
      supplierApproved: true,
      managerApproved: true,
      status: 'aprovado',
      whatsappReplyPreview: 'Aprovado',
      createdAt: '2026-01-03T10:00:00Z',
      updatedAt: '2026-01-03T10:00:00Z',
    },
  ];

  const summary = computeExternalStockSummary({
    storefrontScannedItems: scanned,
    backorderRequests: backorders,
  });
  assert.equal(summary.scannedCount, 3);
  assert.equal(summary.outOfStockCount, 1);
  assert.equal(summary.lowStockCount, 1);
  assert.equal(summary.inStockCount, 1);
  assert.equal(summary.pendingBackorders, 2);
  assert.equal(summary.approvedBackorders, 1);
  assert.equal(summary.pendingValueBRL, 9600);

  assert.equal(filterScannedStockItems(scanned, { search: '', stockStatus: 'zerado' }).length, 1);
  assert.equal(filterScannedStockItems(scanned, { search: '', stockStatus: 'baixo' }).length, 1);
  assert.equal(filterScannedStockItems(scanned, { search: 'rj', stockStatus: 'em_estoque' }).length, 1);

  assert.equal(filterBackorderRequests(backorders, { search: '', status: 'pendentes' }).length, 2);
  assert.equal(filterBackorderRequests(backorders, { search: 'bouclé', status: 'todos' }).length, 1);
  assert.equal(filterBackorderRequests(backorders, { search: '', status: 'aprovado' }).length, 1);

  const scannedCsv = exportScannedStockToCsv(scanned);
  assert.ok(scannedCsv.startsWith('\uFEFF'));
  assert.ok(scannedCsv.includes("'=Painel Solar 550W"));

  const backorderCsv = exportBackordersToCsv(backorders);
  assert.ok(backorderCsv.startsWith('\uFEFF'));
  assert.ok(backorderCsv.includes("'=Inversor 5kW"));
  assert.ok(!backorderCsv.includes('5511999990001'));
});

test('Google Drive summary, filters, and CSV export work cleanly', () => {
  const files: DriveFileSummary[] = [
    {
      id: 'f1',
      name: 'ZapSaaSPro — Pasta',
      mimeType: 'application/vnd.google-apps.folder',
      modifiedTime: '2026-01-01T10:00:00Z',
      webViewLink: 'https://drive.google.com/folder/f1',
    },
    {
      id: 'f2',
      name: '@Leads Comercial',
      mimeType: 'application/vnd.google-apps.spreadsheet',
      modifiedTime: '2026-01-02T10:00:00Z',
      webViewLink: 'https://docs.google.com/spreadsheets/d/f2',
    },
    {
      id: 'f3',
      name: 'ZapSaaSPro-Automacao.gs',
      mimeType: 'text/plain',
      modifiedTime: '2026-01-03T10:00:00Z',
    },
  ];

  const summary = computeDriveFilesSummary(files);
  assert.equal(summary.total, 3);
  assert.equal(summary.folders, 1);
  assert.equal(summary.spreadsheets, 1);
  assert.equal(summary.scripts, 1);
  assert.equal(summary.others, 0);

  assert.equal(filterDriveFiles(files, { search: '', type: 'pastas' }).length, 1);
  assert.equal(filterDriveFiles(files, { search: 'leads', type: 'planilhas' }).length, 1);
  assert.equal(filterDriveFiles(files, { search: '', type: 'scripts' }).length, 1);

  const csv = exportDriveFilesToCsv(files);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes("'@Leads Comercial"));
  assert.ok(csv.includes('Apps Script'));
});
