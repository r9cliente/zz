import { formatBRL, type Lead, type LeadStage } from './consortium.js';
import type { NichePreset } from './niches.js';
import { escapeCsvCell } from './adminTools.js';

export const KNOWN_CAMPAIGN_TEMPLATE_TOKENS = [
  'nome',
  'cliente',
  'primeiro_nome',
  'empresa',
  'estagio',
  'etapa',
  'categoria',
  'servico',
  'valor',
  'prazo',
] as const;

export type BroadcastCampaignSortKey =
  | 'scheduled_asc'
  | 'created_desc'
  | 'targeted_desc'
  | 'sent_desc';

export type BroadcastCampaignStatus =
  | 'agendada'
  | 'enviando'
  | 'concluida'
  | 'pausada'
  | 'cancelada';

export const ALL_FUNNEL_STAGES: LeadStage[] = [
  'novo',
  'qualificado',
  'simulacao',
  'proposta',
  'fechado',
];

export interface BroadcastRecipientLog {
  leadId: string;
  leadName: string;
  leadPhone: string;
  stage: LeadStage;
  renderedMessage: string;
  status: 'sent' | 'skipped' | 'error';
  whatsappDelivered: boolean;
  sentAt: string;
}

export interface BroadcastCampaign {
  id: string;
  name: string;
  targetStages: LeadStage[];
  targetCategories: string[];
  onlyActiveAiLeads: boolean;
  sessionId: string;
  messageTemplate: string;
  scheduledDateIso: string;
  scheduledTimeSlot: string;
  scheduledAtIso: string;
  timezone: string;
  throttleDelaySec: number;
  status: BroadcastCampaignStatus;
  createdAt: string;
  dispatchedAt?: string;
  totalTargeted: number;
  sentCount: number;
  deliveredCount: number;
  recipientLogs: BroadcastRecipientLog[];
}

export interface BroadcastStagePreset {
  id: string;
  label: string;
  recommendedStages: LeadStage[];
  recommendedTimeSlot: string;
  template: string;
}

export const BROADCAST_STAGE_PRESETS: BroadcastStagePreset[] = [
  {
    id: 'preset-novos-qualificado',
    label: 'Destravar Topo do Funil',
    recommendedStages: ['novo', 'qualificado'],
    recommendedTimeSlot: '09:30',
    template:
      'Olá *{{primeiro_nome}}*, tudo bem? Aqui é da equipe *{{empresa}}*.\n\nVi que você demonstrou interesse em *{{categoria}}* ({{valor}}). Separamos horários prioritários hoje para tirar suas dúvidas e montar seu planejamento personalizado.\n\nPrefere que eu te envie um resumo por aqui agora?',
  },
  {
    id: 'preset-simulacao-proposta',
    label: 'Acelerar Simulação & Proposta',
    recommendedStages: ['simulacao', 'proposta'],
    recommendedTimeSlot: '14:30',
    template:
      'Oi *{{primeiro_nome}}*! Passando para avisar que sua condição de *{{categoria}}* no valor de *{{valor}}* (prazo de {{prazo}} meses) na *{{empresa}}* continua reservada.\n\nConseguimos liberar uma condição especial para fechamento nesta semana. Quer que eu atualize sua proposta agora?',
  },
  {
    id: 'preset-proposta-fechamento',
    label: 'Lembrete Final de Proposta',
    recommendedStages: ['proposta'],
    recommendedTimeSlot: '16:00',
    template:
      'Olá *{{primeiro_nome}}*, tudo certo? Sua proposta de *{{categoria}}* (*{{valor}}*) na *{{empresa}}* está pronta para ativação.\n\nFicou alguma dúvida sobre os próximos passos ou forma de pagamento via PIX? Estou à disposição por aqui!',
  },
  {
    id: 'preset-pos-venda-fechado',
    label: 'Pós-Venda & Relacionamento',
    recommendedStages: ['fechado'],
    recommendedTimeSlot: '10:00',
    template:
      'Olá *{{primeiro_nome}}*! Aqui é da *{{empresa}}*. Passando para agradecer pela confiança em nosso trabalho de *{{categoria}}* e saber se você precisa de algum suporte ou acompanhamento nesta semana.\n\nConte sempre com a nossa equipe!',
  },
];

