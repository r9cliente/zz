import { normalizeWhatsAppDigits, type Lead } from './consortium.js';
import type { TtsVoiceName, TtsVoiceTone } from './consortium.js';
import type { NichePreset } from './niches.js';
import { validatePublicCrawlUrl } from './tenantKnowledge.js';
import type { WhatsAppMessageTemplate } from './messageTemplates.js';
import {
  createDefaultBroadcastCampaignsForNiche,
  type BroadcastCampaign,
} from './broadcastCampaigns.js';
import { getAgentMascotPreset } from './agentMascots.js';
import {
  createDefaultExternalStockConfig,
  type ExternalStockConnectorConfig,
} from './externalStockApi.js';
import type { CustomLeadField, LeadCollectionGlobalRules } from './customLeadFields.js';
import {
  isAgentActiveBySchedule,
  type AgentScheduleWindow,
  type AgentVersionSnapshot,
} from './agentVersioningAndSchedule.js';

export type HumanPauseDuration = '1h' | '6h' | '12h' | '24h' | '48h' | '72h' | 'permanent';

export const HUMAN_PAUSE_OPTIONS: Array<{ value: HumanPauseDuration; label: string; hours: number | null }> = [
  { value: '1h', label: '1 hora', hours: 1 },
  { value: '6h', label: '6 horas', hours: 6 },
  { value: '12h', label: '12 horas', hours: 12 },
  { value: '24h', label: '24 horas', hours: 24 },
  { value: '48h', label: '48 horas', hours: 48 },
  { value: '72h', label: '72 horas', hours: 72 },
  { value: 'permanent', label: 'Permanente (até reativar manualmente)', hours: null },
];

export const SUPPORTED_TIMEZONES: string[] = [
  'America/Sao_Paulo',
  'America/Manaus',
  'America/Cuiaba',
  'America/Fortaleza',
  'America/Belem',
  'America/Bahia',
  'America/Rio_Branco',
  'America/Noronha',
  'America/Buenos_Aires',
  'America/Santiago',
  'America/Montevideo',
  'America/Bogota',
  'America/Lima',
  'America/Mexico_City',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'Europe/Lisbon',
  'Europe/London',
  'Europe/Madrid',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Rome',
  'Europe/Amsterdam',
  'Europe/Zurich',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
  'Africa/Johannesburg',
];

export interface TrainingQaItem {
  id: string;
  question: string;
  suggestedAnswer: string;
  category: string;
  confidence: number;
  status: 'pending' | 'approved' | 'dismissed';
  sourceLeadName?: string;
  createdAt: string;
  updatedAt?: string;
  enabled?: boolean;
}

export interface AgentTeamMember {
  id: string;
  name: string;
  role: string;
  objective: string;
  prompt: string;
  promptEnabled?: boolean;
  handoffTriggers: string[];
  handoffTargetId?: string;
  isEntryAgent: boolean;
  enabled: boolean;
  mascotId?: string;
  mascotFaceSpec?: string;
  speechTone?: TtsVoiceTone;
  ttsVoice?: TtsVoiceName;
  ttsSpeed?: number;
  speechStyleNote?: string;
  schedule?: AgentScheduleWindow;
}

export interface CustomFunnelStage {
  id: string;
  name: string;
  color: string;
  aiHint: string;
  order: number;
}

export interface HumanHandoffConfig {
  pauseOnHumanRequest: boolean;
  pauseDuration: HumanPauseDuration;
  includeConversationSummary: boolean;
  alertWhatsAppNumber: string;
  alertOnCriticalErrors: boolean;
  customRules: string;
  disableOnManualOutbound: boolean;
}

export interface NumberFilterConfig {
  mode: 'all' | 'only_respond' | 'never_respond';
  onlyRespondList: string[];
  neverRespondList: string[];
}

export interface GroupPostSchedule {
  id: string;
  groupName: string;
  groupJid: string;
  message: string;
  cronExpression: string;
  enabled: boolean;
  lastSentAt?: string;
}

export interface GroupAutomationConfig {
  respondOnMention: boolean;
  mentionKeywords: string[];
  bypassOnlyRespondForMentions: boolean;
  scheduledPosts: GroupPostSchedule[];
}

export interface AdvancedAiRuntimeConfig {
  selectedModel: string;
  gptVerbosity: 'low' | 'medium' | 'high';
  gptReasoning: 'none' | 'minimal' | 'medium' | 'high';
  geminiThinkingLevel: 'minimal' | 'low' | 'medium' | 'high';
  geminiMediaResolution: 'low' | 'medium' | 'high';
  enableWebSearch: boolean;
  enableFileSearch: boolean;
  cancelOnNewMessage: boolean;
  singleMessageMode: boolean;
  markMessagesAsRead: boolean;
  includeContactName: boolean;
  audioAsTool: boolean;
  separateLinksFromAudio: boolean;
  disableLinkPreview?: boolean;
  systemPromptEnabled?: boolean;
  conversationPace?: 'muito_rapido' | 'rapido' | 'normal' | 'lento' | 'humanizado' | 'personalizado';
  responseDelaySec: number;
  timezone: string;
}

export interface CalendarMeetingRecord {
  id: string;
  leadId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  title: string;
  dateIso: string;
  timeSlot: string;
  meetingLink: string;
  status: 'agendada' | 'lembrete_enviado' | 'concluida' | 'cancelada';
  reminderSentAt?: string;
}

export interface GoogleCalendarConfig {
  connected: boolean;
  calendarEmail: string;
  customEventTitle: string;
  confirmationMessage: string;
  requireCustomerEmail: boolean;
  whatsappReminderEnabled: boolean;
  reminderMinutesBefore: number;
  workingHoursStart: string;
  workingHoursEnd: string;
  slotDurationMinutes: number;
  events: CalendarMeetingRecord[];
}

export interface ExternalToolIntegration {
  id: string;
  name: string;
  description: string;
  method: 'GET' | 'POST';
  url: string;
  enabled: boolean;
  lastTestedAt?: string;
  lastStatus?: 'ok' | 'error';
}

export interface ClaudeMcpConfig {
  enabled: boolean;
  tokenMasked: string;
  allowedTools: Array<
    'list_conversations' | 'read_messages' | 'send_reply' | 'toggle_ai_pause' | 'update_agent_prompt'
  >;
  lastUsedAt?: string;
  callsCount: number;
}

export interface StageFollowUpRule {
  enabled: boolean;
  delayHours: number;
  template: string;
}

export interface FollowUpHistoryItem {
  id: string;
  leadId: string;
  leadName: string;
  sessionId: string;
  message: string;
  sentAt: string;
  status: 'sent' | 'error';
  stage?: string;
  triggerType?: 'manual' | 'stage_auto' | 'bulk';
  errorMessage?: string;
}

