import { useMemo, useState, type FormEvent } from 'react';
import { MascotDuo } from './BrandMascots';
import {
  Check,
  CheckCircle2,
  Clock,
  MessageSquare,
  RefreshCw,
  Send,
  Smartphone,
} from 'lucide-react';
import type { Lead, WhatsAppSession } from '../../shared/consortium';
import {
  detectStalledLeads,
  type FollowUpConfig,
  type TenantPlatformConfig,
} from '../../shared/agentPlatform';

interface FollowUpViewProps {
  leads: Lead[];
  sessions: WhatsAppSession[];
  companyName: string;
  platformConfig: TenantPlatformConfig;
  onSendFollowUp: (payload: {
    leadId: string;
    sessionId: string;
    message: string;
  }) => Promise<{ whatsappDelivered: boolean }>;
  onSaveFollowUpConfig: (followUp: FollowUpConfig) => Promise<void>;
  onOpenLeadConversation: (leadId: string) => void;
}

export function FollowUpView({
  leads,
  sessions,
  companyName,
  platformConfig,
  onSendFollowUp,
  onSaveFollowUpConfig,
  onOpenLeadConversation,
}: FollowUpViewProps) {
  const [selectedSessionId, setSelectedSessionId] = useState<string>(sessions[0]?.id ?? 'sess-1');
  const [draftOverrides, setDraftOverrides] = useState<Record<string, string>>({});
  const [sendingLeadId, setSendingLeadId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [cfg, setCfg] = useState<FollowUpConfig>(platformConfig.followUp);
  const [savingCfg, setSavingCfg] = useState(false);
  const [savedCfg, setSavedCfg] = useState(false);

  const sentLeadIds = useMemo(
    () => new Set(platformConfig.followUp.history.filter((h) => h.status === 'sent').map((h) => h.leadId)),
    [platformConfig.followUp.history],
  );

  const stalledLeads = useMemo(
    () => detectStalledLeads(leads, companyName, sentLeadIds),
    [leads, companyName, sentLeadIds],
  );

  const activeSession = sessions.find((s) => s.id === selectedSessionId) ?? sessions[0];

  const handleSendDraft = async (leadId: string, defaultDraft: string) => {
    const text = (draftOverrides[leadId] ?? defaultDraft).trim();
    if (text.length < 3) return;
    setSendingLeadId(leadId);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await onSendFollowUp({
        leadId,
        sessionId: selectedSessionId,
        message: text,
      });
      setFeedback(
        res.whatsappDelivered
          ? 'Follow-up enviado e entregue no WhatsApp com sucesso!'
          : 'Follow-up registrado na conversa do lead (conecte o WhatsApp para entrega imediata no aparelho).',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao enviar follow-up.');
    } finally {
      setSendingLeadId(null);
    }
  };

  const handleSaveConfig = async (e: FormEvent) => {
    e.preventDefault();
    setSavingCfg(true);
    setSavedCfg(false);
    try {
      await onSaveFollowUpConfig({
        ...cfg,
        history: platformConfig.followUp.history,
      });
      setSavedCfg(true);
    } finally {
      setSavingCfg(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Per-Number Session Selector */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <MascotDuo size={34} status="respondendo" className="hidden sm:inline-flex shrink-0" />
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 inline-flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-emerald-600" />
              Follow-up por Número &amp; Leads Parados
            </h2>
            <p className="text-xs text-slate-500">
              Revise rascunhos inteligentes para conversas esquecidas e dispare a retomada pelo número selecionado.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sessions.map((sess) => {
            const active = sess.id === selectedSessionId;
            return (
              <button
                key={sess.id}
                type="button"
                onClick={() => setSelectedSessionId(sess.id)}
                className={`inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-50 border-emerald-600 text-emerald-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>{sess.name}</span>
                <span className="font-mono text-[11px] text-slate-500">
                  {sess.connectedPhone || sess.phone || 'Sem número'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {feedback && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium rounded-lg px-4 py-3 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {errorMsg && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 text-red-800 text-xs font-medium rounded-lg px-4 py-3"
        >
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Stalled Leads with Editable Drafts */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Leads Parados — Rascunhos Prontos para Revisão
              </h3>
              <p className="text-xs text-slate-500">
                Sessão ativa: {activeSession?.name ?? 'Principal'} · Intervalo mínimo:{' '}
                {cfg.stalledThresholdHours}h sem resposta
              </p>
            </div>
            <span className="text-xs font-semibold font-mono tabular-nums text-emerald-700">
              {stalledLeads.length} oportunidades
            </span>
          </div>

          {stalledLeads.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-900">Nenhum lead parado encontrado</p>
              <p className="text-xs text-slate-500">
                Todos os leads abertos receberam interação recente ou já foram fechados.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {stalledLeads.map((item) => {
                const draftVal = draftOverrides[item.leadId] ?? item.draftMessage;
                const isSending = sendingLeadId === item.leadId;
                return (
                  <article
                    key={item.leadId}
                    className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50/40"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-semibold text-slate-900">{item.leadName}</h4>
                          <span
                            className={`text-[11px] font-semibold ${
                              item.priority === 'alta' ? 'text-amber-700' : 'text-slate-500'
                            }`}
                          >
                            Prioridade {item.priority}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 font-mono">
                          {item.phone} · {item.idleLabel}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenLeadConversation(item.leadId)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-emerald-700 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Ver conversa
                      </button>
                    </div>

                    <p className="text-xs text-slate-600 bg-white border border-slate-200/80 rounded-lg px-3 py-2">
                      <span className="font-medium text-slate-700">Última mensagem: </span>
                      {item.lastMessagePreview}
                    </p>

                    <div className="space-y-1.5">
                      <label
                        htmlFor={`draft-${item.leadId}`}
                        className="block text-[11px] font-medium text-slate-600"
                      >
                        Rascunho de follow-up (edite antes de enviar se desejar)
                      </label>
                      <textarea
                        id={`draft-${item.leadId}`}
                        rows={2}
                        value={draftVal}
                        onChange={(e) =>
                          setDraftOverrides((prev) => ({
                            ...prev,
                            [item.leadId]: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[11px] text-slate-500">
                        Proteção anti-duplicação ativa · Pausa automática se o cliente responder
                      </span>
                      <button
                        type="button"
                        disabled={isSending}
                        onClick={() => void handleSendDraft(item.leadId, item.draftMessage)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-60"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {isSending ? 'Enviando...' : 'Aprovar e enviar follow-up'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Automatic Follow-up Rules + Sent History */}
        <div className="lg:col-span-4 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Regras de Follow-up Automático</h3>
            <form onSubmit={(e) => void handleSaveConfig(e)} className="space-y-3.5">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfg.enabled}
                  onChange={(e) => setCfg({ ...cfg, enabled: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-700"
                />
                Ativar detecção automática de leads parados
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="fu-hours" className="block text-[11px] font-medium text-slate-600">
                    Horas parado
                  </label>
                  <input
                    id="fu-hours"
                    type="number"
                    min={1}
                    max={168}
                    value={cfg.stalledThresholdHours}
                    onChange={(e) =>
                      setCfg({ ...cfg, stalledThresholdHours: Math.max(1, Number(e.target.value)) })
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="fu-attempts" className="block text-[11px] font-medium text-slate-600">
                    Máx. tentativas
                  </label>
                  <input
                    id="fu-attempts"
                    type="number"
                    min={1}
                    max={10}
                    value={cfg.maxAttempts}
                    onChange={(e) =>
                      setCfg({ ...cfg, maxAttempts: Math.max(1, Number(e.target.value)) })
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="fu-qstart" className="block text-[11px] font-medium text-slate-600">
                    Silêncio início
                  </label>
                  <input
                    id="fu-qstart"
                    type="time"
                    value={cfg.quietHoursStart}
                    onChange={(e) => setCfg({ ...cfg, quietHoursStart: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="fu-qend" className="block text-[11px] font-medium text-slate-600">
                    Silêncio fim
                  </label>
                  <input
                    id="fu-qend"
                    type="time"
                    value={cfg.quietHoursEnd}
                    onChange={(e) => setCfg({ ...cfg, quietHoursEnd: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="fu-strategy" className="block text-[11px] font-medium text-slate-600">
                  Instrução de abordagem da IA
                </label>
                <textarea
                  id="fu-strategy"
                  rows={3}
                  value={cfg.strategyPrompt}
                  onChange={(e) => setCfg({ ...cfg, strategyPrompt: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
                />
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={savingCfg}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {savingCfg ? 'Salvando...' : 'Salvar régua'}
                </button>
                {savedCfg && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                    <Check className="w-3.5 h-3.5" />
                    Salvo
                  </span>
                )}
              </div>
            </form>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Histórico de Envios</h3>
              <Clock className="w-4 h-4 text-slate-400" />
            </div>
            {platformConfig.followUp.history.length === 0 ? (
              <p className="text-xs text-slate-500">
                Nenhum follow-up enviado ainda nesta sessão.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 text-xs">
                {platformConfig.followUp.history.slice(0, 6).map((h) => (
                  <li key={h.id} className="py-2.5 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">{h.leadName}</span>
                      <span
                        className={`font-mono text-[11px] ${
                          h.status === 'sent' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {h.status === 'sent' ? 'Enviado' : 'Erro'}
                      </span>
                    </div>
                    <p className="text-slate-600 line-clamp-2">{h.message}</p>
                    {h.errorMessage && <p className="text-red-700">{h.errorMessage}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
