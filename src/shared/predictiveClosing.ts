import type { ChatMessage, Invoice, Lead, LeadStage } from './consortium';
import { STAGE_WIN_PROBABILITY } from './salesIntelligence';

export type ClosingHorizonId = '7d' | '14d' | '30d' | 'risco';

export type ClosingConfidenceTier = 'alta' | 'media' | 'inicial';

export type SimulatorLeverId =
  | 'fast_response'
  | 'recover_waiting_hot'
  | 'price_objection_playbook'
  | 'advance_simulations';

export interface ConversationSignalHit {
  id: string;
  label: string;
  kind: 'positivo' | 'atrito';
  impactPct: number;
  snippet?: string;
}

export interface LeadClosingPrediction {
  leadId: string;
  name: string;
  phone: string;
  stage: LeadStage;
  dealValueBRL: number;
  probabilityPct: number;
  expectedValueBRL: number;
  horizon: ClosingHorizonId;
  estimatedDaysToClose: number;
  waitingReply: boolean;
  messageCount: number;
  clientMessageCount: number;
  avgResponseMin: number | null;
  hoursSinceLastActivity: number | null;
  pillars: {
    engagement: number;
    intent: number;
    velocity: number;
    recency: number;
  };
  signals: ConversationSignalHit[];
  recommendedAction: string;
  confidence: ClosingConfidenceTier;
  confidenceScore: number;
}

export interface HorizonBucketSummary {
  id: ClosingHorizonId;
  label: string;
  shortLabel: string;
  leadCount: number;
  pipelineBRL: number;
  expectedBRL: number;
  avgProbabilityPct: number;
}

export interface PredictiveFactorInsight {
  id: string;
  label: string;
  kind: 'positivo' | 'atrito';
  leadCount: number;
  affectedValueBRL: number;
  avgImpactPct: number;
}

export interface SimulatorLeverSpec {
  id: SimulatorLeverId;
  label: string;
  description: string;
  eligibleLeadCount: number;
  deltaExpectedBRL: number;
  deltaWinRatePct: number;
}

export interface PredictiveClosingSummary {
  totalOpenLeads: number;
  totalAnalyzedMessages: number;
  closedLeadsCount: number;
  lostLeadsCount: number;
  historicalWinRatePct: number | null;
  calibratedAvgWinRatePct: number;
  avgResponseMinGlobal: number | null;
  openPipelineBRL: number;
  scenarios: {
    conservadorBRL: number;
    baseBRL: number;
    otimistaBRL: number;
  };
  confidenceTier: ClosingConfidenceTier;
  confidenceLabel: string;
  horizons: HorizonBucketSummary[];
  predictions: LeadClosingPrediction[];
  positiveFactors: PredictiveFactorInsight[];
  frictionFactors: PredictiveFactorInsight[];
  levers: SimulatorLeverSpec[];
}

interface SignalRule {
  id: string;
  label: string;
  kind: 'positivo' | 'atrito';
  impactPct: number;
  re: RegExp;
}

