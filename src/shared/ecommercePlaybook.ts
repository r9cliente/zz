import type { ProfessionKey } from './professionPlaybooks.js';

export type PublicVerticalPath =
  | '/'
  | '/advogados'
  | '/dentistas'
  | '/medicos'
  | '/contadores'
  | '/imobiliarias'
  | '/estetica'
  | '/ecommerce';

export interface RegulatedVerticalLinkItem {
  key: ProfessionKey;
  path: Exclude<PublicVerticalPath, '/' | '/ecommerce'>;
  shortLabel: string;
  councilTag: string;
  tagline: string;
}

export const REGULATED_VERTICAL_DIRECTORY: RegulatedVerticalLinkItem[] = [
  {
    key: 'advogados',
    path: '/advogados',
    shortLabel: 'Advogados',
    councilTag: 'OAB · Prov. 205/2021',
    tagline: 'Triagem jurídica ética, leitura de CNIS/CTPS e agenda sem mercantilização.',
  },
  {
    key: 'dentistas',
    path: '/dentistas',
    shortLabel: 'Dentistas',
    councilTag: 'CRO · Odontologia',
    tagline: 'Avaliação presencial valorizada, radiografias e confirmação anti-falta.',
  },
  {
    key: 'medicos',
    path: '/medicos',
    shortLabel: 'Médicos',
    councilTag: 'CFM · Res. 2.336/2023',
    tagline: 'Triagem sigilosa de especialidades, convênios, reembolso e guias.',
  },
  {
    key: 'contadores',
    path: '/contadores',
    shortLabel: 'Contadores',
    councilTag: 'CFC / CRC · CEPC',
    tagline: 'Abertura de CNPJ, coleta automática de notas/extratos e roteamento Fiscal/DP.',
  },
  {
    key: 'imobiliarias',
    path: '/imobiliarias',
    shortLabel: 'Imobiliárias',
    councilTag: 'CRECI / COFECI',
    tagline: 'Resposta em segundos a portais, qualificação FGTS e visitas sem bolo.',
  },
  {
    key: 'estetica',
    path: '/estetica',
    shortLabel: 'Estética',
    councilTag: 'ANVISA · CFBM / CFF',
    tagline: 'Avaliação facial/corporal personalizada, pré-anamnese e retorno de manutenção.',
  },
];

export interface EcommerceScenarioMessage {
  sender: 'cliente' | 'ia';
  text: string;
  time: string;
  card?: {
    title: string;
    subtitle: string;
    priceBRL?: string;
    badge?: string;
  };
}

export interface EcommerceScenario {
  id: 'carrinho' | 'rastreio' | 'consultivo' | 'recompra';
  tabLabel: string;
  headline: string;
  customerName: string;
  channelTag: string;
  impactBadge: string;
  messages: EcommerceScenarioMessage[];
  automationSummary: string;
}

export interface EcommerceStorefrontDemoProduct {
  id: string;
  sku: string;
  category: string;
  name: string;
  variant: string;
  priceBRL: number;
  stockCount: number;
  tag: string;
  aiPitch: string;
}

export interface EcommerceIntegrationItem {
  name: string;
  category: string;
  triggers: string;
}

export interface EcommerceRecoveryInput {
  monthlyOrders: number;
  avgOrderValue: number;
  cartAbandonmentPercent: number;
  aiRecoveryRatePercent: number;
}

export interface EcommerceRecoveryResult {
  estimatedAbandonedCartsPerMonth: number;
  recoveredOrdersPerMonth: number;
  monthlyRevenueRecovered: number;
  annualRevenueRecovered: number;
  sacHoursSavedPerWeek: number;
  roiMultiple: number;
}

