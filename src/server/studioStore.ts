import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_SITE_CONTENT,
  computeStudioTelemetryOverview,
  createInitialStudioState,
  evaluateVpsReleaseManifest,
  generateScopedLicenseKey,
  sanitizeDomain,
  sanitizeGitRef,
  sanitizeSlug,
  validateDeployInput,
  validateGitHubConfigInput,
  validateSiteContentSpec,
  validateVpsBlueprintInput,
  type AffiliateLicenseStatus,
  type AffiliateMasterLicense,
  type AffiliateSubLicense,
  type DeploymentRecord,
  type FleetUpdatePolicy,
  type GitHubCommitSummary,
  type SiteContentSpec,
  type SiteVersionRecord,
  type StudioTelemetryOverview,
  type SuperAdminStudioState,
  type VpsBlueprintRecord,
  type VpsMaintenanceWindow,
  type VpsOtaStatus,
  type VpsReleaseManifestResponse,
  type VpsUpdateChannel,
} from '../shared/superAdminStudio.js';
import type { PlanId } from '../shared/tenants.js';
import {
  createDefaultInstallerChannelConfig,
  resolveInstallerChannelTarget,
  validateInstallerChannelInput,
  type InstallerChannelConfig,
  type InstallerChannelInput,
  type ResolvedInstallerChannelPayload,
} from '../shared/installerChannel.js';
import {
  deleteTenantKeySecret,
  getTenantKeySecret,
  storeTenantKeySecret,
} from './keyVault.js';
import { assertPublicHttpsEndpoint } from './networkGuard.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STUDIO_FILE = path.join(DATA_DIR, 'super-admin-studio.json');
const GITHUB_VAULT_KEY = 'superadmin:github:pat';

function loadStudioState(): SuperAdminStudioState {
  try {
    if (fs.existsSync(STUDIO_FILE)) {
      const raw = fs.readFileSync(STUDIO_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<SuperAdminStudioState>;
      if (
        Array.isArray(parsed.versions) &&
        parsed.versions.length > 0 &&
        parsed.github &&
        Array.isArray(parsed.vpsBlueprints) &&
        Array.isArray(parsed.affiliateLicenses)
      ) {
        const fallback = createInitialStudioState();
        return {
          activeVersionId:
            typeof parsed.activeVersionId === 'string' &&
            parsed.versions.some((v) => v.id === parsed.activeVersionId)
              ? parsed.activeVersionId
              : parsed.versions[0].id,
          versions: parsed.versions.slice(0, 40),
          github: {
            ...fallback.github,
            ...parsed.github,
            tokenConfigured: Boolean(resolveGitHubToken()),
            tokenMasked: maskToken(resolveGitHubToken()),
          },
          fleetPolicy: {
            ...fallback.fleetPolicy,
            ...(parsed.fleetPolicy ?? {}),
          },
          recentCommits: Array.isArray(parsed.recentCommits)
            ? parsed.recentCommits.slice(0, 30)
            : fallback.recentCommits,
          deployments: Array.isArray(parsed.deployments)
            ? parsed.deployments.slice(0, 60)
            : fallback.deployments,
          vpsBlueprints: parsed.vpsBlueprints.slice(0, 80).map((b) => ({
            ...b,
            updateChannel: b.updateChannel ?? (b.role === 'suporte' ? 'canary' : 'estavel'),
            autoUpdateEnabled: b.autoUpdateEnabled !== false,
            maintenanceWindow: b.maintenanceWindow ?? 'imediato',
            telemetry: {
              ...b.telemetry,
              otaStatus: b.telemetry?.otaStatus ?? 'atualizado',
            },
          })),
          affiliateLicenses: parsed.affiliateLicenses.slice(0, 80),
          installerChannel: parsed.installerChannel
            ? {
                ...createDefaultInstallerChannelConfig(),
                ...parsed.installerChannel,
              }
            : createDefaultInstallerChannelConfig(),
        };
      }
    }
  } catch {
    // fallback to seed state
  }
  const initial = createInitialStudioState();
  const tok = resolveGitHubToken();
  initial.github.tokenConfigured = Boolean(tok);
  initial.github.tokenMasked = maskToken(tok);
  return initial;
}

function resolveGitHubToken(): string | null {
  const fromVault = getTenantKeySecret(GITHUB_VAULT_KEY);
  if (fromVault) return fromVault;
  const fromEnv = process.env.GITHUB_TOKEN?.trim();
  return fromEnv || null;
}

export function getGitHubTokenForInternalSync(): string | null {
  return resolveGitHubToken();
}

function maskToken(token: string | null): string {
  if (!token) return '';
  if (token.length <= 8) return '••••••';
  return `${token.slice(0, 4)}••••${token.slice(-4)}`;
}

const studioState: SuperAdminStudioState = loadStudioState();

let saveTimer: ReturnType<typeof setTimeout> | null = null;

function schedulePersistStudio(): void {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(STUDIO_FILE, JSON.stringify(studioState, null, 2), 'utf8');
    } catch {
      // ignore write errors in restricted environments
    }
  }, 400);
}

export function getStudioState(): SuperAdminStudioState {
  const tok = resolveGitHubToken();
  studioState.github.tokenConfigured = Boolean(tok);
  studioState.github.tokenMasked = maskToken(tok);
  return studioState;
}

export function getStudioOverview(): StudioTelemetryOverview {
  return computeStudioTelemetryOverview(studioState);
}

