import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGitHubReleaseSummary, isValidGitHubSlug } from './githubRelease.js';

test('isValidGitHubSlug accepts valid GitHub owner/repo names and rejects unsafe input', () => {
  assert.equal(isValidGitHubSlug('r9cliente'), true);
  assert.equal(isValidGitHubSlug('zapsaaspro-platform'), true);
  assert.equal(isValidGitHubSlug('my.repo_1'), true);
  assert.equal(isValidGitHubSlug(''), false);
  assert.equal(isValidGitHubSlug('../secret'), false);
  assert.equal(isValidGitHubSlug('bad/slug'), false);
  assert.equal(isValidGitHubSlug('a b'), false);
});

test('buildGitHubReleaseSummary builds permanent latest direct download links', () => {
  const summary = buildGitHubReleaseSummary('minha-org', 'zapsaaspro.git');
  assert.equal(summary.validRepo, true);
  assert.equal(summary.owner, 'minha-org');
  assert.equal(summary.repo, 'zapsaaspro');
  assert.equal(summary.releasesLatestUrl, 'https://github.com/minha-org/zapsaaspro/releases/latest');
  assert.equal(
    summary.actionsUrl,
    'https://github.com/minha-org/zapsaaspro/actions/workflows/build-installer.yml',
  );
  const winExe = summary.assets.find((a) => a.id === 'windows_exe');
  assert.equal(
    winExe?.downloadUrl,
    'https://github.com/minha-org/zapsaaspro/releases/latest/download/ZapSaaSPro-Setup-Windows.exe',
  );
  const linux = summary.assets.find((a) => a.id === 'linux_tar');
  assert.equal(
    linux?.downloadUrl,
    'https://github.com/minha-org/zapsaaspro/releases/latest/download/ZapSaaSPro-Linux.tar.gz',
  );
  assert.equal(summary.assets.length, 5);
});

test('buildGitHubReleaseSummary falls back cleanly when repo slug is invalid', () => {
  const summary = buildGitHubReleaseSummary('bad owner!', '');
  assert.equal(summary.validRepo, false);
  assert.equal(summary.owner, 'SEU-USUARIO');
  assert.equal(summary.repo, 'zapsaaspro');
  assert.ok(summary.assets[0].downloadUrl.includes('/releases/latest/download/'));
});
