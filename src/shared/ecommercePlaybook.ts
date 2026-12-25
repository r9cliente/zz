import type { ProfessionKey } from './professionPlaybooks.js';

export type PublicVerticalPath =
  | '/'
  | '/advogados'
  | '/dentistas'
  | '/medicos'
  | '/contadores'
  | '/imobiliarias'
  | '/estetica'
  | '/consorcio'
  | '/nail-design'
  | '/barbeiro'
  | '/lash'
  | '/ecommerce'
  | '/para-delivery';

export interface RegulatedVerticalLinkItem {
  key: ProfessionKey;
  path: Exclude<PublicVerticalPath, '/' | '/ecommerce' | '/para-delivery'>;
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
  {
    key: 'consorcio',
    path: '/consorcio',
    shortLabel: 'Consórcio',
    councilTag: 'BACEN · Lei 11.795/08',
    tagline: 'Simulação de cartas, qualificação de lance/FGTS e reuniões prontas no CRM.',
  },
  {
    key: 'nail_design',
    path: '/nail-design',
    shortLabel: 'Nail Design',
    councilTag: 'ANVISA · Biossegurança',
    tagline: 'Agenda cheia sem largar a mesa, sinal PIX e manutenção de 21 dias.',
  },
  {
    key: 'barbeiro',
    path: '/barbeiro',
    shortLabel: 'Barbeiro',
    councilTag: 'Vigilância · Higiene',
    tagline: 'Agendamento por barbeiro, combos corte+barba, clube mensal e retorno 15d.',
  },
  {
    key: 'lash',
    path: '/lash',
    shortLabel: 'Lash Design',
    councilTag: 'ANVISA · Pré-Anamnese',
    tagline: 'Escolha de técnicas, pré-anamnese de alergia e retoque garantido 15–21d.',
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
  {
    question: 'Consigo conectar o estoque de outra plataforma ou do servidor próprio da minha empresa?',
    answer:
      'Sim. Com os add-ons de Estoque Externo, Similares e Sob Encomenda, a IA consulta em tempo real sua API, ERP ou banco de dados próprio: primeiro oferece o que está em estoque, sugere similares se o item zerar e só libera venda sob encomenda após aprovação do orçamento de fornecedor ou aval do gerente.',
  },
  {
    question: 'E quando o cliente manda apenas uma foto ou print perguntando se temos o produto?',
    answer:
      'Com o add-on de Busca Visual por Foto com IA, o agente analisa a imagem recebida no WhatsApp (lendo formato, cor, material e até código/etiqueta por OCR), consulta seu estoque externo e responde em segundos: confirma pronta entrega se tiver igual, sugere similares visuais se zerou, ou dispara cotação com fornecedor/aval do gerente para sob encomenda.',
  },
];

export type EcommerceAddonId =
  | 'external-stock-connector'
  | 'visual-photo-search'
  | 'smart-similars-engine'
  | 'supplier-backorder-quote'
  | 'manager-approval-gate'
  | 'multi-warehouse-sync';

export interface EcommerceAddonItem {
  id: EcommerceAddonId;
  category: string;
  name: string;
  tagline: string;
  description: string;
  monthlyPriceBRL: number;
  capabilities: string[];
  recommendedFor: string;
}

export interface ExternalStockConnectorOption {
  id: 'custom-server' | 'erp-sync' | 'external-storefront';
  label: string;
  subtitle: string;
  protocol: string;
  sampleEndpoint: string;
  authMethod: string;
  syncCadence: string;
  supportedSystems: string[];
  flowHighlight: string;
}

export interface SimilarProductOption {
  sku: string;
  name: string;
  matchReason: string;
  inStockQty: number;
  priceBRL: number;
  deliveryEta: string;
}

export interface StockFallbackDemoItem {
  id: string;
  sku: string;
  name: string;
  customerRequest: string;
  category: string;
  inStockQty: number;
  warehouseLabel: string;
  priceBRL: number;
  deliveryEta: string;
  similars: SimilarProductOption[];
  supplierQuote: {
    supplierName: string;
    costBRL: number;
    customerPriceBRL: number;
    leadTimeDays: number;
    depositPercent: number;
  };
  managerRuleLabel: string;
}

export type ApprovalDecisionStatus = 'pending' | 'approved' | 'rejected';

export interface SpecialOrderApprovalState {
  supplierQuoteStatus: ApprovalDecisionStatus;
  managerApprovalStatus: ApprovalDecisionStatus;
}

export interface SpecialOrderDecision {
  stage: 'in_stock' | 'similars_and_pending_quote' | 'backorder_approved' | 'backorder_blocked';
  canOfferInStock: boolean;
  canOfferSimilars: boolean;
  canOfferBackorder: boolean;
  approvedBy: 'none' | 'supplier' | 'manager' | 'both';
  headline: string;
  aiReplyPreview: string;
  auditSummary: string;
}

export const ECOMMERCE_ADDONS: EcommerceAddonItem[] = [
  {
    id: 'external-stock-connector',
    category: 'Infraestrutura & Estoque',
    name: 'Conector de Estoque Externo & Servidor Próprio',
    tagline: 'Consulta saldo real no seu ERP, servidor interno ou outra plataforma',
    description:
      'Integra o agente de WhatsApp diretamente à API REST/GraphQL, webhook ou ponte segura do servidor da sua empresa (ERP próprio, TOTVS, SAP, Sankhya, Bling, Tiny ou site em outra plataforma) para responder somente com estoque verdadeiro.',
    monthlyPriceBRL: 149,
    capabilities: [
      'Consulta em tempo real por SKU, variação, cor, voltagem ou lote',
      'Compatível com servidor próprio da empresa (API/VPN) e sites externos',
      'Bloqueia promessa de pronta entrega quando o saldo zera no ERP',
    ],
    recommendedFor: 'Empresas com ERP estruturado, banco próprio ou site legado',
  },
  {
    id: 'visual-photo-search',
    category: 'Visão IA & Catálogo',
    name: 'Busca Visual por Foto com IA + OCR de Etiqueta',
    tagline: 'Identifica o produto pela foto enviada pelo cliente no WhatsApp',
    description:
      'Quando o visitante manda foto do celular, print do Instagram ou etiqueta de peça perguntando "vocês têm esse?", a IA extrai categoria, cor, acabamento e código OCR, cruza com seu estoque real e responde com o item exato, similares visuais ou pedido sob encomenda.',
    monthlyPriceBRL: 139,
    capabilities: [
      'Lê fotos de produto, prints de referência e códigos/placas via OCR',
      'Ranqueia item exato em estoque ou similares visuais em segundos',
      'Trava antialucinação: pede foto mais clara se a imagem vier escura/tremida',
    ],
    recommendedFor: 'Moda, calçados, móveis, decoração, autopeças e materiais técnicos',
  },
  {
    id: 'smart-similars-engine',
    category: 'Conversão & Catálogo',
    name: 'Motor de Similares & Substituição Inteligente',
    tagline: 'Não perde a venda quando o item pedido está indisponível',
    description:
      'Ao detectar saldo zero no SKU solicitado, a IA cruza atributos técnicos, categoria, compatibilidade e faixa de preço no seu estoque disponível e oferece alternativas prontas para envio imediato.',
    monthlyPriceBRL: 97,
    capabilities: [
      'Sugere até 3 similares em estoque com comparativo claro no WhatsApp',
      'Prioriza itens de pronta entrega com melhor margem e prazo curto',
      'Converte indecisos sem exigir pesquisa manual do vendedor',
    ],
    recommendedFor: 'Autopeças, materiais elétricos, moda, distribuidoras e atacarejos',
  },
  {
    id: 'supplier-backorder-quote',
    category: 'Compras & Sob Encomenda',
    name: 'Orçamento Sob Encomenda & Cotação com Fornecedores',
    tagline: 'Dispara cotação e só libera sob encomenda com orçamento aprovado',
    description:
      'Se o cliente preferir exatamente o item esgotado ou sob medida, a IA aciona fornecedores homologados, consolida preço + prazo de entrega e apresenta o pedido sob encomenda apenas quando o orçamento é aprovado.',
    monthlyPriceBRL: 179,
    capabilities: [
      'Disparo automático de cotação para fornecedores cadastrados',
      'Cálculo automático de prazo real, sinal de reserva e margem mínima',
      'Trava comercial: sem orçamento aprovado, a IA não promete entrega',
    ],
    recommendedFor: 'Lojas técnicas, móveis planejados, B2B e catálogos extensos',
  },
  {
    id: 'manager-approval-gate',
    category: 'Governança Comercial',
    name: 'Alçada & Aval do Gerente no WhatsApp',
    tagline: 'Aprovação em 1 toque antes de liberar exceções ou encomendas',
    description:
      'Permite que o gerente comercial ou comprador receba um cartão de aprovação imediata no painel ou WhatsApp para liberar uma venda sob encomenda, condição especial ou liberação de margem fora da tabela.',
    monthlyPriceBRL: 129,
    capabilities: [
      'Fluxo de alçada em 1 clique: Aprovar ou Recusar direto pelo gerente',
      'Registro auditável de quem aprovou, data, valor e prazo informado',
      'Resposta automática ao cliente assim que o aval é confirmado',
    ],
    recommendedFor: 'Operações com tabela negociada, alto ticket ou aprovação de compras',
  },
  {
    id: 'multi-warehouse-sync',
    category: 'Omnichannel & Filiais',
    name: 'Sincronização Multi-CD, Filiais & Retira Loja',
    tagline: 'Enxerga o estoque de todas as unidades e canais simultaneamente',
    description:
      'Unifica saldo entre matriz, centros de distribuição, lojas físicas e plataformas externas (VTEX, Magento, Shopify, WooCommerce ou Nuvemshop), oferecendo retirada rápida ou envio pela unidade mais próxima.',
    monthlyPriceBRL: 119,
    capabilities: [
      'Consulta saldo distribuído por CD e loja física por CEP do cliente',
      'Reserva temporária de SKU enquanto o cliente conclui o PIX',
      'Evita ruptura e venda duplicada entre loja física e site externo',
    ],
    recommendedFor: 'Redes com múltiplas filiais, CDs regionais ou vendas híbridas',
  },
];

export const EXTERNAL_STOCK_CONNECTORS: ExternalStockConnectorOption[] = [
  {
    id: 'custom-server',
    label: 'Servidor Próprio / API',
    subtitle: 'Banco ou ERP interno da empresa',
    protocol: 'REST / GraphQL · TLS 1.3 + HMAC',
    sampleEndpoint: 'POST https://erp.suaempresa.com.br/api/v2/estoque/consulta',
    authMethod: 'Token Bearer rotativo + IP Allowlist da VPS',
    syncCadence: 'Tempo real por consulta + cache inteligente de 30s',
    supportedSystems: ['API própria (Node/Python/PHP/.NET)', 'PostgreSQL / SQL Server Bridge', 'TOTVS Protheus', 'Sankhya', 'SAP B1'],
    flowHighlight: 'Consulta direto no seu servidor sem migrar seu banco nem duplicar catálogo.',
  },
  {
    id: 'erp-sync',
    label: 'ERP de Mercado',
    subtitle: 'Bling, Tiny, Omie e similares',
    protocol: 'API Oficial + Webhooks de Saldo',
    sampleEndpoint: 'GET https://api.erp-conectado.com/v3/produtos/{sku}/saldos',
    authMethod: 'OAuth 2.0 / Chave API isolada por tenant',
    syncCadence: 'Webhook instantâneo na movimentação + leitura sob demanda',
    supportedSystems: ['Bling ERP', 'Tiny ERP', 'Omie', 'Conta Azul', 'Eccossys'],
    flowHighlight: 'Lê saldo disponível por depósito, preço atualizado e emissão de NF-e no mesmo fluxo.',
  },
  {
    id: 'external-storefront',
    label: 'Site em Outra Plataforma',
    subtitle: 'Loja já estruturada no ar',
    protocol: 'Webhook + Catálogo Federado',
    sampleEndpoint: 'GET https://sualoja.com.br/wp-json/wc/v3/products?sku={sku}',
    authMethod: 'Chave de leitura + Webhook assinado',
    syncCadence: 'Sincronização incremental a cada alteração de estoque',
    supportedSystems: ['VTEX', 'Magento / Adobe Commerce', 'WooCommerce', 'Shopify', 'Nuvemshop', 'Tray / Wake'],
    flowHighlight: 'Mantém seu site atual intacto enquanto a IA vende no WhatsApp usando o mesmo estoque.',
  },
];

export const STOCK_FALLBACK_CATALOG: StockFallbackDemoItem[] = [
  {
    id: 'inversor-5kw',
    sku: 'IND-INV-5000',
    name: 'Inversor de Frequência Vetorial 5kW Trifásico',
    customerRequest: 'Vocês têm o Inversor Vetorial 5kW Trifásico 380V para envio hoje?',
    category: 'Automação Industrial · Estoque Zerado',
    inStockQty: 0,
    warehouseLabel: 'CD Matriz (Saldo 0 · Última saída há 2h)',
    priceBRL: 2890,
    deliveryEta: 'Sob consulta',
    similars: [
      {
        sku: 'IND-INV-5500-PRO',
        name: 'Inversor Vetorial 5.5kW Trifásico 380V (Série Pro)',
        matchReason: 'Mesma tensão 380V, torque superior e mesmo padrão de fixação',
        inStockQty: 4,
        priceBRL: 3090,
        deliveryEta: 'Pronta entrega · Despacho hoje',
      },
      {
        sku: 'IND-INV-5000-ECO',
        name: 'Inversor Modular 5kW Trifásico 380V (Linha Compact)',
        matchReason: 'Mesma potência 5kW e compatibilidade direta com painel existente',
        inStockQty: 7,
        priceBRL: 2690,
        deliveryEta: 'Pronta entrega · Retira ou envio em 24h',
      },
    ],
    supplierQuote: {
      supplierName: 'Distribuidora SulMotores (Fornecedor Homologado)',
      costBRL: 2240,
      customerPriceBRL: 2940,
      leadTimeDays: 5,
      depositPercent: 30,
    },
    managerRuleLabel: 'Ticket > R$ 2.500 sem saldo local exige orçamento aprovado ou aval do gerente',
  },
  {
    id: 'poltrona-boucle',
    sku: 'MOV-PLT-088',
    name: 'Poltrona Escultural Bouclé Off-White (Base Carvalho)',
    customerRequest: 'Quero 2 unidades da Poltrona Bouclé Off-White com base em carvalho natural.',
    category: 'Design & Mobiliário · Sob Encomenda',
    inStockQty: 0,
    warehouseLabel: 'Showroom & CD (Saldo 0 · Lote esgotado)',
    priceBRL: 1890,
    deliveryEta: 'Sob consulta',
    similars: [
      {
        sku: 'MOV-PLT-089',
        name: 'Poltrona Escultural Linho Cru (Base Carvalho Natural)',
        matchReason: 'Mesmo desenho e madeira, tecido linho natural pronto no CD',
        inStockQty: 3,
        priceBRL: 1790,
        deliveryEta: 'Pronta entrega · Entrega em 3 dias úteis',
      },
      {
        sku: 'MOV-PLT-091',
        name: 'Poltrona Curva Bouclé Areia (Base Freijó)',
        matchReason: 'Mesmo toque bouclé claro com acabamento quente equivalente',
        inStockQty: 2,
        priceBRL: 1940,
        deliveryEta: 'Pronta entrega · Despacho em 48h',
      },
    ],
    supplierQuote: {
      supplierName: 'Marcenaria Serra & Tecelagem Prime',
      costBRL: 1280,
      customerPriceBRL: 1920,
      leadTimeDays: 12,
      depositPercent: 40,
    },
    managerRuleLabel: 'Produção sob encomenda liberada após validação da fábrica ou aval do gerente',
  },
  {
    id: 'jaqueta-linho-m',
    sku: 'ATL-JQT-042',
    name: 'Jaqueta Estruturada Linho Areia (Tam. M)',
    customerRequest: 'Tem a Jaqueta Linho Areia tamanho M disponível pra enviar amanhã?',
    category: 'Vestuário · Pronta Entrega',
    inStockQty: 6,
    warehouseLabel: 'CD São Paulo (6 un. disponíveis em tempo real)',
    priceBRL: 389,
    deliveryEta: 'Pronta entrega · Despacho em 24h',
    similars: [],
    supplierQuote: {
      supplierName: 'Confecção Atelier Sul',
      costBRL: 185,
      customerPriceBRL: 389,
      leadTimeDays: 7,
      depositPercent: 0,
    },
    managerRuleLabel: 'Saldo positivo no servidor externo — liberação imediata sem intervenção',
  },
];

/**
 * Computes monthly and effective (annual -20% or monthly) total for selected
 * E-commerce add-ons.
 */
export function computeEcommerceAddonsTotal(
  selectedIds: EcommerceAddonId[],
  billingCycle: 'monthly' | 'annual',
): { monthlyTotal: number; effectiveTotal: number; count: number } {
  const uniqueIds = new Set(selectedIds);
  let monthlyTotal = 0;
  let count = 0;

  for (const addon of ECOMMERCE_ADDONS) {
    if (uniqueIds.has(addon.id)) {
      monthlyTotal += addon.monthlyPriceBRL;
      count += 1;
    }
  }

  const effectiveTotal =
    billingCycle === 'annual' ? Math.round(monthlyTotal * 0.8) : monthlyTotal;

  return { monthlyTotal, effectiveTotal, count };
}

/**
 * Deterministic decision engine for external stock lookups:
 * 1) Offer in-stock item directly when available on the company server/platform.
 * 2) When out of stock, proactively offer available similar items from stock.
 * 3) Unlock special-order (sob encomenda) ONLY when a supplier quote is approved
 *    OR the manager explicitly grants approval.
 */
export function evaluateStockFulfillmentFlow(
  item: StockFallbackDemoItem,
  approval: SpecialOrderApprovalState,
): SpecialOrderDecision {
  if (item.inStockQty > 0) {
    return {
      stage: 'in_stock',
      canOfferInStock: true,
      canOfferSimilars: false,
      canOfferBackorder: false,
      approvedBy: 'none',
      headline: `Disponível no estoque externo (${item.inStockQty} un.)`,
      aiReplyPreview: `Consultei agora no nosso estoque e temos ${item.inStockQty} unidades de ${item.name} prontas para envio (${item.deliveryEta}) por R$ ${item.priceBRL.toLocaleString('pt-BR')}. Quer que eu já gere seu link ou PIX com reserva imediata?`,
      auditSummary: `Saldo confirmado via conector externo (${item.warehouseLabel}). Venda direta autorizada.`,
    };
  }

  const supplierApproved = approval.supplierQuoteStatus === 'approved';
  const managerApproved = approval.managerApprovalStatus === 'approved';
  const bothRejected =
    approval.supplierQuoteStatus === 'rejected' &&
    approval.managerApprovalStatus === 'rejected';

  if (supplierApproved || managerApproved) {
    const approvedBy: SpecialOrderDecision['approvedBy'] =
      supplierApproved && managerApproved
        ? 'both'
        : supplierApproved
          ? 'supplier'
          : 'manager';

    const approvalSourceText =
      approvedBy === 'both'
        ? 'orçamento do fornecedor + aval do gerente'
        : approvedBy === 'supplier'
          ? `orçamento aprovado com ${item.supplierQuote.supplierName}`
          : 'aval direto da gerência comercial';

    const depositText =
      item.supplierQuote.depositPercent > 0
        ? ` com sinal de ${item.supplierQuote.depositPercent}% na confirmação`
        : '';

    return {
      stage: 'backorder_approved',
      canOfferInStock: false,
      canOfferSimilars: item.similars.length > 0,
      canOfferBackorder: true,
      approvedBy,
      headline: 'Sob encomenda liberado para oferta ao cliente',
      aiReplyPreview: `Boa notícia! Acabei de confirmar a liberação sob encomenda de ${item.name} (${approvalSourceText}). Conseguimos fechar por R$ ${item.supplierQuote.customerPriceBRL.toLocaleString('pt-BR')} com prazo garantido de ${item.supplierQuote.leadTimeDays} dias úteis${depositText}. Prefere reservar agora por PIX ou escolher um dos similares de pronta entrega?`,
      auditSummary: `Pedido sob encomenda autorizado via ${approvalSourceText}. Prazo travado em ${item.supplierQuote.leadTimeDays} dias úteis.`,
    };
  }

  if (bothRejected) {
    const firstSimilar = item.similars[0];
    return {
      stage: 'backorder_blocked',
      canOfferInStock: false,
      canOfferSimilars: item.similars.length > 0,
      canOfferBackorder: false,
      approvedBy: 'none',
      headline: 'Sob encomenda bloqueado — IA mantém foco nos similares em estoque',
      aiReplyPreview: firstSimilar
        ? `No momento não conseguimos abrir encomenda para ${item.name} sem previsão confirmada do fornecedor. Para você não ficar parado, tenho ${firstSimilar.inStockQty} unidades de ${firstSimilar.name} (${firstSimilar.matchReason}) prontas para envio hoje por R$ ${firstSimilar.priceBRL.toLocaleString('pt-BR')}. Posso separar para você?`
        : `No momento ${item.name} está indisponível para encomenda. Posso te avisar assim que o próximo lote entrar no estoque.`,
      auditSummary:
        'Orçamento e aval negados: IA bloqueou promessa sob encomenda e manteve a venda nas opções em estoque.',
    };
  }

  const similarNames = item.similars
    .slice(0, 2)
    .map((s) => `${s.name} (R$ ${s.priceBRL.toLocaleString('pt-BR')}, ${s.inStockQty} un.)`)
    .join(' ou ');

  return {
    stage: 'similars_and_pending_quote',
    canOfferInStock: false,
    canOfferSimilars: item.similars.length > 0,
    canOfferBackorder: false,
    approvedBy: 'none',
    headline: 'Estoque zerado — oferecendo similares enquanto aguarda orçamento/aval',
    aiReplyPreview: `Consultei nosso estoque agora e o ${item.name} acabou de zerar. Para envio imediato, tenho estes similares disponíveis: ${similarNames}. Se você fizer questão exatamente desse modelo sob encomenda, já acionei nosso fornecedor e a gerência — assim que aprovarem o orçamento e o prazo, eu te confirmo aqui na hora!`,
    auditSummary: `Similares em estoque oferecidos automaticamente. Sob encomenda bloqueado até aprovação do fornecedor ou aval do gerente.`,
  };
}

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
    '/consorcio',
    '/nail-design',
    '/barbeiro',
    '/lash',
    '/ecommerce',
    '/para-delivery',
  ];
  return (valid.find((p) => p === clean) ?? null);
}
