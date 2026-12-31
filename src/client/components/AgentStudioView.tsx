import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Ban,
  BarChart3,
  BellRing,
  Bot,
  Check,
  Clock,
  Download,
  Filter,
  GitBranch,
  History,
  Layers,
  Link2,
  MessageSquare,
  Mic,
  Palette,
  Paperclip,
  Plus,
  RotateCcw,
  Save,
  Search,
  Send,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  Users,
  Volume2,
  Wand2,
} from 'lucide-react';
import {
  FUNNEL_COLOR_PALETTE,
  HUMAN_PAUSE_OPTIONS,
  SUPPORTED_MODEL_CATALOG,
  SUPPORTED_TIMEZONES,
  parseImportedNumbers,
  validateCronExpression,
  validateFunnelStages,
  type AgentSandboxResult,
  type AgentTeamMember,
  type CustomFunnelStage,
  type GroupPostSchedule,
  type HumanPauseDuration,
  type TenantPlatformConfig,
} from '../../shared/agentPlatform';
import type { SynthesizeAgentResult } from '../../shared/agentCreator';
import {
  getTtsToneLabel,
  pickNextAvailableMascotPreset,
  resolveAgentMascot,
  resolveAgentVoiceProfile,
} from '../../shared/agentMascots';
import { AgentQuickCreator } from './AgentQuickCreator';
import { AgentSimpleMode } from './AgentSimpleMode';
import { AgentMascotCustomizerModal } from './AgentMascotCustomizerModal';
import {
  AgentMascot,
  AgentMascotPicker,
  MascotTeamCluster,
} from './BrandMascots';
import { StatusToggle } from './StatusToggle';
import { AgentPerformanceReportPanel } from './AgentPerformanceReportPanel';
import {
  DEFAULT_AGENT_SCHEDULE,
  formatScheduleSummaryPt,
  getAgentEffectiveStatus,
  getAgentVersionHistory,
  WEEKDAY_SHORT_PT,
} from '../../shared/agentVersioningAndSchedule';

import { restoreAgentVersionApi, type QuickCreateAgentPayload } from '../api';

interface AgentStudioViewProps {
  companyName: string;
  nicheId?: string;
  websiteUrl?: string;
  instagramHandle?: string;
  whatsappConnected?: boolean;
  whatsappQrDataUrl?: string | null;
  systemPrompt: string;
  platformConfig: TenantPlatformConfig;
  onSavePlatformConfig: (
    patch: Partial<TenantPlatformConfig> & { systemPrompt?: string },
  ) => Promise<void>;
  onQuickCreateAgent?: (
    payload: QuickCreateAgentPayload,
  ) => Promise<{ result: SynthesizeAgentResult; platformConfig: TenantPlatformConfig }>;
  onTestAgent: (payload: { message: string; systemPrompt?: string }) => Promise<AgentSandboxResult>;
  onAutoGenerateTeam: () => Promise<void>;
}

type StudioMode = 'simple_mode' | 'quick_creator' | 'agent_cards' | 'advanced_editor' | 'performance';
type StudioTab = 'rhythm' | 'prompt_models' | 'team' | 'funnel' | 'handoff' | 'filters_groups';

type ConversationPaceId =
  | 'muito_rapido'
  | 'rapido'
  | 'normal'
  | 'lento'
  | 'humanizado'
  | 'personalizado';

const PACE_OPTIONS: Array<{ id: ConversationPaceId; label: string; delaySec: number | null }> = [
  { id: 'muito_rapido', label: 'Muito rápido', delaySec: 0 },
  { id: 'rapido', label: 'Rápido', delaySec: 1 },
  { id: 'normal', label: 'Normal', delaySec: 3 },
  { id: 'lento', label: 'Lento', delaySec: 7 },
  { id: 'humanizado', label: 'Humanizado', delaySec: 5 },
  { id: 'personalizado', label: 'Personalizado', delaySec: null },
];

interface SandboxMessage {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  activeAgentName?: string;
  handoffTriggered?: boolean;
  handoffReason?: string;
  suggestedStage?: string;
  separatedLinks?: string[];
}

function derivePaceFromRuntime(
  pace: ConversationPaceId | undefined,
  delaySec: number,
): ConversationPaceId {
  if (pace) return pace;
  if (delaySec <= 0) return 'muito_rapido';
  if (delaySec === 1) return 'rapido';
  if (delaySec === 3) return 'normal';
  if (delaySec === 5) return 'humanizado';
  if (delaySec === 7) return 'lento';
  return 'personalizado';
}

