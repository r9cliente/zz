import { useEffect, useMemo, useRef, useState } from 'react';
import { GreenMascot } from './BrandMascots';
import {
  AlertTriangle,
  ArrowDownToLine,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  GripVertical,
  Kanban,
  List,
  MapPin,
  MessageSquare,
  Pause,
  Play,
  Receipt,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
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
import {
  computeLeadSlaStatus,
  type BulkLeadAction,
  type SlaThresholds,
} from '../../shared/teamOps';
import { computeFollowUpPresetIso } from '../../shared/inbox';
import {
  collectLeadGeoFilterOptions,
  extractLeadGeoAndDoc,
  filterLeadsByCrmGeoAndDoc,
  isLeadInHandoff,
  pickMostUrgentUnpaidInvoice,
} from '../../shared/pixReminders';
import { CrmFunnelCharts } from './CrmFunnelCharts';
import { LeadDetailDrawer } from './LeadDetailDrawer';
import { TeamOpsMetricsPanel } from './TeamOpsMetricsPanel';
import { LeadRoutingEnginePanel } from './LeadRoutingEnginePanel';
import type { RoutingAssignmentPayload, RoutingStrategy } from '../../shared/leadRouting';
import { CrmCustomFieldsManager } from './CrmCustomFieldsManager';
import type { AgentTeamMember } from '../../shared/agentPlatform';
import {
  getLeadFieldCompletion,
  type CustomLeadField,
  type LeadCollectionGlobalRules,
} from '../../shared/customLeadFields';
import type { CustomLeadFieldWritePayload } from '../api';
import { AnimatedCheckIcon, CompletionBurst, FieldCompletionBar } from './MotionFeedback';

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
      customFields: Record<string, string>;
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
  slaThresholds?: SlaThresholds;
  operatorName?: string;
  customFields?: CustomLeadField[];
  leadCollectionRules?: LeadCollectionGlobalRules;
  tenantNicheId?: string;
  tenantCompanyName?: string;
  agents?: AgentTeamMember[];
  onCreateCustomField?: (payload: CustomLeadFieldWritePayload) => Promise<void>;
  onUpdateCustomField?: (
    fieldId: string,
    patch: Partial<CustomLeadFieldWritePayload>,
  ) => Promise<void>;
  onDeleteCustomField?: (fieldId: string) => Promise<void>;
  onSaveLeadCollectionRules?: (rules: LeadCollectionGlobalRules) => Promise<void>;
  onApplyCustomFieldPreset?: (payload: {
    presetId: string;
    mode: 'merge' | 'replace';
    applyTone?: boolean;
  }) => Promise<{ presetName: string; createdCount: number; totalCount: number }>;
  tenantId?: string;
  onBulkAction?: (payload: {
    leadIds: string[];
    action: BulkLeadAction;
    stage?: LeadStage;
    assignee?: string;
    tags?: string[];
    followUpAt?: string;
  }) => Promise<{ updatedCount: number; deletedCount: number; skippedCount: number }>;
  onApplyLeadRouting?: (payload: {
    strategy: RoutingStrategy;
    assignments: RoutingAssignmentPayload[];
  }) => Promise<{ assignedCount: number; skippedCount: number }>;
}

type CrmDisplayMode = 'kanban' | 'lista' | 'campos';

const KANBAN_CARD_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.78,
};

const KANBAN_SNAPPY_SPRING = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 34,
  mass: 0.65,
};

const KANBAN_DROP_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 30,
  mass: 0.75,
};

