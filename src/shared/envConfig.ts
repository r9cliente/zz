export type EnvVarCategoryId =
  | 'server'
  | 'ai'
  | 'whatsapp_license'
  | 'security'
  | 'payments'
  | 'database_deploy'
  | 'custom';

export type EnvVarInputType =
  | 'text'
  | 'password'
  | 'select'
  | 'number'
  | 'boolean'
  | 'url'
  | 'textarea'
  | 'email_list';

export interface EnvVarSpec {
  key: string;
  label: string;
  description: string;
  category: Exclude<EnvVarCategoryId, 'custom'>;
  isSecret: boolean;
  inputType: EnvVarInputType;
  options?: Array<{ value: string; label: string }>;
  defaultValue?: string;
  placeholder: string;
  requiresRestart?: boolean;
  minNumber?: number;
  maxNumber?: number;
}

export type EnvVarSource = 'env_file' | 'process_env' | 'default' | 'unset';

export interface EnvVarPublicItem {
  key: string;
  label: string;
  description: string;
  category: EnvVarCategoryId;
  isSecret: boolean;
  isCustom: boolean;
  inputType: EnvVarInputType;
  options?: Array<{ value: string; label: string }>;
  defaultValue?: string;
  placeholder: string;
  requiresRestart: boolean;
  configured: boolean;
  source: EnvVarSource;
  /** Empty string when isSecret === true (plaintext secrets never leave the server). */
  value: string;
  /** Masked preview when isSecret === true && configured === true. */
  maskedValue: string;
}

export interface EnvCategoryMeta {
  id: EnvVarCategoryId;
  label: string;
  description: string;
}

export const ENV_CATEGORY_LIST: EnvCategoryMeta[] = [
  {
    id: 'server',
    label: 'Servidor & Ambiente',
    description: 'Porta HTTP, modo de execução, URL pública e Firebase.',
  },
  {
    id: 'ai',
    label: 'IA & Modelos',
    description: 'Chaves e modelos do Gemini e OpenAI usados nos atendimentos.',
  },
  {
    id: 'whatsapp_license',
    label: 'WhatsApp & Licenças',
    description: 'Sessões padrão Baileys, política de licença, instalador .exe, túnel e extensão.',
  },
  {
    id: 'security',
    label: 'Super Admin & Segurança',
    description: 'Controle de acesso do Super Admin e chave de criptografia do cofre.',
  },
  {
    id: 'payments',
    label: 'Pagamentos & Webhooks',
    description: 'Credenciais e segredos HMAC de Stripe, Mercado Pago e PIX.',
  },
  {
    id: 'database_deploy',
    label: 'Banco & Deploy',
    description: 'Credenciais do Supabase e token do GitHub para deploys/OTA.',
  },
  {
    id: 'custom',
    label: 'Variáveis Customizadas',
    description: 'Variáveis extras definidas manualmente no arquivo .env.',
  },
];

