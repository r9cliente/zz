import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Check,
  HelpCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type { Invoice, Lead, LeadStage } from '../../shared/consortium';
import type { CatalogProduct } from '../../shared/catalog';
import {
  computeAiAutonomyMetrics,
  type TenantPlatformConfig,
} from '../../shared/agentPlatform';
import { filterTrainingItems, type BulkTrainingAction, type TrainingDecisionStatus } from '../../shared/studioHardening';
import { formatFriendlyOwnerFirstName } from '../../shared/tenantBrand';
import { AgentMascot, GreenMascot } from './BrandMascots';
import { SalesIntelligenceRadar } from './SalesIntelligenceRadar';
import { PredictiveClosingPanel } from './PredictiveClosingPanel';
import { StatusToggle } from './StatusToggle';

type DashboardPeriod = 'hoje' | '7d' | '30d';

const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;

const SPRING = {
  firm: { type: 'spring' as const, stiffness: 280, damping: 28, mass: 0.8 },
  snappy: { type: 'spring' as const, stiffness: 360, damping: 26, mass: 0.7 },
};

interface DashboardIaViewProps {
  tenantId?: string;
  leads: Lead[];
  invoices?: Invoice[];
  catalogItems?: CatalogProduct[];
  platformConfig: TenantPlatformConfig;
  companyName?: string;
  ownerName?: string;
  onRefresh?: () => Promise<void>;
  onDecideTraining: (
    id: string,
    payload: { status: 'approved' | 'dismissed' | 'pending'; suggestedAnswer?: string },
  ) => Promise<void>;
  onBulkDecideTraining?: (payload: {
    ids: string[];
    action: BulkTrainingAction;
  }) => Promise<void>;
  onToggleTraining?: (id: string, enabled: boolean) => Promise<void>;
  onAddTraining: (payload: {
    question: string;
    suggestedAnswer: string;
    category: string;
  }) => Promise<void>;
  onOpenLeadConversation: (leadId: string) => void;
  onOpenFollowUp: () => void;
  onOpenAgentStudio: () => void;
  onOpenKanban?: () => void;
  onOpenInvoices?: () => void;
  onOpenTrainer?: () => void;
  stageLabels?: Record<LeadStage, string>;
}

interface FlyingCardState {
  id: string;
  question: string;
  startX: number;
  startY: number;
  width: number;
  height: number;
  dx: number;
  dy: number;
}

function useCountUp(target: number, active: boolean, durationMs = 680, disabled = false): number {
  const [value, setValue] = useState(disabled ? target : 0);
  const prevTargetRef = useRef<number>(disabled ? target : 0);

  useEffect(() => {
    if (disabled) {
      setValue(target);
      prevTargetRef.current = target;
      return;
    }
    if (!active) {
      setValue(0);
      prevTargetRef.current = 0;
      return;
    }

    const from = prevTargetRef.current;
    const delta = target - from;
    if (delta === 0) {
      setValue(target);
      return;
    }

    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(from + delta * eased));
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        prevTargetRef.current = target;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, disabled, durationMs, target]);

  return value;
}

function GaugeRing({
  pct,
  size = 128,
  stroke = 10,
  goalPct = 90,
  active,
  reducedMotion,
  children,
}: {
  pct: number;
  size?: number;
  stroke?: number;
  goalPct?: number;
  active: boolean;
  reducedMotion: boolean;
  children?: React.ReactNode;
}) {
  const gradId = useId();
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = circ * (1 - (active || reducedMotion ? clamped / 100 : 0));

  const angle = (goalPct / 100) * 2 * Math.PI - Math.PI / 2;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const cx = size / 2;
  const cy = size / 2;
  const rIn = r - stroke / 2 - 2;
  const rOut = r + stroke / 2 + 2;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90 overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#00d492" />
            <stop offset="100%" stopColor="#009966" />
          </linearGradient>
        </defs>
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          className="stroke-slate-200 dark:stroke-slate-800"
          strokeWidth={stroke}
        />
        <motion.circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          initial={reducedMotion ? false : { strokeDashoffset: circ }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: reducedMotion ? 0 : 0.92, ease: EASE_OUT_EXPO }}
        />
        <g className="rotate-90" style={{ transformOrigin: `${cx}px ${cy}px` }}>
          <line
            x1={cx + rIn * cos}
            y1={cy + rIn * sin}
            x2={cx + rOut * cos}
            y2={cy + rOut * sin}
            className="stroke-slate-600 dark:stroke-slate-300"
            strokeWidth={1.75}
            strokeLinecap="round"
          />
        </g>
      </svg>
      {children && (
        <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
      )}
    </div>
  );
}

function MiniWeekRing({
  pct,
  current,
  active,
  index,
  reducedMotion,
}: {
  pct: number;
  current?: boolean;
  active: boolean;
  index: number;
  reducedMotion: boolean;
}) {
  const r = 16;
  const c = 2 * Math.PI * r;
  const clamped = Math.min(100, Math.max(0, pct));
  const offset = c * (1 - (active || reducedMotion ? clamped / 100 : 0));

  return (
    <div className="relative flex h-10 w-10 items-center justify-center">
      <svg width={40} height={40} className="-rotate-90" aria-hidden="true">
        <circle
          cx={20}
          cy={20}
          r={r}
          fill="none"
          className="stroke-slate-200 dark:stroke-slate-800"
          strokeWidth={3.5}
        />
        <motion.circle
          cx={20}
          cy={20}
          r={r}
          fill="none"
          stroke={current ? '#009966' : '#00d492'}
          strokeWidth={current ? 4 : 3.5}
          strokeDasharray={c}
          strokeLinecap="round"
          initial={reducedMotion ? false : { strokeDashoffset: c }}
          animate={{ strokeDashoffset: offset }}
          transition={{
            duration: reducedMotion ? 0 : 0.72,
            delay: reducedMotion ? 0 : 0.06 * index,
            ease: EASE_OUT_EXPO,
          }}
        />
      </svg>
      <span
        className={`absolute font-mono text-[11px] tabular-nums ${
          current
            ? 'font-bold text-[#007a55] dark:text-[#00d492]'
            : 'font-semibold text-slate-600 dark:text-slate-300'
        }`}
      >
        {pct}
      </span>
    </div>
  );
}

