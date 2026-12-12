import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SITE_CONTENT,
  buildCommitDeployCommand,
  buildVpsDockerCompose,
  buildVpsSetupScript,
  computeStudioTelemetryOverview,
  createInitialStudioState,
  evaluateVpsReleaseManifest,
  generateScopedLicenseKey,
  sanitizeDomain,
  sanitizeGitRef,
  validateDeployInput,
  validateGitHubConfigInput,
  validateSiteContentSpec,
  validateVpsBlueprintInput,
} from './superAdminStudio.js';

test('validateSiteContentSpec validates edits and preserves section visibility safely', () => {
  const res = validateSiteContentSpec({
    ...DEFAULT_SITE_CONTENT,
    announcementBannerEnabled: true,
    announcementText: 'Versão 2.0 no ar com deploy automático',
    heroBadgeText: 'WhatsApp IA',
    accentPreset: 'blue',
    sectionVisibility: {
      ...DEFAULT_SITE_CONTENT.sectionVisibility,
      faq: false,
    },
  });
  assert.equal(res.valid, true);
  if (!res.valid) return;
  assert.equal(res.content.announcementBannerEnabled, true);
  assert.equal(res.content.heroBadgeText, 'WhatsApp IA');
  assert.equal(res.content.accentPreset, 'blue');
  assert.equal(res.content.sectionVisibility.faq, false);
  assert.equal(res.content.sectionVisibility.pricing, true);
});

test('validateGitHubConfigInput rejects invalid repo slugs and private/non-HTTPS deploy webhooks', () => {
  const base = createInitialStudioState().github;
  const badOwner = validateGitHubConfigInput({ repoOwner: 'bad owner/../../etc' }, base);
  assert.equal(badOwner.valid, false);

  const badWebhookLocal = validateGitHubConfigInput(
    { deployWebhookUrl: 'https://127.0.0.1/deploy' },
    base,
  );
  assert.equal(badWebhookLocal.valid, false);

  const badWebhookHttp = validateGitHubConfigInput(
    { deployWebhookUrl: 'http://hooks.example.com/deploy' },
    base,
  );
  assert.equal(badWebhookHttp.valid, false);

  const ok = validateGitHubConfigInput(
    {
      repoOwner: 'minha-org',
      repoName: 'meu-saas',
      defaultBranch: 'main',
      deployWebhookUrl: 'https://api.deploy.example.com/hooks/release',
    },
    base,
  );
  assert.equal(ok.valid, true);
});

test('buildVpsSetupScript generates safe single-quoted setup script with telemetry ping and pinned commit', () => {
  const check = validateVpsBlueprintInput({
    name: 'VPS Afiliado Norte',
    role: 'afiliado',
    provider: 'hetzner',
    osImage: 'ubuntu-24.04',
    domain: 'norte.revenda.com.br',
    appPort: 3050,
    enableSsl: true,
    enableFirewall: true,
    telemetryIntervalSec: 60,
    pinnedBranch: 'main',
    pinnedCommitSha: 'abcdef1234567',
  });
  assert.equal(check.valid, true);
  if (!check.valid) return;

  const blueprint = {
    id: 'vps-test-01',
    ...check.data,
    nodeToken: 'ntok_test_123',
    createdAt: new Date().toISOString(),
    telemetry: {
      status: 'aguardando_setup' as const,
      cpuPercent: 0,
      ramPercent: 0,
      diskPercent: 0,
      latencyMs: 0,
      uptimeHours: 0,
      activeWhatsappSessions: 0,
      runningCommitSha: 'abcdef1',
      runningVersionTag: 'v1.0.0',
      otaStatus: 'atualizado' as const,
    },
  };

  const script = buildVpsSetupScript(blueprint, {
    superAdminUrl: 'https://admin.zapsaaspro.com.br',
    githubRepoOwner: 'zapsaaspro',
    githubRepoName: 'zapsaaspro-platform',
  });

  assert.ok(script.includes("git checkout 'abcdef1234567'"));
  assert.ok(script.includes('/api/studio/vps/telemetry'));
  assert.ok(script.includes('/api/studio/vps/release-manifest'));
  assert.ok(script.includes('zsp-ota-updater-'));
  assert.ok(script.includes('rollback_automatico'));
  assert.ok(script.includes('certbot --nginx'));
  assert.ok(script.includes('ufw --force enable'));
  assert.ok(script.includes("NODE_ROLE='afiliado'"));

  const compose = buildVpsDockerCompose(blueprint, 'https://admin.zapsaaspro.com.br');
  assert.ok(compose.includes('3050:3050'));
  assert.ok(compose.includes('INSTANCE_ROLE=afiliado'));
});

