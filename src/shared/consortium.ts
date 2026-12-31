export type ConsortiumCategory = string;

export type LeadStage = 'novo' | 'qualificado' | 'simulacao' | 'proposta' | 'fechado';

export type InvoiceStatus = 'pendente' | 'pago' | 'vencido';

export type MessageMediaType =
  | 'text'
  | 'image'
  | 'audio'
  | 'sticker'
  | 'location'
  | 'contact'
  | 'video'
  | 'document'
  | 'poll';

export type SessionStatus = 'desconectado' | 'conectando' | 'aguardando_qr' | 'conectado';

export type TtsVoiceName = 'Kore' | 'Puck' | 'Zephyr' | 'Fenrir';

export interface TtsVoiceSpec {
  id: TtsVoiceName;
  label: string;
  shortDescription: string;
}

export const TTS_VOICE_SPECS: readonly TtsVoiceSpec[] = [
  {
    id: 'Kore',
    label: 'Kore',
    shortDescription: 'Feminina clara e consultiva',
  },
  {
    id: 'Puck',
    label: 'Puck',
    shortDescription: 'Masculina dinâmica e ágil',
  },
  {
    id: 'Zephyr',
    label: 'Zephyr',
    shortDescription: 'Neutra suave e acolhedora',
  },
  {
    id: 'Fenrir',
    label: 'Fenrir',
    shortDescription: 'Masculina grave e firme',
  },
] as const;

export function isValidTtsVoice(value: unknown): value is TtsVoiceName {
  return typeof value === 'string' && TTS_VOICE_SPECS.some((v) => v.id === value);
}

export type TtsVoiceTone =
  | 'consultivo'
  | 'amigavel'
  | 'profissional'
  | 'entusiasmado'
  | 'calmo';

export interface TtsToneSpec {
  id: TtsVoiceTone;
  label: string;
  shortDescription: string;
  styleDirective: string;
}

export const TTS_VOICE_TONE_SPECS: TtsToneSpec[] = [
  {
    id: 'consultivo',
    label: 'Consultivo',
    shortDescription: 'Claro, natural e focado em orientar o cliente',
    styleDirective: 'Consultor brasileiro claro, natural e consultivo em mensagem de voz de WhatsApp',
  },
  {
    id: 'amigavel',
    label: 'Amigável',
    shortDescription: 'Caloroso, simpático e próximo na conversa',
    styleDirective: 'Atendente brasileiro caloroso, simpático, acolhedor e sorridente em áudio de WhatsApp',
  },
  {
    id: 'profissional',
    label: 'Profissional',
    shortDescription: 'Firme, executivo e articulado para negócios',
    styleDirective: 'Especialista executivo brasileiro firme, objetivo, articulado e confiante',
  },
  {
    id: 'entusiasmado',
    label: 'Entusiasmado',
    shortDescription: 'Energético e persuasivo para fechamento comercial',
    styleDirective: 'Consultor comercial brasileiro animado, energético, positivo e persuasivo',
  },
  {
    id: 'calmo',
    label: 'Calmo',
    shortDescription: 'Sereno, pausado e didático para tirar dúvidas',
    styleDirective: 'Atendente brasileiro tranquilo, sereno, paciente e didático ao explicar detalhes',
  },
];

export const TTS_SPEED_MIN = 0.75;
export const TTS_SPEED_MAX = 1.5;
export const TTS_SPEED_PRESETS = [0.85, 1.0, 1.15, 1.25] as const;

export function isValidTtsTone(value: unknown): value is TtsVoiceTone {
  return (
    typeof value === 'string' &&
    TTS_VOICE_TONE_SPECS.some((spec) => spec.id === value)
  );
}

export function clampTtsSpeed(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return 1.0;
  const clamped = Math.max(TTS_SPEED_MIN, Math.min(TTS_SPEED_MAX, num));
  return Math.round(clamped * 100) / 100;
}

