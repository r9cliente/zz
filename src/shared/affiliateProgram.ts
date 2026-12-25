export type AffiliateTierId = 'iniciante' | 'bairro' | 'pro' | 'embaixador';

export interface AffiliateTier {
  id: AffiliateTierId;
  name: string;
  minClients: number;
  maxClients: number | null;
  commissionRatePercent: number;
  activationBonusBRL: number;
  quarterlyBonusBRL: number;
  summary: string;
  perks: string[];
}

export type NeighborhoodPersonaId = 'hotdog' | 'painter' | 'lawyer' | 'clinic';

export interface NeighborhoodPlaybookItem {
  id: NeighborhoodPersonaId;
  shortLabel: string;
  title: string;
  locationContext: string;
  estimatedPlanBRL: number;
  painPoint: string;
  howItHelps: string;
  conversationTip: string;
  whatsappScript: string;
}

export interface AffiliateBenefitItem {
  number: string;
  title: string;
  description: string;
}

export interface AffiliateFaqItem {
  question: string;
  answer: string;
}

export interface AffiliateEarningsResult {
  clientsCount: number;
  avgPlanBRL: number;
  months: number;
  tier: AffiliateTier;
  nextTier: AffiliateTier | null;
  clientsToNextTier: number;
  perClientMonthlyBRL: number;
  monthlyCommissionBRL: number;
  annualCommissionBRL: number;
  projectedTotalBRL: number;
  activationBonusBRL: number;
  quarterlyBonusBRL: number;
  firstYearWithBonusesBRL: number;
  oneTimeComparisonBRL: number;
}

export interface PublicAffiliateRegistrationData {
  name: string;
  email: string;
  whatsapp: string;
  city: string;
  pixKey: string;
  referralCode: string;
}

export interface PublicAffiliateRegistrationResponse {
  partner: {
    id: string;
    name: string;
    referralCode: string;
    referralUrl: string;
    commissionRatePercent: number;
    status: 'ativo' | 'pausado';
    tier: AffiliateTier;
    createdAt: string;
  };
  tiers: AffiliateTier[];
  message: string;
}

export interface PublicAffiliateProgramPayload {
  tiers: AffiliateTier[];
  activePartnersCount: number;
  startingCommissionPercent: number;
  maxCommissionPercent: number;
  payoutMethod: string;
  cookieAttributionNote: string;
}

export const AFFILIATE_TIERS: AffiliateTier[] = [
  {
    id: 'iniciante',
    name: 'Indicador',
    minClients: 0,
    maxClients: 4,
    commissionRatePercent: 20,
    activationBonusBRL: 0,
    quarterlyBonusBRL: 0,
    summary: 'Comece hoje com seu link exclusivo indicando comércios e profissionais do seu círculo.',
    perks: [
      '20% recorrente enquanto cada cliente mantiver a assinatura ativa',
      'Link exclusivo rastreado (?ref=SEUCODIGO) criado na hora',
      'Roteiros prontos para enviar no WhatsApp sem soar vendedor chato',
      'Repasse mensal direto via PIX com demonstrativo claro',
    ],
  },
  {
    id: 'bairro',
    name: 'Parceiro Bairro',
    minClients: 5,
    maxClients: 14,
    commissionRatePercent: 25,
    activationBonusBRL: 0,
    quarterlyBonusBRL: 0,
    summary: 'Para quem começou a recomendar na vizinhança e viu a carteira pegar ritmo.',
    perks: [
      '25% recorrente sobre toda a carteira ativa',
      'Kit completo de abordagens por profissão (lanches, obras, direito e saúde)',
      'Imagens e vídeos curtos prontos para Status, Instagram e grupos locais',
      'Canal direto com o suporte para tirar dúvidas dos seus indicados',
    ],
  },
  {
    id: 'pro',
    name: 'Consultor Pro',
    minClients: 15,
    maxClients: 39,
    commissionRatePercent: 30,
    activationBonusBRL: 50,
    quarterlyBonusBRL: 0,
    summary: 'Renda mensal sólida que compete com salário de desenvolvedor, sem escrever código.',
    perks: [
      '30% recorrente em cada mensalidade da carteira',
      'Bônus de R$ 50 por nova assinatura ativada acima do 15º cliente',
      'Apoio comercial da equipe para fechar clínicas e operações maiores',
      'Possibilidade de antecipação de comissão via PIX',
    ],
  },
  {
    id: 'embaixador',
    name: 'Embaixador',
    minClients: 40,
    maxClients: null,
    commissionRatePercent: 35,
    activationBonusBRL: 50,
    quarterlyBonusBRL: 1500,
    summary: 'Escala regional de verdade com bônus trimestral e presença prioritária.',
    perks: [
      '35% recorrente sobre toda a base ativa',
      'Bônus trimestral de R$ 1.500 ao manter a meta do nível',
      'Página de apresentação personalizada com seu nome e contato',
      'Acesso antecipado aos novos recursos e verticais da plataforma',
    ],
  },
];

