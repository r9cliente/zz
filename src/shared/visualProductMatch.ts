import type { SpecialOrderApprovalState } from './ecommercePlaybook.js';

export type VisualImageQuality = 'clear' | 'partial' | 'blurry';

export interface ExtractedVisualProduct {
  productName: string;
  category: string;
  brandOrStyle: string;
  dominantColors: string[];
  materialOrFinish: string;
  technicalSpecs: string[];
  ocrTextOrCode: string;
  keywords: string[];
  confidence: number;
  imageQuality: VisualImageQuality;
  imageQualityNote: string;
}

export interface VisualCatalogItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  brandOrStyle: string;
  colors: string[];
  material: string;
  specs: string[];
  keywords: string[];
  priceBRL: number;
  inStockQty: number;
  warehouseLabel: string;
  deliveryEta: string;
  swatchHex: string;
  accentHex: string;
  visualTag: string;
  supplierQuote: {
    supplierName: string;
    costBRL: number;
    customerPriceBRL: number;
    leadTimeDays: number;
    depositPercent: number;
  };
  managerRuleLabel: string;
}

export interface VisualRankedMatch {
  item: VisualCatalogItem;
  score: number;
  matchType: 'exact_sku' | 'exact_visual' | 'visual_similar';
  matchedSignals: string[];
}

export type VisualSearchOutcomeStage =
  | 'exact_in_stock'
  | 'exact_out_of_stock_similars'
  | 'visual_similars_only'
  | 'low_quality_photo'
  | 'no_match_sourcing';

export interface VisualSearchPipelineStep {
  step: string;
  detail: string;
  status: 'done' | 'waiting' | 'blocked';
}

export interface VisualSearchOutcome {
  stage: VisualSearchOutcomeStage;
  headline: string;
  statusLabel: string;
  confidenceScore: number;
  exactMatch: VisualRankedMatch | null;
  similarMatches: VisualRankedMatch[];
  canOfferInStock: boolean;
  canOfferSimilars: boolean;
  canOfferBackorder: boolean;
  backorderTarget: VisualCatalogItem | null;
  approvedBy: 'none' | 'supplier' | 'manager' | 'both';
  whatsappReplyPreview: string;
  clarificationQuestions: string[];
  pipelineSteps: VisualSearchPipelineStep[];
}

export interface VisualSearchDemoCase {
  id: string;
  shortTitle: string;
  scenarioTag: string;
  customerName: string;
  customerCaption: string;
  previewKind: 'jacket' | 'armchair' | 'inverter' | 'blurry';
  extracted: ExtractedVisualProduct;
}

