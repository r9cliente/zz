import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  ExternalLink,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  SUPPORT_GOAL_METRICS,
  SUPPORT_GOAL_PERIODS,
  SUPPORT_MISSION_CADENCES,
  SUPPORT_MISSION_CATEGORIES,
  SUPPORT_ROLES,
  calculateGoalProgressPct,
  formatCurrencyCentsBRL,
  type SupportBonusStatus,
  type SupportGoalMetric,
  type SupportGoalPeriod,
  type SupportMissionCadence,
  type SupportMissionCategory,
  type SupportRole,
} from '../../shared/supportProgram';
import {
  createAdminSupportBonusApi,
  createAdminSupportCollaboratorApi,
  createAdminSupportGoalApi,
  createAdminSupportMissionApi,
  deleteAdminSupportCollaboratorApi,
  deleteAdminSupportGoalApi,
  deleteAdminSupportMissionApi,
  fetchAdminSupportProgramApi,
  reviewAdminSupportSubmissionApi,
  updateAdminSupportBonusStatusApi,
  updateAdminSupportConfigApi,
  updateAdminSupportGoalApi,
  type AdminSupportProgramSnapshotResponse,
} from '../api';

interface AdminSupportProgramPanelProps {
  onOpenSupportPortal?: () => void;
}

type AdminSubTab = 'fila' | 'colaboradores' | 'metas' | 'missoes' | 'bonificacoes' | 'regras';

