import { validateWebhookUrl } from './webhooks';
import type { WhatsAppSession } from './consortium';
import type { LicenseValidationResult } from './tenants';

export type TenantAlertRuleKey =
  | 'whatsapp_disconnected'
  | 'qr_waiting_timeout'
  | 'sla_breached'
  | 'webhook_failed'
  | 'license_expiring';

export type TenantAlertCooldownMinutes = 5 | 15 | 30 | 60;

export interface TenantUrgentAlertChannels {
  visualBanner: boolean;
  soundChime: boolean;
  browserPush: boolean;
  webhookEnabled: boolean;
  whatsappAlertEnabled: boolean;
}

export interface TenantUrgentAlertRules {
  onWhatsappDisconnected: boolean;
  onQrWaitingTimeout: boolean;
  qrTimeoutMinutes: number;
  onSlaBreached: boolean;
  onWebhookFailed: boolean;
  onLicenseExpiring: boolean;
  licenseWarningDays: number;
}

export interface TenantUrgentAlertConfig {
  channels: TenantUrgentAlertChannels;
  rules: TenantUrgentAlertRules;
  cooldownMinutes: TenantAlertCooldownMinutes;
  webhookUrl: string;
  alertWhatsappPhone: string;
  quietOnlyWhenTabHidden: boolean;
}

export interface TenantAlertHistoryEntry {
  id: string;
  rule: TenantAlertRuleKey;
  severity: 'warning' | 'critical';
  title: string;
  message: string;
  occurredAt: string;
  channelsUsed: string[];
}

export interface TenantUrgentAlertSnapshot {
  connectedSessionIds: string[];
  qrWaitingSinceBySession: Record<string, number>;
  slaOverdueLeadIds: string[];
  failedWebhookCount: number;
  licenseBlockedOrExpiring: boolean;
  licenseDaysRemaining: number;
}

export interface DetectedTenantAlertEvent {
  rule: TenantAlertRuleKey;
  severity: 'warning' | 'critical';
  title: string;
  message: string;
  dedupeKey: string;
}

export const TENANT_ALERT_STORAGE_PREFIX = 'vendazap-tenant-alerts:';
export const TENANT_ALERT_COOLDOWN_OPTIONS: ReadonlyArray<TenantAlertCooldownMinutes> = [
  5, 15, 30, 60,
];

export const DEFAULT_TENANT_URGENT_ALERT_CONFIG: TenantUrgentAlertConfig = {
  channels: {
    visualBanner: true,
    soundChime: false,
    browserPush: false,
    webhookEnabled: false,
    whatsappAlertEnabled: false,
  },
  rules: {
    onWhatsappDisconnected: true,
    onQrWaitingTimeout: true,
    qrTimeoutMinutes: 3,
    onSlaBreached: true,
    onWebhookFailed: true,
    onLicenseExpiring: true,
    licenseWarningDays: 7,
  },
  cooldownMinutes: 15,
  webhookUrl: '',
  alertWhatsappPhone: '',
  quietOnlyWhenTabHidden: false,
};

export function getTenantAlertStorageKey(tenantId: string): string {
  const safeId = (tenantId || 'default').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'default';
  return `${TENANT_ALERT_STORAGE_PREFIX}${safeId}`;
}

function clampInt(val: unknown, fallback: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function normalizeCooldown(val: unknown): TenantAlertCooldownMinutes {
  const n = Number(val);
  if (n === 5 || n === 15 || n === 30 || n === 60) return n;
  return DEFAULT_TENANT_URGENT_ALERT_CONFIG.cooldownMinutes;
}

export function sanitizeAlertPhone(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\D/g, '').slice(0, 15);
}