export const ENV_VAR_SPECS: EnvVarSpec[] = [
  // Server & Runtime
  {
    key: 'NODE_ENV',
    label: 'Ambiente Node.js',
    description: 'Define o modo de execução do servidor (production ou development).',
    category: 'server',
    isSecret: false,
    inputType: 'select',
    options: [
      { value: 'production', label: 'production (Produção)' },
      { value: 'development', label: 'development (Desenvolvimento)' },
      { value: 'test', label: 'test (Testes)' },
    ],
    defaultValue: 'production',
    placeholder: 'production',
    requiresRestart: true,
  },
  {
    key: 'PORT',
    label: 'Porta HTTP do Servidor',
    description: 'Porta TCP onde o Express e o painel web escutam requisições.',
    category: 'server',
    isSecret: false,
    inputType: 'number',
    defaultValue: '3000',
    placeholder: '3000',
    requiresRestart: true,
    minNumber: 1,
    maxNumber: 65535,
  },
  {
    key: 'SUPER_ADMIN_URL',
    label: 'URL Pública do Painel',
    description: 'Endereço HTTPS público usado nos instaladores, callbacks e webhooks.',
    category: 'server',
    isSecret: false,
    inputType: 'url',
    defaultValue: '',
    placeholder: 'https://painel.seudominio.com.br',
  },
  {
    key: 'APP_URL',
    label: 'URL Base da Aplicação (APP_URL)',
    description: 'Origem pública principal usada em CORS, links de checkout, OAuth e callbacks da API.',
    category: 'server',
    isSecret: false,
    inputType: 'url',
    defaultValue: '',
    placeholder: 'https://app.seudominio.com.br',
  },
  {
    key: 'FIREBASE_PROJECT_ID',
    label: 'Firebase Project ID',
    description: 'Identificador do projeto Firebase para validação de tokens de login Google.',
    category: 'server',
    isSecret: false,
    inputType: 'text',
    defaultValue: '',
    placeholder: 'seu-projeto-firebase',
  },

  // AI & Models
  {
    key: 'AI_SELECTED',
    label: 'Provedor de IA Padrão',
    description: 'Motor principal de inteligência artificial selecionado para novos workspaces.',
    category: 'ai',
    isSecret: false,
    inputType: 'select',
    options: [
      { value: 'GEMINI', label: 'GEMINI (Google Gemini)' },
      { value: 'OPENAI', label: 'OPENAI (OpenAI GPT)' },
    ],
    defaultValue: 'GEMINI',
    placeholder: 'GEMINI',
  },
  {
    key: 'BOT_NICHE',
    label: 'Nicho Padrão do Bot',
    description: 'Segmento inicial carregado ao iniciar um ambiente sem nicho explícito.',
    category: 'ai',
    isSecret: false,
    inputType: 'text',
    defaultValue: 'consorcio',
    placeholder: 'consorcio',
  },
  {
    key: 'GEMINI_API_KEY',
    label: 'Chave API Google Gemini',
    description: 'Chave secreta do Google AI Studio / Gemini para chat, áudio, visão e copiloto.',
    category: 'ai',
    isSecret: true,
    inputType: 'password',
    placeholder: 'AIza...',
  },
  {
    key: 'GEMINI_KEY',
    label: 'Chave API Gemini (Alias Legado)',
    description: 'Opcional. Usada apenas como reserva caso GEMINI_API_KEY esteja vazia.',
    category: 'ai',
    isSecret: true,
    inputType: 'password',
    placeholder: 'AIza... (opcional)',
  },
  {
    key: 'GEMINI_MODEL',
    label: 'Modelo Gemini Padrão',
    description: 'Alias do modelo Gemini utilizado nas respostas automáticas.',
    category: 'ai',
    isSecret: false,
    inputType: 'text',
    defaultValue: 'gemini-4-hydrogen',
    placeholder: 'gemini-4-hydrogen',
  },
  {
    key: 'GEMINI_PROMPT',
    label: 'Prompt Base Global (Gemini)',
    description: 'Instrução de sistema opcional aplicada como fallback quando o tenant não customiza.',
    category: 'ai',
    isSecret: false,
    inputType: 'textarea',
    defaultValue: '',
    placeholder: 'Você é um consultor comercial especialista em WhatsApp...',
  },
  {
    key: 'OPENAI_KEY',
    label: 'Chave API OpenAI',
    description: 'Chave secreta da OpenAI para fallback ou operação em modo OPENAI.',
    category: 'ai',
    isSecret: true,
    inputType: 'password',
    placeholder: 'sk-...',
  },
  {
    key: 'OPENAI_ASSISTANT',
    label: 'OpenAI Assistant ID',
    description: 'Identificador opcional de um Assistant configurado na plataforma OpenAI.',
    category: 'ai',
    isSecret: false,
    inputType: 'text',
    defaultValue: '',
    placeholder: 'asst_...',
  },
  {
    key: 'OPENAI_MODEL',
    label: 'Modelo OpenAI Padrão',
    description: 'Nome do modelo OpenAI usado quando o provedor OPENAI está ativo.',
    category: 'ai',
    isSecret: false,
    inputType: 'text',
    defaultValue: '',
    placeholder: 'gpt-4o-mini',
  },

  // WhatsApp & Licensing
  {
    key: 'SESSIONS',
    label: 'Sessões WhatsApp Iniciais',
    description: 'Nomes das sessões Baileys separadas por vírgula inicializadas no servidor.',
    category: 'whatsapp_license',
    isSecret: false,
    inputType: 'text',
    defaultValue: 'principal',
    placeholder: 'principal,comercial',
    requiresRestart: true,
  },
  {
    key: 'LICENSE_REQUIRED',
    label: 'Exigir Licença Ativa',
    description: 'Bloqueia operações de tenants sem licença validada quando definido como true (ativo por padrão em produção).',
    category: 'whatsapp_license',
    isSecret: false,
    inputType: 'boolean',
    defaultValue: 'false',
    placeholder: 'false',
  },
  {
    key: 'LICENSE_ALLOW_TRIAL',
    label: 'Permitir Acesso em Trial no Modo Estrito',
    description: 'Quando false (padrão), apenas licenças comerciais pagas e ativas passam no middleware estrito.',
    category: 'whatsapp_license',
    isSecret: false,
    inputType: 'boolean',
    defaultValue: 'false',
    placeholder: 'false',
  },
  {
    key: 'LICENSE_ALLOW_GRACE',
    label: 'Permitir Acesso em Carência no Modo Estrito',
    description: 'Quando false (padrão), licenças vencidas são bloqueadas imediatamente no middleware estrito.',
    category: 'whatsapp_license',
    isSecret: false,
    inputType: 'boolean',
    defaultValue: 'false',
    placeholder: 'false',
  },
  {
    key: 'LICENSE_KEY',
    label: 'Chave de Licença da Instância',
    description: 'Serial de licença vinculada à instância local ou servidor dedicado.',
    category: 'whatsapp_license',
    isSecret: true,
    inputType: 'password',
    placeholder: 'ZAP-XXXX-XXXX-XXXX',
  },
  {
    key: 'LICENSE_GRACE_HOURS',
    label: 'Carência Offline da Licença (horas)',
    description: 'Tempo máximo que o agente continua operando caso fique sem comunicação de rede.',
    category: 'whatsapp_license',
    isSecret: false,
    inputType: 'number',
    defaultValue: '72',
    placeholder: '72',
    minNumber: 0,
    maxNumber: 8760,
  },
  {
    key: 'LICENSE_ONLY_MODE',
    label: 'Modo Exclusivo de Apuração de Licenças',
    description:
      'Quando true, o servidor bloqueia rotas do SaaS/CRM/WhatsApp e expõe apenas a validação e saúde de licenças.',
    category: 'whatsapp_license',
    isSecret: false,
    inputType: 'boolean',
    defaultValue: 'false',
    placeholder: 'false',
  },
  {
    key: 'LICENSE_TUNNEL_SUBDOMAIN',
    label: 'Subdomínio Cloudflare Tunnel (Licenças)',
    description:
      'Subdomínio público configurado no Cloudflare Tunnel exclusivamente para apuração de licenças (ex: licencas.empresa.com.br).',
    category: 'whatsapp_license',
    isSecret: false,
    inputType: 'text',
    defaultValue: '',
    placeholder: 'licencas.suaempresa.com.br',
  },
  {
    key: 'LICENSE_SERVER_URL',
    label: 'URL Central do Servidor de Licenças (Build .exe)',
    description:
      'Endereço HTTPS embutido no instalador público (.exe) durante o build para sincronizar testes, compras e telemetria.',
    category: 'whatsapp_license',
    isSecret: false,
    inputType: 'url',
    defaultValue: '',
    placeholder: 'https://painel.seudominio.com.br',
  },
  {
    key: 'ZAPSAASPRO_LICENSE_SERVER_URL',
    label: 'URL do Servidor de Licenças (Cliente Local)',
    description:
      'Sobrescreve o servidor central usado pelo heartbeat local desta instância para validar e renovar licenças.',
    category: 'whatsapp_license',
    isSecret: false,
    inputType: 'url',
    defaultValue: '',
    placeholder: 'https://painel.seudominio.com.br',
  },
  {
    key: 'LICENSE_UPSTREAM_URL',
    label: 'URL Upstream de Licenças (Nós Serverless)',
    description:
      'Endereço do Super Admin principal encaminhado por proxies em Cloudflare Workers, Vercel, Netlify ou Lambda.',
    category: 'whatsapp_license',
    isSecret: false,
    inputType: 'url',
    defaultValue: '',
    placeholder: 'https://painel.seudominio.com.br',
  },
  {
    key: 'EXTENSION_BASE_URL',
    label: 'URL Base da Extensão WhatsApp Web',
    description:
      'Domínio padrão empacotado no build da extensão do navegador para conectar ao seu painel.',
    category: 'whatsapp_license',
    isSecret: false,
    inputType: 'url',
    defaultValue: 'https://zapsaaspro.com.br',
    placeholder: 'https://painel.seudominio.com.br',
  },
  {
    key: 'CLOUDFLARE_TUNNEL_TOKEN',
    label: 'Cloudflare Tunnel Token (Zero Trust)',
    description:
      'Token secreto do túnel Cloudflare usado pelas máquinas da empresa ou servidor dedicado.',
    category: 'whatsapp_license',
    isSecret: true,
    inputType: 'password',
    placeholder: 'Token gerado no Cloudflare Zero Trust',
  },
  {
    key: 'LICENSE_NODE_REQUIRE_TOKEN',
    label: 'Exigir Token no Nó de Licenças',
    description:
      'Quando true, valida o cabeçalho X-License-Node-Token em chamadas de auditoria e heartbeat do nó.',
    category: 'whatsapp_license',
    isSecret: false,
    inputType: 'boolean',
    defaultValue: 'false',
    placeholder: 'false',
  },
  {
    key: 'LICENSE_NODE_TOKEN',
    label: 'Token Compartilhado do Nó de Licenças',
    description:
      'Segredo usado para autenticar heartbeats das máquinas da empresa e auditorias de licenças via túnel.',
    category: 'whatsapp_license',
    isSecret: true,
    inputType: 'password',
    placeholder: 'Token secreto do nó de licenças',
  },
  {
    key: 'INSTABOX_LICENSE_ENABLED',
    label: 'Validar Licenças via Instabox (Sob Demanda)',
    description:
      'Liga a máquina Instabox automaticamente antes de validar licenças e desliga logo após concluir.',
    category: 'whatsapp_license',
    isSecret: false,
    inputType: 'boolean',
    defaultValue: 'false',
    placeholder: 'false',
  },
  {
    key: 'INSTABOX_API_KEY',
    label: 'Chave API Instabox',
    description:
      'Chave secreta da API Instabox usada apenas no backend para ligar e desligar a máquina de licenças.',
    category: 'whatsapp_license',
    isSecret: true,
    inputType: 'password',
    placeholder: 'ibk_...',
  },
  {
    key: 'INSTABOX_MACHINE_NAME',
    label: 'Nome da Máquina Instabox',
    description: 'Nome da máquina gerenciada no Instabox para apuração de licenças (padrão: cheff).',
    category: 'whatsapp_license',
    isSecret: false,
    inputType: 'text',
    defaultValue: 'cheff',
    placeholder: 'cheff',
  },
  {
    key: 'INSTABOX_MACHINE_ID',
    label: 'ID da Máquina Instabox (Opcional)',
    description:
      'ID fixo da máquina Instabox. Se vazio, o sistema resolve automaticamente pelo INSTABOX_MACHINE_NAME.',
    category: 'whatsapp_license',
    isSecret: false,
    inputType: 'text',
    defaultValue: '',
    placeholder: 'mch_...',
  },
  {
    key: 'INSTABOX_SHUTDOWN_MODE',
    label: 'Modo de Desligamento Instabox',
    description: 'Define se a máquina faz desligamento completo (stop) ou pausa (suspend) ao concluir.',
    category: 'whatsapp_license',
    isSecret: false,
    inputType: 'select',
    options: [
      { value: 'stop', label: 'stop (Desligamento total — economia máxima)' },
      { value: 'suspend', label: 'suspend (Suspender/pausar máquina)' },
    ],
    defaultValue: 'stop',
    placeholder: 'stop',
  },
  {
    key: 'INSTABOX_AUTO_STOP_SECONDS',
    label: 'Tempo de Espera Antes de Desligar (segundos)',
    description: '0 desliga imediatamente após cada validação de licença para economizar ao máximo.',
    category: 'whatsapp_license',
    isSecret: false,
    inputType: 'number',
    defaultValue: '0',
    placeholder: '0',
    minNumber: 0,
    maxNumber: 3600,
  },
  {
    key: 'INSTABOX_API_BASE_URL',
    label: 'URL Base da API Instabox',
    description: 'Endpoint oficial HTTPS da API Instabox (restrito ao domínio instabox.sh).',
    category: 'whatsapp_license',
    isSecret: false,
    inputType: 'url',
    defaultValue: 'https://api.instabox.sh',
    placeholder: 'https://api.instabox.sh',
  },

  // Super Admin & Security
  {
    key: 'SUPER_ADMIN_ENABLED',
    label: 'Habilitar Módulo Super Admin',
    description: 'Controla se as rotas e o console administrativo estão ativos neste servidor.',
    category: 'security',
    isSecret: false,
    inputType: 'boolean',
    defaultValue: 'true',
    placeholder: 'true',
  },
  {
    key: 'SUPER_ADMIN_EMAILS',
    label: 'E-mails Autorizados (Super Admin)',
    description: 'Lista de e-mails Google (separados por vírgula) com acesso exclusivo ao painel Super Admin.',
    category: 'security',
    isSecret: false,
    inputType: 'email_list',
    defaultValue: 'r9cliente@gmail.com',
    placeholder: 'admin@empresa.com.br,socio@empresa.com.br',
  },
  {
    key: 'ENFORCE_TENANT_AUTH',
    label: 'Exigir Autenticação Estrita por Tenant',
    description: 'Quando true, bloqueia alterações em /api/tenants/:id/* sem Super Admin ou e-mail Google verificado igual ao ownerEmail do tenant.',
    category: 'security',
    isSecret: false,
    inputType: 'boolean',
    defaultValue: 'false',
    placeholder: 'false',
  },
  {
    key: 'TENANT_KEY_ENCRYPTION_SECRET',
    label: 'Chave Mestra de Criptografia (Cofre AES-256)',
    description: 'Segredo de no mínimo 16 caracteres usado para criptografar chaves e segredos de webhooks em disco.',
    category: 'security',
    isSecret: true,
    inputType: 'password',
    placeholder: 'Mínimo 16 caracteres aleatórios',
    requiresRestart: true,
  },

  // Payments & Webhooks
  {
    key: 'STRIPE_SECRET_KEY',
    label: 'Stripe Secret Key',
    description: 'Chave privada da conta Stripe para criação de sessões de checkout e cobranças.',
    category: 'payments',
    isSecret: true,
    inputType: 'password',
    placeholder: 'sk_live_... ou sk_test_...',
  },
  {
    key: 'STRIPE_WEBHOOK_SECRET',
    label: 'Stripe Webhook Secret',
    description: 'Segredo de assinatura (whsec_...) para validar eventos recebidos do Stripe.',
    category: 'payments',
    isSecret: true,
    inputType: 'password',
    placeholder: 'whsec_...',
  },
  {
    key: 'MERCADOPAGO_ACCESS_TOKEN',
    label: 'Mercado Pago Access Token',
    description: 'Token de acesso privado do Mercado Pago para checkout e cobranças PIX/cartão.',
    category: 'payments',
    isSecret: true,
    inputType: 'password',
    placeholder: 'APP_USR-...',
  },
  {
    key: 'MERCADOPAGO_WEBHOOK_SECRET',
    label: 'Mercado Pago Webhook Secret',
    description: 'Chave secreta para validação HMAC das notificações enviadas pelo Mercado Pago.',
    category: 'payments',
    isSecret: true,
    inputType: 'password',
    placeholder: 'Segredo do webhook Mercado Pago',
  },
  {
    key: 'PIX_WEBHOOK_SECRET',
    label: 'Segredo Webhook PIX Instantâneo',
    description: 'Chave HMAC usada na validação de baixas automáticas de pagamentos PIX.',
    category: 'payments',
    isSecret: true,
    inputType: 'password',
    placeholder: 'Segredo HMAC para PIX',
  },

  // Database & Deploy
  {
    key: 'SUPABASE_URL',
    label: 'Supabase Project URL',
    description: 'Endereço HTTPS do projeto Supabase para sincronização de tenants e instaladores.',
    category: 'database_deploy',
    isSecret: false,
    inputType: 'url',
    defaultValue: '',
    placeholder: 'https://seuprojeto.supabase.co',
  },
  {
    key: 'SUPABASE_ANON_KEY',
    label: 'Supabase Anon Key',
    description: 'Chave pública anônima (JWT) utilizada pelos instaladores e consultas cliente.',
    category: 'database_deploy',
    isSecret: true,
    inputType: 'password',
    placeholder: 'eyJhbGciOi...',
  },
  {
    key: 'SUPABASE_SERVICE_ROLE_KEY',
    label: 'Supabase Service Role Key',
    description: 'Chave administrativa privilegiada usada apenas no backend para sincronização total.',
    category: 'database_deploy',
    isSecret: true,
    inputType: 'password',
    placeholder: 'eyJhbGciOi...',
  },
  {
    key: 'GITHUB_TOKEN',
    label: 'GitHub Personal Access Token',
    description: 'Token para sincronização de commits, releases e deploys OTA no Studio.',
    category: 'database_deploy',
    isSecret: true,
    inputType: 'password',
    placeholder: 'ghp_... ou github_pat_...',
  },
  // Hybrid Data Stack Routing & Firestore
  {
    key: 'PRIMARY_DATA_BACKEND',
    label: 'Backend Principal de Dados',
    description: 'Define o motor principal de persistência para tenants, licenças e operações SaaS.',
    category: 'database_deploy',
    isSecret: false,
    inputType: 'select',
    options: [
      { value: 'hybrid', label: 'Híbrido (Firestore + SQL/Local)' },
      { value: 'firestore', label: 'Firebase Firestore' },
      { value: 'supabase', label: 'Supabase (PostgreSQL + RLS)' },
      { value: 'postgres', label: 'PostgreSQL / Cloud SQL / Neon' },
      { value: 'mongodb', label: 'MongoDB Atlas' },
      { value: 'local_json', label: 'Local (.data JSON)' },
    ],
    defaultValue: 'hybrid',
    placeholder: 'hybrid',
  },
  {
    key: 'ANALYTICS_DB_BACKEND',
    label: 'Backend de Relatórios & Analytics',
    description: 'Banco usado para métricas financeiras, telemetria agregada e consultas pesadas.',
    category: 'database_deploy',
    isSecret: false,
    inputType: 'select',
    options: [
      { value: 'local_json', label: 'Local (data/ + .data/)' },
      { value: 'postgres', label: 'PostgreSQL / Cloud SQL / Neon' },
      { value: 'supabase', label: 'Supabase (PostgreSQL)' },
      { value: 'firestore', label: 'Firebase Firestore' },
      { value: 'mongodb', label: 'MongoDB Atlas' },
    ],
    defaultValue: 'local_json',
    placeholder: 'local_json',
  },
  {
    key: 'FIRESTORE_DATABASE_ID',
    label: 'Firestore Database ID',
    description: 'Identificador da instância do banco Firestore Enterprise/Standard sincronizada pelo painel.',
    category: 'database_deploy',
    isSecret: false,
    inputType: 'text',
    defaultValue: 'ai-studio-vendazap-863acfe1-2362-42ea-8946-55d91d21dec2',
    placeholder: 'ai-studio-...',
  },
  {
    key: 'FIRESTORE_SYNC_ENABLED',
    label: 'Sincronização Firestore Ativa',
    description: 'Habilita espelhamento de snapshots e blueprints do Super Admin com o Firestore.',
    category: 'database_deploy',
    isSecret: false,
    inputType: 'boolean',
    defaultValue: 'true',
    placeholder: 'true',
  },
  // Cloud SQL / PostgreSQL / Neon
  {
    key: 'DATABASE_URL',
    label: 'URL de Conexão PostgreSQL / Neon / Cloud SQL',
    description: 'Connection string secreta (postgresql://usuario:senha@host:5432/banco?sslmode=require).',
    category: 'database_deploy',
    isSecret: true,
    inputType: 'password',
    placeholder: 'postgresql://user:pass@host:5432/db?sslmode=require',
    requiresRestart: true,
  },
  {
    key: 'CLOUD_SQL_INSTANCE_CONNECTION_NAME',
    label: 'Cloud SQL Instance Connection Name',
    description: 'Identificador do Google Cloud SQL no formato projeto:regiao:instancia.',
    category: 'database_deploy',
    isSecret: false,
    inputType: 'text',
    defaultValue: '',
    placeholder: 'gen-lang-client-000:us-west2:zapsaas-pg',
    requiresRestart: true,
  },
  {
    key: 'DB_POOL_MAX',
    label: 'Pool Máximo de Conexões SQL',
    description: 'Limite de conexões simultâneas no pool PostgreSQL/Cloud SQL.',
    category: 'database_deploy',
    isSecret: false,
    inputType: 'number',
    defaultValue: '10',
    placeholder: '10',
    minNumber: 1,
    maxNumber: 100,
    requiresRestart: true,
  },
  {
    key: 'DB_SSL_MODE',
    label: 'Modo SSL do PostgreSQL',
    description: 'Política TLS aplicada na conexão com PostgreSQL, Cloud SQL ou Neon.',
    category: 'database_deploy',
    isSecret: false,
    inputType: 'select',
    options: [
      { value: 'require', label: 'require (Recomendado)' },
      { value: 'verify-full', label: 'verify-full (TLS estrito)' },
      { value: 'prefer', label: 'prefer' },
      { value: 'disable', label: 'disable (Apenas local)' },
    ],
    defaultValue: 'require',
    placeholder: 'require',
    requiresRestart: true,
  },
  // Object Storage (GCS / R2 / S3 / Supabase Storage)
  {
    key: 'STORAGE_PROVIDER',
    label: 'Provedor de Storage (Arquivos & Backups)',
    description: 'Define onde áudios, imagens, PDFs, APKs e backups serão armazenados.',
    category: 'database_deploy',
    isSecret: false,
    inputType: 'select',
    options: [
      { value: 'local', label: 'Local (data/media & data/backups)' },
      { value: 'supabase', label: 'Supabase Storage' },
      { value: 'r2', label: 'Cloudflare R2 (S3-compatível)' },
      { value: 'gcs', label: 'Google Cloud Storage' },
      { value: 's3', label: 'Amazon S3 / MinIO' },
    ],
    defaultValue: 'local',
    placeholder: 'local',
  },
  {
    key: 'STORAGE_BUCKET',
    label: 'Nome do Bucket de Storage',
    description: 'Bucket usado para mídias de atendimento, instaladores e backups.',
    category: 'database_deploy',
    isSecret: false,
    inputType: 'text',
    defaultValue: '',
    placeholder: 'zapsaaspro-media',
  },
  {
    key: 'STORAGE_ENDPOINT',
    label: 'Endpoint S3 / R2 / MinIO',
    description: 'Endpoint HTTPS customizado (obrigatório para Cloudflare R2 e MinIO).',
    category: 'database_deploy',
    isSecret: false,
    inputType: 'url',
    defaultValue: '',
    placeholder: 'https://<account>.r2.cloudflarestorage.com',
  },
  {
    key: 'STORAGE_REGION',
    label: 'Região do Storage',
    description: 'Região do bucket (use "auto" para Cloudflare R2 ou sa-east-1 para S3/GCS).',
    category: 'database_deploy',
    isSecret: false,
    inputType: 'text',
    defaultValue: 'auto',
    placeholder: 'auto',
  },
  {
    key: 'STORAGE_ACCESS_KEY_ID',
    label: 'Storage Access Key ID',
    description: 'Identificador da chave de acesso S3 / R2 / GCS HMAC.',
    category: 'database_deploy',
    isSecret: true,
    inputType: 'password',
    placeholder: 'AKIA... ou R2 Access Key',
  },
  {
    key: 'STORAGE_SECRET_ACCESS_KEY',
    label: 'Storage Secret Access Key',
    description: 'Segredo privado para assinar uploads e downloads no bucket.',
    category: 'database_deploy',
    isSecret: true,
    inputType: 'password',
    placeholder: 'Chave secreta do Storage',
  },
  {
    key: 'STORAGE_PUBLIC_BASE_URL',
    label: 'URL Pública / CDN do Storage',
    description: 'Domínio público opcional (CDN ou bucket público) para servir imagens e arquivos.',
    category: 'database_deploy',
    isSecret: false,
    inputType: 'url',
    defaultValue: '',
    placeholder: 'https://cdn.seudominio.com.br',
  },
  // Cache & Queues (Redis / Upstash)
  {
    key: 'CACHE_PROVIDER',
    label: 'Provedor de Cache & Filas',
    description: 'Motor usado para rate limit distribuído, filas de disparo e cache de sessões.',
    category: 'database_deploy',
    isSecret: false,
    inputType: 'select',
    options: [
      { value: 'memory', label: 'Memória Local (Node.js)' },
      { value: 'upstash', label: 'Upstash Redis (REST Serverless)' },
      { value: 'redis', label: 'Redis Dedicado (TCP/TLS)' },
    ],
    defaultValue: 'memory',
    placeholder: 'memory',
  },
  {
    key: 'REDIS_URL',
    label: 'Redis URL (TCP/TLS)',
    description: 'Endereço secreto redis:// ou rediss:// do servidor Redis.',
    category: 'database_deploy',
    isSecret: true,
    inputType: 'password',
    placeholder: 'rediss://default:senha@host:6379',
    requiresRestart: true,
  },
  {
    key: 'UPSTASH_REDIS_REST_URL',
    label: 'Upstash Redis REST URL',
    description: 'URL HTTPS serverless fornecida pelo painel Upstash.',
    category: 'database_deploy',
    isSecret: false,
    inputType: 'url',
    defaultValue: '',
    placeholder: 'https://xxxx.upstash.io',
  },
  {
    key: 'UPSTASH_REDIS_REST_TOKEN',
    label: 'Upstash Redis REST Token',
    description: 'Token Bearer secreto para autenticar chamadas REST ao Upstash Redis.',
    category: 'database_deploy',
    isSecret: true,
    inputType: 'password',
    placeholder: 'AX...',
  },
  {
    key: 'CACHE_TTL_SECONDS',
    label: 'TTL Padrão de Cache (segundos)',
    description: 'Tempo de expiração padrão das chaves em cache (5 a 86400 segundos).',
    category: 'database_deploy',
    isSecret: false,
    inputType: 'number',
    defaultValue: '300',
    placeholder: '300',
    minNumber: 5,
    maxNumber: 86400,
  },
  // Dedicated Search (Meilisearch / Typesense / Algolia)
  {
    key: 'SEARCH_PROVIDER',
    label: 'Motor de Busca Dedicado',
    description: 'Provedor para pesquisa instantânea em catálogo, leads e histórico de mensagens.',
    category: 'database_deploy',
    isSecret: false,
    inputType: 'select',
    options: [
      { value: 'local', label: 'Busca Local (Em memória)' },
      { value: 'meilisearch', label: 'Meilisearch' },
      { value: 'typesense', label: 'Typesense' },
      { value: 'algolia', label: 'Algolia' },
    ],
    defaultValue: 'local',
    placeholder: 'local',
  },
  {
    key: 'SEARCH_HOST',
    label: 'Host do Motor de Busca',
    description: 'URL HTTPS do servidor Meilisearch, Typesense ou endpoint Algolia.',
    category: 'database_deploy',
    isSecret: false,
    inputType: 'url',
    defaultValue: '',
    placeholder: 'https://busca.seudominio.com.br',
  },
  {
    key: 'SEARCH_API_KEY',
    label: 'API Key do Motor de Busca',
    description: 'Chave secreta para indexação e busca em Meilisearch, Typesense ou Algolia.',
    category: 'database_deploy',
    isSecret: true,
    inputType: 'password',
    placeholder: 'masterKey / Admin API Key',
  },
  {
    key: 'SEARCH_INDEX_PREFIX',
    label: 'Prefixo dos Índices de Busca',
    description: 'Prefixo usado para isolar índices por ambiente ou instância.',
    category: 'database_deploy',
    isSecret: false,
    inputType: 'text',
    defaultValue: 'zapsaas_',
    placeholder: 'zapsaas_',
  },
  // MongoDB Atlas
  {
    key: 'MONGODB_URI',
    label: 'MongoDB Atlas URI',
    description: 'String secreta mongodb+srv:// para uso como banco documental alternativo.',
    category: 'database_deploy',
    isSecret: true,
    inputType: 'password',
    placeholder: 'mongodb+srv://user:pass@cluster.mongodb.net',
    requiresRestart: true,
  },
  {
    key: 'MONGODB_DB_NAME',
    label: 'Nome do Banco MongoDB',
    description: 'Database alvo dentro do cluster MongoDB Atlas.',
    category: 'database_deploy',
    isSecret: false,
    inputType: 'text',
    defaultValue: 'zapsaaspro',
    placeholder: 'zapsaaspro',
  },
  // SQLite / LibSQL (Turso) Desktop / Local
  {
    key: 'DESKTOP_DB_ENGINE',
    label: 'Motor Local (Modo Instalador Desktop)',
    description: 'Banco embarcado usado nas instalações locais (.exe / Linux).',
    category: 'database_deploy',
    isSecret: false,
    inputType: 'select',
    options: [
      { value: 'json', label: 'Arquivos JSON (.data/)' },
      { value: 'sqlite', label: 'SQLite Local (arquivo único)' },
      { value: 'libsql', label: 'LibSQL / Turso (Edge sync)' },
    ],
    defaultValue: 'json',
    placeholder: 'json',
    requiresRestart: true,
  },
  {
    key: 'SQLITE_DATABASE_PATH',
    label: 'Caminho do Arquivo SQLite',
    description: 'Caminho relativo seguro para o banco SQLite local (sem "..").',
    category: 'database_deploy',
    isSecret: false,
    inputType: 'text',
    defaultValue: '.data/zapsaaspro.sqlite',
    placeholder: '.data/zapsaaspro.sqlite',
    requiresRestart: true,
  },
  {
    key: 'LIBSQL_URL',
    label: 'LibSQL / Turso URL',
    description: 'Endpoint libsql:// ou https:// do banco Turso para sincronização na borda.',
    category: 'database_deploy',
    isSecret: false,
    inputType: 'text',
    defaultValue: '',
    placeholder: 'libsql://seu-banco-org.turso.io',
  },
  {
    key: 'LIBSQL_AUTH_TOKEN',
    label: 'LibSQL / Turso Auth Token',
    description: 'Token JWT secreto de autenticação do banco LibSQL / Turso.',
    category: 'database_deploy',
    isSecret: true,
    inputType: 'password',
    placeholder: 'eyJhbGciOi...',
  },
  // Scale & High Concurrency (1K -> 1M+)
  {
    key: 'SCALE_TARGET_TIER',
    label: 'Faixa de Escala Alvo',
    description: 'Perfil de capacidade selecionado no painel Super Admin (1k, 10k, 100k ou 1m+ usuários).',
    category: 'server',
    isSecret: false,
    inputType: 'select',
    options: [
      { value: '1k', label: '1.000 simultâneos (Inicial)' },
      { value: '10k', label: '10.000 simultâneos (Crescimento)' },
      { value: '100k', label: '100.000 simultâneos (Escala)' },
      { value: '1m', label: '1.000.000+ usuários (Hiperescala)' },
    ],
    defaultValue: '1k',
    placeholder: '1k',
  },
  {
    key: 'MAX_CONCURRENT_REQUESTS',
    label: 'Limite de Requisições Simultâneas (Por Instância)',
    description: 'Proteção contra cascata de sobrecarga: acima do limite responde HTTP 503 com Retry-After.',
    category: 'server',
    isSecret: false,
    inputType: 'number',
    defaultValue: '2000',
    placeholder: '2000',
    minNumber: 50,
    maxNumber: 100000,
  },
  {
    key: 'HTTP_KEEP_ALIVE_TIMEOUT_MS',
    label: 'HTTP Keep-Alive Timeout (ms)',
    description: 'Deve ficar acima do idle timeout do Load Balancer (ex: 65000ms para ALB/Cloud Run/Nginx).',
    category: 'server',
    isSecret: false,
    inputType: 'number',
    defaultValue: '65000',
    placeholder: '65000',
    minNumber: 5000,
    maxNumber: 120000,
    requiresRestart: true,
  },
  {
    key: 'HTTP_HEADERS_TIMEOUT_MS',
    label: 'HTTP Headers Timeout (ms)',
    description: 'Sempre maior que HTTP_KEEP_ALIVE_TIMEOUT_MS (ex: 66000ms).',
    category: 'server',
    isSecret: false,
    inputType: 'number',
    defaultValue: '66000',
    placeholder: '66000',
    minNumber: 6000,
    maxNumber: 125000,
    requiresRestart: true,
  },
  {
    key: 'HTTP_REQUEST_TIMEOUT_MS',
    label: 'HTTP Request Timeout (ms)',
    description: 'Tempo máximo de uma requisição HTTP antes de liberar o socket.',
    category: 'server',
    isSecret: false,
    inputType: 'number',
    defaultValue: '30000',
    placeholder: '30000',
    minNumber: 5000,
    maxNumber: 300000,
    requiresRestart: true,
  },
  {
    key: 'ENABLE_HTTP_COMPRESSION',
    label: 'Compressão HTTP (Brotli / Gzip)',
    description: 'Reduz em até 70% o tráfego de respostas JSON, JS e CSS para milhares de clientes simultâneos.',
    category: 'server',
    isSecret: false,
    inputType: 'boolean',
    defaultValue: 'true',
    placeholder: 'true',
  },
  {
    key: 'SCALE_PERSIST_DEBOUNCE_MS',
    label: 'Debounce de Gravação em Disco (ms)',
    description: 'Agrupa gravações próximas em uma única escrita atômica assíncrona sem travar o event loop.',
    category: 'server',
    isSecret: false,
    inputType: 'number',
    defaultValue: '150',
    placeholder: '150',
    minNumber: 25,
    maxNumber: 5000,
  },
  {
    key: 'SCALE_COMPACT_PERSIST',
    label: 'Serialização JSON Compacta',
    description: 'Remove indentação desnecessária ao persistir estado em disco, acelerando CPU e I/O.',
    category: 'server',
    isSecret: false,
    inputType: 'boolean',
    defaultValue: 'true',
    placeholder: 'true',
  },
  {
    key: 'SCALE_MAX_EVENT_LOOP_LAG_MS',
    label: 'Limite de Event Loop Lag para /api/ready (ms)',
    description: 'Se o atraso p95 do event loop ultrapassar este valor, /api/ready sinaliza degradação ao LB.',
    category: 'server',
    isSecret: false,
    inputType: 'number',
    defaultValue: '250',
    placeholder: '250',
    minNumber: 20,
    maxNumber: 5000,
  },
  {
    key: 'SCALE_MAX_SSE_CONNECTIONS',
    label: 'Limite de Conexões SSE Simultâneas',
    description: 'Proteção de memória para streams em tempo real por instância.',
    category: 'server',
    isSecret: false,
    inputType: 'number',
    defaultValue: '2000',
    placeholder: '2000',
    minNumber: 50,
    maxNumber: 100000,
  },
  {
    key: 'TRUST_PROXY_HOPS',
    label: 'Saltos de Proxy Confiáveis (Load Balancer)',
    description: 'Número de proxies/CDNs na frente da aplicação para obter o IP real do cliente no rate limit.',
    category: 'server',
    isSecret: false,
    inputType: 'number',
    defaultValue: '1',
    placeholder: '1',
    minNumber: 0,
    maxNumber: 10,
    requiresRestart: true,
  },
  {
    key: 'CLUSTER_WORKERS',
    label: 'Réplicas / Workers por Nó',
    description: 'Número de processos/workers recomendados para o orquestrador ou PM2.',
    category: 'server',
    isSecret: false,
    inputType: 'number',
    defaultValue: '1',
    placeholder: '1',
    minNumber: 1,
    maxNumber: 64,
    requiresRestart: true,
  },
  {
    key: 'QUEUE_CONCURRENCY',
    label: 'Concorrência dos Workers de Fila',
    description: 'Jobs simultâneos processados em webhooks, disparos e sincronizações assíncronas.',
    category: 'server',
    isSecret: false,
    inputType: 'number',
    defaultValue: '16',
    placeholder: '16',
    minNumber: 1,
    maxNumber: 500,
  },
  {
    key: 'CDN_BASE_URL',
    label: 'URL da CDN (Assets Estáticos)',
    description: 'Domínio CDN opcional (Cloudflare, Cloud CDN, CloudFront) para distribuir JS/CSS/mídia globalmente.',
    category: 'server',
    isSecret: false,
    inputType: 'url',
    defaultValue: '',
    placeholder: 'https://cdn.seudominio.com.br',
  },

  // Windows Code Signing (Authenticode)
  {
    key: 'CODESIGN_CERT_PEM',
    label: 'Certificado Authenticode (PEM)',
    description: 'Certificado público em formato PEM usado para assinar o instalador Windows (.exe).',
    category: 'security',
    isSecret: false,
    inputType: 'textarea',
    defaultValue: '',
    placeholder: '-----BEGIN CERTIFICATE-----',
  },
  {
    key: 'CODESIGN_KEY_PEM',
    label: 'Chave Privada Authenticode (PEM)',
    description: 'Chave privada em formato PEM usada exclusivamente no servidor para assinatura Authenticode.',
    category: 'security',
    isSecret: true,
    inputType: 'password',
    placeholder: '-----BEGIN PRIVATE KEY-----',
  },
  {
    key: 'CODESIGN_CHAIN_PEM',
    label: 'Cadeia Intermediária Authenticode (PEM)',
    description: 'Certificados intermediários opcionais em PEM para validação da cadeia de confiança.',
    category: 'security',
    isSecret: false,
    inputType: 'textarea',
    defaultValue: '',
    placeholder: '-----BEGIN CERTIFICATE-----',
  },
  {
    key: 'CODESIGN_CERT_FILE',
    label: 'Caminho do Certificado Authenticode',
    description: 'Caminho local alternativo para o arquivo PEM do certificado público (sem "..").',
    category: 'security',
    isSecret: false,
    inputType: 'text',
    defaultValue: '',
    placeholder: '/run/secrets/codesign-cert.pem',
  },
  {
    key: 'CODESIGN_KEY_FILE',
    label: 'Caminho da Chave Privada Authenticode',
    description: 'Caminho local alternativo para o arquivo PEM da chave privada (sem "..").',
    category: 'security',
    isSecret: true,
    inputType: 'password',
    placeholder: '/run/secrets/codesign-key.pem',
  },
  // Trial License Signing (Ed25519 & HMAC)
  {
    key: 'TRIAL_SIGNING_PRIVATE_KEY_PEM',
    label: 'Chave Privada Ed25519 (Testes Grátis)',
    description:
      'Chave privada PKCS#8 em PEM usada para assinar licenças de teste e loja. Ativada imediatamente sem reiniciar.',
    category: 'security',
    isSecret: true,
    inputType: 'textarea',
    placeholder: '-----BEGIN PRIVATE KEY-----',
  },
  {
    key: 'TRIAL_HMAC_PEPPER',
    label: 'Pepper HMAC (Testes Grátis)',
    description:
      'Segredo aleatório usado para proteger o vínculo de hardware/fingerprint em licenças de teste. Ativado imediatamente.',
    category: 'security',
    isSecret: true,
    inputType: 'password',
    placeholder: 'String hexadecimal longa gerada com 1 clique',
  },
  {
    key: 'ZAPSAAS_ADDON_SECRET',
    label: 'Segredo HMAC de Add-ons (Portal Dev)',
    description:
      'Chave secreta usada para assinar webhooks e pacotes de add-ons publicados pelo Portal de Desenvolvedores.',
    category: 'security',
    isSecret: true,
    inputType: 'password',
    placeholder: 'Segredo HMAC gerado com 1 clique',
  },
];

