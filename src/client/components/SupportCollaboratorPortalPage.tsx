import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  RefreshCw,
  Send,
  Target,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import {
  calculateGoalProgressPct,
  formatCurrencyCentsBRL,
  isGoalAchieved,
  simulateMonthlyBonusCents,
  type SupportGoalPeriod,
  type SupportMission,
  type SupportMissionCadence,
  type SupportMissionCategory,
} from '../../shared/supportProgram';
import {
  fetchSupportProgramApi,
  submitSupportMissionApi,
  type SupportProgramPublicSnapshotResponse,
} from '../api';
import { SupportTicketWorkspacePanel } from './SupportTicketWorkspacePanel';

interface SupportCollaboratorPortalPageProps {
  onNavigateHome: () => void;
  onOpenWorkspace: () => void;
}

type PortalTabKey =
  | 'atendimento'
  | 'visao_geral'
  | 'metas'
  | 'missoes'
  | 'bonificacoes'
  | 'ranking';

const PORTAL_TABS: Array<{ key: PortalTabKey; label: string }> = [
  { key: 'atendimento', label: 'Atendimento' },
  { key: 'visao_geral', label: 'Visão Geral' },
  { key: 'metas', label: 'Metas' },
  { key: 'missoes', label: 'Missões' },
  { key: 'bonificacoes', label: 'Bonificações' },
  { key: 'ranking', label: 'Ranking' },
];

const PERIOD_LABELS: Record<SupportGoalPeriod, string> = {
  semanal: 'Semanal',
  mensal: 'Mensal',
  trimestral: 'Trimestral',
};

const CADENCE_LABELS: Record<SupportMissionCadence, string> = {
  diaria: 'Diária',
  semanal: 'Semanal',
  mensal: 'Mensal',
  especial: 'Especial',
};

const CATEGORY_LABELS: Record<SupportMissionCategory, string> = {
  agilidade: 'Agilidade',
  qualidade: 'Qualidade',
  resolucao: 'Resolução',
  documentacao: 'Documentação',
  retencao: 'Retenção',
};

const BONUS_STATUS_LABEL: Record<string, string> = {
  pendente: 'Pendente',
  aprovado: 'Aprovado',
  pago: 'Pago',
  cancelado: 'Cancelado',
};

const BONUS_STATUS_TEXT_COLOR: Record<string, string> = {
  pendente: 'text-amber-700 dark:text-amber-400',
  aprovado: 'text-emerald-700 dark:text-emerald-400',
  pago: 'text-slate-700 dark:text-slate-300',
  cancelado: 'text-rose-700 dark:text-rose-400',
};