export function getPublishedSitePayload(): {
  versionId: string;
  versionTag: string;
  versionName: string;
  publishedAt: string;
  content: SiteContentSpec;
} {
  const active =
    studioState.versions.find((v) => v.id === studioState.activeVersionId) ??
    studioState.versions[0];
  return {
    versionId: active?.id ?? 'default',
    versionTag: active?.versionTag ?? 'v1.0.0',
    versionName: active?.name ?? 'Produção',
    publishedAt: active?.publishedAt ?? active?.createdAt ?? new Date().toISOString(),
    content: active?.content ?? DEFAULT_SITE_CONTENT,
  };
}

export function saveOrCreateSiteVersion(input: {
  id?: string;
  versionTag: string;
  name: string;
  notes?: string;
  commitSha?: string;
  content: unknown;
  publishNow?: boolean;
}): { valid: true; version: SiteVersionRecord } | { valid: false; error: string } {
  const versionTag = String(input.versionTag || '')
    .trim()
    .slice(0, 36);
  const name = String(input.name || '')
    .trim()
    .slice(0, 80);
  if (versionTag.length < 2) {
    return { valid: false, error: 'Informe uma tag de versão (ex: v1.2.0).' };
  }
  if (name.length < 3) {
    return { valid: false, error: 'Informe um nome descritivo para a versão do site.' };
  }

  const existing = input.id
    ? studioState.versions.find((v) => v.id === input.id)
    : undefined;
  const check = validateSiteContentSpec(input.content, existing?.content ?? DEFAULT_SITE_CONTENT);
  if (!check.valid) return check;

  const nowIso = new Date().toISOString();
  const cleanCommit =
    typeof input.commitSha === 'string' && /^[a-f0-9]{7,40}$/i.test(input.commitSha.trim())
      ? input.commitSha.trim().toLowerCase()
      : existing?.commitSha;

  let record: SiteVersionRecord;
  if (existing) {
    existing.versionTag = versionTag;
    existing.name = name;
    existing.notes = String(input.notes ?? existing.notes ?? '').trim().slice(0, 240);
    existing.commitSha = cleanCommit;
    existing.content = check.content;
    record = existing;
  } else {
    record = {
      id: `ver-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      versionTag,
      name,
      notes: String(input.notes ?? '').trim().slice(0, 240),
      status: 'draft',
      commitSha: cleanCommit,
      createdAt: nowIso,
      content: check.content,
    };
    studioState.versions.unshift(record);
    if (studioState.versions.length > 40) {
      studioState.versions = studioState.versions.slice(0, 40);
    }
  }

  if (input.publishNow) {
    activateSiteVersion(record.id);
  } else {
    schedulePersistStudio();
  }

  return { valid: true, version: record };
}

export function activateSiteVersion(
  versionId: string,
): { ok: true; version: SiteVersionRecord } | { ok: false; error: string } {
  const target = studioState.versions.find((v) => v.id === versionId);
  if (!target) {
    return { ok: false, error: 'Versão do site não encontrada.' };
  }
  const nowIso = new Date().toISOString();
  for (const v of studioState.versions) {
    if (v.id === target.id) {
      v.status = 'published';
      v.publishedAt = nowIso;
    } else if (v.status === 'published') {
      v.status = 'archived';
    }
  }
  studioState.activeVersionId = target.id;
  studioState.github.activeVersionTag = target.versionTag;
  if (target.commitSha) {
    studioState.github.activeCommitSha = target.commitSha;
  }
  schedulePersistStudio();
  return { ok: true, version: target };
}

export function deleteSiteVersion(
  versionId: string,
): { ok: true } | { ok: false; error: string } {
  if (versionId === studioState.activeVersionId) {
    return { ok: false, error: 'Não é possível excluir a versão atualmente publicada no site.' };
  }
  const idx = studioState.versions.findIndex((v) => v.id === versionId);
  if (idx === -1) {
    return { ok: false, error: 'Versão não encontrada.' };
  }
  studioState.versions.splice(idx, 1);
  schedulePersistStudio();
  return { ok: true };
}

export function updateGitHubDeployConfig(raw: {
  repoOwner?: string;
  repoName?: string;
  defaultBranch?: string;
  deployTargetUrl?: string;
  deployWebhookUrl?: string;
  autoTelemetryPing?: boolean;
  githubToken?: string;
  clearGithubToken?: boolean;
}): { valid: true; config: SuperAdminStudioState['github'] } | { valid: false; error: string } {
  const check = validateGitHubConfigInput(raw, studioState.github);
  if (!check.valid) return check;

  if (raw.clearGithubToken) {
    deleteTenantKeySecret(GITHUB_VAULT_KEY);
  } else if (typeof raw.githubToken === 'string' && raw.githubToken.trim().length >= 10) {
    storeTenantKeySecret(GITHUB_VAULT_KEY, raw.githubToken.trim());
  }

  const tok = resolveGitHubToken();
  studioState.github = {
    ...studioState.github,
    ...check.patch,
    tokenConfigured: Boolean(tok),
    tokenMasked: maskToken(tok),
  };
  schedulePersistStudio();
  return { valid: true, config: studioState.github };
}

export function getPublicInstallerChannelPayload(): ResolvedInstallerChannelPayload {
  const channel = studioState.installerChannel ?? createDefaultInstallerChannelConfig();
  return resolveInstallerChannelTarget(channel, {
    repoOwner: studioState.github.repoOwner,
    repoName: studioState.github.repoName,
    defaultBranch: studioState.github.defaultBranch,
  });
}

export function updateInstallerChannelConfig(
  raw: InstallerChannelInput,
  actor = 'Super Admin',
):
  | {
      valid: true;
      channel: InstallerChannelConfig;
      resolved: ResolvedInstallerChannelPayload;
    }
  | { valid: false; error: string } {
  const current = studioState.installerChannel ?? createDefaultInstallerChannelConfig();
  const check = validateInstallerChannelInput(raw, current, actor);
  if (!check.valid) return check;
  studioState.installerChannel = check.next;
  schedulePersistStudio();
  return {
    valid: true,
    channel: check.next,
    resolved: getPublicInstallerChannelPayload(),
  };
}

export async function syncGitHubCommitsFromApi(): Promise<
  | { ok: true; commits: GitHubCommitSummary[]; syncedAt: string }
  | { ok: false; error: string; statusCode: number }
> {
  const { repoOwner, repoName, defaultBranch } = studioState.github;
  if (!repoOwner || !repoName) {
    return {
      ok: false,
      error: 'Informe a organização/usuário e o nome do repositório GitHub antes de sincronizar.',
      statusCode: 400,
    };
  }
  // Strictly allowlisted GitHub API endpoint (zero SSRF surface)
  const url = `https://api.github.com/repos/${encodeURIComponent(repoOwner)}/${encodeURIComponent(
    repoName,
  )}/commits?sha=${encodeURIComponent(defaultBranch)}&per_page=15`;

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'ZapSaaSPro-SuperAdmin-Studio',
  };
  const token = resolveGitHubToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const resp = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) {
      const hint =
        resp.status === 404
          ? 'Repositório não encontrado ou privado (adicione um GitHub Token no cofre se for privado).'
          : resp.status === 401 || resp.status === 403
            ? 'Acesso negado ou limite da API GitHub atingido. Cadastre um Personal Access Token.'
            : `GitHub respondeu HTTP ${resp.status}.`;
      return { ok: false, error: hint, statusCode: resp.status === 404 ? 404 : 502 };
    }
    const rawList = (await resp.json()) as Array<{
      sha?: string;
      html_url?: string;
      commit?: {
        message?: string;
        author?: { name?: string; date?: string };
      };
    }>;
    if (!Array.isArray(rawList)) {
      return { ok: false, error: 'Resposta inesperada da API do GitHub.', statusCode: 502 };
    }
    const commits: GitHubCommitSummary[] = rawList
      .filter((c) => typeof c?.sha === 'string' && c.sha.length >= 7)
      .slice(0, 20)
      .map((c) => {
        const sha = String(c.sha);
        const fullMsg = String(c.commit?.message ?? 'Commit sem mensagem').split('\n')[0] ?? '';
        return {
          sha,
          shortSha: sha.slice(0, 7),
          message: fullMsg.trim().slice(0, 140),
          authorName: String(c.commit?.author?.name ?? 'GitHub').slice(0, 60),
          committedAt: String(c.commit?.author?.date ?? new Date().toISOString()),
          htmlUrl:
            typeof c.html_url === 'string' && c.html_url.startsWith('https://github.com/')
              ? c.html_url
              : `https://github.com/${repoOwner}/${repoName}/commit/${sha}`,
          branch: defaultBranch,
        };
      });

    const syncedAt = new Date().toISOString();
    studioState.recentCommits = commits;
    studioState.github.lastSyncedAt = syncedAt;
    schedulePersistStudio();
    return { ok: true, commits, syncedAt };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Falha ao conectar na API do GitHub: ${err.message}`
          : 'Erro de rede ao consultar commits no GitHub.',
      statusCode: 502,
    };
  }
}

export async function triggerGitHubCommitDeploy(
  raw: unknown,
  triggeredBy: string,
): Promise<{ ok: true; deployment: DeploymentRecord } | { ok: false; error: string }> {
  const check = validateDeployInput(raw);
  if (!check.valid) return { ok: false, error: check.error };

  const startedAt = Date.now();
  const { commitSha, commitMessage, branch, environment, siteVersionId } = check.data;

  let linkedVersion: SiteVersionRecord | undefined;
  if (siteVersionId) {
    const activated = activateSiteVersion(siteVersionId);
    if (activated.ok) {
      linkedVersion = activated.version;
    }
  } else {
    linkedVersion = studioState.versions.find((v) => v.id === studioState.activeVersionId);
  }

  let webhookDispatched = false;
  let webhookMessage = 'Commit fixado no Super Admin e pronto para atualização das instâncias.';
  let deployStatus: DeploymentRecord['status'] = 'sucesso';

  if (studioState.github.deployWebhookUrl) {
    try {
      const safeWebhookUrl = await assertPublicHttpsEndpoint(studioState.github.deployWebhookUrl, {
        label: 'Webhook de deploy',
      });
      const resp = await fetch(safeWebhookUrl.toString(), {
        method: 'POST',
        redirect: 'manual',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'ZapSaaSPro-Deploy-Orchestrator',
        },
        body: JSON.stringify({
          event: 'zapsaaspro.deploy.commit',
          commitSha,
          branch,
          environment,
          siteVersionTag: linkedVersion?.versionTag ?? studioState.github.activeVersionTag,
          triggeredBy,
          timestamp: new Date().toISOString(),
        }),
        signal: AbortSignal.timeout(8000),
      });
      webhookDispatched = true;
      if (resp.status >= 300 && resp.status < 400) {
        deployStatus = 'falha';
        webhookMessage = `Webhook de deploy bloqueado por redirecionamento não permitido (HTTP ${resp.status}).`;
      } else if (resp.ok) {
        webhookMessage = `Webhook de deploy disparado com sucesso (HTTP ${resp.status}).`;
      } else {
        deployStatus = 'falha';
        webhookMessage = `Webhook de deploy retornou HTTP ${resp.status}.`;
      }
    } catch (err) {
      webhookDispatched = true;
      deployStatus = 'falha';
      webhookMessage =
        err instanceof Error
          ? `Erro ao chamar webhook de deploy: ${err.message}`
          : 'Erro ao disparar webhook de deploy.';
    }
  }

  if (deployStatus === 'sucesso' && environment === 'producao') {
    studioState.github.activeCommitSha = commitSha;
    if (linkedVersion) {
      studioState.github.activeVersionTag = linkedVersion.versionTag;
      linkedVersion.commitSha = commitSha;
    }
    // Automatically propagate production deploy to VPS Fleet OTA Pipeline when enabled
    if (studioState.fleetPolicy.autoRolloutEnabled) {
      const nextTag = linkedVersion?.versionTag ?? studioState.github.activeVersionTag;
      studioState.fleetPolicy.targetCommitSha = commitSha;
      studioState.fleetPolicy.targetVersionTag = nextTag;
      studioState.fleetPolicy.targetBranch = branch;
      studioState.fleetPolicy.releaseNotes = commitMessage;
      studioState.fleetPolicy.lastRolloutAt = new Date().toISOString();
      studioState.fleetPolicy.waveStatus = studioState.fleetPolicy.canaryFirstEnabled
        ? 'canary_em_andamento'
        : 'promovido_frota';
      for (const node of studioState.vpsBlueprints) {
        if (node.autoUpdateEnabled && node.updateChannel !== 'congelada') {
          if (!commitSha.startsWith((node.telemetry.runningCommitSha || '').slice(0, 7))) {
            node.telemetry.otaStatus = 'atualizacao_pendente';
          }
        }
      }
    }
  }

  // Ensure commit exists in recentCommits list for quick future rollbacks
  if (!studioState.recentCommits.some((c) => c.sha.startsWith(commitSha.slice(0, 7)))) {
    studioState.recentCommits.unshift({
      sha: commitSha,
      shortSha: commitSha.slice(0, 7),
      message: commitMessage,
      authorName: triggeredBy,
      committedAt: new Date().toISOString(),
      htmlUrl:
        studioState.github.repoOwner && studioState.github.repoName
          ? `https://github.com/${studioState.github.repoOwner}/${studioState.github.repoName}/commit/${commitSha}`
          : '',
      branch,
    });
  }

  const deployment: DeploymentRecord = {
    id: `dep-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
    commitSha,
    shortSha: commitSha.slice(0, 7),
    commitMessage,
    branch,
    environment,
    siteVersionId: linkedVersion?.id,
    siteVersionTag: linkedVersion?.versionTag ?? studioState.github.activeVersionTag,
    status: deployStatus,
    triggeredBy,
    webhookDispatched,
    webhookMessage,
    createdAt: new Date().toISOString(),
    durationMs: Math.max(120, Date.now() - startedAt),
  };

  studioState.deployments.unshift(deployment);
  if (studioState.deployments.length > 60) {
    studioState.deployments.length = 60;
  }
  schedulePersistStudio();
  return { ok: true, deployment };
}

export function createVpsBlueprint(raw: unknown):
  | { valid: true; blueprint: VpsBlueprintRecord }
  | { valid: false; error: string } {
  const check = validateVpsBlueprintInput(raw);
  if (!check.valid) return check;

  const activeVersion = studioState.versions.find((v) => v.id === studioState.activeVersionId);
  const blueprint: VpsBlueprintRecord = {
    id: `vps-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
    ...check.data,
    nodeToken: `ntok_${crypto.randomBytes(16).toString('hex')}`,
    createdAt: new Date().toISOString(),
    telemetry: {
      status: 'aguardando_setup',
      cpuPercent: 0,
      ramPercent: 0,
      diskPercent: 0,
      latencyMs: 0,
      uptimeHours: 0,
      activeWhatsappSessions: 0,
      runningCommitSha:
        (check.data.pinnedCommitSha || studioState.github.activeCommitSha || 'main').slice(0, 7),
      runningVersionTag: activeVersion?.versionTag ?? studioState.github.activeVersionTag,
      otaStatus: check.data.updateChannel === 'congelada' ? 'pausado' : 'atualizado',
    },
  };

  studioState.vpsBlueprints.unshift(blueprint);
  if (studioState.vpsBlueprints.length > 80) {
    studioState.vpsBlueprints.length = 80;
  }
  schedulePersistStudio();
  return { valid: true, blueprint };
}

