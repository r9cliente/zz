import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { MascotDuo } from './BrandMascots';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Layers,
  MessageSquare,
  RefreshCw,
  Send,
  Smartphone,
} from 'lucide-react';
import type { Invoice, Lead, LeadStage, WhatsAppSession } from '../../shared/consortium';
import type { CatalogProduct } from '../../shared/catalog';
import {
  DEFAULT_RECURRING_CUSTOMER_CONFIG,
  detectInactiveRecurringCustomers,
  getRecurringConfigStorageKey,
  getRecurringSnoozeStorageKey,
  parseRecurringCustomerConfig,
  parseRecurringSnoozeMap,
} from '../../shared/recurringCustomers';
import { RecurringCustomersPanel } from './RecurringCustomersPanel';
import {
  detectStalledLeads,
  type FollowUpConfig,
  type StageFollowUpRule,
  type TenantPlatformConfig,
} from '../../shared/agentPlatform';
import {
  DEFAULT_BULK_COOLDOWN_MIN,
  DEFAULT_SLA_CRITICAL_MIN,
  DEFAULT_SLA_WARNING_MIN,
  DEFAULT_STAGE_FOLLOWUP_RULES,
  FOLLOWUP_RULE_STAGES,
  isLeadOnFollowUpCooldown,
  isWithinQuietHours,
  resolveStageFollowUpDraft,
  type FollowUpRuleStage,
} from '../../shared/teamOps';
import { ApiError } from '../api';

interface FollowUpViewProps {
  tenantId?: string;
  leads: Lead[];
  invoices?: Invoice[];
  catalogItems?: CatalogProduct[];
  sessions: WhatsAppSession[];
  companyName: string;
  stageLabels?: Record<LeadStage, string>;
  categoryLabels?: Record<string, string>;
  platformConfig: TenantPlatformConfig;
  onSendFollowUp: (payload: {
    leadId: string;
    sessionId: string;
    message: string;
    triggerType?: 'manual' | 'stage_auto' | 'bulk';
    force?: boolean;
  }) => Promise<{ whatsappDelivered: boolean }>;
  onSendBulkFollowUp?: (payload: {
    leadIds: string[];
    sessionId: string;
    messageOverrides?: Record<string, string>;
    useStageTemplate?: boolean;
    force?: boolean;
  }) => Promise<{
    sentCount: number;
    skippedCount: number;
    errorCount: number;
    results: Array<{ leadId: string; leadName: string; status: 'sent' | 'skipped' | 'error'; reason?: string }>;
  }>;
  onSaveFollowUpConfig: (followUp: FollowUpConfig) => Promise<void>;
  onOpenLeadConversation: (leadId: string) => void;
}

const DEFAULT_STAGE_LABELS: Record<LeadStage, string> = {
  novo: 'Novo',
  qualificado: 'Qualificado',
  simulacao: 'Simulação',
  proposta: 'Proposta',
  fechado: 'Fechado',
};

const TEMPLATE_VARIABLES = ['{{nome}}', '{{valor}}', '{{categoria}}', '{{etapa}}', '{{empresa}}'] as const;

