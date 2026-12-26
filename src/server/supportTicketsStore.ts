import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_SUPPORT_MACROS,
  SUPPORT_TICKET_STATUSES,
  TICKET_SLA_MINUTES_BY_PRIORITY,
  TICKET_STATUS_LABELS,
  TICKET_XP_BY_PRIORITY,
  computeTicketQueueMetrics,
  validateNewTicketInput,
  validateTicketMessageInput,
  type SupportShiftRecord,
  type SupportShiftStatus,
  type SupportTicket,
  type SupportTicketMessage,
  type SupportTicketStatus,
} from '../shared/supportTickets.js';
import {
  creditCollaboratorTicketResolution,
  findSupportCollaboratorById,
} from './supportProgramStore.js';

interface PersistedSupportTicketsFile {
  version: 1;
  nextSequence: number;
  tickets: SupportTicket[];
  shifts: Record<string, SupportShiftRecord>;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'support-tickets.json');

let memoryState: PersistedSupportTicketsFile | null = null;

function createSeedTickets(): PersistedSupportTicketsFile {
  const now = Date.now();
  const minsAgo = (m: number) => new Date(now - m * 60_000).toISOString();

  return {
    version: 1,
    nextSequence: 1048,
    shifts: {
      'sup-camila': { collaboratorId: 'sup-camila', status: 'online', updatedAt: minsAgo(40) },
      'sup-rafael': { collaboratorId: 'sup-rafael', status: 'online', updatedAt: minsAgo(25) },
      'sup-beatriz': { collaboratorId: 'sup-beatriz', status: 'online', updatedAt: minsAgo(15) },
      'sup-lucas': { collaboratorId: 'sup-lucas', status: 'pausa', updatedAt: minsAgo(8) },
      'sup-marina': { collaboratorId: 'sup-marina', status: 'online', updatedAt: minsAgo(30) },
    },
    tickets: [
      {
        id: 'tkt-1041',
        code: 'SUP-1041',
        subject: 'QR Code desconectando a cada 15 minutos',
        tenantName: 'Clínica Vida Nova',
        contactName: 'Dr. Marcelo Ribeiro',
        channel: 'whatsapp',
        category: 'whatsapp',
        priority: 'urgente',
        status: 'aberto',
        assignedCollaboratorId: null,
        assignedCollaboratorName: null,
        slaMinutesLimit: 20,
        createdAt: minsAgo(16),
        updatedAt: minsAgo(16),
        messages: [
          {
            id: 'msg-1',
            authorType: 'cliente',
            authorName: 'Dr. Marcelo Ribeiro',
            body: 'Bom dia! Desde cedo o WhatsApp da clínica cai depois de uns 15 minutos e pede QR Code novamente. Temos 40 confirmações de consulta para disparar hoje.',
            createdAt: minsAgo(16),
          },
        ],
      },
      {
        id: 'tkt-1042',
        code: 'SUP-1042',
        subject: 'Webhook retornando HTTP 401 no ERP',
        tenantName: 'AutoPeças Brasil',
        contactName: 'Henrique Dias',
        channel: 'email',
        category: 'webhook_api',
        priority: 'alta',
        status: 'em_atendimento',
        assignedCollaboratorId: 'sup-rafael',
        assignedCollaboratorName: 'Rafael Oliveira',
        slaMinutesLimit: 45,
        createdAt: minsAgo(38),
        firstRespondedAt: minsAgo(29),
        updatedAt: minsAgo(12),
        messages: [
          {
            id: 'msg-2',
            authorType: 'cliente',
            authorName: 'Henrique Dias',
            body: 'Após atualizar a chave de API do nosso ERP, os eventos de lead.created estão recebendo 401 Unauthorized.',
            createdAt: minsAgo(38),
          },
          {
            id: 'msg-3',
            authorType: 'colaborador',
            authorName: 'Rafael Oliveira',
            authorId: 'sup-rafael',
            body: 'Olá Henrique! Conferi o log de entrega. O header X-Signature-256 está divergindo do segredo salvo no painel. Pode confirmar se você rotacionou o secret no ERP também?',
            createdAt: minsAgo(29),
          },
          {
            id: 'msg-4',
            authorType: 'nota_interna',
            authorName: 'Rafael Oliveira',
            authorId: 'sup-rafael',
            body: 'Se ele confirmar a rotação, vou disparar um evento lead.created de teste pela aba de Webhooks.',
            createdAt: minsAgo(12),
          },
        ],
      },
      {
        id: 'tkt-1043',
        code: 'SUP-1043',
        subject: 'Ativação da primeira campanha de boas-vindas',
        tenantName: 'Studio Bella Hair',
        contactName: 'Fernanda Lopes',
        channel: 'whatsapp',
        category: 'onboarding',
        priority: 'media',
        status: 'em_atendimento',
        assignedCollaboratorId: 'sup-camila',
        assignedCollaboratorName: 'Camila Andrade',
        slaMinutesLimit: 120,
        createdAt: minsAgo(52),
        firstRespondedAt: minsAgo(47),
        updatedAt: minsAgo(22),
        messages: [
          {
            id: 'msg-5',
            authorType: 'cliente',
            authorName: 'Fernanda Lopes',
            body: 'Acabei de conectar o número e queria revisar a mensagem de boas-vindas antes de ligar para todas as clientes.',
            createdAt: minsAgo(52),
          },
          {
            id: 'msg-6',
            authorType: 'colaborador',
            authorName: 'Camila Andrade',
            authorId: 'sup-camila',
            body: 'Oi Fernanda! Já estou revisando seu playbook. Me envia o horário de funcionamento e o link da agenda para eu deixar redondo.',
            createdAt: minsAgo(47),
          },
        ],
      },
      {
        id: 'tkt-1044',
        code: 'SUP-1044',
        subject: 'IA informando parcela diferente da tabela atual',
        tenantName: 'Consórcio Prime',
        contactName: 'Tiago Mendes',
        channel: 'whatsapp',
        category: 'ia_bot',
        priority: 'alta',
        status: 'aberto',
        assignedCollaboratorId: null,
        assignedCollaboratorName: null,
        slaMinutesLimit: 45,
        createdAt: minsAgo(21),
        updatedAt: minsAgo(21),
        messages: [
          {
            id: 'msg-7',
            authorType: 'cliente',
            authorName: 'Tiago Mendes',
            body: 'Subimos a nova tabela de crédito de R$ 150 mil mas o bot respondeu usando a taxa administrativa antiga.',
            createdAt: minsAgo(21),
          },
        ],
      },
      {
        id: 'tkt-1045',
        code: 'SUP-1045',
        subject: 'Dúvida na renovação do plano semestral',
        tenantName: 'Ótica Visão Clara',
        contactName: 'Sérgio Almeida',
        channel: 'telefone',
        category: 'billing',
        priority: 'baixa',
        status: 'aguardando_cliente',
        assignedCollaboratorId: 'sup-beatriz',
        assignedCollaboratorName: 'Beatriz Costa',
        slaMinutesLimit: 240,
        createdAt: minsAgo(95),
        firstRespondedAt: minsAgo(80),
        updatedAt: minsAgo(60),
        messages: [
          {
            id: 'msg-8',
            authorType: 'cliente',
            authorName: 'Sérgio Almeida',
            body: 'Quero migrar do plano mensal para o semestral no próximo vencimento e emitir nota no novo CNPJ.',
            createdAt: minsAgo(95),
          },
          {
            id: 'msg-9',
            authorType: 'colaborador',
            authorName: 'Beatriz Costa',
            authorId: 'sup-beatriz',
            body: 'Perfeito, Sérgio! Enviei o link de atualização cadastral. Assim que preencher o novo CNPJ, aplico o desconto semestral.',
            createdAt: minsAgo(80),
          },
        ],
      },
      {
        id: 'tkt-1046',
        code: 'SUP-1046',
        subject: 'Instalador Windows travando na etapa de firewall',
        tenantName: 'Escritório Rocha Advogados',
        contactName: 'Aline Rocha',
        channel: 'email',
        category: 'instalador',
        priority: 'alta',
        status: 'escalado',
        assignedCollaboratorId: 'sup-rafael',
        assignedCollaboratorName: 'Rafael Oliveira',
        slaMinutesLimit: 45,
        createdAt: minsAgo(55),
        firstRespondedAt: minsAgo(48),
        updatedAt: minsAgo(18),
        messages: [
          {
            id: 'msg-10',
            authorType: 'cliente',
            authorName: 'Aline Rocha',
            body: 'Ao rodar o executável como administrador em Windows 11, o passo de porta local 3000 fica aguardando indefinidamente.',
            createdAt: minsAgo(55),
          },
          {
            id: 'msg-11',
            authorType: 'sistema',
            authorName: 'Sistema',
            body: 'Chamado escalado para N3 por Rafael Oliveira.',
            createdAt: minsAgo(18),
          },
        ],
      },
      {
        id: 'tkt-1047',
        code: 'SUP-1047',
        subject: 'Liberação de usuário adicional no Kanban CRM',
        tenantName: 'Imobiliária Horizonte',
        contactName: 'Gabriel Martins',
        channel: 'whatsapp',
        category: 'onboarding',
        priority: 'media',
        status: 'resolvido',
        assignedCollaboratorId: 'sup-camila',
        assignedCollaboratorName: 'Camila Andrade',
        slaMinutesLimit: 120,
        createdAt: minsAgo(190),
        firstRespondedAt: minsAgo(184),
        resolvedAt: minsAgo(155),
        updatedAt: minsAgo(155),
        csatRating: 5,
        xpAwardedOnResolve: 25,
        messages: [
          {
            id: 'msg-12',
            authorType: 'cliente',
            authorName: 'Gabriel Martins',
            body: 'Preciso liberar mais um corretor para responder a fila de leads sem alterar as permissões do administrador.',
            createdAt: minsAgo(190),
          },
          {
            id: 'msg-13',
            authorType: 'colaborador',
            authorName: 'Camila Andrade',
            authorId: 'sup-camila',
            body: 'Liberado! Criei o acesso de operador e orientei como atribuir os leads no Kanban. Qualquer dúvida, estamos por aqui.',
            createdAt: minsAgo(184),
          },
          {
            id: 'msg-14',
            authorType: 'sistema',
            authorName: 'Sistema',
            body: 'Chamado concluído por Camila Andrade (+25 XP creditados).',
            createdAt: minsAgo(155),
          },
        ],
      },
    ],
  };
}

