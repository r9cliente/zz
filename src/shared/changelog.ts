export type ChangelogEntryKind =
  | 'feature'
  | 'fix'
  | 'security'
  | 'infra'
  | 'docs'
  | 'release'
  | 'chore';

export type ChangelogSource = 'github_commit' | 'github_release' | 'git_local' | 'studio' | 'builtin';

export type ChangelogAudience = 'all' | 'superadmin';

export interface ChangelogEntry {
  id: string;
  title: string;
  summary: string;
  kind: ChangelogEntryKind;
  scope?: string;
  source: ChangelogSource;
  audience: ChangelogAudience;
  timestamp: string;
  authorName?: string;
  shortSha?: string;
  versionTag?: string;
  htmlUrl?: string;
}

export interface ChangelogFeedResponse {
  entries: ChangelogEntry[];
  sources: ChangelogSource[];
  liveSource: 'github' | 'git' | 'studio' | 'builtin';
  liveLabel: string;
  repoLabel: string | null;
  syncedAt: string;
  latestId: string | null;
  totalCount: number;
}

export const CHANGELOG_KIND_LABELS: Record<ChangelogEntryKind, string> = {
  feature: 'Novidade',
  fix: 'Correção',
  security: 'Segurança',
  infra: 'Infra',
  docs: 'Docs',
  release: 'Release',
  chore: 'Melhoria',
};

export const CHANGELOG_SOURCE_LABELS: Record<ChangelogSource, string> = {
  github_commit: 'GitHub',
  github_release: 'Release GitHub',
  git_local: 'Git local',
  studio: 'Studio',
  builtin: 'Plataforma',
};

const CONVENTIONAL_RE = /^([a-zA-Z]+)(?:\(([^)]+)\))?(!)?:\s*(.+)$/;

const TYPE_TO_KIND: Record<string, ChangelogEntryKind> = {
  feat: 'feature',
  feature: 'feature',
  fix: 'fix',
  bugfix: 'fix',
  hotfix: 'fix',
  sec: 'security',
  security: 'security',
  perf: 'infra',
  infra: 'infra',
  ci: 'infra',
  build: 'infra',
  ops: 'infra',
  docs: 'docs',
  doc: 'docs',
  release: 'release',
  chore: 'chore',
  refactor: 'chore',
  style: 'chore',
  test: 'chore',
};

function sanitizeText(raw: string, maxLen: number): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function capitalizeFirst(s: string): string {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function isSafeGitHubUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && u.hostname === 'github.com';
  } catch {
    return false;
  }
}

export function parseCommitMessageToChangelog(message: string): {
  title: string;
  summary: string;
  kind: ChangelogEntryKind;
  scope?: string;
} {
  const lines = message
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const firstLine = sanitizeText(lines[0] ?? 'Atualização da plataforma', 160);
  const bodySummary = sanitizeText(lines.slice(1).join(' '), 220);

  const match = CONVENTIONAL_RE.exec(firstLine);
  if (!match) {
    return {
      title: capitalizeFirst(firstLine),
      summary: bodySummary || 'Atualização publicada no repositório do projeto.',
      kind: 'chore',
    };
  }

  const rawType = (match[1] ?? '').toLowerCase();
  const rawScope = match[2] ? sanitizeText(match[2], 32) : undefined;
  const rawDesc = sanitizeText(match[4] ?? firstLine, 140);
  const scopeLower = rawScope?.toLowerCase() ?? '';
  const kind: ChangelogEntryKind =
    scopeLower === 'security' || scopeLower === 'auth'
      ? 'security'
      : scopeLower === 'ci' ||
          scopeLower === 'infra' ||
          scopeLower === 'deploy' ||
          scopeLower === 'ops'
        ? 'infra'
        : TYPE_TO_KIND[rawType] ?? 'chore';

  return {
    title: capitalizeFirst(rawDesc),
    summary: bodySummary || `Commit ${rawType}${rawScope ? `(${rawScope})` : ''} integrado ao fluxo principal.`,
    kind,
    scope: rawScope,
  };
}

export function formatRelativeTimeBr(iso: string, nowMs = Date.now()): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'agora';
  const diffSec = Math.max(0, Math.round((nowMs - ts) / 1000));
  if (diffSec < 45) return 'agora';
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `há ${diffHr} h`;
  const diffDays = Math.round(diffHr / 24);
  if (diffDays === 1) return 'ontem';
  if (diffDays < 30) return `há ${diffDays} dias`;
  return new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

export function filterVisibleChangelogEntries(
  entries: ChangelogEntry[],
  opts: { isSuperAdmin: boolean; filter?: 'all' | 'feature' | 'fix' },
): ChangelogEntry[] {
  const filter = opts.filter ?? 'all';
  return entries.filter((entry) => {
    if (!opts.isSuperAdmin && entry.audience === 'superadmin') return false;
    if (filter === 'feature') {
      return entry.kind === 'feature' || entry.kind === 'release';
    }
    if (filter === 'fix') {
      return entry.kind === 'fix' || entry.kind === 'security';
    }
    return true;
  });
}