export const ENV_VAR_SPEC_MAP: Record<string, EnvVarSpec> = ENV_VAR_SPECS.reduce(
  (acc, spec) => {
    acc[spec.key] = spec;
    return acc;
  },
  {} as Record<string, EnvVarSpec>,
);

/** System/runtime variables that must NEVER be modified from the web panel. */
export const BLOCKED_ENV_KEYS = new Set<string>([
  'PATH',
  'HOME',
  'USER',
  'LOGNAME',
  'SHELL',
  'PWD',
  'OLDPWD',
  'TMPDIR',
  'TEMP',
  'TMP',
  'IFS',
  'ENV',
  'BASH_ENV',
  'LD_PRELOAD',
  'LD_LIBRARY_PATH',
  'LD_AUDIT',
  'DYLD_INSERT_LIBRARIES',
  'DYLD_LIBRARY_PATH',
  'NODE_OPTIONS',
  'NODE_PATH',
  'NODE_EXTRA_CA_CERTS',
  'NODE_TLS_REJECT_UNAUTHORIZED',
  'ELECTRON_RUN_AS_NODE',
  'UV_THREADPOOL_SIZE',
  'GOOGLE_APPLICATION_CREDENTIALS',
  'K_SERVICE',
  'K_REVISION',
  'K_CONFIGURATION',
  'CLOUD_RUN_JOB',
  'HTTP_PROXY',
  'HTTPS_PROXY',
  'ALL_PROXY',
  'NO_PROXY',
]);

