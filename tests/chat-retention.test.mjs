import test from 'node:test';
import assert from 'node:assert/strict';
import { chatRetentionCutoff } from '../server/chatRetention.js';

const ist = (y, m, d, h = 12) => Date.UTC(y, m - 1, d, h) - 330 * 60000;

test('in April, January and older chat is removed', () => {
  assert.equal(chatRetentionCutoff(ist(2027, 4, 1, 3)).toISOString(), '2027-01-31T18:30:00.000Z'); // 1 Feb 00:00 IST
});
test('in March nothing from January is removed yet', () => {
  assert.equal(chatRetentionCutoff(ist(2027, 3, 31, 23)).toISOString(), '2026-12-31T18:30:00.000Z'); // 1 Jan 00:00 IST
});
test('year boundary: in February, November and older is removed', () => {
  assert.equal(chatRetentionCutoff(ist(2027, 2, 10)).toISOString(), '2026-11-30T18:30:00.000Z'); // 1 Dec 00:00 IST
});
test('the cutoff follows India time, not UTC, around midnight', () => {
  // 1 April 00:30 IST is still 31 March in UTC, but it is April in India.
  assert.equal(chatRetentionCutoff(Date.UTC(2027, 2, 31, 19, 0)).toISOString(), '2027-01-31T18:30:00.000Z');
});
