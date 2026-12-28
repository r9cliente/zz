import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  buildIntegrityManifest,
  detectConsoleLaunchPatterns,
  isTrustedLicenseServerUrl,
  verifyIntegrityManifest,
} from './installerSecurity.js';
import {
  buildStandaloneWindowsExeScript,
  buildWindowsBatchLauncher,
  buildWindowsPowerShellInstaller,
} from './tenantInstaller.js';
import type { TenantRecord } from './tenants.js';

const sampleTenant: TenantRecord = {
  id: 'tenant-sec-1',
  slug: 'loja-segura',
  companyName: 'Loja Segura Teste',
  ownerName: 'Ana Teste',
  ownerEmail: 'ana@lojasegura.com.br',
  ownerPhone: '5511999990000',
  nicheId: 'ecommerce',
  planId: 'pro',
  licenseKey: 'LIC-TEST-9999-ABCD',
  installSerial: 'SER-SAFE-1234-XYZW',
  licenseStatus: 'ativa',
  graceHours: 48,
  createdAt: '2026-01-01T00:00:00.000Z',
  expiresAt: '2027-12-31T23:59:59.000Z',
  telemetry: {
    messagesText: 0,
    audiosProcessed: 0,
    imagesProcessed: 0,
    leadsTotal: 0,
    activeSessions: 0,
    aiRepliesCount: 0,
    avgLatencyMs: 0,
    uptimePercent: 100,
    lastHeartbeatAt: '2026-01-01T00:00:00.000Z',
    agentVersion: '1.0.0',
  },
};

const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);
const HASH_BAD = 'f'.repeat(64);

describe('installerSecurity integrity manifest', () => {
  it('builds sorted deterministic manifest and verifies clean hashes', () => {
    const manifest = buildIntegrityManifest({
      version: 'v2.3.4',
      generatedAt: '2026-12-28T00:00:00.000Z',
      files: [
        { path: 'installer\\windows\\ZapSaaSPro-Tray.ps1', sha256: HASH_B, sizeBytes: 1200 },
        { path: 'dist/index.js', sha256: HASH_A, sizeBytes: 50000 },
      ],
    });
    assert.equal(manifest.version, '2.3.4');
    assert.equal(manifest.fileCount, 2);
    assert.equal(manifest.entries[0]?.path, 'dist/index.js');

    const ok = verifyIntegrityManifest(manifest, {
      'dist/index.js': HASH_A,
      'installer/windows/ZapSaaSPro-Tray.ps1': HASH_B,
    });
    assert.equal(ok.valid, true);
    assert.equal(ok.checkedCount, 2);
  });

  it('detects tampered and missing files cleanly', () => {
    const manifest = buildIntegrityManifest({
      version: '2.3.4',
      files: [
        { path: 'dist/index.js', sha256: HASH_A, sizeBytes: 100 },
        { path: 'installer/windows/ZapSaaSPro-Tray.ps1', sha256: HASH_B, sizeBytes: 200 },
      ],
    });
    const res = verifyIntegrityManifest(manifest, {
      'dist/index.js': HASH_BAD,
    });
    assert.equal(res.valid, false);
    assert.deepEqual(res.tamperedFiles, ['dist/index.js']);
    assert.deepEqual(res.missingFiles, ['installer/windows/ZapSaaSPro-Tray.ps1']);
  });
});

describe('isTrustedLicenseServerUrl', () => {
  it('enforces HTTPS for public hosts and allows HTTP only on localhost', () => {
    assert.equal(isTrustedLicenseServerUrl('https://licencas.zapsaaspro.com.br'), true);
    assert.equal(isTrustedLicenseServerUrl('http://localhost:3000'), true);
    assert.equal(isTrustedLicenseServerUrl('http://127.0.0.1:3000'), true);
    assert.equal(isTrustedLicenseServerUrl('http://fake-server.example.com'), false);
    assert.equal(isTrustedLicenseServerUrl('https://user:pass@licencas.example.com'), false);
    assert.equal(isTrustedLicenseServerUrl('javascript:alert(1)'), false);
  });
});

describe('zero black CMD screen guarantee across Windows installer scripts', () => {
  it('ensures generated tenant installers have zero cmd.exe shortcuts, Read-Host, or pause calls', () => {
    const ps1 = buildWindowsPowerShellInstaller(sampleTenant, {
      superAdminUrl: 'https://app.zapsaaspro.com.br',
    });
    const exePs1 = buildStandaloneWindowsExeScript(sampleTenant, {
      superAdminUrl: 'https://app.zapsaaspro.com.br',
    });
    const bat = buildWindowsBatchLauncher(sampleTenant);

    assert.deepEqual(detectConsoleLaunchPatterns(ps1), []);
    assert.deepEqual(detectConsoleLaunchPatterns(exePs1), []);
    assert.deepEqual(detectConsoleLaunchPatterns(bat), []);
    assert.ok(ps1.includes('wscript.exe'));
    assert.ok(exePs1.includes('wscript.exe'));
    assert.ok(exePs1.includes('MessageBox'));
    assert.ok(bat.includes('-WindowStyle Hidden'));
  });

  it('ensures universal Windows installer launchers and GUI scripts contain zero console traps', () => {
    const winDir = path.join(process.cwd(), 'installer', 'windows');
    for (const file of fs.readdirSync(winDir)) {
      if (!/\.(ps1|vbs|iss)$/i.test(file)) continue;
      const content = fs.readFileSync(path.join(winDir, file), 'utf-8');
      assert.deepEqual(
        detectConsoleLaunchPatterns(content),
        [],
        `Unexpected visible console pattern in ${file}`,
      );
    }
  });
});