const VALID_ENV_KEY_REGEX = /^[A-Z][A-Z0-9_]{1,63}$/;
const SENSITIVE_KEY_PATTERN =
  /(SECRET|KEY|TOKEN|PASSWORD|PASS|PRIVATE|CREDENTIAL|AUTH|JWT|CERT|SIGNING)/i;
const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEnvVarKey(rawKey: string): boolean {
  return VALID_ENV_KEY_REGEX.test(rawKey.trim());
}

export function isBlockedEnvKey(rawKey: string): boolean {
  const upper = rawKey.trim().toUpperCase();
  if (BLOCKED_ENV_KEYS.has(upper)) return true;
  if (upper.startsWith('LD_') || upper.startsWith('DYLD_') || upper.startsWith('NPM_')) {
    return true;
  }
  return false;
}

export function isSensitiveEnvKey(key: string): boolean {
  const spec = ENV_VAR_SPEC_MAP[key];
  if (spec) return spec.isSecret;
  return SENSITIVE_KEY_PATTERN.test(key);
}

export function maskEnvSecretValue(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) {
    return '••••••••';
  }
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export function validateEnvVarValue(
  key: string,
  rawValue: string,
): { valid: true; value: string } | { valid: false; error: string } {
  if (typeof rawValue !== 'string') {
    return { valid: false, error: `Valor inválido para ${key}.` };
  }
  if (rawValue.includes('\0')) {
    return { valid: false, error: `O valor de ${key} contém caractere nulo inválido.` };
  }
  if (rawValue.length > 8192) {
    return { valid: false, error: `O valor de ${key} excede o limite de 8192 caracteres.` };
  }

  const spec = ENV_VAR_SPEC_MAP[key];
  const value = spec?.inputType === 'textarea' ? rawValue : rawValue.trim();

  if (!value) {
    return { valid: true, value: '' };
  }

  if (!spec) {
    return { valid: true, value };
  }

  if (spec.inputType === 'boolean') {
    const lower = value.toLowerCase();
    if (lower !== 'true' && lower !== 'false') {
      return { valid: false, error: `${key} aceita apenas "true" ou "false".` };
    }
    return { valid: true, value: lower };
  }

  if (spec.inputType === 'select' && spec.options?.length) {
    const allowed = new Set(spec.options.map((o) => o.value));
    if (!allowed.has(value)) {
      return {
        valid: false,
        error: `${key} deve ser um dos valores permitidos: ${Array.from(allowed).join(', ')}.`,
      };
    }
    return { valid: true, value };
  }

  if (spec.inputType === 'number') {
    const parsed = Number(value);
    if (!Number.isInteger(parsed)) {
      return { valid: false, error: `${key} deve ser um número inteiro válido.` };
    }
    if (spec.minNumber !== undefined && parsed < spec.minNumber) {
      return { valid: false, error: `${key} não pode ser menor que ${spec.minNumber}.` };
    }
    if (spec.maxNumber !== undefined && parsed > spec.maxNumber) {
      return { valid: false, error: `${key} não pode ser maior que ${spec.maxNumber}.` };
    }
    return { valid: true, value: String(parsed) };
  }

  if (spec.inputType === 'url') {
    try {
      const parsed = new URL(value);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return { valid: false, error: `${key} deve começar com http:// ou https://.` };
      }
      return { valid: true, value: parsed.toString().replace(/\/$/, '') };
    } catch {
      return { valid: false, error: `${key} deve ser uma URL válida (ex: https://seudominio.com.br).` };
    }
  }

  if (spec.inputType === 'email_list') {
    const emails = value
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    if (emails.length === 0) {
      return { valid: false, error: `${key} deve conter ao menos um e-mail válido.` };
    }
    for (const email of emails) {
      if (!SIMPLE_EMAIL_REGEX.test(email)) {
        return { valid: false, error: `E-mail inválido em ${key}: "${email}".` };
      }
    }
    return { valid: true, value: Array.from(new Set(emails)).join(',') };
  }

  if (key === 'TENANT_KEY_ENCRYPTION_SECRET' && value.length < 16) {
    return {
      valid: false,
      error: 'TENANT_KEY_ENCRYPTION_SECRET deve ter no mínimo 16 caracteres para criptografia AES-256.',
    };
  }

  if (key === 'CODESIGN_CERT_FILE' || key === 'CODESIGN_KEY_FILE' || key === 'SQLITE_DATABASE_PATH') {
    if (/(^|[\\/])\.\.([\\/]|$)/.test(value) || /[\r\n]/.test(value)) {
      return {
        valid: false,
        error: `${key} não pode conter sequências de navegação ".." ou quebras de linha.`,
      };
    }
  }

  if (key === 'DATABASE_URL' && !/^postgres(ql)?:\/\//i.test(value)) {
    return {
      valid: false,
      error: 'DATABASE_URL deve começar com postgresql:// ou postgres://.',
    };
  }

  if (key === 'REDIS_URL' && !/^rediss?:\/\//i.test(value)) {
    return {
      valid: false,
      error: 'REDIS_URL deve começar com redis:// ou rediss://.',
    };
  }

  if (key === 'MONGODB_URI' && !/^mongodb(\+srv)?:\/\//i.test(value)) {
    return {
      valid: false,
      error: 'MONGODB_URI deve começar com mongodb:// ou mongodb+srv://.',
    };
  }

  if (key === 'LIBSQL_URL' && !/^(libsql|https?):\/\//i.test(value)) {
    return {
      valid: false,
      error: 'LIBSQL_URL deve começar com libsql://, https:// ou http://.',
    };
  }

  if (
    key === 'CLOUD_SQL_INSTANCE_CONNECTION_NAME' &&
    !/^[a-z0-9-]+:[a-z0-9-]+:[a-z0-9-]+$/i.test(value)
  ) {
    return {
      valid: false,
      error: 'CLOUD_SQL_INSTANCE_CONNECTION_NAME deve seguir o formato projeto:regiao:instancia.',
    };
  }

  return { valid: true, value };
}

