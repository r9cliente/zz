import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  AlertTriangle,
  Ban,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Download,
  Filter,
  Loader2,
  Megaphone,
  MessageSquare,
  Pause,
  Play,
  RotateCcw,
  Search,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { formatBRL, type Lead, type LeadStage, type WhatsAppSession } from '../../shared/consortium';
import type { NichePreset } from '../../shared/niches';
import { SUPPORTED_TIMEZONES } from '../../shared/agentPlatform';
import {
  ALL_FUNNEL_STAGES,
  BROADCAST_STAGE_PRESETS,
  buildCampaignDeliveryCsv,
  buildCampaignsSummaryCsv,
  buildDuplicateCampaignDraft,
  computeBroadcastSummary,
  computeCampaignDeliveryRate,
  countLeadsByStage,
  estimateCampaignDurationSec,
  filterAndSortBroadcastCampaigns,
  findUnknownCampaignTokens,
  formatCampaignDurationLabel,
  hasUnclosedCampaignBraces,
  renderCampaignMessageForLead,
  type BroadcastCampaign,
  type BroadcastCampaignSortKey,
  type BroadcastCampaignStatus,
} from '../../shared/broadcastCampaigns';
import { downloadCsvFile } from '../../shared/integrationsHardening';
import { filterEligibleCampaignLeads } from '../../shared/opsHardening';
import { safeCopyToClipboard } from '../utils/clipboard';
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

type PendingConfirmation =
  | { type: 'dispatch_new' }
  | { type: 'dispatch_existing'; campaign: BroadcastCampaign }
  | { type: 'cancel_campaign'; campaign: BroadcastCampaign }
  | { type: 'delete_campaign'; campaign: BroadcastCampaign };

