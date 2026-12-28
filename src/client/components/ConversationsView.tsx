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
import {
  AlertTriangle,
  ArrowLeft,
  AtSign,
  BellRing,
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
  Hash,
  ImagePlus,
  Inbox,
  Link2,
  Lock,
  MessageCircle,
  MessageSquareText,
  Mic,
  MoreVertical,
  PackageSearch,
  Pause,
  Play,
  Plus,
  Receipt,
  Reply,
  Search,
  Send,
  ShoppingBag,
  Sparkles,
  Square,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  UserRound,
  Users,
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
import { computeHandoffAlerts } from '../../shared/handoffAlerts';
import {
  AUTO_RESUME_OPTIONS,
  computeAutoResumeAiDecision,
  getAutoResumeStorageKey,
  parseAutoResumeMinutes,
  pickMostUrgentUnpaidInvoice,
  type AutoResumeMinutes,
} from '../../shared/pixReminders';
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
import {
  computeChannelUnreadCount,
  filterTeamChatMessages,
  formatTeamChatClock,
  MAX_MEMBER_STATUS_TEXT_LEN,
  resolveChannelDisplayName,
  sortTeamChannels,
  TEAM_MEMBER_STATUS_COLORS,
  TEAM_MEMBER_STATUS_LABELS,
  type TeamChatChannel,
  type TeamChatMember,
  type TeamChatMemberStatus,
  type TeamChatMessage,
  type TenantTeamChatSnapshot,
} from '../../shared/teamChat';
import {
  addTeamChatMemberApi,
  createOrGetTeamChatChannelApi,
  deleteTeamChatMessageApi,
  markTeamChatChannelReadApi,
  removeTeamChatMemberApi,
  sendTeamChatMessageApi,
  sendTeamChatNudgeApi,
  updateTeamChatMemberStatusApi,
  type CustomLeadFieldWritePayload,
} from '../api';
import { safeCopyToClipboard } from '../utils/clipboard';
import { CollaboratorSidePanel, type SidePanelTab } from './CollaboratorSidePanel';
import { TeamChatInfoDrawer } from './TeamChatInfoDrawer';
import { ChatQuickMacrosSidebar } from './ChatQuickMacrosSidebar';
import { ChatTeamQuickDrawer } from './ChatTeamQuickDrawer';
import { StockAvailabilityAssistantModal } from './StockAvailabilityAssistantModal';
import { ChatStockAutoQuotePanel } from './ChatStockAutoQuotePanel';
import type { AgentTeamMember } from '../../shared/agentPlatform';
import type { CustomLeadField } from '../../shared/customLeadFields';
import type {
  BackorderApprovalRequest,
  BackorderDecisionAction,
  ExternalStockConnectorConfig,
  ExternalStockLookupResult,
} from '../../shared/externalStockApi';
import {
  filterBackordersForLead,
  type RegisteredSupplier,
} from '../../shared/supplierDirectory';
import type { WhatsAppWebContextPayload } from '../../shared/browserExtension';

interface ConversationsViewProps {
  tenantId?: string;
  companyName?: string;
  activeNiche: NichePreset;
  leads: Lead[];
  invoices: Invoice[];
  selectedLeadId: string | null;
  operatorName: string;
  geminiConfigured: boolean;
  whatsappConnected: boolean;
  isWhatsAppBusinessActive?: boolean;
  extensionMode?: boolean;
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
      name: string;
      phone: string;
      category: string;
      creditAmount: number;
      termMonths: number;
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
  externalStock?: ExternalStockConnectorConfig;
  onLookupExternalStock?: (payload: {
    query: string;
    quantity?: number;
    mode?: 'auto' | 'live' | 'storefront_axios' | 'catalog_fallback';
  }) => Promise<ExternalStockLookupResult>;
  onCreateBackorderRequest?: (payload: {
    sku: string;
    productName: string;
    customerName?: string;
    customerPhone?: string;
    quantity: number;
    estimatedUnitPriceBRL: number;
    supplierId?: string;
    supplierName?: string;
    supplierEtaDays?: number;
  }) => Promise<BackorderApprovalRequest>;
  onDecideBackorderRequest?: (
    backorderId: string,
    payload: {
      action: BackorderDecisionAction;
      supplierQuoteBRL?: number;
      supplierEtaDays?: number;
      managerNote?: string;
    },
  ) => Promise<BackorderApprovalRequest>;
  onSaveSuppliers?: (nextSuppliers: RegisteredSupplier[]) => Promise<void>;
  whatsappContext?: WhatsAppWebContextPayload | null;
  onSendToWhatsAppWeb?: (text: string, autoSend?: boolean) => void;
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
type MobilePane = 'lista' | 'conversa' | 'painel';
type RailFolder = 'tudo' | 'clientes' | 'aguardando' | 'ia' | 'humano' | 'equipe';
type RightToolTab = 'detalhes' | 'perfil' | 'respostas' | 'equipe' | 'estoque';
type ActiveChatTarget = { kind: 'lead'; id: string } | { kind: 'team'; id: string };

type TeamStreamPayload =
  | { type: 'snapshot'; tenantId: string; snapshot: TenantTeamChatSnapshot }
  | { type: 'message_created'; tenantId: string; message: TeamChatMessage; channel: TeamChatChannel }
  | { type: 'message_deleted'; tenantId: string; channelId: string; messageId: string }
  | { type: 'channel_created'; tenantId: string; channel: TeamChatChannel }
  | { type: 'member_added'; tenantId: string; member: TeamChatMember }
  | { type: 'member_updated'; tenantId: string; member: TeamChatMember }
  | { type: 'member_removed'; tenantId: string; memberId: string }
  | { type: 'nudge'; tenantId: string; channelId: string; fromName: string; at: string }
  | { type: 'read_updated'; tenantId: string; channelId: string; readAt: string };

const AVATAR_TONES = [
  'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300',
  'bg-sky-100 text-sky-800 dark:bg-sky-950/80 dark:text-sky-300',
  'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
  'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300',
  'bg-teal-100 text-teal-800 dark:bg-teal-950/80 dark:text-teal-300',
  'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300',
] as const;

const TEAM_AUTHOR_COLORS = [
  'text-emerald-700 dark:text-emerald-400',
  'text-sky-700 dark:text-sky-400',
  'text-violet-700 dark:text-violet-400',
  'text-amber-700 dark:text-amber-400',
  'text-teal-700 dark:text-teal-400',
  'text-rose-700 dark:text-rose-400',
] as const;

const RAIL_LABELS: Record<RailFolder, string> = {
  tudo: 'Todas as conversas',
  clientes: 'Clientes WhatsApp',
  aguardando: 'Aguardando resposta',
  ia: 'Atendimento IA',
  humano: 'Atendimento humano',
  equipe: 'Equipe interna',
};

export function ConversationsView({
  tenantId = 'default-tenant',
  companyName,
  activeNiche,
  leads,
  invoices,
  selectedLeadId,
  operatorName,
  geminiConfigured,
  whatsappConnected,
  isWhatsAppBusinessActive = false,
  extensionMode = false,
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
  externalStock,
  onLookupExternalStock,
  onCreateBackorderRequest,
  onDecideBackorderRequest,
  onSaveSuppliers,
  whatsappContext = null,
  onSendToWhatsAppWeb,
}: ConversationsViewProps) {
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const [workspaceWidth, setWorkspaceWidth] = useState(1180);
  const [stockModalOpen, setStockModalOpen] = useState(false);

  // Active thread target (Customer WhatsApp OR Internal Tenant Team Channel/DM)
  const [activeTarget, setActiveTarget] = useState<ActiveChatTarget>(() =>
    selectedLeadId
      ? { kind: 'lead', id: selectedLeadId }
      : leads[0]
        ? { kind: 'lead', id: leads[0].id }
        : { kind: 'team', id: '' },
  );

  useEffect(() => {
    if (selectedLeadId) {
      setActiveTarget((prev) =>
        prev.kind === 'lead' && prev.id === selectedLeadId
          ? prev
          : { kind: 'lead', id: selectedLeadId },
      );
    }
  }, [selectedLeadId]);

  // Navigation & sidebars
  const [railFolder, setRailFolder] = useState<RailFolder>('tudo');
  const [inboxSearch, setInboxSearch] = useState('');
  const [sortByUrgency, setSortByUrgency] = useState(false);
  const [mobilePane, setMobilePane] = useState<MobilePane>('conversa');

  // Right Productivity Sidebar OPEN by default on wide desktop so tools are immediately visible!
  const [rightSidebarOpen, setRightSidebarOpen] = useState(true);
  const [rightToolTab, setRightToolTab] = useState<RightToolTab>('detalhes');
  const [mediumDrawerOpen, setMediumDrawerOpen] = useState(false);

  // Batch actions
  const [batchMode, setBatchMode] = useState(false);
  const [batchSelectedIds, setBatchSelectedIds] = useState<string[]>([]);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchNotice, setBatchNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [pendingBatchConfirm, setPendingBatchConfirm] = useState<{
    action: BulkLeadAction;
    label: string;
    assignee?: string;
  } | null>(null);

  // Lightweight Popovers & Modals
  const [statusPopoverOpen, setStatusPopoverOpen] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [leadLinkDrawerOpen, setLeadLinkDrawerOpen] = useState(false);
  const [inlineModal, setInlineModal] = useState<'none' | 'channel' | 'member'>('none');

  // Team Chat SSE State
  const [teamSnapshot, setTeamSnapshot] = useState<TenantTeamChatSnapshot | null>(null);
  const [teamLoading, setTeamLoading] = useState(true);
  const [teamLinkedLeadId, setTeamLinkedLeadId] = useState('');
  const [teamDraft, setTeamDraft] = useState('');
  const [teamSending, setTeamSending] = useState(false);
  const [confirmDeleteTeamMsgId, setConfirmDeleteTeamMsgId] = useState<string | null>(null);
  const [nudgeBanner, setNudgeBanner] = useState<{ fromName: string; at: string } | null>(null);
  const [nudgingShake, setNudgingShake] = useState(false);
  const nudgeTimerRef = useRef<number | null>(null);

  // MSN personal presence editor
  const [myStatusDraft, setMyStatusDraft] = useState<TeamChatMemberStatus>('online');
  const [myStatusTextDraft, setMyStatusTextDraft] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);

  // Inline creation forms
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelTopic, setNewChannelTopic] = useState('');
  const [creatingChannel, setCreatingChannel] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberRole, setNewMemberRole] = useState('Atendente');
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [addingMember, setAddingMember] = useState(false);

  // Container-width responsiveness
  useEffect(() => {
    const el = workspaceRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width;
      if (typeof w === 'number' && w > 0) setWorkspaceWidth(w);
    });
    obs.observe(el);
    setWorkspaceWidth(el.getBoundingClientRect().width || 1180);
    return () => obs.disconnect();
  }, []);

  const isExtraWide = workspaceWidth >= 1340;
  const isWide4Col = workspaceWidth >= 1040;
  const isMedium = workspaceWidth >= 680 && workspaceWidth < 1040;
  const isTightTablet = workspaceWidth >= 680 && workspaceWidth < 860;
  const isCompactMobile = workspaceWidth < 680;

  useEffect(() => {
    const onKey = (ev: globalThis.KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setMediumDrawerOpen(false);
        setStatusPopoverOpen(false);
        setHeaderMenuOpen(false);
        setLeadLinkDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Tenant-isolated real-time SSE for team chat + MSN presence + nudge
  useEffect(() => {
    setTeamSnapshot(null);
    setTeamLoading(true);
    const source = new EventSource('/api/team-chat/stream');

    source.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data) as TeamStreamPayload;
        if (data.tenantId !== tenantId) return;

        if (data.type === 'snapshot') {
          setTeamSnapshot(data.snapshot);
          setTeamLoading(false);
          return;
        }

        if (data.type === 'nudge') {
          setNudgeBanner({ fromName: data.fromName, at: data.at });
          setNudgingShake(false);
          requestAnimationFrame(() => setNudgingShake(true));
          if (nudgeTimerRef.current !== null) window.clearTimeout(nudgeTimerRef.current);
          nudgeTimerRef.current = window.setTimeout(() => {
            setNudgingShake(false);
            setNudgeBanner(null);
          }, 4200);
          return;
        }

        setTeamSnapshot((prev) => {
          if (!prev || prev.tenantId !== tenantId) return prev;
          if (data.type === 'message_created') {
            const exists = prev.messages.some((m) => m.id === data.message.id);
            const nextMsgs = exists ? prev.messages : [...prev.messages, data.message];
            const nextChannels = sortTeamChannels(
              prev.channels.map((c) => (c.id === data.channel.id ? data.channel : c)),
            );
            return { ...prev, messages: nextMsgs, channels: nextChannels };
          }
          if (data.type === 'message_deleted') {
            return { ...prev, messages: prev.messages.filter((m) => m.id !== data.messageId) };
          }
          if (data.type === 'channel_created') {
            if (prev.channels.some((c) => c.id === data.channel.id)) return prev;
            return { ...prev, channels: sortTeamChannels([...prev.channels, data.channel]) };
          }
          if (data.type === 'member_added') {
            if (prev.members.some((m) => m.id === data.member.id)) return prev;
            return { ...prev, members: [...prev.members, data.member] };
          }
          if (data.type === 'member_updated') {
            return {
              ...prev,
              members: prev.members.map((m) => (m.id === data.member.id ? data.member : m)),
            };
          }
          if (data.type === 'member_removed') {
            return { ...prev, members: prev.members.filter((m) => m.id !== data.memberId) };
          }
          if (data.type === 'read_updated') {
            return {
              ...prev,
              lastReadByChannel: { ...prev.lastReadByChannel, [data.channelId]: data.readAt },
            };
          }
          return prev;
        });
      } catch {
        // ignore malformed frames
      }
    };

    source.onerror = () => {
      setTeamLoading(false);
    };

    return () => {
      source.close();
    };
  }, [tenantId]);

  const currentTeamMember = useMemo(() => {
    const members = teamSnapshot?.members ?? [];
    const byName = members.find(
      (m) => m.name.trim().toLowerCase() === operatorName.trim().toLowerCase(),
    );
    return byName ?? members.find((m) => m.isOwner) ?? members[0] ?? null;
  }, [teamSnapshot?.members, operatorName]);

  useEffect(() => {
    if (!currentTeamMember) return;
    setMyStatusDraft(currentTeamMember.status || 'online');
    setMyStatusTextDraft(currentTeamMember.statusText || '');
  }, [currentTeamMember?.id, currentTeamMember?.status, currentTeamMember?.statusText]);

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
  const handoffSummary = useMemo(
    () => computeHandoffAlerts(leads, effectiveSlaThresholds),
    [leads, effectiveSlaThresholds],
  );

  // Auto-resume AI timer persisted per tenant
  const [autoResumeMinutes, setAutoResumeMinutes] = useState<AutoResumeMinutes>(() => {
    if (typeof window === 'undefined') return 0;
    try {
      return parseAutoResumeMinutes(
        window.localStorage.getItem(getAutoResumeStorageKey(tenantId)),
      );
    } catch {
      return 0;
    }
  });
  const [autoResumeTick, setAutoResumeTick] = useState(() => Date.now());
  const autoResumingIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      setAutoResumeMinutes(
        parseAutoResumeMinutes(
          window.localStorage.getItem(getAutoResumeStorageKey(tenantId)),
        ),
      );
    } catch {
      setAutoResumeMinutes(0);
    }
  }, [tenantId]);

  const handleChangeAutoResume = (next: AutoResumeMinutes) => {
    setAutoResumeMinutes(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(getAutoResumeStorageKey(tenantId), String(next));
      } catch {
        // ignore storage quota errors
      }
    }
  };

  useEffect(() => {
    if (autoResumeMinutes <= 0) return;
    const timer = window.setInterval(() => {
      setAutoResumeTick(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [autoResumeMinutes]);

  useEffect(() => {
    if (autoResumeMinutes <= 0) return;
    const pausedLeads = leads.filter((l) => l.aiPaused);
    if (pausedLeads.length === 0) return;
    for (const lead of pausedLeads) {
      if (autoResumingIdsRef.current.has(lead.id)) continue;
      const decision = computeAutoResumeAiDecision(
        lead,
        autoResumeMinutes,
        autoResumeTick,
      );
      if (decision.shouldResume) {
        autoResumingIdsRef.current.add(lead.id);
        void onToggleAi(lead.id, false).finally(() => {
          autoResumingIdsRef.current.delete(lead.id);
        });
      }
    }
  }, [leads, autoResumeMinutes, autoResumeTick, onToggleAi]);

  const leadsById = useMemo(() => {
    const map = new Map<string, Lead>();
    for (const l of leads) map.set(l.id, l);
    return map;
  }, [leads]);

  const mappedQueueFilter: InboxQueueFilter =
    railFolder === 'aguardando'
      ? 'aguardando'
      : railFolder === 'ia'
        ? 'ia_ativa'
        : railFolder === 'humano'
          ? 'humano'
          : 'todas';

  const filteredLeads = useMemo(() => {
    const base = filterInboxLeads(leads, inboxSearch, mappedQueueFilter);
    return sortByUrgency ? sortLeadsBySlaUrgency(base, effectiveSlaThresholds) : base;
  }, [leads, inboxSearch, mappedQueueFilter, sortByUrgency, effectiveSlaThresholds]);

  const teamUnreadByChannel = useMemo(() => {
    const map: Record<string, number> = {};
    if (!teamSnapshot) return map;
    const myId = currentTeamMember?.id ?? '';
    for (const ch of teamSnapshot.channels) {
      map[ch.id] = computeChannelUnreadCount(
        teamSnapshot.messages,
        ch.id,
        teamSnapshot.lastReadByChannel[ch.id],
        myId,
      );
    }
    return map;
  }, [teamSnapshot, currentTeamMember?.id]);

  const totalTeamUnread = useMemo(
    () => Object.values(teamUnreadByChannel).reduce((sum, n) => sum + n, 0),
    [teamUnreadByChannel],
  );

  const filteredTeamChannels = useMemo(() => {
    const all = teamSnapshot?.channels ?? [];
    const q = inboxSearch.trim().toLowerCase();
    return all.filter((ch) => {
      if (!q) return true;
      const displayName = resolveChannelDisplayName(
        ch,
        teamSnapshot?.members ?? [],
        currentTeamMember?.id,
      ).toLowerCase();
      return (
        displayName.includes(q) ||
        ch.name.toLowerCase().includes(q) ||
        (ch.topic?.toLowerCase().includes(q) ?? false) ||
        (ch.lastMessagePreview?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [teamSnapshot, inboxSearch, currentTeamMember?.id]);

  const quickTeamMembers = useMemo(() => {
    if (!teamSnapshot) return [];
    const q = inboxSearch.trim().toLowerCase();
    const dmChannels = teamSnapshot.channels.filter((c) => c.kind === 'dm');
    return teamSnapshot.members.filter((m) => {
      if (currentTeamMember && m.id === currentTeamMember.id) return false;
      const alreadyHasDm = dmChannels.some(
        (c) =>
          c.memberIds.includes(m.id) &&
          (!currentTeamMember || c.memberIds.includes(currentTeamMember.id)),
      );
      if (alreadyHasDm) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q) ||
        (m.statusText?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [teamSnapshot, currentTeamMember, inboxSearch]);

  const activeLead = useMemo(() => {
    if (activeTarget.kind === 'lead') {
      return leads.find((l) => l.id === activeTarget.id) ?? leads[0] ?? null;
    }
    return null;
  }, [activeTarget, leads]);

  const fallbackLeadForSidebar = activeLead ?? leads[0] ?? null;

  const activeTeamChannel = useMemo(() => {
    if (activeTarget.kind !== 'team' || !teamSnapshot) return null;
    return (
      teamSnapshot.channels.find((c) => c.id === activeTarget.id) ??
      teamSnapshot.channels[0] ??
      null
    );
  }, [activeTarget, teamSnapshot]);

  const geralChannel = useMemo(
    () => teamSnapshot?.channels.find((c) => c.kind === 'geral') ?? teamSnapshot?.channels[0] ?? null,
    [teamSnapshot?.channels],
  );

  const geralMessages = useMemo(() => {
    if (!teamSnapshot || !geralChannel) return [];
    return teamSnapshot.messages.filter((m) => m.channelId === geralChannel.id);
  }, [teamSnapshot, geralChannel]);

  useEffect(() => {
    if (!activeTeamChannel) return;
    if ((teamUnreadByChannel[activeTeamChannel.id] ?? 0) === 0) return;
    void markTeamChatChannelReadApi(activeTeamChannel.id).catch(() => {
      // ignore transient mark-read error
    });
  }, [activeTeamChannel?.id, teamUnreadByChannel]);

  const activeLeadInvoices = useMemo(() => {
    if (!activeLead) return [];
    return invoices.filter(
      (inv) =>
        inv.leadId === activeLead.id ||
        inv.customerName.trim().toLowerCase() === activeLead.name.trim().toLowerCase(),
    );
  }, [activeLead, invoices]);

  const activeUrgentPix = useMemo(() => {
    if (!activeLead) return null;
    return pickMostUrgentUnpaidInvoice(activeLeadInvoices, autoResumeTick);
  }, [activeLead, activeLeadInvoices, autoResumeTick]);
  const [sendingPixReminder, setSendingPixReminder] = useState(false);

  const topCatalogOffers = useMemo(
    () => catalogItems.filter((item) => item.isEligibleForSales),
    [catalogItems],
  );
  const showCatalogOption =
    isWhatsAppBusinessActive && catalogPrioritized && topCatalogOffers.length > 0;

  // Composer State
  const [threadSearchOpen, setThreadSearchOpen] = useState(false);
  const [threadSearch, setThreadSearch] = useState('');
  const [threadFilter, setThreadFilter] = useState<ThreadMessageFilter>('todas');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const [dropActive, setDropActive] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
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

  const visibleTeamMessages = useMemo(() => {
    if (!teamSnapshot || !activeTeamChannel) return [];
    return filterTeamChatMessages(teamSnapshot.messages, activeTeamChannel.id, threadSearch);
  }, [teamSnapshot, activeTeamChannel, threadSearch]);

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

  const currentInputValue = activeTarget.kind === 'team' ? teamDraft : draft;
  useEffect(() => {
    const el = composerTextareaRef.current;
    if (!el) return;
    if (!currentInputValue) {
      el.style.height = '24px';
      return;
    }
    el.style.height = '24px';
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 24), 120)}px`;
  }, [currentInputValue, activeTarget.kind, activeTarget.id, isCompactMobile]);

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
    if (nearBottom) setUnreadBelowCount(0);
  };

  const attachmentPreviewUrlRef = useRef<string | null>(null);
  attachmentPreviewUrlRef.current = attachment?.previewUrl ?? null;

  useEffect(() => {
    return () => {
      if (entranceCleanupTimerRef.current !== null) window.clearTimeout(entranceCleanupTimerRef.current);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
      if (nudgeTimerRef.current !== null) window.clearTimeout(nudgeTimerRef.current);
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
      setHeaderMenuOpen(false);
      setDraft(currentLeadId ? (draftsByLeadRef.current[currentLeadId] ?? '') : '');
      setQuotedReply(currentLeadId ? (quotesByLeadRef.current[currentLeadId] ?? null) : null);
      isNearBottomRef.current = true;
      forceScrollNextRef.current = false;
      requestAnimationFrame(() => scrollThreadToBottom(false));
      return;
    }

    if (!activeLead) return;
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
        for (const item of arrivals) next[item.messageId] = item;
        return next;
      });
      if (entranceCleanupTimerRef.current !== null) window.clearTimeout(entranceCleanupTimerRef.current);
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
    if (activeTarget.kind !== 'team') return;
    requestAnimationFrame(() => scrollThreadToBottom(false));
  }, [activeTarget.kind, activeTeamChannel?.id, visibleTeamMessages.length]);

  const showNotice = (text: string) => {
    setFeedbackNotice(text);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setFeedbackNotice(null), 2400);
  };

  const openRightTool = (tab: RightToolTab) => {
    if (isWide4Col) {
      if (rightSidebarOpen && rightToolTab === tab) {
        setRightSidebarOpen(false);
      } else {
        setRightToolTab(tab);
        setRightSidebarOpen(true);
      }
      return;
    }
    if (isMedium) {
      if (mediumDrawerOpen && rightToolTab === tab) {
        setMediumDrawerOpen(false);
      } else {
        setRightToolTab(tab);
        setMediumDrawerOpen(true);
      }
      return;
    }
    setRightToolTab(tab);
    setMobilePane('painel');
  };

  const openLeadThread = (leadId: string, openTool?: RightToolTab) => {
    onSelectLead(leadId);
    setActiveTarget({ kind: 'lead', id: leadId });
    setFeedbackError(null);
    setThreadSearch('');
    setThreadSearchOpen(false);
    setHeaderMenuOpen(false);
    setMobilePane('conversa');
    if (openTool) {
      setRightToolTab(openTool);
      if (isWide4Col) setRightSidebarOpen(true);
      else if (isMedium) setMediumDrawerOpen(true);
      else setMobilePane('painel');
    }
  };

  // Alt+↑ / Alt+↓ fast keyboard navigation through the active queue
  useEffect(() => {
    const onAltNav = (ev: globalThis.KeyboardEvent) => {
      if (!ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
      if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return;
      if (filteredLeads.length === 0) return;
      ev.preventDefault();
      const idx =
        activeTarget.kind === 'lead'
          ? filteredLeads.findIndex((l) => l.id === activeTarget.id)
          : -1;
      const delta = ev.key === 'ArrowDown' ? 1 : -1;
      const nextIdx =
        idx < 0
          ? 0
          : (idx + delta + filteredLeads.length) % filteredLeads.length;
      const nextLead = filteredLeads[nextIdx];
      if (nextLead) openLeadThread(nextLead.id);
    };
    window.addEventListener('keydown', onAltNav);
    return () => window.removeEventListener('keydown', onAltNav);
  }, [filteredLeads, activeTarget.kind, activeTarget.id]);

  const openTeamChannel = (channelId: string) => {
    setActiveTarget({ kind: 'team', id: channelId });
    setFeedbackError(null);
    setThreadSearch('');
    setThreadSearchOpen(false);
    setHeaderMenuOpen(false);
    setLeadLinkDrawerOpen(false);
    setMobilePane('conversa');
  };

  const handleDiscussLeadWithTeam = (lead: Lead) => {
    setTeamLinkedLeadId(lead.id);
    if (isWide4Col) {
      setRightToolTab('equipe');
      setRightSidebarOpen(true);
    } else if (isMedium) {
      setRightToolTab('equipe');
      setMediumDrawerOpen(true);
    } else if (geralChannel) {
      openTeamChannel(geralChannel.id);
    }
    showNotice(`Lead ${lead.name.split(' ')[0]} pronto para enviar à equipe.`);
  };

  const handleSaveMyStatus = async (status: TeamChatMemberStatus, statusText: string) => {
    if (!currentTeamMember) return;
    setSavingStatus(true);
    setFeedbackError(null);
    try {
      await updateTeamChatMemberStatusApi(currentTeamMember.id, {
        status,
        statusText: statusText.trim().slice(0, MAX_MEMBER_STATUS_TEXT_LEN),
      });
      setMyStatusDraft(status);
      setMyStatusTextDraft(statusText.trim().slice(0, MAX_MEMBER_STATUS_TEXT_LEN));
      setStatusPopoverOpen(false);
      showNotice(`Status atualizado para ${TEAM_MEMBER_STATUS_LABELS[status]}.`);
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Erro ao atualizar status.');
    } finally {
      setSavingStatus(false);
    }
  };

  const handleStartDm = async (member: TeamChatMember) => {
    if (!currentTeamMember || member.id === currentTeamMember.id) return;
    setFeedbackError(null);
    try {
      const res = await createOrGetTeamChatChannelApi({
        kind: 'dm',
        actorMemberId: currentTeamMember.id,
        targetMemberId: member.id,
      });
      openTeamChannel(res.channel.id);
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Erro ao abrir conversa direta.');
    }
  };

  const handleCreateChannel = async (e: FormEvent) => {
    e.preventDefault();
    if (!newChannelName.trim()) {
      setFeedbackError('Informe o nome do canal.');
      return;
    }
    setCreatingChannel(true);
    setFeedbackError(null);
    try {
      const res = await createOrGetTeamChatChannelApi({
        kind: 'canal',
        name: newChannelName.trim(),
        topic: newChannelTopic.trim(),
        actorMemberId: currentTeamMember?.id,
      });
      setNewChannelName('');
      setNewChannelTopic('');
      setInlineModal('none');
      openTeamChannel(res.channel.id);
      showNotice(`Canal #${res.channel.name} criado.`);
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Erro ao criar canal.');
    } finally {
      setCreatingChannel(false);
    }
  };

  const handleAddMember = async (payload: { name: string; role: string; email?: string }) => {
    await addTeamChatMemberApi(payload);
    showNotice(`Colaborador ${payload.name} adicionado.`);
  };

  const handleAddMemberForm = async (e: FormEvent) => {
    e.preventDefault();
    if (newMemberName.trim().length < 2) {
      setFeedbackError('Informe o nome do colaborador (mínimo 2 caracteres).');
      return;
    }
    setAddingMember(true);
    setFeedbackError(null);
    try {
      await handleAddMember({
        name: newMemberName.trim(),
        role: newMemberRole.trim() || 'Atendente',
        email: newMemberEmail.trim() || undefined,
      });
      setNewMemberName('');
      setNewMemberRole('Atendente');
      setNewMemberEmail('');
      setInlineModal('none');
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Erro ao adicionar colaborador.');
    } finally {
      setAddingMember(false);
    }
  };

  const handleNudgeChannel = async (channelId?: string) => {
    const targetId = channelId || activeTeamChannel?.id;
    if (!targetId) return;
    setFeedbackError(null);
    try {
      await sendTeamChatNudgeApi(targetId, {
        fromName: currentTeamMember?.name || operatorName,
      });
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Erro ao chamar atenção.');
    }
  };

  const handleSendTeamMessage = async (channelIdOverride?: string, textOverride?: string, linkedIdOverride?: string) => {
    const targetChannelId = channelIdOverride || activeTeamChannel?.id;
    if (!targetChannelId) return;
    const text = (textOverride ?? teamDraft).trim();
    if (!text) return;
    setTeamSending(true);
    setFeedbackError(null);
    try {
      await sendTeamChatMessageApi(targetChannelId, {
        text,
        authorId: currentTeamMember?.id,
        authorName: currentTeamMember?.name || operatorName,
        authorRole: currentTeamMember?.role || 'Atendente',
        linkedLeadId: linkedIdOverride ?? (teamLinkedLeadId || undefined),
        clientMessageId: `c-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      });
      if (!textOverride) {
        setTeamDraft('');
        setTeamLinkedLeadId('');
      }
      requestAnimationFrame(() => scrollThreadToBottom(true));
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Erro ao enviar mensagem para a equipe.');
    } finally {
      setTeamSending(false);
    }
  };

  // Batch actions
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

  const updateDraftForActiveLead = (nextDraft: string) => {
    setDraft(nextDraft);
    if (activeLead) draftsByLeadRef.current[activeLead.id] = nextDraft;
  };

  const updateQuoteForActiveLead = (nextQuote: QuotedReply | null) => {
    setQuotedReply(nextQuote);
    if (activeLead) quotesByLeadRef.current[activeLead.id] = nextQuote;
  };

  const clearAttachment = () => {
    if (attachment?.previewUrl.startsWith('blob:')) URL.revokeObjectURL(attachment.previewUrl);
    setAttachment(null);
  };

  const attachFile = (file: File, mediaType: 'image' | 'audio') => {
    if (file.size > MAX_MEDIA_BYTES) {
      setFeedbackError('Arquivo muito grande (limite máximo de 5 MB).');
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
      if (composerMode === 'nota_interna') setComposerMode('corretor');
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
    if (activeTarget.kind === 'team') return;
    const items = Array.from(e.clipboardData?.items ?? []);
    const imageItem = items.find((item) => item.type.startsWith('image/'));
    if (!imageItem) return;
    const file = imageItem.getAsFile();
    if (!file) return;
    e.preventDefault();
    attachFile(file, 'image');
  };

  const handleDragOver = (e: DragEvent<HTMLElement>) => {
    if (activeTarget.kind === 'team') return;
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
    if (activeTarget.kind === 'team') return;
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    if (file.type.startsWith('image/')) attachFile(file, 'image');
    else if (file.type.startsWith('audio/')) attachFile(file, 'audio');
    else setFeedbackError('Formato não suportado. Envie uma imagem ou áudio.');
  };

  const toggleRecording = async () => {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setFeedbackError('Gravação pelo microfone não suportada neste navegador.');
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
      setFeedbackError('Permissão de microfone negada. Use o botão Áudio para anexar arquivo.');
    }
  };

  const handleCopilotDraft = async (mode: 'suggest_reply' | 'improve_draft', contextDraft?: string) => {
    if (!activeLead) return;
    const candidateDraft = contextDraft ?? draft;
    if (mode === 'improve_draft' && !candidateDraft.trim()) {
      setFeedbackError('Escreva um rascunho primeiro para melhorar o texto com IA.');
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

  const handleSendQuickMacro = async (text: string) => {
    if (!activeLead) return;
    setSending(true);
    forceScrollNextRef.current = true;
    setFeedbackError(null);
    try {
      const aiErr = await onSendMessage(activeLead.id, {
        text,
        sender: 'corretor',
        triggerAi: false,
        mediaType: 'text',
        sendAsVoiceTts,
      });
      if (aiErr) setFeedbackError(aiErr);
      else showNotice('Resposta rápida enviada.');
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Erro ao enviar resposta rápida.');
    } finally {
      setSending(false);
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
    composerTextareaRef.current?.focus();
  };

  const handleComposerKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (activeTarget.kind === 'team') {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (!teamSending && teamDraft.trim()) void handleSendTeamMessage();
      }
      return;
    }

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
      if (!sending) void handleSubmit(e as unknown as FormEvent);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (activeTarget.kind === 'team') {
      await handleSendTeamMessage();
      return;
    }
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
          ? 'Digite uma nota interna antes de salvar.'
          : 'Digite uma mensagem ou anexe uma imagem/áudio.',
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
      if (aiErr) setFeedbackError(aiErr);
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Erro ao enviar mensagem.');
    } finally {
      setSending(false);
    }
  };

  const gridLayoutClass = isWide4Col
    ? rightSidebarOpen
      ? isExtraWide
        ? 'grid-cols-[54px_268px_minmax(0,1fr)_304px_46px]'
        : 'grid-cols-[48px_232px_minmax(0,1fr)_272px_42px]'
      : isExtraWide
        ? 'grid-cols-[54px_280px_minmax(0,1fr)_46px]'
        : 'grid-cols-[48px_248px_minmax(0,1fr)_42px]'
    : isMedium
      ? isTightTablet
        ? 'grid-cols-[44px_204px_minmax(0,1fr)_40px]'
        : 'grid-cols-[48px_228px_minmax(0,1fr)_42px]'
      : 'flex flex-col';

  const activeLeadLost = activeLead ? isLeadLost(activeLead) : false;
  const activeLeadSla = activeLead ? computeLeadSlaStatus(activeLead, effectiveSlaThresholds) : null;
  const threadFilterActive = threadSearch.trim().length > 0 || threadFilter !== 'todas';
  const activeAvatarTone = activeLead
    ? AVATAR_TONES[getLeadAvatarToneIndex(activeLead.id || activeLead.name)]
    : AVATAR_TONES[0];
  const activeWhatsAppUrl = activeLead ? buildWhatsAppWebUrl(activeLead.phone) : null;

  const resolvedCompanyName = companyName?.trim() || activeNiche.name;
  const myStatusColor = TEAM_MEMBER_STATUS_COLORS[currentTeamMember?.status ?? 'online'];
  const myStatusLabel = TEAM_MEMBER_STATUS_LABELS[currentTeamMember?.status ?? 'online'];
  const activeTeamDisplayName = activeTeamChannel
    ? resolveChannelDisplayName(
        activeTeamChannel,
        teamSnapshot?.members ?? [],
        currentTeamMember?.id,
      )
    : 'Equipe';
  const activeDmPartner =
    activeTeamChannel?.kind === 'dm'
      ? teamSnapshot?.members.find(
          (m) => activeTeamChannel.memberIds.includes(m.id) && m.id !== currentTeamMember?.id,
        )
      : undefined;
  const linkedLeadForTeam = teamLinkedLeadId
    ? leads.find((l) => l.id === teamLinkedLeadId) ?? null
    : null;

  const showTeamSection = railFolder === 'tudo' || railFolder === 'equipe';
  const showClientsSection = railFolder !== 'equipe';
  const showSendIcon =
    activeTarget.kind === 'team'
      ? teamDraft.trim().length > 0
      : draft.trim().length > 0 || Boolean(attachment) || composerMode !== 'corretor';

  const renderMessageTextWithMentions = (text: string) => {
    const parts = text.split(/(@[A-Za-zÀ-ÖØ-öø-ÿ0-9_-]+)/g);
    return parts.map((part, idx) =>
      part.startsWith('@') && part.length > 1 ? (
        <span
          key={idx}
          className="font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-500/15 px-1 rounded"
        >
          {part}
        </span>
      ) : (
        <span key={idx}>{part}</span>
      ),
    );
  };

  const renderRightSidebarContent = (onClosePanel: () => void) => {
    if (rightToolTab === 'respostas') {
      return (
        <ChatQuickMacrosSidebar
          lead={fallbackLeadForSidebar}
          activeNiche={activeNiche}
          categoryLabel={
            fallbackLeadForSidebar
              ? (categoryMap[fallbackLeadForSidebar.category] ?? fallbackLeadForSidebar.category)
              : ''
          }
          stageLabel={
            fallbackLeadForSidebar
              ? (activeNiche.stageLabels[fallbackLeadForSidebar.stage] ?? fallbackLeadForSidebar.stage)
              : ''
          }
          catalogItems={catalogItems}
          showCatalog={showCatalogOption}
          copilotBusy={copilotBusy}
          onInsertText={(text) => {
            if (activeTarget.kind === 'team' && fallbackLeadForSidebar) {
              openLeadThread(fallbackLeadForSidebar.id);
            }
            updateDraftForActiveLead(text);
            setComposerMode('corretor');
            composerTextareaRef.current?.focus();
          }}
          onSendQuickText={(text) => {
            if (activeTarget.kind === 'team' && fallbackLeadForSidebar) {
              openLeadThread(fallbackLeadForSidebar.id);
            }
            void handleSendQuickMacro(text);
          }}
          onRequestCopilotPreset={(mode, draftOverride) => {
            void handleCopilotDraft(mode, draftOverride);
          }}
          onRecordCatalogOffer={onRecordCatalogOffer}
          onClose={onClosePanel}
        />
      );
    }

    if (rightToolTab === 'equipe') {
      return (
        <ChatTeamQuickDrawer
          companyName={resolvedCompanyName}
          activeLead={fallbackLeadForSidebar}
          members={teamSnapshot?.members ?? []}
          currentMemberId={currentTeamMember?.id}
          geralChannel={geralChannel}
          geralMessages={geralMessages}
          onSendQuickTeamMessage={async (chId, text, linkedId) => {
            await handleSendTeamMessage(chId, text, linkedId);
          }}
          onStartDm={handleStartDm}
          onOpenChannelInMain={openTeamChannel}
          onNudgeChannel={handleNudgeChannel}
          onClose={onClosePanel}
        />
      );
    }

    if (rightToolTab === 'estoque' && onLookupExternalStock && onCreateBackorderRequest) {
      return (
        <ChatStockAutoQuotePanel
          lead={fallbackLeadForSidebar}
          companyName={resolvedCompanyName}
          catalogCount={catalogItems?.length ?? 0}
          externalStock={externalStock}
          extensionMode={extensionMode}
          whatsappContext={whatsappContext}
          onInsertText={(text) => {
            if (activeTarget.kind === 'team' && fallbackLeadForSidebar) {
              openLeadThread(fallbackLeadForSidebar.id);
            }
            updateDraftForActiveLead(text);
            setComposerMode('corretor');
            window.setTimeout(() => composerTextareaRef.current?.focus(), 60);
          }}
          onSendToWhatsAppWeb={onSendToWhatsAppWeb}
          onDraftAiReply={
            fallbackLeadForSidebar
              ? async () => {
                  const res = await onRequestCopilot(fallbackLeadForSidebar.id, {
                    mode: 'suggest_reply',
                  });
                  return res.text || null;
                }
              : undefined
          }
          onLookupStock={onLookupExternalStock}
          onCreateBackorder={onCreateBackorderRequest}
          onDecideBackorder={onDecideBackorderRequest}
          onOpenFullModal={() => setStockModalOpen(true)}
          onClose={onClosePanel}
        />
      );
    }

    // Detalhes or Perfil tab
    if (activeTarget.kind === 'team' && activeTeamChannel && rightToolTab === 'detalhes') {
      return (
        <TeamChatInfoDrawer
          companyName={resolvedCompanyName}
          channel={activeTeamChannel}
          members={teamSnapshot?.members ?? []}
          currentMemberId={currentTeamMember?.id}
          onClose={onClosePanel}
          onStartDm={handleStartDm}
          onAddMember={handleAddMember}
          onRemoveMember={async (memberId) => {
            await removeTeamChatMemberApi(memberId);
            showNotice('Colaborador removido.');
          }}
        />
      );
    }

    if (fallbackLeadForSidebar) {
      return (
        <CollaboratorSidePanel
          lead={fallbackLeadForSidebar}
          allLeads={leads}
          activeNiche={activeNiche}
          leadInvoices={
            activeLeadInvoices.length > 0
              ? activeLeadInvoices
              : invoices.filter((inv) => inv.leadId === fallbackLeadForSidebar.id)
          }
          operatorName={operatorName}
          customFields={customFields}
          agents={agents}
          activeTab={rightToolTab === 'perfil' ? 'perfil' : 'detalhes'}
          onTabChange={(next: SidePanelTab) => setRightToolTab(next)}
          onClose={onClosePanel}
          onDiscussWithTeam={handleDiscussLeadWithTeam}
          onCreateCustomField={onCreateCustomField}
          onUpdateCustomField={onUpdateCustomField}
          onUpdateLead={onUpdateLead}
          onRequestSummary={(leadId) => onRequestCopilot(leadId, { mode: 'summarize' })}
          onCreateAndSendPix={onCreateAndSendPix}
        />
      );
    }

    return (
      <div className="p-6 text-center text-xs text-slate-500 dark:text-[#8696A0]">
        Selecione uma conversa para visualizar detalhes, perfil e ações rápidas.
      </div>
    );
  };

  return (
    <div ref={workspaceRef} className="w-full flex flex-col gap-1.5 min-h-0">
      {/* Mobile Pane Switcher */}
      {isCompactMobile && (
        <div
          role="tablist"
          aria-label="Alternar tela do Chat"
          className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#202C33] border border-slate-200 dark:border-[#2A3942] shrink-0"
        >
          {(
            [
              { id: 'lista', label: `Fila (${leads.length + (teamSnapshot?.channels.length ?? 0)})` },
              { id: 'conversa', label: 'Conversa' },
              { id: 'painel', label: 'Ferramentas' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={mobilePane === t.id}
              onClick={() => setMobilePane(t.id)}
              className={`min-h-[40px] py-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                mobilePane === t.id
                  ? 'bg-white dark:bg-[#2A3942] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-[#8696A0]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {/* FULL-HEIGHT 4-COLUMN WORKSPACE (Rail + Queue + Active Thread + Right Productivity Sidebar & Dock) */}
      <div
        className={`relative bg-white dark:bg-[#111B21] border border-slate-200 dark:border-[#2A3942] rounded-xl overflow-hidden ${
          isCompactMobile
            ? extensionMode
              ? 'flex flex-col h-[calc(100dvh-194px-env(safe-area-inset-bottom,0px))] max-h-[calc(100dvh-194px-env(safe-area-inset-bottom,0px))] min-h-[340px]'
              : 'flex flex-col h-[calc(100dvh-100px-env(safe-area-inset-bottom,0px))] max-h-[calc(100dvh-100px-env(safe-area-inset-bottom,0px))] min-h-[460px]'
            : extensionMode
              ? `grid ${gridLayoutClass} h-[calc(100dvh-170px)] max-h-[calc(100dvh-170px)] min-h-[420px]`
              : `grid ${gridLayoutClass} h-[calc(100dvh-92px)] max-h-[calc(100dvh-92px)] min-h-[520px]`
        }`}
      >
        {/* ===== COL 1: SLIM LEFT FOLDER / FILTER RAIL (Telegram / Discord / Zendesk Style) ===== */}
        {!isCompactMobile && (
          <nav
            aria-label="Pastas rápidas do Chat"
            className="flex flex-col items-center justify-between py-2.5 px-1 bg-[#F0F2F5] dark:bg-[#182229] border-r border-slate-200 dark:border-[#2A3942] shrink-0"
          >
            <div className="flex flex-col items-center gap-1.5 w-full">
              {(
                [
                  { id: 'tudo', icon: Inbox, label: 'Todas', badge: 0, badgeTone: 'bg-[#00A884]' },
                  { id: 'clientes', icon: MessageCircle, label: 'Clientes', badge: leads.length, badgeTone: 'bg-slate-600 dark:bg-slate-500' },
                  {
                    id: 'aguardando',
                    icon: Clock,
                    label: 'Aguardando SLA',
                    badge: queueCounts.aguardando,
                    badgeTone: slaQueueSummary.criticalCount > 0 ? 'bg-rose-500' : 'bg-amber-500',
                  },
                  { id: 'ia', icon: Bot, label: 'IA ativa', badge: queueCounts.ia_ativa, badgeTone: 'bg-emerald-600' },
                  { id: 'humano', icon: UserCheck, label: 'Humano', badge: queueCounts.humano, badgeTone: 'bg-sky-600' },
                  { id: 'equipe', icon: Users, label: 'Equipe interna', badge: totalTeamUnread, badgeTone: 'bg-[#00A884]' },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = railFolder === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={item.label}
                    aria-label={item.label}
                    aria-pressed={active}
                    onClick={() => {
                      setRailFolder(item.id);
                      if (item.id === 'equipe' && geralChannel) openTeamChannel(geralChannel.id);
                    }}
                    className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#D9FDD3] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884]'
                        : 'text-slate-500 dark:text-[#8696A0] hover:bg-slate-200/70 dark:hover:bg-[#202C33] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px]" />
                    {item.badge > 0 && (
                      <span
                        className={`absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full text-[9.5px] font-mono font-bold text-white flex items-center justify-center ${item.badgeTone}`}
                      >
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    )}
                  </button>
                );
              })}

              <div className="w-6 h-px bg-slate-300 dark:bg-[#2A3942] my-1" />

              <button
                type="button"
                title="Novo canal interno"
                aria-label="Novo canal interno"
                onClick={() => setInlineModal((m) => (m === 'channel' ? 'none' : 'channel'))}
                className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 dark:text-[#8696A0] hover:bg-slate-200/70 dark:hover:bg-[#202C33] hover:text-[#008069] dark:hover:text-[#00A884] cursor-pointer"
              >
                <Hash className="w-[18px] h-[18px]" />
              </button>
              <button
                type="button"
                title="Adicionar colaborador"
                aria-label="Adicionar colaborador"
                onClick={() => setInlineModal((m) => (m === 'member' ? 'none' : 'member'))}
                className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 dark:text-[#8696A0] hover:bg-slate-200/70 dark:hover:bg-[#202C33] hover:text-[#008069] dark:hover:text-[#00A884] cursor-pointer"
              >
                <UserPlus className="w-[18px] h-[18px]" />
              </button>
            </div>

            {/* Bottom MSN Presence Avatar */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setStatusPopoverOpen((prev) => !prev)}
                title={`Status: ${myStatusLabel}${currentTeamMember?.statusText ? ` · "${currentTeamMember.statusText}"` : ''}`}
                aria-label="Alterar status de presença"
                className="relative w-9 h-9 rounded-full bg-emerald-700 text-white text-[11px] font-semibold flex items-center justify-center cursor-pointer hover:opacity-90"
              >
                {getLeadInitials(currentTeamMember?.name || operatorName)}
                <span
                  className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#F0F2F5] dark:border-[#182229] ${myStatusColor}`}
                />
              </button>

              {statusPopoverOpen && (
                <div className="fixed sm:absolute left-14 bottom-2 z-50 w-64 bg-white dark:bg-[#233138] border border-slate-200 dark:border-[#374248] rounded-xl shadow-2xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800 dark:text-[#E9EDEF]">
                      Status da equipe (MSN)
                    </span>
                    <button
                      type="button"
                      onClick={() => setStatusPopoverOpen(false)}
                      aria-label="Fechar status"
                      className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['online', 'ausente', 'ocupado', 'offline'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setMyStatusDraft(st)}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs border cursor-pointer ${
                          myStatusDraft === st
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-800 dark:text-emerald-200 font-medium'
                            : 'bg-slate-50 dark:bg-[#111B21] border-slate-200 dark:border-[#374248] text-slate-700 dark:text-[#E9EDEF]'
                        }`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${TEAM_MEMBER_STATUS_COLORS[st]}`} />
                        <span className="truncate">{TEAM_MEMBER_STATUS_LABELS[st]}</span>
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    maxLength={MAX_MEMBER_STATUS_TEXT_LEN}
                    value={myStatusTextDraft}
                    onChange={(e) => setMyStatusTextDraft(e.target.value)}
                    placeholder="Recado pessoal (ex.: Em reunião)"
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-[#111B21] border border-slate-200 dark:border-[#374248] text-slate-900 dark:text-[#E9EDEF]"
                  />
                  <button
                    type="button"
                    disabled={savingStatus || !currentTeamMember}
                    onClick={() => void handleSaveMyStatus(myStatusDraft, myStatusTextDraft)}
                    className="w-full py-1.5 text-xs font-semibold rounded-lg bg-[#00A884] hover:bg-[#008F72] text-white cursor-pointer disabled:opacity-60"
                  >
                    {savingStatus ? 'Salvando...' : 'Atualizar status'}
                  </button>
                </div>
              )}
            </div>
          </nav>
        )}

        {/* ===== COL 2: UNIFIED QUEUE & CONTACTS SIDEBAR ===== */}
        <aside
          aria-label="Lista de conversas e canais"
          className={`${
            !isCompactMobile || mobilePane === 'lista' ? 'flex' : 'hidden'
          } flex-col min-w-0 min-h-0 overflow-hidden bg-white dark:bg-[#111B21] ${
            isCompactMobile ? 'flex-1' : 'border-r border-slate-200 dark:border-[#2A3942]'
          }`}
        >
          {/* Queue Header + Compact Metrics */}
          <div className="px-3 pt-2.5 pb-2 border-b border-slate-100 dark:border-[#222E35] space-y-2 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-[13.5px] font-semibold text-slate-900 dark:text-[#E9EDEF] truncate">
                  {RAIL_LABELS[railFolder]}
                </h2>
                <p
                  title={`${inboxSummary.waiting} aguardando · ${inboxSummary.unassigned} sem responsável · ${formatBRL(inboxSummary.pipelineBRL)}`}
                  className="text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-[#8696A0] truncate"
                >
                  <span className={inboxSummary.waiting > 0 ? 'text-amber-600 dark:text-amber-400 font-semibold' : ''}>
                    {inboxSummary.waiting} aguard.
                  </span>
                  {' · '}
                  <span className="text-[#008069] dark:text-[#00A884] font-semibold">
                    {formatCompactBRL(inboxSummary.pipelineBRL)}
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  aria-pressed={sortByUrgency}
                  title="Ordenar por urgência SLA"
                  onClick={() => setSortByUrgency((prev) => !prev)}
                  className={`p-1.5 rounded-md cursor-pointer ${
                    sortByUrgency
                      ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300'
                      : 'text-slate-500 dark:text-[#8696A0] hover:bg-slate-100 dark:hover:bg-[#202C33]'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                </button>
                {onBulkAction && (
                  <button
                    type="button"
                    aria-pressed={batchMode}
                    title="Seleção em lote"
                    onClick={() => {
                      setBatchMode((prev) => !prev);
                      setBatchSelectedIds([]);
                      setPendingBatchConfirm(null);
                      setBatchNotice(null);
                    }}
                    className={`p-1.5 rounded-md cursor-pointer ${
                      batchMode
                        ? 'bg-emerald-100 dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884]'
                        : 'text-slate-500 dark:text-[#8696A0] hover:bg-slate-100 dark:hover:bg-[#202C33]'
                    }`}
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Inline Mobile Folder Filter Chips */}
            {isCompactMobile && (
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {(['tudo', 'clientes', 'aguardando', 'ia', 'humano', 'equipe'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setRailFolder(f)}
                    className={`px-2 py-1 text-[11px] rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                      railFolder === f
                        ? 'bg-[#D9FDD3] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884] font-semibold'
                        : 'bg-[#F0F2F5] dark:bg-[#202C33] text-slate-600 dark:text-[#8696A0]'
                    }`}
                  >
                    {f === 'tudo' ? 'Tudo' : f === 'clientes' ? 'Clientes' : f === 'aguardando' ? 'SLA' : f === 'ia' ? 'IA' : f === 'humano' ? 'Humano' : 'Equipe'}
                  </button>
                ))}
              </div>
            )}

            {/* Inline creation modal for Channel / Member */}
            {inlineModal !== 'none' && (
              <form
                onSubmit={(e) =>
                  void (inlineModal === 'channel' ? handleCreateChannel(e) : handleAddMemberForm(e))
                }
                className="p-2.5 rounded-lg bg-emerald-50/70 dark:bg-[#182229] border border-emerald-200 dark:border-[#2A3942] space-y-1.5"
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-900 dark:text-[#E9EDEF]">
                  <span>{inlineModal === 'channel' ? 'Novo canal interno' : 'Novo colaborador'}</span>
                  <button
                    type="button"
                    onClick={() => setInlineModal('none')}
                    className="text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                {inlineModal === 'channel' ? (
                  <>
                    <input
                      type="text"
                      value={newChannelName}
                      onChange={(e) => setNewChannelName(e.target.value)}
                      placeholder="Nome (ex.: pos-venda)"
                      className="w-full px-2 py-1 text-xs rounded bg-white dark:bg-[#111B21] border border-slate-300 dark:border-[#374248] text-slate-900 dark:text-[#E9EDEF]"
                    />
                    <input
                      type="text"
                      value={newChannelTopic}
                      onChange={(e) => setNewChannelTopic(e.target.value)}
                      placeholder="Assunto (opcional)"
                      className="w-full px-2 py-1 text-xs rounded bg-white dark:bg-[#111B21] border border-slate-300 dark:border-[#374248] text-slate-900 dark:text-[#E9EDEF]"
                    />
                    <button
                      type="submit"
                      disabled={creatingChannel}
                      className="w-full py-1 text-xs font-semibold rounded bg-[#00A884] text-white cursor-pointer"
                    >
                      {creatingChannel ? 'Criando...' : 'Criar canal'}
                    </button>
                  </>
                ) : (
                  <>
                    <input
                      type="text"
                      value={newMemberName}
                      onChange={(e) => setNewMemberName(e.target.value)}
                      placeholder="Nome completo"
                      className="w-full px-2 py-1 text-xs rounded bg-white dark:bg-[#111B21] border border-slate-300 dark:border-[#374248] text-slate-900 dark:text-[#E9EDEF]"
                    />
                    <div className="grid grid-cols-2 gap-1">
                      <input
                        type="text"
                        value={newMemberRole}
                        onChange={(e) => setNewMemberRole(e.target.value)}
                        placeholder="Cargo"
                        className="w-full px-2 py-1 text-xs rounded bg-white dark:bg-[#111B21] border border-slate-300 dark:border-[#374248] text-slate-900 dark:text-[#E9EDEF]"
                      />
                      <input
                        type="email"
                        value={newMemberEmail}
                        onChange={(e) => setNewMemberEmail(e.target.value)}
                        placeholder="E-mail (opc.)"
                        className="w-full px-2 py-1 text-xs rounded bg-white dark:bg-[#111B21] border border-slate-300 dark:border-[#374248] text-slate-900 dark:text-[#E9EDEF]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={addingMember}
                      className="w-full py-1 text-xs font-semibold rounded bg-[#00A884] text-white cursor-pointer"
                    >
                      {addingMember ? 'Salvando...' : 'Adicionar'}
                    </button>
                  </>
                )}
              </form>
            )}

            {/* Search bar */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-[#8696A0] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="inbox-search"
                type="search"
                value={inboxSearch}
                onChange={(e) => setInboxSearch(e.target.value)}
                placeholder="Buscar cliente, telefone ou equipe..."
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-[#F0F2F5] dark:bg-[#202C33] rounded-lg text-slate-900 dark:text-[#E9EDEF] placeholder:text-slate-500 dark:placeholder:text-[#8696A0] focus:outline-none focus:ring-2 focus:ring-[#00A884]/40"
              />
              {inboxSearch && (
                <button
                  type="button"
                  onClick={() => setInboxSearch('')}
                  aria-label="Limpar busca"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {(slaQueueSummary.criticalCount > 0 || slaQueueSummary.warningCount > 0) && (
              <div
                data-testid="chat-sla-alert-strip"
                className={`px-2 py-1 rounded-md text-[11px] flex items-center justify-between gap-2 ${
                  slaQueueSummary.criticalCount > 0
                    ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-900'
                    : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-900'
                }`}
              >
                <span className="inline-flex items-center gap-1 font-medium truncate">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  {slaQueueSummary.criticalCount > 0
                    ? `${slaQueueSummary.criticalCount} crítico · ${slaQueueSummary.warningCount} atenção`
                    : `${slaQueueSummary.warningCount} atenção SLA`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setRailFolder('aguardando');
                    setSortByUrgency(true);
                  }}
                  className="font-semibold underline cursor-pointer shrink-0"
                >
                  Ver
                </button>
              </div>
            )}

            {handoffSummary.total > 0 && (
              <div
                data-testid="chat-handoff-alert-panel"
                className="rounded-lg border border-amber-200/90 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/35 p-2 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-1 min-w-0">
                  <span className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-amber-900 dark:text-amber-200">
                    <BellRing className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                    Transbordo ({handoffSummary.total})
                  </span>
                  <span className="truncate whitespace-nowrap font-mono text-[9px] text-amber-800/90 dark:text-amber-300/90">
                    {handoffSummary.aiPausedCount}p · {handoffSummary.unansweredCount}s/r
                  </span>
                </div>
                <div className="space-y-1">
                  {handoffSummary.items.slice(0, 2).map((alert) => {
                    const alertLead = leadsById.get(alert.leadId);
                    const resumeDecision =
                      alert.aiPaused && alertLead && autoResumeMinutes > 0
                        ? computeAutoResumeAiDecision(
                            alertLead,
                            autoResumeMinutes,
                            autoResumeTick,
                          )
                        : null;
                    return (
                      <div
                        key={alert.leadId}
                        data-testid="chat-handoff-alert-item"
                        className="flex items-center justify-between gap-1.5 rounded-md bg-white/90 dark:bg-slate-900/90 border border-amber-200/70 dark:border-amber-900/60 px-2 py-1"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                            {alert.leadName}
                          </p>
                          <p className="truncate text-[9.5px] text-amber-800 dark:text-amber-300">
                            {resumeDecision
                              ? resumeDecision.shouldResume
                                ? 'Retomando IA...'
                                : `Pausada · retoma ${resumeDecision.remainingMinutes}m`
                              : alert.reasonLabel}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            data-testid="chat-handoff-attend-btn"
                            onClick={() => {
                              onSelectLead(alert.leadId);
                              setRailFolder('humano');
                            }}
                            className="px-1.5 py-0.5 rounded bg-emerald-700 text-white text-[9.5px] font-semibold hover:bg-emerald-800 cursor-pointer"
                          >
                            Atender
                          </button>
                          {alert.aiPaused && (
                            <button
                              type="button"
                              data-testid="chat-handoff-resume-btn"
                              title="Retomar IA para este lead"
                              onClick={() => void onToggleAi(alert.leadId, false)}
                              className="px-1.5 py-0.5 rounded border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 text-[9.5px] font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/60 cursor-pointer"
                            >
                              IA
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="pt-1 border-t border-amber-200/70 dark:border-amber-800/60 flex flex-col gap-1">
                  <span className="inline-flex items-center gap-1 text-[9.5px] font-medium text-amber-900/90 dark:text-amber-200/90 whitespace-nowrap">
                    <Clock className="w-2.5 h-2.5 shrink-0" />
                    Auto-retomar IA sem humano:
                  </span>
                  <div
                    role="group"
                    aria-label="Tempo para retomar IA automaticamente"
                    data-testid="chat-auto-resume-selector"
                    className="grid grid-cols-4 gap-0.5 rounded bg-white/85 dark:bg-slate-900/85 p-0.5 border border-amber-200/80 dark:border-amber-900/60 w-full"
                  >
                    {AUTO_RESUME_OPTIONS.map((opt) => {
                      const active = autoResumeMinutes === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          data-testid={`chat-auto-resume-${opt.value}`}
                          aria-pressed={active}
                          onClick={() => handleChangeAutoResume(opt.value)}
                          className={`w-full py-1 rounded text-[9.5px] font-semibold leading-none whitespace-nowrap cursor-pointer transition-colors text-center ${
                            active
                              ? 'bg-amber-600 text-white shadow-xs'
                              : 'text-amber-900/80 dark:text-amber-300 hover:bg-amber-100/80 dark:hover:bg-amber-900/40'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {batchMode && batchSelectedIds.length > 0 && onBulkAction && (
              <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 space-y-1.5 text-[11px]">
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
                    className="cursor-pointer"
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
                        label: `assumir ${batchSelectedIds.length}`,
                        assignee: operatorName,
                      })
                    }
                    className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-medium cursor-pointer"
                  >
                    Assumir
                  </button>
                  <button
                    type="button"
                    disabled={batchBusy}
                    onClick={() =>
                      setPendingBatchConfirm({
                        action: 'pause_ai',
                        label: `pausar IA (${batchSelectedIds.length})`,
                      })
                    }
                    className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-medium cursor-pointer"
                  >
                    Pausar IA
                  </button>
                  <button
                    type="button"
                    disabled={batchBusy}
                    onClick={() =>
                      setPendingBatchConfirm({
                        action: 'resume_ai',
                        label: `ativar IA (${batchSelectedIds.length})`,
                      })
                    }
                    className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-medium cursor-pointer"
                  >
                    Ativar IA
                  </button>
                </div>
                {pendingBatchConfirm && (
                  <div className="pt-1 border-t border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-2">
                    <span className="truncate">Confirmar {pendingBatchConfirm.label}?</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPendingBatchConfirm(null)}
                        className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                      >
                        Não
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
                        className="px-2 py-0.5 rounded bg-[#00A884] text-white font-semibold cursor-pointer"
                      >
                        Sim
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
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {batchNotice.text}
              </p>
            )}
          </div>

          {/* Scrollable Unified Queue */}
          <div className="flex-1 min-h-0 overflow-y-auto">
            {showTeamSection && (filteredTeamChannels.length > 0 || quickTeamMembers.length > 0 || teamLoading) && (
              <div>
                <div className="px-3 pt-2 pb-1 flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold text-slate-400 dark:text-[#8696A0]">
                    Equipe · {resolvedCompanyName}
                  </span>
                  {totalTeamUnread > 0 && (
                    <span className="px-1.5 rounded-full bg-[#00A884] text-white text-[10px] font-mono font-bold">
                      {totalTeamUnread}
                    </span>
                  )}
                </div>
                <ul className="divide-y divide-slate-100/80 dark:divide-[#222E35]">
                  {filteredTeamChannels.map((ch) => {
                    const isSelected = activeTarget.kind === 'team' && activeTeamChannel?.id === ch.id;
                    const displayName = resolveChannelDisplayName(
                      ch,
                      teamSnapshot?.members ?? [],
                      currentTeamMember?.id,
                    );
                    const dmPartner =
                      ch.kind === 'dm'
                        ? teamSnapshot?.members.find(
                            (m) => ch.memberIds.includes(m.id) && m.id !== currentTeamMember?.id,
                          )
                        : undefined;
                    const unread = teamUnreadByChannel[ch.id] ?? 0;
                    return (
                      <li key={ch.id}>
                        <button
                          type="button"
                          onClick={() => openTeamChannel(ch.id)}
                          className={`w-full px-3 py-2 flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#F0F2F5] dark:bg-[#2A3942]'
                              : 'hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]'
                          }`}
                        >
                          <div className="relative shrink-0">
                            {ch.kind === 'dm' ? (
                              <div
                                className={`w-9 h-9 rounded-full flex items-center justify-center text-[11px] font-semibold ${
                                  AVATAR_TONES[getLeadAvatarToneIndex(dmPartner?.id || displayName)]
                                }`}
                              >
                                {getLeadInitials(displayName)}
                              </div>
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-emerald-100 dark:bg-[#0A332C] text-emerald-800 dark:text-[#00A884] flex items-center justify-center">
                                <Hash className="w-4 h-4" />
                              </div>
                            )}
                            {ch.kind === 'dm' && dmPartner && (
                              <span
                                className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-[#111B21] ${
                                  TEAM_MEMBER_STATUS_COLORS[dmPartner.status] ?? 'bg-emerald-500'
                                }`}
                              />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-1.5">
                              <span className="text-[13px] font-medium text-slate-900 dark:text-[#E9EDEF] truncate">
                                {ch.kind === 'dm' ? displayName : `#${displayName}`}
                              </span>
                              {ch.lastMessageAt && (
                                <span className="text-[10px] font-mono tabular-nums text-slate-400 dark:text-[#8696A0] shrink-0">
                                  {formatTeamChatClock(ch.lastMessageAt)}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center justify-between gap-1.5">
                              <p className="text-[11.5px] text-slate-500 dark:text-[#8696A0] truncate">
                                {ch.lastMessagePreview ||
                                  (dmPartner?.statusText ? `“${dmPartner.statusText}”` : ch.topic || 'Canal da equipe')}
                              </p>
                              {unread > 0 && (
                                <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-[#00A884] text-white text-[9.5px] font-bold flex items-center justify-center shrink-0">
                                  {unread}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                  {quickTeamMembers.map((m) => (
                    <li key={`qm-${m.id}`}>
                      <button
                        type="button"
                        onClick={() => void handleStartDm(m)}
                        className="w-full px-3 py-1.5 flex items-center gap-2.5 text-left hover:bg-[#F5F6F6] dark:hover:bg-[#202C33] cursor-pointer"
                      >
                        <div className="relative shrink-0">
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center text-[10.5px] font-semibold ${
                              AVATAR_TONES[getLeadAvatarToneIndex(m.id || m.name)]
                            }`}
                          >
                            {getLeadInitials(m.name)}
                          </div>
                          <span
                            className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-[#111B21] ${
                              TEAM_MEMBER_STATUS_COLORS[m.status] ?? 'bg-emerald-500'
                            }`}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[12.5px] font-medium text-slate-900 dark:text-[#E9EDEF] truncate">
                            {m.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-[#8696A0] truncate">
                            {m.statusText ? `“${m.statusText}”` : `${m.role} · ${TEAM_MEMBER_STATUS_LABELS[m.status]}`}
                          </p>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {showClientsSection && (
              <div>
                <div className="px-3 pt-2.5 pb-1 flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold text-slate-400 dark:text-[#8696A0]">
                    Clientes WhatsApp ({filteredLeads.length})
                  </span>
                </div>
                {filteredLeads.length === 0 ? (
                  <div className="px-4 py-6 text-center space-y-1.5">
                    <p className="text-xs text-slate-500 dark:text-[#8696A0]">
                      Nenhuma conversa encontrada neste filtro.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setInboxSearch('');
                        setRailFolder('tudo');
                      }}
                      className="text-xs font-medium text-[#00A884] hover:underline cursor-pointer"
                    >
                      Limpar filtros
                    </button>
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100/80 dark:divide-[#222E35]">
                    {filteredLeads.map((lead) => {
                      const isSelected = activeTarget.kind === 'lead' && activeLead?.id === lead.id;
                      const waiting = isLeadWaitingReply(lead);
                      const lost = isLeadLost(lead);
                      const customerFacingMsgs = lead.messages.filter((m) => !m.isInternalNote);
                      const lastMsg =
                        customerFacingMsgs[customerFacingMsgs.length - 1] ??
                        lead.messages[lead.messages.length - 1];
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
                                className="w-3.5 h-3.5 rounded text-[#00A884]"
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
                              openLeadThread(lead.id);
                            }}
                            className={`w-full min-w-0 px-3 py-2.5 flex items-start gap-2.5 text-left transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[#F0F2F5] dark:bg-[#2A3942]'
                                : 'hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]'
                            }`}
                          >
                            <div
                              className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-[11px] font-semibold ${
                                AVATAR_TONES[getLeadAvatarToneIndex(lead.id || lead.name)]
                              }`}
                            >
                              {getLeadInitials(lead.name)}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline justify-between gap-1.5">
                                <span className="text-[13px] font-semibold text-slate-900 dark:text-[#E9EDEF] truncate">
                                  {lead.name}
                                </span>
                                <span
                                  className={`text-[10px] font-mono tabular-nums shrink-0 ${
                                    waiting && !lost
                                      ? 'text-[#00A884] font-semibold'
                                      : 'text-slate-400 dark:text-[#8696A0]'
                                  }`}
                                >
                                  {lead.lastInteraction.replace(/^Hoje,\s*/i, '')}
                                </span>
                              </div>
                              <p className="text-[11.5px] text-slate-500 dark:text-[#8696A0] truncate flex items-center gap-1 mt-0.5">
                                {lastMsg && lastMsg.sender !== 'cliente' && (
                                  <CheckCheck
                                    className={`w-3 h-3 shrink-0 ${
                                      lastMsg.whatsappDelivered ? 'text-[#53BDEB]' : 'text-slate-400'
                                    }`}
                                  />
                                )}
                                <span className="truncate">
                                  {lastMsg
                                    ? lastMsg.mediaType === 'audio'
                                      ? `Áudio · ${lastMsg.text || 'Voz'}`
                                      : lastMsg.mediaType === 'image'
                                        ? `Imagem · ${lastMsg.text || 'Foto'}`
                                        : lastMsg.text
                                    : 'Sem mensagens'}
                                </span>
                              </p>
                              <div className="mt-0.5 flex items-center justify-between gap-1.5 text-[10.5px]">
                                <span className="text-slate-500 dark:text-[#8696A0] truncate">
                                  <span
                                    className={
                                      lost
                                        ? 'text-rose-500 font-medium'
                                        : lead.aiPaused
                                          ? 'text-amber-600 dark:text-amber-400 font-medium'
                                          : 'text-[#008069] dark:text-[#00A884] font-medium'
                                    }
                                  >
                                    {lost ? 'Perdido' : lead.aiPaused ? 'Humano' : 'IA'}
                                  </span>
                                  {' · '}
                                  <span className="font-mono tabular-nums">
                                    {formatCompactBRL(lead.creditAmount)}
                                  </span>
                                </span>
                                {waiting && !lost && (
                                  <span
                                    className={`px-1.5 rounded-full text-[9.5px] font-bold text-white shrink-0 ${
                                      itemSla.level === 'critical'
                                        ? 'bg-rose-500'
                                        : itemSla.level === 'warning'
                                          ? 'bg-amber-500'
                                          : 'bg-[#00A884]'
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
              </div>
            )}
          </div>
        </aside>

        {/* ===== COL 3: SPACIOUS ACTIVE THREAD & PRODUCTIVITY COMPOSER ===== */}
        <section
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`${
            !isCompactMobile || mobilePane === 'conversa' ? 'flex' : 'hidden'
          } ${isCompactMobile ? 'flex-1' : ''} ${nudgingShake ? 'msn-nudge-shake' : ''} relative flex-col min-w-0 min-h-0 overflow-hidden bg-[#EFEAE2] dark:bg-[#0B141A] ${
            dropActive ? 'ring-2 ring-inset ring-[#00A884]' : ''
          }`}
        >
          {activeTarget.kind === 'lead' && !activeLead ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
              <MessageSquareText className="w-10 h-10 text-slate-400 dark:text-[#8696A0]" />
              <p className="text-sm font-medium text-slate-700 dark:text-[#E9EDEF]">
                Selecione uma conversa ou canal da equipe
              </p>
            </div>
          ) : (
            <>
              {/* Clean Two-Tier CRM Header (Full Contact Name Never Truncates) */}
              <header className="bg-[#F0F2F5] dark:bg-[#202C33] border-b border-slate-200/80 dark:border-[#2A3942] shrink-0 relative z-20">
                <div className="h-[52px] px-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {isCompactMobile && (
                      <button
                        type="button"
                        onClick={() => setMobilePane('lista')}
                        aria-label="Voltar para a fila"
                        className="w-10 h-10 -ml-2 inline-flex items-center justify-center rounded-full text-slate-600 dark:text-[#AEBAC1] hover:bg-slate-200/70 dark:hover:bg-[#2A3942] cursor-pointer shrink-0"
                      >
                        <ArrowLeft className="w-5 h-5" />
                      </button>
                    )}

                    {activeTarget.kind === 'lead' && activeLead ? (
                      <button
                        type="button"
                        onClick={() => openRightTool('perfil')}
                        title="Abrir perfil do contato"
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
                      >
                        <div
                          className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-xs font-semibold ${activeAvatarTone}`}
                        >
                          {getLeadInitials(activeLead.name)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[14px] font-semibold text-slate-900 dark:text-[#E9EDEF] truncate leading-tight group-hover:text-[#008069] dark:group-hover:text-[#00A884]">
                            {activeLead.name}
                            {activeLeadLost && (
                              <span className="ml-1.5 text-[11px] font-medium text-rose-500">· Perdido</span>
                            )}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-[#8696A0] truncate leading-tight">
                            {activeLead.phone}
                            <span className="font-sans">
                              {' · '}{activeLead.assignee || 'Sem responsável'}
                            </span>
                          </p>
                        </div>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openRightTool('detalhes')}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="relative shrink-0">
                          {activeTeamChannel?.kind === 'dm' && activeDmPartner ? (
                            <div
                              className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold ${
                                AVATAR_TONES[getLeadAvatarToneIndex(activeDmPartner.id || activeDmPartner.name)]
                              }`}
                            >
                              {getLeadInitials(activeTeamDisplayName)}
                            </div>
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-emerald-100 dark:bg-[#0A332C] text-emerald-800 dark:text-[#00A884] flex items-center justify-center">
                              <Hash className="w-4 h-4" />
                            </div>
                          )}
                          {activeDmPartner && (
                            <span
                              className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-[#F0F2F5] dark:border-[#202C33] ${
                                TEAM_MEMBER_STATUS_COLORS[activeDmPartner.status] ?? 'bg-emerald-500'
                              }`}
                            />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[14px] font-semibold text-slate-900 dark:text-[#E9EDEF] truncate leading-tight">
                            {activeTeamChannel?.kind === 'dm'
                              ? activeTeamDisplayName
                              : `#${activeTeamDisplayName}`}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-[#8696A0] truncate leading-tight">
                            {activeDmPartner
                              ? `${TEAM_MEMBER_STATUS_LABELS[activeDmPartner.status]}${
                                  activeDmPartner.statusText ? ` · “${activeDmPartner.statusText}”` : ''
                                }`
                              : activeTeamChannel?.topic || `${teamSnapshot?.members.length ?? 0} colaboradores`}
                          </p>
                        </div>
                      </button>
                    )}
                  </div>

                  {/* Compact Utility Icons */}
                  <div className="flex items-center gap-0.5 shrink-0 relative">
                    {activeTarget.kind === 'team' && activeTeamChannel && (
                      <button
                        type="button"
                        onClick={() => void handleNudgeChannel()}
                        title="Chamar atenção (MSN)"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-amber-700 dark:text-amber-300 hover:bg-amber-100/80 dark:hover:bg-amber-950/60 text-[11.5px] font-medium cursor-pointer whitespace-nowrap"
                      >
                        <BellRing className="w-4 h-4" />
                        <span className="hidden sm:inline">Chamar atenção</span>
                      </button>
                    )}

                    <button
                      type="button"
                      aria-pressed={threadSearchOpen}
                      onClick={() => setThreadSearchOpen((p) => !p)}
                      title="Buscar na conversa"
                      aria-label="Buscar na conversa"
                      className={`w-10 h-10 sm:w-auto sm:h-auto sm:p-1.5 inline-flex items-center justify-center rounded-lg cursor-pointer ${
                        threadSearchOpen || threadFilterActive
                          ? 'bg-[#D9FDD3] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884]'
                          : 'text-slate-600 dark:text-[#AEBAC1] hover:bg-slate-200/70 dark:hover:bg-[#2A3942]'
                      }`}
                    >
                      <Search className="w-4 h-4" />
                    </button>

                    {activeTarget.kind === 'lead' && activeLead && (
                      <>
                        <button
                          type="button"
                          onClick={handleExportTranscript}
                          title="Exportar TXT"
                          aria-label="Exportar conversa em TXT"
                          className="hidden sm:inline-flex p-1.5 rounded-md text-slate-600 dark:text-[#AEBAC1] hover:bg-slate-200/70 dark:hover:bg-[#2A3942] cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setHeaderMenuOpen((p) => !p)}
                          title="Mais ações"
                          aria-label="Mais ações"
                          className="p-1.5 rounded-md text-slate-600 dark:text-[#AEBAC1] hover:bg-slate-200/70 dark:hover:bg-[#2A3942] cursor-pointer"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                        {headerMenuOpen && (
                          <div className="absolute right-0 top-10 z-40 w-56 bg-white dark:bg-[#233138] border border-slate-200 dark:border-[#374248] rounded-xl shadow-xl py-1.5 text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                setHeaderMenuOpen(false);
                                void handleCopyText('lead-phone', activeLead.phone, 'Telefone copiado.');
                              }}
                              className="w-full px-3 py-2 flex items-center gap-2 text-slate-800 dark:text-[#E9EDEF] hover:bg-slate-100 dark:hover:bg-[#182229] cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5 text-slate-500" />
                              Copiar telefone
                            </button>
                            {activeWhatsAppUrl && (
                              <a
                                href={activeWhatsAppUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => setHeaderMenuOpen(false)}
                                className="w-full px-3 py-2 flex items-center gap-2 text-slate-800 dark:text-[#E9EDEF] hover:bg-slate-100 dark:hover:bg-[#182229]"
                              >
                                <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                                Abrir WhatsApp Web
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setHeaderMenuOpen(false);
                                handleDiscussLeadWithTeam(activeLead);
                              }}
                              className="w-full px-3 py-2 flex items-center gap-2 text-slate-800 dark:text-[#E9EDEF] hover:bg-slate-100 dark:hover:bg-[#182229] cursor-pointer"
                            >
                              <Users className="w-3.5 h-3.5 text-[#00A884]" />
                              Chamar equipe para este lead
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setHeaderMenuOpen(false);
                                handleExportTranscript();
                              }}
                              className="w-full px-3 py-2 flex items-center gap-2 text-slate-800 dark:text-[#E9EDEF] hover:bg-slate-100 dark:hover:bg-[#182229] cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5 text-slate-500" />
                              Exportar TXT
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setHeaderMenuOpen(false);
                                handleExportCsv();
                              }}
                              className="w-full px-3 py-2 flex items-center gap-2 text-slate-800 dark:text-[#E9EDEF] hover:bg-slate-100 dark:hover:bg-[#182229] cursor-pointer"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500" />
                              Exportar CSV
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Tier 2: Slim 1-Click CRM Operational Strip (Customer Threads Only) */}
                {activeTarget.kind === 'lead' && activeLead && (
                  <div className="px-3 py-1.5 border-t border-slate-200/70 dark:border-[#2A3942] bg-[#F7F8FA] dark:bg-[#182229] flex items-center justify-between gap-2 overflow-x-auto">
                    <div className="flex items-center gap-1.5 shrink-0">
                      <label htmlFor="chat-lead-stage" className="sr-only">Etapa do lead</label>
                      <select
                        id="chat-lead-stage"
                        aria-label="Etapa do lead"
                        value={activeLead.stage}
                        onChange={(e) => {
                          const nextStage = e.target.value as LeadStage;
                          void onUpdateLead(activeLead.id, { stage: nextStage }).catch((err) =>
                            setFeedbackError(err instanceof Error ? err.message : 'Erro ao mudar etapa.'),
                          );
                        }}
                        className="max-w-[146px] px-2 py-0.5 text-[11px] font-medium rounded-md bg-white dark:bg-[#111B21] border border-slate-200 dark:border-[#374248] text-slate-800 dark:text-[#E9EDEF] focus:outline-none focus:ring-2 focus:ring-[#00A884]/40 cursor-pointer"
                      >
                        {(Object.entries(activeNiche.stageLabels) as Array<[LeadStage, string]>).map(
                          ([key, label]) => (
                            <option key={key} value={key}>
                              {label}
                            </option>
                          ),
                        )}
                      </select>

                      {!activeLead.assignee && (
                        <button
                          type="button"
                          onClick={() => {
                            void onUpdateLead(activeLead.id, { assignee: operatorName, aiPaused: true })
                              .then(() => showNotice(`Atendimento assumido por ${operatorName}.`))
                              .catch((err) =>
                                setFeedbackError(err instanceof Error ? err.message : 'Erro ao assumir.'),
                              );
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-800 hover:bg-amber-200/70 cursor-pointer whitespace-nowrap"
                        >
                          <UserCheck className="w-3 h-3" />
                          Assumir
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          void onToggleAi(activeLead.id, !activeLead.aiPaused).catch((err) =>
                            setFeedbackError(err instanceof Error ? err.message : 'Erro ao alternar IA.'),
                          );
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                          activeLead.aiPaused
                            ? 'bg-[#00A884] border-[#00A884] text-white hover:bg-[#008F72]'
                            : 'bg-white dark:bg-[#111B21] border-slate-200 dark:border-[#374248] text-slate-700 dark:text-[#E9EDEF] hover:bg-slate-50 dark:hover:bg-[#2A3942]'
                        }`}
                      >
                        {activeLead.aiPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                        <span>{activeLead.aiPaused ? 'Retomar IA' : 'Pausar IA'}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {onLookupExternalStock && onCreateBackorderRequest && onSaveSuppliers && (
                        <button
                          type="button"
                          data-testid="chat-stock-assistant-btn"
                          onClick={() => openRightTool('estoque')}
                          title="Abrir painel de estoque em tempo real e cotação automática"
                          className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer whitespace-nowrap"
                        >
                          <PackageSearch className="w-3 h-3" />
                          <span>Estoque</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDiscussLeadWithTeam(activeLead)}
                        title="Discutir este lead com a equipe"
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md text-slate-600 dark:text-[#AEBAC1] hover:bg-slate-200/70 dark:hover:bg-[#202C33] cursor-pointer whitespace-nowrap"
                      >
                        <Users className="w-3 h-3 text-[#00A884]" />
                        <span className="hidden sm:inline">Equipe</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openRightTool('perfil')}
                        title="Abrir perfil completo do lead"
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md text-slate-600 dark:text-[#AEBAC1] hover:bg-slate-200/70 dark:hover:bg-[#202C33] cursor-pointer whitespace-nowrap"
                      >
                        <UserRound className="w-3 h-3" />
                        <span className="hidden sm:inline">Perfil</span>
                      </button>
                    </div>
                  </div>
                )}
              </header>

              {/* MSN Nudge Alert */}
              {nudgeBanner && (
                <div
                  role="alert"
                  className="px-3.5 py-1.5 bg-amber-100 dark:bg-amber-950/90 border-b border-amber-300 dark:border-amber-800 flex items-center justify-between gap-2 text-xs text-amber-950 dark:text-amber-100 shrink-0"
                >
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <BellRing className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    {nudgeBanner.fromName} acabou de chamar a atenção!
                  </span>
                  <button type="button" onClick={() => setNudgeBanner(null)} className="cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* In-Thread Search Bar */}
              {(threadSearchOpen || threadFilterActive) && (
                <div
                  data-testid="chat-thread-filter-bar"
                  className="px-3 py-1.5 bg-[#F0F2F5] dark:bg-[#182229] border-b border-slate-200 dark:border-[#2A3942] flex flex-wrap items-center gap-2 shrink-0"
                >
                  <div className="relative flex-1 min-w-[140px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="thread-search-input"
                      type="search"
                      value={threadSearch}
                      onChange={(e) => setThreadSearch(e.target.value)}
                      placeholder="Buscar nesta conversa..."
                      className="w-full pl-8 pr-2.5 py-1 text-xs bg-white dark:bg-[#202C33] border border-slate-200 dark:border-[#374248] rounded-md text-slate-900 dark:text-[#E9EDEF]"
                    />
                  </div>
                  {activeTarget.kind === 'lead' && (
                    <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-200/70 dark:bg-[#202C33] rounded-md">
                      {(['todas', 'cliente', 'midia', 'notas'] as const).map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setThreadFilter(tab)}
                          className={`px-2 py-0.5 text-[11px] rounded cursor-pointer ${
                            threadFilter === tab
                              ? 'bg-white dark:bg-[#2A3942] text-slate-900 dark:text-white font-medium'
                              : 'text-slate-600 dark:text-[#8696A0]'
                          }`}
                        >
                          {tab === 'todas' ? 'Todas' : tab === 'cliente' ? 'Cliente' : tab === 'midia' ? 'Mídia' : 'Notas'}
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setThreadSearch('');
                      setThreadFilter('todas');
                      setThreadSearchOpen(false);
                    }}
                    className="p-1 text-slate-500 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Message Canvas */}
              <div className="relative flex-1 flex flex-col min-h-0">
                {dropActive && (
                  <div className="pointer-events-none absolute inset-3 z-20 rounded-xl border-2 border-dashed border-[#00A884] bg-emerald-50/90 dark:bg-emerald-950/90 flex items-center justify-center">
                    <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-100">
                      Solte a imagem ou áudio para anexar
                    </p>
                  </div>
                )}

                <div
                  ref={messagesContainerRef}
                  onScroll={handleThreadScroll}
                  role="log"
                  aria-live="polite"
                  className="flex-1 min-h-0 px-3 sm:px-5 py-3.5 overflow-y-auto scroll-smooth"
                >
                  {activeTarget.kind === 'lead' && activeLead ? (
                    <div key={activeLead.id} className="crm-thread-switch max-w-3xl mx-auto">
                      {!threadFilterActive && (
                        <div className="mb-3 flex justify-center">
                          <span className="px-2.5 py-0.5 rounded-md bg-white/85 dark:bg-[#182229] text-[11px] font-mono tabular-nums text-slate-600 dark:text-[#8696A0]">
                            {activeCategoryLabel} · {formatBRL(activeLead.creditAmount)} · {activeLead.termMonths}x
                            {activeLeadSla && (activeLeadSla.level === 'warning' || activeLeadSla.level === 'critical')
                              ? ` · SLA ${activeLeadSla.waitingLabel}`
                              : ''}
                          </span>
                        </div>
                      )}

                      {visibleMessages.length === 0 ? (
                        <div className="py-16 text-center">
                          <span className="inline-block px-3.5 py-1.5 rounded-lg bg-white/85 dark:bg-[#182229] text-xs text-slate-600 dark:text-[#8696A0]">
                            {threadFilterActive ? 'Nenhuma mensagem neste filtro.' : 'Envie a primeira mensagem.'}
                          </span>
                        </div>
                      ) : (
                        visibleMessages.map((msg, idx) => {
                          const prevMsg = idx > 0 ? visibleMessages[idx - 1] : null;
                          const groupedWithPrev = isConsecutiveSameSender(prevMsg, msg);
                          const entrance = recentEntrances[msg.id];
                          const entranceClass = entrance
                            ? entrance.variant === 'incoming'
                              ? 'crm-msg-enter-incoming'
                              : entrance.variant === 'internal'
                                ? 'crm-msg-enter-internal'
                                : 'crm-msg-enter-outgoing'
                            : '';
                          const copyContent = msg.text || msg.transcript || '';
                          const safeMediaUrl = sanitizeMediaUrl(msg.mediaUrl);
                          const spacingClass = idx === 0 ? '' : groupedWithPrev ? 'mt-1' : 'mt-2.5';

                          if (msg.isInternalNote) {
                            return (
                              <div
                                key={msg.id}
                                data-chat-message-id={msg.id}
                                className={`group flex justify-center ${spacingClass} ${entranceClass}`}
                              >
                                <div className="max-w-[92%] rounded-xl px-3.5 py-2 bg-[#FFF3CD] dark:bg-[#3B3014] border border-amber-200 dark:border-amber-800/70 text-[12.5px] text-amber-950 dark:text-amber-100 space-y-0.5">
                                  <div className="flex items-center justify-between gap-3 text-[10.5px] text-amber-800 dark:text-amber-300">
                                    <span className="inline-flex items-center gap-1 font-semibold">
                                      <Lock className="w-3 h-3" />
                                      Nota interna · {msg.authorName ?? 'Equipe'}
                                    </span>
                                    <span className="font-mono tabular-nums">{msg.timestamp}</span>
                                  </div>
                                  <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                                </div>
                              </div>
                            );
                          }

                          const isIncoming = msg.sender === 'cliente';
                          const isAi = msg.sender === 'ia';

                          return (
                            <div
                              key={msg.id}
                              data-chat-message-id={msg.id}
                              className={`group flex flex-col ${isIncoming ? 'items-start' : 'items-end'} ${spacingClass} ${entranceClass}`}
                            >
                              <div
                                className={`flex items-end gap-1 max-w-[90%] sm:max-w-[78%] ${
                                  isIncoming ? 'flex-row' : 'flex-row-reverse'
                                }`}
                              >
                                <div
                                  className={`rounded-lg px-3 py-1.5 text-[13.5px] leading-[1.42] shadow-xs space-y-1 ${
                                    isIncoming
                                      ? `bg-white dark:bg-[#202C33] text-slate-900 dark:text-[#E9EDEF] ${!groupedWithPrev ? 'rounded-tl-none' : ''}`
                                      : `bg-[#D9FDD3] dark:bg-[#005C4B] text-slate-900 dark:text-[#E9EDEF] ${!groupedWithPrev ? 'rounded-tr-none' : ''}`
                                  }`}
                                >
                                  {isAi && !groupedWithPrev && (
                                    <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#008069] dark:text-[#53BDEB]">
                                      <Bot className="w-3 h-3" />
                                      Assistente IA
                                    </span>
                                  )}
                                  {msg.mediaType === 'image' && safeMediaUrl && (
                                    <a href={safeMediaUrl} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-md">
                                      <img src={safeMediaUrl} alt={msg.text || 'Imagem'} referrerPolicy="no-referrer" className="max-h-60 w-auto object-contain" />
                                    </a>
                                  )}
                                  {msg.mediaType === 'audio' && safeMediaUrl && (
                                    <div className="space-y-1">
                                      <audio controls src={safeMediaUrl} className="max-w-full h-8" />
                                      {msg.transcript && <p className="text-xs text-slate-600 dark:text-[#D1D7DB]">{msg.transcript}</p>}
                                    </div>
                                  )}
                                  <div className="flex flex-wrap items-end justify-end gap-x-2">
                                    {msg.text && (!msg.transcript || msg.text !== msg.transcript) && (
                                      <p className="whitespace-pre-wrap break-words flex-1 min-w-0">{msg.text}</p>
                                    )}
                                    <span className="inline-flex items-center gap-0.5 text-[10px] font-mono tabular-nums text-slate-500/90 dark:text-[#99BEB7] shrink-0 translate-y-0.5">
                                      <span>{msg.timestamp}</span>
                                      {!isIncoming && (
                                        <CheckCheck
                                          className={`w-3.5 h-3.5 ${
                                            msg.whatsappDelivered ? 'text-[#53BDEB]' : 'text-slate-400 dark:text-[#8696A0]'
                                          }`}
                                        />
                                      )}
                                    </span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity shrink-0 mb-0.5">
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
                                    title="Responder"
                                    className="p-1 rounded-full bg-white/85 dark:bg-[#202C33] text-slate-500 dark:text-[#AEBAC1] shadow-xs cursor-pointer"
                                  >
                                    <Reply className="w-3 h-3" />
                                  </button>
                                  {copyContent && (
                                    <button
                                      type="button"
                                      onClick={() => void handleCopyText(msg.id, copyContent)}
                                      title="Copiar"
                                      className="p-1 rounded-full bg-white/85 dark:bg-[#202C33] text-slate-500 dark:text-[#AEBAC1] shadow-xs cursor-pointer"
                                    >
                                      {copiedKey === msg.id ? <Check className="w-3 h-3 text-[#00A884]" /> : <Copy className="w-3 h-3" />}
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
                                      title="Sugerir IA"
                                      className="p-1 rounded-full bg-white/85 dark:bg-[#202C33] text-[#00A884] shadow-xs cursor-pointer"
                                    >
                                      <Sparkles className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  ) : (
                    /* TEAM CHANNEL / DM MESSAGES */
                    <div key={activeTeamChannel?.id || 'team-empty'} className="max-w-3xl mx-auto">
                      <div className="mb-3 flex justify-center">
                        <span className="px-2.5 py-0.5 rounded-md bg-white/85 dark:bg-[#182229] text-[11px] text-slate-600 dark:text-[#8696A0]">
                          {activeTeamChannel?.kind === 'dm'
                            ? `Conversa direta com ${activeTeamDisplayName}`
                            : `Canal #${activeTeamDisplayName} · Equipe ${resolvedCompanyName}`}
                        </span>
                      </div>
                      {visibleTeamMessages.length === 0 ? (
                        <div className="py-16 text-center">
                          <span className="inline-block px-3.5 py-1.5 rounded-lg bg-white/85 dark:bg-[#182229] text-xs text-slate-600 dark:text-[#8696A0]">
                            Nenhuma mensagem neste canal ainda.
                          </span>
                        </div>
                      ) : (
                        visibleTeamMessages.map((msg, idx) => {
                          const isMine = currentTeamMember ? msg.authorId === currentTeamMember.id : false;
                          const prev = idx > 0 ? visibleTeamMessages[idx - 1] : null;
                          const sameAuthor = prev && prev.authorId === msg.authorId;
                          const authorColor =
                            TEAM_AUTHOR_COLORS[getLeadAvatarToneIndex(msg.authorId || msg.authorName)];
                          return (
                            <div
                              key={msg.id}
                              className={`group flex flex-col ${isMine ? 'items-end' : 'items-start'} ${
                                idx === 0 ? '' : sameAuthor ? 'mt-1' : 'mt-2.5'
                              }`}
                            >
                              <div className={`flex items-end gap-1 max-w-[90%] sm:max-w-[78%] ${isMine ? 'flex-row-reverse' : 'flex-row'}`}>
                                <div
                                  className={`rounded-lg px-3 py-1.5 text-[13.5px] leading-[1.42] shadow-xs space-y-1 ${
                                    isMine
                                      ? `bg-[#D9FDD3] dark:bg-[#005C4B] text-slate-900 dark:text-[#E9EDEF] ${!sameAuthor ? 'rounded-tr-none' : ''}`
                                      : `bg-white dark:bg-[#202C33] text-slate-900 dark:text-[#E9EDEF] ${!sameAuthor ? 'rounded-tl-none' : ''}`
                                  }`}
                                >
                                  {!isMine && !sameAuthor && (
                                    <p className={`text-[11px] font-semibold ${authorColor}`}>
                                      {msg.authorName}{' '}
                                      <span className="font-normal text-slate-400 dark:text-[#8696A0]">· {msg.authorRole}</span>
                                    </p>
                                  )}
                                  {msg.linkedLeadId && msg.linkedLeadName && (
                                    <button
                                      type="button"
                                      onClick={() => openLeadThread(msg.linkedLeadId!, 'perfil')}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 text-[11px] font-medium text-[#008069] dark:text-[#53BDEB] cursor-pointer"
                                    >
                                      <Link2 className="w-3 h-3" />
                                      <span>Lead: {msg.linkedLeadName}</span>
                                    </button>
                                  )}
                                  <div className="flex flex-wrap items-end justify-end gap-x-2">
                                    <p className="whitespace-pre-wrap break-words flex-1 min-w-0">
                                      {renderMessageTextWithMentions(msg.text)}
                                    </p>
                                    <span className="inline-flex items-center gap-0.5 text-[10px] font-mono tabular-nums text-slate-500/90 dark:text-[#99BEB7] shrink-0 translate-y-0.5">
                                      <span>{formatTeamChatClock(msg.createdAt)}</span>
                                      {isMine && <CheckCheck className="w-3.5 h-3.5 text-[#53BDEB]" />}
                                    </span>
                                  </div>
                                </div>
                                {activeTeamChannel && (
                                  <div className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity shrink-0">
                                    {confirmDeleteTeamMsgId === msg.id ? (
                                      <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white dark:bg-[#202C33] text-[10px]">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setConfirmDeleteTeamMsgId(null);
                                            void deleteTeamChatMessageApi(activeTeamChannel.id, msg.id);
                                          }}
                                          className="text-rose-600 font-semibold cursor-pointer"
                                        >
                                          Excluir
                                        </button>
                                        <button type="button" onClick={() => setConfirmDeleteTeamMsgId(null)} className="text-slate-500 cursor-pointer">
                                          Não
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteTeamMsgId(msg.id)}
                                        className="p-1 rounded-full bg-white/85 dark:bg-[#202C33] text-slate-400 hover:text-rose-600 shadow-xs cursor-pointer"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>

                {(showScrollBottom || unreadBelowCount > 0) && (
                  <button
                    type="button"
                    onClick={() => scrollThreadToBottom(true)}
                    aria-label="Ir para o fim"
                    className="absolute right-4 bottom-3 z-10 w-8 h-8 rounded-full bg-white dark:bg-[#202C33] text-slate-600 dark:text-[#AEBAC1] border border-slate-200 dark:border-[#374248] shadow-md flex items-center justify-center cursor-pointer"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* ===== VISIBLE PRODUCTIVITY TOOLBAR + COMPOSER ===== */}
              <div className="bg-[#F0F2F5] dark:bg-[#202C33] border-t border-slate-200/80 dark:border-[#2A3942] shrink-0">
                {feedbackError && (
                  <div role="alert" className="mx-3 mt-1.5 px-2.5 py-1 rounded bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-200 flex items-center justify-between gap-2">
                    <span className="truncate">{feedbackError}</span>
                    <button type="button" onClick={() => setFeedbackError(null)} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
                  </div>
                )}
                {feedbackNotice && !feedbackError && (
                  <p role="status" className="mx-3 mt-1 text-[11px] font-medium text-[#008069] dark:text-[#00A884]">{feedbackNotice}</p>
                )}

                {activeTarget.kind === 'lead' && slashCommands.length > 0 && (
                  <div data-testid="chat-slash-menu" className="mx-3 mt-1.5 border border-slate-200 dark:border-[#374248] bg-white dark:bg-[#233138] rounded-lg shadow-lg divide-y divide-slate-100 dark:divide-[#2A3942] max-h-40 overflow-y-auto">
                    {slashCommands.map((cmd, idx) => (
                      <button
                        key={cmd.id}
                        type="button"
                        onClick={() => applySlashCommand(cmd.resolvedText)}
                        className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between gap-2 cursor-pointer ${
                          idx === slashIndex ? 'bg-[#D9FDD3]/70 dark:bg-[#0A332C]' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-semibold text-[#008069] dark:text-[#00A884] mr-2">{cmd.shortcut}</span>
                          <span className="font-medium text-slate-900 dark:text-[#E9EDEF]">{cmd.title}</span>
                        </div>
                        <span className="text-[10px] font-mono text-slate-400">Enter</span>
                      </button>
                    ))}
                  </div>
                )}

                {activeTarget.kind === 'lead' && quotedReply && composerMode !== 'nota_interna' && (
                  <div data-testid="chat-quoted-reply" className="mx-3 mt-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-[#182229] border border-slate-200 dark:border-[#374248] text-xs flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-semibold text-[#008069] dark:text-[#00A884] mr-1.5">{quotedReply.authorLabel}:</span>
                      <span className="text-slate-600 dark:text-[#8696A0] truncate">{quotedReply.snippet}</span>
                    </div>
                    <button type="button" onClick={() => updateQuoteForActiveLead(null)} className="text-slate-400 cursor-pointer"><X className="w-3.5 h-3.5" /></button>
                  </div>
                )}

                {activeTarget.kind === 'lead' && attachment && (
                  <div className="mx-3 mt-1.5 p-1.5 rounded-lg bg-white dark:bg-[#182229] border border-slate-200 dark:border-[#374248] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {attachment.mediaType === 'image' ? (
                        <img src={attachment.previewUrl} alt="Prévia" className="w-8 h-8 rounded object-cover" />
                      ) : (
                        <audio controls src={attachment.previewUrl} className="h-7 max-w-[180px]" />
                      )}
                      <span className="text-xs text-slate-800 dark:text-[#E9EDEF] truncate">{attachment.fileName}</span>
                    </div>
                    <button type="button" onClick={clearAttachment} className="p-1 text-slate-400 cursor-pointer"><X className="w-3.5 h-3.5" /></button>
                  </div>
                )}

                {activeTarget.kind === 'team' && linkedLeadForTeam && (
                  <div className="mx-3 mt-1.5 px-2.5 py-1 rounded-lg bg-emerald-100/80 dark:bg-[#0A332C] text-emerald-900 dark:text-[#00A884] text-xs flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 font-medium truncate">
                      <Link2 className="w-3.5 h-3.5 shrink-0" />
                      Lead: {linkedLeadForTeam.name}
                    </span>
                    <button type="button" onClick={() => setTeamLinkedLeadId('')} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
                  </div>
                )}

                {leadLinkDrawerOpen && activeTarget.kind === 'team' && (
                  <div className="mx-3 mt-1.5 p-2 rounded-lg bg-white dark:bg-[#233138] border border-slate-200 dark:border-[#374248] flex flex-wrap gap-1">
                    {leads.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => {
                          setTeamLinkedLeadId(l.id);
                          setLeadLinkDrawerOpen(false);
                        }}
                        className="px-2 py-1 text-[11px] rounded bg-[#F0F2F5] dark:bg-[#111B21] text-slate-800 dark:text-[#E9EDEF] hover:bg-[#D9FDD3] dark:hover:bg-[#0A332C] cursor-pointer"
                      >
                        {l.name}
                      </button>
                    ))}
                  </div>
                )}

                {activeTarget.kind === 'lead' && activeLead && activeUrgentPix && (
                  <div
                    data-testid="chat-pix-reminder-bar"
                    className={`mx-2.5 sm:mx-3 mt-1.5 px-2.5 py-1.5 rounded-lg border flex flex-wrap xl:flex-nowrap items-center justify-between gap-x-3 gap-y-1.5 text-[11px] ${
                      activeUrgentPix.reminder.status === 'vencido'
                        ? 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/70 text-rose-900 dark:text-rose-200'
                        : activeUrgentPix.reminder.isUrgent
                          ? 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200'
                          : 'bg-emerald-50/80 dark:bg-emerald-950/35 border-emerald-200/80 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Receipt className="w-3.5 h-3.5 shrink-0" />
                      <span className="font-semibold whitespace-nowrap">
                        {activeUrgentPix.reminder.badgeLabel}
                      </span>
                      <span className="font-mono tabular-nums whitespace-nowrap">
                        {activeUrgentPix.reminder.amountLabel}
                      </span>
                      <span className="hidden xl:inline truncate opacity-80">
                        · {activeUrgentPix.invoice.id}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {activeUrgentPix.invoice.pixCode?.trim() && (
                        <button
                          type="button"
                          data-testid="chat-pix-copy-btn"
                          onClick={async () => {
                            const ok = await safeCopyToClipboard(
                              activeUrgentPix.invoice.pixCode,
                            );
                            if (ok) {
                              setCopiedKey(`pix-${activeUrgentPix.invoice.id}`);
                              window.setTimeout(() => setCopiedKey(null), 1800);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/90 dark:bg-slate-900/90 border border-current/20 text-[10.5px] font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap"
                        >
                          {copiedKey === `pix-${activeUrgentPix.invoice.id}` ? (
                            <>
                              <Check className="w-3 h-3" />
                              Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              Copiar PIX
                            </>
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid="chat-pix-send-reminder-btn"
                        disabled={sendingPixReminder}
                        onClick={async () => {
                          setSendingPixReminder(true);
                          setFeedbackError(null);
                          try {
                            await onSendMessage(activeLead.id, {
                              text: activeUrgentPix.reminder.messageText,
                              sender: 'corretor',
                              triggerAi: false,
                            });
                            setCopiedKey(`pix-sent-${activeUrgentPix.invoice.id}`);
                            window.setTimeout(() => setCopiedKey(null), 2000);
                          } catch (err) {
                            setFeedbackError(
                              err instanceof Error
                                ? err.message
                                : 'Erro ao enviar lembrete PIX.',
                            );
                          } finally {
                            setSendingPixReminder(false);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-[10.5px] font-semibold cursor-pointer whitespace-nowrap disabled:opacity-60"
                      >
                        <Send className="w-3 h-3" />
                        {copiedKey === `pix-sent-${activeUrgentPix.invoice.id}`
                          ? 'Lembrete enviado'
                          : sendingPixReminder
                            ? 'Enviando...'
                            : 'Enviar lembrete PIX'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Visible 1-Click Action Strip (Single scrollable row on mobile so message space stays generous) */}
                <div className="px-2.5 sm:px-3 pt-1.5 flex flex-nowrap sm:flex-wrap items-center justify-between gap-x-2 gap-y-1 overflow-x-auto no-scrollbar">
                  {activeTarget.kind === 'lead' ? (
                    <>
                      <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-200/80 dark:bg-[#111B21] shrink-0">
                        {(
                          [
                            { id: 'corretor', label: 'WhatsApp' },
                            { id: 'nota_interna', label: 'Nota' },
                            { id: 'cliente', label: 'Simular' },
                          ] as const
                        ).map((mode) => (
                          <button
                            key={mode.id}
                            type="button"
                            title={mode.id === 'nota_interna' ? 'Nota interna (equipe)' : mode.id === 'cliente' ? 'Simular cliente' : 'Responder no WhatsApp'}
                            onClick={() => setComposerMode(mode.id)}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md cursor-pointer whitespace-nowrap ${
                              composerMode === mode.id
                                ? mode.id === 'nota_interna'
                                  ? 'bg-amber-200 dark:bg-amber-950 text-amber-950 dark:text-amber-200'
                                  : 'bg-white dark:bg-[#2A3942] text-slate-900 dark:text-white shadow-xs'
                                : 'text-slate-600 dark:text-[#8696A0]'
                            }`}
                          >
                            {mode.id === 'nota_interna' && <Lock className="w-2.5 h-2.5" />}
                            {mode.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-nowrap sm:flex-wrap items-center gap-0.5 shrink-0">
                        <button type="button" onClick={() => imageInputRef.current?.click()} title="Enviar imagem" aria-label="Enviar imagem" className="p-1 rounded text-slate-600 dark:text-[#AEBAC1] hover:bg-slate-200/70 dark:hover:bg-[#2A3942] cursor-pointer">
                          <ImagePlus className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => audioInputRef.current?.click()} title="Enviar áudio" aria-label="Enviar áudio" className="p-1 rounded text-slate-600 dark:text-[#AEBAC1] hover:bg-slate-200/70 dark:hover:bg-[#2A3942] cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-pressed={sendAsVoiceTts}
                          onClick={() => setSendAsVoiceTts((v) => !v)}
                          title="Enviar resposta em áudio (voz IA)"
                          aria-label="Enviar resposta em áudio (voz IA)"
                          className={`p-1 rounded cursor-pointer ${
                            sendAsVoiceTts
                              ? 'bg-[#D9FDD3] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884]'
                              : 'text-slate-600 dark:text-[#AEBAC1] hover:bg-slate-200/70 dark:hover:bg-[#2A3942]'
                          }`}
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={copilotBusy !== null || !draft.trim()}
                          onClick={() => void handleCopilotDraft('improve_draft')}
                          title="Melhorar rascunho com IA"
                          aria-label="Melhorar rascunho com IA"
                          className="p-1 rounded text-slate-600 dark:text-[#AEBAC1] hover:bg-slate-200/70 dark:hover:bg-[#2A3942] cursor-pointer disabled:opacity-40"
                        >
                          <Wand2 className="w-3.5 h-3.5" />
                        </button>

                        <span className="w-px h-3.5 bg-slate-300 dark:bg-[#374248] mx-0.5" aria-hidden="true" />

                        <button type="button" onClick={() => openRightTool('respostas')} title="Abrir respostas rápidas" className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] rounded text-[#008069] dark:text-[#00A884] hover:bg-emerald-500/10 cursor-pointer whitespace-nowrap font-medium">
                          <Zap className="w-3.5 h-3.5" />
                          <span>Atalhos</span>
                        </button>
                        {showCatalogOption && (
                          <button type="button" onClick={() => openRightTool('respostas')} title="Abrir Catálogo Business" aria-label="Abrir Catálogo Business" className="p-1 rounded text-[#008069] dark:text-[#00A884] hover:bg-emerald-500/10 cursor-pointer">
                            <ShoppingBag className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openRightTool('detalhes')}
                          title="Gerar cobrança PIX"
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] rounded text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/10 cursor-pointer whitespace-nowrap font-medium"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>PIX</span>
                        </button>
                        <button
                          type="button"
                          disabled={copilotBusy !== null}
                          onClick={() => void handleCopilotDraft('suggest_reply')}
                          title="Sugerir resposta com IA"
                          className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded bg-[#D9FDD3] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884] hover:opacity-90 cursor-pointer whitespace-nowrap disabled:opacity-50"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>{copilotBusy === 'suggest' ? 'Gerando...' : 'IA'}</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setLeadLinkDrawerOpen((p) => !p)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white dark:bg-[#2A3942] border border-slate-200 dark:border-[#374248] text-slate-700 dark:text-[#E9EDEF] cursor-pointer"
                      >
                        <Link2 className="w-3 h-3 text-[#00A884]" />
                        Vincular lead
                      </button>
                      {(teamSnapshot?.members ?? [])
                        .filter((m) => m.id !== currentTeamMember?.id)
                        .slice(0, 4)
                        .map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setTeamDraft((p) => `${p ? `${p} ` : ''}@${m.name.split(' ')[0]} `);
                              composerTextareaRef.current?.focus();
                            }}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-slate-600 dark:text-[#AEBAC1] hover:bg-slate-200/70 dark:hover:bg-[#2A3942] cursor-pointer whitespace-nowrap"
                          >
                            <AtSign className="w-3 h-3" />
                            {m.name.split(' ')[0]}
                          </button>
                        ))}
                    </div>
                  )}
                </div>

                {/* Input Bar */}
                <form onSubmit={(e) => void handleSubmit(e)} className="px-3 py-2 flex items-end gap-2">
                  <input ref={imageInputRef} type="file" accept="image/*" onChange={(e) => handleFileChange(e, 'image')} className="hidden" />
                  <input ref={audioInputRef} type="file" accept="audio/*" onChange={(e) => handleFileChange(e, 'audio')} className="hidden" />

                  <div className={`flex-1 min-w-0 bg-white dark:bg-[#2A3942] rounded-2xl px-3.5 py-2 flex items-center border transition-colors ${
                    activeTarget.kind === 'lead' && composerMode === 'nota_interna'
                      ? 'border-amber-400 dark:border-amber-700'
                      : 'border-transparent focus-within:border-[#00A884]/50'
                  }`}>
                    <label htmlFor="chat-message-input" className="sr-only">Mensagem</label>
                    <textarea
                      ref={composerTextareaRef}
                      id="chat-message-input"
                      rows={1}
                      value={activeTarget.kind === 'team' ? teamDraft : draft}
                      onChange={(e) =>
                        activeTarget.kind === 'team'
                          ? setTeamDraft(e.target.value)
                          : updateDraftForActiveLead(e.target.value)
                      }
                      onPaste={handleComposerPaste}
                      onKeyDown={handleComposerKeyDown}
                      placeholder={
                        activeTarget.kind === 'team'
                          ? `Mensagem para ${activeTeamChannel?.kind === 'dm' ? activeTeamDisplayName : `#${activeTeamDisplayName}`}...`
                          : composerMode === 'nota_interna'
                            ? 'Escreva uma nota privada para a equipe...'
                            : composerMode === 'cliente'
                              ? 'Simule o cliente...'
                              : isCompactMobile
                                ? 'Mensagem ou /atalhos...'
                                : 'Digite sua mensagem ou / para atalhos rápidos...'
                      }
                      className="w-full text-[13.5px] bg-transparent dark:bg-transparent border-0 dark:border-0 p-0 text-slate-900 dark:text-[#E9EDEF] placeholder:text-slate-500 dark:placeholder:text-[#8696A0] resize-none leading-6 focus:outline-none focus:ring-0 max-h-[120px]"
                    />
                  </div>

                  {activeTarget.kind === 'lead' && !showSendIcon ? (
                    <button
                      type="button"
                      onClick={() => void toggleRecording()}
                      aria-label={recording ? 'Parar gravação' : 'Gravar áudio'}
                      className={`w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0 cursor-pointer ${
                        recording ? 'bg-rose-600' : 'bg-[#00A884] hover:bg-[#008F72]'
                      }`}
                    >
                      {recording ? <Square className="w-4 h-4" /> : <Mic className="w-5 h-5" />}
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={sending || teamSending}
                      aria-label="Enviar mensagem"
                      className={`w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0 cursor-pointer disabled:opacity-55 ${
                        activeTarget.kind === 'lead' && composerMode === 'nota_interna'
                          ? 'bg-amber-600 hover:bg-amber-700'
                          : 'bg-[#00A884] hover:bg-[#008F72]'
                      }`}
                    >
                      {activeTarget.kind === 'lead' && composerMode === 'nota_interna' ? (
                        <Lock className="w-4 h-4" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                    </button>
                  )}
                </form>
              </div>
            </>
          )}
        </section>

        {/* ===== COL 4A: RIGHT UTILITY SIDEBAR (OPEN BY DEFAULT ON WIDE DESKTOP >=1060px) ===== */}
        {((isWide4Col && rightSidebarOpen) || (isCompactMobile && mobilePane === 'painel')) && (
          <div
            className={`flex flex-col min-w-0 min-h-0 overflow-hidden bg-white dark:bg-[#111B21] ${
              isCompactMobile ? 'flex-1' : 'border-l border-slate-200 dark:border-[#2A3942]'
            }`}
          >
            {isCompactMobile && (
              <div className="grid grid-cols-5 gap-0.5 p-1 bg-[#F0F2F5] dark:bg-[#202C33] border-b border-slate-200 dark:border-[#2A3942] shrink-0">
                {(
                  [
                    { id: 'detalhes', label: 'Detalhes' },
                    { id: 'perfil', label: 'Perfil' },
                    { id: 'respostas', label: 'Atalhos' },
                    { id: 'estoque', label: 'Estoque' },
                    { id: 'equipe', label: 'Equipe' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setRightToolTab(t.id)}
                    className={`min-h-[40px] py-2 text-[10px] font-semibold rounded cursor-pointer transition-colors ${
                      rightToolTab === t.id
                        ? 'bg-white dark:bg-[#2A3942] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-[#8696A0]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            )}
            {renderRightSidebarContent(() =>
              isCompactMobile ? setMobilePane('conversa') : setRightSidebarOpen(false),
            )}
          </div>
        )}

        {/* ===== COL 4B: PERMANENT SLIM RIGHT TOOL DOCK (46px — 1-Click Access!) ===== */}
        {!isCompactMobile && (
          <aside
            aria-label="Barra lateral de ferramentas rápidas"
            className="flex flex-col items-center py-2.5 px-1 gap-1.5 bg-[#F0F2F5] dark:bg-[#182229] border-l border-slate-200 dark:border-[#2A3942] shrink-0"
          >
            {(
              [
                { id: 'detalhes', icon: Receipt, label: 'Detalhes, PIX e CRM', badge: 0 },
                { id: 'perfil', icon: UserRound, label: 'Perfil completo e histórico', badge: 0 },
                { id: 'respostas', icon: Zap, label: 'Respostas rápidas e Catálogo', badge: 0 },
                {
                  id: 'estoque',
                  icon: PackageSearch,
                  label: 'Estoque em tempo real e Cotação',
                  badge: fallbackLeadForSidebar
                    ? filterBackordersForLead(externalStock?.backorderRequests ?? [], {
                        phone: fallbackLeadForSidebar.phone,
                        name: fallbackLeadForSidebar.name,
                      }).filter(
                        (r) =>
                          r.status === 'aguardando_fornecedor' ||
                          r.status === 'aguardando_gerente',
                      ).length
                    : 0,
                },
                { id: 'equipe', icon: Users, label: 'Chat rápido da equipe', badge: totalTeamUnread },
              ] as const
            ).map((tool) => {
              const Icon = tool.icon;
              const isOpen = isWide4Col ? rightSidebarOpen : mediumDrawerOpen;
              const active = isOpen && rightToolTab === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  data-testid={`dock-tab-${tool.id}`}
                  title={tool.label}
                  aria-label={tool.label}
                  aria-pressed={active}
                  onClick={() => openRightTool(tool.id)}
                  className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#D9FDD3] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884]'
                      : 'text-slate-500 dark:text-[#8696A0] hover:bg-slate-200/70 dark:hover:bg-[#202C33] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-[17px] h-[17px]" />
                  {tool.badge > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-0.5 rounded-full bg-[#00A884] text-white text-[9px] font-bold flex items-center justify-center">
                      {tool.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </aside>
        )}

        {/* ===== MEDIUM-WIDTH SOLID OVERLAY DRAWER (680–1059px, NO backdrop-blur) ===== */}
        {isMedium && mediumDrawerOpen && (
          <div
            className="absolute inset-0 z-30 flex justify-end bg-slate-950/40"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMediumDrawerOpen(false);
            }}
          >
            <div className="w-[320px] max-w-[90%] h-full bg-white dark:bg-[#111B21] border-l border-slate-200 dark:border-[#2A3942] shadow-2xl overflow-hidden flex flex-col">
              {renderRightSidebarContent(() => setMediumDrawerOpen(false))}
            </div>
          </div>
        )}
      </div>

      {activeTarget.kind === 'lead' &&
        activeLead &&
        onLookupExternalStock &&
        onCreateBackorderRequest &&
        onSaveSuppliers && (
          <StockAvailabilityAssistantModal
            open={stockModalOpen}
            lead={activeLead}
            companyName={companyName || 'Sua Empresa'}
            catalogCount={catalogItems?.length ?? 0}
            externalStock={externalStock}
            onClose={() => setStockModalOpen(false)}
            onInsertIntoChat={(text) => {
              setDraft(text);
              if (composerMode === 'nota_interna') setComposerMode('corretor');
              window.setTimeout(() => composerTextareaRef.current?.focus(), 60);
            }}
            onLookupStock={onLookupExternalStock}
            onCreateBackorder={onCreateBackorderRequest}
            onSaveSuppliers={onSaveSuppliers}
          />
        )}
    </div>
  );
}
