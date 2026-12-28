import type { AgentMascotId } from './agentMascots.js';
import type { DeliveryWorkspaceState } from './deliveryRouting.js';

export type DeliverySquadAgentId =
  | 'azulinho'
  | 'trafego'
  | 'ifood'
  | 'atendimento'
  | 'cardapio'
  | 'financeiro'
  | 'logistica'
  | 'cozinha'
  | 'estoque'
  | 'posvenda'
  | 'social';

export interface DeliverySquadAgent {
  id: DeliverySquadAgentId;
  name: string;
  role: string;
  shortRole: string;
  mascotId: AgentMascotId;
  colorHex: string;
  softBgHex: string;
  borderHex: string;
  textHex: string;
  faceSpec: string;
  specialty: string;
  keywords: readonly string[];
  isManager?: boolean;
}

export interface DeliverySquadLiveMetrics {
  storeName: string;
  totalOrders: number;
  preparingOrders: number;
  readyOrders: number;
  inRouteOrders: number;
  deliveredOrders: number;
  largeOrders: number;
  totalRevenueBRL: number;
  avgTicketBRL: number;
  activeCouriers: number;
  onlineCouriersWithGps: number;
  activeRoutes: number;
  maxStopsPerRoute: number;
  maxDetourKm: number;
  maxReadyWaitMinutes: number;
  autoBuildRoutes: boolean;
  autoDispatchRoutes: boolean;
  topNeighborhoods: Array<{ name: string; count: number }>;
}

export interface SquadAgentMessage {
  id: string;
  fromAgentId: DeliverySquadAgentId;
  toAgentId: DeliverySquadAgentId;
  message: string;
  metricHighlight?: string;
}

export interface SquadConversationResult {
  primaryAgentId: DeliverySquadAgentId;
  consultedAgentIds: DeliverySquadAgentId[];
  interAgentThread: SquadAgentMessage[];
  finalAnswer: string;
  actionItems: string[];
  source: 'gemini' | 'metrics_engine';
  createdAt: string;
}