export interface FollowUpConfig {
  enabled: boolean;
  stalledThresholdHours: number;
  maxAttempts: number;
  quietHoursStart: string;
  quietHoursEnd: string;
  strategyPrompt: string;
  slaWarningMinutes?: number;
  slaCriticalMinutes?: number;
  bulkCooldownMinutes?: number;
  stageRules?: Partial<Record<'novo' | 'qualificado' | 'simulacao' | 'proposta', StageFollowUpRule>>;
  history: FollowUpHistoryItem[];
}

export interface TenantPlatformConfig {
  trainingItems: TrainingQaItem[];
  agentTeam: AgentTeamMember[];
  customFunnel: CustomFunnelStage[];
  handoff: HumanHandoffConfig;
  numberFilters: NumberFilterConfig;
  groups: GroupAutomationConfig;
  aiRuntime: AdvancedAiRuntimeConfig;
  calendar: GoogleCalendarConfig;
  externalTools: ExternalToolIntegration[];
  mcp: ClaudeMcpConfig;
  followUp: FollowUpConfig;
  customMessageTemplates?: WhatsAppMessageTemplate[];
  broadcastCampaigns?: BroadcastCampaign[];
  externalStock?: ExternalStockConnectorConfig;
  customLeadFields?: CustomLeadField[];
  leadCollectionRules?: LeadCollectionGlobalRules;
  agentVersions?: AgentVersionSnapshot[];
}

export const FUNNEL_COLOR_PALETTE = [
  { id: 'slate', label: 'Ardósia', hex: '#64748b' },
  { id: 'sky', label: 'Azul', hex: '#0284c7' },
  { id: 'amber', label: 'Âmbar', hex: '#d97706' },
  { id: 'violet', label: 'Violeta', hex: '#7c3aed' },
  { id: 'emerald', label: 'Esmeralda', hex: '#059669' },
  { id: 'rose', label: 'Rosa', hex: '#e11d48' },
  { id: 'teal', label: 'Turquesa', hex: '#0d9488' },
  { id: 'indigo', label: 'Índigo', hex: '#4f46e5' },
] as const;

export const SUPPORTED_MODEL_CATALOG = [
  { id: 'gemini-4-hydrogen', provider: 'gemini', label: 'Gemini 4 Hydrogen (Multimodal Recomendado)' },
  { id: 'gemini-3-pro', provider: 'gemini', label: 'Gemini 3 Pro (Thinking + Media Resolution)' },
  { id: 'gemini-3.5-flash-lite', provider: 'gemini', label: 'Gemini 3.5 Flash Lite (Alta Velocidade)' },
  { id: 'gemini-2.5-flash', provider: 'gemini', label: 'Gemini 2.5 Flash' },
  { id: 'gpt-5.4', provider: 'openai', label: 'GPT-5.4 (OpenAI Mais Recente)' },
  { id: 'gpt-5.1', provider: 'openai', label: 'GPT-5.1 (Verbosidade + Reasoning)' },
  { id: 'gpt-5', provider: 'openai', label: 'GPT-5 (Chat Completions / Responses)' },
  { id: 'gpt-4.1-mini', provider: 'openai', label: 'GPT-4.1 Mini (Custo-benefício)' },
  { id: 'claude-sonnet-4-20250514', provider: 'anthropic', label: 'Claude Sonnet 4 (Consultivo + MCP)' },
] as const;