export function formatDotEnvValue(value: string): string {
  if (value === '') return '';
  const needsQuotes =
    /[\s#"'`\\=\n\r]/.test(value) || value.startsWith(' ') || value.endsWith(' ');
  if (!needsQuotes) return value;
  const escaped = value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n');
  return `"${escaped}"`;
}

export function parseDotEnvContent(content: string): Record<string, string> {
  const result: Record<string, string> = {};
  const lines = content.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const cleanedLine = line.startsWith('export ') ? line.slice(7).trim() : line;
    const eqIndex = cleanedLine.indexOf('=');
    if (eqIndex <= 0) continue;

    const key = cleanedLine.slice(0, eqIndex).trim();
    if (!VALID_ENV_KEY_REGEX.test(key)) continue;

    let rawVal = cleanedLine.slice(eqIndex + 1).trim();
    if (rawVal.startsWith('"') && rawVal.endsWith('"') && rawVal.length >= 2) {
      rawVal = rawVal
        .slice(1, -1)
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, '\r')
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, '\\');
    } else if (rawVal.startsWith("'") && rawVal.endsWith("'") && rawVal.length >= 2) {
      rawVal = rawVal.slice(1, -1);
    } else {
      const hashIdx = rawVal.indexOf(' #');
      if (hashIdx !== -1) {
        rawVal = rawVal.slice(0, hashIdx).trim();
      }
    }

    result[key] = rawVal;
  }

  return result;
}

