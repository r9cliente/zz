import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLicenseNodeScript,
  buildPublicLicenseUrls,
  createDefaultLicenseTunnelConfig,
  evaluateLicenseTunnelSubdomainField,
  isRouteAllowedInLicenseOnlyMode,
  validateLicenseTunnelConfigPatch,
  validateNewCompanyMachineInput,
  validateTunnelSubdomain,
} from './licenseTunnel';

test('validateTunnelSubdomain accepts valid public FQDNs and returns specific friendly errors', () => {
  assert.deepEqual(validateTunnelSubdomain('licencas.minhaempresa.com.br'), {
    valid: true,
    hostname: 'licencas.minhaempresa.com.br',
  });
  assert.deepEqual(validateTunnelSubdomain('https://LICENCAS.Empresa.IO/'), {
    valid: true,
    hostname: 'licencas.empresa.io',
  });

  const localRes = validateTunnelSubdomain('localhost');
  assert.equal(localRes.valid, false);
  if (!localRes.valid) assert.equal(localRes.code, 'local_domain');

  const dotLocal = validateTunnelSubdomain('api.empresa.local');
  assert.equal(dotLocal.valid, false);
  if (!dotLocal.valid) assert.equal(dotLocal.code, 'local_domain');

  const ipRes = validateTunnelSubdomain('192.168.1.50');
  assert.equal(ipRes.valid, false);
  if (!ipRes.valid) assert.equal(ipRes.code, 'ipv4');

  const pathRes = validateTunnelSubdomain('licencas.empresa.com/api');
  assert.equal(pathRes.valid, false);
  if (!pathRes.valid) assert.equal(pathRes.code, 'path_or_query');

  const portRes = validateTunnelSubdomain('licencas.empresa.com:3090');
  assert.equal(portRes.valid, false);
  if (!portRes.valid) {
    assert.equal(portRes.code, 'port_or_ipv6');
    assert.ok(portRes.error.includes(':3090'));
  }

  const wildcardRes = validateTunnelSubdomain('*.empresa.com.br');
  assert.equal(wildcardRes.valid, false);
  if (!wildcardRes.valid) assert.equal(wildcardRes.code, 'wildcard');

  const accentRes = validateTunnelSubdomain('licenças.empresa.com.br');
  assert.equal(accentRes.valid, false);
  if (!accentRes.valid) assert.equal(accentRes.code, 'invalid_chars');

  const dotsRes = validateTunnelSubdomain('licencas..empresa.com.br');
  assert.equal(dotsRes.valid, false);
  if (!dotsRes.valid) assert.equal(dotsRes.code, 'invalid_dots');

  const hyphenRes = validateTunnelSubdomain('-licencas.empresa.com.br');
  assert.equal(hyphenRes.valid, false);
  if (!hyphenRes.valid) assert.equal(hyphenRes.code, 'invalid_hyphen');

  const missingTld = validateTunnelSubdomain('licencas');
  assert.equal(missingTld.valid, false);
  if (!missingTld.valid) assert.equal(missingTld.code, 'missing_tld');

  const numericTld = validateTunnelSubdomain('licencas.empresa.123');
  assert.equal(numericTld.valid, false);
  if (!numericTld.valid) assert.equal(numericTld.code, 'invalid_tld');

  assert.equal(validateTunnelSubdomain('licencas.empresa.com;rm -rf /').valid, false);
});

test('evaluateLicenseTunnelSubdomainField computes real-time states, smart suggestions, and live checks', () => {
  const emptyDisabled = evaluateLicenseTunnelSubdomainField('', {
    enabled: false,
    tunnelAuthMode: 'token',
  });
  assert.equal(emptyDisabled.state, 'empty');

  const emptyEnabled = evaluateLicenseTunnelSubdomainField('', {
    enabled: true,
    tunnelAuthMode: 'token',
  });
  assert.equal(emptyEnabled.state, 'invalid');

  const emptyQuick = evaluateLicenseTunnelSubdomainField('', {
    enabled: true,
    tunnelAuthMode: 'quick_trycloudflare',
  });
  assert.equal(emptyQuick.state, 'empty');

  const invalidLocal = evaluateLicenseTunnelSubdomainField('licencas.empresa.local', {
    enabled: true,
    tunnelAuthMode: 'token',
  });
  assert.equal(invalidLocal.state, 'invalid');
  assert.equal(invalidLocal.suggestedFix, null);

  const portAndPath = evaluateLicenseTunnelSubdomainField(
    'https://licencas.minhaempresa.com.br:3090/health',
    { enabled: true, tunnelAuthMode: 'token' },
  );
  assert.equal(portAndPath.state, 'invalid');
  assert.equal(portAndPath.suggestedFix, 'licencas.minhaempresa.com.br');

  const accented = evaluateLicenseTunnelSubdomainField('licenças.suaempresa.com.br', {
    enabled: true,
    tunnelAuthMode: 'token',
  });
  assert.equal(accented.state, 'invalid');
  assert.equal(accented.suggestedFix, 'licencas.suaempresa.com.br');

  const wildcard = evaluateLicenseTunnelSubdomainField('*.suaempresa.com.br', {
    enabled: true,
    tunnelAuthMode: 'token',
  });
  assert.equal(wildcard.state, 'invalid');
  assert.equal(wildcard.suggestedFix, 'licencas.suaempresa.com.br');

  const apexBr = evaluateLicenseTunnelSubdomainField('suaempresa.com.br', {
    enabled: true,
    tunnelAuthMode: 'token',
  });
  assert.equal(apexBr.state, 'warning');
  assert.equal(apexBr.suggestedFix, 'licencas.suaempresa.com.br');
  assert.ok(apexBr.message?.includes('licencas.suaempresa.com.br'));

  const tryCfWarning = evaluateLicenseTunnelSubdomainField('demo-abc.trycloudflare.com', {
    enabled: true,
    tunnelAuthMode: 'token',
  });
  assert.equal(tryCfWarning.state, 'warning');

  const normalized = evaluateLicenseTunnelSubdomainField('https://LICENCAS.SuaEmpresa.com.br/', {
    enabled: true,
    tunnelAuthMode: 'token',
  });
  assert.equal(normalized.state, 'valid');
  assert.equal(normalized.wasNormalized, true);
  assert.equal(normalized.normalizedHostname, 'licencas.suaempresa.com.br');
  assert.equal(normalized.checks.every((c) => c.passed), true);
});

