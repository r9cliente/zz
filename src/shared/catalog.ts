import { formatBRL, roundCurrency, type Lead } from './consortium.js';
import type { NicheId } from './niches.js';

export type WhatsAppAccountType = 'personal' | 'business' | 'unknown';

export type CatalogItemSource = 'whatsapp_business_sync' | 'manual';

export type CatalogRankingStrategy =
  | 'score_hibrido'
  | 'mais_vendidos'
  | 'maior_conversao'
  | 'prioridade_manual'
  | 'maior_ticket';

export interface CatalogRankingStrategySpec {
  id: CatalogRankingStrategy;
  label: string;
  description: string;
}

export const CATALOG_RANKING_STRATEGIES: CatalogRankingStrategySpec[] = [
  {
    id: 'score_hibrido',
    label: 'Score Híbrido',
    description: 'Combina vendas, taxa de conversão, receita e prioridade manual.',
  },
  {
    id: 'mais_vendidos',
    label: 'Mais Vendidos',
    description: 'Prioriza os itens com maior volume de vendas fechadas.',
  },
  {
    id: 'maior_conversao',
    label: 'Maior Conversão',
    description: 'Destaca itens que mais convertem quando ofertados no WhatsApp.',
  },
  {
    id: 'prioridade_manual',
    label: 'Prioridade Manual',
    description: 'Segue exatamente o peso comercial definido pela equipe.',
  },
  {
    id: 'maior_ticket',
    label: 'Maior Ticket',
    description: 'Foca nos itens de maior valor unitário do catálogo.',
  },
];

export interface CatalogProduct {
  id: string;
  externalProductId?: string;
  retailerId?: string;
  name: string;
  description: string;
  category: string;
  priceBRL: number;
  currency: string;
  availability: 'in_stock' | 'out_of_stock';
  isHidden: boolean;
  imageUrl?: string;
  productUrl?: string;
  source: CatalogItemSource;
  manualPriority: number; // 1..100
  offersCount: number;
  clicksCount: number;
  salesCount: number;
  revenueBRL: number;
  syncedAt: string;
}

export interface RankedCatalogProduct extends CatalogProduct {
  rank: number;
  rankingScore: number; // 0..100
  conversionRatePercent: number;
  isEligibleForSales: boolean;
  rankReason: string;
}

export interface CatalogSalesConfig {
  prioritizeBusinessCatalog: boolean;
  rankingStrategy: CatalogRankingStrategy;
  maxItemsInAiPrompt: number;
  autoSyncOnConnect: boolean;
  autoDetectOfferMentions: boolean;
  onlyInStock: boolean;
}

export interface CatalogAnalyticsSummary {
  totalItems: number;
  eligibleItems: number;
  syncedFromWhatsAppCount: number;
  totalOffers: number;
  totalSales: number;
  totalRevenueBRL: number;
  avgConversionPercent: number;
  topProduct: {
    id: string;
    name: string;
    rank: number;
    rankingScore: number;
    priceBRL: number;
    salesCount: number;
    conversionRatePercent: number;
  } | null;
}

export interface BaileysCatalogProductLike {
  id: string;
  name: string;
  retailerId?: string;
  url?: string;
  description?: string;
  price?: number;
  currency?: string;
  isHidden?: boolean;
  availability?: string;
  imageUrls?: Record<string, string>;
}

export function createDefaultCatalogSalesConfig(): CatalogSalesConfig {
  return {
    prioritizeBusinessCatalog: true,
    rankingStrategy: 'score_hibrido',
    maxItemsInAiPrompt: 5,
    autoSyncOnConnect: true,
    autoDetectOfferMentions: true,
    onlyInStock: true,
  };
}

export function isValidRankingStrategy(value: unknown): value is CatalogRankingStrategy {
  return (
    typeof value === 'string' &&
    CATALOG_RANKING_STRATEGIES.some((spec) => spec.id === value)
  );
}

export function clampManualPriority(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return 50;
  return Math.max(1, Math.min(100, Math.round(num)));
}

export function clampMaxPromptItems(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return 5;
  return Math.max(1, Math.min(12, Math.round(num)));
}

