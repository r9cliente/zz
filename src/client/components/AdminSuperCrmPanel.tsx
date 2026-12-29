import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  BarChart3,
  Bot,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  ExternalLink,
  Filter,
  Kanban,
  Layers,
  Loader2,
  Megaphone,
  MessageSquare,
  Pause,
  Phone,
  Play,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Tag,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  bulkSuperCrmLeadsApi,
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
import {
  PLAN_SPECS,
  type LicenseStatus,
  type PlanId,
  type TenantRecord,
} from '../../shared/tenants';
import {
  buildSuperCrmCsv,
  countActiveSuperCrmFilters,
  DEFAULT_SUPER_CRM_FILTERS,
  extractSuperCrmFacets,
  filterAndSortSuperCrmLeads,
  SUPER_CRM_STAGE_LABELS,
  SUPER_CRM_STAGES,
  type SuperCrmBulkActionRequest,
  type SuperCrmFilterState,
  type SuperCrmLeadRecord,
  type SuperCrmResponse,
  type SuperCrmSortBy,
} from '../../shared/superCrm';
import { SuperCrmIntentAudiencesPanel } from './SuperCrmIntentAudiencesPanel';
import { SuperCrmAdsCampaignsPanel } from './SuperCrmAdsCampaignsPanel';
import { SuperCrmTrackingPanel } from './SuperCrmTrackingPanel';

