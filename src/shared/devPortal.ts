/**
 * Developer Portal, Architecture Documentation, Connections & Add-on SDK Engine.
 * Pure shared domain module — zero Node-only or DOM-only dependencies so both
 * backend Express routes and React UI consume the exact same source of truth.
 */

export type DevEnvironmentMode = 'sandbox' | 'staging' | 'production';

export type DevTokenScope =
  | 'leads:read'
  | 'leads:write'
  | 'messages:send'
  | 'mascot:train'
  | 'catalog:read'
  | 'invoices:read'
  | 'webhooks:manage'
  | 'mcp:invoke'
  | 'addons:manage';

export type AddonExtensionPoint =
  | 'whatsapp_inbound_hook'
  | 'mascot_rag_provider'
  | 'mcp_tool'
  | 'crm_event_webhook'
  | 'checkout_pix_provider'
  | 'erp_stock_connector';

export type DevApiDomain =
  | 'leads_chat'
  | 'mascot_ai'
  | 'catalog_stock'
  | 'invoices_pix'
  | 'automation_mcp'
  | 'dev_addons';

export type CodeSnippetLanguage = 'curl' | 'typescript' | 'python';

export interface DevEnvironmentSettings {
  mode: DevEnvironmentMode;
  publicBaseUrl: string;
  apiVersion: string;
  webhookSignatureHeader: string;
  defaultTimeoutMs: number;
  maxWebhookRetries: number;
  enableCustomAddons: boolean;
  enableMcpToolInjection: boolean;
  enableSandboxSimulation: boolean;
  enableVerboseEventPayloads: boolean;
  strictManifestValidation: boolean;
  updatedAt: string;
}

export interface DevApiTokenSummary {
  id: string;
  name: string;
  prefix: string;
  scopes: DevTokenScope[];
  environment: DevEnvironmentMode;
  createdAt: string;
  lastUsedAt?: string;
}

export interface DevAddonTestResult {
  testedAt: string;
  ok: boolean;
  statusCode: number;
  latencyMs: number;
  message: string;
  responsePreview?: string;
}

export interface DevAddonRecord {
  id: string;
  slug: string;
  name: string;
  version: string;
  description: string;
  author: string;
  extensionPoint: AddonExtensionPoint;
  endpointUrl: string;
  subscribedEvents: string[];
  timeoutMs: number;
  enabled: boolean;
  hasSigningSecret: boolean;
  signingSecretMasked: string;
  configSchemaJson: string;
  createdAt: string;
  updatedAt: string;
  lastTest?: DevAddonTestResult;
}

export interface DevAddonInput {
  slug: string;
  name: string;
  version?: string;
  description: string;
  author?: string;
  extensionPoint: AddonExtensionPoint;
  endpointUrl: string;
  subscribedEvents?: string[];
  timeoutMs?: number;
  enabled?: boolean;
  configSchemaJson?: string;
}

export interface DevAddonValidationResult {
  ok: boolean;
  errors: string[];
  normalized?: {
    slug: string;
    name: string;
    version: string;
    description: string;
    author: string;
    extensionPoint: AddonExtensionPoint;
    endpointUrl: string;
    subscribedEvents: string[];
    timeoutMs: number;
    enabled: boolean;
    configSchemaJson: string;
  };
}

export interface DevRuntimeDiagnostics {
  nodeVersion: string;
  platform: string;
  activeTenantId: string;
  activeTenantSlug: string;
  activeCompanyName: string;
  registeredEndpointsCount: number;
  mcpEndpointPath: string;
  openApiSpecPath: string;
  integrationsConfigured: {
    geminiApiKey: boolean;
    firebaseWebConfig: boolean;
    whatsappConnected: boolean;
    mcpEnabled: boolean;
    externalStockConfigured: boolean;
    pixWebhookConfigured: boolean;
  };
}

export interface DevPortalStatePayload {
  settings: DevEnvironmentSettings;
  tokens: DevApiTokenSummary[];
  addons: DevAddonRecord[];
  diagnostics: DevRuntimeDiagnostics;
}

export interface DevApiEndpointDoc {
  id: string;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  domain: DevApiDomain;
  title: string;
  summary: string;
  auth: 'tenant_session_or_token' | 'super_admin' | 'hmac_webhook' | 'mcp_bearer' | 'public';
  safeLiveTest?: boolean;
  requestBodyExample?: Record<string, unknown>;
  responseExample: Record<string, unknown>;
  notes?: string;
}

export interface DevConnectionGuide {
  id: string;
  title: string;
  category: 'protocolo' | 'mensageria' | 'pagamentos' | 'erp_crm' | 'infra';
  summary: string;
  endpoint: string;
  authScheme: string;
  steps: string[];
  snippetTitle: string;
  snippetLang: string;
  snippetCode: string;
}

export interface DevAddonBlueprint {
  id: string;
  slug: string;
  name: string;
  version: string;
  category: string;
  description: string;
  extensionPoint: AddonExtensionPoint;
  defaultEndpointUrl: string;
  subscribedEvents: string[];
  configSchemaJson: string;
  highlights: string[];
}

export interface DevImplementationStep {
  number: string;
  title: string;
  targetPath: string;
  summary: string;
  codeExample: string;
}

export interface DevEnvVarDoc {
  key: string;
  scope: 'server' | 'client_public';
  required: boolean;
  description: string;
  example: string;
}

export const DEV_TOKEN_SCOPE_CATALOG: Array<{
  scope: DevTokenScope;
  label: string;
  description: string;
}> = [
  { scope: 'leads:read', label: 'Ler Leads & CRM', description: 'Consultar funil, histórico de conversas e notas.' },
  { scope: 'leads:write', label: 'Criar / Mover Leads', description: 'Criar leads via integração externa e atualizar etapas.' },
  { scope: 'messages:send', label: 'Enviar Mensagens', description: 'Disparar mensagens e acionar o copiloto de IA.' },
  { scope: 'mascot:train', label: 'Treinar Mascote IA', description: 'Enviar livros, textos, comandos e objeções via API.' },
  { scope: 'catalog:read', label: 'Ler Catálogo & Estoque', description: 'Consultar produtos, SKUs e disponibilidade.' },
  { scope: 'invoices:read', label: 'Faturas & PIX', description: 'Consultar cobranças, status PIX e comprovantes.' },
  { scope: 'webhooks:manage', label: 'Gerenciar Webhooks', description: 'Cadastrar e testar endpoints de eventos.' },
  { scope: 'mcp:invoke', label: 'Invocar MCP JSON-RPC', description: 'Executar ferramentas do servidor MCP.' },
  { scope: 'addons:manage', label: 'Gerenciar Add-ons', description: 'Registrar, ativar e testar extensões customizadas.' },
];

export const ADDON_EXTENSION_POINT_CATALOG: Record<
  AddonExtensionPoint,
  {
    label: string;
    shortLabel: string;
    description: string;
    triggerDescription: string;
    responseContract: string;
  }