test('isRouteAllowedInLicenseOnlyMode permits only license verification and health endpoints', () => {
  assert.equal(isRouteAllowedInLicenseOnlyMode('GET', '/api/license-node/health'), true);
  assert.equal(isRouteAllowedInLicenseOnlyMode('GET', '/healthz'), true);
  assert.equal(isRouteAllowedInLicenseOnlyMode('POST', '/api/licenses/validate'), true);
  assert.equal(isRouteAllowedInLicenseOnlyMode('GET', '/api/licenses/audit-summary'), true);
  assert.equal(isRouteAllowedInLicenseOnlyMode('POST', '/api/license-node/heartbeat'), true);

  // Blocked SaaS & admin routes
  assert.equal(isRouteAllowedInLicenseOnlyMode('GET', '/api/state'), false);
  assert.equal(isRouteAllowedInLicenseOnlyMode('GET', '/api/admin/env'), false);
  assert.equal(isRouteAllowedInLicenseOnlyMode('POST', '/api/whatsapp/send'), false);
  assert.equal(isRouteAllowedInLicenseOnlyMode('GET', '/dashboard'), false);
  assert.equal(isRouteAllowedInLicenseOnlyMode('GET', '/'), false);
});

test('validateLicenseTunnelConfigPatch enforces subdomain when enabled in named/token mode', () => {
  const base = createDefaultLicenseTunnelConfig();

  const missingSub = validateLicenseTunnelConfigPatch(base, {
    enabled: true,
    tunnelAuthMode: 'token',
    subdomain: '',
  });
  assert.equal(missingSub.valid, false);

  const okQuick = validateLicenseTunnelConfigPatch(base, {
    enabled: true,
    tunnelAuthMode: 'quick_trycloudflare',
    subdomain: '',
  });
  assert.equal(okQuick.valid, true);

  const okToken = validateLicenseTunnelConfigPatch(base, {
    enabled: true,
    hostMode: 'company_machine',
    tunnelAuthMode: 'token',
    subdomain: 'licencas.acme.com.br',
    localPort: 3095,
  });
  assert.equal(okToken.valid, true);
  if (okToken.valid) {
    assert.equal(okToken.next.subdomain, 'licencas.acme.com.br');
    assert.equal(okToken.next.localPort, 3095);
    assert.deepEqual(buildPublicLicenseUrls(okToken.next.subdomain), {
      validateUrl: 'https://licencas.acme.com.br/api/licenses/validate',
      healthUrl: 'https://licencas.acme.com.br/api/license-node/health',
    });
  }
});

test('buildLicenseNodeScript generates Windows, Linux, Docker, and Cloudflare YAML safely without embedding secrets', () => {
  const base = createDefaultLicenseTunnelConfig();
  const res = validateLicenseTunnelConfigPatch(base, {
    enabled: true,
    subdomain: 'licencas.empresa.com.br',
    tunnelName: 'tunnel-licencas',
    localPort: 3092,
    licenseOnlyMode: true,
    requireNodeToken: true,
  });
  assert.equal(res.valid, true);
  if (!res.valid) return;

  const win = buildLicenseNodeScript(res.next, 'windows_ps1');
  assert.ok(win.content.includes('$env:LICENSE_ONLY_MODE = "true"'));
  assert.ok(win.content.includes('$env:PORT = "3092"'));
  assert.ok(win.content.includes('https://licencas.empresa.com.br'));
  assert.ok(win.content.includes('$env:CLOUDFLARE_TUNNEL_TOKEN'));

  const sh = buildLicenseNodeScript(res.next, 'linux_sh');
  assert.ok(sh.content.includes('export LICENSE_ONLY_MODE="true"'));
  assert.ok(sh.content.includes('export PORT="3092"'));
  assert.ok(sh.content.includes('$CLOUDFLARE_TUNNEL_TOKEN'));

  const yml = buildLicenseNodeScript(res.next, 'cloudflared_yml');
  assert.ok(yml.content.includes('hostname: licencas.empresa.com.br'));
  assert.ok(yml.content.includes('http://127.0.0.1:3092'));
  assert.ok(yml.content.includes('service: http_status:403'));

  const compose = buildLicenseNodeScript(res.next, 'docker_compose');
  assert.ok(compose.content.includes('LICENSE_ONLY_MODE: "true"'));
  assert.ok(compose.content.includes('cloudflare/cloudflared:latest'));
});

test('validateNewCompanyMachineInput validates labels and ports', () => {
  const bad = validateNewCompanyMachineInput({ label: 'A', localPort: 80 });
  assert.equal(bad.valid, false);

  const ok = validateNewCompanyMachineInput({
    label: 'PC-Recepcao-01',
    os: 'windows',
    role: 'primary',
    localPort: 3090,
    notes: 'Ligado horario comercial',
  });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.data.label, 'PC-Recepcao-01');
    assert.equal(ok.data.os, 'windows');
  }
});
