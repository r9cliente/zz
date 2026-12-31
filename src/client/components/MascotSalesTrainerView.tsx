import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  FileUp,
  Globe,
  GraduationCap,
  MessageSquare,
  Palette,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Swords,
  Target,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  AGENT_MASCOT_PRESETS,
  type AgentMascotId,
} from '../../shared/agentMascots';
import type { AgentTeamMember } from '../../shared/agentPlatform';
import {
  CONVERSION_GOAL_CATALOG,
  QUICK_SALES_COMMAND_PACKS,
  SALES_BOOK_PRESETS,
  SALES_FRAMEWORK_CATALOG,
  type MascotCommandCategory,
  type MascotCommandPriority,
  type MascotReadinessReport,
  type SalesAggressionLevel,
  type SalesConversionGoal,
  type SalesFrameworkId,
  type TenantMascotSalesBrain,
  type TrainingMaterialType,
} from '../../shared/mascotSalesBrain';
import {
  addMascotCommandApi,
  addMascotObjectionApi,
  addMascotTextMaterialApi,
  bulkMascotCommandsApi,
  bulkMascotMaterialsApi,
  bulkMascotObjectionsApi,
  clearMascotSparringApi,
  deleteMascotCommandApi,
  deleteMascotMaterialApi,
  deleteMascotObjectionApi,
  fetchMascotBrainApi,
  ingestMascotUrlMaterialApi,
  runMascotSparringApi,
  toggleMascotMaterialApi,
  toggleMascotObjectionApi,
  updateMascotCommandApi,
  updateMascotProfileApi,
  uploadMascotFileMaterialApi,
} from '../api';
import {
  filterMascotCommands,
  filterMascotObjections,
  type BulkToggleDeleteAction,
} from '../../shared/studioHardening';
import { AgentMascot } from './BrandMascots';
import { AgentMascotCustomizerModal } from './AgentMascotCustomizerModal';
import { StatusToggle } from './StatusToggle';

interface MascotSalesTrainerViewProps {
  tenantId: string;
  companyName: string;
}

type TrainerTabKey = 'commands' | 'knowledge' | 'objections' | 'sparring';
type IngestModeKey = 'file' | 'url' | 'text' | 'books';

const MATERIAL_TYPE_LABELS: Record<TrainingMaterialType, string> = {
  livro: 'Livro / Manual',
  arquivo: 'Arquivo enviado',
  site: 'Site absorvido',
  texto: 'Texto / Conhecimento',
  script_vendas: 'Script de Vendas',
  catalogo_precos: 'Tabela / Preços',
};

const COMMAND_CATEGORY_LABELS: Record<MascotCommandCategory, string> = {
  abertura: 'Abertura',
  qualificacao: 'Qualificação',
  objecao: 'Objeções',
  fechamento: 'Fechamento & Caixa',
  pos_venda: 'Pós-venda',
  regra: 'Regra Geral',
};

const PRIORITY_LABELS: Record<MascotCommandPriority, string> = {
  critica: 'Prioridade crítica',
  alta: 'Prioridade alta',
  normal: 'Normal',
};

const SPARRING_QUICK_PROMPTS = [
  {
    label: 'Objeção: Está muito caro',
    text: 'Achei bem caro esse valor, consigo mais barato em outro lugar.',
  },
  {
    label: 'Objeção: Vou pensar',
    text: 'Gostei, mas vou pensar com calma e semana que vem te dou um retorno.',
  },
  {
    label: 'Lead apressado: Só o preço',
    text: 'Oi, sem enrolação: quanto custa e como funciona?',
  },
  {
    label: 'Lead quente: Quero pagar no PIX',
    text: 'Fechado! Quero começar hoje mesmo, aceita PIX?',
  },
];