> = {
  whatsapp_inbound_hook: {
    label: 'Hook de Mensagem WhatsApp (Inbound)',
    shortLabel: 'WhatsApp Hook',
    description: 'Recebe a mensagem do lead antes da IA responder para enriquecer contexto ou rotear atendimento.',
    triggerDescription: 'Disparado quando chega mensagem em POST /api/leads/:id/messages ou sessão Baileys.',
    responseContract: '{ "contextNote": "Cliente VIP com 3 pedidos", "tags": ["vip"], "bypassAi": false }',
  },
  mascot_rag_provider: {
    label: 'Provedor RAG do Cérebro do Mascote',
    shortLabel: 'Mascote RAG',
    description: 'Fornece trechos dinâmicos (ex.: base própria, banco externo, preços em tempo real) para o Mascote Closer.',
    triggerDescription: 'Consultado durante a montagem do prompt comercial em buildMascotSalesBrainPromptBlock.',
    responseContract: '{ "passages": [{ "title": "Tabela Dinâmica", "excerpt": "Desconto de 8% no PIX hoje" }] }',
  },
  mcp_tool: {
    label: 'Ferramenta MCP (JSON-RPC 2.0)',
    shortLabel: 'Tool MCP',
    description: 'Registra uma nova ferramenta executável por Claude Desktop, Cursor, agentes internos ou pipelines.',
    triggerDescription: 'Exposta via POST /api/mcp/rpc (methods: tools/list e tools/call).',
    responseContract: '{ "content": [{ "type": "text", "text": "Pedido #9042 entregue hoje às 14h" }] }',
  },
  crm_event_webhook: {
    label: 'Assinante de Eventos CRM & PIX',
    shortLabel: 'CRM Webhook',
    description: 'Recebe eventos assinados com HMAC-SHA256 quando leads mudam de etapa ou faturas PIX são pagas.',
    triggerDescription: 'Disparado por lead.created, lead.stage_changed, invoice.paid e appointment.booked.',
    responseContract: '{ "received": true, "externalId": "hubspot_8831" }',
  },
  checkout_pix_provider: {
    label: 'Provedor Customizado de PIX / Checkout',
    shortLabel: 'Gateway PIX',
    description: 'Conecta um adquirente ou banco próprio para emitir cobranças PIX e confirmar liquidação.',
    triggerDescription: 'Chamado ao gerar nova fatura ou conciliar callback em /api/pix/webhook/:tenantSlug.',
    responseContract: '{ "txid": "PIX9981", "copyPaste": "000201...", "expiresAt": "2026-12-31T23:59:59Z" }',
  },
  erp_stock_connector: {
    label: 'Conector de Estoque / ERP Externo',
    shortLabel: 'ERP Estoque',
    description: 'Consulta disponibilidade, grade, depósito e preço atualizado por SKU ou termo do cliente.',
    triggerDescription: 'Acionado pelo módulo de Estoque Externo e busca visual de produtos.',
    responseContract: '{ "sku": "JAQ-01", "inStock": true, "quantity": 14, "priceBRL": 289.9 }',
  },
};

export const DEV_ADDON_BLUEPRINTS: DevAddonBlueprint[] = [
  {
    id: 'bp_erp_bling_tiny',
    slug: 'erp-estoque-bling-tiny',
    name: 'Conector ERP Estoque (Bling / Tiny / Omie)',
    version: '1.0.0',
    category: 'ERP & Estoque',
    description: 'Consulta estoque por SKU em tempo real e devolve saldo, depósito e preço para o bot responder sem erro.',
    extensionPoint: 'erp_stock_connector',
    defaultEndpointUrl: 'https://api.suaempresa.com.br/addons/erp-stock',
    subscribedEvents: ['catalog.stock_lookup', 'backorder.requested'],
    configSchemaJson: JSON.stringify(
      {
        erpProvider: 'bling_v3',
        warehouseCode: 'PRINCIPAL',
        cacheTtlSeconds: 60,
      },
      null,
      2,
    ),
    highlights: ['Consulta SKU em < 800ms', 'Retorno padronizado de grade e estoque', 'Suporte a encomenda assistida'],
  },
  {
    id: 'bp_crm_sync',
    slug: 'crm-sync-rd-hubspot',
    name: 'Sincronizador CRM (RD Station / HubSpot / Pipedrive)',
    version: '1.0.0',
    category: 'CRM & Funil',
    description: 'Replica automaticamente novos leads, mudanças de etapa e vendas PIX pagas no seu CRM externo.',
    extensionPoint: 'crm_event_webhook',
    defaultEndpointUrl: 'https://api.suaempresa.com.br/addons/crm-sync',
    subscribedEvents: ['lead.created', 'lead.stage_changed', 'invoice.paid'],
    configSchemaJson: JSON.stringify(
      {
        pipelineId: 'default',
        createDealOnStage: 'proposta',
        syncTags: true,
      },
      null,
      2,
    ),
    highlights: ['Assinatura HMAC-SHA256 verificável', 'Idempotência via eventId', 'Retry exponencial automático'],
  },
  {
    id: 'bp_n8n_make_hub',
    slug: 'automacao-n8n-make',
    name: 'Ponte de Automação (n8n / Make / Activepieces)',
    version: '1.0.0',
    category: 'Automações',
    description: 'Dispara fluxos externos no n8n ou Make a partir de eventos do WhatsApp, Mascote ou faturas.',
    extensionPoint: 'crm_event_webhook',
    defaultEndpointUrl: 'https://n8n.suaempresa.com.br/webhook/zapsaas-events',
    subscribedEvents: ['lead.created', 'message.received', 'invoice.paid', 'mascot.closing_signal'],
    configSchemaJson: JSON.stringify(
      {
        workflowName: 'Pos-Venda-Automatico',
        includeTranscript: true,
      },
      null,
      2,
    ),
    highlights: ['Payload JSON limpo pronto p/ n8n', 'Header HMAC anti-forja', 'Teste de ping em 1 clique'],
  },
  {
    id: 'bp_mcp_order_lookup',
    slug: 'mcp-consulta-pedidos',
    name: 'Ferramenta MCP — Consulta de Pedido & Rastreio',
    version: '1.0.0',
    category: 'MCP & Agentes',
    description: 'Expõe a tool consultar_pedido no protocolo MCP para que o mascote informe rastreio e status de entrega.',
    extensionPoint: 'mcp_tool',
    defaultEndpointUrl: 'https://api.suaempresa.com.br/addons/mcp/orders',
    subscribedEvents: ['mcp.tool.invoke'],
    configSchemaJson: JSON.stringify(
      {
        toolName: 'consultar_pedido',
        requiredArgs: ['cpf_ou_numero_pedido'],
      },
      null,
      2,
    ),
    highlights: ['Compatível com JSON-RPC 2.0', 'Schema validado de entrada', 'Respostas curtas p/ WhatsApp'],
  },
  {
    id: 'bp_mascot_dynamic_rag',
    slug: 'mascot-rag-tabela-dinamica',
    name: 'RAG Dinâmico para o Mascote Closer',
    version: '1.0.0',
    category: 'IA & Vendas',
    description: 'Injeta promoções do dia, disponibilidade de agenda e tabela atualizada direto na resposta do Mascote.',
    extensionPoint: 'mascot_rag_provider',
    defaultEndpointUrl: 'https://api.suaempresa.com.br/addons/mascot-rag',
    subscribedEvents: ['mascot.context_query'],
    configSchemaJson: JSON.stringify(
      {
        maxPassages: 3,
        includeDailyPromo: true,
      },
      null,
      2,
    ),
    highlights: ['Injeção em tempo real no prompt', 'Fallback seguro em caso de timeout', 'Zero vazamento cross-tenant'],
  },
  {
    id: 'bp_lead_enrichment',
    slug: 'enriquecimento-lead-cnpj',
    name: 'Enriquecimento de Lead (CNPJ / CEP / Score)',
    version: '1.0.0',
    category: 'Dados & Qualificação',
    description: 'Enriquece leads inbound no WhatsApp consultando razão social, porte e região antes da primeira oferta.',
    extensionPoint: 'whatsapp_inbound_hook',
    defaultEndpointUrl: 'https://api.suaempresa.com.br/addons/lead-enrich',
    subscribedEvents: ['message.received', 'lead.created'],
    configSchemaJson: JSON.stringify(
      {
        enrichCnpj: true,
        enrichCep: true,
        autoTagEnterprise: true,
      },
      null,
      2,
    ),
    highlights: ['Executa antes do reply da IA', 'Adiciona tags e notas ao lead', 'Timeout estrito configurável'],
  },
];

