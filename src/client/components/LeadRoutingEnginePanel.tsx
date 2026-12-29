import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  DollarSign,
  GitBranch,
  Hexagon,
  MapPin,
  PauseCircle,
  Play,
  PlayCircle,
  Plus,
  RefreshCw,
  Scale,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type { AgentTeamMember } from '../../shared/agentPlatform';
import { formatBRL, type Lead, type LeadStage } from '../../shared/consortium';
import {
  DEFAULT_ROUTING_CONFIG,
  buildLeadRoutingPlan,
  collectAvailableRegionTokens,
  seedAttendantsFromLeads,
  type LeadRoutingConfig,
  type RoutingAssignmentPayload,
  type RoutingAttendantConfig,
  type RoutingScope,
  type RoutingStrategy,
} from '../../shared/leadRouting';
import { formatWaitDuration, type SlaThresholds } from '../../shared/teamOps';
import { LeadRoutingSwarmChart } from './LeadRoutingSwarmChart';

interface LeadRoutingEnginePanelProps {
  tenantKey?: string;
  leads: Lead[];
  stageLabels: Record<LeadStage, string>;
  slaThresholds?: SlaThresholds;
  operatorName?: string;
  agents?: AgentTeamMember[];
  onApplyRouting: (payload: {
    strategy: RoutingStrategy;
    assignments: RoutingAssignmentPayload[];
  }) => Promise<{ assignedCount: number; skippedCount: number }>;
  onFilterByAssignee?: (assignee: string) => void;
}

interface PersistedRoutingState {
  attendants: RoutingAttendantConfig[];
  config: LeadRoutingConfig;
}

type VisualizationMode = 'swarm' | 'bars' | 'both';

const STRATEGY_OPTIONS: Array<{
  id: RoutingStrategy;
  label: string;
  shortDesc: string;
  Icon: typeof Scale;
}> = [
  {
    id: 'regiao_especialidade',
    label: 'Região + Skill',
    shortDesc: 'Cruza UF/cidade/DDD com especialidade',
    Icon: MapPin,
  },
  {
    id: 'balanceado',
    label: 'Menor Carga',
    shortDesc: 'Equilibra leads pela ocupação ponderada',
    Icon: Scale,
  },
  {
    id: 'round_robin',
    label: 'Rodízio',
    shortDesc: 'Alterna turnos entre atendentes livres',
    Icon: RefreshCw,
  },
  {
    id: 'afinidade',
    label: 'Especialidade',
    shortDesc: 'Prioriza skills por categoria, tag ou etapa',
    Icon: Compass,
  },
  {
    id: 'valor_prioritario',
    label: 'Alto Valor',
    shortDesc: 'Direciona tickets altos para perfis seniores',
    Icon: DollarSign,
  },
];

const SCOPE_OPTIONS: Array<{ id: RoutingScope; label: string; desc: string }> = [
  {
    id: 'unassigned_only',
    label: 'Sem responsável',
    desc: 'Apenas leads sem dono definido',
  },
  {
    id: 'sla_alert',
    label: 'Alerta SLA / fila',
    desc: 'Leads sem dono ou com SLA vencido',
  },
  {
    id: 'rebalance_all',
    label: 'Rebalancear tudo',
    desc: 'Redistribui todos os leads abertos',
  },
];

const VALID_STRATEGIES: RoutingStrategy[] = [
  'regiao_especialidade',
  'balanceado',
  'round_robin',
  'afinidade',
  'valor_prioritario',
];

function getStorageKey(tenantKey?: string): string {
  const clean = (tenantKey || 'default').trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-');
  return `vendazap:lead-routing:${clean || 'default'}`;
}