export const VISUAL_SEARCH_CATALOG: VisualCatalogItem[] = [
  {
    id: 'vis-jaqueta-linho',
    sku: 'ATL-JQT-042',
    name: 'Jaqueta Estruturada Linho Areia',
    category: 'Vestuário',
    brandOrStyle: 'Minimalista Atelier',
    colors: ['areia', 'bege', 'cru'],
    material: 'linho natural estruturado',
    specs: ['botões frontais', 'bolsos utilitários', 'tam P M G', 'corte reto'],
    keywords: ['jaqueta', 'casaco', 'linho', 'areia', 'bege', 'estruturada', 'sobreposicao'],
    priceBRL: 389,
    inStockQty: 6,
    warehouseLabel: 'CD São Paulo · Saldo real ERP',
    deliveryEta: 'Pronta entrega · Despacho em 24h',
    swatchHex: '#d8cbb8',
    accentHex: '#8c7456',
    visualTag: 'Vestuário · Pronta entrega',
    supplierQuote: {
      supplierName: 'Confecção Atelier Sul',
      costBRL: 185,
      customerPriceBRL: 389,
      leadTimeDays: 7,
      depositPercent: 0,
    },
    managerRuleLabel: 'Saldo positivo no servidor externo — liberação imediata',
  },
  {
    id: 'vis-blazer-linho',
    sku: 'ATL-BLZ-044',
    name: 'Blazer Alfaiataria Linho Off-White',
    category: 'Vestuário',
    brandOrStyle: 'Alfaiataria Contemporânea',
    colors: ['off-white', 'bege', 'areia'],
    material: 'linho misto respirável',
    specs: ['lapela fina', 'forro leve', 'tam P M G'],
    keywords: ['blazer', 'jaqueta', 'casaco', 'linho', 'off-white', 'alfaiataria'],
    priceBRL: 419,
    inStockQty: 5,
    warehouseLabel: 'CD São Paulo · Saldo real ERP',
    deliveryEta: 'Pronta entrega · Despacho em 24h',
    swatchHex: '#eee8dc',
    accentHex: '#a39580',
    visualTag: 'Similar de estilo e tecido',
    supplierQuote: {
      supplierName: 'Confecção Atelier Sul',
      costBRL: 205,
      customerPriceBRL: 419,
      leadTimeDays: 7,
      depositPercent: 0,
    },
    managerRuleLabel: 'Saldo positivo em estoque',
  },
  {
    id: 'vis-bolsa-siena',
    sku: 'ATL-BLS-119',
    name: 'Bolsa Crossbody Siena Couro Conhaque',
    category: 'Couro & Acessórios',
    brandOrStyle: 'Curadoria Couro Legítimo',
    colors: ['conhaque', 'caramelo', 'marrom'],
    material: 'couro legítimo estruturado',
    specs: ['alça ajustável', 'fecho dourado', 'compartimento interno'],
    keywords: ['bolsa', 'crossbody', 'tiracolo', 'couro', 'caramelo', 'conhaque', 'marrom'],
    priceBRL: 329,
    inStockQty: 4,
    warehouseLabel: 'CD São Paulo · 4 un. disponíveis',
    deliveryEta: 'Pronta entrega · Envio hoje',
    swatchHex: '#9c5a2d',
    accentHex: '#5e3214',
    visualTag: 'Couro · Pronta entrega',
    supplierQuote: {
      supplierName: 'Couros Serra Gaúcha',
      costBRL: 158,
      customerPriceBRL: 329,
      leadTimeDays: 6,
      depositPercent: 0,
    },
    managerRuleLabel: 'Disponível para envio imediato',
  },
  {
    id: 'vis-bolsa-tote',
    sku: 'ATL-BLS-124',
    name: 'Bolsa Tote Estruturada Couro Caramelo',
    category: 'Couro & Acessórios',
    brandOrStyle: 'Executivo Urbano',
    colors: ['caramelo', 'marrom', 'conhaque'],
    material: 'couro bovino texturizado',
    specs: ['alça dupla', 'cabe notebook 14', 'ziper superior'],
    keywords: ['bolsa', 'tote', 'couro', 'caramelo', 'marrom', 'estruturada'],
    priceBRL: 449,
    inStockQty: 3,
    warehouseLabel: 'CD São Paulo · 3 un. disponíveis',
    deliveryEta: 'Pronta entrega · Envio hoje',
    swatchHex: '#b36b38',
    accentHex: '#6b3b19',
    visualTag: 'Similar em couro caramelo',
    supplierQuote: {
      supplierName: 'Couros Serra Gaúcha',
      costBRL: 215,
      customerPriceBRL: 449,
      leadTimeDays: 8,
      depositPercent: 0,
    },
    managerRuleLabel: 'Disponível para envio imediato',
  },
  {
    id: 'vis-poltrona-boucle',
    sku: 'MOV-PLT-088',
    name: 'Poltrona Escultural Bouclé Off-White (Base Carvalho)',
    category: 'Mobiliário & Decoração',
    brandOrStyle: 'Design Orgânico Contemporâneo',
    colors: ['off-white', 'branco', 'creme', 'carvalho'],
    material: 'tecido bouclé e madeira carvalho natural',
    specs: ['encosto curvo', 'base madeira maciça', '82cm largura'],
    keywords: ['poltrona', 'cadeira', 'boucle', 'off-white', 'carvalho', 'madeira', 'escultural', 'sala'],
    priceBRL: 1890,
    inStockQty: 0,
    warehouseLabel: 'Showroom & CD · Saldo 0 (lote esgotado)',
    deliveryEta: 'Sob encomenda mediante aprovação',
    swatchHex: '#f1ece2',
    accentHex: '#b08b63',
    visualTag: 'Estoque zerado · Sob encomenda',
    supplierQuote: {
      supplierName: 'Marcenaria Serra & Tecelagem Prime',
      costBRL: 1280,
      customerPriceBRL: 1920,
      leadTimeDays: 12,
      depositPercent: 40,
    },
    managerRuleLabel: 'Produção sob encomenda liberada após orçamento da fábrica ou aval do gerente',
  },
  {
    id: 'vis-poltrona-linho',
    sku: 'MOV-PLT-089',
    name: 'Poltrona Escultural Linho Cru (Base Carvalho Natural)',
    category: 'Mobiliário & Decoração',
    brandOrStyle: 'Design Orgânico Contemporâneo',
    colors: ['cru', 'off-white', 'bege', 'carvalho'],
    material: 'linho natural e madeira carvalho',
    specs: ['mesmo desenho curvo', 'base madeira maciça', '82cm largura'],
    keywords: ['poltrona', 'linho', 'cru', 'off-white', 'carvalho', 'madeira', 'escultural', 'sala'],
    priceBRL: 1790,
    inStockQty: 3,
    warehouseLabel: 'CD Curitiba · 3 un. em estoque',
    deliveryEta: 'Pronta entrega · Entrega em 3 dias úteis',
    swatchHex: '#e6decb',
    accentHex: '#9d7952',
    visualTag: 'Similar visual · Pronta entrega',
    supplierQuote: {
      supplierName: 'Marcenaria Serra & Tecelagem Prime',
      costBRL: 1190,
      customerPriceBRL: 1790,
      leadTimeDays: 10,
      depositPercent: 30,
    },
    managerRuleLabel: 'Pronta entrega disponível no CD',
  },
  {
    id: 'vis-poltrona-areia',
    sku: 'MOV-PLT-091',
    name: 'Poltrona Curva Bouclé Areia (Base Freijó)',
    category: 'Mobiliário & Decoração',
    brandOrStyle: 'Design Orgânico Contemporâneo',
    colors: ['areia', 'bege', 'creme', 'freijo'],
    material: 'tecido bouclé e madeira freijó',
    specs: ['encosto envolvente', 'base madeira natural', 'toque bouclé'],
    keywords: ['poltrona', 'boucle', 'areia', 'bege', 'madeira', 'freijo', 'curva', 'sala'],
    priceBRL: 1940,
    inStockQty: 2,
    warehouseLabel: 'CD Curitiba · 2 un. em estoque',
    deliveryEta: 'Pronta entrega · Despacho em 48h',
    swatchHex: '#dfd3be',
    accentHex: '#8d6440',
    visualTag: 'Mesmo tecido bouclé · Pronta entrega',
    supplierQuote: {
      supplierName: 'Marcenaria Serra & Tecelagem Prime',
      costBRL: 1310,
      customerPriceBRL: 1940,
      leadTimeDays: 12,
      depositPercent: 40,
    },
    managerRuleLabel: 'Pronta entrega disponível no CD',
  },
  {
    id: 'vis-inversor-5kw',
    sku: 'IND-INV-5000',
    name: 'Inversor de Frequência Vetorial 5kW Trifásico 380V',
    category: 'Automação Industrial',
    brandOrStyle: 'Linha Industrial Vetorial',
    colors: ['cinza', 'preto', 'aluminio'],
    material: 'carcaça metálica com dissipador alumínio',
    specs: ['5kW', 'trifásico', '380V', 'IHM digital', 'MODBUS'],
    keywords: ['inversor', 'frequencia', 'vetorial', '5kw', 'trifasico', '380v', 'motor', 'industrial', 'etiqueta'],
    priceBRL: 2890,
    inStockQty: 0,
    warehouseLabel: 'CD Matriz · Saldo 0 (última saída há 2h)',
    deliveryEta: 'Sob encomenda após orçamento/aval',
    swatchHex: '#475569',
    accentHex: '#0f172a',
    visualTag: 'OCR exato · Estoque zerado',
    supplierQuote: {
      supplierName: 'Distribuidora SulMotores (Homologado)',
      costBRL: 2240,
      customerPriceBRL: 2940,
      leadTimeDays: 5,
      depositPercent: 30,
    },
    managerRuleLabel: 'Ticket > R$ 2.500 sem saldo local exige orçamento aprovado ou aval do gerente',
  },
  {
    id: 'vis-inversor-55kw',
    sku: 'IND-INV-5500-PRO',
    name: 'Inversor Vetorial 5.5kW Trifásico 380V (Série Pro)',
    category: 'Automação Industrial',
    brandOrStyle: 'Linha Industrial Vetorial',
    colors: ['cinza', 'preto', 'aluminio'],
    material: 'carcaça metálica reforçada',
    specs: ['5.5kW', 'trifásico', '380V', 'mesma furação', 'MODBUS'],
    keywords: ['inversor', 'frequencia', 'vetorial', '5.5kw', '5kw', 'trifasico', '380v', 'industrial'],
    priceBRL: 3090,
    inStockQty: 4,
    warehouseLabel: 'CD Matriz · 4 un. em estoque',
    deliveryEta: 'Pronta entrega · Despacho hoje',
    swatchHex: '#334155',
    accentHex: '#059669',
    visualTag: 'Substituto técnico direto · Em estoque',
    supplierQuote: {
      supplierName: 'Distribuidora SulMotores (Homologado)',
      costBRL: 2390,
      customerPriceBRL: 3090,
      leadTimeDays: 4,
      depositPercent: 0,
    },
    managerRuleLabel: 'Saldo positivo em estoque',
  },
  {
    id: 'vis-inversor-eco',
    sku: 'IND-INV-5000-ECO',
    name: 'Inversor Modular 5kW Trifásico 380V (Linha Compact)',
    category: 'Automação Industrial',
    brandOrStyle: 'Linha Industrial Compact',
    colors: ['cinza', 'preto'],
    material: 'polímero técnico antichama e dissipador alumínio',
    specs: ['5kW', 'trifásico', '380V', 'painel compacto'],
    keywords: ['inversor', 'frequencia', '5kw', 'trifasico', '380v', 'compact', 'motor', 'industrial'],
    priceBRL: 2690,
    inStockQty: 7,
    warehouseLabel: 'CD Matriz · 7 un. em estoque',
    deliveryEta: 'Pronta entrega · Retira ou envio 24h',
    swatchHex: '#64748b',
    accentHex: '#0f172a',
    visualTag: 'Mesma potência 5kW · Em estoque',
    supplierQuote: {
      supplierName: 'Distribuidora SulMotores (Homologado)',
      costBRL: 2050,
      customerPriceBRL: 2690,
      leadTimeDays: 4,
      depositPercent: 0,
    },
    managerRuleLabel: 'Saldo positivo em estoque',
  },
];

