import { useState } from 'react';
import {
  Bot,
  Check,
  CheckCheck,
  Clock,
  Copy,
  Plus,
  Send,
  Timer,
  Trash2,
  UserX,
} from 'lucide-react';
import { GreenMascot } from './BrandMascots';

interface LandingFollowUpExactProps {
  onStartNow: () => void;
}

interface FollowUpStepDraft {
  id: number;
  delay: string;
  author: 'ai' | 'manual';
  text: string;
}

const DELAY_OPTIONS = ['30 minutos', '1 hora', '3 horas', '12 horas', '24 horas', '48 horas'];

/**
 * Exact recreation of the Follow-Up Automático Inteligente showcase section
 * (main > section[8], #follow-up) with interactive live configurator preview,
 * 3-step explanation, proven-result callout, flexible settings row, and dark CTA banner.
 */
export function LandingFollowUpExact({ onStartNow }: LandingFollowUpExactProps) {
  const [hotFollowUpEnabled, setHotFollowUpEnabled] = useState(true);
  const [coldFollowUpEnabled, setColdFollowUpEnabled] = useState(true);
  const [coldDays, setColdDays] = useState(30);
  const [startHour, setStartHour] = useState('09:00');
  const [endHour, setEndHour] = useState('18:00');
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [copiedFeedback, setCopiedFeedback] = useState(false);

  const [steps, setSteps] = useState<FollowUpStepDraft[]>([
    {
      id: 1,
      delay: '1 hora',
      author: 'ai',
      text: '',
    },
  ]);

  const updateStep = (id: number, patch: Partial<FollowUpStepDraft>) => {
    setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const addStep = () => {
    if (steps.length >= 3) return;
    const nextId = (steps[steps.length - 1]?.id ?? 0) + 1;
    setSteps((prev) => [
      ...prev,
      {
        id: nextId,
        delay: prev.length === 1 ? '24 horas' : '48 horas',
        author: 'ai',
        text: '',
      },
    ]);
  };

  const removeStep = (id: number) => {
    if (steps.length <= 1) return;
    setSteps((prev) => prev.filter((s) => s.id !== id));
  };

  const handleAuthorChange = (step: FollowUpStepDraft, nextAuthor: 'ai' | 'manual') => {
    if (nextAuthor === 'manual' && !step.text.trim()) {
      updateStep(step.id, {
        author: 'manual',
        text: 'Oi! Ainda posso te ajudar com o orçamento que conversamos?',
      });
    } else {
      updateStep(step.id, { author: nextAuthor });
    }
  };

  const activeConfigCount =
    (hotFollowUpEnabled ? steps.length + 1 : 0) + (coldFollowUpEnabled ? 2 : 0);

  return (
    <section
      id="follow-up"
      data-testid="landing-followup-exact-section"
      className="scroll-mt-16 bg-slate-50/70 dark:bg-slate-900/50 border-t border-slate-200/80 dark:border-slate-800 py-16 lg:py-24"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        {/* Top Section Header */}
        <div className="max-w-2xl space-y-4">
          <h2 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight text-slate-950 dark:text-white leading-[1.12] [text-wrap:balance]">
            Follow-Up Automático Inteligente
          </h2>
          <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed">
            Recupere vendas perdidas automaticamente! O ZapSaaSPro reengaja clientes que pararam de
            responder usando inteligência artificial para enviar mensagens personalizadas no momento
            certo.
          </p>
        </div>

        {/* Main 2-Column Split: Left Steps & Proof | Right Interactive Follow-Up Configurator */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left Column */}
          <div className="lg:col-span-6 space-y-8">
            <div className="space-y-6">
              <h3 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
                Como Funciona o Follow-Up Inteligente
              </h3>

              <ol className="space-y-6">
                {[
                  {
                    num: '1',
                    title: 'Cliente para de responder',
                    desc: 'O sistema detecta quando um cliente não responde por um período configurável.',
                  },
                  {
                    num: '2',
                    title: 'IA analisa a conversa',
                    desc: 'A inteligência artificial avalia se vale a pena fazer o follow-up baseado no contexto da conversa.',
                  },
                  {
                    num: '3',
                    title: 'Mensagem personalizada enviada',
                    desc: 'O ZapSaaSPro envia uma mensagem natural e personalizada para reengajar o cliente.',
                  },
                ].map((item) => (
                  <li key={item.num} className="flex items-start gap-4">
                    <span className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-sm font-bold flex items-center justify-center shrink-0 mt-0.5 font-mono">
                      {item.num}
                    </span>
                    <div className="space-y-1">
                      <h4 className="text-base font-bold text-slate-900 dark:text-slate-100">{item.title}</h4>
                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            {/* 2 Mini Feature Highlights */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
              <div className="flex items-start gap-2.5">
                <CheckCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" />
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">Controle Total</h4>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Configure quantas mensagens enviar e o intervalo entre elas.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" />
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">IA Inteligente</h4>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Só envia follow-up quando faz sentido, evitando spam.
                  </p>
                </div>
              </div>
            </div>

            {/* Soft Mint Callout: Resultado Comprovado */}
            <div className="rounded-2xl bg-[#dff2e7] dark:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-800/70 p-6 space-y-2">
              <h4 className="text-sm font-bold text-slate-950 dark:text-emerald-200">Resultado Comprovado</h4>
              <p className="text-sm text-slate-700 dark:text-emerald-100/85 leading-relaxed">
                Aumente suas vendas em até 30% recuperando clientes que abandonaram a conversa. O
                follow-up automático trabalha 24/7 para você!
              </p>
            </div>
          </div>

          {/* Right Column: Interactive Follow-Up UI Card */}
          <div className="lg:col-span-6 space-y-3">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xl shadow-slate-900/5 overflow-hidden">
              {/* Mini App Header */}
              <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/60">
                <div className="flex items-center gap-2.5">
                  <GreenMascot size={28} status="respondendo" interactive={false} />
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white leading-tight">Follow-up</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Número: <span className="font-semibold text-slate-700 dark:text-slate-200">Loja Exemplo</span>
                    </p>
                  </div>
                </div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  <span>Configuração</span>
                  <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-600 text-white text-[10px] font-bold font-mono">
                    {activeConfigCount}
                  </span>
                </div>
              </div>

              <div className="p-5 space-y-5">
                {/* Block ①: Quando o lead para de responder */}
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <span className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                        <Timer className="w-4 h-4" />
                      </span>
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          ① Quando o lead para de responder
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mt-0.5">
                          Conversa ainda quente. Sai sozinho, sem você aprovar — mas você vê o texto
                          antes e pode editar ou cancelar.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={hotFollowUpEnabled}
                      aria-label="Ativar follow-up quando o lead para de responder"
                      onClick={() => setHotFollowUpEnabled((v) => !v)}
                      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer ${
                        hotFollowUpEnabled ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform mt-0.5 ${
                          hotFollowUpEnabled ? 'translate-x-5.5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>

                  {hotFollowUpEnabled && (
                    <div className="space-y-3 pl-2 border-l-2 border-emerald-200 dark:border-emerald-800 ml-3.5">
                      {steps.map((step, index) => (
                        <div
                          key={step.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 p-3.5 space-y-3 shadow-2xs"
                        >
                          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                            <div className="flex items-center gap-2">
                              <span className="w-6 h-6 rounded-full border-2 border-emerald-500 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center justify-center font-mono">
                                {index + 1}
                              </span>
                              <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                                {index + 1}ª mensagem
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled={steps.length <= 1}
                              onClick={() => removeStep(step.id)}
                              aria-label={`Remover ${index + 1}ª mensagem`}
                              className="p-1 text-slate-400 hover:text-red-500 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor={`followup-delay-${step.id}`}
                              className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                            >
                              Depois de
                            </label>
                            <select
                              id={`followup-delay-${step.id}`}
                              value={step.delay}
                              onChange={(e) => updateStep(step.id, { delay: e.target.value })}
                              className="w-full px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                            >
                              {DELAY_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="space-y-1.5">
                            <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Escrita
                            </span>
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => handleAuthorChange(step, 'ai')}
                                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                                  step.author === 'ai'
                                    ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500 text-emerald-800 dark:text-emerald-300'
                                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                                }`}
                              >
                                <Bot className="w-3.5 h-3.5" />
                                pela IA
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAuthorChange(step, 'manual')}
                                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                                  step.author === 'manual'
                                    ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500 text-emerald-800 dark:text-emerald-300'
                                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                                }`}
                              >
                                <Send className="w-3.5 h-3.5" />
                                por mim
                              </button>
                            </div>
                          </div>

                          <textarea
                            rows={2}
                            value={step.text}
                            onChange={(e) => updateStep(step.id, { text: e.target.value })}
                            placeholder={
                              step.author === 'ai'
                                ? 'Diretriz para a IA (opcional). Ex.: retome a dúvida sobre preço.'
                                : 'Escreva a mensagem que será enviada ao cliente...'
                            }
                            aria-label={`Texto da ${index + 1}ª mensagem de follow-up`}
                            className="w-full px-3 py-2 text-xs text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-emerald-500 resize-none"
                          />
                        </div>
                      ))}

                      {steps.length < 3 && (
                        <button
                          type="button"
                          onClick={addStep}
                          className="w-full py-2 px-3 rounded-xl border border-dashed border-slate-300 hover:border-emerald-400 hover:bg-emerald-50/40 text-xs font-semibold text-slate-600 hover:text-emerald-800 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          adicionar mais uma mensagem
                        </button>
                      )}

                      <p className="text-[11px] text-slate-500">
                        Se ele responder, tudo para e a conversa segue normal.
                      </p>
                    </div>
                  )}
                </div>

                {/* Block ②: Quando o lead some */}
                <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <span className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 mt-0.5">
                        <UserX className="w-4 h-4" />
                      </span>
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">② Quando o lead some</p>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mt-0.5">
                          Aparece em <strong className="text-slate-800 dark:text-slate-200">Leads parados</strong>{' '}
                          <input
                            type="number"
                            min={7}
                            max={90}
                            aria-label="Dias para aparecer em Leads parados"
                            value={coldDays}
                            onChange={(e) =>
                              setColdDays(Math.max(7, Math.min(90, Number(e.target.value) || 30)))
                            }
                            className="inline-block w-12 px-1.5 py-0.5 mx-0.5 text-center font-mono text-xs font-bold text-slate-900 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded"
                          />{' '}
                          dias depois da última mensagem, e só sai com sua aprovação.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={coldFollowUpEnabled}
                      aria-label="Ativar retomada de leads parados"
                      onClick={() => setColdFollowUpEnabled((v) => !v)}
                      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer ${
                        coldFollowUpEnabled ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform mt-0.5 ${
                          coldFollowUpEnabled ? 'translate-x-5.5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>

                  {coldFollowUpEnabled && (
                    <ul className="pl-10 space-y-1 text-[11px] text-slate-600 dark:text-slate-400 list-disc">
                      <li>até 20 por dia, espalhadas no horário de envio</li>
                      <li>uma mensagem por vez, escrita pela IA para cada lead</li>
                      <li>sem resposta, pode voltar depois de {coldDays} dias (no máximo 3 vezes)</li>
                      <li>se ele disser que não quer, nunca mais recebe nada</li>
                    </ul>
                  )}
                </div>

                {/* Horário de envio + Actions */}
                <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-200">
                      <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      Horário de envio
                    </span>
                    <input
                      type="time"
                      aria-label="Horário inicial de envio"
                      value={startHour}
                      onChange={(e) => setStartHour(e.target.value)}
                      className="px-2 py-1 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-100"
                    />
                    <span>às</span>
                    <input
                      type="time"
                      aria-label="Horário final de envio"
                      value={endHour}
                      onChange={(e) => setEndHour(e.target.value)}
                      className="px-2 py-1 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-100"
                    />
                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                      fora disso, espera o próximo dia
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSavedFeedback(true);
                        window.setTimeout(() => setSavedFeedback(false), 1800);
                      }}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {savedFeedback && <Check className="w-3.5 h-3.5" />}
                      {savedFeedback ? 'Salvo' : 'Salvar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCopiedFeedback(true);
                        window.setTimeout(() => setCopiedFeedback(false), 1800);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      {copiedFeedback ? 'Copiado!' : 'Copiar para outros números'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <p className="text-center text-xs text-slate-500 dark:text-slate-400">
              Exemplo de resposta da IA no follow-up. Interface de agendamento do follow-up.
            </p>
          </div>
        </div>

        {/* Configurações Flexíveis do Follow-Up (3-Column Strip) */}
        <div className="pt-4 space-y-6">
          <h3 className="text-2xl sm:text-[26px] font-bold tracking-tight text-slate-950 dark:text-white">
            Configurações Flexíveis do Follow-Up
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
            {[
              {
                title: 'Quantidade de Mensagens',
                desc: 'Defina quantas mensagens de follow-up enviar (ex: até 3 tentativas)',
              },
              {
                title: 'Intervalo de Tempo',
                desc: 'Configure o tempo entre mensagens (12h, 24h, 48h ou personalizado)',
              },
              {
                title: 'Mensagens Personalizadas',
                desc: 'Escreva suas próprias mensagens ou deixe a IA criar automaticamente',
              },
            ].map((item) => (
              <div key={item.title} className="flex items-start gap-2.5">
                <CheckCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" />
                <div className="space-y-1">
                  <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">{item.title}</h4>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Dark Obsidian Conversion CTA Banner */}
        <div className="rounded-2xl bg-[#0a1324] text-white px-7 py-8 sm:px-10 sm:py-10 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h3 className="text-2xl sm:text-[28px] font-extrabold tracking-tight text-white">
              Pare de Perder Vendas Agora Mesmo!
            </h3>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              Com o Follow-Up Automático do ZapSaaSPro, você recupera clientes que abandonaram a
              conversa e aumenta suas vendas sem esforço.
            </p>
          </div>

          <button
            type="button"
            data-track-id="cta-followup-recuperar-vendas"
            data-mascot-cta="comecar-agora"
            data-mascot-cta-priority="2"
            onClick={onStartNow}
            className="inline-flex items-center justify-center px-6 py-3.5 rounded-xl bg-[#00ab6b] hover:bg-[#00965d] text-white text-sm font-bold shadow-lg shadow-emerald-950/30 transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            Começar a Recuperar Vendas Agora
          </button>
        </div>
      </div>
    </section>
  );
}