export function createDefaultPlatformConfig(
  niche: NichePreset,
  companyName: string,
  options?: { emptyData?: boolean },
): TenantPlatformConfig {
  const emptyData = Boolean(options?.emptyData);
  const todayIso = new Date().toISOString().slice(0, 10);
  const stages: CustomFunnelStage[] = [
    {
      id: 'novo',
      name: niche.stageLabels.novo,
      color: '#64748b',
      aiHint: 'Mover quando o contato iniciar a conversa ou pedir primeiras informações.',
      order: 0,
    },
    {
      id: 'qualificado',
      name: niche.stageLabels.qualificado,
      color: '#0284c7',
      aiHint: 'Mover quando o lead informar necessidade, orçamento ou categoria de interesse.',
      order: 1,
    },
    {
      id: 'simulacao',
      name: niche.stageLabels.simulacao,
      color: '#d97706',
      aiHint: 'Mover após enviar simulação, orçamento ou item ranqueado do catálogo.',
      order: 2,
    },
    {
      id: 'proposta',
      name: niche.stageLabels.proposta,
      color: '#7c3aed',
      aiHint: 'Mover quando o lead pedir fechamento, card PNG, agendamento ou link PIX.',
      order: 3,
    },
    {
      id: 'fechado',
      name: niche.stageLabels.fechado,
      color: '#059669',
      aiHint: 'Mover após confirmação de pagamento PIX ou aprovação final do cliente.',
      order: 4,
    },
  ];

  const defaultTrainingItems: TrainingQaItem[] =
    niche.id === 'advocacia'
      ? [
          {
            id: 'qa-adv-1',
            question: 'Posso enviar áudio e foto do meu CNIS ou rescisão para análise inicial?',
            suggestedAnswer: `Sim! Na ${companyName}, recebemos seu áudio e documentos com total sigilo profissional (OAB), organizamos os fatos principais e já reservamos sua consulta com o advogado especialista.`,
            category: 'Triagem Jurídica',
            confidence: 96,
            status: 'pending',
            sourceLeadName: 'Cláudia Peixoto',
            createdAt: new Date().toISOString(),
          },
          {
            id: 'qa-adv-2',
            question: 'Quanto custa a consulta jurídica e posso pagar via PIX?',
            suggestedAnswer:
              'Os honorários da consulta de diagnóstico são informados com transparência antes do agendamento e podem ser pagos via PIX com confirmação instantânea e envio imediato do link da reunião.',
            category: 'Honorários & PIX',
            confidence: 94,
            status: 'pending',
            sourceLeadName: 'Lead Recente',
            createdAt: new Date().toISOString(),
          },
          {
            id: 'qa-adv-3',
            question: 'Vocês atendem clientes de outras cidades por videochamada?',
            suggestedAnswer:
              'Sim, realizamos consultas online em todo o Brasil via Google Meet com lembrete automático no WhatsApp antes da reunião.',
            category: 'Atendimento Online',
            confidence: 93,
            status: 'approved',
            createdAt: new Date().toISOString(),
          },
        ]
      : niche.id === 'clinica'
        ? [
            {
              id: 'qa-dent-1',
              question: 'Qual o valor do implante ou alinhador invisível?',
              suggestedAnswer: `Na ${companyName}, realizamos uma avaliação acolhedora com escaneamento digital para montar o plano exato para o seu sorriso e apresentar todas as opções de parcelamento com clareza.`,
              category: 'Avaliação & Planos',
              confidence: 96,
              status: 'pending',
              sourceLeadName: 'Juliana Vasconcelos',
              createdAt: new Date().toISOString(),
            },
            {
              id: 'qa-dent-2',
              question: 'Posso mandar a foto da minha radiografia panorâmica antes da consulta?',
              suggestedAnswer:
                'Pode sim! Envie a foto aqui pelo WhatsApp que já deixamos anexada no seu prontuário para agilizar sua avaliação presencial com o dentista.',
              category: 'Exames & Prontuário',
              confidence: 95,
              status: 'pending',
              sourceLeadName: 'Roberto Tavares',
              createdAt: new Date().toISOString(),
            },
            {
              id: 'qa-dent-3',
              question: 'Vocês enviam lembrete antes da consulta para eu não esquecer?',
              suggestedAnswer:
                'Sim! Enviamos lembrete automático aqui no WhatsApp com o horário e endereço da clínica antes da sua consulta e também avisamos no retorno semestral de prevenção.',
              category: 'Agenda & Lembretes',
              confidence: 92,
              status: 'approved',
              createdAt: new Date().toISOString(),
            },
          ]
        : [
            {
              id: 'qa-1',
              question: `Vocês enviam orçamento e catálogo de ${niche.name} direto no WhatsApp?`,
              suggestedAnswer: `Sim! Na ${companyName}, enviamos catálogo, valores e condições atualizadas em card visual direto pelo WhatsApp em minutos.`,
              category: 'Atendimento',
              confidence: 92,
              status: 'pending',
              sourceLeadName: 'Lead Recente',
              createdAt: new Date().toISOString(),
            },
            {
              id: 'qa-2',
              question: 'Posso pagar a entrada ou contratação via PIX com confirmação na hora?',
              suggestedAnswer:
                'Sim, aceitamos PIX com confirmação instantânea por webhook e emissão imediata do comprovante.',
              category: 'Pagamentos',
              confidence: 95,
              status: 'pending',
              sourceLeadName: 'Lead Recente',
              createdAt: new Date().toISOString(),
            },
            {
              id: 'qa-3',
              question: 'Vocês atendem fora do horário comercial ou por áudio?',
              suggestedAnswer:
                'Nosso assistente responde 24 horas por texto e áudio, e agenda retorno prioritário com especialista quando necessário.',
              category: 'Horários',
              confidence: 89,
              status: 'approved',
              createdAt: new Date().toISOString(),
            },
          ];

  const defaultTeam = buildDefaultAgentTeamForNiche(niche, companyName);
  const cleanEntryAgent: AgentTeamMember = defaultTeam[0]
    ? {
        ...defaultTeam[0],
        name: `Assistente ${companyName}`,
        isEntryAgent: true,
        enabled: true,
      }
    : {
        id: 'agent-entry',
        name: `Assistente ${companyName}`,
        role: 'Atendimento Comercial',
        objective: `Atender os clientes da ${companyName} no WhatsApp de forma clara e objetiva.`,
        prompt: niche.systemPrompt,
        handoffTriggers: ['atendente', 'humano', 'gerente'],
        isEntryAgent: true,
        enabled: true,
      };

  return {
    trainingItems: emptyData ? [] : defaultTrainingItems,
    agentTeam: emptyData ? [cleanEntryAgent] : defaultTeam,
    customFunnel: stages,
    handoff: {
      pauseOnHumanRequest: true,
      pauseDuration: '24h',
      includeConversationSummary: true,
      alertWhatsAppNumber: '',
      alertOnCriticalErrors: true,
      customRules:
        'Transferir para atendimento humano quando o lead solicitar negociação de desconto acima da tabela, reclamar de cobrança ou pedir ligação imediata.',
      disableOnManualOutbound: false,
    },
    numberFilters: {
      mode: 'all',
      onlyRespondList: [],
      neverRespondList: [],
    },
    groups: {
      respondOnMention: false,
      mentionKeywords: ['@bot', '@ia', companyName.toLowerCase().split(' ')[0] || 'assistente'],
      bypassOnlyRespondForMentions: true,
      scheduledPosts: emptyData
        ? []
        : [
            {
              id: 'gpost-1',
              groupName: 'Grupo VIP Clientes',
              groupJid: '120363000000000000@g.us',
              message: `Bom dia! Condições atualizadas da ${companyName} disponíveis hoje. Responda @bot para simular agora.`,
              cronExpression: '0 9 * * 1-5',
              enabled: false,
            },
          ],
    },
    aiRuntime: {
      selectedModel: 'gemini-4-hydrogen',
      gptVerbosity: 'medium',
      gptReasoning: 'minimal',
      geminiThinkingLevel: 'medium',
      geminiMediaResolution: 'medium',
      enableWebSearch: true,
      enableFileSearch: true,
      cancelOnNewMessage: true,
      singleMessageMode: false,
      markMessagesAsRead: true,
      includeContactName: true,
      audioAsTool: true,
      separateLinksFromAudio: true,
      responseDelaySec: 2,
      timezone: 'America/Sao_Paulo',
    },
    calendar: {
      connected: !emptyData,
      calendarEmail: emptyData
        ? ''
        : `agenda@${companyName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'empresa'}.com.br`,
      customEventTitle: `Reunião Comercial — ${companyName}`,
      confirmationMessage:
        'Agendamento confirmado! Enviaremos um lembrete automático aqui no WhatsApp antes da reunião com o link da chamada.',
      requireCustomerEmail: false,
      whatsappReminderEnabled: true,
      reminderMinutesBefore: 30,
      workingHoursStart: '09:00',
      workingHoursEnd: '18:00',
      slotDurationMinutes: 30,
      events: emptyData
        ? []
        : [
            {
              id: 'cal-evt-1',
              customerName: 'Mariana Costa',
              customerPhone: '+55 11 98765-4321',
              customerEmail: 'mariana@exemplo.com.br',
              title: `Apresentação de Proposta — ${companyName}`,
              dateIso: todayIso,
              timeSlot: '14:30',
              meetingLink: 'https://meet.google.com/zap-demo-01',
              status: 'agendada',
            },
            {
              id: 'cal-evt-2',
              customerName: 'Carlos Henrique',
              customerPhone: '+55 11 97123-8899',
              title: `Alinhamento Comercial — ${companyName}`,
              dateIso: todayIso,
              timeSlot: '16:00',
              meetingLink: 'https://meet.google.com/zap-demo-02',
              status: 'lembrete_enviado',
              reminderSentAt: new Date().toISOString(),
            },
          ],
    },
    externalTools: emptyData
      ? []
      : [
          {
            id: 'tool-1',
            name: 'Consultar Disponibilidade / Tabela',
            description: 'Consulta disponibilidade e preço atualizado no ERP externo da empresa.',
            method: 'GET',
            url: 'https://api.exemplo-erp.com.br/v1/catalogo/disponibilidade',
            enabled: false,
          },
        ],
    mcp: {
      enabled: true,
      tokenMasked: 'mcp_live_••••7f9a',
      allowedTools: [
        'list_conversations',
        'read_messages',
        'send_reply',
        'toggle_ai_pause',
        'update_agent_prompt',
      ],
      callsCount: 0,
    },
    followUp: {
      enabled: true,
      stalledThresholdHours: 6,
      maxAttempts: 3,
      quietHoursStart: '21:00',
      quietHoursEnd: '08:00',
      strategyPrompt:
        'Retome conversas paradas de forma cordial, citando a última dúvida ou proposta enviada e oferecendo um próximo passo simples.',
      slaWarningMinutes: 15,
      slaCriticalMinutes: 60,
      bulkCooldownMinutes: 120,
      stageRules: {
        novo: {
          enabled: true,
          delayHours: 2,
          template:
            'Olá {{nome}}! Aqui é da {{empresa}}. Vi seu interesse em {{categoria}} ({{valor}}). Posso te passar as melhores opções ainda hoje?',
        },
        qualificado: {
          enabled: true,
          delayHours: 6,
          template:
            'Oi {{nome}}, tudo bem? Preparei condições personalizadas para {{categoria}} ({{valor}}) para avançarmos no seu atendimento. Qual o melhor horário para conversarmos?',
        },
        simulacao: {
          enabled: true,
          delayHours: 12,
          template:
            'Olá {{nome}}! Ficou alguma dúvida sobre os valores de {{valor}} em {{categoria}}? Consigo ajustar prazo ou entrada para caber no seu planejamento.',
        },
        proposta: {
          enabled: true,
          delayHours: 24,
          template:
            'Oi {{nome}}! Passando para validar se recebeu certinho nossa proposta de {{valor}} ({{categoria}}). Se aprovar hoje, já agilizo os próximos passos por aqui!',
        },
      },
      history: [],
    },
    broadcastCampaigns: emptyData ? [] : createDefaultBroadcastCampaignsForNiche(niche, companyName),
    externalStock: createDefaultExternalStockConfig(companyName),
  };
}

