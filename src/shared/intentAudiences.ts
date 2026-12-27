import type { LeadStage } from './consortium.js';
import type { NicheId } from './niches.js';
import {
  scoreLeadOpportunity,
  type LeadTemperature,
} from './salesIntelligence.js';
import type { SuperCrmLeadRecord } from './superCrm.js';

export type IntentSignalId =
  | 'pix_imediato'
  | 'fechamento_agora'
  | 'orcamento_proposta'
  | 'urgencia_hoje'
  | 'negociacao_condicao'
  | 'alto_ticket'
  | 'reposicao_atacado'
  | 'frete_entrega'
  | 'agendamento_consulta'
  | 'garantia_confianca'
  | 'estoque_disponivel'
  | 'saude_estetica'
  | 'imovel_solar'
  | 'automotivo_mobilidade'
  | 'juridico_contratos';

export interface IntentSignalSpec {
  id: IntentSignalId;
  label: string;
  shortLabel: string;
  category: 'compra' | 'operacional' | 'vertical';
  weight: number;
  defaultNicheId: NicheId;
  pattern: RegExp;
}

export const INTENT_SIGNAL_SPECS: readonly IntentSignalSpec[] = [
  {
    id: 'pix_imediato',
    label: 'Pagamento rápido / PIX',
    shortLabel: 'PIX / Pagamento',
    category: 'compra',
    weight: 22,
    defaultNicheId: 'ecommerce',
    pattern: /\b(pix|chave|boleto|pagar|pagamento|cartao|cartão|link de pagamento|copia e cola)\b/i,
  },
  {
    id: 'fechamento_agora',
    label: 'Alta intenção de fechamento',
    shortLabel: 'Pronto p/ fechar',
    category: 'compra',
    weight: 24,
    defaultNicheId: 'ecommerce',
    pattern: /\b(fechar|fechado|comprar|quero|vou levar|pode mandar|pode gerar|confirma|contratar|assinar)\b/i,
  },
  {
    id: 'orcamento_proposta',
    label: 'Pedido de orçamento / proposta',
    shortLabel: 'Orçamento',
    category: 'compra',
    weight: 16,
    defaultNicheId: 'energia_solar',
    pattern: /\b(preco|preço|valor|quanto custa|orcamento|orçamento|proposta|simulacao|simulação|cotacao|cotação)\b/i,
  },
  {
    id: 'urgencia_hoje',
    label: 'Sinal de urgência / prazo curto',
    shortLabel: 'Urgente',
    category: 'compra',
    weight: 18,
    defaultNicheId: 'delivery',
    pattern: /\b(hoje|agora|urgente|rapido|rápido|ainda hoje|imediato|pronta-entrega|pronta entrega|expresso)\b/i,
  },
  {
    id: 'negociacao_condicao',
    label: 'Negociando condição / parcelamento',
    shortLabel: 'Parcela / Condição',
    category: 'compra',
    weight: 14,
    defaultNicheId: 'consorcio',
    pattern: /\b(desconto|parcela|parcelamento|entrada|condicao|condição|juros|financiamento|mensalidade|taxa)\b/i,
  },
  {
    id: 'alto_ticket',
    label: 'Perfil de alto ticket',
    shortLabel: 'Alto ticket',
    category: 'compra',
    weight: 20,
    defaultNicheId: 'imobiliaria',
    pattern: /\b(alto padrao|alto padrão|premium|vip|investimento|projeto completo|executivo|empresarial|corporativo)\b/i,
  },
  {
    id: 'reposicao_atacado',
    label: 'Reposição / Atacado / B2B',
    shortLabel: 'B2B / Atacado',
    category: 'operacional',
    weight: 22,
    defaultNicheId: 'ecommerce',
    pattern: /\b(atacado|reposicao|reposição|lote|revenda|cnpj|fornecedor|distribui|pecas|peças|volume|b2b)\b/i,
  },
  {
    id: 'frete_entrega',
    label: 'Frete / Transportadora / Entrega',
    shortLabel: 'Logística / Frete',
    category: 'operacional',
    weight: 14,
    defaultNicheId: 'delivery',
    pattern: /\b(frete|entrega|envio|transportadora|motoboy|prazo|rastreio|cep|retirada|chega)\b/i,
  },
  {
    id: 'agendamento_consulta',
    label: 'Agendamento / Avaliação / Visita',
    shortLabel: 'Agendamento',
    category: 'operacional',
    weight: 18,
    defaultNicheId: 'clinica',
    pattern: /\b(agendar|agendamento|agenda|horario|horário|consulta|avaliacao|avaliação|visita|test drive|reuniao|reunião|marcar)\b/i,
  },
  {
    id: 'garantia_confianca',
    label: 'Garantia / Nota fiscal / Confiança',
    shortLabel: 'Garantia / Confiança',
    category: 'operacional',
    weight: 12,
    defaultNicheId: 'advocacia',
    pattern: /\b(garantia|seguro|confiavel|confiável|nota fiscal|contrato|laudo|certificado|protocolo|comprovante)\b/i,
  },
  {
    id: 'estoque_disponivel',
    label: 'Consulta de estoque / disponibilidade',
    shortLabel: 'Estoque',
    category: 'operacional',
    weight: 12,
    defaultNicheId: 'ecommerce',
    pattern: /\b(estoque|disponivel|disponível|modelo|grade|tamanho|cor|vaga|disponibilidade)\b/i,
  },
  {
    id: 'saude_estetica',
    label: 'Saúde, Odontologia & Estética',
    shortLabel: 'Saúde / Estética',
    category: 'vertical',
    weight: 20,
    defaultNicheId: 'clinica',
    pattern: /\b(odonto|dente|implante|clareamento|ortodontia|clinica|clínica|estetica|estética|botox|harmonizacao|harmonização|procedimento|paciente|dermato|fisio)\b/i,
  },
  {
    id: 'imovel_solar',
    label: 'Imóveis, Obras & Energia Solar',
    shortLabel: 'Imóvel / Solar',
    category: 'vertical',
    weight: 20,
    defaultNicheId: 'imobiliaria',
    pattern: /\b(imovel|imóvel|apartamento|casa|terreno|aluguel|condominio|condomínio|solar|placa|energia|usina|kwp|fatura de luz|conta de luz|inversor|engenharia|obra)\b/i,
  },
  {
    id: 'automotivo_mobilidade',
    label: 'Automotivo & Frotas',
    shortLabel: 'Automotivo',
    category: 'vertical',
    weight: 20,
    defaultNicheId: 'automotivo',
    pattern: /\b(carro|veiculo|veículo|moto|suv|sedan|pickup|seminovo|troca|fipe|blindado|frota|km|ano modelo)\b/i,
  },
  {
    id: 'juridico_contratos',
    label: 'Jurídico, Compliance & Contratos',
    shortLabel: 'Jurídico',
    category: 'vertical',
    weight: 20,
    defaultNicheId: 'advocacia',
    pattern: /\b(advogado|juridico|jurídico|processo|acao|ação|trabalhista|previdenciario|previdenciário|inss|aposentadoria|liminar|contrato|indenizacao|indenização)\b/i,
  },
];