export const DEV_API_DOMAIN_LABELS: Record<DevApiDomain, string> = {
  leads_chat: 'Leads & Chat WhatsApp',
  mascot_ai: 'Mascote Closer & RAG',
  catalog_stock: 'Catálogo & Estoque',
  invoices_pix: 'Faturas & PIX',
  automation_mcp: 'MCP & Webhooks',
  dev_addons: 'Dev Portal & Add-ons',
};

export const DEV_API_ENDPOINTS: DevApiEndpointDoc[] = [
  {
    id: 'ep_state_get',
    method: 'GET',
    path: '/api/state',
    domain: 'leads_chat',
    title: 'Obter estado completo do workspace',
    summary: 'Retorna o tenant ativo, leads, sessões WhatsApp, catálogo, faturas e configurações de plataforma.',
    auth: 'tenant_session_or_token',
    safeLiveTest: true,
    responseExample: {
      activeTenant: { id: 'tenant_01', companyName: 'Empresa Exemplo', nicheId: 'ecommerce' },
      whatsappConnected: true,
      leads: [{ id: 'lead_1', name: 'Carlos Lima', stage: 'qualificado' }],
    },
  },
  {
    id: 'ep_leads_create',
    method: 'POST',
    path: '/api/leads',
    domain: 'leads_chat',
    title: 'Criar novo lead no CRM',
    summary: 'Registra um lead vindo de landing page, formulário, anúncio ou integração externa e dispara webhooks.',
    auth: 'tenant_session_or_token',
    requestBodyExample: {
      name: 'Fernanda Souza',
      phone: '5511998887766',
      category: 'Consultoria',
      creditAmount: 4500,
      notes: 'Veio pela campanha de tráfego pago',
    },
    responseExample: {
      lead: { id: 'lead_9921', name: 'Fernanda Souza', stage: 'novo' },
    },
  },
  {
    id: 'ep_leads_message',
    method: 'POST',
    path: '/api/leads/:id/messages',
    domain: 'leads_chat',
    title: 'Enviar mensagem / acionar resposta da IA',
    summary: 'Envia uma mensagem na conversa do lead ou simula entrada de cliente acionando o Mascote Closer.',
    auth: 'tenant_session_or_token',
    requestBodyExample: {
      sender: 'client',
      text: 'Qual o valor e como pago no PIX?',
      triggerAi: true,
    },
    responseExample: {
      ok: true,
      aiReply: 'Temos condição especial hoje no PIX com liberação imediata. Posso gerar a chave agora?',
    },
  },
  {
    id: 'ep_mascot_get',
    method: 'GET',
    path: '/api/mascot-brain',
    domain: 'mascot_ai',
    title: 'Ler cérebro comercial do Mascote',
    summary: 'Retorna perfil do mascote, ordens ativas, biblioteca indexada de livros/arquivos/sites, objeções e prontidão.',
    auth: 'tenant_session_or_token',
    safeLiveTest: true,
    responseExample: {
      brain: {
        profile: { mascotName: 'Mascote Closer', conversionGoal: 'fechar_pix_agora' },
        commands: [{ id: 'cmd_1', instruction: 'Sempre ancorar valor antes do preço', active: true }],
      },
      readiness: { completedCount: 4, totalCount: 5 },
    },
  },
  {
    id: 'ep_mascot_material_text',
    method: 'POST',
    path: '/api/mascot-brain/materials/text',
    domain: 'mascot_ai',
    title: 'Indexar livro, script ou texto no Mascote',
    summary: 'Divide automaticamente o conteúdo em trechos indexados (RAG) consultados em tempo real pelo WhatsApp.',
    auth: 'tenant_session_or_token',
    requestBodyExample: {
      title: 'Playbook Comercial 2026',
      type: 'script_vendas',
      content: 'Quando o cliente pedir desconto, ofereça bônus de implantação expressa para pagamento no PIX à vista.',
    },
    responseExample: {
      material: { id: 'mat_12', title: 'Playbook Comercial 2026', chunkCount: 1, wordCount: 18 },
    },
  },
  {
    id: 'ep_mascot_sparring',
    method: 'POST',
    path: '/api/mascot-brain/sparring',
    domain: 'mascot_ai',
    title: 'Simular objeção na Arena de Conversão',
    summary: 'Executa uma rodada de sparring contra o mascote e devolve resposta, trechos citados e sinais de conversão.',
    auth: 'tenant_session_or_token',
    requestBodyExample: {
      buyerMessage: 'Achei caro, vou pesquisar no concorrente.',
    },
    responseExample: {
      turn: {
        mascotReply: 'Entendo comparar opções. Nosso diferencial é entrega imediata com garantia total...',
        conversionSignals: { hasClosingCta: true, hasAdvancingQuestion: true, conciseForWhatsapp: true },
      },
    },
  },
  {
    id: 'ep_catalog_get',
    method: 'GET',
    path: '/api/catalog',
    domain: 'catalog_stock',
    title: 'Listar catálogo ranqueado do tenant',
    summary: 'Retorna produtos sincronizados com preço, SKU, disponibilidade em estoque e ranking de vendas.',
    auth: 'tenant_session_or_token',
    safeLiveTest: true,
    responseExample: {
      items: [{ id: 'cat_1', name: 'Plano Profissional', priceBRL: 297, availability: 'in_stock' }],
    },
  },
  {
    id: 'ep_ext_stock_lookup',
    method: 'POST',
    path: '/api/integrations/external-stock/lookup',
    domain: 'catalog_stock',
    title: 'Consultar estoque externo em tempo real',
    summary: 'Consulta o endpoint do fornecedor/ERP configurado por SKU ou descrição com validação de segurança HTTPS.',
    auth: 'tenant_session_or_token',
    requestBodyExample: {
      query: 'SKU-4020',
      quantity: 2,
    },
    responseExample: {
      matched: true,
      items: [{ sku: 'SKU-4020', inStock: true, availableQty: 12, priceBRL: 189.9 }],
    },
  },
  {
    id: 'ep_invoices_create',
    method: 'POST',
    path: '/api/invoices',
    domain: 'invoices_pix',
    title: 'Emitir fatura com código PIX Copia e Cola',
    summary: 'Gera cobrança vinculada ao lead com payload PIX EMV válido e linha digitável.',
    auth: 'tenant_session_or_token',
    requestBodyExample: {
      leadId: 'lead_1',
      description: 'Implantação + Mensalidade Pro',
      amount: 497,
      dueDate: '2026-12-20',
    },
    responseExample: {
      invoice: { id: 'FAT-1042', status: 'pendente', amount: 497, pixCode: '00020126...' },
    },
  },
  {
    id: 'ep_pix_webhook',
    method: 'POST',
    path: '/api/pix/webhook/:tenantSlug',
    domain: 'invoices_pix',
    title: 'Receber confirmação automática de pagamento PIX',
    summary: 'Liquida faturas automaticamente e move o lead para etapa Fechado quando assinado com o segredo HMAC do tenant.',
    auth: 'hmac_webhook',
    requestBodyExample: {
      txid: 'PIXTXID20261215',
      amount: 497,
      payerName: 'Carlos Lima',
      status: 'CONCLUIDA',
    },
    responseExample: {
      ok: true,
      matchedInvoiceId: 'FAT-1042',
      newStatus: 'pago',
    },
    notes: 'Envie o header X-Pix-Signature com HMAC-SHA256 do corpo bruto usando o segredo configurado em Faturas e PIX.',
  },
  {
    id: 'ep_mcp_rpc',
    method: 'POST',
    path: '/api/mcp/rpc',
    domain: 'automation_mcp',
    title: 'Servidor MCP JSON-RPC 2.0 (tools/list & tools/call)',
    summary: 'Permite conectar Claude Desktop, Cursor, agentes externos ou automações diretamente aos dados do tenant.',
    auth: 'mcp_bearer',
    requestBodyExample: {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/list',
      params: {},
    },
    responseExample: {
      jsonrpc: '2.0',
      id: 1,
      result: { tools: [{ name: 'list_leads' }, { name: 'create_pix_invoice' }, { name: 'schedule_meeting' }] },
    },
    notes: 'Autentique com Authorization: Bearer <MCP_TOKEN> gerado na tela Integrações & MCP.',
  },
  {
    id: 'ep_dev_state',
    method: 'GET',
    path: '/api/dev-portal/state',
    domain: 'dev_addons',
    title: 'Estado do Ambiente Dev, Tokens & Add-ons',
    summary: 'Retorna configurações de ambiente dev, tokens mascarados, add-ons registrados e diagnóstico seguro do runtime.',
    auth: 'tenant_session_or_token',
    safeLiveTest: true,
    responseExample: {
      settings: { mode: 'sandbox', apiVersion: '2026.1', enableCustomAddons: true },
      addons: [],
    },
  },
  {
    id: 'ep_dev_openapi',
    method: 'GET',
    path: '/api/dev-portal/openapi.json',
    domain: 'dev_addons',
    title: 'Baixar especificação OpenAPI 3.1 (JSON)',
    summary: 'Exporta o contrato OpenAPI 3.1 completo pronto para importar no Postman, Insomnia, Hoppscotch ou SDK generators.',
    auth: 'public',
    safeLiveTest: true,
    responseExample: {
      openapi: '3.1.0',
      info: { title: 'ZapSaaSPro Developer API', version: '2026.1' },
    },
  },
  {
    id: 'ep_dev_addon_create',
    method: 'POST',
    path: '/api/dev-portal/addons',
    domain: 'dev_addons',
    title: 'Registrar novo Add-on / Extensão',
    summary: 'Registra um add-on HTTPS com ponto de extensão, eventos assinados e segredo HMAC-SHA256 exclusivo.',
    auth: 'tenant_session_or_token',
    requestBodyExample: {
      slug: 'meu-erp-estoque',
      name: 'Meu ERP Estoque',
      extensionPoint: 'erp_stock_connector',
      endpointUrl: 'https://api.minhaempresa.com.br/hooks/estoque',
      subscribedEvents: ['catalog.stock_lookup'],
      timeoutMs: 5000,
    },
    responseExample: {
      addon: { id: 'addon_1', slug: 'meu-erp-estoque', enabled: true },
      signingSecretOnce: 'zsp_whsec_...',
    },
  },
];

