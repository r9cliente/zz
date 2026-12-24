import type { Lead } from './consortium.js';
import type { ExternalStockItemSnapshot } from './externalStockApi.js';
import { validatePublicCrawlUrl } from './tenantKnowledge.js';

export interface RegisteredSupplier {
  id: string;
  name: string;
  category: string;
  whatsappPhone: string;
  webhookUrl?: string;
  etaDays: number;
  notes?: string;
  active: boolean;
}

export interface SupplierValidationInput {
  id?: unknown;
  name?: unknown;
  category?: unknown;
  whatsappPhone?: unknown;
  webhookUrl?: unknown;
  etaDays?: unknown;
  notes?: unknown;
  active?: unknown;
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function cleanPhoneDigits(raw: string): string {
  return raw.replace(/\D+/g, '').slice(0, 18);
}

export function validateRegisteredSupplier(
  input: SupplierValidationInput,
): { valid: true; data: RegisteredSupplier } | { valid: false; error: string } {
  const name = typeof input.name === 'string' ? input.name.trim().slice(0, 80) : '';
  if (name.length < 2) {
    return { valid: false, error: 'Informe o nome do fornecedor (mínimo 2 caracteres).' };
  }

  const category =
    typeof input.category === 'string' && input.category.trim()
      ? input.category.trim().slice(0, 60)
      : 'Geral';

  const whatsappPhone =
    typeof input.whatsappPhone === 'string' ? cleanPhoneDigits(input.whatsappPhone) : '';
  if (whatsappPhone && (whatsappPhone.length < 10 || whatsappPhone.length > 15)) {
    return {
      valid: false,
      error: 'WhatsApp do fornecedor deve ter entre 10 e 15 dígitos (ex: 5511999990000).',
    };
  }

  const rawWebhook = typeof input.webhookUrl === 'string' ? input.webhookUrl.trim() : '';
  let webhookUrl: string | undefined;
  if (rawWebhook) {
    const check = validatePublicCrawlUrl(rawWebhook);
    if (!check.valid) {
      return { valid: false, error: `Webhook do fornecedor "${name}": ${check.error}` };
    }
    if (!check.normalizedUrl.startsWith('https://')) {
      return {
        valid: false,
        error: `Webhook do fornecedor "${name}" deve usar HTTPS público.`,
      };
    }
    webhookUrl = check.normalizedUrl;
  }

  const rawEta = Number(input.etaDays ?? 4);
  if (!Number.isFinite(rawEta) || rawEta < 1 || rawEta > 60) {
    return { valid: false, error: 'Prazo médio do fornecedor deve ser entre 1 e 60 dias.' };
  }

  const rawId = typeof input.id === 'string' ? input.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) : '';
  const id = rawId || `sup-${Date.now()}-${Math.floor(Math.random() * 9999)}`;
  const notes =
    typeof input.notes === 'string' && input.notes.trim()
      ? input.notes.trim().slice(0, 160)
      : undefined;

  return {
    valid: true,
    data: {
      id,
      name,
      category,
      whatsappPhone,
      webhookUrl,
      etaDays: Math.round(rawEta),
      notes,
      active: input.active !== false,
    },
  };
}

export function sanitizeSuppliersList(
  rawList: unknown,
  maxItems = 30,
): { valid: true; data: RegisteredSupplier[] } | { valid: false; error: string } {
  if (!Array.isArray(rawList)) {
    return { valid: false, error: 'Lista de fornecedores inválida.' };
  }
  const seen = new Set<string>();
  const out: RegisteredSupplier[] = [];
  for (const entry of rawList.slice(0, maxItems)) {
    if (!entry || typeof entry !== 'object') continue;
    const res = validateRegisteredSupplier(entry as SupplierValidationInput);
    if (!res.valid) return res;
    if (seen.has(res.data.id)) continue;
    seen.add(res.data.id);
    out.push(res.data);
  }
  return { valid: true, data: out };
}

export function createEffectiveSuppliersList(params: {
  suppliers?: RegisteredSupplier[];
  fallbackSupplierName?: string;
  fallbackWebhookUrl?: string;
}): RegisteredSupplier[] {
  if (params.suppliers && params.suppliers.length > 0) {
    return params.suppliers;
  }
  const fallbackName = params.fallbackSupplierName?.trim();
  if (!fallbackName) return [];
  return [
    {
      id: 'sup-principal',
      name: fallbackName,
      category: 'Geral',
      whatsappPhone: '',
      webhookUrl: params.fallbackWebhookUrl?.trim() || undefined,
      etaDays: 4,
      notes: 'Fornecedor principal configurado no conector de estoque.',
      active: true,
    },
  ];
}

export function matchSuppliersForItem(
  suppliers: readonly RegisteredSupplier[],
  context: { category?: string; query?: string },
): Array<RegisteredSupplier & { matchScore: number; matchesCategory: boolean }> {
  const catNorm = normalizeText(context.category || '');
  const queryTokens = normalizeText(context.query || '')
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);

  return suppliers
    .filter((s) => s.active)
    .map((sup) => {
      const supCat = normalizeText(sup.category);
      const supName = normalizeText(`${sup.name} ${sup.notes ?? ''}`);
      let matchScore = 10;
      let matchesCategory = false;

      if (
        catNorm &&
        supCat &&
        supCat !== 'geral' &&
        (supCat.includes(catNorm) || catNorm.includes(supCat))
      ) {
        matchScore += 60;
        matchesCategory = true;
      } else if (supCat === 'geral') {
        matchScore += 20;
      }

      for (const token of queryTokens) {
        if (supCat.includes(token) || supName.includes(token)) {
          matchScore += 18;
          matchesCategory = true;
        }
      }

      // Slightly prefer faster lead time on ties
      matchScore += Math.max(0, 10 - Math.min(10, sup.etaDays));
      return { ...sup, matchScore, matchesCategory };
    })
    .sort((a, b) => b.matchScore - a.matchScore || a.etaDays - b.etaDays);
}