export const INTENT_SIGNAL_MAP: Record<IntentSignalId, IntentSignalSpec> =
  INTENT_SIGNAL_SPECS.reduce(
    (acc, spec) => {
      acc[spec.id] = spec;
      return acc;
    },
    {} as Record<IntentSignalId, IntentSignalSpec>,
  );

export interface DetectedIntent {
  id: IntentSignalId;
  label: string;
  shortLabel: string;
  category: IntentSignalSpec['category'];
  weight: number;
  source: 'mensagem' | 'nota' | 'categoria_tag' | 'valor';
}

export interface LeadIntentProfile {
  compositeKey: string;
  tenantId: string;
  tenantName: string;
  nicheId: string;
  nicheName: string;
  leadId: string;
  leadName: string;
  phone: string;
  category: string;
  stage: LeadStage;
  dealValueBRL: number;
  intelligenceScore: number;
  temperature: LeadTemperature;
  waitingReply: boolean;
  aiPaused: boolean;
  tags: string[];
  detectedIntents: DetectedIntent[];
  dominantIntentId: IntentSignalId | null;
  dominantIntentLabel: string;
  suggestedNewNicheName: string;
  suggestedBaseNicheId: NicheId;
  lastSignalText: string;
}

export interface AudienceMemberSnapshot {
  compositeKey: string;
  tenantId: string;
  tenantName: string;
  nicheName: string;
  leadId: string;
  leadName: string;
  phone: string;
  stage: LeadStage;
  score: number;
  temperature: LeadTemperature;
  dealValueBRL: number;
  matchedIntents: IntentSignalId[];
}

