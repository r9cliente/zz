import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  BUILTIN_PLATFORM_CHANGELOG,
  PLACEHOLDER_SEED_SHAS,
  filterVisibleChangelogEntries,
  isPlaceholderGitHubRepo,
  isSafeGitHubUrl,
  mergeAndDedupeChangelogEntries,
  parseCommitMessageToChangelog,
  type ChangelogEntry,
  type ChangelogFeedResponse,
  type ChangelogSource,
} from '../shared/changelog.js';
import { getGitHubTokenForInternalSync, getStudioState } from './studioStore.js';

interface CachedChangelogData {
  entries: ChangelogEntry[];
  sources: ChangelogSource[];
  liveSource: 'github' | 'git' | 'studio' | 'builtin';
  liveLabel: string;
  repoLabel: string | null;
  syncedAtMs: number;
  syncedAt: string;
}

const CACHE_TTL_MS = 60_000;
const FORCE_REFRESH_COOLDOWN_MS = 10_000;
const MAX_RETURNED_ENTRIES = 20;

let cache: CachedChangelogData | null = null;
let inflightRefresh: Promise<CachedChangelogData> | null = null;

function resolveRepoConfig(): { owner: string; repo: string; branch: string; isConfigured: boolean } {
  const studioGh = getStudioState().github;
  const envRepo = (process.env.GITHUB_REPO || '').trim();

  if (envRepo && envRepo.includes('/')) {
    const [rawOwner, rawName] = envRepo.split('/');
    const owner = (rawOwner || '').trim();
    const repo = (rawName || '').trim();
    if (owner && repo && !isPlaceholderGitHubRepo(owner, repo)) {
      return {
        owner,
        repo,
        branch: (process.env.GITHUB_BRANCH || studioGh.defaultBranch || 'main').trim(),
        isConfigured: true,
      };
    }
  }

  const owner = (studioGh.repoOwner || '').trim();
  const repo = (studioGh.repoName || '').trim();
  const branch = (studioGh.defaultBranch || 'main').trim();
  return {
    owner,
    repo,
    branch,
    isConfigured: !isPlaceholderGitHubRepo(owner, repo),
  };
}

