import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BUILTIN_PLATFORM_CHANGELOG,
  filterVisibleChangelogEntries,
  formatRelativeTimeBr,
  isPlaceholderGitHubRepo,
  isSafeGitHubUrl,
  mergeAndDedupeChangelogEntries,
  parseCommitMessageToChangelog,
  type ChangelogEntry,
} from './changelog.js';

test('parseCommitMessageToChangelog maps conventional commits to clean PT-BR kinds and scopes', () => {
  const feat = parseCommitMessageToChangelog('feat(license): add trial license management\nExtra details here');
  assert.equal(feat.kind, 'feature');
  assert.equal(feat.scope, 'license');
  assert.equal(feat.title, 'Add trial license management');
  assert.equal(feat.summary, 'Extra details here');

  const sec = parseCommitMessageToChangelog('feat(auth): add step-up authentication and ed25519 key generator');
  assert.equal(sec.kind, 'security');
  assert.equal(sec.scope, 'auth');

  const ci = parseCommitMessageToChangelog('chore(ci): update GitHub Actions versions and Node.js to v22');
  assert.equal(ci.kind, 'infra');
  assert.equal(ci.scope, 'ci');

  const fix = parseCommitMessageToChangelog('fix: prevent duplicate webhook retry');
  assert.equal(fix.kind, 'fix');
  assert.equal(fix.scope, undefined);
});

test('formatRelativeTimeBr formats seconds, minutes, hours, and days cleanly', () => {
  const now = Date.parse('2026-12-26T18:00:00.000Z');
  assert.equal(formatRelativeTimeBr('2026-12-26T17:59:40.000Z', now), 'agora');
  assert.equal(formatRelativeTimeBr('2026-12-26T17:52:00.000Z', now), 'há 8 min');
  assert.equal(formatRelativeTimeBr('2026-12-26T15:00:00.000Z', now), 'há 3 h');
  assert.equal(formatRelativeTimeBr('2026-12-25T18:00:00.000Z', now), 'ontem');
  assert.equal(formatRelativeTimeBr('2026-12-22T18:00:00.000Z', now), 'há 4 dias');
});

test('mergeAndDedupeChangelogEntries dedupes by shortSha and sorts newest first', () => {
  const a: ChangelogEntry = {
    id: 'gh-1',
    title: 'Primeiro',
    summary: 's1',
    kind: 'feature',
    source: 'github_commit',
    audience: 'all',
    timestamp: '2026-12-26T12:00:00.000Z',
    shortSha: 'abc1234',
  };
  const dup: ChangelogEntry = {
    ...a,
    id: 'studio-1',
    title: 'Duplicado',
    source: 'studio',
  };
  const newer: ChangelogEntry = {
    id: 'gh-2',
    title: 'Mais novo',
    summary: 's2',
    kind: 'fix',
    source: 'github_commit',
    audience: 'all',
    timestamp: '2026-12-26T16:00:00.000Z',
    shortSha: 'def5678',
  };

  const merged = mergeAndDedupeChangelogEntries([[a, newer], [dup]]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0]?.id, 'gh-2');
  assert.equal(merged[1]?.id, 'gh-1');
});

test('filterVisibleChangelogEntries hides superadmin entries from regular users and filters by tab', () => {
  const visibleTenant = filterVisibleChangelogEntries(BUILTIN_PLATFORM_CHANGELOG, {
    isSuperAdmin: false,
  });
  assert.ok(visibleTenant.length > 0);
  assert.ok(visibleTenant.every((e) => e.audience === 'all'));

  const visibleAdmin = filterVisibleChangelogEntries(BUILTIN_PLATFORM_CHANGELOG, {
    isSuperAdmin: true,
  });
  assert.ok(visibleAdmin.length > visibleTenant.length);

  const fixesOnly = filterVisibleChangelogEntries(BUILTIN_PLATFORM_CHANGELOG, {
    isSuperAdmin: true,
    filter: 'fix',
  });
  assert.ok(fixesOnly.every((e) => e.kind === 'fix' || e.kind === 'security'));
});

test('isPlaceholderGitHubRepo and isSafeGitHubUrl guard live GitHub calls', () => {
  assert.equal(isPlaceholderGitHubRepo('zapsaaspro', 'zapsaaspro-platform'), true);
  assert.equal(isPlaceholderGitHubRepo('r9cliente', 'zz'), false);
  assert.equal(isSafeGitHubUrl('https://github.com/r9cliente/zz/commit/4eb6ef5'), true);
  assert.equal(isSafeGitHubUrl('https://evil.example.com/github.com'), false);
  assert.equal(isSafeGitHubUrl('http://github.com/r9cliente/zz'), false);
});