export function serializeDotEnvUpdate(
  existingContent: string,
  updates: Record<string, string>,
  clearKeys: string[] = [],
): string {
  const clearSet = new Set(clearKeys);
  const remainingUpdates = new Map<string, string>(Object.entries(updates));
  const lines = existingContent ? existingContent.split(/\r?\n/) : [];
  const outputLines: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      outputLines.push(rawLine);
      continue;
    }

    const withoutExport = trimmed.startsWith('export ') ? trimmed.slice(7).trim() : trimmed;
    const eqIndex = withoutExport.indexOf('=');
    if (eqIndex <= 0) {
      outputLines.push(rawLine);
      continue;
    }

    const key = withoutExport.slice(0, eqIndex).trim();
    if (clearSet.has(key)) {
      if (ENV_VAR_SPEC_MAP[key]) {
        outputLines.push(`${key}=`);
      }
      // Custom keys in clearSet are omitted completely
      remainingUpdates.delete(key);
      continue;
    }

    if (remainingUpdates.has(key)) {
      const nextValue = remainingUpdates.get(key) ?? '';
      outputLines.push(`${key}=${formatDotEnvValue(nextValue)}`);
      remainingUpdates.delete(key);
      continue;
    }

    outputLines.push(rawLine);
  }

  // Trim trailing blank lines before appending new keys
  while (outputLines.length > 0 && outputLines[outputLines.length - 1] === '') {
    outputLines.pop();
  }

  for (const [key, value] of remainingUpdates.entries()) {
    outputLines.push(`${key}=${formatDotEnvValue(value)}`);
  }

  return `${outputLines.join('\n')}\n`;
}