export const DEV_CONNECTION_GUIDES: DevConnectionGuide[] = [
  {
    id: 'conn_mcp',
    title: 'Conexão MCP (Claude Desktop, Cursor & Agentes)',
    category: 'protocolo',
    summary: 'Conecte qualquer cliente compatível com Model Context Protocol ao servidor JSON-RPC 2.0 nativo do tenant.',
    endpoint: 'POST /api/mcp/rpc',
    authScheme: 'Authorization: Bearer <MCP_TOKEN>',
    steps: [
      'Gere ou rotacione o Token MCP na aba Integrações & MCP (ou via POST /api/platform/mcp/rotate-token).',
      'Configure o cliente MCP apontando para https://<seu-dominio>/api/mcp/rpc com header Bearer.',
      'Chame method="tools/list" para descobrir ferramentas disponíveis e method="tools/call" para executar.',
    ],
    snippetTitle: 'Exemplo JSON-RPC 2.0 (tools/call)',
    snippetLang: 'bash',
    snippetCode: `curl -X POST https://SEU_DOMINIO/api/mcp/rpc \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer SEU_MCP_TOKEN" \\
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "list_leads",
      "arguments": { "stage": "qualificado", "limit": 10 }
    }
  }'`,
  },
  {
    id: 'conn_webhooks_hmac',
    title: 'Webhooks & Add-ons com Verificação HMAC-SHA256',
    category: 'erp_crm',
    summary: 'Valide a autenticidade de todos os disparos enviados para seu backend, n8n, Make ou CRM próprio.',
    endpoint: 'Header X-ZapSaaS-Signature',
    authScheme: 'HMAC-SHA256 (timestamp + "." + rawBody)',
    steps: [
      'Ao criar um Webhook ou Add-on, copie o signingSecret exibido uma única vez e salve no .env do seu servidor.',
      'Leia o corpo bruto (rawBody Buffer) antes de fazer JSON.parse.',
      'Calcule HMAC-SHA256 sobre `${timestamp}.${rawBody}` e compare usando crypto.timingSafeEqual.',
    ],
    snippetTitle: 'Verificador HMAC-SHA256 em Node.js / TypeScript',
    snippetLang: 'typescript',
    snippetCode: `import crypto from 'node:crypto';

export function verifyZapSaaSSignature(
  rawBody: string,
  timestamp: string,
  signatureHeader: string,
  secret: string,
): boolean {
  const expected = crypto
    .createHmac('sha256', secret)
    .update(\`\${timestamp}.\${rawBody}\`)
    .digest('hex');

  const received = signatureHeader.replace(/^sha256=/, '').trim();
  if (expected.length !== received.length) return false;
  return crypto.timingSafeEqual(
    Buffer.from(expected, 'utf8'),
    Buffer.from(received, 'utf8'),
  );
}`,
  },
  {
    id: 'conn_pix_billing',
    title: 'Liquidação Automática de PIX, Stripe e Mercado Pago',
    category: 'pagamentos',
    summary: 'Concilie pagamentos em tempo real para dar baixa em faturas e disparar mensagem de boas-vindas no WhatsApp.',
    endpoint: 'POST /api/pix/webhook/:tenantSlug',
    authScheme: 'HMAC-SHA256 / Stripe-Signature / x-signature MP',
    steps: [
      'Cadastre a URL https://<seu-dominio>/api/pix/webhook/<slug-do-tenant> no seu PSP (Banco Inter, Efí, Asaas, Mercado Pago).',
      'Configure o segredo HMAC na aba Faturas e PIX para validar o cabeçalho da requisição.',
      'Use POST /api/pix/webhook/simulate no ambiente Sandbox para testar a baixa automática antes de ir para produção.',
    ],
    snippetTitle: 'Simulação de callback PIX em Sandbox',
    snippetLang: 'bash',
    snippetCode: `curl -X POST https://SEU_DOMINIO/api/pix/webhook/simulate \\
  -H "Content-Type: application/json" \\
  -d '{
    "invoiceId": "FAT-1042",
    "payerName": "Cliente Teste",
    "provider": "efi_bank"
  }'`,
  },
  {
    id: 'conn_whatsapp_commander',
    title: 'WhatsApp Baileys, Modo Bot Dedicado & Comandos do Dono',
    category: 'mensageria',
    summary: 'Integre números oficiais ou sessão QR Baileys e permita comandar o bot pelo próprio WhatsApp ou via API.',
    endpoint: 'PUT /api/whatsapp/bot-mode & POST /api/mascot-brain/commands',
    authScheme: 'Sessão do tenant ou Token Dev',
    steps: [
      'Conecte o número na aba WhatsApp e IA escaneando o QR Code ou vinculando sessão dedicada.',
      'Cadastre até 3 números autorizados do proprietário para enviar ordens diretas no modo Bot Dedicado.',
      'Use /api/mascot-brain/commands para sincronizar promoções diárias do seu ERP direto no comportamento do bot.',
    ],
    snippetTitle: 'Injetar regra promocional do dia via API',
    snippetLang: 'bash',
    snippetCode: `curl -X POST https://SEU_DOMINIO/api/mascot-brain/commands \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer SEU_DEV_TOKEN" \\
  -d '{
    "instruction": "Hoje ofereça frete grátis para compras acima de R$ 299 fechadas no PIX.",
    "category": "fechamento",
    "priority": "critica"
  }'`,
  },
  {
    id: 'conn_license_nodes',
    title: 'Nós de Licença, Cloudflare Tunnel & Telemetria de Frota',
    category: 'infra',
    summary: 'Conecte VPS dedicadas, servidores da sua empresa ou provedores cloud (AWS, Oracle, Fly, Railway) à malha de licenças.',
    endpoint: 'POST /api/telemetry/heartbeat & GET /api/admin/license-tunnel/script',
    authScheme: 'X-License-Node-Token + LICENSE_ONLY_MODE=true',
    steps: [
      'Configure o subdomínio do Cloudflare Tunnel em Super Admin IA -> Máquinas & Licenças.',
      'Baixe o script de deploy ou Dockerfile gerado automaticamente para o provedor escolhido.',
      'Ative LICENSE_ONLY_MODE=true nos nós satélites para isolar exclusivamente validação de licenças e healthcheck.',
    ],
    snippetTitle: 'Variáveis mínimas de um Nó Satélite de Licenças',
    snippetLang: 'dotenv',
    snippetCode: `PORT=3000
LICENSE_ONLY_MODE=true
LICENSE_NODE_TOKEN=seu_token_rotacionado_no_super_admin
CLOUDFLARE_TUNNEL_SUBDOMAIN=licencas.suaempresa.com.br`,
  },
];

