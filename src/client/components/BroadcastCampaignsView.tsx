import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Filter,
  Megaphone,
  MessageSquare,
  Pause,
  Play,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { formatBRL, type Lead, type LeadStage, type WhatsAppSession } from '../../shared/consortium';
import type { NichePreset } from '../../shared/niches';
import { SUPPORTED_TIMEZONES } from '../../shared/agentPlatform';
import {
  ALL_FUNNEL_STAGES,
  BROADCAST_STAGE_PRESETS,
  computeBroadcastSummary,
  countLeadsByStage,
  renderCampaignMessageForLead,
  type BroadcastCampaign,
  type BroadcastCampaignStatus,
} from '../../shared/broadcastCampaigns';
import { filterEligibleCampaignLeads } from '../../shared/opsHardening';
import { ApiError } from '../api';

interface BroadcastCampaignsViewProps {
  activeNiche: NichePreset;
  companyName: string;
  leads: Lead[];
  sessions: WhatsAppSession[];
  whatsappConnected: boolean;
  campaigns: BroadcastCampaign[];
  defaultTimezone: string;
  onCreateCampaign: (payload: {
    name: string;
    targetStages: LeadStage[];
    targetCategories?: string[];
    onlyActiveAiLeads?: boolean;
    sessionId: string;
    messageTemplate: string;
    scheduledDateIso: string;
    scheduledTimeSlot: string;
    timezone?: string;
    throttleDelaySec?: number;
    dispatchNow?: boolean;
  }) => Promise<BroadcastCampaign>;
  onUpdateCampaign: (
    campaignId: string,
    patch: Partial<{
      name: string;
      targetStages: LeadStage[];
      targetCategories: string[];
      onlyActiveAiLeads: boolean;
      sessionId: string;
      messageTemplate: string;
      scheduledDateIso: string;
      scheduledTimeSlot: string;
      timezone: string;
      throttleDelaySec: number;
      status: BroadcastCampaignStatus;
    }>,
  ) => Promise<BroadcastCampaign>;
  onDispatchCampaign: (campaignId: string, force?: boolean) => Promise<BroadcastCampaign>;
  onDeleteCampaign: (campaignId: string) => Promise<void>;
  onOpenLeadConversation: (leadId: string) => void;
}

const VARIABLE_TOKENS: Array<{ token: string; label: string }> = [
  { token: '{{primeiro_nome}}', label: 'Primeiro nome' },
  { token: '{{nome}}', label: 'Nome completo' },
  { token: '{{empresa}}', label: 'Empresa' },
  { token: '{{estagio}}', label: 'Estágio do funil' },
  { token: '{{categoria}}', label: 'Categoria / Serviço' },
  { token: '{{valor}}', label: 'Valor (R$)' },
  { token: '{{prazo}}', label: 'Prazo (meses)' },
];

