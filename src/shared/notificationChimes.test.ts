import test from 'node:test';
import assert from 'node:assert/strict';
import type { Lead } from './consortium';
import {
  DEFAULT_NOTIFICATION_CHIME_PREFS,
  clampChimeVolume,
  detectExpiringLicenseBreach,
  detectLeadNotificationEvents,
  parseAuditExpiryAlertEnabled,
  parseNotificationChimePrefs,
  serializeNotificationChimePrefs,
  snapshotAuditExpiryState,
  snapshotLeadsForNotifications,
} from './notificationChimes';

function makeLead(overrides: Partial<Lead> = {}): Lead {
  return {
    id: 'lead-1',
    name: 'Larissa Gomes',
    phone: '+55 11 99999-0000',
    category: 'imoveis',
    creditAmount: 50000,
    termMonths: 60,
    stage: 'novo',
    aiPaused: false,
    lastInteraction: 'Hoje, 10:00',
    notes: '',
    messages: [
      {
        id: 'm-1',
        sender: 'cliente',
        text: 'Olá!',
        timestamp: '10:00',
      },
    ],
    ...overrides,
  };
}

test('parseNotificationChimePrefs clamps volume and falls back safely on invalid JSON', () => {
  assert.deepEqual(parseNotificationChimePrefs(null), DEFAULT_NOTIFICATION_CHIME_PREFS);
  assert.deepEqual(parseNotificationChimePrefs('{bad-json'), DEFAULT_NOTIFICATION_CHIME_PREFS);

  const parsed = parseNotificationChimePrefs(
    serializeNotificationChimePrefs({
      enabled: false,
      volume: 2.5,
      onNewMessage: true,
      onStageChange: false,
    }),
  );
  assert.equal(parsed.enabled, false);
  assert.equal(parsed.volume, 0.6);
  assert.equal(parsed.onNewMessage, true);
  assert.equal(parsed.onStageChange, false);
  assert.equal(clampChimeVolume(0.001), 0.05);
});

test('detectLeadNotificationEvents stays silent when no baseline snapshot exists', () => {
  const events = detectLeadNotificationEvents(null, [makeLead()]);
  assert.equal(events.newIncomingMessages, 0);
  assert.equal(events.stageChanges.length, 0);
});

test('detectLeadNotificationEvents detects new incoming customer messages and ignores AI/internal notes', () => {
  const initial = [makeLead()];
  const snap = snapshotLeadsForNotifications(initial);

  const next = [
    makeLead({
      messages: [
        ...initial[0].messages,
        { id: 'm-ai', sender: 'ia', text: 'Oi Larissa!', timestamp: '10:01' },
        { id: 'm-note', sender: 'corretor', text: 'Nota', timestamp: '10:02', isInternalNote: true },
        { id: 'm-2', sender: 'cliente', text: 'Quero fechar!', timestamp: '10:03' },
      ],
    }),
  ];

  const events = detectLeadNotificationEvents(snap, next);
  assert.equal(events.newIncomingMessages, 1);
  assert.equal(events.stageChanges.length, 0);
});

test('detectLeadNotificationEvents detects Kanban stage transitions and marks fechado as won', () => {
  const snap = snapshotLeadsForNotifications([makeLead({ id: 'l-1', stage: 'proposta' })]);

  const events = detectLeadNotificationEvents(snap, [
    makeLead({ id: 'l-1', stage: 'fechado' }),
  ]);
  assert.equal(events.stageChanges.length, 1);
  assert.equal(events.stageChanges[0].fromStage, 'proposta');
  assert.equal(events.stageChanges[0].toStage, 'fechado');
  assert.equal(events.stageChanges[0].isWon, true);
});

test('parseAuditExpiryAlertEnabled defaults to false and parses truthy flags', () => {
  assert.equal(parseAuditExpiryAlertEnabled(null), false);
  assert.equal(parseAuditExpiryAlertEnabled('false'), false);
  assert.equal(parseAuditExpiryAlertEnabled('0'), false);
  assert.equal(parseAuditExpiryAlertEnabled('true'), true);
  assert.equal(parseAuditExpiryAlertEnabled('1'), true);
});

test('detectExpiringLicenseBreach stays silent on baseline/no-change and triggers on new 7d, 2d, or expired breaches', () => {
  const initialSnap = snapshotAuditExpiryState([
    { tenantId: 't1', kind: 'expiring', daysRemaining: 5 },
    { tenantId: 't2', kind: 'stale_heartbeat', daysRemaining: 40 },
  ]);

  // Baseline load => silent
  assert.deepEqual(detectExpiringLicenseBreach(null, initialSnap), {
    breached: false,
    isCritical: false,
    newlyBreachedTenantIds: [],
  });

  // No new breaches => silent
  assert.deepEqual(detectExpiringLicenseBreach(initialSnap, initialSnap), {
    breached: false,
    isCritical: false,
    newlyBreachedTenantIds: [],
  });

  // New tenant enters 7d expiring window => non-critical breach
  const warnSnap = snapshotAuditExpiryState([
    { tenantId: 't1', kind: 'expiring', daysRemaining: 5 },
    { tenantId: 't3', kind: 'expiring', daysRemaining: 6 },
  ]);
  const warnRes = detectExpiringLicenseBreach(initialSnap, warnSnap);
  assert.equal(warnRes.breached, true);
  assert.equal(warnRes.isCritical, false);
  assert.deepEqual(warnRes.newlyBreachedTenantIds, ['t3']);

  // Existing tenant escalates to <=2d critical window => critical breach
  const critSnap = snapshotAuditExpiryState([
    { tenantId: 't1', kind: 'expiring', daysRemaining: 2 },
    { tenantId: 't3', kind: 'expiring', daysRemaining: 6 },
  ]);
  const critRes = detectExpiringLicenseBreach(warnSnap, critSnap);
  assert.equal(critRes.breached, true);
  assert.equal(critRes.isCritical, true);
  assert.deepEqual(critRes.newlyBreachedTenantIds, ['t1']);

  // Tenant becomes expired => critical breach
  const expiredSnap = snapshotAuditExpiryState([
    { tenantId: 't1', kind: 'expirada', daysRemaining: 0 },
    { tenantId: 't3', kind: 'expiring', daysRemaining: 6 },
  ]);
  const expRes = detectExpiringLicenseBreach(critSnap, expiredSnap);
  assert.equal(expRes.breached, true);
  assert.equal(expRes.isCritical, true);
  assert.deepEqual(expRes.newlyBreachedTenantIds, ['t1']);
});
