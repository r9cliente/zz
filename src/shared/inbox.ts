import { formatBRL, type Lead, type LeadStage } from './consortium.js';

export type InboxQueueFilter = 'todas' | 'aguardando' | 'humano' | 'ia_ativa';

export interface CollaboratorSnippet {
  id: string;
  title: string;
  shortcut: string;
  template: string;
}

export const COLLABORATOR_DEFAULT_TAGS = [
  'Urgente',
  'VIP',
  'Retorno hoje',
  'Aguardando doc',
  'Pronto p/ fechar',
] as const;

export const COLLABORATOR_SNIPPETS: CollaboratorSnippet[] = [
  {
    id: 'snip-boas-vindas',
    title: 'Assumir atendimento',
    shortcut: '/assumir',
    template:
      'Olá {{nome}}! Aqui é da equipe de atendimento especializado. Assumi seu atendimento para agilizar sua condição em {{categoria}} ({{valor}}). Como posso te ajudar agora?',
  },
  {
    id: 'snip-followup',
    title: 'Follow-up consultivo',
    shortcut: '/retorno',
    template:
      'Oi {{nome}}, tudo bem? Passando para saber se ficou alguma dúvida sobre a proposta de {{valor}} ({{categoria}}). Se quiser, posso ajustar as condições ainda hoje.',
  },
  {
    id: 'snip-fechamento',
    title: 'Avançar fechamento',
    shortcut: '/fechar',
    template:
      'Perfeito {{nome}}! Para garantirmos sua condição de {{valor}} em {{categoria}}, posso gerar agora mesmo o link de pagamento PIX com confirmação instantânea?',
  },
  {
    id: 'snip-docs',
    title: 'Solicitar documentos',
    shortcut: '/docs',
    template:
      'Ótimo, {{nome}}! Para dar sequência no seu processo, pode me enviar por aqui mesmo uma foto do RG/CNH e comprovante de residência atualizado?',
  },
];

export function isLeadWaitingReply(lead: Lead): boolean {
  const customerFacing = lead.messages.filter((m) => !m.isInternalNote);
  if (customerFacing.length === 0) return false;
  return customerFacing[customerFacing.length - 1].sender === 'cliente';
}

export function filterInboxLeads(
  leads: Lead[],
  search: string,
  queue: InboxQueueFilter,
): Lead[] {
  const q = search.trim().toLowerCase();
  return leads.filter((lead) => {
    if (queue === 'aguardando' && !isLeadWaitingReply(lead)) return false;
    if (queue === 'humano' && !lead.aiPaused) return false;
    if (queue === 'ia_ativa' && lead.aiPaused) return false;

    if (!q) return true;
    const inName = lead.name.toLowerCase().includes(q);
    const inPhone = lead.phone.toLowerCase().includes(q);
    const inAssignee = (lead.assignee ?? '').toLowerCase().includes(q);
    const inTags = (lead.tags ?? []).some((t) => t.toLowerCase().includes(q));
    const inMessages = lead.messages.some((m) => m.text.toLowerCase().includes(q));
    return inName || inPhone || inAssignee || inTags || inMessages;
  });
}

export function computeInboxQueueCounts(leads: Lead[]): Record<InboxQueueFilter, number> {
  let aguardando = 0;
  let humano = 0;
  let ia_ativa = 0;
  for (const lead of leads) {
    if (isLeadWaitingReply(lead)) aguardando += 1;
    if (lead.aiPaused) humano += 1;
    else ia_ativa += 1;
  }
  return {
    todas: leads.length,
    aguardando,
    humano,
    ia_ativa,
  };
}

export function interpolateCollaboratorTemplate(
  template: string,
  lead: Lead,
  categoryLabel: string,
  stageLabel: string,
): string {
  const firstName = lead.name.trim().split(/\s+/)[0] || lead.name;
  return template
    .replace(/\{\{nome\}\}/gi, firstName)
    .replace(/\{\{nome_completo\}\}/gi, lead.name)
    .replace(/\{\{valor\}\}/gi, formatBRL(lead.creditAmount))
    .replace(/\{\{categoria\}\}/gi, categoryLabel)
    .replace(/\{\{etapa\}\}/gi, stageLabel)
    .replace(/\{\{prazo\}\}/gi, `${lead.termMonths}x`);
}