export const NEIGHBORHOOD_PLAYBOOKS: NeighborhoodPlaybookItem[] = [
  {
    id: 'hotdog',
    shortLabel: 'Cachorro-quente',
    title: 'A tia do cachorro-quente do seu bairro',
    locationContext: 'Lanches, carrinhos, marmitex e food trucks',
    estimatedPlanBRL: 147,
    painPoint:
      'Na correria das 19h às 22h, ela está montando lanche e não consegue digitar cardápio, confirmar endereço e conferir comprovante PIX ao mesmo tempo. Resultado: cliente desiste e pede em outro lugar.',
    howItHelps:
      'O agente no WhatsApp mostra o cardápio em segundos, anota os ingredientes extras, envia o PIX, organiza os pedidos prontos e ainda avisa quando saiu para entrega.',
    conversationTip:
      'Chegue fora do horário de pico (por volta das 16h), elogie o lanche e mostre no próprio celular como o pedido cai organizado sem interromper a chapa.',
    whatsappScript:
      'Oi, tudo bem? Sou cliente fiel do seu cachorro-quente! Vi que na hora do movimento o WhatsApp fica bem corrido e às vezes é difícil responder todo mundo enquanto monta o lanche. Conheço um sistema simples que responde o cardápio, anota o pedido com os adicionais e manda o PIX sozinho no seu número. Quer testar 5 minutos sem compromisso pra ver se te ajuda no sábado?',
  },
  {
    id: 'painter',
    shortLabel: 'Pintor autônomo',
    title: 'Aquele pintor que nunca responde e perde serviços',
    locationContext: 'Pintores, eletricistas, pedreiros e reformas',
    estimatedPlanBRL: 197,
    painPoint:
      'Quando o orçamento chega, ele está no alto da escada com a mão cheia de tinta. Só consegue responder à noite — e aí o cliente já contratou quem respondeu primeiro.',
    howItHelps:
      'A IA acolhe o cliente na hora, pergunta o tamanho do ambiente, pede fotos pelo WhatsApp, registra tudo no painel e já deixa a visita de orçamento pré-agendada.',
    conversationTip:
      'Mostre a conta simples: basta 1 serviço de pintura que ele deixa de perder no mês para pagar o sistema o ano inteiro.',
    whatsappScript:
      'Fala, meu amigo! Lembrei de você hoje porque muita gente perde orçamento de pintura só porque não consegue parar o rolo pra responder o WhatsApp na hora. Existe uma ferramenta que responde o cliente em segundos, pede foto da parede, anota o bairro e já deixa tudo pronto pra você só mandar o preço no fim do dia. Te mando um vídeo rapidinho pra você ver?',
  },
  {
    id: 'lawyer',
    shortLabel: 'Advogado da família',
    title: 'O advogado da família que ainda não tem secretária',
    locationContext: 'Advogados autônomos, contadores e consultores',
    estimatedPlanBRL: 297,
    painPoint:
      'Ele precisa de foco para escrever petições e participar de audiências, mas o telefone vibra o dia inteiro com dúvidas repetidas, envio de documentos picados e pedidos de retorno.',
    howItHelps:
      'Um atendimento organizado faz a triagem inicial com cordialidade, reúne os dados básicos do caso, solicita os documentos certos e agenda a consulta sem expor o horário pessoal do doutor.',
    conversationTip:
      'Destaque que ele não precisa contratar recepção fixa logo de cara: ganha uma triagem profissional 24h por uma fração do custo.',
    whatsappScript:
      'Olá, Dr.! Tudo certo? Sei que a rotina de audiências e petições toma o dia inteiro e fica puxado parar pra fazer triagem inicial no WhatsApp sem secretária dedicada. Queria te mostrar uma assistente digital bem discreta e profissional que acolhe o contato, coleta os dados básicos do caso e já organiza o horário de consulta pra você. Posso te enviar um exemplo rápido?',
  },
  {
    id: 'clinic',
    shortLabel: 'Clínicas e saúde',
    title: 'Clínicas, dentistas e estética da sua cidade',
    locationContext: 'Odontologia, estética, fisioterapia e consultórios',
    estimatedPlanBRL: 397,
    painPoint:
      'Mesmo com recepcionista, o WhatsApp acumula dezenas de mensagens no almoço e fora do expediente. Pacientes faltam porque ninguém confirmou no dia anterior e orçamentos somem.',
    howItHelps:
      'O agente responde procedimentos e convênios em qualquer horário, confirma agenda automaticamente para reduzir faltas e retoma contato com pacientes que pediram valor e pararam de responder.',
    conversationTip:
      'Esse é o ticket que mais acelera sua subida de nível: com poucas clínicas indicadas você já chega na faixa de 25% a 30% recorrente.',
    whatsappScript:
      'Oi, tudo bem? Passei por uma plataforma que ajuda clínicas e consultórios a não perderem pacientes que chamam no WhatsApp fora do horário ou no pico da recepção. Ela responde dúvidas, organiza pré-avaliação e confirma os horários pra evitar faltas na agenda. Faz sentido eu te mandar uma demonstração curta pra avaliar com a equipe?',
  },
];

