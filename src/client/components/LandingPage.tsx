import { useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, Check, CheckCircle2, Layers, Mic, ShieldCheck, Smartphone } from 'lucide-react';
import heroWorkspaceImg from '../../assets/images/hero_zapsaas_workspace_1796859527754.jpg';
import featureMultimodalImg from '../../assets/images/feature_multimodal_audio_1796859527626.jpg';
import type { NicheCatalogItem } from '../api';
import { formatBRL } from '../../shared/consortium';
import { PLAN_LIST, PLAN_SPECS, type PlanId } from '../../shared/tenants';
import type { TenantKnowledgeInput } from '../../shared/tenantKnowledge';
import {
  CompanyIntelligenceFields,
  createEmptyCompanyIntelligenceDraft,
  draftToCompanyProfileInput,
} from './CompanyIntelligenceFields';

interface LandingPageProps {
  niches: NicheCatalogItem[];
  activeTenantName?: string;
  onProvisionTenant: (payload: {
    companyName: string;
    ownerName: string;
    ownerEmail: string;
    ownerPhone: string;
    nicheId: string;
    planId: PlanId;
    companyProfile?: TenantKnowledgeInput;
    runInitialScan?: boolean;
  }) => Promise<void>;
  onOpenWorkspace: () => void;
  onOpenSuperAdmin: () => void;
}