const POSITIVE_SIGNAL_RULES: ReadonlyArray<SignalRule> = [
  {
    id: 'pix_payment_ask',
    label: 'Solicitou PIX / link de pagamento',
    kind: 'positivo',
    impactPct: 16,
    re: /\b(manda o pix|chave pix|qual o pix|link de pagamento|boleto|como pago|onde pago|pagar agora)\b/i,
  },
  {
    id: 'closing_commitment',
    label: 'Compromisso explícito de compra',
    kind: 'positivo',
    impactPct: 15,
    re: /\b(vou fechar|quero fechar|pode fechar|vou levar|pode emitir|pode confirmar|fechado|bora fechar|combinado)\b/i,
  },
  {
    id: 'payment_proof',
    label: 'Enviou ou confirmou comprovante',
    kind: 'positivo',
    impactPct: 18,
    re: /\b(comprovante|transferi|paguei|pix feito|acabei de pagar|pago agora)\b/i,
  },
  {
    id: 'urgency_timing',
    label: 'Urgência de compra / prazo curto',
    kind: 'positivo',
    impactPct: 9,
    re: /\b(ainda hoje|para hoje|pra hoje|agora mesmo|urgente|o quanto antes|amanh[ãa] cedo)\b/i,
  },
  {
    id: 'proposal_validation',
    label: 'Validou proposta, valor ou parcela',
    kind: 'positivo',
    impactPct: 8,
    re: /\b(gostei|ficou bom|cabe no bolso|pode mandar a proposta|manda a simula[çc][ãa]o|faz sentido)\b/i,
  },
  {
    id: 'logistics_next_step',
    label: 'Perguntou entrega / instalação / início',
    kind: 'positivo',
    impactPct: 7,
    re: /\b(quando entrega|prazo de entrega|como recebo|instala[çc][ãa]o|agendar|come[çc]ar quando|endere[çc]o)\b/i,
  },
];

const FRICTION_SIGNAL_RULES: ReadonlyArray<SignalRule> = [
  {
    id: 'price_pushback',
    label: 'Resistência a preço / orçamento',
    kind: 'atrito',
    impactPct: -11,
    re: /\b(muito caro|achei caro|salgado|fora do or[çc]amento|sem dinheiro|apertado|n[ãa]o tenho esse valor|mais barato)\b/i,
  },
  {
    id: 'delay_stall',
    label: 'Adiamento ("vou pensar / depois")',
    kind: 'atrito',
    impactPct: -10,
    re: /\b(vou pensar|depois eu vejo|m[êe]s que vem|semana que vem|te aviso|qualquer coisa aviso|por enquanto n[ãa]o)\b/i,
  },
  {
    id: 'competitor_comparison',
    label: 'Comparação com concorrente',
    kind: 'atrito',
    impactPct: -8,
    re: /\b(concorrente|outra loja|outro lugar|outra empresa|cotando em|achei menor|outro or[çc]amento)\b/i,
  },
  {
    id: 'trust_hesitation',
    label: 'Receio / dúvida de confiança',
    kind: 'atrito',
    impactPct: -7,
    re: /\b(n[ãa]o conhe[çc]o|tenho receio|golpe|ser[áa] que funciona|reclama[çc][ãa]o|n[ãa]o confio)\b/i,
  },
  {
    id: 'hard_rejection',
    label: 'Desistência ou cancelamento',
    kind: 'atrito',
    impactPct: -22,
    re: /\b(desisti|n[ãa]o quero mais|pode cancelar|esquece|j[áa] comprei|fechei com outro)\b/i,
  },
];

const POSITIVE_MEDIA_TYPES = new Set(['image', 'document', 'audio']);

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function isLeadLost(lead: Lead): boolean {
  const tags = lead.tags ?? [];
  return tags.some((t) => /^(perdido|lost|arquivado|cancelado)$/i.test(t.trim()));
}

function parseMessageTimeMs(raw: string | undefined, fallbackMs: number): number | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Date.parse(trimmed);
  if (Number.isFinite(parsed)) return parsed;
  // Support compact HH:MM WhatsApp display timestamps anchored to fallbackMs day
  const hm = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (hm) {
    const d = new Date(fallbackMs);
    d.setHours(Number(hm[1]), Number(hm[2]), 0, 0);
    return d.getTime();
  }
  return null;
}

function getVisibleMessages(lead: Lead): ChatMessage[] {
  return (lead.messages ?? []).filter((m) => !m.isInternalNote);
}

function extractMessageText(msg: ChatMessage): string {
  const parts = [msg.text || '', msg.transcript || ''].filter(Boolean);
  return parts.join(' ').trim();
}

