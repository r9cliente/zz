import type { Lead } from './consortium.js';
import type { NicheId } from './niches.js';

export type TemplateAudience = NicheId | 'dentistas' | 'advogados';

export type TemplateCategory =
  | 'boas_vindas'
  | 'proposta_orcamento'
  | 'agendamento'
  | 'documentos'
  | 'acompanhamento'
  | 'cobranca_pix'
  | 'confirmacao_consulta'
  | 'lembrete_antifalta'
  | 'peticao_protocolo'
  | 'documentos_procuracao'
  | 'audiencia_andamento'
  | 'pos_consulta_retorno';

export type TemplateTone = 'consultivo' | 'direto' | 'acolhedor' | 'formal';

export interface TemplateVariableSpec {
  key: string;
  label: string;
  example: string;
}

export interface WhatsAppMessageTemplate {
  id: string;
  title: string;
  nicheId?: NicheId;
  audience: TemplateAudience;
  category: TemplateCategory;
  ethicsNote: string;
  timingHint: string;
  recommendedUse: string;
  body: string;
  variables: TemplateVariableSpec[];
  isCustom?: boolean;
  aiGenerated?: boolean;
}

export const TEMPLATE_CATEGORY_LABELS: Record<TemplateCategory, string> = {
  boas_vindas: 'Primeiro Contato & Triagem',
  proposta_orcamento: 'Proposta & Simulação',
  agendamento: 'Agendamento & Visita',
  documentos: 'Documentos & Fotos',
  acompanhamento: 'Andamento & Pós-Venda',
  cobranca_pix: 'Cobrança & PIX',
  confirmacao_consulta: 'Confirmação de Consulta',
  lembrete_antifalta: 'Lembrete Anti-Falta',
  peticao_protocolo: 'Petições & Protocolos',
  documentos_procuracao: 'Documentos & Procuração',
  audiencia_andamento: 'Audiências & Andamento',
  pos_consulta_retorno: 'Pós-Consulta & PIX',
};

export const UNIVERSAL_TEMPLATE_CATEGORIES: TemplateCategory[] = [
  'boas_vindas',
  'proposta_orcamento',
  'agendamento',
  'documentos',
  'acompanhamento',
  'cobranca_pix',
];

export const TEMPLATE_AUDIENCE_LABELS: Record<TemplateAudience, string> = {
  consorcio: 'Consórcios & Crédito',
  clinica: 'Clínicas & Odontologia',
  imobiliaria: 'Imobiliária & Corretores',
  automotivo: 'Concessionária & Multimarcas',
  advocacia: 'Advocacia & Escritórios',
  estetica: 'Estética & Harmonização',
  energia_solar: 'Energia Solar & Engenharia',
  ecommerce: 'E-commerce & Varejo',
  delivery: 'Restaurantes & Delivery',
  educacao: 'Educação & Mentorias',
  dentistas: 'Clínicas & Odontologia',
  advogados: 'Advocacia & Escritórios',
};

export const TEMPLATE_TONE_LABELS: Record<TemplateTone, string> = {
  consultivo: 'Consultivo e especialista',
  direto: 'Objetivo e comercial',
  acolhedor: 'Próximo e acolhedor',
  formal: 'Formal e técnico',
};

export const NICHE_AI_PROMPT_SUGGESTIONS: Record<NicheId, string[]> = {
  energia_solar: [
    'Avisar que o projeto fotovoltaico foi aprovado na concessionária e agendar a instalação',
    'Pedir foto do quadro elétrico e do telhado para fechar a vistoria técnica',
    'Retomar cliente que recebeu o dimensionamento solar há 3 dias e ainda não respondeu',
  ],
  consorcio: [
    'Enviar comparativo de parcela integral e meia parcela com estratégia de lance embutido',
    'Avisar o cliente sobre a data da próxima assembleia de contemplação do grupo',
    'Retomar lead que pediu simulação de carta imobiliária com FGTS',
  ],
  clinica: [
    'Lembrar paciente 24h antes da avaliação clínica e pedir radiografia panorâmica',
    'Enviar orientações simples de cuidados pós-procedimento no consultório',
    'Convidar paciente para retorno preventivo semestral com horários disponíveis',
  ],
  imobiliaria: [
    'Confirmar visita presencial ao apartamento decorado com endereço e ponto de referência',
    'Enviar resumo das condições de entrada durante a obra e pedir confirmação de interesse',
    'Retomar comprador que visitou o imóvel e perguntar o que achou da planta',
  ],
  automotivo: [
    'Pedir fotos e quilometragem do seminovo para fazer pré-avaliação na troca',
    'Confirmar agendamento de test-drive com laudo cautelar aprovado',
    'Avisar que a ficha de financiamento bancário foi aprovada',
  ],
  advocacia: [
    'Informar andamento de petição protocolada no PJe em linguagem clara e sóbria',
    'Solicitar envio de documentos pendentes (CNIS, RG e comprovante) para iniciar a peça',
    'Confirmar consulta jurídica online com link da sala e garantia de sigilo',
  ],
  estetica: [
    'Confirmar sessão de harmonização ou bioestimulador com orientações pré-atendimento',
    'Enviar acompanhamento 48h após o procedimento para checar conforto e recuperação',
    'Convidar cliente para pacote promocional de manutenção com condição especial',
  ],
  ecommerce: [
    'Confirmar pedido no estoque e enviar link PIX para despacho expresso ainda hoje',
    'Enviar código de rastreio e previsão de entrega com suporte rápido no WhatsApp',
    'Recuperar carrinho abandonado oferecendo ajuda com tamanho ou cor',
  ],
  delivery: [
    'Confirmar itens do pedido, endereço de entrega e tempo estimado de preparo',
    'Avisar que o pedido saiu para entrega com nome do entregador e PIX se pendente',
    'Convidar cliente recorrente para o combo especial do fim de semana',
  ],
  educacao: [
    'Enviar grade curricular resumida e condição de bolsa para fechamento nesta turma',
    'Lembrar aluno 1 hora antes da aula experimental ao vivo com o link de acesso',
    'Confirmar matrícula e enviar dados de acesso à plataforma de estudos',
  ],
};

export function resolveTemplateNicheId(tpl: Pick<WhatsAppMessageTemplate, 'nicheId' | 'audience'>): NicheId {
  if (tpl.nicheId) return tpl.nicheId;
  if (tpl.audience === 'advogados') return 'advocacia';
  if (tpl.audience === 'dentistas') return 'clinica';
  return tpl.audience;
}

export function getCategoriesForNiche(nicheId: NicheId): TemplateCategory[] {
  if (nicheId === 'advocacia') {
    return [
      'confirmacao_consulta',
      'lembrete_antifalta',
      'peticao_protocolo',
      'documentos_procuracao',
      'audiencia_andamento',
      'pos_consulta_retorno',
    ];
  }
  if (nicheId === 'clinica') {
    return ['confirmacao_consulta', 'lembrete_antifalta', 'pos_consulta_retorno', 'boas_vindas'];
  }
  return UNIVERSAL_TEMPLATE_CATEGORIES;
}