function loadPersistedState(storageKey: string): PersistedRoutingState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedRoutingState>;
    if (!parsed || typeof parsed !== 'object') return null;
    const attendants = Array.isArray(parsed.attendants)
      ? parsed.attendants
          .filter((a) => a && typeof a.name === 'string' && a.name.trim())
          .map((a, idx) => ({
            id: typeof a.id === 'string' && a.id ? a.id : `att-${idx}`,
            name: a.name.trim().slice(0, 60),
            available: typeof a.available === 'boolean' ? a.available : true,
            maxCapacity:
              typeof a.maxCapacity === 'number' && Number.isFinite(a.maxCapacity)
                ? Math.max(1, Math.min(200, Math.round(a.maxCapacity)))
                : 15,
            weight:
              typeof a.weight === 'number' && Number.isFinite(a.weight)
                ? Math.max(1, Math.min(5, Math.round(a.weight)))
                : 1,
            skills: Array.isArray(a.skills)
              ? a.skills.map((s) => String(s).trim()).filter(Boolean).slice(0, 12)
              : [],
            regions: Array.isArray(a.regions)
              ? a.regions.map((r) => String(r).trim()).filter(Boolean).slice(0, 12)
              : [],
            senior: Boolean(a.senior),
          }))
      : [];
    const cfg = parsed.config;
    const config: LeadRoutingConfig = {
      strategy:
        cfg?.strategy && VALID_STRATEGIES.includes(cfg.strategy)
          ? cfg.strategy
          : DEFAULT_ROUTING_CONFIG.strategy,
      scope:
        cfg?.scope === 'sla_alert' || cfg?.scope === 'rebalance_all'
          ? cfg.scope
          : 'unassigned_only',
      respectCapacity:
        typeof cfg?.respectCapacity === 'boolean'
          ? cfg.respectCapacity
          : DEFAULT_ROUTING_CONFIG.respectCapacity,
      highValueThresholdBRL:
        typeof cfg?.highValueThresholdBRL === 'number' && Number.isFinite(cfg.highValueThresholdBRL)
          ? Math.max(0, Math.round(cfg.highValueThresholdBRL))
          : DEFAULT_ROUTING_CONFIG.highValueThresholdBRL,
      prioritizeWaitingReply:
        typeof cfg?.prioritizeWaitingReply === 'boolean'
          ? cfg.prioritizeWaitingReply
          : DEFAULT_ROUTING_CONFIG.prioritizeWaitingReply,
      preferRegionMatch:
        typeof cfg?.preferRegionMatch === 'boolean'
          ? cfg.preferRegionMatch
          : DEFAULT_ROUTING_CONFIG.preferRegionMatch,
      strictRegionMode:
        typeof cfg?.strictRegionMode === 'boolean'
          ? cfg.strictRegionMode
          : DEFAULT_ROUTING_CONFIG.strictRegionMode,
    };
    return { attendants, config };
  } catch {
    return null;
  }
}

