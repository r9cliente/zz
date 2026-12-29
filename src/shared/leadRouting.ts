import type { Lead, LeadStage } from './consortium.js';
import { isLeadLost } from './crm.js';
import { isLeadWaitingReply } from './inbox.js';
import {
  DEFAULT_SLA_CRITICAL_MIN,
  DEFAULT_SLA_WARNING_MIN,
  computeLeadSlaStatus,
  stripControlChars,
  type SlaThresholds,
  type ValidationResult,
} from './teamOps.js';

import { extractLeadGeoAndDoc } from './pixReminders.js';

export type RoutingStrategy =
  | 'balanceado'
  | 'round_robin'
  | 'afinidade'
  | 'regiao_especialidade'
  | 'valor_prioritario';

export type RoutingScope = 'unassigned_only' | 'sla_alert' | 'rebalance_all';

export interface RoutingAttendantConfig {
  id: string;
  name: string;
  available: boolean;
  maxCapacity: number;
  weight: number;
  skills: string[];
  regions?: string[];
  senior?: boolean;
}

export interface LeadRoutingConfig {
  strategy: RoutingStrategy;
  scope: RoutingScope;
  respectCapacity: boolean;
  highValueThresholdBRL: number;
  prioritizeWaitingReply: boolean;
  preferRegionMatch?: boolean;
  strictRegionMode?: boolean;
}

export interface LeadRegionProfile {
  city: string;
  neighborhood: string;
  uf: string;
  macroRegion: string;
  ddd: string;
  displayLabel: string | null;
  matchTokens: string[];
}

export interface LeadUrgencyScore {
  score: number;
  level: 'critico' | 'alta' | 'normal';
  waitingMinutes: number;
  slaLevel: 'ok' | 'warning' | 'critical';
  waitingReply: boolean;
  reasonTags: string[];
}

export interface PlannedLeadAssignment {
  leadId: string;
  leadName: string;
  stage: LeadStage;
  category: string;
  creditAmount: number;
  previousAssignee: string | null;
  targetAssignee: string;
  reason: string;
  urgencyScore: number;
  urgencyLevel: 'critico' | 'alta' | 'normal';
  waitingMinutes: number;
  skillMatched: boolean;
  regionMatched?: boolean;
  regionLabel?: string | null;
}

export interface UnroutedLeadItem {
  leadId: string;
  leadName: string;
  reason: string;
}

export interface AttendantLoadSummary {
  attendantId: string;
  name: string;
  available: boolean;
  maxCapacity: number;
  weight: number;
  senior: boolean;
  skills: string[];
  regions: string[];
  beforeActiveCount: number;
  afterActiveCount: number;
  addedCount: number;
  removedCount: number;
  regionMatchesAdded: number;
  skillMatchesAdded: number;
  beforeLoadPercent: number;
  afterLoadPercent: number;
  waitingCountAfter: number;
  pipelineBRLAfter: number;
}

export interface LeadRoutingPlan {
  strategy: RoutingStrategy;
  scope: RoutingScope;
  generatedAt: string;
  assignments: PlannedLeadAssignment[];
  unrouted: UnroutedLeadItem[];
  attendantSummaries: AttendantLoadSummary[];
  metrics: {
    totalActiveLeads: number;
    totalCandidates: number;
    unassignedActiveCount: number;
    slaAlertActiveCount: number;
    assignedCount: number;
    unroutedCount: number;
    regionMatchedCount: number;
    skillMatchedCount: number;
    balanceScoreBefore: number;
    balanceScoreAfter: number;
    balanceDelta: number;
    projectedMaxLoadPercent: number;
  };
  headline: string;
}

export interface RoutingAssignmentPayload {
  leadId: string;
  assignee: string;
  reason?: string;
}

export interface ValidatedRoutingApplyInput {
  strategy: RoutingStrategy;
  assignments: RoutingAssignmentPayload[];
}

export interface SwarmHexNode {
  id: string;
  name: string;
  initials: string;
  x: number;
  y: number;
  angleRad: number;
  available: boolean;
  senior: boolean;
  loadPercent: number;
  beforeLoadPercent: number;
  beforeCount: number;
  afterCount: number;
  maxCapacity: number;
  addedCount: number;
  removedCount: number;
  regionMatchesAdded: number;
  skillMatchesAdded: number;
  regions: string[];
  skills: string[];
  pipelineBRLAfter: number;
  status: 'paused' | 'ok' | 'warning' | 'critical';
  clusterLeads: Array<{
    leadId: string;
    leadName: string;
    urgencyLevel: 'critico' | 'alta' | 'normal';
    x: number;
    y: number;
    regionMatched: boolean;
    skillMatched: boolean;
  }>;
}

export interface SwarmHexLink {
  id: string;
  targetId: string;
  targetName: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cx: number;
  cy: number;
  flowCount: number;
  hasRegionMatch: boolean;
  hasSkillMatch: boolean;
  active: boolean;
}

export interface SwarmTopologyData {
  viewBoxWidth: number;
  viewBoxHeight: number;
  hubX: number;
  hubY: number;
  hubRadius: number;
  nodeRadius: number;
  nodes: SwarmHexNode[];
  links: SwarmHexLink[];
}

export const MAX_ROUTING_ASSIGNMENTS_BATCH = 100;

