import type { AgentTeamMember, TenantPlatformConfig } from './agentPlatform';
import {
  getAgentMascotPreset,
  pickNextAvailableMascotPreset,
} from './agentMascots.js';

export type CreatorToolCategoryId =
  | 'catalog'
  | 'address'
  | 'payment'
  | 'calendar'
  | 'sources';

export interface CreatorToolOption {
  id: string;
  name: string;
  description: string;
  badgeText: string;
}

export interface CreatorToolCategory {
  id: CreatorToolCategoryId;
  title: string;
  subtitle: string;
  defaultOptionId: string;
  keywords: string[];
  defaultChipLabel: string;
  options: CreatorToolOption[];
}

export const CREATOR_TOOL_CATEGORIES: Record<CreatorToolCategoryId, CreatorToolCategory> = {
  catalog: {
    id: 'catalog',
    title: 'Catálogo de Produtos',
    subtitle: 'detectado',
    defaultOptionId: 'native_catalog',
    defaultChipLabel: 'P 30, M 50 e G 70',
    keywords: [
      'p 30, m 50 e g 70',
      'tamanhos de pizza',
      'cardápio',
      'cardapio',
      'catálogo',
      'catalogo',
      'produtos',
      'preços',
      'precos',
      'planos',
      'procedimentos',
      'serviços',
      'servicos',
      'cotas',
      'imóveis',
      'imoveis',
    ],
    options: [
      {
        id: 'native_catalog',
        name: 'Sistema de Catálogo',
        description: 'Catálogo nativo com preços e descrições',
        badgeText: 'Sistema de Catálogo',
      },
      {
        id: 'whatsapp_catalog',
        name: 'WhatsApp Business',
        description: 'Sincronização direta com o catálogo do WhatsApp Business',
        badgeText: 'Catálogo WhatsApp',
      },
      {
        id: 'shopify',
        name: 'Shopify',
        description: 'Integração com catálogo Shopify em tempo real',
        badgeText: 'Shopify',
      },
      {
        id: 'woocommerce',
        name: 'WooCommerce',
        description: 'Sincronização com loja WooCommerce',
        badgeText: 'WooCommerce',
      },
    ],
  },
  address: {
    id: 'address',
    title: 'Coleta de Endereço',
    subtitle: 'detectado',
    defaultOptionId: 'whatsapp_location',
    defaultChipLabel: 'endereço',
    keywords: [
      'endereço',
      'endereco',
      'localização',
      'localizacao',
      'entrega',
      'cep',
      'bairro',
      'região',
      'regiao',
    ],
    options: [
      {
        id: 'whatsapp_location',
        name: 'WhatsApp Localização',
        description: 'Coleta automática do pino de localização do WhatsApp',
        badgeText: 'WhatsApp Localização',
      },
      {
        id: 'correios_api',
        name: 'Correios API',
        description: 'Consulta automática de CEP via API dos Correios',
        badgeText: 'Correios API',
      },
      {
        id: 'manual_address',
        name: 'Manual',
        description: 'Digitação manual do endereço completo na conversa',
        badgeText: 'Endereço Manual',
      },
    ],
  },
  payment: {
    id: 'payment',
    title: 'Cobrança e Pagamento',
    subtitle: 'detectado',
    defaultOptionId: 'mercado_pago',
    defaultChipLabel: 'mercado pago',
    keywords: [
      'mercado pago',
      'mercadopago',
      'pix',
      'pagamento',
      'cobre',
      'cobrança',
      'cobranca',
      'sinal',
      'honorários',
      'honorarios',
      'mensalidade',
      'boleto',
    ],
    options: [
      {
        id: 'mercado_pago',
        name: 'Mercado Pago',
        description: 'Pagamentos PIX instantâneos e confirmação em tempo real',
        badgeText: 'Mercado Pago',
      },
      {
        id: 'native_pix',
        name: 'PIX Copia e Cola Nativo',
        description: 'Geração imediata de QR Code PIX e conciliação via webhook',
        badgeText: 'PIX Instantâneo',
      },
      {
        id: 'stripe',
        name: 'Stripe Checkout',
        description: 'Links de pagamento por cartão de crédito e recorrência',
        badgeText: 'Stripe Checkout',
      },
    ],
  },
  calendar: {
    id: 'calendar',
    title: 'Agenda e Compromissos',
    subtitle: 'detectado',
    defaultOptionId: 'google_calendar',
    defaultChipLabel: 'marque na minha agenda',
    keywords: [
      'marque na minha agenda',
      'minha agenda',
      'agenda',
      'agendar',
      'agende',
      'agendamento',
      'consulta',
      'reunião',
      'reuniao',
      'avaliação',
      'avaliacao',
      'horário',
      'horario',
      'visita',
    ],
    options: [
      {
        id: 'google_calendar',
        name: 'Google Calendar',
        description: 'Agendamentos automáticos e lembretes inteligentes no WhatsApp',
        badgeText: 'Google Calendar',
      },
      {
        id: 'crm_schedule',
        name: 'Agenda Nativa CRM',
        description: 'Reserva de horários direta no funil de atendimento',
        badgeText: 'Agenda CRM',
      },
    ],
  },
  sources: {
    id: 'sources',
    title: 'Fontes da Empresa',
    subtitle: 'detectado',
    defaultOptionId: 'web_scanner',
    defaultChipLabel: 'site e fontes da empresa',
    keywords: [
      'site',
      'instagram',
      'redes sociais',
      'fontes da empresa',
      'documentos',
      'pdf',
      'tabela',
      'faq',
    ],
    options: [
      {
        id: 'web_scanner',
        name: 'Varredura Web & Redes Sociais',
        description: 'Lê automaticamente o site oficial, Instagram e FAQ da empresa',
        badgeText: 'Site & Redes IA',
      },
      {
        id: 'knowledge_docs',
        name: 'Documentos, PDFs & Tabelas',
        description: 'Consulta contratos, tabelas de preços e manuais enviados',
        badgeText: 'Base de PDFs',
      },
    ],
  },
};

