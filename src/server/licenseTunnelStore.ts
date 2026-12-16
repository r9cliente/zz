import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildPublicLicenseUrls,
  createDefaultLicenseTunnelConfig,
  validateLicenseTunnelConfigPatch,
  validateNewCompanyMachineInput,
  validateTunnelSubdomain,
  type CompanyLicenseMachine,
  type LicenseTunnelConfig,
  type LicenseTunnelProbeResult,
  type LicenseTunnelPublicConfig,
} from '../shared/licenseTunnel.js';
import { maskEnvSecretValue } from '../shared/envConfig.js';
import {
  evaluateCompleteLicenseFleetAudit,
  type LicenseFleetAuditReport,
} from '../shared/licenseFleetAudit.js';
import { updateSuperAdminEnvVars } from './envManager.js';
import { instaboxLicenseManager } from './instaboxLicenseService.js';
import { assertPublicHttpsEndpoint } from './networkGuard.js';
import { store } from './store.js';
import { getStudioState } from './studioStore.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STATE_FILE = path.resolve(DATA_DIR, 'license-tunnel-config.json');

interface PersistedLicenseTunnelState {
  config: LicenseTunnelConfig;
  machines: CompanyLicenseMachine[];
  lastProbe: LicenseTunnelProbeResult | null;
  lastAudit?: LicenseFleetAuditReport | null;
}

function assertSafeStatePath(target: string): void {
  const normalized = path.resolve(target);
  if (!normalized.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Caminho de configuração fora do diretório data/.');
  }
}

function loadInitialState(): PersistedLicenseTunnelState {
  const defaultConfig = createDefaultLicenseTunnelConfig();
  const envSubdomain = (process.env.LICENSE_TUNNEL_SUBDOMAIN ?? '').trim();
  if (envSubdomain) {
    const check = validateTunnelSubdomain(envSubdomain);
    if (check.valid && check.hostname) {
      defaultConfig.subdomain = check.hostname;
    }
  }
  if ((process.env.LICENSE_ONLY_MODE ?? '').trim().toLowerCase() === 'true') {
    defaultConfig.licenseOnlyMode = true;
  }

  try {
    assertSafeStatePath(STATE_FILE);
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedLicenseTunnelState>;
      const merged = validateLicenseTunnelConfigPatch(defaultConfig, parsed.config ?? {});
      return {
        config: merged.valid ? merged.next : defaultConfig,
        machines: Array.isArray(parsed.machines) ? parsed.machines.slice(0, 50) : [],
        lastProbe: parsed.lastProbe ?? null,
        lastAudit: parsed.lastAudit ?? null,
      };
    }
  } catch {
    // Fallback to clean default
  }

  return {
    config: defaultConfig,
    machines: [
      {
        id: 'machine-instabox-cheff',
        label: 'Instabox Sob Demanda (cheff)',
        hostname: 'cheff.instabox.sh',
        os: 'linux',
        role: 'ondemand',
        localPort: 3090,
        notes: 'Liga automaticamente para apurar licenças e desliga logo após concluir.',
        status: 'standby',
        lastHeartbeatAt: null,
        lastSubdomainReported: null,
        lastTunnelUrl: null,
        createdAt: new Date().toISOString(),
      },
    ],
    lastProbe: null,
  };
}

let state: PersistedLicenseTunnelState = loadInitialState();