export const VISUAL_SEARCH_DEMO_CASES: VisualSearchDemoCase[] = [
  {
    id: 'case-jaqueta-estoque',
    shortTitle: 'Foto de roupa (Em estoque)',
    scenarioTag: 'Match exato · Pronta entrega',
    customerName: 'Camila Duarte',
    customerCaption: 'Oi! Vocês têm essa jaqueta de linho areia no tamanho M pra envio essa semana?',
    previewKind: 'jacket',
    extracted: {
      productName: 'Jaqueta estruturada de linho cor areia com bolsos frontais',
      category: 'Vestuário',
      brandOrStyle: 'Minimalista Atelier',
      dominantColors: ['areia', 'bege'],
      materialOrFinish: 'linho natural estruturado',
      technicalSpecs: ['botões frontais', 'bolsos utilitários', 'corte reto'],
      ocrTextOrCode: '',
      keywords: ['jaqueta', 'linho', 'areia', 'estruturada', 'casaco'],
      confidence: 94,
      imageQuality: 'clear',
      imageQualityNote: 'Imagem nítida com boa iluminação, textura de linho e modelagem bem visíveis.',
    },
  },
  {
    id: 'case-poltrona-similares',
    shortTitle: 'Print de inspiração (Estoque zerado)',
    scenarioTag: 'Similares + Sob encomenda',
    customerName: 'Marina Vasconcelos',
    customerCaption: 'Vi esse print no Instagram, vocês vendem 2 dessa poltrona bouclé off-white base carvalho?',
    previewKind: 'armchair',
    extracted: {
      productName: 'Poltrona escultural em tecido bouclé off-white com base de carvalho',
      category: 'Mobiliário & Decoração',
      brandOrStyle: 'Design Orgânico Contemporâneo',
      dominantColors: ['off-white', 'creme', 'carvalho'],
      materialOrFinish: 'tecido bouclé e madeira carvalho natural',
      technicalSpecs: ['encosto curvo', 'base madeira maciça'],
      ocrTextOrCode: '',
      keywords: ['poltrona', 'boucle', 'off-white', 'carvalho', 'escultural', 'madeira'],
      confidence: 92,
      imageQuality: 'clear',
      imageQualityNote: 'Print limpo de catálogo/rede social com formato curvo e base de madeira identificáveis.',
    },
  },
  {
    id: 'case-inversor-ocr',
    shortTitle: 'Foto de etiqueta técnica (OCR)',
    scenarioTag: 'Leitura de código + Substituto',
    customerName: 'Eng. Rodrigo Martins',
    customerCaption: 'Queimou esse inversor aqui na linha, mandei foto da placa. Vocês têm igual pra hoje?',
    previewKind: 'inverter',
    extracted: {
      productName: 'Inversor de frequência trifásico 5kW 380V',
      category: 'Automação Industrial',
      brandOrStyle: 'Linha Industrial Vetorial',
      dominantColors: ['cinza', 'preto'],
      materialOrFinish: 'carcaça metálica com dissipador alumínio',
      technicalSpecs: ['5kW', 'trifásico', '380V', 'IHM digital'],
      ocrTextOrCode: 'IND-INV-5000',
      keywords: ['inversor', 'frequencia', 'vetorial', '5kw', '380v', 'trifasico'],
      confidence: 97,
      imageQuality: 'clear',
      imageQualityNote: 'Código de etiqueta IND-INV-5000 e especificação 5kW 380V lidos com precisão via OCR.',
    },
  },
  {
    id: 'case-foto-escura',
    shortTitle: 'Foto escura / tremida',
    scenarioTag: 'Antialucinação inteligente',
    customerName: 'Lucas Henrique',
    customerCaption: 'Tem esse modelo aí na loja?',
    previewKind: 'blurry',
    extracted: {
      productName: 'Produto não identificável com segurança',
      category: 'Indefinida',
      brandOrStyle: '',
      dominantColors: ['escuro'],
      materialOrFinish: 'desfocado',
      technicalSpecs: [],
      ocrTextOrCode: '',
      keywords: ['produto'],
      confidence: 31,
      imageQuality: 'blurry',
      imageQualityNote: 'Foto muito escura e fora de foco — impossível confirmar SKU ou acabamento sem risco de erro.',
    },
  },
];