export function buildDefaultAgentTeamForNiche(
  niche: NichePreset,
  companyName: string,
): AgentTeamMember[] {
  const mascot = (id: string) => {
    const preset = getAgentMascotPreset(id);
    return preset ? { mascotId: preset.id, mascotFaceSpec: preset.faceSpec } : {};
  };

  if (niche.id === 'advocacia') {
    return [
      {
        id: 'agent-adv-triagem',
        name: 'Dra. Sofia · Triagem Jurídica OAB',
        role: 'Recepção Ética e Qualificação de Casos',
        objective: `Acolher novos clientes da ${companyName} com sobriedade e sigilo, identificar a área jurídica e coletar fatos iniciais.`,
        prompt: `Você é a assistente de triagem jurídica da ${companyName}. Responda com empatia, clareza e rigor ético (Provimento OAB 205/2021), sem prometer resultado de causa. Ouça áudios, identifique se o caso é Trabalhista, Previdenciário, Família/Cível ou Empresarial e conduza para envio de documentos ou consulta.`,
        handoffTriggers: ['cnis', 'ctps', 'documento', 'rescisão', 'intimação', 'contrato', 'pdf', 'foto'],
        handoffTargetId: 'agent-adv-docs',
        isEntryAgent: true,
        enabled: true,
        ...mascot('indigo'),
      },
      {
        id: 'agent-adv-docs',
        name: 'Dr. Rafael · Documentos & Viabilidade',
        role: 'Análise de CNIS, CTPS e Prints',
        objective: 'Receber documentos e fotos, listar comprovantes faltantes e preparar o dossiê para o advogado.',
        prompt: `Você organiza a documentação inicial na ${companyName}. Interprete fotos de CNIS, CTPS, TRCT, contratos ou intimações, confirme recebimento com sigilo, solicite eventuais documentos faltantes e encaminhe para agendamento da consulta.`,
        handoffTriggers: ['agendar', 'consulta', 'reunião', 'horário', 'pix', 'honorários', 'valor'],
        handoffTargetId: 'agent-adv-agenda',
        isEntryAgent: false,
        enabled: true,
        ...mascot('sky'),
      },
      {
        id: 'agent-adv-agenda',
        name: 'Clara · Agenda & Honorários PIX',
        role: 'Google Calendar e Cobrança de Consultas',
        objective: 'Agendar consultas online/presenciais, enviar lembrete no WhatsApp e cobrar consulta/sinal via PIX.',
        prompt: `Você gerencia a agenda de consultas e honorários iniciais da ${companyName}. Confirme data e horário disponíveis, emita link PIX quando aplicável e garanta lembrete no WhatsApp antes da reunião.`,
        handoffTriggers: ['falar com advogado', 'urgência', 'audiência hoje', 'reclamação'],
        handoffTargetId: undefined,
        isEntryAgent: false,
        enabled: true,
        ...mascot('violet'),
      },
    ];
  }

  if (niche.id === 'clinica') {
    return [
      {
        id: 'agent-dent-recepcao',
        name: 'Ana · Recepção Acolhedora CRO',
        role: 'Boas-vindas, Urgências e Triagem',
        objective: `Receber pacientes da ${companyName} em segundos, acolher casos de dor/urgência e receber exames/panorâmicas.`,
        prompt: `Você é a recepcionista acolhedora da ${companyName}. Responda com gentileza e ética (CRO), sem dar diagnóstico clínico fechado por mensagem. Ouça áudios, acolha urgências de dor de dente e receba fotos de radiografias panorâmicas para anexar ao prontuário.`,
        handoffTriggers: ['preço', 'valor', 'implante', 'alinhador', 'lente', 'clareamento', 'orçamento', 'parcela'],
        handoffTargetId: 'agent-dent-planos',
        isEntryAgent: true,
        enabled: true,
        ...mascot('teal'),
      },
      {
        id: 'agent-dent-planos',
        name: 'Bia · Planos de Tratamento',
        role: 'Implantes, Ortodontia e Estética Dental',
        objective: 'Converter perguntas de preço em avaliação presencial valorizando escaneamento 3D e atendimento humanizado.',
        prompt: `Você apresenta os diferenciais clínicos da ${companyName} (escaneamento 3D, conforto e planejamento individualizado) sem banalizar valores antes da avaliação presencial, conduzindo suavemente para a reserva do horário.`,
        handoffTriggers: ['agendar', 'horário', 'avaliação', 'remarcar', 'confirmar', 'pix'],
        handoffTargetId: 'agent-dent-agenda',
        isEntryAgent: false,
        enabled: true,
        ...mascot('rose'),
      },
      {
        id: 'agent-dent-agenda',
        name: 'Clara · Agenda Anti-Falta & Retorno',
        role: 'Confirmação de Cadeira e Retorno Semestral',
        objective: 'Agendar avaliações, enviar lembretes automáticos para zerar faltas e reativar retornos de 6 meses.',
        prompt: `Você cuida da agenda clínica da ${companyName}. Confirme dia e horário, envie lembrete automático antes da consulta para evitar faltas (no-show), facilite remarcações rápidas e convide pacientes para retorno preventivo semestral.`,
        handoffTriggers: ['dor forte', 'emergência', 'falar com dentista', 'cancelar'],
        handoffTargetId: undefined,
        isEntryAgent: false,
        enabled: true,
        ...mascot('emerald'),
      },
    ];
  }

  return [
    {
      id: 'agent-triagem',
      name: 'Bia · Triagem & Boas-vindas',
      role: 'Recepção e Qualificação',
      objective: `Receber novos contatos da ${companyName}, identificar perfil e direcionar para o especialista ideal.`,
      prompt: `Você é a recepcionista consultiva da ${companyName} (${niche.name}). Cumprimente pelo nome, entenda a necessidade principal e transfira para Vendas quando houver interesse em valores ou para Agendamento quando o cliente pedir reunião.`,
      handoffTriggers: ['preço', 'valor', 'simulação', 'orçamento', 'catálogo', 'pix', 'comprar'],
      handoffTargetId: 'agent-vendas',
      isEntryAgent: true,
      enabled: true,
      ...mascot('emerald'),
    },
    {
      id: 'agent-vendas',
      name: 'Lucas · Especialista Comercial',
      role: 'Propostas, Catálogo e Fechamento',
      objective: 'Apresentar itens ranqueados do catálogo, simular condições e enviar PIX.',
      prompt: `Você é especialista comercial da ${companyName}. Apresente valores claros, destaque os itens mais vendidos do catálogo e conduza para fechamento ou reunião.`,
      handoffTriggers: ['agendar', 'reunião', 'horário', 'visita', 'calendar', 'call'],
      handoffTargetId: 'agent-agenda',
      isEntryAgent: false,
      enabled: true,
      ...mascot('sky'),
    },
    {
      id: 'agent-agenda',
      name: 'Clara · Agenda & Pós-venda',
      role: 'Google Calendar e Suporte',
      objective: 'Verificar horários livres, confirmar reuniões e enviar lembretes no WhatsApp.',
      prompt: `Você cuida da agenda e pós-venda da ${companyName}. Confirme data, horário e envie lembrete com o link da chamada no WhatsApp.`,
      handoffTriggers: ['falar com humano', 'gerente', 'reclamação', 'cancelar'],
      handoffTargetId: undefined,
      isEntryAgent: false,
      enabled: true,
      ...mascot('violet'),
    },
  ];
}

