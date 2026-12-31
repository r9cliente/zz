import { useEffect, useMemo, useState } from 'react';
import { MascotDuo } from './BrandMascots';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  Boxes,
  Calendar,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  MessageCircle,
  Plug,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  buildClaudeMcpConfigSnippet,
  validateExternalToolInput,
  type CalendarMeetingRecord,
  type ExternalToolIntegration,
  type TenantPlatformConfig,
} from '../../shared/agentPlatform';
import type { CatalogProduct } from '../../shared/catalog';
import type { Invoice, Lead } from '../../shared/consortium';
import type {
  BackorderApprovalRequest,
  BackorderDecisionAction,
  ExternalStockConnectorConfig,
  ExternalStockItemSnapshot,
  ExternalStockLookupResult,
} from '../../shared/externalStockApi';
import { ExternalStockConnectorTab } from './ExternalStockConnectorTab';
import { useFirebaseAuth } from './FirebaseAuthProvider';
import { GoogleWorkspacePanel } from './GoogleWorkspacePanel';
import { TenantTrackingPanel } from './TenantTrackingPanel';
import { GuidedConfigModal, type GuidedModalStep } from './GuidedConfigModal';
import { IntegrationsInteractiveDocs } from './IntegrationsInteractiveDocs';
import {
  evaluateTenantGoogleSetupProgress,
  type TenantGoogleSetupRecord,
} from '../../shared/googleWorkspace';
import {
  evaluateTenantTrackingReadiness,
  type TenantTrackingPublicConfig,
  type TenantTrackingUpdateInput,
} from '../../shared/tenantTracking';
import type { IntegrationDocCategory } from '../../shared/integrationsDocs';
import {
  downloadCsvFile,
  exportExternalToolsToCsv,
  filterExternalTools,
  type BulkBackorderAction,
  type BulkIntegrationAction,
} from '../../shared/integrationsHardening';
import {
  CONNECTION_GROUPS,
  computeConnectionHubSummary,
  type ConnectionGroupId,
  type ConnectionItemId,
  type ConnectionStatus,
} from '../../shared/connectionsGuide';
import { safeCopyToClipboard } from '../utils/clipboard';

interface IntegrationsHubViewProps {
  tenantId?: string;
  companyName?: string;
  leads?: Lead[];
  invoices?: Invoice[];
  catalogItems?: CatalogProduct[];
  platformConfig: TenantPlatformConfig;
  onSavePlatformConfig: (patch: Partial<TenantPlatformConfig>) => Promise<void>;
  onCreateCalendarEvent: (payload: Partial<CalendarMeetingRecord>) => Promise<void>;
  onSendCalendarReminder: (
    eventId: string,
  ) => Promise<{ reminderText: string; whatsappDelivered: boolean }>;
  onRotateMcpToken: () => Promise<{ token: string }>;
  onSaveExternalStockConfig: (payload: {
    enabled: boolean;
    providerType: ExternalStockConnectorConfig['providerType'];
    apiUrl: string;
    storefrontUrl?: string;
    enableAxiosStorefrontFallback?: boolean;
    method: 'GET' | 'POST';
    authType: ExternalStockConnectorConfig['authType'];
    authHeaderName: string;
    authToken?: string;
    clearAuthToken?: boolean;
    timeoutMs: number;
    cacheTtlSec: number;
    allowSimilars: boolean;
    allowBackorder: boolean;
    managerApprovalThresholdBRL: number;
    supplierName: string;
    supplierWebhookUrl: string;
  }) => Promise<void>;
  onScanExternalStorefront: (payload: {
    storefrontUrl?: string;
    query?: string;
  }) => Promise<{
    items: ExternalStockItemSnapshot[];
    methodUsed: string;
    latencyMs: number;
    finalUrl: string;
    warning?: string;
  }>;
  onLookupExternalStock: (payload: {
    query: string;
    quantity?: number;
    mode?: 'auto' | 'live' | 'storefront_axios' | 'catalog_fallback';
    storefrontUrl?: string;
  }) => Promise<ExternalStockLookupResult>;
  onCreateBackorderRequest: (payload: {
    sku: string;
    productName: string;
    customerName?: string;
    customerPhone?: string;
    quantity: number;
    estimatedUnitPriceBRL: number;
    supplierName?: string;
    supplierEtaDays?: number;
  }) => Promise<BackorderApprovalRequest>;
  onDecideBackorderRequest: (
    backorderId: string,
    payload: {
      action: BackorderDecisionAction;
      supplierQuoteBRL?: number;
      supplierEtaDays?: number;
      managerNote?: string;
    },
  ) => Promise<BackorderApprovalRequest>;
  onBulkBackordersRequest?: (payload: {
    ids: string[];
    action: BulkBackorderAction;
    managerNote?: string;
  }) => Promise<number>;
  googleInitialSetup?: TenantGoogleSetupRecord | null;
  onSaveGoogleSetup?: (record: TenantGoogleSetupRecord) => Promise<void>;
  trackingConfig?: TenantTrackingPublicConfig | null;
  onSaveTracking?: (payload: TenantTrackingUpdateInput) => Promise<void>;
  whatsappConnectedCount?: number;
  whatsappTotalSessions?: number;
  onOpenWhatsApp?: () => void;
}

type IntegrationModalId =
  | 'google_workspace'
  | 'tracking_pixels'
  | 'calendar'
  | 'external_stock'
  | 'claude_mcp'
  | 'external_tools'
  | null;

const CALENDAR_STEPS: GuidedModalStep[] = [
  {
    id: 'rules',
    label: 'Regras da Agenda',
    description: 'Configure conta Google Calendar, expediente e lembretes automáticos no WhatsApp.',
  },
  {
    id: 'meetings',
    label: 'Reuniões & Lembretes',
    description: 'Veja reuniões agendadas, envie lembretes no WhatsApp ou crie um novo agendamento.',
  },
];

const MCP_STEPS: GuidedModalStep[] = [
  {
    id: 'token',
    label: 'Ativar & Gerar Token',
    description: 'Ative o servidor MCP, revise as ferramentas liberadas e gere seu token de acesso.',
  },
  {
    id: 'snippet',
    label: 'Copiar JSON no Claude',
    description: 'Cole a configuração JSON no Claude Desktop ou Claude Web para controlar o agente.',
  },
];

const EXTERNAL_TOOLS_STEPS: GuidedModalStep[] = [
  {
    id: 'active',
    label: 'Ferramentas Ativas',
    description: 'Gerencie, ative ou remova APIs externas já disponíveis para a IA consultar.',
  },
  {
    id: 'create',
    label: 'Nova Ferramenta HTTP',
    description: 'Cadastre um novo endpoint HTTPS público para o agente consultar dados em tempo real.',
  },
];

const MCP_TOOL_LABELS: Record<
  TenantPlatformConfig['mcp']['allowedTools'][number],
  { label: string; desc: string }