export function describeTtsSpeed(speed: number): string {
  const safe = clampTtsSpeed(speed);
  if (safe <= 0.88) return 'Mais pausado';
  if (safe <= 1.08) return 'Ritmo natural';
  if (safe <= 1.25) return 'Ritmo ágil';
  return 'Bem rápido';
}

export function buildTtsSpeechStyle(tone: TtsVoiceTone, speed: number): string {
  const spec =
    TTS_VOICE_TONE_SPECS.find((item) => item.id === tone) ?? TTS_VOICE_TONE_SPECS[0];
  const safeSpeed = clampTtsSpeed(speed);
  const paceHint =
    safeSpeed <= 0.88
      ? 'falando devagar, com pausas claras e dicção bem pausada'
      : safeSpeed >= 1.15
        ? 'falando com ritmo dinâmico e ágil, sem atropelar palavras'
        : 'falando em ritmo natural e fluente';
  return `${spec.styleDirective}, ${paceHint}.`;
}

export interface ChatMessage {
  id: string;
  sender: 'cliente' | 'ia' | 'corretor';
  text: string;
  timestamp: string;
  mediaType?: MessageMediaType;
  mediaUrl?: string;
  mediaMimeType?: string;
  transcript?: string;
  whatsappDelivered?: boolean;
  isInternalNote?: boolean;
  authorName?: string;
}

export interface LeadActivityEntry {
  id: string;
  action:
    | 'created'
    | 'stage_changed'
    | 'assigned'
    | 'ai_toggled'
    | 'tags_updated'
    | 'followup_scheduled'
    | 'followup_sent'
    | 'marked_lost'
    | 'reopened'
    | 'updated';
  summary: string;
  actor: string;
  at: string;
}

export interface Lead {
  id: string;
  name: string;
  phone: string;
  jid?: string;
  category: string;
  creditAmount: number;
  termMonths: number;
  stage: LeadStage;
  aiPaused: boolean;
  assignee?: string;
  tags?: string[];
  followUpAt?: string;
  waitingSinceIso?: string;
  lastClientMessageAt?: string;
  lastOperatorReplyAt?: string;
  firstResponseTimeMin?: number;
  activityLog?: LeadActivityEntry[];
  lastInteraction: string;
  notes: string;
  customFields?: Record<string, string>;
  messages: ChatMessage[];
}

export interface Invoice {
  id: string;
  leadId: string;
  customerName: string;
  description: string;
  amount: number;
  dueDate: string;
  status: InvoiceStatus;
  pixCode: string;
  boletoLine: string;
  paidAt?: string;
  paidVia?: 'manual' | 'pix_webhook';
  pixEndToEndId?: string;
  pixTxid?: string;
  pixPayerName?: string;
  pixProvider?: string;
}

export interface WhatsAppBusinessProfileMeta {
  businessName?: string;
  category?: string;
  description?: string;
  website?: string;
  email?: string;
  catalogSyncedAt?: string;
  catalogItemsCount?: number;
}

export interface WhatsAppSession {
  id: string;
  name: string;
  phone: string;
  connectedPhone?: string;
  status: SessionStatus;
  accountType?: 'personal' | 'business' | 'unknown';
  businessProfile?: WhatsAppBusinessProfileMeta;
  lastSync: string;
  qrPayload: string;
  qrDataUrl?: string;
  pairingCode?: string;
  lastError?: string;
  messagesToday: number;
  engine: 'baileys';
}

export interface BotSettings {
  activeNicheId: string;
  companyName: string;
  botNiche: string;
  aiProvider: 'GEMINI' | 'OPENAI';
  geminiModel: string;
  systemPrompt: string;
  simulateTyping: boolean;
  replyAudioWithAudio: boolean;
  ignoreGroups: boolean;
  ttsVoice: TtsVoiceName;
  ttsTone: TtsVoiceTone;
  ttsSpeed: number;
  autoFollowUpHours: number;
  publicBaseUrl: string;
}

