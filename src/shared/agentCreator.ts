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

export type AgentCreatorActivationMode = 'replace_entry' | 'add_specialist';

export const MAX_AGENT_TEAM_SIZE = 12;

export interface SynthesizeAgentInput {
  companyName: string;
  agentName: string;
  role: string;
  promptText: string;
  websiteUrl?: string;
  instagramHandle?: string;
  mascotId?: string;
  chipOverrides?: Partial<Record<CreatorToolCategoryId, string>>;
  selectedOptionByCategory?: Partial<Record<CreatorToolCategoryId, string>>;
  connectMercadoPago?: boolean;
  connectGoogleCalendar?: boolean;
  connectCompanySources?: boolean;
  activationMode?: AgentCreatorActivationMode;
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
  const activationMode: AgentCreatorActivationMode =
    input.activationMode === 'add_specialist' ? 'add_specialist' : 'replace_entry';

  const detected = detectPromptTools(
    cleanPrompt,
    input.selectedOptionByCategory,
    input.chipOverrides
  );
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

  const isEntry =
    activationMode === 'replace_entry' || input.existingConfig.agentTeam.length === 0;

  const newAgentMember: AgentTeamMember = {
    id: `agent_${Date.now()}`,
    name: cleanAgentName,
    role: cleanRole,
    objective: cleanPrompt.slice(0, 180),
    prompt: systemPrompt,
    handoffTriggers: ['atendente', 'humano', 'gerente', 'urgente'],
    isEntryAgent: isEntry,
    enabled: true,
    mascotId: chosenMascot.id,
    mascotFaceSpec: chosenMascot.faceSpec,
  };

  const existingTeam =
    activationMode === 'replace_entry'
      ? input.existingConfig.agentTeam.map((member) => ({
          ...member,
          isEntryAgent: false,
        }))
      : input.existingConfig.agentTeam.map((member) => ({ ...member }));

  const nextTeam =
    activationMode === 'replace_entry'
      ? [newAgentMember, ...existingTeam]
      : [...existingTeam, newAgentMember];

  const platformConfigPatch: Partial<TenantPlatformConfig> = {
    agentTeam: nextTeam.slice(0, MAX_AGENT_TEAM_SIZE),
    aiRuntime: {
      ...input.existingConfig.aiRuntime,
      enableWebSearch:
        input.connectCompanySources !== false
          ? true
          : input.existingConfig.aiRuntime.enableWebSearch,
      enableFileSearch: true,
    },
    calendar: {
      ...input.existingConfig.calendar,
      connected:
        input.connectGoogleCalendar !== false
          ? true
          : input.existingConfig.calendar.connected,
      whatsappReminderEnabled: true,
    },
  };

  const summaryBullets = [
    isEntry
      ? `Agente "${cleanAgentName}" configurado como recepção principal (${cleanRole})`
      : `Agente "${cleanAgentName}" adicionado como especialista (${cleanRole})`,
    ...detected.map((d) => `${d.categoryTitle}: ${d.selectedOption.name}`),
    ...(input.connectGoogleCalendar !== false
      ? ['Google Calendar ativo com lembretes no WhatsApp']
      : []),
    ...(input.connectMercadoPago !== false
      ? ['Mercado Pago & PIX instantâneo conectados']
      : []),
  ];

  return {
    systemPrompt,
    newAgentMember,
    platformConfigPatch,
    summaryBullets,
  };
}

// --- Preset Segments, Search/Filters, Validation & Summary Helpers ---

export type CreatorPresetSegment = 'all' | 'retail' | 'services' | 'health_edu' | 'b2b';

export interface CreatorPresetSegmentMeta {
  id: CreatorPresetSegment;
  label: string;
}

export const CREATOR_PRESET_SEGMENTS: CreatorPresetSegmentMeta[] = [
  { id: 'all', label: 'Todos' },
  { id: 'retail', label: 'Varejo & Delivery' },
  { id: 'services', label: 'Serviços & Agenda' },
  { id: 'health_edu', label: 'Saúde & Educação' },
  { id: 'b2b', label: 'B2B & Digital' },
];

const PRESET_SEGMENT_MAP: Record<string, Exclude<CreatorPresetSegment, 'all'>> = {
  restaurante: 'retail',
  loja: 'retail',
  ecommerce: 'retail',
  cafeteria: 'retail',
  barbearia: 'services',
  imobiliaria: 'services',
  academia: 'services',
  consultorio: 'health_edu',
  escola: 'health_edu',
  advocacia: 'b2b',
  design: 'b2b',
};