export const DEFAULT_ROUTING_CONFIG: LeadRoutingConfig = {
  strategy: 'regiao_especialidade',
  scope: 'unassigned_only',
  respectCapacity: true,
  highValueThresholdBRL: 15000,
  prioritizeWaitingReply: true,
  preferRegionMatch: true,
  strictRegionMode: false,
};

function normalizeToken(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
}

function isLeadOpenForRouting(lead: Lead): boolean {
  if (lead.stage === 'fechado') return false;
  if (isLeadLost(lead)) return false;
  return true;
}

const STAGE_URGENCY_BONUS: Record<LeadStage, number> = {
  novo: 10,
  qualificado: 16,
  simulacao: 24,
  proposta: 32,
  fechado: 0,
};

export function scoreLeadUrgency(
  lead: Lead,
  slaThresholds: SlaThresholds = {
    warningMinutes: DEFAULT_SLA_WARNING_MIN,
    criticalMinutes: DEFAULT_SLA_CRITICAL_MIN,
  },
  nowMs: number = Date.now(),
): LeadUrgencyScore {
  const waitingReply = isLeadWaitingReply(lead);
  const sla = computeLeadSlaStatus(lead, slaThresholds, nowMs);
  const waitingMinutes = Math.max(0, Math.round(sla.waitingMinutes ?? 0));
  const slaLevel: 'ok' | 'warning' | 'critical' =
    sla.level === 'critical' ? 'critical' : sla.level === 'warning' ? 'warning' : 'ok';

  let score = STAGE_URGENCY_BONUS[lead.stage] ?? 10;
  const reasonTags: string[] = [];

  if (slaLevel === 'critical') {
    score += 42;
    reasonTags.push(`SLA crítico (${waitingMinutes} min)`);
  } else if (slaLevel === 'warning') {
    score += 24;
    reasonTags.push(`SLA atenção (${waitingMinutes} min)`);
  } else if (waitingReply) {
    score += 14;
    reasonTags.push('Aguardando resposta');
  }

  if (lead.aiPaused) {
    score += 12;
    reasonTags.push('IA pausada');
  }

  if (lead.creditAmount >= 50000) {
    score += 18;
    reasonTags.push('Alto valor');
  } else if (lead.creditAmount >= 15000) {
    score += 10;
    reasonTags.push('Ticket médio+');
  }

  if (lead.stage === 'proposta') {
    reasonTags.push('Etapa proposta');
  } else if (lead.stage === 'simulacao') {
    reasonTags.push('Etapa simulação');
  }

  const finalScore = clamp(Math.round(score), 0, 100);
  const level: LeadUrgencyScore['level'] =
    finalScore >= 65 || slaLevel === 'critical'
      ? 'critico'
      : finalScore >= 38 || slaLevel === 'warning'
        ? 'alta'
        : 'normal';

  return {
    score: finalScore,
    level,
    waitingMinutes,
    slaLevel,
    waitingReply,
    reasonTags,
  };
}

export function computeLoadBalanceScore(loads: number[]): number {
  if (loads.length <= 1) return 100;
  const total = loads.reduce((sum, v) => sum + v, 0);
  if (total === 0) return 100;
  const mean = total / loads.length;
  const variance = loads.reduce((sum, v) => sum + (v - mean) ** 2, 0) / loads.length;
  const stdDev = Math.sqrt(variance);
  const cv = stdDev / mean; // 0 = perfectly balanced
  return clamp(Math.round((1 - Math.min(1, cv)) * 100), 0, 100);
}

const DDD_TO_UF: Record<string, string> = {
  '11': 'SP', '12': 'SP', '13': 'SP', '14': 'SP', '15': 'SP', '16': 'SP', '17': 'SP', '18': 'SP', '19': 'SP',
  '21': 'RJ', '22': 'RJ', '24': 'RJ',
  '27': 'ES', '28': 'ES',
  '31': 'MG', '32': 'MG', '33': 'MG', '34': 'MG', '35': 'MG', '37': 'MG', '38': 'MG',
  '41': 'PR', '42': 'PR', '43': 'PR', '44': 'PR', '45': 'PR', '46': 'PR',
  '47': 'SC', '48': 'SC', '49': 'SC',
  '51': 'RS', '53': 'RS', '54': 'RS', '55': 'RS',
  '61': 'DF', '62': 'GO', '64': 'GO', '63': 'TO', '65': 'MT', '66': 'MT', '67': 'MS',
  '68': 'AC', '69': 'RO',
  '71': 'BA', '73': 'BA', '74': 'BA', '75': 'BA', '77': 'BA', '79': 'SE',
  '81': 'PE', '87': 'PE', '82': 'AL', '83': 'PB', '84': 'RN', '85': 'CE', '88': 'CE', '86': 'PI', '89': 'PI',
  '91': 'PA', '93': 'PA', '94': 'PA', '92': 'AM', '97': 'AM', '95': 'RR', '96': 'AP', '98': 'MA', '99': 'MA',
};

const UF_TO_MACRO_REGION: Record<string, string> = {
  SP: 'Sudeste', RJ: 'Sudeste', MG: 'Sudeste', ES: 'Sudeste',
  PR: 'Sul', SC: 'Sul', RS: 'Sul',
  DF: 'Centro-Oeste', GO: 'Centro-Oeste', MT: 'Centro-Oeste', MS: 'Centro-Oeste',
  BA: 'Nordeste', SE: 'Nordeste', PE: 'Nordeste', AL: 'Nordeste', PB: 'Nordeste',
  RN: 'Nordeste', CE: 'Nordeste', PI: 'Nordeste', MA: 'Nordeste',
  AM: 'Norte', PA: 'Norte', AC: 'Norte', RO: 'Norte', RR: 'Norte', AP: 'Norte', TO: 'Norte',
};

