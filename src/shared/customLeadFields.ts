import { stripControlChars, type ValidationResult } from './teamOps.js';
import type { Lead, LeadStage } from './consortium.js';
import type { NicheId } from './niches.js';
import { escapeIntegrationCsvCell } from './integrationsHardening.js';

export const MAX_CUSTOM_LEAD_FIELDS = 40;
export const MAX_CUSTOM_FIELD_VALUE_LEN = 400;
export const MAX_CUSTOM_FIELD_OPTIONS = 25;
export const MAX_AUTO_FILL_KEYWORDS = 12;
export const MAX_TARGET_LEAD_IDS = 200;

export const ALL_LEAD_STAGES: readonly LeadStage[] = [
  'novo',
  'qualificado',
  'simulacao',
  'proposta',
  'fechado',
] as const;

const VALID_LEAD_STAGES = new Set<LeadStage>(ALL_LEAD_STAGES);

export type CustomLeadFieldType =
  | 'text'
  | 'number'
  | 'email'
  | 'phone'
  | 'date'
  | 'select'
  | 'cpf_cnpj'
  | 'boolean';

export type LeadFieldAskStrategy = 'natural' | 'direct' | 'on_interest';
export type LeadCollectionTone = 'consultivo' | 'objetivo' | 'amigavel';

export interface CustomLeadFieldAutoFillRule {
  autoAsk: boolean;
  askStrategy: LeadFieldAskStrategy;
  triggerStages: LeadStage[];
  questionTemplate?: string;
  keywords?: string[];
  overwriteExisting: boolean;
}

export interface LeadCollectionGlobalRules {
  enabled: boolean;
  silentExtractOnly: boolean;
  maxQuestionsPerReply: 1 | 2;
  tone: LeadCollectionTone;
  respectTriggerStages: boolean;
}

export const DEFAULT_AUTO_FILL_RULE: CustomLeadFieldAutoFillRule = {
  autoAsk: true,
  askStrategy: 'natural',
  triggerStages: [],
  overwriteExisting: false,
};

export const DEFAULT_LEAD_COLLECTION_GLOBAL_RULES: LeadCollectionGlobalRules = {
  enabled: true,
  silentExtractOnly: false,
  maxQuestionsPerReply: 1,
  tone: 'consultivo',
  respectTriggerStages: true,
};

export const ASK_STRATEGY_OPTIONS: Array<{
  id: LeadFieldAskStrategy;
  label: string;
  hint: string;
}> = [
  {
    id: 'natural',
    label: 'Natural na conversa',
    hint: 'Encaixa a pergunta de forma orgânica após responder à dúvida do cliente',
  },
  {
    id: 'on_interest',
    label: 'Quando houver interesse',
    hint: 'Pergunta somente se o lead demonstrar intenção de orçamento, agenda ou compra',
  },
  {
    id: 'direct',
    label: 'Direta e objetiva',
    hint: 'Solicita o dado com clareza para agilizar a triagem ou proposta',
  },
];

export const LEAD_COLLECTION_TONE_OPTIONS: Array<{
  id: LeadCollectionTone;
  label: string;
  hint: string;
}> = [
  { id: 'consultivo', label: 'Consultivo', hint: 'Acolhedor, explica o motivo de pedir o dado' },
  { id: 'amigavel', label: 'Amigável', hint: 'Leve e próximo, ótimo para atendimento B2C' },
  { id: 'objetivo', label: 'Objetivo', hint: 'Rápido e direto ao ponto, ideal para alto volume' },
];

export const CUSTOM_LEAD_FIELD_TYPES: Array<{
  id: CustomLeadFieldType;
  label: string;
  hint: string;
}> = [
  { id: 'text', label: 'Texto livre', hint: 'Cidade, profissão, interesse ou observação' },
  { id: 'number', label: 'Número / Valor', hint: 'Orçamento, renda, idade ou quantidade' },
  { id: 'email', label: 'E-mail', hint: 'Endereço de e-mail do cliente' },
  { id: 'phone', label: 'Telefone / WhatsApp', hint: 'Contato alternativo ou fixo' },
  { id: 'date', label: 'Data', hint: 'Nascimento, melhor dia ou prazo desejado' },
  { id: 'select', label: 'Lista de opções', hint: 'Escolha única entre opções fixas' },
  { id: 'cpf_cnpj', label: 'CPF / CNPJ', hint: 'Documento fiscal para cadastro ou proposta' },
  { id: 'boolean', label: 'Sim / Não', hint: 'Confirmação direta (ex.: possui CNPJ?)' },
];

const VALID_FIELD_TYPES = new Set<CustomLeadFieldType>(
  CUSTOM_LEAD_FIELD_TYPES.map((t) => t.id),
);
const VALID_ASK_STRATEGIES = new Set<LeadFieldAskStrategy>(
  ASK_STRATEGY_OPTIONS.map((s) => s.id),
);
const VALID_TONES = new Set<LeadCollectionTone>(
  LEAD_COLLECTION_TONE_OPTIONS.map((t) => t.id),
);

export interface CustomLeadField {
  id: string;
  key: string;
  label: string;
  description?: string;
  type: CustomLeadFieldType;
  options?: string[];
  required: boolean;
  assignedAgentId: 'auto' | string;
  enabled: boolean;
  order: number;
  /** Quando vazio/omitido, o campo vale para todos os leads (global). */
  targetLeadIds?: string[];
  autoFillRule?: CustomLeadFieldAutoFillRule;
  createdAt: string;
}

export interface CustomLeadFieldStatsItem {
  fieldId: string;
  key: string;
  filledCount: number;
  missingCount: number;
  fillRatePercent: number;
}

export interface TenantLeadFieldPresetField {
  key: string;
  label: string;
  description: string;
  type: CustomLeadFieldType;
  options?: string[];
  required: boolean;
  autoFillRule: CustomLeadFieldAutoFillRule;
}

export interface TenantLeadFieldPreset {
  id: NicheId;
  name: string;
  shortLabel: string;
  description: string;
  recommendedTone: LeadCollectionTone;
  fields: TenantLeadFieldPresetField[];
}

