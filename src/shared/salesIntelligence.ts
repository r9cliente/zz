import type { Invoice, Lead, LeadStage } from './consortium';
import type { CatalogProduct } from './catalog';
import {
  DEFAULT_RECURRING_CUSTOMER_CONFIG,
  detectInactiveRecurringCustomers,
  type RecurringCustomerConfig,
} from './recurringCustomers';

export type LeadTemperature = 'quente' | 'morno' | 'frio';

export type ObjectionTopicId =
  | 'preco_desconto'
  | 'pagamento_pix'
  | 'prazo_entrega'
  | 'garantia_confianca'
  | 'estoque_disponibilidade';

export interface ScoredLeadOpportunity {
  leadId: string;
  name: string;
  phone: string;
  stage: LeadStage;
  score: number;
  temperature: LeadTemperature;
  dealValueBRL: number;
  weightedValueBRL: number;
  reasons: string[];
  waitingReply: boolean;
  lastClientSignal?: string;
}

export interface ObjectionTopicInsight {
  id: ObjectionTopicId;
  label: string;
  hint: string;
  count: number;
  leadIds: string[];
}

export interface SalesIntelligenceSummary {
  realizedPaidBRL: number;
  pendingInvoicesBRL: number;
  pendingInvoicesCount: number;
  pipelineOpenBRL: number;
  weightedForecastBRL: number;
  projectedTotalBRL: number;
  hotLeadsCount: number;
  warmLeadsCount: number;
  waitingHotLeadsCount: number;
  inactiveRecurringCount: number;
  topOpportunities: ScoredLeadOpportunity[];
  waitingHotLeads: ScoredLeadOpportunity[];
  objectionInsights: ObjectionTopicInsight[];
  avgTicketBRL: number;
}

export const SALES_GOAL_STORAGE_PREFIX = 'vendazap-sales-goal:';

export const STAGE_WIN_PROBABILITY: Record<LeadStage, number> = {
  novo: 0.1,
  qualificado: 0.25,
  simulacao: 0.45,
  proposta: 0.7,
  fechado: 1,
};

const BUYER_INTENT_PATTERNS: ReadonlyArray<{ re: RegExp; weight: number; label: string }> = [
  { re: /\b(pix|chave|boleto|pagar|pagamento|cartao|cartão|link)\b/i, weight: 22, label: 'Pediu pagamento / PIX' },
  { re: /\b(fechar|comprar|quero|vou levar|pode mandar|confirma|fechado)\b/i, weight: 22, label: 'Alta intenção de fechamento' },
  { re: /\b(preco|preço|valor|quanto custa|orcamento|orçamento|proposta)\b/i, weight: 14, label: 'Consultou preço / proposta' },
  { re: /\b(hoje|agora|urgente|rapido|rápido|ainda hoje)\b/i, weight: 12, label: 'Sinal de urgência' },
  { re: /\b(desconto|parcela|entrada|condicao|condição)\b/i, weight: 10, label: 'Negociando condição' },
];

const OBJECTION_TOPIC_SPECS: ReadonlyArray<{
  id: ObjectionTopicId;
  label: string;
  hint: string;
  re: RegExp;
}> = [
  {
    id: 'preco_desconto',
    label: 'Preço e desconto',
    hint: 'Reforce ancoragem de valor e bônus antes de dar desconto.',
    re: /\b(caro|desconto|mais barato|preco|preço|valor alto|fora do orcamento|fora do orçamento|concorrente)\b/i,
  },
  {
    id: 'pagamento_pix',
    label: 'Pagamento, PIX e parcelas',
    hint: 'Deixe claro o passo a passo de PIX, boleto e parcelamento.',
    re: /\b(pix|parcela|parcelamento|cartao|cartão|boleto|entrada|juros|forma de pagamento)\b/i,
  },
  {
    id: 'prazo_entrega',
    label: 'Prazo e entrega',
    hint: 'Responda prazos médios e frete de forma objetiva.',
    re: /\b(prazo|entrega|frete|demora|quando chega|envio|agendamento|horario|horário)\b/i,
  },
  {
    id: 'garantia_confianca',
    label: 'Garantia e confiança',
    hint: 'Use prova social, depoimentos ou política de garantia.',
    re: /\b(garantia|seguro|confiavel|confiável|reclame|funciona mesmo|depoimento|nota fiscal|cnpj)\b/i,
  },
  {
    id: 'estoque_disponibilidade',
    label: 'Estoque e disponibilidade',
    hint: 'Informe itens equivalentes ou prazo de reposição.',
    re: /\b(estoque|disponivel|disponível|tem ainda|acabou|vaga|agenda aberta|modelo)\b/i,
  },
];

