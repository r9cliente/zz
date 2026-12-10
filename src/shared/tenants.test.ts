import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysToIso,
  calculateFleetTelemetrySummary,
  calculateQuotaUsagePercent,
  evaluateLicenseStatus,
  generateLicenseKey,
  slugifyCompanyName,
  validateTenantSignupInput,
  type TenantRecord,
} from './tenants';

test('generates well-formed license keys and deterministic slugs', () => {
  const key = generateLicenseKey('clinica-odontoprime');
  assert.match(key, /^ZAP-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal(key, generateLicenseKey('clinica-odontoprime'));
  assert.equal(slugifyCompanyName('Clínica São Lucas & Odontologia'), 'clinica-sao-lucas-odontologia');
});

test('evaluates active, trial, grace period, expired, and suspended licenses accurately', () => {
  const now = new Date('2026-12-09T18:00:00.000Z');

  const active = evaluateLicenseStatus(
    {
      licenseStatus: 'ativa',
      planId: 'pro',
      expiresAt: '2026-12-24T18:00:00.000Z',
      graceHours: 72,
    },
    now,
  );
  assert.equal(active.effectiveStatus, 'ativa');
  assert.equal(active.allowed, true);
  assert.equal(active.daysRemaining, 15);

  const inGrace = evaluateLicenseStatus(
    {
      licenseStatus: 'ativa',
      planId: 'starter',
      expiresAt: '2026-12-08T18:00:00.000Z',
      graceHours: 72,
    },
    now,
  );
  assert.equal(inGrace.effectiveStatus, 'carencia');
  assert.equal(inGrace.allowed, true);
  assert.equal(inGrace.inGracePeriod, true);

  const expired = evaluateLicenseStatus(
    {
      licenseStatus: 'ativa',
      planId: 'starter',
      expiresAt: '2026-12-01T18:00:00.000Z',
      graceHours: 48,
    },
    now,
  );
  assert.equal(expired.effectiveStatus, 'expirada');
  assert.equal(expired.allowed, false);

  const suspended = evaluateLicenseStatus(
    {
      licenseStatus: 'suspensa',
      planId: 'enterprise',
      expiresAt: '2027-06-01T18:00:00.000Z',
      graceHours: 72,
    },
    now,
  );
  assert.equal(suspended.effectiveStatus, 'suspensa');
  assert.equal(suspended.allowed, false);
});

test('aggregates fleet telemetry metrics and MRR across multi-niche tenants', () => {
  const now = new Date('2026-12-09T18:00:00.000Z');
  const tenants: TenantRecord[] = [
    {
      id: 't-1',
      slug: 'alpha',
      companyName: 'Alpha Consórcios',
      ownerName: 'Carlos',
      ownerEmail: 'carlos@alpha.com',
      ownerPhone: '11999990001',
      nicheId: 'consorcio',
      planId: 'pro',
      licenseKey: 'ZAP-AAAA-BBBB-CCCC',
      licenseStatus: 'ativa',
      graceHours: 72,
      createdAt: '2026-11-01T10:00:00.000Z',
      expiresAt: '2027-01-01T10:00:00.000Z',
      telemetry: {
        messagesText: 1200,
        audiosProcessed: 210,
        imagesProcessed: 80,
        leadsTotal: 45,
        activeSessions: 2,
        aiRepliesCount: 890,
        avgLatencyMs: 620,
        uptimePercent: 99.8,
        lastHeartbeatAt: '2026-12-09T17:58:00.000Z',
        agentVersion: '2.4.0',
      },
    },
    {
      id: 't-2',
      slug: 'odonto',
      companyName: 'Odonto Prime',
      ownerName: 'Ana',
      ownerEmail: 'ana@odonto.com',
      ownerPhone: '11999990002',
      nicheId: 'clinica',
      planId: 'trial',
      licenseKey: 'ZAP-DDDD-EEEE-FFFF',
      licenseStatus: 'trial',
      graceHours: 48,
      createdAt: '2026-12-05T10:00:00.000Z',
      expiresAt: '2026-12-19T10:00:00.000Z',
      telemetry: {
        messagesText: 150,
        audiosProcessed: 30,
        imagesProcessed: 12,
        leadsTotal: 14,
        activeSessions: 1,
        aiRepliesCount: 110,
        avgLatencyMs: 540,
        uptimePercent: 100,
        lastHeartbeatAt: '2026-12-09T17:55:00.000Z',
        agentVersion: '2.4.0',
      },
    },
    {
      id: 't-3',
      slug: 'solar',
      companyName: 'Solar Sul',
      ownerName: 'Marcos',
      ownerEmail: 'marcos@solar.com',
      ownerPhone: '48999990003',
      nicheId: 'energia_solar',
      planId: 'enterprise',
      licenseKey: 'ZAP-1111-2222-3333',
      licenseStatus: 'suspensa',
      graceHours: 72,
      createdAt: '2026-10-01T10:00:00.000Z',
      expiresAt: '2027-02-01T10:00:00.000Z',
      telemetry: {
        messagesText: 4000,
        audiosProcessed: 500,
        imagesProcessed: 310,
        leadsTotal: 120,
        activeSessions: 0,
        aiRepliesCount: 2800,
        avgLatencyMs: 700,
        uptimePercent: 98.2,
        lastHeartbeatAt: '2026-12-07T12:00:00.000Z',
        agentVersion: '2.3.8',
      },
    },
  ];

  const summary = calculateFleetTelemetrySummary(tenants, now);
  assert.equal(summary.totalTenants, 3);
  assert.equal(summary.activeCount, 1);
  assert.equal(summary.trialCount, 1);
  assert.equal(summary.blockedCount, 1);
  assert.equal(summary.mrrBRL, 497);
  assert.equal(summary.totalMessages, 5350);
  assert.equal(summary.totalAudios, 740);
  assert.equal(summary.totalImages, 402);
  assert.equal(summary.activeWhatsAppSessions, 3);
  assert.equal(summary.avgLatencyMs, 620);

  assert.equal(calculateQuotaUsagePercent(750, 1500), 50);
  assert.equal(calculateQuotaUsagePercent(2000, 1500), 100);
  assert.equal(
    addDaysToIso('2026-12-01T00:00:00.000Z', 30, now).slice(0, 10),
    '2027-01-08',
  );
});

test('validates tenant signup form strictly', () => {
  const badEmail = validateTenantSignupInput({
    companyName: 'Clinica Vida',
    ownerName: 'Julia',
    ownerEmail: 'email-invalido',
    ownerPhone: '11988887777',
    nicheId: 'clinica_odonto',
    planId: 'pro',
  });
  assert.equal(badEmail.valid, false);

  const good = validateTenantSignupInput({
    companyName: 'Imobiliária Horizonte',
    ownerName: 'Rafael Costa',
    ownerEmail: 'rafael@horizonte.com.br',
    ownerPhone: '(11) 98765-4321',
    nicheId: 'imobiliaria',
    planId: 'pro',
  });
  assert.equal(good.valid, true);
  if (good.valid) {
    assert.equal(good.data.nicheId, 'imobiliaria');
    assert.equal(good.data.planId, 'pro');
  }
});