export const WHATSAPP_TEMPLATE_GALLERY: WhatsAppMessageTemplate[] = [
  // ===================== ENERGIA SOLAR & ENGENHARIA =====================
  {
    id: 'tpl-solar-conta-luz',
    title: 'Solicitação da Foto da Conta de Luz para Dimensionamento',
    nicheId: 'energia_solar',
    audience: 'energia_solar',
    category: 'documentos',
    ethicsNote: 'Engenharia · Diagnóstico preciso em kWh',
    timingHint: 'No primeiro contato do lead interessado em energia solar',
    recommendedUse: 'Pedir a fatura de energia para calcular o kit fotovoltaico exato e a economia mensal.',
    body: 'Olá {{cliente}}, tudo bem? Aqui é da equipe de engenharia da *{{empresa}}*.\n\nPara dimensionar o sistema fotovoltaico ideal para o seu imóvel e calcular sua economia real de até 90% na fatura, basta enviar aqui uma *foto nítida da sua última conta de luz* (ou informar seu consumo médio em kWh).\n\nCom isso em mãos, preparo seu estudo técnico personalizado ainda hoje!',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Eduardo' },
      { key: 'empresa', label: 'Nome da empresa', example: 'Solar Engenharia Prime' },
    ],
  },
  {
    id: 'tpl-solar-estudo-economia',
    title: 'Envio de Estudo Técnico de Dimensionamento & Economia',
    nicheId: 'energia_solar',
    audience: 'energia_solar',
    category: 'proposta_orcamento',
    ethicsNote: 'Engenharia · Transparência de geração e payback',
    timingHint: 'Logo após calcular o sistema a partir da fatura de energia',
    recommendedUse: 'Apresentar potência em kWp, economia mensal estimada e retorno do investimento de forma clara.',
    body: 'Olá {{cliente}}! Finalizamos o dimensionamento do seu projeto solar na *{{empresa}}*:\n\n• *Potência estimada:* {{potencia_kwp}} kWp ({{quantidade_placas}} módulos)\n• *Economia média mensal:* {{economia_mensal}}\n• *Retorno estimado (Payback):* {{payback}}\n• *Investimento:* {{valor_kit}} (ou financiamento em até {{parcelas}}x)\n\nJá está incluído projeto elétrico com ART, homologação na concessionária e instalação completa. Podemos agendar uma ligação rápida ou visita técnica para detalhar?',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Eduardo' },
      { key: 'empresa', label: 'Nome da empresa', example: 'Solar Engenharia Prime' },
      { key: 'potencia_kwp', label: 'Potência (kWp)', example: '12,6' },
      { key: 'quantidade_placas', label: 'Quantidade de módulos', example: '22' },
      { key: 'economia_mensal', label: 'Economia mensal', example: 'R$ 2.450,00/mês' },
      { key: 'payback', label: 'Tempo de retorno', example: '2 anos e 9 meses' },
      { key: 'valor_kit', label: 'Valor total do projeto', example: 'R$ 54.000,00' },
      { key: 'parcelas', label: 'Prazo máximo', example: '60' },
    ],
  },
  {
    id: 'tpl-solar-visita-tecnica',
    title: 'Confirmação de Visita Técnica / Vistoria do Telhado',
    nicheId: 'energia_solar',
    audience: 'energia_solar',
    category: 'agendamento',
    ethicsNote: 'Engenharia · Vistoria estrutural e elétrica',
    timingHint: 'Enviar 24h antes da visita técnica no local',
    recommendedUse: 'Confirmar presença do cliente e acesso ao telhado e quadro elétrico.',
    body: 'Olá {{cliente}}! Confirmamos sua *visita técnica* da *{{empresa}}* para amanhã, dia *{{data}}* às *{{horario}}*, com nosso engenheiro {{engenheiro}}.\n\nNa vistoria vamos avaliar estrutura do telhado, sombreamento e o padrão/quadro elétrico para emitir o projeto definitivo.\n\nEndereço confirmado: {{endereco}}. Responda *1* para confirmar ou *2* se precisar ajustar o horário.',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Eduardo' },
      { key: 'empresa', label: 'Nome da empresa', example: 'Solar Engenharia Prime' },
      { key: 'data', label: 'Data da vistoria', example: '14/12' },
      { key: 'horario', label: 'Horário', example: '09:30' },
      { key: 'engenheiro', label: 'Engenheiro responsável', example: 'Eng. Rafael Costa' },
      { key: 'endereco', label: 'Endereço do imóvel', example: 'Av. Brasil, 850 — Galpão 2' },
    ],
  },
  {
    id: 'tpl-solar-homologacao',
    title: 'Atualização de Homologação na Concessionária (Acesso & ART)',
    nicheId: 'energia_solar',
    audience: 'energia_solar',
    category: 'acompanhamento',
    ethicsNote: 'Engenharia · Acompanhamento proativo de obra',
    timingHint: 'Quando o parecer de acesso for protocolado ou aprovado',
    recommendedUse: 'Reduzir ansiedade do cliente informando o protocolo na distribuidora e o próximo passo.',
    body: 'Olá {{cliente}}, ótima notícia sobre o seu projeto solar com a *{{empresa}}*!\n\nSeu pedido de homologação junto à concessionária *{{concessionaria}}* avançou para a etapa: *{{etapa_homologacao}}* (Protocolo nº {{protocolo}}).\n\n*Próximo passo:* {{proximo_passo}}. Seguimos acompanhando diariamente e avisamos você por aqui assim que houver a próxima atualização.',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Eduardo' },
      { key: 'empresa', label: 'Nome da empresa', example: 'Solar Engenharia Prime' },
      { key: 'concessionaria', label: 'Concessionária de energia', example: 'CPFL / Enel' },
      { key: 'etapa_homologacao', label: 'Etapa atual', example: 'Parecer de Acesso Aprovado' },
      { key: 'protocolo', label: 'Número do protocolo', example: '2026-994812' },
      { key: 'proximo_passo', label: 'Próxima etapa', example: 'agendamento da troca do medidor bidirecional' },
    ],
  },
  {
    id: 'tpl-solar-instalacao-confirm',
    title: 'Agendamento da Equipe de Instalação Fotovoltaica',
    nicheId: 'energia_solar',
    audience: 'energia_solar',
    category: 'agendamento',
    ethicsNote: 'Engenharia · Segurança NR-10 / NR-35',
    timingHint: 'Após a entrega dos equipamentos no local da obra',
    recommendedUse: 'Alinhar chegada da equipe técnica, duração da obra e desligamento breve de energia.',
    body: 'Olá {{cliente}}! Com os equipamentos já confirmados, nossa equipe de engenharia da *{{empresa}}* está agendada para iniciar a instalação no dia *{{data}}* às *{{horario}}*.\n\n• *Previsão de execução:* {{duracao_obra}}\n• *Líder técnico:* {{responsavel_obra}}\n\nHaverá apenas um breve desligamento de energia na conexão final do inversor. Podemos contar com o acesso liberado no horário combinado?',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Eduardo' },
      { key: 'empresa', label: 'Nome da empresa', example: 'Solar Engenharia Prime' },
      { key: 'data', label: 'Data de início', example: '18/12' },
      { key: 'horario', label: 'Horário de chegada', example: '08:00' },
      { key: 'duracao_obra', label: 'Duração estimada', example: '2 dias úteis' },
      { key: 'responsavel_obra', label: 'Responsável técnico', example: 'Eng. Rafael Costa' },
    ],
  },
  {
    id: 'tpl-solar-pix-sinal',
    title: 'Sinal de Reserva do Kit & Início do Projeto Executivo (PIX)',
    nicheId: 'energia_solar',
    audience: 'energia_solar',
    category: 'cobranca_pix',
    ethicsNote: 'Engenharia · Garantia de estoque e preço do kit',
    timingHint: 'Após aprovação formal da proposta técnica',
    recommendedUse: 'Confirmar reserva imediata dos módulos/inversor e emissão da ART.',
    body: 'Parabéns pela decisão de gerar sua própria energia, {{cliente}}!\n\nPara travarmos o estoque do kit de *{{potencia_kwp}} kWp* e darmos entrada imediata na ART e homologação pela *{{empresa}}*, segue o valor de entrada combinado de *{{valor}}* via PIX:\n\nChave / Copia e Cola: {{pix}}\n\nAssim que compensar, já enviamos o cronograma oficial de engenharia e instalação.',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Eduardo' },
      { key: 'potencia_kwp', label: 'Potência do sistema', example: '12,6' },
      { key: 'empresa', label: 'Nome da empresa', example: 'Solar Engenharia Prime' },
      { key: 'valor', label: 'Valor da entrada', example: 'R$ 5.400,00' },
      { key: 'pix', label: 'Chave ou código PIX', example: 'financeiro@solarengenharia.com.br' },
    ],
  },

  // ===================== CONSÓRCIOS & CRÉDITO =====================
  {
    id: 'tpl-cons-simulacao',
    title: 'Envio de Simulação de Carta com Meia Parcela & Lance',
    nicheId: 'consorcio',
    audience: 'consorcio',
    category: 'proposta_orcamento',
    ethicsNote: 'Consórcios · Transparência de taxas e prazos',
    timingHint: 'Logo após o cliente informar o valor da carta desejada',
    recommendedUse: 'Apresentar parcela integral, meia parcela até a contemplação e estratégia de lance.',
    body: 'Olá {{cliente}}! Montei a simulação da sua carta de *{{categoria}}* na *{{empresa}}*:\n\n• *Crédito:* {{valor_carta}} em {{prazo}} meses\n• *Meia parcela até contemplar:* {{meia_parcela}}\n• *Parcela integral:* {{parcela_integral}}\n• *Estratégia sugerida:* {{estrategia_lance}}\n\nQuer que eu gere o card completo com a tabela do grupo e a média dos últimos lances contemplados?',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Mariana' },
      { key: 'categoria', label: 'Categoria do bem', example: 'Imóvel' },
      { key: 'empresa', label: 'Nome da corretora', example: 'Consórcios Prime' },
      { key: 'valor_carta', label: 'Valor da carta', example: 'R$ 450.000,00' },
      { key: 'prazo', label: 'Prazo (meses)', example: '200' },
      { key: 'meia_parcela', label: 'Valor meia parcela', example: 'R$ 1.327,50' },
      { key: 'parcela_integral', label: 'Valor parcela integral', example: 'R$ 2.655,00' },
      { key: 'estrategia_lance', label: 'Estratégia de lance', example: 'Lance embutido + FGTS' },
    ],
  },
  {
    id: 'tpl-cons-docs-fgts',
    title: 'Checklist de Documentos para Adesão & Uso de FGTS',
    nicheId: 'consorcio',
    audience: 'consorcio',
    category: 'documentos',
    ethicsNote: 'Consórcios · Cadastro seguro',
    timingHint: 'Quando o cliente decide reservar a cota no grupo',
    recommendedUse: 'Coletar documentos rapidamente para garantir vaga antes da próxima assembleia.',
    body: 'Olá {{cliente}}! Para garantirmos sua cota no grupo *{{grupo}}* pela *{{empresa}}* antes da assembleia do dia *{{data_assembleia}}*, pode enviar aqui:\n\n1. Foto do RG/CNH\n2. Comprovante de residência atual\n3. E-mail e profissão para emissão do contrato digital\n\nAssim que recebermos, já travo sua vaga no grupo.',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Rafael' },
      { key: 'grupo', label: 'Número do grupo', example: 'Grupo 4082' },
      { key: 'empresa', label: 'Nome da corretora', example: 'Consórcios Prime' },
      { key: 'data_assembleia', label: 'Data da assembleia', example: '18/12' },
    ],
  },
  {
    id: 'tpl-cons-assembleia',
    title: 'Lembrete de Assembleia & Oferta de Lance',
    nicheId: 'consorcio',
    audience: 'consorcio',
    category: 'acompanhamento',
    ethicsNote: 'Consórcios · Acompanhamento pós-venda',
    timingHint: '48h antes da assembleia mensal do grupo',
    recommendedUse: 'Orientar o consorciado ativo a registrar seu lance no prazo correto.',
    body: 'Oi {{cliente}}! Passando para lembrar que a assembleia do seu grupo *{{grupo}}* acontece no dia *{{data}}*.\n\nSe quiser ofertar lance este mês (livre, fixo ou embutido), o prazo vai até *{{prazo_lance}}*. Quer que eu simule o percentual competitivo deste mês para você aqui pela *{{empresa}}*?',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Mariana' },
      { key: 'grupo', label: 'Grupo', example: 'Grupo 4082' },
      { key: 'data', label: 'Data da assembleia', example: '18/12' },
      { key: 'prazo_lance', label: 'Prazo limite', example: '17/12 às 18h' },
      { key: 'empresa', label: 'Nome da corretora', example: 'Consórcios Prime' },
    ],
  },
  {
    id: 'tpl-cons-pix-adesao',
    title: 'Confirmação de Primeira Parcela / Adesão via PIX',
    nicheId: 'consorcio',
    audience: 'consorcio',
    category: 'cobranca_pix',
    ethicsNote: 'Consórcios · Baixa instantânea',
    timingHint: 'Após assinatura do contrato digital',
    recommendedUse: 'Enviar PIX da primeira parcela para ativar a cota e participar da assembleia.',
    body: 'Parabéns pela conquista, {{cliente}}! Seu contrato da carta de *{{valor_carta}}* na *{{empresa}}* já está assinado.\n\nPara ativar sua cota e participar já da próxima assembleia, segue o PIX da 1ª parcela (*{{valor}}*):\n\nCódigo PIX: {{pix}}',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Rafael' },
      { key: 'valor_carta', label: 'Valor da carta', example: 'R$ 140.000,00' },
      { key: 'empresa', label: 'Corretora', example: 'Consórcios Prime' },
      { key: 'valor', label: 'Valor da 1ª parcela', example: 'R$ 1.916,67' },
      { key: 'pix', label: 'Código PIX', example: 'pix@consorciosprime.com.br' },
    ],
  },

  // ===================== IMOBILIÁRIA & CORRETORES =====================
  {
    id: 'tpl-imob-triagem',
    title: 'Boas-Vindas & Mapeamento de Perfil do Imóvel',
    nicheId: 'imobiliaria',
    audience: 'imobiliaria',
    category: 'boas_vindas',
    ethicsNote: 'CRECI · Atendimento consultivo',
    timingHint: 'Imediatamente após novo lead chegar de portal ou anúncio',
    recommendedUse: 'Qualificar região, dormitórios e prazo sem parecer formulário engessado.',
    body: 'Olá {{cliente}}, seja bem-vindo(a) à *{{empresa}}*! Vi seu interesse em imóveis na região de *{{regiao}}*.\n\nPara eu separar só as opções que realmente combinam com você, me conta rapidinho:\n1. Quantos dormitórios e vagas você precisa?\n2. Busca pronto para morar ou lançamento na planta?\n\nSe preferir, pode mandar um áudio por aqui mesmo!',
    variables: [
      { key: 'cliente', label: 'Nome do comprador', example: 'Henrique' },
      { key: 'empresa', label: 'Imobiliária', example: 'Prime Imóveis' },
      { key: 'regiao', label: 'Bairro / Região', example: 'Vila Mariana' },
    ],
  },
  {
    id: 'tpl-imob-visita',
    title: 'Confirmação de Visita ao Imóvel / Decorado',
    nicheId: 'imobiliaria',
    audience: 'imobiliaria',
    category: 'agendamento',
    ethicsNote: 'CRECI · Pontualidade e segurança',
    timingHint: 'Enviar 24h antes da visita presencial',
    recommendedUse: 'Confirmar endereço, corretor responsável e evitar visitas canceladas de última hora.',
    body: 'Olá {{cliente}}! Confirmando nossa visita ao *{{imovel}}* amanhã, dia *{{data}}* às *{{horario}}*, com o corretor {{corretor}} da *{{empresa}}*.\n\nEndereço: {{endereco}}.\n\nResponda *1* para confirmar ou *2* caso precise ajustar o horário.',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Henrique' },
      { key: 'imovel', label: 'Nome do empreendimento/imóvel', example: 'Residencial Torre Sul (3 dorms)' },
      { key: 'data', label: 'Data', example: '14/12' },
      { key: 'horario', label: 'Horário', example: '10:00' },
      { key: 'corretor', label: 'Corretor', example: 'Lucas Andrade' },
      { key: 'empresa', label: 'Imobiliária', example: 'Prime Imóveis' },
      { key: 'endereco', label: 'Endereço', example: 'Rua Domingos de Morais, 1800' },
    ],
  },
  {
    id: 'tpl-imob-proposta',
    title: 'Envio de Fluxo de Pagamento & Condição de Entrada',
    nicheId: 'imobiliaria',
    audience: 'imobiliaria',
    category: 'proposta_orcamento',
    ethicsNote: 'CRECI · Clareza contratual',
    timingHint: 'Após a visita presencial com interesse real',
    recommendedUse: 'Resumir entrada, mensais durante obra e saldo de financiamento.',
    body: 'Oi {{cliente}}! Conforme conversamos sobre a unidade *{{unidade}}* (*{{imovel}}*), segue o fluxo montado pela *{{empresa}}*:\n\n• *Valor da unidade:* {{valor_imovel}}\n• *Sinal + Fluxo de entrada:* {{condicao_entrada}}\n• *Saldo financiamento/FGTS:* {{saldo_financiamento}}\n\nEssa condição tem validade até *{{validade}}*. Quer que eu reserve a unidade para analisarmos a documentação?',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Henrique' },
      { key: 'unidade', label: 'Unidade', example: 'Apto 804 — Torre Sul' },
      { key: 'imovel', label: 'Empreendimento', example: 'Residencial Jardins' },
      { key: 'empresa', label: 'Imobiliária', example: 'Prime Imóveis' },
      { key: 'valor_imovel', label: 'Valor total', example: 'R$ 580.000,00' },
      { key: 'condicao_entrada', label: 'Fluxo de entrada', example: 'R$ 25 mil sinal + 36x de R$ 2.800' },
      { key: 'saldo_financiamento', label: 'Saldo bancário', example: 'R$ 454.200,00' },
      { key: 'validade', label: 'Validade da tabela', example: 'sexta-feira às 18h' },
    ],
  },
  {
    id: 'tpl-imob-pix-reserva',
    title: 'Sinal de Reserva de Unidade via PIX',
    nicheId: 'imobiliaria',
    audience: 'imobiliaria',
    category: 'cobranca_pix',
    ethicsNote: 'CRECI · Reserva documentada',
    timingHint: 'Após aprovação da proposta',
    recommendedUse: 'Garantir bloqueio da unidade no espelho de vendas.',
    body: 'Excelente escolha, {{cliente}}! Para oficializar a reserva da unidade *{{unidade}}* junto à *{{empresa}}*, segue o valor do sinal combinado (*{{valor}}*) via PIX:\n\nChave / Copia e Cola: {{pix}}\n\nAssim que confirmar, já bloqueamos a unidade na tabela e enviamos o contrato.',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Henrique' },
      { key: 'unidade', label: 'Unidade', example: '804 — Torre Sul' },
      { key: 'empresa', label: 'Imobiliária', example: 'Prime Imóveis' },
      { key: 'valor', label: 'Valor do sinal', example: 'R$ 5.000,00' },
      { key: 'pix', label: 'Chave PIX', example: 'reservas@primeimoveis.com.br' },
    ],
  },

  // ===================== CONCESSIONÁRIA & MULTIMARCAS =====================
  {
    id: 'tpl-auto-troca',
    title: 'Solicitação de Fotos para Pré-Avaliação na Troca',
    nicheId: 'automotivo',
    audience: 'automotivo',
    category: 'documentos',
    ethicsNote: 'Automotivo · Avaliação transparente',
    timingHint: 'Quando o cliente menciona dar o carro usado na troca',
    recommendedUse: 'Coletar fotos e dados do usado para agilizar a proposta com troca.',
    body: 'Olá {{cliente}}! Aqui na *{{empresa}}* pegamos seu usado na troca com ótima valorização.\n\nPara eu passar uma pré-avaliação rápida do seu *{{carro_usado}}*, me manda por aqui:\n• Ano/modelo e versão\n• Quilometragem atual\n• 3 fotos externas + 1 do painel\n\nAssim já monto o valor da diferença para o *{{carro_interesse}}*!',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Thiago' },
      { key: 'empresa', label: 'Nome da loja', example: 'Auto Prime Multimarcas' },
      { key: 'carro_usado', label: 'Veículo atual', example: 'Honda Civic 2019' },
      { key: 'carro_interesse', label: 'Veículo desejado', example: 'Corolla Cross XRE 2023' },
    ],
  },
  {
    id: 'tpl-auto-testdrive',
    title: 'Confirmação de Test-Drive & Laudo Cautelar',
    nicheId: 'automotivo',
    audience: 'automotivo',
    category: 'agendamento',
    ethicsNote: 'Automotivo · Procedência garantida',
    timingHint: 'No dia anterior ao test-drive agendado',
    recommendedUse: 'Garantir comparecimento na loja deixando o carro preparado.',
    body: 'Oi {{cliente}}! O *{{veiculo}}* (com laudo cautelar 100% aprovado) já está reservado para o seu test-drive na *{{empresa}}* amanhã, dia *{{data}}* às *{{horario}}*.\n\nNosso endereço: {{endereco}}. Posso deixar tudo confirmado para você?',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Thiago' },
      { key: 'veiculo', label: 'Veículo', example: 'Corolla Cross XRE 2023' },
      { key: 'empresa', label: 'Nome da loja', example: 'Auto Prime Multimarcas' },
      { key: 'data', label: 'Data', example: '14/12' },
      { key: 'horario', label: 'Horário', example: '15:00' },
      { key: 'endereco', label: 'Endereço da loja', example: 'Av. dos Bandeirantes, 2210' },
    ],
  },
  {
    id: 'tpl-auto-financiamento',
    title: 'Aprovação de Financiamento Bancário & Condições',
    nicheId: 'automotivo',
    audience: 'automotivo',
    category: 'proposta_orcamento',
    ethicsNote: 'Automotivo · Clareza nas parcelas',
    timingHint: 'Assim que o banco retornar a aprovação da ficha',
    recommendedUse: 'Apresentar a condição aprovada e chamar para assinatura/retirada.',
    body: 'Boa notícia, {{cliente}}! Sua ficha foi *aprovada* para o *{{veiculo}}* aqui na *{{empresa}}*:\n\n• *Entrada:* {{entrada}}\n• *Parcelamento:* {{parcelas}}x de {{valor_parcela}}\n\nPodemos agendar a assinatura e entrega do veículo ainda esta semana?',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Thiago' },
      { key: 'veiculo', label: 'Veículo', example: 'Corolla Cross XRE 2023' },
      { key: 'empresa', label: 'Loja', example: 'Auto Prime Multimarcas' },
      { key: 'entrada', label: 'Entrada', example: 'R$ 35.000,00' },
      { key: 'parcelas', label: 'Parcelas', example: '48' },
      { key: 'valor_parcela', label: 'Valor da parcela', example: 'R$ 2.390,00' },
    ],
  },

  // ===================== ESTÉTICA & HARMONIZAÇÃO =====================
  {
    id: 'tpl-est-confirm',
    title: 'Confirmação de Avaliação / Procedimento Estético',
    nicheId: 'estetica',
    audience: 'estetica',
    category: 'agendamento',
    ethicsNote: 'Estética · Experiência acolhedora',
    timingHint: 'Enviar 24h antes da sessão',
    recommendedUse: 'Confirmar presença e enviar cuidados pré-sessão.',
    body: 'Olá {{cliente}}, tudo bem? Estamos preparando tudo com carinho para o seu atendimento de *{{protocolo}}* na *{{empresa}}* amanhã, dia *{{data}}* às *{{horario}}*.\n\n*Dica rápida:* venha com a pele limpa e hidratada. Responda *1* para confirmar ou *2* se precisar remarcar.',
    variables: [
      { key: 'cliente', label: 'Nome da cliente', example: 'Beatriz' },
      { key: 'protocolo', label: 'Protocolo', example: 'Bioestimulador de Colágeno' },
      { key: 'empresa', label: 'Clínica', example: 'Studio Lumière Estética' },
      { key: 'data', label: 'Data', example: '14/12' },
      { key: 'horario', label: 'Horário', example: '16:00' },
    ],
  },
  {
    id: 'tpl-est-pos',
    title: 'Acompanhamento Pós-Procedimento (48h)',
    nicheId: 'estetica',
    audience: 'estetica',
    category: 'acompanhamento',
    ethicsNote: 'Estética · Cuidado contínuo',
    timingHint: '48h após o procedimento realizado',
    recommendedUse: 'Encantar a cliente acompanhando a recuperação e fidelizando retornos.',
    body: 'Oi {{cliente}}! Passando aqui pela *{{empresa}}* para saber como você está se sentindo após o seu protocolo de *{{protocolo}}*.\n\nLembre-se de caprichar no protetor solar e na hidratação. Se tiver qualquer dúvida sobre os cuidados, pode mandar mensagem ou foto aqui que nossa especialista orienta você!',
    variables: [
      { key: 'cliente', label: 'Nome da cliente', example: 'Beatriz' },
      { key: 'empresa', label: 'Clínica', example: 'Studio Lumière Estética' },
      { key: 'protocolo', label: 'Procedimento', example: 'Harmonização Facial' },
    ],
  },
  {
    id: 'tpl-est-pacote-pix',
    title: 'Reserva de Pacote de Sessões com Condição PIX',
    nicheId: 'estetica',
    audience: 'estetica',
    category: 'cobranca_pix',
    ethicsNote: 'Estética · Transparência de valores',
    timingHint: 'Após aprovação do plano personalizado',
    recommendedUse: 'Fechar pacote com reserva imediata de agenda.',
    body: 'Que especial iniciar seu protocolo *{{protocolo}}*, {{cliente}}!\n\nPara confirmar sua agenda na *{{empresa}}* com a condição especial de *{{valor}}*, segue o PIX:\n\nChave / Copia e Cola: {{pix}}',
    variables: [
      { key: 'cliente', label: 'Nome da cliente', example: 'Beatriz' },
      { key: 'protocolo', label: 'Pacote', example: 'Bioestimulador + Toxina' },
      { key: 'empresa', label: 'Clínica', example: 'Studio Lumière Estética' },
      { key: 'valor', label: 'Valor', example: 'R$ 2.600,00' },
      { key: 'pix', label: 'Chave PIX', example: 'pix@studiolumiere.com.br' },
    ],
  },

  // ===================== E-COMMERCE & VAREJO =====================
  {
    id: 'tpl-eco-estoque-pix',
    title: 'Confirmação de Estoque + Fechamento Rápido no PIX',
    nicheId: 'ecommerce',
    audience: 'ecommerce',
    category: 'cobranca_pix',
    ethicsNote: 'Varejo · Conversão imediata',
    timingHint: 'Assim que confirmar grade/estoque do item escolhido',
    recommendedUse: 'Fechar o pedido no WhatsApp com envio expresso.',
    body: 'Oi {{cliente}}! Boa notícia: separei o seu *{{produto}}* em estoque aqui na *{{empresa}}*.\n\n• *Total com frete:* {{valor_total}}\n• *Previsão de despacho:* {{prazo_envio}}\n\nPara garantir sua reserva e envio rápido, segue o PIX Copia e Cola:\n{{pix}}',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Larissa' },
      { key: 'produto', label: 'Produto / Grade', example: 'Lote 25 peças Coleção Verão' },
      { key: 'empresa', label: 'Loja', example: 'Loja Prime' },
      { key: 'valor_total', label: 'Valor total', example: 'R$ 3.800,00' },
      { key: 'prazo_envio', label: 'Prazo de envio', example: 'ainda hoje via transportadora' },
      { key: 'pix', label: 'Código PIX', example: 'pix@lojaprime.com.br' },
    ],
  },
  {
    id: 'tpl-eco-rastreio',
    title: 'Envio de Código de Rastreio do Pedido',
    nicheId: 'ecommerce',
    audience: 'ecommerce',
    category: 'acompanhamento',
    ethicsNote: 'Varejo · Pós-venda proativo',
    timingHint: 'Assim que o pedido for postado',
    recommendedUse: 'Informar código de rastreio e evitar chamadas repetitivas de suporte.',
    body: 'Olá {{cliente}}! Seu pedido *#{{numero_pedido}}* da *{{empresa}}* já foi despachado!\n\n• *Transportadora:* {{transportadora}}\n• *Código de rastreio:* {{codigo_rastreio}}\n\nQualquer dúvida até a entrega, é só responder por aqui.',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Larissa' },
      { key: 'numero_pedido', label: 'Número do pedido', example: '4821' },
      { key: 'empresa', label: 'Loja', example: 'Loja Prime' },
      { key: 'transportadora', label: 'Transportadora', example: 'Correios SEDEX' },
      { key: 'codigo_rastreio', label: 'Código de rastreio', example: 'BR984512098BR' },
    ],
  },
  {
    id: 'tpl-eco-carrinho',
    title: 'Recuperação Gentil de Carrinho / Orçamento Parado',
    nicheId: 'ecommerce',
    audience: 'ecommerce',
    category: 'proposta_orcamento',
    ethicsNote: 'Varejo · Retomada consultiva',
    timingHint: '2h a 24h após orçamento sem resposta',
    recommendedUse: 'Retomar clientes que pararam antes de finalizar o pedido.',
    body: 'Oi {{cliente}}, tudo bem? Vi que o seu item *{{produto}}* ficou separado aqui na *{{empresa}}*.\n\nFicou alguma dúvida sobre tamanho, prazo de entrega ou forma de pagamento? Se quiser, posso te ajudar a concluir agora mesmo!',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Larissa' },
      { key: 'produto', label: 'Produto', example: 'Tênis Runner Pro' },
      { key: 'empresa', label: 'Loja', example: 'Loja Prime' },
    ],
  },

  // ===================== RESTAURANTES & DELIVERY =====================
  {
    id: 'tpl-del-confirm-pedido',
    title: 'Confirmação de Pedido, Endereço & Tempo de Entrega',
    nicheId: 'delivery',
    audience: 'delivery',
    category: 'boas_vindas',
    ethicsNote: 'Delivery · Agilidade sem erros',
    timingHint: 'Logo após anotar os itens do pedido',
    recommendedUse: 'Confirmar pedido completo, endereço e total antes de mandar para a cozinha.',
    body: 'Pedido anotado, {{cliente}}! Conferindo os detalhes aqui na *{{empresa}}*:\n\n• *Itens:* {{itens}}\n• *Entrega:* {{endereco}}\n• *Total:* {{valor_total}}\n• *Tempo estimado:* {{tempo_estimado}}\n\nEstá tudo certinho para seguirmos para o preparo?',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Diego' },
      { key: 'empresa', label: 'Restaurante', example: 'Sabor & Brasa Delivery' },
      { key: 'itens', label: 'Itens do pedido', example: '1 Combo Família + 2 Refrigerantes' },
      { key: 'endereco', label: 'Endereço', example: 'Rua Augusta, 1200 — Bloco B' },
      { key: 'valor_total', label: 'Valor total', example: 'R$ 184,00' },
      { key: 'tempo_estimado', label: 'Tempo estimado', example: '35 a 45 min' },
    ],
  },
  {
    id: 'tpl-del-saiu-entrega',
    title: 'Aviso: Pedido Saiu para Entrega',
    nicheId: 'delivery',
    audience: 'delivery',
    category: 'acompanhamento',
    ethicsNote: 'Delivery · Experiência encantadora',
    timingHint: 'No momento em que o entregador sair da loja',
    recommendedUse: 'Avisar o cliente para ficar atento à portaria e evitar atrasos.',
    body: 'Oba, {{cliente}}! Seu pedido da *{{empresa}}* acabou de sair quentinho para entrega no endereço *{{endereco}}*.\n\nBom apetite! Se precisar de qualquer coisa, estamos por aqui.',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Diego' },
      { key: 'empresa', label: 'Restaurante', example: 'Sabor & Brasa Delivery' },
      { key: 'endereco', label: 'Endereço', example: 'Rua Augusta, 1200' },
    ],
  },
  {
    id: 'tpl-del-pix',
    title: 'Pagamento PIX do Pedido Delivery',
    nicheId: 'delivery',
    audience: 'delivery',
    category: 'cobranca_pix',
    ethicsNote: 'Delivery · Liberação rápida',
    timingHint: 'Quando o cliente escolhe pagar via PIX',
    recommendedUse: 'Enviar chave PIX para agilizar preparo e entrega.',
    body: 'Perfeito, {{cliente}}! Segue o PIX da *{{empresa}}* no valor de *{{valor_total}}* para agilizarmos seu pedido:\n\nChave / Copia e Cola: {{pix}}\n\nPode mandar o comprovante ou aguardar nossa confirmação automática aqui!',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Diego' },
      { key: 'empresa', label: 'Restaurante', example: 'Sabor & Brasa Delivery' },
      { key: 'valor_total', label: 'Valor total', example: 'R$ 184,00' },
      { key: 'pix', label: 'Chave PIX', example: 'pedidos@saborbrasa.com.br' },
    ],
  },

  // ===================== EDUCAÇÃO, CURSOS & MENTORIAS =====================
  {
    id: 'tpl-edu-grade-bolsa',
    title: 'Envio de Grade Curricular & Condição de Bolsa',
    nicheId: 'educacao',
    audience: 'educacao',
    category: 'proposta_orcamento',
    ethicsNote: 'Educação · Orientação de carreira',
    timingHint: 'Após o interessado perguntar sobre o curso ou mentoria',
    recommendedUse: 'Apresentar formato das aulas, certificado e condição especial da turma.',
    body: 'Olá {{cliente}}! Aqui estão os detalhes do programa *{{curso}}* da *{{empresa}}*:\n\n• *Formato:* {{formato}}\n• *Carga horária / Duração:* {{duracao}}\n• *Condição da turma:* {{condicao_bolsa}}\n\nQuer que eu reserve sua vaga ou prefere assistir a uma aula experimental gratuita primeiro?',
    variables: [
      { key: 'cliente', label: 'Nome do aluno', example: 'Camila' },
      { key: 'curso', label: 'Nome do curso/mentoria', example: 'Mentoria Premium 2026' },
      { key: 'empresa', label: 'Instituição', example: 'Instituto Evoluir' },
      { key: 'formato', label: 'Formato', example: 'Ao vivo online + gravações' },
      { key: 'duracao', label: 'Duração', example: '12 meses com certificado' },
      { key: 'condicao_bolsa', label: 'Condição / Bolsa', example: '25% de bolsa até sexta-feira (12x R$ 300)' },
    ],
  },
  {
    id: 'tpl-edu-aula-exp',
    title: 'Lembrete de Aula Experimental / Encontro Ao Vivo',
    nicheId: 'educacao',
    audience: 'educacao',
    category: 'agendamento',
    ethicsNote: 'Educação · Comparecimento alto',
    timingHint: '1 hora antes da aula experimental',
    recommendedUse: 'Garantir presença no encontro enviando link direto.',
    body: 'Oi {{cliente}}! Em 1 hora (*{{horario}}*) começa sua aula experimental de *{{curso}}* na *{{empresa}}*.\n\nAcesse pelo link: {{link_aula}}\n\nNos vemos lá!',
    variables: [
      { key: 'cliente', label: 'Nome do aluno', example: 'Camila' },
      { key: 'horario', label: 'Horário', example: '19:30' },
      { key: 'curso', label: 'Curso', example: 'Mentoria Premium' },
      { key: 'empresa', label: 'Instituição', example: 'Instituto Evoluir' },
      { key: 'link_aula', label: 'Link da sala', example: 'https://meet.google.com/aula-turma' },
    ],
  },
  {
    id: 'tpl-edu-matricula-pix',
    title: 'Confirmação de Matrícula & Taxa via PIX',
    nicheId: 'educacao',
    audience: 'educacao',
    category: 'cobranca_pix',
    ethicsNote: 'Educação · Acesso imediato',
    timingHint: 'No fechamento da matrícula',
    recommendedUse: 'Liberar portal do aluno após confirmação da matrícula.',
    body: 'Seja muito bem-vindo(a) à turma *{{curso}}*, {{cliente}}!\n\nPara concluir sua matrícula na *{{empresa}}* e receber seu login da plataforma na hora, segue o PIX de *{{valor}}*:\n\nCódigo PIX: {{pix}}',
    variables: [
      { key: 'cliente', label: 'Nome do aluno', example: 'Camila' },
      { key: 'curso', label: 'Curso', example: 'Mentoria Premium' },
      { key: 'empresa', label: 'Instituição', example: 'Instituto Evoluir' },
      { key: 'valor', label: 'Valor matrícula', example: 'R$ 300,00' },
      { key: 'pix', label: 'Chave PIX', example: 'matriculas@institutoevoluir.com.br' },
    ],
  },

  // ===================== CLÍNICAS & ODONTOLOGIA (dentistas) =====================
  {
    id: 'tpl-dent-confirm-24h',
    title: 'Confirmação de Avaliação Odontológica (24h antes)',
    nicheId: 'clinica',
    audience: 'dentistas',
    category: 'confirmacao_consulta',
    ethicsNote: 'Ética CRO · Tom acolhedor',
    timingHint: 'Enviar 24h antes da consulta',
    recommendedUse: 'Confirmar presença na avaliação inicial e evitar cadeira vazia.',
    body: 'Olá {{paciente}}, tudo bem? Passando com carinho para confirmar sua avaliação na *{{empresa}}* amanhã, dia *{{data}}* às *{{horario}}*, com {{profissional}}.\n\nPara agilizar seu atendimento, responda:\n*1* — Confirmo minha presença\n*2* — Preciso remarcar o horário\n\nNosso endereço: {{endereco}}.',
    variables: [
      { key: 'paciente', label: 'Nome do paciente', example: 'Juliana' },
      { key: 'empresa', label: 'Nome da clínica', example: 'Clínica Sorriso Prime' },
      { key: 'data', label: 'Data da consulta', example: '12/12' },
      { key: 'horario', label: 'Horário', example: '14:30' },
      { key: 'profissional', label: 'Dentista responsável', example: 'Dra. Camila' },
      { key: 'endereco', label: 'Endereço da clínica', example: 'Av. Paulista, 1420 — Conj. 84' },
    ],
  },
  {
    id: 'tpl-dent-lembrete-2h',
    title: 'Lembrete 2h Antes + Preparo & Panorâmica',
    nicheId: 'clinica',
    audience: 'dentistas',
    category: 'lembrete_antifalta',
    ethicsNote: 'Ética CRO · Redução de no-show',
    timingHint: 'Enviar 2h antes do atendimento',
    recommendedUse: 'Lembrar o paciente no dia da consulta e pedir exame/panorâmica prévia.',
    body: 'Oi {{paciente}}! Estamos esperando você hoje às *{{horario}}* na *{{empresa}}* para seu atendimento de {{procedimento}}.\n\nSe você já tiver radiografia panorâmica ou exames recentes, pode trazer ou mandar uma foto aqui mesmo antes de vir. Qualquer imprevisto no trânsito, é só nos avisar por aqui.',
    variables: [
      { key: 'paciente', label: 'Nome do paciente', example: 'Roberto' },
      { key: 'horario', label: 'Horário de hoje', example: '16:00' },
      { key: 'empresa', label: 'Nome da clínica', example: 'Clínica Sorriso Prime' },
      { key: 'procedimento', label: 'Procedimento', example: 'avaliação para implantes' },
    ],
  },
  {
    id: 'tpl-dent-remarcacao',
    title: 'Remarcação Gentil Anti-Falta (Horário Vago)',
    nicheId: 'clinica',
    audience: 'dentistas',
    category: 'lembrete_antifalta',
    ethicsNote: 'Ética CRO · Sem atrito',
    timingHint: 'Quando o paciente não confirma ou precisa reagendar',
    recommendedUse: 'Remarcar rapidamente sem perder o paciente e liberar a cadeira para encaixe.',
    body: 'Oi {{paciente}}, sem problema nenhum! Entendemos que imprevistos acontecem.\n\nPara você não perder o ritmo do seu cuidado na *{{empresa}}*, já separei duas opções livres com {{profissional}}:\n• *Opção A:* {{opcao_a}}\n• *Opção B:* {{opcao_b}}\n\nQual delas fica melhor para você?',
    variables: [
      { key: 'paciente', label: 'Nome do paciente', example: 'Patrícia' },
      { key: 'empresa', label: 'Nome da clínica', example: 'Clínica Sorriso Prime' },
      { key: 'profissional', label: 'Dentista', example: 'Dr. Felipe' },
      { key: 'opcao_a', label: 'Horário opção A', example: 'Quinta-feira às 10:30' },
      { key: 'opcao_b', label: 'Horário opção B', example: 'Sexta-feira às 15:00' },
    ],
  },
  {
    id: 'tpl-dent-urgencia',
    title: 'Acolhimento de Urgência Odontológica (Dor de Dente)',
    nicheId: 'clinica',
    audience: 'dentistas',
    category: 'confirmacao_consulta',
    ethicsNote: 'Ética CRO · Prioridade clínica',
    timingHint: 'Envio imediato quando o paciente relata dor ou trauma',
    recommendedUse: 'Acolher paciente com dor e confirmar horário de encaixe prioritário.',
    body: 'Olá {{paciente}}, sinto muito pelo desconforto! Vamos priorizar o seu alívio.\n\nConseguimos um encaixe de urgência hoje às *{{horario}}* na *{{empresa}}* com {{profissional}} para avaliar a região e cuidar da dor com segurança. Podemos confirmar esse horário para você?',
    variables: [
      { key: 'paciente', label: 'Nome do paciente', example: 'Carlos' },
      { key: 'horario', label: 'Horário do encaixe', example: '11:45' },
      { key: 'empresa', label: 'Nome da clínica', example: 'Clínica Sorriso Prime' },
      { key: 'profissional', label: 'Dentista de plantão', example: 'Dra. Camila' },
    ],
  },
  {
    id: 'tpl-dent-retorno-6m',
    title: 'Convite de Retorno Semestral (Profilaxia & Check-up)',
    nicheId: 'clinica',
    audience: 'dentistas',
    category: 'pos_consulta_retorno',
    ethicsNote: 'Ética CRO · Prevenção ativa',
    timingHint: 'Enviar 6 meses após a última consulta',
    recommendedUse: 'Preencher horários ociosos reativando pacientes da base.',
    body: 'Oi {{paciente}}, tudo bem? Já completaram 6 meses desde a sua última visita na *{{empresa}}*!\n\nO retorno preventivo de profilaxia e check-up ajuda a manter seu sorriso saudável e evita tratamentos mais complexos no futuro. Posso reservar um horário para você nesta semana no período da {{periodo}}?',
    variables: [
      { key: 'paciente', label: 'Nome do paciente', example: 'Mariana' },
      { key: 'empresa', label: 'Nome da clínica', example: 'Clínica Sorriso Prime' },
      { key: 'periodo', label: 'Período sugerido', example: 'manhã ou fim da tarde' },
    ],
  },
  {
    id: 'tpl-dent-pix-sinal',
    title: 'Confirmação de Plano de Tratamento + Sinal PIX',
    nicheId: 'clinica',
    audience: 'dentistas',
    category: 'pos_consulta_retorno',
    ethicsNote: 'Ética CRO · Transparência financeira',
    timingHint: 'Após aprovação presencial do plano de tratamento',
    recommendedUse: 'Confirmar reserva de horário cirúrgico/escaneamento com pagamento PIX.',
    body: 'Que alegria dar início ao seu plano de *{{procedimento}}*, {{paciente}}!\n\nPara confirmar sua reserva do dia *{{data}}* às *{{horario}}* na *{{empresa}}*, segue o valor do sinal combinado de *{{valor}}* via PIX (confirmação automática na hora):\n\nChave / Copia e Cola: {{pix}}',
    variables: [
      { key: 'paciente', label: 'Nome do paciente', example: 'Roberto' },
      { key: 'procedimento', label: 'Tratamento', example: 'Implantes + Escaneamento 3D' },
      { key: 'data', label: 'Data reservada', example: '15/12' },
      { key: 'horario', label: 'Horário', example: '09:30' },
      { key: 'empresa', label: 'Nome da clínica', example: 'Clínica Sorriso Prime' },
      { key: 'valor', label: 'Valor do sinal', example: 'R$ 820,00' },
      { key: 'pix', label: 'Chave ou código PIX', example: 'financeiro@clinicasorrisoprime.com.br' },
    ],
  },

  // ===================== ADVOCACIA & ESCRITÓRIOS (advogados) =====================
  {
    id: 'tpl-adv-confirm-consulta',
    title: 'Confirmação de Consulta Jurídica (Online / Presencial)',
    nicheId: 'advocacia',
    audience: 'advogados',
    category: 'confirmacao_consulta',
    ethicsNote: 'Provimento OAB 205/2021 · Sigilo profissional',
    timingHint: 'Enviar 24h antes da consulta jurídica',
    recommendedUse: 'Confirmar reunião de diagnóstico jurídico e orientar preparo de documentos.',
    body: 'Olá {{cliente}}, boa tarde! Confirmamos sua consulta jurídica na *{{empresa}}* para o dia *{{data}}* às *{{horario}}*, com {{advogado}} (área {{area}}).\n\nTodas as informações tratadas são protegidas pelo sigilo profissional da advocacia.\n\nResponda *1* para confirmar presença ou *2* se precisar ajustar o horário. Local / Link: {{local_ou_link}}.',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Cláudia' },
      { key: 'empresa', label: 'Nome do escritório', example: 'Silva & Mendes Advocacia' },
      { key: 'data', label: 'Data da consulta', example: '12/12' },
      { key: 'horario', label: 'Horário', example: '15:00' },
      { key: 'advogado', label: 'Advogado especialista', example: 'Dra. Renata' },
      { key: 'area', label: 'Área jurídica', example: 'Previdenciário (INSS)' },
      { key: 'local_ou_link', label: 'Link Meet ou endereço', example: 'https://meet.google.com/adv-consulta' },
    ],
  },
  {
    id: 'tpl-adv-lembrete-30m',
    title: 'Lembrete 30 Minutos Antes da Consulta + Link Meet',
    nicheId: 'advocacia',
    audience: 'advogados',
    category: 'lembrete_antifalta',
    ethicsNote: 'Provimento OAB 205/2021 · Pontualidade',
    timingHint: 'Enviar 30 minutos antes da reunião',
    recommendedUse: 'Garantir comparecimento online sem cliente perdido procurando o link.',
    body: 'Olá {{cliente}}! Em 30 minutos (*{{horario}}*) começa sua consulta jurídica com {{advogado}} da *{{empresa}}*.\n\nVocê pode acessar a sala reservada clicando no link abaixo:\n{{link_chamada}}\n\nSe puder deixar seus documentos principais por perto, nossa análise ficará ainda mais completa.',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Marcos' },
      { key: 'horario', label: 'Horário', example: '10:30' },
      { key: 'advogado', label: 'Advogado', example: 'Dr. Ricardo' },
      { key: 'empresa', label: 'Escritório', example: 'Silva & Mendes Advocacia' },
      { key: 'link_chamada', label: 'Link da videochamada', example: 'https://meet.google.com/adv-1030' },
    ],
  },
  {
    id: 'tpl-adv-peticao-protocolada',
    title: 'Confirmação de Protocolo de Petição Inicial (PJe / e-SAJ)',
    nicheId: 'advocacia',
    audience: 'advogados',
    category: 'peticao_protocolo',
    ethicsNote: 'OAB · Transparência sem juridiquês',
    timingHint: 'Enviar imediatamente após protocolar a petição',
    recommendedUse: 'Encantar o cliente informando número do processo, vara e próximo passo com clareza.',
    body: 'Olá {{cliente}}, excelente notícia! Acabamos de protocolar oficialmente a sua *{{tipo_peticao}}* pela *{{empresa}}*.\n\n• *Número do processo:* {{numero_processo}}\n• *Vara / Comarca:* {{vara_comarca}}\n• *Data do protocolo:* {{data}}\n\n*Próximo passo:* Agora o processo segue para a análise inicial do juiz ({{proximo_passo}}). Assim que houver nova movimentação oficial, avisamos você imediatamente por aqui.',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Marcos Vinícius' },
      { key: 'tipo_peticao', label: 'Tipo da petição', example: 'Petição Inicial Trabalhista' },
      { key: 'empresa', label: 'Escritório', example: 'Silva & Mendes Advocacia' },
      { key: 'numero_processo', label: 'Número CNJ do processo', example: '0001482-54.2026.5.09.0004' },
      { key: 'vara_comarca', label: 'Vara / Comarca', example: '4ª Vara do Trabalho de Curitiba' },
      { key: 'data', label: 'Data do protocolo', example: '10/12/2026' },
      { key: 'proximo_passo', label: 'Explicação do próximo passo', example: 'designação de audiência ou citação da empresa' },
    ],
  },
  {
    id: 'tpl-adv-minuta-conferencia',
    title: 'Envio de Minuta de Petição para Conferência de Fatos',
    nicheId: 'advocacia',
    audience: 'advogados',
    category: 'peticao_protocolo',
    ethicsNote: 'OAB · Validação segura pré-protocolo',
    timingHint: 'Antes de protocolar petição inicial ou contestação',
    recommendedUse: 'Pedir revisão factual do cliente antes do protocolo definitivo no tribunal.',
    body: 'Olá {{cliente}}, finalizamos a minuta da sua *{{tipo_peticao}}* aqui na *{{empresa}}*.\n\nAntes de realizarmos o protocolo definitivo no tribunal (prazo interno até *{{prazo_retorno}}*), pedimos que confira se datas, nomes e fatos descritos estão 100% corretos.\n\nAssim que nos responder *"De acordo"*, faremos o protocolo imediato e enviaremos o comprovante com o número do processo.',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Fernanda' },
      { key: 'tipo_peticao', label: 'Tipo da petição', example: 'Petição de Divórcio Consensual' },
      { key: 'empresa', label: 'Escritório', example: 'Silva & Mendes Advocacia' },
      { key: 'prazo_retorno', label: 'Prazo para retorno', example: 'amanhã às 17h' },
    ],
  },
  {
    id: 'tpl-adv-peticao-intermediaria',
    title: 'Aviso de Protocolo de Petição Intermediária / Recurso',
    nicheId: 'advocacia',
    audience: 'advogados',
    category: 'peticao_protocolo',
    ethicsNote: 'OAB · Relatório proativo ao cliente',
    timingHint: 'Após protocolar réplica, manifestação, tutela ou recurso',
    recommendedUse: 'Evitar mensagens ansiosas de "doutor, como está meu processo?" informando proativamente.',
    body: 'Olá {{cliente}}, passando para atualizar o andamento do seu processo nº *{{numero_processo}}*.\n\nHoje protocolamos a *{{tipo_peticao}}* dentro do prazo legal, reforçando {{resumo_estrategia}}.\n\nVocê não precisa fazer nada agora — seguimos acompanhando diariamente as intimações aqui pela *{{empresa}}* e voltamos a falar assim que sair a próxima decisão.',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Cláudia' },
      { key: 'numero_processo', label: 'Número do processo', example: '5012944-18.2026.4.04.7000' },
      { key: 'tipo_peticao', label: 'Peça protocolada', example: 'Réplica à Contestação do INSS' },
      { key: 'resumo_estrategia', label: 'Resumo em linguagem simples', example: 'o reconhecimento dos períodos especiais comprovados no PPP' },
      { key: 'empresa', label: 'Escritório', example: 'Silva & Mendes Advocacia' },
    ],
  },
  {
    id: 'tpl-adv-docs-procuracao',
    title: 'Checklist de Documentos + Procuração para Protocolar Petição',
    nicheId: 'advocacia',
    audience: 'advogados',
    category: 'documentos_procuracao',
    ethicsNote: 'OAB · Coleta organizada e sigilosa',
    timingHint: 'Logo após o fechamento do contrato para destravar a petição',
    recommendedUse: 'Cobrar documentos pendentes com gentileza para não atrasar o protocolo.',
    body: 'Olá {{cliente}}! Para conseguirmos protocolar a sua *{{tipo_peticao}}* ainda esta semana pela *{{empresa}}*, faltam apenas os itens abaixo (pode enviar foto nítida ou PDF aqui mesmo):\n\n1. {{doc_1}}\n2. {{doc_2}}\n3. Assinatura da procuração digital: {{link_procuracao}}\n\nAssim que recebermos tudo, nossa equipe jurídica já inicia a redação final.',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Marcos' },
      { key: 'tipo_peticao', label: 'Tipo da ação/petição', example: 'Ação Trabalhista' },
      { key: 'empresa', label: 'Escritório', example: 'Silva & Mendes Advocacia' },
      { key: 'doc_1', label: 'Documento 1', example: 'Foto do RG/CNH e comprovante de residência atualizado' },
      { key: 'doc_2', label: 'Documento 2', example: 'Extrato CNIS / TRCT e últimos 3 holerites' },
      { key: 'link_procuracao', label: 'Link de assinatura', example: 'https://assina.exemplo.com.br/procuracao' },
    ],
  },
  {
    id: 'tpl-adv-audiencia-designada',
    title: 'Aviso de Audiência Designada + Orientações ao Cliente',
    nicheId: 'advocacia',
    audience: 'advogados',
    category: 'audiencia_andamento',
    ethicsNote: 'OAB · Preparo seguro para audiência',
    timingHint: 'Assim que o juiz pauta a audiência e novamente 48h antes',
    recommendedUse: 'Comunicar data da audiência e marcar conversa breve de alinhamento prévio.',
    body: 'Olá {{cliente}}, o juiz agendou a audiência do seu processo nº *{{numero_processo}}*!\n\n• *Data e horário:* {{data}} às {{horario}}\n• *Modalidade:* {{modalidade}}\n• *Local / Link:* {{local_ou_link}}\n\nFique tranquilo(a): {{advogado}} estará com você o tempo todo. Vamos agendar uma conversa rápida de preparo no dia *{{data_preparo}}* para alinharmos tudo com calma. Pode confirmar o recebimento desta mensagem?',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Marcos' },
      { key: 'numero_processo', label: 'Número do processo', example: '0001482-54.2026.5.09.0004' },
      { key: 'data', label: 'Data da audiência', example: '22/01/2027' },
      { key: 'horario', label: 'Horário', example: '14:00' },
      { key: 'modalidade', label: 'Modalidade', example: 'Telepresencial (Zoom / PJe)' },
      { key: 'local_ou_link', label: 'Endereço ou link', example: 'https://zoom.us/j/audiencia-trt' },
      { key: 'advogado', label: 'Advogado responsável', example: 'Dr. Ricardo' },
      { key: 'data_preparo', label: 'Dia do alinhamento prévio', example: '20/01 às 16:00' },
    ],
  },
  {
    id: 'tpl-adv-honorarios-pix',
    title: 'Envio de Honorários de Consulta / Entrada via PIX',
    nicheId: 'advocacia',
    audience: 'advogados',
    category: 'pos_consulta_retorno',
    ethicsNote: 'Provimento OAB 205/2021 · Transparência',
    timingHint: 'No agendamento de consulta ou assinatura do contrato de honorários',
    recommendedUse: 'Confirmar honorários combinados com clareza e baixa automática por PIX.',
    body: 'Olá {{cliente}}, conforme combinado no seu atendimento pela *{{empresa}}*, segue o detalhamento para confirmação dos honorários referentes a *{{referencia}}*:\n\n• *Valor:* {{valor}}\n• *Chave / Código PIX:* {{pix}}\n\nAssim que a confirmação automática aparecer em nosso sistema, já enviamos o recibo oficial e damos sequência imediata ao seu agendamento/protocolo.',
    variables: [
      { key: 'cliente', label: 'Nome do cliente', example: 'Cláudia' },
      { key: 'empresa', label: 'Escritório', example: 'Silva & Mendes Advocacia' },
      { key: 'referencia', label: 'Descrição dos honorários', example: 'Consulta de Planejamento Previdenciário (CNIS)' },
      { key: 'valor', label: 'Valor', example: 'R$ 350,00' },
      { key: 'pix', label: 'Chave ou código PIX', example: 'pix@silvamendesadv.com.br' },
    ],
  },
];