export const TENANT_FIELD_PRESETS: TenantLeadFieldPreset[] = [
  {
    id: 'ecommerce',
    name: 'E-commerce & Varejo',
    shortLabel: 'E-commerce',
    description: 'Coleta perfil de compra, cidade/CEP, tamanho ou variante e forma de pagamento.',
    recommendedTone: 'amigavel',
    fields: [
      {
        key: 'cidade_entrega',
        label: 'Cidade / CEP de entrega',
        description: 'Usar para calcular frete e prazo de envio.',
        type: 'text',
        required: true,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'on_interest',
          triggerStages: ['novo', 'qualificado', 'proposta'],
          questionTemplate: 'Para eu conferir certinho o frete e o prazo, qual é a sua cidade ou CEP?',
          keywords: ['frete', 'entrega', 'cep', 'envio', 'cidade'],
          overwriteExisting: true,
        },
      },
      {
        key: 'tamanho_modelo',
        label: 'Tamanho / Cor desejada',
        description: 'Identificar variante do produto antes de enviar link ou PIX.',
        type: 'text',
        required: true,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'natural',
          triggerStages: ['novo', 'qualificado'],
          questionTemplate: 'Qual tamanho ou cor você prefere para eu checar a disponibilidade?',
          keywords: ['tamanho', 'cor', 'modelo', 'numero'],
          overwriteExisting: true,
        },
      },
      {
        key: 'forma_pagamento',
        label: 'Forma de pagamento preferida',
        description: 'Ajudar no fechamento com desconto PIX ou parcelamento.',
        type: 'select',
        options: ['PIX', 'Cartão de Crédito', 'Boleto', 'Link de Pagamento'],
        required: false,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'on_interest',
          triggerStages: ['simulacao', 'proposta'],
          questionTemplate: 'Você prefere fechar no PIX (com condição especial) ou no cartão?',
          keywords: ['pix', 'cartao', 'parcelar', 'boleto', 'pagamento'],
          overwriteExisting: true,
        },
      },
      {
        key: 'email_pedido',
        label: 'E-mail para envio do pedido',
        description: 'Necessário para nota fiscal e código de rastreamento.',
        type: 'email',
        required: false,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'direct',
          triggerStages: ['proposta', 'fechado'],
          questionTemplate: 'Me passa seu melhor e-mail para enviarmos a nota e o rastreio?',
          keywords: ['email', 'e-mail', 'rastreio', 'nota'],
          overwriteExisting: false,
        },
      },
      {
        key: 'cpf_nota',
        label: 'CPF / CNPJ para NF',
        description: 'Emitir nota fiscal após confirmação da compra.',
        type: 'cpf_cnpj',
        required: false,
        autoFillRule: {
          autoAsk: false,
          askStrategy: 'direct',
          triggerStages: ['proposta', 'fechado'],
          questionTemplate: 'Qual CPF ou CNPJ deseja incluir na nota fiscal?',
          keywords: ['cpf', 'cnpj', 'nota fiscal'],
          overwriteExisting: false,
        },
      },
    ],
  },
  {
    id: 'consorcio',
    name: 'Consórcios & Investimentos',
    shortLabel: 'Consórcios',
    description: 'Qualifica objetivo do crédito, faixa de parcela, prazo e lance disponível.',
    recommendedTone: 'consultivo',
    fields: [
      {
        key: 'objetivo_credito',
        label: 'Objetivo da carta',
        description: 'Descobrir se é imóvel, veículo, serviço ou investimento.',
        type: 'select',
        options: ['Imóvel', 'Veículo', 'Pesados / Agro', 'Serviços', 'Investimento'],
        required: true,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'natural',
          triggerStages: ['novo', 'qualificado'],
          questionTemplate: 'Você está pensando na carta para imóvel, veículo ou investimento?',
          keywords: ['imovel', 'carro', 'veiculo', 'casa', 'moto', 'caminhao'],
          overwriteExisting: false,
        },
      },
      {
        key: 'parcela_ideal',
        label: 'Parcela mensal confortável',
        description: 'Valor aproximado que cabe no bolso por mês.',
        type: 'number',
        required: true,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'on_interest',
          triggerStages: ['novo', 'qualificado', 'simulacao'],
          questionTemplate: 'Qual faixa de parcela mensal fica mais confortável para você hoje?',
          keywords: ['parcela', 'mensal', 'por mes', 'pagar'],
          overwriteExisting: true,
        },
      },
      {
        key: 'pretende_dar_lance',
        label: 'Possui valor para lance?',
        description: 'Saber se pretende acelerar a contemplação com lance ou FGTS.',
        type: 'boolean',
        required: false,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'on_interest',
          triggerStages: ['qualificado', 'simulacao', 'proposta'],
          questionTemplate: 'Você pensa em oferecer algum lance ou usar FGTS para acelerar a contemplação?',
          keywords: ['lance', 'fgts', 'entrada', 'contemplacao'],
          overwriteExisting: true,
        },
      },
      {
        key: 'cpf_simulacao',
        label: 'CPF / CNPJ para proposta',
        description: 'Usar somente ao formalizar a simulação ou reserva da cota.',
        type: 'cpf_cnpj',
        required: false,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'direct',
          triggerStages: ['proposta'],
          questionTemplate: 'Para formalizar a proposta oficial da cota, qual seu CPF ou CNPJ?',
          keywords: ['cpf', 'cnpj', 'proposta', 'cadastro'],
          overwriteExisting: false,
        },
      },
      {
        key: 'cidade_uf',
        label: 'Cidade / Estado',
        description: 'Identificar região de atendimento.',
        type: 'text',
        required: false,
        autoFillRule: {
          autoAsk: false,
          askStrategy: 'natural',
          triggerStages: ['novo', 'qualificado'],
          questionTemplate: 'De qual cidade você fala?',
          keywords: ['cidade', 'estado', 'moro'],
          overwriteExisting: false,
        },
      },
    ],
  },
  {
    id: 'imobiliaria',
    name: 'Imobiliária & Corretores',
    shortLabel: 'Imobiliária',
    description: 'Mapeia compra/locação, bairro desejado, dormitórios, orçamento e uso de financiamento.',
    recommendedTone: 'consultivo',
    fields: [
      {
        key: 'tipo_operacao',
        label: 'Compra ou Locação',
        description: 'Separar funil de venda e aluguel logo no início.',
        type: 'select',
        options: ['Compra', 'Locação', 'Temporada', 'Investimento'],
        required: true,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'natural',
          triggerStages: ['novo'],
          questionTemplate: 'Você está buscando imóvel para compra ou locação?',
          keywords: ['comprar', 'alugar', 'locacao', 'aluguel', 'investir'],
          overwriteExisting: false,
        },
      },
      {
        key: 'bairro_preferencia',
        label: 'Bairro ou região desejada',
        description: 'Filtrar opções compatíveis no catálogo.',
        type: 'text',
        required: true,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'natural',
          triggerStages: ['novo', 'qualificado'],
          questionTemplate: 'Quais bairros ou regiões fazem mais sentido para você?',
          keywords: ['bairro', 'regiao', 'zona', 'centro', 'proximo'],
          overwriteExisting: true,
        },
      },
      {
        key: 'orcamento_imovel',
        label: 'Faixa de investimento',
        description: 'Teto aproximado de compra ou aluguel.',
        type: 'number',
        required: true,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'on_interest',
          triggerStages: ['qualificado', 'simulacao'],
          questionTemplate: 'Qual faixa de valor você pretende investir para eu separar as melhores opções?',
          keywords: ['valor', 'orcamento', 'limite', 'ate'],
          overwriteExisting: true,
        },
      },
      {
        key: 'quartos_vagas',
        label: 'Quartos / Vagas',
        description: 'Preferência de dormitórios e garagem.',
        type: 'text',
        required: false,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'natural',
          triggerStages: ['novo', 'qualificado'],
          questionTemplate: 'Quantos quartos e vagas de garagem você precisa?',
          keywords: ['quartos', 'suite', 'dormitorios', 'vaga', 'garagem'],
          overwriteExisting: true,
        },
      },
      {
        key: 'usa_financiamento',
        label: 'Vai financiar / usar FGTS?',
        description: 'Qualificar forma de aquisição antes da visita.',
        type: 'boolean',
        required: false,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'on_interest',
          triggerStages: ['simulacao', 'proposta'],
          questionTemplate: 'Você pretende fazer financiamento bancário ou usar FGTS?',
          keywords: ['financiar', 'financiamento', 'fgts', 'a vista'],
          overwriteExisting: true,
        },
      },
    ],
  },
  {
    id: 'clinica',
    name: 'Clínica Médica & Odontológica',
    shortLabel: 'Clínica / Odonto',
    description: 'Triagem de especialidade, convênio vs particular, melhor turno e nascimento.',
    recommendedTone: 'amigavel',
    fields: [
      {
        key: 'especialidade_interesse',
        label: 'Especialidade / Queixa',
        description: 'Identificar área ou procedimento procurado.',
        type: 'text',
        required: true,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'natural',
          triggerStages: ['novo', 'qualificado'],
          questionTemplate: 'Qual especialidade ou atendimento você está procurando?',
          keywords: ['consulta', 'avaliacao', 'dor', 'exame', 'limpeza', 'tratamento'],
          overwriteExisting: false,
        },
      },
      {
        key: 'convenio_particular',
        label: 'Convênio ou Particular',
        description: 'Verificar cobertura antes de oferecer horários.',
        type: 'select',
        options: ['Particular', 'Unimed', 'Bradesco Saúde', 'SulAmérica', 'Amil', 'Outro convênio'],
        required: true,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'natural',
          triggerStages: ['novo', 'qualificado'],
          questionTemplate: 'O atendimento seria particular ou por algum convênio?',
          keywords: ['convenio', 'plano', 'unimed', 'bradesco', 'particular'],
          overwriteExisting: false,
        },
      },
      {
        key: 'turno_preferencia',
        label: 'Melhor período para consulta',
        description: 'Agilizar oferta de horários livres.',
        type: 'select',
        options: ['Manhã', 'Tarde', 'Noite', 'Qualquer horário'],
        required: false,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'on_interest',
          triggerStages: ['qualificado', 'proposta'],
          questionTemplate: 'Qual período costuma ficar melhor na sua rotina: manhã, tarde ou noite?',
          keywords: ['manha', 'tarde', 'noite', 'horario', 'agendar'],
          overwriteExisting: true,
        },
      },
      {
        key: 'data_nascimento',
        label: 'Data de nascimento',
        description: 'Usar na abertura de prontuário antes da consulta.',
        type: 'date',
        required: false,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'direct',
          triggerStages: ['proposta', 'fechado'],
          questionTemplate: 'Para pré-cadastrar sua ficha, qual a sua data de nascimento?',
          keywords: ['nascimento', 'nasci', 'idade', 'ficha'],
          overwriteExisting: false,
        },
      },
      {
        key: 'cpf_paciente',
        label: 'CPF do paciente',
        description: 'Emissão de recibo e confirmação da consulta.',
        type: 'cpf_cnpj',
        required: false,
        autoFillRule: {
          autoAsk: false,
          askStrategy: 'direct',
          triggerStages: ['proposta', 'fechado'],
          questionTemplate: 'Qual o CPF do paciente para concluir o cadastro?',
          keywords: ['cpf', 'recibo', 'nota'],
          overwriteExisting: false,
        },
      },
    ],
  },
  {
    id: 'estetica',
    name: 'Clínica de Estética & Beleza',
    shortLabel: 'Estética',
    description: 'Coleta procedimento desejado, objetivo estético, disponibilidade e histórico.',
    recommendedTone: 'amigavel',
    fields: [
      {
        key: 'procedimento_desejado',
        label: 'Procedimento de interesse',
        description: 'Identificar serviço (harmonização, botox, laser, limpeza, etc.).',
        type: 'text',
        required: true,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'natural',
          triggerStages: ['novo', 'qualificado'],
          questionTemplate: 'Qual procedimento você tem vontade de conhecer ou agendar?',
          keywords: ['botox', 'laser', 'limpeza', 'harmonizacao', 'preenchimento', 'depilacao'],
          overwriteExisting: false,
        },
      },
      {
        key: 'ja_realizou_antes',
        label: 'Já fez esse procedimento?',
        description: 'Ajuda na recomendação de avaliação e pacote.',
        type: 'boolean',
        required: false,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'natural',
          triggerStages: ['novo', 'qualificado'],
          questionTemplate: 'Você já realizou esse procedimento antes ou seria a primeira vez?',
          keywords: ['primeira vez', 'ja fiz', 'retoque', 'manutencao'],
          overwriteExisting: false,
        },
      },
      {
        key: 'melhor_dia_semana',
        label: 'Melhor dia / turno',
        description: 'Otimizar agendamento da avaliação.',
        type: 'select',
        options: ['Segunda a Quarta', 'Quinta ou Sexta', 'Sábado', 'Indiferente'],
        required: true,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'on_interest',
          triggerStages: ['qualificado', 'proposta'],
          questionTemplate: 'Qual dia da semana fica mais tranquilo para você vir fazer a avaliação?',
          keywords: ['sabado', 'semana', 'agenda', 'marcar', 'horario'],
          overwriteExisting: true,
        },
      },
      {
        key: 'email_orcamento',
        label: 'E-mail para envio do plano',
        description: 'Envio de recomendações e contrato de pacote.',
        type: 'email',
        required: false,
        autoFillRule: {
          autoAsk: false,
          askStrategy: 'direct',
          triggerStages: ['proposta', 'fechado'],
          questionTemplate: 'Qual e-mail prefere para receber seu plano personalizado?',
          keywords: ['email', 'e-mail'],
          overwriteExisting: false,
        },
      },
    ],
  },
  {
    id: 'advocacia',
    name: 'Escritório de Advocacia',
    shortLabel: 'Advocacia',
    description: 'Triagem jurídica segura: área do caso, urgência, cidade/comarca e e-mail.',
    recommendedTone: 'consultivo',
    fields: [
      {
        key: 'area_juridica',
        label: 'Área do caso',
        description: 'Direcionar para o especialista adequado.',
        type: 'select',
        options: ['Trabalhista', 'Previdenciário', 'Família', 'Cível', 'Consumidor', 'Tributário / Empresarial'],
        required: true,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'natural',
          triggerStages: ['novo'],
          questionTemplate: 'Para direcionar ao advogado especialista, seu caso é na área trabalhista, família, previdenciária ou outra?',
          keywords: ['demissao', 'rescisao', 'aposentadoria', 'inss', 'divorcio', 'pensao', 'processo'],
          overwriteExisting: false,
        },
      },
      {
        key: 'urgencia_prazo',
        label: 'Há prazo ou audiência próxima?',
        description: 'Priorizar casos urgentes no CRM.',
        type: 'boolean',
        required: true,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'direct',
          triggerStages: ['novo', 'qualificado'],
          questionTemplate: 'Você já recebeu alguma intimação ou tem prazo/audiência correndo?',
          keywords: ['audiencia', 'prazo', 'intimacao', 'urgente', 'liminar'],
          overwriteExisting: true,
        },
      },
      {
        key: 'cidade_comarca',
        label: 'Cidade / Comarca',
        description: 'Confirmar local de atendimento ou atuação.',
        type: 'text',
        required: false,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'natural',
          triggerStages: ['qualificado'],
          questionTemplate: 'Em qual cidade você mora ou tramita o processo?',
          keywords: ['cidade', 'comarca', 'estado', 'forum'],
          overwriteExisting: false,
        },
      },
      {
        key: 'email_cliente',
        label: 'E-mail para envio de contrato',
        description: 'Enviar procuração e link da reunião.',
        type: 'email',
        required: false,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'direct',
          triggerStages: ['proposta', 'fechado'],
          questionTemplate: 'Qual seu melhor e-mail para enviarmos o resumo e o link da consulta?',
          keywords: ['email', 'e-mail', 'contrato', 'reuniao'],
          overwriteExisting: false,
        },
      },
      {
        key: 'cpf_cnpj_cliente',
        label: 'CPF / CNPJ',
        description: 'Necessário para consulta processual ou contrato.',
        type: 'cpf_cnpj',
        required: false,
        autoFillRule: {
          autoAsk: false,
          askStrategy: 'direct',
          triggerStages: ['proposta', 'fechado'],
          questionTemplate: 'Qual CPF ou CNPJ devemos usar no contrato de honorários?',
          keywords: ['cpf', 'cnpj', 'procuracao'],
          overwriteExisting: false,
        },
      },
    ],
  },
  {
    id: 'automotivo',
    name: 'Automotivo & Concessionária',
    shortLabel: 'Automotivo',
    description: 'Coleta modelo de interesse, carro na troca, entrada disponível e ano mínimo.',
    recommendedTone: 'objetivo',
    fields: [
      {
        key: 'modelo_interesse',
        label: 'Veículo / Modelo de interesse',
        description: 'Identificar carro ou serviço desejado.',
        type: 'text',
        required: true,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'natural',
          triggerStages: ['novo', 'qualificado'],
          questionTemplate: 'Qual modelo ou categoria de veículo você está procurando?',
          keywords: ['modelo', 'carro', 'suv', 'sedan', 'hatch', 'moto', 'ano'],
          overwriteExisting: true,
        },
      },
      {
        key: 'possui_troca',
        label: 'Tem veículo na troca?',
        description: 'Acionar avaliação rápida de seminovo.',
        type: 'boolean',
        required: true,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'on_interest',
          triggerStages: ['qualificado', 'simulacao'],
          questionTemplate: 'Você pretende dar algum veículo na troca?',
          keywords: ['troca', 'usado', 'avaliar', 'meu carro'],
          overwriteExisting: true,
        },
      },
      {
        key: 'valor_entrada',
        label: 'Valor de entrada disponível',
        description: 'Calcular simulação de financiamento mais realista.',
        type: 'number',
        required: false,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'on_interest',
          triggerStages: ['simulacao', 'proposta'],
          questionTemplate: 'Quanto você pensa em dar de entrada para eu simular as parcelas?',
          keywords: ['entrada', 'financiar', 'parcela', 'sinal'],
          overwriteExisting: true,
        },
      },
      {
        key: 'cpf_ficha',
        label: 'CPF para análise de crédito',
        description: 'Aprovação prévia junto aos bancos.',
        type: 'cpf_cnpj',
        required: false,
        autoFillRule: {
          autoAsk: false,
          askStrategy: 'direct',
          triggerStages: ['proposta'],
          questionTemplate: 'Para rodar a análise de crédito sem compromisso, qual o seu CPF?',
          keywords: ['cpf', 'ficha', 'credito', 'aprovar'],
          overwriteExisting: false,
        },
      },
    ],
  },
  {
    id: 'energia_solar',
    name: 'Energia Solar & Projetos',
    shortLabel: 'Energia Solar',
    description: 'Dimensiona projeto: valor da conta de luz, tipo de imóvel e cidade/concessionária.',
    recommendedTone: 'consultivo',
    fields: [
      {
        key: 'media_conta_luz',
        label: 'Média mensal da conta de luz',
        description: 'Base para calcular economia estimada e potência kWp.',
        type: 'number',
        required: true,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'natural',
          triggerStages: ['novo', 'qualificado', 'simulacao'],
          questionTemplate: 'Em média, quanto vem a sua conta de luz por mês?',
          keywords: ['conta', 'energia', 'luz', 'fatura', 'kwh'],
          overwriteExisting: true,
        },
      },
      {
        key: 'tipo_imovel_solar',
        label: 'Tipo de imóvel / telhado',
        description: 'Definir estrutura de fixação.',
        type: 'select',
        options: ['Residencial', 'Comercial', 'Rural / Agro', 'Industrial'],
        required: true,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'natural',
          triggerStages: ['novo', 'qualificado'],
          questionTemplate: 'O sistema seria para residência, comércio ou propriedade rural?',
          keywords: ['casa', 'residencia', 'empresa', 'sitio', 'fazenda', 'comercio'],
          overwriteExisting: false,
        },
      },
      {
        key: 'cidade_instalacao',
        label: 'Cidade / Concessionária',
        description: 'Calcular irradiação solar e regras locais.',
        type: 'text',
        required: true,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'on_interest',
          triggerStages: ['qualificado', 'simulacao'],
          questionTemplate: 'Em qual cidade seria a instalação para eu calcular a irradiação correta?',
          keywords: ['cidade', 'enel', 'cpfl', 'cemig', 'copel', 'equatorial'],
          overwriteExisting: false,
        },
      },
      {
        key: 'email_proposta',
        label: 'E-mail para estudo técnico',
        description: 'Envio da proposta em PDF com payback.',
        type: 'email',
        required: false,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'direct',
          triggerStages: ['proposta'],
          questionTemplate: 'Qual e-mail prefere para receber o estudo solar completo?',
          keywords: ['email', 'e-mail', 'proposta', 'pdf'],
          overwriteExisting: false,
        },
      },
    ],
  },
  {
    id: 'delivery',
    name: 'Delivery & Gastronomia',
    shortLabel: 'Delivery',
    description: 'Agiliza pedido: bairro/endereço, observação de restrição, pagamento e troco.',
    recommendedTone: 'objetivo',
    fields: [
      {
        key: 'endereco_entrega',
        label: 'Endereço completo',
        description: 'Confirmar taxa e área de entrega.',
        type: 'text',
        required: true,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'direct',
          triggerStages: ['novo', 'proposta'],
          questionTemplate: 'Qual o endereço completo (rua, número e bairro) para entrega?',
          keywords: ['endereco', 'rua', 'bairro', 'entregar', 'numero'],
          overwriteExisting: true,
        },
      },
      {
        key: 'forma_pagamento_pedido',
        label: 'Forma de pagamento',
        description: 'Agilizar preparo e maquininha.',
        type: 'select',
        options: ['PIX', 'Cartão na entrega', 'Dinheiro (precisa troco)', 'Retirada no balcão'],
        required: true,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'on_interest',
          triggerStages: ['simulacao', 'proposta'],
          questionTemplate: 'Como você prefere pagar: PIX, cartão na entrega ou dinheiro?',
          keywords: ['pix', 'cartao', 'dinheiro', 'troco', 'retirar'],
          overwriteExisting: true,
        },
      },
      {
        key: 'restricao_alimentar',
        label: 'Alergia / observação',
        description: 'Evitar erros no preparo do pedido.',
        type: 'text',
        required: false,
        autoFillRule: {
          autoAsk: false,
          askStrategy: 'natural',
          triggerStages: ['novo', 'qualificado'],
          questionTemplate: 'Tem alguma observação ou ingrediente para retirar?',
          keywords: ['sem', 'alergia', 'lactose', 'gluten', 'cebola', 'observacao'],
          overwriteExisting: true,
        },
      },
    ],
  },
  {
    id: 'educacao',
    name: 'Educação, Cursos & Mentorias',
    shortLabel: 'Educação',
    description: 'Qualifica objetivo de estudo, nível atual, formato preferido e melhor turno.',
    recommendedTone: 'amigavel',
    fields: [
      {
        key: 'curso_interesse',
        label: 'Curso ou área desejada',
        description: 'Mapear produto educacional correto.',
        type: 'text',
        required: true,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'natural',
          triggerStages: ['novo', 'qualificado'],
          questionTemplate: 'Qual curso ou habilidade você quer desenvolver agora?',
          keywords: ['curso', 'mentoria', 'aula', 'turma', 'aprender', 'certificado'],
          overwriteExisting: false,
        },
      },
      {
        key: 'formato_estudo',
        label: 'Formato preferido',
        description: 'Separar online ao vivo, gravado ou presencial.',
        type: 'select',
        options: ['Online ao vivo', 'Online gravado', 'Presencial', 'Híbrido'],
        required: false,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'natural',
          triggerStages: ['novo', 'qualificado'],
          questionTemplate: 'Você prefere estudar online ao vivo, gravado ou presencial?',
          keywords: ['online', 'presencial', 'ao vivo', 'gravado', 'ead'],
          overwriteExisting: false,
        },
      },
      {
        key: 'nivel_atual',
        label: 'Nível de experiência',
        description: 'Indicar a turma ideal para o aluno.',
        type: 'select',
        options: ['Iniciante', 'Intermediário', 'Avançado'],
        required: false,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'on_interest',
          triggerStages: ['qualificado', 'simulacao'],
          questionTemplate: 'Hoje você se considera iniciante, intermediário ou já atua na área?',
          keywords: ['iniciante', 'zero', 'intermediario', 'avancado', 'experiencia'],
          overwriteExisting: true,
        },
      },
      {
        key: 'email_matricula',
        label: 'E-mail para matrícula',
        description: 'Liberar acesso à plataforma e envio da ementa.',
        type: 'email',
        required: false,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'direct',
          triggerStages: ['proposta', 'fechado'],
          questionTemplate: 'Qual seu melhor e-mail para enviarmos a ementa e o link de matrícula?',
          keywords: ['email', 'e-mail', 'matricula', 'acesso'],
          overwriteExisting: false,
        },
      },
    ],
  },
];

