import type { Lead, LeadStage } from './consortium.js';

export const CRM_STAGE_ORDER: LeadStage[] = [
  'novo',
  'qualificado',
  'simulacao',
  'proposta',
  'fechado',
];

export interface KanbanColumnData {
  stage: LeadStage;
  label: string;
  leads: Lead[];
  totalVolumeBRL: number;
  activeAiCount: number;
}

export function buildKanbanColumns(
  leads: Lead[],
  stageLabels: Record<LeadStage, string>,
): KanbanColumnData[] {
  return CRM_STAGE_ORDER.map((stage) => {
    const colLeads = leads.filter((l) => l.stage === stage);
    const totalVolumeBRL = colLeads.reduce((sum, l) => sum + (l.creditAmount || 0), 0);
    const activeAiCount = colLeads.filter((l) => !l.aiPaused).length;
    return {
      stage,
      label: stageLabels[stage] ?? stage,
      leads: colLeads,
      totalVolumeBRL: Math.round(totalVolumeBRL * 100) / 100,
      activeAiCount,
    };
  });
}

export function getAdjacentStage(
  current: LeadStage,
  direction: 'prev' | 'next',
): LeadStage | null {
  const idx = CRM_STAGE_ORDER.indexOf(current);
  if (idx === -1) return null;
  const targetIdx = direction === 'next' ? idx + 1 : idx - 1;
  if (targetIdx < 0 || targetIdx >= CRM_STAGE_ORDER.length) return null;
  return CRM_STAGE_ORDER[targetIdx];
}

export type CrmQuickStatusFilter = 'todos' | 'novo' | 'em_atendimento' | 'ganho' | 'perdido';

export function isLeadLost(lead: Pick<Lead, 'tags'>): boolean {
  return Array.isArray(lead.tags) && lead.tags.some((t) => t.trim().toLowerCase() === 'perdido');
}

export function toggleLeadLostTag(tags: string[] | undefined, lost: boolean): string[] {
  const cleaned = (Array.isArray(tags) ? tags : []).filter(
    (t) => t.trim().toLowerCase() !== 'perdido',
  );
  return lost ? [...cleaned, 'perdido'] : cleaned;
}

export function matchesQuickStatusFilter(
  lead: Pick<Lead, 'stage' | 'tags'>,
  statusFilter: CrmQuickStatusFilter,
): boolean {
  if (statusFilter === 'todos') return true;
  const lost = isLeadLost(lead);
  if (statusFilter === 'perdido') return lost;
  if (lost) return false;
  if (statusFilter === 'ganho') return lead.stage === 'fechado';
  if (statusFilter === 'novo') return lead.stage === 'novo';
  return lead.stage === 'qualificado' || lead.stage === 'simulacao' || lead.stage === 'proposta';
}

export function countLeadsByQuickStatus(
  leads: Array<Pick<Lead, 'stage' | 'tags'>>,
): Record<CrmQuickStatusFilter, number> {
  const counts: Record<CrmQuickStatusFilter, number> = {
    todos: leads.length,
    novo: 0,
    em_atendimento: 0,
    ganho: 0,
    perdido: 0,
  };
  for (const lead of leads) {
    if (isLeadLost(lead)) {
      counts.perdido += 1;
    } else if (lead.stage === 'fechado') {
      counts.ganho += 1;
    } else if (lead.stage === 'novo') {
      counts.novo += 1;
    } else {
      counts.em_atendimento += 1;
    }
  }
  return counts;
}

function escapeCsvCell(raw: string | number | boolean | undefined): string {
  const str = String(raw ?? '').replace(/\r?\n/g, ' ').trim();
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (safe.includes(',') || safe.includes('"') || safe.includes(';')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportLeadsToCsv(
  leads: Lead[],
  stageLabels: Record<LeadStage, string>,
  categoryLabels: Record<string, string>,
): string {
  const headers = [
    'ID',
    'Cliente',
    'WhatsApp',
    'Categoria',
    'Valor_BRL',
    'Prazo_Meses',
    'Etapa',
    'IA_Ativa',
    'Ultima_Interacao',
    'Observacoes',
  ];
  const rows = leads.map((lead) =>
    [
      lead.id,
      lead.name,
      lead.phone,
      categoryLabels[lead.category] ?? lead.category,
      lead.creditAmount.toFixed(2),
      lead.termMonths,
      stageLabels[lead.stage] ?? lead.stage,
      lead.aiPaused ? 'Pausada' : 'Ativa',
      lead.lastInteraction,
      lead.notes,
    ]
      .map(escapeCsvCell)
      .join(','),
  );
  return `\uFEFF${[headers.join(','), ...rows].join('\n')}`;
}