export function getCreatorPresetSegment(
  presetId: string
): Exclude<CreatorPresetSegment, 'all'> {
  return PRESET_SEGMENT_MAP[presetId] ?? 'services';
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function filterCreatorPresets(
  presets: CreatorNichePreset[],
  options: { query?: string; segment?: CreatorPresetSegment } = {}
): CreatorNichePreset[] {
  const segment = options.segment ?? 'all';
  const query = normalizeSearchText(options.query ?? '');

  return presets.filter((preset) => {
    if (segment !== 'all' && getCreatorPresetSegment(preset.id) !== segment) {
      return false;
    }
    if (!query) return true;
    const haystack = normalizeSearchText(
      [
        preset.label,
        preset.agentName,
        preset.role,
        preset.promptText,
        ...Object.values(preset.chipOverrides).filter(Boolean),
      ].join(' ')
    );
    return haystack.includes(query);
  });
}

function stripControlChars(raw: string, maxLen: number): string {
  return raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function isDisallowedPrivateHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}

export function normalizeCreatorWebsiteUrl(
  raw: string
): { ok: true; url: string } | { ok: false; error: string } {
  const cleaned = stripControlChars(raw, 260);
  if (!cleaned) return { ok: true, url: '' };

  if (/^(javascript|data|vbscript|file):/i.test(cleaned)) {
    return { ok: false, error: 'URL inválida: use um endereço http:// ou https://.' };
  }

  const candidate = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, error: 'Informe um site válido (ex: https://suaempresa.com.br).' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'O site deve usar protocolo http:// ou https://.' };
  }
  if (!parsed.hostname || !parsed.hostname.includes('.') || isDisallowedPrivateHostname(parsed.hostname)) {
    return { ok: false, error: 'Informe um domínio público válido (ex: suaempresa.com.br).' };
  }

  return { ok: true, url: parsed.toString() };
}

