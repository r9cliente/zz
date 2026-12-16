import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildCloudBlueprintPayload,
  buildCloudControlSnapshots,
  createDefaultAutomationAlertsHubState,
  evaluateAlertRules,
  maskSecretValue,
  resolveBlueprintTargetTenantIds,
  severityMeetsMinimum,
  validateOutboundAutomationUrl,
  type AlertChannelPlatform,
  type AlertChannelRecord,
  type AlertDeliveryLogItem,
  type AlertRuleRecord,
  type AlertSeverity,
  type AutomationAlertsHubState,
  type AutomationCategoryId,
  type AutomationHubBlueprint,
  type AutomationOfferTier,
  type AutomationPlatformId,
  type AutomationScope,
  type EvaluatedAlertFinding,
} from '../shared/automationAlertsHub.js';
import {
  deleteTenantKeySecret,
  getTenantKeySecret,
  storeTenantKeySecret,
} from './keyVault.js';
import { assertPublicHttpsEndpoint } from './networkGuard.js';
import { signWebhookPayload } from './webhookDispatcher.js';
import { collectGlobalTelemetrySnapshot } from './globalTelemetryService.js';
import { getProductionControlConfig } from './productionControlStore.js';
import { getLicenseTunnelPublicSnapshot } from './licenseTunnelStore.js';
import { store } from './store.js';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const HUB_FILE = path.join(DATA_DIR, 'automation-alerts-hub.json');
const OUTBOUND_TIMEOUT_MS = 7000;
const MAX_DELIVERIES = 120;

const VALID_CHANNEL_PLATFORMS = new Set<AlertChannelPlatform>([
  'n8n',
  'make',
  'zapier',
  'slack',
  'discord',
  'telegram_bot',
  'whatsapp_gateway',
  'custom_https',
]);

const VALID_SEVERITIES = new Set<AlertSeverity>(['info', 'warning', 'critical']);

const VALID_AUTO_PLATFORMS = new Set<AutomationPlatformId>([
  'n8n',
  'make',
  'zapier',
  'typebot',
  'whatsapp_ai',
  'crm_erp',
  'billing_pix',
  'webhook_https',
]);

const VALID_AUTO_CATEGORIES = new Set<AutomationCategoryId>([
  'atendimento',
  'crm_vendas',
  'financeiro',
  'erp_ops',
  'integracoes',
  'operacoes',
]);

const VALID_TIERS = new Set<AutomationOfferTier>(['incluso', 'addon_pro', 'enterprise']);

function channelSecretKey(id: string): string {
  return `alert_channel_secret:${id}`;
}

function blueprintSecretKey(id: string): string {
  return `automation_bp_secret:${id}`;
}

let hubState: AutomationAlertsHubState = loadState();

function loadState(): AutomationAlertsHubState {
  const defaults = createDefaultAutomationAlertsHubState();
  try {
    if (!fs.existsSync(HUB_FILE)) {
      return defaults;
    }
    const raw = fs.readFileSync(HUB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AutomationAlertsHubState>;
    return {
      techCompanyName:
        typeof parsed.techCompanyName === 'string' && parsed.techCompanyName.trim()
          ? parsed.techCompanyName.trim().slice(0, 120)
          : defaults.techCompanyName,
      autoEvaluateEnabled:
        typeof parsed.autoEvaluateEnabled === 'boolean'
          ? parsed.autoEvaluateEnabled
          : defaults.autoEvaluateEnabled,
      channels: Array.isArray(parsed.channels) ? parsed.channels : defaults.channels,
      rules:
        Array.isArray(parsed.rules) && parsed.rules.length > 0 ? parsed.rules : defaults.rules,
      blueprints:
        Array.isArray(parsed.blueprints) && parsed.blueprints.length > 0
          ? parsed.blueprints
          : defaults.blueprints,
      deliveries: Array.isArray(parsed.deliveries)
        ? parsed.deliveries.slice(0, MAX_DELIVERIES)
        : [],
      lastEvaluationAt:
        typeof parsed.lastEvaluationAt === 'string' ? parsed.lastEvaluationAt : null,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : defaults.updatedAt,
    };
  } catch {
    return defaults;
  }
}

function saveState(): void {
  hubState.updatedAt = new Date().toISOString();
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(HUB_FILE, JSON.stringify(hubState, null, 2), { mode: 0o600 });
  } catch {
    // ignore disk persistence error in restricted environments
  }
}

