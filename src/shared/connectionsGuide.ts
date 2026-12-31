export type ConnectionGroupId = 'essenciais' | 'crescimento' | 'automacao';

export type ConnectionItemId =
  | 'whatsapp'
  | 'google_workspace'
  | 'tracking_pixels'
  | 'calendar'
  | 'external_stock'
  | 'claude_mcp'
  | 'external_tools';

export type ConnectionStatus = 'connected' | 'partial' | 'pending';

export interface ConnectionReadinessInput {
  whatsappConnectedCount: number;
  whatsappTotalSessions: number;
  googleAuthorized: boolean;
  googleCompletedSteps: number;
  googleTotalSteps: number;
  trackingActiveCount: number;
  trackingTotalCount?: number;
  calendarRemindersEnabled: boolean;
  calendarEventsCount: number;
  externalStockEnabled: boolean;
  mcpEnabled: boolean;
  activeExternalToolsCount: number;
}

export interface ConnectionReadinessItem {
  id: ConnectionItemId;
  group: ConnectionGroupId;
  label: string;
  shortBenefit: string;
  status: ConnectionStatus;
  statusLabel: string;
  progressText: string;
  ctaLabel: string;
  order: number;
}

export interface ConnectionHubSummary {
  items: ConnectionReadinessItem[];
  totalCount: number;
  connectedCount: number;
  partialCount: number;
  pendingCount: number;
  readyScorePercent: number;
  nextPending: ConnectionReadinessItem | null;
}

export const CONNECTION_GROUPS: ReadonlyArray<{
  id: ConnectionGroupId;
  title: string;
  subtitle: string;
}> = [
  {
    id: 'essenciais',
    title: 'Essenciais para começar',
    subtitle: 'Conecte seu WhatsApp e sua conta Google para liberar atendimento, planilhas e IA.',
  },
  {
    id: 'crescimento',
    title: 'Tráfego, Agenda & Vendas',
    subtitle: 'Acompanhe conversões, agende reuniões e consulte estoque em tempo real.',
  },
  {
    id: 'automacao',
    title: 'Automação & APIs',
    subtitle: 'Conecte o Claude Desktop via MCP e endpoints externos do seu ERP.',
  },
];