export function normalizeCreatorInstagramHandle(
  raw: string
): { ok: true; handle: string } | { ok: false; error: string } {
  const cleaned = stripControlChars(raw, 120);
  if (!cleaned) return { ok: true, handle: '' };

  if (/^(javascript|data|vbscript):/i.test(cleaned)) {
    return { ok: false, error: 'Informe um @perfil válido do Instagram.' };
  }

  const strippedUrl = cleaned
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
    .replace(/[/?#].*$/, '')
    .replace(/^@+/, '')
    .trim();

  if (!strippedUrl || !/^[a-zA-Z0-9._]{2,40}$/.test(strippedUrl)) {
    return {
      ok: false,
      error: 'Instagram inválido: use apenas letras, números, ponto ou underline (ex: @suaempresa).',
    };
  }

  return { ok: true, handle: `@${strippedUrl}` };
}

export interface AgentCreatorValidationInput {
  agentName: unknown;
  role: unknown;
  promptText: unknown;
  websiteUrl?: unknown;
  instagramHandle?: unknown;
  mascotId?: unknown;
  activationMode?: unknown;
  selectedOptionByCategory?: unknown;
  chipOverrides?: unknown;
  connectMercadoPago?: unknown;
  connectGoogleCalendar?: unknown;
  connectCompanySources?: unknown;
  currentTeamSize?: number;
}

export interface ValidatedAgentCreatorPayload {
  agentName: string;
  role: string;
  promptText: string;
  websiteUrl: string;
  instagramHandle: string;
  mascotId?: string;
  activationMode: AgentCreatorActivationMode;
  selectedOptionByCategory: Partial<Record<CreatorToolCategoryId, string>>;
  chipOverrides: Partial<Record<CreatorToolCategoryId, string>>;
  connectMercadoPago: boolean;
  connectGoogleCalendar: boolean;
  connectCompanySources: boolean;
}

export function validateAgentCreatorInput(
  input: AgentCreatorValidationInput
):
  | { ok: true; value: ValidatedAgentCreatorPayload }
  | { ok: false; error: string; field?: 'agentName' | 'role' | 'promptText' | 'websiteUrl' | 'instagramHandle' | 'team' } {
  if (
    typeof input.currentTeamSize === 'number' &&
    input.currentTeamSize >= MAX_AGENT_TEAM_SIZE
  ) {
    return {
      ok: false,
      field: 'team',
      error: `Limite máximo de ${MAX_AGENT_TEAM_SIZE} agentes na equipe atingido. Remova um agente antes de criar outro.`,
    };
  }

  const agentName = stripControlChars(
    typeof input.agentName === 'string' ? input.agentName : '',
    80
  );
  if (agentName.length < 2) {
    return {
      ok: false,
      field: 'agentName',
      error: 'Informe um nome para o agente (mínimo 2 caracteres).',
    };
  }

  const role = stripControlChars(typeof input.role === 'string' ? input.role : '', 120);
  if (role.length < 3) {
    return {
      ok: false,
      field: 'role',
      error: 'Informe o papel do agente na empresa (mínimo 3 caracteres).',
    };
  }

  const promptText = stripControlChars(
    typeof input.promptText === 'string' ? input.promptText : '',
    2000
  );
  if (promptText.length < 15) {
    return {
      ok: false,
      field: 'promptText',
      error: 'Descreva melhor como o agente deve atuar (mínimo 15 caracteres).',
    };
  }

  const webCheck = normalizeCreatorWebsiteUrl(
    typeof input.websiteUrl === 'string' ? input.websiteUrl : ''
  );
  if (!webCheck.ok) {
    return { ok: false, field: 'websiteUrl', error: webCheck.error };
  }

  const igCheck = normalizeCreatorInstagramHandle(
    typeof input.instagramHandle === 'string' ? input.instagramHandle : ''
  );
  if (!igCheck.ok) {
    return { ok: false, field: 'instagramHandle', error: igCheck.error };
  }

  const validCategoryIds = Object.keys(CREATOR_TOOL_CATEGORIES) as CreatorToolCategoryId[];
  const selectedOptionByCategory: Partial<Record<CreatorToolCategoryId, string>> = {};
  if (
    input.selectedOptionByCategory &&
    typeof input.selectedOptionByCategory === 'object' &&
    !Array.isArray(input.selectedOptionByCategory)
  ) {
    const rawMap = input.selectedOptionByCategory as Record<string, unknown>;
    for (const catId of validCategoryIds) {
      const candidate = rawMap[catId];
      if (typeof candidate === 'string') {
        const exists = CREATOR_TOOL_CATEGORIES[catId].options.some(
          (o) => o.id === candidate
        );
        if (exists) selectedOptionByCategory[catId] = candidate;
      }
    }
  }

  const chipOverrides: Partial<Record<CreatorToolCategoryId, string>> = {};
  if (
    input.chipOverrides &&
    typeof input.chipOverrides === 'object' &&
    !Array.isArray(input.chipOverrides)
  ) {
    const rawChips = input.chipOverrides as Record<string, unknown>;
    for (const catId of validCategoryIds) {
      const candidate = rawChips[catId];
      if (typeof candidate === 'string') {
        const cleanChip = stripControlChars(candidate, 80);
        if (cleanChip) chipOverrides[catId] = cleanChip;
      }
    }
  }

  const mascotId =
    typeof input.mascotId === 'string' && getAgentMascotPreset(input.mascotId)
      ? input.mascotId
      : undefined;

  const activationMode: AgentCreatorActivationMode =
    input.activationMode === 'add_specialist' ? 'add_specialist' : 'replace_entry';

  return {
    ok: true,
    value: {
      agentName,
      role,
      promptText,
      websiteUrl: webCheck.url,
      instagramHandle: igCheck.handle,
      mascotId,
      activationMode,
      selectedOptionByCategory,
      chipOverrides,
      connectMercadoPago: input.connectMercadoPago !== false,
      connectGoogleCalendar: input.connectGoogleCalendar !== false,
      connectCompanySources: input.connectCompanySources !== false,
    },
  };
}

export interface AgentCreatorSummaryMetrics {
  readinessScore: number;
  detectedToolCount: number;
  connectedIntegrationsCount: number;
  totalIntegrationsCount: number;
  activeTeamCount: number;
  totalTeamCount: number;
  hasEntryAgent: boolean;
  entryAgentName: string | null;
  hasUniqueMascot: boolean;
  promptWordCount: number;
  hasCompanySources: boolean;
  teamLimitReached: boolean;
}

export function computeAgentCreatorSummary(params: {
  agentName: string;
  role: string;
  promptText: string;
  websiteUrl: string;
  instagramHandle: string;
  detectedToolCount: number;
  mpConnected: boolean;
  gcalConnected: boolean;
  sourcesConnected: boolean;
  selectedMascotId: string;
  usedTeamMascotIds: string[];
  agentTeam: AgentTeamMember[];
}): AgentCreatorSummaryMetrics {
  const promptWords = params.promptText.trim()
    ? params.promptText.trim().split(/\s+/).filter(Boolean).length
    : 0;
  const hasCompanySources = Boolean(
    params.websiteUrl.trim() || params.instagramHandle.trim() || params.sourcesConnected
  );
  const connectedIntegrationsCount =
    (params.mpConnected ? 1 : 0) +
    (params.gcalConnected ? 1 : 0) +
    (params.sourcesConnected ? 1 : 0);

  let score = 0;
  if (params.agentName.trim().length >= 2) score += 15;
  if (params.role.trim().length >= 3) score += 15;
  if (promptWords >= 8) score += 20;
  else if (promptWords >= 3) score += 10;
  if (params.detectedToolCount >= 3) score += 20;
  else if (params.detectedToolCount >= 1) score += 10;
  score += Math.min(20, connectedIntegrationsCount * 7);
  if (hasCompanySources) score += 10;

  const entryAgent = params.agentTeam.find((a) => a.isEntryAgent) ?? null;
  const activeTeamCount = params.agentTeam.filter((a) => a.enabled).length;

  return {
    readinessScore: Math.min(100, score),
    detectedToolCount: params.detectedToolCount,
    connectedIntegrationsCount,
    totalIntegrationsCount: 3,
    activeTeamCount,
    totalTeamCount: params.agentTeam.length,
    hasEntryAgent: Boolean(entryAgent),
    entryAgentName: entryAgent?.name ?? null,
    hasUniqueMascot: !params.usedTeamMascotIds.includes(params.selectedMascotId),
    promptWordCount: promptWords,
    hasCompanySources,
    teamLimitReached: params.agentTeam.length >= MAX_AGENT_TEAM_SIZE,
  };
}

export interface SimpleCatalogItem {
  id: string;
  name: string;
  price: string;
}

/**
 * Parses compact catalog phrases like "P 30, M 50 e G 70" into editable Name/Price rows
 * matching Frame 8 of online-demo.mp4.
 */
export function parseCatalogChipItems(chipLabel: string): SimpleCatalogItem[] {
  const cleaned = chipLabel.trim();
  if (!cleaned) {
    return [
      { id: 'item-1', name: 'P', price: '30' },
      { id: 'item-2', name: 'M', price: '50' },
      { id: 'item-3', name: 'G', price: '70' },
    ];
  }

  const parts = cleaned
    .split(/\s*(?:,|;|\be\b)\s*/i)
    .map((p) => p.trim())
    .filter(Boolean);

  const items: SimpleCatalogItem[] = [];
  parts.forEach((part, idx) => {
    const priceMatch = part.match(/^(.*?)\s*(?:R\$\s*)?(\d+(?:[.,]\d{1,2})?)\s*$/i);
    if (priceMatch && priceMatch[1].trim()) {
      items.push({
        id: `item-${idx + 1}`,
        name: priceMatch[1].trim(),
        price: priceMatch[2].replace(',', '.'),
      });
    } else {
      items.push({
        id: `item-${idx + 1}`,
        name: part,
        price: '',
      });
    }
  });

  return items.length > 0
    ? items
    : [{ id: 'item-1', name: cleaned, price: '' }];
}

export function formatCatalogChipItems(items: SimpleCatalogItem[]): string {
  const valid = items
    .map((item) => ({
      name: item.name.trim(),
      price: item.price.trim().replace(/^R\$\s*/i, ''),
    }))
    .filter((item) => item.name.length > 0);

  if (valid.length === 0) return '';

  const formatted = valid.map((item) => (item.price ? `${item.name} ${item.price}` : item.name));
  if (formatted.length === 1) return formatted[0];
  if (formatted.length === 2) return `${formatted[0]} e ${formatted[1]}`;
  return `${formatted.slice(0, -1).join(', ')} e ${formatted[formatted.length - 1]}`;
}

export function replaceChipLabelInPrompt(
  promptText: string,
  oldLabel: string,
  newLabel: string
): string {
  const next = newLabel.trim();
  if (!oldLabel || !next) return promptText;
  const idx = promptText.toLowerCase().indexOf(oldLabel.toLowerCase());
  if (idx === -1) return promptText;
  return promptText.slice(0, idx) + next + promptText.slice(idx + oldLabel.length);
}

export function deriveSimpleModeAgentMeta(
  promptText: string,
  companyName: string,
  selectedPreset?: CreatorNichePreset | null
): { agentName: string; role: string } {
  if (selectedPreset) {
    return {
      agentName: selectedPreset.agentName,
      role: selectedPreset.role,
    };
  }
  const lower = promptText.toLowerCase();
  const matched = CREATOR_NICHE_PRESETS.find((preset) => {
    if (lower.includes(preset.label.toLowerCase())) return true;
    if (preset.id === 'restaurante' && /pizz|lanch|hamburg|delivery|card[aá]pio/.test(lower)) return true;
    if (preset.id === 'consultorio' && /cl[ií]nica|dent|m[eé]dic|odonto|paciente/.test(lower)) return true;
    if (preset.id === 'barbearia' && /barb|corte|sal[aã]o|cabelo/.test(lower)) return true;
    if (preset.id === 'imobiliaria' && /im[oó]v|apart|casa|alug/.test(lower)) return true;
    if (preset.id === 'advocacia' && /advog|jur[ií]d|processo|direito/.test(lower)) return true;
    return false;
  });

  if (matched) {
    return { agentName: matched.agentName, role: matched.role };
  }

  const cleanCompany = companyName.trim() || 'Minha Empresa';
  return {
    agentName: `Assistente ${cleanCompany}`,
    role: 'Atendimento Inteligente no WhatsApp',
  };
}