export const AFFILIATE_BENEFITS: AffiliateBenefitItem[] = [
  {
    number: '01',
    title: 'Comissão recorrente de verdade',
    description:
      'Em vez de ganhar uma única vez e recomeçar do zero no mês seguinte, você recebe de 20% a 35% toda vez que o cliente renova a assinatura.',
  },
  {
    number: '02',
    title: 'Zero código, zero suporte técnico',
    description:
      'Você não instala servidor, não programa robô e não fica refém de manutenção. Nosso time cuida da infraestrutura, atualizações e estabilidade.',
  },
  {
    number: '03',
    title: 'Mercado em toda esquina',
    description:
      'Quase todo pequeno negócio perto de você atende no WhatsApp e perde venda por demora. Você já conhece dezenas de pessoas que precisam disso.',
  },
  {
    number: '04',
    title: 'Repasse direto via PIX',
    description:
      'Sua chave PIX fica registrada com segurança no cadastro de parceiro e o fechamento das comissões acontece mensalmente sem burocracia.',
  },
  {
    number: '05',
    title: 'Roteiros prontos sem pressão',
    description:
      'Copie mensagens naturais e honestas pensadas para mandar para conhecidos, clientes do bairro e profissionais de confiança.',
  },
  {
    number: '06',
    title: 'Sem custo para entrar',
    description:
      'Cadastrar-se como afiliado é gratuito, sem taxa de adesão, sem compra mínima e sem obrigação de bater meta para continuar ativo.',
  },
];

export const AFFILIATE_FAQ: AffiliateFaqItem[] = [
  {
    question: 'Preciso saber programar ou trabalhar com tecnologia?',
    answer:
      'Não. Seu papel é apresentar a solução para quem realmente precisa melhorar o atendimento no WhatsApp. Toda a configuração técnica, hospedagem e evolução do sistema fica com a nossa equipe.',
  },
  {
    question: 'Como funciona a rastreabilidade da minha indicação?',
    answer:
      'Assim que você conclui o cadastro, recebe um link exclusivo com seu código (?ref=SEUCODIGO). Quando o cliente acessa pelo seu link e assina, o vínculo fica associado ao seu cadastro de parceiro para geração das comissões recorrentes.',
  },
  {
    question: 'Quanto tempo continuo recebendo comissão por um cliente?',
    answer:
      'Enquanto o cliente que você indicou mantiver a assinatura paga e ativa, a comissão recorrente correspondente ao seu nível (20%, 25%, 30% ou 35%) continua sendo gerada mês após mês.',
  },
  {
    question: 'Preciso abrir CNPJ para começar?',
    answer:
      'Não para começar. Você pode se cadastrar com seus dados básicos e informar sua chave PIX de preferência para receber seus repasses quando houver comissões aprovadas.',
  },
  {
    question: 'Existe custo escondido ou mensalidade para ser afiliado?',
    answer:
      'Zero. O cadastro no programa de afiliados é gratuito e você pode testar as abordagens no seu próprio ritmo, indicando apenas negócios onde você acredita que o sistema faz sentido.',
  },
  {
    question: 'Como funcionam os bônus de nível Consultor Pro e Embaixador?',
    answer:
      'Ao atingir 15 clientes ativos você sobe para 30% recorrente e libera R$ 50 de bônus por nova ativação acima da meta. A partir de 40 clientes ativos a comissão sobe para 35% com bônus trimestral de R$ 1.500.',
  },
];

