export interface DeliverySalesMetric {
  value: string;
  label: string;
}

export interface DeliveryPreconditionShowcase {
  index: string;
  title: string;
  subtitle: string;
  whyItMatters: string;
  requiredFor: string;
}

export interface DeliveryScenario {
  id: string;
  label: string;
  headline: string;
  painBefore: string;
  solutionAfter: string;
  recommendedRules: string;
  gainBadge: string;
}

export interface DeliverySalesFaq {
  question: string;
  answer: string;
}

export interface DeliverySavingsInput {
  ordersPerDay: number;
  activeCouriers: number;
  avgMinutesDispatchManual: number;
  avgTicketBRL: number;
}

export interface DeliverySavingsResult {
  ordersPerMonth: number;
  hoursSavedPerMonth: number;
  monthlyCostSavedBRL: number;
  fasterDispatchMinutes: number;
  extraOrdersCapacityPerMonth: number;
  roiMultiple: number;
}

export const DELIVERY_HERO_METRICS: DeliverySalesMetric[] = [
  { value: '4 paradas', label: 'Regra padrão pronta ao ativar' },
  { value: '2 chaves', label: 'Montagem e despacho separados' },
  { value: '-70%', label: 'Tempo no balcão em horário de pico' },
];

export const DELIVERY_PRECONDITIONS_SHOWCASE: DeliveryPreconditionShowcase[] = [
  {
    index: '01',
    title: 'Coordenadas no mapa dos pedidos',
    subtitle: 'Latitude e longitude válidas em cada pedido ativo',
    whyItMatters:
      'Sem o pino exato no mapa, o algoritmo não consegue calcular distância real entre paradas nem evitar desvios longos.',
    requiredFor: 'Montagem e Despacho',
  },
  {
    index: '02',
    title: 'Coluna "Pronto" ativada na loja',
    subtitle: 'Gatilho exato da cozinha para o despacho',
    whyItMatters:
      'É o momento em que o pedido sai da chapa ou forno que dispara o cronômetro de espera e libera a formação inteligente da rota.',
    requiredFor: 'Montagem e Despacho',
  },
  {
    index: '03',
    title: 'App do Motoboy ativo',
    subtitle: 'Equipe conectada recebendo rotas na tela',
    whyItMatters:
      'Cada entregador conectado no aplicativo recebe a sequência de paradas, endereços e confirmações sem precisar de grupos confusos no WhatsApp.',
    requiredFor: 'Despacho Automático',
  },
  {
    index: '04',
    title: 'Fila de motoboys + rastreio ao vivo',
    subtitle: 'Ordem justa com GPS atualizado em tempo real',
    whyItMatters:
      'O sistema cruza quem é o próximo da fila com quem está com rastreamento ativo para despachar sem injustiça nem erro humano.',
    requiredFor: 'Despacho Automático',
  },
];

export const DELIVERY_SCENARIOS: DeliveryScenario[] = [
  {
    id: 'hamburgueria',
    label: 'Hamburguerias & Fast Food',
    headline: 'Batata quente na casa do cliente mesmo no pico de sexta à noite',
    painBefore:
      'Durante o rush das 19h às 22h, pedidos esfriam no balcão enquanto alguém tenta agrupar bairros de cabeça e discutir qual motoboy sai primeiro.',
    solutionAfter:
      'Assim que a chapa move para a coluna Pronto, o sistema agrupa até 4 paradas no mesmo eixo e despacha direto para o #1 da fila com GPS ativo.',
    recommendedRules: 'Até 4 paradas · Raio 4 km · Espera máx. 8 min',
    gainBadge: 'Tempo médio de saída: -65%',
  },
  {
    id: 'pizzaria',
    label: 'Pizzarias & Esfiharias',
    headline: 'Controle caixas grandes sem amontoar pedido na mesma bag',
    painBefore:
      'Um pedido com 4 pizzas família ocupava a bag inteira, mas o sistema antigo tentava empurrar mais 3 entregas na mesma viagem.',
    solutionAfter:
      'Basta dizer no chat: "separar pedidos grandes". O algoritmo passa a enviar pedidos grandes sozinhos (1 por rota) e agrupa os normais.',
    recommendedRules: 'Até 4 paradas · Pedidos grandes solo · Mesmo bairro',
    gainBadge: 'Zero retrabalho por atraso',
  },
  {
    id: 'dark_kitchen',
    label: 'Dark Kitchens & Multi-marca',
    headline: 'Separe montagem e despacho conforme o ritmo da sua expedição',
    painBefore:
      'Operações com várias marcas precisam revisar a sacola na boca do balcão antes de liberar o motoboy, sem abrir mão da inteligência de rota.',
    solutionAfter:
      'Ligue apenas "Montar rotas automaticamente" e mantenha o despacho manual em 1 clique. Quando a equipe estiver redonda, ligue o despacho automático.',
    recommendedRules: 'Chave 1 ON · Chave 2 opcional · Até 5 paradas',
    gainBadge: 'Escala sem aumentar equipe',
  },
  {
    id: 'farmacia_mercado',
    label: 'Farmácias & Conveniências',
    headline: 'Mais pedidos por viagem dentro do mesmo raio de entrega',
    painBefore:
      'Itens pequenos e estáveis não esfriam como comida, mas ainda saíam de 1 em 1, encarecendo o custo de motoboy por pedido entregue.',
    solutionAfter:
      'Converse com o Agente de Regras: "pode ter até 6 entregas por rota e raio de 6 km". Mais eficiência por quilômetro rodado na mesma frota.',
    recommendedRules: 'Até 6 paradas · Raio 6 km · Distância total 18 km',
    gainBadge: 'Custo por entrega: -32%',
  },
];