export function deleteVpsBlueprint(id: string): boolean {
  const idx = studioState.vpsBlueprints.findIndex((b) => b.id === id);
  if (idx === -1) return false;
  studioState.vpsBlueprints.splice(idx, 1);
  schedulePersistStudio();
  return true;
}

export function getVpsBlueprintById(id: string): VpsBlueprintRecord | null {
  return studioState.vpsBlueprints.find((b) => b.id === id) ?? null;
}

function safeTokenMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function ingestVpsTelemetryHeartbeat(input: {
  blueprintId: string;
  nodeToken?: string;
  bypassTokenForAdmin?: boolean;
  cpuPercent?: number;
  ramPercent?: number;
  diskPercent?: number;
  latencyMs?: number;
  uptimeHours?: number;
  activeWhatsappSessions?: number;
  runningCommitSha?: string;
  runningVersionTag?: string;
  otaStatus?: VpsOtaStatus;
  lastOtaError?: string;
}): { ok: true; blueprint: VpsBlueprintRecord } | { ok: false; error: string; statusCode: number } {
  const blueprint = studioState.vpsBlueprints.find((b) => b.id === input.blueprintId);
  if (!blueprint) {
    return { ok: false, error: 'Nó VPS não encontrado.', statusCode: 404 };
  }
  if (!input.bypassTokenForAdmin) {
    if (!input.nodeToken || !safeTokenMatch(input.nodeToken, blueprint.nodeToken)) {
      return { ok: false, error: 'Token de telemetria VPS inválido.', statusCode: 401 };
    }
  }

  const clamp = (n: unknown, min: number, max: number, fb: number) => {
    const v = Number(n);
    return Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : fb;
  };

  const cpu = clamp(input.cpuPercent, 0, 100, blueprint.telemetry.cpuPercent || 19);
  const ram = clamp(input.ramPercent, 0, 100, blueprint.telemetry.ramPercent || 42);
  const disk = clamp(input.diskPercent, 0, 100, blueprint.telemetry.diskPercent || 28);
  const latency = clamp(input.latencyMs, 1, 15000, blueprint.telemetry.latencyMs || 44);
  const uptime = clamp(input.uptimeHours, 0, 100000, blueprint.telemetry.uptimeHours + 1);
  const sessions = clamp(
    input.activeWhatsappSessions,
    0,
    500,
    blueprint.telemetry.activeWhatsappSessions || 1,
  );

  const validOtaStatuses = new Set<VpsOtaStatus>([
    'atualizado',
    'atualizacao_pendente',
    'atualizando',
    'rollback_automatico',
    'erro',
    'pausado',
  ]);
  const runningSha =
    typeof input.runningCommitSha === 'string' && input.runningCommitSha.trim()
      ? input.runningCommitSha.trim().slice(0, 12)
      : blueprint.telemetry.runningCommitSha;
  const targetShort = (studioState.fleetPolicy.targetCommitSha || '').slice(0, 7).toLowerCase();
  const nextOtaStatus: VpsOtaStatus =
    input.otaStatus && validOtaStatuses.has(input.otaStatus)
      ? input.otaStatus
      : targetShort && runningSha.toLowerCase().startsWith(targetShort)
        ? 'atualizado'
        : blueprint.telemetry.otaStatus;
  const cleanOtaErr =
    typeof input.lastOtaError === 'string'
      ? input.lastOtaError.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, 220)
      : nextOtaStatus === 'atualizado'
        ? undefined
        : blueprint.telemetry.lastOtaError;
  const nowIso = new Date().toISOString();

  blueprint.telemetry = {
    status:
      cpu >= 90 || ram >= 92 || disk >= 92 || nextOtaStatus === 'erro'
        ? 'degradado'
        : 'online',
    cpuPercent: cpu,
    ramPercent: ram,
    diskPercent: disk,
    latencyMs: latency,
    uptimeHours: uptime,
    activeWhatsappSessions: sessions,
    runningCommitSha: runningSha,
    runningVersionTag:
      typeof input.runningVersionTag === 'string' && input.runningVersionTag.trim()
        ? input.runningVersionTag.trim().slice(0, 36)
        : blueprint.telemetry.runningVersionTag,
    otaStatus: nextOtaStatus,
    lastOtaUpdateAt:
      nextOtaStatus === 'atualizado' ? nowIso : blueprint.telemetry.lastOtaUpdateAt,
    lastOtaError: cleanOtaErr || undefined,
    lastHeartbeatAt: nowIso,
  };

  // Auto-guard: if any node rolls back automatically during a wave, pause the rollout immediately!
  if (nextOtaStatus === 'rollback_automatico' || nextOtaStatus === 'erro') {
    studioState.fleetPolicy.waveStatus = 'pausado_erro';
  } else {
    recomputeFleetWaveCompletion();
  }

  schedulePersistStudio();
  return { ok: true, blueprint };
}