export const DELIVERY_SQUAD_AGENTS: readonly DeliverySquadAgent[] = [
  {
    id: 'azulinho',
    name: 'Azulinho',
    role: 'Gerente Estratégico',
    shortRole: 'Gerente',
    mascotId: 'sky',
    colorHex: '#38bdf8',
    softBgHex: '#f0f9ff',
    borderHex: '#bae6fd',
    textHex: '#0369a1',
    faceSpec: 'rosto:gota.38bdf8.grandes.sorriso.antena.liso.1',
    specialty: 'Coordena os 11 agentes, cruza dados de toda a loja e entrega plano de ação.',
    keywords: ['geral', 'estratégia', 'plano', 'crescer', 'sexta', 'venda', 'vender', 'loja', 'meta', 'resumo'],
    isManager: true,
  },
  {
    id: 'trafego',
    name: 'Laranjinha',
    role: 'Gestor de Tráfego Pago',
    shortRole: 'Tráfego Pago',
    mascotId: 'orange',
    colorHex: '#fb923c',
    softBgHex: '#fff7ed',
    borderHex: '#fed7aa',
    textHex: '#c2410c',
    faceSpec: 'rosto:estrela.fb923c.ciclope.aberta.coroa.liso.1',
    specialty: 'Anúncios Meta e Google Ads, orçamento por horário, criativos e retorno (ROAS).',
    keywords: ['anúncio', 'anuncio', 'tráfego', 'trafego', 'meta', 'facebook', 'instagram', 'google', 'ads', 'roas', 'impulsionar', 'campanha', 'orçamento', 'orcamento'],
  },
  {
    id: 'ifood',
    name: 'Rosinha',
    role: 'Gestora de iFood & Marketplaces',
    shortRole: 'Gestora iFood',
    mascotId: 'rose',
    colorHex: '#fb7185',
    softBgHex: '#fff1f2',
    borderHex: '#fecdd3',
    textHex: '#be123c',
    faceSpec: 'rosto:circulo.fb7185.felizes.sorriso.laço.liso.1',
    specialty: 'Ranking no iFood, cupons, cancelamentos, taxas e migração para canal próprio.',
    keywords: ['ifood', 'marketplace', 'rappi', 'cupom', 'taxa', 'ranking', 'cancelamento', 'avaliação', 'avaliacao', 'super'],
  },
  {
    id: 'atendimento',
    name: 'Verdinho',
    role: 'Atendimento & Vendas WhatsApp',
    shortRole: 'WhatsApp IA',
    mascotId: 'emerald',
    colorHex: '#34d399',
    softBgHex: '#ecfdf5',
    borderHex: '#a7f3d0',
    textHex: '#047857',
    faceSpec: 'rosto:circulo.34d399.redondos.sorriso.fone.liso.1',
    specialty: 'Resposta instantânea no WhatsApp, recuperação de carrinho e conversão em PIX.',
    keywords: ['whatsapp', 'zap', 'atendimento', 'cliente', 'lead', 'chat', 'resposta', 'converter', 'conversão', 'conversao', 'pix'],
  },
  {
    id: 'cardapio',
    name: 'Douradinho',
    role: 'Engenharia de Cardápio',
    shortRole: 'Cardápio',
    mascotId: 'amber',
    colorHex: '#facc15',
    softBgHex: '#fefce8',
    borderHex: '#fef08a',
    textHex: '#a16207',
    faceSpec: 'rosto:capsula.facc15.grandes.aberta.topete.listras.1',
    specialty: 'Combos de alta margem, curva ABC, precificação e aumento de ticket médio.',
    keywords: ['cardápio', 'cardapio', 'combo', 'prato', 'preço', 'preco', 'pizza', 'lanche', 'burger', 'ticket', 'promoção', 'promocao', 'bebida', 'sobremesa'],
  },
  {
    id: 'financeiro',
    name: 'Índigo',
    role: 'Diretor Financeiro & CMV',
    shortRole: 'Financeiro',
    mascotId: 'indigo',
    colorHex: '#818cf8',
    softBgHex: '#eef2ff',
    borderHex: '#c7d2fe',
    textHex: '#4338ca',
    faceSpec: 'rosto:estrela.818cf8.oculos.sorriso.fone.liso.1',
    specialty: 'Margem líquida, CMV, fluxo de caixa, taxas de cartão/marketplace e lucro real.',
    keywords: ['financeiro', 'lucro', 'margem', 'cmv', 'custo', 'caixa', 'faturamento', 'receita', 'dinheiro', 'taxa', 'desconto', 'prejuízo', 'prejuizo', 'pix'],
  },
  {
    id: 'logistica',
    name: 'Turquesinha',
    role: 'Logística & Rotas',
    shortRole: 'Logística',
    mascotId: 'teal',
    colorHex: '#2dd4bf',
    softBgHex: '#f0fdfa',
    borderHex: '#99f6e4',
    textHex: '#0f766e',
    faceSpec: 'rosto:gota.2dd4bf.redondos.gatinho.boné.liso.1',
    specialty: 'Agrupamento de paradas, raio de entrega, fila de motoboys e frete.',
    keywords: ['entrega', 'rota', 'motoboy', 'frete', 'raio', 'bairro', 'gps', 'atraso', 'despacho', 'parada', 'tempo'],
  },
  {
    id: 'cozinha',
    name: 'Roxinho',
    role: 'Cozinha & Expedição',
    shortRole: 'Cozinha',
    mascotId: 'violet',
    colorHex: '#a78bfa',
    softBgHex: '#f5f3ff',
    borderHex: '#ddd6fe',
    textHex: '#6d28d9',
    faceSpec: 'rosto:quadrado.a78bfa.piscando.gatinho.óculos.bolinhas.1',
    specialty: 'Fluxo de preparo no pico, gargalos na chapa/forno e saída da coluna Pronto.',
    keywords: ['cozinha', 'chapa', 'forno', 'preparo', 'pico', 'expedição', 'expedicao', 'pronto', 'atraso', 'embalagem', 'qualidade'],
  },
  {
    id: 'estoque',
    name: 'Limãozinho',
    role: 'Estoque & Compras',
    shortRole: 'Estoque',
    mascotId: 'lime',
    colorHex: '#a3e635',
    softBgHex: '#f7fee7',
    borderHex: '#d9f99d',
    textHex: '#4d7c0f',
    faceSpec: 'rosto:quadrado.a3e635.grandes.sorriso.antena.bolinhas.1',
    specialty: 'Prevenção de ruptura, lista de compras, giro de insumos e fornecedores.',
    keywords: ['estoque', 'insumo', 'compra', 'fornecedor', 'falta', 'ruptura', 'ingrediente', 'embalagem', 'validade'],
  },
  {
    id: 'posvenda',
    name: 'Magentinha',
    role: 'Pós-Venda & Fidelidade',
    shortRole: 'Fidelidade',
    mascotId: 'coral',
    colorHex: '#f472b6',
    softBgHex: '#fdf2f8',
    borderHex: '#fbcfe8',
    textHex: '#be185d',
    faceSpec: 'rosto:capsula.f472b6.piscando.aberta.coroa.liso.1',
    specialty: 'Recompra automática, recuperação de clientes sumidos, NPS e clube VIP.',
    keywords: ['fidelidade', 'recompra', 'pós-venda', 'pos-venda', 'sumido', 'inativo', 'nps', 'reclamação', 'reclamacao', 'cupom', 'retorno'],
  },
  {
    id: 'social',
    name: 'Coralzinho',
    role: 'Social Media & Ofertas',
    shortRole: 'Social Media',
    mascotId: 'rose',
    colorHex: '#fb7185',
    softBgHex: '#fff1f2',
    borderHex: '#fecdd3',
    textHex: '#9f1239',
    faceSpec: 'rosto:circulo.fb7185.grandes.aberta.boné.bolinhas.1',
    specialty: 'Roteiros de Reels, stories diários, calendário promocional e engajamento.',
    keywords: ['reels', 'stories', 'social', 'post', 'vídeo', 'video', 'conteúdo', 'conteudo', 'promoção', 'promocao', 'instagram', 'tiktok'],
  },
] as const;

