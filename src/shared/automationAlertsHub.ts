import type { GlobalTelemetrySnapshot } from './globalTelemetry.js';
import type { ProductionControlConfig } from './productionControl.js';
import type { TenantRecord } from './tenants.js';

export type AlertChannelPlatform =
  | 'n8n'
  | 'make'
  | 'zapier'
  | 'slack'
  | 'discord'
  | 'telegram_bot'
  | 'whatsapp_gateway'
  | 'custom_https';

export type AlertSeverity = 'info' | 'warning' | 'critical';

export type AlertRuleMetricKey =
  | 'server_offline'
  | 'http_5xx_spike'
  | 'high_cpu_ram'
  | 'license_expiring'
  | 'service_degraded'
  | 'maintenance_active';

export interface AlertChannelRecord {
  id: string;
  name: string;
  platform: AlertChannelPlatform;
  endpointUrl: string;
  minSeverity: AlertSeverity;
  enabled: boolean;
  hasSecret: boolean;
  secretMask: string;
  createdAt: string;
  updatedAt: string;
  lastTestedAt: string | null;
  lastStatus: 'never' | 'ok' | 'error';
  lastHttpCode: number | null;
  lastError: string | null;
}

export interface AlertRuleRecord {
  id: string;
  metricKey: AlertRuleMetricKey;
  name: string;
  description: string;
  threshold: number;
  unit: string;
  severity: AlertSeverity;
  cooldownMinutes: number;
  enabled: boolean;
  lastTriggeredAt: string | null;
  triggerCount: number;
}

export interface EvaluatedAlertFinding {
  ruleId: string;
  metricKey: AlertRuleMetricKey;
  ruleName: string;
  severity: AlertSeverity;
  currentValue: number;
  threshold: number;
  unit: string;
  summary: string;
  affectedEntities: string[];
  suppressedByCooldown: boolean;
}

export interface AlertDeliveryLogItem {
  id: string;
  timestamp: string;
  kind: 'alert' | 'channel_test' | 'automation_test' | 'automation_deploy';
  title: string;
  targetName: string;
  targetHost: string;
  severity: AlertSeverity;
  status: 'delivered' | 'failed' | 'dry_run';
  httpStatus: number | null;
  latencyMs: number;
  detail: string;
}

export type AutomationPlatformId =
  | 'n8n'
  | 'make'
  | 'zapier'
  | 'typebot'
  | 'whatsapp_ai'
  | 'crm_erp'
  | 'billing_pix'
  | 'webhook_https';

export type AutomationCategoryId =
  | 'atendimento'
  | 'crm_vendas'
  | 'financeiro'
  | 'erp_ops'
  | 'integracoes'
  | 'operacoes';

export type AutomationScope = 'all_tenants' | 'selected_tenants';

export type AutomationOfferTier = 'incluso' | 'addon_pro' | 'enterprise';

export interface AutomationHubBlueprint {
  id: string;
  name: string;
  description: string;
  providerCompany: string;
  platform: AutomationPlatformId;
  category: AutomationCategoryId;
  triggerEvent: string;
  endpointUrl: string;
  scope: AutomationScope;
  targetTenantIds: string[];
  deployedTenantIds: string[];
  autoProvisionNewTenants: boolean;
  offerTier: AutomationOfferTier;
  enabled: boolean;
  hasSecret: boolean;
  secretMask: string;
  runCount: number;
  lastRunAt: string | null;
  lastDeployedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AutomationAlertsHubState {
  techCompanyName: string;
  autoEvaluateEnabled: boolean;
  channels: AlertChannelRecord[];
  rules: AlertRuleRecord[];
  blueprints: AutomationHubBlueprint[];
  deliveries: AlertDeliveryLogItem[];
  lastEvaluationAt: string | null;
  updatedAt: string;
}

export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl: string;
  host: string;
  error: string | null;
}

const SEVERITY_RANK: Record<AlertSeverity, number> = {
  info: 1,
  warning: 2,
  critical: 3,
};