function computeAvgResponseMinutes(lead: Lead, messages: ChatMessage[], nowMs: number): number | null {
  const gaps: number[] = [];
  let pendingClientMs: number | null = null;

  for (const msg of messages) {
    const ts = parseMessageTimeMs(msg.timestamp, nowMs);
    if (ts === null) continue;
    if (msg.sender === 'cliente') {
      if (pendingClientMs === null) pendingClientMs = ts;
    } else if (pendingClientMs !== null && ts >= pendingClientMs) {
      const diffMin = (ts - pendingClientMs) / 60_000;
      if (diffMin <= 60 * 72) {
        gaps.push(diffMin);
      }
      pendingClientMs = null;
    }
  }

  if (gaps.length > 0) {
    const avg = gaps.reduce((sum, n) => sum + n, 0) / gaps.length;
    return Math.round(avg * 10) / 10;
  }

  if (typeof lead.firstResponseTimeMin === 'number' && Number.isFinite(lead.firstResponseTimeMin) && lead.firstResponseTimeMin >= 0) {
    return Math.round(lead.firstResponseTimeMin * 10) / 10;
  }

  return null;
}

function getHoursSinceLastActivity(lead: Lead, messages: ChatMessage[], nowMs: number): number | null {
  const candidates: number[] = [];
  const lastMsg = messages[messages.length - 1];
  if (lastMsg) {
    const parsed = parseMessageTimeMs(lastMsg.timestamp, nowMs);
    if (parsed !== null && parsed <= nowMs + 60_000) candidates.push(parsed);
  }
  for (const raw of [lead.lastClientMessageAt, lead.lastOperatorReplyAt, lead.waitingSinceIso]) {
    if (raw) {
      const parsed = Date.parse(raw);
      if (Number.isFinite(parsed) && parsed <= nowMs + 60_000) candidates.push(parsed);
    }
  }
  if (candidates.length === 0) return null;
  const latest = Math.max(...candidates);
  return Math.max(0, Math.round(((nowMs - latest) / 3_600_000) * 10) / 10);
}

function pickRecommendedAction(args: {
  lead: Lead;
  probabilityPct: number;
  waitingReply: boolean;
  signals: ConversationSignalHit[];
  hoursSinceLast: number | null;
  horizon: ClosingHorizonId;
}): string {
  const { lead, probabilityPct, waitingReply, signals, hoursSinceLast, horizon } = args;
  const hasFriction = (id: string) => signals.some((s) => s.id === id);
  const hasPositive = (id: string) => signals.some((s) => s.id === id);

  if (hasPositive('payment_proof')) {
    return 'Confirmar baixa do pagamento e avançar para pedido pago.';
  }
  if (hasPositive('pix_payment_ask') && waitingReply) {
    return 'Responder imediatamente com chave PIX e confirmação de entrega.';
  }
  if (waitingReply && probabilityPct >= 60) {
    return 'Prioridade máxima: responder agora para fechar enquanto o interesse está quente.';
  }
  if (hasFriction('hard_rejection')) {
    return 'Encerrar com cordialidade e deixar porta aberta para retomada futura.';
  }
  if (hasFriction('price_pushback')) {
    return 'Reforçar retorno/valor e propor condição de parcelamento antes de dar desconto.';
  }
  if (hasFriction('competitor_comparison')) {
    return 'Destacar diferencial de garantia, entrega e atendimento para desempatar.';
  }
  if (hasFriction('delay_stall')) {
    return 'Agendar follow-up consultivo leve em 5 dias sem pressionar.';
  }
  if (hoursSinceLast !== null && hoursSinceLast >= 72) {
    return 'Reativar conversa com mensagem curta e oferta objetiva de próximo passo.';
  }
  if (lead.stage === 'proposta' || probabilityPct >= 70) {
    return 'Confirmar último detalhe e enviar link ou PIX para fechamento.';
  }
  if (lead.stage === 'simulacao') {
    return 'Converter simulação em proposta formal com prazo de validade claro.';
  }
  if (horizon === 'risco') {
    return 'Requalificar necessidade do cliente antes de investir nova proposta.';
  }
  return 'Conduzir para qualificação objetiva e apresentar opção recomendada.';
}