export const ECOMMERCE_SCENARIOS: EcommerceScenario[] = [
  {
    id: 'carrinho',
    tabLabel: 'Carrinho Abandonado + PIX',
    headline: 'Recupera checkouts abandonados e PIX expirados em minutos',
    customerName: 'Camila Duarte',
    channelTag: 'Webhook Shopify · Checkout #8492',
    impactBadge: '+26% de recuperação média',
    messages: [
      {
        sender: 'ia',
        text: 'Oi Camila! Notei que você deixou a Jaqueta Minimalist Linho (Tam. M) no carrinho da Loja Atelier agora há pouco. Ficou alguma dúvida sobre o caimento ou prazo de entrega para o seu CEP?',
        time: '19:24',
        card: {
          title: 'Jaqueta Minimalist Linho — Areia (M)',
          subtitle: 'Frete expresso 2 dias úteis · 1ª troca grátis',
          priceBRL: 'R$ 389,00',
          badge: '5% OFF no PIX agora',
        },
      },
      {
        sender: 'cliente',
        text: 'Oi! Fiquei na dúvida se o M fica muito justo, visto 40 normalmente.',
        time: '19:26',
      },
      {
        sender: 'ia',
        text: 'Para quem veste 40, o M tem caimento perfeito e estruturado sem apertar nos ombros! E se precisar ajustar, a primeira troca é por nossa conta. Quer que eu já gere o PIX com 5% de desconto (R$ 369,55) para despacharmos amanhã cedo?',
        time: '19:26',
      },
      {
        sender: 'cliente',
        text: 'Quero sim! Manda o código PIX aqui.',
        time: '19:27',
      },
      {
        sender: 'ia',
        text: 'Prontinho! Assim que você pagar, eu já confirmo o pedido automaticamente e envio seu código de rastreio assim que sair do estoque.',
        time: '19:27',
        card: {
          title: 'PIX Copia e Cola · Pedido #8492',
          subtitle: 'Baixa automática via Pagar.me / Mercado Pago',
          priceBRL: 'R$ 369,55',
          badge: 'Aprovação instantânea',
        },
      },
    ],
    automationSummary: 'Pedido #8492 recuperado em 3 minutos · PIX confirmado automaticamente no ERP.',
  },
  {
    id: 'rastreio',
    tabLabel: 'Rastreio & SAC Zero Fila',
    headline: 'Elimina até 82% dos chamados manuais de "cadê meu pedido?"',
    customerName: 'Rafael Nogueira',
    channelTag: 'Nuvemshop + Melhor Envio',
    impactBadge: 'Resposta em 3 segundos',
    messages: [
      {
        sender: 'cliente',
        text: 'Boa tarde, comprei ontem e queria saber se meu pedido já foi postado. CPF termina em 482.',
        time: '14:02',
      },
      {
        sender: 'ia',
        text: 'Boa tarde, Rafael! Localizei seu pedido #4718 (Tênis Runner Carbon 41). Ele já foi faturado, embalado e coletado pela Jadlog hoje às 11h15!',
        time: '14:02',
        card: {
          title: 'Pedido #4718 · Em trânsito',
          subtitle: 'Previsão de entrega: Quinta-feira (18/12) · Rastreio BR9842103',
          badge: 'Nota Fiscal emitida',
        },
      },
      {
        sender: 'cliente',
        text: 'Show demais! Consigo avisar se alguém receber na portaria?',
        time: '14:04',
      },
      {
        sender: 'ia',
        text: 'Pode deixar comigo! Vou te mandar uma mensagem automática no WhatsApp no momento exato em que o entregador sair para entrega na sua rua.',
        time: '14:04',
      },
    ],
    automationSummary: 'Consulta feita via API em tempo real · Alerta proativo de "Saiu para entrega" ativado.',
  },
  {
    id: 'consultivo',
    tabLabel: 'Vendedor Consultivo + Foto',
    headline: 'Interpreta fotos, recomenda tamanho e fecha a venda no chat',
    customerName: 'Bianca Salles',
    channelTag: 'Catálogo WhatsApp Business + IA Visão',
    impactBadge: 'Ticket médio +19% com cross-sell',
    messages: [
      {
        sender: 'cliente',
        text: 'Vocês têm uma bolsa de couro parecida com essa da foto que combine com bota caramelo?',
        time: '16:15',
        card: {
          title: 'Foto enviada pela cliente',
          subtitle: 'Referência visual analisada pela IA Multimodal',
        },
      },
      {
        sender: 'ia',
        text: 'Amei a referência, Bianca! Temos duas opções em couro legítimo no tom caramelo/conhaque prontas para envio hoje — a Bolsa Crossbody Siena é a mais próxima desse formato estruturado:',
        time: '16:15',
        card: {
          title: 'Bolsa Crossbody Siena — Couro Conhaque',
          subtitle: 'Alça ajustável · 4 unidades em estoque',
          priceBRL: 'R$ 329,00',
          badge: 'Combo com Carteira Slim: +R$ 89',
        },
      },
      {
        sender: 'cliente',
        text: 'Nossa, é exatamente o que eu procurava! Quero o combo com a carteira!',
        time: '16:18',
      },
      {
        sender: 'ia',
        text: 'Excelente escolha! Já montei seu carrinho com a Bolsa Siena + Carteira Slim e frete grátis aplicado. Prefere finalizar por link de cartão (até 6× sem juros) ou PIX com 5% OFF?',
        time: '16:18',
      },
    ],
    automationSummary: 'Venda consultiva com cross-sell (+R$ 89) convertida sem intervenção humana.',
  },
  {
    id: 'recompra',
    tabLabel: 'Recompra & Troca Fácil',
    headline: 'Aumenta o LTV e resolve trocas com etiqueta reversa automática',
    customerName: 'Gustavo Oliveira',
    channelTag: 'CRM LTV · Ciclo 30 dias',
    impactBadge: '+34% em taxa de recompra',
    messages: [
      {
        sender: 'ia',
        text: 'Oi Gustavo! Já faz 28 dias que seu Kit Café Especial Torra Média chegou. O estoque aí já está acabando? Separei a safra nova dessa semana com frete grátis para recompra direta aqui pelo WhatsApp.',
        time: '10:30',
        card: {
          title: 'Reposição Rápida · Kit 2× 500g Safra Nova',
          subtitle: 'Mesmo endereço salvo · Envio expresso hoje',
          priceBRL: 'R$ 118,00',
          badge: 'Cupom VIP: VOLTEI10',
        },
      },
      {
        sender: 'cliente',
        text: 'Salvou meu fim de semana! Pode repetir o mesmo pedido e adicionar 1 pacote descafeinado.',
        time: '10:34',
      },
      {
        sender: 'ia',
        text: 'Feito! Pedido #5104 montado com 2× Torra Média + 1× Descafeinado (frete grátis + 10% OFF). Só confirmar no PIX abaixo que já entra na expedição das 14h!',
        time: '10:34',
      },
    ],
    automationSummary: 'Recompra recorrente com upsell de 1 item e CAC zero registrada no painel.',
  },
];

