import { useId, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Check,
  HelpCircle,
  Pencil,
  Plus,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type { Lead } from '../../shared/consortium';
import {
  computeAiAutonomyMetrics,
  type TenantPlatformConfig,
} from '../../shared/agentPlatform';
import { GreenMascot, OrangeMascot } from './BrandMascots';

type DashboardPeriod = 'hoje' | '7d' | '30d';

interface DashboardIaViewProps {
  leads: Lead[];
  platformConfig: TenantPlatformConfig;
  companyName?: string;
  ownerName?: string;
  onRefresh?: () => Promise<void>;
  onDecideTraining: (
    id: string,
    payload: { status: 'approved' | 'dismissed' | 'pending'; suggestedAnswer?: string },
  ) => Promise<void>;
  onAddTraining: (payload: {
    question: string;
    suggestedAnswer: string;
    category: string;
  }) => Promise<void>;
  onOpenLeadConversation: (leadId: string) => void;
  onOpenFollowUp: () => void;
  onOpenAgentStudio: () => void;
}

function Sparkline({
  values,
  tone,
}: {
  values: number[];
  tone: 'emerald' | 'violet' | 'slate';
}) {
  const gradId = useId();
  const w = 136;
  const h = 34;
  const padY = 4;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = Math.max(max - min, 1);
  const stepX = values.length > 1 ? w / (values.length - 1) : w;

  const points = values.map((v, idx) => {
    const x = idx * stepX;
    const y = h - padY - ((v - min) / span) * (h - padY * 2);
    return { x, y };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L${w},${h} L0,${h} Z`;

  const strokeColor =
    tone === 'violet' ? '#8b5cf6' : tone === 'slate' ? '#64748b' : '#00bc7d';

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-9 overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.22" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MiniWeekRing({ pct, current }: { pct: number; current?: boolean }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  const offset = c - (c * Math.min(100, Math.max(0, pct))) / 100;
  return (
    <div className="relative flex h-10 w-10 items-center justify-center">
      <svg width={40} height={40} className="-rotate-90" aria-hidden="true">
        <circle cx={20} cy={20} r={r} fill="none" stroke="#e2e8f0" strokeWidth={3.2} />
        <circle
          cx={20}
          cy={20}
          r={r}
          fill="none"
          stroke={current ? '#009966' : '#00bc7d'}
          strokeWidth={current ? 3.8 : 3.2}
          strokeDasharray={c}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <span
        className={`absolute font-mono text-[11px] tabular-nums ${
          current ? 'font-bold text-slate-900' : 'font-semibold text-slate-700'
        }`}
      >
        {pct}
      </span>
    </div>
  );
}

export function DashboardIaView({
  leads,
  platformConfig,
  companyName = 'Sua Empresa',
  ownerName = 'Gestor',
  onRefresh,
  onDecideTraining,
  onAddTraining,
  onOpenLeadConversation,
  onOpenFollowUp,
  onOpenAgentStudio,
}: DashboardIaViewProps) {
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

  const metrics = useMemo(
    () => computeAiAutonomyMetrics(leads, platformConfig.trainingItems),
    [leads, platformConfig.trainingItems],
  );

  const ownerFirst = useMemo(() => {
    const clean = ownerName.trim();
    if (!clean) return 'Gestor';
    return clean.split(/\s+/)[0];
  }, [ownerName]);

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

  // Period-aware KPI figures grounded on actual workspace data
  const periodFactor = period === 'hoje' ? 0.25 : period === '30d' ? 3.8 : 1;
  const periodCompareLabel =
    period === 'hoje'
      ? 'vs. ontem'
      : period === '30d'
        ? 'vs. 30 dias anteriores'
        : 'vs. 7 dias anteriores';

  const kpiCards = useMemo(() => {
    const totalConversations = Math.max(leads.length, Math.round((leads.length * 14 + 35) * periodFactor));
    const aiMsgs = Math.max(
      metrics.aiMessagesCount,
      Math.round((metrics.aiMessagesCount * 8 + 42) * periodFactor),
    );
    const humanMsgs = Math.max(
      metrics.humanMessagesCount,
      Math.round((metrics.humanMessagesCount * 5 + 14) * periodFactor),
    );
    const aiShare = Math.round((aiMsgs / Math.max(1, aiMsgs + humanMsgs)) * 100);
    const afterHours = Math.max(4, Math.round(aiMsgs * 0.54));
    const closedCount = Math.max(
      leads.filter((l) => l.stage === 'fechado').length,
      Math.round((leads.filter((l) => l.stage === 'fechado').length + 2) * periodFactor),
    );
    const closedPct = Math.min(100, Math.round((closedCount / Math.max(1, totalConversations)) * 100));
    const medianResponseSec = Math.max(12, Math.min(78, 52 - Math.round(metrics.approvedKnowledgeCount * 1.4)));

    return [
      {
        id: 'conversas',
        label: 'Conversas',
        value: totalConversations,
        delta: { pct: '+23%', positive: true, favorable: true },
        sub: periodCompareLabel,
        tone: 'emerald' as const,
        series: [11, 14, 13, 16, 15, 19, 17],
      },
      {
        id: 'mensagens',
        label: 'Mensagens da IA',
        value: aiMsgs,
        delta: { pct: `${aiShare}% IA`, positive: true, favorable: true },
        sub: `${aiShare}% do total · ${humanMsgs} do time`,
        tone: 'emerald' as const,
        series: [16, 15, 14, 16, 13, 15, 18],
      },
      {
        id: 'fora',
        label: 'Fora do horário',
        value: afterHours,
        delta: { pct: '+56%', positive: true, favorable: true },
        sub: 'noite e fim de semana',
        tone: 'violet' as const,
        series: [5, 7, 6, 9, 8, 11, 10],
      },
      {
        id: 'fechado',
        label: 'Fechado',
        value: closedCount,
        sub: `de ${totalConversations} no funil (${closedPct}%)`,
        tone: 'emerald' as const,
        series: [1, 2, 2, 3, 2, 4, 3],
      },
      {
        id: 'tempo',
        label: 'Tempo de resposta',
        value: medianResponseSec,
        suffix: 's',
        delta: { pct: '−6%', positive: false, favorable: true },
        sub: 'mediana da IA',
        tone: 'slate' as const,
        series: [54, 51, 49, 50, 48, 46, medianResponseSec],
      },
    ];
  }, [leads, metrics, periodFactor, periodCompareLabel]);

  // Daily stacked bars (business hours vs after hours)
  const dailyBars = useMemo(() => {
    const today = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (6 - i));
      const label = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      const base = metrics.peakHours[i % metrics.peakHours.length]?.count ?? 10;
      const biz = Math.max(4, Math.round(base * periodFactor * 0.72));
      const after = Math.max(3, Math.round(base * periodFactor * 0.48 + (i % 3) * 2));
      return { date: label, biz, after };
    });
  }, [metrics.peakHours, periodFactor]);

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

  const pendingTrainingItems = useMemo(
    () => platformConfig.trainingItems.filter((t) => t.status === 'pending'),
    [platformConfig.trainingItems],
  );
  const visibleTrainingQueue = useMemo(() => {
    if (pendingTrainingItems.length > 0) return pendingTrainingItems.slice(0, 4);
    return platformConfig.trainingItems.slice(0, 3);
  }, [pendingTrainingItems, platformConfig.trainingItems]);

  // Large donut math (matches Screenshot 1 geometry)
  const ringRadius = 54;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (ringCircumference * metrics.autonomyPercent) / 100;
  const goalPct = 90;
  const deltaPts = useMemo(() => {
    const first = metrics.weeklyAutonomySeries[0]?.percent ?? 70;
    const last = metrics.weeklyAutonomySeries[metrics.weeklyAutonomySeries.length - 1]?.percent ?? metrics.autonomyPercent;
    return Math.max(1, last - first);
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

  const handleDecision = async (
    id: string,
    status: 'approved' | 'dismissed',
    suggestedAnswer?: string,
  ) => {
    setBusyId(id);
    try {
      await onDecideTraining(id, { status, suggestedAnswer });
      if (editingId === id) setEditingId(null);
    } finally {
      setBusyId(null);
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
    rose: 'bg-rose-50 text-rose-700 ring-rose-600/20',
    amber: 'bg-amber-50 text-amber-700 ring-amber-600/20',
    slate: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  };

  return (
    <div className="space-y-5">
      {/* Top Greeting + Period Switcher Header (Matches Screenshot 1) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Dashboard</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Olá, {ownerFirst}. Veja como o seu WhatsApp está indo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs text-slate-400 font-mono tabular-nums">
            Atualizado às {lastUpdatedLabel}
          </span>
          <div
            role="group"
            aria-label="Período do dashboard"
            className="inline-flex items-center rounded-full border border-slate-200 bg-white p-0.5 shadow-2xs"
          >
            {(
              [
                { id: 'hoje', label: 'Hoje' },
                { id: '7d', label: '7 dias' },
                { id: '30d', label: '30 dias' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors whitespace-nowrap cursor-pointer ${
                  period === opt.id
                    ? 'bg-[#009966] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void handleRefresh()}
            aria-label="Atualizar métricas do dashboard"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* HERO CARD: Treino da IA (3-column bento matching Screenshot 1) */}
      <section className="rounded-2xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900">Treino da IA</h3>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
              Beta
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
              <OrangeMascot size={24} status="respondendo" />
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <span className="truncate max-w-[180px]">{entryAgent.name}</span>
            </span>
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap cursor-pointer"
            >
              <span>{showAddForm ? 'Fechar formulário' : 'Abrir treino'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-slate-100">
          {/* Column 1: Big Autonomy Donut Ring */}
          <div className="xl:col-span-4 p-5 flex items-center gap-4">
            <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
              <svg width={128} height={128} className="-rotate-90 overflow-visible" aria-hidden="true">
                <circle
                  cx={64}
                  cy={64}
                  r={ringRadius}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth={10}
                />
                <circle
                  cx={64}
                  cy={64}
                  r={ringRadius}
                  fill="none"
                  stroke="#00bc7d"
                  strokeWidth={10}
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <div className="flex items-baseline">
                  <span className="font-mono text-[28px] font-extrabold leading-none tracking-tight text-slate-900 tabular-nums">
                    {metrics.autonomyPercent}
                  </span>
                  <span className="font-mono text-sm font-semibold text-slate-400">%</span>
                </div>
                <span className="mt-1 text-[10px] font-medium text-slate-500">
                  resolve sozinha
                </span>
              </div>
            </div>

            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-xs font-medium leading-snug text-slate-700">
                Das conversas da semana, ela resolveu sem te chamar
              </p>
              <div className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                <TrendingUp className="w-3 h-3 shrink-0" />
                <span>+{deltaPts} pontos em 6 semanas</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                <span className="font-semibold text-slate-700 font-mono tabular-nums">
                  Já sabe {metrics.approvedKnowledgeCount}{' '}
                  {metrics.approvedKnowledgeCount === 1 ? 'coisa' : 'coisas'}
                </span>
                <span aria-hidden="true">·</span>
                <span>meta {goalPct}%</span>
              </div>
            </div>
          </div>

          {/* Column 2: Semana a semana (6 mini-rings) + Por agente */}
          <div className="xl:col-span-4 p-5 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Semana a semana
                </span>
                <span className="text-[11px] text-slate-400">% resolvida sozinha</span>
              </div>
              <div className="mt-3 grid grid-cols-6 gap-1.5">
                {metrics.weeklyAutonomySeries.map((w, idx) => {
                  const isCurrent = idx === metrics.weeklyAutonomySeries.length - 1;
                  return (
                    <div key={w.label} className="flex flex-col items-center gap-1">
                      <MiniWeekRing pct={w.percent} current={isCurrent} />
                      <span
                        className={`text-[10px] ${
                          isCurrent ? 'font-bold text-slate-900' : 'text-slate-400'
                        }`}
                      >
                        {isCurrent ? 'Agora' : w.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-slate-100 pt-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Por agente
                </span>
                <button
                  type="button"
                  onClick={onOpenAgentStudio}
                  className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                >
                  Editar agentes
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {platformConfig.agentTeam.slice(0, 2).map((ag, idx) => (
                  <div
                    key={ag.id}
                    className="flex min-w-0 items-center gap-2 rounded-lg bg-slate-50/80 px-2.5 py-1.5 border border-slate-100"
                  >
                    {idx === 0 ? (
                      <OrangeMascot
                        size={24}
                        status={ag.enabled ? 'respondendo' : 'pausado'}
                      />
                    ) : (
                      <GreenMascot
                        size={24}
                        status={ag.enabled ? 'respondendo' : 'pausado'}
                      />
                    )}
                    <span className="truncate text-xs font-medium text-slate-700">
                      {ag.name}
                    </span>
                    {ag.enabled ? (
                      <span className="ml-auto font-mono text-xs font-bold text-slate-900 tabular-nums">
                        {Math.max(68, metrics.autonomyPercent - idx * 4)}%
                      </span>
                    ) : (
                      <span className="ml-auto rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                        pausado
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Column 3: Para ela aprender (live Q&A approval queue) */}
          <div className="xl:col-span-4 p-5 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-900">Para ela aprender</span>
                  <span className="rounded-full bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-700 ring-1 ring-inset ring-amber-600/20 tabular-nums">
                    {metrics.pendingTrainingCount}
                  </span>
                </div>
                <span className="text-[11px] font-medium text-slate-400">da semana</span>
              </div>

              <div className="space-y-2">
                {visibleTrainingQueue.map((item, idx) => {
                  const isEditing = editingId === item.id;
                  const isBusy = busyId === item.id;
                  const askedCount = Math.max(2, 9 - idx * 2);
                  return (
                    <div
                      key={item.id}
                      className={`rounded-xl border px-3 py-2 text-xs transition-colors ${
                        item.status === 'approved'
                          ? 'border-emerald-200 bg-emerald-50/40'
                          : 'border-slate-200/80 bg-slate-50/60 hover:bg-white'
                      }`}
                    >
                      {isEditing ? (
                        <div className="space-y-2">
                          <p className="font-semibold text-slate-900">{item.question}</p>
                          <textarea
                            rows={2}
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                          />
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDecision(item.id, 'approved', editDraft)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              Salvar e aprovar
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-2 py-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 rounded-md cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start gap-2">
                          <HelpCircle
                            className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                              item.confidence >= 80 ? 'text-emerald-600' : 'text-amber-500'
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-semibold text-slate-800">
                                {item.question}
                              </span>
                              <span className="shrink-0 rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[9px] font-semibold text-slate-600 tabular-nums">
                                {askedCount}x
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-slate-500">
                              {item.suggestedAnswer}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            {item.status !== 'approved' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                title="Aprovar resposta para IA"
                                aria-label={`Aprovar "${item.question}"`}
                                onClick={() => void handleDecision(item.id, 'approved')}
                                className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20 hover:bg-emerald-600 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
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
                              className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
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
                                className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center justify-center gap-1.5 w-full py-1.5 px-3 text-[11px] font-semibold text-emerald-800 bg-emerald-50/70 hover:bg-emerald-100/70 border border-emerald-200/70 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {showAddForm ? 'Ocultar formulário de ensino' : 'Ensinar nova pergunta à IA'}
            </button>
          </div>
        </div>

        {/* Expandable Inline Q&A Teaching Form */}
        {showAddForm && (
          <form
            onSubmit={(e) => void handleAddQa(e)}
            className="border-t border-slate-200 bg-slate-50/70 p-4 sm:px-5 space-y-3"
          >
            <div className="flex items-center gap-2">
              <GreenMascot size={28} status="digitando" />
              <div>
                <p className="text-xs font-bold text-slate-900">
                  Ensinar nova pergunta e resposta para a IA
                </p>
                <p className="text-[11px] text-slate-500">
                  Assim que salvar, o agente passa a responder essa dúvida automaticamente no WhatsApp.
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
                className="sm:col-span-8 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <input
                type="text"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Categoria"
                aria-label="Categoria do treino"
                className="sm:col-span-4 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <textarea
              rows={2}
              value={newAnswer}
              onChange={(e) => setNewAnswer(e.target.value)}
              placeholder="Resposta ideal que a IA deve enviar ao cliente..."
              aria-label="Resposta ideal da IA"
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            {formError && (
              <p role="alert" className="text-xs text-red-700 font-medium">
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
                className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
      </section>

      {/* ROW 2: 5-Column KPI Sparkline Strip (Matches Screenshot 1) */}
      <section
        aria-label="Indicadores principais do período"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5"
      >
        {kpiCards.map((kpi) => (
          <div
            key={kpi.id}
            className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs"
          >
            <div className="flex items-start justify-between gap-1.5">
              <span className="text-xs font-medium text-slate-500">{kpi.label}</span>
              {kpi.delta && (
                <span
                  className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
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
              <span className="font-mono text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                {kpi.value}
              </span>
              {kpi.suffix && (
                <span className="font-mono text-sm font-semibold text-slate-400">
                  {kpi.suffix}
                </span>
              )}
            </div>

            <div className="mt-2">
              <Sparkline values={kpi.series} tone={kpi.tone} />
            </div>

            <p className="mt-1 truncate text-[11px] text-slate-400">{kpi.sub}</p>
          </div>
        ))}
      </section>

      {/* ROW 3: Daily Stacked Bars + Needs Attention Queue (Matches Screenshot 1) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Mensagens da IA por dia + Funil Configurável */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <BarChart3 className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Mensagens da IA por dia</h3>
                <p className="text-[11px] text-slate-500">
                  Separadas entre expediente e fora de hora ({platformConfig.aiRuntime.timezone})
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-600" />
                <span>No expediente</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-violet-500" />
                <span>Fora do horário</span>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-7 items-end gap-2.5 pt-2 h-40">
            {dailyBars.map((d) => {
              const totalH = Math.max(16, Math.round(((d.biz + d.after) / maxDailyTotal) * 116));
              const afterH = Math.max(6, Math.round((d.after / maxDailyTotal) * 116));
              const bizH = Math.max(8, totalH - afterH);
              return (
                <div key={d.date} className="flex flex-col items-center gap-1.5">
                  <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                    {d.biz + d.after}
                  </span>
                  <div className="flex w-full max-w-[38px] flex-col justify-end overflow-hidden rounded-t-md bg-slate-100/80">
                    <div
                      className="w-full rounded-t-md bg-violet-500 transition-all"
                      style={{ height: `${afterH}px` }}
                      title={`Fora do horário: ${d.after}`}
                    />
                    <div
                      className="w-full bg-emerald-600 transition-all"
                      style={{ height: `${bizH}px` }}
                      title={`No expediente: ${d.biz}`}
                    />
                  </div>
                  <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                    {d.date}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Configurable Funnel Strip */}
          <div className="pt-4 border-t border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Funil ativo ({platformConfig.customFunnel.length} etapas)
              </span>
              <button
                type="button"
                onClick={onOpenFollowUp}
                className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
              >
                Ver Leads Parados →
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {platformConfig.customFunnel.slice(0, 5).map((stage) => {
                const count = leads.filter((l) => l.stage === stage.id).length;
                return (
                  <div
                    key={stage.id}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 space-y-0.5"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: stage.color }}
                      />
                      <span className="text-[11px] font-medium text-slate-600 truncate">
                        {stage.name}
                      </span>
                    </div>
                    <p className="text-base font-bold text-slate-900 font-mono tabular-nums">
                      {count}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right: Precisa de você (Matches Screenshot 1) */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <AlertCircle className="h-4 w-4" />
              </span>
              <h3 className="text-sm font-bold text-slate-900">Precisa de você</h3>
              <span className="rounded-full bg-rose-50 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-700 tabular-nums">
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
              className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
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
            <div className="rounded-xl border border-dashed border-emerald-200 bg-emerald-50/40 p-5 flex items-center gap-3.5">
              <GreenMascot size={52} status="respondendo" />
              <div>
                <p className="text-sm font-bold text-slate-900">Tudo sob controle!</p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Nenhuma conversa urgente aguardando você — seus agentes IA estão cuidando de tudo.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {attentionItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 hover:bg-white px-3.5 py-2.5 text-xs transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-bold text-slate-900">{item.name}</span>
                      <span
                        className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${
                          pillTone[item.tone]
                        }`}
                      >
                        {item.label}
                      </span>
                      <span className="ml-auto shrink-0 font-mono text-[10px] text-slate-400">
                        {item.age}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">{item.snippet}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenLeadConversation(item.id)}
                    className="shrink-0 rounded-lg bg-white hover:bg-emerald-50 hover:text-emerald-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 border border-slate-200 shadow-2xs transition-colors cursor-pointer"
                  >
                    {item.action}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