function roundBRL(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function resolveAffiliateTier(activeClientsCount: number): AffiliateTier {
  const safeCount = Math.max(0, Math.floor(Number.isFinite(activeClientsCount) ? activeClientsCount : 0));
  for (let i = AFFILIATE_TIERS.length - 1; i >= 0; i -= 1) {
    if (safeCount >= AFFILIATE_TIERS[i].minClients) {
      return AFFILIATE_TIERS[i];
    }
  }
  return AFFILIATE_TIERS[0];
}

export function calculateAffiliateEarnings(input: {
  clientsCount: number;
  avgPlanBRL: number;
  months?: number;
}): AffiliateEarningsResult {
  const clientsCount = Math.max(1, Math.min(200, Math.round(Number(input.clientsCount) || 1)));
  const avgPlanBRL = Math.max(49, Math.min(2000, roundBRL(Number(input.avgPlanBRL) || 197)));
  const months = Math.max(1, Math.min(36, Math.round(Number(input.months) || 12)));

  const tier = resolveAffiliateTier(clientsCount);
  const currentIdx = AFFILIATE_TIERS.findIndex((t) => t.id === tier.id);
  const nextTier = currentIdx >= 0 && currentIdx < AFFILIATE_TIERS.length - 1
    ? AFFILIATE_TIERS[currentIdx + 1]
    : null;
  const clientsToNextTier = nextTier ? Math.max(0, nextTier.minClients - clientsCount) : 0;

  const perClientMonthlyBRL = roundBRL((avgPlanBRL * tier.commissionRatePercent) / 100);
  const monthlyCommissionBRL = roundBRL(perClientMonthlyBRL * clientsCount);
  const annualCommissionBRL = roundBRL(monthlyCommissionBRL * 12);
  const projectedTotalBRL = roundBRL(monthlyCommissionBRL * months);

  const bonusEligibleClients =
    tier.id === 'pro' || tier.id === 'embaixador'
      ? Math.max(0, clientsCount - 14)
      : 0;
  const activationBonusBRL = roundBRL(bonusEligibleClients * tier.activationBonusBRL);
  const quarterlyBonusBRL = roundBRL(tier.quarterlyBonusBRL * 4);
  const firstYearWithBonusesBRL = roundBRL(
    annualCommissionBRL + activationBonusBRL + quarterlyBonusBRL,
  );
  const oneTimeComparisonBRL = roundBRL(perClientMonthlyBRL * clientsCount);

  return {
    clientsCount,
    avgPlanBRL,
    months,
    tier,
    nextTier,
    clientsToNextTier,
    perClientMonthlyBRL,
    monthlyCommissionBRL,
    annualCommissionBRL,
    projectedTotalBRL,
    activationBonusBRL,
    quarterlyBonusBRL,
    firstYearWithBonusesBRL,
    oneTimeComparisonBRL,
  };
}

export function slugifyAffiliateCode(raw: string, fallbackName = ''): string {
  const cleaned = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 20);
  if (cleaned.length >= 3) return cleaned;

  const nameBase = String(fallbackName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/\s+/)[0]
    ?.toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
  if (nameBase && nameBase.length >= 3) return `${nameBase}20`;
  return '';
}

export function buildWhatsAppShareUrl(referralUrl: string, customMessage?: string): string {
  const text = (customMessage ?? '').trim()
    ? `${customMessage!.trim()}\n\nConheça por aqui: ${referralUrl}`
    : `Conheça o ZapSaaSPro para atender e vender melhor pelo WhatsApp: ${referralUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function validatePublicAffiliateRegistration(
  raw: unknown,
): { valid: true; data: PublicAffiliateRegistrationData } | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Dados do cadastro inválidos.' };
  }
  const body = raw as Record<string, unknown>;
  const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const rawWhatsapp = typeof body.whatsapp === 'string' ? body.whatsapp.trim() : '';
  const whatsappDigits = rawWhatsapp.replace(/\D/g, '');
  const city = typeof body.city === 'string' ? body.city.trim().replace(/\s+/g, ' ') : '';
  const pixKey = typeof body.pixKey === 'string' ? body.pixKey.trim() : '';
  const preferredCode = typeof body.preferredCode === 'string' ? body.preferredCode.trim() : '';
  const referralCode = slugifyAffiliateCode(preferredCode, name);

  if (name.length < 3 || name.length > 100) {
    return { valid: false, error: 'Informe seu nome completo (mínimo de 3 caracteres).' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
    return { valid: false, error: 'Informe um e-mail válido.' };
  }
  if (whatsappDigits.length < 10 || whatsappDigits.length > 13) {
    return { valid: false, error: 'Informe um WhatsApp válido com DDD (ex: 11999998888).' };
  }
  if (city.length < 2 || city.length > 80) {
    return { valid: false, error: 'Informe sua cidade e estado.' };
  }
  if (pixKey.length < 4 || pixKey.length > 140) {
    return { valid: false, error: 'Informe uma chave PIX válida para recebimento das comissões.' };
  }
  if (preferredCode.length > 0 && preferredCode.replace(/[^a-zA-Z0-9_-]/g, '').length < 3) {
    return {
      valid: false,
      error: 'O código personalizado precisa ter pelo menos 3 letras ou números.',
    };
  }
  if (referralCode.length < 3) {
    return { valid: false, error: 'Escolha um código de indicação com ao menos 3 caracteres.' };
  }

  return {
    valid: true,
    data: {
      name,
      email,
      whatsapp: whatsappDigits,
      city,
      pixKey,
      referralCode,
    },
  };
}