export const ECOMMERCE_STOREFRONT_DEMO_ITEMS: EcommerceStorefrontDemoProduct[] = [
  {
    id: 'sku-jaqueta',
    sku: 'ATL-JQT-042',
    category: 'Vestuário · Linha Essential',
    name: 'Jaqueta Estruturada Linho Areia',
    variant: 'Tam. M · 6 em estoque',
    priceBRL: 389,
    stockCount: 6,
    tag: 'Mais recuperado no PIX',
    aiPitch: 'Caimento estruturado para quem veste 38–40, primeira troca grátis em 30 dias.',
  },
  {
    id: 'sku-bolsa',
    sku: 'ATL-BLS-119',
    category: 'Couro · Edição Curada',
    name: 'Bolsa Crossbody Siena Conhaque',
    variant: 'Couro legítimo · 4 em estoque',
    priceBRL: 329,
    stockCount: 4,
    tag: 'Campeã de Cross-sell',
    aiPitch: 'Combina com a Carteira Slim (+R$ 89 no combo) e sai hoje com frete grátis.',
  },
  {
    id: 'sku-kit-cafe',
    sku: 'ATL-KIT-208',
    category: 'Assinatura & Recompra',
    name: 'Kit Essencial Casa + Organizador',
    variant: 'Edição limitada · 12 em estoque',
    priceBRL: 219,
    stockCount: 12,
    tag: 'Recompra automática 30d',
    aiPitch: 'Gera ciclo automático de reposição no WhatsApp sem gastar com anúncios.',
  },
];

export const ECOMMERCE_INTEGRATIONS: EcommerceIntegrationItem[] = [
  {
    name: 'Shopify',
    category: 'Plataforma D2C',
    triggers: 'Checkout abandonado, pedido criado, rastreio e catálogo sincronizado',
  },
  {
    name: 'Nuvemshop',
    category: 'E-commerce BR',
    triggers: 'Carrinho abandonado, PIX pendente, estoque em tempo real e pós-venda',
  },
  {
    name: 'WooCommerce',
    category: 'WordPress Store',
    triggers: 'Webhook nativo de abandono, status de pagamento e cupom dinâmico',
  },
  {
    name: 'VTEX & Tray',
    category: 'Enterprise & Omnichannel',
    triggers: 'Consulta de SKU, frete por CEP, faturamento e logística reversa',
  },
  {
    name: 'Bling & Tiny ERP',
    category: 'Gestão & NF-e',
    triggers: 'Envio automático de NF-e PDF, baixa de pedido e saldo real de estoque',
  },
  {
    name: 'Mercado Pago & Pagar.me',
    category: 'Checkout & PIX',
    triggers: 'Geração de PIX Copia e Cola na conversa e recuperação de boleto vencido',
  },
  {
    name: 'Melhor Envio & Correios',
    category: 'Frete & Rastreio',
    triggers: 'Cotação de prazo no chat e alertas automáticos a cada movimentação',
  },
  {
    name: 'Meta Ads · Click-to-WhatsApp',
    category: 'Aquisição Paga',
    triggers: 'Atendimento em <5s para cliques de anúncios sem perder ROI de mídia',
  },
];