export function AgentStudioView({
  companyName,
  nicheId,
  websiteUrl,
  instagramHandle,
  whatsappConnected,
  whatsappQrDataUrl,
  systemPrompt,
  platformConfig,
  onSavePlatformConfig,
  onQuickCreateAgent,
  onTestAgent,
  onAutoGenerateTeam,
}: AgentStudioViewProps) {
  const [studioMode, setStudioMode] = useState<StudioMode>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const modeParam = params.get('mode');
      if (modeParam === 'simple' || modeParam === 'simple-mode') return 'simple_mode';
      if (modeParam === 'quick') return 'quick_creator';
      if (modeParam === 'cards') return 'agent_cards';
    }
    return 'advanced_editor';
  });
  const [activeTab, setActiveTab] = useState<StudioTab>('rhythm');
  const [settingsSearch, setSettingsSearch] = useState('');
  const [draftPrompt, setDraftPrompt] = useState(systemPrompt);
  const [draftConfig, setDraftConfig] = useState<TenantPlatformConfig>(platformConfig);
  const [dirty, setDirty] = useState(false);
  const [changeCount, setChangeCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [generatingTeam, setGeneratingTeam] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Import/export numbers helper state
  const [importNumbersText, setImportNumbersText] = useState('');
  const [newMentionKeyword, setNewMentionKeyword] = useState('');
  const [newPost, setNewPost] = useState({
    groupName: '',
    groupJid: '',
    cronExpression: '0 9 * * 1-5',
    message: '',
  });

  // Live sandbox state
  const sandboxScrollRef = useRef<HTMLDivElement | null>(null);
  const sandboxInputRef = useRef<HTMLInputElement | null>(null);
  const pendingSandboxScrollRef = useRef(false);
  const [sandboxInput, setSandboxInput] = useState('');
  const [sandboxLoading, setSandboxLoading] = useState(false);
  const [mascotMood, setMascotMood] = useState<'happy' | 'thinking' | 'speaking' | 'alert'>('happy');
  const [sandboxMessages, setSandboxMessages] = useState<SandboxMessage[]>([]);
  const [customizingAgentId, setCustomizingAgentId] = useState<string | null>(null);
  const [customizerInitialTab, setCustomizerInitialTab] = useState<'visual' | 'voice'>('visual');
  const [agentCardSearch, setAgentCardSearch] = useState('');
  const [agentCardStatus, setAgentCardStatus] = useState<'todos' | 'ativos' | 'pausados'>('todos');
  const [confirmDeleteAgentId, setConfirmDeleteAgentId] = useState<string | null>(null);
  const [openHistoryAgentId, setOpenHistoryAgentId] = useState<string | null>(null);
  const [restoringAgentId, setRestoringAgentId] = useState<string | null>(null);
  const [perfRefreshKey, setPerfRefreshKey] = useState(0);

  useEffect(() => {
    const el = sandboxScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [sandboxMessages, sandboxLoading]);

  useEffect(() => {
    if (studioMode !== 'advanced_editor' || !pendingSandboxScrollRef.current) return;
    pendingSandboxScrollRef.current = false;
    const sandboxEl = document.getElementById('live-agent-sandbox');
    sandboxEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    sandboxInputRef.current?.focus();
  }, [studioMode]);

  // Sync external state when not dirty
  useEffect(() => {
    if (!dirty) {
      setDraftPrompt(systemPrompt);
      setDraftConfig(platformConfig);
    }
  }, [systemPrompt, platformConfig, dirty]);

  const updateDraft = (updater: (prev: TenantPlatformConfig) => TenantPlatformConfig) => {
    setDraftConfig((prev) => updater(prev));
    setDirty(true);
    setChangeCount((c) => c + 1);
    setFeedback(null);
  };

  const handleDiscardChanges = () => {
    setDraftPrompt(systemPrompt);
    setDraftConfig(platformConfig);
    setDirty(false);
    setChangeCount(0);
    setFeedback(null);
  };

  const entryAgent = useMemo(
    () => draftConfig.agentTeam.find((a) => a.isEntryAgent) ?? draftConfig.agentTeam[0],
    [draftConfig.agentTeam],
  );
  const filteredAgentTeam = useMemo(() => {
    const q = agentCardSearch.trim().toLowerCase();
    return draftConfig.agentTeam.filter((agent) => {
      if (agentCardStatus === 'ativos' && !agent.enabled) return false;
      if (agentCardStatus === 'pausados' && agent.enabled) return false;
      if (!q) return true;
      return (
        agent.name.toLowerCase().includes(q) ||
        agent.role.toLowerCase().includes(q) ||
        agent.objective.toLowerCase().includes(q)
      );
    });
  }, [draftConfig.agentTeam, agentCardSearch, agentCardStatus]);
  const entryAgentTitle = entryAgent
    ? entryAgent.name.includes(companyName)
      ? entryAgent.name
      : `${entryAgent.name} · ${companyName}`
    : `Bia da ${companyName}`;
  const currentPace = derivePaceFromRuntime(
    draftConfig.aiRuntime.conversationPace,
    draftConfig.aiRuntime.responseDelaySec,
  );

  const selectedModelMeta = useMemo(
    () =>
      SUPPORTED_MODEL_CATALOG.find((m) => m.id === draftConfig.aiRuntime.selectedModel) ??
      SUPPORTED_MODEL_CATALOG[0],
    [draftConfig.aiRuntime.selectedModel],
  );

  const handleSaveAll = async () => {
    const funnelValidation = validateFunnelStages(draftConfig.customFunnel);
    if (!funnelValidation.valid) {
      setFeedback({ type: 'err', text: funnelValidation.error });
      setActiveTab('funnel');
      return;
    }

    for (const post of draftConfig.groups.scheduledPosts) {
      if (!validateCronExpression(post.cronExpression)) {
        setFeedback({
          type: 'err',
          text: `Agendamento "${post.groupName}": expressão cron inválida (use 5 campos, ex: 0 9 * * 1-5).`,
        });
        setActiveTab('filters_groups');
        return;
      }
    }

    setSaving(true);
    setFeedback(null);
    try {
      await onSavePlatformConfig({
        systemPrompt: draftPrompt,
        aiRuntime: draftConfig.aiRuntime,
        agentTeam: draftConfig.agentTeam,
        customFunnel: draftConfig.customFunnel,
        handoff: draftConfig.handoff,
        numberFilters: draftConfig.numberFilters,
        groups: draftConfig.groups,
      });
      setDirty(false);
      setChangeCount(0);
      setFeedback({ type: 'ok', text: 'Configurações do agente, ritmo, equipe e funil salvas com sucesso.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao salvar alterações.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAgentCardEnabled = async (agentId: string, nextEnabled: boolean) => {
    const prevTeam = draftConfig.agentTeam;
    const nextTeam = prevTeam.map((a) =>
      a.id === agentId ? { ...a, enabled: nextEnabled } : a,
    );
    const targetName = prevTeam.find((a) => a.id === agentId)?.name || 'Agente';
    setDraftConfig((prev) => ({ ...prev, agentTeam: nextTeam }));
    setFeedback(null);
    try {
      await onSavePlatformConfig({ agentTeam: nextTeam });
      setFeedback({
        type: 'ok',
        text: nextEnabled ? `Agente "${targetName}" ativado.` : `Agente "${targetName}" pausado.`,
      });
    } catch (err) {
      setDraftConfig((prev) => ({ ...prev, agentTeam: prevTeam }));
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao atualizar status do agente.',
      });
    }
  };

  const handleRestoreAgentVersion = async (agentId: string, versionId?: string) => {
    setRestoringAgentId(agentId);
    setFeedback(null);
    try {
      const res = await restoreAgentVersionApi(agentId, versionId);
      setDraftConfig(res.platformConfig);
      setDirty(false);
      setChangeCount(0);
      setPerfRefreshKey((k) => k + 1);
      const targetName =
        res.platformConfig.agentTeam.find((a) => a.id === agentId)?.name || 'Agente';
      setFeedback({
        type: 'ok',
        text: `Versão anterior de "${targetName}" restaurada com sucesso.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível restaurar versão anterior.',
      });
    } finally {
      setRestoringAgentId(null);
    }
  };

  const handleActivateQuickAgent = async (result: SynthesizeAgentResult) => {
    const updatedConfig: TenantPlatformConfig = {
      ...draftConfig,
      ...result.platformConfigPatch,
      agentTeam: result.platformConfigPatch.agentTeam || draftConfig.agentTeam,
      aiRuntime: result.platformConfigPatch.aiRuntime || draftConfig.aiRuntime,
      calendar: result.platformConfigPatch.calendar || draftConfig.calendar,
    };

    try {
      await onSavePlatformConfig({
        systemPrompt: result.newAgentMember.isEntryAgent ? result.systemPrompt : undefined,
        aiRuntime: updatedConfig.aiRuntime,
        agentTeam: updatedConfig.agentTeam,
        calendar: updatedConfig.calendar,
      });
      if (result.newAgentMember.isEntryAgent) {
        setDraftPrompt(result.systemPrompt);
      }
      setDraftConfig(updatedConfig);
      setDirty(false);
      setFeedback({
        type: 'ok',
        text: `Agente "${result.newAgentMember.name}" criado, conectado às fontes da empresa e ativado em menos de 2 minutos!`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao ativar o agente no servidor.',
      });
      throw err;
    }
  };

  const handleSendSandbox = async (presetText?: string) => {
    const text = (presetText ?? sandboxInput).trim();
    if (!text || sandboxLoading) return;
    setSandboxInput('');
    setSandboxMessages((prev) => [
      ...prev,
      { id: `u_${Date.now()}`, sender: 'user', text },
    ]);
    setSandboxLoading(true);
    setMascotMood('thinking');
    try {
      const res = await onTestAgent({ message: text, systemPrompt: draftPrompt });
      setMascotMood(res.mascotMood);
      setSandboxMessages((prev) => [
        ...prev,
        {
          id: `b_${Date.now()}`,
          sender: 'bot',
          text: res.reply,
          activeAgentName: res.activeAgentName,
          handoffTriggered: res.handoffTriggered,
          handoffReason: res.handoffReason,
          suggestedStage: res.suggestedStage,
          separatedLinks: res.separatedLinks,
        },
      ]);
    } catch (err) {
      setMascotMood('alert');
      setSandboxMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          sender: 'bot',
          text: err instanceof Error ? err.message : 'Erro ao executar o teste ao vivo.',
          handoffTriggered: true,
        },
      ]);
    } finally {
      setSandboxLoading(false);
    }
  };

  const handleAutoTeam = async () => {
    setGeneratingTeam(true);
    setFeedback(null);
    try {
      await onAutoGenerateTeam();
      setDirty(false);
      setFeedback({
        type: 'ok',
        text: 'Equipe de agentes montada automaticamente com IA para o seu segmento.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível montar a equipe.',
      });
    } finally {
      setGeneratingTeam(false);
    }
  };

  const handleAddTeamMember = () => {
    const nextMascot = pickNextAvailableMascotPreset(
      draftConfig.agentTeam,
      `agent-${draftConfig.agentTeam.length + 1}`,
    );
    const newMember: AgentTeamMember = {
      id: `agent_${Date.now()}`,
      name: `Novo Especialista ${draftConfig.agentTeam.length + 1}`,
      role: 'Atendimento Especializado',
      objective: 'Responder dúvidas específicas e conduzir o cliente para o próximo passo.',
      prompt: `Você é um especialista da ${companyName}. Responda de forma objetiva e clara.`,
      handoffTriggers: ['duvida', 'especialista'],
      isEntryAgent: draftConfig.agentTeam.length === 0,
      enabled: true,
      mascotId: nextMascot.id,
      mascotFaceSpec: nextMascot.faceSpec,
    };
    updateDraft((prev) => ({ ...prev, agentTeam: [...prev.agentTeam, newMember] }));
  };

  const handleAddFunnelStage = () => {
    if (draftConfig.customFunnel.length >= 10) return;
    const color = FUNNEL_COLOR_PALETTE[draftConfig.customFunnel.length % FUNNEL_COLOR_PALETTE.length].hex;
    const stage: CustomFunnelStage = {
      id: `etapa_${Date.now()}`,
      name: `Etapa ${draftConfig.customFunnel.length + 1}`,
      color,
      aiHint: 'Mover quando o cliente atingir este marco no atendimento.',
      order: draftConfig.customFunnel.length,
    };
    updateDraft((prev) => ({ ...prev, customFunnel: [...prev.customFunnel, stage] }));
  };

  const handleMoveStage = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= draftConfig.customFunnel.length) return;
    updateDraft((prev) => {
      const copy = [...prev.customFunnel];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return {
        ...prev,
        customFunnel: copy.map((s, idx) => ({ ...s, order: idx })),
      };
    });
  };

  const handleImportNumbers = (target: 'onlyRespondList' | 'neverRespondList') => {
    const parsed = parseImportedNumbers(importNumbersText);
    if (parsed.length === 0) return;
    updateDraft((prev) => ({
      ...prev,
      numberFilters: {
        ...prev.numberFilters,
        [target]: Array.from(new Set([...prev.numberFilters[target], ...parsed])),
      },
    }));
    setImportNumbersText('');
    setFeedback({ type: 'ok', text: `${parsed.length} número(s) importado(s) com sucesso.` });
  };

  const handleExportNumbers = (target: 'onlyRespondList' | 'neverRespondList') => {
    const list = draftConfig.numberFilters[target];
    const blob = new Blob([list.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = target === 'onlyRespondList' ? 'numeros-somente-responder.txt' : 'numeros-nunca-responder.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleAddScheduledPost = () => {
    if (!newPost.groupName.trim() || !newPost.message.trim()) {
      setFeedback({ type: 'err', text: 'Informe o nome do grupo e a mensagem programada.' });
      return;
    }
    if (!validateCronExpression(newPost.cronExpression)) {
      setFeedback({
        type: 'err',
        text: 'Expressão cron inválida (use 5 campos padrão, ex: 0 9 * * 1-5).',
      });
      return;
    }
    const item: GroupPostSchedule = {
      id: `grp_${Date.now()}`,
      groupName: newPost.groupName.trim(),
      groupJid: newPost.groupJid.trim() || `${Date.now()}@g.us`,
      message: newPost.message.trim(),
      cronExpression: newPost.cronExpression.trim(),
      enabled: true,
    };
    updateDraft((prev) => ({
      ...prev,
      groups: {
        ...prev.groups,
        scheduledPosts: [...prev.groups.scheduledPosts, item],
      },
    }));
    setNewPost({ groupName: '', groupJid: '', cronExpression: '0 9 * * 1-5', message: '' });
  };

  const editorNavItems: Array<{
    id: StudioTab;
    label: string;
    subtitle: string;
    icon: typeof Bot;
    subLinks?: string[];
  }> = [
    {
      id: 'prompt_models',
      label: 'Instruções',
      subtitle: 'Nome, modelo e o que ele fala',
      icon: Bot,
    },
    {
      id: 'rhythm',
      label: 'Ritmo da conversa',
      subtitle: 'Tempo e jeito de mandar',
      icon: Clock,
      subLinks: ['Tempo para responder', 'Como as mensagens saem'],
    },
    {
      id: 'handoff',
      label: 'Quando você assume',
      subtitle: 'Pausa da IA e avisos pra você',
      icon: BellRing,
    },
    {
      id: 'team',
      label: 'Equipe de agentes',
      subtitle: 'Especialistas no mesmo número',
      icon: Users,
    },
    {
      id: 'funnel',
      label: 'Vendas e funil',
      subtitle: 'Etapas automáticas (2–10)',
      icon: GitBranch,
    },
    {
      id: 'filters_groups',
      label: 'Filtros e grupos',
      subtitle: 'Números, fuso e agendamentos',
      icon: Filter,
    },
  ];

  const filteredEditorNav = useMemo(() => {
    const q = settingsSearch.trim().toLowerCase();
    if (!q) return editorNavItems;
    return editorNavItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.subLinks?.some((s) => s.toLowerCase().includes(q)),
    );
  }, [settingsSearch]);

  const openLiveTestSandbox = (msg?: string) => {
    if (msg) {
      void handleSendSandbox(msg);
    }
    if (studioMode === 'advanced_editor') {
      const sandboxEl = document.getElementById('live-agent-sandbox');
      sandboxEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      sandboxInputRef.current?.focus();
      return;
    }
    pendingSandboxScrollRef.current = true;
    setStudioMode('advanced_editor');
  };

  const sandboxMascotStatus =
    mascotMood === 'thinking'
      ? 'digitando'
      : mascotMood === 'alert'
        ? 'pausado'
        : 'respondendo';

  return (
    <div className="space-y-5">
      {/* Compact Header + Mode Switcher + MascotCluster */}
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <MascotTeamCluster
              agents={draftConfig.agentTeam}
              size={34}
              maxVisible={4}
              className="hidden sm:inline-flex shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                Agentes &amp; Estúdio IA
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Configure o ritmo das mensagens, teste ao vivo ou crie um agente em &lt; 2 min.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveAll()}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Salvando...' : 'Salvar'}
          </button>
        </div>

        <div className="flex items-center min-w-0 max-w-full">
          {/* Mode Switcher */}
          <div
            role="tablist"
            aria-label="Modos do Estúdio de Agentes"
            className="flex flex-wrap items-center gap-1 rounded-xl bg-white dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-700 shadow-xs max-w-full"
          >
            <button
              type="button"
              role="tab"
              aria-selected={studioMode === 'advanced_editor'}
              data-testid="studio-mode-advanced-editor"
              onClick={() => setStudioMode('advanced_editor')}
              className={`inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                studioMode === 'advanced_editor'
                  ? 'bg-[#00bc7d] text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              Editar Agente
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={studioMode === 'simple_mode'}
              data-testid="studio-mode-simple"
              onClick={() => setStudioMode('simple_mode')}
              className={`inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                studioMode === 'simple_mode'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Wand2 className="w-3.5 h-3.5 shrink-0" />
              Modo Simples
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={studioMode === 'quick_creator'}
              data-testid="studio-mode-quick-creator"
              onClick={() => setStudioMode('quick_creator')}
              className={`inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                studioMode === 'quick_creator'
                  ? 'bg-slate-900 dark:bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              Criar Agente (&lt; 2 min)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={studioMode === 'agent_cards'}
              data-testid="studio-mode-agent-cards"
              onClick={() => setStudioMode('agent_cards')}
              className={`inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                studioMode === 'agent_cards'
                  ? 'bg-slate-900 dark:bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Bot className="w-3.5 h-3.5 shrink-0" />
              Meus Agentes ({draftConfig.agentTeam.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={studioMode === 'performance'}
              data-testid="studio-mode-performance"
              onClick={() => {
                setPerfRefreshKey((k) => k + 1);
                setStudioMode('performance');
              }}
              className={`inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                studioMode === 'performance'
                  ? 'bg-slate-900 dark:bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 shrink-0" />
              Desempenho
            </button>
          </div>
        </div>
      </header>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`px-4 py-2.5 rounded-lg border text-xs font-medium flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
          }`}
        >
          {feedback.type === 'ok' ? (
            <Check className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* MODE: Performance Report */}
      {studioMode === 'performance' && (
        <AgentPerformanceReportPanel refreshKey={perfRefreshKey} />
      )}

      {/* MODE 0: Simple Mode (exact frame-by-frame flow from online-demo.mp4) */}
      {studioMode === 'simple_mode' && (
        <AgentSimpleMode
          companyName={companyName}
          nicheId={nicheId}
          whatsappConnected={whatsappConnected}
          whatsappQrDataUrl={whatsappQrDataUrl}
          platformConfig={draftConfig}
          onActivateAgent={async (result) => {
            await handleActivateQuickAgent(result);
          }}
          onQuickCreateAgent={
            onQuickCreateAgent
              ? async (payload) => {
                  try {
                    const response = await onQuickCreateAgent(payload);
                    if (response.result.newAgentMember.isEntryAgent) {
                      setDraftPrompt(response.result.systemPrompt);
                    }
                    setDraftConfig(response.platformConfig);
                    setDirty(false);
                    setFeedback({
                      type: 'ok',
                      text: `Agente "${response.result.newAgentMember.name}" criado e ativado no Modo Simples!`,
                    });
                    return response.result;
                  } catch (err) {
                    setFeedback({
                      type: 'err',
                      text:
                        err instanceof Error
                          ? err.message
                          : 'Falha ao criar o agente no servidor.',
                    });
                    throw err;
                  }
                }
              : undefined
          }
          onSwitchToAdvanced={() => setStudioMode('quick_creator')}
          onSwitchToCardsView={() => setStudioMode('agent_cards')}
          onOpenLiveTest={(msg) => openLiveTestSandbox(msg)}
        />
      )}

      {/* MODE 1: Conversational Agent Creator (< 2 min) from online-demo.mp4 */}
      {studioMode === 'quick_creator' && (
        <AgentQuickCreator
          companyName={companyName}
          nicheId={nicheId}
          initialWebsiteUrl={websiteUrl}
          initialInstagram={instagramHandle}
          whatsappConnected={whatsappConnected}
          whatsappQrDataUrl={whatsappQrDataUrl}
          platformConfig={draftConfig}
          onActivateAgent={async (result) => {
            await handleActivateQuickAgent(result);
          }}
          onQuickCreateAgent={
            onQuickCreateAgent
              ? async (payload) => {
                  try {
                    const response = await onQuickCreateAgent(payload);
                    if (response.result.newAgentMember.isEntryAgent) {
                      setDraftPrompt(response.result.systemPrompt);
                    }
                    setDraftConfig(response.platformConfig);
                    setDirty(false);
                    setFeedback({
                      type: 'ok',
                      text: `Agente "${response.result.newAgentMember.name}" criado e ativado com sucesso!`,
                    });
                    return response.result;
                  } catch (err) {
                    setFeedback({
                      type: 'err',
                      text:
                        err instanceof Error
                          ? err.message
                          : 'Falha ao criar o agente no servidor.',
                    });
                    throw err;
                  }
                }
              : undefined
          }
          onOpenLiveTest={(msg) => openLiveTestSandbox(msg)}
          onSwitchToCardsView={() => setStudioMode('agent_cards')}
        />
      )}

      {/* MODE 2: Meus Agentes (Visual Cards Grid) */}
      {studioMode === 'agent_cards' && (
        <section
          data-testid="agent-cards-grid-section"
          className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Agentes de IA</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Gerencie seus agentes ativos, edite o prompt ou crie um novo agente conversando com IA.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={agentCardSearch}
                  onChange={(e) => setAgentCardSearch(e.target.value)}
                  placeholder="Buscar agente..."
                  className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 w-44"
                />
              </div>
              <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-xl">
                {(
                  [
                    { key: 'todos', label: 'Todos' },
                    { key: 'ativos', label: 'Ativos' },
                    { key: 'pausados', label: 'Pausados' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setAgentCardStatus(st.key)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      agentCardStatus === st.key
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setStudioMode('advanced_editor');
                  setActiveTab('team');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Roteamento da Equipe</span>
              </button>
              <button
                type="button"
                onClick={() => setStudioMode('quick_creator')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00bc7d] hover:bg-[#00a870] text-xs font-bold text-white shadow-sm transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Agente (&lt; 2 min)</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredAgentTeam.length === 0 ? (
              <div className="col-span-full rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Nenhum agente encontrado para o filtro atual.
              </div>
            ) : filteredAgentTeam.map((agent, index) => {
              const mascotPreset = resolveAgentMascot(agent, index);
              const voiceProfile = resolveAgentVoiceProfile(agent, index);
              const otherUsedIds = draftConfig.agentTeam
                .filter((a) => a.id !== agent.id)
                .map((a, idx) => resolveAgentMascot(a, idx).id);

              return (
                <div
                  key={agent.id}
                  data-testid={`agent-card-${index}`}
                  data-mascot-id={mascotPreset.id}
                  className={`rounded-2xl border p-4 flex flex-col justify-between transition shadow-sm ${
                    !agent.enabled
                      ? 'border-slate-200 dark:border-slate-700/70 bg-slate-50/70 dark:bg-slate-900/60 opacity-80'
                      : agent.isEntryAgent
                        ? 'border-emerald-400 dark:border-emerald-600 bg-emerald-50/15 dark:bg-emerald-950/25'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="h-12 w-12 rounded-2xl flex items-center justify-center shrink-0 border"
                          style={{
                            backgroundColor: mascotPreset.softBgHex,
                            borderColor: mascotPreset.borderHex,
                          }}
                        >
                          <AgentMascot
                            agent={agent}
                            fallbackIndex={index}
                            size={44}
                            status={agent.enabled ? 'respondendo' : 'semnumero'}
                          />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {agent.name}
                          </h3>
                          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                            {agent.role}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
                            <span
                              className="font-semibold"
                              style={{ color: mascotPreset.textHex }}
                            >
                              {mascotPreset.name}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{agent.enabled ? 'Ativo' : 'Pausado'}</span>
                            {agent.isEntryAgent && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold text-emerald-700 dark:text-emerald-400">Principal</span>
                              </>
                            )}
                          </p>
                        </div>
                      </div>
                      <StatusToggle
                        size="sm"
                        testId={`agent-card-toggle-${index}`}
                        checked={agent.enabled}
                        label={agent.enabled ? `Desativar agente ${agent.name}` : `Ativar agente ${agent.name}`}
                        onChange={(next) => void handleToggleAgentCardEnabled(agent.id, next)}
                      />
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 mb-3">
                      {agent.objective}
                    </p>

                    <div className="mb-3 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Mascote · {mascotPreset.colorLabel}
                        </span>
                        <button
                          type="button"
                          data-testid={`customize-mascot-card-btn-${index}`}
                          onClick={() => {
                            setCustomizerInitialTab('visual');
                            setCustomizingAgentId(agent.id);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-900 dark:hover:text-emerald-300 cursor-pointer"
                        >
                          <Palette className="w-3 h-3" />
                          Personalizar
                        </button>
                      </div>
                      <button
                        type="button"
                        data-testid={`customize-voice-card-btn-${index}`}
                        onClick={() => {
                          setCustomizerInitialTab('voice');
                          setCustomizingAgentId(agent.id);
                        }}
                        className="mb-2 w-full inline-flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 hover:border-emerald-500/60 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30 text-[11px] text-slate-700 dark:text-slate-200 transition cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1.5 font-semibold truncate">
                          <Volume2 className="w-3 h-3 text-emerald-700 dark:text-emerald-400 shrink-0" />
                          {voiceProfile.ttsVoice} · {getTtsToneLabel(voiceProfile.speechTone)} · {voiceProfile.ttsSpeed.toFixed(2)}x
                        </span>
                        <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                          Ajustar
                        </span>
                      </button>
                      <AgentMascotPicker
                        selectedMascotId={mascotPreset.id}
                        usedMascotIds={otherUsedIds}
                        compact={true}
                        ariaPrefix={`Trocar mascote de ${agent.name} para`}
                        onSelect={(preset) =>
                          updateDraft((prev) => ({
                            ...prev,
                            agentTeam: prev.agentTeam.map((a) =>
                              a.id === agent.id
                                ? { ...a, mascotId: preset.id, mascotFaceSpec: preset.faceSpec }
                                : a,
                            ),
                          }))
                        }
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                      <span>ZapSaaSPro IA</span>
                      <span aria-hidden="true">·</span>
                      <span>WhatsApp 24/7</span>
                      {draftConfig.calendar?.connected && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Google Calendar</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setStudioMode('advanced_editor');
                        setActiveTab(agent.isEntryAgent ? 'prompt_models' : 'team');
                      }}
                      className="flex-1 py-1.5 px-3 rounded-lg bg-[#00bc7d]/15 hover:bg-[#00bc7d]/25 text-emerald-900 dark:text-emerald-300 font-semibold text-xs transition cursor-pointer"
                    >
                      Editar Agente
                    </button>
                    <button
                      type="button"
                      onClick={() => openLiveTestSandbox(`Olá, gostaria de falar com ${agent.name}`)}
                      className="py-1.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-xs transition cursor-pointer"
                    >
                      Testar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Agent Editor Shell: visible only on the "Editar Agente" tab */}
      {studioMode === 'advanced_editor' && (
      <section
        id="live-agent-sandbox"
        className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden"
      >
        {/* Top Agent Identity Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-3 min-w-0">
            <AgentMascot
              agent={entryAgent}
              fallbackIndex={0}
              size={42}
              status={sandboxMascotStatus}
              className="shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white truncate">
                {entryAgentTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Atende no número {companyName}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-mono text-slate-600 dark:text-slate-300">
              {draftConfig.aiRuntime.selectedModel}
            </span>
            <button
              type="button"
              onClick={() => sandboxInputRef.current?.focus()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#00bc7d]/40 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/50 px-3.5 py-1.5 text-xs font-semibold text-[#009966] dark:text-emerald-400 transition-colors cursor-pointer"
            >
              Testar
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 items-start">
          {/* Left Vertical Settings Navigation */}
          <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 p-3.5 space-y-3 bg-white dark:bg-slate-900">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={settingsSearch}
                onChange={(e) => setSettingsSearch(e.target.value)}
                placeholder="Procurar ajuste"
                aria-label="Procurar ajuste do agente"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 pl-8 pr-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#00bc7d] focus:bg-white dark:focus:bg-slate-950 transition-colors"
              />
            </div>

            <nav aria-label="Assuntos do editor de agente" className="space-y-1">
              {filteredEditorNav.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <div key={item.id}>
                    <button
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`relative w-full flex items-start gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-50/90 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-100'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#00bc7d]"
                        />
                      )}
                      <Icon
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          active ? 'text-[#009966] dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'
                        }`}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-[13px] font-semibold leading-tight">
                          <span className="truncate">{item.label}</span>
                          {item.id === 'rhythm' && (
                            <span className="h-1.5 w-1.5 rounded-full bg-[#00bc7d] shrink-0" />
                          )}
                        </span>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                          {item.subtitle}
                        </span>
                      </span>
                    </button>
                    {active && item.subLinks && (
                      <div className="ml-6 mt-1 mb-1 pl-3 border-l border-slate-200 dark:border-slate-700 space-y-1">
                        {item.subLinks.map((sub) => (
                          <div
                            key={sub}
                            className="py-1 text-[11px] font-medium text-slate-600 dark:text-slate-400"
                          >
                            {sub}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
          </aside>

          {/* Center Settings Canvas */}
          <div className="lg:col-span-5 p-4 sm:p-5 space-y-4 bg-[#f8fafc]/70 dark:bg-slate-950/60 min-h-[540px]">
            {activeTab === 'rhythm' && (
              <div className="space-y-4" data-testid="agent-rhythm-section">
                {/* Velocidade + Delay Card */}
                <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">Velocidade</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Escolha o tempo de resposta natural do agente no WhatsApp.
                    </p>
                  </div>

                  <div className="space-y-2.5" role="radiogroup" aria-label="Velocidade da conversa">
                    {PACE_OPTIONS.map((opt) => {
                      const selected = currentPace === opt.id;
                      return (
                        <label
                          key={opt.id}
                          className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer select-none"
                        >
                          <input
                            type="radio"
                            name="conversation-pace"
                            checked={selected}
                            onChange={() =>
                              updateDraft((prev) => ({
                                ...prev,
                                aiRuntime: {
                                  ...prev.aiRuntime,
                                  conversationPace: opt.id,
                                  responseDelaySec:
                                    opt.delaySec !== null
                                      ? opt.delaySec
                                      : prev.aiRuntime.responseDelaySec,
                                },
                              }))
                            }
                            className="h-4 w-4 accent-[#009966] cursor-pointer"
                          />
                          <span className={selected ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-700 dark:text-slate-300'}>
                            {opt.label}
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  <div className="pt-2 space-y-1.5">
                    <label
                      htmlFor="rhythm-delay-sec"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Esperar antes de responder (segundos)
                    </label>
                    <input
                      id="rhythm-delay-sec"
                      type="number"
                      min={0}
                      max={30}
                      value={draftConfig.aiRuntime.responseDelaySec}
                      onChange={(e) => {
                        const val = Math.max(0, Math.min(30, Number(e.target.value) || 0));
                        updateDraft((prev) => ({
                          ...prev,
                          aiRuntime: {
                            ...prev.aiRuntime,
                            conversationPace: 'personalizado',
                            responseDelaySec: val,
                          },
                        }));
                      }}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#00bc7d]"
                    />
                  </div>
                </div>

                {/* Como as mensagens saem Card */}
                <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">Como as mensagens saem</h3>
                    <span className="h-2 w-2 rounded-full bg-[#00bc7d]" />
                  </div>

                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2.5 text-xs sm:text-[13px] font-medium text-slate-700 dark:text-slate-300">
                        <MessageSquare className="w-4 h-4 text-[#009966] dark:text-emerald-400 shrink-0" />
                        <span>Enviar resposta em uma mensagem</span>
                      </span>
                      <StatusToggle
                        label="Enviar resposta em uma mensagem"
                        checked={draftConfig.aiRuntime.singleMessageMode}
                        onChange={(next) =>
                          updateDraft((prev) => ({
                            ...prev,
                            aiRuntime: { ...prev.aiRuntime, singleMessageMode: next },
                          }))
                        }
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2.5 text-xs sm:text-[13px] font-medium text-slate-700 dark:text-slate-300">
                        <UserCheck className="w-4 h-4 text-[#009966] dark:text-emerald-400 shrink-0" />
                        <span>Incluir nome do contato na resposta</span>
                      </span>
                      <StatusToggle
                        label="Incluir nome do contato na resposta"
                        checked={draftConfig.aiRuntime.includeContactName}
                        onChange={(next) =>
                          updateDraft((prev) => ({
                            ...prev,
                            aiRuntime: { ...prev.aiRuntime, includeContactName: next },
                          }))
                        }
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2.5 text-xs sm:text-[13px] font-medium text-slate-700 dark:text-slate-300">
                        <Ban className="w-4 h-4 text-[#009966] dark:text-emerald-400 shrink-0" />
                        <span>Cancelar resposta ao receber nova mensagem</span>
                      </span>
                      <StatusToggle
                        label="Cancelar resposta ao receber nova mensagem"
                        checked={draftConfig.aiRuntime.cancelOnNewMessage}
                        onChange={(next) =>
                          updateDraft((prev) => ({
                            ...prev,
                            aiRuntime: { ...prev.aiRuntime, cancelOnNewMessage: next },
                          }))
                        }
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2.5 text-xs sm:text-[13px] font-medium text-slate-700 dark:text-slate-300">
                        <Link2 className="w-4 h-4 text-[#009966] dark:text-emerald-400 shrink-0" />
                        <span>Enviar links sem o cartão de pré-visualização</span>
                      </span>
                      <StatusToggle
                        label="Enviar links sem o cartão de pré-visualização"
                        checked={
                          draftConfig.aiRuntime.disableLinkPreview ??
                          draftConfig.aiRuntime.separateLinksFromAudio
                        }
                        onChange={(next) =>
                          updateDraft((prev) => ({
                            ...prev,
                            aiRuntime: {
                              ...prev.aiRuntime,
                              disableLinkPreview: next,
                              separateLinksFromAudio: next,
                            },
                          }))
                        }
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'prompt_models' && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-5">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="agent-system-prompt" className="block text-sm font-semibold text-slate-900 dark:text-white">
                      Instruções Principais (Prompt do Agente)
                    </label>
                    <StatusToggle
                      size="sm"
                      testId="main-system-prompt-toggle"
                      checked={draftConfig.aiRuntime.systemPromptEnabled !== false}
                      label={
                        draftConfig.aiRuntime.systemPromptEnabled !== false
                          ? 'Desativar instrução principal'
                          : 'Ativar instrução principal'
                      }
                      showStateText
                      activeText="Instrução ativa"
                      inactiveText="Desativada"
                      onChange={(next) =>
                        updateDraft((prev) => ({
                          ...prev,
                          aiRuntime: { ...prev.aiRuntime, systemPromptEnabled: next },
                        }))
                      }
                    />
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Define a personalidade, tom de voz, política de descontos e objetivos do atendimento para {companyName}.
                  </p>
                  <textarea
                    id="agent-system-prompt"
                    rows={5}
                    value={draftPrompt}
                    onChange={(e) => {
                      setDraftPrompt(e.target.value);
                      setDirty(true);
                      setChangeCount((c) => c + 1);
                    }}
                    className={`w-full px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 transition-opacity ${
                      draftConfig.aiRuntime.systemPromptEnabled === false ? 'opacity-55' : ''
                    }`}
                  />
                </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <label htmlFor="ai-model-select" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Modelo de IA Principal
                  </label>
                  <select
                    id="ai-model-select"
                    value={draftConfig.aiRuntime.selectedModel}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        aiRuntime: { ...prev.aiRuntime, selectedModel: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {SUPPORTED_MODEL_CATALOG.map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="ai-timezone-select" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Fuso Horário do Agente (33 fusos)
                  </label>
                  <select
                    id="ai-timezone-select"
                    value={draftConfig.aiRuntime.timezone}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        aiRuntime: { ...prev.aiRuntime, timezone: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  >
                    {SUPPORTED_TIMEZONES.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Provider-specific reasoning & verbosity controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
                {selectedModelMeta.provider === 'openai' ? (
                  <>
                    <div>
                      <label htmlFor="gpt-verbosity" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Verbosidade (GPT-5 / 5.1 / 5.4)
                      </label>
                      <select
                        id="gpt-verbosity"
                        value={draftConfig.aiRuntime.gptVerbosity}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            aiRuntime: {
                              ...prev.aiRuntime,
                              gptVerbosity: e.target.value as 'low' | 'medium' | 'high',
                            },
                          }))
                        }
                        className="w-full px-3 py-2 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
                      >
                        <option value="low">Baixa (respostas curtas)</option>
                        <option value="medium">Média (equilibrada)</option>
                        <option value="high">Alta (detalhada)</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="gpt-reasoning" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Esforço de Raciocínio (Reasoning)
                      </label>
                      <select
                        id="gpt-reasoning"
                        value={draftConfig.aiRuntime.gptReasoning}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            aiRuntime: {
                              ...prev.aiRuntime,
                              gptReasoning: e.target.value as 'none' | 'minimal' | 'medium' | 'high',
                            },
                          }))
                        }
                        className="w-full px-3 py-2 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
                      >
                        <option value="none">Nenhum (latência mínima)</option>
                        <option value="minimal">Mínimo</option>
                        <option value="medium">Médio</option>
                        <option value="high">Alto (negociação complexa)</option>
                      </select>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label htmlFor="gemini-thinking" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Nível de Pensamento (Gemini Thinking)
                      </label>
                      <select
                        id="gemini-thinking"
                        value={draftConfig.aiRuntime.geminiThinkingLevel}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            aiRuntime: {
                              ...prev.aiRuntime,
                              geminiThinkingLevel: e.target.value as 'minimal' | 'low' | 'medium' | 'high',
                            },
                          }))
                        }
                        className="w-full px-3 py-2 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
                      >
                        <option value="minimal">Mínimo</option>
                        <option value="low">Baixo</option>
                        <option value="medium">Médio</option>
                        <option value="high">Alto</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="gemini-media-res" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Resolução de Mídia (Imagens / PDFs)
                      </label>
                      <select
                        id="gemini-media-res"
                        value={draftConfig.aiRuntime.geminiMediaResolution}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            aiRuntime: {
                              ...prev.aiRuntime,
                              geminiMediaResolution: e.target.value as 'low' | 'medium' | 'high',
                            },
                          }))
                        }
                        className="w-full px-3 py-2 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
                      >
                        <option value="low">Baixa (economia de tokens)</option>
                        <option value="medium">Média (padrão)</option>
                        <option value="high">Alta (documentos e comprovantes)</option>
                      </select>
                    </div>
                  </>
                )}
              </div>

              {/* Runtime toggles */}
              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Comportamento no WhatsApp & Ferramentas Nativas
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(
                    [
                      ['enableWebSearch', 'Pesquisa na Web (Web Search)', 'Consulta dados atualizados na internet'],
                      ['enableFileSearch', 'Busca em Arquivos (File Search)', 'Lê PDFs, tabelas e manuais do tenant'],
                      ['audioAsTool', 'Áudio como Ferramenta', 'IA decide quando responder em voz'],
                      ['separateLinksFromAudio', 'Separar Links do Áudio', 'Envia URLs em texto limpo separado'],
                      ['cancelOnNewMessage', 'Cancelar ao Receber Nova Msg', 'Interrompe geração se o cliente continuar digitando'],
                      ['singleMessageMode', 'Modo Mensagem Única', 'Agrupa resposta em um único balão'],
                      ['markMessagesAsRead', 'Marcar como Lida', 'Envia confirmação de leitura (ticks azuis)'],
                      ['includeContactName', 'Usar Nome do Contato', 'Personaliza saudações com o nome do WhatsApp'],
                    ] as const
                  ).map(([field, title, desc]) => (
                    <label
                      key={field}
                      className="flex items-start gap-2.5 p-3 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    >
                      <input
                        type="checkbox"
                        checked={draftConfig.aiRuntime[field]}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            aiRuntime: { ...prev.aiRuntime, [field]: e.target.checked },
                          }))
                        }
                        className="mt-0.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-600"
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100">{title}</span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">{desc}</span>
                      </span>
                    </label>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-2">
                  <label htmlFor="delay-sec" className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                    Atraso natural antes de responder (segundos)
                  </label>
                  <input
                    id="delay-sec"
                    type="number"
                    min={0}
                    max={30}
                    value={draftConfig.aiRuntime.responseDelaySec}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        aiRuntime: {
                          ...prev.aiRuntime,
                          responseDelaySec: Math.max(0, Math.min(30, Number(e.target.value) || 0)),
                        },
                      }))
                    }
                    className="w-20 px-2.5 py-1.5 text-xs font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
              </div>
            </section>
          )}

          {activeTab === 'team' && (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Equipe de Agentes no Mesmo Número
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Um agente recebe o contato e transfere automaticamente para especialistas (Vendas, Suporte, Agenda) sem trocar de conversa.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={generatingTeam}
                    onClick={() => void handleAutoTeam()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 border border-emerald-200 dark:border-emerald-800 rounded-lg cursor-pointer disabled:opacity-60"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {generatingTeam ? 'Montando...' : 'Montar Equipe com IA'}
                  </button>
                  <button
                    type="button"
                    onClick={handleAddTeamMember}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Novo Agente
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                {draftConfig.agentTeam.map((member, memberIdx) => {
                  const memberMascot = resolveAgentMascot(member, memberIdx);
                  const otherUsedIds = draftConfig.agentTeam
                    .filter((a) => a.id !== member.id)
                    .map((a, idx) => resolveAgentMascot(a, idx).id);

                  return (
                  <div
                    key={member.id}
                    data-testid={`team-member-row-${memberIdx}`}
                    data-mascot-id={memberMascot.id}
                    className="border border-slate-200 dark:border-slate-700 rounded-lg p-4 space-y-3 bg-slate-50/50 dark:bg-slate-800/40"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <StatusToggle
                          size="sm"
                          testId={`team-member-toggle-${memberIdx}`}
                          checked={member.enabled}
                          label={member.enabled ? `Desativar ${member.name}` : `Ativar ${member.name}`}
                          onChange={(next) =>
                            updateDraft((prev) => ({
                              ...prev,
                              agentTeam: prev.agentTeam.map((a) =>
                                a.id === member.id ? { ...a, enabled: next } : a,
                              ),
                            }))
                          }
                        />
                        <div
                          className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border"
                          style={{
                            backgroundColor: memberMascot.softBgHex,
                            borderColor: memberMascot.borderHex,
                          }}
                        >
                          <AgentMascot
                            agent={member}
                            fallbackIndex={memberIdx}
                            size={36}
                            status={member.enabled ? 'respondendo' : 'pausado'}
                          />
                        </div>
                        <input
                          type="text"
                          value={member.name}
                          aria-label="Nome do agente"
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              agentTeam: prev.agentTeam.map((a) =>
                                a.id === member.id ? { ...a, name: e.target.value } : a,
                              ),
                            }))
                          }
                          className="px-2.5 py-1 text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                        />
                        <span
                          className="text-[11px] font-semibold"
                          style={{ color: memberMascot.textHex }}
                        >
                          {memberMascot.name}
                        </span>
                        {member.isEntryAgent && (
                          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            · Recepção Principal
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {!member.isEntryAgent && (
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft((prev) => ({
                                ...prev,
                                agentTeam: prev.agentTeam.map((a) => ({
                                  ...a,
                                  isEntryAgent: a.id === member.id,
                                })),
                              }))
                            }
                            className="text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline cursor-pointer"
                          >
                            Definir como entrada
                          </button>
                        )}
                        {draftConfig.agentTeam.length > 1 && (
                          confirmDeleteAgentId === member.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  updateDraft((prev) => {
                                    const remaining = prev.agentTeam.filter((a) => a.id !== member.id);
                                    const hasEntry = remaining.some((a) => a.isEntryAgent);
                                    return {
                                      ...prev,
                                      agentTeam:
                                        !hasEntry && remaining.length > 0
                                          ? remaining.map((a, idx) =>
                                              idx === 0 ? { ...a, isEntryAgent: true } : a,
                                            )
                                          : remaining,
                                    };
                                  });
                                  setConfirmDeleteAgentId(null);
                                }}
                                className="px-2 py-1 rounded-md bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteAgentId(null)}
                                className="px-1.5 py-1 text-[11px] text-slate-500 dark:text-slate-400 cursor-pointer"
                              >
                                Não
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              aria-label={`Remover ${member.name}`}
                              onClick={() => setConfirmDeleteAgentId(member.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 px-3 py-2">
                      <div className="flex items-center gap-2.5">
                        <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          Mascote exclusivo ({memberMascot.colorLabel})
                        </span>
                        <button
                          type="button"
                          data-testid={`customize-mascot-team-btn-${memberIdx}`}
                          onClick={() => {
                            setCustomizerInitialTab('visual');
                            setCustomizingAgentId(member.id);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-900 dark:hover:text-emerald-300 cursor-pointer"
                        >
                          <Palette className="w-3 h-3" />
                          Personalizar rosto
                        </button>
                        <button
                          type="button"
                          data-testid={`customize-voice-team-btn-${memberIdx}`}
                          onClick={() => {
                            setCustomizerInitialTab('voice');
                            setCustomizingAgentId(member.id);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer"
                        >
                          <Volume2 className="w-3 h-3" />
                          Tom &amp; voz
                        </button>
                      </div>
                      <AgentMascotPicker
                        selectedMascotId={memberMascot.id}
                        usedMascotIds={otherUsedIds}
                        compact={true}
                        ariaPrefix={`Definir mascote de ${member.name} como`}
                        onSelect={(preset) =>
                          updateDraft((prev) => ({
                            ...prev,
                            agentTeam: prev.agentTeam.map((a) =>
                              a.id === member.id
                                ? { ...a, mascotId: preset.id, mascotFaceSpec: preset.faceSpec }
                                : a,
                            ),
                          }))
                        }
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Função / Cargo
                        </label>
                        <input
                          type="text"
                          value={member.role}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              agentTeam: prev.agentTeam.map((a) =>
                                a.id === member.id ? { ...a, role: e.target.value } : a,
                              ),
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Transferir para (Handoff)
                        </label>
                        <select
                          value={member.handoffTargetId ?? ''}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              agentTeam: prev.agentTeam.map((a) =>
                                a.id === member.id
                                  ? { ...a, handoffTargetId: e.target.value || undefined }
                                  : a,
                              ),
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                        >
                          <option value="">Sem transferência automática</option>
                          {draftConfig.agentTeam
                            .filter((t) => t.id !== member.id)
                            .map((target) => (
                              <option key={target.id} value={target.id}>
                                {target.name} ({target.role})
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Palavras-gatilho de transferência (separadas por vírgula)
                      </label>
                      <input
                        type="text"
                        value={member.handoffTriggers.join(', ')}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            agentTeam: prev.agentTeam.map((a) =>
                              a.id === member.id
                                ? {
                                    ...a,
                                    handoffTriggers: e.target.value
                                      .split(',')
                                      .map((s) => s.trim())
                                      .filter(Boolean),
                                  }
                                : a,
                            ),
                          }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          Instrução específica deste especialista
                        </label>
                        <StatusToggle
                          size="sm"
                          testId={`team-member-prompt-toggle-${memberIdx}`}
                          checked={member.promptEnabled !== false}
                          label={
                            member.promptEnabled !== false
                              ? `Desativar instrução de ${member.name}`
                              : `Ativar instrução de ${member.name}`
                          }
                          showStateText
                          activeText="Ativa"
                          inactiveText="Desativada"
                          onChange={(next) =>
                            updateDraft((prev) => ({
                              ...prev,
                              agentTeam: prev.agentTeam.map((a) =>
                                a.id === member.id ? { ...a, promptEnabled: next } : a,
                              ),
                            }))
                          }
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={member.prompt}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            agentTeam: prev.agentTeam.map((a) =>
                              a.id === member.id ? { ...a, prompt: e.target.value } : a,
                            ),
                          }))
                        }
                        className={`w-full px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md transition-opacity ${
                          member.promptEnabled === false ? 'opacity-55' : ''
                        }`}
                      />
                    </div>

                    {/* Schedule by Day & Hour */}
                    {(() => {
                      const sched = member.schedule ?? DEFAULT_AGENT_SCHEDULE;
                      const effStatus = getAgentEffectiveStatus(
                        member,
                        new Date(),
                        draftConfig.aiRuntime.timezone || 'America/Sao_Paulo',
                      );
                      const versions = getAgentVersionHistory(draftConfig.agentVersions, member.id);
                      const isHistoryOpen = openHistoryAgentId === member.id;
                      return (
                        <div className="pt-2.5 border-t border-slate-200/80 dark:border-slate-700/70 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                              <Clock className="w-3.5 h-3.5 text-emerald-600" />
                              Agendamento
                              <span
                                className={`ml-1 rounded px-1.5 py-0.5 text-[10px] font-semibold border ${
                                  effStatus === 'ativo'
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                    : effStatus === 'fora_do_horario'
                                      ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                }`}
                              >
                                {effStatus === 'ativo'
                                  ? 'Ativo agora'
                                  : effStatus === 'fora_do_horario'
                                    ? 'Fora do horário'
                                    : 'Pausado'}
                              </span>
                            </span>
                            <StatusToggle
                              size="sm"
                              testId={`team-member-schedule-toggle-${memberIdx}`}
                              checked={Boolean(sched.enabled)}
                              label={`Agendar horário de ${member.name}`}
                              showStateText
                              activeText={formatScheduleSummaryPt(sched)}
                              inactiveText="24/7"
                              onChange={(next) =>
                                updateDraft((prev) => ({
                                  ...prev,
                                  agentTeam: prev.agentTeam.map((a) =>
                                    a.id === member.id
                                      ? {
                                          ...a,
                                          schedule: {
                                            ...(a.schedule ?? DEFAULT_AGENT_SCHEDULE),
                                            enabled: next,
                                          },
                                        }
                                      : a,
                                  ),
                                }))
                              }
                            />
                          </div>

                          {sched.enabled && (
                            <div
                              data-testid={`team-member-schedule-panel-${memberIdx}`}
                              className="flex flex-wrap items-center gap-2 bg-white dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                            >
                              <div className="flex items-center gap-1">
                                {WEEKDAY_SHORT_PT.map((wd) => {
                                  const selected = sched.days.includes(wd.day);
                                  return (
                                    <button
                                      key={wd.day}
                                      type="button"
                                      title={wd.full}
                                      onClick={() => {
                                        const nextDays = selected
                                          ? sched.days.filter((d) => d !== wd.day)
                                          : [...sched.days, wd.day].sort((a, b) => a - b);
                                        if (nextDays.length === 0) return;
                                        updateDraft((prev) => ({
                                          ...prev,
                                          agentTeam: prev.agentTeam.map((a) =>
                                            a.id === member.id
                                              ? {
                                                  ...a,
                                                  schedule: { ...sched, days: nextDays },
                                                }
                                              : a,
                                          ),
                                        }));
                                      }}
                                      className={`h-6 w-6 rounded text-[10px] font-bold transition-colors cursor-pointer ${
                                        selected
                                          ? 'bg-emerald-600 text-white'
                                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200'
                                      }`}
                                    >
                                      {wd.label}
                                    </button>
                                  );
                                })}
                              </div>
                              <div className="flex items-center gap-1.5 text-[11px] font-mono">
                                <input
                                  type="time"
                                  aria-label={`Hora inicial de ${member.name}`}
                                  value={sched.startTime}
                                  onChange={(e) =>
                                    updateDraft((prev) => ({
                                      ...prev,
                                      agentTeam: prev.agentTeam.map((a) =>
                                        a.id === member.id
                                          ? {
                                              ...a,
                                              schedule: { ...sched, startTime: e.target.value },
                                            }
                                          : a,
                                      ),
                                    }))
                                  }
                                  className="h-6 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 text-[11px]"
                                />
                                <span className="text-slate-400">–</span>
                                <input
                                  type="time"
                                  aria-label={`Hora final de ${member.name}`}
                                  value={sched.endTime}
                                  onChange={(e) =>
                                    updateDraft((prev) => ({
                                      ...prev,
                                      agentTeam: prev.agentTeam.map((a) =>
                                        a.id === member.id
                                          ? {
                                              ...a,
                                              schedule: { ...sched, endTime: e.target.value },
                                            }
                                          : a,
                                      ),
                                    }))
                                  }
                                  className="h-6 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 text-[11px]"
                                />
                              </div>
                            </div>
                          )}

                          {/* Version History & Undo */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <button
                              type="button"
                              data-testid={`team-member-history-btn-${memberIdx}`}
                              onClick={() =>
                                setOpenHistoryAgentId(isHistoryOpen ? null : member.id)
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer"
                            >
                              <History className="w-3 h-3" />
                              Histórico ({versions.length})
                            </button>
                            {versions.length > 0 && (
                              <button
                                type="button"
                                data-testid={`team-member-undo-btn-${memberIdx}`}
                                disabled={restoringAgentId === member.id}
                                onClick={() => void handleRestoreAgentVersion(member.id)}
                                className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Desfazer
                              </button>
                            )}
                          </div>

                          {isHistoryOpen && (
                            <div
                              data-testid={`team-member-history-panel-${memberIdx}`}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 p-2 space-y-1.5 max-h-40 overflow-y-auto"
                            >
                              {versions.length === 0 ? (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center py-2">
                                  Salve alterações neste agente para registrar versões restauráveis.
                                </p>
                              ) : (
                                versions.map((ver) => (
                                  <div
                                    key={ver.id}
                                    className="flex items-center justify-between gap-2 text-[11px] border-b last:border-b-0 border-slate-100 dark:border-slate-800 pb-1 last:pb-0"
                                  >
                                    <div className="min-w-0">
                                      <p className="text-slate-800 dark:text-slate-200 truncate font-medium">
                                        {ver.summary}
                                      </p>
                                      <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                                        {new Date(ver.savedAt).toLocaleString('pt-BR', {
                                          day: '2-digit',
                                          month: '2-digit',
                                          hour: '2-digit',
                                          minute: '2-digit',
                                        })}
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={restoringAgentId === member.id}
                                      onClick={() => void handleRestoreAgentVersion(member.id, ver.id)}
                                      className="shrink-0 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-semibold hover:bg-emerald-100 cursor-pointer"
                                    >
                                      Restaurar
                                    </button>
                                  </div>
                                ))
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                  );
                })}
              </div>
            </section>
          )}

          {activeTab === 'funnel' && (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Funil Configurável de Atendimento ({draftConfig.customFunnel.length}/10 etapas)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Defina entre 2 e 10 etapas com cor e critério para a IA mover cada lead automaticamente.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={draftConfig.customFunnel.length >= 10}
                  onClick={handleAddFunnelStage}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-emerald-700 hover:bg-slate-800 dark:hover:bg-emerald-600 rounded-lg cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar etapa
                </button>
              </div>

              <div className="space-y-3">
                {draftConfig.customFunnel.map((stage, idx) => (
                  <div
                    key={stage.id}
                    className="border border-slate-200 dark:border-slate-700 rounded-lg p-3.5 space-y-3 bg-slate-50/40 dark:bg-slate-800/40"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 flex-1 min-w-[200px]">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: stage.color }}
                        />
                        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          #{idx + 1}
                        </span>
                        <input
                          type="text"
                          value={stage.name}
                          aria-label={`Nome da etapa ${idx + 1}`}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              customFunnel: prev.customFunnel.map((s) =>
                                s.id === stage.id ? { ...s, name: e.target.value } : s,
                              ),
                            }))
                          }
                          className="flex-1 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                        />
                      </div>

                      <div className="flex items-center gap-1.5">
                        {FUNNEL_COLOR_PALETTE.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            title={c.label}
                            aria-label={`Cor ${c.label}`}
                            onClick={() =>
                              updateDraft((prev) => ({
                                ...prev,
                                customFunnel: prev.customFunnel.map((s) =>
                                  s.id === stage.id ? { ...s, color: c.hex } : s,
                                ),
                              }))
                            }
                            className={`w-4 h-4 rounded-full cursor-pointer ${
                              stage.color === c.hex ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white dark:ring-offset-slate-900' : ''
                            }`}
                            style={{ backgroundColor: c.hex }}
                          />
                        ))}
                        <button
                          type="button"
                          disabled={idx === 0}
                          aria-label="Subir etapa"
                          onClick={() => handleMoveStage(idx, -1)}
                          className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === draftConfig.customFunnel.length - 1}
                          aria-label="Descer etapa"
                          onClick={() => handleMoveStage(idx, 1)}
                          className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={draftConfig.customFunnel.length <= 2}
                          aria-label={`Remover etapa ${stage.name}`}
                          onClick={() =>
                            updateDraft((prev) => ({
                              ...prev,
                              customFunnel: prev.customFunnel
                                .filter((s) => s.id !== stage.id)
                                .map((s, order) => ({ ...s, order })),
                            }))
                          }
                          className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Quando a IA deve mover o lead para esta etapa
                      </label>
                      <input
                        type="text"
                        value={stage.aiHint}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            customFunnel: prev.customFunnel.map((s) =>
                              s.id === stage.id ? { ...s, aiHint: e.target.value } : s,
                            ),
                          }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {activeTab === 'handoff' && (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-5">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Intervenção Humana, Pausas & Alertas no WhatsApp
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Controle exatamente quando a IA pausa, por quanto tempo e qual número recebe o resumo da conversa.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pause-duration" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Duração da Pausa após Intervenção
                  </label>
                  <select
                    id="pause-duration"
                    value={draftConfig.handoff.pauseDuration}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        handoff: {
                          ...prev.handoff,
                          pauseDuration: e.target.value as HumanPauseDuration,
                        },
                      }))
                    }
                    className="w-full px-3 py-2 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {HUMAN_PAUSE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="alert-whatsapp" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    WhatsApp para Receber Alertas
                  </label>
                  <input
                    id="alert-whatsapp"
                    type="text"
                    placeholder="5511999999999"
                    value={draftConfig.handoff.alertWhatsAppNumber}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        handoff: { ...prev.handoff, alertWhatsAppNumber: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                {(
                  [
                    [
                      'pauseOnHumanRequest',
                      'Pausar IA quando o cliente pedir atendente humano',
                      'Desmarque para apenas alertar o gestor mantendo a IA ativa.',
                    ],
                    [
                      'includeConversationSummary',
                      'Incluir resumo automático da conversa (até 200 caracteres) no alerta',
                      'Ajuda o atendente a assumir sem precisar ler todo o histórico.',
                    ],
                    [
                      'disableOnManualOutbound',
                      'Pausar IA automaticamente quando você responder manualmente pelo celular',
                      'Evita que o bot responda em cima da conversa do vendedor.',
                    ],
                    [
                      'alertOnCriticalErrors',
                      'Notificar sobre erros críticos (créditos zerados ou queda do WhatsApp)',
                      'Envia aviso imediato para o número de alerta configurado acima.',
                    ],
                  ] as const
                ).map(([field, title, desc]) => (
                  <label
                    key={field}
                    className="flex items-start gap-2.5 p-3 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  >
                    <input
                      type="checkbox"
                      checked={draftConfig.handoff[field]}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          handoff: { ...prev.handoff, [field]: e.target.checked },
                        }))
                      }
                      className="mt-0.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700"
                    />
                    <span>
                      <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100">{title}</span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">{desc}</span>
                    </span>
                  </label>
                ))}
              </div>

              <div>
                <label htmlFor="custom-handoff-rules" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Regras Personalizadas de Transbordo
                </label>
                <textarea
                  id="custom-handoff-rules"
                  rows={3}
                  value={draftConfig.handoff.customRules}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      handoff: { ...prev.handoff, customRules: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-xs text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </section>
          )}

          {activeTab === 'filters_groups' && (
            <div className="space-y-5">
              {/* Number Filters */}
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Filtros de Números (Somente Responder / Nunca Responder)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Importe ou exporte listas em massa para restringir quais contatos interagem com a IA.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['all', 'Responder Todos'],
                      ['only_respond', 'Somente Lista Permitida'],
                      ['never_respond', 'Bloquear Lista (Nunca Responder)'],
                    ] as const
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() =>
                        updateDraft((prev) => ({
                          ...prev,
                          numberFilters: { ...prev.numberFilters, mode },
                        }))
                      }
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                        draftConfig.numberFilters.mode === mode
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="space-y-2">
                  <label htmlFor="bulk-numbers-import" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Importar números em lote (um por linha ou separados por vírgula)
                  </label>
                  <textarea
                    id="bulk-numbers-import"
                    rows={2}
                    placeholder="5511999990001, 5511988887777"
                    value={importNumbersText}
                    onChange={(e) => setImportNumbersText(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleImportNumbers('onlyRespondList')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-md cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Importar em Permitidos ({draftConfig.numberFilters.onlyRespondList.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => handleImportNumbers('neverRespondList')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-md cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Importar em Bloqueados ({draftConfig.numberFilters.neverRespondList.length})
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleExportNumbers(
                          draftConfig.numberFilters.mode === 'only_respond'
                            ? 'onlyRespondList'
                            : 'neverRespondList',
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-md cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Exportar Lista
                    </button>
                  </div>
                </div>
              </section>

              {/* Group Mention & Scheduled Group Posts */}
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Menções em Grupos & Posts Programados
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Responda quando o bot for marcado (@bot ou palavra-chave) e agende avisos automáticos em grupos.
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftConfig.groups.respondOnMention}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          groups: { ...prev.groups, respondOnMention: e.target.checked },
                        }))
                      }
                      className="rounded border-slate-300 dark:border-slate-600 text-emerald-700"
                    />
                    Responder em grupos do WhatsApp quando mencionado
                  </label>
                  <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftConfig.groups.bypassOnlyRespondForMentions}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          groups: {
                            ...prev.groups,
                            bypassOnlyRespondForMentions: e.target.checked,
                          },
                        }))
                      }
                      className="rounded border-slate-300 dark:border-slate-600 text-emerald-700"
                    />
                    Permitir resposta em menções de grupo mesmo com filtro "Somente Responder" ativo
                  </label>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Nova palavra-gatilho (ex: @assistente)"
                    value={newMentionKeyword}
                    onChange={(e) => setNewMentionKeyword(e.target.value)}
                    className="flex-1 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const kw = newMentionKeyword.trim();
                      if (!kw) return;
                      updateDraft((prev) => ({
                        ...prev,
                        groups: {
                          ...prev.groups,
                          mentionKeywords: Array.from(new Set([...prev.groups.mentionKeywords, kw])),
                        },
                      }));
                      setNewMentionKeyword('');
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-emerald-700 hover:bg-slate-800 dark:hover:bg-emerald-600 rounded-md cursor-pointer"
                  >
                    Adicionar
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {draftConfig.groups.mentionKeywords.map((kw) => (
                    <span
                      key={kw}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-md border border-slate-200 dark:border-slate-700"
                    >
                      {kw}
                      <button
                        type="button"
                        aria-label={`Remover gatilho ${kw}`}
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            groups: {
                              ...prev.groups,
                              mentionKeywords: prev.groups.mentionKeywords.filter((k) => k !== kw),
                            },
                          }))
                        }
                        className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>

                {/* Scheduled Group Posts */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Mensagens Programadas em Grupos (Cron)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      placeholder="Nome do Grupo"
                      value={newPost.groupName}
                      onChange={(e) => setNewPost((p) => ({ ...p, groupName: e.target.value }))}
                      className="px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                    />
                    <input
                      type="text"
                      placeholder="Cron (ex: 0 9 * * 1-5)"
                      value={newPost.cronExpression}
                      onChange={(e) => setNewPost((p) => ({ ...p, cronExpression: e.target.value }))}
                      className="px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                    />
                    <button
                      type="button"
                      onClick={handleAddScheduledPost}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
                    >
                      Agendar Post
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    placeholder="Mensagem que será enviada automaticamente no grupo..."
                    value={newPost.message}
                    onChange={(e) => setNewPost((p) => ({ ...p, message: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                  />

                  {draftConfig.groups.scheduledPosts.length > 0 && (
                    <div className="space-y-2">
                      {draftConfig.groups.scheduledPosts.map((post) => (
                        <div
                          key={post.id}
                          className="flex items-start justify-between gap-3 p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {post.groupName}{' '}
                              <span className="font-mono text-slate-500 dark:text-slate-400 font-normal">
                                ({post.cronExpression})
                              </span>
                            </p>
                            <p className="text-slate-600 dark:text-slate-300 mt-0.5">{post.message}</p>
                          </div>
                          <button
                            type="button"
                            aria-label={`Excluir agendamento ${post.groupName}`}
                            onClick={() =>
                              updateDraft((prev) => ({
                                ...prev,
                                groups: {
                                  ...prev.groups,
                                  scheduledPosts: prev.groups.scheduledPosts.filter(
                                    (s) => s.id !== post.id,
                                  ),
                                },
                              }))
                            }
                            className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}
            {/* Floating Dark-Emerald Unsaved Changes Bar matching Screenshot 2 */}
            {dirty && (
              <div
                data-testid="agent-unsaved-bar"
                className="sticky bottom-3 z-20 flex items-center justify-between gap-3 rounded-2xl bg-[#063223] px-4 py-3 text-white shadow-xl"
              >
                <span className="text-xs sm:text-sm font-semibold">
                  Você mudou {Math.max(1, changeCount)}{' '}
                  {Math.max(1, changeCount) === 1 ? 'coisa' : 'coisas'}
                </span>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={handleDiscardChanges}
                    className="text-xs font-medium text-emerald-100 hover:text-white transition-colors cursor-pointer"
                  >
                    Descartar
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveAll()}
                    className="rounded-xl bg-white dark:bg-white hover:bg-emerald-50 dark:hover:bg-emerald-50 px-4 py-1.5 text-xs font-bold text-[#063223] dark:text-[#063223] shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {saving ? 'Salvando...' : 'Salvar'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right Sticky Live Sandbox (Testar) matching Screenshot 2 */}
          <aside className="lg:col-span-4 lg:sticky lg:top-6 border-t lg:border-t-0 lg:border-l border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col min-h-[540px]">
            <div className="px-4 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <AgentMascot
                  agent={entryAgent}
                  fallbackIndex={0}
                  size={38}
                  status={sandboxMascotStatus}
                  className="shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white leading-tight">Testar</p>
                  <p
                    className={`mt-0.5 flex items-center gap-1.5 text-[11px] truncate ${
                      mascotMood === 'alert'
                        ? 'text-red-600 dark:text-red-400 font-medium'
                        : mascotMood === 'happy'
                          ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                          : 'text-slate-500 dark:text-slate-400'
                    }`}
                    data-testid="mascot-mood-label"
                  >
                    <span
                      className={`inline-block h-2 w-2 rounded-full shrink-0 ${
                        mascotMood === 'alert'
                          ? 'bg-red-500'
                          : mascotMood === 'happy'
                            ? 'bg-[#00bc7d]'
                            : mascotMood === 'thinking'
                              ? 'bg-amber-400 animate-pulse'
                              : 'border-2 border-[#00bc7d]'
                      }`}
                    />
                    <span className="truncate">
                      {mascotMood === 'thinking'
                        ? 'Digitando resposta...'
                        : mascotMood === 'alert'
                          ? 'Intervenção humana acionada (IA pausada)'
                          : mascotMood === 'happy'
                            ? 'Pronto para avançar a venda'
                            : 'Responde na hora, sem o ritmo da conversa'}
                    </span>
                  </p>
                </div>
              </div>
              {sandboxMessages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSandboxMessages([]);
                    setMascotMood('speaking');
                  }}
                  className="text-[11px] font-medium text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                >
                  Limpar
                </button>
              )}
            </div>

            <div
              ref={sandboxScrollRef}
              className="flex-1 p-4 space-y-3 max-h-[380px] overflow-y-auto bg-white dark:bg-slate-950/50 flex flex-col"
            >
              {sandboxMessages.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-8">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-[#009966] dark:text-emerald-400 mb-3">
                    <MessageSquare className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Envie uma mensagem para começar
                  </p>
                  <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                    Teste como o agente responderá
                  </p>
                </div>
              ) : (
                sandboxMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        msg.sender === 'user'
                          ? 'bg-[#009966] text-white'
                          : msg.handoffTriggered
                            ? 'bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-900 dark:text-red-200'
                            : 'bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {msg.activeAgentName && msg.sender === 'bot' && (() => {
                        const matchedIdx = draftConfig.agentTeam.findIndex(
                          (a) => a.name === msg.activeAgentName,
                        );
                        const matchedAgent = matchedIdx >= 0 ? draftConfig.agentTeam[matchedIdx] : entryAgent;
                        return (
                          <div className="flex items-center gap-1.5 mb-1">
                            <AgentMascot
                              agent={matchedAgent}
                              fallbackIndex={matchedIdx >= 0 ? matchedIdx : 0}
                              size={20}
                              interactive={false}
                              showFeet={true}
                              hideGroundShadow={true}
                            />
                            <p className="text-[11px] font-semibold text-[#009966] dark:text-emerald-400">
                              {msg.activeAgentName}
                            </p>
                          </div>
                        );
                      })()}
                      <p>{msg.text}</p>
                      {msg.suggestedStage && (
                        <p className="mt-2 pt-1.5 border-t border-slate-200/80 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-1">
                          <Layers className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                          Etapa sugerida: <strong className="text-slate-900 dark:text-white">{msg.suggestedStage}</strong>
                        </p>
                      )}
                      {msg.separatedLinks && msg.separatedLinks.length > 0 && (
                        <div className="mt-2 pt-1.5 border-t border-slate-200/80 dark:border-slate-700 text-[11px] text-sky-800 dark:text-sky-300">
                          Link separado do áudio: <span className="font-mono">{msg.separatedLinks[0]}</span>
                        </div>
                      )}
                      {msg.handoffReason && (
                        <p className="mt-1.5 text-[11px] font-medium text-red-700 dark:text-red-300">
                          {msg.handoffReason}
                        </p>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Quick Test Presets */}
            <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/80 flex flex-wrap gap-1.5">
              {[
                'Qual o valor no PIX?',
                'Quero agendar reunião',
                'Quero falar com gerente',
              ].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  disabled={sandboxLoading}
                  onClick={() => void handleSendSandbox(sample)}
                  className="px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-emerald-300 dark:hover:border-emerald-600 hover:text-emerald-800 dark:hover:text-emerald-300 rounded-lg transition-colors cursor-pointer"
                >
                  {sample}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendSandbox();
              }}
              className="p-3 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2"
            >
              <button
                type="button"
                aria-label="Anexar arquivo de teste"
                onClick={() => void handleSendSandbox('Enviei um comprovante em PDF')}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Paperclip className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Simular áudio de cliente"
                onClick={() => void handleSendSandbox('Áudio transcrito: olá, vocês atendem hoje?')}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Mic className="w-4 h-4" />
              </button>
              <input
                ref={sandboxInputRef}
                type="text"
                placeholder="Ex.: oi, tudo bem?"
                value={sandboxInput}
                onChange={(e) => setSandboxInput(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#00bc7d]"
              />
              <button
                type="submit"
                disabled={sandboxLoading || !sandboxInput.trim()}
                aria-label="Enviar mensagem de teste"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white bg-[#00bc7d] hover:bg-[#009966] transition-colors cursor-pointer disabled:opacity-45"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </aside>
        </div>
      </section>
      )}

      {(() => {
        if (!customizingAgentId) return null;
        const targetIndex = draftConfig.agentTeam.findIndex((a) => a.id === customizingAgentId);
        if (targetIndex < 0) return null;
        const targetAgent = draftConfig.agentTeam[targetIndex];
        return (
          <AgentMascotCustomizerModal
            agent={targetAgent}
            fallbackIndex={targetIndex}
            initialTab={customizerInitialTab}
            onClose={() => setCustomizingAgentId(null)}
            onApply={({
              mascotId,
              mascotFaceSpec,
              speechTone,
              ttsVoice,
              ttsSpeed,
              speechStyleNote,
            }) => {
              const nextTeam = draftConfig.agentTeam.map((a) =>
                a.id === targetAgent.id
                  ? {
                      ...a,
                      mascotId,
                      mascotFaceSpec,
                      speechTone,
                      ttsVoice,
                      ttsSpeed,
                      speechStyleNote,
                    }
                  : a,
              );
              setDraftConfig((prev) => ({ ...prev, agentTeam: nextTeam }));
              setCustomizingAgentId(null);
              void onSavePlatformConfig({ agentTeam: nextTeam })
                .then(() => {
                  setDirty(false);
                  setFeedback({
                    type: 'ok',
                    text: `Mascote, tom e voz de "${targetAgent.name}" salvos com sucesso.`,
                  });
                })
                .catch((err) => {
                  setDirty(true);
                  setFeedback({
                    type: 'err',
                    text:
                      err instanceof Error
                        ? err.message
                        : 'Configuração aplicada localmente; clique em Salvar para persistir.',
                  });
                });
            }}
          />
        );
      })()}
    </div>
  );
}
