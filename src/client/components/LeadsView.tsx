import { useEffect, useMemo, useRef, useState } from 'react';
import { GreenMascot } from './BrandMascots';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Kanban,
  List,
  MessageSquare,
  Pause,
  Play,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  computePipelineMetrics,
  filterLeads,
  formatBRL,
  type Invoice,
  type Lead,
  type LeadStage,
} from '../../shared/consortium';
import {
  buildKanbanColumns,
  countLeadsByQuickStatus,
  exportLeadsToCsv,
  getAdjacentStage,
  isLeadLost,
  matchesQuickStatusFilter,
  type CrmQuickStatusFilter,
} from '../../shared/crm';
import type { NichePreset } from '../../shared/niches';
import { CrmFunnelCharts } from './CrmFunnelCharts';
import { LeadDetailDrawer } from './LeadDetailDrawer';

interface LeadsViewProps {
  activeNiche: NichePreset;
  leads: Lead[];
  invoices: Invoice[];
  onOpenNewLeadModal: () => void;
  onSelectConversation: (leadId: string) => void;
  onStageChange: (leadId: string, stage: LeadStage) => Promise<void>;
  onToggleAi: (leadId: string, paused: boolean) => Promise<void>;
  onUpdateLead: (
    leadId: string,
    patch: Partial<{
      name: string;
      phone: string;
      category: string;
      stage: LeadStage;
      aiPaused: boolean;
      notes: string;
      creditAmount: number;
      termMonths: number;
      tags: string[];
    }>,
  ) => Promise<void>;
  onCreateQuickInvoice: (payload: {
    leadId: string;
    customerName: string;
    description: string;
    amount: number;
    dueDate: string;
  }) => Promise<void>;
  onDeleteLead: (leadId: string) => Promise<void>;
}

type CrmDisplayMode = 'kanban' | 'lista';

