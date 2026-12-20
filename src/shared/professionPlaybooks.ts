import type { NicheId } from './niches.js';

export type ProfessionKey =
  | 'advogados'
  | 'dentistas'
  | 'medicos'
  | 'contadores'
  | 'imobiliarias'
  | 'estetica'
  | 'consorcio'
  | 'nail_design'
  | 'barbeiro'
  | 'lash';

export interface ProfessionWhatsAppMessage {
  sender: 'cliente' | 'ia';
  text: string;
  time: string;
  attachmentLabel?: string;
}

export interface ProfessionScenario {
  id: string;
  label: string;
  contactName: string;
  contactContext: string;
  messages: ProfessionWhatsAppMessage[];
  crmOutcome: string;
  timeSavedLabel: string;
}

export interface ProfessionDayMoment {
  time: string;
  entrepreneurDoing: string;
  aiEmployeeDid: string;
  resultLabel: string;
}

export interface ProfessionPillar {
  index: string;
  title: string;
  beforePain: string;
  afterRelief: string;
}

export interface ProfessionTestimonial {
  quote: string;
  name: string;
  role: string;
  city: string;
  outcome: string;
}

export interface ProfessionPlaybook {
  key: ProfessionKey;
  nicheId: NicheId;
  councilTag: string;
  tabLabel: string;
  kicker: string;
  headline: string;
  subheadline: string;
  ethicsNote: string;
  primaryCtaLabel: string;
  sampleCompanyName: string;
  heroMetrics: Array<{ value: string; label: string }>;
  pillars: ProfessionPillar[];
  dayInTheLife: ProfessionDayMoment[];
  scenarios: ProfessionScenario[];
  specializedTeam: Array<{ name: string; role: string; responsibility: string }>;
  roiDefaults: {
    leadsPerWeek: number;
    avgTicket: number;
    missedPercent: number;
    ticketLabel: string;
    leadsLabel: string;
    missedLabel: string;
    clientSingular: string;
    clientPlural: string;
  };
  testimonial: ProfessionTestimonial;
}