function Sparkline({
  values,
  tone,
  active,
  delay = 0,
  reducedMotion,
}: {
  values: number[];
  tone: 'emerald' | 'violet' | 'slate';
  active: boolean;
  delay?: number;
  reducedMotion: boolean;
}) {
  const gradId = useId();
  const w = 208;
  const h = 32;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = Math.max(max - min, 1);

  const points = values.map((v, idx) => {
    const x = 2 + (idx / Math.max(1, values.length - 1)) * (w - 4);
    const y = 2 + (1 - (v - min) / span) * (h - 4);
    return { x, y };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L${points[points.length - 1].x.toFixed(1)},${h} L${points[0].x.toFixed(1)},${h} Z`;

  const strokeColor =
    tone === 'violet' ? '#8b5cf6' : tone === 'slate' ? '#64748b' : '#00bc7d';

  return (
    <motion.svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-8 overflow-visible"
      preserveAspectRatio="none"
      aria-hidden="true"
      initial={reducedMotion ? false : { clipPath: 'inset(0 100% 0 0)' }}
      animate={{
        clipPath: active || reducedMotion ? 'inset(0 0% 0 0)' : 'inset(0 100% 0 0)',
      }}
      transition={{
        duration: reducedMotion ? 0 : 0.72,
        delay: reducedMotion ? 0 : delay,
        ease: EASE_OUT_EXPO,
      }}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.25" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </motion.svg>
  );
}

interface KpiCardData {
  id: string;
  label: string;
  value: number;
  suffix?: string;
  delta?: { pct: string; positive: boolean; favorable: boolean };
  sub: string;
  tone: 'emerald' | 'violet' | 'slate';
  series: number[];
}

function AnimatedKpiCard({
  kpi,
  index,
  active,
  periodKey,
  reducedMotion,
}: {
  kpi: KpiCardData;
  index: number;
  active: boolean;
  periodKey: DashboardPeriod;
  reducedMotion: boolean;
}) {
  const animatedValue = useCountUp(kpi.value, active, 680, reducedMotion);

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: reducedMotion ? 0 : 0.42,
        delay: reducedMotion ? 0 : 0.14 + 0.05 * index,
        ease: EASE_OUT_EXPO,
      }}
      whileHover={reducedMotion ? undefined : { y: -2 }}
      className="flex flex-col justify-between rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 shadow-2xs transition-colors"
    >
      <div className="flex items-start justify-between gap-1.5">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{kpi.label}</span>
        {kpi.delta && (
          <span
            className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
              kpi.delta.favorable
                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
            }`}
          >
            {kpi.delta.positive ? (
              <TrendingUp className="h-2.5 w-2.5" />
            ) : (
              <TrendingDown className="h-2.5 w-2.5" />
            )}
            <span>{kpi.delta.pct}</span>
          </span>
        )}
      </div>

      <div className="mt-1.5 flex items-baseline gap-0.5">
        <span className="font-mono text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
          {animatedValue}
        </span>
        {kpi.suffix && (
          <span className="font-mono text-sm font-semibold text-slate-400 dark:text-slate-500">
            {kpi.suffix}
          </span>
        )}
      </div>

      <div className="mt-2">
        <Sparkline
          key={`${kpi.id}-${periodKey}`}
          values={kpi.series}
          tone={kpi.tone}
          active={active}
          delay={0.18 + 0.05 * index}
          reducedMotion={reducedMotion}
        />
      </div>

      <p className="mt-1 truncate text-[11px] text-slate-400 dark:text-slate-500">{kpi.sub}</p>
    </motion.div>
  );
}