function savePersistedState(storageKey: string, state: PersistedRoutingState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

function makeAttendantId(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `att-${slug || 'membro'}-${Date.now().toString(36).slice(-4)}`;
}

export function LeadRoutingEnginePanel({
  tenantKey,
  leads,
  stageLabels,
  slaThresholds,
  operatorName,
  agents = [],
  onApplyRouting,
  onFilterByAssignee,
}: LeadRoutingEnginePanelProps) {
  const reducedMotion = Boolean(useReducedMotion());
  const storageKey = useMemo(() => getStorageKey(tenantKey), [tenantKey]);
  const [expanded, setExpanded] = useState(false);
  const [vizMode, setVizMode] = useState<VisualizationMode>('swarm');
  const [highlightedAssignee, setHighlightedAssignee] = useState<string | null>(null);
  const [attendants, setAttendants] = useState<RoutingAttendantConfig[]>(() => {
    const saved = loadPersistedState(storageKey);
    if (saved && saved.attendants.length > 0) return saved.attendants;
    return seedAttendantsFromLeads(leads, operatorName);
  });
  const [config, setConfig] = useState<LeadRoutingConfig>(() => {
    const saved = loadPersistedState(storageKey);
    return saved?.config ?? DEFAULT_ROUTING_CONFIG;
  });
  const [skillsDrafts, setSkillsDrafts] = useState<Record<string, string>>({});
  const [regionsDrafts, setRegionsDrafts] = useState<Record<string, string>>({});
  const [newName, setNewName] = useState('');
  const [newCapacity, setNewCapacity] = useState(15);
  const [newSenior, setNewSenior] = useState(false);
  const [excludedLeadIds, setExcludedLeadIds] = useState<Set<string>>(() => new Set());
  const [applying, setApplying] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const saved = loadPersistedState(storageKey);
    if (saved && saved.attendants.length > 0) {
      setAttendants(saved.attendants);
      setConfig(saved.config);
    } else {
      setAttendants(seedAttendantsFromLeads(leads, operatorName));
      setConfig(saved?.config ?? DEFAULT_ROUTING_CONFIG);
    }
    setSkillsDrafts({});
    setRegionsDrafts({});
    setExcludedLeadIds(new Set());
  }, [storageKey]);

  useEffect(() => {
    savePersistedState(storageKey, { attendants, config });
  }, [storageKey, attendants, config]);

  const detectedRegions = useMemo(() => collectAvailableRegionTokens(leads), [leads]);

  const plan = useMemo(
    () =>
      buildLeadRoutingPlan({
        leads,
        attendants,
        config,
        slaThresholds,
      }),
    [leads, attendants, config, slaThresholds],
  );

  const selectedAssignments = useMemo(
    () => plan.assignments.filter((item) => !excludedLeadIds.has(item.leadId)),
    [plan.assignments, excludedLeadIds],
  );

  const visibleAssignments = useMemo(() => {
    if (!highlightedAssignee) return plan.assignments;
    const key = highlightedAssignee.trim().toLowerCase();
    return plan.assignments.filter((a) => a.targetAssignee.trim().toLowerCase() === key);
  }, [plan.assignments, highlightedAssignee]);

  const availableAgentsToImport = useMemo(() => {
    const existing = new Set(attendants.map((a) => a.name.trim().toLowerCase()));
    return agents
      .filter((ag) => ag.name && !existing.has(ag.name.trim().toLowerCase()))
      .slice(0, 6);
  }, [agents, attendants]);

  const handleAddAttendant = (rawName?: string) => {
    const name = (rawName ?? newName).trim().slice(0, 60);
    if (!name) return;
    const exists = attendants.some((a) => a.name.trim().toLowerCase() === name.toLowerCase());
    if (exists) {
      setNotice({ kind: 'error', text: `Atendente "${name}" já está na fila de roteamento.` });
      return;
    }
    setAttendants((prev) => [
      ...prev,
      {
        id: makeAttendantId(name),
        name,
        available: true,
        maxCapacity: Math.max(1, Math.min(200, Math.round(newCapacity) || 15)),
        weight: 1,
        skills: [],
        regions: [],
        senior: newSenior,
      },
    ]);
    if (!rawName) {
      setNewName('');
      setNewSenior(false);
    }
    setNotice(null);
  };

  const handleUpdateAttendant = (id: string, patch: Partial<RoutingAttendantConfig>) => {
    setAttendants((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  };

  const handleRemoveAttendant = (id: string) => {
    setAttendants((prev) => prev.filter((a) => a.id !== id));
    setSkillsDrafts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setRegionsDrafts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleSkillsDraftBlur = (att: RoutingAttendantConfig) => {
    const raw = skillsDrafts[att.id];
    if (raw === undefined) return;
    const skills = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);
    handleUpdateAttendant(att.id, { skills });
    setSkillsDrafts((prev) => {
      const next = { ...prev };
      delete next[att.id];
      return next;
    });
  };

  const handleRegionsDraftBlur = (att: RoutingAttendantConfig) => {
    const raw = regionsDrafts[att.id];
    if (raw === undefined) return;
    const regions = raw
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean)
      .slice(0, 12);
    handleUpdateAttendant(att.id, { regions });
    setRegionsDrafts((prev) => {
      const next = { ...prev };
      delete next[att.id];
      return next;
    });
  };

  const handleAddRegionChip = (att: RoutingAttendantConfig, region: string) => {
    const current = att.regions ?? [];
    if (current.some((r) => r.toLowerCase() === region.toLowerCase())) return;
    handleUpdateAttendant(att.id, { regions: [...current, region].slice(0, 12) });
    setRegionsDrafts((prev) => {
      const next = { ...prev };
      delete next[att.id];
      return next;
    });
  };

  const handleToggleLead = (leadId: string) => {
    setExcludedLeadIds((prev) => {
      const next = new Set(prev);
      if (next.has(leadId)) {
        next.delete(leadId);
      } else {
        next.add(leadId);
      }
      return next;
    });
  };

  const handleToggleAllLeads = () => {
    if (selectedAssignments.length === plan.assignments.length) {
      setExcludedLeadIds(new Set(plan.assignments.map((a) => a.leadId)));
    } else {
      setExcludedLeadIds(new Set());
    }
  };

  const handleResetFromLeads = () => {
    const seeded = seedAttendantsFromLeads(leads, operatorName);
    setAttendants(seeded);
    setSkillsDrafts({});
    setRegionsDrafts({});
    setExcludedLeadIds(new Set());
    setHighlightedAssignee(null);
    setNotice({
      kind: 'success',
      text: `${seeded.length} atendente(s) sincronizado(s) a partir dos leads atuais.`,
    });
  };

  const handleApply = async () => {
    if (selectedAssignments.length === 0 || applying) return;
    setApplying(true);
    setNotice(null);
    try {
      const payloadAssignments: RoutingAssignmentPayload[] = selectedAssignments.map((item) => ({
        leadId: item.leadId,
        assignee: item.targetAssignee,
        reason: item.reason,
      }));
      const res = await onApplyRouting({
        strategy: config.strategy,
        assignments: payloadAssignments,
      });
      setExcludedLeadIds(new Set());
      setNotice({
        kind: 'success',
        text: `Roteamento aplicado: ${res.assignedCount} lead(s) atribuído(s)${
          res.skippedCount > 0 ? ` · ${res.skippedCount} ignorado(s)` : ''
        }.`,
      });
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Não foi possível aplicar o roteamento.',
      });
    } finally {
      setApplying(false);
    }
  };

  const availableCount = attendants.filter((a) => a.available).length;
  const { metrics } = plan;
  const balanceColorClass =
    metrics.balanceScoreBefore >= 80
      ? 'text-emerald-700 dark:text-emerald-400'
      : metrics.balanceScoreBefore >= 55
        ? 'text-amber-700 dark:text-amber-400'
        : 'text-rose-700 dark:text-rose-400';

  const panelSpring = reducedMotion
    ? { duration: 0.01 }
    : { duration: 0.28, ease: [0.22, 1, 0.36, 1] as const };

  return (
    <section
      aria-label="Motor de roteamento e despacho de leads"
      data-testid="lead-routing-engine-panel"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
    >
      {/* Header compacto */}
      <div className="px-5 lg:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 min-w-0">
          <div className="inline-flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
            <GitBranch className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Motor de Roteamento</span>
            <span className="text-[11px] font-mono font-medium text-emerald-700 dark:text-emerald-300">
              /swarm
            </span>
          </div>

          <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">|</span>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums">
            <span className={`font-semibold whitespace-nowrap ${balanceColorClass}`}>
              Equilíbrio {metrics.balanceScoreBefore}/100
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
            <span
              className={`whitespace-nowrap ${
                metrics.unassignedActiveCount > 0
                  ? 'text-amber-700 dark:text-amber-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {metrics.unassignedActiveCount} sem dono
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
            <span
              className={`whitespace-nowrap ${
                metrics.slaAlertActiveCount > 0
                  ? 'inline-flex items-center gap-1 text-rose-700 dark:text-rose-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {metrics.slaAlertActiveCount > 0 && <AlertTriangle className="w-3.5 h-3.5" />}
              {metrics.slaAlertActiveCount} alerta SLA
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 whitespace-nowrap">
              <Users className="w-3.5 h-3.5" />
              {availableCount}/{attendants.length} online
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Hexagon className="w-3.5 h-3.5" />
          <span>{expanded ? 'Ocultar roteador' : 'Abrir Colméia / Despacho'}</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      <AnimatePresence initial={false}>
        {notice && (
          <motion.div
            key="routing-notice"
            initial={reducedMotion ? false : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            role={notice.kind === 'error' ? 'alert' : 'status'}
            className={`mx-4 sm:mx-5 mb-3 px-3 py-2 rounded-lg text-xs flex items-center justify-between gap-2 border ${
              notice.kind === 'error'
                ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200'
                : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              {notice.kind === 'error' ? (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              )}
              {notice.text}
            </span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-[11px] font-medium underline cursor-pointer shrink-0"
            >
              Fechar
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            key="routing-expanded-body"
            initial={reducedMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={reducedMotion ? undefined : { opacity: 0, height: 0 }}
            transition={panelSpring}
            className="overflow-hidden"
          >
            <div className="border-t border-slate-200 dark:border-slate-800 p-5 lg:p-6 space-y-6">
              {/* Estratégia em largura total + barra de escopo e regras */}
              <div className="space-y-4">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Estratégia de distribuição
                    </p>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Selecione o critério principal para calcular o plano de despacho
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                    {STRATEGY_OPTIONS.map(({ id, label, shortDesc, Icon }) => {
                      const active = config.strategy === id;
                      return (
                        <motion.button
                          key={id}
                          type="button"
                          whileHover={reducedMotion ? undefined : { y: -1 }}
                          whileTap={reducedMotion ? undefined : { scale: 0.99 }}
                          onClick={() => setConfig((prev) => ({ ...prev, strategy: id }))}
                          className={`relative text-left px-3.5 py-3 rounded-lg border transition-colors cursor-pointer ${
                            active
                              ? 'border-emerald-500/80 dark:border-emerald-500/70'
                              : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="routing-strategy-active-bg"
                              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                              className="absolute inset-0 rounded-lg bg-emerald-50 dark:bg-emerald-950/45 -z-0"
                            />
                          )}
                          <div className="relative z-10 flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                            <Icon
                              className={`w-3.5 h-3.5 shrink-0 ${
                                active
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            />
                            <span className="truncate">{label}</span>
                          </div>
                          <p className="relative z-10 mt-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                            {shortDesc}
                          </p>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 mr-1 whitespace-nowrap">
                      Escopo:
                    </span>
                    {SCOPE_OPTIONS.map((opt) => {
                      const active = config.scope === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          title={opt.desc}
                          onClick={() => setConfig((prev) => ({ ...prev, scope: opt.id }))}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-700 dark:text-slate-300">
                    <label className="inline-flex items-center gap-2 cursor-pointer whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={config.respectCapacity}
                        onChange={(e) =>
                          setConfig((prev) => ({ ...prev, respectCapacity: e.target.checked }))
                        }
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      Respeitar capacidade máx.
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={config.prioritizeWaitingReply}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            prioritizeWaitingReply: e.target.checked,
                          }))
                        }
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      Priorizar aguardando resposta
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={config.preferRegionMatch !== false}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            preferRegionMatch: e.target.checked,
                          }))
                        }
                        className="rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
                      />
                      Preferir mesma região
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={Boolean(config.strictRegionMode)}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            strictRegionMode: e.target.checked,
                          }))
                        }
                        className="rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
                      />
                      Região estrita
                    </label>

                    {config.strategy === 'valor_prioritario' && (
                      <div className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                        <span className="whitespace-nowrap">Corte alto valor (R$):</span>
                        <input
                          type="number"
                          min={0}
                          step={500}
                          value={config.highValueThresholdBRL}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              highValueThresholdBRL: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          className="w-28 px-2.5 py-1 text-xs font-mono tabular-nums rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Impacto Antes / Depois — ledger horizontal */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/80 rounded-xl overflow-hidden divide-y sm:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-700/80">
                <div className="px-4 py-3">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Equilíbrio</p>
                  <p className="mt-1 text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {metrics.balanceScoreBefore} → {metrics.balanceScoreAfter}
                    {metrics.balanceDelta !== 0 && (
                      <span
                        className={`ml-1.5 text-[11px] ${
                          metrics.balanceDelta > 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {metrics.balanceDelta > 0 ? `+${metrics.balanceDelta}` : metrics.balanceDelta}
                      </span>
                    )}
                  </p>
                </div>
                <div className="px-4 py-3">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">A atribuir</p>
                  <p className="mt-1 text-sm font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {selectedAssignments.length}
                    <span className="text-slate-400 dark:text-slate-500 font-normal">
                      /{metrics.totalCandidates}
                    </span>
                  </p>
                </div>
                <div className="px-4 py-3">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Match região</p>
                  <p className="mt-1 text-sm font-semibold font-mono tabular-nums text-cyan-700 dark:text-cyan-400">
                    {metrics.regionMatchedCount}
                  </p>
                </div>
                <div className="px-4 py-3">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Match skill</p>
                  <p className="mt-1 text-sm font-semibold font-mono tabular-nums text-violet-700 dark:text-violet-400">
                    {metrics.skillMatchedCount}
                  </p>
                </div>
                <div className="px-4 py-3">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Sem cobertura</p>
                  <p
                    className={`mt-1 text-sm font-semibold font-mono tabular-nums ${
                      metrics.unroutedCount > 0
                        ? 'text-rose-700 dark:text-rose-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {metrics.unroutedCount}
                  </p>
                </div>
                <div className="px-4 py-3">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Carga máx.</p>
                  <p
                    className={`mt-1 text-sm font-semibold font-mono tabular-nums ${
                      metrics.projectedMaxLoadPercent >= 95
                        ? 'text-rose-700 dark:text-rose-400'
                        : metrics.projectedMaxLoadPercent >= 75
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {metrics.projectedMaxLoadPercent}%
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-600 dark:text-slate-300">{plan.headline}</p>
                <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-slate-800/70 text-[11px]">
                  {[
                    { id: 'swarm' as const, label: 'Colméia /swarm', Icon: Hexagon },
                    { id: 'bars' as const, label: 'Barras', Icon: BarChart3 },
                    { id: 'both' as const, label: 'Ambos', Icon: GitBranch },
                  ].map(({ id, label, Icon }) => {
                    const active = vizMode === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setVizMode(id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Gráfico Colméia /swarm */}
              <AnimatePresence mode="wait" initial={false}>
                {(vizMode === 'swarm' || vizMode === 'both') && (
                  <motion.div
                    key="swarm-chart-container"
                    initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reducedMotion ? undefined : { opacity: 0, y: -6 }}
                    transition={panelSpring}
                  >
                    <LeadRoutingSwarmChart
                      plan={plan}
                      onFilterByAssignee={onFilterByAssignee}
                      onHighlightTarget={setHighlightedAssignee}
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Fila de atendentes + Barras de carga */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                {/* Configuração de atendentes */}
                <div className={vizMode === 'swarm' ? 'lg:col-span-12 space-y-3.5' : 'lg:col-span-7 space-y-3.5'}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Equipe, regiões e especialidades ({attendants.length})
                    </p>
                    <button
                      type="button"
                      onClick={handleResetFromLeads}
                      className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                    >
                      Sincronizar dos leads
                    </button>
                  </div>

                  <div className="bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/70 rounded-xl p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <input
                        type="text"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddAttendant();
                          }
                        }}
                        placeholder="Nome do atendente..."
                        className="flex-1 min-w-[180px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                      />
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                        Cap.
                        <input
                          type="number"
                          min={1}
                          max={200}
                          value={newCapacity}
                          onChange={(e) => setNewCapacity(Math.max(1, Number(e.target.value) || 15))}
                          className="w-16 px-2 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        />
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer whitespace-nowrap px-1">
                        <input
                          type="checkbox"
                          checked={newSenior}
                          onChange={(e) => setNewSenior(e.target.checked)}
                          className="rounded border-slate-300 text-emerald-600"
                        />
                        Sênior
                      </label>
                      <button
                        type="button"
                        onClick={() => handleAddAttendant()}
                        disabled={!newName.trim()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Adicionar
                      </button>
                    </div>

                    {availableAgentsToImport.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/60 text-[11px] text-slate-500 dark:text-slate-400">
                        <UserPlus className="w-3.5 h-3.5 shrink-0" />
                        <span>Importar do time:</span>
                        {availableAgentsToImport.map((ag) => (
                          <button
                            key={ag.id}
                            type="button"
                            onClick={() => handleAddAttendant(ag.name)}
                            className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                          >
                            + {ag.name}
                          </button>
                        ))}
                      </div>
                    )}

                    {detectedRegions.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <MapPin className="w-3 h-3 text-cyan-500 shrink-0" />
                        <span>Regiões detectadas:</span>
                        <span className="font-mono text-cyan-700 dark:text-cyan-300">
                          {detectedRegions.slice(0, 8).join(' · ')}
                        </span>
                      </div>
                    )}
                  </div>

                  <div
                    className={`grid gap-3 max-h-[420px] overflow-y-auto pr-1 ${
                      vizMode === 'swarm'
                        ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
                        : 'grid-cols-1'
                    }`}
                  >
                    <AnimatePresence initial={false}>
                      {attendants.length === 0 ? (
                        <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center border border-dashed border-slate-200 dark:border-slate-700 rounded-lg col-span-full">
                          Adicione ao menos um atendente para gerar o plano de roteamento.
                        </p>
                      ) : (
                        attendants.map((att) => {
                          const skillsValue =
                            skillsDrafts[att.id] !== undefined
                              ? skillsDrafts[att.id]
                              : att.skills.join(', ');
                          const regionsValue =
                            regionsDrafts[att.id] !== undefined
                              ? regionsDrafts[att.id]
                              : (att.regions ?? []).join(', ');
                          return (
                            <motion.div
                              layout
                              key={att.id}
                              initial={reducedMotion ? false : { opacity: 0, scale: 0.98 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={reducedMotion ? undefined : { opacity: 0, scale: 0.96 }}
                              transition={{ duration: 0.18 }}
                              className={`p-3.5 rounded-lg border text-xs space-y-3 transition-colors ${
                                att.available
                                  ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                                  : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 opacity-75'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                                <div className="flex items-center gap-2 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateAttendant(att.id, { available: !att.available })
                                    }
                                    title={att.available ? 'Pausar na fila' : 'Reativar na fila'}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                                      att.available
                                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                                    }`}
                                  >
                                    {att.available ? (
                                      <PlayCircle className="w-3 h-3" />
                                    ) : (
                                      <PauseCircle className="w-3 h-3" />
                                    )}
                                    {att.available ? 'Online' : 'Pausado'}
                                  </button>
                                  <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                    {att.name}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateAttendant(att.id, { senior: !att.senior })
                                    }
                                    title="Perfil sênior (prioridade em Alto Valor)"
                                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium border cursor-pointer transition-colors ${
                                      att.senior
                                        ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                        : 'text-slate-400 border-transparent hover:border-slate-200 dark:hover:border-slate-700'
                                    }`}
                                  >
                                    <Award className="w-3 h-3" />
                                    Sênior
                                  </button>
                                </div>

                                <div className="flex items-center gap-2">
                                  <label className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                                    Cap.
                                    <input
                                      type="number"
                                      min={1}
                                      max={200}
                                      value={att.maxCapacity}
                                      onChange={(e) =>
                                        handleUpdateAttendant(att.id, {
                                          maxCapacity: Math.max(
                                            1,
                                            Math.min(200, Math.round(Number(e.target.value)) || 1),
                                          ),
                                        })
                                      }
                                      className="w-12 px-1.5 py-0.5 font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                    />
                                  </label>
                                  <label className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                                    Peso
                                    <select
                                      value={att.weight}
                                      onChange={(e) =>
                                        handleUpdateAttendant(att.id, {
                                          weight: Math.max(1, Math.min(5, Number(e.target.value) || 1)),
                                        })
                                      }
                                      className="px-1 py-0.5 font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                    >
                                      {[1, 2, 3, 4, 5].map((w) => (
                                        <option key={w} value={w}>
                                          {w}x
                                        </option>
                                      ))}
                                    </select>
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveAttendant(att.id)}
                                    aria-label={`Remover ${att.name}`}
                                    className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {/* Regiões atendidas */}
                              <div className="space-y-1.5">
                                <label className="block text-[11px] font-medium text-cyan-700 dark:text-cyan-400">
                                  Regiões
                                </label>
                                <input
                                  type="text"
                                  value={regionsValue}
                                  onChange={(e) =>
                                    setRegionsDrafts((prev) => ({
                                      ...prev,
                                      [att.id]: e.target.value,
                                    }))
                                  }
                                  onBlur={() => handleRegionsDraftBlur(att)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleRegionsDraftBlur(att);
                                    }
                                  }}
                                  placeholder="ex: SP, Campinas, Sul, DDD 11"
                                  className="w-full min-w-0 px-2.5 py-1.5 text-[11px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
                                />
                                {detectedRegions.length > 0 && (
                                  <div className="flex flex-wrap gap-1 pt-0.5">
                                    {detectedRegions.slice(0, 4).map((reg) => {
                                      const already = (att.regions ?? []).some(
                                        (r) => r.toLowerCase() === reg.toLowerCase(),
                                      );
                                      if (already) return null;
                                      return (
                                        <button
                                          key={reg}
                                          type="button"
                                          onClick={() => handleAddRegionChip(att, reg)}
                                          className="px-1.5 py-0.5 text-[10px] rounded border border-dashed border-cyan-300 dark:border-cyan-800 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-50 dark:hover:bg-cyan-950/40 cursor-pointer"
                                        >
                                          + {reg}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>

                              {/* Skills / Especialidades */}
                              <div className="space-y-1.5">
                                <label className="block text-[11px] font-medium text-violet-700 dark:text-violet-400">
                                  Especialidades (skills)
                                </label>
                                <input
                                  type="text"
                                  value={skillsValue}
                                  onChange={(e) =>
                                    setSkillsDrafts((prev) => ({
                                      ...prev,
                                      [att.id]: e.target.value,
                                    }))
                                  }
                                  onBlur={() => handleSkillsDraftBlur(att)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleSkillsDraftBlur(att);
                                    }
                                  }}
                                  placeholder="ex: clinica, vip, negociacao"
                                  className="w-full min-w-0 px-2.5 py-1.5 text-[11px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
                                />
                              </div>
                            </motion.div>
                          );
                        })
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                {/* Barras de carga antes/depois */}
                {(vizMode === 'bars' || vizMode === 'both') && (
                  <div className="lg:col-span-5 space-y-3">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Carga por atendente (antes → depois)
                    </p>
                    <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                      {plan.attendantSummaries.map((row) => {
                        const barWidth = Math.min(100, row.afterLoadPercent);
                        const beforeWidth = Math.min(100, row.beforeLoadPercent);
                        const barTone =
                          row.afterLoadPercent >= 95
                            ? 'bg-rose-500'
                            : row.afterLoadPercent >= 75
                              ? 'bg-amber-500'
                              : 'bg-emerald-500';
                        return (
                          <div
                            key={row.attendantId}
                            className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <button
                                type="button"
                                onClick={() => onFilterByAssignee?.(row.name)}
                                className="font-semibold text-slate-900 dark:text-slate-100 hover:text-emerald-600 dark:hover:text-emerald-400 truncate cursor-pointer text-left"
                              >
                                {row.name}
                                {!row.available && (
                                  <span className="ml-1.5 text-[10px] font-normal text-slate-400">
                                    (pausado)
                                  </span>
                                )}
                              </button>
                              <span className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300 shrink-0">
                                {row.beforeActiveCount} → <strong>{row.afterActiveCount}</strong>/
                                {row.maxCapacity}
                                {row.addedCount > 0 && (
                                  <span className="ml-1 text-emerald-600 dark:text-emerald-400">
                                    +{row.addedCount}
                                  </span>
                                )}
                                {row.removedCount > 0 && (
                                  <span className="ml-1 text-amber-600 dark:text-amber-400">
                                    -{row.removedCount}
                                  </span>
                                )}
                              </span>
                            </div>

                            <div className="relative h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                              <motion.div
                                initial={false}
                                animate={{ width: `${barWidth}%` }}
                                transition={
                                  reducedMotion
                                    ? { duration: 0 }
                                    : { type: 'spring', stiffness: 260, damping: 28 }
                                }
                                className={`absolute inset-y-0 left-0 rounded-full ${barTone}`}
                              />
                              {beforeWidth > 0 && beforeWidth !== barWidth && (
                                <div
                                  className="absolute inset-y-0 w-0.5 bg-slate-900/60 dark:bg-white/70"
                                  style={{ left: `${beforeWidth}%` }}
                                  title={`Antes: ${row.beforeLoadPercent}%`}
                                />
                              )}
                            </div>

                            <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                              <span>
                                {row.afterLoadPercent}% ocupação
                                {row.regionMatchesAdded > 0 && ` · ${row.regionMatchesAdded} reg`}
                                {row.skillMatchesAdded > 0 && ` · ${row.skillMatchesAdded} skill`}
                              </span>
                              <span>{formatBRL(row.pipelineBRLAfter)}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Prévia de atribuições */}
              <div className="space-y-3 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Prévia das atribuições ({selectedAssignments.length}/{plan.assignments.length})
                    </p>
                    {highlightedAssignee && (
                      <button
                        type="button"
                        onClick={() => setHighlightedAssignee(null)}
                        className="text-xs font-medium px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 cursor-pointer"
                      >
                        Foco: @{highlightedAssignee} ×
                      </button>
                    )}
                    {plan.assignments.length > 0 && (
                      <button
                        type="button"
                        onClick={handleToggleAllLeads}
                        className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        {selectedAssignments.length === plan.assignments.length
                          ? 'Desmarcar todos'
                          : 'Marcar todos'}
                      </button>
                    )}
                  </div>

                  <motion.button
                    type="button"
                    whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                    disabled={selectedAssignments.length === 0 || applying}
                    onClick={() => void handleApply()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {applying
                      ? 'Aplicando...'
                      : `Aplicar Roteamento (${selectedAssignments.length})`}
                  </motion.button>
                </div>

                {visibleAssignments.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg">
                    {highlightedAssignee
                      ? `Nenhuma nova atribuição para @${highlightedAssignee} neste plano.`
                      : 'Nenhuma nova atribuição necessária para o escopo selecionado.'}
                  </div>
                ) : (
                  <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                    <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
                      <AnimatePresence initial={false}>
                        {visibleAssignments.map((item, idx) => {
                          const checked = !excludedLeadIds.has(item.leadId);
                          const urgencyBadge =
                            item.urgencyLevel === 'critico'
                              ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                              : item.urgencyLevel === 'alta'
                                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700';
                          return (
                            <motion.label
                              layout
                              key={item.leadId}
                              initial={reducedMotion ? false : { opacity: 0, x: -6 }}
                              animate={{ opacity: checked ? 1 : 0.55, x: 0 }}
                              exit={reducedMotion ? undefined : { opacity: 0, x: 6 }}
                              transition={{
                                duration: 0.18,
                                delay: reducedMotion ? 0 : Math.min(idx * 0.025, 0.2),
                              }}
                              className="flex flex-wrap sm:flex-nowrap items-center gap-4 px-4 py-3 text-xs cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => handleToggleLead(item.leadId)}
                                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 shrink-0"
                              />
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                    {item.leadName}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.5 text-[10px] font-medium rounded border uppercase ${urgencyBadge}`}
                                  >
                                    {item.urgencyLevel}
                                    {item.waitingMinutes > 0
                                      ? ` · ${formatWaitDuration(item.waitingMinutes)}`
                                      : ''}
                                  </span>
                                  {item.regionLabel && (
                                    <span
                                      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] rounded border font-mono ${
                                        item.regionMatched
                                          ? 'bg-cyan-50 dark:bg-cyan-950/50 text-cyan-700 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800'
                                          : 'bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                                      }`}
                                    >
                                      <MapPin className="w-2.5 h-2.5" />
                                      {item.regionLabel}
                                    </span>
                                  )}
                                  {item.skillMatched && (
                                    <span className="px-1.5 py-0.5 text-[10px] rounded border font-mono bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800">
                                      skill
                                    </span>
                                  )}
                                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {stageLabels[item.stage] ?? item.stage}
                                  </span>
                                  {item.creditAmount > 0 && (
                                    <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                      {formatBRL(item.creditAmount)}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {item.reason}
                                </p>
                              </div>

                              <div className="flex items-center gap-1.5 text-[11px] font-medium shrink-0">
                                <span className="text-slate-400 dark:text-slate-500">
                                  {item.previousAssignee || 'Sem dono'}
                                </span>
                                <ArrowRight className="w-3 h-3 text-slate-400" />
                                <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                  @{item.targetAssignee}
                                </span>
                              </div>
                            </motion.label>
                          );
                        })}
                      </AnimatePresence>
                    </div>
                  </div>
                )}

                {plan.unrouted.length > 0 && (
                  <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-200 space-y-1">
                    <p className="font-semibold">
                      {plan.unrouted.length} lead(s) sem cobertura neste plano:
                    </p>
                    <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                      {plan.unrouted.slice(0, 5).map((u) => (
                        <li key={u.leadId}>
                          <strong>{u.leadName}</strong>: {u.reason}
                        </li>
                      ))}
                      {plan.unrouted.length > 5 && (
                        <li>e mais {plan.unrouted.length - 5} lead(s).</li>
                      )}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