type LogFilter = 'todos' | 'entregues' | 'registrados';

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
              <strong key={partIdx} className="font-semibold text-slate-950 dark:text-white">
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
    colorClass: 'text-emerald-700 dark:text-emerald-400',
  },
  enviando: {
    label: 'Transmitindo',
    colorClass: 'text-sky-700 dark:text-sky-400',
  },
  concluida: {
    label: 'Concluída',
    colorClass: 'text-slate-700 dark:text-slate-300',
  },
  pausada: {
    label: 'Pausada',
    colorClass: 'text-amber-700 dark:text-amber-400',
  },
  cancelada: {
    label: 'Cancelada',
    colorClass: 'text-red-700 dark:text-red-400',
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
  const [busyCampaignId, setBusyCampaignId] = useState<string | null>(null);
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>('');
  const [rescheduleTime, setRescheduleTime] = useState<string>('');
  const [expandedCampaignId, setExpandedCampaignId] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState<LogFilter>('todos');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Queue filters & sorting
  const [statusFilter, setStatusFilter] = useState<'todas' | BroadcastCampaignStatus>('todas');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<BroadcastCampaignSortKey>('scheduled_asc');

  // Feedback & confirmations
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);
  const [dispatchGuardConfirm, setDispatchGuardConfirm] = useState<{
    campaignId: string;
    campaignName: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (sessions.length > 0 && !sessions.some((s) => s.id === sessionId)) {
      setSessionId(sessions[0].id);
    }
  }, [sessions, sessionId]);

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

  const estimatedComposerDuration = useMemo(
    () => formatCampaignDurationLabel(estimateCampaignDurationSec(segmentedLeads.length, throttleDelaySec)),
    [segmentedLeads.length, throttleDelaySec],
  );

  const unknownTokens = useMemo(() => findUnknownCampaignTokens(messageTemplate), [messageTemplate]);
  const unclosedBraces = useMemo(() => hasUnclosedCampaignBraces(messageTemplate), [messageTemplate]);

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

  const filteredCampaigns = useMemo(
    () =>
      filterAndSortBroadcastCampaigns(campaigns, {
        status: statusFilter,
        search: searchQuery,
        sortBy,
        stageLabels: activeNiche.stageLabels,
      }),
    [campaigns, statusFilter, searchQuery, sortBy, activeNiche.stageLabels],
  );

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

  const handleCopyText = async (key: string, text: string, label: string) => {
    const ok = await safeCopyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      setFeedback({ type: 'ok', text: `${label} copiada para a área de transferência.` });
      setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 2200);
    } else {
      setFeedback({
        type: 'err',
        text: 'Não foi possível copiar automaticamente neste navegador.',
      });
    }
  };

  const handleExportQueueCsv = () => {
    if (filteredCampaigns.length === 0) {
      setFeedback({ type: 'err', text: 'Nenhuma campanha visível para exportar.' });
      return;
    }
    const csv = buildCampaignsSummaryCsv(filteredCampaigns, activeNiche);
    downloadCsvFile(`campanhas-disparo-${getTodayIso()}.csv`, csv);
    setFeedback({
      type: 'ok',
      text: `Relatório de ${filteredCampaigns.length} campanha(s) exportado em CSV seguro.`,
    });
  };

  const handleExportCampaignLogsCsv = (camp: BroadcastCampaign) => {
    if (camp.recipientLogs.length === 0) {
      setFeedback({ type: 'err', text: 'Esta campanha ainda não possui logs de entrega.' });
      return;
    }
    const csv = buildCampaignDeliveryCsv(camp, activeNiche);
    const safeSlug = camp.name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || camp.id;
    downloadCsvFile(`entrega-${safeSlug}-${getTodayIso()}.csv`, csv);
    setFeedback({
      type: 'ok',
      text: `Relatório de entrega de "${camp.name}" (${camp.recipientLogs.length} lead(s)) exportado em CSV.`,
    });
  };

  const executeCreateCampaign = async (dispatchNow: boolean) => {
    setFeedback(null);
    setPendingConfirm(null);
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
        setLogFilter('todos');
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
          )} às ${created.scheduledTimeSlot} (${created.totalTargeted} lead(s) no funil).`,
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

  const handleSubmitSchedule = async (e: FormEvent) => {
    e.preventDefault();
    await executeCreateCampaign(false);
  };

  const handleDispatchExisting = async (camp: BroadcastCampaign, force = false) => {
    setDispatchingId(camp.id);
    setBusyCampaignId(camp.id);
    setFeedback(null);
    setPendingConfirm(null);
    setDispatchGuardConfirm(null);
    try {
      const updated = await onDispatchCampaign(camp.id, force);
      setExpandedCampaignId(updated.id);
      setLogFilter('todos');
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
      setBusyCampaignId(null);
    }
  };

  const handleSaveReschedule = async (campId: string) => {
    setBusyCampaignId(campId);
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
    } finally {
      setBusyCampaignId(null);
    }
  };

  const handleUpdateStatus = async (camp: BroadcastCampaign, nextStatus: BroadcastCampaignStatus, okMessage: string) => {
    setBusyCampaignId(camp.id);
    setPendingConfirm(null);
    setFeedback(null);
    try {
      await onUpdateCampaign(camp.id, { status: nextStatus });
      setFeedback({ type: 'ok', text: okMessage });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao atualizar status da campanha.',
      });
    } finally {
      setBusyCampaignId(null);
    }
  };

  const handleDuplicate = async (camp: BroadcastCampaign) => {
    setBusyCampaignId(camp.id);
    setFeedback(null);
    try {
      const draft = buildDuplicateCampaignDraft(camp, getDefaultTomorrowIso());
      const created = await onCreateCampaign({
        ...draft,
        dispatchNow: false,
      });
      setFeedback({
        type: 'ok',
        text: `Campanha duplicada como "${created.name}" para ${formatDateBr(
          created.scheduledDateIso,
        )} às ${created.scheduledTimeSlot}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível duplicar a campanha.',
      });
    } finally {
      setBusyCampaignId(null);
    }
  };

  const handleDelete = async (camp: BroadcastCampaign) => {
    setBusyCampaignId(camp.id);
    setPendingConfirm(null);
    setFeedback(null);
    try {
      await onDeleteCampaign(camp.id);
      if (expandedCampaignId === camp.id) setExpandedCampaignId(null);
      if (reschedulingId === camp.id) setReschedulingId(null);
      setFeedback({
        type: 'ok',
        text: `Campanha "${camp.name}" removida.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao remover campanha.',
      });
    } finally {
      setBusyCampaignId(null);
    }
  };

  const hasActiveQueueFilters = statusFilter !== 'todas' || searchQuery.trim().length > 0;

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
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Envio estimado: {estimatedComposerDuration} · sem perdidos
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">Mensagens transmitidas</p>
          <p
            data-testid="campaigns-total-sent"
            className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums"
          >
            {summary.totalSentMessages}{' '}
            {summary.totalSentMessages > 0 && (
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {summary.deliveryRatePercent}% entregues
              </span>
            )}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Em {summary.completedCount} concluída(s) · {summary.totalDeliveredMessages} via WhatsApp
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">Pausadas & cadência</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {throttleDelaySec}s
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {summary.pausedCount} pausada(s) · {summary.canceledCount} cancelada(s)
          </p>
        </div>
      </section>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`px-4 py-3 rounded-lg border text-xs font-medium flex items-center justify-between gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </span>
          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() => setFeedback(null)}
            className="p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Explicit Confirmation Banner (Destructive or Mass Dispatch) */}
      {pendingConfirm && (
        <div
          role="alertdialog"
          aria-live="assertive"
          data-testid="campaign-confirm-banner"
          className={`px-4 py-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-3 ${
            pendingConfirm.type === 'delete_campaign' || pendingConfirm.type === 'cancel_campaign'
              ? 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200'
              : 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
          }`}
        >
          <span className="inline-flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {pendingConfirm.type === 'dispatch_new' && (
                <>
                  <strong>Confirmar disparo imediato:</strong> esta ação enviará a campanha{' '}
                  <strong>“{name || 'Sem nome'}”</strong> agora para{' '}
                  <strong>{segmentedLeads.length} lead(s)</strong>{' '}
                  ({whatsappConnected ? 'envio real no WhatsApp conectado' : 'registro interno nas conversas do funil'}), com duração estimada de{' '}
                  <strong>{estimatedComposerDuration}</strong>.
                </>
              )}
              {pendingConfirm.type === 'dispatch_existing' && (
                <>
                  <strong>Confirmar disparo agora:</strong> a campanha{' '}
                  <strong>“{pendingConfirm.campaign.name}”</strong> será transmitida imediatamente para{' '}
                  <strong>{pendingConfirm.campaign.totalTargeted} lead(s)</strong>{' '}
                  ({whatsappConnected ? 'WhatsApp conectado' : 'registro nas conversas do funil'}).
                </>
              )}
              {pendingConfirm.type === 'cancel_campaign' && (
                <>
                  <strong>Cancelar agendamento:</strong> a campanha{' '}
                  <strong>“{pendingConfirm.campaign.name}”</strong> não será disparada automaticamente. Você poderá reativá-la depois se desejar.
                </>
              )}
              {pendingConfirm.type === 'delete_campaign' && (
                <>
                  <strong>Excluir campanha permanentemente:</strong> deseja remover{' '}
                  <strong>“{pendingConfirm.campaign.name}”</strong> e todo o histórico associado? Esta ação não pode ser desfeita.
                </>
              )}
            </span>
          </span>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPendingConfirm(null)}
              className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-medium cursor-pointer"
            >
              Voltar
            </button>
            <button
              type="button"
              disabled={submitting || busyCampaignId !== null}
              data-testid="campaign-confirm-action"
              onClick={() => {
                if (pendingConfirm.type === 'dispatch_new') {
                  void executeCreateCampaign(true);
                } else if (pendingConfirm.type === 'dispatch_existing') {
                  void handleDispatchExisting(pendingConfirm.campaign);
                } else if (pendingConfirm.type === 'cancel_campaign') {
                  void handleUpdateStatus(
                    pendingConfirm.campaign,
                    'cancelada',
                    `Campanha "${pendingConfirm.campaign.name}" cancelada.`,
                  );
                } else {
                  void handleDelete(pendingConfirm.campaign);
                }
              }}
              className={`px-3 py-1.5 rounded-md text-white font-semibold cursor-pointer disabled:opacity-60 ${
                pendingConfirm.type === 'delete_campaign' || pendingConfirm.type === 'cancel_campaign'
                  ? 'bg-red-700 hover:bg-red-800'
                  : 'bg-emerald-700 hover:bg-emerald-800'
              }`}
            >
              {pendingConfirm.type === 'dispatch_new' || pendingConfirm.type === 'dispatch_existing'
                ? 'Confirmar e Disparar'
                : pendingConfirm.type === 'cancel_campaign'
                  ? 'Confirmar Cancelamento'
                  : 'Confirmar Exclusão'}
            </button>
          </div>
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
        onSubmit={(e) => void handleSubmitSchedule(e)}
        className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start"
      >
        {/* Left 7 Cols: Funnel Stage Segmenter + Schedule Configuration + Message Editor */}
        <div className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-6">
          <div className="space-y-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="space-y-0.5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Nova Campanha de Transmissão por Estágio do Funil</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Segmente leads pelas etapas do CRM Kanban e programe a data e o horário exatos do disparo. Leads marcados como perdidos ficam fora do envio automático.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
                Modelos por etapa:
              </span>
              {BROADCAST_STAGE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200/80 dark:border-emerald-800/70 rounded-md transition-colors cursor-pointer"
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
              <label htmlFor="camp-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Nome da campanha
              </label>
              <input
                id="camp-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Retomada de Propostas em Aberto"
                className="w-full px-3 py-2 text-xs sm:text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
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
                {sessions.length === 0 ? (
                  <option value="sess-1">WhatsApp Principal</option>
                ) : (
                  sessions.map((sess) => (
                    <option key={sess.id} value={sess.id}>
                      {sess.name} ({sess.connectedPhone || sess.phone || 'Padrão'})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {/* 2. Funnel Stage Segmentation */}
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  1. Segmentação por Estágio do Funil ({activeNiche.name})
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Clique nos estágios do funil que devem receber esta transmissão.
                </p>
              </div>

              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedStages(['novo', 'qualificado', 'simulacao', 'proposta'])
                  }
                  className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Estágios abertos
                </button>
                <span className="text-slate-300 dark:text-slate-600">·</span>
                <button
                  type="button"
                  onClick={() => setSelectedStages([...ALL_FUNNEL_STAGES])}
                  className="font-semibold text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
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
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-600 dark:border-emerald-500 ring-1 ring-emerald-600/20'
                        : 'bg-white dark:bg-slate-950/60 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5 min-w-0">
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide truncate min-w-0">
                        {stageKey}
                      </span>
                      <span
                        className={`w-4 h-4 shrink-0 rounded flex items-center justify-center text-[10px] ${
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
                      <p className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold mt-0.5">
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
                <label htmlFor="camp-category" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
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

              <div className="sm:col-span-7 pt-2 sm:pt-4">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyActiveAiLeads}
                    onChange={(e) => setOnlyActiveAiLeads(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-emerald-600 focus:ring-emerald-600"
                  />
                  <span>
                    Ignorar conversas assumidas manualmente (apenas leads com IA ativa)
                  </span>
                </label>
              </div>
            </div>
          </div>

          {/* 3. Schedule Date, Time Slot & Cadence */}
          <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  2. Agendamento de Data, Horário e Cadência
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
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
                  className="px-2 py-1 font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded cursor-pointer transition-colors"
                >
                  Hoje 18:00
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScheduledDateIso(getDefaultTomorrowIso());
                    setScheduledTimeSlot('09:30');
                  }}
                  className="px-2 py-1 font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded cursor-pointer transition-colors"
                >
                  Amanhã 09:30
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScheduledDateIso(getDefaultTomorrowIso());
                    setScheduledTimeSlot('14:30');
                  }}
                  className="px-2 py-1 font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded cursor-pointer transition-colors"
                >
                  Amanhã 14:30
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="camp-date" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Data do disparo
                </label>
                <input
                  id="camp-date"
                  type="date"
                  required
                  value={scheduledDateIso}
                  onChange={(e) => setScheduledDateIso(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 [color-scheme:light] dark:[color-scheme:dark]"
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
                  className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 [color-scheme:light] dark:[color-scheme:dark]"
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
          <div className="space-y-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="camp-message" className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                3. Mensagem da Transmissão (personalizada por lead)
              </label>
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {messageTemplate.length} / 2000 caracteres
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">Inserir variável:</span>
              {VARIABLE_TOKENS.map((item) => (
                <button
                  key={item.token}
                  type="button"
                  title={item.label}
                  onClick={() => insertVariableToken(item.token)}
                  className="px-2 py-1 text-[11px] font-mono font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 hover:text-emerald-800 dark:hover:text-emerald-300 border border-slate-200 dark:border-slate-700 rounded transition-colors cursor-pointer"
                >
                  {item.token}
                </button>
              ))}
            </div>

            <textarea
              id="camp-message"
              rows={5}
              required
              maxLength={2000}
              value={messageTemplate}
              onChange={(e) => setMessageTemplate(e.target.value)}
              placeholder="Digite a mensagem usando variáveis como {{primeiro_nome}}, {{estagio}} e {{valor}}..."
              className="w-full px-3 py-2.5 text-xs sm:text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />

            {(unknownTokens.length > 0 || unclosedBraces) && (
              <div
                role="status"
                className="px-3 py-2 rounded-lg border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-[11px] flex items-center gap-2"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  {unknownTokens.length > 0 && (
                    <>Variável(is) desconhecida(s): <strong className="font-mono">{unknownTokens.join(', ')}</strong>. </>
                  )}
                  {unclosedBraces && 'Há chaves "{{ }}" abertas ou mal fechadas na mensagem.'}
                </span>
              </div>
            )}
          </div>

          {/* Actions: Schedule vs Dispatch Immediately (with confirmation) */}
          <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              disabled={submitting || segmentedLeads.length === 0}
              onClick={() => setPendingConfirm({ type: 'dispatch_new' })}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              Criar e Disparar Agora ({segmentedLeads.length})
            </button>

            <button
              type="submit"
              disabled={submitting || selectedStages.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Calendar className="w-4 h-4" />
              )}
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
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                  Prévia em Tempo Real no WhatsApp
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Veja como a mensagem chegará para cada lead do estágio selecionado
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopyText('preview', renderedPreview, 'Prévia da mensagem')}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md cursor-pointer transition-colors"
                >
                  {copiedKey === 'preview' ? (
                    <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  {copiedKey === 'preview' ? 'Copiado' : 'Copiar'}
                </button>
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {renderedPreview.length}c
                </span>
              </div>
            </div>

            <div className="p-4 space-y-3">
              <div className="space-y-1">
                <label htmlFor="camp-preview-lead" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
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
                  <p className="pt-1 text-[10px] font-mono tabular-nums text-slate-500 dark:text-emerald-300/80 text-right">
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
                <Users className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                Destinatários nos estágios selecionados
              </h3>
              <span className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {segmentedLeads.length} lead(s)
              </span>
            </div>

            {segmentedLeads.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                Selecione outros estágios do funil acima para visualizar os leads destinatários.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto pr-1">
                {segmentedLeads.map((lead) => (
                  <li
                    key={lead.id}
                    className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">{lead.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {activeNiche.stageLabels[lead.stage]} · {lead.phone}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums shrink-0">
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
        <div className="space-y-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Fila de Agendamentos e Histórico de Transmissões
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Acompanhe campanhas programadas, duplique modelos, exporte relatórios ou dispare imediatamente para o funil.
              </p>
            </div>

            <button
              type="button"
              disabled={filteredCampaigns.length === 0}
              onClick={handleExportQueueCsv}
              className="self-start lg:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer disabled:opacity-50 transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              Exportar CSV ({filteredCampaigns.length})
            </button>
          </div>

          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Filtrar campanhas por status"
              className="inline-flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200/70 dark:border-slate-800"
            >
              {(
                [
                  { id: 'todas' as const, label: `Todas (${campaigns.length})` },
                  { id: 'agendada' as const, label: `Agendadas (${summary.scheduledCount})` },
                  { id: 'pausada' as const, label: `Pausadas (${summary.pausedCount})` },
                  { id: 'concluida' as const, label: `Concluídas (${summary.completedCount})` },
                  { id: 'cancelada' as const, label: `Canceladas (${summary.canceledCount})` },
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
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  aria-label="Buscar campanhas"
                  data-testid="campaigns-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por nome, etapa ou data..."
                  className="w-full pl-8 pr-8 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Limpar busca"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <select
                aria-label="Ordenar campanhas"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as BroadcastCampaignSortKey)}
                className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="scheduled_asc">Ordenar: Próximo agendamento</option>
                <option value="created_desc">Ordenar: Mais recentes</option>
                <option value="targeted_desc">Ordenar: Maior público</option>
                <option value="sent_desc">Ordenar: Mais enviadas</option>
              </select>
            </div>
          </div>
        </div>

        {filteredCampaigns.length === 0 ? (
          <div className="border border-dashed border-slate-200 dark:border-slate-700 rounded-xl p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {campaigns.length === 0
                ? 'Nenhuma campanha criada ainda'
                : 'Nenhuma campanha encontrada para este filtro'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {campaigns.length === 0
                ? 'Use o formulário acima para segmentar estágios do funil e agendar sua primeira transmissão.'
                : 'Tente limpar a busca ou mudar o status selecionado.'}
            </p>
            {hasActiveQueueFilters && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('todas');
                  setSearchQuery('');
                }}
                className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Limpar filtros
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredCampaigns.map((camp) => {
              const statusMeta = STATUS_LABELS[camp.status] ?? STATUS_LABELS.agendada;
              const isExpanded = expandedCampaignId === camp.id;
              const isRescheduling = reschedulingId === camp.id;
              const isDispatching = dispatchingId === camp.id;
              const isBusy = busyCampaignId === camp.id;
              const sessionObj = sessions.find((s) => s.id === camp.sessionId);
              const deliveryRate = computeCampaignDeliveryRate(camp);
              const estDuration = formatCampaignDurationLabel(
                estimateCampaignDurationSec(camp.totalTargeted, camp.throttleDelaySec),
              );

              const visibleLogs = camp.recipientLogs.filter((log) => {
                if (logFilter === 'entregues') return log.whatsappDelivered;
                if (logFilter === 'registrados') return !log.whatsappDelivered;
                return true;
              });

              return (
                <article
                  key={camp.id}
                  data-testid={`campaign-card-${camp.id}`}
                  className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4 bg-slate-50/40 dark:bg-slate-950/40"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                        <span className={`font-bold ${statusMeta.colorClass}`}>
                          ● {statusMeta.label}
                        </span>
                        <span className="text-slate-300 dark:text-slate-600">·</span>
                        <span className="inline-flex items-center gap-1 font-mono text-slate-700 dark:text-slate-300 font-semibold">
                          <Calendar className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                          {formatDateBr(camp.scheduledDateIso)} às {camp.scheduledTimeSlot}
                        </span>
                        <span className="text-slate-300 dark:text-slate-600">·</span>
                        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                          <Smartphone className="w-3.5 h-3.5" />
                          {sessionObj?.name ?? 'WhatsApp Principal'}
                        </span>
                        <span className="text-slate-300 dark:text-slate-600">·</span>
                        <span className="font-mono text-slate-500 dark:text-slate-400">
                          Cadência {camp.throttleDelaySec}s
                        </span>
                      </div>

                      <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                        {camp.name}
                      </h3>

                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">Estágios do funil: </span>
                        {camp.targetStages
                          .map((st) => activeNiche.stageLabels[st] ?? st)
                          .join(' · ')}
                      </p>

                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 italic">
                        “{camp.messageTemplate.replace(/\n+/g, ' ')}”
                      </p>
                    </div>

                    {/* Right Metrics + Actions */}
                    <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-3 shrink-0">
                      <div className="text-left lg:text-right text-xs font-mono tabular-nums space-y-0.5">
                        {camp.status === 'concluida' ? (
                          <>
                            <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                              {camp.sentCount} enviadas · {camp.totalTargeted} leads
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Entrega WhatsApp: {deliveryRate}% ({camp.deliveredCount}/{camp.sentCount})
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="font-semibold text-slate-800 dark:text-slate-200">
                              Alvo: {camp.totalTargeted} lead(s) no funil
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Tempo estimado: {estDuration}
                            </p>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {camp.status !== 'concluida' && camp.status !== 'cancelada' && (
                          <>
                            <button
                              type="button"
                              disabled={isDispatching || isBusy}
                              onClick={() => setPendingConfirm({ type: 'dispatch_existing', campaign: camp })}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {isDispatching ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Send className="w-3.5 h-3.5" />
                              )}
                              {isDispatching ? 'Disparando...' : 'Disparar Agora'}
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                if (isRescheduling) {
                                  setReschedulingId(null);
                                } else {
                                  setReschedulingId(camp.id);
                                  setRescheduleDate(camp.scheduledDateIso);
                                  setRescheduleTime(camp.scheduledTimeSlot);
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer disabled:opacity-50"
                            >
                              <Clock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                              Reagendar
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleUpdateStatus(
                                  camp,
                                  camp.status === 'pausada' ? 'agendada' : 'pausada',
                                  camp.status === 'pausada'
                                    ? `Agendamento da campanha "${camp.name}" retomado.`
                                    : `Campanha "${camp.name}" pausada.`,
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : camp.status === 'pausada' ? (
                                <Play className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                              ) : (
                                <Pause className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                              )}
                              {camp.status === 'pausada' ? 'Retomar' : 'Pausar'}
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              aria-label={`Cancelar agendamento ${camp.name}`}
                              onClick={() => setPendingConfirm({ type: 'cancel_campaign', campaign: camp })}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/70 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg cursor-pointer disabled:opacity-50"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              Cancelar
                            </button>
                          </>
                        )}

                        {camp.status === 'cancelada' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleUpdateStatus(
                                camp,
                                'agendada',
                                `Campanha "${camp.name}" reativada na fila.`,
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-lg cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Reativar
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isBusy}
                          title="Duplicar campanha para amanhã"
                          onClick={() => void handleDuplicate(camp)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer disabled:opacity-50"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          Duplicar
                        </button>

                        {camp.recipientLogs.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setExpandedCampaignId(isExpanded ? null : camp.id);
                              setLogFilter('todos');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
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
                          disabled={isBusy}
                          title="Copiar mensagem"
                          aria-label={`Copiar mensagem da campanha ${camp.name}`}
                          onClick={() =>
                            void handleCopyText(`msg-${camp.id}`, camp.messageTemplate, 'Mensagem da campanha')
                          }
                          className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-emerald-700 dark:hover:text-emerald-400 rounded-md cursor-pointer"
                        >
                          {copiedKey === `msg-${camp.id}` ? (
                            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          aria-label={`Excluir campanha ${camp.name}`}
                          onClick={() => setPendingConfirm({ type: 'delete_campaign', campaign: camp })}
                          className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded-md cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Inline Reschedule Bar */}
                  {isRescheduling && (
                    <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-end gap-3 bg-white dark:bg-slate-900 p-3 rounded-lg">
                      <div>
                        <label
                          htmlFor={`resched-date-${camp.id}`}
                          className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                        >
                          Nova data
                        </label>
                        <input
                          id={`resched-date-${camp.id}`}
                          type="date"
                          value={rescheduleDate}
                          onChange={(e) => setRescheduleDate(e.target.value)}
                          className="px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 [color-scheme:light] dark:[color-scheme:dark]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`resched-time-${camp.id}`}
                          className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                        >
                          Novo horário
                        </label>
                        <input
                          id={`resched-time-${camp.id}`}
                          type="time"
                          value={rescheduleTime}
                          onChange={(e) => setRescheduleTime(e.target.value)}
                          className="px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 [color-scheme:light] dark:[color-scheme:dark]"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSaveReschedule(camp.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-emerald-700 hover:bg-slate-800 dark:hover:bg-emerald-600 rounded-md cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                        Salvar novo horário
                      </button>
                      <button
                        type="button"
                        onClick={() => setReschedulingId(null)}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}

                  {/* Expanded Recipient Delivery Report */}
                  {isExpanded && camp.recipientLogs.length > 0 && (
                    <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Relatório de entrega por lead ({visibleLogs.length} de {camp.recipientLogs.length})
                        </p>

                        <div className="flex flex-wrap items-center gap-2">
                          <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 text-[11px]">
                            {(
                              [
                                { id: 'todos' as const, label: 'Todos' },
                                { id: 'entregues' as const, label: 'Entregues WA' },
                                { id: 'registrados' as const, label: 'Só registrados' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setLogFilter(opt.id)}
                                className={`px-2 py-1 rounded font-medium cursor-pointer transition-colors ${
                                  logFilter === opt.id
                                    ? 'bg-emerald-700 text-white'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleExportCampaignLogsCsv(camp)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md cursor-pointer"
                          >
                            <Download className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                            Exportar CSV
                          </button>
                        </div>
                      </div>

                      {visibleLogs.length === 0 ? (
                        <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center">
                          Nenhum destinatário corresponde ao filtro de entrega selecionado.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {visibleLogs.map((log) => (
                            <div
                              key={`${camp.id}-${log.leadId}`}
                              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-1.5 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <span className="font-semibold text-slate-900 dark:text-slate-100">{log.leadName}</span>
                                  <span className="text-slate-400 dark:text-slate-600"> · </span>
                                  <span className="text-slate-500 dark:text-slate-400">
                                    {activeNiche.stageLabels[log.stage] ?? log.stage}
                                  </span>
                                  <span className="text-slate-400 dark:text-slate-600"> · </span>
                                  <span
                                    className={`font-medium text-[11px] ${
                                      log.whatsappDelivered
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : 'text-amber-700 dark:text-amber-400'
                                    }`}
                                  >
                                    {log.whatsappDelivered ? 'Entregue WA' : 'Registrada'}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onOpenLeadConversation(log.leadId)}
                                  className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer shrink-0"
                                >
                                  Abrir conversa →
                                </button>
                              </div>
                              <p className="text-slate-600 dark:text-slate-400 line-clamp-2 text-[11px]">
                                {log.renderedMessage.replace(/\n+/g, ' ')}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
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
