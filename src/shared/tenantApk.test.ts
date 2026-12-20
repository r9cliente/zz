import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAssetLinksEntries,
  buildDefaultPackageId,
  buildShortAppName,
  buildTenantAndroidAppMetadata,
  buildTenantAppIconSvg,
  buildTenantWebManifest,
  buildTwaManifestJson,
  computeApkBuildsSummary,
  exportApkBuildsToCsv,
  filterApkBuilds,
  normalizeSha256Fingerprint,
  resolveDefaultTenantApkConfig,
  suggestNextVersionCode,
  suggestNextVersionName,
  validateApkBuildPatchInput,
  validateNewApkBuildInput,
  validateTenantApkConfigPatch,
  type TenantApkBuildRecord,
} from './tenantApk.js';

const sampleTenant = {
  id: 'tenant-clinica-1',
  slug: 'clinica-sorriso',
  companyName: 'Clínica Sorriso Odontologia',
};

test('buildDefaultPackageId and buildShortAppName normalize safely for Android launchers', () => {
  assert.equal(buildDefaultPackageId('Clínica-Sorriso!'), 'br.com.zapsaas.clinica_sorriso');
  assert.equal(buildDefaultPackageId('123-loja'), 'br.com.zapsaas.t_123_loja');
  assert.ok(buildShortAppName('Clínica Sorriso Odontologia Especializada').length <= 12);
  assert.equal(buildShortAppName('Acme'), 'Acme');
});

test('validateTenantApkConfigPatch accepts valid config and rejects unsafe values', () => {
  const base = resolveDefaultTenantApkConfig(sampleTenant, 'https://app.zapsaaspro.com.br');
  const rawHex = 'ab'.repeat(32);
  const ok = validateTenantApkConfigPatch(
    {
      appName: 'Sorriso Equipe',
      shortName: 'Sorriso',
      packageId: 'br.com.clinica.sorriso',
      themeColor: '#059669',
      backgroundColor: '#0F172A',
      versionName: '1.2.0',
      versionCode: 4,
      serverUrl: 'https://app.zapsaaspro.com.br/',
      defaultSection: 'conversas',
      sha256Fingerprints: [rawHex],
    },
    base,
  );
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.config.themeColor, '#059669');
    assert.equal(ok.config.backgroundColor, '#0f172a');
    assert.equal(ok.config.serverUrl, 'https://app.zapsaaspro.com.br');
    assert.equal(ok.config.sha256Fingerprints[0], normalizeSha256Fingerprint(rawHex));
  }

  assert.equal(
    validateTenantApkConfigPatch({ shortName: 'Nome Muito Longo Demais' }, base).ok,
    false,
  );
  assert.equal(validateTenantApkConfigPatch({ packageId: 'Invalid Pkg!' }, base).ok, false);
  assert.equal(validateTenantApkConfigPatch({ themeColor: 'red' }, base).ok, false);
  assert.equal(
    validateTenantApkConfigPatch({ serverUrl: 'javascript:alert(1)' }, base).ok,
    false,
  );
  assert.equal(
    validateTenantApkConfigPatch({ serverUrl: 'http://evil.example.com' }, base).ok,
    false,
  );
  assert.equal(
    validateTenantApkConfigPatch({ sha256Fingerprints: ['not-a-hash'] }, base).ok,
    false,
  );
});

test('buildTenantWebManifest generates compliant standalone PWA manifest with separate maskable icon', () => {
  const manifest = buildTenantWebManifest(sampleTenant, 'https://app.zapsaaspro.com.br');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.scope, '/');
  assert.ok(manifest.short_name.length <= 12);
  assert.ok(manifest.start_url.includes('tenant=clinica-sorriso'));
  const purposes = manifest.icons.map((i) => i.purpose);
  assert.deepEqual(purposes, ['any', 'any', 'maskable']);
  assert.ok(manifest.icons.some((i) => i.sizes === '192x192'));
  assert.ok(manifest.icons.some((i) => i.sizes === '512x512'));
});

test('buildAssetLinksEntries, buildTwaManifestJson, and metadata avoid fabricating fingerprints', () => {
  const emptyLinks = buildAssetLinksEntries([sampleTenant], 'https://app.zapsaaspro.com.br');
  assert.equal(emptyLinks.length, 0);

  const fp = normalizeSha256Fingerprint('11'.repeat(32))!;
  const configured = {
    ...sampleTenant,
    androidAppConfig: {
      ...resolveDefaultTenantApkConfig(sampleTenant, 'https://app.zapsaaspro.com.br'),
      sha256Fingerprints: [fp],
    },
  };
  const links = buildAssetLinksEntries([configured], 'https://app.zapsaaspro.com.br');
  assert.equal(links.length, 1);
  assert.equal(links[0].target.package_name, 'br.com.zapsaas.clinica_sorriso');
  assert.deepEqual(links[0].target.sha256_cert_fingerprints, [fp]);

  const twa = buildTwaManifestJson(configured, 'https://app.zapsaaspro.com.br');
  assert.equal(twa.host, 'app.zapsaaspro.com.br');
  assert.equal(twa.packageId, 'br.com.zapsaas.clinica_sorriso');

  const meta = buildTenantAndroidAppMetadata(configured, 'https://app.zapsaaspro.com.br');
  assert.equal(meta.hasDigitalAssetLinks, true);
  assert.ok(meta.zipFilename.endsWith('.zip'));
  assert.ok(meta.apkSuggestedFilename.endsWith('.apk'));
});

