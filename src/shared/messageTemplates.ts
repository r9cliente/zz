import type { Lead } from './consortium.js';

export type TemplateAudience = 'dentistas' | 'advogados';

export type TemplateCategory =
  | 'confirmacao_consulta'
  | 'lembrete_antifalta'
  | 'peticao_protocolo'
  | 'documentos_procuracao'
  | 'audiencia_andamento'
  | 'pos_consulta_retorno';

export interface TemplateVariableSpec {
  key: string;
  label: string;
  example: string;
}

export interface WhatsAppMessageTemplate {
  id: string;
  title: string;
  audience: TemplateAudience;
  category: TemplateCategory;
  ethicsNote: string;
  timingHint: string;
  recommendedUse: string;
  body: string;
  variables: TemplateVariableSpec[];
  isCustom?: boolean;
}

export const TEMPLATE_CATEGORY_LABELS: Record<TemplateCategory, string> = {
  confirmacao_consulta: 'Confirmação de Consulta',
  lembrete_antifalta: 'Lembrete Anti-Falta',
  peticao_protocolo: 'Petições & Protocolos',
  documentos_procuracao: 'Documentos & Procuração',
  audiencia_andamento: 'Audiências & Andamento',
  pos_consulta_retorno: 'Pós-Consulta & PIX',
};

export const TEMPLATE_AUDIENCE_LABELS: Record<TemplateAudience, string> = {
  dentistas: 'Dentistas & Clínicas',
  advogados: 'Advogados & Escritórios',
};

export const WHATSAPP_TEMPLATE_GALLERY: WhatsAppMessageTemplate[] = [
  // ===================== DENTISTAS & CLÍNICAS =====================
  {
    id: 'tpl-dent-confirm-24h',
    title: 'Confirmação de Avaliação Odontológica (24h antes)',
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

  // ===================== ADVOGADOS & ESCRITÓRIOS =====================
  {
    id: 'tpl-adv-confirm-consulta',
    title: 'Confirmação de Consulta Jurídica (Online / Presencial)',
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
    audience: 'todos' | TemplateAudience;
    category: 'todas' | TemplateCategory;
    search: string;
  },
): WhatsAppMessageTemplate[] {
  const q = filters.search.trim().toLowerCase();
  return templates.filter((tpl) => {
    if (filters.audience !== 'todos' && tpl.audience !== filters.audience) return false;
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
    if ((key === 'cliente' || key === 'paciente' || key === 'nome') && firstName) {
      values[key] = firstName;
    } else if (key === 'nome_completo' && fullName) {
      values[key] = fullName;
    } else if ((key === 'empresa' || key === 'clinica' || key === 'escritorio') && company) {
      values[key] = company;
    } else {
      values[key] = specMap.get(key) ?? '';
    }
  }

  return values;
}

export function validateCustomTemplateInput(input: {
  title: string;
  body: string;
  audience: TemplateAudience;
  category: TemplateCategory;
  timingHint?: string;
}): { valid: true; template: WhatsAppMessageTemplate } | { valid: false; error: string } {
  const title = input.title.trim();
  const body = input.body.trim();
  if (title.length < 3 || title.length > 100) {
    return { valid: false, error: 'Informe um título entre 3 e 100 caracteres.' };
  }
  if (body.length < 15 || body.length > 2000) {
    return { valid: false, error: 'A mensagem do modelo deve ter entre 15 e 2000 caracteres.' };
  }
  if (input.audience !== 'dentistas' && input.audience !== 'advogados') {
    return { valid: false, error: 'Selecione o público-alvo (Dentistas ou Advogados).' };
  }
  if (!(input.category in TEMPLATE_CATEGORY_LABELS)) {
    return { valid: false, error: 'Categoria de modelo inválida.' };
  }

  const detectedVars = extractTemplateVariables(body);
  const variables: TemplateVariableSpec[] = detectedVars.map((key) => ({
    key,
    label: key.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()),
    example: `[${key}]`,
  }));

  return {
    valid: true,
    template: {
      id: `tpl-custom-${Date.now()}`,
      title,
      audience: input.audience,
      category: input.category,
      ethicsNote:
        input.audience === 'advogados'
          ? 'Modelo personalizado · Advocacia'
          : 'Modelo personalizado · Odontologia',
      timingHint: input.timingHint?.trim() || 'Envio sob demanda no WhatsApp',
      recommendedUse: 'Modelo personalizado criado pela sua equipe.',
      body,
      variables,
      isCustom: true,
    },
  };
}