function extractDddFromPhone(phone: string | undefined): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('55') && digits.length >= 12) {
    return digits.slice(2, 4);
  }
  if (digits.length === 10 || digits.length === 11) {
    return digits.slice(0, 2);
  }
  return '';
}

export function extractLeadRegionProfile(lead: Lead): LeadRegionProfile {
  const geo = extractLeadGeoAndDoc(lead);
  const customRegiao = Object.entries(lead.customFields ?? {}).find(
    ([key, val]) => typeof val === 'string' && val.trim() && /regi[aã]o|zona|polo/i.test(key),
  )?.[1]?.trim() ?? '';

  const ddd = extractDddFromPhone(lead.phone);
  const inferredUf = geo.state && geo.state.length === 2 ? geo.state.toUpperCase() : (DDD_TO_UF[ddd] ?? '');
  const macroRegion = UF_TO_MACRO_REGION[inferredUf] ?? '';

  const tokenSet = new Set<string>();
  const addToken = (val: string) => {
    const clean = normalizeToken(val);
    if (clean) tokenSet.add(clean);
  };

  addToken(geo.city);
  addToken(geo.neighborhood);
  addToken(inferredUf);
  addToken(macroRegion);
  addToken(customRegiao);
  if (ddd) {
    addToken(ddd);
    addToken(`ddd ${ddd}`);
  }
  for (const tag of lead.tags ?? []) {
    const cleanTag = normalizeToken(tag);
    if (cleanTag && (UF_TO_MACRO_REGION[tag.trim().toUpperCase()] || cleanTag.includes('zona ') || cleanTag.includes('regiao ') || cleanTag.includes('sudeste') || cleanTag.includes('nordeste') || cleanTag.includes('centro-oeste') || cleanTag === 'sul' || cleanTag === 'norte')) {
      addToken(tag);
    }
  }

  let displayLabel: string | null = null;
  if (geo.city && inferredUf) {
    displayLabel = `${geo.city} · ${inferredUf}`;
  } else if (geo.city) {
    displayLabel = geo.city;
  } else if (geo.neighborhood && inferredUf) {
    displayLabel = `${geo.neighborhood} · ${inferredUf}`;
  } else if (customRegiao) {
    displayLabel = customRegiao;
  } else if (inferredUf && macroRegion) {
    displayLabel = ddd ? `DDD ${ddd} (${inferredUf} · ${macroRegion})` : `${inferredUf} · ${macroRegion}`;
  }

  return {
    city: geo.city,
    neighborhood: geo.neighborhood,
    uf: inferredUf,
    macroRegion,
    ddd,
    displayLabel,
    matchTokens: [...tokenSet],
  };
}

export function collectAvailableRegionTokens(leads: readonly Lead[]): string[] {
  const counts = new Map<string, { label: string; count: number }>();
  const bump = (raw: string) => {
    const label = raw.trim();
    if (!label) return;
    const key = normalizeToken(label);
    const prev = counts.get(key);
    if (prev) {
      prev.count += 1;
    } else {
      counts.set(key, { label, count: 1 });
    }
  };

  for (const lead of leads) {
    const profile = extractLeadRegionProfile(lead);
    if (profile.uf) bump(profile.uf);
    if (profile.macroRegion) bump(profile.macroRegion);
    if (profile.city) bump(profile.city);
  }

  return [...counts.values()]
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'pt-BR'))
    .slice(0, 12)
    .map((entry) => entry.label);
}

function scoreRegionMatches(
  profile: LeadRegionProfile,
  attendant: RoutingAttendantConfig,
): { score: number; matched: string[] } {
  const regions = attendant.regions ?? [];
  if (regions.length === 0 || profile.matchTokens.length === 0) {
    return { score: 0, matched: [] };
  }

  const cityNorm = normalizeToken(profile.city);
  const neighNorm = normalizeToken(profile.neighborhood);
  const ufNorm = normalizeToken(profile.uf);
  const macroNorm = normalizeToken(profile.macroRegion);
  const dddNorm = normalizeToken(profile.ddd);

  let score = 0;
  const matched: string[] = [];

  for (const rawRegion of regions) {
    const clean = normalizeToken(rawRegion);
    if (!clean) continue;

    if (neighNorm && (neighNorm === clean || neighNorm.includes(clean))) {
      score += 180;
      matched.push(rawRegion);
    } else if (cityNorm && (cityNorm === clean || cityNorm.includes(clean) || clean.includes(cityNorm))) {
      score += 150;
      matched.push(rawRegion);
    } else if (dddNorm && (clean === dddNorm || clean === `ddd ${dddNorm}`)) {
      score += 130;
      matched.push(rawRegion);
    } else if (ufNorm && clean === ufNorm) {
      score += 110;
      matched.push(rawRegion);
    } else if (macroNorm && (clean === macroNorm || macroNorm.includes(clean))) {
      score += 75;
      matched.push(rawRegion);
    } else if (profile.matchTokens.some((t) => t === clean || (clean.length >= 4 && t.includes(clean)))) {
      score += 90;
      matched.push(rawRegion);
    }
  }

  return { score, matched };
}