export function mergeAndDedupeChangelogEntries(
  groups: ChangelogEntry[][],
  maxItems = 25,
): ChangelogEntry[] {
  const seenKeys = new Set<string>();
  const merged: ChangelogEntry[] = [];

  for (const list of groups) {
    for (const item of list) {
      const dedupeKey = item.shortSha
        ? `sha:${item.shortSha.toLowerCase()}`
        : `id:${item.id.toLowerCase()}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);
      merged.push(item);
    }
  }

  return merged
    .sort((a, b) => {
      const ta = Date.parse(a.timestamp);
      const tb = Date.parse(b.timestamp);
      const va = Number.isFinite(ta) ? ta : 0;
      const vb = Number.isFinite(tb) ? tb : 0;
      return vb - va;
    })
    .slice(0, maxItems);
}

export function isPlaceholderGitHubRepo(owner: string, repo: string): boolean {
  const o = owner.trim().toLowerCase();
  const r = repo.trim().toLowerCase();
  if (!o || !r) return true;
  return o === 'zapsaaspro' && r === 'zapsaaspro-platform';
}

export const PLACEHOLDER_SEED_SHAS = new Set(['9c4f2a1', 'f4b8e21', '3a7d910']);

export const BUILTIN_PLATFORM_CHANGELOG: ChangelogEntry[] = [
  {
    id: 'builtin-support-desk-workspace',
    title: 'Bancada de Atendimento em /suporte',
    summary:
      'Fila de chamados com contagem regressiva de SLA, status de turno, respostas e notas internas, 6 macros rápidas, abertura de novos tickets e crédito automático de XP ao concluir.',
    kind: 'feature',
    scope: 'suporte',
    source: 'builtin',
    audience: 'all',
    timestamp: '2026-12-26T17:20:00.000Z',
    authorName: 'Equipe ZapSaaSPro',
  },
  {
    id: 'builtin-support-program',
    title: 'Programa de Bonificações, Metas e Missões do Suporte',
    summary:
      'Portal dedicado para colaboradores acompanharem faixas de XP, simulador de bônus, ranking e envio de evidências com aprovação no Super Admin.',
    kind: 'feature',
    scope: 'suporte',
    source: 'builtin',
    audience: 'all',
    timestamp: '2026-12-26T16:50:00.000Z',
    authorName: 'Equipe ZapSaaSPro',
  },
  {
    id: 'builtin-scale-1k-1m',
    title: 'Arquitetura de Escala 1K → 1M+ usuários simultâneos',
    summary:
      'Escrita atômica assíncrona coalescida, health check /api/ready, cache imutável de assets, tuning de keep-alive HTTP e gerador de manifestos Cloud Run, Kubernetes e Nginx.',
    kind: 'infra',
    scope: 'escala',
    source: 'builtin',
    audience: 'superadmin',
    timestamp: '2026-12-26T16:15:00.000Z',
    authorName: 'Engenharia',
  },
  {
    id: 'builtin-superadmin-env-stack',
    title: 'Gestão completa de variáveis e stack de dados no Super Admin',
    summary:
      'Configuração centralizada de variáveis de ambiente, cofre seguro e recomendações de banco/cache junto ao Firestore direto pelo painel Super Admin.',
    kind: 'feature',
    scope: 'superadmin',
    source: 'builtin',
    audience: 'superadmin',
    timestamp: '2026-12-26T15:30:00.000Z',
    authorName: 'Engenharia',
  },
  {
    id: 'builtin-github-release-tags',
    title: 'Tags dinâmicas nos Releases do GitHub e correção do GitHub Pages',
    summary:
      'Workflows atualizados para Node.js 22 com versionamento automático sem conflitar na mesma tag v1.0.0 e publicação limpa dos assets no Pages.',
    kind: 'fix',
    scope: 'ci',
    source: 'builtin',
    audience: 'superadmin',
    timestamp: '2026-12-26T14:40:00.000Z',
    authorName: 'Engenharia',
  },
  {
    id: 'builtin-kanban-spring-dnd',
    title: 'Kanban CRM com física spring e drag-and-drop responsivo',
    summary:
      'Transições suaves baseadas em mola e indicadores visuais claros de arraste entre colunas do funil de leads.',
    kind: 'feature',
    scope: 'crm',
    source: 'builtin',
    audience: 'all',
    timestamp: '2026-12-26T13:50:00.000Z',
    authorName: 'Equipe ZapSaaSPro',
  },
  {
    id: 'builtin-step-up-ed25519',
    title: 'Autenticação Step-Up e gerador de chaves Ed25519',
    summary:
      'Proteção extra por código temporário em operações sensíveis e geração instantânea de par de chaves para licenças trial.',
    kind: 'security',
    scope: 'auth',
    source: 'builtin',
    audience: 'superadmin',
    timestamp: '2026-12-26T12:20:00.000Z',
    authorName: 'Segurança',
  },
  {
    id: 'builtin-trial-license-portal',
    title: 'Portal público e gestão de licenças Trial',
    summary:
      'Emissão, validação criptográfica e gestão unificada de períodos de teste com sincronização de frota.',
    kind: 'feature',
    scope: 'licenças',
    source: 'builtin',
    audience: 'all',
    timestamp: '2026-12-26T11:30:00.000Z',
    authorName: 'Equipe ZapSaaSPro',
  },
  {
    id: 'builtin-ai-one-click-training',
    title: 'Treino da IA em 1 clique direto no Dashboard',
    summary:
      'Aprove dúvidas reais recebidas no WhatsApp e atualize a base de conhecimento do agente sem sair do painel.',
    kind: 'feature',
    scope: 'ia',
    source: 'builtin',
    audience: 'all',
    timestamp: '2026-12-25T19:00:00.000Z',
    authorName: 'Equipe ZapSaaSPro',
  },
];
