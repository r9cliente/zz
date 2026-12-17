import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEV_API_ENDPOINTS,
  buildOpenApiSpecDocument,
  createDefaultDevEnvironmentSettings,
  filterDevEndpoints,
  generateAddonScaffold,
  generateApiCodeSnippet,
  normalizeAddonSlug,
  validateDevAddonInput,
  validateDevSettingsPatch,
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
