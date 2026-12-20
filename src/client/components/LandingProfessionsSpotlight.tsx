import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Calculator,
  CalendarCheck,
  Clock,
  Eye,
  FileText,
  Landmark,
  Scale,
  Scissors,
  ShieldCheck,
  Smile,
  Sparkles,
  Stethoscope,
  Users,
} from 'lucide-react';
import { formatBRL } from '../../shared/consortium';
import type { NicheId } from '../../shared/niches';
import {
  PROFESSION_PLAYBOOKS,
  computeProfessionImpact,
  type ProfessionKey,
} from '../../shared/professionPlaybooks';
import lawyerPhoto from '../../assets/images/lawyer_entrepreneur_office_1796939509834.jpg';
import dentistPhoto from '../../assets/images/dentist_entrepreneur_clinic_1796939513911.jpg';
import doctorPhoto from '../../assets/images/doctor_modern_clinic_1797079887631.jpg';
import accountantPhoto from '../../assets/images/accountant_advisory_office_1797079888956.jpg';
import realestatePhoto from '../../assets/images/realestate_broker_modern_1797079888637.jpg';
import aestheticsPhoto from '../../assets/images/aesthetics_clinic_specialist_1797079888916.jpg';
import consorcioPhoto from '../../assets/images/consorcio_advisor_office_1797784881542.jpg';
import nailDesignPhoto from '../../assets/images/nail_design_studio_1797784882767.jpg';
import barberPhoto from '../../assets/images/barber_shop_modern_1797784881623.jpg';
import lashPhoto from '../../assets/images/lash_design_studio_1797784941330.jpg';

export interface ProfessionSectionProps {
  onSelectProfessionNiche: (nicheId: NicheId, sampleCompany: string) => void;
}

type DetailTab = 'conversas' | 'rotina' | 'roi';

interface DedicatedProfessionConfig {
  key: ProfessionKey;
  sectionId: ProfessionKey;
  sectionBgClass: string;
  badgeText: string;
  cardEyebrow: string;
  sectionTitle: string;
  sectionSubtitle: string;
  photoSrc: string;
  photoAlt: string;
  tabs: {
    conversas: string;
    rotina: string;
    roi: string;
  };
  templatesFootnote: string;
  teamHeading: string;
  dayHeading: string;
  roiHeading: string;
}

const PROFESSION_ICONS: Record<ProfessionKey, typeof Scale> = {
  advogados: Scale,
  dentistas: Smile,
  medicos: Stethoscope,
  contadores: Calculator,
  imobiliarias: Building2,
  estetica: Sparkles,
  consorcio: Landmark,
  nail_design: Sparkles,
  barbeiro: Scissors,
  lash: Eye,
};