export interface CreatorNichePreset {
  id: string;
  label: string;
  iconName: string;
  colorHex: string;
  agentName: string;
  role: string;
  promptText: string;
  chipOverrides: Partial<Record<CreatorToolCategoryId, string>>;
}

export const CREATOR_NICHE_PRESETS: CreatorNichePreset[] = [
  {
    id: 'restaurante',
    label: 'Restaurante',
    iconName: 'UtensilsCrossed',
    colorHex: '#ec4899',
    agentName: 'Atendente da Pizzaria & Delivery',
    role: 'Recepção de Pedidos, Cardápio e Entrega',
    promptText:
      'Crie um agente para minha pizzaria que ofereça nossos tamanhos de pizza P 30, M 50 e G 70, colete o endereço da pessoa, cobre com mercado pago e marque na minha agenda para eu saber que o pedido foi completo.',
    chipOverrides: {
      catalog: 'P 30, M 50 e G 70',
      address: 'endereço',
      payment: 'mercado pago',
      calendar: 'marque na minha agenda',
    },
  },
  {
    id: 'barbearia',
    label: 'Barbearia',
    iconName: 'Scissors',
    colorHex: '#f97316',
    agentName: 'Recepcionista da Barbearia',
    role: 'Agendamento de Cortes, Barba e Planos',
    promptText:
      'Crie um agente para minha barbearia que apresente nossos serviços de corte, barba e combo VIP, consulte horários disponíveis e marque na minha agenda, envie a localização e cobre sinal via mercado pago.',
    chipOverrides: {
      catalog: 'corte, barba e combo VIP',
      calendar: 'marque na minha agenda',
      address: 'localização',
      payment: 'mercado pago',
    },
  },
  {
    id: 'loja',
    label: 'Loja',
    iconName: 'ShoppingBag',
    colorHex: '#3b82f6',
    agentName: 'Bia Consultora de Vendas',
    role: 'Atendimento de Catálogo, Estoque e Fechamento',
    promptText:
      'Crie um agente para minha loja que apresente nosso catálogo de produtos com fotos e preços, calcule a entrega pelo endereço do cliente, gere cobrança no mercado pago e marque na minha agenda a retirada ou envio.',
    chipOverrides: {
      catalog: 'catálogo de produtos',
      address: 'endereço',
      payment: 'mercado pago',
      calendar: 'marque na minha agenda',
    },
  },
  {
    id: 'ecommerce',
    label: 'E-commerce',
    iconName: 'Store',
    colorHex: '#a855f7',
    agentName: 'Especialista E-commerce 24h',
    role: 'Conversão de Carrinho, Rastreio e PIX',
    promptText:
      'Crie um agente para meu e-commerce que sincronize os produtos e preços do site, valide o endereço e CEP de entrega, envie link de pagamento mercado pago ou PIX e marque na minha agenda os pedidos prioritários.',
    chipOverrides: {
      catalog: 'produtos e preços',
      address: 'endereço e CEP',
      payment: 'mercado pago',
      calendar: 'marque na minha agenda',
    },
  },
  {
    id: 'imobiliaria',
    label: 'Imobiliária',
    iconName: 'Home',
    colorHex: '#10b981',
    agentName: 'Consultor Imobiliário IA',
    role: 'Qualificação de Compradores e Agendamento de Visitas',
    promptText:
      'Crie um agente para minha imobiliária que apresente os imóveis disponíveis por faixa de valor, filtre pelo endereço e bairro desejado, marque na minha agenda a visita com o corretor e envie reserva via mercado pago.',
    chipOverrides: {
      catalog: 'imóveis disponíveis',
      address: 'endereço e bairro',
      calendar: 'marque na minha agenda',
      payment: 'mercado pago',
    },
  },
  {
    id: 'consultorio',
    label: 'Consultório',
    iconName: 'HeartPulse',
    colorHex: '#ef4444',
    agentName: 'Secretária Virtual da Clínica',
    role: 'Triagem Acolhedora, Agendamento e Confirmação',
    promptText:
      'Crie um agente para meu consultório odontológico e médico que explique os procedimentos e avaliações, envie o endereço da clínica com estacionamento, marque na minha agenda a consulta e confirme sinal via mercado pago.',
    chipOverrides: {
      catalog: 'procedimentos e avaliações',
      address: 'endereço da clínica',
      calendar: 'marque na minha agenda',
      payment: 'mercado pago',
    },
  },
  {
    id: 'escola',
    label: 'Escola',
    iconName: 'GraduationCap',
    colorHex: '#eab308',
    agentName: 'Orientador de Matrículas IA',
    role: 'Apresentação de Cursos, Bolsas e Matrícula',
    promptText:
      'Crie um agente para nossa escola que apresente o catálogo de cursos e mensalidades, colete o endereço do aluno para matrícula, gere a taxa de inscrição pelo mercado pago e marque na minha agenda a aula experimental.',
    chipOverrides: {
      catalog: 'catálogo de cursos',
      address: 'endereço do aluno',
      payment: 'mercado pago',
      calendar: 'marque na minha agenda',
    },
  },
  {
    id: 'advocacia',
    label: 'Advocacia',
    iconName: 'Scale',
    colorHex: '#6366f1',
    agentName: 'Assistente de Triagem Jurídica',
    role: 'Acolhimento Ético, Coleta de Documentos e Agenda',
    promptText:
      'Crie um agente para meu escritório de advocacia que faça a triagem inicial por área dos nossos serviços jurídicos, colete o endereço e documentos do cliente, marque na minha agenda a reunião com o advogado e envie honorários de consulta via mercado pago.',
    chipOverrides: {
      catalog: 'serviços jurídicos',
      address: 'endereço e documentos',
      calendar: 'marque na minha agenda',
      payment: 'mercado pago',
    },
  },
  {
    id: 'cafeteria',
    label: 'Cafeteria',
    iconName: 'Coffee',
    colorHex: '#f59e0b',
    agentName: 'Atendente da Cafeteria',
    role: 'Cardápio de Cafés Especiais, Combos e Delivery',
    promptText:
      'Crie um agente para minha cafeteria que mostre o cardápio de cafés, doces e combos, confirme o endereço de entrega, receba o pagamento via mercado pago e marque na minha agenda encomendas para eventos.',
    chipOverrides: {
      catalog: 'cardápio de cafés',
      address: 'endereço',
      payment: 'mercado pago',
      calendar: 'marque na minha agenda',
    },
  },
  {
    id: 'academia',
    label: 'Academia',
    iconName: 'Dumbbell',
    colorHex: '#14b8a6',
    agentName: 'Consultor Fitness IA',
    role: 'Planos de Treino, Aula Experimental e Matrícula',
    promptText:
      'Crie um agente para minha academia que apresente nossos planos mensais e anuais, envie o endereço da unidade mais próxima, cobre a matrícula com mercado pago e marque na minha agenda a avaliação física.',
    chipOverrides: {
      catalog: 'planos mensais e anuais',
      address: 'endereço da unidade',
      payment: 'mercado pago',
      calendar: 'marque na minha agenda',
    },
  },
  {
    id: 'design',
    label: 'Design & Agência',
    iconName: 'Sparkles',
    colorHex: '#d946ef',
    agentName: 'Produtor Executivo IA',
    role: 'Briefing de Projetos, Portfólio e Orçamentos',
    promptText:
      'Crie um agente para nosso estúdio de design que apresente nossos pacotes e serviços criativos, colete o briefing e endereço comercial do cliente, gere o sinal do projeto via mercado pago e marque na minha agenda a reunião de alinhamento.',
    chipOverrides: {
      catalog: 'pacotes e serviços',
      address: 'endereço comercial',
      payment: 'mercado pago',
      calendar: 'marque na minha agenda',
    },
  },
];

