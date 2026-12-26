import {
  type EnvVarPublicItem,
  isSensitiveEnvKey,
  validateEnvVarValue,
} from './envConfig.js';

export type EnvSecretGeneratorKind = 'license_key' | 'hex48' | 'hex64' | 'token32' | 'ed25519_pem';

export interface EnvQuickPresetOption {
  id: string;
  label: string;
  value: string;
  description: string;
  recommended?: boolean;
  /** Marks values that deserve an explicit confirmation hint (e.g. disabling Super Admin). */
  caution?: string;
}

export interface EnvExternalDocLink {
  label: string;
  url: string;
}

export interface EnvVarQuickConfigMeta {
  key: string;
  presets: EnvQuickPresetOption[];
  generator?: {
    kind: EnvSecretGeneratorKind;
    buttonLabel: string;
    helperText: string;
  };
  externalLink?: EnvExternalDocLink;
  /** Hint shown inside the pop-up modal explaining the fastest way to configure this variable. */
  quickTip: string;
  /** Optional safe 1-click button descriptor for inline use in the list row. */
  rowOneClick?: {
    label: string;
    kind: 'apply_value' | 'generate_secret' | 'open_modal';
    value?: string;
    title: string;
  };
}

export interface EnvQuickApplySafetyResult {
  allowed: boolean;
  error?: string;
  normalizedValue: string;
  requiresConfirm: boolean;
  confirmMessage?: string;
}

const SAFE_HEX_CHARS = '0123456789abcdef';
const SAFE_LICENSE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SAFE_TOKEN_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';

function defaultGetRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
    return bytes;
  }
  throw new Error('Gerador criptográfico seguro (Web Crypto) indisponível neste navegador.');
}

/**
 * Generates a cryptographically strong secret using CSPRNG (`crypto.getRandomValues`).
 * Never uses `Math.random()`. Accepts an optional byte generator for deterministic unit tests.
 */
