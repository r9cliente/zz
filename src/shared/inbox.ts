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
  const qDigits = q.replace(/\D/g, '');
  return leads.filter((lead) => {
    if (queue === 'aguardando' && !isLeadWaitingReply(lead)) return false;
    if (queue === 'humano' && !lead.aiPaused) return false;
    if (queue === 'ia_ativa' && lead.aiPaused) return false;

    if (!q) return true;
    const inName = lead.name.toLowerCase().includes(q);
    const inPhone =
      lead.phone.toLowerCase().includes(q) ||
      (qDigits.length >= 2 && lead.phone.replace(/\D/g, '').includes(qDigits));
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

export type ThreadMessageFilter = 'todas' | 'midia' | 'notas' | 'cliente';

export interface SlashCommandSuggestion {
  id: string;
  shortcut: string;
  title: string;
  preview: string;
  resolvedText: string;
}

export function filterThreadMessages<
  T extends {
    sender: 'cliente' | 'ia' | 'corretor';
    text: string;
    mediaType?: string;
    transcript?: string;
    isInternalNote?: boolean;
    authorName?: string;
  },
>(messages: readonly T[], search: string, filter: ThreadMessageFilter): T[] {
  const q = search.trim().toLowerCase();
  return messages.filter((msg) => {
    if (filter === 'notas' && !msg.isInternalNote) return false;
    if (filter === 'midia' && (!msg.mediaType || msg.mediaType === 'text')) return false;
    if (filter === 'cliente' && (msg.isInternalNote || msg.sender !== 'cliente')) return false;

    if (!q) return true;
    const inText = msg.text.toLowerCase().includes(q);
    const inTranscript = (msg.transcript ?? '').toLowerCase().includes(q);
    const inAuthor = (msg.authorName ?? '').toLowerCase().includes(q);
    return inText || inTranscript || inAuthor;
  });
}

export function matchSlashCommands(params: {
  draft: string;
  snippets: readonly CollaboratorSnippet[];
  quickReplies: readonly string[];
  lead: Lead;
  categoryLabel: string;
  stageLabel: string;
}): SlashCommandSuggestion[] {
  const trimmed = params.draft.trimStart();
  if (!trimmed.startsWith('/')) return [];
  const firstToken = trimmed.split(/\s+/)[0].toLowerCase();
  if (trimmed.includes('\n') || (trimmed.includes(' ') && firstToken.length > 1)) {
    return [];
  }

  const query = firstToken.slice(1);
  const allCommands: SlashCommandSuggestion[] = [
    ...params.snippets.map((snippet) => {
      const resolved = interpolateCollaboratorTemplate(
        snippet.template,
        params.lead,
        params.categoryLabel,
        params.stageLabel,
      );
      return {
        id: snippet.id,
        shortcut: snippet.shortcut,
        title: snippet.title,
        preview: resolved.slice(0, 90) + (resolved.length > 90 ? '…' : ''),
        resolvedText: resolved,
      };
    }),
    ...params.quickReplies.slice(0, 4).map((qr, idx) => {
      const resolved = interpolateCollaboratorTemplate(
        qr,
        params.lead,
        params.categoryLabel,
        params.stageLabel,
      );
      return {
        id: `niche-qr-${idx}`,
        shortcut: `/rapida${idx + 1}`,
        title: `Resposta rápida ${idx + 1}`,
        preview: resolved.slice(0, 90) + (resolved.length > 90 ? '…' : ''),
        resolvedText: resolved,
      };
    }),
  ];

  if (!query) return allCommands;
  return allCommands.filter(
    (cmd) =>
      cmd.shortcut.toLowerCase().includes(query) ||
      cmd.title.toLowerCase().includes(query),
  );
}

export function formatQuotedReplyPreview(
  msg: { sender: 'cliente' | 'ia' | 'corretor'; text: string; transcript?: string; isInternalNote?: boolean },
  leadName: string,
): { authorLabel: string; snippet: string } {
  const authorLabel = msg.isInternalNote
    ? 'Nota interna'
    : msg.sender === 'cliente'
      ? leadName
      : msg.sender === 'ia'
        ? 'Assistente IA'
        : 'Atendente';
  const raw = (msg.text || msg.transcript || '').replace(/\s+/g, ' ').trim();
  const snippet = raw.length > 110 ? `${raw.slice(0, 107)}…` : raw || 'Mensagem de mídia';
  return { authorLabel, snippet };
}

export function composeMessageWithQuote(
  quote: { authorLabel: string; snippet: string } | null,
  bodyText: string,
): string {
  const cleanBody = bodyText.trim();
  if (!quote) return cleanBody;
  if (!cleanBody) return '';
  return `> ${quote.authorLabel}: "${quote.snippet}"\n\n${cleanBody}`;
}

export function formatConversationTranscript(params: {
  lead: Lead;
  categoryLabel: string;
  stageLabel: string;
  includeInternalNotes?: boolean;
}): string {
  const { lead, categoryLabel, stageLabel, includeInternalNotes = true } = params;
  const header = [
    `Conversa: ${lead.name} (${lead.phone})`,
    `Categoria: ${categoryLabel} | Valor: ${formatBRL(lead.creditAmount)} | Etapa: ${stageLabel}`,
    lead.assignee ? `Responsável: ${lead.assignee}` : null,
    `Exportado em: ${new Date().toLocaleString('pt-BR')}`,
    '----------------------------------------',
  ]
    .filter(Boolean)
    .join('\n');

  const lines = lead.messages
    .filter((m) => includeInternalNotes || !m.isInternalNote)
    .map((m) => {
      const author = m.isInternalNote
        ? `Nota Interna (${m.authorName ?? 'Equipe'})`
        : m.sender === 'cliente'
          ? lead.name
          : m.sender === 'ia'
            ? 'Assistente IA'
            : 'Atendente';
      const mediaTag = m.mediaType && m.mediaType !== 'text' ? ` [${m.mediaType.toUpperCase()}]` : '';
      const body = m.text || m.transcript || '';
      return `[${m.timestamp}] ${author}${mediaTag}: ${body}`;
    });

  return `${header}\n${lines.join('\n')}`;
}

export function computeFollowUpPresetIso(
  preset: '2h' | 'amanha_9h' | '3d',
  baseDate: Date = new Date(),
): string {
  const target = new Date(baseDate.getTime());
  if (preset === '2h') {
    target.setHours(target.getHours() + 2, 0, 0, 0);
  } else if (preset === 'amanha_9h') {
    target.setDate(target.getDate() + 1);
    target.setHours(9, 0, 0, 0);
  } else {
    target.setDate(target.getDate() + 3);
    target.setHours(10, 0, 0, 0);
  }

  const yyyy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const dd = String(target.getDate()).padStart(2, '0');
  const hh = String(target.getHours()).padStart(2, '0');
  const min = String(target.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}


