import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  LayoutGrid,
  List,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type { AgentTeamMember } from '../../shared/agentPlatform';
import type { Lead, LeadStage } from '../../shared/consortium';
import {
  ALL_LEAD_STAGES,
  ASK_STRATEGY_OPTIONS,
  CUSTOM_LEAD_FIELD_TYPES,
  DEFAULT_AUTO_FILL_RULE,
  DEFAULT_LEAD_COLLECTION_GLOBAL_RULES,
  LEAD_COLLECTION_TONE_OPTIONS,
  TENANT_FIELD_PRESETS,
  buildMascotFieldPreviewMessage,
  computeCustomFieldStats,
  computePresetDiff,
  exportCustomLeadFieldsToCsv,
  getTenantLeadFieldPreset,
  slugifyFieldKey,
  type CustomLeadField,
  type CustomLeadFieldAutoFillRule,
  type CustomLeadFieldType,
  type LeadCollectionGlobalRules,
  type LeadCollectionTone,
  type LeadFieldAskStrategy,
  type TenantLeadFieldPreset,
} from '../../shared/customLeadFields';
import { downloadCsvFile } from '../../shared/integrationsHardening';
import type { CustomLeadFieldWritePayload } from '../api';
import { AgentMascot } from './BrandMascots';
import { AnimatedCheckIcon, CompletionBurst, FieldCompletionBar } from './MotionFeedback';

interface CrmCustomFieldsManagerProps {
  fields: CustomLeadField[];
  agents: AgentTeamMember[];
  leads: Lead[];
  stageLabels?: Record<LeadStage, string>;
  globalRules?: LeadCollectionGlobalRules;
  tenantNicheId?: string;
  tenantCompanyName?: string;
  onCreateField: (payload: CustomLeadFieldWritePayload) => Promise<void>;
  onUpdateField: (fieldId: string, patch: Partial<CustomLeadFieldWritePayload>) => Promise<void>;
  onDeleteField: (fieldId: string) => Promise<void>;
  onSaveGlobalRules?: (rules: LeadCollectionGlobalRules) => Promise<void>;
  onApplyPreset?: (payload: {
    presetId: string;
    mode: 'merge' | 'replace';
    applyTone?: boolean;
  }) => Promise<{ presetName: string; createdCount: number; totalCount: number }>;
}

const DEFAULT_STAGE_LABELS: Record<LeadStage, string> = {
  novo: 'Novo',
  qualificado: 'Qualificado',
  simulacao: 'Simulação',
  proposta: 'Proposta',
  fechado: 'Fechado',
};

type SubViewTab = 'campos' | 'regras' | 'presets';
type FieldsLayoutMode = 'cards' | 'tabela';