function formatDateBr(iso: string): string {
  const parsed = Date.parse(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  if (!Number.isFinite(parsed)) return iso;
  return new Date(parsed).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatGoalDisplay(value: number, unit: string): string {
  const numStr = Number.isInteger(value)
    ? value.toLocaleString('pt-BR')
    : value.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  return unit === '%' ? `${numStr}%` : `${numStr} ${unit}`;
}

const STORAGE_KEY = 'zapsaas_support_selected_collaborator';

export function SupportCollaboratorPortalPage({
  onNavigateHome,
  onOpenWorkspace,
}: SupportCollaboratorPortalPageProps) {
  const [tab, setTab] = useState<PortalTabKey>('atendimento');
  const [snapshot, setSnapshot] = useState<SupportProgramPublicSnapshotResponse | null>(null);
  const [selectedCollaboratorId, setSelectedCollaboratorId] = useState<string>(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [goalPeriodFilter, setGoalPeriodFilter] = useState<'all' | SupportGoalPeriod>('all');
  const [missionCadenceFilter, setMissionCadenceFilter] = useState<'all' | SupportMissionCadence>(
    'all',
  );
  const [missionSearch, setMissionSearch] = useState('');

  // Mission submission dialog
  const [activeMission, setActiveMission] = useState<SupportMission | null>(null);
  const [proofNote, setProofNote] = useState('');
  const [referenceCode, setReferenceCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Interactive bonus simulator state
  const [simMissionsReais, setSimMissionsReais] = useState(400);
  const [simGoalsReais, setSimGoalsReais] = useState(300);
  const [simCsat, setSimCsat] = useState(4.85);
  const [simSla, setSimSla] = useState(96);

  const loadData = useCallback(async (collaboratorId?: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchSupportProgramApi(collaboratorId || undefined);
      setSnapshot(data);
      if (data.selectedCollaborator) {
        setSelectedCollaboratorId(data.selectedCollaborator.id);
        try {
          window.localStorage.setItem(STORAGE_KEY, data.selectedCollaborator.id);
        } catch {
          // ignore storage failures
        }
      }
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar o programa do suporte agora.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(selectedCollaboratorId);
    // Load once on mount with saved preference; switching collaborators triggers loadData directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectCollaborator = (id: string) => {
    setSelectedCollaboratorId(id);
    try {
      window.localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // ignore storage failures
    }
    void loadData(id);
  };

  const selected = snapshot?.selectedCollaborator ?? null;

  const filteredGoals = useMemo(() => {
    if (!snapshot) return [];
    if (goalPeriodFilter === 'all') return snapshot.goals;
    return snapshot.goals.filter((g) => g.period === goalPeriodFilter);
  }, [snapshot, goalPeriodFilter]);

  const filteredMissions = useMemo(() => {
    if (!snapshot) return [];
    const q = missionSearch.trim().toLowerCase();
    return snapshot.missions.filter((m) => {
      if (missionCadenceFilter !== 'all' && m.cadence !== missionCadenceFilter) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        CATEGORY_LABELS[m.category].toLowerCase().includes(q)
      );
    });
  }, [snapshot, missionCadenceFilter, missionSearch]);

  const missionSubmissionByMissionId = useMemo(() => {
    const map = new Map<string, SupportProgramPublicSnapshotResponse['submissions'][number]>();
    if (!snapshot || !selected) return map;
    for (const sub of snapshot.submissions) {
      if (sub.collaboratorId !== selected.id) continue;
      if (!map.has(sub.missionId)) {
        map.set(sub.missionId, sub);
      }
    }
    return map;
  }, [snapshot, selected]);

  const collaboratorLedger = useMemo(() => {
    if (!snapshot || !selected) return [];
    return snapshot.ledger.filter((entry) => entry.collaboratorId === selected.id);
  }, [snapshot, selected]);

  const simulatorResult = useMemo(() => {
    return simulateMonthlyBonusCents({
      xp: selected?.xp ?? 0,
      missionsCompletedBonusCents: Math.max(0, simMissionsReais) * 100,
      goalsHitBonusCents: Math.max(0, simGoalsReais) * 100,
      csatScore: simCsat,
      slaCompliancePct: simSla,
      tiers: snapshot?.config.tiers,
    });
  }, [selected?.xp, simMissionsReais, simGoalsReais, simCsat, simSla, snapshot?.config.tiers]);

  const openMissionModal = (mission: SupportMission) => {
    setActiveMission(mission);
    setProofNote('');
    setReferenceCode('');
    setSubmitError(null);
  };

  const handleSubmitMission = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeMission || !selected) return;
    if (proofNote.trim().length < 5) {
      setSubmitError('Descreva brevemente como a missão foi concluída (mínimo de 5 caracteres).');
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const result = await submitSupportMissionApi(activeMission.id, {
        collaboratorId: selected.id,
        proofNote: proofNote.trim(),
        referenceCode: referenceCode.trim() || undefined,
      });
      setSnapshot(result.snapshot);
      setActiveMission(null);
      setToast({
        kind: 'ok',
        text: `Entrega enviada para "${activeMission.title}". Assim que a gestão validar, o XP e o bônus serão creditados.`,
      });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Erro ao enviar entrega da missão.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Strict 3-zone top bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 h-16">
          <button
            type="button"
            onClick={onNavigateHome}
            className="text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded"
          >
            ZapSaaSPro Suporte
          </button>

          <nav
            aria-label="Seções do portal de suporte"
            className="hidden md:flex items-center gap-6"
          >
            {PORTAL_TABS.map((item) => {
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  aria-current={active ? 'page' : undefined}
                  className={`py-2 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                    active
                      ? 'border-emerald-600 text-slate-900 dark:text-white dark:border-emerald-500'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={onOpenWorkspace}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Abrir painel
          </button>
        </div>

        {/* Mobile single-line scrollable section nav */}
        <div className="flex md:hidden items-center gap-1 overflow-x-auto border-t border-slate-200 dark:border-slate-800 px-3 py-1.5">
          {PORTAL_TABS.map((item) => {
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`px-3 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 min-h-[40px] transition-colors ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-emerald-600'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {toast && (
          <div
            role="status"
            className={`flex items-start justify-between gap-4 rounded-lg border px-4 py-3 text-sm ${
              toast.kind === 'ok'
                ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                : 'border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200'
            }`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              aria-label="Fechar aviso"
              onClick={() => setToast(null)}
              className="text-current opacity-70 hover:opacity-100 shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Loading skeleton */}
        {loading && !snapshot && (
          <div className="space-y-6" aria-busy="true" aria-label="Carregando dados do programa">
            <div className="h-24 rounded-lg bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-28 rounded-lg bg-slate-200/70 dark:bg-slate-800/70 animate-pulse"
                />
              ))}
            </div>
            <div className="h-64 rounded-lg bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
          </div>
        )}

        {/* Error state */}
        {loadError && !snapshot && (
          <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 p-8 text-center space-y-4">
            <p className="text-sm text-rose-700 dark:text-rose-300">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadData(selectedCollaboratorId)}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
            >
              <RefreshCw className="h-4 w-4" />
              Tentar novamente
            </button>
          </div>
        )}

        {snapshot && (
          <>
            {/* Intro + collaborator toolbar */}
            <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-5 border-b border-slate-200 dark:border-slate-800">
              <div className="space-y-2 max-w-2xl">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {snapshot.config.cycleLabel} · Pagamento previsto todo dia{' '}
                  <span className="font-mono tabular-nums">{snapshot.config.payoutDayOfMonth}</span>
                </p>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {snapshot.config.programTitle}
                </h1>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                  {snapshot.config.subtitle}
                </p>
              </div>

              {snapshot.collaborators.length > 0 && (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3 shrink-0">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="support-collaborator-select"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                    >
                      Visualizar como colaborador
                    </label>
                    <select
                      id="support-collaborator-select"
                      value={selected?.id ?? ''}
                      onChange={(e) => handleSelectCollaborator(e.target.value)}
                      className="min-h-[42px] w-full sm:w-64 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-medium text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                    >
                      {snapshot.collaborators.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.role})
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadData(selected?.id)}
                    aria-label="Atualizar dados do programa"
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[42px] whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                    Atualizar
                  </button>
                </div>
              )}
            </section>

            {/* Full-width 4-metric KPI row */}
            {selected && (
              <section
                aria-label="Indicadores do colaborador selecionado"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
              >
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-1.5">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Bônus acumulado
                  </p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {formatCurrencyCentsBRL(selected.bonusSummary.totalEarnedCents)}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    Pago {formatCurrencyCentsBRL(selected.bonusSummary.paidCents)} · Aprovado{' '}
                    {formatCurrencyCentsBRL(selected.bonusSummary.approvedCents)}
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Faixa {selected.tierProgress.currentTier.label}
                    </p>
                    <span className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {selected.tierProgress.currentTier.multiplier.toFixed(2).replace('.', ',')}×
                    </span>
                  </div>
                  <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {selected.xp.toLocaleString('pt-BR')} XP
                  </p>
                  <div className="space-y-1">
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-transform duration-300 origin-left"
                        style={{
                          transform: `scaleX(${Math.max(0.02, selected.tierProgress.progressPct / 100)})`,
                        }}
                      />
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {selected.tierProgress.nextTier
                        ? `Faltam ${selected.tierProgress.xpNeededForNext?.toLocaleString('pt-BR')} XP para ${selected.tierProgress.nextTier.label}`
                        : 'Faixa máxima atingida neste ciclo'}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-1.5">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    CSAT médio
                  </p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {selected.csatScore.toFixed(2).replace('.', ',')} / 5,0
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {selected.resolvedTickets} tickets resolvidos · 1ª resp.{' '}
                    {selected.avgFirstResponseMin.toFixed(1).replace('.', ',')} min
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-1.5">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    SLA e sequência
                  </p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {selected.slaCompliancePct.toFixed(1).replace('.', ',')}%
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {selected.activeStreakDays} dias em sequência ·{' '}
                    {selected.completedMissionIds.length} missões concluídas
                  </p>
                </div>
              </section>
            )}

            {/* TAB 0: ATENDIMENTO (REAL WORKING DESK) */}
            {tab === 'atendimento' && (
              <SupportTicketWorkspacePanel
                collaboratorId={selected?.id ?? null}
                collaboratorName={selected?.name ?? null}
                onProgramChanged={() => loadData(selected?.id)}
                onNotify={(kind, text) => setToast({ kind, text })}
              />
            )}

            {/* TAB 1: VISÃO GERAL */}
            {tab === 'visao_geral' && (
              <div className="space-y-8">
                {/* Active Goals preview + Tier ladder */}
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                  <div className="lg:col-span-7 flex flex-col rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                      <div>
                        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                          Metas do ciclo
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Acompanhe o progresso coletivo da equipe de suporte
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('metas')}
                        className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
                      >
                        Ver todas
                      </button>
                    </div>
                    <div className="divide-y divide-slate-200 dark:divide-slate-800">
                      {snapshot.goals.slice(0, 4).map((goal) => {
                        const pct = calculateGoalProgressPct(goal);
                        const achieved = isGoalAchieved(goal);
                        return (
                          <div key={goal.id} className="px-5 py-4 space-y-2">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                {goal.title}
                              </p>
                              <span
                                className={`text-xs font-medium tabular-nums ${
                                  achieved
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-slate-600 dark:text-slate-400'
                                }`}
                              >
                                {achieved ? 'Meta atingida' : `${pct}% concluído`} · Bônus{' '}
                                {formatCurrencyCentsBRL(goal.bonusCents)}
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-transform duration-300 origin-left ${
                                  achieved
                                    ? 'bg-emerald-600 dark:bg-emerald-500'
                                    : 'bg-slate-700 dark:bg-slate-400'
                                }`}
                                style={{ transform: `scaleX(${Math.max(0.02, pct / 100)})` }}
                              />
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {PERIOD_LABELS[goal.period]} · Atual:{' '}
                              {formatGoalDisplay(goal.currentValue, goal.unit)} · Alvo:{' '}
                              {formatGoalDisplay(goal.targetValue, goal.unit)} · Prazo{' '}
                              {formatDateBr(goal.deadlineIso)}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="lg:col-span-5 flex flex-col rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                      <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                        Tabela de faixas e multiplicadores
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Suba de faixa com XP validado em metas e missões
                      </p>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                            <th className="px-5 py-2.5">Faixa</th>
                            <th className="px-3 py-2.5 text-right">XP mín.</th>
                            <th className="px-3 py-2.5 text-right">Mult.</th>
                            <th className="px-5 py-2.5 text-right">Fixo/mês</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                          {snapshot.config.tiers.map((tier) => {
                            const isCurrent = selected?.tierProgress.currentTier.id === tier.id;
                            return (
                              <tr
                                key={tier.id}
                                className={
                                  isCurrent ? 'bg-emerald-50/70 dark:bg-emerald-950/25' : ''
                                }
                              >
                                <td className="px-5 py-3 font-medium text-slate-900 dark:text-slate-100">
                                  {tier.label}
                                  {isCurrent && (
                                    <span className="ml-2 text-xs font-normal text-emerald-700 dark:text-emerald-400">
                                      Atual
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                  {tier.minXp.toLocaleString('pt-BR')}
                                </td>
                                <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                                  {tier.multiplier.toFixed(2).replace('.', ',')}×
                                </td>
                                <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                                  {formatCurrencyCentsBRL(tier.monthlyExtraCents)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <div className="mt-auto px-5 py-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {snapshot.config.rulesSummary}
                    </div>
                  </div>
                </section>

                {/* Highlight missions row */}
                <section className="space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                        Missões em destaque
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Registre a conclusão com evidência para receber XP e bônus após validação
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('missoes')}
                      className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
                    >
                      Explorar todas ({snapshot.missions.length})
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {snapshot.missions.slice(0, 3).map((mission) => {
                      const sub = missionSubmissionByMissionId.get(mission.id);
                      const completed = selected?.completedMissionIds.includes(mission.id);
                      return (
                        <article
                          key={mission.id}
                          className="flex flex-col justify-between rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
                        >
                          <div className="space-y-2">
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {CADENCE_LABELS[mission.cadence]} · {CATEGORY_LABELS[mission.category]}
                            </p>
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                              {mission.title}
                            </h3>
                            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                              {mission.description}
                            </p>
                          </div>
                          <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                            <div className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              +{mission.xpReward} XP · {formatCurrencyCentsBRL(mission.bonusCents)}
                            </div>
                            {sub?.status === 'pending' ? (
                              <span className="text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
                                Em análise
                              </span>
                            ) : completed ? (
                              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                                Concluída
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openMissionModal(mission)}
                                className="rounded-md bg-slate-900 dark:bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-emerald-500 whitespace-nowrap shrink-0"
                              >
                                Enviar entrega
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}

            {/* TAB 2: METAS */}
            {tab === 'metas' && (
              <section className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                      Metas de desempenho e bônus
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {snapshot.teamTotals.activeCollaborators} colaboradores ativos ·{' '}
                      {snapshot.teamTotals.totalTickets.toLocaleString('pt-BR')} tickets no ciclo ·
                      CSAT médio {snapshot.teamTotals.avgCsat.toFixed(2).replace('.', ',')}
                    </p>
                  </div>

                  <div
                    role="tablist"
                    aria-label="Filtrar metas por período"
                    className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 self-start"
                  >
                    {(
                      [
                        ['all', 'Todas'],
                        ['semanal', 'Semanal'],
                        ['mensal', 'Mensal'],
                        ['trimestral', 'Trimestral'],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        role="tab"
                        aria-selected={goalPeriodFilter === value}
                        onClick={() => setGoalPeriodFilter(value)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          goalPeriodFilter === value
                            ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredGoals.length === 0 ? (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
                    <Target className="h-6 w-6 mx-auto text-slate-400" aria-hidden="true" />
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      Nenhuma meta encontrada para este período.
                    </p>
                    <button
                      type="button"
                      onClick={() => setGoalPeriodFilter('all')}
                      className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      Mostrar todas as metas
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredGoals.map((goal) => {
                      const pct = calculateGoalProgressPct(goal);
                      const achieved = isGoalAchieved(goal);
                      return (
                        <article
                          key={goal.id}
                          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
                        >
                          <div className="space-y-1">
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {PERIOD_LABELS[goal.period]} · Prazo {formatDateBr(goal.deadlineIso)}
                              {achieved ? ' · Atingida' : ''}
                            </p>
                            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                              {goal.title}
                            </h3>
                            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                              {goal.description}
                            </p>
                          </div>

                          <div className="space-y-2">
                            <div className="flex items-baseline justify-between gap-2 text-xs tabular-nums">
                              <span className="font-mono text-slate-900 dark:text-slate-100">
                                {formatGoalDisplay(goal.currentValue, goal.unit)} /{' '}
                                {formatGoalDisplay(goal.targetValue, goal.unit)}
                              </span>
                              <span
                                className={`font-semibold ${
                                  achieved
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-slate-600 dark:text-slate-400'
                                }`}
                              >
                                {pct}%
                              </span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-transform duration-300 origin-left ${
                                  achieved
                                    ? 'bg-emerald-600 dark:bg-emerald-500'
                                    : 'bg-slate-700 dark:bg-slate-400'
                                }`}
                                style={{ transform: `scaleX(${Math.max(0.02, pct / 100)})` }}
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800 text-xs font-mono tabular-nums">
                            <span className="text-slate-600 dark:text-slate-400">
                              Recompensa: +{goal.xpReward} XP
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {formatCurrencyCentsBRL(goal.bonusCents)}
                            </span>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* TAB 3: MISSÕES */}
            {tab === 'missoes' && (
              <section className="space-y-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div
                    role="tablist"
                    aria-label="Filtrar missões por frequência"
                    className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 overflow-x-auto self-start"
                  >
                    {(
                      [
                        ['all', 'Todas'],
                        ['diaria', 'Diárias'],
                        ['semanal', 'Semanais'],
                        ['mensal', 'Mensais'],
                        ['especial', 'Especiais'],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        role="tab"
                        aria-selected={missionCadenceFilter === value}
                        onClick={() => setMissionCadenceFilter(value)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          missionCadenceFilter === value
                            ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <input
                    type="search"
                    value={missionSearch}
                    onChange={(e) => setMissionSearch(e.target.value)}
                    placeholder="Buscar missão ou categoria..."
                    aria-label="Buscar missão ou categoria"
                    className="min-h-[40px] w-full md:w-64 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                  />
                </div>

                {filteredMissions.length === 0 ? (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
                    <Award className="h-6 w-6 mx-auto text-slate-400" aria-hidden="true" />
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      Nenhuma missão encontrada com esse filtro.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setMissionCadenceFilter('all');
                        setMissionSearch('');
                      }}
                      className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      Limpar filtros
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredMissions.map((mission) => {
                      const sub = missionSubmissionByMissionId.get(mission.id);
                      const completed = selected?.completedMissionIds.includes(mission.id);
                      const effectiveBonusCents = Math.round(
                        mission.bonusCents * (selected?.tierProgress.currentTier.multiplier ?? 1),
                      );
                      return (
                        <article
                          key={mission.id}
                          className="flex flex-col justify-between rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
                        >
                          <div className="space-y-2">
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {CADENCE_LABELS[mission.cadence]} · {CATEGORY_LABELS[mission.category]}{' '}
                              · Alvo: {mission.targetCount}
                            </p>
                            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                              {mission.title}
                            </h3>
                            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                              {mission.description}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Evidência: {mission.verificationHint}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                            <div className="space-y-0.5 text-xs font-mono tabular-nums">
                              <p className="font-semibold text-slate-900 dark:text-white">
                                {formatCurrencyCentsBRL(effectiveBonusCents)} na sua faixa
                              </p>
                              <p className="text-slate-500 dark:text-slate-400">
                                Base {formatCurrencyCentsBRL(mission.bonusCents)} · +
                                {mission.xpReward} XP
                              </p>
                            </div>

                            {sub?.status === 'pending' ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                                Aguardando aprovação
                              </span>
                            ) : completed ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Missão concluída
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openMissionModal(mission)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
                              >
                                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                                Registrar conclusão
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}

                {/* Recent submissions by this collaborator */}
                {selected && (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Histórico de entregas ({selected.name})
                      </h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                            <th className="px-5 py-2.5">Missão</th>
                            <th className="px-3 py-2.5">Referência</th>
                            <th className="px-3 py-2.5">Data</th>
                            <th className="px-3 py-2.5">Status</th>
                            <th className="px-5 py-2.5 text-right">Bônus est.</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                          {snapshot.submissions
                            .filter((sub) => sub.collaboratorId === selected.id)
                            .map((sub) => (
                              <tr key={sub.id}>
                                <td className="px-5 py-3 font-medium text-slate-900 dark:text-slate-100">
                                  {sub.missionTitle}
                                </td>
                                <td className="px-3 py-3 text-xs text-slate-600 dark:text-slate-400 font-mono">
                                  {sub.referenceCode || '—'}
                                </td>
                                <td className="px-3 py-3 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                                  {formatDateBr(sub.submittedAt)}
                                </td>
                                <td className="px-3 py-3 text-xs font-medium">
                                  {sub.status === 'pending' && (
                                    <span className="text-amber-700 dark:text-amber-400">
                                      Pendente
                                    </span>
                                  )}
                                  {sub.status === 'approved' && (
                                    <span className="text-emerald-700 dark:text-emerald-400">
                                      Aprovada
                                    </span>
                                  )}
                                  {sub.status === 'rejected' && (
                                    <span className="text-rose-700 dark:text-rose-400">
                                      Recusada
                                    </span>
                                  )}
                                </td>
                                <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                                  {formatCurrencyCentsBRL(sub.bonusCentsAwarded)}
                                </td>
                              </tr>
                            ))}
                          {snapshot.submissions.every((s) => s.collaboratorId !== selected.id) && (
                            <tr>
                              <td
                                colSpan={5}
                                className="px-5 py-6 text-center text-xs text-slate-500 dark:text-slate-400"
                              >
                                Nenhuma entrega registrada ainda por este colaborador.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* TAB 4: BONIFICAÇÕES */}
            {tab === 'bonificacoes' && (
              <div className="space-y-8">
                {/* Interactive bonus simulator */}
                <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    <div className="lg:col-span-7 space-y-5">
                      <div>
                        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                          Simulador de bonificação mensal
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Projete seus ganhos usando o multiplicador da sua faixa atual (
                          {simulatorResult.tier.label}{' '}
                          {simulatorResult.tier.multiplier.toFixed(2).replace('.', ',')}×).
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <label className="block space-y-1.5">
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                            Valor base de missões (R$)
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={10000}
                            step={25}
                            value={simMissionsReais}
                            onChange={(e) => setSimMissionsReais(Number(e.target.value) || 0)}
                            className="w-full min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums"
                          />
                        </label>

                        <label className="block space-y-1.5">
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                            Bônus de metas atingidas (R$)
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={10000}
                            step={50}
                            value={simGoalsReais}
                            onChange={(e) => setSimGoalsReais(Number(e.target.value) || 0)}
                            className="w-full min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums"
                          />
                        </label>

                        <label className="block space-y-1.5">
                          <span className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                            <span>CSAT estimado</span>
                            <span className="font-mono tabular-nums">
                              {simCsat.toFixed(2).replace('.', ',')}
                            </span>
                          </span>
                          <input
                            type="range"
                            min={3.5}
                            max={5}
                            step={0.05}
                            value={simCsat}
                            onChange={(e) => setSimCsat(Number(e.target.value))}
                            className="w-full accent-emerald-600"
                          />
                        </label>

                        <label className="block space-y-1.5">
                          <span className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                            <span>SLA cumprido (%)</span>
                            <span className="font-mono tabular-nums">{simSla}%</span>
                          </span>
                          <input
                            type="range"
                            min={80}
                            max={100}
                            step={1}
                            value={simSla}
                            onChange={(e) => setSimSla(Number(e.target.value))}
                            className="w-full accent-emerald-600"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="lg:col-span-5 pt-4 lg:pt-0 lg:pl-6 lg:border-l border-t lg:border-t-0 border-slate-200 dark:border-slate-800 space-y-3">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Estimativa total no ciclo
                      </p>
                      <p
                        data-testid="bonus-simulator-total"
                        className="text-3xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400"
                      >
                        {formatCurrencyCentsBRL(simulatorResult.totalEstimatedCents)}
                      </p>
                      <dl className="space-y-2 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-600 dark:text-slate-400">
                            Missões × {simulatorResult.tier.multiplier.toFixed(2).replace('.', ',')}
                          </dt>
                          <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {formatCurrencyCentsBRL(simulatorResult.multipliedMissionsCents)}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-600 dark:text-slate-400">Metas atingidas</dt>
                          <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {formatCurrencyCentsBRL(simulatorResult.goalsBonusCents)}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-600 dark:text-slate-400">
                            Fixo faixa {simulatorResult.tier.label}
                          </dt>
                          <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {formatCurrencyCentsBRL(simulatorResult.tierFixedCents)}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-600 dark:text-slate-400">
                            Adicional qualidade (CSAT ≥ 4,8 e SLA ≥ 95%)
                          </dt>
                          <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {formatCurrencyCentsBRL(simulatorResult.qualityBoosterCents)}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </div>
                </section>

                {/* Bonus ledger table */}
                <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                  <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                        Extrato de bonificações
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Lançamentos de {selected?.name ?? 'colaborador'}
                      </p>
                    </div>
                    <TrendingUp className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                          <th className="px-5 py-2.5">Descrição</th>
                          <th className="px-3 py-2.5">Data</th>
                          <th className="px-3 py-2.5">Status</th>
                          <th className="px-3 py-2.5 text-right">Mult.</th>
                          <th className="px-5 py-2.5 text-right">Valor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {collaboratorLedger.map((entry) => (
                          <tr key={entry.id}>
                            <td className="px-5 py-3 text-slate-900 dark:text-slate-100">
                              {entry.description}
                            </td>
                            <td className="px-3 py-3 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                              {formatDateBr(entry.createdAt)}
                            </td>
                            <td
                              className={`px-3 py-3 text-xs font-medium ${
                                BONUS_STATUS_TEXT_COLOR[entry.status] ?? ''
                              }`}
                            >
                              {BONUS_STATUS_LABEL[entry.status] ?? entry.status}
                            </td>
                            <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                              {entry.multiplierApplied.toFixed(2).replace('.', ',')}×
                            </td>
                            <td className="px-5 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                              {formatCurrencyCentsBRL(entry.amountCents)}
                            </td>
                          </tr>
                        ))}
                        {collaboratorLedger.length === 0 && (
                          <tr>
                            <td
                              colSpan={5}
                              className="px-5 py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                            >
                              Ainda não há lançamentos registrados para este colaborador.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            )}

            {/* TAB 5: RANKING */}
            {tab === 'ranking' && (
              <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                      Ranking da equipe de suporte
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Ordenado por XP validado, seguido por CSAT e volume de chamados
                    </p>
                  </div>
                  <Trophy className="h-4 w-4 text-slate-400" aria-hidden="true" />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <th className="px-5 py-2.5">Pos.</th>
                        <th className="px-3 py-2.5">Colaborador</th>
                        <th className="px-3 py-2.5">Faixa</th>
                        <th className="px-3 py-2.5 text-right">Tickets</th>
                        <th className="px-3 py-2.5 text-right">1ª Resp.</th>
                        <th className="px-3 py-2.5 text-right">CSAT</th>
                        <th className="px-3 py-2.5 text-right">SLA</th>
                        <th className="px-3 py-2.5 text-right">XP</th>
                        <th className="px-5 py-2.5 text-right">Bônus</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {snapshot.leaderboard.map((row) => {
                        const isMe = row.collaborator.id === selected?.id;
                        return (
                          <tr
                            key={row.collaborator.id}
                            className={isMe ? 'bg-emerald-50/70 dark:bg-emerald-950/25' : ''}
                          >
                            <td className="px-5 py-3 font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">
                              {row.rank}º
                            </td>
                            <td className="px-3 py-3">
                              <p className="font-medium text-slate-900 dark:text-slate-100">
                                {row.collaborator.name}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {row.collaborator.role} · {row.collaborator.shift}
                              </p>
                            </td>
                            <td className="px-3 py-3 text-xs font-medium text-slate-700 dark:text-slate-300">
                              {row.tier.label}
                            </td>
                            <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              {row.collaborator.resolvedTickets}
                            </td>
                            <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              {row.collaborator.avgFirstResponseMin.toFixed(1).replace('.', ',')}m
                            </td>
                            <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                              {row.collaborator.csatScore.toFixed(2).replace('.', ',')}
                            </td>
                            <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              {row.collaborator.slaCompliancePct.toFixed(1).replace('.', ',')}%
                            </td>
                            <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                              {row.collaborator.xp.toLocaleString('pt-BR')}
                            </td>
                            <td className="px-5 py-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                              {formatCurrencyCentsBRL(row.earnedBonusCents)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}
      </main>

      <footer className="mx-auto max-w-6xl px-4 sm:px-6 py-8 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
        <span>ZapSaaSPro · Programa Interno de Bonificações e Metas do Suporte</span>
        <button
          type="button"
          onClick={onNavigateHome}
          className="hover:text-slate-900 dark:hover:text-slate-100 hover:underline"
        >
          Voltar à página inicial
        </button>
      </footer>

      {/* Mission submission modal */}
      {activeMission && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="submit-mission-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {CADENCE_LABELS[activeMission.cadence]} · +{activeMission.xpReward} XP ·{' '}
                  {formatCurrencyCentsBRL(activeMission.bonusCents)} base
                </p>
                <h2
                  id="submit-mission-title"
                  className="text-lg font-semibold text-slate-900 dark:text-white"
                >
                  {activeMission.title}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Fechar modal"
                onClick={() => setActiveMission(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitMission} className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Enviando como <strong>{selected?.name}</strong>. {activeMission.verificationHint}
              </p>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Código ou protocolo de referência (opcional)
                </span>
                <input
                  type="text"
                  value={referenceCode}
                  onChange={(e) => setReferenceCode(e.target.value)}
                  placeholder="Ex.: #8412–#8421"
                  maxLength={80}
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Evidência da conclusão
                </span>
                <textarea
                  rows={4}
                  required
                  value={proofNote}
                  onChange={(e) => setProofNote(e.target.value)}
                  placeholder="Descreva os chamados atendidos, horários ou links que comprovam a missão..."
                  maxLength={500}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                />
              </label>

              {submitError && (
                <p className="text-xs text-rose-700 dark:text-rose-400">{submitError}</p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveMission(null)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:hover:bg-emerald-500 disabled:opacity-60 min-h-[40px]"
                >
                  {submitting ? 'Enviando...' : 'Enviar para aprovação'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
