import type { Invoice, Lead, LeadStage } from './consortium.js';

export type NicheId =
  | 'ecommerce'
  | 'clinica'
  | 'imobiliaria'
  | 'automotivo'
  | 'advocacia'
  | 'estetica'
  | 'energia_solar'
  | 'delivery'
  | 'educacao'
  | 'consorcio';

export interface NichePreset {
  id: NicheId;
  name: string;
  sector: string;
  tagline: string;
  calculatorMode: 'consorcio' | 'orcamento';
  valueLabel: string;
  termLabel: string;
  defaultFeeLabel: string;
  categories: Array<{ id: string; label: string; defaultValue: number; defaultTerm: number }>;
  stageLabels: Record<LeadStage, string>;
  systemPrompt: string;
  quickReplies: string[];
  seedLeads: Lead[];
  seedInvoices: Invoice[];
}

export const NICHE_PRESETS: NichePreset[] = [
  {
    id: 'ecommerce',
    name: 'E-commerce & Varejo',
    sector: 'Comércio',
    tagline: 'Atendimento de catálogo, reconhecimento de produto por foto, rastreio e fechamento PIX.',
    calculatorMode: 'orcamento',
    valueLabel: 'Valor do pedido',
    termLabel: 'Parcelas (x)',
    defaultFeeLabel: 'Frete / Taxa (%)',
    categories: [
      { id: 'moda', label: 'Moda & Calçados', defaultValue: 480, defaultTerm: 3 },
      { id: 'eletronicos', label: 'Eletrônicos', defaultValue: 2400, defaultTerm: 10 },
      { id: 'casa', label: 'Casa & Decoração', defaultValue: 1150, defaultTerm: 6 },
      { id: 'atacado', label: 'Pedidos Atacado', defaultValue: 4500, defaultTerm: 4 },
    ],
    stageLabels: {
      novo: 'Novo Contato',
      qualificado: 'Escolha Produto',
      simulacao: 'Carrinho',
      proposta: 'Aguardando PIX',
      fechado: 'Pedido Pago',
    },
    systemPrompt:
      'Você é o vendedor especialista de uma loja online no WhatsApp. Identifique produtos enviados por foto ou print, confirme tamanhos/cores, calcule frete e feche pedidos com pagamento rápido via PIX ou cartão.',
    quickReplies: [
      'Pode mandar o print do produto que você viu no Instagram que já verifico a grade em estoque!',
      'Fechando no PIX agora você tem envio expresso ainda hoje.',
    ],
    seedLeads: [
      {
        id: 'eco-101',
        name: 'Larissa Gomes',
        phone: '+55 11 96610-3320',
        jid: '5511966103320@s.whatsapp.net',
        category: 'atacado',
        creditAmount: 3800,
        termMonths: 3,
        stage: 'proposta',
        aiPaused: false,
        lastInteraction: 'Hoje, 11:30',
        notes: 'Pedido de reposição de 25 peças com frete transportadora.',
        messages: [
          {
            id: 'eco-m1',
            sender: 'cliente',
            text: 'Quero fechar o lote de 25 peças no atacado. Pode gerar o PIX?',
            timestamp: '11:30',
            mediaType: 'text',
          },
          {
            id: 'eco-m2',
            sender: 'ia',
            text: 'Perfeito, Larissa! Já separei o lote de 25 peças em estoque com envio expresso. Posso enviar o código PIX Copia e Cola agora para liberar o despacho hoje?',
            timestamp: '11:31',
            mediaType: 'text',
          },
        ],
      },
      {
        id: 'eco-102',
        name: 'Bruno Carvalho',
        phone: '+55 11 98211-4409',
        jid: '5511982114409@s.whatsapp.net',
        category: 'eletronicos',
        creditAmount: 1890,
        termMonths: 6,
        stage: 'simulacao',
        aiPaused: false,
        lastInteraction: 'Hoje, 10:15',
        notes: 'Enviou foto de referência procurando modelo disponível pronta-entrega.',
        messages: [
          {
            id: 'eco-m3',
            sender: 'cliente',
            text: 'Vocês têm esse modelo disponível no estoque hoje? Quanto fica o frete para SP?',
            timestamp: '10:14',
            mediaType: 'text',
          },
        ],
      },
    ],
    seedInvoices: [
      {
        id: 'FAT-2026-501',
        leadId: 'eco-101',
        customerName: 'Larissa Gomes',
        description: 'Pedido Atacado #501 — Lote 25 Peças com Envio Expresso',
        amount: 3800,
        dueDate: '2026-12-15',
        status: 'pendente',
        pixCode: '00020126580014BR.GOV.BCB.PIX0136zapsaaspro-pix-FAT202650152040000530398654073800.005802BR5913LARISSA GOMES6009SAO PAULO62070503***6304E1F2',
        boletoLine: '23793.38128 60083.013528 56000.063304 5 99300000380000',
      },
    ],
  },
  {
    id: 'clinica',
    name: 'Clínicas & Odontologia',
    sector: 'Saúde',
    tagline: 'Triagem humanizada, agendamentos, envio de exames por foto e planos de tratamento.',
    calculatorMode: 'orcamento',
    valueLabel: 'Valor do tratamento',
    termLabel: 'Parcelas (x)',
    defaultFeeLabel: 'Desconto à vista / ajuste (%)',
    categories: [
      { id: 'implantes', label: 'Implantes', defaultValue: 6800, defaultTerm: 12 },
      { id: 'ortodontia', label: 'Ortodontia / Alinhadores', defaultValue: 4900, defaultTerm: 18 },
      { id: 'estetica_dental', label: 'Lentes & Clareamento', defaultValue: 3200, defaultTerm: 10 },
      { id: 'consulta', label: 'Avaliação & Check-up', defaultValue: 350, defaultTerm: 1 },
    ],
    stageLabels: {
      novo: 'Novo Contato',
      qualificado: 'Triagem',
      simulacao: 'Avaliação',
      proposta: 'Orçamento',
      fechado: 'Agendado',
    },
    systemPrompt:
      'Você é a secretária virtual acolhedora de uma clínica odontológica e de saúde no WhatsApp, treinada sob a ética do CRO. Acolha o paciente em segundos, responda dúvidas sobre implantes, alinhadores, lentes e prevenção sem banalizar preços antes da avaliação presencial, interprete áudios e fotos de radiografias panorâmicas ou encaminhamentos (sem dar diagnóstico clínico definitivo), sinalize casos de dor/urgência e conduza com carinho para o agendamento com lembrete anti-falta.',
    quickReplies: [
      'Temos horários disponíveis amanhã às 10h30 e às 15h00 para sua avaliação com escaneamento 3D. Qual fica melhor para você?',
      'Se tiver radiografia panorâmica ou encaminhamento, pode mandar uma foto aqui que já deixo anexada no seu prontuário.',
    ],
    seedLeads: [
      {
        id: 'cli-101',
        name: 'Juliana Vasconcelos',
        phone: '+55 11 98410-2219',
        jid: '5511984102219@s.whatsapp.net',
        category: 'ortodontia',
        creditAmount: 5400,
        termMonths: 12,
        stage: 'simulacao',
        aiPaused: false,
        lastInteraction: 'Hoje, 11:05',
        notes: 'Interesse em alinhadores invisíveis com escaneamento 3D.',
        messages: [
          {
            id: 'cli-m1',
            sender: 'cliente',
            text: 'Bom dia! Vocês trabalham com alinhador invisível? Qual o valor da avaliação?',
            timestamp: '11:01',
            mediaType: 'text',
          },
          {
            id: 'cli-m2',
            sender: 'ia',
            text: 'Bom dia Juliana! Sim, trabalhamos com alinhadores invisíveis e escaneamento 3D digital. Posso reservar sua avaliação com a Dra. Camila amanhã às 14h ou 16h30?',
            timestamp: '11:02',
            mediaType: 'text',
          },
        ],
      },
      {
        id: 'cli-102',
        name: 'Roberto Tavares',
        phone: '+55 21 99201-7741',
        jid: '5521992017741@s.whatsapp.net',
        category: 'implantes',
        creditAmount: 8200,
        termMonths: 10,
        stage: 'proposta',
        aiPaused: false,
        lastInteraction: 'Hoje, 09:50',
        notes: 'Enviou panorâmica por foto; orçamento de 2 implantes enviado.',
        messages: [
          {
            id: 'cli-m3',
            sender: 'cliente',
            text: 'Recebi o plano de implantes, consigo pagar a entrada por PIX hoje?',
            timestamp: '09:50',
            mediaType: 'text',
          },
        ],
      },
    ],
    seedInvoices: [
      {
        id: 'FAT-2026-201',
        leadId: 'cli-102',
        customerName: 'Roberto Tavares',
        description: 'Sinal Plano Odontológico — Implantes (Parcela 1/10)',
        amount: 820,
        dueDate: '2026-12-12',
        status: 'pendente',
        pixCode: '00020126580014BR.GOV.BCB.PIX0136zapsaaspro-pix-FAT20262015204000053039865406820.005802BR5916ROBERTO TAVARES6009SAO PAULO62070503***6304A1B2',
        boletoLine: '23793.38128 60083.013528 56000.063304 2 99270000082000',
      },
    ],
  },
  {
    id: 'imobiliaria',
    name: 'Imobiliária & Corretores',
    sector: 'Imóveis',
    tagline: 'Qualificação de compradores, envio de plantas e fotos, agendamento de visitas.',
    calculatorMode: 'orcamento',
    valueLabel: 'Valor do imóvel',
    termLabel: 'Parcelas entrada (x)',
    defaultFeeLabel: 'Sinal / Taxa (%)',
    categories: [
      { id: 'compra', label: 'Compra & Venda', defaultValue: 680000, defaultTerm: 24 },
      { id: 'lancamento', label: 'Lançamentos na Planta', defaultValue: 490000, defaultTerm: 36 },
      { id: 'locacao', label: 'Locação Residencial', defaultValue: 4200, defaultTerm: 12 },
      { id: 'alto_padrao', label: 'Alto Padrão', defaultValue: 1850000, defaultTerm: 24 },
    ],
    stageLabels: {
      novo: 'Novo Lead',
      qualificado: 'Perfil Mapeado',
      simulacao: 'Visita Agendada',
      proposta: 'Proposta',
      fechado: 'Contrato Assinado',
    },
    systemPrompt:
      'Você é um corretor de imóveis consultivo no WhatsApp. Qualifique bairro desejado, dormitórios, faixa de valor e forma de pagamento. Analise fotos de imóveis de referência ou prints de anúncios que o cliente enviar e agende visitas presenciais.',
    quickReplies: [
      'Separei 3 apartamentos no perfil que você pediu. Posso te enviar as fotos e a planta?',
      'Conseguimos agendar a visita ao decorado neste sábado pela manhã?',
    ],
    seedLeads: [
      {
        id: 'imo-101',
        name: 'Henrique Salles',
        phone: '+55 11 97122-3309',
        jid: '5511971223309@s.whatsapp.net',
        category: 'lancamento',
        creditAmount: 580000,
        termMonths: 36,
        stage: 'simulacao',
        aiPaused: false,
        lastInteraction: 'Hoje, 10:40',
        notes: 'Procura 3 dormitórios com varanda gourmet próximo ao metrô.',
        messages: [
          {
            id: 'imo-m1',
            sender: 'cliente',
            text: 'Oi, vi o lançamento de 3 quartos. Quanto fica o fluxo de entrada durante a obra?',
            timestamp: '10:36',
            mediaType: 'text',
          },
        ],
      },
    ],
    seedInvoices: [
      {
        id: 'FAT-2026-301',
        leadId: 'imo-101',
        customerName: 'Henrique Salles',
        description: 'Sinal de Reserva Unidade 804 — Torre Sul',
        amount: 5000,
        dueDate: '2026-12-14',
        status: 'pendente',
        pixCode: '00020126580014BR.GOV.BCB.PIX0136zapsaaspro-pix-FAT202630152040000530398654075000.005802BR5916HENRIQUE SALLES6009SAO PAULO62070503***6304A1B2',
        boletoLine: '23793.38128 60083.013528 56000.063304 3 99290000500000',
      },
    ],
  },
  {
    id: 'automotivo',
    name: 'Concessionária & Multimarcas',
    sector: 'Automotivo',
    tagline: 'Avaliação de seminovos por fotos, financiamento, troca com troco e test-drive.',
    calculatorMode: 'orcamento',
    valueLabel: 'Valor do veículo',
    termLabel: 'Parcelas (x)',
    defaultFeeLabel: 'Juros / Encargos (%)',
    categories: [
      { id: 'seminovos', label: 'Seminovos', defaultValue: 98000, defaultTerm: 48 },
      { id: 'zero_km', label: 'Veículos 0km', defaultValue: 165000, defaultTerm: 60 },
      { id: 'troca', label: 'Avaliação na Troca', defaultValue: 75000, defaultTerm: 36 },
      { id: 'blindados', label: 'Premium & Blindados', defaultValue: 280000, defaultTerm: 48 },
    ],
    stageLabels: {
      novo: 'Interesse',
      qualificado: 'Avaliação Troca',
      simulacao: 'Test-Drive',
      proposta: 'Aprovação Banco',
      fechado: 'Vendido',
    },
    systemPrompt:
      'Você é um consultor automotivo de loja multimarcas no WhatsApp. Receba fotos do carro usado do cliente para pré-avaliação, responda dúvidas por áudio ou texto sobre estoque, tabela FIPE e simulação de financiamento, e agende test-drive.',
    quickReplies: [
      'Pode enviar 3 fotos do seu carro atual e a quilometragem que já faço a pré-avaliação na troca!',
      'Esse modelo está disponível no pátio hoje com laudo cautelar 100% aprovado.',
    ],
    seedLeads: [
      {
        id: 'aut-101',
        name: 'Thiago Nogueira',
        phone: '+55 31 99455-1208',
        jid: '5531994551208@s.whatsapp.net',
        category: 'seminovos',
        creditAmount: 118000,
        termMonths: 48,
        stage: 'qualificado',
        aiPaused: false,
        lastInteraction: 'Hoje, 11:20',
        notes: 'Interesse em Corolla Cross 2023 dando Honda Civic na troca.',
        messages: [
          {
            id: 'aut-m1',
            sender: 'cliente',
            text: 'Aceitam Civic 2019 na troca pelo Corolla Cross? Posso mandar fotos agora.',
            timestamp: '11:20',
            mediaType: 'text',
          },
        ],
      },
    ],
    seedInvoices: [],
  },
  {
    id: 'advocacia',
    name: 'Advocacia & Escritórios Jurídicos',
    sector: 'Jurídico',
    tagline: 'Triagem de casos por áudio e documentos, agendamento de consulta e honorários.',
    calculatorMode: 'orcamento',
    valueLabel: 'Honorários estimados',
    termLabel: 'Parcelas (x)',
    defaultFeeLabel: 'Custas / Ajuste (%)',
    categories: [
      { id: 'trabalhista', label: 'Trabalhista', defaultValue: 3500, defaultTerm: 6 },
      { id: 'previdenciario', label: 'Previdenciário (INSS)', defaultValue: 2800, defaultTerm: 6 },
      { id: 'civel', label: 'Cível & Família', defaultValue: 4500, defaultTerm: 10 },
      { id: 'empresarial', label: 'Empresarial', defaultValue: 6500, defaultTerm: 12 },
    ],
    stageLabels: {
      novo: 'Novo Caso',
      qualificado: 'Triagem Docs',
      simulacao: 'Reunião',
      proposta: 'Contrato',
      fechado: 'Cliente Ativo',
    },
    systemPrompt:
      'Você é o assistente de triagem jurídica de um escritório de advocacia no WhatsApp, alinhado ao Provimento OAB 205/2021. Atenda com sobriedade, empatia e absoluto sigilo profissional, sem prometer resultado de causa. Escute áudios longos e leia fotos ou PDFs de extratos CNIS, CTPS, TRCT, contratos e intimações, organize o resumo dos fatos e conduza para o agendamento da consulta com o advogado especialista e pagamento de honorários via PIX quando aplicável.',
    quickReplies: [
      'Pode nos contar o ocorrido por áudio com total sigilo e, se tiver CNIS, contrato ou intimação, enviar uma foto aqui.',
      'Já organizei o resumo do seu caso para o advogado especialista. Prefere agendar sua consulta online amanhã às 10h30 ou às 15h00?',
    ],
    seedLeads: [
      {
        id: 'adv-101',
        name: 'Cláudia Peixoto',
        phone: '+55 41 99102-8840',
        jid: '5541991028840@s.whatsapp.net',
        category: 'previdenciario',
        creditAmount: 3200,
        termMonths: 6,
        stage: 'qualificado',
        aiPaused: false,
        lastInteraction: 'Hoje, 09:15',
        notes: 'Solicitou cálculo de tempo de contribuição e revisão INSS.',
        messages: [
          {
            id: 'adv-m1',
            sender: 'cliente',
            text: 'Boa tarde, preciso saber se já consigo dar entrada na aposentadoria com meu extrato CNIS.',
            timestamp: '09:15',
            mediaType: 'text',
          },
        ],
      },
    ],
    seedInvoices: [],
  },
  {
    id: 'estetica',
    name: 'Estética & Harmonização',
    sector: 'Beleza & Bem-estar',
    tagline: 'Protocolos faciais e corporais, pacotes de sessões, avaliação visual e agenda.',
    calculatorMode: 'orcamento',
    valueLabel: 'Valor do protocolo',
    termLabel: 'Parcelas (x)',
    defaultFeeLabel: 'Desconto pacote (%)',
    categories: [
      { id: 'harmonizacao', label: 'Harmonização Facial', defaultValue: 2600, defaultTerm: 6 },
      { id: 'laser', label: 'Depilação & Laser', defaultValue: 1800, defaultTerm: 10 },
      { id: 'corporal', label: 'Protocolos Corporais', defaultValue: 2200, defaultTerm: 6 },
      { id: 'skincare', label: 'Pele & Bioestimulador', defaultValue: 1950, defaultTerm: 4 },
    ],
    stageLabels: {
      novo: 'Lead',
      qualificado: 'Interesse',
      simulacao: 'Avaliação',
      proposta: 'Pacote',
      fechado: 'Agendado',
    },
    systemPrompt:
      'Você é a consultora de atendimento de uma clínica de estética avançada no WhatsApp. Responda com cordialidade, explique cuidados pré e pós-procedimento, interprete fotos ou áudios das clientes e converta para agendamento da avaliação estética.',
    quickReplies: [
      'Nosso protocolo de bioestimulador + toxina está com condição especial em até 6x sem juros!',
      'Quer reservar uma avaliação gratuita esta semana?',
    ],
    seedLeads: [
      {
        id: 'est-101',
        name: 'Beatriz Monteiro',
        phone: '+55 11 98233-9012',
        jid: '5511982339012@s.whatsapp.net',
        category: 'harmonizacao',
        creditAmount: 2900,
        termMonths: 6,
        stage: 'simulacao',
        aiPaused: false,
        lastInteraction: 'Hoje, 10:02',
        notes: 'Busca protocolo de bioestimulador de colágeno + preenchimento labial.',
        messages: [
          {
            id: 'est-m1',
            sender: 'cliente',
            text: 'Oi! Quanto tempo dura o efeito do bioestimulador e qual valor do pacote?',
            timestamp: '10:02',
            mediaType: 'text',
          },
        ],
      },
    ],
    seedInvoices: [],
  },
  {
    id: 'energia_solar',
    name: 'Energia Solar & Engenharia',
    sector: 'Engenharia',
    tagline: 'Leitura de foto da conta de luz, dimensionamento de kit fotovoltaico e economia anual.',
    calculatorMode: 'orcamento',
    valueLabel: 'Investimento do kit',
    termLabel: 'Parcelas (x)',
    defaultFeeLabel: 'Margem / Instalação (%)',
    categories: [
      { id: 'residencial', label: 'Solar Residencial', defaultValue: 24000, defaultTerm: 60 },
      { id: 'comercial', label: 'Solar Comercial', defaultValue: 68000, defaultTerm: 60 },
      { id: 'rural', label: 'Agronegócio / Rural', defaultValue: 145000, defaultTerm: 72 },
      { id: 'carregador', label: 'Wallbox & Baterias', defaultValue: 14500, defaultTerm: 24 },
    ],
    stageLabels: {
      novo: 'Novo Lead',
      qualificado: 'Conta Recebida',
      simulacao: 'Dimensionado',
      proposta: 'Proposta Enviada',
      fechado: 'Projeto Fechado',
    },
    systemPrompt:
      'Você é um engenheiro comercial de energia solar no WhatsApp. Peça uma foto nítida da conta de energia elétrica para ler o consumo médio em kWh, calcule a economia estimada de até 90% na fatura e conduza para o envio da proposta técnica.',
    quickReplies: [
      'Envie uma foto da sua última conta de luz que eu calculo seu kit solar ideal e a economia mensal na hora!',
      'Nosso sistema já inclui homologação na concessionária, projeto elétrico e garantia de 25 anos nos módulos.',
    ],
    seedLeads: [
      {
        id: 'sol-101',
        name: 'Eduardo Bastos',
        phone: '+55 19 99744-5521',
        jid: '5519997445521@s.whatsapp.net',
        category: 'comercial',
        creditAmount: 54000,
        termMonths: 60,
        stage: 'qualificado',
        aiPaused: false,
        lastInteraction: 'Hoje, 08:55',
        notes: 'Padaria com conta média de R$ 2.800/mês.',
        messages: [
          {
            id: 'sol-m1',
            sender: 'cliente',
            text: 'Minha conta de luz na padaria está vindo R$ 2.800. Quanto preciso investir para zerar?',
            timestamp: '08:55',
            mediaType: 'text',
          },
        ],
      },
    ],
    seedInvoices: [],
  },
  {
    id: 'delivery',
    name: 'Restaurantes & Delivery',
    sector: 'Alimentação',
    tagline: 'Pedidos por texto ou áudio, combos promocionais, confirmação de endereço e PIX.',
    calculatorMode: 'orcamento',
    valueLabel: 'Valor do pedido',
    termLabel: 'Itens / Pessoas',
    defaultFeeLabel: 'Taxa de entrega (%)',
    categories: [
      { id: 'cardapio', label: 'Pedido Avulso', defaultValue: 95, defaultTerm: 1 },
      { id: 'combos', label: 'Combos Família', defaultValue: 165, defaultTerm: 1 },
      { id: 'eventos', label: 'Encomendas & Festas', defaultValue: 1200, defaultTerm: 2 },
      { id: 'corporativo', label: 'Almoço Corporativo', defaultValue: 2400, defaultTerm: 4 },
    ],
    stageLabels: {
      novo: 'Atendimento',
      qualificado: 'Montando Pedido',
      simulacao: 'Confirmando End.',
      proposta: 'Aguardando PIX',
      fechado: 'Em Preparo',
    },
    systemPrompt:
      'Você é o atendente ágil de um restaurante e delivery no WhatsApp. Entenda pedidos enviados por áudio ou texto, sugira bebidas ou sobremesas de forma natural, confirme endereço de entrega e forma de pagamento.',
    quickReplies: [
      'Anotado! Deseja adicionar bebida gelada ou sobremesa ao seu pedido?',
      'Me informe seu endereço com número e ponto de referência para calcularmos o tempo de entrega.',
    ],
    seedLeads: [
      {
        id: 'del-101',
        name: 'Diego Santana',
        phone: '+55 11 97321-4401',
        jid: '5511973214401@s.whatsapp.net',
        category: 'combos',
        creditAmount: 184,
        termMonths: 1,
        stage: 'proposta',
        aiPaused: false,
        lastInteraction: 'Hoje, 12:10',
        notes: 'Combo família + 2 refrigerantes, entregar no bloco B.',
        messages: [
          {
            id: 'del-m1',
            sender: 'cliente',
            text: 'Quero um combo família com entrega na Rua Augusta 1200. Aceita PIX?',
            timestamp: '12:10',
            mediaType: 'text',
          },
        ],
      },
    ],
    seedInvoices: [],
  },
  {
    id: 'educacao',
    name: 'Educação, Cursos & Mentorias',
    sector: 'Educação',
    tagline: 'Captação de alunos, bolsas, envio de grade curricular e fechamento de matrículas.',
    calculatorMode: 'orcamento',
    valueLabel: 'Investimento do curso',
    termLabel: 'Mensalidades (x)',
    defaultFeeLabel: 'Taxa matrícula (%)',
    categories: [
      { id: 'mentoria', label: 'Mentoria Premium', defaultValue: 4800, defaultTerm: 12 },
      { id: 'pos', label: 'Pós-Graduação', defaultValue: 7200, defaultTerm: 18 },
      { id: 'idiomas', label: 'Escola de Idiomas', defaultValue: 3600, defaultTerm: 12 },
      { id: 'preparatorio', label: 'Preparatório / Online', defaultValue: 1890, defaultTerm: 10 },
    ],
    stageLabels: {
      novo: 'Inscrito',
      qualificado: 'Interessado',
      simulacao: 'Aula Experimental',
      proposta: 'Condição Bolsa',
      fechado: 'Matriculado',
    },
    systemPrompt:
      'Você é um consultor educacional no WhatsApp. Tire dúvidas sobre grade curricular, carga horária, certificado e bolsas, entenda o objetivo de carreira do aluno por áudio ou texto e conduza para a matrícula.',
    quickReplies: [
      'Temos bolsa de 25% para matrículas confirmadas nesta turma. Posso te enviar a grade completa?',
      'Você prefere estudar ao vivo à noite ou no formato gravado flexível?',
    ],
    seedLeads: [
      {
        id: 'edu-101',
        name: 'Camila Andrade',
        phone: '+55 61 98144-9090',
        jid: '5561981449090@s.whatsapp.net',
        category: 'mentoria',
        creditAmount: 4800,
        termMonths: 12,
        stage: 'simulacao',
        aiPaused: false,
        lastInteraction: 'Hoje, 10:48',
        notes: 'Interessada na turma de janeiro com certificado reconhecido.',
        messages: [
          {
            id: 'edu-m1',
            sender: 'cliente',
            text: 'Olá! A mentoria tem encontros individuais ou em grupo? Quais as formas de pagamento?',
            timestamp: '10:48',
            mediaType: 'text',
          },
        ],
      },
    ],
    seedInvoices: [],
  },
  {
    id: 'consorcio',
    name: 'Consórcios & Crédito',
    sector: 'Financeiro',
    tagline: 'Cartas de imóveis, veículos e pesados com simulação de lance e meia parcela.',
    calculatorMode: 'consorcio',
    valueLabel: 'Carta de crédito',
    termLabel: 'Prazo (meses)',
    defaultFeeLabel: 'Taxa de administração (%)',
    categories: [
      { id: 'imovel', label: 'Imóvel', defaultValue: 350000, defaultTerm: 180 },
      { id: 'automovel', label: 'Automóvel', defaultValue: 120000, defaultTerm: 84 },
      { id: 'pesados', label: 'Pesados', defaultValue: 500000, defaultTerm: 120 },
      { id: 'servicos', label: 'Serviços', defaultValue: 60000, defaultTerm: 48 },
    ],
    stageLabels: {
      novo: 'Novo',
      qualificado: 'Qualificado',
      simulacao: 'Simulação',
      proposta: 'Proposta',
      fechado: 'Fechado',
    },
    systemPrompt:
      'Você é um consultor especialista em consórcios no WhatsApp. Responda em português do Brasil com clareza e empatia. Você interpreta textos, áudios e fotos (extratos FGTS, simulações concorrentes, veículos ou imóveis) para orientar sobre parcela integral, meia parcela e lances.',
    quickReplies: [
      'Posso simular sua carta com meia parcela até a contemplação e lance embutido.',
      'Se preferir, envie uma foto ou áudio com o valor do bem desejado que eu monto o comparativo.',
    ],
    seedLeads: [
      {
        id: 'con-101',
        name: 'Mariana Alencar',
        phone: '+55 11 99812-4410',
        jid: '5511998124410@s.whatsapp.net',
        category: 'imovel',
        creditAmount: 450000,
        termMonths: 200,
        stage: 'simulacao',
        aiPaused: false,
        lastInteraction: 'Hoje, 10:18',
        notes: 'Interesse em carta imobiliária com uso de FGTS no lance.',
        messages: [
          {
            id: 'con-m1',
            sender: 'cliente',
            text: 'Olá! Quero simular um consórcio de imóvel de R$ 450 mil usando meu FGTS como lance.',
            timestamp: '10:12',
            mediaType: 'text',
          },
          {
            id: 'con-m2',
            sender: 'ia',
            text: 'Olá Mariana! Para R$ 450.000 em 200 meses, a parcela integral fica em R$ 2.655,00 e a meia parcela em R$ 1.327,50. Você pode enviar o print do saldo FGTS ou um áudio contando seu prazo ideal.',
            timestamp: '10:13',
            mediaType: 'text',
          },
        ],
      },
      {
        id: 'con-102',
        name: 'Rafael Mendes',
        phone: '+55 51 98199-5600',
        jid: '5551981995600@s.whatsapp.net',
        category: 'automovel',
        creditAmount: 140000,
        termMonths: 84,
        stage: 'proposta',
        aiPaused: false,
        lastInteraction: 'Hoje, 09:42',
        notes: 'Troca de veículo por SUV seminovo.',
        messages: [
          {
            id: 'con-m3',
            sender: 'cliente',
            text: 'Qual a menor parcela para uma carta de R$ 140 mil para carro?',
            timestamp: '09:35',
            mediaType: 'text',
          },
        ],
      },
    ],
    seedInvoices: [
      {
        id: 'FAT-2026-084',
        leadId: 'con-102',
        customerName: 'Rafael Mendes',
        description: 'Adesão Consórcio Automóvel — Carta R$ 140.000 (84x)',
        amount: 1916.67,
        dueDate: '2026-12-12',
        status: 'pendente',
        pixCode: '00020126580014BR.GOV.BCB.PIX0136zapsaaspro-pix-FAT202608452040000530398654071916.675802BR5916RAFAEL MENDES6009SAO PAULO62070503***6304A1B2',
        boletoLine: '23793.38128 60083.013528 56000.063304 1 99270000191667',
      },
    ],
  },
];

export function getNichePreset(id: string): NichePreset {
  return NICHE_PRESETS.find((n) => n.id === id) ?? NICHE_PRESETS[0];
}