export type EnvQuickFilter = 'all' | 'configured' | 'unset' | 'secrets' | 'restart' | 'dirty';

function escapeEnvCsvCell(raw: unknown): string {
  let str = String(raw ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildEnvAuditCsv(items: EnvVarPublicItem[]): string {
  const headers = [
    'Chave',
    'Rotulo',
    'Categoria',
    'Origem',
    'Configurada',
    'Segredo',
    'ExigeReinicio',
    'ValorMascarado',
  ];

  const rows = items.map((item) => {
    const safeVal = item.isSecret
      ? item.configured
        ? item.maskedValue || '••••••••'
        : ''
      : item.value;
    return [
      item.key,
      item.label,
      item.category,
      item.source,
      item.configured ? 'sim' : 'nao',
      item.isSecret ? 'sim' : 'nao',
      item.requiresRestart ? 'sim' : 'nao',
      safeVal,
    ]
      .map(escapeEnvCsvCell)
      .join(',');
  });

  return `\uFEFF${headers.join(',')}\r\n${rows.join('\r\n')}\r\n`;
}

export function buildSanitizedEnvTemplate(items: EnvVarPublicItem[]): string {
  const lines: string[] = [
    '# ZapSaaSPro — Snapshot sanitizado do .env (segredos mascarados)',
  ];
  for (const item of items) {
    if (item.isSecret) {
      lines.push(`${item.key}=${item.configured ? item.maskedValue || '••••••••' : ''}`);
    } else {
      lines.push(`${item.key}=${formatDotEnvValue(item.value)}`);
    }
  }
  return `${lines.join('\n')}\n`;
}
