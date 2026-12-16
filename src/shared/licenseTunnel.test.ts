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

test('validateTunnelSubdomain accepts valid public FQDNs and blocks unsafe/local inputs', () => {
  assert.deepEqual(validateTunnelSubdomain('licencas.minhaempresa.com.br'), {
    valid: true,
    hostname: 'licencas.minhaempresa.com.br',
  });
  assert.deepEqual(validateTunnelSubdomain('https://LICENCAS.Empresa.IO/'), {
    valid: true,
    hostname: 'licencas.empresa.io',
  });
  assert.equal(validateTunnelSubdomain('localhost').valid, false);
  assert.equal(validateTunnelSubdomain('api.empresa.local').valid, false);
  assert.equal(validateTunnelSubdomain('192.168.1.50').valid, false);
  assert.equal(validateTunnelSubdomain('licencas.empresa.com/api').valid, false);
  assert.equal(validateTunnelSubdomain('licencas.empresa.com;rm -rf /').valid, false);
});

test('evaluateLicenseTunnelSubdomainField flags required, invalid, apex warning, normalization, and valid subdomains', () => {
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

  const apexBr = evaluateLicenseTunnelSubdomainField('suaempresa.com.br', {
    enabled: true,
    tunnelAuthMode: 'token',
  });
  assert.equal(apexBr.state, 'warning');
  assert.ok(apexBr.message?.includes('licencas.suaempresa.com.br'));

  const normalized = evaluateLicenseTunnelSubdomainField('https://LICENCAS.SuaEmpresa.com.br/', {
    enabled: true,
    tunnelAuthMode: 'token',
  });
  assert.equal(normalized.state, 'valid');
  assert.equal(normalized.wasNormalized, true);
  assert.equal(normalized.normalizedHostname, 'licencas.suaempresa.com.br');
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