export function isValidLeadStage(value: unknown): value is LeadStage {
  return typeof value === 'string' && (ALL_FUNNEL_STAGES as string[]).includes(value);
}

export function countLeadsByStage(leads: Lead[]): Record<LeadStage, number> {
  const counts: Record<LeadStage, number> = {
    novo: 0,
    qualificado: 0,
    simulacao: 0,
    proposta: 0,
    fechado: 0,
  };
  for (const lead of leads) {
    if (isValidLeadStage(lead.stage)) {
      counts[lead.stage] += 1;
    }
  }
  return counts;
}

export function filterLeadsForCampaign(
  leads: Lead[],
  criteria: {
    targetStages: LeadStage[];
    targetCategories?: string[];
    onlyActiveAiLeads?: boolean;
  },
): Lead[] {
  const stageSet = new Set(criteria.targetStages.filter(isValidLeadStage));
  if (stageSet.size === 0) return [];

  const categorySet = new Set(
    (criteria.targetCategories ?? []).map((c) => c.trim()).filter(Boolean),
  );
  const requireActiveAi = Boolean(criteria.onlyActiveAiLeads);

  return leads.filter((lead) => {
    if (!stageSet.has(lead.stage)) return false;
    if (requireActiveAi && lead.aiPaused) return false;
    if (categorySet.size > 0 && !categorySet.has(lead.category)) return false;
    return true;
  });
}

export function renderCampaignMessageForLead(
  template: string,
  lead: Lead,
  context: {
    companyName: string;
    niche: NichePreset;
  },
): string {
  const fullName = lead.name.trim() || 'Cliente';
  const firstName = fullName.split(/\s+/)[0] || fullName;
  const stageLabel = context.niche.stageLabels[lead.stage] ?? lead.stage;
  const categoryObj = context.niche.categories.find((c) => c.id === lead.category);
  const categoryLabel = categoryObj?.label ?? lead.category;
  const formattedValue = formatBRL(lead.creditAmount || 0);
  const termStr = String(lead.termMonths || 1);
  const company = context.companyName.trim() || context.niche.name;

  const replacements: Record<string, string> = {
    nome: fullName,
    cliente: fullName,
    primeiro_nome: firstName,
    empresa: company,
    estagio: stageLabel,
    etapa: stageLabel,
    categoria: categoryLabel,
    servico: categoryLabel,
    valor: formattedValue,
    prazo: termStr,
  };

  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (fullMatch, rawKey: string) => {
    const key = rawKey.toLowerCase();
    return Object.prototype.hasOwnProperty.call(replacements, key)
      ? replacements[key]
      : fullMatch;
  });
}

export function findUnknownCampaignTokens(template: string): string[] {
  const known = new Set<string>(KNOWN_CAMPAIGN_TEMPLATE_TOKENS);
  const unknown = new Set<string>();
  const regex = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
  let match: RegExpExecArray | null = null;
  while ((match = regex.exec(template)) !== null) {
    const key = match[1].toLowerCase();
    if (!known.has(key)) {
      unknown.add(`{{${match[1]}}}`);
    }
  }
  return Array.from(unknown);
}

export function hasUnclosedCampaignBraces(template: string): boolean {
  const stripped = template.replace(/\{\{\s*[a-zA-Z0-9_]+\s*\}\}/g, '');
  return stripped.includes('{{') || stripped.includes('}}');
}