export const SQUAD_QUICK_PROMPTS: readonly {
  agentId: DeliverySquadAgentId;
  label: string;
  question: string;
}[] = [
  {
    agentId: 'azulinho',
    label: 'Plano de sexta com lucro',
    question: 'Azulinho, como aumentar os pedidos desta sexta-feira mantendo margem alta?',
  },
  {
    agentId: 'ifood',
    label: 'iFood vs. WhatsApp',
    question: 'Vale a pena rodar cupom no iFood hoje ou trazer esses clientes para o WhatsApp?',
  },
  {
    agentId: 'trafego',
    label: 'Anúncios para o cardápio',
    question: 'Quais combos e horários devo focar no tráfego pago para vender mais hoje?',
  },
  {
    agentId: 'cozinha',
    label: 'Pico das 20h sem atraso',
    question: 'Como evitar gargalo entre cozinha, pronto e motoboys no pico das 20h?',
  },
  {
    agentId: 'financeiro',
    label: 'Revisão de margem e frete',
    question: 'Analise minha margem, ticket médio e custo de entrega com os dados atuais.',
  },
];

export function getSquadAgentById(id: string): DeliverySquadAgent | undefined {
  return DELIVERY_SQUAD_AGENTS.find((a) => a.id === id);
}

export function isValidSquadAgentId(id: unknown): id is DeliverySquadAgentId {
  return typeof id === 'string' && DELIVERY_SQUAD_AGENTS.some((a) => a.id === id);
}

export function sanitizeSquadQuestion(raw: unknown): { ok: true; text: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Digite uma pergunta válida para a equipe de agentes.' };
  }
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (cleaned.length < 3) {
    return { ok: false, error: 'Escreva pelo menos 3 caracteres na sua pergunta.' };
  }
  if (cleaned.length > 600) {
    return { ok: false, error: 'A pergunta deve ter no máximo 600 caracteres.' };
  }
  return { ok: true, text: cleaned };
}

