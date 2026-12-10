export type AiProviderId =
  | 'gemini'
  | 'openai'
  | 'anthropic'
  | 'groq'
  | 'openrouter'
  | 'deepseek'
  | 'mistral'
  | 'xai'
  | 'custom';

export type AiKeyRole = 'geral' | 'chat_visao' | 'audio_voz' | 'fallback';

export interface AiProviderSpec {
  id: AiProviderId;
  name: string;
  vendor: string;
  keyPrefixHint: string;
  defaultModel: string;
  suggestedModels: string[];
  defaultBaseUrl?: string;
  supportsVision: boolean;
  supportsAudio: boolean;
  requiresBaseUrl?: boolean;
  docsHint: string;
  consoleName: string;
  consoleUrl?: string;
  billingNote: string;
  setupSteps: string[];
}

export interface TenantAiKeyPublic {
  id: string;
  tenantId: string;
  providerId: AiProviderId;
  label: string;
  maskedKey: string;
  model: string;
  role: AiKeyRole;
  baseUrl?: string;
  enabled: boolean;
  isDefault: boolean;
  priority: number;
  createdAt: string;
  lastTestedAt?: string;
  lastTestOk?: boolean;
  lastTestMessage?: string;
  lastLatencyMs?: number;
}

export const AI_PROVIDER_SPECS: AiProviderSpec[] = [
  {
    id: 'gemini',
    name: 'Google Gemini',
    vendor: 'Google AI',
    keyPrefixHint: 'AIza...',
    defaultModel: 'gemini-4-hydrogen',
    suggestedModels: [
      'gemini-4-hydrogen',
      'gemini-3-pro',
      'gemini-3.5-flash-lite',
      'gemini-2.5-flash',
      'gemini-2.5-pro',
    ],
    supportsVision: true,
    supportsAudio: true,
    docsHint: 'Suporta texto, visão de imagens, transcrição, áudio PTT e Google Search Grounding.',
    consoleName: 'Google AI Studio',
    consoleUrl: 'https://aistudio.google.com/apikey',
    billingNote:
      'Único provedor com transcrição, visão de imagens e geração de voz PTT nativas integradas. Possui cota gratuita inicial e plano pago para alto volume.',
    setupSteps: [
      'Acesse o Google AI Studio (aistudio.google.com/apikey) e faça login com sua conta Google.',
      'Clique em "Create API key" (Criar chave de API), selecione ou crie um projeto Google Cloud e copie a chave iniciada por "AIza...".',
      'Volte ao formulário ao lado, cole a chave no campo Chave de API, escolha o modelo "gemini-4-hydrogen" e clique em "Salvar chave no cofre do tenant".',
      'Após salvar, clique em "Testar" na lista abaixo para confirmar a resposta ativa do servidor.',
    ],
  },
  {
    id: 'openai',
    name: 'OpenAI',
    vendor: 'OpenAI',
    keyPrefixHint: 'sk-proj-...',
    defaultModel: 'gpt-5.4',
    suggestedModels: ['gpt-5.4', 'gpt-5.1', 'gpt-5', 'gpt-4.1-mini', 'gpt-4.1', 'gpt-4o'],
    defaultBaseUrl: 'https://api.openai.com/v1',
    supportsVision: true,
    supportsAudio: true,
    docsHint: 'Compatível com chat, visão de imagens e transcrição Whisper.',
    consoleName: 'OpenAI Platform',
    consoleUrl: 'https://platform.openai.com/api-keys',
    billingNote:
      'A API da OpenAI exige saldo pré-pago em Settings > Billing (é separado da assinatura ChatGPT Plus).',
    setupSteps: [
      'Entre em platform.openai.com/api-keys com sua conta da OpenAI.',
      'Confirme em Settings > Billing que há créditos ativos para chamadas de API.',
      'Clique em "+ Create new secret key", dê um nome (ex: ZapSaaSPro), copie a chave "sk-proj-..." imediatamente (ela só aparece uma vez).',
      'Cole a chave no formulário ao lado, selecione "gpt-4.1-mini" ou "gpt-4.1", salve e clique em "Testar".',
    ],
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    vendor: 'Anthropic',
    keyPrefixHint: 'sk-ant-...',
    defaultModel: 'claude-sonnet-4-20250514',
    suggestedModels: ['claude-sonnet-4-20250514', 'claude-3-7-sonnet-latest', 'claude-3-5-haiku-latest'],
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    supportsVision: true,
    supportsAudio: false,
    docsHint: 'Excelente escrita consultiva e análise visual de documentos e contratos.',
    consoleName: 'Anthropic Console',
    consoleUrl: 'https://console.anthropic.com/settings/keys',
    billingNote:
      'Requer créditos de API em Plans & Billing no Anthropic Console. Ideal para respostas consultivas e leitura de contratos.',
    setupSteps: [
      'Acesse console.anthropic.com e abra o menu "API Keys" (Settings > Keys).',
      'Garanta que sua organização possui créditos pré-pagos adicionados em "Billing".',
      'Clique em "+ Create Key", escolha o workspace e copie a chave gerada começando com "sk-ant-...".',
      'Cole no campo Chave de API ao lado, selecione "claude-sonnet-4-20250514" (ou Haiku para menor custo), salve e valide com "Testar".',
    ],
  },
  {
    id: 'groq',
    name: 'Groq',
    vendor: 'Groq Cloud',
    keyPrefixHint: 'gsk_...',
    defaultModel: 'llama-3.3-70b-versatile',
    suggestedModels: [
      'llama-3.3-70b-versatile',
      'meta-llama/llama-4-scout-17b-16e-instruct',
      'llama-3.1-8b-instant',
    ],
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    supportsVision: true,
    supportsAudio: true,
    docsHint: 'Inferência ultrarrápida para respostas instantâneas no WhatsApp.',
    consoleName: 'Groq Console',
    consoleUrl: 'https://console.groq.com/keys',
    billingNote:
      'Oferece plano gratuito com limite por minuto para testes e latência baixíssima — ótimo como chave principal ágil ou backup.',
    setupSteps: [
      'Faça login em console.groq.com/keys utilizando sua conta Google ou GitHub.',
      'Clique em "Create API Key", informe um nome identificador e confirme.',
      'Copie a chave iniciada por "gsk_..." exibida na tela antes de fechar o modal.',
      'Cole no formulário ao lado, mantenha "llama-3.3-70b-versatile", salve e clique em "Testar".',
    ],
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    vendor: 'OpenRouter',
    keyPrefixHint: 'sk-or-v1-...',
    defaultModel: 'google/gemini-2.5-flash',
    suggestedModels: [
      'google/gemini-2.5-flash',
      'openai/gpt-4o-mini',
      'anthropic/claude-3.5-sonnet',
      'meta-llama/llama-3.3-70b-instruct',
    ],
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    supportsVision: true,
    supportsAudio: false,
    docsHint: 'Gateway único com centenas de modelos e faturamento consolidado.',
    consoleName: 'OpenRouter Dashboard',
    consoleUrl: 'https://openrouter.ai/keys',
    billingNote:
      'Permite alternar entre dezenas de modelos (Gemini, GPT, Claude, Llama) com um único saldo centralizado em Credits.',
    setupSteps: [
      'Acesse openrouter.ai/keys e entre com sua conta.',
      'Adicione créditos em "Credits" (ou use modelos ":free" disponíveis na plataforma).',
      'Clique em "Create Key", defina opcionalmente um limite mensal de gasto e copie a chave "sk-or-v1-...".',
      'Cole no formulário ao lado, escolha o modelo desejado (ou clique em "Digitar outro" para qualquer slug do catálogo) e clique em "Testar".',
    ],
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    vendor: 'DeepSeek',
    keyPrefixHint: 'sk-...',
    defaultModel: 'deepseek-chat',
    suggestedModels: ['deepseek-chat', 'deepseek-reasoner'],
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    supportsVision: false,
    supportsAudio: false,
    docsHint: 'Baixo custo por token para alto volume de triagem comercial.',
    consoleName: 'DeepSeek Platform',
    consoleUrl: 'https://platform.deepseek.com/api_keys',
    billingNote:
      'Custo por token muito competitivo para triagem comercial em escala; exige recarga pré-paga em Top Up.',
    setupSteps: [
      'Entre em platform.deepseek.com/api_keys e faça login na sua conta.',
      'Verifique seu saldo em "Top up" para liberar o uso da API.',
      'Clique em "Create new API key", informe um apelido e copie a chave "sk-...".',
      'Cole no formulário ao lado, selecione "deepseek-chat", salve no cofre e clique em "Testar".',
    ],
  },
  {
    id: 'mistral',
    name: 'Mistral AI',
    vendor: 'Mistral',
    keyPrefixHint: 'mis-...',
    defaultModel: 'mistral-small-latest',
    suggestedModels: ['mistral-small-latest', 'mistral-large-latest', 'pixtral-12b-2409'],
    defaultBaseUrl: 'https://api.mistral.ai/v1',
    supportsVision: true,
    supportsAudio: false,
    docsHint: 'Modelos rápidos europeus com suporte multimodal (Pixtral).',
    consoleName: 'Mistral La Plateforme',
    consoleUrl: 'https://console.mistral.ai/api-keys',
    billingNote:
      'Ative um plano em Billing (incluindo camada Experiment gratuita mediante verificação de telefone) para habilitar a chave.',
    setupSteps: [
      'Acesse console.mistral.ai/api-keys e conclua o login no workspace da sua empresa.',
      'Ative uma assinatura de API em "Billing" se for o primeiro acesso.',
      'Clique em "Create new key", informe um nome e data de expiração opcional, e copie o valor gerado.',
      'Cole no campo Chave de API, selecione "mistral-small-latest" ou "pixtral-12b-2409" (para imagens), salve e teste.',
    ],
  },
  {
    id: 'xai',
    name: 'xAI Grok',
    vendor: 'xAI',
    keyPrefixHint: 'xai-...',
    defaultModel: 'grok-3-mini',
    suggestedModels: ['grok-3-mini', 'grok-3'],
    defaultBaseUrl: 'https://api.x.ai/v1',
    supportsVision: false,
    supportsAudio: false,
    docsHint: 'API compatível com OpenAI para atendimento ágil com Grok.',
    consoleName: 'xAI Console',
    consoleUrl: 'https://console.x.ai',
    billingNote:
      'Requer créditos de API configurados em Billing no xAI Console.',
    setupSteps: [
      'Acesse console.x.ai e entre com sua conta xAI/X.',
      'Abra a aba "API Keys" no menu lateral esquerdo e confirme seus créditos em "Billing".',
      'Clique em "Create API Key", defina as permissões de chat e copie a chave iniciada por "xai-...".',
      'Cole no formulário ao lado, mantenha "grok-3-mini" ou "grok-3", salve e valide com "Testar".',
    ],
  },
  {
    id: 'custom',
    name: 'Custom (OpenAI-Compatível)',
    vendor: 'Endpoint Próprio',
    keyPrefixHint: 'Sua chave Bearer...',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: ['gpt-4o-mini', 'llama-3.3-70b', 'qwen-2.5-72b'],
    supportsVision: false,
    supportsAudio: false,
    requiresBaseUrl: true,
    docsHint: 'Conecte qualquer gateway HTTPS compatível com /chat/completions (Together, Fireworks, vLLM).',
    consoleName: 'Gateway OpenAI-Compatível',
    billingNote:
      'Funciona com Together AI, Fireworks, Perplexity, Azure/LiteLLM ou servidores vLLM/Ollama publicados com HTTPS público.',
    setupSteps: [
      'No painel do seu provedor (ex: Together AI, Fireworks ou LiteLLM), gere um token Bearer de API.',
      'Copie a URL base terminando em "/v1" em HTTPS público (ex: https://api.together.xyz/v1).',
      'No formulário ao lado, clique em "Digitar outro" no campo Modelo e informe o ID exato aceito pelo seu servidor.',
      'Preencha a URL Base HTTPS e a Chave de API, salve no cofre e clique em "Testar" para validar a rota /chat/completions.',
    ],
  },
];