function recomputeFleetWaveCompletion(): void {
  const policy = studioState.fleetPolicy;
  if (policy.waveStatus !== 'promovido_frota') return;
  const targetShort = (policy.targetCommitSha || '').slice(0, 7).toLowerCase();
  if (!targetShort) return;
  const managedNodes = studioState.vpsBlueprints.filter(
    (n) => n.autoUpdateEnabled && n.updateChannel !== 'congelada',
  );
  if (
    managedNodes.length > 0 &&
    managedNodes.every(
      (n) =>
        (n.telemetry.runningCommitSha || '').slice(0, 7).toLowerCase() === targetShort &&
        n.telemetry.otaStatus === 'atualizado',
    )
  ) {
    policy.waveStatus = 'concluido';
  }
}

export function getVpsReleaseManifestForNode(
  blueprintId: string,
  nodeToken: string,
  licenseAllowed = true,
):
  | { ok: true; manifest: VpsReleaseManifestResponse }
  | { ok: false; error: string; statusCode: number } {
  const blueprint = studioState.vpsBlueprints.find((b) => b.id === blueprintId);
  if (!blueprint) {
    return { ok: false, error: 'Nó VPS não encontrado.', statusCode: 404 };
  }
  if (!nodeToken || !safeTokenMatch(nodeToken, blueprint.nodeToken)) {
    return { ok: false, error: 'Token de autenticação VPS inválido.', statusCode: 401 };
  }
  const manifest = evaluateVpsReleaseManifest(
    blueprint,
    studioState.fleetPolicy,
    new Date(),
    licenseAllowed,
  );
  return { ok: true, manifest };
}