export interface DetectedPromptTool {
  categoryId: CreatorToolCategoryId;
  categoryTitle: string;
  chipLabel: string;
  selectedOption: CreatorToolOption;
  allOptions: CreatorToolOption[];
}

export function detectPromptTools(
  promptText: string,
  selectedOptionByCategory: Partial<Record<CreatorToolCategoryId, string>> = {},
  chipOverrides: Partial<Record<CreatorToolCategoryId, string>> = {}
): DetectedPromptTool[] {
  const normalized = promptText.toLowerCase();
  const detected: DetectedPromptTool[] = [];

  (Object.keys(CREATOR_TOOL_CATEGORIES) as CreatorToolCategoryId[]).forEach((catId) => {
    const category = CREATOR_TOOL_CATEGORIES[catId];
    const overrideLabel = chipOverrides[catId];
    let matchedKeyword: string | undefined;

    if (overrideLabel && normalized.includes(overrideLabel.toLowerCase())) {
      matchedKeyword = overrideLabel;
    } else {
      matchedKeyword = category.keywords.find((kw) => normalized.includes(kw.toLowerCase()));
    }

    if (matchedKeyword) {
      const chosenId = selectedOptionByCategory[catId] || category.defaultOptionId;
      const selectedOption =
        category.options.find((o) => o.id === chosenId) || category.options[0];
      detected.push({
        categoryId: catId,
        categoryTitle: category.title,
        chipLabel: overrideLabel || matchedKeyword,
        selectedOption,
        allOptions: category.options,
      });
    }
  });

  // Always ensure at least catalog, payment, and calendar are available if prompt is non-empty
  if (promptText.trim().length > 0 && detected.length === 0) {
    (['catalog', 'payment', 'calendar'] as CreatorToolCategoryId[]).forEach((catId) => {
      const category = CREATOR_TOOL_CATEGORIES[catId];
      const chosenId = selectedOptionByCategory[catId] || category.defaultOptionId;
      const selectedOption =
        category.options.find((o) => o.id === chosenId) || category.options[0];
      detected.push({
        categoryId: catId,
        categoryTitle: category.title,
        chipLabel: category.defaultChipLabel,
        selectedOption,
        allOptions: category.options,
      });
    });
  }

  return detected;
}