export function isValidCalendarDateYMD(raw: string): boolean {
  const trimmed = raw.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function isValidCampaignTimezone(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 64) return false;
  if (!/^[A-Za-z][A-Za-z0-9_+\-/]*$/.test(trimmed)) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

export interface ValidatedBroadcastCampaignInput {
  name: string;
  targetStages: LeadStage[];
  targetCategories: string[];
  onlyActiveAiLeads: boolean;
  sessionId: string;
  messageTemplate: string;
  scheduledDateIso: string;
  scheduledTimeSlot: string;
  scheduledAtIso: string;
  timezone: string;
  throttleDelaySec: number;
}

export function validateBroadcastCampaignInput(input: {
  name?: unknown;
  targetStages?: unknown;
  targetCategories?: unknown;
  onlyActiveAiLeads?: unknown;
  sessionId?: unknown;
  messageTemplate?: unknown;
  scheduledDateIso?: unknown;
  scheduledTimeSlot?: unknown;
  timezone?: unknown;
  throttleDelaySec?: unknown;
}):
  | { valid: true; normalized: ValidatedBroadcastCampaignInput }
  | { valid: false; error: string } {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length < 3 || name.length > 100) {
    return {
      valid: false,
      error: 'Informe um nome para a campanha de transmissão (entre 3 e 100 caracteres).',
    };
  }

  const rawStages = Array.isArray(input.targetStages) ? input.targetStages : [];
  const targetStages = Array.from(new Set(rawStages.filter(isValidLeadStage)));
  if (targetStages.length === 0) {
    return {
      valid: false,
      error: 'Selecione pelo menos um estágio do funil para segmentar a transmissão.',
    };
  }

  const rawCategories = Array.isArray(input.targetCategories) ? input.targetCategories : [];
  const targetCategories = Array.from(
    new Set(
      rawCategories
        .filter((c): c is string => typeof c === 'string')
        .map((c) => c.trim())
        .filter(Boolean),
    ),
  );

  const messageTemplate =
    typeof input.messageTemplate === 'string' ? input.messageTemplate.trim() : '';
  if (messageTemplate.length < 10) {
    return {
      valid: false,
      error: 'A mensagem da campanha deve ter pelo menos 10 caracteres.',
    };
  }
  if (messageTemplate.length > 2000) {
    return {
      valid: false,
      error: 'A mensagem da campanha não pode exceder 2.000 caracteres.',
    };
  }

  const scheduledDateIso =
    typeof input.scheduledDateIso === 'string' ? input.scheduledDateIso.trim() : '';
  if (!isValidCalendarDateYMD(scheduledDateIso)) {
    return {
      valid: false,
      error: 'Informe uma data real e válida de agendamento no formato AAAA-MM-DD.',
    };
  }

  const scheduledTimeSlot =
    typeof input.scheduledTimeSlot === 'string' ? input.scheduledTimeSlot.trim() : '';
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(scheduledTimeSlot)) {
    return {
      valid: false,
      error: 'Informe um horário válido de agendamento no formato HH:MM (ex: 09:30 ou 14:00).',
    };
  }

  const sessionId =
    typeof input.sessionId === 'string' && input.sessionId.trim()
      ? input.sessionId.trim()
      : 'sess-1';
  const rawTimezone =
    typeof input.timezone === 'string' && input.timezone.trim()
      ? input.timezone.trim()
      : 'America/Sao_Paulo';
  if (!isValidCampaignTimezone(rawTimezone)) {
    return {
      valid: false,
      error: 'Fuso horário inválido. Selecione um fuso IANA válido (ex: America/Sao_Paulo).',
    };
  }
  const timezone = rawTimezone;
  const rawThrottle = Number(input.throttleDelaySec ?? 5);
  const throttleDelaySec = Number.isFinite(rawThrottle)
    ? Math.min(60, Math.max(2, Math.round(rawThrottle)))
    : 5;

  return {
    valid: true,
    normalized: {
      name,
      targetStages,
      targetCategories,
      onlyActiveAiLeads: Boolean(input.onlyActiveAiLeads),
      sessionId,
      messageTemplate,
      scheduledDateIso,
      scheduledTimeSlot,
      scheduledAtIso: `${scheduledDateIso}T${scheduledTimeSlot}:00`,
      timezone,
      throttleDelaySec,
    },
  };
}

export function isCampaignDueForDispatch(
  campaign: Pick<BroadcastCampaign, 'status' | 'scheduledDateIso' | 'scheduledTimeSlot'>,
  now: Date = new Date(),
): boolean {
  if (campaign.status !== 'agendada') return false;
  const targetMs = Date.parse(`${campaign.scheduledDateIso}T${campaign.scheduledTimeSlot}:00`);
  if (!Number.isFinite(targetMs)) return false;
  return now.getTime() >= targetMs;
}