export function updateFleetUpdatePolicy(patch: {
  autoRolloutEnabled?: boolean;
  canaryFirstEnabled?: boolean;
  autoRollbackOnFailure?: boolean;
  aiOrchestratedRollout?: boolean;
  defaultMaintenanceWindow?: VpsMaintenanceWindow;
  urgentHotfix?: boolean;
}): FleetUpdatePolicy {
  const policy = studioState.fleetPolicy;
  if (typeof patch.autoRolloutEnabled === 'boolean') {
    policy.autoRolloutEnabled = patch.autoRolloutEnabled;
  }
  if (typeof patch.canaryFirstEnabled === 'boolean') {
    policy.canaryFirstEnabled = patch.canaryFirstEnabled;
  }
  if (typeof patch.autoRollbackOnFailure === 'boolean') {
    policy.autoRollbackOnFailure = patch.autoRollbackOnFailure;
  }
  if (typeof patch.aiOrchestratedRollout === 'boolean') {
    policy.aiOrchestratedRollout = patch.aiOrchestratedRollout;
  }
  if (typeof patch.urgentHotfix === 'boolean') {
    policy.urgentHotfix = patch.urgentHotfix;
  }
  if (
    patch.defaultMaintenanceWindow === 'imediato' ||
    patch.defaultMaintenanceWindow === 'madrugada_02_05' ||
    patch.defaultMaintenanceWindow === 'fim_de_semana'
  ) {
    policy.defaultMaintenanceWindow = patch.defaultMaintenanceWindow;
  }
  schedulePersistStudio();
  return policy;
}

