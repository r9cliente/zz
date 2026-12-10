import { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Globe,
  Layers,
  Mic,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  UserCheck,
  Zap,
} from 'lucide-react';

interface SectionActionProps {
  onStartNow: () => void;
}

const SETUP_STEPS = [
  {
    step: 1,
    title: 'Crie sua conta grátis',
    shortDesc: 'Escolha seu segmento e gere seu ambiente em menos de 1 minuto, sem instalar nada.',
    previewTitle: 'Ambiente criado com funil e prompts do seu setor',
    previewBullets: [
      '10 segmentos empresariais prontos com funil, catálogo e prompts dedicados',
      '14 dias de teste liberados imediatamente na nuvem ou no instalador local',
    ],
  },
  {
    step: 2,
    title: 'Informe site e redes da empresa',
    shortDesc: 'A IA lê seu site, redes sociais e catálogo para falar no tom exato da sua equipe.',
    previewTitle: 'Inteligência empresarial calibrada automaticamente',
    previewBullets: [
      'Absorve serviços, diferenciais, políticas e matérias da sua empresa',
      'Prioriza automaticamente os itens mais procurados do Catálogo Business',
    ],
  },
  {
    step: 3,
    title: 'Clique em "Conectar WhatsApp"',
    shortDesc: 'Conecte por QR Code Multi-Device ou pelo número comercial da sua empresa.',
    previewTitle: 'Conexão contínua 24h sem deixar navegador aberto',
    previewBullets: [
      'Motor estável com reconexão automática e suporte a múltiplos números',
      'Sincronização instantânea de texto, áudio PTT, fotos e documentos',
    ],
  },
  {
    step: 4,
    title: 'Leia o QR Code no celular',
    shortDesc: 'Abra Aparelhos Conectados no WhatsApp do celular e escaneie em 10 segundos.',
    previewTitle: 'Pareamento seguro preservando todo o seu histórico',
    previewBullets: [
      'Compatível com WhatsApp tradicional e WhatsApp Business',
      'Você decide quais contatos ou grupos recebem atendimento da IA',
    ],
  },
  {
    step: 5,
    title: 'Tudo conectado e atendendo!',
    shortDesc: 'Seu assistente responde leads, agenda consultas, envia propostas PNG e cobra no PIX.',
    previewTitle: 'Operação rodando 24h com controle total da sua equipe',
    previewBullets: [
      'Move leads no CRM Kanban e confirma pagamentos PIX via webhook instantâneo',
      'Pausa a IA com um clique quando um humano quiser assumir a conversa',
    ],
  },
];