function safeTenantSuffix(tenantId: string): string {
  return (tenantId || 'default').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'default';
}

export function getSalesGoalStorageKey(tenantId: string): string {
  return `${SALES_GOAL_STORAGE_PREFIX}${safeTenantSuffix(tenantId)}`;
}

export function parseSalesGoalBRL(raw: string | null | undefined, fallback = 15000): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(100_000_000, Math.round(n));
}

function isLeadLost(lead: Lead): boolean {
  const tags = lead.tags ?? [];
  return tags.some((t) => /^(perdido|lost|arquivado)$/i.test(t.trim()));
}

function isWaitingForOperator(lead: Lead): boolean {
  const lastMsg = lead.messages?.[lead.messages.length - 1];
  if (lastMsg) return lastMsg.sender === 'cliente';
  if (lead.waitingSinceIso) return true;
  if (lead.lastClientMessageAt && !lead.lastOperatorReplyAt) return true;
  if (lead.lastClientMessageAt && lead.lastOperatorReplyAt) {
    return Date.parse(lead.lastClientMessageAt) > Date.parse(lead.lastOperatorReplyAt);
  }
  return false;
}

export function scoreLeadOpportunity(
  lead: Lead,
  nowMs: number = Date.now(),
): ScoredLeadOpportunity {
  const stageProb = STAGE_WIN_PROBABILITY[lead.stage] ?? 0.1;
  const dealValueBRL = Math.max(0, Number(lead.creditAmount) || 0);
  const weightedValueBRL = Math.round(dealValueBRL * stageProb);
  const reasons: string[] = [];

  let score = 0;

  // 1) Funnel stage contribution (max 38 pts)
  const stagePoints: Record<LeadStage, number> = {
    novo: 10,
    qualificado: 22,
    simulacao: 30,
    proposta: 38,
    fechado: 100,
  };
  score += stagePoints[lead.stage] ?? 10;
  if (lead.stage === 'proposta') reasons.push('Em proposta');
  else if (lead.stage === 'simulacao') reasons.push('Em simulação');

  // 2) Buyer message engagement & intent signals (max 32 pts)
  const clientMessages = (lead.messages ?? []).filter((m) => m.sender === 'cliente');
  if (clientMessages.length >= 3) {
    score += 10;
  } else if (clientMessages.length >= 1) {
    score += 5;
  }

  const recentClientText = clientMessages
    .slice(-4)
    .map((m) => m.text)
    .join(' ');
  let lastClientSignal: string | undefined;
  let intentPts = 0;
  for (const spec of BUYER_INTENT_PATTERNS) {
    if (spec.re.test(recentClientText)) {
      if (!lastClientSignal) lastClientSignal = spec.label;
      intentPts = Math.min(22, intentPts + spec.weight);
      if (reasons.length < 3) reasons.push(spec.label);
    }
  }
  score += intentPts;

  // 3) Recency boost (max 15 pts)
  const lastMsgTs = clientMessages.length
    ? Date.parse(clientMessages[clientMessages.length - 1].timestamp)
    : Number.NaN;
  const refMs = Number.isFinite(lastMsgTs)
    ? lastMsgTs
    : lead.lastClientMessageAt
      ? Date.parse(lead.lastClientMessageAt)
      : Number.NaN;
  if (Number.isFinite(refMs)) {
    const hoursAgo = Math.max(0, (nowMs - refMs) / 3_600_000);
    if (hoursAgo <= 24) {
      score += 15;
      if (reasons.length < 3) reasons.push('Ativo nas últimas 24h');
    } else if (hoursAgo <= 72) {
      score += 9;
    } else if (hoursAgo <= 168) {
      score += 4;
    }
  }

  // 4) Deal value boost (max 15 pts)
  if (dealValueBRL >= 10000) {
    score += 15;
    if (reasons.length < 3) reasons.push('Alto ticket');
  } else if (dealValueBRL >= 2500) {
    score += 10;
  } else if (dealValueBRL >= 500) {
    score += 5;
  }

  const waitingReply = isWaitingForOperator(lead);
  if (waitingReply && lead.stage !== 'fechado' && reasons.length < 3) {
    reasons.unshift('Aguardando resposta');
  }

  const boundedScore = Math.min(100, Math.max(0, Math.round(score)));
  const temperature: LeadTemperature =
    boundedScore >= 70 ? 'quente' : boundedScore >= 40 ? 'morno' : 'frio';

  return {
    leadId: lead.id,
    name: lead.name,
    phone: lead.phone,
    stage: lead.stage,
    score: boundedScore,
    temperature,
    dealValueBRL,
    weightedValueBRL,
    reasons: reasons.slice(0, 3),
    waitingReply,
    lastClientSignal,
  };
}

