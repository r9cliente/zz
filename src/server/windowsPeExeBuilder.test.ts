import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import zlib from 'node:zlib';
import {
  buildCompiledTenantInstallerExe,
  buildObfuscatedPowerShellLoader,
  computePeChecksum,
  deobfuscatePowerShellLoader,
  verifyCompiledExeIntegrity,
} from './windowsPeExeBuilder.js';
import { inspectPeAuthenticodeSignature } from './windowsAuthenticode.js';
import { getZapSaaSProWindowsIconSet } from './windowsIconBuilder.js';
import { generateInstallSerial, resolveTenantInstallSerial, type TenantRecord } from '../shared/tenants.js';
import type { WindowsExeEmbeddedBundle } from './windowsLocalAgentBundle.js';
import { BUNDLED_NODE_EXPECTED_SHA256, BUNDLED_NODE_VERSION } from './windowsNodeRuntimePacker.js';

const sampleTenant: TenantRecord = {
  id: 'tenant-acme-01',
  slug: 'acme-vendas',
  companyName: 'ACME Comércio Digital',
  ownerName: 'Marina Alves',
  ownerEmail: 'marina@acme.com.br',
  ownerPhone: '+55 11 98888-7777',
  nicheId: 'ecommerce',
  planId: 'pro',
  licenseKey: 'ZAP-ACME-2026-PRO9',
  installSerial: 'SER-7K9M-4P2Q-8X5V',
  licenseStatus: 'ativa',
  graceHours: 72,
  createdAt: '2026-11-01T12:00:00Z',
  expiresAt: '2026-12-31T12:00:00Z',
  telemetry: {
    messagesText: 210,
    audiosProcessed: 18,
    imagesProcessed: 11,
    leadsTotal: 34,
    activeSessions: 1,
    aiRepliesCount: 150,
    avgLatencyMs: 390,
    uptimePercent: 99.9,
    lastHeartbeatAt: '2026-12-10T12:00:00Z',
    agentVersion: '3.0.0',
  },
};