> = {
  list_conversations: {
    label: 'list_conversations',
    desc: 'Lista conversas recentes e status do funil',
  },
  read_messages: {
    label: 'read_messages',
    desc: 'Lê o histórico completo de mensagens de um lead',
  },
  send_reply: {
    label: 'send_reply',
    desc: 'Envia resposta direta no WhatsApp pelo Claude',
  },
  toggle_ai_pause: {
    label: 'toggle_ai_pause',
    desc: 'Pausa ou reativa a IA em uma conversa específica',
  },
  update_agent_prompt: {
    label: 'update_agent_prompt',
    desc: 'Ajusta o prompt principal do agente via MCP',
  },
};

export function IntegrationsHubView({
  tenantId,
  companyName,
  leads = [],
  invoices = [],
  catalogItems = [],
  platformConfig,
  onSavePlatformConfig,
  onCreateCalendarEvent,
  onSendCalendarReminder,
  onRotateMcpToken,
  onSaveExternalStockConfig,
  onScanExternalStorefront,
  onLookupExternalStock,
  onCreateBackorderRequest,
  onDecideBackorderRequest,
  onBulkBackordersRequest,
  googleInitialSetup,
  onSaveGoogleSetup,
  trackingConfig,
  onSaveTracking,
  whatsappConnectedCount = 0,
  whatsappTotalSessions = 0,
  onOpenWhatsApp,
}: IntegrationsHubViewProps) {
  const { hasWorkspaceAuth, grantedWorkspaceScopes } = useFirebaseAuth();
  const googleSetupProgress = useMemo(
    () => evaluateTenantGoogleSetupProgress(googleInitialSetup),
    [googleInitialSetup],
  );
  const trackingReadiness = useMemo(
    () => evaluateTenantTrackingReadiness(trackingConfig),
    [trackingConfig],
  );
  const [activeView, setActiveView] = useState<'connectors' | 'docs'>('connectors');
  const [docsFocusCategory, setDocsFocusCategory] = useState<'all' | IntegrationDocCategory>('all');
  const [docsFocusId, setDocsFocusId] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<IntegrationModalId>(null);
  const [modalStep, setModalStep] = useState(0);

  const openInteractiveDocs = (
    category: 'all' | IntegrationDocCategory = 'all',
    docId: string | null = null,
  ) => {
    setDocsFocusCategory(category);
    setDocsFocusId(docId);
    setActiveView('docs');
  };

  const [calendarDraft, setCalendarDraft] = useState(platformConfig.calendar);
  const [savingCalendar, setSavingCalendar] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [newMeeting, setNewMeeting] = useState({
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    dateIso: new Date().toISOString().slice(0, 10),
    timeSlot: '15:00',
    meetingLink: 'https://meet.google.com/zap-reuniao',
  });
  const [creatingMeeting, setCreatingMeeting] = useState(false);
  const [remindingId, setRemindingId] = useState<string | null>(null);

  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const [rotatingToken, setRotatingToken] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  const [toolForm, setToolForm] = useState({
    name: '',
    description: '',
    method: 'POST' as 'GET' | 'POST',
    url: '',
  });
  const [savingTool, setSavingTool] = useState(false);

  const [connectorSearch, setConnectorSearch] = useState('');
  const [connectorStatusFilter, setConnectorStatusFilter] = useState<'todos' | 'conectados' | 'pendentes'>('todos');
  const [connectorGroupFilter, setConnectorGroupFilter] = useState<'todos' | ConnectionGroupId>('todos');
  const [toolSearch, setToolSearch] = useState('');
  const [toolStatusFilter, setToolStatusFilter] = useState<'todos' | 'ativas' | 'pausadas'>('todos');
  const [selectedToolIds, setSelectedToolIds] = useState<string[]>([]);
  const [pendingToolConfirm, setPendingToolConfirm] = useState<
    | { kind: 'single_delete'; tool: ExternalToolIntegration }
    | { kind: 'bulk'; action: BulkIntegrationAction; ids: string[] }
    | null
  >(null);

  useEffect(() => {
    setCalendarDraft(platformConfig.calendar);
  }, [platformConfig.calendar]);

  const openModal = (id: IntegrationModalId, initialStep = 0) => {
    setActiveModal(id);
    setModalStep(initialStep);
    setFeedback(null);
  };

  const closeModal = () => {
    setActiveModal(null);
    setModalStep(0);
  };

  const origin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://seu-workspace.zapsaaspro.com.br';

  const mcpSnippet = useMemo(
    () =>
      buildClaudeMcpConfigSnippet(
        origin,
        revealedToken ?? platformConfig.mcp.tokenMasked ?? 'SEU_TOKEN_MCP_AQUI',
      ),
    [origin, revealedToken, platformConfig.mcp.tokenMasked],
  );

  const handleSaveCalendar = async () => {
    setSavingCalendar(true);
    setFeedback(null);
    try {
      await onSavePlatformConfig({
        calendar: {
          ...platformConfig.calendar,
          ...calendarDraft,
          events: platformConfig.calendar.events,
        },
      });
      setFeedback({ type: 'ok', text: 'Configurações do Google Calendar e lembretes salvas.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao salvar Google Calendar.',
      });
    } finally {
      setSavingCalendar(false);
    }
  };

  const handleAddMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMeeting.customerName.trim() || !newMeeting.customerPhone.trim()) {
      setFeedback({ type: 'err', text: 'Informe o nome e o WhatsApp do cliente.' });
      return;
    }
    if (calendarDraft.requireCustomerEmail && !newMeeting.customerEmail.trim()) {
      setFeedback({ type: 'err', text: 'O e-mail do cliente está marcado como obrigatório.' });
      return;
    }
    setCreatingMeeting(true);
    setFeedback(null);
    try {
      await onCreateCalendarEvent({
        customerName: newMeeting.customerName.trim(),
        customerPhone: newMeeting.customerPhone.trim(),
        customerEmail: newMeeting.customerEmail.trim() || undefined,
        title: calendarDraft.customEventTitle,
        dateIso: newMeeting.dateIso,
        timeSlot: newMeeting.timeSlot,
        meetingLink: newMeeting.meetingLink.trim(),
      });
      setNewMeeting((prev) => ({
        ...prev,
        customerName: '',
        customerPhone: '',
        customerEmail: '',
      }));
      setFeedback({ type: 'ok', text: 'Reunião agendada na agenda do Google Calendar.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível agendar a reunião.',
      });
    } finally {
      setCreatingMeeting(false);
    }
  };

  const handleSendReminder = async (eventId: string) => {
    setRemindingId(eventId);
    setFeedback(null);
    try {
      const res = await onSendCalendarReminder(eventId);
      setFeedback({
        type: 'ok',
        text: res.whatsappDelivered
          ? 'Lembrete enviado com sucesso no WhatsApp do cliente.'
          : `Lembrete registrado (WhatsApp offline no momento): "${res.reminderText}"`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao enviar lembrete no WhatsApp.',
      });
    } finally {
      setRemindingId(null);
    }
  };

  const handleRotateMcp = async () => {
    setRotatingToken(true);
    setFeedback(null);
    try {
      const res = await onRotateMcpToken();
      setRevealedToken(res.token);
      setFeedback({
        type: 'ok',
        text: 'Novo token MCP gerado. Avance para copiar o JSON atualizado.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao rotacionar token MCP.',
      });
    } finally {
      setRotatingToken(false);
    }
  };

  const handleToggleMcpEnabled = async (enabled: boolean) => {
    setFeedback(null);
    try {
      await onSavePlatformConfig({
        mcp: { ...platformConfig.mcp, enabled },
      });
      setFeedback({
        type: 'ok',
        text: enabled ? 'Servidor MCP ativado para Claude.' : 'Servidor MCP pausado.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao atualizar status do MCP.',
      });
    }
  };

  const handleAddExternalTool = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const validation = validateExternalToolInput({
      name: toolForm.name,
      description: toolForm.description,
      url: toolForm.url,
      method: toolForm.method,
    });
    if (!validation.valid) {
      setFeedback({ type: 'err', text: validation.error });
      return;
    }

    const nextTool: ExternalToolIntegration = {
      id: `tool_${Date.now()}`,
      name: toolForm.name.trim(),
      description: toolForm.description.trim(),
      method: toolForm.method,
      url: toolForm.url.trim(),
      enabled: true,
    };

    setSavingTool(true);
    try {
      await onSavePlatformConfig({
        externalTools: [...platformConfig.externalTools, nextTool],
      });
      setToolForm({ name: '', description: '', method: 'POST', url: '' });
      setFeedback({ type: 'ok', text: `Integração "${nextTool.name}" adicionada ao agente.` });
      setModalStep(0);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao salvar integração externa.',
      });
    } finally {
      setSavingTool(false);
    }
  };

  const handleToggleTool = async (toolId: string, enabled: boolean) => {
    try {
      await onSavePlatformConfig({
        externalTools: platformConfig.externalTools.map((t) =>
          t.id === toolId ? { ...t, enabled } : t,
        ),
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao atualizar integração.',
      });
    }
  };

  const handleDeleteTool = async (toolId: string) => {
    try {
      await onSavePlatformConfig({
        externalTools: platformConfig.externalTools.filter((t) => t.id !== toolId),
      });
      setSelectedToolIds((prev) => prev.filter((id) => id !== toolId));
      setFeedback({ type: 'ok', text: 'Integração externa removida.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao remover integração.',
      });
    }
  };

  const filteredTools = useMemo(
    () =>
      filterExternalTools(platformConfig.externalTools, {
        search: toolSearch,
        status: toolStatusFilter,
      }),
    [platformConfig.externalTools, toolSearch, toolStatusFilter],
  );

  const filteredToolIdSet = useMemo(() => new Set(filteredTools.map((t) => t.id)), [filteredTools]);
  const visibleSelectedToolIds = useMemo(
    () => selectedToolIds.filter((id) => filteredToolIdSet.has(id)),
    [selectedToolIds, filteredToolIdSet],
  );
  const allVisibleToolsSelected =
    filteredTools.length > 0 && visibleSelectedToolIds.length === filteredTools.length;

  const toggleSelectTool = (toolId: string) => {
    setSelectedToolIds((prev) =>
      prev.includes(toolId) ? prev.filter((id) => id !== toolId) : [...prev, toolId],
    );
  };

  const toggleSelectAllTools = () => {
    if (allVisibleToolsSelected) {
      setSelectedToolIds((prev) => prev.filter((id) => !filteredToolIdSet.has(id)));
    } else {
      setSelectedToolIds((prev) => Array.from(new Set([...prev, ...filteredTools.map((t) => t.id)])));
    }
  };

  const handleExportToolsCsv = () => {
    const csv = exportExternalToolsToCsv(filteredTools);
    downloadCsvFile(`ferramentas-http-${tenantId ?? 'workspace'}.csv`, csv);
    setFeedback({ type: 'ok', text: `Exportadas ${filteredTools.length} ferramenta(s) para CSV.` });
  };

  const executePendingToolConfirm = async () => {
    if (!pendingToolConfirm) return;
    const confirmData = pendingToolConfirm;
    setPendingToolConfirm(null);
    if (confirmData.kind === 'single_delete') {
      await handleDeleteTool(confirmData.tool.id);
      return;
    }
    const idSet = new Set(confirmData.ids);
    const nextTools =
      confirmData.action === 'delete'
        ? platformConfig.externalTools.filter((t) => !idSet.has(t.id))
        : platformConfig.externalTools.map((t) =>
            idSet.has(t.id) ? { ...t, enabled: confirmData.action === 'enable' } : t,
          );
    try {
      await onSavePlatformConfig({ externalTools: nextTools });
      const label =
        confirmData.action === 'delete'
          ? 'removida(s)'
          : confirmData.action === 'enable'
            ? 'ativada(s)'
            : 'pausada(s)';
      setSelectedToolIds([]);
      setFeedback({ type: 'ok', text: `${confirmData.ids.length} ferramenta(s) ${label} em lote.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao executar ação em lote.',
      });
    }
  };

  const stockCfg = platformConfig.externalStock;
  const stockEnabled = Boolean(stockCfg?.enabled);
  const backorderPendingCount = (stockCfg?.backorderRequests ?? []).filter(
    (r) => r.status === 'aguardando_fornecedor' || r.status === 'aguardando_gerente',
  ).length;
  const activeToolsCount = platformConfig.externalTools.filter((t) => t.enabled).length;

  const connectionSummary = useMemo(
    () =>
      computeConnectionHubSummary({
        whatsappConnectedCount,
        whatsappTotalSessions,
        googleAuthorized: hasWorkspaceAuth,
        googleCompletedSteps: googleSetupProgress.completedCount,
        googleTotalSteps: googleSetupProgress.totalSteps,
        trackingActiveCount: trackingReadiness.activeCount,
        trackingTotalCount: 3,
        calendarRemindersEnabled: platformConfig.calendar.whatsappReminderEnabled,
        calendarEventsCount: platformConfig.calendar.events.length,
        externalStockEnabled: stockEnabled,
        mcpEnabled: platformConfig.mcp.enabled,
        activeExternalToolsCount: activeToolsCount,
      }),
    [
      whatsappConnectedCount,
      whatsappTotalSessions,
      hasWorkspaceAuth,
      googleSetupProgress.completedCount,
      googleSetupProgress.totalSteps,
      trackingReadiness.activeCount,
      platformConfig.calendar.whatsappReminderEnabled,
      platformConfig.calendar.events.length,
      stockEnabled,
      platformConfig.mcp.enabled,
      activeToolsCount,
    ],
  );

  const openConnectionItem = (id: ConnectionItemId) => {
    if (id === 'whatsapp') {
      if (onOpenWhatsApp) onOpenWhatsApp();
      return;
    }
    openModal(id, 0);
  };

  const statusDotClass = (status: ConnectionStatus) =>
    status === 'connected'
      ? 'bg-emerald-500'
      : status === 'partial'
        ? 'bg-amber-500'
        : 'bg-slate-300 dark:bg-slate-600';

  const matchesConnectorFilter = (
    text: string,
    connected: boolean,
    group: ConnectionGroupId,
  ) => {
    if (connectorGroupFilter !== 'todos' && connectorGroupFilter !== group) return false;
    if (connectorStatusFilter === 'conectados' && !connected) return false;
    if (connectorStatusFilter === 'pendentes' && connected) return false;
    const q = connectorSearch.trim().toLowerCase();
    if (!q) return true;
    return text.toLowerCase().includes(q);
  };

  const showWhatsappCard =
    Boolean(onOpenWhatsApp) &&
    matchesConnectorFilter(
      'whatsapp qr code codigo 8 digitos baileys linha atendimento guia animado',
      whatsappConnectedCount > 0,
      'essenciais',
    );
  const showWorkspaceCard = matchesConnectorFilter(
    'google workspace sheets drive apps script gemini firebase oauth planilhas configuracao inicial',
    hasWorkspaceAuth || googleSetupProgress.completedCount > 0,
    'essenciais',
  );
  const showTrackingCard = matchesConnectorFilter(
    'ga4 google analytics tag manager gtm meta pixel facebook capi conversoes publicos ads tracking',
    trackingReadiness.activeCount > 0,
    'crescimento',
  );
  const showCalendarCard = matchesConnectorFilter(
    'google calendar agenda lembretes meet reunioes',
    platformConfig.calendar.whatsappReminderEnabled,
    'crescimento',
  );
  const showStockCard = matchesConnectorFilter(
    'estoque externo fornecedores api rest axios loja virtual encomenda',
    stockEnabled,
    'crescimento',
  );
  const showMcpCard = matchesConnectorFilter(
    'claude ai mcp desktop web token rpc',
    platformConfig.mcp.enabled,
    'automacao',
  );
  const showToolsCard = matchesConnectorFilter(
    'ferramentas http externas api get post erp json',
    activeToolsCount > 0,
    'automacao',
  );
  const visibleConnectorCount = [
    showWhatsappCard,
    showWorkspaceCard,
    showTrackingCard,
    showCalendarCard,
    showStockCard,
    showMcpCard,
    showToolsCard,
  ].filter(Boolean).length;

  const feedbackBanner = feedback && (
    <div
      role={feedback.type === 'err' ? 'alert' : 'status'}
      className={`px-3.5 py-2 rounded-lg border text-xs font-medium flex items-center gap-2 ${
        feedback.type === 'ok'
          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
          : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-800 dark:text-red-300'
      }`}
    >
      {feedback.type === 'ok' ? (
        <Check className="w-4 h-4 shrink-0" />
      ) : (
        <AlertTriangle className="w-4 h-4 shrink-0" />
      )}
      <span>{feedback.text}</span>
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Compact Header */}
      <header className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Central de Integrações, Estoque Externo &amp; Claude MCP
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Configure seus conectores em janelas guiadas ou explore a documentação interativa com payloads JSON e testes ao vivo.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0 self-start lg:self-auto max-w-full">
          <div
            role="tablist"
            aria-label="Modo da Central de Integrações"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg max-w-full overflow-x-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'connectors'}
              data-testid="integrations-view-connectors"
              onClick={() => setActiveView('connectors')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeView === 'connectors'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Conectores
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'docs'}
              data-testid="integrations-view-docs"
              onClick={() => openInteractiveDocs('all', null)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeView === 'docs'
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Documentação &amp; Payloads
            </button>
          </div>
          <div className="hidden sm:block shrink-0">
            <MascotDuo size={34} status="respondendo" />
          </div>
        </div>
      </header>

      {activeView === 'docs' ? (
        <IntegrationsInteractiveDocs
          origin={origin}
          companyName={companyName}
          leads={leads}
          mcpEnabled={platformConfig.mcp.enabled}
          mcpTokenMasked={platformConfig.mcp.tokenMasked}
          revealedMcpToken={revealedToken}
          initialCategory={docsFocusCategory}
          initialDocId={docsFocusId}
          onRotateMcpToken={async () => {
            const res = await onRotateMcpToken();
            setRevealedToken(res.token);
            return res;
          }}
          onOpenMcpModal={() => openModal('claude_mcp', 0)}
          onLookupExternalStock={onLookupExternalStock}
        />
      ) : (
        /* Integrations Hub Grid */
        <div className="space-y-4">
          {/* Guided Live Connection Progress Strip */}
          <section
            data-testid="connections-guided-strip"
            className="bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-900/70 rounded-xl p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <h2 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {connectionSummary.nextPending
                        ? 'Mapa rápido de conexões'
                        : 'Todas as conexões estão ativas!'}
                    </h2>
                  </div>
                  <span className="text-xs font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                    {connectionSummary.connectedCount}/{connectionSummary.totalCount} prontas ·{' '}
                    {connectionSummary.readyScorePercent}%
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 dark:bg-emerald-500 rounded-full transition-all duration-300 motion-reduce:transition-none"
                    style={{ width: `${connectionSummary.readyScorePercent}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {connectionSummary.nextPending
                    ? `Próximo passo recomendado: ${connectionSummary.nextPending.label} — ${connectionSummary.nextPending.shortBenefit}`
                    : 'Seu ecossistema está pronto para atender, medir conversões e automatizar.'}
                </p>
              </div>

              {connectionSummary.nextPending && (
                <button
                  type="button"
                  data-testid="connections-next-pending-cta"
                  onClick={() => openConnectionItem(connectionSummary.nextPending!.id)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start lg:self-center"
                >
                  <span>Configurar {connectionSummary.nextPending.label}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {connectionSummary.items
                .filter((item) => item.id !== 'whatsapp' || Boolean(onOpenWhatsApp))
                .map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`connection-chip-${item.id}`}
                    onClick={() => openConnectionItem(item.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      item.status === 'connected'
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-300'
                        : item.status === 'partial'
                          ? 'bg-amber-50/70 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-300'
                          : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-emerald-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full shrink-0 ${statusDotClass(item.status)}`} />
                    <span>{item.label}</span>
                  </button>
                ))}
            </div>
          </section>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {(
                  [
                    { id: 'todos', label: 'Todos' },
                    { id: 'conectados', label: 'Ativos' },
                    { id: 'pendentes', label: 'Pendentes' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setConnectorStatusFilter(tab.id)}
                    className={`min-h-[34px] sm:min-h-0 px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      connectorStatusFilter === tab.id
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto max-w-full">
                <button
                  type="button"
                  onClick={() => setConnectorGroupFilter('todos')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    connectorGroupFilter === 'todos'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  Todas áreas
                </button>
                {CONNECTION_GROUPS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setConnectorGroupFilter(g.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      connectorGroupFilter === g.id
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {g.id === 'essenciais'
                      ? 'Essenciais'
                      : g.id === 'crescimento'
                        ? 'Tráfego & Vendas'
                        : 'Automação & APIs'}
                  </button>
                ))}
              </div>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                aria-label="Buscar conectores"
                value={connectorSearch}
                onChange={(e) => setConnectorSearch(e.target.value)}
                placeholder="Buscar conector..."
                className="w-full lg:w-60 pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          {visibleConnectorCount === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Nenhum conector encontrado para os filtros aplicados.
            </div>
          ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Card A: WhatsApp Real (opens live animated pairing guide) */}
        {showWhatsappCard && (
        <article className="bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-900/70 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-emerald-400 dark:hover:border-emerald-700 transition-colors">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <MessageCircle className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    WhatsApp Real (Guia Animado)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {whatsappConnectedCount > 0
                      ? `${whatsappConnectedCount}/${whatsappTotalSessions} linha(s) ativa(s) no atendimento`
                      : 'Pareie em 4 passos ao vivo via QR Code ou código de 8 dígitos'}
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                  whatsappConnectedCount > 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    whatsappConnectedCount > 0 ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                {whatsappConnectedCount > 0 ? 'Conectado' : 'Essencial'}
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              O guia animado já vai criando a linha, salvando Business/Pessoal e gerando seu QR Code ou código de 8 dígitos simultaneamente.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {whatsappConnectedCount}/{whatsappTotalSessions} conectada(s)
            </span>
            <button
              type="button"
              data-testid="integrations-tab-whatsapp"
              onClick={() => openConnectionItem('whatsapp')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {whatsappConnectedCount > 0 ? 'Gerenciar WhatsApp' : 'Abrir guia animado'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </article>
        )}
        {/* Card 0: Google Workspace (Sheets, Drive & Apps Script) */}
        {showWorkspaceCard && (
        <article
          className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-emerald-300 dark:hover:border-emerald-700 transition-colors ${
            showWhatsappCard ? '' : 'md:col-span-2'
          }`}
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Setup Google: Drive, Sheets, Apps Script, Gemini &amp; Firebase
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {hasWorkspaceAuth
                      ? `Autorizado (${grantedWorkspaceScopes.length} permissões) · ${googleSetupProgress.completedCount}/${googleSetupProgress.totalSteps} etapas`
                      : 'Configure todo o workspace inicial em 1 clique conectando sua conta Google'}
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                  hasWorkspaceAuth || googleSetupProgress.completedCount > 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    googleSetupProgress.completedCount === googleSetupProgress.totalSteps
                      ? 'bg-emerald-500'
                      : hasWorkspaceAuth || googleSetupProgress.completedCount > 0
                        ? 'bg-amber-500'
                        : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                />
                {googleSetupProgress.completedCount === googleSetupProgress.totalSteps
                  ? 'Configurado 6/6'
                  : hasWorkspaceAuth
                    ? 'Google conectado'
                    : '1-Clique Google'}
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Crie pasta no Drive, planilha real no Sheets, projeto de automação no Apps Script, valide acesso à API Gemini e detecte seu projeto Firebase em uma única autorização Google.
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
              {leads.length} lead(s) · {invoices.length} fatura(s) · {catalogItems.length} item(ns)
            </span>
            <button
              type="button"
              data-testid="integrations-tab-google_workspace"
              onClick={() => openModal('google_workspace', 0)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {hasWorkspaceAuth ? 'Gerenciar Google' : 'Conectar Google'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </article>
        )}

        {/* Card 0B: GA4, Tag Manager & Meta Pixel */}
        {showTrackingCard && (
        <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <BarChart3 className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    GA4, Tag Manager &amp; Meta Pixel
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {trackingReadiness.activeCount > 0
                      ? `${trackingReadiness.activeCount}/3 tags ativas · sincronizado com o Super CRM`
                      : 'Configure Measurement ID, GTM e Pixel para públicos e campanhas Ads'}
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                  trackingReadiness.activeCount > 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    trackingReadiness.activeCount === 3
                      ? 'bg-emerald-500'
                      : trackingReadiness.activeCount > 0
                        ? 'bg-amber-500'
                        : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                />
                {trackingReadiness.activeCount === 3
                  ? 'Completo 3/3'
                  : trackingReadiness.activeCount > 0
                    ? `Ativo ${trackingReadiness.activeCount}/3`
                    : 'Pendente'}
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Vincule seu Google Analytics 4, Google Tag Manager e Meta Pixel (com suporte opcional a API de Conversões server-side) para alimentar públicos e campanhas no Super CRM.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {trackingConfig?.ga4.measurementId || 'Sem GA4'} · {trackingConfig?.gtm.containerId || 'Sem GTM'} · {trackingConfig?.metaPixel.pixelId ? 'Pixel OK' : 'Sem Pixel'}
            </span>
            <button
              type="button"
              data-testid="integrations-tab-tracking_pixels"
              onClick={() => openModal('tracking_pixels', 0)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-emerald-700 hover:bg-slate-800 dark:hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Configurar Tags &amp; Pixel
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </article>
        )}

        {/* Card 1: Google Calendar */}
        {showCalendarCard && (
        <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                  <Calendar className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Google Calendar &amp; Lembretes
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {platformConfig.calendar.calendarEmail || 'Conta Google não informada'}
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                  platformConfig.calendar.whatsappReminderEnabled
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    platformConfig.calendar.whatsappReminderEnabled
                      ? 'bg-emerald-500'
                      : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                />
                {platformConfig.calendar.whatsappReminderEnabled ? 'Lembretes ativos' : 'Pausado'}
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Agende reuniões automaticamente pela IA e envie lembretes com link do Meet direto no WhatsApp do cliente.
            </p>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
              Passos: 1. Regras e expediente · 2. Gerenciar reuniões e lembretes
            </p>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {platformConfig.calendar.events.length} reunião(ões) ·{' '}
              {platformConfig.calendar.workingHoursStart}–{platformConfig.calendar.workingHoursEnd}
            </span>
            <button
              type="button"
              data-testid="integrations-tab-calendar"
              onClick={() => openModal('calendar', 0)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Configurar agenda
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </article>
        )}

        {/* Card 2: External Stock API & Axios Storefront Scanner */}
        {showStockCard && (
        <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Boxes className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Estoque Externo &amp; Fornecedores
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {stockCfg?.apiUrl || stockCfg?.storefrontUrl || 'API REST ou link da loja virtual (Axios)'}
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                  stockEnabled ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    stockEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                />
                {stockEnabled ? 'Conectado' : 'Inativo'}
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Consulte disponibilidade e similares em tempo real via API REST ou varredura Axios da loja virtual, com pedidos sob encomenda.
            </p>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
              Passos: 1. Informar API ou link da loja · 2. Testar busca e sob encomenda
            </p>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {backorderPendingCount} sob encomenda pendente(s)
            </span>
            <button
              type="button"
              data-testid="integrations-tab-external_stock"
              onClick={() => openModal('external_stock', 0)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Configurar estoque
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </article>
        )}

        {/* Card 3: Claude & MCP */}
        {showMcpCard && (
        <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                  <Terminal className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Claude AI via MCP</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                    {platformConfig.mcp.allowedTools.length} ferramentas ·{' '}
                    {platformConfig.mcp.callsCount} chamadas
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                  platformConfig.mcp.enabled ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    platformConfig.mcp.enabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                />
                {platformConfig.mcp.enabled ? 'MCP Ativo' : 'Pausado'}
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Permita que o Claude Desktop ou Web leia conversas, pause a IA, responda leads e atualize o prompt com token seguro.
            </p>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
              Passos: 1. Ativar e gerar token MCP · 2. Copiar JSON para o Claude
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
              /api/mcp/rpc
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="integrations-mcp-docs-shortcut"
                onClick={() => openInteractiveDocs('mcp', 'mcp-list-conversations')}
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Payloads MCP
              </button>
              <button
                type="button"
                data-testid="integrations-tab-claude_mcp"
                onClick={() => openModal('claude_mcp', 0)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                Configurar MCP
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </article>
        )}

        {/* Card 4: External HTTP Tools */}
        {showToolsCard && (
        <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                  <Plug className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Ferramentas HTTP Externas
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                    {activeToolsCount} ativa(s) de {platformConfig.externalTools.length} cadastrada(s)
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                  activeToolsCount > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    activeToolsCount > 0 ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                />
                {activeToolsCount > 0 ? `${activeToolsCount} ativa(s)` : 'Nenhuma ativa'}
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Conecte endpoints HTTPS do seu ERP ou sistema próprio para o agente consultar status de pedido, preços ou cadastros.
            </p>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
              Passos: 1. Revisar APIs ativas · 2. Cadastrar nova ferramenta HTTPS
            </p>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">GET / POST JSON HTTPS</span>
            <button
              type="button"
              data-testid="integrations-tab-external_tools"
              onClick={() => openModal('external_tools', 0)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Gerenciar APIs
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </article>
        )}
      </div>
          )}
        </div>
      )}

      {/* MODAL 0: Google 1-Click Setup (Drive, Sheets, Apps Script, Gemini & Firebase) */}
      <GuidedConfigModal
        open={activeModal === 'google_workspace'}
        onClose={closeModal}
        title="Setup Google 1-Clique (Drive, Sheets, Apps Script, Gemini & Firebase)"
        subtitle="Conecte sua conta Google e prepare toda a configuração inicial do workspace com sua permissão."
        size="xl"
        finishLabel="Concluir"
      >
        <GoogleWorkspacePanel
          tenantId={tenantId || 'tenant-ativo'}
          companyName={companyName || 'Meu Workspace'}
          agentName={platformConfig.agentTeam[0]?.name || 'Assistente IA'}
          agentRole={platformConfig.agentTeam[0]?.role || 'Atendimento & Vendas'}
          leads={leads}
          invoices={invoices}
          catalogItems={catalogItems}
          initialSetup={googleInitialSetup}
          onSaveSetup={onSaveGoogleSetup}
        />
      </GuidedConfigModal>

      {/* MODAL 0B: GA4, Tag Manager & Meta Pixel */}
      <GuidedConfigModal
        open={activeModal === 'tracking_pixels'}
        onClose={closeModal}
        title="GA4, Google Tag Manager & Meta Pixel"
        subtitle="Configure seus IDs de rastreamento e eventos de conversão para públicos e campanhas Ads no Super CRM."
        size="xl"
        finishLabel="Concluir"
      >
        <TenantTrackingPanel
          companyName={companyName || 'Meu Workspace'}
          trackingConfig={trackingConfig}
          onSaveTracking={
            onSaveTracking ??
            (async () => {
              throw new Error('Salvamento de tracking não configurado.');
            })
          }
        />
      </GuidedConfigModal>

      {/* MODAL 1: Google Calendar (2 Steps) */}
      <GuidedConfigModal
        open={activeModal === 'calendar'}
        onClose={closeModal}
        title="Google Calendar & Lembretes WhatsApp"
        subtitle="Configure as regras da agenda e gerencie as reuniões com lembrete automático."
        steps={CALENDAR_STEPS}
        currentStep={modalStep}
        onStepChange={setModalStep}
        size="lg"
        footerStatus={
          modalStep === 0 ? (
            <button
              type="button"
              disabled={savingCalendar}
              onClick={() => void handleSaveCalendar()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 rounded-lg cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {savingCalendar ? 'Salvando...' : 'Salvar regras'}
            </button>
          ) : (
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {platformConfig.calendar.events.length} reunião(ões)
            </span>
          )
        }
        finishLabel="Concluir"
      >
        <div className="space-y-4">
          {feedbackBanner}

          {modalStep === 0 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="cal-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Conta Google Calendar
                  </label>
                  <input
                    id="cal-email"
                    type="email"
                    value={calendarDraft.calendarEmail}
                    onChange={(e) =>
                      setCalendarDraft((c) => ({ ...c, calendarEmail: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="cal-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Título Personalizado do Evento
                  </label>
                  <input
                    id="cal-title"
                    type="text"
                    value={calendarDraft.customEventTitle}
                    onChange={(e) =>
                      setCalendarDraft((c) => ({ ...c, customEventTitle: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="cal-confirm-msg" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Mensagem de Confirmação após Agendamento
                </label>
                <textarea
                  id="cal-confirm-msg"
                  rows={2}
                  value={calendarDraft.confirmationMessage}
                  onChange={(e) =>
                    setCalendarDraft((c) => ({ ...c, confirmationMessage: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="cal-start" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Início expediente
                  </label>
                  <input
                    id="cal-start"
                    type="time"
                    value={calendarDraft.workingHoursStart}
                    onChange={(e) =>
                      setCalendarDraft((c) => ({ ...c, workingHoursStart: e.target.value }))
                    }
                    className="w-full px-2.5 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="cal-end" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Fim expediente
                  </label>
                  <input
                    id="cal-end"
                    type="time"
                    value={calendarDraft.workingHoursEnd}
                    onChange={(e) =>
                      setCalendarDraft((c) => ({ ...c, workingHoursEnd: e.target.value }))
                    }
                    className="w-full px-2.5 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="cal-reminder-min" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Lembrete (min antes)
                  </label>
                  <input
                    id="cal-reminder-min"
                    type="number"
                    min={5}
                    max={1440}
                    value={calendarDraft.reminderMinutesBefore}
                    onChange={(e) =>
                      setCalendarDraft((c) => ({
                        ...c,
                        reminderMinutesBefore: Math.max(5, Number(e.target.value) || 30),
                      }))
                    }
                    className="w-full px-2.5 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={calendarDraft.whatsappReminderEnabled}
                    onChange={(e) =>
                      setCalendarDraft((c) => ({
                        ...c,
                        whatsappReminderEnabled: e.target.checked,
                      }))
                    }
                    className="rounded border-slate-300 dark:border-slate-600 text-emerald-700"
                  />
                  Enviar lembrete automático de reunião no WhatsApp com link de acesso
                </label>
                <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={calendarDraft.requireCustomerEmail}
                    onChange={(e) =>
                      setCalendarDraft((c) => ({
                        ...c,
                        requireCustomerEmail: e.target.checked,
                      }))
                    }
                    className="rounded border-slate-300 dark:border-slate-600 text-emerald-700"
                  />
                  Exigir e-mail do cliente para concluir o agendamento
                </label>
              </div>
            </div>
          )}

          {modalStep === 1 && (
            <div className="space-y-5">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Próximas Reuniões ({platformConfig.calendar.events.length})
                  </h3>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Disparo direto no WhatsApp</span>
                </div>

                {platformConfig.calendar.events.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center border border-dashed border-slate-200 dark:border-slate-700 rounded-lg">
                    Nenhuma reunião agendada no momento.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {platformConfig.calendar.events.map((evt) => (
                      <div
                        key={evt.id}
                        className="p-3.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {evt.customerName} · {evt.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                            {evt.dateIso} às {evt.timeSlot} · {evt.customerPhone}
                          </p>
                          <p className="text-[11px] mt-1">
                            <span
                              className={
                                evt.status === 'lembrete_enviado'
                                  ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                  : 'text-slate-600 dark:text-slate-300'
                              }
                            >
                              {evt.status === 'lembrete_enviado' ? 'Lembrete enviado' : 'Agendada'}
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={remindingId === evt.id}
                          onClick={() => void handleSendReminder(evt.id)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-60"
                        >
                          <Bell className="w-3.5 h-3.5" />
                          {remindingId === evt.id ? 'Enviando...' : 'Enviar lembrete'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <form
                onSubmit={(e) => void handleAddMeeting(e)}
                className="p-4 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3"
              >
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Agendar Nova Reunião</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    placeholder="Nome do cliente"
                    value={newMeeting.customerName}
                    onChange={(e) =>
                      setNewMeeting((m) => ({ ...m, customerName: e.target.value }))
                    }
                    className="px-3 py-2 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                  <input
                    type="text"
                    placeholder="WhatsApp (ex: 5511999998888)"
                    value={newMeeting.customerPhone}
                    onChange={(e) =>
                      setNewMeeting((m) => ({ ...m, customerPhone: e.target.value }))
                    }
                    className="px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                  <input
                    type="date"
                    value={newMeeting.dateIso}
                    onChange={(e) => setNewMeeting((m) => ({ ...m, dateIso: e.target.value }))}
                    className="px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                  <input
                    type="time"
                    value={newMeeting.timeSlot}
                    onChange={(e) => setNewMeeting((m) => ({ ...m, timeSlot: e.target.value }))}
                    className="px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                  <input
                    type="email"
                    placeholder={
                      calendarDraft.requireCustomerEmail
                        ? 'E-mail do cliente (obrigatório)'
                        : 'E-mail do cliente (opcional)'
                    }
                    value={newMeeting.customerEmail}
                    onChange={(e) =>
                      setNewMeeting((m) => ({ ...m, customerEmail: e.target.value }))
                    }
                    className="px-3 py-2 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                  <input
                    type="url"
                    placeholder="https://meet.google.com/..."
                    value={newMeeting.meetingLink}
                    onChange={(e) =>
                      setNewMeeting((m) => ({ ...m, meetingLink: e.target.value }))
                    }
                    className="px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                </div>
                <button
                  type="submit"
                  disabled={creatingMeeting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {creatingMeeting ? 'Agendando...' : 'Criar agendamento'}
                </button>
              </form>
            </div>
          )}
        </div>
      </GuidedConfigModal>

      {/* MODAL 2: External Stock & Supplier Backorder */}
      <GuidedConfigModal
        open={activeModal === 'external_stock'}
        onClose={closeModal}
        title="Estoque Externo (API REST / Varredura Axios) & Sob Encomenda"
        subtitle="Conecte sua API REST ou link da loja virtual para consultar similares e aprovar pedidos sob encomenda."
        size="xl"
        finishLabel="Concluir"
      >
        <div className="space-y-4">
          {feedbackBanner}
          <ExternalStockConnectorTab
            externalStock={platformConfig.externalStock}
            companyName={companyName}
            onSaveConfig={onSaveExternalStockConfig}
            onScanStorefront={onScanExternalStorefront}
            onLookupStock={onLookupExternalStock}
            onCreateBackorder={onCreateBackorderRequest}
            onDecideBackorder={onDecideBackorderRequest}
            onBulkBackorders={onBulkBackordersRequest}
            onFeedback={setFeedback}
          />
        </div>
      </GuidedConfigModal>

      {/* MODAL 3: Claude & MCP (2 Steps) */}
      <GuidedConfigModal
        open={activeModal === 'claude_mcp'}
        onClose={closeModal}
        title="Conectar Claude ao ZapSaaSPro via MCP"
        subtitle="Controle conversas, respostas e instruções do agente direto do Claude Desktop ou Web."
        steps={MCP_STEPS}
        currentStep={modalStep}
        onStepChange={setModalStep}
        size="lg"
        finishLabel="Concluir"
      >
        <div className="space-y-4">
          {feedbackBanner}

          {modalStep === 0 && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4 p-4 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-lg">
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Status do Servidor MCP
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {platformConfig.mcp.callsCount} chamadas registradas ·{' '}
                    {platformConfig.mcp.allowedTools.length} ferramentas autorizadas
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={platformConfig.mcp.enabled}
                    onChange={(e) => void handleToggleMcpEnabled(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-600 text-emerald-700"
                  />
                  Servidor Ativo
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg">
                <div>
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Token atual (mascarado)
                  </p>
                  <p className="text-xs font-mono text-slate-900 dark:text-slate-100 mt-0.5">
                    {revealedToken
                      ? `${revealedToken.slice(0, 14)}... (novo token pronto para cópia)`
                      : platformConfig.mcp.tokenMasked}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={rotatingToken}
                  onClick={() => void handleRotateMcp()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {rotatingToken ? 'Gerando...' : 'Gerar / Rotacionar Token'}
                </button>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Ferramentas disponíveis no endpoint /api/mcp/rpc
                </h3>
                <div className="space-y-1.5">
                  {platformConfig.mcp.allowedTools.map((toolKey) => (
                    <div
                      key={toolKey}
                      className="flex items-center justify-between px-3 py-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md text-xs"
                    >
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {MCP_TOOL_LABELS[toolKey].label}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 text-right ml-3">
                        {MCP_TOOL_LABELS[toolKey].desc}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {modalStep === 1 && (
            <div className="space-y-4">
              <ol className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-decimal list-inside bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5">
                <li>
                  Copie o bloco JSON abaixo e cole em{' '}
                  <em>Claude Desktop → Configurações → Desenvolvedor → MCP</em>.
                </li>
                <li>
                  Reinicie o Claude e teste:{' '}
                  <em>&ldquo;Liste minhas conversas pendentes e responda o lead mais quente&rdquo;</em>.
                </li>
              </ol>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Configuração JSON (Claude Desktop / MCP)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void (async () => {
                      const ok = await safeCopyToClipboard(mcpSnippet);
                      if (!ok) {
                        setFeedback({
                          type: 'err',
                          text: 'Não foi possível copiar automaticamente. Selecione o bloco JSON e use Ctrl+C.',
                        });
                        return;
                      }
                      setCopiedSnippet(true);
                      setTimeout(() => setCopiedSnippet(false), 2000);
                    })();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md cursor-pointer whitespace-nowrap"
                >
                  {copiedSnippet ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedSnippet ? 'Copiado' : 'Copiar JSON'}
                </button>
              </div>

              <pre
                data-testid="mcp-json-snippet"
                className="p-4 bg-slate-950 text-emerald-300 text-xs font-mono rounded-lg overflow-x-auto whitespace-pre-wrap break-all leading-relaxed border border-slate-800"
              >
                {mcpSnippet}
              </pre>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                As credenciais MCP são armazenadas no cofre criptografado do servidor e validadas com comparação de tempo constante.
              </p>
            </div>
          )}
        </div>
      </GuidedConfigModal>

      {/* MODAL 4: External HTTP Tools (2 Steps) */}
      <GuidedConfigModal
        open={activeModal === 'external_tools'}
        onClose={closeModal}
        title="Ferramentas HTTP Externas para o Agente"
        subtitle="Permita que a IA consulte APIs HTTPS externas do seu sistema durante o atendimento."
        steps={EXTERNAL_TOOLS_STEPS}
        currentStep={modalStep}
        onStepChange={setModalStep}
        size="lg"
        finishLabel="Concluir"
      >
        <div className="space-y-4">
          {feedbackBanner}

          {modalStep === 0 && (
            <div className="space-y-3">
              {pendingToolConfirm && (
                <div
                  role="alertdialog"
                  className="p-3 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <span className="font-medium text-amber-950 dark:text-amber-100">
                    {pendingToolConfirm.kind === 'single_delete'
                      ? `Confirmar exclusão da ferramenta "${pendingToolConfirm.tool.name}"?`
                      : pendingToolConfirm.action === 'delete'
                        ? `Confirmar exclusão de ${pendingToolConfirm.ids.length} ferramenta(s) selecionada(s)?`
                        : `Confirmar ${pendingToolConfirm.action === 'enable' ? 'ativação' : 'pausa'} de ${pendingToolConfirm.ids.length} ferramenta(s)?`}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPendingToolConfirm(null)}
                      className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => void executePendingToolConfirm()}
                      className={`px-2.5 py-1 text-xs font-semibold text-white rounded cursor-pointer ${
                        pendingToolConfirm.kind === 'single_delete' || pendingToolConfirm.action === 'delete'
                          ? 'bg-red-700 hover:bg-red-800'
                          : 'bg-emerald-700 hover:bg-emerald-800'
                      }`}
                    >
                      Confirmar
                    </button>
                  </div>
                </div>
              )}

              {platformConfig.externalTools.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-slate-200 dark:border-slate-700 rounded-lg space-y-3">
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Nenhuma integração HTTP externa cadastrada ainda.
                  </p>
                  <button
                    type="button"
                    onClick={() => setModalStep(1)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Cadastrar primeira ferramenta
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={allVisibleToolsSelected}
                          onChange={toggleSelectAllTools}
                          aria-label="Selecionar todas as ferramentas visíveis"
                          className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700"
                        />
                        Todas
                      </label>
                      <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
                        {(
                          [
                            { id: 'todos', label: 'Todas' },
                            { id: 'ativas', label: 'Ativas' },
                            { id: 'pausadas', label: 'Pausadas' },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setToolStatusFilter(tab.id)}
                            className={`px-2 py-1 text-[11px] font-medium rounded cursor-pointer ${
                              toolStatusFilter === tab.id
                                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="relative flex-1 sm:flex-initial">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          aria-label="Buscar ferramentas HTTP"
                          value={toolSearch}
                          onChange={(e) => setToolSearch(e.target.value)}
                          placeholder="Buscar nome ou URL..."
                          className="w-full sm:w-48 pl-8 pr-2.5 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleExportToolsCsv}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        CSV
                      </button>
                    </div>
                  </div>

                  {visibleSelectedToolIds.length > 0 && (
                    <div className="px-3 py-2 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-emerald-900 dark:text-emerald-200">
                        {visibleSelectedToolIds.length} ferramenta(s) selecionada(s)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setPendingToolConfirm({
                              kind: 'bulk',
                              action: 'enable',
                              ids: visibleSelectedToolIds,
                            })
                          }
                          className="px-2 py-1 font-medium text-emerald-800 dark:text-emerald-200 bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded cursor-pointer"
                        >
                          Ativar
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingToolConfirm({
                              kind: 'bulk',
                              action: 'disable',
                              ids: visibleSelectedToolIds,
                            })
                          }
                          className="px-2 py-1 font-medium text-amber-800 dark:text-amber-200 bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 rounded cursor-pointer"
                        >
                          Pausar
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingToolConfirm({
                              kind: 'bulk',
                              action: 'delete',
                              ids: visibleSelectedToolIds,
                            })
                          }
                          className="px-2 py-1 font-medium text-red-700 dark:text-red-300 bg-white dark:bg-slate-800 border border-red-300 dark:border-red-700 rounded cursor-pointer"
                        >
                          Excluir
                        </button>
                      </div>
                    </div>
                  )}

                  {filteredTools.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-800 rounded-lg">
                      Nenhuma ferramenta encontrada para os filtros aplicados.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {filteredTools.map((tool) => (
                        <div
                          key={tool.id}
                          className="p-4 border border-slate-200 dark:border-slate-700 rounded-lg flex items-start justify-between gap-4 bg-white dark:bg-slate-900"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <input
                              type="checkbox"
                              checked={selectedToolIds.includes(tool.id)}
                              onChange={() => toggleSelectTool(tool.id)}
                              aria-label={`Selecionar ferramenta ${tool.name}`}
                              className="mt-0.5 w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-700 shrink-0"
                            />
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] font-mono font-semibold text-emerald-800 dark:text-emerald-400">
                                  {tool.method}
                                </span>
                                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                  {tool.name}
                                </p>
                              </div>
                              <p className="text-xs text-slate-600 dark:text-slate-300">{tool.description}</p>
                              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1 break-all">
                                <ExternalLink className="w-3 h-3 shrink-0" />
                                {tool.url}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={tool.enabled}
                                onChange={(e) => void handleToggleTool(tool.id, e.target.checked)}
                                className="rounded border-slate-300 dark:border-slate-600 text-emerald-700"
                              />
                              Ativa
                            </label>
                            <button
                              type="button"
                              aria-label={`Remover integração ${tool.name}`}
                              onClick={() => setPendingToolConfirm({ kind: 'single_delete', tool })}
                              className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {modalStep === 1 && (
            <form onSubmit={(e) => void handleAddExternalTool(e)} className="space-y-4">
              <div>
                <label
                  htmlFor="tool-name"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Nome da ferramenta
                </label>
                <input
                  id="tool-name"
                  type="text"
                  placeholder="Ex: Consultar Estoque ERP"
                  value={toolForm.name}
                  onChange={(e) => setToolForm((t) => ({ ...t, name: e.target.value }))}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label
                  htmlFor="tool-desc"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Quando a IA deve chamar esta API
                </label>
                <input
                  id="tool-desc"
                  type="text"
                  placeholder="Ex: Quando o cliente perguntar disponibilidade de produto"
                  value={toolForm.description}
                  onChange={(e) => setToolForm((t) => ({ ...t, description: e.target.value }))}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="tool-method"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Método
                  </label>
                  <select
                    id="tool-method"
                    value={toolForm.method}
                    onChange={(e) =>
                      setToolForm((t) => ({ ...t, method: e.target.value as 'GET' | 'POST' }))
                    }
                    className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="POST">POST</option>
                    <option value="GET">GET</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label
                    htmlFor="tool-url"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    URL HTTPS pública
                  </label>
                  <input
                    id="tool-url"
                    type="text"
                    placeholder="https://api.suaempresa.com.br/estoque"
                    value={toolForm.url}
                    onChange={(e) => setToolForm((t) => ({ ...t, url: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingTool}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                {savingTool ? 'Salvando...' : 'Adicionar integração externa'}
              </button>
            </form>
          )}
        </div>
      </GuidedConfigModal>
    </div>
  );
}