function scoreSkillMatches(
  lead: Lead,
  attendant: RoutingAttendantConfig,
): { score: number; matched: string[] } {
  if (!attendant.skills || attendant.skills.length === 0) return { score: 0, matched: [] };
  const categoryToken = normalizeToken(lead.category);
  const stageToken = normalizeToken(lead.stage);
  const tagTokens = (lead.tags ?? []).map((t) => normalizeToken(t)).filter(Boolean);
  const customTokens = Object.values(lead.customFields ?? {})
    .map((v) => (typeof v === 'string' ? normalizeToken(v) : ''))
    .filter(Boolean);

  let score = 0;
  const matched: string[] = [];

  for (const skill of attendant.skills) {
    const clean = normalizeToken(skill);
    if (!clean) continue;
    if (categoryToken && (categoryToken === clean || categoryToken.includes(clean) || clean.includes(categoryToken))) {
      score += 120;
      matched.push(skill);
    } else if (tagTokens.some((t) => t === clean || t.includes(clean) || clean.includes(t))) {
      score += 100;
      matched.push(skill);
    } else if (clean.length >= 4 && customTokens.some((t) => t.includes(clean))) {
      score += 70;
      matched.push(skill);
    } else if (stageToken && stageToken === clean) {
      score += 40;
      matched.push(skill);
    }
  }
  return { score, matched };
}

export function seedAttendantsFromLeads(
  leads: Lead[],
  operatorName?: string,
): RoutingAttendantConfig[] {
  const names = new Map<string, string>();
  const add = (raw?: string) => {
    const clean = raw?.trim();
    if (!clean) return;
    const key = normalizeToken(clean);
    if (!names.has(key)) names.set(key, clean);
  };

  add(operatorName);
  for (const lead of leads) {
    add(lead.assignee);
  }

  return [...names.values()].map((name, idx) => ({
    id: `att-${normalizeToken(name).replace(/[^a-z0-9]+/g, '-') || idx}`,
    name,
    available: true,
    maxCapacity: 15,
    weight: 1,
    skills: [],
    regions: [],
    senior: idx === 0,
  }));
}

