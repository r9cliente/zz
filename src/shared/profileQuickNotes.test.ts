import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearCompletedProfileQuickNotes,
  countPendingProfileQuickNotes,
  createProfileQuickNote,
  deleteProfileQuickNote,
  formatQuickNoteRelativeTime,
  getProfileQuickNotesStorageKey,
  parseProfileQuickNotes,
  prependProfileQuickNote,
  PROFILE_QUICK_NOTES_MAX_LENGTH,
  toggleProfileQuickNoteDone,
  toggleProfileQuickNotePin,
} from './profileQuickNotes.js';

test('getProfileQuickNotesStorageKey scopes notes per tenant with default fallback', () => {
  assert.equal(
    getProfileQuickNotesStorageKey('tenant-abc'),
    'zapsaas:profile-quick-notes:tenant-abc',
  );
  assert.equal(getProfileQuickNotesStorageKey('  '), 'zapsaas:profile-quick-notes:default');
  assert.equal(getProfileQuickNotesStorageKey(null), 'zapsaas:profile-quick-notes:default');
});

test('createProfileQuickNote trims blank/excess newlines and caps length', () => {
  assert.equal(createProfileQuickNote('   \n  '), null);

  const note = createProfileQuickNote('  Ligar para cliente\n\n\namamanhã  ', '2026-12-27T12:00:00.000Z');
  assert.ok(note);
  assert.equal(note.text, 'Ligar para cliente\n\namamanhã');
  assert.equal(note.done, false);
  assert.equal(note.pinned, false);
  assert.equal(note.createdAt, '2026-12-27T12:00:00.000Z');

  const longNote = createProfileQuickNote('a'.repeat(PROFILE_QUICK_NOTES_MAX_LENGTH + 50));
  assert.ok(longNote);
  assert.equal(longNote.text.length, PROFILE_QUICK_NOTES_MAX_LENGTH);
});

test('parseProfileQuickNotes safely ignores corrupt data and sorts pinned + newest first', () => {
  assert.deepEqual(parseProfileQuickNotes(null), []);
  assert.deepEqual(parseProfileQuickNotes('{invalid json'), []);
  assert.deepEqual(parseProfileQuickNotes('{}'), []);

  const raw = JSON.stringify([
    { id: 'old', text: 'Antigo', createdAt: '2026-12-25T10:00:00.000Z', done: false, pinned: false },
    { id: 'bad-empty', text: '   ', createdAt: '2026-12-27T10:00:00.000Z' },
    { id: 'new', text: 'Recente', createdAt: '2026-12-27T11:00:00.000Z', done: false, pinned: false },
    { id: 'pin', text: 'Fixado', createdAt: '2026-12-24T10:00:00.000Z', done: false, pinned: true },
  ]);

  const parsed = parseProfileQuickNotes(raw);
  assert.deepEqual(
    parsed.map((n) => n.id),
    ['pin', 'new', 'old'],
  );
});

test('note state transitions handle pin, done, pending count, clear completed, and delete', () => {
  const n1 = createProfileQuickNote('Confirmar PIX', '2026-12-27T10:00:00.000Z')!;
  const n2 = createProfileQuickNote('Enviar APK', '2026-12-27T11:00:00.000Z')!;
  let list = prependProfileQuickNote([n1], n2);
  assert.equal(list[0].id, n2.id);
  assert.equal(countPendingProfileQuickNotes(list), 2);

  list = toggleProfileQuickNotePin(list, n1.id);
  assert.equal(list[0].id, n1.id);
  assert.equal(list[0].pinned, true);

  list = toggleProfileQuickNoteDone(list, n2.id);
  assert.equal(countPendingProfileQuickNotes(list), 1);

  list = clearCompletedProfileQuickNotes(list);
  assert.deepEqual(
    list.map((n) => n.id),
    [n1.id],
  );

  list = deleteProfileQuickNote(list, n1.id);
  assert.deepEqual(list, []);
});

test('formatQuickNoteRelativeTime formats seconds, minutes, hours, and older timestamps', () => {
  const nowMs = Date.parse('2026-12-27T18:00:00.000Z');
  assert.equal(formatQuickNoteRelativeTime('2026-12-27T17:59:30.000Z', nowMs), 'agora');
  assert.equal(formatQuickNoteRelativeTime('2026-12-27T17:48:00.000Z', nowMs), 'há 12 min');
  assert.equal(formatQuickNoteRelativeTime('2026-12-27T15:00:00.000Z', nowMs), 'há 3 h');
  assert.match(
    formatQuickNoteRelativeTime('2026-12-20T12:30:00.000Z', nowMs),
    /\d{2}\/\d{2}/,
  );
  assert.equal(formatQuickNoteRelativeTime('invalid', nowMs), '—');
});
