export type SupportTicketStatus =
  | 'aberto'
  | 'em_atendimento'
  | 'aguardando_cliente'
  | 'escalado'
  | 'resolvido';

export type SupportTicketPriority = 'baixa' | 'media' | 'alta' | 'urgente';

export type SupportTicketCategory =
  | 'whatsapp'
  | 'ia_bot'
  | 'billing'
  | 'webhook_api'
  | 'instalador'
  | 'onboarding'
  | 'outros';

export type SupportTicketChannel = 'whatsapp' | 'email' | 'chat_interno' | 'telefone';

export type SupportShiftStatus = 'online' | 'pausa' | 'offline';

export type SupportMessageAuthorType = 'cliente' | 'colaborador' | 'nota_interna' | 'sistema';

export interface SupportTicketMessage {
  id: string;
  authorType: SupportMessageAuthorType;
  authorName: string;
  authorId?: string;
  body: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  code: string;
  subject: string;
  tenantName: string;
  contactName: string;
  channel: SupportTicketChannel;
  category: SupportTicketCategory;
  priority: SupportTicketPriority;
  status: SupportTicketStatus;
  assignedCollaboratorId: string | null;
  assignedCollaboratorName: string | null;
  slaMinutesLimit: number;
  createdAt: string;
  firstRespondedAt?: string;
  resolvedAt?: string;
  updatedAt: string;
  csatRating?: number;
  xpAwardedOnResolve?: number;
  messages: SupportTicketMessage[];
}

export interface SupportMacro {
  id: string;
  title: string;
  category: SupportTicketCategory;
  body: string;
}

export interface SupportShiftRecord {
  collaboratorId: string;
  status: SupportShiftStatus;
  updatedAt: string;
}

export interface TicketSlaEvaluation {
  minutesElapsed: number;
  minutesRemaining: number;
  state: 'ok' | 'atencao' | 'estourado' | 'cumprido';
  label: string;
}

export type TicketQueueFilter = 'todos' | 'meus' | 'sem_dono' | 'risco_sla' | 'resolvidos';

export interface TicketQueueMetrics {
  totalOpen: number;
  mineOpen: number;
  unassignedOpen: number;
  slaRiskCount: number;
  escalatedCount: number;
  resolvedCount: number;
}

export const SUPPORT_TICKET_STATUSES: SupportTicketStatus[] = [
  'aberto',
  'em_atendimento',
  'aguardando_cliente',
  'escalado',
  'resolvido',
];

export const SUPPORT_TICKET_PRIORITIES: SupportTicketPriority[] = [
  'baixa',
  'media',
  'alta',
  'urgente',
];

export const SUPPORT_TICKET_CATEGORIES: SupportTicketCategory[] = [
  'whatsapp',
  'ia_bot',
  'billing',
  'webhook_api',
  'instalador',
  'onboarding',
  'outros',
];

export const SUPPORT_TICKET_CHANNELS: SupportTicketChannel[] = [
  'whatsapp',
  'email',
  'chat_interno',
  'telefone',
];

export const TICKET_STATUS_LABELS: Record<SupportTicketStatus, string> = {
  aberto: 'Aberto',
  em_atendimento: 'Em atendimento',
  aguardando_cliente: 'Aguardando cliente',
  escalado: 'Escalado N3',
  resolvido: 'Resolvido',
};

export const TICKET_PRIORITY_LABELS: Record<SupportTicketPriority, string> = {
  baixa: 'Baixa',
  media: 'Média',
  alta: 'Alta',
  urgente: 'Urgente',
};

export const TICKET_CATEGORY_LABELS: Record<SupportTicketCategory, string> = {
  whatsapp: 'WhatsApp / QR',
  ia_bot: 'IA & Prompts',
  billing: 'Licença / Cobrança',
  webhook_api: 'Webhook / API',
  instalador: 'Instalador',
  onboarding: 'Onboarding',
  outros: 'Outros',
};

export const TICKET_CHANNEL_LABELS: Record<SupportTicketChannel, string> = {
  whatsapp: 'WhatsApp',
  email: 'E-mail',
  chat_interno: 'Chat',
  telefone: 'Telefone',
};

export const TICKET_SLA_MINUTES_BY_PRIORITY: Record<SupportTicketPriority, number> = {
  urgente: 20,
  alta: 45,
  media: 120,
  baixa: 240,
};

export const TICKET_XP_BY_PRIORITY: Record<SupportTicketPriority, number> = {
  baixa: 15,
  media: 25,
  alta: 40,
  urgente: 60,
};