export function computeConnectionHubSummary(input: ConnectionReadinessInput): ConnectionHubSummary {
  const trackingTotal = input.trackingTotalCount ?? 3;
  const googleTotal = Math.max(1, input.googleTotalSteps || 6);

  const whatsappStatus: ConnectionStatus =
    input.whatsappConnectedCount > 0
      ? 'connected'
      : input.whatsappTotalSessions > 0
        ? 'partial'
        : 'pending';

  const googleStatus: ConnectionStatus =
    input.googleCompletedSteps >= googleTotal
      ? 'connected'
      : input.googleAuthorized || input.googleCompletedSteps > 0
        ? 'partial'
        : 'pending';

  const trackingStatus: ConnectionStatus =
    input.trackingActiveCount >= trackingTotal
      ? 'connected'
      : input.trackingActiveCount > 0
        ? 'partial'
        : 'pending';

  const items: ConnectionReadinessItem[] = [
    {
      id: 'whatsapp',
      group: 'essenciais',
      label: 'WhatsApp Real',
      shortBenefit: 'Atenda clientes automaticamente por QR Code ou código de 8 dígitos.',
      status: whatsappStatus,
      statusLabel:
        whatsappStatus === 'connected'
          ? 'Conectado'
          : whatsappStatus === 'partial'
            ? 'Aguardando pareamento'
            : 'Não conectado',
      progressText: `${input.whatsappConnectedCount}/${input.whatsappTotalSessions} linha(s)`,
      ctaLabel: whatsappStatus === 'connected' ? 'Gerenciar linha' : 'Parear WhatsApp',
      order: 1,
    },
    {
      id: 'google_workspace',
      group: 'essenciais',
      label: 'Google 1-Clique',
      shortBenefit: 'Prepara Drive, Sheets, Apps Script, API Gemini e Firebase juntos.',
      status: googleStatus,
      statusLabel:
        googleStatus === 'connected'
          ? 'Conectado'
          : googleStatus === 'partial'
            ? 'Em configuração'
            : 'Não conectado',
      progressText: `${input.googleCompletedSteps}/${googleTotal} etapa(s)`,
      ctaLabel:
        googleStatus === 'connected'
          ? 'Gerenciar Google'
          : googleStatus === 'partial'
            ? 'Continuar setup'
            : 'Conectar Google',
      order: 2,
    },
    {
      id: 'tracking_pixels',
      group: 'crescimento',
      label: 'GA4, GTM & Meta Pixel',
      shortBenefit: 'Registra tráfego e conversões para públicos e campanhas Ads.',
      status: trackingStatus,
      statusLabel:
        trackingStatus === 'connected'
          ? 'Completo'
          : trackingStatus === 'partial'
            ? `Ativo ${input.trackingActiveCount}/${trackingTotal}`
            : 'Pendente',
      progressText: `${input.trackingActiveCount}/${trackingTotal} tag(s)`,
      ctaLabel: trackingStatus === 'pending' ? 'Configurar tags' : 'Gerenciar tags',
      order: 3,
    },
    {
      id: 'calendar',
      group: 'crescimento',
      label: 'Google Calendar',
      shortBenefit: 'Agenda reuniões e envia lembretes com link Meet no WhatsApp.',
      status: input.calendarRemindersEnabled ? 'connected' : 'pending',
      statusLabel: input.calendarRemindersEnabled ? 'Lembretes ativos' : 'Pausado',
      progressText: `${input.calendarEventsCount} reunião(ões)`,
      ctaLabel: input.calendarRemindersEnabled ? 'Gerenciar agenda' : 'Ativar agenda',
      order: 4,
    },
    {
      id: 'external_stock',
      group: 'crescimento',
      label: 'Estoque Externo',
      shortBenefit: 'Consulta disponibilidade e similares via API REST ou loja virtual.',
      status: input.externalStockEnabled ? 'connected' : 'pending',
      statusLabel: input.externalStockEnabled ? 'Conectado' : 'Inativo',
      progressText: input.externalStockEnabled ? 'Busca ao vivo' : 'Sem conexão',
      ctaLabel: input.externalStockEnabled ? 'Gerenciar estoque' : 'Conectar estoque',
      order: 5,
    },
    {
      id: 'claude_mcp',
      group: 'automacao',
      label: 'Claude via MCP',
      shortBenefit: 'Deixe o Claude Desktop/Web ler conversas e responder leads.',
      status: input.mcpEnabled ? 'connected' : 'pending',
      statusLabel: input.mcpEnabled ? 'MCP ativo' : 'Pausado',
      progressText: input.mcpEnabled ? 'Token ativo' : 'Aguardando ativação',
      ctaLabel: input.mcpEnabled ? 'Gerenciar MCP' : 'Ativar MCP',
      order: 6,
    },
    {
      id: 'external_tools',
      group: 'automacao',
      label: 'APIs HTTP Externas',
      shortBenefit: 'Conecte endpoints HTTPS do seu ERP ou sistema próprio.',
      status: input.activeExternalToolsCount > 0 ? 'connected' : 'pending',
      statusLabel:
        input.activeExternalToolsCount > 0
          ? `${input.activeExternalToolsCount} ativa(s)`
          : 'Nenhuma ativa',
      progressText: `${input.activeExternalToolsCount} endpoint(s)`,
      ctaLabel: input.activeExternalToolsCount > 0 ? 'Gerenciar APIs' : 'Adicionar API',
      order: 7,
    },
  ];

  const connectedCount = items.filter((item) => item.status === 'connected').length;
  const partialCount = items.filter((item) => item.status === 'partial').length;
  const pendingCount = items.filter((item) => item.status === 'pending').length;
  const weightedPoints = connectedCount + partialCount * 0.5;
  const readyScorePercent = Math.round((weightedPoints / items.length) * 100);
  const nextPending =
    items.find((item) => item.status !== 'connected') ?? null;

  return {
    items,
    totalCount: items.length,
    connectedCount,
    partialCount,
    pendingCount,
    readyScorePercent,
    nextPending,
  };
}