const REQUEST_FILLER_RE =
  /\b(oi|ol[áa]|bom dia|boa tarde|boa noite|tudo bem|voc[êe]s|voces|tem|t[êe]m|teriam|queria|gostaria|preciso|procuro|busco|saber|qual|quanto|custa|valor|pre[çc]o|estoque|dispon[íi]vel|disponivel|pronta entrega|um|uma|uns|umas|de|do|da|dos|das|o|a|os|as|para|pra|por favor|pfv|me|ver|manda|pode|confirma|consegue|ai|a[íi])\b/gi;

export function extractRequestedProductQuery(lead: Pick<Lead, 'category' | 'messages'>): string {
  const clientMsgs = (lead.messages ?? [])
    .filter((m) => m.sender === 'cliente' && !m.isInternalNote)
    .slice(-4)
    .reverse();

  for (const msg of clientMsgs) {
    const raw = [msg.text || '', msg.transcript || ''].join(' ').trim();
    if (!raw || raw === '[Áudio]' || raw === '[Imagem]') continue;
    const cleaned = raw
      .replace(REQUEST_FILLER_RE, ' ')
      .replace(/[?!.,;:()[\]"']/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned.length >= 3) {
      return cleaned.slice(0, 80);
    }
  }

  return (lead.category || '').trim().slice(0, 60);
}

export function formatSupplierBrl(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(safe);
}

export function buildSupplierQuoteMessage(params: {
  supplierName: string;
  companyName: string;
  productName: string;
  sku: string;
  quantity: number;
  customerName?: string;
}): string {
  const qty = Math.max(1, Math.round(params.quantity || 1));
  const customerTag = params.customerName?.trim() ? ` (demanda: ${params.customerName.trim()})` : '';
  return (
    `Olá, equipe ${params.supplierName}! Aqui é da ${params.companyName}.\n` +
    `Gostaria de cotar disponibilidade e melhor valor unitário para:\n` +
    `• Item: ${params.productName}\n` +
    `• SKU/Ref: ${params.sku}\n` +
    `• Quantidade: ${qty} un.${customerTag}\n\n` +
    `Conseguem confirmar preço, estoque e prazo estimado de entrega? Obrigado!`
  );
}

export function buildSupplierWhatsAppUrl(phone: string, text: string): string | null {
  const digits = cleanPhoneDigits(phone);
  if (digits.length < 10) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function buildSimilarsWhatsAppOffer(params: {
  customerName?: string;
  requestedQuery: string;
  matchedItem?: ExternalStockItemSnapshot | null;
  similars: ExternalStockItemSnapshot[];
}): string {
  const firstName = params.customerName?.trim().split(/\s+/)[0] || '';
  const greeting = firstName ? `Oi ${firstName}! ` : 'Oi! ';
  const refName = params.matchedItem?.name || params.requestedQuery;

  if (params.similars.length === 0) {
    return `${greeting}Conferi aqui e ${refName} está sem saldo imediato no momento. Quer que eu abra uma cotação com nossos fornecedores para verificar prazo e valor?`;
  }

  const lines = params.similars
    .slice(0, 3)
    .map(
      (s) =>
        `• ${s.name} — ${formatSupplierBrl(s.priceBRL)} (${s.availableQty} ${s.availableQty === 1 ? 'un.' : 'un.'} disponível)`,
    )
    .join('\n');

  return (
    `${greeting}Verifiquei nosso estoque e ${refName} está indisponível para envio imediato, ` +
    `mas separei ótimas opções similares com pronta entrega:\n${lines}\n\n` +
    `Alguma dessas atende o que você procura? Se preferir o modelo exato, também consigo cotar com nossos fornecedores!`
  );
}

export function selectAutoQuoteSuppliers(params: {
  suppliers: readonly RegisteredSupplier[];
  category?: string;
  query?: string;
  existingSupplierNamesForSku?: ReadonlySet<string>;
  maxBatch?: number;
}): Array<RegisteredSupplier & { matchScore: number; matchesCategory: boolean }> {
  const maxBatch = Math.max(1, Math.min(8, Math.floor(params.maxBatch ?? 4)));
  const alreadyQuoted = new Set<string>(
    [...(params.existingSupplierNamesForSku ?? [])].map((n) => normalizeText(n)),
  );
  const ranked = matchSuppliersForItem(params.suppliers, {
    category: params.category,
    query: params.query,
  });
  const eligible = ranked.filter((s) => !alreadyQuoted.has(normalizeText(s.name)));
  const preferred = eligible.filter((s) => s.matchesCategory);
  return (preferred.length > 0 ? preferred : eligible).slice(0, maxBatch);
}

export function filterBackordersForLead<
  T extends { customerPhone: string; customerName: string; sku: string; supplierName: string; status: string },
>(requests: readonly T[], lead: { phone: string; name: string }): T[] {
  const leadDigits = cleanPhoneDigits(lead.phone);
  const leadLast8 = leadDigits.length >= 8 ? leadDigits.slice(-8) : leadDigits;
  const leadNameNorm = normalizeText(lead.name);

  return requests.filter((req) => {
    const reqDigits = cleanPhoneDigits(req.customerPhone);
    if (leadLast8.length >= 8 && reqDigits.endsWith(leadLast8)) return true;
    const reqNameNorm = normalizeText(req.customerName);
    if (leadNameNorm.length >= 3 && reqNameNorm === leadNameNorm) return true;
    return false;
  });
}
