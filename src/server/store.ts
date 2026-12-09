import {
  buildPixCopyPaste,
  type BotSettings,
  type Invoice,
  type Lead,
  type WhatsAppSession,
} from '../shared/consortium.js';

export interface AppStore {
  leads: Lead[];
  invoices: Invoice[];
  sessions: WhatsAppSession[];
  settings: BotSettings;
}

function nowTimeLabel(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `Hoje, ${hh}:${mm}`;
}

export function createInitialStore(): AppStore {
  const leads: Lead[] = [
    {
      id: 'lead-101',
      name: 'Mariana Alencar',
      phone: '+55 11 99812-4410',
      category: 'imovel',
      creditAmount: 450000,
      termMonths: 200,
      stage: 'simulacao',
      aiPaused: false,
      lastInteraction: 'Hoje, 10:18',
      notes: 'Interesse em carta imobiliária com uso de FGTS no lance.',
      messages: [
        {
          id: 'm-1',
          sender: 'cliente',
          text: 'Olá! Quero simular um consórcio de imóvel de R$ 450 mil usando meu FGTS como lance.',
          timestamp: '10:12',
        },
        {
          id: 'm-2',
          sender: 'ia',
          text: 'Olá Mariana! Ótima estratégia. Para R$ 450.000 em 200 meses (taxa 16% + 2% FR), a parcela integral fica em R$ 2.655,00 e a meia parcela até contemplação em R$ 1.327,50. Você já sabe quanto tem disponível no FGTS?',
          timestamp: '10:13',
        },
        {
          id: 'm-3',
          sender: 'cliente',
          text: 'Tenho cerca de R$ 95 mil no FGTS e posso complementar com lance embutido.',
          timestamp: '10:18',
        },
      ],
    },
    {
      id: 'lead-102',
      name: 'Rafael Mendes',
      phone: '+55 51 98199-5600',
      category: 'automovel',
      creditAmount: 140000,
      termMonths: 84,
      stage: 'proposta',
      aiPaused: false,
      lastInteraction: 'Hoje, 09:42',
      notes: 'Troca de veículo por SUV seminovo. Aguardando assinatura da adesão.',
      messages: [
        {
          id: 'm-4',
          sender: 'cliente',
          text: 'Qual a menor parcela para uma carta de R$ 140 mil para carro?',
          timestamp: '09:35',
        },
        {
          id: 'm-5',
          sender: 'ia',
          text: 'Para R$ 140.000 em 84 meses, a parcela integral sai por R$ 1.916,67 e no plano meia parcela fica em R$ 958,33 até a contemplação. Posso gerar sua fatura de adesão via PIX?',
          timestamp: '09:36',
        },
        {
          id: 'm-6',
          sender: 'cliente',
          text: 'Pode gerar sim, vou pagar ainda hoje.',
          timestamp: '09:42',
        },
      ],
    },
    {
      id: 'lead-103',
      name: 'Fernanda Lemos',
      phone: '+55 21 97401-8820',
      category: 'pesados',
      creditAmount: 620000,
      termMonths: 120,
      stage: 'qualificado',
      aiPaused: true,
      lastInteraction: 'Ontem, 18:05',
      notes: 'Transportadora renovando frota (caminhão 3/4). Atendimento humano assumido.',
      messages: [
        {
          id: 'm-7',
          sender: 'cliente',
          text: 'Precisamos de 2 cotas para caminhões pesados em nome do CNPJ.',
          timestamp: '17:58',
        },
        {
          id: 'm-8',
          sender: 'corretor',
          text: 'Boa tarde Fernanda! Assumi seu atendimento pessoalmente para estruturar os grupos PJ com lance fixo de 30%.',
          timestamp: '18:05',
        },
      ],
    },
    {
      id: 'lead-104',
      name: 'Lucas Ferreira',
      phone: '+55 31 99144-2390',
      category: 'servicos',
      creditAmount: 65000,
      termMonths: 48,
      stage: 'fechado',
      aiPaused: true,
      lastInteraction: 'Ontem, 15:20',
      notes: 'Cota fechada para energia solar residencial. Primeira parcela liquidada.',
      messages: [
        {
          id: 'm-9',
          sender: 'cliente',
          text: 'Comprovante enviado! Obrigado pela agilidade.',
          timestamp: '15:20',
        },
      ],
    },
    {
      id: 'lead-105',
      name: 'Patrícia Nogueira',
      phone: '+55 41 98821-7704',
      category: 'imovel',
      creditAmount: 320000,
      termMonths: 180,
      stage: 'novo',
      aiPaused: false,
      lastInteraction: 'Hoje, 11:02',
      notes: 'Lead recebido via campanha de consórcio imobiliário sem entrada.',
      messages: [
        {
          id: 'm-10',
          sender: 'cliente',
          text: 'Vi o anúncio de consórcio imobiliário sem juros. Como funciona o sorteio mensal?',
          timestamp: '11:02',
        },
      ],
    },
  ];

  const invoices: Invoice[] = [
    {
      id: 'FAT-2026-084',
      leadId: 'lead-102',
      customerName: 'Rafael Mendes',
      description: 'Adesão Consórcio Automóvel — Carta R$ 140.000 (84x)',
      amount: 1916.67,
      dueDate: '2026-12-12',
      status: 'pendente',
      pixCode: buildPixCopyPaste('FAT-2026-084', 'Rafael Mendes', 1916.67),
      boletoLine: '23793.38128 60083.013528 56000.063304 1 99270000191667',
    },
    {
      id: 'FAT-2026-083',
      leadId: 'lead-104',
      customerName: 'Lucas Ferreira',
      description: '1ª Parcela Consórcio Serviços — Carta R$ 65.000 (48x)',
      amount: 1584.38,
      dueDate: '2026-12-08',
      status: 'pago',
      paidAt: '2026-12-08 15:18',
      pixCode: buildPixCopyPaste('FAT-2026-083', 'Lucas Ferreira', 1584.38),
      boletoLine: '23793.38128 60083.013528 56000.063304 4 99230000158438',
    },
    {
      id: 'FAT-2026-081',
      leadId: 'lead-101',
      customerName: 'Mariana Alencar',
      description: 'Reserva de Grupo Imobiliário — Carta R$ 450.000 (200x)',
      amount: 1327.5,
      dueDate: '2026-12-15',
      status: 'pendente',
      pixCode: buildPixCopyPaste('FAT-2026-081', 'Mariana Alencar', 1327.5),
      boletoLine: '23793.38128 60083.013528 56000.063304 7 99300000132750',
    },
  ];

  const sessions: WhatsAppSession[] = [
    {
      id: 'sess-principal',
      name: 'Comercial Principal',
      phone: '+55 51 98199-5600',
      status: 'conectado',
      lastSync: nowTimeLabel(),
      qrPayload: 'consorciobot://pair/sess-principal/ready',
      messagesToday: 148,
    },
    {
      id: 'sess-imoveis',
      name: 'Mesa Imobiliária PJ',
      phone: '+55 11 94002-8922',
      status: 'aguardando_qr',
      lastSync: 'Aguardando leitura',
      qrPayload: 'consorciobot://pair/sess-imoveis/20261209',
      messagesToday: 0,
    },
  ];

  const settings: BotSettings = {
    botNiche: process.env.BOT_NICHE || 'Consórcio de Imóveis, Automóveis e Pesados',
    aiProvider: process.env.AI_SELECTED === 'OPENAI' ? 'OPENAI' : 'GEMINI',
    geminiModel: process.env.GEMINI_MODEL || 'gemini-4-hydrogen',
    systemPrompt:
      process.env.GEMINI_PROMPT ||
      'Você é um consultor especialista em consórcios no WhatsApp. Responda em português do Brasil de forma clara, humana e objetiva. Explique parcelas integrais, meia parcela, lances livres e embutidos, e conduza o cliente para uma simulação ou reserva de cota.',
    simulateTyping: true,
    autoFollowUpHours: 24,
    publicBaseUrl: process.env.SUPER_ADMIN_URL || 'http://localhost:3000',
  };

  return { leads, invoices, sessions, settings };
}

export const store = createInitialStore();

export function getTimeStampShort(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}