export function getTenantLeadFieldPreset(nicheId: string | undefined): TenantLeadFieldPreset {
  const match = TENANT_FIELD_PRESETS.find((p) => p.id === nicheId);
  return match ?? TENANT_FIELD_PRESETS[0];
}

export function computePresetDiff(
  preset: TenantLeadFieldPreset,
  existingFields: readonly CustomLeadField[],
): {
  toCreate: TenantLeadFieldPresetField[];
  alreadyExists: TenantLeadFieldPresetField[];
} {
  const existingKeys = new Set(existingFields.map((f) => f.key.toLowerCase()));
  const toCreate: TenantLeadFieldPresetField[] = [];
  const alreadyExists: TenantLeadFieldPresetField[] = [];
  for (const field of preset.fields) {
    if (existingKeys.has(field.key.toLowerCase())) alreadyExists.push(field);
    else toCreate.push(field);
  }
  return { toCreate, alreadyExists };
}

export function slugifyFieldKey(raw: string): string {
  return stripControlChars(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

function sanitizeShortText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return stripControlChars(raw).trim().slice(0, maxLen);
}

function parseOptionsInput(raw: unknown): string[] {
  const list: string[] = Array.isArray(raw)
    ? raw.filter((v): v is string => typeof v === 'string')
    : typeof raw === 'string'
      ? raw.split(/[\n,;]+/)
      : [];
  return Array.from(
    new Set(
      list
        .map((item) => sanitizeShortText(item, 60))
        .filter(Boolean),
    ),
  ).slice(0, MAX_CUSTOM_FIELD_OPTIONS);
}

function parseKeywordsInput(raw: unknown): string[] {
  const list: string[] = Array.isArray(raw)
    ? raw.filter((v): v is string => typeof v === 'string')
    : typeof raw === 'string'
      ? raw.split(/[\n,;]+/)
      : [];
  return Array.from(
    new Set(
      list
        .map((item) => sanitizeShortText(item, 40).toLowerCase())
        .filter((item) => item.length >= 2),
    ),
  ).slice(0, MAX_AUTO_FILL_KEYWORDS);
}

export function normalizeAutoFillRule(
  raw: unknown,
  fallback: CustomLeadFieldAutoFillRule = DEFAULT_AUTO_FILL_RULE,
): CustomLeadFieldAutoFillRule {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...fallback, triggerStages: [...fallback.triggerStages] };
  }
  const obj = raw as Record<string, unknown>;
  const askStrategyRaw = obj.askStrategy as LeadFieldAskStrategy;
  const askStrategy =
    typeof obj.askStrategy === 'string' && VALID_ASK_STRATEGIES.has(askStrategyRaw)
      ? askStrategyRaw
      : fallback.askStrategy;

  const triggerStages = Array.isArray(obj.triggerStages)
    ? Array.from(
        new Set(
          obj.triggerStages.filter(
            (st): st is LeadStage => typeof st === 'string' && VALID_LEAD_STAGES.has(st as LeadStage),
          ),
        ),
      )
    : [...fallback.triggerStages];

  const questionTemplate = sanitizeShortText(obj.questionTemplate, 220) || undefined;
  const keywords = obj.keywords !== undefined ? parseKeywordsInput(obj.keywords) : fallback.keywords;

  return {
    autoAsk: obj.autoAsk === undefined ? fallback.autoAsk : Boolean(obj.autoAsk),
    askStrategy,
    triggerStages,
    ...(questionTemplate ? { questionTemplate } : {}),
    ...(keywords && keywords.length > 0 ? { keywords } : {}),
    overwriteExisting:
      obj.overwriteExisting === undefined
        ? fallback.overwriteExisting
        : Boolean(obj.overwriteExisting),
  };
}