export interface IntentAudienceFilters {
  intentIds: IntentSignalId[];
  temperatures: LeadTemperature[];
  minScore: number;
  minValueBRL: number | null;
  maxValueBRL: number | null;
  sourceNicheIds: string[];
  sourceTenantIds: string[];
  customKeywords: string[];
  matchMode: 'any' | 'all';
}

export interface IntentAudienceMetrics {
  leadCount: number;
  distinctTenantsCount: number;
  hotCount: number;
  warmCount: number;
  coldCount: number;
  totalValueBRL: number;
  avgScore: number;
  waitingCount: number;
}

export interface SuggestedIntentAudience {
  key: string;
  name: string;
  description: string;
  targetNicheName: string;
  targetNicheSlug: string;
  baseNicheId: NicheId;
  recommendedOffer: string;
  recommendedPrompt: string;
  filters: IntentAudienceFilters;
  metrics: IntentAudienceMetrics;
  members: AudienceMemberSnapshot[];
}

export interface IntentAudienceRecord {
  id: string;
  name: string;
  description: string;
  targetNicheName: string;
  targetNicheSlug: string;
  baseNicheId: NicheId;
  recommendedOffer: string;
  recommendedPrompt: string;
  sourceSuggestionKey?: string;
  filters: IntentAudienceFilters;
  metrics: IntentAudienceMetrics;
  members: AudienceMemberSnapshot[];
  createdAt: string;
  updatedAt: string;
}

export interface IntentAudienceDiscoveryResponse {
  profiles: LeadIntentProfile[];
  suggestions: SuggestedIntentAudience[];
  savedAudiences: IntentAudienceRecord[];
  intentsCatalog: Array<{
    id: IntentSignalId;
    label: string;
    shortLabel: string;
    category: IntentSignalSpec['category'];
    count: number;
  }>;
  summary: {
    totalProfiles: number;
    profilesWithIntents: number;
    hotProfilesCount: number;
    uniqueIntentsDetected: number;
    suggestedCount: number;
    savedCount: number;
  };
  generatedAt: string;
}

interface AudienceClusterTemplate {
  key: string;
  name: string;
  description: string;
  targetNicheName: string;
  baseNicheId: NicheId;
  matchIntents: IntentSignalId[];
  minScore?: number;
  minValueBRL?: number;
  temperatures?: LeadTemperature[];
  recommendedOffer: string;
  recommendedPrompt: string;
}