export function CrmCustomFieldsManager({
  fields,
  agents,
  leads,
  stageLabels = DEFAULT_STAGE_LABELS,
  globalRules,
  tenantNicheId,
  tenantCompanyName,
  onCreateField,
  onUpdateField,
  onDeleteField,
  onSaveGlobalRules,
  onApplyPreset,
}: CrmCustomFieldsManagerProps) {
  const [subTab, setSubTab] = useState<SubViewTab>('campos');
  const [layoutMode, setLayoutMode] = useState<FieldsLayoutMode>('cards');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todos' | 'ativos' | 'pausados'>('todos');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('todos');
  const [ruleFilter, setRuleFilter] = useState<'todos' | 'pergunta' | 'silencioso'>('todos');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<CustomLeadField | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: 'success' | 'error';
    text: string;
    nonce?: number;
    celebrate?: boolean;
  } | null>(null);
  const [flashedFieldId, setFlashedFieldId] = useState<string | null>(null);
  const [presetBurstNonce, setPresetBurstNonce] = useState<number>(0);

  const flashField = (fieldId: string) => {
    setFlashedFieldId(fieldId);
    window.setTimeout(() => {
      setFlashedFieldId((curr) => (curr === fieldId ? null : curr));
    }, 700);
  };

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingField, setEditingField] = useState<CustomLeadField | null>(null);
  const [formLabel, setFormLabel] = useState('');
  const [formType, setFormType] = useState<CustomLeadFieldType>('text');
  const [formOptions, setFormOptions] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formRequired, setFormRequired] = useState(true);
  const [formAssignedAgentId, setFormAssignedAgentId] = useState<string>('auto');
  const [formEnabled, setFormEnabled] = useState(true);
  const [formAutoAsk, setFormAutoAsk] = useState(true);
  const [formAskStrategy, setFormAskStrategy] = useState<LeadFieldAskStrategy>('natural');
  const [formTriggerStages, setFormTriggerStages] = useState<LeadStage[]>([]);
  const [formQuestionTemplate, setFormQuestionTemplate] = useState('');
  const [formKeywords, setFormKeywords] = useState('');
  const [formOverwriteExisting, setFormOverwriteExisting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Global mascot collection rules draft
  const effectiveRules = globalRules ?? DEFAULT_LEAD_COLLECTION_GLOBAL_RULES;
  const [rulesDraft, setRulesDraft] = useState<LeadCollectionGlobalRules>(effectiveRules);
  const [savingRules, setSavingRules] = useState(false);

  // Tenant presets state
  const recommendedPreset = useMemo(
    () => getTenantLeadFieldPreset(tenantNicheId),
    [tenantNicheId],
  );
  const [selectedPresetForModal, setSelectedPresetForModal] =
    useState<TenantLeadFieldPreset | null>(null);
  const [presetMode, setPresetMode] = useState<'merge' | 'replace'>('merge');
  const [presetApplyTone, setPresetApplyTone] = useState(true);
  const [applyingPreset, setApplyingPreset] = useState(false);

  useEffect(() => {
    setRulesDraft(globalRules ?? DEFAULT_LEAD_COLLECTION_GLOBAL_RULES);
  }, [globalRules]);

  const rulesDirty = useMemo(
    () => JSON.stringify(rulesDraft) !== JSON.stringify(effectiveRules),
    [rulesDraft, effectiveRules],
  );

  const agentById = useMemo(() => {
    const map = new Map<string, { member: AgentTeamMember; index: number }>();
    agents.forEach((a, idx) => map.set(a.id, { member: a, index: idx }));
    return map;
  }, [agents]);

  const agentNameById = useMemo(() => {
    const map = new Map<string, string>();
    agents.forEach((a) => map.set(a.id, a.name));
    return map;
  }, [agents]);

  const primaryMascot = useMemo(() => {
    const entry = agents.find((a) => a.enabled && a.isEntryAgent) ?? agents.find((a) => a.enabled) ?? agents[0];
    if (!entry) return null;
    const idx = Math.max(0, agents.findIndex((a) => a.id === entry.id));
    return { member: entry, index: idx };
  }, [agents]);

  const statsById = useMemo(() => computeCustomFieldStats(fields, leads), [fields, leads]);

  const filteredFields = useMemo(() => {
    const q = search.trim().toLowerCase();
    return fields
      .slice()
      .sort((a, b) => a.order - b.order)
      .filter((f) => {
        const autoAsk = f.autoFillRule?.autoAsk !== false;
        if (statusFilter === 'ativos' && !f.enabled) return false;
        if (statusFilter === 'pausados' && f.enabled) return false;
        if (ruleFilter === 'pergunta' && !autoAsk) return false;
        if (ruleFilter === 'silencioso' && autoAsk) return false;
        if (assigneeFilter !== 'todos' && f.assignedAgentId !== assigneeFilter) return false;
        if (!q) return true;
        return (
          f.label.toLowerCase().includes(q) ||
          f.key.toLowerCase().includes(q) ||
          (f.description ?? '').toLowerCase().includes(q) ||
          (f.autoFillRule?.keywords ?? []).some((kw) => kw.toLowerCase().includes(q))
        );
      });
  }, [fields, search, statusFilter, assigneeFilter, ruleFilter]);

  const summary = useMemo(() => {
    const active = fields.filter((f) => f.enabled);
    const required = active.filter((f) => f.required).length;
    const autoAskCount = active.filter((f) => f.autoFillRule?.autoAsk !== false).length;
    const silentCount = active.length - autoAskCount;
    const avgFill =
      active.length > 0
        ? Math.round(
            active.reduce((acc, f) => acc + (statsById.get(f.id)?.fillRatePercent ?? 0), 0) /
              active.length,
          )
        : 0;
    return { activeCount: active.length, required, autoAskCount, silentCount, avgFill };
  }, [fields, statsById]);

  const previewField = useMemo(() => {
    return (
      fields.find((f) => f.enabled && f.autoFillRule?.autoAsk !== false) ??
      fields.find((f) => f.enabled) ??
      recommendedPreset.fields[0]
    );
  }, [fields, recommendedPreset]);

  const modalPreviewText = useMemo(() => {
    return buildMascotFieldPreviewMessage(
      {
        label: formLabel || 'Cidade de interesse',
        type: formType,
        options:
          formType === 'select'
            ? formOptions
                .split(/[\n,;]+/)
                .map((s) => s.trim())
                .filter(Boolean)
            : undefined,
        autoFillRule: {
          autoAsk: formAutoAsk,
          askStrategy: formAskStrategy,
          triggerStages: formTriggerStages,
          questionTemplate: formQuestionTemplate.trim() || undefined,
          overwriteExisting: formOverwriteExisting,
        },
      },
      agentNameById.get(formAssignedAgentId) ?? primaryMascot?.member.name ?? 'Mascote IA',
      rulesDraft.tone,
    );
  }, [
    formLabel,
    formType,
    formOptions,
    formAutoAsk,
    formAskStrategy,
    formTriggerStages,
    formQuestionTemplate,
    formOverwriteExisting,
    formAssignedAgentId,
    agentNameById,
    primaryMascot,
    rulesDraft.tone,
  ]);

  const openCreateModal = () => {
    setEditingField(null);
    setFormLabel('');
    setFormType('text');
    setFormOptions('');
    setFormDescription('');
    setFormRequired(true);
    setFormAssignedAgentId('auto');
    setFormEnabled(true);
    setFormAutoAsk(true);
    setFormAskStrategy('natural');
    setFormTriggerStages([]);
    setFormQuestionTemplate('');
    setFormKeywords('');
    setFormOverwriteExisting(false);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (field: CustomLeadField) => {
    const rule = field.autoFillRule ?? DEFAULT_AUTO_FILL_RULE;
    setEditingField(field);
    setFormLabel(field.label);
    setFormType(field.type);
    setFormOptions(field.options?.join(', ') ?? '');
    setFormDescription(field.description ?? '');
    setFormRequired(field.required);
    setFormAssignedAgentId(field.assignedAgentId);
    setFormEnabled(field.enabled);
    setFormAutoAsk(rule.autoAsk);
    setFormAskStrategy(rule.askStrategy);
    setFormTriggerStages([...rule.triggerStages]);
    setFormQuestionTemplate(rule.questionTemplate ?? '');
    setFormKeywords(rule.keywords?.join(', ') ?? '');
    setFormOverwriteExisting(rule.overwriteExisting);
    setFormError(null);
    setModalOpen(true);
  };

  const toggleFormStage = (stage: LeadStage) => {
    setFormTriggerStages((prev) =>
      prev.includes(stage) ? prev.filter((s) => s !== stage) : [...prev, stage],
    );
  };

  const handleSaveModal = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const label = formLabel.trim();
    if (label.length < 2) {
      setFormError('Informe um nome de campo com pelo menos 2 caracteres.');
      return;
    }
    const parsedOptions =
      formType === 'select'
        ? formOptions
            .split(/[\n,;]+/)
            .map((o) => o.trim())
            .filter(Boolean)
        : undefined;
    if (formType === 'select' && (!parsedOptions || parsedOptions.length < 2)) {
      setFormError('Informe pelo menos 2 opções separadas por vírgula ou linha.');
      return;
    }
    const parsedKeywords = formKeywords
      .split(/[\n,;]+/)
      .map((k) => k.trim().toLowerCase())
      .filter((k) => k.length >= 2);

    const autoFillRule: CustomLeadFieldAutoFillRule = {
      autoAsk: formAutoAsk,
      askStrategy: formAskStrategy,
      triggerStages: formTriggerStages,
      ...(formQuestionTemplate.trim() ? { questionTemplate: formQuestionTemplate.trim() } : {}),
      ...(parsedKeywords.length > 0 ? { keywords: parsedKeywords } : {}),
      overwriteExisting: formOverwriteExisting,
    };

    setSubmitting(true);
    try {
      const payload: CustomLeadFieldWritePayload = {
        label,
        description: formDescription.trim() || undefined,
        type: formType,
        options: parsedOptions,
        required: formRequired,
        assignedAgentId: formAssignedAgentId || 'auto',
        enabled: formEnabled,
        autoFillRule,
      };
      if (editingField) {
        await onUpdateField(editingField.id, payload);
        flashField(editingField.id);
        setFeedback({
          kind: 'success',
          text: `Campo "${label}" e regras atualizados.`,
          nonce: Date.now(),
        });
      } else {
        await onCreateField(payload);
        setFeedback({
          kind: 'success',
          text: `Campo "${label}" criado com regras de preenchimento automático.`,
          nonce: Date.now(),
          celebrate: true,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar campo.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickPatch = async (
    field: CustomLeadField,
    patch: Partial<CustomLeadFieldWritePayload>,
    successMsg: string,
  ) => {
    setBusyId(field.id);
    setFeedback(null);
    try {
      await onUpdateField(field.id, patch);
      flashField(field.id);
      setFeedback({ kind: 'success', text: successMsg, nonce: Date.now() });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : `Não foi possível atualizar "${field.label}".`,
        nonce: Date.now(),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleMove = async (field: CustomLeadField, delta: number) => {
    const nextOrder = Math.max(1, Math.min(fields.length, field.order + delta));
    if (nextOrder === field.order) return;
    await handleQuickPatch(
      field,
      { order: nextOrder },
      `Ordem de coleta de "${field.label}" ajustada.`,
    );
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    const target = confirmDelete;
    setConfirmDelete(null);
    setBusyId(target.id);
    setFeedback(null);
    try {
      await onDeleteField(target.id);
      setFeedback({ kind: 'success', text: `Campo "${target.label}" removido.` });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : `Erro ao excluir "${target.label}".`,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveRules = async () => {
    if (!onSaveGlobalRules) return;
    setSavingRules(true);
    setFeedback(null);
    try {
      await onSaveGlobalRules(rulesDraft);
      setFeedback({
        kind: 'success',
        text: 'Regras globais de preenchimento automático do mascote salvas.',
        nonce: Date.now(),
        celebrate: true,
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Erro ao salvar regras do mascote.',
        nonce: Date.now(),
      });
    } finally {
      setSavingRules(false);
    }
  };

  const handleConfirmApplyPreset = async () => {
    if (!selectedPresetForModal || !onApplyPreset) return;
    setApplyingPreset(true);
    setFeedback(null);
    try {
      const res = await onApplyPreset({
        presetId: selectedPresetForModal.id,
        mode: presetMode,
        applyTone: presetApplyTone,
      });
      const nonce = Date.now();
      setSelectedPresetForModal(null);
      setPresetBurstNonce(nonce);
      setSubTab('campos');
      setFeedback({
        kind: 'success',
        text: `Pré-configuração "${res.presetName}" aplicada (${res.createdCount} campo(s) adicionado(s), total ${res.totalCount}).`,
        nonce,
        celebrate: true,
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Não foi possível aplicar a pré-configuração.',
        nonce: Date.now(),
      });
    } finally {
      setApplyingPreset(false);
    }
  };

  const handleExportCsv = () => {
    if (filteredFields.length === 0) {
      setFeedback({ kind: 'error', text: 'Não há campos para exportar.' });
      return;
    }
    const csv = exportCustomLeadFieldsToCsv(filteredFields, agentNameById, statsById);
    downloadCsvFile('campos-coleta-crm.csv', csv);
    setFeedback({
      kind: 'success',
      text: `${filteredFields.length} campo(s) exportado(s) em CSV seguro.`,
    });
  };

  const typeLabel = (type: CustomLeadFieldType) =>
    CUSTOM_LEAD_FIELD_TYPES.find((t) => t.id === type)?.label ?? type;

  const strategyLabel = (strategy: LeadFieldAskStrategy) =>
    ASK_STRATEGY_OPTIONS.find((s) => s.id === strategy)?.label ?? strategy;

  const renderFieldRuleSummary = (field: CustomLeadField) => {
    const rule = field.autoFillRule ?? DEFAULT_AUTO_FILL_RULE;
    const stagesText =
      rule.triggerStages.length > 0
        ? rule.triggerStages.map((s) => stageLabels[s] ?? s).join(', ')
        : 'Todas as etapas';
    return { rule, stagesText };
  };

  const recommendedDiff = useMemo(
    () => computePresetDiff(recommendedPreset, fields),
    [recommendedPreset, fields],
  );

  return (
    <div className="p-4 sm:p-5 space-y-5">
      {/* Header & Top Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Campos de Coleta Natural &amp; Regras do Mascote
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-3xl">
            Gerencie visualmente os dados coletados no CRM, configure quando e como o mascote
            preenche cada campo automaticamente e aplique modelos prontos para{' '}
            <strong>{tenantCompanyName || recommendedPreset.name}</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onApplyPreset && (
            <button
              type="button"
              onClick={() => {
                setPresetMode(fields.length === 0 ? 'replace' : 'merge');
                setPresetApplyTone(true);
                setSelectedPresetForModal(recommendedPreset);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-lg whitespace-nowrap cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5" />
              Modelo {recommendedPreset.shortLabel}
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={fields.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Novo Campo
          </button>
        </div>
      </div>

      {/* Sub-Navigation Tabs + Status KPIs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Seções de campos e regras de coleta"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700"
        >
          {(
            [
              { id: 'campos', label: `Campos (${fields.length})`, icon: LayoutGrid },
              { id: 'regras', label: 'Regras do Mascote', icon: SlidersHorizontal },
              { id: 'presets', label: 'Pré-configurações do Tenant', icon: Wand2 },
            ] as Array<{ id: SubViewTab; label: string; icon: typeof LayoutGrid }>
          ).map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <span
          className={`text-xs font-medium ${
            effectiveRules.enabled
              ? 'text-emerald-700 dark:text-emerald-400'
              : 'text-amber-700 dark:text-amber-400'
          }`}
        >
          {effectiveRules.enabled
            ? effectiveRules.silentExtractOnly
              ? 'Coleta automática: modo silencioso'
              : `Coleta ativa · até ${effectiveRules.maxQuestionsPerReply} pergunta(s) por resposta`
            : 'Coleta automática pausada globalmente'}
        </span>
      </div>

      {feedback && (
        <div
          key={feedback.nonce ?? feedback.text}
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          className={`relative flex items-center justify-between gap-2 text-xs rounded-lg px-3.5 py-2.5 border ${
            feedback.celebrate ? 'cf-complete-banner' : 'app-toast-enter'
          } ${
            feedback.kind === 'error'
              ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900'
              : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.kind === 'error' ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <span className="relative inline-flex items-center justify-center">
                <CompletionBurst
                  active={Boolean(feedback.celebrate)}
                  triggerKey={feedback.nonce ?? presetBurstNonce}
                />
                <AnimatedCheckIcon key={feedback.nonce ?? 'ok'} size={16} withCircle />
              </span>
            )}
            {feedback.text}
          </span>
          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() => setFeedback(null)}
            className="p-0.5 hover:opacity-70 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Compact KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg p-3.5">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Campos ativos</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {summary.activeCount}
            <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">
              ({summary.required} obrig.)
            </span>
          </p>
        </div>
        <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg p-3.5">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Mascote pergunta</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {summary.autoAskCount}
          </p>
        </div>
        <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg p-3.5">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Extração silenciosa</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {summary.silentCount}
          </p>
        </div>
        <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg p-3.5">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Preenchimento médio</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {summary.avgFill}%
          </p>
        </div>
      </div>

      {/* ============================================================ */}
      {/* SUBTAB 1: VISUAL FIELDS MANAGER (CARDS / TABLE)              */}
      {/* ============================================================ */}
      {subTab === 'campos' && (
        <div className="space-y-4 app-panel-enter">
          {/* Quick Banner if empty */}
          {fields.length === 0 && onApplyPreset && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/40 p-4">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  Sugestão pronta para o seu tenant: {recommendedPreset.name}
                </p>
                <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80">
                  Aplique {recommendedPreset.fields.length} campos já com perguntas naturais,
                  etapas gatilho e palavras-chave configuradas em 1 clique.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPresetMode('replace');
                  setPresetApplyTone(true);
                  setSelectedPresetForModal(recommendedPreset);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shrink-0 cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                Aplicar {recommendedDiff.toCreate.length} campo(s)
              </button>
            </div>
          )}

          {/* Filter & Layout Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <label htmlFor="cf-search" className="sr-only">
                  Buscar campo de coleta
                </label>
                <input
                  id="cf-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar campo, dica ou gatilho..."
                  className="w-56 pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
              </div>

              <select
                aria-label="Filtrar por atribuição"
                value={assigneeFilter}
                onChange={(e) => setAssigneeFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100"
              >
                <option value="todos">Todos os responsáveis</option>
                <option value="auto">Automático (qualquer mascote)</option>
                {agents.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    Mascote: {agent.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por regra de coleta"
                value={ruleFilter}
                onChange={(e) =>
                  setRuleFilter(e.target.value as 'todos' | 'pergunta' | 'silencioso')
                }
                className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100"
              >
                <option value="todos">Todas as regras</option>
                <option value="pergunta">Pergunta proativa</option>
                <option value="silencioso">Somente silencioso</option>
              </select>

              <select
                aria-label="Filtrar por status do campo"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'todos' | 'ativos' | 'pausados')}
                className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100"
              >
                <option value="todos">Todos os status</option>
                <option value="ativos">Ativos</option>
                <option value="pausados">Pausados</option>
              </select>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {filteredFields.length}/{fields.length}
              </span>
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5">
                <button
                  type="button"
                  aria-label="Visualizar em cartões"
                  onClick={() => setLayoutMode('cards')}
                  className={`p-1.5 rounded-md cursor-pointer ${
                    layoutMode === 'cards'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Visualizar em tabela"
                  onClick={() => setLayoutMode('tabela')}
                  className={`p-1.5 rounded-md cursor-pointer ${
                    layoutMode === 'tabela'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {filteredFields.length === 0 ? (
            <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-10 text-center space-y-3">
              <Sparkles className="w-6 h-6 text-emerald-600 dark:text-emerald-400 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                  {fields.length === 0
                    ? 'Nenhum campo de coleta configurado ainda'
                    : 'Nenhum campo encontrado com os filtros atuais'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  {fields.length === 0
                    ? 'Crie um campo manual ou abra a aba "Pré-configurações do Tenant" para começar em 1 clique.'
                    : 'Ajuste a busca ou limpe os filtros para visualizar todos os campos.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {fields.length === 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setSubTab('presets')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-lg cursor-pointer"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      Ver modelos prontos
                    </button>
                    <button
                      type="button"
                      onClick={openCreateModal}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Criar campo manual
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setStatusFilter('todos');
                      setAssigneeFilter('todos');
                      setRuleFilter('todos');
                    }}
                    className="px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer"
                  >
                    Limpar filtros
                  </button>
                )}
              </div>
            </div>
          ) : layoutMode === 'cards' ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredFields.map((field) => {
                const busy = busyId === field.id;
                const stat = statsById.get(field.id);
                const assignedEntry =
                  field.assignedAgentId !== 'auto'
                    ? agentById.get(field.assignedAgentId)
                    : undefined;
                const { rule, stagesText } = renderFieldRuleSummary(field);
                const previewMsg = buildMascotFieldPreviewMessage(
                  field,
                  assignedEntry?.member.name ?? primaryMascot?.member.name ?? 'Mascote IA',
                  effectiveRules.tone,
                );

                return (
                  <article
                    key={field.id}
                    onMouseMove={(e) => {
                      const el = e.currentTarget;
                      const rect = el.getBoundingClientRect();
                      if (!rect.width || !rect.height) return;
                      const px = (e.clientX - rect.left) / rect.width;
                      const py = (e.clientY - rect.top) / rect.height;
                      const maxTilt = 3.5;
                      const rx = (0.5 - py) * maxTilt * 2;
                      const ry = (px - 0.5) * maxTilt * 2;
                      el.style.setProperty('--tilt-rx', `${rx.toFixed(2)}deg`);
                      el.style.setProperty('--tilt-ry', `${ry.toFixed(2)}deg`);
                      el.style.setProperty('--tilt-gx', `${(px * 100).toFixed(1)}%`);
                      el.style.setProperty('--tilt-gy', `${(py * 100).toFixed(1)}%`);
                      el.dataset.tilting = 'true';
                    }}
                    onMouseLeave={(e) => {
                      const el = e.currentTarget;
                      el.style.setProperty('--tilt-rx', '0deg');
                      el.style.setProperty('--tilt-ry', '0deg');
                      el.style.setProperty('--tilt-gx', '50%');
                      el.style.setProperty('--tilt-gy', '50%');
                      delete el.dataset.tilting;
                    }}
                    className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 app-card-lift ${
                      flashedFieldId === field.id ? 'cf-card-flash' : ''
                    } ${
                      !field.enabled ? 'opacity-65' : 'hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    {/* Card Top Row */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] font-semibold text-slate-400">
                            #{field.order}
                          </span>
                          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {field.label}
                          </h4>
                          {field.required && (
                            <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                              Obrigatório
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                          {field.key} · {typeLabel(field.type)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={busy || field.order <= 1}
                          aria-label={`Subir ordem de ${field.label}`}
                          onClick={() => void handleMove(field, -1)}
                          className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy || field.order >= fields.length}
                          aria-label={`Descer ordem de ${field.label}`}
                          onClick={() => void handleMove(field, 1)}
                          className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={`Editar ${field.label}`}
                          onClick={() => openEditModal(field)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={`Excluir ${field.label}`}
                          onClick={() => setConfirmDelete(field)}
                          className="p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Mascot Assignee + Progress */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2 min-w-0">
                        {assignedEntry ? (
                          <AgentMascot
                            agent={assignedEntry.member}
                            fallbackIndex={assignedEntry.index}
                            size={26}
                            showFeet={false}
                            hideGroundShadow
                            interactive={false}
                          />
                        ) : (
                          <span className="w-6 h-6 rounded-full bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 inline-flex items-center justify-center shrink-0">
                            <Sparkles className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                          </span>
                        )}
                        <select
                          aria-label={`Mascote responsável por ${field.label}`}
                          disabled={busy}
                          value={field.assignedAgentId}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            const labelNext =
                              nextId === 'auto'
                                ? 'Automático'
                                : agentNameById.get(nextId) ?? nextId;
                            void handleQuickPatch(
                              field,
                              { assignedAgentId: nextId },
                              `Campo "${field.label}" atribuído para ${labelNext}.`,
                            );
                          }}
                          className="px-2 py-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-100"
                        >
                          <option value="auto">Automático (todos)</option>
                          {agents.map((agent) => (
                            <option key={agent.id} value={agent.id}>
                              {agent.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center gap-2">
                        <FieldCompletionBar
                          percent={stat?.fillRatePercent ?? 0}
                          className="w-20"
                          shineKey={flashedFieldId === field.id ? 'flash' : stat?.fillRatePercent}
                        />
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-400">
                          {(stat?.fillRatePercent ?? 0) >= 100 && leads.length > 0 && (
                            <AnimatedCheckIcon size={12} strokeWidth={2.8} />
                          )}
                          {stat?.fillRatePercent ?? 0}% ({stat?.filledCount ?? 0}/{leads.length})
                        </span>
                      </div>
                    </div>

                    {/* Auto-fill Rule Preview Box */}
                    <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-3 space-y-1.5 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
                        <span className="font-semibold inline-flex items-center gap-1.5">
                          <MessageSquare className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                          {rule.autoAsk ? strategyLabel(rule.askStrategy) : 'Somente extração silenciosa'}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          Etapas: {stagesText}
                        </span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 italic leading-relaxed">
                        &ldquo;{previewMsg}&rdquo;
                      </p>
                      {(rule.keywords?.length || rule.overwriteExisting) && (
                        <p className="text-slate-500 dark:text-slate-400">
                          {rule.keywords?.length ? `Gatilhos: ${rule.keywords.join(', ')}` : ''}
                          {rule.keywords?.length && rule.overwriteExisting ? ' · ' : ''}
                          {rule.overwriteExisting ? 'Atualiza se o cliente corrigir' : ''}
                        </p>
                      )}
                    </div>

                    {/* Quick Inline Rule Toggles */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleQuickPatch(
                              field,
                              {
                                autoFillRule: {
                                  ...rule,
                                  autoAsk: !rule.autoAsk,
                                },
                              },
                              !rule.autoAsk
                                ? `"${field.label}" agora será perguntado pelo mascote.`
                                : `"${field.label}" mudou para extração silenciosa.`,
                            )
                          }
                          className={`px-2 py-1 rounded border font-medium cursor-pointer disabled:opacity-50 ${
                            rule.autoAsk
                              ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {rule.autoAsk ? 'Pergunta ativa' : 'Silencioso'}
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleQuickPatch(
                              field,
                              { required: !field.required },
                              !field.required
                                ? `"${field.label}" marcado como obrigatório.`
                                : `"${field.label}" marcado como opcional.`,
                            )
                          }
                          className={`px-2 py-1 rounded border font-medium cursor-pointer disabled:opacity-50 ${
                            field.required
                              ? 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {field.required ? 'Obrigatório' : 'Opcional'}
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void handleQuickPatch(
                            field,
                            { enabled: !field.enabled },
                            field.enabled
                              ? `Campo "${field.label}" pausado.`
                              : `Campo "${field.label}" reativado.`,
                          )
                        }
                        className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium cursor-pointer disabled:opacity-50"
                      >
                        {field.enabled ? 'Pausar' : 'Reativar'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    <th className="py-3 pl-4 pr-2 w-20">Ordem</th>
                    <th className="py-3 px-3">Campo</th>
                    <th className="py-3 px-3">Regra do Mascote</th>
                    <th className="py-3 px-3 min-w-[200px]">Responsável</th>
                    <th className="py-3 px-3 whitespace-nowrap">Preenchimento</th>
                    <th className="py-3 pl-3 pr-4 text-right whitespace-nowrap">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {filteredFields.map((field) => {
                    const busy = busyId === field.id;
                    const stat = statsById.get(field.id);
                    const assignedEntry =
                      field.assignedAgentId !== 'auto'
                        ? agentById.get(field.assignedAgentId)
                        : undefined;
                    const { rule, stagesText } = renderFieldRuleSummary(field);
                    return (
                      <tr
                        key={field.id}
                        className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 ${
                          !field.enabled ? 'opacity-60' : ''
                        }`}
                      >
                        <td className="py-3 pl-4 pr-2 align-middle whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 w-5">
                              {field.order}
                            </span>
                            <div className="flex flex-col">
                              <button
                                type="button"
                                disabled={busy || field.order <= 1}
                                aria-label={`Subir ordem de ${field.label}`}
                                onClick={() => void handleMove(field, -1)}
                                className="p-0.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={busy || field.order >= fields.length}
                                aria-label={`Descer ordem de ${field.label}`}
                                onClick={() => void handleMove(field, 1)}
                                className="p-0.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 align-middle max-w-xs">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {field.label}{' '}
                            {field.required && (
                              <span className="text-[10px] text-amber-700 dark:text-amber-400">
                                (obrig.)
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                            {field.key} · {typeLabel(field.type)}
                          </p>
                        </td>
                        <td className="py-3 px-3 align-middle text-[11px] text-slate-600 dark:text-slate-300">
                          <p className="font-medium">
                            {rule.autoAsk ? strategyLabel(rule.askStrategy) : 'Silencioso'}
                          </p>
                          <p className="text-slate-400 dark:text-slate-500">{stagesText}</p>
                        </td>
                        <td className="py-3 px-3 align-middle">
                          <div className="flex items-center gap-2">
                            {assignedEntry ? (
                              <AgentMascot
                                agent={assignedEntry.member}
                                fallbackIndex={assignedEntry.index}
                                size={24}
                                showFeet={false}
                                hideGroundShadow
                                interactive={false}
                              />
                            ) : (
                              <Sparkles className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                            )}
                            <select
                              aria-label={`Mascote responsável por ${field.label}`}
                              disabled={busy}
                              value={field.assignedAgentId}
                              onChange={(e) => {
                                const nextId = e.target.value;
                                const labelNext =
                                  nextId === 'auto'
                                    ? 'Automático'
                                    : agentNameById.get(nextId) ?? nextId;
                                void handleQuickPatch(
                                  field,
                                  { assignedAgentId: nextId },
                                  `Campo "${field.label}" atribuído para ${labelNext}.`,
                                );
                              }}
                              className="flex-1 min-w-[130px] px-2 py-1 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-100"
                            >
                              <option value="auto">Automático (todos)</option>
                              {agents.map((agent) => (
                                <option key={agent.id} value={agent.id}>
                                  {agent.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </td>
                        <td className="py-3 px-3 align-middle whitespace-nowrap font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          <div className="inline-flex items-center gap-2">
                            <FieldCompletionBar
                              percent={stat?.fillRatePercent ?? 0}
                              className="w-12"
                              heightClass="h-1"
                            />
                            <span>
                              {stat?.filledCount ?? 0}/{leads.length} ({stat?.fillRatePercent ?? 0}%)
                            </span>
                          </div>
                        </td>
                        <td className="py-3 pl-3 pr-4 align-middle text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={`Editar ${field.label}`}
                              onClick={() => openEditModal(field)}
                              className="p-1.5 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={`Excluir ${field.label}`}
                              onClick={() => setConfirmDelete(field)}
                              className="p-1.5 text-red-600 dark:text-red-400 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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
        </div>
      )}

      {/* ============================================================ */}
      {/* SUBTAB 2: GLOBAL MASCOT AUTO-FILL RULES + LIVE PREVIEW       */}
      {/* ============================================================ */}
      {subTab === 'regras' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start app-panel-enter">
          <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Motor de Preenchimento Automático pelo Mascote
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Define como os mascotes conduzem a coleta de dados nas conversas de WhatsApp e no
                  CRM.
                </p>
              </div>
              {rulesDirty && (
                <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                  Alterações não salvas
                </span>
              )}
            </div>

            <div className="space-y-4 text-xs">
              <label className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3.5 cursor-pointer">
                <div className="space-y-0.5">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    Ativar preenchimento automático pelo mascote
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Permite que a IA identifique e salve dados diretamente nos campos vazios do
                    lead.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={rulesDraft.enabled}
                  onChange={(e) =>
                    setRulesDraft((prev) => ({ ...prev, enabled: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-emerald-700"
                />
              </label>

              <label className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-700 p-3.5 cursor-pointer">
                <div className="space-y-0.5">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    Modo silencioso (não fazer perguntas extras)
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    O mascote apenas extrai e preenche o que o cliente citar espontaneamente, sem
                    perguntar nada sobre campos vazios.
                  </p>
                </div>
                <input
                  type="checkbox"
                  disabled={!rulesDraft.enabled}
                  checked={rulesDraft.silentExtractOnly}
                  onChange={(e) =>
                    setRulesDraft((prev) => ({ ...prev, silentExtractOnly: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-emerald-700 disabled:opacity-40"
                />
              </label>

              <label className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-700 p-3.5 cursor-pointer">
                <div className="space-y-0.5">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    Respeitar etapas do funil configuradas em cada campo
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Quando ativo, o mascote só pergunta um campo quando o lead estiver nas etapas
                    marcadas como gatilho (a extração silenciosa segue funcionando sempre).
                  </p>
                </div>
                <input
                  type="checkbox"
                  disabled={!rulesDraft.enabled}
                  checked={rulesDraft.respectTriggerStages}
                  onChange={(e) =>
                    setRulesDraft((prev) => ({
                      ...prev,
                      respectTriggerStages: e.target.checked,
                    }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-emerald-700 disabled:opacity-40"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="space-y-2">
                  <label className="block font-semibold text-slate-800 dark:text-slate-200">
                    Máximo de perguntas por resposta
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {([1, 2] as const).map((count) => (
                      <button
                        key={count}
                        type="button"
                        disabled={!rulesDraft.enabled || rulesDraft.silentExtractOnly}
                        onClick={() =>
                          setRulesDraft((prev) => ({ ...prev, maxQuestionsPerReply: count }))
                        }
                        className={`px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer disabled:opacity-40 ${
                          rulesDraft.maxQuestionsPerReply === count
                            ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        Até {count} pergunta{count > 1 ? 's' : ''}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block font-semibold text-slate-800 dark:text-slate-200">
                    Tom de abordagem
                  </label>
                  <select
                    aria-label="Tom de abordagem do mascote"
                    disabled={!rulesDraft.enabled}
                    value={rulesDraft.tone}
                    onChange={(e) =>
                      setRulesDraft((prev) => ({
                        ...prev,
                        tone: e.target.value as LeadCollectionTone,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-40"
                  >
                    {LEAD_COLLECTION_TONE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label} — {opt.hint}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={!rulesDirty || savingRules}
                onClick={() => setRulesDraft(effectiveRules)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg disabled:opacity-40 cursor-pointer"
              >
                Reverter
              </button>
              <button
                type="button"
                disabled={!onSaveGlobalRules || savingRules}
                onClick={() => void handleSaveRules()}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {savingRules ? 'Salvando...' : 'Salvar regras do mascote'}
              </button>
            </div>
          </div>

          {/* Live Simulated WhatsApp Preview */}
          <aside className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              {primaryMascot ? (
                <AgentMascot
                  agent={primaryMascot.member}
                  fallbackIndex={primaryMascot.index}
                  size={34}
                  showFeet={false}
                  hideGroundShadow
                  interactive={false}
                />
              ) : (
                <span className="w-8 h-8 rounded-full bg-emerald-600/20 inline-flex items-center justify-center">
                  <Sparkles className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                </span>
              )}
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Prévia ao vivo da abordagem
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {primaryMascot?.member.name ?? 'Mascote IA'} · Tom {rulesDraft.tone}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs">
              <div className="ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-emerald-600 text-white px-3 py-2">
                Olá! Gostaria de saber mais detalhes e valores.
              </div>
              <div className="mr-auto max-w-[90%] rounded-2xl rounded-tl-sm bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 px-3 py-2 space-y-1.5">
                <p>Claro! Já vou te passar as opções disponíveis por aqui.</p>
                {rulesDraft.enabled && !rulesDraft.silentExtractOnly && previewField && (
                  <p className="font-medium text-emerald-800 dark:text-emerald-300">
                    {buildMascotFieldPreviewMessage(
                      previewField,
                      primaryMascot?.member.name ?? 'Mascote IA',
                      rulesDraft.tone,
                    )}
                  </p>
                )}
                {!rulesDraft.enabled && (
                  <p className="text-[11px] italic text-slate-500">
                    Coleta automática pausada: o mascote não fará perguntas nem preencherá campos.
                  </p>
                )}
                {rulesDraft.enabled && rulesDraft.silentExtractOnly && (
                  <p className="text-[11px] italic text-slate-500">
                    Modo silencioso: sem pergunta extra. Dados citados pelo lead serão capturados
                    automaticamente.
                  </p>
                )}
              </div>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Dica: mesmo que o cliente responda vários dados em uma única mensagem, o mascote
              extrai todos de uma vez e remove as marcações internas antes de enviar.
            </p>
          </aside>
        </div>
      )}

      {/* ============================================================ */}
      {/* SUBTAB 3: TENANT / NICHE PRESETS                             */}
      {/* ============================================================ */}
      {subTab === 'presets' && (
        <div className="space-y-4 app-panel-enter">
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/60 dark:bg-emerald-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                Pré-configuração recomendada para este tenant: {recommendedPreset.name}
              </p>
              <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80">
                {recommendedPreset.description} ({recommendedDiff.toCreate.length} novo(s),{' '}
                {recommendedDiff.alreadyExists.length} já configurado(s))
              </p>
            </div>
            <button
              type="button"
              disabled={!onApplyPreset}
              onClick={() => {
                setPresetMode(fields.length === 0 ? 'replace' : 'merge');
                setPresetApplyTone(true);
                setSelectedPresetForModal(recommendedPreset);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Wand2 className="w-3.5 h-3.5" />
              Aplicar recomendado
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {TENANT_FIELD_PRESETS.map((preset) => {
              const isCurrent = preset.id === recommendedPreset.id;
              const diff = computePresetDiff(preset, fields);
              return (
                <article
                  key={preset.id}
                  className={`rounded-xl border p-4 flex flex-col justify-between gap-3 bg-white dark:bg-slate-900 ${
                    isCurrent
                      ? 'border-emerald-500 ring-1 ring-emerald-500/20'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {preset.name}
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Tom sugerido: {preset.recommendedTone} · {preset.fields.length} campos
                        </p>
                      </div>
                      {isCurrent && (
                        <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                          Seu tenant
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {preset.description}
                    </p>
                    <ul className="space-y-1 pt-1 text-[11px]">
                      {preset.fields.map((pf) => {
                        const exists = diff.alreadyExists.some((e) => e.key === pf.key);
                        return (
                          <li
                            key={pf.key}
                            className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300"
                          >
                            <span className="truncate">
                              • {pf.label}{' '}
                              {pf.required && (
                                <span className="text-amber-700 dark:text-amber-400">*</span>
                              )}
                            </span>
                            {exists ? (
                              <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-700 dark:text-emerald-400 shrink-0">
                                <Check className="w-3 h-3" /> Já existe
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400 shrink-0">Novo</span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <button
                    type="button"
                    disabled={!onApplyPreset}
                    onClick={() => {
                      setPresetMode('merge');
                      setPresetApplyTone(true);
                      setSelectedPresetForModal(preset);
                    }}
                    className={`w-full py-2 text-xs font-semibold rounded-lg border transition cursor-pointer disabled:opacity-50 ${
                      isCurrent
                        ? 'bg-emerald-700 hover:bg-emerald-800 text-white border-emerald-700'
                        : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    Configurar e aplicar modelo
                  </button>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* CONFIRM PRESET APPLY MODAL                                   */}
      {/* ============================================================ */}
      {selectedPresetForModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cf-preset-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 app-backdrop-enter"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl max-w-md w-full p-6 space-y-4 text-xs shadow-2xl app-modal-enter">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3
                  id="cf-preset-title"
                  className="text-base font-semibold text-slate-900 dark:text-slate-100"
                >
                  Aplicar modelo: {selectedPresetForModal.shortLabel}
                </h3>
                <p className="text-slate-500 dark:text-slate-400">
                  {selectedPresetForModal.fields.length} campos com regras prontas do mascote.
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar modal"
                onClick={() => setSelectedPresetForModal(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="font-semibold text-slate-800 dark:text-slate-200">
                Como deseja aplicar?
              </p>
              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="radio"
                  name="presetMode"
                  checked={presetMode === 'merge'}
                  onChange={() => setPresetMode('merge')}
                  className="mt-0.5 text-emerald-700"
                />
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    Mesclar com os campos atuais (recomendado)
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Mantém tudo o que você já criou e adiciona apenas os campos novos deste modelo.
                  </p>
                </div>
              </label>
              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/40 dark:bg-amber-950/20 cursor-pointer">
                <input
                  type="radio"
                  name="presetMode"
                  checked={presetMode === 'replace'}
                  onChange={() => setPresetMode('replace')}
                  className="mt-0.5 text-emerald-700"
                />
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    Substituir lista atual
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Troca os campos ativos pelos deste modelo. Dados já salvos nos leads continuam
                    preservados.
                  </p>
                </div>
              </label>
            </div>

            <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={presetApplyTone}
                onChange={(e) => setPresetApplyTone(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-emerald-700"
              />
              <span>
                Aplicar também o tom recomendado (<strong>{selectedPresetForModal.recommendedTone}</strong>)
              </span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedPresetForModal(null)}
                className="px-4 py-2 font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={applyingPreset}
                onClick={() => void handleConfirmApplyPreset()}
                className="px-4 py-2 font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60 cursor-pointer"
              >
                {applyingPreset ? 'Aplicando...' : 'Confirmar e aplicar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Modal */}
      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cf-delete-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 app-backdrop-enter"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg max-w-md w-full p-6 space-y-4 shadow-2xl app-modal-enter">
            <h3
              id="cf-delete-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Excluir campo de coleta
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Deseja remover o campo <strong>&ldquo;{confirmDelete.label}&rdquo;</strong> das
              perguntas de coleta da IA? Os valores já salvos nos leads existentes permanecem no
              histórico.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer"
              >
                Confirmar exclusão
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Field Modal (with Auto-Fill Rules) */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cf-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 app-backdrop-enter"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl app-modal-enter">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3
                id="cf-modal-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                {editingField ? 'Editar Campo e Regras' : 'Novo Campo de Coleta CRM'}
              </h3>
              <button
                type="button"
                aria-label="Fechar modal"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveModal(e)} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1 sm:col-span-2">
                  <label
                    htmlFor="cf-label"
                    className="block font-medium text-slate-700 dark:text-slate-300"
                  >
                    Nome do campo *
                  </label>
                  <input
                    id="cf-label"
                    type="text"
                    required
                    value={formLabel}
                    onChange={(e) => setFormLabel(e.target.value)}
                    placeholder="Ex.: Cidade de entrega, E-mail, CPF/CNPJ..."
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                  {formLabel.trim() && (
                    <p className="text-[11px] text-slate-400 font-mono">
                      chave: {editingField ? editingField.key : slugifyFieldKey(formLabel) || '—'}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="cf-type"
                    className="block font-medium text-slate-700 dark:text-slate-300"
                  >
                    Tipo de dado
                  </label>
                  <select
                    id="cf-type"
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as CustomLeadFieldType)}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    {CUSTOM_LEAD_FIELD_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="cf-agent"
                    className="block font-medium text-slate-700 dark:text-slate-300"
                  >
                    Mascote responsável
                  </label>
                  <select
                    id="cf-agent"
                    value={formAssignedAgentId}
                    onChange={(e) => setFormAssignedAgentId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="auto">Automático (qualquer mascote)</option>
                    {agents.map((agent) => (
                      <option key={agent.id} value={agent.id}>
                        {agent.name} ({agent.role})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {formType === 'select' && (
                <div className="space-y-1">
                  <label
                    htmlFor="cf-options"
                    className="block font-medium text-slate-700 dark:text-slate-300"
                  >
                    Opções permitidas (separadas por vírgula ou linha) *
                  </label>
                  <textarea
                    id="cf-options"
                    rows={2}
                    value={formOptions}
                    onChange={(e) => setFormOptions(e.target.value)}
                    placeholder="Básico, Profissional, Enterprise"
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label
                  htmlFor="cf-desc"
                  className="block font-medium text-slate-700 dark:text-slate-300"
                >
                  Dica de contexto para a IA (opcional)
                </label>
                <input
                  id="cf-desc"
                  type="text"
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Ex.: Usar para calcular frete antes de enviar o link de pagamento."
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              {/* Mascot Auto-Fill Rule Box */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    Regras de preenchimento automático pelo mascote
                  </p>
                  <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formAutoAsk}
                      onChange={(e) => setFormAutoAsk(e.target.checked)}
                      className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700"
                    />
                    <span>Mascote pode perguntar se estiver vazio</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="cf-strategy"
                      className="block font-medium text-slate-700 dark:text-slate-300"
                    >
                      Estratégia de abordagem
                    </label>
                    <select
                      id="cf-strategy"
                      disabled={!formAutoAsk}
                      value={formAskStrategy}
                      onChange={(e) => setFormAskStrategy(e.target.value as LeadFieldAskStrategy)}
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 disabled:opacity-40"
                    >
                      {ASK_STRATEGY_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="cf-keywords"
                      className="block font-medium text-slate-700 dark:text-slate-300"
                    >
                      Palavras-chave gatilho (vírgula)
                    </label>
                    <input
                      id="cf-keywords"
                      type="text"
                      value={formKeywords}
                      onChange={(e) => setFormKeywords(e.target.value)}
                      placeholder="frete, cep, entrega"
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block font-medium text-slate-700 dark:text-slate-300">
                    Etapas do funil em que o mascote prioriza este campo (nenhuma = todas)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_LEAD_STAGES.map((stage) => {
                      const active = formTriggerStages.includes(stage);
                      return (
                        <button
                          key={stage}
                          type="button"
                          onClick={() => toggleFormStage(stage)}
                          className={`px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition ${
                            active
                              ? 'border-emerald-500 bg-emerald-600 text-white'
                              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {stageLabels[stage] ?? stage}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="cf-template"
                    className="block font-medium text-slate-700 dark:text-slate-300"
                  >
                    Exemplo de pergunta natural (opcional)
                  </label>
                  <input
                    id="cf-template"
                    type="text"
                    disabled={!formAutoAsk}
                    value={formQuestionTemplate}
                    onChange={(e) => setFormQuestionTemplate(e.target.value)}
                    placeholder="Ex.: Para calcular certinho o prazo, qual é a sua cidade ou CEP?"
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 disabled:opacity-40"
                  />
                </div>

                <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    Prévia do mascote:{' '}
                  </span>
                  &ldquo;{modalPreviewText}&rdquo;
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-1">
                <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formRequired}
                    onChange={(e) => setFormRequired(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-emerald-700"
                  />
                  Obrigatório na coleta
                </label>
                <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formOverwriteExisting}
                    onChange={(e) => setFormOverwriteExisting(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-emerald-700"
                  />
                  Permitir atualizar se o lead corrigir
                </label>
                <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formEnabled}
                    onChange={(e) => setFormEnabled(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-emerald-700"
                  />
                  Ativo agora
                </label>
              </div>

              {formError && (
                <p
                  role="alert"
                  className="text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-md px-3 py-2"
                >
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {submitting
                    ? 'Salvando...'
                    : editingField
                      ? 'Salvar Alterações'
                      : 'Criar Campo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
