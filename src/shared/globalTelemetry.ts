import {
  calculateQuotaUsagePercent,
  evaluateLicenseStatus,
  PLAN_SPECS,
  type LicenseStatus,
  type PlanId,
  type TelemetryEvent,
  type TenantRecord,
} from './tenants.js';
import type { VpsBlueprintRecord } from './superAdminStudio.js';
import type { CompanyLicenseMachine, LicenseTunnelProbeResult } from './licenseTunnel.js';
import type { InstaboxStatusResponse } from './instabox.js';
import type {
  ProductionChangeEvent,
  ProductionControlConfig,
  ProductionRuntimeMetrics,
} from './productionControl.js';
import type { BillingTransactionRecord, GatewayConfigPublic } from './billing.js';

export type TelemetryHealthState = 'online' | 'degraded' | 'offline' | 'standby';

export interface TelemetryServerNode {
  id: string;
  tier: 'control_plane' | 'studio_vps' | 'license_machine' | 'instabox';
  name: string;
  host: string;
  providerOrOs: string;
  role: string;
  status: TelemetryHealthState;
  cpuPercent: number | null;
  ramPercent: number | null;
  diskPercent: number | null;
  latencyMs: number | null;
  uptimeLabel: string;
  version: string;
  lastHeartbeatAt: string | null;
  detail: string;
}

export interface TelemetryServiceCard {
  id: string;
  name: string;
  category: 'infra' | 'ia' | 'mensageria' | 'financeiro' | 'seguranca';
  status: TelemetryHealthState;
  headlineMetric: string;
  subMetric: string;
  detail: string;
  actionTab?: 'production' | 'env_config' | 'license_tunnel' | 'gateways' | 'studio' | 'tenants';
}

export interface TelemetryTenantRow {
  tenantId: string;
  companyName: string;
  ownerEmail: string;
  planId: PlanId;
  planName: string;
  effectiveStatus: LicenseStatus;
  allowed: boolean;
  daysRemaining: number;
  heartbeatState: 'online' | 'idle' | 'stale';
  lastHeartbeatAt: string;
  uptimePercent: number;
  avgLatencyMs: number;
  messagesText: number;
  aiRepliesCount: number;
  audiosProcessed: number;
  imagesProcessed: number;
  leadsTotal: number;
  activeSessions: number;
  messageQuotaPercent: number;
  agentVersion: string;
}

export interface HttpMinuteBucket {
  minuteIso: string;
  label: string;
  requests: number;
  errors: number;
  avgLatencyMs: number;
}

export interface HttpTelemetrySummary {
  totalRequests: number;
  status2xx: number;
  status4xx: number;
  status5xx: number;
  errorRatePercent: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  requestsPerMinute: number;
  series: HttpMinuteBucket[];
  topRoutes: Array<{
    route: string;
    requests: number;
    errors: number;
    avgLatencyMs: number;
  }>;
}

export interface UnifiedTelemetryFeedItem {
  id: string;
  source: 'tenant' | 'production';
  timestamp: string;
  title: string;
  summary: string;
  severity: 'info' | 'warning' | 'ok';
}

export interface GlobalTelemetrySnapshot {
  generatedAt: string;
  overallHealthScore: number;
  overallState: 'saudavel' | 'atencao' | 'critico';
  summary: {
    serversTotal: number;
    serversOnline: number;
    serversDegraded: number;
    serversStandbyOrOffline: number;
    servicesTotal: number;
    servicesOnline: number;
    servicesDegradedOrPaused: number;
    tenantsTotal: number;
    tenantsActiveOrTrial: number;
    tenantsBlockedOrGrace: number;
    tenantsOnlineHeartbeat: number;
    totalMessages: number;
    totalAiReplies: number;
    totalAudios: number;
    totalImages: number;
    totalLeads: number;
    totalActiveSessions: number;
    avgTenantLatencyMs: number;
    avgTenantUptimePercent: number;
    estimatedMrrBRL: number;
  };
  http: HttpTelemetrySummary;
  servers: TelemetryServerNode[];
  services: TelemetryServiceCard[];
  tenants: TelemetryTenantRow[];
  recentFeed: UnifiedTelemetryFeedItem[];
}

interface HttpSample {
  timestampMs: number;
  route: string;
  statusCode: number;
  durationMs: number;
}

