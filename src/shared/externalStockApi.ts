import { STOCK_FALLBACK_CATALOG, type StockFallbackDemoItem } from './ecommercePlaybook.js';
import type { CatalogProduct } from './catalog.js';
import type { RegisteredSupplier } from './supplierDirectory.js';
import { validatePublicCrawlUrl } from './tenantKnowledge.js';

export type ExternalStockProviderType = 'custom_server' | 'erp_sync' | 'external_storefront';
export type ExternalStockAuthType = 'bearer' | 'api_key_header' | 'none';
export type BackorderApprovalStatus =
  | 'aguardando_fornecedor'
  | 'aguardando_gerente'
  | 'aprovado'
  | 'recusado'
  | 'cliente_notificado';

export interface BackorderApprovalRequest {
  id: string;
  sku: string;
  productName: string;
  customerName: string;
  customerPhone: string;
  quantity: number;
  estimatedUnitPriceBRL: number;
  supplierName: string;
  supplierQuoteBRL?: number;
  supplierEtaDays: number;
  requiresManagerApproval: boolean;
  supplierApproved: boolean;
  managerApproved: boolean;
  status: BackorderApprovalStatus;
  managerNote?: string;
  whatsappReplyPreview: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExternalStockConnectorConfig {
  enabled: boolean;
  providerType: ExternalStockProviderType;
  apiUrl: string;
  storefrontUrl: string;
  enableAxiosStorefrontFallback: boolean;
  method: 'GET' | 'POST';
  authType: ExternalStockAuthType;
  authHeaderName: string;
  authTokenMasked: string;
  hasAuthToken: boolean;
  timeoutMs: number;
  cacheTtlSec: number;
  allowSimilars: boolean;
  allowBackorder: boolean;
  managerApprovalThresholdBRL: number;
  supplierName: string;
  supplierWebhookUrl: string;
  suppliers?: RegisteredSupplier[];
  lastTestedAt?: string;
  lastTestOk?: boolean;
  lastTestMessage?: string;
  lastStorefrontScanAt?: string;
  lastStorefrontScanCount?: number;
  lastStorefrontScanMethod?: string;
  storefrontScannedItems?: ExternalStockItemSnapshot[];
  backorderRequests: BackorderApprovalRequest[];
}

export interface ExternalStockItemSnapshot {
  sku: string;
  name: string;
  category: string;
  priceBRL: number;
  availableQty: number;
  warehouse?: string;
  productUrl?: string;
  imageUrl?: string;
  similarityScore?: number;
  matchReason?: string;
}

export interface ExternalStockLookupResult {
  source: 'external_api' | 'storefront_axios' | 'catalog_fallback';
  latencyMs: number;
  query: string;
  status: 'in_stock' | 'low_stock' | 'out_of_stock';
  matchedItem: ExternalStockItemSnapshot | null;
  similars: ExternalStockItemSnapshot[];
  backorderOption: {
    eligible: boolean;
    supplierName: string;
    estimatedUnitPriceBRL: number;
    estimatedTotalBRL: number;
    estimatedEtaDays: number;
    requiresManagerApproval: boolean;
    reason: string;
  };
  whatsappSuggestedReply: string;
  rawStatusCode?: number;
  scannedStorefrontUrl?: string;
  scanMethod?: string;
  warning?: string;
}

const BLOCKED_HEADER_NAMES = new Set([
  'host',
  'content-length',
  'transfer-encoding',
  'connection',
  'cookie',
  'upgrade',
  'proxy-authorization',
]);

export function maskSecretToken(rawToken: string): string {
  const clean = rawToken.trim();
  if (!clean) return '';
  if (clean.length <= 4) return '••••';
  return `••••${clean.slice(-4)}`;
}

export function formatBrl(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(safe);
}

export function buildBackorderWhatsAppMessage(
  req: Pick<
    BackorderApprovalRequest,
    | 'customerName'
    | 'productName'
    | 'sku'
    | 'quantity'
    | 'supplierName'
    | 'supplierQuoteBRL'
    | 'estimatedUnitPriceBRL'
    | 'supplierEtaDays'
    | 'status'
    | 'managerNote'
  >,
): string {
  const firstName = req.customerName.trim().split(/\s+/)[0] || 'Cliente';
  const unitPrice = req.supplierQuoteBRL ?? req.estimatedUnitPriceBRL;
  const total = unitPrice * Math.max(1, req.quantity);

  if (req.status === 'aprovado' || req.status === 'cliente_notificado') {
    return (
      `Olá ${firstName}! Ótima notícia: o orçamento sob encomenda para ${req.quantity}x ${req.productName} ` +
      `(SKU ${req.sku}) foi aprovado pelo nosso time. Valor confirmado: ${formatBrl(total)} ` +
      `com prazo estimado de ${req.supplierEtaDays} dia(s) úteis. Posso enviar o link PIX para reservar seu pedido?`
    );
  }
  if (req.status === 'recusado') {
    const extra = req.managerNote?.trim() ? ` Motivo: ${req.managerNote.trim()}.` : '';
    return (
      `Olá ${firstName}, verificamos com o fornecedor ${req.supplierName} o item ${req.productName} ` +
      `(SKU ${req.sku}), mas não foi possível liberar sob encomenda neste momento.${extra} ` +
      `Posso te mostrar opções similares disponíveis a pronta entrega hoje?`
    );
  }
  if (req.status === 'aguardando_gerente') {
    return (
      `Olá ${firstName}! Já recebemos a cotação do fornecedor ${req.supplierName} para ${req.quantity}x ` +
      `${req.productName} (${formatBrl(total)}, prazo ${req.supplierEtaDays} dias úteis). ` +
      `Está apenas aguardando o aval final da gerência para liberarmos seu link de reserva.`
    );
  }
  return (
    `Olá ${firstName}! Como ${req.productName} (SKU ${req.sku}) zerou no estoque local, já abrimos ` +
    `cotação sob encomenda com ${req.supplierName} (estimativa ${req.supplierEtaDays} dias úteis). ` +
    `Assim que o orçamento for confirmado, te aviso aqui no WhatsApp.`
  );
}

export function createDefaultExternalStockConfig(
  companyName: string,
): ExternalStockConnectorConfig {
  const now = new Date().toISOString();
  const earlier = new Date(Date.now() - 42 * 60_000).toISOString();

  const item1Base = {
    id: 'bo-seed-1',
    sku: 'TEN-COR-42-PTO',
    productName: 'Tênis Runner Pro 42 Preto',
    customerName: 'Lucas Ferreira',
    customerPhone: '5511994321188',
    quantity: 2,
    estimatedUnitPriceBRL: 389.9,
    supplierName: 'Distribuidora Atlética Sul',
    supplierQuoteBRL: 369.9,
    supplierEtaDays: 4,
    requiresManagerApproval: true,
    supplierApproved: true,
    managerApproved: false,
    status: 'aguardando_gerente' as BackorderApprovalStatus,
    createdAt: earlier,
    updatedAt: earlier,
  };

  const item2Base = {
    id: 'bo-seed-2',
    sku: 'JAQ-IMP-G-AZL',
    productName: 'Jaqueta Corta-Vento Impermeável G Azul',
    customerName: 'Camila Duarte',
    customerPhone: '5521988120045',
    quantity: 1,
    estimatedUnitPriceBRL: 299.0,
    supplierName: 'Malharia & Têxtil Express',
    supplierEtaDays: 5,
    requiresManagerApproval: false,
    supplierApproved: false,
    managerApproved: false,
    status: 'aguardando_fornecedor' as BackorderApprovalStatus,
    createdAt: now,
    updatedAt: now,
  };

  return {
    enabled: true,
    providerType: 'erp_sync',
    apiUrl: '',
    storefrontUrl: '',
    enableAxiosStorefrontFallback: true,
    method: 'POST',
    authType: 'bearer',
    authHeaderName: 'X-Stock-API-Key',
    authTokenMasked: '',
    hasAuthToken: false,
    timeoutMs: 5000,
    cacheTtlSec: 60,
    allowSimilars: true,
    allowBackorder: true,
    managerApprovalThresholdBRL: 500,
    supplierName: `Fornecedor Homologado ${companyName}`.slice(0, 80),
    supplierWebhookUrl: '',
    storefrontScannedItems: [],
    backorderRequests: [
      { ...item1Base, whatsappReplyPreview: buildBackorderWhatsAppMessage(item1Base) },
      { ...item2Base, whatsappReplyPreview: buildBackorderWhatsAppMessage(item2Base) },
    ],
  };
}

export interface ExternalStockConfigValidationInput {
  enabled?: boolean;
  providerType?: string;
  apiUrl?: string;
  storefrontUrl?: string;
  enableAxiosStorefrontFallback?: boolean;
  method?: string;
  authType?: string;
  authHeaderName?: string;
  timeoutMs?: number;
  cacheTtlSec?: number;
  allowSimilars?: boolean;
  allowBackorder?: boolean;
  managerApprovalThresholdBRL?: number;
  supplierName?: string;
  supplierWebhookUrl?: string;
}

export function validateExternalStockConfig(
  input: ExternalStockConfigValidationInput,
):
  | {
      valid: true;
      data: Omit<
        ExternalStockConnectorConfig,
        | 'authTokenMasked'
        | 'hasAuthToken'
        | 'backorderRequests'
        | 'lastTestedAt'
        | 'lastTestOk'
        | 'lastTestMessage'
        | 'lastStorefrontScanAt'
        | 'lastStorefrontScanCount'
        | 'lastStorefrontScanMethod'
        | 'storefrontScannedItems'
      >;
    }
  | { valid: false; error: string } {
  const providerType: ExternalStockProviderType =
    input.providerType === 'custom_server' ||
    input.providerType === 'erp_sync' ||
    input.providerType === 'external_storefront'
      ? input.providerType
      : 'erp_sync';

  const method: 'GET' | 'POST' = input.method === 'GET' ? 'GET' : 'POST';

  const authType: ExternalStockAuthType =
    input.authType === 'bearer' || input.authType === 'api_key_header' || input.authType === 'none'
      ? input.authType
      : 'bearer';

  const authHeaderName = String(input.authHeaderName ?? 'X-Stock-API-Key').trim() || 'X-Stock-API-Key';
  if (authType === 'api_key_header') {
    if (!/^[A-Za-z0-9-]{2,64}$/.test(authHeaderName)) {
      return {
        valid: false,
        error: 'Nome do cabeçalho da API Key inválido (use apenas letras, números e hífen).',
      };
    }
    if (BLOCKED_HEADER_NAMES.has(authHeaderName.toLowerCase())) {
      return {
        valid: false,
        error: `Cabeçalho "${authHeaderName}" não é permitido para autenticação externa.`,
      };
    }
  }

  const apiUrl = String(input.apiUrl ?? '').trim();
  if (apiUrl) {
    const check = validatePublicCrawlUrl(apiUrl);
    if (!check.valid) {
      return { valid: false, error: `Endpoint de estoque: ${check.error}` };
    }
    if (!check.normalizedUrl.startsWith('https://')) {
      return { valid: false, error: 'O endpoint da API de estoque deve usar HTTPS.' };
    }
  }

  let storefrontUrl = String(input.storefrontUrl ?? '').trim();
  if (storefrontUrl) {
    const check = validatePublicCrawlUrl(storefrontUrl);
    if (!check.valid) {
      return { valid: false, error: `Link da loja virtual: ${check.error}` };
    }
    if (!check.normalizedUrl.startsWith('https://')) {
      return { valid: false, error: 'O link da loja virtual deve usar HTTPS público.' };
    }
    storefrontUrl = check.normalizedUrl;
  }

  const supplierWebhookUrl = String(input.supplierWebhookUrl ?? '').trim();
  if (supplierWebhookUrl) {
    const check = validatePublicCrawlUrl(supplierWebhookUrl);
    if (!check.valid) {
      return { valid: false, error: `Webhook do fornecedor: ${check.error}` };
    }
    if (!check.normalizedUrl.startsWith('https://')) {
      return { valid: false, error: 'O webhook do fornecedor deve usar HTTPS.' };
    }
  }

  const timeoutMs = Number(input.timeoutMs ?? 5000);
  if (!Number.isFinite(timeoutMs) || timeoutMs < 1500 || timeoutMs > 10000) {
    return { valid: false, error: 'Timeout deve ficar entre 1.500 ms e 10.000 ms.' };
  }

  const cacheTtlSec = Number(input.cacheTtlSec ?? 60);
  if (!Number.isFinite(cacheTtlSec) || cacheTtlSec < 10 || cacheTtlSec > 3600) {
    return { valid: false, error: 'TTL de cache deve ficar entre 10s e 3.600s.' };
  }

  const managerApprovalThresholdBRL = Number(input.managerApprovalThresholdBRL ?? 500);
  if (
    !Number.isFinite(managerApprovalThresholdBRL) ||
    managerApprovalThresholdBRL < 0 ||
    managerApprovalThresholdBRL > 500_000
  ) {
    return {
      valid: false,
      error: 'Limite de aval do gerente deve ser um valor entre R$ 0 e R$ 500.000.',
    };
  }

  const supplierName = String(input.supplierName ?? '').trim().slice(0, 80) || 'Fornecedor Principal';

  return {
    valid: true,
    data: {
      enabled: Boolean(input.enabled ?? true),
      providerType,
      apiUrl,
      storefrontUrl,
      enableAxiosStorefrontFallback: input.enableAxiosStorefrontFallback !== false,
      method,
      authType,
      authHeaderName,
      timeoutMs: Math.round(timeoutMs),
      cacheTtlSec: Math.round(cacheTtlSec),
      allowSimilars: input.allowSimilars !== false,
      allowBackorder: input.allowBackorder !== false,
      managerApprovalThresholdBRL: Number(managerApprovalThresholdBRL.toFixed(2)),
      supplierName,
      supplierWebhookUrl,
    },
  };
}

function normalizeTokens(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2);
}

