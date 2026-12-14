export type WebhookEventType =
  | 'lead.created'
  | 'lead.stage_changed'
  | 'message.received'
  | 'message.sent'
  | 'proposal.generated'
  | 'invoice.created'
  | 'invoice.paid'
  | 'whatsapp.session_updated';

export type WebhookEventName = WebhookEventType | (string & {});

export type WebhookSystemPresetId =
  | 'rd_station'
  | 'hubspot'
  | 'bling_erp'
  | 'n8n_make'
  | 'custom_api';

export interface WebhookEventSpec {
  id: WebhookEventType;
  label: string;
  category: 'CRM' | 'WhatsApp' | 'Financeiro / ERP';
  description: string;
}

export interface CustomWebhookEventTemplate {
  event: string;
  label: string;
  description: string;
  sampleData: Record<string, unknown>;
}

export interface WebhookSystemPreset {
  id: WebhookSystemPresetId;
  name: string;
  category: string;
  urlPlaceholder: string;
  defaultEvents: WebhookEventName[];
  hint: string;
}

export interface WebhookHeaderEntry {
  key: string;
  value: string;
}

export interface TenantWebhookPublic {
  id: string;
  tenantId: string;
  name: string;
  targetSystem: WebhookSystemPresetId;
  url: string;
  events: WebhookEventName[];
  headers: WebhookHeaderEntry[];
  maskedSecret: string;
  enabled: boolean;
  createdAt: string;
  successCount: number;
  failureCount: number;
  lastDeliveryAt?: string;
  lastStatusCode?: number | null;
  lastDeliveryOk?: boolean;
  lastErrorMessage?: string;
}

export interface WebhookDeliveryRecord {
  id: string;
  webhookId: string;
  webhookName: string;
  tenantId: string;
  event: WebhookEventName;
  targetUrl: string;
  status: 'delivered' | 'failed';
  httpStatus: number | null;
  latencyMs: number;
  triggeredBy: 'event' | 'test' | 'retry' | 'manual';
  occurredAt: string;
  responsePreview: string;
  payloadPreview: string;
}

export const WEBHOOK_EVENT_SPECS: WebhookEventSpec[] = [
  {
    id: 'lead.created',
    label: 'Novo lead capturado',
    category: 'CRM',
    description: 'Disparado quando um novo contato entra pelo WhatsApp ou pelo cadastro do CRM.',
  },
  {
    id: 'lead.stage_changed',
    label: 'Etapa do funil alterada',
    category: 'CRM',
    description: 'Disparado sempre que um lead avança ou muda de coluna no pipeline comercial.',
  },
  {
    id: 'message.received',
    label: 'Mensagem recebida',
    category: 'WhatsApp',
    description: 'Notifica o recebimento de texto, áudio transcrito ou imagem enviada pelo cliente.',
  },
  {
    id: 'message.sent',
    label: 'Resposta enviada',
    category: 'WhatsApp',
    description: 'Disparado quando o agente de IA ou o atendente responde ao cliente.',
  },
  {
    id: 'proposal.generated',
    label: 'Proposta / Card gerado',
    category: 'CRM',
    description: 'Envia os valores simulados e o link da imagem PNG da proposta comercial.',
  },
  {
    id: 'invoice.created',
    label: 'Fatura PIX / Boleto emitida',
    category: 'Financeiro / ERP',
    description: 'Sincroniza cobranças criadas com o contas a receber do ERP.',
  },
  {
    id: 'invoice.paid',
    label: 'Pagamento confirmado',
    category: 'Financeiro / ERP',
    description: 'Notifica a baixa de pagamento para emissão de nota fiscal ou liberação de pedido.',
  },
  {
    id: 'whatsapp.session_updated',
    label: 'Status da sessão WhatsApp',
    category: 'WhatsApp',
    description: 'Informa conexão, desconexão ou geração de QR Code da instância Baileys.',
  },
];

export const WEBHOOK_EVENT_MAP: Record<WebhookEventType, WebhookEventSpec> =
  WEBHOOK_EVENT_SPECS.reduce(
    (acc, spec) => {
      acc[spec.id] = spec;
      return acc;
    },
    {} as Record<WebhookEventType, WebhookEventSpec>,
  );

