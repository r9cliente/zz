import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Flame,
  MessageSquare,
  Pencil,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { formatBRL, type Invoice, type Lead } from '../../shared/consortium';
import type { CatalogProduct } from '../../shared/catalog';
import {
  DEFAULT_RECURRING_CUSTOMER_CONFIG,
  getRecurringConfigStorageKey,
  getRecurringSnoozeStorageKey,
  parseRecurringCustomerConfig,
  parseRecurringSnoozeMap,
} from '../../shared/recurringCustomers';
import {
  computeSalesIntelligence,
  getSalesGoalStorageKey,
  parseSalesGoalBRL,
  type LeadTemperature,
} from '../../shared/salesIntelligence';

interface SalesIntelligenceRadarProps {
  tenantId: string;
  leads: Lead[];
  invoices: Invoice[];
  catalogItems?: CatalogProduct[];
  onOpenLeadConversation: (leadId: string) => void;
  onOpenFollowUp: () => void;
  onOpenInvoices?: () => void;
  onOpenTrainer?: () => void;
}

type RadarTabId = 'oportunidades' | 'riscos' | 'objecoes';

const TEMP_STYLE: Record<LeadTemperature, { label: string; cls: string }> = {
  quente: {
    label: 'Quente',
    cls: 'text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800',
  },
  morno: {
    label: 'Morno',
    cls: 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800',
  },
  frio: {
    label: 'Frio',
    cls: 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700',
  },
};

