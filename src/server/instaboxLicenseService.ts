import crypto from 'node:crypto';
import {
  clampInstaboxAutoStopSeconds,
  DEFAULT_INSTABOX_API_BASE_URL,
  DEFAULT_INSTABOX_MACHINE_NAME,
  isMachineAlreadyStoppedForMode,
  maskInstaboxApiKey,
  normalizeInstaboxShutdownMode,
  parseInstaboxMachine,
  parseInstaboxMachineList,
  parseInstaboxOperation,
  resolveStartActionForState,
  resolveStopActionForMode,
  validateInstaboxBaseUrl,
  validateInstaboxIdentifier,
  type InstaboxLifecycleEvent,
  type InstaboxLifecycleReceipt,
  type InstaboxMachineInfo,
  type InstaboxMachineState,
  type InstaboxPublicConfig,
  type InstaboxShutdownMode,
  type InstaboxStatusResponse,
} from '../shared/instabox.js';

export interface InstaboxRuntimeEnv {
  apiKey: string;
  licenseEnabled: boolean;
  machineName: string;
  machineId: string;
  shutdownMode: InstaboxShutdownMode;
  autoStopSeconds: number;
  apiBaseUrl: string;
}

export interface InstaboxManagerDeps {
  envReader?: () => InstaboxRuntimeEnv;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
  operationPollIntervalMs?: number;
  operationPollTimeoutMs?: number;
  manualWatchdogDefaultSeconds?: number;
}

const MAX_RECENT_EVENTS = 25;

function readDefaultEnv(): InstaboxRuntimeEnv {
  const apiKey = (process.env.INSTABOX_API_KEY ?? '').trim();
  const licenseEnabled = (process.env.INSTABOX_LICENSE_ENABLED ?? 'false').trim().toLowerCase() === 'true';
  const rawName = (process.env.INSTABOX_MACHINE_NAME ?? DEFAULT_INSTABOX_MACHINE_NAME).trim();
  const machineName = validateInstaboxIdentifier(rawName) ?? DEFAULT_INSTABOX_MACHINE_NAME;
  const rawId = (process.env.INSTABOX_MACHINE_ID ?? '').trim();
  const machineId = validateInstaboxIdentifier(rawId) ?? '';
  const shutdownMode = normalizeInstaboxShutdownMode(process.env.INSTABOX_SHUTDOWN_MODE);
  const autoStopSeconds = clampInstaboxAutoStopSeconds(process.env.INSTABOX_AUTO_STOP_SECONDS ?? '0');
  const urlCheck = validateInstaboxBaseUrl(process.env.INSTABOX_API_BASE_URL);
  const apiBaseUrl = urlCheck.valid ? urlCheck.url : DEFAULT_INSTABOX_API_BASE_URL;

  return {
    apiKey,
    licenseEnabled,
    machineName,
    machineId,
    shutdownMode,
    autoStopSeconds,
    apiBaseUrl,
  };
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref?.();
  });
}

export class InstaboxLicenseManager {
  private readonly envReader: () => InstaboxRuntimeEnv;
  private readonly fetchImpl: typeof fetch;
  private readonly sleepImpl: (ms: number) => Promise<void>;
  private readonly pollIntervalMs: number;
  private readonly pollTimeoutMs: number;
  private readonly manualWatchdogDefaultSeconds: number;

  private activeLeases = 0;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private resolvedMachineCache: { name: string; id: string } | null = null;
  private lastKnownMachine: InstaboxMachineInfo | null = null;
  private lastError: string | null = null;
  private recentEvents: InstaboxLifecycleEvent[] = [];

  constructor(deps: InstaboxManagerDeps = {}) {
    this.envReader = deps.envReader ?? readDefaultEnv;
    this.fetchImpl = deps.fetchImpl ?? fetch;
    this.sleepImpl = deps.sleepImpl ?? defaultSleep;
    this.pollIntervalMs = deps.operationPollIntervalMs ?? 750;
    this.pollTimeoutMs = deps.operationPollTimeoutMs ?? 45_000;
    this.manualWatchdogDefaultSeconds = deps.manualWatchdogDefaultSeconds ?? 180;
  }

  getPublicConfig(): InstaboxPublicConfig {
    const env = this.envReader();
    return {
      configured: Boolean(env.apiKey),
      licenseEnabled: env.licenseEnabled,
      machineName: env.machineName,
      machineId: env.machineId || this.resolvedMachineCache?.id || '',
      shutdownMode: env.shutdownMode,
      autoStopSeconds: env.autoStopSeconds,
      apiBaseUrl: env.apiBaseUrl,
      apiKeyMasked: maskInstaboxApiKey(env.apiKey),
    };
  }

