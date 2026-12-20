import { stripControlChars, type ValidationResult } from './teamOps.js';
import {
  isSafeCatalogExternalUrl,
  type RankedCatalogProduct,
} from './catalog.js';
import { formatBRL, type SimulationResult } from './consortium.js';
import { escapeIntegrationCsvCell } from './integrationsHardening.js';

export const MAX_BULK_CATALOG_IDS = 50;

export type BulkCatalogAction = 'show' | 'hide' | 'in_stock' | 'out_of_stock' | 'delete';
export const BULK_CATALOG_ACTIONS: ReadonlySet<BulkCatalogAction> = new Set([
  'show',
  'hide',
  'in_stock',
  'out_of_stock',
  'delete',
]);

export type CatalogVisibilityFilter = 'todos' | 'elegiveis' | 'ocultos';
export type CatalogStockFilter = 'todos' | 'em_estoque' | 'sem_estoque';

export interface CatalogItemPatchInput {
  name?: string;
  description?: string;
  category?: string;
  priceBRL?: number;
  retailerId?: string;
  productUrl?: string;
  imageUrl?: string;
  manualPriority?: number;
  availability?: 'in_stock' | 'out_of_stock';
  isHidden?: boolean;
}

export interface ValidatedSimulationParams {
  category: string;
  creditAmount: number;
  termMonths: number;
  adminFeePercent: number;
  reserveFundPercent: number;
  bidPercent: number;
  embeddedBidPercent: number;
}

export interface CatalogOpsMetrics {
  averageTicketBRL: number;
  outOfStockCount: number;
  hiddenCount: number;
  zeroConversionOffersCount: number;
  categories: string[];
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return stripControlChars(raw).trim().slice(0, maxLen);
}

export function validateBulkCatalogInput(
  raw: Record<string, unknown>,
  maxIds = MAX_BULK_CATALOG_IDS,
): ValidationResult<{ ids: string[]; action: BulkCatalogAction }> {
  if (!Array.isArray(raw.ids) || raw.ids.length === 0) {
    return { ok: false, error: 'Selecione pelo menos um item do catálogo.' };
  }
  const uniqueIds = Array.from(
    new Set(
      raw.ids
        .filter((id): id is string => typeof id === 'string')
        .map((id) => sanitizeText(id, 120))
        .filter(Boolean),
    ),
  );
  if (uniqueIds.length === 0) {
    return { ok: false, error: 'Nenhum identificador de item válido foi informado.' };
  }
  if (uniqueIds.length > maxIds) {
    return {
      ok: false,
      error: `Execute ações em lote para no máximo ${maxIds} itens do catálogo por vez.`,
    };
  }
  const action = raw.action as BulkCatalogAction;
  if (typeof raw.action !== 'string' || !BULK_CATALOG_ACTIONS.has(action)) {
    return { ok: false, error: 'Ação em lote inválida para o catálogo.' };
  }
  return { ok: true, value: { ids: uniqueIds, action } };
}

export function validateCatalogItemPatchInput(
  raw: Record<string, unknown>,
): ValidationResult<CatalogItemPatchInput> {
  const patch: CatalogItemPatchInput = {};

  if (raw.name !== undefined) {
    const name = sanitizeText(raw.name, 120);
    if (name.length < 2) {
      return { ok: false, error: 'Informe um nome de item entre 2 e 120 caracteres.' };
    }
    patch.name = name;
  }

  if (raw.description !== undefined) {
    if (typeof raw.description !== 'string') {
      return { ok: false, error: 'Descrição do item inválida.' };
    }
    patch.description = sanitizeText(raw.description, 400);
  }

  if (raw.category !== undefined) {
    const category = sanitizeText(raw.category, 60);
    if (!category) {
      return { ok: false, error: 'Informe uma categoria válida.' };
    }
    patch.category = category;
  }

  if (raw.priceBRL !== undefined) {
    const price = typeof raw.priceBRL === 'number' ? raw.priceBRL : Number(raw.priceBRL);
    if (!Number.isFinite(price) || price < 0 || price > 100_000_000) {
      return {
        ok: false,
        error: 'Informe um preço válido em reais (entre R$ 0 e R$ 100.000.000).',
      };
    }
    patch.priceBRL = Math.round(price * 100) / 100;
  }

  if (raw.retailerId !== undefined) {
    if (typeof raw.retailerId !== 'string') {
      return { ok: false, error: 'SKU / código do item inválido.' };
    }
    patch.retailerId = sanitizeText(raw.retailerId, 80);
  }

  if (raw.productUrl !== undefined) {
    if (typeof raw.productUrl !== 'string') {
      return { ok: false, error: 'URL do produto inválida.' };
    }
    const url = raw.productUrl.trim();
    if (url && !isSafeCatalogExternalUrl(url)) {
      return { ok: false, error: 'URL do produto deve usar HTTPS público válido.' };
    }
    patch.productUrl = url;
  }

  if (raw.imageUrl !== undefined) {
    if (typeof raw.imageUrl !== 'string') {
      return { ok: false, error: 'URL da imagem inválida.' };
    }
    const url = raw.imageUrl.trim();
    if (url && !isSafeCatalogExternalUrl(url)) {
      return { ok: false, error: 'URL da imagem deve usar HTTPS público válido.' };
    }
    patch.imageUrl = url;
  }

  if (raw.manualPriority !== undefined) {
    const prio =
      typeof raw.manualPriority === 'number' ? raw.manualPriority : Number(raw.manualPriority);
    if (!Number.isFinite(prio) || prio < 1 || prio > 100) {
      return { ok: false, error: 'A prioridade manual deve estar entre 1 e 100.' };
    }
    patch.manualPriority = Math.round(prio);
  }

  if (raw.availability !== undefined) {
    if (raw.availability !== 'in_stock' && raw.availability !== 'out_of_stock') {
      return { ok: false, error: 'Disponibilidade inválida. Use em estoque ou sem estoque.' };
    }
    patch.availability = raw.availability;
  }

  if (raw.isHidden !== undefined) {
    if (typeof raw.isHidden !== 'boolean') {
      return { ok: false, error: 'Valor de visibilidade inválido.' };
    }
    patch.isHidden = raw.isHidden;
  }

  if (Object.keys(patch).length === 0) {
    return { ok: false, error: 'Nenhum campo válido informado para atualização.' };
  }

  return { ok: true, value: patch };
}