function resolveHorizon(probabilityPct: number, stage: LeadStage, hoursSinceLast: number | null): {
  horizon: ClosingHorizonId;
  estimatedDaysToClose: number;
} {
  if (probabilityPct < 32 || (hoursSinceLast !== null && hoursSinceLast > 24 * 10 && probabilityPct < 55)) {
    return { horizon: 'risco', estimatedDaysToClose: 35 };
  }
  if (probabilityPct >= 72 || (stage === 'proposta' && probabilityPct >= 65)) {
    const days = hoursSinceLast !== null && hoursSinceLast <= 24 ? 3 : 6;
    return { horizon: '7d', estimatedDaysToClose: days };
  }
  if (probabilityPct >= 52) {
    return { horizon: '14d', estimatedDaysToClose: 12 };
  }
  return { horizon: '30d', estimatedDaysToClose: 24 };
}

function computeHistoricalWinRate(leads: Lead[]): {
  closedCount: number;
  lostCount: number;
  winRatePct: number | null;
} {
  let closedCount = 0;
  let lostCount = 0;
  for (const lead of leads) {
    if (lead.stage === 'fechado') closedCount += 1;
    else if (isLeadLost(lead)) lostCount += 1;
  }
  const decided = closedCount + lostCount;
  if (decided < 2) {
    return { closedCount, lostCount, winRatePct: null };
  }
  return {
    closedCount,
    lostCount,
    winRatePct: Math.round((closedCount / decided) * 100),
  };
}

