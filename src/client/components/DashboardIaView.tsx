import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Clock,
  Pencil,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import type { Lead } from '../../shared/consortium';
import {
  computeAiAutonomyMetrics,
  type TenantPlatformConfig,
} from '../../shared/agentPlatform';

interface DashboardIaViewProps {
  leads: Lead[];
  platformConfig: TenantPlatformConfig;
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

export function DashboardIaView({
  leads,
  platformConfig,
  onDecideTraining,
  onAddTraining,
  onOpenLeadConversation,
  onOpenFollowUp,
  onOpenAgentStudio,
}: DashboardIaViewProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [newQuestion, setNewQuestion] = useState('');
  const [newAnswer, setNewAnswer] = useState('');
  const [newCategory, setNewCategory] = useState('Comercial');
  const [addingQa, setAddingQa] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const metrics = useMemo(
    () => computeAiAutonomyMetrics(leads, platformConfig.trainingItems),
    [leads, platformConfig.trainingItems],
  );

  const attentionLeads = useMemo(
    () =>
      leads
        .filter((lead) => {
          const publicMsgs = lead.messages.filter((m) => !m.isInternalNote);
          const last = publicMsgs[publicMsgs.length - 1];
          return lead.aiPaused || last?.sender === 'cliente';
        })
        .slice(0, 5),
    [leads],
  );

  const maxPeak = Math.max(1, ...metrics.peakHours.map((p) => p.count));
  const strokeDashoffset = Math.round(251 - (251 * metrics.autonomyPercent) / 100);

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
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar treino.');
    } finally {
      setAddingQa(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Hero Metrics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Autonomy Donut Card */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Autonomia da IA</h2>
              <p className="text-xs text-slate-500">
                Percentual de atendimentos resolvidos sem chamar intervenção humana
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAgentStudio}
              className="text-xs font-semibold text-emerald-700 hover:underline whitespace-nowrap cursor-pointer"
            >
              Editar Agente →
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-6">
            <div className="relative w-28 h-28 shrink-0">
              <svg viewBox="0 0 100 100" className="w-28 h-28 -rotate-90" aria-hidden="true">
                <circle cx="50" cy="50" r="40" fill="none" stroke="#e2e8f0" strokeWidth="10" />
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  fill="none"
                  stroke="#059669"
                  strokeWidth="10"
                  strokeDasharray="251"
                  strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                  {metrics.autonomyPercent}%
                </span>
                <span className="text-[11px] text-emerald-700 font-medium">autonomia</span>
              </div>
            </div>

            <div className="flex-1 w-full space-y-3">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3">
                  <p className="text-slate-500">Respostas da IA</p>
                  <p className="mt-0.5 text-lg font-bold text-slate-900 font-mono tabular-nums">
                    {metrics.aiMessagesCount}
                  </p>
                </div>
                <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3">
                  <p className="text-slate-500">Base treinada</p>
                  <p className="mt-0.5 text-lg font-bold text-emerald-700 font-mono tabular-nums">
                    {metrics.approvedKnowledgeCount} Q&As
                  </p>
                </div>
              </div>
              <p className="text-xs text-slate-600">
                Aprove sugestões ao lado para ensinar novas respostas e elevar a autonomia da IA.
              </p>
            </div>
          </div>

          {/* 6-week evolution bars */}
          <div className="pt-4 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Evolução nas últimas 6 semanas</span>
              <span className="font-semibold text-emerald-700 font-mono tabular-nums">
                +16 pts
              </span>
            </div>
            <div className="grid grid-cols-6 gap-2 items-end h-16">
              {metrics.weeklyAutonomySeries.map((pt, idx) => (
                <div key={pt.label} className="flex flex-col items-center gap-1">
                  <div
                    className={`w-full rounded-t ${
                      idx === metrics.weeklyAutonomySeries.length - 1
                        ? 'bg-emerald-600'
                        : 'bg-emerald-200'
                    }`}
                    style={{ height: `${Math.max(12, Math.round((pt.percent / 100) * 48))}px` }}
                  />
                  <span className="text-[10px] text-slate-500 font-mono">{pt.label}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Peak Hours + Configurable Funnel Summary */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Horários de Maior Movimento
                </h2>
                <p className="text-xs text-slate-500">
                  Volume de mensagens por faixa horária ({platformConfig.aiRuntime.timezone})
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-mono text-slate-500">
                <Clock className="w-3.5 h-3.5 text-emerald-600" />
                Pico 10h–16h
              </span>
            </div>

            <div className="grid grid-cols-7 gap-2 items-end h-28 pt-2">
              {metrics.peakHours.map((slot) => (
                <div key={slot.hourLabel} className="flex flex-col items-center gap-1.5">
                  <span className="text-[11px] font-mono tabular-nums text-slate-600">
                    {slot.count}
                  </span>
                  <div
                    className="w-full max-w-[44px] rounded-t-md bg-emerald-600/85 hover:bg-emerald-700 transition-colors"
                    style={{ height: `${Math.max(14, Math.round((slot.count / maxPeak) * 72))}px` }}
                  />
                  <span className="text-[11px] font-mono text-slate-500">{slot.hourLabel}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Configurable Funnel Strip */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Funil Configurável ({platformConfig.customFunnel.length} etapas ativas)
              </h3>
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
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-1"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: stage.color }}
                      />
                      <span className="text-xs font-medium text-slate-700 truncate">
                        {stage.name}
                      </span>
                    </div>
                    <p className="text-lg font-bold text-slate-900 font-mono tabular-nums">
                      {count}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Split: Needs Attention Queue + Live AI Training Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Needs Attention */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">O que precisa da sua atenção</h2>
              <p className="text-xs text-slate-500">
                Leads com IA pausada ou aguardando retorno imediato
              </p>
            </div>
            <span className="text-xs font-semibold font-mono tabular-nums text-amber-700">
              {attentionLeads.length} pendentes
            </span>
          </div>

          {attentionLeads.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center space-y-1">
              <p className="text-sm font-medium text-slate-800">Nenhuma pendência crítica</p>
              <p className="text-xs text-slate-500">
                A IA está conduzindo todos os atendimentos ativos normalmente.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {attentionLeads.map((lead) => (
                <div
                  key={lead.id}
                  className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <AlertCircle
                        className={`w-3.5 h-3.5 shrink-0 ${
                          lead.aiPaused ? 'text-amber-600' : 'text-emerald-600'
                        }`}
                      />
                      <p className="text-sm font-semibold text-slate-900 truncate">{lead.name}</p>
                    </div>
                    <p className="text-xs text-slate-500 truncate">
                      {lead.aiPaused ? 'IA pausada (atendimento humano)' : 'Aguardando resposta'} ·{' '}
                      {lead.lastInteraction}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenLeadConversation(lead.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Abrir chat
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* AI Training Queue */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                Treino Contínuo da IA
              </h2>
              <p className="text-xs text-slate-500">
                Revise dúvidas recorrentes dos clientes: aprove, ajuste a resposta ou cadastre novas regras.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-emerald-700 font-semibold">
              {metrics.pendingTrainingCount} aguardando revisão
            </span>
          </div>

          <div className="space-y-3">
            {platformConfig.trainingItems.map((item) => {
              const isEditing = editingId === item.id;
              const isBusy = busyId === item.id;
              return (
                <article
                  key={item.id}
                  className={`rounded-xl border p-4 space-y-2.5 ${
                    item.status === 'approved'
                      ? 'bg-emerald-50/30 border-emerald-200/80'
                      : item.status === 'dismissed'
                        ? 'bg-slate-50 border-slate-200 opacity-70'
                        : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-[11px] font-medium text-slate-500">
                        {item.category} · Confiança {item.confidence}%
                        {item.sourceLeadName ? ` · Origem: ${item.sourceLeadName}` : ''}
                      </p>
                      <h3 className="text-sm font-semibold text-slate-900">{item.question}</h3>
                    </div>
                    <span
                      className={`text-[11px] font-semibold whitespace-nowrap ${
                        item.status === 'approved'
                          ? 'text-emerald-700'
                          : item.status === 'dismissed'
                            ? 'text-slate-500'
                            : 'text-amber-700'
                      }`}
                    >
                      {item.status === 'approved'
                        ? 'Aprovada'
                        : item.status === 'dismissed'
                          ? 'Ignorada'
                          : 'Revisar'}
                    </span>
                  </div>

                  {isEditing ? (
                    <div className="space-y-2">
                      <textarea
                        rows={3}
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDecision(item.id, 'approved', editDraft)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Salvar e aprovar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="text-xs text-slate-700 leading-relaxed">
                        {item.suggestedAnswer}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {item.status !== 'approved' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDecision(item.id, 'approved')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-60"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Aprovar para IA
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(item.id);
                            setEditDraft(item.suggestedAnswer);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Editar
                        </button>
                        {item.status !== 'dismissed' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDecision(item.id, 'dismissed')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            Ignorar
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </article>
              );
            })}
          </div>

          {/* Add New Q&A Form */}
          <form
            onSubmit={(e) => void handleAddQa(e)}
            className="pt-4 border-t border-slate-200 space-y-3"
          >
            <p className="text-xs font-semibold text-slate-900">
              Ensinar nova pergunta e resposta à IA
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={newQuestion}
                onChange={(e) => setNewQuestion(e.target.value)}
                placeholder="Ex: Qual o prazo de entrega ou aprovação?"
                aria-label="Nova pergunta frequente"
                className="sm:col-span-8 px-3 py-2 text-xs border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <input
                type="text"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Categoria"
                aria-label="Categoria do treino"
                className="sm:col-span-4 px-3 py-2 text-xs border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <textarea
              rows={2}
              value={newAnswer}
              onChange={(e) => setNewAnswer(e.target.value)}
              placeholder="Resposta ideal que a IA deve dar ao cliente..."
              aria-label="Resposta ideal da IA"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            {formError && (
              <p role="alert" className="text-xs text-red-700">
                {formError}
              </p>
            )}
            <button
              type="submit"
              disabled={addingQa}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-3.5 h-3.5" />
              {addingQa ? 'Salvando...' : 'Adicionar à base de treino'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
