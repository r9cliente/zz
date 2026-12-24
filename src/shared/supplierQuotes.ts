import { formatBrl, type BackorderApprovalRequest, type BackorderApprovalStatus } from './externalStockApi.js';

export interface RankedSupplierQuote {
  request: BackorderApprovalRequest;
  effectiveUnitPriceBRL: number;
  effectiveTotalBRL: number;
  isBestPrice: boolean;
  isFastest: boolean;
  isRecommended: boolean;
  savingsVsHighestBRL: number;
  hasSupplierQuote: boolean;
  score: number;
}

export interface SupplierQuoteComparisonGroup {
  sku: string;
  productName: string;
  quantity: number;
  bestPriceBRL: number;
  highestPriceBRL: number;
  savingsBRL: number;
  fastestEtaDays: number;
  recommendedQuoteId: string | null;
  statusCounts: Record<BackorderApprovalStatus, number>;
  quotes: RankedSupplierQuote[];
}

function emptyStatusCounts(): Record<BackorderApprovalStatus, number> {
  return {
    aguardando_fornecedor: 0,
    aguardando_gerente: 0,
    aprovado: 0,
    recusado: 0,
    cliente_notificado: 0,
  };
}

export function getEffectiveUnitPrice(req: BackorderApprovalRequest): number {
  const quoted = typeof req.supplierQuoteBRL === 'number' && Number.isFinite(req.supplierQuoteBRL) && req.supplierQuoteBRL > 0
    ? req.supplierQuoteBRL
    : null;
  if (quoted !== null) return quoted;
  return Number.isFinite(req.estimatedUnitPriceBRL) && req.estimatedUnitPriceBRL > 0
    ? req.estimatedUnitPriceBRL
    : 0;
}

export function rankSupplierQuotesForSku(requests: BackorderApprovalRequest[]): RankedSupplierQuote[] {
  if (requests.length === 0) return [];
  const active = requests.filter((r) => r.status !== 'recusado');
  const pool = active.length > 0 ? active : requests;

  const prices = pool.map(getEffectiveUnitPrice);
  const etas = pool.map((r) => Math.max(1, r.supplierEtaDays || 1));

  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const minEta = Math.min(...etas);
  const maxEta = Math.max(...etas);

  const priceSpan = Math.max(0.01, maxPrice - minPrice);
  const etaSpan = Math.max(1, maxEta - minEta);

  const ranked = requests.map<RankedSupplierQuote>((request) => {
    const unit = getEffectiveUnitPrice(request);
    const qty = Math.max(1, request.quantity || 1);
    const eta = Math.max(1, request.supplierEtaDays || 1);
    const isRejected = request.status === 'recusado';
    const hasSupplierQuote =
      typeof request.supplierQuoteBRL === 'number' && request.supplierQuoteBRL > 0;

    // Higher score = better balance (price 65%, ETA 30%, confirmed quote bonus 5%)
    const priceNorm = maxPrice === minPrice ? 1 : 1 - (unit - minPrice) / priceSpan;
    const etaNorm = maxEta === minEta ? 1 : 1 - (eta - minEta) / etaSpan;
    const quoteBonus = hasSupplierQuote ? 0.05 : 0;
    const approvedBonus = request.status === 'aprovado' || request.status === 'cliente_notificado' ? 0.04 : 0;
    const rawScore = isRejected ? -1 : Number(((priceNorm * 0.65 + etaNorm * 0.3 + quoteBonus + approvedBonus) * 100).toFixed(1));

    return {
      request,
      effectiveUnitPriceBRL: unit,
      effectiveTotalBRL: Number((unit * qty).toFixed(2)),
      isBestPrice: !isRejected && unit === minPrice,
      isFastest: !isRejected && eta === minEta,
      isRecommended: false,
      savingsVsHighestBRL: isRejected ? 0 : Math.max(0, Number(((maxPrice - unit) * qty).toFixed(2))),
      hasSupplierQuote,
      score: rawScore,
    };
  });

  ranked.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.effectiveTotalBRL - b.effectiveTotalBRL;
  });

  const winner = ranked.find((r) => r.request.status !== 'recusado');
  if (winner) {
    winner.isRecommended = true;
  }

  return ranked;
}

export function groupAndRankSupplierQuotes(
  requests: BackorderApprovalRequest[],
): SupplierQuoteComparisonGroup[] {
  const bySku = new Map<string, BackorderApprovalRequest[]>();
  for (const req of requests) {
    const key = String(req.sku || 'ITEM').trim().toUpperCase();
    const list = bySku.get(key) ?? [];
    list.push(req);
    bySku.set(key, list);
  }

  const groups: SupplierQuoteComparisonGroup[] = [];
  for (const [sku, list] of bySku.entries()) {
    const quotes = rankSupplierQuotesForSku(list);
    const activeQuotes = quotes.filter((q) => q.request.status !== 'recusado');
    const pool = activeQuotes.length > 0 ? activeQuotes : quotes;
    const bestPriceBRL = Math.min(...pool.map((q) => q.effectiveUnitPriceBRL));
    const highestPriceBRL = Math.max(...pool.map((q) => q.effectiveUnitPriceBRL));
    const fastestEtaDays = Math.min(...pool.map((q) => Math.max(1, q.request.supplierEtaDays || 1)));
    const qty = Math.max(1, list[0]?.quantity || 1);
    const statusCounts = emptyStatusCounts();
    for (const q of list) {
      statusCounts[q.status] = (statusCounts[q.status] ?? 0) + 1;
    }

    groups.push({
      sku,
      productName: list[0]?.productName || sku,
      quantity: qty,
      bestPriceBRL,
      highestPriceBRL,
      savingsBRL: Math.max(0, Number(((highestPriceBRL - bestPriceBRL) * qty).toFixed(2))),
      fastestEtaDays,
      recommendedQuoteId: quotes.find((q) => q.isRecommended)?.request.id ?? null,
      statusCounts,
      quotes,
    });
  }

  groups.sort((a, b) => {
    const aLatest = Math.max(...a.quotes.map((q) => Date.parse(q.request.updatedAt || q.request.createdAt) || 0));
    const bLatest = Math.max(...b.quotes.map((q) => Date.parse(q.request.updatedAt || q.request.createdAt) || 0));
    return bLatest - aLatest;
  });

  return groups;
}

export function buildSupplierWinnerNotification(req: BackorderApprovalRequest): string {
  const first = req.customerName.trim().split(/\s+/)[0] || 'Cliente';
  const unit = getEffectiveUnitPrice(req);
  const qty = Math.max(1, req.quantity || 1);
  const total = unit * qty;
  const approvedLabel =
    req.status === 'aprovado' || req.status === 'cliente_notificado'
      ? 'já aprovado pelo nosso time'
      : `cotado com ${req.supplierName}`;
  return (
    `Olá ${first}! Conseguimos a melhor condição para ${qty}x ${req.productName} (SKU ${req.sku}), ` +
    `${approvedLabel}: *${formatBrl(total)}* (${formatBrl(unit)}/un.) com prazo estimado de ` +
    `*${Math.max(1, req.supplierEtaDays)} dia(s) úteis*. Quer que eu reserve agora e envie o PIX?`
  );
}