function loadState(): PersistedSupportTicketsFile {
  if (memoryState) return memoryState;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8')) as PersistedSupportTicketsFile;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.tickets)) {
        memoryState = parsed;
        return parsed;
      }
    }
  } catch {
    // fallback to seed
  }
  const seeded = createSeedTickets();
  memoryState = seeded;
  persistState(seeded);
  return seeded;
}

function persistState(state: PersistedSupportTicketsFile): void {
  const tmpFile = `${DATA_FILE}.tmp-${process.pid}-${Date.now()}`;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(tmpFile, JSON.stringify(state), 'utf-8');
    fs.renameSync(tmpFile, DATA_FILE);
  } catch {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // ignore disk errors
    }
  }
}

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

export function getSupportWorkspaceSnapshot(collaboratorId?: string | null) {
  const s = loadState();
  const normalizedId = collaboratorId || null;
  return {
    tickets: s.tickets,
    macros: DEFAULT_SUPPORT_MACROS,
    metrics: computeTicketQueueMetrics(s.tickets, normalizedId),
    shifts: s.shifts,
    currentShift: normalizedId ? s.shifts[normalizedId]?.status ?? 'offline' : 'offline',
  };
}

export function createSupportTicket(raw: Record<string, unknown>) {
  const validation = validateNewTicketInput(raw);
  if (!validation.ok) {
    return { ok: false as const, status: 400, error: validation.error };
  }
  const s = loadState();
  const nowIso = new Date().toISOString();
  const code = `SUP-${s.nextSequence}`;
  s.nextSequence += 1;

  const assigned = validation.value.assignedCollaboratorId
    ? findSupportCollaboratorById(validation.value.assignedCollaboratorId)
    : null;

  const ticket: SupportTicket = {
    id: makeId('tkt'),
    code,
    subject: validation.value.subject,
    tenantName: validation.value.tenantName,
    contactName: validation.value.contactName,
    channel: validation.value.channel,
    category: validation.value.category,
    priority: validation.value.priority,
    status: assigned ? 'em_atendimento' : 'aberto',
    assignedCollaboratorId: assigned?.id ?? null,
    assignedCollaboratorName: assigned?.name ?? null,
    slaMinutesLimit: TICKET_SLA_MINUTES_BY_PRIORITY[validation.value.priority],
    createdAt: nowIso,
    updatedAt: nowIso,
    messages: [
      {
        id: makeId('msg'),
        authorType: 'cliente',
        authorName: validation.value.contactName,
        body: validation.value.initialMessage,
        createdAt: nowIso,
      },
    ],
  };

  s.tickets.unshift(ticket);
  persistState(s);
  return {
    ok: true as const,
    ticket,
    snapshot: getSupportWorkspaceSnapshot(assigned?.id ?? null),
  };
}