export const DEV_IMPLEMENTATION_STEPS: DevImplementationStep[] = [
  {
    number: '01',
    title: 'Domínio puro + testes unitários em src/shared/',
    targetPath: 'src/shared/<modulo>.ts + src/shared/<modulo>.test.ts',
    summary:
      'Comece sempre modelando interfaces TypeScript, validações e regras de negócio puras sem depender de Express ou React. Isso permite testar em milissegundos com node:test.',
    codeExample: `// src/shared/meuAddon.ts
export interface MeuAddonConfig {
  enabled: boolean;
  endpointUrl: string;
}

export function validateMeuAddon(input: MeuAddonConfig): string[] {
  const errors: string[] = [];
  if (!input.endpointUrl.startsWith('https://')) {
    errors.push('Endpoint deve usar HTTPS.');
  }
  return errors;
}`,
  },
  {
    number: '02',
    title: 'Persistência & guarda de rede em src/server/',
    targetPath: 'src/server/<modulo>Store.ts',
    summary:
      'Armazene dados isolados por tenantId, masque segredos antes de retornar à API e valide qualquer URL externa com assertPublicHttpsEndpoint (proteção contra SSRF).',
    codeExample: `// src/server/meuAddonStore.ts
import { assertPublicHttpsEndpoint } from './networkGuard.js';

export async function dispatchToPartner(url: string, payload: unknown) {
  const safeUrl = await assertPublicHttpsEndpoint(url, { label: 'Endpoint do Add-on' });
  const res = await fetch(safeUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(6000),
  });
  return { ok: res.ok, status: res.status };
}`,
  },
  {
    number: '03',
    title: 'Expor rotas Express tipadas em src/index.ts',
    targetPath: 'src/index.ts',
    summary:
      'Adicione rotas sob /api/<modulo> respeitando o tenant ativo (getActiveTenant()) ou middleware requireSuperAdmin para operações globais de infraestrutura.',
    codeExample: `app.post('/api/meu-addon/run', async (req: Request, res: Response) => {
  const active = getActiveTenant();
  // Valide o body, aplique rate limit se necessário e devolva JSON estruturado
  res.json({ ok: true, tenantId: active.id });
});`,
  },
  {
    number: '04',
    title: 'Helper HTTP no cliente + View modular em src/client/',
    targetPath: 'src/client/api.ts + src/client/components/<Modulo>View.tsx',
    summary:
      'Encapsule o fetch em api.ts usando apiFetch() e crie um componente React focado com estados de carregamento, erro, vazio e ações sem recarregar a página.',
    codeExample: `// src/client/api.ts
export async function runMeuAddonApi(payload: { query: string }) {
  return apiFetch<{ ok: boolean }>('/api/meu-addon/run', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}`,
  },
  {
    number: '05',
    title: 'Registrar no menu lateral, rotas e busca global',
    targetPath: 'src/client/App.tsx + src/shared/sidebarSearch.ts',
    summary:
      'Adicione a nova SectionKey em App.tsx (NAV_ITEMS, getInitialRoute e navigateSection) e inclua palavras-chave em SIDEBAR_NAV_KEYWORDS para aparecer no ⌘K.',
    codeExample: `// src/shared/sidebarSearch.ts
SIDEBAR_NAV_KEYWORDS.meu_modulo = ['meu modulo', 'integracao', 'automacao'];`,
  },
];

export const DEV_ENV_VARS_REFERENCE: DevEnvVarDoc[] = [
  {
    key: 'GEMINI_API_KEY',
    scope: 'server',
    required: false,
    description: 'Chave Gemini no servidor usada quando o tenant não cadastrou chave própria no cofre.',
    example: 'configurada em Secrets no servidor',
  },
  {
    key: 'PORT',
    scope: 'server',
    required: false,
    description: 'Porta HTTP do servidor Express + Vite (padrão 3000).',
    example: '3000',
  },
  {
    key: 'APP_URL',
    scope: 'server',
    required: false,
    description: 'URL pública usada para gerar links de webhook, OpenAPI e callbacks de pagamento.',
    example: 'https://app.suaempresa.com.br',
  },
  {
    key: 'LICENSE_ONLY_MODE',
    scope: 'server',
    required: false,
    description: 'Quando true, restringe o servidor exclusivamente a rotas de licença e telemetria.',
    example: 'false',
  },
  {
    key: 'LICENSE_NODE_TOKEN',
    scope: 'server',
    required: false,
    description: 'Segredo compartilhado para autenticar nós satélites de licença e heartbeats.',
    example: 'gerado via Super Admin',
  },
  {
    key: 'SUPER_ADMIN_EMAIL',
    scope: 'server',
    required: false,
    description: 'E-mail autorizado como Super Admin na autenticação Firebase.',
    example: 'admin@suaempresa.com.br',
  },
];