export const AI_PROVIDER_MAP: Record<AiProviderId, AiProviderSpec> = AI_PROVIDER_SPECS.reduce(
  (acc, spec) => {
    acc[spec.id] = spec;
    return acc;
  },
  {} as Record<AiProviderId, AiProviderSpec>,
);

export const AI_KEY_ROLE_LABELS: Record<AiKeyRole, string> = {
  geral: 'Uso geral (texto, visão e áudio)',
  chat_visao: 'Chat e visão de imagens',
  audio_voz: 'Áudio, transcrição e voz PTT',
  fallback: 'Reserva / Failover automático',
};

export function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (trimmed.length <= 8) {
    return `${trimmed.slice(0, 2)}••••${trimmed.slice(-2)}`;
  }
  const prefixLen = trimmed.length >= 16 ? 5 : 4;
  return `${trimmed.slice(0, prefixLen)}••••${trimmed.slice(-4)}`;
}

function isPrivateOrBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '::' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }

  // IPv4 literal checks for loopback, RFC1918 private ranges, CGNAT, and link-local/metadata
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }

  // IPv6 private/link-local
  if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) {
    return true;
  }

  return false;
}

export function validateCustomProviderUrl(
  rawUrl: string,
): { valid: true; normalizedUrl: string } | { valid: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Informe a URL base HTTPS do provedor customizado.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'URL base inválida. Exemplo: https://api.seuprovedor.com/v1' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'Por segurança, endpoints customizados devem usar HTTPS.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Não inclua credenciais na URL base; use o campo Chave de API.' };
  }

  if (isPrivateOrBlockedHostname(parsed.hostname)) {
    return {
      valid: false,
      error: 'Endereços locais ou privados não são permitidos como endpoint externo de IA.',
    };
  }

  const normalizedUrl = parsed.toString().replace(/\/+$/, '');
  return { valid: true, normalizedUrl };
}