export function predictLeadClosing(
  lead: Lead,
  options?: {
    nowMs?: number;
    historicalWinRatePct?: number | null;
    invoiceValueBRL?: number;
  },
): LeadClosingPrediction {
  const nowMs = options?.nowMs ?? Date.now();
  const messages = getVisibleMessages(lead);
  const clientMessages = messages.filter((m) => m.sender === 'cliente');
  const operatorMessages = messages.filter((m) => m.sender !== 'cliente');
  const lastMsg = messages[messages.length - 1];
  const waitingReply = lastMsg
    ? lastMsg.sender === 'cliente'
    : Boolean(lead.waitingSinceIso) ||
      (Boolean(lead.lastClientMessageAt) && !lead.lastOperatorReplyAt);

  const dealValueBRL = Math.max(
    0,
    Number(lead.creditAmount) || 0,
    Number(options?.invoiceValueBRL) || 0,
  );

  // 1) Calibrated base probability from funnel stage blended with historical win rate
  const stagePriorPct = (STAGE_WIN_PROBABILITY[lead.stage] ?? 0.12) * 100;
  const histRate = options?.historicalWinRatePct;
  const calibratedBase =
    typeof histRate === 'number' ? stagePriorPct * 0.72 + histRate * 0.28 : stagePriorPct;

  // 2) Conversation signals (positive & friction) across client texts + audio transcripts
  const clientCorpus = clientMessages.map(extractMessageText).filter(Boolean);
  const signals: ConversationSignalHit[] = [];

  for (const rule of POSITIVE_SIGNAL_RULES) {
    const matchedText = clientCorpus.find((txt) => rule.re.test(txt));
    if (matchedText) {
      signals.push({
        id: rule.id,
        label: rule.label,
        kind: 'positivo',
        impactPct: rule.impactPct,
        snippet: matchedText.slice(0, 78),
      });
    }
  }

  for (const rule of FRICTION_SIGNAL_RULES) {
    const matchedText = clientCorpus.find((txt) => rule.re.test(txt));
    if (matchedText) {
      signals.push({
        id: rule.id,
        label: rule.label,
        kind: 'atrito',
        impactPct: rule.impactPct,
        snippet: matchedText.slice(0, 78),
      });
    }
  }

  const hasRichMedia = clientMessages.some((m) => m.mediaType && POSITIVE_MEDIA_TYPES.has(m.mediaType));
  if (hasRichMedia) {
    signals.push({
      id: 'rich_media_shared',
      label: 'Enviou áudio, foto ou documento',
      kind: 'positivo',
      impactPct: 5,
    });
  }

  const positiveSum = signals
    .filter((s) => s.kind === 'positivo')
    .reduce((sum, s) => sum + s.impactPct, 0);
  const frictionSum = signals
    .filter((s) => s.kind === 'atrito')
    .reduce((sum, s) => sum + s.impactPct, 0);

  const signalAdjustment = clamp(positiveSum + frictionSum, -36, 32);

  // 3) Response velocity & SLA effect
  const avgResponseMin = computeAvgResponseMinutes(lead, messages, nowMs);
  let velocityAdj = 0;
  let velocityPillar = 55;
  if (avgResponseMin !== null) {
    if (avgResponseMin <= 5) {
      velocityAdj = 8;
      velocityPillar = 95;
    } else if (avgResponseMin <= 20) {
      velocityAdj = 4;
      velocityPillar = 82;
    } else if (avgResponseMin <= 60) {
      velocityAdj = 0;
      velocityPillar = 64;
    } else if (avgResponseMin <= 240) {
      velocityAdj = -5;
      velocityPillar = 42;
    } else {
      velocityAdj = -10;
      velocityPillar = 24;
    }
  }

  // 4) Engagement / dialogue balance pillar
  const totalMsgs = messages.length;
  const turnBalance =
    totalMsgs > 0
      ? 1 - Math.abs(clientMessages.length - operatorMessages.length) / totalMsgs
      : 0;
  const depthScore = Math.min(1, totalMsgs / 8);
  const engagementPillar = clamp(Math.round(depthScore * 65 + turnBalance * 35), 10, 100);
  const engagementAdj = Math.round(((engagementPillar - 50) / 50) * 8);

  // 5) Recency decay pillar
  const hoursSinceLastActivity = getHoursSinceLastActivity(lead, messages, nowMs);
  let recencyPillar = 55;
  let recencyAdj = 0;
  if (hoursSinceLastActivity !== null) {
    if (hoursSinceLastActivity <= 6) {
      recencyPillar = 96;
      recencyAdj = 7;
    } else if (hoursSinceLastActivity <= 24) {
      recencyPillar = 84;
      recencyAdj = 4;
    } else if (hoursSinceLastActivity <= 72) {
      recencyPillar = 64;
      recencyAdj = 0;
    } else if (hoursSinceLastActivity <= 168) {
      recencyPillar = 40;
      recencyAdj = -8;
    } else {
      recencyPillar = 18;
      recencyAdj = -16;
    }
  }

  // Waiting reply penalty on stale client questions
  if (waitingReply && hoursSinceLastActivity !== null && hoursSinceLastActivity >= 4) {
    recencyAdj -= 5;
  }

  const intentPillar = clamp(
    Math.round(50 + positiveSum * 1.8 + frictionSum * 1.5),
    5,
    100,
  );

  const rawProbability =
    calibratedBase + signalAdjustment + velocityAdj + engagementAdj + recencyAdj;
  const probabilityPct = Math.round(clamp(rawProbability, 4, 96));
  const expectedValueBRL = Math.round(dealValueBRL * (probabilityPct / 100));

  const { horizon, estimatedDaysToClose } = resolveHorizon(
    probabilityPct,
    lead.stage,
    hoursSinceLastActivity,
  );

  const confidenceScore = clamp(
    Math.round(
      32 +
        Math.min(36, messages.length * 6) +
        (avgResponseMin !== null ? 14 : 0) +
        (signals.length > 0 ? 12 : 0) +
        (hoursSinceLastActivity !== null ? 6 : 0),
    ),
    25,
    98,
  );
  const confidence: ClosingConfidenceTier =
    confidenceScore >= 72 ? 'alta' : confidenceScore >= 48 ? 'media' : 'inicial';

  const recommendedAction = pickRecommendedAction({
    lead,
    probabilityPct,
    waitingReply,
    signals,
    hoursSinceLast: hoursSinceLastActivity,
    horizon,
  });

  return {
    leadId: lead.id,
    name: lead.name,
    phone: lead.phone,
    stage: lead.stage,
    dealValueBRL,
    probabilityPct,
    expectedValueBRL,
    horizon,
    estimatedDaysToClose,
    waitingReply,
    messageCount: messages.length,
    clientMessageCount: clientMessages.length,
    avgResponseMin,
    hoursSinceLastActivity,
    pillars: {
      engagement: engagementPillar,
      intent: intentPillar,
      velocity: velocityPillar,
      recency: recencyPillar,
    },
    signals: signals.sort((a, b) => Math.abs(b.impactPct) - Math.abs(a.impactPct)),
    recommendedAction,
    confidence,
    confidenceScore,
  };
}