function normalizeToken(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9.\-]+/g, ' ')
    .trim();
}

function tokenizeList(values: string[]): Set<string> {
  const tokens = new Set<string>();
  for (const val of values) {
    const clean = normalizeToken(val);
    if (!clean) continue;
    for (const part of clean.split(/\s+/)) {
      if (part.length >= 2) tokens.add(part);
    }
  }
  return tokens;
}

/**
 * Pure deterministic visual catalog ranker.
 * Combines OCR/SKU exact code hits, category match, keyword overlap,
 * color harmony, material/finish similarity, and technical spec overlap.
 */
export function rankVisualCatalogMatches(
  extracted: ExtractedVisualProduct,
  catalog: VisualCatalogItem[] = VISUAL_SEARCH_CATALOG,
): VisualRankedMatch[] {
  const ocrRaw = normalizeToken(extracted.ocrTextOrCode);
  const ocrParts = ocrRaw ? ocrRaw.split(/\s+/).filter(Boolean) : [];
  const extractedCategory = normalizeToken(extracted.category);
  const extractedTokens = tokenizeList([
    extracted.productName,
    extracted.brandOrStyle,
    extracted.materialOrFinish,
    ...extracted.keywords,
    ...extracted.technicalSpecs,
  ]);
  const extractedColors = tokenizeList(extracted.dominantColors);
  const extractedMaterial = tokenizeList([extracted.materialOrFinish]);
  const extractedSpecs = tokenizeList(extracted.technicalSpecs);

  const ranked: Array<VisualRankedMatch & { rawScore: number }> = [];

  for (const item of catalog) {
    let rawScore = 0;
    const signals: string[] = [];
    const itemSkuClean = normalizeToken(item.sku).replace(/\s+/g, '');

    // 1. Strict OCR / SKU token match (prevents IND-INV-5000 from falsely matching IND-INV-5000-ECO)
    const isExactSku =
      ocrParts.length > 0 &&
      ocrParts.some((part) => part === itemSkuClean);
    if (isExactSku) {
      rawScore += 55;
      signals.push(`Código OCR exato (${item.sku})`);
    }

    // 2. Category match (18 pts)
    const itemCategory = normalizeToken(item.category);
    const categoryMatched =
      extractedCategory.length >= 3 &&
      (itemCategory.includes(extractedCategory) ||
        extractedCategory.includes(itemCategory) ||
        itemCategory
          .split(' ')
          .some((part) => part.length >= 4 && extractedCategory.includes(part)));
    if (categoryMatched) {
      rawScore += 18;
      signals.push(`Categoria ${item.category}`);
    }

    // 3. Keyword & name overlap ratio (up to 38 pts)
    const itemTokens = tokenizeList([
      item.name,
      item.brandOrStyle,
      item.material,
      ...item.keywords,
      ...item.specs,
    ]);
    let keywordHits = 0;
    const hitWords: string[] = [];
    for (const token of extractedTokens) {
      if (itemTokens.has(token)) {
        keywordHits += 1;
        if (hitWords.length < 3) hitWords.push(token);
      }
    }
    if (keywordHits > 0 && extractedTokens.size > 0) {
      const tokenCoverage = keywordHits / extractedTokens.size;
      rawScore += Math.min(38, tokenCoverage * 38);
      signals.push(`Atributos: ${hitWords.join(', ')}`);
    }

    // 4. Dominant color coverage (up to 16 pts)
    const itemColors = tokenizeList(item.colors);
    let colorHits = 0;
    for (const c of extractedColors) {
      if (itemColors.has(c)) colorHits += 1;
    }
    if (colorHits > 0 && extractedColors.size > 0) {
      const colorRatio = colorHits / extractedColors.size;
      rawScore += Math.min(16, colorRatio * 16);
      signals.push('Cor compatível');
    }

    // 5. Material / finish coverage (up to 16 pts)
    const itemMaterialTokens = tokenizeList([item.material]);
    const significantExtractedMat = Array.from(extractedMaterial).filter((m) => m.length >= 4);
    let matHits = 0;
    for (const m of significantExtractedMat) {
      if (itemMaterialTokens.has(m)) matHits += 1;
    }
    if (matHits > 0 && significantExtractedMat.length > 0) {
      const matRatio = matHits / significantExtractedMat.length;
      rawScore += Math.min(16, matRatio * 16);
      signals.push('Material/acabamento igual');
    }

    // 6. Technical specs coverage (up to 12 pts)
    const itemSpecsTokens = tokenizeList(item.specs);
    let specHits = 0;
    for (const sp of extractedSpecs) {
      if (itemSpecsTokens.has(sp)) specHits += 1;
    }
    if (specHits > 0 && extractedSpecs.size > 0) {
      const specRatio = specHits / extractedSpecs.size;
      rawScore += Math.min(12, specRatio * 12);
      signals.push('Especificação técnica compatível');
    }

    const boundedScore = Math.max(0, Math.min(99, Math.round(rawScore)));
    if (boundedScore < 30) continue;

    const matchType: VisualRankedMatch['matchType'] = isExactSku
      ? 'exact_sku'
      : boundedScore >= 82
        ? 'exact_visual'
        : 'visual_similar';

    ranked.push({
      item,
      score: boundedScore,
      matchType,
      matchedSignals: signals.slice(0, 4),
      rawScore,
    });
  }

  ranked.sort((a, b) => {
    const aExact = a.matchType === 'exact_sku' ? 1 : 0;
    const bExact = b.matchType === 'exact_sku' ? 1 : 0;
    if (bExact !== aExact) return bExact - aExact;
    if (Math.abs(b.rawScore - a.rawScore) > 0.25) return b.rawScore - a.rawScore;
    return b.item.inStockQty - a.item.inStockQty;
  });

  return ranked.map(({ rawScore: _rawScore, ...rest }) => rest);
}