test('buildTenantAppIconSvg escapes XML special characters cleanly', () => {
  const svg = buildTenantAppIconSvg({
    companyName: '<Script> & Co',
    themeColor: '#047857',
    maskable: true,
    size: 512,
  });
  assert.ok(!svg.includes('<Script>'));
  assert.ok(svg.includes('<svg'));
  assert.ok(svg.includes('translate(256 256) scale(0.76)'));
});

test('APK build registry validates creation, blocks duplicates/unsafe URLs, filters, summarizes and exports safe CSV', () => {
  const baseCfg = resolveDefaultTenantApkConfig(sampleTenant, 'https://app.zapsaaspro.com.br');
  const first: TenantApkBuildRecord = {
    id: 'apk-1',
    tenantId: sampleTenant.id,
    versionName: '1.0.0',
    versionCode: 1,
    channel: 'producao',
    status: 'publicado',
    packageId: baseCfg.packageId,
    defaultSection: 'conversas',
    releaseNotes: '=cmd|"/C calc"!A0 Versão inicial',
    downloadsCount: 5,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    publishedAt: '2026-12-01T12:00:00.000Z',
    createdBy: 'Admin',
  };

  assert.equal(suggestNextVersionCode([first]), 2);
  assert.equal(suggestNextVersionName([first]), '1.0.1');

  // Rejects duplicate versionCode
  assert.equal(
    validateNewApkBuildInput({ versionName: '1.0.1', versionCode: 1 }, sampleTenant.id, baseCfg, [first]).ok,
    false,
  );
  // Rejects unsafe non-HTTPS URL
  assert.equal(
    validateNewApkBuildInput(
      { versionName: '1.0.1', versionCode: 2, externalApkUrl: 'javascript:alert(1)' },
      sampleTenant.id,
      baseCfg,
      [first],
    ).ok,
    false,
  );
  // Accepts valid build with checksum and file size
  const validChecksum = 'ab'.repeat(32);
  const created = validateNewApkBuildInput(
    {
      versionName: '1.0.1',
      versionCode: 2,
      channel: 'beta',
      status: 'pronto_compilar',
      externalApkUrl: 'https://github.com/org/repo/releases/download/v1.0.1/app.apk',
      sha256Checksum: validChecksum,
      fileSizeMb: 12.46,
      releaseNotes: 'Correção de áudio',
    },
    sampleTenant.id,
    baseCfg,
    [first],
    'Maria',
  );
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(created.build.fileSizeMb, 12.5);
  assert.equal(created.build.sha256Checksum, validChecksum);

  const second: TenantApkBuildRecord = {
    id: 'apk-2',
    ...created.build,
    downloadsCount: 3,
    createdAt: '2026-12-02T10:00:00.000Z',
    updatedAt: '2026-12-02T10:00:00.000Z',
  };

  // Patch validation
  const patchOk = validateApkBuildPatchInput({
    status: 'publicado',
    archivePreviousInChannel: true,
    fileSizeMb: '',
  });
  assert.equal(patchOk.ok, true);
  if (patchOk.ok) {
    assert.equal(patchOk.archivePreviousInChannel, true);
    assert.equal(patchOk.patch.fileSizeMb, undefined);
  }
  assert.equal(validateApkBuildPatchInput({ sha256Checksum: 'invalid' }).ok, false);

  const summary = computeApkBuildsSummary([first, second]);
  assert.equal(summary.totalBuilds, 2);
  assert.equal(summary.publishedCount, 1);
  assert.equal(summary.readyToBuildCount, 1);
  assert.equal(summary.totalDownloads, 8);
  assert.equal(summary.latestPublished?.id, 'apk-1');

  assert.equal(filterApkBuilds([first, second], { channel: 'beta' }).length, 1);
  assert.equal(filterApkBuilds([first, second], { query: 'áudio' }).length, 1);

  const csv = exportApkBuildsToCsv([first, second], '=Clínica Sorriso');
  assert.ok(csv.startsWith('\uFEFF'));
  // Formula-neutralized leading '=' cells
  assert.ok(!csv.includes(',=cmd'));
  assert.ok(csv.includes("'=cmd") || csv.includes('"\'=cmd'));
});