const HORIZON_META: ReadonlyArray<{ id: ClosingHorizonId; label: string; shortLabel: string }> = [
  { id: '7d', label: 'Próximos 7 dias', shortLabel: '7 dias' },
  { id: '14d', label: '8 a 14 dias', shortLabel: '14 dias' },
  { id: '30d', label: '15 a 30 dias', shortLabel: '30 dias' },
  { id: 'risco', label: 'Risco (>30 dias)', shortLabel: 'Risco' },
];

export function computePredictiveClosingSummary(input: {
  leads: Lead[];
  invoices?: Invoice[];
  nowMs?: number;
}): PredictiveClosingSummary {
  const nowMs = input.nowMs ?? Date.now();
  const invoices = input.invoices ?? [];
  const invoiceByLead = new Map<string, number>();
  for (const inv of invoices) {
    if (inv.status === 'pendente' || inv.status === 'vencido') {
      const prev = invoiceByLead.get(inv.leadId) ?? 0;
      invoiceByLead.set(inv.leadId, prev + Math.max(0, Number(inv.amount) || 0));
    }
  }

  const hist = computeHistoricalWinRate(input.leads);
  const openLeads = input.leads.filter((lead) => lead.stage !== 'fechado' && !isLeadLost(lead));

  const predictions = openLeads
    .map((lead) =>
      predictLeadClosing(lead, {
        nowMs,
        historicalWinRatePct: hist.winRatePct,
        invoiceValueBRL: invoiceByLead.get(lead.id) ?? 0,
      }),
    )
    .sort((a, b) => b.expectedValueBRL - a.expectedValueBRL || b.probabilityPct - a.probabilityPct);

  const openPipelineBRL = predictions.reduce((sum, p) => sum + p.dealValueBRL, 0);
  const baseBRL = predictions.reduce((sum, p) => sum + p.expectedValueBRL, 0);
  const conservadorBRL = Math.round(
    predictions.reduce((sum, p) => sum + p.dealValueBRL * Math.max(0.02, p.probabilityPct / 100 - 0.14), 0),
  );
  const otimistaBRL = Math.round(
    predictions.reduce((sum, p) => sum + p.dealValueBRL * Math.min(0.96, p.probabilityPct / 100 + 0.14), 0),
  );

  const calibratedAvgWinRatePct =
    predictions.length > 0
      ? Math.round(predictions.reduce((sum, p) => sum + p.probabilityPct, 0) / predictions.length)
      : 0;

  const totalAnalyzedMessages = predictions.reduce((sum, p) => sum + p.messageCount, 0);
  const responseSamples = predictions
    .map((p) => p.avgResponseMin)
    .filter((v): v is number => v !== null);
  const avgResponseMinGlobal =
    responseSamples.length > 0
      ? Math.round((responseSamples.reduce((sum, n) => sum + n, 0) / responseSamples.length) * 10) / 10
      : null;

  const avgConfidence =
    predictions.length > 0
      ? predictions.reduce((sum, p) => sum + p.confidenceScore, 0) / predictions.length
      : 0;
  const confidenceTier: ClosingConfidenceTier =
    avgConfidence >= 70 && totalAnalyzedMessages >= 10
      ? 'alta'
      : totalAnalyzedMessages >= 4
        ? 'media'
        : 'inicial';
  const confidenceLabel =
    confidenceTier === 'alta'
      ? 'Alta confiança'
      : confidenceTier === 'media'
        ? 'Confiança média'
        : 'Base inicial';

  const horizons: HorizonBucketSummary[] = HORIZON_META.map((meta) => {
    const items = predictions.filter((p) => p.horizon === meta.id);
    const pipelineBRL = items.reduce((sum, p) => sum + p.dealValueBRL, 0);
    const expectedBRL = items.reduce((sum, p) => sum + p.expectedValueBRL, 0);
    const avgProbabilityPct =
      items.length > 0
        ? Math.round(items.reduce((sum, p) => sum + p.probabilityPct, 0) / items.length)
        : 0;
    return {
      ...meta,
      leadCount: items.length,
      pipelineBRL,
      expectedBRL,
      avgProbabilityPct,
    };
  });

  // Aggregate factor insights across all open lead predictions
  const posMap = new Map<string, PredictiveFactorInsight>();
  const fricMap = new Map<string, PredictiveFactorInsight>();
  for (const pred of predictions) {
    for (const sig of pred.signals) {
      const target = sig.kind === 'positivo' ? posMap : fricMap;
      const existing = target.get(sig.id);
      if (existing) {
        existing.leadCount += 1;
        existing.affectedValueBRL += pred.dealValueBRL;
      } else {
        target.set(sig.id, {
          id: sig.id,
          label: sig.label,
          kind: sig.kind,
          leadCount: 1,
          affectedValueBRL: pred.dealValueBRL,
          avgImpactPct: sig.impactPct,
        });
      }
    }
  }

  const positiveFactors = [...posMap.values()].sort(
    (a, b) => b.affectedValueBRL - a.affectedValueBRL || b.leadCount - a.leadCount,
  );
  const frictionFactors = [...fricMap.values()].sort(
    (a, b) => b.affectedValueBRL - a.affectedValueBRL || b.leadCount - a.leadCount,
  );

  // Interactive What-If Simulator levers computed directly over actual leads
  const slowLeads = predictions.filter((p) => p.avgResponseMin === null || p.avgResponseMin > 5);
  const fastRespDeltaBRL = Math.round(
    slowLeads.reduce((sum, p) => {
      const boost = p.avgResponseMin !== null && p.avgResponseMin > 60 ? 0.1 : 0.06;
      const nextProb = Math.min(0.96, p.probabilityPct / 100 + boost);
      return sum + p.dealValueBRL * (nextProb - p.probabilityPct / 100);
    }, 0),
  );

  const waitingHot = predictions.filter((p) => p.waitingReply && p.probabilityPct >= 45);
  const recoverHotDeltaBRL = Math.round(
    waitingHot.reduce((sum, p) => {
      const nextProb = Math.min(0.96, p.probabilityPct / 100 + 0.12);
      return sum + p.dealValueBRL * (nextProb - p.probabilityPct / 100);
    }, 0),
  );

  const priceLeads = predictions.filter((p) =>
    p.signals.some((s) => s.id === 'price_pushback' || s.id === 'competitor_comparison'),
  );
  const priceDeltaBRL = Math.round(
    priceLeads.reduce((sum, p) => {
      const nextProb = Math.min(0.96, p.probabilityPct / 100 + 0.11);
      return sum + p.dealValueBRL * (nextProb - p.probabilityPct / 100);
    }, 0),
  );

  const simLeads = predictions.filter((p) => p.stage === 'simulacao' || p.stage === 'qualificado');
  const simDeltaBRL = Math.round(
    simLeads.reduce((sum, p) => {
      const nextProb = Math.min(0.96, p.probabilityPct / 100 + 0.13);
      return sum + p.dealValueBRL * (nextProb - p.probabilityPct / 100);
    }, 0),
  );

  const levers: SimulatorLeverSpec[] = [
    {
      id: 'fast_response',
      label: 'Responder em até 5 minutos',
      description: 'Mantém o calor da conversa e reduz esfriamento entre mensagens.',
      eligibleLeadCount: slowLeads.length,
      deltaExpectedBRL: fastRespDeltaBRL,
      deltaWinRatePct: openPipelineBRL > 0 ? Math.round((fastRespDeltaBRL / openPipelineBRL) * 100) : 0,
    },
    {
      id: 'recover_waiting_hot',
      label: 'Atender quentes aguardando',
      description: 'Prioriza leads com alta intenção que enviaram a última mensagem.',
      eligibleLeadCount: waitingHot.length,
      deltaExpectedBRL: recoverHotDeltaBRL,
      deltaWinRatePct: openPipelineBRL > 0 ? Math.round((recoverHotDeltaBRL / openPipelineBRL) * 100) : 0,
    },
    {
      id: 'price_objection_playbook',
      label: 'Contornar objeções de preço',
      description: 'Aplica playbook de ancoragem de valor e parcelamento no WhatsApp.',
      eligibleLeadCount: priceLeads.length,
      deltaExpectedBRL: priceDeltaBRL,
      deltaWinRatePct: openPipelineBRL > 0 ? Math.round((priceDeltaBRL / openPipelineBRL) * 100) : 0,
    },
    {
      id: 'advance_simulations',
      label: 'Converter simulações em proposta',
      description: 'Envia proposta formal com validade clara para leads em avaliação.',
      eligibleLeadCount: simLeads.length,
      deltaExpectedBRL: simDeltaBRL,
      deltaWinRatePct: openPipelineBRL > 0 ? Math.round((simDeltaBRL / openPipelineBRL) * 100) : 0,
    },
  ];

  return {
    totalOpenLeads: openLeads.length,
    totalAnalyzedMessages,
    closedLeadsCount: hist.closedCount,
    lostLeadsCount: hist.lostCount,
    historicalWinRatePct: hist.winRatePct,
    calibratedAvgWinRatePct,
    avgResponseMinGlobal,
    openPipelineBRL,
    scenarios: {
      conservadorBRL,
      baseBRL,
      otimistaBRL,
    },
    confidenceTier,
    confidenceLabel,
    horizons,
    predictions,
    positiveFactors,
    frictionFactors,
    levers,
  };
}

