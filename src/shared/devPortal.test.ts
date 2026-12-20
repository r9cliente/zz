import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BULK_DEV_ADDON_ACTIONS,
  BULK_DEV_TOKEN_ACTIONS,
  DEV_API_ENDPOINTS,
  DEV_ENV_VARS_REFERENCE,
  MAX_BULK_DEV_PORTAL_IDS,
  buildOpenApiSpecDocument,
  computeDevPortalSummary,
  createDefaultDevEnvironmentSettings,
  escapeDevCsvCell,
  exportDevAddonsToCsv,
  exportDevEndpointsToCsv,
  exportDevEnvVarsToCsv,
  exportDevTokensToCsv,
  filterDevAddons,
  filterDevEndpoints,
  filterDevTokens,
  generateAddonScaffold,
  generateApiCodeSnippet,
  normalizeAddonSlug,
  validateBulkDevIds,
  validateDevAddonInput,
  validateDevSettingsPatch,
  type DevAddonRecord,
  type DevApiTokenSummary,
} from './devPortal';

test('validateDevAddonInput accepts valid HTTPS add-on and rejects insecure/private endpoints', () => {
  const valid = validateDevAddonInput({
    slug: 'ERP Bling Estoque!',
    name: 'Conector Bling Estoque',
    version: '1.2.0',
    description: 'Consulta disponibilidade de SKU em tempo real para o bot.',
    extensionPoint: 'erp_stock_connector',
    endpointUrl: 'https://api.empresa.com.br/addons/bling',
    subscribedEvents: ['catalog.stock_lookup', 'CATALOG.STOCK_LOOKUP'],
    timeoutMs: 5000,
    configSchemaJson: '{"warehouse":"SP"}',
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.normalized?.slug, 'erp-bling-estoque');
  assert.deepEqual(valid.normalized?.subscribedEvents, ['catalog.stock_lookup']);

  const blockedLocal = validateDevAddonInput({
    slug: 'evil-addon',
    name: 'Local SSRF',
    description: 'Tentativa de acesso ao localhost.',
    extensionPoint: 'crm_event_webhook',
    endpointUrl: 'https://127.0.0.1:3000/api/state',
  });
  assert.equal(blockedLocal.ok, false);
  assert.ok(blockedLocal.errors.some((e) => e.includes('localhost')));

  const blockedHttp = validateDevAddonInput({
    slug: 'plain-http',
    name: 'Sem HTTPS',
    description: 'Tentativa de usar HTTP inseguro.',
    extensionPoint: 'crm_event_webhook',
    endpointUrl: 'http://api.empresa.com.br/hook',
  });
  assert.equal(blockedHttp.ok, false);
  assert.ok(blockedHttp.errors.some((e) => e.includes('HTTPS')));
});

test('validateDevSettingsPatch enforces bounds and updates mode safely', () => {
  const base = createDefaultDevEnvironmentSettings('https://app.teste.com.br');
  const ok = validateDevSettingsPatch(
    {
      mode: 'staging',
      defaultTimeoutMs: 8000,
      maxWebhookRetries: 5,
      webhookSignatureHeader: 'X-Custom-Sig',
    },
    base,
  );
  assert.equal(ok.ok, true);
  assert.equal(ok.next?.mode, 'staging');
  assert.equal(ok.next?.defaultTimeoutMs, 8000);

  const bad = validateDevSettingsPatch(
    { defaultTimeoutMs: 50000, webhookSignatureHeader: 'bad header!' },
    base,
  );
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.length >= 2);
});

test('filterDevEndpoints, snippet generator, addon scaffold, and OpenAPI spec work end to end', () => {
  const mascotEndpoints = filterDevEndpoints(DEV_API_ENDPOINTS, 'mascot', 'mascot_ai');
  assert.ok(mascotEndpoints.length >= 2);

  const curlSnippet = generateApiCodeSnippet(mascotEndpoints[0], 'curl', 'https://meuapp.com');
  assert.ok(curlSnippet.includes('https://meuapp.com/api/mascot-brain'));

  const tsSnippet = generateApiCodeSnippet(mascotEndpoints[1], 'typescript', 'https://meuapp.com');
  assert.ok(tsSnippet.includes('await fetch'));

  const pySnippet = generateApiCodeSnippet(mascotEndpoints[1], 'python', 'https://meuapp.com');
  assert.ok(pySnippet.includes('import requests'));

  const scaffold = generateAddonScaffold(
    {
      slug: normalizeAddonSlug('Meu Addon PIX'),
      name: 'Meu Addon PIX',
      version: '1.0.0',
      description: 'Gateway customizado de PIX',
      extensionPoint: 'checkout_pix_provider',
      endpointUrl: 'https://api.parceiro.com/pix',
      subscribedEvents: ['invoice.paid'],
      timeoutMs: 6000,
      configSchemaJson: '{"bank":"inter"}',
    },
    'X-ZapSaaS-Signature',
  );
  assert.ok(scaffold.manifestJson.includes('"slug": "meu-addon-pix"'));
  assert.ok(scaffold.handlerCode.includes('timingSafeEqual'));

  const spec = buildOpenApiSpecDocument('https://meuapp.com');
  assert.equal(spec.openapi, '3.1.0');
  const paths = spec.paths as Record<string, unknown>;
  assert.ok('/api/mascot-brain' in paths);
  assert.ok('/api/dev-portal/addons' in paths);
});