export const WEBHOOK_SYSTEM_PRESETS: WebhookSystemPreset[] = [
  {
    id: 'rd_station',
    name: 'RD Station CRM',
    category: 'CRM',
    urlPlaceholder: 'https://crm.rdstation.com/api/v1/webhooks/seu-token',
    defaultEvents: ['lead.created', 'lead.stage_changed', 'proposal.generated'],
    hint: 'Sincroniza leads qualificados, mudanças de etapa e propostas no funil comercial.',
  },
  {
    id: 'hubspot',
    name: 'HubSpot / Pipedrive',
    category: 'CRM',
    urlPlaceholder: 'https://api.hubapi.com/automation/v4/webhooks/seu-endpoint',
    defaultEvents: ['lead.created', 'lead.stage_changed', 'message.received', 'proposal.generated'],
    hint: 'Alimenta negócios, timeline de conversas e simulações diretamente no CRM.',
  },
  {
    id: 'bling_erp',
    name: 'Bling / Omie ERP',
    category: 'ERP Financeiro',
    urlPlaceholder: 'https://erp.suaempresa.com.br/api/webhooks/zapsaas',
    defaultEvents: ['lead.stage_changed', 'invoice.created', 'invoice.paid'],
    hint: 'Envia pedidos fechados, faturas PIX emitidas e baixas financeiras para faturamento.',
  },
  {
    id: 'n8n_make',
    name: 'n8n / Make / Zapier',
    category: 'Orquestração',
    urlPlaceholder: 'https://n8n.suaempresa.com.br/webhook/zapsaas-eventos',
    defaultEvents: [
      'lead.created',
      'lead.stage_changed',
      'message.received',
      'proposal.generated',
      'invoice.created',
      'invoice.paid',
    ],
    hint: 'Conecta todos os eventos operacionais a fluxos no-code, planilhas ou Slack.',
  },
  {
    id: 'custom_api',
    name: 'API Própria / ERP',
    category: 'Endpoint HTTPS',
    urlPlaceholder: 'https://api.suaempresa.com.br/v1/webhooks/zapsaas',
    defaultEvents: ['lead.created', 'invoice.paid'],
    hint: 'Integração direta com backend próprio validada via assinatura HMAC-SHA256.',
  },
];

export const WEBHOOK_PRESET_MAP: Record<WebhookSystemPresetId, WebhookSystemPreset> =
  WEBHOOK_SYSTEM_PRESETS.reduce(
    (acc, preset) => {
      acc[preset.id] = preset;
      return acc;
    },
    {} as Record<WebhookSystemPresetId, WebhookSystemPreset>,
  );

const VALID_EVENT_SET = new Set<string>(WEBHOOK_EVENT_SPECS.map((e) => e.id));
const VALID_PRESET_SET = new Set<string>(WEBHOOK_SYSTEM_PRESETS.map((p) => p.id));

const FORBIDDEN_HEADER_NAMES = new Set([
  'host',
  'content-length',
  'content-type',
  'transfer-encoding',
  'connection',
  'upgrade',
  'cookie',
  'user-agent',
  'x-forwarded-for',
  'x-forwarded-host',
  'x-real-ip',
]);

export function maskWebhookSecret(secret: string): string {
  const trimmed = secret.trim();
  if (trimmed.length <= 8) {
    return 'whsec_••••';
  }
  const prefix = trimmed.startsWith('whsec_') ? 'whsec_' : trimmed.slice(0, 4);
  return `${prefix}••••${trimmed.slice(-4)}`;
}

export function maskWebhookHeaderValue(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length <= 6) {
    return '••••';
  }
  return `${trimmed.slice(0, 3)}••••${trimmed.slice(-3)}`;
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!ip) return true;

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1 or ::ffff:7f00:1
  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice(7);
    if (mapped.includes('.')) {
      return isPrivateOrReservedIp(mapped);
    }
    const hexParts = mapped.split(':');
    if (hexParts.length === 2) {
      const hi = Number.parseInt(hexParts[0], 16);
      const lo = Number.parseInt(hexParts[1], 16);
      if (Number.isFinite(hi) && Number.isFinite(lo)) {
        const ipv4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
        return isPrivateOrReservedIp(ipv4);
      }
    }
  }

  const ipv4Match = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map((n) => Number(n));
    if (octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) return true;
    const [a, b, c] = octets;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // Link-local / Cloud metadata
    if (a === 192 && b === 168) return true; // RFC1918
    if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF / TEST-NET-1
    if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
    if (a >= 224) return true; // Multicast / Reserved
    return false;
  }

  if (ip === '::' || ip === '::1') return true;
  if (
    ip.startsWith('fc') ||
    ip.startsWith('fd') ||
    ip.startsWith('fe8') ||
    ip.startsWith('fe9') ||
    ip.startsWith('fea') ||
    ip.startsWith('feb') ||
    ip.startsWith('ff')
  ) {
    return true;
  }

  return false;
}

function isBlockedWebhookHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '::' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost') ||
    host.endsWith('.home.arpa')
  ) {
    return true;
  }

  // Reject numeric integer/octal/hex IP obfuscations (e.g. http://2130706433 or 0x7f000001)
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) {
    return true;
  }

  // Check explicit IPv4 or IPv6 literal
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) {
    return isPrivateOrReservedIp(host);
  }

  if (!host.includes('.')) {
    return true;
  }

  return false;
}

export function validateWebhookUrl(
  rawUrl: string,
): { valid: true; normalizedUrl: string } | { valid: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Informe a URL HTTPS de destino do webhook.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      error: 'URL de webhook inválida. Exemplo: https://api.seucrm.com.br/webhooks/zapsaas',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      error: 'Por segurança, webhooks externos devem utilizar exclusivamente HTTPS.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      error: 'Não inclua usuário ou senha na URL; utilize o segredo de assinatura ou um cabeçalho customizado.',
    };
  }

  if (isBlockedWebhookHostname(parsed.hostname)) {
    return {
      valid: false,
      error: 'Endereços locais, privados ou internos de rede não são permitidos como destino de webhook.',
    };
  }

  return { valid: true, normalizedUrl: parsed.toString() };
}

export function validateWebhookHeaders(
  rawHeaders?: Array<{ key?: unknown; value?: unknown }>,
): { valid: true; headers: WebhookHeaderEntry[] } | { valid: false; error: string } {
  if (!Array.isArray(rawHeaders) || rawHeaders.length === 0) {
    return { valid: true, headers: [] };
  }

  const cleaned: WebhookHeaderEntry[] = [];
  const seenKeys = new Set<string>();

  for (const entry of rawHeaders) {
    const key = typeof entry?.key === 'string' ? entry.key.trim() : '';
    const value = typeof entry?.value === 'string' ? entry.value.trim() : '';
    if (!key && !value) continue;

    if (!key || !value) {
      return { valid: false, error: 'Preencha nome e valor para cada cabeçalho HTTP customizado.' };
    }
    if (!/^[A-Za-z0-9-]{2,50}$/.test(key)) {
      return {
        valid: false,
        error: `Nome de cabeçalho inválido ("${key}"). Use apenas letras, números e hífen.`,
      };
    }
    const lower = key.toLowerCase();
    if (FORBIDDEN_HEADER_NAMES.has(lower) || lower.startsWith('x-zapsaas-')) {
      return {
        valid: false,
        error: `O cabeçalho "${key}" é reservado pelo sistema e não pode ser sobrescrito.`,
      };
    }
    if (/[\r\n]/.test(value) || value.length > 240) {
      return {
        valid: false,
        error: `Valor inválido para o cabeçalho "${key}" (máximo 240 caracteres, sem quebras de linha).`,
      };
    }
    if (seenKeys.has(lower)) {
      return { valid: false, error: `Cabeçalho duplicado: "${key}".` };
    }
    seenKeys.add(lower);
    cleaned.push({ key, value });
  }

  if (cleaned.length > 5) {
    return { valid: false, error: 'Limite de até 5 cabeçalhos customizados por endpoint de webhook.' };
  }

  return { valid: true, headers: cleaned };
}