export interface SimulationInput {
  mode?: 'consorcio' | 'orcamento';
  category: string;
  creditAmount: number;
  termMonths: number;
  adminFeePercent: number;
  reserveFundPercent: number;
  bidPercent: number;
  embeddedBidPercent: number;
}

export interface SimulationResult {
  mode: 'consorcio' | 'orcamento';
  creditAmount: number;
  termMonths: number;
  totalRatePercent: number;
  totalPayable: number;
  fullInstallment: number;
  halfInstallment: number;
  totalBidValue: number;
  embeddedBidValue: number;
  ownResourceBidValue: number;
  netCreditLetter: number;
  postBidInstallment: number;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function normalizeWhatsAppDigits(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length >= 10 && digits.length <= 11 && !digits.startsWith('55')) {
    return `55${digits}`;
  }
  return digits;
}

export function phoneToWhatsAppJid(phone: string): string {
  if (phone.includes('@')) return phone;
  const digits = normalizeWhatsAppDigits(phone);
  return digits ? `${digits}@s.whatsapp.net` : '';
}

export function extractPhoneFromJid(jid: string): string {
  const digits = jid.split('@')[0]?.split(':')[0]?.replace(/\D/g, '') ?? '';
  if (digits.startsWith('55') && digits.length >= 12) {
    const ddd = digits.slice(2, 4);
    const local = digits.slice(4);
    const prefix = local.slice(0, local.length - 4);
    const suffix = local.slice(-4);
    return `+55 ${ddd} ${prefix}-${suffix}`;
  }
  return digits ? `+${digits}` : jid;
}

export function calculateConsortiumSimulation(input: SimulationInput): SimulationResult {
  const mode = input.mode === 'orcamento' ? 'orcamento' : 'consorcio';
  const minAmount = mode === 'consorcio' ? 10000 : 10;
  const minTerm = mode === 'consorcio' ? 12 : 1;

  const creditAmount = Math.max(
    minAmount,
    Number.isFinite(input.creditAmount) ? input.creditAmount : minAmount,
  );
  const termMonths = Math.max(
    minTerm,
    Math.round(Number.isFinite(input.termMonths) ? input.termMonths : minTerm),
  );
  const adminFeePercent = Math.max(
    -50,
    Math.min(50, Number.isFinite(input.adminFeePercent) ? input.adminFeePercent : 0),
  );
  const reserveFundPercent = Math.max(
    0,
    Math.min(20, Number.isFinite(input.reserveFundPercent) ? input.reserveFundPercent : 0),
  );
  const bidPercent = Math.max(0, Math.min(80, Number.isFinite(input.bidPercent) ? input.bidPercent : 0));
  const embeddedBidPercent = Math.max(
    0,
    Math.min(bidPercent, Math.min(30, Number.isFinite(input.embeddedBidPercent) ? input.embeddedBidPercent : 0)),
  );

  if (mode === 'orcamento') {
    const totalRatePercent = roundCurrency(adminFeePercent);
    const totalPayable = roundCurrency(Math.max(1, creditAmount * (1 + totalRatePercent / 100)));
    const totalBidValue = roundCurrency(totalPayable * (bidPercent / 100)); // Entrada / Sinal
    const remainingBalance = roundCurrency(Math.max(0, totalPayable - totalBidValue));
    const fullInstallment = roundCurrency(totalPayable / termMonths);
    const postBidInstallment = roundCurrency(remainingBalance / termMonths);
    const halfInstallment = roundCurrency(totalPayable * 0.9); // Preço à vista PIX (-10%)

    return {
      mode,
      creditAmount,
      termMonths,
      totalRatePercent,
      totalPayable,
      fullInstallment,
      halfInstallment,
      totalBidValue,
      embeddedBidValue: 0,
      ownResourceBidValue: totalBidValue,
      netCreditLetter: remainingBalance,
      postBidInstallment,
    };
  }

  const totalRatePercent = roundCurrency(adminFeePercent + reserveFundPercent);
  const totalPayable = roundCurrency(creditAmount * (1 + totalRatePercent / 100));
  const fullInstallment = roundCurrency(totalPayable / termMonths);
  const halfInstallment = roundCurrency(fullInstallment * 0.5);

  const totalBidValue = roundCurrency(creditAmount * (bidPercent / 100));
  const embeddedBidValue = roundCurrency(creditAmount * (embeddedBidPercent / 100));
  const ownResourceBidValue = roundCurrency(Math.max(0, totalBidValue - embeddedBidValue));
  const netCreditLetter = roundCurrency(Math.max(0, creditAmount - embeddedBidValue));

  const remainingBalance = Math.max(0, totalPayable - totalBidValue);
  const remainingTerm = Math.max(1, termMonths - 1);
  const postBidInstallment = roundCurrency(remainingBalance / remainingTerm);

  return {
    mode,
    creditAmount,
    termMonths,
    totalRatePercent,
    totalPayable,
    fullInstallment,
    halfInstallment,
    totalBidValue,
    embeddedBidValue,
    ownResourceBidValue,
    netCreditLetter,
    postBidInstallment,
  };
}