function parseNumberField(obj: Record<string, unknown>, keys: string[], fallback = 0): number {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string' && val.trim() !== '' && Number.isFinite(Number(val))) {
      return Number(val);
    }
  }
  return fallback;
}

function parseStringField(obj: Record<string, unknown>, keys: string[], fallback = ''): string {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return fallback;
}

function toSnapshot(raw: Record<string, unknown>, fallbackName: string): ExternalStockItemSnapshot {
  const sku = parseStringField(raw, ['sku', 'code', 'codigo', 'id'], 'SKU-EXT');
  const name = parseStringField(raw, ['name', 'nome', 'title', 'produto'], fallbackName);
  const category = parseStringField(raw, ['category', 'categoria', 'group'], 'Geral');
  const priceBRL = parseNumberField(raw, ['priceBRL', 'price', 'preco', 'valor', 'unitPrice'], 0);
  const availableQty = Math.max(
    0,
    Math.floor(parseNumberField(raw, ['availableQty', 'stock', 'qty', 'quantity', 'estoque', 'saldo'], 0)),
  );
  const warehouse = parseStringField(raw, ['warehouse', 'deposito', 'cd', 'filial'], '') || undefined;
  return { sku, name, category, priceBRL, availableQty, warehouse };
}

function resolveStatus(qty: number): 'in_stock' | 'low_stock' | 'out_of_stock' {
  if (qty <= 0) return 'out_of_stock';
  if (qty <= 3) return 'low_stock';
  return 'in_stock';
}