const AUDIENCE_CLUSTER_TEMPLATES: readonly AudienceClusterTemplate[] = [
  {
    key: 'b2b-atacado-recorrente',
    name: 'Compradores B2B & Reposição em Lote',
    description: 'Leads com sinais de compra por volume, lote, revenda ou reposição recorrente.',
    targetNicheName: 'Distribuidora B2B & Atacado',
    baseNicheId: 'ecommerce',
    matchIntents: ['reposicao_atacado'],
    recommendedOffer: 'Tabela progressiva por lote + envio prioritário via transportadora e PIX CNPJ.',
    recommendedPrompt:
      'Você é o consultor B2B de uma distribuidora atacadista no WhatsApp. Qualifique CNPJ, volume mensal e prazo de reposição, apresente tabela progressiva por lote e feche pedidos com pagamento rápido via PIX ou boleto faturado.',
  },
  {
    key: 'fechamento-pix-expresso',
    name: 'Alta Conversão — Fechamento PIX Expresso',
    description: 'Perfis quentes que demonstram urgência e pedem pagamento imediato.',
    targetNicheName: 'Vendas Expressas & Flash Commerce',
    baseNicheId: 'ecommerce',
    matchIntents: ['pix_imediato', 'fechamento_agora'],
    minScore: 45,
    recommendedOffer: 'Desconto relâmpago ou envio expresso ainda hoje para confirmação no PIX.',
    recommendedPrompt:
      'Você é especialista em fechamento rápido no WhatsApp. Confirme disponibilidade imediata, elimine dúvidas de frete em uma mensagem curta e envie a condição exclusiva para fechamento via PIX ainda hoje.',
  },
  {
    key: 'premium-alto-ticket',
    name: 'Compradores Premium & Alto Ticket',
    description: 'Oportunidades de alto valor (>= R$ 10.000) ou sinalização executiva/investimento.',
    targetNicheName: 'Consultoria High-Ticket & VIP',
    baseNicheId: 'imobiliaria',
    matchIntents: ['alto_ticket'],
    minValueBRL: 10000,
    recommendedOffer: 'Atendimento consultivo VIP com proposta sob medida e simulação financeira.',
    recommendedPrompt:
      'Você é um consultor sênior de vendas high-ticket no WhatsApp. Conduza diagnóstico consultivo de necessidade, orçamento e prazo, apresente diferenciais de confiança e agende uma call executiva para proposta personalizada.',
  },
  {
    key: 'saude-estetica-agenda',
    name: 'Saúde, Odontologia & Estética Avançada',
    description: 'Leads interessados em procedimentos, avaliações, tratamentos e agendamento clínico.',
    targetNicheName: 'Clínica de Estética & Harmonização',
    baseNicheId: 'clinica',
    matchIntents: ['saude_estetica'],
    recommendedOffer: 'Avaliação personalizada com agenda prioritária nesta semana e parcelamento facilitado.',
    recommendedPrompt:
      'Você é a coordenadora de pacientes de uma clínica moderna no WhatsApp. Acolha com empatia, identifique o procedimento desejado, tire dúvidas gerais com segurança e agende a avaliação presencial oferecendo dois horários disponíveis.',
  },
  {
    key: 'imovel-energia-projetos',
    name: 'Projetos Imobiliários & Energia Solar',
    description: 'Perfis que buscam imóveis, obras, engenharia ou redução da conta de luz com solar.',
    targetNicheName: 'Engenharia Solar & Imóveis Inteligentes',
    baseNicheId: 'energia_solar',
    matchIntents: ['imovel_solar'],
    recommendedOffer: 'Estudo técnico de retorno/economia ou visita guiada com simulação personalizada.',
    recommendedPrompt:
      'Você é engenheiro comercial consultivo no WhatsApp. Colete valor médio da conta de luz ou perfil do imóvel, explique o retorno sobre investimento de forma clara e avance para proposta técnica ou visita.',
  },
  {
    key: 'automotivo-troca-financiamento',
    name: 'Mobilidade, Seminovos & Troca Inteligente',
    description: 'Leads com interesse em veículos, avaliação de troca, FIPE ou test drive.',
    targetNicheName: 'Concessionária Digital & Seminovos',
    baseNicheId: 'automotivo',
    matchIntents: ['automotivo_mobilidade'],
    recommendedOffer: 'Avaliação rápida do usado na troca + simulação sem compromisso e test drive.',
    recommendedPrompt:
      'Você é especialista automotivo no WhatsApp. Identifique modelo desejado, se há veículo na troca e forma de pagamento, apresente condições estimadas e convide para test drive com horário reservado.',
  },
  {
    key: 'juridico-compliance',
    name: 'Demandas Jurídicas, Contratos & Benefícios',
    description: 'Perfis com sinais de ações, processos, contratos, análise documental ou compliance.',
    targetNicheName: 'Assessoria Jurídica & Contratos B2B',
    baseNicheId: 'advocacia',
    matchIntents: ['juridico_contratos'],
    recommendedOffer: 'Triagem confidencial inicial com encaminhamento ágil para especialista da área.',
    recommendedPrompt:
      'Você realiza triagem jurídica acolhedora e ética no WhatsApp. Organize o relato do cliente, identifique urgência e documentos disponíveis, sem prometer resultado, e agende conversa com o advogado especialista.',
  },
  {
    key: 'logistica-pronta-entrega',
    name: 'Pronta-Entrega & Logística Ágil',
    description: 'Leads sensíveis a frete, estoque disponível, prazo de envio e urgência diária.',
    targetNicheName: 'Operação Pronta-Entrega & Delivery',
    baseNicheId: 'delivery',
    matchIntents: ['frete_entrega', 'estoque_disponivel', 'urgencia_hoje'],
    recommendedOffer: 'Cálculo instantâneo de frete/prazo e reserva de estoque garantida por 2 horas.',
    recommendedPrompt:
      'Você é atendente focado em entrega expressa no WhatsApp. Confirme o CEP/endereço, informe disponibilidade em estoque e prazo exato de entrega logo na primeira resposta e conduza para o pedido imediato.',
  },
  {
    key: 'agendamento-consultivo',
    name: 'Leads de Agenda & Atendimento Consultivo',
    description: 'Clientes que preferem marcar avaliação, visita técnica ou reunião guiada.',
    targetNicheName: 'Serviços Consultivos com Agenda',
    baseNicheId: 'clinica',
    matchIntents: ['agendamento_consulta'],
    recommendedOffer: 'Agenda rápida no WhatsApp com confirmação automática e lembrete antes do horário.',
    recommendedPrompt:
      'Você é especialista em agendamentos no WhatsApp. Qualifique o objetivo do atendimento em 2 perguntas simples e confirme dia e turno preferidos imediatamente.',
  },
  {
    key: 'condicao-parcelamento-consorcio',
    name: 'Sensíveis a Parcela & Planejamento Financeiro',
    description: 'Leads comparando entrada, parcelas, desconto e orçamento antes de decidir.',
    targetNicheName: 'Consórcios & Crédito Planejado',
    baseNicheId: 'consorcio',
    matchIntents: ['negociacao_condicao', 'orcamento_proposta'],
    recommendedOffer: 'Comparativo de parcelas leves sem juros vs. financiamento tradicional.',
    recommendedPrompt:
      'Você é consultor de planejamento financeiro e parcelamento no WhatsApp. Entenda a meta de valor e a parcela ideal que cabe no bolso, mostre cenários comparativos claros e avance para simulação personalizada.',
  },
];