export function createDefaultDevEnvironmentSettings(publicBaseUrl = ''): DevEnvironmentSettings {
  return {
    mode: 'sandbox',
    publicBaseUrl: publicBaseUrl.replace(/\/+$/, ''),
    apiVersion: '2026.1',
    webhookSignatureHeader: 'X-ZapSaaS-Signature',
    defaultTimeoutMs: 6000,
    maxWebhookRetries: 3,
    enableCustomAddons: true,
    enableMcpToolInjection: true,
    enableSandboxSimulation: true,
    enableVerboseEventPayloads: false,
    strictManifestValidation: true,
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeAddonSlug(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '127.0.0.1' ||
    host.startsWith('127.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    return true;
  }
  return false;
}

export function validateDevAddonInput(input: DevAddonInput): DevAddonValidationResult {
  const errors: string[] = [];
  const name = String(input.name ?? '').trim();
  const slug = normalizeAddonSlug(input.slug || name);
  const version = String(input.version ?? '1.0.0').trim() || '1.0.0';
  const description = String(input.description ?? '').trim();
  const author = String(input.author ?? 'Equipe Dev').trim() || 'Equipe Dev';
  const endpointUrl = String(input.endpointUrl ?? '').trim();

  if (name.length < 3 || name.length > 80) {
    errors.push('Nome do Add-on deve ter entre 3 e 80 caracteres.');
  }
  if (!/^[a-z0-9][a-z0-9-_]{1,47}$/.test(slug)) {
    errors.push('Slug inválido: use apenas letras minúsculas, números e hífens (mín. 2 caracteres).');
  }
  if (!/^\d+\.\d+\.\d+(-[a-z0-9.]+)?$/i.test(version)) {
    errors.push('Versão deve seguir SemVer (ex.: 1.0.0).');
  }
  if (description.length < 6 || description.length > 320) {
    errors.push('Descrição deve ter entre 6 e 320 caracteres.');
  }
  if (!(input.extensionPoint in ADDON_EXTENSION_POINT_CATALOG)) {
    errors.push('Ponto de extensão inválido.');
  }

  let normalizedUrl = '';
  try {
    const parsed = new URL(endpointUrl);
    if (parsed.protocol !== 'https:') {
      errors.push('Endpoint do Add-on deve usar protocolo HTTPS público.');
    } else if (isPrivateOrLocalHostname(parsed.hostname)) {
      errors.push('Endpoint não pode apontar para localhost ou IPs de rede privada.');
    } else if (parsed.username || parsed.password) {
      errors.push('Não inclua usuário/senha na URL do Add-on; use o segredo HMAC.');
    } else {
      normalizedUrl = parsed.toString();
    }
  } catch {
    errors.push('URL do endpoint inválida. Informe um endereço completo começando com https://.');
  }

  const rawTimeout = Number(input.timeoutMs ?? 6000);
  const timeoutMs = Number.isFinite(rawTimeout)
    ? Math.max(1000, Math.min(15000, Math.round(rawTimeout)))
    : 6000;

  const subscribedEvents = Array.from(
    new Set(
      (input.subscribedEvents ?? [])
        .map((e) => String(e).trim().toLowerCase())
        .filter((e) => /^[a-z0-9._*-]{2,64}$/.test(e)),
    ),
  ).slice(0, 16);

  let configSchemaJson = String(input.configSchemaJson ?? '{}').trim() || '{}';
  try {
    const parsedJson = JSON.parse(configSchemaJson);
    if (typeof parsedJson !== 'object' || parsedJson === null || Array.isArray(parsedJson)) {
      errors.push('Configuração JSON do Add-on deve ser um objeto JSON válido (ex.: {"chave": "valor"}).');
    } else {
      configSchemaJson = JSON.stringify(parsedJson, null, 2);
    }
  } catch {
    errors.push('Configuração JSON do Add-on contém erro de sintaxe.');
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    errors: [],
    normalized: {
      slug,
      name,
      version,
      description,
      author: author.slice(0, 60),
      extensionPoint: input.extensionPoint,
      endpointUrl: normalizedUrl,
      subscribedEvents:
        subscribedEvents.length > 0 ? subscribedEvents : ['addon.ping'],
      timeoutMs,
      enabled: input.enabled ?? true,
      configSchemaJson,
    },
  };
}

export function validateDevSettingsPatch(
  patch: Partial<DevEnvironmentSettings>,
  current: DevEnvironmentSettings,
): { ok: boolean; errors: string[]; next?: DevEnvironmentSettings } {
  const errors: string[] = [];
  const mode = patch.mode ?? current.mode;
  if (!['sandbox', 'staging', 'production'].includes(mode)) {
    errors.push('Modo de ambiente deve ser sandbox, staging ou production.');
  }

  let publicBaseUrl = current.publicBaseUrl;
  if (typeof patch.publicBaseUrl === 'string') {
    const trimmed = patch.publicBaseUrl.trim().replace(/\/+$/, '');
    if (trimmed === '') {
      publicBaseUrl = '';
    } else {
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          errors.push('URL Base Pública deve começar com https:// ou http://.');
        } else {
          publicBaseUrl = trimmed;
        }
      } catch {
        errors.push('URL Base Pública inválida.');
      }
    }
  }

  const webhookSignatureHeader = String(
    patch.webhookSignatureHeader ?? current.webhookSignatureHeader,
  ).trim();
  if (!/^[A-Za-z][A-Za-z0-9-]{2,48}$/.test(webhookSignatureHeader)) {
    errors.push('Header de assinatura HMAC inválido (ex.: X-ZapSaaS-Signature).');
  }

  const rawTimeout = Number(patch.defaultTimeoutMs ?? current.defaultTimeoutMs);
  if (!Number.isFinite(rawTimeout) || rawTimeout < 1000 || rawTimeout > 20000) {
    errors.push('Timeout padrão deve ficar entre 1000ms e 20000ms.');
  }

  const rawRetries = Number(patch.maxWebhookRetries ?? current.maxWebhookRetries);
  if (!Number.isFinite(rawRetries) || rawRetries < 0 || rawRetries > 10) {
    errors.push('Número de retentativas deve ficar entre 0 e 10.');
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    errors: [],
    next: {
      ...current,
      mode,
      publicBaseUrl,
      webhookSignatureHeader,
      defaultTimeoutMs: Math.round(rawTimeout),
      maxWebhookRetries: Math.round(rawRetries),
      enableCustomAddons:
        typeof patch.enableCustomAddons === 'boolean'
          ? patch.enableCustomAddons
          : current.enableCustomAddons,
      enableMcpToolInjection:
        typeof patch.enableMcpToolInjection === 'boolean'
          ? patch.enableMcpToolInjection
          : current.enableMcpToolInjection,
      enableSandboxSimulation:
        typeof patch.enableSandboxSimulation === 'boolean'
          ? patch.enableSandboxSimulation
          : current.enableSandboxSimulation,
      enableVerboseEventPayloads:
        typeof patch.enableVerboseEventPayloads === 'boolean'
          ? patch.enableVerboseEventPayloads
          : current.enableVerboseEventPayloads,
      strictManifestValidation:
        typeof patch.strictManifestValidation === 'boolean'
          ? patch.strictManifestValidation
          : current.strictManifestValidation,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function filterDevEndpoints(
  endpoints: DevApiEndpointDoc[],
  query: string,
  domain: DevApiDomain | 'all' = 'all',
): DevApiEndpointDoc[] {
  const q = query.trim().toLowerCase();
  return endpoints.filter((ep) => {
    if (domain !== 'all' && ep.domain !== domain) return false;
    if (!q) return true;
    const haystack = `${ep.method} ${ep.path} ${ep.title} ${ep.summary} ${ep.domain}`.toLowerCase();
    return haystack.includes(q);
  });
}

export function generateApiCodeSnippet(
  endpoint: DevApiEndpointDoc,
  language: CodeSnippetLanguage,
  baseUrl = 'https://app.suaempresa.com.br',
): string {
  const cleanBase = (baseUrl || 'https://app.suaempresa.com.br').replace(/\/+$/, '');
  const fullUrl = `${cleanBase}${endpoint.path}`;
  const authHeader =
    endpoint.auth === 'mcp_bearer'
      ? 'Authorization: Bearer SEU_MCP_TOKEN'
      : endpoint.auth === 'hmac_webhook'
        ? 'X-ZapSaaS-Signature: sha256=SUA_ASSINATURA_HMAC'
        : endpoint.auth === 'public'
          ? ''
          : 'Authorization: Bearer SEU_DEV_TOKEN';

  const hasBody =
    endpoint.method !== 'GET' &&
    endpoint.method !== 'DELETE' &&
    Boolean(endpoint.requestBodyExample);
  const bodyJson = hasBody ? JSON.stringify(endpoint.requestBodyExample, null, 2) : '';

  if (language === 'curl') {
    const lines = [`curl -X ${endpoint.method} "${fullUrl}"`];
    if (hasBody) lines.push(`  -H "Content-Type: application/json"`);
    if (authHeader) lines.push(`  -H "${authHeader}"`);
    if (hasBody) lines.push(`  -d '${bodyJson}'`);
    return lines.join(' \\\n');
  }

  if (language === 'typescript') {
    const headersLines: string[] = [];
    if (hasBody) headersLines.push(`    'Content-Type': 'application/json',`);
    if (authHeader) {
      const [hKey, hVal] = authHeader.split(': ');
      headersLines.push(`    '${hKey}': '${hVal}',`);
    }
    const headersBlock =
      headersLines.length > 0 ? `  headers: {\n${headersLines.join('\n')}\n  },\n` : '';
    const bodyBlock = hasBody ? `  body: JSON.stringify(${bodyJson}),\n` : '';
    return `const response = await fetch('${fullUrl}', {\n  method: '${endpoint.method}',\n${headersBlock}${bodyBlock}});\n\nconst data = await response.json();\nconsole.log(data);`;
  }

  // python
  const pyHeaders: string[] = [];
  if (hasBody) pyHeaders.push(`    "Content-Type": "application/json",`);
  if (authHeader) {
    const [hKey, hVal] = authHeader.split(': ');
    pyHeaders.push(`    "${hKey}": "${hVal}",`);
  }
  const pyHeaderBlock =
    pyHeaders.length > 0 ? `headers = {\n${pyHeaders.join('\n')}\n}\n` : 'headers = {}\n';
  const pyPayloadBlock = hasBody ? `payload = ${bodyJson}\n` : '';
  const pyCall = hasBody
    ? `response = requests.${endpoint.method.toLowerCase()}("${fullUrl}", headers=headers, json=payload, timeout=10)`
    : `response = requests.${endpoint.method.toLowerCase()}("${fullUrl}", headers=headers, timeout=10)`;
  return `import requests\n\n${pyHeaderBlock}${pyPayloadBlock}${pyCall}\nprint(response.status_code, response.json())`;
}

export function generateAddonScaffold(
  addon: Pick<
    DevAddonRecord,
    'slug' | 'name' | 'version' | 'description' | 'extensionPoint' | 'endpointUrl' | 'subscribedEvents' | 'timeoutMs' | 'configSchemaJson'
  >,
  signatureHeader = 'X-ZapSaaS-Signature',
): { manifestJson: string; handlerCode: string } {
  const extMeta = ADDON_EXTENSION_POINT_CATALOG[addon.extensionPoint];
  let parsedConfig: Record<string, unknown> = {};
  try {
    parsedConfig = JSON.parse(addon.configSchemaJson || '{}') as Record<string, unknown>;
  } catch {
    parsedConfig = {};
  }

  const manifestJson = JSON.stringify(
    {
      schemaVersion: '1.0',
      slug: addon.slug,
      name: addon.name,
      version: addon.version,
      description: addon.description,
      extensionPoint: addon.extensionPoint,
      endpointUrl: addon.endpointUrl,
      subscribedEvents: addon.subscribedEvents,
      timeoutMs: addon.timeoutMs,
      signatureHeader,
      config: parsedConfig,
    },
    null,
    2,
  );

  const handlerCode = `import express from 'express';
import crypto from 'node:crypto';

const app = express();
const SIGNING_SECRET = process.env.ZAPSAAS_ADDON_SECRET || '';

// Capture rawBody to validate HMAC-SHA256 accurately
app.use(express.json({
  verify: (req: any, _res, buf) => { req.rawBody = buf.toString('utf8'); },
}));

function isValidSignature(rawBody: string, ts: string, sig: string): boolean {
  if (!SIGNING_SECRET || !ts || !sig) return false;
  const expected = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(\`\${ts}.\${rawBody}\`)
    .digest('hex');
  const received = sig.replace(/^sha256=/, '').trim();
  if (expected.length !== received.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received));
}

// Endpoint do Add-on: ${addon.name} (${extMeta.label})
app.post('/addons/${addon.slug}', async (req: any, res) => {
  const ts = String(req.header('X-ZapSaaS-Timestamp') || '');
  const sig = String(req.header('${signatureHeader}') || '');
  if (!isValidSignature(req.rawBody || '', ts, sig)) {
    return res.status(401).json({ error: 'Assinatura HMAC inválida' });
  }

  const { event, tenantId, payload } = req.body;
  console.log('[${addon.slug}] Evento recebido:', event, 'tenant:', tenantId);

  // Contrato esperado para ${addon.extensionPoint}:
  // ${extMeta.responseContract}
  return res.json({
    ok: true,
    addon: '${addon.slug}',
    processedEvent: event,
    echoTenant: tenantId,
    receivedKeys: Object.keys(payload || {}),
  });
});

app.listen(4100, () => console.log('Add-on ${addon.slug} ativo na porta 4100'));`;

  return { manifestJson, handlerCode };
}

export function buildOpenApiSpecDocument(baseUrl = 'https://app.suaempresa.com.br'): Record<string, unknown> {
  const cleanBase = (baseUrl || 'https://app.suaempresa.com.br').replace(/\/+$/, '');
  const paths: Record<string, Record<string, unknown>> = {};

  for (const ep of DEV_API_ENDPOINTS) {
    const openApiPath = ep.path.replace(/:([a-zA-Z0-9_]+)/g, '{$1}');
    if (!paths[openApiPath]) paths[openApiPath] = {};
    const op: Record<string, unknown> = {
      operationId: ep.id,
      tags: [DEV_API_DOMAIN_LABELS[ep.domain]],
      summary: ep.title,
      description: ep.summary,
      responses: {
        '200': {
          description: 'Sucesso',
          content: {
            'application/json': {
              example: ep.responseExample,
            },
          },
        },
      },
    };
    if (ep.requestBodyExample) {
      op.requestBody = {
        required: true,
        content: {
          'application/json': {
            example: ep.requestBodyExample,
          },
        },
      };
    }
    paths[openApiPath][ep.method.toLowerCase()] = op;
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'ZapSaaSPro Developer & Add-ons API',
      version: '2026.1',
      description:
        'Documentação oficial OpenAPI 3.1 para integrações, conexões MCP, webhooks assinados, cérebro do Mascote e Add-ons.',
    },
    servers: [{ url: cleanBase }],
    components: {
      securitySchemes: {
        BearerDevToken: {
          type: 'http',
          scheme: 'bearer',
          description: 'Token Dev gerado em Configurações Dev & Chaves ou Token MCP.',
        },
      },
    },
    paths,
  };
}

/* -------------------------------------------------------------------------- */
/*  DevPortal Summary, Filters, Bulk Validation & Safe CSV Exports            */
/* -------------------------------------------------------------------------- */

export const MAX_BULK_DEV_PORTAL_IDS = 30;

export type BulkDevTokenAction = 'revoke';
export type BulkDevAddonAction = 'enable' | 'disable' | 'delete';

export const BULK_DEV_TOKEN_ACTIONS: ReadonlySet<BulkDevTokenAction> = new Set(['revoke']);
export const BULK_DEV_ADDON_ACTIONS: ReadonlySet<BulkDevAddonAction> = new Set([
  'enable',
  'disable',
  'delete',
]);

export function validateBulkDevIds<TAction extends string>(
  raw: Record<string, unknown>,
  validActions: ReadonlySet<TAction>,
  label = 'itens',
  maxIds = MAX_BULK_DEV_PORTAL_IDS,
): { ok: true; ids: string[]; action: TAction } | { ok: false; error: string } {
  if (!Array.isArray(raw.ids) || raw.ids.length === 0) {
    return { ok: false, error: `Selecione pelo menos um registro em ${label}.` };
  }
  const uniqueIds = Array.from(
    new Set(
      raw.ids
        .filter((id): id is string => typeof id === 'string')
        .map((id) => id.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 120))
        .filter(Boolean),
    ),
  );
  if (uniqueIds.length === 0) {
    return { ok: false, error: `Nenhum identificador válido foi informado para ${label}.` };
  }
  if (uniqueIds.length > maxIds) {
    return {
      ok: false,
      error: `Execute ações em lote para no máximo ${maxIds} ${label} por vez.`,
    };
  }
  const action = raw.action as TAction;
  if (typeof raw.action !== 'string' || !validActions.has(action)) {
    return { ok: false, error: `Ação em lote inválida para ${label}.` };
  }
  return { ok: true, ids: uniqueIds, action };
}

export interface DevPortalSummary {
  totalTokens: number;
  productionTokens: number;
  totalAddons: number;
  activeAddons: number;
  pausedAddons: number;
  failingAddons: number;
  healthyAddons: number;
  endpointsCount: number;
  integrationsReadyCount: number;
  integrationsTotalCount: number;
}

export function computeDevPortalSummary(input: {
  tokens: readonly DevApiTokenSummary[];
  addons: readonly DevAddonRecord[];
  endpointsCount?: number;
  integrationsConfigured?: Record<string, boolean>;
}): DevPortalSummary {
  const productionTokens = input.tokens.filter((t) => t.environment === 'production').length;
  let activeAddons = 0;
  let pausedAddons = 0;
  let failingAddons = 0;
  let healthyAddons = 0;

  for (const addon of input.addons) {
    if (addon.enabled) activeAddons += 1;
    else pausedAddons += 1;
    if (addon.lastTest) {
      if (addon.lastTest.ok) healthyAddons += 1;
      else failingAddons += 1;
    }
  }

  const integrationFlags = Object.values(input.integrationsConfigured ?? {});
  const integrationsReadyCount = integrationFlags.filter(Boolean).length;

  return {
    totalTokens: input.tokens.length,
    productionTokens,
    totalAddons: input.addons.length,
    activeAddons,
    pausedAddons,
    failingAddons,
    healthyAddons,
    endpointsCount: input.endpointsCount ?? DEV_API_ENDPOINTS.length,
    integrationsReadyCount,
    integrationsTotalCount: integrationFlags.length,
  };
}

export type DevTokenEnvFilter = 'all' | DevEnvironmentMode;

export function filterDevTokens(
  tokens: readonly DevApiTokenSummary[],
  filters: { search: string; env: DevTokenEnvFilter },
): DevApiTokenSummary[] {
  const q = filters.search.trim().toLowerCase();
  return tokens.filter((t) => {
    if (filters.env !== 'all' && t.environment !== filters.env) return false;
    if (!q) return true;
    return (
      t.name.toLowerCase().includes(q) ||
      t.prefix.toLowerCase().includes(q) ||
      t.environment.toLowerCase().includes(q) ||
      t.scopes.some((s) => s.toLowerCase().includes(q))
    );
  });
}

export type DevAddonStatusFilter = 'all' | 'active' | 'paused' | 'failing';

export function filterDevAddons(
  addons: readonly DevAddonRecord[],
  filters: { search: string; status: DevAddonStatusFilter },
): DevAddonRecord[] {
  const q = filters.search.trim().toLowerCase();
  return addons.filter((addon) => {
    if (filters.status === 'active' && !addon.enabled) return false;
    if (filters.status === 'paused' && addon.enabled) return false;
    if (filters.status === 'failing' && (!addon.lastTest || addon.lastTest.ok)) return false;
    if (!q) return true;
    return (
      addon.name.toLowerCase().includes(q) ||
      addon.slug.toLowerCase().includes(q) ||
      addon.description.toLowerCase().includes(q) ||
      addon.endpointUrl.toLowerCase().includes(q) ||
      addon.extensionPoint.toLowerCase().includes(q) ||
      addon.subscribedEvents.some((e) => e.toLowerCase().includes(q))
    );
  });
}

export function escapeDevCsvCell(raw: string | number | boolean | null | undefined): string {
  const str = String(raw ?? '').replace(/\r?\n/g, ' ').trim();
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (safe.includes(',') || safe.includes('"') || safe.includes(';')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function buildDevCsv(
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>,
): string {
  const body = rows.map((row) => row.map(escapeDevCsvCell).join(','));
  return `\uFEFF${[headers.join(','), ...body].join('\n')}`;
}

export function exportDevTokensToCsv(tokens: readonly DevApiTokenSummary[]): string {
  return buildDevCsv(
    ['ID', 'Nome', 'Prefixo_Mascarado', 'Ambiente', 'Escopos', 'Criado_Em', 'Ultimo_Uso'],
    tokens.map((t) => [
      t.id,
      t.name,
      t.prefix,
      t.environment,
      t.scopes.join(' | '),
      t.createdAt,
      t.lastUsedAt ?? '',
    ]),
  );
}

export function exportDevAddonsToCsv(addons: readonly DevAddonRecord[]): string {
  return buildDevCsv(
    [
      'ID',
      'Nome',
      'Slug',
      'Versao',
      'Status',
      'Ponto_Extensao',
      'Endpoint_URL',
      'Eventos',
      'Timeout_ms',
      'HMAC_Mascarado',
      'Ultimo_Ping_OK',
      'Ultimo_Ping_HTTP',
      'Ultimo_Ping_ms',
    ],
    addons.map((a) => [
      a.id,
      a.name,
      a.slug,
      a.version,
      a.enabled ? 'Ativo' : 'Pausado',
      a.extensionPoint,
      a.endpointUrl,
      a.subscribedEvents.join(' | '),
      a.timeoutMs,
      a.signingSecretMasked,
      a.lastTest ? (a.lastTest.ok ? 'Sim' : 'Nao') : 'Nao testado',
      a.lastTest?.statusCode ?? '',
      a.lastTest?.latencyMs ?? '',
    ]),
  );
}

export function exportDevEndpointsToCsv(
  endpoints: readonly DevApiEndpointDoc[],
): string {
  return buildDevCsv(
    ['ID', 'Metodo', 'Rota', 'Dominio', 'Autenticacao', 'Titulo', 'Teste_GET_Ao_Vivo'],
    endpoints.map((ep) => [
      ep.id,
      ep.method,
      ep.path,
      ep.domain,
      ep.auth,
      ep.title,
      ep.safeLiveTest ? 'Sim' : 'Nao',
    ]),
  );
}

export function exportDevEnvVarsToCsv(
  envVars: readonly { key: string; scope: string; description: string; example: string }[],
): string {
  return buildDevCsv(
    ['Variavel', 'Escopo', 'Descricao', 'Exemplo'],
    envVars.map((v) => [
      v.key,
      v.scope === 'server' ? 'Servidor (privado)' : 'Cliente (publico)',
      v.description,
      v.example,
    ]),
  );
}