export const DEFAULT_SUPPORT_MACROS: SupportMacro[] = [
  {
    id: 'macro-qr',
    title: 'Reconexão de QR Code WhatsApp',
    category: 'whatsapp',
    body: 'Olá! Para restabelecer a conexão do seu WhatsApp, acesse Sessões → Desconectar sessão antiga e gere um novo QR Code. Mantenha o celular conectado à internet e escaneie pelo menu Dispositivos conectados. Se persistir, nos avise com o print da tela.',
  },
  {
    id: 'macro-webhook',
    title: 'Validação de Webhook / Assinatura',
    category: 'webhook_api',
    body: 'Recebemos seu chamado sobre o webhook. Verifique se o endpoint externo responde HTTP 200 em até 5 segundos e se o header de assinatura HMAC corresponde ao segredo configurado em Integrações. Podemos fazer um disparo de teste assim que confirmar.',
  },
  {
    id: 'macro-licenca',
    title: 'Liberação / Renovação de Licença',
    category: 'billing',
    body: 'Confirmamos a verificação da sua licença. O acesso foi atualizado e já deve refletir automaticamente no painel em até 1 minuto (ou clique em Atualizar). Qualquer divergência na fatura, seguimos à disposição.',
  },
  {
    id: 'macro-prompt',
    title: 'Ajuste de Prompt da IA',
    category: 'ia_bot',
    body: 'Ajustamos as instruções do agente para reforçar as regras de preço e resposta segura. Faça um teste enviando 2 ou 3 perguntas reais no WhatsApp e confirme se o comportamento ficou conforme esperado.',
  },
  {
    id: 'macro-escalar',
    title: 'Escalonamento para N3',
    category: 'instalador',
    body: 'Identificamos um comportamento técnico que exige análise avançada da nossa equipe N3. Já reunimos os logs e o protocolo segue em prioridade máxima. Retornaremos com a atualização assim que concluir a inspeção.',
  },
  {
    id: 'macro-encerrar',
    title: 'Confirmação de resolução e CSAT',
    category: 'outros',
    body: 'Que bom que conseguimos resolver! Estou encerrando este atendimento, mas basta responder por aqui caso precise de qualquer apoio adicional. Se puder avaliar nosso atendimento de 1 a 5, isso nos ajuda muito.',
  },
];

const PRIORITY_WEIGHT: Record<SupportTicketPriority, number> = {
  urgente: 4,
  alta: 3,
  media: 2,
  baixa: 1,
};

export function evaluateTicketSla(
  ticket: Pick<SupportTicket, 'createdAt' | 'resolvedAt' | 'status' | 'slaMinutesLimit'>,
  nowMs = Date.now(),
): TicketSlaEvaluation {
  const createdMs = Date.parse(ticket.createdAt);
  const limit = Math.max(5, Number(ticket.slaMinutesLimit) || 60);
  if (!Number.isFinite(createdMs)) {
    return {
      minutesElapsed: 0,
      minutesRemaining: limit,
      state: 'ok',
      label: `${limit}m`,
    };
  }
  const endMs =
    ticket.status === 'resolvido' && ticket.resolvedAt ? Date.parse(ticket.resolvedAt) : nowMs;
  const elapsed = Math.max(0, Math.round((endMs - createdMs) / 60_000));
  const remaining = limit - elapsed;

  if (ticket.status === 'resolvido') {
    return {
      minutesElapsed: elapsed,
      minutesRemaining: remaining,
      state: remaining >= 0 ? 'cumprido' : 'estourado',
      label: remaining >= 0 ? 'SLA cumprido' : `Resolvido (+${Math.abs(remaining)}m)`,
    };
  }

  if (remaining < 0) {
    return {
      minutesElapsed: elapsed,
      minutesRemaining: remaining,
      state: 'estourado',
      label: `Atrasado ${Math.abs(remaining)}m`,
    };
  }
  if (remaining <= Math.max(10, Math.round(limit * 0.25))) {
    return {
      minutesElapsed: elapsed,
      minutesRemaining: remaining,
      state: 'atencao',
      label: `${remaining}m restantes`,
    };
  }
  return {
    minutesElapsed: elapsed,
    minutesRemaining: remaining,
    state: 'ok',
    label: `${remaining}m restantes`,
  };
}

export function computeTicketQueueMetrics(
  tickets: SupportTicket[],
  collaboratorId: string | null,
  nowMs = Date.now(),
): TicketQueueMetrics {
  let totalOpen = 0;
  let mineOpen = 0;
  let unassignedOpen = 0;
  let slaRiskCount = 0;
  let escalatedCount = 0;
  let resolvedCount = 0;

  for (const t of tickets) {
    if (t.status === 'resolvido') {
      resolvedCount += 1;
      continue;
    }
    totalOpen += 1;
    if (collaboratorId && t.assignedCollaboratorId === collaboratorId) mineOpen += 1;
    if (!t.assignedCollaboratorId) unassignedOpen += 1;
    if (t.status === 'escalado') escalatedCount += 1;
    const sla = evaluateTicketSla(t, nowMs);
    if (sla.state === 'estourado' || sla.state === 'atencao') slaRiskCount += 1;
  }

  return {
    totalOpen,
    mineOpen,
    unassignedOpen,
    slaRiskCount,
    escalatedCount,
    resolvedCount,
  };
}