function pushDelivery(entry: Omit<AlertDeliveryLogItem, 'id' | 'timestamp'>): AlertDeliveryLogItem {
  const item: AlertDeliveryLogItem = {
    id: `dlv_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  hubState.deliveries = [item, ...hubState.deliveries].slice(0, MAX_DELIVERIES);
  saveState();
  return item;
}

async function sendSignedJsonPost(params: {
  url: string;
  secretKey?: string;
  eventHeader: string;
  body: Record<string, unknown>;
}): Promise<{ ok: boolean; httpStatus: number | null; latencyMs: number; detail: string; host: string }> {
  const check = validateOutboundAutomationUrl(params.url);
  if (!check.valid) {
    throw new Error(check.error || 'Endpoint HTTPS inválido.');
  }

  const safeUrl = await assertPublicHttpsEndpoint(check.normalizedUrl, {
    label: 'Webhook de Automação / Alerta',
  });
  const rawBody = JSON.stringify(params.body);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const secret = params.secretKey ? getTenantKeySecret(params.secretKey) : null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'User-Agent': 'ZapSaaSPro-AutomationHub/1.0',
    'X-ZapSaaS-Event': params.eventHeader,
    'X-ZapSaaS-Timestamp': timestamp,
  };
  if (secret) {
    headers['X-ZapSaaS-Signature-256'] = signWebhookPayload(secret, timestamp, rawBody);
  }

  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OUTBOUND_TIMEOUT_MS);
  try {
    const response = await fetch(safeUrl.toString(), {
      method: 'POST',
      headers,
      body: rawBody,
      redirect: 'error',
      signal: controller.signal,
    });
    const latencyMs = Date.now() - startedAt;
    const textPreview = (await response.text().catch(() => '')).slice(0, 180).trim();
    return {
      ok: response.ok,
      httpStatus: response.status,
      latencyMs,
      detail: response.ok
        ? `HTTP ${response.status} OK${textPreview ? ` — ${textPreview}` : ''}`
        : `HTTP ${response.status}${textPreview ? ` — ${textPreview}` : ''}`,
      host: safeUrl.hostname,
    };
  } catch (error) {
    const latencyMs = Date.now() - startedAt;
    return {
      ok: false,
      httpStatus: null,
      latencyMs,
      detail: error instanceof Error ? error.message.slice(0, 220) : 'Falha de conexão HTTPS.',
      host: safeUrl.hostname,
    };
  } finally {
    clearTimeout(timer);
  }
}

export function getAutomationAlertsHubState(): AutomationAlertsHubState {
  return structuredClone(hubState);
}

export function updateAutomationAlertsSettings(patch: {
  techCompanyName?: string;
  autoEvaluateEnabled?: boolean;
}): AutomationAlertsHubState {
  if (typeof patch.techCompanyName === 'string' && patch.techCompanyName.trim().length >= 2) {
    hubState.techCompanyName = patch.techCompanyName.trim().slice(0, 120);
  }
  if (typeof patch.autoEvaluateEnabled === 'boolean') {
    hubState.autoEvaluateEnabled = patch.autoEvaluateEnabled;
  }
  saveState();
  return getAutomationAlertsHubState();
}

export function createAlertChannel(input: {
  name: string;
  platform: AlertChannelPlatform;
  endpointUrl: string;
  minSeverity?: AlertSeverity;
  secret?: string;
  enabled?: boolean;
}): AlertChannelRecord {
  const name = String(input.name || '').trim().slice(0, 100);
  if (name.length < 2) {
    throw new Error('Informe um nome com pelo menos 2 caracteres para o canal de alerta.');
  }
  if (!VALID_CHANNEL_PLATFORMS.has(input.platform)) {
    throw new Error('Plataforma de canal inválida.');
  }
  const urlCheck = validateOutboundAutomationUrl(String(input.endpointUrl || ''));
  if (!urlCheck.valid) {
    throw new Error(urlCheck.error || 'URL do canal inválida.');
  }
  const minSeverity: AlertSeverity =
    input.minSeverity && VALID_SEVERITIES.has(input.minSeverity) ? input.minSeverity : 'warning';

  const id = `ch_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const rawSecret = typeof input.secret === 'string' ? input.secret.trim() : '';
  if (rawSecret) {
    storeTenantKeySecret(channelSecretKey(id), rawSecret);
  }
  const nowIso = new Date().toISOString();
  const record: AlertChannelRecord = {
    id,
    name,
    platform: input.platform,
    endpointUrl: urlCheck.normalizedUrl,
    minSeverity,
    enabled: input.enabled !== false,
    hasSecret: Boolean(rawSecret),
    secretMask: rawSecret ? maskSecretValue(rawSecret) : '',
    createdAt: nowIso,
    updatedAt: nowIso,
    lastTestedAt: null,
    lastStatus: 'never',
    lastHttpCode: null,
    lastError: null,
  };
  hubState.channels = [record, ...hubState.channels].slice(0, 40);
  saveState();
  return structuredClone(record);
}

export function updateAlertChannel(
  id: string,
  patch: {
    name?: string;
    enabled?: boolean;
    minSeverity?: AlertSeverity;
    endpointUrl?: string;
    secret?: string;
    clearSecret?: boolean;
  },
): AlertChannelRecord {
  const target = hubState.channels.find((c) => c.id === id);
  if (!target) {
    throw new Error('Canal de alerta não encontrado.');
  }
  if (typeof patch.name === 'string' && patch.name.trim().length >= 2) {
    target.name = patch.name.trim().slice(0, 100);
  }
  if (typeof patch.enabled === 'boolean') {
    target.enabled = patch.enabled;
  }
  if (patch.minSeverity && VALID_SEVERITIES.has(patch.minSeverity)) {
    target.minSeverity = patch.minSeverity;
  }
  if (typeof patch.endpointUrl === 'string' && patch.endpointUrl.trim()) {
    const check = validateOutboundAutomationUrl(patch.endpointUrl);
    if (!check.valid) throw new Error(check.error || 'URL inválida.');
    target.endpointUrl = check.normalizedUrl;
  }
  if (patch.clearSecret) {
    deleteTenantKeySecret(channelSecretKey(id));
    target.hasSecret = false;
    target.secretMask = '';
  } else if (typeof patch.secret === 'string' && patch.secret.trim()) {
    storeTenantKeySecret(channelSecretKey(id), patch.secret.trim());
    target.hasSecret = true;
    target.secretMask = maskSecretValue(patch.secret.trim());
  }
  target.updatedAt = new Date().toISOString();
  saveState();
  return structuredClone(target);
}

export function deleteAlertChannel(id: string): boolean {
  const before = hubState.channels.length;
  hubState.channels = hubState.channels.filter((c) => c.id !== id);
  if (hubState.channels.length === before) return false;
  deleteTenantKeySecret(channelSecretKey(id));
  saveState();
  return true;
}

export async function testAlertChannel(id: string): Promise<{
  channel: AlertChannelRecord;
  delivery: AlertDeliveryLogItem;
}> {
  const target = hubState.channels.find((c) => c.id === id);
  if (!target) {
    throw new Error('Canal de alerta não encontrado.');
  }
  const result = await sendSignedJsonPost({
    url: target.endpointUrl,
    secretKey: channelSecretKey(target.id),
    eventHeader: 'superadmin.alert.test',
    body: {
      event: 'superadmin.alert.test',
      platform: target.platform,
      channelName: target.name,
      techCompany: hubState.techCompanyName,
      severity: 'info',
      message: 'Teste de conectividade do motor de Alertas Ativos do ZapSaaSPro.',
      sentAt: new Date().toISOString(),
    },
  });

  target.lastTestedAt = new Date().toISOString();
  target.lastStatus = result.ok ? 'ok' : 'error';
  target.lastHttpCode = result.httpStatus;
  target.lastError = result.ok ? null : result.detail;
  target.updatedAt = target.lastTestedAt;

  const delivery = pushDelivery({
    kind: 'channel_test',
    title: `Teste de canal (${target.platform})`,
    targetName: target.name,
    targetHost: result.host,
    severity: 'info',
    status: result.ok ? 'delivered' : 'failed',
    httpStatus: result.httpStatus,
    latencyMs: result.latencyMs,
    detail: result.detail,
  });

  return { channel: structuredClone(target), delivery };
}

export function updateAlertRule(
  id: string,
  patch: {
    enabled?: boolean;
    threshold?: number;
    cooldownMinutes?: number;
    severity?: AlertSeverity;
  },
): AlertRuleRecord {
  const rule = hubState.rules.find((r) => r.id === id);
  if (!rule) {
    throw new Error('Regra de alerta não encontrada.');
  }
  if (typeof patch.enabled === 'boolean') {
    rule.enabled = patch.enabled;
  }
  if (typeof patch.threshold === 'number' && Number.isFinite(patch.threshold)) {
    rule.threshold = Math.max(1, Math.min(1000, Math.round(patch.threshold)));
  }
  if (typeof patch.cooldownMinutes === 'number' && Number.isFinite(patch.cooldownMinutes)) {
    rule.cooldownMinutes = Math.max(1, Math.min(1440, Math.round(patch.cooldownMinutes)));
  }
  if (patch.severity && VALID_SEVERITIES.has(patch.severity)) {
    rule.severity = patch.severity;
  }
  saveState();
  return structuredClone(rule);
}

export async function evaluateAndDispatchActiveAlerts(options?: {
  dryRun?: boolean;
}): Promise<{
  evaluatedAt: string;
  findings: EvaluatedAlertFinding[];
  dispatchedCount: number;
  deliveries: AlertDeliveryLogItem[];
}> {
  const dryRun = options?.dryRun === true;
  const telemetry = await collectGlobalTelemetrySnapshot();
  const prodConfig = getProductionControlConfig();
  const nowIso = new Date().toISOString();
  const nowMs = Date.parse(nowIso);

  const findings = evaluateAlertRules(telemetry, hubState.rules, {
    maintenanceMode: prodConfig.maintenanceMode,
    nowMs,
  });

  hubState.lastEvaluationAt = nowIso;
  const deliveries: AlertDeliveryLogItem[] = [];
  const enabledChannels = hubState.channels.filter((c) => c.enabled);

  for (const finding of findings) {
    if (finding.suppressedByCooldown && !dryRun) continue;

    if (dryRun || enabledChannels.length === 0) {
      deliveries.push(
        pushDelivery({
          kind: 'alert',
          title: finding.ruleName,
          targetName:
            enabledChannels.length === 0 ? 'Painel NOC (sem webhook configurado)' : 'Simulação Dry-Run',
          targetHost: 'local-noc',
          severity: finding.severity,
          status: 'dry_run',
          httpStatus: null,
          latencyMs: 0,
          detail: finding.summary,
        }),
      );
      continue;
    }

    const matchingChannels = enabledChannels.filter((c) =>
      severityMeetsMinimum(finding.severity, c.minSeverity),
    );
    if (matchingChannels.length === 0) continue;

    for (const channel of matchingChannels) {
      const result = await sendSignedJsonPost({
        url: channel.endpointUrl,
        secretKey: channelSecretKey(channel.id),
        eventHeader: `superadmin.alert.${finding.metricKey}`,
        body: {
          event: `superadmin.alert.${finding.metricKey}`,
          techCompany: hubState.techCompanyName,
          ruleId: finding.ruleId,
          ruleName: finding.ruleName,
          severity: finding.severity,
          currentValue: finding.currentValue,
          threshold: finding.threshold,
          unit: finding.unit,
          summary: finding.summary,
          affectedEntities: finding.affectedEntities,
          overallHealthScore: telemetry.overallHealthScore,
          evaluatedAt: nowIso,
        },
      });
      deliveries.push(
        pushDelivery({
          kind: 'alert',
          title: finding.ruleName,
          targetName: channel.name,
          targetHost: result.host,
          severity: finding.severity,
          status: result.ok ? 'delivered' : 'failed',
          httpStatus: result.httpStatus,
          latencyMs: result.latencyMs,
          detail: `${finding.summary} · ${result.detail}`,
        }),
      );
    }

    const rule = hubState.rules.find((r) => r.id === finding.ruleId);
    if (rule) {
      rule.lastTriggeredAt = nowIso;
      rule.triggerCount += 1;
    }
  }

  saveState();
  return {
    evaluatedAt: nowIso,
    findings,
    dispatchedCount: deliveries.filter((d) => d.status === 'delivered').length,
    deliveries,
  };
}

export function createAutomationBlueprint(input: {
  name: string;
  description: string;
  providerCompany?: string;
  platform: AutomationPlatformId;
  category: AutomationCategoryId;
  triggerEvent: string;
  endpointUrl: string;
  scope?: AutomationScope;
  targetTenantIds?: string[];
  autoProvisionNewTenants?: boolean;
  offerTier?: AutomationOfferTier;
  secret?: string;
  enabled?: boolean;
}): AutomationHubBlueprint {
  const name = String(input.name || '').trim().slice(0, 120);
  if (name.length < 3) {
    throw new Error('Informe um nome com pelo menos 3 caracteres para a automação.');
  }
  if (!VALID_AUTO_PLATFORMS.has(input.platform)) {
    throw new Error('Plataforma de automação inválida.');
  }
  if (!VALID_AUTO_CATEGORIES.has(input.category)) {
    throw new Error('Categoria de automação inválida.');
  }
  const urlCheck = validateOutboundAutomationUrl(String(input.endpointUrl || ''));
  if (!urlCheck.valid) {
    throw new Error(urlCheck.error || 'Endpoint HTTPS da automação inválido.');
  }
  const triggerEvent = String(input.triggerEvent || 'lead.created').trim().slice(0, 80);
  const scope: AutomationScope =
    input.scope === 'selected_tenants' ? 'selected_tenants' : 'all_tenants';
  const offerTier: AutomationOfferTier =
    input.offerTier && VALID_TIERS.has(input.offerTier) ? input.offerTier : 'incluso';

  const id = `auto_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const rawSecret = typeof input.secret === 'string' ? input.secret.trim() : '';
  if (rawSecret) {
    storeTenantKeySecret(blueprintSecretKey(id), rawSecret);
  }

  const nowIso = new Date().toISOString();
  const blueprint: AutomationHubBlueprint = {
    id,
    name,
    description: String(input.description || '').trim().slice(0, 400),
    providerCompany:
      String(input.providerCompany || hubState.techCompanyName).trim().slice(0, 120) ||
      hubState.techCompanyName,
    platform: input.platform,
    category: input.category,
    triggerEvent: triggerEvent || 'lead.created',
    endpointUrl: urlCheck.normalizedUrl,
    scope,
    targetTenantIds: Array.isArray(input.targetTenantIds)
      ? input.targetTenantIds.filter((t) => typeof t === 'string').slice(0, 100)
      : [],
    deployedTenantIds: [],
    autoProvisionNewTenants: input.autoProvisionNewTenants !== false,
    offerTier,
    enabled: input.enabled !== false,
    hasSecret: Boolean(rawSecret),
    secretMask: rawSecret ? maskSecretValue(rawSecret) : '',
    runCount: 0,
    lastRunAt: null,
    lastDeployedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  hubState.blueprints = [blueprint, ...hubState.blueprints].slice(0, 80);
  saveState();
  return structuredClone(blueprint);
}

export function updateAutomationBlueprint(
  id: string,
  patch: {
    name?: string;
    description?: string;
    providerCompany?: string;
    endpointUrl?: string;
    triggerEvent?: string;
    scope?: AutomationScope;
    targetTenantIds?: string[];
    autoProvisionNewTenants?: boolean;
    offerTier?: AutomationOfferTier;
    enabled?: boolean;
    secret?: string;
    clearSecret?: boolean;
  },
): AutomationHubBlueprint {
  const bp = hubState.blueprints.find((b) => b.id === id);
  if (!bp) {
    throw new Error('Automação não encontrada.');
  }
  if (typeof patch.name === 'string' && patch.name.trim().length >= 3) {
    bp.name = patch.name.trim().slice(0, 120);
  }
  if (typeof patch.description === 'string') {
    bp.description = patch.description.trim().slice(0, 400);
  }
  if (typeof patch.providerCompany === 'string' && patch.providerCompany.trim()) {
    bp.providerCompany = patch.providerCompany.trim().slice(0, 120);
  }
  if (typeof patch.endpointUrl === 'string' && patch.endpointUrl.trim()) {
    const check = validateOutboundAutomationUrl(patch.endpointUrl);
    if (!check.valid) throw new Error(check.error || 'Endpoint HTTPS inválido.');
    bp.endpointUrl = check.normalizedUrl;
  }
  if (typeof patch.triggerEvent === 'string' && patch.triggerEvent.trim()) {
    bp.triggerEvent = patch.triggerEvent.trim().slice(0, 80);
  }
  if (patch.scope === 'all_tenants' || patch.scope === 'selected_tenants') {
    bp.scope = patch.scope;
  }
  if (Array.isArray(patch.targetTenantIds)) {
    bp.targetTenantIds = patch.targetTenantIds.filter((t) => typeof t === 'string').slice(0, 100);
  }
  if (typeof patch.autoProvisionNewTenants === 'boolean') {
    bp.autoProvisionNewTenants = patch.autoProvisionNewTenants;
  }
  if (patch.offerTier && VALID_TIERS.has(patch.offerTier)) {
    bp.offerTier = patch.offerTier;
  }
  if (typeof patch.enabled === 'boolean') {
    bp.enabled = patch.enabled;
  }
  if (patch.clearSecret) {
    deleteTenantKeySecret(blueprintSecretKey(id));
    bp.hasSecret = false;
    bp.secretMask = '';
  } else if (typeof patch.secret === 'string' && patch.secret.trim()) {
    storeTenantKeySecret(blueprintSecretKey(id), patch.secret.trim());
    bp.hasSecret = true;
    bp.secretMask = maskSecretValue(patch.secret.trim());
  }
  bp.updatedAt = new Date().toISOString();
  saveState();
  return structuredClone(bp);
}

export function deleteAutomationBlueprint(id: string): boolean {
  const before = hubState.blueprints.length;
  hubState.blueprints = hubState.blueprints.filter((b) => b.id !== id);
  if (hubState.blueprints.length === before) return false;
  deleteTenantKeySecret(blueprintSecretKey(id));
  saveState();
  return true;
}

export function deployAutomationBlueprintToTenants(
  id: string,
  options?: { forceAllTenants?: boolean; targetTenantIds?: string[] },
): {
  blueprint: AutomationHubBlueprint;
  deployedCount: number;
  tenantNames: string[];
} {
  const bp = hubState.blueprints.find((b) => b.id === id);
  if (!bp) {
    throw new Error('Automação não encontrada.');
  }
  if (options?.forceAllTenants) {
    bp.scope = 'all_tenants';
  } else if (Array.isArray(options?.targetTenantIds)) {
    bp.scope = 'selected_tenants';
    bp.targetTenantIds = options.targetTenantIds.slice(0, 100);
  }

  const allTenants = store.tenants;
  const resolvedIds = resolveBlueprintTargetTenantIds(bp, allTenants);
  const nowIso = new Date().toISOString();
  bp.enabled = true;
  bp.deployedTenantIds = resolvedIds;
  bp.lastDeployedAt = nowIso;
  bp.updatedAt = nowIso;

  const nameMap = new Map(allTenants.map((t) => [t.id, t.companyName]));
  const tenantNames = resolvedIds.map((tid) => nameMap.get(tid) || tid);

  pushDelivery({
    kind: 'automation_deploy',
    title: `Implantação: ${bp.name}`,
    targetName:
      bp.scope === 'all_tenants'
        ? `Todos os Tenants (${resolvedIds.length})`
        : `${resolvedIds.length} Tenant(s) selecionados`,
    targetHost: 'multi-tenant-fleet',
    severity: 'info',
    status: 'delivered',
    httpStatus: 200,
    latencyMs: 12,
    detail: `Automação ativada para: ${tenantNames.slice(0, 6).join(', ') || 'nenhum tenant ativo'}${tenantNames.length > 6 ? '...' : ''}.`,
  });

  saveState();
  return {
    blueprint: structuredClone(bp),
    deployedCount: resolvedIds.length,
    tenantNames,
  };
}

export async function testAutomationBlueprint(id: string): Promise<{
  blueprint: AutomationHubBlueprint;
  delivery: AlertDeliveryLogItem;
}> {
  const bp = hubState.blueprints.find((b) => b.id === id);
  if (!bp) {
    throw new Error('Automação não encontrada.');
  }
  const result = await sendSignedJsonPost({
    url: bp.endpointUrl,
    secretKey: blueprintSecretKey(bp.id),
    eventHeader: bp.triggerEvent,
    body: {
      event: bp.triggerEvent,
      blueprintId: bp.id,
      blueprintName: bp.name,
      providerCompany: bp.providerCompany,
      platform: bp.platform,
      category: bp.category,
      scope: bp.scope,
      deployedTenantsCount: bp.deployedTenantIds.length,
      testMode: true,
      sentAt: new Date().toISOString(),
    },
  });

  bp.runCount += 1;
  bp.lastRunAt = new Date().toISOString();
  bp.updatedAt = bp.lastRunAt;

  const delivery = pushDelivery({
    kind: 'automation_test',
    title: `Teste: ${bp.name}`,
    targetName: bp.platform.toUpperCase(),
    targetHost: result.host,
    severity: result.ok ? 'info' : 'warning',
    status: result.ok ? 'delivered' : 'failed',
    httpStatus: result.httpStatus,
    latencyMs: result.latencyMs,
    detail: result.detail,
  });

  saveState();
  return {
    blueprint: structuredClone(bp),
    delivery,
  };
}

export async function buildCloudSyncBundleForSuperAdmin() {
  const telemetry = await collectGlobalTelemetrySnapshot();
  const productionConfig = getProductionControlConfig();
  const tunnel = getLicenseTunnelPublicSnapshot();
  const snapshots = buildCloudControlSnapshots({
    productionConfig,
    hubState,
    telemetry,
    tunnelPublicHost: tunnel.config.subdomain || undefined,
    tunnelNodesCount: tunnel.machines.length,
  });
  const blueprints = hubState.blueprints.map(buildCloudBlueprintPayload);
  return {
    generatedAt: new Date().toISOString(),
    snapshots,
    blueprints,
  };
}
