export type IntegrationDocCategory =
  | 'mcp'
  | 'external_stock'
  | 'calendar'
  | 'external_tools';

export type IntegrationDocMethod = 'POST' | 'PATCH' | 'PUT' | 'WEBHOOK';

export type IntegrationSnippetLanguage = 'curl' | 'javascript' | 'python';

export interface IntegrationDocParameter {
  name: string;
  type: string;
  required: boolean;
  description: string;
  example: string;
}

export interface IntegrationDocResponseExample {
  status: number;
  label: string;
  description: string;
  body: Record<string, unknown>;
}

export interface IntegrationDocEntry {
  id: string;
  category: IntegrationDocCategory;
  categoryLabel: string;
  title: string;
  summary: string;
  method: IntegrationDocMethod;
  path: string;
  authType: 'mcp_bearer' | 'workspace_session' | 'outbound_webhook';
  authLabel: string;
  mcpToolName?: string;
  canLiveTest: boolean;
  liveTestHint?: string;
  parameters: IntegrationDocParameter[];
  requestPayload: Record<string, unknown>;
  responseExamples: IntegrationDocResponseExample[];
  notes: string[];
}

export interface IntegrationDocsContext {
  origin?: string;
  sampleLeadId?: string;
  sampleLeadName?: string;
  sampleLeadPhone?: string;
  companyName?: string;
  mcpToken?: string;
}

export const INTEGRATION_DOC_CATEGORIES: {
  id: 'all' | IntegrationDocCategory;
  label: string;
}[] = [
  { id: 'all', label: 'Todos' },
  { id: 'mcp', label: 'Claude MCP' },
  { id: 'external_stock', label: 'Estoque & Fornecedores' },
  { id: 'calendar', label: 'Agenda & WhatsApp' },
  { id: 'external_tools', label: 'APIs Externas' },
];

export function formatJsonPretty(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

export function parseAndValidateJsonPayload(
  rawJson: string,
):
  | { valid: true; parsed: Record<string, unknown>; formatted: string }
  | { valid: false; error: string } {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return { valid: false, error: 'Informe um objeto JSON válido para o payload.' };
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        valid: false,
        error: 'O payload precisa ser um objeto JSON (delimitado por { ... }).',
      };
    }
    const obj = parsed as Record<string, unknown>;
    return {
      valid: true,
      parsed: obj,
      formatted: JSON.stringify(obj, null, 2),
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'erro de sintaxe';
    return {
      valid: false,
      error: `JSON inválido: ${detail}`,
    };
  }
}