export const PROFESSION_PLAYBOOKS: Record<ProfessionKey, ProfessionPlaybook> = {
  advogados: {
    key: 'advogados',
    nicheId: 'advocacia',
    councilTag: 'OAB · Prov. 205/2021',
    tabLabel: 'Para Advogados Empreendedores',
    kicker: 'Advocacia Empreendedora · Ética OAB (Provimento 205/2021)',
    headline: 'Você na audiência ou redigindo peças. Seu funcionário de IA acolhendo cada cliente no WhatsApp.',
    subheadline:
      'Quem empreende na advocacia sabe o peso de perder uma causa boa porque estava em audiência às 15h ou jantando com a família às 21h. Seu assistente escuta áudios longos, lê fotos de documentos e entrega o caso triado com consulta agendada.',
    ethicsNote:
      'Treinado para linguagem sóbria, informativa e sigilosa, sem promessa de resultado de causa e sem captação abusiva.',
    primaryCtaLabel: 'Ativar Funcionário de IA para Advocacia',
    sampleCompanyName: 'Silva & Mendes Advocacia',
    heroMetrics: [
      { value: '< 15s', label: 'Acolhimento inicial 24h' },
      { value: '100%', label: 'Áudios e fotos de docs lidos' },
      { value: '0', label: 'Consultas esquecidas sem lembrete' },
    ],
    pillars: [
      {
        index: '01',
        title: 'Triagem Jurídica Ética e Qualificação Real',
        beforePain:
          'Você perde horas respondendo curiosos sem viabilidade ou explicando os mesmos passos básicos para todo novo contato.',
        afterRelief:
          'A IA acolhe com sobriedade, identifica a área (Trabalhista, Previdenciário, Família, Cível ou Empresarial), coleta fatos essenciais e separa o que exige sua atenção imediata.',
      },
      {
        index: '02',
        title: 'Ouve Áudios de 4 Minutos e Lê CNIS, CTPS e Intimações',
        beforePain:
          'O cliente manda 5 áudios emocionados e uma foto torta do extrato CNIS ou da rescisão — e você só consegue ouvir tarde da noite.',
        afterRelief:
          'O assistente transcreve cada áudio, extrai os dados principais de fotos e PDFs e entrega um resumo estruturado na ficha do CRM antes da sua reunião.',
      },
      {
        index: '03',
        title: 'Consulta Agendada no Google Calendar + Honorários PIX',
        beforePain:
          'Vai-e-volta infinito de "qual horário você pode?" e clientes que somem antes de confirmar a consulta ou pagar o sinal.',
        afterRelief:
          'Verifica sua agenda real, marca a reunião online ou presencial, envia lembrete automático no WhatsApp com o link da chamada e gera cobrança PIX com baixa instantânea.',
      },
      {
        index: '04',
        title: 'Follow-up Elegante de Procuração e Documentos Faltantes',
        beforePain:
          'O cliente fecha verbalmente, mas esquece de mandar o RG, comprovante ou assinar a procuração — travando o protocolo da ação.',
        afterRelief:
          'O follow-up gentil retoma conversas paradas no horário comercial, cobra os documentos pendentes com educação e avisa você assim que tudo estiver completo.',
      },
    ],
    dayInTheLife: [
      {
        time: '09:10',
        entrepreneurDoing: 'Você está em audiência de instrução com o celular no modo avião.',
        aiEmployeeDid:
          'Acolheu 2 leads trabalhistas, ouviu os áudios, leu a foto do TRCT e salvou o resumo completo no CRM.',
        resultLabel: '2 casos qualificados',
      },
      {
        time: '13:00',
        entrepreneurDoing: 'Almoço tranquilo sem precisar digitar respostas apressadas no telefone.',
        aiEmployeeDid:
          'Confirmou a consulta das 15h via lembrete no WhatsApp e reenviou o link do Google Meet para a cliente.',
        resultLabel: 'Zero falta na agenda',
      },
      {
        time: '16:40',
        entrepreneurDoing: 'Focado em redigir uma petição inicial complexa sem interrupções.',
        aiEmployeeDid:
          'Retomou um cliente previdenciário que tinha parado de responder há 2 dias e recebeu o extrato CNIS em PDF.',
        resultLabel: 'Documentação recuperada',
      },
      {
        time: '21:45',
        entrepreneurDoing: 'Descansando em casa com a família após o expediente.',
        aiEmployeeDid:
          'Atendeu uma consulta urgente de Direito de Família com sigilo, agendou reunião para amanhã às 10h e recebeu a consulta via PIX.',
        resultLabel: 'Honorário garantido à noite',
      },
    ],
    scenarios: [
      {
        id: 'adv-trabalhista',
        label: 'Trabalhista (Áudio + TRCT)',
        contactName: 'Marcos Vinícius',
        contactContext: 'Enviou áudio de 2m40s às 20h15 após demissão sem justa causa',
        crmOutcome: 'Lead movido para "Reunião" · Resumo dos fatos e TRCT salvos na ficha · Horário reservado amanhã 10h30.',
        timeSavedLabel: '25 min poupados na triagem',
        messages: [
          {
            sender: 'cliente',
            time: '20:15',
            attachmentLabel: 'Áudio PTT (02:40) + Foto TRCT.jpg',
            text: 'Doutor, fui demitido hoje depois de 4 anos sem registro no primeiro ano e não pagaram minhas horas extras. Mandei a foto da rescisão, tenho direito?',
          },
          {
            sender: 'ia',
            time: '20:15',
            text: 'Boa noite, Marcos! Sinto muito por esse momento. Ouvi seu áudio e já registrei a foto da sua rescisão com total sigilo para a análise do advogado especialista trabalhista.',
          },
          {
            sender: 'ia',
            time: '20:16',
            text: 'Para já deixar tudo adiantado para a sua consulta, você também tem prints dos horários ou holerites dos últimos meses? Temos horário com o Dr. Ricardo amanhã às 10h30 ou 14h00 (online). Qual prefere?',
          },
          {
            sender: 'cliente',
            time: '20:18',
            text: 'Tenho sim! Pode marcar amanhã às 10h30, obrigado pelo retorno rápido.',
          },
          {
            sender: 'ia',
            time: '20:18',
            text: 'Perfeito, Marcos! Reunião confirmada para amanhã às 10h30. Vou enviar um lembrete aqui no WhatsApp 30 minutos antes com o link da chamada.',
          },
        ],
      },
      {
        id: 'adv-previdenciario',
        label: 'Previdenciário (CNIS + PIX)',
        contactName: 'Cláudia Peixoto',
        contactContext: 'Dúvida sobre planejamento de aposentadoria INSS',
        crmOutcome: 'PDF CNIS anexado · Consulta de planejamento cobrada via PIX instantâneo · Cliente ativa no CRM.',
        timeSavedLabel: 'Consulta paga sem intervenção manual',
        messages: [
          {
            sender: 'cliente',
            time: '14:22',
            attachmentLabel: 'Arquivo PDF: Meu_INSS_CNIS.pdf',
            text: 'Boa tarde! Baixei meu CNIS no Meu INSS. Quero saber se já consigo aposentar ou se vale esperar a regra de transição.',
          },
          {
            sender: 'ia',
            time: '14:22',
            text: 'Boa tarde, Cláudia! Recebi seu arquivo do CNIS perfeitamente. Nossa especialista previdenciária faz o cálculo completo das regras de transição na consulta de planejamento.',
          },
          {
            sender: 'ia',
            time: '14:23',
            text: 'A consulta com análise do CNIS tem o valor de R$ 350,00 (com pagamento via PIX e confirmação na hora). Deseja reservar quinta-feira às 15h00?',
          },
          {
            sender: 'cliente',
            time: '14:25',
            text: 'Quero sim! Pode mandar o PIX que já faço agora.',
          },
          {
            sender: 'ia',
            time: '14:25',
            text: 'Horário pré-reservado! Segue seu código PIX oficial. Assim que compensar, já libero a confirmação da agenda e o link da videochamada automaticamente.',
          },
        ],
      },
      {
        id: 'adv-familia',
        label: 'Família & Divórcio (Sigilo)',
        contactName: 'Fernanda Oliveira',
        contactContext: 'Contato sigiloso fora do horário comercial',
        crmOutcome: 'Triagem sensível concluída · Regra de alerta humano acionada com resumo de 180 caracteres para a sócia.',
        timeSavedLabel: 'Acolhimento humano às 22h10',
        messages: [
          {
            sender: 'cliente',
            time: '22:10',
            text: 'Boa noite, preciso de orientação sobre divórcio consensual com guarda compartilhada, mas prefiro total discrição.',
          },
          {
            sender: 'ia',
            time: '22:10',
            text: 'Boa noite, Fernanda. Fique tranquila: todas as informações compartilhadas aqui são protegidas pelo sigilo profissional da advocacia.',
          },
          {
            sender: 'ia',
            time: '22:11',
            text: 'No divórcio consensual com filhos menores, organizamos guarda, convivência e pensão de forma segura e respeitosa. Prefere uma conversa online reservada amanhã às 09h30 ou no fim da tarde às 17h30?',
          },
          {
            sender: 'cliente',
            time: '22:13',
            text: 'Às 09h30 online fica ótimo, estou sozinha em casa nesse horário.',
          },
        ],
      },
    ],
    specializedTeam: [
      {
        name: 'Dra. Sofia · Triagem OAB',
        role: 'Acolhimento e Sigilo',
        responsibility: 'Recebe o cliente em segundos, identifica a área jurídica e ouve áudios com empatia e postura ética.',
      },
      {
        name: 'Dr. Rafael · Documentos & Viabilidade',
        role: 'Análise de CNIS, CTPS e Prints',
        responsibility: 'Organiza fotos de documentos, pede comprovantes faltantes e prepara o resumo executivo para o advogado.',
      },
      {
        name: 'Clara · Agenda & Honorários PIX',
        role: 'Google Calendar e Financeiro',
        responsibility: 'Agenda a consulta, envia lembrete automático no WhatsApp e emite cobrança PIX de consulta/sinal.',
      },
    ],
    roiDefaults: {
      leadsPerWeek: 25,
      avgTicket: 3200,
      missedPercent: 35,
      ticketLabel: 'Honorário médio por contrato (R$)',
      leadsLabel: 'Novos contatos no WhatsApp / semana',
      missedLabel: 'Contatos que esfriam sem resposta rápida (%)',
      clientSingular: 'contrato',
      clientPlural: 'contratos',
    },
    testimonial: {
      quote:
        'Eu saía de duas audiências seguidas com 18 mensagens acumuladas e metade dos clientes já tinha fechado com outro escritório. Hoje saio da sala de audiência com a triagem pronta, CNIS anexado e consultas confirmadas no meu Calendar.',
      name: 'Dra. Renata Vasconcelos',
      role: 'Sócia-fundadora · Direito Previdenciário e Trabalhista',
      city: 'Curitiba, PR',
      outcome: '+9h livres por semana e 38% mais consultas comparecidas em 60 dias',
    },
  },

  dentistas: {
    key: 'dentistas',
    nicheId: 'clinica',
    councilTag: 'CRO · Ética Odontológica',
    tabLabel: 'Para Dentistas Empreendedores',
    kicker: 'Odontologia Empreendedora · Acolhimento & Ética CRO',
    headline: 'Você focado no paciente na cadeira. Seu funcionário de IA lotando sua agenda e zerando faltas.',
    subheadline:
      'Dentista dono de clínica não pode tirar a luva para responder WhatsApp e nem ver o dinheiro do tráfego pago ir embora no horário de almoço. Seu assistente acolhe, mostra valor sem banalizar preço, agenda a avaliação e combate o no-show automaticamente.',
    ethicsNote:
      'Comunicação humanizada e compatível com a ética do CRO: valoriza o diagnóstico presencial sem prometer resultado clínico por mensagem.',
    primaryCtaLabel: 'Ativar Funcionário de IA para Odontologia',
    sampleCompanyName: 'Clínica Sorriso Prime',
    heroMetrics: [
      { value: '< 15s', label: 'Resposta ao lead do Instagram' },
      { value: '-60%', label: 'Menos faltas com lembretes' },
      { value: '6 meses', label: 'Retorno automático de profilaxia' },
    ],
    pillars: [
      {
        index: '01',
        title: 'Converte o "Quanto Custa?" em Avaliação Presencial',
        beforePain:
          'O paciente do anúncio pergunta "qual o valor do implante ou lente?" e, quando demora ou recebe preço seco, nunca mais responde.',
        afterRelief:
          'A IA responde em segundos com calor humano, explica o diferencial do escaneamento 3D e do planejamento personalizado, e oferece 2 horários prontos para a avaliação.',
      },
      {
        index: '02',
        title: 'Escuta Áudios, Recebe Panorâmicas e Prioriza Dor/Urgência',
        beforePain:
          'Paciente com dor de dente ou com a radiografia panorâmica na mão manda áudio às 20h e acaba indo na clínica concorrente no dia seguinte.',
        afterRelief:
          'Transcreve áudios, interpreta fotos de radiografias/pedidos (sem diagnosticar), sinaliza urgências com alerta para a equipe e organiza tudo na ficha antes da consulta.',
      },
      {
        index: '03',
        title: 'Cadeira Cheia: Google Calendar + Lembrete Anti-Falta',
        beforePain:
          'Horário vago de última hora custa caro: equipe parada, equipamento ocioso e prejuízo direto no mês da clínica.',
        afterRelief:
          'Confirma presença automaticamente no WhatsApp antes da consulta, permite remarcação rápida sem atrito e envia cobrança PIX de sinal de avaliação quando configurado.',
      },
      {
        index: '04',
        title: 'Resgate de Orçamentos Parados e Retorno Semestral',
        beforePain:
          'Dezenas de pacientes fizeram avaliação de implante, ortodontia ou harmonização e disseram "vou pensar" — e ninguém lembra de retomar.',
        afterRelief:
          'O Follow-up Inteligente retoma planos em aberto com delicadeza, oferece condições de parcelamento e lembra pacientes antigos do check-up e limpeza a cada 6 meses.',
      },
    ],
    dayInTheLife: [
      {
        time: '09:15',
        entrepreneurDoing: 'Você está com as luvas calçadas no meio de uma cirurgia de implante.',
        aiEmployeeDid:
          'Respondeu 3 pacientes vindos do Instagram sobre alinhadores invisíveis e agendou 2 avaliações presenciais.',
        resultLabel: '2 avaliações agendadas',
      },
      {
        time: '12:45',
        entrepreneurDoing: 'Recepção no intervalo de almoço enquanto o telefone não para.',
        aiEmployeeDid:
          'Enviou lembretes de confirmação para todos os pacientes da tarde e encaixou um retorno no único horário vago.',
        resultLabel: 'Agenda 100% preenchida',
      },
      {
        time: '17:20',
        entrepreneurDoing: 'Finalizando o último atendimento clínico do dia com calma.',
        aiEmployeeDid:
          'Fez follow-up personalizado com um paciente de protocolo de implantes que havia pedido para pensar na semana passada.',
        resultLabel: 'Orçamento de R$ 8.200 reativado',
      },
      {
        time: '21:30',
        entrepreneurDoing: 'Em casa descansando depois de um dia intenso no consultório.',
        aiEmployeeDid:
          'Acolheu paciente com foto de radiografia panorâmica, esclareceu formas de pagamento e reservou avaliação para amanhã às 11h com sinal PIX.',
        resultLabel: 'Paciente garantido antes de dormir',
      },
    ],
    scenarios: [
      {
        id: 'dent-implante',
        label: 'Implantes (Foto Panorâmica)',
        contactName: 'Roberto Tavares',
        contactContext: 'Paciente veio do Instagram e enviou foto da radiografia panorâmica',
        crmOutcome: 'Foto arquivada na ficha · Avaliação com especialista agendada · Sinal PIX emitido com confirmação automática.',
        timeSavedLabel: 'Orçamento de alto valor garantido',
        messages: [
          {
            sender: 'cliente',
            time: '19:40',
            attachmentLabel: 'Foto: Panoramica_Roberto.jpg',
            text: 'Boa noite! Fiz essa panorâmica semana passada, perdi 2 dentes atrás. Quanto custa pra colocar implante aí?',
          },
          {
            sender: 'ia',
            time: '19:40',
            text: 'Boa noite, Roberto! Que ótimo que você já está com a panorâmica — isso adianta bastante o planejamento. Já deixei sua imagem separada para o nosso implantodontista.',
          },
          {
            sender: 'ia',
            time: '19:41',
            text: 'Como cada caso depende da estrutura óssea e do tipo de coroa ideal para o seu conforto, apresentamos o plano exato e o parcelamento na avaliação presencial. Prefere amanhã às 11h00 ou 16h30?',
          },
          {
            sender: 'cliente',
            time: '19:43',
            text: 'Amanhã às 16h30 fica perfeito. Vocês parcelam no cartão ou PIX?',
          },
          {
            sender: 'ia',
            time: '19:43',
            text: 'Sim! Parcelamos em até 12x e temos condição especial na entrada via PIX. Já reservei amanhã às 16h30 e amanhã cedo envio um lembrete com a localização da clínica.',
          },
        ],
      },
      {
        id: 'dent-alinhador',
        label: 'Alinhadores & Lentes (Instagram)',
        contactName: 'Juliana Vasconcelos',
        contactContext: 'Perguntou "qual o valor?" vindo de campanha de estética dental',
        crmOutcome: 'Objeção de preço convertida em avaliação 3D · Lembrete automático programado 2h antes.',
        timeSavedLabel: 'Lead quente convertido em 3 minutos',
        messages: [
          {
            sender: 'cliente',
            time: '12:34',
            text: 'Oi! Vi o vídeo de vocês sobre alinhador invisível. Qual o preço?',
          },
          {
            sender: 'ia',
            time: '12:34',
            text: 'Oi Juliana, tudo bem? Que alegria receber sua mensagem! Aqui fazemos o escaneamento digital 3D sem massinha, onde você já vê a previsão do seu novo sorriso na hora.',
          },
          {
            sender: 'ia',
            time: '12:35',
            text: 'O investimento varia conforme a quantidade de alinhadores do seu caso e pode ser parcelado mensalmente. Quer garantir seu escaneamento com a Dra. Camila esta semana? Tenho quinta às 14h ou sexta às 10h30.',
          },
          {
            sender: 'cliente',
            time: '12:37',
            text: 'Amei saber que tem escaneamento 3D! Pode marcar quinta às 14h.',
          },
        ],
      },
      {
        id: 'dent-followup',
        label: 'Follow-up Orçamento + Anti-Falta',
        contactName: 'Patrícia Almeida',
        contactContext: 'Avaliação de clareamento + facetas feita há 5 dias sem retorno',
        crmOutcome: 'Orçamento recuperado automaticamente pelo Follow-up · Entrada PIX paga na conversa.',
        timeSavedLabel: 'Receita recuperada no piloto automático',
        messages: [
          {
            sender: 'ia',
            time: '10:05',
            text: 'Oi Patrícia, tudo bem? Passando com carinho para saber se ficou alguma dúvida sobre o plano de clareamento + facetas que a Dra. Camila montou para você na semana passada.',
          },
          {
            sender: 'cliente',
            time: '10:19',
            text: 'Oi! Desculpa a correria, eu quero fazer sim! Só queria ver se consigo começar no sábado de manhã.',
          },
          {
            sender: 'ia',
            time: '10:19',
            text: 'Imagina, entendemos a correria! Temos uma vaga especial neste sábado às 09h30. Posso confirmar para você e enviar o PIX da primeira parcela para já deixar tudo reservado?',
          },
          {
            sender: 'cliente',
            time: '10:21',
            text: 'Pode sim! Manda o PIX que já confirmo agora.',
          },
        ],
      },
    ],
    specializedTeam: [
      {
        name: 'Ana · Recepção Acolhedora',
        role: 'Boas-vindas e Triagem Clínica',
        responsibility: 'Atende leads do Instagram/Google em segundos, acolhe urgências e recebe fotos de exames/panorâmicas.',
      },
      {
        name: 'Bia · Planos & Tratamentos',
        role: 'Implantes, Alinhadores e Estética',
        responsibility: 'Explica diferenciais sem banalizar preço, destaca itens do catálogo e resgata orçamentos parados.',
      },
      {
        name: 'Clara · Agenda Anti-Falta & Retorno',
        role: 'Google Calendar e Fidelização',
        responsibility: 'Confirma consultas no WhatsApp, reduz no-show e reativa pacientes para profilaxia a cada 6 meses.',
      },
    ],
    roiDefaults: {
      leadsPerWeek: 35,
      avgTicket: 2400,
      missedPercent: 30,
      ticketLabel: 'Ticket médio do tratamento (R$)',
      leadsLabel: 'Novos pacientes no WhatsApp / semana',
      missedLabel: 'Leads perdidos ou faltas na agenda (%)',
      clientSingular: 'tratamento',
      clientPlural: 'tratamentos',
    },
    testimonial: {
      quote:
        'Antes eu pagava tráfego no Instagram e metade das mensagens ficava sem resposta enquanto eu atendia na cadeira. Agora cada paciente é acolhido na hora, chega na clínica já sabendo do escaneamento 3D e nossas faltas despencaram.',
      name: 'Dr. Felipe Nogueira',
      role: 'Implantodontista e Diretor Clínico',
      city: 'Campinas, SP',
      outcome: '14 avaliações extras/mês recuperadas e redução de 58% no no-show',
    },
  },
  medicos: {
    key: 'medicos',
    nicheId: 'clinica',
    councilTag: 'CFM · Res. 2.336/2023',
    tabLabel: 'Para Médicos e Clínicas',
    kicker: 'Medicina & Clínicas · Conformidade CFM (Resolução 2.336/2023)',
    headline: 'Você no consultório ou centro cirúrgico. Sua secretária de IA acolhendo cada paciente com sigilo no WhatsApp.',
    subheadline:
      'Enquanto você realiza consultas, laudos ou procedimentos hospitalares, o assistente médico responde dúvidas sobre especialidades, convênios e preparo de exames em segundos — sem diagnóstico automático e com agendamento direto no Google Calendar.',
    ethicsNote:
      'Operação alinhada à Resolução CFM nº 2.336/2023 e à LGPD de dados sensíveis: sem promessas de cura, sem prescrição automatizada e com orientação ética para consulta presencial ou telemedicina.',
    primaryCtaLabel: 'Ativar Funcionário de IA para Medicina',
    sampleCompanyName: 'Instituto Vida Plena Medicina',
    heroMetrics: [
      { value: '< 12s', label: 'Acolhimento inicial 24h' },
      { value: '-54%', label: 'Redução de faltas na agenda' },
      { value: '100%', label: 'Sigilo e ética CFM preservados' },
    ],
    pillars: [
      {
        index: '01',
        title: 'Triagem de Especialidade, Convênios e Particular',
        beforePain:
          'Pacientes mandam mensagem à noite perguntando se aceita o plano, qual o valor da consulta particular ou se o médico atende telemedicina — e agendam na clínica concorrente pela manhã.',
        afterRelief:
          'A IA responde imediatamente quais planos, reembolsos e modalidades a clínica oferece, explica o preparo prévio e já conduz para o agendamento organizado.',
      },
      {
        index: '02',
        title: 'Recebimento de Guias, Pedidos e Carteirinhas por Foto',
        beforePain:
          'A recepção perde horas pedindo foto legível da carteirinha do convênio, pedido médico e exames anteriores em conversas desorganizadas.',
        afterRelief:
          'O assistente solicita e lê as fotos de guias e carteirinhas automaticamente, registra os dados na ficha do paciente e deixa tudo pronto antes da chegada na clínica.',
      },
      {
        index: '03',
        title: 'Confirmação Anti-Falta e Fila de Encaixe Automática',
        beforePain:
          'Desmarcações de última hora deixam horários nobres ociosos na agenda do especialista e reduzem o faturamento mensal da clínica.',
        afterRelief:
          'Confirma consultas 48h e 24h antes, envia localização e orientações de jejum/preparo e, se alguém reagendar, aciona pacientes da fila de espera automaticamente.',
      },
      {
        index: '04',
        title: 'Retorno de Exames e Acompanhamento Humanizado',
        beforePain:
          'Pacientes esquecem de agendar o retorno dentro do prazo ou abandonam o acompanhamento preventivo anual.',
        afterRelief:
          'Lembra o prazo ideal de retorno com exames prontos e envia check-ups periódicos respeitando a privacidade e o tom acolhedor do seu consultório.',
      },
    ],
    dayInTheLife: [
      {
        time: '08:15',
        entrepreneurDoing: 'Iniciando o primeiro atendimento ambulatorial da manhã',
        aiEmployeeDid: 'Confirmou 11 consultas de amanhã e preencheu 1 encaixe de cancelamento',
        resultLabel: 'Agenda 100% ocupada',
      },
      {
        time: '12:40',
        entrepreneurDoing: 'Em cirurgia ou visita hospitalar sem acesso ao celular',
        aiEmployeeDid: 'Acolheu 4 novos pacientes particulares, recebeu carteirinhas e agendou avaliações',
        resultLabel: '4 novas consultas marcadas',
      },
      {
        time: '16:50',
        entrepreneurDoing: 'Finalizando evoluções de prontuário e laudos',
        aiEmployeeDid: 'Enviou instruções de preparo de exame e link de teleconsulta para pacientes da semana',
        resultLabel: 'Zero dúvidas de última hora',
      },
      {
        time: '21:10',
        entrepreneurDoing: 'Descansando em casa com a família',
        aiEmployeeDid: 'Respondeu paciente sobre retorno cardiológico e bloqueou horário na quarta às 10h',
        resultLabel: 'Consulta garantida fora do expediente',
      },
    ],
    scenarios: [
      {
        id: 'med-particular',
        label: 'Consulta Particular & Reembolso',
        contactName: 'Patrícia Vasconcelos',
        contactContext: 'Chegou pelo Google buscando Endocrinologia',
        timeSavedLabel: '14 min economizados',
        messages: [
          {
            sender: 'cliente',
            text: 'Boa noite! A Dra. Helena atende Bradesco Saúde? Queria marcar uma consulta de rotina e exames hormonais.',
            time: '20:42',
          },
          {
            sender: 'ia',
            text: 'Boa noite, Patrícia! A Dra. Helena realiza atendimento particular com emissão completa de nota fiscal e relatório médico para você solicitar reembolso junto ao Bradesco Saúde. A consulta inclui avaliação detalhada e revisão de exames. Posso verificar os horários desta semana?',
            time: '20:42',
          },
          {
            sender: 'cliente',
            text: 'Ah que ótimo saber do reembolso! Tenho exames do mês passado em PDF, posso mandar aqui?',
            time: '20:44',
          },
          {
            sender: 'ia',
            text: 'Pode enviar sim, Patrícia — eles ficam anexados com sigilo na sua pré-ficha para a Dra. Helena revisar na consulta. Temos quinta às 15h30 ou sexta às 09h30. Qual fica melhor para você?',
            time: '20:44',
            attachmentLabel: 'Pré-ficha segura + orientações de consulta',
          },
        ],
        crmOutcome: 'Paciente qualificada como Particular/Reembolso, horário reservado no Calendar e pré-ficha pronta.',
      },
      {
        id: 'med-guia',
        label: 'Envio de Guia & Preparo de Exame',
        contactName: 'Eduardo Santana',
        contactContext: 'Agendamento de ecocardiograma e retorno',
        timeSavedLabel: '11 min economizados',
        messages: [
          {
            sender: 'cliente',
            text: 'Oi, meu médico pediu esses exames aqui, vocês fazem na clínica?',
            time: '11:05',
            attachmentLabel: 'Foto: Pedido médico + Carteirinha do convênio',
          },
          {
            sender: 'ia',
            text: 'Olá Eduardo! Recebi a foto do seu pedido e da carteirinha. Realizamos sim o Ecocardiograma Transtorácico e o Eletrocardiograma aqui na clínica, com cobertura do seu plano.',
            time: '11:05',
          },
          {
            sender: 'cliente',
            text: 'Precisa de jejum? Tem horário na terça de manhã?',
            time: '11:07',
          },
          {
            sender: 'ia',
            text: 'Não precisa de jejum — apenas recomendamos roupas confortáveis. Temos terça às 08h40 com a equipe de cardiologia. Posso confirmar e já enviar a guia para autorização prévia?',
            time: '11:07',
          },
        ],
        crmOutcome: 'Guia encaminhada à recepção para autorização e exame agendado com lembrete automático 24h antes.',
      },
      {
        id: 'med-retorno',
        label: 'Confirmação Anti-Falta & Encaixe',
        contactName: 'Fernanda Lemos',
        contactContext: 'Lembrete automático 24h antes da consulta',
        timeSavedLabel: 'Agenda protegida',
        messages: [
          {
            sender: 'ia',
            text: 'Olá Fernanda! Passando para confirmar sua consulta com o Dr. Ricardo amanhã, quarta-feira, às 14h00 na Clínica Vida Plena. Podemos manter confirmada?',
            time: '14:00',
          },
          {
            sender: 'cliente',
            text: 'Nossa, ainda bem que avisou! Tive um imprevisto no trabalho, consigo remarcar para sexta?',
            time: '14:04',
          },
          {
            sender: 'ia',
            text: 'Sem problemas, Fernanda! Remarquei para sexta às 11h00 e liberei o horário de amanhã para nossa fila de encaixe. Já atualizei seu lembrete com a localização da clínica.',
            time: '14:04',
          },
          {
            sender: 'cliente',
            text: 'Perfeito, muito obrigada pela agilidade!',
            time: '14:05',
          },
        ],
        crmOutcome: 'Reagendamento feito sem intervenção humana e horário vago oferecido à fila de espera em 2 minutos.',
      },
    ],
    specializedTeam: [
      {
        name: 'Helena · Recepção Clínica',
        role: 'Acolhimento Ético e Triagem',
        responsibility: 'Atende novos pacientes 24h, esclarece especialidades, convênios e reembolso sem emitir diagnóstico.',
      },
      {
        name: 'Laura · Documentos & Preparo',
        role: 'Guias, Carteirinhas e Orientações',
        responsibility: 'Recebe fotos de pedidos médicos, organiza a pré-ficha e envia orientações claras de preparo.',
      },
      {
        name: 'Sofia · Agenda & Retornos',
        role: 'Google Calendar e Anti-Falta',
        responsibility: 'Confirma consultas, aciona fila de encaixe em cancelamentos e lembra retornos de acompanhamento.',
      },
    ],
    roiDefaults: {
      leadsPerWeek: 45,
      avgTicket: 550,
      missedPercent: 28,
      ticketLabel: 'Valor médio da consulta / exame (R$)',
      leadsLabel: 'Novos pacientes no WhatsApp / semana',
      missedLabel: 'Contatos perdidos ou faltas na agenda (%)',
      clientSingular: 'consulta',
      clientPlural: 'consultas',
    },
    testimonial: {
      quote:
        'Nossa recepção vivia sobrecarregada no telefone enquanto pacientes particulares desistiam no WhatsApp. Hoje 90% dos agendamentos, confirmações e orientações de preparo acontecem sozinhos com total elegância e respeito às normas do CFM.',
      name: 'Dra. Renata Figueiredo',
      role: 'Médica Endocrinologista e Sócia-Fundadora',
      city: 'Belo Horizonte, MG',
      outcome: '32 consultas extras/mês preenchidas e redução de 61% nas faltas',
    },
  },
  contadores: {
    key: 'contadores',
    nicheId: 'advocacia',
    councilTag: 'CFC / CRC · Ética Contábil',
    tabLabel: 'Para Contadores e BPO Financeiro',
    kicker: 'Contabilidade Consultiva & BPO · Conformidade CFC / CRC (CEPC)',
    headline: 'Você no planejamento tributário e fechamento. Seu funcionário de IA coletando documentos e qualificando novos CNPJs.',
    subheadline:
      'Quem comanda um escritório contábil sabe o caos das semanas de fechamento, DAS, folha e Imposto de Renda. Seu assistente atende empresários interessados em abrir ou migrar empresa, cobra notas fiscais pendentes e entrega tudo organizado por departamento.',
    ethicsNote:
      'Comunicação sob o Código de Ética Profissional do Contador (NBC PG 01 / CFC): informativa, sigilosa, sem aviltamento de honorários e sem promessas indevidas de elisão fiscal.',
    primaryCtaLabel: 'Ativar Funcionário de IA para Contabilidade',
    sampleCompanyName: 'Vértice Contabilidade & BPO',
    heroMetrics: [
      { value: '< 15s', label: 'Resposta a novos empresários' },
      { value: '-70%', label: 'Tempo cobrando notas e extratos' },
      { value: '24/7', label: 'Triagem Fiscal, DP e Societário' },
    ],
    pillars: [
      {
        index: '01',
        title: 'Triagem de Abertura de CNPJ e Troca de Contador',
        beforePain:
          'Empreendedores pedem orçamento de abertura ou migração de MEI para ME no WhatsApp, mas sua equipe está fechando folha e responde só dois dias depois.',
        afterRelief:
          'A IA coleta atividade (CNAE), faturamento estimado, número de sócios e cidade em 2 minutos e já agenda a reunião diagnóstica com o sócio contador.',
      },
      {
        index: '02',
        title: 'Coleta Mensal Automática de Notas, Extratos e Folha',
        beforePain:
          'Analistas perdem horas cobrando extrato bancário, XML de notas e holerites cliente por cliente perto do vencimento das guias.',
        afterRelief:
          'Dispara lembretes educados no WhatsApp, recebe PDFs/fotos, confere se faltou algum documento e atualiza o status no painel automaticamente.',
      },
      {
        index: '03',
        title: 'Roteamento Inteligente para Fiscal, DP e Societário',
        beforePain:
          'Tudo cai no mesmo WhatsApp e o sócio precisa ler dezenas de áudios para saber se é dúvida de férias, nota fiscal ou certidão negativa.',
        afterRelief:
          'Transcreve áudios, classifica o assunto entre Fiscal, Departamento Pessoal, Contábil ou Societário e direciona com resumo pronto para o responsável.',
      },
      {
        index: '04',
        title: 'Propostas de Honorários, IRPF e Cobrança PIX',
        beforePain:
          'Orçamentos de Imposto de Renda e mensalidades recorrentes esfriam por falta de acompanhamento estruturado.',
        afterRelief:
          'Envia checklist de documentos do IRPF, acompanha propostas comerciais paradas com follow-up elegante e confirma taxas societárias via PIX.',
      },
    ],
    dayInTheLife: [
      {
        time: '08:30',
        entrepreneurDoing: 'Revisando planejamento tributário do Simples vs Lucro Presumido',
        aiEmployeeDid: 'Cobrou extratos bancários de 18 clientes e arquivou 14 PDFs recebidos',
        resultLabel: 'Fechamento adiantado em 3 dias',
      },
      {
        time: '11:20',
        entrepreneurDoing: 'Em reunião estratégica com cliente de BPO Financeiro',
        aiEmployeeDid: 'Qualificou 3 leads de migração MEI → ME e agendou diagnósticos para amanhã',
        resultLabel: '3 novos contratos no funil',
      },
      {
        time: '15:45',
        entrepreneurDoing: 'Auditando entrega de obrigações acessórias do mês',
        aiEmployeeDid: 'Respondeu 26 dúvidas repetitivas sobre guia DAS, pró-labore e emissão de NFS-e',
        resultLabel: 'Equipe focada no estratégico',
      },
      {
        time: '20:00',
        entrepreneurDoing: 'Jantando fora do escritório',
        aiEmployeeDid: 'Acolheu médico querendo abrir CNPJ para plantões e coletou CRM e previsão de faturamento',
        resultLabel: 'Lead quente pronto para proposta',
      },
    ],
    scenarios: [
      {
        id: 'cont-cnpj',
        label: 'Abertura de CNPJ & Regime',
        contactName: 'Thiago Mendonça',
        contactContext: 'Desenvolvedor buscando abrir empresa de serviços',
        timeSavedLabel: '18 min economizados',
        messages: [
          {
            sender: 'cliente',
            text: 'Olá! Vou começar a prestar serviço para uma empresa de fora e preciso abrir um CNPJ. Quanto fica por mês?',
            time: '19:14',
          },
          {
            sender: 'ia',
            text: 'Olá Thiago! Atendemos muitos profissionais de tecnologia e exportação de serviços. Para montarmos uma estimativa técnica correta — sem chute de imposto — você sabe aproximadamente o faturamento mensal previsto e se será sociedade ou individual?',
            time: '19:14',
          },
          {
            sender: 'cliente',
            text: 'Individual, cerca de R$ 22 mil por mês, moro em Curitiba.',
            time: '19:16',
          },
          {
            sender: 'ia',
            text: 'Perfeito! Nesse perfil vale comparar Fator R no Simples Nacional e isenções de exportação. Posso agendar um diagnóstico rápido de 15 min com nosso contador amanhã às 10h00 ou 14h30 para apresentar o estudo tributário completo?',
            time: '19:16',
            attachmentLabel: 'Checklist de abertura de CNPJ (RG, IPTU e Gov.br)',
          },
        ],
        crmOutcome: 'Lead classificado como Abertura CNPJ · Exportação de Serviços, reunião agendada e checklist enviado.',
      },
      {
        id: 'cont-coleta',
        label: 'Coleta Mensal de Documentos',
        contactName: 'Mercadinho Bela Vista',
        contactContext: 'Follow-up automático de fechamento mensal',
        timeSavedLabel: '25 min economizados',
        messages: [
          {
            sender: 'ia',
            text: 'Bom dia, Sr. Marcos! Para entregarmos o fechamento de outubro sem atraso na guia DAS, faltam apenas o extrato bancário PJ em PDF e as notas de compra da última semana. Consegue enviar por aqui mesmo?',
            time: '09:05',
          },
          {
            sender: 'cliente',
            text: 'Mandei o extrato agora! As notas mando às 14h.',
            time: '09:18',
            attachmentLabel: 'PDF: Extrato_PJ_Outubro.pdf',
          },
          {
            sender: 'ia',
            text: 'Recebido e conferido! Já encaminhei o extrato ao departamento contábil. Deixo um lembrete gentil agendado para às 14h30 sobre as notas fiscais, combinado?',
            time: '09:18',
          },
          {
            sender: 'cliente',
            text: 'Combinado, muito obrigado!',
            time: '09:19',
          },
        ],
        crmOutcome: 'Extrato anexado à ficha do cliente e follow-up automático programado para 14h30.',
      },
      {
        id: 'cont-dp',
        label: 'Triagem de Departamento Pessoal',
        contactName: 'Oficina Central Auto',
        contactContext: 'Solicitação de admissão via áudio',
        timeSavedLabel: '12 min economizados',
        messages: [
          {
            sender: 'cliente',
            text: '[Áudio 1m32s] Preciso registrar um mecânico novo que começa segunda, qual exame precisa fazer e o que vocês precisam dele?',
            time: '15:10',
            attachmentLabel: 'Áudio transcrito automaticamente (1m32s)',
          },
          {
            sender: 'ia',
            text: 'Entendido! Para registrar o novo colaborador antes de segunda (e cumprir o prazo do eSocial), precisamos do exame admissional (ASO), RG/CPF, carteira digital, comprovante de residência e dados bancários. Já enviei o checklist completo abaixo.',
            time: '15:10',
            attachmentLabel: 'Checklist Admissão eSocial + Prazo de Envio',
          },
          {
            sender: 'cliente',
            text: 'Show, vou pedir pro rapaz mandar os documentos hoje ainda.',
            time: '15:12',
          },
          {
            sender: 'ia',
            text: 'Perfeito! Assim que você encaminhar as fotos aqui no WhatsApp, eu organizo o dossiê e aviso imediatamente o Departamento Pessoal para gerar o contrato.',
            time: '15:12',
          },
        ],
        crmOutcome: 'Demanda roteada para fila DP com resumo do áudio e checklist de admissão aberto.',
      },
    ],
    specializedTeam: [
      {
        name: 'Henrique · Comercial & Novos CNPJs',
        role: 'Qualificação Consultiva',
        responsibility: 'Coleta regime, faturamento, CNAE e sócios e agenda reuniões de diagnóstico tributário.',
      },
      {
        name: 'Camila · Coleta Fiscal & BPO',
        role: 'Documentos Mensais sem Atraso',
        responsibility: 'Solicita extratos, XMLs e comprovantes no WhatsApp e acompanha pendências de fechamento.',
      },
      {
        name: 'Beatriz · Triagem DP & Societário',
        role: 'Atendimento ao Cliente Ativo',
        responsibility: 'Responde dúvidas frequentes de guias, férias e admissões e encaminha casos complexos resumidos.',
      },
    ],
    roiDefaults: {
      leadsPerWeek: 20,
      avgTicket: 1800,
      missedPercent: 32,
      ticketLabel: 'Honorário inicial + 1º trimestre (R$)',
      leadsLabel: 'Empresários e clientes no WhatsApp / semana',
      missedLabel: 'Orçamentos perdidos por demora (%)',
      clientSingular: 'contrato',
      clientPlural: 'contratos',
    },
    testimonial: {
      quote:
        'Em época de fechamento e Imposto de Renda, a gente deixava novos empresários esperando resposta. Com o ZapSaaSPro, a coleta de documentos virou automática e nossa equipe fechou 9 novos contratos recorrentes em 60 dias.',
      name: 'Contador Marcelo Peixoto',
      role: 'Sócio-Diretor · CRC-SP Ativo',
      city: 'São Paulo, SP',
      outcome: '19h/semana devolvidas ao time e +9 clientes mensais recorrentes',
    },
  },
  imobiliarias: {
    key: 'imobiliarias',
    nicheId: 'imobiliaria',
    councilTag: 'CRECI / COFECI',
    tabLabel: 'Para Corretores e Imobiliárias',
    kicker: 'Mercado Imobiliário · Conformidade CRECI / COFECI',
    headline: 'Você na visita ou fechando escritura. Seu funcionário de IA qualificando leads de portais e agendando visitas em segundos.',
    subheadline:
      'No mercado imobiliário, responder 20 minutos depois significa perder o comprador para outro corretor. Seu assistente atende leads do ZAP, VivaReal e Instagram em segundos, verifica renda, FGTS e entrada, envia plantas e marca a visita direto na sua agenda.',
    ethicsNote:
      'Atendimento transparente conforme normas do CRECI/COFECI: apresenta informações fidedignas de metragem, valores de tabela e disponibilidade sujeita à confirmação, com registro de atendimento para proteger sua intermediação.',
    primaryCtaLabel: 'Ativar Funcionário de IA para Imobiliária',
    sampleCompanyName: 'Horizonte Imóveis & Negócios',
    heroMetrics: [
      { value: '< 10s', label: 'Resposta a leads de portais' },
      { value: '3.2×', label: 'Mais visitas qualificadas' },
      { value: '24/7', label: 'Plantão de vendas e locação' },
    ],
    pillars: [
      {
        index: '01',
        title: 'Qualificação Real de Compra, Financiamento e FGTS',
        beforePain:
          'Corretores gastam combustível e tempo mostrando imóveis para curiosos fora da faixa de orçamento ou sem aprovação de crédito.',
        afterRelief:
          'A IA pergunta bairro desejado, quartos, faixa de valor, uso de FGTS ou permuta e entrega o lead já qualificado com perfil completo no CRM.',
      },
      {
        index: '02',
        title: 'Envio Instantâneo de Plantas, Book PDF e Simulação',
        beforePain:
          'O comprador clica no anúncio às 22h no Instagram e só recebe a tabela e as fotos na tarde seguinte, quando já esfriou.',
        afterRelief:
          'Envia imediatamente fotos selecionadas do catálogo, PDF do empreendimento, estimativa de entrada/parcela e já sugere dois horários para visita.',
      },
      {
        index: '03',
        title: 'Agendamento de Visitas + Confirmação Anti-Bolo',
        beforePain:
          'Você se desloca até o imóvel, pega a chave na portaria e o cliente esquece da visita ou desmarca em cima da hora.',
        afterRelief:
          'Agenda no Google Calendar do corretor responsável, envia o endereço com ponto de referência e confirma presença 3 horas antes da visita.',
      },
      {
        index: '04',
        title: 'Reativação de Base Antiga e Captação de Proprietários',
        beforePain:
          'Centenas de leads antigos e proprietários interessados em anunciar ficam parados no WhatsApp sem acompanhamento.',
        afterRelief:
          'Dispara follow-up inteligente quando entra um imóvel compatível ou uma condição de lançamento e coleta matrícula/fotos de novos imóveis para captação.',
      },
    ],
    dayInTheLife: [
      {
        time: '09:10',
        entrepreneurDoing: 'Apresentando apartamento decorado para casal comprador',
        aiEmployeeDid: 'Atendeu 7 leads vindos do VivaReal e Instagram e qualificou 3 com FGTS aprovado',
        resultLabel: '3 visitas quentes agendadas',
      },
      {
        time: '13:30',
        entrepreneurDoing: 'No cartório acompanhando assinatura de escritura',
        aiEmployeeDid: 'Confirmou 4 visitas da tarde e enviou localização + ficha técnica aos compradores',
        resultLabel: 'Zero bolos na agenda',
      },
      {
        time: '17:40',
        entrepreneurDoing: 'Captando novo sobrado de alto padrão com proprietário',
        aiEmployeeDid: 'Reativou 15 leads da base que buscavam 3 suítes no bairro e marcou 2 pré-visitas',
        resultLabel: 'Imóvel com interessados no dia 1',
      },
      {
        time: '22:15',
        entrepreneurDoing: 'Descansando após um dia intenso de visitas',
        aiEmployeeDid: 'Enviou book e simulação de financiamento para investidor e reservou visita no sábado às 10h',
        resultLabel: 'Plantão 24h sem perder comissão',
      },
    ],
    scenarios: [
      {
        id: 'imob-portal',
        label: 'Lead de Portal + FGTS',
        contactName: 'Rodrigo & Larissa',
        contactContext: 'Interesse em apartamento 3 dormitórios (Anúncio Instagram)',
        timeSavedLabel: '16 min economizados',
        messages: [
          {
            sender: 'cliente',
            text: 'Oi! Vi o apartamento de 3 quartos no Jardim Europa. Ainda está disponível? Aceita FGTS?',
            time: '21:34',
          },
          {
            sender: 'ia',
            text: 'Olá! Sim, temos unidade disponível no Residencial Jardim Europa (94m², 2 vagas, lazer completo) e aceita financiamento bancário com uso de FGTS na entrada. Vocês pretendem comprar para moradia própria ou investimento?',
            time: '21:34',
          },
          {
            sender: 'cliente',
            text: 'Para morar! Temos cerca de R$ 130 mil entre entrada e FGTS.',
            time: '21:36',
          },
          {
            sender: 'ia',
            text: 'Excelente perfil — já cobre perfeitamente a entrada mínima! Acabei de enviar a planta humanizada e uma estimativa de parcelas. Conseguem visitar amanhã às 17h ou sábado às 10h30 com o corretor responsável?',
            time: '21:36',
            attachmentLabel: 'Planta 94m² + Tabela referencial de financiamento',
          },
        ],
        crmOutcome: 'Lead qualificado (Entrada + FGTS R$ 130k), movido para Visita Agendada e corretor notificado.',
      },
      {
        id: 'imob-locacao',
        label: 'Triagem de Locação & Garantias',
        contactName: 'Juliana Ferreira',
        contactContext: 'Busca de apartamento mobiliado para mudança em 30 dias',
        timeSavedLabel: '10 min economizados',
        messages: [
          {
            sender: 'cliente',
            text: 'Boa tarde! O apto mobiliado perto do metrô aceita pet pequeno? Quais garantias vocês trabalham?',
            time: '14:12',
          },
          {
            sender: 'ia',
            text: 'Boa tarde, Juliana! Esse condomínio aceita pet de pequeno porte sim. Trabalhamos com Seguro Fiança, CredPago (cartão de crédito) ou Título de Capitalização, com análise 100% digital em até 24h.',
            time: '14:12',
          },
          {
            sender: 'cliente',
            text: 'Ótimo, uso CredPago! Quero conhecer amanhã no almoço.',
            time: '14:14',
          },
          {
            sender: 'ia',
            text: 'Perfeito! Reservei sua visita para amanhã às 12h30. Vou te enviar a localização exata e o checklist rápido caso queira já deixar a pré-análise pronta.',
            time: '14:14',
          },
        ],
        crmOutcome: 'Garantia definida (CredPago), visita marcada e ficha de locação aberta no CRM.',
      },
      {
        id: 'imob-captacao',
        label: 'Captação de Proprietário',
        contactName: 'Sr. Antônio Carlos',
        contactContext: 'Proprietário querendo anunciar casa para venda',
        timeSavedLabel: '20 min economizados',
        messages: [
          {
            sender: 'cliente',
            text: 'Olá, quero colocar minha casa no condomínio Vila Real à venda com vocês.',
            time: '10:22',
          },
          {
            sender: 'ia',
            text: 'Olá Sr. Antônio! Será um prazer avaliar e divulgar sua casa com nossa carteira de compradores qualificados no Vila Real. Para agilizar a visita técnica do corretor, quantos quartos e qual a metragem aproximada?',
            time: '10:22',
          },
          {
            sender: 'cliente',
            text: 'São 4 suítes, 310m² de área construída, piscina aquecida. Documentação toda ok.',
            time: '10:25',
          },
          {
            sender: 'ia',
            text: 'Imóvel de altíssima procura! Já sinalizei nosso diretor de captação para agendar a sessão de fotos profissionais e o estudo comparativo de mercado. Prefere visita na quinta pela manhã ou sexta à tarde?',
            time: '10:25',
          },
        ],
        crmOutcome: 'Nova captação alto padrão registrada no pipeline com prioridade e visita técnica agendada.',
      },
    ],
    specializedTeam: [
      {
        name: 'Lucas · Plantão de Portais 24h',
        role: 'Qualificação de Compra e FGTS',
        responsibility: 'Responde ZAP, VivaReal, OLX e Instagram em segundos, filtra orçamento e separa compradores reais.',
      },
      {
        name: 'Marina · Agenda de Visitas',
        role: 'Google Calendar e Anti-Bolo',
        responsibility: 'Coordena horários dos corretores, envia localização e confirma presença 3h antes da visita.',
      },
      {
        name: 'Bruno · Locação & Captação',
        role: 'Garantias e Novos Imóveis',
        responsibility: 'Explica garantias locatícias, recebe documentos e acolhe proprietários querendo anunciar.',
      },
    ],
    roiDefaults: {
      leadsPerWeek: 40,
      avgTicket: 9500,
      missedPercent: 35,
      ticketLabel: 'Comissão média por venda / contrato (R$)',
      leadsLabel: 'Leads de portais e Instagram / semana',
      missedLabel: 'Leads esfriados por demora no atendimento (%)',
      clientSingular: 'fechamento',
      clientPlural: 'fechamentos',
    },
    testimonial: {
      quote:
        'A velocidade de resposta decide quem leva a comissão. Antes perdíamos leads do domingo à noite para a concorrência; hoje nossa IA responde em 8 segundos, envia a planta e segunda de manhã o corretor já acorda com visitas confirmadas.',
      name: 'Corretora Andréa Vasconcelos',
      role: 'Diretora Comercial · CRECI-SP',
      city: 'São José dos Campos, SP',
      outcome: '3,4× mais visitas realizadas e 4 vendas extras no primeiro trimestre',
    },
  },
  estetica: {
    key: 'estetica',
    nicheId: 'estetica',
    councilTag: 'ANVISA · CFBM / CFF',
    tabLabel: 'Para Clínicas de Estética e Harmonização',
    kicker: 'Estética Avançada & Harmonização · Conformidade ANVISA / CFBM / CFF',
    headline: 'Você em atendimento na cabine. Sua consultora de IA valorizando sua avaliação presencial e lotando sua agenda.',
    subheadline:
      'Clientes de harmonização, bioestimuladores, laser e skincare chegam pelo Instagram cheios de dúvidas e pedindo "quanto custa?". Seu assistente acolhe com sofisticação, explica os protocolos sem prometer resultados padronizados e agenda a avaliação presencial com sinal PIX.',
    ethicsNote:
      'Protocolo comunicacional alinhado às diretrizes da ANVISA e dos conselhos de Biomedicina/Farmácia/Estética: valoriza a avaliação clínica individualizada, não exibe promessas garantidas de antes/depois e orienta cuidados pré e pós-procedimento.',
    primaryCtaLabel: 'Ativar Funcionário de IA para Estética',
    sampleCompanyName: 'Atelier Lumière Estética Avançada',
    heroMetrics: [
      { value: '< 15s', label: 'Atendimento a leads do Instagram' },
      { value: '+42%', label: 'Conversão em avaliação presencial' },
      { value: '100%', label: 'Retorno de manutenção lembrado' },
    ],
    pillars: [
      {
        index: '01',
        title: 'Contorno Elegante do "Quanto Custa?" no Direct/WhatsApp',
        beforePain:
          'Pacientes perguntam preço de toxina ou preenchimento no WhatsApp e somem quando recebem apenas uma tabela fria ou demora na resposta.',
        afterRelief:
          'A IA acolhe o objetivo estético, explica que cada protocolo depende da avaliação anatômica personalizada e conduz suavemente para a consulta avaliativa.',
      },
      {
        index: '02',
        title: 'Pré-Anamnese, Contraindicações e Termo Antes da Cabine',
        beforePain:
          'A paciente chega na clínica e só na hora descobre que tomou medicação incompatível ou esqueceu os cuidados prévios do laser.',
        afterRelief:
          'Envia questionário rápido de pré-anamnese e orientações pré-procedimento no WhatsApp, garantindo segurança sanitária e zero atraso na cabine.',
      },
      {
        index: '03',
        title: 'Reserva de Horário com Sinal PIX & Confirmação Anti-Falta',
        beforePain:
          'Horários longos de procedimentos ficam vazios porque a cliente esqueceu ou desistiu sem avisar.',
        afterRelief:
          'Confirma automaticamente 24h antes e pode gerar sinal PIX opcional (abatido no tratamento) com baixa instantânea na agenda.',
      },
      {
        index: '04',
        title: 'Pós-Procedimento Acolhedor e Retorno de Manutenção',
        beforePain:
          'A clínica vende uma sessão avulsa e esquece de chamar a cliente 4 a 6 meses depois para a manutenção de rotina.',
        afterRelief:
          'Envia mensagem carinhosa de cuidados no dia seguinte ao procedimento e reativa automaticamente no ciclo ideal de retoque ou protocolo sazonal.',
      },
    ],
    dayInTheLife: [
      {
        time: '09:20',
        entrepreneurDoing: 'Realizando aplicação de bioestimulador de colágeno em cabine',
        aiEmployeeDid: 'Atendeu 6 leads de anúncio do Instagram sobre harmonização e agendou 3 avaliações',
        resultLabel: '3 novas avaliações na semana',
      },
      {
        time: '13:15',
        entrepreneurDoing: 'Almoçando entre atendimentos da tarde',
        aiEmployeeDid: 'Enviou guia de cuidados pós-laser para 4 clientes de ontem e confirmou agenda de amanhã',
        resultLabel: 'Pós-venda impecável e zero faltas',
      },
      {
        time: '17:00',
        entrepreneurDoing: 'Em avaliação facial personalizada com nova paciente',
        aiEmployeeDid: 'Reativou 12 clientes cujo último protocolo completou 5 meses com convite de revisão',
        resultLabel: '5 retornos reagendados na hora',
      },
      {
        time: '21:30',
        entrepreneurDoing: 'Descansando em casa',
        aiEmployeeDid: 'Respondeu dúvidas sobre depilação a laser e skincare e reservou avaliação com sinal PIX',
        resultLabel: 'Faturamento rodando à noite',
      },
    ],
    scenarios: [
      {
        id: 'est-avaliacao',
        label: 'Dúvida de Preço → Avaliação',
        contactName: 'Isabela Moura',
        contactContext: 'Veio do Reels do Instagram sobre bioestimulador',
        timeSavedLabel: '15 min economizados',
        messages: [
          {
            sender: 'cliente',
            text: 'Oi!! Vi o vídeo de vocês sobre bioestimulador de colágeno, qual o valor da sessão?',
            time: '20:11',
          },
          {
            sender: 'ia',
            text: 'Olá Isabela, que bom ter você por aqui! O bioestimulador é maravilhoso para estimular a firmeza natural da pele. Como o número de frascos e o protocolo variam conforme o seu objetivo e avaliação da pele, fazemos sempre uma avaliação personalizada antes de definir o plano.',
            time: '20:11',
          },
          {
            sender: 'cliente',
            text: 'Entendi! Vocês têm horário para avaliação essa semana à tarde?',
            time: '20:13',
          },
          {
            sender: 'ia',
            text: 'Temos sim! Quinta às 16h00 ou sexta às 14h30 com a Dra. Carolina. A taxa da avaliação é abatida integralmente caso você decida iniciar o protocolo. Qual horário prefere reservar?',
            time: '20:13',
            attachmentLabel: 'Guia: Como funciona sua Avaliação Facial 3D',
          },
        ],
        crmOutcome: 'Lead do Instagram convertido para Avaliação Agendada com guia prévio enviado.',
      },
      {
        id: 'est-pos',
        label: 'Pós-Procedimento & Cuidados',
        contactName: 'Vanessa Ribeiro',
        contactContext: 'Acompanhamento automático 24h após procedimento',
        timeSavedLabel: 'Fidelização automática',
        messages: [
          {
            sender: 'ia',
            text: 'Olá Vanessa! Passando para saber como você está se sentindo hoje após o procedimento de ontem. Algum desconforto ou dúvida sobre os cuidados?',
            time: '10:00',
          },
          {
            sender: 'cliente',
            text: 'Estou super bem! Só queria confirmar se já posso treinar hoje à noite.',
            time: '10:08',
          },
          {
            sender: 'ia',
            text: 'Que ótimo saber! Seguindo o protocolo da clínica, recomendamos aguardar 24h completas antes de atividade física intensa e manter proteção solar FPS 50+. Já deixei seu retorno de revisão reservado para daqui a 15 dias!',
            time: '10:08',
          },
          {
            sender: 'cliente',
            text: 'Amei o cuidado de vocês, obrigada!',
            time: '10:09',
          },
        ],
        crmOutcome: 'Pós-venda registrado como satisfeito e retorno de 15 dias confirmado no calendário.',
      },
      {
        id: 'est-retorno',
        label: 'Reativação de Manutenção',
        contactName: 'Cláudia Mendes',
        contactContext: 'Ciclo de manutenção de 5 meses atingido',
        timeSavedLabel: 'Recompra sem tráfego pago',
        messages: [
          {
            sender: 'ia',
            text: 'Olá Cláudia! Tudo bem? Notamos que já faz cerca de 5 meses desde o seu último protocolo de skincare e revitalização aqui no Atelier Lumière. Gostaria de agendar sua revisão de manutenção com a Dra. Carolina?',
            time: '15:00',
          },
          {
            sender: 'cliente',
            text: 'Nossa, passou voando! Quero sim, semana que vem na terça às 17h dá?',
            time: '15:19',
          },
          {
            sender: 'ia',
            text: 'Perfeito, Cláudia! Terça às 17h00 reservado para você. Vou te enviar o lembrete na segunda-feira com todos os detalhes.',
            time: '15:19',
          },
          {
            sender: 'cliente',
            text: 'Combinado, até terça!',
            time: '15:20',
          },
        ],
        crmOutcome: 'Cliente recorrente reativada sem custo de mídia paga e sessão reservada.',
      },
    ],
    specializedTeam: [
      {
        name: 'Vitória · Concierge Instagram & WhatsApp',
        role: 'Acolhimento e Avaliação',
        responsibility: 'Responde leads de anúncios em segundos, valoriza a avaliação individual e explica protocolos com elegância.',
      },
      {
        name: 'Luiza · Pré-Anamnese & Agenda',
        role: 'Segurança e Sinal PIX',
        responsibility: 'Coleta pré-anamnese, envia orientações pré-procedimento e reduz faltas com confirmação inteligente.',
      },
      {
        name: 'Manuela · Pós-Venda & Retornos',
        role: 'Fidelização e Manutenção',
        responsibility: 'Acompanha a cliente 24h após a sessão e reativa automaticamente no ciclo ideal de manutenção.',
      },
    ],
    roiDefaults: {
      leadsPerWeek: 38,
      avgTicket: 1650,
      missedPercent: 32,
      ticketLabel: 'Ticket médio do protocolo estético (R$)',
      leadsLabel: 'Leads do Instagram e indicações / semana',
      missedLabel: 'Interessadas perdidas ou sem retorno (%)',
      clientSingular: 'protocolo',
      clientPlural: 'protocolos',
    },
    testimonial: {
      quote:
        'Nosso tráfego no Instagram gerava muita mensagem à noite e nos fins de semana. O ZapSaaSPro passou a acolher cada cliente com o mesmo refinamento da nossa clínica e triplicou o número de avaliações presenciais fechadas.',
      name: 'Dra. Beatriz Alencar',
      role: 'Biomédica Esteta · CRBM Ativo',
      city: 'Florianópolis, SC',
      outcome: '+21 protocolos fechados/mês e retorno recorrente automatizado',
    },
  },

  consorcio: {
    key: 'consorcio',
    nicheId: 'consorcio',
    councilTag: 'BACEN · Lei 11.795/08',
    tabLabel: 'Para Consultores de Consórcio',
    kicker: 'Consórcio Estratégico · Transparência ABAC e Banco Central',
    headline: 'Você fechando assembleias e cartas grandes. Seu funcionário de IA simulando e qualificando leads no WhatsApp.',
    subheadline:
      'Quem vende consórcio de imóvel, auto ou pesado perde cotas valiosas quando o lead esfria esperando parcela, taxa de administração e estratégia de lance. Seu assistente entrega simulações claras 24h por dia e leva o comprador pronto para a reunião.',
    ethicsNote:
      'Atendimento aderente à Lei do Consórcio (11.795/2008) e às diretrizes do Banco Central e ABAC, sem prometer data de contemplação ou retorno garantido.',
    primaryCtaLabel: 'Ativar Funcionário de IA para Consórcio',
    sampleCompanyName: 'Horizonte Consórcios & Patrimônio',
    heroMetrics: [
      { value: '< 10s', label: 'Simulação inicial no WhatsApp' },
      { value: '24/7', label: 'Triagem de lance e FGTS' },
      { value: '+3,1×', label: 'Mais reuniões qualificadas' },
    ],
    pillars: [
      {
        index: '01',
        title: 'Qualificação instantânea de crédito e prazo',
        beforePain: 'Leads vindos de anúncios mandam "qual a parcela?" à noite e no dia seguinte já fecharam simulação com outro corretor.',
        afterRelief: 'A IA identifica objetivo (imóvel, veículo, pesado ou investimento), faixa de crédito, parcela confortável e prazo em segundos.',
      },
      {
        index: '02',
        title: 'Explicação transparente de lance livre, embutido e FGTS',
        beforePain: 'Repetir áudios de 4 minutos explicando a diferença entre fundo de reserva, taxa administrativa e lances trava sua rotina.',
        afterRelief: 'O assistente explica regras do grupo com clareza, sem prometer contemplação, e registra o potencial de lance no CRM.',
      },
      {
        index: '03',
        title: 'Follow-up cadenciado após assembleia',
        beforePain: 'Contatos que disseram "vou pensar até o mês que vem" somem do radar e deixam cotas paradas na carteira.',
        afterRelief: 'Reativação automática na semana de abertura de novos grupos e após cada assembleia com oferta aderente ao perfil.',
      },
      {
        index: '04',
        title: 'Coleta organizada de documentação para proposta',
        beforePain: 'Cota aprovada atrasa porque falta comprovante de renda, RG ou validação de dados básicos espalhados em conversas.',
        afterRelief: 'A IA solicita os documentos certos com checklist amigável e entrega o dossiê organizado para emissão do contrato.',
      },
    ],
    dayInTheLife: [
      {
        time: '08:15',
        entrepreneurDoing: 'Revisando estratégia de lances para a assembleia da tarde.',
        aiEmployeeDid: 'Qualificou 9 leads que vieram do Instagram durante a madrugada com carta desejada e capacidade de lance.',
        resultLabel: '9 dossiês prontos no CRM',
      },
      {
        time: '11:40',
        entrepreneurDoing: 'Conduzindo fechamento presencial de carta imobiliária de R$ 450 mil.',
        aiEmployeeDid: 'Atendeu pedido de simulação de frota leve, comparou prazos de 60 e 80 meses e agendou call para as 16h.',
        resultLabel: 'Reunião confirmada',
      },
      {
        time: '15:20',
        entrepreneurDoing: 'Acompanhando resultado de contemplação dos clientes ativos.',
        aiEmployeeDid: 'Enviou lembretes de vencimento da parcela mensal e avisou sobre oportunidade de lance embutido no grupo.',
        resultLabel: 'Carteira engajada',
      },
      {
        time: '20:05',
        entrepreneurDoing: 'Descansando com a família sem depender do celular.',
        aiEmployeeDid: 'Explicou diferença entre financiamento e consórcio para um casal e deixou agendamento fechado para amanhã às 10h.',
        resultLabel: 'Lead quente salvo',
      },
    ],
    scenarios: [
      {
        id: 'consorcio-imovel',
        label: 'Carta de imóvel + lance',
        contactName: 'Ricardo Nogueira',
        contactContext: 'Veio do anúncio · Busca R$ 350 mil para apartamento',
        messages: [
          { sender: 'cliente', text: 'Vi o anúncio de consórcio imobiliário sem juros. Como funciona para uma carta de 350 mil?', time: '21:14' },
          { sender: 'ia', text: 'Olá, Ricardo! No consórcio não há juros, apenas taxa administrativa diluída no prazo. Para uma carta de R$ 350 mil, você busca a menor parcela mensal ou pretende usar lance ou FGTS para acelerar a disputa?', time: '21:14' },
          { sender: 'cliente', text: 'Tenho cerca de 60 mil no FGTS e queria parcela perto de R$ 2.100.', time: '21:16' },
          { sender: 'ia', text: 'Excelente perfil! Em grupos imobiliários aderentes, seu FGTS pode compor o lance conforme as regras da administradora. Vale lembrar que a contemplação ocorre exclusivamente por sorteio ou lance em assembleia. Posso reservar 15 min amanhã às 10h para o consultor te apresentar o comparativo real?', time: '21:16' },
          { sender: 'cliente', text: 'Pode ser amanhã às 10h sim!', time: '21:17' },
        ],
        crmOutcome: 'Lead classificado em "Imóvel · Lance/FGTS" com reunião confirmada às 10h.',
        timeSavedLabel: '14 min economizados',
      },
      {
        id: 'consorcio-auto',
        label: 'Troca de veículo / SUV',
        contactName: 'Camila Duarte',
        contactContext: 'Indicação · Quer trocar de carro em até 12 meses',
        messages: [
          { sender: 'cliente', text: 'Oi! Quero trocar meu carro por um SUV de 140 mil. Vale a pena consórcio?', time: '14:02' },
          { sender: 'ia', text: 'Oi, Camila! Se você quer fugir dos juros do financiamento e pode planejar a troca, o consórcio costuma gerar ótima economia total. Você pretende usar seu carro atual ou uma reserva como lance?', time: '14:02' },
          { sender: 'cliente', text: 'Meu carro vale uns 55 mil, talvez use parte disso no lance.', time: '14:04' },
          { sender: 'ia', text: 'Perfeito! Alguns grupos permitem lance embutido somado a recursos próprios. Já registrei seu objetivo de R$ 140 mil e potencial de lance. Prefere receber a tabela resumida hoje e conversar às 18h30?', time: '14:04' },
        ],
        crmOutcome: 'Oportunidade "Auto R$ 140k" movida para "Simulação enviada" com follow-up agendado.',
        timeSavedLabel: '11 min economizados',
      },
      {
        id: 'consorcio-pos',
        label: 'Pós-venda e assembleia',
        contactName: 'Eduardo Martins',
        contactContext: 'Cliente ativo · Grupo 4082 · Cota #145',
        messages: [
          { sender: 'cliente', text: 'Boa tarde, perdi a data da assembleia desse mês. Como faço para ofertar lance no próximo?', time: '16:28' },
          { sender: 'ia', text: 'Boa tarde, Eduardo! Sem problemas. Na próxima assembleia você pode ofertar lance livre ou embutido (conforme o regulamento do grupo) até 24h antes da apuração. Quer que eu te lembre 2 dias antes com o passo a passo?', time: '16:28' },
          { sender: 'cliente', text: 'Sim, por favor! E consegue me mandar a 2ª via do boleto?', time: '16:30' },
          { sender: 'ia', text: 'Claro! Já encaminhei sua solicitação de 2ª via ao time de atendimento e ativei seu lembrete automático antes da próxima assembleia. Posso ajudar em mais alguma dúvida da sua cota?', time: '16:30' },
        ],
        crmOutcome: 'Ticket de 2ª via aberto e alerta de assembleia programado sem interromper o consultor.',
        timeSavedLabel: '9 min economizados',
      },
    ],
    specializedTeam: [
      {
        name: 'Clara · Qualificadora',
        role: 'Triagem de Imóvel, Auto & Pesados',
        responsibility: 'Coleta valor da carta, parcela ideal, uso de FGTS ou reserva e agenda a consultoria.',
      },
      {
        name: 'Henrique · Estrategista',
        role: 'Educador de Grupos & Lances',
        responsibility: 'Explica taxa administrativa, fundo de reserva e regras de lance com conformidade ABAC.',
      },
      {
        name: 'Beatriz · Relacionamento',
        role: 'Pós-venda & Assembleias',
        responsibility: 'Envia lembretes de vencimento, avisa datas de assembleia e reativa propostas pendentes.',
      },
    ],
    roiDefaults: {
      leadsPerWeek: 45,
      avgTicket: 4200,
      missedPercent: 34,
      ticketLabel: 'Comissão média por cota fechada (R$)',
      leadsLabel: 'Leads de anúncios e indicações / semana',
      missedLabel: 'Simulações paradas ou sem retorno (%)',
      clientSingular: 'cota',
      clientPlural: 'cotas',
    },
    testimonial: {
      quote:
        'Antes eu perdia metade dos leads de tráfego pago porque respondia só à noite quando saía das reuniões. Hoje o ZapSaaSPro faz a primeira triagem na hora e já entrega o comprador com carta e lance definidos.',
      name: 'Marcelo Vasconcelos',
      role: 'Diretor Comercial · Corretora de Consórcios',
      city: 'Curitiba, PR',
      outcome: '+14 cotas/mês em média e zero leads de anúncio sem resposta',
    },
  },

  nail_design: {
    key: 'nail_design',
    nicheId: 'estetica',
    councilTag: 'ANVISA · Biossegurança',
    tabLabel: 'Para Nail Designers',
    kicker: 'Nail Design & Alongamentos · Biossegurança e Agenda Cheia',
    headline: 'Você concentrada na esmaltação e fibra. Seu funcionário de IA lotando sua agenda no WhatsApp.',
    subheadline:
      'Parar o atendimento a cada 5 minutos para responder "quanto custa alongamento?" ou "tem horário sábado?" derruba a experiência na mesa. Seu assistente envia tabela, cobra confirmação, evita faltas e lembra a manutenção de 21 dias.',
    ethicsNote:
      'Orientação clara de cuidados, biossegurança e esterilização conforme boas práticas da vigilância sanitária, sem promessas médicas.',
    primaryCtaLabel: 'Ativar Funcionário de IA para Nail Design',
    sampleCompanyName: 'Studio Bellas Unhas & Fibra',
    heroMetrics: [
      { value: '24/7', label: 'Agendamento enquanto você atende' },
      { value: '-72%', label: 'Queda em faltas e atrasos' },
      { value: '21 dias', label: 'Retorno de manutenção automático' },
    ],
    pillars: [
      {
        index: '01',
        title: 'Mãos livres na mesa sem perder mensagens',
        beforePain: 'Com pó de fibra e cabine UV, responder WhatsApp no meio da sessão atrasa a próxima cliente e esfria novos pedidos.',
        afterRelief: 'A IA responde valores de fibra, gel, blindagem e banho de gel com fotos de referência e fecha o horário na hora.',
      },
      {
        index: '02',
        title: 'Confirmação anti-falta e política de sinal',
        beforePain: 'Um horário vago de sábado à tarde representa perda direta de faturamento que não volta mais na semana.',
        afterRelief: 'Envio automático das regras de atraso, sinal via PIX para reserva e lembrete de confirmação 24h antes.',
      },
      {
        index: '03',
        title: 'Lembrete inteligente de manutenção',
        beforePain: 'Clientes esquecem de agendar a manutenção com 20–25 dias e acabam procurando outro studio por urgência.',
        afterRelief: 'Disparo carinhoso no prazo ideal com horários abertos da semana para garantir agenda recorrente.',
      },
      {
        index: '04',
        title: 'Triagem de remoção e saúde da lâmina',
        beforePain: 'Chegar sem saber que a cliente precisa remover outro alongamento estoura o tempo da agenda inteira.',
        afterRelief: 'Antes de confirmar, a IA pergunta se há produto antigo, unha quebrada ou preferência de formato (amendoada, bailarina, quadrada).',
      },
    ],
    dayInTheLife: [
      {
        time: '09:00',
        entrepreneurDoing: 'Realizando aplicação completa de fibra de vidro.',
        aiEmployeeDid: 'Respondeu 6 orçamentos do Instagram, explicou diferença entre blindagem e gel e agendou 2 horários para quinta.',
        resultLabel: '2 novas reservas',
      },
      {
        time: '13:30',
        entrepreneurDoing: 'Pausa rápida para almoço e higienização das ferramentas.',
        aiEmployeeDid: 'Confirmou todas as clientes do dia seguinte e remanejou um cancelamento para a lista de espera.',
        resultLabel: 'Zero horários vazios',
      },
      {
        time: '17:10',
        entrepreneurDoing: 'Finalizando nail art encapsulada.',
        aiEmployeeDid: 'Acionou 8 clientes que fizeram manutenção há 21 dias e preencheu os últimos horários de terça.',
        resultLabel: 'Recorrência garantida',
      },
      {
        time: '21:45',
        entrepreneurDoing: 'Descansando após um dia inteiro de mesa cheia.',
        aiEmployeeDid: 'Fechou um pacote pé + mão + esmaltação em gel para sábado pela manhã e enviou chave PIX do sinal.',
        resultLabel: 'Agendamento noturno',
      },
    ],
    scenarios: [
      {
        id: 'nail-alongamento',
        label: 'Orçamento de alongamento',
        contactName: 'Larissa Rocha',
        contactContext: 'Veio do Reels · Primeira vez no studio',
        messages: [
          { sender: 'cliente', text: 'Oi! Quanto fica alongamento em fibra e tem horário essa semana?', time: '10:12' },
          { sender: 'ia', text: 'Oi, Larissa! Que alegria seu contato! Nossa aplicação em fibra de vidro sai por R$ 190 (inclui cutilagem russa e esmaltação em gel lisa). Você já está com algum alongamento aplicado hoje para fazermos remoção?', time: '10:12' },
          { sender: 'cliente', text: 'Não, minhas unhas estão naturais. Quero formato amendoado médio!', time: '10:14' },
          { sender: 'ia', text: 'Fica lindíssimo! Tenho horários livres quinta às 14h ou sábado às 10h30. A reserva é confirmada com sinal de R$ 40 abatido no dia. Qual horário fica melhor para você?', time: '10:14' },
          { sender: 'cliente', text: 'Quinta às 14h, pode me mandar o PIX!', time: '10:15' },
        ],
        crmOutcome: 'Reserva criada para quinta às 14h com solicitação de sinal enviada.',
        timeSavedLabel: '8 min economizados',
      },
      {
        id: 'nail-manutencao',
        label: 'Lembrete de manutenção',
        contactName: 'Juliana Freitas',
        contactContext: 'Cliente recorrente · 21 dias desde a última sessão',
        messages: [
          { sender: 'ia', text: 'Oi, Ju! Já completaram 21 dias do seu último alongamento em gel. Para manter suas unhas firmes e saudáveis, que tal reservar sua manutenção essa semana?', time: '11:00' },
          { sender: 'cliente', text: 'Nossa, ainda bem que me lembrou! Tem sexta no fim da tarde?', time: '11:18' },
          { sender: 'ia', text: 'Tenho sexta às 17h30! Alguma unha quebrou ou soltou para eu já reservar um tempinho extra?', time: '11:18' },
          { sender: 'cliente', text: 'Todas intactas! Só quero trocar a cor para um nude perolado.', time: '11:20' },
          { sender: 'ia', text: 'Perfeito, anotado! Sexta às 17h30 confirmado com a manutenção e esmaltação nude perolado. Te espero!', time: '11:20' },
        ],
        crmOutcome: 'Manutenção agendada automaticamente antes da cliente esquecer.',
        timeSavedLabel: '6 min economizados',
      },
      {
        id: 'nail-confirmacao',
        label: 'Reagendamento e espera',
        contactName: 'Patrícia Alves',
        contactContext: 'Horário marcado · Amanhã às 15h',
        messages: [
          { sender: 'ia', text: 'Olá, Patrícia! Passando para confirmar sua blindagem amanhã às 15h no Studio. Posso manter seu horário?', time: '15:00' },
          { sender: 'cliente', text: 'Oi! Surgiu um imprevisto no trabalho, consigo passar para segunda?', time: '15:09' },
          { sender: 'ia', text: 'Claro, obrigada por avisar com antecedência! Tenho segunda às 13h30 ou 18h. Qual prefere?', time: '15:09' },
          { sender: 'cliente', text: 'Segunda às 18h fica ótimo.', time: '15:11' },
          { sender: 'ia', text: 'Atualizado para segunda às 18h! Vou liberar o horário de amanhã para quem está na lista de espera.', time: '15:11' },
        ],
        crmOutcome: 'Horário remanejado e vaga liberada para lista de espera sem prejuízo.',
        timeSavedLabel: '9 min economizados',
      },
    ],
    specializedTeam: [
      {
        name: 'Sofia · Agenda',
        role: 'Atendimento & Tabela de Serviços',
        responsibility: 'Apresenta fibra, gel, blindagem e combos, verifica remoção e reserva o melhor horário.',
      },
      {
        name: 'Lívia · Confirmação',
        role: 'Anti-Falta & Sinal PIX',
        responsibility: 'Envia política de atraso, confirma 24h antes e aciona a lista de espera em cancelamentos.',
      },
      {
        name: 'Maya · Fidelização',
        role: 'Manutenção 21 Dias',
        responsibility: 'Chama clientes no ciclo ideal de manutenção e oferece pacotes mensais.',
      },
    ],
    roiDefaults: {
      leadsPerWeek: 36,
      avgTicket: 185,
      missedPercent: 30,
      ticketLabel: 'Ticket médio por atendimento (R$)',
      leadsLabel: 'Mensagens de agenda e Instagram / semana',
      missedLabel: 'Faltas ou clientes sem retorno (%)',
      clientSingular: 'horário',
      clientPlural: 'horários',
    },
    testimonial: {
      quote:
        'Eu trabalhava o dia todo na mesa e à noite ainda ficava até meia-noite respondendo direct e WhatsApp. Agora acordo com a agenda preenchida e as manutenções voltam sozinhas.',
      name: 'Amanda Ribeiro',
      role: 'Nail Designer & Instrutora de Fibra',
      city: 'Campinas, SP',
      outcome: 'Agenda 94% ocupada e -70% em faltas de última hora',
    },
  },

  barbeiro: {
    key: 'barbeiro',
    nicheId: 'estetica',
    councilTag: 'Vigilância Sanitária · Higiene',
    tabLabel: 'Para Barbearias',
    kicker: 'Barbearia Moderna · Agenda Ágil, Combos e Clube VIP',
    headline: 'Você focado na navalha e no degradê. Seu funcionário de IA enchendo as cadeiras no WhatsApp.',
    subheadline:
      'Cliente de barbearia quer rapidez: mandou mensagem no almoço e quer confirmar o corte sem esperar 2 horas. Seu assistente agenda com o barbeiro favorito, oferece combo corte + barba e vende planos de assinatura mensal no piloto automático.',
    ethicsNote:
      'Comunicação clara sobre horários, combos, política de tolerância e cuidados de higienização do ambiente, sem cobranças abusivas.',
    primaryCtaLabel: 'Ativar Funcionário de IA para Barbearia',
    sampleCompanyName: 'Barbearia Navalha Nobre',
    heroMetrics: [
      { value: '< 10s', label: 'Agendamento no meio do dia' },
      { value: '+28%', label: 'Ticket médio com combos' },
      { value: '15 dias', label: 'Lembrete automático de retorno' },
    ],
    pillars: [
      {
        index: '01',
        title: 'Agendamento instantâneo com barbeiro preferido',
        beforePain: 'Parar a máquina para atender ligação ou responder áudio no WhatsApp quebra o ritmo da cadeira e irrita quem está esperando.',
        afterRelief: 'A IA consulta a disponibilidade, separa corte, barba ou sobrancelha e já confirma o horário com o profissional escolhido.',
      },
      {
        index: '02',
        title: 'Venda natural de combos e clube mensal',
        beforePain: 'No balcão corrido de sábado raramente dá tempo de apresentar o plano de assinatura ilimitada ou combo com hidratação.',
        afterRelief: 'Durante o agendamento, o assistente sugere upgrade de barba ou assinatura mensal recorrente com clareza de economia.',
      },
      {
        index: '03',
        title: 'Redução drástica de furos na sexta e sábado',
        beforePain: 'Três clientes faltando sem avisar no sábado custam centenas de reais em tempo ocioso da equipe.',
        afterRelief: 'Lembrete automático no dia anterior com confirmação em um toque e liberação rápida da vaga para a fila.',
      },
      {
        index: '04',
        title: 'Retorno automático a cada 15 ou 21 dias',
        beforePain: 'Clientes fiéis demoram para voltar simplesmente porque esqueceram de marcar antes do fim de semana.',
        afterRelief: 'Mensagem direta e amigável lembrando que já passou o ciclo do corte com os próximos horários livres.',
      },
    ],
    dayInTheLife: [
      {
        time: '09:30',
        entrepreneurDoing: 'Atendendo o primeiro fade do dia sem interrupções.',
        aiEmployeeDid: 'Agendou 5 cortes para o fim da tarde e respondeu localização e estacionamento para 2 clientes novos.',
        resultLabel: '5 cadeiras ocupadas',
      },
      {
        time: '12:45',
        entrepreneurDoing: 'Almoçando tranquilo com a equipe.',
        aiEmployeeDid: 'Apresentou o Clube Corte + Barba mensal e converteu 2 clientes avulsos em assinantes.',
        resultLabel: '+R$ 340 recorrentes',
      },
      {
        time: '16:20',
        entrepreneurDoing: 'Fazendo barba na toalha quente.',
        aiEmployeeDid: 'Disparou lembrete de retorno para 12 clientes que não vinham há 18 dias e fechou 4 horários de quinta.',
        resultLabel: 'Movimento de meio de semana',
      },
      {
        time: '20:50',
        entrepreneurDoing: 'Fechando o caixa da barbearia.',
        aiEmployeeDid: 'Já organizou os agendamentos de sexta e mandou confirmação para toda a agenda da manhã.',
        resultLabel: 'Sexta lotada',
      },
    ],
    scenarios: [
      {
        id: 'barbeiro-combo',
        label: 'Corte + upgrade barba',
        contactName: 'Lucas Andrade',
        contactContext: 'Cliente frequente · Quer horário sexta',
        messages: [
          { sender: 'cliente', text: 'Fala! Tem corte com o Bruno amanhã depois das 18h?', time: '12:08' },
          { sender: 'ia', text: 'Fala, Lucas! Com o Bruno amanhã tenho às 18h20 ou 19h10. Quer aproveitar e adicionar barba na toalha quente por +R$ 25 no combo Corte + Barba?', time: '12:08' },
          { sender: 'cliente', text: 'Bora no combo às 18h20!', time: '12:10' },
          { sender: 'ia', text: 'Fechado! Amanhã às 18h20 com o Bruno — Combo Corte + Barba (R$ 85). Mando um lembrete 2h antes para você não perder o horário.', time: '12:10' },
        ],
        crmOutcome: 'Combo Corte + Barba agendado às 18h20 com upsell automático de R$ 25.',
        timeSavedLabel: '5 min economizados',
      },
      {
        id: 'barbeiro-clube',
        label: 'Assinatura Clube VIP',
        contactName: 'Rafael Moura',
        contactContext: 'Novo contato · Veio do Google Maps',
        messages: [
          { sender: 'cliente', text: 'Boa tarde, quanto custa o corte e vocês têm plano mensal?', time: '15:41' },
          { sender: 'ia', text: 'Boa tarde, Rafael! O corte avulso sai R$ 60 e o combo corte + barba R$ 85. No nosso Clube VIP Mensal você paga R$ 139/mês com corte ilimitado e 15% de desconto em produtos. Faz sentido para sua rotina?', time: '15:41' },
          { sender: 'cliente', text: 'Compensa demais! Corto toda semana praticamente.', time: '15:43' },
          { sender: 'ia', text: 'Show! Quer já agendar seu primeiro corte para experimentar a casa e ativar sua assinatura presencialmente?', time: '15:43' },
          { sender: 'cliente', text: 'Sim, pode ser sábado às 10h.', time: '15:44' },
        ],
        crmOutcome: 'Lead marcado como "Interesse Clube VIP" com primeira visita confirmada sábado às 10h.',
        timeSavedLabel: '7 min economizados',
      },
      {
        id: 'barbeiro-retorno',
        label: 'Retorno de 15 dias',
        contactName: 'Thiago Costa',
        contactContext: 'Último corte há 16 dias',
        messages: [
          { sender: 'ia', text: 'Fala, Thiago! Já faz 16 dias desde seu último degradê na Barbearia. Quer garantir seu horário de terça ou quarta antes que lote pro fim de semana?', time: '10:30' },
          { sender: 'cliente', text: 'Boa! Quarta às 19h tá livre?', time: '10:42' },
          { sender: 'ia', text: 'Tá sim! Reservado quarta às 19h. Quer repetir o mesmo estilo do último atendimento?', time: '10:42' },
          { sender: 'cliente', text: 'Isso, mesmo corte na zero disfarçada!', time: '10:44' },
        ],
        crmOutcome: 'Horário de quarta preenchido e preferência registrada no histórico do cliente.',
        timeSavedLabel: '6 min economizados',
      },
    ],
    specializedTeam: [
      {
        name: 'Diego · Recepção',
        role: 'Agenda por Barbeiro & Horários',
        responsibility: 'Responde preços, endereço e confirma horários disponíveis por profissional.',
      },
      {
        name: 'Mateus · Vendas',
        role: 'Combos & Clube de Assinatura',
        responsibility: 'Oferece upgrade de barba, sobrancelha e planos mensais no momento certo.',
      },
      {
        name: 'Felipe · Retenção',
        role: 'Retorno Quinzenal & Anti-Falta',
        responsibility: 'Confirma a agenda do dia seguinte e chama clientes ausentes há mais de 15 dias.',
      },
    ],
    roiDefaults: {
      leadsPerWeek: 65,
      avgTicket: 80,
      missedPercent: 28,
      ticketLabel: 'Ticket médio por cliente (R$)',
      leadsLabel: 'Pedidos de horário no WhatsApp / semana',
      missedLabel: 'Faltas ou clientes que não retornam (%)',
      clientSingular: 'corte',
      clientPlural: 'cortes',
    },
    testimonial: {
      quote:
        'A terça e a quarta sempre ficavam fracas. Com os lembretes automáticos e o Clube VIP apresentado no WhatsApp, equilibramos a semana inteira e quase zeramos os bolos de sábado.',
      name: 'Bruno Carvalho',
      role: 'Proprietário · Barbearia com 4 Cadeiras',
      city: 'Belo Horizonte, MG',
      outcome: '+32 assinantes no Clube VIP e +26% de faturamento mensal',
    },
  },

  lash: {
    key: 'lash',
    nicheId: 'estetica',
    councilTag: 'ANVISA · Pré-Anamnese',
    tabLabel: 'Para Lash Designers',
    kicker: 'Lash Design & Extensão · Mapeamento, Segurança e Retoque',
    headline: 'Você no isolamento fio a fio. Seu funcionário de IA fazendo pré-anamnese e agendando no WhatsApp.',
    subheadline:
      'Durante 2 horas com pinça nas mãos, não dá para parar e explicar diferença entre Volume Brasileiro, Russo e Egípcio. Seu assistente orienta estilos, checa alergias antes da sessão, cobra sinal e garante o retoque de 15 a 21 dias.',
    ethicsNote:
      'Pré-anamnese responsável sobre histórico de sensibilidade ocular, uso de lentes e cuidados pós-procedimento conforme boas práticas de biossegurança.',
    primaryCtaLabel: 'Ativar Funcionário de IA para Lash Design',
    sampleCompanyName: 'Atelier Olhar Sublime Lash',
    heroMetrics: [
      { value: '100%', label: 'Pré-anamnese antes da maca' },
      { value: '15–21d', label: 'Retoque agendado no prazo certo' },
      { value: '-75%', label: 'Queda em faltas e atrasos' },
    ],
    pillars: [
      {
        index: '01',
        title: 'Consultoria de estilos enquanto você isola os fios',
        beforePain: 'Explicar mil vezes a diferença entre Fio a Fio, Volume Brasileiro, Egípcio e Fox Eyes consome o tempo que você deveria usar atendendo.',
        afterRelief: 'A IA entende o efeito desejado (natural ou marcante), envia opções compatíveis e já reserva o horário ideal.',
      },
      {
        index: '02',
        title: 'Pré-anamnese automática de alergia e lentes',
        beforePain: 'Descobrir só na maca que a cliente está com irritação ocular ou veio de maquiagem atrasa todo o atendimento seguinte.',
        afterRelief: 'Coleta prévia sobre sensibilidade a cola, uso de lentes de contato e lembrete de comparecer sem rímel.',
      },
      {
        index: '03',
        title: 'Ciclo de retoque entre 15 e 21 dias',
        beforePain: 'Quando a cliente deixa passar de 25 dias, perde a retenção e o trabalho de manutenção vira aplicação nova.',
        afterRelief: 'Alerta automático com os horários vagos na janela ideal de manutenção e orientações de higienização.',
      },
      {
        index: '04',
        title: 'Política de sinal e preparo pós-sessão',
        beforePain: 'Horas de maca reservadas e perdidas por esquecimento pesam muito em sessões longas de 2 horas.',
        afterRelief: 'Envio gentil do sinal via PIX, confirmação 24h antes e guia automático de cuidados nas primeiras 24h.',
      },
    ],
    dayInTheLife: [
      {
        time: '09:15',
        entrepreneurDoing: 'Aplicando Volume Brasileiro com foco total na curvatura.',
        aiEmployeeDid: 'Respondeu 5 interessadas do Instagram, indicou o efeito ideal para cada olhar e agendou 2 aplicações.',
        resultLabel: '2 sessões garantidas',
      },
      {
        time: '12:20',
        entrepreneurDoing: 'Preparando a maca para o próximo horário.',
        aiEmployeeDid: 'Concluiu pré-anamnese da cliente das 14h e lembrou de vir com os cílios limpos e sem maquiagem.',
        resultLabel: 'Atendimento pontual',
      },
      {
        time: '16:40',
        entrepreneurDoing: 'Realizando retoque de 18 dias.',
        aiEmployeeDid: 'Acionou clientes que fizeram extensão há 17 dias e já preencheu a agenda da próxima terça.',
        resultLabel: 'Retenção garantida',
      },
      {
        time: '21:10',
        entrepreneurDoing: 'Longe das telas após um dia intenso de foco.',
        aiEmployeeDid: 'Enviou guia de cuidados pós-lash para as clientes do dia e confirmou os sinais das reservas de sábado.',
        resultLabel: 'Experiência premium',
      },
    ],
    scenarios: [
      {
        id: 'lash-tecnica',
        label: 'Escolha de técnica + agenda',
        contactName: 'Isabela Campos',
        contactContext: 'Veio do Instagram · Primeira extensão',
        messages: [
          { sender: 'cliente', text: 'Oi! Quero fazer extensão pela primeira vez mas não sei qual técnica escolher.', time: '13:05' },
          { sender: 'ia', text: 'Oi, Isabela! Que legal! Para o primeiro olhar, você prefere um efeito mais natural (Fio a Fio Clássico, R$ 170) ou mais preenchido e marcante (Volume Brasileiro, R$ 210)?', time: '13:05' },
          { sender: 'cliente', text: 'Quero algo preenchido mas sem ficar pesado demais!', time: '13:07' },
          { sender: 'ia', text: 'O Volume Brasileiro com mapeamento suave costuma ser o favorito para esse resultado! Antes de reservar, você já teve alergia a cola de cílios ou usa lentes de contato?', time: '13:07' },
          { sender: 'cliente', text: 'Nunca tive alergia e não uso lentes. Tem sábado de manhã?', time: '13:08' },
          { sender: 'ia', text: 'Tenho sábado às 9h30! Com sinal de R$ 50 já deixo sua maca reservada e envio o preparo para vir sem rímel.', time: '13:08' },
        ],
        crmOutcome: 'Pré-anamnese concluída e reserva de Volume Brasileiro preparada para sábado às 9h30.',
        timeSavedLabel: '12 min economizados',
      },
      {
        id: 'lash-retoque',
        label: 'Manutenção 15–21 dias',
        contactName: 'Fernanda Pires',
        contactContext: 'Cliente ativa · 17 dias desde a aplicação',
        messages: [
          { sender: 'ia', text: 'Oi, Fernanda! Já faz 17 dias da sua extensão em Volume Egípcio. Para manter os fios sempre cheios e valor de retoque (R$ 130), vale agendar até o dia 21. Quer ver os horários?', time: '10:15' },
          { sender: 'cliente', text: 'Quero sim! Ainda tem muitos fios, só deu uma caída no canto.', time: '10:26' },
          { sender: 'ia', text: 'Ótima retenção! Tenho quarta às 16h ou quinta às 10h para o seu retoque. Qual fica melhor?', time: '10:26' },
          { sender: 'cliente', text: 'Quarta às 16h perfeito!', time: '10:27' },
        ],
        crmOutcome: 'Retoque garantido na janela de 21 dias preservando a recorrência.',
        timeSavedLabel: '7 min economizados',
      },
      {
        id: 'lash-pos',
        label: 'Pós-procedimento e dúvidas',
        contactName: 'Mariana Souza',
        contactContext: 'Atendida hoje às 14h',
        messages: [
          { sender: 'cliente', text: 'Acabei de chegar em casa, amei demais! Posso lavar os olhos hoje à noite?', time: '18:02' },
          { sender: 'ia', text: 'Que felicidade que você amou, Mariana! Para garantir máxima retenção, evite vapor muito quente e esfregar os olhos nas primeiras 24h. A partir de amanhã, lave suavemente com shampoo neutro próprio e escove após secar.', time: '18:02' },
          { sender: 'cliente', text: 'E posso usar demaquilante bifásico na pálpebra?', time: '18:04' },
          { sender: 'ia', text: 'Evite produtos oleosos ou bifásicos perto da raiz, pois eles reduzem a durabilidade da cola. Prefira água micelar livre de óleo! Em caso de qualquer irritação persistente, nossa especialista avalia você rapidamente.', time: '18:04' },
        ],
        crmOutcome: 'Dúvidas de cuidado respondidas na hora, reduzindo reclamações de baixa retenção.',
        timeSavedLabel: '8 min economizados',
      },
    ],
    specializedTeam: [
      {
        name: 'Helena · Consultora',
        role: 'Estilos & Pré-Anamnese',
        responsibility: 'Indica Fio a Fio, Brasileiro ou Egípcio, verifica sensibilidade ocular e agenda.',
      },
      {
        name: 'Valentina · Retenção',
        role: 'Retoque 15–21 Dias',
        responsibility: 'Dispara lembrete automático antes de perder o prazo de manutenção.',
      },
      {
        name: 'Alice · Cuidados',
        role: 'Pós-Sessão & Anti-Falta',
        responsibility: 'Envia orientações de higienização, lembrete de vir sem maquiagem e sinal PIX.',
      },
    ],
    roiDefaults: {
      leadsPerWeek: 34,
      avgTicket: 220,
      missedPercent: 32,
      ticketLabel: 'Ticket médio por extensão (R$)',
      leadsLabel: 'Dúvidas no Instagram e WhatsApp / semana',
      missedLabel: 'Faltas ou retoques perdidos (%)',
      clientSingular: 'sessão',
      clientPlural: 'sessões',
    },
    testimonial: {
      quote:
        'Eu ficava 3 horas em uma aplicação e quando pegava o celular tinha 20 mensagens sem resposta. Agora a pré-anamnese já chega feita, o sinal está pago e os retoques se agendam sozinhos.',
      name: 'Carolina Mendes',
      role: 'Lash Designer Especialista em Retenção',
      city: 'Porto Alegre, RS',
      outcome: 'Retoque recorrente de 82% das clientes e zero atrasos por maquiagem',
    },
  },
};

