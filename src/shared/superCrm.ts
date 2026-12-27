import type { Lead, LeadStage } from './consortium.js';
import type { LicenseStatus, PlanId, TenantRecord } from './tenants.js';

export const SUPER_CRM_STAGES: readonly LeadStage[] = [
  'novo',
  'qualificado',
  'simulacao',
  'proposta',
  'fechado',
] as const;

export const SUPER_CRM_STAGE_LABELS: Record<LeadStage, string> = {
  novo: 'Novo',
  qualificado: 'Qualificado',
  simulacao: 'Simulação',
  proposta: 'Proposta',
  fechado: 'Fechado',
};

export interface SuperCrmLeadRecord {
  compositeKey: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  tenantPlanId: PlanId;
  tenantLicenseStatus: LicenseStatus;
  nicheId: string;
  nicheName: string;
  isWaitingReply: boolean;
  lastMessagePreview: string;
  lead: Lead;
}

export interface SuperCrmTenantBreakdown {
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  nicheId: string;
  nicheName: string;
  planId: PlanId;
  licenseStatus: LicenseStatus;
  leadCount: number;
  pipelineValue: number;
  closedValue: number;
  closedCount: number;
  waitingReplyCount: number;
  aiPausedCount: number;
}

export interface SuperCrmSummary {
  totalLeads: number;
  totalPipelineValue: number;
  closedValue: number;
  closedCount: number;
  activeLeadsCount: number;
  waitingReplyCount: number;
  aiPausedCount: number;
  tenantsWithLeadsCount: number;
  totalTenantsCount: number;
  byStage: Record<LeadStage, { count: number; value: number }>;
  byTenant: SuperCrmTenantBreakdown[];
}

export interface SuperCrmResponse {
  leads: SuperCrmLeadRecord[];
  summary: SuperCrmSummary;
  generatedAt: string;
}

export type SuperCrmSortBy = 'recent' | 'value_desc' | 'value_asc' | 'name' | 'tenant';

export interface SuperCrmFilterState {
  query: string;
  tenantId: string;
  nicheId: string;
  stage: LeadStage | 'all';
  aiMode: 'all' | 'active' | 'paused';
  waitingOnly: boolean;
  planId: PlanId | 'all';
  licenseStatus: LicenseStatus | 'all';
  minValue: string;
  maxValue: string;
  assignee: string;
  tag: string;
  sortBy: SuperCrmSortBy;
}

export const DEFAULT_SUPER_CRM_FILTERS: SuperCrmFilterState = {
  query: '',
  tenantId: 'all',
  nicheId: 'all',
  stage: 'all',
  aiMode: 'all',
  waitingOnly: false,
  planId: 'all',
  licenseStatus: 'all',
  minValue: '',
  maxValue: '',
  assignee: 'all',
  tag: 'all',
  sortBy: 'recent',
};

export type SuperCrmBulkActionType =
  | 'move_stage'
  | 'pause_ai'
  | 'resume_ai'
  | 'assign'
  | 'add_tag'
  | 'delete';

export interface SuperCrmBulkActionRequest {
  items: Array<{ tenantId: string; leadId: string }>;
  action: SuperCrmBulkActionType;
  stage?: LeadStage;
  assignee?: string;
  tag?: string;
}

export interface SuperCrmFacets {
  assignees: string[];
  tags: string[];
}

export function isValidSuperCrmBulkAction(value: unknown): value is SuperCrmBulkActionType {
  return (
    value === 'move_stage' ||
    value === 'pause_ai' ||
    value === 'resume_ai' ||
    value === 'assign' ||
    value === 'add_tag' ||
    value === 'delete'
  );
}

export function countActiveSuperCrmFilters(filters: SuperCrmFilterState): number {
  let count = 0;
  if (filters.query.trim().length > 0) count += 1;
  if (filters.tenantId !== 'all') count += 1;
  if (filters.nicheId !== 'all') count += 1;
  if (filters.stage !== 'all') count += 1;
  if (filters.aiMode !== 'all') count += 1;
  if (filters.waitingOnly) count += 1;
  if (filters.planId !== 'all') count += 1;
  if (filters.licenseStatus !== 'all') count += 1;
  if (filters.minValue.trim().length > 0) count += 1;
  if (filters.maxValue.trim().length > 0) count += 1;
  if (filters.assignee !== 'all') count += 1;
  if (filters.tag !== 'all') count += 1;
  return count;
}