export function computeSalesIntelligence(input: {
  leads: ReadonlyArray<Lead>;
  invoices: ReadonlyArray<Invoice>;
  catalogItems?: ReadonlyArray<CatalogProduct>;
  recurringConfig?: RecurringCustomerConfig;
  snoozeMap?: Record<string, number>;
  nowMs?: number;
}): SalesIntelligenceSummary {
  const nowMs = input.nowMs ?? Date.now();
  const openLeads = input.leads.filter((lead) => lead.stage !== 'fechado' && !isLeadLost(lead));

  const scored = openLeads
    .map((lead) => scoreLeadOpportunity(lead, nowMs))
    .sort((a, b) => b.score - a.score || b.dealValueBRL - a.dealValueBRL);

  const pipelineOpenBRL = scored.reduce((sum, item) => sum + item.dealValueBRL, 0);
  const weightedForecastBRL = scored.reduce((sum, item) => sum + item.weightedValueBRL, 0);

  let realizedPaidBRL = 0;
  let pendingInvoicesBRL = 0;
  let pendingInvoicesCount = 0;
  for (const inv of input.invoices) {
    const amount = Math.max(0, Number(inv.amount) || 0);
    if (inv.status === 'pago') {
      realizedPaidBRL += amount;
    } else if (inv.status === 'pendente' || inv.status === 'vencido') {
      pendingInvoicesBRL += amount;
      pendingInvoicesCount += 1;
    }
  }

  const hotLeads = scored.filter((item) => item.temperature === 'quente');
  const warmLeads = scored.filter((item) => item.temperature === 'morno');
  const waitingHotLeads = hotLeads.filter((item) => item.waitingReply);

  const inactiveRecurring = detectInactiveRecurringCustomers({
    leads: input.leads,
    invoices: input.invoices,
    catalogItems: input.catalogItems,
    config: input.recurringConfig ?? DEFAULT_RECURRING_CUSTOMER_CONFIG,
    snoozeMap: input.snoozeMap,
    nowMs,
  }).filter((item) => !item.isSnoozed);

  // Aggregate objection / topic insights from customer messages
  const topicMatches = new Map<ObjectionTopicId, Set<string>>();
  for (const spec of OBJECTION_TOPIC_SPECS) {
    topicMatches.set(spec.id, new Set<string>());
  }

  for (const lead of input.leads) {
    const clientText = (lead.messages ?? [])
      .filter((m) => m.sender === 'cliente')
      .map((m) => m.text)
      .join(' ');
    if (!clientText) continue;
    for (const spec of OBJECTION_TOPIC_SPECS) {
      if (spec.re.test(clientText)) {
        topicMatches.get(spec.id)?.add(lead.id);
      }
    }
  }

  const objectionInsights: ObjectionTopicInsight[] = OBJECTION_TOPIC_SPECS.map((spec) => {
    const set = topicMatches.get(spec.id) ?? new Set<string>();
    return {
      id: spec.id,
      label: spec.label,
      hint: spec.hint,
      count: set.size,
      leadIds: [...set],
    };
  })
    .filter((topic) => topic.count > 0)
    .sort((a, b) => b.count - a.count);

  const paidCount = input.invoices.filter((i) => i.status === 'pago').length;
  const avgTicketBRL =
    paidCount > 0
      ? Math.round(realizedPaidBRL / paidCount)
      : openLeads.length > 0
        ? Math.round(pipelineOpenBRL / openLeads.length)
        : 0;

  return {
    realizedPaidBRL: Math.round(realizedPaidBRL),
    pendingInvoicesBRL: Math.round(pendingInvoicesBRL),
    pendingInvoicesCount,
    pipelineOpenBRL: Math.round(pipelineOpenBRL),
    weightedForecastBRL: Math.round(weightedForecastBRL),
    projectedTotalBRL: Math.round(realizedPaidBRL + weightedForecastBRL),
    hotLeadsCount: hotLeads.length,
    warmLeadsCount: warmLeads.length,
    waitingHotLeadsCount: waitingHotLeads.length,
    inactiveRecurringCount: inactiveRecurring.length,
    topOpportunities: scored.slice(0, 4),
    waitingHotLeads: waitingHotLeads.slice(0, 4),
    objectionInsights,
    avgTicketBRL,
  };
}