/**
 * Strictly returns ONLY the templates relevant to the active tenant:
 * - all custom templates created inside that tenant (already isolated per tenant in store),
 * - plus built-in gallery templates matching the tenant's exact activeNicheId.
 */
export function getTemplatesForTenant(
  activeNicheId: NicheId,
  customTemplates: WhatsAppMessageTemplate[] = [],
): WhatsAppMessageTemplate[] {
  const nicheBuiltIns = WHATSAPP_TEMPLATE_GALLERY.filter(
    (tpl) => resolveTemplateNicheId(tpl) === activeNicheId,
  );
  const normalizedCustom = customTemplates.map((tpl) => ({
    ...tpl,
    nicheId: tpl.nicheId ?? activeNicheId,
    isCustom: true,
  }));
  return [...normalizedCustom, ...nicheBuiltIns];
}

export function extractTemplateVariables(body: string): string[] {
  const matches = body.match(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g) ?? [];
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const raw of matches) {
    const key = raw.replace(/^\{\{\s*|\s*\}\}$/g, '').trim();
    if (key && !seen.has(key)) {
      seen.add(key);
      ordered.push(key);
    }
  }
  return ordered;
}

export function renderWhatsAppTemplate(
  body: string,
  values: Record<string, string>,
): string {
  return body.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key: string) => {
    const val = values[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
    return match;
  });
}