export function assignSupportTicket(
  ticketId: string,
  collaboratorId: string | null,
  activeCollaboratorId?: string | null,
) {
  const s = loadState();
  const ticket = s.tickets.find((t) => t.id === ticketId);
  if (!ticket) return { ok: false as const, status: 404, error: 'Chamado não encontrado.' };

  const nowIso = new Date().toISOString();
  if (!collaboratorId) {
    const prevName = ticket.assignedCollaboratorName;
    ticket.assignedCollaboratorId = null;
    ticket.assignedCollaboratorName = null;
    if (ticket.status === 'em_atendimento') ticket.status = 'aberto';
    ticket.messages.push({
      id: makeId('msg'),
      authorType: 'sistema',
      authorName: 'Sistema',
      body: prevName
        ? `Chamado devolvido à fila aberta por ${prevName}.`
        : 'Chamado devolvido à fila aberta.',
      createdAt: nowIso,
    });
  } else {
    const col = findSupportCollaboratorById(collaboratorId);
    if (!col) return { ok: false as const, status: 404, error: 'Colaborador não encontrado.' };
    ticket.assignedCollaboratorId = col.id;
    ticket.assignedCollaboratorName = col.name;
    if (ticket.status === 'aberto') ticket.status = 'em_atendimento';
    ticket.messages.push({
      id: makeId('msg'),
      authorType: 'sistema',
      authorName: 'Sistema',
      body: `${col.name} assumiu este atendimento.`,
      createdAt: nowIso,
    });
  }
  ticket.updatedAt = nowIso;
  persistState(s);
  return {
    ok: true as const,
    ticket,
    snapshot: getSupportWorkspaceSnapshot(activeCollaboratorId ?? collaboratorId),
  };
}

