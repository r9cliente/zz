/**
 * Pure domain types, validation, SSRF-safe URL allowlisting, and lifecycle helpers
 * for on-demand Instabox license validation machines.
 */

export type InstaboxMachineState =
  | 'running'
  | 'paused'
  | 'suspended'
  | 'stopped'
  | 'starting'
  | 'stopping'
  | 'unknown';

export type InstaboxShutdownMode = 'stop' | 'suspend';

export interface InstaboxPublicConfig {
  configured: boolean;
  licenseEnabled: boolean;
  machineName: string;
  machineId: string;
  shutdownMode: InstaboxShutdownMode;
  autoStopSeconds: number;
  apiBaseUrl: string;
  apiKeyMasked: string;
}

export interface InstaboxMachineInfo {
  id: string;
  name: string;
  state: InstaboxMachineState;
  desiredState: InstaboxMachineState;
  size?: string;
  region?: string;
  ipAddress?: string;
  updatedAt?: string;
}

export interface InstaboxOperationInfo {
  id: string;
  status: 'pending' | 'running' | 'succeeded' | 'failed' | 'unknown';
  type?: string;
  error?: string;
}

export interface InstaboxLifecycleEvent {
  id: string;
  timestamp: string;
  action: 'start' | 'resume' | 'stop' | 'suspend' | 'validate' | 'auto_stop' | 'error';
  machineId: string;
  machineName: string;
  ok: boolean;
  durationMs: number;
  detail: string;
}

export interface InstaboxLifecycleReceipt {
  enabled: boolean;
  configured: boolean;
  machineId: string;
  machineName: string;
  started: boolean;
  startAction: 'start' | 'resume' | 'already_running' | 'skipped';
  stopped: boolean;
  stopAction: 'stop' | 'suspend' | 'already_stopped' | 'deferred' | 'skipped';
  autoStopped: boolean;
  finalState: InstaboxMachineState;
  durationMs: number;
  error?: string;
}

export interface InstaboxStatusResponse {
  config: InstaboxPublicConfig;
  machine: InstaboxMachineInfo | null;
  activeLeases: number;
  idleTimerArmed: boolean;
  lastError: string | null;
  recentEvents: InstaboxLifecycleEvent[];
}

export const DEFAULT_INSTABOX_API_BASE_URL = 'https://api.instabox.sh';
export const DEFAULT_INSTABOX_MACHINE_NAME = 'cheff';

const INSTABOX_ID_REGEX = /^[a-zA-Z0-9._-]{1,80}$/;
const IPV4_LITERAL_REGEX = /^\d{1,3}(?:\.\d{1,3}){3}$/;

export function validateInstaboxIdentifier(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || !INSTABOX_ID_REGEX.test(trimmed)) {
    return null;
  }
  return trimmed;
}

/**
 * Strictly allowlists HTTPS URLs under instabox.sh (e.g. https://api.instabox.sh)
 * to prevent SSRF against internal/loopback/metadata services.
 */
export function validateInstaboxBaseUrl(
  rawUrl: string | undefined,
): { valid: true; url: string } | { valid: false; error: string } {
  const candidate = (rawUrl ?? '').trim() || DEFAULT_INSTABOX_API_BASE_URL;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { valid: false, error: 'URL base da API Instabox inválida.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'INSTABOX_API_BASE_URL deve usar HTTPS.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'INSTABOX_API_BASE_URL não pode conter credenciais na URL.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.includes(':') ||
    IPV4_LITERAL_REGEX.test(host)
  ) {
    return { valid: false, error: 'INSTABOX_API_BASE_URL não permite IPs ou hosts locais.' };
  }

  const isAllowedHost = host === 'instabox.sh' || host.endsWith('.instabox.sh');
  if (!isAllowedHost) {
    return {
      valid: false,
      error: 'INSTABOX_API_BASE_URL deve apontar exclusivamente para o domínio instabox.sh.',
    };
  }

  const normalized = `${parsed.protocol}//${parsed.host}${parsed.pathname}`.replace(/\/+$/, '');
  return { valid: true, url: normalized };
}

export function normalizeInstaboxState(raw: unknown): InstaboxMachineState {
  if (typeof raw !== 'string') return 'unknown';
  const s = raw.trim().toLowerCase();
  switch (s) {
    case 'running':
    case 'started':
    case 'ready':
    case 'active':
    case 'online':
      return 'running';
    case 'paused':
      return 'paused';
    case 'suspended':
    case 'hibernated':
      return 'suspended';
    case 'stopped':
    case 'off':
    case 'offline':
    case 'terminated':
    case 'halted':
      return 'stopped';
    case 'starting':
    case 'booting':
    case 'resuming':
    case 'provisioning':
      return 'starting';
    case 'stopping':
    case 'pausing':
    case 'suspending':
      return 'stopping';
    default:
      return 'unknown';
  }
}