export function validateLeadCollectionGlobalRules(
  raw: unknown,
  current: LeadCollectionGlobalRules = DEFAULT_LEAD_COLLECTION_GLOBAL_RULES,
): ValidationResult<LeadCollectionGlobalRules> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Regras globais de coleta inválidas.' };
  }
  const obj = raw as Record<string, unknown>;
  const maxQ =
    obj.maxQuestionsPerReply === undefined
      ? current.maxQuestionsPerReply
      : Number(obj.maxQuestionsPerReply) === 2
        ? 2
        : 1;
  const toneRaw = (obj.tone ?? current.tone) as LeadCollectionTone;
  if (typeof toneRaw !== 'string' || !VALID_TONES.has(toneRaw)) {
    return { ok: false, error: 'Tom de abordagem inválido.' };
  }

  return {
    ok: true,
    value: {
      enabled: obj.enabled === undefined ? current.enabled : Boolean(obj.enabled),
      silentExtractOnly:
        obj.silentExtractOnly === undefined
          ? current.silentExtractOnly
          : Boolean(obj.silentExtractOnly),
      maxQuestionsPerReply: maxQ,
      tone: toneRaw,
      respectTriggerStages:
        obj.respectTriggerStages === undefined
          ? current.respectTriggerStages
          : Boolean(obj.respectTriggerStages),
    },
  };
}