export function buildLookupWhatsAppReply(result: Omit<ExternalStockLookupResult, 'whatsappSuggestedReply'>): string {
  const itemLabel = result.matchedItem
    ? `${result.matchedItem.name} (SKU ${result.matchedItem.sku})`
    : `"${result.query}"`;

  if (result.status !== 'out_of_stock' && result.matchedItem) {
    const priceText = result.matchedItem.priceBRL > 0 ? ` por ${formatBrl(result.matchedItem.priceBRL)}` : '';
    const urgency = result.status === 'low_stock' ? ` — restam apenas ${result.matchedItem.availableQty} unidade(s)!` : '';
    return `Temos ${itemLabel} em estoque (${result.matchedItem.availableQty} un.)${priceText}${urgency} Deseja que eu já gere o link PIX para envio imediato?`;
  }

  const lines: string[] = [
    `Consultei nosso estoque em tempo real e ${itemLabel} está temporariamente sem saldo pronta entrega.`,
  ];

  if (result.similars.length > 0) {
    const topSimilars = result.similars
      .slice(0, 2)
      .map((s) => `• ${s.name} (${formatBrl(s.priceBRL)} · ${s.availableQty} em estoque)`)
      .join('\n');
    lines.push(`Separei opções similares disponíveis agora:\n${topSimilars}`);
  }

  if (result.backorderOption.eligible) {
    const gateNote = result.backorderOption.requiresManagerApproval
      ? ' (sujeito a confirmação rápida com fornecedor e aval da gerência)'
      : ' (sujeito a confirmação de orçamento com o fornecedor)';
    lines.push(
      `Se preferir o modelo exato, também podemos solicitar sob encomenda com ${result.backorderOption.supplierName} ` +
        `por aprox. ${formatBrl(result.backorderOption.estimatedTotalBRL)} em ${result.backorderOption.estimatedEtaDays} dias úteis${gateNote}. Como prefere seguir?`,
    );
  }

  return lines.join('\n\n');
}

export function normalizeExternalStockLookupResponse(params: {
  rawPayload: unknown;
  query: string;
  quantity?: number;
  latencyMs: number;
  rawStatusCode?: number;
  config: Pick<
    ExternalStockConnectorConfig,
    'allowSimilars' | 'allowBackorder' | 'managerApprovalThresholdBRL' | 'supplierName'
  >;
}): ExternalStockLookupResult {
  const qtyWanted = Math.max(1, Math.floor(params.quantity ?? 1));
  const payload =
    params.rawPayload && typeof params.rawPayload === 'object'
      ? (params.rawPayload as Record<string, unknown>)
      : {};

  let matchedItem: ExternalStockItemSnapshot | null = null;
  let rawSimilars: Record<string, unknown>[] = [];

  if (payload.product && typeof payload.product === 'object') {
    matchedItem = toSnapshot(payload.product as Record<string, unknown>, params.query);
  } else if (Array.isArray(payload.items) && payload.items.length > 0) {
    const first = payload.items[0];
    if (first && typeof first === 'object') {
      matchedItem = toSnapshot(first as Record<string, unknown>, params.query);
    }
    rawSimilars = payload.items
      .slice(1)
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
  } else if (
    'stock' in payload ||
    'qty' in payload ||
    'quantity' in payload ||
    'availableQty' in payload ||
    'estoque' in payload ||
    'sku' in payload
  ) {
    matchedItem = toSnapshot(payload, params.query);
  }

  const explicitSimilars = Array.isArray(payload.similars)
    ? payload.similars
    : Array.isArray(payload.alternatives)
      ? payload.alternatives
      : [];
  for (const alt of explicitSimilars) {
    if (alt && typeof alt === 'object') {
      rawSimilars.push(alt as Record<string, unknown>);
    }
  }

  const similars = params.config.allowSimilars
    ? rawSimilars
        .map((s) => toSnapshot(s, 'Produto similar'))
        .filter((s) => s.availableQty > 0 && s.sku !== matchedItem?.sku)
        .slice(0, 4)
    : [];

  const availableQty = matchedItem?.availableQty ?? 0;
  const status = resolveStatus(availableQty);
  const unitPrice = matchedItem?.priceBRL || similars[0]?.priceBRL || 199.9;
  const estimatedTotalBRL = Number((unitPrice * qtyWanted).toFixed(2));
  const requiresManagerApproval =
    estimatedTotalBRL >= params.config.managerApprovalThresholdBRL;

  const backorderOption = {
    eligible: params.config.allowBackorder && status === 'out_of_stock',
    supplierName:
      parseStringField(payload, ['supplierName', 'fornecedor'], params.config.supplierName) ||
      params.config.supplierName,
    estimatedUnitPriceBRL: unitPrice,
    estimatedTotalBRL,
    estimatedEtaDays: Math.max(
      1,
      Math.floor(parseNumberField(payload, ['supplierEtaDays', 'leadTimeDays', 'prazoDias'], 4)),
    ),
    requiresManagerApproval,
    reason: requiresManagerApproval
      ? `Pedido acima de ${formatBrl(params.config.managerApprovalThresholdBRL)}: requer cotação do fornecedor + aval do gerente.`
      : 'Dentro da alçada automática: libera após confirmação do orçamento do fornecedor.',
  };

  const partial: Omit<ExternalStockLookupResult, 'whatsappSuggestedReply'> = {
    source: 'external_api',
    latencyMs: params.latencyMs,
    query: params.query,
    status,
    matchedItem,
    similars,
    backorderOption,
    rawStatusCode: params.rawStatusCode,
  };

  return {
    ...partial,
    whatsappSuggestedReply: buildLookupWhatsAppReply(partial),
  };
}