export function isSafeCatalogExternalUrl(raw?: string): boolean {
  if (!raw || !raw.trim()) return true;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function validateNewCatalogItemInput(input: {
  name?: unknown;
  description?: unknown;
  category?: unknown;
  priceBRL?: unknown;
  retailerId?: unknown;
  productUrl?: unknown;
  imageUrl?: unknown;
  manualPriority?: unknown;
}): { valid: true } | { valid: false; error: string } {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length < 2 || name.length > 120) {
    return { valid: false, error: 'Informe um nome de item entre 2 e 120 caracteres.' };
  }

  const price = typeof input.priceBRL === 'number' ? input.priceBRL : Number(input.priceBRL);
  if (!Number.isFinite(price) || price < 0 || price > 100_000_000) {
    return { valid: false, error: 'Informe um preço válido em reais (maior ou igual a zero).' };
  }

  const productUrl = typeof input.productUrl === 'string' ? input.productUrl.trim() : '';
  if (productUrl && !isSafeCatalogExternalUrl(productUrl)) {
    return { valid: false, error: 'URL do item deve usar HTTPS público válido.' };
  }

  const imageUrl = typeof input.imageUrl === 'string' ? input.imageUrl.trim() : '';
  if (imageUrl && !isSafeCatalogExternalUrl(imageUrl)) {
    return { valid: false, error: 'URL da imagem deve usar HTTPS público válido.' };
  }

  return { valid: true };
}

export function computeItemConversionPercent(item: Pick<CatalogProduct, 'offersCount' | 'salesCount'>): number {
  if (!item.offersCount || item.offersCount <= 0) return 0;
  const pct = (Math.min(item.salesCount, item.offersCount) / item.offersCount) * 100;
  return Math.round(pct * 10) / 10;
}

export function calculateCatalogRankingScore(
  item: CatalogProduct,
  allItems: CatalogProduct[],
  strategy: CatalogRankingStrategy,
): { score: number; reason: string } {
  const maxSales = Math.max(1, ...allItems.map((p) => p.salesCount));
  const maxRevenue = Math.max(1, ...allItems.map((p) => p.revenueBRL));
  const maxPrice = Math.max(1, ...allItems.map((p) => p.priceBRL));
  const convPct = computeItemConversionPercent(item);
  const maxConv = Math.max(1, ...allItems.map((p) => computeItemConversionPercent(p)));

  const salesNorm = (item.salesCount / maxSales) * 100;
  const revenueNorm = (item.revenueBRL / maxRevenue) * 100;
  const convNorm = (convPct / maxConv) * 100;
  const priorityNorm = clampManualPriority(item.manualPriority);
  const ticketNorm = (item.priceBRL / maxPrice) * 100;

  let rawScore = 0;
  let reason = '';

  switch (strategy) {
    case 'mais_vendidos': {
      rawScore = salesNorm * 0.72 + convNorm * 0.18 + priorityNorm * 0.1;
      reason =
        item.salesCount > 0
          ? `${item.salesCount} vendas fechadas · ${convPct.toFixed(1)}% de conversão`
          : 'Sem vendas registradas ainda';
      break;
    }
    case 'maior_conversao': {
      // Slightly weight statistical confidence when offersCount >= 5
      const confidenceFactor = item.offersCount >= 5 ? 1 : item.offersCount > 0 ? 0.82 : 0.4;
      rawScore = convNorm * 0.7 * confidenceFactor + salesNorm * 0.2 + priorityNorm * 0.1;
      reason =
        item.offersCount > 0
          ? `${convPct.toFixed(1)}% de conversão (${item.salesCount}/${item.offersCount} ofertas)`
          : 'Aguardando primeiras ofertas no WhatsApp';
      break;
    }
    case 'prioridade_manual': {
      rawScore = priorityNorm * 0.85 + salesNorm * 0.1 + convNorm * 0.05;
      reason = `Prioridade manual ${priorityNorm}/100`;
      break;
    }
    case 'maior_ticket': {
      rawScore = ticketNorm * 0.75 + revenueNorm * 0.15 + priorityNorm * 0.1;
      reason = `Ticket ${formatBRL(item.priceBRL)} · ${item.salesCount} vendas`;
      break;
    }
    case 'score_hibrido':
    default: {
      rawScore =
        salesNorm * 0.35 +
        convNorm * 0.3 +
        priorityNorm * 0.2 +
        revenueNorm * 0.15;
      if (priorityNorm >= 85 && item.salesCount > 0) {
        reason = `Destaque prioritário (${priorityNorm}) · ${item.salesCount} vendas (${convPct.toFixed(1)}%)`;
      } else if (convPct >= 20 && item.salesCount >= 3) {
        reason = `Alta conversão (${convPct.toFixed(1)}%) · ${item.salesCount} vendas`;
      } else if (item.salesCount > 0) {
        reason = `${item.salesCount} vendas · ${formatBRL(item.revenueBRL)} gerados`;
      } else {
        reason = `Prioridade comercial ${priorityNorm}/100`;
      }
      break;
    }
  }

  const clamped = Math.max(0, Math.min(100, Math.round(rawScore * 10) / 10));
  return { score: clamped, reason };
}

