import test from 'node:test';
import assert from 'node:assert/strict';
import { homeworkExpiresAt, isHomeworkCurrent } from '../src/utils/homeworkWindow.js';

// Times are written in India time (+05:30).
const ist = text => new Date(`${text}+05:30`);
const expires = text => homeworkExpiresAt(ist(text)).toISOString();

test('homework set on a Sunday lasts until the next Sunday 10 AM', () => {
  assert.equal(expires('2026-12-06T11:30:00'), ist('2026-12-13T10:00:00').toISOString());
  assert.equal(expires('2026-12-06T09:00:00'), ist('2026-12-13T10:00:00').toISOString());
});

test('homework set mid-week ends on the coming Sunday 10 AM', () => {
  assert.equal(expires('2026-12-09T18:00:00'), ist('2026-12-13T10:00:00').toISOString());
});

test('homework set the evening before class covers the following week', () => {
  assert.equal(expires('2026-12-12T20:00:00'), ist('2026-12-20T10:00:00').toISOString());
});

test('current until the deadline, then history', () => {
  const homework = { createdAt: ist('2026-12-06T11:30:00') };
  assert.equal(isHomeworkCurrent(homework, ist('2026-12-13T09:59:00').getTime()), true);
  assert.equal(isHomeworkCurrent(homework, ist('2026-12-13T10:00:00').getTime()), false);
  assert.equal(isHomeworkCurrent({ createdAt: null }), true);
});