export function SalesIntelligenceRadar({
  tenantId,
  leads,
  invoices,
  catalogItems = [],
  onOpenLeadConversation,
  onOpenFollowUp,
  onOpenInvoices,
  onOpenTrainer,
}: SalesIntelligenceRadarProps) {
  const goalKey = getSalesGoalStorageKey(tenantId);
  const [activeTab, setActiveTab] = useState<RadarTabId>('oportunidades');
  const [editingGoal, setEditingGoal] = useState(false);
  const [monthlyGoalBRL, setMonthlyGoalBRL] = useState<number>(() => {
    if (typeof window === 'undefined') return 15000;
    try {
      return parseSalesGoalBRL(window.localStorage.getItem(goalKey));
    } catch {
      return 15000;
    }
  });
  const [goalDraft, setGoalDraft] = useState(String(monthlyGoalBRL));

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const next = parseSalesGoalBRL(window.localStorage.getItem(goalKey));
      setMonthlyGoalBRL(next);
      setGoalDraft(String(next));
    } catch {
      setMonthlyGoalBRL(15000);
      setGoalDraft('15000');
    }
  }, [goalKey]);

  const intel = useMemo(() => {
    let recurringConfig = DEFAULT_RECURRING_CUSTOMER_CONFIG;
    let snoozeMap: Record<string, number> = {};
    if (typeof window !== 'undefined') {
      try {
        recurringConfig = parseRecurringCustomerConfig(
          window.localStorage.getItem(getRecurringConfigStorageKey(tenantId)),
        );
        snoozeMap = parseRecurringSnoozeMap(
          window.localStorage.getItem(getRecurringSnoozeStorageKey(tenantId)),
        );
      } catch {
        // defaults
      }
    }
    return computeSalesIntelligence({
      leads,
      invoices,
      catalogItems,
      recurringConfig,
      snoozeMap,
    });
  }, [tenantId, leads, invoices, catalogItems]);

  const realizedPct = Math.min(100, Math.round((intel.realizedPaidBRL / Math.max(1, monthlyGoalBRL)) * 100));
  const projectedPct = Math.min(100, Math.round((intel.projectedTotalBRL / Math.max(1, monthlyGoalBRL)) * 100));
  const totalRisksCount =
    intel.waitingHotLeadsCount + intel.inactiveRecurringCount + (intel.pendingInvoicesCount > 0 ? 1 : 0);

  const saveGoal = () => {
    const next = parseSalesGoalBRL(goalDraft.replace(/\D/g, ''), monthlyGoalBRL);
    setMonthlyGoalBRL(next);
    setGoalDraft(String(next));
    setEditingGoal(false);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(goalKey, String(next));
      } catch {
        // ignore storage errors
      }
    }
  };

  return (
    <section
      data-testid="sales-intelligence-radar"
      className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 sm:p-5 shadow-2xs space-y-4"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
              Radar de Inteligência de Vendas
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Score de intenção, previsão ponderada, riscos e objeções reais.
            </p>
          </div>
        </div>

        {/* Inline Goal Edit */}
        <div className="flex items-center gap-2 shrink-0 text-xs">
          {editingGoal ? (
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={100}
                value={goalDraft}
                onChange={(e) => setGoalDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') saveGoal();
                  if (e.key === 'Escape') setEditingGoal(false);
                }}
                aria-label="Meta mensal em reais"
                className="w-24 min-h-[36px] px-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={saveGoal}
                className="px-2.5 min-h-[36px] text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
              >
                Salvar
              </button>
            </div>
          ) : (
            <button
              type="button"
              data-testid="sales-goal-edit-btn"
              onClick={() => setEditingGoal(true)}
              className="inline-flex items-center gap-1.5 px-2.5 min-h-[36px] text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer font-mono tabular-nums"
            >
              <Target className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Meta: {formatBRL(monthlyGoalBRL)}
              <Pencil className="w-3 h-3 opacity-60" />
            </button>
          )}
          <a
            href="#analise-preditiva-fechamento"
            onClick={(e) => {
              e.preventDefault();
              document
                .getElementById('analise-preditiva-fechamento')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="inline-flex items-center gap-1 px-2.5 min-h-[36px] text-xs font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-lg cursor-pointer whitespace-nowrap"
          >
            Preditiva
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* 4 Compact Revenue KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 p-3">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Previsto ponderado</p>
          <p className="mt-0.5 text-sm sm:text-base font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatBRL(intel.weightedForecastBRL)}
          </p>
          <p className="text-[10px] text-slate-400 font-mono tabular-nums truncate">
            Funil: {formatBRL(intel.pipelineOpenBRL)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 p-3">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Receita paga</p>
          <p className="mt-0.5 text-sm sm:text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatBRL(intel.realizedPaidBRL)}
          </p>
          <p className="text-[10px] text-slate-400 font-mono tabular-nums truncate">
            Ticket<span className="hidden sm:inline"> médio</span>: {formatBRL(intel.avgTicketBRL)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 p-3">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Em aberto<span className="hidden sm:inline"> (faturas)</span>
          </p>
          <p className="mt-0.5 text-sm sm:text-base font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
            {formatBRL(intel.pendingInvoicesBRL)}
          </p>
          <p className="text-[10px] text-slate-400 font-mono tabular-nums truncate">
            {intel.pendingInvoicesCount}{' '}
            {intel.pendingInvoicesCount === 1 ? 'fatura pendente' : 'faturas pendentes'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 p-3">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Leads quentes</p>
          <p className="mt-0.5 text-sm sm:text-base font-bold font-mono tabular-nums text-rose-700 dark:text-rose-400">
            {intel.hotLeadsCount}
          </p>
          <p className="text-[10px] text-slate-400 font-mono tabular-nums truncate">
            {intel.warmLeadsCount} {intel.warmLeadsCount === 1 ? 'morno' : 'mornos'} ·{' '}
            {intel.waitingHotLeadsCount} esperando
          </p>
        </div>
      </div>

      {/* Goal Progress Bar (Real vs. Projected) */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
          <span>
            Realizado: <strong className="text-slate-900 dark:text-white">{realizedPct}%</strong>
          </span>
          <span>
            Projeção (pago + previsto):{' '}
            <strong className="text-emerald-700 dark:text-emerald-400">
              {formatBRL(intel.projectedTotalBRL)} ({projectedPct}%)
            </strong>
          </span>
        </div>
        <div className="relative h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
          <div
            className="absolute inset-y-0 left-0 bg-emerald-200 dark:bg-emerald-900/90 rounded-full transition-all duration-300"
            style={{ width: `${projectedPct}%` }}
          />
          <div
            className="absolute inset-y-0 left-0 bg-emerald-600 dark:bg-emerald-500 rounded-full transition-all duration-300"
            style={{ width: `${realizedPct}%` }}
          />
        </div>
      </div>

      {/* Compact 3-Tab Switcher */}
      <div
        role="tablist"
        aria-label="Análises de inteligência de vendas"
        className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-800 rounded-xl"
      >
        {(
          [
            { id: 'oportunidades' as const, short: 'Quentes', full: 'Oportunidades', count: intel.topOpportunities.length },
            { id: 'riscos' as const, short: 'Riscos', full: 'Riscos de receita', count: totalRisksCount },
            { id: 'objecoes' as const, short: 'Objeções', full: 'Objeções comuns', count: intel.objectionInsights.length },
          ]
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`sales-radar-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 min-w-0 min-h-[38px] px-2 sm:px-3 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-2xs border border-slate-200/80 dark:border-slate-700'
                  : 'text-slate-600 dark:text-slate-300 border border-transparent hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span className="sm:hidden">{tab.short}</span>
              <span className="hidden sm:inline">{tab.full}</span>
              <span className="text-[10px] font-mono tabular-nums opacity-75">{tab.count}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'oportunidades' && (
        <div className="space-y-2">
          {intel.topOpportunities.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center">
              Nenhuma oportunidade aberta no funil ainda.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {intel.topOpportunities.map((item) => {
                const badge = TEMP_STYLE[item.temperature];
                return (
                  <li
                    key={item.leadId}
                    className="py-2.5 flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {item.name}
                        </span>
                        <span
                          className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono font-semibold border rounded ${badge.cls}`}
                        >
                          {item.temperature === 'quente' && <Flame className="w-2.5 h-2.5" />}
                          {item.score} pts
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
                          {formatBRL(item.dealValueBRL)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.reasons.join(' · ') || 'Oportunidade em acompanhamento'}
                      </p>
                    </div>

                    <button
                      type="button"
                      aria-label={`Abrir conversa com ${item.name}`}
                      onClick={() => onOpenLeadConversation(item.leadId)}
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 min-h-[38px] text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Abrir</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {activeTab === 'riscos' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-col justify-between gap-2">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                Clientes fixos inativos
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {intel.inactiveRecurringCount > 0
                  ? `${intel.inactiveRecurringCount} ${intel.inactiveRecurringCount === 1 ? 'cliente pulou' : 'clientes pularam'} o ciclo de recompra.`
                  : 'Nenhum cliente fixo fora do prazo agora.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenFollowUp}
              className="inline-flex items-center justify-between text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer min-h-[32px]"
            >
              <span>Ver no Follow-up</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-col justify-between gap-2">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <ShieldAlert className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                Quentes aguardando
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {intel.waitingHotLeadsCount > 0
                  ? `${intel.waitingHotLeadsCount} ${intel.waitingHotLeadsCount === 1 ? 'lead com score alto' : 'leads com score alto'} esperando retorno.`
                  : 'Todos os leads quentes já foram respondidos.'}
              </p>
            </div>
            {intel.waitingHotLeads[0] && (
              <button
                type="button"
                onClick={() => onOpenLeadConversation(intel.waitingHotLeads[0].leadId)}
                className="inline-flex items-center justify-between text-[11px] font-semibold text-rose-700 dark:text-rose-400 hover:underline cursor-pointer min-h-[32px]"
              >
                <span>Responder {intel.waitingHotLeads[0].name.split(' ')[0]}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-col justify-between gap-2">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <TrendingUp className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                Faturas pendentes
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {intel.pendingInvoicesCount > 0
                  ? `${formatBRL(intel.pendingInvoicesBRL)} em ${intel.pendingInvoicesCount} ${intel.pendingInvoicesCount === 1 ? 'cobrança aberta' : 'cobranças abertas'}.`
                  : 'Nenhuma fatura em aberto no momento.'}
              </p>
            </div>
            {onOpenInvoices && (
              <button
                type="button"
                onClick={onOpenInvoices}
                className="inline-flex items-center justify-between text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer min-h-[32px]"
              >
                <span>Ver Faturas e PIX</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {activeTab === 'objecoes' && (
        <div className="space-y-2">
          {intel.objectionInsights.length === 0 ? (
            <div className="py-3 text-center space-y-1.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ainda não detectamos objeções recorrentes nas conversas deste tenant.
              </p>
              {onOpenTrainer && (
                <button
                  type="button"
                  onClick={onOpenTrainer}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Adestrar mascote com playbooks →
                </button>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {intel.objectionInsights.map((topic) => (
                <li
                  key={topic.id}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {topic.label}
                      </span>
                      <span className="text-[10px] font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                        {topic.count} {topic.count === 1 ? 'conversa' : 'conversas'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {topic.hint}
                    </p>
                  </div>
                  {onOpenTrainer && (
                    <button
                      type="button"
                      onClick={onOpenTrainer}
                      className="shrink-0 px-2.5 min-h-[36px] text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      Treinar mascote
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
