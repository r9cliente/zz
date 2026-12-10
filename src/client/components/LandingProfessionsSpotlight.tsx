import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarCheck,
  Clock,
  FileText,
  Scale,
  ShieldCheck,
  Smile,
  Users,
} from 'lucide-react';
import { formatBRL } from '../../shared/consortium';
import {
  PROFESSION_PLAYBOOKS,
  computeProfessionImpact,
  type ProfessionKey,
} from '../../shared/professionPlaybooks';
import lawyerPhoto from '../../assets/images/lawyer_entrepreneur_office_1796939509834.jpg';
import dentistPhoto from '../../assets/images/dentist_entrepreneur_clinic_1796939513911.jpg';

export interface ProfessionSectionProps {
  onSelectProfessionNiche: (nicheId: 'advocacia' | 'clinica', sampleCompany: string) => void;
}

type DetailTab = 'conversas' | 'rotina' | 'roi';

interface DedicatedProfessionConfig {
  key: ProfessionKey;
  sectionId: 'advogados' | 'dentistas';
  sectionBgClass: string;
  badgeText: string;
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

const DEDICATED_CONFIGS: Record<ProfessionKey, DedicatedProfessionConfig> = {
  advogados: {
    key: 'advogados',
    sectionId: 'advogados',
    sectionBgClass: 'bg-slate-50/80 border-y border-slate-200/80',
    badgeText: 'Exclusivo para Escritórios de Advocacia · Ética OAB (Provimento 205/2021)',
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
    sectionBgClass: 'bg-emerald-50/35 border-y border-emerald-200/60',
    badgeText: 'Exclusivo para Clínicas e Consultórios Odontológicos · Ética CRO',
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
};

function DedicatedProfessionSection({
  professionKey,
  onSelectProfessionNiche,
}: {
  professionKey: ProfessionKey;
  onSelectProfessionNiche: (nicheId: 'advocacia' | 'clinica', sampleCompany: string) => void;
}) {
  const config = DEDICATED_CONFIGS[professionKey];
  const playbook = PROFESSION_PLAYBOOKS[professionKey];
  const Icon = professionKey === 'advogados' ? Scale : Smile;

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
          <p className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700">
            <Icon className="w-4 h-4 shrink-0" />
            <span>{config.badgeText}</span>
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 [text-wrap:balance]">
            {config.sectionTitle}
          </h2>
          <p className="text-base text-slate-600 leading-relaxed">
            {config.sectionSubtitle}
          </p>
        </div>

        {/* 1. Editorial Split (Value Prop + Dedicated Photography & Testimonial) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3.5">
              <p className="text-xs font-semibold text-slate-500">
                {professionKey === 'advogados'
                  ? 'Triagem Jurídica, Documentos & Agenda 24h'
                  : 'Recepção Humanizada, Avaliações & Confirmação Anti-Falta'}
              </p>
              <h3 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 leading-tight [text-wrap:balance]">
                {playbook.headline}
              </h3>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                {playbook.subheadline}
              </p>
              <div className="flex items-start gap-2 pt-1 text-xs sm:text-sm text-slate-700">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>{playbook.ethicsNote}</span>
              </div>
            </div>

            <div className="space-y-5 pt-4 border-t border-slate-100">
              <div className="grid grid-cols-3 gap-4">
                {playbook.heroMetrics.map((m) => (
                  <div key={m.label}>
                    <p className="text-xl sm:text-2xl font-bold text-slate-950 font-mono tabular-nums">
                      {m.value}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">{m.label}</p>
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
                <span className="text-xs text-slate-500">
                  14 dias grátis · Equipe de 3 agentes pronta
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-slate-200 min-h-[380px] bg-slate-900">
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
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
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
                      ? 'bg-slate-900 text-white'
                      : 'bg-white text-slate-600 border border-slate-200 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500">{config.templatesFootnote}</p>
          </div>

          {detailTab === 'conversas' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div
                  className="p-4 border-b border-slate-200 flex flex-wrap gap-1.5"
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
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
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

                <div className="p-5 space-y-3 bg-[#f6f5f0]">
                  {activeScenario.messages.map((msg, mIdx) => (
                    <div
                      key={`${activeScenario.id}-${mIdx}`}
                      className={`flex ${msg.sender === 'ia' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[88%] rounded-xl px-4 py-2.5 text-xs sm:text-sm leading-relaxed border ${
                          msg.sender === 'ia'
                            ? 'bg-emerald-50 border-emerald-200 text-slate-900'
                            : 'bg-white border-slate-200 text-slate-800'
                        }`}
                      >
                        {msg.attachmentLabel && (
                          <p className="mb-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800">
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

                <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex items-start gap-2.5 text-xs text-slate-700">
                  <CalendarCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <p>
                    <span className="font-semibold text-slate-900">Ação automática no painel: </span>
                    {activeScenario.crmOutcome}
                  </p>
                </div>
              </div>

              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">{config.teamHeading}</h3>
                  <Users className="w-4 h-4 text-emerald-700 shrink-0" />
                </div>
                <div className="divide-y divide-slate-100">
                  {playbook.specializedTeam.map((member) => (
                    <div key={member.name} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <p className="text-xs font-bold text-slate-900">
                        {member.name}{' '}
                        <span className="font-normal text-slate-500">· {member.role}</span>
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed">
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
                    className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5"
                  >
                    <div className="flex items-baseline gap-2">
                      <span className="text-xs font-bold font-mono text-emerald-700">
                        {pillar.index}.
                      </span>
                      <h4 className="text-sm font-bold text-slate-900">{pillar.title}</h4>
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      <span className="font-semibold text-slate-700">Antes: </span>
                      {pillar.beforePain}
                    </p>
                    <p className="text-xs text-slate-800 leading-relaxed pt-2 border-t border-slate-100">
                      <span className="font-semibold text-emerald-800">Com IA: </span>
                      {pillar.afterRelief}
                    </p>
                  </article>
                ))}
              </div>

              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">{config.dayHeading}</h3>
                  <Clock className="w-4 h-4 text-emerald-700 shrink-0" />
                </div>
                <ol className="divide-y divide-slate-100">
                  {playbook.dayInTheLife.map((moment) => (
                    <li key={moment.time} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-bold tabular-nums text-slate-900">
                          {moment.time}
                        </span>
                        <span className="font-semibold text-emerald-700">
                          {moment.resultLabel}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        <span className="font-medium text-slate-700">Você: </span>
                        {moment.entrepreneurDoing}
                      </p>
                      <p className="text-xs text-slate-800">
                        <span className="font-medium text-emerald-800">IA: </span>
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
    <DedicatedProfessionSection
      professionKey="advogados"
      onSelectProfessionNiche={onSelectProfessionNiche}
    />
  );
}

export function LandingDentistsSection({ onSelectProfessionNiche }: ProfessionSectionProps) {
  return (
    <DedicatedProfessionSection
      professionKey="dentistas"
      onSelectProfessionNiche={onSelectProfessionNiche}
    />
  );
}