const DEDICATED_CONFIGS: Record<ProfessionKey, DedicatedProfessionConfig> = {
  advogados: {
    key: 'advogados',
    sectionId: 'advogados',
    sectionBgClass: 'bg-slate-50/80 dark:bg-slate-900/50 border-y border-slate-200/80 dark:border-slate-800',
    badgeText: 'Exclusivo para Escritórios de Advocacia · Ética OAB (Provimento 205/2021)',
    cardEyebrow: 'Triagem Jurídica, Documentos & Agenda 24h',
    sectionTitle: 'O funcionário de IA que transforma a rotina do Advogado empreendedor',
    sectionSubtitle:
      'Enquanto você está em audiência, sustentação oral ou redigindo peças complexas, seu assistente jurídico acolhe cada cliente no WhatsApp em segundos, ouve áudios longos, organiza fotos de documentos (CNIS, TRCT, CTPS) e agenda a consulta com sobriedade e sigilo.',
    photoSrc: lawyerPhoto,
    photoAlt:
      'Advogada empreendedora trabalhando com serenidade em escritório jurídico moderno ao fim da tarde',
    tabs: {
      conversas: 'Triagem e Petições no WhatsApp',
      rotina: 'Rotina do Escritório & Equipe Jurídica IA',
      roi: 'Simulador de Honorários e Tempo',
    },
    templatesFootnote:
      'Modelos jurídicos de protocolo de petições, coleta de documentos, procurações e audiências inclusos no painel',
    teamHeading: 'Equipe jurídica de 3 agentes pronta no número do escritório',
    dayHeading: 'Um dia no seu escritório com o funcionário jurídico de IA',
    roiHeading: 'Quantos contratos e horas de peticionamento seu escritório recupera?',
  },
  dentistas: {
    key: 'dentistas',
    sectionId: 'dentistas',
    sectionBgClass: 'bg-emerald-50/35 dark:bg-emerald-950/20 border-y border-emerald-200/60 dark:border-emerald-900/50',
    badgeText: 'Exclusivo para Clínicas e Consultórios Odontológicos · Ética CRO',
    cardEyebrow: 'Recepção Humanizada, Avaliações & Confirmação Anti-Falta',
    sectionTitle: 'O funcionário de IA que preenche a cadeira do Dentista empreendedor',
    sectionSubtitle:
      'Enquanto você está de luvas calçadas em procedimento clínico, seu assistente odontológico responde pacientes do Instagram em segundos, valoriza sua avaliação presencial, recebe radiografias panorâmicas e confirma a agenda para eliminar horários vagos.',
    photoSrc: dentistPhoto,
    photoAlt:
      'Dentista empreendedora em atendimento humanizado em clínica odontológica contemporânea',
    tabs: {
      conversas: 'Atendimento de Pacientes no WhatsApp',
      rotina: 'Rotina da Clínica & Equipe Odontológica IA',
      roi: 'Simulador de Agenda e Tratamentos',
    },
    templatesFootnote:
      'Modelos odontológicos de confirmação anti-falta, pós-operatório e retorno semestral de profilaxia inclusos no painel',
    teamHeading: 'Equipe odontológica de 3 agentes pronta no WhatsApp da clínica',
    dayHeading: 'Um dia no seu consultório com a secretária odontológica de IA',
    roiHeading: 'Quantas avaliações e tratamentos sua clínica recupera respondendo na hora?',
  },
  medicos: {
    key: 'medicos',
    sectionId: 'medicos',
    sectionBgClass: 'bg-slate-50/80 dark:bg-slate-900/50 border-y border-slate-200/80 dark:border-slate-800',
    badgeText: 'Exclusivo para Clínicas e Consultórios Médicos · Resolução CFM 2.336/2023 & LGPD',
    cardEyebrow: 'Triagem Sigilosa, Reembolso Assistido & Confirmação de Agenda',
    sectionTitle: 'A secretária médica de IA que protege seu foco clínico e lota sua agenda',
    sectionSubtitle:
      'Enquanto você está em consulta, centro cirúrgico ou visita hospitalar, seu assistente médico responde pacientes com sigilo e respeito à Resolução CFM 2.336/2023, esclarece particular/reembolso, recebe guias de exames e confirma a agenda sem depender de fila manual.',
    photoSrc: doctorPhoto,
    photoAlt:
      'Médico especialista em consultório clínico contemporâneo iluminado com serenidade e profissionalismo',
    tabs: {
      conversas: 'Triagem Médica no WhatsApp',
      rotina: 'Rotina do Consultório & Equipe Médica IA',
      roi: 'Simulador de Consultas e Agenda',
    },
    templatesFootnote:
      'Modelos clínicos de preparo de exames, confirmação 48h/24h, pós-consulta e orientações de retorno inclusos no painel',
    teamHeading: 'Equipe médica de 3 agentes pronta no WhatsApp do consultório',
    dayHeading: 'Um dia no seu consultório com o assistente médico de IA',
    roiHeading: 'Quantas consultas particulares e horas de recepção sua clínica recupera?',
  },
  contadores: {
    key: 'contadores',
    sectionId: 'contadores',
    sectionBgClass: 'bg-slate-50/80 dark:bg-slate-900/50 border-y border-slate-200/80 dark:border-slate-800',
    badgeText: 'Exclusivo para Escritórios de Contabilidade · Ética CFC / CRC (CEPC)',
    cardEyebrow: 'Abertura de CNPJ, Coleta Mensal de Notas & Roteamento Fiscal/DP',
    sectionTitle: 'O funcionário de IA que elimina o gargalo de guias e fecha novos contratos recorrentes',
    sectionSubtitle:
      'Em plena semana de fechamento fiscal e folha de pagamento, sua equipe não precisa interromper entregas para cobrar extratos bancários ou qualificar quem quer trocar de contador. A IA acolhe empresários, coleta documentos e roteia demandas para Fiscal, DP e Contábil.',
    photoSrc: accountantPhoto,
    photoAlt:
      'Contador consultivo em escritório contábil moderno analisando planejamento tributário empresarial',
    tabs: {
      conversas: 'Atendimento Contábil no WhatsApp',
      rotina: 'Rotina do Escritório & Equipe Contábil IA',
      roi: 'Simulador de Honorários Recorrentes',
    },
    templatesFootnote:
      'Modelos contábeis de coleta mensal de extratos/XML, vencimento de DAS/FGTS e onboarding de abertura de CNPJ inclusos',
    teamHeading: 'Equipe contábil de 3 agentes pronta no WhatsApp do escritório',
    dayHeading: 'Um dia no seu escritório com o assistente contábil de IA',
    roiHeading: 'Quantos novos contratos mensais e horas operacionais sua contabilidade recupera?',
  },
  imobiliarias: {
    key: 'imobiliarias',
    sectionId: 'imobiliarias',
    sectionBgClass: 'bg-emerald-50/30 dark:bg-emerald-950/20 border-y border-emerald-200/60 dark:border-emerald-900/50',
    badgeText: 'Exclusivo para Imobiliárias e Corretores · Diretrizes CRECI / COFECI',
    cardEyebrow: 'Resposta em Segundos a Portais, Qualificação FGTS & Visitas Confirmadas',
    sectionTitle: 'O SDR imobiliário de IA que responde portais em segundos e agenda visitas qualificadas',
    sectionSubtitle:
      'Leads do ZAP, VivaReal, OLX e Instagram esfriam em minutos. Enquanto seus corretores estão em visita presencial, o assistente imobiliário qualifica renda, entrada/FGTS e região desejada, apresenta imóveis compatíveis e confirma a visita para acabar com os bolos.',
    photoSrc: realestatePhoto,
    photoAlt:
      'Corretora imobiliária em apartamento moderno apresentando projeto residencial com transparência',
    tabs: {
      conversas: 'Qualificação & Visitas no WhatsApp',
      rotina: 'Rotina da Imobiliária & Equipe Corretora IA',
      roi: 'Simulador de Comissões e Visitas',
    },
    templatesFootnote:
      'Modelos imobiliários de resposta a portais, confirmação de visita com localização e captação de proprietários inclusos',
    teamHeading: 'Equipe imobiliária de 3 agentes pronta no WhatsApp da imobiliária',
    dayHeading: 'Um dia na sua imobiliária com o SDR imobiliário de IA',
    roiHeading: 'Quantas visitas qualificadas e comissões sua imobiliária recupera por mês?',
  },
  estetica: {
    key: 'estetica',
    sectionId: 'estetica',
    sectionBgClass: 'bg-slate-50/80 dark:bg-slate-900/50 border-y border-slate-200/80 dark:border-slate-800',
    badgeText: 'Exclusivo para Clínicas de Estética & Harmonização · ANVISA · CFBM / CFF',
    cardEyebrow: 'Avaliação Personalizada, Pré-Anamnese & Retorno de Manutenção',
    sectionTitle: 'A consultora de IA que transforma curiosos do Instagram em avaliações presenciais',
    sectionSubtitle:
      'Enquanto você está em cabine realizando procedimentos, sua consultora digital acolhe cada paciente com elegância e responsabilidade sanitária (ANVISA / CFBM / CFF), valoriza a avaliação personalizada, envia cuidados pré-procedimento e reativa retornos periódicos.',
    photoSrc: aestheticsPhoto,
    photoAlt:
      'Especialista em clínica de estética contemporânea realizando acolhimento personalizado em ambiente iluminado',
    tabs: {
      conversas: 'Atendimento de Estética no WhatsApp',
      rotina: 'Rotina da Clínica & Equipe Estética IA',
      roi: 'Simulador de Protocolos e Retorno',
    },
    templatesFootnote:
      'Modelos estéticos de pré-anamnese, cuidados pós-procedimento e reativação de manutenção a cada 4–6 meses inclusos',
    teamHeading: 'Equipe estética de 3 agentes pronta no WhatsApp da clínica',
    dayHeading: 'Um dia na sua clínica com a consultora estética de IA',
    roiHeading: 'Quantas avaliações presenciais e protocolos sua clínica recupera por mês?',
  },
  consorcio: {
    key: 'consorcio',
    sectionId: 'consorcio',
    sectionBgClass: 'bg-slate-50/80 dark:bg-slate-900/50 border-y border-slate-200/80 dark:border-slate-800',
    badgeText: 'Exclusivo para Consultores e Corretoras de Consórcio · BACEN / Lei 11.795/08',
    cardEyebrow: 'Simulação de Cartas, Estratégia de Lance & Reuniões no CRM',
    sectionTitle: 'O funcionário de IA que qualifica compradores de consórcio antes do lead esfriar',
    sectionSubtitle:
      'Enquanto você conduz reuniões ou acompanha assembleias, seu assistente responde pedidos de simulação de imóvel, auto e pesados em segundos, explica regras de lance e FGTS com transparência e entrega o comprador pronto no CRM.',
    photoSrc: consorcioPhoto,
    photoAlt:
      'Consultor de consórcios atendendo cliente em escritório contemporâneo com planejamento financeiro',
    tabs: {
      conversas: 'Simulações & Lances no WhatsApp',
      rotina: 'Rotina Comercial & Equipe Consórcio IA',
      roi: 'Simulador de Cotas e Comissões',
    },
    templatesFootnote:
      'Modelos prontos de simulação de imóvel/auto, lembrete de assembleia e reativação de propostas inclusos',
    teamHeading: 'Equipe comercial de 3 agentes pronta no WhatsApp da corretora',
    dayHeading: 'Um dia na sua operação de consórcio com atendimento de IA',
    roiHeading: 'Quantas cotas e comissões sua equipe recupera respondendo em segundos?',
  },
  nail_design: {
    key: 'nail_design',
    sectionId: 'nail_design',
    sectionBgClass: 'bg-emerald-50/30 dark:bg-emerald-950/20 border-y border-emerald-200/60 dark:border-emerald-900/50',
    badgeText: 'Exclusivo para Nail Designers & Studios de Alongamento · Biossegurança ANVISA',
    cardEyebrow: 'Agenda Cheia, Sinal via PIX & Retorno de Manutenção',
    sectionTitle: 'A assistente de IA que lota sua mesa sem você largar a fibra ou o gel',
    sectionSubtitle:
      'Enquanto você atende com foco total na cliente, sua secretária digital responde valores de alongamento e blindagem, pergunta sobre remoção, confirma o horário com sinal e lembra automaticamente a manutenção de 21 dias.',
    photoSrc: nailDesignPhoto,
    photoAlt:
      'Studio moderno de nail design com atendimento cuidadoso e bancada higienizada',
    tabs: {
      conversas: 'Agenda & Alongamentos no WhatsApp',
      rotina: 'Rotina do Studio & Equipe Nail IA',
      roi: 'Simulador de Agenda e Manutenções',
    },
    templatesFootnote:
      'Modelos prontos de tabela de serviços, política de sinal PIX, lista de espera e lembrete de manutenção 21d',
    teamHeading: 'Equipe digital de 3 agentes pronta no WhatsApp do studio',
    dayHeading: 'Um dia na sua mesa de atendimento com a assistente de IA',
    roiHeading: 'Quantos horários e manutenções seu studio recupera todos os meses?',
  },
  barbeiro: {
    key: 'barbeiro',
    sectionId: 'barbeiro',
    sectionBgClass: 'bg-slate-50/80 dark:bg-slate-900/50 border-y border-slate-200/80 dark:border-slate-800',
    badgeText: 'Exclusivo para Barbeiros e Barbearias · Agenda Ágil & Clube VIP',
    cardEyebrow: 'Horário por Barbeiro, Combos Corte + Barba & Assinatura Mensal',
    sectionTitle: 'O funcionário de IA que enche todas as cadeiras da sua barbearia no automático',
    sectionSubtitle:
      'Cliente de barbearia quer agilidade. Sem parar a navalha, seu assistente agenda com o barbeiro favorito, oferece combo corte + barba, apresenta o Clube de Assinatura VIP e puxa o retorno a cada 15 dias.',
    photoSrc: barberPhoto,
    photoAlt:
      'Barbearia moderna iluminada com profissional atendendo cliente com atenção aos detalhes',
    tabs: {
      conversas: 'Agendamentos & Combos no WhatsApp',
      rotina: 'Rotina da Barbearia & Equipe IA',
      roi: 'Simulador de Cadeiras e Clube VIP',
    },
    templatesFootnote:
      'Modelos prontos de agenda por barbeiro, oferta de combo, assinatura mensal e retorno quinzenal inclusos',
    teamHeading: 'Equipe digital de 3 agentes pronta no WhatsApp da barbearia',
    dayHeading: 'Um dia nas cadeiras da sua barbearia com recepção de IA',
    roiHeading: 'Quanto sua barbearia fatura a mais zerando faltas e vendendo combos?',
  },
  lash: {
    key: 'lash',
    sectionId: 'lash',
    sectionBgClass: 'bg-emerald-50/30 dark:bg-emerald-950/20 border-y border-emerald-200/60 dark:border-emerald-900/50',
    badgeText: 'Exclusivo para Lash Designers & Studios de Olhar · Pré-Anamnese ANVISA',
    cardEyebrow: 'Escolha de Técnica, Pré-Anamnese Ocular & Retoque 15–21 Dias',
    sectionTitle: 'A assistente de IA que fecha sua agenda enquanto você isola os fios',
    sectionSubtitle:
      'Durante sessões longas com pinça nas mãos, seu assistente explica diferença entre Fio a Fio, Volume Brasileiro e Egípcio, checa alergias e uso de lentes antes da maca, envia guia pós-procedimento e garante o retoque no prazo certo.',
    photoSrc: lashPhoto,
    photoAlt:
      'Studio acolhedor de lash design preparado para extensão de cílios com biossegurança',
    tabs: {
      conversas: 'Técnicas & Pré-Anamnese no WhatsApp',
      rotina: 'Rotina do Studio & Equipe Lash IA',
      roi: 'Simulador de Sessões e Retoques',
    },
    templatesFootnote:
      'Modelos prontos de pré-anamnese de alergia, preparo sem maquiagem, pós-sessão e retoque 15–21 dias',
    teamHeading: 'Equipe digital de 3 agentes pronta no WhatsApp do studio',
    dayHeading: 'Um dia no seu studio de lash com atendimento de IA',
    roiHeading: 'Quantas extensões e retoques seu studio recupera todos os meses?',
  },
};

