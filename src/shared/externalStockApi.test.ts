import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBackorderDecision,
  buildExternalStockPromptBlock,
  createDefaultExternalStockConfig,
  extractStorefrontProductsFromHtml,
  lookupLocalCatalogWithFallback,
  maskSecretToken,
  matchStorefrontCatalogQuery,
  normalizeExternalStockLookupResponse,
  normalizeStorefrontJsonProducts,
  validateExternalStockConfig,
} from './externalStockApi.js';

describe('externalStockApi', () => {
  it('masks API tokens without revealing raw credentials', () => {
    assert.equal(maskSecretToken(''), '');
    assert.equal(maskSecretToken('abc'), '••••');
    assert.equal(maskSecretToken('sk_live_9876543210abcd'), '••••abcd');
  });

  it('validates external stock connector config including storefrontUrl and rejects insecure URLs or blocked headers', () => {
    const valid = validateExternalStockConfig({
      enabled: true,
      providerType: 'erp_sync',
      apiUrl: 'https://api.minhaloja.com.br/v1/estoque/consulta',
      storefrontUrl: 'minhaloja.com.br',
      enableAxiosStorefrontFallback: true,
      method: 'POST',
      authType: 'api_key_header',
      authHeaderName: 'X-ERP-Token',
      timeoutMs: 4500,
      cacheTtlSec: 120,
      allowSimilars: true,
      allowBackorder: true,
      managerApprovalThresholdBRL: 600,
      supplierName: 'Fornecedor Central',
      supplierWebhookUrl: 'https://fornecedor.exemplo.com.br/cotacoes',
    });
    assert.equal(valid.valid, true);
    if (valid.valid) {
      assert.equal(valid.data.storefrontUrl, 'https://minhaloja.com.br/');
      assert.equal(valid.data.enableAxiosStorefrontFallback, true);
    }

    const httpRejected = validateExternalStockConfig({
      apiUrl: 'http://api.minhaloja.com.br/estoque',
    });
    assert.equal(httpRejected.valid, false);

    const storefrontLocalhostRejected = validateExternalStockConfig({
      storefrontUrl: 'https://127.0.0.1/loja',
    });
    assert.equal(storefrontLocalhostRejected.valid, false);

    const storefrontHttpRejected = validateExternalStockConfig({
      storefrontUrl: 'http://minhaloja.com.br',
    });
    assert.equal(storefrontHttpRejected.valid, false);

    const localhostRejected = validateExternalStockConfig({
      apiUrl: 'https://localhost:8080/estoque',
    });
    assert.equal(localhostRejected.valid, false);

    const privateIpRejected = validateExternalStockConfig({
      supplierWebhookUrl: 'https://192.168.1.50/hook',
    });
    assert.equal(privateIpRejected.valid, false);

    const blockedHeaderRejected = validateExternalStockConfig({
      authType: 'api_key_header',
      authHeaderName: 'Host',
    });
    assert.equal(blockedHeaderRejected.valid, false);

    const badTimeout = validateExternalStockConfig({
      timeoutMs: 99999,
    });
    assert.equal(badTimeout.valid, false);
  });

  it('normalizes arbitrary ERP/storefront JSON payloads with similars and manager threshold', () => {
    const result = normalizeExternalStockLookupResponse({
      rawPayload: {
        product: {
          sku: 'NB-ULTRA-16',
          nome: 'Notebook Ultra 16GB',
          categoria: 'Informática',
          preco: 3200,
          estoque: 0,
        },
        similars: [
          {
            sku: 'NB-PRO-16',
            nome: 'Notebook Pro 16GB',
            categoria: 'Informática',
            preco: 3350,
            estoque: 5,
          },
        ],
        supplierEtaDays: 6,
      },
      query: 'NB-ULTRA-16',
      quantity: 1,
      latencyMs: 145,
      rawStatusCode: 200,
      config: {
        allowSimilars: true,
        allowBackorder: true,
        managerApprovalThresholdBRL: 1000,
        supplierName: 'Distribuidora Tech',
      },
    });

    assert.equal(result.source, 'external_api');
    assert.equal(result.status, 'out_of_stock');
    assert.equal(result.matchedItem?.sku, 'NB-ULTRA-16');
    assert.equal(result.similars.length, 1);
    assert.equal(result.similars[0].sku, 'NB-PRO-16');
    assert.equal(result.backorderOption.eligible, true);
    assert.equal(result.backorderOption.requiresManagerApproval, true);
    assert.equal(result.backorderOption.estimatedEtaDays, 6);
    assert.ok(result.whatsappSuggestedReply.includes('Notebook Pro 16GB'));
  });

  it('extracts products from storefront HTML via JSON-LD and HTML cards while blocking unsafe links', () => {
    const html = `
      <html><head>
        <script type="application/ld+json">
          {
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "Product",
                "name": "Tênis Corrida Carbon Pro 42",
                "sku": "TEN-CARB-42",
                "category": "Calçados",
                "url": "/produto/tenis-carbon-42",
                "image": "javascript:alert(1)",
                "offers": {
                  "@type": "Offer",
                  "price": "549.90",
                  "availability": "https://schema.org/OutOfStock"
                }
              },
              {
                "@type": "Product",
                "name": "Tênis Corrida Nitro Flex 42",
                "sku": "TEN-NITRO-42",
                "category": "Calçados",
                "url": "https://lojaexemplo.com.br/produto/tenis-nitro-42",
                "offers": {
                  "@type": "Offer",
                  "price": "489,90",
                  "availability": "https://schema.org/InStock"
                }
              }
            ]
          }
        </script>
      </head><body></body></html>
    `;

    const extracted = extractStorefrontProductsFromHtml(html, 'https://lojaexemplo.com.br/');
    assert.equal(extracted.length, 2);
    assert.equal(extracted[0].sku, 'TEN-CARB-42');
    assert.equal(extracted[0].availableQty, 0);
    assert.equal(extracted[0].productUrl, 'https://lojaexemplo.com.br/produto/tenis-carbon-42');
    assert.equal(extracted[0].imageUrl, undefined);
    assert.equal(extracted[1].sku, 'TEN-NITRO-42');
    assert.equal(extracted[1].priceBRL, 489.9);
    assert.ok(extracted[1].availableQty > 0);

    // Fallback matching against Axios-scanned items returns in-stock similar + backorder
    const lookup = matchStorefrontCatalogQuery({
      scannedItems: extracted,
      query: 'Tênis Corrida Carbon Pro 42',
      quantity: 2,
      latencyMs: 210,
      storefrontUrl: 'https://lojaexemplo.com.br/',
      scanMethod: 'json_ld_html',
      config: {
        allowSimilars: true,
        allowBackorder: true,
        managerApprovalThresholdBRL: 800,
        supplierName: 'Distribuidora Atlética',
      },
    });
    assert.equal(lookup.source, 'storefront_axios');
    assert.equal(lookup.status, 'out_of_stock');
    assert.equal(lookup.similars.length, 1);
    assert.equal(lookup.similars[0].sku, 'TEN-NITRO-42');
    assert.equal(lookup.backorderOption.eligible, true);
    assert.equal(lookup.backorderOption.requiresManagerApproval, true);
    assert.ok(lookup.whatsappSuggestedReply.includes('Tênis Corrida Nitro Flex 42'));
  });

  it('normalizes Shopify /products.json and WooCommerce Store API payloads cleanly', () => {
    const shopifyItems = normalizeStorefrontJsonProducts(
      {
        products: [
          {
            id: 901,
            title: 'Cafeteira Espresso Inox 15 Bar',
            handle: 'cafeteira-espresso-inox',
            product_type: 'Eletroportáteis',
            variants: [{ sku: 'CAF-15BAR', price: '799.00', available: true }],
          },
          {
            id: 902,
            title: 'Cafeteira Espresso Digital 20 Bar',
            handle: 'cafeteira-digital-20',
            product_type: 'Eletroportáteis',
            variants: [{ sku: 'CAF-20BAR', price: '980.00', available: false }],
          },
        ],
      },
      'https://cafeprime.com.br/',
    );
    assert.equal(shopifyItems.length, 2);
    assert.equal(shopifyItems[0].sku, 'CAF-15BAR');
    assert.ok(shopifyItems[0].availableQty > 0);
    assert.equal(shopifyItems[0].productUrl, 'https://cafeprime.com.br/products/cafeteira-espresso-inox');
    assert.equal(shopifyItems[1].availableQty, 0);

    const wooItems = normalizeStorefrontJsonProducts(
      [
        {
          id: 55,
          name: 'Mochila Executiva Impermeável',
          sku: 'MOC-EXEC-01',
          prices: { price: '25990', currency_minor_unit: 2 },
          is_in_stock: true,
          permalink: 'https://lojabags.com.br/produto/mochila-executiva',
          categories: [{ name: 'Mochilas' }],
        },
      ],
      'https://lojabags.com.br/',
    );
    assert.equal(wooItems.length, 1);
    assert.equal(wooItems[0].priceBRL, 259.9);
    assert.equal(wooItems[0].category, 'Mochilas');
  });

  it('builds AI prompt block when storefront Axios fallback or API is configured', () => {
    const cfg = createDefaultExternalStockConfig('Loja Exemplo');
    cfg.storefrontUrl = 'https://lojaexemplo.com.br/';
    cfg.storefrontScannedItems = [
      {
        sku: 'SKU-1',
        name: 'Fone Bluetooth ANC',
        category: 'Áudio',
        priceBRL: 349.9,
        availableQty: 4,
      },
    ];
    const block = buildExternalStockPromptBlock(cfg);
    assert.ok(block.includes('REGRAS DE ESTOQUE EXTERNO'));
    assert.ok(block.includes('https://lojaexemplo.com.br/'));
    assert.ok(block.includes('Fone Bluetooth ANC'));
  });

  it('resolves out-of-stock query locally with ranked in-stock similars and backorder quote', () => {
    const cfg = createDefaultExternalStockConfig('Loja Exemplo');
    const result = lookupLocalCatalogWithFallback({
      query: 'IND-INV-5000',
      quantity: 2,
      config: cfg,
    });

    assert.equal(result.source, 'catalog_fallback');
    assert.equal(result.status, 'out_of_stock');
    assert.equal(result.matchedItem?.sku, 'IND-INV-5000');
    assert.ok(result.similars.length >= 2);
    assert.equal(result.similars.every((s) => s.availableQty > 0), true);
    assert.equal(result.backorderOption.eligible, true);
    assert.equal(result.backorderOption.requiresManagerApproval, true);
    assert.ok(result.whatsappSuggestedReply.length > 40);
  });

  it('progresses supplier quote approval and manager approval transitions cleanly', () => {
    const cfg = createDefaultExternalStockConfig('Loja Exemplo');
    const pendingSupplier = cfg.backorderRequests.find(
      (item) => item.status === 'aguardando_fornecedor',
    );
    assert.ok(pendingSupplier);

    // Approve supplier on item below manager threshold -> directly aprovado
    const approvedDirect = applyBackorderDecision(pendingSupplier, 'approve_supplier', {
      supplierQuoteBRL: 279.9,
      supplierEtaDays: 3,
    });
    assert.equal(approvedDirect.supplierApproved, true);
    assert.equal(approvedDirect.status, 'aprovado');
    assert.equal(approvedDirect.supplierQuoteBRL, 279.9);
    assert.ok(approvedDirect.whatsappReplyPreview.includes('aprovado'));

    // Item requiring manager approval -> approve_manager -> aprovado -> mark_notified
    const pendingManager = cfg.backorderRequests.find(
      (item) => item.status === 'aguardando_gerente',
    );
    assert.ok(pendingManager);

    const managerOk = applyBackorderDecision(pendingManager, 'approve_manager');
    assert.equal(managerOk.managerApproved, true);
    assert.equal(managerOk.status, 'aprovado');

    const notified = applyBackorderDecision(managerOk, 'mark_notified');
    assert.equal(notified.status, 'cliente_notificado');

    const rejected = applyBackorderDecision(pendingManager, 'reject', {
      managerNote: 'Prazo acima de 15 dias',
    });
    assert.equal(rejected.status, 'recusado');
    assert.ok(rejected.whatsappReplyPreview.includes('Prazo acima de 15 dias'));
  });
});

