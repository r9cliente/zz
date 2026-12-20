import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { MascotDuo } from './BrandMascots';
import {
  AlertTriangle,
  Bot,
  Check,
  CheckSquare,
  ChevronDown,
  Clock,
  Copy,
  Download,
  ImagePlus,
  Lock,
  Mic,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Reply,
  Search,
  Send,
  ShoppingBag,
  Sparkles,
  Square,
  Upload,
  User,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import {
  formatBRL,
  type Invoice,
  type Lead,
  type LeadStage,
  type MessageMediaType,
} from '../../shared/consortium';
import type { NichePreset } from '../../shared/niches';
import type { RankedCatalogProduct } from '../../shared/catalog';
import { isLeadLost } from '../../shared/crm';
import {
  computeLeadSlaStatus,
  computeSlaQueueSummary,
  sortLeadsBySlaUrgency,
  type BulkLeadAction,
  type SlaThresholds,
} from '../../shared/teamOps';
import {
  COLLABORATOR_SNIPPETS,
  composeMessageWithQuote,
  computeInboxQueueCounts,
  computeNewMessageEntrances,
  filterInboxLeads,
  filterThreadMessages,
  formatConversationTranscript,
  formatQuotedReplyPreview,
  interpolateCollaboratorTemplate,
  isLeadWaitingReply,
  isThreadNearBottom,
  matchSlashCommands,
  type InboxQueueFilter,
  type MessageEntranceSpec,
  type ThreadMessageFilter,
} from '../../shared/inbox';
import { CollaboratorSidePanel } from './CollaboratorSidePanel';
import type { AgentTeamMember } from '../../shared/agentPlatform';
import type { CustomLeadField } from '../../shared/customLeadFields';
import type { CustomLeadFieldWritePayload } from '../api';

interface ConversationsViewProps {
  activeNiche: NichePreset;
  leads: Lead[];
  invoices: Invoice[];
  selectedLeadId: string | null;
  operatorName: string;
  geminiConfigured: boolean;
  whatsappConnected: boolean;
  isWhatsAppBusinessActive?: boolean;
  catalogPrioritized?: boolean;
  catalogItems?: RankedCatalogProduct[];
  customFields?: CustomLeadField[];
  agents?: AgentTeamMember[];
  onCreateCustomField?: (payload: CustomLeadFieldWritePayload) => Promise<void>;
  onUpdateCustomField?: (
    fieldId: string,
    patch: Partial<CustomLeadFieldWritePayload>,
  ) => Promise<void>;
  onRecordCatalogOffer?: (itemId: string) => Promise<void>;
  onSelectLead: (leadId: string) => void;
  onToggleAi: (leadId: string, paused: boolean) => Promise<void>;
  onUpdateLead: (
    leadId: string,
    patch: Partial<{
      stage: LeadStage;
      aiPaused: boolean;
      assignee: string;
      tags: string[];
      followUpAt: string;
      notes: string;
      customFields: Record<string, string>;
    }>,
  ) => Promise<void>;
  onRequestCopilot: (
    leadId: string,
    payload: { mode: 'suggest_reply' | 'summarize' | 'improve_draft'; draft?: string },
  ) => Promise<{ text: string; usedLiveAi: boolean; providerName?: string }>;
  onCreateAndSendPix: (payload: {
    leadId: string;
    customerName: string;
    description: string;
    amount: number;
    dueDate: string;
  }) => Promise<void>;
  onSendMessage: (
    leadId: string,
    payload: {
      text: string;
      sender: 'cliente' | 'corretor';
      triggerAi: boolean;
      mediaType?: MessageMediaType;
      mediaBase64?: string;
      mediaMimeType?: string;
      sendAsVoiceTts?: boolean;
      isInternalNote?: boolean;
      authorName?: string;
    },
  ) => Promise<string | null>;
  slaThresholds?: SlaThresholds;
  onBulkAction?: (payload: {
    leadIds: string[];
    action: BulkLeadAction;
    stage?: LeadStage;
    assignee?: string;
    tags?: string[];
  }) => Promise<{ updatedCount: number; deletedCount: number; skippedCount: number }>;
}

interface PendingAttachment {
  mediaType: 'image' | 'audio';
  base64: string;
  mimeType: string;
  previewUrl: string;
  fileName: string;
}

interface QuotedReply {
  messageId: string;
  authorLabel: string;
  snippet: string;
}

type ComposerMode = 'corretor' | 'nota_interna' | 'cliente';

export function ConversationsView({
  activeNiche,
  leads,
  invoices,
  selectedLeadId,
  operatorName,
  geminiConfigured,
  whatsappConnected,
  isWhatsAppBusinessActive = false,
  catalogPrioritized = true,
  catalogItems = [],
  customFields = [],
  agents = [],
  onCreateCustomField,
  onUpdateCustomField,
  onRecordCatalogOffer,
  onSelectLead,
  onToggleAi,
  onUpdateLead,
  onRequestCopilot,
  onCreateAndSendPix,
  onSendMessage,
  slaThresholds,
  onBulkAction,
}: ConversationsViewProps) {
  const [inboxSearch, setInboxSearch] = useState('');
  const [headerSearchFocused, setHeaderSearchFocused] = useState(false);
  const [queueFilter, setQueueFilter] = useState<InboxQueueFilter>('todas');
  const [sortByUrgency, setSortByUrgency] = useState(false);
  const [batchMode, setBatchMode] = useState(false);
  const [batchSelectedIds, setBatchSelectedIds] = useState<string[]>([]);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchNotice, setBatchNotice] = useState<string | null>(null);
  const [sidePanelOpen, setSidePanelOpen] = useState(true);

  const [threadSearchOpen, setThreadSearchOpen] = useState(false);
  const [threadSearch, setThreadSearch] = useState('');
  const [threadFilter, setThreadFilter] = useState<ThreadMessageFilter>('todas');
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const [dropActive, setDropActive] = useState(false);

  const effectiveSlaThresholds = useMemo<SlaThresholds>(
    () => slaThresholds ?? { warningMinutes: 15, criticalMinutes: 60 },
    [slaThresholds],
  );
  const slaQueueSummary = useMemo(
    () => computeSlaQueueSummary(leads, effectiveSlaThresholds),
    [leads, effectiveSlaThresholds],
  );
  const queueCounts = useMemo(() => computeInboxQueueCounts(leads), [leads]);
  const filteredInbox = useMemo(() => {
    const base = filterInboxLeads(leads, inboxSearch, queueFilter);
    return sortByUrgency ? sortLeadsBySlaUrgency(base, effectiveSlaThresholds) : base;
  }, [leads, inboxSearch, queueFilter, sortByUrgency, effectiveSlaThresholds]);

  const toggleBatchId = (id: string) => {
    setBatchSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const runInboxBulk = async (payload: {
    action: BulkLeadAction;
    stage?: LeadStage;
    assignee?: string;
    tags?: string[];
  }) => {
    if (!onBulkAction || batchSelectedIds.length === 0) return;
    setBatchBusy(true);
    setBatchNotice(null);
    try {
      const res = await onBulkAction({ leadIds: batchSelectedIds, ...payload });
      setBatchSelectedIds([]);
      setBatchNotice(
        `${res.updatedCount} conversa${res.updatedCount === 1 ? '' : 's'} atualizada${res.updatedCount === 1 ? '' : 's'}.`,
      );
    } catch (err) {
      setBatchNotice(err instanceof Error ? err.message : 'Erro ao executar ação em lote.');
    } finally {
      setBatchBusy(false);
    }
  };

  const activeLead =
    leads.find((l) => l.id === selectedLeadId) ?? filteredInbox[0] ?? leads[0] ?? null;

  const activeLeadInvoices = useMemo(() => {
    if (!activeLead) return [];
    return invoices.filter(
      (inv) =>
        inv.leadId === activeLead.id ||
        inv.customerName.trim().toLowerCase() === activeLead.name.trim().toLowerCase(),
    );
  }, [activeLead, invoices]);

  const topCatalogOffers = useMemo(
    () => catalogItems.filter((item) => item.isEligibleForSales).slice(0, 3),
    [catalogItems],
  );

  const [draft, setDraft] = useState('');
  const [quotedReply, setQuotedReply] = useState<QuotedReply | null>(null);
  const [composerMode, setComposerMode] = useState<ComposerMode>('corretor');
  const [sendAsVoiceTts, setSendAsVoiceTts] = useState(false);
  const [attachment, setAttachment] = useState<PendingAttachment | null>(null);
  const [recording, setRecording] = useState(false);
  const [sending, setSending] = useState(false);
  const [copilotBusy, setCopilotBusy] = useState<'suggest' | 'improve' | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const [recentEntrances, setRecentEntrances] = useState<Record<string, MessageEntranceSpec>>({});
  const [unreadBelowCount, setUnreadBelowCount] = useState(0);

  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const draftsByLeadRef = useRef<Record<string, string>>({});
  const quotesByLeadRef = useRef<Record<string, QuotedReply | null>>({});
  const prevLeadIdRef = useRef<string | null>(activeLead?.id ?? null);
  const prevMessageIdsRef = useRef<string[]>(activeLead ? activeLead.messages.map((m) => m.id) : []);
  const isNearBottomRef = useRef<boolean>(true);
  const forceScrollNextRef = useRef<boolean>(false);
  const entranceCleanupTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  const categoryMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of activeNiche.categories) map[c.id] = c.label;
    return map;
  }, [activeNiche]);

  const activeCategoryLabel = activeLead ? (categoryMap[activeLead.category] ?? activeLead.category) : '';
  const activeStageLabel = activeLead ? (activeNiche.stageLabels[activeLead.stage] ?? activeLead.stage) : '';

  const visibleMessages = useMemo(() => {
    if (!activeLead) return [];
    return filterThreadMessages(activeLead.messages, threadSearch, threadFilter);
  }, [activeLead, threadSearch, threadFilter]);

  const slashCommands = useMemo(() => {
    if (!activeLead || composerMode === 'nota_interna') return [];
    return matchSlashCommands({
      draft,
      snippets: COLLABORATOR_SNIPPETS,
      quickReplies: activeNiche.quickReplies,
      lead: activeLead,
      categoryLabel: activeCategoryLabel,
      stageLabel: activeStageLabel,
    });
  }, [activeLead, composerMode, draft, activeNiche.quickReplies, activeCategoryLabel, activeStageLabel]);

  useEffect(() => {
    setSlashIndex(0);
  }, [slashCommands.length, draft]);

  const scrollThreadToBottom = (smooth: boolean) => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth && !prefersReducedMotion ? 'smooth' : 'auto',
    });
    isNearBottomRef.current = true;
    setUnreadBelowCount(0);
  };

  const handleThreadScroll = () => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const nearBottom = isThreadNearBottom({
      scrollTop: el.scrollTop,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
    });
    isNearBottomRef.current = nearBottom;
    if (nearBottom) {
      setUnreadBelowCount(0);
    }
  };

  useEffect(() => {
    return () => {
      if (entranceCleanupTimerRef.current !== null) {
        window.clearTimeout(entranceCleanupTimerRef.current);
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const currentLeadId = activeLead?.id ?? null;
    const currentMessages = activeLead?.messages ?? [];
    const switchedLead = prevLeadIdRef.current !== currentLeadId;

    if (switchedLead) {
      prevLeadIdRef.current = currentLeadId;
      prevMessageIdsRef.current = currentMessages.map((m) => m.id);
      setRecentEntrances({});
      setUnreadBelowCount(0);
      setThreadSearch('');
      setThreadFilter('todas');
      setThreadSearchOpen(false);
      setDraft(currentLeadId ? (draftsByLeadRef.current[currentLeadId] ?? '') : '');
      setQuotedReply(currentLeadId ? (quotesByLeadRef.current[currentLeadId] ?? null) : null);
      isNearBottomRef.current = true;
      forceScrollNextRef.current = false;
      requestAnimationFrame(() => scrollThreadToBottom(false));
      return;
    }

    const arrivals = computeNewMessageEntrances({
      previousLeadId: prevLeadIdRef.current,
      currentLeadId,
      previousMessageIds: prevMessageIdsRef.current,
      currentMessages,
    });

    prevMessageIdsRef.current = currentMessages.map((m) => m.id);

    if (arrivals.length > 0) {
      setRecentEntrances((prev) => {
        const next = { ...prev };
        for (const item of arrivals) {
          next[item.messageId] = item;
        }
        return next;
      });

      if (entranceCleanupTimerRef.current !== null) {
        window.clearTimeout(entranceCleanupTimerRef.current);
      }
      entranceCleanupTimerRef.current = window.setTimeout(() => {
        setRecentEntrances({});
        entranceCleanupTimerRef.current = null;
      }, 750);

      if (isNearBottomRef.current || forceScrollNextRef.current) {
        forceScrollNextRef.current = false;
        requestAnimationFrame(() => scrollThreadToBottom(true));
      } else {
        setUnreadBelowCount((count) => count + arrivals.length);
      }
    }
  }, [activeLead?.id, activeLead?.messages]);

  useEffect(() => {
    if (sending && isNearBottomRef.current) {
      requestAnimationFrame(() => scrollThreadToBottom(true));
    }
  }, [sending]);

  const updateDraftForActiveLead = (nextDraft: string) => {
    setDraft(nextDraft);
    if (activeLead) {
      draftsByLeadRef.current[activeLead.id] = nextDraft;
    }
  };

  const updateQuoteForActiveLead = (nextQuote: QuotedReply | null) => {
    setQuotedReply(nextQuote);
    if (activeLead) {
      quotesByLeadRef.current[activeLead.id] = nextQuote;
    }
  };

  const clearAttachment = () => {
    if (attachment?.previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(attachment.previewUrl);
    }
    setAttachment(null);
  };

  const attachFile = (file: File, mediaType: 'image' | 'audio') => {
    if (file.size > 15 * 1024 * 1024) {
      setFeedbackError('Arquivo muito grande (limite de 15 MB).');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      clearAttachment();
      setAttachment({
        mediaType,
        base64: result,
        mimeType: file.type || (mediaType === 'image' ? 'image/png' : 'audio/mpeg'),
        previewUrl: URL.createObjectURL(file),
        fileName: file.name || (mediaType === 'image' ? 'imagem-colada.png' : 'audio-anexado.mp3'),
      });
      if (composerMode === 'nota_interna') {
        setComposerMode('corretor');
      }
      setFeedbackError(null);
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>, mediaType: 'image' | 'audio') => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    attachFile(file, mediaType);
  };

  const handleComposerPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items ?? []);
    const imageItem = items.find((item) => item.type.startsWith('image/'));
    if (!imageItem) return;
    const file = imageItem.getAsFile();
    if (!file) return;
    e.preventDefault();
    attachFile(file, 'image');
  };

  const handleDragOver = (e: DragEvent<HTMLElement>) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
      setDropActive(true);
    }
  };

  const handleDragLeave = (e: DragEvent<HTMLElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setDropActive(false);
  };

  const handleDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    setDropActive(false);
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    if (file.type.startsWith('image/')) {
      attachFile(file, 'image');
    } else if (file.type.startsWith('audio/')) {
      attachFile(file, 'audio');
    } else {
      setFeedbackError('Formato não suportado para anexo rápido. Envie uma imagem ou áudio.');
    }
  };

  const toggleRecording = async () => {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setFeedbackError('Gravação pelo microfone não suportada neste navegador. Use o botão de anexar áudio.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      recordedChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordedChunksRef.current, { type: mimeType });
        const reader = new FileReader();
        reader.onload = () => {
          const result = typeof reader.result === 'string' ? reader.result : '';
          if (!result) return;
          clearAttachment();
          setAttachment({
            mediaType: 'audio',
            base64: result,
            mimeType,
            previewUrl: URL.createObjectURL(blob),
            fileName: 'gravacao-voz.webm',
          });
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setFeedbackError(null);
    } catch {
      setFeedbackError('Permissão de microfone negada. Você pode anexar um arquivo de áudio (.ogg, .mp3 ou .wav).');
    }
  };

  const handleCopilotDraft = async (mode: 'suggest_reply' | 'improve_draft', contextDraft?: string) => {
    if (!activeLead) return;
    const candidateDraft = contextDraft ?? draft;
    if (mode === 'improve_draft' && !candidateDraft.trim()) {
      setFeedbackError('Escreva um rascunho curto primeiro para o Copiloto melhorar o texto.');
      return;
    }
    setCopilotBusy(mode === 'suggest_reply' ? 'suggest' : 'improve');
    setFeedbackError(null);
    try {
      const res = await onRequestCopilot(activeLead.id, {
        mode,
        draft: candidateDraft.trim() || undefined,
      });
      updateDraftForActiveLead(res.text);
      if (composerMode !== 'corretor') setComposerMode('corretor');
      composerTextareaRef.current?.focus();
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Erro ao consultar o Copiloto IA.');
    } finally {
      setCopilotBusy(null);
    }
  };

  const handleCopyMessage = async (msgId: string, content: string) => {
    if (!content.trim()) return;
    try {
      await navigator.clipboard?.writeText(content);
      setCopiedMsgId(msgId);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedMsgId((curr) => (curr === msgId ? null : curr));
      }, 1600);
    } catch {
      setFeedbackError('Não foi possível copiar o texto automaticamente.');
    }
  };

  const handleExportTranscript = () => {
    if (!activeLead) return;
    const content = formatConversationTranscript({
      lead: activeLead,
      categoryLabel: activeCategoryLabel,
      stageLabel: activeStageLabel,
      includeInternalNotes: true,
    });
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeSlug = activeLead.name.toLowerCase().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'conversa';
    link.download = `chat-${safeSlug}-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const applySlashCommand = (resolvedText: string) => {
    updateDraftForActiveLead(resolvedText);
    setComposerMode('corretor');
    composerTextareaRef.current?.focus();
  };

  const handleComposerKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (slashCommands.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIndex((prev) => (prev + 1) % slashCommands.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIndex((prev) => (prev - 1 + slashCommands.length) % slashCommands.length);
        return;
      }
      if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
        e.preventDefault();
        const chosen = slashCommands[slashIndex] ?? slashCommands[0];
        if (chosen) applySlashCommand(chosen.resolvedText);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        updateDraftForActiveLead('');
        return;
      }
    }

    if (e.key === 'Escape' && quotedReply) {
      e.preventDefault();
      updateQuoteForActiveLead(null);
      return;
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!sending) {
        void handleSubmit(e as unknown as FormEvent);
      }
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeLead) return;
    const rawText = draft.trim();
    const isInternal = composerMode === 'nota_interna';
    const finalText = !isInternal && quotedReply && rawText
      ? composeMessageWithQuote(quotedReply, rawText)
      : rawText;

    if (!finalText && (!attachment || isInternal)) {
      setFeedbackError(
        isInternal
          ? 'Digite uma nota interna para a equipe antes de salvar.'
          : 'Digite uma mensagem ou anexe uma imagem/áudio antes de enviar.',
      );
      return;
    }

    setSending(true);
    forceScrollNextRef.current = true;
    setFeedbackError(null);
    try {
      const aiErr = await onSendMessage(activeLead.id, {
        text: finalText,
        sender: composerMode === 'cliente' ? 'cliente' : 'corretor',
        triggerAi: composerMode === 'cliente' && !activeLead.aiPaused,
        mediaType: !isInternal && attachment ? attachment.mediaType : 'text',
        mediaBase64: !isInternal ? attachment?.base64 : undefined,
        mediaMimeType: !isInternal ? attachment?.mimeType : undefined,
        sendAsVoiceTts: !isInternal && sendAsVoiceTts,
        isInternalNote: isInternal,
        authorName: isInternal ? operatorName : undefined,
      });
      updateDraftForActiveLead('');
      updateQuoteForActiveLead(null);
      clearAttachment();
      if (aiErr) {
        setFeedbackError(aiErr);
      }
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Erro ao enviar mensagem.');
    } finally {
      setSending(false);
    }
  };

  if (!activeLead) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
        <p className="text-sm font-medium text-slate-900">Nenhuma conversa ativa neste ambiente.</p>
        <p className="mt-1 text-xs text-slate-500">
          Conecte o WhatsApp via Baileys ou cadastre um novo lead para iniciar atendimentos por texto, áudio e imagem.
        </p>
      </div>
    );
  }

  const activeLeadLost = isLeadLost(activeLead);
  const activeLeadSla = computeLeadSlaStatus(activeLead, effectiveSlaThresholds);
  const threadFilterActive = threadSearch.trim().length > 0 || threadFilter !== 'todas';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* LEFT PANE: SMART COLLABORATOR INBOX */}
      <aside
        aria-label="Fila de conversas WhatsApp"
        className="lg:col-span-4 xl:col-span-3 bg-white border border-slate-200 rounded-lg overflow-hidden"
      >
        <div className="p-3.5 border-b border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <MascotDuo size={24} status={whatsappConnected ? 'respondendo' : 'pausado'} />
              <h2 className="text-sm font-semibold text-slate-900 truncate">Fila de Atendimento</h2>
            </div>
            <span className="text-xs text-slate-500 font-mono tabular-nums shrink-0">
              {filteredInbox.length}/{leads.length}
            </span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="inbox-search" className="sr-only">
              Buscar conversas por cliente, telefone, tag ou mensagem
            </label>
            <input
              id="inbox-search"
              type="search"
              value={inboxSearch}
              onChange={(e) => setInboxSearch(e.target.value)}
              placeholder="Buscar cliente, tag ou msg..."
              className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
            />
          </div>

          <div
            role="tablist"
            aria-label="Filtrar fila de atendimento"
            className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md"
          >
            {(
              [
                { id: 'todas', label: 'Todas' },
                { id: 'aguardando', label: 'Aguardando' },
                { id: 'humano', label: 'Humano' },
                { id: 'ia_ativa', label: 'IA ativa' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={queueFilter === tab.id}
                onClick={() => setQueueFilter(tab.id)}
                className={`px-2 py-1 text-[11px] font-medium rounded flex items-center justify-between gap-1 cursor-pointer transition-colors ${
                  queueFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span className="truncate">{tab.label}</span>
                <span className="font-mono tabular-nums text-[10px] text-slate-500">
                  {queueCounts[tab.id]}
                </span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
            <button
              type="button"
              aria-pressed={sortByUrgency}
              onClick={() => setSortByUrgency((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border cursor-pointer transition-colors ${
                sortByUrgency
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
              }`}
            >
              <Clock className="w-3 h-3" />
              {sortByUrgency ? 'Por urgência SLA' : 'Ordenar por SLA'}
            </button>

            {onBulkAction && (
              <button
                type="button"
                aria-pressed={batchMode}
                onClick={() => {
                  setBatchMode((prev) => !prev);
                  setBatchSelectedIds([]);
                  setBatchNotice(null);
                }}
                className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border cursor-pointer transition-colors ${
                  batchMode
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
                }`}
              >
                <CheckSquare className="w-3 h-3" />
                {batchMode ? 'Concluir' : 'Lote'}
              </button>
            )}
          </div>

          {(slaQueueSummary.criticalCount > 0 || slaQueueSummary.warningCount > 0) && (
            <div
              data-testid="chat-sla-alert-strip"
              className={`px-2.5 py-1.5 rounded-md border text-[11px] flex items-center justify-between gap-2 ${
                slaQueueSummary.criticalCount > 0
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200'
                  : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-200'
              }`}
            >
              <span className="inline-flex items-center gap-1 font-medium truncate">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                {slaQueueSummary.criticalCount > 0
                  ? `${slaQueueSummary.criticalCount} crítico · ${slaQueueSummary.warningCount} atenção`
                  : `${slaQueueSummary.warningCount} em atenção SLA`}
              </span>
              <button
                type="button"
                onClick={() => {
                  setQueueFilter('aguardando');
                  setSortByUrgency(true);
                }}
                className="font-semibold underline shrink-0 cursor-pointer"
              >
                Ver
              </button>
            </div>
          )}

          {batchMode && batchSelectedIds.length > 0 && onBulkAction && (
            <div className="p-2 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-emerald-900 dark:text-emerald-200">
                  {batchSelectedIds.length} selecionada{batchSelectedIds.length === 1 ? '' : 's'}
                </span>
                <button
                  type="button"
                  onClick={() => setBatchSelectedIds([])}
                  className="text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Limpar
                </button>
              </div>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  disabled={batchBusy}
                  onClick={() => void runInboxBulk({ action: 'assign', assignee: operatorName })}
                  className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-medium cursor-pointer disabled:opacity-50"
                >
                  Assumir
                </button>
                <button
                  type="button"
                  disabled={batchBusy}
                  onClick={() => void runInboxBulk({ action: 'pause_ai' })}
                  className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-amber-300 text-amber-800 dark:text-amber-300 font-medium cursor-pointer disabled:opacity-50"
                >
                  Pausar IA
                </button>
                <button
                  type="button"
                  disabled={batchBusy}
                  onClick={() => void runInboxBulk({ action: 'resume_ai' })}
                  className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-emerald-300 text-emerald-800 dark:text-emerald-300 font-medium cursor-pointer disabled:opacity-50"
                >
                  Ativar IA
                </button>
              </div>
            </div>
          )}

          {batchNotice && (
            <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              {batchNotice}
            </p>
          )}
        </div>

        {filteredInbox.length === 0 ? (
          <div className="p-6 text-center space-y-2">
            <p className="text-xs font-medium text-slate-700">Nenhuma conversa nesta fila.</p>
            <button
              type="button"
              onClick={() => {
                setInboxSearch('');
                setQueueFilter('todas');
              }}
              className="text-xs text-emerald-700 hover:underline cursor-pointer"
            >
              Ver todas as conversas
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200 max-h-[580px] overflow-y-auto">
            {filteredInbox.map((lead) => {
              const isSelected = lead.id === activeLead.id;
              const waiting = isLeadWaitingReply(lead);
              const lost = isLeadLost(lead);
              const customerFacingMsgs = lead.messages.filter((m) => !m.isInternalNote);
              const lastMsg =
                customerFacingMsgs[customerFacingMsgs.length - 1] ??
                lead.messages[lead.messages.length - 1];
              const displayTags = (lead.tags ?? []).filter((t) => t.trim().toLowerCase() !== 'perdido');
              const itemSla = computeLeadSlaStatus(lead, effectiveSlaThresholds);
              const isBatchChecked = batchSelectedIds.includes(lead.id);
              return (
                <li key={lead.id} className="flex items-stretch">
                  {batchMode && onBulkAction && (
                    <label className="pl-2.5 flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={isBatchChecked}
                        onChange={() => toggleBatchId(lead.id)}
                        aria-label={`Selecionar conversa de ${lead.name}`}
                        className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-700 cursor-pointer"
                      />
                    </label>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (batchMode) {
                        toggleBatchId(lead.id);
                        return;
                      }
                      onSelectLead(lead.id);
                      setFeedbackError(null);
                    }}
                    className={`w-full min-w-0 text-left px-3.5 py-3 transition-colors cursor-pointer ${
                      isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 truncate">
                        {lead.name}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono tabular-nums shrink-0">
                        {lead.lastInteraction}
                      </span>
                    </div>

                    <p className="mt-1 text-xs text-slate-600 truncate">
                      {lastMsg
                        ? lastMsg.mediaType === 'audio'
                          ? `[Áudio] ${lastMsg.text}`
                          : lastMsg.mediaType === 'image'
                            ? `[Imagem] ${lastMsg.text}`
                            : lastMsg.text
                        : 'Sem mensagens ainda'}
                    </p>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                      <span className="font-mono tabular-nums text-slate-700">
                        {formatBRL(lead.creditAmount)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          lost
                            ? 'text-rose-700 font-medium'
                            : lead.aiPaused
                              ? 'text-amber-700 font-medium'
                              : 'text-emerald-700 font-medium'
                        }
                      >
                        {lost ? 'Perdido' : lead.aiPaused ? 'Humano' : 'IA ativa'}
                      </span>
                      {waiting && !lost && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold inline-flex items-center gap-0.5 ${
                              itemSla.level === 'critical'
                                ? 'text-rose-700 dark:text-rose-400'
                                : itemSla.level === 'warning'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {(itemSla.level === 'critical' || itemSla.level === 'warning') && (
                              <Clock className="w-2.5 h-2.5" />
                            )}
                            {itemSla.level === 'critical' || itemSla.level === 'warning'
                              ? `SLA ${itemSla.waitingLabel}`
                              : 'Aguardando'}
                          </span>
                        </>
                      )}
                    </div>

                    {(lead.assignee || displayTags.length > 0) && (
                      <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-slate-500">
                        {lead.assignee && (
                          <span className="text-slate-600 font-medium truncate max-w-[110px]">
                            @{lead.assignee}
                          </span>
                        )}
                        {displayTags.slice(0, 2).map((tag) => (
                          <span key={tag} className="text-slate-500">
                            · {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </aside>

      {/* CENTER PANE: CONVERSATION THREAD & COLLABORATOR COMPOSER */}
      <section
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`${
          sidePanelOpen ? 'lg:col-span-8 xl:col-span-6' : 'lg:col-span-8 xl:col-span-9'
        } relative bg-white border rounded-lg flex flex-col min-h-[660px] transition-colors ${
          dropActive ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-slate-200'
        }`}
      >
        <header className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {activeLead.name}
                </h2>
                {activeLeadLost && (
                  <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-400 shrink-0">
                    · Perdido
                  </span>
                )}
                {activeLead.assignee && (
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    · Resp: {activeLead.assignee}
                  </span>
                )}
                {(activeLeadSla.level === 'warning' || activeLeadSla.level === 'critical') && (
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-mono font-semibold shrink-0 ${
                      activeLeadSla.level === 'critical'
                        ? 'text-rose-700 dark:text-rose-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    · <Clock className="w-3 h-3" /> SLA {activeLeadSla.waitingLabel}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate mt-0.5">
                {activeLead.phone} · {activeCategoryLabel} · {formatBRL(activeLead.creditAmount)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <label htmlFor="chat-lead-stage" className="sr-only">
                Etapa do lead no funil
              </label>
              <select
                id="chat-lead-stage"
                value={activeLead.stage}
                onChange={(e) =>
                  void onUpdateLead(activeLead.id, { stage: e.target.value as LeadStage })
                }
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

              <button
                type="button"
                title={activeLead.aiPaused ? 'Retomar atendimento automático da IA' : 'Assumir atendimento humano e pausar IA'}
                onClick={() => void onToggleAi(activeLead.id, !activeLead.aiPaused)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeLead.aiPaused
                    ? 'bg-emerald-700 text-white border-emerald-700 hover:bg-emerald-800'
                    : 'bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {activeLead.aiPaused ? (
                  <Play className="w-3.5 h-3.5" />
                ) : (
                  <Pause className="w-3.5 h-3.5" />
                )}
                {activeLead.aiPaused ? 'Retomar IA' : 'Pausar IA'}
              </button>

              <button
                type="button"
                aria-pressed={threadSearchOpen}
                onClick={() => setThreadSearchOpen((prev) => !prev)}
                aria-label="Buscar ou filtrar mensagens nesta conversa"
                title="Buscar ou filtrar na conversa"
                className={`inline-flex items-center justify-center p-1.5 border rounded-md transition-colors cursor-pointer ${
                  threadSearchOpen || threadFilterActive
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                    : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Search className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleExportTranscript}
                aria-label="Exportar histórico da conversa em TXT"
                title="Exportar transcrição da conversa (.txt)"
                className="inline-flex items-center justify-center p-1.5 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Download className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setSidePanelOpen((prev) => !prev)}
                aria-label={sidePanelOpen ? 'Ocultar painel do colaborador' : 'Mostrar painel do colaborador'}
                title={sidePanelOpen ? 'Ocultar painel lateral' : 'Mostrar painel do colaborador'}
                className="hidden xl:inline-flex items-center justify-center p-1.5 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {sidePanelOpen ? (
                  <PanelRightClose className="w-4 h-4" />
                ) : (
                  <PanelRightOpen className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Live Conversation Search Bar directly in Chat Header */}
          <div className="relative" data-testid="chat-header-live-search">
            <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="chat-header-conversation-search" className="sr-only">
              Filtrar conversas por nome do cliente ou telefone
            </label>
            <input
              id="chat-header-conversation-search"
              type="search"
              value={inboxSearch}
              onFocus={() => setHeaderSearchFocused(true)}
              onBlur={() => setHeaderSearchFocused(false)}
              onChange={(e) => {
                setInboxSearch(e.target.value);
                setHeaderSearchFocused(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setInboxSearch('');
                  setHeaderSearchFocused(false);
                } else if (e.key === 'Enter' && filteredInbox.length > 0) {
                  e.preventDefault();
                  onSelectLead(filteredInbox[0].id);
                  setHeaderSearchFocused(false);
                }
              }}
              placeholder="Filtrar conversas por nome do cliente ou telefone..."
              className="w-full pl-8 pr-24 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white dark:focus:bg-slate-900"
            />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              {inboxSearch.trim() && (
                <>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {filteredInbox.length} {filteredInbox.length === 1 ? 'conversa' : 'conversas'}
                  </span>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setInboxSearch('');
                      setHeaderSearchFocused(false);
                    }}
                    aria-label="Limpar busca de conversas"
                    className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>

            {headerSearchFocused && inboxSearch.trim().length > 0 && (
              <div
                role="listbox"
                aria-label="Resultados da busca de conversas"
                className="absolute left-0 right-0 mt-1 z-30 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto"
              >
                {filteredInbox.length === 0 ? (
                  <p className="px-3 py-2.5 text-xs text-slate-500 dark:text-slate-400">
                    Nenhuma conversa encontrada para "{inboxSearch.trim()}".
                  </p>
                ) : (
                  filteredInbox.slice(0, 8).map((match) => {
                    const isCurrent = match.id === activeLead.id;
                    return (
                      <button
                        key={match.id}
                        type="button"
                        role="option"
                        aria-selected={isCurrent}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          onSelectLead(match.id);
                          setHeaderSearchFocused(false);
                          setFeedbackError(null);
                        }}
                        className={`w-full text-left px-3 py-2 flex items-center justify-between gap-3 text-xs transition-colors cursor-pointer ${
                          isCurrent
                            ? 'bg-emerald-50/80 dark:bg-emerald-950/50 text-slate-900 dark:text-white'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-semibold truncate">{match.name}</p>
                          <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                            {match.phone}
                          </p>
                        </div>
                        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                          {activeNiche.stageLabels[match.stage] ?? match.stage}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </header>

        {/* In-Thread Search & Filter Toolbar */}
        {(threadSearchOpen || threadFilterActive) && (
          <div
            data-testid="chat-thread-filter-bar"
            className="px-4 sm:px-5 py-2.5 bg-slate-50/90 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
          >
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="thread-search-input" className="sr-only">
                Buscar mensagens na conversa atual
              </label>
              <input
                id="thread-search-input"
                type="search"
                value={threadSearch}
                onChange={(e) => setThreadSearch(e.target.value)}
                placeholder="Buscar palavra-chave ou transcrição nesta conversa..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Filtrar tipo de mensagem"
                className="inline-flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-md"
              >
                {(
                  [
                    { id: 'todas', label: 'Todas' },
                    { id: 'cliente', label: 'Cliente' },
                    { id: 'midia', label: 'Mídia' },
                    { id: 'notas', label: 'Notas' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={threadFilter === tab.id}
                    onClick={() => setThreadFilter(tab.id)}
                    className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      threadFilter === tab.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                {visibleMessages.length}/{activeLead.messages.length}
              </span>

              {threadFilterActive && (
                <button
                  type="button"
                  onClick={() => {
                    setThreadSearch('');
                    setThreadFilter('todas');
                  }}
                  className="text-[11px] font-medium text-emerald-700 hover:underline whitespace-nowrap cursor-pointer"
                >
                  Limpar
                </button>
              )}
            </div>
          </div>
        )}

        {/* Thread messages */}
        <div className="relative flex-1 flex flex-col min-h-0">
          {dropActive && (
            <div className="pointer-events-none absolute inset-3 z-20 rounded-lg border-2 border-dashed border-emerald-500 bg-emerald-50/85 flex items-center justify-center">
              <p className="text-xs font-semibold text-emerald-900">
                Solte a imagem ou áudio para anexar nesta conversa
              </p>
            </div>
          )}

          <div
            ref={messagesContainerRef}
            onScroll={handleThreadScroll}
            role="log"
            aria-live="polite"
            aria-relevant="additions"
            aria-label={`Mensagens da conversa com ${activeLead.name}`}
            className="flex-1 p-4 sm:p-5 overflow-y-auto max-h-[380px] bg-slate-50/50 scroll-smooth"
          >
            <div key={activeLead.id} className="crm-thread-switch space-y-3.5">
              {visibleMessages.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <p className="text-xs font-medium text-slate-700">
                    {threadFilterActive
                      ? 'Nenhuma mensagem encontrada para este filtro na conversa.'
                      : 'Nenhuma mensagem trocada com este contato ainda.'}
                  </p>
                  {threadFilterActive && (
                    <button
                      type="button"
                      onClick={() => {
                        setThreadSearch('');
                        setThreadFilter('todas');
                      }}
                      className="text-xs font-medium text-emerald-700 hover:underline cursor-pointer"
                    >
                      Mostrar todas as mensagens
                    </button>
                  )}
                </div>
              ) : (
                visibleMessages.map((msg) => {
                  const entrance = recentEntrances[msg.id];
                  const staggerClass = entrance
                    ? entrance.delayMs >= 240
                      ? 'crm-stagger-3'
                      : entrance.delayMs >= 170
                        ? 'crm-stagger-2'
                        : entrance.delayMs >= 85
                          ? 'crm-stagger-1'
                          : 'crm-stagger-0'
                    : '';
                  const entranceClass = entrance
                    ? entrance.variant === 'incoming'
                      ? `crm-msg-enter-incoming ${staggerClass}`
                      : entrance.variant === 'internal'
                        ? `crm-msg-enter-internal ${staggerClass}`
                        : `crm-msg-enter-outgoing ${staggerClass}`
                    : '';
                  const copyContent = msg.text || msg.transcript || '';

                  if (msg.isInternalNote) {
                    return (
                      <div
                        key={msg.id}
                        data-chat-message-id={msg.id}
                        data-chat-entrance={entrance?.variant ?? 'settled'}
                        className={`group flex justify-center ${entranceClass}`}
                      >
                        <div className="w-full max-w-[92%] rounded-md px-3.5 py-2.5 bg-amber-50/90 border border-amber-200 text-xs text-amber-950 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[11px] text-amber-800">
                            <span className="inline-flex items-center gap-1.5 font-semibold">
                              <Lock className="w-3 h-3" />
                              Nota interna · {msg.authorName ?? 'Equipe'} (não enviada ao cliente)
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleCopyMessage(msg.id, copyContent)}
                                aria-label="Copiar nota interna"
                                title="Copiar nota"
                                className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity p-0.5 text-amber-800 hover:text-amber-950 cursor-pointer"
                              >
                                {copiedMsgId === msg.id ? (
                                  <Check className="w-3 h-3" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                              <span className="font-mono tabular-nums">{msg.timestamp}</span>
                            </div>
                          </div>
                          <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                        </div>
                      </div>
                    );
                  }

                  const isIncoming = msg.sender === 'cliente';
                  return (
                    <div
                      key={msg.id}
                      data-chat-message-id={msg.id}
                      data-chat-entrance={entrance?.variant ?? 'settled'}
                      className={`group flex flex-col ${isIncoming ? 'items-start' : 'items-end'} ${entranceClass}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-lg px-4 py-3 text-sm leading-relaxed border space-y-2 transition-colors duration-150 ${
                          isIncoming
                            ? 'bg-white border-slate-200 text-slate-800'
                            : msg.sender === 'ia'
                              ? 'bg-emerald-50 border-emerald-200 text-slate-900'
                              : 'bg-slate-900 border-slate-900 text-white'
                        }`}
                      >
                        <div
                          className={`flex items-center justify-between gap-3 text-xs ${
                            msg.sender === 'corretor' ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            {msg.sender === 'ia' ? (
                              <Bot className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            ) : (
                              <User className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span className="truncate">
                              {msg.sender === 'cliente'
                                ? activeLead.name
                                : msg.sender === 'ia'
                                  ? 'Assistente IA'
                                  : 'Atendente'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums shrink-0">{msg.timestamp}</span>
                            {msg.whatsappDelivered && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={`shrink-0 ${
                                    msg.sender === 'corretor' ? 'text-emerald-300' : 'text-emerald-700'
                                  }`}
                                >
                                  Entregue WhatsApp
                                </span>
                              </>
                            )}
                          </div>

                          {/* Per-message quick actions */}
                          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                updateQuoteForActiveLead({
                                  messageId: msg.id,
                                  ...formatQuotedReplyPreview(msg, activeLead.name),
                                });
                                if (composerMode === 'nota_interna') setComposerMode('corretor');
                                composerTextareaRef.current?.focus();
                              }}
                              aria-label="Responder citando esta mensagem"
                              title="Citar na resposta"
                              className={`p-1 rounded cursor-pointer ${
                                msg.sender === 'corretor'
                                  ? 'hover:bg-slate-800 text-slate-300 hover:text-white'
                                  : 'hover:bg-slate-100 text-slate-500 hover:text-slate-900'
                              }`}
                            >
                              <Reply className="w-3.5 h-3.5" />
                            </button>

                            {copyContent && (
                              <button
                                type="button"
                                onClick={() => void handleCopyMessage(msg.id, copyContent)}
                                aria-label="Copiar texto da mensagem"
                                title="Copiar mensagem"
                                className={`p-1 rounded cursor-pointer ${
                                  msg.sender === 'corretor'
                                    ? 'hover:bg-slate-800 text-slate-300 hover:text-white'
                                    : 'hover:bg-slate-100 text-slate-500 hover:text-slate-900'
                                }`}
                              >
                                {copiedMsgId === msg.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}

                            {isIncoming && (
                              <button
                                type="button"
                                disabled={copilotBusy !== null}
                                onClick={() => {
                                  updateQuoteForActiveLead({
                                    messageId: msg.id,
                                    ...formatQuotedReplyPreview(msg, activeLead.name),
                                  });
                                  void handleCopilotDraft('suggest_reply', copyContent);
                                }}
                                aria-label="Sugerir resposta IA para esta mensagem"
                                title="Gerar resposta com Copiloto IA"
                                className="p-1 rounded hover:bg-emerald-50 text-emerald-700 cursor-pointer disabled:opacity-50"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {msg.mediaType === 'image' && msg.mediaUrl && (
                          <a
                            href={msg.mediaUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="block overflow-hidden rounded-md border border-slate-200/80"
                          >
                            <img
                              src={msg.mediaUrl}
                              alt={msg.text || 'Imagem da conversa'}
                              referrerPolicy="no-referrer"
                              className="max-h-60 w-auto object-contain bg-white"
                            />
                          </a>
                        )}

                        {msg.mediaType === 'audio' && msg.mediaUrl && (
                          <div className="space-y-1.5">
                            <audio controls src={msg.mediaUrl} className="max-w-full h-9" />
                            {msg.transcript && (
                              <p
                                className={`text-xs ${
                                  msg.sender === 'corretor' ? 'text-slate-300' : 'text-slate-600'
                                }`}
                              >
                                Transcrição: {msg.transcript}
                              </p>
                            )}
                          </div>
                        )}

                        {msg.text && (!msg.transcript || msg.text !== msg.transcript) && (
                          <p className="whitespace-pre-wrap">{msg.text}</p>
                        )}
                      </div>
                    </div>
                  );
                })
              )}

              {sending && (
                <div
                  data-chat-typing="true"
                  className={`flex flex-col ${
                    composerMode === 'nota_interna' ? 'items-center' : 'items-end'
                  } crm-msg-enter-outgoing`}
                >
                  <div
                    className={`inline-flex items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-xs border ${
                      composerMode === 'cliente' && !activeLead.aiPaused
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : composerMode === 'nota_interna'
                          ? 'bg-amber-50 border-amber-200 text-amber-900'
                          : 'bg-slate-900 border-slate-900 text-slate-200'
                    }`}
                  >
                    {composerMode === 'cliente' && !activeLead.aiPaused ? (
                      <Bot className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    ) : composerMode === 'nota_interna' ? (
                      <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    ) : (
                      <User className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                    )}
                    <span>
                      {composerMode === 'cliente' && !activeLead.aiPaused
                        ? 'Assistente IA respondendo'
                        : composerMode === 'nota_interna'
                          ? 'Salvando nota interna'
                          : 'Enviando mensagem'}
                    </span>
                    <span className="inline-flex items-center gap-1" aria-hidden="true">
                      <span className="w-1.5 h-1.5 rounded-full bg-current crm-typing-dot" />
                      <span className="w-1.5 h-1.5 rounded-full bg-current crm-typing-dot crm-typing-dot-2" />
                      <span className="w-1.5 h-1.5 rounded-full bg-current crm-typing-dot crm-typing-dot-3" />
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {unreadBelowCount > 0 && (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
              <button
                type="button"
                onClick={() => scrollThreadToBottom(true)}
                className="pointer-events-auto crm-jump-enter inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-md shadow-sm transition-colors duration-150 cursor-pointer whitespace-nowrap"
              >
                <ChevronDown className="w-3.5 h-3.5" />
                <span className="font-mono tabular-nums">{unreadBelowCount}</span>
                <span>{unreadBelowCount === 1 ? 'nova mensagem' : 'novas mensagens'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Collaborator Composer */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className={`relative p-4 border-t border-slate-200 space-y-2.5 ${
            composerMode === 'nota_interna' ? 'bg-amber-50/40' : 'bg-white'
          }`}
        >
          {/* Business Catalog Top-3 Ranked Quick Offers */}
          {isWhatsAppBusinessActive && catalogPrioritized && topCatalogOffers.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 whitespace-nowrap shrink-0">
                <ShoppingBag className="w-3.5 h-3.5 text-emerald-700" />
                Catálogo Business:
              </span>
              {topCatalogOffers.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    const offerText = `Separei a opção #${item.rank} do nosso catálogo oficial para você: ${item.name} por ${formatBRL(item.priceBRL)}${item.description ? ` — ${item.description}` : ''}. Posso reservar ou enviar as condições agora?`;
                    updateDraftForActiveLead(offerText);
                    setComposerMode('corretor');
                    if (onRecordCatalogOffer) {
                      void onRecordCatalogOffer(item.id);
                    }
                  }}
                  className="px-2.5 py-1 text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span className="font-mono font-semibold mr-1">#{item.rank}</span>
                  {item.name.slice(0, 28)}
                  {item.name.length > 28 ? '…' : ''} ·{' '}
                  <span className="font-mono tabular-nums">{formatBRL(item.priceBRL)}</span>
                </button>
              ))}
            </div>
          )}

          {/* Smart Snippets with {{nome}} / {{valor}} interpolation + Niche Quick Replies */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap shrink-0">
              Atalhos:
            </span>
            {COLLABORATOR_SNIPPETS.map((snippet) => (
              <button
                key={snippet.id}
                type="button"
                onClick={() =>
                  applySlashCommand(
                    interpolateCollaboratorTemplate(
                      snippet.template,
                      activeLead,
                      activeCategoryLabel,
                      activeStageLabel,
                    ),
                  )
                }
                className="px-2 py-1 text-[11px] text-slate-700 bg-slate-100 hover:bg-slate-200 rounded border border-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="font-mono text-emerald-700 mr-1">{snippet.shortcut}</span>
                {snippet.title}
              </button>
            ))}
            {activeNiche.quickReplies.slice(0, 2).map((qr, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => applySlashCommand(qr)}
                className="px-2 py-1 text-[11px] text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded whitespace-nowrap shrink-0 cursor-pointer"
              >
                {qr.slice(0, 34)}…
              </button>
            ))}
          </div>

          {/* Mode Selector + AI Copilot Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setComposerMode('corretor')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  composerMode === 'corretor'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Responder {whatsappConnected ? '(WhatsApp)' : ''}
              </button>
              <button
                type="button"
                onClick={() => setComposerMode('nota_interna')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  composerMode === 'nota_interna'
                    ? 'bg-amber-100 text-amber-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Lock className="w-3 h-3" />
                Nota Interna
              </button>
              <button
                type="button"
                onClick={() => setComposerMode('cliente')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  composerMode === 'cliente'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Simular Cliente
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={copilotBusy !== null}
                onClick={() => void handleCopilotDraft('suggest_reply')}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {copilotBusy === 'suggest' ? 'Sugerindo...' : 'Sugerir resposta IA'}
              </button>
              <button
                type="button"
                disabled={copilotBusy !== null || !draft.trim()}
                onClick={() => void handleCopilotDraft('improve_draft')}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <Wand2 className="w-3.5 h-3.5" />
                {copilotBusy === 'improve' ? 'Melhorando...' : 'Melhorar texto'}
              </button>
            </div>
          </div>

          {/* Quoted Reply Preview */}
          {quotedReply && composerMode !== 'nota_interna' && (
            <div
              data-testid="chat-quoted-reply"
              className="flex items-start justify-between gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-xs"
            >
              <div className="min-w-0">
                <p className="font-semibold text-emerald-800 truncate">
                  Respondendo a {quotedReply.authorLabel}
                </p>
                <p className="text-slate-600 truncate mt-0.5">{quotedReply.snippet}</p>
              </div>
              <button
                type="button"
                onClick={() => updateQuoteForActiveLead(null)}
                aria-label="Cancelar citação"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {attachment && composerMode !== 'nota_interna' && (
            <div className="flex items-center justify-between gap-3 p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="flex items-center gap-3 min-w-0">
                {attachment.mediaType === 'image' ? (
                  <img
                    src={attachment.previewUrl}
                    alt="Prévia do anexo"
                    className="w-12 h-12 rounded object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <audio controls src={attachment.previewUrl} className="h-8 max-w-[220px]" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900 truncate">{attachment.fileName}</p>
                  <p className="text-xs text-slate-500">
                    {attachment.mediaType === 'image'
                      ? 'Imagem pronta para análise IA / envio WhatsApp'
                      : 'Áudio pronto para transcrição IA / envio PTT'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={clearAttachment}
                aria-label="Remover anexo"
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {feedbackError && (
            <p
              role="alert"
              className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2"
            >
              {feedbackError}
            </p>
          )}

          {/* Slash Command Autocomplete Menu */}
          {slashCommands.length > 0 && (
            <div
              role="listbox"
              aria-label="Comandos rápidos de mensagem"
              data-testid="chat-slash-menu"
              className="border border-slate-200 bg-white rounded-lg shadow-md divide-y divide-slate-100 max-h-52 overflow-y-auto"
            >
              {slashCommands.map((cmd, idx) => {
                const selected = idx === slashIndex;
                return (
                  <button
                    key={cmd.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => applySlashCommand(cmd.resolvedText)}
                    className={`w-full text-left px-3 py-2 flex items-start justify-between gap-3 text-xs transition-colors cursor-pointer ${
                      selected ? 'bg-emerald-50 text-slate-900' : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-emerald-700 shrink-0">
                          {cmd.shortcut}
                        </span>
                        <span className="font-medium text-slate-900 truncate">{cmd.title}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">{cmd.preview}</p>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">Tab / Enter</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap sm:flex-nowrap items-end gap-2">
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleFileChange(e, 'image')}
              className="hidden"
            />
            <input
              ref={audioInputRef}
              type="file"
              accept="audio/*"
              onChange={(e) => handleFileChange(e, 'audio')}
              className="hidden"
            />

            {composerMode !== 'nota_interna' && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  aria-label="Anexar imagem"
                  title="Anexar imagem (PNG, JPG, WebP) ou cole com Ctrl+V"
                  className="p-2.5 text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 hover:text-slate-900 cursor-pointer shrink-0"
                >
                  <ImagePlus className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => audioInputRef.current?.click()}
                  aria-label="Anexar arquivo de áudio"
                  title="Anexar arquivo de áudio (.ogg, .mp3, .wav)"
                  className="p-2.5 text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 hover:text-slate-900 cursor-pointer shrink-0"
                >
                  <Upload className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => void toggleRecording()}
                  aria-label={recording ? 'Parar gravação de áudio' : 'Gravar mensagem de voz'}
                  title={recording ? 'Parar gravação' : 'Gravar áudio pelo microfone'}
                  className={`p-2.5 border rounded-lg cursor-pointer shrink-0 ${
                    recording
                      ? 'bg-red-600 border-red-600 text-white hover:bg-red-700'
                      : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {recording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              </div>
            )}

            <label htmlFor="chat-message-input" className="sr-only">
              Mensagem da conversa
            </label>
            <textarea
              ref={composerTextareaRef}
              id="chat-message-input"
              rows={2}
              value={draft}
              onChange={(e) => updateDraftForActiveLead(e.target.value)}
              onPaste={handleComposerPaste}
              onKeyDown={handleComposerKeyDown}
              placeholder={
                composerMode === 'nota_interna'
                  ? 'Escreva uma nota interna para a equipe (nunca é enviada ao cliente)...'
                  : composerMode === 'corretor'
                    ? 'Escreva a resposta, digite / para atalhos ou cole uma imagem (Ctrl+V)...'
                    : 'Simule pergunta do cliente para testar a resposta da IA...'
              }
              className={`flex-1 min-w-[180px] px-3.5 py-2 text-sm border rounded-lg text-slate-900 placeholder:text-slate-400 resize-none leading-snug focus:outline-none focus:ring-2 ${
                composerMode === 'nota_interna'
                  ? 'bg-white border-amber-300 focus:ring-amber-500 focus:border-amber-500'
                  : 'bg-white border-slate-300 focus:ring-emerald-600 focus:border-emerald-600'
              }`}
            />
            <button
              type="submit"
              disabled={sending}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white rounded-lg disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer ${
                composerMode === 'nota_interna'
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-emerald-700 hover:bg-emerald-800'
              }`}
            >
              {composerMode === 'nota_interna' ? (
                <Lock className="w-4 h-4" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              {sending
                ? 'Enviando...'
                : composerMode === 'nota_interna'
                  ? 'Salvar Nota'
                  : 'Enviar'}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            {composerMode !== 'nota_interna' ? (
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendAsVoiceTts}
                  onChange={(e) => setSendAsVoiceTts(e.target.checked)}
                  className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <Volume2 className="w-3.5 h-3.5 text-slate-500" />
                Enviar resposta em áudio (voz IA)
              </label>
            ) : (
              <span className="text-amber-800">
                Modo nota interna ativo: visível apenas no painel da sua equipe.
              </span>
            )}

            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              {draft.length > 0 && (
                <span className="font-mono tabular-nums text-slate-500">
                  {draft.length} caracteres
                </span>
              )}
              <span>
                {whatsappConnected
                  ? 'WhatsApp real conectado'
                  : 'Conecte o WhatsApp em "WhatsApp e IA" para entrega real'}
                {!geminiConfigured ? ' · Cadastre uma chave em Chaves de API para IA ao vivo' : ''}
              </span>
            </div>
          </div>
        </form>
      </section>

      {/* RIGHT PANE: COLLABORATOR CONTEXT & ACTIONS PANEL */}
      {sidePanelOpen && (
        <div className="lg:col-span-12 xl:col-span-3">
          <CollaboratorSidePanel
            lead={activeLead}
            allLeads={leads}
            activeNiche={activeNiche}
            leadInvoices={activeLeadInvoices}
            operatorName={operatorName}
            customFields={customFields}
            agents={agents}
            onCreateCustomField={onCreateCustomField}
            onUpdateCustomField={onUpdateCustomField}
            onUpdateLead={onUpdateLead}
            onRequestSummary={(leadId) => onRequestCopilot(leadId, { mode: 'summarize' })}
            onCreateAndSendPix={onCreateAndSendPix}
          />
        </div>
      )}
    </div>
  );
}