export function addSupportTicketMessage(ticketId: string, raw: Record<string, unknown>) {
  const s = loadState();
  const ticket = s.tickets.find((t) => t.id === ticketId);
  if (!ticket) return { ok: false as const, status: 404, error: 'Chamado não encontrado.' };

  const validation = validateTicketMessageInput(raw);
  if (!validation.ok) return { ok: false as const, status: 400, error: validation.error };

  const col = findSupportCollaboratorById(validation.value.authorId);
  if (!col) return { ok: false as const, status: 404, error: 'Colaborador não encontrado.' };

  const nowIso = new Date().toISOString();
  const msg: SupportTicketMessage = {
    id: makeId('msg'),
    authorType: validation.value.authorType,
    authorName: col.name,
    authorId: col.id,
    body: validation.value.body,
    createdAt: nowIso,
  };
  ticket.messages.push(msg);
  ticket.updatedAt = nowIso;

  // Auto-claim & stamp first response on public reply
  if (validation.value.authorType === 'colaborador') {
    if (!ticket.firstRespondedAt) ticket.firstRespondedAt = nowIso;
    if (!ticket.assignedCollaboratorId) {
      ticket.assignedCollaboratorId = col.id;
      ticket.assignedCollaboratorName = col.name;
    }
    if (ticket.status === 'aberto') ticket.status = 'em_atendimento';
  }

  persistState(s);
  return {
    ok: true as const,
    ticket,
    message: msg,
    snapshot: getSupportWorkspaceSnapshot(col.id),
  };
}