function buildUnifiedCatalogPool(tenantCatalog: readonly CatalogProduct[]): Array<{
  sku: string;
  name: string;
  category: string;
  priceBRL: number;
  availableQty: number;
  warehouse: string;
  supplierName: string;
  supplierEtaDays: number;
  keywords: string[];
  curatedSimilars?: ExternalStockItemSnapshot[];
}> {
  const fromFallback = STOCK_FALLBACK_CATALOG.flatMap((item: StockFallbackDemoItem) => {
    const curatedSimilars: ExternalStockItemSnapshot[] = item.similars.map((sim) => ({
      sku: sim.sku,
      name: sim.name,
      category: item.category.split('·')[0].trim(),
      priceBRL: sim.priceBRL,
      availableQty: sim.inStockQty,
      warehouse: sim.deliveryEta,
      similarityScore: 95,
      matchReason: sim.matchReason,
    }));

    const baseEntry = {
      sku: item.sku,
      name: item.name,
      category: item.category.split('·')[0].trim(),
      priceBRL: item.priceBRL,
      availableQty: item.inStockQty,
      warehouse: item.warehouseLabel,
      supplierName: item.supplierQuote.supplierName,
      supplierEtaDays: item.supplierQuote.leadTimeDays,
      keywords: [item.sku, item.name, item.category, item.customerRequest],
      curatedSimilars,
    };

    const similarEntries = item.similars.map((sim) => ({
      sku: sim.sku,
      name: sim.name,
      category: item.category.split('·')[0].trim(),
      priceBRL: sim.priceBRL,
      availableQty: sim.inStockQty,
      warehouse: sim.deliveryEta,
      supplierName: item.supplierQuote.supplierName,
      supplierEtaDays: item.supplierQuote.leadTimeDays,
      keywords: [sim.sku, sim.name, item.category, sim.matchReason],
    }));

    return [baseEntry, ...similarEntries];
  });

  const fromTenant = tenantCatalog.map((item) => ({
    sku: (item.retailerId || item.id).toUpperCase().slice(0, 18),
    name: item.name,
    category: item.category,
    priceBRL: item.priceBRL,
    availableQty: item.availability === 'in_stock' ? 7 : 0,
    warehouse: 'Catálogo Local da Loja',
    supplierName: 'Fornecedor Homologado',
    supplierEtaDays: 4,
    keywords: [item.id, item.retailerId ?? '', item.name, item.category, item.description],
  }));

  return [...fromFallback, ...fromTenant];
}