export function buildDeliverySquadMetrics(state: DeliveryWorkspaceState): DeliverySquadLiveMetrics {
  const orders = state.orders ?? [];
  const couriers = state.couriers ?? [];
  const routes = state.routes ?? [];

  const preparingOrders = orders.filter((o) => o.status === 'preparando').length;
  const readyOrders = orders.filter((o) => o.status === 'pronto').length;
  const inRouteOrders = orders.filter((o) => o.status === 'em_rota').length;
  const deliveredOrders = orders.filter((o) => o.status === 'entregue').length;
  const largeOrders = orders.filter((o) => o.size === 'grande').length;
  const totalRevenueBRL = Number(
    orders.reduce((sum, o) => sum + (Number.isFinite(o.totalBRL) ? o.totalBRL : 0), 0).toFixed(2),
  );
  const avgTicketBRL = orders.length > 0 ? Number((totalRevenueBRL / orders.length).toFixed(2)) : 0;

  const activeCouriers = couriers.filter((c) => c.status !== 'offline').length;
  const onlineCouriersWithGps = couriers.filter(
    (c) => c.appConnected && c.trackingActive && c.status !== 'offline',
  ).length;
  const activeRoutes = routes.filter((r) => r.status !== 'concluida').length;

  const hoodCounts = new Map<string, number>();
  for (const order of orders) {
    const hood = (order.neighborhood || '').trim();
    if (!hood) continue;
    hoodCounts.set(hood, (hoodCounts.get(hood) ?? 0) + 1);
  }
  const topNeighborhoods = Array.from(hoodCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, count]) => ({ name, count }));

  return {
    storeName: state.config.storeName || 'Sua Loja',
    totalOrders: orders.length,
    preparingOrders,
    readyOrders,
    inRouteOrders,
    deliveredOrders,
    largeOrders,
    totalRevenueBRL,
    avgTicketBRL,
    activeCouriers,
    onlineCouriersWithGps,
    activeRoutes,
    maxStopsPerRoute: state.rules.maxStopsPerRoute,
    maxDetourKm: state.rules.maxDetourKm,
    maxReadyWaitMinutes: state.rules.maxReadyWaitMinutes,
    autoBuildRoutes: state.config.autoBuildRoutes,
    autoDispatchRoutes: state.config.autoDispatchRoutes,
    topNeighborhoods,
  };
}

export function selectCollaboratingAgents(
  primaryAgentId: DeliverySquadAgentId,
  question: string,
  count = 3,
): DeliverySquadAgentId[] {
  const lower = question.toLowerCase();
  const candidates = DELIVERY_SQUAD_AGENTS.filter((a) => a.id !== primaryAgentId);

  const scored = candidates.map((agent, index) => {
    let score = 0;
    for (const kw of agent.keywords) {
      if (lower.includes(kw)) score += 3;
    }
    if (agent.id === 'azulinho' && primaryAgentId !== 'azulinho') score += 2;
    if (primaryAgentId === 'azulinho' && (agent.id === 'financeiro' || agent.id === 'cardapio' || agent.id === 'trafego')) {
      score += 1;
    }
    return { id: agent.id, score, index };
  });

  scored.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.index - b.index));

  const targetCount = Math.max(2, Math.min(3, count));
  return scored.slice(0, targetCount).map((s) => s.id);
}