export function buildPixCopyPaste(invoiceId: string, customerName: string, amount: number): string {
  const normalizedName =
    customerName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9 ]/g, '')
      .trim()
      .slice(0, 22)
      .toUpperCase() || 'ZAPSAAS';
  const amountText = roundCurrency(Math.max(0.01, amount)).toFixed(2);
  const txId = invoiceId.replace(/[^A-Za-z0-9]/g, '').slice(0, 16).toUpperCase() || 'FATURA01';
  return `00020126580014BR.GOV.BCB.PIX0136zapsaas-pix-${txId}520400005303986540${amountText.length}${amountText}5802BR5916${normalizedName}6009SAO PAULO62070503***6304A1B2`;
}

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function filterLeads(
  leads: Lead[],
  search: string,
  stage: LeadStage | 'todos',
  category: string,
): Lead[] {
  const q = search.trim().toLowerCase();
  return leads.filter((lead) => {
    if (stage !== 'todos' && lead.stage !== stage) return false;
    if (category !== 'todas' && lead.category !== category) return false;
    if (!q) return true;
    return (
      lead.name.toLowerCase().includes(q) ||
      lead.phone.toLowerCase().includes(q) ||
      lead.notes.toLowerCase().includes(q)
    );
  });
}

export interface PipelineMetrics {
  totalLeads: number;
  activeAiCount: number;
  pipelineCreditVolume: number;
  closedCreditVolume: number;
  pendingInvoicesAmount: number;
  paidInvoicesAmount: number;
}

export function computePipelineMetrics(leads: Lead[], invoices: Invoice[]): PipelineMetrics {
  const totalLeads = leads.length;
  const activeAiCount = leads.filter((l) => !l.aiPaused).length;
  const pipelineCreditVolume = roundCurrency(
    leads.reduce((sum, l) => sum + (l.stage === 'fechado' ? 0 : l.creditAmount), 0),
  );
  const closedCreditVolume = roundCurrency(
    leads.reduce((sum, l) => sum + (l.stage === 'fechado' ? l.creditAmount : 0), 0),
  );
  const pendingInvoicesAmount = roundCurrency(
    invoices.reduce((sum, inv) => sum + (inv.status === 'pago' ? 0 : inv.amount), 0),
  );
  const paidInvoicesAmount = roundCurrency(
    invoices.reduce((sum, inv) => sum + (inv.status === 'pago' ? inv.amount : 0), 0),
  );

  return {
    totalLeads,
    activeAiCount,
    pipelineCreditVolume,
    closedCreditVolume,
    pendingInvoicesAmount,
    paidInvoicesAmount,
  };
}

export const LEAD_STAGE_ORDER: readonly LeadStage[] = [
  'novo',
  'qualificado',
  'simulacao',
  'proposta',
  'fechado',
];