/**
 * Separates HTTP/HTTPS URLs from spoken audio text so TTS speaks naturally
 * while links are delivered as clean separate text messages.
 */
export function extractLinksFromText(text: string): {
  spokenText: string;
  links: string[];
} {
  const urlRegex = /https?:\/\/[^\s<>()]+/gi;
  const rawMatches = text.match(urlRegex) ?? [];
  const cleanedLinks = Array.from(
    new Set(
      rawMatches.map((u) => u.replace(/[.,;:!?)]+$/, '').trim()).filter(Boolean),
    ),
  );
  const spokenText = text
    .replace(urlRegex, '')
    .replace(/\[([^\]]+)\]\(\s*\)/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { spokenText, links: cleanedLinks };
}

/**
 * Prevents broken markdown links like `[]()` or malformed empty anchors before WhatsApp delivery.
 */
export function sanitizeWhatsAppMarkdownLinks(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1: $2')
    .replace(/\[([^\]]*)\]\(\s*\)/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Evaluates 'Somente Responder' and 'Não Responder' number lists against incoming WhatsApp JID/phone.
 */
export function evaluateNumberFilter(
  phoneOrJid: string,
  filter: NumberFilterConfig,
  options?: { isGroupMention?: boolean; bypassOnlyRespondForMentions?: boolean },
): { allowed: boolean; reason: string } {
  if (options?.isGroupMention && options?.bypassOnlyRespondForMentions) {
    return { allowed: true, reason: 'Menção em grupo autorizada mesmo com filtro ativo.' };
  }

  const normalizedIncoming = normalizeWhatsAppDigits(phoneOrJid.split('@')[0] ?? phoneOrJid);
  if (!normalizedIncoming) {
    return { allowed: false, reason: 'Número de origem inválido.' };
  }

  const normalizeSet = (list: string[]) =>
    new Set(list.map((item) => normalizeWhatsAppDigits(item)).filter(Boolean));

  if (filter.mode === 'only_respond') {
    const allowedSet = normalizeSet(filter.onlyRespondList);
    if (allowedSet.has(normalizedIncoming)) {
      return { allowed: true, reason: 'Número autorizado na lista Somente Responder.' };
    }
    return { allowed: false, reason: 'Número fora da lista Somente Responder.' };
  }

  if (filter.mode === 'never_respond') {
    const blockedSet = normalizeSet(filter.neverRespondList);
    if (blockedSet.has(normalizedIncoming)) {
      return { allowed: false, reason: 'Número bloqueado na lista Não Responder.' };
    }
    return { allowed: true, reason: 'Número liberado (ausente na lista Não Responder).' };
  }

  return { allowed: true, reason: 'Filtro aberto para todos os números.' };
}

export function parseImportedNumbers(rawText: string): string[] {
  const tokens = rawText
    .split(/[\n,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  const unique = new Set<string>();
  for (const token of tokens) {
    const digits = normalizeWhatsAppDigits(token);
    if (digits.length >= 10 && digits.length <= 15) {
      unique.add(digits);
    }
  }
  return Array.from(unique);
}

export function shouldRespondInGroup(
  text: string,
  mentionedJids: string[] | undefined,
  botJid: string | undefined,
  config: GroupAutomationConfig,
): boolean {
  if (!config.respondOnMention) return false;
  if (botJid && Array.isArray(mentionedJids) && mentionedJids.length > 0) {
    const botDigits = normalizeWhatsAppDigits(botJid.split('@')[0]?.split(':')[0] ?? '');
    if (
      botDigits &&
      mentionedJids.some((m) => normalizeWhatsAppDigits(m.split('@')[0] ?? '') === botDigits)
    ) {
      return true;
    }
  }
  const lower = text.toLowerCase();
  return config.mentionKeywords
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean)
    .some((kw) => lower.includes(kw));
}

export function validateCronExpression(expr: string): boolean {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) return false;
  return parts.every((p) => /^(\*|\d+(-\d+)?(,\d+(-\d+)?)*)(\/\d+)?$/.test(p));
}

export function validateFunnelStages(
  stages: CustomFunnelStage[],
): { valid: true; stages: CustomFunnelStage[] } | { valid: false; error: string } {
  if (!Array.isArray(stages) || stages.length < 2 || stages.length > 10) {
    return { valid: false, error: 'O funil configurável deve possuir entre 2 e 10 etapas.' };
  }
  const normalized: CustomFunnelStage[] = [];
  const seenIds = new Set<string>();
  for (let i = 0; i < stages.length; i++) {
    const st = stages[i];
    const name = String(st?.name ?? '').trim();
    if (name.length < 2) {
      return { valid: false, error: `Informe um nome válido para a etapa ${i + 1}.` };
    }
    const id =
      String(st?.id ?? '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '') || `etapa_${i + 1}`;
    const safeId = seenIds.has(id) ? `${id}_${i + 1}` : id;
    seenIds.add(safeId);
    const color = /^#[0-9a-fA-F]{6}$/.test(String(st?.color ?? '')) ? st.color : '#059669';
    normalized.push({
      id: safeId,
      name: name.slice(0, 40),
      color,
      aiHint: String(st?.aiHint ?? '').trim().slice(0, 240),
      order: i,
    });
  }
  return { valid: true, stages: normalized };
}

export function validateExternalToolInput(input: {
  name?: string;
  description?: string;
  method?: string;
  url?: string;
}): { valid: true; data: Omit<ExternalToolIntegration, 'id' | 'enabled'> } | { valid: false; error: string } {
  const name = String(input.name ?? '').trim();
  if (name.length < 2) {
    return { valid: false, error: 'Informe o nome da integração externa (mínimo 2 caracteres).' };
  }
  const description = String(input.description ?? '').trim();
  if (description.length < 5) {
    return { valid: false, error: 'Descreva quando a IA deve chamar esta integração externa.' };
  }
  const method: 'GET' | 'POST' = input.method === 'POST' ? 'POST' : 'GET';
  const urlCheck = validatePublicCrawlUrl(String(input.url ?? ''));
  if (!urlCheck.valid) {
    return { valid: false, error: urlCheck.error };
  }
  if (!urlCheck.normalizedUrl.startsWith('https://')) {
    return { valid: false, error: 'Por segurança, integrações externas exigem URL HTTPS pública.' };
  }
  return {
    valid: true,
    data: {
      name: name.slice(0, 60),
      description: description.slice(0, 240),
      method,
      url: urlCheck.normalizedUrl,
    },
  };
}

export interface StalledLeadCandidate {
  leadId: string;
  leadName: string;
  phone: string;
  stage: Lead['stage'];
  aiPaused: boolean;
  lastMessageSender: 'cliente' | 'ia' | 'corretor' | 'none';
  lastMessagePreview: string;
  lastInteraction: string;
  idleLabel: string;
  priority: 'alta' | 'media';
  draftMessage: string;
}

export function buildFollowUpDraft(lead: Lead, companyName: string): string {
  const firstName = lead.name.trim().split(' ')[0] || 'tudo bem';
  const publicMsgs = lead.messages.filter((m) => !m.isInternalNote);
  const lastClientMsg = [...publicMsgs].reverse().find((m) => m.sender === 'cliente');
  if (lead.stage === 'proposta') {
    return `Oi ${firstName}, tudo bem? Passando para saber se conseguiu avaliar a proposta da ${companyName}. Se preferir, posso reenviar o link PIX ou ajustar o prazo por aqui.`;
  }
  if (lead.stage === 'simulacao') {
    return `Olá ${firstName}! Vi que deixamos sua simulação de ${lead.category} em aberto. Quer que eu teste outra parcela ou tire alguma dúvida rápida?`;
  }
  if (lastClientMsg) {
    const snippet = lastClientMsg.text.slice(0, 55).replace(/\s+$/, '');
    return `Oi ${firstName}! Retomando nossa conversa sobre "${snippet}${lastClientMsg.text.length > 55 ? '...' : ''}". Posso te ajudar a dar sequência hoje?`;
  }
  return `Olá ${firstName}, aqui é da ${companyName}! Vi que ficamos sem finalizar seu atendimento. Ainda faz sentido conversarmos sobre ${lead.category}?`;
}

export function detectStalledLeads(
  leads: Lead[],
  companyName: string,
  sentLeadIds: Set<string> = new Set(),
): StalledLeadCandidate[] {
  const candidates: StalledLeadCandidate[] = [];
  for (const lead of leads) {
    if (lead.stage === 'fechado') continue;
    const publicMsgs = lead.messages.filter((m) => !m.isInternalNote);
    const last = publicMsgs[publicMsgs.length - 1];
    const lastSender = last?.sender ?? 'none';
    const isStalled =
      !last ||
      lastSender === 'ia' ||
      lastSender === 'corretor' ||
      /ontem|dia|h|atrás/i.test(lead.lastInteraction) ||
      !sentLeadIds.has(lead.id);

    if (!isStalled) continue;

    const priority: 'alta' | 'media' =
      lead.stage === 'proposta' || lead.stage === 'simulacao' || lastSender === 'cliente'
        ? 'alta'
        : 'media';

    candidates.push({
      leadId: lead.id,
      leadName: lead.name,
      phone: lead.phone,
      stage: lead.stage,
      aiPaused: lead.aiPaused,
      lastMessageSender: lastSender,
      lastMessagePreview: last?.text?.slice(0, 95) || 'Sem mensagens registradas ainda.',
      lastInteraction: lead.lastInteraction,
      idleLabel: sentLeadIds.has(lead.id) ? 'Follow-up já enviado' : `Parado · ${lead.lastInteraction}`,
      priority,
      draftMessage: buildFollowUpDraft(lead, companyName),
    });
  }

  return candidates.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority === 'alta' ? -1 : 1;
    return a.leadName.localeCompare(b.leadName);
  });
}