export function slugifyNicheName(raw: string): string {
  const cleaned = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return cleaned || 'novo-nicho';
}

export function isValidIntentSignalId(value: unknown): value is IntentSignalId {
  return typeof value === 'string' && value in INTENT_SIGNAL_MAP;
}

export function isValidLeadTemperature(value: unknown): value is LeadTemperature {
  return value === 'quente' || value === 'morno' || value === 'frio';
}

const DEFAULT_BASE_NICHE_BY_INTENT: Record<IntentSignalId, { name: string; baseNicheId: NicheId }> = {
  pix_imediato: { name: 'Vendas Expressas & Flash Commerce', baseNicheId: 'ecommerce' },
  fechamento_agora: { name: 'Vendas Expressas & Flash Commerce', baseNicheId: 'ecommerce' },
  orcamento_proposta: { name: 'Consultoria de Orçamentos & Projetos', baseNicheId: 'energia_solar' },
  urgencia_hoje: { name: 'Operação Pronta-Entrega & Delivery', baseNicheId: 'delivery' },
  negociacao_condicao: { name: 'Consórcios & Crédito Planejado', baseNicheId: 'consorcio' },
  alto_ticket: { name: 'Consultoria High-Ticket & VIP', baseNicheId: 'imobiliaria' },
  reposicao_atacado: { name: 'Distribuidora B2B & Atacado', baseNicheId: 'ecommerce' },
  frete_entrega: { name: 'Operação Pronta-Entrega & Delivery', baseNicheId: 'delivery' },
  agendamento_consulta: { name: 'Serviços Consultivos com Agenda', baseNicheId: 'clinica' },
  garantia_confianca: { name: 'Assessoria Técnica & Garantia', baseNicheId: 'advocacia' },
  estoque_disponivel: { name: 'E-commerce Pronta-Entrega', baseNicheId: 'ecommerce' },
  saude_estetica: { name: 'Clínica de Estética & Harmonização', baseNicheId: 'clinica' },
  imovel_solar: { name: 'Engenharia Solar & Imóveis Inteligentes', baseNicheId: 'energia_solar' },
  automotivo_mobilidade: { name: 'Concessionária Digital & Seminovos', baseNicheId: 'automotivo' },
  juridico_contratos: { name: 'Assessoria Jurídica & Contratos B2B', baseNicheId: 'advocacia' },
};

const VALID_NICHE_IDS: ReadonlySet<string> = new Set<NicheId>([
  'ecommerce',
  'clinica',
  'imobiliaria',
  'automotivo',
  'advocacia',
  'estetica',
  'energia_solar',
  'delivery',
  'educacao',
  'consorcio',
]);

function normalizeBaseNicheId(value: string): NicheId {
  return VALID_NICHE_IDS.has(value) ? (value as NicheId) : 'ecommerce';
}