export function validateSimulationInput(
  raw: Record<string, unknown>,
  options: {
    mode: 'consorcio' | 'orcamento';
    defaultCategory: string;
    defaultCreditAmount: number;
    defaultTermMonths: number;
  },
): ValidationResult<ValidatedSimulationParams> {
  const isConsorcio = options.mode === 'consorcio';
  const minCredit = isConsorcio ? 10000 : 10;
  const maxCredit = 50_000_000;
  const minTerm = isConsorcio ? 12 : 1;
  const maxTerm = 240;

  const creditAmount =
    raw.creditAmount !== undefined && raw.creditAmount !== ''
      ? Number(raw.creditAmount)
      : options.defaultCreditAmount;
  if (!Number.isFinite(creditAmount) || creditAmount < minCredit || creditAmount > maxCredit) {
    return {
      ok: false,
      error: `Informe um valor entre ${formatBRL(minCredit)} e ${formatBRL(maxCredit)}.`,
    };
  }

  const termMonths =
    raw.termMonths !== undefined && raw.termMonths !== ''
      ? Number(raw.termMonths)
      : options.defaultTermMonths;
  if (!Number.isFinite(termMonths) || termMonths < minTerm || termMonths > maxTerm) {
    return {
      ok: false,
      error: `Informe um prazo entre ${minTerm} e ${maxTerm} meses/parcelas.`,
    };
  }

  const adminFeePercent =
    raw.adminFeePercent !== undefined && raw.adminFeePercent !== ''
      ? Number(raw.adminFeePercent)
      : isConsorcio
        ? 16
        : 0;
  if (!Number.isFinite(adminFeePercent) || adminFeePercent < -50 || adminFeePercent > 50) {
    return { ok: false, error: 'A taxa/desconto deve estar entre -50% e 50%.' };
  }

  const reserveFundPercent =
    raw.reserveFundPercent !== undefined && raw.reserveFundPercent !== ''
      ? Number(raw.reserveFundPercent)
      : isConsorcio
        ? 2
        : 0;
  if (!Number.isFinite(reserveFundPercent) || reserveFundPercent < 0 || reserveFundPercent > 20) {
    return { ok: false, error: 'O fundo de reserva deve estar entre 0% e 20%.' };
  }

  const bidPercent =
    raw.bidPercent !== undefined && raw.bidPercent !== '' ? Number(raw.bidPercent) : 20;
  if (!Number.isFinite(bidPercent) || bidPercent < 0 || bidPercent > 80) {
    return {
      ok: false,
      error: isConsorcio
        ? 'O lance total deve estar entre 0% e 80%.'
        : 'A entrada/sinal deve estar entre 0% e 80%.',
    };
  }

  const embeddedBidPercent =
    raw.embeddedBidPercent !== undefined && raw.embeddedBidPercent !== ''
      ? Number(raw.embeddedBidPercent)
      : isConsorcio
        ? 15
        : 0;
  if (
    !Number.isFinite(embeddedBidPercent) ||
    embeddedBidPercent < 0 ||
    embeddedBidPercent > 30
  ) {
    return { ok: false, error: 'O lance embutido deve estar entre 0% e 30%.' };
  }
  if (isConsorcio && embeddedBidPercent > bidPercent) {
    return {
      ok: false,
      error: 'O lance embutido não pode ser maior que o lance total ofertado.',
    };
  }

  const category = sanitizeText(raw.category, 60) || options.defaultCategory;

  return {
    ok: true,
    value: {
      category,
      creditAmount: Math.round(creditAmount * 100) / 100,
      termMonths: Math.round(termMonths),
      adminFeePercent: Math.round(adminFeePercent * 100) / 100,
      reserveFundPercent: Math.round(reserveFundPercent * 100) / 100,
      bidPercent: Math.round(bidPercent * 100) / 100,
      embeddedBidPercent: isConsorcio ? Math.round(embeddedBidPercent * 100) / 100 : 0,
    },
  };
}