export function lookupLocalCatalogWithFallback(params: {
  query: string;
  quantity?: number;
  tenantCatalog?: readonly CatalogProduct[];
  config: Pick<
    ExternalStockConnectorConfig,
    'allowSimilars' | 'allowBackorder' | 'managerApprovalThresholdBRL' | 'supplierName'
  >;
  warning?: string;
}): ExternalStockLookupResult {
  const started = Date.now();
  const cleanQuery = params.query.trim();
  const qtyWanted = Math.max(1, Math.floor(params.quantity ?? 1));
  const queryTokens = normalizeTokens(cleanQuery);
  const pool = buildUnifiedCatalogPool(params.tenantCatalog ?? []);

  const scored = pool.map((entry) => {
    const skuLower = entry.sku.toLowerCase();
    const qLower = cleanQuery.toLowerCase();
    let score = 0;
    if (skuLower === qLower) score += 100;
    else if (skuLower.includes(qLower) || qLower.includes(skuLower)) score += 60;

    const entryTokens = normalizeTokens(entry.keywords.join(' '));
    const entrySet = new Set(entryTokens);
    for (const token of queryTokens) {
      if (entrySet.has(token)) score += 18;
      else if (entryTokens.some((et) => et.includes(token) || token.includes(et))) score += 8;
    }
    return { entry, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored[0];
  const matchedEntry = top && top.score >= 16 ? top.entry : null;

  const matchedItem: ExternalStockItemSnapshot = matchedEntry
    ? {
        sku: matchedEntry.sku,
        name: matchedEntry.name,
        category: matchedEntry.category,
        priceBRL: matchedEntry.priceBRL,
        availableQty: matchedEntry.availableQty,
        warehouse: matchedEntry.warehouse,
      }
    : {
        sku: `EXT-${cleanQuery.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'ITEM'}`,
        name: cleanQuery,
        category: 'Sob Consulta',
        priceBRL: 289.9,
        availableQty: 0,
        warehouse: 'Estoque Externo',
      };

  const targetCategory = matchedEntry?.category.toLowerCase() ?? '';
  let similars: ExternalStockItemSnapshot[] = [];
  if (params.config.allowSimilars) {
    if (matchedEntry?.curatedSimilars && matchedEntry.curatedSimilars.length > 0) {
      similars = matchedEntry.curatedSimilars.filter((s) => s.availableQty > 0).slice(0, 3);
    } else {
      similars = scored
        .filter((s) => s.entry.sku !== matchedItem.sku && s.entry.availableQty > 0)
        .map((s) => {
          const sameCategory =
            targetCategory && s.entry.category.toLowerCase() === targetCategory ? 45 : 0;
          const totalScore = s.score + sameCategory;
          return {
            sku: s.entry.sku,
            name: s.entry.name,
            category: s.entry.category,
            priceBRL: s.entry.priceBRL,
            availableQty: s.entry.availableQty,
            warehouse: s.entry.warehouse,
            similarityScore: Math.min(98, Math.max(68, 60 + totalScore)),
            matchReason: sameCategory
              ? `Mesma categoria (${s.entry.category}) com pronta entrega`
              : 'Alternativa disponível em estoque',
          };
        })
        .sort((a, b) => (b.similarityScore ?? 0) - (a.similarityScore ?? 0))
        .slice(0, 3);
    }
  }

  const status = resolveStatus(matchedItem.availableQty);
  const supplierName = matchedEntry?.supplierName || params.config.supplierName;
  const estimatedEtaDays = matchedEntry?.supplierEtaDays ?? 4;
  const estimatedTotalBRL = Number((matchedItem.priceBRL * qtyWanted).toFixed(2));
  const requiresManagerApproval =
    estimatedTotalBRL >= params.config.managerApprovalThresholdBRL;

  const partial: Omit<ExternalStockLookupResult, 'whatsappSuggestedReply'> = {
    source: 'catalog_fallback',
    latencyMs: Math.max(12, Date.now() - started),
    query: cleanQuery,
    status,
    matchedItem,
    similars,
    backorderOption: {
      eligible: params.config.allowBackorder && status === 'out_of_stock',
      supplierName,
      estimatedUnitPriceBRL: matchedItem.priceBRL,
      estimatedTotalBRL,
      estimatedEtaDays,
      requiresManagerApproval,
      reason: requiresManagerApproval
        ? `Total ${formatBrl(estimatedTotalBRL)} atinge alçada de ${formatBrl(params.config.managerApprovalThresholdBRL)}: requer orçamento do fornecedor e aval do gerente.`
        : `Total ${formatBrl(estimatedTotalBRL)} dentro da alçada: aprova assim que o fornecedor confirmar o orçamento.`,
    },
    warning: params.warning,
  };

  return {
    ...partial,
    whatsappSuggestedReply: buildLookupWhatsAppReply(partial),
  };
}

export type BackorderDecisionAction =
  | 'approve_supplier'
  | 'approve_manager'
  | 'reject'
  | 'mark_notified';

export function applyBackorderDecision(
  existing: BackorderApprovalRequest,
  action: BackorderDecisionAction,
  options?: {
    supplierQuoteBRL?: number;
    supplierEtaDays?: number;
    managerNote?: string;
  },
): BackorderApprovalRequest {
  const now = new Date().toISOString();
  const next: BackorderApprovalRequest = {
    ...existing,
    supplierQuoteBRL:
      typeof options?.supplierQuoteBRL === 'number' &&
      Number.isFinite(options.supplierQuoteBRL) &&
      options.supplierQuoteBRL > 0
        ? Number(options.supplierQuoteBRL.toFixed(2))
        : existing.supplierQuoteBRL,
    supplierEtaDays:
      typeof options?.supplierEtaDays === 'number' &&
      Number.isFinite(options.supplierEtaDays) &&
      options.supplierEtaDays >= 1
        ? Math.min(60, Math.round(options.supplierEtaDays))
        : existing.supplierEtaDays,
    managerNote:
      typeof options?.managerNote === 'string'
        ? options.managerNote.trim().slice(0, 200)
        : existing.managerNote,
    updatedAt: now,
  };

  if (action === 'approve_supplier') {
    next.supplierApproved = true;
    if (next.requiresManagerApproval && !next.managerApproved) {
      next.status = 'aguardando_gerente';
    } else {
      next.status = 'aprovado';
    }
  } else if (action === 'approve_manager') {
    next.managerApproved = true;
    next.supplierApproved = true;
    next.status = 'aprovado';
  } else if (action === 'reject') {
    next.status = 'recusado';
  } else if (action === 'mark_notified') {
    next.status = 'cliente_notificado';
  }

  next.whatsappReplyPreview = buildBackorderWhatsAppMessage(next);
  return next;
}

function decodeBasicHtmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseLocalizedPrice(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
    return Number(raw.toFixed(2));
  }
  if (typeof raw !== 'string') return 0;
  const cleaned = raw.replace(/[^\d.,]/g, '').trim();
  if (!cleaned) return 0;

  // Brazilian format "1.299,90" or "299,90"
  if (cleaned.includes(',') && (!cleaned.includes('.') || cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.'))) {
    const normalized = cleaned.replace(/\./g, '').replace(',', '.');
    const parsed = Number(normalized);
    return Number.isFinite(parsed) && parsed >= 0 ? Number(parsed.toFixed(2)) : 0;
  }

  const normalized = cleaned.replace(/,/g, '');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? Number(parsed.toFixed(2)) : 0;
}

function resolveSafeHttpsLink(rawUrl: unknown, baseUrl: string): string | undefined {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return undefined;
  try {
    const resolved = new URL(rawUrl.trim(), baseUrl);
    if (resolved.protocol !== 'https:') return undefined;
    return resolved.toString();
  } catch {
    return undefined;
  }
}

function deriveSkuFromName(name: string, index: number): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 14);
  return slug ? `WEB-${slug}` : `WEB-ITEM-${index + 1}`;
}

function parseSchemaAvailabilityToQty(rawAvailability: unknown): number {
  const text = String(rawAvailability ?? '').toLowerCase();
  if (!text) return 5;
  if (
    text.includes('outofstock') ||
    text.includes('out_of_stock') ||
    text.includes('soldout') ||
    text.includes('discontinued') ||
    text.includes('esgotado') ||
    text.includes('indisponivel')
  ) {
    return 0;
  }
  if (text.includes('limited') || text.includes('ultimas')) {
    return 2;
  }
  if (text.includes('preorder') || text.includes('backorder')) {
    return 0;
  }
  return 6;
}

function collectJsonLdProducts(node: unknown, out: Record<string, unknown>[]): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) collectJsonLdProducts(item, out);
    return;
  }

  const obj = node as Record<string, unknown>;
  const rawType = obj['@type'];
  const types = Array.isArray(rawType)
    ? rawType.map((t) => String(t).toLowerCase())
    : typeof rawType === 'string'
      ? [rawType.toLowerCase()]
      : [];

  if (types.includes('product') || types.includes('productgroup')) {
    out.push(obj);
  }
  if (Array.isArray(obj['@graph'])) {
    collectJsonLdProducts(obj['@graph'], out);
  }
  if (Array.isArray(obj.itemListElement)) {
    for (const el of obj.itemListElement) {
      if (el && typeof el === 'object') {
        const elObj = el as Record<string, unknown>;
        collectJsonLdProducts(elObj.item ?? elObj, out);
      }
    }
  }
  if (obj.mainEntity && typeof obj.mainEntity === 'object') {
    collectJsonLdProducts(obj.mainEntity, out);
  }
}