export function LeadsView({
  activeNiche,
  leads,
  invoices,
  onOpenNewLeadModal,
  onSelectConversation,
  onStageChange,
  onToggleAi,
  onUpdateLead,
  onCreateQuickInvoice,
  onDeleteLead,
}: LeadsViewProps) {
  const [displayMode, setDisplayMode] = useState<CrmDisplayMode>('kanban');
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<LeadStage | 'todos'>('todos');
  const [quickStatusFilter, setQuickStatusFilter] = useState<CrmQuickStatusFilter>('todos');
  const [categoryFilter, setCategoryFilter] = useState<string>('todas');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [draggingLeadId, setDraggingLeadId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<LeadStage | null>(null);
  const [recentlyMovedLeadId, setRecentlyMovedLeadId] = useState<string | null>(null);
  const movedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (movedTimerRef.current !== null) {
        window.clearTimeout(movedTimerRef.current);
      }
    };
  }, []);

  const categoryLabelMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const cat of activeNiche.categories) {
      map[cat.id] = cat.label;
    }
    return map;
  }, [activeNiche]);

  const metrics = useMemo(() => computePipelineMetrics(leads, invoices), [leads, invoices]);
  const baseSearchedLeads = useMemo(
    () => filterLeads(leads, search, 'todos', categoryFilter),
    [leads, search, categoryFilter],
  );
  const quickStatusCounts = useMemo(
    () => countLeadsByQuickStatus(baseSearchedLeads),
    [baseSearchedLeads],
  );
  const filteredLeads = useMemo(
    () =>
      filterLeads(leads, search, stageFilter, categoryFilter).filter((lead) =>
        matchesQuickStatusFilter(lead, quickStatusFilter),
      ),
    [leads, search, stageFilter, categoryFilter, quickStatusFilter],
  );
  const kanbanLeads = useMemo(
    () =>
      baseSearchedLeads.filter((lead) => matchesQuickStatusFilter(lead, quickStatusFilter)),
    [baseSearchedLeads, quickStatusFilter],
  );
  const kanbanColumns = useMemo(
    () => buildKanbanColumns(kanbanLeads, activeNiche.stageLabels),
    [kanbanLeads, activeNiche.stageLabels],
  );

  const selectedLead = useMemo(
    () => (selectedLeadId ? leads.find((l) => l.id === selectedLeadId) ?? null : null),
    [leads, selectedLeadId],
  );

  const selectedLeadInvoices = useMemo(() => {
    if (!selectedLead) return [];
    return invoices.filter(
      (inv) =>
        inv.leadId === selectedLead.id ||
        inv.customerName.trim().toLowerCase() === selectedLead.name.trim().toLowerCase(),
    );
  }, [invoices, selectedLead]);

  const handleStage = async (leadId: string, stage: LeadStage) => {
    setBusyId(leadId);
    setRecentlyMovedLeadId(leadId);
    if (movedTimerRef.current !== null) {
      window.clearTimeout(movedTimerRef.current);
    }
    try {
      await onStageChange(leadId, stage);
      movedTimerRef.current = window.setTimeout(() => {
        setRecentlyMovedLeadId((current) => (current === leadId ? null : current));
        movedTimerRef.current = null;
      }, 650);
    } catch (err) {
      setRecentlyMovedLeadId((current) => (current === leadId ? null : current));
      throw err;
    } finally {
      setBusyId(null);
    }
  };

  const handleAiToggle = async (lead: Lead) => {
    setBusyId(lead.id);
    try {
      await onToggleAi(lead.id, !lead.aiPaused);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (leadId: string) => {
    setBusyId(leadId);
    try {
      await onDeleteLead(leadId);
      if (selectedLeadId === leadId) setSelectedLeadId(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = () => {
    const source = displayMode === 'kanban' ? kanbanLeads : filteredLeads;
    const csv = exportLeadsToCsv(source, activeNiche.stageLabels, categoryLabelMap);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `crm-leads-${activeNiche.id}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleDropOnStage = (targetStage: LeadStage) => {
    const leadId = draggingLeadId;
    setDraggingLeadId(null);
    setDragOverStage(null);
    if (!leadId) return;
    const lead = leads.find((l) => l.id === leadId);
    if (!lead || lead.stage === targetStage) return;
    void handleStage(leadId, targetStage);
  };

  return (
    <div className="space-y-6">
      <section aria-label="Indicadores comerciais" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-3 crm-card-enter crm-enter-delay-0">
          <div>
            <p className="text-xs font-medium text-slate-500">Pipeline em negociação</p>
            <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {formatBRL(metrics.pipelineCreditVolume)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {metrics.totalLeads} contatos · {metrics.activeAiCount} com IA ativa
            </p>
          </div>
          <GreenMascot size={32} status="respondendo" interactive={false} className="shrink-0" />
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 crm-card-enter crm-enter-delay-1">
          <p className="text-xs font-medium text-slate-500">Vendas / Fechamentos</p>
          <p className="mt-2 text-2xl font-semibold text-emerald-700 font-mono tabular-nums">
            {formatBRL(metrics.closedCreditVolume)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Ambiente {activeNiche.name}</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 crm-card-enter crm-enter-delay-2">
          <p className="text-xs font-medium text-slate-500">Faturas PIX recebidas</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {formatBRL(metrics.paidInvoicesAmount)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Liquidações confirmadas</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 crm-card-enter crm-enter-delay-3">
          <p className="text-xs font-medium text-slate-500">A receber (em aberto)</p>
          <p className="mt-2 text-2xl font-semibold text-amber-700 font-mono tabular-nums">
            {formatBRL(metrics.pendingInvoicesAmount)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Aguardando pagamento PIX ou boleto</p>
        </div>
      </section>

      <CrmFunnelCharts
        activeNiche={activeNiche}
        leads={leads}
        activeStageFilter={stageFilter}
        onSelectStage={(next) => {
          setStageFilter(next);
          if (next !== 'todos') setDisplayMode('lista');
        }}
        onOpenNewLeadModal={onOpenNewLeadModal}
      />

      <section
        aria-label="Gestão de leads CRM"
        className="bg-white border border-slate-200 rounded-lg overflow-hidden"
      >
        {/* CRM Toolbar */}
        <div className="p-4 sm:p-5 border-b border-slate-200 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <label htmlFor="crm-search" className="sr-only">
                  Buscar lead por nome, telefone ou nota
                </label>
                <input
                  id="crm-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar nome, WhatsApp ou nota..."
                  className="w-full sm:w-72 pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                />
              </div>

              <label htmlFor="crm-category" className="sr-only">
                Filtrar por categoria
              </label>
              <select
                id="crm-category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              >
                <option value="todas">Todas as categorias</option>
                {activeNiche.categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Alternar visualização CRM"
                className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
              >
                <button
                  type="button"
                  aria-pressed={displayMode === 'kanban'}
                  onClick={() => setDisplayMode('kanban')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    displayMode === 'kanban'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Kanban className="w-3.5 h-3.5" />
                  Kanban
                </button>
                <button
                  type="button"
                  aria-pressed={displayMode === 'lista'}
                  onClick={() => setDisplayMode('lista')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    displayMode === 'lista'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  Lista
                </button>
              </div>

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={leads.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                Exportar CSV
              </button>
            </div>
          </div>

          {/* Quick Status Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div
              role="group"
              aria-label="Filtro rápido por status do lead"
              data-testid="crm-quick-status-filters"
              className="flex flex-wrap items-center gap-1.5"
            >
              {(
                [
                  { id: 'todos', label: 'Todos', dot: 'bg-slate-400', activeCls: 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100' },
                  { id: 'novo', label: 'Novo', dot: 'bg-sky-500', activeCls: 'bg-sky-700 text-white border-sky-700' },
                  { id: 'em_atendimento', label: 'Em Atendimento', dot: 'bg-amber-500', activeCls: 'bg-amber-600 text-white border-amber-600' },
                  { id: 'ganho', label: 'Ganho', dot: 'bg-emerald-500', activeCls: 'bg-emerald-700 text-white border-emerald-700' },
                  { id: 'perdido', label: 'Perdido', dot: 'bg-rose-500', activeCls: 'bg-rose-700 text-white border-rose-700' },
                ] as const
              ).map((item) => {
                const active = quickStatusFilter === item.id;
                const count = quickStatusCounts[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`crm-status-filter-${item.id}`}
                    aria-pressed={active}
                    onClick={() => setQuickStatusFilter(item.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? `${item.activeCls} shadow-xs`
                        : 'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-white dark:bg-current' : item.dot}`}
                    />
                    <span>{item.label}</span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        active ? 'opacity-90' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {quickStatusFilter !== 'todos' && (
              <button
                type="button"
                onClick={() => setQuickStatusFilter('todos')}
                className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline cursor-pointer"
              >
                Mostrar todos os status
              </button>
            )}
          </div>

          {displayMode === 'lista' && (
            <div
              className="flex flex-nowrap sm:flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg max-w-full overflow-x-auto"
              role="tablist"
              aria-label="Filtrar por estágio"
            >
              {(['todos', 'novo', 'qualificado', 'simulacao', 'proposta', 'fechado'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  role="tab"
                  aria-selected={stageFilter === st}
                  onClick={() => setStageFilter(st)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    stageFilter === st
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st === 'todos' ? 'Todos' : activeNiche.stageLabels[st]}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* KANBAN PIPELINE VIEW */}
        {displayMode === 'kanban' ? (
          kanbanLeads.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <p className="text-sm font-medium text-slate-900">
                Nenhum contato encontrado no pipeline para os filtros aplicados.
              </p>
              <p className="text-xs text-slate-500">
                Arraste leads entre colunas ou cadastre um novo contato para acompanhar o funil.
              </p>
              <div className="pt-2 flex items-center justify-center gap-3">
                {(search || categoryFilter !== 'todas' || quickStatusFilter !== 'todos') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setCategoryFilter('todas');
                      setQuickStatusFilter('todos');
                    }}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    Limpar filtros
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenNewLeadModal}
                  className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer"
                >
                  Cadastrar lead
                </button>
              </div>
            </div>
          ) : (
            <div className="p-4 sm:p-5 overflow-x-auto bg-slate-50/70">
              <div
                data-testid="crm-kanban-board"
                className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3 min-w-0"
              >
                {kanbanColumns.map((col, colIndex) => {
                  const isDropTarget = dragOverStage === col.stage;
                  const colDelayClass = `crm-enter-delay-${Math.min(colIndex, 4)}`;
                  return (
                    <div
                      key={col.stage}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOverStage(col.stage);
                      }}
                      onDragLeave={() =>
                        setDragOverStage((prev) => (prev === col.stage ? null : prev))
                      }
                      onDrop={(e) => {
                        e.preventDefault();
                        handleDropOnStage(col.stage);
                      }}
                      className={`rounded-lg border transition-all duration-200 ease-out flex flex-col min-h-[280px] min-w-0 crm-kanban-col-enter ${colDelayClass} ${
                        isDropTarget
                          ? 'border-emerald-500 bg-emerald-50/40 ring-2 ring-emerald-500/20'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      {/* Column header */}
                      <div className="px-3.5 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-xs font-semibold text-slate-900 truncate">
                            {col.label}
                          </h3>
                          <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                            {formatBRL(col.totalVolumeBRL)}
                          </p>
                        </div>
                        <span className="text-xs font-mono tabular-nums font-semibold text-slate-600">
                          {col.leads.length}
                        </span>
                      </div>

                      {/* Cards */}
                      <div className="p-2.5 space-y-2.5 flex-1">
                        {col.leads.length === 0 ? (
                          <div className="h-24 border border-dashed border-slate-200 rounded-md flex items-center justify-center px-3 text-center transition-colors duration-200">
                            <span className="text-[11px] text-slate-400">
                              Arraste um lead para {col.label}
                            </span>
                          </div>
                        ) : (
                          col.leads.map((lead, cardIndex) => {
                            const prevStage = getAdjacentStage(lead.stage, 'prev');
                            const nextStage = getAdjacentStage(lead.stage, 'next');
                            const lastMsg = lead.messages[lead.messages.length - 1];
                            const isRecentlyMoved = recentlyMovedLeadId === lead.id;
                            const cardDelayClass = isRecentlyMoved
                              ? 'crm-enter-delay-0'
                              : `crm-enter-delay-${Math.min(colIndex + cardIndex, 8)}`;
                            return (
                              <article
                                key={`${lead.id}-${lead.stage}`}
                                draggable
                                onDragStart={() => setDraggingLeadId(lead.id)}
                                onDragEnd={() => {
                                  setDraggingLeadId(null);
                                  setDragOverStage(null);
                                }}
                                className={`bg-white border border-slate-200 rounded-md p-2.5 space-y-2 hover:border-slate-300 hover:-translate-y-0.5 hover:shadow-xs transition-all duration-200 ease-out cursor-grab active:cursor-grabbing overflow-hidden ${
                                  isRecentlyMoved
                                    ? 'crm-kanban-card-moved border-emerald-300'
                                    : `crm-card-enter ${cardDelayClass}`
                                } ${
                                  draggingLeadId === lead.id ? 'opacity-50 scale-[0.98]' : ''
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedLeadId(lead.id)}
                                    className="text-left min-w-0 cursor-pointer group"
                                  >
                                    <p className="text-xs font-semibold text-slate-900 group-hover:text-emerald-700 truncate">
                                      {lead.name}
                                    </p>
                                    <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                                      {lead.phone}
                                    </p>
                                  </button>
                                  <span
                                    className={`text-[11px] font-medium shrink-0 ${
                                      isLeadLost(lead)
                                        ? 'text-rose-700'
                                        : lead.aiPaused
                                          ? 'text-amber-700'
                                          : 'text-emerald-700'
                                    }`}
                                  >
                                    {isLeadLost(lead) ? 'Perdido' : lead.aiPaused ? 'Humano' : 'IA'}
                                  </span>
                                </div>

                                <div className="flex items-baseline justify-between gap-2">
                                  <span className="text-xs font-mono tabular-nums font-semibold text-slate-900">
                                    {formatBRL(lead.creditAmount)}
                                  </span>
                                  <span className="text-[11px] text-slate-500 truncate">
                                    {categoryLabelMap[lead.category] ?? lead.category} · {lead.termMonths}x
                                  </span>
                                </div>

                                {(lead.notes || lastMsg) && (
                                  <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                                    {lead.notes || lastMsg?.text}
                                  </p>
                                )}

                                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1">
                                  <div className="flex items-center gap-1 min-w-0">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedLeadId(lead.id)}
                                      aria-label={`Abrir ficha CRM de ${lead.name}`}
                                      className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                                    >
                                      <SlidersHorizontal className="w-3 h-3 shrink-0" />
                                      Ficha
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onSelectConversation(lead.id)}
                                      aria-label={`Abrir chat de ${lead.name}`}
                                      className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] font-medium text-emerald-700 bg-white border border-slate-200 rounded hover:bg-emerald-50 whitespace-nowrap cursor-pointer"
                                    >
                                      <MessageSquare className="w-3 h-3 shrink-0" />
                                      Chat
                                    </button>
                                  </div>

                                  <div className="flex items-center gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      disabled={!prevStage || busyId === lead.id}
                                      onClick={() => prevStage && void handleStage(lead.id, prevStage)}
                                      aria-label={`Mover ${lead.name} para etapa anterior`}
                                      className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 rounded border border-slate-200 bg-white cursor-pointer disabled:cursor-not-allowed"
                                    >
                                      <ChevronLeft className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={!nextStage || busyId === lead.id}
                                      onClick={() => nextStage && void handleStage(lead.id, nextStage)}
                                      aria-label={`Avançar ${lead.name} para próxima etapa`}
                                      className="p-1 text-slate-500 hover:text-emerald-700 disabled:opacity-30 rounded border border-slate-200 bg-white cursor-pointer disabled:cursor-not-allowed"
                                    >
                                      <ChevronRight className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>
                              </article>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )
        ) : filteredLeads.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm font-medium text-slate-900">
              Nenhum contato encontrado para os filtros aplicados.
            </p>
            <p className="text-xs text-slate-500">
              Conecte seu WhatsApp via Baileys para capturar leads automaticamente ou cadastre um novo contato.
            </p>
            <div className="pt-2 flex items-center justify-center gap-3">
              {(search || stageFilter !== 'todos' || categoryFilter !== 'todas' || quickStatusFilter !== 'todos') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setStageFilter('todos');
                    setCategoryFilter('todas');
                    setQuickStatusFilter('todos');
                  }}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Limpar filtros
                </button>
              )}
              <button
                type="button"
                onClick={onOpenNewLeadModal}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer"
              >
                Cadastrar primeiro lead
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto crm-thread-switch">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Cliente</th>
                  <th className="py-3 px-4">Categoria</th>
                  <th className="py-3 px-4 text-right">{activeNiche.valueLabel}</th>
                  <th className="py-3 px-4">Etapa</th>
                  <th className="py-3 px-4">Atendimento IA</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredLeads.map((lead, rowIndex) => (
                  <tr
                    key={lead.id}
                    className={`hover:bg-slate-50/80 transition-colors crm-card-enter crm-enter-delay-${Math.min(rowIndex, 8)}`}
                  >
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => setSelectedLeadId(lead.id)}
                        className="text-left group cursor-pointer"
                      >
                        <div className="font-medium text-slate-900 group-hover:text-emerald-700">
                          {lead.name}
                        </div>
                        <div className="text-xs text-slate-500 font-mono tabular-nums">
                          {lead.phone} · {lead.lastInteraction}
                        </div>
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">
                      <span>{categoryLabelMap[lead.category] ?? lead.category}</span>
                      <span className="text-slate-400"> · </span>
                      <span className="font-mono tabular-nums text-xs text-slate-500">
                        {lead.termMonths}x
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatBRL(lead.creditAmount)}
                    </td>
                    <td className="py-3.5 px-4">
                      <label htmlFor={`stage-${lead.id}`} className="sr-only">
                        Estágio de {lead.name}
                      </label>
                      <select
                        id={`stage-${lead.id}`}
                        disabled={busyId === lead.id}
                        value={lead.stage}
                        onChange={(e) => void handleStage(lead.id, e.target.value as LeadStage)}
                        className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      >
                        {(Object.entries(activeNiche.stageLabels) as Array<[LeadStage, string]>).map(
                          ([key, label]) => (
                            <option key={key} value={key}>
                              {label}
                            </option>
                          ),
                        )}
                      </select>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`text-xs font-medium ${
                          lead.aiPaused ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {lead.aiPaused ? 'Pausada (Humano)' : 'Ativa (Automático)'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedLeadId(lead.id)}
                          aria-label={`Abrir ficha de ${lead.name}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          Ficha
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectConversation(lead.id)}
                          aria-label={`Abrir conversa de ${lead.name}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          Chat
                        </button>
                        <button
                          type="button"
                          disabled={busyId === lead.id}
                          onClick={() => void handleAiToggle(lead)}
                          aria-label={
                            lead.aiPaused ? `Retomar IA para ${lead.name}` : `Pausar IA para ${lead.name}`
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                        >
                          {lead.aiPaused ? (
                            <Play className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <Pause className="w-3.5 h-3.5 text-amber-700" />
                          )}
                          {lead.aiPaused ? 'Ativar' : 'Pausar'}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === lead.id}
                          onClick={() => void handleDelete(lead.id)}
                          aria-label={`Excluir lead ${lead.name}`}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedLead && (
        <LeadDetailDrawer
          lead={selectedLead}
          activeNiche={activeNiche}
          leadInvoices={selectedLeadInvoices}
          onClose={() => setSelectedLeadId(null)}
          onUpdateLead={onUpdateLead}
          onSelectConversation={onSelectConversation}
          onCreateQuickInvoice={onCreateQuickInvoice}
          onDeleteLead={onDeleteLead}
        />
      )}
    </div>
  );
}