export const CUSTOM_WEBHOOK_EVENT_TEMPLATES: CustomWebhookEventTemplate[] = [
  {
    event: 'pedido.aprovado',
    label: 'Pedido aprovado',
    description: 'Notifica ERP ou logística quando um pedido comercial é aprovado manualmente.',
    sampleData: {
      orderId: 'PED-2026-4821',
      customerName: 'Mariana Costa',
      totalBRL: 1490.0,
      paymentMethod: 'pix',
      approvedBy: 'operador_painel',
    },
  },
  {
    event: 'cliente.vip_identificado',
    label: 'Cliente VIP identificado',
    description: 'Dispara alertas no CRM ou Slack para contas de alto potencial.',
    sampleData: {
      leadId: 'lead-vip-309',
      customerName: 'Carlos Eduardo Lima',
      phone: '+55 11 99123-4567',
      ticketEstimadoBRL: 250000,
      priority: 'alta',
    },
  },
  {
    event: 'estoque.baixo_alerta',
    label: 'Alerta de estoque baixo',
    description: 'Avisa fornecedores ou automações n8n/Make para reposição imediata.',
    sampleData: {
      sku: 'SKU-PRO-042',
      productName: 'Kit Premium Automação',
      availableUnits: 2,
      minThreshold: 5,
    },
  },
  {
    event: 'agendamento.confirmado',
    label: 'Agendamento confirmado',
    description: 'Sincroniza reuniões ou visitas confirmadas com agendas e CRMs externos.',
    sampleData: {
      meetingId: 'MTG-9012',
      customerName: 'Fernanda Alves',
      scheduledFor: '2026-12-16T15:00:00-03:00',
      channel: 'whatsapp',
    },
  },
];

const CUSTOM_EVENT_SLUG_REGEX = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+){1,4}$/;
const MAX_CUSTOM_PAYLOAD_BYTES = 32 * 1024;
const FORBIDDEN_PAYLOAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function normalizeWebhookEventName(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidWebhookEventName(
  raw: string,
  options?: { allowWildcard?: boolean },
): boolean {
  const normalized = normalizeWebhookEventName(raw);
  if (!normalized || normalized.length > 64) return false;
  if (normalized === '*') {
    return Boolean(options?.allowWildcard);
  }
  if (VALID_EVENT_SET.has(normalized)) return true;
  if (normalized.length < 3) return false;
  return CUSTOM_EVENT_SLUG_REGEX.test(normalized);
}

export function webhookMatchesEvent(subscribedEvents: string[], event: string): boolean {
  const normalized = normalizeWebhookEventName(event);
  if (!normalized) return false;
  return subscribedEvents.some((sub) => {
    const cleanSub = normalizeWebhookEventName(sub);
    return cleanSub === '*' || cleanSub === normalized;
  });
}

function sanitizeJsonValue(value: unknown, depth = 0): { ok: true; value: unknown } | { ok: false; error: string } {
  if (depth > 8) {
    return { ok: false, error: 'O payload JSON excedeu a profundidade máxima permitida (8 níveis).' };
  }
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean'
  ) {
    return { ok: true, value };
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return { ok: false, error: 'O payload JSON contém número inválido (NaN/Infinity).' };
    }
    return { ok: true, value };
  }
  if (Array.isArray(value)) {
    const out: unknown[] = [];
    for (const item of value) {
      const checked = sanitizeJsonValue(item, depth + 1);
      if (!checked.ok) return checked;
      out.push(checked.value);
    }
    return { ok: true, value: out };
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_PAYLOAD_KEYS.has(key)) {
        return {
          ok: false,
          error: `A propriedade "${key}" não é permitida no payload JSON por segurança.`,
        };
      }
      const checked = sanitizeJsonValue(val, depth + 1);
      if (!checked.ok) return checked;
      out[key] = checked.value;
    }
    return { ok: true, value: out };
  }
  return { ok: false, error: 'Tipo de dado não suportado no payload JSON.' };
}