export function computeCampaignDeliveryRate(
  campaign: Pick<BroadcastCampaign, 'sentCount' | 'deliveredCount'>,
): number {
  if (!campaign.sentCount || campaign.sentCount <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((campaign.deliveredCount / campaign.sentCount) * 100)));
}

export function estimateCampaignDurationSec(targetedCount: number, throttleDelaySec: number): number {
  const safeCount = Math.max(0, Math.floor(targetedCount));
  if (safeCount <= 1) return 0;
  const safeDelay = Math.min(60, Math.max(2, Math.round(throttleDelaySec || 5)));
  return (safeCount - 1) * safeDelay;
}

export function formatCampaignDurationLabel(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  if (safe === 0) return 'Imediato';
  if (safe < 60) return `~${safe}s`;
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return rem === 0 ? `~${mins} min` : `~${mins} min ${rem}s`;
}

export function computeBroadcastSummary(
  campaigns: BroadcastCampaign[],
  leads: Lead[],
): {
  scheduledCount: number;
  completedCount: number;
  pausedCount: number;
  canceledCount: number;
  totalSentMessages: number;
  totalDeliveredMessages: number;
  deliveryRatePercent: number;
  activeFunnelLeadsCount: number;
  nextScheduledLabel: string | null;
} {
  let scheduledCount = 0;
  let completedCount = 0;
  let pausedCount = 0;
  let canceledCount = 0;
  let totalSentMessages = 0;
  let totalDeliveredMessages = 0;

  const scheduledList: BroadcastCampaign[] = [];

  for (const camp of campaigns) {
    if (camp.status === 'agendada') {
      scheduledCount += 1;
      scheduledList.push(camp);
    } else if (camp.status === 'concluida') {
      completedCount += 1;
    } else if (camp.status === 'pausada') {
      pausedCount += 1;
    } else if (camp.status === 'cancelada') {
      canceledCount += 1;
    }
    totalSentMessages += camp.sentCount;
    totalDeliveredMessages += camp.deliveredCount;
  }

  scheduledList.sort((a, b) => a.scheduledAtIso.localeCompare(b.scheduledAtIso));
  const nextCamp = scheduledList[0];
  const nextScheduledLabel = nextCamp
    ? `${nextCamp.scheduledDateIso.split('-').reverse().join('/')} às ${nextCamp.scheduledTimeSlot}`
    : null;

  const deliveryRatePercent =
    totalSentMessages > 0
      ? Math.min(100, Math.round((totalDeliveredMessages / totalSentMessages) * 100))
      : 0;

  return {
    scheduledCount,
    completedCount,
    pausedCount,
    canceledCount,
    totalSentMessages,
    totalDeliveredMessages,
    deliveryRatePercent,
    activeFunnelLeadsCount: leads.length,
    nextScheduledLabel,
  };
}

export function filterAndSortBroadcastCampaigns(
  campaigns: readonly BroadcastCampaign[],
  options: {
    status?: 'todas' | BroadcastCampaignStatus;
    search?: string;
    sortBy?: BroadcastCampaignSortKey;
    stageLabels?: Partial<Record<LeadStage, string>>;
  } = {},
): BroadcastCampaign[] {
  const {
    status = 'todas',
    search = '',
    sortBy = 'scheduled_asc',
    stageLabels = {},
  } = options;
  const term = search.trim().toLowerCase();

  const filtered = campaigns.filter((camp) => {
    if (status !== 'todas' && camp.status !== status) return false;
    if (!term) return true;
    const stageText = camp.targetStages
      .map((s) => `${s} ${stageLabels[s] ?? ''}`.toLowerCase())
      .join(' ');
    return (
      camp.name.toLowerCase().includes(term) ||
      camp.messageTemplate.toLowerCase().includes(term) ||
      camp.scheduledDateIso.includes(term) ||
      camp.scheduledTimeSlot.includes(term) ||
      stageText.includes(term)
    );
  });

  const sorted = [...filtered];
  switch (sortBy) {
    case 'created_desc':
      sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      break;
    case 'targeted_desc':
      sorted.sort((a, b) => b.totalTargeted - a.totalTargeted || a.name.localeCompare(b.name));
      break;
    case 'sent_desc':
      sorted.sort((a, b) => b.sentCount - a.sentCount || b.createdAt.localeCompare(a.createdAt));
      break;
    case 'scheduled_asc':
    default:
      sorted.sort((a, b) => a.scheduledAtIso.localeCompare(b.scheduledAtIso));
      break;
  }
  return sorted;
}

