import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  Edit3,
  Globe,
  Plus,
  Search,
  Sparkles,
  User,
  Users,
  X,
} from 'lucide-react';
import type { Lead } from '../../shared/consortium';
import type { AgentTeamMember } from '../../shared/agentPlatform';
import {
  CUSTOM_LEAD_FIELD_TYPES,
  getCustomFieldsForLead,
  slugifyFieldKey,
  type CustomLeadField,
  type CustomLeadFieldType,
} from '../../shared/customLeadFields';
import type { CustomLeadFieldWritePayload } from '../api';
import { AgentMascot } from './BrandMascots';
import { AnimatedCheckIcon, CompletionBurst, FieldCompletionBar } from './MotionFeedback';

type FieldFilterTab = 'todos' | 'abertos' | 'preenchidos';
type LeadAssignScope = 'this_lead' | 'selected_leads' | 'all_leads';

interface LeadCustomFieldsPanelProps {
  lead: Lead;
  allLeads: Lead[];
  customFields: CustomLeadField[];
  agents?: AgentTeamMember[];
  compact?: boolean;
  onSaveLeadCustomFields: (leadId: string, nextFields: Record<string, string>) => Promise<void>;
  onCreateCustomField?: (payload: CustomLeadFieldWritePayload) => Promise<void>;
  onUpdateCustomField?: (
    fieldId: string,
    patch: Partial<CustomLeadFieldWritePayload>,
  ) => Promise<void>;
}

function getScopeDescriptor(
  field: CustomLeadField,
  currentLeadId: string,
): { kind: 'global' | 'single' | 'multi'; label: string } {
  const targets = field.targetLeadIds;
  if (!targets || targets.length === 0) {
    return { kind: 'global', label: 'Todos os leads' };
  }
  if (targets.length === 1 && targets[0] === currentLeadId) {
    return { kind: 'single', label: 'Só este lead' };
  }
  return { kind: 'multi', label: `${targets.length} leads` };
}

function parseSelectOptions(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ).slice(0, 25);
}