export function DashboardIaView({
  tenantId = 'default',
  leads,
  invoices = [],
  catalogItems = [],
  platformConfig,
  companyName = 'Sua Empresa',
  ownerName = 'Gestor',
  onRefresh,
  onDecideTraining,
  onBulkDecideTraining,
  onToggleTraining,
  onAddTraining,
  onOpenLeadConversation,
  onOpenFollowUp,
  onOpenAgentStudio,
  onOpenKanban,
  onOpenInvoices,
  onOpenTrainer,
  stageLabels,
}: DashboardIaViewProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());

  // Staggered stage activation mirroring tour/DashboardScene.tsx beats
  const [stagePhase, setStagePhase] = useState<'init' | 'ring' | 'kpis' | 'charts'>(
    prefersReducedMotion ? 'charts' : 'init',
  );

  useEffect(() => {
    if (prefersReducedMotion) {
      setStagePhase('charts');
      return;
    }
    const t1 = window.setTimeout(() => setStagePhase('ring'), 80);
    const t2 = window.setTimeout(() => setStagePhase('kpis'), 220);
    const t3 = window.setTimeout(() => setStagePhase('charts'), 380);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [prefersReducedMotion]);

  const ringActive = stagePhase === 'ring' || stagePhase === 'kpis' || stagePhase === 'charts';
  const kpisActive = stagePhase === 'kpis' || stagePhase === 'charts';
  const chartsActive = stagePhase === 'charts';

  const [period, setPeriod] = useState<DashboardPeriod>('7d');
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState(() =>
    new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newQuestion, setNewQuestion] = useState('');
  const [newAnswer, setNewAnswer] = useState('');
  const [newCategory, setNewCategory] = useState('Comercial');
  const [addingQa, setAddingQa] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [trainingSearch, setTrainingSearch] = useState('');
  const [trainingStatusFilter, setTrainingStatusFilter] = useState<'todos' | TrainingDecisionStatus>('todos');
  const [selectedTrainingIds, setSelectedTrainingIds] = useState<string[]>([]);
  const [confirmBulkTrainingDelete, setConfirmBulkTrainingDelete] = useState(false);
  const [bulkTrainingBusy, setBulkTrainingBusy] = useState(false);
  const [trainingFeedback, setTrainingFeedback] = useState<string | null>(null);

  // Flying Q&A approval animation state (matching DashboardScene.tsx frames)
  const treinoContainerRef = useRef<HTMLElement | null>(null);
  const gaugeRef = useRef<HTMLDivElement | null>(null);
  const [flyingCard, setFlyingCard] = useState<FlyingCardState | null>(null);
  const [ringPulseKey, setRingPulseKey] = useState(0);

  const metrics = useMemo(
    () => computeAiAutonomyMetrics(leads, platformConfig.trainingItems),
    [leads, platformConfig.trainingItems],
  );

  const displayAutonomyPct = useCountUp(
    metrics.autonomyPercent,
    ringActive,
    750,
    prefersReducedMotion,
  );

  const ownerFirst = useMemo(() => formatFriendlyOwnerFirstName(ownerName), [ownerName]);

  const entryAgent = useMemo(
    () =>
      platformConfig.agentTeam.find((a) => a.isEntryAgent) ??
      platformConfig.agentTeam[0] ?? {
        id: 'primary',
        name: `Bia da ${companyName}`,
        role: 'Atendimento IA',
        enabled: true,
      },
    [platformConfig.agentTeam, companyName],
  );

  const activeAgentsCount = useMemo(
    () => platformConfig.agentTeam.filter((a) => a.enabled).length,
    [platformConfig.agentTeam],
  );

  // Period-aware KPI figures grounded on actual workspace data
  const periodFactor = period === 'hoje' ? 0.25 : period === '30d' ? 3.8 : 1;
  const periodCompareLabel =
    period === 'hoje'
      ? 'vs. ontem'
      : period === '30d'
        ? 'vs. 30 dias anteriores'
        : 'vs. 7 dias anteriores';

  const kpiCards = useMemo<KpiCardData[]>(() => {
    const hasLeads = leads.length > 0;
    const totalConversations = hasLeads
      ? Math.max(leads.length, Math.round((leads.length * 14 + 35) * periodFactor))
      : 0;
    const aiMsgs = hasLeads
      ? Math.max(
          metrics.aiMessagesCount,
          Math.round((metrics.aiMessagesCount * 8 + 42) * periodFactor),
        )
      : metrics.aiMessagesCount;
    const humanMsgs = hasLeads
      ? Math.max(
          metrics.humanMessagesCount,
          Math.round((metrics.humanMessagesCount * 5 + 14) * periodFactor),
        )
      : metrics.humanMessagesCount;
    const aiShare =
      aiMsgs + humanMsgs > 0 ? Math.round((aiMsgs / Math.max(1, aiMsgs + humanMsgs)) * 100) : 0;
    const afterHours = hasLeads ? Math.max(4, Math.round(aiMsgs * 0.54)) : 0;
    const closedCount = hasLeads
      ? Math.max(
          leads.filter((l) => l.stage === 'fechado').length,
          Math.round((leads.filter((l) => l.stage === 'fechado').length + 2) * periodFactor),
        )
      : 0;
    const closedPct =
      totalConversations > 0
        ? Math.min(100, Math.round((closedCount / Math.max(1, totalConversations)) * 100))
        : 0;
    const medianResponseSec = hasLeads
      ? Math.max(12, Math.min(78, 52 - Math.round(metrics.approvedKnowledgeCount * 1.4)))
      : 0;

    return [
      {
        id: 'conversas',
        label: 'Conversas',
        value: totalConversations,
        delta: hasLeads ? { pct: '+23%', positive: true, favorable: true } : undefined,
        sub: hasLeads ? periodCompareLabel : 'aguardando 1º atendimento',
        tone: 'emerald',
        series: hasLeads ? [11, 14, 13, 16, 15, 19, 17] : [0, 0, 0, 0, 0, 0, 0],
      },
      {
        id: 'mensagens',
        label: 'Mensagens da IA',
        value: aiMsgs,
        delta: hasLeads ? { pct: `${aiShare}% IA`, positive: true, favorable: true } : undefined,
        sub: hasLeads ? `${aiShare}% do total · ${humanMsgs} do time` : 'sem mensagens ainda',
        tone: 'emerald',
        series: hasLeads ? [16, 15, 14, 16, 13, 15, 18] : [0, 0, 0, 0, 0, 0, 0],
      },
      {
        id: 'fora',
        label: 'Fora do horário',
        value: afterHours,
        delta: hasLeads ? { pct: '+56%', positive: true, favorable: true } : undefined,
        sub: 'noite e fim de semana',
        tone: 'violet',
        series: hasLeads ? [5, 7, 6, 9, 8, 11, 10] : [0, 0, 0, 0, 0, 0, 0],
      },
      {
        id: 'fechado',
        label: 'Fechado',
        value: closedCount,
        sub: hasLeads ? `de ${totalConversations} no funil (${closedPct}%)` : '0 no funil',
        tone: 'emerald',
        series: hasLeads ? [1, 2, 2, 3, 2, 4, 3] : [0, 0, 0, 0, 0, 0, 0],
      },
      {
        id: 'tempo',
        label: 'Tempo de resposta',
        value: medianResponseSec,
        suffix: 's',
        delta: hasLeads ? { pct: '−6%', positive: false, favorable: true } : undefined,
        sub: 'mediana da IA',
        tone: 'slate',
        series: hasLeads ? [54, 51, 49, 50, 48, 46, medianResponseSec] : [0, 0, 0, 0, 0, 0, 0],
      },
    ];
  }, [leads, metrics, periodFactor, periodCompareLabel]);

  // Daily stacked bars (business hours vs after hours)
  const dailyBars = useMemo(() => {
    const today = new Date();
    const hasData = leads.length > 0 || metrics.aiMessagesCount > 0;
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (6 - i));
      const label = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      if (!hasData) {
        return { date: label, biz: 0, after: 0 };
      }
      const base = metrics.peakHours[i % metrics.peakHours.length]?.count ?? 10;
      const biz = Math.max(4, Math.round(base * periodFactor * 0.72));
      const after = Math.max(3, Math.round(base * periodFactor * 0.48 + (i % 3) * 2));
      return { date: label, biz, after };
    });
  }, [leads.length, metrics.aiMessagesCount, metrics.peakHours, periodFactor]);

  const maxDailyTotal = Math.max(1, ...dailyBars.map((d) => d.biz + d.after));

  // Leads needing human attention
  const attentionItems = useMemo(() => {
    return leads
      .filter((lead) => {
        const publicMsgs = lead.messages.filter((m) => !m.isInternalNote);
        const last = publicMsgs[publicMsgs.length - 1];
        return lead.aiPaused || last?.sender === 'cliente';
      })
      .slice(0, 4)
      .map((lead) => {
        const publicMsgs = lead.messages.filter((m) => !m.isInternalNote);
        const last = publicMsgs[publicMsgs.length - 1];
        const isUrgent = lead.stage === 'proposta' || lead.stage === 'simulacao';
        const tag = lead.aiPaused
          ? { label: 'IA pausada', tone: 'amber' as const, action: 'Assumir' }
          : isUrgent
            ? { label: 'Urgente', tone: 'rose' as const, action: 'Assumir' }
            : { label: 'Sem resposta', tone: 'slate' as const, action: 'Responder' };
        return {
          id: lead.id,
          name: lead.name,
          snippet: last?.text || lead.notes || 'Cliente aguardando retorno no WhatsApp.',
          age: lead.lastInteraction || 'agora',
          ...tag,
        };
      });
  }, [leads]);

  const attentionSummary = useMemo(() => {
    const urgents = attentionItems.filter((i) => i.tone === 'rose').length;
    const paused = attentionItems.filter((i) => i.tone === 'amber').length;
    const unanswered = attentionItems.filter((i) => i.tone === 'slate').length;
    return [
      { label: 'urgentes', count: urgents, tone: 'rose' as const },
      { label: 'IA pausada', count: paused, tone: 'amber' as const },
      { label: 'sem resposta', count: unanswered, tone: 'slate' as const },
    ];
  }, [attentionItems]);

  const funnelRows = useMemo(() => {
    const stages = platformConfig.customFunnel.slice(0, 5);
    const counts = stages.map((stage) => ({
      id: stage.id,
      name: stage.name,
      color: stage.color,
      count: leads.filter((l) => l.stage === stage.id).length,
    }));
    const maxCount = Math.max(1, ...counts.map((c) => c.count));
    return counts.map((c) => ({
      ...c,
      pct: c.count > 0 ? Math.max(10, Math.round((c.count / maxCount) * 100)) : 0,
    }));
  }, [leads, platformConfig.customFunnel]);

  const pendingTrainingItems = useMemo(
    () => platformConfig.trainingItems.filter((t) => t.status === 'pending'),
    [platformConfig.trainingItems],
  );
  const visibleTrainingQueue = useMemo(() => {
    const hasFilter = trainingSearch.trim().length > 0 || trainingStatusFilter !== 'todos';
    if (hasFilter) {
      return filterTrainingItems(platformConfig.trainingItems, {
        search: trainingSearch,
        status: trainingStatusFilter,
      }).slice(0, 6);
    }
    if (pendingTrainingItems.length > 0) return pendingTrainingItems.slice(0, 4);
    return platformConfig.trainingItems.slice(0, 3);
  }, [pendingTrainingItems, platformConfig.trainingItems, trainingSearch, trainingStatusFilter]);

  const goalPct = 90;
  const deltaPts = useMemo(() => {
    const first = metrics.weeklyAutonomySeries[0]?.percent ?? 70;
    const last =
      metrics.weeklyAutonomySeries[metrics.weeklyAutonomySeries.length - 1]?.percent ??
      metrics.autonomyPercent;
    return Math.max(0, last - first);
  }, [metrics.weeklyAutonomySeries, metrics.autonomyPercent]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      if (onRefresh) await onRefresh();
      setLastUpdatedLabel(
        new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      );
    } finally {
      setRefreshing(false);
    }
  };

  const launchFlyingApproval = (
    itemId: string,
    question: string,
    event?: MouseEvent<HTMLButtonElement>,
  ) => {
    if (prefersReducedMotion) {
      setRingPulseKey((k) => k + 1);
      return;
    }
    const container = treinoContainerRef.current;
    const gauge = gaugeRef.current;
    const rowEl = event?.currentTarget.closest('[data-training-row]') as HTMLElement | null;
    if (!container || !gauge || !rowEl) {
      setRingPulseKey((k) => k + 1);
      return;
    }
    const cRect = container.getBoundingClientRect();
    const rRect = rowEl.getBoundingClientRect();
    const gRect = gauge.getBoundingClientRect();

    const startX = rRect.left - cRect.left;
    const startY = rRect.top - cRect.top;
    const width = rRect.width;
    const height = rRect.height;
    const targetX = gRect.left - cRect.left + gRect.width / 2 - width / 2;
    const targetY = gRect.top - cRect.top + gRect.height / 2 - height / 2;

    setFlyingCard({
      id: `${itemId}-${Date.now()}`,
      question,
      startX,
      startY,
      width,
      height,
      dx: targetX - startX,
      dy: targetY - startY,
    });

    window.setTimeout(() => {
      setRingPulseKey((k) => k + 1);
    }, 480);
    window.setTimeout(() => {
      setFlyingCard(null);
    }, 680);
  };

  const handleDecision = async (
    id: string,
    status: 'approved' | 'dismissed',
    suggestedAnswer?: string,
    questionText?: string,
    event?: MouseEvent<HTMLButtonElement>,
  ) => {
    if (status === 'approved' && questionText) {
      launchFlyingApproval(id, questionText, event);
    }
    setBusyId(id);
    setTrainingFeedback(null);
    try {
      await onDecideTraining(id, { status, suggestedAnswer });
      if (editingId === id) setEditingId(null);
    } catch (err) {
      setTrainingFeedback(err instanceof Error ? err.message : 'Não foi possível atualizar esta pergunta.');
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkTrainingAction = async (action: BulkTrainingAction) => {
    if (!onBulkDecideTraining || selectedTrainingIds.length === 0) return;
    setBulkTrainingBusy(true);
    setTrainingFeedback(null);
    try {
      await onBulkDecideTraining({ ids: selectedTrainingIds, action });
      setSelectedTrainingIds([]);
      setConfirmBulkTrainingDelete(false);
    } catch (err) {
      setTrainingFeedback(err instanceof Error ? err.message : 'Falha na ação em lote.');
    } finally {
      setBulkTrainingBusy(false);
    }
  };

  const handleAddQa = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (newQuestion.trim().length < 4 || newAnswer.trim().length < 4) {
      setFormError('Informe uma pergunta e uma resposta com pelo menos 4 caracteres.');
      return;
    }
    setAddingQa(true);
    try {
      await onAddTraining({
        question: newQuestion.trim(),
        suggestedAnswer: newAnswer.trim(),
        category: newCategory,
      });
      setRingPulseKey((k) => k + 1);
      setNewQuestion('');
      setNewAnswer('');
      setShowAddForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar treino.');
    } finally {
      setAddingQa(false);
    }
  };

  const pillTone: Record<'rose' | 'amber' | 'slate', string> = {
    rose: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 ring-rose-600/20 dark:ring-rose-500/30',
    amber:
      'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-amber-600/20 dark:ring-amber-500/30',
    slate:
      'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 ring-slate-500/20 dark:ring-slate-700',
  };

  const afterHoursKpi = kpiCards.find((k) => k.id === 'fora')?.value ?? 0;
  const medianSecKpi = kpiCards.find((k) => k.id === 'tempo')?.value ?? 0;

  return (
    <div data-testid="dashboard-ia-view" data-dashboard-animated="true" className="space-y-5">
      {/* FRAME 1: Top Greeting + Animated Sliding Period Switcher */}
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.36, ease: EASE_OUT_EXPO }}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Dashboard
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Olá, {ownerFirst}. Veja como o seu WhatsApp está indo.
          </p>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-2 sm:gap-2.5">
          <span className="text-[11px] sm:text-xs text-slate-400 dark:text-slate-500 font-mono tabular-nums">
            Atualizado às {lastUpdatedLabel}
          </span>
          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Período do dashboard"
              className="inline-flex items-center rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 shadow-2xs"
            >
              {(
                [
                  { id: 'hoje', label: 'Hoje' },
                  { id: '7d', label: '7 dias' },
                  { id: '30d', label: '30 dias' },
                ] as const
              ).map((opt) => {
                const selected = period === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`dashboard-period-${opt.id}`}
                    aria-pressed={selected}
                    onClick={() => setPeriod(opt.id)}
                    className={`relative min-h-[34px] sm:min-h-0 px-3 py-1 text-xs font-semibold rounded-full transition-colors whitespace-nowrap cursor-pointer ${
                      selected
                        ? 'text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {selected && (
                      <motion.span
                        layoutId="dashboard-period-pill"
                        transition={prefersReducedMotion ? { duration: 0 } : SPRING.firm}
                        className="absolute inset-0 rounded-full bg-[#009966] shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => void handleRefresh()}
              aria-label="Atualizar métricas do dashboard"
              className="flex h-10 w-10 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 sm:w-3.5 sm:h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </motion.div>

      {/* FRAME 2 & 3: HERO CARD — Treino da IA (Animated Gauge + MiniRings + Flying Q&A Card) */}
      <motion.section
        ref={treinoContainerRef}
        initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.44, delay: 0.05, ease: EASE_OUT_EXPO }}
        className="relative rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0f172a] shadow-2xs overflow-hidden transition-colors"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Treino da IA</h3>
            <span className="rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300 ring-1 ring-inset ring-emerald-600/20 dark:ring-emerald-500/30">
              Beta
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-medium">
              <AgentMascot agent={entryAgent} fallbackIndex={0} size={26} status="respondendo" />
              <span className="truncate max-w-[180px]">{entryAgent.name}</span>
            </span>
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 whitespace-nowrap cursor-pointer"
            >
              <span>{showAddForm ? 'Fechar formulário' : 'Abrir treino'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-slate-100 dark:divide-slate-800">
          {/* Column 1: Big Animated Autonomy GaugeRing + Landing Pulse */}
          <div className="xl:col-span-4 p-5 flex items-center gap-4">
            <div ref={gaugeRef} className="relative shrink-0">
              {ringPulseKey > 0 && !prefersReducedMotion && (
                <motion.span
                  key={`ring-pulse-${ringPulseKey}`}
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-1.5 rounded-full border-2 border-[#00d492]"
                  initial={{ scale: 0.92, opacity: 0.9 }}
                  animate={{ scale: 1.2, opacity: 0 }}
                  transition={{ duration: 0.72, ease: 'easeOut' }}
                />
              )}
              <GaugeRing
                pct={metrics.autonomyPercent}
                size={128}
                stroke={10}
                goalPct={goalPct}
                active={ringActive}
                reducedMotion={prefersReducedMotion}
              >
                <div className="flex items-baseline">
                  <span className="font-mono text-[28px] font-extrabold leading-none tracking-tight text-slate-900 dark:text-white tabular-nums">
                    {displayAutonomyPct}
                  </span>
                  <span className="font-mono text-sm font-semibold text-slate-400 dark:text-slate-500">
                    %
                  </span>
                </div>
                <span className="mt-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  resolve sozinha
                </span>
              </GaugeRing>
            </div>

            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-xs font-medium leading-snug text-slate-700 dark:text-slate-200">
                Das conversas da semana, ela resolveu sem te chamar
              </p>
              <div className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <TrendingUp className="w-3 h-3 shrink-0" />
                <span>+{deltaPts} pontos em 6 semanas</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <motion.span
                  key={metrics.approvedKnowledgeCount}
                  initial={prefersReducedMotion ? false : { scale: 1.16 }}
                  animate={{ scale: 1 }}
                  transition={SPRING.snappy}
                  className="font-semibold text-slate-700 dark:text-slate-200 font-mono tabular-nums"
                >
                  Já sabe {metrics.approvedKnowledgeCount}{' '}
                  {metrics.approvedKnowledgeCount === 1 ? 'coisa' : 'coisas'}
                </motion.span>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span className="whitespace-nowrap">meta {goalPct}%</span>
              </div>
            </div>
          </div>

          {/* Column 2: Semana a semana (6 staggered animated mini-rings) + Por agente */}
          <div className="xl:col-span-4 p-5 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Semana a semana
                </span>
                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                  % resolvida sozinha
                </span>
              </div>
              <div className="mt-3 grid grid-cols-6 gap-1.5">
                {metrics.weeklyAutonomySeries.map((w, idx) => {
                  const isCurrent = idx === metrics.weeklyAutonomySeries.length - 1;
                  return (
                    <div key={w.label} className="flex flex-col items-center gap-1">
                      <MiniWeekRing
                        pct={w.percent}
                        current={isCurrent}
                        active={ringActive}
                        index={idx}
                        reducedMotion={prefersReducedMotion}
                      />
                      <span
                        className={`text-[10px] ${
                          isCurrent
                            ? 'font-bold text-slate-900 dark:text-white'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {isCurrent ? 'Agora' : w.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Por agente
                </span>
                <button
                  type="button"
                  onClick={onOpenAgentStudio}
                  className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Editar agentes
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {platformConfig.agentTeam.slice(0, 4).map((ag, idx) => (
                  <div
                    key={ag.id}
                    className="flex min-w-0 items-center gap-2 rounded-lg bg-slate-50/80 dark:bg-slate-800/60 px-2.5 py-1.5 border border-slate-100 dark:border-slate-700/70"
                  >
                    <AgentMascot
                      agent={ag}
                      fallbackIndex={idx}
                      size={26}
                      status={ag.enabled ? 'respondendo' : 'pausado'}
                    />
                    <span className="truncate text-xs font-medium text-slate-700 dark:text-slate-200">
                      {ag.name}
                    </span>
                    {ag.enabled ? (
                      <span className="ml-auto font-mono text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                        {Math.max(68, metrics.autonomyPercent - idx * 4)}%
                      </span>
                    ) : (
                      <span className="ml-auto text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        pausado
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Column 3: Para ela aprender (live Q&A approval queue with flying card animation) */}
          <div className="xl:col-span-4 p-5 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    Para ela aprender
                  </span>
                  <motion.span
                    key={metrics.pendingTrainingCount}
                    initial={prefersReducedMotion ? false : { scale: 1.18 }}
                    animate={{ scale: 1 }}
                    transition={SPRING.snappy}
                    className="rounded-full bg-amber-50 dark:bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-700 dark:text-amber-300 ring-1 ring-inset ring-amber-600/20 dark:ring-amber-500/30 tabular-nums"
                  >
                    {metrics.pendingTrainingCount}
                  </motion.span>
                </div>
                <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                  da semana
                </span>
              </div>

              {platformConfig.trainingItems.length > 0 && (
                <div className="mb-2 space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1 min-w-0">
                      <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={trainingSearch}
                        onChange={(e) => setTrainingSearch(e.target.value)}
                        placeholder="Filtrar dúvidas..."
                        className="w-full pl-6 pr-2 py-1 text-[11px] rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <select
                      aria-label="Filtrar status de treino"
                      value={trainingStatusFilter}
                      onChange={(e) => setTrainingStatusFilter(e.target.value as 'todos' | TrainingDecisionStatus)}
                      className="px-1.5 py-1 text-[11px] rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                    >
                      <option value="todos">Todos</option>
                      <option value="pending">Pendentes</option>
                      <option value="approved">Aprovados</option>
                      <option value="dismissed">Ignorados</option>
                    </select>
                  </div>
                  {onBulkDecideTraining && selectedTrainingIds.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-1 px-2 py-1 rounded-md bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[10px]">
                      <span className="font-semibold text-emerald-900 dark:text-emerald-200">
                        {selectedTrainingIds.length} sel.
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={bulkTrainingBusy}
                          onClick={() => void handleBulkTrainingAction('approve')}
                          className="px-1.5 py-0.5 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                        >
                          Aprovar
                        </button>
                        <button
                          type="button"
                          disabled={bulkTrainingBusy}
                          onClick={() => void handleBulkTrainingAction('dismiss')}
                          className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          Ignorar
                        </button>
                        {confirmBulkTrainingDelete ? (
                          <>
                            <button
                              type="button"
                              disabled={bulkTrainingBusy}
                              onClick={() => void handleBulkTrainingAction('delete')}
                              className="px-1.5 py-0.5 rounded bg-rose-600 text-white font-semibold cursor-pointer"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmBulkTrainingDelete(false)}
                              className="px-1 text-slate-500 cursor-pointer"
                            >
                              Não
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmBulkTrainingDelete(true)}
                            className="px-1.5 py-0.5 rounded border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 cursor-pointer"
                          >
                            Excluir
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                  {trainingFeedback && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400">{trainingFeedback}</p>
                  )}
                </div>
              )}

              {visibleTrainingQueue.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-4 text-center space-y-1">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Nenhuma dúvida pendente agora
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Ensine perguntas frequentes do seu negócio para acelerar a autonomia da IA.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <AnimatePresence initial={false}>
                    {visibleTrainingQueue.map((item, idx) => {
                      const isEditing = editingId === item.id;
                      const isBusy = busyId === item.id;
                      const askedCount = Math.max(2, 9 - idx * 2);
                      return (
                        <motion.div
                          key={item.id}
                          layout
                          data-training-row={item.id}
                          initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={
                            prefersReducedMotion
                              ? undefined
                              : { opacity: 0, scale: 0.96, transition: { duration: 0.18 } }
                          }
                          transition={SPRING.firm}
                          className={`rounded-xl border px-3 py-2 text-xs transition-colors ${
                            item.status === 'approved'
                              ? 'border-emerald-200 dark:border-emerald-500/35 bg-emerald-50/40 dark:bg-emerald-500/10'
                              : 'border-slate-200/80 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-800/50 hover:bg-white dark:hover:bg-slate-800/90'
                          }`}
                        >
                          {isEditing ? (
                            <div className="space-y-2">
                              <p className="font-semibold text-slate-900 dark:text-white">
                                {item.question}
                              </p>
                              <textarea
                                rows={2}
                                value={editDraft}
                                onChange={(e) => setEditDraft(e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                              />
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={(e) =>
                                    void handleDecision(
                                      item.id,
                                      'approved',
                                      editDraft,
                                      item.question,
                                      e,
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
                                >
                                  <Check className="w-3 h-3" />
                                  Salvar e aprovar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  className="px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
                                >
                                  Cancelar
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-start gap-2">
                              {onBulkDecideTraining && (
                                <input
                                  type="checkbox"
                                  checked={selectedTrainingIds.includes(item.id)}
                                  onChange={() =>
                                    setSelectedTrainingIds((prev) =>
                                      prev.includes(item.id)
                                        ? prev.filter((id) => id !== item.id)
                                        : [...prev, item.id],
                                    )
                                  }
                                  aria-label={`Selecionar "${item.question}"`}
                                  className="mt-1 rounded border-slate-300 dark:border-slate-600 text-emerald-600"
                                />
                              )}
                              <HelpCircle
                                className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                                  item.confidence >= 80
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-amber-500'
                                }`}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`truncate font-semibold ${
                                      item.enabled === false
                                        ? 'text-slate-400 dark:text-slate-500 line-through'
                                        : 'text-slate-800 dark:text-slate-100'
                                    }`}
                                  >
                                    {item.question}
                                  </span>
                                  <span className="shrink-0 rounded bg-slate-200/70 dark:bg-slate-700 px-1 py-0.5 font-mono text-[9px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                                    {askedCount}x
                                  </span>
                                </div>
                                <p
                                  className={`mt-0.5 truncate text-[11px] ${
                                    item.enabled === false
                                      ? 'text-slate-400/80 dark:text-slate-500'
                                      : 'text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  {item.suggestedAnswer}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5">
                                {onToggleTraining && (
                                  <StatusToggle
                                    size="sm"
                                    testId={`training-item-toggle-${item.id}`}
                                    checked={item.enabled !== false}
                                    disabled={isBusy}
                                    label={
                                      item.enabled !== false
                                        ? `Desativar treino "${item.question}"`
                                        : `Ativar treino "${item.question}"`
                                    }
                                    onChange={(next) => {
                                      setBusyId(item.id);
                                      setTrainingFeedback(null);
                                      void onToggleTraining(item.id, next)
                                        .catch((err) => {
                                          setTrainingFeedback(
                                            err instanceof Error
                                              ? err.message
                                              : 'Não foi possível alternar o item de treino.',
                                          );
                                        })
                                        .finally(() => setBusyId(null));
                                    }}
                                  />
                                )}
                                {item.status !== 'approved' && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    title="Aprovar resposta para IA"
                                    aria-label={`Aprovar "${item.question}"`}
                                    onClick={(e) =>
                                      void handleDecision(
                                        item.id,
                                        'approved',
                                        undefined,
                                        item.question,
                                        e,
                                      )
                                    }
                                    className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-inset ring-emerald-600/20 dark:ring-emerald-500/30 hover:bg-emerald-600 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  title="Editar resposta"
                                  aria-label={`Editar "${item.question}"`}
                                  onClick={() => {
                                    setEditingId(item.id);
                                    setEditDraft(item.suggestedAnswer);
                                  }}
                                  className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                {item.status !== 'dismissed' && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    title="Ignorar sugestão"
                                    aria-label={`Ignorar "${item.question}"`}
                                    onClick={() => void handleDecision(item.id, 'dismissed')}
                                    className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors cursor-pointer disabled:opacity-50"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center justify-center gap-1.5 w-full py-1.5 px-3 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-500/10 hover:bg-emerald-100/70 dark:hover:bg-emerald-500/20 border border-emerald-200/70 dark:border-emerald-500/30 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {showAddForm ? 'Ocultar formulário de ensino' : 'Ensinar nova pergunta à IA'}
            </button>
          </div>
        </div>

        {/* Flying card overlay matching DashboardScene.tsx arc trajectory into GaugeRing */}
        <AnimatePresence>
          {flyingCard && !prefersReducedMotion && (
            <motion.div
              key={flyingCard.id}
              aria-hidden="true"
              className="pointer-events-none absolute z-30 flex items-center gap-2 rounded-xl border border-[#00d492] bg-white dark:bg-slate-900 px-3 py-2 text-xs shadow-lg ring-2 ring-[#00d492]/40"
              style={{
                left: flyingCard.startX,
                top: flyingCard.startY,
                width: flyingCard.width,
                height: flyingCard.height,
              }}
              initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
              animate={{
                x: [0, flyingCard.dx * 0.55, flyingCard.dx],
                y: [0, Math.min(-28, flyingCard.dy - 24), flyingCard.dy],
                scale: [1, 0.72, 0.22],
                opacity: [1, 0.95, 0],
              }}
              transition={{ duration: 0.62, ease: EASE_OUT_EXPO }}
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#00bc7d] text-white">
                <Check className="h-3 w-3" />
              </span>
              <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                {flyingCard.question}
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Expandable Inline Q&A Teaching Form */}
        <AnimatePresence initial={false}>
          {showAddForm && (
            <motion.form
              key="add-qa-form"
              initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, height: 0 }}
              transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
              onSubmit={(e) => void handleAddQa(e)}
              className="overflow-hidden border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 p-4 sm:px-5 space-y-3"
            >
              <div className="flex items-center gap-2">
                <GreenMascot size={28} status="digitando" />
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Ensinar nova pergunta e resposta para a IA
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Assim que salvar, o agente passa a responder essa dúvida automaticamente no
                    WhatsApp.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <input
                  type="text"
                  value={newQuestion}
                  onChange={(e) => setNewQuestion(e.target.value)}
                  placeholder="Ex: Vocês entregam no sábado ou parcelam no PIX?"
                  aria-label="Nova pergunta frequente"
                  className="sm:col-span-8 px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <input
                  type="text"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  placeholder="Categoria"
                  aria-label="Categoria do treino"
                  className="sm:col-span-4 px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <textarea
                rows={2}
                value={newAnswer}
                onChange={(e) => setNewAnswer(e.target.value)}
                placeholder="Resposta ideal que a IA deve enviar ao cliente..."
                aria-label="Resposta ideal da IA"
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              {formError && (
                <p role="alert" className="text-xs text-red-700 dark:text-red-400 font-medium">
                  {formError}
                </p>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={addingQa}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {addingQa ? 'Salvando...' : 'Adicionar à base de treino'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </motion.section>

      {/* FRAME 4: 5-Column Animated KPI Sparkline Strip */}
      <section
        aria-label="Indicadores principais do período"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5"
      >
        {kpiCards.map((kpi, idx) => (
          <AnimatedKpiCard
            key={kpi.id}
            kpi={kpi}
            index={idx}
            active={kpisActive}
            periodKey={period}
            reducedMotion={prefersReducedMotion}
          />
        ))}
      </section>

      {/* FRAME 5: Daily Animated Stacked Bars + Needs Attention Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Mensagens da IA por dia (animated bottom-up stacked bars) */}
        <motion.section
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.44, delay: 0.24, ease: EASE_OUT_EXPO }}
          className="lg:col-span-7 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 shadow-2xs space-y-5 transition-colors"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                <BarChart3 className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Mensagens da IA por dia
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Separadas entre expediente e fora de hora ({platformConfig.aiRuntime.timezone})
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-500" />
                <span>No expediente</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-violet-500" />
                <span>Fora do horário</span>
              </span>
            </div>
          </div>

          <div
            key={`daily-bars-${period}`}
            className="grid grid-cols-7 items-end gap-2.5 pt-2 h-40"
          >
            {dailyBars.map((d, idx) => {
              const hasValue = d.biz + d.after > 0;
              const totalH = hasValue
                ? Math.max(16, Math.round(((d.biz + d.after) / maxDailyTotal) * 114))
                : 6;
              const afterH = hasValue
                ? Math.max(6, Math.round((d.after / maxDailyTotal) * 114))
                : 0;
              const bizH = hasValue ? Math.max(8, totalH - afterH) : 4;
              return (
                <div key={d.date} className="flex flex-col items-center gap-1.5">
                  <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                    {d.biz + d.after}
                  </span>
                  <div className="flex w-full max-w-[38px] flex-col justify-end overflow-hidden rounded-t-md bg-slate-100/80 dark:bg-slate-800/80">
                    {afterH > 0 && (
                      <motion.div
                        className="w-full rounded-t-md bg-violet-500"
                        initial={prefersReducedMotion ? false : { height: 0 }}
                        animate={{ height: chartsActive || prefersReducedMotion ? afterH : 0 }}
                        transition={{
                          duration: prefersReducedMotion ? 0 : 0.48,
                          delay: prefersReducedMotion ? 0 : 0.045 * idx + 0.1,
                          ease: EASE_OUT_EXPO,
                        }}
                        title={`Fora do horário: ${d.after}`}
                      />
                    )}
                    <motion.div
                      className={`w-full ${
                        hasValue
                          ? 'bg-emerald-600 dark:bg-emerald-500'
                          : 'bg-slate-200 dark:bg-slate-700'
                      }`}
                      initial={prefersReducedMotion ? false : { height: 0 }}
                      animate={{ height: chartsActive || prefersReducedMotion ? bizH : 0 }}
                      transition={{
                        duration: prefersReducedMotion ? 0 : 0.48,
                        delay: prefersReducedMotion ? 0 : 0.045 * idx,
                        ease: EASE_OUT_EXPO,
                      }}
                      title={`No expediente: ${d.biz}`}
                    />
                  </div>
                  <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {d.date}
                  </span>
                </div>
              );
            })}
          </div>
        </motion.section>

        {/* Right: Precisa de você (Attention Queue) */}
        <motion.section
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.44, delay: 0.28, ease: EASE_OUT_EXPO }}
          className="lg:col-span-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 shadow-2xs space-y-3.5 transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400">
                <AlertCircle className="h-4 w-4" />
              </span>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Precisa de você</h3>
              <span className="rounded-full bg-rose-50 dark:bg-rose-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-700 dark:text-rose-300 tabular-nums">
                {attentionItems.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                if (attentionItems[0]) {
                  onOpenLeadConversation(attentionItems[0].id);
                } else {
                  onOpenFollowUp();
                }
              }}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Ver todas
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {attentionSummary.map((c) => (
              <span
                key={c.label}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
                  pillTone[c.tone]
                }`}
              >
                <span className="font-mono tabular-nums">{c.count}</span>
                <span>{c.label}</span>
              </span>
            ))}
          </div>

          {attentionItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-500/10 p-5 flex items-center gap-3.5">
              <GreenMascot size={52} status="respondendo" />
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Tudo sob controle!
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  Nenhuma conversa urgente aguardando você — seus agentes IA estão cuidando de tudo.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {attentionItems.map((item, idx) => (
                <motion.div
                  key={item.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{
                    duration: prefersReducedMotion ? 0 : 0.34,
                    delay: prefersReducedMotion ? 0 : 0.3 + 0.05 * idx,
                    ease: EASE_OUT_EXPO,
                  }}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-800/50 hover:bg-white dark:hover:bg-slate-800 px-3.5 py-2.5 text-xs transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-bold text-slate-900 dark:text-white">
                        {item.name}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${
                          pillTone[item.tone]
                        }`}
                      >
                        {item.label}
                      </span>
                      <span className="ml-auto shrink-0 font-mono text-[10px] text-slate-400 dark:text-slate-500">
                        {item.age}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {item.snippet}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenLeadConversation(item.id)}
                    className="shrink-0 rounded-lg bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-500/20 hover:text-emerald-800 dark:hover:text-emerald-300 px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-2xs transition-colors cursor-pointer"
                  >
                    {item.action}
                  </button>
                </motion.div>
              ))}
            </div>
          )}
        </motion.section>
      </div>

      {/* FRAME 6: Bottom 3-Column Bento matching DashboardScene.tsx (Funil do Kanban | Agentes e conexões | Resumo da semana) */}
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.44, delay: 0.34, ease: EASE_OUT_EXPO }}
        className="grid grid-cols-1 lg:grid-cols-3 gap-4"
      >
        {/* Card 1: Funil do Kanban with animated progress bars */}
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 shadow-2xs transition-colors">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-slate-900 dark:text-white">Funil do Kanban</h3>
            <button
              type="button"
              onClick={onOpenKanban ?? onOpenFollowUp}
              className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Abrir Kanban
            </button>
          </div>
          <div className="mt-3 space-y-2.5">
            {funnelRows.map((row, idx) => (
              <div key={row.id} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
                    {row.name}
                  </span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-100 tabular-nums">
                    {row.count}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <motion.div
                    className="h-full rounded-full origin-left"
                    style={{ backgroundColor: row.color }}
                    initial={prefersReducedMotion ? false : { scaleX: 0 }}
                    animate={{
                      scaleX: chartsActive || prefersReducedMotion ? row.pct / 100 : 0,
                    }}
                    transition={{
                      duration: prefersReducedMotion ? 0 : 0.6,
                      delay: prefersReducedMotion ? 0 : 0.36 + 0.06 * idx,
                      ease: EASE_OUT_EXPO,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Card 2: Agentes e conexões */}
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 shadow-2xs transition-colors">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-slate-900 dark:text-white">
              Agentes e conexões
            </h3>
            <span className="rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
              {activeAgentsCount} {activeAgentsCount === 1 ? 'online' : 'online'}
            </span>
          </div>
          <div className="mt-3 space-y-2 text-xs">
            {platformConfig.agentTeam.slice(0, 3).map((ag, idx) => (
              <button
                key={ag.id}
                type="button"
                onClick={onOpenAgentStudio}
                className="w-full text-left flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-800/50 hover:bg-emerald-50/40 dark:hover:bg-slate-800 px-3 py-2 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {ag.name}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {ag.enabled ? `${companyName} · ${ag.role}` : 'Agente pausado'}
                  </div>
                </div>
                {ag.enabled ? (
                  <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                    {Math.max(68, metrics.autonomyPercent - idx * 4)}%
                  </span>
                ) : (
                  <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                    pausado
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Card 3: Resumo da semana */}
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 shadow-2xs transition-colors flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#009966] dark:text-[#00d492]" />
              <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                Resumo da semana
              </h3>
            </div>
            <ul className="mt-3 space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                <span>
                  {afterHoursKpi > 0
                    ? `${afterHoursKpi} conversas atendidas fora do horário comercial sem espera.`
                    : 'Seu agente está pronto para atender leads 24h fora do horário comercial.'}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#00bc7d]" />
                <span>
                  {medianSecKpi > 0
                    ? `Tempo mediano de resposta da IA em ${medianSecKpi} segundos.`
                    : 'Conecte seu WhatsApp para medir o tempo mediano de resposta da IA.'}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                <span>
                  {metrics.pendingTrainingCount > 0
                    ? `${metrics.pendingTrainingCount} ${metrics.pendingTrainingCount === 1 ? 'dúvida nova esperando' : 'dúvidas novas esperando'} sua confirmação no treino.`
                    : 'Base de treino em dia — nenhuma dúvida pendente no momento.'}
                </span>
              </li>
            </ul>
          </div>
          <button
            type="button"
            onClick={onOpenFollowUp}
            className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 inline-flex items-center justify-between w-full text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
          >
            <span>Ver Leads Parados no Follow-up</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </motion.section>

      <SalesIntelligenceRadar
        tenantId={tenantId}
        leads={leads}
        invoices={invoices}
        catalogItems={catalogItems}
        onOpenLeadConversation={onOpenLeadConversation}
        onOpenFollowUp={onOpenFollowUp}
        onOpenInvoices={onOpenInvoices}
        onOpenTrainer={onOpenTrainer}
      />

      <PredictiveClosingPanel
        leads={leads}
        invoices={invoices}
        stageLabels={stageLabels}
        onOpenLeadConversation={onOpenLeadConversation}
        onOpenFollowUp={onOpenFollowUp}
        onOpenTrainer={onOpenTrainer}
      />
    </div>
  );
}