export function triggerFleetOtaRollout(input: {
  mode: 'canary_first' | 'promote_all' | 'pause';
  commitSha?: string;
  versionTag?: string;
  branch?: string;
  releaseNotes?: string;
  urgentHotfix?: boolean;
}): { ok: true; policy: FleetUpdatePolicy; affectedNodes: number } | { ok: false; error: string } {
  const policy = studioState.fleetPolicy;
  const nowIso = new Date().toISOString();

  if (input.mode === 'pause') {
    policy.waveStatus = 'pausado_erro';
    schedulePersistStudio();
    return { ok: true, policy, affectedNodes: 0 };
  }

  const nextSha =
    typeof input.commitSha === 'string' && /^[a-f0-9]{7,40}$/i.test(input.commitSha.trim())
      ? input.commitSha.trim().toLowerCase()
      : policy.targetCommitSha || studioState.github.activeCommitSha;

  if (!nextSha || !/^[a-f0-9]{7,40}$/i.test(nextSha)) {
    return { ok: false, error: 'Commit SHA alvo inválido para rollout da frota.' };
  }

  policy.targetCommitSha = nextSha;
  if (typeof input.versionTag === 'string' && input.versionTag.trim()) {
    policy.targetVersionTag = input.versionTag.trim().slice(0, 36);
  }
  if (typeof input.branch === 'string' && input.branch.trim()) {
    policy.targetBranch = sanitizeGitRef(input.branch, 'main');
  }
  if (typeof input.releaseNotes === 'string' && input.releaseNotes.trim()) {
    policy.releaseNotes = input.releaseNotes.trim().slice(0, 220);
  }
  if (typeof input.urgentHotfix === 'boolean') {
    policy.urgentHotfix = input.urgentHotfix;
  }

  policy.autoRolloutEnabled = true;
  policy.lastRolloutAt = nowIso;

  let affectedNodes = 0;
  if (input.mode === 'promote_all') {
    policy.waveStatus = 'promovido_frota';
    policy.lastPromotedAt = nowIso;
    for (const node of studioState.vpsBlueprints) {
      if (!node.autoUpdateEnabled || node.updateChannel === 'congelada') continue;
      if (!nextSha.startsWith((node.telemetry.runningCommitSha || '').slice(0, 7).toLowerCase())) {
        node.telemetry.otaStatus = 'atualizacao_pendente';
        node.telemetry.lastOtaError = undefined;
        affectedNodes += 1;
      }
    }
    recomputeFleetWaveCompletion();
  } else {
    policy.waveStatus = policy.canaryFirstEnabled ? 'canary_em_andamento' : 'promovido_frota';
    for (const node of studioState.vpsBlueprints) {
      if (!node.autoUpdateEnabled || node.updateChannel === 'congelada') continue;
      if (policy.canaryFirstEnabled && node.updateChannel !== 'canary') continue;
      if (!nextSha.startsWith((node.telemetry.runningCommitSha || '').slice(0, 7).toLowerCase())) {
        node.telemetry.otaStatus = 'atualizacao_pendente';
        node.telemetry.lastOtaError = undefined;
        affectedNodes += 1;
      }
    }
  }

  schedulePersistStudio();
  return { ok: true, policy, affectedNodes };
}

export function updateVpsBlueprintOtaSettings(
  id: string,
  patch: {
    updateChannel?: VpsUpdateChannel;
    autoUpdateEnabled?: boolean;
    maintenanceWindow?: VpsMaintenanceWindow;
  },
): VpsBlueprintRecord | null {
  const blueprint = studioState.vpsBlueprints.find((b) => b.id === id);
  if (!blueprint) return null;
  if (
    patch.updateChannel === 'canary' ||
    patch.updateChannel === 'estavel' ||
    patch.updateChannel === 'congelada'
  ) {
    blueprint.updateChannel = patch.updateChannel;
    if (patch.updateChannel === 'congelada') {
      blueprint.autoUpdateEnabled = false;
      blueprint.telemetry.otaStatus = 'pausado';
    } else if (patch.autoUpdateEnabled === undefined) {
      blueprint.autoUpdateEnabled = true;
    }
  }
  if (typeof patch.autoUpdateEnabled === 'boolean') {
    blueprint.autoUpdateEnabled =
      blueprint.updateChannel === 'congelada' ? false : patch.autoUpdateEnabled;
  }
  if (
    patch.maintenanceWindow === 'imediato' ||
    patch.maintenanceWindow === 'madrugada_02_05' ||
    patch.maintenanceWindow === 'fim_de_semana'
  ) {
    blueprint.maintenanceWindow = patch.maintenanceWindow;
  }
  schedulePersistStudio();
  return blueprint;
}

