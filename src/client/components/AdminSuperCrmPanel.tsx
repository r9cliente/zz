import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bot,
  Building2,
  Check,
  Clock,
  Download,
  ExternalLink,
  Filter,
  Kanban,
  Loader2,
  MessageSquare,
  Pause,
  Phone,
  Play,
  Plus,
  RefreshCw,
  Search,
  Table2,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  createSuperCrmLeadApi,
  deleteSuperCrmLeadApi,
  fetchSuperCrmLeadsApi,
  updateSuperCrmLeadApi,
  type NicheCatalogItem,
} from '../api';
import {
  formatBRL,
  normalizeWhatsAppDigits,
  type LeadStage,
} from '../../shared/consortium';
import type { TenantRecord } from '../../shared/tenants';
import {
  buildSuperCrmCsv,
  DEFAULT_SUPER_CRM_FILTERS,
  filterAndSortSuperCrmLeads,
  SUPER_CRM_STAGE_LABELS,
  SUPER_CRM_STAGES,
  type SuperCrmFilterState,
  type SuperCrmLeadRecord,
  type SuperCrmResponse,
  type SuperCrmSortBy,
} from '../../shared/superCrm';

interface AdminSuperCrmPanelProps {
  tenants: TenantRecord[];
  niches: NicheCatalogItem[];
  onOpenTenantLead: (tenantId: string, leadId: string) => Promise<void>;
}

const STAGE_BADGE_CLASSES: Record<LeadStage, string> = {
  novo: 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/80',
  qualificado:
    'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/80',
  simulacao:
    'bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800/80',
  proposta:
    'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/80',
  fechado:
    'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/80',
};

const STAGE_DOT_CLASSES: Record<LeadStage, string> = {
  novo: 'bg-sky-500',
  qualificado: 'bg-indigo-500',
  simulacao: 'bg-violet-500',
  proposta: 'bg-amber-500',
  fechado: 'bg-emerald-500',
};

function licenseDotClass(status: string): string {
  if (status === 'ativa') return 'bg-emerald-500';
  if (status === 'trial') return 'bg-sky-500';
  if (status === 'carencia') return 'bg-amber-500';
  return 'bg-red-500';
}

