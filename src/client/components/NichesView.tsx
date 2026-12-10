import { useMemo, useState } from 'react';
import { Check, Scale, Search, ShieldCheck, Smile } from 'lucide-react';
import type { NicheCatalogItem } from '../api';
import { PROFESSION_PLAYBOOKS } from '../../shared/professionPlaybooks';
import lawyerPhoto from '../../assets/images/lawyer_entrepreneur_office_1796939509834.jpg';
import dentistPhoto from '../../assets/images/dentist_entrepreneur_clinic_1796939513911.jpg';

interface NichesViewProps {
  niches: NicheCatalogItem[];
  activeNicheId: string;
  currentCompanyName: string;
  onApplyNiche: (payload: {
    nicheId: string;
    loadDemoData: boolean;
    companyName?: string;
  }) => Promise<void>;
}

export function NichesView({
  niches,
  activeNicheId,
  currentCompanyName,
  onApplyNiche,
}: NichesViewProps) {
  const [search, setSearch] = useState('');
  const [sectorFilter, setSectorFilter] = useState<string>('todos');
  const [loadDemoData, setLoadDemoData] = useState(true);
  const [companyName, setCompanyName] = useState(currentCompanyName);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const sectors = useMemo(
    () => ['todos', ...Array.from(new Set(niches.map((n) => n.sector)))],
    [niches],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return niches.filter((n) => {
      if (sectorFilter !== 'todos' && n.sector !== sectorFilter) return false;
      if (!q) return true;
      return (
        n.name.toLowerCase().includes(q) ||
        n.sector.toLowerCase().includes(q) ||
        n.tagline.toLowerCase().includes(q) ||
        n.categories.some((c) => c.label.toLowerCase().includes(q))
      );
    });
  }, [niches, search, sectorFilter]);

  const handleActivate = async (niche: NicheCatalogItem) => {
    setApplyingId(niche.id);
    setFeedback(null);
    try {
      const nextBrand =
        companyName.trim() && companyName.trim() !== currentCompanyName
          ? companyName.trim()
          : niche.name;
      await onApplyNiche({
        nicheId: niche.id,
        loadDemoData,
        companyName: nextBrand,
      });
      setCompanyName(nextBrand);
      setFeedback(`Ambiente "${niche.name}" ativado com funil, categorias e prompt IA pré-configurados.`);
    } finally {
      setApplyingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Dedicated Section Exclusively for Lawyers */}
      {(() => {
        const playbook = PROFESSION_PLAYBOOKS.advogados;
        const matchedNiche = niches.find((n) => n.id === playbook.nicheId);
        const isActive = activeNicheId === playbook.nicheId;
        const isBusy = applyingId === playbook.nicheId;
        return (
          <section
            aria-label="Ambiente exclusivo para Advogados"
            className={`bg-white border rounded-xl overflow-hidden flex flex-col sm:flex-row items-stretch ${
              isActive ? 'border-emerald-600 ring-1 ring-emerald-600/20' : 'border-slate-200'
            }`}
          >
            <div className="sm:w-52 h-44 sm:h-auto shrink-0 bg-slate-900">
              <img
                src={lawyerPhoto}
                alt={playbook.tabLabel}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 flex-1 flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                    <Scale className="w-3.5 h-3.5" />
                    Exclusivo para Escritórios de Advocacia · OAB
                  </span>
                  {isActive && <span className="font-semibold text-emerald-700">Ativo</span>}
                </div>
                <h2 className="text-sm font-bold text-slate-900 leading-snug">
                  {playbook.headline}
                </h2>
                <p className="text-xs text-slate-600 flex items-start gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                  <span>{playbook.ethicsNote}</span>
                </p>
                <p className="text-[11px] text-slate-500 pt-1">
                  Equipe jurídica pronta:{' '}
                  {playbook.specializedTeam.map((t) => t.name.split('·')[0].trim()).join(' → ')}
                </p>
              </div>
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 whitespace-nowrap">
                  3 Agentes Jurídicos + Modelos de Petições
                </span>
                {matchedNiche && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleActivate(matchedNiche)}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    {isBusy
                      ? 'Ativando...'
                      : isActive
                        ? 'Reaplicar equipe jurídica IA'
                        : 'Ativar Escritório Jurídico IA'}
                  </button>
                )}
              </div>
            </div>
          </section>
        );
      })()}

      {/* Dedicated Section Exclusively for Dentists */}
      {(() => {
        const playbook = PROFESSION_PLAYBOOKS.dentistas;
        const matchedNiche = niches.find((n) => n.id === playbook.nicheId);
        const isActive = activeNicheId === playbook.nicheId;
        const isBusy = applyingId === playbook.nicheId;
        return (
          <section
            aria-label="Ambiente exclusivo para Dentistas"
            className={`bg-white border rounded-xl overflow-hidden flex flex-col sm:flex-row items-stretch ${
              isActive ? 'border-emerald-600 ring-1 ring-emerald-600/20' : 'border-slate-200'
            }`}
          >
            <div className="sm:w-52 h-44 sm:h-auto shrink-0 bg-slate-900">
              <img
                src={dentistPhoto}
                alt={playbook.tabLabel}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 flex-1 flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                    <Smile className="w-3.5 h-3.5" />
                    Exclusivo para Clínicas Odontológicas · CRO
                  </span>
                  {isActive && <span className="font-semibold text-emerald-700">Ativo</span>}
                </div>
                <h2 className="text-sm font-bold text-slate-900 leading-snug">
                  {playbook.headline}
                </h2>
                <p className="text-xs text-slate-600 flex items-start gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                  <span>{playbook.ethicsNote}</span>
                </p>
                <p className="text-[11px] text-slate-500 pt-1">
                  Equipe odontológica pronta:{' '}
                  {playbook.specializedTeam.map((t) => t.name.split('·')[0].trim()).join(' → ')}
                </p>
              </div>
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 whitespace-nowrap">
                  3 Agentes Odontológicos + Confirmação Anti-Falta
                </span>
                {matchedNiche && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleActivate(matchedNiche)}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    {isBusy
                      ? 'Ativando...'
                      : isActive
                        ? 'Reaplicar equipe odontológica IA'
                        : 'Ativar Clínica Odontológica IA'}
                  </button>
                )}
              </div>
            </div>
          </section>
        );
      })()}

      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">
              Ambientes pré-configurados por nicho ({niches.length} segmentos)
            </h2>
            <p className="text-xs text-slate-500 max-w-2xl">
              Selecione o segmento da sua empresa para reconfigurar automaticamente etapas do CRM,
              categorias de produtos/serviços, prompt multimodal (texto, áudio e imagem) e gerador
              de propostas em PNG. Suas conexões WhatsApp Baileys permanecem ativas.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
            <div className="space-y-1">
              <label htmlFor="niche-brand" className="block text-xs font-medium text-slate-700">
                Nome da empresa no card e IA
              </label>
              <input
                id="niche-brand"
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Ex: Clínica OdontoPrime"
                className="w-full sm:w-56 px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="niche-search" className="sr-only">
                Buscar nicho ou segmento
              </label>
              <input
                id="niche-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar nicho ou serviço..."
                className="w-full sm:w-60 pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
        </div>

        <div className="space-y-3 pt-3 border-t border-slate-200">
          <div
            className="flex flex-nowrap sm:flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg max-w-full overflow-x-auto"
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

          <div className="flex items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={loadDemoData}
                onChange={(e) => setLoadDemoData(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              Carregar leads e faturas de exemplo ao trocar ambiente
            </label>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {filtered.length} de {niches.length} ambientes
            </span>
          </div>
        </div>

        {feedback && (
          <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <Check className="w-4 h-4 shrink-0" />
            {feedback}
          </p>
        )}
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((niche) => {
          const isActive = niche.id === activeNicheId;
          const isBusy = applyingId === niche.id;
          return (
            <article
              key={niche.id}
              className={`bg-white rounded-lg p-5 flex flex-col justify-between gap-4 border ${
                isActive ? 'border-emerald-600 ring-1 ring-emerald-600/20' : 'border-slate-200'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500">
                      {niche.sector} · {niche.calculatorMode === 'consorcio' ? 'Simulador crédito' : 'Orçamento comercial'}
                    </p>
                    <h3 className="mt-0.5 text-base font-semibold text-slate-900">{niche.name}</h3>
                  </div>
                  {isActive && (
                    <span className="text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
                      Ambiente ativo
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">{niche.tagline}</p>

                <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
                  <p className="text-slate-500">
                    <span className="font-medium text-slate-700">Categorias:</span>{' '}
                    {niche.categories.map((c) => c.label).join(' · ')}
                  </p>
                  <p className="text-slate-500">
                    <span className="font-medium text-slate-700">Funil CRM:</span>{' '}
                    {Object.values(niche.stageLabels).join(' → ')}
                  </p>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
                <span className="text-xs text-slate-500">Áudio + Imagem + Texto IA</span>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleActivate(niche)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                      : 'bg-emerald-700 text-white hover:bg-emerald-800'
                  }`}
                >
                  {isBusy ? 'Ativando...' : isActive ? 'Reaplicar ambiente' : 'Ativar ambiente'}
                </button>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