export function severityMeetsMinimum(actual: AlertSeverity, minimum: AlertSeverity): boolean {
  return SEVERITY_RANK[actual] >= SEVERITY_RANK[minimum];
}

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!lower) return true;
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.endsWith('.localhost')
  ) {
    return true;
  }
  if (/^127\./.test(lower) || /^10\./.test(lower) || /^192\.168\./.test(lower) || /^169\.254\./.test(lower)) {
    return true;
  }
  const match172 = /^172\.(\d{1,3})\./.exec(lower);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  if (/^(fc|fd)[0-9a-f]{2}:/i.test(lower) || /^fe80:/i.test(lower)) {
    return true;
  }
  return false;
}

export function validateOutboundAutomationUrl(rawUrl: string): UrlValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      valid: false,
      normalizedUrl: '',
      host: '',
      error: 'Informe uma URL HTTPS pública para o webhook/automação.',
    };
  }
  if (trimmed.length > 500) {
    return {
      valid: false,
      normalizedUrl: '',
      host: '',
      error: 'A URL excede o limite de 500 caracteres.',
    };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      normalizedUrl: '',
      host: '',
      error: 'URL inválida. Use o formato https://seu-dominio.com/webhook.',
    };
  }
  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      normalizedUrl: '',
      host: '',
      error: 'Apenas endpoints HTTPS públicos são permitidos.',
    };
  }
  if (parsed.username || parsed.password) {
    return {
      valid: false,
      normalizedUrl: '',
      host: '',
      error: 'Credenciais embutidas na URL não são permitidas. Use o segredo HMAC.',
    };
  }
  if (!parsed.hostname.includes('.') || isPrivateOrBlockedHost(parsed.hostname)) {
    return {
      valid: false,
      normalizedUrl: '',
      host: '',
      error: 'Endereços locais, privados ou de metadados de nuvem são bloqueados por segurança.',
    };
  }
  return {
    valid: true,
    normalizedUrl: parsed.toString(),
    host: parsed.hostname.toLowerCase(),
    error: null,
  };
}

export function maskSecretValue(secret: string): string {
  const clean = secret.trim();
  if (!clean) return '';
  if (clean.length <= 8) return '••••••••';
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}

export function createDefaultAlertRules(): AlertRuleRecord[] {
  return [
    {
      id: 'rule_server_offline',
      metricKey: 'server_offline',
      name: 'Servidor ou Nó Offline / Degradado',
      description: 'Dispara quando qualquer servidor VPS, nó de licenças ou Instabox ficar offline ou degradado.',
      threshold: 1,
      unit: 'nós',
      severity: 'critical',
      cooldownMinutes: 15,
      enabled: true,
      lastTriggeredAt: null,
      triggerCount: 0,
    },
    {
      id: 'rule_http_5xx_spike',
      metricKey: 'http_5xx_spike',
      name: 'Pico de Erros HTTP 5xx',
      description: 'Dispara quando a taxa de erros 5xx da API ultrapassar o percentual definido.',
      threshold: 5,
      unit: '%',
      severity: 'critical',
      cooldownMinutes: 10,
      enabled: true,
      lastTriggeredAt: null,
      triggerCount: 0,
    },
    {
      id: 'rule_high_cpu_ram',
      metricKey: 'high_cpu_ram',
      name: 'Uso Crítico de CPU / RAM',
      description: 'Monitora pressão de CPU ou memória RAM acima do limite seguro nos nós ativos.',
      threshold: 85,
      unit: '%',
      severity: 'warning',
      cooldownMinutes: 20,
      enabled: true,
      lastTriggeredAt: null,
      triggerCount: 0,
    },
    {
      id: 'rule_license_expiring',
      metricKey: 'license_expiring',
      name: 'Licenças Expirando ou Bloqueadas',
      description: 'Notifica quando houver clientes com licença suspensa, expirada ou vencendo em poucos dias.',
      threshold: 5,
      unit: 'dias',
      severity: 'warning',
      cooldownMinutes: 60,
      enabled: true,
      lastTriggeredAt: null,
      triggerCount: 0,
    },
    {
      id: 'rule_service_degraded',
      metricKey: 'service_degraded',
      name: 'Serviço Core Degradado ou Pausado',
      description: 'Monitora provedores de IA, WhatsApp, Túnel Cloudflare e Gateways de pagamento.',
      threshold: 1,
      unit: 'serviços',
      severity: 'warning',
      cooldownMinutes: 15,
      enabled: true,
      lastTriggeredAt: null,
      triggerCount: 0,
    },
    {
      id: 'rule_maintenance_active',
      metricKey: 'maintenance_active',
      name: 'Modo de Manutenção Ativo',
      description: 'Informa automaticamente a equipe quando o sistema entrar em modo de manutenção global.',
      threshold: 1,
      unit: 'ativo',
      severity: 'info',
      cooldownMinutes: 30,
      enabled: true,
      lastTriggeredAt: null,
      triggerCount: 0,
    },
  ];
}