export interface PromptSegment {
  type: 'text' | 'chip';
  text: string;
  tool?: DetectedPromptTool;
}

/**
 * Splits a conversational prompt into plain text and highlighted green tool chips
 * just like the interactive prompt editor in online-demo.mp4!
 */
export function segmentPromptWithToolChips(
  promptText: string,
  detectedTools: DetectedPromptTool[]
): PromptSegment[] {
  if (!promptText) return [];
  let segments: PromptSegment[] = [{ type: 'text', text: promptText }];

  for (const tool of detectedTools) {
    const needle = tool.chipLabel.toLowerCase();
    if (!needle) continue;
    const nextSegments: PromptSegment[] = [];
    let matchedOnce = false;

    for (const seg of segments) {
      if (seg.type !== 'text' || matchedOnce) {
        nextSegments.push(seg);
        continue;
      }
      const lower = seg.text.toLowerCase();
      const idx = lower.indexOf(needle);
      if (idx === -1) {
        nextSegments.push(seg);
        continue;
      }
      matchedOnce = true;
      if (idx > 0) {
        nextSegments.push({ type: 'text', text: seg.text.slice(0, idx) });
      }
      nextSegments.push({
        type: 'chip',
        text: seg.text.slice(idx, idx + tool.chipLabel.length),
        tool,
      });
      if (idx + tool.chipLabel.length < seg.text.length) {
        nextSegments.push({
          type: 'text',
          text: seg.text.slice(idx + tool.chipLabel.length),
        });
      }
    }
    segments = nextSegments;
  }

  return segments;
}

export interface SynthesizeAgentInput {
  companyName: string;
  agentName: string;
  role: string;
  promptText: string;
  websiteUrl?: string;
  instagramHandle?: string;
  mascotId?: string;
  selectedOptionByCategory?: Partial<Record<CreatorToolCategoryId, string>>;
  connectMercadoPago?: boolean;
  connectGoogleCalendar?: boolean;
  connectCompanySources?: boolean;
  existingConfig: TenantPlatformConfig;
}

export interface SynthesizeAgentResult {
  systemPrompt: string;
  newAgentMember: AgentTeamMember;
  platformConfigPatch: Partial<TenantPlatformConfig>;
  summaryBullets: string[];
}

