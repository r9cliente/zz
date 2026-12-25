import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_EXTENDED_SCRIPT_TARGETS,
  buildProviderDeployFile,
  isValidDeployProviderId,
  LICENSE_DEPLOY_PROVIDERS,
} from './licenseDeployProviders';
import { createDefaultLicenseTunnelConfig, validateLicenseTunnelConfigPatch } from './licenseTunnel';

test('all 9 providers expose valid metadata and at least 2 deployable files each', () => {
  assert.equal(LICENSE_DEPLOY_PROVIDERS.length, 9);
  for (const provider of LICENSE_DEPLOY_PROVIDERS) {
    assert.equal(isValidDeployProviderId(provider.id), true);
    assert.ok(provider.files.length >= 2, `${provider.id} must have deploy files`);
    assert.ok(provider.quickSteps.length >= 3, `${provider.id} must include quick setup steps`);
  }
});

test('buildProviderDeployFile generates every target safely with subdomain and LICENSE_ONLY_MODE', () => {
  const base = createDefaultLicenseTunnelConfig();
  const checked = validateLicenseTunnelConfigPatch(base, {
    enabled: true,
    deployProvider: 'cloudflare_workers',
    subdomain: 'licencas.minhaempresa.com.br',
    tunnelName: 'zap-licencas-prod',
    localPort: 3095,
    licenseOnlyMode: true,
    requireNodeToken: true,
    syncSuperAdminUrl: 'https://painel.minhaempresa.com.br',
  });
  assert.equal(checked.valid, true);
  if (!checked.valid) return;

  for (const target of ALL_EXTENDED_SCRIPT_TARGETS) {
    const file = buildProviderDeployFile(checked.next, target);
    assert.ok(file.filename.length > 0, `target ${target} missing filename`);
    assert.ok(file.content.length > 60, `target ${target} content too short`);
    assert.ok(
      !file.content.includes('ibk_'),
      `target ${target} must never embed literal API secrets`,
    );
  }

  const wrangler = buildProviderDeployFile(checked.next, 'cf_worker_wrangler');
  assert.ok(wrangler.content.includes('pattern = "licencas.minhaempresa.com.br"'));
  assert.ok(wrangler.content.includes('custom_domain = true'));

  const vercelJson = buildProviderDeployFile(checked.next, 'vercel_json');
  const parsedVercel = JSON.parse(vercelJson.content) as { rewrites: unknown[] };
  assert.ok(Array.isArray(parsedVercel.rewrites) && parsedVercel.rewrites.length >= 2);

  const netlifyToml = buildProviderDeployFile(checked.next, 'netlify_toml');
  assert.ok(netlifyToml.content.includes('status = 403'));

  const flyToml = buildProviderDeployFile(checked.next, 'fly_toml');
  assert.ok(flyToml.content.includes('auto_stop_machines = "stop"'));
  assert.ok(flyToml.content.includes('min_machines_running = 0'));
  assert.ok(flyToml.content.includes('internal_port = 3095'));

  const cloudRunSh = buildProviderDeployFile(checked.next, 'cloud_run_deploy_sh');
  assert.ok(cloudRunSh.content.includes('--min-instances 0'));
  assert.ok(cloudRunSh.content.includes('licencas.minhaempresa.com.br'));

  const oracleSh = buildProviderDeployFile(checked.next, 'oracle_oci_sh');
  assert.ok(oracleSh.content.includes('zap-license-node.service'));
  assert.ok(oracleSh.content.includes('zap-license-tunnel.service'));

  const awsSam = buildProviderDeployFile(checked.next, 'aws_sam_yaml');
  assert.ok(awsSam.content.includes('AWS::Serverless::Function'));
  assert.ok(awsSam.content.includes('https://painel.minhaempresa.com.br'));
});

test('buildProviderOneClickConnectInfo builds safe 1-click links and never leaks secrets', async () => {
  const { buildProviderOneClickConnectInfo, buildProviderReadmeText } = await import(
    './licenseDeployProviders'
  );
  const base = createDefaultLicenseTunnelConfig();
  const cfg = {
    ...base,
    subdomain: 'licencas.minhaempresa.com.br',
    syncSuperAdminUrl: 'https://painel.minhaempresa.com.br',
    repoUrl: 'https://github.com/r9cliente/zz',
    requireNodeToken: true,
  };

  const vercel = buildProviderOneClickConnectInfo(cfg, 'vercel');
  assert.equal(vercel.easeLevel, 'facil');
  assert.equal(vercel.usesRepoClone, true);
  assert.ok(vercel.primaryActionUrl.startsWith('https://vercel.com/new/clone?'));
  assert.ok(vercel.primaryActionUrl.includes(encodeURIComponent('https://github.com/r9cliente/zz')));
  assert.ok(vercel.envPairs.every((p) => !p.value.includes('ibk_')));

  const netlify = buildProviderOneClickConnectInfo(cfg, 'netlify');
  assert.equal(netlify.usesRepoClone, true);
  assert.ok(netlify.primaryActionUrl.startsWith('https://app.netlify.com/start/deploy?'));

  const unsafeRepo = { ...cfg, repoUrl: 'javascript:alert(1)' };
  const vercelUnsafe = buildProviderOneClickConnectInfo(unsafeRepo, 'vercel');
  assert.equal(vercelUnsafe.usesRepoClone, false);
  assert.equal(vercelUnsafe.primaryActionUrl, 'https://vercel.com/new');

  const readme = buildProviderReadmeText(cfg, 'cloudflare_workers');
  assert.ok(readme.includes('LICENSE_ONLY_MODE=true'));
  assert.ok(readme.includes('licencas.minhaempresa.com.br'));
  assert.ok(readme.includes('COLE_AQUI_O_TOKEN_GERADO_NO_SUPER_ADMIN'));
});