export function rankCatalogProducts(
  items: CatalogProduct[],
  config: Pick<CatalogSalesConfig, 'rankingStrategy' | 'onlyInStock'>,
): RankedCatalogProduct[] {
  const scored = items.map((item) => {
    const isEligibleForSales =
      !item.isHidden && (!config.onlyInStock || item.availability === 'in_stock');
    const conversionRatePercent = computeItemConversionPercent(item);
    const { score, reason } = calculateCatalogRankingScore(item, items, config.rankingStrategy);
    return {
      ...item,
      rank: 0,
      rankingScore: score,
      conversionRatePercent,
      isEligibleForSales,
      rankReason: !isEligibleForSales
        ? item.isHidden
          ? 'Oculto para a IA'
          : 'Fora de estoque'
        : reason,
    };
  });

  scored.sort((a, b) => {
    if (a.isEligibleForSales !== b.isEligibleForSales) {
      return a.isEligibleForSales ? -1 : 1;
    }
    if (b.rankingScore !== a.rankingScore) {
      return b.rankingScore - a.rankingScore;
    }
    if (b.manualPriority !== a.manualPriority) {
      return b.manualPriority - a.manualPriority;
    }
    if (b.salesCount !== a.salesCount) {
      return b.salesCount - a.salesCount;
    }
    return a.name.localeCompare(b.name, 'pt-BR');
  });

  return scored.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));
}

