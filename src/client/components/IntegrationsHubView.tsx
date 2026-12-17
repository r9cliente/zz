import { useEffect, useMemo, useState } from 'react';
import { MascotDuo } from './BrandMascots';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BookOpen,
  Boxes,
  Calendar,
  Check,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  Plug,
  Plus,
  RefreshCw,
  Save,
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
import { GuidedConfigModal, type GuidedModalStep } from './GuidedConfigModal';
import { IntegrationsInteractiveDocs } from './IntegrationsInteractiveDocs';
import type { IntegrationDocCategory } from '../../shared/integrationsDocs';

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
}

type IntegrationModalId =
  | 'google_workspace'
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
}: IntegrationsHubViewProps) {
  const { hasWorkspaceAuth, grantedWorkspaceScopes } = useFirebaseAuth();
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
      setFeedback({ type: 'ok', text: 'Integração externa removida.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao remover integração.',
      });
    }
  };

  const stockCfg = platformConfig.externalStock;
  const stockEnabled = Boolean(stockCfg?.enabled);
  const backorderPendingCount = (stockCfg?.backorderRequests ?? []).filter(
    (r) => r.status === 'aguardando_fornecedor' || r.status === 'aguardando_gerente',
  ).length;
  const activeToolsCount = platformConfig.externalTools.filter((t) => t.enabled).length;

  const feedbackBanner = feedback && (
    <div
      role={feedback.type === 'err' ? 'alert' : 'status'}
      className={`px-3.5 py-2 rounded-lg border text-xs font-medium flex items-center gap-2 ${
        feedback.type === 'ok'
          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
          : 'bg-red-50 border-red-200 text-red-800'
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Card 0: Google Workspace (Sheets, Drive & Apps Script) */}
        <article className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-emerald-300 transition-colors md:col-span-2">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Google Sheets, Drive &amp; Apps Script
                  </h2>
                  <p className="text-xs text-slate-500 truncate">
                    {hasWorkspaceAuth
                      ? `Autorizado (${grantedWorkspaceScopes.length} escopo(s) ativo(s) na sessão)`
                      : 'Crie e edite planilhas reais, pastas no Drive e scripts Apps Script com OAuth Google'}
                  </p>
                </div>
              </div>
              <span
                className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                  hasWorkspaceAuth ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {hasWorkspaceAuth ? 'Google conectado' : 'Conectar conta'}
              </span>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Sincronize leads, faturas e catálogo reais do seu workspace com o Google Sheets, organize documentos no Google Drive e salve scripts de automação Google Apps Script (.gs) — sempre com confirmação explícita antes de criar, editar ou excluir.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <span className="text-[11px] font-mono tabular-nums text-slate-500">
              {leads.length} lead(s) · {invoices.length} fatura(s) · {catalogItems.length} item(ns) prontos p/ sync
            </span>
            <button
              type="button"
              data-testid="integrations-tab-google_workspace"
              onClick={() => openModal('google_workspace', 0)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {hasWorkspaceAuth ? 'Gerenciar Sheets, Drive & Apps Script' : 'Conectar Google Workspace'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </article>

        {/* Card 1: Google Calendar */}
        <article className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                  <Calendar className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Google Calendar &amp; Lembretes
                  </h2>
                  <p className="text-xs text-slate-500 truncate">
                    {platformConfig.calendar.calendarEmail || 'Conta Google não informada'}
                  </p>
                </div>
              </div>
              <span
                className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                  platformConfig.calendar.whatsappReminderEnabled
                    ? 'text-emerald-700'
                    : 'text-slate-500'
                }`}
              >
                {platformConfig.calendar.whatsappReminderEnabled ? 'Lembretes ativos' : 'Pausado'}
              </span>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Agende reuniões automaticamente pela IA e envie lembretes com link do Meet direto no WhatsApp do cliente.
            </p>

            <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
              Passos: 1. Regras e expediente · 2. Gerenciar reuniões e lembretes
            </p>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-mono tabular-nums text-slate-500">
              {platformConfig.calendar.events.length} reunião(ões) ·{' '}
              {platformConfig.calendar.workingHoursStart}–{platformConfig.calendar.workingHoursEnd}
            </span>
            <button
              type="button"
              data-testid="integrations-tab-calendar"
              onClick={() => openModal('calendar', 0)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Configurar agenda
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </article>

        {/* Card 2: External Stock API & Axios Storefront Scanner */}
        <article className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <Boxes className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Estoque Externo &amp; Fornecedores
                  </h2>
                  <p className="text-xs text-slate-500 truncate">
                    {stockCfg?.apiUrl || stockCfg?.storefrontUrl || 'API REST ou link da loja virtual (Axios)'}
                  </p>
                </div>
              </div>
              <span
                className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                  stockEnabled ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {stockEnabled ? 'Conectado' : 'Inativo'}
              </span>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Consulte disponibilidade e similares em tempo real via API REST ou varredura Axios da loja virtual, com pedidos sob encomenda.
            </p>

            <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
              Passos: 1. Informar API ou link da loja · 2. Testar busca e sob encomenda
            </p>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-mono tabular-nums text-slate-500">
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

        {/* Card 3: Claude & MCP */}
        <article className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                  <Terminal className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900">Claude AI via MCP</h2>
                  <p className="text-xs text-slate-500 font-mono tabular-nums truncate">
                    {platformConfig.mcp.allowedTools.length} ferramentas ·{' '}
                    {platformConfig.mcp.callsCount} chamadas
                  </p>
                </div>
              </div>
              <span
                className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                  platformConfig.mcp.enabled ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {platformConfig.mcp.enabled ? 'MCP Ativo' : 'Pausado'}
              </span>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Permita que o Claude Desktop ou Web leia conversas, pause a IA, responda leads e atualize o prompt com token seguro.
            </p>

            <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
              Passos: 1. Ativar e gerar token MCP · 2. Copiar JSON para o Claude
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-mono text-slate-500 truncate">
              /api/mcp/rpc
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="integrations-mcp-docs-shortcut"
                onClick={() => openInteractiveDocs('mcp', 'mcp-list-conversations')}
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Payloads MCP
              </button>
              <button
                type="button"
                data-testid="integrations-tab-claude_mcp"
                onClick={() => openModal('claude_mcp', 0)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                Configurar MCP
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </article>

        {/* Card 4: External HTTP Tools */}
        <article className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                  <Plug className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Ferramentas HTTP Externas
                  </h2>
                  <p className="text-xs text-slate-500 font-mono tabular-nums truncate">
                    {activeToolsCount} ativa(s) de {platformConfig.externalTools.length} cadastrada(s)
                  </p>
                </div>
              </div>
              <span
                className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                  activeToolsCount > 0 ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {activeToolsCount > 0 ? `${activeToolsCount} ativa(s)` : 'Nenhuma ativa'}
              </span>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Conecte endpoints HTTPS do seu ERP ou sistema próprio para o agente consultar status de pedido, preços ou cadastros.
            </p>

            <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
              Passos: 1. Revisar APIs ativas · 2. Cadastrar nova ferramenta HTTPS
            </p>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500">GET / POST JSON HTTPS</span>
            <button
              type="button"
              data-testid="integrations-tab-external_tools"
              onClick={() => openModal('external_tools', 0)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Gerenciar APIs
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </article>
      </div>
      )}

      {/* MODAL 0: Google Sheets, Drive & Apps Script */}
      <GuidedConfigModal
        open={activeModal === 'google_workspace'}
        onClose={closeModal}
        title="Google Sheets, Google Drive & Apps Script"
        subtitle="Autorize sua conta Google para criar e editar planilhas, pastas e scripts reais do seu workspace."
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {savingCalendar ? 'Salvando...' : 'Salvar regras'}
            </button>
          ) : (
            <span className="text-xs font-mono tabular-nums text-slate-500">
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
                  <label htmlFor="cal-email" className="block text-xs font-medium text-slate-700 mb-1">
                    Conta Google Calendar
                  </label>
                  <input
                    id="cal-email"
                    type="email"
                    value={calendarDraft.calendarEmail}
                    onChange={(e) =>
                      setCalendarDraft((c) => ({ ...c, calendarEmail: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="cal-title" className="block text-xs font-medium text-slate-700 mb-1">
                    Título Personalizado do Evento
                  </label>
                  <input
                    id="cal-title"
                    type="text"
                    value={calendarDraft.customEventTitle}
                    onChange={(e) =>
                      setCalendarDraft((c) => ({ ...c, customEventTitle: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="cal-confirm-msg" className="block text-xs font-medium text-slate-700 mb-1">
                  Mensagem de Confirmação após Agendamento
                </label>
                <textarea
                  id="cal-confirm-msg"
                  rows={2}
                  value={calendarDraft.confirmationMessage}
                  onChange={(e) =>
                    setCalendarDraft((c) => ({ ...c, confirmationMessage: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="cal-start" className="block text-xs font-medium text-slate-700 mb-1">
                    Início expediente
                  </label>
                  <input
                    id="cal-start"
                    type="time"
                    value={calendarDraft.workingHoursStart}
                    onChange={(e) =>
                      setCalendarDraft((c) => ({ ...c, workingHoursStart: e.target.value }))
                    }
                    className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="cal-end" className="block text-xs font-medium text-slate-700 mb-1">
                    Fim expediente
                  </label>
                  <input
                    id="cal-end"
                    type="time"
                    value={calendarDraft.workingHoursEnd}
                    onChange={(e) =>
                      setCalendarDraft((c) => ({ ...c, workingHoursEnd: e.target.value }))
                    }
                    className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="cal-reminder-min" className="block text-xs font-medium text-slate-700 mb-1">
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
                    className="w-full px-2.5 py-2 text-xs font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-2.5 pt-3 border-t border-slate-200">
                <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={calendarDraft.whatsappReminderEnabled}
                    onChange={(e) =>
                      setCalendarDraft((c) => ({
                        ...c,
                        whatsappReminderEnabled: e.target.checked,
                      }))
                    }
                    className="rounded border-slate-300 text-emerald-700"
                  />
                  Enviar lembrete automático de reunião no WhatsApp com link de acesso
                </label>
                <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={calendarDraft.requireCustomerEmail}
                    onChange={(e) =>
                      setCalendarDraft((c) => ({
                        ...c,
                        requireCustomerEmail: e.target.checked,
                      }))
                    }
                    className="rounded border-slate-300 text-emerald-700"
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
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Próximas Reuniões ({platformConfig.calendar.events.length})
                  </h3>
                  <span className="text-[11px] text-slate-500">Disparo direto no WhatsApp</span>
                </div>

                {platformConfig.calendar.events.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 rounded-lg">
                    Nenhuma reunião agendada no momento.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {platformConfig.calendar.events.map((evt) => (
                      <div
                        key={evt.id}
                        className="p-3.5 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {evt.customerName} · {evt.title}
                          </p>
                          <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                            {evt.dateIso} às {evt.timeSlot} · {evt.customerPhone}
                          </p>
                          <p className="text-[11px] mt-1">
                            <span
                              className={
                                evt.status === 'lembrete_enviado'
                                  ? 'text-emerald-700 font-semibold'
                                  : 'text-slate-600'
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
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-60"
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
                className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3"
              >
                <h3 className="text-xs font-semibold text-slate-900">Agendar Nova Reunião</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    placeholder="Nome do cliente"
                    value={newMeeting.customerName}
                    onChange={(e) =>
                      setNewMeeting((m) => ({ ...m, customerName: e.target.value }))
                    }
                    className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                  />
                  <input
                    type="text"
                    placeholder="WhatsApp (ex: 5511999998888)"
                    value={newMeeting.customerPhone}
                    onChange={(e) =>
                      setNewMeeting((m) => ({ ...m, customerPhone: e.target.value }))
                    }
                    className="px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md"
                  />
                  <input
                    type="date"
                    value={newMeeting.dateIso}
                    onChange={(e) => setNewMeeting((m) => ({ ...m, dateIso: e.target.value }))}
                    className="px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md"
                  />
                  <input
                    type="time"
                    value={newMeeting.timeSlot}
                    onChange={(e) => setNewMeeting((m) => ({ ...m, timeSlot: e.target.value }))}
                    className="px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md"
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
                    className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                  />
                  <input
                    type="url"
                    placeholder="https://meet.google.com/..."
                    value={newMeeting.meetingLink}
                    onChange={(e) =>
                      setNewMeeting((m) => ({ ...m, meetingLink: e.target.value }))
                    }
                    className="px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md"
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
              <div className="flex items-center justify-between gap-4 p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <div>
                  <p className="text-xs font-semibold text-slate-900">Status do Servidor MCP</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {platformConfig.mcp.callsCount} chamadas registradas ·{' '}
                    {platformConfig.mcp.allowedTools.length} ferramentas autorizadas
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={platformConfig.mcp.enabled}
                    onChange={(e) => void handleToggleMcpEnabled(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-700"
                  />
                  Servidor Ativo
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 p-4 border border-slate-200 rounded-lg">
                <div>
                  <p className="text-xs font-medium text-slate-700">Token atual (mascarado)</p>
                  <p className="text-xs font-mono text-slate-900 mt-0.5">
                    {revealedToken
                      ? `${revealedToken.slice(0, 14)}... (novo token pronto para cópia)`
                      : platformConfig.mcp.tokenMasked}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={rotatingToken}
                  onClick={() => void handleRotateMcp()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {rotatingToken ? 'Gerando...' : 'Gerar / Rotacionar Token'}
                </button>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Ferramentas disponíveis no endpoint /api/mcp/rpc
                </h3>
                <div className="space-y-1.5">
                  {platformConfig.mcp.allowedTools.map((toolKey) => (
                    <div
                      key={toolKey}
                      className="flex items-center justify-between px-3 py-2 border border-slate-200 rounded-md text-xs"
                    >
                      <span className="font-mono font-semibold text-slate-900">
                        {MCP_TOOL_LABELS[toolKey].label}
                      </span>
                      <span className="text-slate-500 text-right ml-3">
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
              <ol className="space-y-1.5 text-xs text-slate-700 list-decimal list-inside bg-slate-50 border border-slate-200 rounded-lg p-3.5">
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
                  <KeyRound className="w-4 h-4 text-emerald-700" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Configuração JSON (Claude Desktop / MCP)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(mcpSnippet);
                    setCopiedSnippet(true);
                    setTimeout(() => setCopiedSnippet(false), 2000);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                >
                  {copiedSnippet ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedSnippet ? 'Copiado' : 'Copiar JSON'}
                </button>
              </div>

              <pre
                data-testid="mcp-json-snippet"
                className="p-4 bg-slate-950 text-emerald-300 text-xs font-mono rounded-lg overflow-x-auto whitespace-pre-wrap break-all leading-relaxed"
              >
                {mcpSnippet}
              </pre>
              <p className="text-xs text-slate-500">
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
              {platformConfig.externalTools.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-slate-200 rounded-lg space-y-3">
                  <p className="text-xs text-slate-600">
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
                <div className="space-y-2.5">
                  {platformConfig.externalTools.map((tool) => (
                    <div
                      key={tool.id}
                      className="p-4 border border-slate-200 rounded-lg flex items-start justify-between gap-4"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-mono font-semibold text-emerald-800">
                            {tool.method}
                          </span>
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {tool.name}
                          </p>
                        </div>
                        <p className="text-xs text-slate-600">{tool.description}</p>
                        <p className="text-[11px] font-mono text-slate-500 flex items-center gap-1 break-all">
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          {tool.url}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={tool.enabled}
                            onChange={(e) => void handleToggleTool(tool.id, e.target.checked)}
                            className="rounded border-slate-300 text-emerald-700"
                          />
                          Ativa
                        </label>
                        <button
                          type="button"
                          aria-label={`Remover integração ${tool.name}`}
                          onClick={() => void handleDeleteTool(tool.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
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

          {modalStep === 1 && (
            <form onSubmit={(e) => void handleAddExternalTool(e)} className="space-y-4">
              <div>
                <label htmlFor="tool-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Nome da ferramenta
                </label>
                <input
                  id="tool-name"
                  type="text"
                  placeholder="Ex: Consultar Estoque ERP"
                  value={toolForm.name}
                  onChange={(e) => setToolForm((t) => ({ ...t, name: e.target.value }))}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="tool-desc" className="block text-xs font-medium text-slate-700 mb-1">
                  Quando a IA deve chamar esta API
                </label>
                <input
                  id="tool-desc"
                  type="text"
                  placeholder="Ex: Quando o cliente perguntar disponibilidade de produto"
                  value={toolForm.description}
                  onChange={(e) => setToolForm((t) => ({ ...t, description: e.target.value }))}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="tool-method" className="block text-xs font-medium text-slate-700 mb-1">
                    Método
                  </label>
                  <select
                    id="tool-method"
                    value={toolForm.method}
                    onChange={(e) =>
                      setToolForm((t) => ({ ...t, method: e.target.value as 'GET' | 'POST' }))
                    }
                    className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="POST">POST</option>
                    <option value="GET">GET</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label htmlFor="tool-url" className="block text-xs font-medium text-slate-700 mb-1">
                    URL HTTPS pública
                  </label>
                  <input
                    id="tool-url"
                    type="text"
                    placeholder="https://api.suaempresa.com.br/estoque"
                    value={toolForm.url}
                    onChange={(e) => setToolForm((t) => ({ ...t, url: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingTool}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-60"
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