export function DedicatedProfessionSpotlight({
  professionKey,
  onSelectProfessionNiche,
}: {
  professionKey: ProfessionKey;
  onSelectProfessionNiche: (nicheId: NicheId, sampleCompany: string) => void;
}) {
  const config = DEDICATED_CONFIGS[professionKey];
  const playbook = PROFESSION_PLAYBOOKS[professionKey];
  const Icon = PROFESSION_ICONS[professionKey];

  const [detailTab, setDetailTab] = useState<DetailTab>('conversas');
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [imgFailed, setImgFailed] = useState(false);
  const [roiInput, setRoiInput] = useState({
    leadsPerWeek: playbook.roiDefaults.leadsPerWeek,
    avgTicket: playbook.roiDefaults.avgTicket,
    missedPercent: playbook.roiDefaults.missedPercent,
  });

  const activeScenario = playbook.scenarios[scenarioIdx] ?? playbook.scenarios[0];
  const impact = useMemo(() => computeProfessionImpact(roiInput), [roiInput]);

  const updateRoi = (
    field: 'leadsPerWeek' | 'avgTicket' | 'missedPercent',
    value: number,
  ) => {
    setRoiInput((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  return (
    <section
      id={config.sectionId}
      aria-label={config.sectionTitle}
      className={`scroll-mt-16 ${config.sectionBgClass} py-16 lg:py-24`}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Exclusive Section Header */}
        <div className="max-w-3xl space-y-3">
          <p className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <Icon className="w-4 h-4 shrink-0" />
            <span>{config.badgeText}</span>
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
            {config.sectionTitle}
          </h2>
          <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            {config.sectionSubtitle}
          </p>
        </div>

        {/* 1. Editorial Split (Value Prop + Dedicated Photography & Testimonial) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3.5">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {config.cardEyebrow}
              </p>
              <h3 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white leading-tight [text-wrap:balance]">
                {playbook.headline}
              </h3>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                {playbook.subheadline}
              </p>
              <div className="flex items-start gap-2 pt-1 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>{playbook.ethicsNote}</span>
              </div>
            </div>

            <div className="space-y-5 pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="grid grid-cols-3 gap-4">
                {playbook.heroMetrics.map((m) => (
                  <div key={m.label}>
                    <p className="text-xl sm:text-2xl font-bold text-slate-950 dark:text-white font-mono tabular-nums">
                      {m.value}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{m.label}</p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() =>
                    onSelectProfessionNiche(playbook.nicheId, playbook.sampleCompanyName)
                  }
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  {playbook.primaryCtaLabel}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  14 dias grátis · Equipe de 3 agentes pronta
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 min-h-[380px] bg-slate-900">
            {!imgFailed ? (
              <img
                src={config.photoSrc}
                alt={config.photoAlt}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <div className="w-full h-full min-h-[380px] bg-gradient-to-br from-slate-800 to-slate-950 flex items-center justify-center p-8 text-slate-300">
                <span className="text-sm font-medium">{playbook.tabLabel}</span>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/50 to-slate-950/10 flex flex-col justify-end p-6">
              <blockquote className="space-y-2.5 text-white">
                <p className="text-sm leading-relaxed text-slate-100">
                  “{playbook.testimonial.quote}”
                </p>
                <footer className="pt-2 border-t border-white/20 space-y-0.5">
                  <p className="text-xs font-semibold text-white">
                    {playbook.testimonial.name} · {playbook.testimonial.city}
                  </p>
                  <p className="text-xs text-slate-300">{playbook.testimonial.role}</p>
                  <p className="text-xs font-semibold text-emerald-300 pt-0.5">
                    {playbook.testimonial.outcome}
                  </p>
                </footer>
              </blockquote>
            </div>
          </div>
        </div>

        {/* 2. Focused Interactive Drawer for this single profession */}
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div
              role="tablist"
              aria-label={`Explorar detalhes: ${playbook.tabLabel}`}
              className="inline-flex flex-wrap gap-1.5"
            >
              {(
                [
                  { id: 'conversas' as const, label: config.tabs.conversas },
                  { id: 'rotina' as const, label: config.tabs.rotina },
                  { id: 'roi' as const, label: config.tabs.roi },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={detailTab === tab.id}
                  onClick={() => setDetailTab(tab.id)}
                  className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    detailTab === tab.id
                      ? 'bg-slate-900 dark:bg-emerald-500 text-white dark:text-slate-950'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">{config.templatesFootnote}</p>
          </div>

          {detailTab === 'conversas' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                <div
                  className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5"
                  role="tablist"
                  aria-label={`Cenários de conversa: ${playbook.tabLabel}`}
                >
                  {playbook.scenarios.map((sc, idx) => (
                    <button
                      key={sc.id}
                      type="button"
                      role="tab"
                      aria-selected={scenarioIdx === idx}
                      onClick={() => setScenarioIdx(idx)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                        scenarioIdx === idx
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>

                <div className="px-5 py-3 bg-emerald-900 text-white flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold truncate">{activeScenario.contactName}</p>
                    <p className="text-emerald-200/90 truncate text-[11px]">
                      {activeScenario.contactContext}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-emerald-200 whitespace-nowrap shrink-0">
                    {activeScenario.timeSavedLabel}
                  </span>
                </div>

                <div className="p-5 space-y-3 bg-[#f6f5f0] dark:bg-slate-950/70">
                  {activeScenario.messages.map((msg, mIdx) => (
                    <div
                      key={`${activeScenario.id}-${mIdx}`}
                      className={`flex ${msg.sender === 'ia' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[88%] rounded-xl px-4 py-2.5 text-xs sm:text-sm leading-relaxed border ${
                          msg.sender === 'ia'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800/70 text-slate-900 dark:text-emerald-50'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {msg.attachmentLabel && (
                          <p className="mb-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                            <FileText className="w-3.5 h-3.5 shrink-0" />
                            {msg.attachmentLabel}
                          </p>
                        )}
                        <p>{msg.text}</p>
                        <p className="mt-1 text-[10px] font-mono tabular-nums text-slate-400 text-right">
                          {msg.sender === 'ia' ? 'Funcionário de IA · ' : ''}
                          {msg.time}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="px-5 py-3.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                  <CalendarCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <p>
                    <span className="font-semibold text-slate-900 dark:text-white">Ação automática no painel: </span>
                    {activeScenario.crmOutcome}
                  </p>
                </div>
              </div>

              <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{config.teamHeading}</h3>
                  <Users className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {playbook.specializedTeam.map((member) => (
                    <div key={member.name} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {member.name}{' '}
                        <span className="font-normal text-slate-500 dark:text-slate-400">· {member.role}</span>
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {member.responsibility}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {detailTab === 'rotina' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {playbook.pillars.map((pillar) => (
                  <article
                    key={pillar.index}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5"
                  >
                    <div className="flex items-baseline gap-2">
                      <span className="text-xs font-bold font-mono text-emerald-700 dark:text-emerald-400">
                        {pillar.index}.
                      </span>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{pillar.title}</h4>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">Antes: </span>
                      {pillar.beforePain}
                    </p>
                    <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed pt-2 border-t border-slate-100 dark:border-slate-800">
                      <span className="font-semibold text-emerald-800 dark:text-emerald-300">Com IA: </span>
                      {pillar.afterRelief}
                    </p>
                  </article>
                ))}
              </div>

              <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{config.dayHeading}</h3>
                  <Clock className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                </div>
                <ol className="divide-y divide-slate-100 dark:divide-slate-800">
                  {playbook.dayInTheLife.map((moment) => (
                    <li key={moment.time} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                          {moment.time}
                        </span>
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                          {moment.resultLabel}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-slate-700 dark:text-slate-200">Você: </span>
                        {moment.entrepreneurDoing}
                      </p>
                      <p className="text-xs text-slate-800 dark:text-slate-200">
                        <span className="font-medium text-emerald-800 dark:text-emerald-300">IA: </span>
                        {moment.aiEmployeeDid}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}

          {detailTab === 'roi' && (
            <div className="bg-[#0d1526] text-white rounded-2xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-5">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-emerald-400">
                    Simulador conservador de retorno
                  </p>
                  <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-white [text-wrap:balance]">
                    {config.roiHeading}
                  </h3>
                </div>

                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <label
                        htmlFor={`${professionKey}-roi-leads-week`}
                        className="text-slate-200 font-medium"
                      >
                        {playbook.roiDefaults.leadsLabel}
                      </label>
                      <span className="font-mono font-bold tabular-nums text-emerald-300">
                        {roiInput.leadsPerWeek} / semana
                      </span>
                    </div>
                    <input
                      id={`${professionKey}-roi-leads-week`}
                      type="range"
                      min={5}
                      max={120}
                      step={5}
                      value={roiInput.leadsPerWeek}
                      onChange={(e) => updateRoi('leadsPerWeek', Number(e.target.value))}
                      className="w-full accent-emerald-500 cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <label
                        htmlFor={`${professionKey}-roi-avg-ticket`}
                        className="text-slate-200 font-medium"
                      >
                        {playbook.roiDefaults.ticketLabel}
                      </label>
                      <span className="font-mono font-bold tabular-nums text-emerald-300">
                        {formatBRL(roiInput.avgTicket)}
                      </span>
                    </div>
                    <input
                      id={`${professionKey}-roi-avg-ticket`}
                      type="range"
                      min={500}
                      max={15000}
                      step={100}
                      value={roiInput.avgTicket}
                      onChange={(e) => updateRoi('avgTicket', Number(e.target.value))}
                      className="w-full accent-emerald-500 cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <label
                        htmlFor={`${professionKey}-roi-missed-pct`}
                        className="text-slate-200 font-medium"
                      >
                        {playbook.roiDefaults.missedLabel}
                      </label>
                      <span className="font-mono font-bold tabular-nums text-emerald-300">
                        {roiInput.missedPercent}%
                      </span>
                    </div>
                    <input
                      id={`${professionKey}-roi-missed-pct`}
                      type="range"
                      min={10}
                      max={65}
                      step={5}
                      value={roiInput.missedPercent}
                      onChange={(e) => updateRoi('missedPercent', Number(e.target.value))}
                      className="w-full accent-emerald-500 cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 bg-white/5 border border-white/15 rounded-2xl p-6 space-y-5">
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                    <p className="text-xs text-slate-300">Tempo devolvido</p>
                    <p
                      data-testid={`${professionKey}-roi-hours-freed`}
                      className="mt-1 text-2xl font-bold font-mono tabular-nums text-white"
                    >
                      {impact.hoursFreedPerWeek}h / sem
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                    <p className="text-xs text-slate-300">
                      Novos {playbook.roiDefaults.clientPlural}
                    </p>
                    <p
                      data-testid={`${professionKey}-roi-clients-recovered`}
                      className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-300"
                    >
                      +{impact.recoveredClientsPerMonth} / mês
                    </p>
                  </div>
                </div>

                <div className="p-5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 space-y-1">
                  <p className="text-xs font-medium text-emerald-200">
                    Potencial mensal recuperado
                  </p>
                  <p
                    data-testid={`${professionKey}-roi-monthly-revenue`}
                    className="text-3xl font-extrabold font-mono tabular-nums text-white"
                  >
                    {formatBRL(impact.estimatedMonthlyRevenueRecovered)}
                    <span className="text-sm font-normal text-emerald-200"> / mês</span>
                  </p>
                  <p className="text-xs text-emerald-200/90 font-mono tabular-nums">
                    Em 12 meses: {formatBRL(impact.estimatedAnnualImpact)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onSelectProfessionNiche(playbook.nicheId, playbook.sampleCompanyName)
                  }
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-xl transition-colors cursor-pointer"
                >
                  {playbook.primaryCtaLabel}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function LandingLawyersSection({ onSelectProfessionNiche }: ProfessionSectionProps) {
  return (
    <DedicatedProfessionSpotlight
      professionKey="advogados"
      onSelectProfessionNiche={onSelectProfessionNiche}
    />
  );
}

export function LandingDentistsSection({ onSelectProfessionNiche }: ProfessionSectionProps) {
  return (
    <DedicatedProfessionSpotlight
      professionKey="dentistas"
      onSelectProfessionNiche={onSelectProfessionNiche}
    />
  );
}
