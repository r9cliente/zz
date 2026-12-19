import assert from 'node:assert/strict';
import test from 'node:test';
import type { Invoice, Lead } from './consortium.js';
import {
  appendLeadActivity,
  computeLeadSlaStatus,
  computeTeamOpsMetrics,
  isLeadOnFollowUpCooldown,
  isWithinQuietHours,
  resolveStageFollowUpDraft,
  sortLeadsBySlaUrgency,
  validateBulkLeadActionInput,
  validateFollowUpConfigPatch,
  validateLeadCreateInput,
  validateLeadPatchInput,
  validateMessagePayload,
} from './teamOps.js';

const baseLead = (overrides: Partial<Lead> = {}): Lead => ({
  id: 'lead-1',
  name: 'Ana Silva',
  phone: '+55 11 98888-7777',
  category: 'imovel',
  creditAmount: 250000,
  termMonths: 120,
  stage: 'novo',
  aiPaused: false,
  lastInteraction: 'Hoje, 10:00',
  notes: '',
  messages: [
    {
      id: 'm1',
      sender: 'cliente',
      text: 'Olá, quero saber mais.',
      timestamp: '10:00',
    },
  ],
  ...overrides,
});

test('validateLeadCreateInput enforces phone digits, amount bounds, and strips control chars', () => {
  const badPhone = validateLeadCreateInput(
    { name: 'Carlos', phone: '123', creditAmount: 10000 },
    ['imovel'],
  );
  assert.equal(badPhone.ok, false);

  const badAmount = validateLeadCreateInput(
    { name: 'Carlos', phone: '11999998888', creditAmount: 999_999_999 },
    ['imovel'],
  );
  assert.equal(badAmount.ok, false);

  const valid = validateLeadCreateInput(
    {
      name: 'Carlos\u0000 Silva',
      phone: '+55 (11) 99999-8888',
      creditAmount: 50000,
      termMonths: 48,
      category: 'imovel',
      tags: ['VIP', ' VIP ', 'Retorno'],
    },
    ['imovel', 'auto'],
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value.name, 'Carlos Silva');
    assert.equal(valid.value.tags.length, 2);
  }
});

test('validateLeadPatchInput rejects invalid stage, phone, and followUpAt formats', () => {
  assert.equal(validateLeadPatchInput({ stage: 'invalida' }).ok, false);
  assert.equal(validateLeadPatchInput({ phone: 'abc' }).ok, false);
  assert.equal(validateLeadPatchInput({ followUpAt: 'amanha-de-manha' }).ok, false);
  assert.equal(validateLeadPatchInput({ creditAmount: -1 }).ok, false);
  const ok = validateLeadPatchInput({
    stage: 'proposta',
    followUpAt: '2026-12-20T14:30',
    assignee: 'Mariana',
  });
  assert.equal(ok.ok, true);
});

test('validateMessagePayload checks MIME allowlist, base64 integrity, and text length limits', () => {
  assert.equal(validateMessagePayload({ text: '', sender: 'corretor' }).ok, false);
  assert.equal(
    validateMessagePayload({
      text: 'ok',
      mediaType: 'image',
      mediaMimeType: 'image/svg+xml',
      mediaBase64: 'YWJjZA==',
    }).ok,
    false,
  );
  assert.equal(
    validateMessagePayload({
      text: 'ok',
      mediaType: 'image',
      mediaMimeType: 'image/png',
      mediaBase64: '!!!invalid!!!',
    }).ok,
    false,
  );
  const good = validateMessagePayload({
    text: 'Segue comprovante',
    sender: 'corretor',
    mediaType: 'image',
    mediaMimeType: 'image/png',
    mediaBase64: Buffer.from('fake-png-bytes').toString('base64'),
  });
  assert.equal(good.ok, true);
});

test('validateBulkLeadActionInput enforces max batch size and deduplicates ids', () => {
  assert.equal(validateBulkLeadActionInput({ leadIds: [], action: 'pause_ai' }).ok, false);
  const tooMany = Array.from({ length: 55 }, (_, i) => `l-${i}`);
  assert.equal(validateBulkLeadActionInput({ leadIds: tooMany, action: 'pause_ai' }).ok, false);
  const dedup = validateBulkLeadActionInput({
    leadIds: ['a', 'b', 'a'],
    action: 'set_stage',
    stage: 'qualificado',
  });
  assert.equal(dedup.ok, true);
  if (dedup.ok) {
    assert.deepEqual(dedup.value.leadIds, ['a', 'b']);
  }
});

test('validateFollowUpConfigPatch validates SLA bounds, quiet hours, and stage rules', () => {
  const badSla = validateFollowUpConfigPatch(
    {
      enabled: true,
      stalledThresholdHours: 6,
      maxAttempts: 3,
      quietHoursStart: '21:00',
      quietHoursEnd: '08:00',
      slaWarningMinutes: 60,
      slaCriticalMinutes: 30,
    },
    [],
  );
  assert.equal(badSla.ok, false);

  const good = validateFollowUpConfigPatch(
    {
      enabled: true,
      stalledThresholdHours: 6,
      maxAttempts: 3,
      quietHoursStart: '21:00',
      quietHoursEnd: '08:00',
      slaWarningMinutes: 15,
      slaCriticalMinutes: 60,
      bulkCooldownMinutes: 120,
      strategyPrompt: 'Seja consultivo.',
    },
    [],
  );
  assert.equal(good.ok, true);
});