export const ECOMMERCE_METRICS = [
  { value: '+28%', label: 'Carrinhos abandonados recuperados' },
  { value: '-82%', label: 'Tickets repetitivos de rastreio e SAC' },
  { value: '< 5s', label: 'Resposta a cliques de Meta/Google Ads' },
  { value: '+34%', label: 'Recompra ativa no ciclo de 30–60 dias' },
];

export const ECOMMERCE_FAQS = [
  {
    question: 'Como funciona a recuperação de carrinho abandonado e PIX expirado?',
    answer:
      'Conectamos via webhook nativo na Shopify, Nuvemshop, WooCommerce, Tray ou VTEX. Assim que um cliente abandona o checkout ou deixa um PIX sem pagar por 15 minutos, a IA inicia uma conversa natural no WhatsApp tirando dúvidas de frete/tamanho e oferecendo o link ou código PIX para concluir na hora.',
  },
  {
    question: 'A IA consulta estoque real e rastreio de pedidos sem errar?',
    answer:
      'Sim. Ela consulta seu catálogo e o status real do pedido (ERP/transportadora) via webhook e integrações antes de responder, informando variações disponíveis, prazo por CEP e rastreio atualizado em segundos.',
  },
  {
    question: 'Posso usar meu número atual de WhatsApp Business ou API Oficial da Meta?',
    answer:
      'Os dois! Você pode começar em 1 minuto via QR Code ou conectar diretamente na API Oficial do WhatsApp Business (Cloud API) para escalar campanhas de recompra, Black Friday e alto volume com máxima estabilidade.',
  },
  {
    question: 'Se um cliente pedir troca ou tiver um problema complexo, minha equipe pode assumir?',
    answer:
      'Com 1 clique no painel você alterna do Modo IA para o Modo Manual, ou define regras para transferir automaticamente casos de avaria/chargeback diretamente para um atendente humano com todo o histórico resumido.',
  },
];

/**
 * Deterministic calculator for E-commerce cart recovery, extra monthly GMV,
 * SAC hours freed, and ROI multiple against the Pro plan (R$ 497/month).
 */
export function computeEcommerceRecoveryImpact(
  input: EcommerceRecoveryInput,
): EcommerceRecoveryResult {
  const monthlyOrders = Math.max(20, Math.min(50000, Math.round(input.monthlyOrders || 0)));
  const avgOrderValue = Math.max(30, Math.min(25000, Math.round(input.avgOrderValue || 0)));
  const cartAbandonmentPercent = Math.max(
    25,
    Math.min(90, Math.round(input.cartAbandonmentPercent || 0)),
  );
  const aiRecoveryRatePercent = Math.max(
    5,
    Math.min(45, Math.round(input.aiRecoveryRatePercent || 0)),
  );

  // Completed orders represent (1 - abandonmentRate) of initiated checkouts
  const completionRatio = Math.max(0.1, 1 - cartAbandonmentPercent / 100);
  const totalCheckoutsInitiated = monthlyOrders / completionRatio;
  const estimatedAbandonedCartsPerMonth = Math.max(
    1,
    Math.round(totalCheckoutsInitiated - monthlyOrders),
  );

  const recoveredOrdersPerMonth = Math.max(
    1,
    Math.round(estimatedAbandonedCartsPerMonth * (aiRecoveryRatePercent / 100)),
  );
  const monthlyRevenueRecovered = recoveredOrdersPerMonth * avgOrderValue;
  const annualRevenueRecovered = monthlyRevenueRecovered * 12;

  // Conservative SAC automation: ~35% of monthly orders generate a WhatsApp inquiry (~6 min each)
  const monthlySacInquiries = monthlyOrders * 0.35;
  const sacHoursSavedPerWeek = Number((((monthlySacInquiries * 0.8 * 6) / 60) / 4.3).toFixed(1));

  // Pro plan benchmark: R$ 497/mês
  const roiMultiple = Math.max(1, Math.round(monthlyRevenueRecovered / 497));

  return {
    estimatedAbandonedCartsPerMonth,
    recoveredOrdersPerMonth,
    monthlyRevenueRecovered,
    annualRevenueRecovered,
    sacHoursSavedPerWeek,
    roiMultiple,
  };
}

export function resolvePublicVerticalPath(pathname: string): PublicVerticalPath | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const valid: PublicVerticalPath[] = [
    '/',
    '/advogados',
    '/dentistas',
    '/medicos',
    '/contadores',
    '/imobiliarias',
    '/estetica',
    '/ecommerce',
  ];
  return (valid.find((p) => p === clean) ?? null);
}