function getDefaultTomorrowIso(): string {
  const tomorrow = new Date(Date.now() + 24 * 3600 * 1000);
  return `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(
    tomorrow.getDate(),
  ).padStart(2, '0')}`;
}

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`;
}

function formatDateBr(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

function renderFormattedWhatsAppText(text: string): ReactNode[] {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\*[^*\n]+\*)/g);
    return (
      <span key={lineIdx} className="block min-h-[1.15em]">
        {parts.map((part, partIdx) => {
          if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
            return (
              <strong key={partIdx} className="font-semibold text-slate-950">
                {part.slice(1, -1)}
              </strong>
            );
          }
          return <span key={partIdx}>{part}</span>;
        })}
      </span>
    );
  });
}

const STATUS_LABELS: Record<BroadcastCampaignStatus, { label: string; colorClass: string }> = {
  agendada: {
    label: 'Agendada',
    colorClass: 'text-emerald-700',
  },
  enviando: {
    label: 'Transmitindo',
    colorClass: 'text-sky-700',
  },
  concluida: {
    label: 'Concluída',
    colorClass: 'text-slate-700',
  },
  pausada: {
    label: 'Pausada',
    colorClass: 'text-amber-700',
  },
  cancelada: {
    label: 'Cancelada',
    colorClass: 'text-red-700',
  },
};

export function BroadcastCampaignsView({
  activeNiche,
  companyName,
  leads,
  sessions,
  whatsappConnected,
  campaigns,
  defaultTimezone,
  onCreateCampaign,
  onUpdateCampaign,
  onDispatchCampaign,
  onDeleteCampaign,
  onOpenLeadConversation,
}: BroadcastCampaignsViewProps) {
  // Composer state
  const [name, setName] = useState(
    `Retomada — ${activeNiche.stageLabels.simulacao} & ${activeNiche.stageLabels.proposta}`,
  );
  const [selectedStages, setSelectedStages] = useState<LeadStage[]>(['simulacao', 'proposta']);
  const [selectedCategory, setSelectedCategory] = useState<string>('todas');
  const [onlyActiveAiLeads, setOnlyActiveAiLeads] = useState<boolean>(false);
  const [sessionId, setSessionId] = useState<string>(sessions[0]?.id ?? 'sess-1');
  const [scheduledDateIso, setScheduledDateIso] = useState<string>(() => getDefaultTomorrowIso());
  const [scheduledTimeSlot, setScheduledTimeSlot] = useState<string>('10:00');
  const [timezone, setTimezone] = useState<string>(defaultTimezone || 'America/Sao_Paulo');
  const [throttleDelaySec, setThrottleDelaySec] = useState<number>(5);
  const [messageTemplate, setMessageTemplate] = useState<string>(
    BROADCAST_STAGE_PRESETS[1].template,
  );
  const [previewLeadId, setPreviewLeadId] = useState<string>('');

  // Submission & action states
  const [submitting, setSubmitting] = useState(false);
  const [dispatchingId, setDispatchingId] = useState<string | null>(null);
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>('');
  const [rescheduleTime, setRescheduleTime] = useState<string>('');
  const [expandedCampaignId, setExpandedCampaignId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'todas' | BroadcastCampaignStatus>('todas');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [dispatchGuardConfirm, setDispatchGuardConfirm] = useState<{
    campaignId: string;
    campaignName: string;
    message: string;
  } | null>(null);

  const stageCounts = useMemo(() => countLeadsByStage(leads), [leads]);

  const segmentedLeads = useMemo(
    () =>
      filterEligibleCampaignLeads(leads, {
        targetStages: selectedStages,
        targetCategories: selectedCategory === 'todas' ? [] : [selectedCategory],
        onlyActiveAiLeads,
      }),
    [leads, selectedStages, selectedCategory, onlyActiveAiLeads],
  );

  useEffect(() => {
    if (segmentedLeads.length > 0 && !segmentedLeads.some((l) => l.id === previewLeadId)) {
      setPreviewLeadId(segmentedLeads[0].id);
    }
  }, [segmentedLeads, previewLeadId]);

  const previewLead = useMemo(
    () => segmentedLeads.find((l) => l.id === previewLeadId) ?? segmentedLeads[0] ?? leads[0] ?? null,
    [segmentedLeads, previewLeadId, leads],
  );

  const renderedPreview = useMemo(() => {
    if (!previewLead) return messageTemplate;
    return renderCampaignMessageForLead(messageTemplate, previewLead, {
      companyName,
      niche: activeNiche,
    });
  }, [messageTemplate, previewLead, companyName, activeNiche]);

  const summary = useMemo(
    () => computeBroadcastSummary(campaigns, leads),
    [campaigns, leads],
  );

  const filteredCampaigns = useMemo(() => {
    if (statusFilter === 'todas') return campaigns;
    return campaigns.filter((c) => c.status === statusFilter);
  }, [campaigns, statusFilter]);

  const toggleStage = (stage: LeadStage) => {
    setSelectedStages((prev) =>
      prev.includes(stage) ? prev.filter((s) => s !== stage) : [...prev, stage],
    );
  };

  const applyPreset = (presetId: string) => {
    const preset = BROADCAST_STAGE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedStages(preset.recommendedStages);
    setScheduledTimeSlot(preset.recommendedTimeSlot);
    setMessageTemplate(preset.template);
    const stageNames = preset.recommendedStages
      .map((s) => activeNiche.stageLabels[s])
      .join(' & ');
    setName(`${preset.label} — ${stageNames}`);
  };

  const insertVariableToken = (token: string) => {
    setMessageTemplate((prev) => `${prev}${prev.endsWith(' ') || prev.length === 0 ? '' : ' '}${token}`);
  };

  const handleSubmitCampaign = async (e: FormEvent, dispatchNow: boolean) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      const created = await onCreateCampaign({
        name,
        targetStages: selectedStages,
        targetCategories: selectedCategory === 'todas' ? [] : [selectedCategory],
        onlyActiveAiLeads,
        sessionId,
        messageTemplate,
        scheduledDateIso,
        scheduledTimeSlot,
        timezone,
        throttleDelaySec,
        dispatchNow,
      });

      if (dispatchNow) {
        setExpandedCampaignId(created.id);
        setFeedback({
          type: 'ok',
          text: whatsappConnected
            ? `Campanha "${created.name}" transmitida agora para ${created.sentCount} lead(s) no WhatsApp!`
            : `Campanha "${created.name}" disparada e registrada nas conversas de ${created.sentCount} lead(s) do funil.`,
        });
      } else {
        setFeedback({
          type: 'ok',
          text: `Campanha "${created.name}" agendada para ${formatDateBr(
            created.scheduledDateIso,
          )} às ${created.scheduledTimeSlot} (${created.totalTargeted} leads no funil).`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível salvar a campanha.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDispatchExisting = async (camp: BroadcastCampaign, force = false) => {
    setDispatchingId(camp.id);
    setFeedback(null);
    setDispatchGuardConfirm(null);
    try {
      const updated = await onDispatchCampaign(camp.id, force);
      setExpandedCampaignId(updated.id);
      setFeedback({
        type: 'ok',
        text: `Transmissão "${updated.name}" concluída para ${updated.sentCount} lead(s) dos estágios selecionados.`,
      });
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.code === 'QUIET_HOURS' || err.code === 'ALREADY_COMPLETED')
      ) {
        setDispatchGuardConfirm({
          campaignId: camp.id,
          campaignName: camp.name,
          message: err.message,
        });
      } else {
        setFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'Falha ao disparar campanha.',
        });
      }
    } finally {
      setDispatchingId(null);
    }
  };

  const handleSaveReschedule = async (campId: string) => {
    setFeedback(null);
    try {
      const updated = await onUpdateCampaign(campId, {
        scheduledDateIso: rescheduleDate,
        scheduledTimeSlot: rescheduleTime,
        status: 'agendada',
      });
      setReschedulingId(null);
      setFeedback({
        type: 'ok',
        text: `Horário da campanha "${updated.name}" reagendado para ${formatDateBr(
          updated.scheduledDateIso,
        )} às ${updated.scheduledTimeSlot}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível reagendar a campanha.',
      });
    }
  };

  const handleTogglePause = async (camp: BroadcastCampaign) => {
    const nextStatus: BroadcastCampaignStatus =
      camp.status === 'pausada' ? 'agendada' : 'pausada';
    try {
      const updated = await onUpdateCampaign(camp.id, { status: nextStatus });
      setFeedback({
        type: 'ok',
        text:
          updated.status === 'pausada'
            ? `Campanha "${updated.name}" pausada.`
            : `Agendamento da campanha "${updated.name}" retomado.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao atualizar status da campanha.',
      });
    }
  };

  const handleDelete = async (camp: BroadcastCampaign) => {
    try {
      await onDeleteCampaign(camp.id);
      setFeedback({
        type: 'ok',
        text: `Campanha "${camp.name}" removida.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao remover campanha.',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <section
        aria-label="Resumo de campanhas de transmissão"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">Campanhas agendadas</p>
          <p
            data-testid="campaigns-scheduled-count"
            className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums"
          >
            {summary.scheduledCount}
          </p>
          <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium truncate">
            {summary.nextScheduledLabel
              ? `Próximo disparo: ${summary.nextScheduledLabel}`
              : 'Nenhum disparo pendente'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Público no recorte atual do funil
          </p>
          <p
            data-testid="campaigns-segmented-leads-count"
            className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums"
          >
            {segmentedLeads.length}{' '}
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
              de {summary.activeFunnelLeadsCount} leads
            </span>
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {selectedStages.length} estágio(s) · leads perdidos excluídos automaticamente
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">Mensagens transmitidas</p>
          <p
            data-testid="campaigns-total-sent"
            className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums"
          >
            {summary.totalSentMessages}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Em {summary.completedCount} campanha(s) concluída(s)
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">Cadência segura anti-bloqueio</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {throttleDelaySec}s
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Intervalo automático entre envios no WhatsApp
          </p>
        </div>
      </section>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`px-4 py-3 rounded-lg border text-xs font-medium flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Dispatch Guard Confirmation Banner (QUIET_HOURS / ALREADY_COMPLETED) */}
      {dispatchGuardConfirm && (
        <div
          role="alert"
          className="px-4 py-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-xs flex flex-wrap items-center justify-between gap-3"
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
            <span>
              <strong>{dispatchGuardConfirm.campaignName}:</strong> {dispatchGuardConfirm.message}
            </span>
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDispatchGuardConfirm(null)}
              className="px-2.5 py-1.5 rounded-md border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-amber-900 dark:text-amber-200 font-medium cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={dispatchingId !== null}
              onClick={() => {
                const target = campaigns.find((c) => c.id === dispatchGuardConfirm.campaignId);
                if (target) void handleDispatchExisting(target, true);
              }}
              className="px-3 py-1.5 rounded-md bg-amber-700 hover:bg-amber-800 text-white font-semibold cursor-pointer disabled:opacity-60"
            >
              Confirmar envio mesmo assim
            </button>
          </div>
        </div>
      )}

      {/* Campaign Builder + Live Preview Split */}
      <form
        onSubmit={(e) => void handleSubmitCampaign(e, false)}
        className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start"
      >
        {/* Left 7 Cols: Funnel Stage Segmenter + Schedule Configuration + Message Editor */}
        <div className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-6">
          <div className="space-y-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="space-y-0.5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Nova Campanha de Transmissão por Estágio do Funil</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Segmente leads pelas etapas do CRM Kanban e programe a data e o horário exatos do disparo. Leads marcados como perdidos ficam fora do envio automático.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-500 mr-1">
                Modelos por etapa:
              </span>
              {BROADCAST_STAGE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/70 rounded-md transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* 1. Campaign Name & WhatsApp Number */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-7 space-y-1">
              <label htmlFor="camp-name" className="block text-xs font-semibold text-slate-700">
                Nome da campanha
              </label>
              <input
                id="camp-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Retomada de Propostas em Aberto"
                className="w-full px-3 py-2 text-xs sm:text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="sm:col-span-5 space-y-1">
              <label htmlFor="camp-session" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Número WhatsApp remetente
              </label>
              <select
                id="camp-session"
                value={sessionId}
                onChange={(e) => setSessionId(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {sessions.map((sess) => (
                  <option key={sess.id} value={sess.id}>
                    {sess.name} ({sess.connectedPhone || sess.phone || 'Padrão'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 2. Funnel Stage Segmentation */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-emerald-600" />
                  1. Segmentação por Estágio do Funil ({activeNiche.name})
                </p>
                <p className="text-[11px] text-slate-500">
                  Clique nos estágios do funil que devem receber esta transmissão.
                </p>
              </div>

              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedStages(['novo', 'qualificado', 'simulacao', 'proposta'])
                  }
                  className="font-semibold text-emerald-700 hover:underline cursor-pointer"
                >
                  Estágios abertos
                </button>
                <span className="text-slate-300">·</span>
                <button
                  type="button"
                  onClick={() => setSelectedStages([...ALL_FUNNEL_STAGES])}
                  className="font-semibold text-slate-600 hover:underline cursor-pointer"
                >
                  Todos ({leads.length})
                </button>
              </div>
            </div>

            <div
              role="group"
              aria-label="Estágios do funil para segmentação"
              className="grid grid-cols-2 sm:grid-cols-5 gap-2.5"
            >
              {ALL_FUNNEL_STAGES.map((stageKey) => {
                const isSelected = selectedStages.includes(stageKey);
                const count = stageCounts[stageKey];
                const label = activeNiche.stageLabels[stageKey] ?? stageKey;
                return (
                  <button
                    key={stageKey}
                    type="button"
                    aria-pressed={isSelected}
                    data-testid={`stage-filter-${stageKey}`}
                    onClick={() => toggleStage(stageKey)}
                    className={`text-left p-3 rounded-xl border transition-colors flex flex-col justify-between gap-2 cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-600 ring-1 ring-emerald-600/20'
                        : 'bg-white dark:bg-slate-950/60 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                        {stageKey}
                      </span>
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center text-[10px] ${
                          isSelected
                            ? 'bg-emerald-600 text-white'
                            : 'border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-transparent'
                        }`}
                      >
                        <Check className="w-3 h-3" />
                      </span>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug line-clamp-1">
                        {label}
                      </p>
                      <p className="text-xs font-mono tabular-nums text-emerald-700 font-semibold mt-0.5">
                        {count} {count === 1 ? 'lead' : 'leads'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Category & Human Pause Refinements */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1 items-center">
              <div className="sm:col-span-5">
                <label htmlFor="camp-category" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Filtrar por categoria do nicho (opcional)
                </label>
                <select
                  id="camp-category"
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value="todas">Todas as categorias ({activeNiche.categories.length})</option>
                  {activeNiche.categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      Apenas: {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-7 pt-3 sm:pt-4">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyActiveAiLeads}
                    onChange={(e) => setOnlyActiveAiLeads(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                  />
                  <span>
                    Ignorar conversas assumidas manualmente (enviar apenas para leads com IA ativa)
                  </span>
                </label>
              </div>
            </div>
          </div>

          {/* 3. Schedule Date, Time Slot & Cadence */}
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-emerald-600" />
                  2. Agendamento de Data, Horário e Cadência
                </p>
                <p className="text-[11px] text-slate-500">
                  Defina quando a transmissão deve iniciar automaticamente.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setScheduledDateIso(getTodayIso());
                    setScheduledTimeSlot('18:00');
                  }}
                  className="px-2 py-1 font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
                >
                  Hoje 18:00
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScheduledDateIso(getDefaultTomorrowIso());
                    setScheduledTimeSlot('09:30');
                  }}
                  className="px-2 py-1 font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
                >
                  Amanhã 09:30
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScheduledDateIso(getDefaultTomorrowIso());
                    setScheduledTimeSlot('14:30');
                  }}
                  className="px-2 py-1 font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
                >
                  Amanhã 14:30
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="camp-date" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Data do disparo
                </label>
                <input
                  id="camp-date"
                  type="date"
                  required
                  value={scheduledDateIso}
                  onChange={(e) => setScheduledDateIso(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="camp-time" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Horário programado (HH:MM)
                </label>
                <input
                  id="camp-time"
                  type="time"
                  required
                  value={scheduledTimeSlot}
                  onChange={(e) => setScheduledTimeSlot(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="camp-timezone" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Fuso horário da operação
                </label>
                <select
                  id="camp-timezone"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  {SUPPORTED_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="camp-throttle" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Cadência segura entre envios
                </label>
                <select
                  id="camp-throttle"
                  value={throttleDelaySec}
                  onChange={(e) => setThrottleDelaySec(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 font-mono"
                >
                  <option value={3}>3 seg por lead (Rápido)</option>
                  <option value={5}>5 seg por lead (Recomendado)</option>
                  <option value={8}>8 seg por lead (Conservador)</option>
                  <option value={15}>15 seg por lead (Ultra seguro)</option>
                  <option value={30}>30 seg por lead (Lote lento)</option>
                </select>
              </div>
            </div>
          </div>

          {/* 4. Message Template with Dynamic Variables */}
          <div className="space-y-2.5 pt-4 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="camp-message" className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                3. Mensagem da Transmissão (personalizada por lead)
              </label>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                {messageTemplate.length} / 2000 caracteres
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-500 mr-1">Inserir variável:</span>
              {VARIABLE_TOKENS.map((item) => (
                <button
                  key={item.token}
                  type="button"
                  onClick={() => insertVariableToken(item.token)}
                  className="px-2 py-1 text-[11px] font-mono font-medium text-slate-700 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 border border-slate-200 rounded transition-colors cursor-pointer"
                >
                  {item.token}
                </button>
              ))}
            </div>

            <textarea
              id="camp-message"
              rows={5}
              required
              value={messageTemplate}
              onChange={(e) => setMessageTemplate(e.target.value)}
              placeholder="Digite a mensagem usando variáveis como {{primeiro_nome}}, {{estagio}} e {{valor}}..."
              className="w-full px-3 py-2.5 text-xs sm:text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          {/* Actions: Schedule vs Dispatch Immediately */}
          <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              disabled={submitting || segmentedLeads.length === 0}
              onClick={(e) => void handleSubmitCampaign(e, true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4 text-emerald-700" />
              Criar e Disparar Agora ({segmentedLeads.length})
            </button>

            <button
              type="submit"
              disabled={submitting || selectedStages.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              <Calendar className="w-4 h-4" />
              {submitting
                ? 'Salvando...'
                : `Agendar para ${formatDateBr(scheduledDateIso)} às ${scheduledTimeSlot}`}
            </button>
          </div>
        </div>

        {/* Right 5 Cols: Real-Time WhatsApp Preview & Segmented Audience Inspector */}
        <aside className="xl:col-span-5 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5" />
                  Prévia em Tempo Real no WhatsApp
                </p>
                <p className="text-[11px] text-slate-500">
                  Veja como a mensagem chegará para cada lead do estágio selecionado
                </p>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                {renderedPreview.length} chars
              </span>
            </div>

            <div className="p-4 space-y-3">
              <div className="space-y-1">
                <label htmlFor="camp-preview-lead" className="block text-xs font-medium text-slate-700">
                  Simular variáveis com o lead:
                </label>
                <select
                  id="camp-preview-lead"
                  value={previewLead?.id ?? ''}
                  onChange={(e) => setPreviewLeadId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                >
                  {segmentedLeads.length === 0 ? (
                    <option value="">Nenhum lead nos estágios selecionados</option>
                  ) : (
                    segmentedLeads.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} — {activeNiche.stageLabels[l.stage]} ({formatBRL(l.creditAmount)})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="p-3.5 rounded-xl bg-[#f6f5f0] dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div
                  data-testid="campaign-whatsapp-preview"
                  className="ml-auto max-w-[95%] bg-emerald-50 dark:bg-emerald-950/85 border border-emerald-200 dark:border-emerald-800/60 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 dark:text-emerald-50 leading-relaxed space-y-0.5"
                >
                  {renderFormattedWhatsAppText(renderedPreview)}
                  <p className="pt-1 text-[10px] font-mono tabular-nums text-slate-400 dark:text-emerald-300/75 text-right">
                    {scheduledTimeSlot} ✓✓
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Segmented Leads List for the Active Funnel Stages */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-emerald-700" />
                Destinatários nos estágios selecionados
              </h3>
              <span className="text-xs font-mono font-semibold text-emerald-700 tabular-nums">
                {segmentedLeads.length} lead(s)
              </span>
            </div>

            {segmentedLeads.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                Selecione outros estágios do funil acima para visualizar os leads destinatários.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                {segmentedLeads.map((lead) => (
                  <li
                    key={lead.id}
                    className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">{lead.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {activeNiche.stageLabels[lead.stage]} · {lead.phone}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums shrink-0">
                      {formatBRL(lead.creditAmount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </form>

      {/* Scheduled & Dispatched Campaigns Queue */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Fila de Agendamentos e Histórico de Transmissões
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Acompanhe campanhas programadas, reagende horários ou dispare imediatamente para o funil.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filtrar campanhas por status"
            className="inline-flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200/70"
          >
            {(
              [
                { id: 'todas' as const, label: `Todas (${campaigns.length})` },
                { id: 'agendada' as const, label: 'Agendadas' },
                { id: 'concluida' as const, label: 'Concluídas' },
                { id: 'pausada' as const, label: 'Pausadas' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={statusFilter === tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredCampaigns.length === 0 ? (
          <div className="border border-dashed border-slate-200 rounded-xl p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Nenhuma campanha encontrada para este filtro
            </p>
            <p className="text-xs text-slate-500">
              Use o formulário acima para segmentar estágios do funil e agendar uma nova transmissão.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredCampaigns.map((camp) => {
              const statusMeta = STATUS_LABELS[camp.status] ?? STATUS_LABELS.agendada;
              const isExpanded = expandedCampaignId === camp.id;
              const isRescheduling = reschedulingId === camp.id;
              const isDispatching = dispatchingId === camp.id;
              const sessionObj = sessions.find((s) => s.id === camp.sessionId);

              return (
                <article
                  key={camp.id}
                  data-testid={`campaign-card-${camp.id}`}
                  className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4 bg-slate-50/30 dark:bg-slate-950/40"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                        <span className={`font-bold ${statusMeta.colorClass}`}>
                          ● {statusMeta.label}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="inline-flex items-center gap-1 font-mono text-slate-700 font-semibold">
                          <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                          {formatDateBr(camp.scheduledDateIso)} às {camp.scheduledTimeSlot}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <Smartphone className="w-3.5 h-3.5" />
                          {sessionObj?.name ?? 'WhatsApp Principal'}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono text-slate-500">
                          Cadência {camp.throttleDelaySec}s
                        </span>
                      </div>

                      <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                        {camp.name}
                      </h3>

                      <p className="text-xs text-slate-600">
                        <span className="font-semibold text-slate-800">Estágios do funil: </span>
                        {camp.targetStages
                          .map((st) => activeNiche.stageLabels[st] ?? st)
                          .join(' · ')}
                      </p>

                      <p className="text-xs text-slate-500 line-clamp-2 italic">
                        “{camp.messageTemplate.replace(/\n+/g, ' ')}”
                      </p>
                    </div>

                    {/* Right Metrics + Actions */}
                    <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-3 shrink-0">
                      <div className="text-left lg:text-right text-xs font-mono tabular-nums">
                        {camp.status === 'concluida' ? (
                          <p className="font-semibold text-emerald-700">
                            {camp.sentCount} enviadas · {camp.totalTargeted} leads
                          </p>
                        ) : (
                          <p className="font-semibold text-slate-800">
                            Alvo: {camp.totalTargeted} lead(s) no funil
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {camp.status !== 'concluida' && (
                          <>
                            <button
                              type="button"
                              disabled={isDispatching}
                              onClick={() => void handleDispatchExisting(camp)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Send className="w-3.5 h-3.5" />
                              {isDispatching ? 'Disparando...' : 'Disparar Agora'}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (isRescheduling) {
                                  setReschedulingId(null);
                                } else {
                                  setReschedulingId(camp.id);
                                  setRescheduleDate(camp.scheduledDateIso);
                                  setRescheduleTime(camp.scheduledTimeSlot);
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                            >
                              <Clock className="w-3.5 h-3.5 text-emerald-700" />
                              Reagendar
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleTogglePause(camp)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                            >
                              {camp.status === 'pausada' ? (
                                <>
                                  <Play className="w-3.5 h-3.5 text-emerald-700" />
                                  Retomar
                                </>
                              ) : (
                                <>
                                  <Pause className="w-3.5 h-3.5 text-amber-600" />
                                  Pausar
                                </>
                              )}
                            </button>
                          </>
                        )}

                        {camp.recipientLogs.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCampaignId(isExpanded ? null : camp.id)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                          >
                            <span>Destinatários ({camp.recipientLogs.length})</span>
                            <ChevronDown
                              className={`w-3.5 h-3.5 transition-transform ${
                                isExpanded ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                        )}

                        <button
                          type="button"
                          aria-label={`Excluir campanha ${camp.name}`}
                          onClick={() => void handleDelete(camp)}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Inline Reschedule Bar */}
                  {isRescheduling && (
                    <div className="pt-3 border-t border-slate-200 flex flex-wrap items-end gap-3 bg-white p-3 rounded-lg">
                      <div>
                        <label
                          htmlFor={`resched-date-${camp.id}`}
                          className="block text-[11px] font-medium text-slate-600 mb-1"
                        >
                          Nova data
                        </label>
                        <input
                          id={`resched-date-${camp.id}`}
                          type="date"
                          value={rescheduleDate}
                          onChange={(e) => setRescheduleDate(e.target.value)}
                          className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`resched-time-${camp.id}`}
                          className="block text-[11px] font-medium text-slate-600 mb-1"
                        >
                          Novo horário
                        </label>
                        <input
                          id={`resched-time-${camp.id}`}
                          type="time"
                          value={rescheduleTime}
                          onChange={(e) => setRescheduleTime(e.target.value)}
                          className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleSaveReschedule(camp.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Salvar novo horário
                      </button>
                      <button
                        type="button"
                        onClick={() => setReschedulingId(null)}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}

                  {/* Expanded Recipient Delivery Report */}
                  {isExpanded && camp.recipientLogs.length > 0 && (
                    <div className="pt-3 border-t border-slate-200 space-y-2">
                      <p className="text-xs font-semibold text-slate-800">
                        Relatório de entrega por lead ({camp.recipientLogs.length})
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {camp.recipientLogs.map((log) => (
                          <div
                            key={`${camp.id}-${log.leadId}`}
                            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-1.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <span className="font-semibold text-slate-900 dark:text-slate-100">{log.leadName}</span>
                                <span className="text-slate-400"> · </span>
                                <span className="text-slate-500">
                                  {activeNiche.stageLabels[log.stage] ?? log.stage}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => onOpenLeadConversation(log.leadId)}
                                className="font-semibold text-emerald-700 hover:underline cursor-pointer"
                              >
                                Abrir conversa →
                              </button>
                            </div>
                            <p className="text-slate-600 line-clamp-2 text-[11px]">
                              {log.renderedMessage.replace(/\n+/g, ' ')}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