export function filterTemplateGallery(
  templates: WhatsAppMessageTemplate[],
  filters: {
    audience?: 'todos' | TemplateAudience;
    nicheId?: NicheId;
    category: 'todas' | TemplateCategory;
    search: string;
    onlyCustom?: boolean;
  },
): WhatsAppMessageTemplate[] {
  const q = filters.search.trim().toLowerCase();
  return templates.filter((tpl) => {
    if (filters.onlyCustom && !tpl.isCustom) return false;
    if (filters.nicheId && !tpl.isCustom && resolveTemplateNicheId(tpl) !== filters.nicheId) {
      return false;
    }
    if (filters.audience && filters.audience !== 'todos') {
      const targetNiche =
        filters.audience === 'advogados'
          ? 'advocacia'
          : filters.audience === 'dentistas'
            ? 'clinica'
            : filters.audience;
      if (tpl.audience !== filters.audience && resolveTemplateNicheId(tpl) !== targetNiche) {
        return false;
      }
    }
    if (filters.category !== 'todas' && tpl.category !== filters.category) return false;
    if (!q) return true;
    return (
      tpl.title.toLowerCase().includes(q) ||
      tpl.body.toLowerCase().includes(q) ||
      tpl.ethicsNote.toLowerCase().includes(q) ||
      tpl.timingHint.toLowerCase().includes(q) ||
      tpl.recommendedUse.toLowerCase().includes(q)
    );
  });
}

