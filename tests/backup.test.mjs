import test from 'node:test';
import assert from 'node:assert/strict';
import { toPlain, backupFileName, BACKUP_COLLECTIONS } from '../src/utils/backup.js';

test('timestamps and nested values become plain JSON', () => {
  const when = new Date('2026-12-13T04:30:00Z');
  const value = toPlain({ createdAt: { toDate: () => when }, rewards: [{ date: when, dollars: 5 }], nested: { ok: true }, n: null });
  assert.deepEqual(value, { createdAt: '2026-12-13T04:30:00.000Z', rewards: [{ date: '2026-12-13T04:30:00.000Z', dollars: 5 }], nested: { ok: true }, n: null });
});

test('backup covers the core records and has a dated file name', () => {
  for (const name of ['students', 'parents', 'teachers', 'homeworks', 'offerings', 'expenses']) assert.ok(BACKUP_COLLECTIONS.includes(name));
  assert.equal(backupFileName(new Date(2026, 11, 15, 10, 5)), 'bethel-backup-2026-12-15-10-05.json');
});