function persistState(): void {
  try {
    assertSafeStatePath(STATE_FILE);
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${STATE_FILE}.tmp-${process.pid}-${Date.now()}`;
    assertSafeStatePath(tmp);
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, STATE_FILE);
  } catch {
    // Non-fatal in read-only filesystems
  }
}

export function isServerRunningInLicenseOnlyMode(): boolean {
  return (process.env.LICENSE_ONLY_MODE ?? '').trim().toLowerCase() === 'true';
}

export function isNodeTokenRequired(): boolean {
  if ((process.env.LICENSE_NODE_REQUIRE_TOKEN ?? '').trim().toLowerCase() === 'true') {
    return true;
  }
  return state.config.requireNodeToken;
}

export function verifyLicenseNodeToken(suppliedToken: string): boolean {
  const expected = (process.env.LICENSE_NODE_TOKEN ?? '').trim();
  if (!expected) return false;
  const a = Buffer.from(suppliedToken.trim());
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function getLicenseTunnelPublicSnapshot(): {
  config: LicenseTunnelPublicConfig;
  machines: CompanyLicenseMachine[];
  lastProbe: LicenseTunnelProbeResult | null;
  localRuntime: {
    hostname: string;
    platform: string;
    port: number;
    licenseOnlyMode: boolean;
  };
} {
  const cfToken = (process.env.CLOUDFLARE_TUNNEL_TOKEN ?? '').trim();
  const nodeToken = (process.env.LICENSE_NODE_TOKEN ?? '').trim();
  const urls = buildPublicLicenseUrls(state.config.subdomain);

  // Refresh stale heartbeats (> 5 minutes -> offline)
  const now = Date.now();
  const machines = state.machines.map((m) => {
    if (m.status === 'online' && m.lastHeartbeatAt) {
      const ageMs = now - Date.parse(m.lastHeartbeatAt);
      if (Number.isFinite(ageMs) && ageMs > 5 * 60_000) {
        return { ...m, status: 'offline' as const };
      }
    }
    return m;
  });

  return {
    config: {
      ...state.config,
      publicValidateUrl: urls.validateUrl,
      publicHealthUrl: urls.healthUrl,
      cloudflareTokenConfigured: Boolean(cfToken),
      cloudflareTokenMasked: cfToken ? maskEnvSecretValue(cfToken) : '',
      nodeTokenConfigured: Boolean(nodeToken),
      nodeTokenMasked: nodeToken ? maskEnvSecretValue(nodeToken) : '',
      runningInLicenseOnlyMode: isServerRunningInLicenseOnlyMode(),
    },
    machines,
    lastProbe: state.lastProbe,
    localRuntime: {
      hostname: os.hostname(),
      platform: process.platform,
      port: Number(process.env.PORT || 3000),
      licenseOnlyMode: isServerRunningInLicenseOnlyMode(),
    },
  };
}

export function getLicenseTunnelRawConfig(): LicenseTunnelConfig {
  return { ...state.config };
}

export function updateLicenseTunnelConfig(input: {
  patch: Partial<LicenseTunnelConfig>;
  cloudflareTunnelToken?: string | null;
  clearCloudflareToken?: boolean;
}):
  | { ok: true; snapshot: ReturnType<typeof getLicenseTunnelPublicSnapshot> }
  | { ok: false; error: string } {
  const checked = validateLicenseTunnelConfigPatch(state.config, input.patch);
  if (!checked.valid) {
    return { ok: false, error: checked.error };
  }

  // Sync non-secret & secret tunnel env vars through envManager so restarts preserve them
  const envUpdates: Record<string, string> = {
    LICENSE_TUNNEL_SUBDOMAIN: checked.next.subdomain,
    LICENSE_NODE_REQUIRE_TOKEN: checked.next.requireNodeToken ? 'true' : 'false',
  };
  const clearKeys: string[] = [];

  if (input.clearCloudflareToken) {
    clearKeys.push('CLOUDFLARE_TUNNEL_TOKEN');
  } else if (typeof input.cloudflareTunnelToken === 'string' && input.cloudflareTunnelToken.trim()) {
    const trimmedToken = input.cloudflareTunnelToken.trim();
    if (trimmedToken.length < 16 || trimmedToken.length > 2048 || /\s/.test(trimmedToken)) {
      return {
        ok: false,
        error: 'Cloudflare Tunnel Token inválido (verifique se copiou o token completo sem espaços).',
      };
    }
    envUpdates.CLOUDFLARE_TUNNEL_TOKEN = trimmedToken;
  }

  const envRes = updateSuperAdminEnvVars({ updates: envUpdates, clearKeys });
  if (!envRes.ok) {
    return { ok: false, error: envRes.error };
  }

  state = {
    ...state,
    config: checked.next,
  };
  persistState();

  return { ok: true, snapshot: getLicenseTunnelPublicSnapshot() };
}

export function rotateLicenseNodeToken(): {
  ok: true;
  tokenPreview: string;
  newTokenOnce: string;
  snapshot: ReturnType<typeof getLicenseTunnelPublicSnapshot>;
} | { ok: false; error: string } {
  const newToken = `zln_${crypto.randomBytes(24).toString('hex')}`;
  const envRes = updateSuperAdminEnvVars({
    updates: {
      LICENSE_NODE_TOKEN: newToken,
      LICENSE_NODE_REQUIRE_TOKEN: 'true',
    },
  });
  if (!envRes.ok) {
    return { ok: false, error: envRes.error };
  }
  state = {
    ...state,
    config: {
      ...state.config,
      requireNodeToken: true,
      updatedAt: new Date().toISOString(),
    },
  };
  persistState();
  return {
    ok: true,
    tokenPreview: maskEnvSecretValue(newToken),
    newTokenOnce: newToken,
    snapshot: getLicenseTunnelPublicSnapshot(),
  };
}

export function addCompanyLicenseMachine(raw: {
  label?: unknown;
  hostname?: unknown;
  os?: unknown;
  role?: unknown;
  localPort?: unknown;
  notes?: unknown;
}):
  | { ok: true; machine: CompanyLicenseMachine; snapshot: ReturnType<typeof getLicenseTunnelPublicSnapshot> }
  | { ok: false; error: string } {
  const checked = validateNewCompanyMachineInput(raw);
  if (!checked.valid) return { ok: false, error: checked.error };

  const machine: CompanyLicenseMachine = {
    id: `machine-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    ...checked.data,
    status: 'standby',
    lastHeartbeatAt: null,
    lastSubdomainReported: null,
    lastTunnelUrl: null,
    createdAt: new Date().toISOString(),
  };

  state = {
    ...state,
    machines: [machine, ...state.machines].slice(0, 50),
    config: {
      ...state.config,
      activeMachineId: state.config.activeMachineId ?? machine.id,
    },
  };
  persistState();
  return { ok: true, machine, snapshot: getLicenseTunnelPublicSnapshot() };
}

