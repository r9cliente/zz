import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  buildTenantEnvTemplate,
  buildTenantInstallerFiles,
} from './tenantInstaller.js';
import { buildZipBuffer } from '../server/zipBuilder.js';
import {
  verifyMercadoPagoWebhookSignature,
  verifyStripeWebhookSignature,
} from '../server/billing.js';
import type { TenantRecord } from './tenants.js';

const sampleTenant: TenantRecord = {
  id: 'tenant-clinica-vida',
  slug: 'clinica-vida-sp',
  companyName: 'Clínica Vida SP',
  ownerName: 'Dra. Beatriz',
  ownerEmail: 'beatriz@clinicavida.com.br',
  ownerPhone: '+55 11 98888-1111',
  nicheId: 'clinica',
  planId: 'pro',
  licenseKey: 'ZAP-VIDA-2026-PRO1',
  licenseStatus: 'ativa',
  graceHours: 72,
  createdAt: '2026-11-01T12:00:00Z',
  expiresAt: '2026-12-31T12:00:00Z',
  telemetry: {
    messagesText: 100,
    audiosProcessed: 12,
    imagesProcessed: 5,
    leadsTotal: 15,
    activeSessions: 1,
    aiRepliesCount: 80,
    avgLatencyMs: 420,
    uptimePercent: 99.9,
    lastHeartbeatAt: '2026-12-09T12:00:00Z',
    agentVersion: '2.5.0',
  },
};

test('buildTenantEnvTemplate embeds tenant license, niche and Supabase config without secrets', () => {
  const envText = buildTenantEnvTemplate(sampleTenant, {
    superAdminUrl: 'https://zapsaaspro.exemplo.com/',
    supabaseUrl: 'https://abc123.supabase.co',
    appPort: 3000,
  });

  assert.match(envText, /LICENSE_REQUIRED=true/);
  assert.match(envText, /LICENSE_KEY=ZAP-VIDA-2026-PRO1/);
  assert.match(envText, /BOT_NICHE=clinica/);
  assert.match(envText, /SUPER_ADMIN_URL=https:\/\/zapsaaspro\.exemplo\.com/);
  assert.match(envText, /SUPABASE_URL=https:\/\/abc123\.supabase\.co/);
  assert.match(envText, /SUPABASE_SERVICE_ROLE_KEY=\n/);
});

test('buildTenantInstallerFiles + buildZipBuffer produces valid ZIP with all 6 tenant files', () => {
  const files = buildTenantInstallerFiles(
    sampleTenant,
    { superAdminUrl: 'https://app.zapsaaspro.com.br' },
    '-- sql schema',
  );
  assert.equal(files.length, 6);
  assert.ok(files.some((f) => f.filename.endsWith('.bat')));
  assert.ok(files.some((f) => f.filename.endsWith('.ps1')));
  assert.ok(files.some((f) => f.filename.endsWith('.sh')));
  assert.ok(files.some((f) => f.filename === 'supabase-schema.sql'));

  const zipBuf = buildZipBuffer(files.map((f) => ({ name: f.filename, content: f.content })));
  // ZIP local file header magic PK\x03\x04
  assert.equal(zipBuf.readUInt32LE(0), 0x04034b50);
  // EOCD magic PK\x05\x06 near end
  assert.equal(zipBuf.readUInt32LE(zipBuf.length - 22), 0x06054b50);
});

test('verifyStripeWebhookSignature validates valid HMAC-SHA256 and rejects tampered or stale signatures', () => {
  const secret = 'whsec_test_secret_12345';
  const rawBody = JSON.stringify({ type: 'checkout.session.completed', data: { object: { id: 'cs_1' } } });
  const ts = 1765300000;
  const sigHex = crypto
    .createHmac('sha256', secret)
    .update(`${ts}.${rawBody}`)
    .digest('hex');

  const ok = verifyStripeWebhookSignature(rawBody, `t=${ts},v1=${sigHex}`, secret, ts + 20);
  assert.equal(ok.valid, true);

  const tampered = verifyStripeWebhookSignature(rawBody + ' ', `t=${ts},v1=${sigHex}`, secret, ts + 20);
  assert.equal(tampered.valid, false);

  const stale = verifyStripeWebhookSignature(rawBody, `t=${ts},v1=${sigHex}`, secret, ts + 900);
  assert.equal(stale.valid, false);
});

test('verifyMercadoPagoWebhookSignature validates official manifest HMAC-SHA256', () => {
  const secret = 'mp_whsec_test_999';
  const ts = '1765300100';
  const requestId = 'req-abc-123';
  const dataId = '987654321';
  const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
  const sigHex = crypto.createHmac('sha256', secret).update(manifest).digest('hex');

  const ok = verifyMercadoPagoWebhookSignature({
    xSignature: `ts=${ts},v1=${sigHex}`,
    xRequestId: requestId,
    dataId,
    secret,
  });
  assert.equal(ok.valid, true);

  const bad = verifyMercadoPagoWebhookSignature({
    xSignature: `ts=${ts},v1=${sigHex}`,
    xRequestId: requestId,
    dataId: '000000000',
    secret,
  });
  assert.equal(bad.valid, false);
});