async function fetchGitHubLiveEntries(
  owner: string,
  repo: string,
  branch: string,
): Promise<ChangelogEntry[]> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'ZapSaaSPro-Changelog-Feed',
  };
  const token = getGitHubTokenForInternalSync();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const encodedOwner = encodeURIComponent(owner);
  const encodedRepo = encodeURIComponent(repo);
  const commitsUrl = `https://api.github.com/repos/${encodedOwner}/${encodedRepo}/commits?sha=${encodeURIComponent(branch)}&per_page=15`;
  const releasesUrl = `https://api.github.com/repos/${encodedOwner}/${encodedRepo}/releases?per_page=5`;

  const [commitsResp, releasesResp] = await Promise.allSettled([
    fetch(commitsUrl, { headers, signal: AbortSignal.timeout(6000) }),
    fetch(releasesUrl, { headers, signal: AbortSignal.timeout(6000) }),
  ]);

  const out: ChangelogEntry[] = [];

  if (commitsResp.status === 'fulfilled' && commitsResp.value.ok) {
    const rawCommits = (await commitsResp.value.json()) as Array<{
      sha?: string;
      html_url?: string;
      commit?: {
        message?: string;
        author?: { name?: string; date?: string };
      };
    }>;
    if (Array.isArray(rawCommits)) {
      for (const c of rawCommits.slice(0, 15)) {
        if (typeof c?.sha !== 'string' || c.sha.length < 7) continue;
        const shortSha = c.sha.slice(0, 7);
        const parsed = parseCommitMessageToChangelog(c.commit?.message || 'Atualização');
        const htmlUrl = isSafeGitHubUrl(c.html_url)
          ? c.html_url
          : `https://github.com/${encodedOwner}/${encodedRepo}/commit/${encodeURIComponent(c.sha)}`;
        out.push({
          id: `gh-commit-${shortSha}`,
          title: parsed.title,
          summary: parsed.summary,
          kind: parsed.kind,
          scope: parsed.scope,
          source: 'github_commit',
          audience: parsed.scope?.toLowerCase() === 'ci' ? 'superadmin' : 'all',
          timestamp: c.commit?.author?.date || new Date().toISOString(),
          authorName: (c.commit?.author?.name || 'GitHub').slice(0, 48),
          shortSha,
          htmlUrl,
        });
      }
    }
  }

  if (releasesResp.status === 'fulfilled' && releasesResp.value.ok) {
    const rawReleases = (await releasesResp.value.json()) as Array<{
      id?: number;
      tag_name?: string;
      name?: string;
      body?: string;
      published_at?: string;
      created_at?: string;
      draft?: boolean;
      html_url?: string;
    }>;
    if (Array.isArray(rawReleases)) {
      for (const rel of rawReleases.slice(0, 5)) {
        if (rel?.draft) continue;
        const tag = typeof rel.tag_name === 'string' ? rel.tag_name.trim() : '';
        if (!tag) continue;
        const bodyClean = (rel.body || '')
          .replace(/[#*`>]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 200);
        out.push({
          id: `gh-release-${rel.id ?? tag}`,
          title: (rel.name || `Release ${tag}`).slice(0, 120),
          summary: bodyClean || `Nova versão ${tag} publicada no GitHub.`,
          kind: 'release',
          scope: tag,
          source: 'github_release',
          audience: 'all',
          timestamp: rel.published_at || rel.created_at || new Date().toISOString(),
          versionTag: tag,
          authorName: 'GitHub Releases',
          htmlUrl: isSafeGitHubUrl(rel.html_url) ? rel.html_url : undefined,
        });
      }
    }
  }

  return out;
}

function readLocalGitEntries(): ChangelogEntry[] {
  const gitDir = path.resolve(process.cwd(), '.git');
  if (!fs.existsSync(gitDir)) return [];

  try {
    const sep = '\x1f';
    const rowSep = '\x1e';
    const raw = execFileSync(
      'git',
      ['log', '-n', '15', `--pretty=format:%H${sep}%h${sep}%aI${sep}%an${sep}%s${rowSep}`],
      {
        cwd: process.cwd(),
        encoding: 'utf8',
        timeout: 2500,
        stdio: ['ignore', 'pipe', 'ignore'],
      },
    );

    const out: ChangelogEntry[] = [];
    for (const row of raw.split(rowSep)) {
      const trimmed = row.trim();
      if (!trimmed) continue;
      const parts = trimmed.split(sep);
      const shortSha = (parts[1] || '').trim();
      const dateIso = (parts[2] || '').trim();
      const author = (parts[3] || '').trim();
      const subject = (parts[4] || '').trim();
      if (!shortSha || !subject) continue;
      const parsed = parseCommitMessageToChangelog(subject);
      out.push({
        id: `git-${shortSha}`,
        title: parsed.title,
        summary: parsed.summary,
        kind: parsed.kind,
        scope: parsed.scope,
        source: 'git_local',
        audience: parsed.scope?.toLowerCase() === 'ci' ? 'superadmin' : 'all',
        timestamp: dateIso || new Date().toISOString(),
        authorName: author.slice(0, 48) || 'Git',
        shortSha,
      });
    }
    return out;
  } catch {
    return [];
  }
}

function readStudioEntries(): ChangelogEntry[] {
  const studio = getStudioState();
  const out: ChangelogEntry[] = [];

  for (const c of studio.recentCommits || []) {
    const shortSha = (c.shortSha || c.sha?.slice(0, 7) || '').trim();
    if (!shortSha || PLACEHOLDER_SEED_SHAS.has(shortSha)) continue;
    const parsed = parseCommitMessageToChangelog(c.message || 'Atualização');
    out.push({
      id: `studio-commit-${shortSha}`,
      title: parsed.title,
      summary: parsed.summary,
      kind: parsed.kind,
      scope: parsed.scope,
      source: 'studio',
      audience: parsed.scope?.toLowerCase() === 'ci' ? 'superadmin' : 'all',
      timestamp: c.committedAt || new Date().toISOString(),
      authorName: (c.authorName || 'Studio').slice(0, 48),
      shortSha,
      htmlUrl: isSafeGitHubUrl(c.htmlUrl) ? c.htmlUrl : undefined,
    });
  }

  for (const v of studio.versions || []) {
    if (v.status !== 'published' || v.id === 'ver-prod-1-0') continue;
    out.push({
      id: `studio-ver-${v.id}`,
      title: `${v.versionTag} · ${v.name}`.slice(0, 120),
      summary: (v.notes || 'Versão publicada no Super Admin Studio.').slice(0, 200),
      kind: 'release',
      scope: v.versionTag,
      source: 'studio',
      audience: 'all',
      timestamp: v.publishedAt || v.createdAt || new Date().toISOString(),
      versionTag: v.versionTag,
      authorName: 'Super Admin Studio',
    });
  }

  return out;
}

async function computeFreshCache(): Promise<CachedChangelogData> {
  const repo = resolveRepoConfig();
  const sources: ChangelogSource[] = [];

  const githubEntries = repo.isConfigured
    ? await fetchGitHubLiveEntries(repo.owner, repo.repo, repo.branch)
    : [];
  if (githubEntries.some((e) => e.source === 'github_commit')) sources.push('github_commit');
  if (githubEntries.some((e) => e.source === 'github_release')) sources.push('github_release');

  const gitLocalEntries = readLocalGitEntries();
  if (gitLocalEntries.length > 0) sources.push('git_local');

  const studioEntries = readStudioEntries();
  if (studioEntries.length > 0) sources.push('studio');

  sources.push('builtin');

  const merged = mergeAndDedupeChangelogEntries(
    [githubEntries, gitLocalEntries, studioEntries, BUILTIN_PLATFORM_CHANGELOG],
    30,
  );

  const hasGitHub = githubEntries.length > 0;
  const hasGitLocal = gitLocalEntries.length > 0;
  const hasStudio = studioEntries.length > 0;

  const liveSource: CachedChangelogData['liveSource'] = hasGitHub
    ? 'github'
    : hasGitLocal
      ? 'git'
      : hasStudio
        ? 'studio'
        : 'builtin';

  const liveLabel =
    liveSource === 'github'
      ? `GitHub ao vivo (${repo.owner}/${repo.repo})`
      : liveSource === 'git'
        ? 'Git local ao vivo'
        : liveSource === 'studio'
          ? 'Sincronizado via Studio'
          : 'Feed da plataforma';

  const syncedAtMs = Date.now();
  return {
    entries: merged,
    sources,
    liveSource,
    liveLabel,
    repoLabel: repo.isConfigured ? `${repo.owner}/${repo.repo}` : null,
    syncedAtMs,
    syncedAt: new Date(syncedAtMs).toISOString(),
  };
}

export async function getChangelogFeed(opts: {
  isSuperAdmin: boolean;
  forceRefresh?: boolean;
  filter?: 'all' | 'feature' | 'fix';
}): Promise<ChangelogFeedResponse> {
  const now = Date.now();
  const expired = !cache || now - cache.syncedAtMs > CACHE_TTL_MS;
  const canForce = !cache || now - cache.syncedAtMs > FORCE_REFRESH_COOLDOWN_MS;
  const shouldFetch = expired || (opts.forceRefresh && canForce);

  if (shouldFetch) {
    if (!inflightRefresh) {
      inflightRefresh = computeFreshCache()
        .then((next) => {
          cache = next;
          return next;
        })
        .finally(() => {
          inflightRefresh = null;
        });
    }
    await inflightRefresh;
  }

  const current = cache ?? {
    entries: BUILTIN_PLATFORM_CHANGELOG,
    sources: ['builtin' as ChangelogSource],
    liveSource: 'builtin' as const,
    liveLabel: 'Feed da plataforma',
    repoLabel: null,
    syncedAtMs: now,
    syncedAt: new Date(now).toISOString(),
  };

  const filtered = filterVisibleChangelogEntries(current.entries, {
    isSuperAdmin: opts.isSuperAdmin,
    filter: opts.filter,
  }).slice(0, MAX_RETURNED_ENTRIES);

  return {
    entries: filtered,
    sources: current.sources,
    liveSource: current.liveSource,
    liveLabel: current.liveLabel,
    repoLabel: current.repoLabel,
    syncedAt: current.syncedAt,
    latestId: filtered[0]?.id ?? null,
    totalCount: filtered.length,
  };
}