const KANBAN_REDUCED_TRANSITION = {
  duration: 0.14,
  ease: 'easeOut' as const,
};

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
  slaThresholds,
  operatorName,
  customFields = [],
  leadCollectionRules,
  tenantNicheId,
  tenantCompanyName,
  agents = [],
  onCreateCustomField,
  onUpdateCustomField,
  onDeleteCustomField,
  onSaveLeadCollectionRules,
  onApplyCustomFieldPreset,
  tenantId,
  onBulkAction,
  onApplyLeadRouting,
}: LeadsViewProps) {
  const [displayMode, setDisplayMode] = useState<CrmDisplayMode>('kanban');
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<LeadStage | 'todos'>('todos');
  const [quickStatusFilter, setQuickStatusFilter] = useState<CrmQuickStatusFilter>('todos');
  const [categoryFilter, setCategoryFilter] = useState<string>('todas');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('todos');
  const [cityFilter, setCityFilter] = useState<string>('todas');
  const [neighborhoodFilter, setNeighborhoodFilter] = useState<string>('todos');
  const [onlyValidDoc, setOnlyValidDoc] = useState<boolean>(false);
  const [onlyHandoff, setOnlyHandoff] = useState<boolean>(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkStage, setBulkStage] = useState<LeadStage>('qualificado');
  const [bulkAssignee, setBulkAssignee] = useState<string>(operatorName || '');
  const [bulkTag, setBulkTag] = useState<string>('');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [draggingLeadId, setDraggingLeadId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<LeadStage | null>(null);
  const [recentlyMovedLeadId, setRecentlyMovedLeadId] = useState<string | null>(null);
  const [isMobileKanban, setIsMobileKanban] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );
  const [mobileKanbanStage, setMobileKanbanStage] = useState<LeadStage>('novo');
  const [mobileSlideDir, setMobileSlideDir] = useState<1 | -1>(1);
  const mobileStageInitializedRef = useRef(false);
  const mobileStageTabsRef = useRef<HTMLDivElement | null>(null);
  const touchSwipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const dragDepthByStageRef = useRef<Partial<Record<LeadStage, number>>>({});
  const movedTimerRef = useRef<number | null>(null);
  const prevLeadCompletionRef = useRef<Map<string, number>>(new Map());
  const [fieldCompletedLeadIds, setFieldCompletedLeadIds] = useState<Record<string, number>>({});
  const fieldPulseTimersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobileKanban(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const enabledCount = customFields.filter((f) => f.enabled).length;
    if (enabledCount === 0) {
      prevLeadCompletionRef.current = new Map();
      return;
    }
    const prev = prevLeadCompletionRef.current;
    const next = new Map<string, number>();
    const newlyIncreased: string[] = [];

    for (const lead of leads) {
      const comp = getLeadFieldCompletion(customFields, lead);
      next.set(lead.id, comp.filled);
      const before = prev.get(lead.id);
      if (before !== undefined && comp.filled > before) {
        newlyIncreased.push(lead.id);
      }
    }
    prevLeadCompletionRef.current = next;

    if (newlyIncreased.length > 0) {
      const nonce = Date.now();
      setFieldCompletedLeadIds((curr) => {
        const updated = { ...curr };
        for (const id of newlyIncreased) updated[id] = nonce;
        return updated;
      });
      for (const id of newlyIncreased) {
        if (fieldPulseTimersRef.current[id]) {
          window.clearTimeout(fieldPulseTimersRef.current[id]);
        }
        fieldPulseTimersRef.current[id] = window.setTimeout(() => {
          setFieldCompletedLeadIds((curr) => {
            if (curr[id] !== nonce) return curr;
            const copy = { ...curr };
            delete copy[id];
            return copy;
          });
        }, 1400);
      }
    }
  }, [leads, customFields]);

  useEffect(() => {
    return () => {
      if (movedTimerRef.current !== null) {
        window.clearTimeout(movedTimerRef.current);
      }
      Object.values(fieldPulseTimersRef.current).forEach((t) => window.clearTimeout(t));
    };
  }, []);

  useEffect(() => {
    if (!draggingLeadId) return;
    const clearDrag = () => {
      dragDepthByStageRef.current = {};
      setDraggingLeadId(null);
      setDragOverStage(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') clearDrag();
    };
    const handleWindowDrop = (e: DragEvent) => {
      if (!e.defaultPrevented) clearDrag();
    };
    window.addEventListener('dragend', clearDrag);
    window.addEventListener('drop', handleWindowDrop);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('dragend', clearDrag);
      window.removeEventListener('drop', handleWindowDrop);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [draggingLeadId]);

  const categoryLabelMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const cat of activeNiche.categories) {
      map[cat.id] = cat.label;
    }
    return map;
  }, [activeNiche]);

  const availableAssignees = useMemo(() => {
    const set = new Set<string>();
    for (const l of leads) {
      if (l.assignee?.trim()) set.add(l.assignee.trim());
    }
    if (operatorName?.trim()) set.add(operatorName.trim());
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [leads, operatorName]);

  const matchesAssignee = (lead: Lead) => {
    if (assigneeFilter === 'todos') return true;
    if (assigneeFilter === 'Sem responsável') return !lead.assignee?.trim();
    return (lead.assignee?.trim() ?? '') === assigneeFilter;
  };

  const metrics = useMemo(() => computePipelineMetrics(leads, invoices), [leads, invoices]);
  const metricsRefreshKey = useMemo(
    () =>
      `${leads.length}:${leads.map((l) => `${l.id}-${l.stage}-${l.assignee ?? ''}-${l.aiPaused}-${(l.tags ?? []).join(',')}-${l.messages.length}`).join('|')}:${invoices.filter((i) => i.status === 'pago').length}`,
    [leads, invoices],
  );
  const baseSearchedLeads = useMemo(
    () => filterLeads(leads, search, 'todos', categoryFilter).filter(matchesAssignee),
    [leads, search, categoryFilter, assigneeFilter],
  );
  const quickStatusCounts = useMemo(
    () => countLeadsByQuickStatus(baseSearchedLeads),
    [baseSearchedLeads],
  );
  const geoFilterOptions = useMemo(() => collectLeadGeoFilterOptions(leads), [leads]);
  const geoAndDocCriteria = useMemo(
    () => ({
      city: cityFilter,
      neighborhood: neighborhoodFilter,
      onlyValidDoc,
      onlyHandoff,
    }),
    [cityFilter, neighborhoodFilter, onlyValidDoc, onlyHandoff],
  );
  const hasGeoDocOrHandoffFilter =
    cityFilter !== 'todas' ||
    neighborhoodFilter !== 'todos' ||
    onlyValidDoc ||
    onlyHandoff;
  const urgentPixByLeadId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof pickMostUrgentUnpaidInvoice>>();
    const grouped = new Map<string, Invoice[]>();
    for (const inv of invoices) {
      if (inv.status === 'pago') continue;
      const list = grouped.get(inv.leadId);
      if (list) list.push(inv);
      else grouped.set(inv.leadId, [inv]);
    }
    for (const lead of leads) {
      const byId = grouped.get(lead.id) ?? [];
      const byName = invoices.filter(
        (inv) =>
          inv.status !== 'pago' &&
          inv.leadId !== lead.id &&
          inv.customerName.trim().toLowerCase() === lead.name.trim().toLowerCase(),
      );
      const combined = byName.length > 0 ? [...byId, ...byName] : byId;
      if (combined.length > 0) {
        const picked = pickMostUrgentUnpaidInvoice(combined);
        if (picked) map.set(lead.id, picked);
      }
    }
    return map;
  }, [leads, invoices]);

  const filteredLeads = useMemo(
    () =>
      filterLeadsByCrmGeoAndDoc(
        filterLeads(leads, search, stageFilter, categoryFilter).filter(
          (lead) => matchesAssignee(lead) && matchesQuickStatusFilter(lead, quickStatusFilter),
        ),
        geoAndDocCriteria,
        slaThresholds,
      ),
    [leads, search, stageFilter, categoryFilter, assigneeFilter, quickStatusFilter, geoAndDocCriteria, slaThresholds],
  );
  const kanbanLeads = useMemo(
    () =>
      filterLeadsByCrmGeoAndDoc(
        baseSearchedLeads.filter((lead) => matchesQuickStatusFilter(lead, quickStatusFilter)),
        geoAndDocCriteria,
        slaThresholds,
      ),
    [baseSearchedLeads, quickStatusFilter, geoAndDocCriteria, slaThresholds],
  );
  const kanbanColumns = useMemo(
    () => buildKanbanColumns(kanbanLeads, activeNiche.stageLabels),
    [kanbanLeads, activeNiche.stageLabels],
  );
  const visibleLeads = displayMode === 'kanban' ? kanbanLeads : filteredLeads;

  // On mobile, default initial Kanban view to the first stage that has leads so the screen is never misleadingly blank.
  useEffect(() => {
    if (kanbanColumns.length === 0) return;
    if (!mobileStageInitializedRef.current) {
      mobileStageInitializedRef.current = true;
      const firstPopulated = kanbanColumns.find((c) => c.leads.length > 0);
      setMobileKanbanStage(firstPopulated ? firstPopulated.stage : kanbanColumns[0].stage);
      return;
    }
    if (!kanbanColumns.some((c) => c.stage === mobileKanbanStage)) {
      setMobileKanbanStage(kanbanColumns[0].stage);
    }
  }, [kanbanColumns, mobileKanbanStage]);

  // Keep the active mobile stage tab scrolled cleanly into view without scrolling the whole page.
  useEffect(() => {
    if (!isMobileKanban) return;
    const container = mobileStageTabsRef.current;
    if (!container) return;
    const activeBtn = container.querySelector<HTMLButtonElement>(`[data-stage-tab="${mobileKanbanStage}"]`);
    if (!activeBtn) return;
    const targetLeft =
      activeBtn.offsetLeft - Math.max(0, (container.clientWidth - activeBtn.offsetWidth) / 2);
    container.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }, [isMobileKanban, mobileKanbanStage]);

  const selectMobileStage = (nextStage: LeadStage) => {
    if (nextStage === mobileKanbanStage) return;
    const curIdx = kanbanColumns.findIndex((c) => c.stage === mobileKanbanStage);
    const nextIdx = kanbanColumns.findIndex((c) => c.stage === nextStage);
    if (curIdx !== -1 && nextIdx !== -1) {
      setMobileSlideDir(nextIdx >= curIdx ? 1 : -1);
    }
    setMobileKanbanStage(nextStage);
  };

  const handleKanbanTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isMobileKanban || e.touches.length !== 1) return;
    const t = e.touches[0];
    touchSwipeStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleKanbanTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isMobileKanban || !touchSwipeStartRef.current || e.changedTouches.length !== 1) return;
    const start = touchSwipeStartRef.current;
    touchSwipeStartRef.current = null;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    // Ignore vertical scrolls and small accidental taps
    if (Math.abs(dx) < 55 || Math.abs(dx) <= Math.abs(dy) * 1.4) return;
    const idx = kanbanColumns.findIndex((c) => c.stage === mobileKanbanStage);
    if (idx === -1) return;
    if (dx < 0 && idx < kanbanColumns.length - 1) {
      selectMobileStage(kanbanColumns[idx + 1].stage);
    } else if (dx > 0 && idx > 0) {
      selectMobileStage(kanbanColumns[idx - 1].stage);
    }
  };
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allVisibleSelected =
    visibleLeads.length > 0 && visibleLeads.every((l) => selectedIdSet.has(l.id));

  const toggleSelectLead = (leadId: string) => {
    setSelectedIds((prev) =>
      prev.includes(leadId) ? prev.filter((id) => id !== leadId) : [...prev, leadId],
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(visibleLeads.map((l) => l.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...visibleLeads.map((l) => l.id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const runBulkAction = async (payload: {
    action: BulkLeadAction;
    stage?: LeadStage;
    assignee?: string;
    tags?: string[];
    followUpAt?: string;
  }) => {
    if (!onBulkAction || selectedIds.length === 0) return;
    setBulkBusy(true);
    setActionError(null);
    setActionFeedback(null);
    try {
      const res = await onBulkAction({
        leadIds: selectedIds,
        ...payload,
      });
      setSelectedIds([]);
      setConfirmBulkDelete(false);
      if (payload.action === 'delete') {
        setActionFeedback(
          `${res.deletedCount} lead${res.deletedCount === 1 ? '' : 's'} excluído${res.deletedCount === 1 ? '' : 's'}.`,
        );
      } else {
        setActionFeedback(
          `Ação em lote concluída: ${res.updatedCount} atualizado${res.updatedCount === 1 ? '' : 's'}${res.skippedCount > 0 ? ` · ${res.skippedCount} sem alteração` : ''}.`,
        );
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Falha ao executar ação em lote.');
    } finally {
      setBulkBusy(false);
    }
  };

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
    setActionError(null);
    setRecentlyMovedLeadId(leadId);
    if (movedTimerRef.current !== null) {
      window.clearTimeout(movedTimerRef.current);
    }
    try {
      await onStageChange(leadId, stage);
      if (isMobileKanban) {
        selectMobileStage(stage);
      }
      const targetLabel = activeNiche.stageLabels[stage] ?? stage;
      const movedLead = leads.find((l) => l.id === leadId);
      setActionFeedback(
        movedLead
          ? `"${movedLead.name}" movido para ${targetLabel}.`
          : `Lead movido para ${targetLabel}.`,
      );
      movedTimerRef.current = window.setTimeout(() => {
        setRecentlyMovedLeadId((current) => (current === leadId ? null : current));
        movedTimerRef.current = null;
      }, 900);
    } catch (err) {
      setRecentlyMovedLeadId((current) => (current === leadId ? null : current));
      setActionError(err instanceof Error ? err.message : 'Erro ao mover lead de etapa.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAiToggle = async (lead: Lead) => {
    setBusyId(lead.id);
    setActionError(null);
    try {
      await onToggleAi(lead.id, !lead.aiPaused);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao alterar status da IA.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (leadId: string) => {
    setBusyId(leadId);
    setActionError(null);
    try {
      await onDeleteLead(leadId);
      setSelectedIds((prev) => prev.filter((id) => id !== leadId));
      if (selectedLeadId === leadId) setSelectedLeadId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao excluir lead.');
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

  const draggingLead = useMemo(
    () => (draggingLeadId ? leads.find((l) => l.id === draggingLeadId) ?? null : null),
    [leads, draggingLeadId],
  );
  const dragSourceStage = draggingLead?.stage ?? null;

  const resetDragState = () => {
    dragDepthByStageRef.current = {};
    setDraggingLeadId(null);
    setDragOverStage(null);
  };

  const handleColumnDragEnter = (e: React.DragEvent<HTMLDivElement>, stage: LeadStage) => {
    if (!draggingLeadId) return;
    e.preventDefault();
    dragDepthByStageRef.current[stage] = (dragDepthByStageRef.current[stage] ?? 0) + 1;
    if (dragOverStage !== stage) {
      setDragOverStage(stage);
    }
  };

  const handleColumnDragOver = (e: React.DragEvent<HTMLDivElement>, stage: LeadStage) => {
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = stage === dragSourceStage ? 'none' : 'move';
    }
    if (dragOverStage !== stage) {
      setDragOverStage(stage);
    }
  };

  const handleColumnDragLeave = (e: React.DragEvent<HTMLDivElement>, stage: LeadStage) => {
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) return;
    const nextDepth = Math.max(0, (dragDepthByStageRef.current[stage] ?? 1) - 1);
    dragDepthByStageRef.current[stage] = nextDepth;
    if (nextDepth === 0) {
      setDragOverStage((prev) => (prev === stage ? null : prev));
    }
  };

  const handleDropOnStage = (targetStage: LeadStage, fallbackLeadId?: string | null) => {
    const leadId = draggingLeadId || fallbackLeadId || null;
    resetDragState();
    if (!leadId) return;
    const lead = leads.find((l) => l.id === leadId);
    if (!lead || lead.stage === targetStage) return;
    void handleStage(leadId, targetStage);
  };

  return (
    <div className="space-y-6">
      <section aria-label="Indicadores comerciais" className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-5 flex items-start justify-between gap-2 crm-card-enter crm-enter-delay-0 min-w-0">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">Pipeline em negociação</p>
            <p className="mt-1.5 sm:mt-2 text-base sm:text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums whitespace-nowrap">
              {formatBRL(metrics.pipelineCreditVolume)}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
              {metrics.totalLeads} contatos · {metrics.activeAiCount} IA
            </p>
          </div>
          <div className="hidden sm:block shrink-0">
            <GreenMascot size={28} status="respondendo" interactive={false} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-5 crm-card-enter crm-enter-delay-1 min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">Vendas / Fechamentos</p>
          <p className="mt-1.5 sm:mt-2 text-base sm:text-2xl font-semibold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums whitespace-nowrap">
            {formatBRL(metrics.closedCreditVolume)}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">{activeNiche.name}</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-5 crm-card-enter crm-enter-delay-2 min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">Faturas PIX recebidas</p>
          <p className="mt-1.5 sm:mt-2 text-base sm:text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums whitespace-nowrap">
            {formatBRL(metrics.paidInvoicesAmount)}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">Confirmadas</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-5 crm-card-enter crm-enter-delay-3 min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">A receber (em aberto)</p>
          <p className="mt-1.5 sm:mt-2 text-base sm:text-2xl font-semibold text-amber-700 dark:text-amber-400 font-mono tabular-nums whitespace-nowrap">
            {formatBRL(metrics.pendingInvoicesAmount)}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">Aguardando PIX</p>
        </div>
      </section>

      <TeamOpsMetricsPanel
        refreshKey={metricsRefreshKey}
        stageLabels={activeNiche.stageLabels}
        onFilterByAssignee={(assignee) => setAssigneeFilter(assignee)}
      />

      {onApplyLeadRouting && (
        <LeadRoutingEnginePanel
          tenantKey={tenantId}
          leads={leads}
          stageLabels={activeNiche.stageLabels}
          slaThresholds={slaThresholds}
          operatorName={operatorName}
          agents={agents}
          onApplyRouting={onApplyLeadRouting}
          onFilterByAssignee={(assignee) => setAssigneeFilter(assignee)}
        />
      )}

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

      {actionError && (
        <div
          role="alert"
          className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-4 py-3 flex items-center justify-between gap-3 text-xs text-red-800 dark:text-red-200 app-toast-enter"
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-red-700 dark:text-red-300 hover:underline cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}
      {actionFeedback && (
        <div
          role="status"
          className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-900 dark:text-emerald-200 app-toast-enter"
        >
          <span className="inline-flex items-center gap-2">
            <AnimatedCheckIcon size={15} withCircle />
            {actionFeedback}
          </span>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      <section
        aria-label="Gestão de leads CRM"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden"
      >
        {/* CRM Toolbar */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 flex-1 min-w-[260px]">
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
                  className="w-full sm:w-72 pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                />
              </div>

              <label htmlFor="crm-category" className="sr-only">
                Filtrar por categoria
              </label>
              <select
                id="crm-category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              >
                <option value="todas">Todas as categorias</option>
                {activeNiche.categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>

              <label htmlFor="crm-assignee" className="sr-only">
                Filtrar por responsável
              </label>
              <select
                id="crm-assignee"
                value={assigneeFilter}
                onChange={(e) => setAssigneeFilter(e.target.value)}
                className="px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              >
                <option value="todos">Todos responsáveis</option>
                <option value="Sem responsável">Sem responsável</option>
                {availableAssignees.map((person) => (
                  <option key={person} value={person}>
                    @{person}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Alternar visualização CRM"
                className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg max-w-full overflow-x-auto no-scrollbar"
              >
                <button
                  type="button"
                  aria-pressed={displayMode === 'kanban'}
                  onClick={() => setDisplayMode('kanban')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    displayMode === 'kanban'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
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
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  Lista
                </button>
                {onCreateCustomField && onUpdateCustomField && onDeleteCustomField && (
                  <button
                    type="button"
                    aria-pressed={displayMode === 'campos'}
                    onClick={() => setDisplayMode('campos')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      displayMode === 'campos'
                        ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Campos de Coleta
                    {customFields.filter((f) => f.enabled).length > 0 && (
                      <span className="font-mono text-[10px] opacity-80">
                        ({customFields.filter((f) => f.enabled).length})
                      </span>
                    )}
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={leads.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer disabled:opacity-50"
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

            <div className="flex items-center gap-3">
              {onBulkAction && visibleLeads.length > 0 && (
                <button
                  type="button"
                  onClick={toggleSelectAllVisible}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  {allVisibleSelected ? (
                    <CheckSquare className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <Square className="w-3.5 h-3.5" />
                  )}
                  {allVisibleSelected ? 'Desmarcar visíveis' : 'Selecionar visíveis'}
                </button>
              )}
              {(quickStatusFilter !== 'todos' || assigneeFilter !== 'todos' || hasGeoDocOrHandoffFilter) && (
                <button
                  type="button"
                  data-testid="crm-clear-filters-btn"
                  onClick={() => {
                    setQuickStatusFilter('todos');
                    setAssigneeFilter('todos');
                    setCityFilter('todas');
                    setNeighborhoodFilter('todos');
                    setOnlyValidDoc(false);
                    setOnlyHandoff(false);
                  }}
                  className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline cursor-pointer whitespace-nowrap"
                >
                  Limpar filtros
                </button>
              )}
            </div>
          </div>

          {/* Geo, Document Validity & Handoff Alert Filter Row */}
          <div
            data-testid="crm-geo-doc-filters"
            className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80"
          >
            <div className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                aria-label="Filtrar por cidade"
                data-testid="crm-city-filter"
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600 max-w-[160px]"
              >
                <option value="todas">Todas cidades</option>
                {geoFilterOptions.cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filtrar por bairro"
                data-testid="crm-neighborhood-filter"
                value={neighborhoodFilter}
                onChange={(e) => setNeighborhoodFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600 max-w-[160px]"
              >
                <option value="todos">Todos bairros</option>
                {geoFilterOptions.neighborhoods.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              data-testid="crm-valid-doc-toggle"
              aria-pressed={onlyValidDoc}
              onClick={() => setOnlyValidDoc((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                onlyValidDoc
                  ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              CPF/CNPJ válido
            </button>

            <button
              type="button"
              data-testid="crm-handoff-toggle"
              aria-pressed={onlyHandoff}
              onClick={() => setOnlyHandoff((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                onlyHandoff
                  ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              Transbordo / IA pausada
            </button>
          </div>

          {onBulkAction && selectedIds.length > 0 && (
            <div
              data-testid="crm-bulk-action-bar"
              className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 flex flex-wrap items-center gap-2 text-xs"
            >
              <span className="font-semibold text-emerald-900 dark:text-emerald-200 mr-1">
                {selectedIds.length} selecionado{selectedIds.length === 1 ? '' : 's'}
              </span>

              <div className="inline-flex items-center gap-1">
                <select
                  aria-label="Etapa para ação em lote"
                  value={bulkStage}
                  onChange={(e) => setBulkStage(e.target.value as LeadStage)}
                  className="px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100"
                >
                  {(Object.entries(activeNiche.stageLabels) as Array<[LeadStage, string]>).map(
                    ([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ),
                  )}
                </select>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void runBulkAction({ action: 'set_stage', stage: bulkStage })}
                  className="px-2.5 py-1 font-medium rounded bg-slate-900 text-white hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  Mover
                </button>
              </div>

              <div className="inline-flex items-center gap-1">
                <input
                  type="text"
                  aria-label="Responsável para atribuição em lote"
                  value={bulkAssignee}
                  onChange={(e) => setBulkAssignee(e.target.value)}
                  placeholder="Responsável..."
                  className="w-28 px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() =>
                    void runBulkAction({ action: 'assign', assignee: bulkAssignee.trim() })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 font-medium rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
                >
                  <UserPlus className="w-3 h-3" />
                  Atribuir
                </button>
              </div>

              <div className="inline-flex items-center gap-1">
                <input
                  type="text"
                  aria-label="Tag para adicionar em lote"
                  value={bulkTag}
                  onChange={(e) => setBulkTag(e.target.value)}
                  placeholder="Tag..."
                  className="w-24 px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  disabled={bulkBusy || !bulkTag.trim()}
                  onClick={() => {
                    const tag = bulkTag.trim();
                    setBulkTag('');
                    void runBulkAction({ action: 'add_tags', tags: [tag] });
                  }}
                  className="px-2.5 py-1 font-medium rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
                >
                  + Tag
                </button>
              </div>

              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void runBulkAction({ action: 'pause_ai' })}
                className="px-2.5 py-1 font-medium rounded bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer disabled:opacity-50"
              >
                Pausar IA
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void runBulkAction({ action: 'resume_ai' })}
                className="px-2.5 py-1 font-medium rounded bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer disabled:opacity-50"
              >
                Ativar IA
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() =>
                  void runBulkAction({
                    action: 'schedule_followup',
                    followUpAt: computeFollowUpPresetIso('amanha_9h'),
                  })
                }
                className="px-2.5 py-1 font-medium rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
              >
                Retorno amanhã 9h
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void runBulkAction({ action: 'mark_lost' })}
                className="px-2.5 py-1 font-medium rounded bg-white dark:bg-slate-800 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer disabled:opacity-50"
              >
                Perdido
              </button>

              {confirmBulkDelete ? (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void runBulkAction({ action: 'delete' })}
                  className="px-2.5 py-1 font-semibold rounded bg-rose-700 text-white hover:bg-rose-800 cursor-pointer disabled:opacity-50"
                >
                  Confirmar exclusão ({selectedIds.length})
                </button>
              ) : (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => setConfirmBulkDelete(true)}
                  className="px-2.5 py-1 font-medium rounded bg-white dark:bg-slate-800 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer disabled:opacity-50"
                >
                  Excluir
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setSelectedIds([]);
                  setConfirmBulkDelete(false);
                }}
                aria-label="Limpar seleção em lote"
                className="ml-auto p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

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

        {/* CUSTOM FIELDS / KANBAN / LIST VIEW */}
        {displayMode === 'campos' &&
        onCreateCustomField &&
        onUpdateCustomField &&
        onDeleteCustomField ? (
          <div key="crm-mode-campos" className="app-panel-enter">
            <CrmCustomFieldsManager
              fields={customFields}
              agents={agents}
              leads={leads}
              stageLabels={activeNiche.stageLabels}
              globalRules={leadCollectionRules}
              tenantNicheId={tenantNicheId ?? activeNiche.id}
              tenantCompanyName={tenantCompanyName}
              onCreateField={onCreateCustomField}
              onUpdateField={onUpdateCustomField}
              onDeleteField={onDeleteCustomField}
              onSaveGlobalRules={onSaveLeadCollectionRules}
              onApplyPreset={onApplyCustomFieldPreset}
            />
          </div>
        ) : displayMode === 'kanban' ? (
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
            <div className="bg-slate-50/70 dark:bg-slate-950/60">
              {/* Mobile Stage Switcher Tabs (Shows lead counts & lets users jump or swipe between columns effortlessly) */}
              <div
                ref={mobileStageTabsRef}
                role="tablist"
                aria-label="Etapas do funil no celular"
                data-testid="crm-mobile-stage-tabs"
                className="md:hidden px-3 pt-3 pb-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar"
              >
                {kanbanColumns.map((col) => {
                  const active = col.stage === mobileKanbanStage;
                  return (
                    <button
                      key={col.stage}
                      data-stage-tab={col.stage}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => selectMobileStage(col.stage)}
                      className={`relative inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        active
                          ? 'text-white border-emerald-700'
                          : col.leads.length > 0
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-emerald-200 dark:border-emerald-800/70'
                            : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="crm-mobile-stage-active-pill"
                          aria-hidden="true"
                          transition={prefersReducedMotion ? KANBAN_REDUCED_TRANSITION : KANBAN_SNAPPY_SPRING}
                          className="absolute inset-0 rounded-[11px] bg-emerald-700 shadow-xs"
                        />
                      )}
                      <span className="relative z-10">{col.label}</span>
                      <span
                        className={`relative z-10 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-mono font-bold transition-colors ${
                          active
                            ? 'bg-white/20 text-white'
                            : col.leads.length > 0
                              ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {col.leads.length}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Active desktop drag helper bar */}
              <AnimatePresence initial={false}>
                {!isMobileKanban && draggingLead && (
                  <motion.div
                    key="crm-drag-hint-bar"
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, height: 0 }}
                    animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, height: 'auto' }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, height: 0 }}
                    transition={prefersReducedMotion ? KANBAN_REDUCED_TRANSITION : KANBAN_DROP_SPRING}
                    className="hidden md:block overflow-hidden"
                  >
                    <div
                      data-testid="crm-drag-active-banner"
                      className="mx-5 mt-4 px-3.5 py-2 rounded-lg bg-emerald-50/90 dark:bg-emerald-950/45 border border-emerald-200/90 dark:border-emerald-800/80 flex items-center justify-between gap-3 text-xs text-emerald-900 dark:text-emerald-200"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <GripVertical className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span className="truncate">
                          Arrastando <strong className="font-semibold">{draggingLead.name}</strong>
                          {dragOverStage && dragOverStage !== dragSourceStage
                            ? ` → soltar em ${activeNiche.stageLabels[dragOverStage] ?? dragOverStage}`
                            : ' · escolha uma etapa de destino'}
                        </span>
                      </span>
                      <span className="text-[11px] font-mono text-emerald-700/90 dark:text-emerald-300/90 shrink-0">
                        {dragOverStage && dragOverStage !== dragSourceStage ? 'Pronto para soltar' : 'Esc cancela'}
                      </span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div
                onTouchStart={handleKanbanTouchStart}
                onTouchEnd={handleKanbanTouchEnd}
                className="p-3 sm:p-5 md:overflow-x-auto"
              >
                <LayoutGroup id="crm-kanban-board">
                  <div
                    data-testid="crm-kanban-board"
                    className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 min-w-0"
                  >
                    {(() => {
                      const renderKanbanColumn = (
                        col: (typeof kanbanColumns)[number],
                        colIndex: number,
                      ) => {
                        const isDraggingAny = Boolean(draggingLeadId);
                        const isOriginColumn = isDraggingAny && dragSourceStage === col.stage;
                        const isValidDropColumn = isDraggingAny && !isOriginColumn;
                        const isDropTarget = dragOverStage === col.stage && isValidDropColumn;
                        const otherPopulatedCol = isMobileKanban
                          ? kanbanColumns.find((c) => c.stage !== col.stage && c.leads.length > 0)
                          : undefined;
                        return (
                          <motion.div
                            key={col.stage}
                            layout={!isMobileKanban && !prefersReducedMotion ? 'position' : false}
                            initial={
                              isMobileKanban
                                ? prefersReducedMotion
                                  ? { opacity: 0 }
                                  : { opacity: 0, x: mobileSlideDir * 22 }
                                : prefersReducedMotion
                                  ? { opacity: 0 }
                                  : { opacity: 0, y: 12 }
                            }
                            animate={
                              isMobileKanban
                                ? { opacity: 1, x: 0 }
                                : prefersReducedMotion
                                  ? { opacity: 1 }
                                  : {
                                      opacity: isOriginColumn ? 0.88 : 1,
                                      y: isDropTarget ? -2 : 0,
                                      scale: isDropTarget ? 1.01 : 1,
                                    }
                            }
                            exit={
                              isMobileKanban
                                ? prefersReducedMotion
                                  ? { opacity: 0 }
                                  : { opacity: 0, x: mobileSlideDir * -18 }
                                : undefined
                            }
                            transition={
                              prefersReducedMotion
                                ? KANBAN_REDUCED_TRANSITION
                                : isDropTarget
                                  ? KANBAN_DROP_SPRING
                                  : {
                                      ...KANBAN_CARD_SPRING,
                                      delay: isMobileKanban ? 0 : Math.min(colIndex * 0.03, 0.14),
                                    }
                            }
                            data-kanban-stage={col.stage}
                            data-drop-target={isDropTarget ? 'true' : undefined}
                            onDragEnter={
                              isMobileKanban ? undefined : (e) => handleColumnDragEnter(e, col.stage)
                            }
                            onDragOver={
                              isMobileKanban ? undefined : (e) => handleColumnDragOver(e, col.stage)
                            }
                            onDragLeave={
                              isMobileKanban ? undefined : (e) => handleColumnDragLeave(e, col.stage)
                            }
                            onDrop={
                              isMobileKanban
                                ? undefined
                                : (e) => {
                                    e.preventDefault();
                                    const droppedId = e.dataTransfer?.getData('text/plain') || null;
                                    handleDropOnStage(col.stage, droppedId);
                                  }
                            }
                            className={`rounded-xl border transition-[border-color,background-color,box-shadow] duration-200 ease-out flex flex-col min-h-[220px] md:min-h-[280px] min-w-0 will-change-transform ${
                              isDropTarget
                                ? 'border-emerald-500 dark:border-emerald-400 bg-emerald-50/55 dark:bg-emerald-950/35 ring-2 ring-emerald-500/35 shadow-lg shadow-emerald-500/10'
                                : isValidDropColumn
                                  ? 'border-dashed border-emerald-300/90 dark:border-emerald-800/80 bg-emerald-50/15 dark:bg-emerald-950/10'
                                  : isOriginColumn
                                    ? 'border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60'
                                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                            }`}
                          >
                            {/* Column header */}
                            <div
                              className={`px-3.5 py-3 border-b flex items-center justify-between gap-2 transition-colors duration-200 rounded-t-xl ${
                                isDropTarget
                                  ? 'border-emerald-200/90 dark:border-emerald-800/80 bg-emerald-100/45 dark:bg-emerald-900/25'
                                  : 'border-slate-200 dark:border-slate-800'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <h3 className="text-sm md:text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                    {col.label}
                                  </h3>
                                  <AnimatePresence initial={false}>
                                    {isDropTarget && (
                                      <motion.span
                                        key="drop-chip"
                                        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
                                        animate={{ opacity: 1, scale: 1 }}
                                        exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
                                        transition={prefersReducedMotion ? KANBAN_REDUCED_TRANSITION : KANBAN_SNAPPY_SPRING}
                                        className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 shrink-0"
                                      >
                                        <ArrowDownToLine className="w-3 h-3" />
                                        Soltar
                                      </motion.span>
                                    )}
                                  </AnimatePresence>
                                </div>
                                <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                                  {formatBRL(col.totalVolumeBRL)}
                                </p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {isMobileKanban && (
                                  <span className="text-[10px] text-slate-400 dark:text-slate-500">
                                    Deslize ↔
                                  </span>
                                )}
                                <motion.span
                                  key={`${col.stage}-count-${col.leads.length}`}
                                  initial={prefersReducedMotion ? false : { scale: 0.78, opacity: 0.65 }}
                                  animate={{
                                    scale: isDropTarget && !prefersReducedMotion ? 1.14 : 1,
                                    opacity: 1,
                                  }}
                                  transition={prefersReducedMotion ? KANBAN_REDUCED_TRANSITION : KANBAN_SNAPPY_SPRING}
                                  className={`inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full text-xs font-mono tabular-nums font-semibold transition-colors duration-200 ${
                                    isDropTarget
                                      ? 'bg-emerald-600 text-white shadow-xs'
                                      : 'text-slate-600 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-800/80'
                                  }`}
                                >
                                  {col.leads.length}
                                </motion.span>
                              </div>
                            </div>

                            {/* Cards */}
                            <div className="p-2.5 sm:p-2.5 space-y-2.5 flex-1 flex flex-col">
                              <AnimatePresence initial={false}>
                                {isDropTarget && col.leads.length > 0 && (
                                  <motion.div
                                    key={`drop-slot-${col.stage}`}
                                    layout={!prefersReducedMotion}
                                    initial={
                                      prefersReducedMotion
                                        ? { opacity: 0 }
                                        : { opacity: 0, scale: 0.94, height: 0 }
                                    }
                                    animate={
                                      prefersReducedMotion
                                        ? { opacity: 1 }
                                        : { opacity: 1, scale: 1, height: 'auto' }
                                    }
                                    exit={
                                      prefersReducedMotion
                                        ? { opacity: 0 }
                                        : { opacity: 0, scale: 0.94, height: 0 }
                                    }
                                    transition={prefersReducedMotion ? KANBAN_REDUCED_TRANSITION : KANBAN_DROP_SPRING}
                                    className="overflow-hidden"
                                  >
                                    <div className="rounded-lg border-2 border-dashed border-emerald-500/80 dark:border-emerald-400/80 bg-emerald-100/50 dark:bg-emerald-900/30 px-3 py-2.5 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">
                                      <ArrowDownToLine className="w-3.5 h-3.5 shrink-0" />
                                      <span className="truncate">
                                        Soltar em {col.label}
                                      </span>
                                    </div>
                                  </motion.div>
                                )}
                              </AnimatePresence>

                              {col.leads.length === 0 ? (
                                <motion.div
                                  layout={!prefersReducedMotion}
                                  transition={prefersReducedMotion ? KANBAN_REDUCED_TRANSITION : KANBAN_DROP_SPRING}
                                  className={`min-h-[140px] md:h-28 rounded-lg flex flex-col items-center justify-center gap-2 px-4 py-5 text-center transition-colors duration-200 border ${
                                    isDropTarget
                                      ? 'border-2 border-dashed border-emerald-500 dark:border-emerald-400 bg-emerald-100/55 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-200'
                                      : isValidDropColumn
                                        ? 'border-dashed border-emerald-300 dark:border-emerald-700 bg-emerald-50/35 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300'
                                        : 'border-dashed border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  {isDropTarget && (
                                    <ArrowDownToLine className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                                  )}
                                  <span className="text-xs md:text-[11px] font-medium">
                                    {isDropTarget
                                      ? `Soltar em ${col.label}`
                                      : isMobileKanban
                                        ? `Nenhum lead em ${col.label}.`
                                        : `Arraste um lead para ${col.label}`}
                                  </span>
                                  {otherPopulatedCol && (
                                    <button
                                      type="button"
                                      onClick={() => selectMobileStage(otherPopulatedCol.stage)}
                                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg cursor-pointer"
                                    >
                                      Ver {otherPopulatedCol.label} ({otherPopulatedCol.leads.length})
                                      <ChevronRight className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </motion.div>
                              ) : (
                                col.leads.map((lead, cardIndex) => {
                                  const prevStage = getAdjacentStage(lead.stage, 'prev');
                                  const nextStage = getAdjacentStage(lead.stage, 'next');
                                  const lastMsg = lead.messages[lead.messages.length - 1];
                                  const isRecentlyMoved = recentlyMovedLeadId === lead.id;
                                  const isDragging = draggingLeadId === lead.id;
                                  const sla = computeLeadSlaStatus(lead, slaThresholds);
                                  const isChecked = selectedIdSet.has(lead.id);
                                  return (
                                    <motion.div
                                      key={lead.id}
                                      layoutId={
                                        !isMobileKanban && !prefersReducedMotion
                                          ? `kanban-card-${lead.id}`
                                          : undefined
                                      }
                                      layout={!prefersReducedMotion ? 'position' : false}
                                      initial={
                                        prefersReducedMotion
                                          ? { opacity: 0 }
                                          : { opacity: 0, y: 10, scale: 0.96 }
                                      }
                                      animate={
                                        prefersReducedMotion
                                          ? { opacity: isDragging ? 0.55 : 1 }
                                          : isDragging
                                            ? { opacity: 0.48, scale: 0.955, rotate: -1.6, y: 2 }
                                            : isRecentlyMoved
                                              ? { opacity: 1, scale: 1.016, rotate: 0, y: -1 }
                                              : { opacity: 1, scale: 1, rotate: 0, y: 0 }
                                      }
                                      whileHover={
                                        !isMobileKanban && !isDraggingAny && !prefersReducedMotion
                                          ? { y: -3, scale: 1.008 }
                                          : undefined
                                      }
                                      whileTap={
                                        !isMobileKanban && !prefersReducedMotion
                                          ? { scale: 0.99 }
                                          : undefined
                                      }
                                      transition={
                                        prefersReducedMotion
                                          ? KANBAN_REDUCED_TRANSITION
                                          : {
                                              layout: { ...KANBAN_CARD_SPRING, delay: 0 },
                                              ...(isDragging
                                                ? KANBAN_SNAPPY_SPRING
                                                : {
                                                    ...KANBAN_CARD_SPRING,
                                                    delay:
                                                      isRecentlyMoved || isDraggingAny
                                                        ? 0
                                                        : Math.min((colIndex + cardIndex) * 0.016, 0.12),
                                                  }),
                                            }
                                      }
                                      className={isDragging ? 'relative z-20' : 'relative'}
                                    >
                                      <article
                                        draggable={!isMobileKanban}
                                        data-dragging={isDragging ? 'true' : undefined}
                                        data-recently-moved={isRecentlyMoved ? 'true' : undefined}
                                        onDragStart={
                                          isMobileKanban
                                            ? undefined
                                            : (e) => {
                                                if (e.dataTransfer) {
                                                  e.dataTransfer.effectAllowed = 'move';
                                                  e.dataTransfer.setData('text/plain', lead.id);
                                                }
                                                setDraggingLeadId(lead.id);
                                                setDragOverStage(null);
                                              }
                                        }
                                        onDragEnd={isMobileKanban ? undefined : resetDragState}
                                        className={`group/card border rounded-lg p-3 md:p-2.5 space-y-2.5 md:space-y-2 transition-[border-color,background-color,box-shadow] duration-200 ease-out md:cursor-grab md:active:cursor-grabbing overflow-hidden ${
                                          isDragging
                                            ? 'border-dashed border-emerald-400/90 dark:border-emerald-500/80 bg-emerald-50/45 dark:bg-emerald-950/25 shadow-inner'
                                            : isChecked
                                              ? 'bg-white dark:bg-slate-950/70 border-emerald-500 ring-1 ring-emerald-500/30 hover:shadow-md'
                                              : isRecentlyMoved
                                                ? 'bg-emerald-50/35 dark:bg-emerald-950/25 border-emerald-500 dark:border-emerald-400 ring-2 ring-emerald-500/35 shadow-md shadow-emerald-500/15'
                                                : 'bg-white dark:bg-slate-950/70 border-slate-200 dark:border-slate-800 hover:border-emerald-300/80 dark:hover:border-emerald-700/80 hover:shadow-md'
                                        }`}
                                      >
                                        <div className="flex items-start justify-between gap-1.5">
                                          <div className="flex items-start gap-1 min-w-0">
                                            {!isMobileKanban && (
                                              <span
                                                aria-hidden="true"
                                                className="mt-0.5 -ml-1 text-slate-300 dark:text-slate-600 group-hover/card:text-emerald-600 dark:group-hover/card:text-emerald-400 transition-colors shrink-0"
                                              >
                                                <GripVertical className="w-3 h-3" />
                                              </span>
                                            )}
                                            {onBulkAction && (
                                              <input
                                                type="checkbox"
                                                checked={isChecked}
                                                onChange={() => toggleSelectLead(lead.id)}
                                                aria-label={`Selecionar ${lead.name}`}
                                                className="mt-0.5 w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700 cursor-pointer shrink-0"
                                              />
                                            )}
                                    <button
                                      type="button"
                                      onClick={() => setSelectedLeadId(lead.id)}
                                      className="text-left min-w-0 cursor-pointer group"
                                    >
                                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 truncate">
                                        {lead.name}
                                      </p>
                                      <p className="text-[11px] md:text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5 whitespace-nowrap truncate">
                                        {lead.phone}
                                      </p>
                                    </button>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <AnimatePresence initial={false}>
                                      {isRecentlyMoved && (
                                        <motion.span
                                          key="moved-badge"
                                          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.72 }}
                                          animate={{ opacity: 1, scale: 1 }}
                                          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.72 }}
                                          transition={prefersReducedMotion ? KANBAN_REDUCED_TRANSITION : KANBAN_SNAPPY_SPRING}
                                          className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                                        >
                                          <Check className="w-3 h-3" />
                                          Movido
                                        </motion.span>
                                      )}
                                    </AnimatePresence>
                                    <span
                                      className={`text-[11px] font-medium shrink-0 ${
                                        isLeadLost(lead)
                                          ? 'text-rose-700 dark:text-rose-400'
                                          : lead.aiPaused
                                            ? 'text-amber-700 dark:text-amber-400'
                                            : 'text-emerald-700 dark:text-emerald-400'
                                      }`}
                                    >
                                      {isLeadLost(lead) ? 'Perdido' : lead.aiPaused ? 'Humano' : 'IA'}
                                    </span>
                                  </div>
                                </div>
                                {(() => {
                                  const comp = getLeadFieldCompletion(customFields, lead);
                                  if (comp.total === 0) return null;
                                  const pct = Math.round((comp.filled / comp.total) * 100);
                                  const isAllDone = comp.filled === comp.total;
                                  const justUpdated = fieldCompletedLeadIds[lead.id];
                                  return (
                                    <div
                                      key={justUpdated ? `cf-${lead.id}-${justUpdated}` : `cf-${lead.id}`}
                                      className={`space-y-1 rounded-md transition-colors ${
                                        justUpdated
                                          ? 'cf-field-saved-pulse bg-emerald-50/70 dark:bg-emerald-950/35 px-1.5 py-1 -mx-1.5'
                                          : ''
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <span
                                          className={`relative inline-flex items-center gap-1 text-[10px] font-mono tabular-nums ${
                                            isAllDone
                                              ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                              : comp.missingRequired > 0
                                                ? 'text-amber-700 dark:text-amber-400'
                                                : 'text-emerald-700 dark:text-emerald-400'
                                          }`}
                                        >
                                          {isAllDone && (
                                            <>
                                              <CompletionBurst
                                                active={Boolean(justUpdated)}
                                                triggerKey={justUpdated}
                                              />
                                              <AnimatedCheckIcon
                                                key={justUpdated ?? 'done'}
                                                size={12}
                                                strokeWidth={2.8}
                                              />
                                            </>
                                          )}
                                          Coleta IA: {comp.filled}/{comp.total}
                                        </span>
                                        <span className="text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                                          {pct}%
                                        </span>
                                      </div>
                                      <FieldCompletionBar
                                        percent={pct}
                                        complete={isAllDone}
                                        heightClass="h-1"
                                        shineKey={justUpdated ?? comp.filled}
                                      />
                                    </div>
                                  );
                                })()}
                                {(() => {
                                  const geoDoc = extractLeadGeoAndDoc(lead);
                                  const urgentPix = urgentPixByLeadId.get(lead.id) ?? null;
                                  const inHandoff = isLeadInHandoff(lead, slaThresholds);
                                  const locationText = [geoDoc.neighborhood, geoDoc.city]
                                    .filter(Boolean)
                                    .join(' · ');
                                  const hasBadges =
                                    inHandoff ||
                                    geoDoc.hasValidDoc ||
                                    Boolean(locationText) ||
                                    Boolean(urgentPix) ||
                                    sla.level === 'warning' ||
                                    sla.level === 'critical' ||
                                    Boolean(lead.assignee);
                                  if (!hasBadges) return null;
                                  return (
                                    <div className="flex flex-wrap items-center gap-1 text-[10px]">
                                      {inHandoff && (
                                        <span
                                          data-testid="crm-card-handoff-badge"
                                          className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-semibold ${
                                            sla.level === 'critical'
                                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                                          }`}
                                        >
                                          <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                                          Transbordo
                                        </span>
                                      )}
                                      {urgentPix && (
                                        <span
                                          data-testid="crm-card-pix-badge"
                                          className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-semibold ${
                                            urgentPix.reminder.status === 'vencido'
                                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                                              : urgentPix.reminder.isUrgent
                                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                                                : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                          }`}
                                        >
                                          <Receipt className="w-2.5 h-2.5 shrink-0" />
                                          PIX · {urgentPix.reminder.badgeLabel}
                                        </span>
                                      )}
                                      {geoDoc.hasValidDoc && geoDoc.docKind && (
                                        <span
                                          data-testid="crm-card-doc-badge"
                                          title={geoDoc.docFormatted ?? undefined}
                                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 font-semibold"
                                        >
                                          <ShieldCheck className="w-2.5 h-2.5 shrink-0" />
                                          {geoDoc.docKind.toUpperCase()} válido
                                        </span>
                                      )}
                                      {locationText && (
                                        <span
                                          data-testid="crm-card-location-badge"
                                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 max-w-full truncate"
                                        >
                                          <MapPin className="w-2.5 h-2.5 shrink-0" />
                                          <span className="truncate">{locationText}</span>
                                        </span>
                                      )}
                                      {(sla.level === 'warning' || sla.level === 'critical') && (
                                        <span
                                          className={`inline-flex items-center gap-0.5 font-mono font-semibold ${
                                            sla.level === 'critical'
                                              ? 'text-rose-700 dark:text-rose-400'
                                              : 'text-amber-700 dark:text-amber-400'
                                          }`}
                                        >
                                          <Clock className="w-2.5 h-2.5" />
                                          SLA {sla.waitingLabel}
                                        </span>
                                      )}
                                      {lead.assignee && (
                                        <span className="text-slate-500 dark:text-slate-400 truncate">
                                          @{lead.assignee}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })()}

                                <div className="flex items-baseline justify-between gap-2">
                                  <span className="text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                                    {formatBRL(lead.creditAmount)}
                                  </span>
                                  <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                    {categoryLabelMap[lead.category] ?? lead.category} · {lead.termMonths}x
                                  </span>
                                </div>

                                {(lead.notes || lastMsg) && (
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                                    {lead.notes || lastMsg?.text}
                                  </p>
                                )}

                                <div className="pt-2.5 md:pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2 md:space-y-0 md:flex md:items-center md:justify-between md:gap-1">
                                  {/* Direct Stage Picker on mobile (1-tap jump to any column without drag-and-drop) */}
                                  {isMobileKanban && (
                                    <div className="flex items-center gap-1.5">
                                      <label htmlFor={`kanban-move-${lead.id}`} className="sr-only">
                                        Mover {lead.name} para etapa
                                      </label>
                                      <select
                                        id={`kanban-move-${lead.id}`}
                                        data-testid={`mobile-move-stage-${lead.id}`}
                                        disabled={busyId === lead.id}
                                        value={lead.stage}
                                        onChange={(e) => void handleStage(lead.id, e.target.value as LeadStage)}
                                        className="flex-1 min-h-[40px] px-2.5 py-2 text-xs font-medium bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:opacity-50"
                                      >
                                        {(Object.entries(activeNiche.stageLabels) as Array<[LeadStage, string]>).map(
                                          ([st, label]) => (
                                            <option key={st} value={st}>
                                              Etapa: {label}
                                            </option>
                                          ),
                                        )}
                                      </select>
                                    </div>
                                  )}

                                  <div className="flex flex-wrap items-center justify-between gap-1.5 w-full">
                                    <div className="flex items-center gap-1.5 md:gap-1 min-w-0">
                                      <button
                                        type="button"
                                        onClick={() => setSelectedLeadId(lead.id)}
                                        aria-label={`Abrir ficha CRM de ${lead.name}`}
                                        className="inline-flex items-center justify-center gap-1.5 md:gap-1 min-h-[40px] md:min-h-0 px-3 md:px-1.5 py-2 md:py-1 text-xs md:text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg md:rounded hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                                      >
                                        <SlidersHorizontal className="w-3.5 h-3.5 md:w-3 md:h-3 shrink-0" />
                                        Ficha
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onSelectConversation(lead.id)}
                                        aria-label={`Abrir chat de ${lead.name}`}
                                        className="inline-flex items-center justify-center gap-1.5 md:gap-1 min-h-[40px] md:min-h-0 px-3 md:px-1.5 py-2 md:py-1 text-xs md:text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg md:rounded hover:bg-emerald-50 dark:hover:bg-emerald-950/50 whitespace-nowrap cursor-pointer"
                                      >
                                        <MessageSquare className="w-3.5 h-3.5 md:w-3 md:h-3 shrink-0" />
                                        Chat
                                      </button>
                                    </div>

                                    <div className="flex items-center gap-1 md:gap-0.5 shrink-0">
                                      <button
                                        type="button"
                                        disabled={!prevStage || busyId === lead.id}
                                        onClick={() => prevStage && void handleStage(lead.id, prevStage)}
                                        aria-label={`Mover ${lead.name} para etapa anterior`}
                                        className="w-10 h-10 md:w-auto md:h-auto md:p-1 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 rounded-lg md:rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer disabled:cursor-not-allowed"
                                      >
                                        <ChevronLeft className="w-4 h-4 md:w-3 md:h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={!nextStage || busyId === lead.id}
                                        onClick={() => nextStage && void handleStage(lead.id, nextStage)}
                                        aria-label={`Avançar ${lead.name} para próxima etapa`}
                                        className="w-10 h-10 md:w-auto md:h-auto md:p-1 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400 disabled:opacity-30 rounded-lg md:rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer disabled:cursor-not-allowed"
                                      >
                                        <ChevronRight className="w-4 h-4 md:w-3 md:h-3" />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                                      </article>
                                    </motion.div>
                                  );
                                })
                              )}
                            </div>
                          </motion.div>
                        );
                      };

                      if (isMobileKanban) {
                        const activeColIndex = kanbanColumns.findIndex(
                          (c) => c.stage === mobileKanbanStage,
                        );
                        const activeCol =
                          activeColIndex >= 0 ? kanbanColumns[activeColIndex] : kanbanColumns[0];
                        return (
                          <AnimatePresence mode="wait" initial={false}>
                            {activeCol ? renderKanbanColumn(activeCol, Math.max(0, activeColIndex)) : null}
                          </AnimatePresence>
                        );
                      }

                      return kanbanColumns.map((col, colIndex) => renderKanbanColumn(col, colIndex));
                    })()}
                  </div>
                </LayoutGroup>
              </div>
            </div>
          )
        ) : filteredLeads.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Nenhum contato encontrado para os filtros aplicados.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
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
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                  {onBulkAction && (
                    <th className="py-3 pl-4 w-8">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAllVisible}
                        aria-label="Selecionar todos os leads visíveis"
                        className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700 cursor-pointer"
                      />
                    </th>
                  )}
                  <th className="py-3 px-4">Cliente</th>
                  <th className="py-3 px-4">Categoria</th>
                  <th className="py-3 px-4 text-right">{activeNiche.valueLabel}</th>
                  <th className="py-3 px-4">Etapa</th>
                  <th className="py-3 px-4">Atendimento / SLA</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {filteredLeads.map((lead, rowIndex) => {
                  const sla = computeLeadSlaStatus(lead, slaThresholds);
                  const isChecked = selectedIdSet.has(lead.id);
                  return (
                  <tr
                    key={lead.id}
                    className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors crm-card-enter crm-enter-delay-${Math.min(rowIndex, 8)} ${
                      isChecked ? 'bg-emerald-50/40 dark:bg-emerald-950/25' : ''
                    }`}
                  >
                    {onBulkAction && (
                      <td className="py-3.5 pl-4 w-8">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectLead(lead.id)}
                          aria-label={`Selecionar ${lead.name}`}
                          className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700 cursor-pointer"
                        />
                      </td>
                    )}
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => setSelectedLeadId(lead.id)}
                        className="text-left group cursor-pointer"
                      >
                        <div className="font-medium text-slate-900 dark:text-slate-100 group-hover:text-emerald-700 dark:group-hover:text-emerald-400">
                          {lead.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {lead.phone} · {lead.lastInteraction}
                          {lead.assignee ? ` · @${lead.assignee}` : ''}
                        </div>
                        {(() => {
                          const comp = getLeadFieldCompletion(customFields, lead);
                          if (comp.total === 0) return null;
                          const pct = Math.round((comp.filled / comp.total) * 100);
                          const isAllDone = comp.filled === comp.total;
                          const justUpdated = fieldCompletedLeadIds[lead.id];
                          return (
                            <div
                              key={justUpdated ? `row-cf-${justUpdated}` : undefined}
                              className={`mt-1 inline-flex items-center gap-2 rounded px-1 -mx-1 ${
                                justUpdated ? 'cf-field-saved-pulse bg-emerald-50/70 dark:bg-emerald-950/35' : ''
                              }`}
                            >
                              <FieldCompletionBar
                                percent={pct}
                                complete={isAllDone}
                                className="w-14"
                                heightClass="h-1"
                                shineKey={justUpdated ?? comp.filled}
                              />
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] font-mono tabular-nums ${
                                  isAllDone
                                    ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                    : comp.missingRequired > 0
                                      ? 'text-amber-700 dark:text-amber-400'
                                      : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {isAllDone && (
                                  <AnimatedCheckIcon key={justUpdated ?? 'done'} size={11} strokeWidth={2.8} />
                                )}
                                {comp.filled}/{comp.total} ({pct}%)
                              </span>
                            </div>
                          );
                        })()}
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300">
                      <span>{categoryLabelMap[lead.category] ?? lead.category}</span>
                      <span className="text-slate-400 dark:text-slate-500"> · </span>
                      <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                        {lead.termMonths}x
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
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
                        className="px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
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
                      <div className="space-y-0.5">
                        <span
                          className={`text-xs font-medium block ${
                            lead.aiPaused ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          {lead.aiPaused ? 'Pausada (Humano)' : 'Ativa (Automático)'}
                        </span>
                        {(sla.level === 'warning' || sla.level === 'critical') && (
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-mono font-semibold ${
                              sla.level === 'critical' ? 'text-rose-700' : 'text-amber-700'
                            }`}
                          >
                            <Clock className="w-3 h-3" />
                            SLA {sla.waitingLabel}
                          </span>
                        )}
                      </div>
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
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedLead && (
        <LeadDetailDrawer
          lead={selectedLead}
          allLeads={leads}
          activeNiche={activeNiche}
          leadInvoices={selectedLeadInvoices}
          slaThresholds={slaThresholds}
          customFields={customFields}
          agents={agents}
          onCreateCustomField={onCreateCustomField}
          onUpdateCustomField={onUpdateCustomField}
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