export function parseTenantUrgentAlertConfig(
  raw: string | null | undefined,
): TenantUrgentAlertConfig {
  if (!raw) {
    return structuredCloneDefault();
  }
  try {
    const parsed = JSON.parse(raw) as Partial<TenantUrgentAlertConfig>;
    const def = structuredCloneDefault();
    return {
      channels: {
        visualBanner:
          typeof parsed.channels?.visualBanner === 'boolean'
            ? parsed.channels.visualBanner
            : def.channels.visualBanner,
        soundChime:
          typeof parsed.channels?.soundChime === 'boolean'
            ? parsed.channels.soundChime
            : def.channels.soundChime,
        browserPush:
          typeof parsed.channels?.browserPush === 'boolean'
            ? parsed.channels.browserPush
            : def.channels.browserPush,
        webhookEnabled:
          typeof parsed.channels?.webhookEnabled === 'boolean'
            ? parsed.channels.webhookEnabled
            : def.channels.webhookEnabled,
        whatsappAlertEnabled:
          typeof parsed.channels?.whatsappAlertEnabled === 'boolean'
            ? parsed.channels.whatsappAlertEnabled
            : def.channels.whatsappAlertEnabled,
      },
      rules: {
        onWhatsappDisconnected:
          typeof parsed.rules?.onWhatsappDisconnected === 'boolean'
            ? parsed.rules.onWhatsappDisconnected
            : def.rules.onWhatsappDisconnected,
        onQrWaitingTimeout:
          typeof parsed.rules?.onQrWaitingTimeout === 'boolean'
            ? parsed.rules.onQrWaitingTimeout
            : def.rules.onQrWaitingTimeout,
        qrTimeoutMinutes: clampInt(parsed.rules?.qrTimeoutMinutes, def.rules.qrTimeoutMinutes, 1, 30),
        onSlaBreached:
          typeof parsed.rules?.onSlaBreached === 'boolean'
            ? parsed.rules.onSlaBreached
            : def.rules.onSlaBreached,
        onWebhookFailed:
          typeof parsed.rules?.onWebhookFailed === 'boolean'
            ? parsed.rules.onWebhookFailed
            : def.rules.onWebhookFailed,
        onLicenseExpiring:
          typeof parsed.rules?.onLicenseExpiring === 'boolean'
            ? parsed.rules.onLicenseExpiring
            : def.rules.onLicenseExpiring,
        licenseWarningDays: clampInt(
          parsed.rules?.licenseWarningDays,
          def.rules.licenseWarningDays,
          1,
          30,
        ),
      },
      cooldownMinutes: normalizeCooldown(parsed.cooldownMinutes),
      webhookUrl: typeof parsed.webhookUrl === 'string' ? parsed.webhookUrl.trim().slice(0, 500) : '',
      alertWhatsappPhone: sanitizeAlertPhone(parsed.alertWhatsappPhone),
      quietOnlyWhenTabHidden:
        typeof parsed.quietOnlyWhenTabHidden === 'boolean'
          ? parsed.quietOnlyWhenTabHidden
          : def.quietOnlyWhenTabHidden,
    };
  } catch {
    return structuredCloneDefault();
  }
}

function structuredCloneDefault(): TenantUrgentAlertConfig {
  return {
    channels: { ...DEFAULT_TENANT_URGENT_ALERT_CONFIG.channels },
    rules: { ...DEFAULT_TENANT_URGENT_ALERT_CONFIG.rules },
    cooldownMinutes: DEFAULT_TENANT_URGENT_ALERT_CONFIG.cooldownMinutes,
    webhookUrl: '',
    alertWhatsappPhone: '',
    quietOnlyWhenTabHidden: false,
  };
}

export function validateTenantAlertWebhookUrl(url: string): {
  valid: boolean;
  normalizedUrl?: string;
  error?: string;
} {
  const trimmed = url.trim();
  if (!trimmed) {
    return { valid: false, error: 'Informe a URL HTTPS do webhook (Slack, n8n, Make ou API).' };
  }
  const check = validateWebhookUrl(trimmed);
  if (!check.valid) {
    return { valid: false, error: check.error };
  }
  if (!check.normalizedUrl.startsWith('https://')) {
    return { valid: false, error: 'Use uma URL segura começando com https://.' };
  }
  return { valid: true, normalizedUrl: check.normalizedUrl };
}

export function countActiveAlertChannels(config: TenantUrgentAlertConfig): number {
  return Object.values(config.channels).filter(Boolean).length;
}

export function countActiveAlertRules(config: TenantUrgentAlertConfig): number {
  return [
    config.rules.onWhatsappDisconnected,
    config.rules.onQrWaitingTimeout,
    config.rules.onSlaBreached,
    config.rules.onWebhookFailed,
    config.rules.onLicenseExpiring,
  ].filter(Boolean).length;
}

export interface OnboardingChecklistStep {
  id: 'bot_mode' | 'whatsapp_connect' | 'ai_voice' | 'company_knowledge' | 'urgent_alerts';
  title: string;
  shortDesc: string;
  done: boolean;
  actionLabel: string;
}

export interface WhatsAppOnboardingChecklist {
  steps: OnboardingChecklistStep[];
  completedCount: number;
  totalCount: number;
  percent: number;
  nextStepId: OnboardingChecklistStep['id'] | null;
  allDone: boolean;
}

