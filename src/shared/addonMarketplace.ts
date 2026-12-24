import type { AddonExtensionPoint } from './devPortal.js';
import {
  ADDON_CODE_TEMPLATES,
  validateAndSanitizeSourceFiles,
  type AddonSourceFile,
} from './addonCodeStudio.js';

export type AddonCategory =
  | 'vendas_crm'
  | 'erp_estoque'
  | 'pagamentos_pix'
  | 'ia_rag'
  | 'logistica'
  | 'automacao'
  | 'outros';

export type AddonPricingModel = 'gratis' | 'mensal' | 'uso' | 'unico';

export type MarketplaceAddonStatus =
  | 'rascunho'
  | 'em_revisao'
  | 'publicado'
  | 'rejeitado'
  | 'suspenso';

export interface MarketplaceAddonRecord {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  version: string;
  category: AddonCategory;
  authorName: string;
  authorEmail: string;
  ownerTenantId: string;
  extensionPoint: AddonExtensionPoint;
  endpointUrl: string;
  docsUrl: string;
  webhookEvents: string[];
  configSchemaJson: string;
  pricingModel: AddonPricingModel;
  priceBRL: number;
  trialDays: number;
  platformFeePercent: number;
  status: MarketplaceAddonStatus;
  reviewNote?: string;
  iconEmoji: string;
  accentHex: string;
  featured: boolean;
  tags: string[];
  sourceFiles?: AddonSourceFile[];
  installCount: number;
  ratingAvg: number;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export interface MarketplaceAddonInput {
  slug?: string;
  name: string;
  tagline: string;
  description: string;
  version?: string;
  category: AddonCategory;
  authorName?: string;
  extensionPoint: AddonExtensionPoint;
  endpointUrl: string;
  docsUrl?: string;
  webhookEvents?: string[];
  configSchemaJson?: string;
  pricingModel: AddonPricingModel;
  priceBRL?: number;
  trialDays?: number;
  iconEmoji?: string;
  accentHex?: string;
  tags?: string[];
  sourceFiles?: AddonSourceFile[];
}

export interface TenantAddonSubscription {
  id: string;
  tenantId: string;
  tenantName: string;
  addonId: string;
  addonSlug: string;
  addonName: string;
  authorTenantId: string;
  status: 'ativa' | 'trial' | 'cancelada';
  pricingModel: AddonPricingModel;
  monthlyPriceBRL: number;
  platformFeeBRL: number;
  devPayoutBRL: number;
  configValues: Record<string, string>;
  subscribedAt: string;
  trialEndsAt?: string;
  cancelledAt?: string;
  updatedAt: string;
}

export interface AddonCategoryMeta {
  id: AddonCategory;
  label: string;
}

export const ADDON_CATEGORIES: AddonCategoryMeta[] = [
  { id: 'vendas_crm', label: 'Vendas & CRM' },
  { id: 'erp_estoque', label: 'ERP & Estoque' },
  { id: 'pagamentos_pix', label: 'Pagamentos & PIX' },
  { id: 'ia_rag', label: 'IA & Conhecimento' },
  { id: 'logistica', label: 'Logística & Frete' },
  { id: 'automacao', label: 'Automação' },
  { id: 'outros', label: 'Outros' },
];

export const DEFAULT_PLATFORM_FEE_PERCENT = 20;

const ALLOWED_CATEGORIES = new Set<AddonCategory>(ADDON_CATEGORIES.map((c) => c.id));
const ALLOWED_PRICING = new Set<AddonPricingModel>(['gratis', 'mensal', 'uso', 'unico']);
const ALLOWED_EXTENSION_POINTS = new Set<AddonExtensionPoint>([
  'whatsapp_inbound_hook',
  'mascot_rag_provider',
  'mcp_tool',
  'crm_event_webhook',
  'checkout_pix_provider',
  'erp_stock_connector',
]);
const ALLOWED_HEX_RE = /^#[0-9a-fA-F]{6}$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VERSION_RE = /^\d+\.\d+\.\d+$/;

function cleanStr(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function slugifyAddonName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function isSafeHttpOrHttpsUrl(rawUrl: string, requireHttps = true): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (requireHttps) return parsed.protocol === 'https:';
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function computeAddonRevenueSplit(
  priceBRL: number,
  platformFeePercent = DEFAULT_PLATFORM_FEE_PERCENT,
): { grossBRL: number; platformFeeBRL: number; devPayoutBRL: number } {
  const gross = Math.max(0, Number.isFinite(priceBRL) ? Number(priceBRL.toFixed(2)) : 0);
  const feePct = Math.max(0, Math.min(50, platformFeePercent));
  const platformFeeBRL = Number(((gross * feePct) / 100).toFixed(2));
  const devPayoutBRL = Number((gross - platformFeeBRL).toFixed(2));
  return { grossBRL: gross, platformFeeBRL, devPayoutBRL };
}

export function validateMarketplaceAddonInput(
  raw: unknown,
):
  | {
      valid: true;
      data: Required<Omit<MarketplaceAddonInput, 'tags' | 'sourceFiles'>> & {
        tags: string[];
        sourceFiles: AddonSourceFile[];
      };
    }
  | { valid: false; errors: string[] } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, errors: ['Dados do add-on inválidos.'] };
  }
  const b = raw as Record<string, unknown>;
  const errors: string[] = [];

  const name = cleanStr(b.name, 64);
  if (name.length < 3) errors.push('O nome do add-on deve ter entre 3 e 64 caracteres.');

  const rawSlug = typeof b.slug === 'string' && b.slug.trim() ? b.slug.trim().toLowerCase() : slugifyAddonName(name);
  const slug = rawSlug.slice(0, 48);
  if (!slug || slug.length < 3 || !SLUG_RE.test(slug)) {
    errors.push('O slug deve usar apenas letras minúsculas, números e hífens (mín. 3 caracteres).');
  }

  const tagline = cleanStr(b.tagline, 110);
  if (tagline.length < 8) errors.push('Adicione um resumo curto (mínimo 8 caracteres).');

  const description = typeof b.description === 'string' ? b.description.trim().slice(0, 2000) : '';
  if (description.length < 20) errors.push('A descrição completa deve ter pelo menos 20 caracteres.');

  const version = cleanStr(b.version, 16) || '1.0.0';
  if (!VERSION_RE.test(version)) {
    errors.push('A versão deve seguir o formato semântico (ex.: 1.0.0).');
  }

  const category = typeof b.category === 'string' && ALLOWED_CATEGORIES.has(b.category as AddonCategory)
    ? (b.category as AddonCategory)
    : 'outros';

  const extensionPoint =
    typeof b.extensionPoint === 'string' && ALLOWED_EXTENSION_POINTS.has(b.extensionPoint as AddonExtensionPoint)
      ? (b.extensionPoint as AddonExtensionPoint)
      : 'crm_event_webhook';

  const endpointUrl = typeof b.endpointUrl === 'string' ? b.endpointUrl.trim().slice(0, 260) : '';
  if (!isSafeHttpOrHttpsUrl(endpointUrl, true)) {
    errors.push('O endpoint do add-on precisa ser uma URL HTTPS válida (ex.: https://api.suaempresa.com/addon).');
  }

  const docsUrlRaw = typeof b.docsUrl === 'string' ? b.docsUrl.trim().slice(0, 260) : '';
  if (docsUrlRaw && !isSafeHttpOrHttpsUrl(docsUrlRaw, true)) {
    errors.push('A URL de documentação precisa começar com https://.');
  }

  const pricingModel =
    typeof b.pricingModel === 'string' && ALLOWED_PRICING.has(b.pricingModel as AddonPricingModel)
      ? (b.pricingModel as AddonPricingModel)
      : 'gratis';

  const rawPrice = Number(b.priceBRL ?? 0);
  const priceBRL = pricingModel === 'gratis' ? 0 : Math.max(0, Math.min(99999, Number.isFinite(rawPrice) ? Number(rawPrice.toFixed(2)) : 0));
  if (pricingModel !== 'gratis' && priceBRL < 1) {
    errors.push('Informe um preço válido (mínimo R$ 1,00) para add-ons pagos.');
  }

  const rawTrial = Number(b.trialDays ?? 0);
  const trialDays = Math.max(0, Math.min(90, Number.isFinite(rawTrial) ? Math.round(rawTrial) : 0));

  const configSchemaJson =
    typeof b.configSchemaJson === 'string' && b.configSchemaJson.trim()
      ? b.configSchemaJson.trim().slice(0, 4000)
      : '{}';
  try {
    const parsed = JSON.parse(configSchemaJson);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      errors.push('O schema de configuração precisa ser um objeto JSON válido (ex.: {"apiKey": "string"}).');
    }
  } catch {
    errors.push('O schema de configuração JSON está malformado.');
  }

  const webhookEvents = Array.isArray(b.webhookEvents)
    ? Array.from(new Set(b.webhookEvents.map((e) => cleanStr(e, 48)).filter(Boolean))).slice(0, 12)
    : [];

  const tags = Array.isArray(b.tags)
    ? Array.from(new Set(b.tags.map((t) => cleanStr(t, 24)).filter(Boolean))).slice(0, 6)
    : [];

  const authorName = cleanStr(b.authorName, 60) || 'Desenvolvedor Parceiro';
  const iconEmoji = cleanStr(b.iconEmoji, 8) || '🧩';
  const accentHex =
    typeof b.accentHex === 'string' && ALLOWED_HEX_RE.test(b.accentHex.trim())
      ? b.accentHex.trim()
      : '#10b981';

  const sourceCheck = validateAndSanitizeSourceFiles(b.sourceFiles);
  if (!sourceCheck.valid) {
    errors.push(...sourceCheck.errors);
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    data: {
      slug,
      name,
      tagline,
      description,
      version,
      category,
      authorName,
      extensionPoint,
      endpointUrl,
      docsUrl: docsUrlRaw,
      webhookEvents,
      configSchemaJson,
      pricingModel,
      priceBRL,
      trialDays,
      iconEmoji,
      accentHex,
      tags,
      sourceFiles: sourceCheck.valid ? sourceCheck.files : [],
    },
  };
}