export function sanitizeTargetLeadIds(
  raw: unknown,
  allowedLeadIds?: readonly string[],
): string[] {
  if (!Array.isArray(raw)) return [];
  const allowedSet = allowedLeadIds ? new Set(allowedLeadIds) : null;
  const result: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = stripControlChars(item).trim().slice(0, 80);
    if (!clean || seen.has(clean)) continue;
    if (allowedSet && !allowedSet.has(clean)) continue;
    seen.add(clean);
    result.push(clean);
    if (result.length >= MAX_TARGET_LEAD_IDS) break;
  }
  return result;
}

export function isFieldAssignedToLead(
  field: Pick<CustomLeadField, 'targetLeadIds'>,
  leadId: string | undefined,
): boolean {
  const targets = field.targetLeadIds;
  if (!targets || targets.length === 0) return true;
  if (!leadId) return false;
  return targets.includes(leadId);
}

export function getCustomFieldsForLead(
  fields: readonly CustomLeadField[],
  leadId: string | undefined,
): CustomLeadField[] {
  return fields.filter((f) => isFieldAssignedToLead(f, leadId));
}

export function validateCustomLeadFieldInput(
  raw: Record<string, unknown>,
  existingFields: readonly CustomLeadField[],
  options: {
    editingId?: string;
    allowedAgentIds?: readonly string[];
    allowedLeadIds?: readonly string[];
  } = {},
): ValidationResult<{
  label: string;
  key: string;
  description?: string;
  type: CustomLeadFieldType;
  options?: string[];
  required: boolean;
  assignedAgentId: 'auto' | string;
  enabled: boolean;
  targetLeadIds?: string[];
  autoFillRule: CustomLeadFieldAutoFillRule;
}> {
  const label = sanitizeShortText(raw.label, 80);
  if (label.length < 2) {
    return { ok: false, error: 'Informe um nome de campo com pelo menos 2 caracteres.' };
  }

  const rawKey = typeof raw.key === 'string' && raw.key.trim() ? raw.key : label;
  const key = slugifyFieldKey(rawKey);
  if (key.length < 2) {
    return { ok: false, error: 'A chave identificadora do campo deve ter letras ou números válidos.' };
  }

  const duplicateKey = existingFields.find(
    (f) => f.key === key && f.id !== options.editingId,
  );
  if (duplicateKey) {
    return {
      ok: false,
      error: `Já existe um campo com a chave "${key}" (${duplicateKey.label}). Escolha outro nome.`,
    };
  }

  const type = raw.type as CustomLeadFieldType;
  if (typeof raw.type !== 'string' || !VALID_FIELD_TYPES.has(type)) {
    return { ok: false, error: 'Tipo de campo inválido.' };
  }

  let fieldOptions: string[] | undefined;
  if (type === 'select') {
    fieldOptions = parseOptionsInput(raw.options);
    if (fieldOptions.length < 2) {
      return {
        ok: false,
        error: 'Para campos de lista, informe pelo menos 2 opções separadas por vírgula ou linha.',
      };
    }
  }

  const assignedRaw = sanitizeShortText(raw.assignedAgentId, 80) || 'auto';
  const assignedAgentId =
    assignedRaw === 'auto'
      ? 'auto'
      : options.allowedAgentIds && options.allowedAgentIds.length > 0 && !options.allowedAgentIds.includes(assignedRaw)
        ? 'auto'
        : assignedRaw;

  const description = sanitizeShortText(raw.description, 240) || undefined;
  const required = Boolean(raw.required);
  const enabled = raw.enabled === undefined ? true : Boolean(raw.enabled);
  const autoFillRule = normalizeAutoFillRule(raw.autoFillRule, DEFAULT_AUTO_FILL_RULE);

  let targetLeadIds: string[] | undefined;
  if (raw.targetLeadIds !== undefined) {
    if (!Array.isArray(raw.targetLeadIds)) {
      return { ok: false, error: 'Lista de leads atribuídos inválida.' };
    }
    const sanitized = sanitizeTargetLeadIds(raw.targetLeadIds, options.allowedLeadIds);
    targetLeadIds = sanitized.length > 0 ? sanitized : undefined;
  }

  return {
    ok: true,
    value: {
      label,
      key,
      description,
      type,
      options: fieldOptions,
      required,
      assignedAgentId,
      enabled,
      ...(targetLeadIds ? { targetLeadIds } : {}),
      autoFillRule,
    },
  };
}

