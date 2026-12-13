import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import {
  SlidingWindowRateLimiter,
  escapePosixDoubleQuotes,
  escapePowerShellDoubleQuotesSafe,
  escapeWindowsBatchTitle,
  resolveSafeMediaPath,
  sanitizeEnvValue,
} from './securityGuards.js';
import {
  buildTenantEnvTemplate,
  buildUnixShellInstaller,
  buildWindowsBatchLauncher,
  buildWindowsPowerShellInstaller,
} from './tenantInstaller.js';
import type { TenantRecord } from './tenants.js';
import { assertPublicHttpsEndpoint } from '../server/networkGuard.js';

test('SlidingWindowRateLimiter enforces limits, calculates retryAfterSec, and expires old windows', () => {
  const limiter = new SlidingWindowRateLimiter({ maxRequests: 3, windowMs: 10_000 });
  const t0 = 1_700_000_000_000;

  assert.equal(limiter.check('10.0.0.1', t0).allowed, true);
  assert.equal(limiter.check('10.0.0.1', t0 + 100).allowed, true);
  assert.equal(limiter.check('10.0.0.1', t0 + 200).allowed, true);

  const blocked = limiter.check('10.0.0.1', t0 + 300);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterSec >= 9 && blocked.retryAfterSec <= 10);

  // Separate client IP still allowed
  assert.equal(limiter.check('10.0.0.2', t0 + 300).allowed, true);

  // Window slides past t0
  assert.equal(limiter.check('10.0.0.1', t0 + 10_001).allowed, true);
  assert.equal(limiter.prune(t0 + 25_000), 2);
  assert.equal(limiter.size, 0);
});

test('resolveSafeMediaPath blocks path traversal, dot segments, separators, and null bytes', () => {
  const mediaDir = path.resolve('/tmp/zapsaaspro-media-test');

  const blockedInputs = [
    '',
    '.',
    '..',
    '../package.json',
    '..\\package.json',
    'sub/file.png',
    'sub\\file.png',
    'img.png\0.jpg',
    '.env',
    'proposal..png',
  ];

  for (const input of blockedInputs) {
    const res = resolveSafeMediaPath(mediaDir, input);
    assert.equal(res.ok, false, `Expected "${input}" to be rejected`);
  }

  const valid = resolveSafeMediaPath(mediaDir, 'proposal-1700000-abc123.png');
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.filePath, path.resolve(mediaDir, 'proposal-1700000-abc123.png'));
  }
});

test('tenantInstaller neutralizes shell, batch, PowerShell, and .env newline injection payloads', () => {
  const maliciousTenant: TenantRecord = {
    id: 'tenant-sec-test',
    slug: 'loja-top',
    companyName: 'Loja "Top" & calc.exe\r\nSUPER_ADMIN_EMAILS=attacker@evil.com $(whoami) `id`',
    ownerName: 'Teste',
    ownerEmail: 'teste@lojatop.com.br',
    ownerPhone: '+55 11 99999-0000',
    nicheId: 'ecommerce',
    planId: 'pro',
    licenseKey: 'ZAP-TEST-2026-SEC1',
    licenseStatus: 'ativa',
    graceHours: 72,
    createdAt: '2026-11-01T12:00:00Z',
    expiresAt: '2026-12-31T12:00:00Z',
    telemetry: {
      messagesText: 10,
      audiosProcessed: 1,
      imagesProcessed: 1,
      leadsTotal: 2,
      activeSessions: 1,
      aiRepliesCount: 8,
      avgLatencyMs: 320,
      uptimePercent: 99.9,
      lastHeartbeatAt: '2026-12-09T12:00:00Z',
      agentVersion: '2.5.0',
    },
    aiKeys: [],
    webhooks: [],
  };

  const envFile = buildTenantEnvTemplate(maliciousTenant, {
    superAdminUrl: 'https://app.zapsaaspro.com.br',
  });
  assert.equal(
    envFile.split('\n').some((line) => line.startsWith('SUPER_ADMIN_EMAILS=')),
    false,
    'Newline injection into .env must be neutralized',
  );

  const batFile = buildWindowsBatchLauncher(maliciousTenant);
  const titleLine = batFile.split('\r\n').find((line) => line.startsWith('title '));
  assert.ok(titleLine, 'Batch title line must exist');
  assert.equal(titleLine.includes('&'), false, 'Batch & operator must be stripped');
  assert.equal(titleLine.includes('|'), false);
  assert.equal(titleLine.includes('`'), false);

  const shFile = buildUnixShellInstaller(maliciousTenant, {
    superAdminUrl: 'https://app.zapsaaspro.com.br',
  });
  const empresaLine = shFile.split('\n').find((line) => line.includes('Empresa :'));
  assert.ok(empresaLine);
  assert.equal(empresaLine.includes('\\$(whoami)'), true);
  assert.equal(empresaLine.includes('\\`id\\`'), true);

  const psFile = buildWindowsPowerShellInstaller(maliciousTenant, {
    superAdminUrl: 'https://app.zapsaaspro.com.br',
  });
  const psCompanyLine = psFile.split('\r\n').find((line) => line.startsWith('$CompanyName'));
  assert.ok(psCompanyLine);
  assert.equal(psCompanyLine.includes('`$'), true);
  assert.equal(psCompanyLine.includes('`"'), true);
  assert.equal(psCompanyLine.includes('\n'), false);

  assert.equal(escapeWindowsBatchTitle('ACME & whoami | del *'), 'ACME  whoami  del *'.replace(/\s+/g, ' '));
  assert.equal(escapePosixDoubleQuotes('a"$`!\nb'), 'a\\"\\$\\`\\! b');
  assert.equal(escapePowerShellDoubleQuotesSafe('a"$`\rb'), 'a`"`$`` b');
  assert.equal(sanitizeEnvValue('foo\nBAR=1'), 'foo BAR=1');
});

test('assertPublicHttpsEndpoint blocks HTTP, private IPs, credentials, and DNS rebinding to loopback/metadata', async () => {
  await assert.rejects(
    () => assertPublicHttpsEndpoint('http://api.example.com/v1'),
    /HTTPS/,
  );
  await assert.rejects(
    () => assertPublicHttpsEndpoint('https://user:pass@api.example.com/v1'),
    /credenciais/,
  );
  await assert.rejects(
    () => assertPublicHttpsEndpoint('https://169.254.169.254/latest/meta-data/'),
    /bloqueada/,
  );
  await assert.rejects(
    () =>
      assertPublicHttpsEndpoint('https://127.0.0.1.nip.io/v1', {
        lookupFn: async () => [{ address: '127.0.0.1' }],
      }),
    /endereço interno ou reservado/,
  );
  await assert.rejects(
    () =>
      assertPublicHttpsEndpoint('https://evil.example.com/v1', {
        allowedHostSuffix: '.supabase.co',
        lookupFn: async () => [{ address: '93.184.216.34' }],
      }),
    /domínio autorizado/,
  );

  const okUrl = await assertPublicHttpsEndpoint('https://myproj.supabase.co', {
    allowedHostSuffix: '.supabase.co',
    lookupFn: async () => [{ address: '104.18.38.10' }],
  });
  assert.equal(okUrl.origin, 'https://myproj.supabase.co');
});
