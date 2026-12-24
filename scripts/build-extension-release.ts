import fs from 'node:fs';
import path from 'node:path';
import { buildTenantBrowserExtensionZip } from '../src/server/browserExtensionBundle.js';
import { createDefaultBrowserExtensionConfig } from '../src/shared/browserExtension.js';
import type { TenantRecord } from '../src/shared/tenants.js';

async function main() {
  const releaseVersion = (process.env.RELEASE_VERSION || '1.0.0').replace(/^v/, '');
  const baseUrl = process.env.EXTENSION_BASE_URL || 'https://zapsaaspro.com.br';
  const extConfig = {
    ...createDefaultBrowserExtensionConfig(),
    version: releaseVersion,
  };

  const releaseTenant: TenantRecord = {
    id: 'release',
    slug: 'zapsaaspro',
    companyName: 'ZapSaaSPro',
    ownerName: 'ZapSaaSPro',
    ownerEmail: 'suporte@zapsaaspro.com.br',
    ownerPhone: '',
    nicheId: 'ecommerce',
    planId: 'enterprise',
    licenseKey: 'RELEASE-PUBLIC',
    licenseStatus: 'ativa',
    graceHours: 72,
    createdAt: new Date().toISOString(),
    expiresAt: new Date().toISOString(),
    telemetry: {
      totalMessagesText: 0,
      totalAudiosProcessed: 0,
      totalImagesGenerated: 0,
      activeSessions: 0,
      lastHeartbeatAt: new Date().toISOString(),
      recentEvents: [],
    },
    browserExtensionConfig: extConfig,
  };

  const bundle = await buildTenantBrowserExtensionZip(releaseTenant, baseUrl);
  const outDir = path.join(process.cwd(), 'release');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'ZapSaaSPro-Extensao-WhatsApp.zip');
  fs.writeFileSync(outPath, bundle.buffer);
  console.log(`Created ${outPath} (${bundle.buffer.byteLength} bytes, v${releaseVersion})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