export function extractSuperCrmFacets(leads: readonly SuperCrmLeadRecord[]): SuperCrmFacets {
  const assigneeSet = new Set<string>();
  const tagSet = new Set<string>();
  for (const item of leads) {
    const assignee = item.lead.assignee?.trim();
    if (assignee) assigneeSet.add(assignee);
    for (const rawTag of item.lead.tags ?? []) {
      const tag = rawTag.trim();
      if (tag) tagSet.add(tag);
    }
  }
  return {
    assignees: [...assigneeSet].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    tags: [...tagSet].sort((a, b) => a.localeCompare(b, 'pt-BR')),
  };
}

function parseOptionalAmount(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

export function isValidSuperCrmStage(value: unknown): value is LeadStage {
  return (
    typeof value === 'string' &&
    (SUPER_CRM_STAGES as readonly string[]).includes(value)
  );
}

export function buildSuperCrmLeadKey(tenantId: string, leadId: string): string {
  return `${tenantId}::${leadId}`;
}

export function isSuperCrmLeadWaitingReply(lead: Pick<Lead, 'waitingSinceIso' | 'messages'>): boolean {
  if (lead.waitingSinceIso && lead.waitingSinceIso.trim().length > 0) return true;
  const msgs = lead.messages;
  if (!Array.isArray(msgs) || msgs.length === 0) return false;
  for (let i = msgs.length - 1; i >= 0; i -= 1) {
    if (msgs[i].isInternalNote) continue;
    return msgs[i].sender === 'cliente';
  }
  return false;
}

export function extractLastMessagePreview(lead: Pick<Lead, 'messages' | 'notes'>): string {
  if (Array.isArray(lead.messages)) {
    for (let i = lead.messages.length - 1; i >= 0; i -= 1) {
      const m = lead.messages[i];
      if (m.isInternalNote) continue;
      const text = (m.text || m.transcript || '').replace(/\s+/g, ' ').trim();
      if (text) return text.length > 120 ? `${text.slice(0, 117)}...` : text;
    }
  }
  const fallback = (lead.notes || '').replace(/\s+/g, ' ').trim();
  if (!fallback) return 'Sem mensagens ainda';
  return fallback.length > 120 ? `${fallback.slice(0, 117)}...` : fallback;
}

export function buildSuperCrmLeadRecord(
  tenant: Pick<TenantRecord, 'id' | 'companyName' | 'slug' | 'planId' | 'licenseStatus' | 'nicheId'>,
  nicheName: string,
  lead: Lead,
): SuperCrmLeadRecord {
  return {
    compositeKey: buildSuperCrmLeadKey(tenant.id, lead.id),
    tenantId: tenant.id,
    tenantName: tenant.companyName,
    tenantSlug: tenant.slug,
    tenantPlanId: tenant.planId,
    tenantLicenseStatus: tenant.licenseStatus,
    nicheId: tenant.nicheId,
    nicheName,
    isWaitingReply: isSuperCrmLeadWaitingReply(lead),
    lastMessagePreview: extractLastMessagePreview(lead),
    lead,
  };
}

function getLeadRecencyMs(lead: Lead): number {
  const candidates = [
    lead.waitingSinceIso,
    lead.lastClientMessageAt,
    lead.lastOperatorReplyAt,
    lead.lastInteraction,
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    const ms = Date.parse(raw);
    if (Number.isFinite(ms)) return ms;
  }
  return 0;
}

export function computeSuperCrmSummary(
  leads: readonly SuperCrmLeadRecord[],
  tenants: ReadonlyArray<Pick<TenantRecord, 'id' | 'companyName' | 'slug' | 'nicheId' | 'planId' | 'licenseStatus'>>,
  nicheNameMap: Readonly<Record<string, string>> = {},
): SuperCrmSummary {
  const byStage: Record<LeadStage, { count: number; value: number }> = {
    novo: { count: 0, value: 0 },
    qualificado: { count: 0, value: 0 },
    simulacao: { count: 0, value: 0 },
    proposta: { count: 0, value: 0 },
    fechado: { count: 0, value: 0 },
  };

  const tenantMap = new Map<string, SuperCrmTenantBreakdown>();
  for (const t of tenants) {
    tenantMap.set(t.id, {
      tenantId: t.id,
      tenantName: t.companyName,
      tenantSlug: t.slug,
      nicheId: t.nicheId,
      nicheName: nicheNameMap[t.nicheId] ?? t.nicheId,
      planId: t.planId,
      licenseStatus: t.licenseStatus,
      leadCount: 0,
      pipelineValue: 0,
      closedValue: 0,
      closedCount: 0,
      waitingReplyCount: 0,
      aiPausedCount: 0,
    });
  }

  let totalPipelineValue = 0;
  let closedValue = 0;
  let closedCount = 0;
  let waitingReplyCount = 0;
  let aiPausedCount = 0;

  for (const item of leads) {
    const val = Number.isFinite(item.lead.creditAmount) && item.lead.creditAmount > 0
      ? item.lead.creditAmount
      : 0;
    const stage: LeadStage = isValidSuperCrmStage(item.lead.stage) ? item.lead.stage : 'novo';
    byStage[stage].count += 1;
    byStage[stage].value += val;
    totalPipelineValue += val;
    if (stage === 'fechado') {
      closedValue += val;
      closedCount += 1;
    }
    if (item.isWaitingReply) waitingReplyCount += 1;
    if (item.lead.aiPaused) aiPausedCount += 1;

    let tb = tenantMap.get(item.tenantId);
    if (!tb) {
      tb = {
        tenantId: item.tenantId,
        tenantName: item.tenantName,
        tenantSlug: item.tenantSlug,
        nicheId: item.nicheId,
        nicheName: item.nicheName,
        planId: item.tenantPlanId,
        licenseStatus: item.tenantLicenseStatus,
        leadCount: 0,
        pipelineValue: 0,
        closedValue: 0,
        closedCount: 0,
        waitingReplyCount: 0,
        aiPausedCount: 0,
      };
      tenantMap.set(item.tenantId, tb);
    }
    tb.leadCount += 1;
    tb.pipelineValue += val;
    if (stage === 'fechado') {
      tb.closedValue += val;
      tb.closedCount += 1;
    }
    if (item.isWaitingReply) tb.waitingReplyCount += 1;
    if (item.lead.aiPaused) tb.aiPausedCount += 1;
  }

  const byTenant = [...tenantMap.values()].sort(
    (a, b) => b.pipelineValue - a.pipelineValue || b.leadCount - a.leadCount || a.tenantName.localeCompare(b.tenantName, 'pt-BR'),
  );
  const tenantsWithLeadsCount = byTenant.filter((t) => t.leadCount > 0).length;

  return {
    totalLeads: leads.length,
    totalPipelineValue,
    closedValue,
    closedCount,
    activeLeadsCount: leads.length - closedCount,
    waitingReplyCount,
    aiPausedCount,
    tenantsWithLeadsCount,
    totalTenantsCount: tenants.length,
    byStage,
    byTenant,
  };
}

export function filterAndSortSuperCrmLeads(
  leads: readonly SuperCrmLeadRecord[],
  filters: SuperCrmFilterState,
): SuperCrmLeadRecord[] {
  const q = filters.query.trim().toLowerCase();
  const minVal = parseOptionalAmount(filters.minValue);
  const maxVal = parseOptionalAmount(filters.maxValue);
  const targetTag = filters.tag !== 'all' ? filters.tag.trim().toLowerCase() : null;

  const filtered = leads.filter((item) => {
    if (filters.tenantId !== 'all' && item.tenantId !== filters.tenantId) return false;
    if (filters.nicheId !== 'all' && item.nicheId !== filters.nicheId) return false;
    if (filters.stage !== 'all' && item.lead.stage !== filters.stage) return false;
    if (filters.aiMode === 'active' && item.lead.aiPaused) return false;
    if (filters.aiMode === 'paused' && !item.lead.aiPaused) return false;
    if (filters.waitingOnly && !item.isWaitingReply) return false;
    if (filters.planId !== 'all' && item.tenantPlanId !== filters.planId) return false;
    if (filters.licenseStatus !== 'all' && item.tenantLicenseStatus !== filters.licenseStatus) {
      return false;
    }
    const leadAmount = Number.isFinite(item.lead.creditAmount) ? item.lead.creditAmount : 0;
    if (minVal !== null && leadAmount < minVal) return false;
    if (maxVal !== null && leadAmount > maxVal) return false;
    if (filters.assignee === 'unassigned') {
      if (item.lead.assignee && item.lead.assignee.trim().length > 0) return false;
    } else if (filters.assignee !== 'all') {
      if ((item.lead.assignee ?? '').trim().toLowerCase() !== filters.assignee.trim().toLowerCase()) {
        return false;
      }
    }
    if (targetTag) {
      const hasTag = (item.lead.tags ?? []).some((t) => t.trim().toLowerCase() === targetTag);
      if (!hasTag) return false;
    }
    if (q) {
      const haystack = [
        item.lead.name,
        item.lead.phone,
        item.lead.jid ?? '',
        item.lead.category,
        item.lead.notes,
        item.lead.assignee ?? '',
        ...(item.lead.tags ?? []),
        item.tenantName,
        item.tenantSlug,
        item.nicheName,
        item.tenantPlanId,
        item.tenantLicenseStatus,
        item.lastMessagePreview,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    switch (filters.sortBy) {
      case 'value_desc':
        return (b.lead.creditAmount || 0) - (a.lead.creditAmount || 0) || a.lead.name.localeCompare(b.lead.name, 'pt-BR');
      case 'value_asc':
        return (a.lead.creditAmount || 0) - (b.lead.creditAmount || 0) || a.lead.name.localeCompare(b.lead.name, 'pt-BR');
      case 'name':
        return a.lead.name.localeCompare(b.lead.name, 'pt-BR');
      case 'tenant':
        return a.tenantName.localeCompare(b.tenantName, 'pt-BR') || a.lead.name.localeCompare(b.lead.name, 'pt-BR');
      case 'recent':
      default: {
        const waitingDiff = Number(b.isWaitingReply) - Number(a.isWaitingReply);
        if (waitingDiff !== 0) return waitingDiff;
        const recDiff = getLeadRecencyMs(b.lead) - getLeadRecencyMs(a.lead);
        if (recDiff !== 0) return recDiff;
        return (b.lead.creditAmount || 0) - (a.lead.creditAmount || 0);
      }
    }
  });
}

function escapeCsvCell(raw: string | number | boolean | null | undefined): string {
  const str = String(raw ?? '').replace(/\r?\n/g, ' ');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",;]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildSuperCrmCsv(leads: readonly SuperCrmLeadRecord[]): string {
  const header = [
    'Tenant',
    'Nicho',
    'Plano',
    'Status Licença',
    'Lead',
    'Telefone',
    'Categoria',
    'Etapa',
    'Valor (R$)',
    'IA',
    'Aguardando Resposta',
    'Responsável',
    'Tags',
    'Última Interação',
    'Notas',
  ].join(';');

  const rows = leads.map((item) =>
    [
      escapeCsvCell(item.tenantName),
      escapeCsvCell(item.nicheName),
      escapeCsvCell(item.tenantPlanId),
      escapeCsvCell(item.tenantLicenseStatus),
      escapeCsvCell(item.lead.name),
      escapeCsvCell(item.lead.phone),
      escapeCsvCell(item.lead.category),
      escapeCsvCell(SUPER_CRM_STAGE_LABELS[item.lead.stage] ?? item.lead.stage),
      escapeCsvCell(item.lead.creditAmount ?? 0),
      escapeCsvCell(item.lead.aiPaused ? 'Pausada' : 'Ativa'),
      escapeCsvCell(item.isWaitingReply ? 'Sim' : 'Não'),
      escapeCsvCell(item.lead.assignee ?? ''),
      escapeCsvCell((item.lead.tags ?? []).join(', ')),
      escapeCsvCell(item.lead.lastInteraction ?? ''),
      escapeCsvCell(item.lead.notes ?? ''),
    ].join(';'),
  );

  return `\uFEFF${[header, ...rows].join('\n')}`;
}
