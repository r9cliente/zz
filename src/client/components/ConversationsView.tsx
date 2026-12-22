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
  ArrowLeft,
  Bot,
  Check,
  CheckCheck,
  CheckSquare,
  ChevronDown,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  ImagePlus,
  Lock,
  MessageSquareText,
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
  Zap,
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
  MAX_MEDIA_BYTES,
  sortLeadsBySlaUrgency,
  type BulkLeadAction,
  type SlaThresholds,
} from '../../shared/teamOps';
import {
  buildWhatsAppWebUrl,
  COLLABORATOR_SNIPPETS,
  composeMessageWithQuote,
  computeInboxQueueCounts,
  computeInboxSummaryMetrics,
  computeNewMessageEntrances,
  exportConversationMessagesToCsv,
  filterInboxLeads,
  filterThreadMessages,
  formatCompactBRL,
  formatConversationTranscript,
  formatQuotedReplyPreview,
  getLeadAvatarToneIndex,
  getLeadInitials,
  interpolateCollaboratorTemplate,
  isConsecutiveSameSender,
  isLeadWaitingReply,
  isThreadNearBottom,
  matchSlashCommands,
  sanitizeMediaUrl,
  sanitizeTranscriptFilename,
  type InboxQueueFilter,
  type MessageEntranceSpec,
  type ThreadMessageFilter,
} from '../../shared/inbox';
import { safeCopyToClipboard } from '../utils/clipboard';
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
type MobilePane = 'lista' | 'conversa' | 'detalhes';
type ComposerDrawer = 'none' | 'atalhos' | 'catalogo';