export function FollowUpView({
  tenantId = 'default',
  leads,
  invoices = [],
  catalogItems = [],
  sessions,
  companyName,
  stageLabels = DEFAULT_STAGE_LABELS,
  categoryLabels = {},
  platformConfig,
  onSendFollowUp,
  onSendBulkFollowUp,
  onSaveFollowUpConfig,
  onOpenLeadConversation,
}: FollowUpViewProps) {
  const [followUpTab, setFollowUpTab] = useState<'leads' | 'recorrentes'>('leads');
  const [selectedSessionId, setSelectedSessionId] = useState<string>(sessions[0]?.id ?? 'sess-1');
  const [draftOverrides, setDraftOverrides] = useState<Record<string, string>>({});
  const [sendingLeadId, setSendingLeadId] = useState<string | null>(null);
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [bulkSending, setBulkSending] = useState(false);
  const [forceQuietHours, setForceQuietHours] = useState(false);
  const [bulkSummary, setBulkSummary] = useState<{
    sentCount: number;
    skippedCount: number;
    errorCount: number;
    results: Array<{ leadId: string; leadName: string; status: 'sent' | 'skipped' | 'error'; reason?: string }>;
  } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingForceLead, setPendingForceLead] = useState<{
    leadId: string;
    message: string;
    reason: string;
  } | null>(null);

  const buildInitialRules = (): Record<FollowUpRuleStage, StageFollowUpRule> => ({
    novo: platformConfig.followUp.stageRules?.novo ?? { ...DEFAULT_STAGE_FOLLOWUP_RULES.novo },
    qualificado:
      platformConfig.followUp.stageRules?.qualificado ?? {
        ...DEFAULT_STAGE_FOLLOWUP_RULES.qualificado,
      },
    simulacao:
      platformConfig.followUp.stageRules?.simulacao ?? {
        ...DEFAULT_STAGE_FOLLOWUP_RULES.simulacao,
      },
    proposta:
      platformConfig.followUp.stageRules?.proposta ?? {
        ...DEFAULT_STAGE_FOLLOWUP_RULES.proposta,
      },
  });

  const [cfg, setCfg] = useState<FollowUpConfig>({
    ...platformConfig.followUp,
    slaWarningMinutes: platformConfig.followUp.slaWarningMinutes ?? DEFAULT_SLA_WARNING_MIN,
    slaCriticalMinutes: platformConfig.followUp.slaCriticalMinutes ?? DEFAULT_SLA_CRITICAL_MIN,
    bulkCooldownMinutes: platformConfig.followUp.bulkCooldownMinutes ?? DEFAULT_BULK_COOLDOWN_MIN,
    stageRules: buildInitialRules(),
  });
  const [stageRules, setStageRules] = useState<Record<FollowUpRuleStage, StageFollowUpRule>>(
    buildInitialRules,
  );
  const [activeRuleStage, setActiveRuleStage] = useState<FollowUpRuleStage>('novo');
  const [savingCfg, setSavingCfg] = useState(false);
  const [savedCfg, setSavedCfg] = useState(false);
  const [cfgError, setCfgError] = useState<string | null>(null);

  useEffect(() => {
    setCfg({
      ...platformConfig.followUp,
      slaWarningMinutes: platformConfig.followUp.slaWarningMinutes ?? DEFAULT_SLA_WARNING_MIN,
      slaCriticalMinutes: platformConfig.followUp.slaCriticalMinutes ?? DEFAULT_SLA_CRITICAL_MIN,
      bulkCooldownMinutes: platformConfig.followUp.bulkCooldownMinutes ?? DEFAULT_BULK_COOLDOWN_MIN,
      stageRules: buildInitialRules(),
    });
    setStageRules(buildInitialRules());
  }, [platformConfig.followUp]);

  const sentLeadIds = useMemo(
    () =>
      new Set(
        platformConfig.followUp.history
          .filter((h) => h.status === 'sent')
          .map((h) => h.leadId),
      ),
    [platformConfig.followUp.history],
  );

  const stalledLeads = useMemo(
    () => detectStalledLeads(leads, companyName, sentLeadIds),
    [leads, companyName, sentLeadIds],
  );

  const recurringInactiveCount = useMemo(() => {
    let cfgRec = DEFAULT_RECURRING_CUSTOMER_CONFIG;
    let snooze: Record<string, number> = {};
    if (typeof window !== 'undefined') {
      try {
        cfgRec = parseRecurringCustomerConfig(
          window.localStorage.getItem(getRecurringConfigStorageKey(tenantId)),
        );
        snooze = parseRecurringSnoozeMap(
          window.localStorage.getItem(getRecurringSnoozeStorageKey(tenantId)),
        );
      } catch {
        // fallback defaults
      }
    }
    return detectInactiveRecurringCustomers({
      leads,
      invoices,
      catalogItems,
      config: cfgRec,
      snoozeMap: snooze,
    }).filter((item) => !item.isSnoozed).length;
  }, [tenantId, leads, invoices, catalogItems, followUpTab]);

  const leadById = useMemo(() => {
    const map = new Map<string, Lead>();
    for (const l of leads) map.set(l.id, l);
    return map;
  }, [leads]);

  const quietHoursActive = isWithinQuietHours(cfg.quietHoursStart, cfg.quietHoursEnd);
  const cooldownMinutes = cfg.bulkCooldownMinutes ?? DEFAULT_BULK_COOLDOWN_MIN;
  const activeSession = sessions.find((s) => s.id === selectedSessionId) ?? sessions[0];

  const getStageTemplateForLead = (leadId: string, fallback: string): string => {
    const lead = leadById.get(leadId);
    if (!lead) return fallback;
    return resolveStageFollowUpDraft({
      lead,
      companyName,
      categoryLabel: categoryLabels[lead.category] ?? lead.category,
      stageLabel: stageLabels[lead.stage] ?? lead.stage,
      stageRules,
    });
  };

  const toggleSelectLead = (leadId: string) => {
    setSelectedLeadIds((prev) =>
      prev.includes(leadId) ? prev.filter((id) => id !== leadId) : [...prev, leadId],
    );
  };

  const selectHighPriority = () => {
    setSelectedLeadIds(
      stalledLeads.filter((item) => item.priority === 'alta').map((item) => item.leadId),
    );
  };

  const handleSendDraft = async (leadId: string, defaultDraft: string, force = false) => {
    const text = (draftOverrides[leadId] ?? defaultDraft).trim();
    if (text.length < 3) {
      setErrorMsg('A mensagem precisa ter pelo menos 3 caracteres.');
      return;
    }
    setSendingLeadId(leadId);
    setErrorMsg(null);
    setFeedback(null);
    setPendingForceLead(null);
    try {
      const res = await onSendFollowUp({
        leadId,
        sessionId: selectedSessionId,
        message: text,
        triggerType: 'manual',
        force,
      });
      setFeedback(
        res.whatsappDelivered
          ? 'Follow-up enviado e entregue no WhatsApp com sucesso!'
          : 'Follow-up registrado na conversa do lead (conecte o WhatsApp para entrega imediata no aparelho).',
      );
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.code === 'QUIET_HOURS' || err.code === 'COOLDOWN_ACTIVE')
      ) {
        setPendingForceLead({ leadId, message: text, reason: err.message });
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Falha ao enviar follow-up.');
      }
    } finally {
      setSendingLeadId(null);
    }
  };

  const handleSendBulk = async () => {
    if (!onSendBulkFollowUp || selectedLeadIds.length === 0) return;
    setBulkSending(true);
    setErrorMsg(null);
    setFeedback(null);
    setBulkSummary(null);
    try {
      const overrides: Record<string, string> = {};
      for (const id of selectedLeadIds) {
        if (draftOverrides[id]?.trim()) {
          overrides[id] = draftOverrides[id].trim();
        }
      }
      const res = await onSendBulkFollowUp({
        leadIds: selectedLeadIds,
        sessionId: selectedSessionId,
        messageOverrides: overrides,
        useStageTemplate: true,
        force: forceQuietHours,
      });
      setBulkSummary(res);
      setSelectedLeadIds([]);
      setFeedback(
        `Disparo em lote finalizado: ${res.sentCount} enviado${res.sentCount === 1 ? '' : 's'}, ${res.skippedCount} ignorado${res.skippedCount === 1 ? '' : 's'}${res.errorCount > 0 ? `, ${res.errorCount} erro${res.errorCount === 1 ? '' : 's'}` : ''}.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao disparar follow-ups em lote.');
    } finally {
      setBulkSending(false);
    }
  };

  const handleSaveConfig = async (e: FormEvent) => {
    e.preventDefault();
    const warnMin = Number(cfg.slaWarningMinutes ?? DEFAULT_SLA_WARNING_MIN);
    const critMin = Number(cfg.slaCriticalMinutes ?? DEFAULT_SLA_CRITICAL_MIN);
    if (critMin <= warnMin) {
      setCfgError('O tempo de SLA crítico deve ser maior que o alerta de atenção.');
      return;
    }
    setSavingCfg(true);
    setSavedCfg(false);
    setCfgError(null);
    try {
      await onSaveFollowUpConfig({
        ...cfg,
        slaWarningMinutes: warnMin,
        slaCriticalMinutes: critMin,
        bulkCooldownMinutes: Number(cfg.bulkCooldownMinutes ?? DEFAULT_BULK_COOLDOWN_MIN),
        stageRules,
        history: platformConfig.followUp.history,
      });
      setSavedCfg(true);
    } catch (err) {
      setCfgError(err instanceof Error ? err.message : 'Erro ao salvar régua de follow-up.');
    } finally {
      setSavingCfg(false);
    }
  };

  const activeRule = stageRules[activeRuleStage];

  return (
    <div className="space-y-6">
      {/* Per-Number Session Selector */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <MascotDuo size={34} status="respondendo" className="hidden sm:inline-flex shrink-0" />
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-emerald-600" />
              Follow-up por Etapa, SLA &amp; Lote
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Personalize templates por estágio do funil, evite duplicações com cooldown e dispare retomadas em lote com segurança.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sessions.map((sess) => {
            const active = sess.id === selectedSessionId;
            return (
              <button
                key={sess.id}
                type="button"
                onClick={() => setSelectedSessionId(sess.id)}
                className={`inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-600 text-emerald-800 dark:text-emerald-300'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>{sess.name}</span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {sess.connectedPhone || sess.phone || 'Sem número'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Compact 2-Tab Switcher: Leads Parados vs Clientes Fixos Inativos */}
      <nav
        aria-label="Modos de follow-up"
        data-testid="followup-tabs"
        className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-800 rounded-xl"
      >
        <button
          type="button"
          data-testid="followup-tab-leads"
          aria-pressed={followUpTab === 'leads'}
          onClick={() => setFollowUpTab('leads')}
          className={`flex-1 min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
            followUpTab === 'leads'
              ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-2xs border border-slate-200/80 dark:border-slate-700'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-transparent'
          }`}
        >
          <span>Leads parados</span>
          <span className="text-[11px] font-mono tabular-nums opacity-75">
            {stalledLeads.length}
          </span>
        </button>
        <button
          type="button"
          data-testid="followup-tab-recorrentes"
          aria-pressed={followUpTab === 'recorrentes'}
          onClick={() => setFollowUpTab('recorrentes')}
          className={`flex-1 min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
            followUpTab === 'recorrentes'
              ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-2xs border border-slate-200/80 dark:border-slate-700'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-transparent'
          }`}
        >
          <span>Clientes inativos</span>
          <span
            className={`text-[11px] font-mono tabular-nums ${
              recurringInactiveCount > 0 ? 'text-amber-700 dark:text-amber-400 font-bold' : 'opacity-75'
            }`}
          >
            {recurringInactiveCount}
          </span>
        </button>
      </nav>

      {followUpTab === 'recorrentes' ? (
        <RecurringCustomersPanel
          tenantId={tenantId}
          companyName={companyName}
          leads={leads}
          invoices={invoices}
          catalogItems={catalogItems}
          agents={platformConfig.agentTeam}
          selectedSessionId={selectedSessionId}
          followUpHistory={platformConfig.followUp.history}
          onSendFollowUp={onSendFollowUp}
          onOpenLeadConversation={onOpenLeadConversation}
        />
      ) : (
        <>

      {quietHoursActive && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200 text-xs rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            Horário de silêncio ativo ({cfg.quietHoursStart} às {cfg.quietHoursEnd}). Envios automáticos e em lote ficam bloqueados por proteção ao cliente.
          </span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
            <input
              type="checkbox"
              checked={forceQuietHours}
              onChange={(e) => setForceQuietHours(e.target.checked)}
              className="rounded border-amber-400"
            />
            Liberar envio forçado
          </label>
        </div>
      )}

      {pendingForceLead && (
        <div
          role="alert"
          className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <span>{pendingForceLead.reason}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPendingForceLead(null)}
              className="px-3 py-1 rounded border border-amber-300 dark:border-amber-700 font-medium cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() =>
                void handleSendDraft(pendingForceLead.leadId, pendingForceLead.message, true)
              }
              className="px-3 py-1 rounded bg-amber-700 text-white font-semibold hover:bg-amber-800 cursor-pointer"
            >
              Enviar mesmo assim
            </button>
          </div>
        </div>
      )}

      {feedback && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200 text-xs font-medium rounded-lg px-4 py-3 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {errorMsg && (
        <div
          role="alert"
          className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-800 dark:text-red-200 text-xs font-medium rounded-lg px-4 py-3"
        >
          {errorMsg}
        </div>
      )}

      {bulkSummary && bulkSummary.results.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Resultado do último lote ({bulkSummary.sentCount} enviados · {bulkSummary.skippedCount} ignorados · {bulkSummary.errorCount} erros)
            </h3>
            <button
              type="button"
              onClick={() => setBulkSummary(null)}
              className="text-xs text-slate-500 hover:underline cursor-pointer"
            >
              Fechar
            </button>
          </div>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs max-h-44 overflow-y-auto">
            {bulkSummary.results.map((r) => (
              <li key={r.leadId} className="py-1.5 flex items-center justify-between gap-2">
                <span className="font-medium text-slate-800 dark:text-slate-200">{r.leadName}</span>
                <span
                  className={
                    r.status === 'sent'
                      ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                      : r.status === 'error'
                        ? 'text-rose-700 dark:text-rose-400 font-medium'
                        : 'text-slate-500 dark:text-slate-400'
                  }
                >
                  {r.status === 'sent' ? 'Enviado' : r.reason || (r.status === 'error' ? 'Erro' : 'Ignorado')}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Stalled Leads with Batch Dispatch & Editable Drafts */}
        <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Leads Parados — Rascunhos Prontos para Revisão
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sessão ativa: {activeSession?.name ?? 'Principal'} · Cooldown anti-duplicação:{' '}
                {cooldownMinutes} min
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onSendBulkFollowUp && stalledLeads.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={selectHighPriority}
                    className="px-2.5 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-md hover:bg-amber-100 cursor-pointer"
                  >
                    Selecionar alta prioridade
                  </button>
                  {selectedLeadIds.length > 0 && (
                    <button
                      type="button"
                      disabled={bulkSending}
                      onClick={() => void handleSendBulk()}
                      data-testid="followup-send-bulk-btn"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-60"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {bulkSending
                        ? 'Disparando lote...'
                        : `Enviar ${selectedLeadIds.length} selecionado${selectedLeadIds.length === 1 ? '' : 's'}`}
                    </button>
                  )}
                </>
              )}
              <span className="text-xs font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {stalledLeads.length} oportunidades
              </span>
            </div>
          </div>

          {stalledLeads.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-700 p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Nenhum lead parado encontrado
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Todos os leads abertos receberam interação recente ou já foram fechados.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {stalledLeads.map((item) => {
                const draftVal = draftOverrides[item.leadId] ?? item.draftMessage;
                const isSending = sendingLeadId === item.leadId;
                const isSelected = selectedLeadIds.includes(item.leadId);
                const cooldown = isLeadOnFollowUpCooldown(
                  item.leadId,
                  platformConfig.followUp.history,
                  cooldownMinutes,
                );
                return (
                  <article
                    key={item.leadId}
                    className={`border rounded-xl p-4 space-y-3 transition-colors ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5">
                        {onSendBulkFollowUp && (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectLead(item.leadId)}
                            aria-label={`Selecionar ${item.leadName} para follow-up em lote`}
                            className="mt-1 w-4 h-4 rounded border-slate-300 text-emerald-700 cursor-pointer"
                          />
                        )}
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {item.leadName}
                            </h4>
                            <span
                              className={`text-[11px] font-semibold ${
                                item.priority === 'alta'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              Prioridade {item.priority}
                            </span>
                            {cooldown.onCooldown && (
                              <span className="text-[11px] font-mono text-sky-700 dark:text-sky-400">
                                Cooldown {cooldown.remainingMinutes} min
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                            {item.phone} · {stageLabels[item.stage] ?? item.stage} · {item.idleLabel}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenLeadConversation(item.leadId)}
                        className="inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-0 px-2.5 sm:px-0 -mr-1.5 sm:mr-0 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-700 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30 cursor-pointer shrink-0"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Ver conversa
                      </button>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 rounded-lg px-3 py-2">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        Última mensagem:{' '}
                      </span>
                      {item.lastMessagePreview}
                    </p>

                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor={`draft-${item.leadId}`}
                          className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                        >
                          Rascunho de follow-up (edite antes de enviar se desejar)
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftOverrides((prev) => ({
                              ...prev,
                              [item.leadId]: getStageTemplateForLead(item.leadId, item.draftMessage),
                            }))
                          }
                          className="inline-flex items-center min-h-[36px] sm:min-h-0 px-2 sm:px-0 rounded-md text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          Aplicar template da etapa
                        </button>
                      </div>
                      <textarea
                        id={`draft-${item.leadId}`}
                        rows={2}
                        value={draftVal}
                        onChange={(e) =>
                          setDraftOverrides((prev) => ({
                            ...prev,
                            [item.leadId]: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Proteção anti-duplicação no servidor · Pausa automática se o cliente responder
                      </span>
                      <button
                        type="button"
                        disabled={isSending}
                        onClick={() => void handleSendDraft(item.leadId, item.draftMessage)}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-60"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {isSending ? 'Enviando...' : 'Aprovar e enviar'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Automatic Rules + Stage Templates + Sent History */}
        <div className="lg:col-span-4 space-y-6">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Regras de Follow-up &amp; SLA
            </h3>
            <form onSubmit={(e) => void handleSaveConfig(e)} className="space-y-3.5">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfg.enabled}
                  onChange={(e) => setCfg({ ...cfg, enabled: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-700"
                />
                Ativar detecção automática de leads parados
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="fu-hours" className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Horas parado
                  </label>
                  <input
                    id="fu-hours"
                    type="number"
                    min={1}
                    max={168}
                    value={cfg.stalledThresholdHours}
                    onChange={(e) =>
                      setCfg({ ...cfg, stalledThresholdHours: Math.max(1, Number(e.target.value)) })
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="fu-attempts" className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Máx. tentativas
                  </label>
                  <input
                    id="fu-attempts"
                    type="number"
                    min={1}
                    max={10}
                    value={cfg.maxAttempts}
                    onChange={(e) =>
                      setCfg({ ...cfg, maxAttempts: Math.max(1, Number(e.target.value)) })
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="fu-sla-warn" className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    SLA atenção (min)
                  </label>
                  <input
                    id="fu-sla-warn"
                    type="number"
                    min={1}
                    max={1440}
                    value={cfg.slaWarningMinutes ?? DEFAULT_SLA_WARNING_MIN}
                    onChange={(e) =>
                      setCfg({ ...cfg, slaWarningMinutes: Math.max(1, Number(e.target.value)) })
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="fu-sla-crit" className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    SLA crítico (min)
                  </label>
                  <input
                    id="fu-sla-crit"
                    type="number"
                    min={2}
                    max={2880}
                    value={cfg.slaCriticalMinutes ?? DEFAULT_SLA_CRITICAL_MIN}
                    onChange={(e) =>
                      setCfg({ ...cfg, slaCriticalMinutes: Math.max(2, Number(e.target.value)) })
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label htmlFor="fu-qstart" className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Silêncio início
                  </label>
                  <input
                    id="fu-qstart"
                    type="time"
                    value={cfg.quietHoursStart}
                    onChange={(e) => setCfg({ ...cfg, quietHoursStart: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="fu-qend" className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Silêncio fim
                  </label>
                  <input
                    id="fu-qend"
                    type="time"
                    value={cfg.quietHoursEnd}
                    onChange={(e) => setCfg({ ...cfg, quietHoursEnd: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="col-span-2 space-y-1">
                  <label htmlFor="fu-cooldown" className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Cooldown entre disparos (min)
                  </label>
                  <input
                    id="fu-cooldown"
                    type="number"
                    min={5}
                    max={10080}
                    value={cfg.bulkCooldownMinutes ?? DEFAULT_BULK_COOLDOWN_MIN}
                    onChange={(e) =>
                      setCfg({ ...cfg, bulkCooldownMinutes: Math.max(5, Number(e.target.value)) })
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Per-Stage Auto Follow-Up Templates */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  <Layers className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Templates automáticos por etapa</span>
                </div>

                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
                  {FOLLOWUP_RULE_STAGES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setActiveRuleStage(st)}
                      className={`px-2 py-1 text-[11px] font-medium rounded cursor-pointer transition-colors ${
                        activeRuleStage === st
                          ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                      }`}
                    >
                      {stageLabels[st] ?? st}
                    </button>
                  ))}
                </div>

                <div className="space-y-2 p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950/50">
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activeRule.enabled}
                        onChange={(e) =>
                          setStageRules((prev) => ({
                            ...prev,
                            [activeRuleStage]: { ...prev[activeRuleStage], enabled: e.target.checked },
                          }))
                        }
                        className="rounded border-slate-300 text-emerald-700"
                      />
                      Ativo em {stageLabels[activeRuleStage] ?? activeRuleStage}
                    </label>
                    <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                      Após
                      <input
                        type="number"
                        min={1}
                        max={168}
                        value={activeRule.delayHours}
                        onChange={(e) =>
                          setStageRules((prev) => ({
                            ...prev,
                            [activeRuleStage]: {
                              ...prev[activeRuleStage],
                              delayHours: Math.max(1, Number(e.target.value)),
                            },
                          }))
                        }
                        className="w-12 px-1.5 py-0.5 text-[11px] font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                      />
                      h
                    </label>
                  </div>

                  <textarea
                    rows={3}
                    value={activeRule.template}
                    onChange={(e) =>
                      setStageRules((prev) => ({
                        ...prev,
                        [activeRuleStage]: { ...prev[activeRuleStage], template: e.target.value },
                      }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />

                  <div className="flex flex-wrap gap-1">
                    {TEMPLATE_VARIABLES.map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() =>
                          setStageRules((prev) => ({
                            ...prev,
                            [activeRuleStage]: {
                              ...prev[activeRuleStage],
                              template: `${prev[activeRuleStage].template}${prev[activeRuleStage].template.endsWith(' ') ? '' : ' '}${v}`,
                            },
                          }))
                        }
                        className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 cursor-pointer"
                      >
                        {v}
                      </button>
                    ))}
                  </div>

                  {/* Live WhatsApp Bubble Preview */}
                  {(() => {
                    const sampleLead =
                      leads.find((l) => l.stage === activeRuleStage) ?? leads[0] ?? null;
                    const sampleName = sampleLead?.name || 'Cliente Exemplo';
                    const sampleValue = sampleLead
                      ? sampleLead.creditAmount.toLocaleString('pt-BR', {
                          style: 'currency',
                          currency: 'BRL',
                        })
                      : 'R$ 2.500,00';
                    const sampleCategory = sampleLead
                      ? categoryLabels[sampleLead.category] ?? sampleLead.category
                      : 'Atendimento';
                    const previewText = (activeRule.template || '')
                      .replace(/\{\{nome\}\}/gi, sampleName)
                      .replace(/\{\{valor\}\}/gi, sampleValue)
                      .replace(/\{\{categoria\}\}/gi, sampleCategory)
                      .replace(/\{\{etapa\}\}/gi, stageLabels[activeRuleStage] ?? activeRuleStage)
                      .replace(/\{\{empresa\}\}/gi, companyName);
                    return (
                      <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 space-y-1">
                        <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                          Prévia WhatsApp · {sampleName}
                        </span>
                        <div className="rounded-lg rounded-tr-none bg-[#D9FDD3] dark:bg-[#005C4B] text-slate-900 dark:text-[#E9EDEF] px-2.5 py-1.5 text-[11.5px] leading-relaxed shadow-xs">
                          <p className="whitespace-pre-wrap break-words">
                            {previewText || 'Escreva uma mensagem acima para visualizar.'}
                          </p>
                          <p className="text-right text-[9.5px] font-mono tabular-nums text-slate-500 dark:text-[#99BEB7] mt-0.5">
                            agora ✓✓
                          </p>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="fu-strategy" className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Instrução de abordagem da IA
                </label>
                <textarea
                  id="fu-strategy"
                  rows={2}
                  value={cfg.strategyPrompt}
                  onChange={(e) => setCfg({ ...cfg, strategyPrompt: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                />
              </div>

              {cfgError && (
                <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">
                  {cfgError}
                </p>
              )}

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={savingCfg}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-emerald-700 hover:bg-slate-800 dark:hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {savingCfg ? 'Salvando...' : 'Salvar régua e templates'}
                </button>
                {savedCfg && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    <Check className="w-3.5 h-3.5" />
                    Salvo
                  </span>
                )}
              </div>
            </form>
          </section>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Histórico de Envios
              </h3>
              <Clock className="w-4 h-4 text-slate-400" />
            </div>
            {platformConfig.followUp.history.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Nenhum follow-up enviado ainda nesta sessão.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {platformConfig.followUp.history.slice(0, 8).map((h) => (
                  <li key={h.id} className="py-2.5 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {h.leadName}
                      </span>
                      <span
                        className={`font-mono text-[11px] shrink-0 ${
                          h.status === 'sent'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {h.status === 'sent'
                          ? h.triggerType === 'bulk' || h.triggerType === 'stage_auto'
                            ? 'Lote'
                            : 'Enviado'
                          : 'Erro'}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 line-clamp-2">{h.message}</p>
                    {h.errorMessage && (
                      <p className="text-red-700 dark:text-red-400">{h.errorMessage}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