function normalizeSearchToken(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function selectPrimarySalesCatalogItems(
  items: CatalogProduct[],
  config: CatalogSalesConfig,
  context?: {
    leadCategory?: string;
    messageText?: string;
  },
): RankedCatalogProduct[] {
  const ranked = rankCatalogProducts(items, config).filter((item) => item.isEligibleForSales);
  if (ranked.length === 0) return [];

  const limit = clampMaxPromptItems(config.maxItemsInAiPrompt);
  const categoryToken = normalizeSearchToken(context?.leadCategory || '');
  const messageToken = normalizeSearchToken(context?.messageText || '');

  // Keep global rank visible, but gently surface directly matching category/keyword items alongside #1
  const weighted = ranked.map((item) => {
    let relevanceBoost = 0;
    const itemCat = normalizeSearchToken(item.category);
    const itemName = normalizeSearchToken(item.name);
    const itemDesc = normalizeSearchToken(item.description);

    if (categoryToken && (itemCat.includes(categoryToken) || categoryToken.includes(itemCat))) {
      relevanceBoost += 14;
    }
    if (messageToken) {
      const words = messageToken.split(/\s+/).filter((w) => w.length >= 4);
      for (const word of words) {
        if (itemName.includes(word) || itemCat.includes(word) || itemDesc.includes(word)) {
          relevanceBoost += 10;
          break;
        }
      }
    }
    return { item, effectiveScore: item.rankingScore + relevanceBoost };
  });

  weighted.sort((a, b) => {
    if (b.effectiveScore !== a.effectiveScore) return b.effectiveScore - a.effectiveScore;
    return a.item.rank - b.item.rank;
  });

  return weighted.slice(0, limit).map((entry) => entry.item);
}

export function buildBusinessCatalogPromptBlock(params: {
  isBusinessAccount: boolean;
  businessProfileName?: string;
  items: CatalogProduct[];
  config: CatalogSalesConfig;
  lead?: Pick<Lead, 'category' | 'creditAmount'>;
  incomingText?: string;
}): string {
  if (!params.isBusinessAccount || !params.config.prioritizeBusinessCatalog) {
    return '';
  }

  const primaryItems = selectPrimarySalesCatalogItems(params.items, params.config, {
    leadCategory: params.lead?.category,
    messageText: params.incomingText,
  });

  if (primaryItems.length === 0) {
    return '';
  }

  const strategySpec =
    CATALOG_RANKING_STRATEGIES.find((s) => s.id === params.config.rankingStrategy) ??
    CATALOG_RANKING_STRATEGIES[0];

  const lines = primaryItems.map((item, idx) => {
    const skuPart = item.retailerId ? ` [SKU ${item.retailerId}]` : '';
    const descPart = item.description ? ` — ${item.description.slice(0, 120)}` : '';
    const linkPart = item.productUrl ? ` | Link: ${item.productUrl}` : '';
    return `${idx + 1}. [Ranking #${item.rank} · Score ${item.rankingScore}/100] ${item.name}${skuPart} | Preço: ${formatBRL(item.priceBRL)} | Categoria: ${item.category} | Desempenho: ${item.salesCount} vendas (${item.conversionRatePercent.toFixed(1)}% conv.)${descPart}${linkPart}`;
  });

  return [
    `CATÁLOGO OFICIAL WHATSAPP BUSINESS ATIVO${params.businessProfileName ? ` (${params.businessProfileName})` : ''}:`,
    `Critério de ranking ativo: ${strategySpec.label}.`,
    'REGRA PRINCIPAL DE VENDAS: Como esta operação roda em uma conta WhatsApp Business, ofereça SEMPRE os itens do catálogo abaixo como principais opções comerciais, respeitando a ordem do ranking (priorize o #1 ou o item mais bem ranqueado compatível com o interesse do cliente). Cite o nome exato e o preço real do catálogo; só apresente alternativas fora do catálogo se o cliente pedir algo que não conste na lista.',
    ...lines,
  ].join('\n');
}

export function detectMentionedCatalogProducts(
  messageText: string,
  items: CatalogProduct[],
): CatalogProduct[] {
  const normalizedMsg = normalizeSearchToken(messageText);
  if (!normalizedMsg) return [];

  const matched: CatalogProduct[] = [];
  for (const item of items) {
    const normalizedName = normalizeSearchToken(item.name);
    const normalizedSku = item.retailerId ? normalizeSearchToken(item.retailerId) : '';
    if (
      (normalizedName.length >= 4 && normalizedMsg.includes(normalizedName)) ||
      (normalizedSku.length >= 3 && normalizedMsg.includes(normalizedSku))
    ) {
      matched.push(item);
    }
  }
  return matched;
}

export function normalizeBaileysProductPrice(rawPrice: unknown): number {
  const num = typeof rawPrice === 'number' ? rawPrice : Number(rawPrice);
  if (!Number.isFinite(num) || num <= 0) return 0;
  // WhatsApp Business Catalog via Baileys returns price1000 (e.g., 199900 -> R$ 199.90) in most protocol payloads
  if (num >= 1000 && Number.isInteger(num) && num % 10 === 0) {
    return roundCurrency(num / 1000);
  }
  return roundCurrency(num);
}

export function mapBaileysProductToCatalogItem(
  product: BaileysCatalogProductLike,
  existing?: CatalogProduct,
  fallbackCategory = 'Catálogo WhatsApp',
): CatalogProduct {
  const firstImage =
    product.imageUrls?.original ||
    product.imageUrls?.requested ||
    Object.values(product.imageUrls ?? {}).find((u) => typeof u === 'string' && u.startsWith('https://'));

  const priceBRL = normalizeBaileysProductPrice(product.price);

  return {
    id: existing?.id ?? `wa-cat-${product.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32)}`,
    externalProductId: product.id,
    retailerId: product.retailerId || existing?.retailerId,
    name: (product.name || existing?.name || 'Item do Catálogo').trim().slice(0, 120),
    description: (product.description ?? existing?.description ?? '').trim().slice(0, 400),
    category: existing?.category || fallbackCategory,
    priceBRL: priceBRL > 0 ? priceBRL : existing?.priceBRL ?? 0,
    currency: (product.currency || existing?.currency || 'BRL').toUpperCase(),
    availability: product.availability === 'out of stock' ? 'out_of_stock' : 'in_stock',
    isHidden: Boolean(product.isHidden),
    imageUrl: firstImage && isSafeCatalogExternalUrl(firstImage) ? firstImage : existing?.imageUrl,
    productUrl:
      product.url && isSafeCatalogExternalUrl(product.url) ? product.url : existing?.productUrl,
    source: 'whatsapp_business_sync',
    manualPriority: existing?.manualPriority ?? 60,
    offersCount: existing?.offersCount ?? 0,
    clicksCount: existing?.clicksCount ?? 0,
    salesCount: existing?.salesCount ?? 0,
    revenueBRL: existing?.revenueBRL ?? 0,
    syncedAt: new Date().toISOString(),
  };
}

export function computeCatalogAnalyticsSummary(
  rankedItems: RankedCatalogProduct[],
): CatalogAnalyticsSummary {
  const totalItems = rankedItems.length;
  const eligibleItems = rankedItems.filter((item) => item.isEligibleForSales).length;
  const syncedFromWhatsAppCount = rankedItems.filter(
    (item) => item.source === 'whatsapp_business_sync',
  ).length;
  const totalOffers = rankedItems.reduce((acc, item) => acc + item.offersCount, 0);
  const totalSales = rankedItems.reduce((acc, item) => acc + item.salesCount, 0);
  const totalRevenueBRL = roundCurrency(
    rankedItems.reduce((acc, item) => acc + item.revenueBRL, 0),
  );
  const avgConversionPercent =
    totalOffers > 0 ? Math.round((Math.min(totalSales, totalOffers) / totalOffers) * 1000) / 10 : 0;

  const leader = rankedItems.find((item) => item.isEligibleForSales) ?? null;

  return {
    totalItems,
    eligibleItems,
    syncedFromWhatsAppCount,
    totalOffers,
    totalSales,
    totalRevenueBRL,
    avgConversionPercent,
    topProduct: leader
      ? {
          id: leader.id,
          name: leader.name,
          rank: leader.rank,
          rankingScore: leader.rankingScore,
          priceBRL: leader.priceBRL,
          salesCount: leader.salesCount,
          conversionRatePercent: leader.conversionRatePercent,
        }
      : null,
  };
}

interface SeedCatalogTemplate {
  retailerId: string;
  name: string;
  description: string;
  category: string;
  priceBRL: number;
  manualPriority: number;
  offersCount: number;
  clicksCount: number;
  salesCount: number;
}

const NICHE_CATALOG_SEEDS: Record<NicheId, SeedCatalogTemplate[]> = {
  consorcio: [
    {
      retailerId: 'CONS-IMV-350',
      name: 'Carta Imóvel R$ 350 mil · Meia Parcela',
      description: 'Prazo de 180 meses com meia parcela até contemplação e uso liberado de FGTS no lance.',
      category: 'Imóvel',
      priceBRL: 350000,
      manualPriority: 92,
      offersCount: 68,
      clicksCount: 44,
      salesCount: 19,
    },
    {
      retailerId: 'CONS-AUTO-120',
      name: 'Carta Automóvel R$ 120 mil · Sem Juros',
      description: '84 meses para carro zero ou seminovo até 5 anos, lance embutido de até 25%.',
      category: 'Automóvel',
      priceBRL: 120000,
      manualPriority: 84,
      offersCount: 54,
      clicksCount: 38,
      salesCount: 15,
    },
    {
      retailerId: 'CONS-PES-500',
      name: 'Carta Pesados & Frota R$ 500 mil',
      description: 'Ideal para caminhões, máquinas agrícolas e renovação de frota corporativa.',
      category: 'Pesados',
      priceBRL: 500000,
      manualPriority: 74,
      offersCount: 28,
      clicksCount: 19,
      salesCount: 6,
    },
    {
      retailerId: 'CONS-SRV-60',
      name: 'Carta Serviços & Reformas R$ 60 mil',
      description: '48 meses para reformas, cirurgias, energia solar ou intercâmbio com taxa reduzida.',
      category: 'Serviços',
      priceBRL: 60000,
      manualPriority: 65,
      offersCount: 31,
      clicksCount: 17,
      salesCount: 7,
    },
  ],
  clinica: [
    {
      retailerId: 'CLN-IMP-01',
      name: 'Protocolo Implante Dentário + Coroa Porcelana',
      description: 'Avaliação 3D com scanner intraoral, cirurgia guiada e parcelamento facilitado em 12x.',
      category: 'Implante',
      priceBRL: 4800,
      manualPriority: 94,
      offersCount: 76,
      clicksCount: 58,
      salesCount: 24,
    },
    {
      retailerId: 'CLN-ALN-02',
      name: 'Alinhador Invisível Completo (Arcada Dupla)',
      description: 'Planejamento digital do sorriso com troca quinzenal e acompanhamento mensal.',
      category: 'Ortodontia',
      priceBRL: 8900,
      manualPriority: 88,
      offersCount: 52,
      clicksCount: 41,
      salesCount: 16,
    },
    {
      retailerId: 'CLN-CLR-03',
      name: 'Clareamento Dental Laser + Moldeira',
      description: 'Sessão em consultório com dessensibilizante e kit de manutenção domiciliar.',
      category: 'Estética Dental',
      priceBRL: 1450,
      manualPriority: 78,
      offersCount: 64,
      clicksCount: 47,
      salesCount: 21,
    },
    {
      retailerId: 'CLN-CHK-04',
      name: 'Check-up Preventivo + Profilaxia Ultrassônica',
      description: 'Limpeza completa, radiografia panorâmica e plano preventivo personalizado.',
      category: 'Consulta',
      priceBRL: 390,
      manualPriority: 62,
      offersCount: 45,
      clicksCount: 28,
      salesCount: 11,
    },
  ],
  imobiliaria: [
    {
      retailerId: 'IMO-APT-680',
      name: 'Apartamento 3 Dorms · 98m² com Varanda Gourmet',
      description: 'Condomínio clube pronto para morar com 2 vagas cobertas e lazer completo.',
      category: 'Venda',
      priceBRL: 680000,
      manualPriority: 92,
      offersCount: 48,
      clicksCount: 35,
      salesCount: 9,
    },
    {
      retailerId: 'IMO-LAN-420',
      name: 'Lançamento Studio & 2 Dorms · Fluxo Direto',
      description: 'Entrada parcelada durante a obra com entrega em 24 meses e alta liquidez.',
      category: 'Lançamento',
      priceBRL: 420000,
      manualPriority: 86,
      offersCount: 61,
      clicksCount: 44,
      salesCount: 14,
    },
    {
      retailerId: 'IMO-LOC-4500',
      name: 'Locação Cobertura Duplex Mobilada',
      description: 'Garantia descomplicada sem fiador, chave na mão em até 48 horas.',
      category: 'Locação',
      priceBRL: 4500,
      manualPriority: 70,
      offersCount: 39,
      clicksCount: 24,
      salesCount: 11,
    },
    {
      retailerId: 'IMO-COM-1200',
      name: 'Sala Comercial Corporativa 72m² · Paulista',
      description: 'Piso elevado, ar-condicionado VRF e recepção 24h com catraca biométrica.',
      category: 'Comercial',
      priceBRL: 890000,
      manualPriority: 66,
      offersCount: 19,
      clicksCount: 12,
      salesCount: 3,
    },
  ],
  automotivo: [
    {
      retailerId: 'AUT-SUV-145',
      name: 'SUV Compacto Turbo 2025 · Único Dono',
      description: 'Laudo cautelar 100% aprovado, revisões em concessionária e troca com troco.',
      category: 'SUV',
      priceBRL: 145900,
      manualPriority: 93,
      offersCount: 58,
      clicksCount: 42,
      salesCount: 14,
    },
    {
      retailerId: 'AUT-SED-118',
      name: 'Sedan Executivo Automático 2024',
      description: 'Baixa quilometragem, garantia de 1 ano motor/câmbio e aprovação bancária na hora.',
      category: 'Sedan',
      priceBRL: 118500,
      manualPriority: 84,
      offersCount: 46,
      clicksCount: 31,
      salesCount: 11,
    },
    {
      retailerId: 'AUT-PIC-215',
      name: 'Picape 4x4 Diesel Cabine Dupla',
      description: 'Pronta para trabalho ou estrada, IPVA pago e financiamento em até 60x.',
      category: 'Picape',
      priceBRL: 215000,
      manualPriority: 78,
      offersCount: 29,
      clicksCount: 20,
      salesCount: 6,
    },
    {
      retailerId: 'AUT-HAT-79',
      name: 'Hatch Econômico 1.0 Flex 2024',
      description: 'Econômico para cidade e aplicativo, entrada facilitada no cartão em até 18x.',
      category: 'Hatch',
      priceBRL: 79900,
      manualPriority: 72,
      offersCount: 51,
      clicksCount: 37,
      salesCount: 12,
    },
  ],
  advocacia: [
    {
      retailerId: 'ADV-PREV-01',
      name: 'Planejamento Previdenciário Completo + Cálculo INSS',
      description: 'Análise de CNIS, simulação de melhor regra de aposentadoria e parecer jurídico.',
      category: 'Previdenciário',
      priceBRL: 2800,
      manualPriority: 92,
      offersCount: 54,
      clicksCount: 40,
      salesCount: 18,
    },
    {
      retailerId: 'ADV-EMP-02',
      name: 'Assessoria Jurídica Empresarial Mensal',
      description: 'Contratos, preventivo trabalhista, revisão societária e suporte direto no WhatsApp.',
      category: 'Empresarial',
      priceBRL: 3900,
      manualPriority: 86,
      offersCount: 38,
      clicksCount: 25,
      salesCount: 11,
    },
    {
      retailerId: 'ADV-TRAB-03',
      name: 'Diagnóstico e Defesa Trabalhista Estratégica',
      description: 'Auditoria de passivo, cálculos rescisórios e representação em audiência.',
      category: 'Trabalhista',
      priceBRL: 4500,
      manualPriority: 75,
      offersCount: 27,
      clicksCount: 19,
      salesCount: 7,
    },
    {
      retailerId: 'ADV-CONS-04',
      name: 'Consulta Jurídica Especializada (60 min)',
      description: 'Atendimento online ou presencial com diagnóstico imediato do caso.',
      category: 'Consulta',
      priceBRL: 550,
      manualPriority: 64,
      offersCount: 49,
      clicksCount: 33,
      salesCount: 16,
    },
  ],
  estetica: [
    {
      retailerId: 'EST-HARM-01',
      name: 'Protocolo Harmonização Facial Natural (3 Pontos)',
      description: 'Avaliação facial personalizada com ácido hialurônico premium e retorno incluso.',
      category: 'Harmonização',
      priceBRL: 3200,
      manualPriority: 95,
      offersCount: 82,
      clicksCount: 64,
      salesCount: 26,
    },
    {
      retailerId: 'EST-TOX-02',
      name: 'Toxina Botulínica Full Face (3 Regiões)',
      description: 'Aplicação precisa com produto original lacrado e retoque em 15 dias.',
      category: 'Toxina',
      priceBRL: 1650,
      manualPriority: 88,
      offersCount: 74,
      clicksCount: 55,
      salesCount: 25,
    },
    {
      retailerId: 'EST-BIO-03',
      name: 'Bioestimulador de Colágeno + Skinbooster',
      description: 'Firmeza progressiva e viço imediato com protocolo combinado em 2 sessões.',
      category: 'Colágeno',
      priceBRL: 2950,
      manualPriority: 80,
      offersCount: 41,
      clicksCount: 29,
      salesCount: 12,
    },
    {
      retailerId: 'EST-LAS-04',
      name: 'Pacote Depilação a Laser (6 Sessões)',
      description: 'Tecnologia de ponteira resfriada confortável para todos os fototipos.',
      category: 'Laser',
      priceBRL: 1290,
      manualPriority: 70,
      offersCount: 53,
      clicksCount: 34,
      salesCount: 14,
    },
  ],
  energia_solar: [
    {
      retailerId: 'SOL-RES-6K',
      name: 'Kit Solar Residencial 6,4 kWp (Economia até R$ 750/mês)',
      description: 'Inversor híbrido, 12 módulos N-Type 550W, homologação e garantia de 25 anos.',
      category: 'Residencial',
      priceBRL: 24900,
      manualPriority: 94,
      offersCount: 62,
      clicksCount: 48,
      salesCount: 17,
    },
    {
      retailerId: 'SOL-COM-15K',
      name: 'Usina Solar Comercial 15 kWp · Payback 32 Meses',
      description: 'Projeto completo turnkey com financiamento de 120 dias de carência.',
      category: 'Comercial',
      priceBRL: 54800,
      manualPriority: 87,
      offersCount: 34,
      clicksCount: 24,
      salesCount: 8,
    },
    {
      retailerId: 'SOL-RUR-30K',
      name: 'Sistema Agro / Rural 30 kWp Trifásico',
      description: 'Dimensionado para irrigação, ordenha e resfriadores com monitoramento via app.',
      category: 'Rural',
      priceBRL: 108000,
      manualPriority: 76,
      offersCount: 18,
      clicksCount: 12,
      salesCount: 4,
    },
    {
      retailerId: 'SOL-WALL-7K',
      name: 'Carregador Veicular Wallbox 7,4 kW Instalado',
      description: 'Integração direta com energia solar excedente e controle por aplicativo.',
      category: 'Mobilidade',
      priceBRL: 5900,
      manualPriority: 68,
      offersCount: 29,
      clicksCount: 21,
      salesCount: 7,
    },
  ],
  ecommerce: [
    {
      retailerId: 'ECO-KIT-01',
      name: 'Kit Best-Seller Premium (3 Peças + Frete Grátis)',
      description: 'Campeão de recompra na loja com desconto progressivo no PIX e envio hoje.',
      category: 'Kits',
      priceBRL: 349.9,
      manualPriority: 95,
      offersCount: 142,
      clicksCount: 112,
      salesCount: 49,
    },
    {
      retailerId: 'ECO-LAN-02',
      name: 'Lançamento Coleção Exclusiva Edição Limitada',
      description: 'Estoque reduzido com embalagem presenteável e garantia estendida de troca.',
      category: 'Lançamentos',
      priceBRL: 229.9,
      manualPriority: 86,
      offersCount: 96,
      clicksCount: 71,
      salesCount: 28,
    },
    {
      retailerId: 'ECO-CMB-03',
      name: 'Combo Família 5 Unidades (Leve 5 Pague 4)',
      description: 'Maior economia por unidade com cupom automático no checkout PIX.',
      category: 'Combos',
      priceBRL: 499.0,
      manualPriority: 80,
      offersCount: 64,
      clicksCount: 45,
      salesCount: 19,
    },
    {
      retailerId: 'ECO-ACE-04',
      name: 'Acessório Complementar Order-Bump',
      description: 'Ideal para adicionar ao pedido sem custo extra de frete.',
      category: 'Acessórios',
      priceBRL: 89.9,
      manualPriority: 62,
      offersCount: 84,
      clicksCount: 50,
      salesCount: 21,
    },
  ],
  delivery: [
    {
      retailerId: 'DEL-CMB-01',
      name: 'Combo Artesanal Duplo + Fritas + Refrigerante 2L',
      description: 'Dois burgers smash 160g no brioche, batata rústica crocante e molho da casa.',
      category: 'Combos',
      priceBRL: 84.9,
      manualPriority: 96,
      offersCount: 168,
      clicksCount: 132,
      salesCount: 68,
    },
    {
      retailerId: 'DEL-PIZ-02',
      name: 'Pizza Grande 2 Sabores + Borda Recheada Grátis',
      description: 'Massa de fermentação natural 48h assada em forno a lenha em 25 minutos.',
      category: 'Pizzas',
      priceBRL: 72.0,
      manualPriority: 89,
      offersCount: 134,
      clicksCount: 102,
      salesCount: 51,
    },
    {
      retailerId: 'DEL-IND-03',
      name: 'Executivo Gourmet Individual + Bebida',
      description: 'Prato quente embalado a vácuo térmico com entrega expressa.',
      category: 'Individuais',
      priceBRL: 42.9,
      manualPriority: 78,
      offersCount: 95,
      clicksCount: 67,
      salesCount: 34,
    },
    {
      retailerId: 'DEL-SOB-04',
      name: 'Brownie Quente com Calda Belga (Sobremesa)',
      description: 'Perfeito para fechar o pedido com entrega no mesmo frete.',
      category: 'Sobremesas',
      priceBRL: 22.9,
      manualPriority: 65,
      offersCount: 76,
      clicksCount: 49,
      salesCount: 24,
    },
  ],
  educacao: [
    {
      retailerId: 'EDU-POS-01',
      name: 'MBA & Pós-Graduação ao Vivo (12 Meses + Mentoria)',
      description: 'Certificado reconhecido MEC, aulas práticas semanais e comunidade VIP.',
      category: 'Pós-Graduação',
      priceBRL: 4980,
      manualPriority: 93,
      offersCount: 64,
      clicksCount: 47,
      salesCount: 18,
    },
    {
      retailerId: 'EDU-MNT-02',
      name: 'Mentoria Intensiva em Grupo (8 Semanas)',
      description: 'Acompanhamento individual de projetos com encontros quinzenais e templates.',
      category: 'Mentoria',
      priceBRL: 2490,
      manualPriority: 86,
      offersCount: 58,
      clicksCount: 40,
      salesCount: 16,
    },
    {
      retailerId: 'EDU-CUR-03',
      name: 'Formação Completa Online + Certificado',
      description: 'Acesso vitalício a 90 aulas gravadas, exercícios práticos e suporte no WhatsApp.',
      category: 'Cursos',
      priceBRL: 997,
      manualPriority: 79,
      offersCount: 88,
      clicksCount: 62,
      salesCount: 27,
    },
    {
      retailerId: 'EDU-WRK-04',
      name: 'Imersão Prática de Fim de Semana',
      description: 'Workshop ao vivo focado em execução rápida com bônus de gravação.',
      category: 'Imersão',
      priceBRL: 297,
      manualPriority: 64,
      offersCount: 52,
      clicksCount: 35,
      salesCount: 15,
    },
  ],
};

export function createSeedCatalogForNiche(nicheId: string): CatalogProduct[] {
  const templates =
    NICHE_CATALOG_SEEDS[nicheId as NicheId] ?? NICHE_CATALOG_SEEDS.ecommerce;
  const nowIso = new Date().toISOString();

  return templates.map((tpl, idx) => ({
    id: `cat-${nicheId}-${idx + 1}`,
    externalProductId: `wab_${nicheId}_${idx + 101}`,
    retailerId: tpl.retailerId,
    name: tpl.name,
    description: tpl.description,
    category: tpl.category,
    priceBRL: tpl.priceBRL,
    currency: 'BRL',
    availability: 'in_stock',
    isHidden: false,
    source: 'whatsapp_business_sync',
    manualPriority: tpl.manualPriority,
    offersCount: tpl.offersCount,
    clicksCount: tpl.clicksCount,
    salesCount: tpl.salesCount,
    revenueBRL: roundCurrency(tpl.salesCount * tpl.priceBRL),
    syncedAt: nowIso,
  }));
}