function formatBRLShort(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function buildSpecialistContribution(
  agentId: DeliverySquadAgentId,
  metrics: DeliverySquadLiveMetrics,
): { insight: string; metricHighlight: string } {
  const topHood = metrics.topNeighborhoods[0]?.name || 'principais bairros';
  switch (agentId) {
    case 'financeiro':
      return {
        insight: `Com ticket médio em ${formatBRLShort(metrics.avgTicketBRL)} e faturamento atual de ${formatBRLShort(metrics.totalRevenueBRL)}, recomendo evitar desconto linear acima de 10% e priorizar combo fechado com bebida para proteger a margem.`,
        metricHighlight: `Ticket ${formatBRLShort(metrics.avgTicketBRL)}`,
      };
    case 'cardapio':
      return {
        insight: `Para elevar o ticket acima de ${formatBRLShort(Math.max(metrics.avgTicketBRL * 1.15, 45))}, destaque 1 combo principal com margem alta e adicione oferta de bebida/sobremesa no checkout.`,
        metricHighlight: `${metrics.largeOrders} pedido(s) grande(s)`,
      };
    case 'trafego':
      return {
        insight: `Concentrei o raio de anúncios em ${topHood} e até ${metrics.maxDetourKm} km da loja, ativando verba maior 90 min antes do pico para maximizar ROAS sem estourar o frete.`,
        metricHighlight: `Raio ${metrics.maxDetourKm} km`,
      };
    case 'ifood':
      return {
        insight: `No marketplace, use o cupom só para novos clientes; para quem já pediu, envie vantagem exclusiva no WhatsApp e economize taxa de comissão na recompra.`,
        metricHighlight: `Meta: migrar recompra`,
      };
    case 'atendimento':
      return {
        insight: `Posso disparar resposta em menos de 10 segundos no WhatsApp com link do combo campeão e fechamento direto via PIX, aproveitando quem chega dos anúncios.`,
        metricHighlight: `PIX instantâneo`,
      };
    case 'logistica':
      return {
        insight: `Hoje temos ${metrics.onlineCouriersWithGps} motoboy(s) online com GPS ativo, limite de ${metrics.maxStopsPerRoute} paradas/rota e ${metrics.activeRoutes} rota(s) em andamento.`,
        metricHighlight: `${metrics.onlineCouriersWithGps} motoboy(s) GPS`,
      };
    case 'cozinha':
      return {
        insight: `Há ${metrics.preparingOrders} pedido(s) em preparo e ${metrics.readyOrders} na coluna Pronto. Limitar espera em ${metrics.maxReadyWaitMinutes} min evita comida fria no pico.`,
        metricHighlight: `${metrics.readyOrders} pronto(s)`,
      };
    case 'estoque':
      return {
        insight: `Antes de ativar campanha promocional, conferi o giro dos itens líderes (${metrics.totalOrders} pedidos registrados) para evitar ruptura de embalagem e proteína no pico.`,
        metricHighlight: `${metrics.totalOrders} pedidos base`,
      };
    case 'posvenda':
      return {
        insight: `Dos ${metrics.deliveredOrders} pedido(s) entregues, vale enviar lembrete amigável de recompra após 7 dias com brinde de baixo custo para segurar fidelidade.`,
        metricHighlight: `${metrics.deliveredOrders} entregue(s)`,
      };
    case 'social':
      return {
        insight: `Sugiro gravar um Reels curto mostrando montagem do combo destaque e postar nos Stories 1h antes do jantar com CTA direto para o WhatsApp.`,
        metricHighlight: `Story pré-pico`,
      };
    case 'azulinho':
    default:
      return {
        insight: `Cruzei os dados de ${metrics.storeName} (${metrics.totalOrders} pedidos, ${formatBRLShort(metrics.totalRevenueBRL)}) com o time para garantir que marketing, cozinha e entrega avancem no mesmo ritmo.`,
        metricHighlight: `${metrics.totalOrders} pedidos`,
      };
  }
}

export function buildDeterministicSquadResponse(
  primaryAgentId: DeliverySquadAgentId,
  question: string,
  metrics: DeliverySquadLiveMetrics,
): SquadConversationResult {
  const primary = getSquadAgentById(primaryAgentId) ?? DELIVERY_SQUAD_AGENTS[0];
  const consultedIds = selectCollaboratingAgents(primary.id, question, 3);
  const consultedNames = consultedIds
    .map((id) => getSquadAgentById(id)?.name)
    .filter(Boolean)
    .join(', ');

  const thread: SquadAgentMessage[] = [
    {
      id: `msg-open-${Date.now()}`,
      fromAgentId: primary.id,
      toAgentId: consultedIds[0],
      message: `Pessoal (${consultedNames}), o lojista perguntou: "${question.slice(0, 140)}". Podem me passar a leitura da área de vocês agora?`,
    },
  ];

  const insights: string[] = [];
  for (let i = 0; i < consultedIds.length; i++) {
    const specId = consultedIds[i];
    const spec = getSquadAgentById(specId);
    const contrib = buildSpecialistContribution(specId, metrics);
    thread.push({
      id: `msg-reply-${specId}-${i}`,
      fromAgentId: specId,
      toAgentId: primary.id,
      message: contrib.insight,
      metricHighlight: contrib.metricHighlight,
    });
    if (spec) {
      insights.push(`${spec.name} (${spec.shortRole}): ${contrib.insight}`);
    }
  }

  const finalAnswer = [
    `Conversei agora com ${consultedNames} sobre os números reais de ${metrics.storeName}.`,
    `Hoje você está com ${metrics.totalOrders} pedido(s) (${metrics.preparingOrders} preparando, ${metrics.readyOrders} pronto(s), ${metrics.inRouteOrders} em rota), ticket médio de ${formatBRLShort(metrics.avgTicketBRL)} e ${metrics.onlineCouriersWithGps} motoboy(s) com GPS ativo.`,
    `Recomendação consolidada: ${insights.slice(0, 2).join(' ')}`,
  ].join(' ');

  const actionItems = consultedIds.slice(0, 3).map((id) => {
    const agent = getSquadAgentById(id);
    switch (id) {
      case 'financeiro':
        return `${agent?.name ?? 'Financeiro'}: travar desconto em combo de margem alta e acompanhar ticket médio acima de ${formatBRLShort(Math.max(metrics.avgTicketBRL, 40))}.`;
      case 'cardapio':
        return `${agent?.name ?? 'Cardápio'}: destacar combo carro-chefe + adicional de bebida no topo do atendimento.`;
      case 'trafego':
        return `${agent?.name ?? 'Tráfego'}: segmentar anúncios nos bairros campeões em raio de até ${metrics.maxDetourKm} km antes do horário de pico.`;
      case 'ifood':
        return `${agent?.name ?? 'iFood'}: manter cupom focado em novos clientes e puxar recompra para o WhatsApp.`;
      case 'logistica':
        return `${agent?.name ?? 'Logística'}: manter limite de ${metrics.maxStopsPerRoute} paradas/rota e conferência de GPS dos motoboys.`;
      case 'cozinha':
        return `${agent?.name ?? 'Cozinha'}: acompanhar tempo máximo de ${metrics.maxReadyWaitMinutes} min na coluna Pronto.`;
      default:
        return `${agent?.name ?? 'Equipe'}: alinhar ação rápida com o restante do esquadrão antes do próximo pico.`;
    }
  });

  return {
    primaryAgentId: primary.id,
    consultedAgentIds: consultedIds,
    interAgentThread: thread,
    finalAnswer,
    actionItems,
    source: 'metrics_engine',
    createdAt: new Date().toISOString(),
  };
}

export function parseSquadJsonResponse(
  rawText: string,
  primaryAgentId: DeliverySquadAgentId,
  consultedIds: DeliverySquadAgentId[],
): SquadConversationResult | null {
  try {
    const cleaned = rawText
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/, '');
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;

    const finalAnswer = typeof parsed.finalAnswer === 'string' ? parsed.finalAnswer.trim() : '';
    if (!finalAnswer) return null;

    const rawThread = Array.isArray(parsed.interAgentThread) ? parsed.interAgentThread : [];
    const allowedIds = new Set<DeliverySquadAgentId>([primaryAgentId, ...consultedIds]);
    const interAgentThread: SquadAgentMessage[] = [];

    for (let i = 0; i < rawThread.length && interAgentThread.length < 6; i++) {
      const item = rawThread[i];
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const from = isValidSquadAgentId(obj.fromAgentId) && allowedIds.has(obj.fromAgentId)
        ? obj.fromAgentId
        : null;
      const to = isValidSquadAgentId(obj.toAgentId) && allowedIds.has(obj.toAgentId)
        ? obj.toAgentId
        : primaryAgentId;
      const message = typeof obj.message === 'string' ? obj.message.trim().slice(0, 320) : '';
      if (!from || !message) continue;
      const metricHighlight =
        typeof obj.metricHighlight === 'string' && obj.metricHighlight.trim()
          ? obj.metricHighlight.trim().slice(0, 48)
          : undefined;
      interAgentThread.push({
        id: `ai-msg-${i}-${Date.now()}`,
        fromAgentId: from,
        toAgentId: to,
        message,
        metricHighlight,
      });
    }

    if (interAgentThread.length === 0) return null;

    const rawActions = Array.isArray(parsed.actionItems) ? parsed.actionItems : [];
    const actionItems = rawActions
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      .map((x) => x.trim().slice(0, 180))
      .slice(0, 4);

    return {
      primaryAgentId,
      consultedAgentIds: consultedIds,
      interAgentThread,
      finalAnswer: finalAnswer.slice(0, 900),
      actionItems,
      source: 'gemini',
      createdAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}
