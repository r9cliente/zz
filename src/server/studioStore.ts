import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_SITE_CONTENT,
  computeStudioTelemetryOverview,
  createInitialStudioState,
  generateScopedLicenseKey,
  sanitizeDomain,
  sanitizeSlug,
  validateDeployInput,
  validateGitHubConfigInput,
  validateSiteContentSpec,
  validateVpsBlueprintInput,
  type AffiliateLicenseStatus,
  type AffiliateMasterLicense,
  type AffiliateSubLicense,
  type DeploymentRecord,
  type GitHubCommitSummary,
  type SiteContentSpec,
  type SiteVersionRecord,
  type StudioTelemetryOverview,
  type SuperAdminStudioState,
  type VpsBlueprintRecord,
} from '../shared/superAdminStudio.js';
import type { PlanId } from '../shared/tenants.js';
import {
  deleteTenantKeySecret,
  getTenantKeySecret,
  storeTenantKeySecret,
} from './keyVault.js';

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
          recentCommits: Array.isArray(parsed.recentCommits)
            ? parsed.recentCommits.slice(0, 30)
            : fallback.recentCommits,
          deployments: Array.isArray(parsed.deployments)
            ? parsed.deployments.slice(0, 60)
            : fallback.deployments,
          vpsBlueprints: parsed.vpsBlueprints.slice(0, 80),
          affiliateLicenses: parsed.affiliateLicenses.slice(0, 80),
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
      const resp = await fetch(studioState.github.deployWebhookUrl, {
        method: 'POST',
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
      if (resp.ok) {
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

  blueprint.telemetry = {
    status: cpu >= 90 || ram >= 92 || disk >= 92 ? 'degradado' : 'online',
    cpuPercent: cpu,
    ramPercent: ram,
    diskPercent: disk,
    latencyMs: latency,
    uptimeHours: uptime,
    activeWhatsappSessions: sessions,
    runningCommitSha:
      typeof input.runningCommitSha === 'string' && input.runningCommitSha.trim()
        ? input.runningCommitSha.trim().slice(0, 12)
        : blueprint.telemetry.runningCommitSha,
    runningVersionTag:
      typeof input.runningVersionTag === 'string' && input.runningVersionTag.trim()
        ? input.runningVersionTag.trim().slice(0, 36)
        : blueprint.telemetry.runningVersionTag,
    lastHeartbeatAt: new Date().toISOString(),
  };

  schedulePersistStudio();
  return { ok: true, blueprint };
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
