import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CONNECTION_GROUPS,
  computeConnectionHubSummary,
} from './connectionsGuide';

test('CONNECTION_GROUPS defines 3 intuitive connector groups in priority order', () => {
  assert.deepEqual(
    CONNECTION_GROUPS.map((g) => g.id),
    ['essenciais', 'crescimento', 'automacao'],
  );
});

test('computeConnectionHubSummary prioritizes WhatsApp and Google when disconnected', () => {
  const summary = computeConnectionHubSummary({
    whatsappConnectedCount: 0,
    whatsappTotalSessions: 0,
    googleAuthorized: false,
    googleCompletedSteps: 0,
    googleTotalSteps: 6,
    trackingActiveCount: 0,
    calendarRemindersEnabled: false,
    calendarEventsCount: 0,
    externalStockEnabled: false,
    mcpEnabled: false,
    activeExternalToolsCount: 0,
  });

  assert.equal(summary.totalCount, 7);
  assert.equal(summary.connectedCount, 0);
  assert.equal(summary.partialCount, 0);
  assert.equal(summary.pendingCount, 7);
  assert.equal(summary.readyScorePercent, 0);
  assert.equal(summary.nextPending?.id, 'whatsapp');
});

test('computeConnectionHubSummary calculates partial progress and picks next pending connector', () => {
  const summary = computeConnectionHubSummary({
    whatsappConnectedCount: 1,
    whatsappTotalSessions: 1,
    googleAuthorized: true,
    googleCompletedSteps: 2,
    googleTotalSteps: 6,
    trackingActiveCount: 1,
    calendarRemindersEnabled: false,
    calendarEventsCount: 3,
    externalStockEnabled: true,
    mcpEnabled: false,
    activeExternalToolsCount: 2,
  });

  assert.equal(summary.connectedCount, 3);
  assert.equal(summary.partialCount, 2);
  assert.equal(summary.pendingCount, 2);
  // (3 + 2 * 0.5) / 7 = 4 / 7 = 57.14 -> 57%
  assert.equal(summary.readyScorePercent, 57);
  assert.equal(summary.nextPending?.id, 'google_workspace');
  assert.equal(summary.nextPending?.statusLabel, 'Em configuração');
});

test('computeConnectionHubSummary reports 100% and null nextPending when all connectors are active', () => {
  const summary = computeConnectionHubSummary({
    whatsappConnectedCount: 2,
    whatsappTotalSessions: 2,
    googleAuthorized: true,
    googleCompletedSteps: 6,
    googleTotalSteps: 6,
    trackingActiveCount: 3,
    calendarRemindersEnabled: true,
    calendarEventsCount: 5,
    externalStockEnabled: true,
    mcpEnabled: true,
    activeExternalToolsCount: 1,
  });

  assert.equal(summary.connectedCount, 7);
  assert.equal(summary.partialCount, 0);
  assert.equal(summary.pendingCount, 0);
  assert.equal(summary.readyScorePercent, 100);
  assert.equal(summary.nextPending, null);
});