/**
 * Orchestrates the complete visual-search commercial decision:
 * - Low quality / ambiguous photo -> polite clarification (never hallucinates!)
 * - High-confidence exact match in stock -> direct purchase / PIX offer
 * - Exact match with 0 stock -> offers ranked visual similars in stock + unlocks
 *   sob encomenda ONLY when supplier quote or manager approval is confirmed
 * - No exact SKU, but visual similars in stock -> recommends visual similars + optional sourcing
 * - Nothing close in catalog -> offers supplier sourcing / manager quote intake
 */
export function buildVisualSearchOutcome(
  extracted: ExtractedVisualProduct,
  approval: SpecialOrderApprovalState,
  catalog: VisualCatalogItem[] = VISUAL_SEARCH_CATALOG,
): VisualSearchOutcome {
  const confidenceScore = Math.max(0, Math.min(100, Math.round(extracted.confidence || 0)));

  if (extracted.imageQuality === 'blurry' || confidenceScore < 45) {
    const clarificationQuestions = [
      'Você consegue enviar uma foto com mais luz ou de frente para o produto?',
      'Se tiver etiqueta, código na caixa ou marca, pode mandar um close dela que eu localizo o SKU exato na hora!',
    ];
    return {
      stage: 'low_quality_photo',
      headline: 'Foto com baixa nitidez — IA pede nova imagem em vez de chutar produto',
      statusLabel: 'Esclarecimento automático',
      confidenceScore,
      exactMatch: null,
      similarMatches: [],
      canOfferInStock: false,
      canOfferSimilars: false,
      canOfferBackorder: false,
      backorderTarget: null,
      approvedBy: 'none',
      whatsappReplyPreview:
        'Recebi sua foto! Como ela ficou um pouco escura/fora de foco, prefiro não chutar o modelo errado para você. Pode me mandar outra foto mais iluminada ou da etiqueta/código do produto? Assim eu já consulto o estoque exato e os similares na hora!',
      clarificationQuestions,
      pipelineSteps: [
        {
          step: '1. Leitura Visual & Qualidade',
          detail: extracted.imageQualityNote || 'Nitidez insuficiente para identificar o SKU com segurança.',
          status: 'blocked',
        },
        {
          step: '2. Trava Antialucinação',
          detail: 'Consulta de estoque pausada para evitar prometer o item errado ao cliente.',
          status: 'done',
        },
        {
          step: '3. Pedido Guiado de Nova Foto',
          detail: 'Mensagem cordial enviada pedindo foto iluminada ou close da etiqueta.',
          status: 'done',
        },
      ],
    };
  }

  const ranked = rankVisualCatalogMatches(extracted, catalog);
  const top = ranked[0] ?? null;
  const isExactTop =
    top !== null && (top.matchType === 'exact_sku' || top.matchType === 'exact_visual');

  const supplierApproved = approval.supplierQuoteStatus === 'approved';
  const managerApproved = approval.managerApprovalStatus === 'approved';
  const approvedBy: VisualSearchOutcome['approvedBy'] =
    supplierApproved && managerApproved
      ? 'both'
      : supplierApproved
        ? 'supplier'
        : managerApproved
          ? 'manager'
          : 'none';

  // Case 1: Exact match & in stock!
  if (isExactTop && top.item.inStockQty > 0) {
    const similars = ranked
      .slice(1)
      .filter((m) => m.item.inStockQty > 0)
      .slice(0, 2);

    return {
      stage: 'exact_in_stock',
      headline: `Produto identificado e disponível no estoque (${top.item.inStockQty} un.)`,
      statusLabel: 'Pronta entrega confirmada',
      confidenceScore: Math.max(confidenceScore, top.score),
      exactMatch: top,
      similarMatches: similars,
      canOfferInStock: true,
      canOfferSimilars: similars.length > 0,
      canOfferBackorder: false,
      backorderTarget: null,
      approvedBy: 'none',
      whatsappReplyPreview: `Achei exatamente o produto da sua foto! Temos o ${top.item.name} (SKU ${top.item.sku}) com ${top.item.inStockQty} unidades em estoque por R$ ${top.item.priceBRL.toLocaleString('pt-BR')} (${top.item.deliveryEta}). Quer que eu já reserve o seu e mande o PIX com 5% OFF?`,
      clarificationQuestions: [],
      pipelineSteps: [
        {
          step: '1. Visão IA + OCR',
          detail: `Identificado: ${extracted.productName} (${confidenceScore}% confiança).`,
          status: 'done',
        },
        {
          step: '2. Estoque Externo em Tempo Real',
          detail: `${top.item.sku} encontrado com ${top.item.inStockQty} un. (${top.item.warehouseLabel}).`,
          status: 'done',
        },
        {
          step: '3. Oferta & Reserva Imediata',
          detail: 'Link de checkout / PIX enviado automaticamente no WhatsApp.',
          status: 'done',
        },
      ],
    };
  }

  // Case 2: Exact match found in catalog/server, but stock = 0 -> Similars + Sob Encomenda Gate!
  if (isExactTop && top.item.inStockQty === 0) {
    const inStockSimilars = ranked
      .slice(1)
      .filter((m) => m.item.inStockQty > 0)
      .slice(0, 3);

    const canOfferBackorder = approvedBy !== 'none';
    const bothRejected =
      approval.supplierQuoteStatus === 'rejected' &&
      approval.managerApprovalStatus === 'rejected';

    const similarSummary = inStockSimilars
      .slice(0, 2)
      .map(
        (m) =>
          `${m.item.name} (${m.score}% similar · R$ ${m.item.priceBRL.toLocaleString('pt-BR')} · ${m.item.inStockQty} un.)`,
      )
      .join(' ou ');

    const approvalSourceLabel =
      approvedBy === 'both'
        ? 'orçamento do fornecedor + aval do gerente'
        : approvedBy === 'supplier'
          ? `orçamento aprovado com ${top.item.supplierQuote.supplierName}`
          : 'aval direto da gerência';

    const whatsappReplyPreview = canOfferBackorder
      ? `Identifiquei pela sua foto o ${top.item.name} (${top.item.sku}). O estoque local zerou, mas acabei de confirmar a liberação sob encomenda (${approvalSourceLabel}): sai por R$ ${top.item.supplierQuote.customerPriceBRL.toLocaleString('pt-BR')} com prazo de ${top.item.supplierQuote.leadTimeDays} dias úteis${top.item.supplierQuote.depositPercent > 0 ? ` e sinal de ${top.item.supplierQuote.depositPercent}%` : ''}. Se preferir envio hoje, também tenho em estoque: ${similarSummary}. Qual você prefere?`
      : bothRejected
        ? `Identifiquei pela sua foto o ${top.item.name} (${top.item.sku}), porém ele zerou e no momento não temos liberação de encomenda com a fábrica. Para você não perder tempo, tenho estes similares prontos para envio imediato: ${similarSummary}. Quer que eu reserve um deles?`
        : `Identifiquei exatamente pela sua foto o ${top.item.name} (${top.item.sku})! Ele acabou de zerar no nosso estoque, mas já separei opções muito parecidas prontas para envio hoje: ${similarSummary}. Se fizer questão do modelo exato sob encomenda, já acionei o fornecedor e o gerente para liberar o orçamento e o prazo!`;

    return {
      stage: 'exact_out_of_stock_similars',
      headline: canOfferBackorder
        ? 'Item da foto zerado — similares prontos + sob encomenda liberado'
        : 'Item da foto zerado no estoque — oferecendo similares visuais imediatamente',
      statusLabel: canOfferBackorder
        ? 'Sob encomenda liberado'
        : bothRejected
          ? 'Foco em similares em estoque'
          : 'Similares ativos · Aguardando orçamento/aval',
      confidenceScore: Math.max(confidenceScore, top.score),
      exactMatch: top,
      similarMatches: inStockSimilars,
      canOfferInStock: false,
      canOfferSimilars: inStockSimilars.length > 0,
      canOfferBackorder,
      backorderTarget: top.item,
      approvedBy,
      whatsappReplyPreview,
      clarificationQuestions: [],
      pipelineSteps: [
        {
          step: '1. Visão IA + OCR',
          detail: `${top.item.sku} identificado (${top.matchedSignals.slice(0, 2).join(' · ')}).`,
          status: 'done',
        },
        {
          step: '2. Estoque Externo & Similares Visuais',
          detail: `Saldo 0 no SKU exato · ${inStockSimilars.length} similares em pronta entrega ranqueados.`,
          status: 'done',
        },
        {
          step: '3. Alçada Sob Encomenda (Fornecedor / Gerente)',
          detail: canOfferBackorder
            ? `Liberado via ${approvalSourceLabel} (${top.item.supplierQuote.leadTimeDays} dias úteis).`
            : bothRejected
              ? 'Encomenda recusada — IA bloqueou promessa e manteve oferta nos similares.'
              : 'Travado até aprovação do orçamento do fornecedor ou aval do gerente.',
          status: canOfferBackorder ? 'done' : bothRejected ? 'blocked' : 'waiting',
        },
      ],
    };
  }

  // Case 3: No exact SKU, but visual similars exist in stock
  const inStockSimilars = ranked.filter((m) => m.item.inStockQty > 0).slice(0, 3);
  if (inStockSimilars.length > 0) {
    const first = inStockSimilars[0];
    const second = inStockSimilars[1];
    const altText = second
      ? `${first.item.name} (R$ ${first.item.priceBRL.toLocaleString('pt-BR')}) e ${second.item.name} (R$ ${second.item.priceBRL.toLocaleString('pt-BR')})`
      : `${first.item.name} (R$ ${first.item.priceBRL.toLocaleString('pt-BR')})`;

    return {
      stage: 'visual_similars_only',
      headline: `Não temos o modelo exato da foto, mas encontramos ${inStockSimilars.length} similares em estoque`,
      statusLabel: 'Similares visuais encontrados',
      confidenceScore,
      exactMatch: null,
      similarMatches: inStockSimilars,
      canOfferInStock: false,
      canOfferSimilars: true,
      canOfferBackorder: approvedBy !== 'none',
      backorderTarget: first.item,
      approvedBy,
      whatsappReplyPreview: `Analisei sua foto de ${extracted.productName}! Não trabalhamos com essa referência exata, mas temos opções muito próximas no nosso estoque prontas para envio hoje: ${altText}. Quer ver medidas/fotos reais de alguma delas ou prefere que eu consulte encomenda com nossos fornecedores?`,
      clarificationQuestions: [
        'Qual cor ou variação você prefere priorizar?',
        'Precisa de envio imediato ou aceita prazo sob encomenda se conseguirmos orçamento?',
      ],
      pipelineSteps: [
        {
          step: '1. Visão IA Multimodal',
          detail: `Extraído: ${extracted.productName} (${extracted.category}).`,
          status: 'done',
        },
        {
          step: '2. Busca por Similaridade Visual',
          detail: `${inStockSimilars.length} itens similares disponíveis no estoque encontrados.`,
          status: 'done',
        },
        {
          step: '3. Conversão Consultiva ou Cotação',
          detail: 'IA oferece pronta entrega primeiro e pode abrir cotação especial se o cliente pedir.',
          status: 'done',
        },
      ],
    };
  }

  // Case 4: Product outside current catalog -> offer supplier sourcing / manager intake
  const canOfferBackorder = approvedBy !== 'none';
  return {
    stage: 'no_match_sourcing',
    headline: 'Item fora do catálogo atual — IA captura especificações para cotação sob encomenda',
    statusLabel: canOfferBackorder ? 'Cotação especial liberada' : 'Encaminhado para cotação',
    confidenceScore,
    exactMatch: null,
    similarMatches: [],
    canOfferInStock: false,
    canOfferSimilars: false,
    canOfferBackorder,
    backorderTarget: null,
    approvedBy,
    whatsappReplyPreview: canOfferBackorder
      ? `Analisei sua foto de ${extracted.productName} (${extracted.category}). Nosso comprador/gerente acabou de autorizar a busca sob encomenda desse item! Pode me confirmar a quantidade e o CEP para eu fechar seu orçamento personalizado?`
      : `Analisei sua foto de ${extracted.productName} (${extracted.category}). No momento não temos esse item nem similar direto no estoque de pronta entrega, mas já registrei a foto e as especificações para cotar com nossos fornecedores e pedir o aval do gerente. Qual quantidade você precisa?`,
    clarificationQuestions: [
      'Qual quantidade você precisa desse produto?',
      'Tem código de referência ou preferência de marca para agilizar a cotação com fornecedores?',
    ],
    pipelineSteps: [
      {
        step: '1. Visão IA Multimodal',
        detail: `Produto identificado: ${extracted.productName} (${extracted.category}).`,
        status: 'done',
      },
      {
        step: '2. Varredura no Estoque & Similares',
        detail: 'Nenhum SKU equivalente localizado no estoque local.',
        status: 'done',
      },
      {
        step: '3. Cotação com Fornecedor / Gerente',
        detail: canOfferBackorder
          ? 'Aval registrado para montar orçamento sob encomenda.'
          : 'Solicitação encaminhada ao comprador/gerente sem prometer prazo antes da aprovação.',
        status: canOfferBackorder ? 'done' : 'waiting',
      },
    ],
  };
}