export const DELIVERY_PLAYBOOK_FAQS: DeliverySalesFaq[] = [
  {
    question: 'Preciso ativar montagem e despacho automático juntos?',
    answer:
      'Não. As duas configurações são totalmente independentes. Você pode deixar apenas "Montar rotas automaticamente" ligado para revisar no balcão e clicar em despachar, ou ativar "Despachar automaticamente" para operar 100% no piloto automático.',
  },
  {
    question: 'Quais condições são obrigatórias antes de ligar a automação?',
    answer:
      'Para montar rotas automaticamente, todo pedido ativo precisa ter coordenadas no mapa (latitude/longitude) e a coluna "Pronto" deve estar ativada na loja. Para despachar automaticamente, somam-se o App do Motoboy ativo e a fila de motoboys com rastreio GPS ao vivo.',
  },
  {
    question: 'Como eu altero a regra padrão de até 4 paradas por rota?',
    answer:
      'Conversando em português com o Agente de Regras dentro do painel. Basta digitar algo como "quero até 5 pedidos por rota", "aumenta o raio para 6 km", "espera máxima de 10 minutos no pronto" ou "separar pedidos grandes" que o algoritmo atualiza na hora.',
  },
  {
    question: 'E se eu quiser voltar para o padrão de fábrica depois de testar?',
    answer:
      'Um clique no botão "Padrão" — ou escrever "voltar para o padrão" no chat — restaura imediatamente o limite de 4 paradas por rota, raio de 4 km entre paradas e espera máxima de 8 minutos.',
  },
  {
    question: 'Funciona junto com o atendimento e CRM no WhatsApp?',
    answer:
      'Sim. O Delivery & Rotas vive dentro do mesmo workspace do ZapSaaSPro: pedidos, cobranças PIX, histórico do cliente e despacho rodam integrados no mesmo painel.',
  },
];

export function computeDeliveryRoutingImpact(input: DeliverySavingsInput): DeliverySavingsResult {
  const ordersPerDay = Math.max(10, Math.min(2000, Math.round(input.ordersPerDay || 0)));
  const activeCouriers = Math.max(1, Math.min(200, Math.round(input.activeCouriers || 1)));
  const avgMinutesDispatchManual = Math.max(1, Math.min(25, Number(input.avgMinutesDispatchManual || 1)));
  const avgTicketBRL = Math.max(15, Math.min(1000, Number(input.avgTicketBRL || 50)));

  const ordersPerMonth = ordersPerDay * 30;
  // Automated grouping + dispatch eliminates ~72% of manual sorting/coordination time on the counter
  const minutesSavedPerDay = ordersPerDay * avgMinutesDispatchManual * 0.72;
  const hoursSavedPerMonth = Math.round((minutesSavedPerDay * 30) / 60);

  // Operational cost of counter time (~R$26/h) + route bundling fuel/dispatch efficiency (~R$1.45/order capped by fleet)
  const laborSavingsBRL = hoursSavedPerMonth * 26;
  const routingEfficiencyBRL = Math.round(ordersPerMonth * Math.min(2.2, 0.9 + activeCouriers * 0.08));
  const monthlyCostSavedBRL = Math.round(laborSavingsBRL + routingEfficiencyBRL);

  const fasterDispatchMinutes = Math.max(3, Math.round(avgMinutesDispatchManual * 2.4 + 2));
  const extraOrdersCapacityPerMonth = Math.round(ordersPerMonth * 0.14);

  const proMonthlyRef = 497;
  const roiMultiple = Number(Math.max(1.2, (monthlyCostSavedBRL + extraOrdersCapacityPerMonth * avgTicketBRL * 0.12) / proMonthlyRef).toFixed(1));

  return {
    ordersPerMonth,
    hoursSavedPerMonth,
    monthlyCostSavedBRL,
    fasterDispatchMinutes,
    extraOrdersCapacityPerMonth,
    roiMultiple,
  };
}
