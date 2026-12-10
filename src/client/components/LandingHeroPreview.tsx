import { useState } from 'react';
import {
  Bot,
  Check,
  CheckCircle2,
  Clock,
  LayoutDashboard,
  MessageSquare,
  Pencil,
  RefreshCw,
  Sliders,
  Sparkles,
  X,
} from 'lucide-react';

type PreviewTab = 'dashboard' | 'followup' | 'editor';

interface PendingQuestion {
  id: string;
  question: string;
  answer: string;
  status: 'pending' | 'approved' | 'dismissed';
}

const INITIAL_QUESTIONS: PendingQuestion[] = [
  {
    id: 'q1',
    question: 'Vocês enviam proposta personalizada no WhatsApp?',
    answer: 'Sim, geramos o card PNG e o link PIX automaticamente na conversa.',
    status: 'pending',
  },
  {
    id: 'q2',
    question: 'Entregam ou atendem fora da capital?',
    answer: 'Atendemos todo o Brasil com suporte online e frete calculado na hora.',
    status: 'pending',
  },
];

const FOLLOWUP_RULES = [
  {
    id: 'f1',
    delay: 'Após 2 horas sem resposta',
    title: 'Retomada amigável de dúvida',
    preview: '"Oi! Vi que ficou analisando a proposta. Quer que eu simule outro prazo?"',
    conversion: '+28% resposta',
  },
  {
    id: 'f2',
    delay: 'Após 24 horas (PIX pendente)',
    title: 'Lembrete automático de cobrança',
    preview: '"Seu código PIX ainda está ativo. Posso reenviar o copia e cola aqui?"',
    conversion: '+19% pagos',
  },
  {
    id: 'f3',
    delay: 'Após 3 dias (lead frio)',
    title: 'Oferta do item #1 do catálogo',
    preview: '"Separamos a condição mais procurada desta semana para o seu perfil."',
    conversion: '+14% retorno',
  },
];