test('generateInstallSerial and resolveTenantInstallSerial produce valid SER-XXXX-XXXX-XXXX serials', () => {
  const randomSerial = generateInstallSerial();
  assert.match(randomSerial, /^SER-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);

  const deterministicA = resolveTenantInstallSerial({
    id: 't-1',
    slug: 'demo',
    licenseKey: 'ZAP-1111-2222-3333',
  });
  const deterministicB = resolveTenantInstallSerial({
    id: 't-1',
    slug: 'demo',
    licenseKey: 'ZAP-1111-2222-3333',
  });
  assert.equal(deterministicA, deterministicB);
  assert.match(deterministicA, /^SER-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal(resolveTenantInstallSerial(sampleTenant), 'SER-7K9M-4P2Q-8X5V');
});

test('getZapSaaSProWindowsIconSet builds multi-resolution .ico with 16/32/48 DIBs and 256 PNG', async () => {
  const iconSet = await getZapSaaSProWindowsIconSet();
  assert.equal(iconSet.entries.length, 4);
  assert.deepEqual(
    iconSet.entries.map((e) => e.width),
    [16, 32, 48, 256],
  );
  // Valid ICO header: idReserved=0, idType=1, idCount=4
  assert.equal(iconSet.icoBuffer.readUInt16LE(0), 0);
  assert.equal(iconSet.icoBuffer.readUInt16LE(2), 1);
  assert.equal(iconSet.icoBuffer.readUInt16LE(4), 4);
  // 256x256 entry starts with PNG signature
  assert.deepEqual(iconSet.entries[3].data.subarray(0, 4), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
});

test('buildObfuscatedPowerShellLoader hides cleartext secrets and round-trips cleanly', () => {
  const plain = `$LicenseKey = "ZAP-ACME-2026-PRO9"\r\n$InstallSerial = "SER-7K9M-4P2Q-8X5V"\r\nWrite-Host "OK"`;
  const obf = buildObfuscatedPowerShellLoader(plain);

  assert.equal(obf.loaderScript.includes('ZAP-ACME-2026-PRO9'), false);
  assert.equal(obf.loaderScript.includes('SER-7K9M-4P2Q-8X5V'), false);
  assert.equal(deobfuscatePowerShellLoader(obf.loaderScript), plain);
});

test('buildCompiledTenantInstallerExe emits a valid Windows x64 PE32+ GUI .exe with mascot icon, tray agent, and zero plaintext leakage', async () => {
  const result = await buildCompiledTenantInstallerExe(sampleTenant, {
    superAdminUrl: 'https://painel.zapsaaspro.com.br',
    supabaseUrl: 'https://proj123.supabase.co',
    appPort: 3845,
    deterministicSeed: 'unit-test-seed-v3',
  });

  const buf = result.buffer;

  // 1. Validate Windows PE32+ GUI binary headers + 4 sections including .rsrc
  assert.equal(result.metadata.exeFilename, 'ZapSaaSPro-Setup-acme-vendas.exe');
  assert.equal(result.metadata.installSerial, 'SER-7K9M-4P2Q-8X5V');
  assert.equal(result.metadata.licenseKey, 'ZAP-ACME-2026-PRO9');
  assert.equal(result.metadata.architecture, 'Windows x64 (PE32+)');
  assert.equal(buf.readUInt16LE(0), 0x5a4d, 'DOS MZ magic');
  assert.equal(buf.readUInt32LE(0x3c), 0x80, 'e_lfanew = 0x80');
  assert.equal(buf.readUInt32LE(0x80), 0x00004550, 'PE\\0\\0 signature');
  assert.equal(buf.readUInt16LE(0x84), 0x8664, 'COFF Machine = AMD64');
  assert.equal(buf.readUInt16LE(0x86), 4, '4 sections (.text, .idata, .data, .rsrc)');
  assert.equal(buf.readUInt16LE(0x98), 0x020b, 'Optional Header Magic = PE32+');
  assert.equal(buf.readUInt16LE(0xdc), 2, 'Subsystem = IMAGE_SUBSYSTEM_WINDOWS_GUI (no CMD window)');

  // Verify PE CheckSum & Resource Directory DataDirectory[2]
  const storedChecksum = buf.readUInt32LE(0xd8);
  assert.equal(storedChecksum, computePeChecksum(buf, 0xd8));
  assert.equal(buf.readUInt32LE(0x108 + 2 * 8), result.debugOffsets.rsrcRva);
  assert.ok(buf.readUInt32LE(0x108 + 2 * 8 + 4) > 0, 'Resource table size > 0');

  // Verify .rsrc root directory contains RT_ICON (3), RT_GROUP_ICON (14), and RT_VERSION (16)
  const rsrcOff = result.debugOffsets.rsrcFileOffset;
  assert.equal(buf.readUInt16LE(rsrcOff + 14), 3, 'Root .rsrc has 3 type entries');
  assert.equal(buf.readUInt32LE(rsrcOff + 16), 3, 'First resource type = RT_ICON (3)');
  assert.equal(buf.readUInt32LE(rsrcOff + 24), 14, 'Second resource type = RT_GROUP_ICON (14)');
  assert.equal(buf.readUInt32LE(rsrcOff + 32), 16, 'Third resource type = RT_VERSION (16)');

  // Verify Import Directory Table references KERNEL32.dll and all 7 Win32 APIs
  const idataAscii = buf.subarray(0x600, 0x800).toString('ascii');
  for (const api of [
    'KERNEL32.dll',
    'CreateProcessA',
    'WaitForSingleObject',
    'GetExitCodeProcess',
    'CloseHandle',
    'ExitProcess',
    'GetModuleFileNameA',
    'SetEnvironmentVariableA',
  ]) {
    assert.ok(idataAscii.includes(api), `Missing KERNEL32 import: ${api}`);
  }

  // 2. Zero plaintext leakage check across ASCII/Latin1 and UTF-16LE views
  const rawLatin1 = buf.toString('latin1');
  const rawUtf16 = buf.toString('utf16le');
  for (const sensitive of [
    sampleTenant.licenseKey,
    sampleTenant.installSerial!,
    'Invoke-RestMethod',
    'powershell.exe',
    'SUPABASE_URL=https://proj123.supabase.co',
    '@whiskeysockets/baileys',
  ]) {
    assert.equal(rawLatin1.includes(sensitive), false, `Plaintext "${sensitive}" leaked in .exe`);
    assert.equal(rawUtf16.includes(sensitive), false, `Plaintext UTF-16LE "${sensitive}" leaked in .exe`);
  }

  // 3. Exact Layer-1 + Layer-2 + ZSPB full round-trip verification
  const key16 = buf.subarray(result.debugOffsets.keyFileOffset, result.debugOffsets.keyFileOffset + 16);
  const cmdLen = buf.readUInt32LE(result.debugOffsets.cmdLengthFileOffset);
  assert.equal(cmdLen, result.debugOffsets.cmdByteLength);

  const encData = buf.subarray(
    result.debugOffsets.dataFileOffset,
    result.debugOffsets.dataFileOffset + cmdLen,
  );
  const decoded = Buffer.alloc(cmdLen);
  for (let i = 0; i < cmdLen; i += 1) {
    decoded[i] = encData[i] ^ key16[i & 0x0f] ^ (i & 0xff);
  }
  assert.equal(decoded[cmdLen - 1], 0x00, 'Decoded command line must be NUL-terminated');

  const cmdString = decoded.subarray(0, cmdLen - 1).toString('ascii');
  assert.ok(
    cmdString.startsWith(
      'powershell.exe -STA -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -EncodedCommand ',
    ),
  );
  const encCmdB64 = cmdString.split('-EncodedCommand ')[1];
  const bootstrapPs = Buffer.from(encCmdB64, 'base64').toString('utf16le');
  assert.ok(bootstrapPs.includes('$env:ZSP_BIN'));

  // Extract 24-byte ZSPB bundle key from bootstrapper and unpack ZSPB block
  const keyMatch = bootstrapPs.match(/FromBase64String\('([A-Za-z0-9+/=]+)'\)/);
  assert.ok(keyMatch, 'ZSPB key missing in bootstrapper');
  const bundleKey24 = Buffer.from(keyMatch[1], 'base64');

  const zspbOff = result.debugOffsets.zspbFileOffset;
  assert.equal(buf.subarray(zspbOff, zspbOff + 4).toString('ascii'), 'ZSPB');
  const zspbLen = buf.readUInt32LE(zspbOff + 4);
  const zspbEnc = buf.subarray(zspbOff + 8, zspbOff + 8 + zspbLen);
  const zspbDeflated = Buffer.alloc(zspbLen);
  for (let i = 0; i < zspbLen; i += 1) {
    zspbDeflated[i] = zspbEnc[i] ^ bundleKey24[i % bundleKey24.length] ^ (i & 0xff);
  }
  const bundle = JSON.parse(zlib.inflateRawSync(zspbDeflated).toString('utf-8')) as WindowsExeEmbeddedBundle;

  // Verify complete local WhatsApp agent + Tray app + Animated Mascot GUI Installer
  const pkg = JSON.parse(bundle.packageJson) as { scripts: Record<string, string>; dependencies: Record<string, string> };
  assert.equal(pkg.scripts.start, 'node agent.mjs', 'package.json must have working start script');
  assert.ok(pkg.dependencies['@whiskeysockets/baileys'], 'Must include Baileys WhatsApp runtime');
  assert.ok(pkg.dependencies.qrcode, 'Must include QRCode generator');
  assert.ok(bundle.agentMjs.includes('useMultiFileAuthState'));
  assert.ok(bundle.agentMjs.includes('/api/telemetry/heartbeat'));
  assert.ok(bundle.trayPs1.includes('System.Windows.Forms.NotifyIcon'));
  assert.ok(bundle.trayPs1.includes('zapsaaspro.ico'));
  assert.ok(bundle.launcherVbs.includes('tray.ps1'));
  assert.ok(bundle.guiInstallerPs1.includes('Verdinho'));
  assert.ok(bundle.guiInstallerPs1.includes('Laranjinha'));
  assert.ok(bundle.guiInstallerPs1.includes('LinearGradientBrush'));
  assert.ok(bundle.guiInstallerPs1.includes('Sem tela preta de comando'));
  assert.ok(bundle.guiInstallerPs1.includes('$StepLabels'));
  assert.ok(bundle.guiInstallerPs1.includes(sampleTenant.licenseKey));
  assert.ok(bundle.guiInstallerPs1.includes(sampleTenant.installSerial!));
  assert.ok(bundle.guiInstallerPs1.includes('$Shortcut.IconLocation = $IconPath + ",0"'));
  assert.ok(bundle.guiInstallerPs1.includes('New-Object System.Text.UTF8Encoding($true)'));
  assert.ok(bundle.trayPs1.includes('$QuickPanel'));
  assert.ok(bundle.trayPs1.includes('New-BadgedTrayIcon'));
  assert.ok(bundle.trayPs1.includes('DestroyIcon'));
  assert.ok(bundle.trayPs1.includes('/painel#chat'));
  assert.ok(bundle.trayPs1.includes('/painel#catalogo'));
  assert.ok(bundle.trayPs1.includes('Open-DataFolder'));
  assert.ok(bundle.agentMjs.includes('applyHashTab'));
  assert.ok(Buffer.from(bundle.iconIcoBase64, 'base64').readUInt16LE(2) === 1, 'Embedded .ico is valid');

  // Regression guards against Windows PowerShell 5.1 runtime issues:
  // 1. No `New-Object Type($a + $b, ...)` where PowerShell's comma operator binds tighter than `+`
  for (const [scriptName, scriptText] of [
    ['guiInstallerPs1', bundle.guiInstallerPs1],
    ['trayPs1', bundle.trayPs1],
    ['uninstallPs1', bundle.uninstallPs1],
  ] as const) {
    const stripped = scriptText.replace(/"(?:\\.|[^"\\])*"|'(?:''|[^'])*'/g, '""');
    assert.equal(
      /New-Object\s+[A-Za-z0-9_.]+\([^)]*[+-][^)]*,/.test(stripped),
      false,
      `${scriptName} must not combine arithmetic and commas inside New-Object(...)`,
    );
  }
  assert.ok(bundle.guiInstallerPs1.includes('[System.Drawing.Point]::new('));
  // 2. License validation must verify response is genuine JSON before rejecting (avoids false failures behind auth proxies)
  assert.ok(bundle.guiInstallerPs1.includes("$resp -is [PSCustomObject]"));
  // 3. No dual synchronous StandardOutput/StandardError ReadToEnd pipe deadlock during npm install
  assert.equal(bundle.guiInstallerPs1.includes('StandardError.ReadToEnd()'), false);
  assert.ok(bundle.guiInstallerPs1.includes('install-npm.log'));

  // 4. Tenant desktop bundle must NEVER expose "Super Admin" branding or env vars
  for (const [label, content] of [
    ['.env', bundle.envContent],
    ['tenant-config.json', bundle.tenantConfigJson],
    ['agent.mjs', bundle.agentMjs],
    ['tray.ps1', bundle.trayPs1],
    ['guiInstaller.ps1', bundle.guiInstallerPs1],
    ['uninstall.ps1', bundle.uninstallPs1],
  ] as const) {
    assert.equal(
      /super[\s_-]*admin/i.test(content),
      false,
      `Tenant file ${label} must not mention Super Admin`,
    );
  }
  assert.ok(bundle.uninstallPs1.includes('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\'));
  assert.ok(bundle.guiInstallerPs1.includes('uninstall.ps1'));
  assert.ok(bundle.guiInstallerPs1.includes('UninstallString'));
  assert.equal(result.metadata.standaloneMode, true);
  assert.equal(bundle.standaloneMode, true);
  assert.ok(bundle.envContent.includes('STANDALONE_MODE=true'));
  assert.ok(bundle.envContent.includes('OFFLINE_SEAL='));
  assert.ok(bundle.guiInstallerPs1.includes('node-v20.18.3-x64.msi'));
  assert.ok(bundle.guiInstallerPs1.includes('tenant-config.json'));
  const parsedSnapshot = JSON.parse(bundle.tenantConfigJson) as {
    tenantId: string;
    companyName: string;
    standaloneMode: boolean;
    agent: { systemPrompt: string };
    funnelStages: Array<{ id: string }>;
  };
  assert.equal(parsedSnapshot.tenantId, sampleTenant.id);
  assert.equal(parsedSnapshot.companyName, sampleTenant.companyName);
  assert.equal(parsedSnapshot.standaloneMode, true);
  assert.ok(parsedSnapshot.agent.systemPrompt.length > 10);
  assert.ok(parsedSnapshot.funnelStages.length >= 4);
  assert.ok(bundle.agentMjs.includes("url === '/painel'"), 'Local agent must serve /painel');
  assert.ok(bundle.agentMjs.includes('href="/painel"'), 'Local agent primary button must navigate to /painel');

  // 5. Ephemeral AI Studio preview hosts (ais-dev-*.run.app) must NEVER become a tenant portal link
  const previewResult = await buildCompiledTenantInstallerExe(sampleTenant, {
    superAdminUrl: 'https://ais-dev-greyydl3vumoa4kirabfct-561172868200.us-west2.run.app',
    appPort: 3845,
    deterministicSeed: 'preview-host-test',
  });
  const pKey16 = previewResult.buffer.subarray(
    previewResult.debugOffsets.keyFileOffset,
    previewResult.debugOffsets.keyFileOffset + 16,
  );
  const pCmdLen = previewResult.buffer.readUInt32LE(previewResult.debugOffsets.cmdLengthFileOffset);
  const pEnc = previewResult.buffer.subarray(
    previewResult.debugOffsets.dataFileOffset,
    previewResult.debugOffsets.dataFileOffset + pCmdLen,
  );
  const pDec = Buffer.alloc(pCmdLen);
  for (let i = 0; i < pCmdLen; i += 1) pDec[i] = pEnc[i] ^ pKey16[i & 0x0f] ^ (i & 0xff);
  const pBoot = Buffer.from(pDec.subarray(0, pCmdLen - 1).toString('ascii').split('-EncodedCommand ')[1], 'base64').toString('utf16le');
  const pBundleKey = Buffer.from(pBoot.match(/FromBase64String\('([A-Za-z0-9+/=]+)'\)/)![1], 'base64');
  const pZOff = previewResult.debugOffsets.zspbFileOffset;
  const pZLen = previewResult.buffer.readUInt32LE(pZOff + 4);
  const pZEnc = previewResult.buffer.subarray(pZOff + 8, pZOff + 8 + pZLen);
  const pZDef = Buffer.alloc(pZLen);
  for (let i = 0; i < pZLen; i += 1) pZDef[i] = pZEnc[i] ^ pBundleKey[i % pBundleKey.length] ^ (i & 0xff);
  const previewBundle = JSON.parse(zlib.inflateRawSync(pZDef).toString('utf-8')) as WindowsExeEmbeddedBundle;
  assert.ok(previewBundle.envContent.includes('ZAPSAAS_PORTAL_URL=\r\n') || previewBundle.envContent.endsWith('ZAPSAAS_PORTAL_URL='));
  assert.ok(previewBundle.trayPs1.includes('$PortalUrl = ""'), 'tray.ps1 must clear PortalUrl for ais-dev preview hosts');
  assert.equal(previewBundle.trayPs1.includes('ais-dev-'), false, 'tray.ps1 must not contain ais-dev host');

  // 6. Integrity verifier passes on intact binary and fails if 1 byte in ZSPB, ZSPN, or ZSPR is tampered
  const intact = verifyCompiledExeIntegrity(buf);
  assert.equal(intact.valid, true);
  assert.equal(intact.sha256, result.metadata.sha256);
  assert.ok(result.debugOffsets.zspnFileOffset !== null, 'ZSPN embedded dependencies block must exist');
  assert.ok(result.debugOffsets.zsprFileOffset !== null, 'ZSPR embedded Node.js runtime block must exist');
  assert.equal(result.metadata.bundledNodeRuntime, true);
  assert.equal(result.metadata.bundledNodeVersion, BUNDLED_NODE_VERSION);
  assert.ok((result.metadata.bundledPackageCount ?? 0) >= 90, 'Must embed >= 90 npm packages');
  assert.equal(result.metadata.offlineComplete, true);
  assert.ok(
    buf.length > 25 * 1024 * 1024 && buf.length < 48 * 1024 * 1024,
    `Unexpected full offline .exe size: ${buf.length} bytes`,
  );
  assert.ok(bundle.guiInstallerPs1.includes('node.exe'), 'guiInstallerPs1 must support portable node.exe');
  assert.ok(bundle.guiInstallerPs1.includes('ZspFastExtract'), 'guiInstallerPs1 must include fast C# extractor');
  assert.ok(bundle.guiInstallerPs1.includes('FindChainedBlock'), 'guiInstallerPs1 must chain ZSPB->ZSPN->ZSPR');
  assert.ok(bundle.guiInstallerPs1.includes('pino\\package.json'), 'guiInstallerPs1 must verify pino package');
  assert.ok(bundle.trayPs1.includes('Resolve-TrayNodeExe'), 'tray.ps1 must resolve portable node.exe');
  assert.ok(bootstrapPs.includes('$f.Position -lt $f.Length') || bootstrapPs.includes('.Position -lt $'), 'bootstrapper must guard EOF seek');

  // Decrypt + inflate ZSPR back to exact official Windows x64 node.exe and check PE32+ + SHA-256
  const zsprOff = result.debugOffsets.zsprFileOffset!;
  assert.equal(buf.subarray(zsprOff, zsprOff + 4).toString('ascii'), 'ZSPR');
  const zsprLen = buf.readUInt32LE(zsprOff + 4);
  const zsprEnc = buf.subarray(zsprOff + 8, zsprOff + 8 + zsprLen);
  const zsprDeflated = Buffer.alloc(zsprLen);
  for (let i = 0; i < zsprLen; i += 1) {
    zsprDeflated[i] = zsprEnc[i] ^ bundleKey24[i % bundleKey24.length] ^ (i & 0xff);
  }
  const restoredNodeExe = zlib.inflateRawSync(zsprDeflated);
  assert.equal(restoredNodeExe.readUInt16LE(0), 0x5a4d, 'Restored node.exe DOS MZ header');
  const nodePeOff = restoredNodeExe.readUInt32LE(0x3c);
  assert.equal(restoredNodeExe.readUInt32LE(nodePeOff), 0x00004550, 'Restored node.exe PE signature');
  assert.equal(restoredNodeExe.readUInt16LE(nodePeOff + 4), 0x8664, 'Restored node.exe AMD64 machine');
  assert.equal(restoredNodeExe.readUInt16LE(nodePeOff + 24), 0x020b, 'Restored node.exe PE32+ magic');
  const restoredSha = crypto.createHash('sha256').update(restoredNodeExe).digest('hex');
  assert.equal(restoredSha, BUNDLED_NODE_EXPECTED_SHA256, 'Restored node.exe must match official SHA-256');

  const tampered = Buffer.from(buf);
  tampered[result.debugOffsets.zspbFileOffset + 12] ^= 0x01;
  assert.equal(verifyCompiledExeIntegrity(tampered).valid, false);

  const tamperedZspn = Buffer.from(buf);
  tamperedZspn[result.debugOffsets.zspnFileOffset! + 16] ^= 0x01;
  assert.equal(verifyCompiledExeIntegrity(tamperedZspn).valid, false);

  const tamperedZspr = Buffer.from(buf);
  tamperedZspr[result.debugOffsets.zsprFileOffset! + 24] ^= 0x01;
  assert.equal(verifyCompiledExeIntegrity(tamperedZspr).valid, false);

  // Light build without embedded Node.js runtime stays compact and passes integrity verification
  const lightRes = await buildCompiledTenantInstallerExe(sampleTenant, {
    superAdminUrl: 'https://painel.zapsaaspro.com.br',
    appPort: 3845,
    includeNodeRuntime: false,
    deterministicSeed: 'unit-test-light-v4',
  });
  assert.equal(lightRes.debugOffsets.zsprFileOffset, null);
  assert.equal(lightRes.metadata.bundledNodeRuntime, false);
  assert.equal(lightRes.metadata.offlineComplete, false);
  assert.ok(lightRes.buffer.length < 16 * 1024 * 1024, `Light .exe unexpectedly large: ${lightRes.buffer.length}`);
  assert.equal(verifyCompiledExeIntegrity(lightRes.buffer).valid, true);
});

test('buildCompiledTenantInstallerExe signs PE32+ binary with real Authenticode PKCS#7 WIN_CERTIFICATE when credentials are supplied', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zapsaas-codesign-'));
  try {
    const keyPath = path.join(tmpDir, 'codesign.key.pem');
    const certPath = path.join(tmpDir, 'codesign.cert.pem');
    execFileSync('openssl', [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-keyout',
      keyPath,
      '-out',
      certPath,
      '-days',
      '30',
      '-subj',
      '/CN=ZapSaaSPro Desktop Test/O=ZapSaaSPro LTDA/C=BR',
      '-addext',
      'extendedKeyUsage=codeSigning',
      '-addext',
      'keyUsage=critical,digitalSignature',
    ]);

    const certPem = fs.readFileSync(certPath, 'utf-8');
    const keyPem = fs.readFileSync(keyPath, 'utf-8');

    const signedRes = await buildCompiledTenantInstallerExe(sampleTenant, {
      superAdminUrl: '',
      standaloneMode: true,
      deterministicSeed: 'authenticode-sign-test',
      codeSignCredentials: { certPem, keyPem },
    });

    assert.equal(signedRes.metadata.authenticodeSigned, true);
    assert.ok(signedRes.metadata.publisherSubject?.includes('ZapSaaSPro Desktop Test'));

    const sigInfo = inspectPeAuthenticodeSignature(signedRes.buffer);
    assert.equal(sigInfo.signed, true);
    assert.equal(sigInfo.authenticodeSha256.length, 64);
    assert.ok(sigInfo.certTableOffset > 0 && sigInfo.certTableSize >= 64);
    assert.equal(verifyCompiledExeIntegrity(signedRes.buffer).valid, true);

    // Tampering a byte inside WIN_CERTIFICATE breaks integrity verification
    const badCertBuf = Buffer.from(signedRes.buffer);
    badCertBuf.writeUInt32LE(0x00010000, sigInfo.certTableOffset + 4);
    assert.equal(verifyCompiledExeIntegrity(badCertBuf).valid, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('standalone local agent extracted from .exe serves /painel, offline AI, CRM, EMV PIX, and backup without central server', async () => {
  const testPort = 3987;
  const result = await buildCompiledTenantInstallerExe(
    {
      ...sampleTenant,
      catalogItems: [
        {
          id: 'prod-1',
          retailerId: 'KIT-01',
          name: 'Kit Automação Premium',
          category: 'automacao',
          priceBRL: 497,
          currency: 'BRL',
          availability: 'in_stock',
          isHidden: false,
          source: 'manual',
          manualPriority: 90,
          offersCount: 0,
          clicksCount: 0,
          salesCount: 0,
          revenueBRL: 0,
          syncedAt: '2026-12-10T12:00:00Z',
          description: 'Kit completo pronta entrega',
        },
      ],
    },
    {
      superAdminUrl: '',
      appPort: testPort,
      standaloneMode: true,
      deterministicSeed: 'standalone-smoke-test-v4',
    },
  );

  // Unpack ZSPB directly from generated PE32+ binary
  const buf = result.buffer;
  const key16 = buf.subarray(result.debugOffsets.keyFileOffset, result.debugOffsets.keyFileOffset + 16);
  const cmdLen = buf.readUInt32LE(result.debugOffsets.cmdLengthFileOffset);
  const encData = buf.subarray(result.debugOffsets.dataFileOffset, result.debugOffsets.dataFileOffset + cmdLen);
  const decoded = Buffer.alloc(cmdLen);
  for (let i = 0; i < cmdLen; i += 1) decoded[i] = encData[i] ^ key16[i & 0x0f] ^ (i & 0xff);
  const cmdString = decoded.subarray(0, cmdLen - 1).toString('ascii');
  const bootstrapPs = Buffer.from(cmdString.split('-EncodedCommand ')[1], 'base64').toString('utf16le');
  const bundleKey24 = Buffer.from(bootstrapPs.match(/FromBase64String\('([A-Za-z0-9+/=]+)'\)/)![1], 'base64');
  const zspbOff = result.debugOffsets.zspbFileOffset;
  const zspbLen = buf.readUInt32LE(zspbOff + 4);
  const zspbEnc = buf.subarray(zspbOff + 8, zspbOff + 8 + zspbLen);
  const zspbDeflated = Buffer.alloc(zspbLen);
  for (let i = 0; i < zspbLen; i += 1) zspbDeflated[i] = zspbEnc[i] ^ bundleKey24[i % bundleKey24.length] ^ (i & 0xff);
  const bundle = JSON.parse(zlib.inflateRawSync(zspbDeflated).toString('utf-8')) as WindowsExeEmbeddedBundle;

  assert.ok(result.debugOffsets.zspnFileOffset !== null);
  const zspnOff = result.debugOffsets.zspnFileOffset!;
  assert.equal(buf.subarray(zspnOff, zspnOff + 4).toString('ascii'), 'ZSPN');
  const zspnLen = buf.readUInt32LE(zspnOff + 4);
  const zspnEnc = buf.subarray(zspnOff + 8, zspnOff + 8 + zspnLen);
  const zspnZip = Buffer.alloc(zspnLen);
  for (let i = 0; i < zspnLen; i += 1) zspnZip[i] = zspnEnc[i] ^ bundleKey24[i % bundleKey24.length] ^ (i & 0xff);
  assert.equal(zspnZip.readUInt32LE(0), 0x04034b50, 'Decrypted ZSPN payload must be a valid ZIP archive');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zapsaas-standalone-'));
  let child: ReturnType<typeof spawn> | null = null;
  let actualPort = testPort;

  try {
    fs.writeFileSync(path.join(tmpDir, 'package.json'), bundle.packageJson, 'utf-8');
    fs.writeFileSync(path.join(tmpDir, '.env'), bundle.envContent, 'utf-8');
    fs.writeFileSync(path.join(tmpDir, 'tenant-config.json'), bundle.tenantConfigJson, 'utf-8');
    fs.writeFileSync(path.join(tmpDir, 'agent.mjs'), bundle.agentMjs, 'utf-8');

    // Extract ONLY the embedded ZSPN node_modules ZIP into isolated temp dir (zero symlink!)
    const zipPath = path.join(tmpDir, 'node-modules-bundle.zip');
    const nmDir = path.join(tmpDir, 'node_modules');
    fs.writeFileSync(zipPath, zspnZip);
    fs.mkdirSync(nmDir, { recursive: true });
    execFileSync('python3', ['-m', 'zipfile', '-e', zipPath, nmDir]);
    fs.rmSync(zipPath, { force: true });
    assert.ok(fs.existsSync(path.join(nmDir, '@whiskeysockets', 'baileys', 'package.json')));
    assert.ok(fs.existsSync(path.join(nmDir, 'pino', 'package.json')));
    assert.ok(fs.existsSync(path.join(nmDir, 'qrcode', 'package.json')));

    child = spawn(process.execPath, ['agent.mjs'], {
      cwd: tmpDir,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, NODE_ENV: 'production' },
    });

    const portFile = path.join(tmpDir, 'runtime-port.txt');
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
      if (fs.existsSync(portFile)) {
        const readPort = Number(fs.readFileSync(portFile, 'utf-8').trim());
        if (readPort > 0) {
          actualPort = readPort;
          try {
            const probe = await fetch(`http://127.0.0.1:${actualPort}/api/status`);
            if (probe.ok) break;
          } catch {
            // wait
          }
        }
      }
      await new Promise((r) => setTimeout(r, 150));
    }

    const base = `http://127.0.0.1:${actualPort}`;

    // 1. /api/status reports standaloneMode=true
    const statusRes = await fetch(`${base}/api/status`);
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as { standaloneMode: boolean; companyName: string };
    assert.equal(statusJson.standaloneMode, true);
    assert.equal(statusJson.companyName, sampleTenant.companyName);

    // 2. /painel serves full offline panel HTML
    const panelRes = await fetch(`${base}/painel`);
    assert.equal(panelRes.status, 200);
    const panelHtml = await panelRes.text();
    assert.ok(panelHtml.includes('Modo 100% Autônomo'));
    assert.ok(panelHtml.includes('Adestrar Mascote'));
    assert.ok(panelHtml.includes('Catálogo &amp; PIX'));

    // 3. /api/local/state seeded from tenant-config.json
    const stateRes = await fetch(`${base}/api/local/state`);
    assert.equal(stateRes.status, 200);
    const stateJson = (await stateRes.json()) as {
      catalogItems: Array<{ name: string }>;
      funnelStages: Array<{ id: string }>;
    };
    assert.equal(stateJson.catalogItems[0]?.name, 'Kit Automação Premium');
    assert.ok(stateJson.funnelStages.length >= 4);

    // 4. Offline AI responder answers with catalog & closing hook without external API key
    const aiRes = await fetch(`${base}/api/local/ai/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Qual o preço do Kit Automação Premium?' }),
    });
    assert.equal(aiRes.status, 200);
    const aiJson = (await aiRes.json()) as { reply: string; provider: string };
    assert.equal(aiJson.provider, 'Motor Inteligente Offline');
    assert.ok(aiJson.reply.includes('Kit Automação Premium'));

    // 5. PIX configuration + EMV BACEN BR Code + QR Code PNG generation
    const pixSetRes = await fetch(`${base}/api/local/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pix: {
          pixKey: 'marina@acme.com.br',
          receiverName: 'ACME Comercio Digital',
          receiverCity: 'SAO PAULO',
        },
      }),
    });
    assert.equal(pixSetRes.status, 200);

    const pixGenRes = await fetch(`${base}/api/local/pix/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: 497 }),
    });
    assert.equal(pixGenRes.status, 200);
    const pixJson = (await pixGenRes.json()) as { payload: string; qrDataUrl: string };
    assert.ok(pixJson.payload.startsWith('000201'));
    assert.ok(pixJson.payload.includes('br.gov.bcb.pix'));
    assert.ok(pixJson.payload.includes('marina@acme.com.br'));
    assert.ok(pixJson.qrDataUrl.startsWith('data:image/png;base64,'));

    // 6. CRM lead persistence + JSON backup export
    const leadRes = await fetch(`${base}/api/local/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Carlos Comprador', phone: '5511999998888', valueBRL: 497, stage: 'proposta' }),
    });
    assert.equal(leadRes.status, 200);
    const leadJson = (await leadRes.json()) as { leads: Array<{ name: string; valueBRL: number }> };
    assert.ok(leadJson.leads.some((l) => l.name === 'Carlos Comprador' && l.valueBRL === 497));

    const backupRes = await fetch(`${base}/api/local/backup`);
    assert.equal(backupRes.status, 200);
    const backupJson = (await backupRes.json()) as { version: number; workspace: { pix: { pixKey: string } } };
    assert.equal(backupJson.version, 1);
    assert.equal(backupJson.workspace.pix.pixKey, 'marina@acme.com.br');

    // 7. Multi-session WhatsApp management + pure-Node PNG Proposal+PIX Card + Local Webhooks & PIX Confirmation
    const sessCreateRes = await fetch(`${base}/api/local/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: 'Vendas 2' }),
    });
    assert.equal(sessCreateRes.status, 200);
    const sessCreateJson = (await sessCreateRes.json()) as { sessions: Array<{ id: string; label: string }> };
    assert.ok(sessCreateJson.sessions.some((s) => s.id === 'vendas-2'));

    const sessDelRes = await fetch(`${base}/api/local/sessions`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'vendas-2' }),
    });
    assert.equal(sessDelRes.status, 200);
    const sessDelJson = (await sessDelRes.json()) as { sessions: Array<{ id: string }> };
    assert.equal(sessDelJson.sessions.some((s) => s.id === 'vendas-2'), false);

    const cardRes = await fetch(`${base}/api/local/pix/card`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: 497, title: 'Kit Automação Premium' }),
    });
    assert.equal(cardRes.status, 200);
    const cardJson = (await cardRes.json()) as { dataUrl: string; pngBase64: string; payload: string };
    assert.ok(cardJson.dataUrl.startsWith('data:image/png;base64,'));
    const pngBuf = Buffer.from(cardJson.pngBase64, 'base64');
    assert.deepEqual(pngBuf.subarray(0, 8), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    assert.equal(pngBuf.readUInt32BE(16), 640);
    assert.equal(pngBuf.readUInt32BE(20), 400);

    // Start ephemeral webhook receiver to verify HMAC-SHA256 outgoing signature on PIX confirmation
    const receivedWebhooks: Array<{ sig: string; body: string }> = [];
    const whServer = http.createServer((wReq, wRes) => {
      const chunks: Buffer[] = [];
      wReq.on('data', (c: Buffer) => chunks.push(c));
      wReq.on('end', () => {
        receivedWebhooks.push({
          sig: String(wReq.headers['x-zapsaas-signature'] || ''),
          body: Buffer.concat(chunks).toString('utf-8'),
        });
        wRes.statusCode = 200;
        wRes.end('ok');
      });
    });
    await new Promise<void>((resolve) => whServer.listen(0, '127.0.0.1', () => resolve()));
    const whAddr = whServer.address() as { port: number };
    const whSecret = 'segredo-local-hmac-123';

    try {
      await fetch(`${base}/api/local/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webhooks: {
            outgoingUrl: `http://127.0.0.1:${whAddr.port}/hook`,
            outgoingSecret: whSecret,
            pixWebhookSecret: 'pix-sec-456',
          },
        }),
      });

      const pixWhRes = await fetch(`${base}/api/local/pix/webhook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-webhook-secret': 'pix-sec-456' },
        body: JSON.stringify({ phone: '5511999998888', amount: 497, txid: 'TX123456' }),
      });
      assert.equal(pixWhRes.status, 200);
      const pixWhJson = (await pixWhRes.json()) as { ok: boolean; confirmedLead: { stage: string } };
      assert.equal(pixWhJson.ok, true);
      assert.equal(pixWhJson.confirmedLead.stage, 'fechado');
      assert.equal(receivedWebhooks.length, 1);
      const expectedSig =
        'sha256=' + crypto.createHmac('sha256', whSecret).update(receivedWebhooks[0].body).digest('hex');
      assert.equal(receivedWebhooks[0].sig, expectedSig);

      const updRes = await fetch(`${base}/api/local/update/check`);
      assert.equal(updRes.status, 200);
      const updJson = (await updRes.json()) as { currentVersion: string };
      assert.equal(updJson.currentVersion, '4.0.0');
    } finally {
      whServer.close();
    }

    // 8. Clean shutdown
    const stopRes = await fetch(`${base}/api/shutdown`, { method: 'POST' });
    assert.equal(stopRes.status, 200);
  } finally {
    if (child && !child.killed) {
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
    }
    await new Promise((r) => setTimeout(r, 350));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('universal Windows installer scripts use native GUI and System Tray with zero .bat references or PowerShell 5.1 pitfalls', () => {
  const winDir = path.join(process.cwd(), 'installer', 'windows');
  const issContent = fs.readFileSync(path.join(winDir, 'ZapSaaSPro.iss'), 'utf-8');
  assert.equal(/\.bat\b/i.test(issContent), false, 'ZapSaaSPro.iss must not reference .bat files');
  assert.ok(issContent.includes('wscript.exe'), 'ZapSaaSPro.iss must launch UI helpers silently via wscript.exe');
  assert.ok(issContent.includes('ZapSaaSPro-Launcher.vbs'));
  assert.ok(issContent.includes('ZapSaaSPro-Setup-Launcher.vbs'));
  assert.ok(issContent.includes('ZapSaaSPro-Update-Launcher.vbs'));
  assert.ok(issContent.includes('ZapSaaSPro-Stop-Launcher.vbs'));
  assert.ok(issContent.includes('zapsaaspro.ico'));

  const vbsPairs: Array<[string, string]> = [
    ['ZapSaaSPro-Launcher.vbs', 'ZapSaaSPro-Tray.ps1'],
    ['ZapSaaSPro-Setup-Launcher.vbs', 'ZapSaaSPro-Setup-GUI.ps1'],
    ['ZapSaaSPro-Update-Launcher.vbs', 'ZapSaaSPro-Update-GUI.ps1'],
    ['ZapSaaSPro-Stop-Launcher.vbs', 'ZapSaaSPro-Stop.ps1'],
  ];
  for (const [vbsName, psTarget] of vbsPairs) {
    const vbsContent = fs.readFileSync(path.join(winDir, vbsName), 'utf-8');
    assert.ok(vbsContent.includes(psTarget), `${vbsName} must invoke ${psTarget}`);
    assert.ok(
      vbsContent.includes(', 0, False'),
      `${vbsName} must run PowerShell completely hidden (window style 0)`,
    );
  }

  for (const psName of [
    'ZapSaaSPro-Tray.ps1',
    'ZapSaaSPro-Setup-GUI.ps1',
    'ZapSaaSPro-Update-GUI.ps1',
    'ZapSaaSPro-Stop.ps1',
  ]) {
    const content = fs.readFileSync(path.join(winDir, psName), 'utf-8');
    assert.equal(
      /super[\s_-]*admin/i.test(content),
      false,
      `Universal installer file ${psName} must not mention Super Admin`,
    );
    assert.equal(
      /Read-Host\b/i.test(content),
      false,
      `Universal installer file ${psName} must not prompt with CMD Read-Host`,
    );
    const strippedContent = content.replace(/"(?:\\.|[^"\\])*"|'(?:''|[^'])*'/g, '""');
    assert.equal(
      /New-Object\s+[A-Za-z0-9_.]+\([^)]*[+-][^)]*,/.test(strippedContent),
      false,
      `Universal installer file ${psName} must not combine arithmetic and commas inside New-Object(...)`,
    );
  }

  const trayContent = fs.readFileSync(path.join(winDir, 'ZapSaaSPro-Tray.ps1'), 'utf-8');
  assert.ok(trayContent.includes('NotifyIcon'));
  assert.ok(trayContent.includes('DestroyIcon'));
  assert.ok(trayContent.includes('Mutex'));
  assert.ok(trayContent.includes('Abrir Painel ZapSaaSPro'));

  const setupContent = fs.readFileSync(path.join(winDir, 'ZapSaaSPro-Setup-GUI.ps1'), 'utf-8');
  assert.ok(setupContent.includes('LinearGradientBrush'));
  assert.ok(setupContent.includes('Ver detalhes'));
});