export function LeadCustomFieldsPanel({
  lead,
  allLeads,
  customFields,
  agents = [],
  compact = false,
  onSaveLeadCustomFields,
  onCreateCustomField,
  onUpdateCustomField,
}: LeadCustomFieldsPanelProps) {
  const [filterTab, setFilterTab] = useState<FieldFilterTab>('todos');
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [justCompletedKeys, setJustCompletedKeys] = useState<Record<string, number>>({});
  const [celebration, setCelebration] = useState<{
    nonce: number;
    text: string;
    allComplete: boolean;
  } | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);

  // Inline create form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newType, setNewType] = useState<CustomLeadFieldType>('text');
  const [newOptionsRaw, setNewOptionsRaw] = useState('');
  const [newQuestionHint, setNewQuestionHint] = useState('');
  const [newAgentId, setNewAgentId] = useState<string>('auto');
  const [newRequired, setNewRequired] = useState(false);
  const [newScope, setNewScope] = useState<LeadAssignScope>('this_lead');
  const [newSelectedLeadIds, setNewSelectedLeadIds] = useState<string[]>([lead.id]);
  const [newLeadSearch, setNewLeadSearch] = useState('');
  const [creatingField, setCreatingField] = useState(false);

  // Inline scope editor for existing field
  const [scopeEditFieldId, setScopeEditFieldId] = useState<string | null>(null);
  const [editScopeMode, setEditScopeMode] = useState<LeadAssignScope>('all_leads');
  const [editScopeLeadIds, setEditScopeLeadIds] = useState<string[]>([]);
  const [editScopeSearch, setEditScopeSearch] = useState('');
  const [savingScope, setSavingScope] = useState(false);

  const prevLeadIdRef = useRef<string>(lead.id);
  const prevValuesRef = useRef<Record<string, string>>(lead.customFields ?? {});
  const pulseTimersRef = useRef<Record<string, number>>({});

  const assignedFields = useMemo(
    () =>
      getCustomFieldsForLead(customFields, lead.id)
        .filter((f) => f.enabled)
        .sort((a, b) => {
          if (a.required !== b.required) return a.required ? -1 : 1;
          return a.order - b.order;
        }),
    [customFields, lead.id],
  );

  const { openFields, filledFields, percent, isAllComplete, missingRequired } = useMemo(() => {
    const open: CustomLeadField[] = [];
    const filled: CustomLeadField[] = [];
    let reqMissing = 0;
    for (const f of assignedFields) {
      const val = (lead.customFields?.[f.key] ?? '').trim();
      if (val.length > 0) filled.push(f);
      else {
        open.push(f);
        if (f.required) reqMissing += 1;
      }
    }
    const total = assignedFields.length;
    const pct = total > 0 ? Math.round((filled.length / total) * 100) : 0;
    return {
      openFields: open,
      filledFields: filled,
      percent: pct,
      isAllComplete: total > 0 && open.length === 0,
      missingRequired: reqMissing,
    };
  }, [assignedFields, lead.customFields]);

  const markFieldPulse = (key: string) => {
    const nonce = Date.now() + Math.random();
    setJustCompletedKeys((prev) => ({ ...prev, [key]: nonce }));
    if (pulseTimersRef.current[key]) window.clearTimeout(pulseTimersRef.current[key]);
    pulseTimersRef.current[key] = window.setTimeout(() => {
      setJustCompletedKeys((prev) => {
        if (prev[key] !== nonce) return prev;
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    }, 950);
  };

  useEffect(() => {
    return () => {
      Object.values(pulseTimersRef.current).forEach((id) => window.clearTimeout(id));
    };
  }, []);

  useEffect(() => {
    const incoming = lead.customFields ?? {};
    if (prevLeadIdRef.current !== lead.id) {
      setDraftValues({});
      setEditingKey(null);
      setJustCompletedKeys({});
      setCelebration(null);
      setPanelError(null);
      setScopeEditFieldId(null);
      setNewSelectedLeadIds([lead.id]);
      setNewScope('this_lead');
      setShowAddForm(false);
    } else if (assignedFields.length > 0) {
      const newlyFilled: string[] = [];
      for (const f of assignedFields) {
        const before = (prevValuesRef.current[f.key] ?? '').trim();
        const after = (incoming[f.key] ?? '').trim();
        if (!before && after) {
          newlyFilled.push(f.key);
          markFieldPulse(f.key);
        }
      }
      if (newlyFilled.length > 0) {
        const totalNow = assignedFields.filter(
          (f) => (incoming[f.key] ?? '').trim().length > 0,
        ).length;
        setCelebration({
          nonce: Date.now(),
          text:
            totalNow === assignedFields.length
              ? 'Todos os campos deste lead estão preenchidos!'
              : `${newlyFilled.length} campo(s) preenchido(s) na ficha.`,
          allComplete: totalNow === assignedFields.length,
        });
      }
    }
    prevLeadIdRef.current = lead.id;
    prevValuesRef.current = incoming;
  }, [lead.id, lead.customFields, assignedFields]);

  const filteredLeadsForCreate = useMemo(() => {
    const q = newLeadSearch.trim().toLowerCase();
    const sorted = [...allLeads].sort((a, b) => {
      if (a.id === lead.id) return -1;
      if (b.id === lead.id) return 1;
      return a.name.localeCompare(b.name, 'pt-BR');
    });
    if (!q) return sorted;
    return sorted.filter(
      (l) => l.name.toLowerCase().includes(q) || l.phone.toLowerCase().includes(q),
    );
  }, [allLeads, newLeadSearch, lead.id]);

  const filteredLeadsForScopeEdit = useMemo(() => {
    const q = editScopeSearch.trim().toLowerCase();
    const sorted = [...allLeads].sort((a, b) => {
      if (a.id === lead.id) return -1;
      if (b.id === lead.id) return 1;
      return a.name.localeCompare(b.name, 'pt-BR');
    });
    if (!q) return sorted;
    return sorted.filter(
      (l) => l.name.toLowerCase().includes(q) || l.phone.toLowerCase().includes(q),
    );
  }, [allLeads, editScopeSearch, lead.id]);

  const handleSaveFieldValue = async (field: CustomLeadField, rawVal: string) => {
    const trimmed = rawVal.trim();
    const prevVal = (lead.customFields?.[field.key] ?? '').trim();
    const nextFields: Record<string, string> = {
      ...(lead.customFields ?? {}),
      [field.key]: trimmed,
    };
    setSavingKey(field.key);
    setPanelError(null);
    try {
      await onSaveLeadCustomFields(lead.id, nextFields);
      prevValuesRef.current = nextFields;
      setDraftValues((prev) => {
        const copy = { ...prev };
        delete copy[field.key];
        return copy;
      });
      setEditingKey((curr) => (curr === field.key ? null : curr));
      if (!prevVal && trimmed) {
        markFieldPulse(field.key);
        const nowFilledCount = assignedFields.filter(
          (f) => ((f.key === field.key ? trimmed : lead.customFields?.[f.key]) ?? '').trim().length > 0,
        ).length;
        const doneAll = nowFilledCount === assignedFields.length && assignedFields.length > 0;
        setCelebration({
          nonce: Date.now(),
          text: doneAll
            ? 'Todos os campos deste lead foram preenchidos!'
            : `"${field.label}" salvo com sucesso.`,
          allComplete: doneAll,
        });
      }
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Erro ao salvar valor do campo.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleCreateFieldSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!onCreateCustomField) return;
    const cleanLabel = newLabel.trim();
    if (cleanLabel.length < 2) {
      setPanelError('Informe o nome do campo com pelo menos 2 caracteres.');
      return;
    }
    let parsedOptions: string[] | undefined;
    if (newType === 'select') {
      parsedOptions = parseSelectOptions(newOptionsRaw);
      if (parsedOptions.length < 2) {
        setPanelError('Informe pelo menos 2 opções separadas por vírgula para campos de lista.');
        return;
      }
    }
    let targetLeadIds: string[] = [];
    if (newScope === 'this_lead') {
      targetLeadIds = [lead.id];
    } else if (newScope === 'selected_leads') {
      targetLeadIds = newSelectedLeadIds.length > 0 ? newSelectedLeadIds : [lead.id];
    }

    const cleanHint = newQuestionHint.trim();
    setCreatingField(true);
    setPanelError(null);
    try {
      await onCreateCustomField({
        label: cleanLabel,
        key: slugifyFieldKey(cleanLabel),
        type: newType,
        ...(parsedOptions ? { options: parsedOptions } : {}),
        ...(cleanHint ? { description: cleanHint } : {}),
        required: newRequired,
        assignedAgentId: newAgentId || 'auto',
        enabled: true,
        targetLeadIds,
        autoFillRule: {
          autoAsk: true,
          askStrategy: 'natural',
          triggerStages: [],
          ...(cleanHint ? { questionTemplate: cleanHint } : {}),
          overwriteExisting: false,
        },
      });
      const scopeMsg =
        targetLeadIds.length === 0
          ? 'todos os leads'
          : targetLeadIds.length === 1 && targetLeadIds[0] === lead.id
            ? 'este lead'
            : `${targetLeadIds.length} leads selecionados`;
      setCelebration({
        nonce: Date.now(),
        text: `Campo "${cleanLabel}" criado para ${scopeMsg}!`,
        allComplete: false,
      });
      setNewLabel('');
      setNewType('text');
      setNewOptionsRaw('');
      setNewQuestionHint('');
      setNewAgentId('auto');
      setNewRequired(false);
      setNewScope('this_lead');
      setNewSelectedLeadIds([lead.id]);
      setNewLeadSearch('');
      setShowAddForm(false);
      setFilterTab('abertos');
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Não foi possível criar o campo.');
    } finally {
      setCreatingField(false);
    }
  };

  const openScopeEditor = (field: CustomLeadField) => {
    if (scopeEditFieldId === field.id) {
      setScopeEditFieldId(null);
      return;
    }
    const targets = field.targetLeadIds ?? [];
    if (targets.length === 0) {
      setEditScopeMode('all_leads');
      setEditScopeLeadIds([lead.id]);
    } else if (targets.length === 1 && targets[0] === lead.id) {
      setEditScopeMode('this_lead');
      setEditScopeLeadIds([lead.id]);
    } else {
      setEditScopeMode('selected_leads');
      setEditScopeLeadIds([...targets]);
    }
    setEditScopeSearch('');
    setScopeEditFieldId(field.id);
    setPanelError(null);
  };

  const handleSaveScopeEdit = async (field: CustomLeadField) => {
    if (!onUpdateCustomField) return;
    let nextTargets: string[] = [];
    if (editScopeMode === 'this_lead') nextTargets = [lead.id];
    else if (editScopeMode === 'selected_leads') {
      nextTargets = editScopeLeadIds.length > 0 ? editScopeLeadIds : [lead.id];
    }
    setSavingScope(true);
    setPanelError(null);
    try {
      await onUpdateCustomField(field.id, { targetLeadIds: nextTargets });
      setScopeEditFieldId(null);
      setCelebration({
        nonce: Date.now(),
        text:
          nextTargets.length === 0
            ? `"${field.label}" agora vale para todos os leads.`
            : `"${field.label}" atribuído a ${nextTargets.length} lead(s).`,
        allComplete: false,
      });
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Erro ao atualizar atribuição de leads.');
    } finally {
      setSavingScope(false);
    }
  };

  const renderMascotBadge = (field: CustomLeadField) => {
    const idx =
      field.assignedAgentId !== 'auto'
        ? agents.findIndex((a) => a.id === field.assignedAgentId)
        : -1;
    const agent = idx >= 0 ? agents[idx] : null;
    if (!agent) {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
          Automático
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[10px] text-slate-600 dark:text-slate-300 shrink-0">
        <AgentMascot
          agent={agent}
          fallbackIndex={idx}
          size={14}
          showFeet={false}
          hideGroundShadow
          interactive={false}
        />
        <span className="max-w-[68px] truncate">{agent.name}</span>
      </span>
    );
  };

  const renderScopeBadge = (field: CustomLeadField) => {
    const desc = getScopeDescriptor(field, lead.id);
    const Icon = desc.kind === 'global' ? Globe : desc.kind === 'single' ? User : Users;
    const baseCls =
      desc.kind === 'global'
        ? 'text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70'
        : 'text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/50';
    if (!onUpdateCustomField) {
      return (
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium rounded border whitespace-nowrap ${baseCls}`}
        >
          <Icon className="w-2.5 h-2.5 shrink-0" />
          {desc.label}
        </span>
      );
    }
    return (
      <button
        type="button"
        onClick={() => openScopeEditor(field)}
        title="Alterar leads atribuídos a este campo"
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium rounded border whitespace-nowrap cursor-pointer hover:opacity-85 transition-opacity ${baseCls}`}
      >
        <Icon className="w-2.5 h-2.5 shrink-0" />
        {desc.label}
      </button>
    );
  };

  const renderScopeEditor = (field: CustomLeadField) => {
    if (scopeEditFieldId !== field.id) return null;
    const visibleIds = filteredLeadsForScopeEdit.map((l) => l.id);
    return (
      <div className="mt-2 p-2.5 rounded-md border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/30 space-y-2 app-panel-enter">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-100">
            Atribuir &ldquo;{field.label}&rdquo; a:
          </span>
          <button
            type="button"
            aria-label="Fechar atribuição"
            onClick={() => setScopeEditFieldId(null)}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1">
          {(
            [
              { id: 'this_lead', label: 'Só este' },
              { id: 'selected_leads', label: 'Selecionados' },
              { id: 'all_leads', label: 'Todos' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setEditScopeMode(opt.id)}
              className={`px-2 py-1 text-[10px] font-medium rounded border cursor-pointer transition-colors ${
                editScopeMode === opt.id
                  ? 'bg-emerald-700 border-emerald-700 text-white'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {editScopeMode === 'selected_leads' && (
          <div className="space-y-1.5">
            <div className="relative">
              <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={editScopeSearch}
                onChange={(e) => setEditScopeSearch(e.target.value)}
                placeholder="Buscar lead..."
                className="w-full pl-6 pr-2 py-1 text-[11px] bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
              <span className="font-mono tabular-nums">
                {editScopeLeadIds.length} selecionado(s)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setEditScopeLeadIds((prev) => Array.from(new Set([...prev, ...visibleIds])))
                  }
                  className="text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Marcar visíveis
                </button>
                <button
                  type="button"
                  onClick={() => setEditScopeLeadIds([lead.id])}
                  className="hover:underline cursor-pointer"
                >
                  Só este
                </button>
              </div>
            </div>
            <div className="max-h-32 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 divide-y divide-slate-100 dark:divide-slate-800">
              {filteredLeadsForScopeEdit.map((item) => {
                const checked = editScopeLeadIds.includes(item.id);
                return (
                  <label
                    key={item.id}
                    className="flex items-center gap-2 px-2 py-1.5 text-[11px] cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setEditScopeLeadIds((prev) =>
                          prev.includes(item.id)
                            ? prev.filter((id) => id !== item.id)
                            : [...prev, item.id],
                        )
                      }
                      className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                    />
                    <span className="truncate text-slate-800 dark:text-slate-200 flex-1">
                      {item.name}
                      {item.id === lead.id && (
                        <span className="ml-1 text-[10px] text-emerald-700 dark:text-emerald-400">
                          (atual)
                        </span>
                      )}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => setScopeEditFieldId(null)}
            className="px-2 py-1 text-[10px] font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={savingScope}
            onClick={() => void handleSaveScopeEdit(field)}
            className="px-2.5 py-1 text-[10px] font-medium text-white bg-emerald-700 rounded hover:bg-emerald-800 disabled:opacity-60 cursor-pointer app-press"
          >
            {savingScope ? 'Salvando...' : 'Aplicar atribuição'}
          </button>
        </div>
      </div>
    );
  };

  const renderInlineFieldInput = (field: CustomLeadField, currentValue: string, isFilled: boolean) => {
    const draft = draftValues[field.key] ?? currentValue;
    const isBusy = savingKey === field.key;
    const hasChanged = draft.trim() !== currentValue.trim();

    const commit = () => {
      if (isBusy) return;
      void handleSaveFieldValue(field, draft);
    };

    return (
      <div className="flex items-center gap-1.5 mt-1.5">
        {field.type === 'select' && field.options?.length ? (
          <select
            aria-label={field.label}
            value={draft}
            disabled={isBusy}
            onChange={(e) => {
              const nextVal = e.target.value;
              setDraftValues((prev) => ({ ...prev, [field.key]: nextVal }));
              void handleSaveFieldValue(field, nextVal);
            }}
            className="flex-1 min-w-0 px-2 py-1.5 text-[11px] bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="">Selecionar...</option>
            {field.options.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        ) : field.type === 'boolean' ? (
          <select
            aria-label={field.label}
            value={draft}
            disabled={isBusy}
            onChange={(e) => {
              const nextVal = e.target.value;
              setDraftValues((prev) => ({ ...prev, [field.key]: nextVal }));
              void handleSaveFieldValue(field, nextVal);
            }}
            className="flex-1 min-w-0 px-2 py-1.5 text-[11px] bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="">Selecionar...</option>
            <option value="Sim">Sim</option>
            <option value="Não">Não</option>
          </select>
        ) : (
          <input
            aria-label={field.label}
            type={
              field.type === 'number'
                ? 'number'
                : field.type === 'email'
                  ? 'email'
                  : field.type === 'date'
                    ? 'date'
                    : 'text'
            }
            value={draft}
            disabled={isBusy}
            placeholder={isFilled ? undefined : 'Preencher agora...'}
            onChange={(e) => setDraftValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commit();
              } else if (e.key === 'Escape' && isFilled) {
                setEditingKey(null);
              }
            }}
            className="flex-1 min-w-0 px-2 py-1.5 text-[11px] bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        )}

        {field.type !== 'select' && field.type !== 'boolean' && (
          <button
            type="button"
            disabled={isBusy || (!isFilled && !draft.trim()) || (isFilled && !hasChanged)}
            onClick={commit}
            title="Salvar campo"
            className="inline-flex items-center justify-center px-2 py-1.5 text-[11px] font-medium text-white bg-emerald-700 rounded hover:bg-emerald-800 disabled:opacity-45 cursor-pointer shrink-0 app-press"
          >
            <Check className="w-3 h-3" />
          </button>
        )}

        {isFilled && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              setDraftValues((prev) => {
                const copy = { ...prev };
                delete copy[field.key];
                return copy;
              });
              setEditingKey(null);
            }}
            title="Cancelar edição"
            className="inline-flex items-center justify-center p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>
    );
  };

  const showOpenSection = filterTab === 'todos' || filterTab === 'abertos';
  const showFilledSection = filterTab === 'todos' || filterTab === 'preenchidos';
  const visibleNewLeadIds = filteredLeadsForCreate.map((l) => l.id);

  return (
    <div className={compact ? 'p-4 space-y-3' : 'space-y-3'}>
      {/* Header */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Sparkles className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              Campos do Lead
            </h3>
          </div>
          {onCreateCustomField && (
            <button
              type="button"
              onClick={() => {
                setShowAddForm((prev) => !prev);
                setPanelError(null);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded hover:bg-emerald-100 dark:hover:bg-emerald-900/60 whitespace-nowrap cursor-pointer app-press"
            >
              {showAddForm ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
              {showAddForm ? 'Fechar' : 'Novo campo'}
            </button>
          )}
        </div>

        {/* Summary counters + progress bar */}
        {assignedFields.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                <strong className="text-emerald-700 dark:text-emerald-400">
                  {filledFields.length}
                </strong>{' '}
                preenchido{filledFields.length === 1 ? '' : 's'} ·{' '}
                <strong
                  className={
                    missingRequired > 0
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-slate-700 dark:text-slate-200'
                  }
                >
                  {openFields.length}
                </strong>{' '}
                em aberto
              </span>
              <span className="relative inline-flex items-center gap-1 font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200">
                {isAllComplete && (
                  <>
                    <CompletionBurst
                      active={Boolean(celebration?.allComplete)}
                      triggerKey={celebration?.nonce}
                    />
                    <AnimatedCheckIcon
                      key={`all-${celebration?.nonce ?? 'ok'}`}
                      size={13}
                      withCircle
                    />
                  </>
                )}
                {percent}%
              </span>
            </div>
            <FieldCompletionBar
              percent={percent}
              complete={isAllComplete}
              shineKey={celebration?.nonce ?? filledFields.length}
            />
          </div>
        )}
      </div>

      {/* Inline error */}
      {panelError && (
        <p
          role="alert"
          className="text-[11px] px-2.5 py-2 rounded border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 app-toast-enter"
        >
          {panelError}
        </p>
      )}

      {/* Fluid confirmation banner */}
      {celebration && (
        <div
          key={celebration.nonce}
          role="status"
          className={`cf-complete-banner flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border text-[11px] font-medium ${
            celebration.allComplete
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
              : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <AnimatedCheckIcon key={`chk-${celebration.nonce}`} size={13} withCircle />
            <span className="truncate">{celebration.text}</span>
          </span>
          <button
            type="button"
            aria-label="Dispensar aviso"
            onClick={() => setCelebration(null)}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Inline Add Field form */}
      {showAddForm && onCreateCustomField && (
        <form
          onSubmit={(e) => void handleCreateFieldSubmit(e)}
          className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/40 dark:bg-emerald-950/30 space-y-2.5 app-panel-enter"
        >
          <p className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-200">
            Criar campo para o assistente coletar
          </p>

          <div className="space-y-1">
            <label
              htmlFor={`new-cf-label-${lead.id}`}
              className="block text-[10px] font-medium text-slate-700 dark:text-slate-300"
            >
              Nome do campo *
            </label>
            <input
              id={`new-cf-label-${lead.id}`}
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Ex: Melhor horário, CEP, CNPJ..."
              className="w-full px-2.5 py-1.5 text-[11px] bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label
                htmlFor={`new-cf-type-${lead.id}`}
                className="block text-[10px] font-medium text-slate-700 dark:text-slate-300"
              >
                Tipo
              </label>
              <select
                id={`new-cf-type-${lead.id}`}
                value={newType}
                onChange={(e) => setNewType(e.target.value as CustomLeadFieldType)}
                className="w-full px-2 py-1.5 text-[11px] bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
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
                htmlFor={`new-cf-agent-${lead.id}`}
                className="block text-[10px] font-medium text-slate-700 dark:text-slate-300"
              >
                Assistente
              </label>
              <select
                id={`new-cf-agent-${lead.id}`}
                value={newAgentId}
                onChange={(e) => setNewAgentId(e.target.value)}
                className="w-full px-2 py-1.5 text-[11px] bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
              >
                <option value="auto">Automático</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {newType === 'select' && (
            <div className="space-y-1">
              <label
                htmlFor={`new-cf-opts-${lead.id}`}
                className="block text-[10px] font-medium text-slate-700 dark:text-slate-300"
              >
                Opções (separadas por vírgula) *
              </label>
              <input
                id={`new-cf-opts-${lead.id}`}
                type="text"
                value={newOptionsRaw}
                onChange={(e) => setNewOptionsRaw(e.target.value)}
                placeholder="Ex: Manhã, Tarde, Noite"
                className="w-full px-2.5 py-1.5 text-[11px] bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
              />
            </div>
          )}

          <div className="space-y-1">
            <label
              htmlFor={`new-cf-hint-${lead.id}`}
              className="block text-[10px] font-medium text-slate-700 dark:text-slate-300"
            >
              Pergunta / instrução para o assistente
            </label>
            <input
              id={`new-cf-hint-${lead.id}`}
              type="text"
              value={newQuestionHint}
              onChange={(e) => setNewQuestionHint(e.target.value)}
              placeholder="Ex: Pergunte qual horário prefere para retorno."
              className="w-full px-2.5 py-1.5 text-[11px] bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
            />
          </div>

          <label className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={newRequired}
              onChange={(e) => setNewRequired(e.target.checked)}
              className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            Marcar como obrigatório (prioridade para o assistente)
          </label>

          {/* Lead assignment selector */}
          <div className="space-y-1.5 pt-1 border-t border-emerald-200/70 dark:border-emerald-800/50">
            <span className="block text-[10px] font-semibold text-slate-700 dark:text-slate-200">
              Atribuir campo a quais leads?
            </span>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'this_lead', label: 'Só este lead' },
                  { id: 'selected_leads', label: 'Selecionar' },
                  { id: 'all_leads', label: 'Todos' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setNewScope(opt.id);
                    if (opt.id === 'selected_leads' && !newSelectedLeadIds.includes(lead.id)) {
                      setNewSelectedLeadIds([lead.id, ...newSelectedLeadIds]);
                    }
                  }}
                  className={`px-2 py-1 text-[10px] font-medium rounded border cursor-pointer transition-colors ${
                    newScope === opt.id
                      ? 'bg-emerald-700 border-emerald-700 text-white'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {newScope === 'selected_leads' && (
              <div className="space-y-1.5 pt-1">
                <div className="relative">
                  <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={newLeadSearch}
                    onChange={(e) => setNewLeadSearch(e.target.value)}
                    placeholder="Buscar por nome ou telefone..."
                    className="w-full pl-6 pr-2 py-1 text-[11px] bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                  <span className="font-mono tabular-nums">
                    {newSelectedLeadIds.length} selecionado(s)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setNewSelectedLeadIds((prev) =>
                          Array.from(new Set([...prev, ...visibleNewLeadIds])),
                        )
                      }
                      className="text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Marcar visíveis
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewSelectedLeadIds([lead.id])}
                      className="hover:underline cursor-pointer"
                    >
                      Só este
                    </button>
                  </div>
                </div>
                <div className="max-h-36 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredLeadsForCreate.map((item) => {
                    const checked = newSelectedLeadIds.includes(item.id);
                    return (
                      <label
                        key={item.id}
                        className="flex items-center gap-2 px-2 py-1.5 text-[11px] cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setNewSelectedLeadIds((prev) =>
                              prev.includes(item.id)
                                ? prev.filter((id) => id !== item.id)
                                : [...prev, item.id],
                            )
                          }
                          className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                        />
                        <span className="truncate text-slate-800 dark:text-slate-200 flex-1">
                          {item.name}
                          {item.id === lead.id && (
                            <span className="ml-1 text-[10px] text-emerald-700 dark:text-emerald-400">
                              (atual)
                            </span>
                          )}
                        </span>
                      </label>
                    );
                  })}
                  {filteredLeadsForCreate.length === 0 && (
                    <p className="px-2 py-2 text-[11px] text-slate-400">
                      Nenhum lead encontrado.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-2.5 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={creatingField}
              className="px-3 py-1.5 text-[11px] font-medium text-white bg-emerald-700 rounded hover:bg-emerald-800 disabled:opacity-60 cursor-pointer app-press"
            >
              {creatingField ? 'Criando...' : 'Criar e atribuir'}
            </button>
          </div>
        </form>
      )}

      {/* Filter tabs */}
      {assignedFields.length > 0 && (
        <div
          role="tablist"
          aria-label="Filtrar campos do lead"
          className="grid grid-cols-3 gap-1 p-0.5 rounded-md bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700"
        >
          {(
            [
              { id: 'todos', label: `Todos (${assignedFields.length})` },
              { id: 'abertos', label: `Abertos (${openFields.length})` },
              { id: 'preenchidos', label: `OK (${filledFields.length})` },
            ] as const
          ).map((tab) => {
            const active = filterTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilterTab(tab.id)}
                className={`px-1.5 py-1 text-[10px] font-semibold font-mono tabular-nums rounded transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Empty state */}
      {assignedFields.length === 0 ? (
        <div className="p-3 rounded-md border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Nenhum campo atribuído a este lead ainda. Crie um campo para o assistente coletar na
            conversa.
          </p>
          {onCreateCustomField && !showAddForm && (
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-white bg-emerald-700 rounded hover:bg-emerald-800 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              Adicionar primeiro campo
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {/* Open fields section */}
          {showOpenSection && openFields.length > 0 && (
            <div className="space-y-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400 flex items-center justify-between">
                <span>Em aberto ({openFields.length})</span>
                <span className="font-normal normal-case text-slate-400 dark:text-slate-500">
                  assistente monitorando
                </span>
              </p>
              <div className="space-y-2">
                {openFields.map((field) => (
                  <div
                    key={field.id}
                    className="p-2.5 rounded-md border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-950/60"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                          {field.label}
                          {field.required && (
                            <span className="text-amber-600 dark:text-amber-400 ml-0.5">*</span>
                          )}
                        </p>
                        {(field.autoFillRule?.questionTemplate || field.description) && (
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5 line-clamp-2">
                            {field.autoFillRule?.questionTemplate || field.description}
                          </p>
                        )}
                      </div>
                      {renderMascotBadge(field)}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      {renderScopeBadge(field)}
                    </div>

                    {renderInlineFieldInput(field, '', false)}
                    {renderScopeEditor(field)}
                  </div>
                ))}
              </div>
            </div>
          )}

          {showOpenSection && filterTab === 'abertos' && openFields.length === 0 && (
            <p className="text-[11px] text-emerald-700 dark:text-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 rounded-md px-3 py-2 flex items-center gap-1.5">
              <AnimatedCheckIcon size={13} withCircle />
              Nenhum campo em aberto para este lead.
            </p>
          )}

          {/* Filled fields section */}
          {showFilledSection && filledFields.length > 0 && (
            <div className="space-y-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                Preenchidos ({filledFields.length})
              </p>
              <div className="space-y-1.5">
                {filledFields.map((field) => {
                  const val = (lead.customFields?.[field.key] ?? '').trim();
                  const isEditing = editingKey === field.key;
                  const pulseKey = justCompletedKeys[field.key];
                  return (
                    <div
                      key={`${field.id}-${pulseKey ? `p-${pulseKey}` : 'ok'}`}
                      className={`p-2.5 rounded-md border border-emerald-200/90 dark:border-emerald-800/70 bg-emerald-50/35 dark:bg-emerald-950/25 transition-colors ${
                        pulseKey ? 'cf-field-saved-pulse' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <AnimatedCheckIcon
                              key={pulseKey ?? 'filled'}
                              size={12}
                              strokeWidth={2.8}
                              className="shrink-0"
                            />
                            <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200 truncate">
                              {field.label}
                            </span>
                          </div>
                          {!isEditing && (
                            <p className="text-[11px] font-semibold text-slate-900 dark:text-white mt-0.5 pl-[18px] break-words">
                              {val}
                            </p>
                          )}
                        </div>
                        {!isEditing && (
                          <button
                            type="button"
                            onClick={() => {
                              setDraftValues((prev) => ({ ...prev, [field.key]: val }));
                              setEditingKey(field.key);
                            }}
                            title={`Editar ${field.label}`}
                            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1.5 mt-1.5 pl-[18px]">
                        {renderScopeBadge(field)}
                        {renderMascotBadge(field)}
                      </div>

                      {isEditing && renderInlineFieldInput(field, val, true)}
                      {renderScopeEditor(field)}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {showFilledSection && filterTab === 'preenchidos' && filledFields.length === 0 && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-700 rounded-md px-3 py-2">
              Nenhum campo preenchido ainda. O assistente preencherá conforme a conversa evoluir.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