export function extractConfigSchemaKeys(configSchemaJson: string): Array<{ key: string; hint: string }> {
  try {
    const parsed = JSON.parse(configSchemaJson || '{}') as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return [];
    return Object.entries(parsed)
      .slice(0, 12)
      .map(([key, val]) => ({
        key: key.slice(0, 48),
        hint: typeof val === 'string' ? val.slice(0, 80) : JSON.stringify(val).slice(0, 80),
      }));
  } catch {
    return [];
  }
}

export function sanitizeAddonConfigValues(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>).slice(0, 16)) {
    const cleanKey = cleanStr(key, 48);
    if (!cleanKey) continue;
    out[cleanKey] = typeof val === 'string' ? val.slice(0, 240) : String(val ?? '').slice(0, 240);
  }
  return out;
}

export function filterMarketplaceAddons(
  addons: readonly MarketplaceAddonRecord[],
  filters: {
    search?: string;
    category?: AddonCategory | 'all';
    pricing?: AddonPricingModel | 'all';
  },
): MarketplaceAddonRecord[] {
  const q = (filters.search || '').trim().toLowerCase();
  return addons.filter((addon) => {
    if (filters.category && filters.category !== 'all' && addon.category !== filters.category) {
      return false;
    }
    if (filters.pricing && filters.pricing !== 'all' && addon.pricingModel !== filters.pricing) {
      return false;
    }
    if (q) {
      const hay = `${addon.name} ${addon.slug} ${addon.tagline} ${addon.authorName} ${addon.tags.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function computeCreatorMarketplaceStats(
  addons: readonly MarketplaceAddonRecord[],
  subscriptions: readonly TenantAddonSubscription[],
  ownerTenantId: string,
): {
  totalAddons: number;
  publishedAddons: number;
  inReviewAddons: number;
  activeSubscribers: number;
  grossMrrBRL: number;
  netCreatorMrrBRL: number;
} {
  const mine = addons.filter((a) => a.ownerTenantId === ownerTenantId);
  const myIds = new Set(mine.map((a) => a.id));
  const activeSubs = subscriptions.filter(
    (s) => myIds.has(s.addonId) && (s.status === 'ativa' || s.status === 'trial'),
  );
  const grossMrrBRL = Number(
    activeSubs
      .filter((s) => s.status === 'ativa' && s.pricingModel === 'mensal')
      .reduce((acc, s) => acc + s.monthlyPriceBRL, 0)
      .toFixed(2),
  );
  const netCreatorMrrBRL = Number(
    activeSubs
      .filter((s) => s.status === 'ativa' && s.pricingModel === 'mensal')
      .reduce((acc, s) => acc + s.devPayoutBRL, 0)
      .toFixed(2),
  );

  return {
    totalAddons: mine.length,
    publishedAddons: mine.filter((a) => a.status === 'publicado').length,
    inReviewAddons: mine.filter((a) => a.status === 'em_revisao').length,
    activeSubscribers: activeSubs.length,
    grossMrrBRL,
    netCreatorMrrBRL,
  };
}

export function createSeedMarketplaceAddons(nowIso = new Date().toISOString()): MarketplaceAddonRecord[] {
  return [
    {
      id: 'mkp_seed_bling_stock',
      slug: 'bling-estoque-live',
      name: 'Bling Estoque Live',
      tagline: 'Consulta saldo, preço e similares em tempo real direto do ERP Bling.',
      description:
        'Conecte sua conta Bling ao agente de WhatsApp para responder disponibilidade de produtos, reservar itens em negociação e avisar o vendedor quando o estoque ficar crítico.',
      version: '2.1.0',
      category: 'erp_estoque',
      authorName: 'ZapSaaSPro Labs',
      authorEmail: 'labs@zapsaaspro.com.br',
      ownerTenantId: 'system-marketplace',
      extensionPoint: 'erp_stock_connector',
      endpointUrl: 'https://addons.zapsaaspro.com.br/bling-stock',
      docsUrl: 'https://docs.zapsaaspro.com.br/addons/bling-estoque-live',
      webhookEvents: ['message.received', 'catalog.offer'],
      configSchemaJson: JSON.stringify({
        blingDepositoId: 'ID do depósito padrão no Bling',
        margemSeguranca: 'Qtd mínima de reserva (ex.: 2)',
      }, null, 2),
      pricingModel: 'mensal',
      priceBRL: 79,
      trialDays: 7,
      platformFeePercent: DEFAULT_PLATFORM_FEE_PERCENT,
      status: 'publicado',
      iconEmoji: '📦',
      accentHex: '#10b981',
      featured: true,
      tags: ['ERP', 'Bling', 'Estoque'],
      sourceFiles: [
        {
          id: 'seed_bling_ts',
          path: 'src/handler.ts',
          language: 'typescript',
          content: ADDON_CODE_TEMPLATES[0].content,
          updatedAt: nowIso,
        },
        {
          id: 'seed_bling_css',
          path: 'ui/styles.css',
          language: 'css',
          content: ADDON_CODE_TEMPLATES[2].content,
          updatedAt: nowIso,
        },
      ],
      installCount: 42,
      ratingAvg: 4.9,
      createdAt: nowIso,
      updatedAt: nowIso,
      publishedAt: nowIso,
    },
    {
      id: 'mkp_seed_frete_ia',
      slug: 'melhor-envio-cotador',
      name: 'Cotador Melhor Envio IA',
      tagline: 'Calcula PAC, SEDEX e Jadlog automaticamente quando o cliente envia o CEP.',
      description:
        'Detecta CEPs na conversa do WhatsApp, consulta múltiplas transportadoras em menos de 1 segundo e envia o comparativo pronto para o cliente fechar o pedido.',
      version: '1.4.2',
      category: 'logistica',
      authorName: 'ConectaLog Dev',
      authorEmail: 'dev@conectalog.com.br',
      ownerTenantId: 'system-marketplace',
      extensionPoint: 'mcp_tool',
      endpointUrl: 'https://addons.zapsaaspro.com.br/melhor-envio',
      docsUrl: 'https://docs.zapsaaspro.com.br/addons/melhor-envio',
      webhookEvents: ['message.received', 'lead.updated'],
      configSchemaJson: JSON.stringify({
        cepOrigem: 'CEP de origem (ex.: 01310-100)',
        prazoAdicionalDias: 'Dias extras de separação',
      }, null, 2),
      pricingModel: 'mensal',
      priceBRL: 49,
      trialDays: 14,
      platformFeePercent: DEFAULT_PLATFORM_FEE_PERCENT,
      status: 'publicado',
      iconEmoji: '🚚',
      accentHex: '#0ea5e9',
      featured: true,
      tags: ['Frete', 'CEP', 'E-commerce'],
      sourceFiles: [
        {
          id: 'seed_frete_java',
          path: 'java/AddonWebhookController.java',
          language: 'java',
          content: ADDON_CODE_TEMPLATES[1].content,
          updatedAt: nowIso,
        },
      ],
      installCount: 31,
      ratingAvg: 4.8,
      createdAt: nowIso,
      updatedAt: nowIso,
      publishedAt: nowIso,
    },
    {
      id: 'mkp_seed_pix_concilia',
      slug: 'pix-conciliacao-pro',
      name: 'Conciliação PIX Instantânea',
      tagline: 'Confirma pagamento PIX, atualiza CRM e dispara agradecimento automático.',
      description:
        'Integra webhooks bancários para dar baixa automática em faturas, mover o lead para "Fechado" no Kanban e notificar sua equipe financeira em tempo real.',
      version: '1.2.0',
      category: 'pagamentos_pix',
      authorName: 'FinFlow Studio',
      authorEmail: 'contato@finflow.dev',
      ownerTenantId: 'system-marketplace',
      extensionPoint: 'checkout_pix_provider',
      endpointUrl: 'https://addons.zapsaaspro.com.br/pix-concilia',
      docsUrl: 'https://docs.zapsaaspro.com.br/addons/pix-concilia',
      webhookEvents: ['invoice.paid', 'invoice.created'],
      configSchemaJson: JSON.stringify({
        bancoGateway: 'Asaas, Mercado Pago ou Efí',
        moverEtapaKanban: 'Etapa destino (ex.: ganho)',
      }, null, 2),
      pricingModel: 'mensal',
      priceBRL: 59,
      trialDays: 7,
      platformFeePercent: DEFAULT_PLATFORM_FEE_PERCENT,
      status: 'publicado',
      iconEmoji: '⚡',
      accentHex: '#f59e0b',
      featured: false,
      tags: ['PIX', 'Financeiro', 'Webhook'],
      installCount: 28,
      ratingAvg: 4.7,
      createdAt: nowIso,
      updatedAt: nowIso,
      publishedAt: nowIso,
    },
    {
      id: 'mkp_seed_cnpj_enrich',
      slug: 'enriquecedor-cnpj-b2b',
      name: 'Enriquecedor CNPJ B2B',
      tagline: 'Consulta razão social, CNAE e porte automaticamente para leads B2B.',
      description:
        'Sempre que um cliente informa o CNPJ no WhatsApp, o add-on preenche os campos personalizados do CRM com situação cadastral, cidade/UF e quadro societário.',
      version: '1.0.5',
      category: 'vendas_crm',
      authorName: 'ZapSaaSPro Labs',
      authorEmail: 'labs@zapsaaspro.com.br',
      ownerTenantId: 'system-marketplace',
      extensionPoint: 'crm_event_webhook',
      endpointUrl: 'https://addons.zapsaaspro.com.br/cnpj-enrich',
      docsUrl: 'https://docs.zapsaaspro.com.br/addons/cnpj-enrich',
      webhookEvents: ['lead.created', 'lead.updated'],
      configSchemaJson: JSON.stringify({
        preencherCamposAutomatico: 'sim ou nao',
      }, null, 2),
      pricingModel: 'gratis',
      priceBRL: 0,
      trialDays: 0,
      platformFeePercent: 0,
      status: 'publicado',
      iconEmoji: '🏢',
      accentHex: '#8b5cf6',
      featured: false,
      tags: ['B2B', 'CNPJ', 'Grátis'],
      installCount: 64,
      ratingAvg: 4.9,
      createdAt: nowIso,
      updatedAt: nowIso,
      publishedAt: nowIso,
    },
  ];
}