/**
 * Lightweight, bounded in-memory HTTP telemetry ring buffer (max 1500 samples / 15 min window).
 * Never stores request bodies, query secrets, or Authorization headers.
 */
export class HttpTelemetryTracker {
  private samples: HttpSample[] = [];
  private readonly maxSamples: number;
  private readonly windowMs: number;

  constructor(options: { maxSamples?: number; windowMs?: number } = {}) {
    this.maxSamples = options.maxSamples ?? 1500;
    this.windowMs = options.windowMs ?? 15 * 60_000;
  }

  record(input: {
    route: string;
    statusCode: number;
    durationMs: number;
    nowMs?: number;
  }): void {
    const nowMs = input.nowMs ?? Date.now();
    const safeRoute = normalizeTelemetryRoute(input.route);
    this.samples.push({
      timestampMs: nowMs,
      route: safeRoute,
      statusCode: input.statusCode,
      durationMs: Math.max(0, Math.round(input.durationMs)),
    });
    this.prune(nowMs);
  }

  reset(): void {
    this.samples = [];
  }

  private prune(nowMs: number): void {
    const cutoff = nowMs - this.windowMs;
    if (this.samples.length > this.maxSamples) {
      this.samples = this.samples.slice(this.samples.length - this.maxSamples);
    }
    let firstValid = 0;
    while (firstValid < this.samples.length && this.samples[firstValid].timestampMs < cutoff) {
      firstValid += 1;
    }
    if (firstValid > 0) {
      this.samples = this.samples.slice(firstValid);
    }
  }

  getSummary(nowMs: number = Date.now()): HttpTelemetrySummary {
    this.prune(nowMs);
    const total = this.samples.length;
    let status2xx = 0;
    let status4xx = 0;
    let status5xx = 0;
    let totalDuration = 0;
    const durations: number[] = [];

    const routeMap = new Map<
      string,
      { requests: number; errors: number; totalDuration: number }
    >();

    // Prepare last 12 1-minute buckets
    const bucketCount = 12;
    const currentMinFloor = Math.floor(nowMs / 60_000) * 60_000;
    const buckets = new Map<
      number,
      { requests: number; errors: number; totalDuration: number }
    >();
    for (let i = bucketCount - 1; i >= 0; i -= 1) {
      buckets.set(currentMinFloor - i * 60_000, {
        requests: 0,
        errors: 0,
        totalDuration: 0,
      });
    }

    let lastMinuteRequests = 0;
    const oneMinuteCutoff = nowMs - 60_000;

    for (const s of this.samples) {
      if (s.statusCode >= 500) status5xx += 1;
      else if (s.statusCode >= 400) status4xx += 1;
      else status2xx += 1;

      totalDuration += s.durationMs;
      durations.push(s.durationMs);
      if (s.timestampMs >= oneMinuteCutoff) {
        lastMinuteRequests += 1;
      }

      const routeEntry = routeMap.get(s.route) ?? {
        requests: 0,
        errors: 0,
        totalDuration: 0,
      };
      routeEntry.requests += 1;
      if (s.statusCode >= 500) routeEntry.errors += 1;
      routeEntry.totalDuration += s.durationMs;
      routeMap.set(s.route, routeEntry);

      const minKey = Math.floor(s.timestampMs / 60_000) * 60_000;
      const b = buckets.get(minKey);
      if (b) {
        b.requests += 1;
        if (s.statusCode >= 500) b.errors += 1;
        b.totalDuration += s.durationMs;
      }
    }

    durations.sort((a, b) => a - b);
    const p95Index = durations.length > 0 ? Math.min(durations.length - 1, Math.floor(durations.length * 0.95)) : 0;
    const p95LatencyMs = durations.length > 0 ? durations[p95Index] : 0;
    const avgLatencyMs = total > 0 ? Math.round(totalDuration / total) : 0;
    const errorRatePercent = total > 0 ? Number(((status5xx / total) * 100).toFixed(2)) : 0;

    const series: HttpMinuteBucket[] = Array.from(buckets.entries()).map(([minMs, b]) => {
      const d = new Date(minMs);
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return {
        minuteIso: d.toISOString(),
        label: `${hh}:${mm}`,
        requests: b.requests,
        errors: b.errors,
        avgLatencyMs: b.requests > 0 ? Math.round(b.totalDuration / b.requests) : 0,
      };
    });

    const topRoutes = Array.from(routeMap.entries())
      .map(([route, info]) => ({
        route,
        requests: info.requests,
        errors: info.errors,
        avgLatencyMs: info.requests > 0 ? Math.round(info.totalDuration / info.requests) : 0,
      }))
      .sort((a, b) => b.requests - a.requests)
      .slice(0, 8);

    return {
      totalRequests: total,
      status2xx,
      status4xx,
      status5xx,
      errorRatePercent,
      avgLatencyMs,
      p95LatencyMs,
      requestsPerMinute: lastMinuteRequests,
      series,
      topRoutes,
    };
  }
}