function formatDateTimeBR(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '—';
  return new Date(ms).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function MascotSalesTrainerView({ tenantId, companyName }: MascotSalesTrainerViewProps) {
  const [tab, setTab] = useState<TrainerTabKey>('commands');
  const [ingestMode, setIngestMode] = useState<IngestModeKey>('file');
  const [brain, setBrain] = useState<TenantMascotSalesBrain | null>(null);
  const [readiness, setReadiness] = useState<MascotReadinessReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [showCustomizer, setShowCustomizer] = useState(false);

  // Profile form drafts
  const [mascotName, setMascotName] = useState('');
  const [mascotId, setMascotId] = useState<AgentMascotId>('emerald');
  const [customFaceSpec, setCustomFaceSpec] = useState('');
  const [speechTone, setSpeechTone] = useState<'consultivo' | 'amigavel' | 'profissional' | 'entusiasmado' | 'calmo' | undefined>(undefined);
  const [ttsVoice, setTtsVoice] = useState<'Kore' | 'Puck' | 'Zephyr' | 'Fenrir' | undefined>(undefined);
  const [ttsSpeed, setTtsSpeed] = useState<number | undefined>(undefined);
  const [speechStyleNote, setSpeechStyleNote] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [aggressionLevel, setAggressionLevel] = useState<SalesAggressionLevel>('equilibrado');
  const [salesFrameworks, setSalesFrameworks] = useState<SalesFrameworkId[]>([]);
  const [conversionGoal, setConversionGoal] = useState<SalesConversionGoal>('fechar_pix_agora');
  const [closingOfferHook, setClosingOfferHook] = useState('');
  const [checkoutOrPixInstruction, setCheckoutOrPixInstruction] = useState('');
  const [forbiddenText, setForbiddenText] = useState('');
  const [mascotEnabled, setMascotEnabled] = useState(true);

  // Direct command draft & filters
  const [commandInput, setCommandInput] = useState('');
  const [commandPriority, setCommandPriority] = useState<MascotCommandPriority>('critica');
  const [commandCategory, setCommandCategory] = useState<MascotCommandCategory>('fechamento');
  const [commandSearch, setCommandSearch] = useState('');
  const [commandStatusFilter, setCommandStatusFilter] = useState<'todos' | 'ativas' | 'pausadas'>('todos');
  const [selectedCommandIds, setSelectedCommandIds] = useState<string[]>([]);
  const [confirmBulkCmdDelete, setConfirmBulkCmdDelete] = useState(false);
  const [confirmDeleteCmdId, setConfirmDeleteCmdId] = useState<string | null>(null);

  // Knowledge ingestion drafts & filters
  const [materialSearch, setMaterialSearch] = useState('');
  const [materialStatusFilter, setMaterialStatusFilter] = useState<'todos' | 'ativas' | 'pausadas'>('todos');
  const [selectedMaterialIds, setSelectedMaterialIds] = useState<string[]>([]);
  const [confirmBulkMatDelete, setConfirmBulkMatDelete] = useState(false);
  const [confirmDeleteMatId, setConfirmDeleteMatId] = useState<string | null>(null);
  const [fileTitle, setFileTitle] = useState('');
  const [fileType, setFileType] = useState<TrainingMaterialType>('livro');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [siteUrl, setSiteUrl] = useState('');
  const [siteTitle, setSiteTitle] = useState('');
  const [textTitle, setTextTitle] = useState('');
  const [textType, setTextType] = useState<TrainingMaterialType>('script_vendas');
  const [textBody, setTextBody] = useState('');

  // Objection draft & filters
  const [objTrigger, setObjTrigger] = useState('');
  const [objResponse, setObjResponse] = useState('');
  const [objClosingQuestion, setObjClosingQuestion] = useState('');
  const [objectionSearch, setObjectionSearch] = useState('');
  const [objectionStatusFilter, setObjectionStatusFilter] = useState<'todos' | 'ativas' | 'pausadas'>('todos');
  const [selectedObjectionIds, setSelectedObjectionIds] = useState<string[]>([]);
  const [confirmBulkObjDelete, setConfirmBulkObjDelete] = useState(false);
  const [confirmDeleteObjId, setConfirmDeleteObjId] = useState<string | null>(null);

  // Sparring arena draft
  const [sparringInput, setSparringInput] = useState('');
  const [coachOrderForTurn, setCoachOrderForTurn] = useState<string | null>(null);
  const [coachOrderText, setCoachOrderText] = useState('');
  const [confirmClearSparring, setConfirmClearSparring] = useState(false);

  const hydrateDrafts = useCallback((nextBrain: TenantMascotSalesBrain) => {
    setMascotName(nextBrain.profile.mascotName);
    setMascotId(nextBrain.profile.mascotId);
    setCustomFaceSpec(nextBrain.profile.customFaceSpec || '');
    setSpeechTone(nextBrain.profile.speechTone);
    setTtsVoice(nextBrain.profile.ttsVoice);
    setTtsSpeed(nextBrain.profile.ttsSpeed);
    setSpeechStyleNote(nextBrain.profile.speechStyleNote || '');
    setRoleTitle(nextBrain.profile.roleTitle);
    setAggressionLevel(nextBrain.profile.aggressionLevel);
    setSalesFrameworks(nextBrain.profile.salesFrameworks);
    setConversionGoal(nextBrain.profile.conversionGoal);
    setClosingOfferHook(nextBrain.profile.closingOfferHook);
    setCheckoutOrPixInstruction(nextBrain.profile.checkoutOrPixInstruction);
    setForbiddenText(nextBrain.profile.forbiddenTopics.join('\n'));
    setMascotEnabled(nextBrain.profile.enabled !== false);
  }, []);

  const loadBrain = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchMascotBrainApi();
      setBrain(data.brain);
      setReadiness(data.readiness);
      hydrateDrafts(data.brain);
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Não foi possível carregar o cérebro do mascote.',
      });
    } finally {
      setLoading(false);
    }
  }, [hydrateDrafts]);

  useEffect(() => {
    void loadBrain();
  }, [loadBrain, tenantId]);

  const applyResponse = (res: { brain: TenantMascotSalesBrain; readiness: MascotReadinessReport }) => {
    setBrain(res.brain);
    setReadiness(res.readiness);
    hydrateDrafts(res.brain);
  };

  const filteredCommands = useMemo(() => {
    if (!brain) return [];
    return filterMascotCommands(brain.commands, {
      search: commandSearch,
      status: commandStatusFilter,
    });
  }, [brain, commandSearch, commandStatusFilter]);

  const filteredMaterials = useMemo(() => {
    if (!brain) return [];
    const q = materialSearch.trim().toLowerCase();
    return brain.materials.filter((m) => {
      if (materialStatusFilter === 'ativas' && !m.enabled) return false;
      if (materialStatusFilter === 'pausadas' && m.enabled) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.sourceLabel.toLowerCase().includes(q) ||
        m.summary.toLowerCase().includes(q)
      );
    });
  }, [brain, materialSearch, materialStatusFilter]);

  const filteredObjections = useMemo(() => {
    if (!brain) return [];
    return filterMascotObjections(brain.objections, {
      search: objectionSearch,
      status: objectionStatusFilter,
    });
  }, [brain, objectionSearch, objectionStatusFilter]);

  const syntheticMascotMember: AgentTeamMember = useMemo(
    () => ({
      id: `mascot_closer_${tenantId}`,
      name: mascotName || 'Mascote Vendedor',
      role: roleTitle || 'Especialista em Fechamento',
      objective: closingOfferHook || 'Converter leads em compradores pagantes',
      prompt: '',
      handoffTriggers: [],
      isEntryAgent: true,
      enabled: true,
      mascotId,
      mascotFaceSpec: customFaceSpec || undefined,
      speechTone,
      ttsVoice,
      ttsSpeed,
      speechStyleNote: speechStyleNote || undefined,
    }),
    [
      tenantId,
      mascotName,
      roleTitle,
      mascotId,
      customFaceSpec,
      speechTone,
      ttsVoice,
      ttsSpeed,
      speechStyleNote,
      closingOfferHook,
    ],
  );

  const handleSaveProfile = async (e?: FormEvent) => {
    e?.preventDefault();
    setBusyKey('save_profile');
    setNotice(null);
    try {
      const forbiddenTopics = forbiddenText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const res = await updateMascotProfileApi({
        mascotName,
        mascotId,
        customFaceSpec,
        speechTone,
        ttsVoice,
        ttsSpeed,
        speechStyleNote,
        roleTitle,
        aggressionLevel,
        salesFrameworks,
        conversionGoal,
        closingOfferHook,
        checkoutOrPixInstruction,
        forbiddenTopics,
        enabled: mascotEnabled,
      });
      applyResponse(res);
      setNotice({
        type: 'ok',
        text: `DNA de vendas do mascote "${res.brain.profile.mascotName}" salvo${res.brain.profile.enabled === false ? ' (pausado no WhatsApp)' : ' e ativo no WhatsApp'}.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao salvar perfil de vendas.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleMascotEnabled = async (next: boolean) => {
    setMascotEnabled(next);
    setBusyKey('toggle_mascot');
    setNotice(null);
    try {
      const res = await updateMascotProfileApi({ enabled: next });
      applyResponse(res);
      setNotice({
        type: 'ok',
        text: next
          ? `Mascote "${res.brain.profile.mascotName}" ativado no atendimento.`
          : `Mascote "${res.brain.profile.mascotName}" pausado temporariamente.`,
      });
    } catch (err) {
      setMascotEnabled(!next);
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao alternar status do mascote.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleApplyMascotLook = async (payload: {
    mascotId: AgentMascotId;
    mascotFaceSpec: string;
    speechTone: 'consultivo' | 'amigavel' | 'profissional' | 'entusiasmado' | 'calmo';
    ttsVoice: 'Kore' | 'Puck' | 'Zephyr' | 'Fenrir';
    ttsSpeed: number;
    speechStyleNote: string;
  }) => {
    setShowCustomizer(false);
    setMascotId(payload.mascotId);
    setCustomFaceSpec(payload.mascotFaceSpec);
    setSpeechTone(payload.speechTone);
    setTtsVoice(payload.ttsVoice);
    setTtsSpeed(payload.ttsSpeed);
    setSpeechStyleNote(payload.speechStyleNote);
    setBusyKey('save_look');
    try {
      const res = await updateMascotProfileApi({
        mascotId: payload.mascotId,
        customFaceSpec: payload.mascotFaceSpec,
        speechTone: payload.speechTone,
        ttsVoice: payload.ttsVoice,
        ttsSpeed: payload.ttsSpeed,
        speechStyleNote: payload.speechStyleNote,
      });
      applyResponse(res);
      setNotice({ type: 'ok', text: 'Visual, tom e voz do mascote vendedor atualizados.' });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao salvar visual e voz.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddCommand = async (
    e?: FormEvent,
    preset?: {
      commandText: string;
      priority: MascotCommandPriority;
      category: MascotCommandCategory;
    },
  ) => {
    e?.preventDefault();
    const text = (preset?.commandText ?? commandInput).trim();
    if (text.length < 5) return;
    setBusyKey('add_cmd');
    setNotice(null);
    try {
      const res = await addMascotCommandApi({
        commandText: text,
        priority: preset?.priority ?? commandPriority,
        category: preset?.category ?? commandCategory,
      });
      applyResponse(res);
      if (!preset) setCommandInput('');
      setNotice({ type: 'ok', text: 'Ordem aplicada imediatamente ao cérebro do mascote.' });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao gravar ordem.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleCommand = async (id: string, active: boolean) => {
    setBusyKey(`cmd_${id}`);
    try {
      const res = await updateMascotCommandApi(id, { active });
      applyResponse(res);
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao atualizar ordem.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteCommand = async (id: string) => {
    setBusyKey(`del_cmd_${id}`);
    setNotice(null);
    try {
      const res = await deleteMascotCommandApi(id);
      applyResponse(res);
      setSelectedCommandIds((prev) => prev.filter((item) => item !== id));
      setConfirmDeleteCmdId(null);
      setNotice({ type: 'ok', text: 'Ordem removida.' });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao remover ordem.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleBulkCommands = async (action: BulkToggleDeleteAction) => {
    if (selectedCommandIds.length === 0) return;
    setBusyKey(`bulk_cmd_${action}`);
    setNotice(null);
    try {
      const res = await bulkMascotCommandsApi({ ids: selectedCommandIds, action });
      applyResponse(res);
      setSelectedCommandIds([]);
      setConfirmBulkCmdDelete(false);
      setNotice({
        type: 'ok',
        text: `${res.affectedCount} ordem(ns) ${
          action === 'delete' ? 'removida(s)' : action === 'enable' ? 'ativada(s)' : 'pausada(s)'
        } em lote.`,
      });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro na ação em lote de ordens.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setNotice({ type: 'error', text: 'O arquivo excede o limite de 2 MB.' });
      e.target.value = '';
      return;
    }

    setBusyKey('upload_file');
    setNotice(null);
    try {
      const base64Content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Falha ao ler arquivo no navegador.'));
        reader.readAsDataURL(file);
      });
      const res = await uploadMascotFileMaterialApi({
        fileName: file.name,
        mimeType: file.type || 'text/plain',
        base64Content,
        title: fileTitle.trim() || undefined,
        type: fileType,
      });
      applyResponse(res);
      setFileTitle('');
      setNotice({
        type: 'ok',
        text: `Arquivo "${res.material.title}" absorvido (${res.material.wordCount.toLocaleString('pt-BR')} palavras em ${res.material.chunks.length} trechos).`,
      });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao processar arquivo.' });
    } finally {
      e.target.value = '';
      setBusyKey(null);
    }
  };

  const handleIngestUrl = async (e: FormEvent) => {
    e.preventDefault();
    if (!siteUrl.trim()) return;
    setBusyKey('ingest_url');
    setNotice(null);
    try {
      const res = await ingestMascotUrlMaterialApi({
        url: siteUrl.trim(),
        title: siteTitle.trim() || undefined,
        type: 'site',
      });
      applyResponse(res);
      setSiteUrl('');
      setSiteTitle('');
      setNotice({
        type: 'ok',
        text: `Site "${res.material.title}" absorvido (${res.material.chunks.length} trechos indexados).`,
      });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Não foi possível ler o site.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddTextMaterial = async (e: FormEvent) => {
    e.preventDefault();
    if (!textTitle.trim() || !textBody.trim()) return;
    setBusyKey('add_text');
    setNotice(null);
    try {
      const res = await addMascotTextMaterialApi({
        title: textTitle.trim(),
        type: textType,
        content: textBody.trim(),
      });
      applyResponse(res);
      setTextTitle('');
      setTextBody('');
      setNotice({
        type: 'ok',
        text: `Material "${res.material.title}" gravado e indexado para o mascote.`,
      });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao gravar texto.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleInstallBookPreset = async (presetId: string) => {
    setBusyKey(`preset_${presetId}`);
    setNotice(null);
    try {
      const res = await addMascotTextMaterialApi({ presetId });
      applyResponse(res);
      setNotice({
        type: 'ok',
        text: `Playbook "${res.material.title}" absorvido pelo mascote.`,
      });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao instalar livro.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleMaterial = async (id: string, enabled: boolean) => {
    setBusyKey(`mat_${id}`);
    try {
      const res = await toggleMascotMaterialApi(id, enabled);
      applyResponse(res);
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao alternar material.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteMaterial = async (id: string) => {
    setBusyKey(`del_mat_${id}`);
    setNotice(null);
    try {
      const res = await deleteMascotMaterialApi(id);
      applyResponse(res);
      setSelectedMaterialIds((prev) => prev.filter((item) => item !== id));
      setConfirmDeleteMatId(null);
      setNotice({ type: 'ok', text: 'Material removido da memória do mascote.' });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao remover material.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleBulkMaterials = async (action: BulkToggleDeleteAction) => {
    if (selectedMaterialIds.length === 0) return;
    setBusyKey(`bulk_mat_${action}`);
    setNotice(null);
    try {
      const res = await bulkMascotMaterialsApi({ ids: selectedMaterialIds, action });
      applyResponse(res);
      setSelectedMaterialIds([]);
      setConfirmBulkMatDelete(false);
      setNotice({
        type: 'ok',
        text: `${res.affectedCount} material(is) ${
          action === 'delete' ? 'removido(s)' : action === 'enable' ? 'ativado(s)' : 'pausado(s)'
        } em lote.`,
      });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro na ação em lote de materiais.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddObjection = async (e: FormEvent) => {
    e.preventDefault();
    if (!objTrigger.trim() || !objResponse.trim()) return;
    setBusyKey('add_obj');
    setNotice(null);
    try {
      const res = await addMascotObjectionApi({
        triggerPhrase: objTrigger.trim(),
        winningResponse: objResponse.trim(),
        closingQuestion: objClosingQuestion.trim() || undefined,
      });
      applyResponse(res);
      setObjTrigger('');
      setObjResponse('');
      setObjClosingQuestion('');
      setNotice({ type: 'ok', text: 'Quebra de objeção adicionada ao arsenal de vendas.' });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao cadastrar objeção.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleObjection = async (id: string, enabled: boolean) => {
    setBusyKey(`obj_${id}`);
    setNotice(null);
    try {
      const res = await toggleMascotObjectionApi(id, enabled);
      applyResponse(res);
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao atualizar objeção.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteObjection = async (id: string) => {
    setBusyKey(`del_obj_${id}`);
    setNotice(null);
    try {
      const res = await deleteMascotObjectionApi(id);
      applyResponse(res);
      setSelectedObjectionIds((prev) => prev.filter((item) => item !== id));
      setConfirmDeleteObjId(null);
      setNotice({ type: 'ok', text: 'Objeção removida.' });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao remover objeção.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleBulkObjections = async (action: BulkToggleDeleteAction) => {
    if (selectedObjectionIds.length === 0) return;
    setBusyKey(`bulk_obj_${action}`);
    setNotice(null);
    try {
      const res = await bulkMascotObjectionsApi({ ids: selectedObjectionIds, action });
      applyResponse(res);
      setSelectedObjectionIds([]);
      setConfirmBulkObjDelete(false);
      setNotice({
        type: 'ok',
        text: `${res.affectedCount} objeção(ões) ${
          action === 'delete' ? 'removida(s)' : action === 'enable' ? 'ativada(s)' : 'pausada(s)'
        } em lote.`,
      });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro na ação em lote de objeções.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleClearSparring = async () => {
    setBusyKey('clear_sparring');
    setNotice(null);
    try {
      const res = await clearMascotSparringApi();
      applyResponse(res);
      setConfirmClearSparring(false);
      setNotice({ type: 'ok', text: 'Histórico da arena limpo.' });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao limpar histórico.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleRunSparring = async (customMessage?: string) => {
    const text = (customMessage ?? sparringInput).trim();
    if (text.length < 2) return;
    setBusyKey('sparring');
    setNotice(null);
    try {
      const res = await runMascotSparringApi({ buyerMessage: text });
      applyResponse(res);
      if (!customMessage) setSparringInput('');
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao testar mascote.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveCoachCorrection = async (turnId: string) => {
    if (coachOrderText.trim().length < 5) return;
    setBusyKey(`coach_${turnId}`);
    try {
      const res = await addMascotCommandApi({
        commandText: coachOrderText.trim(),
        priority: 'critica',
        category: 'fechamento',
      });
      applyResponse(res);
      setCoachOrderForTurn(null);
      setCoachOrderText('');
      setNotice({
        type: 'ok',
        text: 'Correção salva como ordem crítica. Teste novamente na Arena para validar.',
      });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao salvar correção.' });
    } finally {
      setBusyKey(null);
    }
  };

  const toggleFramework = (id: SalesFrameworkId) => {
    setSalesFrameworks((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  if (loading && !brain) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 flex items-center justify-center gap-3 text-slate-600 dark:text-slate-300 text-sm">
        <RefreshCw className="w-4 h-4 animate-spin text-[#009966]" />
        <span>Carregando Centro de Adestramento do Mascote Vendedor...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-[1280px] mx-auto">
      {/* Top Mascot Trainer Header */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-start gap-5">
            <div className="flex flex-row sm:flex-col items-center gap-3 sm:gap-2 shrink-0">
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                <AgentMascot
                  mascotId={mascotId}
                  faceSpec={customFaceSpec || undefined}
                  size={68}
                  status={mascotEnabled ? (busyKey === 'sparring' ? 'digitando' : 'respondendo') : 'pausado'}
                  showFeet
                />
              </div>
              <button
                type="button"
                onClick={() => setShowCustomizer(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap"
              >
                <Palette className="w-3.5 h-3.5" />
                <span>Personalizar</span>
              </button>
            </div>

            <div className="space-y-2 min-w-0">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>{companyName}</span>
                <span aria-hidden="true"> · </span>
                <span>Adestramento Comercial em Tempo Real</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
                {mascotName || 'Mascote Vendedor'} — Máquina de Conversão
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                Comande seu mascote, envie livros, arquivos, sites e scripts de vendas. Tudo o que
                você ensinar aqui entra imediatamente no atendimento do WhatsApp para transformar
                leads em clientes pagantes no caixa.
              </p>

              {readiness && (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  <span>
                    <strong className="text-slate-900 dark:text-white font-mono">{readiness.activeCommands}</strong>{' '}
                    ordens ativas
                  </span>
                  <span>
                    <strong className="text-slate-900 dark:text-white font-mono">{readiness.totalMaterials}</strong>{' '}
                    materiais ({readiness.totalChunks} trechos ·{' '}
                    {readiness.totalWords.toLocaleString('pt-BR')} palavras)
                  </span>
                  <span>
                    <strong className="text-slate-900 dark:text-white font-mono">{readiness.activeObjections}</strong>{' '}
                    quebras de objeção
                  </span>
                  <span>
                    Prontidão:{' '}
                    <strong className="text-[#009966] dark:text-emerald-400 font-mono">
                      {readiness.completedCount}/{readiness.totalCount}
                    </strong>
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="inline-flex items-center px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70">
              <StatusToggle
                testId="mascot-profile-toggle"
                checked={mascotEnabled}
                disabled={busyKey === 'toggle_mascot'}
                label={mascotEnabled ? 'Desativar mascote' : 'Ativar mascote'}
                showStateText
                activeText="Mascote ativo"
                inactiveText="Mascote pausado"
                onChange={(next) => void handleToggleMascotEnabled(next)}
              />
            </div>
            <button
              type="button"
              onClick={() => setTab('knowledge')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              <span>Enviar Livros & Sites</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('sparring')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#009966] hover:bg-[#007f54] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Swords className="w-4 h-4" />
              <span>Testar na Arena de Vendas</span>
            </button>
          </div>
        </div>

        {/* Workspace Segmented Navigation */}
        <div className="mt-6 pt-4 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'commands', label: 'Comandos & DNA de Vendas', icon: SlidersHorizontal },
              { key: 'knowledge', label: 'Livros, Arquivos, Sites & Textos', icon: BookOpen },
              { key: 'objections', label: 'Quebra de Objeções', icon: ShieldCheck },
              { key: 'sparring', label: 'Arena de Conversão', icon: Swords },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm flex items-center justify-between gap-3 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-900 dark:text-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-semibold opacity-70 hover:opacity-100 cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 1: COMANDOS & DNA DE VENDAS                                   */}
      {/* ================================================================= */}
      {tab === 'commands' && brain && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left 7 cols: Direct Commands + Readiness */}
          <div className="xl:col-span-7 space-y-6">
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Comandar o Mascote Agora
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Escreva ordens diretas como se estivesse treinando seu melhor vendedor. Elas entram
                  no cérebro do bot instantaneamente.
                </p>
              </div>

              <form onSubmit={(e) => void handleAddCommand(e)} className="space-y-3">
                <textarea
                  rows={2}
                  value={commandInput}
                  onChange={(e) => setCommandInput(e.target.value)}
                  placeholder="Ex.: Quando o cliente pedir preço, mostre o retorno em 30 dias e ofereça 5% OFF fechando hoje no PIX."
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#009966]/25 focus:border-[#009966]"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={commandCategory}
                      onChange={(e) => setCommandCategory(e.target.value as MascotCommandCategory)}
                      className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200"
                    >
                      {Object.entries(COMMAND_CATEGORY_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                    <select
                      value={commandPriority}
                      onChange={(e) => setCommandPriority(e.target.value as MascotCommandPriority)}
                      className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200"
                    >
                      <option value="critica">Prioridade Crítica</option>
                      <option value="alta">Prioridade Alta</option>
                      <option value="normal">Prioridade Normal</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={busyKey === 'add_cmd' || commandInput.trim().length < 5}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#009966] hover:bg-[#007f54] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Aplicar Ordem</span>
                  </button>
                </div>
              </form>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  Ordens rápidas de conversão (clique para ensinar):
                </div>
                <div className="flex flex-wrap gap-2">
                  {QUICK_SALES_COMMAND_PACKS.map((pack) => (
                    <button
                      key={pack.label}
                      type="button"
                      onClick={() => void handleAddCommand(undefined, pack)}
                      disabled={busyKey === 'add_cmd'}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                    >
                      + {pack.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Search, Status Filter & Bulk Actions for Commands */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={commandSearch}
                      onChange={(e) => setCommandSearch(e.target.value)}
                      placeholder="Buscar ordens por texto, categoria ou prioridade..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
                    {(
                      [
                        { key: 'todos', label: 'Todas' },
                        { key: 'ativas', label: 'Ativas' },
                        { key: 'pausadas', label: 'Pausadas' },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.key}
                        type="button"
                        onClick={() => setCommandStatusFilter(st.key)}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                          commandStatusFilter === st.key
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                {selectedCommandIds.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs">
                    <span className="font-semibold text-emerald-900 dark:text-emerald-200">
                      {selectedCommandIds.length} selecionada(s)
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() => void handleBulkCommands('enable')}
                        className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        Ativar
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() => void handleBulkCommands('disable')}
                        className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        Pausar
                      </button>
                      {confirmBulkCmdDelete ? (
                        <>
                          <button
                            type="button"
                            disabled={Boolean(busyKey)}
                            onClick={() => void handleBulkCommands('delete')}
                            className="px-2.5 py-1 rounded-md bg-red-600 text-white font-semibold cursor-pointer"
                          >
                            Confirmar exclusão
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmBulkCmdDelete(false)}
                            className="px-2 py-1 text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmBulkCmdDelete(true)}
                          className="px-2.5 py-1 rounded-md border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 font-medium cursor-pointer"
                        >
                          Excluir
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCommandIds([]);
                          setConfirmBulkCmdDelete(false);
                        }}
                        className="px-2 py-1 text-slate-500 dark:text-slate-400 cursor-pointer"
                      >
                        Limpar
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 pt-1">
                {filteredCommands.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    {brain.commands.length === 0
                      ? 'Nenhuma ordem cadastrada. Digite uma instrução acima para começar a adestrar seu mascote.'
                      : 'Nenhuma ordem encontrada para o filtro atual.'}
                  </p>
                ) : (
                  <>
                    <div className="pb-2 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <input
                        type="checkbox"
                        checked={
                          filteredCommands.length > 0 &&
                          filteredCommands.every((c) => selectedCommandIds.includes(c.id))
                        }
                        onChange={(e) =>
                          setSelectedCommandIds(
                            e.target.checked ? filteredCommands.map((c) => c.id) : [],
                          )
                        }
                        className="rounded border-slate-300 dark:border-slate-600 text-[#009966]"
                      />
                      <span>Selecionar todas visíveis ({filteredCommands.length})</span>
                    </div>
                    {filteredCommands.map((cmd) => (
                      <div
                        key={cmd.id}
                        className="py-3 flex items-start justify-between gap-4"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={selectedCommandIds.includes(cmd.id)}
                            onChange={() =>
                              setSelectedCommandIds((prev) =>
                                prev.includes(cmd.id)
                                  ? prev.filter((id) => id !== cmd.id)
                                  : [...prev, cmd.id],
                              )
                            }
                            aria-label={`Selecionar ordem ${cmd.commandText.slice(0, 30)}`}
                            className="mt-1 rounded border-slate-300 dark:border-slate-600 text-[#009966]"
                          />
                          <div className="space-y-1 min-w-0">
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              <span
                                className={
                                  cmd.priority === 'critica'
                                    ? 'font-semibold text-red-700 dark:text-red-400'
                                    : cmd.priority === 'alta'
                                      ? 'font-semibold text-amber-700 dark:text-amber-400'
                                      : 'font-medium text-slate-600 dark:text-slate-300'
                                }
                              >
                                {PRIORITY_LABELS[cmd.priority]}
                              </span>
                              <span aria-hidden="true"> · </span>
                              <span>{COMMAND_CATEGORY_LABELS[cmd.category]}</span>
                              <span aria-hidden="true"> · </span>
                              <span>{cmd.active ? 'Ativa' : 'Pausada'}</span>
                            </div>
                            <p
                              className={`text-sm leading-relaxed ${
                                cmd.active
                                  ? 'text-slate-900 dark:text-slate-100'
                                  : 'text-slate-400 dark:text-slate-500 line-through'
                              }`}
                            >
                              {cmd.commandText}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <StatusToggle
                            size="sm"
                            testId={`mascot-cmd-toggle-${cmd.id}`}
                            checked={cmd.active}
                            disabled={busyKey === `cmd_${cmd.id}`}
                            label={cmd.active ? `Desativar ordem: ${cmd.commandText}` : `Ativar ordem: ${cmd.commandText}`}
                            onChange={(next) => void handleToggleCommand(cmd.id, next)}
                          />
                          {confirmDeleteCmdId === cmd.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={busyKey === `del_cmd_${cmd.id}`}
                                onClick={() => void handleDeleteCommand(cmd.id)}
                                className="px-2 py-1 rounded-md bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCmdId(null)}
                                className="px-1.5 py-1 text-[11px] text-slate-500 dark:text-slate-400 cursor-pointer"
                              >
                                Não
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCmdId(cmd.id)}
                              aria-label="Remover ordem"
                              className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </section>

            {/* Readiness Checklist */}
            {readiness && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Checklist de Máquina de Vendas
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {readiness.completedCount} de {readiness.totalCount} concluídas
                  </span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {readiness.items.map((item) => (
                    <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                            item.done
                              ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{item.label}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">{item.detail}</div>
                        </div>
                      </div>
                      <span
                        className={`text-xs font-medium shrink-0 ${
                          item.done ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        {item.done ? 'Pronto' : 'Pendente'}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Right 5 cols: Sales DNA, Offer & PIX Closing Config */}
          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
          >
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                DNA Comercial & Fechamento no Caixa
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Configure identidade, nível de fechamento, frameworks de persuasão e a oferta que o
                mascote usa para converter.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nome do Mascote
                </label>
                <input
                  type="text"
                  value={mascotName}
                  onChange={(e) => setMascotName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Cargo Comercial
                </label>
                <input
                  type="text"
                  value={roleTitle}
                  onChange={(e) => setRoleTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Mascot Color Picker */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Cor do Mascote
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {AGENT_MASCOT_PRESETS.map((preset) => {
                  const selected = mascotId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setMascotId(preset.id)}
                      title={`${preset.name} — ${preset.personality}`}
                      className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                        selected ? 'border-slate-900 dark:border-white scale-110' : 'border-white dark:border-slate-800 shadow-xs'
                      }`}
                      style={{ backgroundColor: preset.colorHex }}
                    />
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Postura de Fechamento
                </label>
                <select
                  value={aggressionLevel}
                  onChange={(e) => setAggressionLevel(e.target.value as SalesAggressionLevel)}
                  className="w-full px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  <option value="consultivo">Consultivo (alto valor e confiança)</option>
                  <option value="equilibrado">Equilibrado (diagnóstico + fechamento)</option>
                  <option value="closer_agressivo">Closer Agressivo (foco total no caixa)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Objetivo de Conversão
                </label>
                <select
                  value={conversionGoal}
                  onChange={(e) => setConversionGoal(e.target.value as SalesConversionGoal)}
                  className="w-full px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  {CONVERSION_GOAL_CATALOG.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Sales Methodologies */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Metodologias de Vendas Ativas
              </label>
              <div className="space-y-1.5">
                {SALES_FRAMEWORK_CATALOG.map((fw) => {
                  const active = salesFrameworks.includes(fw.id);
                  return (
                    <label
                      key={fw.id}
                      className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                        active
                          ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/30'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => toggleFramework(fw.id)}
                        className="mt-0.5 rounded border-slate-300 dark:border-slate-600 text-[#009966]"
                      />
                      <div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{fw.name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">{fw.summary}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Oferta / Gancho de Fechamento (Garantia, Bônus ou Condição Hoje)
              </label>
              <textarea
                rows={2}
                value={closingOfferHook}
                onChange={(e) => setClosingOfferHook(e.target.value)}
                placeholder="Ex.: 5% OFF no PIX hoje ou 12x sem juros + implantação em 24h com garantia de 7 dias."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Instrução de Pagamento / Chave PIX / Link de Checkout
              </label>
              <textarea
                rows={2}
                value={checkoutOrPixInstruction}
                onChange={(e) => setCheckoutOrPixInstruction(e.target.value)}
                placeholder="Ex.: Chave PIX CNPJ 00.000.000/0001-00 ou link https://checkout.suaempresa.com.br — peça o comprovante para liberar."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Limites e Regras Invioláveis (1 por linha)
              </label>
              <textarea
                rows={2}
                value={forbiddenText}
                onChange={(e) => setForbiddenText(e.target.value)}
                placeholder="Nunca prometer desconto acima de 10% sem aprovação."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <button
              type="submit"
              disabled={busyKey === 'save_profile'}
              className="w-full py-2.5 px-4 rounded-lg bg-[#009966] hover:bg-[#007f54] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {busyKey === 'save_profile' ? 'Salvando DNA...' : 'Salvar DNA de Vendas no Mascote'}
            </button>
          </form>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: LIVROS, ARQUIVOS, SITES & TEXTOS                           */}
      {/* ================================================================= */}
      {tab === 'knowledge' && brain && (
        <div className="space-y-6">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex flex-col gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Alimentar a Inteligência do Mascote
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Todo conteúdo enviado é dividido em trechos indexados e consultado em tempo real
                  conforme a pergunta de cada lead no WhatsApp.
                </p>
              </div>

              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
                {(
                  [
                    { key: 'file', label: 'Enviar Arquivo / Livro', icon: FileUp },
                    { key: 'url', label: 'Ler Site / Página', icon: Globe },
                    { key: 'text', label: 'Colar Texto / Script', icon: MessageSquare },
                    { key: 'books', label: 'Clássicos de Vendas', icon: GraduationCap },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  const active = ingestMode === m.key;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setIngestMode(m.key)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {ingestMode === 'file' && (
              <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Título personalizado (opcional)
                    </label>
                    <input
                      type="text"
                      value={fileTitle}
                      onChange={(e) => setFileTitle(e.target.value)}
                      placeholder="Ex.: Livro de Vendas da Empresa / Tabela 2026"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Tipo de Material
                    </label>
                    <select
                      value={fileType}
                      onChange={(e) => setFileType(e.target.value as TrainingMaterialType)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      <option value="livro">Livro / E-book / Manual</option>
                      <option value="arquivo">Documento / PDF / FAQ</option>
                      <option value="catalogo_precos">Tabela de Preços / Catálogo CSV</option>
                      <option value="script_vendas">Script de Abordagem e Fechamento</option>
                    </select>
                  </div>
                </div>

                <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-6 text-center space-y-2 bg-slate-50/50 dark:bg-slate-800/40">
                  <FileUp className="w-7 h-7 text-slate-400 mx-auto" />
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    Envie livros, PDFs de texto, planilhas CSV, Markdown ou scripts (.txt)
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Formatos permitidos: .pdf, .txt, .md, .csv, .json · Até 2 MB por arquivo
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".txt,.md,.markdown,.csv,.json,.pdf,text/plain,text/markdown,text/csv,application/pdf"
                    onChange={(e) => void handleFileChange(e)}
                    className="hidden"
                  />
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={busyKey === 'upload_file'}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#009966] hover:bg-[#007f54] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <FileUp className="w-3.5 h-3.5" />
                      <span>
                        {busyKey === 'upload_file'
                          ? 'Extraindo e indexando...'
                          : 'Selecionar Arquivo do Computador'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {ingestMode === 'url' && (
              <form
                onSubmit={(e) => void handleIngestUrl(e)}
                className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800"
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Endereço HTTPS do Site, Página de Vendas, FAQ ou Blog *
                    </label>
                    <input
                      type="url"
                      required
                      value={siteUrl}
                      onChange={(e) => setSiteUrl(e.target.value)}
                      placeholder="https://suaempresa.com.br/oferta"
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Título (opcional)
                    </label>
                    <input
                      type="text"
                      value={siteTitle}
                      onChange={(e) => setSiteTitle(e.target.value)}
                      placeholder="Ex.: Página de Preços"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Leitura segura via HTTPS público; títulos, ofertas e argumentos são absorvidos
                    automaticamente.
                  </span>
                  <button
                    type="submit"
                    disabled={busyKey === 'ingest_url'}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#009966] hover:bg-[#007f54] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>{busyKey === 'ingest_url' ? 'Lendo página...' : 'Absorver Site Agora'}</span>
                  </button>
                </div>
              </form>
            )}

            {ingestMode === 'text' && (
              <form
                onSubmit={(e) => void handleAddTextMaterial(e)}
                className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800"
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Título do Texto, Livro ou Script *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      value={textTitle}
                      onChange={(e) => setTextTitle(e.target.value)}
                      placeholder="Ex.: Script de Fechamento + Garantia e Depoimentos"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Categoria
                    </label>
                    <select
                      value={textType}
                      onChange={(e) => setTextType(e.target.value as TrainingMaterialType)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      <option value="script_vendas">Script de Vendas</option>
                      <option value="livro">Resumo / Capítulo de Livro</option>
                      <option value="catalogo_precos">Tabela de Preços & Condições</option>
                      <option value="texto">Conhecimento / FAQ / Cases</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Conteúdo Completo (até 60.000 caracteres) *
                  </label>
                  <textarea
                    rows={6}
                    required
                    minLength={20}
                    value={textBody}
                    onChange={(e) => setTextBody(e.target.value)}
                    placeholder="Cole capítulos de livros de vendas, tabela de preços, diferenciais, garantias, depoimentos ou roteiros de fechamento..."
                    className="w-full px-3.5 py-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 leading-relaxed"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busyKey === 'add_text'}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#009966] hover:bg-[#007f54] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{busyKey === 'add_text' ? 'Indexando...' : 'Ensinar ao Mascote'}</span>
                  </button>
                </div>
              </form>
            )}

            {ingestMode === 'books' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                {SALES_BOOK_PRESETS.map((preset) => {
                  const alreadyInstalled = brain.materials.some((m) => m.title === preset.title);
                  return (
                    <div
                      key={preset.id}
                      className="border border-slate-200 dark:border-slate-700 rounded-xl p-4 flex flex-col justify-between gap-3 bg-white dark:bg-slate-900"
                    >
                      <div className="space-y-1">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {preset.author} · {MATERIAL_TYPE_LABELS[preset.type]}
                        </div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">{preset.title}</h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{preset.summary}</p>
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => void handleInstallBookPreset(preset.id)}
                          disabled={busyKey === `preset_${preset.id}`}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                            alreadyInstalled
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                              : 'bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-700 text-white'
                          }`}
                        >
                          {alreadyInstalled ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Absorvido</span>
                            </>
                          ) : (
                            <>
                              <BookOpen className="w-3.5 h-3.5" />
                              <span>Ensinar este Livro</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Absorbed Knowledge Library Table */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Biblioteca de Inteligência do Mascote ({brain.materials.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Ative ou pause qualquer livro, arquivo, site ou script sem perder o histórico.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={materialSearch}
                    onChange={(e) => setMaterialSearch(e.target.value)}
                    placeholder="Filtrar materiais..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  {(
                    [
                      { key: 'todos', label: 'Todos' },
                      { key: 'ativas', label: 'Ativos' },
                      { key: 'pausadas', label: 'Pausados' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.key}
                      type="button"
                      onClick={() => setMaterialStatusFilter(st.key)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                        materialStatusFilter === st.key
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {selectedMaterialIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs">
                <span className="font-semibold text-emerald-900 dark:text-emerald-200">
                  {selectedMaterialIds.length} material(is) selecionado(s)
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={Boolean(busyKey)}
                    onClick={() => void handleBulkMaterials('enable')}
                    className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Ativar
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyKey)}
                    onClick={() => void handleBulkMaterials('disable')}
                    className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Pausar
                  </button>
                  {confirmBulkMatDelete ? (
                    <>
                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() => void handleBulkMaterials('delete')}
                        className="px-2.5 py-1 rounded-md bg-red-600 text-white font-semibold cursor-pointer"
                      >
                        Confirmar exclusão
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmBulkMatDelete(false)}
                        className="px-2 py-1 text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmBulkMatDelete(true)}
                      className="px-2.5 py-1 rounded-md border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 font-medium cursor-pointer"
                    >
                      Excluir
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMaterialIds([]);
                      setConfirmBulkMatDelete(false);
                    }}
                    className="px-2 py-1 text-slate-500 dark:text-slate-400 cursor-pointer"
                  >
                    Limpar
                  </button>
                </div>
              </div>
            )}

            {filteredMaterials.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-8 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {brain.materials.length === 0
                    ? 'Nenhum material na memória do mascote ainda'
                    : 'Nenhum material encontrado para o filtro atual'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Envie um arquivo, absorva seu site ou instale um dos livros clássicos de vendas
                  acima para multiplicar a conversão do seu bot.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 pr-2 w-8">
                        <input
                          type="checkbox"
                          checked={
                            filteredMaterials.length > 0 &&
                            filteredMaterials.every((m) => selectedMaterialIds.includes(m.id))
                          }
                          onChange={(e) =>
                            setSelectedMaterialIds(
                              e.target.checked ? filteredMaterials.map((m) => m.id) : [],
                            )
                          }
                          aria-label="Selecionar todos os materiais"
                          className="rounded border-slate-300 dark:border-slate-600 text-[#009966]"
                        />
                      </th>
                      <th className="py-2.5 pr-4">Material</th>
                      <th className="py-2.5 px-3">Tipo & Origem</th>
                      <th className="py-2.5 px-3 text-right">Volume Indexado</th>
                      <th className="py-2.5 pl-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {filteredMaterials.map((mat) => (
                      <tr key={mat.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 pr-2">
                          <input
                            type="checkbox"
                            checked={selectedMaterialIds.includes(mat.id)}
                            onChange={() =>
                              setSelectedMaterialIds((prev) =>
                                prev.includes(mat.id)
                                  ? prev.filter((id) => id !== mat.id)
                                  : [...prev, mat.id],
                              )
                            }
                            aria-label={`Selecionar ${mat.title}`}
                            className="rounded border-slate-300 dark:border-slate-600 text-[#009966]"
                          />
                        </td>
                        <td className="py-3 pr-4 max-w-md">
                          <div
                            className={`font-semibold ${
                              mat.enabled
                                ? 'text-slate-900 dark:text-slate-100'
                                : 'text-slate-400 dark:text-slate-500 line-through'
                            }`}
                          >
                            {mat.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {mat.summary}
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                          <div>{MATERIAL_TYPE_LABELS[mat.type]}</div>
                          <div className="text-[11px] text-slate-400 truncate max-w-[180px]">
                            {mat.sourceLabel}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-200">
                          <div>{mat.wordCount.toLocaleString('pt-BR')} palavras</div>
                          <div className="text-[11px] text-slate-400">
                            {mat.chunks.length} trechos · {formatDateTimeBR(mat.createdAt)}
                          </div>
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <StatusToggle
                              size="sm"
                              testId={`mascot-mat-toggle-${mat.id}`}
                              checked={mat.enabled}
                              disabled={busyKey === `mat_${mat.id}`}
                              label={mat.enabled ? `Desativar material: ${mat.title}` : `Ativar material: ${mat.title}`}
                              onChange={(next) => void handleToggleMaterial(mat.id, next)}
                            />
                            {confirmDeleteMatId === mat.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={busyKey === `del_mat_${mat.id}`}
                                  onClick={() => void handleDeleteMaterial(mat.id)}
                                  className="px-2 py-1 rounded-md bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteMatId(null)}
                                  className="px-1.5 py-1 text-[11px] text-slate-500 dark:text-slate-400 cursor-pointer"
                                >
                                  Não
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteMatId(mat.id)}
                                aria-label="Excluir material"
                                className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: QUEBRA DE OBJEÇÕES                                         */}
      {/* ================================================================= */}
      {tab === 'objections' && brain && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleAddObjection(e)}
            className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Nova Quebra de Objeção
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Ensine o mascote exatamente como virar o jogo quando um cliente travar na compra.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                O que o cliente costuma dizer (Gatilho) *
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={objTrigger}
                onChange={(e) => setObjTrigger(e.target.value)}
                placeholder="Ex.: Preciso esperar virar o cartão / Não confio em comprar online"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Resposta Vencedora do Mascote *
              </label>
              <textarea
                rows={4}
                required
                minLength={10}
                value={objResponse}
                onChange={(e) => setObjResponse(e.target.value)}
                placeholder="Valide a preocupação, traga prova/garantia concreta e reforce o valor..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Pergunta de Fechamento (Retomar controle)
              </label>
              <input
                type="text"
                value={objClosingQuestion}
                onChange={(e) => setObjClosingQuestion(e.target.value)}
                placeholder="Ex.: Quer reservar com um sinal no PIX hoje para travar esse preço?"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <button
              type="submit"
              disabled={busyKey === 'add_obj'}
              className="w-full py-2.5 px-4 rounded-lg bg-[#009966] hover:bg-[#007f54] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {busyKey === 'add_obj' ? 'Salvando...' : 'Adicionar Quebra de Objeção'}
            </button>
          </form>

          <section className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Arsenal de Objeções Calibrado ({brain.objections.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-48">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={objectionSearch}
                    onChange={(e) => setObjectionSearch(e.target.value)}
                    placeholder="Buscar objeção..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  {(
                    [
                      { key: 'todos', label: 'Todas' },
                      { key: 'ativas', label: 'Ativas' },
                      { key: 'pausadas', label: 'Pausadas' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.key}
                      type="button"
                      onClick={() => setObjectionStatusFilter(st.key)}
                      className={`px-2 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                        objectionStatusFilter === st.key
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {selectedObjectionIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs">
                <span className="font-semibold text-emerald-900 dark:text-emerald-200">
                  {selectedObjectionIds.length} selecionada(s)
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={Boolean(busyKey)}
                    onClick={() => void handleBulkObjections('enable')}
                    className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Ativar
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyKey)}
                    onClick={() => void handleBulkObjections('disable')}
                    className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Pausar
                  </button>
                  {confirmBulkObjDelete ? (
                    <>
                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() => void handleBulkObjections('delete')}
                        className="px-2.5 py-1 rounded-md bg-red-600 text-white font-semibold cursor-pointer"
                      >
                        Confirmar exclusão
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmBulkObjDelete(false)}
                        className="px-2 py-1 text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmBulkObjDelete(true)}
                      className="px-2.5 py-1 rounded-md border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 font-medium cursor-pointer"
                    >
                      Excluir
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedObjectionIds([]);
                      setConfirmBulkObjDelete(false);
                    }}
                    className="px-2 py-1 text-slate-500 dark:text-slate-400 cursor-pointer"
                  >
                    Limpar
                  </button>
                </div>
              </div>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredObjections.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Nenhuma objeção encontrada para o filtro atual.
                </p>
              ) : (
                <>
                  <div className="pb-2 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <input
                      type="checkbox"
                      checked={
                        filteredObjections.length > 0 &&
                        filteredObjections.every((o) => selectedObjectionIds.includes(o.id))
                      }
                      onChange={(e) =>
                        setSelectedObjectionIds(
                          e.target.checked ? filteredObjections.map((o) => o.id) : [],
                        )
                      }
                      className="rounded border-slate-300 dark:border-slate-600 text-[#009966]"
                    />
                    <span>Selecionar todas visíveis ({filteredObjections.length})</span>
                  </div>
                  {filteredObjections.map((obj) => (
                    <div key={obj.id} className="py-4 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={selectedObjectionIds.includes(obj.id)}
                            onChange={() =>
                              setSelectedObjectionIds((prev) =>
                                prev.includes(obj.id)
                                  ? prev.filter((id) => id !== obj.id)
                                  : [...prev, obj.id],
                              )
                            }
                            aria-label={`Selecionar objeção ${obj.triggerPhrase}`}
                            className="mt-1 rounded border-slate-300 dark:border-slate-600 text-[#009966]"
                          />
                          <div>
                            <div className={`text-sm font-bold ${obj.enabled ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500 line-through'}`}>
                              “{obj.triggerPhrase}”
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              Palavras-gatilho: {obj.triggerKeywords.join(', ')} ·{' '}
                              {obj.enabled ? 'Ativa' : 'Pausada'}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <StatusToggle
                            size="sm"
                            testId={`mascot-obj-toggle-${obj.id}`}
                            checked={obj.enabled}
                            disabled={busyKey === `obj_${obj.id}`}
                            label={obj.enabled ? `Desativar objeção: ${obj.triggerPhrase}` : `Ativar objeção: ${obj.triggerPhrase}`}
                            onChange={(next) => void handleToggleObjection(obj.id, next)}
                          />
                          {confirmDeleteObjId === obj.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={busyKey === `del_obj_${obj.id}`}
                                onClick={() => void handleDeleteObjection(obj.id)}
                                className="px-2 py-1 rounded-md bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteObjId(null)}
                                className="px-1.5 py-1 text-[11px] text-slate-500 dark:text-slate-400 cursor-pointer"
                              >
                                Não
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteObjId(obj.id)}
                              aria-label="Excluir objeção"
                              className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed pl-6">{obj.winningResponse}</p>
                      {obj.closingQuestion && (
                        <p className="text-xs font-medium text-[#009966] dark:text-emerald-400 pl-6">
                          Fechamento: {obj.closingQuestion}
                        </p>
                      )}
                    </div>
                  ))}
                </>
              )}
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: ARENA DE CONVERSÃO (TESTAR & CORRIGIR MASCOTE)             */}
      {/* ================================================================= */}
      {tab === 'sparring' && brain && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Arena de Conversão — Teste seu Mascote como um Comprador Difícil
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Simule objeções reais de clientes. Veja exatamente quais livros, sites e ordens o
                mascote usou — e corrija qualquer resposta em 1 clique.
              </p>
            </div>
            {brain.sparringHistory.length > 0 && (
              confirmClearSparring ? (
                <div className="inline-flex items-center gap-2 self-start">
                  <button
                    type="button"
                    disabled={busyKey === 'clear_sparring'}
                    onClick={() => void handleClearSparring()}
                    className="px-3 py-1 rounded-md bg-red-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Confirmar limpeza
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearSparring(false)}
                    className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearSparring(true)}
                  className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer self-start"
                >
                  Limpar histórico
                </button>
              )
            )}
          </div>

          {/* 1-click buyer pressure tests */}
          <div className="flex flex-wrap items-center gap-2">
            {SPARRING_QUICK_PROMPTS.map((item) => (
              <button
                key={item.label}
                type="button"
                disabled={busyKey === 'sparring'}
                onClick={() => void handleRunSparring(item.text)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
              >
                {item.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleRunSparring();
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              value={sparringInput}
              onChange={(e) => setSparringInput(e.target.value)}
              placeholder="Simule uma mensagem de cliente (ex.: 'Tá muito caro, faz por metade?')"
              className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#009966]/25 focus:border-[#009966]"
            />
            <button
              type="submit"
              disabled={busyKey === 'sparring' || sparringInput.trim().length < 2}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#009966] hover:bg-[#007f54] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{busyKey === 'sparring' ? 'Mascote respondendo...' : 'Testar Resposta'}</span>
            </button>
          </form>

          {/* Sparring Feed */}
          {brain.sparringHistory.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-8 text-center space-y-1.5">
              <Target className="w-6 h-6 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Clique em um cenário acima ou envie uma objeção para testar seu mascote
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                A Arena usa exatamente o mesmo cérebro adestrado que responde no seu WhatsApp.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
              {brain.sparringHistory.map((turn) => (
                <div key={turn.id} className="py-5 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-2 flex-1">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        <strong className="text-slate-700 dark:text-slate-200">Lead simulado</strong>
                        <span aria-hidden="true"> · </span>
                        <span>{formatDateTimeBR(turn.createdAt)}</span>
                      </div>
                      <p className="text-sm text-slate-800 dark:text-slate-100 bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 rounded-lg px-3.5 py-2.5">
                        {turn.buyerMessage}
                      </p>

                      <div className="flex items-start gap-3 pt-1">
                        <AgentMascot
                          mascotId={mascotId}
                          faceSpec={customFaceSpec || undefined}
                          size={40}
                          showFeet={false}
                        />
                        <div className="flex-1 space-y-2">
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            <strong className="text-slate-900 dark:text-white">{mascotName}</strong>
                            <span aria-hidden="true"> · </span>
                            <span>{turn.providerUsed}</span>
                            <span aria-hidden="true"> · </span>
                            <span>{turn.appliedCommandsCount} ordens aplicadas</span>
                          </div>
                          <p className="text-sm text-slate-900 dark:text-emerald-100 bg-emerald-50/50 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/70 rounded-lg px-3.5 py-2.5 leading-relaxed">
                            {turn.mascotReply}
                          </p>

                          {/* Sources & Conversion Signals (Clean unboxed metadata) */}
                          <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                              <span
                                className={
                                  turn.conversionSignals.hasClosingCta
                                    ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                    : 'text-amber-700 dark:text-amber-400 font-medium'
                                }
                              >
                                {turn.conversionSignals.hasClosingCta
                                  ? 'CTA de fechamento presente'
                                  : 'Sem CTA de fechamento'}
                              </span>
                              <span
                                className={
                                  turn.conversionSignals.hasAdvancingQuestion
                                    ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                    : 'text-amber-700 dark:text-amber-400 font-medium'
                                }
                              >
                                {turn.conversionSignals.hasAdvancingQuestion
                                  ? 'Pergunta de avanço OK'
                                  : 'Sem pergunta de avanço'}
                              </span>
                              <span>
                                {turn.conversionSignals.conciseForWhatsapp
                                  ? 'Tamanho ideal p/ WhatsApp'
                                  : 'Resposta longa'}
                              </span>
                            </div>
                            {(turn.citedMaterialTitles.length > 0 ||
                              turn.matchedObjections.length > 0) && (
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-700 dark:text-slate-300">
                                {turn.citedMaterialTitles.length > 0 && (
                                  <span>
                                    Consultou: {turn.citedMaterialTitles.join(', ')}
                                  </span>
                                )}
                                {turn.matchedObjections.length > 0 && (
                                  <span>
                                    Objeção: {turn.matchedObjections.join(', ')}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          {/* 1-click Coach Correction */}
                          {coachOrderForTurn === turn.id ? (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <input
                                type="text"
                                value={coachOrderText}
                                onChange={(e) => setCoachOrderText(e.target.value)}
                                placeholder="Diga ao mascote como responder melhor na próxima vez..."
                                className="flex-1 min-w-[240px] px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                              />
                              <button
                                type="button"
                                onClick={() => void handleSaveCoachCorrection(turn.id)}
                                disabled={busyKey === `coach_${turn.id}`}
                                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                              >
                                Gravar Ordem
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCoachOrderForTurn(null);
                                  setCoachOrderText('');
                                }}
                                className="px-2.5 py-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <div>
                              <button
                                type="button"
                                onClick={() => {
                                  setCoachOrderForTurn(turn.id);
                                  setCoachOrderText('');
                                }}
                                className="text-xs font-semibold text-[#009966] dark:text-emerald-400 hover:underline cursor-pointer"
                              >
                                Corrigir resposta e ensinar nova ordem
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {showCustomizer && (
        <AgentMascotCustomizerModal
          agent={syntheticMascotMember}
          fallbackIndex={0}
          onClose={() => setShowCustomizer(false)}
          onApply={(payload) => void handleApplyMascotLook(payload)}
        />
      )}
    </div>
  );
}