interface AdminSuperCrmPanelProps {
  tenants: TenantRecord[];
  niches: NicheCatalogItem[];
  onOpenTenantLead: (tenantId: string, leadId: string) => Promise<void>;
  onOpenCampaigns?: () => void;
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

const PLAN_OPTIONS: PlanId[] = ['trial', 'starter', 'pro', 'enterprise'];

const LICENSE_STATUS_LABELS: Record<LicenseStatus, string> = {
  ativa: 'Ativa',
  trial: 'Trial',
  carencia: 'Carência',
  suspensa: 'Suspensa',
  expirada: 'Expirada',
};

const LICENSE_STATUS_OPTIONS: LicenseStatus[] = [
  'ativa',
  'trial',
  'carencia',
  'suspensa',
  'expirada',
];

const SORT_LABELS: Record<SuperCrmSortBy, string> = {
  recent: 'Mais urgentes / recentes',
  value_desc: 'Maior valor',
  value_asc: 'Menor valor',
  tenant: 'Tenant (A–Z)',
  name: 'Lead (A–Z)',
};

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
  onOpenCampaigns,
}: AdminSuperCrmPanelProps) {
  const [data, setData] = useState<SuperCrmResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [filters, setFilters] = useState<SuperCrmFilterState>(DEFAULT_SUPER_CRM_FILTERS);
  const [superCrmSection, setSuperCrmSection] = useState<'leads' | 'audiences' | 'ads' | 'tracking'>('leads');
  const [advancedFiltersOpen, setAdvancedFiltersOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const [bulkStage, setBulkStage] = useState<LeadStage>('qualificado');
  const [bulkAssignee, setBulkAssignee] = useState('');
  const [bulkTag, setBulkTag] = useState('');
  const [bulkMode, setBulkMode] = useState<'none' | 'assign' | 'tag' | 'delete'>('none');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [openingLeadKey, setOpeningLeadKey] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const selectAllRef = useRef<HTMLInputElement | null>(null);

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
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (createOpen) {
          setCreateOpen(false);
        } else if (selectedKey) {
          setSelectedKey(null);
        } else if (bulkMode !== 'none') {
          setBulkMode('none');
        }
        return;
      }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
          return;
        }
        if (searchInputRef.current) {
          e.preventDefault();
          searchInputRef.current.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedKey, createOpen, bulkMode]);

  // Prune stale selections whenever data refreshes or leads are deleted
  useEffect(() => {
    if (!data) return;
    const validKeys = new Set(data.leads.map((item) => item.compositeKey));
    setSelectedKeys((prev) => {
      if (prev.size === 0) return prev;
      const next = new Set<string>();
      for (const k of prev) {
        if (validKeys.has(k)) next.add(k);
      }
      return next.size === prev.size ? prev : next;
    });
  }, [data]);

  const facets = useMemo(
    () => (data ? extractSuperCrmFacets(data.leads) : { assignees: [], tags: [] }),
    [data],
  );

  const filteredLeads = useMemo(
    () => (data ? filterAndSortSuperCrmLeads(data.leads, filters) : []),
    [data, filters],
  );

  const activeFilterCount = useMemo(
    () => countActiveSuperCrmFilters(filters),
    [filters],
  );
  const hasActiveFilters = activeFilterCount > 0;

  const selectedRecords = useMemo(
    () => (data ? data.leads.filter((item) => selectedKeys.has(item.compositeKey)) : []),
    [data, selectedKeys],
  );
  const selectedCount = selectedRecords.length;
  const selectedDistinctTenantCount = useMemo(
    () => new Set(selectedRecords.map((item) => item.tenantId)).size,
    [selectedRecords],
  );
  const allFilteredSelected =
    filteredLeads.length > 0 &&
    filteredLeads.every((item) => selectedKeys.has(item.compositeKey));
  const someFilteredSelected =
    filteredLeads.some((item) => selectedKeys.has(item.compositeKey)) && !allFilteredSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someFilteredSelected;
    }
  }, [someFilteredSelected]);

  const toggleSelectKey = (compositeKey: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(compositeKey)) next.delete(compositeKey);
      else next.add(compositeKey);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        for (const item of filteredLeads) next.delete(item.compositeKey);
      } else {
        for (const item of filteredLeads) next.add(item.compositeKey);
      }
      return next;
    });
  };

  const clearSelection = () => {
    setSelectedKeys(new Set());
    setBulkMode('none');
    setBulkAssignee('');
    setBulkTag('');
  };

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ id: string; label: string; onClear: () => void }> = [];
    if (filters.query.trim()) {
      chips.push({
        id: 'query',
        label: `Busca: "${filters.query.trim()}"`,
        onClear: () => setFilters((prev) => ({ ...prev, query: '' })),
      });
    }
    if (filters.tenantId !== 'all') {
      const tName =
        tenants.find((t) => t.id === filters.tenantId)?.companyName ??
        data?.summary.byTenant.find((t) => t.tenantId === filters.tenantId)?.tenantName ??
        filters.tenantId;
      chips.push({
        id: 'tenantId',
        label: `Tenant: ${tName}`,
        onClear: () => setFilters((prev) => ({ ...prev, tenantId: 'all' })),
      });
    }
    if (filters.nicheId !== 'all') {
      const nName = niches.find((n) => n.id === filters.nicheId)?.name ?? filters.nicheId;
      chips.push({
        id: 'nicheId',
        label: `Nicho: ${nName}`,
        onClear: () => setFilters((prev) => ({ ...prev, nicheId: 'all' })),
      });
    }
    if (filters.planId !== 'all') {
      chips.push({
        id: 'planId',
        label: `Plano: ${PLAN_SPECS[filters.planId]?.name ?? filters.planId}`,
        onClear: () => setFilters((prev) => ({ ...prev, planId: 'all' })),
      });
    }
    if (filters.licenseStatus !== 'all') {
      chips.push({
        id: 'licenseStatus',
        label: `Licença: ${LICENSE_STATUS_LABELS[filters.licenseStatus]}`,
        onClear: () => setFilters((prev) => ({ ...prev, licenseStatus: 'all' })),
      });
    }
    if (filters.stage !== 'all') {
      chips.push({
        id: 'stage',
        label: `Etapa: ${SUPER_CRM_STAGE_LABELS[filters.stage]}`,
        onClear: () => setFilters((prev) => ({ ...prev, stage: 'all' })),
      });
    }
    if (filters.aiMode !== 'all') {
      chips.push({
        id: 'aiMode',
        label: filters.aiMode === 'active' ? 'IA: Ativa' : 'IA: Pausada',
        onClear: () => setFilters((prev) => ({ ...prev, aiMode: 'all' })),
      });
    }
    if (filters.assignee !== 'all') {
      chips.push({
        id: 'assignee',
        label:
          filters.assignee === 'unassigned'
            ? 'Responsável: Sem atribuição'
            : `Responsável: ${filters.assignee}`,
        onClear: () => setFilters((prev) => ({ ...prev, assignee: 'all' })),
      });
    }
    if (filters.tag !== 'all') {
      chips.push({
        id: 'tag',
        label: `Tag: #${filters.tag}`,
        onClear: () => setFilters((prev) => ({ ...prev, tag: 'all' })),
      });
    }
    if (filters.minValue.trim()) {
      chips.push({
        id: 'minValue',
        label: `Valor mín.: R$ ${filters.minValue.trim()}`,
        onClear: () => setFilters((prev) => ({ ...prev, minValue: '' })),
      });
    }
    if (filters.maxValue.trim()) {
      chips.push({
        id: 'maxValue',
        label: `Valor máx.: R$ ${filters.maxValue.trim()}`,
        onClear: () => setFilters((prev) => ({ ...prev, maxValue: '' })),
      });
    }
    if (filters.waitingOnly) {
      chips.push({
        id: 'waitingOnly',
        label: 'Aguardando resposta',
        onClear: () => setFilters((prev) => ({ ...prev, waitingOnly: false })),
      });
    }
    return chips;
  }, [filters, tenants, niches, data]);

  const showToast = (kind: 'ok' | 'err', text: string) => {
    setFeedback({ kind, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

  const handleBulkAction = async (
    action: SuperCrmBulkActionRequest['action'],
    extra: Partial<Pick<SuperCrmBulkActionRequest, 'stage' | 'assignee' | 'tag'>> = {},
    label = 'Ação em lote concluída',
  ) => {
    if (selectedRecords.length === 0) return;
    setBulkBusy(true);
    try {
      const items = selectedRecords.map((item) => ({
        tenantId: item.tenantId,
        leadId: item.lead.id,
      }));
      const res = await bulkSuperCrmLeadsApi({
        items,
        action,
        ...extra,
      });
      setData(res.superCrm);
      if (action === 'delete') {
        if (selectedKey && selectedKeys.has(selectedKey)) {
          setSelectedKey(null);
        }
        clearSelection();
      } else {
        setBulkMode('none');
        if (action === 'assign') setBulkAssignee('');
        if (action === 'add_tag') setBulkTag('');
      }
      const skipNote = res.skippedCount > 0 ? ` (${res.skippedCount} sem alteração)` : '';
      showToast('ok', `${label}: ${res.affectedCount} lead(s)${skipNote}.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Falha ao executar ação em lote.');
    } finally {
      setBulkBusy(false);
    }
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
              Todos os leads de todos os tenants em uma única fila: filtre por empresa, mova etapas, controle IA ou crie novos públicos para novos nichos a partir das intenções dos leads.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 p-0.5">
            <button
              type="button"
              data-testid="super-crm-section-leads"
              onClick={() => setSuperCrmSection('leads')}
              className={`inline-flex h-8 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                superCrmSection === 'leads'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Fila Global
            </button>
            <button
              type="button"
              data-testid="super-crm-section-audiences"
              onClick={() => setSuperCrmSection('audiences')}
              className={`inline-flex h-8 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                superCrmSection === 'audiences'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Públicos &amp; Nichos
            </button>
            <button
              type="button"
              data-testid="super-crm-section-ads"
              onClick={() => setSuperCrmSection('ads')}
              className={`inline-flex h-8 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                superCrmSection === 'ads'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Megaphone className="w-3.5 h-3.5" />
              Campanhas Ads
            </button>
            <button
              type="button"
              data-testid="super-crm-section-tracking"
              onClick={() => setSuperCrmSection('tracking')}
              className={`inline-flex h-8 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                superCrmSection === 'tracking'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Tracking &amp; Pixels
            </button>
          </div>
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
      ) : superCrmSection === 'audiences' ? (
        <SuperCrmIntentAudiencesPanel
          tenants={tenants}
          niches={niches}
          leads={data?.leads ?? []}
          onSuperCrmUpdated={(next) => setData(next)}
          onOpenTenantLead={onOpenTenantLead}
          onOpenCampaigns={onOpenCampaigns}
        />
      ) : superCrmSection === 'ads' ? (
        <SuperCrmAdsCampaignsPanel
          tenants={tenants}
          onGoToAudiences={() => setSuperCrmSection('audiences')}
        />
      ) : superCrmSection === 'tracking' ? (
        <SuperCrmTrackingPanel
          onGoToAds={() => setSuperCrmSection('ads')}
          onGoToAudiences={() => setSuperCrmSection('audiences')}
        />
      ) : summary && (
        <>
          {/* TOP Global Search & Collapsible Advanced Filters Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-3 sm:p-3.5 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="search"
                  data-testid="super-crm-global-search"
                  value={filters.query}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, query: e.target.value }))
                  }
                  placeholder="Busca global em todos os tenants: lead, telefone, empresa, nicho, responsável, tag ou mensagem... (atalho /)"
                  className="w-full h-10 pl-9 pr-20 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-950/70 text-xs sm:text-[13px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                />
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  {filters.query.trim().length > 0 && (
                    <button
                      type="button"
                      aria-label="Limpar busca global"
                      onClick={() => setFilters((prev) => ({ ...prev, query: '' }))}
                      className="h-6 w-6 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <span
                    data-testid="super-crm-search-count"
                    className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums font-semibold bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  >
                    {filteredLeads.length}/{summary.totalLeads}
                  </span>
                </div>
              </div>

              <button
                type="button"
                data-testid="super-crm-advanced-filters-toggle"
                aria-expanded={advancedFiltersOpen}
                onClick={() => setAdvancedFiltersOpen((prev) => !prev)}
                className={`inline-flex h-10 items-center gap-1.5 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  advancedFiltersOpen || hasActiveFilters
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
                    : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Filtros avançados
                {activeFilterCount > 0 && (
                  <span
                    data-testid="super-crm-active-filters-badge"
                    className="inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1 text-[10px] font-mono tabular-nums font-bold bg-emerald-600 text-white"
                  >
                    {activeFilterCount}
                  </span>
                )}
                {advancedFiltersOpen ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              <button
                type="button"
                data-testid="super-crm-waiting-toggle"
                onClick={() =>
                  setFilters((prev) => ({ ...prev, waitingOnly: !prev.waitingOnly }))
                }
                className={`inline-flex h-10 items-center gap-1.5 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  filters.waitingOnly
                    ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-400 dark:border-amber-600 text-amber-800 dark:text-amber-200'
                    : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-300 dark:hover:border-amber-700'
                }`}
              >
                <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                Aguardando
                <span className="font-mono tabular-nums text-[10.5px] opacity-80">
                  {summary.waitingReplyCount}
                </span>
              </button>

              <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 p-0.5">
                <button
                  type="button"
                  data-testid="super-crm-view-table"
                  onClick={() => setViewMode('table')}
                  className={`inline-flex h-8.5 items-center gap-1 px-2.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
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
                  className={`inline-flex h-8.5 items-center gap-1 px-2.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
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

            {/* Expandable Advanced Filters Panel */}
            {advancedFiltersOpen && (
              <div
                data-testid="super-crm-advanced-filters-panel"
                className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Tenant
                    </span>
                    <select
                      aria-label="Filtrar por tenant"
                      data-testid="super-crm-filter-tenant"
                      value={filters.tenantId}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, tenantId: e.target.value }))
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-2.5 text-xs text-slate-800 dark:text-slate-100"
                    >
                      <option value="all">Todos os tenants</option>
                      {summary.byTenant.map((t) => (
                        <option key={t.tenantId} value={t.tenantId}>
                          {t.tenantName} ({t.leadCount})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Nicho
                    </span>
                    <select
                      aria-label="Filtrar por nicho"
                      data-testid="super-crm-filter-niche"
                      value={filters.nicheId}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, nicheId: e.target.value }))
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-2.5 text-xs text-slate-800 dark:text-slate-100"
                    >
                      <option value="all">Todos os nichos</option>
                      {niches.map((niche) => (
                        <option key={niche.id} value={niche.id}>
                          {niche.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Plano do tenant
                    </span>
                    <select
                      aria-label="Filtrar por plano do tenant"
                      data-testid="super-crm-filter-plan"
                      value={filters.planId}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          planId: e.target.value as SuperCrmFilterState['planId'],
                        }))
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-2.5 text-xs text-slate-800 dark:text-slate-100"
                    >
                      <option value="all">Todos os planos</option>
                      {PLAN_OPTIONS.map((planId) => (
                        <option key={planId} value={planId}>
                          {PLAN_SPECS[planId].name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Status da licença
                    </span>
                    <select
                      aria-label="Filtrar por status da licença"
                      data-testid="super-crm-filter-license"
                      value={filters.licenseStatus}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          licenseStatus: e.target.value as SuperCrmFilterState['licenseStatus'],
                        }))
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-2.5 text-xs text-slate-800 dark:text-slate-100"
                    >
                      <option value="all">Todas as licenças</option>
                      {LICENSE_STATUS_OPTIONS.map((status) => (
                        <option key={status} value={status}>
                          {LICENSE_STATUS_LABELS[status]}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Etapa
                    </span>
                    <select
                      aria-label="Filtrar por etapa"
                      data-testid="super-crm-filter-stage"
                      value={filters.stage}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          stage: e.target.value as SuperCrmFilterState['stage'],
                        }))
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-2.5 text-xs text-slate-800 dark:text-slate-100"
                    >
                      <option value="all">Todas as etapas</option>
                      {SUPER_CRM_STAGES.map((stage) => (
                        <option key={stage} value={stage}>
                          {SUPER_CRM_STAGE_LABELS[stage]}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Status da IA
                    </span>
                    <select
                      aria-label="Filtrar por status da IA"
                      data-testid="super-crm-filter-ai"
                      value={filters.aiMode}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          aiMode: e.target.value as SuperCrmFilterState['aiMode'],
                        }))
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-2.5 text-xs text-slate-800 dark:text-slate-100"
                    >
                      <option value="all">IA: Todas</option>
                      <option value="active">IA Ativa</option>
                      <option value="paused">IA Pausada</option>
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Responsável
                    </span>
                    <select
                      aria-label="Filtrar por responsável"
                      data-testid="super-crm-filter-assignee"
                      value={filters.assignee}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, assignee: e.target.value }))
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-2.5 text-xs text-slate-800 dark:text-slate-100"
                    >
                      <option value="all">Todos os responsáveis</option>
                      <option value="unassigned">Sem atribuição</option>
                      {facets.assignees.map((assignee) => (
                        <option key={assignee} value={assignee}>
                          {assignee}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Tag
                    </span>
                    <select
                      aria-label="Filtrar por tag"
                      data-testid="super-crm-filter-tag"
                      value={filters.tag}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, tag: e.target.value }))
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-2.5 text-xs text-slate-800 dark:text-slate-100"
                    >
                      <option value="all">Todas as tags</option>
                      {facets.tags.map((tag) => (
                        <option key={tag} value={tag}>
                          #{tag}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Valor mín. (R$)
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      data-testid="super-crm-filter-min-value"
                      value={filters.minValue}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, minValue: e.target.value }))
                      }
                      placeholder="Ex.: 1000"
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-2.5 text-xs font-mono tabular-nums text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Valor máx. (R$)
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      data-testid="super-crm-filter-max-value"
                      value={filters.maxValue}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, maxValue: e.target.value }))
                      }
                      placeholder="Ex.: 50000"
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-2.5 text-xs font-mono tabular-nums text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Ordenação
                    </span>
                    <select
                      aria-label="Ordenar leads"
                      data-testid="super-crm-filter-sort"
                      value={filters.sortBy}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          sortBy: e.target.value as SuperCrmSortBy,
                        }))
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-2.5 text-xs text-slate-800 dark:text-slate-100"
                    >
                      {(Object.keys(SORT_LABELS) as SuperCrmSortBy[]).map((sortKey) => (
                        <option key={sortKey} value={sortKey}>
                          {SORT_LABELS[sortKey]}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="flex items-end gap-2">
                    <button
                      type="button"
                      data-testid="super-crm-clear-all-filters"
                      disabled={!hasActiveFilters && filters.sortBy === 'recent'}
                      onClick={() => setFilters(DEFAULT_SUPER_CRM_FILTERS)}
                      className="w-full inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-45"
                    >
                      <Filter className="w-3.5 h-3.5" />
                      Limpar todos os filtros
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Active Filter Chips Summary */}
            {activeFilterChips.length > 0 && (
              <div
                data-testid="super-crm-active-chips"
                className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800"
              >
                <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 mr-0.5">
                  Filtros ativos:
                </span>
                {activeFilterChips.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={chip.onClear}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer"
                  >
                    {chip.label}
                    <X className="w-3 h-3 opacity-75" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setFilters(DEFAULT_SUPER_CRM_FILTERS)}
                  className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white underline underline-offset-2 ml-1 cursor-pointer"
                >
                  Limpar tudo
                </button>
              </div>
            )}
          </div>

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

          {/* Simultaneous Multi-Tenant Bulk Action Bar */}
          {selectedCount > 0 && (
            <div
              data-testid="super-crm-bulk-bar"
              className="rounded-2xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50/90 dark:bg-emerald-950/60 p-3 flex flex-wrap items-center justify-between gap-2.5"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-950 dark:text-emerald-100">
                <span className="inline-flex h-7 items-center gap-1.5 px-2.5 rounded-lg bg-emerald-600 text-white font-mono tabular-nums">
                  <Layers className="w-3.5 h-3.5" />
                  {selectedCount}
                </span>
                <span>
                  {selectedCount === 1 ? 'lead selecionado' : 'leads selecionados'} em{' '}
                  <strong className="font-mono tabular-nums">{selectedDistinctTenantCount}</strong>{' '}
                  {selectedDistinctTenantCount === 1 ? 'tenant' : 'tenants'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 p-0.5">
                  <select
                    aria-label="Etapa para mover leads selecionados"
                    value={bulkStage}
                    onChange={(e) => setBulkStage(e.target.value as LeadStage)}
                    className="h-7 rounded-md bg-transparent px-2 text-[11px] font-semibold text-slate-800 dark:text-slate-100 focus:outline-none"
                  >
                    {SUPER_CRM_STAGES.map((stage) => (
                      <option key={stage} value={stage}>
                        {SUPER_CRM_STAGE_LABELS[stage]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    data-testid="super-crm-bulk-move-btn"
                    disabled={bulkBusy}
                    onClick={() =>
                      void handleBulkAction(
                        'move_stage',
                        { stage: bulkStage },
                        `Movidos para ${SUPER_CRM_STAGE_LABELS[bulkStage]}`,
                      )
                    }
                    className="inline-flex h-7 items-center px-2.5 rounded-md text-[11px] font-bold text-white bg-emerald-700 hover:bg-emerald-800 cursor-pointer disabled:opacity-55"
                  >
                    Mover
                  </button>
                </div>

                <button
                  type="button"
                  data-testid="super-crm-bulk-pause-ai-btn"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkAction('pause_ai', {}, 'IA pausada')}
                  className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-[11px] font-semibold bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 hover:bg-amber-200/80 dark:hover:bg-amber-900/70 cursor-pointer disabled:opacity-55"
                >
                  <Pause className="w-3 h-3" />
                  Pausar IA
                </button>

                <button
                  type="button"
                  data-testid="super-crm-bulk-resume-ai-btn"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkAction('resume_ai', {}, 'IA reativada')}
                  className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/50 cursor-pointer disabled:opacity-55"
                >
                  <Play className="w-3 h-3" />
                  Ativar IA
                </button>

                {bulkMode === 'assign' ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleBulkAction(
                        'assign',
                        { assignee: bulkAssignee.trim() },
                        bulkAssignee.trim()
                          ? `Atribuído a ${bulkAssignee.trim()}`
                          : 'Responsável removido',
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 p-0.5"
                  >
                    <input
                      type="text"
                      value={bulkAssignee}
                      onChange={(e) => setBulkAssignee(e.target.value)}
                      placeholder="Responsável (vazio limpa)"
                      autoFocus
                      className="h-7 w-40 px-2 rounded-md bg-transparent text-[11px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={bulkBusy}
                      className="h-7 px-2.5 rounded-md text-[11px] font-bold text-white bg-emerald-700 hover:bg-emerald-800 cursor-pointer disabled:opacity-55"
                    >
                      Aplicar
                    </button>
                    <button
                      type="button"
                      aria-label="Cancelar atribuição"
                      onClick={() => setBulkMode('none')}
                      className="h-7 w-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    data-testid="super-crm-bulk-assign-toggle"
                    disabled={bulkBusy}
                    onClick={() => setBulkMode('assign')}
                    className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-55"
                  >
                    <UserCheck className="w-3 h-3" />
                    Atribuir
                  </button>
                )}

                {bulkMode === 'tag' ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!bulkTag.trim()) return;
                      void handleBulkAction(
                        'add_tag',
                        { tag: bulkTag.trim() },
                        `Tag #${bulkTag.trim()} aplicada`,
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 p-0.5"
                  >
                    <input
                      type="text"
                      value={bulkTag}
                      onChange={(e) => setBulkTag(e.target.value)}
                      placeholder="Ex.: vip, urgente"
                      autoFocus
                      className="h-7 w-32 px-2 rounded-md bg-transparent text-[11px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={bulkBusy || !bulkTag.trim()}
                      className="h-7 px-2.5 rounded-md text-[11px] font-bold text-white bg-emerald-700 hover:bg-emerald-800 cursor-pointer disabled:opacity-55"
                    >
                      Aplicar
                    </button>
                    <button
                      type="button"
                      aria-label="Cancelar tag"
                      onClick={() => setBulkMode('none')}
                      className="h-7 w-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    data-testid="super-crm-bulk-tag-toggle"
                    disabled={bulkBusy}
                    onClick={() => setBulkMode('tag')}
                    className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-55"
                  >
                    <Tag className="w-3 h-3" />
                    Tag
                  </button>
                )}

                {bulkMode === 'delete' ? (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      data-testid="super-crm-bulk-delete-confirm"
                      disabled={bulkBusy}
                      onClick={() => void handleBulkAction('delete', {}, 'Leads removidos')}
                      className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-[11px] font-bold text-white bg-red-700 hover:bg-red-800 cursor-pointer disabled:opacity-55"
                    >
                      {bulkBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                      Confirmar ({selectedCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setBulkMode('none')}
                      className="inline-flex h-8 items-center px-2 rounded-lg text-[11px] font-medium bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    data-testid="super-crm-bulk-delete-btn"
                    disabled={bulkBusy}
                    onClick={() => setBulkMode('delete')}
                    className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-[11px] font-semibold bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900 hover:bg-red-100 dark:hover:bg-red-900/60 cursor-pointer disabled:opacity-55"
                  >
                    <Trash2 className="w-3 h-3" />
                    Excluir
                  </button>
                )}

                <button
                  type="button"
                  onClick={clearSelection}
                  className="inline-flex h-8 items-center gap-1 px-2 rounded-lg text-[11px] font-medium text-emerald-900 dark:text-emerald-200 hover:bg-emerald-200/60 dark:hover:bg-emerald-900/60 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  Limpar
                </button>
              </div>
            </div>
          )}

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
                <table className="w-full text-left border-collapse min-w-[860px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 pl-4 pr-2 w-9">
                        <input
                          ref={selectAllRef}
                          type="checkbox"
                          data-testid="super-crm-select-all"
                          aria-label="Selecionar todos os leads filtrados"
                          checked={allFilteredSelected}
                          onChange={toggleSelectAllFiltered}
                          className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                        />
                      </th>
                      <th className="py-2.5 px-3">Lead / Última Mensagem</th>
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
                      const isSelected = selectedKeys.has(record.compositeKey);
                      return (
                        <tr
                          key={record.compositeKey}
                          data-testid="super-crm-lead-row"
                          className={`transition-colors ${
                            isSelected
                              ? 'bg-emerald-50/60 dark:bg-emerald-950/25'
                              : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="py-3 pl-4 pr-2 align-top">
                            <input
                              type="checkbox"
                              aria-label={`Selecionar lead ${record.lead.name}`}
                              checked={isSelected}
                              onChange={() => toggleSelectKey(record.compositeKey)}
                              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                            />
                          </td>
                          <td className="py-3 px-3 max-w-[300px]">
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
                      {colLeads.map((record) => {
                        const isSelected = selectedKeys.has(record.compositeKey);
                        return (
                        <div
                          key={record.compositeKey}
                          data-testid="super-crm-kanban-card"
                          className={`rounded-xl border p-2.5 space-y-2 transition-colors ${
                            isSelected
                              ? 'border-emerald-400 dark:border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/30'
                              : 'border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-950/70 hover:border-emerald-300 dark:hover:border-emerald-700'
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            <input
                              type="checkbox"
                              aria-label={`Selecionar lead ${record.lead.name}`}
                              checked={isSelected}
                              onChange={() => toggleSelectKey(record.compositeKey)}
                              className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                            />
                            <button
                              type="button"
                              onClick={() => setSelectedKey(record.compositeKey)}
                              className="flex-1 min-w-0 text-left cursor-pointer"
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
                          </div>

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
                        );
                      })}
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