export function buildDuplicateCampaignDraft(
  campaign: BroadcastCampaign,
  nextDateIso: string,
): {
  name: string;
  targetStages: LeadStage[];
  targetCategories: string[];
  onlyActiveAiLeads: boolean;
  sessionId: string;
  messageTemplate: string;
  scheduledDateIso: string;
  scheduledTimeSlot: string;
  timezone: string;
  throttleDelaySec: number;
} {
  const baseName = campaign.name.replace(/\s*\(cópia\)$/i, '').trim();
  const suffix = ' (cópia)';
  const maxBaseLen = 100 - suffix.length;
  const trimmedName = `${baseName.slice(0, maxBaseLen)}${suffix}`;

  return {
    name: trimmedName,
    targetStages: [...campaign.targetStages],
    targetCategories: [...campaign.targetCategories],
    onlyActiveAiLeads: campaign.onlyActiveAiLeads,
    sessionId: campaign.sessionId,
    messageTemplate: campaign.messageTemplate,
    scheduledDateIso: nextDateIso,
    scheduledTimeSlot: campaign.scheduledTimeSlot,
    timezone: campaign.timezone || 'America/Sao_Paulo',
    throttleDelaySec: campaign.throttleDelaySec || 5,
  };
}

export function buildCampaignDeliveryCsv(
  campaign: BroadcastCampaign,
  niche: Pick<NichePreset, 'stageLabels'>,
): string {
  const headers = [
    'Campanha',
    'Lead_ID',
    'Nome_Lead',
    'Telefone',
    'Estagio',
    'Status_Envio',
    'Entregue_WhatsApp',
    'Enviado_Em',
    'Mensagem_Renderizada',
  ];
  const rows = campaign.recipientLogs.map((log) =>
    [
      campaign.name,
      log.leadId,
      log.leadName,
      log.leadPhone,
      niche.stageLabels[log.stage] ?? log.stage,
      log.status,
      log.whatsappDelivered ? 'Sim' : 'Nao',
      log.sentAt,
      log.renderedMessage.replace(/\r?\n/g, ' '),
    ]
      .map(escapeCsvCell)
      .join(','),
  );
  return `\uFEFF${[headers.join(','), ...rows].join('\n')}`;
}

export function buildCampaignsSummaryCsv(
  campaigns: readonly BroadcastCampaign[],
  niche: Pick<NichePreset, 'stageLabels'>,
): string {
  const headers = [
    'ID',
    'Nome',
    'Status',
    'Data_Agendada',
    'Horario',
    'Fuso',
    'Estagios',
    'Cadencia_Seg',
    'Alvo_Leads',
    'Enviadas',
    'Entregues_WhatsApp',
    'Taxa_Entrega_Pct',
  ];
  const rows = campaigns.map((camp) =>
    [
      camp.id,
      camp.name,
      camp.status,
      camp.scheduledDateIso,
      camp.scheduledTimeSlot,
      camp.timezone,
      camp.targetStages.map((s) => niche.stageLabels[s] ?? s).join(' | '),
      camp.throttleDelaySec,
      camp.totalTargeted,
      camp.sentCount,
      camp.deliveredCount,
      computeCampaignDeliveryRate(camp),
    ]
      .map(escapeCsvCell)
      .join(','),
  );
  return `\uFEFF${[headers.join(','), ...rows].join('\n')}`;
}