export function synthesizeAgentFromCreator(
  input: SynthesizeAgentInput
): SynthesizeAgentResult {
  const cleanCompany = input.companyName.trim() || 'Minha Empresa';
  const cleanAgentName = input.agentName.trim() || `Assistente da ${cleanCompany}`;
  const cleanRole = input.role.trim() || 'Atendimento Comercial, Agenda e Fechamento';
  const cleanPrompt =
    input.promptText.trim() ||
    `Atenda os clientes da ${cleanCompany} no WhatsApp com cordialidade, tire dúvidas sobre nossos produtos e serviços, agende horários e envie cobranças PIX.`;

  const detected = detectPromptTools(cleanPrompt, input.selectedOptionByCategory);
  const toolLines = detected.map(
    (d) => `- ${d.categoryTitle}: utilizar ${d.selectedOption.name} (${d.selectedOption.description}).`
  );

  const sourcesLines: string[] = [];
  if (input.websiteUrl?.trim()) {
    sourcesLines.push(`- Site oficial conectado: ${input.websiteUrl.trim()}`);
  }
  if (input.instagramHandle?.trim()) {
    sourcesLines.push(`- Instagram conectado: ${input.instagramHandle.trim()}`);
  }
  if (input.connectMercadoPago !== false) {
    sourcesLines.push('- Pagamentos: Mercado Pago & PIX Instantâneo habilitados para cobrança e confirmação automática.');
  }
  if (input.connectGoogleCalendar !== false) {
    sourcesLines.push('- Agenda: Google Calendar sincronizado para agendamentos e lembretes automáticos no WhatsApp.');
  }

  const systemPrompt = [
    `Você é ${cleanAgentName}, responsável por ${cleanRole} na empresa ${cleanCompany}.`,
    '',
    'OBJETIVO E PAPEL DO AGENTE:',
    cleanPrompt,
    '',
    ...(toolLines.length > 0
      ? ['FERRAMENTAS E INTEGRAÇÕES ATIVAS:', ...toolLines, '']
      : []),
    ...(sourcesLines.length > 0
      ? ['FONTES DA EMPRESA E CONEXÕES:', ...sourcesLines, '']
      : []),
    'DIRETRIZES DE ATENDIMENTO NO WHATSAPP:',
    '- Responda de forma natural, humana, clara e objetiva, como em uma conversa real de WhatsApp.',
    '- Sempre conduza o cliente para o próximo passo (envio de catálogo, confirmação de endereço, agendamento ou pagamento PIX).',
    '- Se o cliente solicitar atendimento humano urgente, acione a transferência mantendo o resumo da conversa.',
  ].join('\n');

  const chosenMascot =
    getAgentMascotPreset(input.mascotId) ??
    pickNextAvailableMascotPreset(input.existingConfig.agentTeam, cleanAgentName);

  const newAgentMember: AgentTeamMember = {
    id: `agent_${Date.now()}`,
    name: cleanAgentName,
    role: cleanRole,
    objective: cleanPrompt.slice(0, 180),
    prompt: systemPrompt,
    handoffTriggers: ['atendente', 'humano', 'gerente', 'urgente'],
    isEntryAgent: true,
    enabled: true,
    mascotId: chosenMascot.id,
    mascotFaceSpec: chosenMascot.faceSpec,
  };

  const existingTeam = input.existingConfig.agentTeam.map((member) => ({
    ...member,
    isEntryAgent: false,
  }));

  const platformConfigPatch: Partial<TenantPlatformConfig> = {
    agentTeam: [newAgentMember, ...existingTeam],
    aiRuntime: {
      ...input.existingConfig.aiRuntime,
      enableWebSearch: input.connectCompanySources !== false ? true : input.existingConfig.aiRuntime.enableWebSearch,
      enableFileSearch: true,
    },
    calendar: {
      ...input.existingConfig.calendar,
      connected: input.connectGoogleCalendar !== false ? true : input.existingConfig.calendar.connected,
      whatsappReminderEnabled: true,
    },
  };

  const summaryBullets = [
    `Agente "${cleanAgentName}" configurado como recepção principal (${cleanRole})`,
    ...detected.map((d) => `${d.categoryTitle}: ${d.selectedOption.name}`),
    ...(input.connectGoogleCalendar !== false ? ['Google Calendar ativo com lembretes no WhatsApp'] : []),
    ...(input.connectMercadoPago !== false ? ['Mercado Pago & PIX instantâneo conectados'] : []),
  ];

  return {
    systemPrompt,
    newAgentMember,
    platformConfigPatch,
    summaryBullets,
  };
}