const AVATAR_TONES = [
  'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300',
  'bg-sky-100 text-sky-800 dark:bg-sky-950/80 dark:text-sky-300',
  'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
  'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300',
  'bg-teal-100 text-teal-800 dark:bg-teal-950/80 dark:text-teal-300',
  'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300',
] as const;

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
  const [mobilePane, setMobilePane] = useState<MobilePane>('conversa');
  const [inboxSearch, setInboxSearch] = useState('');
  const [queueFilter, setQueueFilter] = useState<InboxQueueFilter>('todas');
  const [sortByUrgency, setSortByUrgency] = useState(false);
  const [batchMode, setBatchMode] = useState(false);
  const [batchSelectedIds, setBatchSelectedIds] = useState<string[]>([]);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchNotice, setBatchNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [pendingBatchConfirm, setPendingBatchConfirm] = useState<{
    action: BulkLeadAction;
    label: string;
    assignee?: string;
  } | null>(null);
  const [sidePanelOpen, setSidePanelOpen] = useState(true);

  const [threadSearchOpen, setThreadSearchOpen] = useState(false);
  const [threadSearch, setThreadSearch] = useState('');
  const [threadFilter, setThreadFilter] = useState<ThreadMessageFilter>('todas');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const [dropActive, setDropActive] = useState(false);
  const [composerDrawer, setComposerDrawer] = useState<ComposerDrawer>('none');
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const effectiveSlaThresholds = useMemo<SlaThresholds>(
    () => slaThresholds ?? { warningMinutes: 15, criticalMinutes: 60 },
    [slaThresholds],
  );
  const slaQueueSummary = useMemo(
    () => computeSlaQueueSummary(leads, effectiveSlaThresholds),
    [leads, effectiveSlaThresholds],
  );
  const inboxSummary = useMemo(() => computeInboxSummaryMetrics(leads), [leads]);
  const queueCounts = useMemo(() => computeInboxQueueCounts(leads), [leads]);
  const filteredInbox = useMemo(() => {
    const base = filterInboxLeads(leads, inboxSearch, queueFilter);
    return sortByUrgency ? sortLeadsBySlaUrgency(base, effectiveSlaThresholds) : base;
  }, [leads, inboxSearch, queueFilter, sortByUrgency, effectiveSlaThresholds]);

  const toggleBatchId = (id: string) => {
    setPendingBatchConfirm(null);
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
      setPendingBatchConfirm(null);
      setBatchNotice({
        kind: 'success',
        text: `${res.updatedCount} conversa${res.updatedCount === 1 ? '' : 's'} atualizada${res.updatedCount === 1 ? '' : 's'}.`,
      });
    } catch (err) {
      setBatchNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Erro ao executar ação em lote.',
      });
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
    () => catalogItems.filter((item) => item.isEligibleForSales).slice(0, 4),
    [catalogItems],
  );
  const showCatalogOption =
    isWhatsAppBusinessActive && catalogPrioritized && topCatalogOffers.length > 0;

  const [draft, setDraft] = useState('');
  const [quotedReply, setQuotedReply] = useState<QuotedReply | null>(null);
  const [composerMode, setComposerMode] = useState<ComposerMode>('corretor');
  const [sendAsVoiceTts, setSendAsVoiceTts] = useState(false);
  const [attachment, setAttachment] = useState<PendingAttachment | null>(null);
  const [recording, setRecording] = useState(false);
  const [sending, setSending] = useState(false);
  const [copilotBusy, setCopilotBusy] = useState<'suggest' | 'improve' | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);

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
  const noticeTimerRef = useRef<number | null>(null);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  const categoryMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of activeNiche.categories) map[c.id] = c.label;
    return map;
  }, [activeNiche]);

  const activeCategoryLabel = activeLead
    ? (categoryMap[activeLead.category] ?? activeLead.category)
    : '';
  const activeStageLabel = activeLead
    ? (activeNiche.stageLabels[activeLead.stage] ?? activeLead.stage)
    : '';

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

  // Auto-resize composer textarea cleanly up to 140px
  useEffect(() => {
    const el = composerTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 44), 140)}px`;
  }, [draft, composerMode, activeLead?.id]);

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
    setShowScrollBottom(false);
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
    setShowScrollBottom(!nearBottom);
    if (nearBottom) {
      setUnreadBelowCount(0);
    }
  };

  const attachmentPreviewUrlRef = useRef<string | null>(null);
  attachmentPreviewUrlRef.current = attachment?.previewUrl ?? null;

  useEffect(() => {
    return () => {
      if (entranceCleanupTimerRef.current !== null) {
        window.clearTimeout(entranceCleanupTimerRef.current);
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      if (attachmentPreviewUrlRef.current?.startsWith('blob:')) {
        URL.revokeObjectURL(attachmentPreviewUrlRef.current);
      }
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // ignore unmount stop errors
        }
        recorder.stream?.getTracks().forEach((t) => t.stop());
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
      setShowScrollBottom(false);
      setThreadSearch('');
      setThreadFilter('todas');
      setThreadSearchOpen(false);
      setComposerDrawer('none');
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

  const showNotice = (text: string) => {
    setFeedbackNotice(text);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setFeedbackNotice(null), 2200);
  };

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
    if (file.size > MAX_MEDIA_BYTES) {
      setFeedbackError('Arquivo muito grande (limite máximo permitido de 5 MB).');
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

  const handleCopyText = async (key: string, content: string, noticeLabel?: string) => {
    if (!content.trim()) return;
    const ok = await safeCopyToClipboard(content);
    if (!ok) {
      setFeedbackError('Não foi possível copiar o texto automaticamente.');
      return;
    }
    setCopiedKey(key);
    if (noticeLabel) showNotice(noticeLabel);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedKey((curr) => (curr === key ? null : curr));
    }, 1600);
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
    link.download = sanitizeTranscriptFilename(activeLead.name, 'txt');
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showNotice('Transcrição exportada (.txt).');
  };

  const handleExportCsv = () => {
    if (!activeLead) return;
    const csv = exportConversationMessagesToCsv({
      lead: activeLead,
      categoryLabel: activeCategoryLabel,
      stageLabel: activeStageLabel,
      includeInternalNotes: true,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = sanitizeTranscriptFilename(activeLead.name, 'csv');
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showNotice('Conversa exportada (.csv).');
  };

  const applySlashCommand = (resolvedText: string) => {
    updateDraftForActiveLead(resolvedText);
    setComposerMode('corretor');
    setComposerDrawer('none');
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

    if (e.key === 'Escape' && composerDrawer !== 'none') {
      e.preventDefault();
      setComposerDrawer('none');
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
    const finalText =
      !isInternal && quotedReply && rawText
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
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center space-y-3">
        <div className="mx-auto w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 flex items-center justify-center">
          <MessageSquareText className="w-6 h-6 text-emerald-700 dark:text-emerald-400" />
        </div>
        <div>
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Nenhuma conversa ativa neste ambiente
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Conecte o WhatsApp ou cadastre um novo lead para atender clientes por texto, áudio e imagem com apoio da IA.
          </p>
        </div>
      </div>
    );
  }

  const activeLeadLost = isLeadLost(activeLead);
  const activeLeadSla = computeLeadSlaStatus(activeLead, effectiveSlaThresholds);
  const threadFilterActive = threadSearch.trim().length > 0 || threadFilter !== 'todas';
  const activeAvatarTone = AVATAR_TONES[getLeadAvatarToneIndex(activeLead.id || activeLead.name)];
  const activeWhatsAppUrl = buildWhatsAppWebUrl(activeLead.phone);

  const gridLayoutClass = sidePanelOpen
    ? 'lg:grid-cols-[268px_minmax(0,1fr)_280px] xl:grid-cols-[280px_minmax(0,1fr)_296px] 2xl:grid-cols-[296px_minmax(0,1fr)_316px]'
    : 'lg:grid-cols-[296px_minmax(0,1fr)]';

  return (
    <div className="space-y-2.5 lg:space-y-0">
      {/* Mobile Pane Switcher (keeps 1-screen focus on phones) */}
      <div
        role="tablist"
        aria-label="Alternar área do atendimento"
        className="flex lg:hidden items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
      >
        {(
          [
            { id: 'lista', label: `Fila (${leads.length})` },
            { id: 'conversa', label: 'Conversa' },
            { id: 'detalhes', label: 'Detalhes' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={mobilePane === tab.id}
            onClick={() => setMobilePane(tab.id)}
            className={`flex-1 py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              mobilePane === tab.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Unified Viewport-Height 3-Pane Workspace */}
      <div
        className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col lg:grid ${gridLayoutClass} lg:h-[calc(100vh-116px)] lg:min-h-[620px] lg:max-h-[860px]`}
      >
        {/* LEFT PANE: SMART QUEUE */}
        <aside
          aria-label="Fila de conversas WhatsApp"
          className={`${
            mobilePane === 'lista' ? 'flex' : 'hidden lg:flex'
          } flex-col min-h-0 max-h-[calc(100vh-180px)] lg:max-h-none bg-white dark:bg-slate-900 lg:border-r border-slate-200 dark:border-slate-800`}
        >
          <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <MascotDuo size={22} status={whatsappConnected ? 'respondendo' : 'pausado'} />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  Conversas
                </h2>
                <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500">
                  {filteredInbox.length}/{leads.length}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-pressed={sortByUrgency}
                  title={sortByUrgency ? 'Ordenado por urgência SLA' : 'Ordenar por urgência SLA'}
                  onClick={() => setSortByUrgency((prev) => !prev)}
                  className={`p-1.5 rounded-md border transition-colors cursor-pointer ${
                    sortByUrgency
                      ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                </button>
                {onBulkAction && (
                  <button
                    type="button"
                    aria-pressed={batchMode}
                    title={batchMode ? 'Concluir seleção em lote' : 'Selecionar conversas em lote'}
                    onClick={() => {
                      setBatchMode((prev) => !prev);
                      setBatchSelectedIds([]);
                      setPendingBatchConfirm(null);
                      setBatchNotice(null);
                    }}
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer ${
                      batchMode
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <CheckSquare className="w-3 h-3" />
                    {batchMode ? 'Feito' : 'Lote'}
                  </button>
                )}
              </div>
            </div>

            {/* Quiet unboxed queue summary */}
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums flex items-center gap-1.5 truncate">
              <span className={inboxSummary.waiting > 0 ? 'text-amber-700 dark:text-amber-400 font-semibold' : ''}>
                {inboxSummary.waiting} aguard.
              </span>
              <span aria-hidden="true">·</span>
              <span>{inboxSummary.unassigned} s/ resp.</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                {formatCompactBRL(inboxSummary.pipelineBRL)}
              </span>
            </p>

            {/* Single Unified Search Bar */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="inbox-search" className="sr-only">
                Buscar conversas por cliente, telefone, tag ou mensagem
              </label>
              <input
                id="inbox-search"
                type="search"
                value={inboxSearch}
                onChange={(e) => setInboxSearch(e.target.value)}
                placeholder="Buscar nome, telefone ou msg..."
                className="w-full pl-8 pr-8 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/50 focus:border-emerald-600 focus:bg-white dark:focus:bg-slate-900"
              />
              {inboxSearch && (
                <button
                  type="button"
                  onClick={() => setInboxSearch('')}
                  aria-label="Limpar busca"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Clean queue filter strip (all 5 tabs visible without clipping) */}
            <div
              role="tablist"
              aria-label="Filtrar fila de atendimento"
              className="flex flex-wrap items-center gap-1"
            >
              {(
                [
                  { id: 'todas', label: 'Todas' },
                  { id: 'aguardando', label: 'Aguard.' },
                  { id: 'humano', label: 'Humano' },
                  { id: 'ia_ativa', label: 'IA' },
                  { id: 'sem_responsavel', label: 'Sem resp.' },
                ] as const
              ).map((tab) => {
                const active = queueFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setQueueFilter(tab.id)}
                    className={`px-2 py-1 text-[10.5px] font-medium rounded-md inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-100/80 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono tabular-nums text-[10px] ${
                        active ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {queueCounts[tab.id]}
                    </span>
                  </button>
                );
              })}
            </div>

            {(slaQueueSummary.criticalCount > 0 || slaQueueSummary.warningCount > 0) && (
              <div
                data-testid="chat-sla-alert-strip"
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center justify-between gap-2 ${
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
              <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 space-y-2 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-emerald-900 dark:text-emerald-200">
                    {batchSelectedIds.length} selecionada{batchSelectedIds.length === 1 ? '' : 's'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setBatchSelectedIds([]);
                      setPendingBatchConfirm(null);
                    }}
                    className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    Limpar
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    disabled={batchBusy}
                    onClick={() =>
                      setPendingBatchConfirm({
                        action: 'assign',
                        label: `assumir ${batchSelectedIds.length} conversa(s) para ${operatorName}`,
                        assignee: operatorName,
                      })
                    }
                    className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-medium cursor-pointer disabled:opacity-50"
                  >
                    Assumir
                  </button>
                  <button
                    type="button"
                    disabled={batchBusy}
                    onClick={() =>
                      setPendingBatchConfirm({
                        action: 'pause_ai',
                        label: `pausar a IA em ${batchSelectedIds.length} conversa(s)`,
                      })
                    }
                    className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-medium cursor-pointer disabled:opacity-50"
                  >
                    Pausar IA
                  </button>
                  <button
                    type="button"
                    disabled={batchBusy}
                    onClick={() =>
                      setPendingBatchConfirm({
                        action: 'resume_ai',
                        label: `ativar a IA em ${batchSelectedIds.length} conversa(s)`,
                      })
                    }
                    className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-medium cursor-pointer disabled:opacity-50"
                  >
                    Ativar IA
                  </button>
                </div>

                {pendingBatchConfirm && (
                  <div
                    role="alertdialog"
                    aria-label="Confirmar ação em lote nas conversas"
                    className="pt-2 border-t border-emerald-200 dark:border-emerald-800 space-y-1.5"
                  >
                    <p className="text-slate-800 dark:text-slate-100 leading-snug">
                      Confirmar: <strong>{pendingBatchConfirm.label}</strong>?
                    </p>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={batchBusy}
                        onClick={() => setPendingBatchConfirm(null)}
                        className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={batchBusy}
                        onClick={() =>
                          void runInboxBulk({
                            action: pendingBatchConfirm.action,
                            assignee: pendingBatchConfirm.assignee,
                          })
                        }
                        className="px-2 py-0.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-medium cursor-pointer disabled:opacity-50"
                      >
                        {batchBusy ? 'Aplicando...' : 'Confirmar'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {batchNotice && (
              <p
                role={batchNotice.kind === 'error' ? 'alert' : 'status'}
                className={`text-[11px] font-medium ${
                  batchNotice.kind === 'error'
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {batchNotice.text}
              </p>
            )}
          </div>

          {filteredInbox.length === 0 ? (
            <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-2">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                Nenhuma conversa nesta fila.
              </p>
              <button
                type="button"
                onClick={() => {
                  setInboxSearch('');
                  setQueueFilter('todas');
                }}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Limpar filtros
              </button>
            </div>
          ) : (
            <ul className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredInbox.map((lead) => {
                const isSelected = lead.id === activeLead.id;
                const waiting = isLeadWaitingReply(lead);
                const lost = isLeadLost(lead);
                const customerFacingMsgs = lead.messages.filter((m) => !m.isInternalNote);
                const lastMsg =
                  customerFacingMsgs[customerFacingMsgs.length - 1] ??
                  lead.messages[lead.messages.length - 1];
                const displayTags = (lead.tags ?? []).filter(
                  (t) => t.trim().toLowerCase() !== 'perdido',
                );
                const itemSla = computeLeadSlaStatus(lead, effectiveSlaThresholds);
                const isBatchChecked = batchSelectedIds.includes(lead.id);
                const avatarTone = AVATAR_TONES[getLeadAvatarToneIndex(lead.id || lead.name)];

                return (
                  <li key={lead.id} className="flex items-stretch">
                    {batchMode && onBulkAction && (
                      <label className="pl-3 flex items-center cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={isBatchChecked}
                          onChange={() => toggleBatchId(lead.id)}
                          aria-label={`Selecionar conversa de ${lead.name}`}
                          className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700 cursor-pointer"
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
                        setMobilePane('conversa');
                      }}
                      className={`w-full min-w-0 text-left px-3 py-2.5 flex items-start gap-2.5 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-50/75 dark:bg-emerald-950/45'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div
                        aria-hidden="true"
                        className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-xs font-semibold ${avatarTone}`}
                      >
                        {getLeadInitials(lead.name)}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {lead.name}
                          </span>
                          <span
                            className={`text-[10px] font-mono tabular-nums shrink-0 ${
                              waiting && !lost
                                ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {lead.lastInteraction.replace(/^Hoje,\s*/i, '')}
                          </span>
                        </div>

                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 truncate">
                          {lastMsg
                            ? lastMsg.mediaType === 'audio'
                              ? `[Áudio] ${lastMsg.text || 'Mensagem de voz'}`
                              : lastMsg.mediaType === 'image'
                                ? `[Imagem] ${lastMsg.text || 'Foto enviada'}`
                                : lastMsg.text
                            : 'Sem mensagens ainda'}
                        </p>

                        <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <div className="flex items-center gap-1.5 min-w-0 truncate">
                            <span
                              className={
                                lost
                                  ? 'text-rose-700 dark:text-rose-400 font-medium'
                                  : lead.aiPaused
                                    ? 'text-amber-700 dark:text-amber-400 font-medium'
                                    : 'text-emerald-700 dark:text-emerald-400 font-medium'
                              }
                            >
                              {lost ? 'Perdido' : lead.aiPaused ? 'Humano' : 'IA ativa'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              {formatCompactBRL(lead.creditAmount)}
                            </span>
                            {displayTags[0] && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate">{displayTags[0]}</span>
                              </>
                            )}
                          </div>

                          {waiting && !lost && (
                            <span
                              className={`shrink-0 text-[10px] font-semibold font-mono tabular-nums ${
                                itemSla.level === 'critical'
                                  ? 'text-rose-700 dark:text-rose-400'
                                  : itemSla.level === 'warning'
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {itemSla.level === 'critical' || itemSla.level === 'warning'
                                ? itemSla.waitingLabel
                                : 'Aguard.'}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {/* CENTER PANE: THREAD & SLEEK COMPOSER */}
        <section
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`${
            mobilePane === 'conversa' ? 'flex' : 'hidden lg:flex'
          } relative flex-col min-h-[540px] max-h-[calc(100vh-170px)] lg:max-h-none lg:min-h-0 transition-colors ${
            dropActive ? 'ring-2 ring-inset ring-emerald-500' : ''
          }`}
        >
          {/* Clean, Non-Truncating Two-Row Thread Header */}
          <header className="px-3.5 sm:px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 space-y-2">
            {/* Row 1: Identity + Utility Icons */}
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setMobilePane('lista')}
                  aria-label="Voltar para a fila de conversas"
                  className="lg:hidden p-1.5 -ml-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>

                <div
                  aria-hidden="true"
                  className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-xs font-semibold ${activeAvatarTone}`}
                >
                  {getLeadInitials(activeLead.name)}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {activeLead.name}
                    </h2>
                    {activeLeadLost && (
                      <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-400 shrink-0">
                        · Perdido
                      </span>
                    )}
                    {(activeLeadSla.level === 'warning' || activeLeadSla.level === 'critical') && (
                      <span
                        className={`inline-flex items-center gap-0.5 text-[11px] font-mono font-semibold shrink-0 ${
                          activeLeadSla.level === 'critical'
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        · <Clock className="w-3 h-3" /> {activeLeadSla.waitingLabel}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 min-w-0">
                    <span className="font-mono tabular-nums whitespace-nowrap">{activeLead.phone}</span>
                    <button
                      type="button"
                      title="Copiar telefone"
                      aria-label="Copiar telefone do cliente"
                      onClick={() => void handleCopyText('lead-phone', activeLead.phone, 'Telefone copiado.')}
                      className="p-0.5 text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer shrink-0"
                    >
                      {copiedKey === 'lead-phone' ? (
                        <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                    {activeWhatsAppUrl && (
                      <a
                        href={activeWhatsAppUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Abrir conversa no WhatsApp Web"
                        aria-label="Abrir conversa no WhatsApp Web"
                        className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span className="hidden sm:inline">WhatsApp</span>
                      </a>
                    )}
                    {activeLead.assignee && (
                      <span className="hidden md:inline text-slate-400 dark:text-slate-500 truncate">
                        · {activeLead.assignee}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  aria-pressed={threadSearchOpen}
                  onClick={() => setThreadSearchOpen((prev) => !prev)}
                  aria-label="Buscar ou filtrar mensagens nesta conversa"
                  title="Buscar na conversa"
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    threadSearchOpen || threadFilterActive
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                      : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Search className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleExportTranscript}
                  aria-label="Exportar histórico da conversa em TXT"
                  title="Exportar transcrição (.txt)"
                  className="p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white rounded-lg cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  aria-label="Exportar histórico da conversa em CSV"
                  title="Exportar conversa (.csv)"
                  className="p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white rounded-lg cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setSidePanelOpen((prev) => !prev)}
                  aria-label={sidePanelOpen ? 'Ocultar painel do colaborador' : 'Mostrar painel do colaborador'}
                  title={sidePanelOpen ? 'Ocultar detalhes' : 'Mostrar detalhes'}
                  className="hidden lg:inline-flex p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white rounded-lg cursor-pointer"
                >
                  {sidePanelOpen ? (
                    <PanelRightClose className="w-4 h-4" />
                  ) : (
                    <PanelRightOpen className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Row 2: Stage selector + AI status toggle */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="hidden sm:inline text-[11px] text-slate-400 dark:text-slate-500">
                  Etapa:
                </span>
                <label htmlFor="chat-lead-stage" className="sr-only">
                  Etapa do lead no funil
                </label>
                <select
                  id="chat-lead-stage"
                  value={activeLead.stage}
                  onChange={(e) => {
                    const nextStage = e.target.value as LeadStage;
                    setFeedbackError(null);
                    void onUpdateLead(activeLead.id, { stage: nextStage }).catch((err) => {
                      setFeedbackError(
                        err instanceof Error ? err.message : 'Erro ao atualizar etapa do lead.',
                      );
                    });
                  }}
                  className="px-2 py-1 text-xs font-medium bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/50"
                >
                  {(Object.entries(activeNiche.stageLabels) as Array<[LeadStage, string]>).map(
                    ([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ),
                  )}
                </select>
                <span className="hidden md:inline text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  · {formatBRL(activeLead.creditAmount)}
                </span>
              </div>

              <button
                type="button"
                title={
                  activeLead.aiPaused
                    ? 'Retomar atendimento automático da IA'
                    : 'Pausar IA e assumir atendimento humano'
                }
                onClick={() => {
                  setFeedbackError(null);
                  void onToggleAi(activeLead.id, !activeLead.aiPaused).catch((err) => {
                    setFeedbackError(
                      err instanceof Error ? err.message : 'Erro ao alternar status da IA.',
                    );
                  });
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeLead.aiPaused
                    ? 'bg-emerald-700 text-white border-emerald-700 hover:bg-emerald-800'
                    : 'bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {activeLead.aiPaused ? (
                  <Play className="w-3 h-3" />
                ) : (
                  <Pause className="w-3 h-3" />
                )}
                <span>{activeLead.aiPaused ? 'Retomar IA' : 'Pausar IA'}</span>
              </button>
            </div>
          </header>

          {/* In-Thread Search & Filter Toolbar */}
          {(threadSearchOpen || threadFilterActive) && (
            <div
              data-testid="chat-thread-filter-bar"
              className="px-4 py-2 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0"
            >
              <div className="relative flex-1 min-w-[160px]">
                <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <label htmlFor="thread-search-input" className="sr-only">
                  Buscar mensagens na conversa atual
                </label>
                <input
                  id="thread-search-input"
                  type="search"
                  value={threadSearch}
                  onChange={(e) => setThreadSearch(e.target.value)}
                  placeholder="Buscar palavra-chave ou transcrição..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/50"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Filtrar tipo de mensagem"
                  className="inline-flex items-center gap-0.5 p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded-md"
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
                          ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {visibleMessages.length}/{activeLead.messages.length}
                </span>

                {threadFilterActive && (
                  <button
                    type="button"
                    onClick={() => {
                      setThreadSearch('');
                      setThreadFilter('todas');
                    }}
                    className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap cursor-pointer"
                  >
                    Limpar
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Thread Canvas */}
          <div className="relative flex-1 flex flex-col min-h-0">
            {dropActive && (
              <div className="pointer-events-none absolute inset-3 z-20 rounded-xl border-2 border-dashed border-emerald-500 bg-emerald-50/90 dark:bg-emerald-950/90 flex items-center justify-center">
                <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-100">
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
              className="flex-1 min-h-0 px-3.5 sm:px-5 py-4 overflow-y-auto bg-slate-50/80 dark:bg-slate-950/75 scroll-smooth"
            >
              <div key={activeLead.id} className="crm-thread-switch max-w-3xl mx-auto">
                {/* Quiet conversation context header inside thread */}
                {!threadFilterActive && visibleMessages.length > 0 && (
                  <div className="mb-4 flex justify-center">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {activeCategoryLabel} · {formatBRL(activeLead.creditAmount)} · {activeLead.termMonths}x · {activeLead.messages.length}{' '}
                      {activeLead.messages.length === 1 ? 'mensagem' : 'mensagens'}
                    </span>
                  </div>
                )}

                {visibleMessages.length === 0 ? (
                  <div className="py-16 text-center space-y-2">
                    <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                      {threadFilterActive
                        ? 'Nenhuma mensagem encontrada para este filtro.'
                        : 'Nenhuma mensagem trocada com este contato ainda.'}
                    </p>
                    {threadFilterActive && (
                      <button
                        type="button"
                        onClick={() => {
                          setThreadSearch('');
                          setThreadFilter('todas');
                        }}
                        className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        Mostrar todas as mensagens
                      </button>
                    )}
                  </div>
                ) : (
                  visibleMessages.map((msg, idx) => {
                    const prevMsg = idx > 0 ? visibleMessages[idx - 1] : null;
                    const groupedWithPrev = isConsecutiveSameSender(prevMsg, msg);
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
                    const safeMediaUrl = sanitizeMediaUrl(msg.mediaUrl);
                    const spacingClass = idx === 0 ? '' : groupedWithPrev ? 'mt-1.5' : 'mt-3.5';

                    if (msg.isInternalNote) {
                      return (
                        <div
                          key={msg.id}
                          data-chat-message-id={msg.id}
                          data-chat-entrance={entrance?.variant ?? 'settled'}
                          className={`group flex justify-center ${spacingClass} ${entranceClass}`}
                        >
                          <div className="w-full max-w-[92%] rounded-xl px-3.5 py-2.5 bg-amber-50 dark:bg-amber-950/45 border border-amber-200 dark:border-amber-800/80 text-xs text-amber-950 dark:text-amber-100 space-y-1">
                            <div className="flex items-center justify-between gap-2 text-[11px] text-amber-800 dark:text-amber-300">
                              <span className="inline-flex items-center gap-1.5 font-semibold">
                                <Lock className="w-3 h-3 shrink-0" />
                                Nota interna · {msg.authorName ?? 'Equipe'}
                              </span>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void handleCopyText(msg.id, copyContent)}
                                  aria-label="Copiar nota interna"
                                  title="Copiar nota"
                                  className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity p-0.5 text-amber-800 dark:text-amber-300 hover:text-amber-950 dark:hover:text-white cursor-pointer"
                                >
                                  {copiedKey === msg.id ? (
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
                    const isAgent = msg.sender === 'corretor';
                    const bubbleRadius = isIncoming
                      ? groupedWithPrev
                        ? 'rounded-2xl rounded-tl-md'
                        : 'rounded-2xl rounded-bl-sm'
                      : groupedWithPrev
                        ? 'rounded-2xl rounded-tr-md'
                        : 'rounded-2xl rounded-br-sm';

                    return (
                      <div
                        key={msg.id}
                        data-chat-message-id={msg.id}
                        data-chat-entrance={entrance?.variant ?? 'settled'}
                        className={`group flex flex-col ${isIncoming ? 'items-start' : 'items-end'} ${spacingClass} ${entranceClass}`}
                      >
                        <div className={`flex items-end gap-1.5 max-w-[88%] sm:max-w-[78%] ${isIncoming ? 'flex-row' : 'flex-row-reverse'}`}>
                          <div
                            className={`${bubbleRadius} px-3.5 py-2.5 text-[13.5px] leading-relaxed border space-y-1.5 ${
                              isIncoming
                                ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100'
                                : isAgent
                                  ? 'bg-emerald-700 border-emerald-700 text-white'
                                  : 'bg-emerald-50/90 dark:bg-emerald-950/55 border-emerald-200/90 dark:border-emerald-800/80 text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {!groupedWithPrev && (
                              <div
                                className={`flex items-center gap-1.5 text-[11px] font-medium ${
                                  isAgent
                                    ? 'text-emerald-100'
                                    : msg.sender === 'ia'
                                      ? 'text-emerald-800 dark:text-emerald-300'
                                      : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {msg.sender === 'ia' ? (
                                  <Bot className="w-3 h-3 shrink-0" />
                                ) : (
                                  <User className="w-3 h-3 shrink-0" />
                                )}
                                <span className="truncate">
                                  {isIncoming
                                    ? activeLead.name
                                    : msg.sender === 'ia'
                                      ? 'Assistente IA'
                                      : 'Atendente'}
                                </span>
                              </div>
                            )}

                            {msg.mediaType === 'image' && safeMediaUrl && (
                              <a
                                href={safeMediaUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="block overflow-hidden rounded-lg border border-black/10 dark:border-white/10"
                              >
                                <img
                                  src={safeMediaUrl}
                                  alt={msg.text || 'Imagem da conversa'}
                                  referrerPolicy="no-referrer"
                                  className="max-h-60 w-auto object-contain bg-white dark:bg-slate-950"
                                />
                              </a>
                            )}

                            {msg.mediaType === 'audio' && safeMediaUrl && (
                              <div className="space-y-1">
                                <audio controls src={safeMediaUrl} className="max-w-full h-9" />
                                {msg.transcript && (
                                  <p
                                    className={`text-xs ${
                                      isAgent
                                        ? 'text-emerald-100'
                                        : 'text-slate-600 dark:text-slate-300'
                                    }`}
                                  >
                                    Transcrição: {msg.transcript}
                                  </p>
                                )}
                              </div>
                            )}

                            {msg.text && (!msg.transcript || msg.text !== msg.transcript) && (
                              <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                            )}

                            <div
                              className={`flex items-center justify-end gap-1 text-[10px] font-mono tabular-nums ${
                                isAgent
                                  ? 'text-emerald-100/90'
                                  : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              <span>{msg.timestamp}</span>
                              {!isIncoming && msg.whatsappDelivered && (
                                <CheckCheck
                                  className={`w-3.5 h-3.5 ${
                                    isAgent
                                      ? 'text-emerald-200'
                                      : 'text-emerald-600 dark:text-emerald-400'
                                  }`}
                                  aria-label="Entregue no WhatsApp"
                                />
                              )}
                            </div>
                          </div>

                          {/* Discrete side action buttons on hover/focus */}
                          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity shrink-0 mb-1">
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
                              title="Citar"
                              className="p-1 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <Reply className="w-3.5 h-3.5" />
                            </button>

                            {copyContent && (
                              <button
                                type="button"
                                onClick={() => void handleCopyText(msg.id, copyContent)}
                                aria-label="Copiar texto da mensagem"
                                title="Copiar"
                                className="p-1 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                {copiedKey === msg.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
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
                                title="Responder com IA"
                                className="p-1 rounded-md text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 cursor-pointer disabled:opacity-50"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}

                {sending && (
                  <div
                    data-chat-typing="true"
                    className={`mt-3 flex flex-col ${
                      composerMode === 'nota_interna' ? 'items-center' : 'items-end'
                    } crm-msg-enter-outgoing`}
                  >
                    <div
                      className={`inline-flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs border ${
                        composerMode === 'cliente' && !activeLead.aiPaused
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                          : composerMode === 'nota_interna'
                            ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                            : 'bg-emerald-700 border-emerald-700 text-white'
                      }`}
                    >
                      {composerMode === 'cliente' && !activeLead.aiPaused ? (
                        <Bot className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                      ) : composerMode === 'nota_interna' ? (
                        <Lock className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                      ) : (
                        <User className="w-3.5 h-3.5 text-emerald-100 shrink-0" />
                      )}
                      <span>
                        {composerMode === 'cliente' && !activeLead.aiPaused
                          ? 'Assistente IA respondendo'
                          : composerMode === 'nota_interna'
                            ? 'Salvando nota interna'
                            : 'Enviando'}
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

            {(showScrollBottom || unreadBelowCount > 0) && (
              <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
                <button
                  type="button"
                  onClick={() => scrollThreadToBottom(true)}
                  className="pointer-events-auto crm-jump-enter inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900/90 dark:bg-emerald-700 hover:bg-slate-800 dark:hover:bg-emerald-600 rounded-full shadow-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                  {unreadBelowCount > 0 ? (
                    <>
                      <span className="font-mono tabular-nums">{unreadBelowCount}</span>
                      <span>{unreadBelowCount === 1 ? 'nova' : 'novas'}</span>
                    </>
                  ) : (
                    <span>Ir para o fim</span>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Sleek Unified Composer */}
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className={`relative px-3 sm:px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 shrink-0 space-y-2 ${
              composerMode === 'nota_interna'
                ? 'bg-amber-50/40 dark:bg-amber-950/20'
                : 'bg-white dark:bg-slate-900'
            }`}
          >
            {/* Optional Notice / Error Feedback */}
            {feedbackError && (
              <div
                role="alert"
                className="flex items-start justify-between gap-2 text-xs text-red-700 dark:text-red-200 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg px-3 py-1.5"
              >
                <span>{feedbackError}</span>
                <button
                  type="button"
                  onClick={() => setFeedbackError(null)}
                  aria-label="Dispensar erro"
                  className="text-red-600 dark:text-red-300 hover:text-red-900 dark:hover:text-white cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {feedbackNotice && !feedbackError && (
              <p
                role="status"
                className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400"
              >
                {feedbackNotice}
              </p>
            )}

            {/* Collapsible Atalhos Drawer */}
            {composerDrawer === 'atalhos' && composerMode !== 'nota_interna' && (
              <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5 max-h-36 overflow-y-auto">
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 px-1">
                  <span className="font-medium">Atalhos rápidos (ou digite / no campo)</span>
                  <button
                    type="button"
                    onClick={() => setComposerDrawer('none')}
                    className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    aria-label="Fechar atalhos"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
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
                      className="px-2.5 py-1 text-[11px] text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded-md border border-slate-200 dark:border-slate-700 whitespace-nowrap cursor-pointer"
                    >
                      <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 mr-1">
                        {snippet.shortcut}
                      </span>
                      {snippet.title}
                    </button>
                  ))}
                  {activeNiche.quickReplies.slice(0, 3).map((qr, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => applySlashCommand(qr)}
                      className="px-2.5 py-1 text-[11px] text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md whitespace-nowrap cursor-pointer"
                    >
                      {qr.slice(0, 34)}…
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Collapsible Catálogo Business Drawer */}
            {composerDrawer === 'catalogo' && showCatalogOption && composerMode !== 'nota_interna' && (
              <div className="p-2 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/80 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-emerald-800 dark:text-emerald-300 px-1">
                  <span className="font-medium">Ofertas em destaque do Catálogo Business</span>
                  <button
                    type="button"
                    onClick={() => setComposerDrawer('none')}
                    className="hover:text-emerald-950 dark:hover:text-white cursor-pointer"
                    aria-label="Fechar catálogo"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {topCatalogOffers.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        const offerText = `Separei a opção #${item.rank} do nosso catálogo oficial para você: ${item.name} por ${formatBRL(item.priceBRL)}${item.description ? ` — ${item.description}` : ''}. Posso reservar ou enviar as condições agora?`;
                        updateDraftForActiveLead(offerText);
                        setComposerMode('corretor');
                        setComposerDrawer('none');
                        if (onRecordCatalogOffer) {
                          void onRecordCatalogOffer(item.id);
                        }
                        composerTextareaRef.current?.focus();
                      }}
                      className="px-2.5 py-1 text-xs text-emerald-900 dark:text-emerald-100 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-md whitespace-nowrap cursor-pointer"
                    >
                      <span className="font-mono font-semibold mr-1">#{item.rank}</span>
                      {item.name.slice(0, 28)}
                      {item.name.length > 28 ? '…' : ''} ·{' '}
                      <span className="font-mono tabular-nums">{formatBRL(item.priceBRL)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Slash Command Autocomplete Popover */}
            {slashCommands.length > 0 && (
              <div
                role="listbox"
                aria-label="Comandos rápidos de mensagem"
                data-testid="chat-slash-menu"
                className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg shadow-lg divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto"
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
                        selected
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-slate-900 dark:text-white'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                            {cmd.shortcut}
                          </span>
                          <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {cmd.title}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {cmd.preview}
                        </p>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 shrink-0">
                        Enter
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Quoted Reply Preview */}
            {quotedReply && composerMode !== 'nota_interna' && (
              <div
                data-testid="chat-quoted-reply"
                className="flex items-start justify-between gap-2 px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-emerald-800 dark:text-emerald-400 truncate">
                    Respondendo a {quotedReply.authorLabel}
                  </p>
                  <p className="text-slate-600 dark:text-slate-300 truncate">
                    {quotedReply.snippet}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => updateQuoteForActiveLead(null)}
                  aria-label="Cancelar citação"
                  className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Pending Attachment Preview */}
            {attachment && composerMode !== 'nota_interna' && (
              <div className="flex items-center justify-between gap-3 p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg">
                <div className="flex items-center gap-2.5 min-w-0">
                  {attachment.mediaType === 'image' ? (
                    <img
                      src={attachment.previewUrl}
                      alt="Prévia do anexo"
                      className="w-10 h-10 rounded object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                  ) : (
                    <audio controls src={attachment.previewUrl} className="h-8 max-w-[210px]" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                      {attachment.fileName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {attachment.mediaType === 'image'
                        ? 'Pronta para envio / análise IA'
                        : 'Áudio pronto para envio / transcrição IA'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearAttachment}
                  aria-label="Remover anexo"
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Compact Mode Switch + AI Copilot Row */}
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {(
                  [
                    { id: 'corretor', label: whatsappConnected ? 'WhatsApp' : 'Responder' },
                    { id: 'nota_interna', label: 'Nota Interna' },
                    { id: 'cliente', label: 'Simular Cliente' },
                  ] as const
                ).map((mode) => {
                  const active = composerMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setComposerMode(mode.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? mode.id === 'nota_interna'
                            ? 'bg-amber-100 dark:bg-amber-950 text-amber-950 dark:text-amber-200 shadow-xs'
                            : 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {mode.id === 'nota_interna' && <Lock className="w-3 h-3" />}
                      {mode.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={copilotBusy !== null}
                  onClick={() => void handleCopilotDraft('suggest_reply')}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-md hover:bg-emerald-100 dark:hover:bg-emerald-900/60 whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  <Sparkles className="w-3 h-3" />
                  {copilotBusy === 'suggest' ? 'Gerando...' : 'Sugerir IA'}
                </button>
                <button
                  type="button"
                  disabled={copilotBusy !== null || !draft.trim()}
                  onClick={() => void handleCopilotDraft('improve_draft')}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer disabled:opacity-45"
                >
                  <Wand2 className="w-3 h-3" />
                  {copilotBusy === 'improve' ? 'Melhorando...' : 'Melhorar'}
                </button>
              </div>
            </div>

            {/* Unified Input Box with Bottom Action Toolbar */}
            <div
              className={`rounded-xl border transition-colors bg-white dark:bg-slate-950 focus-within:ring-2 ${
                composerMode === 'nota_interna'
                  ? 'border-amber-300 dark:border-amber-700 focus-within:ring-amber-500/30 focus-within:border-amber-500'
                  : 'border-slate-300 dark:border-slate-700 focus-within:ring-emerald-600/30 focus-within:border-emerald-600'
              }`}
            >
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

              <label htmlFor="chat-message-input" className="sr-only">
                Mensagem da conversa
              </label>
              <textarea
                ref={composerTextareaRef}
                id="chat-message-input"
                rows={1}
                value={draft}
                onChange={(e) => updateDraftForActiveLead(e.target.value)}
                onPaste={handleComposerPaste}
                onKeyDown={handleComposerKeyDown}
                placeholder={
                  composerMode === 'nota_interna'
                    ? 'Escreva uma nota interna (visível só para a equipe)...'
                    : composerMode === 'corretor'
                      ? 'Escreva sua mensagem ou digite / para atalhos...'
                      : 'Simule a pergunta do cliente para testar a IA...'
                }
                className="w-full px-3.5 pt-2.5 pb-1 text-sm bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none leading-snug focus:outline-none min-h-[44px] max-h-[140px]"
              />

              <div className="px-2.5 pb-2 pt-1 flex items-center justify-between gap-2">
                <div className="flex items-center gap-0.5 min-w-0 overflow-x-auto">
                  {composerMode !== 'nota_interna' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => imageInputRef.current?.click()}
                        aria-label="Anexar imagem"
                        title="Anexar imagem ou colar (Ctrl+V)"
                        className="p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white rounded-md cursor-pointer shrink-0"
                      >
                        <ImagePlus className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => audioInputRef.current?.click()}
                        aria-label="Anexar arquivo de áudio"
                        title="Anexar arquivo de áudio"
                        className="p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white rounded-md cursor-pointer shrink-0"
                      >
                        <Upload className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleRecording()}
                        aria-label={recording ? 'Parar gravação de áudio' : 'Gravar mensagem de voz'}
                        title={recording ? 'Parar gravação' : 'Gravar áudio'}
                        className={`p-1.5 rounded-md cursor-pointer shrink-0 ${
                          recording
                            ? 'bg-red-600 text-white hover:bg-red-700'
                            : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {recording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        aria-pressed={composerDrawer === 'atalhos'}
                        onClick={() =>
                          setComposerDrawer((prev) => (prev === 'atalhos' ? 'none' : 'atalhos'))
                        }
                        title="Abrir atalhos rápidos"
                        className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md cursor-pointer shrink-0 ${
                          composerDrawer === 'atalhos'
                            ? 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white'
                            : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Zap className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Atalhos</span>
                      </button>
                      {showCatalogOption && (
                        <button
                          type="button"
                          aria-pressed={composerDrawer === 'catalogo'}
                          onClick={() =>
                            setComposerDrawer((prev) => (prev === 'catalogo' ? 'none' : 'catalogo'))
                          }
                          title="Inserir oferta do Catálogo Business"
                          className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md cursor-pointer shrink-0 ${
                            composerDrawer === 'catalogo'
                              ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                              : 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                          }`}
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Catálogo</span>
                        </button>
                      )}
                      <button
                        type="button"
                        aria-pressed={sendAsVoiceTts}
                        onClick={() => setSendAsVoiceTts((v) => !v)}
                        title="Enviar resposta em áudio (voz IA)"
                        className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md cursor-pointer shrink-0 ${
                          sendAsVoiceTts
                            ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                            : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span className="hidden md:inline">Voz IA</span>
                      </button>
                    </>
                  ) : (
                    <span className="text-[11px] text-amber-800 dark:text-amber-300 px-1 truncate">
                      Nota privada — nunca enviada ao cliente
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {draft.length > 0 && (
                    <span className="hidden sm:inline text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                      {draft.length}
                    </span>
                  )}
                  <button
                    type="submit"
                    disabled={sending}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white rounded-lg disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer ${
                      composerMode === 'nota_interna'
                        ? 'bg-amber-600 hover:bg-amber-700'
                        : 'bg-emerald-700 hover:bg-emerald-800'
                    }`}
                  >
                    {composerMode === 'nota_interna' ? (
                      <Lock className="w-3.5 h-3.5" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    {sending
                      ? 'Enviando...'
                      : composerMode === 'nota_interna'
                        ? 'Salvar'
                        : 'Enviar'}
                  </button>
                </div>
              </div>
            </div>

            {(!whatsappConnected || !geminiConfigured) && composerMode !== 'nota_interna' && (
              <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                {!whatsappConnected
                  ? 'Modo sandbox local — conecte o WhatsApp em "WhatsApp e IA" para entrega real.'
                  : ''}
                {!geminiConfigured
                  ? `${!whatsappConnected ? ' · ' : ''}Cadastre uma chave em "Chaves de API" para IA ao vivo.`
                  : ''}
              </p>
            )}
          </form>
        </section>

        {/* RIGHT PANE: INDEPENDENTLY SCROLLABLE COLLABORATOR PANEL */}
        <div
          className={`${
            mobilePane === 'detalhes'
              ? 'flex flex-col max-h-[calc(100vh-180px)]'
              : sidePanelOpen
                ? 'hidden lg:flex lg:flex-col'
                : 'hidden'
          } min-h-0 lg:border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-y-auto`}
        >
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
      </div>
    </div>
  );
}