test('validateBulkDevIds deduplicates, strips control characters, and enforces limits', () => {
  assert.equal(validateBulkDevIds({ ids: [], action: 'revoke' }, BULK_DEV_TOKEN_ACTIONS).ok, false);
  assert.equal(validateBulkDevIds({ ids: ['a'], action: 'drop' }, BULK_DEV_ADDON_ACTIONS).ok, false);

  const ok = validateBulkDevIds(
    { ids: [' add_1 ', 'add_1', 'add_2\u0000'], action: 'disable' },
    BULK_DEV_ADDON_ACTIONS,
    'add-ons',
  );
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.deepEqual(ok.ids, ['add_1', 'add_2']);
    assert.equal(ok.action, 'disable');
  }

  const tooMany = Array.from({ length: MAX_BULK_DEV_PORTAL_IDS + 1 }, (_, i) => `id_${i}`);
  assert.equal(validateBulkDevIds({ ids: tooMany, action: 'delete' }, BULK_DEV_ADDON_ACTIONS).ok, false);
});

test('DevPortal summary, filters, and CSV exports neutralize formulas and protect secrets', () => {
  const tokens: DevApiTokenSummary[] = [
    {
      id: 't1',
      name: '=ERP Integracao',
      prefix: 'zsp_live_abcd••••1234',
      scopes: ['leads:read', 'leads:write'],
      environment: 'production',
      createdAt: '2026-01-01T10:00:00Z',
    },
    {
      id: 't2',
      name: 'Teste Sandbox',
      prefix: 'zsp_sbx_efgh••••5678',
      scopes: ['mascot:train'],
      environment: 'sandbox',
      createdAt: '2026-01-02T10:00:00Z',
    },
  ];

  const addons: DevAddonRecord[] = [
    {
      id: 'a1',
      slug: 'bling-sync',
      name: '+Bling Stock',
      version: '1.0.0',
      description: 'Sincroniza estoque',
      author: 'Engenharia',
      extensionPoint: 'erp_stock_connector',
      endpointUrl: 'https://api.empresa.com/bling',
      subscribedEvents: ['catalog.stock_lookup'],
      timeoutMs: 6000,
      enabled: true,
      hasSigningSecret: true,
      signingSecretMasked: 'zsp_whsec_••••abcd',
      configSchemaJson: '{}',
      createdAt: '2026-01-01T10:00:00Z',
      updatedAt: '2026-01-01T10:00:00Z',
      lastTest: {
        testedAt: '2026-01-02T10:00:00Z',
        ok: true,
        statusCode: 200,
        latencyMs: 120,
        message: 'OK',
      },
    },
    {
      id: 'a2',
      slug: 'crm-hook',
      name: 'CRM Legacy',
      version: '1.0.0',
      description: 'Hook legado',
      author: 'Engenharia',
      extensionPoint: 'crm_event_webhook',
      endpointUrl: 'https://api.crm.com/hook',
      subscribedEvents: ['lead.created'],
      timeoutMs: 5000,
      enabled: false,
      hasSigningSecret: true,
      signingSecretMasked: 'zsp_whsec_••••wxyz',
      configSchemaJson: '{}',
      createdAt: '2026-01-01T10:00:00Z',
      updatedAt: '2026-01-01T10:00:00Z',
      lastTest: {
        testedAt: '2026-01-02T10:00:00Z',
        ok: false,
        statusCode: 502,
        latencyMs: 410,
        message: 'Erro 502',
      },
    },
  ];

  const summary = computeDevPortalSummary({
    tokens,
    addons,
    integrationsConfigured: {
      gemini: true,
      whatsapp: false,
      mcp: true,
    },
  });
  assert.equal(summary.totalTokens, 2);
  assert.equal(summary.productionTokens, 1);
  assert.equal(summary.totalAddons, 2);
  assert.equal(summary.activeAddons, 1);
  assert.equal(summary.pausedAddons, 1);
  assert.equal(summary.healthyAddons, 1);
  assert.equal(summary.failingAddons, 1);
  assert.equal(summary.integrationsReadyCount, 2);
  assert.equal(summary.integrationsTotalCount, 3);

  assert.equal(filterDevTokens(tokens, { search: '', env: 'production' }).length, 1);
  assert.equal(filterDevTokens(tokens, { search: 'mascot', env: 'all' }).length, 1);

  assert.equal(filterDevAddons(addons, { search: '', status: 'active' }).length, 1);
  assert.equal(filterDevAddons(addons, { search: '', status: 'paused' }).length, 1);
  assert.equal(filterDevAddons(addons, { search: '', status: 'failing' }).length, 1);
  assert.equal(filterDevAddons(addons, { search: 'bling', status: 'all' }).length, 1);

  assert.equal(escapeDevCsvCell('=1+1'), "'=1+1");
  const tokCsv = exportDevTokensToCsv(tokens);
  assert.ok(tokCsv.startsWith('\uFEFF'));
  assert.ok(tokCsv.includes("'=ERP Integracao"));
  assert.ok(tokCsv.includes('zsp_live_abcd••••1234'));

  const addonCsv = exportDevAddonsToCsv(addons);
  assert.ok(addonCsv.startsWith('\uFEFF'));
  assert.ok(addonCsv.includes("'+Bling Stock"));
  assert.ok(addonCsv.includes('zsp_whsec_••••abcd'));

  const epCsv = exportDevEndpointsToCsv(DEV_API_ENDPOINTS.slice(0, 3));
  assert.ok(epCsv.startsWith('\uFEFF'));
  assert.ok(epCsv.includes('Metodo'));

  const envCsv = exportDevEnvVarsToCsv(DEV_ENV_VARS_REFERENCE);
  assert.ok(envCsv.startsWith('\uFEFF'));
  assert.ok(envCsv.includes('Variavel'));
});

