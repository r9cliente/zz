import { formatBRL, type Lead, type LeadStage } from './consortium.js';
import type { BotCommandLogEntry } from './whatsappBotMode.js';
import type { TeamOpsMetricsResponse } from './teamOps.js';
import { escapeIntegrationCsvCell } from './integrationsHardening.js';

export type InboxQueueFilter = 'todas' | 'aguardando' | 'humano' | 'ia_ativa' | 'sem_responsavel';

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
    if (queue === 'sem_responsavel' && Boolean(lead.assignee?.trim())) return false;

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
  let sem_responsavel = 0;
  for (const lead of leads) {
    if (isLeadWaitingReply(lead)) aguardando += 1;
    if (lead.aiPaused) humano += 1;
    else ia_ativa += 1;
    if (!lead.assignee?.trim()) sem_responsavel += 1;
  }
  return {
    todas: leads.length,
    aguardando,
    humano,
    ia_ativa,
    sem_responsavel,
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

export function computeFutureDateInputValue(daysAhead = 3, baseDate: Date = new Date()): string {
  const target = new Date(baseDate.getTime());
  target.setDate(target.getDate() + Math.max(0, Math.round(daysAhead)));
  const yyyy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const dd = String(target.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export type CopilotRequestMode = 'suggest_reply' | 'summarize' | 'improve_draft';

export interface ValidatedCopilotRequest {
  mode: CopilotRequestMode;
  draft: string;
}

export function validateCopilotRequestInput(
  raw: Record<string, unknown>,
): { ok: true; value: ValidatedCopilotRequest } | { ok: false; error: string } {
  const rawMode = raw.mode === undefined ? 'suggest_reply' : raw.mode;
  if (rawMode !== 'suggest_reply' && rawMode !== 'summarize' && rawMode !== 'improve_draft') {
    return {
      ok: false,
      error: 'Modo de copiloto inválido. Use suggest_reply, summarize ou improve_draft.',
    };
  }
  const draftRaw = raw.draft === undefined || raw.draft === null ? '' : raw.draft;
  if (typeof draftRaw !== 'string') {
    return { ok: false, error: 'O rascunho informado é inválido.' };
  }
  const cleanDraft = draftRaw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  if (cleanDraft.length > 1500) {
    return { ok: false, error: 'O rascunho excede o limite de 1.500 caracteres.' };
  }
  return { ok: true, value: { mode: rawMode, draft: cleanDraft } };
}

/**
 * Allows only safe URL schemes for chat media attachments (images/audio).
 */
export function sanitizeMediaUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  if (trimmed.startsWith('blob:')) return trimmed;
  if (/^data:(image|audio)\/[a-zA-Z0-9.+-]+;base64,/i.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Builds a clean, safe filename slug for transcript and CSV downloads.
 */
export function sanitizeTranscriptFilename(name: string, ext: 'txt' | 'csv' = 'txt', dateStr?: string): string {
  const slug =
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'conversa';
  const datePart = (dateStr ?? new Date().toISOString().slice(0, 10)).replace(/[^0-9-]/g, '').slice(0, 10);
  return `chat-${slug}-${datePart}.${ext}`;
}

export function exportConversationMessagesToCsv(params: {
  lead: Lead;
  categoryLabel: string;
  stageLabel: string;
  includeInternalNotes?: boolean;
}): string {
  const { lead, categoryLabel, stageLabel, includeInternalNotes = true } = params;
  const headers = [
    'Lead',
    'Telefone',
    'Categoria',
    'Etapa',
    'Responsavel',
    'Horario',
    'Autor',
    'Tipo',
    'Nota_Interna',
    'Entregue_WhatsApp',
    'Conteudo',
    'Transcricao',
  ];
  const rows = lead.messages
    .filter((m) => includeInternalNotes || !m.isInternalNote)
    .map((m) => {
      const author = m.isInternalNote
        ? `Nota Interna (${m.authorName ?? 'Equipe'})`
        : m.sender === 'cliente'
          ? lead.name
          : m.sender === 'ia'
            ? 'Assistente IA'
            : 'Atendente';
      return [
        lead.name,
        lead.phone,
        categoryLabel,
        stageLabel,
        lead.assignee ?? '',
        m.timestamp,
        author,
        m.mediaType ?? 'text',
        m.isInternalNote ? 'Sim' : 'Nao',
        m.whatsappDelivered ? 'Sim' : 'Nao',
        m.text ?? '',
        m.transcript ?? '',
      ]
        .map(escapeIntegrationCsvCell)
        .join(',');
    });
  return `\uFEFF${[headers.map(escapeIntegrationCsvCell).join(','), ...rows].join('\n')}`;
}

export function exportTeamOpsMetricsToCsv(
  metrics: TeamOpsMetricsResponse,
  stageLabels: Record<LeadStage, string>,
): string {
  const headers = [
    'Secao',
    'Nome',
    'Abertos',
    'Aguardando',
    'Alertas_SLA',
    'Fechados',
    'Perdidos',
    'Pipeline_BRL',
    'Ganho_BRL',
    'Conversao_Pct',
  ];
  const assigneeRows = metrics.assignees.map((row) =>
    [
      'Responsavel',
      row.assignee,
      row.openLeads,
      row.waitingReply,
      row.slaBreaches,
      row.closedLeads,
      row.lostLeads,
      row.pipelineBRL.toFixed(2),
      row.wonBRL.toFixed(2),
      `${row.conversionRate}%`,
    ]
      .map(escapeIntegrationCsvCell)
      .join(','),
  );
  const stageRows = metrics.stageConversion.map((st) =>
    [
      'Etapa',
      stageLabels[st.stage] ?? st.stage,
      st.count,
      '',
      '',
      '',
      '',
      st.volumeBRL.toFixed(2),
      '',
      `${st.sharePercent}%`,
    ]
      .map(escapeIntegrationCsvCell)
      .join(','),
  );
  return `\uFEFF${[headers.map(escapeIntegrationCsvCell).join(','), ...assigneeRows, ...stageRows].join('\n')}`;
}

export function exportBotCommandHistoryToCsv(
  entries: readonly BotCommandLogEntry[],
  typeLabels: Record<BotCommandLogEntry['commandType'], string>,
): string {
  const headers = ['ID', 'Data_Hora', 'Comandante', 'Telefone', 'Tipo', 'Comando', 'Resumo_Aplicado'];
  const rows = entries.map((entry) =>
    [
      entry.id,
      entry.createdAt,
      entry.commanderLabel,
      entry.commanderPhone,
      typeLabels[entry.commandType] ?? entry.commandType,
      entry.rawText,
      entry.appliedSummary,
    ]
      .map(escapeIntegrationCsvCell)
      .join(','),
  );
  return `\uFEFF${[headers.map(escapeIntegrationCsvCell).join(','), ...rows].join('\n')}`;
}

export interface InboxSummaryMetrics {
  total: number;
  waiting: number;
  unassigned: number;
  human: number;
  aiActive: number;
  pipelineBRL: number;
}

export function computeInboxSummaryMetrics(leads: readonly Lead[]): InboxSummaryMetrics {
  let waiting = 0;
  let unassigned = 0;
  let human = 0;
  let aiActive = 0;
  let pipelineBRL = 0;
  for (const lead of leads) {
    if (isLeadWaitingReply(lead)) waiting += 1;
    if (!lead.assignee?.trim()) unassigned += 1;
    if (lead.aiPaused) human += 1;
    else aiActive += 1;
    pipelineBRL += Number.isFinite(lead.creditAmount) ? lead.creditAmount : 0;
  }
  return {
    total: leads.length,
    waiting,
    unassigned,
    human,
    aiActive,
    pipelineBRL: Math.round(pipelineBRL * 100) / 100,
  };
}

/**
 * Computes up to 2 uppercase initials for a lead avatar (e.g. "Larissa Gomes" -> "LG").
 */
export function getLeadInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((p) => p.length > 0 && /[A-Za-zÀ-ÿ0-9]/.test(p));
  if (parts.length === 0) return 'C';
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Deterministic palette index (0..5) for lead avatar tinting.
 */
export function getLeadAvatarToneIndex(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash % 6;
}

/**
 * Builds a strictly sanitized https://wa.me/ URL using only phone digits (8..15 digits).
 * Returns null if the phone number is invalid.
 */
export function buildWhatsAppWebUrl(phone: string, prefillText?: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 15) return null;
  const base = `https://wa.me/${digits}`;
  const cleanText = (prefillText ?? '').trim().slice(0, 500);
  if (!cleanText) return base;
  return `${base}?text=${encodeURIComponent(cleanText)}`;
}

/**
 * Returns true when two adjacent non-note messages belong to the same sender,
 * allowing cleaner grouped chat bubble spacing and suppressing repeated headers.
 */
export function isConsecutiveSameSender(
  prev: { sender: 'cliente' | 'ia' | 'corretor'; isInternalNote?: boolean; timestamp?: string } | null | undefined,
  curr: { sender: 'cliente' | 'ia' | 'corretor'; isInternalNote?: boolean; timestamp?: string },
): boolean {
  if (!prev) return false;
  if (prev.isInternalNote || curr.isInternalNote) return false;
  return prev.sender === curr.sender;
}

/**
 * Formats BRL compactly for tight queue metric summaries (e.g. R$ 5,7 mil or R$ 1,2 mi).
 */
export function formatCompactBRL(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  if (Math.abs(safe) >= 1_000_000) {
    return `R$ ${(safe / 1_000_000).toFixed(1).replace('.', ',')} mi`;
  }
  if (Math.abs(safe) >= 100_000) {
    return `R$ ${Math.round(safe / 1_000)} mil`;
  }
  return formatBRL(safe).replace(/,00$/, '');
}