export function createDefaultBroadcastCampaignsForNiche(
  niche: NichePreset,
  companyName: string,
  leads: Lead[] = niche.seedLeads,
): BroadcastCampaign[] {
  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 3600 * 1000);
  const inTwoDays = new Date(now.getTime() + 48 * 3600 * 1000);
  const yesterday = new Date(now.getTime() - 24 * 3600 * 1000);

  const fmtDate = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const tomorrowIso = fmtDate(tomorrow);
  const twoDaysIso = fmtDate(inTwoDays);
  const yesterdayIso = fmtDate(yesterday);

  const simPropostaLeads = filterLeadsForCampaign(leads, {
    targetStages: ['simulacao', 'proposta'],
    onlyActiveAiLeads: false,
  });

  const novosQualificandoLeads = filterLeadsForCampaign(leads, {
    targetStages: ['novo', 'qualificado'],
    onlyActiveAiLeads: true,
  });

  const completedRecipients: BroadcastRecipientLog[] = simPropostaLeads.map((lead) => ({
    leadId: lead.id,
    leadName: lead.name,
    leadPhone: lead.phone,
    stage: lead.stage,
    renderedMessage: renderCampaignMessageForLead(
      BROADCAST_STAGE_PRESETS[1].template,
      lead,
      { companyName, niche },
    ),
    status: 'sent',
    whatsappDelivered: true,
    sentAt: yesterday.toISOString(),
  }));

  return [
    {
      id: `camp-sched-1-${niche.id}`,
      name: `Retomada de ${niche.stageLabels.simulacao} & ${niche.stageLabels.proposta}`,
      targetStages: ['simulacao', 'proposta'],
      targetCategories: [],
      onlyActiveAiLeads: false,
      sessionId: 'sess-1',
      messageTemplate: BROADCAST_STAGE_PRESETS[1].template,
      scheduledDateIso: tomorrowIso,
      scheduledTimeSlot: '10:00',
      scheduledAtIso: `${tomorrowIso}T10:00:00`,
      timezone: 'America/Sao_Paulo',
      throttleDelaySec: 5,
      status: 'agendada',
      createdAt: now.toISOString(),
      totalTargeted: simPropostaLeads.length,
      sentCount: 0,
      deliveredCount: 0,
      recipientLogs: [],
    },
    {
      id: `camp-sched-2-${niche.id}`,
      name: `Aquecimento — ${niche.stageLabels.novo} e ${niche.stageLabels.qualificado}`,
      targetStages: ['novo', 'qualificado'],
      targetCategories: [],
      onlyActiveAiLeads: true,
      sessionId: 'sess-1',
      messageTemplate: BROADCAST_STAGE_PRESETS[0].template,
      scheduledDateIso: twoDaysIso,
      scheduledTimeSlot: '14:30',
      scheduledAtIso: `${twoDaysIso}T14:30:00`,
      timezone: 'America/Sao_Paulo',
      throttleDelaySec: 8,
      status: 'agendada',
      createdAt: now.toISOString(),
      totalTargeted: novosQualificandoLeads.length,
      sentCount: 0,
      deliveredCount: 0,
      recipientLogs: [],
    },
    {
      id: `camp-done-1-${niche.id}`,
      name: `Plantão de Condições Especiais (${niche.name})`,
      targetStages: ['simulacao', 'proposta'],
      targetCategories: [],
      onlyActiveAiLeads: false,
      sessionId: 'sess-1',
      messageTemplate: BROADCAST_STAGE_PRESETS[1].template,
      scheduledDateIso: yesterdayIso,
      scheduledTimeSlot: '15:00',
      scheduledAtIso: `${yesterdayIso}T15:00:00`,
      timezone: 'America/Sao_Paulo',
      throttleDelaySec: 5,
      status: 'concluida',
      createdAt: yesterday.toISOString(),
      dispatchedAt: yesterday.toISOString(),
      totalTargeted: completedRecipients.length,
      sentCount: completedRecipients.length,
      deliveredCount: completedRecipients.length,
      recipientLogs: completedRecipients,
    },
  ];
}