export function validateLeadCustomFieldsPatch(
  raw: unknown,
): ValidationResult<Record<string, string>> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Campos personalizados devem ser enviados como objeto.' };
  }
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length > MAX_CUSTOM_LEAD_FIELDS) {
    return {
      ok: false,
      error: `Limite máximo de ${MAX_CUSTOM_LEAD_FIELDS} campos personalizados por lead.`,
    };
  }
  const out: Record<string, string> = {};
  for (const [rawKey, rawVal] of entries) {
    const key = slugifyFieldKey(rawKey);
    if (!key) continue;
    if (rawVal === null || rawVal === undefined) {
      out[key] = '';
      continue;
    }
    if (typeof rawVal === 'string' || typeof rawVal === 'number' || typeof rawVal === 'boolean') {
      out[key] = stripControlChars(String(rawVal)).trim().slice(0, MAX_CUSTOM_FIELD_VALUE_LEN);
    } else {
      return { ok: false, error: `Valor inválido para o campo "${key}".` };
    }
  }
  return { ok: true, value: out };
}

export function isFieldMissing(lead: Pick<Lead, 'customFields'>, fieldKey: string): boolean {
  const value = lead.customFields?.[fieldKey];
  return typeof value !== 'string' || value.trim().length === 0;
}

export function isFieldEligibleForStage(
  field: CustomLeadField,
  stage: LeadStage | undefined,
  respectTriggerStages = true,
): boolean {
  if (!respectTriggerStages || !stage) return true;
  const triggerStages = field.autoFillRule?.triggerStages;
  if (!triggerStages || triggerStages.length === 0) return true;
  return triggerStages.includes(stage);
}

export function getMissingFieldsForLead(
  fields: readonly CustomLeadField[],
  lead: Pick<Lead, 'customFields'> & { id?: string; stage?: LeadStage },
  activeAgentId?: string,
  options: { onlyAutoAsk?: boolean; respectTriggerStages?: boolean } = {},
): CustomLeadField[] {
  return fields
    .filter((f) => {
      if (!f.enabled) return false;
      if (!isFieldAssignedToLead(f, lead.id)) return false;
      if (!isFieldMissing(lead, f.key)) return false;
      if (options.onlyAutoAsk && f.autoFillRule?.autoAsk === false) return false;
      if (!isFieldEligibleForStage(f, lead.stage, options.respectTriggerStages ?? true)) {
        return false;
      }
      if (f.assignedAgentId === 'auto') return true;
      if (!activeAgentId) return true;
      return f.assignedAgentId === activeAgentId;
    })
    .sort((a, b) => {
      if (a.required !== b.required) return a.required ? -1 : 1;
      return a.order - b.order;
    });
}

export function getLeadFieldCompletion(
  fields: readonly CustomLeadField[],
  lead: Pick<Lead, 'customFields'> & { id?: string },
): { filled: number; total: number; missingRequired: number } {
  const enabled = fields.filter((f) => f.enabled && isFieldAssignedToLead(f, lead.id));
  if (enabled.length === 0) return { filled: 0, total: 0, missingRequired: 0 };
  let filled = 0;
  let missingRequired = 0;
  for (const field of enabled) {
    if (isFieldMissing(lead, field.key)) {
      if (field.required) missingRequired += 1;
    } else {
      filled += 1;
    }
  }
  return { filled, total: enabled.length, missingRequired };
}