export function simulateVpsOtaPull(
  id: string,
  simulateRollback = false,
):
  | { ok: true; blueprint: VpsBlueprintRecord; applied: boolean; message: string }
  | { ok: false; error: string } {
  const blueprint = studioState.vpsBlueprints.find((b) => b.id === id);
  if (!blueprint) {
    return { ok: false, error: 'Nó VPS não encontrado.' };
  }
  const policy = studioState.fleetPolicy;
  const manifest = evaluateVpsReleaseManifest(blueprint, policy, new Date(), true);

  if (simulateRollback) {
    ingestVpsTelemetryHeartbeat({
      blueprintId: id,
      bypassTokenForAdmin: true,
      runningCommitSha: blueprint.telemetry.runningCommitSha,
      runningVersionTag: blueprint.telemetry.runningVersionTag,
      otaStatus: 'rollback_automatico',
      lastOtaError: 'Simulação: healthcheck falhou após build; versão anterior restaurada automaticamente.',
    });
    return {
      ok: true,
      blueprint,
      applied: false,
      message: `${blueprint.name} executou rollback automático e pausou o rollout global por segurança.`,
    };
  }

  if (!manifest.shouldUpdate) {
    return {
      ok: true,
      blueprint,
      applied: false,
      message: `${blueprint.name}: ${manifest.reason}`,
    };
  }

  ingestVpsTelemetryHeartbeat({
    blueprintId: id,
    bypassTokenForAdmin: true,
    runningCommitSha: manifest.targetCommitSha.slice(0, 7),
    runningVersionTag: manifest.targetVersionTag,
    otaStatus: 'atualizado',
    lastOtaError: '',
  });
  return {
    ok: true,
    blueprint,
    applied: true,
    message: `${blueprint.name} atualizado automaticamente via OTA para ${manifest.targetVersionTag} (${manifest.targetCommitSha.slice(0, 7)}) com healthcheck aprovado!`,
  };
}