export function analyzeLeadIntentProfile(
  record: SuperCrmLeadRecord,
  nowMs: number = Date.now(),
): LeadIntentProfile {
  const { lead } = record;
  const scored = scoreLeadOpportunity(lead, nowMs);
  const clientText = (lead.messages ?? [])
    .filter((m) => !m.isInternalNote && m.sender === 'cliente')
    .map((m) => `${m.text ?? ''} ${m.transcript ?? ''}`.trim())
    .filter(Boolean)
    .join(' ');
  const notesText = (lead.notes ?? '').trim();
  const catAndTagsText = [lead.category ?? '', ...(lead.tags ?? [])].join(' ').trim();
  const dealValueBRL = Math.max(0, Number(lead.creditAmount) || 0);

  const detected: DetectedIntent[] = [];
  for (const spec of INTENT_SIGNAL_SPECS) {
    if (spec.id === 'alto_ticket' && dealValueBRL >= 10000) {
      detected.push({
        id: spec.id,
        label: spec.label,
        shortLabel: spec.shortLabel,
        category: spec.category,
        weight: spec.weight + 6,
        source: 'valor',
      });
      continue;
    }
    if (clientText && spec.pattern.test(clientText)) {
      detected.push({
        id: spec.id,
        label: spec.label,
        shortLabel: spec.shortLabel,
        category: spec.category,
        weight: spec.weight + 4,
        source: 'mensagem',
      });
    } else if (notesText && spec.pattern.test(notesText)) {
      detected.push({
        id: spec.id,
        label: spec.label,
        shortLabel: spec.shortLabel,
        category: spec.category,
        weight: spec.weight,
        source: 'nota',
      });
    } else if (catAndTagsText && spec.pattern.test(catAndTagsText)) {
      detected.push({
        id: spec.id,
        label: spec.label,
        shortLabel: spec.shortLabel,
        category: spec.category,
        weight: Math.max(8, spec.weight - 2),
        source: 'categoria_tag',
      });
    }
  }

  // Fallback vertical hint based on existing niche when no vertical text matched
  detected.sort((a, b) => {
    const verticalBoostA = a.category === 'vertical' ? 4 : a.category === 'operacional' ? 2 : 0;
    const verticalBoostB = b.category === 'vertical' ? 4 : b.category === 'operacional' ? 2 : 0;
    return b.weight + verticalBoostB - (a.weight + verticalBoostA);
  });

  const dominant = detected[0] ?? null;
  const fallbackSuggestion = {
    name: `${record.nicheName} — Reativação`,
    baseNicheId: normalizeBaseNicheId(record.nicheId),
  };
  const suggestion = dominant ? DEFAULT_BASE_NICHE_BY_INTENT[dominant.id] : fallbackSuggestion;

  const lastSignalText =
    scored.lastClientSignal ||
    dominant?.shortLabel ||
    record.lastMessagePreview ||
    'Perfil sem sinal explícito ainda';

  return {
    compositeKey: record.compositeKey,
    tenantId: record.tenantId,
    tenantName: record.tenantName,
    nicheId: record.nicheId,
    nicheName: record.nicheName,
    leadId: lead.id,
    leadName: lead.name,
    phone: lead.phone,
    category: lead.category,
    stage: lead.stage,
    dealValueBRL,
    intelligenceScore: scored.score,
    temperature: scored.temperature,
    waitingReply: record.isWaitingReply,
    aiPaused: Boolean(lead.aiPaused),
    tags: [...(lead.tags ?? [])],
    detectedIntents: detected,
    dominantIntentId: dominant?.id ?? null,
    dominantIntentLabel: dominant?.shortLabel ?? 'Sem intenção clara',
    suggestedNewNicheName: suggestion.name,
    suggestedBaseNicheId: suggestion.baseNicheId,
    lastSignalText,
  };
}

function buildMetricsFromMembers(
  members: readonly AudienceMemberSnapshot[],
  waitingKeys: ReadonlySet<string>,
): IntentAudienceMetrics {
  const tenantSet = new Set<string>();
  let hotCount = 0;
  let warmCount = 0;
  let coldCount = 0;
  let totalValueBRL = 0;
  let scoreSum = 0;
  let waitingCount = 0;

  for (const m of members) {
    tenantSet.add(m.tenantId);
    if (m.temperature === 'quente') hotCount += 1;
    else if (m.temperature === 'morno') warmCount += 1;
    else coldCount += 1;
    totalValueBRL += m.dealValueBRL;
    scoreSum += m.score;
    if (waitingKeys.has(m.compositeKey)) waitingCount += 1;
  }

  return {
    leadCount: members.length,
    distinctTenantsCount: tenantSet.size,
    hotCount,
    warmCount,
    coldCount,
    totalValueBRL: Math.round(totalValueBRL),
    avgScore: members.length > 0 ? Math.round(scoreSum / members.length) : 0,
    waitingCount,
  };
}