export function LandingHeroPreview() {
  const [activeTab, setActiveTab] = useState<PreviewTab>('dashboard');
  const [questions, setQuestions] = useState<PendingQuestion[]>(INITIAL_QUESTIONS);
  const [agentTone, setAgentTone] = useState<'consultivo' | 'direto' | 'amigavel'>('consultivo');

  const handleQuestionAction = (id: string, status: 'approved' | 'dismissed') => {
    setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, status } : q)));
  };

  const approvedCount = 12 + questions.filter((q) => q.status === 'approved').length;

  const tabUrlMap: Record<PreviewTab, string> = {
    dashboard: 'app.zapsaaspro.com.br/dashboard',
    followup: 'app.zapsaaspro.com.br/follow-up',
    editor: 'app.zapsaaspro.com.br/agentes/editar',
  };

  return (
    <div className="w-full max-w-5xl mx-auto space-y-5">
      {/* Interactive Tab Switcher matching ozapgpt.com.br */}
      <div className="flex justify-center">
        <div
          role="tablist"
          aria-label="Prévia interativa do painel"
          className="inline-flex items-center gap-1 p-1 sm:p-1.5 bg-slate-100 border border-slate-200 rounded-xl max-w-full"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'dashboard'}
            onClick={() => setActiveTab('dashboard')}
            className={`inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'dashboard'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutDashboard className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600" />
            Dashboard
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'followup'}
            onClick={() => setActiveTab('followup')}
            className={`inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'followup'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600" />
            Follow-up
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'editor'}
            onClick={() => setActiveTab('editor')}
            className={`inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'editor'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600" />
            Editar agente
          </button>
        </div>
      </div>

      {/* Browser Frame */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl shadow-slate-900/5 overflow-hidden text-left">
        {/* Browser Chrome */}
        <div className="h-11 px-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
          </div>
          <div className="flex-1 max-w-md mx-auto bg-white border border-slate-200 rounded-md px-3 py-1 text-center text-xs text-slate-500 font-mono truncate">
            {tabUrlMap[activeTab]}
          </div>
          <div className="w-12 hidden sm:block" aria-hidden="true" />
        </div>

        {/* App Shell Mockup */}
        <div className="grid grid-cols-1 md:grid-cols-12 min-h-[340px]">
          {/* Left Mini Sidebar */}
          <aside className="hidden md:flex md:col-span-3 flex-col justify-between border-r border-slate-200 bg-slate-50/60 p-4 space-y-5">
            <div className="space-y-4">
              <div className="flex items-center gap-2 px-1">
                <span className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold text-xs">
                  Z
                </span>
                <span className="text-sm font-bold text-slate-900 tracking-tight">
                  <span className="text-emerald-600">Zap</span>SaaSPro
                </span>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1">
                <p className="text-[11px] text-slate-500">Número conectado</p>
                <p className="text-xs font-semibold text-slate-900 truncate">Loja Exemplo</p>
                <p className="text-[11px] font-medium text-emerald-700 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  WhatsApp Ativo
                </p>
              </div>

              <div className="space-y-1 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setActiveTab('dashboard')}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                    activeTab === 'dashboard'
                      ? 'bg-emerald-50 text-emerald-800 font-semibold'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <LayoutDashboard className="w-3.5 h-3.5" />
                  Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('followup')}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                    activeTab === 'followup'
                      ? 'bg-emerald-50 text-emerald-800 font-semibold'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Follow-up IA
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('editor')}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                    activeTab === 'editor'
                      ? 'bg-emerald-50 text-emerald-800 font-semibold'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Bot className="w-3.5 h-3.5" />
                  Editar Agente
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-full bg-emerald-700 text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
                AT
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 truncate">Ambiente Ativo</p>
                <p className="text-[11px] text-slate-500 truncate">Plano Pro · Multi-agente</p>
              </div>
            </div>
          </aside>

          {/* Main Interactive Content */}
          <div className="md:col-span-9 p-5 sm:p-6 bg-white">
            {activeTab === 'dashboard' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-full">
                {/* Autonomy Ring Card */}
                <div className="lg:col-span-4 rounded-xl bg-emerald-50/70 border border-emerald-200/80 p-4 flex flex-col justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="relative w-20 h-20 shrink-0">
                      <svg viewBox="0 0 80 80" className="w-20 h-20 -rotate-90" aria-hidden="true">
                        <circle
                          cx="40"
                          cy="40"
                          r="32"
                          fill="none"
                          stroke="#d1fae5"
                          strokeWidth="8"
                        />
                        <circle
                          cx="40"
                          cy="40"
                          r="32"
                          fill="none"
                          stroke="#059669"
                          strokeWidth="8"
                          strokeDasharray="201"
                          strokeDashoffset="32"
                          strokeLinecap="round"
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-lg font-bold text-emerald-700 font-mono tabular-nums leading-none">
                          84%
                        </span>
                        <span className="text-[9px] text-emerald-800 mt-0.5">autonomia</span>
                      </div>
                    </div>
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs font-semibold text-slate-900 leading-snug">
                        Resolvido sozinha nesta semana
                      </p>
                      <p className="text-xs font-semibold text-emerald-700">+14 pts em 6 semanas</p>
                      <p className="text-[11px] text-slate-600">
                        Base ativa: <strong className="text-slate-900">{approvedCount}</strong> respostas
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-3 border-t border-emerald-200/60 text-xs">
                    <div>
                      <p className="text-[11px] text-slate-500">Tempo médio</p>
                      <p className="font-semibold text-slate-900 font-mono tabular-nums">3,2 seg</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">PIX convertidos</p>
                      <p className="font-semibold text-emerald-700 font-mono tabular-nums">R$ 18.420</p>
                    </div>
                  </div>
                </div>

                {/* Agent Breakdown */}
                <div className="lg:col-span-4 rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>Evolução semanal</span>
                      <span className="font-semibold text-emerald-700">Agora</span>
                    </div>
                    <div className="flex items-end gap-1.5 h-16 px-1">
                      {[42, 55, 61, 68, 76, 84].map((val, idx) => (
                        <div key={val} className="flex-1 flex flex-col items-center gap-1">
                          <div
                            className={`w-full rounded-t ${
                              idx === 5 ? 'bg-emerald-600' : 'bg-emerald-200'
                            }`}
                            style={{ height: `${Math.round((val / 100) * 56)}px` }}
                          />
                        </div>
                      ))}
                    </div>
                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <p className="text-[11px] font-medium text-slate-500">Por agente</p>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-900">Bia · Comercial</span>
                        <span className="font-mono font-semibold text-emerald-700 tabular-nums">84%</span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-500">Pós-venda & PIX</span>
                        <span className="font-mono font-semibold text-slate-700 tabular-nums">91%</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Training Approval Cards */}
                <div className="lg:col-span-4 space-y-2.5">
                  <p className="text-[11px] font-medium text-slate-500">
                    Aprovações rápidas da IA
                  </p>
                  {questions.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 p-3 space-y-2 bg-slate-50/40"
                    >
                      <p className="text-xs font-semibold text-slate-900 leading-snug">
                        {item.question}
                      </p>
                      <p className="text-[11px] text-slate-600 leading-relaxed">{item.answer}</p>
                      {item.status === 'pending' ? (
                        <div className="flex items-center gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => handleQuestionAction(item.id, 'approved')}
                            aria-label={`Aprovar resposta: ${item.question}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                            Aprovar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuestionAction(item.id, 'dismissed')}
                            aria-label={`Ignorar sugestão: ${item.question}`}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-md cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                            Ignorar
                          </button>
                        </div>
                      ) : (
                        <p className="text-[11px] font-semibold text-emerald-700">
                          {item.status === 'approved'
                            ? 'Aprovada e adicionada à base da IA'
                            : 'Sugestão arquivada'}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'followup' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Régua de Follow-up Automático Inteligente
                    </h3>
                    <p className="text-xs text-slate-500">
                      A IA identifica quem parou de responder e retoma no momento ideal sem parecer robô.
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-emerald-700 font-mono tabular-nums">
                    3 gatilhos ativos
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {FOLLOWUP_RULES.map((rule) => (
                    <div
                      key={rule.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-medium text-emerald-700 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {rule.delay}
                        </p>
                        <h4 className="text-xs font-semibold text-slate-900">{rule.title}</h4>
                        <p className="text-xs text-slate-600 italic leading-relaxed">
                          {rule.preview}
                        </p>
                      </div>
                      <p className="text-xs font-semibold text-slate-900 pt-2 border-t border-slate-200/70 font-mono tabular-nums">
                        {rule.conversion}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'editor' && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-start">
                <div className="sm:col-span-7 space-y-4">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5">
                      <Pencil className="w-3.5 h-3.5 text-emerald-600" />
                      Personalidade e inteligência da empresa
                    </p>
                    <p className="text-xs text-slate-500">
                      Alimentado automaticamente pela varredura do site, Instagram e catálogo da empresa.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <p className="text-[11px] font-medium text-slate-600">Tom de voz do assistente</p>
                    <div className="flex flex-wrap gap-2">
                      {(['consultivo', 'direto', 'amigavel'] as const).map((tone) => (
                        <button
                          key={tone}
                          type="button"
                          onClick={() => setAgentTone(tone)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors capitalize cursor-pointer ${
                            agentTone === tone
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          {tone}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5 text-xs text-slate-700">
                    <p className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                      Regras ativas do agente
                    </p>
                    <p>• Priorizar itens do topo do ranking do Catálogo WhatsApp Business.</p>
                    <p>• Ouvir áudios PTT e responder com texto ou áudio natural.</p>
                    <p>• Acionar humano imediatamente se o cliente pedir negociação especial.</p>
                  </div>
                </div>

                <div className="sm:col-span-5 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <p className="text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                    Prévia da resposta ({agentTone})
                  </p>
                  <div className="space-y-2 text-xs">
                    <div className="bg-white border border-slate-200 rounded-lg p-2.5 text-slate-700">
                      Cliente: &quot;Qual o melhor plano para começar hoje?&quot;
                    </div>
                    <div className="bg-emerald-600 text-white rounded-lg p-2.5 leading-relaxed">
                      {agentTone === 'consultivo' &&
                        'Analisando o porte da sua operação, o plano Pro entrega 5 números e CRM completo. Posso enviar a simulação em imagem agora?'}
                      {agentTone === 'direto' &&
                        'Para começar hoje, recomendo o plano Pro (R$ 497/mês, 5 WhatsApps). Quer o link PIX para ativação imediata?'}
                      {agentTone === 'amigavel' &&
                        'Oi! Que ótimo falar com você! Nosso campeão de vendas é o plano Pro — super prático e já vem com tudo pronto. Vamos testar?'}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