export function generateSecureEnvSecret(
  kind: EnvSecretGeneratorKind,
  getRandomBytes: (len: number) => Uint8Array = defaultGetRandomBytes,
): string {
  if (kind === 'license_key') {
    const raw = getRandomBytes(12);
    const chars = Array.from(raw, (b) => SAFE_LICENSE_CHARS[b % SAFE_LICENSE_CHARS.length]).join('');
    return `ZAP-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
  }

  if (kind === 'hex48' || kind === 'hex64') {
    const len = kind === 'hex64' ? 64 : 48;
    const raw = getRandomBytes(len);
    return Array.from(raw, (b) => SAFE_HEX_CHARS[b & 0x0f]).join('');
  }

  if (kind === 'ed25519_pem') {
    throw new Error('Chaves Ed25519 são geradas diretamente no servidor por segurança.');
  }

  // token32: 40 URL-safe characters (~240 bits of entropy)
  const raw = getRandomBytes(40);
  return Array.from(raw, (b) => SAFE_TOKEN_CHARS[b % SAFE_TOKEN_CHARS.length]).join('');
}

export function isSafeHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export interface QuickConfigContext {
  currentOrigin?: string;
  currentAdminEmail?: string;
}

const STATIC_QUICK_META: Record<string, Omit<EnvVarQuickConfigMeta, 'key' | 'rowOneClick'>> = {
  NODE_ENV: {
    presets: [
      {
        id: 'prod',
        label: 'Produção (Recomendado)',
        value: 'production',
        description: 'Otimiza performance, desativa logs de debug e reforça cookies seguros.',
        recommended: true,
      },
      {
        id: 'dev',
        label: 'Desenvolvimento',
        value: 'development',
        description: 'Exibe diagnósticos detalhados para testes locais.',
      },
      {
        id: 'test',
        label: 'Testes',
        value: 'test',
        description: 'Modo isolado para execução de testes automatizados.',
      },
    ],
    quickTip: 'Em servidores publicados, mantenha sempre "production". Exige reinício do Node.js.',
  },
  PORT: {
    presets: [
      {
        id: 'p3000',
        label: 'Porta 3000 (Padrão)',
        value: '3000',
        description: 'Padrão do ZapSaaSPro em Docker, VPS e desenvolvimento.',
        recommended: true,
      },
      {
        id: 'p8080',
        label: 'Porta 8080 (Cloud Run)',
        value: '8080',
        description: 'Padrão usado pelo Google Cloud Run e diversos PaaS.',
      },
      {
        id: 'p3001',
        label: 'Porta 3001',
        value: '3001',
        description: 'Útil se a porta 3000 já estiver ocupada por outro serviço.',
      },
      {
        id: 'p4000',
        label: 'Porta 4000',
        value: '4000',
        description: 'Alternativa comum para ambientes dedicados.',
      },
    ],
    quickTip: 'Alterar a porta exige reiniciar o servidor e ajustar seu proxy reverso (Nginx/Cloudflare).',
  },
  SUPER_ADMIN_URL: {
    presets: [],
    quickTip: 'Use a URL HTTPS pública final do seu painel para que instaladores e webhooks apontem corretamente.',
  },
  APP_URL: {
    presets: [],
    quickTip: 'Define a origem pública principal usada em CORS, links de retorno e webhooks da API.',
  },
  FIREBASE_PROJECT_ID: {
    presets: [],
    externalLink: {
      label: 'Abrir Firebase Console',
      url: 'https://console.firebase.google.com/',
    },
    quickTip: 'Copie o Project ID exato nas Configurações do Projeto no Firebase Console.',
  },
  AI_SELECTED: {
    presets: [
      {
        id: 'gemini',
        label: 'Google Gemini (Recomendado)',
        value: 'GEMINI',
        description: 'Melhor custo-benefício com suporte nativo a áudio, visão e respostas rápidas.',
        recommended: true,
      },
      {
        id: 'openai',
        label: 'OpenAI GPT',
        value: 'OPENAI',
        description: 'Usa modelos GPT e Assistants da OpenAI como motor principal.',
      },
    ],
    quickTip: 'Você pode alternar o provedor com um clique e manter as duas chaves configuradas como fallback.',
  },
  BOT_NICHE: {
    presets: [
      { id: 'consorcio', label: 'Consórcio', value: 'consorcio', description: 'Simulações e cartas de crédito.', recommended: true },
      { id: 'delivery', label: 'Delivery & Restaurante', value: 'delivery', description: 'Cardápio, pedidos e taxa de entrega.' },
      { id: 'barbearia', label: 'Barbearia & Salão', value: 'barbearia', description: 'Agendamento de horários e serviços.' },
      { id: 'clinica', label: 'Clínica & Saúde', value: 'clinica', description: 'Triagem e marcação de consultas.' },
      { id: 'ecommerce', label: 'E-commerce & Loja', value: 'ecommerce', description: 'Catálogo, frete e checkout PIX.' },
      { id: 'imobiliaria', label: 'Imobiliária', value: 'imobiliaria', description: 'Qualificação de imóveis e visitas.' },
      { id: 'advocacia', label: 'Advocacia', value: 'advocacia', description: 'Triagem jurídica e agendamento.' },
    ],
    quickTip: 'Define o segmento padrão carregado quando um novo ambiente ainda não escolheu nicho.',
  },
  GEMINI_API_KEY: {
    presets: [],
    externalLink: {
      label: 'Gerar chave no Google AI Studio',
      url: 'https://aistudio.google.com/apikey',
    },
    quickTip: 'Crie sua chave no Google AI Studio e cole aqui. Ela será gravada apenas no servidor (permissão 0600).',
  },
  GEMINI_KEY: {
    presets: [],
    externalLink: {
      label: 'Gerar chave no Google AI Studio',
      url: 'https://aistudio.google.com/apikey',
    },
    quickTip: 'Alias legado opcional. Se GEMINI_API_KEY já estiver preenchida, não precisa repetir aqui.',
  },
  GEMINI_MODEL: {
    presets: [
      {
        id: 'g4h',
        label: 'gemini-4-hydrogen (Padrão)',
        value: 'gemini-4-hydrogen',
        description: 'Rápido, moderno e excelente para atendimento comercial no WhatsApp.',
        recommended: true,
      },
      {
        id: 'g25f',
        label: 'gemini-2.5-flash',
        value: 'gemini-2.5-flash',
        description: 'Baixíssima latência e custo reduzido para alto volume.',
      },
      {
        id: 'g25p',
        label: 'gemini-2.5-pro',
        value: 'gemini-2.5-pro',
        description: 'Maior capacidade de raciocínio para vendas consultivas complexas.',
      },
    ],
    quickTip: 'Escolha um preset pronto ou digite qualquer alias de modelo suportado pela sua chave Gemini.',
  },
  GEMINI_PROMPT: {
    presets: [
      {
        id: 'comercial',
        label: 'Consultor Comercial',
        value: 'Você é um consultor comercial cordial, objetivo e persuasivo no WhatsApp. Responda em português do Brasil, entenda a necessidade do cliente e conduza para o fechamento.',
        description: 'Ideal para vendas consultivas e qualificação de leads.',
        recommended: true,
      },
      {
        id: 'delivery',
        label: 'Atendente de Delivery',
        value: 'Você é um atendente ágil de delivery no WhatsApp. Ajude o cliente a escolher itens do cardápio, confirme endereço, forma de pagamento e prazo estimado com clareza.',
        description: 'Focado em pedidos rápidos e confirmação de entrega.',
      },
      {
        id: 'agendamento',
        label: 'Recepcionista & Agendamento',
        value: 'Você é um assistente de agendamento educado e organizado. Colete serviço desejado, melhor dia/horário e nome do cliente antes de confirmar o atendimento.',
        description: 'Ótimo para clínicas, barbearias, escritórios e serviços.',
      },
    ],
    quickTip: 'Este prompt só atua como reserva global quando um workspace não definiu instruções próprias.',
  },
  OPENAI_KEY: {
    presets: [],
    externalLink: {
      label: 'Abrir API Keys da OpenAI',
      url: 'https://platform.openai.com/api-keys',
    },
    quickTip: 'Cole uma chave iniciada por "sk-". Ela nunca volta em texto puro para o navegador.',
  },
  OPENAI_ASSISTANT: {
    presets: [],
    externalLink: {
      label: 'Abrir Assistants da OpenAI',
      url: 'https://platform.openai.com/assistants',
    },
    quickTip: 'Opcional. Use apenas se quiser delegar respostas para um Assistant fixo ("asst_...").',
  },
  OPENAI_MODEL: {
    presets: [
      {
        id: 'o4m',
        label: 'gpt-4o-mini (Recomendado)',
        value: 'gpt-4o-mini',
        description: 'Rápido e econômico para atendimento contínuo no WhatsApp.',
        recommended: true,
      },
      {
        id: 'o4',
        label: 'gpt-4o',
        value: 'gpt-4o',
        description: 'Qualidade máxima para negociações e respostas complexas.',
      },
      {
        id: 'o41m',
        label: 'gpt-4.1-mini',
        value: 'gpt-4.1-mini',
        description: 'Excelente aderência a instruções comerciais.',
      },
    ],
    quickTip: 'Usado quando AI_SELECTED estiver configurado como OPENAI.',
  },
  SESSIONS: {
    presets: [
      { id: 's1', label: '1 sessão (principal)', value: 'principal', description: 'Padrão simples com um número de WhatsApp.', recommended: true },
      { id: 's2', label: '2 sessões (principal + comercial)', value: 'principal,comercial', description: 'Separa atendimento inicial e equipe comercial.' },
      { id: 's3', label: '3 sessões (principal + vendas + suporte)', value: 'principal,vendas,suporte', description: 'Operação completa multi-departamento.' },
    ],
    quickTip: 'Separe os nomes das sessões por vírgula e sem espaços. Exige reinício do servidor.',
  },
  LICENSE_REQUIRED: {
    presets: [
      { id: 'lr_true', label: 'Ativar exigência (true)', value: 'true', description: 'Bloqueia tenants sem licença validada (recomendado em produção).', recommended: true },
      { id: 'lr_false', label: 'Desativar exigência (false)', value: 'false', description: 'Libera testes internos sem bloqueio de licença.' },
    ],
    quickTip: 'Controle instantâneo da política de licenciamento do servidor.',
  },
  LICENSE_KEY: {
    presets: [],
    generator: {
      kind: 'license_key',
      buttonLabel: 'Gerar licença ZAP-XXXX',
      helperText: 'Cria uma chave aleatória segura no formato ZAP-XXXX-XXXX-XXXX via Web Crypto.',
    },
    quickTip: 'Gere uma nova chave com um clique ou cole a licença oficial emitida para esta instância.',
  },
  LICENSE_GRACE_HOURS: {
    presets: [
      { id: 'g72', label: '72 horas (3 dias — Padrão)', value: '72', description: 'Equilíbrio ideal contra quedas temporárias de internet.', recommended: true },
      { id: 'g24', label: '24 horas (1 dia)', value: '24', description: 'Controle mais rígido para operações online.' },
      { id: 'g168', label: '168 horas (7 dias)', value: '168', description: 'Boa tolerância para clientes com rede instável.' },
      { id: 'g720', label: '720 horas (30 dias)', value: '720', description: 'Carência estendida para contratos mensais.' },
      { id: 'g0', label: '0 horas (Sem carência)', value: '0', description: 'Exige validação imediata sempre que consultada.' },
    ],
    quickTip: 'Define quanto tempo o agente desktop continua ativo caso perca contato com o servidor.',
  },
  LICENSE_ONLY_MODE: {
    presets: [
      { id: 'lo_false', label: 'SaaS Completo (false)', value: 'false', description: 'Mantém painel, CRM, WhatsApp e licenças ativos neste servidor.', recommended: true },
      { id: 'lo_true', label: 'Apenas Licenças (true)', value: 'true', description: 'Restringe o servidor exclusivamente à apuração e saúde de licenças.', caution: 'Atenção: ao ativar LICENSE_ONLY_MODE=true, rotas de SaaS/CRM/WhatsApp serão bloqueadas neste nó.' },
    ],
    quickTip: 'Use "true" somente em servidores satélites dedicados a apurar licenças (túnel/Cloud Run).',
  },
  LICENSE_TUNNEL_SUBDOMAIN: {
    presets: [
      { id: 'sub1', label: 'licencas.suaempresa.com.br', value: 'licencas.suaempresa.com.br', description: 'Subdomínio mais claro para clientes e agentes desktop.', recommended: true },
      { id: 'sub2', label: 'auth.suaempresa.com.br', value: 'auth.suaempresa.com.br', description: 'Opção curta para endpoints de autenticação/licença.' },
    ],
    externalLink: {
      label: 'Abrir Cloudflare Zero Trust',
      url: 'https://one.dash.cloudflare.com/',
    },
    quickTip: 'Troque "suaempresa.com.br" pelo seu domínio real configurado no Cloudflare Tunnel (sem https://).',
  },
  LICENSE_SERVER_URL: {
    presets: [],
    quickTip: 'Copie este mesmo valor para a variável LICENSE_SERVER_URL no GitHub Actions antes de compilar o .exe público.',
  },
  ZAPSAASPRO_LICENSE_SERVER_URL: {
    presets: [],
    quickTip: 'Aponta o heartbeat e o portal /licenca desta instalação para o seu servidor central do Super Admin.',
  },
  LICENSE_UPSTREAM_URL: {
    presets: [],
    quickTip: 'Informe a URL HTTPS do Super Admin principal usada pelos nós serverless de validação de licenças.',
  },
  EXTENSION_BASE_URL: {
    presets: [
      { id: 'ext_def', label: 'https://zapsaaspro.com.br', value: 'https://zapsaaspro.com.br', description: 'URL padrão da extensão WhatsApp Web.' },
    ],
    quickTip: 'Define a URL pré-preenchida ao gerar o pacote ZIP da extensão do WhatsApp Web.',
  },
  CLOUDFLARE_TUNNEL_TOKEN: {
    presets: [],
    externalLink: {
      label: 'Gerar token no Cloudflare Zero Trust',
      url: 'https://one.dash.cloudflare.com/',
    },
    quickTip: 'Em Zero Trust → Networks → Tunnels, crie o túnel e cole aqui apenas o token secreto.',
  },
  LICENSE_NODE_REQUIRE_TOKEN: {
    presets: [
      { id: 'nt_true', label: 'Exigir token (true)', value: 'true', description: 'Recomendado em produção: protege auditorias e heartbeats do nó.', recommended: true },
      { id: 'nt_false', label: 'Não exigir token (false)', value: 'false', description: 'Use apenas em laboratório local isolado.' },
    ],
    quickTip: 'Configure junto com LICENSE_NODE_TOKEN para blindar o nó de apuração de licenças.',
  },
  LICENSE_NODE_TOKEN: {
    presets: [],
    generator: {
      kind: 'hex48',
      buttonLabel: 'Gerar token seguro (48 hex)',
      helperText: 'Gera um segredo criptográfico de 192 bits para autenticar o nó de licenças.',
    },
    quickTip: 'Clique em gerar e aplicar para criar um segredo forte instantaneamente.',
  },
  INSTABOX_LICENSE_ENABLED: {
    presets: [
      { id: 'ib_false', label: 'Desativado (false)', value: 'false', description: 'Valida licenças usando o próprio servidor atual.', recommended: true },
      { id: 'ib_true', label: 'Sob demanda (true)', value: 'true', description: 'Liga a máquina Instabox antes de validar e desliga ao terminar.' },
    ],
    quickTip: 'Ideal para economizar custos mantendo a apuração de licenças desligada quando ociosa.',
  },
  INSTABOX_API_KEY: {
    presets: [],
    externalLink: {
      label: 'Acessar painel Instabox',
      url: 'https://instabox.sh/',
    },
    quickTip: 'Cole a chave iniciada por "ibk_". Ela fica restrita ao backend.',
  },
  INSTABOX_MACHINE_NAME: {
    presets: [
      { id: 'im1', label: 'cheff (Padrão)', value: 'cheff', description: 'Nome padrão configurado para apuração de licenças.', recommended: true },
      { id: 'im2', label: 'licencas', value: 'licencas', description: 'Alternativa descritiva para máquina dedicada.' },
      { id: 'im3', label: 'zapsaas-lic', value: 'zapsaas-lic', description: 'Prefixo do projeto para múltiplas máquinas.' },
    ],
    quickTip: 'Usado para localizar automaticamente o ID da máquina se INSTABOX_MACHINE_ID estiver vazio.',
  },
  INSTABOX_MACHINE_ID: {
    presets: [],
    externalLink: {
      label: 'Ver máquinas no Instabox',
      url: 'https://instabox.sh/',
    },
    quickTip: 'Opcional. Preencha apenas se quiser fixar um ID específico (mch_...).',
  },
  INSTABOX_SHUTDOWN_MODE: {
    presets: [
      { id: 'sm_stop', label: 'stop (Economia máxima)', value: 'stop', description: 'Desliga totalmente a máquina após concluir a validação.', recommended: true },
      { id: 'sm_susp', label: 'suspend (Retomada rápida)', value: 'suspend', description: 'Pausa a máquina preservando memória para acordar mais rápido.' },
    ],
    quickTip: 'Use "stop" se a prioridade for menor custo possível.',
  },
  INSTABOX_AUTO_STOP_SECONDS: {
    presets: [
      { id: 'as0', label: '0s (Imediato — Padrão)', value: '0', description: 'Desliga logo após terminar cada apuração.', recommended: true },
      { id: 'as30', label: '30 segundos', value: '30', description: 'Aguarda requisições em rajada antes de desligar.' },
      { id: 'as60', label: '60 segundos', value: '60', description: 'Mantém aquecido por 1 minuto.' },
      { id: 'as300', label: '300 segundos (5 min)', value: '300', description: 'Reduz ciclos de liga/desliga em picos de uso.' },
    ],
    quickTip: 'Quanto menor o tempo, menor o custo de execução sob demanda.',
  },
  INSTABOX_API_BASE_URL: {
    presets: [
      { id: 'ib_url', label: 'API Oficial Instabox', value: 'https://api.instabox.sh', description: 'Endpoint HTTPS oficial recomendado.', recommended: true },
    ],
    quickTip: 'Mantenha o endereço oficial HTTPS da Instabox.',
  },
  SUPER_ADMIN_ENABLED: {
    presets: [
      { id: 'sa_true', label: 'Habilitado (true)', value: 'true', description: 'Mantém o painel e rotas de Super Admin ativos.', recommended: true },
      {
        id: 'sa_false',
        label: 'Desabilitado (false)',
        value: 'false',
        description: 'Bloqueia o console Super Admin neste servidor.',
        caution: 'Atenção: desativar SUPER_ADMIN_ENABLED bloqueará o seu próprio acesso a este painel até reativar no servidor.',
      },
    ],
    quickTip: 'Mantenha "true" se você administra o sistema por este painel web.',
  },
  SUPER_ADMIN_EMAILS: {
    presets: [],
    quickTip: 'Separe múltiplos e-mails Google por vírgula. Cuidado para não remover o seu próprio e-mail!',
  },
  TENANT_KEY_ENCRYPTION_SECRET: {
    presets: [],
    generator: {
      kind: 'hex64',
      buttonLabel: 'Gerar chave AES-256 (64 hex)',
      helperText: 'Gera uma chave criptográfica forte de 256 bits para proteger segredos em disco.',
    },
    quickTip: 'Alterar esta chave exige reinício e afeta a leitura de segredos já criptografados com a chave anterior.',
  },
  STRIPE_SECRET_KEY: {
    presets: [],
    externalLink: {
      label: 'Abrir chaves no Stripe Dashboard',
      url: 'https://dashboard.stripe.com/apikeys',
    },
    quickTip: 'Use "sk_test_..." para testes ou "sk_live_..." em produção.',
  },
  STRIPE_WEBHOOK_SECRET: {
    presets: [],
    externalLink: {
      label: 'Abrir Webhooks no Stripe',
      url: 'https://dashboard.stripe.com/webhooks',
    },
    quickTip: 'Copie o Signing secret ("whsec_...") do endpoint cadastrado no Stripe.',
  },
  MERCADOPAGO_ACCESS_TOKEN: {
    presets: [],
    externalLink: {
      label: 'Abrir credenciais Mercado Pago',
      url: 'https://www.mercadopago.com.br/developers/panel/app',
    },
    quickTip: 'Copie o Access Token ("APP_USR-...") da sua aplicação em Produção ou Teste.',
  },
  MERCADOPAGO_WEBHOOK_SECRET: {
    presets: [],
    generator: {
      kind: 'hex48',
      buttonLabel: 'Gerar segredo HMAC (48 hex)',
      helperText: 'Cria um segredo forte caso esteja configurando assinatura própria.',
    },
    externalLink: {
      label: 'Abrir Webhooks Mercado Pago',
      url: 'https://www.mercadopago.com.br/developers/panel/app',
    },
    quickTip: 'Cole a chave secreta exibida nas notificações Webhook do Mercado Pago.',
  },
  PIX_WEBHOOK_SECRET: {
    presets: [],
    generator: {
      kind: 'hex48',
      buttonLabel: 'Gerar segredo PIX (48 hex)',
      helperText: 'Gera uma chave HMAC-SHA256 aleatória segura para validar baixas PIX.',
    },
    quickTip: 'Gere com um clique e replique o mesmo segredo no seu provedor/gateway PIX.',
  },
  SUPABASE_URL: {
    presets: [],
    externalLink: {
      label: 'Abrir Supabase Dashboard',
      url: 'https://supabase.com/dashboard',
    },
    quickTip: 'Em Project Settings → API, copie a Project URL (https://xxxx.supabase.co).',
  },
  SUPABASE_ANON_KEY: {
    presets: [],
    externalLink: {
      label: 'Abrir chaves no Supabase',
      url: 'https://supabase.com/dashboard',
    },
    quickTip: 'Em Project Settings → API, copie a chave "anon public" (JWT).',
  },
  SUPABASE_SERVICE_ROLE_KEY: {
    presets: [],
    externalLink: {
      label: 'Abrir chaves no Supabase',
      url: 'https://supabase.com/dashboard',
    },
    quickTip: 'Chave privilegiada: mantenha exclusivamente no servidor e nunca compartilhe no frontend.',
  },
  GITHUB_TOKEN: {
    presets: [],
    externalLink: {
      label: 'Criar token no GitHub',
      url: 'https://github.com/settings/tokens',
    },
    quickTip: 'Prefira um Fine-grained Token com permissão mínima necessária (Contents/Actions).',
  },
  CODESIGN_CERT_PEM: {
    presets: [],
    quickTip: 'Cole o certificado público completo (incluindo BEGIN/END CERTIFICATE) para assinar o .exe.',
  },
  CODESIGN_KEY_PEM: {
    presets: [],
    quickTip: 'Cole a chave privada PEM correspondente ao certificado Authenticode. Fica protegida no servidor.',
  },
  CODESIGN_CHAIN_PEM: {
    presets: [],
    quickTip: 'Opcional. Cole aqui os certificados intermediários emitidos pela autoridade certificadora.',
  },
  CODESIGN_CERT_FILE: {
    presets: [
      { id: 'cf1', label: '/run/secrets/codesign-cert.pem', value: '/run/secrets/codesign-cert.pem', description: 'Caminho padrão recomendado para containers Docker/Cloud Run.', recommended: true },
    ],
    quickTip: 'Alternativa ao PEM direto no .env. Não utilize ".." no caminho.',
  },
  CODESIGN_KEY_FILE: {
    presets: [
      { id: 'kf1', label: '/run/secrets/codesign-key.pem', value: '/run/secrets/codesign-key.pem', description: 'Caminho padrão recomendado para segredos montados em runtime.', recommended: true },
    ],
    quickTip: 'Alternativa ao PEM direto no .env. Proteja o arquivo no servidor com permissão 0600.',
  },
  TRIAL_SIGNING_PRIVATE_KEY_PEM: {
    presets: [],
    generator: {
      kind: 'ed25519_pem',
      buttonLabel: 'Gerar Ed25519 no servidor',
      helperText: 'Gera um par de chaves Ed25519 (PKCS#8) diretamente no servidor, salva no .env e ativa imediatamente sem expor a chave privada no navegador.',
    },
    quickTip: 'Use o botão de 1 clique para gravar e ativar na hora uma chave Ed25519 permanente para testes e licenças da loja.',
  },
  TRIAL_HMAC_PEPPER: {
    presets: [],
    generator: {
      kind: 'hex64',
      buttonLabel: 'Gerar Pepper 64 hex',
      helperText: 'Gera um segredo hexadecimal de 256 bits para proteger fingerprints de licenças de teste.',
    },
    quickTip: 'Gere com 1 clique junto com TRIAL_SIGNING_PRIVATE_KEY_PEM para ativar imediatamente no servidor.',
  },
  ZAPSAAS_ADDON_SECRET: {
    presets: [],
    generator: {
      kind: 'hex48',
      buttonLabel: 'Gerar segredo HMAC (48 hex)',
      helperText: 'Gera uma chave forte para assinar integrações e pacotes do Portal de Desenvolvedores.',
    },
    quickTip: 'Mantenha exclusivamente no servidor e replique apenas nos serviços confiáveis que validam add-ons.',
  },
};

export function getEnvVarQuickConfigMeta(
  item: EnvVarPublicItem,
  context: QuickConfigContext = {},
): EnvVarQuickConfigMeta {
  const base = STATIC_QUICK_META[item.key];
  const presets: EnvQuickPresetOption[] = base ? [...base.presets] : [];

  // Dynamic smart presets for panel, app, license server, upstream & extension URLs
  const ORIGIN_PRESET_KEYS = new Set([
    'SUPER_ADMIN_URL',
    'APP_URL',
    'LICENSE_SERVER_URL',
    'ZAPSAASPRO_LICENSE_SERVER_URL',
    'LICENSE_UPSTREAM_URL',
    'EXTENSION_BASE_URL',
  ]);
  if (ORIGIN_PRESET_KEYS.has(item.key) && context.currentOrigin) {
    try {
      const originUrl = new URL(context.currentOrigin);
      if (originUrl.protocol === 'https:' || originUrl.protocol === 'http:') {
        const normalizedOrigin = originUrl.origin;
        const isPreview = /ais-dev-|localhost|127\.0\.0\.1/i.test(originUrl.hostname);
        presets.unshift({
          id: 'current_origin',
          label: isPreview ? 'Usar URL atual (prévia)' : 'Usar URL atual do painel',
          value: normalizedOrigin,
          description: isPreview
            ? `Detectado: ${normalizedOrigin} (em produção, troque pelo domínio definitivo).`
            : `Detectado automaticamente: ${normalizedOrigin}`,
          recommended: !isPreview,
          caution: isPreview
            ? 'Este endereço parece ser temporário/local. Para instaladores de clientes, prefira um domínio HTTPS definitivo.'
            : undefined,
        });
      }
    } catch {
      // ignore invalid origin
    }
  }

  // Dynamic smart presets for SUPER_ADMIN_EMAILS
  if (item.key === 'SUPER_ADMIN_EMAILS') {
    const emailCandidate = (context.currentAdminEmail || 'r9cliente@gmail.com').trim().toLowerCase();
    if (emailCandidate && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailCandidate)) {
      presets.push({
        id: 'primary_admin',
        label: `Definir apenas ${emailCandidate}`,
        value: emailCandidate,
        description: 'Garante acesso exclusivo para esta conta Google principal.',
        recommended: true,
      });
      const existing = item.value
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);
      if (existing.length > 0 && !existing.includes(emailCandidate)) {
        const merged = Array.from(new Set([...existing, emailCandidate])).join(',');
        presets.push({
          id: 'append_admin',
          label: `Adicionar ${emailCandidate} à lista`,
          value: merged,
          description: `Mantém os atuais e inclui ${emailCandidate}.`,
        });
      }
    }
  }

  // Fallback presets for spec select/boolean items without custom metadata
  if (presets.length === 0 && item.inputType === 'select' && item.options?.length) {
    for (const opt of item.options) {
      presets.push({
        id: `opt_${opt.value}`,
        label: opt.label,
        value: opt.value,
        description: `Define ${item.key}=${opt.value}.`,
        recommended: opt.value === item.defaultValue,
      });
    }
  }

  if (presets.length === 0 && item.inputType === 'boolean') {
    presets.push(
      {
        id: 'bool_true',
        label: 'Ativar (true)',
        value: 'true',
        description: `Define ${item.key}=true imediatamente.`,
        recommended: item.defaultValue === 'true',
      },
      {
        id: 'bool_false',
        label: 'Desativar (false)',
        value: 'false',
        description: `Define ${item.key}=false imediatamente.`,
        recommended: item.defaultValue === 'false',
      },
    );
  }

  // Auto-generator for any custom variable detected as secret
  const generator =
    base?.generator ??
    (item.isCustom && isSensitiveEnvKey(item.key)
      ? {
          kind: 'token32' as const,
          buttonLabel: 'Gerar segredo aleatório',
          helperText: 'Gera um token URL-safe de alta entropia via Web Crypto.',
        }
      : undefined);

  const safeExternalLink =
    base?.externalLink && isSafeHttpsUrl(base.externalLink.url) ? base.externalLink : undefined;

  // Determine the smartest 1-click row shortcut
  let rowOneClick: EnvVarQuickConfigMeta['rowOneClick'];
  if (item.inputType === 'boolean') {
    const current = (item.value || item.defaultValue || 'false').toLowerCase() === 'true';
    const nextVal = current ? 'false' : 'true';
    if (item.key === 'SUPER_ADMIN_ENABLED' && nextVal === 'false') {
      rowOneClick = {
        label: 'Opções',
        kind: 'open_modal',
        title: 'Abrir opções com alerta de segurança',
      };
    } else if (item.key === 'LICENSE_ONLY_MODE' && nextVal === 'true') {
      rowOneClick = {
        label: 'Opções',
        kind: 'open_modal',
        title: 'Abrir opções com alerta de modo exclusivo',
      };
    } else {
      rowOneClick = {
        label: nextVal === 'true' ? 'Ativar' : 'Desativar',
        kind: 'apply_value',
        value: nextVal,
        title: `Definir ${item.key}=${nextVal} com um clique`,
      };
    }
  } else if (generator && !item.configured) {
    rowOneClick = {
      label: 'Gerar',
      kind: 'generate_secret',
      title: `Gerar e salvar ${item.key} com um clique`,
    };
  } else if (
    !item.configured &&
    item.defaultValue &&
    item.defaultValue.trim().length > 0 &&
    !item.isSecret
  ) {
    rowOneClick = {
      label: 'Padrão',
      kind: 'apply_value',
      value: item.defaultValue,
      title: `Aplicar valor padrão (${item.defaultValue}) com um clique`,
    };
  } else if (
    !item.configured &&
    (item.key === 'SUPER_ADMIN_URL' ||
      item.key === 'APP_URL' ||
      item.key === 'LICENSE_SERVER_URL' ||
      item.key === 'ZAPSAASPRO_LICENSE_SERVER_URL' ||
      item.key === 'LICENSE_UPSTREAM_URL') &&
    presets.length > 0
  ) {
    rowOneClick = {
      label: 'Usar URL',
      kind: 'apply_value',
      value: presets[0].value,
      title: `Aplicar ${presets[0].value} com um clique`,
    };
  } else {
    rowOneClick = {
      label: 'Configurar',
      kind: 'open_modal',
      title: `Abrir opções e configurar ${item.key}`,
    };
  }

  return {
    key: item.key,
    presets,
    generator,
    externalLink: safeExternalLink,
    quickTip:
      base?.quickTip ??
      (item.isSecret
        ? 'Variável secreta: gravada apenas no servidor com permissão 0600 e sempre mascarada na interface.'
        : 'Clique em uma opção pronta ou informe o valor desejado para salvar diretamente no arquivo .env.'),
    rowOneClick,
  };
}

export function evaluateQuickApplySafety(
  item: EnvVarPublicItem,
  rawValue: string,
): EnvQuickApplySafetyResult {
  const validation = validateEnvVarValue(item.key, rawValue);
  if (!validation.valid) {
    return {
      allowed: false,
      error: validation.error,
      normalizedValue: rawValue,
      requiresConfirm: false,
    };
  }

  const normalized = validation.value;

  if (item.key === 'SUPER_ADMIN_ENABLED' && normalized === 'false') {
    return {
      allowed: true,
      normalizedValue: normalized,
      requiresConfirm: true,
      confirmMessage:
        'Desativar SUPER_ADMIN_ENABLED bloqueará o acesso a este painel administrativo até reativação manual no servidor.',
    };
  }

  if (item.key === 'LICENSE_ONLY_MODE' && normalized === 'true') {
    return {
      allowed: true,
      normalizedValue: normalized,
      requiresConfirm: true,
      confirmMessage:
        'Ativar LICENSE_ONLY_MODE bloqueia rotas de SaaS, CRM e WhatsApp neste servidor, mantendo apenas apuração de licenças.',
    };
  }

  if (item.key === 'TENANT_KEY_ENCRYPTION_SECRET' && item.configured && normalized.length > 0) {
    return {
      allowed: true,
      normalizedValue: normalized,
      requiresConfirm: true,
      confirmMessage:
        'Substituir TENANT_KEY_ENCRYPTION_SECRET pode impedir a leitura de segredos já criptografados com a chave anterior.',
    };
  }

  return {
    allowed: true,
    normalizedValue: normalized,
    requiresConfirm: false,
  };
}