export function validateCustomWebhookDispatchInput(input: {
  event?: unknown;
  data?: unknown;
  headers?: Array<{ key?: unknown; value?: unknown }>;
  webhookIds?: unknown;
  sendToAllEnabled?: unknown;
}):
  | {
      valid: true;
      data: {
        event: string;
        payloadData: Record<string, unknown>;
        headers: WebhookHeaderEntry[];
        webhookIds?: string[];
        sendToAllEnabled: boolean;
      };
    }
  | { valid: false; error: string } {
  const rawEvent = typeof input.event === 'string' ? normalizeWebhookEventName(input.event) : '';
  if (!isValidWebhookEventName(rawEvent, { allowWildcard: false })) {
    return {
      valid: false,
      error:
        'Nome de evento inválido. Use um evento padrão ou slug minúsculo com ponto/hífen/underscore (ex: pedido.aprovado).',
    };
  }

  let parsedData: unknown = input.data ?? {};
  if (typeof parsedData === 'string') {
    const trimmed = parsedData.trim();
    if (!trimmed) {
      parsedData = {};
    } else {
      try {
        parsedData = JSON.parse(trimmed);
      } catch {
        return { valid: false, error: 'Payload JSON inválido. Verifique a sintaxe antes de disparar.' };
      }
    }
  }

  if (!parsedData || typeof parsedData !== 'object' || Array.isArray(parsedData)) {
    return { valid: false, error: 'O payload de dados deve ser um objeto JSON (ex: {"pedidoId": "123"}).' };
  }

  const sanitized = sanitizeJsonValue(parsedData);
  if (!sanitized.ok) {
    return { valid: false, error: sanitized.error };
  }

  const serializedSize = new TextEncoder().encode(JSON.stringify(sanitized.value)).length;
  if (serializedSize > MAX_CUSTOM_PAYLOAD_BYTES) {
    return {
      valid: false,
      error: `O payload excede o limite de ${Math.floor(MAX_CUSTOM_PAYLOAD_BYTES / 1024)} KB.`,
    };
  }

  const headersCheck = validateWebhookHeaders(input.headers);
  if (!headersCheck.valid) {
    return { valid: false, error: headersCheck.error };
  }

  let webhookIds: string[] | undefined;
  if (Array.isArray(input.webhookIds)) {
    const cleanedIds = Array.from(
      new Set(
        input.webhookIds
          .filter((id): id is string => typeof id === 'string')
          .map((id) => id.trim())
          .filter(Boolean),
      ),
    );
    if (cleanedIds.length > 0) {
      webhookIds = cleanedIds;
    }
  }

  return {
    valid: true,
    data: {
      event: rawEvent,
      payloadData: sanitized.value as Record<string, unknown>,
      headers: headersCheck.headers,
      webhookIds,
      sendToAllEnabled: Boolean(input.sendToAllEnabled),
    },
  };
}

export function validateNewWebhookInput(input: {
  name?: unknown;
  targetSystem?: unknown;
  url?: unknown;
  events?: unknown;
  secret?: unknown;
  headers?: Array<{ key?: unknown; value?: unknown }>;
}):
  | {
      valid: true;
      data: {
        name: string;
        targetSystem: WebhookSystemPresetId;
        url: string;
        events: WebhookEventName[];
        secret?: string;
        headers: WebhookHeaderEntry[];
      };
    }
  | { valid: false; error: string } {
  const targetRaw = typeof input.targetSystem === 'string' ? input.targetSystem.trim() : 'custom_api';
  const targetSystem: WebhookSystemPresetId = VALID_PRESET_SET.has(targetRaw)
    ? (targetRaw as WebhookSystemPresetId)
    : 'custom_api';

  const nameRaw = typeof input.name === 'string' ? input.name.trim() : '';
  const name =
    nameRaw.length >= 2
      ? nameRaw.slice(0, 60)
      : `${WEBHOOK_PRESET_MAP[targetSystem].name} Webhook`;

  const urlCheck = validateWebhookUrl(typeof input.url === 'string' ? input.url : '');
  if (!urlCheck.valid) {
    return { valid: false, error: urlCheck.error };
  }

  const eventsRaw = Array.isArray(input.events) ? input.events : [];
  const events: WebhookEventName[] = [];
  for (const evt of eventsRaw) {
    if (typeof evt !== 'string') continue;
    const normalized = normalizeWebhookEventName(evt);
    if (isValidWebhookEventName(normalized, { allowWildcard: true }) && !events.includes(normalized)) {
      events.push(normalized);
    }
  }
  if (events.length === 0) {
    return { valid: false, error: 'Selecione ao menos um evento válido para disparar neste webhook.' };
  }

  let secret: string | undefined;
  if (typeof input.secret === 'string' && input.secret.trim()) {
    const trimmedSecret = input.secret.trim();
    if (trimmedSecret.length < 12) {
      return {
        valid: false,
        error: 'O segredo de assinatura deve ter no mínimo 12 caracteres (ou deixe em branco para gerar automaticamente).',
      };
    }
    if (/\s/.test(trimmedSecret)) {
      return { valid: false, error: 'O segredo de assinatura não pode conter espaços.' };
    }
    secret = trimmedSecret;
  }

  const headersCheck = validateWebhookHeaders(input.headers);
  if (!headersCheck.valid) {
    return { valid: false, error: headersCheck.error };
  }

  return {
    valid: true,
    data: {
      name,
      targetSystem,
      url: urlCheck.normalizedUrl,
      events,
      secret,
      headers: headersCheck.headers,
    },
  };
}

