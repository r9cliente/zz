import axios, { type AxiosRequestConfig } from 'axios';
import { assertPublicHttpsEndpoint } from './networkGuard.js';
import {
  extractStorefrontProductsFromHtml,
  normalizeStorefrontJsonProducts,
  type BackorderApprovalRequest,
  type ExternalStockConnectorConfig,
  type ExternalStockItemSnapshot,
} from '../shared/externalStockApi.js';

const USER_AGENT = 'ZapSaaSPro-StockConnector/2.0 (Axios)';
const MAX_REST_BYTES = 262_144; // 256 KB
const MAX_STOREFRONT_BYTES = 524_288; // 512 KB

interface StorefrontScanCacheEntry {
  expiresAt: number;
  items: ExternalStockItemSnapshot[];
  methodUsed: string;
  finalUrl: string;
}

const storefrontScanCache = new Map<string, StorefrontScanCacheEntry>();

async function safeAxiosRequest(params: {
  url: string;
  method: 'GET' | 'POST';
  label: string;
  headers?: Record<string, string>;
  data?: unknown;
  timeoutMs: number;
  maxBytes: number;
  allowSingleValidatedRedirect?: boolean;
}): Promise<{ status: number; data: string; contentType: string; finalUrl: string }> {
  const safeUrl = await assertPublicHttpsEndpoint(params.url, { label: params.label });

  const executeOnce = async (targetUrl: string) => {
    const config: AxiosRequestConfig = {
      url: targetUrl,
      method: params.method,
      headers: {
        'User-Agent': USER_AGENT,
        ...(params.headers ?? {}),
      },
      data: params.method === 'POST' ? params.data : undefined,
      timeout: Math.min(Math.max(params.timeoutMs, 1500), 10000),
      maxRedirects: 0,
      maxContentLength: params.maxBytes,
      maxBodyLength: params.maxBytes,
      responseType: 'text',
      transformResponse: [(raw) => raw],
      validateStatus: () => true,
    };
    return axios.request<string>(config);
  };

  let currentUrl = safeUrl.toString();
  let response = await executeOnce(currentUrl);

  if (
    params.allowSingleValidatedRedirect &&
    params.method === 'GET' &&
    response.status >= 300 &&
    response.status < 400 &&
    typeof response.headers.location === 'string' &&
    response.headers.location.trim().length > 0
  ) {
    const nextUrl = new URL(response.headers.location.trim(), currentUrl).toString();
    const verifiedRedirect = await assertPublicHttpsEndpoint(nextUrl, {
      label: `${params.label} (redirecionamento)`,
    });
    currentUrl = verifiedRedirect.toString();
    response = await executeOnce(currentUrl);
  }

  if (response.status >= 300 && response.status < 400) {
    throw new Error(`Redirecionamento HTTP bloqueado por segurança em ${params.label}.`);
  }

  const rawText = typeof response.data === 'string' ? response.data : String(response.data ?? '');
  if (rawText.length > params.maxBytes) {
    throw new Error(
      `Resposta de ${params.label} excedeu o limite seguro de ${Math.round(params.maxBytes / 1024)} KB.`,
    );
  }

  const contentType = String(response.headers['content-type'] ?? '').toLowerCase();
  return {
    status: response.status,
    data: rawText,
    contentType,
    finalUrl: currentUrl,
  };
}

/**
 * Executes a real-time stock lookup against the tenant's external REST API via Axios.
 */
export async function queryExternalStockViaAxios(params: {
  config: ExternalStockConnectorConfig;
  storedSecret?: string;
  query: string;
  quantity: number;
}): Promise<{ payload: unknown; status: number; latencyMs: number }> {
  const started = Date.now();
  const safeBase = await assertPublicHttpsEndpoint(params.config.apiUrl, {
    label: 'API REST de estoque externo',
  });

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (params.storedSecret && params.config.authType === 'bearer') {
    headers.Authorization = `Bearer ${params.storedSecret}`;
  } else if (params.storedSecret && params.config.authType === 'api_key_header') {
    headers[params.config.authHeaderName] = params.storedSecret;
  }

  const targetUrl = new URL(safeBase.toString());
  if (params.config.method === 'GET') {
    targetUrl.searchParams.set('q', params.query);
    targetUrl.searchParams.set('sku', params.query);
    targetUrl.searchParams.set('quantity', String(params.quantity));
  } else {
    headers['Content-Type'] = 'application/json';
  }

  const response = await safeAxiosRequest({
    url: targetUrl.toString(),
    method: params.config.method,
    label: 'API REST de estoque externo',
    headers,
    data:
      params.config.method === 'POST'
        ? {
            query: params.query,
            sku: params.query,
            quantity: params.quantity,
            includeSimilars: params.config.allowSimilars,
            includeBackorderQuote: params.config.allowBackorder,
          }
        : undefined,
    timeoutMs: params.config.timeoutMs,
    maxBytes: MAX_REST_BYTES,
    allowSingleValidatedRedirect: false,
  });

  const latencyMs = Math.max(1, Date.now() - started);
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`API externa retornou HTTP ${response.status}.`);
  }

  let parsed: unknown = {};
  try {
    parsed = response.data ? JSON.parse(response.data) : {};
  } catch {
    throw new Error(`API externa retornou HTTP ${response.status} com corpo não-JSON.`);
  }

  return { payload: parsed, status: response.status, latencyMs };
}