export function createDefaultAutomationBlueprints(nowIso: string = new Date().toISOString()): AutomationHubBlueprint[] {
  return [
    {
      id: 'auto_n8n_leads_whatsapp',
      name: 'n8n — Roteador Universal de Leads & WhatsApp',
      description:
        'Envia todo novo lead qualificado no WhatsApp para workflows n8n da sua empresa de tecnologia (CRM, Google Sheets, agenda e follow-up automático).',
      providerCompany: 'Hub de Tecnologia & Automações',
      platform: 'n8n',
      category: 'atendimento',
      triggerEvent: 'lead.created',
      endpointUrl: 'https://n8n.suaempresa.com.br/webhook/zapsaas-leads',
      scope: 'all_tenants',
      targetTenantIds: [],
      deployedTenantIds: [],
      autoProvisionNewTenants: true,
      offerTier: 'incluso',
      enabled: true,
      hasSecret: false,
      secretMask: '',
      runCount: 0,
      lastRunAt: null,
      lastDeployedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'auto_make_crm_sync',
      name: 'Make — Sincronização CRM, Funil & Planilhas',
      description:
        'Conecta vendas ganhas e propostas do WhatsApp ao Pipefy, RD Station, HubSpot, Kommo ou Google Sheets via cenário Make.',
      providerCompany: 'Hub de Tecnologia & Automações',
      platform: 'make',
      category: 'crm_vendas',
      triggerEvent: 'sale.won',
      endpointUrl: 'https://hook.us1.make.com/zapsaas-crm-sync',
      scope: 'all_tenants',
      targetTenantIds: [],
      deployedTenantIds: [],
      autoProvisionNewTenants: true,
      offerTier: 'incluso',
      enabled: true,
      hasSecret: false,
      secretMask: '',
      runCount: 0,
      lastRunAt: null,
      lastDeployedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'auto_pix_welcome_provision',
      name: 'PIX / Pagamento → Ativação Automática + Boas-Vindas',
      description:
        'Ao confirmar pagamento PIX/Stripe/Mercado Pago, libera licença, dispara onboarding no WhatsApp e cria cartão de implantação.',
      providerCompany: 'Hub de Tecnologia & Automações',
      platform: 'billing_pix',
      category: 'financeiro',
      triggerEvent: 'billing.paid',
      endpointUrl: 'https://automacoes.suaempresa.com.br/webhook/pix-ativacao',
      scope: 'all_tenants',
      targetTenantIds: [],
      deployedTenantIds: [],
      autoProvisionNewTenants: true,
      offerTier: 'incluso',
      enabled: true,
      hasSecret: false,
      secretMask: '',
      runCount: 0,
      lastRunAt: null,
      lastDeployedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'auto_whatsapp_ai_followup',
      name: 'WhatsApp + IA — Recuperação de Carrinho e Follow-up 24h',
      description:
        'Reengaja clientes que pararam de responder há 24h com mensagem personalizada pela IA e link direto de fechamento.',
      providerCompany: 'Hub de Tecnologia & Automações',
      platform: 'whatsapp_ai',
      category: 'atendimento',
      triggerEvent: 'lead.idle_24h',
      endpointUrl: 'https://automacoes.suaempresa.com.br/webhook/followup-ia',
      scope: 'all_tenants',
      targetTenantIds: [],
      deployedTenantIds: [],
      autoProvisionNewTenants: true,
      offerTier: 'addon_pro',
      enabled: true,
      hasSecret: false,
      secretMask: '',
      runCount: 0,
      lastRunAt: null,
      lastDeployedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'auto_zapier_universal',
      name: 'Zapier — Catch Hook para 6.000+ Aplicativos',
      description:
        'Ponte universal para clientes conectarem Trello, Notion, ClickUp, Slack, Conta Azul e qualquer app do ecossistema Zapier.',
      providerCompany: 'Hub de Tecnologia & Automações',
      platform: 'zapier',
      category: 'integracoes',
      triggerEvent: 'message.received',
      endpointUrl: 'https://hooks.zapier.com/hooks/catch/zapsaas/universal',
      scope: 'selected_tenants',
      targetTenantIds: [],
      deployedTenantIds: [],
      autoProvisionNewTenants: false,
      offerTier: 'addon_pro',
      enabled: false,
      hasSecret: false,
      secretMask: '',
      runCount: 0,
      lastRunAt: null,
      lastDeployedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'auto_erp_fiscal_nfe',
      name: 'ERP & Fiscal — Pedido Aprovado → Bling / Omie / NF-e',
      description:
        'Sincroniza pedidos fechados no WhatsApp com ERP do cliente para baixa de estoque e emissão automática de nota fiscal.',
      providerCompany: 'Hub de Tecnologia & Automações',
      platform: 'crm_erp',
      category: 'erp_ops',
      triggerEvent: 'order.approved',
      endpointUrl: 'https://automacoes.suaempresa.com.br/webhook/erp-fiscal',
      scope: 'selected_tenants',
      targetTenantIds: [],
      deployedTenantIds: [],
      autoProvisionNewTenants: false,
      offerTier: 'enterprise',
      enabled: false,
      hasSecret: false,
      secretMask: '',
      runCount: 0,
      lastRunAt: null,
      lastDeployedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'auto_typebot_triagem',
      name: 'Typebot — Triagem Interativa & Agendamento',
      description:
        'Integra fluxos visuais de qualificação e agendamento em Google Calendar para clínicas, escritórios, lojas e serviços.',
      providerCompany: 'Hub de Tecnologia & Automações',
      platform: 'typebot',
      category: 'atendimento',
      triggerEvent: 'conversation.started',
      endpointUrl: 'https://typebot.suaempresa.com.br/api/v1/webhooks/triagem',
      scope: 'all_tenants',
      targetTenantIds: [],
      deployedTenantIds: [],
      autoProvisionNewTenants: false,
      offerTier: 'incluso',
      enabled: true,
      hasSecret: false,
      secretMask: '',
      runCount: 0,
      lastRunAt: null,
      lastDeployedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'auto_daily_digest',
      name: 'Resumo Executivo Diário (08h) — Multi-Canal',
      description:
        'Consolida MRR, leads do dia, saúde dos servidores e alertas em um resumo diário enviado para WhatsApp, Slack ou Telegram.',
      providerCompany: 'Hub de Tecnologia & Automações',
      platform: 'webhook_https',
      category: 'operacoes',
      triggerEvent: 'schedule.daily_08h',
      endpointUrl: 'https://automacoes.suaempresa.com.br/webhook/resumo-diario',
      scope: 'all_tenants',
      targetTenantIds: [],
      deployedTenantIds: [],
      autoProvisionNewTenants: true,
      offerTier: 'incluso',
      enabled: true,
      hasSecret: false,
      secretMask: '',
      runCount: 0,
      lastRunAt: null,
      lastDeployedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

export function createDefaultAutomationAlertsHubState(
  nowIso: string = new Date().toISOString(),
): AutomationAlertsHubState {
  return {
    techCompanyName: 'Hub de Tecnologia & Automações',
    autoEvaluateEnabled: true,
    channels: [],
    rules: createDefaultAlertRules(),
    blueprints: createDefaultAutomationBlueprints(nowIso),
    deliveries: [],
    lastEvaluationAt: null,
    updatedAt: nowIso,
  };
}

function isWithinCooldown(lastTriggeredAt: string | null, cooldownMinutes: number, nowMs: number): boolean {
  if (!lastTriggeredAt || cooldownMinutes <= 0) return false;
  const lastMs = Date.parse(lastTriggeredAt);
  if (Number.isNaN(lastMs)) return false;
  return nowMs - lastMs < cooldownMinutes * 60_000;
}

export function evaluateAlertRules(
  snapshot: GlobalTelemetrySnapshot,
  rules: AlertRuleRecord[],
  options?: {
    maintenanceMode?: boolean;
    nowMs?: number;
  },
): EvaluatedAlertFinding[] {
  const nowMs = options?.nowMs ?? Date.now();
  const findings: EvaluatedAlertFinding[] = [];

  for (const rule of rules) {
    if (!rule.enabled) continue;
    const suppressedByCooldown = isWithinCooldown(rule.lastTriggeredAt, rule.cooldownMinutes, nowMs);

    if (rule.metricKey === 'server_offline') {
      const badServers = snapshot.servers.filter(
        (srv) => srv.status === 'offline' || srv.status === 'degraded',
      );
      if (badServers.length >= Math.max(1, rule.threshold)) {
        findings.push({
          ruleId: rule.id,
          metricKey: rule.metricKey,
          ruleName: rule.name,
          severity: rule.severity,
          currentValue: badServers.length,
          threshold: rule.threshold,
          unit: rule.unit,
          summary: `${badServers.length} servidor(es) em estado degradado ou offline: ${badServers.map((s) => s.name).join(', ')}.`,
          affectedEntities: badServers.map((s) => s.name),
          suppressedByCooldown,
        });
      }
      continue;
    }

    if (rule.metricKey === 'http_5xx_spike') {
      const total = snapshot.http.totalRequests;
      const rate5xx = total > 0 ? Number(((snapshot.http.status5xx / total) * 100).toFixed(2)) : 0;
      if (total >= 5 && rate5xx >= rule.threshold) {
        findings.push({
          ruleId: rule.id,
          metricKey: rule.metricKey,
          ruleName: rule.name,
          severity: rule.severity,
          currentValue: rate5xx,
          threshold: rule.threshold,
          unit: rule.unit,
          summary: `Taxa de erros HTTP 5xx em ${rate5xx}% (${snapshot.http.status5xx}/${total} requisições).`,
          affectedEntities: snapshot.http.topRoutes.filter((r) => r.errors > 0).map((r) => r.route),
          suppressedByCooldown,
        });
      }
      continue;
    }

    if (rule.metricKey === 'high_cpu_ram') {
      const hotNodes = snapshot.servers.filter(
        (srv) =>
          (srv.cpuPercent !== null && srv.cpuPercent >= rule.threshold) ||
          (srv.ramPercent !== null && srv.ramPercent >= rule.threshold),
      );
      if (hotNodes.length > 0) {
        const peak = Math.max(
          ...hotNodes.map((n) => Math.max(n.cpuPercent ?? 0, n.ramPercent ?? 0)),
        );
        findings.push({
          ruleId: rule.id,
          metricKey: rule.metricKey,
          ruleName: rule.name,
          severity: rule.severity,
          currentValue: Math.round(peak),
          threshold: rule.threshold,
          unit: rule.unit,
          summary: `${hotNodes.length} nó(s) com pico de CPU/RAM em ${Math.round(peak)}% (limite ${rule.threshold}%).`,
          affectedEntities: hotNodes.map((n) => n.name),
          suppressedByCooldown,
        });
      }
      continue;
    }

    if (rule.metricKey === 'license_expiring') {
      const riskyTenants = snapshot.tenants.filter(
        (t) =>
          !t.allowed ||
          t.effectiveStatus === 'suspensa' ||
          t.effectiveStatus === 'expirada' ||
          t.effectiveStatus === 'carencia' ||
          t.daysRemaining <= rule.threshold,
      );
      if (riskyTenants.length > 0) {
        findings.push({
          ruleId: rule.id,
          metricKey: rule.metricKey,
          ruleName: rule.name,
          severity: rule.severity,
          currentValue: riskyTenants.length,
          threshold: rule.threshold,
          unit: 'clientes',
          summary: `${riskyTenants.length} tenant(s) bloqueados, em carência ou vencendo em até ${rule.threshold} dias.`,
          affectedEntities: riskyTenants.slice(0, 8).map((t) => t.companyName),
          suppressedByCooldown,
        });
      }
      continue;
    }

    if (rule.metricKey === 'service_degraded') {
      const badServices = snapshot.services.filter(
        (svc) => svc.status === 'offline' || svc.status === 'degraded',
      );
      if (badServices.length >= Math.max(1, rule.threshold)) {
        findings.push({
          ruleId: rule.id,
          metricKey: rule.metricKey,
          ruleName: rule.name,
          severity: rule.severity,
          currentValue: badServices.length,
          threshold: rule.threshold,
          unit: rule.unit,
          summary: `${badServices.length} serviço(s) degradados/offline: ${badServices.map((s) => s.name).join(', ')}.`,
          affectedEntities: badServices.map((s) => s.name),
          suppressedByCooldown,
        });
      }
      continue;
    }

    if (rule.metricKey === 'maintenance_active' && options?.maintenanceMode) {
      findings.push({
        ruleId: rule.id,
        metricKey: rule.metricKey,
        ruleName: rule.name,
        severity: rule.severity,
        currentValue: 1,
        threshold: rule.threshold,
        unit: rule.unit,
        summary: 'Modo de manutenção global está ativo no ambiente de produção.',
        affectedEntities: ['Produção Global'],
        suppressedByCooldown,
      });
    }
  }

  return findings;
}

export function resolveBlueprintTargetTenantIds(
  blueprint: Pick<AutomationHubBlueprint, 'scope' | 'targetTenantIds'>,
  tenants: Pick<TenantRecord, 'id' | 'licenseStatus'>[],
): string[] {
  if (blueprint.scope === 'all_tenants') {
    return tenants
      .filter((t) => t.licenseStatus !== 'suspensa' && t.licenseStatus !== 'expirada')
      .map((t) => t.id)
      .slice(0, 100);
  }
  const existingIds = new Set(tenants.map((t) => t.id));
  return Array.from(new Set(blueprint.targetTenantIds.filter((id) => existingIds.has(id)))).slice(
    0,
    100,
  );
}

export interface CloudControlSnapshotPayload {
  id:
    | 'production_config'
    | 'license_tunnel_public'
    | 'alert_rules_summary'
    | 'automation_hub_summary'
    | 'telemetry_summary';
  kind:
    | 'production_config'
    | 'license_tunnel_public'
    | 'alert_rules_summary'
    | 'automation_hub_summary'
    | 'telemetry_summary';
  environment: 'production' | 'staging' | 'maintenance';
  version: number;
  activeCount: number;
  totalCount: number;
  status: 'synced' | 'degraded' | 'paused';
  label: string;
  configMap: Record<string, string | number | boolean>;
}

export interface CloudAutomationBlueprintPayload {
  id: string;
  name: string;
  description: string;
  providerCompany: string;
  platform: AutomationPlatformId;
  category: AutomationCategoryId;
  triggerEvent: string;
  webhookHost: string;
  scope: AutomationScope;
  targetTenantIds: string[];
  deployedCount: number;
  autoProvisionNewTenants: boolean;
  offerTier: AutomationOfferTier;
  enabled: boolean;
}

function extractSafeHost(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().slice(0, 120);
  } catch {
    return 'unconfigured';
  }
}

/**
 * Builds strictly-typed, secret-free native Firestore snapshot objects (no JSON.stringify!).
 * Never includes API keys, HMAC secrets, tokens, or PII beyond admin metadata.
 */
export function buildCloudControlSnapshots(params: {
  productionConfig?: ProductionControlConfig | null;
  hubState: AutomationAlertsHubState;
  telemetry?: GlobalTelemetrySnapshot | null;
  tunnelPublicHost?: string;
  tunnelNodesCount?: number;
}): CloudControlSnapshotPayload[] {
  const prod = params.productionConfig;
  const env: 'production' | 'staging' | 'maintenance' = prod?.maintenanceMode
    ? 'maintenance'
    : prod?.stage === 'staging' || prod?.stage === 'homologacao'
      ? 'staging'
      : 'production';

  const snapshots: CloudControlSnapshotPayload[] = [];

  if (prod) {
    const subsystemFlags = [
      prod.allowNewTenantSignups,
      prod.allowAiReplies,
      prod.allowWhatsappDispatch,
      prod.allowBroadcastCampaigns,
      prod.allowWebhooksOutbound,
      prod.allowPublicVisualSearch,
      prod.strictLicenseEnforcement,
    ];
    const enabledServices = subsystemFlags.filter(Boolean).length;
    snapshots.push({
      id: 'production_config',
      kind: 'production_config',
      environment: env,
      version: 1,
      activeCount: enabledServices,
      totalCount: subsystemFlags.length,
      status: prod.maintenanceMode ? 'paused' : 'synced',
      label: `Produção (${prod.stage}) · ${prod.releaseTag || 'v1.0'}`.slice(0, 160),
      configMap: {
        stage: prod.stage,
        primaryDomain: prod.primaryDomain.slice(0, 180),
        releaseTag: prod.releaseTag.slice(0, 40),
        maintenanceMode: Boolean(prod.maintenanceMode),
        apiRateLimitPerMinute: prod.apiRateLimitPerMinute,
        enforceHttpsHsts: Boolean(prod.enforceHttpsHsts),
        allowNewTenantSignups: Boolean(prod.allowNewTenantSignups),
        allowAiReplies: Boolean(prod.allowAiReplies),
        allowWhatsappDispatch: Boolean(prod.allowWhatsappDispatch),
        allowBroadcastCampaigns: Boolean(prod.allowBroadcastCampaigns),
        allowWebhooksOutbound: Boolean(prod.allowWebhooksOutbound),
        allowPublicVisualSearch: Boolean(prod.allowPublicVisualSearch),
        strictLicenseEnforcement: Boolean(prod.strictLicenseEnforcement),
      },
    });
  }

  const enabledRules = params.hubState.rules.filter((r) => r.enabled).length;
  const enabledChannels = params.hubState.channels.filter((c) => c.enabled).length;
  snapshots.push({
    id: 'alert_rules_summary',
    kind: 'alert_rules_summary',
    environment: env,
    version: 1,
    activeCount: enabledRules,
    totalCount: params.hubState.rules.length,
    status: enabledChannels > 0 ? 'synced' : 'degraded',
    label: `${enabledRules}/${params.hubState.rules.length} regras ativas · ${enabledChannels} canais`.slice(
      0,
      160,
    ),
    configMap: {
      autoEvaluateEnabled: Boolean(params.hubState.autoEvaluateEnabled),
      enabledRulesCount: enabledRules,
      totalRulesCount: params.hubState.rules.length,
      enabledChannelsCount: enabledChannels,
      totalChannelsCount: params.hubState.channels.length,
    },
  });

  const enabledBlueprints = params.hubState.blueprints.filter((b) => b.enabled).length;
  const allTenantsBlueprints = params.hubState.blueprints.filter(
    (b) => b.enabled && b.scope === 'all_tenants',
  ).length;
  snapshots.push({
    id: 'automation_hub_summary',
    kind: 'automation_hub_summary',
    environment: env,
    version: 1,
    activeCount: enabledBlueprints,
    totalCount: params.hubState.blueprints.length,
    status: enabledBlueprints > 0 ? 'synced' : 'paused',
    label: `${params.hubState.techCompanyName} — ${enabledBlueprints} automações ativas`.slice(0, 160),
    configMap: {
      techCompanyName: params.hubState.techCompanyName.slice(0, 120),
      enabledBlueprintsCount: enabledBlueprints,
      totalBlueprintsCount: params.hubState.blueprints.length,
      allTenantsBlueprintsCount: allTenantsBlueprints,
    },
  });

  if (params.telemetry) {
    snapshots.push({
      id: 'telemetry_summary',
      kind: 'telemetry_summary',
      environment: env,
      version: 1,
      activeCount: params.telemetry.summary.serversOnline,
      totalCount: params.telemetry.summary.serversTotal,
      status:
        params.telemetry.overallState === 'saudavel'
          ? 'synced'
          : params.telemetry.overallState === 'critico'
            ? 'degraded'
            : 'synced',
      label: `Score ${params.telemetry.overallHealthScore}/100 · ${params.telemetry.summary.tenantsTotal} tenants`.slice(
        0,
        160,
      ),
      configMap: {
        overallHealthScore: params.telemetry.overallHealthScore,
        overallState: params.telemetry.overallState,
        serversOnline: params.telemetry.summary.serversOnline,
        serversTotal: params.telemetry.summary.serversTotal,
        servicesOnline: params.telemetry.summary.servicesOnline,
        servicesTotal: params.telemetry.summary.servicesTotal,
        tenantsTotal: params.telemetry.summary.tenantsTotal,
        tenantsActiveOrTrial: params.telemetry.summary.tenantsActiveOrTrial,
        httpTotalRequests: params.telemetry.http.totalRequests,
        httpStatus5xx: params.telemetry.http.status5xx,
        estimatedMrrBRL: params.telemetry.summary.estimatedMrrBRL,
      },
    });
  }

  if (params.tunnelPublicHost) {
    snapshots.push({
      id: 'license_tunnel_public',
      kind: 'license_tunnel_public',
      environment: env,
      version: 1,
      activeCount: params.tunnelNodesCount ?? 0,
      totalCount: params.tunnelNodesCount ?? 0,
      status: 'synced',
      label: `Túnel de Licenças: ${params.tunnelPublicHost}`.slice(0, 160),
      configMap: {
        publicHost: params.tunnelPublicHost.slice(0, 120),
        registeredNodes: params.tunnelNodesCount ?? 0,
      },
    });
  }

  return snapshots;
}

export function buildCloudBlueprintPayload(
  blueprint: AutomationHubBlueprint,
): CloudAutomationBlueprintPayload {
  return {
    id: blueprint.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128),
    name: blueprint.name.trim().slice(0, 120),
    description: blueprint.description.trim().slice(0, 400),
    providerCompany: blueprint.providerCompany.trim().slice(0, 120),
    platform: blueprint.platform,
    category: blueprint.category,
    triggerEvent: blueprint.triggerEvent.trim().slice(0, 80),
    webhookHost: extractSafeHost(blueprint.endpointUrl),
    scope: blueprint.scope,
    targetTenantIds: blueprint.targetTenantIds.slice(0, 100),
    deployedCount: blueprint.deployedTenantIds.length,
    autoProvisionNewTenants: Boolean(blueprint.autoProvisionNewTenants),
    offerTier: blueprint.offerTier,
    enabled: Boolean(blueprint.enabled),
  };
}