export function normalizeTelemetryRoute(rawPath: string): string {
  const clean = (rawPath || '/').split('?')[0] || '/';
  return clean
    .replace(/\/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, '/:id')
    .replace(/\/(?:tenant|vps|machine|lead|inv|tx|sub|mst|prod-evt)-[a-zA-Z0-9_-]+/g, '/:id')
    .replace(/\/\d{3,}/g, '/:id')
    .slice(0, 96);
}

function formatCompactUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m ${seconds % 60}s`;
}

export interface GlobalTelemetryInput {
  nowMs?: number;
  runtimeMetrics: ProductionRuntimeMetrics;
  productionConfig: ProductionControlConfig;
  httpSummary: HttpTelemetrySummary;
  vpsNodes: VpsBlueprintRecord[];
  licenseMachines: CompanyLicenseMachine[];
  licenseTunnelEnabled: boolean;
  licenseTunnelSubdomain: string;
  licenseNodeTokenConfigured: boolean;
  licenseTunnelProbe: LicenseTunnelProbeResult | null;
  instaboxStatus: InstaboxStatusResponse;
  gateways: GatewayConfigPublic[];
  billingTransactions: BillingTransactionRecord[];
  tenants: TenantRecord[];
  telemetryEvents: TelemetryEvent[];
  productionAuditLog: ProductionChangeEvent[];
}

export function buildGlobalTelemetrySnapshot(
  input: GlobalTelemetryInput,
): GlobalTelemetrySnapshot {
  const nowMs = input.nowMs ?? Date.now();
  const nowDate = new Date(nowMs);
  const servers: TelemetryServerNode[] = [];

  // 1A. Primary Control Plane Server
  const ramPct =
    input.runtimeMetrics.heapTotalMb > 0
      ? Math.min(100, Math.round((input.runtimeMetrics.heapUsedMb / input.runtimeMetrics.heapTotalMb) * 100))
      : 0;
  const cpuPct = Math.min(
    100,
    Math.round((input.runtimeMetrics.loadAvg1m / Math.max(1, input.runtimeMetrics.cpuCount)) * 100),
  );
  servers.push({
    id: 'server-control-plane',
    tier: 'control_plane',
    name: `${input.productionConfig.appName} · Servidor Principal`,
    host: input.productionConfig.primaryDomain || 'localhost:3000',
    providerOrOs: `Node ${input.runtimeMetrics.nodeVersion} (${input.runtimeMetrics.platform})`,
    role: input.runtimeMetrics.licenseOnlyModeActive ? 'license_only' : input.productionConfig.stage,
    status: input.productionConfig.maintenanceMode
      ? 'degraded'
      : input.httpSummary.errorRatePercent >= 10
        ? 'degraded'
        : 'online',
    cpuPercent: cpuPct,
    ramPercent: ramPct,
    diskPercent: null,
    latencyMs: input.httpSummary.avgLatencyMs,
    uptimeLabel: formatCompactUptime(input.runtimeMetrics.uptimeSeconds),
    version: input.productionConfig.releaseTag,
    lastHeartbeatAt: nowDate.toISOString(),
    detail: `RSS ${input.runtimeMetrics.memoryRssMb} MB · Heap ${input.runtimeMetrics.heapUsedMb}/${input.runtimeMetrics.heapTotalMb} MB · ${input.runtimeMetrics.cpuCount} vCPU`,
  });

  // 1B. Studio VPS Nodes
  for (const vps of input.vpsNodes) {
    const mappedStatus: TelemetryHealthState =
      vps.telemetry.status === 'online'
        ? 'online'
        : vps.telemetry.status === 'degradado'
          ? 'degraded'
          : vps.telemetry.status === 'aguardando_setup'
            ? 'standby'
            : 'offline';

    servers.push({
      id: vps.id,
      tier: 'studio_vps',
      name: vps.name,
      host: vps.domain,
      providerOrOs: vps.provider.toUpperCase(),
      role: vps.role,
      status: mappedStatus,
      cpuPercent: vps.telemetry.cpuPercent,
      ramPercent: vps.telemetry.ramPercent,
      diskPercent: vps.telemetry.diskPercent,
      latencyMs: vps.telemetry.latencyMs,
      uptimeLabel: `${vps.telemetry.uptimeHours}h`,
      version: vps.telemetry.runningVersionTag || '—',
      lastHeartbeatAt: vps.telemetry.lastHeartbeatAt ?? null,
      detail: `OTA: ${vps.telemetry.otaStatus} · Canal: ${vps.updateChannel} · ${vps.osImage}`,
    });
  }

  // 1C. Company License Tunnel Machines
  for (const m of input.licenseMachines) {
    const hbMs = m.lastHeartbeatAt ? Date.parse(m.lastHeartbeatAt) : NaN;
    const isFresh = Number.isFinite(hbMs) && nowMs - hbMs <= 5 * 60_000;
    const status: TelemetryHealthState = isFresh
      ? 'online'
      : m.role === 'ondemand' || m.status === 'standby'
        ? 'standby'
        : 'offline';

    servers.push({
      id: m.id,
      tier: 'license_machine',
      name: m.label,
      host: m.lastSubdomainReported || m.hostname || `localhost:${m.localPort}`,
      providerOrOs: m.os.toUpperCase(),
      role: `licencas:${m.role}`,
      status,
      cpuPercent: null,
      ramPercent: null,
      diskPercent: null,
      latencyMs:
        input.licenseTunnelProbe?.ok && m.lastSubdomainReported === input.licenseTunnelSubdomain
          ? input.licenseTunnelProbe.latencyMs
          : null,
      uptimeLabel: isFresh ? 'Heartbeat ativo' : status === 'standby' ? 'Sob demanda' : 'Sem sinal',
      version: 'license-node',
      lastHeartbeatAt: m.lastHeartbeatAt,
      detail: m.notes || `Porta local ${m.localPort}`,
    });
  }

  // 1D. Instabox On-Demand Machine
  const ibxState = input.instaboxStatus.machine?.state ?? 'unknown';
  const ibxStatus: TelemetryHealthState = !input.instaboxStatus.config.configured
    ? 'standby'
    : ibxState === 'running'
      ? 'online'
      : ibxState === 'stopped' || ibxState === 'paused'
        ? 'standby'
        : 'offline';

  servers.push({
    id: `instabox-${input.instaboxStatus.config.machineName || 'cheff'}`,
    tier: 'instabox',
    name: `Instabox · ${input.instaboxStatus.config.machineName || 'cheff'}`,
    host: `${input.instaboxStatus.config.machineName || 'cheff'}.instabox.sh`,
    providerOrOs: 'INSTABOX ON-DEMAND',
    role: 'validador_economico',
    status: ibxStatus,
    cpuPercent: null,
    ramPercent: null,
    diskPercent: null,
    latencyMs: null,
    uptimeLabel: ibxState === 'running' ? 'Ligada' : 'Economia (Desligada)',
    version: input.instaboxStatus.config.shutdownMode,
    lastHeartbeatAt: input.instaboxStatus.recentEvents[0]?.timestamp ?? null,
    detail: input.instaboxStatus.config.configured
      ? `Política: ${input.instaboxStatus.config.shutdownMode} (${input.instaboxStatus.config.autoStopSeconds}s) · Leases: ${input.instaboxStatus.activeLeases}`
      : 'Aguardando INSTABOX_API_KEY no servidor',
  });

  // 2. Services Telemetry Matrix
  const enabledGateways = input.gateways.filter((g) => g.enabled);
  const paidVolumeBRL = input.billingTransactions
    .filter((tx) => tx.status === 'pago')
    .reduce((acc, tx) => acc + tx.grossAmountBRL, 0);

  let webhookTotal = 0;
  let webhookSuccess = 0;
  for (const t of input.tenants) {
    for (const d of t.webhookDeliveries ?? []) {
      webhookTotal += 1;
      if (d.status === 'delivered') webhookSuccess += 1;
    }
  }
  const webhookSuccessRate =
    webhookTotal > 0 ? Math.round((webhookSuccess / webhookTotal) * 100) : 100;

  const totalAiReplies = input.tenants.reduce((acc, t) => acc + (t.telemetry?.aiRepliesCount ?? 0), 0);
  const totalActiveSessions = input.tenants.reduce(
    (acc, t) => acc + (t.telemetry?.activeSessions ?? 0),
    0,
  );

  const services: TelemetryServiceCard[] = [
    {
      id: 'svc-api-runtime',
      name: 'API HTTP & Control Plane',
      category: 'infra',
      status: input.productionConfig.maintenanceMode
        ? 'degraded'
        : input.httpSummary.errorRatePercent >= 5
          ? 'degraded'
          : 'online',
      headlineMetric: `${input.httpSummary.requestsPerMinute} req/min`,
      subMetric: `Latência p95: ${input.httpSummary.p95LatencyMs} ms · Erros 5xx: ${input.httpSummary.errorRatePercent}%`,
      detail: input.productionConfig.maintenanceMode
        ? 'Modo Manutenção ativo (503 para clientes).'
        : `Rate limit global: ${input.productionConfig.apiRateLimitPerMinute} req/min · HSTS ${input.productionConfig.enforceHttpsHsts ? 'ON' : 'OFF'}.`,
      actionTab: 'production',
    },
    {
      id: 'svc-ai-engine',
      name: 'Motor de IA (Gemini / Multi-IA)',
      category: 'ia',
      status: !input.productionConfig.allowAiReplies
        ? 'standby'
        : input.runtimeMetrics.geminiConfigured
          ? 'online'
          : 'degraded',
      headlineMetric: `${totalAiReplies.toLocaleString('pt-BR')} respostas IA`,
      subMetric: input.runtimeMetrics.geminiConfigured ? 'GEMINI_API_KEY ativa' : 'Chave global pendente',
      detail: input.productionConfig.allowAiReplies
        ? 'Respostas automáticas, áudio TTS/STT e visão liberados.'
        : 'Pausado manualmente pelo kill-switch de produção.',
      actionTab: 'env_config',
    },
    {
      id: 'svc-whatsapp',
      name: 'WhatsApp Engine (Baileys)',
      category: 'mensageria',
      status: !input.productionConfig.allowWhatsappDispatch
        ? 'standby'
        : input.runtimeMetrics.whatsappConnected || totalActiveSessions > 0
          ? 'online'
          : 'degraded',
      headlineMetric: `${totalActiveSessions} sessão(ões) ativa(s)`,
      subMetric: input.runtimeMetrics.whatsappConnected ? 'Socket conectado' : 'Aguardando pareamento local',
      detail: input.productionConfig.allowWhatsappDispatch
        ? `Broadcasts em massa: ${input.productionConfig.allowBroadcastCampaigns ? 'Liberados' : 'Pausados'}.`
        : 'Envios ativos pausados pelo kill-switch de produção.',
      actionTab: 'production',
    },
    {
      id: 'svc-license-tunnel',
      name: 'Cloudflare Tunnel & Licenças',
      category: 'seguranca',
      status:
        input.licenseTunnelProbe?.ok && input.licenseNodeTokenConfigured
          ? 'online'
          : input.licenseTunnelSubdomain && input.licenseNodeTokenConfigured
            ? 'standby'
            : 'degraded',
      headlineMetric: input.licenseTunnelSubdomain || 'Subdomínio não definido',
      subMetric: input.licenseTunnelProbe
        ? `Último probe: ${input.licenseTunnelProbe.ok ? 'OK' : 'Falha'} (${input.licenseTunnelProbe.latencyMs}ms)`
        : `Token do nó: ${input.licenseNodeTokenConfigured ? 'Ativo' : 'Ausente'}`,
      detail: `Validação estrita: ${input.productionConfig.strictLicenseEnforcement ? 'Ativa' : 'Relaxada'} · ${input.licenseMachines.length} máquina(s) cadastrada(s).`,
      actionTab: 'license_tunnel',
    },
    {
      id: 'svc-billing',
      name: 'Cobrança & Gateways (MRR)',
      category: 'financeiro',
      status: enabledGateways.length > 0 ? 'online' : 'degraded',
      headlineMetric: `${enabledGateways.length} gateway(s) ativo(s)`,
      subMetric: `Volume pago: R$ ${paidVolumeBRL.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
      detail:
        enabledGateways.length > 0
          ? `Ativos: ${enabledGateways.map((g) => g.name).join(', ')}.`
          : 'Nenhum gateway habilitado para checkout automático.',
      actionTab: 'gateways',
    },
    {
      id: 'svc-webhooks',
      name: 'Webhooks de Saída & PIX',
      category: 'mensageria',
      status: !input.productionConfig.allowWebhooksOutbound
        ? 'standby'
        : webhookSuccessRate >= 85
          ? 'online'
          : 'degraded',
      headlineMetric: `${webhookSuccessRate}% entrega OK`,
      subMetric: `${webhookTotal} disparo(s) registrado(s)`,
      detail: input.productionConfig.allowWebhooksOutbound
        ? 'Fila de webhooks e receptor PIX instantâneo operacionais.'
        : 'Disparos de saída pausados pelo controle de produção.',
      actionTab: 'production',
    },
    {
      id: 'svc-signups-vitrine',
      name: 'Provisionamento & Vitrine IA',
      category: 'infra',
      status:
        input.productionConfig.allowNewTenantSignups &&
        input.productionConfig.allowPublicVisualSearch
          ? 'online'
          : 'standby',
      headlineMetric: input.productionConfig.allowNewTenantSignups
        ? 'Cadastros abertos'
        : 'Cadastros pausados',
      subMetric: `Busca visual pública: ${input.productionConfig.allowPublicVisualSearch ? 'Ativa' : 'Pausada'}`,
      detail: 'Controla entrada de novos tenants e recursos públicos do site.',
      actionTab: 'production',
    },
    {
      id: 'svc-storage',
      name: 'Persistência & Armazenamento',
      category: 'infra',
      status: 'online',
      headlineMetric: `${Math.max(1, Math.round(input.runtimeMetrics.dataDirBytes / 1024))} KB em /data`,
      subMetric: `${input.runtimeMetrics.dataFilesCount} arquivo(s) gerenciado(s)`,
      detail: `Política de backup: a cada ${input.productionConfig.autoBackupIntervalHours}h · retenção ${input.productionConfig.backupRetentionDays}d.`,
      actionTab: 'production',
    },
  ];

  // 3. Per-Tenant Telemetry Rows
  const tenantRows: TelemetryTenantRow[] = input.tenants.map((t) => {
    const lic = evaluateLicenseStatus(t, nowDate);
    const plan = PLAN_SPECS[t.planId];
    const hbMs = t.telemetry?.lastHeartbeatAt ? Date.parse(t.telemetry.lastHeartbeatAt) : NaN;
    const ageMin = Number.isFinite(hbMs) ? (nowMs - hbMs) / 60_000 : Infinity;
    const heartbeatState: TelemetryTenantRow['heartbeatState'] =
      ageMin <= 15 ? 'online' : ageMin <= 180 ? 'idle' : 'stale';

    const messagesText = t.telemetry?.messagesText ?? 0;
    const messageQuotaPercent = calculateQuotaUsagePercent(
      messagesText,
      plan?.monthlyMessagesLimit ?? 1000,
    );

    return {
      tenantId: t.id,
      companyName: t.companyName,
      ownerEmail: t.ownerEmail,
      planId: t.planId,
      planName: plan?.name ?? t.planId,
      effectiveStatus: lic.effectiveStatus,
      allowed: lic.allowed,
      daysRemaining: lic.daysRemaining,
      heartbeatState,
      lastHeartbeatAt: t.telemetry?.lastHeartbeatAt ?? t.createdAt,
      uptimePercent: t.telemetry?.uptimePercent ?? 0,
      avgLatencyMs: t.telemetry?.avgLatencyMs ?? 0,
      messagesText,
      aiRepliesCount: t.telemetry?.aiRepliesCount ?? 0,
      audiosProcessed: t.telemetry?.audiosProcessed ?? 0,
      imagesProcessed: t.telemetry?.imagesProcessed ?? 0,
      leadsTotal: t.telemetry?.leadsTotal ?? 0,
      activeSessions: t.telemetry?.activeSessions ?? 0,
      messageQuotaPercent,
      agentVersion: t.telemetry?.agentVersion ?? '—',
    };
  });

  tenantRows.sort((a, b) => b.messagesText - a.messagesText);

  // 4. Unified Chronological Event Feed
  const feedItems: UnifiedTelemetryFeedItem[] = [
    ...input.telemetryEvents.slice(0, 15).map((ev) => ({
      id: ev.id,
      source: 'tenant' as const,
      timestamp: ev.timestamp,
      title: `${ev.companyName} · ${ev.type}`,
      summary: ev.summary,
      severity: 'info' as const,
    })),
    ...input.productionAuditLog.slice(0, 15).map((evt) => ({
      id: evt.id,
      source: 'production' as const,
      timestamp: evt.timestamp,
      title: `Produção · ${evt.action}`,
      summary: `${evt.summary} (${evt.actor})`,
      severity: evt.action.includes('maintenance_enabled') || evt.action.includes('emergency')
        ? ('warning' as const)
        : ('ok' as const),
    })),
  ]
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
    .slice(0, 20);

  // 5. Summary & Global Health Score
  const serversOnline = servers.filter((s) => s.status === 'online').length;
  const serversDegraded = servers.filter((s) => s.status === 'degraded').length;
  const serversStandbyOrOffline = servers.filter(
    (s) => s.status === 'standby' || s.status === 'offline',
  ).length;

  const servicesOnline = services.filter((s) => s.status === 'online').length;
  const servicesDegradedOrPaused = services.length - servicesOnline;

  const tenantsActiveOrTrial = tenantRows.filter(
    (t) => t.effectiveStatus === 'ativa' || t.effectiveStatus === 'trial',
  ).length;
  const tenantsBlockedOrGrace = tenantRows.length - tenantsActiveOrTrial;
  const tenantsOnlineHeartbeat = tenantRows.filter((t) => t.heartbeatState === 'online').length;

  const totalMessages = tenantRows.reduce((acc, t) => acc + t.messagesText, 0);
  const totalAudios = tenantRows.reduce((acc, t) => acc + t.audiosProcessed, 0);
  const totalImages = tenantRows.reduce((acc, t) => acc + t.imagesProcessed, 0);
  const totalLeads = tenantRows.reduce((acc, t) => acc + t.leadsTotal, 0);
  const avgTenantLatencyMs =
    tenantRows.length > 0
      ? Math.round(tenantRows.reduce((acc, t) => acc + t.avgLatencyMs, 0) / tenantRows.length)
      : 0;
  const avgTenantUptimePercent =
    tenantRows.length > 0
      ? Number(
          (
            tenantRows.reduce((acc, t) => acc + t.uptimePercent, 0) / tenantRows.length
          ).toFixed(2),
        )
      : 100;
  const estimatedMrrBRL = tenantRows
    .filter((t) => t.effectiveStatus === 'ativa' || t.effectiveStatus === 'carencia')
    .reduce((acc, t) => acc + (PLAN_SPECS[t.planId]?.monthlyPriceBRL ?? 0), 0);

  let healthScore = 100;
  if (input.productionConfig.maintenanceMode) healthScore -= 25;
  healthScore -= serversDegraded * 10;
  healthScore -= servers.filter((s) => s.status === 'offline').length * 12;
  healthScore -= services.filter((s) => s.status === 'degraded').length * 7;
  if (input.httpSummary.errorRatePercent >= 5) healthScore -= 15;
  healthScore = Math.max(0, Math.min(100, healthScore));

  const overallState: GlobalTelemetrySnapshot['overallState'] =
    healthScore < 60 || input.productionConfig.maintenanceMode
      ? 'critico'
      : healthScore < 85
        ? 'atencao'
        : 'saudavel';

  return {
    generatedAt: nowDate.toISOString(),
    overallHealthScore: healthScore,
    overallState,
    summary: {
      serversTotal: servers.length,
      serversOnline,
      serversDegraded,
      serversStandbyOrOffline,
      servicesTotal: services.length,
      servicesOnline,
      servicesDegradedOrPaused,
      tenantsTotal: tenantRows.length,
      tenantsActiveOrTrial,
      tenantsBlockedOrGrace,
      tenantsOnlineHeartbeat,
      totalMessages,
      totalAiReplies,
      totalAudios,
      totalImages,
      totalLeads,
      totalActiveSessions,
      avgTenantLatencyMs,
      avgTenantUptimePercent,
      estimatedMrrBRL,
    },
    http: input.httpSummary,
    servers,
    services,
    tenants: tenantRows,
    recentFeed: feedItems,
  };
}