export function buildLeadRoutingPlan(input: {
  leads: Lead[];
  attendants: RoutingAttendantConfig[];
  config: LeadRoutingConfig;
  slaThresholds?: SlaThresholds;
  nowMs?: number;
}): LeadRoutingPlan {
  const { leads, attendants, config } = input;
  const nowMs = input.nowMs ?? Date.now();
  const slaThresholds = input.slaThresholds ?? {
    warningMinutes: DEFAULT_SLA_WARNING_MIN,
    criticalMinutes: DEFAULT_SLA_CRITICAL_MIN,
  };

  const openLeads = leads.filter(isLeadOpenForRouting);
  const urgencyMap = new Map<string, LeadUrgencyScore>();
  for (const lead of openLeads) {
    urgencyMap.set(lead.id, scoreLeadUrgency(lead, slaThresholds, nowMs));
  }

  const unassignedActiveCount = openLeads.filter((l) => !l.assignee?.trim()).length;
  const slaAlertActiveCount = openLeads.filter((l) => {
    const u = urgencyMap.get(l.id);
    return u && (u.slaLevel === 'critical' || u.slaLevel === 'warning');
  }).length;

  // Build mutable attendant load map
  const attendantByKey = new Map<string, RoutingAttendantConfig>();
  const beforeCount = new Map<string, number>();
  const afterCount = new Map<string, number>();
  const addedCount = new Map<string, number>();
  const removedCount = new Map<string, number>();
  const regionMatchesAdded = new Map<string, number>();
  const skillMatchesAdded = new Map<string, number>();
  const rrCredits = new Map<string, number>();
  const regionProfileMap = new Map<string, LeadRegionProfile>();

  for (const lead of openLeads) {
    regionProfileMap.set(lead.id, extractLeadRegionProfile(lead));
  }

  for (const att of attendants) {
    const key = normalizeToken(att.name);
    attendantByKey.set(key, att);
    beforeCount.set(key, 0);
    afterCount.set(key, 0);
    addedCount.set(key, 0);
    removedCount.set(key, 0);
    regionMatchesAdded.set(key, 0);
    skillMatchesAdded.set(key, 0);
    rrCredits.set(key, 0);
  }

  for (const lead of openLeads) {
    const key = normalizeToken(lead.assignee ?? '');
    if (key && beforeCount.has(key)) {
      beforeCount.set(key, (beforeCount.get(key) ?? 0) + 1);
      afterCount.set(key, (afterCount.get(key) ?? 0) + 1);
    }
  }

  // Select candidate leads according to scope
  const candidates = openLeads.filter((lead) => {
    const hasAssignee = Boolean(lead.assignee?.trim());
    const urgency = urgencyMap.get(lead.id)!;
    if (config.scope === 'unassigned_only') return !hasAssignee;
    if (config.scope === 'sla_alert') {
      return !hasAssignee || urgency.slaLevel === 'critical' || urgency.slaLevel === 'warning';
    }
    return true; // rebalance_all
  });

  // Sort candidates highest urgency & value first
  candidates.sort((a, b) => {
    const ua = urgencyMap.get(a.id)!;
    const ub = urgencyMap.get(b.id)!;
    if (config.prioritizeWaitingReply && ua.waitingReply !== ub.waitingReply) {
      return ua.waitingReply ? -1 : 1;
    }
    if (ub.score !== ua.score) return ub.score - ua.score;
    return b.creditAmount - a.creditAmount;
  });

  const eligibleAttendants = attendants.filter((a) => a.available && a.name.trim().length > 0);
  const availableKeys = eligibleAttendants.map((a) => normalizeToken(a.name));
  const balanceScoreBefore = computeLoadBalanceScore(
    availableKeys.map((k) => beforeCount.get(k) ?? 0),
  );

  // If rebalancing all, virtually free candidate leads owned by eligible attendants before re-assigning
  if (config.scope === 'rebalance_all') {
    for (const lead of candidates) {
      const prevKey = normalizeToken(lead.assignee ?? '');
      if (prevKey && afterCount.has(prevKey)) {
        afterCount.set(prevKey, Math.max(0, (afterCount.get(prevKey) ?? 0) - 1));
      }
    }
  }

  // Dynamic high-value threshold: use configured or 75th percentile if higher
  const sortedAmounts = openLeads.map((l) => l.creditAmount).sort((a, b) => a - b);
  const p75 =
    sortedAmounts.length > 0
      ? sortedAmounts[Math.floor(sortedAmounts.length * 0.75)] ?? 0
      : 0;
  const vipThreshold = Math.max(config.highValueThresholdBRL, p75);

  const assignments: PlannedLeadAssignment[] = [];
  const unrouted: UnroutedLeadItem[] = [];
  const finalAssigneeByLeadId = new Map<string, string>();

  for (const lead of openLeads) {
    if (lead.assignee?.trim()) {
      finalAssigneeByLeadId.set(lead.id, normalizeToken(lead.assignee));
    }
  }

  let rrCursor = 0;

  for (const lead of candidates) {
    const urgency = urgencyMap.get(lead.id)!;
    const prevName = lead.assignee?.trim() || null;
    const prevKey = prevName ? normalizeToken(prevName) : '';

    if (eligibleAttendants.length === 0) {
      unrouted.push({
        leadId: lead.id,
        leadName: lead.name,
        reason: 'Nenhum atendente disponível no pool de roteamento.',
      });
      continue;
    }

    const withCapacity = config.respectCapacity
      ? eligibleAttendants.filter((att) => {
          const key = normalizeToken(att.name);
          const cur = afterCount.get(key) ?? 0;
          return cur < Math.max(1, att.maxCapacity);
        })
      : eligibleAttendants;

    if (withCapacity.length === 0) {
      unrouted.push({
        leadId: lead.id,
        leadName: lead.name,
        reason: 'Todos os atendentes disponíveis atingiram a capacidade máxima.',
      });
      continue;
    }

    const regionProfile = regionProfileMap.get(lead.id)!;
    const preferRegion = config.preferRegionMatch !== false;
    const strictRegion = Boolean(config.strictRegionMode);

    let candidatePool = withCapacity;
    if (strictRegion && regionProfile.matchTokens.length > 0) {
      const regionCompatible = withCapacity.filter((att) => {
        const regList = att.regions ?? [];
        if (regList.length === 0) return true; // curinga / todas regiões
        return scoreRegionMatches(regionProfile, att).score > 0;
      });
      if (regionCompatible.length === 0) {
        unrouted.push({
          leadId: lead.id,
          leadName: lead.name,
          reason: `Nenhum atendente disponível cobre a região ${regionProfile.displayLabel ?? regionProfile.uf}.`,
        });
        continue;
      }
      candidatePool = regionCompatible;
    }

    let chosen: RoutingAttendantConfig = candidatePool[0];
    let reason = '';
    let skillMatched = false;
    let regionMatched = false;

    if (config.strategy === 'round_robin') {
      // Weighted smooth round-robin
      let bestScore = -Infinity;
      for (let i = 0; i < candidatePool.length; i++) {
        const idx = (rrCursor + i) % candidatePool.length;
        const att = candidatePool[idx];
        const key = normalizeToken(att.name);
        const weight = Math.max(1, att.weight);
        const regionBonus = preferRegion ? Math.min(2, scoreRegionMatches(regionProfile, att).score > 0 ? 1 : 0) : 0;
        const nextCredit = (rrCredits.get(key) ?? 0) + weight + regionBonus;
        rrCredits.set(key, nextCredit);
        if (nextCredit > bestScore) {
          bestScore = nextCredit;
          chosen = att;
        }
      }
      const chosenKey = normalizeToken(chosen.name);
      const totalWeights = candidatePool.reduce((s, a) => s + Math.max(1, a.weight), 0);
      rrCredits.set(chosenKey, (rrCredits.get(chosenKey) ?? 0) - totalWeights);
      rrCursor = (rrCursor + 1) % candidatePool.length;
      const regRes = scoreRegionMatches(regionProfile, chosen);
      regionMatched = regRes.score > 0;
      reason = regionMatched
        ? `Rodízio + região (${regRes.matched[0]})`
        : `Rodízio ponderado (peso ${Math.max(1, chosen.weight)})`;
    } else if (config.strategy === 'regiao_especialidade') {
      let bestRank = -Infinity;
      let bestSkills: string[] = [];
      let bestRegions: string[] = [];
      for (const att of candidatePool) {
        const key = normalizeToken(att.name);
        const loadRatio = (afterCount.get(key) ?? 0) / Math.max(1, att.maxCapacity);
        const regRes = scoreRegionMatches(regionProfile, att);
        const skillRes = scoreSkillMatches(lead, att);
        const seniorBonus = att.senior && (lead.creditAmount >= vipThreshold || urgency.level === 'critico') ? 22 : 0;
        const weightBonus = (Math.max(1, att.weight) - 1) * 5;
        const total = regRes.score * 1.15 + skillRes.score + seniorBonus + weightBonus + (1 - loadRatio) * 30;
        if (total > bestRank) {
          bestRank = total;
          chosen = att;
          bestSkills = skillRes.matched;
          bestRegions = regRes.matched;
        }
      }
      regionMatched = bestRegions.length > 0;
      skillMatched = bestSkills.length > 0;
      if (regionMatched && skillMatched) {
        reason = `Região (${bestRegions[0]}) + skill (${bestSkills[0]})`;
      } else if (regionMatched) {
        reason = `Região atendida (${bestRegions.slice(0, 2).join(', ')})`;
      } else if (skillMatched) {
        reason = `Especialidade (${bestSkills.slice(0, 2).join(', ')})`;
      } else {
        reason = 'Cobertura geral · menor carga relativa';
      }
    } else if (config.strategy === 'afinidade') {
      let bestRank = -Infinity;
      let bestSkills: string[] = [];
      let bestRegions: string[] = [];
      for (const att of candidatePool) {
        const key = normalizeToken(att.name);
        const loadRatio = (afterCount.get(key) ?? 0) / Math.max(1, att.maxCapacity);
        const skillRes = scoreSkillMatches(lead, att);
        const regRes = preferRegion ? scoreRegionMatches(regionProfile, att) : { score: 0, matched: [] };
        const score = skillRes.score + regRes.score * 0.4 + (1 - loadRatio) * 20;
        if (score > bestRank) {
          bestRank = score;
          chosen = att;
          bestSkills = skillRes.matched;
          bestRegions = regRes.matched;
        }
      }
      skillMatched = bestSkills.length > 0;
      regionMatched = bestRegions.length > 0;
      if (skillMatched && regionMatched) {
        reason = `Afinidade (${bestSkills[0]}) + região (${bestRegions[0]})`;
      } else if (skillMatched) {
        reason = `Afinidade com ${bestSkills.slice(0, 2).join(', ')}`;
      } else if (regionMatched) {
        reason = `Sem skill exata; região (${bestRegions[0]})`;
      } else {
        reason = 'Sem especialidade exata; enviado à menor carga';
      }
    } else if (config.strategy === 'valor_prioritario') {
      const isVip =
        lead.creditAmount >= vipThreshold ||
        lead.stage === 'proposta' ||
        urgency.level === 'critico';
      let bestScore = -Infinity;
      let bestRegions: string[] = [];
      for (const att of candidatePool) {
        const key = normalizeToken(att.name);
        const loadRatio = (afterCount.get(key) ?? 0) / Math.max(1, att.maxCapacity);
        const regRes = preferRegion ? scoreRegionMatches(regionProfile, att) : { score: 0, matched: [] };
        const seniorityBonus = att.senior ? (isVip ? 50 : -8) : isVip ? 0 : 12;
        const weightBonus = Math.max(1, att.weight) * (isVip ? 12 : 2);
        const score = seniorityBonus + weightBonus + (regRes.score > 0 ? 18 : 0) - loadRatio * 45;
        if (score > bestScore) {
          bestScore = score;
          chosen = att;
          bestRegions = regRes.matched;
        }
      }
      regionMatched = bestRegions.length > 0;
      reason = isVip
        ? `Alto valor/urgência → ${chosen.senior ? 'sênior' : `peso ${chosen.weight}`}${regionMatched ? ` (${bestRegions[0]})` : ''}`
        : `Distribuição regular${regionMatched ? ` · ${bestRegions[0]}` : ' preservando fila sênior'}`;
    } else {
      // balanceado (menor carga relativa ponderada pelo peso + bônus leve de região se preferRegion)
      let bestScore = Infinity;
      let bestRegions: string[] = [];
      for (const att of candidatePool) {
        const key = normalizeToken(att.name);
        const load = afterCount.get(key) ?? 0;
        const effectiveCap = Math.max(1, att.maxCapacity) * (0.85 + Math.max(1, att.weight) * 0.15);
        const regRes = preferRegion ? scoreRegionMatches(regionProfile, att) : { score: 0, matched: [] };
        const ratio = load / effectiveCap - (regRes.score > 0 ? 0.18 : 0);
        if (ratio < bestScore) {
          bestScore = ratio;
          chosen = att;
          bestRegions = regRes.matched;
        }
      }
      regionMatched = bestRegions.length > 0;
      const chosenKey = normalizeToken(chosen.name);
      reason = regionMatched
        ? `Menor carga (${afterCount.get(chosenKey) ?? 0}/${chosen.maxCapacity}) + região (${bestRegions[0]})`
        : `Menor carga relativa (${afterCount.get(chosenKey) ?? 0}/${chosen.maxCapacity})`;
    }

    const chosenKey = normalizeToken(chosen.name);
    afterCount.set(chosenKey, (afterCount.get(chosenKey) ?? 0) + 1);
    finalAssigneeByLeadId.set(lead.id, chosenKey);

    if (prevKey !== chosenKey) {
      if (config.scope !== 'rebalance_all' && prevKey && afterCount.has(prevKey)) {
        afterCount.set(prevKey, Math.max(0, (afterCount.get(prevKey) ?? 0) - 1));
      }
      addedCount.set(chosenKey, (addedCount.get(chosenKey) ?? 0) + 1);
      if (regionMatched) {
        regionMatchesAdded.set(chosenKey, (regionMatchesAdded.get(chosenKey) ?? 0) + 1);
      }
      if (skillMatched) {
        skillMatchesAdded.set(chosenKey, (skillMatchesAdded.get(chosenKey) ?? 0) + 1);
      }
      if (prevKey && removedCount.has(prevKey)) {
        removedCount.set(prevKey, (removedCount.get(prevKey) ?? 0) + 1);
      }
      assignments.push({
        leadId: lead.id,
        leadName: lead.name,
        stage: lead.stage,
        category: lead.category,
        creditAmount: lead.creditAmount,
        previousAssignee: prevName,
        targetAssignee: chosen.name,
        reason,
        urgencyScore: urgency.score,
        urgencyLevel: urgency.level,
        waitingMinutes: urgency.waitingMinutes,
        skillMatched,
        regionMatched,
        regionLabel: regionProfile.displayLabel,
      });
    }
  }

  // Final summaries per attendant
  const attendantSummaries: AttendantLoadSummary[] = attendants.map((att) => {
    const key = normalizeToken(att.name);
    const before = beforeCount.get(key) ?? 0;
    const after = afterCount.get(key) ?? 0;
    const cap = Math.max(1, att.maxCapacity);
    let waitingCountAfter = 0;
    let pipelineBRLAfter = 0;
    for (const lead of openLeads) {
      if (finalAssigneeByLeadId.get(lead.id) === key) {
        pipelineBRLAfter += lead.creditAmount;
        if (urgencyMap.get(lead.id)?.waitingReply) waitingCountAfter += 1;
      }
    }
    return {
      attendantId: att.id,
      name: att.name,
      available: att.available,
      maxCapacity: cap,
      weight: Math.max(1, att.weight),
      senior: Boolean(att.senior),
      skills: att.skills,
      regions: att.regions ?? [],
      beforeActiveCount: before,
      afterActiveCount: after,
      addedCount: addedCount.get(key) ?? 0,
      removedCount: removedCount.get(key) ?? 0,
      regionMatchesAdded: regionMatchesAdded.get(key) ?? 0,
      skillMatchesAdded: skillMatchesAdded.get(key) ?? 0,
      beforeLoadPercent: Math.round((before / cap) * 100),
      afterLoadPercent: Math.round((after / cap) * 100),
      waitingCountAfter,
      pipelineBRLAfter,
    };
  });

  const balanceScoreAfter = computeLoadBalanceScore(
    availableKeys.map((k) => afterCount.get(k) ?? 0),
  );
  const projectedMaxLoadPercent = attendantSummaries
    .filter((s) => s.available)
    .reduce((max, s) => Math.max(max, s.afterLoadPercent), 0);
  const regionMatchedCount = assignments.filter((a) => a.regionMatched).length;
  const skillMatchedCount = assignments.filter((a) => a.skillMatched).length;

  const headline =
    assignments.length === 0
      ? unrouted.length > 0
        ? `${unrouted.length} lead(s) sem cobertura — revise disponibilidade, regiões ou capacidade.`
        : 'Fila já equilibrada! Nenhuma transferência necessária para o critério selecionado.'
      : `${assignments.length} atribuição(ões) planejada(s) · equilíbrio ${balanceScoreBefore} → ${balanceScoreAfter}/100${regionMatchedCount > 0 ? ` · ${regionMatchedCount} por região` : ''}${skillMatchedCount > 0 ? ` · ${skillMatchedCount} por skill` : ''}.`;

  return {
    strategy: config.strategy,
    scope: config.scope,
    generatedAt: new Date(nowMs).toISOString(),
    assignments,
    unrouted,
    attendantSummaries,
    metrics: {
      totalActiveLeads: openLeads.length,
      totalCandidates: candidates.length,
      unassignedActiveCount,
      slaAlertActiveCount,
      assignedCount: assignments.length,
      unroutedCount: unrouted.length,
      regionMatchedCount,
      skillMatchedCount,
      balanceScoreBefore,
      balanceScoreAfter,
      balanceDelta: balanceScoreAfter - balanceScoreBefore,
      projectedMaxLoadPercent,
    },
    headline,
  };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function buildSwarmTopologyData(plan: LeadRoutingPlan): SwarmTopologyData {
  const viewBoxWidth = 760;
  const viewBoxHeight = 460;
  const hubX = viewBoxWidth / 2;
  const hubY = viewBoxHeight / 2;
  const hubRadius = 54;
  const count = plan.attendantSummaries.length;
  const nodeRadius = count <= 6 ? 40 : count <= 10 ? 34 : 28;

  const nodes: SwarmHexNode[] = [];
  const links: SwarmHexLink[] = [];

  const assignmentsByTarget = new Map<string, PlannedLeadAssignment[]>();
  for (const a of plan.assignments) {
    const key = normalizeToken(a.targetAssignee);
    const arr = assignmentsByTarget.get(key) ?? [];
    arr.push(a);
    assignmentsByTarget.set(key, arr);
  }

  // Honeycomb dual-ring layout: up to 6 in inner ring, rest in outer ring
  const innerMax = 6;
  const innerRadius = count <= 1 ? 140 : count <= 3 ? 138 : 148;
  const outerRadius = 212;

  plan.attendantSummaries.forEach((summary, idx) => {
    const inOuter = idx >= innerMax;
    const ringIndex = inOuter ? idx - innerMax : idx;
    const ringTotal = inOuter ? Math.max(1, count - innerMax) : Math.min(count, innerMax);
    const ringDist = inOuter ? outerRadius : innerRadius;
    const angleOffset = inOuter ? -Math.PI / 2 + Math.PI / ringTotal : -Math.PI / 2;
    const angleRad = angleOffset + (ringIndex * Math.PI * 2) / ringTotal;

    const x = Math.round(hubX + Math.cos(angleRad) * ringDist * (inOuter ? 1.16 : 1.18));
    const y = Math.round(hubY + Math.sin(angleRad) * ringDist * 0.92);

    const targetLeads = assignmentsByTarget.get(normalizeToken(summary.name)) ?? [];
    const clusterLeads = targetLeads.slice(0, 6).map((lead, lIdx) => {
      const spread = targetLeads.length <= 1 ? 0 : (lIdx / (Math.min(6, targetLeads.length) - 1) - 0.5) * 1.35;
      const cAngle = angleRad + spread;
      const cDist = nodeRadius + 24;
      return {
        leadId: lead.leadId,
        leadName: lead.leadName,
        urgencyLevel: lead.urgencyLevel,
        x: Math.round(x + Math.cos(cAngle) * cDist),
        y: Math.round(y + Math.sin(cAngle) * cDist),
        regionMatched: Boolean(lead.regionMatched),
        skillMatched: Boolean(lead.skillMatched),
      };
    });

    const status: SwarmHexNode['status'] = !summary.available
      ? 'paused'
      : summary.afterLoadPercent >= 95
        ? 'critical'
        : summary.afterLoadPercent >= 75
          ? 'warning'
          : 'ok';

    nodes.push({
      id: summary.attendantId,
      name: summary.name,
      initials: getInitials(summary.name),
      x,
      y,
      angleRad,
      available: summary.available,
      senior: summary.senior,
      loadPercent: summary.afterLoadPercent,
      beforeLoadPercent: summary.beforeLoadPercent,
      beforeCount: summary.beforeActiveCount,
      afterCount: summary.afterActiveCount,
      maxCapacity: summary.maxCapacity,
      addedCount: summary.addedCount,
      removedCount: summary.removedCount,
      regionMatchesAdded: summary.regionMatchesAdded,
      skillMatchesAdded: summary.skillMatchesAdded,
      regions: summary.regions,
      skills: summary.skills,
      pipelineBRLAfter: summary.pipelineBRLAfter,
      status,
      clusterLeads,
    });

    const midX = (hubX + x) / 2;
    const midY = (hubY + y) / 2;
    const perpX = -(y - hubY) * 0.1;
    const perpY = (x - hubX) * 0.1;

    links.push({
      id: `link-${summary.attendantId}`,
      targetId: summary.attendantId,
      targetName: summary.name,
      x1: hubX,
      y1: hubY,
      x2: x,
      y2: y,
      cx: Math.round(midX + perpX),
      cy: Math.round(midY + perpY),
      flowCount: summary.addedCount,
      hasRegionMatch: summary.regionMatchesAdded > 0,
      hasSkillMatch: summary.skillMatchesAdded > 0,
      active: summary.addedCount > 0,
    });
  });

  return {
    viewBoxWidth,
    viewBoxHeight,
    hubX,
    hubY,
    hubRadius,
    nodeRadius,
    nodes,
    links,
  };
}

const VALID_STRATEGIES = new Set<RoutingStrategy>([
  'balanceado',
  'round_robin',
  'afinidade',
  'regiao_especialidade',
  'valor_prioritario',
]);

export function validateRoutingApplyInput(
  raw: Record<string, unknown>,
): ValidationResult<ValidatedRoutingApplyInput> {
  const rawStrategy = typeof raw.strategy === 'string' ? raw.strategy.trim() : 'balanceado';
  const strategy: RoutingStrategy = VALID_STRATEGIES.has(rawStrategy as RoutingStrategy)
    ? (rawStrategy as RoutingStrategy)
    : 'balanceado';

  if (!Array.isArray(raw.assignments) || raw.assignments.length === 0) {
    return { ok: false, error: 'Informe ao menos uma atribuição para aplicar o roteamento.' };
  }
  if (raw.assignments.length > MAX_ROUTING_ASSIGNMENTS_BATCH) {
    return {
      ok: false,
      error: `Limite de ${MAX_ROUTING_ASSIGNMENTS_BATCH} atribuições por execução.`,
    };
  }

  const assignments: RoutingAssignmentPayload[] = [];
  const seenLeadIds = new Set<string>();

  for (const item of raw.assignments) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'Formato inválido em item de atribuição.' };
    }
    const obj = item as Record<string, unknown>;
    const leadId = stripControlChars(typeof obj.leadId === 'string' ? obj.leadId.trim() : '').slice(0, 100);
    const assignee = stripControlChars(typeof obj.assignee === 'string' ? obj.assignee.trim() : '').slice(0, 80);
    const reason = stripControlChars(typeof obj.reason === 'string' ? obj.reason.trim() : '').slice(0, 160);
    if (!leadId || !assignee) {
      return { ok: false, error: 'Cada atribuição exige leadId e responsável válidos.' };
    }
    if (seenLeadIds.has(leadId)) continue;
    seenLeadIds.add(leadId);
    assignments.push({ leadId, assignee, ...(reason ? { reason } : {}) });
  }

  if (assignments.length === 0) {
    return { ok: false, error: 'Nenhuma atribuição válida encontrada.' };
  }

  return { ok: true, value: { strategy, assignments } };
}