export interface AiDashboardMetrics {
  autonomyPercent: number;
  aiMessagesCount: number;
  humanMessagesCount: number;
  pendingAttentionCount: number;
  approvedKnowledgeCount: number;
  pendingTrainingCount: number;
  weeklyAutonomySeries: Array<{ label: string; percent: number }>;
  peakHours: Array<{ hourLabel: string; count: number }>;
}

export function computeAiAutonomyMetrics(
  leads: Lead[],
  trainingItems: TrainingQaItem[],
): AiDashboardMetrics {
  let aiMessagesCount = 0;
  let humanMessagesCount = 0;
  let pendingAttentionCount = 0;

  const hourBuckets = new Map<number, number>();
  for (const h of [8, 10, 12, 14, 16, 18, 20]) {
    hourBuckets.set(h, 0);
  }

  for (const lead of leads) {
    const publicMsgs = lead.messages.filter((m) => !m.isInternalNote);
    if (lead.aiPaused) pendingAttentionCount += 1;
    const last = publicMsgs[publicMsgs.length - 1];
    if (last?.sender === 'cliente' && !lead.aiPaused) {
      pendingAttentionCount += 1;
    }

    for (const msg of publicMsgs) {
      if (msg.sender === 'ia') aiMessagesCount += 1;
      if (msg.sender === 'corretor') humanMessagesCount += 1;
      const match = msg.timestamp.match(/^(\d{1,2}):(\d{2})/);
      if (match) {
        const hour = Number(match[1]);
        const bucket = [8, 10, 12, 14, 16, 18, 20].reduce((prev, curr) =>
          Math.abs(curr - hour) < Math.abs(prev - hour) ? curr : prev,
        );
        hourBuckets.set(bucket, (hourBuckets.get(bucket) ?? 0) + 1);
      }
    }
  }

  const totalOutbound = aiMessagesCount + humanMessagesCount;
  const approvedKnowledgeCount = trainingItems.filter(
    (t) => t.status === 'approved' && t.enabled !== false,
  ).length;
  const pendingTrainingCount = trainingItems.filter(
    (t) => t.status === 'pending' && t.enabled !== false,
  ).length;

  const rawRatio = totalOutbound > 0 ? Math.round((aiMessagesCount / totalOutbound) * 100) : 78;
  const autonomyPercent = Math.min(98, Math.max(35, rawRatio + Math.min(8, approvedKnowledgeCount * 2)));

  const weeklyAutonomySeries = [
    { label: 'Sem 1', percent: Math.max(40, autonomyPercent - 16) },
    { label: 'Sem 2', percent: Math.max(45, autonomyPercent - 12) },
    { label: 'Sem 3', percent: Math.max(50, autonomyPercent - 9) },
    { label: 'Sem 4', percent: Math.max(55, autonomyPercent - 5) },
    { label: 'Sem 5', percent: Math.max(60, autonomyPercent - 2) },
    { label: 'Agora', percent: autonomyPercent },
  ];

  const peakHours = [8, 10, 12, 14, 16, 18, 20].map((h) => ({
    hourLabel: `${String(h).padStart(2, '0')}h`,
    count: (hourBuckets.get(h) ?? 0) + (h === 10 || h === 14 || h === 16 ? 3 : 1),
  }));

  return {
    autonomyPercent,
    aiMessagesCount,
    humanMessagesCount,
    pendingAttentionCount,
    approvedKnowledgeCount,
    pendingTrainingCount,
    weeklyAutonomySeries,
    peakHours,
  };
}