export function deleteCompanyLicenseMachine(machineId: string): {
  deleted: boolean;
  snapshot: ReturnType<typeof getLicenseTunnelPublicSnapshot>;
} {
  const before = state.machines.length;
  const remaining = state.machines.filter((m) => m.id !== machineId);
  const deleted = remaining.length !== before;
  if (deleted) {
    state = {
      ...state,
      machines: remaining,
      config: {
        ...state.config,
        activeMachineId:
          state.config.activeMachineId === machineId
            ? remaining[0]?.id ?? null
            : state.config.activeMachineId,
      },
    };
    persistState();
  }
  return { deleted, snapshot: getLicenseTunnelPublicSnapshot() };
}

export function recordCompanyMachineHeartbeat(input: {
  machineId?: string;
  hostname?: string;
  label?: string;
  os?: 'windows' | 'linux' | 'macos' | 'docker';
  subdomain?: string;
  tunnelUrl?: string;
  localPort?: number;
}): CompanyLicenseMachine {
  const now = new Date().toISOString();
  const safeHostname = (input.hostname ?? '').trim().slice(0, 80) || 'maquina-empresa';
  const safeSub = input.subdomain ? validateTunnelSubdomain(input.subdomain) : null;
  const reportedSub = safeSub && safeSub.valid && safeSub.hostname ? safeSub.hostname : null;

  let existing =
    (input.machineId ? state.machines.find((m) => m.id === input.machineId) : undefined) ??
    state.machines.find((m) => m.hostname.toLowerCase() === safeHostname.toLowerCase());

  if (existing) {
    existing.status = 'online';
    existing.lastHeartbeatAt = now;
    if (reportedSub) existing.lastSubdomainReported = reportedSub;
    if (input.tunnelUrl && input.tunnelUrl.startsWith('https://')) {
      existing.lastTunnelUrl = input.tunnelUrl.slice(0, 200);
    }
    if (typeof input.localPort === 'number' && input.localPort >= 1024 && input.localPort <= 65535) {
      existing.localPort = input.localPort;
    }
  } else {
    existing = {
      id: `machine-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      label: (input.label ?? '').trim().slice(0, 60) || safeHostname,
      hostname: safeHostname,
      os: input.os ?? 'linux',
      role: 'primary',
      localPort:
        typeof input.localPort === 'number' && input.localPort >= 1024 && input.localPort <= 65535
          ? input.localPort
          : state.config.localPort,
      notes: 'Registrada automaticamente via heartbeat do nó de licenças.',
      status: 'online',
      lastHeartbeatAt: now,
      lastSubdomainReported: reportedSub,
      lastTunnelUrl:
        input.tunnelUrl && input.tunnelUrl.startsWith('https://')
          ? input.tunnelUrl.slice(0, 200)
          : null,
      createdAt: now,
    };
    state.machines = [existing, ...state.machines].slice(0, 50);
  }

  state.config.activeMachineId = existing.id;
  persistState();
  return existing;
}

/**
 * Safely probes the configured Cloudflare Tunnel subdomain health endpoint over public HTTPS.
 * Uses DNS resolution SSRF checks (assertPublicHttpsEndpoint) to block private/loopback/metadata IPs.
 */
export async function probeConfiguredLicenseSubdomain(
  overrideSubdomain?: string,
): Promise<LicenseTunnelProbeResult> {
  const candidate = (overrideSubdomain ?? state.config.subdomain ?? '').trim();
  const subCheck = validateTunnelSubdomain(candidate);
  const checkedAt = new Date().toISOString();

  if (!subCheck.valid || !subCheck.hostname) {
    const result: LicenseTunnelProbeResult = {
      ok: false,
      url: '',
      httpStatus: null,
      latencyMs: 0,
      licenseOnlyConfirmed: false,
      remoteHostname: null,
      remoteMode: null,
      checkedAt,
      message: subCheck.valid
        ? 'Configure primeiro o subdomínio Cloudflare (ex: licencas.suaempresa.com.br).'
        : subCheck.error,
    };
    state.lastProbe = result;
    persistState();
    return result;
  }

  const probeUrl = `https://${subCheck.hostname}/api/license-node/health`;
  const startedAt = Date.now();

  try {
    await assertPublicHttpsEndpoint(probeUrl);
  } catch (err) {
    const result: LicenseTunnelProbeResult = {
      ok: false,
      url: probeUrl,
      httpStatus: null,
      latencyMs: Date.now() - startedAt,
      licenseOnlyConfirmed: false,
      remoteHostname: null,
      remoteMode: null,
      checkedAt,
      message:
        err instanceof Error
          ? err.message
          : 'Subdomínio não resolve para um endereço HTTPS público válido.',
    };
    state.lastProbe = result;
    persistState();
    return result;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  timeout.unref?.();

  try {
    const res = await fetch(probeUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
      redirect: 'error',
    });
    const latencyMs = Date.now() - startedAt;
    let payload: Record<string, unknown> | null = null;
    try {
      payload = (await res.json()) as Record<string, unknown>;
    } catch {
      payload = null;
    }

    const remoteMode = typeof payload?.mode === 'string' ? payload.mode : null;
    const remoteHostname = typeof payload?.hostname === 'string' ? payload.hostname : null;
    const licenseOnlyConfirmed = remoteMode === 'license_only';
    const ok = res.ok && Boolean(payload?.ok);

    const result: LicenseTunnelProbeResult = {
      ok,
      url: probeUrl,
      httpStatus: res.status,
      latencyMs,
      licenseOnlyConfirmed,
      remoteHostname,
      remoteMode,
      checkedAt,
      message: ok
        ? licenseOnlyConfirmed
          ? `Túnel ativo e validado em modo exclusivo de licenças (${latencyMs}ms).`
          : `Subdomínio respondeu (${latencyMs}ms), porém LICENSE_ONLY_MODE não está ativo no nó remoto.`
        : `Subdomínio respondeu HTTP ${res.status}. Verifique se o servidor e o cloudflared estão rodando.`,
    };
    state.lastProbe = result;
    persistState();
    return result;
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const result: LicenseTunnelProbeResult = {
      ok: false,
      url: probeUrl,
      httpStatus: null,
      latencyMs,
      licenseOnlyConfirmed: false,
      remoteHostname: null,
      remoteMode: null,
      checkedAt,
      message: `Não foi possível alcançar ${subCheck.hostname} (${
        err instanceof Error ? err.message : 'erro de conexão'
      }).`,
    };
    state.lastProbe = result;
    persistState();
    return result;
  } finally {
    clearTimeout(timeout);
  }
}

export function getLastLicenseFleetAudit(): LicenseFleetAuditReport | null {
  return state.lastAudit ?? null;
}

export async function runCompleteLicenseFleetAudit(options?: {
  liveProbe?: boolean;
  liveInstabox?: boolean;
}): Promise<{
  report: LicenseFleetAuditReport;
  snapshot: ReturnType<typeof getLicenseTunnelPublicSnapshot>;
}> {
  const snapshotBefore = getLicenseTunnelPublicSnapshot();

  let probe: LicenseTunnelProbeResult | null = snapshotBefore.lastProbe;
  if (options?.liveProbe !== false && snapshotBefore.config.subdomain) {
    probe = await probeConfiguredLicenseSubdomain(snapshotBefore.config.subdomain);
  }

  const instabox = await instaboxLicenseManager.getStatus({
    live: options?.liveInstabox !== false && instaboxLicenseManager.getPublicConfig().configured,
  });

  const studio = getStudioState();
  const snapshotAfter = getLicenseTunnelPublicSnapshot();

  const report = evaluateCompleteLicenseFleetAudit({
    config: snapshotAfter.config,
    machines: snapshotAfter.machines,
    probe,
    instabox,
    vpsNodes: studio.vpsBlueprints,
    tenants: store.tenants,
  });

  state.lastAudit = report;
  persistState();

  return {
    report,
    snapshot: getLicenseTunnelPublicSnapshot(),
  };
}

