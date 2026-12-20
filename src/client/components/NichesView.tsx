import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Scale,
  Search,
  ShieldCheck,
  Smile,
  X,
} from 'lucide-react';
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
  const [loadDemoData, setLoadDemoData] = useState(false);
  const [companyName, setCompanyName] = useState(currentCompanyName);
  const [companyDirty, setCompanyDirty] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [pendingConfirmNiche, setPendingConfirmNiche] = useState<NicheCatalogItem | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!companyDirty) {
      setCompanyName(currentCompanyName);
    }
  }, [currentCompanyName, companyDirty]);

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

  const executeActivate = async (niche: NicheCatalogItem) => {
    setApplyingId(niche.id);
    setFeedback(null);
    try {
      const nextBrand = companyName.trim() || currentCompanyName || niche.name;
      await onApplyNiche({
        nicheId: niche.id,
        loadDemoData,
        companyName: nextBrand,
      });
      setCompanyName(nextBrand);
      setCompanyDirty(false);
      setFeedback({
        kind: 'success',
        text: `Ambiente "${niche.name}" ativado com funil, categorias e prompt IA pré-configurados.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : `Não foi possível ativar o ambiente "${niche.name}".`,
      });
    } finally {
      setApplyingId(null);
    }
  };

  const requestActivate = (niche: NicheCatalogItem) => {
    if (loadDemoData) {
      setPendingConfirmNiche(niche);
      return;
    }
    void executeActivate(niche);
  };

  const hasActiveFilters = Boolean(search.trim()) || sectorFilter !== 'todos';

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
            className={`bg-white dark:bg-slate-900 border rounded-xl overflow-hidden flex flex-col sm:flex-row items-stretch ${
              isActive
                ? 'border-emerald-600 ring-1 ring-emerald-600/20'
                : 'border-slate-200 dark:border-slate-800'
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
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                    <Scale className="w-3.5 h-3.5" />
                    Exclusivo para Escritórios de Advocacia · OAB
                  </span>
                  {isActive && (
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      Ativo
                    </span>
                  )}
                </div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                  {playbook.headline}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>{playbook.ethicsNote}</span>
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                  Equipe jurídica pronta:{' '}
                  {playbook.specializedTeam.map((t) => t.name.split('·')[0].trim()).join(' → ')}
                </p>
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  3 Agentes Jurídicos + Modelos de Petições
                </span>
                {matchedNiche && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => requestActivate(matchedNiche)}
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
            className={`bg-white dark:bg-slate-900 border rounded-xl overflow-hidden flex flex-col sm:flex-row items-stretch ${
              isActive
                ? 'border-emerald-600 ring-1 ring-emerald-600/20'
                : 'border-slate-200 dark:border-slate-800'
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
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                    <Smile className="w-3.5 h-3.5" />
                    Exclusivo para Clínicas Odontológicas · CRO
                  </span>
                  {isActive && (
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      Ativo
                    </span>
                  )}
                </div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                  {playbook.headline}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>{playbook.ethicsNote}</span>
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                  Equipe odontológica pronta:{' '}
                  {playbook.specializedTeam.map((t) => t.name.split('·')[0].trim()).join(' → ')}
                </p>
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  3 Agentes Odontológicos + Confirmação Anti-Falta
                </span>
                {matchedNiche && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => requestActivate(matchedNiche)}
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

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Ambientes pré-configurados por nicho ({niches.length} segmentos)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl">
              Selecione o segmento da sua empresa para reconfigurar automaticamente etapas do CRM,
              categorias de produtos/serviços, prompt multimodal (texto, áudio e imagem) e gerador
              de propostas em PNG. Suas conexões WhatsApp Baileys permanecem ativas.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
            <div className="space-y-1">
              <label
                htmlFor="niche-brand"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Nome da empresa no card e IA
              </label>
              <input
                id="niche-brand"
                type="text"
                value={companyName}
                onChange={(e) => {
                  setCompanyName(e.target.value);
                  setCompanyDirty(true);
                }}
                placeholder="Ex: Clínica OdontoPrime"
                className="w-full sm:w-56 px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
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
                className="w-full sm:w-60 pl-9 pr-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
        </div>

        <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div
            className="flex flex-nowrap sm:flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg max-w-full overflow-x-auto"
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
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {sec === 'todos' ? 'Todos os setores' : sec}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={loadDemoData}
                onChange={(e) => setLoadDemoData(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-600"
              />
              Carregar leads e faturas de exemplo ao trocar ambiente
            </label>
            <div className="flex items-center gap-3">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setSectorFilter('todos');
                  }}
                  className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Limpar filtros
                </button>
              )}
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {filtered.length} de {niches.length} ambientes
              </span>
            </div>
          </div>
        </div>

        {feedback && (
          <div
            role={feedback.kind === 'error' ? 'alert' : 'status'}
            className={`flex items-center justify-between gap-2 text-xs font-medium rounded-lg px-3.5 py-2.5 border ${
              feedback.kind === 'error'
                ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900'
                : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900'
            }`}
          >
            <span className="flex items-center gap-1.5">
              {feedback.kind === 'error' ? (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              ) : (
                <Check className="w-4 h-4 shrink-0" />
              )}
              {feedback.text}
            </span>
            <button
              type="button"
              aria-label="Fechar aviso"
              onClick={() => setFeedback(null)}
              className="p-0.5 hover:opacity-70 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </section>

      {filtered.length === 0 ? (
        <section className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg p-10 text-center space-y-2">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            Nenhum ambiente encontrado para os filtros aplicados.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setSectorFilter('todos');
            }}
            className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
          >
            Mostrar todos os {niches.length} ambientes
          </button>
        </section>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((niche) => {
            const isActive = niche.id === activeNicheId;
            const isBusy = applyingId === niche.id;
            return (
              <article
                key={niche.id}
                className={`bg-white dark:bg-slate-900 rounded-lg p-5 flex flex-col justify-between gap-4 border ${
                  isActive
                    ? 'border-emerald-600 ring-1 ring-emerald-600/20'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {niche.sector} ·{' '}
                        {niche.calculatorMode === 'consorcio'
                          ? 'Simulador crédito'
                          : 'Orçamento comercial'}
                      </p>
                      <h3 className="mt-0.5 text-base font-semibold text-slate-900 dark:text-slate-100">
                        {niche.name}
                      </h3>
                    </div>
                    {isActive && (
                      <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                        Ambiente ativo
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {niche.tagline}
                  </p>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
                    <p className="text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        Categorias:
                      </span>{' '}
                      {niche.categories.map((c) => c.label).join(' · ')}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        Funil CRM:
                      </span>{' '}
                      {Object.values(niche.stageLabels).join(' → ')}
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Áudio + Imagem + Texto IA
                  </span>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => requestActivate(niche)}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                      isActive
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700'
                        : 'bg-emerald-700 text-white hover:bg-emerald-800'
                    }`}
                  >
                    {isBusy
                      ? 'Ativando...'
                      : isActive
                        ? 'Reaplicar ambiente'
                        : 'Ativar ambiente'}
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Confirmation dialog when loading demo data */}
      {pendingConfirmNiche && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-niche-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-[2px] app-backdrop-enter"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg max-w-md w-full p-6 space-y-4 shadow-2xl app-modal-enter">
            <h3
              id="confirm-niche-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Confirmar troca de ambiente com dados de exemplo
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Você está com a opção de carregar leads e faturas de exemplo marcada. Ao ativar{' '}
              <strong>"{pendingConfirmNiche.name}"</strong>, os dados de exemplo serão aplicados no
              painel atual. O nome da empresa será mantido como{' '}
              <strong>"{companyName.trim() || currentCompanyName}"</strong>.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setPendingConfirmNiche(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const niche = pendingConfirmNiche;
                  setPendingConfirmNiche(null);
                  void executeActivate(niche);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                Confirmar ativação
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