function dedupeStorefrontSnapshots(items: ExternalStockItemSnapshot[]): ExternalStockItemSnapshot[] {
  const seen = new Set<string>();
  const result: ExternalStockItemSnapshot[] = [];
  for (const item of items) {
    const cleanName = item.name.trim();
    if (cleanName.length < 2) continue;
    const key = `${item.sku.toLowerCase()}::${cleanName.toLowerCase().slice(0, 48)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      ...item,
      name: cleanName.slice(0, 140),
      sku: item.sku.slice(0, 40),
      category: item.category.slice(0, 60) || 'Loja Virtual',
    });
    if (result.length >= 40) break;
  }
  return result;
}

/**
 * Normalizes public JSON payloads returned by common e-commerce storefronts
 * (Shopify /products.json, WooCommerce /wp-json/wc/store/v1/products, or generic item arrays).
 */
export function normalizeStorefrontJsonProducts(
  rawPayload: unknown,
  baseUrl: string,
): ExternalStockItemSnapshot[] {
  const snapshots: ExternalStockItemSnapshot[] = [];
  let hostLabel = 'Loja Virtual';
  try {
    hostLabel = new URL(baseUrl).hostname.replace(/^www\./, '');
  } catch {
    hostLabel = 'Loja Virtual';
  }

  // Shopify / Nuvemshop-like { products: [...] }
  if (
    rawPayload &&
    typeof rawPayload === 'object' &&
    Array.isArray((rawPayload as Record<string, unknown>).products)
  ) {
    const products = (rawPayload as { products: unknown[] }).products;
    products.forEach((entry, idx) => {
      if (!entry || typeof entry !== 'object') return;
      const p = entry as Record<string, unknown>;
      const title = decodeBasicHtmlEntities(String(p.title ?? p.name ?? ''));
      if (!title) return;
      const variants = Array.isArray(p.variants) ? p.variants : [];
      const firstVariant =
        variants.find((v) => v && typeof v === 'object' && (v as Record<string, unknown>).available !== false) ??
        variants[0];
      const vObj = firstVariant && typeof firstVariant === 'object' ? (firstVariant as Record<string, unknown>) : {};
      const sku = String(vObj.sku ?? p.sku ?? p.id ?? '').trim() || deriveSkuFromName(title, idx);
      const priceBRL = parseLocalizedPrice(vObj.price ?? p.price);
      const explicitQty = parseNumberField(vObj, ['inventory_quantity', 'stock', 'qty', 'availableQty'], -1);
      const availableQty =
        explicitQty >= 0
          ? Math.floor(explicitQty)
          : vObj.available === false
            ? 0
            : variants.some((v) => v && typeof v === 'object' && (v as Record<string, unknown>).available === true)
              ? 6
              : vObj.available === true
                ? 6
                : 0;
      const handle = typeof p.handle === 'string' && p.handle.trim() ? `/products/${p.handle.trim()}` : undefined;
      const images = Array.isArray(p.images) ? p.images : [];
      const firstImg =
        images[0] && typeof images[0] === 'object'
          ? (images[0] as Record<string, unknown>).src
          : typeof images[0] === 'string'
            ? images[0]
            : undefined;

      snapshots.push({
        sku,
        name: title,
        category: decodeBasicHtmlEntities(String(p.product_type ?? p.category ?? 'Loja Virtual')) || 'Loja Virtual',
        priceBRL,
        availableQty,
        warehouse: `Loja Virtual (${hostLabel})`,
        productUrl: resolveSafeHttpsLink(p.url ?? handle, baseUrl),
        imageUrl: resolveSafeHttpsLink(firstImg, baseUrl),
      });
    });
    return dedupeStorefrontSnapshots(snapshots);
  }

  // WooCommerce Store API or generic array
  const list = Array.isArray(rawPayload)
    ? rawPayload
    : rawPayload && typeof rawPayload === 'object' && Array.isArray((rawPayload as Record<string, unknown>).items)
      ? ((rawPayload as Record<string, unknown>).items as unknown[])
      : [];

  list.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const item = entry as Record<string, unknown>;
    const name = decodeBasicHtmlEntities(String(item.name ?? item.title ?? item.produto ?? ''));
    if (!name) return;

    let priceBRL = parseLocalizedPrice(item.priceBRL ?? item.price ?? item.preco);
    if (priceBRL === 0 && item.prices && typeof item.prices === 'object') {
      const wcPrices = item.prices as Record<string, unknown>;
      const minorUnit = Math.max(0, Math.min(4, Number(wcPrices.currency_minor_unit ?? 2) || 2));
      const rawMinor = Number(wcPrices.price ?? wcPrices.sale_price ?? wcPrices.regular_price ?? 0);
      if (Number.isFinite(rawMinor) && rawMinor > 0) {
        priceBRL = Number((rawMinor / 10 ** minorUnit).toFixed(2));
      }
    }

    const explicitQty = parseNumberField(
      item,
      ['availableQty', 'stock_quantity', 'stock', 'qty', 'estoque'],
      -1,
    );
    const availableQty =
      explicitQty >= 0
        ? Math.floor(explicitQty)
        : item.is_in_stock === false || item.in_stock === false
          ? 0
          : item.is_in_stock === true || item.in_stock === true
            ? 6
            : parseSchemaAvailabilityToQty(item.availability ?? item.stock_status);

    const categories = Array.isArray(item.categories) ? item.categories : [];
    const firstCat =
      categories[0] && typeof categories[0] === 'object'
        ? String((categories[0] as Record<string, unknown>).name ?? '')
        : '';

    const images = Array.isArray(item.images) ? item.images : [];
    const firstImg =
      images[0] && typeof images[0] === 'object'
        ? (images[0] as Record<string, unknown>).src
        : typeof item.image === 'string'
          ? item.image
          : undefined;

    snapshots.push({
      sku: String(item.sku ?? item.code ?? item.id ?? '').trim() || deriveSkuFromName(name, idx),
      name,
      category: decodeBasicHtmlEntities(firstCat || String(item.category ?? 'Loja Virtual')) || 'Loja Virtual',
      priceBRL,
      availableQty,
      warehouse: `Loja Virtual (${hostLabel})`,
      productUrl: resolveSafeHttpsLink(item.permalink ?? item.url, baseUrl),
      imageUrl: resolveSafeHttpsLink(firstImg, baseUrl),
    });
  });

  return dedupeStorefrontSnapshots(snapshots);
}

/**
 * Extracts products, prices, SKUs, and availability from any virtual store HTML
 * fetched via Axios (JSON-LD Schema.org, OpenGraph product meta, or HTML price blocks).
 */
export function extractStorefrontProductsFromHtml(
  html: string,
  baseUrl: string,
): ExternalStockItemSnapshot[] {
  if (!html || typeof html !== 'string') return [];

  let hostLabel = 'Loja Virtual';
  try {
    hostLabel = new URL(baseUrl).hostname.replace(/^www\./, '');
  } catch {
    hostLabel = 'Loja Virtual';
  }

  const snapshots: ExternalStockItemSnapshot[] = [];

  // 1) Schema.org JSON-LD scripts (standard on VTEX, Shopify, Nuvemshop, Tray, Woo, Magento)
  const jsonLdRegex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = jsonLdRegex.exec(html)) !== null) {
    const rawBlock = match[1]?.trim();
    if (!rawBlock || rawBlock.length > 200_000) continue;
    try {
      const parsed = JSON.parse(rawBlock) as unknown;
      const rawProducts: Record<string, unknown>[] = [];
      collectJsonLdProducts(parsed, rawProducts);

      for (const prod of rawProducts) {
        const name = decodeBasicHtmlEntities(String(prod.name ?? ''));
        if (!name) continue;

        const offersRaw = prod.offers;
        const offersList = Array.isArray(offersRaw)
          ? offersRaw
          : offersRaw && typeof offersRaw === 'object'
            ? [offersRaw]
            : [];
        const firstOffer =
          (offersList.find(
            (o) =>
              o &&
              typeof o === 'object' &&
              parseSchemaAvailabilityToQty((o as Record<string, unknown>).availability) > 0,
          ) as Record<string, unknown> | undefined) ??
          (offersList[0] as Record<string, unknown> | undefined) ??
          {};

        const priceBRL = parseLocalizedPrice(
          firstOffer.price ?? firstOffer.lowPrice ?? prod.price ?? 0,
        );
        const explicitQty = parseNumberField(
          firstOffer,
          ['inventoryLevel', 'availableQty', 'stock'],
          -1,
        );
        const availableQty =
          explicitQty >= 0
            ? Math.floor(explicitQty)
            : parseSchemaAvailabilityToQty(firstOffer.availability);

        const rawImage = Array.isArray(prod.image) ? prod.image[0] : prod.image;
        const imageStr =
          typeof rawImage === 'string'
            ? rawImage
            : rawImage && typeof rawImage === 'object'
              ? String((rawImage as Record<string, unknown>).url ?? '')
              : '';

        const sku =
          String(prod.sku ?? prod.mpn ?? prod.gtin13 ?? firstOffer.sku ?? '').trim() ||
          deriveSkuFromName(name, snapshots.length);

        const brandObj =
          prod.brand && typeof prod.brand === 'object'
            ? String((prod.brand as Record<string, unknown>).name ?? '')
            : typeof prod.brand === 'string'
              ? prod.brand
              : '';

        snapshots.push({
          sku,
          name,
          category:
            decodeBasicHtmlEntities(String(prod.category ?? brandObj ?? 'Loja Virtual')) ||
            'Loja Virtual',
          priceBRL,
          availableQty,
          warehouse: `Loja Virtual (${hostLabel})`,
          productUrl: resolveSafeHttpsLink(firstOffer.url ?? prod.url, baseUrl),
          imageUrl: resolveSafeHttpsLink(imageStr, baseUrl),
        });
      }
    } catch {
      // Ignore malformed JSON-LD script blocks safely
    }
  }

  // 2) OpenGraph / Product meta tags (common on single product pages)
  const getMetaContent = (attr: string): string => {
    const escaped = attr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re1 = new RegExp(
      `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
      'i',
    );
    const re2 = new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`,
      'i',
    );
    return decodeBasicHtmlEntities((html.match(re1)?.[1] ?? html.match(re2)?.[1] ?? '').trim());
  };

  if (snapshots.length === 0) {
    const ogTitle = getMetaContent('og:title') || getMetaContent('twitter:title');
    const ogPrice =
      getMetaContent('product:price:amount') ||
      getMetaContent('og:price:amount') ||
      getMetaContent('price');
    const ogAvailability =
      getMetaContent('product:availability') || getMetaContent('og:availability');
    const ogSku = getMetaContent('product:retailer_item_id') || getMetaContent('product:sku');
    const ogImage = getMetaContent('og:image');
    const ogUrl = getMetaContent('og:url');

    if (ogTitle && (ogPrice || ogAvailability || ogSku)) {
      snapshots.push({
        sku: ogSku || deriveSkuFromName(ogTitle, 0),
        name: ogTitle,
        category: getMetaContent('product:category') || 'Loja Virtual',
        priceBRL: parseLocalizedPrice(ogPrice),
        availableQty: parseSchemaAvailabilityToQty(ogAvailability),
        warehouse: `Loja Virtual (${hostLabel})`,
        productUrl: resolveSafeHttpsLink(ogUrl || baseUrl, baseUrl),
        imageUrl: resolveSafeHttpsLink(ogImage, baseUrl),
      });
    }
  }

  // 3) Lightweight HTML product card fallback (heading/anchor + R$ price nearby)
  if (snapshots.length === 0) {
    const strippedScripts = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ');
    const cardRegex =
      /<(?:article|div|li)[^>]*class=["'][^"']*(?:product|produto|item-card|showcase|vitrine)[^"']*["'][^>]*>([\s\S]{30,1800}?)<\/(?:article|div|li)>/gi;
    let cardMatch: RegExpExecArray | null;
    while ((cardMatch = cardRegex.exec(strippedScripts)) !== null && snapshots.length < 24) {
      const chunk = cardMatch[1] ?? '';
      const priceMatch = chunk.match(/R\$\s*([\d.]+,\d{2}|\d+(?:\.\d{2})?)/i);
      if (!priceMatch?.[1]) continue;
      const titleMatch =
        chunk.match(/<(?:h2|h3|h4|a)[^>]*>([\s\S]{4,140}?)<\/(?:h2|h3|h4|a)>/i) ??
        chunk.match(/title=["']([^"']{4,120})["']/i);
      const name = decodeBasicHtmlEntities(titleMatch?.[1] ?? '');
      if (name.length < 4) continue;
      const hrefMatch = chunk.match(/href=["']([^"']+)["']/i);
      const outOfStock = /esgotado|indispon[ií]vel|avise-me|sem estoque/i.test(chunk);

      snapshots.push({
        sku: deriveSkuFromName(name, snapshots.length),
        name,
        category: 'Vitrine HTML',
        priceBRL: parseLocalizedPrice(priceMatch[1]),
        availableQty: outOfStock ? 0 : 5,
        warehouse: `Loja Virtual (${hostLabel})`,
        productUrl: resolveSafeHttpsLink(hrefMatch?.[1], baseUrl),
      });
    }
  }

  return dedupeStorefrontSnapshots(snapshots);
}

/**
 * Matches a customer product query against products discovered via Axios storefront scan,
 * offering in-stock similars and supplier backorder options when unavailable.
 */
export function matchStorefrontCatalogQuery(params: {
  scannedItems: readonly ExternalStockItemSnapshot[];
  query: string;
  quantity?: number;
  latencyMs: number;
  storefrontUrl: string;
  scanMethod?: string;
  tenantCatalog?: readonly CatalogProduct[];
  config: Pick<
    ExternalStockConnectorConfig,
    'allowSimilars' | 'allowBackorder' | 'managerApprovalThresholdBRL' | 'supplierName'
  >;
  warning?: string;
}): ExternalStockLookupResult {
  const cleanQuery = params.query.trim();
  const qtyWanted = Math.max(1, Math.floor(params.quantity ?? 1));
  const queryTokens = normalizeTokens(cleanQuery);
  const qLower = cleanQuery.toLowerCase();

  const combinedItems: ExternalStockItemSnapshot[] = [
    ...params.scannedItems,
    ...(params.tenantCatalog ?? []).map((item) => ({
      sku: (item.retailerId || item.id).toUpperCase().slice(0, 18),
      name: item.name,
      category: item.category,
      priceBRL: item.priceBRL,
      availableQty: item.availability === 'in_stock' ? 5 : 0,
      warehouse: 'Catálogo Local da Loja',
      productUrl: item.productUrl,
    })),
  ];

  const scored = combinedItems.map((entry) => {
    const skuLower = entry.sku.toLowerCase();
    const nameLower = entry.name.toLowerCase();
    let score = 0;
    if (skuLower === qLower) score += 110;
    else if (skuLower.includes(qLower) || qLower.includes(skuLower)) score += 65;
    if (nameLower.includes(qLower)) score += 50;

    const entryTokens = normalizeTokens(`${entry.sku} ${entry.name} ${entry.category}`);
    const entrySet = new Set(entryTokens);
    for (const token of queryTokens) {
      if (entrySet.has(token)) score += 20;
      else if (entryTokens.some((et) => et.includes(token) || token.includes(et))) score += 9;
    }
    return { entry, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored[0];
  const matchedEntry = top && top.score >= 16 ? top.entry : null;

  const matchedItem: ExternalStockItemSnapshot = matchedEntry ?? {
    sku: deriveSkuFromName(cleanQuery, 0),
    name: cleanQuery,
    category: 'Não localizado na loja virtual',
    priceBRL: params.scannedItems[0]?.priceBRL || 249.9,
    availableQty: 0,
    warehouse: `Varredura Axios (${params.storefrontUrl})`,
  };

  const targetCategory = matchedEntry?.category.toLowerCase() ?? '';
  const similars: ExternalStockItemSnapshot[] = params.config.allowSimilars
    ? scored
        .filter((s) => s.entry.sku !== matchedItem.sku && s.entry.availableQty > 0)
        .map((s) => {
          const sameCategory =
            targetCategory && s.entry.category.toLowerCase() === targetCategory ? 40 : 0;
          const totalScore = s.score + sameCategory;
          return {
            ...s.entry,
            similarityScore: Math.min(98, Math.max(66, 58 + totalScore)),
            matchReason: sameCategory
              ? `Similar encontrado na loja virtual (${s.entry.category})`
              : 'Disponível na varredura da loja virtual',
          };
        })
        .sort((a, b) => (b.similarityScore ?? 0) - (a.similarityScore ?? 0))
        .slice(0, 3)
    : [];

  const status = resolveStatus(matchedItem.availableQty);
  const unitPrice = matchedItem.priceBRL || similars[0]?.priceBRL || 199.9;
  const estimatedTotalBRL = Number((unitPrice * qtyWanted).toFixed(2));
  const requiresManagerApproval =
    estimatedTotalBRL >= params.config.managerApprovalThresholdBRL;

  const partial: Omit<ExternalStockLookupResult, 'whatsappSuggestedReply'> = {
    source: 'storefront_axios',
    latencyMs: Math.max(1, params.latencyMs),
    query: cleanQuery,
    status,
    matchedItem,
    similars,
    backorderOption: {
      eligible: params.config.allowBackorder && status === 'out_of_stock',
      supplierName: params.config.supplierName,
      estimatedUnitPriceBRL: unitPrice,
      estimatedTotalBRL,
      estimatedEtaDays: 5,
      requiresManagerApproval,
      reason: requiresManagerApproval
        ? `Total ${formatBrl(estimatedTotalBRL)} atinge alçada de ${formatBrl(params.config.managerApprovalThresholdBRL)}: requer orçamento do fornecedor e aval do gerente.`
        : `Total ${formatBrl(estimatedTotalBRL)} dentro da alçada: libera após confirmação do orçamento com ${params.config.supplierName}.`,
    },
    scannedStorefrontUrl: params.storefrontUrl,
    scanMethod: params.scanMethod,
    warning: params.warning,
  };

  return {
    ...partial,
    whatsappSuggestedReply: buildLookupWhatsAppReply(partial),
  };
}

/**
 * Generates an operational instruction block for the WhatsApp AI agent describing
 * the active external stock REST API / Axios storefront fallback & supplier backorder rules.
 */
export function buildExternalStockPromptBlock(
  config?: ExternalStockConnectorConfig | null,
): string {
  if (!config || !config.enabled) return '';
  const hasRest = Boolean(config.apiUrl?.trim());
  const hasStorefront = Boolean(config.enableAxiosStorefrontFallback && config.storefrontUrl?.trim());
  if (!hasRest && !hasStorefront && (!config.storefrontScannedItems || config.storefrontScannedItems.length === 0)) {
    return '';
  }

  const lines: string[] = [
    'REGRAS DE ESTOQUE EXTERNO, SIMILARES E SOB ENCOMENDA:',
    hasRest
      ? `• Integração primária: API REST de estoque configurada (${config.providerType}).`
      : '• Integração primária: API REST não configurada — utilizando varredura da loja virtual via Axios.',
  ];
  if (hasStorefront) {
    lines.push(`• Fallback de loja virtual (Axios): ${config.storefrontUrl}.`);
  }
  if (config.allowSimilars) {
    lines.push('• Se o produto solicitado estiver indisponível ou zerado, ofereça primeiro 1 a 2 itens similares com pronta entrega.');
  }
  if (config.allowBackorder) {
    const activeSuppliers = (config.suppliers ?? []).filter((s) => s.active);
    const suppliersHint =
      activeSuppliers.length > 0
        ? activeSuppliers.map((s) => `${s.name} (${s.category}, ~${s.etaDays}d)`).join('; ')
        : config.supplierName;
    lines.push(
      `• Se o cliente preferir o item exato sem estoque, informe que é possível abrir cotação sob encomenda com fornecedores cadastrados: ${suppliersHint} (pedidos a partir de ${formatBrl(config.managerApprovalThresholdBRL)} exigem também aval da gerência antes da confirmação final).`,
    );
  }
  const scannedPreview = (config.storefrontScannedItems ?? []).slice(0, 8);
  if (scannedPreview.length > 0) {
    lines.push('• Itens recentes lidos da loja virtual via Axios:');
    for (const item of scannedPreview) {
      const stockLabel = item.availableQty > 0 ? `${item.availableQty} em estoque` : 'sem estoque (sob encomenda)';
      lines.push(`  - ${item.name} (SKU ${item.sku}) · ${formatBrl(item.priceBRL)} · ${stockLabel}`);
    }
  }
  return lines.join('\n');
}

