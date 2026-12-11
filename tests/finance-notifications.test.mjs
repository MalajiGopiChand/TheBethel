import test from 'node:test';
import assert from 'node:assert/strict';
import { financeMessage } from '../functions/notificationEvents.js';

const offering = { type: 'offering', place: 'Kandrika', amount: 500, reason: 'Sunday collection', createdBy: 'Priya', date: '2026-12-13' };

test('new offering tells admins who, how much, category and totals', () => {
  const message = financeMessage(null, offering, { dayTotal: 1500, dayCount: 3, monthTotal: 6200 });
  assert.equal(message.type, 'finance');
  assert.equal(message.title, '₹500 offering · Kandrika');
  assert.equal(message.body, 'Recorded by Priya · Sunday collection. Today at Kandrika: ₹1,500 from 3 offerings · December total: ₹6,200');
});

test('expenses, edits and deletions are described', () => {
  assert.equal(financeMessage(null, { ...offering, type: 'expense', place: 'Gandhiji Conly', reason: '' }, { dayTotal: 500, dayCount: 1, monthTotal: 500 }).title, '₹500 expense · Gandhiji Colony');
  assert.match(financeMessage(offering, { ...offering, amount: 650 }, {}).body, /^₹500 → ₹650 \(Priya\)/);
  assert.equal(financeMessage(offering, null, { dayTotal: 1000, dayCount: 2, monthTotal: 5700 }).title, 'Offering deleted · Kandrika');
});

test('no alert when nothing meaningful changed', () => {
  assert.equal(financeMessage(offering, { ...offering }, {}), null);
});
