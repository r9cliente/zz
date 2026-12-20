import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTenantApkKitZip,
  renderTenantAppIconPng,
  renderTenantInstallQrSvg,
} from './tenantApkBundle.js';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

test('renderTenantAppIconPng outputs a valid PNG binary', async () => {
  const png = await renderTenantAppIconPng({
    companyName: 'Loja Alfa',
    themeColor: '#047857',
    backgroundColor: '#0f172a',
    size: 192,
    maskable: false,
  });
  assert.ok(png.length > 500);
  assert.deepEqual(png.subarray(0, 8), PNG_MAGIC);
});

test('buildTenantApkKitZip builds valid ZIP with Android project, workflow, icons and zero secrets', async () => {
  const tenant = {
    id: 'tenant-alfa-99',
    slug: 'loja-alfa',
    companyName: 'Loja Alfa LTDA',
    licenseKey: 'ZAP-SECRET-DO-NOT-LEAK-9999',
    ownerEmail: 'segredo@lojaalfa.example',
  };
  const built = await buildTenantApkKitZip(tenant, 'https://painel.zapsaaspro.com.br');

  assert.equal(built.filename, 'loja-alfa-android-apk-kit-v1.0.0.zip');
  assert.equal(built.apkSuggestedFilename, 'loja-alfa-equipe-v1.0.0.apk');
  assert.ok(built.fileCount >= 28);
  // ZIP magic bytes: PK\x03\x04
  assert.equal(built.zipBuffer.subarray(0, 4).toString('binary'), 'PK\x03\x04');

  const rawText = built.zipBuffer.toString('utf-8');
  assert.ok(rawText.includes('LEIA-ME-APK.md'));
  assert.ok(rawText.includes('twa-manifest.json'));
  assert.ok(rawText.includes('assetlinks.json'));
  assert.ok(rawText.includes('.github/workflows/build-apk.yml'));
  assert.ok(rawText.includes('AndroidManifest.xml'));
  assert.ok(rawText.includes('MainActivity.java'));
  assert.ok(rawText.includes('GERAR_APK.bat'));
  assert.ok(rawText.includes('gerar-apk.sh'));
  assert.ok(rawText.includes('mipmap-xxxhdpi/ic_launcher.png'));

  // Never leak tenant licenseKey or ownerEmail inside collaborator APK kit
  assert.equal(rawText.includes(tenant.licenseKey), false);
  assert.equal(rawText.includes(tenant.ownerEmail), false);
});

test('renderTenantInstallQrSvg emits valid SVG QR code and buildOverride tailors ZIP version', async () => {
  const svg = await renderTenantInstallQrSvg('https://painel.zapsaaspro.com.br/app?tenant=loja-alfa&source=apk');
  assert.ok(svg.includes('<svg'));
  assert.ok(svg.includes('<path'));

  const built = await buildTenantApkKitZip(
    {
      id: 'tenant-alfa-99',
      slug: 'loja-alfa',
      companyName: 'Loja Alfa LTDA',
    },
    'https://painel.zapsaaspro.com.br',
    {
      versionName: '2.4.0',
      versionCode: 24,
      packageId: 'br.com.zapsaas.loja_alfa',
      defaultSection: 'crm',
      channel: 'beta',
      releaseNotes: 'Novo funil mobile',
    },
  );
  assert.equal(built.filename, 'loja-alfa-android-apk-kit-v2.4.0.zip');
  assert.equal(built.config.versionCode, 24);
  assert.equal(built.config.defaultSection, 'crm');
});