function sanitizePromptLine(raw: string): string {
  return stripControlChars(raw).replace(/[\r\n]+/g, ' ').replace(/\[\[|\]\]/g, '').trim();
}

export function buildMascotFieldPreviewMessage(
  field: Pick<CustomLeadField, 'label' | 'type' | 'options' | 'autoFillRule'>,
  agentName = 'Mascote',
  tone: LeadCollectionTone = 'consultivo',
): string {
  const template = field.autoFillRule?.questionTemplate?.trim();
  if (template) return template;

  const label = field.label.trim() || 'essa informação';
  const strategy = field.autoFillRule?.askStrategy ?? 'natural';
  const optsHint =
    field.type === 'select' && field.options?.length
      ? ` (${field.options.slice(0, 3).join(', ')})`
      : '';

  if (field.autoFillRule?.autoAsk === false) {
    return `${agentName} não pergunta "${label}" ativamente — preenche em silêncio assim que o cliente mencionar na conversa.`;
  }
  if (strategy === 'direct' || tone === 'objetivo') {
    return `Para agilizar seu atendimento, pode me informar ${label.toLowerCase()}${optsHint}?`;
  }
  if (strategy === 'on_interest') {
    return `Ótimo! Se quiser avançar com a proposta, qual seria ${label.toLowerCase()}${optsHint}?`;
  }
  if (tone === 'amigavel') {
    return `Só pra eu te ajudar melhor por aqui 😊 qual é ${label.toLowerCase()}${optsHint}?`;
  }
  return `Para preparar a recomendação mais adequada para você, você poderia compartilhar ${label.toLowerCase()}${optsHint}?`;
}

export function buildCustomLeadFieldsPromptBlock(
  fields: readonly CustomLeadField[],
  lead: Pick<Lead, 'customFields'> & { id?: string; stage?: LeadStage },
  activeAgentId?: string,
  globalRules: LeadCollectionGlobalRules = DEFAULT_LEAD_COLLECTION_GLOBAL_RULES,
): string {
  if (!globalRules.enabled) return '';
  const enabled = fields.filter((f) => f.enabled && isFieldAssignedToLead(f, lead.id));
  if (enabled.length === 0) return '';

  const collected = enabled
    .filter((f) => !isFieldMissing(lead, f.key))
    .map((f) => {
      const canOverwrite = f.autoFillRule?.overwriteExisting ? ' [pode atualizar se corrigido]' : '';
      return `- ${sanitizePromptLine(f.label)} (chave="${f.key}"): ${sanitizePromptLine(lead.customFields?.[f.key] ?? '')}${canOverwrite}`;
    });

  const missingToExtract = getMissingFieldsForLead(enabled, lead, activeAgentId, {
    onlyAutoAsk: false,
    respectTriggerStages: false,
  });
  const missingToAsk = globalRules.silentExtractOnly
    ? []
    : getMissingFieldsForLead(enabled, lead, activeAgentId, {
        onlyAutoAsk: true,
        respectTriggerStages: globalRules.respectTriggerStages,
      });

  const lines: string[] = ['[COLETA NATURAL DE DADOS DO CRM]'];
  if (collected.length > 0) {
    lines.push('Informações já coletadas deste lead (NÃO pergunte novamente):');
    lines.push(...collected);
  }

  if (missingToExtract.length > 0) {
    lines.push('Campos monitorados para preenchimento automático (extração silenciosa):');
    for (const f of missingToExtract.slice(0, 10)) {
      const reqTag = f.required ? 'OBRIGATÓRIO' : 'opcional';
      const optsTag =
        f.type === 'select' && f.options?.length
          ? ` | opções: ${f.options.map(sanitizePromptLine).join(', ')}`
          : '';
      const kwTag = f.autoFillRule?.keywords?.length
        ? ` | palavras-chave: ${f.autoFillRule.keywords.slice(0, 6).map(sanitizePromptLine).join(', ')}`
        : '';
      const descTag = f.description ? ` | dica: ${sanitizePromptLine(f.description)}` : '';
      lines.push(
        `- chave="${f.key}" (${sanitizePromptLine(f.label)} | ${f.type} | ${reqTag}${optsTag}${kwTag}${descTag})`,
      );
    }
  }

  if (globalRules.silentExtractOnly) {
    lines.push(
      'Modo silencioso ATIVO: NÃO faça perguntas extras para preencher campos. Apenas extraia o que o cliente mencionar espontaneamente.',
    );
  } else if (missingToAsk.length > 0) {
    const toneDesc =
      globalRules.tone === 'objetivo'
        ? 'objetivo e direto'
        : globalRules.tone === 'amigavel'
          ? 'amigável e leve'
          : 'consultivo e acolhedor';
    lines.push(
      `Campos prioritários para perguntar na etapa atual (${lead.stage ?? 'geral'}) — tom ${toneDesc}:`,
    );
    for (const f of missingToAsk.slice(0, 4)) {
      const strategy = f.autoFillRule?.askStrategy ?? 'natural';
      const tpl = f.autoFillRule?.questionTemplate
        ? ` | exemplo: "${sanitizePromptLine(f.autoFillRule.questionTemplate)}"`
        : '';
      lines.push(`- ${sanitizePromptLine(f.label)} (estratégia: ${strategy}${tpl})`);
    }
    lines.push(
      `Regras de condução: responda primeiro à dúvida do cliente e, se fizer sentido no contexto, inclua NO MÁXIMO ${globalRules.maxQuestionsPerReply} pergunta(s) leve(s) e natural(is) sobre o(s) campo(s) mais prioritário(s). Nunca pareça um formulário.`,
    );
  }

  lines.push(
    'Quando o cliente informar qualquer dado correspondente a uma chave acima (nesta mensagem ou no histórico), anexe no final da resposta uma marcação oculta no formato exato [[COLETA_CRM: chave=valor]] (uma por dado identificado). Essas marcações serão removidas antes de chegar ao cliente.',
  );

  return lines.join('\n');
}

const AI_TAG_REGEX = /\[\[COLETA_CRM:\s*([a-z0-9_]+)\s*=\s*([^\]]+?)\s*\]\]/gi;