export function getIntegrationDocEntries(
  ctx: IntegrationDocsContext = {},
): IntegrationDocEntry[] {
  const leadId = ctx.sampleLeadId?.trim() || 'lead-001';
  const leadName = ctx.sampleLeadName?.trim() || 'Mariana Souza';
  const leadPhone = ctx.sampleLeadPhone?.trim() || '5511999998888';
  const companyName = ctx.companyName?.trim() || 'Sua Empresa';
  const todayIso = new Date().toISOString().slice(0, 10);

  return [
    {
      id: 'mcp-list-conversations',
      category: 'mcp',
      categoryLabel: 'Claude MCP',
      title: 'Listar Conversas (list_conversations)',
      summary:
        'Retorna as conversas ativas do funil do tenant, estágio comercial, status da IA (pausada/ativa) e contagem de mensagens.',
      method: 'POST',
      path: '/api/mcp/rpc',
      authType: 'mcp_bearer',
      authLabel: 'Authorization: Bearer <MCP_TOKEN>',
      mcpToolName: 'list_conversations',
      canLiveTest: true,
      liveTestHint: 'Requer servidor MCP ativo e Token MCP válido no cabeçalho Authorization.',
      parameters: [
        {
          name: 'tool',
          type: 'string',
          required: true,
          description: 'Nome da ferramenta MCP a executar.',
          example: '"list_conversations"',
        },
        {
          name: 'args',
          type: 'object',
          required: false,
          description: 'Objeto vazio para esta ferramenta.',
          example: '{}',
        },
      ],
      requestPayload: {
        tool: 'list_conversations',
        args: {},
      },
      responseExamples: [
        {
          status: 200,
          label: '200 OK',
          description: 'Lista de conversas retornada com sucesso.',
          body: {
            ok: true,
            conversations: [
              {
                id: leadId,
                name: leadName,
                phone: leadPhone,
                stage: 'Qualificação',
                aiPaused: false,
                lastInteraction: 'Hoje, 14:22',
                messagesCount: 8,
              },
            ],
          },
        },
        {
          status: 401,
          label: '401 Não autorizado',
          description: 'Header Bearer ausente ou token MCP inválido.',
          body: {
            error: 'Token MCP inválido ou ausente.',
          },
        },
        {
          status: 403,
          label: '403 MCP Pausado',
          description: 'O servidor MCP está desativado nas configurações do tenant.',
          body: {
            error: 'Integração Claude MCP está desativada para este tenant.',
          },
        },
      ],
      notes: [
        'Validação do token usa comparação em tempo constante (crypto.timingSafeEqual).',
        'Cada chamada incrementa o contador de chamadas MCP visível no cartão Claude AI via MCP.',
      ],
    },
    {
      id: 'mcp-read-messages',
      category: 'mcp',
      categoryLabel: 'Claude MCP',
      title: 'Ler Mensagens do Lead (read_messages)',
      summary:
        'Recupera até as 30 mensagens mais recentes de uma conversa específica para contexto completo no Claude ou cliente MCP.',
      method: 'POST',
      path: '/api/mcp/rpc',
      authType: 'mcp_bearer',
      authLabel: 'Authorization: Bearer <MCP_TOKEN>',
      mcpToolName: 'read_messages',
      canLiveTest: true,
      liveTestHint: 'Substitua args.leadId pelo ID retornado em list_conversations.',
      parameters: [
        {
          name: 'tool',
          type: 'string',
          required: true,
          description: 'Identificador fixo da ferramenta.',
          example: '"read_messages"',
        },
        {
          name: 'args.leadId',
          type: 'string',
          required: true,
          description: 'ID da conversa/lead no workspace ativo.',
          example: `"${leadId}"`,
        },
      ],
      requestPayload: {
        tool: 'read_messages',
        args: {
          leadId,
        },
      },
      responseExamples: [
        {
          status: 200,
          label: '200 OK',
          description: 'Histórico das últimas 30 mensagens da conversa.',
          body: {
            ok: true,
            leadId,
            name: leadName,
            messages: [
              {
                id: 'msg-101',
                sender: 'cliente',
                text: 'Olá, gostaria de saber o prazo de entrega e condições no Pix.',
                timestamp: '14:18',
                mediaType: 'text',
              },
              {
                id: 'msg-102',
                sender: 'ia',
                text: 'Olá! Temos pronta entrega com 5% de desconto no Pix. Posso reservar para você?',
                timestamp: '14:19',
                mediaType: 'text',
              },
            ],
          },
        },
        {
          status: 404,
          label: '404 Não encontrada',
          description: 'O leadId informado não existe no tenant ativo.',
          body: {
            error: 'Conversa não encontrada.',
          },
        },
      ],
      notes: [
        'As mensagens são retornadas em ordem cronológica (slice das últimas 30 interações).',
      ],
    },
    {
      id: 'mcp-send-reply',
      category: 'mcp',
      categoryLabel: 'Claude MCP',
      title: 'Enviar Resposta no Chat (send_reply)',
      summary:
        'Publica uma resposta assinada por "Claude MCP" diretamente na conversa do lead selecionado.',
      method: 'POST',
      path: '/api/mcp/rpc',
      authType: 'mcp_bearer',
      authLabel: 'Authorization: Bearer <MCP_TOKEN>',
      mcpToolName: 'send_reply',
      canLiveTest: true,
      liveTestHint: 'Registra a mensagem imediatamente na conversa do lead indicado.',
      parameters: [
        {
          name: 'tool',
          type: 'string',
          required: true,
          description: 'Identificador fixo da ferramenta.',
          example: '"send_reply"',
        },
        {
          name: 'args.leadId',
          type: 'string',
          required: true,
          description: 'ID do lead que receberá a resposta.',
          example: `"${leadId}"`,
        },
        {
          name: 'args.text',
          type: 'string',
          required: true,
          description: 'Texto da mensagem a enviar (não pode ser vazio).',
          example: '"Olá! Preparei sua proposta com desconto especial no Pix."',
        },
      ],
      requestPayload: {
        tool: 'send_reply',
        args: {
          leadId,
          text: `Olá ${leadName}! Separei as opções atualizadas da ${companyName}. Posso enviar o link do Pix agora?`,
        },
      },
      responseExamples: [
        {
          status: 200,
          label: '200 OK',
          description: 'Mensagem registrada e disparada para a conversa.',
          body: {
            ok: true,
            leadId,
            sent: true,
          },
        },
        {
          status: 400,
          label: '400 Inválido',
          description: 'leadId inexistente ou campo text vazio.',
          body: {
            error: 'Informe leadId e text válidos.',
          },
        },
      ],
      notes: [
        'A autoria da mensagem fica registrada como "Claude MCP" no histórico para auditoria da equipe.',
      ],
    },
    {
      id: 'mcp-toggle-ai-pause',
      category: 'mcp',
      categoryLabel: 'Claude MCP',
      title: 'Pausar ou Reativar IA (toggle_ai_pause)',
      summary:
        'Alterna o controle automático da IA em uma conversa específica para transbordo humano ou retomada automática.',
      method: 'POST',
      path: '/api/mcp/rpc',
      authType: 'mcp_bearer',
      authLabel: 'Authorization: Bearer <MCP_TOKEN>',
      mcpToolName: 'toggle_ai_pause',
      canLiveTest: true,
      liveTestHint: 'Use paused: true para pausar a IA ou paused: false para reativar.',
      parameters: [
        {
          name: 'tool',
          type: 'string',
          required: true,
          description: 'Identificador fixo da ferramenta.',
          example: '"toggle_ai_pause"',
        },
        {
          name: 'args.leadId',
          type: 'string',
          required: true,
          description: 'ID do lead alvo.',
          example: `"${leadId}"`,
        },
        {
          name: 'args.paused',
          type: 'boolean',
          required: true,
          description: 'true pausa a resposta automática; false reativa a IA.',
          example: 'true',
        },
      ],
      requestPayload: {
        tool: 'toggle_ai_pause',
        args: {
          leadId,
          paused: true,
        },
      },
      responseExamples: [
        {
          status: 200,
          label: '200 OK',
          description: 'Estado da IA atualizado para a conversa.',
          body: {
            ok: true,
            leadId,
            aiPaused: true,
          },
        },
        {
          status: 404,
          label: '404 Não encontrada',
          description: 'Conversa não encontrada no tenant.',
          body: {
            error: 'Conversa não encontrada.',
          },
        },
      ],
      notes: [
        'Útil quando o operador no Claude assume manualmente uma negociação complexa.',
      ],
    },
    {
      id: 'mcp-update-agent-prompt',
      category: 'mcp',
      categoryLabel: 'Claude MCP',
      title: 'Atualizar Prompt do Agente (update_agent_prompt)',
      summary:
        'Atualiza as instruções principais (systemPrompt) do agente ativo diretamente via protocolo MCP.',
      method: 'POST',
      path: '/api/mcp/rpc',
      authType: 'mcp_bearer',
      authLabel: 'Authorization: Bearer <MCP_TOKEN>',
      mcpToolName: 'update_agent_prompt',
      canLiveTest: true,
      liveTestHint: 'Aceita entre 10 e 4.000 caracteres.',
      parameters: [
        {
          name: 'tool',
          type: 'string',
          required: true,
          description: 'Identificador fixo da ferramenta.',
          example: '"update_agent_prompt"',
        },
        {
          name: 'args.systemPrompt',
          type: 'string',
          required: true,
          description: 'Novo prompt principal do agente (mínimo 10, máximo 4.000 caracteres).',
          example: '"Você é consultor comercial..."',
        },
      ],
      requestPayload: {
        tool: 'update_agent_prompt',
        args: {
          systemPrompt: `Você é o consultor especialista da ${companyName}. Responda em português de forma objetiva, confirme a necessidade do cliente e conduza para o fechamento no Pix ou agendamento.`,
        },
      },
      responseExamples: [
        {
          status: 200,
          label: '200 OK',
          description: 'System prompt salvo no workspace ativo.',
          body: {
            ok: true,
            updated: true,
          },
        },
        {
          status: 400,
          label: '400 Prompt curto',
          description: 'Menos de 10 caracteres informados.',
          body: {
            error: 'Prompt muito curto.',
          },
        },
      ],
      notes: [
        'Textos acima de 4.000 caracteres são truncados automaticamente no servidor.',
      ],
    },
    {
      id: 'stock-lookup',
      category: 'external_stock',
      categoryLabel: 'Estoque & Fornecedores',
      title: 'Consultar Estoque & Similares',
      summary:
        'Consulta disponibilidade por SKU ou nome na API REST externa, na varredura Axios da loja virtual ou no catálogo local de fallback.',
      method: 'POST',
      path: '/api/integrations/external-stock/lookup',
      authType: 'workspace_session',
      authLabel: 'Sessão Autenticada (Cookie / Bearer)',
      canLiveTest: true,
      liveTestHint: 'Modo seguro de leitura — testa instantaneamente com seu catálogo/conector atual.',
      parameters: [
        {
          name: 'query',
          type: 'string',
          required: true,
          description: 'SKU ou nome do produto a consultar (2 a 160 caracteres).',
          example: '"Fone Bluetooth"',
        },
        {
          name: 'quantity',
          type: 'number',
          required: false,
          description: 'Quantidade desejada para validar disponibilidade (1 a 999).',
          example: '2',
        },
        {
          name: 'mode',
          type: 'string (enum)',
          required: false,
          description:
            'Estratégia de consulta: "auto" (padrão), "live", "storefront_axios" ou "catalog_fallback".',
          example: '"auto"',
        },
        {
          name: 'storefrontUrl',
          type: 'string',
          required: false,
          description: 'URL HTTPS opcional da loja virtual para varredura pontual.',
          example: '"https://loja.exemplo.com.br"',
        },
      ],
      requestPayload: {
        query: 'Produto',
        quantity: 1,
        mode: 'auto',
      },
      responseExamples: [
        {
          status: 200,
          label: '200 OK',
          description: 'Resultado da consulta com item exato, similares e sugestão de resposta.',
          body: {
            result: {
              query: 'Produto',
              requestedQuantity: 1,
              source: 'catalog_fallback',
              availability: 'em_estoque',
              latencyMs: 14,
              matchedItem: {
                sku: 'SKU-100',
                name: 'Produto Destaque',
                stockQty: 12,
                unitPriceBRL: 249.9,
              },
              similars: [],
              suggestedCustomerReply:
                'Temos Produto Destaque disponível em pronta entrega por R$ 249,90.',
            },
          },
        },
        {
          status: 400,
          label: '400 Query inválida',
          description: 'Termo de busca ausente ou fora do intervalo de 2 a 160 caracteres.',
          body: {
            error:
              'Informe o SKU ou nome do produto (entre 2 e 160 caracteres) para consultar o estoque.',
          },
        },
      ],
      notes: [
        'No modo "auto", o servidor tenta primeiro a API REST configurada, depois a loja virtual via Axios e por fim o catálogo local.',
      ],
    },
    {
      id: 'stock-backorder-create',
      category: 'external_stock',
      categoryLabel: 'Estoque & Fornecedores',
      title: 'Abrir Solicitação Sob Encomenda',
      summary:
        'Cria uma cotação sob encomenda vinculada a um cliente, aplica regra de alçada gerencial e dispara o webhook do fornecedor se configurado.',
      method: 'POST',
      path: '/api/integrations/external-stock/backorders',
      authType: 'workspace_session',
      authLabel: 'Sessão Autenticada (Cookie / Bearer)',
      canLiveTest: false,
      liveTestHint: 'Use o cartão Estoque Externo para criar e aprovar solicitações sob encomenda.',
      parameters: [
        {
          name: 'sku',
          type: 'string',
          required: true,
          description: 'Código SKU do item solicitado (até 60 caracteres).',
          example: '"SKU-SOB-01"',
        },
        {
          name: 'productName',
          type: 'string',
          required: true,
          description: 'Nome descritivo do produto (até 140 caracteres).',
          example: '"Kit Solar 5kWp"',
        },
        {
          name: 'customerName',
          type: 'string',
          required: false,
          description: 'Nome do cliente interessado.',
          example: `"${leadName}"`,
        },
        {
          name: 'customerPhone',
          type: 'string',
          required: false,
          description: 'WhatsApp do cliente (apenas dígitos).',
          example: `"${leadPhone}"`,
        },
        {
          name: 'quantity',
          type: 'number',
          required: false,
          description: 'Quantidade desejada (1 a 999).',
          example: '2',
        },
        {
          name: 'estimatedUnitPriceBRL',
          type: 'number',
          required: false,
          description: 'Preço unitário estimado em reais (R$).',
          example: '480.0',
        },
        {
          name: 'supplierEtaDays',
          type: 'number',
          required: false,
          description: 'Prazo estimado do fornecedor em dias (1 a 60).',
          example: '5',
        },
      ],
      requestPayload: {
        sku: 'SKU-SOB-01',
        productName: 'Modelo Exclusivo Sob Encomenda',
        customerName: leadName,
        customerPhone: leadPhone,
        quantity: 2,
        estimatedUnitPriceBRL: 480,
        supplierEtaDays: 5,
      },
      responseExamples: [
        {
          status: 201,
          label: '201 Criado',
          description: 'Cotação aberta e webhook do fornecedor acionado (se configurado).',
          body: {
            backorder: {
              id: 'bo-1765848000000-412',
              sku: 'SKU-SOB-01',
              productName: 'Modelo Exclusivo Sob Encomenda',
              quantity: 2,
              estimatedUnitPriceBRL: 480,
              requiresManagerApproval: true,
              status: 'aguardando_fornecedor',
            },
            webhookDelivery: {
              delivered: true,
              status: 200,
              message: 'Cotação disparada via Axios para o fornecedor (HTTP 200).',
            },
          },
        },
        {
          status: 400,
          label: '400 Campos obrigatórios',
          description: 'SKU ou nome do produto não informados.',
          body: {
            error: 'Informe SKU e nome do produto para abrir cotação sob encomenda.',
          },
        },
      ],
      notes: [
        'Para aprovar ou rejeitar uma cotação existente, envie PATCH /api/integrations/external-stock/backorders/:id com action: "approve_supplier" | "approve_manager" | "reject" | "mark_notified".',
      ],
    },
    {
      id: 'stock-supplier-webhook',
      category: 'external_stock',
      categoryLabel: 'Estoque & Fornecedores',
      title: 'Webhook de Saída — Cotação de Fornecedor',
      summary:
        'Payload HTTPS POST enviado automaticamente pelo ZapSaaSPro ao endpoint do fornecedor sempre que uma nova solicitação sob encomenda é aberta.',
      method: 'WEBHOOK',
      path: 'https://api.seu-fornecedor.com.br/webhooks/cotacoes',
      authType: 'outbound_webhook',
      authLabel: 'POST JSON enviado pelo ZapSaaSPro (HTTPS público)',
      canLiveTest: false,
      liveTestHint: 'Este payload é enviado pelo servidor ZapSaaSPro ao webhook configurado no fornecedor.',
      parameters: [
        {
          name: 'event',
          type: 'string',
          required: true,
          description: 'Tipo do evento disparado.',
          example: '"backorder.quote_requested"',
        },
        {
          name: 'requestId',
          type: 'string',
          required: true,
          description: 'ID único da cotação sob encomenda.',
          example: '"bo-1765848000000-412"',
        },
        {
          name: 'sku',
          type: 'string',
          required: true,
          description: 'SKU do produto solicitado.',
          example: '"SKU-SOB-01"',
        },
        {
          name: 'quantity',
          type: 'number',
          required: true,
          description: 'Quantidade solicitada para cotação.',
          example: '2',
        },
        {
          name: 'estimatedUnitPriceBRL',
          type: 'number',
          required: true,
          description: 'Valor unitário de referência em reais.',
          example: '480',
        },
        {
          name: 'requiresManagerApproval',
          type: 'boolean',
          required: true,
          description: 'Indica se o valor total exige alçada gerencial.',
          example: 'true',
        },
      ],
      requestPayload: {
        event: 'backorder.quote_requested',
        companyName,
        requestId: 'bo-1765848000000-412',
        sku: 'SKU-SOB-01',
        productName: 'Modelo Exclusivo Sob Encomenda',
        quantity: 2,
        estimatedUnitPriceBRL: 480,
        supplierName: 'Fornecedor Principal',
        requiresManagerApproval: true,
        createdAt: new Date().toISOString(),
      },
      responseExamples: [
        {
          status: 200,
          label: '200 Esperado do Fornecedor',
          description: 'Retorne HTTP 2xx em até 8 segundos para confirmar o recebimento.',
          body: {
            received: true,
            supplierQuoteId: 'QT-9021',
          },
        },
      ],
      notes: [
        'O servidor aplica proteção anti-SSRF (bloqueia IPs privados/localhost) e timeout máximo de 8 segundos.',
        'Retorne qualquer status HTTP 2xx para que a entrega seja marcada como confirmada.',
      ],
    },
    {
      id: 'calendar-create-event',
      category: 'calendar',
      categoryLabel: 'Agenda & WhatsApp',
      title: 'Agendar Reunião & Lembrete WhatsApp',
      summary:
        'Cria uma reunião na agenda do tenant vinculada ao WhatsApp do cliente, pronta para disparo automático de lembrete com link do Google Meet.',
      method: 'POST',
      path: '/api/platform/calendar/events',
      authType: 'workspace_session',
      authLabel: 'Sessão Autenticada (Cookie / Bearer)',
      canLiveTest: false,
      liveTestHint: 'Para disparar o lembrete após criar, envie POST /api/platform/calendar/events/:id/remind.',
      parameters: [
        {
          name: 'customerName',
          type: 'string',
          required: true,
          description: 'Nome completo do cliente (mínimo 2 caracteres).',
          example: `"${leadName}"`,
        },
        {
          name: 'customerPhone',
          type: 'string',
          required: true,
          description: 'Número de WhatsApp com DDI/DDD (mínimo 8 caracteres).',
          example: `"${leadPhone}"`,
        },
        {
          name: 'dateIso',
          type: 'string',
          required: true,
          description: 'Data do compromisso no formato YYYY-MM-DD.',
          example: `"${todayIso}"`,
        },
        {
          name: 'timeSlot',
          type: 'string',
          required: true,
          description: 'Horário do compromisso no formato HH:MM.',
          example: '"15:30"',
        },
        {
          name: 'title',
          type: 'string',
          required: false,
          description: 'Título personalizado (usa o padrão da agenda se omitido).',
          example: '"Apresentação Comercial"',
        },
        {
          name: 'meetingLink',
          type: 'string',
          required: false,
          description: 'URL HTTPS da sala (ex: Google Meet).',
          example: '"https://meet.google.com/zap-reuniao"',
        },
      ],
      requestPayload: {
        customerName: leadName,
        customerPhone: leadPhone,
        customerEmail: 'cliente@exemplo.com.br',
        title: `Reunião Comercial · ${companyName}`,
        dateIso: todayIso,
        timeSlot: '15:30',
        meetingLink: 'https://meet.google.com/zap-reuniao',
      },
      responseExamples: [
        {
          status: 201,
          label: '201 Agendada',
          description: 'Evento criado e sincronizado com o painel de reuniões.',
          body: {
            event: {
              id: 'cal-1765848000000',
              customerName: leadName,
              customerPhone: leadPhone,
              title: `Reunião Comercial · ${companyName}`,
              dateIso: todayIso,
              timeSlot: '15:30',
              meetingLink: 'https://meet.google.com/zap-reuniao',
              status: 'agendada',
            },
          },
        },
        {
          status: 400,
          label: '400 Dados incompletos',
          description: 'Campos obrigatórios ausentes ou curtos demais.',
          body: {
            error: 'Informe nome, WhatsApp, data e horário da reunião.',
          },
        },
      ],
      notes: [
        'Após criar o evento, acione POST /api/platform/calendar/events/{id}/remind para enviar o lembrete imediato no WhatsApp.',
      ],
    },
    {
      id: 'external-tools-register',
      category: 'external_tools',
      categoryLabel: 'APIs Externas',
      title: 'Registrar Ferramentas HTTP Externas',
      summary:
        'Cadastra endpoints HTTPS do seu ERP, CRM ou sistema próprio na configuração do agente via PATCH /api/platform/config.',
      method: 'PATCH',
      path: '/api/platform/config',
      authType: 'workspace_session',
      authLabel: 'Sessão Autenticada (Cookie / Bearer)',
      canLiveTest: false,
      liveTestHint: 'Aceita até 20 ferramentas HTTPS públicas por tenant.',
      parameters: [
        {
          name: 'externalTools',
          type: 'ExternalToolIntegration[]',
          required: true,
          description: 'Lista de ferramentas HTTPS disponíveis para o agente consultar.',
          example: '[{ id, name, description, method, url, enabled }]',
        },
        {
          name: 'externalTools[].method',
          type: '"GET" | "POST"',
          required: true,
          description: 'Verbo HTTP usado ao consultar seu endpoint.',
          example: '"POST"',
        },
        {
          name: 'externalTools[].url',
          type: 'string',
          required: true,
          description: 'URL HTTPS pública (endereços privados/localhost são bloqueados).',
          example: '"https://api.suaempresa.com.br/pedidos/status"',
        },
      ],
      requestPayload: {
        externalTools: [
          {
            id: 'tool_erp_pedidos',
            name: 'Consultar Status de Pedido ERP',
            description:
              'Acionar quando o cliente informar número do pedido ou CPF para saber status de entrega e rastreio.',
            method: 'POST',
            url: 'https://api.suaempresa.com.br/v1/pedidos/status',
            enabled: true,
          },
        ],
      },
      responseExamples: [
        {
          status: 200,
          label: '200 Atualizado',
          description: 'Lista de ferramentas persistida para o agente ativo.',
          body: {
            platformConfig: {
              externalTools: [
                {
                  id: 'tool_erp_pedidos',
                  name: 'Consultar Status de Pedido ERP',
                  method: 'POST',
                  url: 'https://api.suaempresa.com.br/v1/pedidos/status',
                  enabled: true,
                },
              ],
            },
          },
        },
        {
          status: 400,
          label: '400 URL bloqueada',
          description: 'URL sem HTTPS ou apontando para rede interna.',
          body: {
            error: 'Informe uma URL HTTPS pública válida para a ferramenta externa.',
          },
        },
      ],
      notes: [
        'Seu endpoint deve responder JSON enxuto (ex: { "status": "em_transporte", "codigoRastreio": "BR123456" }) para que o agente responda em linguagem natural.',
      ],
    },
  ];
}