export function buildFallbackCopilotResult(params: {
  mode: 'suggest_reply' | 'summarize' | 'improve_draft';
  lead: Lead;
  categoryLabel: string;
  stageLabel: string;
  draft?: string;
  topProduct?: { name: string; priceBRL: number } | null;
}): string {
  const { mode, lead, categoryLabel, stageLabel, draft, topProduct } = params;
  const firstName = lead.name.trim().split(/\s+/)[0] || lead.name;
  const customerMsgs = lead.messages.filter((m) => m.sender === 'cliente' && !m.isInternalNote);
  const lastClientText = customerMsgs[customerMsgs.length - 1]?.text ?? '';

  if (mode === 'summarize') {
    const bullets = [
      `• Interesse principal: ${lead.name} busca ${categoryLabel} no valor de ${formatBRL(lead.creditAmount)} (${lead.termMonths}x), atualmente na etapa "${stageLabel}".`,
      lastClientText
        ? `• Última solicitação do cliente: "${lastClientText.slice(0, 140)}${lastClientText.length > 140 ? '…' : ''}".`
        : `• Contexto: ${lead.notes || 'Sem observações adicionais registradas.'}`,
      topProduct
        ? `• Próximo passo sugerido: oferecer item #1 do catálogo (${topProduct.name} · ${formatBRL(topProduct.priceBRL)}) e enviar cobrança PIX para fechamento.`
        : `• Próximo passo sugerido: validar condições de pagamento e avançar o lead para a próxima etapa do funil.`,
    ];
    return bullets.join('\n');
  }

  if (mode === 'improve_draft' && draft?.trim()) {
    const clean = draft.trim().replace(/\s+/g, ' ');
    const capitalized = clean.charAt(0).toUpperCase() + clean.slice(1);
    const punctuated = /[.!?]$/.test(capitalized) ? capitalized : `${capitalized}.`;
    return `Olá ${firstName}! ${punctuated} Qualquer dúvida, fico à disposição para finalizarmos agora mesmo.`;
  }

  if (topProduct) {
    return `Olá ${firstName}! Analisei seu interesse em ${categoryLabel} (${formatBRL(lead.creditAmount)}). Como opção principal hoje temos ${topProduct.name} por ${formatBRL(topProduct.priceBRL)}. Posso te enviar a simulação detalhada ou o PIX de adesão agora?`;
  }

  return `Olá ${firstName}! Vi seu interesse em ${categoryLabel} (${formatBRL(lead.creditAmount)} em ${lead.termMonths}x). Posso preparar agora as melhores condições personalizadas para avançarmos na etapa de ${stageLabel}?`;
}

export function sanitizeLeadTags(rawTags: unknown): string[] {
  if (!Array.isArray(rawTags)) return [];
  const unique = new Set<string>();
  for (const item of rawTags) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().slice(0, 32);
    if (clean) unique.add(clean);
    if (unique.size >= 8) break;
  }
  return Array.from(unique);
}

export function formatStageTransitionNote(
  leadName: string,
  stage: LeadStage,
  stageLabels: Record<LeadStage, string>,
): string {
  return `${leadName} movido para "${stageLabels[stage] ?? stage}".`;
}

export type ChatEntranceVariant = 'incoming' | 'outgoing' | 'internal';

export interface MessageEntranceSpec {
  messageId: string;
  variant: ChatEntranceVariant;
  delayMs: number;
}

export interface ChatScrollMetrics {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
}

/**
 * Classifies which directional entrance animation a CRM chat message should play.
 */
export function getMessageEntranceVariant(msg: {
  sender: 'cliente' | 'ia' | 'corretor';
  isInternalNote?: boolean;
}): ChatEntranceVariant {
  if (msg.isInternalNote) return 'internal';
  return msg.sender === 'cliente' ? 'incoming' : 'outgoing';
}

/**
 * Diffs the active lead's current message IDs against previously seen IDs for
 * the same lead so only genuinely newly appended messages receive entrance
 * animations (never replaying animations when switching leads or on unrelated re-renders).
 */
export function computeNewMessageEntrances(params: {
  previousLeadId: string | null;
  currentLeadId: string | null;
  previousMessageIds: readonly string[];
  currentMessages: ReadonlyArray<{
    id: string;
    sender: 'cliente' | 'ia' | 'corretor';
    isInternalNote?: boolean;
  }>;
  staggerStepMs?: number;
  maxDelayMs?: number;
}): MessageEntranceSpec[] {
  const {
    previousLeadId,
    currentLeadId,
    previousMessageIds,
    currentMessages,
    staggerStepMs = 85,
    maxDelayMs = 240,
  } = params;

  if (!currentLeadId || previousLeadId !== currentLeadId) {
    return [];
  }

  const seen = new Set(previousMessageIds);
  const arrivals: MessageEntranceSpec[] = [];

  for (const msg of currentMessages) {
    if (!seen.has(msg.id)) {
      const index = arrivals.length;
      arrivals.push({
        messageId: msg.id,
        variant: getMessageEntranceVariant(msg),
        delayMs: Math.min(index * staggerStepMs, maxDelayMs),
      });
    }
  }

  return arrivals;
}

/**
 * Determines whether the chat viewport is close enough to the bottom to
 * smoothly auto-scroll when a new message arrives, avoiding yanking an
 * operator who scrolled up to read earlier conversation context.
 */
export function isThreadNearBottom(
  metrics: ChatScrollMetrics,
  thresholdPx = 120,
): boolean {
  const distanceFromBottom = metrics.scrollHeight - metrics.scrollTop - metrics.clientHeight;
  return distanceFromBottom <= Math.max(0, thresholdPx);
}