export function extractCustomFieldUpdatesFromAiReply(
  replyText: string,
  fields: readonly CustomLeadField[],
): { cleanText: string; updates: Record<string, string> } {
  const allowedKeys = new Map<string, CustomLeadField>();
  for (const field of fields) {
    if (field.enabled) allowedKeys.set(field.key.toLowerCase(), field);
  }

  const updates: Record<string, string> = {};
  if (replyText) {
    for (const match of replyText.matchAll(AI_TAG_REGEX)) {
      const key = slugifyFieldKey(match[1] ?? '');
      const rawVal = stripControlChars(match[2] ?? '').trim().slice(0, MAX_CUSTOM_FIELD_VALUE_LEN);
      const spec = allowedKeys.get(key);
      if (!spec || !rawVal) continue;
      if (spec.type === 'boolean') {
        const lower = rawVal.toLowerCase();
        if (lower.startsWith('s') || lower === 'true' || lower === '1') updates[spec.key] = 'Sim';
        else if (lower.startsWith('n') || lower === 'false' || lower === '0') updates[spec.key] = 'Não';
        continue;
      }
      if (spec.type === 'select' && spec.options?.length) {
        const matchedOpt = spec.options.find(
          (opt) => opt.toLowerCase() === rawVal.toLowerCase(),
        );
        if (matchedOpt) updates[spec.key] = matchedOpt;
        continue;
      }
      updates[spec.key] = rawVal;
    }
  }

  const cleanText = replyText
    .replace(AI_TAG_REGEX, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { cleanText, updates };
}

const EMAIL_RE = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/;
const CPF_RE = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/;
const CNPJ_RE = /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/;
const DATE_RE = /\b([0-3]?\d\/[01]?\d\/(?:19|20)\d{2})\b/;
const PHONE_RE = /(?:\+?55\s?)?\(?\d{2}\)?\s?9?\d{4}[-\s]?\d{4}\b/;
const POSITIVE_BOOL_RE = /\b(sim|claro|com certeza|tenho|possuo|quero|pode ser)\b/i;
const NEGATIVE_BOOL_RE = /\b(nao|não|nunca|sem|ainda nao|ainda não)\b/i;

export function extractCustomFieldValuesHeuristic(
  clientText: string,
  fields: readonly CustomLeadField[],
  existingValues: Record<string, string> | undefined,
): Record<string, string> {
  const text = stripControlChars(clientText).trim();
  if (!text) return {};
  const lowerText = text.toLowerCase();
  const updates: Record<string, string> = {};

  for (const field of fields) {
    if (!field.enabled) continue;
    const current = existingValues?.[field.key];
    const allowOverwrite = Boolean(field.autoFillRule?.overwriteExisting);
    if (!allowOverwrite && typeof current === 'string' && current.trim().length > 0) continue;

    if (field.type === 'email') {
      const m = text.match(EMAIL_RE);
      if (m) updates[field.key] = m[0].toLowerCase();
      continue;
    }
    if (field.type === 'cpf_cnpj') {
      const mCnpj = text.match(CNPJ_RE);
      const mCpf = text.match(CPF_RE);
      if (mCnpj) updates[field.key] = mCnpj[0];
      else if (mCpf) updates[field.key] = mCpf[0];
      continue;
    }
    if (field.type === 'date') {
      const m = text.match(DATE_RE);
      if (m) updates[field.key] = m[1];
      continue;
    }
    if (field.type === 'phone') {
      const m = text.match(PHONE_RE);
      if (m) updates[field.key] = m[0].trim();
      continue;
    }
    if (field.type === 'select' && field.options?.length) {
      const matched = field.options.find((opt) => {
        const cleanOpt = opt.toLowerCase();
        return cleanOpt.length >= 2 && lowerText.includes(cleanOpt);
      });
      if (matched) updates[field.key] = matched;
      continue;
    }
    if (field.type === 'boolean' && field.autoFillRule?.keywords?.length) {
      const hasKeyword = field.autoFillRule.keywords.some((kw) =>
        lowerText.includes(kw.toLowerCase()),
      );
      if (hasKeyword) {
        if (NEGATIVE_BOOL_RE.test(text)) updates[field.key] = 'Não';
        else if (POSITIVE_BOOL_RE.test(text)) updates[field.key] = 'Sim';
      }
      continue;
    }
  }

  return updates;
}

export function applyCustomFieldUpdates(
  lead: Pick<Lead, 'customFields'>,
  updates: Record<string, string>,
  options: { onlyEmpty?: boolean; overwriteAllowedKeys?: ReadonlySet<string> } = {},
): string[] {
  const changedKeys: string[] = [];
  const entries = Object.entries(updates);
  if (entries.length === 0) return changedKeys;

  const next: Record<string, string> = { ...(lead.customFields ?? {}) };
  for (const [key, rawVal] of entries) {
    const clean = stripControlChars(rawVal).trim().slice(0, MAX_CUSTOM_FIELD_VALUE_LEN);
    if (!clean) {
      if (!options.onlyEmpty && key in next) {
        delete next[key];
        changedKeys.push(key);
      }
      continue;
    }
    const canOverwrite = Boolean(options.overwriteAllowedKeys?.has(key));
    if (options.onlyEmpty && !canOverwrite && next[key]?.trim()) continue;
    if (next[key] !== clean) {
      next[key] = clean;
      changedKeys.push(key);
    }
  }

  if (changedKeys.length > 0) {
    lead.customFields = next;
  }
  return changedKeys;
}

export function getOverwriteAllowedKeys(fields: readonly CustomLeadField[]): Set<string> {
  const set = new Set<string>();
  for (const f of fields) {
    if (f.enabled && f.autoFillRule?.overwriteExisting) {
      set.add(f.key);
    }
  }
  return set;
}

export function computeCustomFieldStats(
  fields: readonly CustomLeadField[],
  leads: ReadonlyArray<Pick<Lead, 'customFields'> & { id?: string }>,
): Map<string, CustomLeadFieldStatsItem> {
  const map = new Map<string, CustomLeadFieldStatsItem>();
  for (const field of fields) {
    const eligibleLeads = leads.filter((lead) => isFieldAssignedToLead(field, lead.id));
    const totalLeads = eligibleLeads.length;
    let filled = 0;
    for (const lead of eligibleLeads) {
      if (!isFieldMissing(lead, field.key)) filled += 1;
    }
    const missing = Math.max(0, totalLeads - filled);
    map.set(field.id, {
      fieldId: field.id,
      key: field.key,
      filledCount: filled,
      missingCount: missing,
      fillRatePercent: totalLeads > 0 ? Math.round((filled / totalLeads) * 100) : 0,
    });
  }
  return map;
}

export function exportCustomLeadFieldsToCsv(
  fields: readonly CustomLeadField[],
  agentNameById: Map<string, string>,
  statsById: Map<string, CustomLeadFieldStatsItem>,
): string {
  const headers = [
    'Ordem',
    'Nome_Campo',
    'Chave',
    'Tipo',
    'Obrigatorio',
    'Atribuicao',
    'Status',
    'Pergunta_Automatica',
    'Estrategia',
    'Etapas_Gatilho',
    'Sobrescrever',
    'Opcoes',
    'Preenchidos',
    'Taxa_Pct',
    'Dica_IA',
  ];
  const rows = fields.map((f) => {
    const stat = statsById.get(f.id);
    const assignedLabel =
      f.assignedAgentId === 'auto'
        ? 'Automatico'
        : agentNameById.get(f.assignedAgentId) ?? f.assignedAgentId;
    const rule = f.autoFillRule ?? DEFAULT_AUTO_FILL_RULE;
    return [
      f.order,
      f.label,
      f.key,
      f.type,
      f.required ? 'Sim' : 'Nao',
      assignedLabel,
      f.enabled ? 'Ativo' : 'Pausado',
      rule.autoAsk ? 'Sim' : 'Silencioso',
      rule.askStrategy,
      rule.triggerStages.join(' | ') || 'Todas',
      rule.overwriteExisting ? 'Sim' : 'Nao',
      f.options?.join(' | ') ?? '',
      stat?.filledCount ?? 0,
      stat?.fillRatePercent ?? 0,
      f.description ?? '',
    ];
  });
  const body = rows.map((row) => row.map(escapeIntegrationCsvCell).join(','));
  return `\uFEFF${[headers.join(','), ...body].join('\n')}`;
}