export function LandingPage({
  niches,
  activeTenantName,
  onProvisionTenant,
  onOpenWorkspace,
  onOpenSuperAdmin,
}: LandingPageProps) {
  const [sectorFilter, setSectorFilter] = useState<string>('todos');
  const [selectedNicheId, setSelectedNicheId] = useState<string>(niches[0]?.id ?? 'consorcio');
  const [planId, setPlanId] = useState<PlanId>('trial');
  const [companyName, setCompanyName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [companyDraft, setCompanyDraft] = useState(() => createEmptyCompanyIntelligenceDraft());
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [featureImgFailed, setFeatureImgFailed] = useState(false);

  const sectors = useMemo(() => {
    const unique = Array.from(new Set(niches.map((n) => n.sector)));
    return ['todos', ...unique];
  }, [niches]);

  const filteredNiches = useMemo(() => {
    if (sectorFilter === 'todos') return niches;
    return niches.filter((n) => n.sector === sectorFilter);
  }, [niches, sectorFilter]);

  const selectedNiche = useMemo(
    () => niches.find((n) => n.id === selectedNicheId) ?? niches[0] ?? null,
    [niches, selectedNicheId],
  );

  const scrollToProvisioner = (presetPlan?: PlanId) => {
    if (presetPlan) setPlanId(presetPlan);
    const el = document.getElementById('iniciar-tenant');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (companyName.trim().length < 2) {
      setFormError('Informe o nome da sua empresa para criar o ambiente.');
      return;
    }
    if (ownerName.trim().length < 2) {
      setFormError('Informe o nome do responsável pelo tenant.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail.trim())) {
      setFormError('Informe um e-mail corporativo válido.');
      return;
    }
    if (ownerPhone.replace(/\D/g, '').length < 10) {
      setFormError('Informe um WhatsApp com DDD válido (ex: 11 99999-8888).');
      return;
    }

    setSubmitting(true);
    try {
      await onProvisionTenant({
        companyName: companyName.trim(),
        ownerName: ownerName.trim(),
        ownerEmail: ownerEmail.trim(),
        ownerPhone: ownerPhone.trim(),
        nicheId: selectedNiche?.id ?? 'consorcio',
        planId,
        companyProfile: draftToCompanyProfileInput(companyDraft),
        runInitialScan: companyDraft.runInitialScan,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível criar o tenant.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          <a
            href="#topo"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            ZapSaaSPro
          </a>

          <nav
            aria-label="Navegação da página inicial"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#iniciar-tenant"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Nichos
            </a>
            <a
              href="#como-funciona"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Recursos
            </a>
            <a
              href="#planos"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Planos
            </a>
            <button
              type="button"
              onClick={onOpenSuperAdmin}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Super Admin
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => scrollToProvisioner()}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Iniciar Tenant
            </button>
          </div>
        </div>
      </header>

      <main id="topo">
        {/* Section 1: Hero */}
        <section className="bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20 space-y-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-between space-y-8">
                <div className="space-y-5">
                  <p className="text-xs font-medium text-slate-500">
                    WhatsApp Baileys Multi-Device · Áudio PTT · Visão de Imagens · 10 Nichos Prontos
                  </p>
                  <h1 className="text-[clamp(2.2rem,3.8vw,3.35rem)] font-bold tracking-tight text-slate-900 leading-[1.08]">
                    Atendimento comercial no WhatsApp com voz, visão e CRM pronto para o seu nicho.
                  </h1>
                  <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                    Escolha o segmento da sua operação para iniciar um tenant completo em segundos:
                    funil comercial, assistente multimodal que ouve áudios e analisa fotos, cards PNG
                    de proposta e cobrança PIX integrados ao seu número real do WhatsApp.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      onClick={() => scrollToProvisioner()}
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Escolher nicho e criar tenant
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={onOpenWorkspace}
                      className="px-4 py-3 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Abrir painel{activeTenantName ? ` (${activeTenantName})` : ''}
                    </button>
                  </div>
                  <p className="text-xs text-slate-500">
                    Precisa gerenciar clientes, chaves de licença e telemetria?{' '}
                    <button
                      type="button"
                      onClick={onOpenSuperAdmin}
                      className="text-emerald-700 font-medium hover:underline cursor-pointer"
                    >
                      Acessar Console Super Admin
                    </button>
                  </p>
                </div>
              </div>

              <div className="lg:col-span-6 flex">
                {!heroImgFailed ? (
                  <img
                    src={heroWorkspaceImg}
                    alt="Mesa comercial moderna com painel ZapSaaSPro de CRM e atendimento WhatsApp"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-72 sm:h-96 lg:h-full object-cover rounded-xl border border-slate-200"
                  />
                ) : (
                  <div className="w-full min-h-[320px] rounded-xl border border-slate-200 bg-slate-100 flex flex-col items-center justify-center p-8 text-center">
                    <Smartphone className="w-8 h-8 text-emerald-700 mb-3" />
                    <p className="text-sm font-semibold text-slate-900">ZapSaaSPro Multi-Tenant</p>
                    <p className="text-xs text-slate-500 mt-1">
                      CRM, WhatsApp Baileys, Áudio PTT e Propostas PNG em um único painel
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Quantitative proof strip below the split */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 pt-8 border-t border-slate-200">
              <div>
                <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                  {niches.length} segmentos
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Ambientes pré-configurados com funil, categorias e prompt IA
                </p>
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">&lt; 60 s</p>
                <p className="mt-1 text-xs text-slate-600">
                  Provisionamento do tenant com chave de licença e ambiente pronto
                </p>
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">3 mídias</p>
                <p className="mt-1 text-xs text-slate-600">
                  Texto, transcrição/envio de áudio PTT e leitura/envio de imagens PNG
                </p>
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">Multi-sessão</p>
                <p className="mt-1 text-xs text-slate-600">
                  Pareamento via QR Code oficial ou código de 8 dígitos por tenant
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Interactive 10-Niche Selector & Tenant Provisioner */}
        <section id="iniciar-tenant" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-8">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-medium text-emerald-700">01. Escolha seu nicho e inicie agora</p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Selecione o ambiente pré-configurado do seu segmento
            </h2>
            <p className="text-sm text-slate-600">
              Ao escolher seu nicho, o ZapSaaSPro cria seu tenant isolado com etapas de CRM,
              respostas rápidas, simulador de propostas e chave de licença ativa.
            </p>
          </div>

          <div
            className="flex flex-nowrap sm:flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg max-w-full overflow-x-auto"
            role="tablist"
            aria-label="Filtrar nichos por setor"
          >
            {sectors.map((sec) => (
              <button
                key={sec}
                type="button"
                role="tab"
                aria-selected={sectorFilter === sec}
                onClick={() => setSectorFilter(sec)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sectorFilter === sec
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {sec === 'todos' ? 'Todos os setores' : sec}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left: 10 Niche Selection Cards */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {filteredNiches.map((niche) => {
                const isSelected = selectedNiche?.id === niche.id;
                return (
                  <button
                    key={niche.id}
                    type="button"
                    onClick={() => setSelectedNicheId(niche.id)}
                    aria-pressed={isSelected}
                    className={`text-left bg-white border rounded-lg p-5 space-y-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-emerald-700 ring-1 ring-emerald-700 bg-emerald-50/20'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span>
                        {niche.sector} ·{' '}
                        {niche.calculatorMode === 'consorcio' ? 'Simulador crédito' : 'Orçamento comercial'}
                      </span>
                      {isSelected && (
                        <span className="text-emerald-700 font-semibold inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          Selecionado
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">{niche.name}</h3>
                      <p className="mt-1 text-xs text-slate-600 leading-relaxed">{niche.tagline}</p>
                    </div>

                    <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
                      <span className="font-medium text-slate-700">Funil: </span>
                      {Object.values(niche.stageLabels).join(' → ')}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Right: Tenant Provisioning Form */}
            <div className="lg:col-span-5 lg:sticky lg:top-24 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="space-y-1 pb-4 border-b border-slate-200">
                <p className="text-xs text-slate-500">Ambiente selecionado para o seu tenant</p>
                <h3 className="text-lg font-semibold text-slate-900">
                  {selectedNiche?.name ?? 'Selecione um nicho'}
                </h3>
                {selectedNiche && (
                  <p className="text-xs text-slate-600">
                    Categorias incluídas: {selectedNiche.categories.map((c) => c.label).join(' · ')}
                  </p>
                )}
              </div>

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
                <div className="space-y-1.5">
                  <label htmlFor="signup-company" className="block text-xs font-medium text-slate-700">
                    Nome da empresa
                  </label>
                  <input
                    id="signup-company"
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder={
                      selectedNiche ? `Ex: ${selectedNiche.name.split('&')[0]?.trim()} Prime` : 'Ex: Clínica Sorriso'
                    }
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="signup-owner" className="block text-xs font-medium text-slate-700">
                      Responsável
                    </label>
                    <input
                      id="signup-owner"
                      type="text"
                      required
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="Seu nome completo"
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="signup-phone" className="block text-xs font-medium text-slate-700">
                      WhatsApp comercial
                    </label>
                    <input
                      id="signup-phone"
                      type="tel"
                      required
                      value={ownerPhone}
                      onChange={(e) => setOwnerPhone(e.target.value)}
                      placeholder="(11) 99999-8888"
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="signup-email" className="block text-xs font-medium text-slate-700">
                    E-mail corporativo
                  </label>
                  <input
                    id="signup-email"
                    type="email"
                    required
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder="contato@suaempresa.com.br"
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="signup-plan" className="block text-xs font-medium text-slate-700">
                    Licença inicial
                  </label>
                  <select
                    id="signup-plan"
                    value={planId}
                    onChange={(e) => setPlanId(e.target.value as PlanId)}
                    className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="trial">Trial 14 dias — R$ 0 (300 msgs, 1 WhatsApp)</option>
                    <option value="starter">Starter — R$ 197/mês (2.500 msgs, 1 WhatsApp)</option>
                    <option value="pro">Pro — R$ 497/mês (15.000 msgs, 5 WhatsApps)</option>
                    <option value="enterprise">Enterprise — R$ 1.290/mês (80.000 msgs, 20 WhatsApps)</option>
                  </select>
                </div>

                <CompanyIntelligenceFields
                  idPrefix="landing-signup"
                  value={companyDraft}
                  onChange={setCompanyDraft}
                  compact
                  narrow
                />

                {formError && (
                  <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {submitting
                    ? 'Provisionando e varrendo fontes da empresa...'
                    : 'Criar e acessar meu tenant'}
                  <ArrowRight className="w-4 h-4" />
                </button>

                <p className="text-xs text-slate-500">
                  Licença gerada na hora ({PLAN_SPECS[planId].maxSessions} sessão(ões) Baileys ·{' '}
                  {PLAN_SPECS[planId].monthlyMessagesLimit.toLocaleString('pt-BR')} msgs/mês).
                </p>
              </form>
            </div>
          </div>
        </section>

        {/* Section 3: Capabilities Asymmetric Bento */}
        <section id="como-funciona" className="bg-white border-y border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-10">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-medium text-emerald-700">02. Arquitetura pronta para produção</p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Tudo o que uma operação comercial precisa para vender pelo WhatsApp
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-7 bg-slate-50 border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-2">
                  <p className="text-xs font-medium text-slate-500">01. Atendimento multimodal nativo</p>
                  <h3 className="text-xl font-semibold text-slate-900">
                    Entende áudios, analisa imagens e responde em voz natural (PTT)
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Quando o cliente envia um áudio ou foto de documento, exame, conta de luz ou
                    veículo, a IA transcreve, interpreta a imagem e responde no tom do seu nicho —
                    podendo devolver um áudio PTT pronto no WhatsApp ou um card PNG com a proposta.
                  </p>
                </div>

                {!featureImgFailed ? (
                  <img
                    src={featureMultimodalImg}
                    alt="Smartphone exibindo mensagem de voz e proposta comercial gerada no WhatsApp"
                    referrerPolicy="no-referrer"
                    onError={() => setFeatureImgFailed(true)}
                    className="w-full h-64 sm:h-72 object-cover rounded-lg border border-slate-200"
                  />
                ) : (
                  <div className="w-full h-60 rounded-lg border border-slate-200 bg-white flex items-center justify-center">
                    <Mic className="w-7 h-7 text-emerald-700" />
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 flex flex-col gap-6">
                <article className="flex-1 bg-white border border-slate-200 rounded-xl p-6 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>02. Motor real sem navegador</span>
                    <Smartphone className="w-4 h-4 text-emerald-700" />
                  </div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Baileys Multi-Device com QR Code e código de 8 dígitos
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Conecte múltiplos números de WhatsApp por tenant com baixo consumo de memória,
                    reconexão automática e pausa instantânea da IA quando um vendedor humano assume.
                  </p>
                </article>

                <article className="flex-1 bg-white border border-slate-200 rounded-xl p-6 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>03. Propostas visuais e cobrança</span>
                    <Layers className="w-4 h-4 text-emerald-700" />
                  </div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Simulador, Card PNG com sua marca e Fatura PIX pública
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Gere propostas comerciais ou simulações de consórcio em imagem PNG de alta
                    nitidez e envie links públicos de cobrança com QR Code PIX e linha digitável.
                  </p>
                </article>

                <article className="flex-1 bg-white border border-slate-200 rounded-xl p-6 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>04. Governança SaaS</span>
                    <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  </div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Gestão de licenças, carência e telemetria por tenant
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Controle planos, validade, horas de carência, suspensão imediata, consumo de
                    mensagens, áudios, imagens e heartbeats de cada empresa em tempo real.
                  </p>
                </article>
              </div>
            </div>
          </div>
        </section>

        {/* Section 4: Pricing Tiers with Concrete Limits */}
        <section id="planos" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-medium text-emerald-700">03. Planos e cotas transparentes</p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Comece no Trial gratuito de 14 dias e escale conforme seu volume
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              Todos os planos incluem os 10 nichos pré-configurados e telemetria.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {PLAN_LIST.map((plan) => (
              <article
                key={plan.id}
                className={`bg-white rounded-xl p-6 flex flex-col justify-between gap-6 border ${
                  plan.recommended ? 'border-emerald-700 ring-1 ring-emerald-700' : 'border-slate-200'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-slate-900">{plan.name}</h3>
                    {plan.recommended && (
                      <span className="text-xs font-semibold text-emerald-700">Mais escolhido</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">{plan.audience}</p>
                  <div className="pt-2 border-t border-slate-100">
                    <span className="text-3xl font-bold text-slate-900 font-mono tabular-nums">
                      {formatBRL(plan.monthlyPriceBRL)}
                    </span>
                    <span className="text-xs text-slate-500"> / mês</span>
                  </div>

                  <dl className="grid grid-cols-2 gap-3 pt-2 text-xs">
                    <div className="bg-slate-50 rounded-md p-2.5">
                      <dt className="text-slate-500">Sessões WhatsApp</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900 font-mono tabular-nums">
                        Até {plan.maxSessions}
                      </dd>
                    </div>
                    <div className="bg-slate-50 rounded-md p-2.5">
                      <dt className="text-slate-500">Mensagens / mês</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900 font-mono tabular-nums">
                        {plan.monthlyMessagesLimit.toLocaleString('pt-BR')}
                      </dd>
                    </div>
                    <div className="bg-slate-50 rounded-md p-2.5">
                      <dt className="text-slate-500">Áudios PTT / mês</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900 font-mono tabular-nums">
                        {plan.monthlyAudioLimit.toLocaleString('pt-BR')}
                      </dd>
                    </div>
                    <div className="bg-slate-50 rounded-md p-2.5">
                      <dt className="text-slate-500">Cards PNG / mês</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900 font-mono tabular-nums">
                        {plan.monthlyCardsLimit.toLocaleString('pt-BR')}
                      </dd>
                    </div>
                  </dl>

                  <ul className="space-y-2 pt-2 text-xs text-slate-700">
                    {plan.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => scrollToProvisioner(plan.id)}
                  className={`w-full py-2.5 px-4 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    plan.recommended
                      ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  Iniciar com {plan.name}
                </button>
              </article>
            ))}
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="bg-white border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-slate-900">ZapSaaSPro</span>
            <span aria-hidden="true">·</span>
            <span>Plataforma Multi-Tenant de WhatsApp IA & CRM</span>
          </div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={onOpenWorkspace}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              Painel do Tenant
            </button>
            <button
              type="button"
              onClick={onOpenSuperAdmin}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              Licenças & Telemetria
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
