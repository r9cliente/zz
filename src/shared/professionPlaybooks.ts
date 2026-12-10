export type ProfessionKey = 'advogados' | 'dentistas';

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
  nicheId: 'advocacia' | 'clinica';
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
