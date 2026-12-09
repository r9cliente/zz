import { useMemo, useState } from 'react';
import { MessageSquare, Pause, Play, Search, Trash2 } from 'lucide-react';
import {
  computePipelineMetrics,
  filterLeads,
  formatBRL,
  type ConsortiumCategory,
  type Invoice,
  type Lead,
  type LeadStage,
} from '../../shared/consortium';

export const CATEGORY_LABELS: Record<ConsortiumCategory, string> = {
  imovel: 'Imóvel',
  automovel: 'Automóvel',
  pesados: 'Pesados',
  servicos: 'Serviços',
};

export const STAGE_LABELS: Record<LeadStage, string> = {
  novo: 'Novo',
  qualificado: 'Qualificado',
  simulacao: 'Simulação',
  proposta: 'Proposta',
  fechado: 'Fechado',
};

interface LeadsViewProps {
  leads: Lead[];
  invoices: Invoice[];
  onOpenNewLeadModal: () => void;
  onSelectConversation: (leadId: string) => void;
  onStageChange: (leadId: string, stage: LeadStage) => Promise<void>;
  onToggleAi: (leadId: string, paused: boolean) => Promise<void>;
  onDeleteLead: (leadId: string) => Promise<void>;
}

export function LeadsView({
  leads,
  invoices,
  onOpenNewLeadModal,
  onSelectConversation,
  onStageChange,
  onToggleAi,
  onDeleteLead,
}: LeadsViewProps) {
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<LeadStage | 'todos'>('todos');
  const [categoryFilter, setCategoryFilter] = useState<ConsortiumCategory | 'todas'>('todas');
  const [busyId, setBusyId] = useState<string | null>(null);

  const metrics = useMemo(() => computePipelineMetrics(leads, invoices), [leads, invoices]);
  const filteredLeads = useMemo(
    () => filterLeads(leads, search, stageFilter, categoryFilter),
    [leads, search, stageFilter, categoryFilter],
  );

  const handleStage = async (leadId: string, stage: LeadStage) => {
    setBusyId(leadId);
    try {
      await onStageChange(leadId, stage);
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
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <section aria-label="Indicadores comerciais" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Carteira em negociação</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {formatBRL(metrics.pipelineCreditVolume)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {metrics.totalLeads} leads cadastrados · {metrics.activeAiCount} com IA ativa
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Créditos fechados</p>
          <p className="mt-2 text-2xl font-semibold text-emerald-700 font-mono tabular-nums">
            {formatBRL(metrics.closedCreditVolume)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Cotas convertidas no ciclo atual</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Faturas PIX recebidas</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {formatBRL(metrics.paidInvoicesAmount)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Baixas confirmadas em adesões</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">A receber (em aberto)</p>
          <p className="mt-2 text-2xl font-semibold text-amber-700 font-mono tabular-nums">
            {formatBRL(metrics.pendingInvoicesAmount)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Aguardando liquidação PIX ou boleto</p>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg max-w-full overflow-x-auto"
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
                {st === 'todos' ? 'Todos' : STAGE_LABELS[st]}
              </button>
            ))}
          </div>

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
                placeholder="Buscar nome ou WhatsApp..."
                className="w-full sm:w-72 pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
            </div>

            <label htmlFor="crm-category" className="sr-only">
              Filtrar por segmento
            </label>
            <select
              id="crm-category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as ConsortiumCategory | 'todas')}
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
            >
              <option value="todas">Todos os segmentos</option>
              <option value="imovel">Imóvel</option>
              <option value="automovel">Automóvel</option>
              <option value="pesados">Pesados</option>
              <option value="servicos">Serviços</option>
            </select>
          </div>
        </div>

        {filteredLeads.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm font-medium text-slate-900">Nenhum lead encontrado para os filtros aplicados.</p>
            <p className="text-xs text-slate-500">
              Limpe a busca ou cadastre um novo contato comercial para iniciar o atendimento automatizado.
            </p>
            <div className="pt-2 flex items-center justify-center gap-3">
              {(search || stageFilter !== 'todos' || categoryFilter !== 'todas') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setStageFilter('todos');
                    setCategoryFilter('todas');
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
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Cliente</th>
                  <th className="py-3 px-4">Segmento</th>
                  <th className="py-3 px-4 text-right">Carta desejada</th>
                  <th className="py-3 px-4">Estágio</th>
                  <th className="py-3 px-4">Atendimento IA</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredLeads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-900">{lead.name}</div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums">
                        {lead.phone} · {lead.lastInteraction}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">
                      <span>{CATEGORY_LABELS[lead.category]}</span>
                      <span className="text-slate-400"> · </span>
                      <span className="font-mono tabular-nums text-xs text-slate-500">{lead.termMonths}x</span>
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
                        {Object.entries(STAGE_LABELS).map(([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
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
                          aria-label={lead.aiPaused ? `Retomar IA para ${lead.name}` : `Pausar IA para ${lead.name}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                        >
                          {lead.aiPaused ? <Play className="w-3.5 h-3.5 text-emerald-700" /> : <Pause className="w-3.5 h-3.5 text-amber-700" />}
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
    </div>
  );
}