const DEFAULT_STAGE_LABELS: Record<LeadStage, string> = {
  novo: 'Novo',
  qualificado: 'Qualificado',
  simulacao: 'Orçamento',
  proposta: 'Proposta',
  fechado: 'Fechado',
};

export interface FunnelStagePoint {
  stage: LeadStage;
  label: string;
  order: number;
  currentCount: number;
  reachedCount: number;
  conversionFromTopPercent: number;
  stepConversionPercent: number;
  dropOffCount: number;
  stageVolumeBRL: number;
  cumulativeVolumeBRL: number;
}

export interface FunnelConversionSummary {
  stages: FunnelStagePoint[];
  totalLeads: number;
  closedLeads: number;
  overallConversionPercent: number;
  qualifiedRatePercent: number;
  avgTicketBRL: number;
  bottleneckStage: {
    stage: LeadStage;
    label: string;
    dropOffCount: number;
    stepConversionPercent: number;
  } | null;
}

function roundPercent(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.round((numerator / denominator) * 1000) / 10;
}

export function computeFunnelConversionStats(
  leads: Lead[],
  stageLabels: Record<LeadStage, string> = DEFAULT_STAGE_LABELS,
): FunnelConversionSummary {
  const totalLeads = leads.length;
  const stageIndexMap = new Map<LeadStage, number>(
    LEAD_STAGE_ORDER.map((stage, idx) => [stage, idx]),
  );

  const currentCounts = new Array<number>(LEAD_STAGE_ORDER.length).fill(0);
  const stageVolumes = new Array<number>(LEAD_STAGE_ORDER.length).fill(0);

  let totalVolume = 0;
  for (const lead of leads) {
    const idx = stageIndexMap.get(lead.stage) ?? 0;
    currentCounts[idx] += 1;
    const amount = Number.isFinite(lead.creditAmount) && lead.creditAmount > 0 ? lead.creditAmount : 0;
    stageVolumes[idx] += amount;
    totalVolume += amount;
  }

  // Cumulative leads and volume that reached at least stage i
  const reachedCounts = new Array<number>(LEAD_STAGE_ORDER.length).fill(0);
  const cumulativeVolumes = new Array<number>(LEAD_STAGE_ORDER.length).fill(0);
  let runningCount = 0;
  let runningVolume = 0;
  for (let i = LEAD_STAGE_ORDER.length - 1; i >= 0; i -= 1) {
    runningCount += currentCounts[i];
    runningVolume += stageVolumes[i];
    reachedCounts[i] = runningCount;
    cumulativeVolumes[i] = roundCurrency(runningVolume);
  }

  const stages: FunnelStagePoint[] = LEAD_STAGE_ORDER.map((stage, idx) => {
    const reached = reachedCounts[idx];
    const prevReached = idx === 0 ? reached : reachedCounts[idx - 1];
    const dropOffCount = idx === 0 ? 0 : Math.max(0, prevReached - reached);
    const stepConversionPercent =
      idx === 0
        ? totalLeads > 0
          ? 100
          : 0
        : roundPercent(reached, prevReached);

    return {
      stage,
      label: stageLabels[stage] ?? DEFAULT_STAGE_LABELS[stage],
      order: idx + 1,
      currentCount: currentCounts[idx],
      reachedCount: reached,
      conversionFromTopPercent: roundPercent(reached, totalLeads),
      stepConversionPercent,
      dropOffCount,
      stageVolumeBRL: roundCurrency(stageVolumes[idx]),
      cumulativeVolumeBRL: cumulativeVolumes[idx],
    };
  });

  const closedLeads = currentCounts[LEAD_STAGE_ORDER.length - 1] ?? 0;
  const qualifiedReached = reachedCounts[1] ?? 0;

  let bottleneckStage: FunnelConversionSummary['bottleneckStage'] = null;
  if (totalLeads > 0) {
    for (let i = 1; i < stages.length; i += 1) {
      const point = stages[i];
      if (point.dropOffCount <= 0) continue;
      if (
        !bottleneckStage ||
        point.dropOffCount > bottleneckStage.dropOffCount ||
        (point.dropOffCount === bottleneckStage.dropOffCount &&
          point.stepConversionPercent < bottleneckStage.stepConversionPercent)
      ) {
        bottleneckStage = {
          stage: point.stage,
          label: point.label,
          dropOffCount: point.dropOffCount,
          stepConversionPercent: point.stepConversionPercent,
        };
      }
    }
  }

  return {
    stages,
    totalLeads,
    closedLeads,
    overallConversionPercent: roundPercent(closedLeads, totalLeads),
    qualifiedRatePercent: roundPercent(qualifiedReached, totalLeads),
    avgTicketBRL: totalLeads > 0 ? roundCurrency(totalVolume / totalLeads) : 0,
    bottleneckStage,
  };
}