export function AdminSupportProgramPanel({
  onOpenSupportPortal,
}: AdminSupportProgramPanelProps) {
  const [subTab, setSubTab] = useState<AdminSubTab>('fila');
  const [snapshot, setSnapshot] = useState<AdminSupportProgramSnapshotResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Forms state
  const [newColName, setNewColName] = useState('');
  const [newColEmail, setNewColEmail] = useState('');
  const [newColRole, setNewColRole] = useState<SupportRole>('N1');
  const [newColShift, setNewColShift] = useState('Comercial (09h–18h)');

  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalMetric, setNewGoalMetric] = useState<SupportGoalMetric>('tickets');
  const [newGoalPeriod, setNewGoalPeriod] = useState<SupportGoalPeriod>('mensal');
  const [newGoalTarget, setNewGoalTarget] = useState('100');
  const [newGoalUnit, setNewGoalUnit] = useState('tickets');
  const [newGoalBonusReais, setNewGoalBonusReais] = useState('250');

  const [newMissionTitle, setNewMissionTitle] = useState('');
  const [newMissionDesc, setNewMissionDesc] = useState('');
  const [newMissionCadence, setNewMissionCadence] = useState<SupportMissionCadence>('semanal');
  const [newMissionCategory, setNewMissionCategory] = useState<SupportMissionCategory>('qualidade');
  const [newMissionXp, setNewMissionXp] = useState('150');
  const [newMissionBonusReais, setNewMissionBonusReais] = useState('100');

  const [newBonusColId, setNewBonusColId] = useState('');
  const [newBonusReais, setNewBonusReais] = useState('100');
  const [newBonusDesc, setNewBonusDesc] = useState('');

  const [cfgTitle, setCfgTitle] = useState('');
  const [cfgCycle, setCfgCycle] = useState('');
  const [cfgPayDay, setCfgPayDay] = useState('5');
  const [cfgRules, setCfgRules] = useState('');

  const syncConfigDraft = (data: AdminSupportProgramSnapshotResponse) => {
    setCfgTitle(data.config.programTitle);
    setCfgCycle(data.config.cycleLabel);
    setCfgPayDay(String(data.config.payoutDayOfMonth));
    setCfgRules(data.config.rulesSummary);
    setNewBonusColId((prev) => prev || data.collaborators[0]?.id || '');
  };

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAdminSupportProgramApi();
      setSnapshot(data);
      syncConfigDraft(data);
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao carregar programa do suporte.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  const handleReview = async (id: string, decision: 'approved' | 'rejected') => {
    setFeedback(null);
    try {
      const data = await reviewAdminSupportSubmissionApi(id, { decision });
      setSnapshot(data);
      setFeedback({
        kind: 'ok',
        text:
          decision === 'approved'
            ? 'Entrega aprovada. XP e bônus creditados no extrato.'
            : 'Entrega marcada como recusada.',
      });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Erro ao avaliar.' });
    }
  };

  const handleCreateCollaborator = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const data = await createAdminSupportCollaboratorApi({
        name: newColName,
        email: newColEmail,
        role: newColRole,
        shift: newColShift,
      });
      setSnapshot(data);
      setNewColName('');
      setNewColEmail('');
      setFeedback({ kind: 'ok', text: 'Colaborador adicionado ao programa.' });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Erro ao cadastrar.' });
    }
  };

  const handleCreateGoal = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const data = await createAdminSupportGoalApi({
        title: newGoalTitle,
        metric: newGoalMetric,
        period: newGoalPeriod,
        targetValue: Number(newGoalTarget) || 100,
        currentValue: 0,
        unit: newGoalUnit,
        bonusCents: Math.round((Number(newGoalBonusReais) || 0) * 100),
        xpReward: 250,
      });
      setSnapshot(data);
      setNewGoalTitle('');
      setFeedback({ kind: 'ok', text: 'Meta criada e publicada na página do suporte.' });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Erro ao criar meta.' });
    }
  };

  const handleBumpGoal = async (goalId: string, nextValue: number) => {
    try {
      const data = await updateAdminSupportGoalApi(goalId, { currentValue: nextValue });
      setSnapshot(data);
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Erro ao atualizar.' });
    }
  };

  const handleCreateMission = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const data = await createAdminSupportMissionApi({
        title: newMissionTitle,
        description: newMissionDesc,
        cadence: newMissionCadence,
        category: newMissionCategory,
        xpReward: Number(newMissionXp) || 100,
        bonusCents: Math.round((Number(newMissionBonusReais) || 0) * 100),
        targetCount: 1,
      });
      setSnapshot(data);
      setNewMissionTitle('');
      setNewMissionDesc('');
      setFeedback({ kind: 'ok', text: 'Missão criada e liberada aos colaboradores.' });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao criar missão.',
      });
    }
  };

  const handleCreateBonus = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const data = await createAdminSupportBonusApi({
        collaboratorId: newBonusColId,
        amountCents: Math.round((Number(newBonusReais) || 0) * 100),
        type: 'adjustment',
        status: 'aprovado',
        description: newBonusDesc,
      });
      setSnapshot(data);
      setNewBonusDesc('');
      setFeedback({ kind: 'ok', text: 'Lançamento de bonificação registrado.' });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao lançar bônus.',
      });
    }
  };

  const handleBonusStatus = async (id: string, status: SupportBonusStatus) => {
    try {
      const data = await updateAdminSupportBonusStatusApi(id, status);
      setSnapshot(data);
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao alterar status.',
      });
    }
  };

  const handleSaveConfig = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const data = await updateAdminSupportConfigApi({
        programTitle: cfgTitle,
        cycleLabel: cfgCycle,
        payoutDayOfMonth: Number(cfgPayDay) || 5,
        rulesSummary: cfgRules,
      });
      setSnapshot(data);
      setFeedback({ kind: 'ok', text: 'Configurações do programa atualizadas.' });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Erro ao salvar.' });
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Programa de Bonificações do Suporte
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Aprove missões, edite metas e acompanhe o extrato pago à equipe na página dedicada{' '}
            <code className="font-mono">/suporte</code>.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenSupportPortal && (
            <button
              type="button"
              onClick={onOpenSupportPortal}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-emerald-500 whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Abrir /suporte
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadSnapshot()}
            aria-label="Atualizar programa de suporte"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs ${
            feedback.kind === 'ok'
              ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
              : 'border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Fechar aviso">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 overflow-x-auto self-start">
        {(
          [
            ['fila', `Aprovações (${snapshot?.pendingSubmissionsCount ?? 0})`],
            ['colaboradores', 'Colaboradores'],
            ['metas', 'Metas'],
            ['missoes', 'Missões'],
            ['bonificacoes', 'Bonificações'],
            ['regras', 'Regras'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubTab(key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
              subTab === key
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {snapshot && subTab === 'fila' && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="px-4 py-2.5">Colaborador</th>
                <th className="px-3 py-2.5">Missão & Evidência</th>
                <th className="px-3 py-2.5 text-right">Bônus est.</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {snapshot.submissions.map((sub) => (
                <tr key={sub.id}>
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                    {sub.collaboratorName}
                  </td>
                  <td className="px-3 py-3 max-w-md">
                    <p className="font-medium text-slate-900 dark:text-slate-100 text-xs">
                      {sub.missionTitle} {sub.referenceCode ? `· ${sub.referenceCode}` : ''}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {sub.proofNote}
                    </p>
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-xs">
                    {formatCurrencyCentsBRL(sub.bonusCentsAwarded)}
                    <div className="text-slate-500">+{sub.xpAwarded} XP</div>
                  </td>
                  <td className="px-3 py-3 text-xs font-medium">
                    {sub.status === 'pending' && (
                      <span className="text-amber-700 dark:text-amber-400">Pendente</span>
                    )}
                    {sub.status === 'approved' && (
                      <span className="text-emerald-700 dark:text-emerald-400">Aprovada</span>
                    )}
                    {sub.status === 'rejected' && (
                      <span className="text-rose-700 dark:text-rose-400">Recusada</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {sub.status === 'pending' ? (
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleReview(sub.id, 'approved')}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Aprovar
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReview(sub.id, 'rejected')}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          Recusar
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">Avaliada</span>
                    )}
                  </td>
                </tr>
              ))}
              {snapshot.submissions.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                    Nenhuma entrega de missão registrada ainda.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {snapshot && subTab === 'colaboradores' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateCollaborator}
            className="grid grid-cols-1 md:grid-cols-5 gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
          >
            <input
              required
              placeholder="Nome completo"
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <input
              required
              type="email"
              placeholder="E-mail corporativo"
              value={newColEmail}
              onChange={(e) => setNewColEmail(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <select
              value={newColRole}
              onChange={(e) => setNewColRole(e.target.value as SupportRole)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            >
              {SUPPORT_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <input
              placeholder="Turno"
              value={newColShift}
              onChange={(e) => setNewColShift(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-emerald-600 px-3 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Adicionar
            </button>
          </form>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500">
                  <th className="px-4 py-2.5">Colaborador</th>
                  <th className="px-3 py-2.5">Função</th>
                  <th className="px-3 py-2.5 text-right">XP</th>
                  <th className="px-3 py-2.5 text-right">CSAT</th>
                  <th className="px-3 py-2.5 text-right">SLA</th>
                  <th className="px-3 py-2.5 text-right">Bônus total</th>
                  <th className="px-4 py-2.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {snapshot.collaborators.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{c.name}</p>
                      <p className="text-xs text-slate-500">{c.email}</p>
                    </td>
                    <td className="px-3 py-3 text-xs">
                      {c.role} · {c.tierProgress.currentTier.label}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-xs">
                      {c.xp.toLocaleString('pt-BR')}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-xs">
                      {c.csatScore.toFixed(2).replace('.', ',')}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-xs">
                      {c.slaCompliancePct.toFixed(1).replace('.', ',')}%
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-xs font-semibold">
                      {formatCurrencyCentsBRL(c.bonusSummary.totalEarnedCents)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        aria-label={`Remover ${c.name}`}
                        onClick={async () => {
                          const data = await deleteAdminSupportCollaboratorApi(c.id);
                          setSnapshot(data);
                        }}
                        className="text-slate-400 hover:text-rose-600 p-1"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {snapshot && subTab === 'metas' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateGoal}
            className="grid grid-cols-1 md:grid-cols-6 gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
          >
            <input
              required
              placeholder="Título da meta"
              value={newGoalTitle}
              onChange={(e) => setNewGoalTitle(e.target.value)}
              className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <select
              value={newGoalMetric}
              onChange={(e) => setNewGoalMetric(e.target.value as SupportGoalMetric)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            >
              {SUPPORT_GOAL_METRICS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <select
              value={newGoalPeriod}
              onChange={(e) => setNewGoalPeriod(e.target.value as SupportGoalPeriod)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            >
              {SUPPORT_GOAL_PERIODS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <div className="flex gap-1.5">
              <input
                type="number"
                placeholder="Alvo"
                value={newGoalTarget}
                onChange={(e) => setNewGoalTarget(e.target.value)}
                className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
              />
              <input
                placeholder="Un."
                value={newGoalUnit}
                onChange={(e) => setNewGoalUnit(e.target.value)}
                className="w-16 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs"
              />
              <input
                type="number"
                placeholder="R$"
                value={newGoalBonusReais}
                onChange={(e) => setNewGoalBonusReais(e.target.value)}
                className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-emerald-600 px-3 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Criar meta
            </button>
          </form>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500">
                  <th className="px-4 py-2.5">Meta</th>
                  <th className="px-3 py-2.5">Período</th>
                  <th className="px-3 py-2.5 text-right">Progresso</th>
                  <th className="px-3 py-2.5 text-right">Bônus</th>
                  <th className="px-4 py-2.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {snapshot.goals.map((g) => (
                  <tr key={g.id}>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                      {g.title}
                    </td>
                    <td className="px-3 py-3 text-xs capitalize">{g.period}</td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-xs">
                      {g.currentValue} / {g.targetValue} {g.unit} ({calculateGoalProgressPct(g)}%)
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-xs">
                      {formatCurrencyCentsBRL(g.bonusCents)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void handleBumpGoal(g.id, Math.round((g.currentValue + 10) * 10) / 10)}
                        className="mr-2 rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-xs font-mono hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        +10
                      </button>
                      <button
                        type="button"
                        aria-label={`Remover meta ${g.title}`}
                        onClick={async () => {
                          const data = await deleteAdminSupportGoalApi(g.id);
                          setSnapshot(data);
                        }}
                        className="text-slate-400 hover:text-rose-600 p-1 align-middle"
                      >
                        <Trash2 className="h-4 w-4 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {snapshot && subTab === 'missoes' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateMission}
            className="grid grid-cols-1 md:grid-cols-6 gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
          >
            <input
              required
              placeholder="Título da missão"
              value={newMissionTitle}
              onChange={(e) => setNewMissionTitle(e.target.value)}
              className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <select
              value={newMissionCadence}
              onChange={(e) => setNewMissionCadence(e.target.value as SupportMissionCadence)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            >
              {SUPPORT_MISSION_CADENCES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={newMissionCategory}
              onChange={(e) => setNewMissionCategory(e.target.value as SupportMissionCategory)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            >
              {SUPPORT_MISSION_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <div className="flex gap-1.5">
              <input
                type="number"
                placeholder="XP"
                value={newMissionXp}
                onChange={(e) => setNewMissionXp(e.target.value)}
                className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
              />
              <input
                type="number"
                placeholder="R$"
                value={newMissionBonusReais}
                onChange={(e) => setNewMissionBonusReais(e.target.value)}
                className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-emerald-600 px-3 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Criar missão
            </button>
            <input
              placeholder="Descrição curta da missão..."
              value={newMissionDesc}
              onChange={(e) => setNewMissionDesc(e.target.value)}
              className="md:col-span-6 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
          </form>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500">
                  <th className="px-4 py-2.5">Missão</th>
                  <th className="px-3 py-2.5">Frequência</th>
                  <th className="px-3 py-2.5 text-right">XP</th>
                  <th className="px-3 py-2.5 text-right">Bônus base</th>
                  <th className="px-4 py-2.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {snapshot.missions.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{m.title}</p>
                      <p className="text-xs text-slate-500">{m.description}</p>
                    </td>
                    <td className="px-3 py-3 text-xs capitalize">
                      {m.cadence} · {m.category}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-xs">
                      +{m.xpReward}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-xs">
                      {formatCurrencyCentsBRL(m.bonusCents)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        aria-label={`Remover missão ${m.title}`}
                        onClick={async () => {
                          const data = await deleteAdminSupportMissionApi(m.id);
                          setSnapshot(data);
                        }}
                        className="text-slate-400 hover:text-rose-600 p-1"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {snapshot && subTab === 'bonificacoes' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateBonus}
            className="grid grid-cols-1 md:grid-cols-5 gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
          >
            <select
              value={newBonusColId}
              onChange={(e) => setNewBonusColId(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            >
              {snapshot.collaborators.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              placeholder="Valor (R$)"
              value={newBonusReais}
              onChange={(e) => setNewBonusReais(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
            />
            <input
              required
              placeholder="Motivo / referência"
              value={newBonusDesc}
              onChange={(e) => setNewBonusDesc(e.target.value)}
              className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-emerald-600 px-3 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Lançar bônus
            </button>
          </form>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500">
                  <th className="px-4 py-2.5">Colaborador</th>
                  <th className="px-3 py-2.5">Descrição</th>
                  <th className="px-3 py-2.5 text-right">Valor</th>
                  <th className="px-4 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {snapshot.ledger.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                      {l.collaboratorName}
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-600 dark:text-slate-400">
                      {l.description}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-xs font-semibold">
                      {formatCurrencyCentsBRL(l.amountCents)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <select
                        aria-label={`Alterar status de ${l.description}`}
                        value={l.status}
                        onChange={(e) =>
                          void handleBonusStatus(l.id, e.target.value as SupportBonusStatus)
                        }
                        className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                      >
                        <option value="pendente">Pendente</option>
                        <option value="aprovado">Aprovado</option>
                        <option value="pago">Pago</option>
                        <option value="cancelado">Cancelado</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {snapshot && subTab === 'regras' && (
        <form
          onSubmit={handleSaveConfig}
          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 max-w-2xl"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="sm:col-span-2 block space-y-1">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Título do programa
              </span>
              <input
                value={cfgTitle}
                onChange={(e) => setCfgTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Dia de pagamento
              </span>
              <input
                type="number"
                min={1}
                max={28}
                value={cfgPayDay}
                onChange={(e) => setCfgPayDay(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Ciclo vigente
            </span>
            <input
              value={cfgCycle}
              onChange={(e) => setCfgCycle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Resumo das regras
            </span>
            <textarea
              rows={3}
              value={cfgRules}
              onChange={(e) => setCfgRules(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </label>
          <button
            type="submit"
            className="rounded-lg bg-slate-900 dark:bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-emerald-500"
          >
            Salvar configurações
          </button>
        </form>
      )}
    </section>
  );
}