test('isWithinQuietHours handles overnight quiet windows accurately', () => {
  const late = new Date('2026-12-18T22:30:00');
  const early = new Date('2026-12-18T06:15:00');
  const midday = new Date('2026-12-18T14:00:00');
  assert.equal(isWithinQuietHours('21:00', '08:00', late), true);
  assert.equal(isWithinQuietHours('21:00', '08:00', early), true);
  assert.equal(isWithinQuietHours('21:00', '08:00', midday), false);
});

test('computeLeadSlaStatus and sortLeadsBySlaUrgency rank overdue waiting leads first', () => {
  const nowMs = Date.parse('2026-12-18T15:00:00.000Z');
  const thresholds = { warningMinutes: 15, criticalMinutes: 60 };
  const critical = baseLead({
    id: 'crit',
    waitingSinceIso: '2026-12-18T13:30:00.000Z',
  });
  const warning = baseLead({
    id: 'warn',
    waitingSinceIso: '2026-12-18T14:35:00.000Z',
  });
  const replied = baseLead({
    id: 'rep',
    messages: [
      { id: 'm1', sender: 'cliente', text: 'Oi', timestamp: '10:00' },
      { id: 'm2', sender: 'corretor', text: 'Olá!', timestamp: '10:02' },
    ],
  });

  assert.equal(computeLeadSlaStatus(critical, thresholds, nowMs).level, 'critical');
  assert.equal(computeLeadSlaStatus(warning, thresholds, nowMs).level, 'warning');
  assert.equal(computeLeadSlaStatus(replied, thresholds, nowMs).level, 'replied');

  const sorted = sortLeadsBySlaUrgency([replied, warning, critical], thresholds, nowMs);
  assert.deepEqual(
    sorted.map((l) => l.id),
    ['crit', 'warn', 'rep'],
  );
});

test('computeTeamOpsMetrics computes conversion, assignees, SLA breaches, and follow-up rate', () => {
  const nowMs = Date.parse('2026-12-18T15:00:00.000Z');
  const leads: Lead[] = [
    baseLead({
      id: 'l1',
      assignee: 'Maria',
      stage: 'fechado',
      creditAmount: 100000,
      firstResponseTimeMin: 8,
    }),
    baseLead({
      id: 'l2',
      assignee: 'Maria',
      stage: 'proposta',
      creditAmount: 200000,
      waitingSinceIso: '2026-12-18T13:00:00.000Z',
      firstResponseTimeMin: 12,
    }),
    baseLead({
      id: 'l3',
      stage: 'novo',
      creditAmount: 50000,
      tags: ['perdido'],
    }),
  ];
  const invoices: Invoice[] = [
    {
      id: 'inv-1',
      leadId: 'l1',
      customerName: 'Ana Silva',
      description: 'Entrada',
      amount: 5000,
      dueDate: '2026-12-20',
      status: 'pago',
      pixCode: '000',
      boletoLine: '111',
    },
  ];
  const metrics = computeTeamOpsMetrics(
    leads,
    invoices,
    [
      {
        id: 'fh1',
        leadId: 'l2',
        leadName: 'Ana',
        sessionId: 's1',
        message: 'Oi',
        sentAt: '2026-12-18T14:50:00.000Z',
        status: 'sent',
      },
    ],
    { warningMinutes: 15, criticalMinutes: 60 },
    nowMs,
  );
  assert.equal(metrics.summary.closedLeads, 1);
  assert.equal(metrics.summary.lostLeads, 1);
  assert.equal(metrics.summary.avgFirstResponseMin, 10);
  assert.equal(metrics.summary.paidRevenueBRL, 5000);
  assert.equal(metrics.slaSummary.criticalCount, 1);
  assert.equal(metrics.assignees[0].assignee, 'Maria');
  assert.equal(metrics.assignees[0].slaBreaches, 1);
});

test('resolveStageFollowUpDraft, cooldown, and appendLeadActivity work together cleanly', () => {
  const lead = baseLead({ stage: 'proposta', creditAmount: 180000 });
  const draft = resolveStageFollowUpDraft({
    lead,
    companyName: 'Alpha Consórcios',
    categoryLabel: 'Imóvel',
    stageLabel: 'Proposta',
  });
  assert.match(draft, /Ana/);
  assert.match(draft, /180\.000/);

  const nowMs = Date.parse('2026-12-18T15:00:00.000Z');
  const cd = isLeadOnFollowUpCooldown(
    lead.id,
    [
      {
        id: 'h1',
        leadId: lead.id,
        leadName: lead.name,
        sessionId: 's1',
        message: 'msg',
        sentAt: '2026-12-18T14:30:00.000Z',
        status: 'sent',
      },
    ],
    120,
    nowMs,
  );
  assert.equal(cd.onCooldown, true);
  assert.equal(cd.remainingMinutes, 90);

  for (let i = 0; i < 40; i++) {
    appendLeadActivity(lead, { action: 'updated', summary: `Ev ${i}`, actor: 'Maria' });
  }
  assert.equal(lead.activityLog?.length, 30);
});
