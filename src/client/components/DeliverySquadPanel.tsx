import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Send,
  Sparkles,
  Users,
} from 'lucide-react';
import type { DeliveryWorkspaceState } from '../../shared/deliveryRouting';
import {
  buildDeliverySquadMetrics,
  DELIVERY_SQUAD_AGENTS,
  getSquadAgentById,
  selectCollaboratingAgents,
  SQUAD_QUICK_PROMPTS,
  type DeliverySquadAgentId,
  type SquadConversationResult,
} from '../../shared/deliverySquad';
import { askDeliverySquadApi } from '../api';
import { AgentMascot } from './BrandMascots';

interface DeliverySquadPanelProps {
  deliveryState: DeliveryWorkspaceState | null;
  companyName: string;
}

interface SquadExchange {
  id: string;
  question: string;
  result: SquadConversationResult;
}

function formatBRL(v: number): string {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function DeliverySquadPanel({ deliveryState, companyName }: DeliverySquadPanelProps) {
  const [selectedAgentId, setSelectedAgentId] = useState<DeliverySquadAgentId>('azulinho');
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [pendingCollaborators, setPendingCollaborators] = useState<DeliverySquadAgentId[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [exchanges, setExchanges] = useState<SquadExchange[]>([]);
  const threadEndRef = useRef<HTMLDivElement>(null);

  const metrics = useMemo(
    () => (deliveryState ? buildDeliverySquadMetrics(deliveryState) : null),
    [deliveryState],
  );

  const selectedAgent = useMemo(
    () => getSquadAgentById(selectedAgentId) ?? DELIVERY_SQUAD_AGENTS[0],
    [selectedAgentId],
  );

  const latestCollaborators = useMemo(() => {
    if (asking) return pendingCollaborators;
    return exchanges[exchanges.length - 1]?.result.consultedAgentIds ?? [];
  }, [asking, pendingCollaborators, exchanges]);

  const handleAsk = async (
    targetAgentId: DeliverySquadAgentId,
    rawQuestion: string,
  ) => {
    const clean = rawQuestion.trim();
    if (clean.length < 3 || asking) return;
    setSelectedAgentId(targetAgentId);
    setError(null);
    const predicted = selectCollaboratingAgents(targetAgentId, clean, 3);
    setPendingCollaborators(predicted);
    setAsking(true);

    try {
      const result = await askDeliverySquadApi({
        agentId: targetAgentId,
        question: clean,
      });
      setExchanges((prev) => [
        ...prev,
        {
          id: `ex-${Date.now()}`,
          question: clean,
          result,
        },
      ]);
      setQuestion('');
      window.setTimeout(() => {
        threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }, 100);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível consultar a equipe de agentes agora.',
      );
    } finally {
      setAsking(false);
      setPendingCollaborators([]);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void handleAsk(selectedAgentId, question);
  };

  return (
    <div className="space-y-5">
      {/* Header & Live Metrics Strip */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 flex items-center justify-center shrink-0">
              <AgentMascot
                mascotId="sky"
                faceSpec={DELIVERY_SQUAD_AGENTS[0].faceSpec}
                size={40}
                status={asking ? 'digitando' : 'respondendo'}
                showFeet={false}
                hideGroundShadow
              />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Users className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                Esquadrão 11 Agentes IA — Operação Colaborativa
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 max-w-2xl">
                Pergunte para o <strong>Azulinho (Gerente Estratégico)</strong> ou qualquer especialista: os agentes conversam entre si usando os dados reais de <strong>{metrics?.storeName || companyName}</strong> antes de responder.
              </p>
            </div>
          </div>

          {metrics && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
              <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 px-3 py-2">
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Pedidos</p>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {metrics.totalOrders}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 px-3 py-2">
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Ticket médio</p>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatBRL(metrics.avgTicketBRL)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 px-3 py-2">
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Em preparo / Pronto</p>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {metrics.preparingOrders} / {metrics.readyOrders}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 px-3 py-2">
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Motoboys GPS</p>
                <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {metrics.onlineCouriersWithGps}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* 11-Agent Interactive Squad Roster */}
        <div
          role="listbox"
          aria-label="Escolha um dos 11 agentes especialistas"
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-2.5 pt-2"
        >
          {DELIVERY_SQUAD_AGENTS.map((agent) => {
            const isSelected = agent.id === selectedAgentId;
            const isCollaborating = latestCollaborators.includes(agent.id);
            return (
              <button
                key={agent.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                data-testid={`squad-agent-${agent.id}`}
                onClick={() => setSelectedAgentId(agent.id)}
                className={`text-left rounded-xl border p-2.5 transition-all cursor-pointer flex items-center gap-2.5 ${
                  isSelected
                    ? 'border-sky-500 bg-sky-50/70 ring-2 ring-sky-500/20 dark:bg-sky-950/40 dark:border-sky-400'
                    : isCollaborating
                      ? 'border-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/30 dark:border-emerald-600'
                      : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700/80 dark:bg-slate-900 dark:hover:bg-slate-800/70'
                }`}
              >
                <div className="shrink-0">
                  <AgentMascot
                    mascotId={agent.mascotId}
                    faceSpec={agent.faceSpec}
                    size={36}
                    status={asking && (isSelected || isCollaborating) ? 'digitando' : 'respondendo'}
                    interactive={false}
                    showFeet={false}
                    hideGroundShadow
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                    {agent.name}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {agent.shortRole}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Agent Specialty Hint */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-950/60 px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <MessageSquare className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
            <span className="text-slate-700 dark:text-slate-300">
              Falando com <strong className="text-slate-900 dark:text-slate-100">{selectedAgent.name}</strong> ({selectedAgent.role}) — {selectedAgent.specialty}
            </span>
          </div>
          {asking && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Consultando equipe...
            </span>
          )}
        </div>
      </section>

      {/* Ask Bar + Quick Collaboration Prompts */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {SQUAD_QUICK_PROMPTS.map((chip) => (
            <button
              key={chip.label}
              type="button"
              disabled={asking}
              onClick={() => void handleAsk(chip.agentId, chip.question)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300 border border-slate-200 rounded-lg cursor-pointer transition-colors disabled:opacity-50 dark:text-slate-200 dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-200"
            >
              <Sparkles className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
              {chip.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            data-testid="squad-question-input"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={600}
            disabled={asking}
            placeholder={`Pergunte algo para ${selectedAgent.name} sobre cardápio, iFood, tráfego pago, financeiro ou entregas...`}
            className="flex-1 px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500 text-slate-900 dark:text-slate-100 disabled:opacity-60"
          />
          <button
            type="submit"
            data-testid="squad-ask-btn"
            disabled={asking || question.trim().length < 3}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-50 shrink-0"
          >
            {asking ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Consultando...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Perguntar ao Esquadrão
              </>
            )}
          </button>
        </form>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/50 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        {/* Live Inter-Agent Collaboration Animation */}
        {asking && (
          <div
            data-testid="squad-collaborating-banner"
            className="app-panel-enter rounded-xl border border-sky-200 bg-sky-50/70 dark:border-sky-800/80 dark:bg-sky-950/40 p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-sky-900 dark:text-sky-200">
                <Loader2 className="w-4 h-4 animate-spin text-sky-600 dark:text-sky-400 shrink-0" />
                <span>
                  {selectedAgent.name} está conversando com{' '}
                  {pendingCollaborators
                    .map((id) => getSquadAgentById(id)?.name)
                    .filter(Boolean)
                    .join(', ')}
                  ...
                </span>
              </div>
              <div className="flex items-center -space-x-2 shrink-0">
                {[selectedAgentId, ...pendingCollaborators].map((id) => {
                  const agent = getSquadAgentById(id);
                  if (!agent) return null;
                  return (
                    <div
                      key={id}
                      className="rounded-full bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-700 p-0.5"
                    >
                      <AgentMascot
                        mascotId={agent.mascotId}
                        faceSpec={agent.faceSpec}
                        size={26}
                        status="digitando"
                        interactive={false}
                        showFeet={false}
                        hideGroundShadow
                      />
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-sky-200/70 dark:bg-slate-800">
              <div className="relative h-full w-3/4 rounded-full bg-gradient-to-r from-sky-500 via-emerald-500 to-teal-400">
                <span className="admin-progress-shimmer" aria-hidden="true" />
              </div>
            </div>
          </div>
        )}

        {/* Conversation History */}
        <div className="space-y-4">
          {exchanges.length === 0 && !asking && (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950/40 p-6 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Sua mesa redonda de 11 especialistas está pronta
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Clique em qualquer atalho acima ou faça sua própria pergunta. Você verá os agentes trocando informações entre si em tempo real antes de entregar o plano final.
              </p>
            </div>
          )}

          {exchanges.map((ex) => {
            const primary =
              getSquadAgentById(ex.result.primaryAgentId) ?? DELIVERY_SQUAD_AGENTS[0];
            return (
              <article
                key={ex.id}
                data-testid="squad-exchange-card"
                className="app-panel-enter rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-950/50 p-4 space-y-3.5"
              >
                <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Você perguntou para {primary.name}:{' '}
                    <span className="font-normal text-slate-700 dark:text-slate-300">
                      “{ex.question}”
                    </span>
                  </p>
                  <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                    {ex.result.source === 'gemini' ? 'IA generativa' : 'Métricas ao vivo'}
                  </span>
                </div>

                <div className="space-y-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Conversa entre os agentes ({ex.result.consultedAgentIds.length} especialistas consultados)
                  </p>
                  <div className="space-y-2 pl-1">
                    {ex.result.interAgentThread.map((msg) => {
                      const from = getSquadAgentById(msg.fromAgentId);
                      const to = getSquadAgentById(msg.toAgentId);
                      if (!from) return null;
                      return (
                        <div
                          key={msg.id}
                          className="flex items-start gap-2.5 rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5"
                        >
                          <AgentMascot
                            mascotId={from.mascotId}
                            faceSpec={from.faceSpec}
                            size={30}
                            interactive={false}
                            showFeet={false}
                            hideGroundShadow
                          />
                          <div className="flex-1 min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="font-bold text-slate-900 dark:text-slate-100">
                                {from.name}
                              </span>
                              <span className="text-slate-400">({from.shortRole})</span>
                              {to && to.id !== from.id && (
                                <>
                                  <ArrowRight className="w-3 h-3 text-slate-400" />
                                  <span className="font-medium text-slate-700 dark:text-slate-300">
                                    {to.name}
                                  </span>
                                </>
                              )}
                              {msg.metricHighlight && (
                                <span className="ml-auto text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                                  {msg.metricHighlight}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                              {msg.message}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/40 p-3.5 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <AgentMascot
                      mascotId={primary.mascotId}
                      faceSpec={primary.faceSpec}
                      size={32}
                      interactive={false}
                      showFeet={false}
                      hideGroundShadow
                    />
                    <div>
                      <p className="text-xs font-bold text-emerald-950 dark:text-emerald-100">
                        Resposta final de {primary.name}
                      </p>
                      <p className="text-[10px] text-emerald-800/80 dark:text-emerald-300">
                        Consolidado com {ex.result.consultedAgentIds.map((id) => getSquadAgentById(id)?.name).filter(Boolean).join(', ')}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-emerald-950 dark:text-emerald-100 leading-relaxed">
                    {ex.result.finalAnswer}
                  </p>
                  {ex.result.actionItems.length > 0 && (
                    <ul className="space-y-1 pt-1">
                      {ex.result.actionItems.map((item, idx) => (
                        <li
                          key={`${ex.id}-act-${idx}`}
                          className="flex items-start gap-1.5 text-[11px] font-medium text-emerald-900 dark:text-emerald-200"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </article>
            );
          })}
          <div ref={threadEndRef} />
        </div>
      </section>
    </div>
  );
}
