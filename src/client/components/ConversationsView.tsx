import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Bot, Pause, Play, Send, User } from 'lucide-react';
import { formatBRL, type Lead } from '../../shared/consortium';
import { CATEGORY_LABELS, STAGE_LABELS } from './LeadsView';

interface ConversationsViewProps {
  leads: Lead[];
  selectedLeadId: string | null;
  geminiConfigured: boolean;
  onSelectLead: (leadId: string) => void;
  onToggleAi: (leadId: string, paused: boolean) => Promise<void>;
  onSendMessage: (
    leadId: string,
    payload: { text: string; sender: 'cliente' | 'corretor'; triggerAi: boolean },
  ) => Promise<string | null>;
}

export function ConversationsView({
  leads,
  selectedLeadId,
  geminiConfigured,
  onSelectLead,
  onToggleAi,
  onSendMessage,
}: ConversationsViewProps) {
  const activeLead = leads.find((l) => l.id === selectedLeadId) ?? leads[0] ?? null;
  const [draft, setDraft] = useState('');
  const [senderMode, setSenderMode] = useState<'corretor' | 'cliente'>('corretor');
  const [sending, setSending] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = messagesContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [activeLead?.id, activeLead?.messages.length]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeLead) return;
    const text = draft.trim();
    if (!text) {
      setFeedbackError('Digite uma mensagem antes de enviar.');
      return;
    }

    setSending(true);
    setFeedbackError(null);
    try {
      const aiErr = await onSendMessage(activeLead.id, {
        text,
        sender: senderMode,
        triggerAi: senderMode === 'cliente' && !activeLead.aiPaused,
      });
      setDraft('');
      if (aiErr) {
        setFeedbackError(aiErr);
      }
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Erro ao enviar mensagem.');
    } finally {
      setSending(false);
    }
  };

  if (!activeLead) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
        <p className="text-sm font-medium text-slate-900">Nenhuma conversa ativa.</p>
        <p className="mt-1 text-xs text-slate-500">Cadastre um lead para testar o atendimento WhatsApp IA.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Conversas WhatsApp</h2>
          <span className="text-xs text-slate-500 font-mono tabular-nums">{leads.length}</span>
        </div>
        <ul className="divide-y divide-slate-200 max-h-[580px] overflow-y-auto">
          {leads.map((lead) => {
            const isSelected = lead.id === activeLead.id;
            const lastMsg = lead.messages[lead.messages.length - 1];
            return (
              <li key={lead.id}>
                <button
                  type="button"
                  onClick={() => {
                    onSelectLead(lead.id);
                    setFeedbackError(null);
                  }}
                  className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                    isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 truncate">{lead.name}</span>
                    <span className="text-xs text-slate-500 font-mono tabular-nums shrink-0">
                      {lead.lastInteraction}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 truncate">
                    {lastMsg ? lastMsg.text : 'Sem mensagens ainda'}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-500">
                    <span>{CATEGORY_LABELS[lead.category]}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatBRL(lead.creditAmount)}</span>
                    <span aria-hidden="true">·</span>
                    <span className={lead.aiPaused ? 'text-amber-700 font-medium' : 'text-emerald-700 font-medium'}>
                      {lead.aiPaused ? 'IA pausada' : 'IA ativa'}
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      <section className="lg:col-span-8 bg-white border border-slate-200 rounded-lg flex flex-col min-h-[580px]">
        <header className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{activeLead.name}</h2>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {activeLead.phone} · {CATEGORY_LABELS[activeLead.category]} · {formatBRL(activeLead.creditAmount)} · {STAGE_LABELS[activeLead.stage]}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void onToggleAi(activeLead.id, !activeLead.aiPaused)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                activeLead.aiPaused
                  ? 'bg-emerald-700 text-white border-emerald-700 hover:bg-emerald-800'
                  : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {activeLead.aiPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              {activeLead.aiPaused ? 'Retomar IA nesta conversa' : 'Pausar IA nesta conversa'}
            </button>
          </div>
        </header>

        <div
          ref={messagesContainerRef}
          className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[400px] bg-slate-50/50"
        >
          {activeLead.messages.map((msg) => {
            const isIncoming = msg.sender === 'cliente';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isIncoming ? 'items-start' : 'items-end'}`}
              >
                <div
                  className={`max-w-[82%] rounded-lg px-4 py-3 text-sm leading-relaxed border ${
                    isIncoming
                      ? 'bg-white border-slate-200 text-slate-800'
                      : msg.sender === 'ia'
                        ? 'bg-emerald-50 border-emerald-200 text-slate-900'
                        : 'bg-slate-900 border-slate-900 text-white'
                  }`}
                >
                  <div
                    className={`mb-1 flex items-center gap-1.5 text-xs ${
                      msg.sender === 'corretor' ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {msg.sender === 'ia' ? (
                      <Bot className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <User className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {msg.sender === 'cliente'
                        ? activeLead.name
                        : msg.sender === 'ia'
                          ? 'Assistente IA'
                          : 'Corretor'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{msg.timestamp}</span>
                  </div>
                  <p className="whitespace-pre-wrap">{msg.text}</p>
                </div>
              </div>
            );
          })}
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-4 border-t border-slate-200 space-y-3 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setSenderMode('corretor')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  senderMode === 'corretor' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Responder como Corretor
              </button>
              <button
                type="button"
                onClick={() => setSenderMode('cliente')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  senderMode === 'cliente' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Simular mensagem do Cliente (testar IA)
              </button>
            </div>
            <span className="text-xs text-slate-500">
              {senderMode === 'cliente'
                ? activeLead.aiPaused
                  ? 'IA pausada: a mensagem será registrada sem resposta automática.'
                  : geminiConfigured
                    ? 'Resposta automática via Gemini ativada.'
                    : 'Configure GEMINI_API_KEY em Secrets para resposta automática.'
                : 'Envio manual direto na conversa.'}
            </span>
          </div>

          {feedbackError && (
            <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
              {feedbackError}
            </p>
          )}

          <div className="flex items-center gap-3">
            <label htmlFor="chat-message-input" className="sr-only">
              Mensagem da conversa
            </label>
            <input
              id="chat-message-input"
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                senderMode === 'corretor'
                  ? 'Escreva uma resposta humana para o cliente...'
                  : 'Digite uma pergunta de teste como cliente (ex: posso usar FGTS no lance?)...'
              }
              className="flex-1 px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
            />
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {sending ? 'Enviando...' : 'Enviar'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