export function filterCatalogProducts(
  items: readonly RankedCatalogProduct[],
  filters: {
    search: string;
    visibility: CatalogVisibilityFilter;
    category: string;
    stock: CatalogStockFilter;
  },
): RankedCatalogProduct[] {
  const q = filters.search.trim().toLowerCase();
  const cat = filters.category.trim().toLowerCase();
  return items.filter((item) => {
    if (filters.visibility === 'elegiveis' && !item.isEligibleForSales) return false;
    if (filters.visibility === 'ocultos' && item.isEligibleForSales) return false;
    if (filters.stock === 'em_estoque' && item.availability !== 'in_stock') return false;
    if (filters.stock === 'sem_estoque' && item.availability !== 'out_of_stock') return false;
    if (cat && cat !== 'todas' && item.category.toLowerCase() !== cat) return false;
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      (item.retailerId ?? '').toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q)
    );
  });
}

export function computeCatalogOpsMetrics(
  items: readonly RankedCatalogProduct[],
): CatalogOpsMetrics {
  const total = items.length;
  const averageTicketBRL =
    total > 0 ? Math.round((items.reduce((acc, p) => acc + p.priceBRL, 0) / total) * 100) / 100 : 0;
  const outOfStockCount = items.filter((p) => p.availability === 'out_of_stock').length;
  const hiddenCount = items.filter((p) => p.isHidden).length;
  const zeroConversionOffersCount = items.filter(
    (p) => p.offersCount > 0 && p.salesCount === 0,
  ).length;
  const categories = Array.from(
    new Set(items.map((p) => p.category.trim()).filter(Boolean)),
  ).sort((a, b) => a.localeCompare(b, 'pt-BR'));

  return {
    averageTicketBRL,
    outOfStockCount,
    hiddenCount,
    zeroConversionOffersCount,
    categories,
  };
}

export function exportCatalogToCsv(items: readonly RankedCatalogProduct[]): string {
  const headers = [
    'Rank',
    'Nome',
    'Categoria',
    'SKU',
    'Origem',
    'Preco_BRL',
    'Disponibilidade',
    'Visivel_IA',
    'Elegivel_IA',
    'Prioridade_Manual',
    'Score_Ranking',
    'Ofertas',
    'Vendas',
    'Conversao_Pct',
    'Receita_BRL',
    'URL_Produto',
  ];
  const rows = items.map((item) => [
    item.rank,
    item.name,
    item.category,
    item.retailerId ?? '',
    item.source === 'whatsapp_business_sync' ? 'WhatsApp Business' : 'Manual',
    item.priceBRL.toFixed(2),
    item.availability === 'in_stock' ? 'Em estoque' : 'Sem estoque',
    item.isHidden ? 'Oculto' : 'Visivel',
    item.isEligibleForSales ? 'Sim' : 'Nao',
    item.manualPriority,
    item.rankingScore.toFixed(1),
    item.offersCount,
    item.salesCount,
    item.conversionRatePercent.toFixed(1),
    item.revenueBRL.toFixed(2),
    item.productUrl ?? '',
  ]);
  const bodyRows = rows.map((row) => row.map(escapeIntegrationCsvCell).join(','));
  return `\uFEFF${[headers.join(','), ...bodyRows].join('\n')}`;
}

export function buildSimulationWhatsappText(params: {
  nicheName: string;
  categoryLabel: string;
  isConsorcio: boolean;
  result: SimulationResult;
  leadName?: string;
}): string {
  const { nicheName, categoryLabel, isConsorcio, result, leadName } = params;
  const greeting = leadName ? `Olá, ${leadName}! ` : 'Olá! ';
  if (isConsorcio) {
    return (
      `${greeting}Segue sua simulação de ${categoryLabel} (${nicheName}):\n` +
      `• Carta de crédito: ${formatBRL(result.creditAmount)}\n` +
      `• Prazo: ${result.termMonths}x\n` +
      `• Parcela integral: ${formatBRL(result.fullInstallment)} (meia parcela: ${formatBRL(result.halfInstallment)})\n` +
      `• Lance total ofertado: ${formatBRL(result.totalBidValue)} (embutido: ${formatBRL(result.embeddedBidValue)})\n` +
      `• Carta líquida disponível: ${formatBRL(result.netCreditLetter)}\n` +
      `• Parcela estimada pós-lance: ${formatBRL(result.postBidInstallment)}`
    );
  }
  return (
    `${greeting}Segue sua proposta de ${categoryLabel} (${nicheName}):\n` +
    `• Valor total com condições: ${formatBRL(result.totalPayable)}\n` +
    `• Parcelamento: ${result.termMonths}x de ${formatBRL(result.fullInstallment)}\n` +
    `• À vista no PIX (-10%): ${formatBRL(result.halfInstallment)}\n` +
    `• Entrada / Sinal: ${formatBRL(result.totalBidValue)}\n` +
    `• Saldo restante: ${formatBRL(result.netCreditLetter)} (${result.termMonths}x de ${formatBRL(result.postBidInstallment)})`
  );
}