function downloadCsvFile(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function AdminSuperCrmPanel({
  tenants,
  niches,
  onOpenTenantLead,
}: AdminSuperCrmPanelProps) {
  const [data, setData] = useState<SuperCrmResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [filters, setFilters] = useState<SuperCrmFilterState>(DEFAULT_SUPER_CRM_FILTERS);
  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [openingLeadKey, setOpeningLeadKey] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createTenantId, setCreateTenantId] = useState(tenants[0]?.id ?? '');
  const [createName, setCreateName] = useState('');
  const [createPhone, setCreatePhone] = useState('');
  const [createCategory, setCreateCategory] = useState('');
  const [createValue, setCreateValue] = useState('');
  const [createStage, setCreateStage] = useState<LeadStage>('novo');
  const [createAssignee, setCreateAssignee] = useState('');
  const [createNotes, setCreateNotes] = useState('');

  // Drawer editable draft
  const [draftName, setDraftName] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [draftStage, setDraftStage] = useState<LeadStage>('novo');
  const [draftValue, setDraftValue] = useState('');
  const [draftAssignee, setDraftAssignee] = useState('');
  const [draftTags, setDraftTags] = useState('');
  const [draftNotes, setDraftNotes] = useState('');
  const [draftAiPaused, setDraftAiPaused] = useState(false);
  const [savingDrawer, setSavingDrawer] = useState(false);

  const loadData = useCallback(async (isSilent = false) => {
    if (isSilent) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await fetchSuperCrmLeadsApi();
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar os leads de todos os tenants.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useEffect(() => {
    if (!createTenantId && tenants[0]?.id) {
      setCreateTenantId(tenants[0].id);
    }
  }, [createTenantId, tenants]);

  const selectedRecord = useMemo(
    () => data?.leads.find((item) => item.compositeKey === selectedKey) ?? null,
    [data, selectedKey],
  );

  useEffect(() => {
    if (!selectedRecord) return;
    setDraftName(selectedRecord.lead.name);
    setDraftPhone(selectedRecord.lead.phone);
    setDraftStage(selectedRecord.lead.stage);
    setDraftValue(String(selectedRecord.lead.creditAmount ?? 0));
    setDraftAssignee(selectedRecord.lead.assignee ?? '');
    setDraftTags((selectedRecord.lead.tags ?? []).join(', '));
    setDraftNotes(selectedRecord.lead.notes ?? '');
    setDraftAiPaused(Boolean(selectedRecord.lead.aiPaused));
    setConfirmDeleteKey(null);
  }, [selectedRecord]);

  useEffect(() => {
    if (!selectedKey && !createOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (createOpen) setCreateOpen(false);
        else setSelectedKey(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedKey, createOpen]);

  const filteredLeads = useMemo(
    () => (data ? filterAndSortSuperCrmLeads(data.leads, filters) : []),
    [data, filters],
  );

  const hasActiveFilters =
    filters.query.trim().length > 0 ||
    filters.tenantId !== 'all' ||
    filters.nicheId !== 'all' ||
    filters.stage !== 'all' ||
    filters.aiMode !== 'all' ||
    filters.waitingOnly;

  const showToast = (kind: 'ok' | 'err', text: string) => {
    setFeedback({ kind, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

  const handleQuickPatch = async (
    record: SuperCrmLeadRecord,
    patch: Parameters<typeof updateSuperCrmLeadApi>[2],
    successText: string,
  ) => {
    setBusyKey(record.compositeKey);
    try {
      const res = await updateSuperCrmLeadApi(record.tenantId, record.lead.id, patch);
      setData(res.superCrm);
      showToast('ok', successText);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Falha ao atualizar lead.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveDrawer = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedRecord) return;
    setSavingDrawer(true);
    try {
      const numericVal = Number(draftValue.replace(',', '.'));
      const parsedTags = draftTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const res = await updateSuperCrmLeadApi(selectedRecord.tenantId, selectedRecord.lead.id, {
        name: draftName.trim(),
        phone: draftPhone.trim(),
        stage: draftStage,
        creditAmount: Number.isFinite(numericVal) && numericVal >= 0 ? numericVal : 0,
        assignee: draftAssignee.trim(),
        tags: parsedTags,
        notes: draftNotes,
        aiPaused: draftAiPaused,
      });
      setData(res.superCrm);
      showToast('ok', `Lead "${res.lead.lead.name}" atualizado em ${res.lead.tenantName}.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Falha ao salvar alterações.');
    } finally {
      setSavingDrawer(false);
    }
  };

  const handleDeleteLead = async (record: SuperCrmLeadRecord) => {
    setBusyKey(record.compositeKey);
    try {
      const res = await deleteSuperCrmLeadApi(record.tenantId, record.lead.id);
      setData(res.superCrm);
      if (selectedKey === record.compositeKey) setSelectedKey(null);
      setConfirmDeleteKey(null);
      showToast('ok', `Lead "${record.lead.name}" removido de ${record.tenantName}.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Falha ao excluir lead.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateLead = async (e: FormEvent) => {
    e.preventDefault();
    if (!createTenantId || !createName.trim() || !createPhone.trim()) return;
    setCreating(true);
    try {
      const numericVal = Number(createValue.replace(',', '.'));
      const res = await createSuperCrmLeadApi(createTenantId, {
        name: createName.trim(),
        phone: createPhone.trim(),
        category: createCategory.trim() || undefined,
        creditAmount: Number.isFinite(numericVal) && numericVal >= 0 ? numericVal : 0,
        stage: createStage,
        assignee: createAssignee.trim() || undefined,
        notes: createNotes.trim() || undefined,
      });
      setData(res.superCrm);
      setCreateOpen(false);
      setCreateName('');
      setCreatePhone('');
      setCreateCategory('');
      setCreateValue('');
      setCreateStage('novo');
      setCreateAssignee('');
      setCreateNotes('');
      setSelectedKey(res.lead.compositeKey);
      showToast('ok', `Lead criado em ${res.lead.tenantName}.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Não foi possível criar o lead.');
    } finally {
      setCreating(false);
    }
  };

  const handleOpenInTenantCrm = async (record: SuperCrmLeadRecord) => {
    setOpeningLeadKey(record.compositeKey);
    try {
      await onOpenTenantLead(record.tenantId, record.lead.id);
    } finally {
      setOpeningLeadKey(null);
    }
  };

  const handleExportCsv = () => {
    if (filteredLeads.length === 0) return;
    const csv = buildSuperCrmCsv(filteredLeads);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCsvFile(`super-crm-leads-${stamp}.csv`, csv);
    showToast('ok', `${filteredLeads.length} lead(s) exportado(s) em CSV.`);
  };

  const summary = data?.summary;

  return (
    <section
      data-testid="super-crm-panel"
      className="space-y-4 text-slate-900 dark:text-slate-100"
    >
      {/* Top Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30">
            <Users className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Super CRM Global
              </h2>
              {summary && (
                <span
                  data-testid="super-crm-total-badge"
                  className="inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-mono tabular-nums font-bold bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                >
                  {summary.totalLeads} leads · {summary.totalTenantsCount} tenants
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Todos os leads de todos os tenants em uma única fila: filtre por empresa, mova etapas, controle IA ou abra direto no CRM do cliente.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            data-testid="super-crm-refresh-btn"
            disabled={loading || refreshing}
            onClick={() => void loadData(true)}
            className="inline-flex h-9 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
          <button
            type="button"
            data-testid="super-crm-export-csv-btn"
            disabled={filteredLeads.length === 0}
            onClick={handleExportCsv}
            className="inline-flex h-9 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer disabled:opacity-45"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar CSV
          </button>
          <button
            type="button"
            data-testid="super-crm-new-lead-btn"
            onClick={() => {
              setCreateTenantId(
                filters.tenantId !== 'all' ? filters.tenantId : tenants[0]?.id ?? '',
              );
              setCreateOpen(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 px-3.5 rounded-lg text-xs font-semibold text-white bg-[#009966] hover:bg-[#007a55] transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Novo Lead
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.kind === 'err' ? 'alert' : 'status'}
          className={`rounded-xl px-4 py-2.5 text-xs font-medium border flex items-center justify-between gap-2 ${
            feedback.kind === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() => setFeedback(null)}
            className="cursor-pointer opacity-70 hover:opacity-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-10 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
          <p className="text-xs font-medium">Consolidando leads de todos os tenants...</p>
        </div>
      ) : error ? (
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-medium text-red-800 dark:text-red-200">{error}</p>
          <button
            type="button"
            onClick={() => void loadData(false)}
            className="inline-flex h-8 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold text-white bg-red-700 hover:bg-red-800 cursor-pointer"
          >
            Tentar novamente
          </button>
        </div>
      ) : summary && (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-xl p-3.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <span>Total de Leads</span>
                <Users className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p
                data-testid="super-crm-kpi-total"
                className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white"
              >
                {summary.totalLeads}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {summary.tenantsWithLeadsCount}/{summary.totalTenantsCount} tenants com leads
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-xl p-3.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <span>Pipeline Global</span>
                <TrendingUp className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              </div>
              <p className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white truncate">
                {formatBRL(summary.totalPipelineValue)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {summary.activeLeadsCount} oportunidades em aberto
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-xl p-3.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <span>Fechados</span>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 truncate">
                {formatBRL(summary.closedValue)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {summary.closedCount} {summary.closedCount === 1 ? 'venda concluída' : 'vendas concluídas'}
              </p>
            </div>

            <button
              type="button"
              onClick={() =>
                setFilters((prev) => ({ ...prev, waitingOnly: !prev.waitingOnly }))
              }
              className={`text-left border rounded-xl p-3.5 transition-colors cursor-pointer ${
                filters.waitingOnly
                  ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-400 dark:border-amber-600'
                  : 'bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-700/80 hover:border-amber-300 dark:hover:border-amber-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <span>Fila de Atenção</span>
                <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              </div>
              <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-300">
                {summary.waitingReplyCount}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                aguardando · {summary.aiPausedCount} IA pausada
              </p>
            </button>
          </div>

          {/* Tenant Quick-Filter Strip */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 px-1">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Visão por Tenant
              </h3>
              <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                Clique em uma empresa para filtrar
              </span>
            </div>
            <div
              data-testid="super-crm-tenant-strip"
              className="flex items-stretch gap-2 overflow-x-auto no-scrollbar pb-1"
            >
              <button
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, tenantId: 'all' }))}
                className={`shrink-0 min-w-[140px] text-left rounded-xl border px-3 py-2 transition-colors cursor-pointer ${
                  filters.tenantId === 'all'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 dark:border-emerald-600'
                    : 'bg-slate-50/70 dark:bg-slate-950/40 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <p className="text-xs font-bold text-slate-900 dark:text-white">Todos os tenants</p>
                <p className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300 mt-0.5">
                  {summary.totalLeads} leads
                </p>
                <p className="text-[10px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  {formatBRL(summary.totalPipelineValue)}
                </p>
              </button>

              {summary.byTenant.map((t) => {
                const active = filters.tenantId === t.tenantId;
                return (
                  <button
                    key={t.tenantId}
                    type="button"
                    data-testid={`super-crm-tenant-chip-${t.tenantId}`}
                    onClick={() =>
                      setFilters((prev) => ({
                        ...prev,
                        tenantId: active ? 'all' : t.tenantId,
                      }))
                    }
                    className={`shrink-0 min-w-[170px] max-w-[210px] text-left rounded-xl border px-3 py-2 transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 dark:border-emerald-600'
                        : 'bg-slate-50/70 dark:bg-slate-950/40 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className={`h-2 w-2 rounded-full shrink-0 ${licenseDotClass(t.licenseStatus)}`}
                      />
                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {t.tenantName}
                      </span>
                    </div>
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                      {t.nicheName}
                    </p>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[10.5px] font-mono tabular-nums">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {t.leadCount} {t.leadCount === 1 ? 'lead' : 'leads'}
                      </span>
                      <span className="text-emerald-700 dark:text-emerald-400 truncate">
                        {formatBRL(t.pipelineValue)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stage Funnel Filter Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {SUPER_CRM_STAGES.map((stage) => {
              const bucket = summary.byStage[stage];
              const active = filters.stage === stage;
              return (
                <button
                  key={stage}
                  type="button"
                  data-testid={`super-crm-stage-filter-${stage}`}
                  onClick={() =>
                    setFilters((prev) => ({
                      ...prev,
                      stage: active ? 'all' : stage,
                    }))
                  }
                  className={`rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-900 dark:bg-emerald-700 text-white border-slate-900 dark:border-emerald-600'
                      : 'bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold">
                      <span
                        aria-hidden="true"
                        className={`h-2 w-2 rounded-full ${active ? 'bg-white' : STAGE_DOT_CLASSES[stage]}`}
                      />
                      {SUPER_CRM_STAGE_LABELS[stage]}
                    </span>
                    <span
                      className={`text-[11px] font-mono tabular-nums font-bold ${
                        active ? 'text-white' : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {bucket.count}
                    </span>
                  </div>
                  <p
                    className={`mt-0.5 text-[10.5px] font-mono tabular-nums truncate ${
                      active ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {formatBRL(bucket.value)}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Search & Filter Toolbar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-3 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                data-testid="super-crm-search-input"
                value={filters.query}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, query: e.target.value }))
                }
                placeholder="Buscar lead, telefone, tenant, nota ou tag..."
                className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <select
              aria-label="Filtrar por nicho"
              value={filters.nicheId}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, nicheId: e.target.value }))
              }
              className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-2.5 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="all">Todos os nichos</option>
              {niches.map((niche) => (
                <option key={niche.id} value={niche.id}>
                  {niche.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por status da IA"
              value={filters.aiMode}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  aiMode: e.target.value as SuperCrmFilterState['aiMode'],
                }))
              }
              className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-2.5 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="all">IA: Todas</option>
              <option value="active">IA Ativa</option>
              <option value="paused">IA Pausada</option>
            </select>

            <select
              aria-label="Ordenar leads"
              value={filters.sortBy}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  sortBy: e.target.value as SuperCrmSortBy,
                }))
              }
              className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-2.5 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="recent">Mais urgentes / recentes</option>
              <option value="value_desc">Maior valor</option>
              <option value="value_asc">Menor valor</option>
              <option value="tenant">Tenant (A–Z)</option>
              <option value="name">Lead (A–Z)</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => setFilters(DEFAULT_SUPER_CRM_FILTERS)}
                className="inline-flex h-9 items-center gap-1 px-2.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Filter className="w-3.5 h-3.5" />
                Limpar
              </button>
            )}

            <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 p-0.5 ml-auto">
              <button
                type="button"
                data-testid="super-crm-view-table"
                onClick={() => setViewMode('table')}
                className={`inline-flex h-7 items-center gap-1 px-2.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                Tabela
              </button>
              <button
                type="button"
                data-testid="super-crm-view-kanban"
                onClick={() => setViewMode('kanban')}
                className={`inline-flex h-7 items-center gap-1 px-2.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                  viewMode === 'kanban'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Kanban className="w-3.5 h-3.5" />
                Kanban
              </button>
            </div>
          </div>

          {/* Main Results */}
          {filteredLeads.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Nenhum lead encontrado com os filtros atuais.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Limpe os filtros ou cadastre um novo lead diretamente em qualquer tenant.
              </p>
            </div>
          ) : viewMode === 'table' ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[820px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-4">Lead / Última Mensagem</th>
                      <th className="py-2.5 px-3">Tenant &amp; Nicho</th>
                      <th className="py-2.5 px-3">Etapa</th>
                      <th className="py-2.5 px-3 text-right">Valor</th>
                      <th className="py-2.5 px-3 text-center">IA</th>
                      <th className="py-2.5 px-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                    {filteredLeads.map((record) => {
                      const isBusy = busyKey === record.compositeKey;
                      const isOpening = openingLeadKey === record.compositeKey;
                      return (
                        <tr
                          key={record.compositeKey}
                          data-testid="super-crm-lead-row"
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-3 px-4 max-w-[300px]">
                            <button
                              type="button"
                              onClick={() => setSelectedKey(record.compositeKey)}
                              className="text-left group cursor-pointer w-full"
                            >
                              <div className="flex items-center gap-1.5">
                                {record.isWaitingReply && (
                                  <span
                                    title="Aguardando resposta"
                                    className="h-2 w-2 rounded-full bg-amber-500 shrink-0"
                                  />
                                )}
                                <span className="font-bold text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-400 truncate">
                                  {record.lead.name}
                                </span>
                                {record.lead.assignee && (
                                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                                    {record.lead.assignee}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                                {record.lead.phone} · {record.lead.category}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {record.lastMessagePreview}
                              </p>
                            </button>
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span
                                aria-hidden="true"
                                className={`h-2 w-2 rounded-full shrink-0 ${licenseDotClass(record.tenantLicenseStatus)}`}
                              />
                              <span className="font-semibold text-slate-800 dark:text-slate-100">
                                {record.tenantName}
                              </span>
                            </div>
                            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {record.nicheName} · <span className="uppercase font-mono">{record.tenantPlanId}</span>
                            </p>
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            <select
                              aria-label={`Etapa de ${record.lead.name}`}
                              disabled={isBusy}
                              value={record.lead.stage}
                              onChange={(e) =>
                                void handleQuickPatch(
                                  record,
                                  { stage: e.target.value as LeadStage },
                                  `Etapa de "${record.lead.name}" movida para ${SUPER_CRM_STAGE_LABELS[e.target.value as LeadStage]}.`,
                                )
                              }
                              className={`h-7 rounded-md border px-2 text-[11px] font-bold cursor-pointer ${STAGE_BADGE_CLASSES[record.lead.stage]}`}
                            >
                              {SUPER_CRM_STAGES.map((stage) => (
                                <option key={stage} value={stage}>
                                  {SUPER_CRM_STAGE_LABELS[stage]}
                                </option>
                              ))}
                            </select>
                          </td>

                          <td className="py-3 px-3 text-right whitespace-nowrap font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                            {formatBRL(record.lead.creditAmount ?? 0)}
                          </td>

                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleQuickPatch(
                                  record,
                                  { aiPaused: !record.lead.aiPaused },
                                  record.lead.aiPaused
                                    ? `IA reativada para "${record.lead.name}".`
                                    : `IA pausada para "${record.lead.name}".`,
                                )
                              }
                              className={`inline-flex h-7 items-center gap-1 px-2 rounded-md text-[10.5px] font-bold border cursor-pointer transition-colors disabled:opacity-50 ${
                                record.lead.aiPaused
                                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                                  : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              }`}
                            >
                              {record.lead.aiPaused ? (
                                <>
                                  <Pause className="w-3 h-3" />
                                  Pausada
                                </>
                              ) : (
                                <>
                                  <Play className="w-3 h-3" />
                                  Ativa
                                </>
                              )}
                            </button>
                          </td>

                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedKey(record.compositeKey)}
                                className="inline-flex h-7 items-center px-2.5 rounded-md text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                              >
                                Detalhes
                              </button>
                              <button
                                type="button"
                                disabled={isOpening}
                                onClick={() => void handleOpenInTenantCrm(record)}
                                title={`Abrir ${record.tenantName} direto neste lead`}
                                className="inline-flex h-7 items-center gap-1 px-2.5 rounded-md text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer disabled:opacity-50"
                              >
                                {isOpening ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <ExternalLink className="w-3 h-3" />
                                )}
                                Abrir CRM
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2">
                <span>
                  Exibindo <strong className="font-mono tabular-nums text-slate-700 dark:text-slate-200">{filteredLeads.length}</strong> de{' '}
                  <strong className="font-mono tabular-nums text-slate-700 dark:text-slate-200">{summary.totalLeads}</strong> leads globais
                </span>
                <span className="font-mono tabular-nums">
                  {formatBRL(filteredLeads.reduce((acc, item) => acc + (item.lead.creditAmount || 0), 0))} no recorte
                </span>
              </div>
            </div>
          ) : (
            /* Global Kanban View */
            <div
              data-testid="super-crm-kanban-board"
              className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3"
            >
              {SUPER_CRM_STAGES.map((stage) => {
                const colLeads = filteredLeads.filter((item) => item.lead.stage === stage);
                const colValue = colLeads.reduce((acc, item) => acc + (item.lead.creditAmount || 0), 0);
                return (
                  <div
                    key={stage}
                    className="bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-2.5 flex flex-col gap-2 min-h-[260px]"
                  >
                    <div className="px-1.5 py-1 flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-slate-800">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                        <span
                          aria-hidden="true"
                          className={`h-2 w-2 rounded-full ${STAGE_DOT_CLASSES[stage]}`}
                        />
                        {SUPER_CRM_STAGE_LABELS[stage]}
                      </span>
                      <span className="text-[10.5px] font-mono tabular-nums font-bold text-slate-500 dark:text-slate-400">
                        {colLeads.length}
                      </span>
                    </div>
                    <p className="px-1.5 text-[10.5px] font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatBRL(colValue)}
                    </p>
                    <div className="space-y-2 flex-1">
                      {colLeads.map((record) => (
                        <div
                          key={record.compositeKey}
                          data-testid="super-crm-kanban-card"
                          className="rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-950/70 p-2.5 space-y-2 hover:border-emerald-300 dark:hover:border-emerald-700 transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedKey(record.compositeKey)}
                            className="w-full text-left cursor-pointer"
                          >
                            <div className="flex items-start justify-between gap-1.5">
                              <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                                {record.lead.name}
                              </p>
                              {record.isWaitingReply && (
                                <span
                                  title="Aguardando resposta"
                                  className="h-2 w-2 mt-1 rounded-full bg-amber-500 shrink-0"
                                />
                              )}
                            </div>
                            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5 flex items-center gap-1">
                              <span
                                aria-hidden="true"
                                className={`h-1.5 w-1.5 rounded-full shrink-0 ${licenseDotClass(record.tenantLicenseStatus)}`}
                              />
                              {record.tenantName}
                            </p>
                            <p className="text-[11px] font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                              {formatBRL(record.lead.creditAmount ?? 0)}
                            </p>
                          </button>

                          <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                            <select
                              aria-label={`Mover etapa de ${record.lead.name}`}
                              disabled={busyKey === record.compositeKey}
                              value={record.lead.stage}
                              onChange={(e) =>
                                void handleQuickPatch(
                                  record,
                                  { stage: e.target.value as LeadStage },
                                  `"${record.lead.name}" movido para ${SUPER_CRM_STAGE_LABELS[e.target.value as LeadStage]}.`,
                                )
                              }
                              className="h-6 flex-1 min-w-0 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-1 text-[10px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              {SUPER_CRM_STAGES.map((st) => (
                                <option key={st} value={st}>
                                  {SUPER_CRM_STAGE_LABELS[st]}
                                </option>
                              ))}
                            </select>
                            <span
                              title={record.lead.aiPaused ? 'IA Pausada' : 'IA Ativa'}
                              className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border ${
                                record.lead.aiPaused
                                  ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300'
                                  : 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              <Bot className="w-3 h-3" />
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Detail & Edit Side Drawer */}
      {selectedRecord && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex justify-end app-backdrop-enter"
          onClick={() => setSelectedKey(null)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={`Detalhes do lead ${selectedRecord.lead.name}`}
            data-testid="super-crm-detail-drawer"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg h-full bg-white dark:bg-[#0f172a] border-l border-slate-200 dark:border-slate-700/80 shadow-2xl flex flex-col overflow-hidden app-drawer-enter-right"
          >
            <div className="shrink-0 px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full ${licenseDotClass(selectedRecord.tenantLicenseStatus)}`}
                  />
                  {selectedRecord.tenantName} · {selectedRecord.nicheName}
                </p>
                <h3 className="text-base font-bold text-slate-900 dark:text-white truncate mt-0.5">
                  {selectedRecord.lead.name}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Fechar detalhes do lead"
                onClick={() => setSelectedKey(null)}
                className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">
              {/* Quick cross-tenant actions */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={openingLeadKey === selectedRecord.compositeKey}
                  onClick={() => void handleOpenInTenantCrm(selectedRecord)}
                  className="inline-flex h-8 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold text-white bg-[#009966] hover:bg-[#007a55] cursor-pointer disabled:opacity-60"
                >
                  {openingLeadKey === selectedRecord.compositeKey ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ExternalLink className="w-3.5 h-3.5" />
                  )}
                  Abrir no CRM do Tenant
                </button>
                {normalizeWhatsAppDigits(selectedRecord.lead.phone) && (
                  <a
                    href={`https://wa.me/${normalizeWhatsAppDigits(selectedRecord.lead.phone)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    WhatsApp
                  </a>
                )}
              </div>

              {/* Editable Form */}
              <form onSubmit={handleSaveDrawer} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Nome</span>
                    <input
                      type="text"
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3 text-xs text-slate-900 dark:text-slate-100"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Telefone</span>
                    <input
                      type="text"
                      value={draftPhone}
                      onChange={(e) => setDraftPhone(e.target.value)}
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3 text-xs font-mono text-slate-900 dark:text-slate-100"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Etapa</span>
                    <select
                      value={draftStage}
                      onChange={(e) => setDraftStage(e.target.value as LeadStage)}
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3 text-xs text-slate-900 dark:text-slate-100"
                    >
                      {SUPER_CRM_STAGES.map((st) => (
                        <option key={st} value={st}>
                          {SUPER_CRM_STAGE_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Valor (R$)</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={draftValue}
                      onChange={(e) => setDraftValue(e.target.value)}
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3 text-xs font-mono text-slate-900 dark:text-slate-100"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Responsável</span>
                    <input
                      type="text"
                      value={draftAssignee}
                      onChange={(e) => setDraftAssignee(e.target.value)}
                      placeholder="Ex.: Papai Spy"
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3 text-xs text-slate-900 dark:text-slate-100"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Tags (vírgula)</span>
                    <input
                      type="text"
                      value={draftTags}
                      onChange={(e) => setDraftTags(e.target.value)}
                      placeholder="vip, retorno, urgente"
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3 text-xs text-slate-900 dark:text-slate-100"
                    />
                  </label>
                </div>

                <label className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 px-3 py-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftAiPaused}
                    onChange={(e) => setDraftAiPaused(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                    Pausar atendimento automático da IA neste lead
                  </span>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Notas do Super Admin / CRM</span>
                  <textarea
                    rows={3}
                    value={draftNotes}
                    onChange={(e) => setDraftNotes(e.target.value)}
                    placeholder="Observações comerciais, objeções ou próximos passos..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 resize-y"
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="submit"
                    data-testid="super-crm-save-drawer-btn"
                    disabled={savingDrawer}
                    className="inline-flex h-9 items-center gap-1.5 px-4 rounded-lg text-xs font-semibold text-white bg-[#009966] hover:bg-[#007a55] disabled:opacity-60 cursor-pointer"
                  >
                    {savingDrawer ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    Salvar alterações
                  </button>

                  {confirmDeleteKey === selectedRecord.compositeKey ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleDeleteLead(selectedRecord)}
                        className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-[11px] font-bold text-white bg-red-700 hover:bg-red-800 cursor-pointer"
                      >
                        Confirmar exclusão
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteKey(null)}
                        className="inline-flex h-8 items-center px-2.5 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteKey(selectedRecord.compositeKey)}
                      className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-[11px] font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 hover:bg-red-100 dark:hover:bg-red-900/60 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Excluir lead
                    </button>
                  )}
                </div>
              </form>

              {/* Message History Preview */}
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Últimas mensagens ({selectedRecord.lead.messages.length})
                </h4>
                {selectedRecord.lead.messages.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-3 text-center">
                    Nenhuma mensagem registrada nesta conversa ainda.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedRecord.lead.messages.slice(-8).map((msg) => (
                      <div
                        key={msg.id}
                        className={`rounded-lg px-3 py-2 text-xs border ${
                          msg.sender === 'cliente'
                            ? 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                            : 'bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-200/80 dark:border-emerald-900/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5">
                          <span className="uppercase">
                            {msg.sender === 'cliente'
                              ? 'Cliente'
                              : msg.sender === 'ia'
                                ? 'Agente IA'
                                : 'Operador'}
                          </span>
                          <span className="font-mono">{msg.timestamp}</span>
                        </div>
                        <p className="text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words">
                          {msg.text || msg.transcript || `[${msg.mediaType ?? 'mídia'}]`}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Create Lead Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4 app-backdrop-enter"
          onClick={() => setCreateOpen(false)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Novo lead no Super CRM Global"
            data-testid="super-crm-create-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateLead}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700/80 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Novo Lead (Cross-Tenant)
              </h3>
              <button
                type="button"
                aria-label="Fechar modal"
                onClick={() => setCreateOpen(false)}
                className="h-7 w-7 inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Tenant de destino *</span>
                <select
                  required
                  value={createTenantId}
                  onChange={(e) => setCreateTenantId(e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3 text-xs text-slate-900 dark:text-slate-100"
                >
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.companyName} ({t.nicheId})
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Nome *</span>
                  <input
                    type="text"
                    required
                    value={createName}
                    onChange={(e) => setCreateName(e.target.value)}
                    placeholder="Nome do cliente"
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3 text-xs text-slate-900 dark:text-slate-100"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Telefone *</span>
                  <input
                    type="text"
                    required
                    value={createPhone}
                    onChange={(e) => setCreatePhone(e.target.value)}
                    placeholder="5511999998888"
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Etapa</span>
                  <select
                    value={createStage}
                    onChange={(e) => setCreateStage(e.target.value as LeadStage)}
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3 text-xs text-slate-900 dark:text-slate-100"
                  >
                    {SUPER_CRM_STAGES.map((st) => (
                      <option key={st} value={st}>
                        {SUPER_CRM_STAGE_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Valor (R$)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={createValue}
                    onChange={(e) => setCreateValue(e.target.value)}
                    placeholder="0,00"
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Categoria</span>
                  <input
                    type="text"
                    value={createCategory}
                    onChange={(e) => setCreateCategory(e.target.value)}
                    placeholder="Opcional"
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3 text-xs text-slate-900 dark:text-slate-100"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Responsável</span>
                  <input
                    type="text"
                    value={createAssignee}
                    onChange={(e) => setCreateAssignee(e.target.value)}
                    placeholder="Opcional"
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3 text-xs text-slate-900 dark:text-slate-100"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Notas</span>
                <textarea
                  rows={2}
                  value={createNotes}
                  onChange={(e) => setCreateNotes(e.target.value)}
                  placeholder="Contexto inicial do lead..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </label>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="inline-flex h-8 items-center px-3 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={creating}
                className="inline-flex h-8 items-center gap-1.5 px-4 rounded-lg text-xs font-semibold text-white bg-[#009966] hover:bg-[#007a55] disabled:opacity-60 cursor-pointer"
              >
                {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Criar lead
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
