import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendAgentVersionSnapshots,
  getAgentEffectiveStatus,
  getAgentVersionHistory,
  isWithinScheduleWindow,
  MAX_VERSIONS_PER_AGENT,
  restoreAgentFromSnapshot,
} from './agentVersioningAndSchedule.js';

test('isWithinScheduleWindow supports same-day and overnight windows', () => {
  // Monday 10:00 in UTC
  const monday10 = new Date('2026-12-28T10:00:00.000Z');
  assert.equal(
    isWithinScheduleWindow(
      { enabled: true, days: [1, 2, 3, 4, 5], startTime: '08:00', endTime: '18:00', timezone: 'UTC' },
      monday10,
    ),
    true,
  );
  // Monday 19:00 outside same-day window
  const monday19 = new Date('2026-12-28T19:00:00.000Z');
  assert.equal(
    isWithinScheduleWindow(
      { enabled: true, days: [1, 2, 3, 4, 5], startTime: '08:00', endTime: '18:00', timezone: 'UTC' },
      monday19,
    ),
    false,
  );
  // Tuesday 02:00 inside overnight window started Monday 22:00-06:00
  const tuesday02 = new Date('2026-12-29T02:00:00.000Z');
  assert.equal(
    isWithinScheduleWindow(
      { enabled: true, days: [1], startTime: '22:00', endTime: '06:00', timezone: 'UTC' },
      tuesday02,
    ),
    true,
  );
});

test('getAgentEffectiveStatus distinguishes ativo, pausado and fora_do_horario', () => {
  const sunday = new Date('2026-12-27T12:00:00.000Z');
  assert.equal(getAgentEffectiveStatus({ enabled: false }, sunday, 'UTC'), 'pausado');
  assert.equal(
    getAgentEffectiveStatus(
      { enabled: true, schedule: { enabled: true, days: [1, 2, 3, 4, 5], startTime: '08:00', endTime: '18:00', timezone: 'UTC' } },
      sunday,
      'UTC',
    ),
    'fora_do_horario',
  );
  assert.equal(getAgentEffectiveStatus({ enabled: true }, sunday, 'UTC'), 'ativo');
});

test('appendAgentVersionSnapshots and restoreAgentFromSnapshot keep bounded history and undo edits', () => {
  const baseTeam = [
    {
      id: 'ag-1',
      name: 'Bia',
      role: 'Triagem',
      objective: 'Qualificar leads',
      prompt: 'Versão original',
      promptEnabled: true,
      enabled: true,
      handoffTriggers: ['preço'],
      isEntryAgent: true,
    },
  ];

  let versions = appendAgentVersionSnapshots([], baseTeam, baseTeam, '2026-12-27T10:00:00.000Z');
  assert.equal(versions.length, 0);

  let currentTeam = baseTeam;
  for (let i = 1; i <= MAX_VERSIONS_PER_AGENT + 3; i += 1) {
    const nextTeam = [{ ...currentTeam[0]!, prompt: `Versão ${i}` }];
    versions = appendAgentVersionSnapshots(
      versions,
      currentTeam,
      nextTeam,
      new Date(Date.UTC(2026, 11, 27, 10, i)).toISOString(),
    );
    currentTeam = nextTeam;
  }

  const history = getAgentVersionHistory(versions, 'ag-1');
  assert.equal(history.length, MAX_VERSIONS_PER_AGENT);
  assert.equal(history[0]!.snapshot.prompt, `Versão ${MAX_VERSIONS_PER_AGENT + 2}`);

  const restored = restoreAgentFromSnapshot(currentTeam, history[0]!);
  assert.equal(restored[0]!.prompt, `Versão ${MAX_VERSIONS_PER_AGENT + 2}`);
});