/**
 * Fallback scanner when a REST stock API is unavailable: uses Axios to fetch
 * public storefront JSON feeds (Shopify / WooCommerce) or HTML pages (JSON-LD,
 * OpenGraph, and storefront cards) directly from the virtual store link.
 */
export async function scanStorefrontWithAxios(params: {
  storefrontUrl: string;
  query?: string;
  timeoutMs?: number;
  cacheTtlSec?: number;
  bypassCache?: boolean;
}): Promise<{
  items: ExternalStockItemSnapshot[];
  methodUsed: string;
  latencyMs: number;
  finalUrl: string;
  warning?: string;
}> {
  const started = Date.now();
  const safeBase = await assertPublicHttpsEndpoint(params.storefrontUrl, {
    label: 'Loja virtual (varredura Axios)',
  });
  const origin = safeBase.origin;
  const cacheKey = `${safeBase.toString()}::${(params.query ?? '').trim().toLowerCase()}`;
  const ttlMs = Math.max(10, Math.min(3600, params.cacheTtlSec ?? 60)) * 1000;

  if (!params.bypassCache) {
    const cached = storefrontScanCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return {
        items: cached.items,
        methodUsed: `${cached.methodUsed} (cache)`,
        latencyMs: Math.max(1, Date.now() - started),
        finalUrl: cached.finalUrl,
      };
    }
  }

  const timeoutMs = Math.min(Math.max(params.timeoutMs ?? 5000, 1500), 10000);
  const collected: ExternalStockItemSnapshot[] = [];
  let methodUsed = 'html_axios';
  let finalUrl = safeBase.toString();

  // 1) Try lightweight Shopify-style /products.json probe on storefront origin
  try {
    const shopifyRes = await safeAxiosRequest({
      url: `${origin}/products.json?limit=30`,
      method: 'GET',
      label: 'Catálogo JSON da loja virtual',
      headers: { Accept: 'application/json' },
      timeoutMs: Math.min(timeoutMs, 3500),
      maxBytes: MAX_STOREFRONT_BYTES,
      allowSingleValidatedRedirect: true,
    });
    if (shopifyRes.status === 200 && shopifyRes.contentType.includes('json')) {
      const parsed = JSON.parse(shopifyRes.data) as unknown;
      const items = normalizeStorefrontJsonProducts(parsed, origin);
      if (items.length > 0) {
        collected.push(...items);
        methodUsed = 'shopify_json_axios';
        finalUrl = shopifyRes.finalUrl;
      }
    }
  } catch {
    // Not a Shopify JSON feed; continue to HTML & WooCommerce probes
  }

  // 2) Try WooCommerce Store API if Shopify JSON was empty
  if (collected.length === 0) {
    try {
      const searchSuffix = params.query?.trim()
        ? `&search=${encodeURIComponent(params.query.trim())}`
        : '';
      const wooRes = await safeAxiosRequest({
        url: `${origin}/wp-json/wc/store/v1/products?per_page=25${searchSuffix}`,
        method: 'GET',
        label: 'Catálogo WooCommerce da loja virtual',
        headers: { Accept: 'application/json' },
        timeoutMs: Math.min(timeoutMs, 3500),
        maxBytes: MAX_STOREFRONT_BYTES,
        allowSingleValidatedRedirect: true,
      });
      if (wooRes.status === 200 && wooRes.contentType.includes('json')) {
        const parsed = JSON.parse(wooRes.data) as unknown;
        const items = normalizeStorefrontJsonProducts(parsed, origin);
        if (items.length > 0) {
          collected.push(...items);
          methodUsed = 'woocommerce_json_axios';
          finalUrl = wooRes.finalUrl;
        }
      }
    } catch {
      // Not a WooCommerce Store API endpoint; proceed to HTML scraping via Axios
    }
  }

  // 3) Fetch the virtual storefront URL HTML directly via Axios (JSON-LD / OpenGraph / Cards)
  if (collected.length === 0) {
    const htmlRes = await safeAxiosRequest({
      url: safeBase.toString(),
      method: 'GET',
      label: 'Página da loja virtual',
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
      },
      timeoutMs,
      maxBytes: MAX_STOREFRONT_BYTES,
      allowSingleValidatedRedirect: true,
    });

    if (htmlRes.status >= 200 && htmlRes.status < 300) {
      finalUrl = htmlRes.finalUrl;
      const htmlItems = extractStorefrontProductsFromHtml(htmlRes.data, finalUrl);
      if (htmlItems.length > 0) {
        collected.push(...htmlItems);
        methodUsed = 'html_jsonld_axios';
      }
    } else {
      throw new Error(`Loja virtual retornou HTTP ${htmlRes.status} na varredura Axios.`);
    }
  }

  // 4) If a query was provided and we still have no items, probe common storefront search URL via Axios
  if (collected.length === 0 && params.query?.trim()) {
    const searchCandidates = [
      `${origin}/search?q=${encodeURIComponent(params.query.trim())}`,
      `${origin}/?s=${encodeURIComponent(params.query.trim())}`,
    ];
    for (const candidateUrl of searchCandidates) {
      try {
        const searchRes = await safeAxiosRequest({
          url: candidateUrl,
          method: 'GET',
          label: 'Busca na loja virtual',
          headers: {
            Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
            'Accept-Language': 'pt-BR,pt;q=0.9',
          },
          timeoutMs: Math.min(timeoutMs, 4000),
          maxBytes: MAX_STOREFRONT_BYTES,
          allowSingleValidatedRedirect: true,
        });
        if (searchRes.status >= 200 && searchRes.status < 300) {
          const found = extractStorefrontProductsFromHtml(searchRes.data, searchRes.finalUrl);
          if (found.length > 0) {
            collected.push(...found);
            methodUsed = 'storefront_search_axios';
            finalUrl = searchRes.finalUrl;
            break;
          }
        }
      } catch {
        // ignore search route mismatch
      }
    }
  }

  const latencyMs = Math.max(1, Date.now() - started);
  if (collected.length > 0) {
    storefrontScanCache.set(cacheKey, {
      expiresAt: Date.now() + ttlMs,
      items: collected,
      methodUsed,
      finalUrl,
    });
    if (storefrontScanCache.size > 60) {
      const oldestKey = storefrontScanCache.keys().next().value;
      if (oldestKey) storefrontScanCache.delete(oldestKey);
    }
  }

  return {
    items: collected,
    methodUsed,
    latencyMs,
    finalUrl,
    warning:
      collected.length === 0
        ? 'A página respondeu via Axios, mas não expôs dados estruturados (JSON-LD/produtos) no HTML inicial.'
        : undefined,
  };
}