export type InboundRichMessageSummary = {
  mediaType: 'text' | 'image' | 'audio' | 'sticker' | 'location' | 'contact' | 'video' | 'document' | 'poll';
  normalizedText: string;
};

/**
 * Normalizes extended WhatsApp message payloads (sticker, location, contact, video, document, poll)
 * so the AI understands every message type without replying "mensagem não suportada".
 */
export function normalizeExtendedWhatsAppMessage(content: Record<string, unknown>): InboundRichMessageSummary | null {
  if (!content || typeof content !== 'object') return null;

  if (content.stickerMessage) {
    return {
      mediaType: 'sticker',
      normalizedText: '[Figurinha recebida no WhatsApp — reaja de forma simpática e continue a conversa]',
    };
  }

  if (content.locationMessage && typeof content.locationMessage === 'object') {
    const loc = content.locationMessage as Record<string, unknown>;
    const name = String(loc.name ?? loc.address ?? '').trim();
    const lat = loc.degreesLatitude;
    const lng = loc.degreesLongitude;
    return {
      mediaType: 'location',
      normalizedText: name
        ? `[Localização compartilhada: ${name} (${lat ?? ''}, ${lng ?? ''})]`
        : `[Localização compartilhada no WhatsApp: lat ${lat ?? '?'}, lng ${lng ?? '?'}]`,
    };
  }

  if (content.contactMessage && typeof content.contactMessage === 'object') {
    const contact = content.contactMessage as Record<string, unknown>;
    const displayName = String(contact.displayName ?? 'Contato').trim();
    return {
      mediaType: 'contact',
      normalizedText: `[Contato compartilhado via vCard: ${displayName}]`,
    };
  }

  if (content.videoMessage && typeof content.videoMessage === 'object') {
    const vid = content.videoMessage as Record<string, unknown>;
    const caption = String(vid.caption ?? '').trim();
    return {
      mediaType: 'video',
      normalizedText: caption
        ? `[Vídeo recebido com legenda: "${caption}"]`
        : '[Vídeo recebido no WhatsApp]',
    };
  }

  if (content.documentMessage && typeof content.documentMessage === 'object') {
    const doc = content.documentMessage as Record<string, unknown>;
    const fileName = String(doc.fileName ?? 'documento').trim();
    const caption = String(doc.caption ?? '').trim();
    return {
      mediaType: 'document',
      normalizedText: caption
        ? `[Arquivo recebido: ${fileName} — "${caption}"]`
        : `[Arquivo recebido no WhatsApp: ${fileName}]`,
    };
  }

  const pollObj = (content.pollCreationMessage ||
    content.pollCreationMessageV2 ||
    content.pollCreationMessageV3) as Record<string, unknown> | undefined;
  if (pollObj && typeof pollObj === 'object') {
    const title = String(pollObj.name ?? 'Enquete').trim();
    const opts = Array.isArray(pollObj.options)
      ? pollObj.options
          .map((o) => String((o as Record<string, unknown>)?.optionName ?? '').trim())
          .filter(Boolean)
      : [];
    return {
      mediaType: 'poll',
      normalizedText: opts.length
        ? `[Enquete recebida: "${title}" — opções: ${opts.join(', ')}]`
        : `[Enquete recebida: "${title}"]`,
    };
  }

  return null;
}

export function buildHumanAlertSummary(lead: Lead, reason: string): string {
  const publicMsgs = lead.messages.filter((m) => !m.isInternalNote);
  const lastTwo = publicMsgs
    .slice(-2)
    .map((m) => `${m.sender === 'cliente' ? 'Cliente' : 'Bot'}: ${m.text}`)
    .join(' | ');
  const raw = `${lead.name} (${lead.stage}) — ${reason}. ${lastTwo}`.replace(/\s+/g, ' ').trim();
  return raw.length <= 200 ? raw : `${raw.slice(0, 197)}...`;
}

export interface AgentSandboxResult {
  reply: string;
  activeAgentName: string;
  handoffTriggered: boolean;
  handoffReason?: string;
  mascotMood: 'happy' | 'thinking' | 'speaking' | 'alert';
  suggestedStage?: string;
  separatedLinks: string[];
}