test('validateDeployInput, sanitizeDomain, sanitizeGitRef and telemetry overview work accurately', () => {
  assert.equal(sanitizeDomain('https://App.Cliente.COM.BR/teste'), 'app.cliente.com.br');
  assert.equal(sanitizeDomain('not a domain; rm -rf /'), '');
  assert.equal(sanitizeGitRef('main; whoami', 'main'), 'main');
  assert.equal(sanitizeGitRef('release/v2.1', 'main'), 'release/v2.1');

  const badSha = validateDeployInput({ commitSha: 'not-a-sha!', environment: 'producao' });
  assert.equal(badSha.valid, false);

  const okDeploy = validateDeployInput({
    commitSha: '9c4f2a1',
    commitMessage: 'Deploy produção',
    branch: 'main',
    environment: 'producao',
  });
  assert.equal(okDeploy.valid, true);

  const cmd = buildCommitDeployCommand({
    commitSha: '9c4f2a1',
    branch: 'main',
    environment: 'producao',
  });
  assert.ok(cmd.includes("git checkout '9c4f2a1'"));

  const state = createInitialStudioState();
  const overview = computeStudioTelemetryOverview(state);
  assert.equal(overview.totalVersions, 2);
  assert.equal(overview.publishedVersionTag, 'v1.0.0');
  assert.equal(overview.totalVpsNodes, 3);
  assert.equal(overview.onlineVpsNodes, 3);
  assert.equal(overview.canaryVpsNodes, 1);
  assert.equal(overview.outdatedVpsNodes, 1);
  assert.equal(overview.totalMasterLicenses, 2);
  assert.equal(overview.totalSubLicenses, 3);
  assert.equal(overview.activeSubLicenses, 2);
  assert.match(generateScopedLicenseKey('SUB', 'Cliente Teste'), /^ZSP-SUB-[A-Z0-9]+-[A-F0-9]{4}-[A-F0-9]{4}$/);
});

test('evaluateVpsReleaseManifest enforces Canary-first gating, maintenance windows, hotfix override and frozen nodes', () => {
  const state = createInitialStudioState();
  const canaryNode = state.vpsBlueprints.find((n) => n.updateChannel === 'canary')!;
  const stableNode = state.vpsBlueprints.find((n) => n.id === 'vps-node-solar-01')!; // madrugada_02_05
  const newSha = 'aa11bb22cc33dd44ee55ff6677889900aabbccdd';

  // Wave 1: canary_em_andamento -> canary updates, stable waits!
  const wave1Policy = {
    ...state.fleetPolicy,
    targetCommitSha: newSha,
    targetVersionTag: 'v1.2.0',
    waveStatus: 'canary_em_andamento' as const,
    urgentHotfix: false,
  };
  const noonBrt = new Date('2026-12-11T15:00:00Z'); // 12:00 BRT
  const nightBrt = new Date('2026-12-11T06:00:00Z'); // 03:00 BRT

  const mCanary = evaluateVpsReleaseManifest(canaryNode, wave1Policy, noonBrt);
  assert.equal(mCanary.shouldUpdate, true);

  const mStableWaiting = evaluateVpsReleaseManifest(stableNode, wave1Policy, nightBrt);
  assert.equal(mStableWaiting.shouldUpdate, false);

  // Wave 2: promovido_frota -> stable waits outside madrugada window, updates inside madrugada or on urgentHotfix
  const wave2Policy = { ...wave1Policy, waveStatus: 'promovido_frota' as const };
  assert.equal(evaluateVpsReleaseManifest(stableNode, wave2Policy, noonBrt).shouldUpdate, false);
  assert.equal(evaluateVpsReleaseManifest(stableNode, wave2Policy, nightBrt).shouldUpdate, true);
  assert.equal(
    evaluateVpsReleaseManifest(stableNode, { ...wave2Policy, urgentHotfix: true }, noonBrt)
      .shouldUpdate,
    true,
  );

  // Frozen node or suspended license never auto-updates
  const frozenNode = { ...stableNode, updateChannel: 'congelada' as const };
  assert.equal(
    evaluateVpsReleaseManifest(frozenNode, { ...wave2Policy, urgentHotfix: true }, nightBrt)
      .shouldUpdate,
    false,
  );
  assert.equal(
    evaluateVpsReleaseManifest(canaryNode, wave1Policy, noonBrt, false).shouldUpdate,
    false,
  );
});