export function evaluateIntentAudience(
  records: readonly SuperCrmLeadRecord[],
  profiles: readonly LeadIntentProfile[],
  filters: IntentAudienceFilters,
): { members: AudienceMemberSnapshot[]; metrics: IntentAudienceMetrics } {
  const recordByKey = new Map(records.map((r) => [r.compositeKey, r]));
  const waitingKeys = new Set(
    records.filter((r) => r.isWaitingReply).map((r) => r.compositeKey),
  );
  const allowedIntents = new Set(filters.intentIds);
  const allowedTemps = new Set(filters.temperatures);
  const allowedNiches = new Set(filters.sourceNicheIds);
  const allowedTenants = new Set(filters.sourceTenantIds);
  const cleanKeywords = filters.customKeywords
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);
  const minScore = Number.isFinite(filters.minScore) ? Math.max(0, Math.min(100, filters.minScore)) : 0;

  const matched: AudienceMemberSnapshot[] = [];

  for (const profile of profiles) {
    if (allowedNiches.size > 0 && !allowedNiches.has(profile.nicheId)) continue;
    if (allowedTenants.size > 0 && !allowedTenants.has(profile.tenantId)) continue;
    if (allowedTemps.size > 0 && !allowedTemps.has(profile.temperature)) continue;
    if (profile.intelligenceScore < minScore) continue;
    if (filters.minValueBRL !== null && profile.dealValueBRL < filters.minValueBRL) continue;
    if (filters.maxValueBRL !== null && profile.dealValueBRL > filters.maxValueBRL) continue;

    const profileIntentIds = profile.detectedIntents.map((d) => d.id);
    const matchedIntents =
      allowedIntents.size > 0
        ? profileIntentIds.filter((id) => allowedIntents.has(id))
        : profileIntentIds;

    if (allowedIntents.size > 0) {
      if (filters.matchMode === 'all') {
        const hasAll = filters.intentIds.every((id) => profileIntentIds.includes(id));
        if (!hasAll) continue;
      } else if (matchedIntents.length === 0) {
        continue;
      }
    }

    if (cleanKeywords.length > 0) {
      const rec = recordByKey.get(profile.compositeKey);
      const haystack = [
        profile.leadName,
        profile.category,
        profile.nicheName,
        profile.tenantName,
        ...profile.tags,
        rec?.lead.notes ?? '',
        rec?.lastMessagePreview ?? '',
        ...(rec?.lead.messages ?? []).map((m) => `${m.text ?? ''} ${m.transcript ?? ''}`),
      ]
        .join(' ')
        .toLowerCase();
      const hit = cleanKeywords.some((kw) => haystack.includes(kw));
      if (!hit) continue;
    }

    matched.push({
      compositeKey: profile.compositeKey,
      tenantId: profile.tenantId,
      tenantName: profile.tenantName,
      nicheName: profile.nicheName,
      leadId: profile.leadId,
      leadName: profile.leadName,
      phone: profile.phone,
      stage: profile.stage,
      score: profile.intelligenceScore,
      temperature: profile.temperature,
      dealValueBRL: profile.dealValueBRL,
      matchedIntents,
    });
  }

  matched.sort((a, b) => b.score - a.score || b.dealValueBRL - a.dealValueBRL);

  return {
    members: matched,
    metrics: buildMetricsFromMembers(matched, waitingKeys),
  };
}

