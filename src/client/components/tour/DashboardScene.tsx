import React, { useId, useRef, useState, useEffect, useLayoutEffect } from 'react';
import { motion } from 'motion/react';
import {
  RefreshCw,
  ArrowRight,
  HelpCircle,
  Check,
  Pencil,
  X,
  TrendingUp,
  TrendingDown,
  BarChart3,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import {
  BRAND_COLORS,
  DEMO_META,
  SPRING,
  STAGE_DIMS,
  fadeUp,
  navTarget,
  TourTimelineSpec,
} from './tourShared';

export const DASHBOARD_BEATS = {
  header: 'header',
  treino: 'treino',
  ringFill: 'ring-fill',
  teachClick: 'teach-click',
  teachFly: 'teach-fly',
  teachLand: 'teach-land',
  teachCollapse: 'teach-collapse',
  kpis: 'kpis',
  scrollChart: 'scroll-chart',
  chartBars: 'chart-bars',
  leave: 'leave',
} as const;

export const DASHBOARD_TARGETS = {
  treinoCard: 'dashboard-treino',
  gauge: 'dashboard-gauge',
  queueCard: 'dashboard-queue',
  queueApprove: 'dashboard-queue-approve-0',
  kpiRow: 'dashboard-kpis',
  chartRow: 'dashboard-chart-row',
  chartCard: 'dashboard-chart',
  attentionCard: 'dashboard-attention',
  attentionFirst: 'dashboard-attention-0',
} as const;

export const DASHBOARD_TIMELINE: TourTimelineSpec = {
  id: 'dashboard',
  duration: 6.5,
  route: 'dashboard',
  navItem: 'dashboard',
  beats: [
    { id: DASHBOARD_BEATS.header, at: 0.05 },
    { id: DASHBOARD_BEATS.treino, at: 0.2 },
    { id: DASHBOARD_BEATS.ringFill, at: 0.35 },
    { id: DASHBOARD_BEATS.kpis, at: 1.55 },
    { id: DASHBOARD_BEATS.teachClick, at: 2.9 },
    { id: DASHBOARD_BEATS.teachFly, at: 2.95 },
    { id: DASHBOARD_BEATS.teachLand, at: 3.5 },
    { id: DASHBOARD_BEATS.teachCollapse, at: 3.85 },
    { id: DASHBOARD_BEATS.scrollChart, at: 4.6 },
    { id: DASHBOARD_BEATS.chartBars, at: 4.85 },
    { id: DASHBOARD_BEATS.leave, at: 6.15 },
  ],
  cursor: [
    { at: 0.2, target: DASHBOARD_TARGETS.gauge, travel: 0.65 },
    { at: 1.4, target: DASHBOARD_TARGETS.queueCard, travel: 0.55 },
    { at: 2.35, target: DASHBOARD_TARGETS.queueApprove, click: true, travel: 0.55 },
    { at: 4.55, target: DASHBOARD_TARGETS.attentionFirst, travel: 0.6 },
    { at: 5.55, target: navTarget('follow-up'), click: true, travel: 0.6 },
  ],
  camera: [
    { at: 2.1, until: 4.15, target: DASHBOARD_TARGETS.treinoCard, zoom: 1.015 },
  ],
};

const TREINO_DATA = {
  currentPct: 84,
  goalPct: 90,
  deltaPts: 14,
  weeksCount: 6,
  knownBefore: 11,
  knownAfter: 12,
  weekly: [
    { label: 'Sem 1', pct: 70 },
    { label: 'Sem 2', pct: 73 },
    { label: 'Sem 3', pct: 76 },
    { label: 'Sem 4', pct: 79 },
    { label: 'Sem 5', pct: 82 },
    { label: 'Agora', pct: 84, current: true },
  ],
  agents: [
    { name: DEMO_META.agentName, pct: 84, active: true },
    { name: 'Pós-venda', pct: null, active: false },
  ],
  queue: [
    {
      id: 'q-sabado',
      question: 'Vocês abrem no sábado?',
      answer: 'Sim, das 9h às 13h.',
      askedCount: 9,
      confident: true,
    },
    {
      id: 'q-tinta',
      question: 'Vocês vendem tinta spray?',
      answer: 'Sim, temos várias cores em estoque.',
      askedCount: 6,
      confident: true,
    },
    {
      id: 'q-entrega',
      question: 'Entregam em Duque de Caxias?',
      answer: 'A IA não tinha certeza · você respondeu que sim, frete R$ 15',
      askedCount: 4,
      confident: false,
    },
  ],
};

interface KpiItem {
  id: string;
  label: string;
  value: number;
  suffix?: string;
  delta?: { pct: string; positive: boolean; favorable: boolean };
  sub: string;
  tone: 'emerald' | 'violet' | 'slate';
  series: number[];
}

const KPI_ITEMS: KpiItem[] = [
  {
    id: 'conversas',
    label: 'Conversas',
    value: 105,
    delta: { pct: '+23%', positive: true, favorable: true },
    sub: 'vs. 7 dias anteriores',
    tone: 'emerald',
    series: [11, 14, 13, 16, 15, 19, 17],
  },
  {
    id: 'mensagens',
    label: 'Mensagens da IA',
    value: 102,
    delta: { pct: '−4%', positive: false, favorable: true },
    sub: '72% do total · 39 do time',
    tone: 'emerald',
    series: [16, 15, 14, 16, 13, 15, 13],
  },
  {
    id: 'fora',
    label: 'Fora do horário',
    value: 56,
    delta: { pct: '+56%', positive: true, favorable: true },
    sub: 'noite e fim de semana',
    tone: 'violet',
    series: [5, 7, 6, 9, 8, 11, 10],
  },
  {
    id: 'fechado',
    label: 'Fechado',
    value: 6,
    sub: 'de 105 no funil (6%)',
    tone: 'emerald',
    series: [0, 1, 1, 1, 0, 2, 1],
  },
  {
    id: 'tempo',
    label: 'Tempo de resposta',
    value: 47,
    suffix: 's',
    delta: { pct: '−6%', positive: false, favorable: true },
    sub: 'mediana da IA',
    tone: 'slate',
    series: [54, 51, 49, 50, 48, 46, 47],
  },
];

const DAILY_BARS = [
  { date: '28/09', biz: 11, after: 6 },
  { date: '29/09', biz: 9, after: 5 },
  { date: '30/09', biz: 10, after: 6 },
  { date: '01/10', biz: 7, after: 5 },
  { date: '02/10', biz: 8, after: 7 },
  { date: '03/10', biz: 12, after: 8 },
  { date: '04/10', biz: 4, after: 10 },
];

const ATTENTION_DATA = {
  total: 4,
  counts: [
    { label: 'urgentes', count: 1, tone: 'rose' },
    { label: 'a IA errou', count: 1, tone: 'amber' },
    { label: 'sem resposta', count: 2, tone: 'slate' },
  ],
  items: [
    {
      name: 'Marina Costa',
      tag: 'Urgente',
      tagTone: 'rose',
      snippet: 'Cliente pediu ajuda com boleto vencido há 2 dias',
      age: '14min',
      action: 'Assumir',
    },
    {
      name: 'Carla Mendes',
      tag: 'IA errou',
      tagTone: 'amber',
      snippet: 'Perguntou prazo para Niterói e você corrigiu a resposta',
      age: '1h',
      action: 'Ensinar IA',
    },
    {
      name: 'Dona Zuleide',
      tag: 'Sem resposta',
      tagTone: 'slate',
      snippet: 'Aguardando confirmação do orçamento de reforma',
      age: '3h',
      action: 'Responder',
    },
  ],
};

const KANBAN_FUNNEL = [
  { label: 'Novo', count: 48, pct: 100, color: '#10b981' },
  { label: 'Em atendimento', count: 27, pct: 56, color: '#14b8a6' },
  { label: 'Orçamento enviado', count: 14, pct: 29, color: '#0ea5e9' },
  { label: 'Fechado', count: 11, pct: 23, color: '#059669' },
  { label: 'Perdido', count: 6, pct: 13, color: '#94a3b8' },
];

function useCountUp(target: number, active: boolean, durationMs = 650, isStatic = false) {
  const [val, setVal] = useState(isStatic ? target : 0);
  useEffect(() => {
    if (isStatic) {
      setVal(target);
      return;
    }
    if (!active) {
      setVal(0);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      setVal(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [active, durationMs, isStatic, target]);
  return val;
}

const GaugeRing: React.FC<{
  pct: number;
  size: number;
  stroke: number;
  goalPct?: number;
  active: boolean;
  isStatic?: boolean;
  children?: React.ReactNode;
}> = ({ pct, size, stroke, goalPct, active, isStatic, children }) => {
  const gradId = useId();
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = circ * (1 - (active || isStatic ? clamped / 100 : 0));

  let goalCoords: { x1: number; y1: number; x2: number; y2: number } | null = null;
  if (goalPct !== undefined) {
    const angle = (goalPct / 100) * 2 * Math.PI - Math.PI / 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const cx = size / 2;
    const cy = size / 2;
    const rIn = r - stroke / 2 - 2;
    const rOut = r + stroke / 2 + 2;
    goalCoords = {
      x1: cx + rIn * cos,
      y1: cy + rIn * sin,
      x2: cx + rOut * cos,
      y2: cy + rOut * sin,
    };
  }

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90 overflow-visible">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={BRAND_COLORS.brand400} />
            <stop offset="100%" stopColor={BRAND_COLORS.brand600} />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth={stroke}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          initial={isStatic ? false : { strokeDashoffset: circ }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        />
        {goalCoords && (
          <g className="rotate-90" style={{ transformOrigin: `${size / 2}px ${size / 2}px` }}>
            <line
              x1={goalCoords.x1}
              y1={goalCoords.y1}
              x2={goalCoords.x2}
              y2={goalCoords.y2}
              stroke="#475569"
              strokeWidth={1.75}
              strokeLinecap="round"
            />
          </g>
        )}
      </svg>
      {children && (
        <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
      )}
    </div>
  );
};

const MiniRing: React.FC<{
  pct: number;
  current?: boolean;
  active: boolean;
  isStatic?: boolean;
}> = ({ pct, current, active, isStatic }) => {
  const r = (40 - 4) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - (active || isStatic ? pct / 100 : 0));

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: 40, height: 40 }}>
      <svg width={40} height={40} className="-rotate-90">
        <circle cx={20} cy={20} r={r} fill="none" stroke="#e2e8f0" strokeWidth={4} />
        <motion.circle
          cx={20}
          cy={20}
          r={r}
          fill="none"
          stroke={current ? BRAND_COLORS.brand600 : BRAND_COLORS.brand400}
          strokeWidth={4}
          strokeLinecap="round"
          strokeDasharray={circ}
          initial={isStatic ? false : { strokeDashoffset: circ }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <span
        className={`absolute font-app-mono text-[11px] font-semibold tabular-nums ${
          current ? 'text-app-brand-700' : 'text-slate-600'
        }`}
      >
        {pct}
      </span>
    </div>
  );
};

const Sparkline: React.FC<{
  values: number[];
  tone: 'emerald' | 'violet' | 'slate';
  active: boolean;
  isStatic?: boolean;
}> = ({ values, tone, active, isStatic }) => {
  const gradId = useId();
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  const pts = values.map((v, idx) => [
    2 + (idx / Math.max(1, values.length - 1)) * 204,
    2 + (1 - (v - min) / span) * 28,
  ]);
  const linePath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L${pts[pts.length - 1][0].toFixed(1)},32 L${pts[0][0].toFixed(1)},32 Z`;
  const color =
    tone === 'violet'
      ? BRAND_COLORS.violet
      : tone === 'slate'
      ? '#64748b'
      : BRAND_COLORS.brand500;

  return (
    <motion.svg
      viewBox="0 0 208 32"
      className="h-7 w-full overflow-visible"
      preserveAspectRatio="none"
      initial={isStatic ? false : { clipPath: 'inset(0 100% 0 0)' }}
      animate={{ clipPath: active || isStatic ? 'inset(0 0% 0 0)' : 'inset(0 100% 0 0)' }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.25} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </motion.svg>
  );
};

interface FlyingRects {
  startX: number;
  startY: number;
  width: number;
  height: number;
  dx: number;
  dy: number;
}

const TreinoSection: React.FC<{
  reached: (beat: string) => boolean;
  isStatic?: boolean;
}> = ({ reached, isStatic }) => {
  const ringActive = reached(DASHBOARD_BEATS.ringFill);
  const teachClicked = reached(DASHBOARD_BEATS.teachClick);
  const teachFlying = reached(DASHBOARD_BEATS.teachFly);
  const teachLanded = reached(DASHBOARD_BEATS.teachLand);
  const teachCollapsed = reached(DASHBOARD_BEATS.teachCollapse);

  const displayPct = useCountUp(TREINO_DATA.currentPct, ringActive, 700, isStatic);
  const knownCount = teachLanded ? TREINO_DATA.knownAfter : TREINO_DATA.knownBefore;
  const remainingCount = teachCollapsed
    ? TREINO_DATA.queue.length - 1
    : TREINO_DATA.queue.length;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const gaugeRef = useRef<HTMLDivElement | null>(null);
  const row0Ref = useRef<HTMLDivElement | null>(null);
  const [flyRect, setFlyRect] = useState<FlyingRects | null>(null);

  useLayoutEffect(() => {
    if (!teachFlying || isStatic) return;
    const container = containerRef.current;
    const row = row0Ref.current;
    const gauge = gaugeRef.current;
    if (!container || !row || !gauge) return;
    const cRect = container.getBoundingClientRect();
    const rRect = row.getBoundingClientRect();
    const gRect = gauge.getBoundingClientRect();
    if (cRect.width === 0) return;

    const tourRoot = container.closest('[data-tour-root]');
    const rootWidth = tourRoot ? tourRoot.getBoundingClientRect().width : cRect.width;
    const scaleFactor =
      rootWidth > 0
        ? (tourRoot?.getAttribute('data-tour-layout') === 'mobile'
            ? STAGE_DIMS.mobile.width
            : STAGE_DIMS.desktop.width) / rootWidth
        : 1;

    const startX = (rRect.left - cRect.left) * scaleFactor;
    const startY = (rRect.top - cRect.top) * scaleFactor;
    const width = rRect.width * scaleFactor;
    const height = rRect.height * scaleFactor;
    const targetX = (gRect.left - cRect.left + gRect.width / 2) * scaleFactor - width / 2;
    const targetY = (gRect.top - cRect.top + gRect.height / 2) * scaleFactor - height / 2;

    setFlyRect({
      startX,
      startY,
      width,
      height,
      dx: targetX - startX,
      dy: targetY - startY,
    });
  }, [teachFlying, isStatic]);

  const showFlyingCard = !isStatic && teachFlying && !teachCollapsed && flyRect !== null;
  const showLandingPulse = !isStatic && teachLanded && !reached(DASHBOARD_BEATS.scrollChart);

  return (
    <motion.section
      ref={containerRef}
      data-tour-target={DASHBOARD_TARGETS.treinoCard}
      {...fadeUp(isStatic, 0.05)}
      className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-app-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Treino da IA</h2>
          <span className="rounded-full bg-app-brand-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-app-brand-700 ring-1 ring-inset ring-app-brand-600/20">
            Beta
          </span>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-500">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            <span>{DEMO_META.agentName}</span>
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-app-brand-700">
            <span>Abrir treino</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>

      <div className="grid grid-cols-[320px_minmax(0,1fr)_336px] divide-x divide-slate-100">
        {/* Left column: Gauge */}
        <div
          data-tour-target={DASHBOARD_TARGETS.gauge}
          className="flex items-center gap-4 p-5"
        >
          <div ref={gaugeRef} className="relative shrink-0">
            {showLandingPulse && (
              <motion.span
                key="ring-pulse"
                className="pointer-events-none absolute -inset-1.5 rounded-full border-2 border-app-brand-400"
                initial={{ scale: 0.92, opacity: 0.85 }}
                animate={{ scale: 1.18, opacity: 0 }}
                transition={{ duration: 0.7, ease: 'easeOut' }}
              />
            )}
            <GaugeRing
              pct={TREINO_DATA.currentPct}
              size={128}
              stroke={10}
              goalPct={TREINO_DATA.goalPct}
              active={ringActive}
              isStatic={isStatic}
            >
              <div className="flex items-baseline">
                <span className="font-app-mono text-[28px] font-bold leading-none tracking-tight text-slate-900 tabular-nums">
                  {displayPct}
                </span>
                <span className="font-app-mono text-sm font-semibold text-slate-400">%</span>
              </div>
              <span className="mt-1 text-[10px] font-medium text-slate-500">
                resolve sozinha
              </span>
            </GaugeRing>
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium leading-snug text-slate-700">
              Das conversas da semana, ela resolveu sem te chamar
            </div>
            <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
              <TrendingUp className="h-3 w-3" />
              <span>
                +{TREINO_DATA.deltaPts} pontos em {TREINO_DATA.weeksCount} semanas
              </span>
            </div>
            <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-500">
              <motion.span
                key={knownCount}
                initial={isStatic ? false : { scale: 1.18, color: BRAND_COLORS.brand600 }}
                animate={{ scale: 1, color: '#334155' }}
                transition={SPRING.snappy}
                className="font-semibold text-slate-700 tabular-nums"
              >
                Já sabe {knownCount} coisas
              </motion.span>
              <span>·</span>
              <span>meta {TREINO_DATA.goalPct}%</span>
            </div>
          </div>
        </div>

        {/* Center column: Semana a semana + Por agente */}
        <div className="flex flex-col justify-between p-5">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Semana a semana
              </span>
              <span className="text-[11px] text-slate-400">% resolvida sozinha</span>
            </div>
            <div className="mt-2.5 grid grid-cols-6 gap-1.5">
              {TREINO_DATA.weekly.map((w) => (
                <div key={w.label} className="flex flex-col items-center gap-1">
                  <MiniRing
                    pct={w.pct}
                    current={w.current}
                    active={ringActive}
                    isStatic={isStatic}
                  />
                  <span
                    className={`text-[10px] ${
                      w.current ? 'font-semibold text-slate-800' : 'text-slate-400'
                    }`}
                  >
                    {w.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-3 border-t border-slate-100 pt-2.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Por agente
            </div>
            <div className="mt-1.5 flex items-center gap-4">
              {TREINO_DATA.agents.map((ag) => (
                <div key={ag.name} className="flex min-w-0 flex-1 items-center gap-2">
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      ag.active ? 'bg-emerald-500' : 'bg-slate-300'
                    }`}
                  />
                  <span className="truncate text-xs font-medium text-slate-700">{ag.name}</span>
                  {ag.pct !== null ? (
                    <span className="ml-auto font-app-mono text-xs font-semibold text-slate-800 tabular-nums">
                      {ag.pct}%
                    </span>
                  ) : (
                    <span className="ml-auto rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                      pausado —
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right column: Para ela aprender */}
        <div
          data-tour-target={DASHBOARD_TARGETS.queueCard}
          className="flex flex-col p-5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-800">Para ela aprender</span>
              <motion.span
                key={remainingCount}
                initial={isStatic ? false : { scale: 1.15 }}
                animate={{ scale: 1 }}
                transition={SPRING.snappy}
                className="rounded-full bg-amber-50 px-1.5 py-0.5 font-app-mono text-[10px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-600/20 tabular-nums"
              >
                {remainingCount}
              </motion.span>
            </div>
            <span className="text-[11px] font-medium text-slate-400">da semana</span>
          </div>

          <div className="mt-2.5 space-y-2">
            {TREINO_DATA.queue.map((item, idx) => {
              const isFirst = idx === 0;
              if (isFirst && teachCollapsed && !isStatic) return null;
              return (
                <motion.div
                  key={item.id}
                  ref={isFirst ? row0Ref : undefined}
                  layout
                  initial={false}
                  animate={{
                    opacity: isFirst && teachFlying && !isStatic ? 0 : 1,
                    scale: isFirst && teachClicked && !teachFlying && !isStatic ? 0.98 : 1,
                  }}
                  transition={SPRING.firm}
                  className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs transition-colors ${
                    isFirst && teachClicked && !isStatic
                      ? 'border-app-brand-300 bg-app-brand-50/60'
                      : 'border-slate-200/80 bg-slate-50/60'
                  }`}
                >
                  <HelpCircle
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      item.confident ? 'text-app-brand-600' : 'text-amber-500'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-semibold text-slate-800">
                        {item.question}
                      </span>
                      <span className="shrink-0 rounded bg-slate-200/70 px-1 py-0.5 font-app-mono text-[9px] font-semibold text-slate-600 tabular-nums">
                        {item.askedCount}x
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-500">
                      {item.answer}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span
                      data-tour-target={isFirst ? DASHBOARD_TARGETS.queueApprove : undefined}
                      className={`flex h-6 w-6 items-center justify-center rounded-lg transition-colors ${
                        isFirst && teachClicked && !isStatic
                          ? 'bg-app-brand-600 text-white shadow-sm'
                          : 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </span>
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-400">
                      <Pencil className="h-3 w-3" />
                    </span>
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-400">
                      <X className="h-3 w-3" />
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Flying card overlay when teaching */}
      {showFlyingCard && flyRect && (
        <motion.div
          key="flying-teach-card"
          aria-hidden="true"
          className="pointer-events-none absolute z-30 flex items-center gap-2 rounded-xl border border-app-brand-400 bg-white px-3 py-2 text-xs shadow-lg ring-2 ring-app-brand-400/40"
          style={{
            left: flyRect.startX,
            top: flyRect.startY,
            width: flyRect.width,
            height: flyRect.height,
          }}
          initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
          animate={{
            x: [0, flyRect.dx * 0.55, flyRect.dx],
            y: [0, Math.min(-28, flyRect.dy - 24), flyRect.dy],
            scale: [1, 0.72, 0.22],
            opacity: [1, 0.95, 0],
          }}
          transition={{ duration: 0.62, ease: [0.22, 1, 0.36, 1] }}
        >
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-app-brand-500 text-white">
            <Check className="h-3 w-3" />
          </span>
          <span className="truncate font-semibold text-slate-800">
            {TREINO_DATA.queue[0].question}
          </span>
        </motion.div>
      )}
    </motion.section>
  );
};

const KpiCard: React.FC<{
  kpi: KpiItem;
  index: number;
  active: boolean;
  isStatic?: boolean;
}> = ({ kpi, index, active, isStatic }) => {
  const num = useCountUp(kpi.value, active, 650, isStatic);
  return (
    <motion.div
      {...fadeUp(isStatic, 0.04 * index, 6)}
      className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-app-xs"
    >
      <div className="flex items-start justify-between gap-1">
        <span className="text-[11px] font-medium text-slate-500">{kpi.label}</span>
        {kpi.delta && (
          <span
            className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-app-mono text-[10px] font-semibold tabular-nums ${
              kpi.delta.favorable
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-rose-50 text-rose-700'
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
        <span className="font-app-mono text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
          {num}
        </span>
        {kpi.suffix && (
          <span className="font-app-mono text-sm font-semibold text-slate-400">
            {kpi.suffix}
          </span>
        )}
      </div>
      <div className="mt-2">
        <Sparkline values={kpi.series} tone={kpi.tone} active={active} isStatic={isStatic} />
      </div>
      <div className="mt-1 truncate text-[10px] text-slate-400">{kpi.sub}</div>
    </motion.div>
  );
};

const DailyChartCard: React.FC<{ active: boolean; isStatic?: boolean }> = ({
  active,
  isStatic,
}) => {
  const maxTotal = Math.max(...DAILY_BARS.map((d) => d.biz + d.after), 1);
  return (
    <div
      data-tour-target={DASHBOARD_TARGETS.chartCard}
      className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-app-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-app-brand-50 text-app-brand-600">
            <BarChart3 className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-xs font-semibold text-slate-900">Mensagens da IA por dia</h3>
            <p className="text-[11px] text-slate-400">
              Separadas entre expediente e fora de hora
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm bg-emerald-600" />
            <span>No expediente</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm bg-violet-500" />
            <span>Fora do horário</span>
          </span>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-7 items-end gap-2.5 pt-2" style={{ height: 148 }}>
        {DAILY_BARS.map((d, idx) => {
          const totalH = Math.round(((d.biz + d.after) / maxTotal) * 112);
          const afterH = Math.round((d.after / maxTotal) * 112);
          const bizH = Math.max(4, totalH - afterH);
          return (
            <div key={d.date} className="flex flex-col items-center gap-1.5">
              <div className="flex w-full max-w-[36px] flex-col justify-end overflow-hidden rounded-t-md bg-slate-100/70">
                <motion.div
                  className="w-full rounded-t-md bg-violet-500"
                  initial={isStatic ? false : { height: 0 }}
                  animate={{ height: active || isStatic ? afterH : 0 }}
                  transition={{
                    duration: 0.45,
                    delay: isStatic ? 0 : 0.04 * idx + 0.1,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                />
                <motion.div
                  className="w-full bg-emerald-600"
                  initial={isStatic ? false : { height: 0 }}
                  animate={{ height: active || isStatic ? bizH : 0 }}
                  transition={{
                    duration: 0.45,
                    delay: isStatic ? 0 : 0.04 * idx,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                />
              </div>
              <span className="font-app-mono text-[10px] text-slate-400 tabular-nums">
                {d.date}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const AttentionCard: React.FC = () => {
  const pillTone: Record<string, string> = {
    rose: 'bg-rose-50 text-rose-700 ring-rose-600/20',
    amber: 'bg-amber-50 text-amber-700 ring-amber-600/20',
    slate: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  };

  return (
    <div
      data-tour-target={DASHBOARD_TARGETS.attentionCard}
      className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-app-xs"
    >
      <div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
              <AlertCircle className="h-4 w-4" />
            </span>
            <h3 className="text-xs font-semibold text-slate-900">Precisa de você</h3>
            <span className="rounded-full bg-rose-50 px-2 py-0.5 font-app-mono text-[11px] font-bold text-rose-700 tabular-nums">
              {ATTENTION_DATA.total}
            </span>
          </div>
          <span className="text-[11px] font-semibold text-app-brand-700">Ver todas</span>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {ATTENTION_DATA.counts.map((c) => (
            <span
              key={c.label}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${
                pillTone[c.tone]
              }`}
            >
              <span className="font-app-mono tabular-nums">{c.count}</span>
              <span>{c.label}</span>
            </span>
          ))}
        </div>

        <div className="mt-3 space-y-2">
          {ATTENTION_DATA.items.map((item, idx) => (
            <div
              key={item.name}
              data-tour-target={idx === 0 ? DASHBOARD_TARGETS.attentionFirst : undefined}
              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2 text-xs"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate font-semibold text-slate-800">{item.name}</span>
                  <span
                    className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold ring-1 ring-inset ${
                      pillTone[item.tagTone]
                    }`}
                  >
                    {item.tag}
                  </span>
                  <span className="ml-auto shrink-0 font-app-mono text-[10px] text-slate-400">
                    {item.age}
                  </span>
                </div>
                <div className="mt-0.5 truncate text-[11px] text-slate-500">
                  {item.snippet}
                </div>
              </div>
              <span className="shrink-0 rounded-lg bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 shadow-2xs ring-1 ring-slate-200">
                {item.action}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const BottomThreeRow: React.FC = () => (
  <div className="grid grid-cols-3 gap-4">
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-app-xs">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold text-slate-900">Funil do Kanban</h3>
        <span className="text-[11px] font-semibold text-app-brand-700">Abrir Kanban</span>
      </div>
      <div className="mt-3 space-y-2">
        {KANBAN_FUNNEL.map((row) => (
          <div key={row.label} className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-slate-700">{row.label}</span>
              <span className="font-app-mono font-semibold text-slate-800 tabular-nums">
                {row.count}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full"
                style={{ width: `${row.pct}%`, backgroundColor: row.color }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>

    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-app-xs">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold text-slate-900">Agentes e conexões</h3>
        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
          1 online
        </span>
      </div>
      <div className="mt-3 space-y-2 text-xs">
        <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2">
          <div>
            <div className="font-semibold text-slate-800">{DEMO_META.agentName}</div>
            <div className="text-[11px] text-slate-500">
              {DEMO_META.storeName} · WhatsApp conectado
            </div>
          </div>
          <span className="font-app-mono text-xs font-semibold text-emerald-700">84%</span>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/40 px-3 py-2 text-slate-500">
          <div>
            <div className="font-medium text-slate-700">Pós-venda</div>
            <div className="text-[11px] text-slate-400">Sem número vinculado</div>
          </div>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium">
            pausado
          </span>
        </div>
      </div>
    </div>

    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-app-xs">
      <div className="flex items-center gap-1.5">
        <Sparkles className="h-3.5 w-3.5 text-app-brand-600" />
        <h3 className="text-xs font-semibold text-slate-900">Resumo da semana</h3>
      </div>
      <ul className="mt-3 space-y-2 text-xs text-slate-600">
        <li className="flex items-start gap-2">
          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
          <span>56 conversas atendidas fora do horário comercial sem espera.</span>
        </li>
        <li className="flex items-start gap-2">
          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-app-brand-500" />
          <span>Tempo mediano de resposta caiu para 47 segundos.</span>
        </li>
        <li className="flex items-start gap-2">
          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
          <span>2 dúvidas novas esperando sua confirmação no treino.</span>
        </li>
      </ul>
    </div>
  </div>
);

export interface DashboardSceneProps {
  reached: (beat: string) => boolean;
  isStatic?: boolean;
}

export const DashboardScene: React.FC<DashboardSceneProps> = ({ reached, isStatic }) => {
  const kpisActive = reached(DASHBOARD_BEATS.kpis);
  const scrolled = reached(DASHBOARD_BEATS.scrollChart);
  const chartBarsActive = reached(DASHBOARD_BEATS.chartBars);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const chartRowRef = useRef<HTMLDivElement | null>(null);
  const [scrollY, setScrollY] = useState(0);

  useLayoutEffect(() => {
    if (isStatic || !scrolled) {
      setScrollY(0);
      return;
    }
    const vp = viewportRef.current;
    const ct = contentRef.current;
    const cr = chartRowRef.current;
    if (!vp || !ct || !cr) return;
    const maxScroll = Math.max(0, ct.scrollHeight - vp.clientHeight + 16);
    const desired = Math.max(0, cr.offsetTop + cr.offsetHeight - vp.clientHeight + 24);
    setScrollY(-Math.min(maxScroll, desired));
  }, [scrolled, isStatic]);

  return (
    <div ref={viewportRef} className="relative h-full w-full overflow-hidden">
      <motion.div
        ref={contentRef}
        initial={false}
        animate={{ y: scrollY }}
        transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
        className="space-y-4 px-6 py-5"
      >
        <motion.div
          {...fadeUp(isStatic, 0)}
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">Dashboard</h1>
            <p className="text-xs text-slate-500">
              Olá, {DEMO_META.ownerFirst}. Veja como o seu WhatsApp está indo.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-400">Atualizado às 19:00</span>
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs shadow-2xs">
              {['Hoje', '7 dias', '30 dias'].map((label) => {
                const isSelected = label === '7 dias';
                return (
                  <span
                    key={label}
                    className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                      isSelected
                        ? 'bg-app-brand-600 font-semibold text-white shadow-2xs'
                        : 'text-slate-600'
                    }`}
                  >
                    {label}
                  </span>
                );
              })}
            </div>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-2xs">
              <RefreshCw className="h-3.5 w-3.5" />
            </span>
          </div>
        </motion.div>

        <TreinoSection reached={reached} isStatic={isStatic} />

        <div data-tour-target={DASHBOARD_TARGETS.kpiRow} className="grid grid-cols-5 gap-3">
          {KPI_ITEMS.map((kpi, idx) => (
            <KpiCard
              key={kpi.id}
              kpi={kpi}
              index={idx}
              active={kpisActive}
              isStatic={isStatic}
            />
          ))}
        </div>

        <div
          ref={chartRowRef}
          data-tour-target={DASHBOARD_TARGETS.chartRow}
          className="grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-4"
        >
          <DailyChartCard active={chartBarsActive} isStatic={isStatic} />
          <AttentionCard />
        </div>

        <BottomThreeRow />
      </motion.div>
    </div>
  );
};