export function computeWhatsAppOnboardingChecklist(input: {
  hasBotModeConfigured: boolean;
  connectedSessionsCount: number;
  geminiConfigured: boolean;
  hasKnowledgeSources: boolean;
  activeAlertChannelsCount: number;
}): WhatsAppOnboardingChecklist {
  const steps: OnboardingChecklistStep[] = [
    {
      id: 'bot_mode',
      title: 'Modo de operação',
      shortDesc: 'Próprio número ou chip exclusivo com comandantes',
      done: input.hasBotModeConfigured,
      actionLabel: 'Escolher modo',
    },
    {
      id: 'whatsapp_connect',
      title: 'Conectar WhatsApp',
      shortDesc: 'Ler QR Code ou código de 8 dígitos',
      done: input.connectedSessionsCount > 0,
      actionLabel: 'Conectar agora',
    },
    {
      id: 'ai_voice',
      title: 'IA & Voz (PTT)',
      shortDesc: 'Chave Gemini, prompt e áudio configurados',
      done: input.geminiConfigured,
      actionLabel: 'Configurar IA',
    },
    {
      id: 'company_knowledge',
      title: 'Dados da empresa',
      shortDesc: 'Site e redes lidos para responder dúvidas',
      done: input.hasKnowledgeSources,
      actionLabel: 'Adicionar site',
    },
    {
      id: 'urgent_alerts',
      title: 'Alertas urgentes',
      shortDesc: 'Avisos de queda, QR, SLA e licença por tenant',
      done: input.activeAlertChannelsCount >= 2,
      actionLabel: 'Configurar alertas',
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;
  const totalCount = steps.length;
  const percent = Math.round((completedCount / totalCount) * 100);
  const nextStep = steps.find((s) => !s.done) ?? null;

  return {
    steps,
    completedCount,
    totalCount,
    percent,
    nextStepId: nextStep?.id ?? null,
    allDone: completedCount === totalCount,
  };
}

export function shouldEmitTenantAlert(
  lastSentByKey: Record<string, number>,
  dedupeKey: string,
  cooldownMinutes: TenantAlertCooldownMinutes,
  nowMs: number,
): boolean {
  const last = lastSentByKey[dedupeKey];
  if (typeof last !== 'number' || !Number.isFinite(last)) return true;
  return nowMs - last >= cooldownMinutes * 60_000;
}

export function snapshotTenantUrgentAlerts(input: {
  sessions: ReadonlyArray<Pick<WhatsAppSession, 'id' | 'status'>>;
  prevQrWaitingSince?: Record<string, number>;
  slaOverdueLeadIds: ReadonlyArray<string>;
  failedWebhookCount?: number;
  licenseValidation?: Pick<LicenseValidationResult, 'allowed' | 'daysRemaining'> | null;
  warningDays?: number;
  nowMs?: number;
}): TenantUrgentAlertSnapshot {
  const nowMs = input.nowMs ?? Date.now();
  const prevQr = input.prevQrWaitingSince ?? {};
  const qrWaitingSinceBySession: Record<string, number> = {};
  const connectedSessionIds: string[] = [];

  for (const s of input.sessions) {
    if (s.status === 'conectado') {
      connectedSessionIds.push(s.id);
    } else if (s.status === 'aguardando_qr') {
      qrWaitingSinceBySession[s.id] = prevQr[s.id] ?? nowMs;
    }
  }

  const warningDays = input.warningDays ?? 7;
  const lic = input.licenseValidation;
  const licenseDaysRemaining = lic ? lic.daysRemaining : 999;
  const licenseBlockedOrExpiring = lic
    ? !lic.allowed || (lic.daysRemaining >= 0 && lic.daysRemaining <= warningDays)
    : false;

  return {
    connectedSessionIds,
    qrWaitingSinceBySession,
    slaOverdueLeadIds: [...input.slaOverdueLeadIds],
    failedWebhookCount: input.failedWebhookCount ?? 0,
    licenseBlockedOrExpiring,
    licenseDaysRemaining,
  };
}

/**
 * Compares previous and next tenant alert snapshots to detect real urgent
 * events without firing false alarms on initial baseline loads.
 */
export function detectTenantUrgentAlerts(
  prev: TenantUrgentAlertSnapshot | null,
  next: TenantUrgentAlertSnapshot,
  config: TenantUrgentAlertConfig,
  options?: {
    sessionNameById?: Record<string, string>;
    nowMs?: number;
  },
): DetectedTenantAlertEvent[] {
  if (!prev) return [];
  const nowMs = options?.nowMs ?? Date.now();
  const nameMap = options?.sessionNameById ?? {};
  const events: DetectedTenantAlertEvent[] = [];

  if (config.rules.onWhatsappDisconnected) {
    const nextConnected = new Set(next.connectedSessionIds);
    for (const id of prev.connectedSessionIds) {
      if (!nextConnected.has(id)) {
        const label = nameMap[id] ?? 'Linha principal';
        events.push({
          rule: 'whatsapp_disconnected',
          severity: 'critical',
          title: 'WhatsApp desconectado',
          message: `A sessão "${label}" perdeu a conexão. Reconecte via QR Code ou código de 8 dígitos.`,
          dedupeKey: `whatsapp_disconnected:${id}`,
        });
      }
    }
  }

  if (config.rules.onQrWaitingTimeout) {
    const timeoutMs = config.rules.qrTimeoutMinutes * 60_000;
    for (const [sessionId, startedAt] of Object.entries(next.qrWaitingSinceBySession)) {
      if (nowMs - startedAt >= timeoutMs) {
        const label = nameMap[sessionId] ?? 'Linha principal';
        events.push({
          rule: 'qr_waiting_timeout',
          severity: 'warning',
          title: 'QR Code aguardando leitura',
          message: `"${label}" está aguardando leitura há mais de ${config.rules.qrTimeoutMinutes} min. Atualize o QR ou use o código de 8 dígitos.`,
          dedupeKey: `qr_waiting_timeout:${sessionId}`,
        });
      }
    }
  }

  if (config.rules.onSlaBreached) {
    const prevOverdue = new Set(prev.slaOverdueLeadIds);
    const newlyOverdue = next.slaOverdueLeadIds.filter((id) => !prevOverdue.has(id));
    if (newlyOverdue.length > 0) {
      events.push({
        rule: 'sla_breached',
        severity: 'warning',
        title: 'SLA de atendimento estourado',
        message:
          newlyOverdue.length === 1
            ? '1 lead ultrapassou o prazo de resposta sem retorno.'
            : `${newlyOverdue.length} leads ultrapassaram o prazo de resposta sem retorno.`,
        dedupeKey: 'sla_breached:batch',
      });
    }
  }

  if (config.rules.onWebhookFailed && next.failedWebhookCount > prev.failedWebhookCount) {
    const diff = next.failedWebhookCount - prev.failedWebhookCount;
    events.push({
      rule: 'webhook_failed',
      severity: 'warning',
      title: 'Falha em webhook',
      message:
        diff === 1
          ? '1 disparo de webhook falhou. Verifique a URL e a resposta do destino.'
          : `${diff} disparos de webhook falharam recentemente.`,
      dedupeKey: 'webhook_failed:batch',
    });
  }

  if (
    config.rules.onLicenseExpiring &&
    next.licenseBlockedOrExpiring &&
    (!prev.licenseBlockedOrExpiring ||
      (prev.licenseDaysRemaining > 2 && next.licenseDaysRemaining <= 2))
  ) {
    events.push({
      rule: 'license_expiring',
      severity: next.licenseDaysRemaining <= 2 ? 'critical' : 'warning',
      title: next.licenseDaysRemaining <= 0 ? 'Licença expirada' : 'Licença próxima do vencimento',
      message:
        next.licenseDaysRemaining <= 0
          ? 'A licença deste tenant expirou. Regularize para manter o atendimento ativo.'
          : `Sua licença vence em ${next.licenseDaysRemaining} dia(s). Renove para evitar pausa.`,
      dedupeKey: `license_expiring:${next.licenseDaysRemaining <= 2 ? 'critical' : 'warning'}`,
    });
  }

  return events;
}

export function buildUrgentAlertWebhookPayload(input: {
  tenantId: string;
  tenantName: string;
  event: DetectedTenantAlertEvent;
  alertWhatsappPhone?: string;
  occurredAt?: string;
}): Record<string, unknown> {
  const occurredAt = input.occurredAt ?? new Date().toISOString();
  const emoji = input.event.severity === 'critical' ? '🚨' : '⚠️';
  return {
    source: 'zapsaaspro',
    event: `alert.${input.event.rule}`,
    severity: input.event.severity,
    tenantId: input.tenantId,
    tenantName: input.tenantName,
    title: input.event.title,
    message: input.event.message,
    text: `${emoji} [${input.tenantName}] ${input.event.title}: ${input.event.message}`,
    alertWhatsappPhone: input.alertWhatsappPhone || undefined,
    occurredAt,
  };
}