export function discoverIntentAudiences(
  records: readonly SuperCrmLeadRecord[],
  savedAudiences: readonly IntentAudienceRecord[] = [],
  nowMs: number = Date.now(),
): IntentAudienceDiscoveryResponse {
  const profiles = records
    .map((record) => analyzeLeadIntentProfile(record, nowMs))
    .sort((a, b) => b.intelligenceScore - a.intelligenceScore || b.dealValueBRL - a.dealValueBRL);

  const intentCountMap = new Map<IntentSignalId, number>();
  for (const spec of INTENT_SIGNAL_SPECS) intentCountMap.set(spec.id, 0);
  for (const profile of profiles) {
    for (const det of profile.detectedIntents) {
      intentCountMap.set(det.id, (intentCountMap.get(det.id) ?? 0) + 1);
    }
  }

  const intentsCatalog = INTENT_SIGNAL_SPECS.map((spec) => ({
    id: spec.id,
    label: spec.label,
    shortLabel: spec.shortLabel,
    category: spec.category,
    count: intentCountMap.get(spec.id) ?? 0,
  })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'pt-BR'));

  const suggestions: SuggestedIntentAudience[] = [];
  for (const tpl of AUDIENCE_CLUSTER_TEMPLATES) {
    const filters: IntentAudienceFilters = {
      intentIds: [...tpl.matchIntents],
      temperatures: tpl.temperatures ? [...tpl.temperatures] : [],
      minScore: tpl.minScore ?? 0,
      minValueBRL: tpl.minValueBRL ?? null,
      maxValueBRL: null,
      sourceNicheIds: [],
      sourceTenantIds: [],
      customKeywords: [],
      matchMode: 'any',
    };
    const evaluated = evaluateIntentAudience(records, profiles, filters);
    if (evaluated.metrics.leadCount === 0) continue;

    suggestions.push({
      key: tpl.key,
      name: tpl.name,
      description: tpl.description,
      targetNicheName: tpl.targetNicheName,
      targetNicheSlug: slugifyNicheName(tpl.targetNicheName),
      baseNicheId: tpl.baseNicheId,
      recommendedOffer: tpl.recommendedOffer,
      recommendedPrompt: tpl.recommendedPrompt,
      filters,
      metrics: evaluated.metrics,
      members: evaluated.members,
    });
  }

  suggestions.sort(
    (a, b) =>
      b.metrics.hotCount - a.metrics.hotCount ||
      b.metrics.totalValueBRL - a.metrics.totalValueBRL ||
      b.metrics.leadCount - a.metrics.leadCount,
  );

  // Refresh live metrics preview on saved audiences without mutating originals
  const refreshedSaved: IntentAudienceRecord[] = savedAudiences.map((aud) => {
    const evaluated = evaluateIntentAudience(records, profiles, aud.filters);
    return {
      ...aud,
      members: evaluated.members.length > 0 ? evaluated.members : aud.members,
      metrics: evaluated.members.length > 0 ? evaluated.metrics : aud.metrics,
    };
  });

  return {
    profiles,
    suggestions,
    savedAudiences: refreshedSaved,
    intentsCatalog,
    summary: {
      totalProfiles: profiles.length,
      profilesWithIntents: profiles.filter((p) => p.detectedIntents.length > 0).length,
      hotProfilesCount: profiles.filter((p) => p.temperature === 'quente').length,
      uniqueIntentsDetected: intentsCatalog.filter((c) => c.count > 0).length,
      suggestedCount: suggestions.length,
      savedCount: refreshedSaved.length,
    },
    generatedAt: new Date(nowMs).toISOString(),
  };
}

function escapeCsvCell(raw: string | number | boolean | null | undefined): string {
  const str = String(raw ?? '').replace(/\r?\n/g, ' ');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",;]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildIntentAudienceCsv(audience: {
  name: string;
  targetNicheName: string;
  members: readonly AudienceMemberSnapshot[];
}): string {
  const header = [
    'Público',
    'Novo Nicho Alvo',
    'Tenant de Origem',
    'Nicho de Origem',
    'Lead',
    'Telefone',
    'Etapa',
    'Temperatura',
    'Score Inteligência',
    'Valor (R$)',
    'Intenções Detectadas',
  ].join(';');

  const rows = audience.members.map((m) =>
    [
      escapeCsvCell(audience.name),
      escapeCsvCell(audience.targetNicheName),
      escapeCsvCell(m.tenantName),
      escapeCsvCell(m.nicheName),
      escapeCsvCell(m.leadName),
      escapeCsvCell(m.phone),
      escapeCsvCell(m.stage),
      escapeCsvCell(m.temperature),
      escapeCsvCell(m.score),
      escapeCsvCell(m.dealValueBRL),
      escapeCsvCell(
        m.matchedIntents.map((id) => INTENT_SIGNAL_MAP[id]?.shortLabel ?? id).join(', '),
      ),
    ].join(';'),
  );

  return `\uFEFF${[header, ...rows].join('\n')}`;
}
