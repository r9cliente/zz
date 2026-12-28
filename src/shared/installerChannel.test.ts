import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildOnlineBootstrapperPs1,
  buildOnlineBootstrapperVbs,
  createDefaultInstallerChannelConfig,
  isTrustedGitHubDownloadUrl,
  resolveInstallerChannelTarget,
  sanitizeBranchName,
  sanitizeReleaseTag,
  validateInstallerChannelInput,
} from './installerChannel.js';
import { detectConsoleLaunchPatterns } from './installerSecurity.js';

describe('installerChannel validation and target resolution', () => {
  it('validates latest_release and pinned_commit configs cleanly', () => {
    const base = createDefaultInstallerChannelConfig('2026-12-28T00:00:00.000Z');

    const latest = validateInstallerChannelInput(
      { mode: 'latest_release', pinnedBranch: 'main' },
      base,
      'Admin',
    );
    assert.equal(latest.valid, true);
    if (latest.valid) {
      assert.equal(latest.next.mode, 'latest_release');
      assert.equal(latest.next.pinnedBranch, 'main');
    }

    const missingSha = validateInstallerChannelInput(
      { mode: 'pinned_commit', pinnedCommitSha: '' },
      base,
    );
    assert.equal(missingSha.valid, false);

    const badSha = validateInstallerChannelInput(
      { mode: 'pinned_commit', pinnedCommitSha: 'not-a-sha;rm -rf /' },
      base,
    );
    assert.equal(badSha.valid, false);

    const pinned = validateInstallerChannelInput(
      {
        mode: 'pinned_commit',
        pinnedCommitSha: '9C4F2A1D8E7B6A5C',
        pinnedBranch: 'release/v2',
        pinnedReleaseTag: 'v2.4.1',
        pinnedLabel: 'Hotfix PIX estável',
      },
      base,
      'R9 Admin',
    );
    assert.equal(pinned.valid, true);
    if (pinned.valid) {
      assert.equal(pinned.next.pinnedCommitSha, '9c4f2a1d8e7b6a5c');
      assert.equal(pinned.next.pinnedReleaseTag, 'v2.4.1');
      assert.equal(pinned.next.updatedBy, 'R9 Admin');
    }
  });

  it('rejects unsafe branch, release tag, and non-GitHub URLs', () => {
    assert.equal(sanitizeBranchName('main'), 'main');
    assert.equal(sanitizeBranchName('release/v2.0'), 'release/v2.0');
    assert.equal(sanitizeBranchName('../etc/passwd'), '');
    assert.equal(sanitizeReleaseTag('v2.4.1'), 'v2.4.1');
    assert.equal(sanitizeReleaseTag('v2..4'), '');
    assert.equal(isTrustedGitHubDownloadUrl('https://github.com/org/repo/releases/latest'), true);
    assert.equal(isTrustedGitHubDownloadUrl('http://github.com/org/repo'), false);
    assert.equal(isTrustedGitHubDownloadUrl('https://evil.example.com/org/repo'), false);
    assert.equal(isTrustedGitHubDownloadUrl('https://user:pass@github.com/org/repo'), false);
  });

  it('resolves exact latest release, pinned commit with tag, and pinned commit archive URLs', () => {
    const repo = { repoOwner: 'zapsaaspro', repoName: 'platform', defaultBranch: 'main' };

    const latestTarget = resolveInstallerChannelTarget(createDefaultInstallerChannelConfig(), repo);
    assert.equal(latestTarget.downloadKind, 'release_exe');
    assert.equal(
      latestTarget.exeUrl,
      'https://github.com/zapsaaspro/platform/releases/latest/download/ZapSaaSPro-Setup-Windows.exe',
    );
    assert.equal(
      latestTarget.checksumsUrl,
      'https://github.com/zapsaaspro/platform/releases/latest/download/SHA256SUMS.txt',
    );

    const pinnedArchive = resolveInstallerChannelTarget(
      {
        ...createDefaultInstallerChannelConfig(),
        mode: 'pinned_commit',
        pinnedCommitSha: 'abcdef1234567890',
        pinnedReleaseTag: '',
      },
      repo,
    );
    assert.equal(pinnedArchive.downloadKind, 'commit_archive');
    assert.equal(
      pinnedArchive.sourceArchiveUrl,
      'https://github.com/zapsaaspro/platform/archive/abcdef1234567890.zip',
    );
    assert.equal(
      pinnedArchive.commitUrl,
      'https://github.com/zapsaaspro/platform/commit/abcdef1234567890',
    );

    const pinnedWithTag = resolveInstallerChannelTarget(
      {
        ...createDefaultInstallerChannelConfig(),
        mode: 'pinned_commit',
        pinnedCommitSha: 'abcdef1234567890',
        pinnedReleaseTag: 'v3.1.0',
        pinnedLabel: 'Estável',
      },
      repo,
    );
    assert.equal(pinnedWithTag.downloadKind, 'release_exe');
    assert.equal(
      pinnedWithTag.exeUrl,
      'https://github.com/zapsaaspro/platform/releases/download/v3.1.0/ZapSaaSPro-Setup-Windows.exe',
    );
  });

  it('generates zero-CMD WinForms bootstrapper with SHA-256 verification and Zip Slip protection', () => {
    const target = resolveInstallerChannelTarget(
      {
        ...createDefaultInstallerChannelConfig(),
        mode: 'pinned_commit',
        pinnedCommitSha: '9c4f2a1d8e7b',
        pinnedLabel: "Teste 'com' aspas",
      },
      { repoOwner: 'zapsaaspro', repoName: 'platform' },
    );
    const ps1 = buildOnlineBootstrapperPs1({
      appBaseUrl: 'https://app.zapsaaspro.com.br',
      target,
    });
    const vbs = buildOnlineBootstrapperVbs();

    assert.deepEqual(detectConsoleLaunchPatterns(ps1), []);
    assert.deepEqual(detectConsoleLaunchPatterns(vbs), []);
    assert.ok(ps1.includes("Teste ''com'' aspas"), 'Single quotes must be escaped for PowerShell');
    assert.ok(ps1.includes('SHA256SUMS.txt'));
    assert.ok(ps1.includes('StartsWith($BaseFull'));
    assert.ok(ps1.includes('Test-TrustedGitHubUrl'));
    assert.ok(ps1.includes('/api/public/installer-channel'));
    assert.equal(/Invoke-Expression|\biex\b/i.test(ps1), false);
    assert.ok(vbs.includes(', 0, False'));
    const stripped = ps1.replace(/"(?:\\.|[^"\\])*"|'(?:''|[^'])*'/g, '""');
    assert.equal(
      /New-Object\s+[A-Za-z0-9_.]+\([^)]*[+-][^)]*,/.test(stripped),
      false,
      'PS1 must not combine arithmetic and commas inside New-Object(...)',
    );
  });
});