export function filterIntegrationDocs(
  entries: IntegrationDocEntry[],
  category: 'all' | IntegrationDocCategory,
  searchQuery: string,
): IntegrationDocEntry[] {
  const normalizedQuery = searchQuery
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  return entries.filter((entry) => {
    if (category !== 'all' && entry.category !== category) {
      return false;
    }
    if (!normalizedQuery) return true;
    const haystack = [
      entry.title,
      entry.summary,
      entry.path,
      entry.categoryLabel,
      entry.mcpToolName ?? '',
      ...entry.parameters.map((p) => `${p.name} ${p.description}`),
    ]
      .join(' ')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return haystack.includes(normalizedQuery);
  });
}

export function buildIntegrationCodeSnippet(
  entry: IntegrationDocEntry,
  language: IntegrationSnippetLanguage,
  options: {
    origin: string;
    payloadJson: string;
    token?: string;
  },
): string {
  const cleanOrigin = options.origin.replace(/\/+$/, '');
  const fullUrl = entry.path.startsWith('http') ? entry.path : `${cleanOrigin}${entry.path}`;
  const httpMethod = entry.method === 'WEBHOOK' ? 'POST' : entry.method;
  const authToken =
    options.token?.trim() ||
    (entry.authType === 'mcp_bearer' ? 'SEU_TOKEN_MCP_AQUI' : 'SEU_TOKEN_SESSAO');

  const safePayload = options.payloadJson.trim() || formatJsonPretty(entry.requestPayload);

  if (language === 'curl') {
    const authLine =
      entry.authType === 'outbound_webhook'
        ? ''
        : `  -H "Authorization: Bearer ${authToken}" \\\n`;
    const escapedSingle = safePayload.replace(/'/g, `'\\''`);
    return `curl -X ${httpMethod} "${fullUrl}" \\\n  -H "Content-Type: application/json" \\\n${authLine}  -d '${escapedSingle}'`;
  }

  if (language === 'javascript') {
    if (entry.authType === 'outbound_webhook') {
      return `// Exemplo de receptor Express no servidor do fornecedor\napp.post('/webhooks/cotacoes', (req, res) => {\n  const payload = req.body;\n  if (payload.event === 'backorder.quote_requested') {\n    console.log('Nova cotação:', payload.requestId, payload.sku, payload.quantity);\n  }\n  res.status(200).json({ received: true });\n});`;
    }
    return `const response = await fetch('${fullUrl}', {\n  method: '${httpMethod}',\n  headers: {\n    'Content-Type': 'application/json',\n    Authorization: 'Bearer ${authToken}',\n  },\n  body: JSON.stringify(${safePayload}),\n});\n\nconst data = await response.json();\nconsole.log(response.status, data);`;
  }

  // python
  if (entry.authType === 'outbound_webhook') {
    return `# Exemplo de receptor FastAPI no servidor do fornecedor\nfrom fastapi import FastAPI, Request\n\napp = FastAPI()\n\n@app.post("/webhooks/cotacoes")\nasync def receber_cotacao(request: Request):\n    payload = await request.json()\n    print("Nova cotação:", payload.get("requestId"), payload.get("sku"))\n    return {"received": True}`;
  }

  return `import json\nimport requests\n\nurl = "${fullUrl}"\nheaders = {\n    "Content-Type": "application/json",\n    "Authorization": "Bearer ${authToken}",\n}\npayload = json.loads("""${safePayload}""")\n\nres = requests.request("${httpMethod}", url, headers=headers, json=payload, timeout=15)\nprint(res.status_code, res.json())`;
}
