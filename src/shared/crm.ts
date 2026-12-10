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