export function filterAndSortTickets(
  tickets: SupportTicket[],
  filters: {
    queue: TicketQueueFilter;
    collaboratorId?: string | null;
    category?: 'all' | SupportTicketCategory;
    search?: string;
  },
  nowMs = Date.now(),
): SupportTicket[] {
  const q = (filters.search || '').trim().toLowerCase();
  const filtered = tickets.filter((t) => {
    if (filters.queue === 'resolvidos') {
      if (t.status !== 'resolvido') return false;
    } else if (filters.queue === 'meus') {
      if (t.status === 'resolvido') return false;
      if (!filters.collaboratorId || t.assignedCollaboratorId !== filters.collaboratorId) {
        return false;
      }
    } else if (filters.queue === 'sem_dono') {
      if (t.status === 'resolvido' || t.assignedCollaboratorId) return false;
    } else if (filters.queue === 'risco_sla') {
      if (t.status === 'resolvido') return false;
      const sla = evaluateTicketSla(t, nowMs);
      if (sla.state !== 'estourado' && sla.state !== 'atencao' && t.priority !== 'urgente') {
        return false;
      }
    } else {
      // 'todos' shows active queue first, excluding resolved so agents focus on work
      if (t.status === 'resolvido') return false;
    }

    if (filters.category && filters.category !== 'all' && t.category !== filters.category) {
      return false;
    }

    if (!q) return true;
    return (
      t.code.toLowerCase().includes(q) ||
      t.subject.toLowerCase().includes(q) ||
      t.tenantName.toLowerCase().includes(q) ||
      t.contactName.toLowerCase().includes(q) ||
      (t.assignedCollaboratorName || '').toLowerCase().includes(q)
    );
  });

  return filtered.sort((a, b) => {
    if (a.status === 'resolvido' && b.status === 'resolvido') {
      return Date.parse(b.resolvedAt || b.updatedAt) - Date.parse(a.resolvedAt || a.updatedAt);
    }
    const pDiff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
    if (pDiff !== 0) return pDiff;
    const slaA = evaluateTicketSla(a, nowMs).minutesRemaining;
    const slaB = evaluateTicketSla(b, nowMs).minutesRemaining;
    return slaA - slaB;
  });
}

function cleanStr(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

export type TicketValidationResult<T> = { ok: true; value: T } | { ok: false; error: string };

export function validateNewTicketInput(raw: Record<string, unknown>): TicketValidationResult<{
  subject: string;
  tenantName: string;
  contactName: string;
  channel: SupportTicketChannel;
  category: SupportTicketCategory;
  priority: SupportTicketPriority;
  initialMessage: string;
  assignedCollaboratorId?: string | null;
}> {
  const subject = cleanStr(raw.subject, 140);
  if (subject.length < 4) {
    return { ok: false, error: 'Informe um assunto claro para o chamado (mín. 4 caracteres).' };
  }
  const tenantName = cleanStr(raw.tenantName, 90);
  if (tenantName.length < 2) {
    return { ok: false, error: 'Informe a empresa/tenant do chamado.' };
  }
  const contactName = cleanStr(raw.contactName, 80) || 'Cliente';
  const channel = String(raw.channel ?? 'whatsapp') as SupportTicketChannel;
  if (!SUPPORT_TICKET_CHANNELS.includes(channel)) {
    return { ok: false, error: 'Canal de atendimento inválido.' };
  }
  const category = String(raw.category ?? 'outros') as SupportTicketCategory;
  if (!SUPPORT_TICKET_CATEGORIES.includes(category)) {
    return { ok: false, error: 'Categoria do chamado inválida.' };
  }
  const priority = String(raw.priority ?? 'media') as SupportTicketPriority;
  if (!SUPPORT_TICKET_PRIORITIES.includes(priority)) {
    return { ok: false, error: 'Prioridade inválida.' };
  }
  const initialMessage = cleanStr(raw.initialMessage, 2000);
  if (initialMessage.length < 5) {
    return { ok: false, error: 'Descreva o problema relatado pelo cliente.' };
  }
  const assignedRaw = raw.assignedCollaboratorId;
  const assignedCollaboratorId =
    typeof assignedRaw === 'string' && assignedRaw.trim() ? assignedRaw.trim() : null;

  return {
    ok: true,
    value: {
      subject,
      tenantName,
      contactName,
      channel,
      category,
      priority,
      initialMessage,
      assignedCollaboratorId,
    },
  };
}

export function validateTicketMessageInput(raw: Record<string, unknown>): TicketValidationResult<{
  authorType: 'colaborador' | 'nota_interna';
  authorId: string;
  body: string;
}> {
  const authorType = raw.authorType === 'nota_interna' ? 'nota_interna' : 'colaborador';
  const authorId = cleanStr(raw.authorId, 64);
  if (!authorId) {
    return { ok: false, error: 'Selecione um colaborador ativo antes de enviar.' };
  }
  const body = cleanStr(raw.body, 2500);
  if (body.length < 2) {
    return { ok: false, error: 'Escreva uma mensagem antes de enviar.' };
  }
  return {
    ok: true,
    value: { authorType, authorId, body },
  };
}