export interface FunnelLeadsFilterOptions {
  query?: string;
  category?: string;
  aiMode?: 'todos' | 'ia_ativa' | 'humano';
  onlyWithValue?: boolean;
}

export interface FunnelHealthInsight {
  openPipelineBRL: number;
  closedVolumeBRL: number;
  avgClosedTicketBRL: number;
  totalVolumeBRL: number;
  activeStagesCount: number;
}

function normalizeFunnelSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function extractFunnelCategories(leads: Lead[]): string[] {
  const seen = new Set<string>();
  for (const lead of leads) {
    const cat = lead.category?.trim();
    if (cat) seen.add(cat);
  }
  return Array.from(seen).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

export function filterLeadsForFunnel(
  leads: Lead[],
  options: FunnelLeadsFilterOptions = {},
): Lead[] {
  const query = normalizeFunnelSearch(options.query ?? '');
  const category = options.category?.trim() || 'todas';
  const aiMode = options.aiMode ?? 'todos';
  const onlyWithValue = Boolean(options.onlyWithValue);

  return leads.filter((lead) => {
    if (category !== 'todas' && lead.category !== category) return false;
    if (aiMode === 'ia_ativa' && lead.aiPaused) return false;
    if (aiMode === 'humano' && !lead.aiPaused) return false;
    if (onlyWithValue && !(Number.isFinite(lead.creditAmount) && lead.creditAmount > 0)) {
      return false;
    }
    if (!query) return true;
    const haystack = normalizeFunnelSearch(
      [
        lead.name,
        lead.phone,
        lead.category,
        lead.assignee ?? '',
        lead.notes ?? '',
        ...(lead.tags ?? []),
      ].join(' '),
    );
    return haystack.includes(query);
  });
}

export function computeFunnelHealthInsight(
  summary: FunnelConversionSummary,
): FunnelHealthInsight {
  let openPipelineBRL = 0;
  let closedVolumeBRL = 0;
  let activeStagesCount = 0;

  for (const point of summary.stages) {
    if (point.currentCount > 0) activeStagesCount += 1;
    if (point.stage === 'fechado') {
      closedVolumeBRL += point.stageVolumeBRL;
    } else {
      openPipelineBRL += point.stageVolumeBRL;
    }
  }

  return {
    openPipelineBRL: roundCurrency(openPipelineBRL),
    closedVolumeBRL: roundCurrency(closedVolumeBRL),
    avgClosedTicketBRL:
      summary.closedLeads > 0 ? roundCurrency(closedVolumeBRL / summary.closedLeads) : 0,
    totalVolumeBRL: roundCurrency(openPipelineBRL + closedVolumeBRL),
    activeStagesCount,
  };
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildProposalCardSvg(params: {
  companyName: string;
  nicheName: string;
  customerName: string;
  categoryLabel: string;
  simulation: SimulationResult;
}): string {
  const { companyName, nicheName, customerName, categoryLabel, simulation } = params;
  const isConsorcio = simulation.mode === 'consorcio';

  const label1 = isConsorcio ? 'Carta de Crédito' : 'Valor da Proposta';
  const label2 = isConsorcio ? 'Parcela Integral' : `Parcela (${simulation.termMonths}x)`;
  const label3 = isConsorcio ? 'Meia Parcela (até contemplação)' : 'À vista no PIX (10% off)';
  const label4 = isConsorcio ? 'Carta Líquida (após embutido)' : 'Saldo após sinal/entrada';
  const line5 = isConsorcio
    ? `Lance Total: ${formatBRL(simulation.totalBidValue)} (Embutido ${formatBRL(simulation.embeddedBidValue)} + Próprio ${formatBRL(simulation.ownResourceBidValue)})`
    : `Entrada / Sinal: ${formatBRL(simulation.totalBidValue)} · Parcela saldo: ${formatBRL(simulation.postBidInstallment)}`;
  const line6 = isConsorcio
    ? `Parcela estimada pós-lance: ${formatBRL(simulation.postBidInstallment)} · Taxa total ${simulation.totalRatePercent}%`
    : `Total com condições aplicadas: ${formatBRL(simulation.totalPayable)} · Segmento ${nicheName}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="560" viewBox="0 0 960 560">
  <rect width="960" height="560" fill="#F8FAFC"/>
  <rect x="32" y="32" width="896" height="496" rx="16" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
  <rect x="32" y="32" width="896" height="104" rx="16" fill="#065F46"/>
  <rect x="32" y="110" width="896" height="26" fill="#065F46"/>
  <text x="72" y="80" font-family="DejaVu Sans, Arial, sans-serif" font-size="26" font-weight="700" fill="#FFFFFF">${escapeXml(companyName)} — Proposta Comercial</text>
  <text x="72" y="112" font-family="DejaVu Sans, Arial, sans-serif" font-size="16" fill="#D1FAE5">${escapeXml(customerName)} · ${escapeXml(categoryLabel)} · ${simulation.termMonths}x</text>

  <text x="72" y="192" font-family="DejaVu Sans, Arial, sans-serif" font-size="15" fill="#64748B">${escapeXml(label1)}</text>
  <text x="72" y="236" font-family="DejaVu Sans, Arial, sans-serif" font-size="40" font-weight="700" fill="#0F172A">${escapeXml(formatBRL(simulation.creditAmount))}</text>

  <text x="520" y="192" font-family="DejaVu Sans, Arial, sans-serif" font-size="15" fill="#64748B">${escapeXml(label2)}</text>
  <text x="520" y="236" font-family="DejaVu Sans, Arial, sans-serif" font-size="34" font-weight="700" fill="#047857">${escapeXml(formatBRL(simulation.fullInstallment))}</text>

  <line x1="72" y1="270" x2="888" y2="270" stroke="#E2E8F0" stroke-width="1.5"/>

  <text x="72" y="316" font-family="DejaVu Sans, Arial, sans-serif" font-size="15" fill="#64748B">${escapeXml(label3)}</text>
  <text x="72" y="348" font-family="DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="700" fill="#0F172A">${escapeXml(formatBRL(simulation.halfInstallment))}</text>

  <text x="520" y="316" font-family="DejaVu Sans, Arial, sans-serif" font-size="15" fill="#64748B">${escapeXml(label4)}</text>
  <text x="520" y="348" font-family="DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="700" fill="#047857">${escapeXml(formatBRL(simulation.netCreditLetter))}</text>

  <line x1="72" y1="382" x2="888" y2="382" stroke="#E2E8F0" stroke-width="1.5"/>

  <text x="72" y="424" font-family="DejaVu Sans, Arial, sans-serif" font-size="15" fill="#64748B">${escapeXml(line5)}</text>
  <text x="72" y="458" font-family="DejaVu Sans, Arial, sans-serif" font-size="15" fill="#64748B">${escapeXml(line6)}</text>
  <text x="72" y="498" font-family="DejaVu Sans, Arial, sans-serif" font-size="13" fill="#94A3B8">Proposta gerada via WhatsApp IA · Válida por 7 dias.</text>
</svg>`;
}