export interface WebhookPayloadEnvelope {
  id: string;
  event: WebhookEventName;
  occurredAt: string;
  tenant: {
    id: string;
    slug: string;
    companyName: string;
    nicheId: string;
  };
  data: Record<string, unknown>;
}

export function buildWebhookEnvelope(params: {
  deliveryId: string;
  event: WebhookEventName;
  tenant: { id: string; slug: string; companyName: string; nicheId: string };
  data: Record<string, unknown>;
  occurredAt?: string;
}): WebhookPayloadEnvelope {
  return {
    id: params.deliveryId,
    event: params.event,
    occurredAt: params.occurredAt ?? new Date().toISOString(),
    tenant: {
      id: params.tenant.id,
      slug: params.tenant.slug,
      companyName: params.tenant.companyName,
      nicheId: params.tenant.nicheId,
    },
    data: params.data,
  };
}

export function buildSamplePayloadForEvent(
  event: WebhookEventName,
  tenant: { id: string; slug: string; companyName: string; nicheId: string },
): WebhookPayloadEnvelope {
  const sampleDataByEvent: Record<WebhookEventType, Record<string, unknown>> = {
    'lead.created': {
      leadId: 'lead-demo-1042',
      name: 'Mariana Costa',
      phone: '+55 11 98765-4321',
      stage: 'novo',
      category: 'principal',
      estimatedValueBRL: 185000,
      source: 'whatsapp_baileys',
    },
    'lead.stage_changed': {
      leadId: 'lead-demo-1042',
      name: 'Mariana Costa',
      previousStage: 'qualificado',
      currentStage: 'proposta',
      estimatedValueBRL: 185000,
    },
    'message.received': {
      leadId: 'lead-demo-1042',
      customerName: 'Mariana Costa',
      mediaType: 'audio',
      text: 'Olá, quero receber uma simulação atualizada para fechar hoje.',
      channel: 'whatsapp',
    },
    'message.sent': {
      leadId: 'lead-demo-1042',
      customerName: 'Mariana Costa',
      sender: 'ia',
      mediaType: 'text',
      text: 'Perfeito! Preparei sua proposta atualizada e enviei o resumo completo.',
    },
    'proposal.generated': {
      leadId: 'lead-demo-1042',
      customerName: 'Mariana Costa',
      amountBRL: 185000,
      termMonths: 72,
      installmentBRL: 2980.45,
      cardImageUrl: '/api/media/proposta-card-demo.png',
    },
    'invoice.created': {
      invoiceId: 'FAT-2026-099',
      customerName: 'Mariana Costa',
      amountBRL: 2980.45,
      dueDate: '2026-12-20',
      status: 'pendente',
      paymentMethod: 'pix_boleto',
    },
    'invoice.paid': {
      invoiceId: 'FAT-2026-099',
      customerName: 'Mariana Costa',
      amountBRL: 2980.45,
      paidAt: '2026-12-09 16:05',
      status: 'pago',
    },
    'whatsapp.session_updated': {
      sessionId: 'sess-principal',
      sessionName: 'Atendimento Principal',
      status: 'conectado',
      phone: '+55 11 99999-0000',
    },
  };

  const normalized = normalizeWebhookEventName(event);
  const customTemplate = CUSTOM_WEBHOOK_EVENT_TEMPLATES.find((t) => t.event === normalized);
  const data =
    (sampleDataByEvent as Record<string, Record<string, unknown>>)[normalized] ??
    customTemplate?.sampleData ?? {
      source: 'painel_manual',
      referenceId: 'evt-custom-001',
      status: 'disparado',
      notes: 'Evento personalizado disparado diretamente pelo painel.',
    };

  return buildWebhookEnvelope({
    deliveryId: 'whdel_exemplo_01',
    event: normalized || 'lead.created',
    tenant,
    occurredAt: '2026-12-09T19:00:00.000Z',
    data,
  });
}
