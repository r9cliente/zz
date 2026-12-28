import type { Lead } from './consortium.js';
import type { AgentTeamMember, TrainingQaItem } from './agentPlatform.js';
import type { TenantMascotSalesBrain } from './mascotSalesBrain.js';
import {
  formatScheduleSummaryPt,
  getAgentEffectiveStatus,
  getAgentVersionHistory,
  type AgentEffectiveStatus,
  type AgentVersionSnapshot,
} from './agentVersioningAndSchedule.js';

export interface AgentPerformanceRow {
  agentId: string;
  name: string;
  role: string;
  isEntryAgent: boolean;
  effectiveStatus: AgentEffectiveStatus;
  scheduleSummary: string;
  promptActive: boolean;
  conversationsCount: number;
  aiMessagesCount: number;
  closedCount: number;
  conversionRatePct: number;
  pipelineValueBRL: number;
  versionsCount: number;
}

export interface MascotPerformanceSummary {
  mascotName: string;
  enabled: boolean;
  activeCommands: number;
  totalCommands: number;
  activeMaterials: number;
  totalMaterials: number;
  activeObjections: number;
  totalObjections: number;
  approvedKnowledgeCount: number;
  pendingTrainingCount: number;
}

export interface AgentPerformanceReport {
  generatedAt: string;
  timezone: string;
  totalLeads: number;
  totalClosed: number;
  overallConversionPct: number;
  agents: AgentPerformanceRow[];
  mascot: MascotPerformanceSummary;
}

function leadMatchesAgent(lead: Lead, member: AgentTeamMember): boolean {
  const haystack = [
    lead.notes ?? '',
    ...lead.messages.map((m) => m.text),
    lead.assignee ?? '',
  ]
    .join(' ')
    .toLowerCase();

  if (member.handoffTriggers.some((t) => t.trim().length >= 3 && haystack.includes(t.trim().toLowerCase()))) {
    return true;
  }
  const firstWord = member.name.split(/[\s·-]+/)[0]?.toLowerCase() ?? '';
  if (firstWord.length >= 3 && haystack.includes(firstWord)) {
    return true;
  }
  return false;
}

export function buildAgentPerformanceReport(params: {
  leads: readonly Lead[];
  agentTeam: readonly AgentTeamMember[];
  trainingItems: readonly TrainingQaItem[];
  versions?: readonly AgentVersionSnapshot[];
  mascotBrain?: TenantMascotSalesBrain | null;
  timezone?: string;
  now?: Date;
}): AgentPerformanceReport {
  const now = params.now ?? new Date();
  const timezone = params.timezone || 'America/Sao_Paulo';
  const entryAgent =
    params.agentTeam.find((a) => a.isEntryAgent) ?? params.agentTeam[0] ?? null;

  const buckets = new Map<string, Lead[]>();
  for (const member of params.agentTeam) {
    buckets.set(member.id, []);
  }

  for (const lead of params.leads) {
    let matchedMember: AgentTeamMember | undefined;
    for (const member of params.agentTeam) {
      if (member.isEntryAgent) continue;
      if (leadMatchesAgent(lead, member)) {
        matchedMember = member;
        break;
      }
    }
    const target = matchedMember ?? entryAgent;
    if (target) {
      buckets.get(target.id)?.push(lead);
    }
  }

  const agents: AgentPerformanceRow[] = params.agentTeam.map((member) => {
    const memberLeads = buckets.get(member.id) ?? [];
    const conversationsCount = memberLeads.length;
    const aiMessagesCount = memberLeads.reduce(
      (sum, lead) => sum + lead.messages.filter((m) => m.sender === 'ia').length,
      0,
    );
    const closedCount = memberLeads.filter((l) => l.stage === 'fechado').length;
    const conversionRatePct =
      conversationsCount > 0 ? Math.round((closedCount / conversationsCount) * 100) : 0;
    const pipelineValueBRL = memberLeads.reduce(
      (sum, l) => sum + (Number.isFinite(l.creditAmount) ? l.creditAmount : 0),
      0,
    );
    return {
      agentId: member.id,
      name: member.name,
      role: member.role,
      isEntryAgent: member.isEntryAgent,
      effectiveStatus: getAgentEffectiveStatus(member, now, timezone),
      scheduleSummary: formatScheduleSummaryPt(member.schedule),
      promptActive: member.promptEnabled !== false,
      conversationsCount,
      aiMessagesCount,
      closedCount,
      conversionRatePct,
      pipelineValueBRL,
      versionsCount: getAgentVersionHistory(params.versions, member.id).length,
    };
  });

  const totalLeads = params.leads.length;
  const totalClosed = params.leads.filter((l) => l.stage === 'fechado').length;
  const overallConversionPct = totalLeads > 0 ? Math.round((totalClosed / totalLeads) * 100) : 0;

  const brain = params.mascotBrain;
  const mascot: MascotPerformanceSummary = {
    mascotName: brain?.profile.mascotName || 'Mascote Vendedor',
    enabled: brain ? brain.profile.enabled !== false : true,
    activeCommands: brain ? brain.commands.filter((c) => c.active).length : 0,
    totalCommands: brain ? brain.commands.length : 0,
    activeMaterials: brain ? brain.materials.filter((m) => m.enabled).length : 0,
    totalMaterials: brain ? brain.materials.length : 0,
    activeObjections: brain ? brain.objections.filter((o) => o.enabled).length : 0,
    totalObjections: brain ? brain.objections.length : 0,
    approvedKnowledgeCount: params.trainingItems.filter(
      (t) => t.status === 'approved' && t.enabled !== false,
    ).length,
    pendingTrainingCount: params.trainingItems.filter(
      (t) => t.status === 'pending' && t.enabled !== false,
    ).length,
  };

  return {
    generatedAt: now.toISOString(),
    timezone,
    totalLeads,
    totalClosed,
    overallConversionPct,
    agents,
    mascot,
  };
}

function escapeCsv(val: string | number): string {
  const str = String(val ?? '');
  if (/[",;\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildAgentPerformanceCsv(report: AgentPerformanceReport): string {
  const header = [
    'Agente',
    'Cargo',
    'Principal',
    'Status',
    'Agenda',
    'Instrução Ativa',
    'Conversas',
    'Mensagens IA',
    'Fechamentos',
    'Conversão (%)',
    'Pipeline (R$)',
    'Versões Salvas',
  ];
  const rows = report.agents.map((a) => [
    a.name,
    a.role,
    a.isEntryAgent ? 'Sim' : 'Não',
    a.effectiveStatus === 'ativo'
      ? 'Ativo'
      : a.effectiveStatus === 'fora_do_horario'
        ? 'Fora do horário'
        : 'Pausado',
    a.scheduleSummary,
    a.promptActive ? 'Sim' : 'Não',
    a.conversationsCount,
    a.aiMessagesCount,
    a.closedCount,
    a.conversionRatePct,
    Math.round(a.pipelineValueBRL),
    a.versionsCount,
  ]);
  return [header, ...rows].map((row) => row.map(escapeCsv).join(';')).join('\n');
}