const ALLOWED_VISUAL_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_VISUAL_BASE64_LENGTH = 8_500_000; // ~6.3MB decoded image cap

export function validateVisualSearchPayload(body: unknown):
  | {
      valid: true;
      data: {
        imageBase64: string;
        mimeType: string;
        customerNote: string;
      };
    }
  | { valid: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Envie os dados da foto em formato JSON.' };
  }
  const raw = body as Record<string, unknown>;
  const rawMime = String(raw.mimeType || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (!ALLOWED_VISUAL_MIME_TYPES.has(rawMime)) {
    return {
      valid: false,
      error: 'Formato de imagem não suportado. Envie uma foto JPG, PNG ou WebP.',
    };
  }

  let base64 = String(raw.imageBase64 || '').trim();
  const dataUrlPrefix = /^data:image\/[a-z0-9.+-]+;base64,/i;
  if (dataUrlPrefix.test(base64)) {
    base64 = base64.replace(dataUrlPrefix, '');
  }
  base64 = base64.replace(/\s+/g, '');

  if (base64.length < 64) {
    return { valid: false, error: 'A imagem enviada está vazia ou corrompida.' };
  }
  if (base64.length > MAX_VISUAL_BASE64_LENGTH) {
    return {
      valid: false,
      error: 'A imagem excede o limite de 6 MB. Reduza o tamanho ou envie outra foto.',
    };
  }
  if (!/^[A-Za-z0-9+/=]+$/.test(base64)) {
    return { valid: false, error: 'Conteúdo base64 inválido para a imagem.' };
  }

  const customerNote = String(raw.customerNote || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);

  return {
    valid: true,
    data: {
      imageBase64: base64,
      mimeType: rawMime,
      customerNote,
    },
  };
}
