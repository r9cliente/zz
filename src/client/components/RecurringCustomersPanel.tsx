import { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Check,
  Clock,
  Copy,
  MessageSquare,
  Send,
  Settings2,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { formatBRL, type Invoice, type Lead } from '../../shared/consortium';
import type { CatalogProduct } from '../../shared/catalog';
import type { AgentTeamMember } from '../../shared/agentPlatform';
import {
  DEFAULT_RECURRING_CUSTOMER_CONFIG,
  RECURRING_COOLDOWN_PRESETS,
  RECURRING_INACTIVITY_PRESETS,
  buildRecurringCustomerMessage,
  detectInactiveRecurringCustomers,
  getRecurringConfigStorageKey,
  getRecurringSnoozeStorageKey,
  parseRecurringCustomerConfig,
  parseRecurringSnoozeMap,
  type RecurringActionMode,
  type RecurringCustomerConfig,
  type RecurringCustomerItem,
} from '../../shared/recurringCustomers';
import { safeCopyToClipboard } from '../utils/clipboard';
import { AgentMascot, GreenMascot, OrangeMascot } from './BrandMascots';

interface RecurringCustomersPanelProps {
  tenantId: string;
  companyName: string;
  leads: Lead[];
  invoices: Invoice[];
  catalogItems?: CatalogProduct[];
  agents?: AgentTeamMember[];
  selectedSessionId: string;
  followUpHistory: ReadonlyArray<{ leadId: string; status: string; sentAt: string }>;
  onSendFollowUp: (payload: {
    leadId: string;
    sessionId: string;
    message: string;
    triggerType?: 'manual' | 'stage_auto' | 'bulk';
    force?: boolean;
  }) => Promise<{ whatsappDelivered: boolean }>;
  onOpenLeadConversation: (leadId: string) => void;
}

const MODE_OPTIONS: ReadonlyArray<{
  id: RecurringActionMode;
  label: string;
  shortDesc: string;
}> = [
  {
    id: 'avisar_colaborador',
    label: 'Avisar colaborador',
    shortDesc: 'Só gera lembrete interno — não manda nada ao cliente.',
  },
  {
    id: 'perguntar_leve',
    label: 'Perguntar leve',
    shortDesc: 'Check-in amigável sem pressão (não fica enxerido).',
  },
  {
    id: 'oferecer_item',
    label: 'Oferecer item',
    shortDesc: 'Sugere recompra do último pedido ou item do catálogo.',
  },
];

const REASON_LABELS: Record<RecurringCustomerItem['reasonTag'], string> = {
  fatura_paga: 'Cliente c/ compra paga',
  fechado: 'Negócio fechado',
  tag_fixo: 'Tag fixo / VIP',
};

export function RecurringCustomersPanel({
  tenantId,
  companyName,
  leads,
  invoices,
  catalogItems = [],
  agents = [],
  selectedSessionId,
  followUpHistory,
  onSendFollowUp,
  onOpenLeadConversation,
}: RecurringCustomersPanelProps) {
  const configKey = getRecurringConfigStorageKey(tenantId);
  const snoozeKey = getRecurringSnoozeStorageKey(tenantId);

  const [config, setConfig] = useState<RecurringCustomerConfig>(() => {
    if (typeof window === 'undefined') return DEFAULT_RECURRING_CUSTOMER_CONFIG;
    try {
      return parseRecurringCustomerConfig(window.localStorage.getItem(configKey));
    } catch {
      return DEFAULT_RECURRING_CUSTOMER_CONFIG;
    }
  });
  const [snoozeMap, setSnoozeMap] = useState<Record<string, number>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      return parseRecurringSnoozeMap(window.localStorage.getItem(snoozeKey));
    } catch {
      return {};
    }
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showSnoozed, setShowSnoozed] = useState(false);
  const [draftOverrides, setDraftOverrides] = useState<Record<string, string>>({});
  const [busyLeadId, setBusyLeadId] = useState<string | null>(null);
  const [copiedLeadId, setCopiedLeadId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      setConfig(parseRecurringCustomerConfig(window.localStorage.getItem(configKey)));
      setSnoozeMap(parseRecurringSnoozeMap(window.localStorage.getItem(snoozeKey)));
    } catch {
      setConfig(DEFAULT_RECURRING_CUSTOMER_CONFIG);
      setSnoozeMap({});
    }
  }, [configKey, snoozeKey]);

  const updateConfig = (next: RecurringCustomerConfig) => {
    setConfig(next);
    setDraftOverrides({});
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(configKey, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
    }
  };

  const persistSnooze = (next: Record<string, number>) => {
    setSnoozeMap(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(snoozeKey, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
    }
  };

  const lastFollowUpByLeadId = useMemo(() => {
    const out: Record<string, number> = {};
    for (const h of followUpHistory) {
      if (h.status !== 'sent') continue;
      const ms = Date.parse(h.sentAt);
      if (!Number.isFinite(ms)) continue;
      if (!out[h.leadId] || ms > out[h.leadId]) {
        out[h.leadId] = ms;
      }
    }
    return out;
  }, [followUpHistory]);

  const allInactive = useMemo(
    () =>
      detectInactiveRecurringCustomers({
        leads,
        invoices,
        catalogItems,
        config,
        snoozeMap,
        lastFollowUpByLeadId,
      }),
    [leads, invoices, catalogItems, config, snoozeMap, lastFollowUpByLeadId],
  );

  const visibleItems = useMemo(
    () => (showSnoozed ? allInactive : allInactive.filter((item) => !item.isSnoozed)),
    [allInactive, showSnoozed],
  );

  const pendingCount = allInactive.filter((i) => !i.isSnoozed && !i.onCooldown).length;
  const snoozedCount = allInactive.filter((i) => i.isSnoozed).length;

  const assignedAgent = agents.find((a) => a.id === config.assignedMascotId) ?? null;
  const guardianName =
    assignedAgent?.name ??
    (config.assignedMascotId === 'laranjinha' ? 'Laranjinha' : 'Verdinho');

  const renderGuardianMascot = (size = 46) => {
    if (assignedAgent) {
      return (
        <AgentMascot
          agent={assignedAgent}
          size={size}
          status={pendingCount > 0 ? 'digitando' : 'respondendo'}
          locomotion={pendingCount > 0 ? 'running' : 'idle'}
        />
      );
    }
    if (config.assignedMascotId === 'laranjinha') {
      return (
        <OrangeMascot
          size={size}
          status={pendingCount > 0 ? 'digitando' : 'respondendo'}
          locomotion={pendingCount > 0 ? 'running' : 'idle'}
        />
      );
    }
    return (
      <GreenMascot
        size={size}
        status={pendingCount > 0 ? 'digitando' : 'respondendo'}
        locomotion={pendingCount > 0 ? 'running' : 'idle'}
      />
    );
  };

  const handleNotifyCollaborator = async (item: RecurringCustomerItem) => {
    const reminder = buildRecurringCustomerMessage(item, 'avisar_colaborador', companyName);
    const ok = await safeCopyToClipboard(reminder);
    setCopiedLeadId(item.leadId);
    setFeedback(
      ok
        ? `Lembrete de ${item.name} copiado! Cole para o colaborador (${item.assignee || 'equipe'}).`
        : `Lembrete gerado para ${item.name}: envie ao colaborador (${item.assignee || 'equipe'}).`,
    );
    window.setTimeout(() => setCopiedLeadId(null), 2500);
  };

  const handleSendToCustomer = async (item: RecurringCustomerItem) => {
    const sendMode: RecurringActionMode =
      config.actionMode === 'avisar_colaborador' ? 'perguntar_leve' : config.actionMode;
    const message = (
      draftOverrides[item.leadId] ?? buildRecurringCustomerMessage(item, sendMode, companyName)
    ).trim();
    if (!message) return;

    setBusyLeadId(item.leadId);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await onSendFollowUp({
        leadId: item.leadId,
        sessionId: selectedSessionId,
        message,
        triggerType: 'manual',
      });
      setFeedback(
        res.whatsappDelivered
          ? `Mensagem leve enviada para ${item.name} via WhatsApp.`
          : `Mensagem registrada no histórico de ${item.name} (sessão WhatsApp offline).`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : `Não foi possível enviar para ${item.name}.`,
      );
    } finally {
      setBusyLeadId(null);
    }
  };

  const handleSnooze = (item: RecurringCustomerItem) => {
    const until = Date.now() + 30 * 86_400_000;
    persistSnooze({ ...snoozeMap, [item.leadId]: until });
    setFeedback(`${guardianName} vai pausar avisos sobre ${item.name} por 30 dias.`);
  };

  const handleUnsnooze = (item: RecurringCustomerItem) => {
    const next = { ...snoozeMap };
    delete next[item.leadId];
    persistSnooze(next);
  };

  return (
    <div className="space-y-4" data-testid="recurring-customers-panel">
      {/* Mascot Guardian Header */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="shrink-0">{renderGuardianMascot(48)}</div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Guardião de Recompra · {guardianName}
                </h3>
                <span
                  className={`text-[11px] font-mono font-semibold tabular-nums ${
                    pendingCount > 0
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {pendingCount} pendente(s)
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {pendingCount > 0
                  ? `${guardianName}: “Encontrei ${pendingCount} cliente(s) fixo(s) há ${config.inactivityDays}+ dias sem comprar. Quer que eu avise o colaborador ou mande um oi leve sem ser enxerido?”`
                  : `${guardianName}: “Todos os clientes fixos estão em dia no ciclo de ${config.inactivityDays} dias!”`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {snoozedCount > 0 && (
              <button
                type="button"
                onClick={() => setShowSnoozed((prev) => !prev)}
                className="px-2.5 min-h-[40px] text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
              >
                {showSnoozed ? 'Ocultar adiados' : `Adiados (${snoozedCount})`}
              </button>
            )}
            <button
              type="button"
              data-testid="recurring-toggle-config"
              aria-expanded={settingsOpen}
              onClick={() => setSettingsOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 min-h-[40px] text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Settings2 className="w-3.5 h-3.5" />
              Configurar
            </button>
          </div>
        </div>

        {/* Collapsible Mascot & Rules Config */}
        {settingsOpen && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {/* Inactivity Days */}
            <div className="space-y-1.5">
              <p className="font-semibold text-slate-700 dark:text-slate-200">
                Considerar inativo após
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {RECURRING_INACTIVITY_PRESETS.map((days) => (
                  <button
                    key={days}
                    type="button"
                    data-testid={`recurring-days-${days}`}
                    aria-pressed={config.inactivityDays === days}
                    onClick={() => updateConfig({ ...config, inactivityDays: days })}
                    className={`min-h-[38px] rounded-lg font-mono tabular-nums font-medium border transition-colors cursor-pointer ${
                      config.inactivityDays === days
                        ? 'bg-emerald-700 border-emerald-700 text-white'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {days}d
                  </button>
                ))}
              </div>
            </div>

            {/* Cooldown Days */}
            <div className="space-y-1.5">
              <p className="font-semibold text-slate-700 dark:text-slate-200">
                Pausa mínima (não ser enxerido)
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {RECURRING_COOLDOWN_PRESETS.map((days) => (
                  <button
                    key={days}
                    type="button"
                    aria-pressed={config.minCooldownDays === days}
                    onClick={() => updateConfig({ ...config, minCooldownDays: days })}
                    className={`min-h-[38px] rounded-lg font-mono tabular-nums font-medium border transition-colors cursor-pointer ${
                      config.minCooldownDays === days
                        ? 'bg-slate-900 dark:bg-emerald-600 border-slate-900 dark:border-emerald-600 text-white'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {days}d
                  </button>
                ))}
              </div>
            </div>

            {/* Responsible Mascot */}
            <div className="space-y-1.5 md:col-span-2">
              <p className="font-semibold text-slate-700 dark:text-slate-200">
                Mascote responsável por avisar e cuidar da recompra
              </p>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'verdinho', label: 'Verdinho' },
                  { id: 'laranjinha', label: 'Laranjinha' },
                  ...agents.map((a) => ({ id: a.id, label: a.name, agent: a })),
                ].map((opt) => {
                  const active = config.assignedMascotId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateConfig({ ...config, assignedMascotId: opt.id })}
                      className={`inline-flex items-center gap-1.5 px-2.5 min-h-[40px] rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {'agent' in opt && opt.agent ? (
                        <AgentMascot agent={opt.agent} size={22} interactive={false} />
                      ) : opt.id === 'laranjinha' ? (
                        <OrangeMascot size={22} interactive={false} />
                      ) : (
                        <GreenMascot size={22} interactive={false} />
                      )}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Approach Mode */}
            <div className="space-y-1.5 md:col-span-2">
              <p className="font-semibold text-slate-700 dark:text-slate-200">
                Estilo padrão de abordagem
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {MODE_OPTIONS.map((opt) => {
                  const active = config.actionMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`recurring-mode-${opt.id}`}
                      aria-pressed={active}
                      onClick={() => updateConfig({ ...config, actionMode: opt.id })}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/50 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <p className="font-semibold text-xs">{opt.label}</p>
                      <p className="mt-0.5 text-[11px] opacity-80 leading-snug">{opt.shortDesc}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      {feedback && (
        <div
          role="status"
          className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs font-medium rounded-lg px-4 py-2.5 flex items-center gap-2"
        >
          <Sparkles className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
          <span>{feedback}</span>
        </div>
      )}
      {errorMsg && (
        <div
          role="alert"
          className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 text-xs font-medium rounded-lg px-4 py-2.5"
        >
          {errorMsg}
        </div>
      )}

      {/* Inactive Loyal Customer List */}
      {visibleItems.length === 0 ? (
        <section className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-6 text-center space-y-2">
          <div className="flex justify-center">{renderGuardianMascot(42)}</div>
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Nenhum cliente fixo fora do ciclo de {config.inactivityDays} dias
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Clientes com fatura paga, etapa “Fechado” ou tags como <span className="font-mono">fixo</span> / <span className="font-mono">VIP</span> aparecem aqui automaticamente quando ficam meses sem comprar.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {visibleItems.map((item) => {
            const draft =
              draftOverrides[item.leadId] ??
              buildRecurringCustomerMessage(item, config.actionMode, companyName);
            const isBusy = busyLeadId === item.leadId;

            return (
              <article
                key={item.leadId}
                data-testid={`recurring-customer-${item.leadId}`}
                className={`bg-white dark:bg-slate-900 border rounded-xl p-4 space-y-3 ${
                  item.isSnoozed
                    ? 'border-slate-200 dark:border-slate-800 opacity-70'
                    : item.urgency === 'critico'
                      ? 'border-amber-300 dark:border-amber-800'
                      : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.name}
                      </h4>
                      <span
                        className={`text-[11px] font-mono font-semibold tabular-nums ${
                          item.urgency === 'critico'
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {item.daysInactive}d sem comprar (~{item.monthsSkipped}{' '}
                        {item.monthsSkipped === 1 ? 'mês' : 'meses'})
                      </span>
                      {item.onCooldown && (
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          · Em pausa anti-enxerido
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono tabular-nums">{item.phone}</span>
                      <span>{REASON_LABELS[item.reasonTag]}</span>
                      <span className="inline-flex items-center gap-1">
                        <ShoppingBag className="w-3 h-3" />
                        {item.lastItemName}
                      </span>
                      {item.totalPaidBRL > 0 && (
                        <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
                          {formatBRL(item.totalPaidBRL)} pagos
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenLeadConversation(item.leadId)}
                    className="self-start inline-flex items-center gap-1 px-2.5 min-h-[34px] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer shrink-0"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Abrir chat
                  </button>
                </div>

                {/* Editable Gentle Message / Internal Alert */}
                <div className="space-y-1">
                  <label
                    htmlFor={`rec-msg-${item.leadId}`}
                    className="block text-[11px] font-medium text-slate-500 dark:text-slate-400"
                  >
                    {config.actionMode === 'avisar_colaborador'
                      ? 'Lembrete interno para o colaborador (não enviado ao cliente):'
                      : config.actionMode === 'oferecer_item'
                        ? 'Sugestão de oferta leve de recompra:'
                        : 'Mensagem de check-in leve (sem pressão):'}
                  </label>
                  <textarea
                    id={`rec-msg-${item.leadId}`}
                    rows={2}
                    value={draft}
                    onChange={(e) =>
                      setDraftOverrides((prev) => ({ ...prev, [item.leadId]: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid={`recurring-notify-${item.leadId}`}
                    onClick={() => void handleNotifyCollaborator(item)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    {copiedLeadId === item.leadId ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <BellRing className="w-3.5 h-3.5" />
                    )}
                    {copiedLeadId === item.leadId ? 'Lembrete copiado' : 'Avisar colaborador'}
                  </button>

                  {config.actionMode !== 'avisar_colaborador' && (
                    <button
                      type="button"
                      disabled={isBusy || item.onCooldown}
                      onClick={() => void handleSendToCustomer(item)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[40px] text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {isBusy
                        ? 'Enviando...'
                        : config.actionMode === 'oferecer_item'
                          ? 'Oferecer no WhatsApp'
                          : 'Mandar oi leve'}
                    </button>
                  )}

                  {item.isSnoozed ? (
                    <button
                      type="button"
                      onClick={() => handleUnsnooze(item)}
                      className="inline-flex items-center gap-1 px-2.5 min-h-[40px] text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Reativar aviso
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSnooze(item)}
                      className="inline-flex items-center gap-1 px-2.5 min-h-[40px] text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      Adiar 30d
                    </button>
                  )}

                  <span className="hidden sm:inline-flex items-center gap-1 ml-auto text-[11px] text-slate-400">
                    <Copy className="w-3 h-3" />
                    {item.assignee ? `Resp.: ${item.assignee}` : 'Sem responsável fixo'}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