export function applySimulatorLevers(
  summary: PredictiveClosingSummary,
  activeLevers: ReadonlySet<SimulatorLeverId>,
): {
  simulatedExpectedBRL: number;
  deltaBRL: number;
  simulatedWinRatePct: number;
  deltaWinRatePct: number;
} {
  const deltaBRL = summary.levers
    .filter((l) => activeLevers.has(l.id))
    .reduce((sum, l) => sum + l.deltaExpectedBRL, 0);
  const simulatedExpectedBRL = Math.min(
    summary.openPipelineBRL,
    summary.scenarios.baseBRL + deltaBRL,
  );
  const simulatedWinRatePct =
    summary.openPipelineBRL > 0
      ? Math.min(96, Math.round((simulatedExpectedBRL / summary.openPipelineBRL) * 100))
      : summary.calibratedAvgWinRatePct;
  const baseWinRate =
    summary.openPipelineBRL > 0
      ? Math.round((summary.scenarios.baseBRL / summary.openPipelineBRL) * 100)
      : summary.calibratedAvgWinRatePct;
  return {
    simulatedExpectedBRL,
    deltaBRL: Math.max(0, simulatedExpectedBRL - summary.scenarios.baseBRL),
    simulatedWinRatePct,
    deltaWinRatePct: Math.max(0, simulatedWinRatePct - baseWinRate),
  };
}