function normalizeForIntentMatch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function findMatchingFunnelStage(
  funnel: CustomFunnelStage[],
  pattern: RegExp,
): string | undefined {
  return funnel.find((stage) => pattern.test(normalizeForIntentMatch(stage.name)))?.name;
}

export function resolveSuggestedFunnelStage(
  message: string,
  funnel: CustomFunnelStage[],
): string | undefined {
  if (!funnel.length) return undefined;
  const normalized = normalizeForIntentMatch(message);
  const isReceipt =
    /comprovante|\.pdf\b|\bpdf\b|anexo|anexei|enviei.*(arquivo|foto|imagem|doc|recibo)|paguei|pix feito/.test(
      normalized,
    );
  if (isReceipt) {
    return (
      findMatchingFunnelStage(funnel, /pago|confirmad|fechad|aprovad|concluid|ganho/) ??
      findMatchingFunnelStage(funnel, /pix|pagam|cobranc|aguardando/)
    );
  }
  if (/pix|fechar|contratar|pagar/.test(normalized)) {
    return (
      findMatchingFunnelStage(funnel, /pix|pagam|cobranc|checkout|fecham|fechad/) ??
      funnel[Math.min(3, funnel.length - 1)]?.name
    );
  }
  if (/preco|valor|simula|orcamento|catalogo|produto|plano/.test(normalized)) {
    return (
      findMatchingFunnelStage(funnel, /proposta|orcament|catalogo|produto|escolha|negoci|apresent/) ??
      funnel[Math.min(2, funnel.length - 1)]?.name
    );
  }
  if (/horario|agendar|reuniao|marcar|visita|consulta|calendar|\bcall\b/.test(normalized)) {
    return findMatchingFunnelStage(funnel, /agenda|reuniao|horario|visita|consulta|marcad|\bcall\b/);
  }
  return undefined;
}

export function simulateAgentSandboxReply(params: {
  message: string;
  systemPrompt: string;
  companyName: string;
  team: AgentTeamMember[];
  funnel: CustomFunnelStage[];
  handoff: HumanHandoffConfig;
  trainingItems: TrainingQaItem[];
  separateLinksFromAudio: boolean;
  now?: Date;
  timezone?: string;
}): AgentSandboxResult {
  const lower = params.message.toLowerCase();
  const normalized = normalizeForIntentMatch(params.message);
  const enabledTeam = params.team.filter((a) =>
    isAgentActiveBySchedule(a, params.now ?? new Date(), params.timezone || 'America/Sao_Paulo'),
  );
  const entryAgent = enabledTeam.find((a) => a.isEntryAgent) ?? enabledTeam[0];

  // Check custom handoff keywords
  const needsHuman =
    /falar com humano|atendente|gerente|reclama|cancelar|desconto especial|ligar/.test(lower);
  if (needsHuman) {
    return {
      reply: params.handoff.pauseOnHumanRequest
        ? `Entendi! Já acionei um especialista da ${params.companyName} para continuar seu atendimento aqui mesmo. A IA ficará pausada por ${params.handoff.pauseDuration}.`
        : `Acionei um especialista da ${params.companyName} para acompanhar seu pedido e sigo à disposição por aqui se precisar de algo enquanto isso!`,
      activeAgentName: entryAgent?.name || 'Assistente Principal',
      handoffTriggered: true,
      handoffReason: 'Regra de intervenção humana acionada no teste.',
      mascotMood: 'alert',
      separatedLinks: [],
    };
  }

  // Match team routing triggers
  let matchedAgent = entryAgent;
  if (entryAgent) {
    for (const member of enabledTeam) {
      if (member.handoffTriggers.some((t) => t.trim() && lower.includes(t.toLowerCase()))) {
        const target = enabledTeam.find((a) => a.id === member.handoffTargetId);
        if (target) {
          matchedAgent = target;
          break;
        }
      }
    }
  }

  // Check approved & active training Q&As
  const approvedQas = params.trainingItems.filter(
    (q) => q.status === 'approved' && q.enabled !== false,
  );
  const qaMatch = approvedQas.find((qa) => {
    const words = qa.question
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length >= 4);
    return words.some((w) => lower.includes(w));
  });

  const isReceiptAttachment =
    /comprovante|\.pdf\b|\bpdf\b|anexo|anexei|enviei.*(arquivo|foto|imagem|doc|recibo)|paguei|pix feito/.test(
      normalized,
    );
  const suggestedStage = resolveSuggestedFunnelStage(params.message, params.funnel);

  let reply = '';
  if (qaMatch) {
    reply = qaMatch.suggestedAnswer;
  } else if (isReceiptAttachment) {
    reply = `Recebi seu comprovante! Já encaminhei para conferência da ${params.companyName} e, assim que o pagamento for validado, confirmo a liberação por aqui mesmo. Posso adiantar mais algum detalhe do seu pedido?`;
  } else if (/agendar|reuniao|horario|calendar/.test(normalized)) {
    reply = `Perfeito! Consultei nossa agenda do Google Calendar e temos horários livres hoje às 14:30 e 16:00. Qual prefere? Assim que confirmar, envio o lembrete com o link aqui no WhatsApp: https://meet.google.com/zap-demo`;
  } else if (/preco|valor|simula|catalogo|pix/.test(normalized)) {
    reply = `Na ${params.companyName}, já separei a opção mais procurada do nosso catálogo para o seu perfil. Posso gerar o card PNG da proposta e o link PIX com confirmação instantânea agora?`;
  } else {
    const promptFlavor = params.systemPrompt.trim().slice(0, 70);
    reply = `Olá! Sou ${matchedAgent?.name || `assistente da ${params.companyName}`}. Recebi sua mensagem e já estou respondendo conforme suas instruções atuais${promptFlavor ? ' configuradas no editor' : ''}. Como posso avançar com você agora?`;
  }

  const sanitized = sanitizeWhatsAppMarkdownLinks(reply);
  const split = params.separateLinksFromAudio
    ? extractLinksFromText(sanitized)
    : { spokenText: sanitized, links: [] };

  return {
    reply: sanitized,
    activeAgentName: matchedAgent?.name || 'Assistente Principal',
    handoffTriggered: false,
    mascotMood: suggestedStage || isReceiptAttachment ? 'happy' : 'speaking',
    suggestedStage,
    separatedLinks: split.links,
  };
}

export function buildClaudeMcpConfigSnippet(publicBaseUrl: string, tokenPlaceholder: string): string {
  const endpoint = `${publicBaseUrl.replace(/\/+$/, '')}/api/mcp/rpc`;
  return JSON.stringify(
    {
      mcpServers: {
        zapsaaspro: {
          transport: 'http',
          url: endpoint,
          headers: {
            Authorization: `Bearer ${tokenPlaceholder}`,
          },
        },
      },
    },
    null,
    2,
  );
}