export function normalizeInstaboxShutdownMode(raw: unknown): InstaboxShutdownMode {
  return typeof raw === 'string' && raw.trim().toLowerCase() === 'suspend' ? 'suspend' : 'stop';
}

export function clampInstaboxAutoStopSeconds(raw: unknown): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.min(3600, Math.floor(parsed));
}

export function resolveStartActionForState(
  state: InstaboxMachineState,
): 'start' | 'resume' | 'none' {
  if (state === 'running') return 'none';
  if (state === 'paused' || state === 'suspended') return 'resume';
  return 'start';
}

export function resolveStopActionForMode(mode: InstaboxShutdownMode): 'stop' | 'suspend' {
  return mode === 'suspend' ? 'suspend' : 'stop';
}

export function isMachineAlreadyStoppedForMode(
  state: InstaboxMachineState,
  mode: InstaboxShutdownMode,
): boolean {
  if (state === 'stopped') return true;
  if (mode === 'suspend' && (state === 'paused' || state === 'suspended')) return true;
  return false;
}

export function maskInstaboxApiKey(apiKey: string | undefined): string {
  const trimmed = (apiKey ?? '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= 10) return '••••••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export function parseInstaboxMachine(raw: unknown): InstaboxMachineInfo | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const idRaw = obj.id ?? obj.machine_id ?? obj.machineId;
  const nameRaw = obj.name ?? obj.hostname ?? idRaw;
  if (typeof idRaw !== 'string' || !idRaw.trim()) return null;

  const state = normalizeInstaboxState(obj.state ?? obj.status);
  const desiredState = normalizeInstaboxState(obj.desiredState ?? obj.desired_state ?? state);

  return {
    id: idRaw.trim(),
    name: typeof nameRaw === 'string' && nameRaw.trim() ? nameRaw.trim() : idRaw.trim(),
    state,
    desiredState,
    size: typeof obj.size === 'string' ? obj.size : typeof obj.plan === 'string' ? obj.plan : undefined,
    region: typeof obj.region === 'string' ? obj.region : undefined,
    ipAddress:
      typeof obj.ip === 'string'
        ? obj.ip
        : typeof obj.ipAddress === 'string'
          ? obj.ipAddress
          : undefined,
    updatedAt:
      typeof obj.updatedAt === 'string'
        ? obj.updatedAt
        : typeof obj.updated_at === 'string'
          ? obj.updated_at
          : undefined,
  };
}

export function parseInstaboxMachineList(payload: unknown): InstaboxMachineInfo[] {
  let list: unknown[] = [];
  if (Array.isArray(payload)) {
    list = payload;
  } else if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.machines)) {
      list = obj.machines;
    } else if (Array.isArray(obj.data)) {
      list = obj.data;
    } else if (Array.isArray(obj.items)) {
      list = obj.items;
    }
  }
  return list
    .map((item) => parseInstaboxMachine(item))
    .filter((m): m is InstaboxMachineInfo => m !== null);
}

export function parseInstaboxOperation(payload: unknown): InstaboxOperationInfo | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const root = payload as Record<string, unknown>;
  const candidate =
    root.operation && typeof root.operation === 'object' && !Array.isArray(root.operation)
      ? (root.operation as Record<string, unknown>)
      : root;

  const idRaw = candidate.id ?? candidate.operationId ?? candidate.operation_id;
  if (typeof idRaw !== 'string' || !idRaw.trim()) return null;

  const rawStatus = typeof candidate.status === 'string' ? candidate.status.trim().toLowerCase() : '';
  let status: InstaboxOperationInfo['status'] = 'unknown';
  if (rawStatus === 'pending' || rawStatus === 'queued') status = 'pending';
  else if (rawStatus === 'running' || rawStatus === 'in_progress') status = 'running';
  else if (rawStatus === 'succeeded' || rawStatus === 'completed' || rawStatus === 'done') {
    status = 'succeeded';
  } else if (rawStatus === 'failed' || rawStatus === 'error' || rawStatus === 'cancelled') {
    status = 'failed';
  }

  let errorMsg: string | undefined;
  if (typeof candidate.error === 'string' && candidate.error.trim()) {
    errorMsg = candidate.error.trim();
  } else if (
    candidate.error &&
    typeof candidate.error === 'object' &&
    typeof (candidate.error as Record<string, unknown>).message === 'string'
  ) {
    errorMsg = String((candidate.error as Record<string, unknown>).message).trim();
  }

  return {
    id: idRaw.trim(),
    status,
    type: typeof candidate.type === 'string' ? candidate.type : undefined,
    error: errorMsg,
  };
}