/**
 * Dispatches a supplier backorder quotation request to the configured HTTPS webhook via Axios.
 */
export async function dispatchSupplierBackorderWebhookViaAxios(params: {
  webhookUrl: string;
  backorder: BackorderApprovalRequest;
  companyName: string;
  timeoutMs?: number;
}): Promise<{ delivered: boolean; status?: number; message: string }> {
  if (!params.webhookUrl.trim()) {
    return { delivered: false, message: 'Webhook de fornecedor não configurado.' };
  }
  try {
    const res = await safeAxiosRequest({
      url: params.webhookUrl,
      method: 'POST',
      label: 'Webhook do fornecedor',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      data: {
        event: 'backorder.quote_requested',
        companyName: params.companyName,
        requestId: params.backorder.id,
        sku: params.backorder.sku,
        productName: params.backorder.productName,
        quantity: params.backorder.quantity,
        estimatedUnitPriceBRL: params.backorder.estimatedUnitPriceBRL,
        supplierName: params.backorder.supplierName,
        requiresManagerApproval: params.backorder.requiresManagerApproval,
        createdAt: params.backorder.createdAt,
      },
      timeoutMs: Math.min(Math.max(params.timeoutMs ?? 5000, 1500), 8000),
      maxBytes: 65_536,
      allowSingleValidatedRedirect: false,
    });
    const ok = res.status >= 200 && res.status < 300;
    return {
      delivered: ok,
      status: res.status,
      message: ok
        ? `Cotação disparada via Axios para o fornecedor (HTTP ${res.status}).`
        : `Webhook do fornecedor retornou HTTP ${res.status}.`,
    };
  } catch (err) {
    return {
      delivered: false,
      message:
        err instanceof Error
          ? `Não foi possível notificar o webhook do fornecedor: ${err.message}`
          : 'Falha ao notificar o webhook do fornecedor.',
    };
  }
}