export interface ProfessionImpactInput {
  leadsPerWeek: number;
  avgTicket: number;
  missedPercent: number;
  closeRatePercent?: number;
}

export interface ProfessionImpactResult {
  monthlyLeadsHandled: number;
  hoursFreedPerWeek: number;
  hoursFreedPerMonth: number;
  recoveredClientsPerMonth: number;
  estimatedMonthlyRevenueRecovered: number;
  estimatedAnnualImpact: number;
}

/**
 * Pure deterministic calculator estimating weekly entrepreneur hours freed
 * and monthly revenue recovered by eliminating slow WhatsApp response and no-shows.
 */
export function computeProfessionImpact(input: ProfessionImpactInput): ProfessionImpactResult {
  const leadsPerWeek = Math.max(1, Math.min(500, Math.round(input.leadsPerWeek || 0)));
  const avgTicket = Math.max(100, Math.min(100000, Math.round(input.avgTicket || 0)));
  const missedPercent = Math.max(5, Math.min(80, Math.round(input.missedPercent || 0)));
  const closeRatePercent = Math.max(10, Math.min(60, Math.round(input.closeRatePercent ?? 28)));

  const monthlyLeadsHandled = Math.round(leadsPerWeek * 4.3);
  // Conservative estimate: 12 minutes saved per qualified lead in triage, scheduling, reminders & follow-up
  const hoursFreedPerWeek = Number(((leadsPerWeek * 12) / 60).toFixed(1));
  const hoursFreedPerMonth = Math.round(hoursFreedPerWeek * 4.3);

  // Conservative recovery: AI rescues 55% of otherwise missed/stalled leads, converting at closeRatePercent
  const missedLeadsPerMonth = monthlyLeadsHandled * (missedPercent / 100);
  const rescuedOpportunities = missedLeadsPerMonth * 0.55;
  const recoveredClientsPerMonth = Math.max(
    1,
    Math.round(rescuedOpportunities * (closeRatePercent / 100)),
  );
  const estimatedMonthlyRevenueRecovered = recoveredClientsPerMonth * avgTicket;
  const estimatedAnnualImpact = estimatedMonthlyRevenueRecovered * 12;

  return {
    monthlyLeadsHandled,
    hoursFreedPerWeek,
    hoursFreedPerMonth,
    recoveredClientsPerMonth,
    estimatedMonthlyRevenueRecovered,
    estimatedAnnualImpact,
  };
}