export function validateNewAiKeyInput(input: {
  providerId?: string;
  label?: string;
  apiKey?: string;
  model?: string;
  role?: string;
  baseUrl?: string;
  isDefault?: boolean;
}):
  | {
      valid: true;
      data: {
        providerId: AiProviderId;
        label: string;
        apiKey: string;
        model: string;
        role: AiKeyRole;
        baseUrl?: string;
        isDefault: boolean;
      };
    }
  | { valid: false; error: string } {
  const providerRaw = typeof input.providerId === 'string' ? input.providerId.trim() : '';
  const spec = AI_PROVIDER_SPECS.find((p) => p.id === providerRaw);
  if (!spec) {
    return { valid: false, error: 'Selecione um provedor de IA válido.' };
  }

  const apiKey = typeof input.apiKey === 'string' ? input.apiKey.trim() : '';
  if (apiKey.length < 8) {
    return { valid: false, error: 'Informe uma chave de API válida (mínimo 8 caracteres).' };
  }
  if (/\s/.test(apiKey)) {
    return { valid: false, error: 'A chave de API não pode conter espaços ou quebras de linha.' };
  }

  const label =
    typeof input.label === 'string' && input.label.trim().length >= 2
      ? input.label.trim().slice(0, 60)
      : `${spec.name} Principal`;

  const model =
    typeof input.model === 'string' && input.model.trim().length >= 2
      ? input.model.trim().slice(0, 100)
      : spec.defaultModel;

  const validRoles: AiKeyRole[] = ['geral', 'chat_visao', 'audio_voz', 'fallback'];
  const role: AiKeyRole =
    typeof input.role === 'string' && validRoles.includes(input.role as AiKeyRole)
      ? (input.role as AiKeyRole)
      : 'geral';

  let baseUrl: string | undefined;
  if (spec.requiresBaseUrl || (typeof input.baseUrl === 'string' && input.baseUrl.trim())) {
    const urlCheck = validateCustomProviderUrl(input.baseUrl ?? '');
    if (!urlCheck.valid) {
      return { valid: false, error: urlCheck.error };
    }
    baseUrl = urlCheck.normalizedUrl;
  }

  return {
    valid: true,
    data: {
      providerId: spec.id,
      label,
      apiKey,
      model,
      role,
      baseUrl,
      isDefault: Boolean(input.isDefault),
    },
  };
}

export function sortKeysForFailover<T extends Pick<TenantAiKeyPublic, 'enabled' | 'isDefault' | 'priority' | 'role'>>(
  keys: T[],
  preferredRole?: AiKeyRole,
): T[] {
  return keys
    .filter((k) => k.enabled)
    .slice()
    .sort((a, b) => {
      if (preferredRole) {
        const aMatch = a.role === preferredRole ? 1 : 0;
        const bMatch = b.role === preferredRole ? 1 : 0;
        if (aMatch !== bMatch) return bMatch - aMatch;
      }
      if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
      return a.priority - b.priority;
    });
}