export function updateSupportTicketStatus(
  ticketId: string,
  nextStatus: SupportTicketStatus,
  actorId: string | null,
) {
  const s = loadState();
  const ticket = s.tickets.find((t) => t.id === ticketId);
  if (!ticket) return { ok: false as const, status: 404, error: 'Chamado não encontrado.' };
  if (!SUPPORT_TICKET_STATUSES.includes(nextStatus)) {
    return { ok: false as const, status: 400, error: 'Status de chamado inválido.' };
  }

  const prevStatus = ticket.status;
  if (prevStatus === nextStatus) {
    return {
      ok: true as const,
      ticket,
      xpAwarded: 0,
      snapshot: getSupportWorkspaceSnapshot(actorId),
    };
  }

  const actor = actorId ? findSupportCollaboratorById(actorId) : null;
  const nowIso = new Date().toISOString();
  ticket.status = nextStatus;
  ticket.updatedAt = nowIso;

  let xpAwarded = 0;
  if (nextStatus === 'resolvido') {
    ticket.resolvedAt = nowIso;
    if (!ticket.firstRespondedAt) ticket.firstRespondedAt = nowIso;
    const creditTargetId = actor?.id ?? ticket.assignedCollaboratorId;
    if (creditTargetId && !ticket.xpAwardedOnResolve) {
      const xp = TICKET_XP_BY_PRIORITY[ticket.priority];
      const credit = creditCollaboratorTicketResolution(creditTargetId, xp);
      if (credit.ok) {
        ticket.xpAwardedOnResolve = xp;
        xpAwarded = xp;
      }
      if (!ticket.assignedCollaboratorId && actor) {
        ticket.assignedCollaboratorId = actor.id;
        ticket.assignedCollaboratorName = actor.name;
      }
    }
    ticket.messages.push({
      id: makeId('msg'),
      authorType: 'sistema',
      authorName: 'Sistema',
      body: `Chamado concluído por ${actor?.name ?? ticket.assignedCollaboratorName ?? 'Suporte'}${
        xpAwarded > 0 ? ` (+${xpAwarded} XP creditados e meta mensal atualizada)` : ''
      }.`,
      createdAt: nowIso,
    });
  } else {
    ticket.messages.push({
      id: makeId('msg'),
      authorType: 'sistema',
      authorName: 'Sistema',
      body: `Status alterado para "${TICKET_STATUS_LABELS[nextStatus]}"${
        actor ? ` por ${actor.name}` : ''
      }.`,
      createdAt: nowIso,
    });
  }

  persistState(s);
  return {
    ok: true as const,
    ticket,
    xpAwarded,
    snapshot: getSupportWorkspaceSnapshot(actorId),
  };
}

export function setCollaboratorShiftStatus(collaboratorId: string, status: SupportShiftStatus) {
  const col = findSupportCollaboratorById(collaboratorId);
  if (!col) return { ok: false as const, status: 404, error: 'Colaborador não encontrado.' };
  if (!['online', 'pausa', 'offline'].includes(status)) {
    return { ok: false as const, status: 400, error: 'Status de turno inválido.' };
  }
  const s = loadState();
  s.shifts[col.id] = {
    collaboratorId: col.id,
    status,
    updatedAt: new Date().toISOString(),
  };
  persistState(s);
  return { ok: true as const, snapshot: getSupportWorkspaceSnapshot(col.id) };
}