  isAutoValidationEnabled(): boolean {
    const env = this.envReader();
    return env.licenseEnabled && Boolean(env.apiKey);
  }

  private recordEvent(event: Omit<InstaboxLifecycleEvent, 'id' | 'timestamp'>): void {
    this.recentEvents.unshift({
      id: `ibx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      ...event,
    });
    if (this.recentEvents.length > MAX_RECENT_EVENTS) {
      this.recentEvents.length = MAX_RECENT_EVENTS;
    }
  }

  private clearIdleTimer(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  private armAutoStopTimer(seconds: number, reason: string): void {
    this.clearIdleTimer();
    if (seconds <= 0) return;
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      if (this.activeLeases > 0) return;
      void this.stopMachine({ reason: `auto_stop:${reason}` }).catch(() => {
        // Error recorded inside stopMachine
      });
    }, seconds * 1000);
    this.idleTimer.unref?.();
  }

  private async apiRequest(
    method: 'GET' | 'POST',
    endpointPath: string,
    options?: { idempotent?: boolean; body?: Record<string, unknown> },
  ): Promise<{ status: number; data: unknown }> {
    const env = this.envReader();
    if (!env.apiKey) {
      throw new Error('INSTABOX_API_KEY não configurada no servidor.');
    }

    const baseCheck = validateInstaboxBaseUrl(env.apiBaseUrl);
    if (!baseCheck.valid) {
      throw new Error(baseCheck.error);
    }

    const url = `${baseCheck.url}${endpointPath}`;
    const headers: Record<string, string> = {
      Accept: 'application/json',
      Authorization: `Bearer ${env.apiKey}`,
      'X-API-Key': env.apiKey,
    };

    if (options?.idempotent) {
      headers['Idempotency-Key'] = crypto.randomUUID();
    }

    let bodyStr: string | undefined;
    if (options?.body) {
      headers['Content-Type'] = 'application/json';
      bodyStr = JSON.stringify(options.body);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    timeout.unref?.();

    try {
      const response = await this.fetchImpl(url, {
        method,
        headers,
        body: bodyStr,
        signal: controller.signal,
        redirect: 'error',
      });

      const text = await response.text();
      let parsed: unknown = null;
      if (text.trim()) {
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = { raw: text.slice(0, 300) };
        }
      }

      if (!response.ok) {
        const msg =
          parsed &&
          typeof parsed === 'object' &&
          typeof (parsed as Record<string, unknown>).error === 'string'
            ? String((parsed as Record<string, unknown>).error)
            : parsed &&
                typeof parsed === 'object' &&
                typeof (parsed as Record<string, unknown>).message === 'string'
              ? String((parsed as Record<string, unknown>).message)
              : `HTTP ${response.status} ao comunicar com Instabox`;
        throw new Error(msg);
      }

      return { status: response.status, data: parsed };
    } finally {
      clearTimeout(timeout);
    }
  }

  private async waitForOperation(operationId: string): Promise<void> {
    const safeOpId = validateInstaboxIdentifier(operationId);
    if (!safeOpId) return;

    const deadline = Date.now() + this.pollTimeoutMs;
    while (Date.now() < deadline) {
      const { data } = await this.apiRequest(
        'GET',
        `/v1/operations/${encodeURIComponent(safeOpId)}`,
      );
      const op = parseInstaboxOperation(data);
      if (!op) return;
      if (op.status === 'succeeded') return;
      if (op.status === 'failed') {
        throw new Error(op.error || `Operação Instabox ${safeOpId} falhou.`);
      }
      await this.sleepImpl(this.pollIntervalMs);
    }
    throw new Error(`Tempo esgotado aguardando operação Instabox (${safeOpId}).`);
  }

  private async resolveMachine(override?: {
    machineId?: string;
    machineName?: string;
  }): Promise<InstaboxMachineInfo> {
    const env = this.envReader();
    const explicitId = override?.machineId
      ? validateInstaboxIdentifier(override.machineId)
      : env.machineId
        ? validateInstaboxIdentifier(env.machineId)
        : null;
    const targetName = override?.machineName
      ? validateInstaboxIdentifier(override.machineName) ?? env.machineName
      : env.machineName;

    const cachedId =
      !explicitId && this.resolvedMachineCache?.name === targetName
        ? this.resolvedMachineCache.id
        : null;
    const candidateId = explicitId || cachedId;

    if (candidateId) {
      try {
        const { data } = await this.apiRequest(
          'GET',
          `/v1/machines/${encodeURIComponent(candidateId)}`,
        );
        const root =
          data && typeof data === 'object' && 'machine' in (data as Record<string, unknown>)
            ? (data as Record<string, unknown>).machine
            : data;
        const parsed = parseInstaboxMachine(root);
        if (parsed) {
          this.lastKnownMachine = parsed;
          this.resolvedMachineCache = { name: parsed.name, id: parsed.id };
          return parsed;
        }
      } catch (err) {
        if (explicitId) throw err;
        // Cached ID might be stale; fall back to listing machines by name
        this.resolvedMachineCache = null;
      }
    }

    const { data } = await this.apiRequest('GET', '/v1/machines');
    const machines = parseInstaboxMachineList(data);
    const matched =
      machines.find((m) => m.name.toLowerCase() === targetName.toLowerCase()) ??
      machines.find((m) => m.id.toLowerCase() === targetName.toLowerCase());

    if (!matched) {
      throw new Error(
        `Máquina Instabox "${targetName}" não encontrada na conta (${machines.length} máquina(s) listada(s)).`,
      );
    }

    this.resolvedMachineCache = { name: matched.name, id: matched.id };
    this.lastKnownMachine = matched;
    return matched;
  }

  async getStatus(options?: { live?: boolean }): Promise<InstaboxStatusResponse> {
    const config = this.getPublicConfig();
    if (config.configured && options?.live !== false) {
      try {
        await this.resolveMachine();
        this.lastError = null;
      } catch (err) {
        this.lastError = err instanceof Error ? err.message : 'Falha ao consultar máquina Instabox.';
      }
    }

    return {
      config: this.getPublicConfig(),
      machine: this.lastKnownMachine,
      activeLeases: this.activeLeases,
      idleTimerArmed: this.idleTimer !== null,
      lastError: this.lastError,
      recentEvents: [...this.recentEvents],
    };
  }

  async startMachine(options?: {
    machineId?: string;
    machineName?: string;
    reason?: string;
    autoStopAfterSec?: number;
  }): Promise<{
    started: boolean;
    action: 'start' | 'resume' | 'already_running';
    machine: InstaboxMachineInfo;
    durationMs: number;
  }> {
    const startedAt = Date.now();
    this.clearIdleTimer();

    try {
      const machine = await this.resolveMachine({
        machineId: options?.machineId,
        machineName: options?.machineName,
      });
      const action = resolveStartActionForState(machine.state);

      if (action === 'none') {
        const durationMs = Date.now() - startedAt;
        if (options?.autoStopAfterSec && options.autoStopAfterSec > 0 && this.activeLeases === 0) {
          this.armAutoStopTimer(options.autoStopAfterSec, options.reason ?? 'manual_start');
        }
        return { started: false, action: 'already_running', machine, durationMs };
      }

      const { data } = await this.apiRequest(
        'POST',
        `/v1/machines/${encodeURIComponent(machine.id)}/${action}`,
        { idempotent: true },
      );

      const op = parseInstaboxOperation(data);
      if (op && op.status !== 'succeeded') {
        await this.waitForOperation(op.id);
      }

      const updated: InstaboxMachineInfo = {
        ...machine,
        state: 'running',
        desiredState: 'running',
        updatedAt: new Date().toISOString(),
      };
      this.lastKnownMachine = updated;
      this.lastError = null;

      const durationMs = Date.now() - startedAt;
      this.recordEvent({
        action,
        machineId: updated.id,
        machineName: updated.name,
        ok: true,
        durationMs,
        detail: options?.reason
          ? `Máquina ligada (${action}) — ${options.reason}`
          : `Máquina ligada (${action})`,
      });

      const watchdogSec =
        options?.autoStopAfterSec !== undefined
          ? clampInstaboxAutoStopSeconds(options.autoStopAfterSec)
          : this.activeLeases === 0
            ? this.manualWatchdogDefaultSeconds
            : 0;
      if (watchdogSec > 0 && this.activeLeases === 0) {
        this.armAutoStopTimer(watchdogSec, options?.reason ?? 'safety_watchdog');
      }

      return { started: true, action, machine: updated, durationMs };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao ligar máquina Instabox.';
      this.lastError = msg;
      this.recordEvent({
        action: 'error',
        machineId: options?.machineId || this.lastKnownMachine?.id || '',
        machineName: options?.machineName || this.envReader().machineName,
        ok: false,
        durationMs: Date.now() - startedAt,
        detail: `Falha ao ligar máquina: ${msg}`,
      });
      throw err;
    }
  }

  async stopMachine(options?: {
    machineId?: string;
    machineName?: string;
    mode?: InstaboxShutdownMode;
    reason?: string;
  }): Promise<{
    stopped: boolean;
    action: 'stop' | 'suspend' | 'already_stopped';
    machine: InstaboxMachineInfo;
    durationMs: number;
  }> {
    const startedAt = Date.now();
    this.clearIdleTimer();

    try {
      const env = this.envReader();
      const mode = options?.mode ? normalizeInstaboxShutdownMode(options.mode) : env.shutdownMode;
      const machine = await this.resolveMachine({
        machineId: options?.machineId,
        machineName: options?.machineName,
      });

      if (isMachineAlreadyStoppedForMode(machine.state, mode)) {
        const durationMs = Date.now() - startedAt;
        return { stopped: false, action: 'already_stopped', machine, durationMs };
      }

      const endpointAction = resolveStopActionForMode(mode);
      const { data } = await this.apiRequest(
        'POST',
        `/v1/machines/${encodeURIComponent(machine.id)}/${endpointAction}`,
        { idempotent: true },
      );

      const op = parseInstaboxOperation(data);
      if (op && op.status !== 'succeeded') {
        await this.waitForOperation(op.id);
      }

      const nextState: InstaboxMachineState = endpointAction === 'suspend' ? 'suspended' : 'stopped';
      const updated: InstaboxMachineInfo = {
        ...machine,
        state: nextState,
        desiredState: nextState,
        updatedAt: new Date().toISOString(),
      };
      this.lastKnownMachine = updated;
      this.lastError = null;

      const durationMs = Date.now() - startedAt;
      const isAutoStop = Boolean(options?.reason?.startsWith('auto_stop'));
      this.recordEvent({
        action: isAutoStop ? 'auto_stop' : endpointAction,
        machineId: updated.id,
        machineName: updated.name,
        ok: true,
        durationMs,
        detail: options?.reason
          ? `Máquina desligada (${endpointAction}) — ${options.reason}`
          : `Máquina desligada (${endpointAction}) para poupar uso`,
      });

      return { stopped: true, action: endpointAction, machine: updated, durationMs };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao desligar máquina Instabox.';
      this.lastError = msg;
      this.recordEvent({
        action: 'error',
        machineId: options?.machineId || this.lastKnownMachine?.id || '',
        machineName: options?.machineName || this.envReader().machineName,
        ok: false,
        durationMs: Date.now() - startedAt,
        detail: `Falha ao desligar máquina: ${msg}`,
      });
      throw err;
    }
  }

  /**
   * Executes a license validation callback with an active ref-counted lease on the Instabox machine.
   * Guarantees shutdown when the last concurrent validation finishes, even if the callback throws.
   */
  async withMachineForLicenseValidation<T>(
    callback: (ctx: { machine: InstaboxMachineInfo | null }) => Promise<T>,
    options?: {
      forceImmediateStop?: boolean;
      reason?: string;
    },
  ): Promise<{ result: T; receipt: InstaboxLifecycleReceipt }> {
    const startedAt = Date.now();
    const env = this.envReader();
    const reason = options?.reason ?? 'license_validation';

    if (!env.apiKey) {
      const result = await callback({ machine: null });
      return {
        result,
        receipt: {
          enabled: env.licenseEnabled,
          configured: false,
          machineId: env.machineId,
          machineName: env.machineName,
          started: false,
          startAction: 'skipped',
          stopped: false,
          stopAction: 'skipped',
          autoStopped: false,
          finalState: 'unknown',
          durationMs: Date.now() - startedAt,
          error: 'INSTABOX_API_KEY não configurada no servidor.',
        },
      };
    }

    this.activeLeases += 1;
    this.clearIdleTimer();

    let started = false;
    let startAction: InstaboxLifecycleReceipt['startAction'] = 'skipped';
    let stopped = false;
    let stopAction: InstaboxLifecycleReceipt['stopAction'] = 'skipped';
    let autoStopped = false;
    let activeMachine: InstaboxMachineInfo | null = null;
    let lifecycleError: string | undefined;

    try {
      const startRes = await this.startMachine({
        reason,
        autoStopAfterSec: 0,
      });
      started = startRes.started;
      startAction = startRes.action;
      activeMachine = startRes.machine;

      const result = await callback({ machine: activeMachine });

      return {
        result,
        receipt: {
          enabled: env.licenseEnabled,
          configured: true,
          machineId: activeMachine.id,
          machineName: activeMachine.name,
          started,
          startAction,
          stopped,
          stopAction,
          autoStopped,
          finalState: activeMachine.state,
          durationMs: Date.now() - startedAt,
        },
      };
    } finally {
      this.activeLeases = Math.max(0, this.activeLeases - 1);

      if (this.activeLeases === 0) {
        const shouldStopNow = options?.forceImmediateStop || env.autoStopSeconds === 0;
        if (shouldStopNow) {
          try {
            const stopRes = await this.stopMachine({
              machineId: activeMachine?.id,
              machineName: activeMachine?.name ?? env.machineName,
              mode: env.shutdownMode,
              reason: `auto_stop:${reason}`,
            });
            stopped = stopRes.stopped;
            stopAction = stopRes.action;
            autoStopped = true;
            activeMachine = stopRes.machine;
          } catch (stopErr) {
            lifecycleError =
              stopErr instanceof Error ? stopErr.message : 'Falha ao desligar máquina após validar.';
          }
        } else {
          stopAction = 'deferred';
          this.armAutoStopTimer(env.autoStopSeconds, reason);
        }
      } else {
        stopAction = 'deferred';
      }
    }
  }

  /**
   * Wrapper returning the updated receipt AFTER finally completes (so callers see stopped=true).
   */
  async runLicenseValidationCycle<T>(
    callback: (ctx: { machine: InstaboxMachineInfo | null }) => Promise<T>,
    options?: {
      forceImmediateStop?: boolean;
      reason?: string;
    },
  ): Promise<{ result: T; receipt: InstaboxLifecycleReceipt }> {
    const startedAt = Date.now();
    const env = this.envReader();
    const reason = options?.reason ?? 'license_validation';

    if (!env.apiKey) {
      const result = await callback({ machine: null });
      return {
        result,
        receipt: {
          enabled: env.licenseEnabled,
          configured: false,
          machineId: env.machineId,
          machineName: env.machineName,
          started: false,
          startAction: 'skipped',
          stopped: false,
          stopAction: 'skipped',
          autoStopped: false,
          finalState: 'unknown',
          durationMs: Date.now() - startedAt,
          error: 'INSTABOX_API_KEY não configurada no servidor.',
        },
      };
    }

    this.activeLeases += 1;
    this.clearIdleTimer();

    let started = false;
    let startAction: InstaboxLifecycleReceipt['startAction'] = 'skipped';
    let stopped = false;
    let stopAction: InstaboxLifecycleReceipt['stopAction'] = 'skipped';
    let autoStopped = false;
    let activeMachine: InstaboxMachineInfo | null = null;
    let stopError: string | undefined;
    let callbackResult: T | undefined;
    let callbackError: unknown = null;
    let hasCallbackError = false;

    try {
      const startRes = await this.startMachine({
        reason,
        autoStopAfterSec: 0,
      });
      started = startRes.started;
      startAction = startRes.action;
      activeMachine = startRes.machine;

      callbackResult = await callback({ machine: activeMachine });
    } catch (err) {
      callbackError = err;
      hasCallbackError = true;
    } finally {
      this.activeLeases = Math.max(0, this.activeLeases - 1);

      if (this.activeLeases === 0) {
        const shouldStopNow = options?.forceImmediateStop || env.autoStopSeconds === 0;
        if (shouldStopNow) {
          try {
            const stopRes = await this.stopMachine({
              machineId: activeMachine?.id,
              machineName: activeMachine?.name ?? env.machineName,
              mode: env.shutdownMode,
              reason: `auto_stop:${reason}`,
            });
            stopped = stopRes.stopped;
            stopAction = stopRes.action;
            autoStopped = true;
            activeMachine = stopRes.machine;
          } catch (err) {
            stopError = err instanceof Error ? err.message : 'Falha ao desligar máquina após validar.';
          }
        } else {
          stopAction = 'deferred';
          this.armAutoStopTimer(env.autoStopSeconds, reason);
        }
      } else {
        stopAction = 'deferred';
      }
    }

    if (hasCallbackError) {
      throw callbackError;
    }

    const receipt: InstaboxLifecycleReceipt = {
      enabled: env.licenseEnabled,
      configured: true,
      machineId: activeMachine?.id ?? env.machineId,
      machineName: activeMachine?.name ?? env.machineName,
      started,
      startAction,
      stopped,
      stopAction,
      autoStopped,
      finalState: activeMachine?.state ?? 'unknown',
      durationMs: Date.now() - startedAt,
      ...(stopError ? { error: stopError } : {}),
    };

    this.recordEvent({
      action: 'validate',
      machineId: receipt.machineId,
      machineName: receipt.machineName,
      ok: !stopError,
      durationMs: receipt.durationMs,
      detail: receipt.stopped
        ? 'Licença apurada e máquina desligada automaticamente para poupar uso.'
        : 'Licença apurada via Instabox.',
    });

    return { result: callbackResult as T, receipt };
  }
}

export const instaboxLicenseManager = new InstaboxLicenseManager();