export function buildDefaultVariableValues(
  template: WhatsAppMessageTemplate,
  context: { companyName?: string; lead?: Lead | null },
): Record<string, string> {
  const values: Record<string, string> = {};
  const firstName = context.lead?.name?.trim().split(/\s+/)[0] || '';
  const fullName = context.lead?.name?.trim() || '';
  const company = context.companyName?.trim() || '';

  const specMap = new Map(template.variables.map((v) => [v.key, v.example]));
  const allKeys = Array.from(
    new Set([...template.variables.map((v) => v.key), ...extractTemplateVariables(template.body)]),
  );

  for (const key of allKeys) {
    if ((key === 'cliente' || key === 'paciente' || key === 'nome' || key === 'aluno') && firstName) {
      values[key] = firstName;
    } else if (key === 'nome_completo' && fullName) {
      values[key] = fullName;
    } else if ((key === 'empresa' || key === 'clinica' || key === 'escritorio' || key === 'loja') && company) {
      values[key] = company;
    } else {
      values[key] = specMap.get(key) ?? '';
    }
  }

  return values;
}

const VALID_AUDIENCES = new Set<string>(Object.keys(TEMPLATE_AUDIENCE_LABELS));

export function validateCustomTemplateInput(input: {
  title: string;
  body: string;
  nicheId?: NicheId;
  audience?: TemplateAudience;
  category: TemplateCategory;
  timingHint?: string;
  recommendedUse?: string;
  ethicsNote?: string;
  variables?: TemplateVariableSpec[];
  aiGenerated?: boolean;
}): { valid: true; template: WhatsAppMessageTemplate } | { valid: false; error: string } {
  const title = input.title.trim();
  const body = input.body.trim();
  if (title.length < 3 || title.length > 100) {
    return { valid: false, error: 'Informe um título entre 3 e 100 caracteres.' };
  }
  if (body.length < 15 || body.length > 2000) {
    return { valid: false, error: 'A mensagem do modelo deve ter entre 15 e 2000 caracteres.' };
  }

  const resolvedAudience: TemplateAudience =
    input.audience && VALID_AUDIENCES.has(input.audience)
      ? input.audience
      : input.nicheId && VALID_AUDIENCES.has(input.nicheId)
        ? input.nicheId
        : 'ecommerce';

  const resolvedNicheId: NicheId =
    input.nicheId ??
    (resolvedAudience === 'advogados'
      ? 'advocacia'
      : resolvedAudience === 'dentistas'
        ? 'clinica'
        : resolvedAudience);

  if (!(input.category in TEMPLATE_CATEGORY_LABELS)) {
    return { valid: false, error: 'Categoria de modelo inválida.' };
  }

  const detectedVars = extractTemplateVariables(body);
  const suppliedMap = new Map(
    (input.variables ?? []).map((v) => [v.key, v]),
  );
  const variables: TemplateVariableSpec[] = detectedVars.map((key) => {
    const supplied = suppliedMap.get(key);
    return {
      key,
      label:
        supplied?.label?.trim() ||
        key.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()),
      example: supplied?.example?.trim() || `[${key}]`,
    };
  });

  const audienceLabel = TEMPLATE_AUDIENCE_LABELS[resolvedAudience] ?? 'Personalizado';

  return {
    valid: true,
    template: {
      id: `tpl-custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title,
      nicheId: resolvedNicheId,
      audience: resolvedAudience,
      category: input.category,
      ethicsNote:
        input.ethicsNote?.trim() ||
        (input.aiGenerated
          ? `Criado com IA · ${audienceLabel}`
          : `Modelo personalizado · ${audienceLabel}`),
      timingHint: input.timingHint?.trim() || 'Envio sob demanda no WhatsApp',
      recommendedUse:
        input.recommendedUse?.trim() || 'Modelo personalizado criado para sua operação.',
      body,
      variables,
      isCustom: true,
      aiGenerated: Boolean(input.aiGenerated),
    },
  };
}