export function createAffiliateMasterLicense(input: {
  partnerId: string;
  partnerName: string;
  partnerCode: string;
  maxSubLicenses: number;
  allowedPlans?: PlanId[];
  vpsAllowed?: boolean;
  whiteLabelBrand?: string;
  validityDays?: number;
}): { valid: true; master: AffiliateMasterLicense } | { valid: false; error: string } {
  const partnerName = String(input.partnerName || '').trim().slice(0, 80);
  const partnerCode = String(input.partnerCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
  if (partnerName.length < 2) {
    return { valid: false, error: 'Informe o nome do afiliado/parceiro.' };
  }
  const maxSub = Math.max(1, Math.min(500, Math.round(Number(input.maxSubLicenses) || 10)));
  const validityDays = Math.max(7, Math.min(1095, Math.round(Number(input.validityDays) || 365)));
  const now = Date.now();
  const validPlans: PlanId[] = ['trial', 'starter', 'pro', 'enterprise'];
  const allowedPlans =
    Array.isArray(input.allowedPlans) && input.allowedPlans.length > 0
      ? input.allowedPlans.filter((p) => validPlans.includes(p))
      : (['starter', 'pro'] as PlanId[]);

  const master: AffiliateMasterLicense = {
    id: `aff-master-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
    partnerId: String(input.partnerId || `partner-${sanitizeSlug(partnerName)}`).slice(0, 64),
    partnerName,
    partnerCode: partnerCode || sanitizeSlug(partnerName, 'AFIL').toUpperCase().slice(0, 12),
    masterLicenseKey: generateScopedLicenseKey('MST', partnerCode || partnerName),
    maxSubLicenses: maxSub,
    allowedPlans: allowedPlans.length > 0 ? allowedPlans : ['starter', 'pro'],
    status: 'ativa',
    vpsAllowed: input.vpsAllowed !== false,
    whiteLabelBrand: String(input.whiteLabelBrand || `${partnerName} IA`).trim().slice(0, 60),
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + validityDays * 86400 * 1000).toISOString(),
    subLicenses: [],
  };

  studioState.affiliateLicenses.unshift(master);
  schedulePersistStudio();
  return { valid: true, master };
}

export function updateAffiliateMasterLicense(
  masterId: string,
  patch: {
    status?: AffiliateLicenseStatus;
    maxSubLicenses?: number;
    vpsAllowed?: boolean;
    renewDays?: number;
    cascadeStatusToSubLicenses?: boolean;
  },
): { ok: true; master: AffiliateMasterLicense } | { ok: false; error: string } {
  const master = studioState.affiliateLicenses.find((m) => m.id === masterId);
  if (!master) return { ok: false, error: 'Licença master de afiliado não encontrada.' };

  const validStatuses: AffiliateLicenseStatus[] = ['ativa', 'pausada', 'revogada', 'expirada'];
  if (patch.status && validStatuses.includes(patch.status)) {
    master.status = patch.status;
    if (patch.cascadeStatusToSubLicenses) {
      for (const sub of master.subLicenses) {
        sub.status = patch.status;
      }
    }
  }
  if (patch.maxSubLicenses !== undefined) {
    master.maxSubLicenses = Math.max(
      master.subLicenses.length,
      Math.min(500, Math.round(Number(patch.maxSubLicenses) || master.maxSubLicenses)),
    );
  }
  if (typeof patch.vpsAllowed === 'boolean') {
    master.vpsAllowed = patch.vpsAllowed;
  }
  if (patch.renewDays && Number(patch.renewDays) > 0) {
    const baseMs = Math.max(Date.now(), Date.parse(master.expiresAt) || Date.now());
    master.expiresAt = new Date(baseMs + Math.round(Number(patch.renewDays)) * 86400 * 1000).toISOString();
    if (master.status === 'expirada') master.status = 'ativa';
  }

  schedulePersistStudio();
  return { ok: true, master };
}

export function deleteAffiliateMasterLicense(masterId: string): boolean {
  const idx = studioState.affiliateLicenses.findIndex((m) => m.id === masterId);
  if (idx === -1) return false;
  studioState.affiliateLicenses.splice(idx, 1);
  schedulePersistStudio();
  return true;
}

export function issueAffiliateSubLicense(
  masterId: string,
  input: {
    clientCompanyName: string;
    clientEmail: string;
    planId: PlanId;
    assignedDomain?: string;
    vpsBlueprintId?: string;
    validityDays?: number;
  },
): { valid: true; subLicense: AffiliateSubLicense } | { valid: false; error: string } {
  const master = studioState.affiliateLicenses.find((m) => m.id === masterId);
  if (!master) {
    return { valid: false, error: 'Licença master de afiliado não encontrada.' };
  }
  if (master.status !== 'ativa') {
    return {
      valid: false,
      error: `A licença master de ${master.partnerName} está "${master.status}". Reative-a antes de emitir sub-licenças.`,
    };
  }
  if (master.subLicenses.length >= master.maxSubLicenses) {
    return {
      valid: false,
      error: `Cota atingida (${master.subLicenses.length}/${master.maxSubLicenses} sub-licenças). Aumente a cota do afiliado para emitir novas.`,
    };
  }

  const company = String(input.clientCompanyName || '').trim().slice(0, 80);
  const email = String(input.clientEmail || '').trim().toLowerCase().slice(0, 120);
  if (company.length < 2) {
    return { valid: false, error: 'Informe o nome da empresa cliente da sub-licença.' };
  }
  if (!email.includes('@')) {
    return { valid: false, error: 'Informe um e-mail válido do cliente da sub-licença.' };
  }

  const validPlans: PlanId[] = ['trial', 'starter', 'pro', 'enterprise'];
  const planId: PlanId = validPlans.includes(input.planId) ? input.planId : 'pro';
  const validityDays = Math.max(7, Math.min(365, Math.round(Number(input.validityDays) || 30)));
  const rawDomain = typeof input.assignedDomain === 'string' ? input.assignedDomain.trim() : '';
  const assignedDomain = rawDomain ? sanitizeDomain(rawDomain) : '';
  if (rawDomain && !assignedDomain) {
    return { valid: false, error: 'Domínio atribuído inválido.' };
  }

  const now = Date.now();
  const subLicense: AffiliateSubLicense = {
    id: `sub-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
    masterLicenseId: master.id,
    partnerId: master.partnerId,
    licenseKey: generateScopedLicenseKey('SUB', company),
    clientCompanyName: company,
    clientEmail: email,
    planId,
    status: 'ativa',
    assignedDomain,
    vpsBlueprintId: input.vpsBlueprintId?.trim() || undefined,
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + validityDays * 86400 * 1000).toISOString(),
    activeSessions: 0,
    messagesUsedMonth: 0,
  };

  master.subLicenses.unshift(subLicense);
  schedulePersistStudio();
  return { valid: true, subLicense };
}

export function updateAffiliateSubLicense(
  subId: string,
  patch: {
    status?: AffiliateLicenseStatus;
    planId?: PlanId;
    renewDays?: number;
    assignedDomain?: string;
  },
): { ok: true; subLicense: AffiliateSubLicense } | { ok: false; error: string } {
  for (const master of studioState.affiliateLicenses) {
    const sub = master.subLicenses.find((s) => s.id === subId);
    if (!sub) continue;
    const validStatuses: AffiliateLicenseStatus[] = ['ativa', 'pausada', 'revogada', 'expirada'];
    if (patch.status && validStatuses.includes(patch.status)) {
      sub.status = patch.status;
    }
    const validPlans: PlanId[] = ['trial', 'starter', 'pro', 'enterprise'];
    if (patch.planId && validPlans.includes(patch.planId)) {
      sub.planId = patch.planId;
    }
    if (typeof patch.assignedDomain === 'string') {
      const cleaned = patch.assignedDomain.trim();
      if (!cleaned) {
        sub.assignedDomain = '';
      } else {
        const domain = sanitizeDomain(cleaned);
        if (!domain) return { ok: false, error: 'Domínio atribuído inválido.' };
        sub.assignedDomain = domain;
      }
    }
    if (patch.renewDays && Number(patch.renewDays) > 0) {
      const baseMs = Math.max(Date.now(), Date.parse(sub.expiresAt) || Date.now());
      sub.expiresAt = new Date(
        baseMs + Math.round(Number(patch.renewDays)) * 86400 * 1000,
      ).toISOString();
      if (sub.status === 'expirada') sub.status = 'ativa';
    }
    schedulePersistStudio();
    return { ok: true, subLicense: sub };
  }
  return { ok: false, error: 'Sub-licença não encontrada.' };
}

export function deleteAffiliateSubLicense(subId: string): boolean {
  for (const master of studioState.affiliateLicenses) {
    const idx = master.subLicenses.findIndex((s) => s.id === subId);
    if (idx !== -1) {
      master.subLicenses.splice(idx, 1);
      schedulePersistStudio();
      return true;
    }
  }
  return false;
}