export function LandingHowToConnectSection({ onStartNow }: SectionActionProps) {
  const [activeStep, setActiveStep] = useState(1);
  const current = SETUP_STEPS.find((s) => s.step === activeStep) ?? SETUP_STEPS[0];

  return (
    <section
      id="how-to-connect"
      className="scroll-mt-16 bg-slate-50/70 border-y border-slate-200/80 py-16 lg:py-24"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <div className="max-w-2xl space-y-3">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 [text-wrap:balance]">
            Configure em 5 passos simples!
          </h2>
          <p className="text-base text-slate-600 leading-relaxed">
            Sem fluxogramas complicados nem código. Em poucos minutos seu WhatsApp já responde
            clientes com inteligência artificial.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Interactive 5-Step List */}
          <div className="lg:col-span-6 space-y-2.5">
            {SETUP_STEPS.map((item) => {
              const isSelected = item.step === activeStep;
              return (
                <button
                  key={item.step}
                  type="button"
                  onClick={() => setActiveStep(item.step)}
                  aria-pressed={isSelected}
                  className={`w-full text-left p-4 rounded-xl border transition-colors flex items-start gap-3.5 cursor-pointer ${
                    isSelected
                      ? 'bg-white border-emerald-600 ring-1 ring-emerald-600/20 shadow-xs'
                      : 'bg-white/60 border-slate-200/80 hover:bg-white hover:border-slate-300'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center shrink-0 font-mono mt-0.5 ${
                      isSelected
                        ? 'bg-emerald-600 text-white'
                        : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {item.step}
                  </span>
                  <div className="space-y-0.5">
                    <h3 className="text-sm sm:text-base font-semibold text-slate-900">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {item.shortDesc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Clean macOS-Style Contextual Step Preview */}
          <div className="lg:col-span-6 lg:sticky lg:top-24 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="h-9 px-4 bg-slate-50/90 border-b border-slate-200/80 flex items-center justify-between">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full bg-[#ff5f56]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#ffbd2e]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#27c93f]" />
              </div>
              <div className="flex items-center gap-1" aria-hidden="true">
                {SETUP_STEPS.map((s) => (
                  <span
                    key={s.step}
                    className={`h-1 rounded-full transition-all ${
                      s.step === activeStep ? 'w-5 bg-emerald-600' : 'w-2.5 bg-slate-200'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="p-6 sm:p-8 space-y-6">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  {activeStep === 1 && <Building2 className="w-5 h-5" />}
                  {activeStep === 2 && <Globe className="w-5 h-5" />}
                  {activeStep === 3 && <Smartphone className="w-5 h-5" />}
                  {activeStep === 4 && <QrCode className="w-5 h-5" />}
                  {activeStep === 5 && <Zap className="w-5 h-5" />}
                </span>
                <div>
                  <p className="text-xs font-semibold text-emerald-700 font-mono">
                    Passo {current.step} de 5
                  </p>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">{current.title}</h3>
                </div>
              </div>

              <div className="space-y-3 pt-2 border-t border-slate-100">
                <p className="text-sm font-semibold text-slate-900">{current.previewTitle}</p>
                <ul className="space-y-2.5 text-sm text-slate-600">
                  {current.previewBullets.map((bullet) => (
                    <li key={bullet} className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={onStartNow}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  Começar passo 1
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Clean 2-Column Connection Comparison matching ozapgpt.com.br */}
        <div className="pt-10 border-t border-slate-200 space-y-6">
          <div className="max-w-2xl space-y-2">
            <h3 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
              Conecte pelo QR Code ou WhatsApp Business
            </h3>
            <p className="text-sm sm:text-base text-slate-600">
              Escolha o modo ideal para a sua operação no mesmo painel — na nuvem ou no instalador
              local da sua empresa.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
              <div>
                <h4 className="text-base font-bold text-slate-900">QR Code Multi-Device</h4>
                <p className="text-xs text-slate-500">O número que você já usa, ativo em segundos</p>
              </div>
              <ul className="space-y-2 text-sm text-slate-700 pt-1">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Conecta em segundos por QR Code ou código de 8 dígitos</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Recebe e envia áudios PTT, imagens e documentos nativamente</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Roda na nuvem 24h ou no instalador local com Supabase</span>
                </li>
              </ul>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
              <div>
                <h4 className="text-base font-bold text-slate-900">
                  WhatsApp Business + Catálogo
                </h4>
                <p className="text-xs text-slate-500">Ideal para vendas, ranking e cobrança PIX</p>
              </div>
              <ul className="space-y-2 text-sm text-slate-700 pt-1">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Prioriza os itens mais vendidos do catálogo automaticamente</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Gera cards PNG de proposta e PIX com baixa instantânea via webhook</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>CRM Kanban e Follow-up automático integrados no mesmo painel</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function LandingControlAndFollowUpSection({ onStartNow }: SectionActionProps) {
  return (
    <section
      id="features"
      className="scroll-mt-16 bg-white border-t border-slate-200/80 py-16 lg:py-24"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
        {/* Top Row: Modo IA e Modo Manual (Clean editorial layout matching ozapgpt.com.br) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          <div className="lg:col-span-5 space-y-5">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 [text-wrap:balance]">
              Modo IA e Modo Manual no seu controle
            </h2>
            <p className="text-base text-slate-600 leading-relaxed">
              Operação híbrida simples: a IA atende e faz follow-up 24h, e sua equipe assume
              qualquer conversa com um clique.
            </p>
            <button
              type="button"
              onClick={onStartNow}
              className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors whitespace-nowrap cursor-pointer"
            >
              Experimentar Agora
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div className="flex items-start gap-4">
              <Sparkles className="w-5 h-5 text-emerald-600 shrink-0 mt-1" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">Atendimento e Follow-up 24h</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  A IA responde usando o contexto do seu site, catálogo e modelos prontos, e retoma
                  leads parados ou PIX pendentes no horário comercial.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4">
              <UserCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-1" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">Modo Manual com Copiloto</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Pause a IA em uma conversa específica quando quiser assumir pessoalmente, com
                  notas internas, resumo automático do lead e rascunhos sugeridos.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-1" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">Governança e Transparência</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Veja claramente na linha do tempo o que foi enviado pela IA e o que foi enviado
                  pela sua equipe humana.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Row: Clean Unboxed 4-Column Capabilities Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 pt-12 border-t border-slate-200">
          {[
            {
              icon: Mic,
              title: 'Áudio PTT, Fotos e Cards PNG',
              desc: 'Transcreve áudios, lê imagens/documentos e envia propostas visuais com a sua marca.',
            },
            {
              icon: Globe,
              title: 'Varredura do Site e Redes',
              desc: 'Lê site, Instagram, blogs e matérias da empresa para alinhar o discurso do assistente.',
            },
            {
              icon: ShoppingBag,
              title: 'Catálogo Business Ranqueado',
              desc: 'Prioriza automaticamente os produtos e serviços campeões de conversão nas ofertas.',
            },
            {
              icon: Layers,
              title: 'CRM Kanban & Webhook PIX',
              desc: 'Funil visual completo com cobranças PIX e baixa financeira instantânea na ficha do lead.',
            },
          ].map((cap) => {
            const Icon = cap.icon;
            return (
              <div key={cap.title} className="space-y-2.5">
                <Icon className="w-5 h-5 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">{cap.title}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{cap.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

interface WhiteLabelBannerProps {
  onOpenSuperAdmin: () => void;
}

export function LandingWhiteLabelStrip({ onOpenSuperAdmin }: WhiteLabelBannerProps) {
  return (
    <section className="bg-white py-10 lg:py-14">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#0d1526] text-white rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-xs font-semibold text-emerald-400 inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              Operação Multi-Tenant & White Label
            </p>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
              Gerencie clientes, licenças, instaladores locais e receita no Super Admin
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Controle assinaturas, gateways Stripe/MercadoPago, Supabase pré-configurado e
              comissões em um único console.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSuperAdmin}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Abrir Super Admin
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>
  );
}

const FAQ_ITEMS = [
  {
    q: 'Preciso saber programar ou montar fluxogramas complexos?',
    a: 'Não. Você escolhe seu segmento, informa o site e as redes da sua empresa e o assistente já nasce configurado para conversar de forma natural no WhatsApp.',
  },
  {
    q: 'A IA entende áudios e imagens enviados pelos clientes?',
    a: 'Sim. O assistente transcreve mensagens de voz (PTT), interpreta fotos e documentos enviados no WhatsApp e pode responder em texto, áudio natural ou cards PNG.',
  },
  {
    q: 'Como funciona quando alguém da equipe quer assumir a conversa?',
    a: 'Na aba Conversas IA, qualquer colaborador pausa a IA com um clique, consulta o resumo do lead, usa modelos prontos e conta com o Copiloto IA antes de responder.',
  },
  {
    q: 'O sistema lê o site e as redes sociais da minha empresa?',
    a: 'Sim. Ao criar um novo tenant, você informa site, Instagram, LinkedIn e páginas relacionadas; o scanner extrai a realidade operacional da empresa para treinar o atendimento.',
  },
  {
    q: 'Funciona com Catálogo do WhatsApp Business, Google Calendar e PIX?',
    a: 'Sim. Inclui ranking do catálogo Business, agendamento com Google Calendar, galeria de modelos de mensagens pré-configuradas por segmento e cobranças PIX com confirmação instantânea via webhook.',
  },
  {
    q: 'Posso rodar na nuvem ou instalar no meu próprio computador?',
    a: 'Os dois modelos funcionam juntos: cada tenant começa na hora na web e pode baixar seu instalador local pré-configurado com Supabase.',
  },
];

export function LandingFaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq" className="scroll-mt-16 bg-slate-50/70 border-t border-slate-200/80 py-16 lg:py-24">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="text-center space-y-2.5">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950">
            Perguntas Frequentes
          </h2>
          <p className="text-base text-slate-600">
            Tire as principais dúvidas antes de criar seu ambiente gratuito.
          </p>
        </div>

        <div className="divide-y divide-slate-200 border-y border-slate-200 bg-white rounded-2xl overflow-hidden">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors cursor-pointer"
                >
                  <span className="text-sm sm:text-base font-semibold text-slate-900">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                      isOpen ? 'rotate-180 text-emerald-600' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-sm text-slate-600 leading-relaxed">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
